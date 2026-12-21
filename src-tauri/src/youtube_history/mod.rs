mod cards;

use serde::Serialize;
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};

const HISTORY: &str = "https://www.youtube.com/feed/history";
const CLOSE_WINDOW: &str = "Close the YouTube sign-in window and try again.";
static OPERATION: Mutex<()> = Mutex::new(());

#[derive(Debug, Serialize)]
pub struct Card {
    id: String,
    title: String,
    percent: f32,
}

#[derive(Debug, Serialize)]
#[serde(tag = "state", rename_all = "kebab-case")]
pub enum History {
    Ready { cards: Vec<Card> },
    Busy,
    ConsentRequired,
    SignedOut,
    Unavailable,
}

fn browser() -> Result<PathBuf, String> {
    #[cfg(windows)]
    for root in ["ProgramFiles(x86)", "ProgramFiles"]
        .into_iter()
        .filter_map(std::env::var_os)
    {
        let edge = PathBuf::from(root).join(r"Microsoft\Edge\Application\msedge.exe");
        if edge.is_file() {
            return Ok(edge);
        }
    }
    #[cfg(target_os = "macos")]
    {
        let chrome = PathBuf::from("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
        if chrome.is_file() {
            return Ok(chrome);
        }
    }
    Err("Install Microsoft Edge to connect YouTube on this PC.".into())
}

fn command(profile: &Path) -> Result<Command, String> {
    let mut cmd = Command::new(browser()?);
    let mut directory = std::ffi::OsString::from("--user-data-dir=");
    directory.push(profile.as_os_str());
    cmd.arg(directory)
        .args([
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-sync",
            "--disable-background-mode",
            "--disable-features=msStartupBoost,msEdgeBackgroundMode",
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    Ok(cmd)
}

// The marker survives launcher restarts while the dedicated sign-in browser is open.
fn signing_in(profile: &Path) -> bool {
    let Some(pid) = fs::read_to_string(profile.join("canapey-signin.pid"))
        .ok()
        .and_then(|s| s.parse::<u32>().ok())
    else {
        return false;
    };
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::{
            Foundation::{CloseHandle, WAIT_TIMEOUT},
            System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE},
        };
        let handle = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
        if handle.is_null() {
            return false;
        }
        let alive = WaitForSingleObject(handle, 0) == WAIT_TIMEOUT;
        CloseHandle(handle);
        alive
    }
    #[cfg(not(windows))]
    {
        Command::new("/bin/kill")
            .args(["-0", &pid.to_string()])
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success())
    }
}

pub fn connect(profile: &Path) -> Result<(), String> {
    let _operation = OPERATION.lock().map_err(|_| "YouTube history is busy.")?;
    if signing_in(profile) {
        return Err(CLOSE_WINDOW.into());
    }
    let mut cmd = command(profile)?;
    fs::create_dir_all(profile).map_err(|_| "Could not create the YouTube browser profile.")?;
    let mut child = cmd
        .arg(format!("--app={HISTORY}"))
        .spawn()
        .map_err(|_| "Could not open the YouTube sign-in window.")?;
    if fs::write(profile.join("canapey-signin.pid"), child.id().to_string()).is_err() {
        let _ = child.kill();
        let _ = child.wait();
        return Err("Could not save the YouTube connection.".into());
    }
    let marker = profile.join("canapey-signin.pid");
    let pid = child.id().to_string();
    thread::spawn(move || {
        let _ = child.wait();
        if let Ok(_guard) = OPERATION.lock() {
            if fs::read_to_string(&marker).ok().as_deref() == Some(pid.as_str()) {
                let _ = fs::remove_file(marker);
            }
        }
    });
    Ok(())
}

pub fn disconnect(profile: &Path) -> Result<(), String> {
    let _operation = OPERATION.lock().map_err(|_| "YouTube history is busy.")?;
    if signing_in(profile) {
        return Err(CLOSE_WINDOW.into());
    }
    match fs::remove_dir_all(profile) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err(
            "Could not remove the YouTube browser profile. Close its window and try again.".into(),
        ),
    }
}

pub fn read(profile: &Path) -> History {
    let Ok(_operation) = OPERATION.try_lock() else {
        return History::Busy;
    };
    if !profile.is_dir() {
        return History::SignedOut;
    }
    if signing_in(profile) {
        return History::Busy;
    }
    read_page(profile, HISTORY)
}

fn read_page(profile: &Path, url: &str) -> History {
    let Ok(mut cmd) = command(profile) else {
        return History::Unavailable;
    };
    let Ok(mut child) = cmd
        .args([
            "--headless=new",
            "--dump-dom",
            "--virtual-time-budget=6000",
            "--window-size=1440,900",
            url,
        ])
        .stdout(Stdio::piped())
        .spawn()
    else {
        return History::Unavailable;
    };
    let output = child.stdout.take().unwrap();
    // Drain concurrently to avoid filling the OS pipe. Never write the page to disk or logs.
    const MAX: usize = 12 * 1024 * 1024;
    let reader = thread::spawn(move || {
        let mut data = Vec::new();
        output.take(MAX as u64 + 1).read_to_end(&mut data).ok()?;
        (data.len() <= MAX)
            .then(|| String::from_utf8(data).ok())
            .flatten()
    });
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => break,
            Ok(Some(_)) => return History::Unavailable,
            Ok(None) if start.elapsed() < Duration::from_secs(35) => {
                thread::sleep(Duration::from_millis(100))
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return History::Unavailable;
            }
        }
    }
    reader
        .join()
        .ok()
        .flatten()
        .map_or(History::Unavailable, |html| cards::parse(&html))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(windows)]
    #[test]
    fn edge_reads_progress_from_rendered_html() {
        if browser().is_err() && std::env::var_os("CI").is_none() {
            return;
        }
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("history.html");
        fs::write(&file, r#"<ytd-browse page-subtype="history"><ytd-video-renderer><h3><a href="/watch?v=abcdefghij1">Edge check</a></h3><ytd-thumbnail-overlay-resume-playback-renderer><div id="progress"></div></ytd-thumbnail-overlay-resume-playback-renderer></ytd-video-renderer></ytd-browse><script>document.querySelector('#progress').style.width='42%';</script>"#).unwrap();
        let url = url::Url::from_file_path(file).unwrap();
        let profile = dir.path().join("youtube-browser");
        assert!(
            matches!(read_page(&profile, url.as_str()), History::Ready { cards } if cards.len() == 1 && cards[0].percent == 42.0)
        );
        disconnect(&profile).unwrap();
        assert!(!profile.exists());
    }

    #[test]
    #[ignore = "requires a signed-in, dedicated Canapey test browser profile"]
    fn read_real_history() {
        let dir = std::env::var_os("CANAPEY_YOUTUBE_TEST_ROOT").expect("dedicated test directory");
        let History::Ready { cards } = read(&PathBuf::from(dir).join("youtube-browser")) else {
            panic!("No rendered account history");
        };
        eprintln!("{} unfinished videos returned", cards.len());
        assert!(!cards.is_empty());
    }
}

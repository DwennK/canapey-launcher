//! A local, short-lived overlay. Window handles and field identities stay in Rust.
use super::*;
use crate::{assist::Field, runtime::State};
use std::sync::{atomic::AtomicU64, Mutex};
use tauri::{AppHandle, WebviewUrl, WebviewWindowBuilder};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::*;

#[derive(Default)]
pub struct AssistState {
    epoch: AtomicU64,
    opening: Mutex<()>,
    current: Mutex<Option<Context>>,
}

#[derive(Clone)]
struct Context {
    epoch: u64,
    origin: Option<Window>,
    field: Option<Field>,
    windows: Vec<Window>,
    view: AssistView,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssistView {
    title: Option<String>,
    windows: Vec<String>,
    keyboard: bool,
    can_type: bool,
    editable: bool,
    resizable: bool,
    dialog: bool,
    external: bool,
    restart: bool,
    accent: crate::model::SelectorColor,
    motion: bool,
    scale: f64,
}

fn current_window() -> Option<Window> {
    unsafe {
        let handle = GetForegroundWindow();
        if handle.is_null() || handle == GetShellWindow() || handle == GetDesktopWindow() {
            return None;
        }
        let mut pid = 0;
        GetWindowThreadProcessId(handle, &mut pid);
        Some(Window {
            handle: handle as isize,
            process: process_key(pid)?,
        })
    }
}
fn title(w: &Window) -> String {
    let mut buffer = [0; 200];
    let len = unsafe { GetWindowTextW(w.handle as HWND, buffer.as_mut_ptr(), buffer.len() as i32) };
    String::from_utf16_lossy(&buffer[..len.max(0) as usize])
}

fn child(w: &Window) -> Option<isize> {
    unsafe {
        let mut info: GUITHREADINFO = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<GUITHREADINFO>() as u32;
        if GetGUIThreadInfo(0, &mut info) == 0
            || info.hwndActive != w.handle as HWND
            || info.hwndFocus.is_null()
            || GetAncestor(info.hwndFocus, GA_ROOT) != info.hwndActive
        {
            return None;
        }
        Some(info.hwndFocus as isize)
    }
}

// Read only identity and control type. Never read a field's contents.
fn field(w: &Window) -> Option<(Field, bool)> {
    use ::windows::Win32::{
        System::{Com::*, Ole::*},
        UI::Accessibility::*,
    };
    let handle = child(w)?;
    let mut result = Field {
        child: handle,
        runtime_id: None,
    };
    let mut edit = false;
    unsafe {
        if CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() {
            if let Ok(automation) =
                CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
            {
                if let Ok(el) = automation.GetFocusedElement() {
                    edit = el.CurrentControlType().ok() == Some(UIA_EditControlTypeId)
                        && el.CurrentIsEnabled().is_ok_and(|v| v.as_bool());
                    if let Ok(ids) = el.GetRuntimeId() {
                        if !ids.is_null() {
                            if SafeArrayGetDim(ids) == 1 && SafeArrayGetElemsize(ids) == 4 {
                                if let (Ok(first), Ok(last)) =
                                    (SafeArrayGetLBound(ids, 1), SafeArrayGetUBound(ids, 1))
                                {
                                    if (0..128).contains(&last.saturating_sub(first)) {
                                        result.runtime_id = (first..=last)
                                            .map(|i| {
                                                let mut v = 0i32;
                                                SafeArrayGetElement(
                                                    ids,
                                                    &i,
                                                    (&mut v as *mut i32).cast(),
                                                )
                                                .ok()
                                                .map(|_| v)
                                            })
                                            .collect();
                                    }
                                }
                            }
                            let _ = SafeArrayDestroy(ids);
                        }
                    }
                }
            }
            CoUninitialize();
        }
    }
    (child(w) == Some(handle)).then_some((result, edit))
}

fn same(a: &Window, b: &Window) -> bool {
    a.handle == b.handle && a.process == b.process
}
fn tracked(app: &AppHandle, w: &Window) -> Option<String> {
    app.state::<State>()
        .sessions
        .lock()
        .unwrap()
        .values()
        .find(|s| !s.untracked && s.closing_at.is_none() && s.windows.iter().any(|v| same(v, w)))
        .map(|s| s.app_id.clone())
}

fn alive(app: &AppHandle, epoch: u64) -> bool {
    app.state::<AssistState>().epoch.load(Ordering::SeqCst) == epoch
}
pub fn dismiss_assist(app: &AppHandle) {
    let state = app.state::<AssistState>();
    state.epoch.fetch_add(1, Ordering::SeqCst);
    state.current.lock().unwrap().take();
    if let Some(window) = app.get_webview_window("assist") {
        let _ = window.destroy();
    }
}

pub fn request_assist(app: &AppHandle, keyboard: bool) {
    let handle = app.clone();
    std::thread::spawn(move || {
        if let Err(e) = open(&handle, keyboard, None) {
            let _ = handle.emit_to("main", "native-error", e);
        }
    });
}

fn open(app: &AppHandle, keyboard: bool, automatic: Option<(Window, Field)>) -> Result<(), String> {
    let manual = automatic.is_none();
    let state = app.state::<AssistState>();
    let Ok(_opening) = state.opening.try_lock() else {
        return Ok(());
    };
    if let Some(panel) = app.get_webview_window("assist") {
        if automatic.is_none() {
            let _ = panel.set_focus();
        }
        return Ok(());
    }
    let epoch = state.epoch.fetch_add(1, Ordering::SeqCst) + 1;
    state.current.lock().unwrap().take();
    let initial = current_window();
    let source_handle = foreground_handle();
    let origin = initial.clone().filter(|w| {
        w.process.pid != std::process::id()
            || ["silo", "romm"]
                .iter()
                .any(|label| foreground_webview(app, label).is_some())
    });
    let (focused, editable) = origin
        .as_ref()
        .and_then(field)
        .map(|(f, e)| (Some(f), e))
        .unwrap_or_default();
    if let Some((expected, f)) = automatic {
        if !editable
            || !origin.as_ref().is_some_and(|v| same(v, &expected))
            || focused.as_ref() != Some(&f)
        {
            return Ok(());
        }
    }
    let (_, all) = snapshot();
    let windows: Vec<_> = all
        .into_iter()
        .filter(|w| {
            let hwnd = w.handle as HWND;
            !origin.as_ref().is_some_and(|o| same(o, w))
                && unsafe {
                    IsWindowEnabled(hwnd) != 0
                        && GetWindowLongW(hwnd, GWL_EXSTYLE) as u32
                            & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)
                            == 0
                }
        })
        .take(64)
        .collect();
    let settings = app.state::<State>().config.lock().unwrap().settings.clone();
    let external = origin
        .as_ref()
        .is_some_and(|w| w.process.pid != std::process::id());
    let dialog = origin.as_ref().is_some_and(is_dialog);
    let view = AssistView {
        title: origin.as_ref().map(title),
        windows: windows.iter().map(title).collect(),
        keyboard: keyboard && focused.is_some(),
        can_type: focused.is_some(),
        editable,
        external,
        dialog,
        resizable: external
            && origin
                .as_ref()
                .is_some_and(|w| can_maximize(w.handle as HWND)),
        restart: !dialog && origin.as_ref().and_then(|w| tracked(app, w)).is_some(),
        accent: settings.selector_color,
        motion: settings.motion,
        scale: settings.scale,
    };
    let monitor = assist_monitor(app).ok_or("No display available.")?;
    if !alive(app, epoch) {
        return Ok(());
    }
    let app_origin = app
        .get_webview_window("main")
        .ok_or("Launcher unavailable.")?
        .url()
        .map_err(|e| e.to_string())?
        .origin();
    let panel = WebviewWindowBuilder::new(app, "assist", WebviewUrl::App("index.html".into()))
        .title("Canapey Assist")
        .visible(false)
        .focused(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .initialization_script("window.__CANAPEY_ASSIST__ = true;")
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .on_navigation(move |url| url.origin() == app_origin)
        .build()
        .map_err(|e| e.to_string())?;
    // Losing the overlay to a third window cancels the draft. During an
    // intentional hand-off operate() has already taken the context.
    let handle = app.clone();
    panel.on_window_event(move |event| {
        if matches!(
            event,
            tauri::WindowEvent::Focused(false) | tauri::WindowEvent::Destroyed
        ) && alive(&handle, epoch)
        {
            let state = handle.state::<AssistState>();
            let active = state.current.lock().unwrap().take().is_some();
            if active && matches!(event, tauri::WindowEvent::Focused(false)) {
                std::thread::spawn({
                    let handle = handle.clone();
                    move || {
                        if alive(&handle, epoch) {
                            dismiss_assist(&handle)
                        }
                    }
                });
            }
        }
    });
    let result = (|| {
        panel
            .set_position(*monitor.position())
            .map_err(|e| e.to_string())?;
        panel.set_size(*monitor.size()).map_err(|e| e.to_string())?;
        if !alive(app, epoch)
            || foreground_handle() != source_handle
            || initial.as_ref().is_some_and(|w| !window_still_owned(w))
        {
            return Err("The active window changed. Try again.".to_string());
        }
        *state.current.lock().unwrap() = Some(Context {
            epoch,
            origin,
            field: focused,
            windows,
            view,
        });
        panel.show().map_err(|e| e.to_string())?;
        panel.set_focus().map_err(|e| e.to_string())?;
        if !alive(app, epoch) {
            return Err("Assist was cancelled.".into());
        }
        if foreground_webview(app, "assist").is_none() {
            std::thread::sleep(Duration::from_millis(150));
            if alive(app, epoch) && foreground_webview(app, "assist").is_none() {
                if manual {
                    crate::runtime::show_home(app);
                }
                return Err("Windows kept focus. Return Home and choose Assist.".into());
            }
        }
        let _ = panel.emit("assist-ready", ());
        Ok(())
    })();
    if result.is_err() {
        if alive(app, epoch) {
            state.current.lock().unwrap().take();
        }
        let _ = panel.destroy();
    }
    result
}

pub fn assist_view(app: &AppHandle) -> Option<AssistView> {
    app.state::<AssistState>()
        .current
        .lock()
        .unwrap()
        .as_ref()
        .map(|c| c.view.clone())
}

pub fn assist_monitor(app: &AppHandle) -> Option<tauri::Monitor> {
    let main = app.get_webview_window("main")?;
    let name = app
        .state::<State>()
        .config
        .lock()
        .unwrap()
        .settings
        .monitor
        .clone();
    main.available_monitors()
        .ok()?
        .into_iter()
        .find(|m| m.name() == name.as_ref())
        .or_else(|| main.primary_monitor().ok().flatten())
}
pub fn move_to_tv(app: &AppHandle, w: &Window) -> bool {
    assist_monitor(app).is_some_and(|m| move_to_monitor(&m, w))
}
pub fn move_to_monitor(m: &tauri::Monitor, w: &Window) -> bool {
    if !window_still_owned(w) || !can_maximize(w.handle as HWND) {
        return false;
    }
    unsafe {
        let hwnd = w.handle as HWND;
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return false;
        }
        let pos = m.position();
        let size = m.size();
        let width = (rect.right - rect.left).clamp(1, size.width as i32);
        let height = (rect.bottom - rect.top).clamp(1, size.height as i32);
        let was_maximized = IsZoomed(hwnd) != 0;
        if was_maximized || IsIconic(hwnd) != 0 {
            ShowWindowAsync(hwnd, SW_RESTORE);
        }
        let moved = SetWindowPos(
            hwnd,
            std::ptr::null_mut(),
            pos.x + (size.width as i32 - width) / 2,
            pos.y + (size.height as i32 - height) / 2,
            width,
            height,
            SWP_NOACTIVATE | SWP_NOZORDER | SWP_ASYNCWINDOWPOS,
        ) != 0;
        if was_maximized {
            ShowWindowAsync(hwnd, SW_MAXIMIZE);
        }
        moved
    }
}
pub fn is_dialog(w: &Window) -> bool {
    unsafe {
        let hwnd = w.handle as HWND;
        let mut name = [0u16; 64];
        let n = GetClassNameW(hwnd, name.as_mut_ptr(), 64);
        !GetWindow(hwnd, GW_OWNER).is_null()
            || String::from_utf16_lossy(&name[..n.max(0) as usize]) == "#32770"
    }
}
pub fn focus_preferred(w: &Window, maximize: bool) -> bool {
    if !window_still_owned(w) {
        return false;
    }
    unsafe {
        let hwnd = w.handle as HWND;
        let popup = GetLastActivePopup(hwnd);
        if popup != hwnd
            && !popup.is_null()
            && IsWindowVisible(popup) != 0
            && IsWindowEnabled(popup) != 0
        {
            let mut pid = 0;
            GetWindowThreadProcessId(popup, &mut pid);
            if pid == w.process.pid {
                return focus_window(popup as isize, false);
            }
        }
        IsWindowEnabled(hwnd) != 0 && focus_window(w.handle, maximize)
    }
}

fn inject(
    app: &AppHandle,
    c: &Context,
    w: &Window,
    action: &str,
    text: &str,
) -> Result<(), String> {
    let mut keys = Vec::new();
    let mut add = |vk, scan, flags| {
        keys.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: scan,
                    dwFlags: flags,
                    ..Default::default()
                },
            },
        })
    };
    let modifier = match action {
        "altEnter" => Some(VK_MENU),
        "previous" => Some(VK_SHIFT),
        _ => None,
    };
    if let Some(key) = modifier {
        add(key, 0, 0)
    }
    if action == "type" {
        if !crate::assist::valid_text(text) {
            return Err("Enter a single line of text.".into());
        }
        for unit in text.encode_utf16() {
            add(0, unit, KEYEVENTF_UNICODE);
            add(0, unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP);
        }
    } else {
        let vk = match action {
            "altEnter" => VK_RETURN,
            "f11" => VK_F11,
            "next" | "previous" => VK_TAB,
            "erase" => VK_BACK,
            _ => return Err("Unknown shortcut.".into()),
        };
        add(vk, 0, 0);
        add(vk, 0, KEYEVENTF_KEYUP);
    }
    if let Some(key) = modifier {
        add(key, 0, KEYEVENTF_KEYUP)
    }
    let blocked = || {
        [VK_CONTROL, VK_MENU, VK_SHIFT, VK_LWIN, VK_RWIN]
            .into_iter()
            .any(|key| unsafe { GetAsyncKeyState(key as i32) < 0 })
    };
    let deadline = Instant::now() + Duration::from_millis(650);
    while blocked() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(15))
    }
    if matches!(action, "type" | "erase")
        && !c
            .field
            .as_ref()
            .zip(field(w))
            .is_some_and(|(expected, (current, _))| expected.matches(&current))
    {
        return Err("The text field changed. Select it and open the keyboard again.".into());
    }
    if blocked()
        || !alive(app, c.epoch)
        || !window_still_owned(w)
        || unsafe { GetForegroundWindow() } != w.handle as HWND
        || (action == "type" && child(w) != c.field.as_ref().map(|f| f.child))
    {
        return Err("Input cancelled. Check the active window and release any held keys.".into());
    }
    let size = std::mem::size_of::<INPUT>() as i32;
    let sent = unsafe { SendInput(keys.len() as u32, keys.as_ptr(), size) } as usize;
    if sent != keys.len() {
        if sent > 0 {
            for key in &keys[sent..] {
                if unsafe { key.Anonymous.ki.dwFlags } & KEYEVENTF_KEYUP != 0 {
                    unsafe { SendInput(1, key, size) };
                    if modifier.is_none() {
                        break;
                    }
                }
            }
        }
        return Err("Windows could not deliver all input. Check the field before retrying.".into());
    }
    Ok(())
}

pub fn operate(
    app: &AppHandle,
    action: &str,
    index: Option<usize>,
    text: &str,
) -> Result<Option<String>, String> {
    if action == "home" {
        crate::runtime::show_home(app);
        return Ok(None);
    }
    let state = app.state::<AssistState>();
    let ctx = state
        .current
        .lock()
        .unwrap()
        .take()
        .ok_or("Assist is no longer active.")?;
    let result = (|| {
        if foreground_webview(app, "assist").is_none() || !alive(app, ctx.epoch) {
            return Err("Assist lost focus.".into());
        }
        let target = if action == "switch" {
            index.and_then(|i| ctx.windows.get(i))
        } else {
            ctx.origin.as_ref()
        };
        if target.is_none() && action == "resume" {
            return Ok(None);
        }
        let w = target.ok_or("Window unavailable.")?;
        if !window_still_owned(w) || unsafe { IsWindowVisible(w.handle as HWND) } == 0 {
            return Err("The window closed.".into());
        }
        match action {
            "close" if ctx.view.external => request_window_close(w.handle as HWND)?,
            "restart" if ctx.view.restart => {
                let id = tracked(app, w).ok_or("The app changed.")?;
                return Ok(Some(id));
            }
            "resume" | "switch" | "maximize" | "move" | "type" | "next" | "previous" | "erase"
            | "altEnter" | "f11" => {
                if !focus_preferred(w, false) {
                    return Err("Windows kept focus. Open Assist and choose a window.".into());
                }
                match action {
                    "move" if !move_to_tv(app, w) => {
                        return Err("This window cannot be moved.".into())
                    }
                    "maximize" if !maximize(w) => {
                        return Err("This window cannot be maximized.".into())
                    }
                    "type" | "next" | "previous" | "erase" | "altEnter" | "f11" => {
                        inject(app, &ctx, w, action, text)?
                    }
                    _ => {}
                }
                let id = tracked(app, w);
                if id.is_some() || action == "switch" {
                    *app.state::<State>().active.lock().unwrap() = id;
                }
            }
            _ => return Err("Action unavailable for this window.".into()),
        }
        Ok(None)
    })();
    if alive(app, ctx.epoch) {
        dismiss_assist(app);
        if let Err(message) = &result {
            crate::runtime::show_home(app);
            let _ = app.emit_to("main", "native-error", message);
        }
    }
    result
}

pub fn start_auto_keyboard(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last = None;
        loop {
            std::thread::sleep(Duration::from_millis(650));
            if app.get_webview_window("assist").is_some() {
                continue;
            }
            if !app
                .state::<State>()
                .config
                .lock()
                .unwrap()
                .settings
                .auto_keyboard
            {
                last = None;
                continue;
            }
            let Some(w) = current_window().filter(|w| tracked(&app, w).is_some()) else {
                last = None;
                continue;
            };
            let Some((focused, true)) = field(&w) else {
                last = None;
                continue;
            };
            let key = (w.process, w.handle, focused.clone());
            if last.as_ref() != Some(&key) {
                last = Some(key);
                let _ = open(&app, true, Some((w, focused)));
            }
        }
    });
}

// A delayed window may appear behind the window exposed by minimizing Home.
// Only attempt focus while that same window is still in front.
pub fn foreground_handle() -> isize {
    unsafe { GetForegroundWindow() as isize }
}

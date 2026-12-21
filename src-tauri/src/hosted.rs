//! Full-screen server apps have separate WebView profiles and no launcher capabilities.
use tauri::{AppHandle, Manager, Url};

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use windows::mute_game;
#[cfg(windows)]
pub(crate) use windows::read_service;

#[derive(Clone, Copy)]
pub enum Service {
    Silo,
    RomM,
}

impl Service {
    pub fn label(self) -> &'static str {
        match self {
            Self::Silo => "silo",
            Self::RomM => "romm",
        }
    }
}

#[derive(Default)]
pub struct HostedWindows {
    silo: tokio::sync::Mutex<Option<Url>>,
    romm: tokio::sync::Mutex<Option<Url>>,
}

pub fn present(window: &tauri::WebviewWindow) -> Result<(), String> {
    window.set_fullscreen(true).map_err(|e| e.to_string())?;
    window
        .show()
        .and_then(|_| window.unminimize())
        .and_then(|_| window.set_focus())
        .map_err(|e| e.to_string())?;
    #[cfg(windows)]
    if let Ok(handle) = window.hwnd() {
        crate::platform::focus(handle.0 as isize);
    }
    window.as_ref().set_focus().map_err(|e| e.to_string())
}

pub async fn window_for(
    app: &AppHandle,
    service: Service,
    url: &Url,
) -> Result<tauri::WebviewWindow, String> {
    crate::platform::supported()?;
    let state = app.state::<HostedWindows>();
    let mut current = match service {
        Service::Silo => state.silo.lock().await,
        Service::RomM => state.romm.lock().await,
    };
    if let Some(window) = app.get_webview_window(service.label()) {
        if current.as_ref() == Some(url) {
            return Ok(window);
        }
        window.destroy().map_err(|e| e.to_string())?;
    }
    #[cfg(windows)]
    {
        let window = windows::open(app, service, url).await?;
        *current = Some(url.clone());
        Ok(window)
    }
    #[cfg(not(windows))]
    Err("Hosted apps require Windows.".into())
}

#[tauri::command]
pub async fn service_status(
    window: tauri::WebviewWindow,
    app: AppHandle,
    service: String,
    server: String,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("Check services from Canapey.".into());
    }
    let url = crate::silo_policy::address(&server)?;
    let (service, call) = match service.as_str() {
        "silo" => (Service::Silo, "window.canapeySiloStatus?.()"),
        "romm" => (Service::RomM, include_str!("hosted/romm-status.js")),
        _ => return Err("Unknown service.".into()),
    };
    // Checking Settings must never replace a running game or open a new window.
    let Some(view) = app.get_webview_window(service.label()) else {
        return Ok("saved".into());
    };
    #[cfg(windows)]
    {
        let result = read_service(&view, &url, call).await?;
        Ok(match result.as_str() {
            Some("connected") => "connected",
            Some("sign-in") => "sign-in",
            None if result.is_null() => "pending",
            _ => "unavailable",
        }
        .into())
    }
    #[cfg(not(windows))]
    {
        let _ = (view, url, call);
        Err("Hosted apps require Windows.".into())
    }
}

#[tauri::command]
pub async fn open_romm(
    window: tauri::WebviewWindow,
    app: AppHandle,
    server: String,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Open RomM from Canapey.".into());
    }
    let url = crate::silo_policy::address(&server)?;
    let window = window_for(&app, Service::RomM, &url).await?;
    present(&window)?;
    #[cfg(windows)]
    mute_game(&window, false);
    Ok(())
}

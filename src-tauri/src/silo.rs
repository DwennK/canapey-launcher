//! Silo owns authentication and playback. Only the launcher can create this window.
use tauri::AppHandle;

use crate::hosted::{present, window_for, Service};

#[tauri::command]
pub async fn open_silo(
    app: AppHandle,
    server: String,
    content_id: Option<String>,
    media_type: Option<String>,
) -> Result<(), String> {
    let url = crate::silo_policy::address(&server)?;
    let target = content_id
        .as_deref()
        .map(|id| crate::silo_policy::play_url(&url, id, media_type.as_deref()))
        .transpose()?;
    let window = window_for(&app, Service::Silo, &url).await?;
    if let Some(target) = target {
        window.navigate(target).map_err(|e| e.to_string())?;
    }
    present(&window)
}

#[tauri::command]
pub async fn silo_continue_watching(
    app: AppHandle,
    server: String,
) -> Result<serde_json::Value, String> {
    let url = crate::silo_policy::address(&server)?;
    let window = window_for(&app, Service::Silo, &url).await?;
    #[cfg(windows)]
    return crate::hosted::read_service(&window, &url, "window.canapeyContinueWatching?.()").await;
    #[cfg(not(windows))]
    {
        let _ = window;
        Err("Silo requires Windows.".into())
    }
}

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use windows::{navigation_press, playback_press};

#[tauri::command]
pub async fn silo_movies(
    app: AppHandle,
    server: String,
    token: Option<String>,
    ids: Option<Vec<String>>,
) -> Result<serde_json::Value, String> {
    let url = crate::silo_policy::address(&server)?;
    let selection = if let Some(ids) = ids {
        if ids.len() > 15 {
            return Err("Too many movies.".into());
        }
        for id in &ids {
            crate::silo_policy::play_url(&url, id, Some("movie"))?;
        }
        serde_json::json!({"token":token,"ids":ids})
    } else {
        serde_json::Value::Null
    };
    let window = window_for(&app, Service::Silo, &url).await?;
    #[cfg(windows)]
    return crate::hosted::read_service(
        &window,
        &url,
        &format!("window.canapeyMovies?.({selection})"),
    )
    .await;
    #[cfg(not(windows))]
    {
        let _ = (window, selection);
        Err("Silo requires Windows.".into())
    }
}

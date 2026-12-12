use super::*;

// Await the Silo page's read without granting remote content access to launcher IPC.
pub async fn read_silo(
    window: &tauri::WebviewWindow,
    url: &Url,
    movies: Option<serde_json::Value>,
) -> Result<serde_json::Value, String> {
    use ::windows::core::{w, HSTRING};
    let origin = serde_json::to_string(&url.origin().ascii_serialization()).unwrap();
    let call = match movies {
        Some(value) => format!("window.canapeyMovies?.({value})"),
        None => "window.canapeyContinueWatching?.()".into(),
    };
    let params = serde_json::json!({
        "expression": format!("location.origin === {origin} ? ({call} ?? null) : null"),
        "awaitPromise": true, "returnByValue": true
    });
    let (send, mut receive) = tokio::sync::mpsc::unbounded_channel();
    window
        .with_webview(move |view| unsafe {
            let complete = send.clone();
            let callback = webview2_com::CallDevToolsProtocolMethodCompletedHandler::create(
                Box::new(move |status, json| {
                    let _ = complete.send(status.map(|_| json).map_err(|e| e.to_string()));
                    Ok(())
                }),
            );
            let result = view.controller().CoreWebView2().and_then(|core| {
                core.CallDevToolsProtocolMethod(
                    w!("Runtime.evaluate"),
                    &HSTRING::from(params.to_string()),
                    &callback,
                )
            });
            if let Err(error) = result {
                let _ = send.send(Err(error.to_string()));
            }
        })
        .map_err(|e| e.to_string())?;
    let json = tokio::time::timeout(std::time::Duration::from_secs(21), receive.recv())
        .await
        .map_err(|_| "Silo read timed out.")?
        .ok_or("Silo window closed.")??;
    let mut response: serde_json::Value = serde_json::from_str(&json).map_err(|e| e.to_string())?;
    if response.get("exceptionDetails").is_some() {
        return Err("Silo row unavailable.".into());
    }
    Ok(response["result"]["value"].take())
}

// Deliver a complete key to this Chromium instance. No Windows keyboard injection,
// held hotkey modifiers or second trip through RegisterHotKey.
pub fn navigation_press(window: &tauri::WebviewWindow, action: &str) -> Result<(), String> {
    use ::windows::core::{w, HSTRING};
    let (key, vk) = match action {
        "up" => ("ArrowUp", 38),
        "down" => ("ArrowDown", 40),
        "left" => ("ArrowLeft", 37),
        "right" => ("ArrowRight", 39),
        "accept" => ("Enter", 13),
        "back" => ("Escape", 27),
        "playPause" => ("MediaPlayPause", 0xB3),
        "previousTrack" => ("MediaTrackPrevious", 0xB1),
        "nextTrack" => ("MediaTrackNext", 0xB0),
        "stop" => ("MediaStop", 0xB2),
        _ => return Err("Unsupported Silo navigation key.".into()),
    };
    // Both callers run on ordered input workers. Wait there for Chromium to acknowledge
    // each edge, so the next press cannot overtake the previous release.
    for edge in ["keyDown", "keyUp"] {
        let params = serde_json::json!({
            "type": edge, "key": key, "code": key, "windowsVirtualKeyCode": vk,
            "text": if edge == "keyDown" && vk == 13 { "\r" } else { "" }
        });
        let (done, received) = std::sync::mpsc::channel();
        window
            .with_webview(move |view| unsafe {
                let ack = done.clone();
                let callback = webview2_com::CallDevToolsProtocolMethodCompletedHandler::create(
                    Box::new(move |result, _| {
                        let _ = ack.send(result.map_err(|e| e.to_string()));
                        Ok(())
                    }),
                );
                let result = view.controller().CoreWebView2().and_then(|core| {
                    core.CallDevToolsProtocolMethod(
                        w!("Input.dispatchKeyEvent"),
                        &HSTRING::from(params.to_string()),
                        &callback,
                    )
                });
                if let Err(error) = result {
                    let _ = done.send(Err(error.to_string()));
                }
            })
            .map_err(|e| e.to_string())?;
        received
            .recv_timeout(std::time::Duration::from_secs(2))
            .map_err(|e| e.to_string())??;
    }
    Ok(())
}

// Called on the ordered input worker, never the WebView2 UI thread.
pub fn playback_press(app: &AppHandle, action: &str) -> Result<(), String> {
    if matches!(action, "playPause" | "previousTrack" | "nextTrack" | "stop") {
        if let Some(window) = crate::platform::foreground_webview(app, "silo") {
            return navigation_press(&window, action);
        }
    }
    crate::platform::media_command(action)
}

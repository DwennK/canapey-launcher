use super::*;
use ::windows::core::Interface;
use tauri::{webview::NewWindowResponse, Emitter, WebviewUrl, WebviewWindowBuilder};
use webview2_com::{
    AcceleratorKeyPressedEventHandler, Microsoft::Web::WebView2::Win32::*,
    NavigationCompletedEventHandler,
};

// Muting the WebView also covers Web Audio used by in-browser emulators.
pub fn mute_game(window: &tauri::WebviewWindow, muted: bool) {
    let _ = window.with_webview(move |view| unsafe {
        if let Ok(audio) = view
            .controller()
            .CoreWebView2()
            .and_then(|core| core.cast::<ICoreWebView2_8>())
        {
            let _ = audio.SetIsMuted(muted);
        }
    });
}

pub async fn open(
    app: &AppHandle,
    service: Service,
    url: &Url,
) -> Result<tauri::WebviewWindow, String> {
    let origin = url.origin();
    // Install the native error and keyboard handlers before the first network request.
    let blank = Url::parse("about:blank").unwrap();
    let mut builder = WebviewWindowBuilder::new(app, service.label(), WebviewUrl::External(blank))
        .title(match service {
            Service::Silo => "Silo",
            Service::RomM => "RomM",
        })
        .visible(false)
        .focused(false)
        .decorations(false)
        .data_directory(
            app.path()
                .app_local_data_dir()
                .map_err(|e| e.to_string())?
                .join(format!("{}-webview", service.label())),
        );
    if let Service::Silo = service {
        builder = builder.initialization_script(format!(
            "if (window === top && location.origin === {}) {{ {} {} }}",
            serde_json::to_string(&origin.ascii_serialization()).unwrap(),
            include_str!("../silo/navigation.js"),
            include_str!("../silo/continue-watching.js")
        ));
    }
    let window = builder
        .on_navigation(move |next| crate::silo_policy::allows_navigation(&origin, next))
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .build()
        .map_err(|e| e.to_string())?;
    let result = async {
        install_handlers(app, service, &window).await?;
        if let Some(monitor) = app
            .get_webview_window("main")
            .and_then(|w| w.current_monitor().ok().flatten())
        {
            window
                .set_position(*monitor.position())
                .map_err(|e| e.to_string())?;
        }
        window.navigate(url.clone()).map_err(|e| e.to_string())
    }
    .await;
    if result.is_err() {
        let _ = window.destroy();
    }
    result.map(|()| window)
}

async fn install_handlers(
    app: &AppHandle,
    service: Service,
    window: &tauri::WebviewWindow,
) -> Result<(), String> {
    let handle = app.clone();
    let hwnd = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
    let (send, receive) = tokio::sync::oneshot::channel();
    window
        .with_webview(move |view| {
            let result = register_handlers(view.controller(), handle, service, hwnd);
            let _ = send.send(result.map_err(|e| e.to_string()));
        })
        .map_err(|e| e.to_string())?;
    receive.await.map_err(|e| e.to_string())?
}

fn register_handlers(
    controller: ICoreWebView2Controller,
    app: AppHandle,
    service: Service,
    hwnd: isize,
) -> ::windows::core::Result<()> {
    let home = app.clone();
    unsafe {
        let mut token = 0;
        controller.add_AcceleratorKeyPressed(
            &AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let mut key = 0;
                args.VirtualKey(&mut key)?;
                if key == 0x24 {
                    args.SetHandled(true)?;
                    let mut kind = COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN;
                    let mut physical = COREWEBVIEW2_PHYSICAL_KEY_STATUS::default();
                    args.KeyEventKind(&mut kind)?;
                    args.PhysicalKeyStatus(&mut physical)?;
                    if kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN
                        && !physical.WasKeyDown.as_bool()
                    {
                        let app = home.clone();
                        tauri::async_runtime::spawn(async move {
                            crate::runtime::show_home(&app);
                        });
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
        controller.CoreWebView2()?.add_NavigationCompleted(
            &NavigationCompletedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    let mut success = Default::default();
                    let mut status = COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN;
                    let mut http = 0;
                    args.IsSuccess(&mut success)?;
                    args.WebErrorStatus(&mut status)?;
                    if let Ok(response) = args.cast::<ICoreWebView2NavigationCompletedEventArgs2>()
                    {
                        response.HttpStatusCode(&mut http)?;
                    }
                    if (!success.as_bool()
                        && status != COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED)
                        || http >= 400
                    {
                        let app = app.clone();
                        tauri::async_runtime::spawn(async move {
                            unavailable(app, service, hwnd);
                        });
                    }
                }
                Ok(())
            })),
            &mut token,
        )
    }
}

fn unavailable(app: AppHandle, service: Service, hwnd: isize) {
    // A callback queued by an old window must never close its replacement.
    let Some(window) = app.get_webview_window(service.label()) else {
        return;
    };
    if window.hwnd().ok().map(|h| h.0 as isize) != Some(hwnd) {
        return;
    }
    let focused = crate::platform::foreground_webview(&app, service.label()).is_some();
    let _ = window.destroy();
    if focused {
        crate::runtime::show_home(&app);
        let _ = app.emit_to(
            "main",
            format!("{}-unavailable", service.label()).as_str(),
            (),
        );
    }
}

// Await a fixed same-origin read without granting remote content access to launcher IPC.
pub(crate) async fn read_service(
    window: &tauri::WebviewWindow,
    url: &Url,
    call: &str,
) -> Result<serde_json::Value, String> {
    use ::windows::core::{w, HSTRING};
    let origin = serde_json::to_string(&url.origin().ascii_serialization()).unwrap();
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
        .map_err(|_| "Service read timed out.")?
        .ok_or("Service window closed.")??;
    let mut response: serde_json::Value = serde_json::from_str(&json).map_err(|e| e.to_string())?;
    if response.get("exceptionDetails").is_some() {
        return Err("Service unavailable.".into());
    }
    Ok(response["result"]["value"].take())
}

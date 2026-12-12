//! A short-lived LAN relay. Only the main window runs the game and controls playback.
//! Phone connections have no route to Tauri, the Silo origin or other guests' messages.
use axum::{
    body::Bytes,
    extract::{
        ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::{header, HeaderMap, StatusCode},
    response::{Html, IntoResponse, Response},
    routing::get,
    Router,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use serde_json::{json, Value};
use std::future::IntoFuture;
use std::{
    collections::HashMap,
    net::Ipv4Addr,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tokio::{
    net::TcpListener,
    sync::{mpsc, watch, Semaphore},
    time::timeout,
};
use uuid::Uuid;

type Sockets = Arc<Mutex<HashMap<Uuid, mpsc::Sender<String>>>>;

#[derive(Clone)]
struct Relay {
    origin: String,
    secret: String,
    script: Bytes,
    style: Bytes,
    slots: Arc<Semaphore>,
    sockets: Sockets,
    events: mpsc::Sender<Value>,
    stop: watch::Receiver<()>,
}

#[derive(Serialize)]
pub struct Invite {
    pub id: Uuid,
    pub url: String,
    pub qr: String,
}

pub struct Room {
    pub invite: Invite,
    sockets: Sockets,
    events: mpsc::Receiver<Value>,
    stop: watch::Sender<()>,
    heartbeat: watch::Sender<Instant>,
}

async fn socket(mut ws: WebSocket, mut relay: Relay) {
    let Ok(Some(Ok(Message::Text(token)))) = timeout(Duration::from_secs(5), ws.recv()).await
    else {
        return;
    };
    if token.as_str() != relay.secret {
        return;
    }
    let id = Uuid::new_v4();
    let (tx, mut rx) = mpsc::channel::<String>(8);
    relay.sockets.lock().unwrap().insert(id, tx);
    let mut last = Instant::now();
    let mut burst = 0;
    loop {
        tokio::select! {
            _ = relay.stop.changed() => {
                let frame = CloseFrame {code:1000,reason:"Room ended".into()};
                let _ = timeout(Duration::from_secs(2), ws.send(Message::Close(Some(frame)))).await;
                break;
            },
            outgoing = rx.recv() => {
                let Some(data) = outgoing else {break};
                if !matches!(timeout(Duration::from_secs(5),ws.send(Message::Text(data.into()))).await, Ok(Ok(()))) {break}
            }
            incoming = timeout(Duration::from_secs(45), ws.recv()) => {
                let Ok(Some(Ok(message))) = incoming else {break};
                let data = match message {
                    Message::Text(data) => data,
                    Message::Ping(_) | Message::Pong(_) => continue,
                    _ => break
                };
                if last.elapsed() >= Duration::from_secs(1) { last = Instant::now(); burst = 0; }
                burst += 1;
                if burst > 12 { break; }
                if data == "ping" {
                    if !matches!(timeout(Duration::from_secs(5),ws.send(Message::Text("pong".into()))).await, Ok(Ok(()))) {break}
                    continue;
                }
                let Ok(action) = serde_json::from_str::<Value>(&data) else {break};
                if !action.is_object() || relay.events.try_send(json!({"id":id,"action":action})).is_err() {break}
            }
        }
    }
    relay.sockets.lock().unwrap().remove(&id);
    let _ = relay.events.send(json!({"id":id})).await;
}

async fn upgrade(State(relay): State<Relay>, headers: HeaderMap, ws: WebSocketUpgrade) -> Response {
    if headers.get(header::ORIGIN).and_then(|v| v.to_str().ok()) != Some(&relay.origin)
        || headers.get(header::HOST).and_then(|v| v.to_str().ok())
            != relay.origin.strip_prefix("http://")
    {
        return StatusCode::FORBIDDEN.into_response();
    }
    let Ok(permit) = relay.slots.clone().try_acquire_owned() else {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    };
    ws.max_message_size(4096)
        .max_frame_size(4096)
        .on_upgrade(move |ws| async move {
            let _slot = permit;
            socket(ws, relay).await;
        })
}

async fn page(State(relay): State<Relay>) -> impl IntoResponse {
    let ws = relay.origin.replacen("http://", "ws://", 1);
    ([(header::CONTENT_SECURITY_POLICY,format!("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; connect-src {ws}; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")),
      (header::REFERRER_POLICY,"no-referrer".into()),(header::CACHE_CONTROL,"no-store".into())],
     Html(r##"<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#11131a"><title>Canapey</title><link rel="icon" href="data:,"><link rel="stylesheet" href="/phone.css"><body><div id="app"></div><script src="/phone.js"></script></body></html>"##))
}

impl Room {
    pub async fn start(address: Ipv4Addr, script: String, style: String) -> Result<Self, String> {
        let listener = TcpListener::bind((address, 0))
            .await
            .map_err(|e| e.to_string())?;
        let origin = format!(
            "http://{}",
            listener.local_addr().map_err(|e| e.to_string())?
        );
        let secret = Uuid::new_v4().simple().to_string();
        let url = format!("{origin}/#{secret}");
        let svg = qrcode::QrCode::new(&url)
            .map_err(|e| e.to_string())?
            .render::<qrcode::render::svg::Color>()
            .min_dimensions(400, 400)
            .build();
        let invite = Invite {
            id: Uuid::new_v4(),
            url,
            qr: format!("data:image/svg+xml;base64,{}", STANDARD.encode(svg)),
        };
        let (events, rx) = mpsc::channel(128);
        let (stop, mut shutdown) = watch::channel(());
        let (heartbeat, pulse) = watch::channel(Instant::now());
        let sockets = Sockets::default();
        let relay = Relay {
            origin,
            secret,
            script: script.into(),
            style: style.into(),
            slots: Arc::new(Semaphore::new(24)),
            events,
            stop: shutdown.clone(),
            sockets: sockets.clone(),
        };
        let app = Router::new()
            .route("/", get(page))
            .route("/room", get(upgrade))
            .route(
                "/phone.js",
                get(|State(r): State<Relay>| async move {
                    (
                        [
                            (header::CONTENT_TYPE, "text/javascript; charset=utf-8"),
                            (header::CACHE_CONTROL, "no-store"),
                        ],
                        r.script,
                    )
                }),
            )
            .route(
                "/phone.css",
                get(|State(r): State<Relay>| async move {
                    (
                        [
                            (header::CONTENT_TYPE, "text/css; charset=utf-8"),
                            (header::CACHE_CONTROL, "no-store"),
                        ],
                        r.style,
                    )
                }),
            )
            .with_state(relay);
        let expired = stop.clone();
        tokio::spawn(async move {
            let server = axum::serve(listener, app).into_future();
            tokio::pin!(server);
            loop {
                tokio::select! {
                    _ = &mut server => break,
                    _ = shutdown.changed() => break,
                    _ = tokio::time::sleep(Duration::from_secs(15)) => {
                        if pulse.borrow().elapsed() > Duration::from_secs(60) {break}
                    }
                }
            }
            let _ = expired.send(());
        });
        Ok(Self {
            invite,
            sockets,
            events: rx,
            stop,
            heartbeat,
        })
    }

    pub fn exchange(&mut self, messages: HashMap<Uuid, String>) -> Result<Vec<Value>, String> {
        self.heartbeat
            .send(Instant::now())
            .map_err(|_| "Room closed")?;
        let mut sockets = self.sockets.lock().unwrap();
        for (id, message) in messages {
            if sockets
                .get(&id)
                .is_some_and(|s| s.try_send(message).is_err())
            {
                sockets.remove(&id);
            }
        }
        let mut events = Vec::new();
        while let Ok(event) = self.events.try_recv() {
            events.push(event)
        }
        Ok(events)
    }
}

impl Drop for Room {
    fn drop(&mut self) {
        let _ = self.stop.send(());
    }
}

#[cfg(feature = "desktop")]
pub mod desktop {
    use super::*;
    pub type Rooms = Mutex<Option<Room>>;
    #[tauri::command]
    pub async fn start_movie_room(
        state: tauri::State<'_, Rooms>,
        script: String,
        style: String,
    ) -> Result<Value, String> {
        #[cfg(windows)]
        let address =
            tokio::task::spawn_blocking(|| crate::apple_remote_desktop::windows::networks(None))
                .await
                .map_err(|e| e.to_string())??
                .into_iter()
                .find_map(|network| {
                    network
                        .address
                        .parse::<Ipv4Addr>()
                        .ok()
                        .filter(Ipv4Addr::is_private)
                });
        #[cfg(not(windows))]
        let address = None;
        let room = Room::start(address.ok_or("Private network required")?, script, style).await?;
        let invite = json!(room.invite);
        state.lock().unwrap().replace(room);
        Ok(invite)
    }

    #[tauri::command]
    pub fn movie_exchange(
        state: tauri::State<'_, Rooms>,
        id: Uuid,
        messages: HashMap<Uuid, String>,
    ) -> Result<Vec<Value>, String> {
        state
            .lock()
            .unwrap()
            .as_mut()
            .filter(|r| r.invite.id == id)
            .ok_or("Room closed")?
            .exchange(messages)
    }

    #[tauri::command]
    pub fn stop_movie_room(state: tauri::State<'_, Rooms>, id: Uuid) {
        let mut rooms = state.lock().unwrap();
        if rooms.as_ref().is_some_and(|r| r.invite.id == id) {
            rooms.take();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use futures_util::{SinkExt, StreamExt};
    use tokio_tungstenite::{
        connect_async,
        tungstenite::{client::IntoClientRequest, Message as Frame},
    };

    #[tokio::test]
    async fn relay_requires_room_origin_and_secret_and_routes_replies_to_one_socket() {
        let mut room = Room::start(Ipv4Addr::LOCALHOST, "js".into(), "css".into())
            .await
            .unwrap();
        let (origin, token) = room.invite.url.split_once("/#").unwrap();
        let endpoint = origin.replace("http://", "ws://") + "/room";
        let request = |origin: &str| {
            let mut req = endpoint.clone().into_client_request().unwrap();
            req.headers_mut().insert("origin", origin.parse().unwrap());
            req
        };
        assert!(connect_async(request("http://example.test")).await.is_err());
        let (mut wrong, _) = connect_async(request(origin)).await.unwrap();
        wrong.send(Frame::text("wrong")).await.unwrap();
        assert!(!matches!(
            timeout(Duration::from_secs(2), wrong.next()).await.unwrap(),
            Some(Ok(Frame::Text(_)))
        ));
        let (mut a, _) = connect_async(request(origin)).await.unwrap();
        let (mut b, _) = connect_async(request(origin)).await.unwrap();
        for ws in [&mut a, &mut b] {
            ws.send(Frame::text(token.to_string())).await.unwrap();
        }
        a.send(Frame::text(r#"{"type":"hello","id":"other"}"#))
            .await
            .unwrap();
        let event = timeout(Duration::from_secs(2), room.events.recv())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(event["action"]["id"], "other");
        let socket = serde_json::from_value(event["id"].clone()).unwrap();
        room.exchange(HashMap::from([(socket, "private".into())]))
            .unwrap();
        assert_eq!(
            timeout(Duration::from_secs(2), a.next())
                .await
                .unwrap()
                .unwrap()
                .unwrap(),
            Frame::text("private")
        );
        assert!(timeout(Duration::from_millis(100), b.next()).await.is_err());
        drop(room);
        assert!(timeout(Duration::from_secs(2), a.next()).await.is_ok());
    }
}

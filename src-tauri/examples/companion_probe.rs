//! Loopback-only interoperability fixture. Not part of the installer.
use canapey_lib::apple_remote::{server::Server, Hub, Identity};
use std::sync::{Arc, Mutex};

async fn start(saved: Arc<Mutex<Identity>>) -> (Arc<Hub>, Server) {
    let identity = saved.lock().unwrap().clone();
    let hub = Hub::new(
        identity,
        Arc::new(move |identity| {
            *saved.lock().unwrap() = identity.clone();
            Ok(())
        }),
        Arc::new(|a| println!("{}", serde_json::json!({"action":a}))),
    )
    .unwrap();
    let server = Server::bind(
        "127.0.0.1".parse().unwrap(),
        "Canapey test".into(),
        hub.clone(),
        false,
    )
    .await
    .unwrap();
    println!("{}", serde_json::json!({"port":server.address.port()}));
    (hub, server)
}

#[tokio::main]
async fn main() {
    let saved = Arc::new(Mutex::new(Identity::new()));
    let (mut hub, mut server) = start(saved.clone()).await;
    let (tx, mut rx) = tokio::sync::mpsc::channel(8);
    std::thread::spawn(move || {
        for line in std::io::stdin().lines() {
            let Ok(line) = line else { break };
            if tx.blocking_send(line).is_err() {
                break;
            }
        }
    });
    while let Some(line) = rx.recv().await {
        match line.as_str() {
            "status" => println!("{}", serde_json::json!({"status": hub.status()})),
            "restart" => {
                server.stop().await;
                (hub, server) = start(saved.clone()).await;
            }
            "pair" => {
                hub.begin_pairing().unwrap();
                println!("{}", serde_json::json!({"pairing":hub.status()}));
            }
            "search" => {
                hub.keyboard
                    .set_field(Some(canapey_lib::apple_remote::keyboard::SearchField {
                        id: uuid::Uuid::new_v4(),
                        text: "Pl".into(),
                    }))
                    .unwrap();
                println!("{}", serde_json::json!({"focused":true}));
            }
            "blur" => {
                hub.keyboard.set_field(None).unwrap();
                println!("{}", serde_json::json!({"focused":false}));
            }
            "cancel" => hub.cancel_pairing(),
            "revoke" => {
                for d in hub.status().devices {
                    hub.revoke(&d.id).unwrap();
                }
                println!("{}", serde_json::json!({"revoked":true}));
            }
            "quit" => break,
            _ => {}
        }
    }
    server.stop().await;
}

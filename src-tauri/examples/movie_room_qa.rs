//! Test adapter for scripts/qa-movie-match.cjs. IPC travels over stdin/stdout only.
use canapey_lib::movie_room::Room;
use serde_json::{json, Value};
use std::io::{self, BufRead};
use std::net::Ipv4Addr;

#[tokio::main]
async fn main() {
    let mut room: Option<Room> = None;
    for line in io::stdin().lock().lines().map_while(Result::ok) {
        let request: Value = serde_json::from_str(&line).unwrap();
        let response = match request["cmd"].as_str().unwrap() {
            "start_movie_room" => {
                let active = Room::start(
                    Ipv4Addr::LOCALHOST,
                    request["script"].as_str().unwrap().into(),
                    request["style"].as_str().unwrap().into(),
                )
                .await
                .unwrap();
                let invite = json!(active.invite);
                room = Some(active);
                invite
            }
            "movie_exchange" => {
                let messages = serde_json::from_value(request["messages"].clone()).unwrap();
                json!(room.as_mut().unwrap().exchange(messages).unwrap())
            }
            "stop_movie_room" => {
                room.take();
                Value::Null
            }
            _ => panic!("Unexpected command"),
        };
        println!("{response}");
    }
}

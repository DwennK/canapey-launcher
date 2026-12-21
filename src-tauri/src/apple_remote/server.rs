use super::{
    auth::{Auth, Cipher},
    codec::{self, dict, Value},
    session::{self, Session},
    AttemptState, Error, Hub, Result,
};
use mdns_sd::{IfKind, ServiceDaemon, ServiceInfo};
use std::{
    net::{IpAddr, SocketAddr},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc,
    },
    time::{Duration, Instant},
};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    sync::{watch, Semaphore},
    task::{JoinHandle, JoinSet},
};
static CONNECTION: AtomicU64 = AtomicU64::new(1);
const NO_OP: u8 = 1;
const SERVICE: &str = "_companion-link._tcp.local.";

// Keep cached discovery records useful across restarts. Derive the preferred
// dynamic port from the public receiver ID without changing stored pairings.
async fn listen(ip: IpAddr, receiver: &str) -> Result<TcpListener> {
    let id = uuid::Uuid::parse_str(receiver).map_err(|_| Error::Storage)?;
    for bytes in id.as_bytes().rchunks_exact(2).take(4) {
        let port = 0xc000 | u16::from_be_bytes([bytes[0], bytes[1]]);
        match TcpListener::bind((ip, port)).await {
            Ok(listener) => return Ok(listener),
            Err(e)
                if matches!(
                    e.kind(),
                    std::io::ErrorKind::AddrInUse | std::io::ErrorKind::PermissionDenied
                ) =>
            {
                continue
            }
            Err(e) => return Err(e.into()),
        }
    }
    Ok(TcpListener::bind((ip, 0)).await?)
}

pub struct Server {
    pub address: SocketAddr,
    stop: watch::Sender<bool>,
    task: Option<JoinHandle<()>>,
    mdns: Option<(ServiceDaemon, String)>,
    monitor: Option<mdns_sd::Receiver<mdns_sd::DaemonEvent>>,
}
impl Server {
    /// `advertise=false` is reserved for loopback interoperability tests.
    pub async fn bind(ip: IpAddr, name: String, hub: Arc<Hub>, advertise: bool) -> Result<Self> {
        let listener = listen(ip, &hub.identity().id).await?;
        let address = listener.local_addr()?;
        let mut monitor = None;
        let mdns = if advertise {
            let identity = hub.identity();
            let daemon = ServiceDaemon::new().map_err(|_| Error::Io)?;
            let published = (|| {
                monitor = Some(daemon.monitor().map_err(|_| Error::Io)?);
                daemon
                    .disable_interface(IfKind::All)
                    .map_err(|_| Error::Io)?;
                daemon
                    .enable_interface(IfKind::Addr(ip))
                    .map_err(|_| Error::Io)?;
                let host = format!("canapey-{}.local.", identity.id.to_lowercase());
                let properties: std::collections::HashMap<_, _> =
                    session::txt(&identity).into_iter().collect();
                let info = ServiceInfo::new(SERVICE, &name, &host, ip, address.port(), properties)
                    .map_err(|_| Error::Io)?;
                let fullname = info.get_fullname().to_string();
                daemon.register(info).map_err(|_| Error::Io)?;
                Ok(fullname)
            })();
            match published {
                Ok(fullname) => Some((daemon, fullname)),
                Err(e) => {
                    let _ = daemon.shutdown();
                    return Err(e);
                }
            }
        } else {
            None
        };
        hub.inner.lock().unwrap().last_attempt = None;
        let (stop, mut stopping) = watch::channel(false);
        let task = tokio::spawn(async move {
            let permits = Arc::new(Semaphore::new(4));
            let mut connections = JoinSet::new();
            loop {
                tokio::select! {
                    _=stopping.changed()=>break,
                    result=listener.accept()=>{
                        let Ok((stream,_))=result else{break};
                        let id = CONNECTION.fetch_add(1, Ordering::Relaxed);
                        let Ok(permit) = permits.clone().try_acquire_owned() else {
                            hub.record_attempt(id, AttemptState::Busy);
                            continue;
                        };
                        hub.record_attempt(id, AttemptState::Contact);
                        let hub = hub.clone();
                        let name = name.clone();
                        let stop = stopping.clone();
                        connections.spawn(async move {
                            let _permit = permit;
                            if let Err(error) = connection(stream, hub.clone(), name, stop, id).await {
                                hub.finish_attempt(id, error);
                            }
                        });
                    },
                    Some(_)=connections.join_next(),if !connections.is_empty()=>{}
                }
            }
            // Cancellation drops every Session, releasing held controls.
            connections.abort_all();
            while connections.join_next().await.is_some() {}
        });
        Ok(Self {
            address,
            stop,
            task: Some(task),
            mdns,
            monitor,
        })
    }
    pub fn health_error(&self) -> Option<String> {
        if self.task.as_ref().is_some_and(|task| task.is_finished()) {
            return Some("The remote service stopped. Retrying.".into());
        }
        if let Some(monitor) = &self.monitor {
            while let Ok(event) = monitor.try_recv() {
                if let mdns_sd::DaemonEvent::Error(error) = event {
                    return Some(format!("mDNS discovery unavailable: {error}"));
                }
            }
        }
        None
    }
    pub async fn stop(mut self) {
        let _ = self.stop.send(true);
        if let Some(task) = self.task.take() {
            let _ = task.await;
        }
    }
}
impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.stop.send(true);
        if let Some((daemon, name)) = self.mdns.take() {
            let _ = daemon.unregister(&name);
            let _ = daemon.shutdown();
        }
    }
}
struct Connected {
    hub: Arc<Hub>,
    id: u64,
}
impl Drop for Connected {
    fn drop(&mut self) {
        self.hub.connected(self.id, None);
    }
}
async fn connection(
    stream: TcpStream,
    hub: Arc<Hub>,
    name: String,
    mut stop: watch::Receiver<bool>,
    id: u64,
) -> Result<()> {
    let _guard = Connected {
        hub: hub.clone(),
        id,
    };
    let port = stream.local_addr()?.port();
    let (mut reader, mut writer) = stream.into_split();
    let mut focus = hub.keyboard.focus.subscribe();
    let mut keyboard_subscribed = false;
    let mut auth = Auth::default();
    let mut cipher = None;
    let mut ticket = None;
    let mut changes = hub.changes.subscribe();
    let mut session = Session::new(hub.actions.clone(), id);
    let handshake_deadline = Instant::now() + Duration::from_secs(30);
    let mut bucket = Instant::now();
    let mut frames = 0;
    loop {
        if *stop.borrow() {
            return Ok(());
        }
        if let Some(client) = &auth.authenticated {
            if !hub.allowed(client) {
                return Err(Error::Auth);
            }
        }
        // Only an explicitly opened, matching PIN window extends the handshake.
        let deadline = match (auth.authenticated.is_none(), ticket) {
            (true, Some(ticket)) => hub.pairing_deadline(ticket).ok_or(Error::Auth)?,
            _ => handshake_deadline,
        };
        if auth.authenticated.is_none() && Instant::now() >= deadline {
            return Err(Error::Auth);
        }
        // read_frame must not be cancelled on an ordinary status update: it may
        // already have consumed part of a TCP frame. Only terminate on revocation.
        let (header, mut bytes) = {
            let read = read_frame(&mut reader);
            tokio::pin!(read);
            loop {
                tokio::select! {
                    _=stop.changed()=>return Ok(()),
                    _=changes.changed()=>{
                        if auth.authenticated.as_ref().is_some_and(|client| !hub.allowed(client))
                            || (auth.authenticated.is_none() && ticket.is_some_and(|t| hub.pairing_deadline(t).is_none())) {
                            return Err(Error::Auth);
                        }
                    },
                    _=focus.changed(), if keyboard_subscribed => {
                        if !hub.connection_allowed(id) { return Err(Error::Auth); }
                        let content = hub.keyboard.content()?;
                        let event = if content.get("_tiD").is_ok() { "_tiStarted" } else { "_tiStopped" };
                        let message = dict([("_i", event.into()), ("_x", 0.into()), ("_t", 1.into()), ("_c", content)]);
                        write_frame(&mut writer, 8, &message, &mut cipher).await?;
                    }
                    result=&mut read=>break result?,
                    _=tokio::time::sleep_until(tokio::time::Instant::from_std(deadline)),if auth.authenticated.is_none()=>return Err(Error::Auth)
                }
            }
        };
        if auth
            .authenticated
            .as_ref()
            .is_some_and(|client| !hub.allowed(client))
        {
            return Err(Error::Auth);
        }
        let frame = header[0];
        if bucket.elapsed() >= Duration::from_secs(1) {
            bucket = Instant::now();
            frames = 0;
        }
        frames += 1;
        if frames > 256 {
            return Err(Error::Limit);
        }
        // Empty Companion NoOp frames carry no authentication tag and consume no nonce.
        if frame == NO_OP && bytes.is_empty() {
            continue;
        }
        if let Some(cipher) = cipher.as_mut() {
            bytes = cipher.decrypt(&header, &bytes)?;
        }
        if frame == NO_OP {
            continue;
        }
        let message = codec::decode(&bytes)?;
        if matches!(frame, 3..=6) {
            let pin = if frame == 3 || frame == 4 {
                let pin = hub.pin(frame == 3, &mut ticket).inspect_err(|error| {
                    if frame == 3 && matches!(error, Error::Auth) {
                        hub.record_attempt(id, AttemptState::PairingClosed);
                    }
                })?;
                Some(zeroize::Zeroizing::new(pin))
            } else {
                None
            };
            let reply = auth.handle(
                frame,
                &message,
                &hub.identity(),
                pin.as_ref().map(|s| s.as_str()),
                &name,
            );
            match reply {
                Ok(reply) => {
                    if let Some((client, key)) = reply.paired {
                        hub.paired(client, key, ticket)?;
                    }
                    write_frame(&mut writer, reply.frame, &reply.message, &mut cipher).await?;
                    if let Some(new) = reply.cipher {
                        cipher = Some(new);
                        hub.record_attempt(id, AttemptState::Verified);
                        hub.connected(id, auth.authenticated.clone());
                    }
                }
                Err(error) => {
                    let seq = codec::tlv_decode(message.get("_pd")?.bytes()?)
                        .ok()
                        .and_then(|m| m.get(&6).and_then(|v| v.first()).copied())
                        .unwrap_or(1)
                        .saturating_add(1);
                    let message = dict([(
                        "_pd",
                        Value::Bytes(codec::tlv_encode(&[(6, &[seq]), (7, &[2])])),
                    )]);
                    let _ = write_frame(
                        &mut writer,
                        if frame <= 4 { 4 } else { 6 },
                        &message,
                        &mut cipher,
                    )
                    .await;
                    return Err(error);
                }
            }
        } else if frame == 8 && auth.authenticated.is_some() {
            codec::validate_xid(&message)?;
            // Replies are matched by transaction ID and may omit _i. They
            // never represent input, even when an identifier is echoed.
            if matches!(message.get("_t"), Ok(Value::Int(3))) {
                continue;
            }
            let ident = message.get("_i")?.text()?;
            match ident {
                "_tiStart" | "_tiStop" if message.get("_t")?.uint()? == 2 => {
                    keyboard_subscribed = ident == "_tiStart";
                    focus.borrow_and_update();
                    let content = if keyboard_subscribed {
                        hub.keyboard.content()?
                    } else {
                        dict([])
                    };
                    let reply = dict([
                        ("_t", 3.into()),
                        ("_x", message.get("_x")?.clone()),
                        ("_c", content),
                    ]);
                    write_frame(&mut writer, 8, &reply, &mut cipher).await?;
                    continue;
                }
                "_tiC" => {
                    if keyboard_subscribed && message.get("_t")?.uint()? == 1 {
                        hub.keyboard
                            .edit(message.get("_c")?.get("_tiD")?.bytes()?)?;
                    }
                    continue;
                }
                "_sessionStop" | "TVRCSessionStop" => keyboard_subscribed = false,
                _ => {}
            }
            for response in session.handle(&message, &hub.identity(), &name, port)? {
                write_frame(&mut writer, 8, &response, &mut cipher).await?;
            }
        } else {
            return Err(Error::Auth);
        }
    }
}
async fn read_frame(
    stream: &mut (impl tokio::io::AsyncRead + Unpin),
) -> Result<([u8; 4], Vec<u8>)> {
    let mut header = [0; 4];
    tokio::time::timeout(
        Duration::from_secs(600),
        stream.read_exact(&mut header[..1]),
    )
    .await
    .map_err(|_| Error::Io)??;
    tokio::time::timeout(Duration::from_secs(5), stream.read_exact(&mut header[1..]))
        .await
        .map_err(|_| Error::Io)??;
    let length = u32::from_be_bytes([0, header[1], header[2], header[3]]) as usize;
    if (length == 0 && header[0] != NO_OP) || length > codec::MAX_FRAME {
        return Err(Error::Limit);
    }
    let mut bytes = vec![0; length];
    tokio::time::timeout(Duration::from_secs(5), stream.read_exact(&mut bytes))
        .await
        .map_err(|_| Error::Io)??;
    Ok((header, bytes))
}
async fn write_frame(
    stream: &mut (impl tokio::io::AsyncWrite + Unpin),
    frame: u8,
    message: &Value,
    cipher: &mut Option<Cipher>,
) -> Result<()> {
    let mut bytes = if frame == 8 {
        codec::encode_companion(message)?
    } else {
        codec::encode(message)
    };
    let length = bytes.len() + if cipher.is_some() { 16 } else { 0 };
    if length > codec::MAX_FRAME {
        return Err(Error::Limit);
    }
    let len = (length as u32).to_be_bytes();
    let header = [frame, len[1], len[2], len[3]];
    if let Some(cipher) = cipher {
        bytes = cipher.encrypt(&header, &bytes)?;
    }
    tokio::time::timeout(Duration::from_secs(5), async {
        stream.write_all(&header).await?;
        stream.write_all(&bytes).await
    })
    .await
    .map_err(|_| Error::Io)??;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn restart_reuses_the_endpoint_and_falls_back_when_busy() {
        let ip = IpAddr::from([127, 0, 0, 1]);
        let receiver = uuid::Uuid::new_v4().to_string();
        let listener = listen(ip, &receiver).await.unwrap();
        let address = listener.local_addr().unwrap();
        let fallback = listen(ip, &receiver).await.unwrap().local_addr().unwrap();
        assert_eq!(fallback.ip(), ip);
        assert_ne!(fallback.port(), address.port());
        drop(listener);
        let restored = listen(ip, &receiver).await.unwrap();
        assert_eq!(restored.local_addr().unwrap(), address);
    }

    #[tokio::test]
    async fn fragmented_tcp_frame() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let sender = tokio::spawn(async move {
            let mut socket = TcpStream::connect(address).await.unwrap();
            let data = codec::encode(&dict([("_x", 3.into())]));
            for b in [vec![8, 0, 0, data.len() as u8], data].concat() {
                socket.write_all(&[b]).await.unwrap();
                tokio::task::yield_now().await;
            }
        });
        let (mut stream, _) = listener.accept().await.unwrap();
        let (header, bytes) = read_frame(&mut stream).await.unwrap();
        let value = codec::decode(&bytes).unwrap();
        assert_eq!(header[0], 8);
        assert_eq!(value.get("_x").unwrap().uint().unwrap(), 3);
        sender.await.unwrap();
    }
}

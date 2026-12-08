use url::Url;

pub fn address(value: &str) -> Result<Url, String> {
    let url = Url::parse(value).map_err(|_| "Invalid server address.")?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || matches!(
            url.host_str(),
            Some("tauri.localhost" | "asset.localhost" | "ipc.localhost")
        )
    {
        return Err("Invalid server address.".into());
    }
    Ok(url)
}

pub fn play_url(server: &Url, id: &str, media_type: Option<&str>) -> Result<Url, String> {
    if id.is_empty()
        || id.len() > 512
        || id == "."
        || id == ".."
        || id
            .chars()
            .any(|c| c.is_control() || matches!(c, '/' | '\\'))
    {
        return Err("Invalid Silo content ID.".into());
    }
    let path = match media_type {
        Some("movie" | "episode") | None => "/watch/",
        Some("ebook") => "/reader/ebook/",
        _ => "/item/",
    };
    let mut url = server.join(path).map_err(|e| e.to_string())?;
    url.path_segments_mut()
        .map_err(|_| "Invalid Silo address.")?
        .pop_if_empty()
        .push(id);
    if media_type == Some("audiobook") {
        url.set_query(Some("play=1"));
    }
    Ok(url)
}

#[cfg(any(windows, test))]
pub fn allows_navigation(origin: &url::Origin, next: &Url) -> bool {
    next.as_str() == "about:blank"
        || (matches!(next.scheme(), "http" | "https") && next.origin() == *origin)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn server_policy_accepts_a_lan_address_and_rejects_credentials_and_internal_protocols() {
        assert!(address("http://192.168.1.4:8090/web/").is_ok());
        for raw in [
            "file:///silo",
            "http://ipc.localhost/",
            "https://user:password@server/",
            "https://server/?token=x",
            "http://tauri.localhost/",
            "javascript:void(0)",
        ] {
            assert!(address(raw).is_err(), "{raw}");
        }
    }

    #[test]
    fn playback_uses_one_content_segment_on_the_configured_server() {
        let server = address("https://silo.example:8090/web/").unwrap();
        let watch = play_url(&server, "episode:test?x#y", Some("episode")).unwrap();
        assert_eq!(
            watch.as_str(),
            "https://silo.example:8090/watch/episode:test%3Fx%23y"
        );
        for id in ["", ".", "..", "/other", "https://other.example/"] {
            assert!(play_url(&server, id, None).is_err());
        }
        for (kind, target) in [
            ("movie", "/watch/example"),
            ("ebook", "/reader/ebook/example"),
            ("audiobook", "/item/example?play=1"),
            ("series", "/item/example"),
        ] {
            let url = play_url(&server, "example", Some(kind)).unwrap();
            assert_eq!(url, server.join(target).unwrap());
        }
    }

    #[test]
    fn only_the_configured_scheme_host_and_port_can_navigate() {
        let origin = address("https://silo.example:8090/").unwrap().origin();
        assert!(allows_navigation(
            &origin,
            &Url::parse("https://silo.example:8090/login").unwrap()
        ));
        for raw in [
            "http://silo.example:8090/",
            "https://silo.example/",
            "https://silo.example.other:8090/",
            "tauri://localhost/",
            "blob:https://silo.example:8090/id",
        ] {
            assert!(
                !allows_navigation(&origin, &Url::parse(raw).unwrap()),
                "{raw}"
            );
        }
    }
}

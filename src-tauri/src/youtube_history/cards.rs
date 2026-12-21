use super::{Card, History};
use dom_query::Document;

fn percent(style: &str) -> Option<f32> {
    style.split(';').find_map(|property| {
        let (name, value) = property.split_once(':')?;
        if name.trim() != "width" {
            return None;
        }
        let value: f32 = value.trim().strip_suffix('%')?.trim().parse().ok()?;
        (value > 0.0 && value < 100.0).then_some(value)
    })
}

pub(super) fn parse(html: &str) -> History {
    let doc = Document::from(html);
    if doc.select("base[href='https://consent.youtube.com/'], form[action='https://consent.youtube.com/save']").exists() {
        return History::ConsentRequired;
    }
    if doc.select("ytd-masthead a[href*='accounts.google.com/ServiceLogin'], ytd-masthead a[href^='/signin'], ytd-browse ytd-background-promo-renderer a[href*='accounts.google.com']").exists() {
        return History::SignedOut;
    }
    let page = doc.select("ytd-browse[page-subtype='history']");
    let tiles = page.select(
        "ytd-video-renderer, yt-lockup-view-model, .yt-lockup-view-model, .ytLockupViewModelHost",
    );
    if !tiles.exists()
        && !page
            .select("ytd-message-renderer, ytd-background-promo-renderer")
            .exists()
    {
        return History::Unavailable;
    }
    let mut cards = Vec::<Card>::new();
    for tile in tiles.iter() {
        let link = tile.select("a#video-title[href^='/watch?'], h3 a[href^='/watch?']");
        let Some(url) = link.attr("href").and_then(|s| {
            url::Url::parse("https://www.youtube.com")
                .ok()?
                .join(&s)
                .ok()
        }) else {
            continue;
        };
        let Some((_, id)) = url.query_pairs().find(|(key, _)| key == "v") else {
            continue;
        };
        let title = link
            .attr("title")
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| link.text());
        let bar = tile.select("ytd-thumbnail-overlay-resume-playback-renderer #progress, .ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment, .ytThumbnailOverlayProgressBarHostProgressBar, .ytThumbnailOverlayProgressBarHostWatchedProgressBar");
        let Some(value) = bar.iter().find_map(|b| percent(&b.attr_or("style", ""))) else {
            continue;
        };
        if !crate::vacuumtube::valid_video_id(&id)
            || title.trim().is_empty()
            || cards.iter().any(|c| c.id == id)
        {
            continue;
        }
        cards.push(Card {
            id: id.into_owned(),
            title: title.trim().chars().take(300).collect(),
            percent: value,
        });
        if cards.len() == 5 {
            break;
        }
    }
    History::Ready { cards }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_partial_videos_in_history_order_and_decodes_titles() {
        let mut tiles = String::new();
        for (id, width) in [
            ("abcdefghij0", 100),
            ("abcdefghij1", 18),
            ("abcdefghij1", 18),
            ("bad", 45),
            ("abcdefghij2", 0),
            ("abcdefghij3", 75),
        ] {
            tiles.push_str(&format!(r#"<ytd-video-renderer><a id="video-title" href="/watch?v={id}" title="Walk &amp; talk">title</a><ytd-thumbnail-overlay-resume-playback-renderer><div id="progress" style="width: {width}%;"></div></ytd-thumbnail-overlay-resume-playback-renderer></ytd-video-renderer>"#));
        }
        let History::Ready { cards } = parse(&format!(
            "<ytd-browse page-subtype='history'>{tiles}</ytd-browse>"
        )) else {
            panic!()
        };
        assert_eq!(cards.len(), 2);
        assert_eq!(cards[0].title, "Walk & talk");
        assert_eq!(cards[1].percent, 75.0);
    }
    #[test]
    fn consent_requires_interaction_even_when_the_page_links_to_sign_in() {
        let html = r#"<base href="https://consent.youtube.com/"><form action="https://consent.youtube.com/save" method="POST"></form>"#;
        assert!(matches!(parse(html), History::ConsentRequired));
    }

    #[test]
    fn distinguishes_unavailable_empty_and_signed_out() {
        assert!(matches!(parse("<ytd-app></ytd-app>"), History::Unavailable));
        assert!(matches!(
            parse("<ytd-masthead><a href='/signin'>Sign in</a></ytd-masthead>"),
            History::SignedOut
        ));
        assert!(
            matches!(parse("<ytd-browse page-subtype='history'><ytd-message-renderer>No history</ytd-message-renderer></ytd-browse>"), History::Ready { cards } if cards.is_empty())
        );
    }
}

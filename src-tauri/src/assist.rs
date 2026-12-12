//! Input policy shared by the Windows listener and platform-independent tests.
use crate::{
    home_shortcut::{BACK, LB, RB, START},
    input::Hold,
};

#[derive(Default)]
pub struct AssistButtons {
    slots: [Slot; 4],
    last: Option<u64>,
}

#[derive(Default)]
struct Slot {
    armed: bool,
    menu: Hold,
    rescue: Hold,
}

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Trigger {
    Menu,
    Rescue,
}

impl AssistButtons {
    pub fn tick(&mut self, pads: [Option<u16>; 4], enabled: bool, now: u64) -> Option<Trigger> {
        if !enabled
            || self
                .last
                .is_some_and(|last| now.saturating_sub(last) > 2000)
        {
            self.slots = Default::default();
        }
        self.last = Some(now);
        if !enabled {
            return None;
        }
        let mut result = None;
        for (slot, pad) in self.slots.iter_mut().zip(pads) {
            let Some(buttons) = pad else {
                *slot = Slot::default();
                continue;
            };
            let mask = buttons & (LB | RB | BACK | START);
            slot.armed |= mask == 0;
            if !slot.armed {
                continue;
            }
            if slot.menu.tick(mask == (LB | RB | BACK), now, 1200) && result.is_none() {
                result = Some(Trigger::Menu)
            }
            if slot.rescue.tick(mask == (LB | RB | START), now, 3000) {
                result = Some(Trigger::Rescue)
            }
        }
        result
    }
}

pub fn valid_text(text: &str) -> bool {
    !text.is_empty() && text.len() <= 4096 && !text.chars().any(char::is_control)
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Field {
    pub child: isize,
    pub runtime_id: Option<Vec<i32>>,
}

impl Field {
    pub fn matches(&self, current: &Self) -> bool {
        self.child != 0 && self == current
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn pad(b: u16) -> [Option<u16>; 4] {
        [Some(b), None, None, None]
    }
    #[test]
    fn chords_are_per_controller_and_fire_once() {
        let mut input = AssistButtons::default();
        let menu = LB | RB | BACK;
        input.tick(pad(0), true, 0);
        for at in [1, 1300] {
            assert_eq!(
                input.tick([Some(LB), Some(RB | BACK), None, None], true, at),
                None
            );
        }
        assert_eq!(input.tick(pad(menu), true, 1400), None);
        assert_eq!(input.tick(pad(menu), true, 2600), Some(Trigger::Menu));
        assert_eq!(input.tick(pad(menu), true, 4000), None);
        for at in [4100, 5600] {
            assert_eq!(input.tick(pad(LB | RB | START), true, at), None);
        }
        assert_eq!(
            input.tick(pad(LB | RB | START), true, 7100),
            Some(Trigger::Rescue)
        );
    }
    #[test]
    fn requires_release_after_sleep_disconnect_or_test() {
        let mut input = AssistButtons::default();
        for (at, b, enabled) in [
            (0, Some(0), true),
            (1, Some(1), true),
            (3000, Some(1), true),
            (4400, Some(1), true),
            (4500, None, true),
            (4800, Some(1), true),
            (6200, Some(1), true),
            (6400, Some(0), false),
            (6500, Some(1), true),
            (7900, Some(1), true),
        ] {
            assert_eq!(
                input.tick(
                    [b.map(|x| x * (LB | RB | BACK)), None, None, None],
                    enabled,
                    at
                ),
                None
            );
        }
    }
    #[test]
    fn text_cannot_submit_or_tab_and_target_cannot_change() {
        assert!(valid_text("été 🎬"));
        for invalid in ["", "a\tb", "\n", "\0", "\r", &"x".repeat(4097)] {
            assert!(!valid_text(invalid))
        }
        let field = Field {
            child: 1,
            runtime_id: Some(vec![2, 3]),
        };
        assert!(field.matches(&field));
        assert!(!field.matches(&Field {
            child: 2,
            ..field.clone()
        }));
        assert!(!field.matches(&Field {
            child: 1,
            runtime_id: None
        }));
        assert!(!field.matches(&Field {
            child: 1,
            runtime_id: Some(vec![2, 4])
        }));
    }
}

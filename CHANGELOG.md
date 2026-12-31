# Changelog

## 0.15.3 — 2026-12-31

- Keep the Windows title bar hidden when a full-screen window loses focus. Tao 0.38.1 also fixes window state after Win+D and a crash involving dead keys on some keyboard layouts.
- Release the native WebView container when a full-window web view closes, including when Canapey replaces a Silo or RomM window.
- Prevent pauses between reads from counting toward the network read timeout during VacuumTube downloads. The overall download time limit still applies.

## 0.15.2 — 2026-12-25

- Update Tauri to 2.13.1 to address a possible Windows stack overflow in release builds with many native commands and a crash when cleaning up the system tray icon.
- Update Tokio to 1.55.0 for more resilient background tasks on Windows and Vue to 3.5.48 for rendering fixes, including a Safari workaround for the Movie Match phone client.
- Use the latest stable pnpm and Rust in CI. Local builds use the installed tools and continue to resolve app dependencies from the lockfiles.

## 0.15.1 — 2026-12-22

- Fix the settings save error when opening **Services**. Silo and RomM now distinguish a saved server address from a verified connection. Press Home after signing in to check the result.
- Load **Movie Match** from the active Silo profile using the current catalog API. If sign-in is needed, open the saved server, choose a profile and press Home to retry automatically.
- Show **Reconnect YouTube** when YouTube needs a cookie choice before loading watch history.
- Improve iPhone reconnection after a restart by preferring the same port and handling Companion replies that previously interrupted a session. **Settings → iPhone** now shows the latest connection attempt and its outcome. Existing pairings are preserved.

## 0.15.0 — 2026-12-21

- Browse the twelve Settings pages in a new Classic sidebar with color-coded icons. Preview the five ambiences, adjust brightness and blur, pick a focus color and choose your preferred display.
- Open **Control Center** from the audio button beside the clock. Adjust volume, mute, switch outputs or jump to controller and iPhone settings, Assist and Power. The Home navigation bar stays in the same place with the same controls.
- Hold OK on an app card, right-click or press Shift+F10 to see its actions beside the artwork. Mark favorites with a heart while keeping the order of your cards.
- Follow the selection more easily across Home, app editing, the on-screen keyboard and confirmation dialogs. Back collapses the output list and returns focus to the control you used.

## 0.14.0 — 2026-12-12

- Start **Movie Match** from Home. Two to eight people can scan a QR code on a trusted private network, set preferences on their phones and choose from up to 15 movies in the active Silo library. Play the winning film on the TV or save other shared picks for later.
- Choose **Classic** for a final vote, **Quick Match** for the first unanimous pick or **Tournament** for head-to-head voting. The same browser tab can reconnect after a phone locks.
- Open **Canapey Assist** to switch windows, change audio output and type into a focused field with the on-screen keyboard. In Xbox mode, tap Xbox to return Home on release or hold for 1.5 seconds to open Assist. With shortcuts enabled, hold LB + RB + Back for 1.2 seconds for Assist or LB + RB + Start for 3 seconds to return Home.
- Set **Edit → Window on launch** per app to maximize, move to the Canapey display or keep the current size and position. Resume prioritizes active dialogs. Automatic keyboard detection is optional and off by default.

## 0.13.0 — 2026-12-09

- Connect YouTube in **Settings → Services** to see up to five unfinished videos from your account on Home. Canapey refreshes the row at startup and while Home is open, even with VacuumTube closed. Select a video to resume in VacuumTube using the same YouTube channel.
- Manage the VacuumTube player and Silo and RomM server addresses in Services. Disconnecting YouTube removes its dedicated browser profile and cached cards from this PC.
- Include upcoming Silo episodes on Home alongside items already in progress.

## 0.12.1 — 2026-12-08

- Browse six apps on the first Home row and scroll down for the rest. Remove app favorites and the separate Library screen.
- Open a configurable RomM server in full screen, browse and play with its gamepad controls, and return to Canapey with Home.
- Show app-specific descriptions on Home before and after import. Custom apps show their name alone.
- Resume up to five in-progress Silo movies and episodes directly from Home with episode artwork and watch progress.
- Show app logos and Windows icons in Settings → Apps, with initials for missing icons. Give the preferences list the space previously occupied by the autosave reminder.
- Keep the iPhone Remote touch session working when the phone omits its width, height or both on reconnect.
- Update Tauri to 2.13 and refresh Vue, Vite, pnpm and Rust dependencies.

## 0.11.2 — 2026-11-24

- Keep iPhone discovery on the current private Windows network while its address remains available. Companion sessions now stay connected across NoOp frames, and iPhone Settings clears temporary status errors when the connection recovers.
- Move the Silo card on Home and change the Silo server address from the card's actions even while the old server is reachable.
- Keep library search focused when resizing the window, improve directional navigation and filtering, and place the on-screen keyboard cursor at the edge of selected text on the first arrow press.
- Keep app actions tied to the selected app across session and favorite changes. Remote shortcuts now require an app that is still in the library.
- Preserve mute presses during audio refreshes, share simultaneous update checks, and recover a missing launcher configuration from its backup.

## 0.11.1 — 2026-11-23

- Use Left and Right to rewind or fast-forward the current Silo episode with the controls hidden or the timeline focused. Use the visible transport row to select episodes, audio and subtitles.
- Send mapped Play/Pause, Previous, Next and Stop directly to the foreground Silo player. Previous and Next follow the Silo profile's skip intervals.

## 0.11.0 — 2026-11-23

- Open Silo in a dedicated full-screen window. Browse posters with the remote, resume a series, select audio and subtitles, and return to the same poster. Home pauses playback and recalls Canapey.
- Add websites from **Library → Add → Add website** with a URL, a custom name and optional card artwork. Web cards open in the Windows default browser. The form supports controller navigation, the on-screen keyboard, duplicate detection and retrying failed saves.
- Keep navigation sound preferences in sync across browser preview tabs.
- Preserve positive transaction identifiers in iPhone Companion replies, including replies used by the remote keyboard.

## 0.10.1 — 2026-11-18

- Navigate all eleven Settings pages with the keyboard. Focus stays in the expected row or column and returns to the originating control after closing a picker or search. Enter submits the TV pairing code.
- Pair an iPhone throughout the two-minute PIN window. Windows now checks whether the launcher is in the foreground, and Settings explains when to open Apple TV Remote and where to enter the code.

## 0.10.0 — 2026-11-18

- Choose installed apps and portable files in a single picker. Keep selections across searches and refreshes, or try the flow with local sample cards in the browser preview.
- Locate a moved application from its card, review the new path and keep its artwork, favorites, category and position.
- Show the last TV wake attempt step by step. Retry just the HDMI command when power has been confirmed and input selection fails.
- Open an app directly from its card menu.
- Browse all eleven Settings pages in a dark sidebar with task search, saved page selection and directional focus. Select the display preview to choose a screen. Narrow layouts show one pane at a time.
- Choose from eight selector colors under **Settings → Ambience**. The accent applies immediately to cards, focus rings and controls, and is restored at startup.
- Use slim graphite scrollbars on transparent tracks in the library, settings and pickers. High-contrast mode uses system scrollbars.

## 0.9.0 — 2026-11-18

- Remember the PC's HDMI input under **Settings → Controls → TV**. On compatible LG webOS, Sony BRAVIA and Roku TVs, choose a port reported by the TV. Select Philips jointSPACE v6 models offer candidate ports to test. Manual and automatic wake use the saved input, including when the TV is already on. Existing pairings keep the current input until a port is chosen.
- Type in **Library → Search the library** from a paired iPhone using Apple TV Remote in Control Center. The encrypted Companion session supports editing and clearing Unicode text while the field has focus. Physical iPhone and TV compatibility still needs confirmation.
- Update the Vue and Tauri runtimes, Vite 8 and TypeScript 6. Refresh the Rust networking and cryptography dependencies used for TV control and iPhone pairing.

## 0.8.0 — 2026-11-02

- Rebuild Settings as full-screen category lists and focused pages. Directional movement stays in the current page; Back restores the previous selection. Sliders adjust with left/right, and OK opens large option lists. Display, ambience and sound have separate pages.
- Restore custom remote navigation inside its settings page and release key-learning capture after input settles. Keep controller, iPhone and remote text entry on the shared on-screen keyboard.
- Refresh compatible npm and Cargo dependencies, including Vitest 5.1.0, vue-tsc 3.3.14, Rollup 4.67.4 and mdns-sd 0.21.7, without changing the project's major-version constraints.

- Extend local TV discovery and power controls to experimental LG webOS, Samsung Tizen, Sony BRAVIA IP control and Roku TVs, including compatible TCL/Hisense models. Guide each platform through its own authorization flow; preserve existing Philips pairings and conservative standby defaults. These adapters still require real TV validation. Google TV remote pairing and VIDAA are not included.

## 0.7.1 — 2026-10-30

The v0.7.0 tag was superseded before publication after Windows CI caught a new Clippy lint. This release includes the fix and the features below.

- Add a LaunchBox card and Arcade ambience with bundled ImageGen artwork. Recognize LaunchBox and Big Box during Windows app import, including common portable folders.

- Add Controls → TV with local Philips discovery, PIN pairing, protected credentials and manual wake/standby tests. Automatic wake at launch and PC resume is enabled after pairing; automatic TV standby at PC sleep/shutdown is a separate option, disabled by default. Windows lifecycle behavior still requires physical PC testing.

- Preserve bundled application logos after Windows import, independently of the selected artwork theme.

- Remove duplicate Open / Resume and Actions buttons below the Home title; keep card activation and long-press actions.

- Simplify Controls into direct Controllers, Remote and iPhone tabs, with the iPhone page remembered after restart.

- Switch the interface, on-screen keyboard and native messages to English.
- Add first-launch language detection, an English fallback, a saved language preference and a Language selector in Settings. English is the only supported language for now; existing libraries and preferences are preserved.
- Introduce a frontend message catalog for future translations and use the selected locale for dates, numbers and sorting.
- Document English as the language for future GitHub content and refresh README screenshots.

## 0.6.0 — 2026-10-29

### Remote

- OK confirms in the active app: Enter outside Canapey, confirmation and long press inside it. Arrows and Back also target the active app. Only Home returns to Canapey; launcher panels no longer steal focus.
- An OK press keeps its recipient until release; repeats do not double-confirm. Losing focus cancels a confirmation started in Canapey.
- Existing bindings are preserved. Administrator windows and apps that ignore Windows key messages may reject these controls; physical HTPC testing remains necessary.

### YouTube

- Offer the YouTube card before installation, with bundled artwork and Install / Open actions.
- Detect and reuse VacuumTube, or install its latest stable GitHub release with progress, cancellation and SHA-256 verification before opening the Windows wizard.
- Avoid duplicate native entries, repair moved paths and preserve preferences. Existing web shortcuts remain available.
- Document validation and Windows limitations in `docs/YOUTUBE.md`.

### Library

- Load the first card rows immediately; fall back to bundled artwork when custom/theme images cannot decode. Changing artwork resets card errors.
- Restore the last removed card with its position, favorite and category from the library or Settings. Available during the session until dismissal or the next removal.
- Show filter counts and results out of the total; clear search without losing the category and provide specific help for empty favorites.
- Moving a card enables My order so that the move is visible.
- Pin the compatible SRP dependency in the Companion test oracle to restore pyatv CI interoperability.

### Interface and configuration

- Home focuses on running apps and favorites, with explicit library access and Open / Resume actions.
- Library search ignores accents; All / Favorites / Games / Video / Music / Other filters, sorting and editable categories are available.
- Group Settings into five sections, remember the last page and show save feedback/errors. Integrate the controller test and collapsible Xbox / Steam Input troubleshooting.
- Add a ten-button remote setup guide, resume unfinished steps and summarize bindings, preserving conflict checks and capture safeguards.
- Detect applications when Add first opens, focus search and show the number of apps to add.
- Enlarge text, controls and hints; show mobile navigation; move Windows desktop access into system controls. Preserve focus between subpages and support the on-screen keyboard in library search.
- Persist preferences with backward-compatible migration; see `docs/UX_SPRINT.md` for local validation.

## 0.5.0 — 2026-10-19

- Experimental native Rust iPhone remote: PIN pairing, Canapey/Windows navigation, Home and media controls. Disabled by default, private IPv4 networks only; real iPhone compatibility remains unverified.
- Dedicated settings, revocable devices and Windows DPAPI-protected identity.
- Companion interoperability tests with pyatv and documented upstream review before each release.

## 0.4.0 — 2026-10-17

- Separate Ambience tab with Living room, Emerald, Night and Twilight; fixed/app backgrounds, brightness, blur, motion and sound volume.
- Harmonize backgrounds/cards around the retained Spotify visual direction; give Silo a streaming theme.
- Redesign Settings and card menus for readability, action grouping and on-screen positioning.
- Fix double focus between a card and Settings; remove focus from the Canapey logo.
- Closing an app from Diagnostics keeps the panel open and restores focus to an available control.
- Show current volume in the header, move Power to the top right and remove Sleep from Quick controls.
- Place device identity before the bottom-left hints. Adapt labels for recognized Xbox, PlayStation and Nintendo controllers throughout menus and diagnostics.
- Add matching Canapey symbol, favicon and Windows icons; retain and slightly enlarge the “canapey.” wordmark.
- Format release notes for controller scrolling. Confirming an update requests normal closure of tracked apps and waits for exit, without forced termination or closing shared windows.
- Experimental Windows 11 x64 release. Physical controller/app testing remains pending; drivers exposing a controller as Xbox may hide its actual brand.

## 0.3.3 — 2026-10-17

- Add Task View (Windows + Tab), Close active window and Escape remote actions under Windows. They target the active window without returning to Canapey; closure remains graceful.
- Close session/card menus after successful close requests; keep them open on errors.
- Remove redundant See all from Home and simplify the update icon.
- Physical Windows remote testing for these actions remains pending.

## 0.3.2 — 2026-10-17

- Make all remote actions globally available, learning ordinary, navigation, numpad and media keys independently of the receiver. At this version, UI actions returned Canapey to the foreground; existing local bindings remained editable.
- Report Windows reservation conflicts and effects on physical keyboard use. Send media commands without key reinjection to avoid loops; detect Windows key aliases as duplicates.

## 0.3.0 — 2026-10-17

- Add confirmed Quit to the Power menu while leaving other apps open; remember the selected app across restarts.
- Add visual Skip 1s / Flirc configuration: clickable photo, learning and mapping for 34 controls, color mode, independent local/global bindings and legacy Home migration. Conflicts preserve previous settings; physical validation remains pending.
- Maximize tracked main windows on appearance/resume while preserving close controls. Exclude dialogs, fixed-size and shared windows; manual resizing remains possible afterward.
- Stabilize startup immediately: no initial fade or scrolling to the saved card; prioritize its artwork. Lazy-load keyboard/diagnostics; defer audio and tray initialization until the first frames.
- Add automatic startup phase logs. See `docs/STARTUP.md` for the Mac frontend benchmark; native Windows startup was not measured.
- Default new configurations to Xbox Home with Start + Back fallback. Retain Start + Back, LB + RB + Start and Disabled modes; add a 15-second detection test and Game Bar settings link. Physical Windows validation remains pending.
- Add a controller-accessible AZERTY on-screen keyboard with accents, uppercase, symbols, correction and cancellation.
- Add live controller diagnostics for buttons, sticks, triggers and filtered directions, deadzone adjustment between tests and held B / Circle to exit.
- Enable navigation sounds by default for new installations while preserving saved preferences.
- Resume tracked running apps with a short Enter / A / Cross press or click; keep closing/editing in the long-press menu.
- Hide system tools by default during import, with a checkbox to show them. Mark already-added apps and prevent reselection.
- Initially focus the display/startup category in Settings. Simplify Add by removing the manual web form/suggestions while retaining saved web shortcuts.
- Improve hover/selection with an inset focus border that stays inside the list.
- Fix Windows desktop access failing with “Class not registered: 0x80040154”.
- Add signed in-app updates for experimental `0.x` releases through a separate channel. Publish the channel only after verifying public assets; reject drafts, inconsistent assets and downgrades.
- v0.1.0 and v0.2.0 require one final manual installation to receive the updater.

## 0.2.0 — 2026-10-17

- Simplify interface copy with explicit titles/actions and remove decorative slogans/subtitles.
- Add the Quick controls side panel beside the clock: Windows volume, mute, output selection and confirmed sleep. Support keyboard/controller navigation, device refresh and focus restoration; physical Windows validation remains pending.
- Add card menus through a 600 ms Enter / A / Cross hold, right-click, touch hold or X / Square. Show hold progress and prevent launch on long-press release.
- Edit, move or confirm removal from a card; resume/close tracked sessions and preserve selection.
- Support directional/controller navigation across cards, buttons and fields. Enter confirms; Backspace returns outside text entry.
- Add explicit field editing, focus restoration, Cancel-first confirmations and hold guards.
- Automate 76 desktop/mobile UI states; physical Windows controller testing remains pending.

## 0.1.0 — 2026-10-16

First public Windows 11 x64 test prerelease.

- Living-room interface with carousel, grid, bundled ambience and keyboard/controller navigation.
- Manual entry and Windows app discovery, with YouTube, Netflix, Spotify and Internet web shortcuts.
- Settings, desktop access, app tracking and local configuration storage.
- Public sources, GitHub Actions Windows validation and synchronized npm/Tauri/Rust versions.

Experimental: interactive Windows/controller testing and performance measurements remained pending. No Authenticode signature; in-app updates were disabled in this prerelease.

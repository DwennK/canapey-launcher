<p align="center">
  <img src="src-tauri/icons/icon.png" alt="Canapey's sofa icon" width="88" height="88">
</p>

<h1 align="center">Canapey Launcher</h1>

<p align="center">
  <strong>Your PC. From the sofa.</strong>
</p>

<p align="center">
  A quiet, controller-first home for your Windows living-room PC.<br>
  Browse your apps, pick something to play, watch or listen to, and settle in.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows_11-x64-28435B?style=flat-square" alt="Windows 11 x64">
  <a href="https://github.com/DwennK/canapey-launcher/releases"><img src="https://img.shields.io/badge/0.15.2-experimental-78664E?style=flat-square" alt="Version 0.15.2 — experimental"></a>
  <img src="https://img.shields.io/badge/Tauri_2-Rust_%2B_Vue_3-344C44?style=flat-square" alt="Built with Tauri 2, Rust and Vue 3">
</p>

<p align="center">
  <a href="https://github.com/DwennK/canapey-launcher/releases/tag/v0.15.2"><strong>Windows downloads</strong></a> ·
  <a href="#quick-start">Build from source</a> ·
  <a href="CHANGELOG.md">Release notes</a> ·
  <a href="https://github.com/DwennK/canapey-launcher/issues">Report an issue</a>
</p>

<br>

<p align="center">
  <img src="docs/images/home.png" alt="Canapey development home screen with Netflix selected, app cards and the YouTube installation card" width="100%">
  <br><sub><strong>Make yourself at home.</strong> Scroll through your apps on Home. Press Enter to open or resume; hold for card actions.</sub>
</p>

<p align="center">
  <a href="#a-look-around">A look around</a> ·
  <a href="#why-canapey">Why Canapey</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#downloads">Downloads</a> ·
  <a href="#controls">Controls</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#under-the-hood">Under the hood</a>
</p>

## A look around

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/library.png" alt="The All apps section on Canapey Home" width="100%">
      <p><strong>Your space, at a glance.</strong><br><sub>Scroll down to browse the rest of your apps.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/ambience.png" alt="A Spotify web shortcut selected in Canapey, with a green-lit turntable backdrop" width="100%">
      <p><strong>A different mood for every app.</strong><br><sub>Bundled artwork sets the scene. Custom cards and backgrounds make it yours.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/settings.png" alt="Ambience settings with five room previews, selector colors and background controls" width="100%">
      <p><strong>Settle into your own setup.</strong><br><sub>Choose an ambience, adjust the light and blur, and pick a focus color.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/remote-setup.png" alt="The first step of Canapey’s ten-button remote setup guide, assigning Home to return to Canapey" width="100%">
      <p><strong>One button at a time.</strong><br><sub>The guided remote setup walks through Home, navigation, OK, Back and volume.</sub></p>
    </td>
  </tr>
</table>

<sub>Development browser UI captures at 1440 × 1000. The English interface shows sample web shortcuts. The YouTube card marked “Install” opens the installation flow. Native Windows actions are unavailable in browser preview. Captures can be reproduced with <code>scripts/capture-readme.js</code>.</sub>

## Why Canapey

- **Made for the sofa.** Large cards, clear focus and navigation with a controller, keyboard or mouse.
- **Your apps, together.** Import Windows apps, Store apps and existing shortcuts into one personal library.
- **A home that works offline.** Artwork and fonts ship with the launcher. Everyday launcher use needs no account, server or remote service; web destinations still need a connection.
- **Windows stays yours.** Explorer keeps running. Return to the desktop, use the system tray or reopen Canapey at any time. No shell replacement.
- **Make it feel like home.** Reorder cards, import artwork, choose your screen, adjust interface size and turn motion or navigation sounds on or off. Navigation sounds are enabled by default on new installations; saved preferences are preserved.

## Language

The current source uses English throughout. First-launch system-language detection falls back to English, the only available language, and saves the preference. Find it under **Settings → Display → Language**. Other languages can be added later through the [language catalog](docs/LANGUAGES.md).

## What it does

| Area | Available in the current implementation |
| --- | --- |
| **Home** | Six primary app cards, a scrolling All apps section, contextual backdrops and remembered selection |
| **YouTube** | In **Settings → Services → Connect YouTube**, sign in with the channel you use on your phone and close the Edge window. Canapey uses a dedicated local browser profile to update up to five unfinished videos at startup and every five minutes while visible. Select a card to resume in VacuumTube with the same channel. Disconnect YouTube in Services to remove the profile and cards. |
| **Silo** | Open the Silo card, enter your HTTP or HTTPS server address, and sign in on Silo. Arrows move between controls, OK selects, and Back closes menus or returns to the previous poster. Home pauses playback and recalls Canapey. Below the apps, Home shows the first five cards from the active Silo profile’s Continue Watching row in server order, including upcoming episodes at 0:00. Cards with playback progress show a bar. Select a card and press OK to open it in Silo. |
| **[Movie Match](docs/MOVIE_MATCH.md)** | Choose a movie together from the active Silo profile. Open Movie Match on Home, scan the QR code on 2–8 phones on a trusted private network, vote and press Play on the TV. |
| **App discovery** | On-demand import from Start menus, desktops, App Paths and Windows packaged-app identities; no whole-drive scan |
| **Shortcuts** | Executables, Windows shortcuts and supported URIs; add websites with a URL, name and optional image, opening in the default browser |
| **[Canapey Assist](docs/ASSIST.md)** | Switch windows, change audio output or type with the on-screen keyboard. Open Assist on Home or hold LB + RB + Back for 1.2 seconds with controller shortcuts enabled. |
| **Control Center** | Open Quick controls by the clock to change volume or audio output, set up a controller or iPhone and reach Assist, Settings and Power. |
| **iPhone remote** | Experimental Apple TV Remote receiver in Rust: PIN pairing, navigation, Home and media controls; disabled by default, private IPv4 networks only |
| **Controllers** | D-pad and left-stick navigation, Xbox/PlayStation button labels, configurable deadzone and a global return shortcut |
| **App sessions** | Launch, resume and request a normal close for identifiable apps; return when their last tracked window closes |
| **Personalisation** | Card ordering, bundled themes, custom card/background images and interface scaling |
| **Desktop integration** | Optional start at login, single instance, tray access, preferred monitor and primary-screen fallback |
| **Local storage** | Validated configuration, automatic backup, local artwork and rotating diagnostic logs |

> [!IMPORTANT]
> **Canapey is experimental.** The `0.x` installers are test prereleases without an Authenticode signature. Releases built with the signed updater workflow support in-app updates; v0.1.0 and v0.2.0 still require a manual installer download. Windows may show a SmartScreen warning. Interactive testing on a real Windows PC and physical controllers is still pending; builds and browser previews do not establish native compatibility. See the [validation record and hardware checklist](docs/VALIDATION.md).

## Downloads

**Current project version: 0.15.2.** Download the Windows installer from [the v0.15.2 prerelease](https://github.com/DwennK/canapey-launcher/releases/tag/v0.15.2), alongside its release notes and `SHA256SUMS.txt`.

| Platform | Distribution | Status |
| --- | --- | --- |
| **Windows 11 · x64** | NSIS `.exe` installer, installed for the current user | Experimental target |
| Windows 10, x86 or ARM64 | — | Unsupported |
| macOS / Linux | Browser UI development preview | No native launcher support |

WebView2 is required and is usually present on Windows 11. The bundled bootstrapper needs internet access if it must install WebView2. Once installed, Canapey's home screen works offline.

In **Settings → Services**, choose Silo or RomM, save the server address and sign in inside the window that opens. Select a profile in Silo. Press Home to return to Services and check the result. **Connected** confirms that Canapey could read the Silo movie catalog or verify the current RomM account. **Server saved** means the address is stored and the session has yet to be verified. Each service uses a separate browser profile on this PC.

Open **RomM** on Home and confirm your server URL on first use. Use HTTPS for a remote server so WebView2 can expose your gamepad. Sign in to RomM, select a compatible game and choose **Play**. Home returns to Canapey; reopen the tile to return to the same window. Hold the tile’s confirm button and choose **Change server address** to switch servers.

In **Add apps**, Windows finds installed apps automatically. Select one or more, then choose **Add**. **Choose file…** includes a portable executable or a Windows shortcut in the same selection. **Discovery options** lets you refresh the list or show detected system tools. With a remote, press Right on a selected row to reach Add. The browser preview offers sample cards saved only in that browser.

## Controls

| Action | Keyboard | Controller |
| --- | --- | --- |
| Move between cards, buttons and fields | Arrow keys | D-pad / left stick |
| Choose, open, toggle, or start/finish editing a field | <kbd>Enter</kbd> | A / Cross |
| Go back or leave field editing | <kbd>Backspace</kbd> / <kbd>Esc</kbd> | B / Circle |
| Scroll to the next row on Home | <kbd>↓</kbd> | Down |
| Return to the preceding row | <kbd>↑</kbd> | Up |
| Open card actions | Hold <kbd>Enter</kbd> for 600 ms | Hold A / Cross for 600 ms, or X / Square |
| Open settings | <kbd>F1</kbd> | Start / Options, on release |
| Return globally without closing the running app | Configurable in **Settings → Remote** | Xbox button; hold Start + Back for 1.2 seconds as fallback |
| Ask to quit Canapey | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Q</kbd> | — |
| Windows fallback to close Canapey | <kbd>Alt</kbd> + <kbd>F4</kbd> | — |

### LaunchBox and Arcade

LaunchBox has a suggested card, a dedicated backdrop and an **Arcade** general ambience with bundled ImageGen artwork. Import **LaunchBox** or **Big Box** by searching for **LaunchBox** in **Add apps**; Windows discovery checks shortcuts, registered apps and common portable folders. Use **Choose file…** for a custom location. Big Box remains a separate application and follows LaunchBox's licensing; Canapey does not install games, emulators or a LaunchBox license. The artwork is original Canapey artwork, not a game screenshot or official LaunchBox branding. See [asset provenance and generation prompt](public/art/LAUNCHBOX.md).

### TV power

In **Settings → TV**, choose **Find my TV**, select the TV by name and follow its connection instructions (Philips PIN, LG/Samsung approval, Sony pre-shared key, or Roku network access). Turn the TV on for setup and connect both devices to the same local network. If discovery cannot find it, use **My TV is not listed** to enter its IP address.

After pairing, **Turn on the TV automatically** is enabled by default: Canapey sends Wake on LAN and the TV platform’s power-on command when the launcher starts or the PC resumes. **Turn off the TV automatically** is a separate option, disabled by default; it puts the TV in standby when the PC sleeps or shuts down (including restart). **Test TV wake** and **Turn off TV now** let you check the connection. Canapey must remain open for power events; enable its Windows startup setting for automatic wake at login.

To return to the PC after using another device, choose **Find HDMI inputs** and save the port connected to the PC. Manual and automatic wake use this port on compatible TVs. **Keep current input** is the default.

The installer supports Philips TVs with jointSPACE v6 PIN pairing and adds experimental LG webOS, Samsung Tizen, Sony BRAVIA IP control and Roku TV adapters in v0.8.0. Native Windows sleep/shutdown handling still needs physical PC validation. See [TV setup, behavior and validation](docs/TV.md).

Roku TV support includes compatible TCL, Hisense and Roku-branded TVs. Compatibility depends on the operating system and exposed API, not the brand alone. The new adapters have automated protocol/UI tests but have not been physically validated on those TVs. Google TV remote pairing and VIDAA are not included.

### iPhone / Apple TV Remote

In **Settings → iPhone**, enable the receiver and choose **Pair an iPhone**. Open Apple TV Remote in the iPhone Control Centre, select your PC and enter the PIN displayed by Canapey. Pairing stays open for two minutes. Both devices must be on the same private local network.

Swipe to navigate, tap to select and use TV to return to Canapey. Playback and volume control Windows. Outside Canapey, navigation targets the active app's window without activating the launcher. The runtime is entirely Rust: **no Python, sidecar or additional iOS app is installed**. pyatv is used only in development and CI interoperability tests.

This feature remains experimental: real Windows/iPhone compatibility and wake-from-sleep recovery have not yet been validated. Mouse mode, Siri, AirPlay, playback information and waking the PC are outside this version. See [implementation, upstream tracking and hardware checks](docs/APPLE_REMOTE.md) and [third-party notices](THIRD_PARTY_NOTICES.md).

### Home and settings

Home shows six cards in the first row. Scroll down for the remaining cards under **All apps**. **Continue watching on Silo** appears between them when episodes are available. Add apps from the header and change their order in **Settings → Apps**. **Return to the Windows desktop** is in the power menu and **Startup and system**.

**Locate application** repairs a missing executable or Windows shortcut. Choose a matching installed app or browse for its file, then confirm **Use this location**. **Find a setting** filters the sidebar by page or task, including HDMI, volume and pairing. Press Ctrl+F to search.

Settings opens on the last-used page. The sidebar offers direct access to all twelve pages, grouped under **Preferences**, **Devices** and **System**. On smaller screens, the list and page appear one at a time. Use up/down to browse, then OK or right to open a page. Back returns to its sidebar entry before closing Settings. In **Display**, select the screen preview to change the preferred display. Sliders adjust with left/right, and OK opens a large option list. Choose one of eight selector colors under **Settings → Ambience**. The accent applies throughout Canapey and is saved automatically.

### Skip 1s / Flirc remote

In **Settings → Remote**, choose **Set up essential buttons** for a guided setup of Home, directions, OK, Back and volume. Each save advances to the next button; skipped buttons can be configured later, and resuming starts at the first unconfigured button. For custom bindings, click a button on the real Skip 1s photo, press that button on the remote, choose an action, then **Save**. Map navigation, Home, app launch/resume, volume, playback and launcher controls independently. The **Colors** view exposes the four ring color commands. A/B/C activity selection and the color-mode switch remain managed by the Skip 1s. Change or remove individual bindings from the same page.

Canapey learns the keyboard input received from any receiver or keyboard; it does not depend on Flirc or reprogram infrared signals. **Enable throughout Windows** is available for every action and enabled for new bindings: ordinary keys, navigation, numpad and media keys can be reserved while Canapey stays running. OK, arrows and Back target the active app; only Home returns to Canapey. Launcher-only panels stay inactive while another app has focus. The same physical keyboard keys are affected and may lose their usual behavior in other apps. Reserved system keys and conflicts are reported when saving. Existing local bindings stay local until you enable the option and save them again.

For Silo, leave **Enable throughout Windows** on for the remote buttons you want to use in the player. During an episode, Left and Right seek when the controls are hidden or the timeline is focused. On the visible button row, the arrows move focus and OK activates a control. On the timeline, OK returns focus to Play/Pause. Dedicated Previous and Next track actions seek by the intervals in your Silo profile. To change episodes, select the on-screen episode buttons. Play/Pause controls the current video and Stop exits the player.

A conflicting shortcut or failed save preserves previous bindings. Capture stops with **Cancel listening**, loss of focus, leaving the page, or after 15 seconds; Esc itself can be learned. Browser preview demonstrates association but cannot register Windows shortcuts. Real Skip 1s / Flirc behavior, media control and foreground focus still need testing on Windows. See [remote setup and validation](docs/REMOTE.md).

### Control Center and card actions

The **Quick controls** button next to the clock opens **Control Center**. On the volume slider, Left/Right changes the volume by two points and A / Cross or Enter toggles mute. Select **Audio output** to expand the device list. Choose a device or use B / Circle or Esc to collapse the list. Back again closes the panel. Open controller or iPhone settings directly from the top row. Assist, Settings and Power are at the bottom.

Sleep is available in the Power menu, requires confirmation and initially focuses Cancel. Audio reflects the Windows default playback device; output selection changes the console, multimedia and communications defaults. Apps pinned to another output may retain their own routing. See [audio implementation and validation](docs/AUDIO.md) for platform limits and the hardware checklist.

On added app cards, a short Enter / A / Cross press activates on release. A running tracked app resumes directly, including on click; starting, closing and untracked sessions retain their session panel. A long press shows progress and opens card actions without launching or resuming on release. Right-click, hold a finger on a card or press Shift+F10 to open the same menu. Scrolling cancels the gesture. Use **Add to favorites** to mark a card with a heart while keeping its position on Home. You can also edit, move or remove a card and resume or close a tracked session. Back / Esc dismisses the menu and restores the selected card. On the Silo card, hold OK and choose **Move on Home** to change its position in the carousel. A short press opens Silo.

New configurations default to **Xbox button + Start/Back fallback**. Existing saved choices are preserved. You can also choose **Start + Back**, **LB + RB + Start** (L1 + R1 + Options on PlayStation), or disable the shortcut. Hold duration applies to combinations; the Xbox button needs one press. Other controller input is ignored while Canapey is in the background. Release the shortcut before resuming navigation.

In **Settings → Controllers → Xbox / Steam Input troubleshooting**, test Xbox-button detection without returning home. If Game Bar also opens, use the Windows Settings button and turn off the option allowing the controller to open Game Bar; Canapey does not change that preference automatically. Detection requires a compatible XInput controller and remains experimental until tested on the target PC. See [Xbox return implementation and hardware checks](docs/XBOX_HOME.md).

<details>
<summary><strong>Field editing, focus and controller compatibility</strong></summary>

- Arrow keys move focus between controls. A / Cross on a text field opens the on-screen QWERTY keyboard, with uppercase, numbers, symbols and caret controls. Choose **Done** to apply the draft or B / Circle to cancel; focus returns to the field. Search and name fields also have a **Keyboard** button. Physical typing remains available. Enter starts or ends physical text editing; Enter / A / Cross starts or ends selector and slider editing.
- While editing text, arrows move the caret and **Backspace deletes text**. Esc / B / Circle ends editing without closing the menu. Shift + Enter adds a line in the arguments field. Outside editing, Backspace returns to the previous menu.
- From the carousel, Up reaches the header. Up from the first All apps row returns to the previous section. The power menu remains available in the header. Tab stays inside an open dialog. Confirmations focus **Cancel**, and going back restores the original control.
- Settings, multi-app import, ordering, themes, confirmations and power controls support controller navigation. Paths and arguments can also use the on-screen keyboard; choosing files still uses a Windows dialog.
- **Steam Input** can intercept Start/Back or map a controller to keyboard/mouse input through its Desktop Layout. Disable that mapping for Canapey or choose the alternative shortcut. Canapey does not automatically disable duplicate Steam Input and native input.
- Controllers must be exposed to Windows in a format supported by gilrs / Windows Gaming Input. Canapey does not install PlayStation drivers.

</details>

In **Settings → Controllers → Test controller**, choose **Start test** to view received buttons, both sticks, triggers and the left stick’s navigation direction. Normal controller navigation is suspended during capture. Hold **B / Circle for 1.2 seconds**, press **Esc**, or choose **Stop test** to leave capture. Stop the test to adjust the deadzone with the − / + buttons; changes are saved. Disconnecting clears the displayed signals. Losing foreground or returning home stops capture. Values come from the Windows controller backend before Canapey’s navigation filter; drivers and Steam Input may already transform them. No hardware input is simulated in the browser preview.

## Quick start

For native development: **Windows 11 x64**, Node.js **24 LTS** (or a supported version from `package.json`, including 22.12+ on the 22.x line), pnpm, Rust, Visual Studio Build Tools with **Desktop development with C++**, the Windows SDK and WebView2.

Use the latest stable releases of pnpm and Rust to match CI. Local builds use the tools installed on your system. Keep both dependency lockfiles under version control.

```sh
git clone https://github.com/DwennK/canapey-launcher.git
cd canapey-launcher
pnpm install --frozen-lockfile
```

**Run the Windows desktop app:**

```sh
pnpm run desktop
```

**Preview the interface in a browser**, including on macOS or Linux:

```sh
pnpm run dev
```

Open [127.0.0.1:1420](http://127.0.0.1:1420). The preview uses isolated browser storage and allows interface and settings previews. Its visible preview label identifies the mode: it does not simulate Windows launches, discovery, Rust controller input or successful updates.

**Build the Windows installer** on Windows 11 x64:

```powershell
pnpm run tauri build --target x86_64-pc-windows-msvc --bundles nsis
```

Output: `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`.

<details>
<summary><strong>Cross-compiling from macOS</strong></summary>

With `cargo-xwin`, LLVM and NSIS installed:

```sh
PATH="/opt/homebrew/opt/llvm/bin:$PATH" pnpm run tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
```

This produces a Windows installer; it does not prove that the app runs correctly on Windows. The [Windows CI workflow](.github/workflows/ci.yml) also builds an installer and retains it as a test artifact.

</details>

## Under the hood

**Tauri 2 + Rust** handle Windows integration. **Vue 3 + TypeScript** render the interface. Bundled artwork and Manrope keep the home screen self-contained.

| Location | Responsibility |
| --- | --- |
| [`src/App.vue`](src/App.vue), [`src/components/`](src/components/), [`src/lib/`](src/lib/) | Interface, spatial focus, navigation and IPC bridge |
| [`model.rs`](src-tauri/src/model.rs), [`config.rs`](src-tauri/src/config.rs), [`input.rs`](src-tauri/src/input.rs), [`tracking.rs`](src-tauri/src/tracking.rs) | Core logic that can be tested without a desktop runtime |
| [`runtime.rs`](src-tauri/src/runtime.rs) | Validated commands, app sessions, displays, single instance, logs and updates |
| [`platform/windows.rs`](src-tauri/src/platform/windows.rs), [`discover.ps1`](src-tauri/src/platform/discover.ps1) | Windows app discovery, activation, process and window integration |
| [`public/art/`](public/art/), [`public/fonts/`](public/fonts/) | Bundled artwork, thumbnails and fonts |

<details>
<summary><strong>Discovery, launching and session tracking</strong></summary>

Discovery runs only when requested, after the home screen is visible. It examines user/common Start menus and desktops, **App Paths** registry keys and packaged identities returned by **Get-StartApps**. Searches are bounded to 600 shortcuts per root, 1,500 results and 60 seconds.

A fixed PowerShell script uses WScript.Shell to resolve `.lnk` files while retaining arguments and working directories. `CommandLineToArgvW` parses arguments. Executables use `std::process::Command` with an argument list; unresolved shortcuts and URIs use `ShellExecuteExW`; Store identities use `IAppActivationManager`. User paths are never concatenated into shell commands or scripts. If AppLocker or PowerShell policy blocks discovery, manual `.exe` entry remains available.

Allowed URI schemes: `http`, `https`, `steam`, `spotify`, `ms-xbox`. UNC paths, `.bat` / `.cmd` scripts and additional arguments for URI or packaged-app targets are deliberately rejected.

Tracking uses **PID + creation time**, follows descendants and recognises existing non-browser instances by exact executable path. When the last associated window disappears, Canapey returns after a short delay; the first process exiting alone does not trigger a return. Apps with no window after 20 seconds are marked untracked, or removed from tracking if no relevant process remains. No process is killed by name.

Normal close requests use `WM_CLOSE`. After five seconds, the interface may offer an explicitly confirmed force close, restricted to processes started by Canapey and their identified descendants. Existing instances cannot be force-closed. Tracked sessions remain available in Diagnosticss even after their card is removed.

Tracked apps are maximized when their resizable main window appears and when resumed from Canapey, preserving the app's title bar and close controls. Dialogs, tool windows and fixed-size windows are left unchanged. Automatic maximization happens once per window so subsequent manual resizing remains possible. Shared browser/URI windows are excluded; apps that refuse Windows window commands may retain their own size or fullscreen mode.

**Tracking limits:**

- Browser and URI launches often share processes or windows. Their launch is real, but their session is not individually identifiable: use Alt + Tab to resume and the global shortcut to return. Force close is unavailable. Stopping tracking does not close the browser.
- Very short-lived launcher chains, unrelated service activations and system-hosted windows can evade association. Canapey does not adopt arbitrary PIDs to compensate. Store apps, Steam and single-instance apps need testing with the installed versions.
- Elevated, protected, windowless or exclusive-fullscreen apps may refuse inspection, closing or focus. If Windows denies focus, Canapey flashes its taskbar button.
- An app opened outside Canapey is recognised when its card is activated, rather than through a blocking startup scan.

</details>

<details>
<summary><strong>Local data, artwork, logs and desktop behaviour</strong></summary>

Windows data directory: `%APPDATA%\com.canapey.launcher\`.

| File or directory | Contents |
| --- | --- |
| `config.json` | Apps, ordering, selection and settings; validated on every write |
| `config.backup.json` | Previous valid configuration; writes use a synced temporary file and atomic replacement in the same directory |
| `config.invalid-<timestamp>.json` | Preserved invalid original before recovery |
| `art/` | Imported images converted to WebP: 640 × 360 cards, 1920 × 1080 backgrounds; source limit 20 MB / 8,192 px, storage quota 128 MB |
| `icons/` | Extracted icon cache, capped at 64 MB |

Rotating logs are available under **Settings → Diagnostics → Open logs**. They record native errors and timing measurements, with no updater secrets. Do not delete custom artwork while it is referenced. Removing a card never uninstalls its app or deletes custom images.

Optional start at login uses Tauri's official autostart plugin. Starting a second instance brings back the first; the tray offers open and quit actions. **Return to Windows** shows the desktop while keeping Canapey available. The preferred monitor is saved, with fallback to the primary screen if the TV is disconnected. Display topology is checked periodically, including after sleep. Winlogon and Explorer are left unchanged.

</details>

<details>
<summary><strong>Versioning, prereleases and signed updates</strong></summary>

Development builds keep updates disabled. Release builds, including `0.x`, embed the public verification key and use signed installers. The `0.x` channel reads `https://raw.githubusercontent.com/DwennK/canapey-launcher/updates/0.x.json`; it does not use GitHub's `latest` endpoint, which excludes prereleases. Future stable builds retain the stable release endpoint.

**Migration:** v0.1.0 and v0.2.0 were built without an updater endpoint. Install the first updater-enabled release manually; subsequent versions can be offered in the app. No release has been republished or retagged.

For an authorised publication, follow [AGENTS.md](AGENTS.md): use a patch for fixes and small improvements, a minor for substantial features or breaking changes during the experimental phase. Moving to `1.0.0` requires an explicit decision.

```sh
pnpm run version:bump patch  # or minor
pnpm run version:check
pnpm run check
cargo fmt --manifest-path src-tauri/Cargo.toml --check
```

The bump command synchronises `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock`; it creates no commit or tag. Update `CHANGELOG.md` and this README's version/download references, then create focused commits. Once delivery is authorised, push the commits and an annotated `vX.Y.Z` tag. Never move a published tag. Both workflows check version consistency; the release workflow also checks the tag. It creates a draft with a Windows installer, updater signature, `latest.json` and SHA-256 checksum. All `0.x` releases remain prereleases. Review the assets and notes before publishing, then verify the public tag, commit, release, downloads and update-channel workflow.

**Update behaviour:** the official Tauri Updater supports a check after 15 seconds, manual checks, release notes, signature verification and user-initiated installation with local data preserved. It never downloads or restarts automatically without user action. Checking for updates remains available with tracked apps open. On confirmed installation, Canapey requests normal closure and waits up to 30 seconds for tracked windows to disappear; save dialogs or errors leave the update retryable without forcing processes to stop. Shared or unidentified windows remain open. New launches are blocked during preparation and installation; network failures do not block the home screen.

Signing configuration (already provisioned for this repository; do not rotate existing keys casually):

1. For a new repository only, generate a signing pair with `pnpm run tauri signer generate -w <path-outside-the-repository>`. Keep the private key out of Git and the app; remove temporary local copies after verification and import into Actions secrets. Retain the same key for future releases.
2. Store the private key in the Actions secret `TAURI_SIGNING_PRIVATE_KEY` and its password in `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
3. Store the **complete base64 contents** of the `.pub` file in the Actions variable `TAURI_UPDATER_PUBLIC_KEY`.
4. The [release workflow](.github/workflows/release.yml) generates the ignored `tauri.release.conf.json` with the correct channel and signs the installer. Missing signing configuration fails the build instead of producing a release with updates disabled.
5. Publish the reviewed draft with a maintainer account. The [channel workflow](.github/workflows/update-channel.yml) runs on `release: published`, verifies the version, public installer digest and matching signature, then atomically writes `0.x.json` on the machine-managed `updates` branch. It uses the final release notes, ignores an equal or older version, and never promotes a draft. Tauri verifies the signature before installation.
6. Wait for that workflow and check the public channel URL. To retry promotion of an already published release: `gh workflow run update-channel.yml -f tag=v0.X.Y`. This is also required if publication was performed with `GITHUB_TOKEN`, since GitHub suppresses workflows triggered by that token. Do not edit or delete the channel branch manually.

The first channel manifest is created when the first signed prerelease is published. Existing unsigned releases cannot populate it. A failed promotion leaves the previous channel intact; a short GitHub raw-content cache delay may occur after promotion.

Secrets stay in Actions, never in the frontend; GitHub provides `GITHUB_TOKEN`. **Tauri Updater signing and Windows Authenticode signing are separate.** An updater signature does not remove SmartScreen warnings; the workflow does not claim an Authenticode certificate.

</details>

## Development & validation

```sh
pnpm run check
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
```

On Windows, also run tests with desktop features enabled:

```powershell
cargo test --manifest-path src-tauri/Cargo.toml --locked --target x86_64-pc-windows-msvc
```

The [validation record](docs/VALIDATION.md) documents the checks performed, browser test procedure and remaining Windows hardware tests. Current Windows build results are available in [GitHub Actions](https://github.com/DwennK/canapey-launcher/actions).

**Performance is measured, not assumed.** Sub-second interaction is a target, not a published result. `startup_interactive_ms` measures from Rust runtime entry to the frontend signal after two rendered frames; `return_interactive_ms` measures the return path to the same signal. Cold start, warm start and return must be measured separately on the target PC. Neither metric measures full Windows boot time.

Startup phase timings are logged automatically during normal use, with version, platform and build profile. See [startup measurements and the local before/after comparison](docs/STARTUP.md). The Mac browser comparison shows faster visual settling, not a measured Windows cold-start improvement.

## Credits & references

- **Artwork:** bundled scene prompts are recorded in [`docs/artwork-prompts.json`](docs/artwork-prompts.json). Scenes were generated with ImageGen; the Windows card is a local vector composition. Service names are typographic treatments, not a claim to official logos. Trademarks belong to their respective owners; no affiliation is implied.
- **Typeface:** [Manrope](public/fonts/), distributed with its [SIL Open Font License](public/fonts/OFL.txt).
- **Desktop runtime:** Tauri's [Updater](https://v2.tauri.app/plugin/updater/), [GitHub Actions pipeline](https://v2.tauri.app/distribute/pipelines/github/), [Windows installer](https://v2.tauri.app/distribute/windows-installer/), [Single Instance](https://v2.tauri.app/plugin/single-instance/) and [Autostart](https://v2.tauri.app/plugin/autostart/) documentation.
- **Native integration:** [gilrs](https://docs.rs/gilrs/latest/gilrs/), Microsoft's [ShellExecute](https://learn.microsoft.com/en-us/windows/win32/shell/launch) and [SetForegroundWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow) documentation.

<br>

<p align="center">
  <img src="src-tauri/icons/icon.png" alt="" width="32" height="32"><br>
  <sub><strong>Canapey Launcher</strong> · Make yourself at home.</sub>
</p>

# Canapey Assist

Assist opens over the Canapey display on Windows 11 x64. Open **Assist** on Home to switch to a visible window, including a shared browser, or change the Windows sound output. To work with a particular app or type into it, open Assist **while that app has focus**.

| Input | Result |
| --- | --- |
| Tap Xbox in Xbox mode | Return Home on release |
| Hold Xbox for 1.5 seconds in Xbox mode | Open Assist |
| Hold LB + RB + Back for 1.2 seconds | Open Assist with an XInput controller |
| Hold LB + RB + Start for 3 seconds | Dismiss Assist and request Home in Rust, even if the overlay UI is stuck |
| Arrows, stick, A, B | Navigate, confirm and go back |
| Settings → Remote | Map Canapey Assist, Universal keyboard or Emergency return to Home. Enable throughout Windows for use outside the launcher. |

**Settings → Controllers → Canapey Assist** enables the new gamepad shortcuts. They respect Disabled and controller tests. Turning Assist shortcuts off restores the original Xbox press behavior. If LB + RB + Start is already the Home binding, the existing shortcut can return Home sooner. Steam Input or Game Bar can intercept controller buttons. Games may also read their own inputs.

## Text entry

1. Focus a text field in the app. **Window controls** can send Tab or Shift + Tab.
2. Open Assist and choose **Keyboard**, or use the direct remote action. **Automatic keyboard** in Controllers is off by default. When enabled it checks the foreground tracked application for a Windows UI Automation edit control and opens once per detected focus change. Shared and untracked apps use manual entry.
3. Enter one line with the keyboard. **123 / @** also includes accented characters. **Send text** inserts the draft without submitting the form. Back discards the draft.

The draft is masked. Canapey never reads existing field contents or puts the draft on the clipboard, in logs or in saved preferences. The keyboard edits a new draft rather than the receiving field. Windows input is requested only after restoring the captured process, window and focused child, comparing UI Automation identifiers when available. Moving focus to another app while Assist is open cancels the draft. A shared rendering surface without distinct accessibility IDs can prevent distinguishing two fields. Use the service's own device sign-in where available. The paired iPhone can navigate the on-screen keys. This flow does not transmit drafts through Apple's remote text service.

## Windows

- **Edit → Window on launch** offers the previous maximize behavior, move to the Canapey display and maximize, or preserve the app's size and position. Applies on the next tracked launch. Canapey excludes dialogs, fixed-size tools and shared sessions from automatic resizing.
- A newly launched, owned window gets a bounded focus recovery attempt if the foreground is unchanged. Resume checks the active popup before the parent. Use **Switch window** if a separate sign-in window is in front or Windows denied activation.
- **Window controls** offers manual move, maximize, F11 and Alt + Enter when appropriate. Fullscreen shortcuts are app-specific toggles. Assist does not repeatedly change fullscreen state.
- Close asks the selected window to close normally. Restart asks a tracked app to close, waits up to 15 seconds for tracking to end, then launches it again. A save prompt may require a decision. Assist never force-kills a process.
- Exclusive fullscreen, applications running as administrator, the Windows lock screen and secure desktop can prevent overlay display or input. Return Home and use **Assist → Switch window** when possible. The emergency chord requires a running native launcher and working XInput.

## Validation

With Vite running, run `node scripts/qa-assist.cjs http://127.0.0.1:1420/` with Playwright available on NODE_PATH, system Chrome installed and PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1. The test uses isolated desktop and mobile contexts and a simulated Windows bridge.

On a Windows PC, check a normal text editor, a browser with two fields, a sign-in dialog, an app that opens slowly, a second monitor and a game in borderless and exclusive fullscreen. Test Unicode, a focus change and a closed target before Send. Verify cancellation, denied focus, a pending save prompt and a disconnected controller. Test the direct shortcuts with a gamepad and a mapped remote. Check Home, Silo and RomM again after dismissal. Cross-compilation and browser tests do not validate native interaction.

# iPhone / Apple TV Remote

Status as of **December 31, 2026**: experimental Rust receiver introduced in v0.5.0, disabled by default and Windows-only. Automated pyatv interoperability passed; **discovery and operation with a real iPhone on Windows remain unverified**. See [v0.5.0](https://github.com/DwennK/canapey-launcher/releases/tag/v0.5.0) for distributed assets and delivery results.

## Usage

Open **Settings → iPhone**, enable the service, then choose **Pair an iPhone**. Open Apple TV Remote in iPhone Control Center, select the PC and enter Canapey's displayed PIN. Both devices must share a private local network. No Python, helper program or additional iOS software is distributed. Canapey must remain open.

The initial name is `Canapey — <COMPUTERNAME>`. **Name and network** changes it and selects a network adapter; Automatic chooses an available private IPv4 interface. Adapter identity survives DHCP changes.

| Input | Canapey foreground | Other application |
| --- | --- | --- |
| Swipe | One directional step | Corresponding arrow |
| Center tap | Confirm; hold for card options | Enter |
| Back | Navigate back | Escape |
| TV | Home | Return to Canapey Home |
| Play/pause | Windows media command | Toggles playback in the foreground Silo player, otherwise sends the Windows media command |
| Volume | Windows volume | Same |

**My iPhone cannot find Canapey** explains Private profiles, VPNs, guest networks and private firewall permissions: TCP on the displayed port and mDNS UDP 5353. It does not inspect actual firewall rules or automatically add exceptions.

For an already paired iPhone, select the PC directly in Apple TV Remote. **Remembered** means Canapey has a saved pairing. **Connected** means the remote has an active verified session. Keep the pairing while diagnosing a failure. Check the time of the last attempt under **Settings → iPhone** when selecting the PC. If it does not change, check the private adapter, advertised address and firewall. If it changes, the status distinguishes a new pairing request, verification failure and a session that closed after verification. This is the latest incoming connection across all devices. The receiver keeps only its time and outcome in memory until the next attempt or restart.

The receiver prefers the same TCP port across restarts using the saved public receiver ID. If the port is occupied or reserved, it tries alternate ports and publishes the actual endpoint over mDNS. A previously cached endpoint may still be stale after a network change.

## Provenance and tracking

| Source | Latest reviewed reference | Ported / used reference |
| --- | --- | --- |
| [windows-apple-remote](https://github.com/aryakvn/windows-apple-remote) | [`c8a494dcb656c79248fd24d60a814b35aa051e54`](https://github.com/aryakvn/windows-apple-remote/tree/c8a494dcb656c79248fd24d60a814b35aa051e54), release 0.2.0; HEAD rechecked December 31, 2026 | Companion subset of this commit, adapted to Rust for v0.5.0; not a complete port |
| [pyatv](https://github.com/postlund/pyatv) | [`b277a4c8222ecdcbaab8a24e3e713ca44765adb4`](https://github.com/postlund/pyatv/tree/b277a4c8222ecdcbaab8a24e3e713ca44765adb4), HEAD rechecked December 31, 2026; compared with `v0.18.0` for Companion, HAP/SRP, OPACK and ChaCha20 | Interoperability oracle `pyatv==0.18.0`; adapted cryptographic/serialization conventions and library search text input. The XID rule is ported separately from PR #2957 at `39cf318`. |
| [Companion documentation](https://pyatv.dev/documentation/protocols/#companion-link) | Read October 19, 2026 | Protocol description, not an Apple compatibility guarantee |

Full MIT licenses and copyrights are retained in [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md), also bundled as an application resource. The reference Python code is not shipped.

### Companion transaction ID correction (v0.11.0)

Reviewed [pyatv PR #2957](https://github.com/postlund/pyatv/pull/2957) at
[`39cf318ffabda75c9231f546c2bb9bec98fd3755`](https://github.com/postlund/pyatv/commit/39cf318ffabda75c9231f546c2bb9bec98fd3755), still unmerged at review time.
Its positive-XID encoding rule and boundary fixtures are adapted in Rust;
this is a targeted integration, not an update to the full pyatv baseline or oracle.
The upstream default branches remain `c8a494d` and `b277a4c`.

The receiver previously decoded an XID as `u64`, then re-encoded it with the shortest
unsigned width. For example, `0xFF80` became `31 80 FF`, which does not preserve a
positive signed value in Apple's decoder. Companion replies now encode that XID
as `32 80 FF 00 00`. Only the top-level `_x` uses a signed-safe width; authentication
frames and payload integers keep their existing encoding. Noninteger XIDs and
values above signed 64-bit range are rejected before command dispatch. Messages
without an XID retain existing behavior.

Validation covers exact wire bytes at the 7-, 15-, 31- and 63-bit boundaries,
unchanged payload/authentication encoding, invalid identifiers, and encrypted
session and keyboard replies checked by the pinned pyatv oracle. A pyatv numeric
round trip alone would miss the problem, so interoperability tests also assert the
received OPACK integer width. The upstream report demonstrates the issue on tvOS;
the effect on an actual iPhone remains unverified. No Windows/iPhone hardware
compatibility claim follows from these tests.

### Mapping and adaptations

| Python reference | Rust code | Decisions |
| --- | --- | --- |
| `server.py`: Companion advertisement/connection | `apple_remote/server.rs`, `session.rs` | Tokio, mDNS bound to the selected address, connection shutdown and explicit limits |
| `server_auth.py`, pyatv HAP/SRP helpers | `apple_remote/auth.rs` | SRP-3072/SHA-512, HKDF, Ed25519, X25519, ChaCha20-Poly1305; independent random Canapey keys |
| pyatv `opack.py` and TLV8 | `apple_remote/codec.rs` | Typed OPACK references; empty strings/blobs excluded from reference table; bounded sizes/depth |
| pyatv `chacha20.py` | `apple_remote/auth.rs::Cipher` | 12-byte stream nonce with little-endian counter in the first eight bytes; authenticated header |
| Apple TV information, sessions and gestures in `server.py` | `apple_remote/session.rs` | `_systemInfo`, `_sessionStart`, `TVRCSessionStart`, `_interest`, `_hidC`, `_hidT`, `_touchStart`; compatibility metadata retained |
| Python key/media injection | `apple_remote_desktop.rs`, `platform/windows.rs` | Existing actions, `iphone` origin, targeted Windows recipient, TV returns to Canapey |
| Original persistence/settings | `apple_remote/mod.rs`, `apple_remote_desktop/windows.rs` | User DPAPI identity, explicit pairing, revocation and Tauri configuration |

Companion/HAP SRP proofs differ from the `srp` library's default `process_reply`. That library handles exponentiation; M1/M2 follow conventions verified against srptools/pyatv: 384-byte padding for `u`, salt **including leading zeroes**, and minimal integers where expected. `fixtures/srp-leading-zero.json` contains test values only.

Ported: empty-string OPACK reference fix, expected session-opening responses/information, touchpad support and release-only HID messages. Adapted: one-cell swipe navigation and TV returning to Canapey. Deliberately excluded: mouse mode, TV mouse toggle, Siri, AirPlay, playback metadata and PC wake. Inherited Siri metadata supports discovery compatibility without implementing voice.

### Monitoring and release review

The implementation chat's recorded Codex monitor runs **Mondays at 09:00 Europe/Zurich**, ID `veille-t-l-commande-iphone-canapey`. It watches relevant windows-apple-remote commits/releases/issues and pyatv Companion changes, reporting applicable improvements, regressions, security fixes or blockers with links/impact. It does not modify or automatically port code.

`AGENTS.md` also requires review before every release. Add a dated row with references, changes, decision, rationale and tests. **Reviewed** means evaluated; **integrated** requires an actual tested port. Never advance integrated references simply because upstream released something new. The pyatv reference above does not imply every later change was reviewed.

| Release review | Reviewed references | Decision and validation |
| --- | --- | --- |
| October 19, 2026, v0.5.0 | windows-apple-remote `c8a494d`; pyatv `b277a4c8222ecdcbaab8a24e3e713ca44765adb4` versus `v0.18.0` | windows-apple-remote HEAD unchanged, no open issues at review time; no Companion/OPACK/HAP-SRP/ChaCha20/TLV8 changes in pyatv comparison. No additional fix to port; integrated references unchanged. pyatv oracle and release checks rerun. |
| October 29, 2026, v0.6.0 | windows-apple-remote `c8a494dcb656c79248fd24d60a814b35aa051e54`, latest `v0.2.0`; pyatv `b277a4c8222ecdcbaab8a24e3e713ca44765adb4` | Both HEADs unchanged since October 19; no open windows-apple-remote issues. pyatv comparison with `v0.18.0` changes only `CHANGES.md` and `pyatv/const.py`, no Companion/crypto files. No new fixes accepted/rejected; actually ported references unchanged. Local Rust tests and CI Companion oracle required for this release. |
| October 30, 2026, v0.7.1 | windows-apple-remote `c8a494dcb656c79248fd24d60a814b35aa051e54`; pyatv `b277a4c8222ecdcbaab8a24e3e713ca44765adb4` | Both HEADs unchanged; no open windows-apple-remote issues. Comparing pyatv with v0.18.0 still changes only CHANGES.md and pyatv/const.py. No new Companion fix to accept or reject; integrated revisions unchanged. Windows tests and the CI Companion oracle are release gates. |
| November 2, 2026, v0.8.0 | windows-apple-remote `c8a494dcb656c79248fd24d60a814b35aa051e54`, latest v0.2.0; pyatv `b277a4c8222ecdcbaab8a24e3e713ca44765adb4` | Both HEADs unchanged; no open windows-apple-remote issues. The pyatv comparison with v0.18.0 changes only CHANGES.md and pyatv/const.py. No new Companion fixes to accept or reject; integrated references stay unchanged. Windows tests and the CI Companion oracle remain release gates. |
| November 18, 2026, v0.9.0 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c` compared with v0.18.0 | Both heads are unchanged. windows-apple-remote has no open issues. Only the changelog and version constants differ in pyatv. The new keyboard uses the v0.18.0 Companion text protocol and oracle for focus, Unicode edits and clearing. No additional upstream fixes were available to port. |
| November 18, 2026, v0.10.0 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c` | Both heads match the v0.9.0 review. No open windows-apple-remote issues. The pyatv comparison with v0.18.0 lists only CHANGES.md and pyatv/const.py. No new changes to port. Integrated revisions remain unchanged. Windows tests and the Companion oracle are release gates. |
| November 18, 2026, v0.10.1 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c` | Both heads match the v0.10.0 review. No open windows-apple-remote issues. Only CHANGES.md and pyatv/const.py differ in the comparison with v0.18.0. No upstream fixes to port. The local pairing deadline fix is covered by delayed PIN entry and reconnection in the Companion oracle. |
| November 23, 2026, v0.11.0 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, PR [#2957](https://github.com/postlund/pyatv/pull/2957) at `39cf318` | Both default branches are unchanged. Integrated the reviewed XID fix and boundary tests described above. pyatv issues [#2956](https://github.com/postlund/pyatv/issues/2956) and [#2958](https://github.com/postlund/pyatv/issues/2958) concern Apple TV client connections and provide no receiver patch. No open windows-apple-remote issues. |
| November 23, 2026, v0.11.1 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, [#2957](https://github.com/postlund/pyatv/pull/2957) at `39cf318`, [#2947](https://github.com/postlund/pyatv/pull/2947) at `a405c5d` | Both heads and the integrated XID fix match v0.11.0. No open windows-apple-remote issues. The srptools 2.0 adaptation affects Python pairing code. Canapey uses Rust and the test oracle pins srptools 1.0.1. No additional port. Validate foreground Silo media routing with browser playback tests, Windows CI and the existing Companion oracle. |
| November 24, 2026, v0.11.2 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, #2957 at `39cf318`, #2947 at `a405c5d` | Both upstream heads and reviewed PR revisions are unchanged. No new upstream patch was selected. This release keeps a live private adapter and accepts Companion NoOp frames following the existing framing conventions. Windows tests cover adapter selection. The pyatv oracle sends empty and encrypted NoOp frames before exercising commands and reconnection. Physical iPhone discovery on the HTPC still needs confirmation. |
| December 8, 2026, v0.12.0 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, #2957 at `39cf318`, #2947 at `a405c5d` | Both default branches and the XID correction match the previous review. No open windows-apple-remote issues. The current pyatv comparison with v0.18.0 changes only the changelog and version constants. [#2952](https://github.com/postlund/pyatv/pull/2952) updates client device identification and AirPlay. No receiver changes selected. The release checks include Windows tests and the pinned Companion interoperability suite. |
| December 8, 2026, v0.12.1 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, #2957 at `39cf318`, #2947 at `a405c5d` | Same upstream revisions as the v0.12.0 review above. The local receiver defaults omitted touch dimensions independently and rejects invalid supplied values. Rust tests cover both cases, and the pyatv oracle exercises reconnection with zero or one supplied dimension. The ported upstream revisions are unchanged. |
| December 9, 2026, v0.13.0 | windows-apple-remote `c8a494d`, pyatv `b277a4c`, #2957 at `39cf318`, #2947 at `a405c5d` | Both upstream heads and reviewed PR revisions match v0.12.1. The Windows upstream has no open issues. The pyatv comparison with v0.18.0 changes only CHANGES.md and pyatv/const.py. No new receiver patch to port. The Windows and Companion suites remain release checks. |
| December 12, 2026, v0.14.0 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, #2957 at `39cf318`, #2947 at `a405c5d` | Both heads and reviewed PR revisions are unchanged. No open Windows upstream issues. The pyatv diff from v0.18.0 still touches only CHANGES.md and pyatv/const.py. No new Companion changes to port. Integrated revisions remain unchanged. Assist routes authorized navigation to its own overlay. Release checks cover Windows tests and the pinned Companion oracle. Hardware validation remains open. |
| December 21, 2026, v0.15.0 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, [#2957](https://github.com/postlund/pyatv/pull/2957) at `39cf318`, [#2947](https://github.com/postlund/pyatv/pull/2947) at `a405c5d` | Both heads and PRs are unchanged. The Windows upstream has no open issues. Only CHANGES.md and pyatv/const.py differ from pyatv v0.18.0. [#2837](https://github.com/postlund/pyatv/issues/2837) and [#2929](https://github.com/postlund/pyatv/issues/2929) concern client pairing and discovery. Neither supplies a receiver fix. No new port. The integrated revisions and pinned Companion oracle stay unchanged. Chrome tests cover the new Control Center shortcut and pairing with simulated IPC. Windows tests and the Companion oracle remain release checks. |
| December 22, 2026, v0.15.1 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, [#2957](https://github.com/postlund/pyatv/pull/2957) at `39cf318`, [#2947](https://github.com/postlund/pyatv/pull/2947) at `a405c5d` | Both heads and both PRs are unchanged. No open Windows upstream issues. Only CHANGES.md and pyatv/const.py differ from pyatv v0.18.0. [#2837](https://github.com/postlund/pyatv/issues/2837) concerns a client pairing with tvOS. No additional receiver changes to port. Integrated references remain unchanged. Local fixes cover port reuse and handling replies without dispatching input. The pinned oracle exercises a full restart with saved credentials and checks the connection status. Physical iPhone verification remains open. |
| December 25, 2026, v0.15.2 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, [#2957](https://github.com/postlund/pyatv/pull/2957) at `39cf318`, [#2947](https://github.com/postlund/pyatv/pull/2947) at `a405c5d` | Both heads and PRs remain unchanged. No open Windows upstream issues. Only CHANGES.md and pyatv/const.py appear in the comparison with v0.18.0. Recent reports concern AirPlay, MRP or client discovery. No new Companion receiver fix to port. Integrated revisions remain unchanged. The Rust tests and pinned pyatv oracle cover pairing, keyboard input and reconnection after restart with the updated dependencies. Windows CI remains a release gate. |
| December 31, 2026, v0.15.3 | windows-apple-remote `c8a494d` (v0.2.0), pyatv `b277a4c`, #2957 at `39cf318`, #2947 at `a405c5d` | Both heads and tracked PRs are unchanged. No open Windows upstream issues. Only CHANGES.md and pyatv/const.py differ from v0.18.0. [#2973](https://github.com/postlund/pyatv/pull/2973) changes client waits for volume feedback. [#2975](https://github.com/postlund/pyatv/pull/2975) exposes separate button events to clients. Canapey already handles press and release as a receiver. [#2974](https://github.com/postlund/pyatv/pull/2974) targets MRP. No receiver fix to port. Integrated revisions are unchanged. The pinned pyatv test passed locally with the updated dependencies, including pairing, button events, keyboard input, restart and revocation. Windows CI remains a release gate. |

## Architecture and protection limits

- `apple_remote` is independent of Tauri and testable with `--no-default-features`. The desktop layer owns Windows integration, settings and routing.
- Networking starts after `frontend_painted`. Disabled mode neither enumerates interfaces nor opens sockets. Identity loads on first activation. No helpers/Python processes.
- Pairing opens explicitly for 120 seconds with a random four-digit PIN and at most five attempt starts per opening. Cancellation, expiry, network change and success close access; a new code invalidates old negotiations. Commands require cryptographic verification.
- Identity and at most eight devices live in `apple-remote/identity.dpapi` under Tauri data, separate from settings JSON. User-bound DPAPI encryption, synchronized temporary write and atomic replacement. Corruption reports an error without silently replacing identity.
- Revocation persists before authorization is removed. A signal interrupts affected sessions; queued actions are reauthorized when processed. Disconnect cancels active confirmation and releases external keys to their original recipient even after focus changes.
- External navigation uses targeted window messages rather than `SendInput`, avoiding Flirc global shortcuts. Press/release transitions are preserved without extra automatic repeats.
- Four simultaneous connections; 30-second initial handshake, extended to the active PIN deadline during authorized pairing; 600-second idle limit; five-second fragment-read/write limits; 256 frames/second/connection; 64 KiB frames; OPACK depth 24, 4,096 nodes, 256 KiB decoded-content budget. Native queue holds 64 actions and cancels presses on saturation.
- Listens on one IPv4 address classified **Private** by Windows, excluding Public and Domain networks. Rechecks every three seconds, so profile changes have a detection delay. Address changes trigger supervised restart. No public port is automatically opened. Private-only firewall rules complement this selection during the delay.
- PINs/keys are not logged. The temporary PIN reaches the frontend for display. The development loopback probe prints its own ephemeral test PIN for the Python oracle and is not shipped.

Functional limits: IPv4 only; no complete automatic firewall diagnostic; iPhone entries use identifiers because no friendly name is supplied; relative volume uses an approximate protocol value without actual volume feedback. Elevated windows and apps ignoring key messages may reject navigation. iOS metadata compatibility and sleep/resume need physical testing.

## Reproducible validation

```sh
pnpm run check
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo build --manifest-path src-tauri/Cargo.toml --locked --no-default-features --example companion_probe
python3 -m venv /tmp/canapey-companion-tests
/tmp/canapey-companion-tests/bin/pip install -r scripts/apple-remote-test-requirements.txt
/tmp/canapey-companion-tests/bin/python scripts/test-apple-remote.py
```

Python is an isolated development tool only. The test uses `127.0.0.1` without mDNS advertisement or persisted user identity. It covers wrong PIN, correct pairing, encrypted verification/commands, a receiver restart using an in-memory identity, reconnection at the remembered port, response frames with and without a command identifier, connection status, active-session revocation, post-revocation rejection, unauthenticated commands and oversized frames. A pyatv warning about the old HID volume API is expected. Absolute audio feedback is unsupported.

The Linux `companion-interop` CI job runs the same oracle. Windows CI runs native tests including DPAPI and targeted key messages. See [GitHub Actions](https://github.com/DwennK/canapey-launcher/actions) for delivery results. Historical local checks below preceded delivery.

Local checks on October 19, 2026:

- `npm run check`: frontend build, matching versions, **70 JS and 47 Rust tests passed**.
- Rustfmt and all-target Windows x64 cargo-xwin Clippy with `-D warnings`; compilation/static analysis, not Windows execution.
- pyatv 0.18.0 oracle passed the scenarios above.
- Isolated system Chrome, `scripts/qa-apple-remote.js`, 1440×900 and 390×844: enable/save/failure, leading-zero PIN, cancel, simulated expiry, revoke, network errors and release/duplicate/distinct-connection handling. No JavaScript errors; mocked Tauri IPC.
- `scripts/qa-remote.js` regression passed with eleven Flirc bindings and existing screens/interactions. Additional in-app browser inspection correctly showed Windows availability.
- `scripts/benchmark-apple-remote.js`, production Vite on port 4178: eight alternating loads per state, fresh Chrome contexts. Median first-display signal **54.85 ms disabled / 56.25 ms enabled**. iPhone settings are lazy-loaded. Mocked-renderer measurement does not establish Windows Tauri/network/DPAPI cost.

QA scripts run through `playwright-cli run-code` against Vite in a dedicated Chrome session; no personal profile is needed.

## Remaining hardware validation

Do not claim hardware compatibility before filling this table.

| Windows + iPhone check | Result / versions |
| --- | --- |
| Windows version, iPhone model/iOS version, adapter | Not tested |
| mDNS discovery, custom name, wrong then correct PIN | Not tested |
| Every gesture/button, long press, no duplicate confirmation | Not tested |
| Arrows/Enter/Escape in browser, player and game, with Flirc active | Not tested |
| TV returns to Canapey; ordinary swipes do not | Not tested |
| Windows playback and volume | Not tested |
| App/PC restart preserves identity/pairings | Not tested |
| Revoke during hold, disconnect, enable/disable | Not tested |
| Private → Public, Wi-Fi/DHCP change, sleep/resume | Not tested |
| Private firewall allowed/blocked, VPN, guest network | Not tested |
| Installed startup enabled/disabled under equal conditions, repeated measurements | Not tested |

For the last check, compare existing startup metrics and `apple_remote_bind_ms`, which measures bind/advertisement after first display, not total startup. Never attach PINs, keys or identity files to reports.

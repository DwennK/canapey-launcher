"""Interop only: pip install -r scripts/apple-remote-test-requirements.txt.

These dependencies are never shipped in the installer.
"""
import asyncio
import json
import sys
from pathlib import Path
from unittest.mock import patch

import pyatv
from pyatv.conf import AppleTV, ManualService
from pyatv.const import KeyboardFocusState, Protocol
from pyatv.protocols.companion.connection import FrameType
from pyatv.protocols.companion.protocol import CompanionProtocol
from pyatv.support import opack

ROOT = Path(__file__).resolve().parents[1]

async def main():
    binary = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "src-tauri/target/debug/examples/companion_probe"
    proc = await asyncio.create_subprocess_exec(str(binary), stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
    events = []
    async def receive(key):
        while True:
            line = await asyncio.wait_for(proc.stdout.readline(), 15)
            if not line:
                raise AssertionError("Rust probe exited")
            item = json.loads(line)
            if key in item:
                return item[key]
            events.append(item)
    async def send(text):
        proc.stdin.write((text + "\n").encode())
        await proc.stdin.drain()
    port = await receive("port")
    async def wait_for_attempt(expected):
        async with asyncio.timeout(3):
            while True:
                await send("status")
                status = await receive("status")
                if (status["lastAttempt"] or {}).get("state") == expected:
                    return status
                await asyncio.sleep(.02)
    def config(credentials=None):
        cfg = AppleTV("127.0.0.1", "Canapey test")
        cfg.add_service(ManualService("test", Protocol.Companion, port, {}, credentials=credentials))
        return cfg
    async def pair(wrong=False):
        await send("pair")
        state = await receive("pairing")
        pairing = await pyatv.pair(config(), Protocol.Companion, asyncio.get_running_loop())
        try:
            await pairing.begin()
            if not wrong:
                # The two-minute PIN must still work after the initial handshake timeout.
                await asyncio.sleep(32)
            pin = state["pin"]
            pairing.pin(f"{(int(pin)+1)%10000:04d}" if wrong else pin)
            await pairing.finish()
            return pairing.service.credentials
        finally:
            await pairing.close()
    try:
        try:
            await pair(wrong=True)
            raise AssertionError("wrong PIN accepted")
        except (pyatv.exceptions.AuthenticationError, pyatv.exceptions.PairingError):
            pass
        # No controls are accepted before pairing, including oversized frames.
        for wire in (bytes([8, 0, 0, 1, 0xe0]), bytes([8, 1, 0, 1])):
            reader, writer = await asyncio.open_connection("127.0.0.1", port)
            writer.write(wire)
            await writer.drain()
            assert await asyncio.wait_for(reader.read(), 3) == b""
            writer.close()
            await writer.wait_closed()
        credentials = await pair()
        # Capture the pinned oracle's protocol without reaching through facade internals.
        protocols = []
        handle_opack = CompanionProtocol._handle_opack
        def observe_opack(protocol, *args):
            if protocol not in protocols:
                protocols.append(protocol)
            return handle_opack(protocol, *args)
        with patch.object(CompanionProtocol, "_handle_opack", observe_opack):
            atv = await pyatv.connect(config(credentials), asyncio.get_running_loop())
        assert len(protocols) == 1
        protocol = protocols[0]
        # Empty NoOp frames do not advance the cipher. Nonempty ones do.
        protocol.connection.send(FrameType.NoOp, b"")
        protocol.connection.send(FrameType.NoOp, b"ping")
        # pyatv preserves decoded integer width. Check actual encrypted replies,
        # since matching the unsigned numeric ID alone would miss this regression.
        xid_cases = [
            (0x7F, b"\x30\x7f"),
            (0x80, b"\x31\x80\x00"),
            (0x7FFF, b"\x31\xff\x7f"),
            (0x8000, b"\x32\x00\x80\x00\x00"),
            (0xFF7F, b"\x32\x7f\xff\x00\x00"),
            (0xFF80, b"\x32\x80\xff\x00\x00"),
            (0xFFFE, b"\x32\xfe\xff\x00\x00"),
            (0xFFFF, b"\x32\xff\xff\x00\x00"),
            (0x10000, b"\x32\x00\x00\x01\x00"),
            (0x7FFFFFFF, b"\x32\xff\xff\xff\x7f"),
            (0x80000000, b"\x33\x00\x00\x00\x80\x00\x00\x00\x00"),
        ]
        for xid, expected_wire in reversed(xid_cases):
            # Exercise both the session handler and the separate keyboard reply path.
            for command in ("FetchAttentionState", "_tiStart"):
                protocol._xid = xid
                reply = await protocol.exchange_opack(
                    FrameType.E_OPACK, {"_i": command, "_t": 2, "_c": {}}, timeout=3
                )
                assert reply["_x"] == xid
                assert opack.pack(reply["_x"]) == expected_wire, (command, xid, reply)
        assert await atv.keyboard.text_get() is None
        async def wait_for_focus(expected):
            async with asyncio.timeout(3):
                while atv.keyboard.text_focus_state != expected:
                    await asyncio.sleep(0.02)
        await send("search")
        assert await receive("focused")
        await wait_for_focus(KeyboardFocusState.Focused)
        assert await atv.keyboard.text_get() == "Pl"
        await atv.keyboard.text_append("ex")
        assert await atv.keyboard.text_get() == "Plex"
        await atv.keyboard.text_set("Cinéma 📺")
        assert await atv.keyboard.text_get() == "Cinéma 📺"
        await atv.keyboard.text_clear()
        assert await atv.keyboard.text_get() == ""
        await send("blur")
        assert not await receive("focused")
        await wait_for_focus(KeyboardFocusState.Unfocused)
        await atv.keyboard.text_append("ignored")
        assert await atv.keyboard.text_get() is None
        await atv.remote_control.up()
        await atv.remote_control.select()
        await atv.remote_control.home()
        # HID button API: this receiver intentionally has no absolute volume feedback.
        await atv.remote_control.volume_up()
        expected = ["up", "accept", "home", "volumeUp"]
        for name in expected:
            down = await receive("action")
            up = await receive("action")
            assert (down["action"], down["pressed"]) == (name, True), down
            assert (up["action"], up["pressed"]) == (name, False), up
        pending = atv.close()
        if pending:
            await asyncio.gather(*pending)
        # Recreate the entire receiver. Use only the remembered address and credentials.
        remembered = await wait_for_attempt("disconnected")
        assert len(remembered["devices"]) == 1 and not remembered["devices"][0]["connected"]
        await send("restart")
        assert await receive("port") == port, "The cached Companion endpoint changed"
        await send("status")
        status = await receive("status")
        assert status["devices"] == remembered["devices"] and status["lastAttempt"] is None
        protocols.clear()
        with patch.object(CompanionProtocol, "_handle_opack", observe_opack):
            atv = await pyatv.connect(config(credentials), asyncio.get_running_loop())
        assert len(protocols) == 1
        # A response to an event has no command identifier. It must neither
        # dispatch a button nor close the authenticated connection.
        protocol = protocols[0]
        events.clear()
        protocol.send_opack(FrameType.E_OPACK, {"_t": 3, "_x": 0, "_c": {}})
        protocol.send_opack(FrameType.E_OPACK, {
            "_t": 3, "_x": 1, "_i": "_hidC", "_c": {"_hidC": 6, "_hBtS": 2}
        })
        reply = await protocol.exchange_opack(
            FrameType.E_OPACK, {"_i": "FetchAttentionState", "_t": 2, "_c": {}}, timeout=3
        )
        assert reply["_c"]["state"] == 3
        assert (await wait_for_attempt("verified"))["devices"][0]["connected"]
        assert not any("action" in event for event in events), "A response dispatched a button"
        for dimensions in ({}, {"_width": 640}, {"_height": 480}):
            reply = await protocols[0].exchange_opack(
                FrameType.E_OPACK, {"_i": "_touchStart", "_t": 2, "_c": dimensions}, timeout=3
            )
            assert reply["_c"]["_i"] == 1, reply
        await atv.remote_control.down()
        assert (await receive("action"))["action"] == "down"
        await receive("action")
        await send("revoke")
        await receive("revoked")
        await asyncio.sleep(.1)
        try:
            await atv.remote_control.up()
        except (pyatv.exceptions.ProtocolError, pyatv.exceptions.InvalidStateError, pyatv.exceptions.BlockedStateError):
            pass
        else:
            raise AssertionError("revoked live connection accepted controls")
        pending = atv.close()
        if pending:
            await asyncio.gather(*pending)
        try:
            other = await pyatv.connect(config(credentials), asyncio.get_running_loop())
        except (pyatv.exceptions.AuthenticationError, pyatv.exceptions.ConnectionFailedError, pyatv.exceptions.ProtocolError):
            pass
        else:
            other.close()
            raise AssertionError("revoked identity accepted")
        assert not (await wait_for_attempt("rejected"))["devices"]
        print("PASS: wrong PIN rejected, delayed PIN entry, signed-safe XID boundaries in encrypted session/keyboard replies, keyboard focus/read/append/replace/clear, commands, restart, reconnect, response frames, attempt status, revocation")
    finally:
        await send("quit")
        await asyncio.wait_for(proc.wait(), 10)

asyncio.run(main())

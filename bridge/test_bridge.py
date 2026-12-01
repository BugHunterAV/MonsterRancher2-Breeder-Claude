#!/usr/bin/env python3
"""Testes automatizados da ponte local mr2dx_bridge.py (sem precisar do jogo aberto)."""

from __future__ import annotations

import base64
import json
import os
from pathlib import Path
import socket
import struct
import sys
import threading
import urllib.request

BRIDGE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BRIDGE_DIR))

import mr2dx_bridge as bridge  # noqa: E402


def test_struct_and_char_decoding() -> None:
    bridge.run_self_test()

    # Testa decodificacao de pontuacao e sub-raca rara (???)
    text = "Rex-01!"
    enc = bridge.encode_mr2_string(text, 24)
    assert bridge.decode_mr2_string(enc) == text

    blk = bytearray(bridge.MONSTER_BLOCK_SIZE)
    struct.pack_into("<H", blk, 0x00, 48)
    blk[0x04] = 8   # Zuum
    blk[0x08] = 38  # ??? (raro)
    struct.pack_into("<6H", blk, 0x0C, 300, 220, 180, 240, 210, 190)
    struct.pack_into("<2H", blk, 0x1C, 310, 350)
    blk[0x23] = 15
    struct.pack_into("<b", blk, 0x27, -2)  # Stress negativo possivel inicialmente
    blk[0x2C:0x32] = bytes([2, 1, 2, 2, 2, 2])
    blk[0x16C : 0x16C + 24] = bridge.encode_mr2_string("ZuumRaro", 24)
    blk[0x18E] = 1
    blk[0x18F] = 2
    blk[0x190] = 0

    parsed = bridge.parse_monster_block(bytes(blk))
    assert parsed is not None
    assert parsed["main"] == "Zuum"
    assert parsed["sub"] == "???"
    assert parsed["isRareSub"] is True
    assert parsed["stress"] == -2
    assert parsed["rankLabel"] == "D"

    # Testa monstro sem nenhum Grau A (0..4 -> 1..5 sem inflar +1)
    blk_no_a = bytearray(blk)
    blk_no_a[0x2C:0x32] = bytes([2, 2, 1, 2, 2, 2])  # POW=C, INT=C, LIF=D, SKI=C, SPD=C, DEF=C
    parsed_no_a = bridge.parse_monster_block(bytes(blk_no_a))
    assert parsed_no_a is not None
    assert parsed_no_a["growthRates"] == [2, 3, 3, 3, 3, 3]

    # Rejeita initial_lifespan == 0 e growthRate > 4
    blk_bad_life = bytearray(blk)
    struct.pack_into("<H", blk_bad_life, 0x1E, 0)
    assert bridge.parse_monster_block(bytes(blk_bad_life)) is None

    blk_bad_gr = bytearray(blk)
    blk_bad_gr[0x2C] = 5
    assert bridge.parse_monster_block(bytes(blk_bad_gr)) is None

    print("PASS: test_struct_and_char_decoding OK.")


def test_http_and_websocket_mock_server() -> None:
    reader = bridge.MockStateProvider("overload")
    hub = bridge.BridgeHub(reader)
    hub.refresh_once()

    server = bridge.create_server(0, hub, bridge.REPO_ROOT)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()

    try:
        # 1. HTTP /api/status
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/status", timeout=5) as resp:
            assert resp.status == 200
            status_json = json.loads(resp.read().decode("utf-8"))
            assert status_json["bridge"] == "mr2dx-bridge"
            assert status_json["source"] == "mock"

        # 2. HTTP /api/state
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/state", timeout=5) as resp:
            assert resp.status == 200
            state_json = json.loads(resp.read().decode("utf-8"))
            assert state_json["status"] == "ok"
            assert state_json["monster"]["name"] == "Rex"
            assert state_json["monster"]["fatigue"] == 58

        # 3. HTTP static file
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/index.html", timeout=5) as resp:
            assert resp.status == 200
            html = resp.read().decode("utf-8")
            assert "MR2 Breeder" in html

        # 4. WebSocket handshake + frame + comando mock_step
        sock = socket.create_connection(("127.0.0.1", port), timeout=5)
        try:
            key = base64.b64encode(os.urandom(16)).decode("ascii")
            req = (
                f"GET /ws HTTP/1.1\r\n"
                f"Host: 127.0.0.1:{port}\r\n"
                f"Upgrade: websocket\r\n"
                f"Connection: Upgrade\r\n"
                f"Sec-WebSocket-Key: {key}\r\n"
                f"Sec-WebSocket-Version: 13\r\n\r\n"
            )
            sock.sendall(req.encode("ascii"))
            raw_head = b""
            while b"\r\n\r\n" not in raw_head:
                b = sock.recv(1)
                assert b, "Handshake WS fechou antes do fim"
                raw_head += b
            assert b"101 Switching Protocols" in raw_head

            # Primeiro snapshot ao conectar
            frame = bridge.ws_read_frame(sock)
            assert frame is not None
            opcode, payload = frame
            assert opcode == 0x1
            msg = json.loads(payload.decode("utf-8"))
            assert msg["monster"]["name"] == "Rex"
            age_before = msg["monster"]["age"]

            # Envia comando mascarado (padrao cliente WS RFC 6455) para avancar mock
            cmd_bytes = json.dumps({"cmd": "mock_step"}).encode("utf-8")
            mask = os.urandom(4)
            masked_payload = bytes(cmd_bytes[i] ^ mask[i % 4] for i in range(len(cmd_bytes)))
            client_frame = bytes([0x81, 0x80 | len(cmd_bytes)]) + mask + masked_payload
            sock.sendall(client_frame)

            frame2 = bridge.ws_read_frame(sock)
            assert frame2 is not None
            msg2 = json.loads(frame2[1].decode("utf-8"))
            assert msg2["monster"]["age"] == age_before + 1
            assert msg2["monster"]["lifespan"] < msg["monster"]["lifespan"]

            # Avanca varias semanas (4 por vez) e verifica mudanca de lifeStage
            for _ in range(4):
                cmd4 = json.dumps({"cmd": "mock_step", "weeks": 4}).encode("utf-8")
                mask4 = os.urandom(4)
                masked4 = bytes(cmd4[i] ^ mask4[i % 4] for i in range(len(cmd4)))
                sock.sendall(bytes([0x81, 0x80 | len(cmd4)]) + mask4 + masked4)
                frame_n = bridge.ws_read_frame(sock)
                assert frame_n is not None
                msg_n = json.loads(frame_n[1].decode("utf-8"))

            assert msg_n["monster"]["age"] == age_before + 17
            assert msg_n["monster"]["lifeStage"] == 4
            assert msg_n["monster"]["lifeStageLabel"] == "Prime"
            assert (
                msg_n["monster"]["form"] != msg["monster"]["form"]
                or msg_n["monster"]["loyalSpoil"] != msg["monster"]["loyalSpoil"]
                or msg_n["monster"]["loyalFear"] != msg["monster"]["loyalFear"]
            )
        finally:
            sock.close()

        print(f"PASS: HTTP + WebSocket /ws validados na porta {port}.")
    finally:
        hub.stop()
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    test_struct_and_char_decoding()
    test_http_and_websocket_mock_server()
    print("\nTODOS OS TESTES DA PONTE PASSARAM.")

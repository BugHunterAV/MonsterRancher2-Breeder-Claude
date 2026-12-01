#!/usr/bin/env python3
"""
MR2 DX Copiloto - Ponte Local Read-Only (Windows) + Servidor WebSocket/HTTP.

100% Python stdlib (sem pip install). Le a memoria do processo MF2.exe
usando apenas PROCESS_VM_READ | PROCESS_QUERY_INFORMATION (somente leitura)
e envia snapshots em tempo real para a aba Copiloto via WebSocket.
"""

from __future__ import annotations

import argparse
import base64
import ctypes
from ctypes import wintypes
import hashlib
import http.server
import json
import math
import mimetypes
import os
from pathlib import Path
import socket
import socketserver
import struct
import sys
import threading
import time
import urllib.parse
import webbrowser


REPO_ROOT = Path(__file__).resolve().parent.parent

# Offsets base do executavel MF2.exe (Steam MR2 DX)
PSX_BASE_US = 0x002DEC6C  # Steam EN/US 1.001+
PSX_BASE_JP = 0x002CA504  # Steam JP

OFF_MONSTER = 0x00097A0C
MONSTER_BLOCK_SIZE = 0x1E0

OFF_MONEY = 0x0009A568
OFF_INVENTORY = 0x0009923C
INVENTORY_SLOTS = 20

# Offsets relativos a ExeBase (US)
OFF_WEEK_US = 0x00379444
OFF_UNLOCKED_US = 0x003795A2
UNLOCKED_BYTES = 44

GENUS_MAP = {
    0: "Pixie",
    1: "Dragon",
    2: "Centaur",
    3: "ColorPandora",
    4: "Beaclon",
    5: "Henger",
    6: "Wracky",
    7: "Golem",
    8: "Zuum",
    9: "Durahan",
    10: "Arrow Head",
    11: "Tiger",
    12: "Hopper",
    13: "Hare",
    14: "Baku",
    15: "Gali",
    16: "Kato",
    17: "Zilla",
    18: "Bajarl",
    19: "Mew",
    20: "Phoenix",
    21: "Ghost",
    22: "Metalner",
    23: "Suezo",
    24: "Jill",
    25: "Mocchi",
    26: "Joker",
    27: "Gaboo",
    28: "Jell",
    29: "Undine",
    30: "Niton",
    31: "Mock",
    32: "Ducken",
    33: "Plant",
    34: "Monol",
    35: "Ape",
    36: "Worm",
    37: "Naga",
}

RARE_GENUS_IDS = {38, 39, 40, 41, 42, 43}

LIFE_STAGES = {
    0: "Baby",
    1: "Child",
    2: "Adolescent",
    3: "LateAdolescent",
    4: "Prime",
    5: "SubPrime",
    6: "Elder",
    7: "LateElder",
    8: "OldAge",
    9: "Twilight",
}

LIFE_TYPES = {
    0: "Normal",
    1: "Precocious",
    2: "LateBloom",
    3: "Sustainable",
    4: "Prodigy",
}

RANKS = {0: "E", 1: "D", 2: "C", 3: "B", 4: "A", 5: "S"}

ITEM_NAMES = {
    0: "Potato",
    1: "Fish",
    2: "Meat",
    3: "Milk",
    4: "Cup Jelly",
    5: "Tablets",
    6: "Sculpture",
    7: "Gemini's Pot",
    8: "Lump of Ice",
    9: "Fire Stone",
    10: "Pure Gold",
    11: "Pure Gold",
    12: "Pure Silver",
    13: "Pure Platina",
    14: "Mango",
    15: "Candy",
    16: "Smoked Snake",
    17: "Apple Cake",
    18: "Mint Leaf",
    19: "Powder",
    20: "Sweet Jelly",
    21: "Sour Jelly",
    22: "Crab's Claw",
    23: "Nuts Oil",
    24: "Nuts Oil (Used)",
    25: "Star Prune",
    26: "Golden Peach",
    27: "Silver Peach",
    30: "Magic Banana",
    31: "Half-Eaten",
    32: "Irritater",
    33: "Griever",
    34: "Teromeann",
    35: "Manseitan",
    36: "Larox",
    37: "Kasseitan",
    38: "Troron",
    39: "Nageel",
    40: "Torokachin FX",
    41: "Paradoxine",
    65: "Torles Water",
    90: "Dragon Tusk",
    92: "Double Edged",
    93: "Magic Pot",
    94: "Mask",
    96: "Big Boots",
    97: "Fire Feather",
    100: "Zilla Beard",
    130: "Empty",
    255: "Empty",
}


def _build_mr2_char_map() -> dict[int, str]:
    cmap: dict[int, str] = {}
    for i in range(26):
        cmap[0xB500 + i] = chr(ord("A") + i)
        cmap[0xB51A + i] = chr(ord("a") + i)
    for i in range(10):
        cmap[0xB557 + i] = chr(ord("0") + i)
    punct = {
        0xB534: ".",
        0xB535: "-",
        0xB536: "!",
        0xB537: "?",
        0xB538: "-",
        0xB539: ",",
        0xB53A: ".",
        0xB53B: "+",
        0xB53C: "@",
        0xB53D: "/",
        0xB53E: "-",
        0xB53F: "%",
        0xB540: "=",
        0xB546: "x",
        0xB549: "'",
        0xB54A: '"',
        0xB54B: ":",
        0xB54C: "~",
        0xB54F: "(",
        0xB550: ")",
        0xB561: " ",
    }
    cmap.update(punct)
    return cmap


MR2_CHAR_MAP = _build_mr2_char_map()


def decode_mr2_string(raw: bytes) -> str:
    """Decodifica texto na codificacao proprietaria do MR2 DX com fallback ASCII."""
    if not raw:
        return ""
    out: list[str] = []
    i = 0
    n = len(raw)
    while i < n:
        b = raw[i]
        if b in (0x00, 0xFF):
            break
        if 0xB0 <= b <= 0xCF and i + 1 < n:
            code = (b << 8) | raw[i + 1]
            if code in (0xFF00, 0xFFFF):
                break
            ch = MR2_CHAR_MAP.get(code)
            if ch is not None:
                out.append(ch)
            i += 2
            continue
        if 0xA2 <= b <= 0xAB:
            out.append(chr(ord("0") + (b - 0xA2)))
            i += 1
            continue
        if 32 <= b <= 126:
            out.append(chr(b))
        i += 1
    return "".join(out).strip()


def encode_mr2_string(text: str, max_bytes: int = 24) -> bytes:
    """Codifica texto ASCII no formato MR2 DX (util para testes)."""
    rev = {v: k for k, v in MR2_CHAR_MAP.items()}
    buf = bytearray()
    for ch in text:
        code = rev.get(ch)
        if code is None:
            continue
        if len(buf) + 3 > max_bytes:
            break
        buf.append((code >> 8) & 0xFF)
        buf.append(code & 0xFF)
    buf.append(0xFF)
    while len(buf) < max_bytes:
        buf.append(0x00)
    return bytes(buf[:max_bytes])


def resolve_genus_pair(main_id: int, sub_id: int) -> tuple[str | None, str | None, bool]:
    main_breed = GENUS_MAP.get(main_id)
    if not main_breed:
        return None, None, False
    if sub_id in RARE_GENUS_IDS:
        return main_breed, "???", True
    sub_breed = GENUS_MAP.get(sub_id)
    if not sub_breed:
        return main_breed, main_breed, False
    return main_breed, sub_breed, False


def parse_monster_block(raw: bytes) -> dict | None:
    """Extrai dados do bloco de memoria do monstro ativo (base +0x97A0C)."""
    if not raw or len(raw) < 0x192:
        return None

    age = struct.unpack_from("<H", raw, 0x00)[0]
    genus_main_id = raw[0x04]
    genus_sub_id = raw[0x08]
    main_breed, sub_breed, is_rare = resolve_genus_pair(genus_main_id, genus_sub_id)
    if not main_breed:
        return None

    life, power, defense, skill, speed, intelligence = struct.unpack_from("<6H", raw, 0x0C)
    stats = [life, power, intelligence, skill, speed, defense]
    if any(s < 1 or s > 999 for s in stats):
        return None

    lifespan, initial_lifespan = struct.unpack_from("<2H", raw, 0x1C)
    if lifespan > 2000 or initial_lifespan > 2000:
        return None

    life_stage = raw[0x18F]
    life_type = raw[0x190]
    if life_stage > 9 or life_type > 4:
        return None

    nature_raw = struct.unpack_from("<h", raw, 0x20)[0]
    nature_mod = int(math.trunc(math.sin(math.pi * nature_raw / 2048.0) * 100.0))
    fatigue = raw[0x23]
    fame = raw[0x24]
    stress = struct.unpack_from("<b", raw, 0x27)[0]
    if fatigue > 120 or stress < -50 or stress > 120:
        return None
    loyal_spoil = raw[0x28]
    loyal_fear = raw[0x29]
    form_raw = struct.unpack_from("<b", raw, 0x2A)[0]

    # Ordem na RAM: 0x2C=POW, 0x2D=INT, 0x2E=LIF, 0x2F=SKI, 0x30=SPD, 0x31=DEF
    gr_pow, gr_int, gr_lif, gr_skl, gr_spd, gr_def = raw[0x2C:0x32]
    gr_app_raw = [gr_lif, gr_pow, gr_int, gr_skl, gr_spd, gr_def]
    # Normaliza para escala 1..5 (1=E .. 5=A) se vier 0-indexado (0..4)
    if max(gr_app_raw) <= 4:
        growth_rates = [max(1, min(5, g + 1)) for g in gr_app_raw]
    else:
        growth_rates = [max(1, min(5, g)) for g in gr_app_raw]

    nature_base = struct.unpack_from("<b", raw, 0x45)[0]
    train_boost = struct.unpack_from("<H", raw, 0x64)[0]
    cup_jelly_count = raw[0xB1]
    used_peach_gold = raw[0xB2] != 0
    used_peach_silver = raw[0xB3] != 0

    motiv_keys = [
        "Domino",
        "Study",
        "Run",
        "Shoot",
        "Dodge",
        "Endure",
        "Pull",
        "Meditate",
        "Leap",
        "Swim",
    ]
    motivation = {k: int(raw[0xDC + idx]) for idx, k in enumerate(motiv_keys)}

    drug = raw[0xF6]
    drug_duration = raw[0xF8]
    item_used = raw[0xFA] != 0
    item_like = raw[0x106]
    item_dislike = raw[0x108]

    name = decode_mr2_string(raw[0x16C : 0x16C + 24])
    if not name:
        name = main_breed

    rank = raw[0x18E]
    arena_speed = raw[0x1D2] if len(raw) > 0x1D3 else 3
    guts_rate = raw[0x1D3] if len(raw) > 0x1D3 else 10

    return {
        "name": name,
        "main": main_breed,
        "sub": sub_breed,
        "isRareSub": is_rare,
        "genusMainId": genus_main_id,
        "genusSubId": genus_sub_id,
        "age": age,
        "stats": stats,
        "lifespan": lifespan,
        "initialLifespan": initial_lifespan,
        "fatigue": fatigue,
        "stress": stress,
        "fame": fame,
        "natureRaw": nature_raw,
        "natureMod": nature_mod,
        "natureBase": nature_base,
        "loyalSpoil": loyal_spoil,
        "loyalFear": loyal_fear,
        "form": form_raw,
        "growthRates": growth_rates,
        "trainBoost": train_boost,
        "cupJellyCount": cup_jelly_count,
        "usedPeachGold": used_peach_gold,
        "usedPeachSilver": used_peach_silver,
        "motivation": motivation,
        "drug": drug,
        "drugDuration": drug_duration,
        "itemUsed": item_used,
        "itemLike": item_like,
        "itemLikeName": ITEM_NAMES.get(item_like, f"Item #{item_like}" if item_like not in (130, 255) else "None"),
        "itemDislike": item_dislike,
        "itemDislikeName": ITEM_NAMES.get(item_dislike, f"Item #{item_dislike}" if item_dislike not in (130, 255) else "None"),
        "rank": rank,
        "rankLabel": RANKS.get(rank, "E"),
        "lifeStage": life_stage,
        "lifeStageLabel": LIFE_STAGES.get(life_stage, "Unknown"),
        "lifeType": life_type,
        "lifeTypeLabel": LIFE_TYPES.get(life_type, "Normal"),
        "arenaSpeed": arena_speed,
        "gutsRate": guts_rate,
    }


# ==================== WINDOWS PROCESS READER (READ-ONLY) ====================

if sys.platform == "win32":
    TH32CS_SNAPPROCESS = 0x00000002
    TH32CS_SNAPMODULE = 0x00000008
    TH32CS_SNAPMODULE32 = 0x00000010
    PROCESS_VM_READ = 0x0010
    PROCESS_QUERY_INFORMATION = 0x0400
    INVALID_HANDLE_VALUE = ctypes.c_void_p(-1).value

    class PROCESSENTRY32W(ctypes.Structure):
        _fields_ = [
            ("dwSize", wintypes.DWORD),
            ("cntUsage", wintypes.DWORD),
            ("th32ProcessID", wintypes.DWORD),
            ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
            ("th32ModuleID", wintypes.DWORD),
            ("cntThreads", wintypes.DWORD),
            ("th32ParentProcessID", wintypes.DWORD),
            ("pcPriClassBase", wintypes.LONG),
            ("dwFlags", wintypes.DWORD),
            ("szExeFile", wintypes.WCHAR * 260),
        ]

    class MODULEENTRY32W(ctypes.Structure):
        _fields_ = [
            ("dwSize", wintypes.DWORD),
            ("th32ModuleID", wintypes.DWORD),
            ("th32ProcessID", wintypes.DWORD),
            ("GlblcntUsage", wintypes.DWORD),
            ("ProccntUsage", wintypes.DWORD),
            ("modBaseAddr", ctypes.POINTER(ctypes.c_byte)),
            ("modBaseSize", wintypes.DWORD),
            ("hModule", wintypes.HMODULE),
            ("szModule", wintypes.WCHAR * 256),
            ("szExePath", wintypes.WCHAR * 260),
        ]

    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _kernel32.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
    _kernel32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
    _kernel32.Process32FirstW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
    _kernel32.Process32FirstW.restype = wintypes.BOOL
    _kernel32.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
    _kernel32.Process32NextW.restype = wintypes.BOOL
    _kernel32.Module32FirstW.argtypes = [wintypes.HANDLE, ctypes.POINTER(MODULEENTRY32W)]
    _kernel32.Module32FirstW.restype = wintypes.BOOL
    _kernel32.Module32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(MODULEENTRY32W)]
    _kernel32.Module32NextW.restype = wintypes.BOOL
    _kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    _kernel32.OpenProcess.restype = wintypes.HANDLE
    _kernel32.ReadProcessMemory.argtypes = [
        wintypes.HANDLE,
        ctypes.c_void_p,
        ctypes.c_void_p,
        ctypes.c_size_t,
        ctypes.POINTER(ctypes.c_size_t),
    ]
    _kernel32.ReadProcessMemory.restype = wintypes.BOOL
    _kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
    _kernel32.CloseHandle.restype = wintypes.BOOL
    _kernel32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
    _kernel32.GetExitCodeProcess.restype = wintypes.BOOL


class WindowsProcessReader:
    """Leitor somente-leitura para o processo MF2.exe no Windows."""

    def __init__(self, target_names: tuple[str, ...] = ("MF2.exe",)) -> None:
        self.target_names = tuple(n.lower() for n in target_names)
        self.pid: int | None = None
        self.handle: int | None = None
        self.exe_base: int = 0
        self.region: str | None = None

    def close(self) -> None:
        if sys.platform == "win32" and self.handle:
            _kernel32.CloseHandle(self.handle)
        self.handle = None
        self.pid = None
        self.exe_base = 0
        self.region = None

    def _is_alive(self) -> bool:
        if sys.platform != "win32" or not self.handle:
            return False
        code = wintypes.DWORD()
        if not _kernel32.GetExitCodeProcess(self.handle, ctypes.byref(code)):
            return False
        return code.value == 259  # STILL_ACTIVE

    def attach(self) -> bool:
        if sys.platform != "win32":
            return False
        if self._is_alive() and self.exe_base:
            return True
        self.close()

        snap = _kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
        if snap == INVALID_HANDLE_VALUE:
            return False

        pid_found: int | None = None
        try:
            pe = PROCESSENTRY32W()
            pe.dwSize = ctypes.sizeof(PROCESSENTRY32W)
            ok = _kernel32.Process32FirstW(snap, ctypes.byref(pe))
            while ok:
                if pe.szExeFile.lower() in self.target_names:
                    pid_found = int(pe.th32ProcessID)
                    break
                ok = _kernel32.Process32NextW(snap, ctypes.byref(pe))
        finally:
            _kernel32.CloseHandle(snap)

        if not pid_found:
            return False

        mod_snap = _kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid_found)
        if mod_snap == INVALID_HANDLE_VALUE:
            return False

        base_addr = 0
        try:
            me = MODULEENTRY32W()
            me.dwSize = ctypes.sizeof(MODULEENTRY32W)
            ok = _kernel32.Module32FirstW(mod_snap, ctypes.byref(me))
            while ok:
                if me.szModule.lower() in self.target_names:
                    base_addr = ctypes.cast(me.modBaseAddr, ctypes.c_void_p).value or 0
                    break
                ok = _kernel32.Module32NextW(mod_snap, ctypes.byref(me))
            if not base_addr:
                me.dwSize = ctypes.sizeof(MODULEENTRY32W)
                if _kernel32.Module32FirstW(mod_snap, ctypes.byref(me)):
                    base_addr = ctypes.cast(me.modBaseAddr, ctypes.c_void_p).value or 0
        finally:
            _kernel32.CloseHandle(mod_snap)

        if not base_addr:
            return False

        handle = _kernel32.OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_INFORMATION, False, pid_found)
        if not handle:
            return False

        self.pid = pid_found
        self.handle = handle
        self.exe_base = base_addr
        return True

    def read_bytes(self, address: int, size: int) -> bytes | None:
        if sys.platform != "win32" or not self.handle:
            return None
        buf = (ctypes.c_ubyte * size)()
        read_len = ctypes.c_size_t(0)
        ok = _kernel32.ReadProcessMemory(
            self.handle,
            ctypes.c_void_p(address),
            buf,
            size,
            ctypes.byref(read_len),
        )
        if not ok or read_len.value < size:
            return None
        return bytes(buf)

    def read_snapshot(self) -> dict:
        if not self.attach():
            return {
                "status": "waiting_game",
                "source": "live",
                "process": "MF2.exe",
                "connected": False,
                "timestamp": time.time(),
            }

        psx_candidates = [("US", self.exe_base + PSX_BASE_US), ("JP", self.exe_base + PSX_BASE_JP)]
        if self.region == "JP":
            psx_candidates.reverse()

        monster = None
        psx_base = 0
        region_used = "US"

        for reg, base in psx_candidates:
            raw_mon = self.read_bytes(base + OFF_MONSTER, MONSTER_BLOCK_SIZE)
            if raw_mon:
                parsed = parse_monster_block(raw_mon)
                if parsed:
                    monster = parsed
                    psx_base = base
                    region_used = reg
                    self.region = reg
                    break

        if not monster:
            return {
                "status": "waiting_monster",
                "source": "live",
                "process": "MF2.exe",
                "pid": self.pid,
                "connected": True,
                "timestamp": time.time(),
            }

        money_raw = self.read_bytes(psx_base + OFF_MONEY, 4)
        money = struct.unpack_from("<i", money_raw, 0)[0] if money_raw else 0
        if money < 0 or money > 99999999:
            money = 0

        inv_raw = self.read_bytes(psx_base + OFF_INVENTORY, INVENTORY_SLOTS * 4)
        inventory: list[dict] = []
        if inv_raw:
            for slot in range(INVENTORY_SLOTS):
                item_id = inv_raw[slot * 4]
                if item_id not in (130, 255):
                    inventory.append({
                        "slot": slot,
                        "id": item_id,
                        "name": ITEM_NAMES.get(item_id, f"Item #{item_id}"),
                    })

        week = None
        unlocked_breeds: list[str] = []
        if region_used == "US":
            wk_raw = self.read_bytes(self.exe_base + OFF_WEEK_US, 4)
            if wk_raw:
                wk_val = struct.unpack_from("<I", wk_raw, 0)[0]
                if wk_val < 500000:
                    week = wk_val
            unl_raw = self.read_bytes(self.exe_base + OFF_UNLOCKED_US, UNLOCKED_BYTES)
            if unl_raw:
                for idx in range(38):
                    if unl_raw[idx] != 0 and idx in GENUS_MAP:
                        unlocked_breeds.append(GENUS_MAP[idx])

        return {
            "status": "ok",
            "source": "live",
            "process": "MF2.exe",
            "pid": self.pid,
            "region": region_used,
            "connected": True,
            "timestamp": time.time(),
            "game": {
                "money": money,
                "week": week,
                "inventory": inventory,
                "unlockedBreeds": unlocked_breeds,
            },
            "monster": monster,
        }


# ==================== MODO MOCK (PARA TESTES SEM JOGO) ====================

LIFE_STAGE_THRESHOLDS = {
    0: [0.10, 0.20, 0.30, 0.40, 0.55, 0.70, 0.80, 0.90, 0.95, 1.01],  # Normal
    1: [0.05, 0.10, 0.15, 0.25, 0.45, 0.60, 0.75, 0.85, 0.95, 1.01],  # Precocious
    2: [0.10, 0.25, 0.40, 0.55, 0.70, 0.80, 0.85, 0.90, 0.95, 1.01],  # LateBloom
    3: [0.05, 0.15, 0.25, 0.40, 0.65, 0.80, 0.85, 0.90, 0.95, 1.01],  # Sustainable
    4: [0.05, 0.10, 0.20, 0.30, 0.55, 0.70, 0.80, 0.90, 0.95, 1.01],  # Prodigy
}


def calc_life_stage(lifespan: int, initial_lifespan: int, life_type: int) -> int:
    init = max(1, int(initial_lifespan or 300))
    rem = max(0, int(lifespan or 0))
    elapsed_ratio = max(0.0, min(1.0, (init - rem) / init))
    thresholds = LIFE_STAGE_THRESHOLDS.get(int(life_type or 0), LIFE_STAGE_THRESHOLDS[0])
    for idx, limit in enumerate(thresholds):
        if limit > elapsed_ratio:
            return idx
    return 9


MOCK_SCENARIOS = {
    "prime": {
        "name": "Collie",
        "main": "Tiger",
        "sub": "Suezo",
        "isRareSub": False,
        "age": 184,
        "stats": [265, 210, 415, 560, 435, 165],
        "lifespan": 136,
        "initialLifespan": 320,
        "fatigue": 22,
        "stress": 12,
        "fame": 64,
        "natureMod": -28,
        "natureBase": -28,
        "loyalSpoil": 78,
        "loyalFear": 38,
        "form": 2,
        "growthRates": [2, 2, 4, 5, 3, 1],
        "usedPeachGold": False,
        "usedPeachSilver": False,
        "itemUsed": False,
        "itemLike": 1,
        "itemDislike": 4,
        "rank": 3,
        "rankLabel": "B",
        "lifeStage": 4,
        "lifeStageLabel": "Prime",
        "lifeType": 2,
        "lifeTypeLabel": "LateBloom",
        "money": 18400,
        "week": 184,
        "inventory": [
            {"slot": 0, "id": 7, "name": "Gemini's Pot"},
            {"slot": 1, "id": 23, "name": "Nuts Oil"},
            {"slot": 2, "id": 18, "name": "Mint Leaf"},
            {"slot": 3, "id": 26, "name": "Golden Peach"},
        ],
    },
    "overload": {
        "name": "Rex",
        "main": "Zuum",
        "sub": "Zuum",
        "isRareSub": False,
        "age": 126,
        "stats": [280, 310, 175, 290, 260, 240],
        "lifespan": 224,
        "initialLifespan": 350,
        "fatigue": 58,
        "stress": 31,
        "fame": 40,
        "natureMod": 10,
        "natureBase": 10,
        "loyalSpoil": 62,
        "loyalFear": 34,
        "form": -8,
        "growthRates": [3, 4, 2, 4, 3, 3],
        "usedPeachGold": False,
        "usedPeachSilver": False,
        "itemUsed": False,
        "itemLike": 2,
        "itemDislike": 0,
        "rank": 2,
        "rankLabel": "C",
        "lifeStage": 3,
        "lifeStageLabel": "LateAdolescent",
        "lifeType": 0,
        "lifeTypeLabel": "Normal",
        "money": 6200,
        "week": 126,
        "inventory": [
            {"slot": 0, "id": 18, "name": "Mint Leaf"},
            {"slot": 1, "id": 23, "name": "Nuts Oil"},
        ],
    },
    "dislike_tablets": {
        "name": "Pudding",
        "main": "Mocchi",
        "sub": "Plant",
        "isRareSub": False,
        "age": 175,
        "stats": [340, 230, 290, 390, 360, 270],
        "lifespan": 215,
        "initialLifespan": 390,
        "fatigue": 28,
        "stress": 16,
        "fame": 52,
        "natureMod": 54,
        "natureBase": 54,
        "loyalSpoil": 84,
        "loyalFear": 30,
        "form": 4,
        "growthRates": [4, 2, 3, 4, 3, 3],
        "usedPeachGold": False,
        "usedPeachSilver": False,
        "itemUsed": False,
        "itemLike": 20,
        "itemDislike": 5,
        "rank": 3,
        "rankLabel": "B",
        "lifeStage": 4,
        "lifeStageLabel": "Prime",
        "lifeType": 0,
        "lifeTypeLabel": "Normal",
        "money": 12400,
        "week": 175,
        "inventory": [
            {"slot": 0, "id": 23, "name": "Nuts Oil"},
            {"slot": 1, "id": 18, "name": "Mint Leaf"},
        ],
    },
    "low_gold": {
        "name": "Breeze",
        "main": "Hare",
        "sub": "Hare",
        "isRareSub": False,
        "age": 72,
        "stats": [125, 220, 80, 175, 240, 70],
        "lifespan": 228,
        "initialLifespan": 300,
        "fatigue": 14,
        "stress": 8,
        "fame": 15,
        "natureMod": 45,
        "natureBase": 45,
        "loyalSpoil": 42,
        "loyalFear": 22,
        "form": 0,
        "growthRates": [3, 5, 1, 3, 5, 1],
        "usedPeachGold": False,
        "usedPeachSilver": False,
        "itemUsed": False,
        "itemLike": 2,
        "itemDislike": 3,
        "rank": 0,
        "rankLabel": "E",
        "lifeStage": 2,
        "lifeStageLabel": "Adolescent",
        "lifeType": 0,
        "lifeTypeLabel": "Normal",
        "money": 320,
        "week": 72,
        "inventory": [],
    },
}


class MockStateProvider:
    def __init__(self, scenario: str = "prime") -> None:
        self.scenario = "prime"
        self.step_count = 0
        self._age = 0
        self._lifespan = 300
        self._fatigue = 0
        self._stress = 0
        self._form = 0
        self._loyal_spoil = 50
        self._loyal_fear = 30
        self._stats = [100, 100, 100, 100, 100, 100]
        self._week = 0
        self.set_scenario(scenario)

    def set_scenario(self, scenario: str) -> None:
        self.scenario = scenario if scenario in MOCK_SCENARIOS else "prime"
        tpl = MOCK_SCENARIOS[self.scenario]
        self.step_count = 0
        self._age = int(tpl["age"])
        self._lifespan = int(tpl["lifespan"])
        self._fatigue = int(tpl["fatigue"])
        self._stress = int(tpl["stress"])
        self._form = int(tpl["form"])
        self._loyal_spoil = int(tpl["loyalSpoil"])
        self._loyal_fear = int(tpl["loyalFear"])
        self._stats = list(tpl["stats"])
        self._week = int(tpl["week"])

    def advance(self, weeks: int = 1) -> None:
        tpl = MOCK_SCENARIOS[self.scenario]
        steps = max(1, min(24, int(weeks or 1)))
        for _ in range(steps):
            self.step_count += 1
            li = self._stress * 2 + self._fatigue
            extra_lost = 0 if li < 70 else min(7, (li - 70) // 35 + 1)
            self._age += 1
            self._week += 1
            self._lifespan = max(1, self._lifespan - 1 - extra_lost)

            if li >= 70 or self._fatigue >= 65 or self._stress >= 35:
                self._fatigue = max(0, self._fatigue - 35)
                self._stress = max(0, self._stress - 8)
                self._form = min(100, self._form + 3)
                self._loyal_spoil = min(100, self._loyal_spoil + 2)
            else:
                self._fatigue = min(100, self._fatigue + 10)
                self._stress = min(100, self._stress + 5)
                self._form = max(-100, self._form - 1)
                if self._loyal_spoil - self._loyal_fear > 30:
                    self._loyal_fear = min(100, self._loyal_fear + 2)
                    self._loyal_spoil = max(0, self._loyal_spoil - 1)
                elif self._loyal_spoil <= self._loyal_fear:
                    self._loyal_spoil = min(100, self._loyal_spoil + 1)
                else:
                    self._loyal_fear = min(100, self._loyal_fear + 1)
                gains = tpl["growthRates"]
                best_idx = max(range(6), key=lambda i: (gains[i] if self._stats[i] < 999 else -1))
                if self._stats[best_idx] < 999:
                    self._stats[best_idx] = min(999, self._stats[best_idx] + 4 + gains[best_idx] * 2)

            if self._age % 4 == 0:
                self._form = min(100, self._form + 2)

    def read_snapshot(self) -> dict:
        tpl = MOCK_SCENARIOS[self.scenario]
        s = self.step_count
        life_stage = calc_life_stage(self._lifespan, tpl["initialLifespan"], tpl["lifeType"])
        life_stage_label = LIFE_STAGES.get(life_stage, "Unknown")
        monster = {
            "name": tpl["name"],
            "main": tpl["main"],
            "sub": tpl["sub"],
            "isRareSub": tpl["isRareSub"],
            "genusMainId": 11,
            "genusSubId": 23,
            "age": self._age,
            "stats": list(self._stats),
            "lifespan": self._lifespan,
            "initialLifespan": tpl["initialLifespan"],
            "fatigue": self._fatigue,
            "stress": self._stress,
            "fame": tpl["fame"],
            "natureMod": tpl["natureMod"],
            "natureBase": tpl["natureBase"],
            "loyalSpoil": self._loyal_spoil,
            "loyalFear": self._loyal_fear,
            "form": self._form,
            "growthRates": list(tpl["growthRates"]),
            "trainBoost": 0,
            "cupJellyCount": 2,
            "usedPeachGold": tpl["usedPeachGold"],
            "usedPeachSilver": tpl["usedPeachSilver"],
            "motivation": {k: 45 + (s % 20) for k in ("Domino", "Study", "Run", "Shoot", "Dodge", "Endure", "Pull", "Meditate", "Leap", "Swim")},
            "drug": 0,
            "drugDuration": 0,
            "itemUsed": tpl["itemUsed"],
            "itemLike": tpl["itemLike"],
            "itemLikeName": ITEM_NAMES.get(tpl["itemLike"], "Unknown"),
            "itemDislike": tpl["itemDislike"],
            "itemDislikeName": ITEM_NAMES.get(tpl["itemDislike"], "Unknown"),
            "rank": tpl["rank"],
            "rankLabel": tpl["rankLabel"],
            "lifeStage": life_stage,
            "lifeStageLabel": life_stage_label,
            "lifeType": tpl["lifeType"],
            "lifeTypeLabel": tpl["lifeTypeLabel"],
            "arenaSpeed": 4,
            "gutsRate": 10,
        }
        return {
            "status": "ok",
            "source": "mock",
            "scenario": self.scenario,
            "process": "MF2.exe (Simulado)",
            "pid": 9999,
            "region": "US",
            "connected": True,
            "timestamp": time.time(),
            "game": {
                "money": tpl["money"],
                "week": self._week,
                "inventory": list(tpl["inventory"]),
                "unlockedBreeds": ["Pixie", "Tiger", "Suezo", "Zuum", "Mocchi", "Plant", "Hare", "Dragon", "Joker"],
            },
            "monster": monster,
        }


# ==================== SERVIDOR HTTP + WEBSOCKET PURO (RFC 6455) ====================

WS_MAGIC_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def ws_encode_frame(payload: bytes, opcode: int = 0x1) -> bytes:
    header = bytearray()
    header.append(0x80 | (opcode & 0x0F))
    length = len(payload)
    if length < 126:
        header.append(length)
    elif length < 65536:
        header.append(126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", length))
    return bytes(header) + payload


def ws_read_frame(conn: socket.socket) -> tuple[int, bytes] | None:
    try:
        head = _recv_exact(conn, 2)
        if not head:
            return None
        b1, b2 = head[0], head[1]
        opcode = b1 & 0x0F
        masked = (b2 & 0x80) != 0
        length = b2 & 0x7F
        if length == 126:
            ext = _recv_exact(conn, 2)
            if not ext:
                return None
            length = struct.unpack("!H", ext)[0]
        elif length == 127:
            ext = _recv_exact(conn, 8)
            if not ext:
                return None
            length = struct.unpack("!Q", ext)[0]
        if length > 1_048_576:
            return None
        mask_key = _recv_exact(conn, 4) if masked else b""
        if masked and len(mask_key) != 4:
            return None
        data = _recv_exact(conn, length) if length > 0 else b""
        if len(data) != length:
            return None
        if masked and length > 0:
            data = bytes(data[i] ^ mask_key[i % 4] for i in range(length))
        return opcode, data
    except OSError:
        return None


def _recv_exact(conn: socket.socket, n: int) -> bytes:
    buf = bytearray()
    while len(buf) < n:
        chunk = conn.recv(n - len(buf))
        if not chunk:
            return b""
        buf.extend(chunk)
    return bytes(buf)


class BridgeHub:
    def __init__(self, reader) -> None:
        self.reader = reader
        self.clients: set[socket.socket] = set()
        self.lock = threading.Lock()
        self.latest_state: dict = {"status": "initializing", "connected": False}
        self._last_sig: str = ""
        self._stop_event = threading.Event()

    def _signature(self, snap: dict) -> str:
        clone = {k: v for k, v in snap.items() if k != "timestamp"}
        return json.dumps(clone, sort_keys=True, ensure_ascii=False)

    def refresh_once(self) -> dict:
        snap = self.reader.read_snapshot()
        sig = self._signature(snap)
        changed = sig != self._last_sig
        self.latest_state = snap
        if changed:
            self._last_sig = sig
            self.broadcast(snap)
        return snap

    def broadcast(self, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        frame = ws_encode_frame(raw, 0x1)
        dead: list[socket.socket] = []
        with self.lock:
            for cli in list(self.clients):
                try:
                    cli.sendall(frame)
                except OSError:
                    dead.append(cli)
            for d in dead:
                self.clients.discard(d)
                try:
                    d.close()
                except OSError:
                    pass

    def add_ws_client(self, conn: socket.socket) -> None:
        with self.lock:
            self.clients.add(conn)
        try:
            snap = self.latest_state
            raw = json.dumps(snap, ensure_ascii=False).encode("utf-8")
            conn.sendall(ws_encode_frame(raw, 0x1))
        except OSError:
            self.remove_ws_client(conn)

    def remove_ws_client(self, conn: socket.socket) -> None:
        with self.lock:
            self.clients.discard(conn)
        try:
            conn.close()
        except OSError:
            pass

    def start_polling(self, interval: float = 0.35) -> threading.Thread:
        def _loop() -> None:
            while not self._stop_event.is_set():
                try:
                    self.refresh_once()
                except Exception:
                    pass
                self._stop_event.wait(interval)

        t = threading.Thread(target=_loop, daemon=True)
        t.start()
        return t

    def stop(self) -> None:
        self._stop_event.set()
        with self.lock:
            for c in list(self.clients):
                try:
                    c.close()
                except OSError:
                    pass
            self.clients.clear()


class BridgeHTTPHandler(http.server.BaseHTTPRequestHandler):
    hub: BridgeHub  # injected by server factory
    web_root: Path = REPO_ROOT

    def log_message(self, format: str, *args) -> None:
        return

    def _send_json(self, data: dict, status: int = 200) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        req_path = urllib.parse.unquote(parsed.path)

        if req_path == "/ws" and self.headers.get("Upgrade", "").lower() == "websocket":
            self._handle_websocket()
            return

        if req_path == "/api/status":
            st = self.hub.latest_state
            self._send_json({
                "bridge": "mr2dx-bridge",
                "version": 1,
                "status": st.get("status"),
                "connected": st.get("connected", False),
                "source": st.get("source", "live"),
                "clients": len(self.hub.clients),
            })
            return

        if req_path == "/api/state":
            self._send_json(self.hub.refresh_once())
            return

        if req_path in ("/", ""):
            req_path = "/index.html"

        rel = req_path.lstrip("/")
        try:
            target = (self.web_root / rel).resolve()
            if not str(target).startswith(str(self.web_root.resolve())):
                self.send_error(403)
                return
            if not target.is_file():
                self.send_error(404)
                return
            mime, _ = mimetypes.guess_type(str(target))
            if target.suffix == ".js":
                mime = "application/javascript; charset=utf-8"
            elif target.suffix == ".css":
                mime = "text/css; charset=utf-8"
            elif target.suffix == ".svg":
                mime = "image/svg+xml"
            elif target.suffix == ".webmanifest":
                mime = "application/manifest+json; charset=utf-8"
            content = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", mime or "application/octet-stream")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)
        except OSError:
            self.send_error(500)

    def _handle_websocket(self) -> None:
        key = self.headers.get("Sec-WebSocket-Key")
        if not key:
            self.send_error(400, "Missing Sec-WebSocket-Key")
            return
        accept = base64.b64encode(hashlib.sha1((key + WS_MAGIC_GUID).encode("ascii")).digest()).decode("ascii")
        resp = (
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
        )
        self.connection.sendall(resp.encode("ascii"))
        self.connection.settimeout(None)
        self.hub.add_ws_client(self.connection)

        try:
            while True:
                frame = ws_read_frame(self.connection)
                if frame is None:
                    break
                opcode, payload = frame
                if opcode == 0x8:  # Close
                    try:
                        self.connection.sendall(ws_encode_frame(b"", 0x8))
                    except OSError:
                        pass
                    break
                if opcode == 0x9:  # Ping
                    self.connection.sendall(ws_encode_frame(payload, 0xA))
                elif opcode == 0x1:  # Text command
                    self._handle_ws_message(payload.decode("utf-8", errors="ignore"))
        finally:
            self.hub.remove_ws_client(self.connection)

    def _handle_ws_message(self, msg: str) -> None:
        try:
            cmd = json.loads(msg)
        except json.JSONDecodeError:
            return
        if not isinstance(cmd, dict):
            return
        action = cmd.get("cmd")
        if action == "refresh":
            snap = self.hub.refresh_once()
            self.hub.broadcast(snap)
        elif isinstance(self.hub.reader, MockStateProvider):
            if action == "mock_step":
                try:
                    weeks = int(cmd.get("weeks", 1) or 1)
                except (TypeError, ValueError):
                    weeks = 1
                self.hub.reader.advance(weeks)
                self.hub.refresh_once()
            elif action == "mock_scenario" and isinstance(cmd.get("scenario"), str):
                self.hub.reader.set_scenario(cmd["scenario"])
                self.hub.refresh_once()


class ThreadedHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def create_server(port: int, hub: BridgeHub, web_root: Path = REPO_ROOT) -> ThreadedHTTPServer:
    class BoundHandler(BridgeHTTPHandler):
        pass

    BoundHandler.hub = hub
    BoundHandler.web_root = web_root
    return ThreadedHTTPServer(("127.0.0.1", port), BoundHandler)


def run_self_test() -> None:
    encoded = encode_mr2_string("Collie-9", 24)
    assert decode_mr2_string(encoded) == "Collie-9", "Falha no decode MR2"
    assert decode_mr2_string(b"Tiger\x00\x00") == "Tiger", "Falha no fallback ASCII"

    blk = bytearray(MONSTER_BLOCK_SIZE)
    struct.pack_into("<H", blk, 0x00, 120)
    blk[0x04] = 11  # Tiger
    blk[0x08] = 23  # Suezo
    struct.pack_into("<6H", blk, 0x0C, 250, 210, 160, 520, 410, 390)  # LIF, POW, DEF, SKI, SPD, INT
    struct.pack_into("<2H", blk, 0x1C, 190, 320)
    blk[0x23] = 24
    struct.pack_into("<b", blk, 0x27, 14)
    blk[0x2C:0x32] = bytes([1, 3, 1, 4, 2, 0])  # POW, INT, LIF, SKI, SPD, DEF (0..4)
    blk[0xB2] = 1
    blk[0x108] = 5  # Dislike Tablets
    blk[0x16C : 0x16C + 24] = encode_mr2_string("Collie", 24)
    blk[0x18E] = 3
    blk[0x18F] = 4  # Prime
    blk[0x190] = 2  # LateBloom

    parsed = parse_monster_block(bytes(blk))
    assert parsed is not None
    assert parsed["name"] == "Collie"
    assert parsed["main"] == "Tiger" and parsed["sub"] == "Suezo"
    assert parsed["stats"] == [250, 210, 390, 520, 410, 160]
    assert parsed["growthRates"] == [2, 2, 4, 5, 3, 1]
    assert parsed["usedPeachGold"] is True
    assert parsed["itemDislike"] == 5
    assert parsed["lifeStageLabel"] == "Prime"
    print("PASS: mr2dx_bridge.py self-test OK.")


def main() -> int:
    parser = argparse.ArgumentParser(description="MR2 DX Copiloto - Ponte Local Read-Only")
    parser.add_argument("--port", type=int, default=8765, help="Porta HTTP/WebSocket local (padrao: 8765)")
    parser.add_argument("--mock", action="store_true", help="Executa em modo simulacao sem precisar do jogo aberto")
    parser.add_argument("--mock-scenario", default="prime", choices=list(MOCK_SCENARIOS.keys()))
    parser.add_argument("--no-browser", action="store_true", help="Nao abrir navegador automaticamente")
    parser.add_argument("--self-test", action="store_true", help="Executa auto-teste e encerra")
    args = parser.parse_args()

    if args.self_test:
        run_self_test()
        return 0

    reader = MockStateProvider(args.mock_scenario) if args.mock else WindowsProcessReader()
    hub = BridgeHub(reader)
    hub.refresh_once()
    hub.start_polling(0.35)

    try:
        server = create_server(args.port, hub, REPO_ROOT)
    except OSError as exc:
        print(f"ERRO: Nao foi possivel abrir a porta {args.port}: {exc}")
        print("Dica: tente rodar com --port 8766 ou feche outra instancia do copiloto.")
        return 1

    url = f"http://127.0.0.1:{args.port}/?tab=copilot&autoconnect=1"
    mode_label = f"SIMULACAO ({args.mock_scenario})" if args.mock else "AO VIVO (MF2.exe - Somente Leitura)"

    print("============================================================")
    print("  MR2 DX Copiloto - Ponte Local Iniciada")
    print(f"  Modo:      {mode_label}")
    print(f"  Web App:   {url}")
    print(f"  WebSocket: ws://127.0.0.1:{args.port}/ws")
    print("  Pressione Ctrl+C para encerrar.")
    print("============================================================")

    if not args.no_browser:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nEncerrando MR2 DX Copiloto...")
    finally:
        hub.stop()
        server.shutdown()
        server.server_close()
        if hasattr(reader, "close"):
            reader.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())

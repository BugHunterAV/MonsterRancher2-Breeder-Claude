# scripts/download_sprites.py
# Baixa e recorta os 38 Monster Cards e 38 Portraits/Sprites oficiais (raças puras) de MR2 via spritedatabase.net/game/2765
from __future__ import annotations

import datetime
import html as html_lib
import io
import json
import re
import urllib.parse
import urllib.request
from collections import deque
from pathlib import Path
from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent
SPRITES_DIR = ROOT_DIR / "assets" / "sprites"
CARDS_DIR = ROOT_DIR / "assets" / "cards"
GAME_URL = "https://spritedatabase.net/game/2765"
BASE_URL = "https://spritedatabase.net/"

HDRS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/png,*/*;q=0.8",
}

# Índice exato da carta da raça pura em cada folha do SpriteDatabase
PURE_CARD_INDEX: dict[str, int] = {
    "Ape": 4,
    "Arrow Head": 3,
    "Bajarl": 0,
    "Baku": 5,
    "Beaclon": 1,
    "Centaur": 2,
    "ColorPandora": 1,
    "Dragon": 1,
    "Ducken": 2,
    "Durahan": 4,
    "Gaboo": 2,
    "Gali": 5,
    "Ghost": 0,
    "Golem": 5,
    "Hare": 4,
    "Henger": 1,
    "Hopper": 3,
    "Jell": 7,
    "Jill": 5,
    "Joker": 5,
    "Kato": 3,
    "Metalner": 1,
    "Mew": 3,
    "Mocchi": 5,
    "Mock": 1,
    "Monol": 9,
    "Naga": 11,
    "Niton": 6,
    "Phoenix": 0,
    "Pixie": 0,
    "Plant": 8,
    "Suezo": 6,
    "Tiger": 3,
    "Undine": 1,
    "Worm": 10,
    "Wracky": 3,
    "Zilla": 2,
    "Zuum": 3,
}


def breed_to_slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HDRS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def find_ranges(flags: list[bool], min_len: int = 40) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    start: int | None = None
    for idx, val in enumerate(flags):
        if val and start is None:
            start = idx
        elif not val and start is not None:
            if idx - start >= min_len:
                out.append((start, idx - 1))
            start = None
    if start is not None and len(flags) - start >= min_len:
        out.append((start, len(flags) - 1))
    return out


def close_to_bg(px: tuple[int, int, int], bg: tuple[int, int, int], tol: int = 18) -> bool:
    return abs(px[0] - bg[0]) + abs(px[1] - bg[1]) + abs(px[2] - bg[2]) <= tol


def detect_all_cells(im: Image.Image) -> tuple[list[tuple[int, int, int, int]], tuple[int, int, int]]:
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    bg = px[0, 0]

    row_has = [any(not close_to_bg(px[x, y], bg, 14) for x in range(w)) for y in range(h)]
    y_bands = find_ranges(row_has, min_len=80)
    if not y_bands:
        raise ValueError(f"Nenhuma faixa de carta detectada na folha ({w}x{h})")

    cells: list[tuple[int, int, int, int]] = []
    for ya, yb in y_bands:
        col_has = [any(not close_to_bg(px[x, y], bg, 14) for y in range(ya, yb + 1)) for x in range(w)]
        x_bands = find_ranges(col_has, min_len=120)
        for xa, xb in x_bands:
            cells.append((xa, ya, xb + 1, yb + 1))

    if not cells:
        raise ValueError(f"Nenhuma célula de carta detectada ({w}x{h})")

    return cells, bg


def flood_remove_bg_rgba(cell: Image.Image, bg: tuple[int, int, int], tol: int = 18) -> Image.Image:
    rgba = cell.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = [[False] * w for _ in range(h)]
    queue: deque[tuple[int, int]] = deque()

    seeds = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    for sx, sy in seeds:
        r, g, b, _ = px[sx, sy]
        if close_to_bg((r, g, b), bg, tol):
            visited[sy][sx] = True
            queue.append((sx, sy))

    while queue:
        x, y = queue.popleft()
        r, g, b, _ = px[x, y]
        px[x, y] = (r, g, b, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                nr, ng, nb, _ = px[nx, ny]
                if close_to_bg((nr, ng, nb), bg, tol):
                    visited[ny][nx] = True
                    queue.append((nx, ny))

    return rgba


def validate_png(path: Path) -> None:
    data = path.read_bytes()
    if len(data) <= 500 or data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"PNG inválido em {path} ({len(data)} bytes)")


def main() -> None:
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    CARDS_DIR.mkdir(parents=True, exist_ok=True)

    game_html = fetch_bytes(GAME_URL).decode("latin1")
    pairs = re.findall(
        r"href='file/(\d+)'[^>]*>.*?<div class='textview'>([^<]+)</div>",
        game_html,
        flags=re.DOTALL,
    )

    breed_to_fid: dict[str, str] = {}
    for fid, raw_name in pairs:
        clean = html_lib.unescape(raw_name).replace("\u25aa", "").strip()
        clean = re.sub(r"^[^A-Za-z0-9]+", "", clean).strip()
        breed_to_fid[clean] = fid

    missing = [b for b in PURE_CARD_INDEX if b not in breed_to_fid]
    if missing:
        raise RuntimeError(f"Raças ausentes em {GAME_URL}: {missing}")

    manifest = {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "count": 0,
        "source": "spritedatabase.net/game/2765",
        "sprites": {},
    }

    for breed, card_idx in sorted(PURE_CARD_INDEX.items()):
        fid = breed_to_fid[breed]
        file_html = fetch_bytes(f"{BASE_URL}file/{fid}").decode("latin1")
        m = re.search(r"src='(files/ps1/2765/[^']+)'", file_html)
        if not m:
            raise RuntimeError(f"Imagem não encontrada na página file/{fid} ({breed})")

        rel_img = m.group(1)
        encoded_path = "/".join(urllib.parse.quote(seg) for seg in rel_img.split("/"))
        sheet_bytes = fetch_bytes(f"{BASE_URL}{encoded_path}")
        sheet_im = Image.open(io.BytesIO(sheet_bytes))

        cells, bg = detect_all_cells(sheet_im)
        if card_idx >= len(cells):
            raise RuntimeError(f"{breed}: índice {card_idx} fora de alcance ({len(cells)} cartas)")

        cell = sheet_im.crop(cells[card_idx])
        cw, ch = cell.size

        card_rgba = flood_remove_bg_rgba(cell, bg, tol=18)

        # Recorte limpo da janela de ilustração interna (sem borda de pedra da carta)
        left = round(cw * 0.089)
        top = round(ch * 0.158)
        right = round(cw * 0.911)
        bottom = round(ch * 0.608)
        portrait_rgba = card_rgba.crop((left, top, right, bottom))

        slug = breed_to_slug(breed)
        sprite_rel = f"assets/sprites/{slug}.png"
        card_rel = f"assets/cards/{slug}.png"
        sprite_path = ROOT_DIR / sprite_rel
        card_path = ROOT_DIR / card_rel

        portrait_rgba.save(sprite_path, format="PNG", optimize=True)
        card_rgba.save(card_path, format="PNG", optimize=True)

        validate_png(sprite_path)
        validate_png(card_path)

        manifest["sprites"][breed] = {
            "breed": breed,
            "slug": slug,
            "sprite": sprite_rel,
            "card": card_rel,
            "spriteWidth": portrait_rgba.width,
            "spriteHeight": portrait_rgba.height,
            "cardWidth": card_rgba.width,
            "cardHeight": card_rgba.height,
            "fileId": int(fid),
            "cardIndex": card_idx,
        }
        manifest["count"] += 1
        print(
            f"OK {breed:<14} [#{card_idx:2d}] -> {sprite_rel} ({portrait_rgba.width}x{portrait_rgba.height}) "
            f"| {card_rel} ({card_rgba.width}x{card_rgba.height})"
        )

    manifest_path = SPRITES_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nConcluído: {manifest['count']} sprites e {manifest['count']} cards puros salvos em assets/.")


if __name__ == "__main__":
    main()

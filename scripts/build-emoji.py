#!/usr/bin/env python3
"""
Build the pixel-art emoji sheet and its index for the pixel font.

    python scripts/build-emoji.py [cache dir]

Needs Pillow (tested with 12.3.0) and a network, once: the source pictures are
downloaded from a pinned tag and kept in the cache dir (default `$TMPDIR/noto-emoji-<tag>`).
The same pictures give the same bytes, so a second run changes nothing in git.

Source: Noto Emoji, tag v2.051 (https://github.com/googlefonts/noto-emoji).
  - `png/128/emoji_u*.png` for every emoji that is not a flag or a skin-tone variant,
  - `third_party/region-flags/png/<CC>.png` for flags (public domain or exempt, see the LICENSE there).
Licences: apps/web/public/play/emoji/LICENSE.txt carries every notice that these sources ask for.

Each picture becomes 11x11 px (three letter spaces of the 3x5 font: 3 * 4 - 1), a hard edge (alpha is on or
off) and a few flat colours of its own, and one shared palette of at most 255 colours. A skin tone falls back to the plain emoji: the sheet holds no
tone variants, and the font drops a tone modifier before it looks a sequence up.

Writes:
  apps/web/public/play/emoji/sheet.png     the pictures, COLS per row, 11 px cells, no gaps
  apps/web/public/play/js/emoji-index.js   `HB.emojiIndex = { cols, size, keys }` for the engine
  packages/spec/src/emoji-set.ts           the same keys for the schema (a test compares the two)

A key is the emoji's code points in lower-case hex joined by "-", without U+FE0F and, in a sequence, without skin
tones. The cell of a key is its position in `keys`.
"""
import concurrent.futures
import json
import os
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

from PIL import Image, ImageEnhance

TAG = "v2.051"
RAW = f"https://raw.githubusercontent.com/googlefonts/noto-emoji/{TAG}/"
TREE = f"https://api.github.com/repos/googlefonts/noto-emoji/git/trees/{TAG}:png/128"
FLAG_LIST = "https://unicode.org/Public/emoji/15.1/emoji-sequences.txt"  # RGI_Emoji_Flag_Sequence lines

SIZE = 11  # px per picture: three letter spaces, 3 * 4 - 1
COLS = 48
COLOURS = 255  # plus one transparent index
OWN_COLOURS = 8  # a picture keeps at most this many flat colours of its own before the shared palette
BOOST = {"saturation": 1.25, "contrast": 1.3, "brightness": 0.96}  # at 11 px a face needs strong eyes and a mouth
ALPHA_ON = 110  # source alpha above this is solid
MIN_BOX = 96  # a small shape (a dot, a spark) is not blown up to fill the cell

ROOT = Path(__file__).resolve().parent.parent
OUT_SHEET = ROOT / "apps/web/public/play/emoji/sheet.png"
OUT_JS = ROOT / "apps/web/public/play/js/emoji-index.js"
OUT_TS = ROOT / "packages/spec/src/emoji-set.ts"

TONES = range(0x1F3FB, 0x1F400)

# Flags that region-flags lists as tagged by a national law and not as public domain (see its LICENSE). Left out.
LEFT_OUT_FLAGS = {"AM", "AZ", "JE", "KG", "KZ", "MD", "MX", "MY", "RS", "YT"}
SUBDIVISION_FLAGS = {"GB-ENG": "gbeng", "GB-SCT": "gbsct", "GB-WLS": "gbwls"}


def key_of(cps):
    cps = [c for c in cps if c != 0xFE0F]
    if len(cps) > 1:
        cps = [c for c in cps if c not in TONES]
    return "-".join(f"{c:x}" for c in cps)


def get(url, dest):
    if dest.exists():
        data = dest.read_bytes()
    else:
        dest.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(4):
            try:
                data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "build-emoji"}), timeout=60).read()
                break
            except Exception:
                if attempt == 3:
                    raise
        dest.write_bytes(data)
    # git stores a symbolic link as a file that holds the name of its target (BV.png is NO.png)
    link = re.fullmatch(rb"([\w-]+\.png)\n?", data) if dest.suffix == ".png" else None
    if link:
        data = get(url.rsplit("/", 1)[0] + "/" + link.group(1).decode(), dest.parent / link.group(1).decode())
        dest.write_bytes(data)
    return data


def sources(cache):
    """key -> (path of the source picture, is a flag)."""
    out = {}
    names = [e["path"] for e in json.loads(get(TREE, cache / "tree-png-128.json"))["tree"]]
    for name in sorted(names):
        m = re.fullmatch(r"emoji_u([0-9a-f_]+)\.png", name)
        if not m:
            continue  # the odd `u1f645-...` duplicates
        cps = [int(p, 16) for p in m.group(1).split("_")]
        if any(0xE0000 <= c <= 0xE007F or 0xF0000 <= c for c in cps):
            continue  # private use and tag characters
        if len(cps) == 1 and (0x1F1E6 <= cps[0] <= 0x1F1FF or cps[0] == 0x20E3 or chr(cps[0]) in "0123456789#*"):
            continue  # a lone regional indicator, digit or keycap mark is not a picture
        if len(cps) > 1 and any(c in TONES for c in cps):
            continue  # a skin tone variant: the plain emoji stands in
        out.setdefault(key_of(cps), ("png/128/" + name, False))
    flags = get(FLAG_LIST, cache / "emoji-sequences-15.1.txt").decode("utf-8")
    for line in flags.splitlines():
        if "RGI_Emoji_Flag_Sequence" not in line or line.startswith("#"):
            continue
        cps = [int(p, 16) for p in line.split(";")[0].split()]
        cc = "".join(chr(c - 0x1F1E6 + 65) for c in cps)
        if cc not in LEFT_OUT_FLAGS:
            out[key_of(cps)] = (f"third_party/region-flags/png/{cc}.png", True)
    for code, tag in SUBDIVISION_FLAGS.items():
        cps = [0x1F3F4] + [0xE0000 + ord(c) for c in tag] + [0xE007F]
        out[key_of(cps)] = (f"third_party/region-flags/png/{code}.png", True)
    return out


def small(path, flag):
    im = Image.open(path).convert("RGBA")
    box = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    im = im.crop(box)
    side = max(im.width, im.height) if flag else max(im.width, im.height, MIN_BOX)
    sq = Image.new("RGBA", (side, side))
    sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    px = sq.convert("RGBa").resize((SIZE, SIZE), Image.BOX).convert("RGBA")
    alpha = px.getchannel("A").point(lambda v: 255 if v > ALPHA_ON else 0)
    rgb = px.convert("RGB")
    if not flag:  # a flag keeps its true colours; a picture gets stronger ones, so small features survive
        rgb = ImageEnhance.Color(rgb).enhance(BOOST["saturation"])
        rgb = ImageEnhance.Contrast(rgb).enhance(BOOST["contrast"])
        rgb = ImageEnhance.Brightness(rgb).enhance(BOOST["brightness"])
    rgb = rgb.quantize(OWN_COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    rgb.putalpha(alpha)
    return rgb


def build(cache):
    src = sources(cache)
    keys = sorted(src, key=lambda k: [int(p, 16) for p in k.split("-")])
    with concurrent.futures.ThreadPoolExecutor(16) as pool:
        list(pool.map(lambda k: get(RAW + src[k][0], cache / src[k][0]), keys))
    cells = [small(cache / src[k][0], src[k][1]) for k in keys]
    rows = -(-len(cells) // COLS)
    rgba = Image.new("RGBA", (COLS * SIZE, rows * SIZE))
    for i, c in enumerate(cells):
        rgba.paste(c, (i % COLS * SIZE, i // COLS * SIZE))
    raw = rgba.tobytes()  # R, G, B, A per pixel
    on = [raw[i + 3] > ALPHA_ON for i in range(0, len(raw), 4)]
    # one palette for the whole sheet, taken from the solid pixels only
    colours = b"".join(raw[i : i + 3] for i, solid in zip(range(0, len(raw), 4), on) if solid)
    strip = Image.frombytes("RGB", (len(colours) // 3, 1), colours)
    pal = strip.quantize(colors=COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    flat = pal.getpalette()[: COLOURS * 3]
    pal_img = Image.new("P", (1, 1))
    pal_img.putpalette(flat)
    mapped = rgba.convert("RGB").quantize(palette=pal_img, dither=Image.Dither.NONE).tobytes()
    out = Image.frombytes("P", rgba.size, bytes(m + 1 if solid else 0 for m, solid in zip(mapped, on)))
    out.putpalette([0, 0, 0] + flat)
    OUT_SHEET.parent.mkdir(parents=True, exist_ok=True)
    out.save(OUT_SHEET, optimize=True, transparency=0)
    index = " ".join(keys)
    OUT_JS.write_text(
        "/* Generated by scripts/build-emoji.py. Do not edit. Loaded only by a card whose own text holds an emoji.\n"
        "   keys: the emoji the sheet draws, in cell order (see the script for what a key is). */\n"
        f'(window.HB = window.HB || {{}}).emojiIndex = {{ size: {SIZE}, cols: {COLS}, keys: "{index}" }};\n',
        encoding="utf-8",
        newline="\n",
    )
    OUT_TS.write_text(
        "// Generated by scripts/build-emoji.py. Do not edit.\n"
        "// The emoji the engine's sheet draws (apps/web/public/play/emoji/sheet.png), as keys: code points in lower-case hex\n"
        "// joined by \"-\", without U+FE0F and, in a sequence, without skin tones. A test compares this with js/emoji-index.js.\n"
        f'export const EMOJI_KEYS = "{index}";\n',
        encoding="utf-8",
        newline="\n",
    )
    return keys, src


if __name__ == "__main__":
    cache = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(os.environ.get("TMPDIR", ".")) / f"noto-emoji-{TAG}"
    keys, src = build(cache)
    print(f"{len(keys)} emoji ({sum(1 for k in keys if src[k][1])} flags), sheet {OUT_SHEET.stat().st_size} bytes")

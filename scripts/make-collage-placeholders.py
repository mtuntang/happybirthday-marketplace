# Regenerates the collage placeholders: uv run --with pillow python scripts/make-collage-placeholders.py
# Placeholder collage art: tiny generated pixel patterns, no third-party content.
from PIL import Image
import sys, random
out = sys.argv[1] if len(sys.argv) > 1 else "apps/web/public/play/fixtures/assets/cards/e73dd888-75f6-4908-924e-168d9bd420ba"
PAL = [(255,196,221),(173,224,255),(255,234,160),(210,247,184),(205,189,240),(244,151,142)]
def pattern(seed, w, h, cell):
    r = random.Random(seed)
    im = Image.new("RGB", (w, h))
    for cy in range(0, h, cell):
        for cx in range(0, w, cell):
            c = PAL[r.randrange(len(PAL))]
            for y in range(cy, min(cy+cell, h)):
                for x in range(cx, min(cx+cell, w)):
                    im.putpixel((x, y), c)
    return im
pattern(1, 96, 128, 8).save(f"{out}/c4fbef63-865c-4fae-9809-4fdf5f20b65c.png", optimize=True)
pattern(2, 144, 96, 8).save(f"{out}/31961f55-4df2-4bac-92c9-21863b9c07ea.png", optimize=True)
frames = [pattern(s, 96, 128, 16) for s in (3, 4)]
frames[0].save(f"{out}/2fde62f7-db89-4eb7-a384-085a8fb3300e.gif", save_all=True, append_images=frames[1:], duration=600, loop=0)

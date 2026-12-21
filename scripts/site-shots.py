#!/usr/bin/env python3
"""Turn the screenshots from `SITE_SHOTS=1 npx playwright test site-shots` into website images."""
from pathlib import Path
from PIL import Image

SRC = Path("e2e/screenshots/site")
OUT = Path("site/assets")
PHONE = {
    "title": "shot-title",
    "normal-cash-belt": "shot-scan",
    "normal-cash-scale": "shot-code",
    "easy-qty": "shot-count",
    "normal-cash-change": "shot-change",
    "normal-card-cashback": "shot-cashback",
    "lobby": "shot-lobby",
}
for src, name in PHONE.items():
    img = Image.open(SRC / f"{src}.png").convert("RGB")
    img.thumbnail((520, 1200), Image.LANCZOS)
    img.save(OUT / f"{name}.webp", "WEBP", quality=84, method=6)
img = Image.open(SRC / "ipad-race.png").convert("RGB")
img.thumbnail((1400, 1000), Image.LANCZOS)
img.save(OUT / "shot-race.webp", "WEBP", quality=84, method=6)
print("website screenshots written to", OUT)

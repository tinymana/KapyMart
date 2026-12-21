#!/usr/bin/env python3
"""Turn the supplied Capy Mart art in art/source/ into web assets in public/assets/ and site/assets/.

Run from the repo root:  python3 scripts/prepare-art.py
Needs Pillow (pip install pillow). Re-run whenever the source art changes.

Crops avoid the painted logo and painted buttons in the start-screen concept so the game
can draw its real logo image and real HTML buttons on top.
"""
from pathlib import Path
from PIL import Image, ImageDraw

SRC = Path("art/source")
OUT = Path("public/assets")
SITE = Path("site/assets")
OUT.mkdir(parents=True, exist_ok=True)
SITE.mkdir(parents=True, exist_ok=True)


def save_jpg(img, path, width):
    img = img.convert("RGB")
    h = round(img.height * width / img.width)
    img.resize((width, h), Image.LANCZOS).save(path, "JPEG", quality=82, optimize=True, progressive=True)


def save_webp(img, path, width):
    h = round(img.height * width / img.width)
    img.resize((width, h), Image.LANCZOS).save(path, "WEBP", quality=86, method=6)


start = Image.open(SRC / "start-screen-concept.png").convert("RGB")
storefront = Image.open(SRC / "promo-storefront.png").convert("RGB")
checkout = Image.open(SRC / "promo-checkout.png").convert("RGB")
chase = Image.open(SRC / "promo-watermelon.png").convert("RGB")
logo = Image.open(SRC / "logo-transparent.png").convert("RGBA")

# Title background plate: the store scene left of the painted logo and buttons.
plate = start.crop((0, 0, 990, 941))
save_jpg(plate, OUT / "title-plate.jpg", 1100)
# Screen backdrops: the storefront (rooms and menus), the checkout lane (between customers),
# and the watermelon chase (results and the champion screen).
save_jpg(storefront, OUT / "store-plate.jpg", 1400)
save_jpg(checkout, OUT / "checkout-plate.jpg", 1400)
save_jpg(chase, OUT / "results-plate.jpg", 1400)
# Website art.
save_webp(checkout, SITE / "hero.webp", 1600)
save_webp(storefront, SITE / "storefront.webp", 1280)
save_webp(chase, SITE / "chase.webp", 1280)
save_webp(plate, SITE / "title-art.webp", 1100)

# Transparent logo, trimmed to its edges.
logo = logo.crop(logo.getbbox())
save_webp(logo, OUT / "logo.webp", 900)
save_webp(logo, SITE / "logo.webp", 900)
small = logo.copy()
small.thumbnail((450, 300), Image.LANCZOS)
small.save(OUT / "logo.png", optimize=True)

# Capy portraits from the concept art (shown in circles).
avatars = {
    "avatar-capy": (40, 200, 440, 600),     # the cashier: red cap, shades, hibiscus shirt
    "avatar-hibi": (745, 290, 1025, 570),   # the shopper: heart shades, flower hair
    "avatar-pip": (560, 225, 730, 395),     # the stocker: blue cap and goggles
}
more = {
    "avatar-coco": (checkout, (10, 215, 200, 405)),    # straw hat with a pink hibiscus
    "avatar-sunny": (checkout, (195, 230, 345, 380)),  # yellow sunglasses, lilac shirt
}
for name, (src, box) in more.items():
    img = src.crop(box).resize((240, 240), Image.LANCZOS)
    img.save(OUT / f"{name}.webp", "WEBP", quality=86)
    img.save(SITE / f"{name}.webp", "WEBP", quality=86)
for name, box in avatars.items():
    img = start.crop(box).resize((240, 240), Image.LANCZOS)
    img.save(OUT / f"{name}.webp", "WEBP", quality=86)
    img.save(SITE / f"{name}.webp", "WEBP", quality=86)

# Social preview: the checkout lane.
save_jpg(checkout, OUT / "og-image.jpg", 1200)
save_jpg(checkout, SITE / "og-image.jpg", 1200)

# Home-screen icons: the logo's capy on the store's mango-orange.
def icon(size, pad):
    bg = Image.new("RGBA", (size, size), (255, 178, 46, 255))
    d = ImageDraw.Draw(bg)
    d.ellipse((-size * 0.3, size * 0.55, size * 1.3, size * 1.6), fill=(120, 200, 60, 255))
    mark = logo.copy()
    mark.thumbnail((size - 2 * pad, size - 2 * pad), Image.LANCZOS)
    bg.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return bg

icon(512, 36).save(OUT / "icon-512.png", optimize=True)
icon(512, 90).save(OUT / "icon-maskable-512.png", optimize=True)
icon(192, 14).save(OUT / "icon-192.png", optimize=True)
icon(192, 14).save(SITE / "icon-192.png", optimize=True)
apple = icon(180, 14).convert("RGB")
apple.save(OUT / "apple-touch-icon.png", optimize=True)
apple.save(SITE / "apple-touch-icon.png", optimize=True)
print("art written to", OUT, "and", SITE)

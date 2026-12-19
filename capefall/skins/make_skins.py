"""
Generates classic Roblox clothing templates (585x559 shirt + pants) for every
Capefall character, from src/shared/CharacterLooks.json.

    python skins/make_skins.py          (needs: pip install pillow)

Upload the PNGs in skins/out/ to Roblox (Create -> Development Items -> Decals,
or Avatar Items -> Classic Shirts / Pants), then paste the image ids into the
SKINS table at the top of src/shared/Characters.luau.
"""
import json
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
LOOKS = os.path.join(HERE, "..", "src", "shared", "CharacterLooks.json")
OUT = os.path.join(HERE, "out")
W, H = 585, 559

# Classic template regions: (x, y, w, h)
TORSO = {"front": (231, 74, 128, 128), "back": (427, 74, 128, 128), "right": (165, 74, 64, 128),
         "left": (361, 74, 64, 128), "up": (231, 8, 128, 64), "down": (231, 204, 128, 64)}
RIGHT_LIMB = {"left": (19, 355, 64, 128), "back": (85, 355, 64, 128), "right": (151, 355, 64, 128),
              "front": (217, 355, 64, 128), "up": (217, 289, 64, 64), "down": (217, 485, 64, 64)}
LEFT_LIMB = {"front": (308, 355, 64, 128), "left": (374, 355, 64, 128), "back": (440, 355, 64, 128),
             "right": (506, 355, 64, 128), "up": (308, 289, 64, 64), "down": (308, 485, 64, 64)}


def rgb(hex_color):
    hex_color = hex_color.lstrip("#")
    return tuple(int(hex_color[i:i + 2], 16) for i in (0, 2, 4))


def shade(color, k):
    return tuple(max(0, min(255, int(c * k))) for c in color)


def fill(draw, region, color):
    x, y, w, h = region
    draw.rectangle([x, y, x + w - 1, y + h - 1], fill=color + (255,))


def band(draw, region, top, height, color):
    x, y, w, _ = region
    draw.rectangle([x, y + top, x + w - 1, y + top + height - 1], fill=color + (255,))


def shirt(look):
    """Top in the primary colour with the chest emblem; arms stay bare, gloves on the hands."""
    primary, secondary, glow = (rgb(look[k]) for k in ("Primary", "Secondary", "Glow"))
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for region in TORSO.values():
        fill(d, region, primary)
    for name in ("front", "back", "right", "left"):
        band(d, TORSO[name], 0, 8, shade(primary, 0.8))  # neckline
    x, y, w, h = TORSO["front"]
    cx, cy = x + w // 2, y + 56
    d.polygon([(cx, cy - 26), (cx + 22, cy), (cx, cy + 26), (cx - 22, cy)], fill=glow + (255,))
    for limb in (RIGHT_LIMB, LEFT_LIMB):
        for name in ("front", "back", "right", "left"):
            band(d, limb[name], 96, 32, secondary)  # glove
        fill(d, limb["down"], secondary)
    return img


def pants(look):
    """Shorts in the secondary colour and boots in the primary colour; shins stay bare."""
    primary, secondary, glow = (rgb(look[k]) for k in ("Primary", "Secondary", "Glow"))
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for name in ("front", "back", "right", "left"):
        band(d, TORSO[name], 100, 28, secondary)  # waistband
    fill(d, TORSO["down"], secondary)
    for limb in (RIGHT_LIMB, LEFT_LIMB):
        fill(d, limb["up"], secondary)
        for name in ("front", "back", "right", "left"):
            band(d, limb[name], 0, 56, secondary)  # shorts
            band(d, limb[name], 52, 4, glow)
            band(d, limb[name], 100, 28, primary)  # boot
        fill(d, limb["down"], shade(primary, 0.7))
    return img


def main():
    os.makedirs(OUT, exist_ok=True)
    with open(LOOKS, encoding="utf-8") as f:
        looks = json.load(f)
    for look in looks:
        shirt(look).save(os.path.join(OUT, look["Id"] + "_Shirt.png"))
        pants(look).save(os.path.join(OUT, look["Id"] + "_Pants.png"))
    print(f"Wrote {len(looks) * 2} templates to {OUT}")


if __name__ == "__main__":
    main()

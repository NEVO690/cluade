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
    primary, secondary, glow, skin = (rgb(look[k]) for k in ("Primary", "Secondary", "Glow", "Skin"))
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for region in TORSO.values():
        fill(d, region, primary)
    for name in ("front", "back", "right", "left"):
        band(d, TORSO[name], 0, 12, secondary)  # collar
        band(d, TORSO[name], 108, 14, secondary)  # belt
        band(d, TORSO[name], 122, 6, shade(primary, 0.8))
    x, y, w, h = TORSO["front"]
    # side panels + chest emblem (a diamond) + buckle
    d.rectangle([x, y + 12, x + 16, y + 107], fill=shade(primary, 0.82) + (255,))
    d.rectangle([x + w - 17, y + 12, x + w - 1, y + 107], fill=shade(primary, 0.82) + (255,))
    cx, cy = x + w // 2, y + 52
    d.polygon([(cx, cy - 26), (cx + 22, cy), (cx, cy + 26), (cx - 22, cy)], fill=glow + (255,))
    d.polygon([(cx, cy - 14), (cx + 12, cy), (cx, cy + 14), (cx - 12, cy)], fill=secondary + (255,))
    d.rectangle([cx - 10, y + 108, cx + 10, y + 121], fill=glow + (255,))
    # back: spine stripe
    bx, by, bw, _ = TORSO["back"]
    d.rectangle([bx + bw // 2 - 6, by + 12, bx + bw // 2 + 6, by + 107], fill=secondary + (255,))
    for limb in (RIGHT_LIMB, LEFT_LIMB):
        for name, region in limb.items():
            fill(d, region, primary)
        for name in ("front", "back", "right", "left"):
            band(d, limb[name], 0, 18, secondary)  # shoulder
            band(d, limb[name], 60, 8, glow)  # arm stripe
            band(d, limb[name], 92, 36, secondary)  # glove
            band(d, limb[name], 88, 4, glow)
        fill(d, limb["up"], secondary)
        fill(d, limb["down"], secondary)
    return img


def pants(look):
    primary, secondary, glow = (rgb(look[k]) for k in ("Primary", "Secondary", "Glow"))
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for name in ("front", "back", "right", "left"):
        band(d, TORSO[name], 108, 20, secondary)  # hips
    fill(d, TORSO["down"], secondary)
    for limb in (RIGHT_LIMB, LEFT_LIMB):
        for name, region in limb.items():
            fill(d, region, secondary)
        for name in ("front", "back", "right", "left"):
            band(d, limb[name], 56, 6, glow)  # knee stripe
            band(d, limb[name], 86, 42, primary)  # boot
            band(d, limb[name], 82, 4, glow)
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

#!/usr/bin/env python3
"""Generate the Israel Interview Tracker app icons (PNG) with Pillow.

Design: full-bleed navy gradient (iOS rounds the corners itself),
white flag stripes, a gold-ringed Star of David and a green ready-check badge.
Outputs icon-180.png (Apple touch), icon-192.png and icon-512.png (PWA manifest).
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

S = 2048  # supersample, then downscale for smooth edges
HERE = os.path.dirname(os.path.abspath(__file__))


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def star_points(cx, cy, r, flip=False):
    pts = []
    for i in range(3):
        ang = math.radians(-90 + i * 120 + (180 if flip else 0))
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    return pts


def draw_icon():
    img = Image.new("RGB", (S, S), (7, 26, 58))
    px = img.load()
    top, bottom = (20, 80, 180), (4, 18, 46)
    for y in range(S):
        row = lerp(top, bottom, y / S)
        for x in range(0, S, 8):
            for dx in range(8):
                px[x + dx, y] = row

    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([S * 0.52, -S * 0.34, S * 1.34, S * 0.48], fill=(53, 211, 255, 90))
    gd.ellipse([-S * 0.36, S * 0.62, S * 0.34, S * 1.32], fill=(255, 201, 77, 55))
    img = Image.alpha_composite(img.convert("RGBA"), glow.filter(ImageFilter.GaussianBlur(140)))
    d = ImageDraw.Draw(img)

    # Israel flag stripes (full bleed, top and bottom)
    for y0 in (S * 0.105, S * 0.845):
        d.rectangle([0, y0, S, y0 + S * 0.05], fill=(255, 255, 255, 255))

    cx, cy = S / 2, S * 0.5
    # Gold ring + dark medallion
    r_out = S * 0.335
    d.ellipse([cx - r_out, cy - r_out, cx + r_out, cy + r_out], fill=(255, 201, 77, 255))
    r_in = S * 0.30
    d.ellipse([cx - r_in, cy - r_in, cx + r_in, cy + r_in], fill=(6, 24, 56, 255))

    # Star of David (two overlapping triangles)
    r_star = S * 0.205
    width = int(S * 0.032)
    d.polygon(star_points(cx, cy, r_star), outline=(53, 211, 255, 255), width=width)
    d.polygon(star_points(cx, cy, r_star, flip=True), outline=(255, 255, 255, 255), width=width)

    # Green ready-check badge, bottom right of the medallion
    bx, by, br = cx + S * 0.245, cy + S * 0.245, S * 0.105
    d.ellipse([bx - br, by - br, bx + br, by + br], fill=(46, 229, 157, 255),
              outline=(255, 255, 255, 255), width=int(S * 0.016))
    d.line([(bx - br * 0.48, by + br * 0.02), (bx - br * 0.12, by + br * 0.42),
            (bx + br * 0.55, by - br * 0.42)],
           fill=(4, 46, 32, 255), width=int(S * 0.034), joint="curve")
    return img.convert("RGB")


def main():
    master = draw_icon()
    for size in (512, 192, 180):
        out = os.path.join(HERE, f"icon-{size}.png")
        master.resize((size, size), Image.LANCZOS).save(out, "PNG", optimize=True)
        print("wrote", out)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Draws the SPC Flowchart icon (a blue macOS-style tile with a small swimlane flow) and writes AppIcon.icns.
Usage: python3 make_icon.py <output.icns>   Needs Pillow and the macOS iconutil."""
import os, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFilter

S = 2048  # draw large, then scale down for smooth edges


def squircle_mask(size, radius_ratio=0.225):
    m = Image.new("L", (size, size), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * radius_ratio), fill=255)
    return m


def gradient(size, top, mid, bottom):
    g = Image.new("RGB", (size, size))
    px = g.load()
    for y in range(size):
        t = y / (size - 1)
        a, b, u = (top, mid, t / 0.55) if t < 0.55 else (mid, bottom, (t - 0.55) / 0.45)
        c = tuple(int(a[i] + (b[i] - a[i]) * u) for i in range(3))
        for x in range(size):
            px[x, y] = c
    return g


def build():
    tile = gradient(S, (90, 200, 250), (0, 122, 255), (88, 86, 214))
    # soft top light
    gloss = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(gloss).ellipse((-S * 0.25, -S * 0.95, S * 1.25, S * 0.42), fill=(255, 255, 255, 38))
    tile = Image.alpha_composite(tile.convert("RGBA"), gloss.filter(ImageFilter.GaussianBlur(S * 0.06)))
    glyph = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(glyph)
    white = (255, 255, 255, 255)
    soft = (255, 255, 255, 215)
    lw = int(S * 0.028)
    # three lane bands behind the flow
    for i in range(3):
        x0 = int(S * (0.17 + i * 0.22)); x1 = x0 + int(S * 0.2)
        d.rounded_rectangle((x0, int(S * 0.16), x1, int(S * 0.84)), radius=int(S * 0.03), fill=(255, 255, 255, 34))
    # nodes: oval, diamond, box, in a zig zag across the lanes
    def box(cx, cy, w, h, r, fill):
        d.rounded_rectangle((cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2), radius=r, fill=fill)
    a = (S * 0.27, S * 0.28)
    b = (S * 0.5, S * 0.5)
    c = (S * 0.73, S * 0.72)
    box(a[0], a[1], S * 0.16, S * 0.1, S * 0.05, white)
    d.polygon([(b[0], b[1] - S * 0.08), (b[0] + S * 0.09, b[1]), (b[0], b[1] + S * 0.08), (b[0] - S * 0.09, b[1])], fill=white)
    box(c[0], c[1], S * 0.16, S * 0.1, S * 0.022, white)
    # elbow arrows
    def line(points):
        d.line(points, fill=soft, width=lw, joint="curve")
    line([(a[0], a[1] + S * 0.05), (a[0], b[1]), (b[0] - S * 0.09 - S * 0.012, b[1])])
    line([(b[0], b[1] + S * 0.08), (b[0], c[1]), (c[0] - S * 0.08 - S * 0.012, c[1])])
    for tip, direction in (((b[0] - S * 0.09 - S * 0.012, b[1]), "r"), ((c[0] - S * 0.08 - S * 0.012, c[1]), "r")):
        x, y = tip
        d.polygon([(x + S * 0.03, y), (x - S * 0.005, y - S * 0.026), (x - S * 0.005, y + S * 0.026)], fill=soft)
    shadow = glyph.filter(ImageFilter.GaussianBlur(S * 0.012))
    shadow = Image.merge("RGBA", (Image.new("L", (S, S), 0),) * 3 + (shadow.split()[3].point(lambda v: int(v * 0.28)),))
    tile = Image.alpha_composite(tile, Image.new("RGBA", (S, S), (0, 0, 0, 0)))
    tile = Image.alpha_composite(tile, shadow.transform((S, S), Image.AFFINE, (1, 0, 0, 0, 1, -S * 0.008)))
    tile = Image.alpha_composite(tile, glyph)
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    out.paste(tile, (0, 0), squircle_mask(S))
    return out


def main(target):
    base = build()
    with tempfile.TemporaryDirectory() as tmp:
        iconset = os.path.join(tmp, "AppIcon.iconset")
        os.makedirs(iconset)
        for size in (16, 32, 128, 256, 512):
            base.resize((size, size), Image.LANCZOS).save(os.path.join(iconset, f"icon_{size}x{size}.png"))
            base.resize((size * 2, size * 2), Image.LANCZOS).save(os.path.join(iconset, f"icon_{size}x{size}@2x.png"))
        subprocess.run(["iconutil", "-c", "icns", iconset, "-o", target], check=True)
        base.resize((1024, 1024), Image.LANCZOS).save(os.path.splitext(target)[0] + ".png")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "AppIcon.icns")

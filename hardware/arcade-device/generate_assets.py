#!/usr/bin/env python3
"""Generate Arcade device textures, wordmark trace, and plate lockup masks."""

from __future__ import annotations

import math
import os
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
FONTS = ROOT / "fonts"
GEN = ROOT / "generated"
GEN.mkdir(parents=True, exist_ok=True)

# Plate lockup uses Stack Archivo, not the italic KAR PAGE wordmark.


def save_rgb(arr: np.ndarray, path: Path) -> None:
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").save(path)


def save_l(arr: np.ndarray, path: Path) -> None:
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "L").save(path)


def brushed_aluminum(w=2048, h=2048, seed=7) -> None:
    rng = np.random.default_rng(seed)
    base = np.full((h, w), 168.0, dtype=np.float32)
    # Long horizontal brush streaks
    for _ in range(1400):
        y = int(rng.integers(0, h))
        thick = int(rng.integers(1, 3))
        val = float(rng.normal(0, 10))
        x0 = int(rng.integers(0, w // 4))
        x1 = int(rng.integers(3 * w // 4, w))
        base[y : y + thick, x0:x1] += val
    noise = rng.normal(0, 3.2, (h, w)).astype(np.float32)
    # Fine grain
    grain = rng.normal(0, 1.6, (h, w)).astype(np.float32)
    img = np.clip(base + noise + grain, 90, 230)
    rgb = np.stack([img * 0.98, img * 0.99, img * 1.02], axis=-1)
    save_rgb(rgb, GEN / "brushed_aluminum.png")
    # Roughness variation
    rough = np.clip(90 + (img - 168) * 0.8 + rng.normal(0, 6, (h, w)), 40, 160)
    save_l(rough, GEN / "brushed_roughness.png")


def hazard_stripes(w=2048, h=256, seed=3, worn=True) -> None:
    rng = np.random.default_rng(seed)
    img = np.zeros((h, w, 3), dtype=np.float32)
    period = 56
    yy, xx = np.mgrid[0:h, 0:w]
    band = ((xx + yy) // period) % 2
    yellow = np.array([214, 168, 28], dtype=np.float32)
    black = np.array([18, 18, 16], dtype=np.float32)
    img[band == 0] = yellow
    img[band == 1] = black
    if worn:
        wear = rng.random((h, w))
        chips = wear > 0.965
        img[chips] = img[chips] * 0.35 + np.array([120, 118, 110]) * 0.65
        scratches = rng.random((h, w)) > 0.992
        img[scratches] = np.clip(img[scratches] + 40, 0, 255)
        dirt = rng.normal(0, 8, (h, w, 1))
        img = np.clip(img + dirt, 0, 255)
    save_rgb(img, GEN / "hazard.png")


def pcb_texture(w=1024, h=1024, seed=11) -> None:
    rng = random.Random(seed)
    im = Image.new("RGB", (w, h), (12, 13, 12))
    dr = ImageDraw.Draw(im)
    # Soldermask noise
    arr = np.array(im).astype(np.int16)
    n = np.random.default_rng(seed).integers(-4, 5, arr.shape, dtype=np.int16)
    arr = np.clip(arr + n, 0, 255).astype(np.uint8)
    im = Image.fromarray(arr, "RGB")
    dr = ImageDraw.Draw(im)

    copper = (148, 92, 42)
    copper_dim = (92, 58, 28)
    pad = (168, 150, 92)
    silk = (168, 168, 158)

    def trace(points, width=2, color=copper):
        dr.line(points, fill=color, width=width, joint="curve")

    # Fine copper traces
    for i in range(70):
        x = rng.randint(20, w - 20)
        y = rng.randint(20, h - 20)
        pts = [(x, y)]
        for _ in range(rng.randint(3, 8)):
            if rng.random() < 0.5:
                x = max(12, min(w - 12, x + rng.choice([-1, 1]) * rng.randint(18, 90)))
            else:
                y = max(12, min(h - 12, y + rng.choice([-1, 1]) * rng.randint(18, 90)))
            pts.append((x, y))
        trace(pts, width=rng.choice([1, 1, 2, 2, 3]), color=copper if rng.random() > 0.25 else copper_dim)

    # Pads and vias
    for _ in range(180):
        x, y = rng.randint(16, w - 16), rng.randint(16, h - 16)
        r = rng.choice([2, 2, 3, 3, 4])
        dr.ellipse((x - r, y - r, x + r, y + r), fill=pad)
        dr.ellipse((x - 1, y - 1, x + 1, y + 1), fill=(28, 28, 26))

    # Small passives
    for _ in range(46):
        x, y = rng.randint(30, w - 50), rng.randint(30, h - 40)
        if rng.random() < 0.5:
            dr.rectangle((x, y, x + 18, y + 8), fill=(22, 22, 22))
            dr.rectangle((x, y, x + 3, y + 8), fill=pad)
            dr.rectangle((x + 15, y, x + 18, y + 8), fill=pad)
        else:
            dr.rectangle((x, y, x + 10, y + 16), fill=(36, 28, 18))
            dr.rectangle((x, y, x + 10, y + 3), fill=pad)
            dr.rectangle((x, y + 13, x + 10, y + 16), fill=pad)

    # QFP footprints around the heat spreader
    cx, cy, chip = w // 2, h // 2, 168
    for i in range(28):
        t = 70 + i * 8
        # top / bottom pins
        dr.rectangle((cx - chip // 2 + 8 + i * 5, cy - chip // 2 - 16, cx - chip // 2 + 11 + i * 5, cy - chip // 2 - 4), fill=pad)
        dr.rectangle((cx - chip // 2 + 8 + i * 5, cy + chip // 2 + 4, cx - chip // 2 + 11 + i * 5, cy + chip // 2 + 16), fill=pad)
        dr.rectangle((cx - chip // 2 - 16, cy - chip // 2 + 8 + i * 5, cx - chip // 2 - 4, cy - chip // 2 + 11 + i * 5), fill=pad)
        dr.rectangle((cx + chip // 2 + 4, cy - chip // 2 + 8 + i * 5, cx + chip // 2 + 16, cy - chip // 2 + 11 + i * 5), fill=pad)

    # Tiny silk labels
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", 11)
    except OSError:
        font = ImageFont.load_default()
    dr.text((28, 24), "KP-ARC  REV C", fill=silk, font=font)
    dr.text((28, h - 40), "MATTE BLK  4L", fill=silk, font=font)

    im = im.filter(ImageFilter.SMOOTH)
    im.save(GEN / "pcb.png")

    # Heat spreader albedo
    hs = Image.new("RGB", (512, 512), (132, 134, 136))
    hd = ImageDraw.Draw(hs)
    rngn = np.random.default_rng(4)
    a = np.array(hs).astype(np.int16)
    a += rngn.integers(-6, 7, a.shape, dtype=np.int16)
    hs = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGB")
    hd = ImageDraw.Draw(hs)
    hd.rectangle((8, 8, 503, 503), outline=(110, 112, 114), width=3)
    hd.ellipse((236, 236, 276, 276), outline=(118, 120, 122), width=2)
    hs.save(GEN / "heatspreader.png")


def seven_seg_digit(dr, x, y, s, digit, on, off):
    # segments: a b c d e f g
    w, h, t = int(18 * s), int(32 * s), max(2, int(3.2 * s))
    segs = {
        "a": [(x + t, y), (x + w - t, y + t)],
        "b": [(x + w - t, y + t), (x + w, y + h // 2 - 1)],
        "c": [(x + w - t, y + h // 2 + 1), (x + w, y + h - t)],
        "d": [(x + t, y + h - t), (x + w - t, y + h)],
        "e": [(x, y + h // 2 + 1), (x + t, y + h - t)],
        "f": [(x, y + t), (x + t, y + h // 2 - 1)],
        "g": [(x + t, y + h // 2 - t // 2), (x + w - t, y + h // 2 + t // 2)],
    }
    table = {
        "0": "abcdef",
        "1": "bc",
        "2": "abged",
        "3": "abgcd",
        "4": "fgbc",
        "5": "afgcd",
        "6": "afgecd",
        "7": "abc",
        "8": "abcdefg",
        "9": "abcdfg",
        "C": "afed",
        "°": "",
    }
    lit = table.get(digit, "")
    for name, (p0, p1) in segs.items():
        dr.rectangle([p0, p1], fill=on if name in lit else off)


def vfd_texture(w=768, h=640) -> None:
    im = Image.new("RGB", (w, h), (8, 6, 4))
    dr = ImageDraw.Draw(im)
    on = (255, 154, 42)
    off = (42, 24, 10)
    dim = (120, 70, 22)
    # 42C
    seven_seg_digit(dr, 70, 90, 4.2, "4", on, off)
    seven_seg_digit(dr, 175, 90, 4.2, "2", on, off)
    # degree + C
    dr.ellipse((292, 108, 322, 138), outline=on, width=6)
    seven_seg_digit(dr, 340, 90, 4.2, "C", on, off)
    # battery
    bx, by = 80, 430
    dr.rectangle((bx, by, bx + 150, by + 70), outline=on, width=6)
    dr.rectangle((bx + 150, by + 20, bx + 166, by + 50), fill=on)
    dr.rectangle((bx + 12, by + 12, bx + 108, by + 58), fill=on)
    # signal bars
    for i, ht in enumerate((28, 46, 64, 82)):
        x = 430 + i * 55
        y = 500 - ht
        dr.rectangle((x, y, x + 36, 500), fill=on if i < 3 else dim)
    # scanlines
    arr = np.array(im).astype(np.float32)
    arr[::3] *= 0.82
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").save(GEN / "vfd.png")


def _px_rect(dr, x, y, w, h, color, s=4):
    dr.rectangle((x * s, y * s, (x + w) * s - 1, (y + h) * s - 1), fill=color)


def screen_placeholder(w=960, h=720) -> None:
    """Original pixel-art placeholder: amber ticker + carousel. Not a photo of a real game."""
    s = 4
    pw, ph = w // s, h // s
    im = Image.new("RGB", (w, h), (6, 8, 10))
    dr = ImageDraw.Draw(im)

    # Ticker strip
    ticker_h = 28
    dr.rectangle((0, 0, w, ticker_h * s), fill=(10, 8, 4))
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", 22)
        font_sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", 16)
    except OSError:
        font = font_sm = ImageFont.load_default()
    amber = (255, 168, 48)
    dim = (120, 78, 24)
    dr.text((16, 8), "NOW PLAYING  MAXIMUM SUSPENSION", fill=amber, font=font)
    dr.text((16, 58), "CPU 42C    FAN 2400RPM", fill=dim, font=font_sm)
    # Dot-matrix dots over ticker
    overlay = Image.new("RGB", (w, h), (0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for y in range(0, ticker_h * s, 3):
        od.line((0, y, w, y), fill=(0, 0, 0))
    im = Image.blend(im, overlay, 0.18)
    dr = ImageDraw.Draw(im)

    # Carousel wells
    top = ticker_h * s + 10
    # side thumbs
    thumb_w, thumb_h = 150, 430
    left_x, right_x = 18, w - 18 - thumb_w
    cy = top + 20
    for x in (left_x, right_x):
        dr.rectangle((x, cy, x + thumb_w, cy + thumb_h), fill=(12, 14, 16), outline=(40, 36, 28))
        # dim thumbs: abstract vehicle silhouettes
        _draw_thumb(dr, x + 16, cy + 40, thumb_w - 32, thumb_h - 80, dimmed=True)

    # center game
    cx0, cy0 = left_x + thumb_w + 16, cy
    cx1, cy1 = right_x - 16, cy + thumb_h
    dr.rectangle((cx0, cy0, cx1, cy1), fill=(18, 28, 42), outline=(70, 62, 40))
    _draw_center_scene(im, cx0 + 4, cy0 + 4, cx1 - cx0 - 8, cy1 - cy0 - 8)

    # pixel grid
    arr = np.array(im).astype(np.float32)
    arr[::s] *= 0.78
    arr[:, ::s] *= 0.78
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").save(GEN / "screen_placeholder.png")


def _draw_thumb(dr, x, y, w, h, dimmed=True):
    body = (70, 62, 48) if dimmed else (150, 120, 70)
    tire = (28, 28, 28)
    # simple truck
    dr.rectangle((x + 8, y + h // 2, x + w - 8, y + h // 2 + 28), fill=body)
    dr.polygon(
        [(x + 18, y + h // 2), (x + 40, y + h // 2 - 36), (x + w - 36, y + h // 2 - 36), (x + w - 16, y + h // 2)],
        fill=body,
    )
    dr.ellipse((x + 14, y + h // 2 + 16, x + 54, y + h // 2 + 56), fill=tire)
    dr.ellipse((x + w - 58, y + h // 2 + 16, x + w - 18, y + h // 2 + 56), fill=tire)


def _draw_center_scene(im, x, y, w, h):
    dr = ImageDraw.Draw(im)
    # sky bands
    for i in range(h):
        t = i / max(1, h - 1)
        col = (
            int(28 + 40 * (1 - t)),
            int(48 + 50 * (1 - t)),
            int(78 + 40 * (1 - t)),
        )
        dr.line((x, y + i, x + w, y + i), fill=col)
    # distant hills
    hill = (36, 52, 40)
    dr.polygon([(x, y + int(h * 0.62)), (x + int(w * 0.3), y + int(h * 0.48)), (x + int(w * 0.55), y + int(h * 0.64)), (x, y + int(h * 0.7))], fill=hill)
    # mud
    dr.rectangle((x, y + int(h * 0.72), x + w, y + h), fill=(62, 48, 32))
    for i in range(0, w, 10):
        dr.rectangle((x + i, y + int(h * 0.78), x + i + 6, y + int(h * 0.82)), fill=(78, 60, 38))
    # original monster truck, chunky pixels
    s = 6
    ox = x + w // 2 - 18 * s
    oy = y + int(h * 0.38)
    body = (168, 132, 64)
    dark = (92, 70, 36)
    glass = (90, 140, 160)
    tooth = (220, 214, 196)
    # chassis
    dr.rectangle((ox + 4 * s, oy + 8 * s, ox + 32 * s, oy + 16 * s), fill=body)
    dr.rectangle((ox + 10 * s, oy + 3 * s, ox + 24 * s, oy + 9 * s), fill=dark)
    dr.rectangle((ox + 12 * s, oy + 4 * s, ox + 22 * s, oy + 8 * s), fill=glass)
    # mouth / teeth (creature truck, original)
    dr.rectangle((ox + 2 * s, oy + 10 * s, ox + 8 * s, oy + 15 * s), fill=(40, 24, 18))
    for i in range(4):
        dr.polygon(
            [
                (ox + (2.4 + i * 1.3) * s, oy + 10 * s),
                (ox + (3.0 + i * 1.3) * s, oy + 13.2 * s),
                (ox + (3.6 + i * 1.3) * s, oy + 10 * s),
            ],
            fill=tooth,
        )
    # wheels
    for wx in (ox + 6 * s, ox + 24 * s):
        dr.ellipse((wx, oy + 13 * s, wx + 10 * s, oy + 23 * s), fill=(22, 22, 22))
        dr.ellipse((wx + 3 * s, oy + 16 * s, wx + 7 * s, oy + 20 * s), fill=(70, 70, 70))
    # splash
    splash = (180, 190, 196)
    for i, dx in enumerate((-8, -2, 30, 36)):
        dr.ellipse((ox + dx * s, oy + 20 * s, ox + (dx + 4) * s, oy + 24 * s), fill=splash)


def plate_lockup_preview() -> None:
    """2D proof of the Stack maker lockup: Archivo 800 + 350, Stack tracking."""
    canvas = Image.new("RGB", (1100, 220), (168, 170, 172))
    draw = ImageDraw.Draw(canvas)
    fk = ImageFont.truetype(str(FONTS / "Archivo-wght800.ttf"), 64)
    fl = ImageFont.truetype(str(FONTS / "Archivo-wght350.ttf"), 44)

    def draw_tracked(text, font, tracking_em, x, y, fill):
        for ch in text:
            draw.text((x, y), ch, font=font, fill=fill, anchor="ls")
            x += draw.textlength(ch, font=font) + tracking_em * font.size
        return x - tracking_em * font.size

    x = draw_tracked("KARPAGE", fk, 0.075, 48, 140, (18, 18, 20))
    draw_tracked("LABS", fl, 0.13, x + 22, 140, (18, 18, 20))
    canvas.save(GEN / "plate_lockup_preview.png")


def main() -> None:
    brushed_aluminum()
    hazard_stripes()
    pcb_texture()
    vfd_texture()
    screen_placeholder()
    plate_lockup_preview()
    print("generated assets in", GEN)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Build phone-sized Stack WebP plates for html[data-layout=mobile].

Desktop keeps the 4K masters. Phone layout loads these variants from a
sibling plate/phone/ folder so iOS Safari does not decode full-size RGBA.

  python3 tools/build-stack-phone-plates.py
"""
from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "site" / "stack"
ROOM_NAMES = {
    "day-room.webp",
    "night-room.webp",
    "day-wall-above.webp",
    "night-wall-above.webp",
}
# Drawn in plate-pixel space with naturalWidth; shrinking them mis-sizes the reels.
SKIP_CASSETTE = {
    "pack-day.webp",
    "pack-night.webp",
    "hub-day.webp",
    "hub-night.webp",
    "sheen-day.webp",
    "sheen-night.webp",
    "hublight-day.webp",
    "hublight-night.webp",
    "glass.webp",
}
ROOM_WIDTH = 768
UNIT_WIDTH = 1280
OVERLAY_MAX = 960
SPRITE_MAX = 420
SPRITE_BUDGET_MB = 0.22
SPRITE_TRIGGER_MB = 0.20
# Full photographed faces stay near 1280 px. Large overlays stay near 960.
# Small sprites shrink further so a six-unit phone stack stays inside the memory budget.
KEEP_SHARP = (
    "day.webp", "night.webp", "face-day.webp", "face-night.webp",
    "front-day.webp", "front-night.webp", "top-day.webp", "top-night.webp",
    "controls-front-day.webp", "controls-front-night.webp",
    "controls-top-day.webp", "controls-top-night.webp",
    "backdrop-day.webp", "backdrop-night.webp",
    "rack-day.webp", "rack-night.webp", "door-day.webp", "door-night.webp",
    "hw-drums-day.webp", "hw-drums-night.webp",
    "rim-day.webp", "rim-night.webp", "rim-grain.webp",
    "spindle-turn-day.webp", "spindle-turn-night.webp",
    "strobe-front.webp", "stylus-land.webp",
    "shelf-empty-day.webp", "shelf-empty-night.webp",
    "credenza-day.webp", "credenza-night.webp",
    "plaque-day.webp", "plaque-night.webp",
    "day-row0.webp", "day-row1.webp", "day-row2.webp", "day-row3.webp",
    "night-row0.webp", "night-row1.webp", "night-row2.webp", "night-row3.webp",
    "day-power.webp", "night-power.webp", "day-blank.webp", "night-blank.webp",
    "vinyl-day.webp", "vinyl-night.webp",
    "platter-ring-day.webp", "platter-ring-night.webp",
    "platter-ring-day-spin.webp", "platter-ring-night-spin.webp",
    "platter-sheen.webp", "deck-shadow.webp",
)
QUALITY_ROOM = 86
QUALITY_UNIT = 90


def decoded_mb(w: int, h: int) -> float:
    return w * h * 4 / (1024 * 1024)


def target_size(path: Path, w: int, h: int) -> tuple[int, int] | None:
    name = path.name
    if name in ROOM_NAMES:
        if w <= ROOM_WIDTH:
            return None
        tw = ROOM_WIDTH
        th = max(1, round(h * tw / w))
        return tw, th

    scale = 1.0
    if w > UNIT_WIDTH:
        scale = min(scale, UNIT_WIDTH / w)
    if max(w, h) > UNIT_WIDTH and w < 1800:
        scale = min(scale, UNIT_WIDTH / max(w, h))

    tw, th = max(1, round(w * scale)), max(1, round(h * scale))
    sharp = name in KEEP_SHARP or name.startswith("day-press-") or name.startswith("night-press-") or "/noidx/" in path.as_posix() or name.startswith("seam-")
    if sharp:
        if max(tw, th) > UNIT_WIDTH:
            cap = UNIT_WIDTH / max(tw, th)
            tw, th = max(1, round(tw * cap)), max(1, round(th * cap))
        elif w < 1800 and max(tw, th) > OVERLAY_MAX:
            cap = OVERLAY_MAX / max(tw, th)
            tw, th = max(1, round(tw * cap)), max(1, round(th * cap))
    elif w < 1800 and (decoded_mb(w, h) > SPRITE_TRIGGER_MB or max(w, h) > SPRITE_MAX):
        # Small photographed parts: meter rims, EQ caps, tonearm keys, switch strips.
        # Chassis-width masters already scaled to 1280 stay there.
        budget = math.sqrt(SPRITE_BUDGET_MB / max(decoded_mb(tw, th), 0.01))
        cap = min(1.0, SPRITE_MAX / max(tw, th), budget)
        tw, th = max(1, round(tw * cap)), max(1, round(th * cap))

    if tw >= w and th >= h:
        return None
    return tw, th


def phone_dest(src: Path) -> Path:
    parts = list(src.relative_to(ROOT).parts)
    try:
        i = parts.index("plate")
    except ValueError as e:
        raise SystemExit(f"not a plate path: {src}") from e
    if i + 1 < len(parts) and parts[i + 1] == "phone":
        raise SystemExit(f"refusing to recompress an existing phone asset: {src}")
    parts.insert(i + 1, "phone")
    return ROOT.joinpath(*parts)


def should_skip(src: Path) -> bool:
    rel = src.relative_to(ROOT).as_posix()
    if "/plate/phone/" in f"/{rel}":
        return True
    if "/icons/" in f"/{rel}":
        return True
    if src.parent.name == "plate" and "units/cassette/" in rel and src.name in SKIP_CASSETTE:
        return True
    return False


def save_webp(im: Image.Image, dest: Path, quality: int) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if im.mode not in ("RGB", "RGBA"):
        im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
    im.save(dest, "WEBP", quality=quality, method=4)


def main() -> None:
    generated: list[str] = []
    skipped = 0
    for src in sorted(ROOT.rglob("*")):
        if src.suffix.lower() not in {".webp", ".png", ".jpg", ".jpeg"}:
            continue
        if should_skip(src):
            skipped += 1
            continue
        if "plate" not in src.relative_to(ROOT).parts:
            continue
        with Image.open(src) as im:
            w, h = im.size
            size = target_size(src, w, h)
            if not size:
                continue
            out = im.resize(size, Image.Resampling.LANCZOS)
            dest = phone_dest(src)
            quality = QUALITY_ROOM if src.name in ROOM_NAMES else QUALITY_UNIT
            save_webp(out, dest, quality)
        orig = "/" + src.relative_to(ROOT.parent).as_posix()
        generated.append(orig)
        print(f"{w}x{h} -> {size[0]}x{size[1]}  {orig}")

    manifest = ROOT / "phone-plates.js"
    body = (
        "// Generated by tools/build-stack-phone-plates.py. Do not edit by hand.\n"
        "export const PHONE_PLATES = new Set("
        + json.dumps(generated, indent=2)
        + ");\n"
    )
    manifest.write_text(body)
    print(f"wrote {len(generated)} phone plates, skipped {skipped} existing phone/icon files")
    print(f"manifest {manifest.relative_to(ROOT.parents[1])}")


if __name__ == "__main__":
    main()

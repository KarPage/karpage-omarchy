# KarPage Arcade handheld — Blender source

Phase 1 milestone 1: blocked-out geometry and materials. Not integrated into `/arcade` yet.

## Plate lockup

The slim top plate uses the KarPage Stack maker lockup, not the italic KAR PAGE wordmark.

- Font file: `site/stack/fonts/Archivo-var.woff2` (same bytes as `site/deck/fonts/Archivo-var.woff2`)
- Working copies for Blender: `fonts/Archivo-var.ttf`, `fonts/Archivo-wght800.ttf`, `fonts/Archivo-wght350.ttf`
- KARPAGE: Archivo, CSS `font-weight: 860`, `font-stretch: 114%`, `letter-spacing: .075em`, `font-size: 32px`
- LABS: Archivo, CSS `font-weight: 350`, `font-stretch: 108%`, `letter-spacing: .13em`, `font-size: 22px`, gap `11px`, baseline-aligned
- Engraving recipe: `site/stack/style.css` `.t.maker` plus the `#milled` filter in `site/stack/index.html`

The shipped Archivo file only exposes a `wght` axis from 300 to 800 and has no width axis, so Stack itself clamps 860 to 800 and ignores stretch. This model does the same.

There are no Stack Blender scripts in this repo. The lockup is the live Stack faceplate overlay on the photographed units.

## Build

```bash
python3 hardware/arcade-device/generate_assets.py
blender -b -P hardware/arcade-device/build_arcade.py -- --save --preview
blender -b -P hardware/arcade-device/build_arcade.py -- --save --render
```

`FAN_ROTOR` is the empty parent for later fan spin. Coolant and jade ring materials are emission-ready. `screen_rect.json` stores the `SCREEN_EMIT` world rect for the later UI overlay.

## Layout

Handheld portrait, brushed aluminum, off-white corner bumpers, heat-tint Torx bolts, top-left fan pod, left jade coolant channel, recessed screen, three black keys, amber VFD, smoked PCB window, worn hazard band.

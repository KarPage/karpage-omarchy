# KarPage Arcade emulator sources

The live `/arcade` player distributes EmulatorJS 4.2.3 (GPL-3.0) and these libretro cores:

- FCEUmm, GPL-2.0-or-later (NES)
- Gambatte, GPL-2.0 (Game Boy / Game Boy Color)
- mGBA, MPL-2.0 (kept for Game Boy Color; EmulatorJS selects Gambatte for the `gb` system)

Corresponding source:

- EmulatorJS 4.2.3: https://github.com/EmulatorJS/EmulatorJS/tree/v4.2.3
- FCEUmm: https://github.com/libretro/libretro-fceumm
- Gambatte: https://github.com/libretro/gambatte-libretro
- mGBA: https://github.com/libretro/mgba
- KarPage adapter and player: `site/arcade/` in https://github.com/KarPage/karpage-omarchy

Notices are in `site/arcade/licenses/`. Only the cores listed above are shipped.

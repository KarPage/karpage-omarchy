# Agent notes

## Architecture & state

- Before any `/deck` or `/radio` change, read `site/deck/STATE.md`.
- After shipping a significant `/deck` or `/radio` change, update `site/deck/STATE.md` and keep it at 10 lines or fewer.

## Design & visual principles

- `apps.karpage.com` uses a flat dark Osaka Jade PCB schematic. Keep the home page in that language. Photorealistic 3D boards stay off the home page.
- App icons on `apps.karpage.com` and all web/desktop UIs are square with Omarchy's subtle ~2px corner radius. Large rounded or squircle corners are for iOS/Android PWA and App Store icons.
- Hardware skins (`UNIT-07` Olive, `UNIT-08` Titanium, `UNIT-09` Willys, future units): keep photorealistic 3D chassis renders intact. Flat CSS color boxes and plain HTML text patches must not fake hardware parts. Pressed or selected buttons recess physically with no color change and no glowing CSS halos, rings, or outlines. Embedded LEDs and lights indicate active state. Each unit keeps its own display identity: `UNIT-07` warm amber military field LCD; `UNIT-08` retro-blue neon/VFD hi-fi display; `UNIT-09` dark glass with warm amber type.
- Route invariants: desktop `/deck` stays on `RACK` with no skin switcher. Mobile `/deck` uses one compact skin dropdown fed by the registry (`RACK`, `UNIT-07`, `UNIT-08`, `UNIT-09`, later units). Standalone `/radio` drops `RACK` and defaults to `UNIT-07` on pure `#000000` OLED black.
- `/deck` scrolling stays unlocked. Switching views must not introduce scroll jumps.
- Screenshots: no geographical maps, countries, flags, news, or political content. Use clean demo or real footage where media appears. Small tweaks: targeted checks and 1–2 focused screenshots of the changed area. Full multi-viewport suite: big changes or releases.

## XPS-to-web parity

- When porting or updating desktop OmaKarDeck features, keep web `/deck` in sync and optimized for web and mobile.

## Proof before PR

- No proof, no done. Before opening a PR that touches `site/`, run `node tools/verify-deck.mjs` plus any relevant existing `tools/` checks. Paste the pass/fail summary and targeted screenshot links in the PR body.

#!/usr/bin/env python3
"""Static contracts for the Jade Rain entry and existing media compatibility."""
import gzip
import importlib.util
import json
import re
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_site", ROOT / "tools/build-site.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)

class SiteTests(unittest.TestCase):
    def test_webp_only_media_has_no_missing_png_fallback(self):
        shot = {"id": "sample-shot", "w": 1920, "h": 1157, "format": "webp"}
        self.assertIn('src="img/sample-shot.webp"', build.picture(shot))
        self.assertEqual(build.full_src(shot), "img/sample-shot.webp")

    def test_legacy_png_media_is_unchanged(self):
        shot = {"id": "old", "w": 960, "h": 540}
        self.assertIn('src="img/old.png"', build.picture(shot))
        self.assertEqual(build.full_src(shot), "img/old.png")

    def test_public_app_without_measured_facts_is_not_unreleased(self):
        text = build.tile_detail({"status": "public", "license": "MIT"})
        self.assertEqual(text, "MIT · public source")

    def test_jade_entry_is_public_not_marketplace(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        matches = [a for a in apps if a["slug"] == "jade-rain-matrix"]
        self.assertEqual(len(matches), 1)
        app = matches[0]
        self.assertEqual(app["status"], "public")
        self.assertEqual(app["repo"], "KarPage/jade-rain-matrix")
        self.assertNotIn("listing", app)
        page = build.page(app, apps)
        self.assertIn('href="https://github.com/bjarneo/omarchy-matrix-theme"', page)
        self.assertIn('href="https://x.com/iamdothash"', page)
        for shot in app["shots"]:
            self.assertTrue((ROOT / "site" / build.full_src(shot)).is_file())
        self.assertIn("jade-rain-matrix", (ROOT / "site/index.html").read_text())

    def test_jade_uses_approved_loop_and_one_still(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        app = next(a for a in apps if a["slug"] == "jade-rain-matrix")
        self.assertEqual([s["id"] for s in app["shots"]], ["jade-rain-real-1"])
        page = build.page(app, apps)
        self.assertEqual(page.count('data-rain-loop'), 1)
        for attr in ['autoplay', 'muted', 'loop', 'playsinline']:
            self.assertIn(attr, page)
        for fmt in ['webm', 'mp4']:
            self.assertIn(f'data-src="media/jade-rain-loop.{fmt}"', page)
            self.assertTrue((ROOT / f"site/media/jade-rain-loop.{fmt}").is_file())
        self.assertIn('class="rain-poster"', page)
        self.assertIn('img/jade-rain-loop-poster.webp', page)
        self.assertIn('Pause animation', page)
        self.assertNotIn('jade-rain-live-', page)
        home = (ROOT / 'site/index.html').read_text()
        self.assertIn('data-rain-loop', home)
        self.assertNotIn('jade-rain-live-', home)
        self.assertFalse(list((ROOT / 'site/img').glob('jade-rain-live-*')))
        self.assertFalse(list((ROOT / 'site/img').glob('*v2*')))

    def test_mcholev_is_a_website_not_a_plugin(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        app = next(a for a in apps if a["slug"] == "mcholev")
        self.assertEqual(app["status"], "web app")
        self.assertEqual(app["name"], "Commercial Helicopter Pilot")
        self.assertEqual(app["tag"], "WEB · ASTRO · VERCEL")
        self.assertEqual(app["open"][1], "https://mcholev.com")
        self.assertNotIn("listing", app)
        self.assertFalse(app.get("license") and app.get("repo"))
        page = build.page(app, apps)
        self.assertIn('href="https://mcholev.com"', page)
        self.assertIn("WEB · ASTRO · VERCEL", page)
        self.assertIn("<h1>Commercial Helicopter Pilot</h1>", page)
        self.assertIn("img/mcholev-cover.webp", page)
        self.assertNotIn("Mihail", page)
        self.assertNotIn("Cholev", page)
        self.assertNotIn("plugins.omarchy.org", page)
        for shot in app["shots"]:
            self.assertTrue((ROOT / "site" / build.full_src(shot)).is_file())
        home = (ROOT / "site/index.html").read_text()
        self.assertIn('href="/mcholev"', home)
        self.assertIn("WEB · ASTRO · VERCEL", home)
        self.assertIn("All apps: 8 apps", home)
        self.assertIn("<h2>Commercial Helicopter Pilot</h2>", home)
        self.assertIn('srcset="img/mcholev-cover.avif 1x"', home)
        self.assertIn('loading="eager"', home[home.index('href="/mcholev"'):])
        self.assertNotIn("Mihail", home)
        self.assertNotIn("Cholev", home)
        self.assertNotIn("Mi-17", page)
        self.assertNotIn("Mi-17", home)
        self.assertIn("Sunset Robinson R44 cover with the mil-spec HUD.", page)
        self.assertIn('id="desktop"', page)
        self.assertIn('id="mobile"', page)
        self.assertIn('class="gallery g4 nat"', page)
        self.assertNotIn('class="gallery g4 nat"', build.page(next(a for a in apps if a["slug"] == "omaraptor"), apps))
        self.assertIn('href="/sky"', page)
        for group in app["shotGroups"]:
            self.assertIn(group["title"], page)
            for shot in group["shots"]:
                self.assertTrue((ROOT / "site" / build.full_src(shot)).is_file())
                self.assertTrue((ROOT / "site/img" / (shot["id"] + ".webp")).is_file())
                self.assertTrue((ROOT / "site/img" / (shot["id"] + ".avif")).is_file())

    def test_sky_is_its_own_app_after_mcholev(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        self.assertEqual([a["slug"] for a in apps][-2:], ["mcholev", "sky"])
        app = next(a for a in apps if a["slug"] == "sky")
        self.assertEqual(app["status"], "web app")
        self.assertEqual(app["name"], "Sky")
        self.assertEqual(app["tag"], "WEB")
        self.assertEqual(app["mark"], "rotor")
        self.assertEqual(app["open"][1], "https://mcholev.com/sky")
        self.assertEqual(app["board"], "index")
        page = build.page(app, apps)
        self.assertIn('href="https://mcholev.com/sky"', page)
        self.assertIn("<h1>Sky</h1>", page)
        self.assertIn('class="gallery stack"', page)
        self.assertIn('class="gallery g4 nat"', page)
        self.assertIn("KNOB · KLAX", page)
        self.assertNotIn("fullscreen", page)
        self.assertNotIn("TRAFFIC OFFLINE", page)
        self.assertNotIn("Mihail", page)
        self.assertNotIn("Cholev", page)
        for group in app["shotGroups"]:
            for shot in group["shots"]:
                self.assertTrue((ROOT / "site/img" / (shot["id"] + ".webp")).is_file())
                self.assertTrue((ROOT / "site/img" / (shot["id"] + ".avif")).is_file())
        home = (ROOT / "site/index.html").read_text()
        self.assertLess(home.index('href="/mcholev"'), home.index('href="/sky"'))
        self.assertIn("<h2>Sky</h2>", home)
        for slug in ("omaraptor", "kar-page", "oma-year", "jade-rain-matrix", "launcher", "omakardash"):
            text = build.page(next(a for a in apps if a["slug"] == slug), apps)
            self.assertNotIn("/sky", text)
            self.assertNotIn("shotGroups", text)

    def test_legacy_reel_is_unchanged(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        app = next(a for a in apps if a["slug"] == "omaraptor")
        page = build.page(app, apps)
        self.assertIn('class="reel"', page)
        self.assertNotIn('data-rain-loop', page)

    def test_seven_segment_displays(self):
        """Stat chips and the hero clock render as seven-segment displays (self-hosted DSEG7, OFL)."""
        site = ROOT / "site"
        font = site / "fonts" / "DSEG7Classic-Digits.woff2"
        self.assertTrue(font.exists())
        self.assertEqual(font.read_bytes()[:4], b"wOF2")
        self.assertLess(font.stat().st_size, 2048)
        self.assertIn("SIL OPEN FONT LICENSE", (site / "fonts" / "DSEG-OFL.txt").read_text().upper())
        css = (site / "styles.css").read_text()
        html = (site / "index.html").read_text()
        js = (site / "site.js").read_text()
        self.assertIn('font-family: "DSEG7"', css)
        self.assertIn("fonts/DSEG7Classic-Digits.woff2", css)
        self.assertIn("fonts/DSEG7Classic-Digits.woff2", html)
        self.assertNotIn("fonts.googleapis", css + html)
        # Four stat chips, each with a lit digit and ghost (unlit) segments behind it.
        self.assertEqual(len(re.findall(r'<span class="pv" data-g="88"', html)), 4)
        self.assertIn(".pad .pv::before { content: attr(data-g)", css)
        # Clock: HH:MM in a display window with a static colon (the blinking .cc colon is gone from the hero clock).
        self.assertIn('sg.className = "cseg"', js)
        self.assertIn('"88:88"', js)
        hero = js[js.index("Hero clock"):js.index("Hero subtitle")]
        self.assertNotIn('"cc"', hero)
        self.assertIn(".home-w .cseg::before { content: attr(data-g)", css)
        # Nothing animates the new displays.
        for m in re.finditer(r"([^{}]*\.(?:pv|cseg)\b[^{}]*)\{([^}]*)\}", css):
            self.assertNotIn("animation", m.group(2))

    def test_home_motherboard_is_home_only(self):
        home = (ROOT / "site/index.html").read_text()
        self.assertIn('<script src="board.js" defer></script>', home)
        self.assertNotIn("board.src.js", home)
        src = (ROOT / "site/board.src.js").read_text()
        js = (ROOT / "site/board.js").read_text()
        css = (ROOT / "site/styles.css").read_text()
        self.assertLess(len(js.encode()), len(src.encode()))
        for body in (src, js):
            self.assertIn("aria-hidden", body)
            self.assertIn("pointer-events", body)
            self.assertNotIn("innerHTML", body)
            self.assertNotIn("eval(", body)
            self.assertNotIn("createElement(", body)
            self.assertNotIn("http://", body.replace("http://www.w3.org/2000/svg", ""))
            self.assertFalse(re.search(r"\beval\b", body))
        self.assertIn("pointer-events: none", css)
        self.assertIn("body.home::before", css)
        # Shipped board.js is minified from board.src.js (terser -c -m).
        # 26 KB: the CPU feeds and IC legs added ~1.2 KB of drawing code over the old 24 KB cap.
        self.assertLess(len(js.encode()), 26 * 1024)
        self.assertLess(len(gzip.compress(js.encode())), 11 * 1024)
        for page in (ROOT / "site").glob("*.html"):
            if page.name == "index.html":
                continue
            self.assertNotIn("board.js", page.read_text())
        # Subpages keep the faint tiled board; home replaces it.
        self.assertIn("url(img/pcb.svg)", css)
        self.assertIn("svg.mb", css)


if __name__ == "__main__":
    unittest.main()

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
        self.assertIn("All apps: 12 apps", home)
        self.assertIn('href="/arcade"', home)
        self.assertIn("<h2>KarPage Arcade</h2>", home)
        self.assertIn("<h2>Commercial Helicopter Pilot</h2>", home)
        self.assertIn('srcset="img/mcholev-cover.avif 1x"', home)
        self.assertIn('loading="eager"', home[home.index('href="/mcholev"'):])
        self.assertNotIn("Mihail", home)
        self.assertNotIn("Cholev", home)
        self.assertIn("Mil Mi-17", page)
        self.assertIn("Mil Mi-17", home)
        self.assertIn("Mil Mi-17-1V cover with the mil-spec HUD.", page)
        self.assertIn("olive Mil Mi-17-1V parked on an airfield", page)
        self.assertIn("olive Mil Mi-17-1V parked on an airfield", home)
        self.assertNotIn("camouflaged Mil Mi-17 on a dry field", page)
        self.assertNotIn("camouflaged Mil Mi-17 on a dry field", home)
        self.assertNotIn("Sunset Robinson R44", page)
        self.assertNotIn("Sunset Robinson R44", home)
        self.assertNotIn("COVER · SUNSET R44", page)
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

    def test_omakardeck_is_a_web_app_served_at_deck(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        slugs = [a["slug"] for a in apps]
        self.assertEqual(slugs.index("omakardeck") + 1, slugs.index("mcholev"))
        app = next(a for a in apps if a["slug"] == "omakardeck")
        self.assertEqual((app["status"], app["open"][1], app["board"]), ("web app", "/deck", "index"))
        page = build.page(app, apps)
        self.assertIn('href="/deck"', page)
        self.assertIn("<h1>OmaKarDeck</h1>", page)
        for text in (page, (ROOT / "site/deck/index.html").read_text()):
            self.assertNotIn("Kar Page +", text)
            self.assertNotIn("Kar Page Plus", text)
        for shot in app["shots"]:
            for ext in (".png", ".webp", ".avif", "-2x.webp", "-2x.avif"):
                self.assertTrue((ROOT / "site/img" / (shot["id"] + ext)).is_file())
        for f in ("index.html", "bridge.json", "js/main.js", "css/deck.css", "fonts/DSEG7SquareColon-Light.woff2", "LICENSE"):
            self.assertTrue((ROOT / "site/deck" / f).is_file(), f)
        self.assertTrue((ROOT / "site/api/rss.mjs").is_file())
        self.assertTrue((ROOT / "site/api/markets.mjs").is_file())
        self.assertTrue((ROOT / "site/api/github-push.mjs").is_file())
        home = (ROOT / "site/index.html").read_text()
        self.assertIn('href="/omakardeck"', home)
        self.assertLess(home.index('href="/omakardeck"'), home.index('href="/mcholev"'))
        self.assertLess(home.index('href="/launcher"'), home.index('href="/omakardeck"'))
        self.assertIn("<h2>OmaKarDeck</h2>", home)

    def test_deck_headers_are_separate_from_the_site_headers(self):
        cfg = json.loads((ROOT / "site/vercel.json").read_text())
        rules = {r["source"]: {h["key"]: h["value"] for h in r["headers"]} for r in cfg["headers"]}
        site = rules["/((?!deck(?:/|$)|radio(?:/|$)|stack(?:/|$)|arcade(?:/|$)|references(?:/|$)|api/references(?:/|$)|api/catalog-login(?:/|$)|api/catalog-links(?:/|$)).*)"]
        for src in ("/stack", "/stack/(.*)"):
            stack = rules[src]
            self.assertIn("https://www.youtube-nocookie.com", stack["Content-Security-Policy"])
            self.assertIn("https://player.twitch.tv", stack["Content-Security-Policy"])
            self.assertIn("frame-ancestors 'none'", stack["Content-Security-Policy"])
            self.assertEqual(stack["Referrer-Policy"], "strict-origin-when-cross-origin")
        self.assertEqual(site["Referrer-Policy"], "no-referrer")
        self.assertNotIn("kraken", site["Content-Security-Policy"])
        for src in ("/deck", "/deck/(.*)"):
            deck = rules[src]
            self.assertIn("wss://ws.kraken.com", deck["Content-Security-Policy"])
            self.assertIn("frame-ancestors 'none'", deck["Content-Security-Policy"])
            self.assertIn("object-src 'none'", deck["Content-Security-Policy"])
            self.assertEqual(deck["Referrer-Policy"], "strict-origin-when-cross-origin")
            self.assertEqual(deck["X-Frame-Options"], "DENY")
        self.assertEqual(cfg["rewrites"][:2], [
            {"source": "/api/bridge", "destination": "/deck/bridge.json"},
            {"source": "/api/omayear", "destination": "/deck/bridge.json"},
        ])
        self.assertIn({"source": "/references", "destination": "/api/references"}, cfg["rewrites"])
        self.assertIn({"source": "/references/(.*)", "destination": "/api/references?path=$1"}, cfg["rewrites"])
        self.assertIn({"source": "/lib/(.*)", "destination": "/api/references?path=blocked"}, cfg["rewrites"])

    def test_sky_is_its_own_app_after_mcholev(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        self.assertEqual([a["slug"] for a in apps][-4:], ["mcholev", "sky", "kp-radio", "karpage-stack"])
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
        self.assertLess(home.index('href="/sky"'), home.index('href="/kp-radio"'))
        self.assertLess(home.index('href="/kp-radio"'), home.index('href="/karpage-stack"'))
        self.assertLess(home.index('href="/karpage-stack"'), home.index('href="/arcade"'))
        self.assertIn("<h2>Sky</h2>", home)
        for slug in ("omaraptor", "kar-page", "oma-year", "jade-rain-matrix", "launcher", "omakardash"):
            text = build.page(next(a for a in apps if a["slug"] == slug), apps)
            self.assertNotIn("/sky", text)
            self.assertNotIn("/kp-radio", text)
            self.assertNotIn("/karpage-stack", text)
            self.assertNotIn("shotGroups", text)

    def test_kp_radio_is_a_phone_pwa_after_sky(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        self.assertEqual([a["slug"] for a in apps][-1], "karpage-stack")
        self.assertEqual([a["slug"] for a in apps][-2], "kp-radio")
        app = next(a for a in apps if a["slug"] == "kp-radio")
        self.assertEqual(app["status"], "web app")
        self.assertEqual(app["name"], "KarPage World Radio")
        self.assertEqual(app["mark"], "radio")
        self.assertEqual(app["open"][1], "/radio/")
        self.assertEqual(app["board"], "index")
        self.assertEqual(app["frame"], "phone")
        page = build.page(app, apps)
        self.assertIn('href="/radio/"', page)
        self.assertIn("<h1>KarPage World Radio</h1>", page)
        self.assertIn('act-k">OPEN THE APP', page)
        self.assertIn('class="act launch kpr-launch"', page)
        self.assertIn('id="launch-dock"', page)
        self.assertIn('href="/radio/" target="_blank" rel="noopener noreferrer"', page)
        self.assertIn("UNIT-07", page)
        self.assertIn("UNIT-08", page)
        self.assertIn("Add to Home Screen", page)
        self.assertIn('class="gallery g4 nat"', page)
        self.assertIn("radio/icons/icon-square.svg", page)
        self.assertNotIn("radio/icons/icon-192.png", page)
        self.assertIn('id="skins"', page)
        self.assertIn('id="install"', page)
        for group in app["shotGroups"]:
            for shot in group["shots"]:
                self.assertTrue((ROOT / "site" / build.full_src(shot)).is_file())
                self.assertTrue((ROOT / "site/img" / (shot["id"] + ".webp")).is_file())
                self.assertTrue((ROOT / "site/img" / (shot["id"] + ".avif")).is_file())
                self.assertTrue((ROOT / "site/img" / (shot["id"] + ".png")).is_file())
        home = (ROOT / "site/index.html").read_text()
        self.assertIn('href="/kp-radio"', home)
        self.assertIn("<h2>KarPage World Radio</h2>", home)
        self.assertNotIn('id="kp-radio"', home)
        self.assertNotIn("kpr-flag", home)
        self.assertNotIn("LAUNCH KP RADIO", home)
        self.assertIn("UNIT-07", home)
        self.assertIn("UNIT-08", home)
        self.assertIn("radio/icons/icon-square.svg", home)
        self.assertNotIn("radio/icons/icon-192.png", home)
        square = (ROOT / "site/radio/icons/icon-square.svg").read_text()
        self.assertIn('rx="4"', square)
        self.assertIn('id="tick-frame"', square)
        self.assertIn('id="antenna"', square)
        self.assertNotIn('x1="121.000"', square)
        squircle = (ROOT / "site/radio/icons/icon.svg").read_text()
        self.assertIn('x1="121.000"', squircle)
        manifest = (ROOT / "site/radio/manifest.webmanifest").read_text()
        self.assertIn("/radio/icons/icon-192.png", manifest)
        self.assertIn("/radio/icons/icon-512.png", manifest)
        radio = (ROOT / "site/radio/index.html").read_text()
        self.assertIn("/radio/icons/icon.svg", radio)
        self.assertIn("/radio/icons/apple-touch-icon-180.png", radio)
        self.assertNotIn("icon-square.svg", radio)
        self.assertNotIn("icon-square.svg", manifest)
        self.assertIn("kpr-u07-live", home)
        self.assertNotIn("kpr-u08-stations", home)
        self.assertIn("kpr-u08-stations", page)
        self.assertTrue((ROOT / "site/kp-radio.html").is_file())
        self.assertIn("/kp-radio", (ROOT / "site/sitemap.xml").read_text())
        self.assertIn("/arcade", (ROOT / "site/sitemap.xml").read_text())
        self.assertTrue((ROOT / "site/arcade/index.html").is_file())
        self.assertTrue((ROOT / "site/arcade/games.json").is_file())
        arcade = json.loads((ROOT / "site/arcade/games.json").read_text())
        self.assertEqual(len(arcade["games"]), 20)
        self.assertEqual(arcade["games"][0]["id"], "maximum-suspension")
        html = (ROOT / "site/arcade/index.html").read_text()
        self.assertIn('rel="noopener noreferrer"', html)
        self.assertIn("/arcade/manifest.webmanifest", html)
        self.assertNotIn("<iframe", html)
        css = (ROOT / "site/styles.css").read_text()
        self.assertNotIn(".kpr-flag", css)
        self.assertNotIn(".kpr-flow", css)
        self.assertIn("body.kpr-page", css)

    def test_legacy_reel_is_unchanged(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        app = next(a for a in apps if a["slug"] == "omaraptor")
        page = build.page(app, apps)
        self.assertIn('class="reel"', page)
        self.assertNotIn('data-rain-loop', page)

    def test_stack_unit_photos_sit_in_the_feature_boxes(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        app = next(a for a in apps if a["slug"] == "karpage-stack")
        page = build.page(app, apps)
        html = (ROOT / "site/karpage-stack.html").read_text()
        units = {
            "VT-M5": "stack-vt-m5-day",
            "ST-M5": "stack-st-m5-day",
            "GE-M5": "stack-ge-m5-day",
            "TA-M5": "stack-ta-m5-day",
            "TC-M5": "stack-tc-m5-day",
            "SL-M5": "stack-sl-m5-day",
        }
        for feat in app["features"]:
            if feat[0] in units:
                self.assertEqual(feat[2], units[feat[0]])
        for text in (page, html):
            features = text.split('id="features"', 1)[1].split("</section>", 1)[0]
            gallery = text.split('id="units"', 1)[1].split("</section>", 1)[0]
            for name, shot_id in units.items():
                card = features.split("<b>%s</b>" % name, 1)[0].rsplit('class="feat feat-unit"', 1)[1]
                self.assertIn("img/%s.webp" % shot_id, card)
                self.assertIn('loading="lazy"', card)
                self.assertIn('width="1530"', card)
                self.assertIn('figure class="frame feat-shot"', card)
                self.assertNotIn(shot_id, gallery)
                self.assertTrue((ROOT / "site/img" / (shot_id + ".webp")).is_file())
            self.assertIn("stack-turntable-top-day.webp", gallery)
            self.assertIn("stack-full-day.webp", text)
            self.assertIn("stack-full-night.webp", text)
            self.assertIn("media/stack-teaser.mp4", text)
            self.assertIn('class="act launch"', text)
            self.assertIn("OPEN THE APP", text)
            self.assertIn('id="launch-dock"', text)
            self.assertIn('href="/stack"', text)
            self.assertIn('property="og:image" content="https://apps.karpage.com/img/stack-og-vt-m5-1200x630.jpg"', text)
            self.assertIn('name="twitter:image" content="https://apps.karpage.com/img/stack-og-vt-m5-1200x630.jpg"', text)
        css = (ROOT / "site/styles.css").read_text()
        self.assertIn(".feat-unit { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);", css)
        self.assertIn(".feat-unit .feat-shot img { width: 100%; height: auto; object-fit: contain; }", css)
        self.assertIn('figure.frame > a[href]', (ROOT / "site/site.js").read_text())
        self.assertIn(".feat-unit { grid-template-columns: minmax(0, 1fr); }", css)
        self.assertIn("body.stack-page #features .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }", css)

    def test_stack_page_leads_with_the_full_stack_hero_and_builds_before_credits(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        app = next(a for a in apps if a["slug"] == "karpage-stack")
        page = build.page(app, apps)
        html = (ROOT / "site/karpage-stack.html").read_text()
        for text in (page, html):
            hero = text.split('<section class="hero">', 1)[1].split("</section>", 1)[0]
            self.assertIn("img/stack-hero-full-on.webp", hero)
            self.assertIn("img/stack-hero-full-on-2x.webp", hero)
            self.assertIn("img/stack-hero-full-on.avif", hero)
            self.assertNotIn("img/stack-cover-vt-m5-scope.webp", hero)
            self.assertNotIn("img/stack-hero-vt-m5-on.webp", hero)
            self.assertIn("FULL STACK · POWERED ON", hero)
            self.assertIn('width="1600"', hero)
            self.assertIn('height="2296"', hero)
            self.assertIn("media/stack-teaser.mp4", hero)
            self.assertNotIn('id="stack-build"', hero)
            self.assertLess(hero.index("stack-hero-full-on.webp"), hero.index("media/stack-teaser.mp4"))
            self.assertLess(text.index("media/stack-teaser.mp4"), text.index('id="features"'))
            self.assertLess(text.index('id="labs"'), text.index('id="build"'))
            self.assertLess(text.index('id="build"'), text.index('id="stack"'))
            self.assertLess(text.index('id="stack"'), text.index('id="units"'))
            self.assertLess(text.index('id="units"'), text.index('id="credits"'))
            self.assertLess(text.index('id="credits"'), text.index('class="more"'))
            self.assertIn('<section id="build"><h2><span>03</span> BUILD THE STACK</h2>', text)
            self.assertIn('<section id="stack"><h2><span>04</span> THE STACK</h2>', text)
            self.assertIn('<section id="units"><h2><span>05</span> UNITS</h2>', text)
            self.assertIn('<section id="credits"><h2><span>06</span> CREDITS</h2>', text)
            self.assertIn('<a href="#build">BUILD</a><a href="#stack">THE STACK</a><a href="#units">UNITS</a><a href="#credits">CREDITS</a>', text)
            stack = text.split('<section id="stack">', 1)[1].split("</section>", 1)[0]
            self.assertIn('class="gallery"', stack)
            self.assertNotIn('class="gallery stack"', stack)
            self.assertLess(stack.index("stack-full-day.webp"), stack.index("stack-full-night.webp"))
            units = text.split('id="units"', 1)[1].split("</section>", 1)[0]
            self.assertIn('class="gallery stack"', units)
            self.assertNotIn("stack-build-kicker", text)
            self.assertEqual(text.count("BUILD THE STACK"), 1)
            self.assertIn('href="#build"', text)
            self.assertIn('og:image" content="https://apps.karpage.com/img/stack-og-vt-m5-1200x630.jpg"', text)
        css = (ROOT / "site/styles.css").read_text()
        self.assertIn("body.stack-page .stack-hero img { width: 100%; height: auto; aspect-ratio: 1600 / 2296; object-fit: contain;", css)
        self.assertNotIn("stack-build-kicker", css)

    def test_stack_teaser_autoplays_muted_without_native_controls(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        app = next(a for a in apps if a["slug"] == "karpage-stack")
        page = build.page(app, apps)
        html = (ROOT / "site/karpage-stack.html").read_text()
        for text in (page, html):
            self.assertIn('autoplay muted loop playsinline', text)
            self.assertNotIn('loop controls', text)
            self.assertNotIn(' controls playsinline', text)
            self.assertIn('class="reel-mute"', text)
            self.assertIn('aria-label="Unmute teaser"', text)
            self.assertIn('media/stack-teaser.mp4', text)
            self.assertIn("unmute to hear the score", text)
            self.assertNotIn("press play to hear the score", text)
            self.assertIn("media-src 'self'", text)
        js = (ROOT / "site/stack-builder.js").read_text()
        self.assertIn("prefers-reduced-motion: reduce", js)
        self.assertIn("teaser.autoplay = false", js)
        self.assertIn("teaser.muted = nextMuted", js)
        css = (ROOT / "site/styles.css").read_text()
        self.assertIn(".reel::-webkit-media-controls", css)
        self.assertIn(".reel-mute", css)

    def test_stack_showcase_installs_the_stack_pwa(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        app = next(a for a in apps if a["slug"] == "karpage-stack")
        page = build.page(app, apps)
        html = (ROOT / "site/karpage-stack.html").read_text()
        stack = (ROOT / "site/stack/index.html").read_text()
        manifest = json.loads((ROOT / "site/stack/manifest.webmanifest").read_text())
        self.assertEqual(manifest["start_url"], "/stack")
        self.assertEqual(manifest["id"], "/stack")
        self.assertEqual(manifest["scope"], "/stack")
        self.assertEqual(manifest["display"], "standalone")
        for text in (page, html):
            self.assertIn('href="/stack/manifest.webmanifest"', text)
            self.assertIn('rel="apple-touch-icon" sizes="180x180" href="/stack/icons/apple-touch-icon-180.png?v=1103"', text)
            self.assertIn('name="apple-mobile-web-app-title" content="KP Stack"', text)
            self.assertIn('name="apple-mobile-web-app-capable" content="yes"', text)
            self.assertNotIn('href="site.webmanifest"', text)
            self.assertNotIn('href="apple-touch-icon.png"', text)
            self.assertIn('property="og:image" content="https://apps.karpage.com/img/stack-og-vt-m5-1200x630.jpg"', text)
            self.assertIn('name="twitter:image" content="https://apps.karpage.com/img/stack-og-vt-m5-1200x630.jpg"', text)
            self.assertIn('rel="canonical" href="https://apps.karpage.com/karpage-stack"', text)
        self.assertIn('href="/stack/manifest.webmanifest"', stack)
        self.assertIn("/stack/icons/apple-touch-icon-180.png?v=1103", stack)
        self.assertIn('content="KP Stack"', stack)
        for other in (ROOT / "site").glob("*.html"):
            if other.name == "karpage-stack.html":
                continue
            text = other.read_text()
            self.assertIn('href="site.webmanifest"', text)
            self.assertNotIn("/stack/manifest.webmanifest", text)

    def test_stack_cover_and_preview_are_independent_of_the_gallery(self):
        apps = json.loads((ROOT / "site/apps.json").read_text())["apps"]
        app = next(a for a in apps if a["slug"] == "karpage-stack")
        self.assertEqual(app["shots"][0]["id"], "stack-full-day")
        self.assertEqual(app["cover"]["id"], "stack-cover-vt-m5-scope")
        self.assertEqual(app["cover"]["h"], 900)
        self.assertEqual(app["hero"]["id"], "stack-hero-full-on")
        self.assertEqual(app["hero"]["w"], 1600)
        self.assertEqual(app["hero"]["h"], 2296)
        self.assertEqual(app["hero"]["cap"], "FULL STACK · POWERED ON")
        self.assertTrue(app["hero"]["x2"])
        self.assertTrue(app["hero"]["avif"])
        self.assertEqual(app["og"]["src"], "img/stack-og-vt-m5-1200x630.jpg")
        self.assertTrue((ROOT / "site/img/stack-full-day.webp").is_file())
        self.assertTrue((ROOT / "site/img/stack-cover-vt-m5-scope.webp").is_file())
        self.assertTrue((ROOT / "site/img/stack-hero-full-on.webp").is_file())
        self.assertTrue((ROOT / "site/img/stack-hero-full-on-2x.webp").is_file())
        self.assertTrue((ROOT / "site/img/stack-hero-full-on.avif").is_file())
        self.assertTrue((ROOT / "site/img/stack-hero-full-on-2x.avif").is_file())
        self.assertTrue((ROOT / "site/img/stack-og-vt-m5-1200x630.jpg").is_file())
        home = (ROOT / "site/index.html").read_text()
        self.assertIn("img/stack-cover-vt-m5-scope.webp", home)
        self.assertNotIn("img/stack-cover-vt-m5-on.webp", home)
        self.assertNotIn("img/stack-hero-vt-m5-on.webp", home)
        self.assertNotIn("img/stack-hero-full-on.webp", home)
        self.assertNotIn("img/stack-full-day.webp", home)
        page = (ROOT / "site/karpage-stack.html").read_text()
        self.assertIn("img/stack-hero-full-on.webp", page)
        self.assertIn("FULL STACK · POWERED ON", page)
        self.assertNotIn("img/stack-cover-vt-m5-scope.webp", page)
        self.assertNotIn("img/stack-cover-vt-m5-on.webp", page)
        self.assertIn("img/stack-full-day.webp", page)
        self.assertIn('og:image" content="https://apps.karpage.com/img/stack-og-vt-m5-1200x630.jpg"', page)
        self.assertIn('twitter:image" content="https://apps.karpage.com/img/stack-og-vt-m5-1200x630.jpg"', page)
        self.assertNotIn("stack-full-day.webp", page[page.index("og:image"):page.index("twitter:card")])
        live = (ROOT / "site/stack/index.html").read_text()
        for tag in (
            'rel="canonical" href="https://apps.karpage.com/stack"',
            'property="og:title" content="KarPage Stack"',
            'property="og:image" content="https://apps.karpage.com/img/stack-og-vt-m5-1200x630.jpg"',
            'name="twitter:image" content="https://apps.karpage.com/img/stack-og-vt-m5-1200x630.jpg"',
            'name="twitter:card" content="summary_large_image"',
        ):
            self.assertIn(tag, live)
        self.assertIn('name="description"', live)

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
        # Clock: one-line date (weekday / day month / year) and 12-hour DSEG7
        # time with a 1 Hz blinking .cc colon (steady under prefers-reduced-motion).
        hero = js[js.index("Hero clock"):js.index("Hero subtitle")]
        self.assertIn('el("cseg")', hero)
        self.assertIn('"88:88"', hero)
        self.assertIn('el("cc", ":")', hero)
        self.assertIn('"saturday"', hero)
        self.assertIn('el("cyr"', hero)
        self.assertIn('el("cdt")', hero)
        self.assertIn('"PM"', hero)
        self.assertIn('"AM"', hero)
        self.assertIn("h24 % 12 || 12", hero)
        self.assertIn(".home-w .cseg::before { content: attr(data-g)", css)
        self.assertIn(".home-w .cwd {", css)
        self.assertIn("animation: ccs 1s", css)
        self.assertIn("CLK", html)
        # The chip itself does not animate; only the .cc colon does (via .clock .cc).
        for m in re.finditer(r"([^{}]*\.(?:pv|cseg)\b[^{}]*)\{([^}]*)\}", css):
            self.assertNotIn("animation", m.group(2), m.group(1))

    def test_world_clock_segment_readouts(self):
        """World clock: DSEG7 on the time, the year, and the progress figures. The popup is not a segment face."""
        site = ROOT / "site"
        digits = site / "fonts" / "DSEG7Classic-Digits.woff2"
        self.assertEqual(digits.read_bytes()[:4], b"wOF2")
        self.assertEqual(digits.stat().st_size, 836)
        self.assertIn("SIL OPEN FONT LICENSE", (site / "fonts" / "DSEG-OFL.txt").read_text().upper())
        # The fourteen-segment face is gone. Spell the family from codes so this file does not name it.
        banned = bytes([68, 83, 69, 71, 49, 52]).decode()
        self.assertFalse((site / "fonts" / (banned + "Classic-World.woff2")).exists())
        text_ext = {".css", ".js", ".html", ".py", ".txt", ".json", ".md", ".webmanifest"}
        for base in (site, ROOT / "tools"):
            for path in base.rglob("*"):
                if not path.is_file() or "__pycache__" in path.parts:
                    continue
                # KarPage Stack keeps its own VFD face. The world-clock ban stays on the rest of the site.
                if site / "stack" in path.parents:
                    continue
                self.assertNotIn(banned, path.name)
                if path.suffix.lower() in text_ext:
                    self.assertNotIn(banned, path.read_text(errors="replace"))
        css = (site / "styles.css").read_text()
        html = (site / "index.html").read_text()
        js = (site / "site.js").read_text()
        self.assertNotIn("fonts.googleapis", css + html + js)
        self.assertNotIn("--seg", css)
        self.assertIn('ov.className = "ck ck-world"', js)
        self.assertIn('kv.className = "ck kpc"', js)
        self.assertIn('ov.className = "ck kx"', js)
        self.assertIn('data-g="88:88"', js)
        self.assertIn('data-g=":88"', js)
        self.assertIn('oM.setAttribute("data-g", "8888")', js)
        self.assertIn("\\u2212", js)
        self.assertIn('className = "ck-dg"', js)
        self.assertIn('iy + "-W" + wk + "-" + wd', js)
        self.assertIn('"% of "', js)
        self.assertIn('.ck-world .ck-hm[data-g]::before', css)
        self.assertIn('.ck-world .ck-m[data-g]::before', css)
        self.assertRegex(css, r"\.ck-box \{[^}]*font-family: var\(--mono\)")
        # Clock segment rules are the time, the colon, the seconds, the year, and .ck-dg.
        # Hero .cseg and stat-chip .pv stay on DSEG7 and are not part of this popup.
        body = re.sub(r"/\*[\s\S]*?\*/", "", css)
        body = re.sub(r"@font-face\s*\{[^}]*\}", "", body)
        allowed = (".ck-hm", ".ck-s", ".ck-time .cc", ".ck-m", ".ck-dg")
        seen = set()
        for sel, decl in re.findall(r"([^{}]+)\{([^{}]*)\}", body):
            if "DSEG" not in decl:
                continue
            if ".cseg" in sel or ".pv" in sel or ".ip-pct" in sel or ".labs-pct" in sel or ".labs-n" in sel or ".labs-ship-n" in sel or ".hs-gpct" in sel or ".pt-ns-p" in sel:
                continue
            self.assertIn(".ck-world", sel)
            for part in (p.strip() for p in sel.split(",")):
                self.assertTrue(any(hook in part for hook in allowed), part)
                self.assertNotIn(".keys", part)
                self.assertNotIn("kbd", part)
                for hook in allowed:
                    if hook in part:
                        seen.add(hook)
        self.assertEqual(seen, set(allowed))
        for sel in (".kx-h", ".kpc-h", ".ck .keys.ck-kc", ".ck-date", ".ck-off", ".ck-yl", ".ck-why"):
            block = re.search(re.escape(sel) + r"\s*\{([^}]*)\}", css)
            self.assertIsNotNone(block, sel)
            self.assertNotIn("DSEG", block.group(1))
        for sel, decl in re.findall(r"([^{}]*\.ck-world[^{}]*)\{([^{}]*)\}", css):
            self.assertNotIn("animation", decl)
        # Phone tracking hacks that existed only for the wide letter face are gone.
        self.assertNotIn(".ck-world .ck-date { letter-spacing: 0", css)
        self.assertNotIn(".ck-world .ck-yl { letter-spacing: 0", css)
        # Hero chips are untouched: still the four ghosted DSEG7 pads, not the world-clock face.
        self.assertEqual(len(re.findall(r'<span class="pv" data-g="88"', html)), 4)
        self.assertNotIn("ck-world", html)

    def test_card_to_chip_power_path(self):
        """Each card's power path runs through the stat chips named by its real data-tags (J1 all, J2 open, J3 marketplace, J4 soon)."""
        site = ROOT / "site"
        html = (site / "index.html").read_text()
        pads = re.findall(r'<button class="pad"[^>]*data-filter="([a-z]+)"', html)
        self.assertEqual(pads, ["all", "open", "marketplace", "soon"])
        cards = re.findall(r'<li data-tags="([a-z ]+)"(?: data-tile="[a-z0-9-]+")?><a(?: class="tile")? href="/([a-z0-9-]+)"', html)
        got = {href: [pads.index(tag) for tag in tags.split() if tag in pads] for tags, href in cards}
        # Index in the pad row: 0 = J1 All Apps, 1 = J2 Open MIT, 2 = J3 Marketplace, 3 = J4 Coming soon.
        self.assertEqual(got["omaraptor"], [0, 1, 2])
        self.assertEqual(got["oma-year"], [0, 1, 2])
        self.assertEqual(got["kar-page"], [0])
        self.assertEqual(got["jade-rain-matrix"], [0, 1])
        self.assertEqual(got["launcher"], [0, 1])
        self.assertEqual(got["omakardash"], [0, 3])
        self.assertEqual(got["omakardeck"], [0])
        self.assertEqual(got["mcholev"], [0])
        self.assertEqual(got["sky"], [0])
        self.assertEqual(got["kp-radio"], [0])
        self.assertEqual(got["karpage-stack"], [0])
        # site.js maps the current card (or pad, or picked bus) the same way, lights those chips and tells the board.
        js = (site / "site.js").read_text()
        self.assertIn("if (tagged(card, F[n])) ix.push(n)", js)
        self.assertIn('b.classList.toggle("pw", ix.indexOf(k) >= 0)', js)
        self.assertIn('new CustomEvent("kp:path"', js)
        # The path is drawn on its own small canvas (not by animating the big SVG), honors reduced motion, and the feeds rest dim.
        self.assertIn('id="mbp"', html)
        src = (site / "board.src.js").read_text()
        self.assertIn('"kp:path"', src)
        self.assertIn("reduce.matches", src[src.index("function pwDraw"):])
        css = (site / "styles.css").read_text()
        self.assertIn(".pad.pw", css)
        self.assertRegex(css, r"\.mb-feed \{ stroke: rgba\(0, 168, 107, 0\.34\)")
        self.assertNotIn("animation", re.search(r"\.mb-feed \{[^}]*\}", css).group(0))

    def test_column_routes_and_half_tile_gutters(self):
        site = ROOT / "site"
        src = (site / "board.src.js").read_text()
        js = (site / "site.js").read_text()
        css = (site / "styles.css").read_text()
        # The card's index rides along with the chips, so the board can route by column.
        self.assertIn("c: card ? tiles.indexOf(card) : -1", js)
        self.assertIn("pwCard = d.c == null ? -1 : d.c", src)
        # Left column -> left bus, right column -> right bus, middle -> straight up the centre, side buses dark.
        build = src[src.index("function pwBuild"):src.index("function RQ")]
        self.assertIn("r.x + r.w / 2 < xm ? 0 : 1", build)
        self.assertIn("c === 2", build)
        self.assertIn("rs.push([[xm, Tb], [xm, r.y - 4]])", build)
        self.assertIn("row.p.concat([[row.x,", build)
        tg = src[src.index("function pwTg"):src.index("function pwDraw")]
        self.assertIn("t[1] = on && cfg === 3 ? 1 : 0", tg)
        self.assertIn("t[18 + pwCard] = 1", tg)
        # Edge-column fans run straight so the lit wire can follow them out to the bus.
        self.assertIn("if (col) turn = 0;", src)
        # Below 1440 the content gets its own gutters, so the rails and the CPU feeds stay outside it (checked live by tools/check_layout.mjs).
        m = re.search(r"@media \(min-width: 761px\) and \(max-width: 1439px\) \{\s*\.wrap\.home-w \{ padding-left: max\(32px, calc\((\d+)px[^;]*;\s*padding-right: max\(32px, calc\((\d+)px", css)
        self.assertIsNotNone(m)
        self.assertGreaterEqual(int(m.group(1)), 120)
        self.assertGreaterEqual(int(m.group(2)), 96)
        self.assertIn('.pad { grid-template-areas: "ref pv" "pk pk"; }', css)

    def test_mid_zone_replaces_the_bus_band(self):
        """The wide mid .bus bundle is not drawn. The strip stays, and a seeded fill occupies it."""
        src = (ROOT / "site/board.src.js").read_text()
        scene = src[src.index("function scene"):src.index("function seed")]
        self.assertNotIn("QDHCRSVT", src)
        self.assertNotIn('"CHTV"', src)
        self.assertNotIn('querySelector(".bus")', scene)
        self.assertIn("function midZone", src)
        self.assertIn("midZone()", src)
        self.assertIn("function mzGlow", src)
        under = src[src.index("function under"):src.index("function grad")]
        self.assertLess(under.index("sprinkle();"), under.index("midZone();"))
        self.assertNotIn("band(", under)
        self.assertIn("band(top + 3, box(h1).y - 8", src)
        self.assertIn("band(T ? T.y + T.h + 8", src)
        self.assertIn("band(bottom + 16, floor - 8", src)
        self.assertIn("bus(busL, 22, H - 44, nBus, 1, 6)", src)
        html = (ROOT / "site/index.html").read_text()
        css = (ROOT / "site/styles.css").read_text()
        self.assertIn('<div class="bus" aria-hidden="true"></div>', html)
        self.assertIn(".bus { position: relative; height: 104px; }", css)
        self.assertIn(".bus { height: 60px; }", css)
        self.assertIn("path.mb-mid.on", css)
        self.assertIn("function sb2", src)
        self.assertIn("function sbGo", src)
        self.assertIn("STORAGE", src)
        self.assertIn("__kpSb2", src)
        self.assertIn("kp:sb2", src)
        self.assertNotIn("SOCAL", src)
        self.assertNotIn("WX STATION", src)
        self.assertNotIn("SKY LINK", src)
        self.assertIn(".sb2-greeble", css)
        html = (ROOT / "site/index.html").read_text()
        self.assertIn('id="sb2-greeble"', html)
        self.assertIn('id="hs-greeble"', html)
        self.assertIn('src="greeble.js"', html)
        greeble = (ROOT / "site/greeble.js").read_text()
        self.assertIn("prefers-reduced-motion", greeble)
        self.assertIn("IntersectionObserver", greeble)
        self.assertIn("devicePixelRatio", greeble)
        self.assertIn("dataset.mode", greeble)
        self.assertIn("dataset.grid", greeble)
        self.assertIn("dataset.hits", greeble)
        self.assertIn("pointer-events: auto", css)
        self.assertIn('"trk"', greeble)
        self.assertIn('"fft"', greeble)
        self.assertIn("TMP ", greeble)
        self.assertIn("I/O ", greeble)
        self.assertIn("ctx.clip()", greeble)
        self.assertIn("TRK", greeble)
        self.assertIn("FFT", greeble)
        self.assertIn("dataset.j9", greeble)
        self.assertIn("github-push", greeble)
        self.assertIn("karpage.live.sw1", greeble)
        self.assertIn("lc-chg", css)
        html = (ROOT / "site/index.html").read_text()
        self.assertIn('id="sw1"', html)
        self.assertIn('id="lc-ov"', html)
        self.assertIn('role="switch"', html)
        push = (ROOT / "site/api/github-push.mjs").read_text()
        self.assertIn("/users/' + USER + '/repos?type=public", push)
        self.assertIn("/activity?per_page=10", push)
        self.assertIn("force_push", push)
        self.assertNotIn("GITHUB_TOKEN", push)
        self.assertNotIn("Authorization", push)
        self.assertNotIn("foot-note", html)
        self.assertIn("foot-meta", html)
        self.assertIn("body.home .foot-top", css)


    def test_motherboard_script_is_shared_and_light(self):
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
        self.assertIn("body.app::before", css)
        # Shipped board.js is minified from board.src.js (terser -c -m).
        # 32 KB raw / 14 KB gzip. Do not raise gzip.
        self.assertLess(len(js.encode()), 32 * 1024)
        self.assertLess(len(gzip.compress(js.encode())), 14 * 1024)
        for page in (ROOT / "site").glob("*.html"):
            self.assertIn('<script src="board.js" defer></script>', page.read_text())
            self.assertNotIn("board.src.js", page.read_text())
        # Home and inner app pages replace the faint tiled board with svg.mb.
        self.assertIn("url(img/pcb.svg)", css)
        self.assertIn("svg.mb", css)
        self.assertIn("classList.contains(\"app\")", src)

    def test_home_escape_idles_without_focusing_a_chip(self):
        """Home Escape clears the board and returns to the top. It does not focus J1. An open overlay is left alone."""
        js = (ROOT / "site/site.js").read_text()
        esc = js.split('} else if (k === "Escape")', 1)[1].split('} else if (k === "Backspace"', 1)[0]
        self.assertNotIn("setCur(", esc)
        self.assertNotIn("lastStat || groups.stat[0]", esc)
        self.assertNotIn("reveal(", esc)
        self.assertIn('if (!home) { ev.preventDefault(); window.location.href = "/"; return; }', esc)
        guard = re.search(r'if \([^{;]*contains\("lb-on"\)[^;]*return;', esc)
        self.assertIsNotNone(guard)
        self.assertNotIn("preventDefault", guard.group(0))
        self.assertIn(".fl", guard.group(0))
        self.assertIn(".ck:not([hidden])", guard.group(0))
        self.assertIn(".lb:not([hidden])", guard.group(0))
        self.assertLess(esc.index('contains("lb-on")'), esc.index("ev.preventDefault();", esc.index("return;")))
        self.assertIn('document.dispatchEvent(new CustomEvent("kp:cur", { detail: null }))', esc)
        self.assertIn('behavior: still.matches ? "auto" : "smooth"', esc)
        self.assertIn("window.scrollTo({ top: 0,", esc)
        self.assertIn("active.blur", esc)
        self.assertIn("groups.stat[0] || firstShown(all)", esc)
        self.assertIn('removeAttribute("data-kcur")', esc)
        self.assertIn('setAttribute("data-kcur", "")', esc)
        self.assertIn('classList.add("idle")', esc)
        self.assertIn("reset.click()", esc)
        self.assertIn("reset.hidden", esc)

    def test_private_catalog_is_not_advertised_or_committed(self):
        home = (ROOT / "site/index.html").read_text()
        self.assertIn('data-refs-gate', home)
        self.assertIn("KP-A · SN 7C-04A", home)
        self.assertNotIn('href="/references"', home)
        self.assertNotIn("Design Reference Catalog", home)
        self.assertIn('src="refs-gate.js"', home)
        gate_js = (ROOT / "site/refs-gate.js").read_text()
        self.assertNotIn('addEventListener("click", open)', gate_js)
        self.assertIn("CLICKS_NEEDED = 3", gate_js)
        self.assertIn('type="email"', gate_js)
        self.assertIn('autocomplete="username"', gate_js)
        self.assertIn('autocomplete="current-password"', gate_js)
        self.assertIn("EMAIL", gate_js)
        self.assertNotIn(">ID<", gate_js)
        self.assertIn("HOLD_MS = 2000", gate_js)
        self.assertIn('pointerType !== "touch"', gate_js)
        self.assertIn("contextmenu", gate_js)
        sitemap = (ROOT / "site/sitemap.xml").read_text()
        robots = (ROOT / "site/robots.txt").read_text()
        self.assertNotIn("references", sitemap)
        self.assertNotIn("references", robots)
        self.assertFalse((ROOT / "site/references").exists())
        self.assertFalse((ROOT / "design-catalog-publish").exists())
        self.assertFalse(list((ROOT / "site").rglob("catalog.json")))
        self.assertFalse(list((ROOT / "site").rglob("HOW-TO-ADD.md")))
        self.assertFalse(list(ROOT.rglob("design-catalog-publish")))
        gate = (ROOT / "site/lib/catalog-gate.mjs").read_text()
        self.assertIn("CATALOG_PASSWORD", gate)
        self.assertNotRegex(gate, r'CATALOG_PASSWORD\s*=\s*["\'][^"\']+["\']')
        self.assertIn(".lb-top{grid-column:1/-1}", gate)

    def test_in_progress_tab_lists_mc_cockpit(self):
        data = json.loads((ROOT / "site/in-progress.json").read_text())
        self.assertEqual(data["projects"][0]["name"], "MC Cockpit")
        self.assertEqual(data["projects"][0]["progress"], 15)
        self.assertEqual(data["projects"][0]["status"], "Backend done, design next")
        self.assertNotIn("link", data["projects"][0])
        page = (ROOT / "site/in-progress.html").read_text()
        self.assertIn("<h1>In progress</h1>", page)
        self.assertIn("<h2>MC Cockpit</h2>", page)
        self.assertIn("Backend done, design next", page)
        self.assertIn('class="ip-pct" data-g="88">15</span>', page)
        self.assertIn("COMING SOON", page)
        self.assertNotIn("<small>COMING SOON</small>", page)
        self.assertIn("updated 2027-01-01", page)
        self.assertNotIn("1 of 4", page)
        self.assertNotIn("Mihail", page)
        self.assertNotIn("in-progress.json", page)
        home = (ROOT / "site/index.html").read_text()
        self.assertIn('href="/in-progress"', home)
        self.assertIn('data-tile="mc-cockpit"', home)
        self.assertNotIn('class="labs-hero"', home)
        self.assertNotIn("KARPAGE LABS · BUILD PROGRESS", home)
        self.assertIn('id="labs-chip"', home)
        self.assertIn('id="labs-line"', home)
        self.assertIn('class="labs-pct" data-g="88.8">58.5</span>', home)
        self.assertIn("SHIPPED", home)
        self.assertIn("PUSHES 7D", home)
        self.assertIn('id="labs-pushes"', home)
        self.assertIn('id="labs-mini"', home)
        self.assertIn("labs-pct-u", home)
        self.assertIn("labs-gh", home)
        self.assertIn('id="labs-bar"', home)
        self.assertIn("MC COCKPIT 15", home)
        self.assertIn('src="labs.js"', home)
        self.assertNotIn("LABS_REPO_MAP", home)
        self.assertNotIn('data-g="--"', home)
        self.assertIn("All apps: 12 apps", home)
        self.assertEqual(home.count('<button class="pad"'), 4)
        self.assertEqual(home.count('<ul class="tiles" id="grid">'), 1)
        self.assertIn("/in-progress", (ROOT / "site/sitemap.xml").read_text())
        css = (ROOT / "site/styles.css").read_text()
        self.assertIn("@keyframes ip-breathe", css)
        self.assertIn("prefers-reduced-motion: reduce", css)
        self.assertIn("body.home .labs-projects { margin-top: 234px; }", css)
        js = (ROOT / "site/site.js").read_text()
        self.assertIn("IntersectionObserver", js)
        self.assertIn(".ip-pct", js)
        labs = (ROOT / "site/labs.js").read_text()
        api = (ROOT / "site/api/labs-activity.mjs").read_text()
        self.assertIn("north-star.json", labs)
        self.assertIn("in-progress.json", labs)
        self.assertNotIn("99.9", labs)
        stars = json.loads((ROOT / "site/data/north-star.json").read_text())
        self.assertEqual(len(stars["apps"]), 13)
        by_id = {app["id"]: app for app in stars["apps"]}
        self.assertEqual(by_id["kar-page"]["northStar"], 57)
        self.assertEqual(by_id["sky"]["northStar"], 75)
        self.assertEqual(by_id["omakardeck"]["northStar"], 60)
        self.assertEqual(by_id["kp-radio"]["northStar"], 92)
        self.assertEqual(by_id["karpage-stack"]["northStar"], 85)
        self.assertEqual(by_id["arcade"]["northStar"], 35)
        self.assertEqual(by_id["mc-cockpit"]["northStar"], 15)
        self.assertEqual(sum(1 for app in stars["apps"] if app["shipped"]), 11)
        self.assertIn("prefers-reduced-motion", labs)
        self.assertIn("spinReadout", labs)
        self.assertIn("spinFill", labs)
        self.assertIn("IntersectionObserver", labs)
        self.assertIn("/users/", api)
        self.assertIn("type=public", api)
        self.assertIn("/activity?activity_type=", api)
        self.assertIn("time_period=quarter", api)
        self.assertIn("/commits?author=", api)
        self.assertIn("source", api)
        self.assertIn('"push"', api)
        self.assertIn('"force_push"', api)
        self.assertIn("repo.private === true", api)
        self.assertNotIn("events/public", api)
        self.assertNotIn("if (!token) return { pushes7d: null", api)
        self.assertNotIn("LABS_REPO_MAP", api)
        self.assertNotIn("full_name", api)
        self.assertIn("TILE_REPOS", api)
        self.assertIn("tiles[tile]", api)
        css = (ROOT / "site/styles.css").read_text()
        self.assertIn(".labs-seg.is-lead", css)
        self.assertIn(".labs-mark", css)
        self.assertIn(".labs-feed", css)
        self.assertIn(".labs-win", css)
        self.assertIn("north-star.json", js)
        self.assertNotIn("sudo rm -rf boredom", js)
        self.assertNotIn("uname -a", js)
        self.assertIn("border-radius: 0", css)


if __name__ == "__main__":
    unittest.main()

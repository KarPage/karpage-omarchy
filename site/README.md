# Kar Page Apps

Static site for [apps.karpage.com](https://apps.karpage.com). A front page with every app, plus one page per app (`/omaraptor`, `/oma-year`, `/kar-page`, `/launcher`, `/jade-rain-matrix`, `/omakardash`, `/omakardeck`, `/mcholev`, `/sky`, `/kp-radio`, `/karpage-stack`) and `/in-progress` for open projects. No framework, no tracking, no external fonts or CDNs. Every page works without JavaScript; `site.js` only adds the copy buttons, the stat filters and old-link redirects.

## Build

App detail pages and the sitemap are generated. The circuit-board `index.html` is hand-maintained and the builder deliberately preserves it; update its tiles, filter counts and rotating subtitle when adding an app.

```sh
python3 tools/measure.py     # optional: re-measure sizes, commits, licenses, releases into apps.json
python3 tools/build-site.py  # writes site/<slug>.html, site/in-progress.html and site/sitemap.xml; leaves the hand-made index.html
tools/minify-board.sh        # optional: rebuild site/board.js from site/board.src.js (needs Node/npx)
```

`measure.py` and `build-site.py` use only the Python standard library. `measure.py` makes a depth-1 clone of each app's `repo` and reads the public GitHub API without signing in. The home-page motherboard is written in `board.src.js` and shipped as the minified `board.js` that `index.html` loads. Vercel deploys the committed `board.js`; it does not run the minify script.

## apps.json

Each app is one object in `apps`. Only add an app you have a real source for. Screenshots use demo data only.

| Field | What it does |
| --- | --- |
| `slug`, `name`, `mark` | URL (`/<slug>`), title, and logo (`kp`, `year`, `raptor`, `car`, `launch`, `rain`, `rotor`). |
| `status` | Badge and filter: `marketplace`, `in review`, `public`, `web app`, `coming soon`. |
| `license`, `repo` | An app with both counts as open source. `repo` is `KarPage/<name>`. |
| `short` | One line on the front tile. |
| `tag`, `tagline`, `lede` | Hero kicker, subtitle and intro on the app page. |
| `seo` | `title`, `description`, `keywords` for that page's meta, Open Graph and X card. |
| `features` | `[[TITLE, text], ...]`. |
| `install`, `installNote`, `installFiles` | `[[LABEL, command], ...]`. The first command is the copyable install card. |
| `inspiration` | `[title, source-url, handle, profile-url]` rendered as linked attribution. |
| `links` | `[[LABEL, https-url], ...]`, such as `SOURCE`, `WEBSITE`, `MARKETPLACE`. |
| `open` | `[LABEL, https-url]` for a web app. |
| `listing`, `review` | Marketplace listing URL, or the marketplace submission URL while in review. |
| `facts` | Written by `measure.py`. Only measured values are shown; missing values are left out. |
| `loop` | Actual-screen `webm`, `mp4`, `poster`, `w`, `h`, `label`, `cap`; poster-only with reduced motion or no JavaScript. |
| `shots` | `{id, alt, w, h, x2, avif, format, cap}`. Loads `img/<id>.webp`, falls back to `img/<id>.png`; `x2` adds `-2x`, `avif` adds `.avif`. Use `format: "webp"` for WebP-only originals without PNG duplication. Empty list shows a placeholder. The first shot is the hero. |
| `shotGroups` | Optional. Each `{id, title, layout, shots}` is its own numbered section. Omit it and the flat gallery is unchanged. `layout` `phones` is the four-across phone grid at the shot's own ratio; `stack` is one full-width column; the default is the two-column gallery. |
| `board`, `peers` | `board: "index"` keeps an app on the home board and its own page, and out of other pages' MORE APPS lists. A page names it in `peers` to link it there. |
| `chips`, `related`, `soon`, `frame`, `fine` | Supported sites, a related app, coming-soon text, `phone` frame, small print. |

## in-progress.json

Open projects live in `site/in-progress.json`. Add a project by appending one object, then run `python3 tools/build-site.py` so `site/in-progress.html` stays in sync. The homepage also shows those project tiles under the app grid, and `labs.js` rebuilds that strip from the same file. Home links to `/in-progress` from the footer above 760px. On a phone the footer link stays hidden. Each entry has `id`, `name`, `description`, `status`, `progress`, `updated` (`YYYY-MM-DD`) and an optional public `https` `link`. The tile shows the name, the one-line status, the date and the percentage. Leave `link` out until the project is public.

## LABS readout

The homepage keeps the production top layout. The `~/apps $ ls` prompt is a slim chip with clock-style mini displays for the LABS North Star percentage, the shipped-app count, and `PUSHES 7D`. A thin trace leaves that chip and feeds a segmented line in the clear band just above the horizontal bus. The line fills to the LABS percentage. Opening the prompt shows the same North Star scores in the terminal. Scores live in `site/data/north-star.json`. Each app has a `northStar` percentage and a `shipped` flag. Shipped is not 100. Nik scored Kar Page 57, Sky 75, OmaKarDeck 60, KP Radio 92, KarPage Stack 85, and Arcade 35. The other apps in that file are conservative estimates. `labs.js` averages every `northStar` value and rounds to one decimal. The In progress tab uses the same North Star value. Home-screen tiles J1–J6 show a mini version of the trace for that app.

`PUSHES 7D` is the number of GitHub `push` and `force_push` activities in the last 7 days on public `KarPage` repos, including pushes by coding agents. `GET /api/labs-activity` lists public repos with `/users/KarPage/repos?type=public`, then reads `/repos/KarPage/<repo>/activity` only for repos pushed in that window. It returns the total, the latest push timestamp, and latest timestamps keyed by home-screen tile id. The same route also returns a 12-week daily series for the PUSHES panel. That series uses repository activity when the feed covers the window. GitHub's public activity feed currently ends before a full 84 days, so the route falls back to counting commits per day from `/repos/KarPage/<repo>/commits?author=KarPage`. Repo names stay on the server. Branch creation, branch deletion, and pull-request merges are not counted. No token is required. `GITHUB_ACTIVITY_TOKEN` may be set to raise the GitHub rate limit; private repos are still ignored. The function caches the count for 15 minutes and, on a later GitHub failure, serves the last good value. A new push sends one jade pulse along the trace. A push on a tile's public repo sends one pulse across that tile. Clicking `PUSHES 7D` opens a terminal panel with the 12-week grid.

The old roadmap `progress` scale is kept only for any in-progress entry that has no North Star score:

| Value | Meaning |
| --- | --- |
| 0 | not started |
| 2 | planning |
| 10 | backend in progress |
| 30 | backend done |
| 50 | design approved |
| 75 | front end built |
| 90 | in review |
| 100 | live |

## OmaKarDeck at /deck

`/deck` is a separate static app (`site/deck/`, vanilla JS, MIT), not a generated page; `/omakardeck` is its normal app page. `/radio/` is the KarPage World Radio (KP Radio) PWA; `/kp-radio` is its marketing page. `/stack` is KarPage Stack; `/karpage-stack` is its marketing page. Deck serverless functions: `site/api/rss.mjs`, a headline proxy that only accepts feed IDs from its own allowlist, and `site/api/markets.mjs`, the market-tape proxy (fixed Yahoo index quotes plus up to 3 validated `?y=` symbols; no URLs are ever passed in). Stack serverless functions: `site/api/weather.mjs` (fixed Los Angeles weather), `site/api/stack/thumb.mjs`, `site/api/stack/oembed.mjs`, `site/api/stack/live-streams.mjs`, and `site/api/stack/kp/rb.mjs`, `wx.mjs` and `geo.mjs`. Those routes accept ids, paths or coordinates from their own allowlists. They do not accept caller-supplied URLs, and there is no open stream proxy. `vercel.json` gives `/deck`, `/radio/` and `/stack` their own CSP and headers, so the site-wide rule excludes them; `/api/bridge` and `/api/omayear` are rewritten to a static `{"enabled":false}` because the optional local-player and planner bridges only exist in the desktop package.

## Rules

Square corners only. Demo data only in screenshots. No maps, flags, news or politics. Keep the CSP in `vercel.json` and the page meta strict: no inline scripts or styles.

## Icon credits

- Omarchy mark: from the Omarchy project (MIT, github.com/basecamp/omarchy), vector via Simple Icons. Unofficial, not affiliated.
- Tux silhouette: Simple Icons "linux" glyph, based on Tux by Larry Ewing (lewing@isc.tamu.edu), drawn with The GIMP.
- OmaRaptor jet: an original drawing for this site.
- Mihail Cholev rotor: an original top-view drawing for this site.
- No Arch Linux logo is used: the Arch trademark policy requires the ™ mark with the logo and limits combining it with other marks.

### Actual-screen animation

Jade Rain uses a five-second silent live-screen capture plus one original still,
with the original words/logo configuration unchanged. The desktop bar is cropped
out; no windows, notifications or private data. Videos live in `media/`; their
poster and the single still live in `img/`. The README-only animated WebP is not
duplicated here. Old placeholder/rejected screenshots are not release assets.

Loops are static posters without JavaScript or with reduced motion. Video sources
are attached only when motion is allowed and the frame is visible; offscreen or
hidden pages pause. The detail page has a square pause/resume control. Changing
the OS motion preference pauses and detaches sources. The separate OmaRaptor reel
controller is unchanged.

Optional browser verification (Playwright and Chromium already installed):
`python3 tools/check_site_ui.py --output /path/to/previews`.

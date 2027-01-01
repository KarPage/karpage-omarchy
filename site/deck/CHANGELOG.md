# OmaKarDeck

## 0.7.90

Heavy rain now covers the entire main clock evenly, including the top-left and the date band. Lighter rain still starts at the top and fades downward.

- Cache `?v=0806` on `/deck`.

## 0.7.89

Lighter rain now spreads across the top of the main clock, near the weather label and date, and fades downward. Heavy rain still fills the whole panel.

- Cache `?v=0805` on `/deck`.

## 0.7.88

Clock weather moods follow each city's weather. Rain starts near the weather label and spreads diagonally across the main clock background, behind the text, digit display and gauges.

- Drizzle, light rain and heavy rain have different densities. Rain is a static pre-rendered image, and weather animations pause while the page is hidden. Lightning runs only in ALIVE mode.
- Cache `?v=0804` on `/deck`.

## 0.7.87

Futures stay closed for New Year's Day after the Dec 31 halt.

- CME equity-index and energy futures close Thursday, Dec 31, 2026 at 2:00 PM PT and stay closed until Sunday, Jan 3, 2027 at 3:00 PM PT. The FUT tab and ticker show CLOSED with reopen SUN 3:00P PT. Sunday 2:59 PM PT is the usual pre-open; 3:00 PM PT opens.
- Cache `?v=0803` on `/deck`.

## 0.7.86

Market-status pins show the board through open interiors. Every panel title gets a readable hazard tape.

- NYSE, London/Frankfurt, and Hong Kong session pins keep their frames, notches, colours, and text. Pin fills and inner plates are open, and each frame is masked to its rim. The tape side bands beside the NYSE panel and around the pills use the board background, behind the quote lane.
- The hazard mark on every panel title is a rectangular yellow/black tape segment about the title height and 3.5 times as wide, with crisp 45-degree stripes and square corners. Title baseline and bar height stay the same.
- Cache `?v=0802` on `/deck`.

## 0.7.85

UNIT-08 Titanium tide fills the VFD and follows local time and weather.

- The clock, date, temperature, signal mark, and LIVE badge sit on the tide scene. The station line, KBPS / VOL / LEVEL, and soft keys stay below the taller glass.
- The scene follows the station's local time of day: sunrise, morning/afternoon, sunset, evening, and night. Weather from the radio's existing Open-Meteo reading adds clear, cloudy, rain with ripples, fog, snow, or storm. Temperature warms or cools the palette. If weather is missing, the scene uses time of day only.
- Waves still ease with the music. Reduced motion freezes the scene. MODE still switches World Radio and paste-link.
- Cache `?v=0800` on `/deck` and `?v=0780` on `/radio`.

## 0.7.84

UNIT-08 Titanium gets its own Miami tide visualizer on the VFD glass.

- The UNIT-08 analyzer bay is a sunset horizon with slow ocean waves in coral, pink, violet, and aqua. Bass, mids, and air ease the swell. When nothing is playing, the tide stays calm and low.
- The header, clock, station line, KBPS / VOL / LEVEL, soft keys, and chassis keep their current layout. MODE continues to switch World Radio and paste-link.
- Cache `?v=0799` on `/deck` and `?v=0779` on `/radio`.

## 0.7.83

UNIT-09 SKIN list closes and switches while the radio is OFF.

- On `/radio`, UNIT-09 starts OFF. Opening SKIN expands the glass. Closing that list, or picking another skin, used to re-enter the close path until the page threw and the menu stayed stuck.
- BACK, the close control, and a skin row now finish promptly with the radio OFF or ON. UNIT-07 and UNIT-08 skin switching is unchanged.
- Cache `?v=0798` on `/deck` and `?v=0778` on `/radio`.

## 0.7.82

UNIT-08 Titanium VFD header collapses to one row so the spectrum analyzer can grow.

- The clock, date, temperature, signal mark, and LIVE badge share the top band. The date and temperature sit beside `PM` instead of on a second header line.
- The reclaimed height goes to the segmented spectrum and stereo VU meters. The station subtitle under the title has full line-height so the letters stay unclipped.
- Cache `?v=0797` on `/deck` and `?v=0777` on `/radio`.

## 0.7.81

UNIT-08 Titanium VFD gets a live spectrum analyzer, a taller glass layout, and a full-glass idle show.

- The UNIT-08 visualizer is a segmented cyan VFD spectrum with peak-hold caps and a stereo L/R bar. It uses live analyser FFT when the stream has real signal, and a musical procedural fallback when iOS Safari or a non-CORS stream returns silence.
- The VFD layout keeps the 7-segment clock unclipped and gives the analyzer about 38–45% of the glass. Station names marquee instead of ellipsis. LEVEL dB follows the active signal.
- After 60 seconds of uninterrupted playback, UNIT-08 can fill the glass with a cycling hi-fi VFD show. Any player interaction wakes it. Tapping the analyzer strip opens the show immediately.
- Cache `?v=0796` on `/deck` and `?v=0776` on `/radio`.

## 0.7.80

Hardware World Radio pickers keep the station and country lists where the listener scrolled them.

- UNIT-07, UNIT-08, and UNIT-09 rebuild the open STATIONS, COUNTRY, SKIN, and PINS lists only when the picker data changes. Clock, meter, and status ticks no longer replace the rows or jump the list back to the top.
- Keyboard and search still move the highlight into view. A live status change can refresh the current-station badge without losing the scrolled position.
- Cache `?v=0795` on `/deck` and `?v=0775` on `/radio`.

## 0.7.79

UNIT-08 Titanium gets a panel SKIN key, and MODE moves onto the VFD.

- The center keypad cap that read `MODE` now reads `SKIN`, baked into the chassis art in the same lettering as the rest of the UNIT-08 keys. A lit cap overlay lines up on the same pixels. Tapping SKIN opens or closes the skin list with the radio OFF or ON. The pin LED lights while the list is open. The cap recesses on press with no color change.
- The VFD softkey row is now `STATIONS | COUNTRY | MODE`. MODE switches World Radio and paste-link mode. UNIT-07 keeps its own panel SKIN key, plate, and LCD SKIN softkey.
- The UNIT-08 clock row has more top room so the 7-segment digits stay fully inside the VFD on mobile. Volume and TUNE knob overlays sit tighter on the chassis.
- Cache `?v=0794` on `/deck` and `?v=0774` on `/radio`.

## 0.7.78

Chart `03` layers overlapping candle highlights so each price tick finishes its own trip.

- An up tick launches a highlight that travels left and stops at the range HIGH candle. A down tick launches one that stops at the range LOW candle. A later tick no longer cancels a highlight already travelling.
- At most 5 travelling highlights run at once. A 6th launch drops the oldest. Launches wait 200 ms, or 140 ms when the direction flips, so a burst of ticks stays calm.
- Each highlight holds about 260 ms at HIGH or LOW, then eases out over about 620 ms. Candles left of the stop stay unlit. If HIGH or LOW is fewer than 4 candles from the live candle, the original short 12–16 candle highlight plays unchanged.
- When two highlights share a candle, the stronger one wins. When none remain, the highlight classes and `--cw` clear and the animation loop stops. Hold and reduced-motion stay as before.
- Local-only system squares and the memory indicator stay off the web deck.
- Cache `?v=0793`.

## 0.7.77

Chart `03` continues the live candle highlight calmly to the range HIGH or LOW.

- On an up move, the existing candle highlight travels left from the live candle and stops at the range HIGH candle. It holds briefly, then eases out in place. Candles left of HIGH stay unlit.
- On a down move, the highlight travels left and stops at the range LOW candle. Candles left of LOW stay unlit.
- If HIGH or LOW is the live candle, or fewer than 4 candles away, the original short 12–16 candle highlight plays unchanged.
- The pass uses the existing wave animation loop. It adds no timers and draws no tracing dot. Local-only system squares and the memory indicator stay off the web deck.
- Cache `?v=0792`.

## 0.7.76

Wide desktop windows use the approved XPS wide-window board.

- Fullscreen and other windows wider than 31/25 keep the filled deck. Clock stays on the left, world clocks stay in the top tile beside it, and Markets runs down the right. Timer is narrower, and World Radio sits beside it on the bottom left.
- The financial ticker continues across the Markets column. Above it: BTC, ETH, SOL, XRP. Below it: AAPL, NVDA, TSLA, SPY, GC, CL. Cards keep their proportions. The summary strip is hidden because the ticker runs through that spot.
- That wide board is a fixed 10 cards. Adding, removing, moving, or swapping a market card is paused there. Narrower desktop windows and mobile keep the saved symbols and the previous layout. Local-only system squares and the memory indicator stay off the web deck.
- Cache `?v=0791`.

## 0.7.75

Chart `03` welds a new range high or low with a short spark pass.

- A live break above the visible range high starts green and amber sparks where the last candle meets the HIGH line. They hop left along that line and fall off its left end.
- A live break below the visible range low starts amber-red fiery sparks that run left along the underside of the LOW line and drop off the left end, falling downward.
- The pass uses one fixed pool of 24 particles on the existing chart fx canvas and animation frame. A run of new highs or lows waits 2.5 seconds between passes. Reduced motion skips the sparks. The existing voltage surge, tag pulse, and ladder ripple stay in place.
- Cache `?v=0790`.

## 0.7.74

UNIT-07 SKIN opens the skin list.

- Tapping the front-panel SKIN key on UNIT-07 opens the same skin list as the unit plate and the LCD SKIN softkey. It works with the radio OFF or ON, on `/radio` and mobile `/deck`.
- Choosing a unit from that list switches skins. A second tap on SKIN closes the list. PLAY still toggles play and pause.
- The UNIT-07 chassis art and SKIN cap are unchanged. UNIT-08 and UNIT-09 are unchanged. Cache `?v=0789` on `/deck` and `?v=0773` on `/radio`.

## 0.7.73

UNIT-07 Olive replaces the STOP key with a front-panel SKIN key.

- The olive keypad cap that read `STOP` now reads `SKIN`, baked into the chassis art in the same engraved lettering as SCAN, MODE, and COUNTRY. The cap still recesses on press, with no color change and no glow.
- Tapping SKIN cycles UNIT-07 → UNIT-08 → UNIT-09 → UNIT-07. It works with the radio OFF or ON, and playback keeps running across the switch. PLAY still toggles play and pause. The UNIT-07 plate and the LCD SKIN softkey still open the skin list.
- UNIT-08 and UNIT-09 are unchanged. Cache `?v=0788` on `/deck` and `?v=0772` on `/radio`.

## 0.7.72

UNIT-09 ON glass is a two-row instrument grid with station metadata.

- Top row: a `COUNTRY` box with flag and country name beside a `TIME` box with the 7-segment AM/PM clock. Both boxes share the same height.
- Bottom row: a full-width `STATION` box with the station name and a smaller metadata line. The header reads `STATION: GENRE` when a genre tag resolves, otherwise `STATION`. The line shows only real fields that resolve: station state/city or capital, Open-Meteo temperature, and bitrate. Weather stays async and silent if offline.
- OFF standby clock, idle K.I.T.T. scanner, optical EQ grille, and Hindi/Marathi greetings are unchanged.
- The UNIT-09 nameplate, skin labels, and English greetings now spell Naval. Hindi and Marathi `नवल` stay as written.
- The ON greeting ticker stays inside the top corner brackets, with a soft fade at both ends.
- The STATION metadata line drops the duplicate local time and genre, and uses a slightly larger font. It keeps city, temperature, and bitrate when those fields resolve.
- UNIT-07, UNIT-08, and RACK are unchanged. Cache `?v=0787` on `/deck` and `?v=0771` on `/radio`.

## 0.7.71

UNIT-09 ON glass is a centered instrument panel, and Naval's greetings now include Hindi and Marathi.

- ON display drops the date. The 7-segment AM/PM clock sits in the top-right under the ticker. Country and station sit centered in a hairline frame with COUNTRY / STATION labels. Long station names still marquee.
- OFF standby clock, idle K.I.T.T. scanner, and recessed optical EQ grille are unchanged.
- The ON ticker and OFF standby line rotate more uplifting Hindi and Marathi messages for Naval from Nagpur, alongside the existing English and Hindi lines.
- UNIT-07, UNIT-08, and RACK are unchanged. Cache `?v=0784` on `/deck` and `?v=0768` on `/radio`.

## 0.7.70

UNIT-09 Willys clock uses crisp 7-segment digits with AM/PM, and the idle grille sweeps a warm-amber K.I.T.T. scanner.

- OFF standby shows the local time as DSEG7 digits with a blinking square colon, dim unlit ghost segments, and AM/PM in the existing warm amber. The Hindi and English greeting under the clock keeps its readable font.
- ON display keeps `TUE DEC 22`, country, station, volume, and the Naval ticker in their existing fonts. Only the clock inside the amber glass switches to the same 7-segment craft, now with 12-hour AM/PM.
- Powered ON and not playing, the eight grille slots sweep a calm warm-amber scanner with a short afterglow, including the outer slots. Playing returns to the live 8-band EQ. Powered OFF, the grille stays dark.
- The eight grille slots now read as recessed optical LED/VFD cells behind the steel ribs: smoked unlit capsules, a warm amber-to-gold playing ladder with peak-hold, and the same cells for the idle scanner.
- UNIT-07, UNIT-08, and RACK clocks are unchanged. Cache `?v=0783` on `/deck` and `?v=0767` on `/radio`.

## 0.7.69

UNIT-09 PLAY cap shows a single play mark when stopped and swaps to pause while the radio is playing.

- The Willys chassis PLAY button no longer carries a combined play/pause mark. Powered off, paused, and stopped, the matte cap reads `PLAY` with one centered triangle. While playing, the lit cap reads `PAUSE` with centered bars, then returns to `PLAY` on the next tap.
- The idle `PLAY` triangle keeps straight silkscreen edges, including the lower diagonal and bottom-left corner.
- UNIT-07 and UNIT-08 already used separate play and pause caps, so their artwork is unchanged.
- Cache `?v=0782` on `/deck` and `?v=0766` on `/radio`.

## 0.7.68

Mobile `/deck` panel `06 KP RADIO` picks a skin from one compact dropdown instead of a horizontal pill row.

- The header control shows the active skin and a caret (`RACK ▾`). It opens a hardware list with the code in bold and the unit line on the right: RACK / DECK MODULE, UNIT-07 / OLIVE FIELD, UNIT-08 / TITANIUM HI-FI, UNIT-09 / NAVAL'S 1943 WILLYS. Later units come from the skin registry.
- The caret is a 12×8 amber triangle, centered on the skin name, and it turns 180° while the list is open.
- Desktop `/deck` stays on RACK with no switcher. `/radio` keeps the SKIN key and unit plate. Cache `?v=0780`.

## 0.7.67

KarPage World Radio adds UNIT-09, Naval's 1943 Willys.

- `/radio` and mobile `/deck` can switch to the UNIT-09 photoreal Willys chassis. Desktop `/deck` panel `06 KP RADIO` stays on RACK with no skin switcher.
- UNIT-09 loads in standby on `/radio`: headlights, blinkers, grille, and pin-lamps stay dark, and the amber glass shows a clock with rotating English and Hindi greetings for Naval, including May 10 birthday messages.
- The power key runs a short ignition: power glow, twin blinker double-flash, headlight warmup, badge wake, `IGNITION · GPW 270915`, then the live country, time, and station display. PLAY, DIG shuffle, CUT mute, presets 1–6, and the stationary grille visualizer follow the Willys controls.
- SKIN cycles UNIT-07, UNIT-08, and UNIT-09. Cache `?v=0772` on `/deck` and `?v=0758` on `/radio`.
- UNIT-09 polish: one live knob pointer, unlit pin-lamps and blinkers keep their bezels, standby headlights stay smooth dark glass, unlit PLAY matches PREV/NEXT, the amber clock clears the display top, and the grille equalizer uses segmented bars.
- UNIT-09 review: the power stencil stays crisp, unlit lamps are the real fluted glass, the standby clock fills the dark glass, and power-on is a framed amber instrument with a full station name. Headlamps cycle low, high, audio sync, and blackout. Turn signals and hazards stay on the Jeep. The grille dances in four modes, and CUT lights a red pin with a pulsing MUTED badge and a crimson grille flatline. Cache `?v=0773` on `/deck` and `?v=0759` on `/radio`.
- UNIT-09 display: a thin scrolling welcome strip sits above the country and station rows, the amber glass follows the rounded bezel, headlights power on in audio sync, and DIG shuffles once per tap.
- UNIT-09 knobs show one milled enamel pointer. The VOL readout and its segmented bar share one line in the bottom display row. Holding a preset key for about a second stores the station, confirms it on the glass, and lights that numeral amber while it is the station on air. A second tap releases it. DIG and CUT use the whole clasp, and mute flashes both amber blinkers. Cache `?v=0777` on `/deck` and `?v=0763` on `/radio`.
- The skin list names each unit with a short line: Olive Field, Titanium Hi-Fi, and Naval's 1943 Willys. SKIN and the chassis unit plate open that list on UNIT-07, UNIT-08, and UNIT-09. Cache `?v=0778` on `/deck` and `?v=0764` on `/radio`.

## 0.7.66

Panel `03 CHART` returns to the clean `main` 3-column luminous ladder, and keeps the flush top indicator, candle-sync discharge, and candle light-wave.

- USD numerals, the glowing green/amber dual volume comb, and SATS/$1 numerals sit in the original spacious columns around the dashed center spine. The sliding amber price box is the only price frame.
- The center 5-LED strip and top capacitor stack stay flush at the top edge between the enlarged `USD` and `SATS/$1` headers.
- A new candle opens on its own timestamp and the capacitor discharge starts on that same frame, including `1H`.
- A live uptick sends a soft Osaka-jade sheen leftward across the recent candles; a downtick sends a warm rose-amber sheen. The ladder itself stays the clean `main` readout.
- Cache `?v=0770`.

## 0.7.65

Panel `03 CHART` ladder price levels are lit full-width frames, and each live tick sends a calm candle light-wave across the chart.

- Every USD and SATS/$1 level sits in a sharp smoked-glass cell that hugs its half of the ladder, with bright `#eefaf5` numerals. Frame border, inner tint, and a slim micro-bar follow volume at that price; peak volume takes a quiet amber-gold accent. The sliding current-price box stays the full-width hero on top.
- A live uptick sends a soft Osaka-jade sheen leftward from the live candle; a downtick sends a warm rose-amber sheen. The wave eases across the recent candles over about 860ms, and the nearest ladder frames brighten with the center-spine ripple.
- Cache `?v=0769`.

## 0.7.64

Panel `03 CHART` ladder keeps the slim overlay, with quieter volume bars and a calmer tick ripple.

- USD and SATS scale numerals stay the bright readout (`#d8ece4`). The resting volume profile is a low-opacity Osaka-jade silhouette, softest under the price columns, with no yellow or red bars competing with the numbers.
- A price tick sends a thin current along the center spine and a narrow glint across the inner bar tips, without flooding the ladder or washing out the numerals.
- Cache `?v=0768`.

## 0.7.63

Panel `03 CHART` ladder is a narrower overlaid-volume HUD, with a stronger tick wave and candle-synced capacitor discharge.

- USD and SATS numerals sit on top of the VPVR volume bars, with a dark text halo so the numbers stay crisp. The ladder is slimmer on desktop and fullscreen, so the candles get more width, and the sliding price box is tighter around the DSEG7 digits.
- Each price tick fires a brighter jade or crimson cascade that lights the volume bars as it travels, then charges the top or bottom capacitor.
- When a new candle timestamp opens, the capacitor discharge starts on that same frame, including `1H`.
- Cache `?v=0767`.

## 0.7.62

Panel `03 CHART` dual ladder top indicator sits flush at the top edge again.

- The center 5-LED strip and green capacitor stack sit just inside the top border, centered between `USD` and `SATS/$1`, on desktop compact, fullscreen, and mobile.
- The enlarged `USD` and `SATS/$1` labels, active amber styling, and left/right half click-to-switch stay in place. On narrow phones and compact tablets the labels use slightly tighter type so they stay clear of the center indicator.
- Cache `?v=0766`.

## 0.7.61

Panel `03 CHART` dual ladder labels are larger, and each half switches the sliding price box.

- The `USD` and `SATS/$1` header labels sit larger and crisper above the scale numbers, with clearance from the top capacitor strip and the first price tick. The active side stays lit amber; the idle side stays muted but readable. Hover shows a pointer.
- Click or tap the left half of the ladder (`USD` header, USD scale, or left volume-profile comb) to show USD in the sliding price box. Click or tap the right half to show SATS. The price box itself still toggles USD ↔ SATS.
- On a phone, a vertical swipe over the ladder still scrolls the page. The unit changes only on a tap.
- Cache `?v=0765`.

## 0.7.60

Phone `03 CHART` and the financial ticker get a slimmer ladder, a taller plot, clamped HIGH / LOW tags, and steadier touch.

- On screens up to 640 px the dual USD / SATS ladder narrows so the candlestick plot keeps about two thirds of the chart width. USD labels, SATS labels, volume-profile bars, and the sliding price box stay readable.
- The mobile chart plot is taller, so candles and the vertical ladder have more room.
- HIGH and LOW callouts stay inside the plot, above the time labels and clear of the stats strip and the ladder.
- A vertical swipe over the chart scrolls the page. A horizontal drag pans the chart, two fingers pinch-zoom, and a reset key appears after the view moves. Desktop mouse pan, zoom, and RACK-only radio stay unchanged.
- The phone finance ticker and the market tape use the XPS recessed LED housing, scanline glass, and glowing ticker-tape type.
- The sliding price box uses the same segmented DSEG face for SATS as for USD, on desktop, phone, and full screen. On narrow phones the side dashes keep a small gap from the first and last digit.
- Cache `?v=0764`.

## 0.7.59

Panel `03 CHART` ladder is a wall-to-wall twin ruler, with candle charge transfer and range-break surges.

- USD ticks sit on the candle wall and SATS ticks sit on the outer wall. Dense rungs run inward from both walls, and up or down ticks cascade a jade or crimson wave across those rungs.
- Charge bars stay stacked through the candle with only a slow decay. When the candle timestamp rolls to a new bucket, the stacks discharge on thin arcs into the new rightmost candle, which fills in the dominant jade or crimson.
- A live break above the visible range high, or below the visible range low, fires a horizontal voltage surge along that new HIGH or LOW line, pulses the tag, and ripples the matching half of the twin ruler. `ALL` uses the same rule, so a true ATH break is included.
- On the fullscreen BTC CYCLES layer, halving lines stay amber. The live price line and the live-candle datum are a pale-jade hairline, so they no longer match the halving lines.
- The sliding price box keeps one inward notch on the active USD or SATS side. Scale numbers are brighter and denser, idle rungs are quieter, and the box fill is translucent so the ruler stays visible behind the live price.
- The twin ruler draws a visible-range volume profile from the candles on screen. Each candle's volume is spread across the price buckets between its low and high, bullish volume on the left comb and bearish volume on the right. Every rung keeps a thin baseline tick, and the live price bucket heats and breathes as ticks arrive.
- The live price digits in the sliding box are larger and drawn once, with no ghost digits behind them.
- Cache `?v=0762`.

## 0.7.58

Panel `03 CHART` gets a dual USD / SATS price ladder and an electron light-board.

- The right axis is a Greeble altitude-tape ladder: USD ticks on the left, live SATS on the right, a thin dashed center rail, and a sliding price box that bridges both columns. Click the box to switch USD / SATS; the choice is saved in localStorage.
- On `BTC/USD` the right ladder reads `SATS/$1`. Other pairs convert each USD level with the live BTC/USD price.
- Up-ticks fire a thin jade electron up the rail and stack micro-LEDs at the top cap. Down-ticks fire a crimson electron down and stack the bottom cap. Both stacks decay over a few seconds. The price box keeps its per-digit flash.
- Bottom stats read `OPEN | HIGH | LOW | VOLUME | LAST`, so `LAST` sits under the ladder and follows the active unit.
- Full screen uses finer USD and SATS subdivisions. Desktop `/deck` stays RACK-only.
- Cache `?v=0758`.

## 0.7.57

Desktop `/deck` KP Radio stays on the RACK tuner.

- Wide and desktop `/deck` hide the `RACK | UNIT-07 | UNIT-08` switcher on panel `06 KP RADIO` and always render the RACK faceplate. A saved mobile `unit-07` or `unit-08` skin is left in storage and is ignored on desktop.
- Mobile `/deck` keeps the `RACK | UNIT-07 | UNIT-08` switcher. Resizing between the mobile deck breakpoint and desktop restores RACK or the saved mobile skin without leaving the page stuck in hardware layout.
- Standalone `/radio` is unchanged: UNIT-07 / UNIT-08 only, no RACK.
- Cache `?v=0757`.

## 0.7.56

Phone market tape under the session strip scrolls on its own.

- The quote strip under the NYSE / London / Hong Kong panel now moves right to left with a CSS transform, the same iPhone Safari fix already used by the top ticker. The phone layout had left that strip as a still swipe row and forced `transform: none`, so it never received the top-ticker fix.
- A finger can still swipe the tape; auto-scroll resumes after the swipe. Hover-pause stays on mouse and trackpad only. Reduced motion keeps the old still, swipeable row.
- Cache `?v=0756`.

## 0.7.55

UNIT-07 status lamps flash a welcome check, then follow the signal.

- Power-on flashes red, amber, and green together three times, then the bank follows the signal directly: green when locked, amber while tuning or weak, red when stopped, muted, or faulted.
- Cache `kp-radio-v17`.

## 0.7.54

UNIT-07 carries a red, amber, and green caged status bank.

- The single top-right pilot lamp is now three caged lamps in a row, red then amber then green, between the `WORLD RADIO` recess and the top-right hex bolt. All three stay dark on standby. Power-on runs a lamp test: red, then amber, then green, then a brief all-on check. Tuning pulses amber and dims green. A locked signal holds green with a light filament flicker and a quiet amber carrier flicker. Stream error, mute, or stop while powered lights red. Power-off fades the filaments out.
- Cache `kp-radio-v16`.

## 0.7.53

Dim standby clocks, on-display power prompts, and the UNIT-07 caged pilot lamp.

- When UNIT-07 Olive or UNIT-08 Titanium is powered off, the LCD stays in a dim standby glass instead of going blank. UNIT-07 shows a warm-amber clock with `STANDBY` / `OFF` and a bottom-right slide prompt above `PWR: OFF/ON`. UNIT-08 shows a dim retro-blue VFD clock with `STANDBY` and a `PWR` prompt above the physical POWER button. Turning power on still runs the existing boot sequence into the full live display.
- UNIT-07 mounts a 3D caged military pilot lamp in the top-right olive bezel. The lamp stays dark while the unit is off, pulses while booting, tuning, buffering, or reconnecting, and glows warm when the signal is locked, with a brief dip on station change or stall.
- Standby and boot screens on UNIT-07 and UNIT-08 show the official KarPage `K` emblem. UNIT-07 standby frames the dim display and sets the emblem in the bottom-left corner. UNIT-08 standby sets the emblem in the top-right corner, with `OFF` at the top-left and `STANDBY` beside the `PWR` prompt. The live playing screen stays unchanged.
- Cache `kp-radio-v15`.

## 0.7.52

UNIT-07 clock padding, a single LEVEL readout, and UNIT-08 date/temp spacing.

- UNIT-07 two-digit hours such as `10:42 AM` sit inside the top-right clock frame with clear side padding at phone and desktop sizes.
- UNIT-07 LEVEL stays in the telemetry strip only. The SPECTRUM bay header no longer repeats it.
- UNIT-08 shows `SUN DEC 20 · 3°C · 38°F` so the date and temperature stay distinct.
- Cache `kp-radio-v13`.

## 0.7.51

UNIT-07 and UNIT-08 live LCDs become two different instrument screens, and `/radio/` opens on hardware skins only.

- UNIT-07 Olive keeps a warm amber military field-radio LCD: dark ink, 1px tactical frames with corner reticles, framed pixel-matrix country flag, stepped signal bars, LIVE tag, top-right clock, date, and temperature, a compact telemetry strip, and a calmer Greeble spectrum bay.
- UNIT-08 Titanium uses its own hi-fi VFD layout on dark sapphire glass: glowing cyan DSEG clock, broadcast signal arcs, date and temperature, framed luminous pixel flag beside the station tuner line, a calm cyan oscilloscope bay, and STATIONS / COUNTRY / SKIN softkeys. It is not a recolor of UNIT-07.
- `/radio/` no longer offers RACK. The standalone app defaults to UNIT-07, and a saved `rack` skin falls back to UNIT-07. `/deck/` still keeps `RACK | UNIT-07 | UNIT-08`.
- COUNTRY and STATIONS pickers, `/radio/` off-by-default boot, no double-tap zoom, and `/deck/` no-scroll-jump stay in place. UNIT-07 `PWR: OFF/ON`, PAUSE keycap, and VOLUME ring from 0.7.50 stay in place.
- Cache `kp-radio-v12`.

## 0.7.50

UNIT-07 Olive hardware polish: power label, PAUSE keycap, and volume light ring.

- The UNIT-07 chassis label above the ribbed copper power slider now reads `PWR: OFF/ON`, matching the slider travel (left is OFF, right is ON). The existing `OFF`, `/`, and `ON` glyphs were rearranged in the chassis artwork, with the brightened silkscreen kept easy to read while the radio is off.
- The UNIT-07 PAUSE keycap legend is scaled down to match PLAY, PREV, and NEXT. The `II` bars are slimmer, and the bloom is tighter so the legend reads as crisp backlit copper rather than a heavy glow.
- The UNIT-07 VOLUME knob no longer shows a fixed amber quarter-arc. When the radio is on, a crisp amber ring lights the recessed bezel channel from MIN clockwise to the current volume and follows the knob live. When the radio is off, the ring stays dark.
- Cache `kp-radio-v11`.

## 0.7.49

KP Radio hardware pickers expand the LCD, and UNIT-08 live softkeys stay inside the glass.

- UNIT-07 Olive and UNIT-08 Titanium COUNTRY and STATIONS pickers no longer sit inside the compact LCD cutout. Opening either list extends the backlit display down the chassis as a built-in module, with the unit frame, compact BACK / title / count / close bar, slim search, flags, Quick Picks, and isolated touch scrolling. BACK, close, Escape, or the active COUNTRY / STATION key collapses it. The 200 ms expand is skipped when prefers-reduced-motion is set. `/deck/` keeps normal page scroll.
- UNIT-08 Titanium live LCD spacing is tighter so STATIONS / COUNTRY / SKIN sit fully inside the blue glass with a bottom margin at phone and desktop sizes. UNIT-07 Olive live softkeys stay unclipped as well.
- UNIT-07 Olive power is tap-only. The ribbed copper slider still slides between OFF and ON when tapped, and a vertical swipe that starts on the switch scrolls the page instead of capturing the gesture.
- Cache `kp-radio-v10`.

## 0.7.48

Phone theme switcher for the five deck skins.

- The mobile header (`<= 760px`) shows a sharp `JDE | CLR | AMB | RED | PUR` switcher beside OMAKARDECK and LIVE. Desktop Theme cycling is unchanged.
- The pick is saved in the existing `cfg.theme` localStorage slot. `<meta name="theme-color">` follows the active theme background so the iOS status bar matches.
- Phone clock, world clocks, markets chrome, timer faceplate, and KP Radio RACK follow `clear`, `amber` (orange), `red`, and `purple`. Jade keeps the current olive look.
- UNIT-07 and UNIT-08 hardware skins are unchanged. Phone no-scroll-jump and no-text-selection rules stay in place.

## 0.7.47

KP Radio MODE unifies World Radio and OmaRaptor LINK / YT, plus a standalone `/radio` PWA.

- MODE on UNIT-07, UNIT-08, and RACK switches RADIO (stations, COUNTRY, SCAN, M1–M4) and LINK / YT (paste or drop a YouTube or HTTPS stream, same PLAY / STOP / VOLUME / PREV / NEXT, M1–M4 pinned links).
- Playback stays on the YouTube IFrame API and native `<audio>`. `/radio` shares the deck player, skins, and assets. `/radio` opens in RADIO; `?mode=raptor` opens LINK / YT.
- Compact desktop LCD soft-keys scale with container width and switch to STN / FAV / CTY / SKN when the amber screen is narrow.
- `/radio` is an installable PWA (`KarPage World Radio` / `KP Radio`) with a sharp Install button, hidden in standalone.
- On `/deck/`, UNIT-07 and UNIT-08 stay inside the KP Radio panel and the page keeps its normal scroll. Full-viewport locked hardware mode is only on `/radio/`.
- Powered-on LCDs use a brighter center-lit backlight. Power off dims the glass. Hardware keys stay clean: a 1px press, with no glow, halo, or focus ring.
- UNIT-07 Olive stays warm vivid amber. UNIT-08 Titanium uses retro instrument blue for the LCD, PWR LED, knob pointer, and progressive volume/tune tick rings.
- On `/radio/`, hardware skins sit on pure black, hide the top skin bar, and keep the full chassis inside the safe area. RACK still shows the skin switcher.
- `/radio/` reloads fetch fresh skin CSS, JS, and UNIT-08 palette data, so switching from UNIT-07 to UNIT-08 keeps the retro blue LCD, LED, pointers, and ticks. UNIT-07 has a finished lower rim under the bottom screws.
- Hardware LCDs show the World Radio readout: color flag, station, country/city/genre, local temperature, local day and time, status, bitrate, codec, and VOL. UNIT-07 draws a Greeble-style SPECTRUM analyzer with segmented bars, falling peak-hold caps, dB ticks, and a LEVEL dB readout. UNIT-08 draws a SCOPE trace over a calibrated hairline graticule with PHASE and envelope telemetry. Volume ticks are locked to the chassis image.
- `/deck/` skin switches keep the KP Radio panel in place on phone and desktop. Hardware keys depress on press, and active keys show a pin-LED. LCD flag and station title open their pickers, and the softkeys are STATIONS / COUNTRY / SKIN. Radio controls use touch-action manipulation so iPhone double-tap does not zoom, and `/radio/` locks viewport scale. `/deck/` keeps normal vertical page scrolling.
- `/radio/` keeps the chassis `<img>` on its network URL. The service worker (`kp-radio-v7`) bypasses image requests, and the page no longer rewrites the chassis into a canvas data URL. Knob caps stay still and centered on the measured chassis circles; only the pointer turns.
- UNIT-07 and UNIT-08 use matched 3D slices for the playing PAUSE cap, the powered-off PWR switch, and the STATION label or key. PLAY shows the original chassis art whenever the radio is paused, stopped, or off. Hardware keys depress 1px with an inset shadow and no color change; active keys keep the tiny pin-LED.
- `/radio/` starts powered off. Flipping PWR on runs a 2.6s LCD boot sequence in the unit ink, and a tap skips to the live screen. `/deck/` still starts powered on, and the same boot plays when PWR goes from off to on. LCD country and station pickers use taller touch rows, flags, quick country picks, and one-tap station play.
- UNIT-07 PWR keeps the same ribbed copper slider and machined track in both positions. The slider travels left for off and right for on, follows a finger drag, and snaps at the midpoint. A tap still flips power. UNIT-08 PWR accepts a tap or a short vertical flick. The factory `PWR: ON/OFF` and `PWR` silkscreen is brighter on the dark chassis so the power switch is easy to find while the radio is off. Cache `kp-radio-v8`.

## 0.7.46

KarPage World Radio hardware skins: UNIT-07 Olive and UNIT-08 Titanium.

- The radio panel title is the compact name KP Radio. The full product name KarPage World Radio is used for the panel label and editor.
- Aura Corp UNIT-07 is removed. RACK ships with Nik’s UNIT-07 Olive and UNIT-08 Titanium chassis, measured from the 720×1280 masters.
- Header switcher `RACK | UNIT-07 | UNIT-08` is persisted in localStorage.
- Dual VOLUME and TUNE knobs drag, wheel, and click-step, with an amber notch and lit arc. Transport, SCAN / MODE / COUNTRY, PWR, and M1–M4 light when active.
- The amber LCD shows station, country/genre, status/bitrate, a visualizer, and square STATIONS / FAVS / COUNTRY / SKIN soft-keys.
- Hardware skins lock to 9:16, fill phones and PWA standalone with safe-area insets, and stay undistorted on desktop. Power off stops audio and dims the LCD.

## 0.7.45

World Radio hardware skins, with UNIT-07 as the first unofficial proof-of-concept.

- A data-driven skin renderer reads `radio-skins/<id>/skin.json` (chassis, sliced controls, normalized hitboxes, LCD palette). A new skin is a new folder plus a registry row.
- UNIT-07 mounts the live World Radio readout in the amber LCD, with a rotating CHANNEL SELECT knob, PWR rocker, and SCAN / PTT / MODE buttons sliced from the field-transceiver render.
- MODE cycles TUNE / VOL / BAND / MEM so the knob and LCD can change station, volume, band, or memory. Country and station pickers open inside the LCD.
- Header switcher `RACK | UNIT-07` is persisted in localStorage. Power off stops audio and dims the LCD. No idle animation loops.

## 0.7.44

Timer idle display and RUN keys.

- While the timer is idle at READY and untouched for 4 s, the readout dims and scrolls "OMAKARDECK TIMER · READY · PRESS START" as a looping 14-segment LCD ticker in the digits' style. The scroll is one CSS transform animation. With prefers-reduced-motion the text stands still on two centred lines.
- Any touch, key or focus inside the timer, or START, brings the full-brightness readout back at once.
- RUN keys: idle shows one wide START. Running splits it into PAUSE | RESET, paused into RESUME | RESET, and RESET returns to the single START. Key heights are unchanged from 0.7.43 and still match World Radio.

## 0.7.43

Timer keys match World Radio's key height on desktop.

- Removed the legacy 0.6.20 `30px` height floor on desktop timer controls (`.w-timer .kb`, `.tw-nbox`, `.tw-sw`), whose higher selector specificity overrode the newer `.twm .kb` key rules and kept desktop timer keys stretched to 30px.
- Timer keys now share World Radio's `1.5rem` / `1.65rem` key height scale, `6.5px` font floor, and `+0.5rem` hero key (`START`) height across Chromium, Firefox, and WebKit. Mobile timer touch targets are unchanged.

## 0.7.42

Markets tiles keep the ticker, the price, and the change.

- The summary grid follows the number of symbols on the board, from 1 to 20. It is no longer a fixed three or four rows. Each summary row stays tall enough for all three lines.
- On a short window, including full screen, that height comes from the four big cards. On a tall window the big cards stop growing, and the summary grid uses the room.
- In edit mode the remove button stays in the corner of a summary tile and no longer covers the ticker.

## 0.7.41

Keyless US stocks in the add-market picker, and 20 symbols on the board.

- Search lists ASST (Strive, Inc.), XBCI (NEOS Boosted Bitcoin High Income ETF), FBTC (Fidelity Wise Origin Bitcoin Fund), SATS (Strive 15.00% Series A Preferred), and STRK (Strategy 8.00% Series A Preferred). They price through the same Yahoo proxy as futures, with no data key. STRK is the preferred share. It is never the Kraken STRK/USD token.
- A short Yahoo history still returns the quote. SATS has about 41 daily rows, so the 200-day average and the 52-week range are left out. Tiles show a dash, or nothing, when a stat is missing.
- The board holds 20 symbols. Four big cards and 16 summary tiles still fit on the desktop board and the phone. The summary rows are a little tighter.

## 0.7.40

Futures margin warning clock and World Radio EQ live display.

- Futures margin warning clock: FUT strip shows day margin, amber warning from 1:15P PT, red final-minutes pulse 1:40-1:45P PT, overnight margin 1:45-2:00P PT, daily break, weekend and Sunday pre-open states. Cutoff follows the common retail schedule (day margin ends 15 min before the 5:00P ET close).
- World Radio EQ: stronger VOICE, CRISP, WARM, BASS, and HI-FI presets. The green screen shows the still preset curve and a live line that keeps that shape while it ripples with the post-EQ level of each band.
- Phone: long-press no longer opens the iOS Copy / Look Up / Translate menu or selection handles. Text and images cannot be selected or dragged. Scrolling, knobs, and taps are unchanged. Text fields and edit mode still select normally.

## 0.7.39

Phone layout fit and phone radio volume knob.

- Phone clock: the amber seconds stay clear of the temperature and sunrise/sunset. Sunrise times and the 24H toggle stay inside the clock frame, in 12-hour and 24-hour.
- World clocks: day labels fit inside the time box.
- Market tape: the change and the 1D label fit on narrow phones. The tape still swipes sideways.
- Phone radio: a drag that starts on the volume knob changes volume right away, with no hold and no highlight. The page scrolls only when the drag starts off the knob.

## 0.7.38

Phone LED ticker and desktop LED market bar sparklines.

- Phone ticker: a sparkline after the change when the quote has real history. GOLD and CRUDE use futures history. BTC, ETH, SOL, XRP, AAPL, NVDA, TSLA, and SPY use the markets tile once it is no longer an estimate. S&P 500, NASDAQ, and DXY have no chart.
- Desktop bar, wider than 760px: a sparkline after the 1D, 24H, or FUT tag for ES, NQ, GOLD, CRUDE, and BTC. S&P 500, NASDAQ, and DXY have no chart. Tape height is unchanged.
- Up is #2dff7a and down is #ff3b30, with a dashed baseline, a fade under the line, and sharp corners.

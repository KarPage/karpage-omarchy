// KarPage Labs SL-M5 Direct Drive Turntable (100% CSP style-src 'self' compliant)
import { clickEngage } from '../../click-engage.js';
import { fetchPlates, onShelf, setPlate } from '../../plates.js';
import armData from './arm-data.js';
import { createArmMotion, yawOf } from './arm-motion.js';
import { createArmSound } from './arm-sound.js';
import { createArmStage } from './arm-stage.js';
import { createControls } from './controls.js';
import controlsData from './controls-data.js';
import { createPlatterFront, smear } from './platter-front.js';
import { createStylusView } from './stylus-view.js';
import { createTopView } from './top-view.js';
import { createVfd } from './vfd.js';

const FRONT_H = 852.5;
const TOP_H = 1281;
const LEAD_IN_S = 0; // the music starts at touchdown, the same instant the stylus meets the groove in the close-up
const ARM_REGION = { front: [1480, -12, 2192, 1012], top: [880, 40, 2540, 2400] }; // plate pixels covered by each arm canvas

const IMPRINT = 'KARPAGE LABS';
const RECORDS = [
  { id: 'r1', themeKey: 'r1', videoId: 'ylXk1LBvIqU', rpm: 33, title: 'Miles Davis - So What (Audio) (Official Audio)', artist: 'MilesDavisVEVO', imprint: IMPRINT },
  { id: 'r2', themeKey: 'r2', videoId: 'll3CMgiUPuU', rpm: 33, title: 'John Coltrane - A Love Supreme [Full Album] (1965)', artist: 'Jazzaddict 98', imprint: IMPRINT },
  { id: 'r3', themeKey: 'r3', videoId: 'rFZHOHl-L8A', rpm: 33, title: 'lofi hip hop radio 📚 beats to relax/study to', artist: 'Lofi Girl', imprint: IMPRINT },
  { id: 'r4', themeKey: 'r4', videoId: 'n61ULEU7CO0', rpm: 45, title: 'Best of lofi hip hop 2021 ✨ [beats to relax/study to]', artist: 'Lofi Girl', imprint: IMPRINT },
  { id: 'r5', themeKey: 'r5', videoId: 'M5QY2_8704o', rpm: 33, title: 'Chillstep Music for Programming / Cyber / Coding', artist: 'Chill Music Lab', imprint: IMPRINT },
  { id: 'r6', themeKey: 'r6', videoId: '5qap5aO4i9A', rpm: 33, title: 'lofi hip hop radio - beats to relax/study to', artist: 'Lofi Girl', imprint: IMPRINT },
];

function parseYoutubeId(raw) {
  const s = String(raw || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1, 12);
    if (u.searchParams.get('v')) return u.searchParams.get('v').slice(0, 11);
    const m = u.pathname.match(/\/(embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
    if (m) return m[2];
  } catch { /* ignore */ }
  return null;
}

export function mountTurntableUnit(host, opts = {}) {
  const base = opts.base || '/stack/units/turntable/';
  const plateBase = base + 'plate/';
  const storageKey = opts.storageKey || 'kpstack-sl-m5-v1';
  const raf = opts.raf || requestAnimationFrame;
  const ctx = opts.audioContext || null;
  const inputNode = opts.inputNode || null;

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { saved = {}; }

  const state = {
    power: saved.power ?? false,
    playing: false,
    view: 'front',
    rpm: saved.rpm === 45 ? 45 : 33,
    pitch: typeof saved.pitch === 'number' ? Math.max(-8, Math.min(8, saved.pitch)) : 0,
    recordId: saved.recordId || RECORDS[0].id,
    records: [...RECORDS, ...(Array.isArray(saved.custom) ? saved.custom : [])],
    theme: opts.theme === 'night' ? 'night' : 'day',
    progress: 0,
    crateOpen: false,
  };

  function persist() {
    try {
      const custom = state.records.filter(r => !RECORDS.some(d => d.id === r.id));
      localStorage.setItem(storageKey, JSON.stringify({
        power: state.power,
        rpm: state.rpm,
        pitch: +state.pitch.toFixed(2),
        recordId: state.recordId,
        custom,
      }));
    } catch { /* private mode */ }
  }

  const curRecord = () => state.records.find(r => r.id === state.recordId) || state.records[0];

  async function refreshRecordMeta(rec) {
    if (!rec?.videoId) return;
    try {
      const r = await fetch('/api/stack/oembed?v=' + encodeURIComponent(rec.videoId));
      if (!r.ok) return;
      const d = await r.json();
      if (d.title) rec.title = String(d.title).slice(0, 120);
      if (d.author_name) rec.artist = String(d.author_name).slice(0, 80);
      rec.imprint = IMPRINT;
      persist();
      renderReadouts();
      if (state.crateOpen) renderCrate();
    } catch { /* keep the last known title */ }
  }
  function refreshCrateMeta() {
    for (const rec of state.records) refreshRecordMeta(rec);
  }

  const root = document.createElement('div');
  root.className = 'slm5' + (state.power ? '' : ' is-off');
  root.dataset.theme = state.theme;

  // a tube display in its machined frame: phosphor, its light on the frame, then the cover glass
  const display = view => `
      <div class="disp" data-disp="${view}" role="img" aria-label="">
        <canvas data-el="vfd-${view}"></canvas>
        <img class="disp-spill" data-plate="${plateBase}display-${view}-spill.webp" alt="" draggable="false">
        <img class="disp-glass day" data-plate="${plateBase}display-${view}-glass-day.webp" data-plate-light="day" alt="" draggable="false">
        <img class="disp-glass night" data-plate="${plateBase}display-${view}-glass-night.webp" data-plate-light="night" alt="" draggable="false">
      </div>`;

  // ZERO inline style="..." attributes anywhere in HTML (strict CSP style-src 'self')!
  root.innerHTML = `
    <div class="sl-view sl-front" aria-label="SL-M5 Front View">
      <img class="plate day" data-plate="${plateBase}front-day.webp" data-plate-light="day" alt="" draggable="false">
      <img class="plate night" data-plate="${plateBase}front-night.webp" data-plate-light="night" alt="" draggable="false">
      <div class="ctl-layer" data-ctl-layer="front" aria-hidden="true"></div>
      <canvas class="platter-front" data-el="platter-front" aria-hidden="true"></canvas>
      <div class="front-label-slot" aria-hidden="true">
        <div class="front-label-persp" data-el="persp">
          <div class="vinyl-label front-label" data-el="front-label" data-rec="r1">
            <div class="vl-imprint" data-el="fvl-imprint">KARPAGE LABS</div>
            <div class="vl-work">
              <div class="vl-title" data-el="fvl-title">Miles Davis - So What (Audio) (Official Audio)</div>
              <div class="vl-artist" data-el="fvl-artist">MilesDavisVEVO</div>
            </div>
            <div class="vl-meta" data-el="fvl-meta">33⅓ RPM · STEREO · SL-M5</div>
          </div>
          <div class="front-label-light"></div>
        </div>
      </div>
      <div class="spindle" aria-hidden="true"><i class="day"></i><i class="night"></i></div>
      <div class="strobe strobe-front" aria-hidden="true">
        <img class="strobe-pool" data-plate="${plateBase}strobe-front.webp" alt="" draggable="false">
        <img class="strobe-lamp" data-plate="${plateBase}strobe-lamp.webp" alt="" draggable="false">
      </div>
      <canvas class="arm-canvas arm-front" data-el="arm-front" aria-hidden="true"></canvas>
      <div class="stylus-view" data-el="stylus" aria-hidden="true"><canvas data-el="stylus-canvas" width="576" height="298"></canvas></div>
      <i class="led led-f-power" data-led="f-power"><b class="day"></b><b class="night"></b></i>
      <i class="led amber led-f-33" data-led="f-33"></i>
      <i class="led amber led-f-45" data-led="f-45"></i>

      ${display('front')}

      <button class="hw-btn f-power" data-control="power" aria-label="Power" aria-pressed="false" title="POWER · ON / OFF"></button>
      <button class="hw-btn f-start" data-control="start" aria-label="Start or Stop turntable" aria-pressed="false" title="START / STOP"></button>
      <button class="hw-btn f-rpm33" data-control="rpm33" aria-label="33 RPM" aria-pressed="true" title="33⅓ RPM"></button>
      <button class="hw-btn f-rpm45" data-control="rpm45" aria-label="45 RPM" aria-pressed="false" title="45 RPM"></button>
      <button class="hw-btn f-prev" data-control="prev" aria-label="Previous record" title="PREVIOUS RECORD"></button>
      <button class="hw-btn f-next" data-control="next" aria-label="Next record" title="NEXT RECORD"></button>
      <button class="hw-btn f-crate" data-control="crate" aria-label="Open record crate" aria-pressed="false" title="PICK RECORD"></button>
      <button class="hw-btn f-top" data-control="view-top" aria-label="Switch to Top-Down View" title="TOP-DOWN OVERHEAD VIEW"></button>
    </div>

    <dialog class="top-view" data-el="top-view" data-plates-wait tabindex="-1" aria-label="SL-M5 top view, full screen">
    <div class="backdrop day"></div><div class="backdrop night"></div>
    <div class="sl-view sl-top" data-el="top-stage">
      <div class="deck-shadow" aria-hidden="true"></div>
      <img class="plate day" data-plate="${plateBase}top-day.webp" data-plate-light="day" alt="" draggable="false">
      <img class="plate night" data-plate="${plateBase}top-night.webp" data-plate-light="night" alt="" draggable="false">
      <div class="ctl-layer" data-ctl-layer="top" aria-hidden="true"></div>

      <div class="platter-stage">
        <div class="platter-ring" data-el="ring">
          <img class="day" data-plate="${plateBase}platter-ring-day.webp" data-plate-light="day" alt="" draggable="false">
          <img class="night" data-plate="${plateBase}platter-ring-night.webp" data-plate-light="night" alt="" draggable="false">
          <div class="ring-spin" data-el="ring-spin">
            <img class="day" data-plate="${plateBase}platter-ring-day-spin.webp" data-plate-light="day" alt="" draggable="false">
            <img class="night" data-plate="${plateBase}platter-ring-night-spin.webp" data-plate-light="night" alt="" draggable="false">
          </div>
        </div>
      </div>

      <div class="record-shadow"></div>
      <div class="vinyl-wrap" data-el="vinyl">
        <img class="day" data-plate="${plateBase}vinyl-day.webp" data-plate-light="day" alt="" draggable="false">
        <img class="night" data-plate="${plateBase}vinyl-night.webp" data-plate-light="night" alt="" draggable="false">
        <div class="vinyl-label" data-el="label" data-rec="r1">
          <div class="vl-imprint" data-el="vl-imprint">KARPAGE LABS</div>
          <div class="vl-work">
            <div class="vl-title" data-el="vl-title">Miles Davis - So What (Audio) (Official Audio)</div>
            <div class="vl-artist" data-el="vl-artist">MilesDavisVEVO</div>
          </div>
          <div class="vl-meta" data-el="vl-meta">33⅓ RPM · STEREO · SL-M5</div>
        </div>
      </div>

      <div class="vinyl-sheen"></div>
      <img class="platter-sheen" data-el="sheen" data-plate="${plateBase}platter-sheen.webp" alt="" draggable="false">
      <div class="spindle-top" aria-hidden="true"><i></i></div>
      <div class="strobe strobe-top" aria-hidden="true">
        <img class="strobe-pool" data-plate="${plateBase}strobe-top.webp" alt="" draggable="false">
      </div>
      <img class="tower-lamp" data-el="tower" data-plate="${plateBase}strobe-tower.webp" alt="" draggable="false">
      <canvas class="arm-canvas arm-top" data-el="arm-top" aria-hidden="true"></canvas>

      <i class="led amber led-t-33" data-led="t-33"></i>
      <i class="led amber led-t-45" data-led="t-45"></i>
      <i class="led green led-t-zero" data-led="t-zero"></i>

      <div class="pitch-hit" data-el="pitch" data-press="fader" role="slider" tabindex="0" aria-label="Pitch control" aria-valuemin="-8" aria-valuemax="8" aria-valuenow="0" aria-valuetext="0.0%" title="PITCH ±8% · CLICK TO ENGAGE · DOUBLE-CLICK TO RESET">
        <button type="button" data-el="pitch-click" tabindex="-1" hidden></button>
      </div>

      ${display('top')}

      <button class="hw-btn t-power" data-control="power" aria-label="Power" aria-pressed="false" title="POWER · STROBE ON / OFF"></button>
      <button class="hw-btn t-start" data-control="start" aria-label="Start or Stop turntable" aria-pressed="false" title="START / STOP"></button>
      <button class="hw-btn t-rpm33" data-control="rpm33" aria-label="33 RPM" aria-pressed="true" title="33⅓ RPM"></button>
      <button class="hw-btn t-rpm45" data-control="rpm45" aria-label="45 RPM" aria-pressed="false" title="45 RPM"></button>

      <button class="hw-btn t-crate" data-control="crate" aria-label="Open record crate" aria-pressed="false" title="PICK RECORD"></button>
      <button class="hw-btn t-front" data-control="view-front" aria-label="Switch to Front View" title="RETURN TO FRONT VIEW · ESC"></button>
    </div>
    </dialog>

    <div class="crate" data-el="crate" hidden role="dialog" aria-label="Vinyl record crate">
      <div class="crate-hd">
        <b>SL-M5 VINYL CRATE · SELECT RECORD</b>
        <button class="crate-close" data-control="crate-close" type="button">CLOSE</button>
      </div>
      <div class="crate-list" data-el="crate-list"></div>
      <form class="crate-form" data-el="crate-form">
        <input type="text" data-el="crate-url" placeholder="PASTE YOUTUBE LINK TO PRESS CUSTOM VINYL" spellcheck="false" autocomplete="off">
        <button type="submit">PRESS</button>
      </form>
    </div>

    <div class="yt-host" data-el="yt"></div>
  `;
  host.append(root);
  root.querySelectorAll('[data-plate]').forEach(img => setPlate(img, img.dataset.plate, img.dataset.plateLight || ''));

  const q = s => root.querySelector(s);
  const qa = s => [...root.querySelectorAll(s)];

  let yt = null, ytReady = false, pendingPlay = false, loadedVideoId = null;
  function ensureYt() {
    if (yt || !window.YT?.Player) return;
    yt = new window.YT.Player(q('[data-el=yt]'), {
      events: {
        onReady() {
          ytReady = true;
          if (pendingPlay && musicOn && state.playing && state.power) loadAndPlay(curRecord());
        },
        onStateChange(e) {
          if (e.data === 0 && state.playing) stop();
        },
      },
    });
  }
  function loadAndPlay(rec) {
    ensureYt();
    if (!yt || !ytReady) { pendingPlay = true; return; }
    pendingPlay = false;
    if (loadedVideoId !== rec.videoId) {
      loadedVideoId = rec.videoId;
      yt.loadVideoById(rec.videoId);
    } else {
      yt.playVideo();
    }
  }

  let angle = 0;
  let speed = 0, rpmNow = 0;
  let lastT = performance.now();
  let runningRaf = false;
  let musicOn = false, musicIn = -1; // seconds of lead-in groove left before the programme starts

  /* Strobe lamp. Power-on: three soft flashes, then a dim steady idle glow. While the music is audible it pulses with the
     programme, the same beat-and-volume envelope the amp needles follow (the YouTube player gives no samples to read).
     Stopped: back to the idle glow. Power off: out. */
  const LAMP_IDLE = .42, LAMP_START = [[.10, 1], [.20, .30], [.10, 1], [.20, .30], [.10, 1], [.55, LAMP_IDLE]];
  const lampEls = [...qa('.strobe-pool'), ...qa('.strobe-lamp'), ...qa('.tower-lamp')];
  let lampWas = state.power, lampStart = -1, lampLevel = state.power ? LAMP_IDLE : 0, lampDance = 0, lampClock = 0, lampShown = '';
  function lampStep(dt) {
    if (state.power && !lampWas) lampStart = 0;
    if (!state.power) lampStart = -1;
    lampWas = state.power;
    let goal;
    if (!state.power) { goal = 0; lampDance = 0; }
    else if (lampStart >= 0) {
      lampStart += dt;
      let t = lampStart, v = LAMP_IDLE, from = 0;
      for (const [len, to] of LAMP_START) { if (t < len) { const x = t / len, e = x * x * (3 - 2 * x); v = from + (to - from) * e; break; } t -= len; from = to; }
      if (lampStart >= LAMP_START.reduce((a, [len]) => a + len, 0)) lampStart = -1;
      goal = v; lampDance = 0;
    } else {
      const dancing = musicOn && state.playing;
      lampDance += ((dancing ? 1 : 0) - lampDance) * Math.min(1, dt * (dancing ? 3 : 2.2));
      let pulse = 0;
      if (lampDance > .002) {
        const cur = yt?.getCurrentTime?.() || 0;
        lampClock = cur > 0 ? cur : lampClock + dt;
        const t = lampClock, beat = (1 - t * 1.45 % 1) ** 2.4; // about 87 beats a minute, a soft attack and decay
        const swell = .5 + .22 * Math.sin(t * .9) * Math.sin(t * .37) + .4 * beat + .1 * Math.sin(t * 7.3);
        pulse = Math.max(0, Math.min(1, (swell - .42) / .62));
      }
      goal = LAMP_IDLE + lampDance * (.16 + .42 * pulse);
    }
    lampLevel = lampStart >= 0 || !state.power ? goal : lampLevel + (goal - lampLevel) * Math.min(1, dt * 9);
    const pool = lampLevel.toFixed(3), lamp = Math.min(1, .18 + .82 * lampLevel).toFixed(3);
    if (pool + lamp + state.power !== lampShown) {
      lampShown = pool + lamp + state.power;
      for (const el of lampEls) el.style.opacity = !state.power ? '0' : el.classList.contains('strobe-pool') ? pool : lamp;
    }
  }
  const lampBusy = () => state.power && (lampStart >= 0 || lampDance > .002 || (musicOn && state.playing) || Math.abs(lampLevel - LAMP_IDLE) > .004);
  let nightMix = state.theme === 'night' ? 1 : 0;
  let step = 0, beat = 1 / 60, fitT = 0, watchdog = 0; // step: how far the platter turns in one frame, in radians. beat: the usual time between frames, so one uneven frame doesn't change the blur
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const place = (el, [x, y, w, h], [ox, oy] = [0, 0]) => Object.assign(el.style, { left: x - ox + 'px', top: y - oy + 'px', width: w + 'px', height: h + 'px' });
  const wake = () => ensureAnim();
  const controls = createControls(root, { plateBase, wake, still, onPower: on => setPower(on, true) });
  const vfd = {};
  for (const view of ['front', 'top']) {
    const { screen, bezel } = controlsData[view], box = q(`[data-disp=${view}]`);
    place(box, bezel);
    place(q(`[data-el=vfd-${view}]`), screen, bezel);
    vfd[view] = createVfd(q(`[data-el=vfd-${view}]`), view, { wake, still });
  }
  place(q('[data-el=tower]'), controlsData.top.tower);

  const topView = createTopView(q('[data-el=top-view]'), q('[data-el=top-stage]'), q('[data-el=crate]'), {
    still, onEscape: () => escape(), onGone: () => setView('front'),
  });

  const sound = createArmSound(ctx, inputNode);
  const afterPaint = promise => promise.then(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
  const platter = createPlatterFront(q('[data-el=platter-front]'), plateBase, afterPaint(onShelf(host)));
  const relabel = again => { platter.label(q('[data-el=front-label]'), again); if (platter.dirty) ensureAnim(); };
  platter.ready.then(() => { root.classList.toggle('has-platter', platter.live); relabel(); ensureAnim(); });
  new ResizeObserver(() => relabel()).observe(q('[data-el=front-label]')); // once the stylesheet is in
  document.fonts?.addEventListener?.('loadingdone', () => relabel(true)); // the lettering, once its typeface has arrived
  const stylus = createStylusView(q('[data-el=stylus]'), q('[data-el=stylus-canvas]'), plateBase);
  const revs = () => (state.rpm === 33 ? 1 : 1.35) * (1 + state.pitch / 100);
  const grooveAt = () => 1 + state.progress;
  const motion = createArmMotion({
    onEvent(type, time) {
      if (type === 'cue') sound.cue(time);
      else if (type === 'swing') sound.swing(time);
      else if (type === 'lower') { sound.lower(time); stylus.show(); }
      else if (type === 'contact') { sound.contact(revs()); if (LEAD_IN_S > 0) musicIn = LEAD_IN_S; else if (state.playing) startMusic(); }
      else if (type === 'unground') { sound.unground(time); haltMusic(); stylus.hide(); }
      else if (type === 'parked') sound.park();
    },
  });

  /* The arm is drawn in whichever view is showing; the other view's textures are only fetched when it is first opened. */
  const stages = {};
  let use; const inUse = new Promise(ok => { use = ok; }); // the rest of the arm's sweep waits for the first power-on
  function armStage(view = state.view) {
    if (stages[view]) return stages[view];
    const [x, y, w, h] = ARM_REGION[view], cv = q(`[data-el=arm-${view}]`);
    Object.assign(cv.style, { left: x / 2 + 'px', top: y / 2 + 'px', width: w / 2 + 'px', height: h / 2 + 'px' });
    const st = stages[view] = createArmStage(cv, { view, base, region: ARM_REGION[view] });
    afterPaint(onShelf(host)).then(() => st.need(yawOf(view, motion.u))).then(ensureAnim).then(() => inUse).then(() => st.rest()).then(ensureAnim);
    return st;
  }

  /* Seat the paper label on the record: the exact projection of a 100 mm disc lying on the platter. */
  {
    const { f, cx, cy, h } = armData.proj, X0 = -25.8, Y0 = 1275, Z = 30.1, S = 100 / 327.5, k = 1 / (2 * Y0);
    const m = [f * S * k, 0, 0, 0, -cx * S * k, -cy * S * k, 0, -S / Y0, 0, 0, 1, 0, (cx * Y0 + f * X0) * k, (cy * Y0 + f * (h - Z)) * k, 0, 1];
    q('[data-el=persp]').style.transform = `matrix3d(${m.map(v => v.toFixed(9)).join(',')})`;
  }

  function startMusic() {
    musicOn = true; musicIn = -1;
    sound.music();
    loadAndPlay(curRecord());
  }
  function haltMusic(reset = false) {
    const was = musicOn; musicOn = false; musicIn = -1; pendingPlay = false;
    if (was || reset) try { reset ? yt?.stopVideo?.() : yt?.pauseVideo?.(); } catch { /* player not ready */ }
  }

  function renderPitchCap() {
    controls.faderAt(state.pitch);
    const ph = q('[data-el=pitch]');
    ph.setAttribute('aria-valuenow', state.pitch.toFixed(1));
    ph.setAttribute('aria-valuetext', (state.pitch >= 0 ? '+' : '') + state.pitch.toFixed(1) + '%');
    q('[data-led=t-zero]').classList.toggle('on', state.power && Math.abs(state.pitch) < 0.15);
  }

  // video titles run long: the paper label drops bracketed notes and stops at a whole word
  const onPaper = title => {
    const s = title.replace(/[([][^)\]]*[)\]]?|\p{Extended_Pictographic}/gu, ' ').replace(/\s+/g, ' ').trim() || title;
    return s.length <= 23 ? s : s.slice(0, 23).replace(/[\s\-/]+\S*$/, '') + '…';
  };

  function renderLabel() {
    const rec = curRecord();
    const lbl = q('[data-el=label]');
    lbl.dataset.rec = rec.themeKey || 'custom';
    q('[data-el=vl-imprint]').textContent = rec.imprint;
    q('[data-el=vl-title]').textContent = onPaper(rec.title);
    q('[data-el=vl-artist]').textContent = rec.artist;
    q('[data-el=vl-meta]').textContent = (state.rpm === 45 ? '45 RPM' : '33⅓ RPM') + ' · STEREO · SL-M5';
    const fl = q('[data-el=front-label]');
    if (fl) {
      fl.dataset.rec = rec.themeKey || 'custom';
      q('[data-el=fvl-imprint]').textContent = rec.imprint;
      q('[data-el=fvl-title]').textContent = onPaper(rec.title);
      q('[data-el=fvl-artist]').textContent = rec.artist;
      q('[data-el=fvl-meta]').textContent = (state.rpm === 45 ? '45 RPM' : '33⅓ RPM') + ' · STEREO · SL-M5';
      relabel();
    }
  }

  /* Programme clock for the display. A normal video gives its own time and length. A live stream reports a clock of
     millions of seconds (current time almost equal to duration), which pinned the progress bar at full, so for those
     the display counts the time the record has been playing and reads LIVE instead of a remaining time. */
  let progElapsed = 0, progDuration = 0, progLive = false, levelClock = 0, level = [0, 0];
  const SIDE_S = 22 * 60;   // a live stream or a long mix plays as a record of 22-minute sides
  const LONG_S = 30 * 60;   // a programme longer than this is split into sides
  let wallAt = null;        // performance.now() of the last clock sample while the music was playing
  let side = 0, sideFlip = false, sideFrom = 0, sideTo = 0, sideT = 0, sideSwung = false;
  const SIDE_LIFT = .8, SIDE_SWING = 1.9, SIDE_LOWER = 1.3;
  const sided = () => progLive || progDuration > LONG_S;
  function resetClock() { progElapsed = 0; progDuration = 0; progLive = false; side = 0; sideFlip = false; wallAt = null; state.progress = 0; }
  function sampleClock() {
    if (!(musicOn && state.playing)) { wallAt = null; return; } // only time the music is actually playing counts
    // real wall time, not the clamped frame step, so the clock stays right when frames are slow or parked off screen
    const now = performance.now(), wall = wallAt === null ? 0 : Math.max(0, (now - wallAt) / 1000);
    wallAt = now;
    const dur = +(yt?.getDuration?.() ?? 0), cur = +(yt?.getCurrentTime?.() ?? 0);
    const LIVE_S = 24 * 3600; // a live stream's clock reads in the millions of seconds
    const liveClock = (Number.isFinite(cur) && cur > LIVE_S) || (Number.isFinite(dur) && dur > LIVE_S);
    const timed = Number.isFinite(dur) && dur > 10 && dur < LIVE_S;
    if (liveClock) {
      progLive = true; progDuration = 0; progElapsed += wall;
    } else {
      progLive = false;
      if (timed) progDuration = dur;
      if (Number.isFinite(cur) && cur > 0.05 && cur < LIVE_S) progElapsed = timed ? Math.min(cur, dur) : cur;
      else progElapsed += wall; // the player has not reported its time yet
    }
    levelClock = !liveClock && cur > 0 && cur < LIVE_S ? cur : levelClock + wall;
    if (sided()) {
      const k = Math.floor(progElapsed / SIDE_S);
      if (k > side && !sideFlip) startSideFlip(k);
      else if (k < side) side = k;
      const within = Math.max(0, progElapsed - side * SIDE_S);
      state.progress = sideFlip ? 1 : Math.min(1, within / SIDE_S);
    } else {
      side = 0;
      state.progress = progDuration > 0 ? Math.min(1, progElapsed / progDuration) : Math.min(1, progElapsed / SIDE_S);
    }
  }
  /* End of a side: the stylus lifts, the arm swings back out to the lead-in groove and sets down again for the next
     side, while the music plays on. The arm is moved directly, so none of the cueing sounds or music stops run. */
  function startSideFlip(k) {
    sideTo = k;
    if (still.matches || !motion.grounded) { side = k; return; }
    sideFlip = true; sideSwung = false; sideT = 0; sideFrom = motion.u;
  }
  const easeSide = x => x * x * x * (x * (x * 6 - 15) + 10);
  function stepSideFlip(dt) {
    if (!sideFlip) return;
    if (!state.playing || !state.power) { sideFlip = false; side = sideTo; return; }
    if (!motion.grounded && motion.phase !== 'playing') return; // the arm is busy elsewhere; wait
    sideT += dt;
    const t1 = SIDE_LIFT, t2 = t1 + SIDE_SWING, t3 = t2 + SIDE_LOWER;
    if (sideT < t1) { motion.pitch = 2.6 * easeSide(sideT / SIDE_LIFT); motion.u = sideFrom; }
    else if (sideT < t2) {
      motion.pitch = 2.6;
      motion.u = sideFrom + (1 - sideFrom) * easeSide((sideT - t1) / SIDE_SWING);
      if (!sideSwung && sideT - t1 > SIDE_SWING * .45) { sideSwung = true; side = sideTo; state.progress = 0; } // the side changes while the arm is in the air
    } else if (sideT < t3) { motion.u = 1; motion.pitch = 2.6 * (1 - easeSide((sideT - t2) / SIDE_LOWER)); }
    else { motion.u = 1; motion.pitch = 0; side = sideTo; sideFlip = false; state.progress = Math.min(1, Math.max(0, progElapsed - side * SIDE_S) / SIDE_S); }
  }
  function sampleLevel(dt) {
    // the same beat-and-swell envelope the amp needles and the strobe lamp follow (YouTube gives no samples)
    const on = musicOn && state.playing && state.power;
    const t = levelClock;
    const beat = (1 - t * 1.45 % 1) ** 2.4;
    const m = ph => .5 + .22 * Math.sin(t * .9 + ph) * Math.sin(t * .37) + .4 * beat + .1 * Math.sin(t * 7.3 + ph * 2);
    const goal = ph => on ? Math.max(0, Math.min(1, (m(ph) - .38) / .78)) : 0;
    for (const [i, ph] of [[0, 0], [1, 1.3]]) {
      const g = goal(ph);
      level[i] += (g - level[i]) * Math.min(1, dt * (g > level[i] ? 14 : 5));
    }
  }
  function displayMode() {
    if (!state.power) return 'off';
    const ph = motion.phase;
    if (state.playing) return ((ph === 'playing' || ph === 'settle') && musicOn) || (sideFlip && musicOn) ? 'playing' : 'cueing';
    if (ph !== 'rest') return 'returning';
    return progElapsed > 0 ? 'paused' : 'ready';
  }

  function renderVfd() {
    const rec = curRecord(), rpm = (state.rpm === 33 ? 33.333 : 45) * (1 + state.pitch / 100);
    const shown = speed > 0 ? rpmNow * speed : 0;
    const needle = Math.max(0, Math.min(1, motion.u - 1));
    const onSides = sided();
    const sideElapsed = onSides ? Math.max(0, progElapsed - side * SIDE_S) : progElapsed;
    const sideEnd = onSides ? Math.min(SIDE_S, progDuration > 0 ? progDuration - side * SIDE_S : SIDE_S) : 0;
    const s = {
      power: state.power, playing: state.playing, mode: displayMode(), recordId: rec.id,
      title: rec.title, artist: rec.artist, rpm, pitch: state.pitch, progress: state.progress,
      rpmShown: shown, locked: speed > .985 && state.playing, speed, angle,
      needle, elapsed: sideElapsed, duration: onSides ? 0 : progDuration, live: progLive, level,
      sides: onSides, side, sideLeft: onSides ? Math.max(0, sideEnd - sideElapsed) : 0, flipping: sideFlip,
    };
    vfd.front.set(s); vfd.top.set(s);
    root.dataset.display = [s.mode, shown.toFixed(1), progElapsed.toFixed(1), progDuration.toFixed(1), progLive ? 'live' : 'timed', state.progress.toFixed(3), needle.toFixed(3), level[0].toFixed(2), level[1].toFixed(2), 'S' + side + (sideFlip ? '*' : ''), sideElapsed.toFixed(1), onSides ? sideEnd.toFixed(0) : ''].join('|');
  }

  function renderReadouts() {
    if (state.power) use();
    const rec = curRecord();
    const effRpm = (state.rpm === 33 ? 33.333 : 45) * (1 + state.pitch / 100);
    const pStr = (state.pitch >= 0 ? '+' : '') + state.pitch.toFixed(1) + '%';
    const said = !state.power ? 'Display off' : `${state.playing ? 'Playing' : 'Ready'}, ${rec.title}, ${rec.artist}, ${effRpm.toFixed(1)} RPM, pitch ${pStr}`;
    for (const d of qa('[data-disp]')) if (d.getAttribute('aria-label') !== said) d.setAttribute('aria-label', said);
    renderVfd();
    controls.latch({ power: state.power, start: state.playing, rpm33: state.rpm === 33, rpm45: state.rpm === 45, crate: state.crateOpen });

    root.classList.toggle('is-off', !state.power);
    root.classList.toggle('is-playing', state.playing && state.power);
    root.classList.toggle('is-45', state.rpm === 45);

    q('[data-led=f-power]').classList.toggle('on', state.power);
    q('[data-led=f-33]').classList.toggle('on', state.power && state.rpm === 33);
    q('[data-led=f-45]').classList.toggle('on', state.power && state.rpm === 45);
    q('[data-led=t-33]').classList.toggle('on', state.power && state.rpm === 33);
    q('[data-led=t-45]').classList.toggle('on', state.power && state.rpm === 45);

    qa('[data-control=power]').forEach(b => b.setAttribute('aria-pressed', String(state.power)));
    qa('[data-control=start]').forEach(b => b.setAttribute('aria-pressed', String(state.playing)));
    qa('[data-control=rpm33]').forEach(b => b.setAttribute('aria-pressed', String(state.rpm === 33)));
    qa('[data-control=rpm45]').forEach(b => b.setAttribute('aria-pressed', String(state.rpm === 45)));
    qa('[data-control=crate]').forEach(b => b.setAttribute('aria-pressed', String(state.crateOpen)));

    renderLabel();
    renderPitchCap();
  }

  function renderCrate() {
    const list = q('[data-el=crate-list]');
    list.innerHTML = '';
    for (const r of state.records) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'crate-item' + (r.id === state.recordId ? ' is-cur' : '');
      const disc = document.createElement('span');
      disc.className = 'crate-disc';
      const dot = document.createElement('i');
      dot.dataset.rec = r.themeKey || 'custom';
      disc.append(dot);
      const meta = document.createElement('span');
      meta.className = 'crate-meta';
      const st = document.createElement('strong');
      st.textContent = r.title;
      const sm = document.createElement('small');
      sm.textContent = `${r.artist} · ${r.rpm} RPM`;
      meta.append(st, sm);
      btn.append(disc, meta);
      btn.onclick = () => {
        selectRecord(r.id, true);
        setCrate(false);
      };
      list.append(btn);
    }
  }

  function setCrate(open) {
    state.crateOpen = !!open;
    q('[data-el=crate]').hidden = !state.crateOpen;
    if (state.crateOpen) renderCrate();
    renderReadouts();
  }

  /* The front view never leaves the stack; the top view covers the screen. Neither changes the unit's size, so the stack has nothing to re-seat. */
  function setView(v) {
    const next = v === 'top' ? 'top' : 'front';
    if (state.view === next) return;
    setCrate(false);
    state.view = next;
    if (next === 'top') { fetchPlates(q('[data-el=top-view]')); stylus.hide(); topView.open(); } else topView.close(root);
    armStage(next).dirty = true;
    fitT = 0; drawn = '';
    renderReadouts();
    restart();
  }

  function setPower(on, byHand = false) {
    const next = !!on;
    let leave = false; // from the top view: the knob is seen turning first
    state.power = next;
    if (!next) {
      if (state.playing) stop(false);
      setCrate(false);
      if (byHand && state.view === 'top') leave = true;
      else setView('front');
    }
    persist();
    renderReadouts();
    if (leave) controls.seen('power', () => { if (!state.power) setView('front'); });
    ensureAnim();
  }

  function play() {
    if (!state.power) state.power = true;
    const fresh = !state.playing;
    state.playing = true;
    ensureYt();
    if (fresh || motion.grounded) cueRecord();
    persist();
    renderReadouts();
    ensureAnim();
    opts.onStateChange?.(getState());
  }

  function cueRecord() {
    if (musicOn) haltMusic();
    if (still.matches) { motion.jump(true, grooveAt()); sound.contact(revs()); startMusic(); return; }
    sound.warm();
    stylus.load();
    armStage().need(yawOf(state.view, grooveAt()));
    motion.cue(grooveAt());
  }

  function release(quick) {
    if (still.matches) { sound.silence(); motion.jump(false); haltMusic(); }
    else { if (!motion.grounded) haltMusic(); motion.home(quick); }
    stylus.hide();
  }

  function pause() {
    if (!state.playing) return;
    state.playing = false;
    release();
    renderReadouts();
    ensureAnim();
    opts.onStateChange?.(getState());
  }

  function stop(notify = true) {
    state.playing = false;
    release();
    haltMusic(true);
    resetClock();
    renderReadouts();
    ensureAnim();
    if (notify) opts.onStateChange?.(getState());
  }

  function selectRecord(id, autoPlay = false) {
    const rec = state.records.find(r => r.id === id);
    if (!rec) return;
    state.recordId = rec.id;
    state.rpm = rec.rpm === 45 ? 45 : 33;
    resetClock();
    loadedVideoId = null;
    persist();
    renderReadouts();
    if (autoPlay || state.playing) { haltMusic(); play(); }
  }

  function stepRecord(dir) {
    const i = state.records.findIndex(r => r.id === state.recordId);
    const next = state.records[(i + dir + state.records.length) % state.records.length];
    selectRecord(next.id, state.playing);
  }

  /** Everything that moves, advanced by dt seconds. Drawing is separate, so the arm still lands while scrolled out of view. */
  function advance(dt) {
    const turning = state.power && (state.playing || motion.grounded || motion.phase === 'lift');
    // a heavy platter under steady torque: about two seconds up to speed, three and a half to a stand
    if (turning) speed = Math.min(1, speed + dt * .75 * Math.min(1, (1 - speed) * 4 + .02));
    else speed = Math.max(0, speed - dt * .5 * Math.min(1, speed * 3 + .03));
    const effRpm = (state.rpm === 33 ? 33.333 : 45) * (1 + state.pitch / 100);
    rpmNow = speed ? rpmNow + (effRpm - rpmNow) * Math.min(1, dt * 3.5) : effRpm; // 33 to 45 takes a moment too
    angle = (angle + rpmNow * 6 * speed * dt) % 360;
    beat += (dt - beat) * .1;
    step = rpmNow * Math.PI / 30 * speed * beat;

    sampleClock();
    sampleLevel(dt);
    motion.hold = state.view in stages && !armStage().has(yawOf(state.view, grooveAt())) && holdFor > 0;
    if (motion.phase === 'swing') holdFor -= dt; else holdFor = 3;
    if (!sideFlip) motion.track(grooveAt());
    motion.step(dt, angle * Math.PI / 180);
    stepSideFlip(dt);
    if (musicIn > 0 && motion.grounded && state.playing && (musicIn -= dt) <= 0) startMusic();
  }
  let holdFor = 3;

  let handsBusy = false;
  function draw(now, dt) {
    handsBusy = controls.step(now);
    for (const v of Object.values(vfd)) handsBusy = v.step(dt) || handsBusy;
    const rot = `rotate(${angle.toFixed(2)}deg)`;
    if (speed > 0 || drawn !== rot) {
      drawn = rot;
      if (state.view === 'top' || topView.fading) {
        for (const el of ['vinyl', 'ring', 'sheen']) q(`[data-el=${el}]`).style.transform = rot;
        q('[data-el=ring-spin]').style.opacity = smear(step).toFixed(3);
      }
      q('[data-el=front-label]').style.transform = rot; // behind the top view too: it is seen through the fade
      const pin = -Math.round(angle / 7.5) % 24; // the spindle was traced through half a turn, which is all it takes to come round
      for (const i of qa('.spindle i')) i.style.backgroundPositionX = pin * 68 + 'px';
      q('.spindle-top i').style.backgroundPositionX = pin * 26 + 'px';
      platter.dirty = true;
    }
    const goal = state.theme === 'night' ? 1 : 0;
    if (nightMix !== goal) nightMix = goal > nightMix ? Math.min(goal, nightMix + dt / .28) : Math.max(goal, nightMix - dt / .28);
    const refit = now > fitT, pose = motion.u.toFixed(5) + motion.pitch.toFixed(4) + motion.sway.toFixed(4);
    if (refit) { fitT = now + 500; platter.fit(); }
    if (mixing !== nightMix) { mixing = nightMix; platter.dirty = true; }
    if (platter.dirty && (state.view === 'front' || topView.fading)) platter.draw(angle * Math.PI / 180, smear(step), nightMix);
    for (const view of topView.fading ? ['front', 'top'] : [state.view]) {
      const st = armStage(view);
      if (refit) st.fit();
      st.night = nightMix;
      if (st.dirty || pose !== st.pose) { st.pose = pose; st.draw(yawOf(view, motion.u) + motion.sway, motion.pitch); }
    }
    stylus.frame(dt, motion);
    lampStep(dt);
    if (state.power) renderVfd();
  }
  let drawn = '', mixing = -1;
  const restless = () => handsBusy || speed > 0 || motion.moving || state.playing || musicIn > 0 || stylus.visible || nightMix !== (state.theme === 'night' ? 1 : 0) || armStage().dirty || lampBusy() || (state.power && (vfd.front?.animating || vfd.top?.animating));

  let run = 0; // the loop that is current; one parked by the stack must not come back beside it
  function tick(id, now) {
    if (id !== run) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    advance(dt);
    draw(now, dt);
    if (restless()) frame(id);
    else { runningRaf = false; clearInterval(watchdog); watchdog = 0; }
  }

  // the stack parks the frames of a unit it cannot see; the full-screen view is always seen
  const frame = id => (state.view === 'top' ? requestAnimationFrame : raf)(now => tick(id, now));
  const restart = () => { runningRaf = false; ensureAnim(); };

  function ensureAnim() {
    if (runningRaf) return;
    runningRaf = true;
    lastT = performance.now();
    frame(++run);
    // off screen the stack parks our frames; keep the mechanism and the music on time without drawing
    watchdog ||= setInterval(() => {
      let late = (performance.now() - lastT) / 1000;
      if (late < .4) return;
      lastT = performance.now();
      for (late = Math.min(late, 5); late > 0; late -= .05) advance(Math.min(.05, late));
    }, 200);
  }
  addEventListener('resize', () => { fitT = 0; armStage().dirty = true; ensureAnim(); });

  function setRpm(r) { state.rpm = r; persist(); renderReadouts(); sound.rate(revs()); }

  root.addEventListener('click', e => {
    const btn = e.target.closest('[data-control]');
    if (!btn) return;
    const c = btn.dataset.control, slid = controls.slid();
    controls.tap(c);
    if (c === 'power') { if (!slid) setPower(!state.power, true); }
    else if (c === 'start') { if (state.playing) pause(); else play(); }
    else if (c === 'rpm33') setRpm(33);
    else if (c === 'rpm45') setRpm(45);
    else if (c === 'prev') stepRecord(-1);
    else if (c === 'next') stepRecord(1);
    else if (c === 'crate') setCrate(!state.crateOpen);
    else if (c === 'crate-close') setCrate(false);
    else if (c === 'view-top' || c === 'view-front') controls.seen(c, () => setView(c.slice(5)));
  });

  /* Esc presses a key: CRATE if the crate is open, else FRONT VIEW in the top view. */
  function escape() {
    if (state.crateOpen) {
      const key = q(state.view === 'top' ? '.t-crate' : '.f-crate');
      if (q('[data-el=crate]').contains(root.getRootNode().activeElement)) key.focus({ preventScroll: true }); // what had the focus is about to go
      key.click();
    } else if (state.view === 'top') q('.t-front').click();
  }
  const onKey = e => {
    if (e.key !== 'Escape' || e.defaultPrevented || !(state.crateOpen || state.view === 'top')) return;
    e.preventDefault(); escape();
  };
  root.addEventListener('keydown', onKey);
  addEventListener('keydown', onKey);
  for (const t of ['pointerenter', 'focus']) q('.f-top').addEventListener(t, () => { fetchPlates(q('[data-el=top-view]')); armStage('top'); }); // fetch its images while the hand is on the way

  q('[data-el=crate-form]').addEventListener('submit', e => {
    e.preventDefault();
    const inp = q('[data-el=crate-url]');
    const vid = parseYoutubeId(inp.value);
    if (!vid) { inp.placeholder = 'INVALID YOUTUBE LINK'; inp.value = ''; return; }
    const id = 'c-' + vid;
    if (!state.records.some(r => r.id === id)) {
      state.records.unshift({
        id, themeKey: 'custom', videoId: vid, rpm: 33,
        title: 'CUSTOM PRESSING', artist: 'YT · ' + vid.slice(0, 6).toUpperCase(), imprint: IMPRINT,
      });
    }
    inp.value = '';
    selectRecord(id, true);
    setCrate(false);
    refreshRecordMeta(state.records.find(r => r.id === id));
  });

  const pitchEl = q('[data-el=pitch]');
  let fine = state.pitch; // before rounding and the centre detent, so slow pointer moves add up
  const setPitch = v => {
    let n = fine = Math.max(-8, Math.min(8, v));
    if (Math.abs(n) < 0.12) n = 0;
    state.pitch = Math.round(n * 10) / 10;
    persist();
    renderReadouts();
    sound.rate(revs());
  };
  const pitchClick = () => q('[data-el=pitch-click]').click(); // a click on a button, so the stack's own click sound plays
  clickEngage(pitchEl, {
    engage() { fine = state.pitch; controls.latch({ fader: true }); pitchClick(); },
    release() { controls.latch({ fader: false }); pitchClick(); },
    hover(_dx, dy) { setPitch(fine + dy * 0.045); },
    wheel(dir) { setPitch(state.pitch - dir * 0.2); },
    reset() { controls.glide(); setPitch(0); },
  });
  let pDrag = null;
  pitchEl.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    pDrag = { y: e.clientY, v: state.pitch, id: e.pointerId, moved: false };
    pitchEl.setPointerCapture?.(e.pointerId);
  });
  pitchEl.addEventListener('pointermove', e => {
    if (!pDrag || e.pointerId !== pDrag.id || !e.buttons) return;
    const dy = e.clientY - pDrag.y;
    if (!pDrag.moved && Math.abs(dy) < 5) return;
    pDrag.moved = true;
    setPitch(pDrag.v + dy * 0.045);
  });
  const endDrag = () => { pDrag = null; };
  pitchEl.addEventListener('pointerup', endDrag);
  pitchEl.addEventListener('pointercancel', endDrag);
  pitchEl.addEventListener('keydown', e => {
    if (/^(Arrow(Up|Down)|0|Home)$/.test(e.key)) controls.glide();
    if (e.key === 'ArrowUp') { e.preventDefault(); setPitch(state.pitch - 0.2); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setPitch(state.pitch + 0.2); }
    else if (e.key === '0' || e.key === 'Home') { e.preventDefault(); setPitch(0); }
  });

  function getState() {
    return {
      power: state.power,
      playing: state.playing,
      view: state.view,
      rpm: state.rpm,
      pitch: state.pitch,
      record: curRecord(),
      theme: state.theme,
      progress: state.progress,
      phase: motion.phase, // rest, lift, swing, hover, lower, settle, playing, return, park
      audible: musicOn,    // true once the programme itself is playing, after the lead-in groove
    };
  }

  renderReadouts();
  renderCrate();
  refreshCrateMeta();
  controls.seat();
  ensureAnim();

  return {
    el: root,
    play,
    pause,
    stop,
    setPower,
    setView,
    setTheme(t) { state.theme = t === 'night' ? 'night' : 'day'; root.dataset.theme = state.theme; ensureAnim(); },
    getTheme: () => state.theme,
    getState,
    selectRecord,
    setPitch,
    frontHeight: FRONT_H,
    topHeight: TOP_H,
  };
}

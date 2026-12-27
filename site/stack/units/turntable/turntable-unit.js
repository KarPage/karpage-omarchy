// KarPage Labs SL-M5 Direct Drive Turntable (100% CSP style-src 'self' compliant)
import { clickEngage } from '../../click-engage.js';
import { setPlate } from '../../plates.js';

const FRONT_H = 893.5;
const TOP_H = 1281;
const PITCH_SLOT_H = 470.1;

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

  function playStylusCue(down) {
    if (!ctx || !inputNode) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(down ? 95 : 140, now);
      osc.frequency.exponentialRampToValueAtTime(down ? 38 : 62, now + 0.065);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(down ? 0.14 : 0.06, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      osc.connect(g);
      g.connect(inputNode);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch { /* ignore */ }
  }

  const root = document.createElement('div');
  root.className = 'slm5' + (state.power ? '' : ' is-off');
  root.dataset.theme = state.theme;

  // ZERO inline style="..." attributes anywhere in HTML (strict CSP style-src 'self')!
  root.innerHTML = `
    <div class="sl-view sl-front" aria-label="SL-M5 Front View">
      <img class="plate day front-rest" data-plate="${plateBase}front-day.webp" data-plate-light="day" alt="" draggable="false">
      <img class="plate night front-rest" data-plate="${plateBase}front-night.webp" data-plate-light="night" alt="" draggable="false">
      <img class="plate day front-play" data-plate="${plateBase}front-day-play.webp" data-plate-light="day" alt="" draggable="false">
      <img class="plate night front-play" data-plate="${plateBase}front-night-play.webp" data-plate-light="night" alt="" draggable="false">
      <div class="front-glint" aria-hidden="true"></div>
      <div class="front-label-slot" aria-hidden="true">
        <div class="front-label-persp">
          <div class="vinyl-label front-label" data-el="front-label" data-rec="r1">
            <div class="vl-imprint" data-el="fvl-imprint">KARPAGE LABS</div>
            <div>
              <div class="vl-title" data-el="fvl-title">Miles Davis - So What (Audio) (Official Audio)</div>
              <div class="vl-artist" data-el="fvl-artist">MilesDavisVEVO</div>
            </div>
            <div class="vl-meta" data-el="fvl-meta">33⅓ RPM · STEREO · SL-M5</div>
          </div>
        </div>
      </div>
      <i class="led led-f-power" data-led="f-power"></i>
      <i class="led amber led-f-33" data-led="f-33"></i>
      <i class="led amber led-f-45" data-led="f-45"></i>

      <div class="sl-disp">
        <div class="sl-disp-top">
          <span class="sl-disp-tag" data-el="f-status">■ READY · DIRECT DRIVE</span>
          <span class="sl-disp-rpm" data-el="f-rpm">33.3 RPM · +0.0%</span>
        </div>
        <div class="sl-disp-title" data-el="f-title">Miles Davis - So What (Audio) (Official Audio)</div>
        <div>
          <div class="sl-disp-sub">
            <span data-el="f-artist">MilesDavisVEVO</span>
            <span data-el="f-side">SIDE A · AUX OUT</span>
          </div>
          <div class="sl-disp-bar"><i data-el="f-bar"></i></div>
        </div>
      </div>

      <button class="hw-btn f-power" data-control="power" aria-label="Power" aria-pressed="false" title="POWER · ON / OFF"></button>
      <button class="hw-btn f-start" data-control="start" aria-label="Start or Stop turntable" aria-pressed="false" title="START / STOP"></button>
      <button class="hw-btn f-rpm33" data-control="rpm33" aria-label="33 RPM" aria-pressed="true" title="33⅓ RPM"></button>
      <button class="hw-btn f-rpm45" data-control="rpm45" aria-label="45 RPM" aria-pressed="false" title="45 RPM"></button>
      <button class="hw-btn f-prev" data-control="prev" aria-label="Previous record" title="PREVIOUS RECORD"></button>
      <button class="hw-btn f-next" data-control="next" aria-label="Next record" title="NEXT RECORD"></button>
      <button class="hw-btn f-crate" data-control="crate" aria-label="Open record crate" aria-pressed="false" title="PICK RECORD"></button>
      <button class="hw-btn f-top" data-control="view-top" aria-label="Switch to Top-Down View" title="TOP-DOWN OVERHEAD VIEW"></button>
    </div>

    <div class="sl-view sl-top" aria-label="SL-M5 Top-Down Overhead View">
      <img class="plate day" data-plate="${plateBase}top-day.webp" data-plate-light="day" alt="" draggable="false">
      <img class="plate night" data-plate="${plateBase}top-night.webp" data-plate-light="night" alt="" draggable="false">

      <div class="platter-stage">
        <div class="platter-ring" data-el="ring">
          <img class="day" data-plate="${plateBase}platter-ring-day.webp" data-plate-light="day" alt="" draggable="false">
          <img class="night" data-plate="${plateBase}platter-ring-night.webp" data-plate-light="night" alt="" draggable="false">
        </div>
      </div>

      <div class="vinyl-wrap" data-el="vinyl">
        <img class="day" data-plate="${plateBase}vinyl-day.webp" data-plate-light="day" alt="" draggable="false">
        <img class="night" data-plate="${plateBase}vinyl-night.webp" data-plate-light="night" alt="" draggable="false">
        <div class="vinyl-label" data-el="label" data-rec="r1">
          <div class="vl-imprint" data-el="vl-imprint">KARPAGE LABS</div>
          <div>
            <div class="vl-title" data-el="vl-title">Miles Davis - So What (Audio) (Official Audio)</div>
            <div class="vl-artist" data-el="vl-artist">MilesDavisVEVO</div>
          </div>
          <div class="vl-meta" data-el="vl-meta">33⅓ RPM · STEREO · SL-M5</div>
        </div>
      </div>

      <div class="vinyl-sheen"></div>
      <div class="strobe-beam"></div>

      <div class="arm-layer" data-el="arm">
        <img class="day" data-plate="${plateBase}arm-day.webp" data-plate-light="day" alt="" draggable="false">
        <img class="night" data-plate="${plateBase}arm-night.webp" data-plate-light="night" alt="" draggable="false">
      </div>

      <i class="led amber led-t-33" data-led="t-33"></i>
      <i class="led amber led-t-45" data-led="t-45"></i>
      <i class="led green led-t-zero" data-led="t-zero"></i>

      <div class="pitch-hit" data-el="pitch" role="slider" tabindex="0" aria-label="Pitch control" aria-valuemin="-8" aria-valuemax="8" aria-valuenow="0" aria-valuetext="0.0%" title="PITCH ±8% · CLICK TO ENGAGE · DOUBLE-CLICK TO RESET">
        <div class="pitch-cap" data-el="pitch-cap">
          <img class="day" data-plate="${plateBase}pitch-cap-day.webp" data-plate-light="day" alt="" draggable="false">
          <img class="night" data-plate="${plateBase}pitch-cap-night.webp" data-plate-light="night" alt="" draggable="false">
        </div>
      </div>

      <div class="top-disp">
        <span data-el="t-title">■ Miles Davis - So What (Audio) (Official Audio)</span>
        <span data-el="t-rpm">33.3 · +0.0%</span>
      </div>

      <button class="hw-btn t-power" data-control="power" aria-label="Power" aria-pressed="false" title="POWER · STROBE ON / OFF"></button>
      <button class="hw-btn t-start" data-control="start" aria-label="Start or Stop turntable" aria-pressed="false" title="START / STOP"></button>
      <button class="hw-btn t-rpm33" data-control="rpm33" aria-label="33 RPM" aria-pressed="true" title="33⅓ RPM"></button>
      <button class="hw-btn t-rpm45" data-control="rpm45" aria-label="45 RPM" aria-pressed="false" title="45 RPM"></button>

      <button class="top-key k-crate" data-control="crate" aria-label="Open record crate" title="PICK RECORD">
        <img class="day" data-plate="${plateBase}keycap-day.webp" data-plate-light="day" alt="" draggable="false">
        <img class="night" data-plate="${plateBase}keycap-night.webp" data-plate-light="night" alt="" draggable="false">
        <b>CRATE</b>
      </button>
      <button class="top-key k-front" data-control="view-front" aria-label="Switch to Front View" title="RETURN TO FRONT VIEW">
        <img class="day" data-plate="${plateBase}keycap-day.webp" data-plate-light="day" alt="" draggable="false">
        <img class="night" data-plate="${plateBase}keycap-night.webp" data-plate-light="night" alt="" draggable="false">
        <b>FRONT VIEW</b>
      </button>
    </div>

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
          if (pendingPlay && state.playing && state.power) loadAndPlay(curRecord());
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
  let speed = 0;
  let armAngle = 0;
  let armTarget = 0;
  let lastT = performance.now();
  let runningRaf = false;

  function renderPitchCap() {
    const cap = q('[data-el=pitch-cap]');
    const pad = 44;
    const t = (state.pitch + 8) / 16;
    const y = pad + t * (PITCH_SLOT_H - pad * 2);
    cap.style.top = y.toFixed(1) + 'px';
    const ph = q('[data-el=pitch]');
    ph.setAttribute('aria-valuenow', state.pitch.toFixed(1));
    ph.setAttribute('aria-valuetext', (state.pitch >= 0 ? '+' : '') + state.pitch.toFixed(1) + '%');
    q('[data-led=t-zero]').classList.toggle('on', state.power && Math.abs(state.pitch) < 0.15);
  }

  function renderLabel() {
    const rec = curRecord();
    const lbl = q('[data-el=label]');
    lbl.dataset.rec = rec.themeKey || 'custom';
    q('[data-el=vl-imprint]').textContent = rec.imprint;
    q('[data-el=vl-title]').textContent = rec.title;
    q('[data-el=vl-artist]').textContent = rec.artist;
    q('[data-el=vl-meta]').textContent = (state.rpm === 45 ? '45 RPM' : '33⅓ RPM') + ' · STEREO · SL-M5';
    const fl = q('[data-el=front-label]');
    if (fl) {
      fl.dataset.rec = rec.themeKey || 'custom';
      q('[data-el=fvl-imprint]').textContent = rec.imprint;
      q('[data-el=fvl-title]').textContent = rec.title;
      q('[data-el=fvl-artist]').textContent = rec.artist;
      q('[data-el=fvl-meta]').textContent = (state.rpm === 45 ? '45 RPM' : '33⅓ RPM') + ' · STEREO · SL-M5';
    }
  }

  function renderReadouts() {
    const rec = curRecord();
    const effRpm = (state.rpm === 33 ? 33.333 : 45) * (1 + state.pitch / 100);
    const pStr = (state.pitch >= 0 ? '+' : '') + state.pitch.toFixed(1) + '%';
    const status = !state.power ? 'POWER OFF' : state.playing ? '▶ PLAYING · DIRECT DRIVE' : '■ READY · DIRECT DRIVE';
    q('[data-el=f-status]').textContent = status;
    q('[data-el=f-rpm]').textContent = `${effRpm.toFixed(1)} RPM · ${pStr}`;
    q('[data-el=f-title]').textContent = rec.title;
    q('[data-el=f-artist]').textContent = rec.artist;
    q('[data-el=f-bar]').style.width = Math.round(state.progress * 100) + '%';
    q('[data-el=t-title]').textContent = (state.playing ? '▶ ' : '■ ') + rec.title;
    q('[data-el=t-rpm]').textContent = `${effRpm.toFixed(1)} · ${pStr}`;

    root.classList.toggle('is-off', !state.power);
    root.classList.toggle('is-playing', state.playing && state.power);
    root.classList.toggle('is-top', state.view === 'top');

    q('[data-led=f-power]').classList.toggle('on', state.power);
    q('[data-led=f-33]').classList.toggle('on', state.power && state.rpm === 33);
    q('[data-led=f-45]').classList.toggle('on', state.power && state.rpm === 45);
    q('[data-led=t-33]').classList.toggle('on', state.power && state.rpm === 33);
    q('[data-led=t-45]').classList.toggle('on', state.power && state.rpm === 45);

    qa('[data-control=power]').forEach(b => b.setAttribute('aria-pressed', String(state.power)));
    qa('[data-control=start]').forEach(b => {
      b.setAttribute('aria-pressed', String(state.playing));
      b.classList.toggle('is-active', state.playing);
    });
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

  function setView(v, notify = true) {
    const next = v === 'top' ? 'top' : 'front';
    if (state.view === next) return;
    state.view = next;
    renderReadouts();
    if (notify) opts.onViewChange?.(next, next === 'top' ? TOP_H : FRONT_H);
  }

  function setPower(on) {
    const next = !!on;
    state.power = next;
    if (!next) {
      if (state.playing) stop(false);
      setCrate(false);
      setView('front', true);
    }
    persist();
    renderReadouts();
    ensureAnim();
  }

  function play() {
    if (!state.power) state.power = true;
    const wasPlaying = state.playing;
    state.playing = true;
    if (!wasPlaying) playStylusCue(true);
    loadAndPlay(curRecord());
    if (state.view !== 'top') setView('top', true);
    persist();
    renderReadouts();
    ensureAnim();
    opts.onStateChange?.(getState());
  }

  function pause() {
    if (!state.playing) return;
    state.playing = false;
    playStylusCue(false);
    try { yt?.pauseVideo?.(); } catch { /* ignore */ }
    renderReadouts();
    ensureAnim();
    opts.onStateChange?.(getState());
  }

  function stop(notify = true) {
    state.playing = false;
    state.progress = 0;
    try { yt?.stopVideo?.(); } catch { /* ignore */ }
    renderReadouts();
    ensureAnim();
    if (notify) opts.onStateChange?.(getState());
  }

  function selectRecord(id, autoPlay = false) {
    const rec = state.records.find(r => r.id === id);
    if (!rec) return;
    state.recordId = rec.id;
    state.rpm = rec.rpm === 45 ? 45 : 33;
    state.progress = 0;
    loadedVideoId = null;
    persist();
    renderReadouts();
    if (autoPlay || state.playing) play();
  }

  function stepRecord(dir) {
    const i = state.records.findIndex(r => r.id === state.recordId);
    const next = state.records[(i + dir + state.records.length) % state.records.length];
    selectRecord(next.id, state.playing);
  }

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;

    const targetSpeed = (state.power && state.playing) ? 1 : 0;
    speed += (targetSpeed - speed) * Math.min(1, dt * (targetSpeed ? 5.5 : 4.2));
    if (Math.abs(speed - targetSpeed) < 0.001) speed = targetSpeed;

    if (speed > 0.0005) {
      const effRpm = (state.rpm === 33 ? 33.333 : 45) * (1 + state.pitch / 100);
      const degPerSec = (effRpm / 60) * 360 * speed;
      angle = (angle + degPerSec * dt) % 360;
      if (state.playing) {
        const dur = yt?.getDuration?.() || 0;
        const cur = yt?.getCurrentTime?.() || 0;
        if (dur > 10 && cur >= 0) state.progress = Math.min(1, cur / dur);
        else state.progress = (state.progress + dt / 240) % 1;
        q('[data-el=f-bar]').style.width = (state.progress * 100).toFixed(1) + '%';
      }
      const rot = `rotate(${angle.toFixed(2)}deg)`;
      q('[data-el=vinyl]').style.transform = rot;
      q('[data-el=ring]').style.transform = rot;
      const fl = q('[data-el=front-label]');
      if (fl) fl.style.transform = rot;
    }

    armTarget = (state.power && state.playing) ? (33 + state.progress * 19) : 0;
    const armDiff = armTarget - armAngle;
    armAngle += armDiff * Math.min(1, dt * 4.5);
    if (Math.abs(armDiff) < 0.02) armAngle = armTarget;
    const armEl = q('[data-el=arm]');
    armEl.style.transform = `rotate(${armAngle.toFixed(2)}deg)`;
    armEl.classList.toggle('is-lifted', Math.abs(armDiff) > 1.2);

    const moving = speed > 0.001 || Math.abs(armTarget - armAngle) > 0.02 || (state.power && state.playing);
    if (moving) raf(tick);
    else runningRaf = false;
  }

  function ensureAnim() {
    if (runningRaf) return;
    runningRaf = true;
    lastT = performance.now();
    raf(tick);
  }

  root.addEventListener('click', e => {
    const btn = e.target.closest('[data-control]');
    if (!btn) return;
    const c = btn.dataset.control;
    if (c === 'power') setPower(!state.power);
    else if (c === 'start') { if (state.playing) pause(); else play(); }
    else if (c === 'rpm33') { state.rpm = 33; persist(); renderReadouts(); }
    else if (c === 'rpm45') { state.rpm = 45; persist(); renderReadouts(); }
    else if (c === 'prev') stepRecord(-1);
    else if (c === 'next') stepRecord(1);
    else if (c === 'crate') setCrate(!state.crateOpen);
    else if (c === 'crate-close') setCrate(false);
    else if (c === 'view-top') setView('top', true);
    else if (c === 'view-front') setView('front', true);
  });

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
  const setPitch = v => {
    let n = Math.max(-8, Math.min(8, v));
    if (Math.abs(n) < 0.12) n = 0;
    state.pitch = Math.round(n * 10) / 10;
    persist();
    renderReadouts();
  };
  clickEngage(pitchEl, {
    hover(_dx, dy) { setPitch(state.pitch + dy * 0.045); },
    wheel(dir) { setPitch(state.pitch - dir * 0.2); },
    reset() { setPitch(0); },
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
    };
  }

  renderReadouts();
  renderCrate();
  refreshCrateMeta();

  return {
    el: root,
    play,
    pause,
    stop,
    setPower,
    setView,
    setTheme(t) { state.theme = t === 'night' ? 'night' : 'day'; root.dataset.theme = state.theme; },
    getTheme: () => state.theme,
    getState,
    selectRecord,
    setPitch,
    frontHeight: FRONT_H,
    topHeight: TOP_H,
  };
}

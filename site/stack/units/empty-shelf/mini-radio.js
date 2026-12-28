// The mini desk radio behind the brass screw. It is not a stack unit: it has its own small sound path, one station,
// a power key and a volume knob, and it only exists on an empty shelf.
import { clickEngage } from '../../click-engage.js';
import { STATIONS } from '../radio/worldradio-unit.js';
import { siteTime } from './sky.js';
import { plateUrl } from '../../plates.js';

const STATION = STATIONS.find(s => s.id === 'rsj');
const STEPS = 31, MAST = 8, KEEP = 'kpstack-mini';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const both = f => ['day', 'night'].map(f).join('');

/* ---------- sound ---------- */
let rig = null; // built on the first power-on, then kept: a media element can only be wired up once
function buildRig() {
  const ctx = window.KPStack.context, audio = new Audio(); audio.preload = 'none'; audio.crossOrigin = 'anonymous';
  const low = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 150, Q: .8 }), body = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 420, Q: .9, gain: 3 }), top = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 8200 }); // one small cone in a wooden box
  const gain = new GainNode(ctx, { gain: 0 }), meter = new AnalyserNode(ctx, { fftSize: 256, smoothingTimeConstant: .72 });
  new MediaElementAudioSourceNode(ctx, { mediaElement: audio }).connect(low).connect(body).connect(top).connect(meter); top.connect(gain).connect(ctx.destination);
  return { ctx, audio, gain, meter, bins: new Uint8Array(meter.frequencyBinCount) };
}
function knock(kind, level = 1) { // the radio's own footfalls and the ratchet of its mast
  const ctx = window.KPStack.context; if (ctx.state !== 'running') { ctx.resume(); if (ctx.state !== 'running') return; }
  const t = ctx.currentTime + .002, tone = (f0, f1, len, v) => { const o = new OscillatorNode(ctx, { frequency: f0 }), g = new GainNode(ctx, { gain: 0 }); g.gain.setValueAtTime(v * level, t); g.gain.exponentialRampToValueAtTime(.0004, t + len); o.frequency.exponentialRampToValueAtTime(f1, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len); };
  if (kind === 'thump') { tone(150, 62, .13, .3); tone(410, 240, .035, .09); }
  if (kind === 'ratchet') { tone(2900, 2100, .012, .06); tone(1250, 900, .018, .05); }
}

/* ---------- movement: hops sampled into one transform track, so the browser runs it on its own.
   The case is metal and wood, so it never squashes: it tips a little in the air and rocks once as it settles. */
const HOPS = [{ d: .36, h: 44 }, { d: .29, h: 24 }, { d: .19, h: 8 }]; // share of the time, height
const REST = .16;
function hop(p, from) { // p 0..1 -> where it is and how far it leans
  let t0 = 0, x0 = 0; const reach = [.46, .83, 1];
  for (let i = 0; i < HOPS.length; i++) {
    const { d, h } = HOPS[i];
    if (p < t0 + d) {
      const u = (p - t0) / d;
      return { x: from * (1 - x0 - (reach[i] - x0) * u), y: -h * 4 * u * (1 - u), r: (1.8 - i * .6) * Math.cos(u * Math.PI) };
    }
    t0 += d; x0 = reach[i];
  }
  const u = (p - t0) / REST, ease = Math.exp(-u * 4.2);
  return { x: 0, y: 0, r: -.5 * ease * Math.sin(u * 9) };
}
const track = (from, frames = 90) => Array.from({ length: frames + 1 }, (_, i) => hop(i / frames, from));

export function createMiniRadio(root, base) {
  let el = null, ui = null, on = false, out = false, vol = 11, run = 0, playing = false, blink = '', hold = 0;
  let retry = 0, tries = 0, raf = 0, drawn = 0, slip = 0, lastTime = '';
  try { const v = +JSON.parse(localStorage.getItem(KEEP))?.vol; if (v >= 0 && v < STEPS) vol = Math.round(v); } catch { /* first visit */ }

  /* ---------- the hardware ---------- */
  const files = ['day', 'night'].flatMap(t => ['off', 'on', 'shadow', 'mast', 'key', 'knob-off', 'knob-on'].map(n => `mini-${n}-${t}.webp`));
  let warmed = null;
  const warm = () => (warmed ||= Promise.all(files.map(f => { const i = new Image(); i.src = plateUrl(base + 'plate/' + f); return i.decode().catch(() => {}); })));
  function build() {
    el = document.createElement('div'); el.className = 'kpes-mini'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Mini desk radio');
    el.innerHTML = `<div class="mini-shadow">${both(t => `<i class="${t}"></i>`)}</div><div class="mini-travel"><div class="mini-lean">
      <div class="mini-mast">${both(t => `<i class="${t}"></i>`)}</div>
      ${both(t => `<div class="mini-skin ${t}"><i class="body off"></i><i class="body lit"></i><i class="cap off"></i><i class="cap lit"></i><i class="dip off"></i><i class="dip lit"></i></div>`)}
      <div class="mini-glass" aria-hidden="true"><b class="clock"><s>88:88</s><span></span></b><em class="ampm"></em><canvas class="bars" width="96" height="60"></canvas><p class="line"><span></span></p></div>
      <button type="button" class="mini-power" aria-pressed="false" aria-label="Mini radio power"></button>
      <div class="mini-knob" role="slider" tabindex="0" aria-label="Mini radio volume" aria-valuemin="0" aria-valuemax="${STEPS - 1}"></div>
    </div></div>`;
    const q = s => el.querySelector(s);
    ui = { travel: q('.mini-travel'), shadow: q('.mini-shadow'), mast: q('.mini-mast'), glass: q('.mini-glass'), clock: q('.clock span'), ampm: q('.ampm'), bars: q('.bars').getContext('2d'), words: q('.line span'), power: q('.mini-power'), knob: q('.mini-knob') };
    root.append(el); wirePower(ui.power); wireKnob(ui.knob); setMast(0); setVol(vol, true); say('');
  }
  const setMast = i => el.style.setProperty('--mast', clamp(Math.round(i), 0, MAST - 1));

  /* ---------- controls ---------- */
  function wirePower(key) {
    let since = 0;
    const down = () => { since = performance.now(); el.classList.add('is-down'); }, up = () => { const me = el; setTimeout(() => me?.classList.remove('is-down'), Math.max(0, 110 - (performance.now() - since))); };
    key.addEventListener('pointerdown', e => { if (e.button === 0) down(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) key.addEventListener(t, up);
    key.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) down(); });
    key.addEventListener('keyup', up);
    key.addEventListener('click', () => power(!on));
  }
  function wireKnob(knob) {
    const move = px => { slip += px; const n = Math.trunc(slip / 7); if (n) { slip -= n * 7; setVol(vol + n); } };
    let grab = null;
    clickEngage(knob, { hover: (dx, dy) => move(dx - dy), wheel: dir => setVol(vol + dir), engage: () => { slip = 0; }, release: () => { slip = 0; } });
    knob.addEventListener('pointerdown', e => { if (e.button === 0) { grab = { x: e.clientX, y: e.clientY }; slip = 0; knob.setPointerCapture(e.pointerId); } });
    knob.addEventListener('pointermove', e => { if (!grab || !e.buttons) return; move(e.clientX - grab.x - (e.clientY - grab.y)); grab = { x: e.clientX, y: e.clientY }; });
    for (const t of ['pointerup', 'pointercancel']) knob.addEventListener(t, () => { grab = null; });
    knob.addEventListener('keydown', e => {
      const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5, Home: -99, End: 99 }[e.key];
      if (by) { e.preventDefault(); e.stopPropagation(); setVol(vol + by); }
    });
  }
  function setVol(v, quiet) {
    vol = clamp(v, 0, STEPS - 1);
    el.style.setProperty('--col', vol % 8); el.style.setProperty('--row', Math.floor(vol / 8));
    ui.knob.setAttribute('aria-valuenow', vol); ui.knob.setAttribute('aria-valuetext', `Volume ${vol} of ${STEPS - 1}`);
    if (quiet) return;
    try { localStorage.setItem(KEEP, JSON.stringify({ vol })); } catch { /* private mode */ }
    level(.03);
    if (on) { say('VOL ' + String(vol).padStart(2, '0')); clearTimeout(hold); hold = setTimeout(status, 1100); }
  }
  const level = tau => rig?.gain.gain.setTargetAtTime(on ? 1.15 * (vol / (STEPS - 1)) ** 1.7 : 0, rig.ctx.currentTime, tau);

  /* ---------- station ---------- */
  function power(next) {
    if (on === next) return;
    on = next; tries = 0; playing = false;
    el.classList.toggle('is-on', on); ui.power.setAttribute('aria-pressed', String(on));
    clearTimeout(retry); clearTimeout(hold);
    if (on) { rig ||= buildRig(); listen(true); rig.ctx.resume(); tune(); raf = requestAnimationFrame(meter); }
    else { listen(false); level(.012); setTimeout(() => { if (!on) silence(); }, 90); cancelAnimationFrame(raf); say(''); }
  }
  function silence() { rig.audio.pause(); rig.audio.removeAttribute('src'); rig.audio.load(); }
  function tune() {
    if (!on) return;
    clearTimeout(retry); playing = false; status();
    rig.audio.src = STATION.url; // straight from the station, like the ST-M5
    rig.audio.play().catch(() => {});
    retry = setTimeout(lost, 12000);
  }
  function lost() { // a dropped stream is picked up again; one that never starts is retried ever more slowly
    if (!on) return;
    clearTimeout(retry);
    if (playing) tries = 0; else tries++;
    playing = false; status(); retry = setTimeout(tune, tries < 3 ? 250 : Math.min(15000, 1500 * tries));
  }
  const heard = () => { if (!on) return; clearTimeout(retry); playing = true; level(.12); status(); };
  const stalled = () => { if (!on || !playing) return; clearTimeout(retry); retry = setTimeout(lost, 9000); };
  const other = e => { if (e.detail?.start) power(false); }; // something on the console was started: the little one gives way
  function listen(yes) {
    const f = yes ? 'addEventListener' : 'removeEventListener';
    rig.audio[f]('playing', heard); rig.audio[f]('ended', lost); rig.audio[f]('error', lost); rig.audio[f]('waiting', stalled); window[f]('stack:select', other);
  }

  /* ---------- the display ---------- */
  function say(words) {
    if (ui.words.dataset.text === words) return;
    ui.words.dataset.text = words; ui.words.textContent = words.replaceAll(' ', '!'); // DSEG14 sets "!" as a full blank cell
  }
  const status = () => { if (el) say(!on ? '' : playing ? STATION.name : tries > 2 ? 'NO SIGNAL' : 'TUNING'); };
  function meter(ms) {
    raf = requestAnimationFrame(meter); if (ms - drawn < 45 || !ui) return; drawn = ms;
    const g = ui.bars; g.clearRect(0, 0, 96, 60); g.fillStyle = getComputedStyle(ui.glass).color;
    if (playing) rig.meter.getByteFrequencyData(rig.bins);
    for (let i = 0; i < 7; i++) { const a = Math.floor(1.6 ** i), n = playing ? Math.max(...rig.bins.subarray(a, a + i + 2)) / 255 : 0, lit = Math.round(n * 9); for (let k = 0; k < 9; k++) { g.globalAlpha = k < Math.max(1, lit) ? 1 : .09; g.fillRect(i * 14, 54 - k * 6.6, 10, 4); } }
    g.globalAlpha = 1;
  }
  function tick(now) {
    if (!el) return;
    const t = siteTime(now), s = blink || `${String(t.h % 12 || 12).padStart(2, '!')}:${String(t.m).padStart(2, '0')}`;
    if (s !== lastTime) { lastTime = s; ui.clock.textContent = s; } ui.ampm.textContent = blink ? '' : t.h < 12 ? 'AM' : 'PM';
  }

  /* ---------- coming and going ---------- */
  function play(from, back, ms) {
    const p = track(from); if (back) p.reverse();
    const o = { duration: ms, fill: 'both', easing: 'linear' };
    ui.shadow.animate(p.map(f => ({ transform: `translateX(${f.x.toFixed(1)}px) scale(${(1 + f.y / 420).toFixed(3)})`, opacity: (1 + f.y / 130).toFixed(3) })), o);
    return ui.travel.animate(p.map(f => ({ transform: `translate(${f.x.toFixed(1)}px,${f.y.toFixed(1)}px) rotate(${(back ? -f.r : f.r).toFixed(2)}deg)` })), o).finished.catch(() => {});
  }
  const offstage = () => { const r = document.getElementById('stage').getBoundingClientRect(), k = r.width / 1920; return clamp((innerWidth - r.left) / k - 1470, 460, 1300); }; // from just past the edge of the window
  async function enter() {
    const me = ++run; warm();
    if (!el) build();
    blink = '!!:!!'; tick(new Date());
    await Promise.race([warmed, wait(2500)]); if (me !== run) return;
    el.classList.add('is-here');
    if (!still.matches) {
      const ms = 1320; let at = 0; HOPS.forEach((h, i) => { at += h.d; setTimeout(() => me === run && knock('thump', [1, .7, .4][i]), at * ms - 12); });
      await play(offstage(), false, ms); if (me !== run) return;
      for (let i = 1; i < MAST; i++) { setMast(i); if (i % 2) knock('ratchet'); await wait(38); if (me !== run) return; }
      ui.mast.animate([2.6, -1.9, 1.2, -.7, .3, 0].map(a => ({ transform: `rotate(${a}deg)` })), { duration: 620, easing: 'ease-out' });
      for (const s of ['12:00', '!!:!!', '12:00', '!!:!!']) { blink = s; tick(new Date()); await wait(230); if (me !== run) return; }
    }
    setMast(MAST - 1); blink = ''; tick(new Date());
  }
  async function leave() {
    const me = ++run; power(false);
    if (!still.matches) {
      for (let i = MAST - 2; i >= 0; i--) { setMast(i); if (i % 2) knock('ratchet', .7); await wait(26); if (me !== run) return; }
      const ms = 900; [.18, .46, .7].forEach((a, i) => setTimeout(() => me === run && knock('thump', [.35, .5, .3][i]), a * ms));
      await play(offstage(), true, ms); if (me !== run) return;
    }
    drop();
  }
  function drop() { run++; clearTimeout(hold); el?.remove(); el = ui = null; lastTime = ''; }
  return {
    warm, tick,
    toggle() { out = !out; if (out) enter(); else leave(); return out; },
    stop() { out = false; run++; if (on) power(false); clearTimeout(hold); }, // the frame fades out and takes the radio with it
  };
}

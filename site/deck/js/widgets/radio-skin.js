// Data-driven KP Radio hardware skins. A skin is a folder: chassis + sliced knobs/switches + skin.json.
// The renderer never branches on skin id; a new unit is a new folder plus a registry row.
import { h, clamp } from '../util.js';
import { wxGet, wxNeed, wxSub, wxKind } from '../wx.js';
import { mountBoot } from './radio-boot.js';
import { kpMark } from './kp-mark.js';

const ROOT = new URL('../../radio-skins/', import.meta.url);
const SOFT = {
  stations: ['Stations', 'STN'], favs: ['Favs', 'FAV'], country: ['Country', 'CTY'], skin: ['Skin', 'SKN'],
  link: ['Link', 'URL'], pins: ['Pins', 'PIN'], mode: ['Mode', 'MOD']
};
const SKIN_SUB = {
  rack: 'DECK MODULE',
  'unit-07': 'OLIVE FIELD',
  'unit-08': 'TITANIUM HI-FI',
  'unit-09': "NAVAL'S 1943 WILLYS"
};
export function skinSubtitle(skin) {
  if (!skin) return '';
  const raw = skin.sub || skin.subtitle || SKIN_SUB[skin.id] || '';
  return String(raw).toUpperCase();
}
const MODES = ['TUNE', 'VOL', 'BAND', 'MEM'];
const LABEL = {
  volume: 'Volume', tune: 'Tune', power: 'Power', play: 'Play', stop: 'Stop',
  prev: 'Previous station', next: 'Next station', station: 'Station', mode: 'Mode', country: 'Country',
  skin: 'Choose a skin', shuffle: 'Shuffle station', mute: 'Mute', viz: 'Cycle grille visualizer'
};

export const skinRoot = ROOT;
const SKIN_V = '0780';
const skinUrl = path => '/deck/radio-skins/' + path + '?v=' + SKIN_V;
export const loadRegistry = () => fetch(skinUrl('skins.json'), { cache: 'no-cache' }).then(r => r.json());
export async function loadSkin(id) {
  const man = await fetch(skinUrl(id + '/skin.json'), { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('skin'); return r.json(); });
  man.base = new URL('/deck/radio-skins/' + id + '/', location.origin);
  return man;
}

const asset = (man, name) => skinUrl(man.id + '/' + name);
const pct = v => ((v <= 1 ? v * 100 : v) + '%');
const place = (el, box) => {
  el.style.left = pct(box.x);
  el.style.top = pct(box.y);
  el.style.width = pct(box.w);
  el.style.height = pct(box.h);
};
const ang = (t) => -135 + clamp(t, 0, 1) * 270;
const arcPoint = (deg, r) => {
  const a = deg * Math.PI / 180;
  return [50 + r * Math.sin(a), 50 - r * Math.cos(a)];
};
const volumeArcPath = (t, r) => {
  const span = clamp(t, 0, 1) * 270;
  if (span < 0.4) return '';
  const a0 = -135, a1 = -135 + span;
  const [x0, y0] = arcPoint(a0, r);
  const [x1, y1] = arcPoint(a1, r);
  return 'M' + x0.toFixed(2) + ' ' + y0.toFixed(2) + 'A' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 ' + (span > 180 ? 1 : 0) + ' 1 ' + x1.toFixed(2) + ' ' + y1.toFixed(2);
};

function knobTurn(spec, state) {
  if (spec.action === 'volume') return state.vol / 100;
  const n = state.n || 1;
  return n > 1 ? state.idx / (n - 1) : 0;
}

const inkOf = el => getComputedStyle(el).getPropertyValue('--lcd-ink').trim() || '#1a0c02';

function fitCanvas(canvas) {
  const box = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(box.width * dpr));
  const hgt = Math.max(1, Math.round(box.height * dpr));
  if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  return { w, h: hgt, dpr };
}

const hair = (ctx, x1, y1, x2, y2) => {
  ctx.beginPath();
  ctx.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
  ctx.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5);
  ctx.stroke();
};
const scopeFont = (dpr, px) => '600 ' + Math.max(7, Math.round(px * dpr)) + 'px "IBM Plex Mono", ui-monospace, monospace';
const levelDb = v => v <= 0.001 ? -48 : Math.max(-48, Math.round(20 * Math.log10(v)));
const liveOn = state => state.powered && (state.status === 'live' || state.status === 'buffering');

function bandLevel(freq, i, n) {
  if (!freq?.length) return 0;
  const a = Math.floor(Math.pow(i / n, 1.35) * freq.length * 0.72);
  const b = Math.max(a + 1, Math.floor(Math.pow((i + 1) / n, 1.35) * freq.length * 0.72));
  let peak = 0;
  for (let k = a; k < b && k < freq.length; k++) if (freq[k] > peak) peak = freq[k];
  return clamp(Math.pow(peak / 255, 0.58) * 1.55, 0, 1);
}

function fallbackBand(i, n, t, level) {
  const x = i / Math.max(1, n - 1);
  const bass = Math.exp(-Math.pow((x - 0.1) / 0.2, 2));
  const mid = Math.exp(-Math.pow((x - 0.4) / 0.22, 2));
  const air = Math.exp(-Math.pow((x - 0.76) / 0.16, 2)) * 0.58;
  const motion = 0.62 + 0.38 * Math.abs(Math.sin(t * (0.72 + i * 0.09) + i * 0.83));
  const beat = 0.08 * Math.pow(Math.max(0, Math.sin(t * 1.35)), 5) * (1 - x * 0.7);
  return clamp(level * (0.36 + 1.02 * (bass * 1.05 + mid * 0.9 + air) * motion + beat), 0.16, 0.94);
}

function splitClock(raw) {
  const m = /^(.*?)(?:\s+([AP]M))?$/i.exec(String(raw || '').trim());
  return { hm: (m?.[1] || raw || '--:--').replace(/\s+/g, ''), ap: (m?.[2] || '').toUpperCase() };
}

// UNIT-09 uses the same DSEG7 + ghost + square-colon craft as 01 LOCAL CLOCK.
function segHm(str) {
  const raw = String(str || '--:--');
  const i = raw.indexOf(':');
  if (i < 0) return [document.createTextNode(raw)];
  return [document.createTextNode(raw.slice(0, i)), h('span', { class: 'colon' }, ':'), document.createTextNode(raw.slice(i + 1))];
}

function paintSeg7(host, hm) {
  const time = String(hm || '--:--').replace(/\s+/g, '');
  host.classList.add('dseg', 'seg7');
  let ghost = host.querySelector(':scope > .ghost');
  let live = host.querySelector(':scope > .live');
  if (!ghost || !live) {
    host.replaceChildren(
      h('span', { class: 'ghost', 'aria-hidden': 'true' }),
      h('span', { class: 'live' })
    );
    ghost = host.querySelector(':scope > .ghost');
    live = host.querySelector(':scope > .live');
  }
  const g = time.replace(/\d/g, '8');
  if (ghost.dataset.g !== g) {
    ghost.dataset.g = g;
    ghost.replaceChildren(...segHm(g));
  }
  if (live.dataset.t !== time) {
    live.dataset.t = time;
    live.replaceChildren(...segHm(time));
  }
}

function signalBars(state, meter) {
  if (!state.powered) return 0;
  if (state.status === 'error') return 1;
  if (state.status === 'live' || state.status === 'buffering') {
    const lv = Math.max(0.12, meter?.level || state.level || 0.28);
    return clamp(Math.round(1 + lv * 4.2), 2, 5);
  }
  if (state.status === 'paused') return 2;
  return 1;
}

function quantizeFlag(data, face) {
  const px = data.data;
  const step = face === 'vfd' ? 28 : 32;
  for (let i = 0; i < px.length; i += 4) {
    px[i] = Math.round(px[i] / step) * step;
    px[i + 1] = Math.round(px[i + 1] / step) * step;
    px[i + 2] = Math.round(px[i + 2] / step) * step;
  }
}

function paintGlassFlag(canvas, src) {
  if (!canvas || !src) return;
  const img = paintGlassFlag._img || (paintGlassFlag._img = new Image());
  const draw = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height || !img.naturalWidth) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(box.width * dpr));
    const hgt = Math.max(1, Math.round(box.height * dpr));
    if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, w, hgt);
    ctx.drawImage(img, 0, 0, w, hgt);
  };
  if (img.dataset.src !== src) {
    img.dataset.src = src;
    img.onload = draw;
    img.onerror = () => { canvas.closest('.hw-flagbtn')?.setAttribute('hidden', ''); };
    img.src = src;
    return;
  }
  if (img.complete) draw();
}

function paintLcdFlag(canvas, src, face) {
  if (face === 'glass') { paintGlassFlag(canvas, src); return; }
  if (!canvas || !src) return;
  const img = paintLcdFlag._img || (paintLcdFlag._img = new Image());
  const draw = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height || !img.naturalWidth) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(box.width * dpr));
    const hgt = Math.max(1, Math.round(box.height * dpr));
    if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
    const ctx = canvas.getContext('2d');
    const cols = face === 'vfd' ? 24 : 20;
    const rows = face === 'vfd' ? 16 : 13;
    const tmp = paintLcdFlag._tmp || (paintLcdFlag._tmp = document.createElement('canvas'));
    tmp.width = cols; tmp.height = rows;
    const t = tmp.getContext('2d', { willReadFrequently: true });
    t.imageSmoothingEnabled = true;
    t.clearRect(0, 0, cols, rows);
    t.drawImage(img, 0, 0, cols, rows);
    const pix = t.getImageData(0, 0, cols, rows);
    quantizeFlag(pix, face);
    t.putImageData(pix, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, hgt);
    ctx.drawImage(tmp, 0, 0, w, hgt);
    const step = Math.max(2, Math.round(dpr * (face === 'vfd' ? 1.55 : 1.35)));
    ctx.fillStyle = face === 'vfd' ? 'rgba(4, 14, 22, .34)' : 'rgba(26, 12, 2, .26)';
    for (let y = 0; y < hgt; y += step) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += step) ctx.fillRect(x, 0, 1, hgt);
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = face === 'vfd' ? 'rgba(90, 210, 255, .42)' : 'rgba(255, 176, 64, .38)';
    ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = face === 'vfd' ? 'rgba(154, 238, 255, .55)' : 'rgba(26, 12, 2, .7)';
    ctx.lineWidth = Math.max(1, dpr);
    ctx.strokeRect(0.5, 0.5, w - 1, hgt - 1);
  };
  if (img.dataset.src !== src) {
    img.dataset.src = src;
    img.onload = draw;
    img.onerror = () => { canvas.closest('.hw-flagbtn')?.setAttribute('hidden', ''); };
    img.src = src;
    return;
  }
  if (img.complete) draw();
}

function drawSpectrum(canvas, state, meter, peaks) {
  const { w, h, dpr } = fitCanvas(canvas);
  const ctx = canvas.getContext('2d');
  const ink = inkOf(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';

  const live = liveOn(state);
  const t = performance.now() / 1000;
  const level = live ? Math.max(0.08, meter?.level || state.level || 0.2) : 0;
  peaks.db = live ? levelDb(level) : -48;
  const compact = h < 34 * dpr;
  const head = compact ? Math.max(2 * dpr, Math.round(h * 0.06)) : Math.max(9 * dpr, Math.round(h * 0.2));
  const foot = compact ? Math.max(2 * dpr, Math.round(h * 0.06)) : Math.max(8 * dpr, Math.round(h * 0.16));
  const left = compact ? Math.max(2 * dpr, Math.round(w * 0.02)) : Math.max(11 * dpr, Math.round(w * 0.07));
  const plotX = left;
  const plotY = head;
  const plotW = w - left - dpr;
  const plotH = Math.max(8, h - head - foot);
  const bands = w > 280 * dpr ? 20 : 16;
  const rows = plotH > 36 * dpr ? 12 : 9;
  const gap = Math.max(1, Math.round(dpr * 0.7));
  const bw = Math.max(1, (plotW - gap * (bands + 1)) / bands);

  if (!compact) {
    ctx.font = scopeFont(dpr, 7);
    ctx.textBaseline = 'top';
    ctx.globalAlpha = 0.78;
    ctx.fillText('SPECTRUM', 0, 0);
  }

  ctx.globalAlpha = 0.28;
  for (let i = 0; i <= 4; i++) {
    const y = plotY + plotH * i / 4;
    hair(ctx, plotX, y, w - 1, y);
    if (!compact) hair(ctx, plotX - 3 * dpr, y, plotX - dpr, y);
  }
  ctx.globalAlpha = 0.55;
  hair(ctx, plotX, plotY + plotH, w - 1, plotY + plotH);
  if (!compact) {
    ctx.font = scopeFont(dpr, 6);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.5;
    ctx.fillText('0', left - 4 * dpr, plotY);
    ctx.fillText('-24', left - 4 * dpr, plotY + plotH / 2);
    ctx.fillText('-48', left - 4 * dpr, plotY + plotH);
    ctx.textAlign = 'left';
  }

  if (!peaks.v) peaks.v = [];
  if (!peaks.s) peaks.s = [];
  for (let i = 0; i < bands; i++) {
    let raw = 0;
    if (live) raw = meter?.real && meter.freq ? bandLevel(meter.freq, i, bands) : fallbackBand(i, bands, t, level);
    const prev = peaks.s[i] || 0;
    const next = prev + (raw - prev) * (raw > prev ? 0.22 : 0.08);
    peaks.s[i] = next;
    peaks.v[i] = Math.max(next, (peaks.v[i] || 0) - 0.007);
    const lit = live ? Math.max(1, Math.round(next * rows)) : 0;
    const x = plotX + gap + i * (bw + gap);
    for (let r = 0; r < rows; r++) {
      const y = plotY + plotH - (r + 1) * (plotH / rows) + 0.6;
      const bh = Math.max(1, plotH / rows - Math.max(1, dpr * 0.55));
      ctx.globalAlpha = r < lit ? 0.96 : 0.14;
      ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(bw)), Math.max(1, Math.round(bh)));
    }
    if (live) {
      const py = plotY + plotH - peaks.v[i] * plotH;
      ctx.globalAlpha = 0.98;
      ctx.fillRect(Math.round(x), Math.round(py - dpr), Math.max(1, Math.round(bw)), Math.max(2, Math.round(1.6 * dpr)));
    }
  }

  ctx.globalAlpha = 0.42;
  const ticks = 8;
  for (let i = 0; i <= ticks; i++) {
    const x = plotX + plotW * i / ticks;
    hair(ctx, x, plotY + plotH, x, plotY + plotH + (compact ? 1.4 : 2.4) * dpr);
  }
  if (!compact) {
    ctx.font = scopeFont(dpr, 6);
    ctx.textBaseline = 'bottom';
    ctx.globalAlpha = 0.5;
    ctx.fillText('dB', 0, h);
    ctx.fillText('0.2', plotX, h);
    ctx.textAlign = 'center';
    ctx.fillText('1', plotX + plotW * 0.38, h);
    ctx.fillText('4', plotX + plotW * 0.68, h);
    ctx.textAlign = 'right';
    ctx.fillText('12 kHz', w, h);
    ctx.textAlign = 'left';
  }
  ctx.globalAlpha = 1;
}

function waveSample(i, n, t, level, meter, live) {
  if (!live) return 0;
  if (meter?.real && meter.wave?.length) {
    const idx = Math.floor(i / Math.max(1, n - 1) * (meter.wave.length - 1));
    return (meter.wave[idx] - 128) / 128;
  }
  const p = i / Math.max(1, n - 1);
  return level * (0.46 * Math.sin(p * Math.PI * 4.2 + t * 2.4) + 0.22 * Math.sin(p * Math.PI * 8.6 - t * 1.7) + 0.1 * Math.sin(p * Math.PI * 14.1 + t * 3.2) + 0.04 * Math.sin(p * Math.PI * 22.4 - t * 4.1));
}

function drawWave(canvas, state, meter, hold) {
  const { w, h, dpr } = fitCanvas(canvas);
  const ctx = canvas.getContext('2d');
  const ink = inkOf(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  const live = liveOn(state);
  const t = performance.now() / 1000;
  const level = live ? Math.max(0.1, meter?.level || state.level || 0.22) : 0;
  const compact = h < 30 * dpr;
  const head = compact ? Math.max(2 * dpr, Math.round(h * 0.08)) : Math.max(9 * dpr, Math.round(h * 0.2));
  const foot = compact ? Math.max(2 * dpr, Math.round(h * 0.08)) : Math.max(7 * dpr, Math.round(h * 0.14));
  const plotX = 2 * dpr;
  const plotY = head;
  const plotW = w - 4 * dpr;
  const plotH = Math.max(8, h - head - foot);
  const mid = plotY + plotH / 2;
  const amp = plotH * 0.42;
  const n = Math.max(48, Math.min(220, Math.round(plotW)));
  const samples = new Float32Array(n);
  let peak = 0, cross = -1;
  for (let i = 0; i < n; i++) {
    const s = waveSample(i, n, t, level, meter, live);
    samples[i] = s;
    peak = Math.max(peak, Math.abs(s));
    if (cross < 0 && i && samples[i - 1] < 0 && s >= 0) cross = i;
  }
  let gain = 1;
  if (live && meter?.real && peak > 0.02) gain = Math.min(3.2, 0.86 / peak);
  hold.v = Math.max(peak * gain, (hold.v || 0) - 0.006);
  hold.phase = live ? (cross >= 0 ? Math.round(cross / (n - 1) * 360) : Math.round((t * 18) % 360)) : 0;

  if (!compact) {
    ctx.font = scopeFont(dpr, 7);
    ctx.textBaseline = 'top';
    ctx.globalAlpha = 0.78;
    ctx.fillText('SCOPE', 0, 0);
    ctx.textAlign = 'right';
    ctx.fillText(live ? ('PHASE  ' + hold.phase + '°') : 'PHASE  —', w, 0);
    ctx.textAlign = 'left';
  }

  ctx.globalAlpha = 0.22;
  const cols = 10, rows = 4;
  for (let i = 0; i <= cols; i++) {
    const x = plotX + plotW * i / cols;
    hair(ctx, x, plotY, x, plotY + plotH);
  }
  for (let i = 0; i <= rows; i++) {
    const y = plotY + plotH * i / rows;
    hair(ctx, plotX, y, plotX + plotW, y);
  }
  ctx.globalAlpha = 0.4;
  hair(ctx, plotX, mid, plotX + plotW, mid);
  ctx.globalAlpha = 0.55;
  const tick = 2.2 * dpr;
  for (let i = 0; i <= cols; i++) {
    const x = plotX + plotW * i / cols;
    hair(ctx, x, plotY, x, plotY + tick);
    hair(ctx, x, plotY + plotH - tick, x, plotY + plotH);
  }
  for (let i = 0; i <= rows; i++) {
    const y = plotY + plotH * i / rows;
    hair(ctx, plotX, y, plotX + tick, y);
    hair(ctx, plotX + plotW - tick, y, plotX + plotW, y);
  }
  const corner = 4 * dpr;
  hair(ctx, plotX, plotY, plotX + corner, plotY);
  hair(ctx, plotX, plotY, plotX, plotY + corner);
  hair(ctx, plotX + plotW, plotY, plotX + plotW - corner, plotY);
  hair(ctx, plotX + plotW, plotY, plotX + plotW, plotY + corner);
  hair(ctx, plotX, plotY + plotH, plotX + corner, plotY + plotH);
  hair(ctx, plotX, plotY + plotH, plotX, plotY + plotH - corner);
  hair(ctx, plotX + plotW, plotY + plotH, plotX + plotW - corner, plotY + plotH);
  hair(ctx, plotX + plotW, plotY + plotH, plotX + plotW, plotY + plotH - corner);

  if (live) {
    ctx.globalAlpha = 0.28;
    const env = hold.v * amp;
    hair(ctx, plotX, mid - env, plotX + plotW, mid - env);
    hair(ctx, plotX, mid + env, plotX + plotW, mid + env);
  }

  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = plotX + i / (n - 1) * plotW;
    const y = mid - samples[i] * gain * amp;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.globalAlpha = live ? 0.92 : 0.62;
  ctx.lineWidth = Math.max(1.05, 0.95 * dpr);
  ctx.shadowColor = ink;
  ctx.shadowBlur = 5 * dpr;
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (!compact) {
    ctx.font = scopeFont(dpr, 6);
    ctx.textBaseline = 'bottom';
    ctx.globalAlpha = 0.5;
    ctx.fillText(live ? ('ENV  ' + Math.round(hold.v * 100) + '%') : 'ENV  0%', 0, h);
    ctx.textAlign = 'right';
    ctx.fillText(meter?.real ? '1 ms/DIV' : 'SIM  1 ms/DIV', w, h);
    ctx.textAlign = 'left';
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
}

const VFD_IDLE_MS = 60000;
const VFD_SCENE_MS = 19000;
const VFD_SCENES = 3;

function vfdIdleMs() {
  const q = Number(new URLSearchParams(location.search).get('vfdIdle'));
  return Number.isFinite(q) && q >= 800 ? q : VFD_IDLE_MS;
}

function createVfdEngine() {
  return {
    at: 0, bands: [], peaks: [], hold: [],
    bass: 0, low: 0, mid: 0, air: 0, level: 0,
    vuL: 0, vuR: 0, fft: false
  };
}

function meterPeak(meter) {
  let peak = 0;
  const freq = meter?.freq;
  if (freq) for (let i = 1; i < freq.length; i++) if (freq[i] > peak) peak = freq[i];
  const wave = meter?.wave;
  if (wave) for (let i = 0; i < wave.length; i += 2) {
    const d = Math.abs(wave[i] - 128);
    if (d > peak) peak = d;
  }
  return peak;
}

function meterHasSignal(meter) {
  return !!(meter?.real && meterPeak(meter) >= 6);
}

function follow(cur, tgt, dt, atk, rel) {
  const tau = tgt > cur ? atk : rel;
  return cur + (tgt - cur) * (1 - Math.exp(-dt / Math.max(0.012, tau)));
}

function proceduralBand(i, n, t, vol, tuning) {
  const x = n <= 1 ? 0 : i / (n - 1);
  const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.92)), 4);
  const back = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.92 + Math.PI)), 6);
  const hat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 7.68 + i * 0.42)), 7);
  const bass = Math.exp(-Math.pow((x - 0.08) / 0.18, 2));
  const low = Math.exp(-Math.pow((x - 0.3) / 0.16, 2));
  const mid = Math.exp(-Math.pow((x - 0.54) / 0.18, 2));
  const air = Math.exp(-Math.pow((x - 0.82) / 0.15, 2));
  const wobble = 0.42 + 0.58 * Math.sin(t * (1.7 + i * 0.41) + i * 1.05);
  const shimmer = 0.38 + 0.62 * Math.sin(t * (3.4 + i * 0.27) - i * 0.85);
  let v = bass * (0.22 + 0.78 * beat) * wobble
    + low * (0.2 + 0.7 * back) * shimmer
    + mid * (0.18 + 0.62 * Math.abs(Math.sin(t * 2.55 + i * 0.73)))
    + air * (0.12 + 0.78 * hat);
  if (tuning) v = v * 0.28 + 0.18 * Math.abs(Math.sin(t * 5.4 + i * 0.8));
  return clamp(v * (0.22 + 0.78 * vol), 0.05, 0.98);
}

function stepVfd(engine, state, meter, now, bands) {
  const dt = Math.min(0.05, (now - (engine.at || now)) / 1000) || 0.016;
  engine.at = now;
  const n = Math.max(8, bands || engine.bands.length || 20);
  if (engine.bands.length !== n) {
    engine.bands = Array.from({ length: n }, (_, i) => engine.bands[i] || 0);
    engine.peaks = Array.from({ length: n }, (_, i) => engine.peaks[i] || 0);
    engine.hold = Array.from({ length: n }, (_, i) => engine.hold[i] || 0);
  }
  const playing = liveOn(state);
  const muted = !!state.muted || (state.vol || 0) <= 0;
  const vol = muted ? 0 : clamp((state.vol || 0) / 100, 0, 1);
  const tuning = state.status === 'buffering';
  const fft = playing && !muted && meterHasSignal(meter);
  engine.fft = fft;
  const t = now / 1000;
  let sum = 0, bass = 0, low = 0, mid = 0, air = 0;
  for (let i = 0; i < n; i++) {
    let raw = 0;
    if (playing && !muted) {
      raw = fft ? bandLevel(meter.freq, i, n) * (0.35 + 0.65 * vol) : proceduralBand(i, n, t, vol, tuning);
    }
    const next = follow(engine.bands[i] || 0, raw, dt, 0.028, playing ? 0.14 : 0.1);
    engine.bands[i] = next;
    if (next >= (engine.peaks[i] || 0) - 0.002) {
      engine.peaks[i] = next;
      engine.hold[i] = now;
    } else if (now - (engine.hold[i] || 0) > (playing && !muted ? 280 : 60)) {
      engine.peaks[i] = Math.max(next, (engine.peaks[i] || 0) - dt * (playing && !muted ? 0.55 : 1.6));
    }
    sum += next;
    const x = n <= 1 ? 0 : i / (n - 1);
    if (x < 0.22) bass = Math.max(bass, next);
    else if (x < 0.45) low = Math.max(low, next);
    else if (x < 0.72) mid = Math.max(mid, next);
    else air = Math.max(air, next);
  }
  const levelT = playing && !muted ? clamp(sum / n * 1.18, 0.04, 1) : 0;
  engine.level = follow(engine.level, levelT, dt, 0.05, 0.2);
  engine.bass = follow(engine.bass, bass, dt, 0.04, 0.18);
  engine.low = follow(engine.low, low, dt, 0.04, 0.18);
  engine.mid = follow(engine.mid, mid, dt, 0.045, 0.18);
  engine.air = follow(engine.air, air, dt, 0.05, 0.16);
  let left = engine.level, right = engine.level * 0.92;
  if (fft && meter.left != null && meter.right != null) {
    left = clamp(meter.left * (0.4 + 0.6 * vol), 0, 1);
    right = clamp(meter.right * (0.4 + 0.6 * vol), 0, 1);
  } else if (playing && !muted) {
    left = clamp(engine.bass * 0.72 + engine.mid * 0.28, 0, 1);
    right = clamp(engine.low * 0.55 + engine.air * 0.45, 0, 1);
  } else {
    left = 0; right = 0;
  }
  engine.vuL = follow(engine.vuL, left, dt, 0.045, 0.2);
  engine.vuR = follow(engine.vuR, right, dt, 0.045, 0.2);
  return engine;
}

function vfdInk(canvas) {
  return inkOf(canvas) || '#9aeeff';
}

function drawVfdGrid(ctx, x, y, w, h, dpr, ink, labels) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.22;
  for (let i = 0; i <= 4; i++) {
    const gy = y + h * i / 4;
    hair(ctx, x, gy, x + w, gy);
  }
  if (labels) {
    ctx.font = scopeFont(dpr, 6);
    ctx.fillStyle = ink;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.55;
    ctx.fillText('0', x - 3 * dpr, y);
    ctx.fillText('-24', x - 3 * dpr, y + h / 2);
    ctx.fillText('-48', x - 3 * dpr, y + h);
    ctx.textAlign = 'left';
  }
}

function drawVfdBars(ctx, engine, x, y, w, h, dpr, ink, live) {
  const n = engine.bands.length || 16;
  const rows = h > 42 * dpr ? 12 : h > 28 * dpr ? 10 : 8;
  const gap = Math.max(1, Math.round(dpr * 0.65));
  const bw = Math.max(1, (w - gap * (n + 1)) / n);
  for (let i = 0; i < n; i++) {
    const v = live ? engine.bands[i] || 0 : Math.max(engine.bands[i] || 0, 0);
    const lit = Math.max(live || v > 0.03 ? 1 : 0, Math.round(v * rows));
    const bx = x + gap + i * (bw + gap);
    for (let r = 0; r < rows; r++) {
      const by = y + h - (r + 1) * (h / rows) + 0.55;
      const bh = Math.max(1, h / rows - Math.max(1, dpr * 0.5));
      const on = r < lit && v > 0.02;
      ctx.globalAlpha = on ? (r > rows * 0.78 ? 1 : 0.92) : 0.12;
      ctx.fillStyle = on && r > rows * 0.78 ? '#d8fbff' : ink;
      ctx.fillRect(Math.round(bx), Math.round(by), Math.max(1, Math.round(bw)), Math.max(1, Math.round(bh)));
    }
    if (live || (engine.peaks[i] || 0) > 0.04) {
      const py = y + h - (engine.peaks[i] || 0) * h;
      ctx.globalAlpha = 0.98;
      ctx.fillStyle = '#e8fdff';
      ctx.fillRect(Math.round(bx), Math.round(py - dpr), Math.max(1, Math.round(bw)), Math.max(2, Math.round(1.5 * dpr)));
    }
  }
}

function drawVfdVu(ctx, engine, x, y, w, h, dpr, ink) {
  const gap = Math.max(2, Math.round(2 * dpr));
  const rowH = Math.max(2, Math.round((h - gap) / 2));
  const segs = Math.max(12, Math.round(w / (5 * dpr)));
  const drawRow = (val, yy, lab) => {
    ctx.font = scopeFont(dpr, 6);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.7;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(lab, x, yy + rowH / 2);
    const left = x + 8 * dpr;
    const rw = w - 8 * dpr;
    const sw = Math.max(1, (rw - segs) / segs);
    const lit = Math.round(clamp(val, 0, 1) * segs);
    for (let i = 0; i < segs; i++) {
      ctx.globalAlpha = i < lit ? 0.95 : 0.14;
      ctx.fillStyle = i > segs * 0.82 ? '#d8fbff' : ink;
      ctx.fillRect(Math.round(left + i * (sw + 1)), Math.round(yy), Math.max(1, Math.round(sw)), rowH);
    }
  };
  drawRow(engine.vuL, y, 'L');
  drawRow(engine.vuR, y + rowH + gap, 'R');
}

function tideLift(p, t, amp, freq, phase, drift) {
  return amp * (
    0.58 * Math.sin(p * freq + t * drift + phase)
    + 0.27 * Math.sin(p * freq * 1.83 - t * drift * 0.64 + phase * 1.35)
    + 0.15 * Math.sin(p * freq * 3.05 + t * drift * 0.38 - phase * 0.7)
  );
}

function tidePath(ctx, w, base, amp, t, freq, phase, drift, samples, closeH) {
  ctx.beginPath();
  if (closeH != null) ctx.moveTo(0, closeH);
  for (let i = 0; i <= samples; i++) {
    const p = i / samples;
    const x = p * w;
    const y = base + tideLift(p * Math.PI * 2, t, amp, freq, phase, drift);
    if (i === 0 && closeH == null) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  if (closeH != null) {
    ctx.lineTo(w, closeH);
    ctx.closePath();
  }
}

function tideQuery() {
  return new URLSearchParams(location.search);
}

function tideHourOf(state) {
  const q = tideQuery();
  if (q.has('tideHour')) {
    const forced = Number(q.get('tideHour'));
    if (Number.isFinite(forced)) return ((forced % 24) + 24) % 24;
  }
  const raw = String(state.localTime || '');
  const m = raw.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  }
  let hr = +m[1];
  const ap = (m[3] || '').toUpperCase();
  if (ap === 'PM' && hr < 12) hr += 12;
  if (ap === 'AM' && hr === 12) hr = 0;
  return hr + (+m[2]) / 60;
}

function tideBand(hour) {
  if (hour >= 5.2 && hour < 7.6) return 'sunrise';
  if (hour >= 7.6 && hour < 16.6) return 'day';
  if (hour >= 16.6 && hour < 19.2) return 'sunset';
  if (hour >= 19.2 && hour < 21.8) return 'evening';
  return 'night';
}

function tideWxCode(state) {
  const forced = tideQuery().get('tideWx');
  if (forced != null && forced !== '') return Number(forced);
  return state.wxCode;
}

function tideTempOf(state) {
  const q = tideQuery();
  if (q.has('tideTemp')) {
    const forced = Number(q.get('tideTemp'));
    if (Number.isFinite(forced)) return forced;
  }
  return state.temp;
}

function tideRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function tideMix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function tideRgba(c, a) {
  return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a.toFixed(3) + ')';
}

function tideFollow(cur, tgt, k) {
  return cur + (tgt - cur) * k;
}

function tideFollowRgb(cur, tgt, k) {
  return tideMix(cur, tgt, k);
}

const TIDE_LOOK = {
  sunrise: { sky0: '#f0a070', sky1: '#f6b48a', sky2: '#ffe0b0', sea0: '#4aa0b4', sea1: '#1c5870', sea2: '#0a2434', sun: '#fff0cc', glow: '#ffb080', orbX: 0.58, orbY: 0.40, night: 0 },
  day: { sky0: '#4aa4d4', sky1: '#7ec8e4', sky2: '#f0d2a4', sea0: '#2f9aaa', sea1: '#14607a', sea2: '#083044', sun: '#fff1cc', glow: '#ffe0a0', orbX: 0.62, orbY: 0.22, night: 0 },
  sunset: { sky0: '#4e2a80', sky1: '#f0707a', sky2: '#ffa470', sea0: '#30849e', sea1: '#164e70', sea2: '#081c30', sun: '#ffd6a8', glow: '#e86096', orbX: 0.68, orbY: 0.41, night: 0 },
  evening: { sky0: '#1c1848', sky1: '#5a3a78', sky2: '#c46a62', sea0: '#1a4e68', sea1: '#0c2c46', sea2: '#061018', sun: '#ffc090', glow: '#c86888', orbX: 0.80, orbY: 0.48, night: 0.42 },
  night: { sky0: '#070d22', sky1: '#121c3c', sky2: '#1c2c52', sea0: '#12384c', sea1: '#0a2436', sea2: '#040c16', sun: '#e8eef8', glow: '#8aa4d0', orbX: 0.76, orbY: 0.22, night: 1 }
};

function tideTarget(state) {
  const hour = tideHourOf(state);
  const band = tideBand(hour);
  const look = TIDE_LOOK[band];
  const code = tideWxCode(state);
  const kind = code == null || !Number.isFinite(code) ? 'clear' : wxKind(code);
  const temp = tideTempOf(state);
  const warmth = temp == null ? 0 : clamp((temp - 16) / 16, -1, 1);
  const cloud = kind === 'part' ? 0.42 : kind === 'cloud' ? 0.82 : kind === 'fog' ? 0.38 : kind === 'rain' ? 0.7 : kind === 'storm' ? 0.92 : kind === 'snow' ? 0.62 : 0.06;
  return {
    band, kind, hour, warmth,
    sky0: tideRgb(look.sky0), sky1: tideRgb(look.sky1), sky2: tideRgb(look.sky2),
    sea0: tideRgb(look.sea0), sea1: tideRgb(look.sea1), sea2: tideRgb(look.sea2),
    sun: tideRgb(look.sun), glow: tideRgb(look.glow),
    orbX: look.orbX, orbY: look.orbY, night: look.night,
    cloud, rain: kind === 'rain' ? 0.78 : kind === 'storm' ? 1 : 0,
    fog: kind === 'fog' ? 0.86 : 0, storm: kind === 'storm' ? 1 : 0, snow: kind === 'snow' ? 0.84 : 0
  };
}

function tideEnsure(engine, target) {
  if (engine.tide) return engine.tide;
  engine.tide = {
    sky0: target.sky0.slice(), sky1: target.sky1.slice(), sky2: target.sky2.slice(),
    sea0: target.sea0.slice(), sea1: target.sea1.slice(), sea2: target.sea2.slice(),
    sun: target.sun.slice(), glow: target.glow.slice(),
    orbX: target.orbX, orbY: target.orbY, night: target.night, warmth: target.warmth,
    cloud: target.cloud, rain: target.rain, fog: target.fog, storm: target.storm, snow: target.snow
  };
  return engine.tide;
}

function tideBlend(engine, target, still) {
  const cur = tideEnsure(engine, target);
  const k = still ? 1 : 0.045;
  cur.sky0 = tideFollowRgb(cur.sky0, target.sky0, k);
  cur.sky1 = tideFollowRgb(cur.sky1, target.sky1, k);
  cur.sky2 = tideFollowRgb(cur.sky2, target.sky2, k);
  cur.sea0 = tideFollowRgb(cur.sea0, target.sea0, k);
  cur.sea1 = tideFollowRgb(cur.sea1, target.sea1, k);
  cur.sea2 = tideFollowRgb(cur.sea2, target.sea2, k);
  cur.sun = tideFollowRgb(cur.sun, target.sun, k);
  cur.glow = tideFollowRgb(cur.glow, target.glow, k);
  cur.orbX = tideFollow(cur.orbX, target.orbX, k);
  cur.orbY = tideFollow(cur.orbY, target.orbY, k);
  cur.night = tideFollow(cur.night, target.night, k);
  cur.warmth = tideFollow(cur.warmth, target.warmth, k);
  cur.cloud = tideFollow(cur.cloud, target.cloud, k);
  cur.rain = tideFollow(cur.rain, target.rain, k);
  cur.fog = tideFollow(cur.fog, target.fog, k);
  cur.storm = tideFollow(cur.storm, target.storm, k);
  cur.snow = tideFollow(cur.snow, target.snow, k);
  return cur;
}

function drawVfdAnalyzer(canvas, state, engine, still) {
  const { w, h, dpr } = fitCanvas(canvas);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, w, h);

  const live = liveOn(state) && !state.muted && (state.vol || 0) > 0;
  const motion = live && !still;
  const t = still ? 1.7 : performance.now() / 1000;
  const level = motion ? clamp(engine.level || 0, 0, 1) : 0;
  const bass = motion ? clamp(engine.bass || 0, 0, 1) : 0;
  const mid = motion ? clamp(engine.mid || 0, 0, 1) : 0;
  const air = motion ? clamp(engine.air || 0, 0, 1) : 0;
  const glowAmt = motion ? 0.86 + 0.14 * level : 0.72;
  const target = tideTarget(state);
  const look = tideBlend(engine, target, still);
  canvas.dataset.tide = target.band + ':' + target.kind;
  const horizon = h * 0.46;
  const samples = Math.max(48, Math.min(112, Math.round(w / Math.max(1, dpr) / 2)));
  const warm = look.warmth;
  const sky0 = tideMix(look.sky0, warm >= 0 ? [255, 168, 120] : [120, 176, 220], Math.abs(warm) * 0.16);
  const sky2 = tideMix(look.sky2, warm >= 0 ? [255, 186, 130] : [150, 196, 220], Math.abs(warm) * 0.18);
  const dim = 1 - look.cloud * 0.22 - look.storm * 0.18 - look.fog * 0.12;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, tideRgba(sky0, 0.78 * glowAmt * dim));
  sky.addColorStop(0.48, tideRgba(look.sky1, 0.74 * glowAmt * dim));
  sky.addColorStop(1, tideRgba(sky2, 0.8 * glowAmt * dim));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + dpr);

  if (look.night > 0.2) {
    ctx.fillStyle = tideRgba([232, 240, 255], 0.55 * look.night * glowAmt);
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 47) % 97) / 97 * w;
      const sy = ((i * 29) % 53) / 53 * horizon * 0.72;
      ctx.globalAlpha = 0.35 + 0.45 * ((i * 13) % 7) / 7;
      ctx.fillRect(sx, sy, Math.max(1, dpr * 0.7), Math.max(1, dpr * 0.7));
    }
    ctx.globalAlpha = 1;
  }

  const sunX = w * look.orbX;
  const sunY = h * look.orbY;
  const sunR = Math.min(w * 0.12, h * 0.22) * (motion ? 0.94 + 0.12 * bass : 0.92) * (look.night > 0.6 ? 0.72 : 1);
  const sun = ctx.createRadialGradient(sunX, sunY, sunR * 0.05, sunX, sunY, sunR * 2.5);
  sun.addColorStop(0, tideRgba(look.sun, 0.96 * glowAmt * (1 - look.cloud * 0.45)));
  sun.addColorStop(0.24, tideRgba(look.glow, 0.62 * glowAmt * (1 - look.cloud * 0.4)));
  sun.addColorStop(0.58, tideRgba(look.glow, 0.22 * glowAmt));
  sun.addColorStop(1, tideRgba(look.glow, 0));
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = tideRgba(look.sun, 0.9 * glowAmt * (1 - look.cloud * 0.35));
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 0.42, 0, Math.PI * 2);
  ctx.fill();

  if (look.cloud > 0.08) {
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 0.27 + (motion ? t * 0.012 : 0.08)) % 1.2 - 0.1) * w;
      const cy = horizon * (0.22 + (i % 3) * 0.16);
      const cw = w * (0.26 + (i % 2) * 0.1);
      const ch = h * 0.1;
      ctx.fillStyle = tideRgba(tideMix([236, 240, 246], look.sky1, 0.22), (0.28 + 0.34 * look.cloud) * glowAmt);
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.35, cy + ch * 0.1, cw * 0.7, ch * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const haze = ctx.createLinearGradient(0, horizon - h * 0.08, 0, horizon + h * 0.06);
  haze.addColorStop(0, tideRgba(sky2, 0));
  haze.addColorStop(0.55, tideRgba(sky2, 0.26 * glowAmt));
  haze.addColorStop(1, tideRgba(sky2, 0));
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - h * 0.08, w, h * 0.14);

  ctx.strokeStyle = tideRgba(look.sun, 0.5 * glowAmt);
  ctx.lineWidth = Math.max(1, 0.8 * dpr);
  ctx.beginPath();
  ctx.moveTo(0, horizon + 0.5);
  ctx.lineTo(w, horizon + 0.5);
  ctx.stroke();

  const sea = ctx.createLinearGradient(0, horizon, 0, h);
  sea.addColorStop(0, tideRgba(look.sea0, 0.56 * glowAmt));
  sea.addColorStop(0.5, tideRgba(look.sea1, 0.66 * glowAmt));
  sea.addColorStop(1, tideRgba(look.sea2, 0.78 * glowAmt));
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, w, h - horizon);

  const calm = h * (motion ? 0.042 : 0.03);
  const swell = motion ? h * (0.064 + 0.1 * bass + 0.036 * level) : h * 0.024;
  const layers = [
    { base: horizon + h * 0.11, amp: calm + swell * 0.58, freq: 1.15, phase: 0.4, drift: 0.52, fill: tideRgba(tideMix(look.sea0, [180, 220, 230], 0.35), 0.34 * glowAmt) },
    { base: horizon + h * 0.24, amp: calm * 0.92 + swell * (0.66 + 0.16 * mid), freq: 1.52, phase: 1.7, drift: 0.68, fill: tideRgba(tideMix(look.sea0, [90, 200, 206], 0.4), 0.42 * glowAmt) },
    { base: horizon + h * 0.38, amp: calm * 0.8 + swell * (0.74 + 0.18 * mid), freq: 1.9, phase: 2.8, drift: 0.84, fill: tideRgba(look.sea1, 0.5 * glowAmt) }
  ];
  for (const layer of layers) {
    tidePath(ctx, w, layer.base, layer.amp, t, layer.freq, layer.phase, layer.drift, samples, h);
    ctx.fillStyle = layer.fill;
    ctx.fill();
  }

  const front = layers[2];
  tidePath(ctx, w, front.base, front.amp, t, front.freq, front.phase, front.drift, samples, null);
  ctx.strokeStyle = tideRgba([196, 244, 236], (motion ? 0.7 + 0.22 * air : 0.48) * glowAmt);
  ctx.lineWidth = Math.max(1.1, 1.05 * dpr);
  ctx.stroke();

  const shimmer = motion ? 0.22 + 0.28 * air : 0.14;
  tidePath(ctx, w, front.base - h * 0.035, front.amp * 0.5, t, front.freq * 1.18, front.phase + 0.8, front.drift * 1.12, samples, null);
  ctx.strokeStyle = tideRgba(look.glow, shimmer * glowAmt);
  ctx.lineWidth = Math.max(1, 0.7 * dpr);
  ctx.stroke();

  if (look.rain > 0.04) {
    const drops = Math.round(18 + 22 * look.rain);
    ctx.strokeStyle = tideRgba([220, 236, 244], 0.38 + 0.32 * look.rain);
    ctx.lineWidth = Math.max(1, 0.85 * dpr);
    for (let i = 0; i < drops; i++) {
      const x = ((i * 37) % 101) / 101 * w;
      const fall = motion ? (t * (1.6 + (i % 5) * 0.18) + i * 0.37) % 1 : ((i * 17) % 10) / 10;
      const y = fall * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2.4 * dpr, y + 8 * dpr);
      ctx.stroke();
    }
    const ripples = Math.round(7 + 7 * look.rain);
    for (let i = 0; i < ripples; i++) {
      const x = ((i * 53) % 97) / 97 * w;
      const ripple = motion ? ((t * 0.85 + i * 0.27) % 1) : 0.42;
      const ry = horizon + h * (0.10 + (i % 5) * 0.09);
      const rx = (4 + ripple * 14) * dpr;
      ctx.strokeStyle = tideRgba([210, 240, 240], (1 - ripple) * 0.55 * look.rain);
      ctx.lineWidth = Math.max(1, 0.8 * dpr);
      ctx.beginPath();
      ctx.ellipse(x, ry, rx, rx * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, ry, rx * 0.55, rx * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (look.snow > 0.04) {
    ctx.fillStyle = tideRgba([244, 248, 255], 0.55 * look.snow);
    for (let i = 0; i < 22; i++) {
      const x = ((i * 41) % 99) / 99 * w + (motion ? Math.sin(t * 0.6 + i) * 4 * dpr : 0);
      const y = ((motion ? t * (0.18 + (i % 4) * 0.04) : 0.2) + i * 0.17) % 1 * h;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, dpr * (0.7 + (i % 3) * 0.25)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (look.fog > 0.04) {
    for (let i = 0; i < 3; i++) {
      const fy = horizon * (0.35 + i * 0.28) + (motion ? Math.sin(t * 0.22 + i) * h * 0.015 : 0);
      const fog = ctx.createLinearGradient(0, fy - h * 0.08, 0, fy + h * 0.1);
      fog.addColorStop(0, 'rgba(220,228,234,0)');
      fog.addColorStop(0.5, 'rgba(226,232,236,' + (0.34 + 0.28 * look.fog).toFixed(3) + ')');
      fog.addColorStop(1, 'rgba(220,228,234,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, fy - h * 0.08, w, h * 0.18);
    }
    ctx.fillStyle = 'rgba(226,232,236,' + (0.16 * look.fog).toFixed(3) + ')';
    ctx.fillRect(0, 0, w, h);
  }

  if (look.storm > 0.2 && motion) {
    const flash = Math.max(0, Math.sin(t * 0.9) - 0.92) / 0.08;
    if (flash > 0) {
      ctx.fillStyle = 'rgba(230,236,255,' + (0.16 * flash * look.storm).toFixed(3) + ')';
      ctx.fillRect(0, 0, w, h);
    }
  }

  ctx.globalAlpha = 1;
}

function vfdWaveSample(engine, meter, i, n, t, live) {
  if (!live) return 0;
  if (engine.fft && meter?.wave?.length) {
    const idx = Math.floor(i / Math.max(1, n - 1) * (meter.wave.length - 1));
    return (meter.wave[idx] - 128) / 128;
  }
  const p = i / Math.max(1, n - 1);
  const lv = Math.max(0.18, engine.level);
  const beat = 0.72 + 0.28 * Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.92)), 3);
  return lv * beat * (0.72 * Math.sin(p * Math.PI * 4.4 + t * 2.6) * (0.55 + 0.45 * engine.bass)
    + 0.34 * Math.sin(p * Math.PI * 9.1 - t * 1.9) * (0.4 + 0.6 * engine.mid)
    + 0.18 * Math.sin(p * Math.PI * 15.2 + t * 3.4) * (0.35 + 0.65 * engine.air)
    + 0.1 * Math.sin(p * Math.PI * 22.8 - t * 4.6));
}

function drawVfdScopeScene(ctx, w, h, dpr, ink, engine, meter, state, t) {
  const live = liveOn(state) && !state.muted;
  const pad = 6 * dpr;
  const horizon = h * 0.58;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.28;
  for (let i = 0; i <= 8; i++) {
    const y = horizon + (h - horizon - 8 * dpr) * (i / 8);
    const inset = (y - horizon) * 0.55;
    hair(ctx, pad + inset, y, w - pad - inset, y);
  }
  for (let i = 0; i <= 10; i++) {
    const x = pad + (w - 2 * pad) * i / 10;
    hair(ctx, x, horizon, w / 2 + (x - w / 2) * 1.35, h - 8 * dpr);
  }
  ctx.globalAlpha = 0.4;
  hair(ctx, pad, horizon, w - pad, horizon);
  const n = Math.max(64, Math.min(240, Math.round(w / dpr)));
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = pad + i / (n - 1) * (w - 2 * pad);
    const s = vfdWaveSample(engine, meter, i, n, t, live);
    const y = h * 0.30 - s * h * 0.36;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.globalAlpha = live ? 0.98 : 0.4;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawArcMeter(ctx, cx, cy, r, value, ink, dpr, label) {
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1, dpr);
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
  ctx.stroke();
  const ticks = 11;
  for (let i = 0; i <= ticks; i++) {
    const a = a0 + (a1 - a0) * i / ticks;
    const inner = r - (i % 5 === 0 ? 7 : 4) * dpr;
    ctx.globalAlpha = i / ticks <= value ? 0.95 : 0.22;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * (r + 1.5 * dpr), cy + Math.sin(a) * (r + 1.5 * dpr));
    ctx.stroke();
  }
  const ang = a0 + (a1 - a0) * clamp(value, 0, 1);
  ctx.globalAlpha = 0.98;
  ctx.lineWidth = Math.max(1.2, 1.15 * dpr);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(ang) * (r - 3 * dpr), cy + Math.sin(ang) * (r - 3 * dpr));
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.8;
  ctx.font = scopeFont(dpr, 7);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ink;
  ctx.fillText(label, cx, cy + 4 * dpr);
}

function drawVfdSaver(canvas, state, meter, engine, scene) {
  const { w, h, dpr } = fitCanvas(canvas);
  const ctx = canvas.getContext('2d');
  const ink = vfdInk(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  const live = liveOn(state) && !state.muted && (state.vol || 0) > 0;
  const t = performance.now() / 1000;
  if (scene === 0) {
    const left = Math.max(12 * dpr, Math.round(w * 0.06));
    const vuH = Math.max(12 * dpr, Math.round(h * 0.16));
    const plotY = 8 * dpr;
    const plotH = h - plotY - vuH - 8 * dpr;
    drawVfdGrid(ctx, left, plotY, w - left - 6 * dpr, plotH, dpr, ink, w > 160 * dpr);
    drawVfdBars(ctx, engine, left, plotY, w - left - 6 * dpr, plotH, dpr, ink, live);
    drawVfdVu(ctx, engine, left, plotY + plotH + 4 * dpr, w - left - 6 * dpr, vuH, dpr, ink);
  } else if (scene === 1) {
    drawVfdScopeScene(ctx, w, h, dpr, ink, engine, meter, state, t);
  } else {
    const r = Math.min(w * 0.22, h * 0.40);
    drawArcMeter(ctx, w * 0.28, h * 0.42, r, engine.vuL, ink, dpr, 'LEFT');
    drawArcMeter(ctx, w * 0.72, h * 0.42, r, engine.vuR, ink, dpr, 'RIGHT');
    const ribY = h * 0.74;
    const ribH = h * 0.20;
    drawVfdBars(ctx, engine, 8 * dpr, ribY, w - 16 * dpr, ribH, dpr, ink, live);
  }
  ctx.globalAlpha = 1;
}

function paintHifiStation(btn, name) {
  const text = String(name || '—');
  let run = btn.querySelector('.hw-stn-run');
  if (!run) {
    btn.replaceChildren(h('span', { class: 'hw-stn-run' }, text));
    run = btn.querySelector('.hw-stn-run');
  } else if (run.textContent !== text) run.textContent = text;
  const shift = Math.max(0, run.scrollWidth - btn.clientWidth);
  btn.classList.toggle('is-long', shift > 4);
  btn.style.setProperty('--mq-shift', (-shift) + 'px');
}

const VIZ_MODES = ['bars', 'wave', 'pulse', 'embers'];
const VIZ_HUD = ['GRILLE · VFD SPECTRUM', 'GRILLE · PHOSPHOR SCOPE', 'GRILLE · RADIATOR CORE', 'GRILLE · WARM EMBERS'];
const SLOT_N = 8;

function roundSlot(ctx, x, y, w, h) {
  const r = Math.min(w, h) / 2;
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clipSlots(ctx, slots, w, h) {
  ctx.beginPath();
  if (slots?.length) {
    for (const s of slots) roundSlot(ctx, s.x * w, s.y * h, Math.max(1, s.w * w), Math.max(1, s.h * h));
  } else {
    const gap = w * 0.045;
    const bw = (w - gap * (SLOT_N + 1)) / SLOT_N;
    for (let i = 0; i < SLOT_N; i++) roundSlot(ctx, gap + i * (bw + gap), h * 0.04, bw, h * 0.92);
  }
  ctx.clip();
}

function slotBoxes(slots, w, h) {
  if (slots?.length) return slots.map(s => ({ x: s.x * w, y: s.y * h, w: Math.max(1, s.w * w), h: Math.max(1, s.h * h) }));
  const gap = w * 0.045;
  const bw = (w - gap * (SLOT_N + 1)) / SLOT_N;
  return Array.from({ length: SLOT_N }, (_, i) => ({ x: gap + i * (bw + gap), y: h * 0.04, w: bw, h: h * 0.92 }));
}

function simBands(n, t, vol, playing) {
  const g = playing ? (0.42 + 0.58 * Math.pow((vol || 70) / 100, 0.45)) : 0.06;
  const kick = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2.05)), 5);
  const snare = Math.pow(Math.max(0, Math.sin(t * Math.PI * 1.025 + 1.2)), 10);
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = i / Math.max(1, n - 1);
    const bass = Math.exp(-((x - 0.06) ** 2) / 0.045);
    const mid = Math.exp(-((x - 0.4) ** 2) / 0.05);
    const air = Math.exp(-((x - 0.78) ** 2) / 0.04);
    const wob = 0.4 + 0.6 * Math.abs(Math.sin(t * (1.6 + i * 0.27) + i * 1.17));
    out.push(clamp(g * (0.16 + bass * (0.35 + kick * 1.05) + mid * wob * 0.9 + air * (0.25 + snare * 0.7)), 0, 1));
  }
  return out;
}

function simStereo(t, vol, playing) {
  const g = playing ? (0.34 + 0.66 * Math.pow((vol || 70) / 100, 0.45)) : 0;
  const kick = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2.05)), 6);
  const l = clamp(g * (0.22 + 0.46 * Math.abs(Math.sin(t * 3.15)) + 0.24 * Math.abs(Math.sin(t * 7.4 + 0.5)) + 0.34 * kick), 0, 1);
  const r = clamp(g * (0.22 + 0.46 * Math.abs(Math.sin(t * 2.65 + 1.7)) + 0.24 * Math.abs(Math.sin(t * 6.3 + 2.2)) + 0.2 * kick), 0, 1);
  const bass = clamp(g * (0.08 + 0.92 * kick) * (0.62 + 0.38 * Math.abs(Math.sin(t * 0.47))), 0, 1);
  return { l, r, bass };
}

const UPLIFT = [
  ['Your 1943 Willys is ready', 'en'],
  ['आपकी 1943 विलीज़ तैयार है', 'hi'],
  ['आज का दिन आपका है, नवल', 'hi'],
  ['दिल खुश, संगीत चालू — मज़ा आ गया, नवल', 'hi'],
  ['नागपुर की शान, 1943 विलीज़ तैयार है', 'hi'],
  ['मुस्कुराते रहिए, नवल — सफर शानदार है', 'hi'],
  ['अच्छे दिन, बढ़िया धुनें — आनंद लीजिए, नवल', 'hi'],
  ['ज़िंदगी खूबसूरत है, नवल — धुन का मज़ा लें', 'hi'],
  ['नागपूरचा अभिमान — मस्त रहा, नवल!', 'mr'],
  ['आनंदी रहा, नवल — गाणी ऐका आणि मज्जा करा', 'mr'],
  ['आजचा दिवस मस्त जावो, नवल!', 'mr'],
  ['हसत रहा, नवल — १९४३ विलीज सज्ज आहे', 'mr'],
  ['सुंदर संगीत, शांत मन — शुभेच्छा, नवल', 'mr']
];

function greetingList(now = new Date()) {
  const hour = now.getHours();
  const birthday = now.getMonth() === 4 && now.getDate() === 10;
  if (birthday) {
    return [
      ['Happy Birthday, Naval! 1957', 'en'],
      ['जन्मदिन की हार्दिक शुभकामनाएँ, नवल!', 'hi'],
      ['वाढदिवसाच्या हार्दिक शुभेच्छा, नवल!', 'mr'],
      ...UPLIFT
    ];
  }
  const day = hour < 12
    ? [['Good morning, Naval', 'en'], ['सुप्रभात, नवल', 'hi'], ['शुभ प्रभात, नवल', 'mr']]
    : hour < 17
      ? [['Take it easy today, Naval', 'en'], ['आज आराम से दिन बिताइए, नवल', 'hi'], ['आज शांत राहा, नवल', 'mr']]
      : hour < 21
        ? [['Good evening, Naval', 'en'], ['शुभ संध्या, नवल', 'hi'], ['शुभ संध्याकाळ, नवल', 'mr']]
        : [['Rest well, Naval', 'en'], ['आराम कीजिए, नवल', 'hi'], ['आराम करा, नवल', 'mr']];
  return [
    ...day,
    ...UPLIFT,
    ['Take it easy today, Naval', 'en'],
    ['आज आराम से दिन बिताइए, नवल', 'hi']
  ];
}

const geoMem = new Map();
const geoPend = new Set();
const geoTried = new Set();
const geoKey = (name, cc) => (cc || '') + '|' + String(name || '').trim().toLowerCase();
function geoGet(name, cc) {
  const k = geoKey(name, cc);
  if (geoMem.has(k)) return geoMem.get(k);
  try {
    const v = JSON.parse(sessionStorage.getItem('okd.u09.geo.' + k));
    if (v) { geoMem.set(k, v); return v; }
  } catch {}
  return null;
}
function geoNeed(name, cc, done) {
  const place = String(name || '').trim();
  if (!place) return;
  const k = geoKey(place, cc);
  if (geoGet(place, cc) || geoPend.has(k) || geoTried.has(k)) return;
  geoPend.add(k);
  geoTried.add(k);
  const q = 'https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=' + encodeURIComponent(place) + (cc ? '&countryCode=' + encodeURIComponent(cc) : '');
  fetch(q, { signal: AbortSignal.timeout(8000) }).then(r => r.json()).then(g => {
    const rows = g.results || [];
    const p = rows.find(x => !cc || x.country_code === cc) || rows[0];
    if (!p || p.latitude == null || p.longitude == null) return;
    const v = { name: p.name || place, lat: p.latitude, lon: p.longitude, tz: p.timezone || '' };
    geoMem.set(k, v);
    try { sessionStorage.setItem('okd.u09.geo.' + k, JSON.stringify(v)); } catch {}
    wxNeed(v.lat, v.lon);
    done?.();
  }).catch(() => {}).finally(() => geoPend.delete(k));
}
function stationMeta(s) {
  const stationPlace = String(s.place || '').trim();
  const capital = String(s.capital || '').trim();
  const query = stationPlace || capital;
  const geo = query ? geoGet(query, s.cc) : null;
  if (geo) wxNeed(geo.lat, geo.lon);
  const wx = geo ? wxGet(geo.lat, geo.lon) : null;
  const bits = [];
  const shown = (geo?.name || stationPlace || '').trim();
  if (shown) bits.push(shown);
  else if (capital) bits.push(capital);
  if (wx) bits.push(Math.round(wx.temp) + '°C');
  else if (!stationPlace && s.temp != null) bits.push(s.temp + '°C');
  if (s.kbps) bits.push(s.kbps + 'K');
  return bits.join(' · ').toUpperCase();
}
function stationGenre(s) {
  const g = String(s.genre || '').trim();
  if (!g || /^(youtube|stream)$/i.test(g)) return '';
  return g.toUpperCase();
}
function stationLabel(s) {
  const g = s.powered ? stationGenre(s) : '';
  return g ? 'STATION: ' + g : 'STATION';
}

function tributeMessages(now = new Date()) {
  const lines = [
    ['Good morning, Naval', 'en'],
    ['सुप्रभात, नवल', 'hi'],
    ['शुभ प्रभात, नवल', 'mr'],
    ['Take it easy today, Naval', 'en'],
    ['आज आराम से दिन बिताइए, नवल', 'hi'],
    ['Good evening, Naval', 'en'],
    ['शुभ संध्या, नवल', 'hi'],
    ['Rest well, Naval', 'en'],
    ['आराम कीजिए, नवल', 'hi'],
    ...UPLIFT
  ];
  if (now.getMonth() === 4 && now.getDate() === 10) {
    lines.unshift(
      ['Happy Birthday, Naval! 1957', 'en'],
      ['जन्मदिन की हार्दिक शुभकामनाएँ, नवल!', 'hi'],
      ['वाढदिवसाच्या हार्दिक शुभेच्छा, नवल!', 'mr']
    );
  }
  return lines;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0.4, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function ledGeom(s, dpr) {
  const insetX = Math.max(1.1 * dpr, s.w * 0.18);
  const insetY = Math.max(1.6 * dpr, s.h * 0.038);
  const seg = Math.max(2.1 * dpr, s.h * 0.04);
  const gapY = Math.max(1.15 * dpr, s.h * 0.013);
  const pitch = seg + gapY;
  const steps = Math.max(8, Math.floor((s.h - insetY * 2) / pitch));
  return { insetX, insetY, seg, gapY, pitch, steps };
}

function amberLens(lift) {
  const t = clamp(lift, 0, 1);
  if (t < 0.5) {
    const u = t / 0.5;
    return [198 + u * 34, 104 + u * 42, 26 + u * 16];
  }
  const u = (t - 0.5) / 0.5;
  return [232 + u * 23, 146 + u * 68, 42 + u * 86];
}

function drawSlotCavity(ctx, s) {
  ctx.fillStyle = 'rgba(5, 4, 3, 0.78)';
  ctx.fillRect(s.x, s.y, s.w, s.h);
  const side = ctx.createLinearGradient(s.x, s.y, s.x + s.w, s.y);
  side.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  side.addColorStop(0.16, 'rgba(0, 0, 0, 0.08)');
  side.addColorStop(0.84, 'rgba(0, 0, 0, 0.08)');
  side.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
  ctx.fillStyle = side;
  ctx.fillRect(s.x, s.y, s.w, s.h);
  const well = ctx.createLinearGradient(s.x, s.y, s.x, s.y + s.h);
  well.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  well.addColorStop(0.1, 'rgba(0, 0, 0, 0.06)');
  well.addColorStop(0.9, 'rgba(0, 0, 0, 0.08)');
  well.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
  ctx.fillStyle = well;
  ctx.fillRect(s.x, s.y, s.w, s.h);
}

function drawLedCell(ctx, x, y, w, h, dpr, lit, lift, peak) {
  const r = Math.min(h * 0.42, w * 0.28, 2.6 * dpr);
  if (lit <= 0.045 && !peak) {
    roundRectPath(ctx, x, y, w, h, r);
    const glass = ctx.createLinearGradient(x, y, x, y + h);
    glass.addColorStop(0, 'rgba(48, 36, 24, 0.34)');
    glass.addColorStop(0.42, 'rgba(20, 15, 11, 0.5)');
    glass.addColorStop(1, 'rgba(10, 8, 6, 0.58)');
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.strokeStyle = 'rgba(4, 3, 2, 0.55)';
    ctx.lineWidth = Math.max(0.6, 0.45 * dpr);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 214, 160, 0.045)';
    ctx.fillRect(x + w * 0.18, y + h * 0.16, w * 0.64, Math.max(0.6, h * 0.16));
    return;
  }
  const rgb = peak ? [255, 232, 176] : amberLens(lift);
  const a = peak ? 1 : clamp(lit, 0, 1);
  const cx = x + w / 2, cy = y + h / 2;
  const bloom = Math.max(w, h) * (1.15 + a * 0.55);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, bloom);
  glow.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${0.22 + a * 0.28})`);
  glow.addColorStop(0.42, `rgba(${rgb[0]}, ${Math.round(rgb[1] * 0.82)}, ${Math.round(rgb[2] * 0.55)}, ${0.1 + a * 0.16})`);
  glow.addColorStop(1, 'rgba(255, 150, 40, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - bloom, y - bloom, w + bloom * 2, h + bloom * 2);
  roundRectPath(ctx, x, y, w, h, r);
  const lens = ctx.createRadialGradient(cx, cy - h * 0.06, 0, cx, cy, Math.max(w, h) * 0.78);
  lens.addColorStop(0, `rgba(255, 248, 226, ${0.62 + a * 0.38})`);
  lens.addColorStop(0.26, `rgba(${Math.min(255, rgb[0] + 12)}, ${Math.min(255, rgb[1] + 28)}, ${Math.min(255, rgb[2] + 18)}, ${0.78 + a * 0.22})`);
  lens.addColorStop(0.7, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${0.72 + a * 0.26})`);
  lens.addColorStop(1, `rgba(${Math.round(rgb[0] * 0.62)}, ${Math.round(rgb[1] * 0.48)}, ${Math.round(rgb[2] * 0.32)}, ${0.62 + a * 0.28})`);
  ctx.fillStyle = lens;
  ctx.fill();
  roundRectPath(ctx, x + w * 0.14, y + h * 0.12, w * 0.72, Math.max(0.8, h * 0.28), r * 0.55);
  ctx.fillStyle = `rgba(255, 250, 236, ${0.16 + a * 0.34})`;
  ctx.fill();
}

function drawLedStack(ctx, s, dpr, litAt, peak) {
  drawSlotCavity(ctx, s);
  const g = ledGeom(s, dpr);
  const x = s.x + g.insetX;
  const w = Math.max(1, s.w - g.insetX * 2);
  for (let n = 0; n < g.steps; n++) {
    const y = s.y + s.h - g.insetY - (n + 1) * g.pitch + g.gapY * 0.35;
    const lift = g.steps <= 1 ? 1 : n / (g.steps - 1);
    const lit = litAt(n, g.steps, lift);
    drawLedCell(ctx, x, y, w, g.seg, dpr, lit, lift, peak === n);
  }
}

function drawKittScan(ctx, slots, dpr, t) {
  const n = slots.length;
  const cycle = 2.5;
  const phase = ((t % cycle) + cycle) % cycle / cycle;
  const pos = (0.5 - 0.5 * Math.cos(phase * Math.PI * 2)) * Math.max(1, n - 1);
  const dir = Math.sin(phase * Math.PI * 2);
  slots.forEach((s, i) => {
    const dist = Math.abs(i - pos);
    const behind = dir >= 0 ? pos - i : i - pos;
    const head = Math.exp(-(dist * dist) / 0.28);
    const trail = behind > 0.05 ? Math.exp(-behind / 1.22) * 0.86 : 0;
    const glow = Math.max(head, trail);
    const steps = ledGeom(s, dpr).steps;
    const mid = (steps - 1) / 2;
    drawLedStack(ctx, s, dpr, (k) => {
      const fromMid = Math.abs(k - mid);
      if (fromMid > 1.2) return 0;
      return glow * (fromMid < 0.55 ? 1 : 0.74);
    }, null);
  });
}

function drawGrilleViz(canvas, mode, state, meter, phase) {
  const { w, h, dpr } = fitCanvas(canvas);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, w, h);
  const live = liveOn(state);
  const playing = !!state.powered && state.status !== 'paused' && state.status !== 'standby';
  const t = phase;
  const sim = simBands(SLOT_N, t, state.vol, playing && !state.muted);
  const realBands = live && meter?.real && meter.freq
    ? Array.from({ length: SLOT_N }, (_, i) => bandLevel(meter.freq, i, SLOT_N))
    : null;
  const bands = realBands
    ? realBands.map((v, i) => Math.max(v, playing && !state.muted ? sim[i] * 0.82 : 0))
    : sim;
  const bass = bands[0] * 0.65 + bands[1] * 0.35;
  const slots = slotBoxes(canvas._slots, w, h);
  ctx.save();
  clipSlots(ctx, canvas._slots, w, h);
  if (state.powered && state.muted) {
    const breath = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t * 1.35));
    const mid = (slots.length - 1) / 2 || 1;
    slots.forEach((s, i) => {
      drawSlotCavity(ctx, s);
      const falloff = 1 - Math.abs(i - mid) / mid * 0.62;
      const local = breath * falloff;
      const cx = s.x + s.w / 2;
      const cy = s.y + s.h * 0.5;
      const rad = Math.max(s.w, 4) * (1.1 + local * 2.4);
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      glow.addColorStop(0, `rgba(255, 92, 70, ${0.45 + local * 0.5})`);
      glow.addColorStop(0.4, `rgba(190, 36, 30, ${0.22 + local * 0.4})`);
      glow.addColorStop(1, 'rgba(90, 12, 12, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = `rgba(255, 168, 120, ${0.28 + local * 0.55})`;
      const thick = Math.max(1.4 * dpr, 1.6);
      ctx.fillRect(s.x + s.w * 0.16, cy - thick / 2, s.w * 0.68, thick);
    });
    ctx.restore();
    return;
  }
  if (state.powered && !live) {
    drawKittScan(ctx, slots, dpr, t);
    ctx.restore();
    return;
  }
  if (mode === 'bars') {
    if (!canvas._peaks || canvas._peaks.length !== SLOT_N) canvas._peaks = new Float32Array(SLOT_N);
    slots.forEach((s, i) => {
      const steps = ledGeom(s, dpr).steps;
      const lit = bands[i] * steps;
      canvas._peaks[i] = Math.max(lit, canvas._peaks[i] - 0.08);
      const peak = Math.min(steps - 1, Math.round(canvas._peaks[i]));
      drawLedStack(ctx, s, dpr, (n) => {
        if (n + 1 <= lit) return 1;
        if (n < lit) return lit - n;
        return 0;
      }, peak > 0 ? peak : null);
    });
  } else if (mode === 'wave') {
    ctx.strokeStyle = 'rgba(255, 196, 110, 0.16)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, h * i / 4);
      ctx.lineTo(w, h * i / 4);
      ctx.stroke();
    }
    const traces = canvas._traces || (canvas._traces = []);
    const samples = new Float32Array(Math.max(48, Math.round(w / 3)));
    const wave = meter?.real && meter.wave ? meter.wave : null;
    for (let i = 0; i < samples.length; i++) {
      if (wave) {
        const k = Math.floor(i / (samples.length - 1) * (wave.length - 1));
        samples[i] = (wave[k] - 128) / 128;
      } else {
        const p = i / (samples.length - 1);
        samples[i] = Math.sin(p * Math.PI * 6 + t * 5.2) * (0.25 + bass) + Math.sin(p * Math.PI * 13 - t * 8.4) * (0.08 + bands[4] * 0.35);
      }
    }
    traces.unshift(samples);
    if (traces.length > 5) traces.pop();
    traces.forEach((tr, age) => {
      ctx.beginPath();
      tr.forEach((v, i) => {
        const x = i / (tr.length - 1) * w;
        const y = h * 0.5 - v * h * 0.34;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.strokeStyle = age === 0 ? 'rgba(255, 214, 140, 0.95)' : `rgba(255, 170, 70, ${0.28 - age * 0.04})`;
      ctx.lineWidth = age === 0 ? Math.max(2.4, 2.2 * dpr) : Math.max(1.2, dpr);
      ctx.stroke();
    });
    ctx.beginPath();
    samples.forEach((v, i) => {
      const x = i / (samples.length - 1) * w;
      const y = h * 0.5 - (v * 0.55 + Math.sin(i * 0.35 + t * 9) * 0.08) * h * 0.34;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.strokeStyle = 'rgba(255, 236, 190, 0.55)';
    ctx.lineWidth = Math.max(1.2, dpr);
    ctx.stroke();
  } else if (mode === 'pulse') {
    const cx = w / 2;
    const cy = h * 0.5;
    const reach = Math.min(w, h) * (0.22 + bass * 0.85);
    for (let ring = 3; ring >= 0; ring--) {
      const rad = reach * (0.35 + ring * 0.28);
      const grd = ctx.createRadialGradient(cx, cy, rad * 0.2, cx, cy, rad);
      grd.addColorStop(0, `rgba(255, 210, 130, ${0.2 - ring * 0.03})`);
      grd.addColorStop(0.7, `rgba(255, 150, 40, ${0.16 - ring * 0.03})`);
      grd.addColorStop(1, 'rgba(255, 140, 30, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    slots.forEach(s => {
      const rows = 7;
      for (let n = 0; n < rows; n++) {
        const y = s.y + s.h * (0.12 + n / rows);
        const a = 0.18 + bass * 0.55 + bands[Math.min(SLOT_N - 1, n)] * 0.25;
        ctx.fillStyle = `rgba(255, 186, 84, ${a})`;
        ctx.fillRect(s.x + s.w * 0.08, y, s.w * 0.84, Math.max(1.5, s.h * 0.035));
      }
    });
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach * 0.45);
    core.addColorStop(0, 'rgba(255, 244, 214, 0.95)');
    core.addColorStop(0.4, 'rgba(255, 176, 64, 0.55)');
    core.addColorStop(1, 'rgba(255, 140, 30, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, reach * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sparks = canvas._embers || (canvas._embers = Array.from({ length: 40 }, () => ({
      x: Math.random(), y: Math.random(), s: 0.45 + Math.random() * 1.8, v: 0.04 + Math.random() * 0.16, p: Math.random() * 8
    })));
    const surge = 0.65 + bass * 1.4;
    for (const sp of sparks) {
      sp.y -= sp.v * surge * 0.012;
      if (sp.y < -0.05) { sp.y = 1.05; sp.x = Math.random(); }
      const x = sp.x * w;
      const y = sp.y * h;
      const rad = (1.6 + sp.s * (1.4 + bass)) * dpr;
      const grd = ctx.createRadialGradient(x, y, 0, x, y, rad * 3.2);
      grd.addColorStop(0, 'rgba(255, 244, 210, 0.95)');
      grd.addColorStop(0.35, `rgba(255, 176, 64, ${0.55 + bass * 0.3})`);
      grd.addColorStop(1, 'rgba(255, 120, 20, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(x, y, rad * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 196, 110, ${0.25 + bass * 0.3})`;
      ctx.lineWidth = Math.max(1, dpr);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, Math.min(h, y + rad * (2.2 + sp.v * 8)));
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function mountSkin(host, man, radio) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = h('div', { class: 'hw-stage' });
  stage.style.setProperty('--hw-ar', man.aspect[0] + ' / ' + man.aspect[1]);
  stage.style.setProperty('--hw-aw', String(man.aspect[0]));
  stage.style.setProperty('--hw-ah', String(man.aspect[1]));
  const pal = man.palette || {};
  if (pal.lcdInk) stage.style.setProperty('--lcd-ink', pal.lcdInk);
  if (pal.lcdBg) stage.style.setProperty('--lcd-bg', pal.lcdBg);
  if (pal.lcdHi) stage.style.setProperty('--lcd-hi', pal.lcdHi);
  if (pal.lcdLo) stage.style.setProperty('--lcd-lo', pal.lcdLo);
  if (pal.lcdSpill) stage.style.setProperty('--lcd-spill', pal.lcdSpill);
  if (pal.lcdGlass) stage.style.setProperty('--lcd-glass', pal.lcdGlass);
  if (pal.lcdOff) stage.style.setProperty('--lcd-off', pal.lcdOff);
  if (pal.glow) stage.style.setProperty('--hw-glow', pal.glow);
  if (man.tone) stage.style.setProperty('--hw-tone', man.tone);

  const chassis = h('img', { class: 'hw-chassis', src: asset(man, man.chassis), alt: '', decoding: 'sync', draggable: 'false' });
  if (man.chassisFallback) chassis.addEventListener('error', () => { chassis.src = asset(man, man.chassisFallback); }, { once: true });
  const imgW = man.aspect[0], imgH = man.aspect[1];
  const overlay = h('svg:svg', { class: 'hw-overlay', viewBox: '0 0 ' + imgW + ' ' + imgH, preserveAspectRatio: 'none', 'aria-hidden': 'true' });

  const screen = h('div', { class: 'hw-screen' });
  place(screen, man.screen);
  if (pal.lcdBg) screen.style.setProperty('--lcd-bg', pal.lcdBg);
  if (pal.lcdInk) screen.style.setProperty('--lcd-ink', pal.lcdInk);

  const lcdFace = man.lcd?.face || 'amber';
  const flagEl = h('canvas', { class: 'hw-flag', 'aria-hidden': 'true' });
  const flagBtn = h('button', { class: 'hw-flagbtn', type: 'button', 'aria-label': 'Choose country', hidden: true }, flagEl);
  const stnBtn = h('button', { class: 'hw-stn', type: 'button' }, '—');
  const subEl = h('button', { class: 'hw-lcd-sub', type: 'button', 'aria-label': 'Choose country' }, '—');
  const sigEl = h('span', { class: 'hw-sig', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'), h('i'));
  const stEl = h('span', { class: 'hw-live' }, h('i', { 'aria-hidden': 'true' }), h('span', null, 'OFF'));
  const clockHm = h('span', { class: 'hw-clk-hm' }, '--:--');
  const clockAp = h('span', { class: 'hw-clk-ap' }, '');
  const dateEl = h('span', { class: 'hw-date' }, '—');
  const tempEl = h('span', { class: 'hw-temp' }, '—');
  const rateEl = h('span', { class: 'hw-rate' }, '');
  const volEl = h('span', { class: 'hw-vol' }, 'VOL 0%');
  const lvlEl = h('span', { class: 'hw-lvl' }, 'LEVEL — dB');
  const scope = h('canvas', { class: 'hw-scope', 'aria-hidden': 'true' });
  const peaks = { v: [], s: [], db: -48 };
  const hold = { v: 0, phase: 0 };
  const vfd = createVfdEngine();
  const saverCv = h('canvas', { class: 'hw-vfd-saver-cv', 'aria-hidden': 'true' });
  const saverTick = h('div', { class: 'hw-vfd-tick' }, h('span', { class: 'hw-vfd-tick-stn' }, '—'), h('span', { class: 'hw-vfd-tick-clk' }, '--:--'));
  const saverEl = h('div', { class: 'hw-vfd-saver', hidden: true, 'aria-hidden': 'true' }, saverCv, saverTick);
  const soft = h('div', { class: 'hw-soft' });
  const softBtns = {};
  for (const id of man.softkeys || ['stations', 'country', 'skin']) {
    const lab = SOFT[id] || [id, id];
    const b = h('button', { class: 'hw-softk', type: 'button', 'data-soft': id, 'aria-label': lab[0] },
      h('span', { class: 'sk-f' }, lab[0]), h('span', { class: 'sk-s' }, lab[1]));
    softBtns[id] = b;
    soft.append(b);
  }
  const linkIn = h('input', { class: 'hw-link', type: 'text', maxlength: 240, spellcheck: 'false', autocomplete: 'off', placeholder: 'PASTE LINK', 'aria-label': 'Paste a YouTube or stream link', hidden: true });
  const idMod = h('div', { class: 'hw-mod hw-id' }, flagBtn, h('div', { class: 'hw-idtxt' }, stnBtn, subEl));
  const clkMod = h('div', { class: 'hw-mod hw-clk' },
    h('div', { class: 'hw-clk-top' }, sigEl, stEl),
    h('div', { class: 'hw-clk-main' }, clockHm, clockAp),
    h('div', { class: 'hw-clk-sub' }, dateEl, tempEl));
  const telMod = h('div', { class: 'hw-mod hw-tel' }, rateEl, volEl, lvlEl);
  const bayMod = h('div', { class: 'hw-mod hw-bay' }, scope);
  const vfdFace = lcdFace === 'vfd';
  if (vfdFace) bayMod.append(clkMod);
  const lcd = vfdFace
    ? h('div', { class: 'hw-lcd' }, idMod, bayMod, telMod, linkIn, soft)
    : h('div', { class: 'hw-lcd' }, idMod, clkMod, telMod, bayMod, linkIn, soft);

  const q = h('input', { type: 'search', maxlength: 40, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Filter' });
  const qClear = h('button', { class: 'hw-pick-clear', type: 'button', 'aria-label': 'Clear search' }, '×');
  const qWrap = h('div', { class: 'hw-pick-q' }, q, qClear);
  const listEl = h('ul', { role: 'listbox' });
  const pickTitle = h('span', { class: 'hw-pick-title' }, '');
  const pickCount = h('span', { class: 'hw-pick-n', 'aria-live': 'polite' }, '');
  const pickBack = h('button', { class: 'hw-pick-back', type: 'button', 'aria-label': 'Back' }, 'BACK');
  const pickX = h('button', { class: 'hw-pick-x', type: 'button', 'aria-label': 'Close' }, '×');
  const pick = h('div', { class: 'hw-pick', hidden: true, role: 'dialog' },
    h('div', { class: 'hw-pick-h' }, pickBack, pickTitle, h('span', { class: 'sp' }), pickCount, pickX), qWrap, listEl);
  screen.append(lcd, saverEl, pick);
  const willysLayout = man.lcd?.layout === 'willys';
  const frameEl = h('div', { class: 'hw-frame', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
  const ruleEl = h('div', { class: 'hw-rule', 'aria-hidden': 'true' });
  const mq = h('div', { class: 'hw-mq' });
  const hudBar = h('i', { class: 'hw-hud-bar', hidden: true });
  for (let i = 0; i < 16; i++) hudBar.append(h('span'));
  const hudT = h('b', { class: 'hw-hud-t' }, '');
  const hudSub = h('i', { class: 'hw-hud-sub', hidden: true });
  const hud = h('div', { class: 'hw-hud', hidden: true }, hudT, hudSub, hudBar);
  const muteBadge = h('span', { class: 'hw-mute', hidden: true }, 'MUTED');
  const tickA = h('span', { class: 'hw-tick-run' });
  const tickB = h('span', { class: 'hw-tick-run', 'aria-hidden': 'true' });
  const ticker = h('div', { class: 'hw-tick', 'aria-hidden': 'true' }, h('div', { class: 'hw-tick-track' }, tickA, tickB));
  const face = h('div', { class: 'hw-face' });
  const metaRun = h('span', { class: 'hw-meta-run' }, '');
  const metaEl = h('div', { class: 'hw-meta' }, metaRun);
  let stnLab = null;
  if (willysLayout) {
    mq.append(stnBtn);
    clkMod.append(muteBadge);
    const timeLab = h('span', { class: 'hw-lab hw-lab-time', 'aria-hidden': 'true' }, 'TIME');
    const ctyLab = h('span', { class: 'hw-lab hw-lab-cty', 'aria-hidden': 'true' }, 'COUNTRY');
    stnLab = h('span', { class: 'hw-lab hw-lab-stn', 'aria-hidden': 'true' }, 'STATION');
    const ctyBox = h('div', { class: 'hw-box hw-box-cty' },
      h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }),
      ctyLab, idMod);
    const timeBox = h('div', { class: 'hw-box hw-box-time' },
      h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }),
      timeLab, clkMod);
    const stnBox = h('div', { class: 'hw-box hw-box-stn' },
      h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }), h('i', { 'aria-hidden': 'true' }),
      stnLab, mq, metaEl, hud);
    face.append(ctyBox, timeBox, stnBox);
    lcd.append(frameEl, ticker, face);
  }
  const pwrSlide = man.controls?.power?.slide === 'y' ? 'y' : 'x';
  const standbyClock = h('div', { class: 'hw-standby-clock' }, willysLayout ? '' : '--:--:--');
  const standbyAp = willysLayout ? h('span', { class: 'hw-standby-ap' }, '') : null;
  const standbyGreet = h('div', { class: 'hw-standby-greet' }, '');
  const igniteEl = h('div', { class: 'hw-ignite', hidden: true, 'aria-hidden': 'true' },
    h('b', null, 'IGNITION'),
    h('span', null, 'GPW 270915'));
  const standbyPwr = h('div', { class: 'hw-standby-pwr' },
    pwrSlide === 'x'
      ? h('span', { class: 'hw-standby-slide' }, h('i', { 'aria-hidden': 'true' }), h('b', null, '→'), h('em', null, 'OFF → ON'))
      : h('span', { class: 'hw-standby-ico', 'aria-hidden': 'true' }),
    h('span', { class: 'hw-standby-pwr-lab' }, 'PWR'),
    h('span', { class: 'hw-standby-ptr' }, '▼'));
  const standby = h('div', { class: 'hw-standby', hidden: true, 'aria-hidden': 'true' },
    h('div', { class: 'hw-standby-frame', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')),
    h('div', { class: 'hw-standby-top' },
      h('span', { class: 'hw-standby-tag' }, 'STANDBY'),
      h('span', { class: 'hw-standby-off' }, 'OFF')),
    h('div', { class: 'hw-standby-mid' },
      willysLayout ? h('div', { class: 'hw-standby-time' }, standbyClock, standbyAp) : standbyClock,
      standbyGreet),
    kpMark('hw-standby-mark'),
    standbyPwr);
  const pwrBox = man.controls?.power;
  if (pwrBox && man.screen) {
    const cx = ((pwrBox.x + pwrBox.w / 2) - man.screen.x) / man.screen.w;
    standby.style.setProperty('--pwr-x', (clamp(cx, 0.045, 0.92) * 100).toFixed(2) + '%');
  }
  screen.append(standby, igniteEl);
  const boot = mountBoot(screen, { unit: man.name || man.id, reduce });
  const willys = man.lcd?.layout === 'willys';
  let grilleCanvas = null;
  if (man.grilleViz && man.grille) {
    grilleCanvas = h('canvas', { class: 'hw-grille', 'aria-hidden': 'true' });
    grilleCanvas._slots = man.grilleSlots || null;
    place(grilleCanvas, man.grille);
  }

  const nodes = {};
  const mkKnob = (id, spec) => {
    const el = h('div', { class: 'hw-knob', role: 'slider', tabindex: '0', 'data-ctrl': id, 'data-action': spec.action, 'aria-label': LABEL[spec.action] || id });
    place(el, spec);
    const img = h('img', { src: asset(man, spec.sprite), alt: '', draggable: 'false', decoding: 'async' });
    const fx = h('div', { class: 'hw-knob-fx', 'aria-hidden': 'true' }, h('i', { class: 'hw-arc' }), h('i', { class: 'hw-notch' }));
    if (spec.arcRing) {
      const r = (spec.arcRadius ?? 0.85) * 50;
      const svg = h('svg:svg', { class: 'hw-arc-ring', viewBox: '0 0 100 100', 'aria-hidden': 'true' });
      const lit = h('svg:path', { class: 'hw-arc-lit', fill: 'none', 'stroke-width': String(((spec.arcWidth ?? 0.0167) * 100).toFixed(2)), 'stroke-linecap': 'butt' });
      svg.append(lit);
      el.dataset.arc = '1';
      el._arc = lit;
      el._arcR = r;
      el.append(img, svg, fx);
    } else el.append(img, fx);
    if (man.rotateKnobs) el.append(h('i', { class: 'hw-knob-tick', 'aria-hidden': 'true' }));
    if (pal.tickRing) {
      const n = spec.ticks || (spec.action === 'volume' ? 25 : 17);
      const cx = spec.cx ?? (spec.x + spec.w / 2) * imgW;
      const cy = spec.cy ?? (spec.y + spec.h / 2) * imgH;
      const span = spec.w * imgW;
      const r1 = (spec.tickInner || 0.55) * span;
      const r2 = (spec.tickOuter || 0.66) * span;
      const ring = h('svg:g', { class: 'hw-ticks', 'data-ctrl': id });
      for (let i = 0; i < n; i++) {
        const a = (-135 + 270 * i / Math.max(1, n - 1)) * Math.PI / 180;
        const c = Math.sin(a), s = Math.cos(a);
        ring.append(h('svg:line', {
          x1: (cx + c * r1).toFixed(2), y1: (cy - s * r1).toFixed(2),
          x2: (cx + c * r2).toFixed(2), y2: (cy - s * r2).toFixed(2)
        }));
      }
      overlay.append(ring);
      el._ticks = ring;
    }
    el._img = img;
    el._spec = spec;
    nodes[id] = el;
    stage.append(el);
    return el;
  };
  const mkBtn = (id, spec) => {
    const sw = spec.type === 'switch';
    const el = h('button', { class: sw ? 'hw-sw' : 'hw-btn', type: 'button', 'data-ctrl': id, 'data-action': spec.action, 'data-lit': spec.lit || '', 'data-glow': sw ? '' : (spec.glow || (spec.action === 'play' ? 'cap' : 'seam')), 'aria-label': spec.mem != null ? 'Memory ' + (spec.mem + 1) : (LABEL[spec.action] || id) });
    if (spec.mem != null) el.dataset.mem = String(spec.mem);
    if (spec.slide) el.dataset.slide = spec.slide;
    if (spec.side) el.dataset.side = spec.side;
    if (spec.tap) el.dataset.tap = spec.tap;
    if (spec.action === 'beam') el.setAttribute('aria-label', 'Headlamps');
    if (spec.action === 'signal') el.setAttribute('aria-label', spec.side === 'R' ? 'Right turn signal' : 'Left turn signal');
    place(el, spec);
    if (spec.sprite) {
      const img = h('img', { src: asset(man, spec.sprite), alt: '', draggable: 'false', decoding: 'async' });
      el.append(img);
      el._img = img;
    }
    if (willys && spec.action === 'mem') {
      el.append(h('img', { class: 'hw-memnum', src: asset(man, 'mem-' + (spec.mem + 1) + '.webp'), alt: '', draggable: 'false', decoding: 'async' }));
    } else if (!willys && (spec.lit === 'station' || spec.lit === 'mode' || spec.lit === 'country' || spec.lit === 'mem' || spec.lit === 'skin')) {
      el.append(h('i', { class: 'hw-pin', 'aria-hidden': 'true' }));
    }
    el._spec = spec;
    nodes[id] = el;
    stage.append(el);
    return el;
  };

  if (grilleCanvas) stage.append(chassis, grilleCanvas, overlay, screen);
  else stage.append(chassis, overlay, screen);
  let lamp = null;
  if (man.lamp) {
    lamp = h('i', { class: 'hw-lamp', 'aria-hidden': 'true' });
    place(lamp, man.lamp);
    stage.append(lamp);
  }
  const pilotSpecs = man.pilot?.lamps || (man.pilot?.off ? [{ id: 'amber', ...man.pilot }] : []);
  const pilots = pilotSpecs.map(spec => {
    const el = h('div', { class: 'hw-pilot', 'data-lamp': spec.id || 'amber', 'data-mode': 'off', 'aria-hidden': 'true' });
    place(el, spec);
    el.append(
      h('img', { src: asset(man, spec.off), alt: '', draggable: 'false', decoding: 'async' }),
      h('img', { class: 'hw-pilot-on', src: asset(man, spec.on), alt: '', draggable: 'false', decoding: 'async' })
    );
    stage.append(el);
    return el;
  });
  for (const [id, spec] of Object.entries(man.controls || {})) {
    if (spec.type === 'knob') mkKnob(id, spec);
    else mkBtn(id, spec);
  }
  const bits = {};
  for (const bit of man.bits || []) {
    const img = h('img', { class: 'hw-bit', src: asset(man, bit.sprite), alt: '', draggable: 'false', decoding: 'async', 'data-bit': bit.id });
    place(img, bit);
    if (bit.travel) img.style.setProperty('--pwr-travel', ((bit.travel / bit.w) * 100).toFixed(3) + '%');
    img.hidden = bit.when === 'playing' || bit.when === 'off' || bit.when === 'powered' || bit.when === 'blink' || bit.when === 'shuffle' || bit.when === 'muted' || bit.when === 'pulse-prev' || bit.when === 'pulse-next' || bit.when === 'skin';
    stage.append(img);
    bits[bit.id] = { el: img, spec: bit };
  }
  if (bits.pwrTrack && nodes.power?._img) nodes.power._img.hidden = true;
  const lcdLayout = man.lcd?.layout || 'tactical';
  const root = h('div', { class: 'hw', 'data-off': '0', 'data-ticks': pal.tickRing ? '1' : '0', 'data-lcd': lcdLayout, 'data-face': lcdFace, 'data-rotate': man.rotateKnobs ? '1' : '0' }, stage);
  root.style.setProperty('--hw-ar', man.aspect[0] + ' / ' + man.aspect[1]);
  if (man.tone) {
    root.style.setProperty('--hw-tone', man.tone);
    document.documentElement.style.setProperty('--hw-tone', man.tone);
  }
  host.append(root);

  let pickKind = '';
  let hits = [];
  let act = 0;
  let expandT = 0;
  let pickPaint = '';
  const canExpand = kind => kind === 'country' || kind === 'stations' || (kind === 'skin' && !!expandSpec.skin);
  const expandSpec = man.pickExpand || {};
  const applyScreen = expanded => {
    if (!expanded) {
      place(screen, man.screen);
      screen.classList.remove('hw-expand');
      root.classList.remove('hw-picking');
      root.dataset.pick = '';
      return;
    }
    const s = man.screen;
    const skinBox = pickKind === 'skin' ? expandSpec.skin : null;
    const pad = expandSpec.pad ?? 0.012;
    const bottom = skinBox?.bottom ?? expandSpec.bottom ?? Math.min(0.96, s.y + s.h + 0.52);
    const left = skinBox?.x ?? Math.max(0.018, s.x - pad);
    const width = skinBox?.w ?? Math.min(0.964, s.w + pad * 2);
    screen.style.left = pct(left);
    screen.style.top = pct(s.y);
    screen.style.width = pct(width);
    screen.style.height = pct(Math.max(s.h, bottom - s.y));
    screen.classList.add('hw-expand');
    root.classList.add('hw-picking');
    root.dataset.pick = pickKind;
  };
  const finishClose = () => {
    expandT = 0;
    pick.hidden = true;
    pickKind = '';
    applyScreen(false);
    sync();
  };
  const closePick = () => {
    if (expandT) return; // collapse already running; sync() must not re-enter
    if (pick.hidden && !pickKind && !screen.classList.contains('hw-expand')) return;
    const collapsing = screen.classList.contains('hw-expand');
    pickKind = '';
    if (collapsing && !reduce.matches) {
      place(screen, man.screen);
      expandT = setTimeout(finishClose, 200);
      sync();
      return;
    }
    finishClose();
  };
  const POPULAR = ['US', 'BG', 'GB', 'JP', 'DE', 'FR'];
  const flagFor = cc => radio.flagFor ? radio.flagFor(cc) : '';
  const countryRow = (c, i, cur) => {
    const img = h('img', { class: 'hw-pick-flag', alt: '', decoding: 'async', src: flagFor(c.cc) });
    img.addEventListener('error', () => { img.hidden = true; });
    return h('li', { role: 'option', 'data-cc': c.cc, 'aria-selected': String(i === act), class: cur ? 'cur' : '' },
      h('span', { class: 'hw-pick-mark', 'aria-hidden': 'true' }, cur ? '▶' : ''),
      img,
      h('span', { class: 'hw-pick-main' }, h('b', null, c.name), h('small', null, c.cc)));
  };
  const stationRow = (x, k, state) => {
    const cur = x.i === state.idx;
    const live = cur && (state.status === 'live' || state.status === 'buffering');
    const sub = [x.s.tag, x.s.kbps ? x.s.kbps + ' KBPS' : '', x.s.codec].filter(Boolean).join(' · ');
    return h('li', { role: 'option', 'data-i': String(x.i), 'aria-selected': String(k === act), class: cur ? 'cur' : '' },
      h('span', { class: 'hw-pick-mark', 'aria-hidden': 'true' }, cur ? '▶' : ''),
      h('span', { class: 'hw-pick-num' }, String(x.i + 1).padStart(2, '0')),
      h('span', { class: 'hw-pick-main' }, h('b', null, x.s.name), h('small', null, sub || 'STATION')),
      cur ? h('span', { class: 'hw-pick-badge' }, live ? 'LIVE' : '▶') : null);
  };
  const pickSig = () => {
    const s = radio.state();
    const t = q.value.trim().toLowerCase();
    if (pickKind === 'country') return 'c|' + t + '|' + act + '|' + s.cc + '|' + radio.countries().map(c => c.cc).join(',');
    if (pickKind === 'favs') return 'f|' + t + '|' + act + '|' + radio.presets().map(p => (p?.name || '') + ':' + (p?.cur ? 1 : 0)).join(',');
    if (pickKind === 'skin') return 'k|' + t + '|' + act + '|' + s.skin + '|' + radio.skins().map(x => x.id).join(',');
    return 's|' + t + '|' + act + '|' + s.idx + '|' + s.status + '|' + radio.stations().map(x => x.id).join(',');
  };
  const revealPick = el => {
    if (!el) return;
    const box = listEl.getBoundingClientRect(), row = el.getBoundingClientRect();
    if (row.top < box.top) listEl.scrollTop -= box.top - row.top;
    else if (row.bottom > box.bottom) listEl.scrollTop += row.bottom - box.bottom;
  };
  const renderPick = (follow = true) => {
    const y = listEl.scrollTop;
    const t = q.value.trim().toLowerCase();
    const state = radio.state();
    qClear.hidden = !q.value;
    if (pickKind === 'country') {
      const all = radio.countries().filter(c => !t || c.name.toLowerCase().includes(t) || c.cc.toLowerCase() === t);
      const rows = [];
      hits = [];
      if (!t) {
        const pinned = [];
        const cur = all.find(c => c.cc === state.cc);
        if (cur) pinned.push(cur);
        for (const cc of POPULAR) {
          const hit = all.find(c => c.cc === cc);
          if (hit && !pinned.some(c => c.cc === hit.cc)) pinned.push(hit);
        }
        if (pinned.length) {
          rows.push(h('li', { class: 'hw-pick-sec', 'aria-hidden': 'true' }, 'QUICK PICKS'));
          for (const c of pinned) { hits.push(c); rows.push(countryRow(c, hits.length - 1, c.cc === state.cc)); }
          rows.push(h('li', { class: 'hw-pick-sec', 'aria-hidden': 'true' }, 'ALL COUNTRIES'));
        }
        const pinnedCc = new Set(pinned.map(c => c.cc));
        for (const c of all) if (!pinnedCc.has(c.cc)) { hits.push(c); rows.push(countryRow(c, hits.length - 1, c.cc === state.cc)); }
      } else {
        hits = all;
        rows.push(...all.map((c, i) => countryRow(c, i, c.cc === state.cc)));
      }
      listEl.replaceChildren(...(rows.length ? rows : [h('li', { 'aria-disabled': 'true' }, 'NO MATCH')]));
      pickCount.textContent = String(hits.length);
    } else if (pickKind === 'favs') {
      hits = radio.presets().map((p, i) => ({ p, i })).filter(x => !t || (x.p?.name || '').toLowerCase().includes(t) || ('m' + (x.i + 1)).includes(t));
      listEl.replaceChildren(...hits.map((x, k) => h('li', { role: 'option', 'data-mem': String(x.i), 'aria-selected': String(k === act), class: x.p?.cur ? 'cur' : '' },
        h('span', { class: 'hw-pick-mark', 'aria-hidden': 'true' }, x.p?.cur ? '▶' : ''),
        h('span', { class: 'hw-pick-main' }, h('b', null, 'M' + (x.i + 1)), h('small', null, x.p?.name || 'EMPTY')))));
      pickCount.textContent = String(hits.length);
    } else if (pickKind === 'skin') {
      hits = radio.skins().filter(s => !t || s.name.toLowerCase().includes(t));
      listEl.replaceChildren(...hits.map((s, i) => h('li', { role: 'option', 'data-skin': s.id, 'aria-selected': String(i === act), class: (s.id === state.skin ? 'cur ' : '') + 'hw-skin-row' },
        h('span', { class: 'hw-pick-mark', 'aria-hidden': 'true' }, s.id === state.skin ? '▶' : ''),
        h('span', { class: 'hw-pick-main hw-pick-skin' },
          h('b', null, s.name),
          skinSubtitle(s) ? h('small', null, skinSubtitle(s)) : null))));
      pickCount.textContent = String(hits.length);
    } else {
      hits = radio.stations().map((s, i) => ({ s, i })).filter(x => !t || x.s.name.toLowerCase().includes(t) || (x.s.tag || '').toLowerCase().includes(t));
      listEl.replaceChildren(...(hits.length ? hits.map((x, k) => stationRow(x, k, state)) : [h('li', { 'aria-disabled': 'true' }, 'NO MATCH')]));
      pickCount.textContent = String(hits.length);
    }
    act = clamp(act, 0, Math.max(0, hits.length - 1));
    if (follow) revealPick(listEl.querySelector('li[aria-selected=true]'));
    else listEl.scrollTop = y;
    pickPaint = pickSig();
  };
  const openPick = kind => {
    if (kind === 'station') kind = 'stations';
    if (!radio.state().powered && kind !== 'skin') return;
    if (expandT) { clearTimeout(expandT); expandT = 0; }
    pickKind = kind; pick.hidden = false; q.value = ''; act = 0;
    if (kind === 'skin') {
      const cur = radio.skins().findIndex(s => s.id === radio.state().skin);
      if (cur >= 0) act = cur;
    }
    pickTitle.textContent = kind === 'country' ? 'Country' : kind === 'favs' ? 'Favs' : kind === 'skin' ? 'Skin' : 'Stations';
    q.placeholder = 'SEARCH ' + pickTitle.textContent.toUpperCase();
    q.hidden = kind === 'favs' || kind === 'skin';
    qWrap.hidden = q.hidden;
    qClear.hidden = true;
    applyScreen(canExpand(kind));
    renderPick();
    if (document.documentElement.dataset.layout !== 'mobile' && !q.hidden) q.focus({ preventScroll: true });
    sync();
  };
  const chooseHit = () => {
    const hit = hits[act]; if (!hit) return;
    if (pickKind === 'country') radio.setCountry(hit.cc);
    else if (pickKind === 'favs') radio.preset(hit.i);
    else if (pickKind === 'skin') radio.setSkin(hit.id);
    else {
      const wasLive = radio.state().status === 'live' || radio.state().status === 'buffering';
      radio.tuneTo(hit.i);
      if (!wasLive) radio.play();
    }
    closePick();
  };
  const togglePick = kind => pick.hidden || pickKind !== kind ? openPick(kind) : closePick();
  const submitLink = () => { const v = linkIn.value.trim(); if (v) radio.loadLink(v); };
  linkIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitLink(); } });
  const openStations = () => radio.state().src === 'raptor' ? togglePick('favs') : togglePick('stations');
  const openCountry = () => {
    if (!radio.state().powered) return;
    if (radio.state().src === 'raptor') { linkIn.hidden = false; linkIn.focus({ preventScroll: true }); }
    else togglePick('country');
  };
  stnBtn.addEventListener('click', openStations);
  flagBtn.addEventListener('click', openCountry);
  subEl.addEventListener('click', openCountry);
  softBtns.stations?.addEventListener('click', openStations);
  softBtns.favs?.addEventListener('click', () => togglePick('favs'));
  softBtns.country?.addEventListener('click', openCountry);
  const takeDrop = e => {
    const raw = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text') || '';
    if (!raw.trim()) return;
    e.preventDefault();
    radio.toggleSrc?.('raptor');
    radio.loadLink(raw.trim().split(/\s+/)[0]);
  };
  root.addEventListener('dragover', e => { e.preventDefault(); });
  root.addEventListener('drop', takeDrop);
  softBtns.skin?.addEventListener('click', () => togglePick('skin'));
  softBtns.mode?.addEventListener('click', () => { if (radio.state().powered) radio.toggleSrc(); });
  pickX.addEventListener('click', closePick);
  pickBack.addEventListener('click', closePick);
  qClear.addEventListener('click', () => { q.value = ''; act = 0; renderPick(); q.focus({ preventScroll: true }); });
  q.addEventListener('input', () => { act = 0; renderPick(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closePick(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); act = clamp(act + 1, 0, hits.length - 1); renderPick(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); act = clamp(act - 1, 0, hits.length - 1); renderPick(); }
    else if (e.key === 'Enter') { e.preventDefault(); chooseHit(); }
  });
  const isolatePickScroll = e => { if (!pick.hidden) e.stopPropagation(); };
  pick.addEventListener('wheel', isolatePickScroll, { passive: true });
  pick.addEventListener('touchmove', isolatePickScroll, { passive: true });
  listEl.addEventListener('click', e => {
    const li = e.target.closest('li'); if (!li) return;
    if (li.dataset.cc) { radio.setCountry(li.dataset.cc); closePick(); }
    else if (li.dataset.mem != null) { radio.preset(+li.dataset.mem); closePick(); }
    else if (li.dataset.skin) { radio.setSkin(li.dataset.skin); closePick(); }
    else if (li.dataset.i != null) {
      const wasLive = radio.state().status === 'live' || radio.state().status === 'buffering';
      radio.tuneTo(+li.dataset.i);
      if (!wasLive) radio.play();
      closePick();
    }
  });

  const bindKnob = el => {
    const action = el._spec.action;
    el.setAttribute('aria-label', action === 'volume' ? 'Volume' : 'Tune');
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', '100');
    const step = d => {
      const s = radio.state();
      if (!s.powered) return;
      if (action === 'volume') radio.setVol(s.vol + d * 4);
      else radio.step(d);
      markTurning(el);
    };
    let drag = null;
    const polar = (e, box) => Math.atan2(e.clientY - (box.top + box.height / 2), e.clientX - (box.left + box.width / 2));
    el.addEventListener('pointerdown', e => {
      if (!radio.state().powered) return;
      const box = el.getBoundingClientRect();
      drag = { id: e.pointerId, a0: polar(e, box), y0: e.clientY, last: 0, moved: false, box, mode: '' };
      try { el.setPointerCapture(e.pointerId); } catch {}
    });
    el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dy = drag.y0 - e.clientY;
      const a = polar(e, drag.box);
      let da = (a - drag.a0) * 180 / Math.PI;
      if (da > 180) da -= 360; if (da < -180) da += 360;
      if (!drag.mode && (Math.abs(dy) > 6 || Math.abs(da) > 8)) drag.mode = Math.abs(dy) >= Math.abs(da) ? 'v' : 'c';
      const raw = drag.mode === 'v' ? dy / 7 : da / (action === 'volume' ? 8 : 14);
      const n = Math.trunc(raw - drag.last);
      if (!n) return;
      drag.moved = true; drag.last += n;
      step(n);
    });
    const end = e => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const tapped = !drag.moved;
      drag = null;
      if (tapped && action === 'tune') step(e?.shiftKey ? -1 : 1);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', () => { drag = null; });
    el.addEventListener('wheel', e => { e.preventDefault(); if (!e.deltaY) return; step(e.deltaY > 0 ? -1 : 1); }, { passive: false });
    el.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); step(-1); }
      else if ((e.key === 'Enter' || e.key === ' ') && action === 'tune') { e.preventDefault(); step(1); }
    });
  };
  for (const el of Object.values(nodes)) if (el.classList.contains('hw-knob')) bindKnob(el);

  const pulse = el => {
    el.classList.add('pulse');
    clearTimeout(el._pulse);
    el._pulse = setTimeout(() => el.classList.remove('pulse'), 180);
  };
  const bindBtn = (el, fn) => {
    const down = () => el.classList.add('down');
    const up = () => el.classList.remove('down');
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', fn);
  };
  let pwrDragT = null;
  const bindPower = el => {
    const axis = el.dataset.slide;
    // UNIT-07 slides on tap. A drag handler here would capture the pointer and block page scroll.
    if (axis !== 'y') {
      bindBtn(el, () => radio.setPower(!radio.state().powered));
      return;
    }
    const thumb = bits.pwrThumb?.el;
    let drag = null;
    let fromPointer = false;
    const paint = (t, dragging) => {
      if (!thumb) return;
      thumb.classList.toggle('dragging', !!dragging);
      thumb.style.setProperty('--pwr-t', clamp(t, 0, 1).toFixed(3));
    };
    const travelPx = () => {
      const spec = bits.pwrThumb?.spec;
      return Math.max(1, (spec?.travel || 0) * stage.getBoundingClientRect().width);
    };
    const settle = next => {
      pwrDragT = null;
      thumb?.classList.remove('dragging');
      if (next !== radio.state().powered) radio.setPower(next);
      else sync();
    };
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      fromPointer = false;
      const t0 = radio.state().powered ? 1 : 0;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t0, t: t0, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch {}
      if (axis === 'x') { pwrDragT = t0; paint(t0, false); }
    });
    el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true;
      if (axis !== 'x') return;
      drag.t = clamp(drag.t0 + dx / travelPx(), 0, 1);
      pwrDragT = drag.t;
      paint(drag.t, true);
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      const moved = drag.moved || Math.hypot(dx, dy) >= 6;
      const wasOn = drag.t0 >= 0.5;
      let next = wasOn;
      if (!moved) next = !wasOn;
      else if (axis === 'x') next = drag.t >= 0.5;
      else if (axis === 'y' && Math.abs(dy) > Math.abs(dx)) next = dy < 0;
      drag = null;
      fromPointer = true;
      settle(next);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const wasOn = drag.t0 >= 0.5;
      drag = null;
      fromPointer = true;
      settle(wasOn);
    });
    el.addEventListener('click', e => {
      if (fromPointer) { fromPointer = false; e.preventDefault(); return; }
      radio.setPower(!radio.state().powered);
    });
  };
  for (const el of Object.values(nodes)) {
    if (!el.classList.contains('hw-btn') && !el.classList.contains('hw-sw')) continue;
    const action = el._spec.action;
    if (action === 'power') bindPower(el);
    else if (action === 'play') bindBtn(el, () => { if (radio.state().powered) radio.play(); });
    else if (action === 'stop') bindBtn(el, () => { if (radio.state().powered) radio.stop(); });
    else if (action === 'prev') bindBtn(el, () => { if (!radio.state().powered) return; pulse(el); pulsePrev = true; sync(); radio.prev(); setTimeout(() => { pulsePrev = false; sync(); }, 220); });
    else if (action === 'next') bindBtn(el, () => { if (!radio.state().powered) return; pulse(el); pulseNext = true; sync(); radio.next(); setTimeout(() => { pulseNext = false; sync(); }, 220); });
    else if (action === 'station') bindBtn(el, () => { if (radio.state().powered) openStations(); });
    else if (action === 'mode') bindBtn(el, () => { if (radio.state().powered) radio.toggleSrc(); });
    else if (action === 'country') bindBtn(el, openCountry);
    else if (action === 'skin') bindBtn(el, () => togglePick('skin'));
    else if (action === 'shuffle') bindBtn(el, () => { if (!radio.state().powered) return; flashDig(); radio.shuffle?.(); });
    else if (action === 'mute') bindBtn(el, () => { if (radio.state().powered) radio.toggleMute?.(); });
    else if (action === 'viz') bindBtn(el, () => { if (radio.state().powered) cycleViz(); });
    else if (action === 'beam') bindBtn(el, () => cycleBeam());
    else if (action === 'signal') bindBtn(el, () => tapSignal(el.dataset.side || 'L'));
    else if (action === 'mem') {
      let hold = 0, held = false;
      el.addEventListener('pointerdown', () => {
        if (!radio.state().powered) return;
        held = false;
        clearTimeout(hold);
        hold = setTimeout(() => {
          held = true;
          const n = +el.dataset.mem;
          radio.storePreset(n);
          const slot = radio.state().presets?.[n];
          if (!slot || !slot.name) return;
          showHud('MEM ' + (n + 1) + ' SAVED · ' + slot.name, 1800);
          el.classList.remove('mem-ack');
          void el.offsetWidth;
          el.classList.add('mem-ack');
          clearTimeout(el._ack);
          el._ack = setTimeout(() => el.classList.remove('mem-ack'), 480);
        }, 900);
      });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => clearTimeout(hold));
      bindBtn(el, () => { if (held) { held = false; return; } if (radio.state().powered) radio.preset(+el.dataset.mem); });
    }
  }

  let scopeRaf = 0;
  const hifi = lcdFace === 'vfd';
  let saverOn = false;
  let saverAt = 0;
  let idleAt = performance.now();
  let swallowClick = false;
  const overlayOpen = () => !pick.hidden || (!linkIn.hidden && radio.state().src === 'raptor');
  const playingNow = (s = radio.state()) => !!(s.powered && s.status === 'live');
  const canSaver = (s = radio.state()) => hifi && playingNow(s) && !overlayOpen();
  const saverScene = () => Math.floor(((performance.now() - saverAt) / VFD_SCENE_MS) % VFD_SCENES);
  const paintSaverTick = (s = radio.state()) => {
    const clk = splitClock(s.localTime);
    saverTick.querySelector('.hw-vfd-tick-stn').textContent = (s.station || '—').toUpperCase();
    saverTick.querySelector('.hw-vfd-tick-clk').textContent = [clk.hm, clk.ap].filter(Boolean).join(' ');
  };
  const setSaver = on => {
    if (!hifi) return;
    const next = !!on && canSaver();
    saverOn = next;
    saverEl.hidden = !next;
    root.dataset.vfdSaver = next ? '1' : '0';
    if (next) {
      saverAt = performance.now();
      paintSaverTick();
    } else idleAt = performance.now();
  };
  const noteIdle = () => { idleAt = performance.now(); };
  const wakeSaver = () => {
    if (!saverOn) { noteIdle(); return false; }
    setSaver(false);
    return true;
  };
  const maybeSaver = s => {
    if (!hifi) return;
    if (!canSaver(s)) { if (saverOn) setSaver(false); else noteIdle(); return; }
    if (!saverOn && performance.now() - idleAt >= vfdIdleMs()) setSaver(true);
  };
  const paintVfdLevel = (s, engine) => {
    if (!hifi) return;
    lvlEl.textContent = liveOn(s) && !s.muted && (s.vol || 0) > 0
      ? ('LEVEL ' + levelDb(Math.max(0.001, engine.level || 0.04)) + ' dB')
      : 'LEVEL — dB';
  };
  const paintScope = () => {
    const state = radio.state();
    const meter = radio.meter ? radio.meter() : { live: false, real: false, level: state.level || 0 };
    if (hifi) {
      const box = (saverOn ? saverCv : scope).getBoundingClientRect();
      const bands = box.width > 280 ? 24 : box.width > 200 ? 20 : 16;
      stepVfd(vfd, state, meter, performance.now(), bands);
      maybeSaver(state);
      if (saverOn) {
        paintSaverTick(state);
        drawVfdSaver(saverCv, state, meter, vfd, saverScene());
      } else drawVfdAnalyzer(scope, state, vfd, reduce.matches);
      paintVfdLevel(state, vfd);
      return;
    }
    if (man.scope === 'wave') drawWave(scope, state, meter, hold);
    else drawSpectrum(scope, state, meter, peaks);
  };
  const runScope = () => {
    paintScope();
    paintPilot();
    if (document.hidden || (reduce.matches && !hifi)) { scopeRaf = 0; return; }
    scopeRaf = requestAnimationFrame(runScope);
  };
  const onVis = () => {
    if (!document.hidden && man.scope !== 'none' && !scopeRaf) runScope();
  };
  document.addEventListener('visibilitychange', onVis);

  const litOn = (el, state) => {
    const lit = el.dataset.lit;
    const playing = state.status === 'live' || state.status === 'buffering';
    if (lit === 'play') return state.powered && playing;
    if (lit === 'stop') return state.powered && !playing;
    if (lit === 'station') return pickKind === 'stations' && !pick.hidden;
    if (lit === 'mode') return state.src === 'raptor';
    if (lit === 'skin') return pickKind === 'skin' && !pick.hidden;
    if (lit === 'country') return pickKind === 'country' && !pick.hidden;
    if (lit === 'mem') {
      const slot = state.presets?.[+el.dataset.mem];
      if (willys) return !!(state.powered && slot && slot.cur);
      return !!(slot && (slot.cur || slot.name));
    }
    if (lit === 'shuffle') return !!state.shuffle;
    if (lit === 'mute') return !!state.muted;
    return false;
  };

  let wasPowered = radio.state().powered;
  let vizMode = 0;
  let vizPhase = 0;
  let greetIdx = 0;
  let greetTimer = 0;
  let igniting = false;
  let igniteTimers = [];
  let blinkOn = false;
  let pulsePrev = false;
  let pulseNext = false;
  let digOn = false;
  let digTimer = 0;
  let tickKey = '';
  const BEAMS = ['sync', 'blackout', 'low', 'high'];
  const BEAM_HUD = { low: 'HEADLAMPS · LOW BEAM', high: 'HEADLAMPS · HIGH BEAM', sync: 'LIGHTS · AUDIO SYNC', blackout: 'HEADLAMPS · BLACKOUT' };
  let beam = 'sync';
  let sig = 'off';
  let fil = { l: 1, r: 1, b: 0, hiL: 0, hiR: 0, flash: 0, at: 0 };
  let hudTimer = 0;
  let clickCtx = null;
  const LAMP_IDS = new Set(['headlightL', 'headlightR', 'headlightLHi', 'headlightRHi', 'blinkerL', 'blinkerR']);
  function showHud(text, ms, bar, sub) {
    if (!willys) return;
    hud.hidden = false;
    hudT.textContent = text;
    if (sub) { hudSub.hidden = false; hudSub.textContent = sub; }
    else hudSub.hidden = true;
    root.dataset.hud = '1';
    if (bar == null) hudBar.hidden = true;
    else {
      hudBar.hidden = false;
      const n = hudBar.children.length;
      const litN = Math.round(clamp(bar, 0, 1) * n);
      [...hudBar.children].forEach((el, i) => el.classList.toggle('on', i < litN));
    }
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => { hud.hidden = true; root.dataset.hud = '0'; }, ms);
  }
  function markTurning(el) {
    if (!willys) return;
    el.classList.add('turning');
    clearTimeout(el._turn);
    el._turn = setTimeout(() => el.classList.remove('turning'), 700);
    const s = radio.state();
    if (el._spec.action === 'volume') showHud('VOL ' + s.vol + '%', 900, s.vol / 100);
    else showHud('TUNE · ' + (s.station || '—'), 900);
  }
  function relay(kind) {
    const s = radio.state();
    if (s.muted || !s.vol) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      clickCtx = clickCtx || new AC();
      const dur = kind === 'tick' ? 0.016 : 0.035;
      const buf = clickCtx.createBuffer(1, Math.max(1, Math.floor(clickCtx.sampleRate * dur)), clickCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
      const src = clickCtx.createBufferSource();
      const filter = clickCtx.createBiquadFilter();
      const gain = clickCtx.createGain();
      filter.type = 'bandpass';
      filter.frequency.value = kind === 'tick' ? 1500 : 380;
      filter.Q.value = 0.6;
      gain.gain.value = kind === 'tick' ? 0.025 : 0.07;
      src.buffer = buf;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(clickCtx.destination);
      src.start();
    } catch { /* the click is optional */ }
  }
  const slew = (cur, target, dt) => cur + (target - cur) * (1 - Math.exp(-dt / (target > cur ? 0.055 : 0.22)));
  const setOp = (el, v) => { if (!el) return; el.hidden = false; el.style.opacity = String(clamp(v, 0, 1)); };
  function applyLamps(s) {
    if (!willys) return;
    root.dataset.beam = beam;
    root.dataset.sig = sig;
    const driven = !!s.powered && !igniting && (beam === 'sync' || sig !== 'off' || !!s.muted);
    root.dataset.lamp = driven ? 'driven' : 'steady';
    const lowL = bits.headlightL?.el, lowR = bits.headlightR?.el;
    const hiL = bits.headlightLHi?.el, hiR = bits.headlightRHi?.el;
    const bL = bits.blinkerL?.el, bR = bits.blinkerR?.el;
    if (!lowL) return;
    if (!s.powered) {
      for (const el of [lowL, lowR, hiL, hiR, bL, bR]) if (el) { el.hidden = true; el.style.opacity = '0'; }
      return;
    }
    if (igniting) {
      lowL.hidden = false; lowR.hidden = false;
      lowL.style.opacity = lowR.style.opacity = 'var(--hl, 1)';
      if (hiL) { hiL.hidden = true; hiR.hidden = true; }
      if (bL) { bL.hidden = !blinkOn; bR.hidden = !blinkOn; bL.style.opacity = bR.style.opacity = '1'; }
      return;
    }
    if (driven) return;
    const lo = beam === 'high' ? 1 : beam === 'low' ? 0.5 : 0;
    const hi = beam === 'high' ? 1 : 0;
    setOp(lowL, lo); setOp(lowR, lo); setOp(hiL, hi); setOp(hiR, hi);
    if (bL) { bL.hidden = true; bR.hidden = true; }
  }
  function paintLamps() {
    const s = radio.state();
    const hazard = !!s.muted;
    if (!willys || !s.powered || igniting || (!hazard && beam !== 'sync' && sig === 'off')) return;
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, fil.at ? now - fil.at : 0.016);
    fil.at = now;
    const meter = radio.meter ? radio.meter() : {};
    const playing = (s.status === 'live' || s.status === 'buffering') && !s.muted;
    if (beam === 'sync') {
      const e = meter.real && meter.left != null
        ? { l: meter.left, r: meter.right || 0, bass: meter.bass || 0 }
        : simStereo(now, s.vol, playing);
      fil.l = slew(fil.l, 0.14 + 0.86 * e.l, dt);
      fil.r = slew(fil.r, 0.14 + 0.86 * e.r, dt);
      fil.hiL = slew(fil.hiL, e.l * 0.55, dt);
      fil.hiR = slew(fil.hiR, e.r * 0.55, dt);
      fil.b = slew(fil.b, sig === 'off' && !hazard ? e.bass : 0, dt);
    }
    const steadyLo = beam === 'high' ? 1 : beam === 'low' ? 0.5 : 0;
    const steadyHi = beam === 'high' ? 1 : 0;
    setOp(bits.headlightL?.el, beam === 'sync' ? fil.l : steadyLo);
    setOp(bits.headlightR?.el, beam === 'sync' ? fil.r : steadyLo);
    setOp(bits.headlightLHi?.el, beam === 'sync' ? fil.hiL : steadyHi);
    setOp(bits.headlightRHi?.el, beam === 'sync' ? fil.hiR : steadyHi);
    if (hazard) {
      const period = 0.78;
      const on = ((now % period) / period) < 0.46 ? 1 : 0;
      setOp(bits.blinkerL?.el, on);
      setOp(bits.blinkerR?.el, on);
    } else if (sig !== 'off') {
      const ph = (now % (1 / 1.2)) * 1.2;
      const flash = Math.pow(Math.max(0, Math.sin(ph * Math.PI)), 1.35);
      if (flash > 0.25 && fil.flash <= 0.25) relay('tick');
      fil.flash = flash;
      setOp(bits.blinkerL?.el, sig === 'right' ? 0 : flash);
      setOp(bits.blinkerR?.el, sig === 'left' ? 0 : flash);
    } else setOp(bits.blinkerL?.el, fil.b), setOp(bits.blinkerR?.el, fil.b);
  }
  function cycleBeam() {
    if (!radio.state().powered || igniting) return;
    const at = BEAMS.indexOf(beam);
    beam = BEAMS[(at < 0 ? 0 : at + 1) % BEAMS.length];
    relay('click');
    showHud(BEAM_HUD[beam], 1400);
    sync();
  }
  function tapSignal(side) {
    if (!radio.state().powered || igniting) return;
    const was = sig;
    if (sig === 'hazard') sig = 'off';
    else if (sig === 'off') sig = side === 'R' ? 'right' : 'left';
    else if ((sig === 'left' && side !== 'R') || (sig === 'right' && side === 'R')) sig = 'off';
    else sig = 'hazard';
    relay('click');
    const text = sig === 'left' ? 'LEFT SIGNAL' : sig === 'right' ? 'RIGHT SIGNAL' : sig === 'hazard' ? 'HAZARDS · ON' : was === 'hazard' ? 'HAZARDS · OFF' : (side === 'R' ? 'RIGHT SIGNAL · OFF' : 'LEFT SIGNAL · OFF');
    showHud(text, 1400);
    sync();
  }
  const cycleViz = () => {
    vizMode = (vizMode + 1) % VIZ_MODES.length;
    if (willys) showHud(VIZ_HUD[vizMode], 1400);
    paintGrille();
  };
  const clearIgnite = () => {
    igniteTimers.forEach(id => clearTimeout(id));
    igniteTimers = [];
    igniting = false;
    blinkOn = false;
    igniteEl.hidden = true;
    root.dataset.ignite = '0';
    root.style.setProperty('--hl', '1');
    root.style.setProperty('--badge', '1');
    fil.l = fil.r = 0.55;
    fil.hiL = fil.hiR = 0.12;
  };
  function flashDig() {
    if (!willys) return;
    digOn = true;
    const el = bits.ledDig?.el;
    if (el) {
      el.hidden = false;
      el.style.transition = 'none';
      el.style.opacity = '1';
      void el.offsetWidth;
      el.style.transition = 'opacity .52s cubic-bezier(.22,.7,.2,1)';
      el.style.opacity = '0';
    }
    showHud('DIG · SHUFFLE', 900);
    clearTimeout(digTimer);
    digTimer = setTimeout(() => {
      digOn = false;
      if (el) { el.hidden = true; el.style.opacity = '0'; }
    }, 540);
  }
  const fillTick = (el, lines) => {
    el.replaceChildren();
    lines.forEach(([text, lang], i) => {
      if (i) el.append(h('span', { class: 'hw-tick-sep', 'aria-hidden': 'true' }, '★'));
      const span = h('span', null, text);
      span.lang = lang;
      span.dataset.lang = lang;
      el.append(span);
    });
  };
  const paintTicker = () => {
    if (!willys) return;
    const now = new Date();
    const key = now.getMonth() === 4 && now.getDate() === 10 ? 'bday' : 'all';
    if (tickKey === key && tickA.childNodes.length) return;
    tickKey = key;
    const lines = tributeMessages(now);
    fillTick(tickA, lines);
    fillTick(tickB, lines);
  };
  const later = (ms, fn) => { igniteTimers.push(setTimeout(fn, ms)); };
  const startIgnition = () => {
    clearIgnite();
    if (!willys) { boot.start(); return; }
    igniting = true;
    root.dataset.ignite = '1';
    igniteEl.hidden = false;
    root.style.setProperty('--hl', reduce.matches ? '1' : '0');
    root.style.setProperty('--badge', reduce.matches ? '1' : '0.78');
    if (reduce.matches) {
      later(280, () => { clearIgnite(); sync(); });
      return;
    }
    later(180, () => { blinkOn = true; sync(); });
    later(340, () => { blinkOn = false; sync(); });
    later(500, () => { blinkOn = true; sync(); });
    later(680, () => { blinkOn = false; sync(); });
    later(420, () => { root.style.setProperty('--hl', '0.35'); });
    later(900, () => { root.style.setProperty('--hl', '0.72'); root.style.setProperty('--badge', '0.9'); });
    later(1500, () => { root.style.setProperty('--hl', '1'); root.style.setProperty('--badge', '1'); });
    later(2700, () => { clearIgnite(); sync(); });
  };
  const paintGreeting = () => {
    if (!willys) return;
    const list = greetingList();
    const [text, lang] = list[greetIdx % list.length];
    standbyGreet.textContent = text;
    standbyGreet.lang = lang;
    standbyGreet.dataset.lang = lang;
  };
  const paintGrille = () => {
    if (!grilleCanvas) return;
    const state = radio.state();
    if (!state.powered || igniting) {
      const ctx = grilleCanvas.getContext('2d');
      grilleCanvas.width = Math.max(1, grilleCanvas.width);
      ctx.clearRect(0, 0, grilleCanvas.width, grilleCanvas.height);
      return;
    }
    const meter = radio.meter ? radio.meter() : { live: false, real: false, level: state.level || 0 };
    drawGrilleViz(grilleCanvas, VIZ_MODES[vizMode], state, meter, reduce.matches ? 0.4 : vizPhase);
  };
  let cooling = false;
  let coolT = 0;
  let welcome = false;
  let welcomeT = 0;
  let welcomeStarted = 0;
  const WELCOME_ON = 180;
  const WELCOME_OFF = 140;
  const WELCOME_N = 3;
  const setLamps = modes => {
    for (const el of pilots) el.dataset.mode = modes[el.dataset.lamp] || 'off';
  };
  const weakSignal = s => {
    if (s.status !== 'live') return false;
    const meter = radio.meter ? radio.meter() : { level: s.level || 0 };
    return (meter.level || s.level || 0) < 0.05;
  };
  const settledLamps = s => {
    if (!s.powered) return { red: 'off', amber: 'off', green: 'off' };
    if (s.status === 'error' || s.muted || s.status === 'paused' || s.status === 'standby') {
      return { red: 'on', amber: 'off', green: 'off' };
    }
    if (s.scan || s.status === 'buffering' || weakSignal(s)) return { red: 'off', amber: 'pulse', green: 'off' };
    if (s.status === 'live') return { red: 'off', amber: 'off', green: 'live' };
    return { red: 'on', amber: 'off', green: 'off' };
  };
  const welcomeModes = () => {
    const cycle = WELCOME_ON + WELCOME_OFF;
    const t = performance.now() - welcomeStarted;
    if (t >= cycle * WELCOME_N) return null;
    const lit = (t % cycle) < WELCOME_ON;
    return lit ? { red: 'flash', amber: 'flash', green: 'flash' } : { red: 'off', amber: 'off', green: 'off' };
  };
  const stopWelcome = () => {
    welcome = false;
    if (welcomeT) clearTimeout(welcomeT);
    welcomeT = 0;
  };
  const paintPilot = () => {
    if (!pilots.length || cooling) return;
    if (welcome) {
      const step = welcomeModes();
      if (step) { setLamps(step); return; }
      welcome = false;
    }
    setLamps(settledLamps(radio.state()));
  };
  const watchWelcome = () => {
    paintPilot();
    clearTimeout(welcomeT);
    welcomeT = 0;
    if (!welcome) return;
    const cycle = WELCOME_ON + WELCOME_OFF;
    const t = performance.now() - welcomeStarted;
    const edge = (t % cycle) < WELCOME_ON ? WELCOME_ON - (t % cycle) : cycle - (t % cycle);
    welcomeT = setTimeout(watchWelcome, Math.max(16, edge));
  };
  const startWelcome = () => {
    stopWelcome();
    welcome = true;
    welcomeStarted = performance.now();
    watchWelcome();
  };
  const sync = () => {
    const s = radio.state();
    if (!s.powered && wasPowered) {
      beam = 'sync';
      sig = 'off';
      fil = { l: 1, r: 1, b: 0, hiL: 0, hiR: 0, flash: 0, at: 0 };
    }
    if (s.powered && !wasPowered) { cooling = false; clearTimeout(coolT); startIgnition(); if (pilots.length) startWelcome(); }
    if (!s.powered && wasPowered && pilots.length) {
      boot.stop();
      stopWelcome();
      cooling = true;
      pilots.forEach(el => { el.dataset.mode = 'cool'; });
      clearTimeout(coolT);
      coolT = setTimeout(() => { cooling = false; paintPilot(); }, reduce.matches ? 80 : 250);
    } else if (!s.powered) { boot.stop(); stopWelcome(); clearIgnite(); }
    wasPowered = s.powered;
    root.dataset.off = s.powered ? '0' : '1';
    standby.hidden = !!s.powered;
    if (!s.powered) {
      const standbyNow = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date()).toUpperCase();
      if (willys) {
        const stby = splitClock(standbyNow);
        paintSeg7(standbyClock, stby.hm || '--:--');
        if (standbyAp) standbyAp.textContent = stby.ap;
      } else standbyClock.textContent = s.clock || '--:--:--';
      paintGreeting();
    } else if (willys) paintTicker();
    igniteEl.hidden = !igniting;
    const raptor = s.src === 'raptor';
    root.dataset.src = raptor ? 'raptor' : 'radio';
    linkIn.hidden = !raptor || !s.powered;
    const stnName = s.station || (s.powered ? (raptor ? 'DROP A LINK' : 'NO STATION') : 'POWER OFF');
    if (hifi) paintHifiStation(stnBtn, stnName);
    else stnBtn.textContent = stnName;
    if (!raptor && s.flag) {
      flagBtn.hidden = false;
      if (flagEl.dataset.cc !== s.cc) flagEl.dataset.cc = s.cc;
      paintLcdFlag(flagEl, s.flag, lcdFace);
    } else { flagBtn.hidden = true; flagEl.dataset.cc = ''; }
    subEl.textContent = willys
      ? (s.country || s.cc || '—').toUpperCase()
      : (raptor ? 'LINK / YT  ·  OMARAPTOR' : [s.country || s.cc || '—', s.city, s.genre].filter(Boolean).join('  ·  ').toUpperCase());
    const clk = splitClock(s.localTime);
    if (willys) paintSeg7(clockHm, clk.hm || '--:--');
    else clockHm.textContent = clk.hm || '--:--';
    clockAp.textContent = clk.ap;
    if (willys) {
      const mutedOn = !!s.powered && !!s.muted && !igniting;
      root.dataset.muted = mutedOn ? '1' : '0';
      muteBadge.hidden = !mutedOn;
      const query = String(s.place || s.capital || '').trim();
      if (s.powered && query) geoNeed(query, s.cc, () => sync());
      const meta = s.powered ? stationMeta(s) : '';
      if (metaRun.textContent !== meta) metaRun.textContent = meta;
      metaEl.hidden = !meta;
      if (stnLab) {
        const lab = stationLabel(s);
        if (stnLab.textContent !== lab) stnLab.textContent = lab;
      }
      const shift = Math.max(0, stnBtn.scrollWidth - mq.clientWidth);
      mq.classList.toggle('is-long', shift > 6 && hud.hidden);
      mq.style.setProperty('--mq-shift', shift + 'px');
      const metaShift = Math.max(0, metaRun.scrollWidth - metaEl.clientWidth);
      metaEl.classList.toggle('is-long', metaShift > 1 && hud.hidden);
      metaEl.style.setProperty('--mq-shift', metaShift + 'px');
    }
    dateEl.textContent = [s.localDay, s.localDate].filter(Boolean).join(' ') || '—';
    tempEl.textContent = s.temp == null ? '—°C' : (s.temp + '°C · ' + s.tempF + '°F');
    if (softBtns.stations) {
      const lab = raptor ? SOFT.pins : SOFT.stations;
      softBtns.stations.querySelector('.sk-f').textContent = lab[0];
      softBtns.stations.querySelector('.sk-s').textContent = lab[1];
      softBtns.stations.setAttribute('aria-label', lab[0]);
    }
    if (softBtns.country) {
      const lab = raptor ? SOFT.link : SOFT.country;
      softBtns.country.querySelector('.sk-f').textContent = lab[0];
      softBtns.country.querySelector('.sk-s').textContent = lab[1];
      softBtns.country.setAttribute('aria-label', lab[0]);
    }
    const lab = !s.powered ? 'OFF' : s.scan ? 'SCAN' : s.status === 'live' ? 'LIVE' : s.status === 'paused' ? 'PAUSED' : s.status === 'buffering' ? 'TUNING' : s.status === 'error' ? 'NO SIG' : 'STBY';
    stEl.lastChild.textContent = lab;
    rateEl.textContent = [s.kbps ? s.kbps + ' KBPS' : '', s.codec || ''].filter(Boolean).join(' · ') || '—';
    volEl.textContent = 'VOL ' + s.vol + '%';
    const meterNow = radio.meter ? radio.meter() : { live: false, real: false, level: s.level || 0 };
    const bars = signalBars(s, meterNow);
    [...sigEl.children].forEach((bar, i) => bar.classList.toggle('on', i < bars));
    sigEl.dataset.n = String(bars);
    if (hifi) paintVfdLevel(s, vfd);
    else lvlEl.textContent = liveOn(s) ? ('LEVEL ' + levelDb(Math.max(0.001, meterNow.level || s.level || 0.2)) + ' dB') : 'LEVEL — dB';
    for (const el of Object.values(nodes)) {
      if (el.classList.contains('hw-knob')) {
        const t = knobTurn(el._spec, s);
        el.style.setProperty('--hw-a', ang(t).toFixed(2) + 'deg');
        el.style.setProperty('--hw-t', t.toFixed(3));
        if (man.rotateKnobs && el._img) el._img.style.transform = 'rotate(' + ang(t).toFixed(2) + 'deg)';
        if (el._arc) el._arc.setAttribute('d', s.powered ? volumeArcPath(t, el._arcR) : '');
        if (el._ticks) {
          const n = el._ticks.children.length;
          const lit = s.powered ? Math.round(t * (n - 1)) : -1;
          [...el._ticks.children].forEach((tick, i) => tick.classList.toggle('on', i <= lit));
        }
        el.setAttribute('aria-valuenow', String(el._spec.action === 'volume' ? s.vol : s.idx + 1));
        el.setAttribute('aria-valuetext', el._spec.action === 'volume' ? s.vol + '%' : (s.station || ''));
      } else if (el.classList.contains('hw-sw')) {
        const spec = el._spec;
        if (el._img) {
          if (bits.pwrTrack) el._img.hidden = true;
          else {
            el._img.hidden = !s.powered && !!bits.pwrOff;
            el._img.src = asset(man, s.powered ? spec.sprite : (bits.pwrOff ? spec.sprite : (spec.spriteOff || spec.sprite)));
          }
        }
        el.classList.toggle('on', !!s.powered);
        el.setAttribute('aria-pressed', String(!!s.powered));
        el.setAttribute('aria-label', s.powered ? 'Power on. Switch off' : 'Power off. Switch on');
      } else if (el.classList.contains('hw-btn')) {
        const on = litOn(el, s);
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', String(on));
        if (el.dataset.action === 'play') {
          const playing = s.powered && (s.status === 'live' || s.status === 'buffering');
          el.setAttribute('aria-label', playing ? 'Pause' : 'Play');
        } else if (el.dataset.action === 'beam') el.setAttribute('aria-label', BEAM_HUD[beam]);
        else if (el.dataset.action === 'mute') el.setAttribute('aria-label', s.muted ? 'Muted. Restore audio' : 'Mute');
      }
    }
    const playingNow = s.powered && (s.status === 'live' || s.status === 'buffering');
    for (const bit of Object.values(bits)) {
      if (LAMP_IDS.has(bit.spec.id)) continue;
      const when = bit.spec.when || 'always';
      let show = true;
      if (when === 'playing') show = playingNow && !igniting;
      else if (when === 'off') show = !s.powered;
      else if (when === 'powered') show = !!s.powered;
      else if (when === 'blink') show = blinkOn;
      else if (when === 'shuffle') show = digOn;
      else if (when === 'muted') show = !!s.powered && !!s.muted;
      else if (when === 'pulse-prev') show = pulsePrev;
      else if (when === 'pulse-next') show = pulseNext;
      else if (when === 'skin') show = pickKind === 'skin' && !pick.hidden;
      bit.el.hidden = !show;
      if (bit.spec.id === 'badge') bit.el.style.opacity = s.powered ? 'var(--badge, 1)' : '0.82';
      if (bit.spec.id === 'powerOn') bit.el.hidden = !s.powered;
    }
    applyLamps(s);
    root.classList.toggle('hw-live-glass', willys && s.powered && !igniting);
    paintGrille();
    if (bits.pwrThumb && pwrDragT == null) bits.pwrThumb.el.style.setProperty('--pwr-t', s.powered ? '1' : '0');
    if (lamp) {
      lamp.hidden = !s.powered && !!bits.pwrOff;
      lamp.classList.toggle('on', !!s.powered);
    }
    if (pilots.length) paintPilot();
    for (const [id, b] of Object.entries(softBtns)) {
      const on = id === 'mode' ? raptor : (pickKind === id && !pick.hidden);
      b.classList.toggle('on', on);
      if (id === 'mode') b.setAttribute('aria-pressed', String(raptor));
    }
    if (hifi) maybeSaver(s);
    if (man.scope !== 'none') paintScope();
    if (!s.powered && !expandT && pickKind !== 'skin' && (!pick.hidden || pickKind || screen.classList.contains('hw-expand'))) closePick();
    else if (!pick.hidden && pickKind && pickSig() !== pickPaint) renderPick(false);
  };

  const onKey = e => {
    if (hifi) {
      if (saverOn) wakeSaver();
      else noteIdle();
    }
    if (pick.hidden || e.key !== 'Escape') return;
    e.preventDefault(); closePick();
  };
  addEventListener('keydown', onKey);
  if (hifi) {
    root.dataset.vfdSaver = '0';
    const onInteract = e => {
      if (saverOn) {
        wakeSaver();
        swallowClick = true;
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        return;
      }
      noteIdle();
    };
    root.addEventListener('pointerdown', onInteract, true);
    root.addEventListener('wheel', onInteract, { capture: true, passive: true });
    root.addEventListener('click', e => {
      if (!swallowClick) return;
      swallowClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    bayMod.addEventListener('click', e => {
      if (!canSaver() || !linkIn.hidden) return;
      e.preventDefault();
      setSaver(true);
    });
    bayMod.style.cursor = 'pointer';
    bayMod.setAttribute('title', 'Full-glass VFD');
  }
  reduce.addEventListener?.('change', sync);
  const ro = new ResizeObserver(() => sync());
  ro.observe(screen);
  sync();
  if (man.scope !== 'none') runScope();
  else if (willys) {
    const tickViz = () => {
      vizPhase = performance.now() / 1000;
      paintGrille();
      paintLamps();
      if (reduce.matches || document.hidden) { scopeRaf = 0; return; }
      scopeRaf = requestAnimationFrame(tickViz);
    };
    tickViz();
  }
  if (willys) {
    paintGreeting();
    greetTimer = setInterval(() => { greetIdx += 1; paintGreeting(); }, 5600);
    wxSub(() => sync());
  }

  return {
    el: root,
    sync,
    openPick,
    closePick,
    unmount() {
      boot.unmount();
      if (scopeRaf) cancelAnimationFrame(scopeRaf);
      document.removeEventListener('visibilitychange', onVis);
      if (expandT) clearTimeout(expandT);
      if (coolT) clearTimeout(coolT);
      if (greetTimer) clearInterval(greetTimer);
      if (hudTimer) clearTimeout(hudTimer);
      clearIgnite();
      stopWelcome();
      ro.disconnect();
      removeEventListener('keydown', onKey);
      reduce.removeEventListener?.('change', sync);
      document.documentElement.style.removeProperty('--hw-tone');
      root.remove();
    }
  };
}

export { MODES };

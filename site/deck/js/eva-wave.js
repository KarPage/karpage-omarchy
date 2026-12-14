// OmaKarDeck · phase-harmonics waveform for the Music station. Visual style inspired by EVA-UI (ff.bio), MIT; written natively.
// One 2D canvas behind the player's video well. Fed by the spectrum's own smoothed levels (OmaRaptor bridge levels, or the simulated/FFT data).
// Throttled to ~15 fps, draws nothing while paused (one idle frame), and is a still frame under prefers-reduced-motion.
import { clamp } from './util.js';

const K = 14, STEP = 5, FPS = 15;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
export function waveFx(host) {
  const cv = document.createElement('canvas'); cv.className = 'eva-wave'; cv.setAttribute('aria-hidden', 'true');
  host.prepend(cv);
  let last = 0, state = '', acc = '#3fd8a4', accAt = 0, t = 0, lastTs = 0, W = 0, H = 0;
  function size() {
    const w = cv.clientWidth, hh = cv.clientHeight, d = devicePixelRatio || 1;
    if (!w || !hh) return false;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(hh * d)) { cv.width = Math.round(w * d); cv.height = Math.round(hh * d); }
    W = w; H = hh; return d;
  }
  function frameOf(lv, active, now, staticLook) {
    const d = size(); if (!d) return;
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    if (now - accAt > 1500) { acc = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || acc; accAt = now; }
    // + marks (as in the reference), then the curves
    c.strokeStyle = 'rgba(200,220,210,.22)'; c.lineWidth = 1; c.beginPath();
    for (const fx of [0.2, 0.4, 0.6, 0.8]) for (const fy of [0.22, 0.72]) { const x = Math.round(W * fx) + .5, y = Math.round(H * fy) + .5; c.moveTo(x - 4, y); c.lineTo(x + 4, y); c.moveTo(x, y - 4); c.lineTo(x, y + 4); }
    c.stroke();
    const mid = H * 0.5, n = lv.length;
    let avg = 0; for (let i = 0; i < n; i++) avg += lv[i]; avg /= n;
    const amp = active ? (staticLook ? 0.6 : Math.min(1, 0.45 + 0.7 * clamp(avg * 1.4, 0, 1))) : 0.04;
    for (let k = 0; k < K; k++) {
      const f = k / (K - 1), ph = k * 0.34 + (staticLook ? 0 : t * 0.9);
      c.beginPath();
      for (let x = 0; x <= W + STEP; x += STEP) {
        const u = clamp(x / W, 0, 1), b = lv[Math.min(n - 1, Math.floor(u * (n - 1)))];
        const env = staticLook ? 0.7 : 0.35 + 0.65 * b;
        const y = mid + Math.sin(u * Math.PI * 2.6 + ph) * H * 0.46 * amp * env * (0.55 + 0.45 * Math.sin(u * Math.PI));
        x ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.strokeStyle = k > K - 3 ? '#f5b544' : acc;
      c.globalAlpha = active ? 0.14 + 0.5 * f : 0.12 + 0.05 * f;
      c.lineWidth = 1; c.stroke();
    }
    c.globalAlpha = 1;
  }
  let lvRef = new Float32Array(1);
  return {
    // Called from the spectrum's draw(): lv = smoothed levels, active = playing or still decaying, show = false while a video covers the well.
    draw(now, lv, active, show) {
      if (!show) { if (state !== 'hide') { state = 'hide'; const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); } return; }
      lvRef = lv;
      if (calm.matches) { const k = active ? 'still-on' : 'still-off'; if (k !== state) { state = k; frameOf(lv, active, now, true); } return; }
      if (!active) { if (state !== 'idle') { state = 'idle'; frameOf(lv, false, now, false); } return; }
      if (now - last < 1000 / FPS) return;
      t += Math.min(0.2, (now - (lastTs || now)) / 1000); lastTs = now; last = now; state = 'run';
      frameOf(lv, true, now, false);
    },
    resize() { if (state === 'idle' || state === 'still-on' || state === 'still-off') { const k = state; state = ''; this.draw(performance.now(), lvRef, k === 'still-on', true); } },
    destroy() { cv.remove(); },
  };
}

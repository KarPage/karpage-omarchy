// Audioscope: two vertical traces on the printed L / R graticule, plus the signal that drives them.
const CX = [118, 382], HALF = 88, TOP = 34, BOT = 344, N = 168; // tube units, 504 x 378
const DB = [[-1, '3'], [-.71, '0'], [-.5, '3'], [-.355, '6'], [-.178, '12'], [.178, '12'], [.355, '6'], [.5, '3'], [.71, '0'], [1, '3']];

function fitScope(cv) {
  if (document.documentElement.dataset.layout !== 'mobile') {
    if (cv.width !== 1008 || cv.height !== 756) { cv.width = 1008; cv.height = 756; }
    return;
  }
  const box = cv.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round((box.width || 504) * dpr));
  const h = Math.max(1, Math.round((box.height || 378) * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}

export function drawGraticule(cv) {
  fitScope(cv);
  const trace = document.getElementById('trace');
  if (trace && trace !== cv) fitScope(trace);
  const g = cv.getContext('2d');
  g.setTransform(cv.width / 504, 0, 0, cv.height / 378, 0, 0);
  g.strokeStyle = g.fillStyle = 'rgba(240,206,192,.82)';
  g.font = '500 10.5px Archivo, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const line = (x1, y1, x2, y2, w = 1) => { g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  const mid = (TOP + BOT) / 2;
  CX.forEach((cx, c) => {
    g.lineWidth = 1.3;
    g.strokeRect(cx - HALF, TOP, HALF * 2, BOT - TOP);
    line(cx, TOP, cx, BOT, 1.4);
    line(cx - .71 * HALF, TOP, cx - .71 * HALF, BOT);
    line(cx + .71 * HALF, TOP, cx + .71 * HALF, BOT);
    line(cx - HALF, mid, cx + HALF, mid);
    for (const [v] of DB) for (const y of [TOP + 4, mid, BOT - 4]) line(cx + v * HALF, y - 4, cx + v * HALF, y + 4);
    for (let i = 1; i < 16; i++) { const y = TOP + (BOT - TOP) * i / 16, w = i % 4 ? 3 : 6; line(cx - w, y, cx + w, y); }
    for (const y of [TOP - 10, BOT + 11]) {
      for (const [v, s] of DB) g.fillText(s, cx + v * HALF, y);
      g.fillText('LR'[c], cx, y);
      g.fillText('+', cx - .855 * HALF, y); g.fillText('−', cx - .605 * HALF, y);
      g.fillText('−', cx + .605 * HALF, y); g.fillText('+', cx + .855 * HALF, y);
    }
  });
  for (const y of [TOP - 10, BOT + 11]) g.fillText('dB', 250, y);
  g.fillText('LIN', 250, mid);
}

const dot = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(150,200,255,1)'); r.addColorStop(.16, 'rgba(66,142,255,1)'); r.addColorStop(.36, 'rgba(40,110,255,.42)'); r.addColorStop(1, 'rgba(20,60,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return c;
})();

export const buf = [new Float32Array(N), new Float32Array(N)];
let patch = null;
export const setPatch = p => { patch = p; };

const NOTES = [[110, 164.8, 220], [98, 146.8, 246.9], [87.3, 130.8, 220], [82.4, 123.5, 196]];
// kind: 'line' reads the patched tab audio, 'music' is a synthesised programme, 'hiss' is untuned noise, 'idle' is a quiet beam
export function fill(kind, t) {
  if (kind === 'line') {
    patch.an.forEach((a, c) => {
      const d = patch.data[c];
      a.getFloatTimeDomainData(d);
      let s = 0;
      while (s < 1024 && !(d[s] <= 0 && d[s + 1] > 0)) s++; // trigger on a rising edge so the trace stands still
      for (let i = 0; i < N; i++) buf[c][i] = d[(s % 1024) + i * 6] * 1.9;
    });
  } else {
    const beat = t % .56, kick = Math.exp(-beat * 9), chord = NOTES[Math.floor(t / 2.24) % 4];
    const swell = .62 + .38 * Math.sin(t * 1.7) * Math.sin(t * .61);
    for (let i = 0; i < N; i++) {
      const u = t * .004 + i * .00015; // slow drift, so the trace reads as a standing wave
      const n = Math.random() - .5;
      for (let c = 0; c < 2; c++) {
        let v = 0;
        if (kind === 'hiss') v = n * (c ? .7 : .8) + (Math.random() - .5) * .3;
        else if (kind === 'idle') v = Math.sin(i * .05 + t * 3) * .012 + n * .012;
        else {
          v = kick * .5 * Math.sin(6.283 * 54 * u);
          chord.forEach((f, k) => { v += swell * (.2 - k * .03) * Math.sin(6.283 * f * u * (c ? 1.004 : 1) + c * (.5 + k)); });
          v = v * .55 + (.17 + .2 * kick) * Math.sin(6.283 * chord[1] * 4.1 * u + c * 2) * (.55 + .45 * Math.sin(i * .045 + t * 1.3 + c))
            + .1 * Math.sin(6.283 * chord[2] * 5.3 * u + c) * Math.sin(i * .03 - t * 2.1) + n * (.035 + .12 * Math.exp(-(t % .28) * 14));
        }
        buf[c][i] = v;
      }
    }
  }
  let e = 0;
  for (const b of buf) for (const v of b) e += v * v;
  return Math.min(1, Math.sqrt(e / N / 2) * 2.2);
}

export function drawTrace(cv, gain, pos, jitter, vpos = [0, 0]) {
  fitScope(cv);
  const g = cv.getContext('2d');
  g.setTransform(cv.width / 504, 0, 0, cv.height / 378, 0, 0);
  g.globalCompositeOperation = 'destination-out'; // phosphor persistence
  g.fillStyle = 'rgba(0,0,0,.5)';
  g.fillRect(0, 0, 504, 378);
  g.globalCompositeOperation = 'lighter';
  for (let c = 0; c < 2; c++) {
    const cx = CX[c] + pos[c] * 70;
    let px = null, py;
    g.strokeStyle = 'rgba(52,122,255,.16)'; g.lineWidth = 1.1; g.beginPath();
    const pts = [];
    for (let i = 0; i < N; i++) {
      const x = Math.max(12, Math.min(492, cx + buf[c][i] * gain * HALF * .71 / .75));
      const y = TOP + (BOT - TOP) * i / (N - 1) + jitter * Math.sin(i * .7) + (vpos[c] || 0);
      if (px === null) g.moveTo(x, y); else g.lineTo(x, y);
      px = x; py = y; pts.push(x, y);
    }
    g.stroke();
    for (let i = 0; i < pts.length; i += 2) g.drawImage(dot, pts[i] - 4, pts[i + 1] - 4, 8, 8);
  }
}

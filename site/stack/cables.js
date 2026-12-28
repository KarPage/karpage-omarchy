// Plugged 6.3 mm barrels and hanging cables.
// Verlet points swing around a curved rest drape, then settle. Idle once still.
const cv = document.querySelector('#cables');
const g = cv.getContext('2d');
const W = 1920, H = 1320;
const phone = document.documentElement.dataset.layout === 'mobile';
// Desktop keeps the 2x 3840×2640 backing store. Phone sizes the canvas to the
// pixels actually on screen, capped at 960×660 so iOS does not keep a 40 MB buffer.
const DPR = phone
  ? Math.min(960 / W, Math.max(0.35, (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--phone-scale')) || 0.22) * Math.min(3, window.devicePixelRatio || 1)))
  : Math.min(2, window.devicePixelRatio || 1);
cv.width = Math.max(1, Math.round(W * DPR)); cv.height = Math.max(1, Math.round(H * DPR));
g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);

const N = 32;

function bez(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return [
    u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0],
    u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1],
  ];
}

function restShape(kind, ax, ay) {
  const pts = [];
  const drop = kind === 'phones' ? 34 : 22;
  const side = kind === 'phones' ? 1 : -1;
  const endX = ax + side * (kind === 'phones' ? 96 : 132);
  const endY = ay + (kind === 'phones' ? 255 : 310);
  const p0 = [ax, ay + drop];
  const p1 = [ax + side * (kind === 'phones' ? 6 : 78), ay + drop + (kind === 'phones' ? 78 : 28)];
  const p2 = [ax + side * (kind === 'phones' ? 66 : 108), ay + drop + (kind === 'phones' ? 150 : 150)];
  const p3 = [endX, endY];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    if (t < 0.12) {
      const k = t / 0.12;
      pts.push({ x: ax, y: ay + k * drop });
    } else {
      const k = (t - 0.12) / 0.88;
      const [x, y] = bez(p0, p1, p2, p3, k);
      pts.push({ x, y });
    }
  }
  pts[0] = { x: ax, y: ay };
  return pts;
}

function makeCable(kind, ax, ay) {
  const rest = restShape(kind, ax, ay);
  const pts = rest.map((p, i) => ({ x: p.x, y: p.y, px: p.x, py: p.y, rx: p.x, ry: p.y, pin: i < 2 }));
  return { kind, ax, ay, pts, on: false, out: 0, energy: 0, born: 0 };
}

const cables = {
  line: makeCable('line', 219, 678),
  phones: makeCable('phones', 219, 798),
};
let raf = 0, last = 0, pointer = null;

function reset(c, dir) {
  const rest = restShape(c.kind, c.ax, c.ay);
  for (let i = 0; i < N; i++) {
    const p = c.pts[i];
    const r = rest[i];
    p.rx = r.x; p.ry = r.y;
    const t = i / (N - 1);
    // emerge from the boot, bunched, then fall and swing toward the drape
    p.x = c.ax + dir * t * 10;
    p.y = c.ay + t * 46;
    p.px = p.x - dir * (1.5 + t * 9);
    p.py = p.y - (1.2 + t * 2.4);
    p.pin = i < 2;
  }
  c.pts[0].x = c.pts[0].px = c.ax;
  c.pts[0].y = c.pts[0].py = c.ay;
  c.pts[1].x = c.pts[1].px = c.ax;
  c.pts[1].y = c.pts[1].py = c.pts[1].ry;
}

function step(c, dt) {
  const pts = c.pts;
  const grav = 1800;
  for (let i = 2; i < N; i++) {
    const p = pts[i];
    let vx = (p.x - p.px) * 0.985;
    let vy = (p.y - p.py) * 0.985;
    p.px = p.x; p.py = p.y;
    p.x += vx;
    p.y += vy + grav * dt * dt;
    // spring toward the curved rest drape
    const t = i / (N - 1);
    const k = 18 + t * 10;
    p.x += (p.rx - p.x) * k * dt * dt * 6;
    p.y += (p.ry - p.y) * k * dt * dt * 6;
    if (pointer) {
      const dx = p.x - pointer.x, dy = p.y - pointer.y;
      const d = Math.hypot(dx, dy);
      if (d < 48 && d > 0.1) {
        const f = (1 - d / 48) * 16;
        p.x += dx / d * f;
        p.y += dy / d * f * 0.4;
      }
    }
  }
  // keep spacing close to rest spacing so the cable doesn't stretch
  for (let k = 0; k < 5; k++) {
    pts[0].x = c.ax; pts[0].y = c.ay;
    pts[1].x = c.ax; pts[1].y = pts[1].ry;
    for (let i = 0; i < N - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const rest = Math.hypot(b.rx - a.rx, b.ry - a.ry) || 8;
      let dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - rest) / d;
      const ap = a.pin, bp = b.pin;
      if (ap && bp) continue;
      if (ap) { b.x -= dx * diff; b.y -= dy * diff; }
      else if (bp) { a.x += dx * diff; a.y += dy * diff; }
      else { a.x += dx * 0.5 * diff; a.y += dy * 0.5 * diff; b.x -= dx * 0.5 * diff; b.y -= dy * 0.5 * diff; }
    }
  }
  let motion = 0;
  for (let i = 2; i < N; i++) motion += Math.hypot(pts[i].x - pts[i].px, pts[i].y - pts[i].py);
  c.energy = motion;
}

function strokePath(pts, width, color) {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    g.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const e = pts[pts.length - 1];
  g.lineTo(e.x, e.y);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}

function drawPlug(c) {
  const x = c.ax, y = c.ay - 22;
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(20,10,4,.28)';
  g.beginPath(); g.ellipse(7, 18, 16, 28, 0, 0, Math.PI * 2); g.fill();
  const grd = g.createLinearGradient(-13, 0, 13, 0);
  grd.addColorStop(0, '#6d6a64');
  grd.addColorStop(0.28, '#f2efe8');
  grd.addColorStop(0.52, '#b7b3aa');
  grd.addColorStop(0.78, '#ece8e0');
  grd.addColorStop(1, '#5c5954');
  g.fillStyle = grd;
  g.beginPath();
  g.roundRect(-12, -8, 24, 34, 4);
  g.fill();
  g.strokeStyle = 'rgba(40,36,32,.35)';
  g.lineWidth = 0.7;
  for (let i = -9; i <= 9; i += 2.2) {
    g.beginPath(); g.moveTo(i, 2); g.lineTo(i + 1.2, 16); g.stroke();
  }
  const boot = g.createLinearGradient(-10, 0, 10, 0);
  boot.addColorStop(0, '#1a1816');
  boot.addColorStop(0.4, '#3a3632');
  boot.addColorStop(1, '#0e0d0c');
  g.fillStyle = boot;
  g.beginPath();
  g.moveTo(-9, 24);
  g.quadraticCurveTo(-8, 40, -5, 50);
  g.lineTo(5, 50);
  g.quadraticCurveTo(8, 40, 9, 24);
  g.closePath();
  g.fill();
  g.restore();
}

function normals(pts) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    return { nx: -dy / L, ny: dx / L, tx: dx / L, ty: dy / L };
  });
}

function drawCable(c) {
  if (!c.on && c.out <= 0) return;
  const pts = c.pts;
  const fade = c.on ? 1 : Math.max(0, c.out);
  const width = c.kind === 'phones' ? 13.5 : 12;
  g.save();
  g.globalAlpha = fade;
  g.save();
  g.translate(6, 8);
  strokePath(pts, width + 3, 'rgba(25,12,4,.30)');
  g.restore();
  strokePath(pts, width, c.kind === 'phones' ? '#161514' : '#3a3733');
  g.save();
  g.translate(-1.8, -2.0);
  strokePath(pts, c.kind === 'phones' ? 3.4 : 2.8, c.kind === 'phones' ? 'rgba(214,210,202,.30)' : 'rgba(226,220,208,.36)');
  g.restore();

  const ns = normals(pts);
  if (c.kind === 'line') {
    const ns0 = normals(pts);
    for (const sign of [-1, 1]) {
      const edge = pts.map((p, i) => ({ x: p.x + ns0[i].nx * sign * 5.2, y: p.y + ns0[i].ny * sign * 5.2 }));
      strokePath(edge, 1.3, sign < 0 ? 'rgba(214,208,196,.42)' : 'rgba(12,10,9,.55)');
    }
    g.lineWidth = 0.8;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i], n = ns[i];
      g.strokeStyle = i % 2 ? 'rgba(0,0,0,.28)' : 'rgba(210,204,194,.16)';
      g.beginPath();
      g.moveTo(a.x - n.nx * 4.6 - n.tx * 2.2, a.y - n.ny * 4.6 - n.ty * 2.2);
      g.lineTo(a.x + n.nx * 4.6 + n.tx * 2.2, a.y + n.ny * 4.6 + n.ty * 2.2);
      g.stroke();
    }
  } else {
    // coiled headphone lead: helical ridges along the rubber
    g.lineWidth = 1.15;
    for (let i = 2; i < pts.length - 1; i++) {
      const a = pts[i], n = ns[i];
      const wob = Math.sin(i * 1.15) * 1.1;
      g.strokeStyle = 'rgba(255,255,255,.10)';
      g.beginPath();
      g.moveTo(a.x - n.nx * 5.4 + n.tx * wob, a.y - n.ny * 5.4 + n.ty * wob);
      g.lineTo(a.x + n.nx * 5.4 - n.tx * wob, a.y + n.ny * 5.4 - n.ty * wob);
      g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.35)';
      g.beginPath();
      g.moveTo(a.x - n.nx * 5.2 + n.tx * (wob + 1.6), a.y - n.ny * 5.2 + n.ty * (wob + 1.6));
      g.lineTo(a.x + n.nx * 5.2 - n.tx * (wob - 1.6), a.y + n.ny * 5.2 - n.ty * (wob - 1.6));
      g.stroke();
    }
  }
  // rounded free end
  const e = pts[pts.length - 1];
  g.fillStyle = c.kind === 'phones' ? '#121110' : '#262422';
  g.beginPath(); g.arc(e.x, e.y, width * 0.48, 0, Math.PI * 2); g.fill();
  drawPlug(c);
  g.restore();
}

function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
  last = now;
  g.clearRect(0, 0, W, H);
  let moving = false;
  for (const c of Object.values(cables)) {
    if (!c.on && c.out <= 0) continue;
    if (!c.on) c.out -= dt * 2.2;
    for (let s = 0; s < 2; s++) step(c, dt / 2);
    drawCable(c);
    if (c.on && (c.energy > 0.25 || now - c.born < 4800)) moving = true;
    if (!c.on && c.out > 0) moving = true;
  }
  if (pointer) moving = true;
  raf = moving ? requestAnimationFrame(frame) : 0;
  if (!raf) {
    g.clearRect(0, 0, W, H);
    for (const c of Object.values(cables)) if (c.on) drawCable(c);
  }
}
function kick() {
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
}

export function setPlugged(kind, on) {
  const c = cables[kind];
  if (on) {
    c.on = true; c.out = 1; c.born = performance.now();
    reset(c, kind === 'phones' ? 1 : -1);
  } else if (c.on) {
    c.on = false; c.out = 1;
    for (let i = 2; i < N; i++) c.pts[i].py += 10;
  }
  kick();
}

addEventListener('pointermove', e => {
  const stage = document.querySelector('#stage');
  const r = stage.getBoundingClientRect();
  const sx = 1920 / r.width;
  const x = (e.clientX - r.left) * sx, y = (e.clientY - r.top) * sx;
  let hit = false;
  for (const c of Object.values(cables)) {
    if (!c.on) continue;
    for (const p of c.pts) if (Math.hypot(p.x - x, p.y - y) < 42) hit = true;
  }
  if (hit) { pointer = { x, y }; kick(); }
  else if (pointer) { pointer = null; kick(); }
});


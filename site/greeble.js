/* Home Greeble telemetry. Flat Osaka Jade Canvas 2D for SB2 STORAGE and U2 BUS SIGNAL.
   Visual craft inspired by SNTX Labs Greeble Systems (MIT, Copyright 2026 Taylor Allen). */
(function () {
  "use strict";
  var home = document.body && document.body.classList.contains("home");
  if (!home) return;
  if (matchMedia("(forced-colors: active), (prefers-contrast: more)").matches) return;

  var JADE = "#35e09e", HI = "#4ade80", DIM = "#22c55e", SILK = "#9fb8ab", COPPER = "#d4a05a";
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var sbCan = document.getElementById("sb2-greeble");
  var hsCan = document.getElementById("hs-greeble");
  var sbOn = 0, hsOn = 0, raf = 0, last = 0, t0 = performance.now();
  var hsBus = window.__kpHs == null ? 0 : window.__kpHs;
  var hexSeed = 0x4f2a, dpr = 1, TAU = Math.PI * 2;
  var sbTiles = [], sbHover = "", sbPtr = { x: 0, y: 0, on: 0 };
  var sbHit = { id: "", n: 0, at: 0 };
  var scopeMode = 0, phaseN = 0, hd1Ping = 0, ioSpike = 0, bitSweep = 0, j9Burst = 0;
  var attNudge = 0, eyeShift = 0, tempSpike = 0, lockFlip = 0, crcTick = 0, laneBurst = 0, pktJump = 0, ladFill = 0, railTick = 0;
  var trkSeek = 0, fftMode = 0, j9Pin = -1;
  var PHASES = [[2, 3], [3, 4], [5, 4]];
  var FFT_MODES = ["HARM", "CHIRP", "FLOOR"];

  if (sbCan && sbCan.parentNode) document.body.appendChild(sbCan);

  function capDpr() { return Math.max(1, Math.min(2, window.devicePixelRatio || 1)); }
  function snap(v) { return Math.round(v * dpr) / dpr; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hair(ctx) { ctx.lineWidth = 1 / dpr; ctx.lineCap = "butt"; ctx.lineJoin = "miter"; }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }
  function font(ctx, px) { ctx.font = px + "px 'Share Tech Mono', ui-monospace, monospace"; }
  function label(ctx, x, y, text, color, a, px) {
    font(ctx, px || 8);
    ctx.fillStyle = rgba(color || SILK, a == null ? 0.86 : a);
    ctx.fillText(text, snap(x), snap(y));
  }
  function micro(ctx, x, y, name, value, unit) {
    label(ctx, x, y, name + " \u00b7 " + value + (unit ? " \u00b7 " + unit : ""), SILK, 0.9, 8);
  }
  function fitLabel(ctx, x, y, text, maxW, color, a, px) {
    var size = px || 8, w, i, clipped;
    font(ctx, size);
    w = ctx.measureText(text).width;
    while (size > 6 && w > maxW) {
      size -= 0.5;
      font(ctx, size);
      w = ctx.measureText(text).width;
    }
    clipped = text;
    if (w > maxW && maxW > 8) {
      for (i = text.length - 1; i > 1; i--) {
        clipped = text.slice(0, i);
        if (ctx.measureText(clipped).width <= maxW) break;
      }
      w = ctx.measureText(clipped).width;
    }
    ctx.fillStyle = rgba(color || SILK, a == null ? 0.9 : a);
    ctx.fillText(clipped, snap(x), snap(y));
    return w;
  }
  function pickLabel(ctx, options, maxW, px) {
    var i, size = px || 8;
    font(ctx, size);
    for (i = 0; i < options.length; i++) {
      if (ctx.measureText(options[i]).width <= maxW) return options[i];
    }
    return options[options.length - 1];
  }
  function headLabel(ctx, tile, options, color) {
    var text = Array.isArray(options) ? pickLabel(ctx, options, tile.w - 10, tile.w < 78 ? 7 : 8) : options;
    fitLabel(ctx, tile.x + 5, tile.y + 11, text, tile.w - 10, color || SILK, 0.92, tile.w < 78 ? 7 : 8);
  }
  function j9Geom(rec) {
    return {
      padX: rec.w - 60,
      ringX: rec.w - 50,
      y0: 16,
      step: 10,
      n: rec && rec.n ? rec.n : 10
    };
  }
  function frame(ctx, x, y, w, h, hot) {
    hair(ctx);
    ctx.strokeStyle = rgba(hot ? (hot === 2 ? COPPER : HI) : JADE, hot ? 0.92 : 0.38);
    ctx.strokeRect(snap(x) + 0.5 / dpr, snap(y) + 0.5 / dpr, snap(w) - 1 / dpr, snap(h) - 1 / dpr);
    ctx.fillStyle = rgba(hot ? HI : JADE, hot ? 0.9 : 0.55);
    var c = 4;
    ctx.fillRect(x, y, c, 1); ctx.fillRect(x, y, 1, c);
    ctx.fillRect(x + w - c, y, c, 1); ctx.fillRect(x + w - 1, y, 1, c);
    ctx.fillRect(x, y + h - 1, c, 1); ctx.fillRect(x, y + h - c, 1, c);
    ctx.fillRect(x + w - c, y + h - 1, c, 1); ctx.fillRect(x + w - 1, y + h - c, 1, c);
  }
  function ticksH(ctx, x, y, w, n) {
    ctx.fillStyle = rgba(JADE, 0.42);
    for (var i = 0; i <= n; i++) ctx.fillRect(snap(x + w * i / n), y, 1, i % 4 === 0 ? 4 : 2);
  }
  function ticksV(ctx, x, y, h, n) {
    ctx.fillStyle = rgba(JADE, 0.42);
    for (var i = 0; i <= n; i++) ctx.fillRect(x, snap(y + h * i / n), i % 4 === 0 ? 4 : 2, 1);
  }
  function fit(can, cssW, cssH) {
    dpr = capDpr();
    var bw = Math.max(1, Math.round(cssW * dpr)), bh = Math.max(1, Math.round(cssH * dpr));
    if (can.width !== bw || can.height !== bh) { can.width = bw; can.height = bh; }
    can.style.width = cssW + "px";
    can.style.height = cssH + "px";
    var ctx = can.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }
  function hexLine(t, still, n) {
    var v0 = still ? hexSeed : (hexSeed + ((t * 12) | 0) * 17) & 0xffff, out = [], i, v;
    for (i = 0; i < (n || 6); i++) {
      v = (v0 + i * 0x1f3) & 0xffff;
      out.push(("0000" + v.toString(16).toUpperCase()).slice(-4));
    }
    return out.join(" ");
  }

  function placeSb2(rec) {
    if (!sbCan) return;
    if (!rec || rec.w < 140 || rec.h < 120) {
      sbCan.style.display = "none";
      sbOn = 0;
      return;
    }
    var left = rec.x + 18, top = rec.y + 18, width = rec.w - 28, height = rec.h - 36;
    if (width < 120 || height < 90) {
      sbCan.style.display = "none";
      sbOn = 0;
      return;
    }
    sbCan.style.display = "block";
    sbCan.style.left = left + "px";
    sbCan.style.top = top + "px";
    fit(sbCan, width, height);
    sbCan.dataset.live = "1";
    sbOn = 1;
  }

  function pockets(rec, canH) {
    var top = 18, left = 18;
    var smdX = 140 - left - 5, smdY = 28 - top, smdW = 52, smdH = 48;
    var viaX = 26 - left, viaY = (rec.h - 64) - top, viaW = 104, viaH = Math.min(50, canH - viaY - 1);
    return {
      smd: { x: smdX, y: Math.max(2, smdY), w: smdW, h: smdH },
      via: { x: viaX, y: Math.max(8, viaY), w: viaW, h: Math.max(28, viaH) }
    };
  }

  function addTile(list, id, x, y, w, h) {
    if (w < 28 || h < 24) return;
    list.push({ id: id, x: x, y: y, w: w, h: h });
  }

  function layoutSb2(w, h, rec) {
    var g = 3, p = pockets(rec, h), tiles = [];
    var topH = Math.max(54, Math.min(72, Math.max(p.smd.y + p.smd.h + 2, h * 0.18)));
    var botH = Math.max(50, Math.min(68, h - p.via.y + 2));
    var midY = topH + g, midH = h - topH - botH - g * 2;
    var j9w = Math.max(68, Math.min(86, w * 0.118));
    var ladW = Math.max(40, Math.min(56, w * 0.08));
    var leftW = Math.max(108, p.smd.x - g);
    var rightX = p.smd.x + p.smd.w + g;
    var rightW = w - rightX - j9w - g;
    var names = ["eye", "thermal", "crc", "lock", "phase"], i, x, tw;
    var splitG = g, hd1H, scopeH;

    addTile(tiles, "compass", 2, 2, leftW - 2, topH - 2);
    tw = (rightW - g * (names.length - 1)) / names.length;
    for (i = 0; i < names.length; i++) {
      x = rightX + i * (tw + g);
      addTile(tiles, names[i], x, 2, tw, topH - 2);
    }

    var inner = w - j9w - ladW - g * 3 - 2;
    var heroW = Math.max(112, inner * 0.38);
    var scopeW = Math.max(100, inner * 0.34);
    var bitW = inner - heroW - scopeW;
    if (bitW < 52) {
      heroW = Math.max(96, inner * 0.36);
      scopeW = Math.max(90, inner * 0.32);
      bitW = inner - heroW - scopeW;
    }
    hd1H = Math.max(78, Math.min(midH - 56, midH * 0.58));
    scopeH = Math.max(78, Math.min(midH - 56, midH * 0.56));
    addTile(tiles, "hd1", 2, midY, heroW, hd1H);
    addTile(tiles, "trk", 2, midY + hd1H + splitG, heroW, midH - hd1H - splitG);
    addTile(tiles, "scope", 2 + heroW + g, midY, scopeW, scopeH);
    addTile(tiles, "fft", 2 + heroW + g, midY + scopeH + splitG, scopeW, midH - scopeH - splitG);
    addTile(tiles, "bits", 2 + heroW + scopeW + g * 2, midY, bitW, midH);
    addTile(tiles, "ladder", w - j9w - ladW - g, midY, ladW, midH);
    addTile(tiles, "j9", w - j9w, 2, j9w - 2, h - 4);

    var botY = h - botH;
    var railX = p.via.x + p.via.w + g;
    var railW = w - railX - j9w - g;
    addTile(tiles, "wave", railX, botY, railW * 0.36, botH - 2);
    addTile(tiles, "hex", railX + railW * 0.36 + g, botY, railW * 0.28, botH - 2);
    addTile(tiles, "io", railX + railW * 0.62 + g, botY, railW * 0.22, botH - 2);
    addTile(tiles, "rail", railX + railW * 0.84 + g, botY, railW * 0.16 - g, botH - 2);
    return tiles;
  }

  function tileHot(id) {
    if (sbHover === id) return 1;
    if (sbHit.id === id && performance.now() - sbHit.at < 420) return 2;
    return 0;
  }

  function platter(ctx, cx, cy, r, t, still, seek) {
    var i, a, sweep = still ? 0.7 : t * 1.15 + hd1Ping * 0.8;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.28);
    for (i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(cx, cy, r * i / 4, 0, TAU); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
    for (i = 0; i < 28; i++) {
      a = i * TAU / 28;
      ctx.strokeStyle = rgba(JADE, i % 3 ? 0.26 : 0.5);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - (i % 3 ? 3 : 5)), cy + Math.sin(a) * (r - (i % 3 ? 3 : 5)));
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    if (!still) {
      for (i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r - 1, sweep - (i + 1) * 0.16, sweep - i * 0.16);
        ctx.closePath();
        ctx.fillStyle = rgba(JADE, 0.14 - i * 0.028);
        ctx.fill();
      }
    }
    ctx.strokeStyle = rgba(HI, 0.92);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sweep) * (r - 1), cy + Math.sin(sweep) * (r - 1)); ctx.stroke();
    if (seek) {
      ctx.strokeStyle = rgba(COPPER, 0.9);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(seek.x, seek.y); ctx.stroke();
      ctx.strokeRect(seek.x - 4, seek.y - 4, 8, 8);
    }
    ctx.fillStyle = rgba(HI, 0.95);
    ctx.fillRect(cx - 1, cy - 1, 3, 3);
  }

  function scopeWave(u, t, still, mode) {
    var tt = still ? 0 : t;
    if (mode === 1) return 0.34 * Math.sin(TAU * u * (2 + u * 6) - tt * 2.4);
    if (mode === 2) return 0.28 * Math.sin(TAU * u * 2.1 - tt * 1.8) * (0.55 + 0.45 * Math.sin(tt * 3 + u * 8));
    return 0.32 * Math.sin(TAU * u * 2.2 - tt * 2.1) + 0.1 * Math.sin(TAU * u * 5.1 + tt * 1.2);
  }

  function scope(ctx, x, y, w, h, t, still, cursorX) {
    var i, u, s, cy = y + h / 2;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.14);
    ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ctx.stroke();
    ticksH(ctx, x, y + h - 4, w, 12);
    for (var tr = 1; tr >= 0; tr--) {
      ctx.beginPath();
      for (i = 0; i <= w; i += 2) {
        u = i / w;
        s = scopeWave(u, t - tr * 0.12, still, scopeMode);
        if (i) ctx.lineTo(x + i, cy + s * h); else ctx.moveTo(x + i, cy + s * h);
      }
      ctx.strokeStyle = rgba(tr ? DIM : HI, tr ? 0.38 : 0.9);
      ctx.stroke();
    }
    var gx = cursorX != null ? cursorX : x + w * ((still ? 0.4 : t * 0.18) % 1);
    ctx.fillStyle = rgba(COPPER, 0.75);
    ctx.fillRect(gx, y, 1, h);
    ctx.fillRect(gx - 3, cy - 1, 7, 1);
  }

  function lissajous(ctx, cx, cy, rx, ry, t, still) {
    var i, a, px, py, pr = PHASES[phaseN], tt = still ? 0.4 : t * 0.85, head, trail;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.22);
    ctx.strokeRect(cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.strokeStyle = rgba(JADE, 0.12);
    ctx.beginPath(); ctx.moveTo(cx - rx, cy); ctx.lineTo(cx + rx, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - ry); ctx.lineTo(cx, cy + ry); ctx.stroke();
    for (trail = 3; trail >= 0; trail--) {
      ctx.beginPath();
      for (i = 0; i <= 110; i++) {
        a = i / 110 * TAU;
        px = cx + Math.sin(a * pr[0] + tt - trail * 0.18) * rx * 0.84;
        py = cy + Math.sin(a * pr[1] + (tt - trail * 0.18) * 0.7) * ry * 0.84;
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.strokeStyle = rgba(trail ? JADE : HI, trail ? 0.16 + (3 - trail) * 0.08 : 0.92);
      ctx.stroke();
    }
    head = still ? 1.2 : t * 2.4;
    px = cx + Math.sin(head * pr[0] + tt) * rx * 0.84;
    py = cy + Math.sin(head * pr[1] + tt * 0.7) * ry * 0.84;
    ctx.fillStyle = rgba(HI, 0.98);
    ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
  }

  function spectrum(ctx, x, y, w, h, t, still, spike) {
    var n = Math.max(6, Math.min(22, (w / 7) | 0)), step = w / n, i, v, segs, s;
    for (i = 0; i < n; i++) {
      v = still ? 0.35 + 0.35 * Math.abs(Math.sin(i * 0.47)) :
        0.26 + 0.4 * Math.abs(Math.sin(i * 0.38 + t * 1.3)) + 0.16 * Math.abs(Math.sin(i * 1.6 - t * 2.1));
      if (spike) v = clamp(v + 0.28 * spike, 0.08, 0.98);
      segs = Math.max(1, (h / 4) | 0);
      for (s = 0; s < segs; s++) {
        if ((s + 1) / segs > v) break;
        ctx.fillStyle = rgba(s > segs * 0.78 ? COPPER : JADE, 0.28 + 0.5 * (s / segs));
        ctx.fillRect(snap(x + i * step), snap(y + h - (s + 1) * (h / segs)), Math.max(2, step - 2), Math.max(2, h / segs - 1));
      }
    }
  }

  function bitfield(ctx, x, y, w, h, t, still, hover) {
    var nx = Math.max(8, Math.min(22, (w / 6) | 0)), ny = Math.max(5, Math.min(12, (h / 6) | 0));
    var dx = w / nx, dy = h / ny, i, j, on, scan = still ? 2 : (((t * 7) | 0) + (bitSweep && performance.now() - sbHit.at < 700 ? ((performance.now() - sbHit.at) / 28) | 0 : 0)) % nx;
    ctx.fillStyle = rgba(COPPER, 0.16);
    ctx.fillRect(x + scan * dx, y, dx - 1, h);
    for (i = 0; i < nx; i++) {
      for (j = 0; j < ny; j++) {
        on = still ? ((i * 7 + j * 3) & 3) === 0 :
          Math.sin(i * 0.49 - t * 1.4) + Math.cos(j * 0.65 + t) > 0.55;
        if (hover && hover.x >= x + i * dx && hover.x < x + (i + 1) * dx && hover.y >= y + j * dy && hover.y < y + (j + 1) * dy) on = 1;
        ctx.fillStyle = rgba(on ? HI : JADE, on ? 0.82 : 0.12);
        ctx.fillRect(snap(x + i * dx), snap(y + j * dy), Math.max(2, dx * 0.62), Math.max(2, dy * 0.62));
      }
    }
  }

  function eyeDiag(ctx, x, y, w, h, t, still) {
    var trail, j, i, u, f, v, cy = y + h / 2, jitter, sampleX, sampleY;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.16);
    ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ctx.stroke();
    ctx.strokeStyle = rgba(JADE, 0.1);
    ctx.beginPath(); ctx.moveTo(x + w * 0.5, y); ctx.lineTo(x + w * 0.5, y + h); ctx.stroke();
    for (trail = 4; trail >= 0; trail--) {
      ctx.beginPath();
      for (j = 0; j < 6; j++) {
        jitter = still ? 0 : 0.08 * Math.sin(t * 3.1 + j * 1.7 + trail);
        for (i = 0; i <= 36; i++) {
          u = i / 36;
          f = TAU * u + 0.22 * Math.sin(j * 3.1 + (still ? 0 : t * 1.15) - trail * 0.12) + jitter;
          v = cy + h * 0.34 * Math.tanh(Math.cos(f) * 1.45) * (j % 2 ? 1 : -1);
          if (i) ctx.lineTo(x + w * u, v); else ctx.moveTo(x, v);
        }
      }
      ctx.strokeStyle = rgba(trail ? JADE : HI, trail ? 0.12 + (4 - trail) * 0.06 : 0.78);
      ctx.stroke();
    }
    sampleX = x + w * (still ? 0.5 : 0.5 + 0.04 * Math.sin(t * 2.2 + eyeShift));
    sampleY = cy + (still ? 0 : h * 0.08 * Math.sin(t * 4.4));
    ctx.strokeStyle = rgba(COPPER, 0.85);
    ctx.beginPath(); ctx.moveTo(sampleX - 4, sampleY); ctx.lineTo(sampleX + 4, sampleY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sampleX, sampleY - 4); ctx.lineTo(sampleX, sampleY + 4); ctx.stroke();
    ctx.fillStyle = rgba(HI, 0.98);
    ctx.fillRect(sampleX - 1.5, sampleY - 1.5, 3, 3);
  }

  function compass(ctx, cx, cy, r, t, still) {
    var a = still ? 0.6 : t * 0.42 + attNudge * 0.08;
    var pitch = still ? 0.35 : 0.28 + 0.18 * Math.sin(t * 0.9);
    var pip = still ? 1.1 : t * 0.7 + 0.4;
    var i, tx, ty;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.28);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, TAU); ctx.stroke();
    for (i = 0; i < 24; i++) {
      ctx.strokeStyle = rgba(JADE, i % 6 === 0 ? 0.7 : 0.32);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(i * TAU / 24) * (r - (i % 6 === 0 ? 5 : 3)), cy + Math.sin(i * TAU / 24) * (r - (i % 6 === 0 ? 5 : 3)));
      ctx.lineTo(cx + Math.cos(i * TAU / 24) * r, cy + Math.sin(i * TAU / 24) * r);
      ctx.stroke();
    }
    ctx.fillStyle = rgba(SILK, 0.7);
    font(ctx, 6);
    ctx.fillText("N", cx - 2, cy - r + 8);
    ctx.strokeStyle = rgba(COPPER, 0.7);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.78, a - 0.55, a + 0.18);
    ctx.stroke();
    ctx.strokeStyle = rgba(HI, 0.92);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); ctx.stroke();
    ctx.strokeStyle = rgba(JADE, 0.55);
    ctx.beginPath(); ctx.arc(cx, cy, r * pitch, -0.4, 1.1); ctx.stroke();
    tx = cx + Math.cos(pip) * r * 0.48;
    ty = cy + Math.sin(pip) * r * 0.48;
    ctx.fillStyle = rgba(COPPER, 0.95);
    ctx.fillRect(tx - 1.5, ty - 1.5, 3, 3);
    ctx.fillStyle = rgba(HI, 0.95);
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }

  function thermal(ctx, x, y, w, h, t, still, spike) {
    var v = still ? 0.46 : 0.4 + 0.14 * Math.sin(t * 0.85) + (spike ? 0.18 : 0);
    var segs = Math.max(6, Math.min(10, (h / 4) | 0)), i, on, colW = Math.max(8, w * 0.28);
    var colX = x + 2, sparkX = colX + colW + 4, sparkW = Math.max(10, w - colW - 8);
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.35);
    ctx.strokeRect(colX, y, colW, h);
    for (i = 0; i < segs; i++) {
      on = (i + 1) / segs <= v;
      ctx.fillStyle = rgba(i > segs * 0.78 ? COPPER : (on ? HI : JADE), on ? 0.82 : 0.12);
      ctx.fillRect(colX + 1, y + h - (i + 1) * (h / segs) + 1, colW - 2, Math.max(2, h / segs - 2));
    }
    ctx.fillStyle = rgba(COPPER, 0.9);
    ctx.fillRect(colX - 1, y + h * (1 - 0.78), colW + 2, 1);
    ctx.beginPath();
    for (i = 0; i <= sparkW; i += 2) {
      var sv = still ? 0.45 : 0.42 + 0.28 * Math.sin(i * 0.18 + t * 2.1) + 0.1 * Math.sin(i * 0.41 - t);
      var sy = y + h - sv * h;
      if (i) ctx.lineTo(sparkX + i, sy); else ctx.moveTo(sparkX, sy);
    }
    ctx.strokeStyle = rgba(HI, 0.8);
    ctx.stroke();
  }

  function lockBadge(ctx, x, y, w, h, t, still, hover) {
    var cx = x + w / 2, cy = y + h * 0.52, r = Math.min(w, h) * 0.34;
    var locked = still || !(lockFlip && performance.now() - sbHit.at < 500);
    var err = still ? 0.4 : t * (locked ? 1.6 : 3.4);
    var pulse = still ? 0.7 : 0.55 + 0.35 * Math.abs(Math.sin(t * 2.4));
    hair(ctx);
    ctx.strokeStyle = rgba(locked ? HI : COPPER, 0.35 + pulse * 0.4);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(JADE, 0.45);
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.28, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(locked ? HI : COPPER, 0.9);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(err) * (r - 1), cy + Math.sin(err) * (r - 1));
    ctx.stroke();
    ctx.fillStyle = rgba(locked ? HI : COPPER, 0.95);
    ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
    if (hover) {
      ctx.strokeStyle = rgba(COPPER, 0.7);
      ctx.strokeRect(cx - r - 2, cy - r - 2, r * 2 + 4, r * 2 + 4);
    }
  }

  function crcMatrix(ctx, x, y, w, h, t, still) {
    var nx = Math.max(6, Math.min(9, (w / 7) | 0)), ny = Math.max(4, Math.min(6, (h / 7) | 0));
    var i, j, on, scroll = still ? 0 : ((t * 9 + crcTick * 3) | 0), check = still ? 2 : ((t * 7) | 0) % nx;
    ctx.fillStyle = rgba(COPPER, 0.14);
    ctx.fillRect(x + check * (w / nx), y, w / nx - 1, h);
    for (i = 0; i < nx; i++) for (j = 0; j < ny; j++) {
      on = still ? ((i + j) & 1) : ((i * 3 + j * 5 + scroll) & 3) === 0;
      ctx.fillStyle = rgba(on ? HI : JADE, on ? 0.84 : 0.14);
      ctx.fillRect(x + i * (w / nx), y + j * (h / ny), Math.max(2, w / nx - 2), Math.max(2, h / ny - 2));
      if (!still && i === check && ((scroll + j) & 3) === 0) {
        ctx.fillStyle = rgba(COPPER, 0.95);
        ctx.fillRect(x + i * (w / nx) + 1, y + j * (h / ny) + 1, 2, 2);
      }
    }
  }

  function waterfall(ctx, x, y, w, h, t, still) {
    var rows = Math.max(4, (h / 5) | 0), i, j, v;
    for (j = 0; j < rows; j++) {
      for (i = 0; i < w; i += 3) {
        v = 0.5 + 0.5 * Math.sin(i * 0.08 + j * 0.4 + (still ? 0 : t * 1.4));
        ctx.fillStyle = rgba(v > 0.72 ? HI : JADE, 0.12 + v * 0.45);
        ctx.fillRect(x + i, y + j * (h / rows), 2, Math.max(1, h / rows - 1));
      }
    }
  }

  function ladder(ctx, x, y, w, h, t, still) {
    var n = Math.max(6, Math.min(12, (h / 12) | 0)), i, v, yy, fill = ladFill && performance.now() - sbHit.at < 500;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.28);
    ctx.beginPath(); ctx.moveTo(x + 18, y); ctx.lineTo(x + 18, y + h); ctx.stroke();
    for (i = 0; i < n; i++) {
      yy = y + i * (h / n);
      v = still ? 0.35 + (i % 4) * 0.12 : 0.22 + 0.7 * Math.abs(Math.sin(t * 0.9 + i * 0.7));
      if (fill) v = clamp(v + 0.25, 0.1, 0.98);
      label(ctx, x, yy + 8, ("0" + (i * 4).toString(16).toUpperCase()).slice(-2), SILK, 0.7, 7);
      ctx.fillStyle = rgba(JADE, 0.14);
      ctx.fillRect(x + 20, yy + 2, w - 22, Math.max(3, h / n - 4));
      ctx.fillStyle = rgba(i === n - 1 ? COPPER : HI, 0.72);
      ctx.fillRect(x + 20, yy + 2, (w - 22) * v, Math.max(3, h / n - 4));
    }
  }

  function railStrip(ctx, tile, t, still) {
    var vals = [
      ["CLK", still ? "100" : String(96 + ((t * 3 + railTick) | 0) % 8)],
      ["BUS", still ? "4F" : hexLine(t, still, 1).slice(0, 2)],
      ["SYN", still || ((t * 2) | 0) % 5 ? "OK" : "LK"],
      ["TMP", still ? "38" : String(36 + ((t * 1.3) | 0) % 5)],
      ["LD", still ? "41" : String(28 + ((t * 11) | 0) % 40)]
    ];
    var pad = 5, innerH = tile.h - pad * 2, n = vals.length, i, size, step, base, maxW;
    size = tile.w < 54 ? 6 : 7;
    if (innerH < n * (size + 3)) {
      n = Math.max(3, Math.min(5, (innerH / (size + 3)) | 0));
    }
    step = innerH / n;
    maxW = tile.w - pad * 2;
    for (i = 0; i < n; i++) {
      base = tile.y + pad + size + i * step;
      if (base > tile.y + tile.h - pad - 1) base = tile.y + tile.h - pad - 1;
      fitLabel(ctx, tile.x + pad, base, vals[i][0] + " " + vals[i][1], maxW, i === 2 ? HI : SILK, 0.9, size);
    }
  }

  function servoTrace(ctx, x, y, w, h, t, still, hover) {
    var seeking = trkSeek && performance.now() - sbHit.at < 700;
    var head = hover ? clamp((hover.x - x) / Math.max(1, w), 0.04, 0.96) :
      (still ? 0.42 : 0.5 + 0.38 * Math.sin(t * (seeking ? 2.4 : 0.95) + (seeking ? 1.1 : 0)));
    var i, n = Math.max(8, Math.min(16, (w / 8) | 0)), v, hx = x + head * w;
    var trackY = y + h * 0.32, histY = y + h * 0.52, histH = h * 0.44;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.28);
    ctx.beginPath(); ctx.moveTo(x, trackY); ctx.lineTo(x + w, trackY); ctx.stroke();
    ticksH(ctx, x, trackY + 4, w, 10);
    ctx.fillStyle = rgba(JADE, 0.16);
    ctx.fillRect(x, trackY - 5, w, 10);
    ctx.fillStyle = rgba(seeking ? COPPER : HI, 0.95);
    ctx.fillRect(hx - 2, trackY - 7, 4, 14);
    ctx.strokeStyle = rgba(COPPER, 0.8);
    ctx.beginPath(); ctx.moveTo(hx, y + 2); ctx.lineTo(hx, histY - 2); ctx.stroke();
    for (i = 0; i < n; i++) {
      v = still ? 0.3 + 0.4 * Math.abs(Math.sin(i * 0.55)) :
        0.22 + 0.55 * Math.abs(Math.sin(i * 0.47 + t * 1.6)) + (Math.abs(i / n - head) < 0.08 ? 0.22 : 0);
      ctx.fillStyle = rgba(Math.abs(i / n - head) < 0.08 ? COPPER : JADE, 0.28 + v * 0.55);
      ctx.fillRect(snap(x + i * (w / n)), snap(histY + histH * (1 - v)), Math.max(2, w / n - 2), histH * v);
    }
  }

  function fftPlot(ctx, x, y, w, h, t, still, hover) {
    var n = Math.max(8, Math.min(20, (w / 6) | 0)), i, v, peak = 0, peakI = 0, step = w / n;
    var cursor = hover ? clamp(((hover.x - x) / Math.max(1, w)) * n | 0, 0, n - 1) : -1;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.16);
    ctx.beginPath(); ctx.moveTo(x, y + h - 1); ctx.lineTo(x + w, y + h - 1); ctx.stroke();
    for (i = 0; i < n; i++) {
      if (fftMode === 1) v = still ? 0.4 : 0.28 + 0.55 * Math.abs(Math.sin(i * 0.22 - t * 2.2));
      else if (fftMode === 2) v = still ? 0.22 : 0.16 + 0.18 * Math.abs(Math.sin(i * 1.3 + t));
      else v = still ? 0.3 + 0.45 * Math.abs(Math.sin(i * 0.7)) :
        0.18 + 0.5 * Math.abs(Math.sin(i * 0.62 + t * 1.4)) + (i % 4 === 0 ? 0.18 : 0);
      if (v > peak) { peak = v; peakI = i; }
      ctx.fillStyle = rgba(i === cursor || i === peakI ? COPPER : JADE, i === cursor ? 0.9 : 0.28 + v * 0.55);
      ctx.fillRect(snap(x + i * step), snap(y + h * (1 - v)), Math.max(2, step - 2), h * v);
    }
    ctx.beginPath();
    for (i = 0; i <= w; i += 2) {
      v = fftMode === 1 ? 0.5 + 0.35 * Math.sin(i * 0.08 - (still ? 0 : t * 2.4)) :
        0.42 + 0.22 * Math.sin(i * 0.11 + (still ? 0 : t * 1.3));
      if (i) ctx.lineTo(x + i, y + h * (1 - v)); else ctx.moveTo(x, y + h * (1 - v));
    }
    ctx.strokeStyle = rgba(HI, 0.75);
    ctx.stroke();
  }

  function j9strip(ctx, tile, t, still, rec) {
    var pins = j9Geom(rec), n = pins.n, i, on, amber, py, barX, barW, barH, pulse, strobe;
    var burst = j9Burst && performance.now() - sbHit.at < 700;
    var hover = sbHover === "j9" && sbPtr.on;
    barX = tile.x + 4;
    barW = Math.max(10, pins.padX - tile.x - 16);
    hair(ctx);
    for (i = 0; i < n; i++) {
      py = pins.y0 + i * pins.step;
      if (py < tile.y + 12 || py > tile.y + tile.h - 6) continue;
      strobe = burst && ((performance.now() - sbHit.at) / 28 | 0) % n === i;
      on = still ? i % 3 === 0 : (((t * 6) | 0) + i) % 4 === 0 || strobe || (hover && j9Pin === i);
      amber = !still && (((t * 3) | 0) + i * 5) % 17 === 0;
      barH = 4;
      ctx.fillStyle = rgba(amber || strobe ? COPPER : (on ? HI : JADE), on || strobe ? 0.9 : 0.2);
      ctx.fillRect(barX, py - 2, barW, barH);
      ctx.strokeStyle = rgba(on || strobe ? HI : JADE, on || strobe ? 0.85 : 0.28);
      ctx.beginPath();
      ctx.moveTo(barX + barW, py);
      ctx.lineTo(pins.padX - 3, py);
      ctx.stroke();
      if (!still && (on || strobe)) {
        pulse = ((t * 1.8 + i * 0.17) % 1);
        ctx.fillStyle = rgba(amber || strobe ? COPPER : HI, 0.95);
        ctx.fillRect(barX + barW + pulse * (pins.padX - 3 - barX - barW), py - 1, 3, 2);
      }
      ctx.fillStyle = rgba(amber || strobe ? COPPER : (on ? HI : JADE), on || strobe ? 0.98 : 0.35);
      ctx.beginPath(); ctx.arc(pins.padX, py, 2.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(on || strobe ? HI : JADE, on || strobe ? 0.95 : 0.4);
      ctx.beginPath(); ctx.arc(pins.ringX, py, 2.7, 0, TAU); ctx.stroke();
      if (on || strobe) {
        ctx.strokeStyle = rgba(amber || strobe ? COPPER : HI, 0.55);
        ctx.beginPath(); ctx.arc(pins.ringX, py, 4.1, 0, TAU); ctx.stroke();
      }
    }
  }

  function drawTile(ctx, tile, t, still, rec) {
    var id = tile.id, x = tile.x, y = tile.y, w = tile.w, h = tile.h, hot = tileHot(id);
    var hover = sbHover === id && sbPtr.on ? sbPtr : null;
    var ix = x + 5, iy = y + 15, iw = w - 10, ih = Math.max(8, h - 22);
    var rpm = still ? "7200" : String(7180 + ((t * 9) | 0) % 40);
    var att = still ? "274" : String((260 + ((t * 8 + attNudge) | 0) % 30));
    var tmp = still ? "38" : String(36 + ((t * 1.3) | 0) % 5 + (tempSpike && performance.now() - sbHit.at < 500 ? 6 : 0));
    var io = still ? "84" : String((62 + 20 * Math.abs(Math.sin(t * 0.7)) + (ioSpike && performance.now() - sbHit.at < 500 ? 30 : 0)) | 0);
    var seek = hover ? String((hover.x - x) | 0) : (still ? "12" : String(8 + ((t * 7) | 0) % 19));
    var innerX = x + 2, innerY = y + 2, innerW = w - 4, innerH = h - 4;
    frame(ctx, x, y, w, h, hot);
    ctx.save();
    ctx.beginPath();
    ctx.rect(innerX, innerY, innerW, innerH);
    ctx.clip();
    if (id === "hd1") {
      headLabel(ctx, tile, ["HD1 \u00b7 " + rpm + " \u00b7 RPM", "HD1 " + rpm, "HD1"]);
      platter(ctx, x + w * 0.5, y + h * 0.54, Math.min(w * 0.44, (h - 26) * 0.46), t, still, hover && {
        x: clamp(hover.x, x + 10, x + w - 10), y: clamp(hover.y, y + 16, y + h - 10)
      });
      fitLabel(ctx, x + 5, y + h - 6, pickLabel(ctx, ["SEEK " + seek + " ms", "SK " + seek], w - 10, 7), w - 10, SILK, 0.82, 7);
    } else if (id === "trk") {
      headLabel(ctx, tile, ["TRK \u00b7 SERVO", "TRK SERVO", "TRK"]);
      servoTrace(ctx, ix, iy, iw, ih, t, still, hover);
    } else if (id === "scope") {
      headLabel(ctx, tile, ["SCOPE \u00b7 " + ["SIN", "CHIRP", "MOD"][scopeMode] + " \u00b7 V", "SCOPE " + ["SIN", "CHIRP", "MOD"][scopeMode], "SCOPE"]);
      scope(ctx, ix, iy, iw, ih, t, still, hover ? clamp(hover.x, ix, ix + iw) : null);
    } else if (id === "fft") {
      headLabel(ctx, tile, ["FFT \u00b7 " + FFT_MODES[fftMode] + " \u00b7 dB", "FFT " + FFT_MODES[fftMode], "FFT"]);
      fftPlot(ctx, ix, iy, iw, ih, t, still, hover);
    } else if (id === "bits") {
      headLabel(ctx, tile, ["BUS " + hexLine(t, still, 1) + " HEX", "BUS " + hexLine(t, still, 1), "BUS"]);
      bitfield(ctx, ix, iy, iw, Math.max(8, ih - 10), t, still, hover);
      fitLabel(ctx, x + 5, y + h - 6, "0x" + hexLine(t, still, w < 120 ? 2 : 4), w - 10, HI, 0.86, 7);
    } else if (id === "phase") {
      headLabel(ctx, tile, ["XY " + PHASES[phaseN][0] + ":" + PHASES[phaseN][1], "XY"]);
      lissajous(ctx, x + w / 2, y + h * 0.58, Math.min(w, h) * 0.28, Math.min(w, h) * 0.24, t, still);
    } else if (id === "compass") {
      headLabel(ctx, tile, ["ATT " + att + "\u00b0", "ATT " + att, "ATT"]);
      compass(ctx, x + w * 0.5, y + h * 0.58, Math.min(w, h) * 0.28, t + attNudge * 0.2, still);
    } else if (id === "thermal") {
      headLabel(ctx, tile, ["TMP " + tmp + "\u00b0C", "TMP " + tmp + "C", "TMP"]);
      thermal(ctx, ix, iy, iw, ih, t, still, tempSpike && performance.now() - sbHit.at < 500);
    } else if (id === "lock") {
      headLabel(ctx, tile, ["SYNC " + (lockFlip && performance.now() - sbHit.at < 500 ? "RDY" : (still ? "OK" : "LOCK")), "SYNC"]);
      lockBadge(ctx, ix, iy, iw, ih, t, still, hover);
    } else if (id === "wave") {
      headLabel(ctx, tile, ["LANE WF", "LANE"]);
      waterfall(ctx, ix, iy, iw, ih, t + (laneBurst && performance.now() - sbHit.at < 500 ? 2 : 0), still);
    } else if (id === "hex") {
      headLabel(ctx, tile, ["PKT BUS", "PKT"]);
      fitLabel(ctx, x + 5, y + h * 0.62, hexLine(t + pktJump, still, w < 110 ? 2 : 3), w - 10, HI, 0.88, 8);
    } else if (id === "io") {
      headLabel(ctx, tile, ["I/O " + io + " MB/S", "I/O " + io + "M", "I/O " + io, "I/O"]);
      spectrum(ctx, ix, iy, iw, ih, t, still, ioSpike && performance.now() - sbHit.at < 500 ? 1 : 0);
    } else if (id === "ladder") {
      headLabel(ctx, tile, ["REG ADR", "REG"]);
      ladder(ctx, ix, iy, iw, ih, t, still);
    } else if (id === "j9") {
      headLabel(ctx, tile, ["J9 LIVE", "J9"]);
      j9strip(ctx, tile, t, still, rec);
    } else if (id === "rail") {
      railStrip(ctx, tile, t, still);
    } else if (id === "crc") {
      headLabel(ctx, tile, ["CRC " + (still ? "OK" : String((crcTick + ((t * 5) | 0)) % 97)), "CRC"]);
      crcMatrix(ctx, ix, iy, iw, ih, t + crcTick, still);
    } else if (id === "eye") {
      headLabel(ctx, tile, ["EYE NRZ", "EYE"]);
      eyeDiag(ctx, ix, iy, iw, ih, t + eyeShift, still);
    }
    if (hover && w >= 118) fitLabel(ctx, x + w - 46, y + 11, ((hover.x - x) | 0) + "," + ((hover.y - y) | 0), 40, COPPER, 0.9, 7);
    ctx.restore();
  }

  function drawSb2(t, still) {
    if (!sbCan || sbCan.style.display === "none") return;
    var rec = window.__kpSb2, w = sbCan.clientWidth, h = sbCan.clientHeight;
    if (!w || !h || !rec) return;
    var ctx = fit(sbCan, w, h), p = pockets(rec, h), i;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(2, 10, 6, 0.42)";
    ctx.fillRect(0, 0, w, h);
    ctx.clearRect(p.smd.x, p.smd.y, p.smd.w, p.smd.h);
    ctx.clearRect(p.via.x, p.via.y, p.via.w, p.via.h);
    var pins = j9Geom(rec);
    ctx.fillStyle = "rgba(2, 10, 6, 0.94)";
    ctx.fillRect(pins.padX - 8, Math.max(0, pins.y0 - 8), w - (pins.padX - 8), pins.n * pins.step + 12);
    sbTiles = layoutSb2(w, h, rec);
    sbCan.dataset.j9 = "live";
    for (i = 0; i < sbTiles.length; i++) drawTile(ctx, sbTiles[i], t, still, rec);
    sbCan.dataset.tick = String((t * 10) | 0);
    sbCan.dataset.hover = sbHover || "";
    sbCan.dataset.click = sbHit.id || "";
    sbCan.dataset.hits = String(sbHit.n);
  }

  function cellGlyph(ctx, x, y, w, h, kind, t, still, lit) {
    var cx = x + w / 2, cy = y + h / 2, i, a = lit ? 0.9 : 0.45;
    hair(ctx);
    if (kind === 0) {
      ctx.beginPath();
      for (i = 0; i <= 16; i++) {
        var u = i / 16, yy = cy + Math.sin(u * TAU * 1.4 + (still ? 0 : t * 1.1)) * h * 0.18;
        if (i) ctx.lineTo(x + 4 + u * (w - 8), yy); else ctx.moveTo(x + 4, yy);
      }
      ctx.strokeStyle = rgba(HI, a);
      ctx.stroke();
    } else if (kind === 1) {
      ctx.strokeStyle = rgba(JADE, a);
      ctx.strokeRect(cx - 5, cy - 5, 10, 10);
      ctx.beginPath(); ctx.moveTo(cx - 7, cy); ctx.lineTo(cx + 7, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx, cy + 7); ctx.stroke();
    } else if (kind === 2) {
      label(ctx, x + 5, cy + 3, still ? "A7" : ((t * 3 + x) | 0).toString(16).toUpperCase().slice(-2), HI, a, 8);
    } else if (kind === 3) {
      var ping = still ? 0.4 : ((t * 0.7 + x * 0.01) % 1);
      ctx.strokeStyle = rgba(HI, a * (1 - ping * 0.6));
      ctx.beginPath(); ctx.arc(cx, cy, 3 + ping * 6, 0, TAU); ctx.stroke();
      ctx.fillStyle = rgba(HI, a);
      ctx.fillRect(cx - 1, cy - 1, 2, 2);
    } else {
      for (i = 0; i < 4; i++) {
        var bh = 3 + ((still ? i : Math.abs(Math.sin(t + i + x))) * 7);
        ctx.fillStyle = rgba(JADE, a);
        ctx.fillRect(x + 6 + i * 5, cy + 5 - bh, 3, bh);
      }
    }
  }

  function drawHs(t, still) {
    if (!hsCan) return;
    var box = hsCan.getBoundingClientRect();
    var w = Math.max(1, box.width), h = Math.max(1, box.height);
    var ctx = fit(hsCan, w, h);
    var cols = w < 220 ? 5 : 6, rows = 4, i, j, x, y, cw, rh, pkt, lit, gx, gy, turn, along;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(0, 8, 5, 0.5)";
    ctx.fillRect(0, 0, w, h);
    frame(ctx, 0.5, 0.5, w - 1, h - 1);
    cw = (w - 30) / cols;
    rh = (h - 14) / rows;
    hair(ctx);
    for (i = 0; i < cols; i++) {
      x = 24 + i * cw + cw / 2;
      ctx.strokeStyle = rgba(JADE, 0.26);
      ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x, h - 8); ctx.stroke();
    }
    for (j = 0; j < rows; j++) {
      y = 7 + j * rh + rh / 2;
      lit = j === hsBus;
      ctx.strokeStyle = rgba(lit ? HI : JADE, lit ? 0.78 : 0.28);
      ctx.beginPath(); ctx.moveTo(6, y); ctx.lineTo(w - 6, y); ctx.stroke();
      ctx.fillStyle = rgba(lit ? COPPER : JADE, lit ? 0.95 : 0.45);
      ctx.fillRect(3, y - 2, 4, 4);
      label(ctx, 8, y - 4, "J" + (j + 1), lit ? HI : SILK, lit ? 0.95 : 0.5, 7);
      for (i = 0; i < 3; i++) {
        pkt = still ? 0.28 + i * 0.22 : ((t * (0.2 + j * 0.025) + i * 0.31 + j * 0.08) % 1);
        along = 12 + pkt * (w - 24);
        turn = (i + j) % 3 === 0 && pkt > 0.42 && pkt < 0.72;
        gx = 24 + (((along - 24) / cw) | 0) * cw + cw / 2;
        if (turn) {
          gy = y + (pkt - 0.42) / 0.3 * ((j < rows - 1 ? 1 : -1) * rh * 0.7);
          ctx.fillStyle = rgba(lit ? HI : (j % 2 ? COPPER : JADE), lit ? 0.95 : 0.62);
          ctx.fillRect(gx - 1, gy, 2, 4);
        } else {
          ctx.fillStyle = rgba(lit ? HI : (j % 2 ? COPPER : JADE), lit ? 0.95 : 0.62);
          ctx.fillRect(along, y - 1, lit ? 6 : 4, 2);
        }
      }
    }
    for (j = 0; j < rows; j++) {
      for (i = 0; i < cols; i++) {
        x = 24 + i * cw; y = 7 + j * rh;
        ctx.fillStyle = rgba(j === hsBus ? HI : JADE, j === hsBus ? 0.9 : 0.62);
        ctx.fillRect(x + cw / 2 - 1.5, y + rh / 2 - 1.5, 3, 3);
        if ((i + j) % 2 === 0 || j === hsBus) cellGlyph(ctx, x + 2, y + 2, cw - 4, rh - 4, (i + j * 2) % 5, t, still, j === hsBus);
      }
    }
    hsCan.dataset.mode = "j" + (hsBus + 1);
    hsCan.dataset.grid = "pcb";
    hsCan.dataset.tick = String((t * 10) | 0);
  }

  function hitTile(x, y) {
    var i, t;
    for (i = 0; i < sbTiles.length; i++) {
      t = sbTiles[i];
      if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) return t;
    }
    return null;
  }
  function localPtr(e) {
    var r = sbCan.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function onSbMove(e) {
    var p = localPtr(e), tile = hitTile(p.x, p.y);
    sbPtr = { x: p.x, y: p.y, on: 1 };
    sbHover = tile ? tile.id : "";
    j9Pin = -1;
    if (tile && tile.id === "j9" && window.__kpSb2) {
      var pins = j9Geom(window.__kpSb2);
      j9Pin = clamp(((p.y - pins.y0 + pins.step / 2) / pins.step) | 0, 0, pins.n - 1);
    }
    sbCan.style.cursor = tile ? "pointer" : "default";
    kick();
  }
  function onSbLeave() {
    sbHover = "";
    sbPtr.on = 0;
    j9Pin = -1;
    if (sbCan) sbCan.style.cursor = "default";
    kick();
  }
  function onSbClick(e) {
    var p = localPtr(e), tile = hitTile(p.x, p.y);
    if (!tile) return;
    sbHit = { id: tile.id, n: sbHit.n + 1, at: performance.now() };
    if (tile.id === "hd1") hd1Ping++;
    else if (tile.id === "scope") scopeMode = (scopeMode + 1) % 3;
    else if (tile.id === "phase") phaseN = (phaseN + 1) % PHASES.length;
    else if (tile.id === "bits") { bitSweep = 1; j9Burst = 1; }
    else if (tile.id === "io") ioSpike = 1;
    else if (tile.id === "j9") { j9Burst = 1; }
    else if (tile.id === "trk") trkSeek = 1;
    else if (tile.id === "fft") fftMode = (fftMode + 1) % FFT_MODES.length;
    else if (tile.id === "compass") attNudge += 7;
    else if (tile.id === "eye") eyeShift += 0.8;
    else if (tile.id === "thermal") tempSpike = 1;
    else if (tile.id === "lock") lockFlip = 1;
    else if (tile.id === "crc") crcTick++;
    else if (tile.id === "wave") laneBurst = 1;
    else if (tile.id === "hex") pktJump += 3;
    else if (tile.id === "ladder") ladFill = 1;
    else if (tile.id === "rail") railTick++;
    kick();
  }

  /* Live circuit. Same 4x2 / 6x2 packet rects and linear travel as BUS · SIGNAL, routed on traces the board already draws. */
  var lcOn = 0, lcSw = 0, lcRoute = 0, lcPaths = [], lcPk = [], lcOv = 0, lcBtn = 0, lcWait = 0, lcGh = 0, lcSeen = 0, lcFlash = 0, lcResizeT = 0, lcPads = [];
  var lcPhone = matchMedia("(max-width: 760px)");
  var LC_KEY = "karpage.live.sw1", LC_GH = "karpage.live.push";
  try { lcSw = localStorage.getItem(LC_KEY) === "1" ? 1 : 0; } catch (e) {}
  try { lcSeen = +localStorage.getItem(LC_GH) || 0; } catch (e) {}

  function lcBox(n) {
    if (!n) return 0;
    var r = n.getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, r: r.right + scrollX, b: r.bottom + scrollY };
  }
  function lcSplit(d) {
    var out = [], cur = [], re = /([MmLlHhVvZz])([^MmLlHhVvZz]*)/g, m, cmd, nums, x = 0, y = 0, i;
    if (!d) return out;
    while ((m = re.exec(d))) {
      cmd = m[1];
      nums = (m[2].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || []).map(Number);
      if (cmd === "Z" || cmd === "z") {
        if (cur.length > 1) { cur.push([cur[0][0], cur[0][1]]); out.push(cur); }
        cur = [];
        continue;
      }
      if (cmd === "M" || cmd === "m") {
        if (cur.length > 1) out.push(cur);
        x = cmd === "m" ? x + nums[0] : nums[0];
        y = cmd === "m" ? y + nums[1] : nums[1];
        cur = [[x, y]];
        for (i = 2; i < nums.length; i += 2) {
          x = cmd === "m" ? x + nums[i] : nums[i];
          y = cmd === "m" ? y + nums[i + 1] : nums[i + 1];
          cur.push([x, y]);
        }
      } else if (cmd === "L" || cmd === "l") {
        for (i = 0; i + 1 < nums.length; i += 2) {
          x = cmd === "l" ? x + nums[i] : nums[i];
          y = cmd === "l" ? y + nums[i + 1] : nums[i + 1];
          cur.push([x, y]);
        }
      } else if (cmd === "H" || cmd === "h") {
        for (i = 0; i < nums.length; i++) {
          x = cmd === "h" ? x + nums[i] : nums[i];
          cur.push([x, y]);
        }
      } else if (cmd === "V" || cmd === "v") {
        for (i = 0; i < nums.length; i++) {
          y = cmd === "v" ? y + nums[i] : nums[i];
          cur.push([x, y]);
        }
      }
    }
    if (cur.length > 1) out.push(cur);
    return out;
  }
  function lcMeasure(pts) {
    var segs = [], len = 0, i, dx, dy, L;
    for (i = 1; i < pts.length; i++) {
      dx = pts[i][0] - pts[i - 1][0];
      dy = pts[i][1] - pts[i - 1][1];
      L = Math.hypot(dx, dy);
      segs.push({ x: pts[i - 1][0], y: pts[i - 1][1], dx: dx, dy: dy, L: L, s: len });
      len += L;
    }
    return { pts: pts, segs: segs, len: len };
  }
  function lcAt(path, d) {
    var i, s, u, last;
    if (!path || !path.pts.length) return { x: 0, y: 0, dx: 1, dy: 0 };
    if (d <= 0) return { x: path.pts[0][0], y: path.pts[0][1], dx: 1, dy: 0 };
    if (d >= path.len) {
      last = path.pts[path.pts.length - 1];
      return { x: last[0], y: last[1], dx: 1, dy: 0 };
    }
    for (i = 0; i < path.segs.length; i++) {
      s = path.segs[i];
      if (d <= s.s + s.L + 0.01) {
        u = s.L ? (d - s.s) / s.L : 0;
        return { x: s.x + s.dx * u, y: s.y + s.dy * u, dx: s.dx, dy: s.dy };
      }
    }
    last = path.pts[path.pts.length - 1];
    return { x: last[0], y: last[1], dx: 1, dy: 0 };
  }
  function lcJoin(parts) {
    var pts = [], i, j, p;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (!p || !p.length) continue;
      for (j = 0; j < p.length; j++) {
        if (pts.length && Math.abs(pts[pts.length - 1][0] - p[j][0]) < 0.6 && Math.abs(pts[pts.length - 1][1] - p[j][1]) < 0.6) continue;
        pts.push(p[j]);
      }
    }
    return pts;
  }
  function lcBusY(cu, yHint) {
    var lines = lcSplit(cu), i, p, y, best = yHint, d, bestD = 1e9;
    for (i = 0; i < lines.length; i++) {
      p = lines[i];
      if (p.length < 2) continue;
      if (Math.abs(p[0][1] - p[p.length - 1][1]) > 12) continue;
      if (Math.abs(p[p.length - 1][0] - p[0][0]) < 80) continue;
      y = p[0][1];
      d = Math.abs(y - yHint);
      if (d < bestD) { bestD = d; best = y; }
    }
    return best;
  }
  function lcBusLine(cu, yHint, lane) {
    var lines = lcSplit(cu), i, p, y, hits = [];
    for (i = 0; i < lines.length; i++) {
      p = lines[i];
      if (p.length < 2) continue;
      if (Math.abs(p[0][1] - p[p.length - 1][1]) > 10) continue;
      if (Math.abs(p[p.length - 1][0] - p[0][0]) < 80) continue;
      y = (p[0][1] + p[p.length - 1][1]) / 2;
      if (Math.abs(y - yHint) < 22) hits.push(p);
    }
    hits.sort(function (a, b) { return a[0][1] - b[0][1]; });
    if (!hits.length) return 0;
    return hits[Math.max(0, Math.min(hits.length - 1, lane))];
  }
  function lcHsPts(pathEl, hs) {
    var pts = [], len, n, i, p;
    if (!pathEl || !hs) return pts;
    len = pathEl.getTotalLength();
    n = Math.max(8, Math.ceil(len / 10));
    for (i = 0; i <= n; i++) {
      p = pathEl.getPointAtLength(len * i / n);
      pts.push([hs.x + p.x, hs.y + p.y]);
    }
    return pts;
  }
  function lcToward(pts, x) {
    if (!pts || pts.length < 2) return pts || [];
    return Math.abs(pts[pts.length - 1][0] - x) <= Math.abs(pts[0][0] - x) ? pts.slice() : pts.slice().reverse();
  }
  function lcAlong(pts, x0, x1) {
    var out = [], i, a, b, lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    if (!pts || pts.length < 2) return [[x0, 0], [x1, 0]];
    for (i = 0; i < pts.length; i++) if (pts[i][0] >= lo - 0.6 && pts[i][0] <= hi + 0.6) out.push(pts[i]);
    if (x0 > x1) out.reverse();
    if (!out.length || Math.abs(out[0][0] - x0) > 0.8) out.unshift([x0, lcYOn(pts, x0)]);
    if (Math.abs(out[out.length - 1][0] - x1) > 0.8) out.push([x1, lcYOn(pts, x1)]);
    return out;
  }
  function lcYOn(pts, x) {
    var i, a, b, t;
    if (!pts || !pts.length) return 0;
    for (i = 1; i < pts.length; i++) {
      a = pts[i - 1]; b = pts[i];
      if (x >= Math.min(a[0], b[0]) - 0.6 && x <= Math.max(a[0], b[0]) + 0.6) {
        t = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return pts[0][1];
  }
  function lcFeedPick(lines, side, u1) {
    var hits = [], i, p, a, b, mx;
    for (i = 0; i < lines.length; i++) {
      p = lines[i];
      if (!p || p.length < 4) continue;
      a = p[0]; b = p[p.length - 1];
      mx = (a[0] + b[0]) / 2;
      if (side === 0 && mx < u1.x - 4) hits.push(p);
      if (side === 1 && mx > u1.r + 4) hits.push(p);
    }
    return hits.length ? hits[(hits.length / 2) | 0] : 0;
  }
  function lcCuD() {
    var n = document.querySelector("svg.mb path.mb-cu:not(.mb-mid)");
    return n && n.getAttribute("d");
  }
  function lcBuild() {
    var ck = lcBox(document.querySelector(".ckrow"));
    var hs = lcBox(document.getElementById("home-screen"));
    var sig = lcBox(document.getElementById("hs-sig"));
    var pads = [].map.call(document.querySelectorAll(".pad"), lcBox);
    lcPads = pads;
    var chip = document.querySelector("svg.mb path.mb-chip");
    var feed = document.querySelector("svg.mb path.mb-feed");
    var cu = document.querySelector("svg.mb path.mb-cu:not(.mb-mid)");
    var hsPath = document.querySelector('.hs-pcb path.pcb-trace[data-i="0"]:not(.dim):not(.rail)');
    var phone = lcPhone.matches, feeds, leftF, rightF, chipD, chipPts, topY, botY, busTop, busBot, route, i, tap, drop, u1, pts, ic, lane, cuD, topLine, botLine, sideF, busEnd, exitX, hsOut, keep, sigPath, prev;
    prev = lcPaths;
    lcPaths = [];
    if (!ck || !hs || !pads.length) return;
    keep = lcPk.map(function (p) {
      var path = prev[p.path];
      return { path: p.path, u: path && path.len ? p.d / path.len : 0, v: p.v, bright: p.bright, born: p.born, hit: p.hit };
    });
    feeds = lcSplit(feed && feed.getAttribute("d"));
    chipD = chip && chip.getAttribute("d");
    chipPts = chipD ? lcSplit(chipD)[0] : 0;
    u1 = chipPts && chipPts.length ? {
      x: Math.min.apply(0, chipPts.map(function (p) { return p[0]; })),
      y: Math.min.apply(0, chipPts.map(function (p) { return p[1]; })),
      r: Math.max.apply(0, chipPts.map(function (p) { return p[0]; })),
      b: Math.max.apply(0, chipPts.map(function (p) { return p[1]; }))
    } : { x: hs.x, y: ck.b + 40, r: hs.r, b: hs.y - 8 };
    cuD = (cu && cu.getAttribute("d")) || lcCuD();
    topY = lcBusY(cuD, ck.b + 28);
    botY = lcBusY(cuD, hs.b + 36);
    lane = lcSw ? 2 : 0;
    topLine = lcBusLine(cuD, topY, lane) || [[28, topY], [ck.r, topY]];
    botLine = lcBusLine(cuD, botY, lane) || [[28, botY], [hs.r, botY]];
    topY = topLine[0][1];
    botY = botLine[0][1];
    leftF = lcFeedPick(feeds, 0, u1);
    rightF = lcFeedPick(feeds, 1, u1);
    busTop = topLine[0][0] <= topLine[topLine.length - 1][0] ? topLine.slice() : topLine.slice().reverse();
    busBot = botLine[0][0] <= botLine[botLine.length - 1][0] ? botLine.slice() : botLine.slice().reverse();
    route = [];
    route.push([ck.x + ck.w * 0.5, ck.b]);
    route.push([ck.x + ck.w * 0.5, lcYOn(busTop, ck.x + ck.w * 0.5)]);
    if (!phone && lcSw) {
      for (i = busTop.length - 1; i >= 0; i--) if (busTop[i][0] <= ck.x + ck.w * 0.5 + 2) route.push(busTop[i]);
      sideF = lcToward(leftF, u1.x);
      if (sideF.length) {
        busEnd = sideF[0];
        route.push([busTop[0][0], busEnd[1]]);
        for (i = 0; i < sideF.length; i++) route.push(sideF[i]);
      } else route.push([u1.x, (u1.y + u1.b) / 2]);
      route.push([u1.x, u1.b]);
    } else if (!phone) {
      for (i = 0; i < busTop.length; i++) if (busTop[i][0] >= ck.x + ck.w * 0.5 - 2) route.push(busTop[i]);
      sideF = lcToward(rightF, u1.r);
      if (sideF.length) {
        busEnd = sideF[0];
        route.push([busTop[busTop.length - 1][0], busEnd[1]]);
        for (i = 0; i < sideF.length; i++) route.push(sideF[i]);
      } else route.push([u1.r, (u1.y + u1.b) / 2]);
      route.push([u1.r, u1.b]);
    } else {
      route.push([lcSw ? hs.x + 10 : hs.r - 10, topY]);
      route.push([lcSw ? u1.x : u1.r, u1.b]);
    }
    route.push([(u1.x + u1.r) * 0.5, hs.y + 8]);
    pts = lcHsPts(hsPath, hs);
    if (pts.length) {
      if (sig && Math.abs(pts[0][0] - (sig.x + sig.w * 0.5)) < Math.abs(pts[pts.length - 1][0] - (sig.x + sig.w * 0.5))) pts = pts.slice().reverse();
      route.push([pts[0][0], hs.y + 8]);
      route.push([pts[0][0], pts[0][1]]);
      for (i = 0; i < pts.length; i++) route.push(pts[i]);
    } else if (sig) {
      route.push([hs.x + 10, hs.b - 10]);
      route.push([sig.x, sig.y + 22]);
    }
    exitX = lcSw ? hs.x + 8 : hs.r - 8;
    hsOut = document.querySelector('.hs-pcb path.pcb-trace.dim:not([data-i])');
    if (sig && !lcSw) {
      route.push([sig.x + 8, sig.y + Math.min(28, sig.h * 0.2)]);
      route.push([sig.r - 8, sig.y + Math.min(28, sig.h * 0.2)]);
      if (!phone && hsOut) {
        sigPath = lcHsPts(hsOut, hs);
        if (sigPath.length) for (i = 0; i < sigPath.length; i++) route.push(sigPath[i]);
      }
    } else if (lcSw && pts && pts.length) {
      var onLane = 0;
      for (i = pts.length - 1; i >= 0; i--) {
        route.push(pts[i]);
        if (pts[i][1] > hs.b - 24) onLane = 1;
        if (onLane && pts[i][0] <= pts[0][0] + 2) break;
      }
      route.push([hs.x + 8, hs.b - 8]);
    }
    route.push([exitX, hs.b - 8]);
    route.push([exitX, lcYOn(busBot, exitX)]);
    tap = exitX;
    for (i = 0; i < pads.length; i++) {
      ic = pads[lcSw ? i : pads.length - 1 - i];
      pts = lcAlong(busBot, tap, ic.x + ic.w * 0.5);
      for (drop = 0; drop < pts.length; drop++) route.push(pts[drop]);
      tap = ic.x + ic.w * 0.5;
      route.push([tap, ic.y + 8]);
      route.push([tap, lcYOn(busBot, tap)]);
    }
    lcPaths = [lcMeasure(lcJoin([route]))];
    if (!phone) {
      drop = [];
      drop.push([ck.x + ck.w * 0.5, ck.b]);
      drop.push([ck.x + ck.w * 0.5, lcYOn(busTop, ck.x + ck.w * 0.5)]);
      if (lcSw) {
        for (i = 0; i < busTop.length; i++) if (busTop[i][0] >= ck.x + ck.w * 0.5 - 2) drop.push(busTop[i]);
        sideF = lcToward(rightF, u1.r);
      } else {
        for (i = busTop.length - 1; i >= 0; i--) if (busTop[i][0] <= ck.x + ck.w * 0.5 + 2) drop.push(busTop[i]);
        sideF = lcToward(leftF, u1.x);
      }
      if (sideF && sideF.length) {
        drop.push([lcSw ? busTop[busTop.length - 1][0] : busTop[0][0], sideF[0][1]]);
        for (i = 0; i < sideF.length; i++) drop.push(sideF[i]);
      }
      drop.push([(u1.x + u1.r) * 0.5, u1.b]);
      drop.push([(u1.x + u1.r) * 0.5, hs.y + 8]);
      drop = lcJoin([drop]);
      if (drop.length > 2) lcPaths.push(lcMeasure(drop));
    }
    lcPlaceSw(botY, hs);
    lcSyncSw();
    if (lcOv) {
      lcOv.style.width = document.documentElement.clientWidth + "px";
      lcOv.style.height = Math.max(pads[pads.length - 1].b + 12, hs.b + 80) + "px";
    }
    lcOn = 1;
    lcRoute = lcSw;
    if (keep.length && lcPaths.length) {
      lcPk = [];
      for (i = 0; i < keep.length; i++) {
        if (!lcPaths[keep[i].path] || !lcPaths[keep[i].path].len) continue;
        lcPk.push({ path: keep[i].path, d: keep[i].u * lcPaths[keep[i].path].len, v: keep[i].v, bright: keep[i].bright, born: keep[i].born, hit: keep[i].hit || {} });
      }
    }
    window.__kpLive = { sw: lcSw, paths: lcPaths.length, packets: lcPk.length, len: lcPaths[0] ? lcPaths[0].len : 0 };
  }
  function lcPlaceSw(botY, hs) {
    if (!lcBtn || !hs) return;
    var x = lcPhone.matches ? hs.x : Math.max(hs.x, (hs.x + hs.r) / 2 - 22);
    lcBtn.style.left = (x | 0) + "px";
    lcBtn.style.top = ((botY - 18) | 0) + "px";
  }
  function lcSyncSw() {
    if (!lcBtn) return;
    lcBtn.setAttribute("aria-checked", lcSw ? "true" : "false");
  }
  function lcCharge(i) {
    var pad = document.querySelectorAll(".pad")[i], pv = pad && pad.querySelector(".pv");
    if (!pv) return;
    pv.classList.add("lc-chg");
    setTimeout(function () { pv.classList.remove("lc-chg"); }, 380);
  }
  function lcSpawn(bright, now) {
    var max = lcPhone.matches ? 2 : 3, path;
    if (!lcPaths.length) return;
    if (!bright && lcPk.length >= max) return;
    path = bright ? 0 : (lcPk.length % lcPaths.length);
    lcPk.push({
      path: path,
      d: 0,
      v: bright ? 0.22 : 0.11 + (lcPk.length % 3) * 0.01,
      bright: bright ? 1 : 0,
      born: now,
      hit: {}
    });
  }
  var lcLast = 0, lcPaint = 0;
  function lcDraw(now, still) {
    var i, p, pos, el, w, h, pads, ic, dt, box;
    if (!lcOn || !lcOv) return;
    if (still) {
      while (lcOv.firstChild) lcOv.removeChild(lcOv.firstChild);
      lcPk = [];
      return;
    }
    dt = lcLast ? Math.min(48, now - lcLast) : 16;
    lcLast = now;
    if (!lcPk.length && now > lcWait) {
      lcSpawn(0, now);
      lcWait = now + 1400 + ((now / 70) | 0) % 1600;
    } else if (lcPk.length < (lcPhone.matches ? 2 : 3) && now > lcWait) {
      lcSpawn(0, now);
      lcWait = now + 2800 + ((now / 50) | 0) % 2400;
    }
    if (lcFlash) { lcSpawn(1, now); lcFlash = 0; }
    for (i = lcPk.length - 1; i >= 0; i--) {
      p = lcPk[i];
      if (!lcPaths[p.path]) { lcPk.splice(i, 1); continue; }
      p.d += p.v * dt;
      if (p.d >= lcPaths[p.path].len) { lcPk.splice(i, 1); continue; }
      pos = lcAt(lcPaths[p.path], p.d);
      for (ic = 0; ic < lcPads.length; ic++) {
        if (p.hit[ic]) continue;
        box = lcPads[ic];
        if (Math.abs(pos.x - (box.x + box.w / 2)) < 18 && pos.y >= box.y - 2 && pos.y <= box.b) {
          p.hit[ic] = 1;
          lcCharge(ic);
        }
      }
    }
    while (lcOv.childNodes.length < lcPk.length) {
      el = document.createElement("i");
      lcOv.appendChild(el);
    }
    while (lcOv.childNodes.length > lcPk.length) lcOv.removeChild(lcOv.lastChild);
    for (i = 0; i < lcPk.length; i++) {
      p = lcPk[i];
      pos = lcAt(lcPaths[p.path], p.d);
      el = lcOv.childNodes[i];
      w = Math.abs(pos.dx) >= Math.abs(pos.dy) ? (p.bright ? 6 : 4) : 2;
      h = Math.abs(pos.dx) >= Math.abs(pos.dy) ? 2 : (p.bright ? 6 : 4);
      var nx = (pos.x - w / 2).toFixed(1), ny = (pos.y - h / 2).toFixed(1);
      var tf = "translate(" + nx + "px," + ny + "px)";
      if (el.style.width !== w + "px") el.style.width = w + "px";
      if (el.style.height !== h + "px") el.style.height = h + "px";
      if (el.style.transform !== tf) el.style.transform = tf;
      var bg = p.bright ? HI : (i % 2 ? COPPER : JADE);
      var op = p.bright ? "0.95" : "0.62";
      if (el.style.background !== bg) el.style.background = bg;
      if (el.style.opacity !== op) el.style.opacity = op;
    }
    if (window.__kpLive) window.__kpLive.packets = lcPk.length;
  }
  function lcFlip() {
    lcSw = lcSw ? 0 : 1;
    try { localStorage.setItem(LC_KEY, lcSw ? "1" : "0"); } catch (e) {}
    lcPk = [];
    lcBuild();
    lcFlash = 1;
    lcWait = performance.now() + 400;
    kick();
  }
  function lcPoll() {
    if (document.hidden) return;
    fetch("/api/github-push", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : 0; }).then(function (j) {
      var t = j && +j.t || 0;
      if (!t) return;
      if (!lcSeen) {
        lcSeen = t;
        try { localStorage.setItem(LC_GH, String(t)); } catch (e) {}
        return;
      }
      if (t > lcSeen) {
        lcSeen = t;
        try { localStorage.setItem(LC_GH, String(t)); } catch (e) {}
        lcFlash = 1;
        kick();
      }
    }).catch(function () {});
  }
  function lcBoot() {
    lcOv = document.getElementById("lc-ov");
    lcBtn = document.getElementById("sw1");
    if (lcOv && lcOv.parentNode !== document.body) document.body.appendChild(lcOv);
    if (lcBtn && lcBtn.parentNode !== document.body) document.body.appendChild(lcBtn);
    if (lcBtn) {
      lcBtn.addEventListener("click", lcFlip);
      lcSyncSw();
    }
    lcBuild();
    lcPoll();
    setInterval(lcPoll, 15 * 60_000);
    document.addEventListener("DOMContentLoaded", function () { lcBuild(); kick(); });
    addEventListener("load", function () { lcBuild(); kick(); });
    if (window.ResizeObserver) {
      var hs = document.getElementById("home-screen");
      if (hs) new ResizeObserver(function () { lcBuild(); kick(); }).observe(hs);
    }
  }

  function loop(now) {
    raf = 0;
    if (document.hidden) return;
    var still = reduce.matches;
    var t = (now - t0) / 1000;
    if (!still && now - last < 15) { raf = requestAnimationFrame(loop); return; }
    last = now;
    if (sbOn) drawSb2(t, still);
    if (hsOn) drawHs(t, still);
    if (lcOn && (still || now - lcPaint >= 40)) { lcPaint = now; lcDraw(now, still); }
    if (!still && (sbOn || hsOn || lcOn)) raf = requestAnimationFrame(loop);
  }
  function kick() {
    if (raf) return;
    if (reduce.matches) {
      if (sbOn) drawSb2(0, 1);
      if (hsOn) drawHs(0, 1);
      if (lcOn) lcDraw(0, 1);
      return;
    }
    if (!document.hidden && (sbOn || hsOn || lcOn)) raf = requestAnimationFrame(loop);
  }
  function watch(el, set) {
    if (!el) return;
    new IntersectionObserver(function (L) {
      set(L[0] && L[0].isIntersecting ? 1 : 0);
      if (!(sbOn || hsOn || lcOn) && raf) { cancelAnimationFrame(raf); raf = 0; }
      else kick();
    }, { threshold: 0.08 }).observe(el);
  }

  if (sbCan) {
    sbCan.addEventListener("pointermove", onSbMove);
    sbCan.addEventListener("pointerleave", onSbLeave);
    sbCan.addEventListener("click", onSbClick);
  }
  document.addEventListener("kp:sb2", function (e) { placeSb2(e.detail); kick(); });
  document.addEventListener("kp:hs", function (e) {
    hsBus = e.detail && e.detail.i != null ? e.detail.i : 0;
    kick();
  });
  addEventListener("resize", function () { placeSb2(window.__kpSb2); clearTimeout(lcResizeT); lcResizeT = setTimeout(function () { lcBuild(); kick(); }, 120); });
  document.addEventListener("visibilitychange", kick);
  reduce.addEventListener("change", kick);
  if (hsCan && window.ResizeObserver) new ResizeObserver(function () { kick(); }).observe(hsCan);

  placeSb2(window.__kpSb2);
  if (window.__kpHs != null) hsBus = window.__kpHs;
  watch(sbCan, function (v) { sbOn = v && sbCan.style.display !== "none" ? 1 : 0; });
  watch(hsCan, function (v) { hsOn = v; });
  lcBoot();
  kick();
})();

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
  var PHASES = [[2, 3], [3, 4], [5, 4]];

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
    var left = rec.x + 18, top = rec.y + 18, width = rec.w - 68, height = rec.h - 36;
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
    var j9w = Math.max(38, Math.min(48, w * 0.075));
    var ladW = Math.max(40, Math.min(56, w * 0.085));
    var leftW = Math.max(108, p.smd.x - g);
    var rightX = p.smd.x + p.smd.w + g;
    var rightW = w - rightX - j9w - g;
    var names = ["eye", "thermal", "crc", "lock", "phase"], i, x, tw;

    addTile(tiles, "compass", 2, 2, leftW - 2, topH - 2);
    tw = (rightW - g * (names.length - 1)) / names.length;
    for (i = 0; i < names.length; i++) {
      x = rightX + i * (tw + g);
      addTile(tiles, names[i], x, 2, tw, topH - 2);
    }

    var inner = w - j9w - ladW - g * 3 - 2;
    var heroW = Math.max(148, inner * 0.38);
    var scopeW = Math.max(128, inner * 0.34);
    var bitW = inner - heroW - scopeW;
    addTile(tiles, "hd1", 2, midY, heroW, midH);
    addTile(tiles, "scope", 2 + heroW + g, midY, scopeW, midH);
    addTile(tiles, "bits", 2 + heroW + scopeW + g * 2, midY, bitW, midH);
    addTile(tiles, "ladder", w - j9w - ladW - g, midY, ladW, midH);
    addTile(tiles, "j9", w - j9w, 2, j9w - 2, h - 4);

    var botY = h - botH;
    var railX = p.via.x + p.via.w + g;
    var railW = w - railX - j9w - g;
    addTile(tiles, "wave", railX, botY, railW * 0.36, botH - 2);
    addTile(tiles, "hex", railX + railW * 0.36 + g, botY, railW * 0.28, botH - 2);
    addTile(tiles, "io", railX + railW * 0.64 + g, botY, railW * 0.18, botH - 2);
    addTile(tiles, "rail", railX + railW * 0.82 + g, botY, railW * 0.18 - g, botH - 2);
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
    var i, a, px, py, pr = PHASES[phaseN], tt = still ? 0.4 : t * 0.7;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.22);
    ctx.strokeRect(cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.beginPath();
    for (i = 0; i <= 90; i++) {
      a = i / 90 * TAU;
      px = cx + Math.sin(a * pr[0] + tt) * rx * 0.84;
      py = cy + Math.sin(a * pr[1] + tt * 0.7) * ry * 0.84;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.strokeStyle = rgba(HI, 0.9);
    ctx.stroke();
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
    var k, j, i, u, f, v, cy = y + h / 2;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.16);
    ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ctx.stroke();
    for (k = 0; k < 2; k++) {
      ctx.beginPath();
      for (j = 0; j < (k ? 2 : 5); j++) {
        for (i = 0; i <= 28; i++) {
          u = i / 28; f = TAU * u + 0.2 * Math.sin(j * 3.1 + (still ? 0 : t));
          v = cy + h * 0.32 * Math.tanh(Math.cos(f) * 1.4) * (j % 2 ? 1 : -1);
          if (i) ctx.lineTo(x + w * u, v); else ctx.moveTo(x, v);
        }
      }
      ctx.strokeStyle = rgba(k ? HI : JADE, k ? 0.7 : 0.28);
      ctx.stroke();
    }
  }

  function compass(ctx, cx, cy, r, t, still) {
    var a = still ? 0.6 : t * 0.35, i;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.4);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
    for (i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(i * TAU / 12) * (r - 3), cy + Math.sin(i * TAU / 12) * (r - 3));
      ctx.lineTo(cx + Math.cos(i * TAU / 12) * r, cy + Math.sin(i * TAU / 12) * r);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(HI, 0.9);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3)); ctx.stroke();
  }

  function thermal(ctx, x, y, w, h, t, still) {
    var v = still ? 0.46 : 0.42 + 0.12 * Math.sin(t * 0.7);
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.35);
    ctx.strokeRect(x + w * 0.38, y, w * 0.24, h);
    ctx.fillStyle = rgba(JADE, 0.55);
    ctx.fillRect(x + w * 0.38 + 1, y + h * (1 - v), w * 0.24 - 2, h * v);
    ticksV(ctx, x + w * 0.68, y, h, 6);
  }

  function lockBadge(ctx, x, y, w, h, t, still) {
    var on = still || ((t * 2) | 0) % 5;
    ctx.fillStyle = rgba(on ? HI : JADE, on ? 0.85 : 0.25);
    ctx.fillRect(x + w * 0.28, y + h * 0.28, w * 0.44, h * 0.44);
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.5);
    ctx.strokeRect(x + w * 0.22, y + h * 0.22, w * 0.56, h * 0.56);
  }

  function crcMatrix(ctx, x, y, w, h, t, still) {
    var nx = 6, ny = 4, i, j, on;
    for (i = 0; i < nx; i++) for (j = 0; j < ny; j++) {
      on = still ? ((i + j) & 1) : ((i * 3 + j * 5 + ((t * 4) | 0)) & 3) === 0;
      ctx.fillStyle = rgba(on ? HI : JADE, on ? 0.8 : 0.16);
      ctx.fillRect(x + i * (w / nx), y + j * (h / ny), Math.max(2, w / nx - 2), Math.max(2, h / ny - 2));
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

  function railStrip(ctx, x, y, w, h, t, still) {
    var vals = [
      ["CLK", still ? "100" : String(96 + ((t * 3 + railTick) | 0) % 8)],
      ["BUS", still ? "4F" : hexLine(t, still, 1).slice(0, 2)],
      ["SYN", still || ((t * 2) | 0) % 5 ? "OK" : "LK"],
      ["TMP", still ? "38" : String(36 + ((t * 1.3) | 0) % 5)],
      ["LD", still ? "41" : String(28 + ((t * 11) | 0) % 40)]
    ];
    var i, yy = y + 10, step = Math.max(9, (h - 8) / vals.length);
    for (i = 0; i < vals.length; i++) {
      label(ctx, x, yy + i * step, vals[i][0] + " " + vals[i][1], i === 2 ? HI : SILK, 0.88, 7);
    }
  }

  function j9strip(ctx, x, y, w, h, t, still, rec) {
    var n = rec && rec.n ? Math.min(rec.n, Math.max(6, (h / 8) | 0)) : 10, i, on, burst = j9Burst && performance.now() - sbHit.at < 500;
    for (i = 0; i < n; i++) {
      on = still ? i % 3 === 0 : (((t * 6) | 0) + i) % 4 === 0 || burst;
      ctx.fillStyle = rgba(on ? HI : JADE, on ? 0.85 : 0.18);
      ctx.fillRect(x + 4, y + 4 + i * ((h - 8) / n), w - 8, Math.max(2, (h - 8) / n - 2));
    }
  }

  function drawTile(ctx, tile, t, still, rec) {
    var id = tile.id, x = tile.x, y = tile.y, w = tile.w, h = tile.h, hot = tileHot(id);
    var hover = sbHover === id && sbPtr.on ? sbPtr : null;
    var ix = x + 5, iy = y + 14, iw = w - 10, ih = h - 20;
    frame(ctx, x, y, w, h, hot);
    if (id === "hd1") {
      micro(ctx, x + 5, y + 11, "HD1", still ? "7200" : String(7180 + ((t * 9) | 0) % 40), "RPM");
      platter(ctx, x + w * 0.5, y + h * 0.56, Math.min(w, h) * 0.40, t, still, hover && {
        x: clamp(hover.x, x + 10, x + w - 10), y: clamp(hover.y, y + 16, y + h - 10)
      });
      label(ctx, x + 5, y + h - 5, "SEEK \u00b7 " + (hover ? String((hover.x - x) | 0) : (still ? "12" : String(8 + ((t * 7) | 0) % 19))) + " \u00b7 ms", SILK, 0.8, 8);
    } else if (id === "scope") {
      micro(ctx, x + 5, y + 11, "SCOPE", ["SIN", "CHIRP", "MOD"][scopeMode], "V");
      scope(ctx, ix, iy, iw, ih, t, still, hover ? clamp(hover.x, ix, ix + iw) : null);
    } else if (id === "bits") {
      micro(ctx, x + 5, y + 11, "BUS", hexLine(t, still, 1), "HEX");
      bitfield(ctx, ix, iy, iw, ih - 10, t, still, hover);
      label(ctx, x + 5, y + h - 5, "0x" + hexLine(t, still, 4), HI, 0.86, 8);
    } else if (id === "phase") {
      micro(ctx, x + 5, y + 11, "XY", PHASES[phaseN][0] + ":" + PHASES[phaseN][1], "");
      lissajous(ctx, x + w / 2, y + h * 0.58, Math.min(w, h) * 0.28, Math.min(w, h) * 0.24, t, still);
    } else if (id === "compass") {
      micro(ctx, x + 5, y + 11, "ATT", still ? "274" : String((260 + ((t * 8 + attNudge) | 0) % 30)), "DEG");
      compass(ctx, x + w * 0.5, y + h * 0.58, Math.min(w, h) * 0.28, t + attNudge * 0.2, still);
    } else if (id === "thermal") {
      micro(ctx, x + 5, y + 11, "TEMP", still ? "38" : String(36 + ((t * 1.3) | 0) % 5 + (tempSpike && performance.now() - sbHit.at < 500 ? 6 : 0)), "C");
      thermal(ctx, ix, iy, iw, ih, t, still);
    } else if (id === "lock") {
      micro(ctx, x + 5, y + 11, "SYNC", lockFlip && performance.now() - sbHit.at < 500 ? "RDY" : (still ? "OK" : "LOCK"), "");
      lockBadge(ctx, ix, iy, iw, ih, t, still);
    } else if (id === "wave") {
      micro(ctx, x + 5, y + 11, "LANE", "WF", "");
      waterfall(ctx, ix, iy, iw, ih, t + (laneBurst && performance.now() - sbHit.at < 500 ? 2 : 0), still);
    } else if (id === "hex") {
      micro(ctx, x + 5, y + 11, "PKT", "BUS", "");
      label(ctx, x + 5, y + h * 0.62, hexLine(t + pktJump, still, 3), HI, 0.88, 8);
    } else if (id === "io") {
      micro(ctx, x + 5, y + 11, "I/O", still ? "84" : String((62 + 20 * Math.abs(Math.sin(t * 0.7)) + (ioSpike && performance.now() - sbHit.at < 500 ? 30 : 0)) | 0), "MB/S");
      spectrum(ctx, ix, iy, iw, ih, t, still, ioSpike && performance.now() - sbHit.at < 500 ? 1 : 0);
    } else if (id === "ladder") {
      micro(ctx, x + 4, y + 11, "REG", "ADR", "");
      ladder(ctx, ix, iy, iw, ih, t, still);
    } else if (id === "j9") {
      label(ctx, x + 4, y + 11, "J9", SILK, 0.9, 8);
      j9strip(ctx, x, iy, w, h - 16, t, still, rec);
    } else if (id === "rail") {
      railStrip(ctx, x + 4, y + 4, w - 8, h - 8, t, still);
    } else if (id === "crc") {
      micro(ctx, x + 5, y + 11, "CRC", still ? "OK" : String((crcTick + ((t * 5) | 0)) % 97), "");
      crcMatrix(ctx, ix, iy, iw, ih, t + crcTick, still);
    } else if (id === "eye") {
      micro(ctx, x + 5, y + 11, "EYE", "NRZ", "");
      eyeDiag(ctx, ix, iy, iw, ih, t + eyeShift, still);
    }
    if (hover) label(ctx, x + w - 52, y + 11, ((hover.x - x) | 0) + "," + ((hover.y - y) | 0), COPPER, 0.9, 8);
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
    sbTiles = layoutSb2(w, h, rec);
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
    sbCan.style.cursor = tile ? "pointer" : "default";
    kick();
  }
  function onSbLeave() {
    sbHover = "";
    sbPtr.on = 0;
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
    else if (tile.id === "j9") j9Burst = 1;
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

  function loop(now) {
    raf = 0;
    if (document.hidden) return;
    var still = reduce.matches;
    var t = (now - t0) / 1000;
    if (!still && now - last < 15) { raf = requestAnimationFrame(loop); return; }
    last = now;
    if (sbOn) drawSb2(t, still);
    if (hsOn) drawHs(t, still);
    if (!still && (sbOn || hsOn)) raf = requestAnimationFrame(loop);
  }
  function kick() {
    if (raf) return;
    if (reduce.matches) {
      if (sbOn) drawSb2(0, 1);
      if (hsOn) drawHs(0, 1);
      return;
    }
    if (!document.hidden && (sbOn || hsOn)) raf = requestAnimationFrame(loop);
  }
  function watch(el, set) {
    if (!el) return;
    new IntersectionObserver(function (L) {
      set(L[0] && L[0].isIntersecting ? 1 : 0);
      if (!(sbOn || hsOn) && raf) { cancelAnimationFrame(raf); raf = 0; }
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
  addEventListener("resize", function () { placeSb2(window.__kpSb2); kick(); });
  document.addEventListener("visibilitychange", kick);
  reduce.addEventListener("change", kick);
  if (hsCan && window.ResizeObserver) new ResizeObserver(function () { kick(); }).observe(hsCan);

  placeSb2(window.__kpSb2);
  if (window.__kpHs != null) hsBus = window.__kpHs;
  watch(sbCan, function (v) { sbOn = v && sbCan.style.display !== "none" ? 1 : 0; });
  watch(hsCan, function (v) { hsOn = v; });
  kick();
})();

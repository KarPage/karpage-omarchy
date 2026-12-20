/* Home Greeble telemetry. Flat Osaka Jade Canvas 2D for SB2 STORAGE and U2 BUS SIGNAL.
   Visual craft inspired by SNTX Labs Greeble Systems (MIT, Copyright 2026 Taylor Allen). */
(function () {
  "use strict";
  var home = document.body && document.body.classList.contains("home");
  if (!home) return;
  if (matchMedia("(forced-colors: active), (prefers-contrast: more)").matches) return;

  var JADE = "#35e09e", HI = "#4ade80", DIM = "#22c55e", SILK = "#9fb8ab", COPPER = "#d4a05a", INK = "#e9f3ee";
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var sbCan = document.getElementById("sb2-greeble");
  var hsCan = document.getElementById("hs-greeble");
  var sbCtx = sbCan && sbCan.getContext("2d", { alpha: true });
  var hsCtx = hsCan && hsCan.getContext("2d", { alpha: true });
  var sbOn = 0, hsOn = 0, raf = 0, last = 0, t0 = performance.now();
  var hsMode = window.__kpHs == null ? 0 : window.__kpHs, hsPrev = hsMode, hsFade = 1;
  var sbPeak = [], hsPeak = [], hexSeed = 0x4f2a, dpr = 1;
  var TAU = Math.PI * 2;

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
    label(ctx, x, y, name + " \u00b7 " + value + " \u00b7 " + unit, SILK, 0.9, 8);
  }
  function frame(ctx, x, y, w, h) {
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.38);
    ctx.strokeRect(snap(x) + 0.5 / dpr, snap(y) + 0.5 / dpr, snap(w) - 1 / dpr, snap(h) - 1 / dpr);
    ctx.fillStyle = rgba(JADE, 0.55);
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

  function placeSb2(rec) {
    if (!sbCan) return;
    if (!rec || rec.w < 140 || rec.h < 120) {
      sbCan.style.display = "none";
      sbOn = 0;
      return;
    }
    var left = rec.x + 18, top = rec.y + 68, width = rec.w - 70, height = rec.h - 156;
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

  function platter(ctx, cx, cy, r, t, still) {
    var i, a, sweep = still ? 0.7 : t * 1.55;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.28);
    for (i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * i / 4, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
    for (i = 0; i < 36; i++) {
      a = i * TAU / 36;
      ctx.strokeStyle = rgba(JADE, i % 3 ? 0.28 : 0.55);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - (i % 3 ? 3 : 6)), cy + Math.sin(a) * (r - (i % 3 ? 3 : 6)));
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    if (!still) {
      for (i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r - 1, sweep - (i + 1) * 0.18, sweep - i * 0.18);
        ctx.closePath();
        ctx.fillStyle = rgba(JADE, 0.16 - i * 0.028);
        ctx.fill();
      }
    }
    ctx.strokeStyle = rgba(HI, 0.95);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * (r - 1), cy + Math.sin(sweep) * (r - 1));
    ctx.stroke();
    var arm = still ? -0.4 : -0.55 + 0.42 * Math.sin(t * 0.9);
    ctx.strokeStyle = rgba(COPPER, 0.85);
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.72, cy + r * 0.62);
    ctx.lineTo(cx + Math.cos(arm) * r * 0.55, cy + Math.sin(arm) * r * 0.55);
    ctx.stroke();
    ctx.fillStyle = rgba(COPPER, 0.9);
    ctx.fillRect(cx + r * 0.72 - 2, cy + r * 0.62 - 2, 4, 4);
    for (i = 0; i < 5; i++) {
      a = 0.4 + i * 1.17;
      var dist = r * (0.38 + 0.18 * Math.sin(i * 2.1 + 0.4));
      var age = ((sweep - a) % TAU + TAU) % TAU;
      ctx.fillStyle = rgba(HI, still ? 0.55 : clamp(1 - age * 0.18, 0.12, 1));
      ctx.fillRect(cx + Math.cos(a) * dist - 1, cy + Math.sin(a) * dist - 1, 2, 2);
    }
    ctx.fillStyle = rgba(HI, 0.95);
    ctx.fillRect(cx - 1, cy - 1, 3, 3);
  }

  function scope(ctx, x, y, w, h, t, still) {
    var i, u, s, cy = y + h / 2;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.14);
    ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + h * 0.25); ctx.lineTo(x + w, y + h * 0.25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + h * 0.75); ctx.lineTo(x + w, y + h * 0.75); ctx.stroke();
    ticksH(ctx, x, y + h - 4, w, 16);
    ticksV(ctx, x, y, h, 8);
    for (var tr = 1; tr >= 0; tr--) {
      ctx.beginPath();
      for (i = 0; i <= w; i += 2) {
        u = i / w;
        s = 0.32 * Math.sin(TAU * u * 2.2 - (still ? 0 : t) * (2.1 + tr * 0.4) + tr) +
            0.12 * Math.sin(TAU * u * 5.1 + (still ? 0 : t) * 1.3 + tr * 2);
        if (i) ctx.lineTo(x + i, cy + s * h); else ctx.moveTo(x + i, cy + s * h);
      }
      ctx.strokeStyle = rgba(tr ? DIM : HI, tr ? 0.4 : 0.92);
      ctx.stroke();
    }
    if (!still) {
      var g = (t * 0.22) % 1, gx = x + w * g;
      ctx.fillStyle = rgba(COPPER, 0.7);
      ctx.fillRect(gx, y, 1, h);
    }
  }

  function lissajous(ctx, cx, cy, rx, ry, t, still) {
    var i, a, px, py;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.22);
    ctx.strokeRect(cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.beginPath(); ctx.moveTo(cx - rx, cy); ctx.lineTo(cx + rx, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - ry); ctx.lineTo(cx, cy + ry); ctx.stroke();
    ticksH(ctx, cx - rx, cy + ry - 3, rx * 2, 8);
    ticksV(ctx, cx - rx, cy - ry, ry * 2, 8);
    ctx.beginPath();
    for (i = 0; i <= 120; i++) {
      a = i / 120 * TAU;
      px = cx + Math.sin(a * 3 + (still ? 0.4 : t * 0.85)) * rx * 0.86;
      py = cy + Math.sin(a * 2 + (still ? 0.2 : t * 0.55)) * ry * 0.86;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.strokeStyle = rgba(HI, 0.92);
    ctx.stroke();
    a = still ? 0.8 : t * 0.85;
    ctx.fillStyle = rgba(COPPER, 0.95);
    ctx.fillRect(cx + Math.sin(a * 3) * rx * 0.86 - 1, cy + Math.sin(a * 2 * 0.55 / 0.85) * ry * 0.86 - 1, 3, 3);
  }

  function spectrum(ctx, x, y, w, h, t, still, peaks) {
    var n = Math.max(8, Math.min(28, (w / 7) | 0)), step = w / n, i, v, top, segs, s, gap = 1;
    ticksH(ctx, x, y + h - 3, w, n);
    for (i = 0; i < n; i++) {
      v = still ? 0.35 + 0.4 * Math.abs(Math.sin(i * 0.47)) :
        0.28 + 0.42 * Math.abs(Math.sin(i * 0.38 + t * 1.5)) + 0.18 * Math.abs(Math.sin(i * 1.7 - t * 2.4));
      v = clamp(v, 0.08, 0.98);
      if (!peaks[i] || v >= peaks[i]) peaks[i] = v;
      else peaks[i] = Math.max(v, peaks[i] - 0.012);
      segs = Math.max(1, (h / 5) | 0);
      for (s = 0; s < segs; s++) {
        if ((s + 1) / segs > v) break;
        ctx.fillStyle = rgba(s > segs * 0.78 ? COPPER : JADE, 0.28 + 0.55 * (s / segs));
        ctx.fillRect(snap(x + i * step), snap(y + h - (s + 1) * (h / segs)), Math.max(2, step - gap - 1), Math.max(2, h / segs - 1));
      }
      ctx.fillStyle = rgba(HI, 0.9);
      ctx.fillRect(snap(x + i * step), snap(y + h * (1 - peaks[i]) - 1), Math.max(2, step - gap - 1), 1);
    }
  }

  function bitfield(ctx, x, y, w, h, t, still) {
    var nx = Math.max(8, Math.min(24, (w / 8) | 0)), ny = Math.max(4, Math.min(10, (h / 8) | 0));
    var dx = w / nx, dy = h / ny, i, j, on, scan = still ? 3 : ((t * 8) | 0) % nx;
    ctx.fillStyle = rgba(COPPER, 0.18);
    ctx.fillRect(x + scan * dx, y, dx - 1, h);
    for (i = 0; i < nx; i++) {
      for (j = 0; j < ny; j++) {
        on = still ? ((i * 7 + j * 3) & 3) === 0 :
          Math.sin(i * 0.49 - t * 1.7) + Math.cos(j * 0.65 + t) + Math.sin(0.37 * (i + j) + t) > 0.55;
        ctx.fillStyle = rgba(on ? HI : JADE, on ? 0.82 : 0.12);
        ctx.fillRect(snap(x + i * dx), snap(y + j * dy), Math.max(2, dx * 0.62), Math.max(2, dy * 0.62));
      }
    }
  }

  function hexLine(t, still) {
    var n = still ? hexSeed : (hexSeed + ((t * 12) | 0) * 17) & 0xffff, out = [], i, v;
    for (i = 0; i < 6; i++) {
      v = (n + i * 0x1f3) & 0xffff;
      out.push(("0000" + v.toString(16).toUpperCase()).slice(-4));
    }
    return "0x" + out.join(" ");
  }

  function pulses(ctx, w, h, rec, t, still) {
    var i, y, p, n = rec && rec.n ? rec.n : 8;
    hair(ctx);
    for (i = 0; i < 5; i++) {
      y = 18 + i * ((h - 36) / 4);
      ctx.strokeStyle = rgba(i % 2 ? COPPER : JADE, 0.28);
      ctx.beginPath(); ctx.moveTo(w - 46, y); ctx.lineTo(w - 2, y); ctx.stroke();
      p = still ? 0.55 : ((t * (0.35 + i * 0.07) + i * 0.18) % 1);
      ctx.fillStyle = rgba(i % 2 ? COPPER : HI, 0.95);
      ctx.fillRect(w - 46 + p * 42, y - 1, 4, 2);
    }
    ctx.fillStyle = rgba(JADE, 0.35);
    for (i = 0; i < Math.min(n, 10); i++) ctx.fillRect(w - 3, 14 + i * 8, 2, 2);
  }

  function drawSb2(t, still) {
    if (!sbCtx || !sbCan || sbCan.style.display === "none") return;
    var rec = window.__kpSb2, w = sbCan.clientWidth, h = sbCan.clientHeight;
    if (!w || !h) return;
    var ctx = fit(sbCan, w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(2, 10, 6, 0.55)";
    ctx.fillRect(0, 0, w, h);

    var gap = 6, strip = 18, topH = Math.max(78, (h - strip - gap * 3) * 0.52), botH = h - strip - topH - gap * 3;
    var leftW = Math.max(110, w * 0.34), midW = Math.max(90, w * 0.34), rightW = w - leftW - midW - gap * 2 - 48;
    if (rightW < 70) { rightW = 70; midW = Math.max(70, w - leftW - rightW - gap * 2 - 48); }
    var x0 = 2, y0 = 2, x1 = x0 + leftW + gap, x2 = x1 + midW + gap;

    frame(ctx, x0, y0, leftW, topH);
    micro(ctx, x0 + 6, y0 + 11, "HD1", still ? "7200" : String(7180 + ((t * 9) | 0) % 40), "RPM");
    platter(ctx, x0 + leftW * 0.50, y0 + topH * 0.58, Math.min(leftW * 0.42, topH * 0.38), t, still);
    label(ctx, x0 + 6, y0 + topH - 6, "SEEK \u00b7 " + (still ? "12" : String(8 + ((t * 7) | 0) % 19)) + " \u00b7 ms", SILK, 0.8, 8);

    frame(ctx, x1, y0, midW, topH);
    micro(ctx, x1 + 6, y0 + 11, "SCOPE", still ? "1.2" : (1.05 + 0.3 * Math.sin(t)).toFixed(2), "V");
    scope(ctx, x1 + 6, y0 + 16, midW - 12, topH - 24, t, still);

    frame(ctx, x2, y0, rightW, topH);
    micro(ctx, x2 + 6, y0 + 11, "PHASE", still ? "42" : String(((t * 38) | 0) % 360), "DEG");
    lissajous(ctx, x2 + rightW / 2, y0 + topH * 0.58, Math.min(rightW, topH) * 0.32, Math.min(rightW, topH) * 0.28, t, still);

    var yb = y0 + topH + gap, specW = Math.max(120, (w - 48) * 0.52), bitW = w - 48 - specW - gap;
    frame(ctx, x0, yb, specW, botH);
    micro(ctx, x0 + 6, yb + 11, "I/O", still ? "84.2" : (62 + 28 * Math.abs(Math.sin(t * 0.7))).toFixed(1), "MB/S");
    label(ctx, x0 + specW - 78, yb + 11, (still ? "1240" : String(980 + ((t * 40) | 0) % 520)) + " \u00b7 IOPS", SILK, 0.8, 8);
    spectrum(ctx, x0 + 6, yb + 16, specW - 12, botH - 22, t, still, sbPeak);

    frame(ctx, x0 + specW + gap, yb, bitW, botH);
    micro(ctx, x0 + specW + gap + 6, yb + 11, "BUS", still ? "4F2A" : hexLine(t, still).slice(2, 6), "HEX");
    bitfield(ctx, x0 + specW + gap + 6, yb + 16, bitW - 12, botH - 32, t, still);
    label(ctx, x0 + specW + gap + 6, yb + botH - 6, hexLine(t, still), HI, 0.88, 8);

    var ys = h - strip + 2;
    micro(ctx, 4, ys + 10, "CLK", still ? "100" : String(96 + ((t * 3) | 0) % 8), "MHz");
    micro(ctx, w * 0.2, ys + 10, "BUS", still ? "PCIe" : "GEN3", "x4");
    micro(ctx, w * 0.38, ys + 10, "SYNC", still ? "OK" : ((t * 2) | 0) % 7 ? "LOCK" : "SEEK", "BIT");
    micro(ctx, w * 0.56, ys + 10, "TEMP", still ? "38" : String(36 + ((t * 1.4) | 0) % 5), "C");
    micro(ctx, w * 0.74, ys + 10, "LOAD", still ? "41" : String(28 + ((t * 11) | 0) % 40), "%");
    pulses(ctx, w, h, rec, t, still);
    sbCan.dataset.tick = String((t * 10) | 0);
  }

  function hsPcb(ctx, w, h, t, still) {
    var cols = 6, rows = 3, i, j, x, y, px, py, pkt;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.28);
    for (j = 0; j < rows; j++) {
      y = 16 + j * ((h - 28) / (rows - 1));
      ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(w - 8, y); ctx.stroke();
    }
    for (i = 0; i < cols; i++) {
      x = 14 + i * ((w - 28) / (cols - 1));
      ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, h - 18); ctx.stroke();
      for (j = 0; j < rows; j++) {
        y = 16 + j * ((h - 28) / (rows - 1));
        ctx.fillStyle = rgba(JADE, 0.7);
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
    for (i = 0; i < 5; i++) {
      pkt = still ? 0.4 : ((t * (0.28 + i * 0.05) + i * 0.17) % 1);
      py = 16 + (i % rows) * ((h - 28) / (rows - 1));
      px = 8 + pkt * (w - 16);
      ctx.fillStyle = rgba(i % 2 ? COPPER : HI, 0.95);
      ctx.fillRect(px, py - 1, 5, 2);
    }
    spectrum(ctx, 8, h - 16, w - 16, 12, t, still, hsPeak);
  }

  function hsRadar(ctx, w, h, t, still) {
    var cx = w * 0.38, cy = h * 0.52, r = Math.min(w, h) * 0.38, i, a, sweep = still ? 0.9 : t * 1.35;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.3);
    for (i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx, cy, r * i / 3, 0, TAU); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
    for (i = 0; i < 24; i++) {
      a = i * TAU / 24;
      ctx.strokeStyle = rgba(JADE, i % 3 ? 0.25 : 0.55);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - (i % 3 ? 3 : 5)), cy + Math.sin(a) * (r - (i % 3 ? 3 : 5)));
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    if (!still) {
      for (i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r - 1, sweep - (i + 1) * 0.16, sweep - i * 0.16);
        ctx.closePath();
        ctx.fillStyle = rgba(JADE, 0.15 - i * 0.025);
        ctx.fill();
      }
    }
    ctx.strokeStyle = rgba(HI, 0.95);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sweep) * r, cy + Math.sin(sweep) * r); ctx.stroke();
    var craft = [[0.7, 0.42, 0], [2.2, 0.62, 1], [3.6, 0.33, 0], [5.1, 0.55, 1], [1.4, 0.74, 0], [4.4, 0.48, 1]];
    for (i = 0; i < craft.length; i++) {
      a = craft[i][0];
      var dist = r * craft[i][1], age = ((sweep - a) % TAU + TAU) % TAU;
      var bx = cx + Math.cos(a) * dist, by = cy + Math.sin(a) * dist;
      ctx.fillStyle = rgba(craft[i][2] ? COPPER : HI, still ? 0.7 : clamp(1 - age * 0.16, 0.15, 1));
      if (craft[i][2]) {
        ctx.fillRect(bx - 2, by - 1, 5, 2);
        ctx.fillRect(bx, by - 3, 1, 6);
      } else ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
    }
    label(ctx, w * 0.68, 16, "HDG \u00b7 " + (still ? "274" : String((240 + ((t * 12) | 0) % 80))) + " \u00b7 DEG", SILK, 0.88, 8);
    label(ctx, w * 0.68, 28, "ALT \u00b7 " + (still ? "1850" : String(1400 + ((t * 30) | 0) % 700)) + " \u00b7 FT", SILK, 0.88, 8);
    ticksV(ctx, w - 10, 12, h - 24, 8);
  }

  function hsDeck(ctx, w, h, t, still) {
    var i, n = 18, cw = (w - 16) / n, o, c, hi, lo, up, x, yb = h * 0.62;
    hair(ctx);
    ctx.strokeStyle = rgba(JADE, 0.16);
    ctx.beginPath(); ctx.moveTo(8, yb); ctx.lineTo(w - 8, yb); ctx.stroke();
    ctx.beginPath();
    for (i = 0; i < n; i++) {
      o = 0.48 + 0.16 * Math.sin(i * 0.55 + (still ? 0 : t) * 0.8);
      c = o + 0.22 * Math.sin(i * 1.15 - (still ? 0.4 : t));
      hi = Math.max(o, c) + 0.1;
      lo = Math.min(o, c) - 0.1;
      up = c >= o;
      x = 8 + i * cw + cw * 0.45;
      ctx.strokeStyle = rgba(up ? HI : COPPER, 0.9);
      ctx.beginPath(); ctx.moveTo(x, yb - hi * (h * 0.42)); ctx.lineTo(x, yb - lo * (h * 0.42)); ctx.stroke();
      ctx.fillStyle = rgba(up ? JADE : COPPER, 0.82);
      ctx.fillRect(x - Math.max(2, cw * 0.28), yb - Math.max(o, c) * (h * 0.42), Math.max(3, cw * 0.56), Math.max(5, Math.abs(c - o) * (h * 0.42)));
      if (i) ctx.lineTo(x, yb - c * (h * 0.42)); else ctx.moveTo(x, yb - c * (h * 0.42));
    }
    ctx.strokeStyle = rgba(HI, 0.7);
    ctx.stroke();
    spectrum(ctx, 8, h - 22, w - 16, 16, t * 1.1, still, hsPeak);
    var pulse = still ? 0.4 : (t * 0.4) % 1;
    ctx.fillStyle = rgba(COPPER, 0.9);
    ctx.fillRect(8 + pulse * (w - 20), 8, 6, 2);
    label(ctx, 8, 12, "ES \u00b7 " + (still ? "5124" : (5080 + 40 * Math.sin(t * 0.6)).toFixed(0)) + " \u00b7 FUT", SILK, 0.88, 8);
  }

  function hsRadio(ctx, w, h, t, still) {
    spectrum(ctx, 8, 14, w - 16, Math.max(28, h * 0.36), t * 1.3, still, hsPeak);
    scope(ctx, 8, h * 0.50, w - 16, Math.max(22, h * 0.24), t, still);
    var n = 20, i, needle = still ? 0.42 : 0.12 + 0.76 * (0.5 + 0.5 * Math.sin(t * 0.35));
    ticksH(ctx, 8, h - 18, w - 16, n);
    for (i = 0; i <= n; i += 5) label(ctx, 6 + (w - 16) * i / n, h - 6, String(88 + (i >> 1)), SILK, 0.9, 8);
    ctx.fillStyle = rgba(HI, 0.95);
    ctx.fillRect(8 + needle * (w - 16), h - 22, 1, 8);
    label(ctx, w - 86, 12, (still ? "98.7" : (88 + needle * 20).toFixed(1)) + " \u00b7 MHZ", HI, 0.9, 8);
  }

  function drawHs(t, still) {
    if (!hsCtx || !hsCan) return;
    var box = hsCan.getBoundingClientRect();
    var w = Math.max(1, box.width), h = Math.max(1, box.height);
    var ctx = fit(hsCan, w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(0, 8, 5, 0.55)";
    ctx.fillRect(0, 0, w, h);
    frame(ctx, 0.5, 0.5, w - 1, h - 1);
    var mode = hsMode, fade = still ? 1 : hsFade;
    ctx.save();
    ctx.globalAlpha = fade;
    if (mode === 1) hsRadar(ctx, w, h, t, still);
    else if (mode === 2) hsDeck(ctx, w, h, t, still);
    else if (mode === 3) hsRadio(ctx, w, h, t, still);
    else hsPcb(ctx, w, h, t, still);
    ctx.restore();
    if (!still && fade < 1 && hsPrev !== hsMode) {
      ctx.save();
      ctx.globalAlpha = 1 - fade;
      if (hsPrev === 1) hsRadar(ctx, w, h, t, still);
      else if (hsPrev === 2) hsDeck(ctx, w, h, t, still);
      else if (hsPrev === 3) hsRadio(ctx, w, h, t, still);
      else hsPcb(ctx, w, h, t, still);
      ctx.restore();
    }
    hsCan.dataset.mode = "j" + (mode + 1);
    hsCan.dataset.tick = String((t * 10) | 0);
  }

  function loop(now) {
    raf = 0;
    if (document.hidden) return;
    var still = reduce.matches;
    var t = (now - t0) / 1000;
    if (!still && now - last < 15) { raf = requestAnimationFrame(loop); return; }
    last = now;
    if (!still && hsFade < 1) hsFade = Math.min(1, hsFade + 0.12);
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

  document.addEventListener("kp:sb2", function (e) { placeSb2(e.detail); kick(); });
  document.addEventListener("kp:hs", function (e) {
    var n = e.detail && e.detail.i != null ? e.detail.i : 0;
    if (n !== hsMode) { hsPrev = hsMode; hsMode = n; hsFade = reduce.matches ? 1 : 0; }
    kick();
  });
  addEventListener("resize", function () { placeSb2(window.__kpSb2); kick(); });
  document.addEventListener("visibilitychange", kick);
  reduce.addEventListener("change", kick);
  if (hsCan && window.ResizeObserver) new ResizeObserver(function () { kick(); }).observe(hsCan);

  placeSb2(window.__kpSb2);
  if (window.__kpHs != null) hsMode = window.__kpHs;
  watch(sbCan, function (v) { sbOn = v && sbCan.style.display !== "none" ? 1 : 0; });
  watch(hsCan, function (v) { hsOn = v; });
  kick();
})();

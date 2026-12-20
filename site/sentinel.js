/* Live hardware signal board: orthogonal traces, traveling pulses, hub clock.
   SVG routes + Canvas 2D only. Pauses when the tab is hidden. Honors reduced motion. */
(function () {
  "use strict";
  var board = document.getElementById("sigboard");
  var stage = document.getElementById("sb-stage");
  var wires = document.getElementById("sb-wires");
  var pulseCan = document.getElementById("sb-pulse");
  var hub = document.getElementById("sb-hub");
  if (!board || !stage || !wires || !pulseCan || !hub) return;

  var NS = "http://www.w3.org/2000/svg";
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var phone = matchMedia("(max-width: 760px)");
  var nodes = [].slice.call(board.querySelectorAll(".sb-node"));
  var clockEl = document.getElementById("sb-clock");
  var statusEl = document.getElementById("sb-status");
  var routeEl = document.getElementById("sb-route");
  var audioBtn = document.getElementById("sb-audio");
  var hubScope = document.getElementById("sb-hub-scope");
  var busWave = document.getElementById("sb-bus-wave");
  var pulseCtx = pulseCan.getContext("2d");
  var hubCtx = hubScope && hubScope.getContext("2d");
  var busCtx = busWave && busWave.getContext("2d");
  var routes = [];
  var pulses = [];
  var active = -1;
  var hover = -1;
  var focus = -1;
  var raf = 0;
  var last = 0;
  var hidden = document.hidden;
  var audioOn = false;
  var actx = null;
  var JADE = "#3fe0a4";
  var AMBER = "#f0b45a";
  var DIM = "rgba(63, 224, 164, 0.38)";

  function svg(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function box(el, origin) {
    var r = el.getBoundingClientRect();
    return {
      x: r.left - origin.left, y: r.top - origin.top,
      w: r.width, h: r.height,
      l: r.left - origin.left, t: r.top - origin.top,
      r: r.right - origin.left, b: r.bottom - origin.top,
      cx: r.left - origin.left + r.width / 2,
      cy: r.top - origin.top + r.height / 2
    };
  }
  function dOf(pts) {
    var d = "M" + pts[0][0] + " " + pts[0][1];
    for (var i = 1; i < pts.length; i++) {
      d += pts[i][0] === pts[i - 1][0] ? "V" + pts[i][1] : "H" + pts[i][0];
    }
    return d;
  }
  function lenOf(pts) {
    var n = 0;
    for (var i = 1; i < pts.length; i++) n += Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]);
    return n;
  }
  function at(pts, dist) {
    var left = dist;
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
      var seg = Math.abs(dx) + Math.abs(dy);
      if (left <= seg || i === pts.length - 1) {
        var t = seg ? Math.max(0, Math.min(1, left / seg)) : 0;
        return [pts[i - 1][0] + dx * t, pts[i - 1][1] + dy * t];
      }
      left -= seg;
    }
    return pts[pts.length - 1];
  }
  function two(v) { return (v < 10 ? "0" : "") + v; }
  function tickClock() {
    if (!clockEl) return;
    var d = new Date();
    clockEl.textContent = two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds());
    clockEl.setAttribute("datetime", d.toISOString());
  }
  function fitCanvas(c) {
    if (!c) return;
    var r = c.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(r.width * dpr));
    var h = Math.max(1, Math.round(r.height * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    var ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: r.width, h: r.height };
  }
  function heart(t, w, h, color, gain) {
    var ctx = this;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(63, 224, 164, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    var mid = h / 2, i, x, y, p, beat;
    for (i = 0; i <= w; i++) {
      x = i;
      p = ((t * 0.55) + i / w) % 1;
      beat = 0;
      if (p > 0.42 && p < 0.5) beat = Math.sin((p - 0.42) / 0.08 * Math.PI) * 0.22;
      else if (p >= 0.5 && p < 0.56) beat = -Math.sin((p - 0.5) / 0.06 * Math.PI) * 0.72;
      else if (p >= 0.56 && p < 0.64) beat = Math.sin((p - 0.56) / 0.08 * Math.PI) * 0.38;
      y = mid - beat * (h * 0.42) * gain - Math.sin(i * 0.19 + t * 3.1) * 1.1;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  function ping(kind) {
    if (!audioOn) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      var o = actx.createOscillator();
      var g = actx.createGain();
      o.type = kind === "relay" ? "square" : "triangle";
      o.frequency.value = kind === "relay" ? 180 : 740;
      g.gain.value = 0.0001;
      o.connect(g); g.connect(actx.destination);
      var now = actx.currentTime;
      g.gain.exponentialRampToValueAtTime(kind === "relay" ? 0.035 : 0.028, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (kind === "relay" ? 0.07 : 0.12));
      o.start(now); o.stop(now + 0.14);
    } catch (e) {}
  }
  function setReadout(i) {
    var n = nodes[i];
    if (!n) {
      if (statusEl) statusEl.textContent = "BUS IDLE · 4 NODES · SYNC";
      if (routeEl) routeEl.textContent = "BUS 00 · HUB · IDLE";
      return;
    }
    var label = (n.querySelector(".sb-label") || {}).textContent || "NODE";
    var path = n.getAttribute("data-path") || "";
    var bus = n.getAttribute("data-bus") || "00";
    if (statusEl) statusEl.textContent = "ROUTE LOCK · " + label;
    if (routeEl) routeEl.textContent = "BUS " + bus + " · HUB → " + label + " · " + path;
  }
  function paintActive() {
    var i = hover >= 0 ? hover : focus;
    if (i === active) return;
    if (active >= 0 && nodes[active]) nodes[active].classList.remove("on");
    active = i;
    routes.forEach(function (r, n) {
      var on = n === active;
      r.path.classList.toggle("on", on);
      r.pads.forEach(function (p) { p.classList.toggle("on", on); });
    });
    if (active >= 0 && nodes[active]) {
      nodes[active].classList.add("on");
      fire(active);
      ping("relay");
    }
    setReadout(active);
  }
  function fire(i) {
    if (reduce.matches || !routes[i]) return;
    pulses.push({ i: i, d: 0, spd: 420, hot: 1, amber: i % 2 === 1 });
  }
  function layout() {
    var origin = stage.getBoundingClientRect();
    var w = Math.max(1, Math.round(origin.width));
    var h = Math.max(1, Math.round(origin.height));
    wires.setAttribute("viewBox", "0 0 " + w + " " + h);
    wires.setAttribute("width", w);
    wires.setAttribute("height", h);
    pulseCan.width = Math.round(w * Math.min(2, window.devicePixelRatio || 1));
    pulseCan.height = Math.round(h * Math.min(2, window.devicePixelRatio || 1));
    pulseCtx.setTransform(pulseCan.width / w, 0, 0, pulseCan.height / h, 0, 0);
    while (wires.firstChild) wires.removeChild(wires.firstChild);
    routes = [];
    var hb = box(hub, origin);
    var mobile = phone.matches;
    var spineX = 16;
    nodes.forEach(function (node, i) {
      var nb = box(node, origin);
      var pts;
      if (mobile) {
        var joinY = Math.round(hb.b + 10);
        pts = [
          [Math.round(hb.cx), Math.round(hb.b)],
          [Math.round(hb.cx), joinY],
          [spineX, joinY],
          [spineX, Math.round(nb.cy)],
          [Math.round(nb.l), Math.round(nb.cy)]
        ];
      } else {
        var left = nb.cx < hb.cx;
        var hx = Math.round(left ? hb.l : hb.r);
        var hy = Math.round(hb.cy + (i % 2 ? 10 : -10));
        var nx = Math.round(left ? nb.r : nb.l);
        var ny = Math.round(nb.cy);
        var ch = Math.round((hx + nx) / 2);
        pts = [[hx, hy], [ch, hy], [ch, ny], [nx, ny]];
      }
      var path = svg("path", { d: dOf(pts), "class": "sb-trace", "data-i": String(i) });
      wires.appendChild(path);
      var pads = [];
      pts.forEach(function (p, k) {
        var pad = svg("rect", {
          x: p[0] - 3, y: p[1] - 3, width: 6, height: 6,
          "class": k === 0 || k === pts.length - 1 ? "sb-pad" : "sb-via"
        });
        wires.appendChild(pad);
        pads.push(pad);
      });
      routes.push({ pts: pts, len: lenOf(pts), path: path, pads: pads });
    });
    if (mobile) {
      var lastN = box(nodes[nodes.length - 1], origin);
      wires.insertBefore(svg("path", {
        d: "M" + spineX + " " + Math.round(hb.b + 10) + "V" + Math.round(lastN.cy),
        "class": "sb-spine"
      }), wires.firstChild);
    } else if (routes.length) {
      var leftX = null, rightX = null, ly0 = 1e9, ly1 = -1e9, ry0 = 1e9, ry1 = -1e9;
      routes.forEach(function (r) {
        var ch = r.pts[1][0], yA = r.pts[0][1], yB = r.pts[2][1];
        if (ch < hb.cx) {
          leftX = ch; ly0 = Math.min(ly0, yA, yB); ly1 = Math.max(ly1, yA, yB);
        } else {
          rightX = ch; ry0 = Math.min(ry0, yA, yB); ry1 = Math.max(ry1, yA, yB);
        }
      });
      if (leftX != null) wires.insertBefore(svg("path", { d: "M" + leftX + " " + ly0 + "V" + ly1, "class": "sb-spine" }), wires.firstChild);
      if (rightX != null) wires.insertBefore(svg("path", { d: "M" + rightX + " " + ry0 + "V" + ry1, "class": "sb-spine" }), wires.firstChild);
    }
    pulses = pulses.filter(function (p) { return routes[p.i]; });
    paintActive();
    if (active >= 0) {
      routes.forEach(function (r, n) {
        var on = n === active;
        r.path.classList.toggle("on", on);
        r.pads.forEach(function (p) { p.classList.toggle("on", on); });
      });
    }
  }
  function drawPulses(dt) {
    var w = stage.clientWidth, h = stage.clientHeight;
    pulseCtx.clearRect(0, 0, w, h);
    if (reduce.matches) return;
    var i, p, r, pos, col;
    for (i = pulses.length - 1; i >= 0; i--) {
      p = pulses[i];
      r = routes[p.i];
      if (!r) { pulses.splice(i, 1); continue; }
      p.d += p.spd * dt;
      if (p.d > r.len + 18) {
        if (p.hot) pulses.splice(i, 1);
        else p.d = 0;
        continue;
      }
      pos = at(r.pts, Math.min(r.len, p.d));
      var prev = at(r.pts, Math.max(0, Math.min(r.len, p.d) - 12));
      col = p.amber ? AMBER : JADE;
      pulseCtx.fillStyle = col;
      pulseCtx.globalAlpha = p.hot ? 1 : 0.82;
      pulseCtx.fillRect(pos[0] - 3.5, pos[1] - 3.5, 7, 7);
      pulseCtx.globalAlpha = p.hot ? 0.5 : 0.3;
      if (Math.abs(pos[0] - prev[0]) >= Math.abs(pos[1] - prev[1])) pulseCtx.fillRect(Math.min(pos[0], prev[0]), pos[1] - 1.5, Math.abs(pos[0] - prev[0]) || 12, 3);
      else pulseCtx.fillRect(pos[0] - 1.5, Math.min(pos[1], prev[1]), 3, Math.abs(pos[1] - prev[1]) || 12);
      pulseCtx.globalAlpha = 1;
    }
  }
  function seedAmbient() {
    if (reduce.matches) return;
    routes.forEach(function (r, i) {
      pulses.push({ i: i, d: (i * 70) % Math.max(40, r.len), spd: 78 + i * 8, hot: 0, amber: i % 2 === 1 });
    });
  }
  function drawScopes(t) {
    var pack, mini, n, ctx;
    pack = fitCanvas(hubScope);
    if (pack) heart.call(pack.ctx, t, pack.w, pack.h, JADE, active >= 0 ? 1.15 : 0.85);
    pack = fitCanvas(busWave);
    if (pack) heart.call(pack.ctx, t + 0.4, pack.w, pack.h, active >= 0 && active % 2 ? AMBER : JADE, 1);
    if (active >= 0) {
      mini = nodes[active] && nodes[active].querySelector(".sb-mini");
      pack = fitCanvas(mini);
      if (pack) heart.call(pack.ctx, t + active, pack.w, pack.h, active % 2 ? AMBER : JADE, 1.2);
    }
    for (n = 0; n < nodes.length; n++) {
      if (n === active) continue;
      mini = nodes[n].querySelector(".sb-mini");
      if (!mini) continue;
      ctx = mini.getContext("2d");
      ctx && ctx.clearRect(0, 0, mini.width, mini.height);
    }
  }
  function frame(ts) {
    raf = 0;
    if (hidden) return;
    if (!last) last = ts;
    var dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    tickClock();
    drawPulses(dt);
    drawScopes(ts / 1000);
    if (!reduce.matches) raf = requestAnimationFrame(frame);
  }
  function start() {
    if (hidden) return;
    last = 0;
    if (reduce.matches) {
      tickClock();
      drawScopes(0);
      return;
    }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  nodes.forEach(function (node, i) {
    node.addEventListener("pointerenter", function () { hover = i; paintActive(); });
    node.addEventListener("pointerleave", function () { if (hover === i) hover = -1; paintActive(); });
    node.addEventListener("focus", function () { focus = i; paintActive(); });
    node.addEventListener("blur", function () { if (focus === i) focus = -1; paintActive(); });
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "ArrowUp" || ev.key === "ArrowDown") {
      hover = -1;
      paintActive();
    }
  }, true);
  if (audioBtn) {
    audioBtn.addEventListener("click", function () {
      audioOn = !audioOn;
      audioBtn.setAttribute("aria-pressed", audioOn ? "true" : "false");
      audioBtn.textContent = audioOn ? "AUDIO: ON" : "AUDIO: OFF";
      if (audioOn) ping("ping");
    });
  }
  document.addEventListener("visibilitychange", function () {
    hidden = document.hidden;
    if (hidden) stop(); else start();
  });
  reduce.addEventListener("change", function () { stop(); layout(); seedAmbient(); start(); });
  var lastBox = "";
  function relayout() {
    var sig = stage.clientWidth + "x" + stage.clientHeight + (phone.matches ? "p" : "d");
    if (sig === lastBox && routes.length) return;
    lastBox = sig;
    layout();
    pulses = pulses.filter(function (p) { return p.hot; });
    seedAmbient();
  }
  phone.addEventListener("change", relayout);
  addEventListener("resize", relayout);
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(stage);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);

  tickClock();
  layout();
  seedAmbient();
  start();
  setInterval(tickClock, 1000);
})();

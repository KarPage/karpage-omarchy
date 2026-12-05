/* Home motherboard. One SVG under the page and under the filter traces. */
(function () {
  "use strict";
  var body = document.body;
  if (!body || !body.classList.contains("home")) return;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var coarse = matchMedia("(hover: none), (pointer: coarse)");
  var phoneM = matchMedia("(max-width: 760px)");
  if (matchMedia("(forced-colors: active), (prefers-contrast: more)").matches) return;

  var NS = "http://www.w3.org/2000/svg", seen = new WeakMap();
  var svg, art, hot, byLi, io, sig = "", wait = 0, hideT = 0;
  var raf = 0, cx = -900, cy = -900, ptr = 0;
  var track = !reduce.matches && !coarse.matches;

  function E(tag, a, cls, dad) {
    var n = document.createElementNS(NS, tag);
    if (a) for (var k in a) n.setAttribute(k, String(a[k]));
    if (cls) n.setAttribute("class", cls);
    (dad || art).appendChild(n);
    return n;
  }
  function wipe(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function box(n) {
    var r = n.getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
  }
  function hit(x, y, w, h, bs) {
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      if (x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return 1;
    }
  }
  function silk(t, x, y, rot) {
    var n = E("text", { x: x, y: y }, "mb-silk");
    if (rot) n.setAttribute("transform", "rotate(" + rot + " " + x + " " + y + ")");
    n.textContent = t;
  }
  function via(x, y) {
    E("rect", { x: x - 3, y: y - 3, width: 6, height: 6 }, "mb-via");
    E("rect", { x: x - 1, y: y - 1, width: 2, height: 2 }, "mb-hole");
  }
  function line(d, flow) {
    E("path", { d: d }, "mb-seg");
    if (flow) E("path", { d: d }, "mb-flow");
  }

  function boot() {
    svg = E("svg", {
      id: "mb", "aria-hidden": "true", focusable: "false", "pointer-events": "none"
    }, "mb", body);
    body.insertBefore(svg, body.firstChild);
    var defs = E("defs", 0, 0, svg);
    var pat = E("pattern", { id: "mbd", width: 22, height: 22, patternUnits: "userSpaceOnUse" }, 0, defs);
    E("rect", { width: 1, height: 1 }, "mb-dot", pat);
    art = E("g", 0, "mb-art", svg);
    if (track) hot = E("svg", { x: 0, y: 0 }, "mb-hot", svg);
    io = new IntersectionObserver(seenIO, { threshold: 0.4 });
    var grid = document.getElementById("grid");
    if (track && grid) {
      grid.addEventListener("pointerover", hover, { passive: true });
      grid.addEventListener("pointerout", hover, { passive: true });
      grid.addEventListener("focusin", hover);
      grid.addEventListener("focusout", hover);
      addEventListener("pointermove", onPtr, { passive: true });
    }
    if (!reduce.matches) addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", queue);
    addEventListener("load", queue);
    document.addEventListener("visibilitychange", function () { if (document.hidden) quiet(); });
    if (window.ResizeObserver && grid) new ResizeObserver(queue).observe(grid);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
    layout();
  }

  function card(e) { var t = e.target; return t && t.closest ? t.closest("#grid > li") : null; }
  function hover(e) {
    var li = card(e), enter = e.type === "pointerover" || e.type === "focusin";
    if (!li || phoneM.matches) return;
    if (e.relatedTarget && li.contains(e.relatedTarget)) return;
    var rec = byLi.get(li);
    if (!rec || rec.hot === enter) return;
    rec.hot = enter;
    seen.set(li, { view: rec.view, hot: enter });
    paint(rec, enter ? "hot" : "");
  }
  function seenIO(list) {
    for (var i = 0; i < list.length; i++) {
      var rec = byLi.get(list[i].target);
      if (!rec) continue;
      var on = list[i].isIntersecting, entered = on && !rec.view;
      rec.view = on;
      seen.set(rec.li, { view: on, hot: rec.hot });
      paint(rec, entered ? "view" : "");
    }
  }
  function paint(rec, why) {
    var on = rec.view || rec.hot;
    for (var i = 0; i < rec.nodes.length; i++) rec.nodes[i].classList.toggle("on", !!on);
    if (reduce.matches || document.hidden || !why) return;
    if (!phoneM.matches || why === "view") dash(rec.d);
  }
  function dash(d) {
    if (!d) return;
    var n = E("path", { d: d }, "mb-dash"), len = n.getTotalLength();
    if (len < 8) { n.remove(); return; }
    n.style.strokeDasharray = "16 " + len;
    n.animate([{ strokeDashoffset: 16 }, { strokeDashoffset: -len }], {
      duration: Math.max(220, Math.min(480, len * 0.9)), easing: "linear"
    }).onfinish = function () { n.remove(); };
  }
  function onPtr(e) {
    if (phoneM.matches) return;
    cx = e.clientX; cy = e.clientY; ptr = 1;
    if (!raf) raf = requestAnimationFrame(spot);
  }
  function onScroll() {
    if (document.hidden) return;
    svg.classList.add("run");
    clearTimeout(hideT);
    hideT = setTimeout(function () { svg.classList.remove("run"); }, 460);
    if (ptr && !raf) raf = requestAnimationFrame(spot);
  }
  function spot() {
    raf = 0;
    if (!document.hidden && ptr) {
      svg.style.setProperty("--mx", (cx + scrollX) + "px");
      svg.style.setProperty("--my", (cy + scrollY) + "px");
    }
  }
  function quiet() {
    clearTimeout(hideT);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (!svg) return;
    svg.classList.remove("run");
    var nodes = svg.querySelectorAll(".mb-dash");
    for (var i = 0; i < nodes.length; i++) nodes[i].remove();
  }
  function queue() { clearTimeout(wait); wait = setTimeout(layout, 80); }

  function layout() {
    var grid = document.getElementById("grid");
    if (!grid) return;
    var tiles = [].slice.call(grid.children), rects = [], key = "", i;
    for (i = 0; i < tiles.length; i++) rects.push(box(tiles[i]));
    var W = document.documentElement.clientWidth;
    var H = Math.max(body.scrollHeight, document.documentElement.scrollHeight);
    key = W + "x" + H;
    for (i = 0; i < rects.length; i++) {
      var r = rects[i];
      key += (r.x | 0) + "," + (r.y | 0) + "," + (r.w | 0) + "," + (r.h | 0);
    }
    if (key === sig) return;
    sig = key;
    var phone = phoneM.matches, blocks = blockers(rects);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    svg.style.width = W + "px";
    svg.style.height = H + "px";
    var step = phone ? 28 : 22, p = svg.querySelector("#mbd");
    p.setAttribute("width", step);
    p.setAttribute("height", step);
    wipe(art);
    byLi = new Map();
    io.disconnect();
    E("rect", { width: W, height: H, fill: "url(#mbd)" }, "mb-field");
    var n = phone ? 2 : 4, xL = 8 + (n - 1) * 4, xR = W - xL;
    rails(W, H, n, phone);
    hardware(W, H, blocks);
    if (!phone) parts(W, H, blocks);
    backplane(xL, xR, phone);
    footprints(rects, tiles, W, xL, xR, phone);
    marks(W, H, blocks, phone, rects);
    if (hot) {
      hot.setAttribute("width", W);
      hot.setAttribute("height", H);
      wipe(hot);
      hot.appendChild(art.cloneNode(true));
    }
    for (i = 0; i < tiles.length; i++) io.observe(tiles[i]);
  }
  function blockers(rects) {
    var out = [];
    [".mhead", ".pitchrow", ".ktip", ".probe", ".pads", ".foot"].forEach(function (s) {
      var n = document.querySelector(s);
      if (!n) return;
      var b = box(n);
      out.push({ x: b.x - 8, y: b.y - 8, w: b.w + 16, h: b.h + 16 });
    });
    rects.forEach(function (b) { out.push({ x: b.x - 4, y: b.y - 4, w: b.w + 8, h: b.h + 8 }); });
    return out;
  }
  function rails(W, H, n, phone) {
    for (var i = 0; i < n; i++) {
      var x = 8 + i * 4, edge = i === n - 1;
      if (!phone && !i) {
        E("path", { d: jog(x, H, 1) }, "mb-dim");
        E("path", { d: jog(W - x, H, -1) }, "mb-dim");
      } else {
        line("M" + x + " 30V" + (H - 28), edge);
        line("M" + (W - x) + " 30V" + (H - 28), edge);
      }
    }
  }
  function jog(x, H, dir) {
    var y = 30, d = "M" + x + " " + y, flip = dir, y1 = H - 28;
    while (y < y1 - 12) {
      var ny = Math.min(y1, y + 200);
      d += "V" + ny;
      y = ny;
      if (y >= y1 - 14) break;
      d += "l" + (10 * flip) + " 10";
      y += 10;
      flip = -flip;
    }
    return d;
  }
  function hardware(W, H, blocks) {
    [[10, 10, 1, 1], [W - 10, 10, -1, 1], [10, H - 10, 1, -1], [W - 10, H - 10, -1, -1]].forEach(function (t) {
      E("path", { d: "M" + t[0] + " " + (t[1] + t[3] * 14) + "V" + t[1] + "H" + (t[0] + t[2] * 14) }, "mb-tick");
    });
    [[16, 20], [W - 28, 20], [16, H - 32], [W - 28, H - 32]].forEach(function (p) {
      if (hit(p[0], p[1], 12, 12, blocks)) return;
      E("rect", { x: p[0], y: p[1], width: 12, height: 12 }, "mb-mhole");
      E("rect", { x: p[0] + 4, y: p[1] + 4, width: 4, height: 4 }, "mb-hole");
    });
    if (!hit(34, 44, 46, 16, blocks)) {
      E("rect", { x: 36, y: 46, width: 5, height: 5 }, "mb-amber");
      silk("TP3", 44, 52, 0);
    }
  }
  function parts(W, H, blocks) {
    var names = ["U7", "U3", "U12", "R12", "C4", "Q2"], y = 108, i = 0;
    while (y < H - 170 && i < names.length) {
      chip(36, y, names[i], blocks);
      chip(W - 88, y, names[i + 1] || "U1", blocks);
      if (!hit(50, y + 70, 14, 14, blocks)) {
        E("rect", { x: 50, y: y + 70, width: 11, height: 11 }, "mb-hatch");
        E("path", { d: "M50 " + (y + 81) + "l11 -11M55 " + (y + 81) + "l6 -6M50 " + (y + 76) + "l6 -6" }, "mb-dim");
      }
      y += 260;
      i += 2;
    }
    beams(24, 300, 1, blocks);
    beams(W - 100, H - 110, -1, blocks);
  }
  function chip(x, y, name, blocks) {
    if (hit(x - 6, y - 8, 66, 78, blocks)) return;
    E("rect", { x: x, y: y, width: 52, height: 60 }, "mb-ic");
    E("rect", { x: x + 12, y: y + 16, width: 28, height: 28 }, "mb-die");
    for (var i = 1; i <= 5; i++) {
      var py = y + 8 + i * 8;
      E("path", { d: "M" + (x - 5) + " " + py + "H" + x + "M" + (x + 52) + " " + py + "H" + (x + 57) }, "mb-pin");
    }
    silk(name, x + 5, y + 12, 0);
    via(x + 26, y);
  }
  function beams(x, y, dir, blocks) {
    if (hit(Math.min(x, x + 60 * dir), y - 60, 70, 70, blocks)) return;
    var d = "";
    for (var i = 0; i < 4; i++) d += "M" + (x + i * 6) + " " + y + "l" + (48 * dir) + " -48";
    E("path", { d: d }, "mb-cu");
  }
  function backplane(x0, x1, phone) {
    var node = document.querySelector(".bus");
    if (!node) return;
    var b = box(node), n = phone ? 2 : 4, i, y;
    if (b.h < 20) return;
    for (i = 1; i <= n; i++) {
      y = Math.round(b.y + b.h * i / (n + 1));
      line("M" + x0 + " " + y + "H" + x1, 1);
      via(x0, y);
      via(x1, y);
    }
  }
  function footprints(rects, tiles, W, xL, xR, phone) {
    var rows = [], foot = document.querySelector(".foot"), footY = foot ? box(foot).y : 1e9;
    rects.forEach(function (r, idx) {
      var row = rows[rows.length - 1];
      if (!row || Math.abs(r.y - row.y) > 10) rows.push({ y: r.y, h: r.h, ids: [idx] });
      else { if (r.h > row.h) row.h = r.h; row.ids.push(idx); }
    });
    rows.forEach(function (row, ri) {
      var bottom = row.y + row.h, limit = ri + 1 < rows.length ? rows[ri + 1].y : footY;
      if (limit - bottom < 12) return;
      var y = (bottom + 7) | 0;
      if (!phone && limit - y > 12) line("M" + xL + " " + (y + 5) + "H" + xR, 1);
      row.ids.forEach(function (idx) { footOf(rects[idx], tiles[idx], y, xL, xR, phone, W); });
    });
  }
  function footOf(r, li, y, xL, xR, phone, W) {
    var prev = seen.get(li) || {}, nodes = [], n = phone ? 4 : 6, i, px, pinX;
    [[-4, -4], [r.w, -4], [-4, r.h], [r.w, r.h]].forEach(function (p) {
      nodes.push(E("rect", { x: (r.x + p[0]) | 0, y: (r.y + p[1]) | 0, width: 4, height: 4 }, "mb-pad"));
    });
    var x0 = r.x + 16, x1 = r.x + r.w - 16;
    for (i = 0; i < n; i++) {
      px = (x0 + (x1 - x0) * i / (n - 1)) | 0;
      nodes.push(E("path", { d: "M" + px + " " + ((r.y + r.h) | 0) + "V" + y }, "mb-pin"));
      if (i === (n >> 1)) pinX = px;
    }
    via(pinX, y);
    var rail = phone || r.x + r.w / 2 > W / 2 ? xR : xL;
    via(rail, y);
    var d = "M" + rail + " " + y + "H" + pinX;
    nodes.push(E("path", { d: d }, "mb-spur"));
    var rec = { li: li, nodes: nodes, d: d, view: prev.view || 0, hot: !phone && prev.hot };
    byLi.set(li, rec);
    paint(rec, "");
  }
  function marks(W, H, blocks, phone, rects) {
    var y0 = rects.length ? (rects[0].y + 48) | 0 : 220;
    var list = phone
      ? [[12, y0, "REV A", -90], [W - 6, y0, "JADE \u00b7 5V", 90]]
      : [[14, 168, "KP-0001", -90], [14, (H * 0.55) | 0, "REV A", -90], [W - 12, 188, "JADE \u00b7 5V", 90]];
    list.forEach(function (m) {
      if (!hit(m[0] - 5, m[1] - 6, 10, 62, blocks)) silk(m[2], m[0], m[1], m[3]);
    });
  }

  boot();
})();

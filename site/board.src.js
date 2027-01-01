/* Home motherboard. One SVG under the page and under the filter traces.
   Parts come from a short recipe; the pointer light is a cached board snapshot. */
(function () {
  "use strict";
  var body = document.body;
  if (!body || !(body.classList.contains("home") || body.classList.contains("app"))) return;
  var isApp = body.classList.contains("app");
  var arcade = body.classList.contains("arcade");
  var APPQ = ".bar,.keys,.cta,.acts,.feat,.code,.others,.fine,main h2";
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var coarse = matchMedia("(hover: none), (pointer: coarse)");
  var phoneM = matchMedia("(max-width: 760px)");
  if (matchMedia("(forced-colors: active), (prefers-contrast: more)").matches) return;

  var NS = "http://www.w3.org/2000/svg", seen = new WeakMap();
  var svg, art, live, byLi, io, sig = "", wait = 0;
  var raf = 0, cx = -900, cy = -900, ptr = 0, lastT = 0, lx = -1, ly = -1;
  var hotCan, hotCtx, cache, bakeN = 0, onView = 1, dashing = 0, PG, RB, bandRec, pwCan, pwCans, pwRaf = 0, pwLast = 0, pwDpr = 1, pwAct = [], pwCard = -1, pwA = [], pwG, pwR, pwF, pwBz, pwAt = 0, FP, SB, FN, PC;
  var track = !reduce.matches && !coarse.matches;
  var B, Q, Lanes, blocks, phone, W, H, xL, xR, busL, busR, nBus, mz;
  var cL, cR, tL, tR, footY, gN, nU, nQ, tp, amb, rects, tiles, rows, poured = 0;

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

  function boot() {
    svg = E("svg", {
      id: "mb", "aria-hidden": "true", focusable: "false", "pointer-events": "none"
    }, "mb", body);
    body.insertBefore(svg, body.firstChild);
    var defs = E("defs", 0, 0, svg);
    var pat = E("pattern", { id: "mbd", width: 18, height: 18, patternUnits: "userSpaceOnUse" }, 0, defs);
    E("rect", { width: 1, height: 1 }, "mb-dot", pat);
    var gp = E("pattern", { id: "mbn", width: 96, height: 96, patternUnits: "userSpaceOnUse" }, 0, defs), gr = seed(7), gi;
    for (gi = 0; gi < 80; gi++) E("rect", { x: (gr() * 96) | 0, y: (gr() * 96) | 0, width: 1, height: 1, "fill-opacity": (0.25 + gr() * 0.75).toFixed(2) }, "mb-gn", gp);
    art = E("g", { id: "mba" }, "mb-art", svg);
    live = E("g", 0, "mb-live", svg);
    if (track) {
      hotCan = document.getElementById("mbh");
      if (hotCan) hotCtx = hotCan.getContext("2d");
    }
    pwCan = document.getElementById("mbp");
    if (pwCan && !pwCans) for (pwCans = [pwCan]; pwCans.length < 4;) { pwCans.push(pwCan.cloneNode()); pwCans[pwCans.length - 1].removeAttribute("id"); pwCan.parentNode.insertBefore(pwCans[pwCans.length - 1], pwCan.nextSibling); }
    pwAct = (window.__kpPath || {}).p || []; pwCard = window.__kpPath ? window.__kpPath.c : -1;
    io = new IntersectionObserver(seenIO, { threshold: 0.4 });
    var grid = document.getElementById("grid");
    if (track && grid) {
      grid.addEventListener("pointerover", hover, { passive: true });
      grid.addEventListener("pointerout", hover, { passive: true });
      grid.addEventListener("focusin", hover);
      grid.addEventListener("focusout", hover);
      addEventListener("pointermove", onPtr, { passive: true });
    }
    addEventListener("resize", queue);
    addEventListener("load", queue);
    document.addEventListener("visibilitychange", rest);
    new IntersectionObserver(function (L) { onView = L[0].isIntersecting; rest(); }).observe(svg);
    if (window.ResizeObserver) new ResizeObserver(queue).observe(grid || body);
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
    if (reduce.matches || document.hidden || phoneM.matches) return;
    if (why === "hot") dash(rec.d);
  }
  function dash(d) {
    if (!d || dashing || reduce.matches || document.hidden) return;
    var n = E("path", { d: d }, "mb-dash", live), len = n.getTotalLength();
    if (len < 8) { n.remove(); return; }
    dashing = 1;
    n.style.strokeDasharray = "12 " + len;
    n.animate([{ strokeDashoffset: 12 }, { strokeDashoffset: -len }], {
      duration: Math.max(160, Math.min(280, len * 0.6)), easing: "ease-out"
    }).onfinish = function () { n.remove(); dashing = 0; };
  }
  function onPtr(e) {
    if (phoneM.matches || document.hidden || !onView) return;
    cx = e.clientX; cy = e.clientY; ptr = 1;
    if (!raf) raf = requestAnimationFrame(spot);
  }
  function spot(t) {
    raf = 0;
    if (document.hidden || !onView || !ptr) return;
    if (t - lastT < 32) { raf = requestAnimationFrame(spot); return; }
    lastT = t;
    var px = cx + scrollX, py = cy + scrollY;
    if (px === lx && py === ly) return;
    lx = px; ly = py;
    if (cache && hotCtx && hotCan) {
      hotCan.style.left = ((px - 150) | 0) + "px";
      hotCan.style.top = ((py - 150) | 0) + "px";
      hotCan.style.display = "block";
      hotCtx.globalCompositeOperation = "copy";
      hotCtx.drawImage(cache, px - 150, py - 150, 300, 300, 0, 0, 300, 300);
      hotCtx.globalCompositeOperation = "destination-in";
      var g = hotCtx.createRadialGradient(150, 150, 0, 150, 150, 150);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.72, "#fff");
      g.addColorStop(1, "rgba(255,255,255,0)");
      hotCtx.fillStyle = g;
      hotCtx.fillRect(0, 0, 300, 300);
    }
    if (fanRecs) nearest(px, py);
  }
  function quiet() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; ptr = 0; lx = ly = -1;
    if (hotCan) hotCan.style.display = "none";
    if (!svg) return;
    var nodes = svg.querySelectorAll(".mb-dash");
    for (var i = 0; i < nodes.length; i++) nodes[i].remove();
    dashing = 0;
  }
  function rest() {
    pwGo();
    if (svg) svg.classList.toggle("pause", document.hidden || !onView);
    if (document.hidden || !onView) quiet();
    sbGo();
  }
  function bake() {
    cache = 0;
    if (!track || !hotCtx || reduce.matches) return;
    var n = ++bakeN, cl = svg.cloneNode(true), rm = cl.querySelectorAll(".mb-live, .mb-grain"), i, url, img;
    for (i = 0; i < rm.length; i++) rm[i].remove();
    E("style", 0, 0, cl).textContent = "svg{background:none}path,rect{fill:none;stroke:#e7fff6;stroke-width:1}.mb-base{fill:transparent;stroke:none}.mb-pad{fill:#3fe0a4;stroke:#fff}.mb-smd,.mb-rpad,.mb-v4,.mb-fldp{fill:#e7fff6;stroke:none}.mb-hole{fill:#000;stroke:none}.mb-silk{fill:#fff;stroke:none}.mb-lit{opacity:1}";
    cl.setAttribute("viewBox", "0 0 " + W + " " + H);
    url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(cl)], { type: "image/svg+xml" }));
    img = new Image();
    img.onload = function () {
      if (n !== bakeN) { URL.revokeObjectURL(url); return; }
      try {
        var c = new OffscreenCanvas(W, H), x = c.getContext("2d");
        x.drawImage(img, 0, 0);
        cache = c;
        if (hotCan) hotCan.dataset.ready = "1";
      } catch (e) {}
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  function queue() { clearTimeout(wait); wait = setTimeout(layout, 80); }

  function layout() {
    var grid = document.getElementById("grid");
    tiles = grid ? [].slice.call(grid.children) : [];
    if (arcade) tiles = tiles.map(function (li) { return li.querySelector(".game-pkg") || li; });
    rects = [];
    var key = "", i, r;
    for (i = 0; i < tiles.length; i++) rects.push(box(tiles[i]));
    W = document.documentElement.clientWidth;
    H = Math.max(body.scrollHeight, document.documentElement.scrollHeight);
    key = W + "x" + H;
    for (i = 0; i < rects.length; i++) {
      r = rects[i];
      key += (r.x | 0) + "," + (r.y | 0) + "," + (r.w | 0) + "," + (r.h | 0);
    }
    if (key === sig) return;
    sig = key;
    phone = phoneM.matches;
    blocks = blockers(rects);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    svg.style.width = W + "px";
    svg.style.height = H + "px";
    var step = phone ? 26 : 18, p = svg.querySelector("#mbd");
    p.setAttribute("width", step);
    p.setAttribute("height", step);
    wipe(art);
    wipe(live);
    dashing = 0;
    byLi = new Map();
    io.disconnect();
    E("rect", { width: W, height: H }, "mb-base");
    E("rect", { width: W, height: H, fill: "url(#mbn)" }, "mb-grain");
    E("rect", { width: W, height: H, fill: "url(#mbd)" }, "mb-field");
    ug = E("g", 0, "mb-under");
    scene();
    under();
    flush();
    poured = 1;
    pour();
    emit();
    poured = 0;
    attach();
    pwBuild();
    bake();
    for (i = 0; i < tiles.length; i++) io.observe(tiles[i]);
    sbGo();
  }
  function blockers(rs) {
    var out = [], sel = [".labs-hero", ".prompt", "h1", ".kact", ".clock", ".kpbox", ".pitchrow", ".ktip", ".probe", ".pads", ".labs-projects", ".foot"], i, n, b, p;
    for (i = 0; i < sel.length; i++) {
      n = document.querySelector(sel[i]);
      if (!n) continue;
      b = box(n);
      p = sel[i] === ".foot" || sel[i] === ".pads" || sel[i] === "h1" ? 10 : 6;
      out.push({ x: b.x - p, y: b.y - p, w: b.w + p * 2, h: b.h + p * 2 });
    }
    if (isApp) {
      n = document.querySelectorAll(APPQ);
      for (i = 0; i < n.length; i++) { b = box(n[i]); out.push({ x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 }); }
    }
    for (i = 0; i < rs.length; i++) out.push({ x: rs[i].x - 6, y: rs[i].y - 6, w: rs[i].w + 12, h: rs[i].h + 12 });
    if (arcade) {
      n = document.querySelectorAll(".ic1, .ic2, .keys, .game-label");
      for (i = 0; i < n.length; i++) {
        if (!n[i].offsetWidth) continue;
        b = box(n[i]);
        out.push({ x: b.x - 4, y: b.y - 3, w: b.w + 8, h: b.h + 6 });
      }
    }
    return out;
  }

  function bag() {
    B = {}; Q = []; Lanes = []; gN = nU = nQ = tp = 0; amb = 0; ref.n = {};
    var n = phone ? 2 : 4, w = document.querySelector(".home-w,.wrap"), b = w ? box(w) : { x: 0, w: W }, pad = phone ? 16 : 32, i;
    xL = 8 + (n - 1) * 4; xR = W - xL;
    nBus = phone ? 4 : 6; busL = phone ? 14 : 28; busR = W - busL - (nBus - 1) * 3;
    cL = b.x + pad; cR = b.x + b.w - pad;
    tL = rects.length ? 1e9 : cL; tR = 0;
    for (i = 0; i < rects.length; i++) {
      if (rects[i].x < tL) tL = rects[i].x;
      if (rects[i].x + rects[i].w > tR) tR = rects[i].x + rects[i].w;
    }
    if (!rects.length) { tL = cL; tR = cR; }
    var f = document.querySelector(".foot");
    footY = f ? box(f).y : H;
    prep();
  }
  function A(k, d) { B[k] = (B[k] || "") + d; }
  function R(k, x, y, w, h) { A(k, "M" + (x | 0) + " " + (y | 0) + "h" + (w | 0) + "v" + (h | 0) + "h" + ((-w) | 0) + "Z"); }
  function silk(t, x, y, rot) { Q.push([t, x | 0, y | 0, rot || 0]); }
  function ref(k) {
    var m = { U: [1, 2, 3, 4, 7, 12, 15], C: [12, 3, 7, 19, 22, 4], R: [7, 4, 15, 21, 2], J: [3, 1, 5, 8, 6], Y: [1, 2], L: [1, 2] };
    var i = ref.n[k] || 0; ref.n[k] = i + 1;
    return m[k][i % m[k].length];
  }
  function ring(x, y, r) {
    A("mhole", "M" + (x - r) + " " + y + "a" + r + " " + r + " 0 1 0 " + (2 * r) + " 0a" + r + " " + r + " 0 1 0 " + (-2 * r) + " 0");
    R("hole", x - 1, y - 1, 2, 2);
  }
  function via(x, y) {
    if (poured) {
      E("rect", { x: x - 3, y: y - 3, width: 6, height: 6 }, "mb-via");
      E("rect", { x: x - 1, y: y - 1, width: 2, height: 2 }, "mb-hole");
    } else { R("via", x - 3, y - 3, 6, 6); R("hole", x - 1, y - 1, 2, 2); }
  }
  function dots(x, y, m, n) {
    var d = "", r, c, i = 0;
    for (r = 0; r < n && i < 50; r++) for (c = 0; c < m && i < 50; c++, i++) d += "M" + ((x + c * 4) | 0) + " " + ((y + r * 4) | 0) + "h2v2h-2Z";
    A("smd", d);
  }
  function lane(y, h) {
    for (var i = 0; i < Lanes.length; i += 2) if (y < Lanes[i] + Lanes[i + 1] && y + h > Lanes[i]) return 1;
  }
  function flush() {
    var o = ["topo", "dim", "lo", "cu", "feed", "seg", "ic", "die", "hatch", "smd", "pin", "via", "mhole", "hole", "tick"], i, k, n;
    for (i = 0; i < o.length; i++) {
      k = o[i];
      if (!B[k]) continue;
      n = E("path", { d: B[k] }, "mb-" + k);
      if (k !== "ic" && k !== "smd" && k !== "hole") n.setAttribute("fill", "none");
    }
  }
  function emit() {
    for (var i = 0; i < Q.length; i++) {
      var s = Q[i], n = E("text", { x: s[1], y: s[2] }, "mb-silk");
      if (s[3]) n.setAttribute("transform", "rotate(" + s[3] + " " + s[1] + " " + s[2] + ")");
      n.textContent = s[0];
    }
    if (amb) E("rect", { x: amb[0], y: amb[1], width: 5, height: 5 }, "mb-amber");
  }

  function fit(k, aw, ah) {
    var wide = aw >= ah, s;
    if (k === "U") { s = Math.min(aw, ah, phone ? 46 : 56); return s >= 44 && nU < (phone ? 1 : 2) ? [s, s] : 0; }
    if (k === "Q") { s = Math.min(aw, ah, phone ? 30 : 36); return s >= 26 && nQ < (phone ? 2 : 4) ? [s, s] : 0; }
    if (k === "C" || k === "R") return wide ? (aw > 14 ? [Math.min(aw, 44), Math.min(ah, 18)] : 0) : (ah > 14 ? [16, Math.min(ah, 34)] : 0);
    if (k === "D" || k === "P") return wide ? (aw > 34 ? [Math.min(aw, k === "P" ? 90 : 72), Math.min(ah, 14)] : 0) : (ah > 28 ? [14, Math.min(ah, 64)] : 0);
    if (k === "H") return wide ? (aw > 16 && ah > 10 ? [Math.min(aw, 40), Math.min(ah, 20)] : 0) : (ah > 16 ? [16, Math.min(ah, 36)] : 0);
    if (k === "S") return aw > 14 && ah > 10 ? [Math.min(aw, 34), Math.min(ah, 22)] : 0;
    if (k === "V") return aw > 12 && ah > 10 ? [Math.min(aw, 28), Math.min(ah, 20)] : 0;
    if (k === "X") return aw > 14 && ah > 10 ? [18, 12] : 0;
    if (k === "I" || k === "T" || k === "F") return aw > 10 && ah > 10 ? [12, 12] : 0;
    return 0;
  }
  function put(k, x, y, w, h) {
    x |= 0; y |= 0; w |= 0; h |= 0;
    var wide = w >= h, i, d = "", n, a, b;
    if (k === "U") {
      if (nU >= (phone ? 1 : 2)) return 0;
      nU++;
      var s = Math.min(w, h), gn = s >= 52 && !phone ? 7 : 5, o = (s - gn * 4) >> 1;
      A("ic", "M" + (x + 8) + " " + y + "H" + (x + s) + "V" + (y + s) + "H" + x + "V" + (y + 8) + "L" + (x + 8) + " " + y + "Z");
      dots(x + o, y + o, gn, gn);
      silk("U" + ref("U"), x + 12, y + 11, 0);
      tie(x, y, s);
      return 1;
    }
    if (k === "Q") {
      if (nQ >= (phone ? 2 : 4)) return 0;
      nQ++;
      R("ic", x + 3, y + 3, w - 6, h - 6);
      R("die", x + 8, y + 11, Math.max(4, w - 16), Math.max(4, h - 18));
      R("smd", x + 5, y + 5, 2, 2);
      n = w < 32 || phone ? 4 : 5;
      for (i = 1; i <= n; i++) {
        a = x + ((i * (w - 6) / (n + 1)) | 0);
        b = y + ((i * (h - 6) / (n + 1)) | 0);
        d += "M" + a + " " + y + "v3M" + a + " " + (y + h) + "v-3M" + x + " " + b + "h3M" + (x + w) + " " + b + "h-3";
      }
      A("pin", d);
      silk("U" + ref("U"), x + 8, y + 10, 0);
      tie(x, y, w);
      return 1;
    }
    if (k === "C" || k === "R") {
      var tall = k === "R" ? 3 : 4, wd = k === "R" ? 6 : 3;
      n = Math.max(1, Math.min(5, (((wide ? w : h) / 8) | 0)));
      for (i = 0; i < n; i++) {
        a = wide ? x + i * 8 : x;
        b = wide ? y : y + i * 8;
        d += "M" + a + " " + b + "h" + wd + "v" + tall + "h" + -wd + "ZM" + a + " " + (b + tall + 2) + "h" + wd + "v" + tall + "h" + -wd + "Z";
      }
      A("smd", d);
      if (k === "C") A("tick", "M" + (x + 1) + " " + (y - 3) + "v4M" + (x - 1) + " " + (y - 1) + "h4");
      if (h >= 16) silk((k === "R" ? "R" : "C") + ref(k), x, y + (wide ? 16 : 9), 0);
      return 1;
    }
    if (k === "D" || k === "P") {
      R("ic", x, y, w, h);
      n = wide ? w : h;
      a = (n * 0.3) | 0;
      b = k === "P" ? 8 : 4;
      for (i = 4; i < n - 4; i += 4) {
        if (Math.abs(i - a) < b) continue;
        d += wide ? "M" + (x + i) + " " + (y + 2) + "v" + (h - 4) : "M" + (x + 2) + " " + (y + i) + "h" + (w - 4);
      }
      A("tick", d);
      silk("J" + ref("J"), x + 2, y + Math.min(11, h - 1), 0);
      return 1;
    }
    if (k === "H") {
      var cols = Math.max(4, Math.min(10, (w / 4) | 0)), rows = h >= 16 ? 2 : 1;
      if (cols * 4 > w || rows * 4 > h) return 0;
      R("lo", x, y, cols * 4, rows * 4);
      dots(x + 1, y + 1, cols, rows);
      if (h >= rows * 4 + 10) silk("J" + ref("J"), x, y + rows * 4 + 9, 0);
      return 1;
    }
    if (k === "S") {
      R("ic", x, y, w, h);
      for (i = 4; i < w - 2; i += 5) d += "M" + (x + i) + " " + (y + 2) + "V" + (y + h - 2);
      A("hatch", d);
      return 1;
    }
    if (k === "X") {
      A("ic", "M" + (x + 3) + " " + y + "H" + (x + w - 3) + "L" + (x + w) + " " + (y + 3) + "V" + (y + h - 3) + "L" + (x + w - 3) + " " + (y + h) + "H" + (x + 3) + "L" + x + " " + (y + h - 3) + "V" + (y + 3) + "Z");
      silk("Y" + ref("Y"), x + 2, y + 10, 0);
      return 1;
    }
    if (k === "I") { R("ic", x, y, 12, 12); silk("L" + ref("L"), x, y + 10, 0); return 1; }
    if (k === "V") {
      n = 0;
      var c, r, nc = (w / 6) | 0, nr = (h / 6) | 0;
      for (r = 0; r < nr && n < 8; r++) for (c = 0; c < nc && n < 8; c++) {
        if ((r + c) & 1) continue;
        d += "M" + (x + c * 6) + " " + (y + r * 6) + "h3v3h-3Z";
        n++;
      }
      A("via", d);
      return 1;
    }
    if (k === "T") { tp++; ring(x + 5, y + 5, 3); silk("TP" + tp, x + 9, y + 8, 0); return 1; }
    if (k === "F") { ring(x + 4, y + 4, 3); return 1; }
    return 0;
  }
  function tie(x, y, w) {
    if (phone) return;
    var left = x + w / 2 < W / 2, x0 = left ? x : x + w, x1 = left ? busL + (nBus - 1) * 3 : busR;
    if (Math.abs(x1 - x0) > 58 || Math.abs(x1 - x0) < 4) return;
    var d = "", i;
    for (i = 0; i < 4; i++) d += "M" + (x0 | 0) + " " + (y + 8 + i * 3) + "H" + (x1 | 0);
    A("cu", d);
  }
  function fill(x, y, w, h, rec, n, hz) {
    var x1 = x + w, y1 = y + h, step = 0, guard = 0, got = 0, LIM = phone ? 26 : 48;
    while (got < n && gN < LIM && guard++ < 64) {
      if (hz ? x + 12 >= x1 : y + 10 >= y1) break;
      var rec2 = !hz && y > footY ? "FVT" : rec, k = rec2.charAt(step % rec2.length);
      step++;
      var dim = fit(k, x1 - x, y1 - y);
      if (!dim || hit(x, y, dim[0], dim[1], blocks) || lane(y, dim[1])) {
        if (!dim && step % rec2.length) continue;
        if (hz) x += 16; else y += 16;
        continue;
      }
      if (!put(k, x, y, dim[0], dim[1])) { if (hz) x += 12; else y += 12; continue; }
      blocks.push({ x: x - 2, y: y - 3, w: dim[0] + 4, h: dim[1] + 6 });
      got++; gN++;
      if (hz) x += dim[0] + 6; else y += dim[1] + 6;
    }
  }
  function bus(x, y, len, n, vert, ch) {
    var d = "", i;
    for (i = 0; i < n; i++) {
      var o = i * 3, seg;
      if (vert) seg = "M" + (x + o) + " " + y + "V" + (y + 68) + "l" + ch + " " + ch + "V" + (y + len);
      else if (ch && len > 48) seg = "M" + x + " " + (y + o) + "H" + (x + (len >> 1) - ch) + "l" + ch + " " + ch + "H" + (x + len);
      else seg = "M" + x + " " + (y + o) + "H" + (x + len);
      d += seg;
    }
    A("cu", d);
    if (!vert) Lanes.push(y - 1, (n - 1) * 3 + (ch || 0) + 5);
  }
  function band(y0, y1, rec, n, nets) {
    if (y1 - y0 < 14) return;
    var lines = phone ? 4 : (y1 - y0 >= 48 ? 6 : 4), ch = !phone && y1 - y0 >= 42 ? 8 : 0;
    var wire = (lines - 1) * 3 + ch + 4, yW = y1 - wire, x = cL, w = cR - cL;
    if (bandRec) RB = { y: yW, n: lines, ch: ch };
    if (nets && yW > y0 + 12) {
      var names = ["3V3", "GND", "SCL", "SDA", "5V"], i;
      for (i = 0; i < names.length; i++) {
        silk(names[i], cL + i * 34, y0 + 9, 0);
        blocks.push({ x: cL + i * 34 - 2, y: y0, w: 32, h: 12 });
      }
      A("tick", "M" + (cL + 174) + " " + (y0 + 6) + "h12l-4-3");
      x = cL + 196; w = cR - x;
    }
    if (w > 22 && yW > y0 + 10) fill(x, y0, w, yW - y0 - 1, rec, n, 1);
    bus(busL, yW, busR - busL, lines, 0, ch);
  }
  function beside() {
    if (phone) return;
    var h1 = document.querySelector("h1"), act = document.querySelector(".kact");
    if (!h1) return;
    var hb = box(h1), right = hb.x + hb.w, ab;
    if (act) { ab = box(act); if (ab.x + ab.w > right && ab.y < hb.y + hb.h) right = ab.x + ab.w; }
    if (cR - right > 76 && hb.h > 28) fill(right + 12, hb.y + 4, cR - right - 14, hb.h - 8, "UQDHCXSVT", 5, 1);
  }
  function cols(side) {
    var col = phone ? 26 : 62, x0, w;
    if (side < 0) { x0 = phone ? 18 : busL + (nBus - 1) * 3 + 8; w = tL - 8 - x0; }
    else { if (phone) return; x0 = tR + 8; w = busR - 4 - x0; }
    if (w < 16) return;
    var rec = side < 0 ? (phone ? "CQHVTF" : "UQDSCRXVGHFT") : "QUPDHCRXSVTF";
    var nCol = !phone && w >= col * 2 + 8 ? 2 : 1, i, cw, x;
    for (i = 0; i < nCol; i++) {
      cw = Math.min(col, w);
      x = side < 0 ? x0 + w - cw - i * (col + 6) : x0 + i * (col + 6);
      fill(x, 38, cw, H - 64, i ? "FVT" : rec, i ? 3 : (phone ? 7 : 12), 0);
    }
  }
  function frame() {
    var a = 6, st = phone ? 48 : 36, d = "", i, L, n = phone ? 2 : 4, x, dim = "", seg = "";
    A("topo", "M" + (a + 12) + " " + a + "H" + (W - a - 12) + "l10 10V" + (H - a - 12) + "l-10 10H" + (a + 12) + "l-10 -10V" + (a + 12) + "Z");
    for (i = st; i < W - 8; i += st) { L = (i / st) % 5 ? 4 : 8; d += "M" + i + " 0v" + L + "M" + i + " " + H + "v" + -L; }
    for (i = st; i < H - 8; i += st) { L = (i / st) % 5 ? 4 : 8; d += "M0 " + i + "h" + L + "M" + W + " " + i + "h" + -L; }
    d += "M14 28V14H28M" + (W - 14) + " 28V14H" + (W - 28) + "M14 " + (H - 28) + "V" + (H - 14) + "H28M" + (W - 14) + " " + (H - 28) + "V" + (H - 14) + "H" + (W - 28);
    A("tick", d);
    for (i = 0; i < n; i++) {
      x = 8 + i * 4;
      if (!phone && !i) {
        var mid = (H * 0.4) | 0;
        dim += "M" + x + " 30V" + mid + "l8 8V" + (H - 28) + "M" + (W - x) + " 30V" + mid + "l-8 8V" + (H - 28);
      } else {
        seg += "M" + x + " 30V" + (H - 28) + "M" + (W - x) + " 30V" + (H - 28);
      }
    }
    if (dim) A("dim", dim);
    if (seg) A("seg", seg);
    var pts = [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]], p;
    if (!phone) pts.push([16, H >> 1], [W - 16, H >> 1]);
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      if (hit(p[0] - 7, p[1] - 7, 14, 14, blocks)) continue;
      ring(p[0], p[1], 5);
      blocks.push({ x: p[0] - 8, y: p[1] - 8, w: 16, h: 16 });
    }
    var fids = phone ? [[20, 44]] : [[34, 36], [W - 36, 36]];
    for (i = 0; i < fids.length; i++) {
      p = fids[i];
      if (hit(p[0] - 5, p[1] - 5, 10, 10, blocks)) continue;
      ring(p[0], p[1], 3);
      blocks.push({ x: p[0] - 6, y: p[1] - 6, w: 12, h: 12 });
    }
    if (tL > 48 && !hit(tL - 44, 32, 42, 14, blocks)) {
      amb = [(tL - 40) | 0, 34];
      silk("TP3", tL - 30, 42, 0);
      blocks.push({ x: tL - 44, y: 28, w: 50, h: 16 });
    }
  }
  function tails() {
    rows = [];
    var i, r, row, d;
    for (i = 0; i < rects.length; i++) {
      r = rects[i]; row = rows[rows.length - 1];
      if (!row || Math.abs(r.y - row.y) > 10) rows.push({ y: r.y, h: r.h, ids: [i] });
      else { if (r.h > row.h) row.h = r.h; row.ids.push(i); }
    }
    for (i = 0; i < rows.length; i++) {
      row = rows[i];
      var bottom = row.y + row.h, limit = i + 1 < rows.length ? rows[i + 1].y : footY;
      if (limit - bottom < 12) continue;
      row.wire = (bottom + 7) | 0;
      if (!phone && limit - row.wire > 10) { d = "M" + xL + " " + row.wire + "H" + xR; A("seg", d); }
      if (phone) arrive(xR, row.wire, -1); else { arrive(xL, row.wire, 1); arrive(xR, row.wire, -1); }
      seam(row);
    }
  }
  function arrive(rail, y, dir) {
    var n = phone ? 3 : 4, i, d = "", seg;
    for (i = 0; i < n; i++) {
      if (phone) seg = "M" + (rail + 2) + " " + (y + i * 3) + "L" + rail + " " + y;
      else if (dir > 0) seg = "M" + (busL + i * 3) + " " + (y + i * 3) + "H" + (rail + 8) + "L" + rail + " " + y;
      else seg = "M" + (busR - i * 3) + " " + (y + i * 3) + "H" + (rail - 8) + "L" + rail + " " + y;
      d += seg;
    }
    A("cu", d);
    via(rail, y);
  }
  function seam(row) {
    var ids = row.ids.slice().sort(function (a, b) { return rects[a].x - rects[b].x; }), d = "", j, a, b, x, y0, y1;
    for (j = 0; j < ids.length - 1; j++) {
      a = rects[ids[j]]; b = rects[ids[j + 1]];
      if (b.x - a.x - a.w < 12) continue;
      x = (a.x + a.w + 5) | 0; y0 = (a.y + 8) | 0; y1 = (a.y + a.h - 8) | 0;
      d += "M" + x + " " + y0 + "V" + y1 + "M" + (x + 4) + " " + y0 + "V" + y1 + "M" + (x + 8) + " " + y0 + "V" + y1;
    }
    if (d) A("lo", d);
  }
  function pour() {
    if (arcade) return;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!row.wire) continue;
      for (var j = 0; j < row.ids.length; j++) footOf(rects[row.ids[j]], tiles[row.ids[j]], row.wire);
    }
  }
  function lower(sel) {
    var y = 0, i, n, b;
    for (i = 0; i < sel.length; i++) {
      n = document.querySelector(sel[i]);
      if (!n) continue;
      b = box(n);
      if (b.y + b.h > y) y = b.y + b.h;
    }
    return y;
  }
  function scene() {
    var h1, top, tip, probe, bottom = 0, i, lab;
    bag();
    frame();
    h1 = document.querySelector("h1");
    top = lower([".prompt", ".kpbox", ".clock"]);
    if (h1 && top) band(top + 3, box(h1).y - 8, phone ? "CQHXTV" : "CQHRDXIVT", phone ? 4 : 5, 1);
    if (!T) beside();
    tip = document.querySelector(".ktip"); probe = document.querySelector(".probe");
    RB = 0; bandRec = !!T;
    if (tip && probe) band(T ? T.y + T.h + 8 : box(tip).y + box(tip).h + 3, box(probe).y - 6, phone ? "CQVT" : "CQHRVT", phone ? 3 : 4, 0);
    bandRec = 0;
    if (!phone) { bus(busL, 22, H - 44, nBus, 1, 6); bus(busR, 22, H - 44, nBus, 1, 6); }
    cols(-1);
    cols(1);
    for (i = 0; i < rects.length; i++) bottom = Math.max(bottom, rects[i].y + rects[i].h);
    if (arcade) {
      lab = document.querySelectorAll(".game-label");
      for (i = 0; i < lab.length; i++) if (lab[i].offsetWidth) bottom = Math.max(bottom, box(lab[i]).y + box(lab[i]).h);
    }
    var floor = footY, proj = document.querySelector(".labs-projects");
    if (proj && box(proj).w) floor = Math.min(floor, box(proj).y);
    if (floor - bottom > 30) {
      /* A full last row leaves no side void, so SB2 sits in this gap and the footer band stays below it. */
      if (!phone && rects.length && rects.length % 3 === 0 && floor - bottom > 200) band(bottom + 188, floor - 8, "PDHCRSV", 4, 0);
      else band(bottom + 16, floor - 8, phone ? "CHT" : "PDHCRSV", phone ? 2 : 4, 0);
    }
    if (!arcade) tails();
    else rows = [];
    lab = phone
      ? [[8, 156, "REV A", -90], [W - 8, 156, "JADE \u00b7 5V", 90], [8, 248, "KP-0001", -90]]
      : [[10, 102, "KP-0001", -90], [10, (H * 0.52) | 0, "REV A", -90], [W - 10, 118, "JADE \u00b7 5V", 90]];
    for (i = 0; i < lab.length; i++) if (!hit(lab[i][0] - 6, lab[i][1] - 52, 12, 60, blocks)) silk(lab[i][2], lab[i][0], lab[i][1], lab[i][3]);
  }

  /* ---------- v2: the whole page is the board. Seeded per width, so a resize redraws the same board.
     Title = chip U1, filter pads = connectors, cards = chips with fanouts, the rest = trace field + parts. ---------- */
  var T, T2, TZ, ug, k0, ob, U, rnd, fanRecs, FD, near = null, SBJ, F10;
  function seed(s) {
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rint(a, b) { return a + ((rnd() * (b - a + 1)) | 0); }
  function tb(n) {
    var r = document.createRange(); r.selectNodeContents(n);
    var b = r.getBoundingClientRect();
    return b.width ? { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height } : null;
  }
  function tbs(sel, pad, out) {
    var ns = document.querySelectorAll(sel), i, b;
    for (i = 0; i < ns.length; i++) if ((b = tb(ns[i]))) out.push(grow(b, pad));
    return out;
  }
  function grow(b, p, q) { q = q == null ? p : q; return { x: b.x - p, y: b.y - q, w: b.w + 2 * p, h: b.h + 2 * q }; }
  function free(x, y, w, h) { return x >= 4 && y >= 4 && x + w <= W - 4 && y + h <= H - 4 && !hit(x, y, w, h, ob); }
  function u(k, d) { U[k] = (U[k] || "") + d; }
  function circ(k, x, y, r) { u(k, "M" + (x - r) + " " + y + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 " + -2 * r + " 0"); }
  function rc(k, x, y, w, h) { u(k, "M" + (x | 0) + " " + (y | 0) + "h" + (w | 0) + "v" + (h | 0) + "h" + -(w | 0) + "Z"); }
  function lim(side) { return side ? (phone ? W - 26 : busR - 6) : (phone ? 26 : busL + (nBus - 1) * 3 + 6); }

  /* Called from bag(): reserve the title chip and every fanout lane before the part packer runs. */
  function prep() {
    rnd = seed(W * 7919 + 17);
    k0 = blocks.length;
    fanRecs = [];
    var h1 = document.querySelector("h1"), act = document.querySelector(".kact"), i, r, b, s;
    T = T2 = 0; TZ = [];
    if (isApp) {
      if ((s = document.querySelector(".ic1")) && (T = box(s)).w) blocks.push(grow(T, 4));
      if ((s = document.querySelector(".ic2")) && (T2 = box(s)).w) blocks.push(grow(T2, 4));
    } else if (h1 && !arcade) {
      b = box(h1);
      var x1 = b.x + b.w, y1 = b.y + b.h, parts = [act, document.querySelector(".hs-t") || document.querySelector(".pitchrow"), document.querySelector(".ktip")];
      for (i = 0; i < parts.length; i++) {
        if (!parts[i]) continue;
        s = i ? tb(parts[i]) : box(parts[i]);
        if (!s) continue;
        if (i === 1) s.w = Math.max(s.w, Math.min(560, W - 2 * b.x));
        x1 = Math.max(x1, s.x + s.w); y1 = Math.max(y1, s.y + s.h);
      }
      var px = phone ? 4 : 22;
      T = { x: phone ? Math.max(18, b.x - px) : Math.max(lim(0) + 4, b.x - px), y: b.y - 6, w: 0, h: 0 };
      T.w = (phone ? Math.min(W - 18, x1 + px) : Math.min(lim(1) - 4, x1 + px)) - T.x;
      T.h = y1 + 8 - T.y;
      blocks.push(grow(T, 4));
    }

    var sides = [];
    FD = [0, 0];
    if (T) {
      for (i = 0; i < 2; i++) {
        if (!phone && (FD[i] = feedGeo(i))) continue;
        sides.push([T, i, phone ? 0 : (i ? 12 : 10), -1]);
      }
    }
    for (i = 0; !arcade && i < rects.length; i++) {
      r = rects[i];
      var L = 1, R = 1, j;
      for (j = 0; j < rects.length; j++) {
        if (j === i || Math.abs(rects[j].y - r.y) > 10) continue;
        if (rects[j].x < r.x) L = 0; else R = 0;
      }
      if (L) sides.push([r, 0, phone ? 6 : 10, i]);
      if (R) sides.push([r, 1, phone ? 6 : 10, i]);
      if (r.y > (rects[0] ? rects[0].y + 10 : 0)) sides.push([r, 2, phone ? 4 : 6, i]);
    }
    for (i = 0; i < sides.length; i++) lane2(sides[i]);
  }
  function lane2(sd) {
    var r = sd[0], side = sd[1], n = sd[2];
    if (!n) return;
    var hz = side < 2, span = (n - 1) * 9, off = hz ? rint(-1, 1) * Math.min(60, r.h * 0.18) : rint(-1, 1) * Math.min(80, r.w * 0.2);
    var c = (hz ? r.y + r.h / 2 : r.x + r.w / 2) + off, z;
    if (side === 0) z = { x: lim(0), y: c - span / 2 - 6, w: r.x - lim(0), h: span + 12 };
    else if (side === 1) z = { x: r.x + r.w, y: c - span / 2 - 6, w: lim(1) - r.x - r.w, h: span + 12 };
    else z = { x: c - span / 2 - 6, y: r.y - 30, w: span + 12, h: 30 };
    if (side === 1 && sd[3] >= 0 && r.x + r.w < tR - 40) {
      /* Last-row tile 10 feeds SB2: let the fanout run to the sub-board instead of stopping at 84 px. */
      if (sd[3] === rects.length - 1 && tR - (r.x + r.w + 96) >= 140) z.w = Math.min(z.w, 94);
      else z.w = Math.min(z.w, 84);
    }
    if (z.w < 16 || z.h < 16) return;
    blocks.push(z);
    TZ.push({ r: r, side: side, n: n, c: c, z: z, id: sd[3] });
  }

  /* CPU power feeds. The six edge-bus lines tap off at 45 deg, run level into the hero chip and fan out to its pins.
     Geometry: row r (0 = top) joins bus line (left 5 - r, right r), so the bundle bends like a real bus. */
  function feedGeo(s) {
    var cy = (T.y + T.h / 2) | 0, e = s ? ((T.x + T.w) | 0) + 4 : (T.x | 0) - 4, x0, D;
    if (s) { x0 = busR + 6; D = Math.min(24, x0 - e - 34); }
    else { x0 = busL + 6; D = Math.min(24, e - x0 - 15 - 34); }
    if (D < 10) return 0;
    var xh = s ? x0 - D : x0 + 15 + D, ys = cy - 7 - D;
    if (ys < 100) return 0;
    var z = s ? { x: e, y: ys - 4, w: x0 + 21 - e, h: cy + 30 - ys } : { x: x0 - 3, y: ys - 4, w: e - x0 + 3, h: cy + 30 - ys };
    blocks.push(z);
    return { cy: cy, e: e, x0: x0, xh: xh, ys: ys, z: z };
  }
  function feed(s) {
    var f = FD[s], sg = s ? 1 : -1, r, o, y, dg, xj, yy, d, all = "", k, pts, xa, q = RB && f.ys + 20 < RB.y ? RB : 0;
    for (r = 0; r < 6; r++) {
      o = f.cy + 9 * r - 22; y = f.cy + 3 * r - 7; dg = Math.abs(6 * r - 15);
      xj = s ? f.x0 + 3 * r : f.x0 + 3 * (5 - r);
      pts = [[f.e, o], [f.e + sg * 4, o], [f.e + sg * (4 + dg), y], [f.xh, y], [xj, f.ys]];
      d = "";
      for (k = 0; k < pts.length; k++) d += (k ? "L" : "M") + pts[k][0] + " " + pts[k][1];
      all += d;
      rc("rpad", f.e - 1, o - 1, 3, 3);
      FP[s][r] = { p: pts, x: xj };
      if (q) {
        /* On down the side bus, then along the rail band toward the middle (same lines as the drawn bundle). */
        yy = q.y + 3 * Math.min(r, q.n - 1) + (s ? q.ch : 0);
        d += "L" + xj + " " + yy;
        if (r < q.n) {
          xa = busL + ((busR - busL) >> 1);
          d += "L" + (s ? xa : xa - q.ch) + " " + yy + (!s && q.ch ? "L" + xa + " " + (yy + q.ch) : "");
        }
        PG.t.push(d);
      }
    }
    A("feed", all);
    var run = Math.abs(f.e - f.xh) - 19;
    if (run > 44) silk(s ? "I/O" : "PWR", s ? f.xh - 28 : f.xh + 10, f.cy + 26, 0);
  }

  function obstacles() {
    ob = blocks.slice(k0);
    var i, n;
    for (i = 0; i < rects.length; i++) ob.push(grow(rects[i], 12, 8));
    var p = document.querySelector(".prompt");
    if (p && (n = tb(p))) ob.push(grow(n, 6));
    ["ckrow", "kpbox", "clock", "probe", "bus"].forEach(function (c) {
      var e = document.querySelector("." + c);
      if (e && e.getBoundingClientRect().width) ob.push(grow(box(e), 6));
    });
    var pads = document.querySelectorAll(".pad");
    for (i = 0; i < pads.length; i++) ob.push(grow(box(pads[i]), 8));
    tbs(".foot p, .foot cite, .foot-meta a, .foot-legal span, .foot-legal a", 6, ob);
    n = document.querySelector(".labs-projects");
    if (n && n.getBoundingClientRect().width) ob.push(grow(box(n), 8, 6));
    if (arcade) {
      n = document.querySelectorAll(".ic1, .ic2, .keys, .game-label");
      for (i = 0; i < n.length; i++) if (n[i].offsetWidth) ob.push(grow(box(n[i]), 8, 6));
    }
    if (isApp) {
      tbs(APPQ, 6, ob);
      tbs(".frame,.gallery > figure", 8, ob);
    }
    var lines = document.querySelectorAll(".foot-top, .foot-legal");
    for (i = 0; i < lines.length; i++) { n = box(lines[i]); ob.push({ x: n.x, y: n.y - 3, w: n.w, h: 6 }); }
  }

  /* c is the lit card column (0 left, 1 right, 2 centre, 3 whole path). Centre lights both halves. */
  function mzGlow() {
    var c = pwAct.length ? (pwCard >= 0 && PC && PC[pwCard] >= 0 ? PC[pwCard] : 3) : -1, i;
    if (!mz) return;
    for (i = 0; i < mz.length; i++) if (mz[i]) mz[i].classList.toggle("on", c > 1 || c === i);
  }
  /* Mid strip: sparse, dim background parts. Centre spine stays clear. */
  function midZone() {
    var e = document.querySelector(".bus"), b, d, i, j, x, y, m, a, c, k, n, r, g, dx, y0, pd = "", vd = "";
    if (!e || (b = box(e)).h < 24) return;
    m = W >> 1;
    blocks.push({ x: m - 14, y: b.y | 0, w: 28, h: (b.h | 0) + 20 });
    d = ["", ""];
    a = document.querySelectorAll(".pad");
    for (i = 0; i < a.length; i++) {
      c = box(a[i]); n = (c.y + c.h + 8) | 0; y0 = (b.y + (phone ? 18 : 30)) | 0;
      for (r = 0; r < (phone ? 1 : 2); r++) {
        y = y0 + r * 32;
        for (x = (c.x + 12) | 0; x + 16 < c.x + c.w; x += phone ? 44 : 50) {
          if (hit(x, y, 16, 10, blocks)) continue;
          g = x < m ? 0 : 1;
          dx = (x >> 4) & 1 ? 4 : -4;
          if (!r) d[g] += "M" + (x + 3) + " " + n + "V" + (y - 5) + "l" + dx + " 5V" + y;
          k = (r + i + (x >> 5)) & 7;
          if (k === 3) {
            for (j = 0; j < 4; j++) vd += "M" + (x + (j & 1) * 6) + " " + (y + (j >> 1) * 6) + "h1.6v1.6h-1.6Z";
          } else if (k !== 1 && k !== 5) {
            pd += "M" + x + " " + y + "h3v5h-3Zm8 0h3v5h-3Z";
          }
          blocks.push({ x: x - 1, y: y - 1, w: 20, h: 14 });
        }
      }
    }
    for (i = 1; i < rects.length; i++) {
      a = rects[i - 1]; c = rects[i];
      if (Math.abs(a.y - c.y) > 8 || a.y - rects[0].y > 8) continue;
      x = (c.x - a.x - a.w) | 0;
      if (x < 14 || x > 72) continue;
      n = (a.y + 8) | 0; y = (a.y + a.h - 8) | 0; j = (a.x + a.w + 5) | 0; k = (c.x - 7) | 0;
      if (j < m + 16 && k > m - 16) continue;
      d[j < m ? 0 : 1] += "M" + j + " " + n + "V" + y;
    }
    mz = [0, 0];
    a = E("g", 0, "mb-mz");
    if (pd) E("path", { d: pd }, "mz-p", a);
    if (vd) E("path", { d: vd }, "mz-v", a);
    for (i = 0; i < 2; i++) if (d[i]) mz[i] = E("path", { d: d[i] }, "mb-cu mb-mid");
    mzGlow();
  }
  function under() {
    U = {};
    PG = { t: [], c: "" };
    FP = [[], []]; SB = []; FN = []; F10 = [];
    obstacles();
    var defs = E("defs", 0, 0, ug), i, t;
    if (T) chip(T, defs);
    if (!arcade) for (i = 0; i < rects.length; i++) legs(rects[i], 10, 3);
    else if (T2) {
      u("chipd", "M" + ((T2.x + 8) | 0) + " " + (T2.y | 0) + "H" + ((T2.x + T2.w) | 0) + "V" + ((T2.y + T2.h) | 0) + "H" + (T2.x | 0) + "V" + ((T2.y + 8) | 0) + "Z");
    }
    pads();
    if (T && FD[0]) feed(0);
    if (T && FD[1]) feed(1);
    if (!arcade) for (i = 0; i < TZ.length; i++) fan(TZ[i]);
    for (i = 0; i < TZ.length; i++) ob.push(TZ[i].z);
    for (i = 0; i < rects.length; i++) grad(defs, i, rects[i]);
    voids();
    sprinkle();
    field();
    midZone();
    var order = ["fld", "fldp", "sub", "fan", "leg", "chipd", "chip", "ring", "rpad", "v4"];
    for (i = 0; i < order.length; i++) {
      t = order[i];
      if (U[t]) E("path", { d: U[t] }, "mb-" + t, ug);
    }
    sbJoin();
  }
  function grad(defs, id, r) {
    var g = E("radialGradient", { id: "mbg" + id, gradientUnits: "userSpaceOnUse", cx: (r.x + r.w / 2) | 0, cy: (r.y + r.h / 2) | 0, r: (Math.max(r.w, r.h) * 0.85) | 0 }, 0, defs);
    E("stop", { offset: "0.45", "stop-color": "#c9ffe9" }, 0, g);
    E("stop", { offset: "0.7", "stop-color": "#3fe0a4" }, 0, g);
    E("stop", { offset: "1", "stop-color": "#00a86b", "stop-opacity": "0.15" }, 0, g);
  }
  function legs(r, p, L) {
    var d = "", x, y, x0 = r.x | 0, y0 = r.y | 0, x1 = (r.x + r.w) | 0, y1 = (r.y + r.h) | 0;
    for (x = x0 + 12; x <= x1 - 12; x += p) d += "M" + x + " " + (y0 - 1) + "v" + -L + "M" + x + " " + (y1 + 1) + "v" + L;
    for (y = y0 + 12; y <= y1 - 12; y += p) d += "M" + (x0 - 1) + " " + y + "h" + -L + "M" + (x1 + 1) + " " + y + "h" + L;
    u("leg", d);
  }
  function chip(t, defs) {
    var x = t.x | 0, y = t.y | 0, w = t.w | 0, h = t.h | 0;
    PG.c = "M" + (x + 10) + " " + y + "H" + (x + w) + "V" + (y + h) + "H" + x + "V" + (y + 10) + "Z";
    u("chip", PG.c);
    u("chipd", "M" + (x + 14) + " " + (y + 4) + "H" + (x + w - 4) + "V" + (y + h - 4) + "H" + (x + 4) + "V" + (y + 14) + "Z");
    legs(t, phone ? 12 : 10, 4);
    circ("ring", x + 8, y + h - 9, 2);
    silk("U1", x + 14, y + h - 7, 0);
    if (!phone) silk("KP-APPS · CPU", x + w - 98, y + h - 7, 0);
    grad(defs, "t", t);
  }
  function pads() {
    var ps = document.querySelectorAll(".pad"), i, b, x, m, k, ds, yb, yt, N = ["ALL", "OSS", "MKT", "SOON"];
    for (i = 0; i < ps.length; i++) {
      b = box(ps[i]);
      rc("chipd", b.x - 4, b.y - 4, b.w + 8, b.h + 8);
      yt = (b.y - 9) | 0;
      for (x = (b.x + 10) | 0; x < b.x + b.w - 8; x += phone ? 10 : 9) { rc("rpad", x, yt, 3, 5); rc("rpad", x, (b.y + b.h + 5) | 0, 3, 5); }
      if (!phone) silk("IC" + (i + 1) + " \u00b7 KP-" + (N[i] || "IC"), (b.x + 2) | 0, (b.y - 14) | 0, 0);
      silk("J" + (i + 1) + "\u00b7IN", (b.x + b.w - 34) | 0, (b.y - 14) | 0, 0);
      if (!phone && RB && FD[0] && FD[1] && yt > RB.y + 3 * RB.n + 20) {
        /* Three pins per chip tap the rail band from above. */
        k = (b.w / 18) | 0; ds = "";
        for (m = -1; m < 2; m++) {
          x = ((b.x + 10) | 0) + 9 * (k + m) + 1;
          yb = RB.y + 3 * (RB.n - 1) + (x > busL + ((busR - busL) >> 1) ? RB.ch : 0);
          ds += "M" + x + " " + yb + "V" + yt;
          rc("rpad", x - 1, yb - 1, 3, 3);
        }
        A("feed", ds);
        SB[i] = { t: yt, x: ds.match(/M\d+/g).map(function (m) { return +m.slice(1); }) };
      }
    }
  }

  /* Fanout: pins spread along a chip side, converge to a 4 px bus, run out, then turn 45 deg into the board. */
  function fan(f) {
    var r = f.r, side = f.side, n = f.n, hz = side < 2, sg = side === 0 || side === 2 ? -1 : 1;
    var e = side === 0 ? r.x - 4 : side === 1 ? r.x + r.w + 4 : r.y - 4;
    var reach = hz ? Math.abs((side ? f.z.x + f.z.w : f.z.x) - e) - 2 : f.z.h - 4;
    var dmax = (n - 1) * 2.5;
    if (reach < dmax + 12) return;
    var turn = hz && reach > (n - 1) * 4 + dmax + 20 ? (rnd() < 0.5 ? -1 : 1) : 0, vlen = 0, endY = 0;
    if (turn) {
      vlen = rint(40, phone ? 70 : 140);
      var vx = e + sg * (reach - (n - 1) * 4), bx = sg > 0 ? vx - 2 : vx - (n - 1) * 4 - 2;
      var by = turn > 0 ? f.z.y + f.z.h : f.z.y - vlen;
      if (!free(bx, by, (n - 1) * 4 + 4, vlen)) turn = 0;
      else { ob.push({ x: bx - 2, y: by - 2, w: (n - 1) * 4 + 8, h: vlen + 6 }); endY = turn > 0 ? by + vlen - 4 : by + 4; }
    }
    var list = [], all = "", i, o, t, dg, P = 9, q = 4, pts, k, m = 8, d, col = f.id >= 0 && hz && !phone && (side === 0 || r.x + r.w >= tR - 40), fp = [];
    if (col) turn = 0;
    if (f.id === rects.length - 1 && side === 1 && tR - (r.x + r.w + 96) >= 140) turn = 0;
    for (i = 0; i < n; i++) {
      o = (i - (n - 1) / 2) * P; t = (i - (n - 1) / 2) * q; dg = Math.abs(o - t);
      pts = [];
      if (hz) {
        pts.push([e, f.c + o], [e + sg * 4, f.c + o], [e + sg * (4 + dg), f.c + t]);
        if (turn) {
          k = turn > 0 ? n - 1 - i : i;
          var xe = e + sg * (reach - k * q);
          pts.push([xe - sg * m, f.c + t], [xe, f.c + t + turn * m], [xe, endY - turn * k * 2]);
        } else pts.push([e + sg * reach, f.c + t]);
      } else {
        pts.push([f.c + o, e], [f.c + o, e - 4], [f.c + t, e - 4 - dg], [f.c + t, e - reach]);
      }
      d = "";
      for (k = 0; k < pts.length; k++) d += (k ? "L" : "M") + (pts[k][0] | 0) + " " + (pts[k][1] | 0);
      all += d;
      if (col) fp.push(pts);
      var end = pts[pts.length - 1];
      if (f.id === rects.length - 1 && side === 1) F10.push([end[0] | 0, end[1] | 0]);
      if (i % 2 === 0) rc("fldp", end[0] - 1, end[1] - 1, 3, 3);
      pts.reverse();
      d = "";
      for (k = 0; k < pts.length; k++) d += (k ? "L" : "M") + (pts[k][0] | 0) + " " + (pts[k][1] | 0);
      list.push(d);
    }
    u("fan", all);
    if (col) FN[f.id] = { s: side, n: n, p: fp };
    var lit = E("path", { d: all, stroke: "url(#mbg" + (f.id < 0 ? "t" : f.id) + ")" }, "mb-lit", live);
    var key = f.id < 0 ? "t" : f.id, fr = fanRecs[key] || (fanRecs[key] = { r: r, lit: [], list: [], li: f.id < 0 ? null : tiles[f.id] });
    fr.lit.push(lit);
    fr.list = fr.list.concat(list);
  }

  /* SB2 storage bay: keep the native frame and publish the interior for the live telemetry canvas. */
  function sbHide() {
    window.__kpSb2 = null;
    document.dispatchEvent(new CustomEvent("kp:sb2", { detail: null }));
  }
  function sbGo() {
    if (!window.__kpSb2) sbHide();
  }
  function sb2(x, y, w, h) {
    var rec = { x: x, y: y, w: w, h: h, hx: x + w - 44, hy: y + 34, n: Math.max(4, ((h - 70) / 10) | 0) };
    window.__kpSb2 = rec;
    document.dispatchEvent(new CustomEvent("kp:sb2", { detail: rec }));
  }
  /* Big empty board regions (right of a short last row): a sub-board with a pin header and vias. */
  function voids() {
    window.__kpSb2 = null;
    if (phone || !rows.length) return;
    var last = rows[rows.length - 1], ids = last.ids, r = rects[ids[ids.length - 1]];
    var x = r.x + r.w + 96, w = tR - x, y = r.y + 8, h = last.h - 16;
    if (w >= 140 && h >= 120 && free(x, y, w, h)) {
      sub(x, y, w, h, "SB2 \u00b7 STORAGE");
      sbKeep(x, y, w, h, r);
      return;
    }
    /* 12 tiles fill the last row. Keep the storage bay under the tiles. */
    var first = rects[ids[0]], bay = footY, proj = document.querySelector(".labs-projects");
    if (proj && box(proj).w) bay = Math.min(bay, box(proj).y);
    x = first.x;
    w = r.x + r.w - first.x;
    y = last.y + last.h + 28;
    h = Math.min(156, bay - 40 - y);
    if (w < 140 || h < 120 || !free(x, y, w, h)) return;
    sub(x, y, w, h, "SB2 \u00b7 STORAGE");
    sbKeepBelow(x, y, w, h);
  }
  /* Footer horizontal bus above .foot, same geometry as the last scene() band. */
  function footBus() {
    var bottom = 0, i, y0, y1, lines, ch, wire;
    for (i = 0; i < rects.length; i++) bottom = Math.max(bottom, rects[i].y + rects[i].h);
    if (footY - bottom <= 30) return 0;
    y0 = bottom + 16; y1 = footY - 8;
    lines = y1 - y0 >= 48 ? 6 : 4;
    ch = y1 - y0 >= 42 ? 8 : 0;
    wire = (lines - 1) * 3 + ch + 4;
    return { y: (y1 - wire) | 0, n: lines, ch: ch };
  }
  function busY(fb, x, lane) {
    var mid = busL + ((busR - busL) >> 1), y = fb.y + (lane % fb.n) * 3;
    if (fb.ch && x > mid) y += fb.ch;
    return y | 0;
  }
  function topRail(sb) {
    var prev = rows.length > 1 ? rows[rows.length - 2] : 0;
    var y = prev && prev.wire ? prev.wire : ((sb.y - 18) | 0);
    if (y > sb.y - 8) y = (sb.y - 12) | 0;
    return y | 0;
  }
  function sbKeep(x, y, w, h, tile) {
    var rail = topRail({ y: y }), fb = footBus(), x1 = x + w, y1 = y + h;
    ob.push({ x: tile.x + tile.w + 2, y: y + 16, w: Math.max(8, x - tile.x - tile.w - 2), h: Math.max(8, h - 32) });
    ob.push({ x: x + 20, y: rail - 4, w: Math.max(8, w - 40), h: Math.max(8, y - rail + 6) });
    ob.push({ x: x1, y: y + 20, w: Math.max(8, busR + 18 - x1), h: Math.max(8, h - 40) });
    if (fb) ob.push({ x: x + 24, y: y1, w: Math.max(8, w - 48), h: Math.max(8, fb.y + fb.ch + 16 - y1) });
  }
  function sbKeepBelow(x, y, w, h) {
    var fb = footBus(), x1 = x + w, y1 = y + h;
    ob.push({ x: x + 16, y: y - 22, w: Math.max(8, w - 32), h: 24 });
    ob.push({ x: x1, y: y + 16, w: Math.max(8, busR + 18 - x1), h: Math.max(8, h - 32) });
    ob.push({ x: Math.max(4, x - 28), y: y + 16, w: 24, h: Math.max(8, h - 32) });
    if (fb) ob.push({ x: x + 24, y: y1, w: Math.max(8, w - 48), h: Math.max(8, fb.y + fb.ch + 16 - y1) });
  }
  function jogH(x0, y0, x1, y1) {
    var sg = x1 >= x0 ? 1 : -1, ch = Math.abs(y1 - y0), span = Math.abs(x1 - x0), join;
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    if (ch < 1) return "M" + x0 + " " + y0 + "H" + x1;
    if (span < ch + 10) return "M" + x0 + " " + y0 + "L" + x1 + " " + y1;
    join = x1 - sg * (ch + 6);
    if (sg > 0 ? join < x0 + 4 : join > x0 - 4) join = x0 + sg * 4;
    return "M" + x0 + " " + y0 + "H" + join + "L" + (join + sg * ch) + " " + y1 + "H" + x1;
  }
  function sbTrace(d, dim, side) {
    E("path", { d: d, "data-side": side }, dim ? "sb-tr dim" : "sb-tr", SBJ);
  }
  function sbPad(x, y, side) {
    E("rect", { x: ((x | 0) - 2.5), y: ((y | 0) - 2.5), width: 5, height: 5, "data-side": side }, "sb-pad", SBJ);
  }
  function sbVia(x, y, side, rnd) {
    if (rnd) E("circle", { cx: x | 0, cy: y | 0, r: 2.4, "data-side": side }, "sb-via rnd", SBJ);
    else E("rect", { x: ((x | 0) - 2.5), y: ((y | 0) - 2.5), width: 5, height: 5, "data-side": side }, "sb-via", SBJ);
  }
  function sbPulse(d, i, cu, side) {
    E("path", { d: d, "data-i": i & 3, "data-side": side }, "sb-pulse" + (cu ? " cu" : ""), live);
  }
  /* Full last row: bond SB2 under the tiles, out to both buses and down to the footer. */
  function sbJoinBelow(sb, last, fb) {
    var i, n, g, lanes, x, y0, y1, x0, x1, d, tile, gap, run, ch, xx;
    n = 6;
    for (i = 0; i < last.ids.length; i++) {
      tile = rects[last.ids[i]];
      if (!tile) continue;
      x0 = (tile.x + tile.w * 0.28) | 0;
      gap = Math.max(28, ((tile.w - 80) / 3) | 0);
      for (g = 0; g < 3; g++) {
        x = (x0 + g * gap) | 0;
        if (x > sb.x + sb.w - 36) x = (sb.x + sb.w - 40) | 0;
        d = "M" + x + " " + ((tile.y + tile.h + 2) | 0) + "V" + (sb.y | 0);
        sbTrace(d, g !== 1, "t");
        sbPad(x, sb.y, "t");
        if (g === 1) sbPulse(d, i, 0, "t");
      }
    }
    x1 = sb.x | 0;
    x0 = (busL + (nBus - 1) * 3) | 0;
    if (x1 - busL >= 16) {
      for (i = 0; i < n; i++) {
        y0 = (sb.y + 28 + i * ((sb.h - 56) / (n - 1))) | 0;
        d = "M" + x0 + " " + y0 + "H" + x1;
        sbTrace(d, i & 1, "l");
        sbPad(x1, y0, "l");
        sbVia(x0, y0, "l");
        if (i % 3 === 0) sbPulse(d, i, i & 1, "l");
      }
    }
    x0 = (sb.x + sb.w) | 0;
    run = Math.max(14, ((busR - x0) * 0.38) | 0);
    ch = 8;
    if (busR - x0 >= 16) {
      for (i = 0; i < n; i++) {
        y0 = (sb.y + 28 + i * ((sb.h - 56) / (n - 1))) | 0;
        y1 = y0 + (i & 1 ? ch : -ch);
        xx = (busR + (i % nBus) * 3) | 0;
        d = "M" + x0 + " " + y0 + "H" + (x0 + run) + "L" + (x0 + run + ch) + " " + y1 + "H" + xx;
        sbTrace(d, i & 1, "r");
        sbPad(x0, y0, "r");
        sbVia(xx, y1, "r");
        if (i % 3 === 1) sbPulse(d, i, i & 1, "r");
      }
    }
    if (fb && fb.y - (sb.y + sb.h) >= 10) {
      lanes = 3;
      gap = Math.max(42, ((sb.w - 140) / 3) | 0);
      y0 = (sb.y + sb.h) | 0;
      for (g = 0; g < 3; g++) {
        x = (sb.x + 64 + g * gap) | 0;
        for (i = 0; i < lanes; i++) {
          xx = x + i * 3;
          y1 = busY(fb, xx, g * lanes + i);
          d = "M" + xx + " " + y0 + "V" + y1;
          sbTrace(d, i !== 1, "b");
          sbPad(xx, y0, "b");
          sbVia(xx, y1, "b");
        }
      }
    }
  }
  /* Bond SB2 into the motherboard on all four sides, using live tile/bus anchors. */
  function sbJoin() {
    var sb = window.__kpSb2, last, id, tile, fb, rail, i, n, g, lanes, x, y, y0, y1, x0, x1, d, mid, gap, run, ch, xx;
    if (phone || !sb || !rows.length || !ug) return;
    last = rows[rows.length - 1];
    id = last.ids[last.ids.length - 1];
    tile = rects[id];
    if (!tile) return;
    SBJ = E("g", { "data-sb2-join": "4" }, "mb-sb2j", ug);
    fb = footBus();
    rail = topRail(sb);

    if (sb.y >= tile.y + tile.h - 2) {
      sbJoinBelow(sb, last, fb);
      return;
    }

    /* Left: continue tile 10's chamfered fanout into SB2 bond pads. */
    x1 = sb.x | 0;
    if (F10 && F10.length) {
      for (i = 0; i < F10.length; i++) {
        x0 = F10[i][0]; y0 = F10[i][1];
        y1 = Math.max((sb.y + 22) | 0, Math.min((sb.y + sb.h - 22) | 0, y0));
        d = jogH(x0 - 1, y0, x1 + 1, y1);
        sbTrace(d, i & 1, "l");
        sbVia(x0, y0, "l");
        sbPad(x1, y1, "l");
        if (i % 3 === 0) sbPulse(d, i, i & 1, "l");
      }
    } else {
      n = 8;
      x0 = (tile.x + tile.w + 4) | 0;
      mid = tile.y + tile.h / 2;
      if (x1 - x0 >= 8) {
        for (i = 0; i < n; i++) {
          y0 = (mid + (i - (n - 1) / 2) * 9) | 0;
          y1 = Math.max((sb.y + 22) | 0, Math.min((sb.y + sb.h - 22) | 0, y0));
          d = jogH(x0, y0, x1, y1);
          sbTrace(d, i & 1, "l");
          sbPad(x1, y1, "l");
          if (i % 3 === 0) sbPulse(d, i, i & 1, "l");
        }
      }
    }

    /* Top: grouped parallel lanes from the rail above SB2 into the top border. */
    lanes = 3;
    gap = Math.max(42, ((sb.w - 120) / 3) | 0);
    if (sb.y - rail >= 8) {
      for (g = 0; g < 3; g++) {
        x = (sb.x + 52 + g * gap) | 0;
        if (x + 8 > sb.x + sb.w - 28) x = (sb.x + sb.w - 40) | 0;
        sbTrace("M" + x + " " + rail + "H" + (x + 6), 0, "t");
        for (i = 0; i < lanes; i++) {
          xx = x + i * 3;
          d = "M" + xx + " " + rail + "V" + (sb.y | 0);
          sbTrace(d, 0, "t");
          sbVia(xx, rail, "t");
          sbPad(xx, sb.y, "t");
          if (i === 1) sbPulse(d, g, 0, "t");
        }
      }
    }

    /* Right: J9-aligned lanes out to the right vertical bus trunk. */
    n = 8;
    x0 = (sb.x + sb.w) | 0;
    x1 = (busR + (nBus - 1) * 3) | 0;
    run = Math.max(14, ((busR - x0) * 0.38) | 0);
    ch = 8;
    if (busR - x0 >= 16) {
      for (i = 0; i < n; i++) {
        y0 = (sb.hy + (((sb.n - 1) * i / (n - 1)) | 0) * 10) | 0;
        y0 = Math.max((sb.y + 28) | 0, Math.min((sb.y + sb.h - 28) | 0, y0));
        y1 = y0 + (i & 1 ? ch : -ch);
        xx = (busR + (i % nBus) * 3) | 0;
        d = "M" + x0 + " " + y0 + "H" + (x0 + run) + "L" + (x0 + run + ch) + " " + y1 + "H" + xx + "V" + (y1 + (i & 1 ? 10 : -10));
        sbTrace(d, i & 1, "r");
        sbPad(x0, y0, "r");
        sbVia(xx, y1, "r");
        if (i % 3 === 1) sbPulse(d, i, i & 1, "r");
      }
    }

    /* Bottom: grouped vertical lanes into the footer trunk. */
    if (fb && fb.y - (sb.y + sb.h) >= 10) {
      lanes = 3;
      gap = Math.max(42, ((sb.w - 140) / 3) | 0);
      y0 = (sb.y + sb.h) | 0;
      for (g = 0; g < 3; g++) {
        x = (sb.x + 64 + g * gap) | 0;
        if (x + 8 > sb.x + sb.w - 36) x = (sb.x + sb.w - 48) | 0;
        for (i = 0; i < lanes; i++) {
          xx = x + i * 3;
          y1 = busY(fb, xx, g * lanes + i);
          d = "M" + xx + " " + y0 + "V" + y1;
          sbTrace(d, i !== 1, "b");
          sbPad(xx, y0, "b");
          sbVia(xx, y1, "b");
          if (i === 1) sbPulse(d, g, 1, "b");
        }
      }
    }
  }
  function sub(x, y, w, h, label) {
    x |= 0; y |= 0; w |= 0; h |= 0;
    rc("sub", x, y, w, h);
    rc("sub", x + 4, y + 4, w - 8, h - 8);
    hole(x + 4, y + 4); hole(x + w - 18, y + 4); hole(x + 4, y + h - 18); hole(x + w - 18, y + h - 18);
    silk(label, x + 24, y + 15, 0);
    ob.push({ x: x - 4, y: y - 4, w: w + 8, h: h + 8 });
    header(x + w - 44, y + 34, Math.max(4, ((h - 70) / 10) | 0), "J9");
    via4(x + 30, y + h - 62, "V1");
    if (w > 220) via4(x + 98, y + h - 62, "V2");
    smd(x + 140, y + 30, "R14"); smd(x + 140, y + 50, "C22"); smd(x + 170, y + 30, "R15");
    sb2(x, y, w, h);
  }
  function hole(x, y) { rc("sub", x, y, 14, 14); circ("ring", x + 7, y + 7, 4); }
  function roundPart(cx, cy, r, label) {
    rc("sub", cx - r - 6, cy - r - 6, 2 * r + 12, 2 * r + 12);
    circ("ring", cx, cy, r); circ("ring", cx, cy, r * 0.55); circ("rpad", cx, cy, 2);
    silk(label, cx - r - 4, cy + r + 18, 0);
  }
  function header(x, y, n, label) {
    var i;
    rc("sub", x - 6, y - 6, 26, n * 10 + 2);
    for (i = 0; i < n; i++) { circ("rpad", x + 2, y + i * 10, 2.2); circ("ring", x + 12, y + i * 10, 2.6); }
    silk(label, x - 4, y + n * 10 + 10, 0);
  }
  function via4(x, y, label) {
    for (var i = 0; i < 16; i++) circ("ring", x + (i % 4) * 7, y + ((i / 4) | 0) * 7, 1.6);
    if (label) silk(label, x - 2, y + 36, 0);
  }
  function smd(x, y, label) {
    rc("v4", x, y, 5, 7); rc("v4", x + 9, y, 5, 7);
    silk(label, x - 1, y + 17, 0);
  }

  /* Small parts dropped into whatever board is left: vias, mounting holes, pin headers, SMD pairs, round parts. */
  function sprinkle() {
    var kinds = phone ? [["v", 26, 34, 3], ["h", 16, 16, 3], ["s", 24, 22, 5]]
      : [["P", 30, 140, 2], ["o", 54, 70, 2], ["v", 28, 38, 7], ["h", 16, 16, 6], ["s", 24, 22, 14]];
    var i, j, k, x, y, w, h, tries, got;
    for (i = 0; i < kinds.length; i++) {
      k = kinds[i]; w = k[1]; h = k[2];
      for (got = 0, tries = 0; got < k[3] && tries < 160; tries++) {
        x = rint(8, W - w - 8); y = rint(30, H - h - 30);
        if (!free(x - 6, y - 6, w + 12, h + 12)) continue;
        if (k[0] === "P") header(x + 6, y + 6, ((h - 16) / 10) | 0, "J" + rint(10, 19));
        else if (k[0] === "o") roundPart(x + 27, y + 27, 18, "Y" + rint(3, 6));
        else if (k[0] === "v") via4(x + 2, y + 2, 0);
        else if (k[0] === "h") hole(x + 1, y + 1);
        else smd(x + 4, y + 2, (rnd() < 0.5 ? "R" : "C") + rint(20, 88));
        ob.push({ x: x - 4, y: y - 4, w: w + 8, h: h + 8 });
        got++;
        j = 0;
      }
    }
  }

  /* Faint trace field: vertical bundles in every free column, with 45 deg jogs; grey-blue, under everything. */
  function field() {
    var step = phone ? 30 : 22, x, n, xs, bw;
    for (x = 6; x < W - 10; x += step) {
      if (rnd() < (phone ? 0.35 : 0.18)) continue;
      n = rint(2, phone ? 3 : 5); bw = (n - 1) * 4; xs = x + rint(0, 5);
      runs(xs, n, bw);
    }
  }
  function runs(xs, n, bw) {
    var cut = [], i, a, b, y = 10, iv = [], o;
    for (i = 0; i < ob.length; i++) {
      o = ob[i];
      if (xs - 3 < o.x + o.w && xs + bw + 3 > o.x) cut.push([o.y, o.y + o.h]);
    }
    cut.sort(function (p, q) { return p[0] - q[0]; });
    for (i = 0; i < cut.length; i++) {
      if (cut[i][0] > y) iv.push([y, cut[i][0]]);
      if (cut[i][1] > y) y = cut[i][1];
    }
    if (H - 10 > y) iv.push([y, H - 10]);
    for (i = 0; i < iv.length; i++) {
      a = iv[i][0] + 6; b = iv[i][1] - 6;
      if (b - a < 40) continue;
      var j = 0, dx = 0, d = "", k, x;
      if (b - a > 160 && rnd() < 0.55) {
        j = (a + (b - a) * (0.3 + rnd() * 0.4)) | 0;
        dx = (rnd() < 0.5 ? -1 : 1) * rint(2, 6) * 4;
        var nx = Math.min(xs, xs + dx);
        if (!free(nx - 3, j, bw + Math.abs(dx) + 6, b - j)) j = 0;
      }
      for (k = 0; k < n; k++) {
        x = xs + k * 4;
        d += j ? "M" + x + " " + (a | 0) + "V" + j + "l" + dx + " " + Math.abs(dx) + "V" + (b | 0) : "M" + x + " " + (a | 0) + "V" + (b | 0);
        if (!(k & 1)) { rc("fldp", x - 1, a - 3, 3, 3); rc("fldp", x + (j ? dx : 0) - 1, b, 3, 3); }
      }
      u("fld", d);
    }
  }

  /* Pointer: the chip nearest the cursor powers its fanouts and current runs into it. */
  function nearest(px, py) {
    var best = null, bd = 120, k, f, r, dx, dy, dd;
    for (k in fanRecs) {
      f = fanRecs[k]; r = f.r;
      dx = Math.max(r.x - px, 0, px - r.x - r.w); dy = Math.max(r.y - py, 0, py - r.y - r.h);
      dd = Math.sqrt(dx * dx + dy * dy);
      if (dd < bd) { bd = dd; best = f; }
    }
    if (best === near) return;
    if (near) near.lit.forEach(function (n) { n.classList.remove("near"); });
    near = best;
    if (!near) return;
    near.lit.forEach(function (n) { n.classList.add("near"); });
  }

  /* The connected power path. Every lit wire is a route from a CPU pin to its target, so the dashes run on
     unbroken. Cards in the left/right column are fed up their own side bus, the middle column straight up the
     centre; the stat chips tap the rail from the same side. A few small canvases (top circuit plus strips down
     the left, centre and right) are laid over the board, so the big SVG never animates. */
  function pwBox(P, bb) {
    for (var i = 0; i < P.length; i++) { bb[0] = Math.min(bb[0], P[i][0]); bb[1] = Math.min(bb[1], P[i][1]); bb[2] = Math.max(bb[2], P[i][0]); bb[3] = Math.max(bb[3], P[i][1]); }
  }
  function pwAdd(i, rs, bb) {
    var d = "", k, j;
    for (j = 0; j < rs.length; j++) { pwBox(rs[j], bb); for (k = 0; k < rs[j].length; k++) d += (k ? "L" : "M") + (rs[j][k][0] | 0) + " " + (rs[j][k][1] | 0); }
    if (d) pwG[i] = { p: new Path2D(d), b: bb };
  }
  function pwBuild() {
    var i, j, m, c, cfg, s, x, y, yt, P, rs, bb, q = RQ(), pb = document.querySelector(".pads"), y1, mx = 1e9, xr = 0, r, f, row, ln, L, xa = busL + ((busR - busL) >> 1), xm = W / 2, yl, yr, ch, Tb, n, mm;
    if (!pwCans || !PG || !T) return;
    pwG = []; PC = [];
    Tb = T.y + T.h + 4;
    pwG[0] = { p: new Path2D(PG.c), b: [T.x - 10, T.y - 10, T.x + T.w + 10, T.y + T.h + 10] };
    if (q) {
      ch = q.ch; n = q.n - 1; yl = q.y + 3 * n; yr = yl + ch;
      pwG[1] = PG.t.length ? { p: new Path2D(PG.t.join("")), b: [0, T.y, W, yr + 2] } : 0;
      for (c = 0; c < 4; c++) for (i = 0; i < 4; i++) {
        if (!SB[i]) continue;
        rs = []; bb = [1e9, 1e9, 0, 0];
        for (m = 0; m < 3; m++) {
          x = SB[i].x[m]; yt = SB[i].t;
          s = c < 2 ? c : c === 3 ? (x < xa ? 0 : 1) : 2;
          if (s < 2) { if (!FP[s][n]) continue; P = FP[s][n].p.concat([[FP[s][n].x, s ? yr : yl]]); }
          else P = [[xm, Tb], [xm, yr]];
          if (s === 0) { if (x <= xa - ch) P.push([x, yl]); else P.push([xa - ch, yl], [xa, yr], [x, yr]); }
          else if (x >= xa) P.push([x, yr]); else P.push([xa, yr], [xa - ch, yl], [x, yl]);
          P.push([x, yt]);
          rs.push(P);
        }
        pwAdd(2 + c * 4 + i, rs, bb);
      }
    }
    for (i = 0; i < rects.length; i++) {
      r = rects[i]; mx = Math.min(mx, r.x); xr = Math.max(xr, r.x + r.w);
      c = Math.abs(r.x + r.w / 2 - xm) < r.w * 0.35 ? 2 : r.x + r.w / 2 < xm ? 0 : 1;
      PC[i] = c; rs = []; bb = [1e9, 1e9, 0, 0];
      if (c === 2) {
        if (r.y < rects[0].y + 10) rs.push([[xm, Tb], [xm, r.y - 4]]);
        else {
          /* Lower rows: round the cards above through the gutter on their right, back to the middle. */
          mm = mm || r;
          x = r.x + r.w + (rects.length > 1 ? (rects[1].x - rects[0].x - rects[0].w) / 2 : 8);
          rs.push([[xm, Tb], [xm, rects[0].y - 12], [x, rects[0].y - 12], [x, r.y - 9], [xm, r.y - 9], [xm, r.y - 4]]);
        }
      }
      else if ((f = FN[i]) && f.s === c && FP[c].length > 5) {
        for (j = 0; j < f.n; j++) {
          row = FP[c][(j * 6 / f.n) | 0]; ln = f.p[j];
          rs.push(row.p.concat([[row.x, ln[ln.length - 1][1]]], ln.slice().reverse()));
        }
      }
      pwAdd(18 + i, rs, bb);
    }
    y1 = (pb ? box(pb).y + 6 : T.y + T.h + 20) | 0;
    L = Math.max(0, T.y - 20) | 0;
    pwDpr = Math.min(2, devicePixelRatio || 1, Math.max(1, 3000 / W));
    pwR = [[0, L, W, y1 - L], [0, y1, mx + 6, H - y1], mm ? [mm.x - 4, y1, mm.w + 40, H - y1] : [xm - 12, y1, 24, H - y1], [xr - 6, y1, W - xr + 6, H - y1]];
    for (i = 0; i < 4; i++) {
      r = pwR[i]; c = pwCans[i];
      if (i && !rects.length) r[2] = 0;
      /* Phone cards already reach the right gutter, so a +40 glow pad used to push the middle canvas 14px past the viewport. */
      x = Math.max(0, r[0]); r[2] = Math.max(0, Math.min(W, r[0] + r[2]) - x); r[0] = x;
      c.width = Math.max(0, (r[2] * pwDpr) | 0); c.height = Math.max(0, (r[3] * pwDpr) | 0);
      s = c.style; s.left = r[0] + "px"; s.top = r[1] + "px"; s.width = r[2] + "px"; s.height = r[3] + "px";
      pwR[i] = { x: r[0], y: r[1], w: r[2], h: r[3], c: c.getContext("2d"), on: 0 };
    }
    for (i = 0; i < pwG.length; i++) {
      if (!pwG[i]) continue;
      bb = pwG[i].b; pwG[i].m = 0;
      for (c = 0; c < 4; c++) { r = pwR[c]; if (r.w && bb[0] < r.x + r.w + 4 && bb[2] > r.x - 4 && bb[1] < r.y + r.h + 4 && bb[3] > r.y - 4) pwG[i].m |= 1 << c; }
    }
    pwLast = 0;
    pwGo();
    mzGlow();
  }
  function RQ() { return RB && FD[0] && FD[1] && FP[0].length > 5 && FP[1].length > 5 && FD[0].ys + 20 < RB.y ? RB : 0; }
  function pwGo() { if (!pwRaf) pwRaf = requestAnimationFrame(pwDraw); }
  function pwTg() {
    var t = [], i, on = pwAct.length ? 1 : 0, cfg = pwCard >= 0 && PC && PC[pwCard] >= 0 ? PC[pwCard] : 3;
    t[0] = on; t[1] = on && cfg === 3 ? 1 : 0;
    for (i = 0; i < pwAct.length; i++) t[2 + cfg * 4 + pwAct[i]] = 1;
    if (on && pwCard >= 0) t[18 + pwCard] = 1;
    return t;
  }
  function pwDraw(now) {
    pwRaf = 0;
    var x, R, g, i, c, a, w, busy = 0, chg = 0, has, on = pwAct.length ? 1 : 0, dt = now - pwLast, tg;
    var live = on && !reduce.matches && !phone && !document.hidden && onView, flow = live && now - pwAt > 400;
    if (!pwG || !pwR) return;
    if (dt < 40) { if (live || pwBz) pwGo(); return; }
    pwLast = now; tg = pwTg();
    for (i = 0; i < pwG.length; i++) {
      w = tg[i] || 0; a = pwA[i] || 0;
      if (!pwG[i] && !a) continue;
      a = reduce.matches || Math.abs(w - a) < 0.02 ? w : a + (w - a) * Math.min(1, dt / 110);
      if (a !== w) busy = 1;
      if (a !== (pwA[i] || 0)) chg = 1;
      pwA[i] = a;
    }
    if (!flow && !chg && !pwF) { if (live) pwGo(); return; }
    pwF = flow;
    for (c = 0; c < 4; c++) {
      R = pwR[c]; x = R.c; has = 0;
      for (i = 0; i < pwG.length; i++) if (pwG[i] && pwA[i] >= 0.02 && (pwG[i].m >> c & 1)) { has = 1; break; }
      if (!R.w || (!has && !R.on)) continue;
      x.setTransform(pwDpr, 0, 0, pwDpr, -R.x * pwDpr, -R.y * pwDpr);
      x.clearRect(R.x, R.y, R.w, R.h);
      R.on = has;
      if (!has) continue;
      x.lineJoin = "miter";
      for (i = 0; i < pwG.length; i++) {
        g = pwG[i];
        if (!g || pwA[i] < 0.02 || !(g.m >> c & 1)) continue;
        x.strokeStyle = "#3fe0a4";
        x.globalAlpha = pwA[i] * 0.16; x.lineWidth = i ? 5 : 9; x.stroke(g.p);
        x.globalAlpha = pwA[i]; x.lineWidth = 1.7; x.stroke(g.p);
        if (!i) { x.globalAlpha = pwA[0] * 0.05; x.fillStyle = "#3fe0a4"; x.fill(g.p); }
      }
      if (flow) {
        /* Energy moves outward from the CPU, down the buses and into the chips and cards. */
        x.lineWidth = 1.7; x.strokeStyle = "#d8fff0"; x.setLineDash([7, 21]); x.lineDashOffset = -now * 0.034;
        for (i = 1; i < pwG.length; i++) {
          g = pwG[i];
          if (!g || pwA[i] < 0.02 || !(g.m >> c & 1)) continue;
          x.globalAlpha = pwA[i] * 0.85; x.stroke(g.p);
        }
        x.setLineDash([]);
      }
      x.globalAlpha = 1;
    }
    pwBz = busy;
    if (live || busy) pwGo();
  }
  document.addEventListener("kp:path", function (e) { var d = e.detail || {}; pwAct = d.p || []; pwCard = d.c == null ? -1 : d.c; pwAt = performance.now(); pwLast = 0; pwGo(); mzGlow(); sbGo(); });

  function attach() {
    var i, rec, fr, prev, m = document.querySelector(".mhead");
    for (i = 0; i < tiles.length; i++) {
      fr = fanRecs[i];
      if (!fr) continue;
      rec = byLi.get(tiles[i]);
      if (!rec) {
        prev = seen.get(tiles[i]) || {};
        rec = { li: tiles[i], nodes: [], d: null, view: prev.view || 0, hot: !phone && prev.hot };
        byLi.set(tiles[i], rec);
      }
      rec.nodes = rec.nodes.concat(fr.lit);
      rec.fl = fr.list;
      paint(rec, "");
    }
    fr = fanRecs.t;
    if (fr && m) {
      rec = { li: m, nodes: fr.lit, d: null, fl: fr.list, view: 0, hot: 0 };
      byLi.set(m, rec);
      io.observe(m);
    }
    near = null;
  }

  function footOf(r, li, y) {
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
    var d = "M" + rail + " " + y + "H" + pinX;
    nodes.push(E("path", { d: d }, "mb-spur"));
    var rec = { li: li, nodes: nodes, d: d, view: prev.view || 0, hot: !phone && prev.hot };
    byLi.set(li, rec);
    paint(rec, "");
  }

  boot();
})();

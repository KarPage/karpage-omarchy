/* Homepage LABS readout, thin traces, and GitHub push pulses.
   LABS = average of every home-board app (100) and every in-progress project, one decimal, capped at 99.9. */
(function () {
  var hero = document.getElementById("labs-hero");
  var svg = document.getElementById("labs-traces");
  if (!hero || !svg) return;

  var pctEl = hero.querySelector(".labs-pct");
  var pushEl = hero.querySelector(".labs-n");
  var rm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var NS = "http://www.w3.org/2000/svg";
  var seen = {};
  var heroOn = true;
  var tracesOn = true;
  var pulsing = {};

  function live() {
    return !rm.matches && !document.hidden && heroOn;
  }
  function paintMotion() {
    var on = live();
    pctEl.classList.toggle("is-off", !on);
    pushEl.classList.toggle("is-off", !on);
    svg.classList.toggle("is-off", !(!rm.matches && !document.hidden && tracesOn));
  }

  function score() {
    return Promise.all([
      fetch("apps.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      fetch("in-progress.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
    ]).then(function (pair) {
      var apps = pair[0] && pair[0].apps ? pair[0].apps.slice() : [];
      var projects = pair[1] && pair[1].projects ? pair[1].projects : [];
      if (!apps.length) return;
      if (!apps.some(function (a) { return a.slug === "arcade"; })) apps.push({ slug: "arcade", status: "web app" });
      var sum = 0, n = 0, i, v;
      for (i = 0; i < apps.length; i++) { sum += 100; n++; }
      for (i = 0; i < projects.length; i++) {
        v = Number(projects[i].progress);
        if (!isFinite(v)) continue;
        sum += v; n++;
      }
      if (!n) return;
      var avg = Math.round((sum / n) * 10) / 10;
      if (avg > 99.9) avg = 99.9;
      var shown = avg.toFixed(1);
      pctEl.textContent = shown;
      pctEl.setAttribute("data-g", shown.replace(/[0-9]/g, "8"));
      hero.setAttribute("aria-label", "LABS " + shown + " percent");
      syncProjects(projects);
    });
  }

  function syncProjects(projects) {
    var list = document.getElementById("labs-projects");
    if (!list || !projects.length) return;
    while (list.firstChild) list.removeChild(list.firstChild);
    for (var i = 0; i < projects.length; i++) {
      var p = projects[i];
      var progress = Number(p.progress) || 0;
      var shown = progress >= 100 ? String(progress) : ("0" + progress).slice(-2);
      var li = document.createElement("li");
      li.setAttribute("data-tile", p.id);
      var tile = document.createElement("div");
      tile.className = "tile ip-tile";
      var bar = document.createElement("div");
      bar.className = "tile-bar";
      bar.appendChild(span("num", ("0" + (i + 1)).slice(-2)));
      bar.appendChild(span("tile-path", "~/" + p.id));
      var badge = span("badge s-coming-soon", "COMING SOON");
      bar.appendChild(badge);
      var shot = document.createElement("div");
      shot.className = "tile-shot";
      var hold = document.createElement("div");
      hold.className = "placeholder ip-readout";
      hold.setAttribute("role", "img");
      hold.setAttribute("aria-label", p.name + ", " + progress + " percent complete");
      var cluster = document.createElement("span");
      cluster.className = "ip-cluster";
      var digits = span("ip-pct", shown);
      digits.setAttribute("data-g", shown.replace(/[0-9]/g, "8"));
      cluster.appendChild(digits);
      cluster.appendChild(span("ip-unit", "%"));
      hold.appendChild(cluster);
      shot.appendChild(hold);
      var body = document.createElement("div");
      body.className = "tile-body";
      var h = document.createElement("h2");
      h.textContent = p.name;
      var st = document.createElement("p");
      st.textContent = p.status;
      var meta = document.createElement("code");
      meta.className = "tile-meta";
      meta.textContent = "updated " + p.updated;
      body.appendChild(h); body.appendChild(st); body.appendChild(meta);
      tile.appendChild(bar); tile.appendChild(shot); tile.appendChild(body);
      li.appendChild(tile);
      list.appendChild(li);
    }
  }
  function span(cls, text) {
    var n = document.createElement("span");
    n.className = cls;
    n.textContent = text;
    return n;
  }

  function tiles() {
    return document.querySelectorAll("#grid > li[data-tile], #labs-projects > li[data-tile]");
  }

  function addPath(d, cls, tile) {
    var path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    path.setAttribute("class", cls);
    if (tile) path.setAttribute("data-tile", tile);
    svg.appendChild(path);
    return path;
  }

  function draw() {
    var host = svg.parentNode;
    var box = host.getBoundingClientRect();
    var w = Math.max(1, Math.round(box.width));
    var h = Math.max(1, Math.round(host.scrollHeight));
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    host.querySelectorAll(".labs-dot").forEach(function (dot) { dot.remove(); });
    var src = pctEl.getBoundingClientRect();
    var heroBox = hero.getBoundingClientRect();
    var x0 = Math.round(src.left + src.width / 2 - box.left);
    var y0 = Math.round(heroBox.bottom - box.top);
    var busY = y0 + 8;
    var leftX = 7;
    var rightX = Math.max(leftX + 8, w - 7);
    var nodes = tiles();
    var spots = [];
    var leftEnd = busY;
    var rightEnd = busY;
    var i, li, r, side, gy, tx, spot;
    for (i = 0; i < nodes.length; i++) {
      li = nodes[i];
      if (li.hidden) continue;
      r = li.getBoundingClientRect();
      if (!r.width) continue;
      tx = Math.round(r.left + r.width / 2 - box.left);
      gy = Math.round(r.top - box.top) - 7;
      side = tx < w / 2 ? -1 : 1;
      spot = { id: li.getAttribute("data-tile"), side: side, gy: gy, tx: tx, top: Math.round(r.top - box.top) };
      spots.push(spot);
      if (side < 0) leftEnd = Math.max(leftEnd, gy);
      else rightEnd = Math.max(rightEnd, gy);
    }
    if (!spots.length) return;
    addPath("M" + x0 + " " + y0 + "V" + busY, "labs-tr");
    if (leftEnd > busY) addPath("M" + x0 + " " + busY + "H" + leftX + "V" + leftEnd, "labs-tr");
    if (rightEnd > busY) addPath("M" + x0 + " " + busY + "H" + rightX + "V" + rightEnd, "labs-tr");
    for (i = 0; i < spots.length; i++) {
      spot = spots[i];
      var rail = spot.side < 0 ? leftX : rightX;
      var d = "M" + rail + " " + spot.gy + "H" + spot.tx + "V" + spot.top;
      addPath(d, "labs-tr");
      addPath(d, "labs-sig", spot.id);
      var dot = document.createElement("span");
      dot.className = "labs-dot";
      dot.setAttribute("data-tile", spot.id);
      dot.style.offsetPath = 'path("' + d + '")';
      host.appendChild(dot);
      if (pulsing[spot.id] && Date.now() < pulsing[spot.id]) dot.classList.add("is-pulse");
    }
  }

  function pulse(id) {
    if (rm.matches || document.hidden || !tracesOn) return;
    var dot = document.querySelector('.labs-dot[data-tile="' + id + '"]');
    if (!dot) return;
    pulsing[id] = Date.now() + 1400;
    dot.classList.remove("is-pulse");
    void dot.getBoundingClientRect();
    dot.classList.add("is-pulse");
  }

  function pushes(n) {
    if (n == null || !isFinite(n)) {
      pushEl.textContent = "--";
      pushEl.setAttribute("data-g", "--");
      return;
    }
    var shown = String(Math.max(0, n | 0));
    pushEl.textContent = shown;
    pushEl.setAttribute("data-g", shown.replace(/[0-9]/g, "8"));
  }

  function activity() {
    fetch("/api/labs-activity").then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
      if (!data || !Array.isArray(data.tiles)) { pushes(null); return; }
      pushes(data.pushes7d);
      var now = Date.now();
      for (var i = 0; i < data.tiles.length; i++) {
        var tile = data.tiles[i];
        if (!tile || !tile.id || !tile.at) continue;
        var prev = seen[tile.id] || 0;
        seen[tile.id] = tile.at;
        if (tile.at > prev && now - tile.at < 15 * 60_000) pulse(tile.id);
      }
    }).catch(function () { pushes(null); });
  }

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (ents) {
      heroOn = ents[0].isIntersecting;
      if (typeof syncTraces === "function") syncTraces();
      else paintMotion();
    }, { rootMargin: "32px" }).observe(hero);
    var grid = document.getElementById("grid");
    var projects = document.getElementById("labs-projects");
    var gridOn = true;
    var projOn = true;
    function syncTraces() {
      tracesOn = gridOn || projOn || heroOn;
      paintMotion();
    }
    if (grid) {
      new IntersectionObserver(function (ents) {
        gridOn = ents[0].isIntersecting;
        syncTraces();
      }, { rootMargin: "48px" }).observe(grid);
    }
    if (projects) {
      new IntersectionObserver(function (ents) {
        projOn = ents[0].isIntersecting;
        syncTraces();
      }, { rootMargin: "48px" }).observe(projects);
    }
  }
  document.addEventListener("visibilitychange", paintMotion);
  if (rm.addEventListener) rm.addEventListener("change", paintMotion);
  else if (rm.addListener) rm.addListener(paintMotion);
  window.addEventListener("resize", draw);
  document.addEventListener("kp:filter", function () { setTimeout(draw, 0); });

  paintMotion();
  score().then(function () {
    draw();
    activity();
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  window.addEventListener("load", draw);
  setInterval(function () { if (!document.hidden) activity(); }, 4 * 60_000);
})();

/* Homepage LABS chip, gap trace, and home-screen mini gauges.
   Scores come from data/north-star.json. LABS is the simple average of every North Star value, one decimal. */
(function () {
  var chip = document.getElementById("labs-chip");
  var line = document.getElementById("labs-line");
  var home = document.getElementById("home-screen");
  if (!chip || !line) return;

  var pctEl = chip.querySelector(".labs-pct");
  var shipEl = chip.querySelector(".labs-ship-n");
  var pushEl = chip.querySelector(".labs-n");
  var bar = document.getElementById("labs-bar");
  var mark = document.getElementById("labs-mark");
  var sig = document.getElementById("labs-sig");
  var tick = document.getElementById("labs-tick");
  var rm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var phone = window.matchMedia("(max-width: 760px)");
  var lineOn = true;
  var homeOn = true;
  var pctNow = 58.5;
  var lastLatest = 0;
  var primed = false;
  var tileLatest = {};
  var scores = {};

  function live() {
    return !rm.matches && !document.hidden && lineOn;
  }
  function homeLive() {
    return !rm.matches && !document.hidden && homeOn;
  }
  function paintMotion() {
    line.classList.toggle("is-off", !live());
    if (home) home.classList.toggle("is-off", !homeLive());
  }

  function segCount() {
    return phone.matches ? 32 : 64;
  }

  function paintBar(pct) {
    pctNow = pct;
    var n = segCount();
    var segs = bar.querySelectorAll(".labs-seg");
    var i, seg;
    if (segs.length !== n) {
      for (i = segs.length - 1; i >= 0; i--) segs[i].remove();
      for (i = 0; i < n; i++) {
        seg = document.createElement("i");
        seg.className = "labs-seg";
        bar.insertBefore(seg, mark);
      }
      segs = bar.querySelectorAll(".labs-seg");
    }
    var lit = Math.round((pct / 100) * n);
    if (pct > 0 && lit < 1) lit = 1;
    if (lit > n) lit = n;
    for (i = 0; i < segs.length; i++) {
      segs[i].classList.toggle("is-on", i < lit);
      segs[i].classList.toggle("is-lead", i === lit - 1);
    }
    mark.style.left = pct + "%";
    bar.setAttribute("aria-label", "North Star bar, " + pct.toFixed(1) + " percent");
  }

  function paintTick(projects) {
    var p = projects && projects[0];
    var progress = p && scores[p.id] ? scores[p.id].northStar : 15;
    if (!isFinite(progress)) progress = 15;
    if (progress < 0) progress = 0;
    if (progress > 100) progress = 100;
    tick.style.left = progress + "%";
    var label = tick.querySelector("b");
    if (label) label.textContent = "MC COCKPIT " + Math.round(progress);
  }

  function placeFeed() {
    var feed = document.getElementById("labs-feed");
    var pack = chip.querySelector(".labs-pack");
    if (!feed || !pack) return;
    var p = pack.getBoundingClientRect();
    var l = line.getBoundingClientRect();
    var phone = window.innerWidth <= 500;
    var x = phone ? 15 : Math.round(p.left + (window.innerWidth >= 1280 ? 231 : 243));
    var start = phone ? Math.round(p.top + p.height / 2) : Math.round(p.bottom);
    feed.style.left = Math.round(x - l.left) + "px";
    feed.style.top = Math.round(start - l.top) + "px";
    feed.style.height = Math.max(1, Math.round(l.top - start)) + "px";
    var arm = feed.querySelector(".labs-feed-arm");
    if (arm) {
      arm.style.width = phone ? Math.max(0, Math.round(p.left - x)) + "px" : "0px";
      arm.style.left = "0px";
      arm.style.top = "0px";
    }
    var flow = document.getElementById("labs-flow");
    if (flow) {
      var drop = Math.max(1, Math.round(l.top - start));
      var run = Math.max(8, Math.round((pctNow / 100) * l.width) - 8);
      flow.style.setProperty("--drop", drop + "px");
      flow.style.setProperty("--run", run + "px");
    }
  }

  function placeLine() {
    var frame = document.querySelector("h1");
    var host = line.offsetParent || document.querySelector(".home-w");
    if (!frame || !host) return;
    var f = frame.getBoundingClientRect();
    var h = host.getBoundingClientRect();
    var phone = window.innerWidth <= 500;
    var bus = f.top - (phone ? 22 : 36);
    var y = bus - (phone ? 5 : 6);
    line.style.top = Math.round(y - h.top) + "px";
    placeFeed();
  }

  function paintHome() {
    if (!home) return;
    var tiles = home.querySelectorAll(".hs-app[data-hs]");
    for (var i = 0; i < tiles.length; i++) {
      var tile = tiles[i];
      var id = tile.getAttribute("data-hs");
      var app = null;
      for (var key in scores) {
        if (scores[key].tile === id) app = scores[key];
      }
      if (!app) continue;
      var pkg = tile.querySelector(".hs-pkg");
      if (!pkg) continue;
      var gauge = pkg.querySelector(".hs-gauge");
      if (!gauge) {
        gauge = document.createElement("span");
        gauge.className = "hs-gauge";
        gauge.setAttribute("aria-hidden", "true");
        var gbar = document.createElement("span");
        gbar.className = "hs-gbar";
        for (var s = 0; s < 12; s++) {
          var seg = document.createElement("i");
          seg.className = "hs-gseg";
          gbar.appendChild(seg);
        }
        var gsig = document.createElement("i");
        gsig.className = "hs-gsig";
        gbar.appendChild(gsig);
        var gpct = document.createElement("span");
        gpct.className = "hs-gpct";
        var ship = document.createElement("i");
        ship.className = "hs-ship";
        gauge.appendChild(gbar);
        gauge.appendChild(gpct);
        gauge.appendChild(ship);
        pkg.appendChild(gauge);
      }
      var pct = Number(app.northStar) || 0;
      var lit = Math.round((pct / 100) * 12);
      if (pct > 0 && lit < 1) lit = 1;
      if (lit > 12) lit = 12;
      var segs = gauge.querySelectorAll(".hs-gseg");
      for (var n = 0; n < segs.length; n++) {
        segs[n].classList.toggle("is-on", n < lit);
        segs[n].classList.toggle("is-lead", n === lit - 1);
      }
      var shown = pct >= 100 ? "100" : String(Math.round(pct));
      gauge.querySelector(".hs-gpct").textContent = shown;
      gauge.querySelector(".hs-gpct").setAttribute("data-g", shown.replace(/[0-9]/g, "8"));
      gauge.classList.toggle("is-shipped", !!app.shipped);
      tile.setAttribute("aria-label", (tile.getAttribute("title") || id) + ", North Star " + shown + " percent");
    }
  }

  function score() {
    return Promise.all([
      fetch("data/north-star.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      fetch("in-progress.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
    ]).then(function (pair) {
      var apps = pair[0] && pair[0].apps ? pair[0].apps : [];
      var projects = pair[1] && pair[1].projects ? pair[1].projects : [];
      if (!apps.length) return;
      var sum = 0, n = 0, shipped = 0, i, v;
      scores = {};
      for (i = 0; i < apps.length; i++) {
        v = Number(apps[i].northStar);
        if (!isFinite(v)) continue;
        scores[apps[i].id] = apps[i];
        sum += v;
        n++;
        if (apps[i].shipped) shipped++;
      }
      if (!n) return;
      var avg = Math.round((sum / n) * 10) / 10;
      var shown = avg.toFixed(1);
      pctEl.textContent = shown;
      pctEl.setAttribute("data-g", shown.replace(/[0-9]/g, "8"));
      if (shipEl) {
        var shipShown = String(shipped);
        shipEl.textContent = shipShown;
        shipEl.setAttribute("data-g", shipShown.replace(/[0-9]/g, "8"));
      }
      chip.setAttribute("aria-label", "KarPage Labs North Star " + shown + " percent. " + shipped + " shipped.");
      paintBar(avg);
      placeFeed();
      paintTick(projects);
      paintHome();
      syncProjects(projects);
    });
  }

  function syncProjects(projects) {
    var list = document.getElementById("labs-projects");
    if (!list || !projects.length) return;
    while (list.firstChild) list.removeChild(list.firstChild);
    for (var i = 0; i < projects.length; i++) {
      var p = projects[i];
      var progress = scores[p.id] ? Number(scores[p.id].northStar) : Number(p.progress) || 0;
      var shown = progress >= 100 ? String(progress) : ("0" + progress).slice(-2);
      var li = document.createElement("li");
      li.setAttribute("data-tile", p.id);
      var tile = document.createElement("div");
      tile.className = "tile ip-tile";
      var barEl = document.createElement("div");
      barEl.className = "tile-bar";
      barEl.appendChild(span("num", ("0" + (i + 1)).slice(-2)));
      barEl.appendChild(span("tile-path", "~/" + p.id));
      var badge = span("badge s-coming-soon", "COMING SOON");
      barEl.appendChild(badge);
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
      tile.appendChild(barEl); tile.appendChild(shot); tile.appendChild(body);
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

  function pushes(n) {
    if (n == null || !isFinite(n)) return;
    var shown = String(Math.max(0, n | 0));
    pushEl.textContent = shown;
    pushEl.setAttribute("data-g", shown.replace(/[0-9]/g, "8"));
    try { sessionStorage.setItem("labs-pushes", shown); } catch (e) {}
  }

  function pulseBar() {
    if (!live() || !sig) return;
    sig.classList.remove("is-run");
    void sig.getBoundingClientRect();
    sig.classList.add("is-run");
  }

  function pulseTile(id) {
    if (!homeLive() || !home) return;
    var tile = home.querySelector('.hs-app[data-hs="' + id + '"] .hs-gsig');
    if (!tile) return;
    tile.classList.remove("is-run");
    void tile.getBoundingClientRect();
    tile.classList.add("is-run");
  }

  function activity() {
    fetch("/api/labs-activity").then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
      if (!data || data.pushes7d == null || !isFinite(data.pushes7d)) return;
      pushes(data.pushes7d);
      var latest = Number(data.latestAt) || 0;
      if (primed && latest > lastLatest) pulseBar();
      if (latest) lastLatest = latest;
      var tiles = data.tiles && typeof data.tiles === "object" ? data.tiles : {};
      var id, at;
      for (id in tiles) {
        if (!Object.prototype.hasOwnProperty.call(tiles, id)) continue;
        at = Number(tiles[id]) || 0;
        if (primed && at > (tileLatest[id] || 0)) pulseTile(id);
        if (at) tileLatest[id] = at;
      }
      primed = true;
    }).catch(function () {});
  }

  try {
    var saved = sessionStorage.getItem("labs-pushes");
    if (saved && /^\d+$/.test(saved)) pushes(Number(saved));
  } catch (e) {}

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (ents) {
      lineOn = ents[0].isIntersecting;
      paintMotion();
    }, { rootMargin: "32px" }).observe(line);
    if (home) {
      new IntersectionObserver(function (ents) {
        homeOn = ents[0].isIntersecting;
        paintMotion();
      }, { rootMargin: "32px" }).observe(home);
    }
  }
  document.addEventListener("visibilitychange", paintMotion);
  if (rm.addEventListener) rm.addEventListener("change", paintMotion);
  else if (rm.addListener) rm.addListener(paintMotion);
  window.addEventListener("resize", function () {
    paintBar(pctNow);
    placeLine();
  });

  paintMotion();
  paintBar(pctNow);
  placeLine();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeLine);
  window.addEventListener("load", placeLine);
  score().then(activity);
  setInterval(function () { if (!document.hidden) activity(); }, 12 * 60_000);
})();

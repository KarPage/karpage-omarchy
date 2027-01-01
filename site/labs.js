/* Homepage LABS build-progress bar.
   LABS = average of every home-board app (100) and every in-progress project, one decimal, capped at 99.9. */
(function () {
  var hero = document.getElementById("labs-hero");
  if (!hero) return;

  var pctEl = hero.querySelector(".labs-pct");
  var pushEl = hero.querySelector(".labs-n");
  var subEl = document.getElementById("labs-sub");
  var bar = document.getElementById("labs-bar");
  var mark = document.getElementById("labs-mark");
  var sig = document.getElementById("labs-sig");
  var ticks = document.getElementById("labs-ticks");
  var rm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var phone = window.matchMedia("(max-width: 760px)");
  var heroOn = true;
  var pctNow = 94.6;
  var lastLatest = 0;
  var primed = false;

  function live() {
    return !rm.matches && !document.hidden && heroOn;
  }
  function paintMotion() {
    hero.classList.toggle("is-off", !live());
  }

  function segCount() {
    return phone.matches ? 24 : 48;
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
    bar.setAttribute("aria-label", "Build progress bar, " + pct.toFixed(1) + " percent");
  }

  function paintTicks(liveCount, projects) {
    while (ticks.firstChild) ticks.removeChild(ticks.firstChild);
    var i, p, progress, tick, name, status;
    for (i = 0; i < projects.length; i++) {
      p = projects[i];
      progress = Number(p.progress);
      if (!isFinite(progress)) continue;
      if (progress < 0) progress = 0;
      if (progress > 100) progress = 100;
      tick = document.createElement("span");
      tick.className = "labs-tick";
      tick.setAttribute("data-id", p.id || "");
      tick.style.left = progress + "%";
      if (progress >= 72) tick.classList.add("is-end");
      tick.appendChild(document.createElement("i")).className = "labs-tick-m";
      name = document.createElement("b");
      name.textContent = p.name || p.id || "";
      status = document.createElement("em");
      status.textContent = p.status || "";
      tick.appendChild(name);
      tick.appendChild(status);
      ticks.appendChild(tick);
    }
    var cluster = document.createElement("span");
    cluster.className = "labs-live";
    cluster.setAttribute("aria-label", liveCount + " live apps");
    for (i = 0; i < 3; i++) cluster.appendChild(document.createElement("i"));
    var n = document.createElement("b");
    n.textContent = String(liveCount);
    cluster.appendChild(n);
    ticks.appendChild(cluster);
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
      if (subEl) subEl.textContent = apps.length + " live · " + projects.length + " in progress";
      hero.setAttribute("aria-label", "KarPage Labs build progress " + shown + " percent. " + apps.length + " live, " + projects.length + " in progress.");
      paintBar(avg);
      paintTicks(apps.length, projects);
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

  function activity() {
    fetch("/api/labs-activity").then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
      if (!data || data.pushes7d == null || !isFinite(data.pushes7d)) return;
      pushes(data.pushes7d);
      var latest = Number(data.latestAt) || 0;
      if (primed && latest > lastLatest) pulseBar();
      if (latest) lastLatest = latest;
      primed = true;
    }).catch(function () {});
  }

  try {
    var saved = sessionStorage.getItem("labs-pushes");
    if (saved && /^\d+$/.test(saved)) pushes(Number(saved));
  } catch (e) {}

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (ents) {
      heroOn = ents[0].isIntersecting;
      paintMotion();
    }, { rootMargin: "32px" }).observe(hero);
  }
  document.addEventListener("visibilitychange", paintMotion);
  if (rm.addEventListener) rm.addEventListener("change", paintMotion);
  else if (rm.addListener) rm.addListener(paintMotion);
  window.addEventListener("resize", function () { paintBar(pctNow); });

  paintMotion();
  paintBar(pctNow);
  score().then(activity);
  setInterval(function () { if (!document.hidden) activity(); }, 12 * 60_000);
})();

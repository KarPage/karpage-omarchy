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
  var mini = document.getElementById("labs-mini");
  var pushBtn = document.getElementById("labs-pushes");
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
  var spun = {};

  function settleReadout(el) {
    if (!el) return;
    if (el._spin) { clearTimeout(el._spin); el._spin = 0; }
    var text = el.getAttribute("data-final");
    if (text) el.textContent = text;
  }
  function settleSpins() {
    settleReadout(pctEl);
    settleReadout(shipEl);
    settleReadout(pushEl);
    if (!home) return;
    var nodes = home.querySelectorAll(".hs-gpct");
    for (var i = 0; i < nodes.length; i++) settleReadout(nodes[i]);
  }
  function spinReadout(el, text, duration, delay) {
    if (!el) return;
    var finalText = String(text);
    var same = el.getAttribute("data-final") === finalText;
    el.setAttribute("data-final", finalText);
    el.setAttribute("data-g", finalText.replace(/[0-9]/g, "8"));
    if (rm.matches || document.hidden) {
      settleReadout(el);
      el.textContent = finalText;
      return;
    }
    if (same && (el._spin || el.textContent === finalText)) return;
    if (el._spin) { clearTimeout(el._spin); el._spin = 0; }
    var chars = finalText.split("");
    var digits = [];
    var i;
    for (i = 0; i < chars.length; i++) if (chars[i] >= "0" && chars[i] <= "9") digits.push(i);
    var started = 0;
    var step = 40;
    function roll() {
      var now = performance.now();
      if (!started) started = now + (delay || 0);
      if (rm.matches || document.hidden || now - started >= duration) {
        el.textContent = finalText;
        el._spin = 0;
        return;
      }
      if (now < started) {
        el._spin = setTimeout(roll, step);
        return;
      }
      var t = (now - started) / duration;
      var out = "";
      for (i = 0; i < chars.length; i++) {
        var ch = chars[i];
        if (ch < "0" || ch > "9") { out += ch; continue; }
        var order = digits.indexOf(i);
        if (t >= (order + 1) / digits.length) out += ch;
        else out += String((Math.floor(now / step) + order * 3 + finalText.length) % 10);
      }
      el.textContent = out;
      el._spin = setTimeout(roll, step);
    }
    roll();
  }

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

  var fillShown = 0;
  var fillTimer = 0;
  var fillSpun = false;

  function drawFill(pct) {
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
    if (pct <= 0) lit = 0;
    for (i = 0; i < segs.length; i++) {
      segs[i].classList.toggle("is-on", i < lit);
      segs[i].classList.toggle("is-lead", lit > 0 && i === lit - 1);
    }
    mark.style.left = pct + "%";
    mark.style.opacity = pct > 0 ? "1" : "0";
    bar.setAttribute("aria-label", "North Star bar, " + pctNow.toFixed(1) + " percent");
    if (mini) {
      var msegs = mini.querySelectorAll("i");
      var mlit = Math.round((pct / 100) * msegs.length);
      if (pct > 0 && mlit < 1) mlit = 1;
      if (mlit > msegs.length) mlit = msegs.length;
      if (pct <= 0) mlit = 0;
      for (i = 0; i < msegs.length; i++) msegs[i].classList.toggle("is-on", i < mlit);
    }
  }

  function stopFill() {
    if (fillTimer) { clearTimeout(fillTimer); fillTimer = 0; }
  }

  function spinFill(pct) {
    pctNow = pct;
    stopFill();
    if (rm.matches || document.hidden) {
      fillShown = pct;
      fillSpun = true;
      drawFill(pct);
      return;
    }
    var from = fillSpun ? fillShown : 0;
    var started = performance.now();
    fillSpun = true;
    function step() {
      var t = Math.min(1, (performance.now() - started) / 1000);
      var eased = 1 - Math.pow(1 - t, 2);
      fillShown = from + (pctNow - from) * eased;
      drawFill(fillShown);
      if (t < 1 && !rm.matches && !document.hidden) fillTimer = setTimeout(step, 40);
      else {
        fillShown = pctNow;
        fillTimer = 0;
        drawFill(pctNow);
      }
    }
    step();
  }

  function paintBar(pct) {
    pctNow = pct;
    if (!fillSpun || fillTimer) spinFill(pct);
    else {
      fillShown = pct;
      drawFill(pct);
    }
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
    placeLabel();
  }

  function placeFeed() {
    var feed = document.getElementById("labs-feed");
    var pack = chip.querySelector(".labs-pack");
    if (!feed || !pack) return;
    var p = pack.getBoundingClientRect();
    var l = line.getBoundingClientRect();
    var phone = window.innerWidth <= 500;
    var start = phone ? Math.round(p.top + p.height / 2) : Math.round(p.top + 16);
    var run = phone ? Math.max(0, Math.round(p.left - l.left)) : Math.max(0, Math.round(l.left - p.right));
    feed.style.left = "0px";
    feed.style.top = Math.round(start - l.top) + "px";
    feed.style.height = Math.max(1, Math.round(l.top - start)) + "px";
    var arm = feed.querySelector(".labs-feed-arm");
    if (arm) {
      arm.style.width = run + "px";
      arm.style.left = phone ? "0px" : (-run) + "px";
      arm.style.top = "0px";
    }
    var flow = document.getElementById("labs-flow");
    if (flow) {
      flow.style.setProperty("--drop", Math.max(1, Math.round(l.top - start)) + "px");
      flow.style.setProperty("--run", run + "px");
      flow.style.setProperty("--from", (phone ? run : -run) + "px");
    }
  }

  function busY() {
    var paths = document.querySelectorAll("#mb path");
    var best = 0;
    for (var i = 0; i < paths.length; i++) {
      var d = paths[i].getAttribute("d") || "";
      var m = /^M-?[\d.]+ ([\d.]+)H/.exec(d);
      if (!m) continue;
      var y = Number(m[1]);
      if (y > 90 && y < 140 && (!best || y < best)) best = y;
    }
    return best;
  }

  function placeLine() {
    var frame = document.querySelector("h1");
    var host = line.offsetParent || document.querySelector(".home-w");
    var clock = document.querySelector(".ckrow");
    if (!frame || !host || !clock) return;
    var h = host.getBoundingClientRect();
    var c = clock.getBoundingClientRect();
    var phone = window.innerWidth <= 500;
    var bus = busY();
    var top = phone ? 95 : Math.round(c.bottom) + 8;
    var height = phone ? 8 : 10;
    if (!phone && bus && top + height > Math.floor(bus) - 4) top = Math.floor(bus) - 4 - height;
    var left = 15;
    var right = 300;
    if (!phone) {
      var texts = document.querySelectorAll("#mb text");
      var cluster = 0;
      for (var i = 0; i < texts.length; i++) {
        var tr = texts[i].getBoundingClientRect();
        if (tr.width && tr.top > 70 && tr.top < 110 && tr.right < c.left) cluster = Math.max(cluster, tr.right);
      }
      left = Math.round((cluster || c.left - 420) + 66);
      right = Math.round(c.right);
    }
    line.style.left = Math.round(left - h.left) + "px";
    line.style.right = "auto";
    line.style.width = Math.max(80, Math.round(right - left)) + "px";
    line.style.top = Math.round(top - h.top) + "px";
    line.style.height = height + "px";
    line.style.webkitMaskImage = "";
    line.style.maskImage = "";
    placeFeed();
    placeLabel();
  }

  function placeLabel() {
    var label = tick.querySelector("b");
    var clock = document.querySelector(".ckrow");
    if (!label || !clock || window.innerWidth <= 500) return;
    label.style.left = "5px";
    label.style.right = "auto";
    var lr = label.getBoundingClientRect();
    var c = clock.getBoundingClientRect();
    if (lr.right > c.left - 8) {
      label.style.left = "auto";
      label.style.right = "6px";
    }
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
      var gpct = gauge.querySelector(".hs-gpct");
      if (!spun[id]) {
        spun[id] = true;
        spinReadout(gpct, shown, 900, Math.min(240, i * 30));
      } else if (gpct.getAttribute("data-final") !== shown) {
        spinReadout(gpct, shown, 900, 0);
      } else {
        gpct.setAttribute("data-g", shown.replace(/[0-9]/g, "8"));
      }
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
      spinReadout(pctEl, shown, 960, 0);
      if (shipEl) spinReadout(shipEl, String(shipped), 1020, 70);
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
    spinReadout(pushEl, shown, 1080, pushEl.getAttribute("data-final") ? 0 : 140);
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

  var gridData = null;
  function activity() {
    fetch("/api/labs-activity").then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
      if (!data || data.pushes7d == null || !isFinite(data.pushes7d)) return;
      gridData = data;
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
  document.addEventListener("visibilitychange", function () {
    paintMotion();
    if (document.hidden) {
      settleSpins();
      stopFill();
      fillShown = pctNow;
      drawFill(pctNow);
    }
  });
  function onMotion() {
    paintMotion();
    if (rm.matches) {
      settleSpins();
      stopFill();
      fillShown = pctNow;
      drawFill(pctNow);
    }
  }
  if (rm.addEventListener) rm.addEventListener("change", onMotion);
  else if (rm.addListener) rm.addListener(onMotion);
  window.addEventListener("resize", function () {
    drawFill(fillShown);
    placeLine();
  });

  function levelOf(n, max) {
    if (!n) return 0;
    if (max <= 1) return 4;
    var t = n / max;
    if (t <= 0.25) return 1;
    if (t <= 0.5) return 2;
    if (t <= 0.75) return 3;
    return 4;
  }
  function monthName(iso) {
    var m = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    var d = new Date(iso + "T00:00:00Z");
    return m[d.getUTCMonth()] || "";
  }
  var pushTerm = null, pushOpen = false, pushBusy = false, pushTimers = [], pushFilled = false;
  function closeNorth() {
    var north = document.querySelector(".pterm:not(.labs-push-term).on");
    if (!north) return;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  }
  function ensurePushTerm() {
    if (pushTerm) return pushTerm;
    pushTerm = document.createElement("div");
    pushTerm.className = "pterm labs-push-term";
    pushTerm.id = "labs-push-term";
    pushTerm.setAttribute("role", "dialog");
    pushTerm.setAttribute("aria-label", "GitHub pushes");
    pushTerm.innerHTML = '<div class="pt-bar" aria-hidden="true"><i></i><i></i><i></i><span>guest@karpage: ~/apps</span></div>' +
      '<p class="pt-why">// Public KarPage push activity for the last 12 weeks.</p>' +
      '<div class="pterm-in" role="log" aria-live="polite"></div><div class="pt-foot"></div>';
    chip.parentNode.insertBefore(pushTerm, chip.nextSibling);
    pushTerm.addEventListener("click", function (ev) {
      var g = ev.target.closest && ev.target.closest(".pt-kc .kg"), k = g && g.querySelector("kbd[data-key]");
      if (!k) return;
      var key = k.getAttribute("data-key");
      k.classList.add("hit");
      window.setTimeout(function () { k.classList.remove("hit"); }, 160);
      if (key === "Escape") closePush();
      else runPush();
    });
    return pushTerm;
  }
  function sizePush() {
    if (!pushOpen || !pushTerm) return;
    pushTerm.style.width = "";
    var m = chip.parentNode.getBoundingClientRect(), tr = pushTerm.getBoundingClientRect(), max = m.right - tr.left;
    var ck = document.querySelector(".mast .ckrow");
    if (ck && ck.getClientRects().length) {
      var c = ck.getBoundingClientRect();
      if (c.bottom > tr.top + 2 && c.left > tr.left + 200) max = Math.min(max, c.left - tr.left - 20);
    }
    pushTerm.style.width = Math.round(Math.min(max, 780)) + "px";
  }
  function paintGrid(host, days, from, animate) {
    while (host.firstChild) host.removeChild(host.firstChild);
    var grid = document.createElement("div");
    grid.className = "pt-cal-grid";
    var max = 0, i;
    for (i = 0; i < days.length; i++) if (days[i] > max) max = days[i];
    var months = {};
    for (i = 0; i < 12; i++) {
      var iso = from ? (function () {
        var d = new Date(from + "T00:00:00Z");
        d.setUTCDate(d.getUTCDate() + i * 7);
        return d.toISOString().slice(0, 10);
      })() : "";
      var lab = document.createElement("span");
      lab.className = "pt-cal-m";
      lab.style.gridColumn = String(i + 2);
      lab.style.gridRow = "1";
      var mon = iso ? monthName(iso) : "";
      var prev = i ? monthName((function () {
        var d = new Date(from + "T00:00:00Z");
        d.setUTCDate(d.getUTCDate() + (i - 1) * 7);
        return d.toISOString().slice(0, 10);
      })()) : "";
      if (iso && (i === 0 || mon !== prev) && !months[mon]) {
        lab.textContent = mon;
        months[mon] = 1;
      }
      grid.appendChild(lab);
    }
    var dows = ["MON", "", "WED", "", "FRI", "", ""];
    for (i = 0; i < 7; i++) {
      var dl = document.createElement("span");
      dl.className = "pt-cal-d";
      dl.style.gridColumn = "1";
      dl.style.gridRow = String(i + 2);
      dl.textContent = dows[i];
      grid.appendChild(dl);
    }
    var today = new Date().toISOString().slice(0, 10);
    for (var col = 0; col < 12; col++) {
      for (var row = 0; row < 7; row++) {
        var idx = col * 7 + row;
        var cell = document.createElement("i");
        var n = days[idx] || 0;
        var dayIso = from ? (function () {
          var d = new Date(from + "T00:00:00Z");
          d.setUTCDate(d.getUTCDate() + idx);
          return d.toISOString().slice(0, 10);
        })() : "";
        var lv = dayIso && dayIso > today ? 0 : levelOf(n, max);
        if (lv) cell.className = "lv" + lv;
        if (animate) cell.classList.add("is-wait");
        cell.style.gridColumn = String(col + 2);
        cell.style.gridRow = String(row + 2);
        cell.setAttribute("data-col", String(col));
        cell.title = (dayIso || "") + " · " + n;
        grid.appendChild(cell);
      }
    }
    host.appendChild(grid);
    if (!animate) return;
    for (col = 0; col < 12; col++) {
      (function (c) {
        pushTimers.push(window.setTimeout(function () {
          var nodes = grid.querySelectorAll('i[data-col="' + c + '"]');
          for (var k = 0; k < nodes.length; k++) nodes[k].classList.remove("is-wait");
        }, 40 + c * 45));
      })(col);
    }
  }
  function fillPush() {
    var tin = pushTerm.querySelector(".pterm-in");
    var foot = pushTerm.querySelector(".pt-foot");
    while (tin.firstChild) tin.removeChild(tin.firstChild);
    var p = document.createElement("div");
    p.className = "pt-p";
    p.innerHTML = "~/apps <span>$</span> git log --pushes";
    tin.appendChild(p);
    var data = gridData || {};
    var days = Array.isArray(data.days) ? data.days.slice() : [];
    while (days.length < 84) days.push(0);
    var cal = document.createElement("div");
    cal.className = "pt-cal";
    tin.appendChild(cal);
    paintGrid(cal, days, data.from || "", !rm.matches && !pushFilled);
    pushFilled = true;
    var legend = document.createElement("div");
    legend.className = "pt-leg";
    legend.appendChild(document.createTextNode("Less"));
    for (var lv = 0; lv < 5; lv++) {
      var sq = document.createElement("i");
      if (lv) sq.className = "lv" + lv;
      legend.appendChild(sq);
    }
    legend.appendChild(document.createTextNode("More"));
    tin.appendChild(legend);
    var total = data.pushes12w != null && isFinite(data.pushes12w) ? data.pushes12w : days.reduce(function (s, n) { return s + (n || 0); }, 0);
    var line = document.createElement("div");
    line.className = "pt-o";
    var p7 = data.pushes7d != null && isFinite(data.pushes7d) ? data.pushes7d : (pushEl && pushEl.getAttribute("data-final")) || "—";
    line.textContent = "12W " + total + "   PUSHES 7D " + p7;
    tin.appendChild(line);
    var link = document.createElement("div");
    link.className = "pt-o";
    var a = document.createElement("a");
    a.className = "pt-gh";
    a.href = "https://github.com/KarPage";
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = "open github.com/KarPage ↗";
    link.appendChild(a);
    tin.appendChild(link);
    if (!foot.firstChild && window.KCAP) {
      foot.innerHTML = window.KCAP([[["ESC"], "close"], [["\u21b5"], "replay"]], "pt-kc");
      Array.prototype.forEach.call(foot.querySelectorAll(".kg"), function (g) { g.tabIndex = -1; });
    }
  }
  function runPush() {
    ensurePushTerm();
    closeNorth();
    pushTimers.forEach(window.clearTimeout);
    pushTimers = [];
    pushOpen = true;
    pushBusy = true;
    pushFilled = false;
    pushTerm.classList.add("on");
    if (pushBtn) pushBtn.setAttribute("aria-expanded", "true");
    sizePush();
    var go = function () { fillPush(); pushBusy = false; };
    if (!gridData) {
      fetch("/api/labs-activity").then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
        if (data) gridData = data;
        if (pushOpen) go();
      }).catch(function () { if (pushOpen) go(); });
      return;
    }
    go();
  }
  function closePush() {
    pushTimers.forEach(window.clearTimeout);
    pushTimers = [];
    pushOpen = false;
    pushBusy = false;
    if (pushTerm) {
      pushTerm.classList.remove("on");
      pushTerm.style.width = "";
    }
    if (pushBtn) {
      pushBtn.setAttribute("aria-expanded", "false");
      pushBtn.focus({ preventScroll: true });
    }
  }
  if (pushBtn) {
    pushBtn.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (pushOpen) closePush();
      else runPush();
    });
    pushBtn.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        ev.stopPropagation();
        if (pushOpen) closePush();
        else runPush();
      }
    });
  }
  window.addEventListener("keydown", function (ev) {
    if (!pushOpen || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopImmediatePropagation(); closePush(); }
    else if ((ev.key === "Enter" || ev.key === " ") && pushOpen && !pushBusy) {
      if (document.activeElement && document.activeElement.closest && document.activeElement.closest("a")) return;
      ev.preventDefault();
      runPush();
    }
  }, true);
  document.addEventListener("pointerdown", function (ev) {
    if (!pushOpen || !pushTerm) return;
    if (pushBtn && pushBtn.contains(ev.target)) return;
    if (!pushTerm.contains(ev.target)) closePush();
  });
  window.addEventListener("resize", sizePush);

  paintMotion();
  drawFill(0);
  spinFill(pctNow);
  spinReadout(pctEl, pctEl.textContent, 960, 0);
  if (shipEl) spinReadout(shipEl, shipEl.textContent, 1020, 70);
  if (pushEl) spinReadout(pushEl, pushEl.textContent, 1080, 140);
  placeLine();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeLine);
  window.addEventListener("load", placeLine);
  score().then(activity);
  setInterval(function () { if (!document.hidden) activity(); }, 12 * 60_000);
})();

(function () {
  var games = [];
  var byId = {};
  var selected = 0;
  var shotIndex = 0;
  var cycleTimer = 0;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var grid = document.getElementById("grid");
  var play = document.getElementById("play");
  var shotEl = document.getElementById("play-shot");
  var bg = document.getElementById("play-bg");
  var swipeX = 0;

  function clickSnd() {
    if (reduce) return;
    try {
      var ctx = clickSnd.ctx || (clickSnd.ctx = new (window.AudioContext || window.webkitAudioContext)());
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var f = ctx.createBiquadFilter();
      o.type = "square";
      o.frequency.value = 2400;
      f.type = "lowpass";
      f.frequency.value = 2400;
      g.gain.value = 0.03;
      o.connect(f); f.connect(g); g.connect(ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.018);
      o.stop(ctx.currentTime + 0.02);
    } catch (e) {}
  }

  function creatorHref(game) {
    if (game.creator && game.creator.charAt(0) === "@") return "https://x.com/" + game.creator.slice(1);
    return game.creatorUrl || game.url;
  }

  function isPhone() {
    return window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 760px)").matches;
  }

  function cols() {
    if (window.matchMedia("(max-width: 760px)").matches) return 4;
    if (window.matchMedia("(min-width: 1280px)").matches) return 5;
    return 4;
  }

  function esc(text) {
    return String(text || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function launch(game) {
    if (!game) return;
    if (isPhone() && !game.phoneOk) {
      openPlay(game.id);
      return;
    }
    clickSnd();
    window.open(game.url, "_blank", "noopener,noreferrer");
  }

  function buildGrid() {
    grid.innerHTML = "";
    games.forEach(function (game, i) {
      var li = document.createElement("li");
      var wrap = document.createElement("div");
      wrap.className = "game";
      wrap.dataset.id = game.id;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "game-open";
      btn.dataset.id = game.id;
      btn.setAttribute("aria-label", game.title + ": open details");
      var cover = game.cover || game.icon;
      btn.innerHTML =
        '<span class="game-pkg"><i class="game-led" aria-hidden="true"></i><img class="game-ico" src="/arcade/' + esc(cover) + '" alt="" loading="eager" decoding="async"><span class="game-plate"><span class="game-name">' + esc(game.title) + '</span><span class="game-by">' + esc(game.creator) + "</span></span></span>" +
        '<span class="game-label"><span class="game-j">' + String(game.rank).padStart(2, "0") + '</span><span class="game-name">' + esc(game.title) + '</span><span class="game-by">' + esc(game.creator) + "</span></span>";
      btn.addEventListener("click", function () { openPlay(game.id); });
      btn.addEventListener("focus", function () { selected = i; routeTo(game.id); });
      btn.addEventListener("blur", function () { routeTo(""); });
      wrap.addEventListener("pointerenter", function () { routeTo(game.id); });
      wrap.addEventListener("pointerleave", function () { routeTo(""); });
      wrap.appendChild(btn);
      li.appendChild(wrap);
      grid.appendChild(li);
    });
    window.dispatchEvent(new Event("resize"));
    wireBoard();
  }

  function showShot(game) {
    var shot = game.shots[shotIndex % game.shots.length];
    shotEl.src = "/arcade/" + shot.full;
    shotEl.alt = game.title + " screenshot " + ((shotIndex % game.shots.length) + 1);
  }

  function stepShot(delta) {
    var game = games[selected];
    if (!game || game.shots.length < 2) return;
    shotIndex = (shotIndex + delta + game.shots.length) % game.shots.length;
    showShot(game);
    startCycle(game);
  }

  function startCycle(game) {
    stopCycle();
    if (reduce || game.shots.length < 2) return;
    cycleTimer = window.setInterval(function () {
      shotIndex = (shotIndex + 1) % game.shots.length;
      showShot(game);
    }, 4200);
  }

  function stopCycle() {
    if (cycleTimer) window.clearInterval(cycleTimer);
    cycleTimer = 0;
  }

  function openPlay(id) {
    var game = byId[id];
    if (!game) return;
    clickSnd();
    selected = games.indexOf(game);
    shotIndex = 0;
    document.getElementById("play-rank").textContent = String(game.rank).padStart(2, "0");
    document.getElementById("play-title").textContent = game.title.toUpperCase();
    var phone = isPhone();
    var desktopOnly = phone && !game.phoneOk;
    document.getElementById("play-badge").textContent = desktopOnly
      ? "BEST ON DESKTOP"
      : (game.phoneOk ? "PHONE · YES" : "PHONE · NO");
    document.getElementById("play-desc").textContent = game.description || "";
    document.getElementById("play-genre").textContent = (game.genre || "").toUpperCase();
    document.getElementById("play-ctrl").textContent = desktopOnly
      ? "BEST ON DESKTOP"
      : (game.phoneNote || "—").toUpperCase();
    var creator = document.getElementById("play-creator");
    creator.textContent = game.creator || "—";
    creator.href = creatorHref(game);
    var best = document.getElementById("play-best");
    if (best) {
      best.hidden = !desktopOnly;
      best.textContent = desktopOnly
        ? "Best on desktop. Game © " + (game.creator || "its creator") + "."
        : "";
    }
    var go = document.getElementById("play-go");
    go.href = game.url;
    go.hidden = desktopOnly;
    go.setAttribute("aria-label", "Launch " + game.title + " on " + game.domain);
    var source = document.getElementById("play-source");
    source.textContent = game.domain || "—";
    source.href = game.sourceUrl || game.url;
    bg.style.backgroundImage = "url(/arcade/" + (game.iconShot || game.shots[0].full) + ")";
    showShot(game);
    play.hidden = false;
    document.body.style.overflow = "hidden";
    document.getElementById("play-back").focus();
    startCycle(game);
    if (history.replaceState) history.replaceState(null, "", "#" + game.id);
  }

  function closePlay() {
    if (play.hidden) return;
    clickSnd();
    stopCycle();
    play.hidden = true;
    document.body.style.overflow = "";
    if (history.replaceState) history.replaceState(null, "", location.pathname);
    var btn = grid.querySelector('.game-open[data-id="' + games[selected].id + '"]');
    if (btn) btn.focus();
  }

  function move(step) {
    if (!games.length || !play.hidden) return;
    selected = Math.max(0, Math.min(games.length - 1, selected + step));
    var btn = grid.querySelector('.game-open[data-id="' + games[selected].id + '"]');
    if (btn) btn.focus();
  }

  document.getElementById("play-back").addEventListener("click", closePlay);
  document.getElementById("play-scrim").addEventListener("click", closePlay);
  document.getElementById("play-prev").addEventListener("click", function () { stepShot(-1); });
  document.getElementById("play-next").addEventListener("click", function () { stepShot(1); });
  document.getElementById("play-shot-wrap").addEventListener("pointerdown", function (e) { swipeX = e.clientX; });
  document.getElementById("play-shot-wrap").addEventListener("pointerup", function (e) {
    var dx = e.clientX - swipeX;
    if (Math.abs(dx) > 40) stepShot(dx < 0 ? 1 : -1);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { closePlay(); return; }
    if (!play.hidden) {
      if (e.key === "ArrowRight") { e.preventDefault(); stepShot(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); stepShot(-1); }
      return;
    }
    var n = cols();
    if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); move(n); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-n); }
    else if (e.key === "Enter" && e.shiftKey && games[selected]) {
      e.preventDefault();
      launch(games[selected]);
    } else if ((e.key === "Enter" || e.key === " ") && games[selected]) {
      var active = document.activeElement;
      if (active && active.classList.contains("game-open")) return;
      e.preventDefault();
      openPlay(games[selected].id);
    }
  });

  var live = document.getElementById("arcade-live");
  var hotId = "";
  var wireTimer = 0;
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function paused() {
    return motion.matches || document.hidden;
  }

  function syncPause() {
    document.body.classList.toggle("arcade-paused", paused());
  }

  function routeTo(id) {
    hotId = id || "";
    if (!live) return;
    var paths = live.querySelectorAll("[data-feed], [data-return]");
    for (var i = 0; i < paths.length; i++) {
      var feed = paths[i].getAttribute("data-feed");
      var back = paths[i].getAttribute("data-return");
      paths[i].classList.toggle("is-hot", !!(hotId && (feed === hotId || back === hotId || back === "chip")));
    }
    var tiles = grid.querySelectorAll(".game");
    for (var t = 0; t < tiles.length; t++) {
      var btn = tiles[t].querySelector(".game-open");
      tiles[t].classList.toggle("is-routed", !!(btn && btn.dataset.id === hotId));
    }
  }

  function box(el) {
    var r = el.getBoundingClientRect();
    var s = live.getBoundingClientRect();
    return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
  }

  function wireBoard() {
    if (!live) return;
    clearTimeout(wireTimer);
    wireTimer = setTimeout(drawBoard, 40);
  }

  function drawBoard() {
    if (!live) return;
    var chips = [document.querySelector(".ic1"), document.querySelector(".ic2")];
    var tiles = [].slice.call(grid.querySelectorAll(".game-pkg"));
    var host = live.parentElement || document.documentElement;
    var w = Math.max(host.clientWidth, document.documentElement.clientWidth);
    var h = Math.max(host.scrollHeight, host.clientHeight);
    live.setAttribute("width", w);
    live.setAttribute("height", h);
    live.setAttribute("viewBox", "0 0 " + w + " " + h);
    live.style.width = w + "px";
    live.style.height = h + "px";
    while (live.firstChild) live.removeChild(live.firstChild);
    if (!tiles.length || !chips[0]) return;

    var ns = "http://www.w3.org/2000/svg";
    function path(d, cls, feed, back) {
      var p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      p.setAttribute("class", cls);
      if (feed) p.setAttribute("data-feed", feed);
      if (back) p.setAttribute("data-return", back);
      live.appendChild(p);
      return p;
    }
    function led(x, y, delay) {
      var c = document.createElementNS(ns, "rect");
      c.setAttribute("x", x);
      c.setAttribute("y", y);
      c.setAttribute("width", 4);
      c.setAttribute("height", 4);
      c.setAttribute("class", "al-led");
      c.style.animationDelay = delay + "s";
      live.appendChild(c);
    }

    var u1 = chips[0] ? box(chips[0]) : null;
    var u2 = chips[1] ? box(chips[1]) : null;
    var u2Pins = null;
    var tileBoxes = tiles.map(box);
    var busY = Math.round(Math.min.apply(null, tileBoxes.map(function (b) { return b.y; })) - 16);
    var left = Math.round(Math.min.apply(null, tileBoxes.map(function (b) { return b.x; })));
    var right = Math.round(Math.max.apply(null, tileBoxes.map(function (b) { return b.x + b.w; })));
    var phone = window.matchMedia("(max-width: 760px)").matches;
    var pinCount = phone ? 5 : 8;
    var pinLen = phone ? 8 : 12;
    var pinInset = phone ? 14 : 22;
    var pinPitch = phone ? 12 : 15;
    var pinCenter = phone ? 2.5 : 3;

    function pinXs(chip) {
      var all = [];
      var start = chip.x + pinInset + pinCenter;
      var end = chip.x + chip.w - pinInset;
      for (var x = start; x < end; x += pinPitch) all.push(Math.round(x));
      if (!all.length) return [Math.round(chip.x + chip.w / 2)];
      var xs = [];
      var n = Math.min(pinCount, all.length);
      for (var i = 0; i < n; i++) {
        xs.push(all[Math.min(all.length - 1, Math.round((i + 0.5) * all.length / n - 0.5))]);
      }
      return xs;
    }

    function drop(x, y0, y1, delay, back) {
      var d = "M" + x + " " + Math.round(y0) + "V" + Math.round(y1);
      path(d, "al-trace", "", back);
      var pulse = path(d, "al-pulse", "", back);
      pulse.style.animationDelay = delay + "s";
    }

    if (u1 && u2) {
      var topPins = pinXs(u1);
      for (var p = 0; p < pinCount; p++) {
        drop(topPins[p], u1.y + u1.h + pinLen, u2.y - pinLen, p * 0.35, "chip");
      }
      var u2Pins = pinXs(u2);
      for (var q = 0; q < pinCount; q++) {
        drop(u2Pins[q], u2.y + u2.h + pinLen, busY, 0.4 + q * 0.28, "chip");
      }
      var leftGutter = Math.max(6, Math.round(Math.min(u2.x, left) - 10));
      var rightGutter = Math.min(w - 6, Math.round(Math.max(u2.x + u2.w, right) + 10));
      var sideY1 = Math.round(u1.y + u1.h * 0.45);
      var sideY2 = Math.round(u2.y + u2.h * 0.55);
      path("M" + Math.round(u1.x) + " " + sideY1 + "H" + leftGutter + "V" + busY, "al-trace");
      path("M" + Math.round(u1.x + u1.w) + " " + sideY1 + "H" + rightGutter + "V" + busY, "al-trace");
      path("M" + Math.round(u2.x) + " " + sideY2 + "H" + leftGutter + "V" + busY, "al-trace");
      path("M" + Math.round(u2.x + u2.w) + " " + sideY2 + "H" + rightGutter + "V" + busY, "al-trace");
      path("M" + Math.round(u1.x) + " " + sideY1 + "H" + leftGutter + "V" + busY, "al-pulse");
      path("M" + Math.round(u2.x + u2.w) + " " + sideY2 + "H" + rightGutter + "V" + busY, "al-pulse");
      led(Math.round(u1.x + 12), Math.round(u1.y + u1.h - 10), 0.2);
      led(Math.round(u2.x + u2.w - 16), Math.round(u2.y + u2.h - 10), 1.1);
    }

    path("M" + left + " " + busY + "H" + right, "al-bus", "", "chip");
    path("M" + left + " " + busY + "H" + right, "al-pulse al-bus-pulse", "", "chip");

    var chipJoin = u2Pins && u2Pins.length
      ? u2Pins[Math.floor(u2Pins.length / 2)]
      : (u2 ? Math.round(u2.x + u2.w / 2) : Math.round((left + right) / 2));
    var chipFoot = u2 ? Math.round(u2.y + u2.h + pinLen) : busY;
    tileBoxes.forEach(function (tile, i) {
      var id = tiles[i].parentNode.dataset.id;
      var x = Math.round(tile.x + tile.w / 2);
      var d = "M" + x + " " + busY + "V" + Math.round(tile.y);
      path(d, "al-trace al-feed", id);
      var pulse = path(d, "al-pulse al-feed", id);
      pulse.style.animationDelay = (i % 5) * 0.7 + "s";
      path("M" + x + " " + Math.round(tile.y) + "V" + busY + "H" + chipJoin + "V" + chipFoot, "al-return", "", id);
      if (i % 3 === 0) led(x - 2, busY - 2, (i % 7) * 0.35);
    });
    routeTo(hotId);
    syncPause();
  }

  document.addEventListener("visibilitychange", syncPause);
  if (motion.addEventListener) motion.addEventListener("change", syncPause);
  window.addEventListener("resize", wireBoard);
  syncPause();

  fetch("/arcade/games.json").then(function (r) { return r.json(); }).then(function (catalog) {
    games = catalog.games.slice().sort(function (a, b) { return a.rank - b.rank; });
    games.forEach(function (g) { byId[g.id] = g; });
    buildGrid();
    var hash = (location.hash || "").replace(/^#/, "");
    if (hash && byId[hash]) openPlay(hash);
  }).catch(function () {
    grid.innerHTML = "<li>GAME DATA DID NOT LOAD</li>";
  });
})();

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
    if (window.matchMedia("(max-width: 760px)").matches) return 2;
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
      paths[i].classList.toggle("is-hot", !!(hotId && (feed === hotId || back === hotId)));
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
    var frames = [].slice.call(document.querySelectorAll(".arcade-frame"));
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
    if (!tiles.length || !frames.length) return;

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

    var tileBoxes = tiles.map(box);
    var frameBoxes = frames.map(box);
    var labelBoxes = tiles.map(function (pkg) {
      var lab = pkg.parentNode.querySelector(".game-label");
      return lab && lab.offsetWidth ? box(lab) : null;
    });
    var comb = document.querySelector(".edge-comb");
    var fingers = comb ? [].slice.call(comb.querySelectorAll("i")).map(box) : [];
    var combTop = comb ? Math.round(box(comb).y) : Math.round(Math.max.apply(null, tileBoxes.map(function (b) { return b.y + b.h; })) + 18);
    var left = Math.round(Math.min.apply(null, tileBoxes.map(function (b) { return b.x; })));
    var right = Math.round(Math.max.apply(null, tileBoxes.map(function (b) { return b.x + b.w; })));
    var rowY = Math.min.apply(null, tileBoxes.map(function (b) { return b.y; }));
    var row = tileBoxes.filter(function (b) { return Math.abs(b.y - rowY) < 8; }).sort(function (a, b) { return a.x - b.x; });
    var lanes = [Math.max(6, left - 10)];
    for (var g = 0; g < row.length - 1; g++) {
      lanes.push(Math.round((row[g].x + row[g].w + row[g + 1].x) / 2));
    }
    lanes.push(Math.min(w - 6, right + 10));

    function nearest(list, value) {
      var best = list[0];
      for (var i = 1; i < list.length; i++) {
        if (Math.abs(list[i] - value) < Math.abs(best - value)) best = list[i];
      }
      return best;
    }
    function fingerX(x) {
      if (!fingers.length) return Math.round(x);
      var best = fingers[0];
      for (var i = 1; i < fingers.length; i++) {
        var cx = fingers[i].x + fingers[i].w / 2;
        var bx = best.x + best.w / 2;
        if (Math.abs(cx - x) < Math.abs(bx - x)) best = fingers[i];
      }
      return Math.round(best.x + best.w / 2);
    }
    function pulse(d, delay, feed, back) {
      var run = path(d, "al-pulse", feed, back);
      run.style.animationDelay = delay + "s";
      return run;
    }
    function sideLanes(tile) {
      var mid = tile.x + tile.w / 2;
      var leftLane = lanes[0];
      var rightLane = lanes[lanes.length - 1];
      for (var i = 0; i < lanes.length; i++) {
        if (lanes[i] <= mid && lanes[i] >= leftLane) leftLane = lanes[i];
        if (lanes[i] >= mid && lanes[i] <= rightLane) rightLane = lanes[i];
      }
      return { left: leftLane, right: rightLane };
    }

    var head = frameBoxes[0];
    var copy = frameBoxes[frameBoxes.length - 1];
    var collectY = Math.round(copy.y + copy.h + 12);
    frameBoxes.forEach(function (frame, i) {
      var x0 = Math.round(frame.x);
      var x1 = Math.round(frame.x + frame.w);
      var y0 = Math.round(frame.y);
      var y1 = Math.round(frame.y + frame.h);
      var cx = Math.round(frame.x + frame.w / 2);
      var cy = Math.round(frame.y + frame.h / 2);
      path("M" + cx + " " + (y0 - 10) + "V" + y0, "al-trace");
      path("M" + Math.max(6, x0 - 14) + " " + cy + "H" + x0, "al-trace");
      path("M" + x1 + " " + cy + "H" + Math.min(w - 6, x1 + 14), "al-trace");
      path("M" + cx + " " + y1 + "V" + (y1 + 10), "al-trace");
      if (i === 0 && frameBoxes.length > 1) {
        path("M" + cx + " " + (y1 + 8) + "V" + Math.round(frameBoxes[1].y), "al-trace al-bus");
      }
    });
    var copyCx = Math.round(copy.x + copy.w / 2);
    path("M" + copyCx + " " + Math.round(copy.y + copy.h) + "V" + collectY, "al-trace al-bus");
    path("M" + lanes[0] + " " + collectY + "H" + lanes[lanes.length - 1], "al-trace al-bus");
    pulse("M" + copyCx + " " + Math.round(head.y) + "V" + collectY, 0.2);

    lanes.forEach(function (lane, i) {
      var endX = fingerX(lane);
      var finger = fingers.length ? fingers.reduce(function (best, item) {
        return Math.abs(item.x + item.w / 2 - endX) < Math.abs(best.x + best.w / 2 - endX) ? item : best;
      }) : null;
      var endY = finger ? Math.round(finger.y) : combTop;
      var d = "M" + lane + " " + collectY + "V" + endY + "H" + endX + "V" + (endY + 6);
      path(d, "al-trace al-bus");
      pulse(d, 0.4 + i * 0.55);
    });

    tileBoxes.forEach(function (tile, i) {
      var id = tiles[i].parentNode.dataset.id;
      var sides = sideLanes(tile);
      var x0 = Math.round(tile.x);
      var x1 = Math.round(tile.x + tile.w);
      var y0 = Math.round(tile.y);
      var y1 = Math.round(tile.y + tile.h);
      var cx = Math.round(tile.x + tile.w / 2);
      var cy = Math.round(tile.y + tile.h / 2);
      var label = labelBoxes[i];
      var drop = label ? Math.round(label.y + label.h + 6) : y1 + 12;
      var escape = sides.left;
      if (Math.abs(sides.right - cx) < Math.abs(sides.left - cx)) escape = sides.right;
      path("M" + sides.left + " " + cy + "H" + x0, "al-trace al-feed", id);
      path("M" + x1 + " " + cy + "H" + sides.right, "al-trace al-feed", id);
      path("M" + cx + " " + (y0 - 10) + "V" + y0, "al-trace al-feed", id);
      path("M" + cx + " " + y0 + "V" + (y0 - 10) + "H" + sides.left + "V" + cy, "al-return", "", id);
      if (label) {
        path("M" + cx + " " + y1 + "V" + (y1 + 3) + "H" + escape + "V" + drop, "al-trace al-feed", id);
      } else {
        path("M" + cx + " " + y1 + "V" + drop + "H" + escape, "al-trace al-feed", id);
      }
      var feed = "M" + escape + " " + collectY + "V" + cy + "H" + (escape === sides.left ? x0 : x1);
      pulse(feed, (i % 6) * 0.7, id);
      if (i % 2 === 0) led(escape - 2, cy - 2, (i % 7) * 0.4);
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

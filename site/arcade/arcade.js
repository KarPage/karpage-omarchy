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
  var sys = null;
  var sweepTimer = 0;
  var checkArmed = false;
  var refreshTimer = 0;
  var boardScroll = 0;
  var boardFocusId = "";
  var detailFromDeepLink = false;
  var openDetailId = "";

  function pageMode() {
    return window.matchMedia("(max-width: 1023px)").matches;
  }

  function syncChromeInset() {
    var inset = 0;
    var vv = window.visualViewport;
    if (vv) inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty("--arcade-chrome-bottom", inset + "px");
  }

  function setDetailChrome(on) {
    document.body.classList.toggle("arcade-detail", !!on && pageMode());
    if (on && pageMode()) {
      play.setAttribute("aria-modal", "false");
      play.removeAttribute("role");
      syncChromeInset();
    } else {
      play.setAttribute("aria-modal", "true");
      play.setAttribute("role", "dialog");
    }
  }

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
    return 4;
  }

  function esc(text) {
    return String(text || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function modeList(game) {
    var modes = (game && game.modes) || [];
    return modes.filter(function (mode) { return !!mode; }).slice(0, 3);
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
      btn.setAttribute("aria-label", game.title + (game.category ? ", " + game.category : "") + ": open details");
      var cover = game.cover || game.icon;
      var cat = game.category ? '<span class="game-cat">' + esc(game.category) + "</span>" : "";
      var modes = modeList(game);
      var subs = '<span class="game-subs">' + (modes.length > 1
        ? modes.map(function (mode) {
            return '<span class="game-sub">' + esc(mode) + "</span>";
          }).join("")
        : "") + "</span>";
      var verdict = judge(game);
      var stat = '<span class="game-stat" data-state="' + verdict.state + '" aria-hidden="true"><i class="game-lamp"></i><b>CHECK</b></span>';
      btn.innerHTML =
        '<span class="game-pkg"><i class="game-led" aria-hidden="true"></i>' + cat + stat + subs + '<img class="game-ico" src="/arcade/' + esc(cover) + '" alt="" loading="eager" decoding="async"><span class="game-plate"><span class="game-name">' + esc(game.title) + '</span><span class="game-by">' + esc(game.creator) + "</span></span></span>" +
        '<span class="game-label"><span class="game-j">' + String(game.rank).padStart(2, "0") + '</span><span class="game-name">' + esc(game.title) + '</span><span class="game-by">' + esc(game.creator) + "</span></span>";
      btn.addEventListener("click", function () { openPlay(game.id); });
      btn.addEventListener("focus", function () { selected = i; routeTo(game.id); });
      btn.addEventListener("blur", function () {
        var active = document.activeElement;
        if (active && active.classList.contains("game-open")) routeTo(active.dataset.id);
        else if (!hoverId) routeTo("");
      });
      wrap.addEventListener("pointerenter", function () { hoverId = game.id; routeTo(game.id); });
      wrap.addEventListener("pointerleave", function () {
        if (hoverId === game.id) hoverId = "";
        var active = document.activeElement;
        if (active && active.classList.contains("game-open")) routeTo(active.dataset.id);
        else routeTo("");
      });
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
    var thumbs = document.querySelectorAll("#play-thumbs .play-thumb");
    for (var i = 0; i < thumbs.length; i++) {
      thumbs[i].classList.toggle("is-on", i === (shotIndex % game.shots.length));
    }
  }

  function paintThumbs(game) {
    var host = document.getElementById("play-thumbs");
    if (!host) return;
    host.innerHTML = "";
    host.dataset.count = String(game.shots.length);
    game.shots.forEach(function (shot, i) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "play-thumb" + (i === shotIndex ? " is-on" : "");
      btn.setAttribute("aria-label", "Show screenshot " + (i + 1));
      var img = document.createElement("img");
      img.src = "/arcade/" + shot.thumb;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      btn.appendChild(img);
      btn.addEventListener("click", function () {
        shotIndex = i;
        showShot(game);
        startCycle(game);
      });
      host.appendChild(btn);
    });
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

  function openPlay(id, opts) {
    var game = byId[id];
    if (!game) return;
    opts = opts || {};
    var page = pageMode();
    var already = !play.hidden && openDetailId === id;
    if (!already) clickSnd();
    if (page && play.hidden) {
      if (!opts.fromRoute) {
        boardScroll = window.scrollY || window.pageYOffset || 0;
        boardFocusId = id;
        detailFromDeepLink = !!opts.deepLink;
      } else if (!boardFocusId) {
        boardScroll = window.scrollY || window.pageYOffset || 0;
        boardFocusId = id;
      }
    }
    selected = games.indexOf(game);
    openDetailId = id;
    shotIndex = 0;
    document.getElementById("play-rank").textContent = String(game.rank).padStart(2, "0");
    document.getElementById("play-title").textContent = game.title.toUpperCase();
    var phone = isPhone();
    var desktopOnly = phone && !game.phoneOk;
    document.getElementById("play-badge").textContent = phone
      ? (game.phoneOk ? "PLAY ON YOUR DEVICE" : "NOT AVAILABLE ON MOBILE")
      : (game.phoneOk ? "PHONE OK" : "PHONE NO");
    document.getElementById("play-cat").textContent = (game.category || game.genre || "").toUpperCase();
    var modeHost = document.getElementById("play-mode-tags");
    var headerModes = modeList(game);
    if (modeHost) {
      modeHost.hidden = headerModes.length < 2;
      modeHost.innerHTML = headerModes.length > 1
        ? headerModes.map(function (mode) {
            return '<span class="badge play-mode">' + esc(mode) + "</span>";
          }).join("")
        : "";
    }
    document.getElementById("play-desc").textContent = game.description || "";
    document.getElementById("play-genre").textContent = (game.category || game.genre || "").toUpperCase();
    fillSpec(game);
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
    var dockState = document.getElementById("play-dock-state");
    go.href = game.url;
    go.hidden = desktopOnly;
    go.setAttribute("aria-label", "Launch " + game.title + " on " + game.domain);
    if (dockState) {
      dockState.hidden = !desktopOnly;
      dockState.textContent = "NOT AVAILABLE ON MOBILE";
    }
    var source = document.getElementById("play-source");
    source.textContent = game.domain || "—";
    source.href = game.sourceUrl || game.url;
    bg.style.backgroundImage = "url(/arcade/" + (game.iconShot || game.shots[0].full) + ")";
    paintThumbs(game);
    var many = game.shots.length > 1;
    document.getElementById("play-prev").hidden = !many;
    document.getElementById("play-next").hidden = !many;
    showShot(game);
    play.hidden = false;
    setDetailChrome(page);
    if (page) {
      document.body.style.overflow = "";
      window.scrollTo(0, 0);
    } else {
      document.body.style.overflow = "hidden";
    }
    paintFocus();
    document.getElementById("play-back").focus({ preventScroll: true });
    startCycle(game);
    if (page && !opts.fromRoute && history.pushState) {
      history.pushState({ arcade: "detail", id: game.id, scrollY: boardScroll, focusId: boardFocusId }, "", "#" + game.id);
    } else if (!page && history.replaceState) {
      history.replaceState(null, "", "#" + game.id);
    }
  }

  function holdBoardScroll(y) {
    function jump() {
      window.scrollTo({ top: y, left: 0, behavior: "instant" });
    }
    var n = 0;
    function tick() {
      jump();
      n += 1;
      if (n < 16) window.requestAnimationFrame(tick);
    }
    jump();
    tick();
    window.setTimeout(jump, 120);
    window.setTimeout(jump, 360);
    window.setTimeout(jump, 700);
  }

  function restoreBoard() {
    var focusId = boardFocusId || (games[selected] && games[selected].id) || "";
    var y = boardScroll;
    var deep = detailFromDeepLink;
    setDetailChrome(false);
    play.hidden = true;
    openDetailId = "";
    document.body.style.overflow = "";
    var btn = focusId ? grid.querySelector('.game-open[data-id="' + focusId + '"]') : null;
    if (deep && btn) {
      btn.scrollIntoView({ block: "center" });
    } else {
      window.scrollTo(0, y);
    }
    if (btn) btn.focus({ preventScroll: true });
    else paintFocus();
    if (!deep) holdBoardScroll(y);
    detailFromDeepLink = false;
  }

  function closePlay(opts) {
    opts = opts || {};
    if (play.hidden) return;
    if (pageMode() && !opts.fromRoute && history.state && history.state.arcade === "detail") {
      history.back();
      return;
    }
    clickSnd();
    stopCycle();
    if (pageMode()) {
      restoreBoard();
      if (!opts.fromRoute && history.replaceState) history.replaceState(null, "", location.pathname + location.search);
      return;
    }
    play.hidden = true;
    openDetailId = "";
    setDetailChrome(false);
    document.body.style.overflow = "";
    if (history.replaceState) history.replaceState(null, "", location.pathname);
    var btn = grid.querySelector('.game-open[data-id="' + games[selected].id + '"]');
    if (btn) btn.focus();
    else paintFocus();
  }

  function routeDetail() {
    var hash = (location.hash || "").replace(/^#/, "");
    if (hash && byId[hash]) {
      if (play.hidden || openDetailId !== hash) openPlay(hash, { fromRoute: true });
      return;
    }
    if (!play.hidden) closePlay({ fromRoute: true });
  }

  function move(step) {
    if (!games.length || !play.hidden) return;
    selected = Math.max(0, Math.min(games.length - 1, selected + step));
    var btn = grid.querySelector('.game-open[data-id="' + games[selected].id + '"]');
    if (btn) btn.focus();
  }

  document.getElementById("play-details-toggle").addEventListener("click", function () {
    var details = document.getElementById("play-details");
    var open = details.hidden;
    details.hidden = !open;
    this.setAttribute("aria-expanded", open ? "true" : "false");
    this.textContent = open ? "hide details" : "details";
  });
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
  var sig = document.getElementById("arcade-sig");
  var kcur = document.getElementById("arcade-kcur");
  var hotId = "";
  var hoverId = "";
  var wireTimer = 0;
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var board = { paths: [], dots: [], cards: [], raf: 0, last: 0, ctx: null, w: 0, h: 0 };

  function paused() {
    return motion.matches || document.hidden;
  }

  function syncPause() {
    document.body.classList.toggle("arcade-paused", paused());
    if (paused()) stopMotion();
    else startMotion();
  }

  function paintFocus() {
    if (!kcur) return;
    var pkg = hotId ? grid.querySelector('.game[data-id="' + hotId + '"] .game-pkg') : null;
    if (!pkg || !play.hidden) {
      kcur.classList.remove("on", "go");
      return;
    }
    var host = kcur.offsetParent || document.documentElement;
    var r = pkg.getBoundingClientRect();
    var s = host.getBoundingClientRect();
    var x = Math.round(r.left - s.left - 4);
    var y = Math.round(r.top - s.top - 4);
    var w = Math.round(r.width + 8);
    var h = Math.round(r.height + 8);
    var moved = kcur.classList.contains("on");
    kcur.style.width = w + "px";
    kcur.style.height = h + "px";
    kcur.style.transform = "translate(" + x + "px," + y + "px)";
    kcur.classList.add("on");
    if (moved) kcur.classList.add("go");
  }

  function routeTo(id) {
    hotId = id || "";
    if (live) {
      var paths = live.querySelectorAll("[data-feed]");
      for (var i = 0; i < paths.length; i++) {
        paths[i].classList.toggle("is-hot", !!(hotId && paths[i].getAttribute("data-feed") === hotId));
      }
    }
    var tiles = grid.querySelectorAll(".game");
    for (var t = 0; t < tiles.length; t++) {
      var btn = tiles[t].querySelector(".game-open");
      tiles[t].classList.toggle("is-routed", !!(btn && btn.dataset.id === hotId));
    }
    paintFocus();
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

  function keyOf(x, y) {
    return (x | 0) + "," + (y | 0);
  }

  function drawBoard() {
    if (!live) return;
    var u1 = document.querySelector(".ic1");
    var u2 = document.querySelector(".ic2");
    var keys = document.querySelector(".keys");
    var tiles = [].slice.call(grid.querySelectorAll(".game-pkg"));
    var host = document.documentElement;
    var w = Math.max(document.body.scrollWidth, host.scrollWidth, host.clientWidth);
    var h = Math.max(document.body.scrollHeight, host.scrollHeight, host.clientHeight);
    live.setAttribute("width", w);
    live.setAttribute("height", h);
    live.setAttribute("viewBox", "0 0 " + w + " " + h);
    live.style.width = w + "px";
    live.style.height = h + "px";
    if (sig) {
      sig.width = w;
      sig.height = h;
      sig.style.width = w + "px";
      sig.style.height = h + "px";
    }
    while (live.firstChild) live.removeChild(live.firstChild);
    board.paths = [];
    board.dots = [];
    board.cards = [];
    board.w = w;
    board.h = h;
    if (!tiles.length || !u1 || !u2) return;

    var ns = "http://www.w3.org/2000/svg";
    var phone = window.matchMedia("(max-width: 760px)").matches;
    function addPath(pts, cls, feed) {
      if (pts.length < 2) return null;
      var d = "M" + Math.round(pts[0][0]) + " " + Math.round(pts[0][1]);
      for (var i = 1; i < pts.length; i++) d += "L" + Math.round(pts[i][0]) + " " + Math.round(pts[i][1]);
      var p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      p.setAttribute("class", cls);
      if (feed) p.setAttribute("data-feed", feed);
      live.appendChild(p);
      var segs = [];
      var len = 0;
      for (var s = 1; s < pts.length; s++) {
        var dx = pts[s][0] - pts[s - 1][0];
        var dy = pts[s][1] - pts[s - 1][1];
        var sl = Math.sqrt(dx * dx + dy * dy) || 0.001;
        segs.push({ x0: pts[s - 1][0], y0: pts[s - 1][1], dx: dx, dy: dy, len: sl, at: len });
        len += sl;
      }
      var rec = {
        pts: pts,
        segs: segs,
        len: len,
        feed: feed || "",
        through: cls.indexOf("al-through") >= 0,
        header: cls.indexOf("al-head") >= 0,
        a: keyOf(pts[0][0], pts[0][1]),
        b: keyOf(pts[pts.length - 1][0], pts[pts.length - 1][1])
      };
      board.paths.push(rec);
      return rec;
    }
    function via(x, y) {
      var size = phone ? 4 : 5;
      var r = document.createElementNS(ns, "rect");
      r.setAttribute("x", Math.round(x) - (size / 2));
      r.setAttribute("y", Math.round(y) - (size / 2));
      r.setAttribute("width", size);
      r.setAttribute("height", size);
      r.setAttribute("class", "al-via");
      live.appendChild(r);
    }
    function pad(x, y) {
      var r = document.createElementNS(ns, "rect");
      r.setAttribute("x", Math.round(x) - 3);
      r.setAttribute("y", Math.round(y) - 3);
      r.setAttribute("width", 6);
      r.setAttribute("height", 6);
      r.setAttribute("class", "al-pad");
      live.appendChild(r);
    }
    function rotor(x, y) {
      var g = document.createElementNS(ns, "g");
      g.setAttribute("class", "al-rotor");
      g.setAttribute("transform", "translate(" + Math.round(x) + " " + Math.round(y) + ")");
      var a = document.createElementNS(ns, "rect");
      a.setAttribute("x", -5);
      a.setAttribute("y", -5);
      a.setAttribute("width", 10);
      a.setAttribute("height", 10);
      var b = document.createElementNS(ns, "path");
      b.setAttribute("d", "M-7 0H7M0-7V7");
      g.appendChild(a);
      g.appendChild(b);
      live.appendChild(g);
    }
    function chamfer(x1, y1, x2, y2, cut) {
      x1 = Math.round(x1); y1 = Math.round(y1); x2 = Math.round(x2); y2 = Math.round(y2);
      if (x1 === x2 || y1 === y2) return [[x1, y1], [x2, y2]];
      var sx = x2 > x1 ? 1 : -1;
      var sy = y2 > y1 ? 1 : -1;
      var c = Math.min(cut || 10, Math.abs(x2 - x1), Math.abs(y2 - y1));
      return [[x1, y1], [x2 - sx * c, y1], [x2, y1 + sy * c], [x2, y2]];
    }

    var u1b = box(u1);
    var u2b = box(u2);
    var keysOn = keys && keys.offsetWidth && getComputedStyle(keys).display !== "none";
    var keysB = keysOn ? box(keys) : null;
    var tileBoxes = tiles.map(box);
    var labelBoxes = tiles.map(function (pkg) {
      var lab = pkg.parentNode.parentNode.querySelector(".game-label");
      return lab && lab.offsetWidth ? box(lab) : null;
    });
    var rows = [];
    tileBoxes.forEach(function (tile, i) {
      var row = rows.filter(function (item) { return Math.abs(item.y - tile.y) < 8; })[0];
      if (!row) {
        row = { y: tile.y, ids: [] };
        rows.push(row);
      }
      row.ids.push(i);
    });
    rows.sort(function (a, b) { return a.y - b.y; });
    rows.forEach(function (row) {
      row.ids.sort(function (a, b) { return tileBoxes[a].x - tileBoxes[b].x; });
      var first = tileBoxes[row.ids[0]];
      var last = tileBoxes[row.ids[row.ids.length - 1]];
      row.left = Math.max(8, Math.round(first.x - 14));
      row.right = Math.min(w - 8, Math.round(last.x + last.w + 14));
      row.top = Math.round(first.y - 12);
      row.bot = Math.round(first.y + first.h + 12);
      row.ids.forEach(function (id) {
        var lab = labelBoxes[id];
        if (lab) row.bot = Math.max(row.bot, Math.round(lab.y + lab.h + 10));
      });
      row.lanes = [row.left];
      for (var g = 0; g < row.ids.length - 1; g++) {
        var a = tileBoxes[row.ids[g]];
        var b = tileBoxes[row.ids[g + 1]];
        row.lanes.push(Math.round((a.x + a.w + b.x) / 2));
      }
      row.lanes.push(row.right);
    });

    var collectY = Math.round((keysB ? keysB.y + keysB.h : u2b.y + u2b.h) + 16);
    var u2cx = Math.round(u2b.x + u2b.w / 2);
    var u1cx = Math.round(u1b.x + u1b.w / 2);
    var bar = document.querySelector(".bar");
    var barb = bar ? box(bar) : { x: 0, y: 0, w: w, h: 36 };
    var railL = Math.max(4, Math.round(Math.min(u1b.x, barb.x, 16) - 10));
    var railR = Math.min(w - 4, Math.round(Math.max(u1b.x + u1b.w, barb.x + barb.w, w - 16) + 10));
    var topY = 3;
    function aroundPanel(b, pad) {
      var x0 = Math.round(b.x - pad);
      var y0 = Math.round(b.y - pad);
      var x1 = Math.round(b.x + b.w + pad);
      var y1 = Math.round(b.y + b.h + pad);
      var mid = Math.round(b.y + b.h / 2);
      addPath([[x0, y0], [x1, y0]], "al-trace al-bus al-head");
      addPath([[x1, y0], [x1, y1]], "al-trace al-bus al-head");
      addPath([[x1, y1], [x0, y1]], "al-trace al-bus al-head");
      addPath([[x0, y1], [x0, y0]], "al-trace al-bus al-head");
      addPath([[railL, mid], [x0, mid]], "al-trace al-feed al-head");
      addPath([[x1, mid], [railR, mid]], "al-trace al-feed al-head");
      via(x0, y0);
      via(x1, y0);
      via(x0, y1);
      via(x1, y1);
      return { x0: x0, y0: y0, x1: x1, y1: y1, mid: mid };
    }
    addPath([[railL, topY], [railR, topY]], "al-trace al-bus al-head");
    addPath([[railL, topY], [railL, collectY]], "al-trace al-bus al-head");
    addPath([[railR, topY], [railR, collectY]], "al-trace al-bus al-head");
    addPath([[railL, Math.round(barb.y + barb.h + 6)], [railR, Math.round(barb.y + barb.h + 6)]], "al-trace al-head");
    via(railL, topY);
    via(railR, topY);
    var u1o = aroundPanel(u1b, phone ? 6 : 8);
    var u2o = aroundPanel(u2b, phone ? 6 : 8);
    addPath([[u1cx, u1o.y1], [u1cx, u2o.y0]], "al-trace al-bus al-head");
    if (keysB) {
      var keysO = aroundPanel(keysB, phone ? 4 : 6);
      addPath([[u2cx, u2o.y1], [u2cx, keysO.y0]], "al-trace al-bus al-head");
      addPath([[u2cx, keysO.y1], [u2cx, collectY]], "al-trace al-bus al-head");
    } else {
      addPath([[u2cx, u2o.y1], [u2cx, collectY]], "al-trace al-bus al-head");
    }
    addPath([[u1cx, Math.round(u1b.y + u1b.h)], [u1cx, Math.round(u2b.y)]], "al-trace al-bus");
    addPath([[Math.round(u1b.x - 16), Math.round(u1b.y + u1b.h / 2)], [Math.round(u1b.x), Math.round(u1b.y + u1b.h / 2)]], "al-trace al-feed");
    addPath([[Math.round(u1b.x + u1b.w), Math.round(u1b.y + u1b.h / 2)], [Math.round(u1b.x + u1b.w + 16), Math.round(u1b.y + u1b.h / 2)]], "al-trace al-feed");
    addPath([[u2cx, Math.round(u2b.y + u2b.h)], [u2cx, collectY]], "al-trace al-bus");
    via(u1cx, Math.round(u1b.y + u1b.h));
    via(u2cx, collectY);

    var gridLeft = rows[0].left;
    var gridRight = rows[0].right;
    addPath([[railL, collectY], [gridLeft, collectY]], "al-trace al-bus al-head");
    addPath([[railR, collectY], [gridRight, collectY]], "al-trace al-bus al-head");
    addPath(chamfer(u2cx, collectY, gridLeft, collectY, 12).concat([[gridLeft, rows[0].top]]), "al-trace al-bus");
    addPath([[gridLeft, collectY], [gridRight, collectY]], "al-trace al-bus");
    addPath(chamfer(u2cx, collectY, gridRight, collectY, 12).concat([[gridRight, rows[0].top]]), "al-trace al-bus");
    rotor(gridLeft, collectY);
    rotor(gridRight, collectY);

    rows.forEach(function (row, ri) {
      addPath([[row.left, row.top], [row.right, row.top]], "al-trace al-bus");
      addPath([[row.left, row.bot], [row.right, row.bot]], "al-trace al-bus");
      addPath([[row.left, row.top], [row.left, row.bot]], "al-trace al-bus");
      addPath([[row.right, row.top], [row.right, row.bot]], "al-trace al-bus");
      via(row.left, row.top);
      via(row.right, row.top);
      via(row.left, row.bot);
      via(row.right, row.bot);
      if (ri < rows.length - 1) {
        addPath([[row.left, row.bot], [row.left, rows[ri + 1].top]], "al-trace al-bus");
        addPath([[row.right, row.bot], [row.right, rows[ri + 1].top]], "al-trace al-bus");
      }
      row.lanes.forEach(function (lane) {
        via(lane, row.top);
        via(lane, row.bot);
      });
    });

    tileBoxes.forEach(function (tile, i) {
      var id = tiles[i].parentNode.parentNode.dataset.id;
      var row = rows.filter(function (item) { return item.ids.indexOf(i) >= 0; })[0];
      var x0 = Math.round(tile.x);
      var x1 = Math.round(tile.x + tile.w);
      var y0 = Math.round(tile.y);
      var y1 = Math.round(tile.y + tile.h);
      var cx = Math.round(tile.x + tile.w / 2);
      var cy = Math.round(tile.y + tile.h / 2);
      var label = labelBoxes[i];
      var leftLane = row.lanes[0];
      var rightLane = row.lanes[row.lanes.length - 1];
      for (var li = 0; li < row.lanes.length; li++) {
        if (row.lanes[li] <= cx) leftLane = row.lanes[li];
        if (row.lanes[li] >= cx && rightLane === row.lanes[row.lanes.length - 1]) rightLane = row.lanes[li];
        if (row.lanes[li] >= cx && row.lanes[li] < rightLane) rightLane = row.lanes[li];
      }
      addPath([[leftLane, cy], [x0, cy]], "al-stub al-feed", id);
      addPath([[x1, cy], [rightLane, cy]], "al-stub al-feed", id);
      addPath([[cx, row.top], [cx, y0]], "al-stub al-feed", id);
      if (label) {
        var escape = Math.abs(rightLane - cx) <= Math.abs(leftLane - cx) ? rightLane : leftLane;
        addPath([[cx, y1], [cx, y1 + 6], [escape, y1 + 6], [escape, row.bot]], "al-stub al-feed", id);
      } else {
        addPath([[cx, y1], [cx, row.bot]], "al-stub al-feed", id);
      }
      pad(x0 - 7, y0 - 7);
      pad(x1 + 1, y0 - 7);
      pad(x0 - 7, y1 + 1);
      pad(x1 + 1, y1 + 1);
      addPath(chamfer(x0 - 7, y0 - 4, leftLane, row.top, 8), "al-trace");
      addPath(chamfer(x1 + 7, y0 - 4, rightLane, row.top, 8), "al-trace");
      via(cx, y0);
      via(cx, y1);
      via(x0, cy);
      via(x1, cy);
      var catEl = tiles[i].querySelector(".game-cat");
      var catBox = catEl ? box(catEl) : null;
      var tagX = catBox ? Math.round(catBox.x + catBox.w * 0.55) : Math.round(x0 + 18);
      var tagY = catBox ? Math.round(catBox.y + catBox.h * 0.5) : Math.round(y0 + 10);
      addPath([[x0, cy], [x0 + 2, cy], [x0 + 2, y0 + 2], [x1 - 2, y0 + 2], [x1 - 2, cy], [x1, cy]], "al-trace al-through al-feed", id);
      addPath([[cx, y0], [cx, y0 + 2], [x0 + 2, y0 + 2], [x0 + 2, y1 - 2], [cx, y1 - 2], [cx, y1]], "al-trace al-through al-feed", id);
      if (catBox) {
        pad(Math.round(catBox.x + catBox.w + (phone ? 12 : 16)), tagY);
      }
      var statEl = tiles[i].querySelector(".game-stat");
      if (statEl) {
        var statBox = box(statEl);
        pad(Math.round(statBox.x - (phone ? 8 : 12)), Math.round(statBox.y + statBox.h * 0.5));
      }
      board.cards.push({ id: id, el: tiles[i], x0: x0, y0: y0, x1: x1, y1: y1, cx: cx, cy: cy, tagX: tagX, tagY: tagY });
      var col = row.ids.indexOf(i);
      if (col < row.ids.length - 1) {
        var next = tileBoxes[row.ids[col + 1]];
        addPath([[x1, cy], [Math.round(next.x), cy]], "al-trace al-feed", id);
      }
      var rowIndex = rows.indexOf(row);
      if (rowIndex < rows.length - 1) {
        var belowRow = rows[rowIndex + 1];
        var belowId = belowRow.ids[Math.min(col, belowRow.ids.length - 1)];
        var below = tileBoxes[belowId];
        if (label) {
          var side = Math.abs(rightLane - cx) <= Math.abs(leftLane - cx) ? rightLane : leftLane;
          addPath([[cx, row.bot], [side, row.bot], [side, belowRow.top], [Math.round(below.x + below.w / 2), belowRow.top]], "al-trace al-feed", id);
        } else {
          addPath([[cx, y1], [cx, Math.round(below.y)]], "al-trace al-feed", id);
        }
      }
    });

    if (!phone) {
      rotor(rows[0].left, rows[0].bot);
      if (rows[1]) rotor(rows[1].right, rows[1].top);
    }
    routeTo(hotId);
    seedDots();
    syncPause();
    paintFocus();
  }

  function pointOn(path, dist) {
    if (dist <= 0) return { x: path.pts[0][0], y: path.pts[0][1] };
    if (dist >= path.len) return { x: path.pts[path.pts.length - 1][0], y: path.pts[path.pts.length - 1][1] };
    for (var i = 0; i < path.segs.length; i++) {
      var s = path.segs[i];
      if (dist <= s.at + s.len) {
        var t = (dist - s.at) / s.len;
        return { x: s.x0 + s.dx * t, y: s.y0 + s.dy * t };
      }
    }
    return { x: path.pts[path.pts.length - 1][0], y: path.pts[path.pts.length - 1][1] };
  }

  function seedDots() {
    board.dots = [];
    if (!board.paths.length || paused()) return;
    var phone = window.matchMedia("(max-width: 760px)").matches;
    var n = phone ? 5 : 16;
    var through = board.paths.filter(function (path) { return path.through; });
    var header = board.paths.filter(function (path) { return path.header; });
    for (var i = 0; i < n; i++) {
      var path;
      if (header.length && i < (phone ? 2 : 5)) path = header[i % header.length];
      else if (i < through.length && i % 2 === 0) path = through[i % through.length];
      else path = board.paths[(i * 3) % board.paths.length];
      board.dots.push({
        path: path,
        dist: (path.len * ((i * 0.17) % 1)),
        dir: i % 2 ? 1 : -1,
        speed: path.through ? (phone ? 36 : 52) : (phone ? 24 + (i % 3) * 5 : 32 + (i % 5) * 6),
        hot: false
      });
    }
  }

  function flashCard(path, atEnd) {
    if (!path.feed) return;
    var card = null;
    for (var i = 0; i < board.cards.length; i++) if (board.cards[i].id === path.feed) card = board.cards[i];
    if (!card) return;
    card.el.classList.add("sig-hit");
    window.setTimeout(function () {
      card.el.classList.remove("sig-hit");
    }, 180);
  }

  function handoff(dot) {
    var path = dot.path;
    var endKey = dot.dir > 0 ? path.b : path.a;
    flashCard(path, dot.dir > 0);
    var choices = [];
    for (var i = 0; i < board.paths.length; i++) {
      var other = board.paths[i];
      if (other === path) continue;
      if (other.a === endKey || other.b === endKey) choices.push(other);
    }
    if (hotId) {
      var hot = choices.filter(function (p) { return p.feed === hotId; });
      if (hot.length && Math.random() < 0.7) choices = hot;
    }
    if (!choices.length) {
      dot.dir *= -1;
      dot.dist = dot.dir > 0 ? 0 : path.len;
      return;
    }
    var next = choices[(Math.random() * choices.length) | 0];
    dot.path = next;
    if (next.a === endKey) {
      dot.dir = 1;
      dot.dist = 0;
    } else {
      dot.dir = -1;
      dot.dist = next.len;
    }
  }

  function stopMotion() {
    if (board.raf) cancelAnimationFrame(board.raf);
    board.raf = 0;
    if (board.ctx) board.ctx.clearRect(0, 0, board.w, board.h);
  }

  function startMotion() {
    if (!sig || paused() || board.raf || !board.paths.length) return;
    board.ctx = sig.getContext("2d");
    board.last = 0;
    board.raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    board.raf = 0;
    if (paused() || !board.ctx) {
      if (board.ctx) board.ctx.clearRect(0, 0, board.w, board.h);
      return;
    }
    var dt = board.last ? Math.min(0.05, (now - board.last) / 1000) : 0.016;
    board.last = now;
    var ctx = board.ctx;
    ctx.clearRect(0, 0, board.w, board.h);
    var lit = {};
    for (var c = 0; c < board.cards.length; c++) {
      board.cards[c].el.classList.remove("sig-through", "sig-tag");
    }
    var phoneNow = window.matchMedia("(max-width: 760px)").matches;
    var cap = phoneNow ? 8 : 20;
    if (hotId && board.dots.length < cap && Math.random() < 0.06) {
      var hotPaths = board.paths.filter(function (p) { return p.feed === hotId; });
      if (hotPaths.length) {
        var hp = hotPaths[(Math.random() * hotPaths.length) | 0];
        board.dots.push({ path: hp, dist: 0, dir: 1, speed: 44, hot: true });
      }
    }
    for (var i = 0; i < board.dots.length; i++) {
      var dot = board.dots[i];
      dot.dist += dot.dir * dot.speed * dt;
      if (dot.dist >= dot.path.len || dot.dist <= 0) handoff(dot);
      var p = pointOn(dot.path, Math.max(0, Math.min(dot.path.len, dot.dist)));
      var hot = dot.hot || (hotId && dot.path.feed === hotId);
      ctx.fillStyle = hot ? "rgba(214,255,232,0.16)" : "rgba(168,232,206,0.14)";
      ctx.fillRect((p.x - 2) | 0, (p.y - 2) | 0, 4, 4);
      ctx.fillStyle = hot || dot.path.through ? "rgba(236,255,246,0.86)" : "rgba(214,242,228,0.8)";
      ctx.fillRect((p.x - 1) | 0, (p.y - 1) | 0, 2, 2);
      if (dot.path.through && dot.path.feed) {
        lit[dot.path.feed] = lit[dot.path.feed] || { tag: false };
        var card = null;
        for (var k = 0; k < board.cards.length; k++) if (board.cards[k].id === dot.path.feed) card = board.cards[k];
        if (card && p.x <= card.x0 + 28 && p.y <= card.y0 + 28) lit[dot.path.feed].tag = true;
      }
    }
    for (var id in lit) {
      for (var n = 0; n < board.cards.length; n++) {
        if (board.cards[n].id !== id) continue;
        if (lit[id].tag) board.cards[n].el.classList.add("sig-tag");
      }
    }
    if (board.dots.length > cap) board.dots.splice(0, board.dots.length - cap);
    board.raf = requestAnimationFrame(tick);
  }

  document.addEventListener("visibilitychange", syncPause);
  if (motion.addEventListener) motion.addEventListener("change", syncPause);
  window.addEventListener("resize", function () { wireBoard(); paintFocus(); });
  window.addEventListener("scroll", paintFocus, { passive: true });
  syncPause();

  document.addEventListener("keydown", function (e) {
    var key = e.key === "?" || e.code === "Slash" ? "?" : e.key;
    var caps = document.querySelectorAll('.keys kbd[data-key="' + key + '"]');
    for (var i = 0; i < caps.length; i++) caps[i].classList.add("hit");
    if (e.key === " ") {
      var sw = document.querySelector(".keys .ksw");
      if (sw) sw.classList.add("sp");
    } else if (e.key === "Enter") {
      var sw2 = document.querySelector(".keys .ksw");
      if (sw2) sw2.classList.remove("sp");
    }
  });
  document.addEventListener("keyup", function (e) {
    var key = e.key === "?" || e.code === "Slash" ? "?" : e.key;
    var caps = document.querySelectorAll('.keys kbd[data-key="' + key + '"]');
    for (var i = 0; i < caps.length; i++) caps[i].classList.remove("hit");
  });

  function probeGl(type, attrs) {
    var canvas = document.createElement("canvas");
    var gl = null;
    try { gl = canvas.getContext(type, attrs); } catch (e) { return { gl: null, lost: false, failed: true }; }
    if (!gl) return { gl: null, lost: false, failed: true };
    var lost = false;
    try { lost = !!gl.isContextLost(); } catch (e2) { lost = true; }
    return { gl: lost ? null : gl, lost: lost, failed: lost };
  }

  function dropGl(gl) {
    if (!gl) return;
    try {
      var lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    } catch (e) {}
  }

  function readSystem() {
    var gl2 = probeGl("webgl2");
    var gl1 = gl2.gl ? { gl: null, lost: false, failed: false } : probeGl("webgl");
    if (!gl1.gl && !gl2.gl) {
      var exp = probeGl("experimental-webgl");
      if (exp.gl) gl1 = exp;
      else if (exp.lost) gl1 = exp;
    }
    var live = gl2.gl || gl1.gl;
    var webgl2 = !!gl2.gl;
    var webgl = !!(gl2.gl || gl1.gl);
    var glLost = !!(gl2.lost || gl1.lost);
    var renderer = "";
    if (live) {
      try {
        var dbg = live.getExtension("WEBGL_debug_renderer_info");
        renderer = String(dbg ? live.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : (live.getParameter(live.RENDERER) || ""));
      } catch (e3) {}
    }
    var caveat2 = webgl ? probeGl("webgl2", { failIfMajorPerformanceCaveat: true }) : { gl: null };
    var caveat1 = caveat2.gl ? { gl: null } : (webgl ? probeGl("webgl", { failIfMajorPerformanceCaveat: true }) : { gl: null });
    var caveatOk = !!(caveat2.gl || caveat1.gl);
    dropGl(caveat2.gl);
    dropGl(caveat1.gl);
    dropGl(gl2.gl);
    dropGl(gl1.gl);
    var softName = /swiftshader|llvmpipe|softpipe|software/i.test(renderer);
    var soft = webgl && (softName || !caveatOk);
    var graphicsOff = !webgl || glLost;
    var integrated = /intel|uhd|iris|apple gpu|adreno|mali|powervr/i.test(renderer) && !/nvidia|geforce|radeon|rtx|gtx|rx /i.test(renderer);
    var ua = navigator.userAgent || "";
    var browser = "Browser";
    var version = "";
    var m;
    if ((m = ua.match(/Edg\/([\d.]+)/))) { browser = "Edge"; version = m[1]; }
    else if ((m = ua.match(/Chrome\/([\d.]+)/))) { browser = "Chrome"; version = m[1]; }
    else if ((m = ua.match(/Firefox\/([\d.]+)/))) { browser = "Firefox"; version = m[1]; }
    else if ((m = ua.match(/Version\/([\d.]+).*Safari/))) { browser = "Safari"; version = m[1]; }
    return {
      webgl2: webgl2,
      webgl: webgl,
      webgpu: !!navigator.gpu,
      renderer: renderer || (graphicsOff ? "Graphics off or crashed" : "Not exposed"),
      glLost: glLost,
      graphicsOff: graphicsOff,
      soft: soft,
      integrated: integrated,
      cores: navigator.hardwareConcurrency || 0,
      memory: navigator.deviceMemory || 0,
      touch: ("ontouchstart" in window) || navigator.maxTouchPoints > 0,
      phone: isPhone(),
      pointerLock: !!(document.documentElement.requestPointerLock || document.documentElement.webkitRequestPointerLock),
      gamepad: typeof navigator.getGamepads === "function",
      browser: browser,
      version: version
    };
  }

  function judge(game) {
    var req = game.req || {};
    var api = req.api || "webgl";
    if (sys.phone && !game.phoneOk) {
      return { state: "fail", label: "NOT AVAILABLE ON MOBILE", line: "not available on mobile", tip: "This title is not playable on this phone. Open it on a desktop." };
    }
    if (sys.phone && game.phoneOk && !sys.graphicsOff) {
      return { state: "ready", label: "PLAY ON YOUR DEVICE", line: "play on your device", tip: "This game can be played on this device." };
    }
    if (sys.graphicsOff || ((api === "webgl" || api === "webgl2" || api === "webgpu") && !sys.webgl && !sys.webgpu)) {
      return { state: "fail", label: "WON'T RUN", line: "won't run here", tip: "Graphics are off or crashed in this browser. Restart the browser, or turn on hardware acceleration." };
    }
    if (api === "webgpu" && !sys.webgpu) {
      return { state: "fail", label: "WON'T RUN", line: "won't run here", tip: "This game needs WebGPU. Try a current Chrome, Edge, or Safari on a desktop." };
    }
    if (api === "webgl2" && !sys.webgl2) {
      return { state: "fail", label: "WON'T RUN", line: "won't run here", tip: "Graphics are off or crashed in this browser. Restart the browser, or turn on hardware acceleration." };
    }
    if ((api === "webgl" || api === "webgl2") && !sys.webgl) {
      return { state: "fail", label: "WON'T RUN", line: "won't run here", tip: "Graphics are off or crashed in this browser. Restart the browser, or turn on hardware acceleration." };
    }
    if (sys.soft) {
      return { state: "struggle", label: "MAY STRUGGLE", line: "may struggle", tip: "Running without your graphics card." };
    }
    if ((sys.memory && sys.memory <= 2) || (sys.cores && sys.cores <= 2)) {
      return { state: "struggle", label: "MAY STRUGGLE", line: "may struggle", tip: "This device reports little CPU or memory headroom. Close other tabs or try a stronger machine." };
    }
    if (api === "webgpu" && sys.integrated) {
      return { state: "struggle", label: "MAY STRUGGLE", line: "may struggle", tip: "WebGPU is present on integrated graphics. A desktop with a dedicated GPU will run this more steadily." };
    }
    if (game.req && game.req.published && game.req.published.ram && sys.memory && sys.memory < 4) {
      return { state: "struggle", label: "MAY STRUGGLE", line: "may struggle", tip: "The creator says this game needs several GB of memory. Try a desktop with more RAM." };
    }
    return { state: "ready", label: "READY", line: "ready", tip: "This device meets the checked requirements for this game." };
  }

  function fillSpec(game) {
    var req = game.req || {};
    var pub = req.published || {};
    var controls = (req.controls && req.controls.length) ? req.controls.join(" · ").toUpperCase() : "Not published by creator";
    var modes = modeList(game);
    var modesRow = document.getElementById("play-modes-row");
    var modesEl = document.getElementById("play-modes");
    if (modesRow && modesEl) {
      modesRow.hidden = modes.length < 2;
      modesEl.textContent = modes.length > 1 ? modes.join(" · ") : "";
    }
    document.getElementById("play-ctrl").textContent = controls;
    var phoneLine = sys.phone
      ? (game.phoneOk ? "PLAY ON YOUR DEVICE" : "NOT AVAILABLE ON MOBILE")
      : (game.phoneOk ? "PHONE OK" : "PHONE NO");
    document.getElementById("play-phone").textContent = phoneLine + (game.phoneNote ? " · " + game.phoneNote : "");
    document.getElementById("play-tech").textContent = (req.tech && req.tech.length) ? req.tech.join(" · ").toUpperCase() : "Not published by creator";
    var min = [];
    if (pub.browser) min.push("Browser: " + pub.browser);
    if (pub.gpu) min.push("GPU: " + pub.gpu);
    if (pub.ram) min.push("RAM: " + pub.ram);
    if (!min.length) {
      var api = String(req.api || "webgl").toLowerCase();
      var need = api === "webgpu"
        ? "Needs WebGPU."
        : (api === "webgl2" ? "Needs WebGL2 with hardware acceleration." : "Needs WebGL with hardware acceleration.");
      min.push("Not published by creator. " + need);
    }
    document.getElementById("play-min").innerHTML = min.map(function (line) { return esc(line); }).join("<br>");
    var verdict = judge(game);
    var boxEl = document.getElementById("play-verdict");
    boxEl.className = "play-verdict is-" + verdict.state;
    boxEl.querySelector("b").textContent = verdict.line.toUpperCase();
    var gpuLine = (sys.graphicsOff || sys.soft || !sys.webgl) ? "no graphics card detected" : "graphics card in use";
    var ver = String(sys.version || "").split(".")[0];
    document.getElementById("play-readout").textContent =
      sys.browser + (ver ? " " + ver : "") +
      " · " + gpuLine +
      (sys.memory ? " · " + sys.memory + " GB" : "");
    document.getElementById("play-tip").textContent = verdict.tip;
    var details = document.getElementById("play-details");
    var toggle = document.getElementById("play-details-toggle");
    if (details) {
      details.hidden = true;
      details.textContent =
        sys.browser + (sys.version ? " " + sys.version : "") +
        " · WebGL2 " + (sys.webgl2 ? "yes" : "no") +
        " · WebGPU " + (sys.webgpu ? "yes" : "no") +
        " · " + (sys.cores || "?") + " threads" +
        (sys.memory ? " · " + sys.memory + " GB reported" : " · RAM not exposed") +
        " · " + sys.renderer +
        (sys.phone ? " · phone/touch" : " · desktop pointer") +
        " · pointer lock " + (sys.pointerLock ? "yes" : "no") +
        " · gamepad API " + (sys.gamepad ? "yes" : "no");
    }
    if (toggle) {
      toggle.setAttribute("aria-expanded", "false");
      toggle.textContent = "details";
    }
  }

  function lightStat(el) {
    if (!el) return;
    var game = byId[el.closest(".game").dataset.id];
    var verdict = game ? judge(game) : { state: el.getAttribute("data-state") || "ready", label: "READY" };
    el.setAttribute("data-state", verdict.state);
    el.classList.remove("is-ready", "is-struggle", "is-fail");
    el.classList.add("is-" + verdict.state, "is-flash");
    el.querySelector("b").textContent = verdict.label;
    window.setTimeout(function () { el.classList.remove("is-flash"); }, 280);
  }

  function refreshCheck() {
    if (!checkArmed || !games.length || refreshTimer) return;
    refreshTimer = window.setTimeout(function () {
      refreshTimer = 0;
      sys = readSystem();
      if (!play.hidden && games[selected]) fillSpec(games[selected]);
      runSweep();
    }, 40);
  }

  function runSweep() {
    var stats = [].slice.call(grid.querySelectorAll(".game-stat"));
    var sweep = document.getElementById("arcade-sweep");
    if (sweepTimer) window.clearTimeout(sweepTimer);
    if (reduce || !stats.length) {
      stats.forEach(lightStat);
      if (sweep) sweep.hidden = true;
      return;
    }
    var i = 0;
    if (sweep) {
      sweep.hidden = false;
      sweep.classList.add("on");
    }
    function step() {
      if (i >= stats.length) {
        if (sweep) {
          sweep.classList.remove("on");
          sweep.hidden = true;
        }
        return;
      }
      var card = stats[i].closest(".game-pkg") || stats[i];
      var host = document.querySelector(".wrap");
      if (sweep && host) {
        var r = card.getBoundingClientRect();
        var s = host.getBoundingClientRect();
        sweep.style.top = Math.round(r.top - s.top) + "px";
      }
      lightStat(stats[i]);
      i += 1;
      sweepTimer = window.setTimeout(step, 90);
    }
    step();
  }

  sys = readSystem();

  fetch("/arcade/games.json").then(function (r) { return r.json(); }).then(function (catalog) {
    games = catalog.games.slice().sort(function (a, b) { return a.rank - b.rank; });
    games.forEach(function (g) { byId[g.id] = g; });
    buildGrid();
    runSweep();
    checkArmed = true;
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    var hash = (location.hash || "").replace(/^#/, "");
    if (hash && byId[hash]) {
      if (pageMode() && history.replaceState && history.pushState) {
        history.replaceState({ arcade: "board" }, "", location.pathname + location.search);
        openPlay(hash, { deepLink: true });
      } else {
        openPlay(hash);
      }
    }
  }).catch(function () {
    grid.innerHTML = "<li>GAME DATA DID NOT LOAD</li>";
  });

  window.addEventListener("popstate", routeDetail);
  window.addEventListener("hashchange", routeDetail);
  window.addEventListener("resize", function () {
    if (play.hidden) return;
    setDetailChrome(pageMode());
    if (pageMode()) document.body.style.overflow = "";
    else document.body.style.overflow = "hidden";
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncChromeInset);
    window.visualViewport.addEventListener("scroll", syncChromeInset);
  }
  window.addEventListener("focus", refreshCheck);
  window.addEventListener("pageshow", refreshCheck);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) refreshCheck();
  });
})();

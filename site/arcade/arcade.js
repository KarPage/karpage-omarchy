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
      btn.setAttribute("aria-label", game.title + (game.category ? ", " + game.category : "") + ": open details");
      var cover = game.cover || game.icon;
      var cat = game.category ? '<span class="game-cat">CAT·' + esc(game.category) + "</span>" : "";
      btn.innerHTML =
        '<span class="game-pkg"><i class="game-led" aria-hidden="true"></i><img class="game-ico" src="/arcade/' + esc(cover) + '" alt="" loading="eager" decoding="async">' + cat + '<span class="game-plate"><span class="game-name">' + esc(game.title) + '</span><span class="game-by">' + esc(game.creator) + "</span></span></span>" +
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
    document.getElementById("play-genre").textContent = (game.category || game.genre || "").toUpperCase();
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
  var sig = document.getElementById("arcade-sig");
  var hotId = "";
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

  function routeTo(id) {
    hotId = id || "";
    if (!live) return;
    var paths = live.querySelectorAll("[data-feed]");
    for (var i = 0; i < paths.length; i++) {
      paths[i].classList.toggle("is-hot", !!(hotId && paths[i].getAttribute("data-feed") === hotId));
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

  function keyOf(x, y) {
    return (x | 0) + "," + (y | 0);
  }

  function drawBoard() {
    if (!live) return;
    var u1 = document.querySelector(".ic1");
    var u2 = document.querySelector(".ic2");
    var keys = document.querySelector(".keys");
    var tiles = [].slice.call(grid.querySelectorAll(".game-pkg"));
    var host = live.parentElement || document.documentElement;
    var w = Math.max(host.scrollWidth, host.clientWidth);
    var h = Math.max(host.scrollHeight, host.clientHeight);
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
      var rec = { pts: pts, segs: segs, len: len, feed: feed || "", through: cls.indexOf("al-through") >= 0, a: keyOf(pts[0][0], pts[0][1]), b: keyOf(pts[pts.length - 1][0], pts[pts.length - 1][1]) };
      board.paths.push(rec);
      return rec;
    }
    function via(x, y) {
      var c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", Math.round(x));
      c.setAttribute("cy", Math.round(y));
      c.setAttribute("r", phone ? 2.1 : 2.6);
      c.setAttribute("class", "al-via");
      live.appendChild(c);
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
    addPath([[u1cx, Math.round(u1b.y + u1b.h)], [u1cx, Math.round(u2b.y)]], "al-trace al-bus");
    addPath([[Math.round(u1b.x - 16), Math.round(u1b.y + u1b.h / 2)], [Math.round(u1b.x), Math.round(u1b.y + u1b.h / 2)]], "al-trace al-feed");
    addPath([[Math.round(u1b.x + u1b.w), Math.round(u1b.y + u1b.h / 2)], [Math.round(u1b.x + u1b.w + 16), Math.round(u1b.y + u1b.h / 2)]], "al-trace al-feed");
    addPath([[u2cx, Math.round(u2b.y + u2b.h)], [u2cx, collectY]], "al-trace al-bus");
    via(u1cx, Math.round(u1b.y + u1b.h));
    via(u2cx, collectY);

    var gridLeft = rows[0].left;
    var gridRight = rows[0].right;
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
    var n = phone ? 8 : 18;
    var through = board.paths.filter(function (path) { return path.through; });
    for (var i = 0; i < n; i++) {
      var path = (i < through.length && i % 2 === 0) ? through[i % through.length] : board.paths[(i * 3) % board.paths.length];
      board.dots.push({
        path: path,
        dist: (path.len * ((i * 0.17) % 1)),
        dir: i % 2 ? 1 : -1,
        speed: path.through ? (phone ? 42 : 58) : (phone ? 28 + (i % 4) * 6 : 36 + (i % 5) * 7),
        hot: false
      });
    }
  }

  function flashCard(path, atEnd) {
    if (!path.feed) return;
    var card = null;
    for (var i = 0; i < board.cards.length; i++) if (board.cards[i].id === path.feed) card = board.cards[i];
    if (!card) return;
    var pt = atEnd ? path.pts[path.pts.length - 1] : path.pts[0];
    var cls = "";
    if (Math.abs(pt[1] - card.y0) < 3) cls = "sig-n";
    else if (Math.abs(pt[1] - card.y1) < 3) cls = "sig-s";
    else if (Math.abs(pt[0] - card.x0) < 3) cls = "sig-w";
    else if (Math.abs(pt[0] - card.x1) < 3) cls = "sig-e";
    card.el.classList.add("sig-hit");
    if (cls) card.el.classList.add(cls);
    window.setTimeout(function () {
      card.el.classList.remove("sig-hit");
      if (cls) card.el.classList.remove(cls);
    }, 220);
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
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(63, 224, 164, 0.55)";
    for (var t = 0; t < board.paths.length; t++) {
      var route = board.paths[t];
      if (!route.through) continue;
      ctx.beginPath();
      ctx.moveTo(route.pts[0][0], route.pts[0][1]);
      for (var r = 1; r < route.pts.length; r++) ctx.lineTo(route.pts[r][0], route.pts[r][1]);
      ctx.stroke();
    }
    if (hotId && board.dots.length < 26 && Math.random() < 0.08) {
      var hotPaths = board.paths.filter(function (p) { return p.feed === hotId; });
      if (hotPaths.length) {
        var hp = hotPaths[(Math.random() * hotPaths.length) | 0];
        board.dots.push({ path: hp, dist: 0, dir: 1, speed: 48, hot: true });
      }
    }
    for (var i = 0; i < board.dots.length; i++) {
      var dot = board.dots[i];
      dot.dist += dot.dir * dot.speed * dt;
      if (dot.dist >= dot.path.len || dot.dist <= 0) handoff(dot);
      var p = pointOn(dot.path, Math.max(0, Math.min(dot.path.len, dot.dist)));
      var trail = pointOn(dot.path, Math.max(0, Math.min(dot.path.len, dot.dist - dot.dir * 7)));
      var hot = dot.hot || (hotId && dot.path.feed === hotId);
      var size = dot.path.through ? 6 : 5;
      ctx.fillStyle = hot ? "rgba(216,255,233,0.38)" : "rgba(143,245,210,0.32)";
      ctx.fillRect((trail.x - 1.5) | 0, (trail.y - 1.5) | 0, 3, 3);
      ctx.fillStyle = hot || dot.path.through ? "rgba(232,255,244,0.96)" : "rgba(168,255,220,0.92)";
      ctx.fillRect((p.x - size / 2) | 0, (p.y - size / 2) | 0, size, size);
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
    if (board.dots.length > 28) board.dots.splice(0, board.dots.length - 28);
    board.raf = requestAnimationFrame(tick);
  }

  document.addEventListener("visibilitychange", syncPause);
  if (motion.addEventListener) motion.addEventListener("change", syncPause);
  window.addEventListener("resize", wireBoard);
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

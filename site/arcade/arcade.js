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
    clickSnd();
    window.open(game.url, "_blank", "noopener,noreferrer");
  }

  function buildGrid() {
    grid.innerHTML = "";
    games.forEach(function (game, i) {
      var li = document.createElement("li");
      var wrap = document.createElement("div");
      wrap.className = "game";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "game-open";
      btn.dataset.id = game.id;
      btn.setAttribute("aria-label", game.title + ": open details");
      btn.innerHTML =
        '<span class="game-pkg"><i class="game-led" aria-hidden="true"></i><img class="game-ico" src="/arcade/' + esc(game.icon) + '" alt="" loading="' + (i < 8 ? "eager" : "lazy") + '" decoding="async"></span>' +
        '<span class="game-label"><span class="game-j">' + String(game.rank).padStart(2, "0") + '</span><span class="game-name">' + esc(game.title) + "</span></span>";
      var go = document.createElement("a");
      go.className = "game-go";
      go.href = game.url;
      go.target = "_blank";
      go.rel = "noopener noreferrer";
      go.setAttribute("aria-label", "Launch " + game.title + " on " + game.domain);
      go.textContent = "↗";
      go.addEventListener("click", function (e) { e.stopPropagation(); clickSnd(); });
      btn.addEventListener("click", function () { openPlay(game.id); });
      btn.addEventListener("focus", function () { selected = i; });
      wrap.appendChild(btn);
      wrap.appendChild(go);
      li.appendChild(wrap);
      grid.appendChild(li);
    });
    window.dispatchEvent(new Event("resize"));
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
    document.getElementById("play-badge").textContent = game.phone ? "PHONE · YES" : "PHONE · NO";
    document.getElementById("play-desc").textContent = game.description || "";
    document.getElementById("play-genre").textContent = (game.genre || "").toUpperCase();
    document.getElementById("play-ctrl").textContent = (game.phoneNote || "—").toUpperCase();
    var creator = document.getElementById("play-creator");
    creator.textContent = game.creator || "—";
    creator.href = creatorHref(game);
    var go = document.getElementById("play-go");
    go.href = game.url;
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
      if (active && (active.classList.contains("game-open") || active.classList.contains("game-go"))) return;
      e.preventDefault();
      openPlay(games[selected].id);
    }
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

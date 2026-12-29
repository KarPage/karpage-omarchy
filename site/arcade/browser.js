/* Browser shelf. Games stay on the creator's site. Embed only when the data file says framing is allowed. */
(function () {
  var games = [];
  var engaged = false;
  var launchTimer = 0;
  var seatTimer = 0;
  var pendingTab = null;
  var pendingUrl = "";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  function $(id) { return document.getElementById(id); }

  function sound(heavy) {
    if (window.KP_ARCADE && window.KP_ARCADE.clickSound) window.KP_ARCADE.clickSound(heavy);
  }

  function showCabinet() {
    var cab = $("cabinet");
    if (cab) cab.scrollIntoView({ block: "start", behavior: "auto" });
  }

  function dropPending() {
    if (pendingTab && !pendingTab.closed) {
      try { pendingTab.close(); } catch (err) {}
    }
    pendingTab = null;
    pendingUrl = "";
  }

  function holdTab() {
    var tab = null;
    try { tab = window.open("about:blank", "_blank"); } catch (err) { tab = null; }
    if (!tab) return null;
    try { tab.opener = null; } catch (err) {}
    try {
      tab.document.open();
      tab.document.write("<!doctype html><html><head><meta charset=\"utf-8\"><title>KarPage Arcade</title></head><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#050706;color:#d7a15a;font:13px/1.4 ui-monospace,monospace;letter-spacing:.14em\">OPENING IN NEW TAB</body></html>");
      tab.document.close();
    } catch (err) {}
    try { window.focus(); } catch (err) {}
    return tab;
  }

  function sendPending() {
    var tab = pendingTab;
    var url = pendingUrl;
    pendingTab = null;
    pendingUrl = "";
    if (!url) return false;
    if (tab && !tab.closed) {
      try {
        tab.location.replace(url);
        return true;
      } catch (err) {}
    }
    return false;
  }

  function retireFrame(frame) {
    if (!frame || !frame.parentNode) return;
    var parent = frame.parentNode;
    var next = frame.cloneNode(false);
    next.hidden = true;
    next.removeAttribute("src");
    parent.insertBefore(next, frame);
    frame.removeAttribute("id");
    frame.hidden = true;
    frame.onload = function () { frame.remove(); };
    try { frame.src = "about:blank"; } catch (err) { frame.remove(); }
    window.setTimeout(function () { try { frame.remove(); } catch (err) {} }, 500);
  }

  function clearBrowser() {
    retireFrame($("browser-frame"));
    $("crt-shield").hidden = true;
    $("btn-release").hidden = true;
    if ($("crt-hint")) $("crt-hint").hidden = true;
    $("crt-launch").hidden = true;
    $("crt-away").hidden = true;
    $("crt-gallery").hidden = true;
    $("btn-open-away").hidden = true;
    $("crt-launch").classList.remove("is-seat", "is-boot", "is-static");
    engaged = false;
    if (seatTimer) { clearTimeout(seatTimer); seatTimer = 0; }
    if (launchTimer) {
      clearTimeout(launchTimer);
      launchTimer = 0;
      dropPending();
    }
  }

  function showIdle() {
    clearBrowser();
    if ($("player").hidden) $("crt-idle").hidden = false;
  }

  var selected = null;
  var shotIndex = 0;
  var retro = [];
  var catalog = { games: [], topPicks: [], genres: [] };
  var imageWatch = null;

  function shotUrl(game, index, size) {
    var shots = game.shots || [];
    var shot = shots[index] || shots[0];
    if (!shot) return "";
    return "/arcade/" + (size === "full" ? shot.full : shot.thumb);
  }

  function watchImages(root) {
    if (!imageWatch) {
      imageWatch = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var img = entry.target;
          if (img.dataset.src) {
            img.src = img.dataset.src;
            img.removeAttribute("data-src");
          }
          imageWatch.unobserve(img);
        });
      }, { rootMargin: "180px" });
    }
    root.querySelectorAll("img[data-src]").forEach(function (img) { imageWatch.observe(img); });
  }

  function showShot(index) {
    if (!selected) return;
    var shots = selected.shots || [];
    if (!shots.length) return;
    shotIndex = Math.max(0, Math.min(index, shots.length - 1));
    var full = shotUrl(selected, shotIndex, "full");
    $("detail-hero").src = full;
    $("detail-hero").alt = selected.title + " screenshot " + (shotIndex + 1);
    $("crt-hero").src = full;
    $("crt-hero").alt = selected.title + " screenshot";
    var buttons = $("detail-thumbs").querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) buttons[i].classList.toggle("is-on", i === shotIndex);
  }

  function openDetail(game) {
    selected = game;
    shotIndex = 0;
    showCabinet();
    if (window.KP_ARCADE && window.KP_ARCADE.stopGame) window.KP_ARCADE.stopGame();
    clearBrowser();
    $("crt-idle").hidden = true;
    $("player").hidden = true;
    $("crt-gallery").hidden = false;
    var detail = $("game-detail");
    detail.hidden = false;
    $("detail-title").textContent = game.title;
    $("detail-genre").textContent = game.genre || "";
    $("detail-desc").textContent = game.description || game.why || "";
    var tag = $("detail-tag");
    tag.className = "tag " + (game.embed || game.retro ? "is-here" : "is-away");
    tag.textContent = game.retro ? "PLAYS HERE" : (game.embed ? "PLAYS HERE" : "NEW TAB ↗");
    var credit = $("detail-credit");
    credit.textContent = "";
    credit.appendChild(document.createTextNode("BY "));
    var link = document.createElement("a");
    link.href = game.creatorUrl || game.url;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    link.textContent = game.creator;
    credit.appendChild(link);
    if (game.domain) {
      credit.appendChild(document.createTextNode(" · "));
      var site = document.createElement("a");
      site.href = game.url;
      site.rel = "noopener noreferrer";
      site.target = "_blank";
      site.textContent = game.domain;
      credit.appendChild(site);
    }
    var thumbs = $("detail-thumbs");
    thumbs.innerHTML = "";
    (game.shots || []).forEach(function (shot, index) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("aria-label", game.title + " screenshot " + (index + 1));
      var img = document.createElement("img");
      img.alt = "";
      img.width = 480;
      img.height = 270;
      img.loading = "lazy";
      img.decoding = "async";
      img.dataset.src = "/arcade/" + shot.thumb;
      btn.appendChild(img);
      btn.addEventListener("click", function () { sound(false); showShot(index); });
      thumbs.appendChild(btn);
    });
    watchImages(thumbs);
    $("detail-play").textContent = game.embed || game.retro ? "PLAY" : "PLAY ↗";
    $("now-playing").textContent = game.title.toUpperCase();
    $("game-credit").textContent = "BY " + game.creator + (game.domain ? " · " + game.domain : "");
    showShot(0);
  }

  function playSelected() {
    if (!selected) return;
    sound(true);
    if (selected.retro) {
      $("game-detail").hidden = true;
      $("crt-gallery").hidden = true;
      if (window.KP_ARCADE && window.KP_ARCADE.playCatalog) window.KP_ARCADE.playCatalog(selected.retro);
      return;
    }
    if (selected.embed) {
      $("game-detail").hidden = true;
      startEmbed(selected);
      return;
    }
    $("game-detail").hidden = true;
    launchAway(selected, holdTab());
  }

  function engage() {
    var frame = $("browser-frame");
    if (frame.hidden) return;
    engaged = true;
    frame.style.pointerEvents = "auto";
    $("crt-shield").hidden = true;
    $("btn-release").hidden = false;
    if ($("crt-hint")) $("crt-hint").hidden = true;
  }

  function release() {
    if ($("browser-frame").hidden) return;
    engaged = false;
    $("browser-frame").style.pointerEvents = "none";
    $("crt-shield").hidden = false;
    $("btn-release").hidden = true;
    if ($("crt-hint")) $("crt-hint").hidden = false;
    $("crt-shield").focus();
  }

  function startEmbed(game) {
    if (window.KP_ARCADE && window.KP_ARCADE.stopGame) window.KP_ARCADE.stopGame();
    if (window.KP_ARCADE && window.KP_ARCADE.setPower) window.KP_ARCADE.setPower(true);
    clearBrowser();
    showCabinet();
    $("crt-idle").hidden = true;
    $("player").hidden = true;
    var frame = $("browser-frame");
    frame.hidden = false;
    frame.style.pointerEvents = "none";
    frame.src = game.url;
    $("crt-shield").hidden = false;
    if ($("crt-hint")) $("crt-hint").hidden = false;
    $("now-playing").textContent = game.title.toUpperCase();
    $("game-credit").textContent = game.creator + " · " + game.domain + " · click the screen to play, Esc releases";
    $("led-play").classList.add("on");
  }

  function launchAway(game, tab) {
    if (window.KP_ARCADE && window.KP_ARCADE.stopGame) window.KP_ARCADE.stopGame();
    if (window.KP_ARCADE && window.KP_ARCADE.setPower) window.KP_ARCADE.setPower(true);
    clearBrowser();
    showCabinet();
    pendingTab = tab;
    pendingUrl = game.url;
    $("crt-idle").hidden = true;
    $("player").hidden = true;
    $("launch-cart-game").textContent = game.title.toUpperCase();
    $("launch-msg").textContent = game.title.toUpperCase();
    $("launch-by").textContent = "BY " + game.creator.toUpperCase();
    $("launch-domain").textContent = game.domain.toUpperCase();
    $("away-title").textContent = game.title.toUpperCase() + " · " + game.domain.toUpperCase();
    $("away-k").textContent = "NOW PLAYING IN ANOTHER TAB";
    $("btn-open-away").hidden = true;
    var launch = $("crt-launch");
    launch.hidden = false;
    $("now-playing").textContent = "OPENING · " + game.title.toUpperCase();
    $("game-credit").textContent = "Opens on the creator's site · " + game.domain;
    $("led-play").classList.add("on");
    var wait = 1100;
    if (reduce.matches) {
      launch.classList.add("is-static");
    } else {
      launch.classList.add("is-seat");
      seatTimer = setTimeout(function () {
        seatTimer = 0;
        launch.classList.add("is-boot");
      }, 280);
    }
    launchTimer = setTimeout(function () {
      launchTimer = 0;
      var opened = sendPending();
      launch.hidden = true;
      $("crt-away").hidden = false;
      if (opened) {
        $("now-playing").textContent = "NOW PLAYING IN ANOTHER TAB";
      } else {
        $("away-k").textContent = "POPUP BLOCKED";
        $("btn-open-away").hidden = false;
        $("btn-open-away").dataset.url = game.url;
        $("now-playing").textContent = "POPUP BLOCKED · " + game.title.toUpperCase();
      }
    }, wait);
  }

  function cardFor(game) {
    var card = document.createElement("button");
    card.type = "button";
    card.className = "shelf-card";
    var img = document.createElement("img");
    img.alt = game.title;
    img.width = 480;
    img.height = 270;
    img.loading = "lazy";
    img.decoding = "async";
    var thumb = shotUrl(game, 0, "thumb");
    if (thumb) img.dataset.src = thumb;
    var tag = document.createElement("span");
    tag.className = "tag " + (game.embed || game.retro ? "is-here" : "is-away");
    tag.textContent = game.retro || game.embed ? "PLAYS HERE" : "NEW TAB ↗";
    var title = document.createElement("b");
    title.textContent = game.title;
    var who = document.createElement("span");
    who.className = "who";
    who.textContent = "BY " + game.creator;
    card.appendChild(img);
    card.appendChild(tag);
    card.appendChild(title);
    card.appendChild(who);
    card.addEventListener("click", function () {
      sound(false);
      openDetail(game);
    });
    return card;
  }

  function fillTrack(track, list) {
    var cardW = 204;
    function paint() {
      var view = track.clientWidth || 640;
      var start = Math.max(0, Math.floor(track.scrollLeft / cardW) - 2);
      var count = Math.ceil(view / cardW) + 5;
      var end = Math.min(list.length, start + count);
      track.innerHTML = "";
      var lead = document.createElement("div");
      lead.style.flex = "0 0 " + (start * cardW) + "px";
      var tail = document.createElement("div");
      tail.style.flex = "0 0 " + (Math.max(0, list.length - end) * cardW) + "px";
      track.appendChild(lead);
      for (var i = start; i < end; i++) track.appendChild(cardFor(list[i]));
      track.appendChild(tail);
      watchImages(track);
    }
    if (list.length > 12) {
      track.addEventListener("scroll", paint, { passive: true });
      paint();
    } else {
      list.forEach(function (game) { track.appendChild(cardFor(game)); });
      watchImages(track);
    }
  }

  function addRow(shelf, label, list) {
    if (!list.length) return;
    var row = document.createElement("section");
    row.className = "shelf-row";
    var h = document.createElement("h3");
    h.textContent = label;
    var track = document.createElement("div");
    track.className = "shelf-track";
    row.appendChild(h);
    row.appendChild(track);
    shelf.appendChild(row);
    fillTrack(track, list);
  }

  function renderFeature(game) {
    var box = $("browser-feature");
    if (!game) {
      box.hidden = true;
      $("feature-hero").removeAttribute("src");
      return;
    }
    box.hidden = false;
    var hero = shotUrl(game, 0, "thumb");
    $("feature-hero").src = hero;
    $("feature-hero").alt = game.title + " featured screenshot";
    $("feature-title").textContent = game.title;
    $("feature-desc").textContent = game.description || game.why || "";
    var tag = $("feature-tag");
    tag.className = "tag " + (game.embed ? "is-here" : "is-away");
    tag.textContent = game.embed ? "PLAYS HERE" : "NEW TAB ↗";
    var credit = $("feature-credit");
    credit.textContent = "";
    credit.appendChild(document.createTextNode("BY "));
    var link = document.createElement("a");
    link.href = game.creatorUrl || game.url;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    link.textContent = game.creator;
    credit.appendChild(link);
    if (game.domain) credit.appendChild(document.createTextNode(" · " + game.domain));
    $("feature-play").textContent = game.embed ? "PLAY" : "PLAY ↗";
    $("feature-shot").onclick = function () { sound(false); openDetail(game); };
    $("feature-gallery").onclick = function () { sound(false); openDetail(game); };
    $("feature-play").onclick = function () {
      selected = game;
      playSelected();
    };
  }

  function render() {
    var shelf = $("browser-shelf");
    shelf.innerHTML = "";
    var byId = {};
    games.forEach(function (game) { byId[game.id] = game; });
    renderFeature(byId[catalog.featured] || null);
    var picks = (catalog.topPicks || []).map(function (id) { return byId[id]; }).filter(Boolean);
    addRow(shelf, "TOP PICKS", picks);
    var arrivals = (catalog.newArrivals || []).map(function (id) { return byId[id]; }).filter(Boolean);
    addRow(shelf, "NEW ARRIVALS", arrivals);
    var kindOrder = { hn: 0, x: 1, github: 2, gamehunt: 3 };
    var popular = games.filter(function (game) { return game.popular; }).sort(function (a, b) {
      var ka = kindOrder[a.popular.kind];
      var kb = kindOrder[b.popular.kind];
      if (ka == null) ka = 9;
      if (kb == null) kb = 9;
      if (ka !== kb) return ka - kb;
      return b.popular.rankValue - a.popular.rankValue;
    });
    addRow(shelf, "MOST POPULAR", popular);
    (catalog.genres || ["Driving", "Flight", "Space", "Combat", "Sports/Exploration"]).forEach(function (genre) {
      addRow(shelf, genre.toUpperCase(), games.filter(function (game) { return game.genre === genre; }));
    });
    addRow(shelf, "RETRO", retro);
  }

  $("crt-shield").addEventListener("click", function () {
    sound(false);
    engage();
  });
  $("btn-release").addEventListener("click", function () {
    sound(false);
    release();
  });
  $("btn-return").addEventListener("click", function () {
    sound(false);
    if (window.KP_ARCADE && window.KP_ARCADE.stopGame) window.KP_ARCADE.stopGame();
    showIdle();
    $("led-play").classList.remove("on");
    if (selected) openDetail(selected);
  });
  $("detail-play").addEventListener("click", function () { playSelected(); });
  $("detail-close").addEventListener("click", function () {
    sound(false);
    $("game-detail").hidden = true;
    $("detail-hero").removeAttribute("src");
    $("crt-hero").removeAttribute("src");
    $("detail-thumbs").innerHTML = "";
    selected = null;
    if (window.KP_ARCADE && window.KP_ARCADE.stopGame) window.KP_ARCADE.stopGame();
    showIdle();
  });
  $("btn-open-away").addEventListener("click", function () {
    var url = $("btn-open-away").dataset.url;
    sound(true);
    if (!url) return;
    var tab = holdTab();
    if (tab && !tab.closed) {
      try { tab.location.replace(url); } catch (err) {}
      $("away-k").textContent = "NOW PLAYING IN ANOTHER TAB";
      $("btn-open-away").hidden = true;
      $("now-playing").textContent = "NOW PLAYING IN ANOTHER TAB";
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && engaged) {
      release();
    }
  });
  /* Wheel stays with the page until the screen is clicked. After release, the shield covers the frame again. */
  $("crt-shield").addEventListener("wheel", function () {}, { passive: true });
  document.addEventListener("arcade-stop", function () {
    clearBrowser();
  });

  Promise.all([
    fetch("/arcade/browser-games.json").then(function (r) { return r.json(); }),
    fetch("/arcade/library.json").then(function (r) { return r.json(); })
  ]).then(function (pair) {
    catalog = pair[0] || catalog;
    games = catalog.games || [];
    retro = (pair[1].games || []).filter(function (game) { return game.file; }).map(function (game) {
      return {
        id: "retro-" + game.id,
        title: game.title,
        creator: game.author,
        creatorUrl: game.source,
        url: game.source,
        domain: "",
        genre: "Retro",
        description: game.credit,
        embed: true,
        retro: game,
        shots: game.shots || []
      };
    });
    render();
  }).catch(function () {
    $("browser-shelf").textContent = "The browser shelf could not be loaded.";
  });
})();

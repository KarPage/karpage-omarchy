/* My 9 Games: search, build, export, share. List stays in localStorage and the URL. */
(function () {
  var KEY = "kp-arcade-my9";
  var slots = new Array(9).fill(null);
  var pick = -1;
  var source = "wikidata";

  function $(id) { return document.getElementById(id); }

  function playable(title) {
    return window.KP_ARCADE && window.KP_ARCADE.findPlayable ? window.KP_ARCADE.findPlayable(title) : null;
  }

  function placeholder(title) {
    var d = document.createElement("div");
    d.className = "ph";
    d.textContent = (title || "EMPTY").toUpperCase();
    return d;
  }

  function card(game, index, demo) {
    var el = document.createElement("article");
    el.className = "slot9";
    if (!game) {
      el.appendChild(placeholder("SLOT " + (index + 1)));
      if (!demo) {
        var add = document.createElement("button");
        add.type = "button";
        add.textContent = "ADD";
        add.addEventListener("click", function () { openSearch(index); });
        el.appendChild(add);
      }
      return el;
    }
    if (game.cover) {
      var img = document.createElement("img");
      img.src = game.cover;
      img.alt = "";
      img.addEventListener("error", function () { img.replaceWith(placeholder(game.title)); });
      el.appendChild(img);
    } else el.appendChild(placeholder(game.title));
    var b = document.createElement("b");
    b.textContent = game.title;
    var s = document.createElement("small");
    s.textContent = [game.year, game.platform].filter(Boolean).join(" · ");
    el.appendChild(b);
    el.appendChild(s);
    var row = document.createElement("div");
    row.className = "row";
    var hit = playable(game.title);
    if (hit && !demo) {
      var play = document.createElement("button");
      play.type = "button";
      play.textContent = "PLAY";
      play.addEventListener("click", function () { window.KP_ARCADE.playCatalog(hit); });
      row.appendChild(play);
    }
    if (!demo) {
      var ch = document.createElement("button");
      ch.type = "button";
      ch.textContent = "CHANGE";
      ch.addEventListener("click", function () { openSearch(index); });
      var rm = document.createElement("button");
      rm.type = "button";
      rm.textContent = "REMOVE";
      rm.addEventListener("click", function () { slots[index] = null; persist(); render(); });
      row.appendChild(ch);
      row.appendChild(rm);
    }
    el.appendChild(row);
    return el;
  }

  function render() {
    var grid = $("my9-grid");
    grid.innerHTML = "";
    for (var i = 0; i < 9; i++) grid.appendChild(card(slots[i], i, false));
  }

  function renderNik() {
    var grid = $("nik9");
    grid.innerHTML = "";
    var list = (window.KP_ARCADE && window.KP_ARCADE.catalog && window.KP_ARCADE.catalog.nik9) || [];
    list.forEach(function (g, i) { grid.appendChild(card(g, i, true)); });
  }

  function persist() {
    var payload = { name: $("my9-name").value || "MY 9 GAMES", slots: slots };
    try { localStorage.setItem(KEY, JSON.stringify(payload)); } catch (e) {}
    var url = new URL(location.href);
    url.searchParams.set("n", payload.name);
    url.searchParams.set("g", encodeList());
    history.replaceState(null, "", url.pathname + "?" + url.searchParams.toString() + "#my9");
  }

  function encodeList() {
    return slots.map(function (g) {
      if (!g) return "";
      return [g.title, g.year || "", g.platform || "", g.id || ""].join("~");
    }).join("|");
  }

  function decodeList(raw) {
    var parts = String(raw || "").split("|");
    var out = new Array(9).fill(null);
    for (var i = 0; i < 9; i++) {
      if (!parts[i]) continue;
      var bits = parts[i].split("~");
      if (!bits[0]) continue;
      out[i] = { title: bits[0], year: bits[1] || "", platform: bits[2] || "", id: bits[3] || "", cover: "" };
    }
    return out;
  }

  function restore() {
    var q = new URLSearchParams(location.search);
    if (q.get("g")) {
      slots = decodeList(q.get("g"));
      if (q.get("n")) $("my9-name").value = q.get("n");
      return;
    }
    try {
      var saved = JSON.parse(localStorage.getItem(KEY) || "null");
      if (saved && saved.slots) {
        slots = saved.slots.concat(new Array(9).fill(null)).slice(0, 9);
        if (saved.name) $("my9-name").value = saved.name;
      }
    } catch (e) {}
  }

  function openSearch(index) {
    pick = index;
    $("search-box").hidden = false;
    $("my9-q").focus();
  }

  var timer = 0;
  function search() {
    var q = $("my9-q").value.trim();
    var box = $("my9-results");
    box.innerHTML = "";
    if (q.length < 2) return;
    fetch("/api/arcade/search?q=" + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (data) {
      source = data.source || source;
      $("my9-source").textContent = source === "igdb"
        ? "Search and covers from IGDB. IGDB does not license the cover art itself."
        : "Search uses Wikidata. IGDB keys are not set on this server yet, so cards use KarPage placeholders when no free image is available.";
      $("meta-credit").textContent = source === "igdb"
        ? "Game data and covers from IGDB (https://www.igdb.com). Cover images remain the property of their owners."
        : "Game search uses Wikidata (CC0). When IGDB is configured, game data and covers come from IGDB and are credited to IGDB.";
      (data.results || []).forEach(function (g) {
        var li = document.createElement("li");
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = g.title + (g.year ? " · " + g.year : "") + (g.platform ? " · " + g.platform : "");
        b.addEventListener("click", function () { choose(g); });
        li.appendChild(b);
        box.appendChild(li);
      });
    }).catch(function () {
      $("my9-source").textContent = "Search is unavailable right now. You can still add a game by name.";
    });
  }

  function choose(g) {
    if (pick < 0) return;
    slots[pick] = { title: g.title, year: g.year || "", platform: g.platform || "", id: g.id || "", cover: g.cover || "" };
    $("search-box").hidden = true;
    persist();
    render();
  }

  function drawExport() {
    var c = document.createElement("canvas");
    c.width = 1080;
    c.height = 1350;
    var x = c.getContext("2d");
    x.fillStyle = "#070b0a";
    x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = "#5c9b7f";
    x.lineWidth = 2;
    x.strokeRect(24, 24, c.width - 48, c.height - 48);
    x.fillStyle = "#5c9b7f";
    x.font = "28px 'Share Tech Mono', monospace";
    x.fillText("KARPAGE ARCADE", 48, 70);
    x.fillStyle = "#e8eeeb";
    x.font = "42px 'Share Tech Mono', monospace";
    x.fillText(($("my9-name").value || "MY 9 GAMES").toUpperCase(), 48, 120);
    var jobs = [];
    for (var i = 0; i < 9; i++) {
      (function (i) {
        var col = i % 3, row = Math.floor(i / 3);
        var left = 48 + col * 340;
        var top = 160 + row * 380;
        x.strokeRect(left, top, 320, 360);
        var g = slots[i];
        x.fillStyle = "#e8eeeb";
        x.font = "20px 'Share Tech Mono', monospace";
        var label = g ? g.title : "EMPTY";
        var words = label.split(" ");
        var line = "";
        var lines = [];
        for (var w = 0; w < words.length; w++) {
          var next = line ? line + " " + words[w] : words[w];
          if (x.measureText(next).width > 292 && line) { lines.push(line); line = words[w]; }
          else line = next;
        }
        if (line) lines.push(line);
        lines.slice(0, 2).forEach(function (text, n) { x.fillText(text, left + 12, top + 318 + n * 24); });
        if (g && g.cover) {
          jobs.push(loadImage(g.cover).then(function (img) {
            x.drawImage(img, left + 16, top + 16, 288, 280);
          }).catch(function () {}));
        }
      })(i);
    }
    return Promise.all(jobs).then(function () { return c; });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }

  function shareUrl() {
    var q = new URLSearchParams();
    q.set("n", $("my9-name").value || "MY 9 GAMES");
    q.set("g", encodeList());
    return location.origin + "/arcade/9?" + q.toString();
  }

  function start() {
    restore();
    render();
    renderNik();
    $("my9-q").addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(search, 280);
    });
    $("my9-add-name").addEventListener("click", function () {
      var title = $("my9-q").value.trim();
      if (!title || pick < 0) return;
      choose({ title: title, year: "", platform: "", id: "name", cover: "" });
    });
    $("my9-name").addEventListener("change", persist);
    $("my9-clear").addEventListener("click", function () {
      slots = new Array(9).fill(null);
      persist();
      render();
    });
    $("my9-nik").addEventListener("click", function () {
      var list = window.KP_ARCADE.catalog.nik9;
      slots = list.map(function (g) { return { title: g.title, year: g.year, platform: g.platform, id: g.id, cover: "" }; });
      $("my9-name").value = "NIK'S 9";
      persist();
      render();
    });
    $("my9-export").addEventListener("click", function () {
      drawExport().then(function (c) {
        var url = c.toDataURL("image/png");
        var a = document.createElement("a");
        a.href = url;
        a.download = "my-9-games.png";
        a.click();
        var prev = $("export-preview");
        prev.src = url;
        prev.hidden = false;
      });
    });
    $("my9-share").addEventListener("click", function () {
      persist();
      var url = shareUrl();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).catch(function () {});
      window.prompt("Share link", url);
    });
  }

  if (window.KP_ARCADE && window.KP_ARCADE.catalog) start();
  else document.addEventListener("arcade-catalog", start);
})();

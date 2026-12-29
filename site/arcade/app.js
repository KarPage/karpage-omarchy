/* KarPage Arcade cabinet. Emulator files load only when a game starts. */
(function () {
  var catalog = null;
  var current = null;
  var localUrl = null;
  var powered = false;
  var muted = false;
  var volume = 0.7;
  var brightness = 0.86;
  var paused = false;
  var slot = 1;
  var engaged = null;
  var audioCtx = null;

  var $ = function (id) { return document.getElementById(id); };

  function clickSound(heavy) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
    var t = audioCtx.currentTime;
    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(heavy ? 180 : 420, t);
    o.frequency.exponentialRampToValueAtTime(heavy ? 70 : 140, t + 0.04);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(heavy ? 0.05 : 0.03, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.06);
  }

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function findPlayable(title) {
    if (!catalog) return null;
    var n = norm(title);
    for (var i = 0; i < catalog.games.length; i++) {
      var g = catalog.games[i];
      if (norm(g.title) === n) return g;
      var aliases = g.aliases || [];
      for (var a = 0; a < aliases.length; a++) if (norm(aliases[a]) === n) return g;
    }
    return null;
  }

  function phoneCab() {
    return window.matchMedia("(max-width: 720px)").matches;
  }

  function plateSrc(on) {
    if (phoneCab()) return on ? "/arcade/plates/cab-phone-on.webp" : "/arcade/plates/cab-phone.webp";
    return on ? "/arcade/plates/cab-desk-on.webp" : "/arcade/plates/cab-desk.webp";
  }

  function setPower(on) {
    powered = on;
    $("btn-power").setAttribute("aria-pressed", on ? "true" : "false");
    document.querySelectorAll('[data-act="power"]').forEach(function (el) {
      el.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("led-power").classList.toggle("on", on);
    $("cab-art").src = plateSrc(on);
    $("cab-art").width = phoneCab() ? 900 : 1600;
    $("cab-art").height = phoneCab() ? 800 : 1200;
  }

  function retireFrame(frame) {
    if (!frame || !frame.parentNode) return frame;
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
    return next;
  }

  function showHint(on) {
    $("crt-hint").hidden = !on;
  }

  function player() { return $("player").contentWindow; }

  function send(msg) {
    var w = player();
    if (w) w.postMessage(msg, location.origin);
  }

  var playerEngaged = false;

  function releasePlayer() {
    if ($("player").hidden) return;
    playerEngaged = false;
    $("player").style.pointerEvents = "none";
    $("crt-shield").hidden = false;
    $("btn-release").hidden = true;
    showHint(true);
    $("crt-shield").focus();
  }

  function engagePlayer() {
    if ($("player").hidden) return;
    playerEngaged = true;
    $("player").style.pointerEvents = "auto";
    $("crt-shield").hidden = true;
    $("btn-release").hidden = false;
    showHint(false);
  }

  function stopGame() {
    try { send({ type: "arcade-halt" }); } catch (err) {}
    retireFrame($("player"));
    playerEngaged = false;
    $("crt-shield").hidden = true;
    $("btn-release").hidden = true;
    showHint(false);
    $("crt-idle").hidden = false;
    $("led-play").classList.remove("on");
    current = null;
    $("now-playing").textContent = "NO CARTRIDGE";
    $("game-credit").textContent = "";
    if (localUrl) { URL.revokeObjectURL(localUrl); localUrl = null; }
    document.dispatchEvent(new Event("arcade-stop"));
  }

  function startGame(game, url, label, credit) {
    document.dispatchEvent(new Event("arcade-stop"));
    if (!powered) setPower(true);
    current = game;
    paused = false;
    $("now-playing").textContent = label;
    $("game-credit").textContent = (credit || "") + " · click the screen to play, Esc releases";
    $("crt-idle").hidden = true;
    var frame = $("player");
    frame.hidden = false;
    frame.style.pointerEvents = "none";
    playerEngaged = false;
    $("crt-shield").hidden = false;
    $("btn-release").hidden = true;
    showHint(true);
    frame.src = "/arcade/player.html";
    watchPad();
    frame.onload = function () {
      send({
        type: "arcade-boot",
        core: game && game.system === "nes" ? "nes" : "gb",
        gameUrl: url,
        gameName: label
      });
    };
  }

  function loadLocalFile(file) {
    if (!file) return;
    var name = file.name.toLowerCase();
    var nes = name.endsWith(".nes");
    var gb = name.endsWith(".gb") || name.endsWith(".gbc");
    if (!nes && !gb) {
      $("game-credit").textContent = "V1 loads NES, Game Boy and Game Boy Color files only.";
      return;
    }
    if (localUrl) URL.revokeObjectURL(localUrl);
    localUrl = URL.createObjectURL(file);
    startGame({ system: nes ? "nes" : "gb", sha256: "local-" + file.name + "-" + file.size }, localUrl, file.name.toUpperCase(), "Local file. It stays in this browser and is never uploaded.");
  }

  function playCatalog(game) {
    clickSound(true);
    startGame(game, "/arcade/" + game.file, game.title.toUpperCase(), game.credit);
  }

  function input(index, value) {
    send({ type: "arcade-input", index: index, value: value });
  }

  var BTN = { b: 0, select: 2, start: 3, up: 4, down: 5, left: 6, right: 7, a: 8 };

  function bindHold(el, index) {
    var down = function (ev) {
      ev.preventDefault();
      clickSound(false);
      el.classList.add("is-down");
      input(index, 1);
    };
    var up = function () {
      el.classList.remove("is-down");
      input(index, 0);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointerleave", up);
    el.addEventListener("pointercancel", up);
  }

  function renderShelf() {
    var shelf = $("shelf");
    shelf.innerHTML = "";
    catalog.games.forEach(function (g) {
      var card = document.createElement("article");
      card.className = "cart";
      card.innerHTML = "<h3></h3><p></p><button type=\"button\">PLAY</button>";
      card.querySelector("h3").textContent = g.title;
      card.querySelector("p").textContent = g.platform + " · " + g.year + " · " + g.license + " · " + g.author;
      card.querySelector("button").addEventListener("click", function () { playCatalog(g); });
      shelf.appendChild(card);
    });
    var lic = $("lic-list");
    catalog.games.forEach(function (g) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = "/arcade/" + g.licenseFile;
      a.textContent = g.title + " — " + g.license;
      li.appendChild(a);
      lic.appendChild(li);
    });
  }

  function saveKey() {
    var id = current && current.sha256 ? current.sha256 : "local";
    return "kp-arcade-state-" + id + "-" + slot;
  }

  window.addEventListener("message", function (ev) {
    if (ev.origin !== location.origin || !ev.data) return;
    if (ev.data.type === "arcade-started") {
      $("led-play").classList.add("on");
      send({ type: "arcade-volume", volume: muted ? 0 : volume });
    }
    if (ev.data.type === "arcade-state" && ev.data.state) {
      try { localStorage.setItem(saveKey(), JSON.stringify(ev.data.state)); } catch (e) {}
      $("now-playing").textContent = ($("now-playing").textContent || "") + " · SAVED " + slot;
    }
    if (ev.data.type === "arcade-error") {
      $("game-credit").textContent = "The emulator could not start this cartridge.";
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      if (engaged) { releaseKnob(); return; }
      if (playerEngaged) { releasePlayer(); return; }
      return;
    }
    if (!current || ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) return;
    var map = { ArrowUp: 4, ArrowDown: 5, ArrowLeft: 6, ArrowRight: 7, z: 0, Z: 0, x: 8, X: 8, Enter: 3, Shift: 2 };
    if (map[ev.key] == null) return;
    ev.preventDefault();
    input(map[ev.key], 1);
  });
  document.addEventListener("keyup", function (ev) {
    var map = { ArrowUp: 4, ArrowDown: 5, ArrowLeft: 6, ArrowRight: 7, z: 0, Z: 0, x: 8, X: 8, Enter: 3, Shift: 2 };
    if (map[ev.key] == null) return;
    input(map[ev.key], 0);
  });

  function pollPad() {
    var pads = navigator.getGamepads ? navigator.getGamepads() : [];
    var p = pads && pads[0];
    if (p && current) {
      var ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      input(6, ax < -0.4 || (p.buttons[14] && p.buttons[14].pressed) ? 1 : 0);
      input(7, ax > 0.4 || (p.buttons[15] && p.buttons[15].pressed) ? 1 : 0);
      input(4, ay < -0.4 || (p.buttons[12] && p.buttons[12].pressed) ? 1 : 0);
      input(5, ay > 0.4 || (p.buttons[13] && p.buttons[13].pressed) ? 1 : 0);
      input(0, p.buttons[0] && p.buttons[0].pressed ? 1 : 0);
      input(8, p.buttons[1] && p.buttons[1].pressed ? 1 : 0);
      input(3, p.buttons[9] && p.buttons[9].pressed ? 1 : 0);
      input(2, p.buttons[8] && p.buttons[8].pressed ? 1 : 0);
    }
    if (current) requestAnimationFrame(pollPad);
    else padTick = 0;
  }

  var padTick = 0;
  function watchPad() {
    if (!current || padTick) return;
    padTick = 1;
    requestAnimationFrame(pollPad);
  }

  function releaseKnob() {
    if (!engaged) return;
    engaged.classList.remove("is-engaged");
    engaged = null;
  }

  function bindKnob(el, get, set) {
    el.addEventListener("click", function () {
      clickSound(false);
      if (engaged === el) { releaseKnob(); return; }
      releaseKnob();
      engaged = el;
      el.classList.add("is-engaged");
    });
  }

  document.addEventListener("pointermove", function (ev) {
    if (!engaged || ev.buttons) return;
    var vol = engaged.id === "knob-vol";
    var next = getKnob(engaged) + (ev.movementX > 0 || ev.movementY < 0 ? 1 : (ev.movementX < 0 || ev.movementY > 0 ? -1 : 0));
    if (!ev.movementX && !ev.movementY) return;
    setKnob(engaged, next);
    clickSound(false);
  });

  function getKnob(el) { return Number(el.getAttribute("aria-valuenow")); }
  function setKnob(el, n) {
    var min = Number(el.getAttribute("aria-valuemin"));
    var max = Number(el.getAttribute("aria-valuemax"));
    n = Math.max(min, Math.min(max, n));
    el.setAttribute("aria-valuenow", String(n));
    el.style.transform = "rotate(" + ((n - min) / (max - min) * 270 - 135) + "deg)";
    if (el.id === "knob-vol") {
      volume = n / 10;
      send({ type: "arcade-volume", volume: muted ? 0 : volume });
    } else {
      brightness = 0.45 + n / 10 * 0.55;
      $("crt").style.filter = "brightness(" + brightness + ")";
    }
  }

  // Wheel never changes a knob. Page scroll stays with the browser.
  document.addEventListener("wheel", function () {}, { passive: true });

  function bootUi() {
    document.querySelectorAll("[data-btn]").forEach(function (el) {
      bindHold(el, BTN[el.getAttribute("data-btn")]);
    });
    $("btn-power").addEventListener("click", function () {
      clickSound(true);
      if (powered) { stopGame(); setPower(false); }
      else setPower(true);
    });
    $("btn-coin").addEventListener("click", function () {
      clickSound(false);
      var n = Number($("credit-readout").textContent || "0") + 1;
      $("credit-readout").textContent = String(n).padStart(2, "0");
    });
    $("btn-start").addEventListener("click", function () { clickSound(false); input(3, 1); setTimeout(function () { input(3, 0); }, 80); });
    $("btn-pause").addEventListener("click", function () {
      clickSound(false);
      if (!current) return;
      paused = !paused;
      send({ type: paused ? "arcade-pause" : "arcade-play" });
    });
    $("btn-eject").addEventListener("click", function () { clickSound(true); stopGame(); });
    $("btn-mute").addEventListener("click", function () {
      clickSound(false);
      muted = !muted;
      $("btn-mute").setAttribute("aria-pressed", muted ? "true" : "false");
      document.querySelectorAll('[data-act="mute"]').forEach(function (el) {
        el.setAttribute("aria-pressed", muted ? "true" : "false");
      });
      send({ type: "arcade-mute", muted: muted, volume: volume });
    });
    function pickSlot(n) {
      slot = n;
      document.querySelectorAll("[data-slot]").forEach(function (el) {
        el.setAttribute("aria-pressed", Number(el.getAttribute("data-slot")) === slot ? "true" : "false");
      });
    }
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-slot]");
      if (!b) return;
      clickSound(false);
      pickSlot(Number(b.getAttribute("data-slot")));
    });
    document.querySelectorAll("#phone-deck [data-act]").forEach(function (el) {
      el.addEventListener("click", function () {
        var act = el.getAttribute("data-act");
        var target = $("btn-" + act);
        if (target) target.click();
      });
    });
    $("btn-save").addEventListener("click", function () {
      clickSound(false);
      if (current) send({ type: "arcade-save", slot: slot });
    });
    $("btn-load").addEventListener("click", function () {
      clickSound(false);
      if (!current) return;
      try {
        var raw = localStorage.getItem(saveKey());
        if (raw) send({ type: "arcade-load", state: JSON.parse(raw) });
      } catch (e) {}
    });
    $("rom-file").addEventListener("change", function () {
      loadLocalFile($("rom-file").files && $("rom-file").files[0]);
    });
    $("rom-file-phone").addEventListener("change", function () {
      loadLocalFile($("rom-file-phone").files && $("rom-file-phone").files[0]);
    });
    ["dragenter", "dragover"].forEach(function (type) {
      document.addEventListener(type, function (ev) {
        if (!ev.dataTransfer) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "copy";
      });
    });
    document.addEventListener("drop", function (ev) {
      if (!ev.dataTransfer || !ev.dataTransfer.files || !ev.dataTransfer.files[0]) return;
      ev.preventDefault();
      loadLocalFile(ev.dataTransfer.files[0]);
    });
    $("crt-shield").addEventListener("click", function () {
      if ($("player").hidden) return;
      clickSound(false);
      engagePlayer();
    });
    $("btn-release").addEventListener("click", function () {
      if ($("player").hidden) return;
      clickSound(false);
      releasePlayer();
    });
    bindKnob($("knob-vol"));
    bindKnob($("knob-bri"));
    document.addEventListener("click", function (ev) {
      if (engaged && ev.target !== engaged && !engaged.contains(ev.target)) releaseKnob();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && current) send({ type: "arcade-pause" });
    });
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/arcade/sw.js", { scope: "/arcade" }).catch(function () {});
    window.addEventListener("resize", function () { setPower(powered); });
    setPower(false);
    document.addEventListener("arcade-started-local", watchPad);
  }

  fetch("/arcade/library.json").then(function (r) { return r.json(); }).then(function (data) {
    catalog = data;
    window.KP_ARCADE = { catalog: catalog, findPlayable: findPlayable, playCatalog: playCatalog, clickSound: clickSound, setPower: setPower, stopGame: stopGame };
    renderShelf();
    document.dispatchEvent(new Event("arcade-catalog"));
  }).catch(function () {
    $("game-credit").textContent = "The cartridge list could not be loaded.";
  });

  bootUi();
})();

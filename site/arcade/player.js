/* EmulatorJS host. Loaded only after the parent asks this frame to start. */
(function () {
  var started = false;
  var pending = null;

  function memoryStore() {
    var data = {};
    return {
      getItem: function (key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
      setItem: function (key, value) { data[key] = String(value); },
      removeItem: function (key) { delete data[key]; },
      clear: function () { data = {}; },
      key: function (index) { return Object.keys(data)[index] || null; },
      get length() { return Object.keys(data).length; }
    };
  }
  try { window.localStorage.getItem("kp"); } catch (err) {
    Object.defineProperty(window, "localStorage", { value: memoryStore() });
  }
  try { window.sessionStorage.getItem("kp"); } catch (err) {
    Object.defineProperty(window, "sessionStorage", { value: memoryStore() });
  }
  if (navigator.wakeLock) {
    navigator.wakeLock.request = function () {
      return Promise.resolve({
        released: false,
        type: "screen",
        release: function () { return Promise.resolve(); },
        addEventListener: function () {},
        removeEventListener: function () {}
      });
    };
  }

  function post(msg) {
    if (window.parent && window.parent !== window) window.parent.postMessage(msg, location.origin);
  }

  function boot(cfg) {
    if (started) return;
    started = true;
    window.EJS_player = "#game";
    window.EJS_core = cfg.core;
    window.EJS_gameUrl = cfg.gameUrl;
    window.EJS_gameName = cfg.gameName || "game";
    window.EJS_pathtodata = "/arcade/emu/data/";
    window.EJS_startOnLoaded = true;
    window.EJS_threads = false;
    window.EJS_disableDatabases = true;
    window.EJS_disableLocalStorage = true;
    window.EJS_language = "en-US";
    window.EJS_disableAutoLang = false;
    window.EJS_Buttons = {
      playPause: false, restart: false, mute: false, settings: false,
      fullscreen: false, saveState: false, loadState: false, screenRecord: false,
      gamepad: false, cheat: false, volume: false, saveSavFiles: false,
      loadSavFiles: false, quickSave: false, quickLoad: false, screenshot: false,
      cacheManager: false, exitEmulation: false
    };
    window.EJS_ready = function () { post({ type: "arcade-ready" }); };
    window.EJS_onGameStart = function () { post({ type: "arcade-started" }); };
    var s = document.createElement("script");
    s.src = "/arcade/emu/data/loader.js";
    s.onerror = function () { post({ type: "arcade-error", message: "emulator failed to load" }); };
    document.body.appendChild(s);
  }

  function emu() {
    return window.EJS_emulator || null;
  }

  window.addEventListener("message", function (ev) {
    if (ev.origin !== location.origin || !ev.data || typeof ev.data !== "object") return;
    var d = ev.data;
    if (d.type === "arcade-boot") {
      pending = d;
      boot(d);
      return;
    }
    var e = emu();
    if (!e || !e.gameManager) return;
    try {
      if (d.type === "arcade-pause") e.pause();
      else if (d.type === "arcade-play") e.play();
      else if (d.type === "arcade-mute") e.setVolume(d.muted ? 0 : (d.volume == null ? 0.7 : d.volume));
      else if (d.type === "arcade-volume") e.setVolume(d.volume);
      else if (d.type === "arcade-save") {
        var state = e.gameManager.getState();
        post({ type: "arcade-state", slot: d.slot, state: Array.from(state) });
      } else if (d.type === "arcade-load" && d.state) {
        e.gameManager.loadState(new Uint8Array(d.state));
      } else if (d.type === "arcade-input") {
        e.gameManager.simulateInput(0, d.index, d.value);
      }
    } catch (err) {
      post({ type: "arcade-error", message: String(err && err.message || err) });
    }
  });

  function shutdown() {
    var e = emu();
    try {
      if (e && typeof e.pause === "function") e.pause();
    } catch (err) {}
    try {
      if (e && e.gameManager && typeof e.gameManager.toggleMainLoop === "function") e.gameManager.toggleMainLoop(0);
    } catch (err) {}
    try {
      if (e && e.gameManager && typeof e.gameManager.restart === "function") e.gameManager.restart();
    } catch (err) {}
    try { window.EJS_emulator = null; } catch (err) {}
    started = false;
  }

  window.addEventListener("message", function (ev) {
    if (ev.origin !== location.origin || !ev.data) return;
    if (ev.data.type === "arcade-halt") shutdown();
  });

  window.addEventListener("pagehide", shutdown);
  window.addEventListener("unload", shutdown);

  post({ type: "arcade-frame" });
})();

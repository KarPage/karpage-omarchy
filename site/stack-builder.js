/* KarPage Stack showcase: arrange the photographed units. The units themselves are not playable. */
(function () {
  var teaser = document.querySelector("video.reel");
  var muteBtn = document.querySelector(".reel-mute");
  if (teaser) {
    var calm = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var userHeard = false;
    var paintMute = function () {
      if (!muteBtn) return;
      var muted = teaser.muted || teaser.volume === 0;
      muteBtn.setAttribute("aria-pressed", muted ? "false" : "true");
      muteBtn.setAttribute("aria-label", muted ? "Unmute teaser" : "Mute teaser");
    };
    var syncTeaser = function () {
      teaser.controls = false;
      teaser.removeAttribute("controls");
      teaser.playsInline = true;
      teaser.setAttribute("playsinline", "");
      teaser.setAttribute("webkit-playsinline", "");
      if (calm && calm.matches) {
        teaser.pause();
        teaser.autoplay = false;
        return;
      }
      teaser.autoplay = true;
      if (!teaser.paused) return;
      if (!userHeard) {
        teaser.muted = true;
        teaser.defaultMuted = true;
      }
      var play = teaser.play();
      if (play && play.catch) play.catch(function () {});
    };
    if (muteBtn) {
      muteBtn.addEventListener("click", function () {
        var nextMuted = !teaser.muted;
        teaser.muted = nextMuted;
        teaser.defaultMuted = nextMuted;
        userHeard = !nextMuted;
        if (!nextMuted) {
          if (teaser.volume === 0) teaser.volume = 1;
          var play = teaser.play();
          if (play && play.catch) play.catch(function () {});
        }
        paintMute();
      });
      teaser.addEventListener("volumechange", paintMute);
      paintMute();
    }
    if (calm && calm.addEventListener) calm.addEventListener("change", syncTeaser);
    syncTeaser();
  }
})();

(function () {
  var root = document.getElementById("stack-build");
  if (!root) return;

  var UNITS = [
    { id: "vt-m5", name: "TV" },
    { id: "st-m5", name: "Radio" },
    { id: "ge-m5", name: "Equalizer" },
    { id: "ta-m5", name: "Amp" },
    { id: "tc-m5", name: "Cassette" },
    { id: "sl-m5", name: "Record Player" }
  ];
  var START = (root.getAttribute("data-start") || "vt-m5 st-m5 ta-m5 sl-m5").trim().split(/\s+/);
  var stage = root.querySelector(".stack-build-stage");
  var rack = root.querySelector(".stack-build-rack");
  var shelf = root.querySelector(".stack-build-shelf");
  var live = root.querySelector(".stack-build-live");
  var reset = root.querySelector(".stack-build-reset");
  var order = START.slice();
  var inView = false;
  rank();

  function img(id) { return rack.querySelector('img[data-unit="' + id + '"]'); }
  function button(id) { return root.querySelector('button[data-unit="' + id + '"]'); }

  function label() {
    return order.map(function (id) {
      return UNITS.filter(function (u) { return u.id === id; })[0].name;
    }).join(", ");
  }

  function unitHeight(node, unitW) {
    return unitW * ((node && node.naturalHeight && node.naturalWidth) ? node.naturalHeight / node.naturalWidth : 0.4);
  }

  function rank() {
    var top = order.indexOf("sl-m5") >= 0;
    order = order.filter(function (id) { return id !== "sl-m5"; });
    if (top) order.push("sl-m5");
  }

  function stackHeight(ids, unitW, shelfH) {
    return ids.reduce(function (seat, id) {
      return seat + unitHeight(img(id), unitW);
    }, shelfH * 0.9);
  }

  function layout() {
    var rackW = rack.clientWidth || 1;
    // offsetHeight, not the drawn size: the rack is scaled to fit, and the seat must not move with the scale.
    var shelfH = shelf.offsetHeight || rackW * 265 / 1400;
    // Units stay narrower than the shelf so the wood reads as a shelf under the stack.
    var unitW = rackW * 0.78;
    rank();
    order.forEach(function (id, i) {
      var node = img(id);
      if (!node) return;
      node.style.width = unitW + "px";
      node.style.left = ((rackW - unitW) / 2) + "px";
      node.style.bottom = stackHeight(order.slice(0, i + 1), unitW, shelfH) - unitHeight(node, unitW) + "px";
      node.style.zIndex = String(2 + i);
    });
    UNITS.forEach(function (u) {
      var node = img(u.id);
      var on = order.indexOf(u.id) >= 0;
      if (node) {
        node.hidden = !on;
        node.style.display = on ? "block" : "none";
      }
      var btn = button(u.id);
      if (btn) btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    rack.style.height = stackHeight(order, unitW, shelfH) + "px";
    // Scale from the full rack, with SL-M5 on top, so removing a unit does not resize the rest.
    var fullH = stackHeight(UNITS.map(function (u) { return u.id; }), unitW, shelfH);
    var room = stage.clientHeight - 28;
    var scale = fullH > room ? room / fullH : 1;
    rack.style.transform = "translateX(-50%) scale(" + scale + ")";
  }

  function announce() {
    if (live) live.textContent = order.length ? "Stack, bottom to top: " + label() + "." : "The shelf is empty.";
  }

  function toggle(id) {
    var at = order.indexOf(id);
    if (at >= 0) order.splice(at, 1);
    else order.push(id);
    rank();
    layout();
    announce();
  }

  function restore() {
    order = START.slice();
    rank();
    layout();
    announce();
  }

  function keysOpen() {
    var sheet = document.querySelector(".ck.kx");
    return !!(sheet && !sheet.hidden);
  }

  root.querySelectorAll("button[data-unit]").forEach(function (btn) {
    btn.addEventListener("click", function () { toggle(btn.getAttribute("data-unit")); });
  });
  if (reset) reset.addEventListener("click", restore);

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      inView = entries[0] && entries[0].isIntersecting;
    }, { threshold: 0.2 }).observe(root);
  } else {
    inView = true;
  }

  document.addEventListener("keydown", function (ev) {
    if (!/^[1-6]$/.test(ev.key) || ev.altKey || ev.ctrlKey || ev.metaKey || ev.defaultPrevented) return;
    var t = ev.target;
    if (document.documentElement.classList.contains("lb-on") || keysOpen()) return;
    if (t && t.closest && t.closest("input, textarea, select, [contenteditable]")) return;
    var focused = root === document.activeElement || root.contains(document.activeElement);
    if (!inView && !focused) return;
    var unit = UNITS[+ev.key - 1];
    if (!unit) return;
    ev.preventDefault();
    toggle(unit.id);
  });

  window.addEventListener("resize", layout);
  if (shelf.complete) layout();
  else shelf.addEventListener("load", layout);
  rack.querySelectorAll("img[data-unit]").forEach(function (node) {
    if (!node.complete) node.addEventListener("load", layout);
  });
  layout();
})();

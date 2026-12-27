/* KarPage Stack showcase: arrange the photographed units. The units themselves are not playable. */
(function () {
  var root = document.getElementById("stack-build");
  if (!root) return;

  var UNITS = [
    { id: "st-m5", key: "1", name: "ST-M5" },
    { id: "ge-m5", key: "2", name: "GE-M5" },
    { id: "ta-m5", key: "3", name: "TA-M5" },
    { id: "tc-m5", key: "4", name: "TC-M5" },
    { id: "sl-m5", key: "5", name: "SL-M5" }
  ];
  var START = (root.getAttribute("data-start") || "st-m5 ta-m5 sl-m5").trim().split(/\s+/);
  var stage = root.querySelector(".stack-build-stage");
  var rack = root.querySelector(".stack-build-rack");
  var shelf = root.querySelector(".stack-build-shelf");
  var live = root.querySelector(".stack-build-live");
  var reset = root.querySelector(".stack-build-reset");
  var order = START.slice();
  var inView = false;

  function img(id) { return rack.querySelector('img[data-unit="' + id + '"]'); }
  function button(id) { return root.querySelector('button[data-unit="' + id + '"]'); }

  function label() {
    var names = ["VT-M5"].concat(order.map(function (id) {
      var unit = UNITS.filter(function (u) { return u.id === id; })[0];
      return unit ? unit.name : id;
    }));
    return names.join(", ");
  }

  function layout(settled) {
    var shelfH = shelf.getBoundingClientRect().height || shelf.naturalHeight || 1;
    var rackW = rack.clientWidth || 1;
    var unitW = rackW * 0.9;
    var overlap = Math.max(4, unitW * 0.012);
    var seat = shelfH * 0.92;
    var ids = ["vt-m5"].concat(order);
    ids.forEach(function (id, i) {
      var node = img(id);
      if (!node) return;
      var h = unitW * (node.naturalHeight / node.naturalWidth || 0.4);
      node.hidden = false;
      node.style.width = unitW + "px";
      node.style.left = ((rackW - unitW) / 2) + "px";
      node.style.bottom = seat + "px";
      node.style.zIndex = String(2 + i);
      seat += h - overlap;
    });
    UNITS.forEach(function (u) {
      var node = img(u.id);
      var on = order.indexOf(u.id) >= 0;
      if (node) node.hidden = !on;
      var btn = button(u.id);
      if (btn) btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var stackH = seat + overlap;
    rack.style.height = stackH + "px";
    var room = stage.clientHeight - 28;
    var scale = stackH > room ? room / stackH : 1;
    rack.style.transform = "translateX(-50%) scale(" + scale + ")";
    if (!settled && !window.matchMedia("(max-width: 760px)").matches && rackW > 0) {
      var wantRack = Math.min(760, room / (stackH / rackW));
      var fitted = Math.ceil(wantRack + 28);
      if (Math.abs(stage.clientWidth - fitted) > 2) {
        stage.style.width = fitted + "px";
        layout(true);
        return;
      }
    } else if (settled !== true && stage.style.width && window.matchMedia("(max-width: 760px)").matches) {
      stage.style.width = "";
    }
  }

  function announce() {
    if (live) live.textContent = "Stack, bottom to top: " + label() + ".";
  }

  function toggle(id) {
    var at = order.indexOf(id);
    if (at >= 0) order.splice(at, 1);
    else order.push(id);
    layout();
    announce();
  }

  function restore() {
    order = START.slice();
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
    if (!/^[1-5]$/.test(ev.key) || ev.altKey || ev.ctrlKey || ev.metaKey || ev.defaultPrevented) return;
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

/* Hidden catalog entrance. The footer serial opens login only. The catalog itself stays session-gated. */
(function () {
  var trigger = document.querySelector("[data-refs-gate]");
  if (!trigger) return;

  var root = document.documentElement;
  var panel = document.createElement("div");
  panel.className = "refs-gate";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "refs-gate-title");
  panel.innerHTML =
    '<div class="refs-gate-card">' +
      '<p class="refs-gate-k" id="refs-gate-title">KP-A · ACCESS</p>' +
      '<p class="refs-gate-sn">SN 7C-04A</p>' +
      '<label>ID<input name="id" autocomplete="username" spellcheck="false"></label>' +
      '<label>KEY<input name="key" type="password" autocomplete="current-password"></label>' +
      '<p class="refs-gate-status" role="status" aria-live="polite"></p>' +
      '<div class="refs-gate-actions">' +
        '<button type="button" class="refs-gate-go">ENTER</button>' +
        '<button type="button" class="refs-gate-x">CLOSE</button>' +
      "</div>" +
    "</div>";
  document.body.appendChild(panel);

  var id = panel.querySelector('input[name="id"]');
  var key = panel.querySelector('input[name="key"]');
  var status = panel.querySelector(".refs-gate-status");
  var go = panel.querySelector(".refs-gate-go");
  var CLICKS_NEEDED = 3;
  var CLICK_WINDOW_MS = 1200;
  var HOLD_MS = 2000;
  var MOVE_PX = 12;
  var clicks = 0;
  var clickTimer = 0;
  var holdTimer = 0;
  var holdX = 0;
  var holdY = 0;
  var holding = false;
  var lastPointer = "mouse";
  var fromTouch = false;
  var suppressClick = false;
  var ignorePanelCloseUntil = 0;

  function open() {
    panel.hidden = false;
    root.classList.add("lb-on");
    status.textContent = "";
    key.value = "";
    id.focus();
  }
  function close() {
    panel.hidden = true;
    root.classList.remove("lb-on");
    key.value = "";
    trigger.focus();
  }
  async function submit() {
    status.textContent = "";
    go.disabled = true;
    try {
      var res = await fetch("/api/catalog-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id: id.value, key: key.value }),
      });
      if (res.ok) {
        window.location.href = "/references";
        return;
      }
      var owner = await fetch("/api/lr-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id: id.value, key: key.value }),
      });
      if (!owner.ok) {
        status.textContent = "ACCESS DENIED";
        key.value = "";
        key.focus();
        return;
      }
      var data = await owner.json();
      window.location.href = data.path || "/";
    } catch (e) {
      status.textContent = "ACCESS DENIED";
    } finally {
      go.disabled = false;
    }
  }

  function resetClicks() {
    clicks = 0;
    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = 0;
    }
  }
  function cancelHold() {
    holding = false;
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = 0;
    }
  }
  function onSerialClick(ev) {
    if (suppressClick || fromTouch || lastPointer === "touch") {
      suppressClick = false;
      fromTouch = false;
      resetClicks();
      return;
    }
    if (ev.detail === 0) {
      resetClicks();
      open();
      return;
    }
    clicks += 1;
    if (clickTimer) clearTimeout(clickTimer);
    if (clicks >= CLICKS_NEEDED) {
      resetClicks();
      open();
      return;
    }
    clickTimer = setTimeout(resetClicks, CLICK_WINDOW_MS);
  }

  trigger.addEventListener("pointerdown", function (ev) {
    lastPointer = ev.pointerType || "mouse";
    if (ev.pointerType !== "touch") return;
    if (ev.button && ev.button !== 0) return;
    fromTouch = true;
    cancelHold();
    holding = true;
    holdX = ev.clientX;
    holdY = ev.clientY;
    holdTimer = setTimeout(function () {
      holdTimer = 0;
      if (!holding) return;
      holding = false;
      suppressClick = true;
      ignorePanelCloseUntil = Date.now() + 700;
      resetClicks();
      open();
      setTimeout(function () { suppressClick = false; }, 800);
    }, HOLD_MS);
  });
  trigger.addEventListener("pointermove", function (ev) {
    if (!holding) return;
    var dx = ev.clientX - holdX;
    var dy = ev.clientY - holdY;
    if (dx * dx + dy * dy > MOVE_PX * MOVE_PX) cancelHold();
  });
  trigger.addEventListener("pointerup", function () {
    cancelHold();
    if (fromTouch) setTimeout(function () { fromTouch = false; }, 500);
  });
  trigger.addEventListener("pointercancel", function () {
    cancelHold();
    fromTouch = false;
  });
  trigger.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
  trigger.addEventListener("selectstart", function (ev) { ev.preventDefault(); });
  trigger.addEventListener("click", onSerialClick);
  panel.querySelector(".refs-gate-x").addEventListener("click", close);
  go.addEventListener("click", submit);
  panel.addEventListener("click", function (ev) {
    if (ev.target !== panel) return;
    if (Date.now() < ignorePanelCloseUntil) return;
    close();
  });
  panel.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(); }
    if (ev.key === "Enter") { ev.preventDefault(); submit(); }
  });
})();

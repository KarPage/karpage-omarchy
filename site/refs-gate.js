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
      if (!res.ok) {
        status.textContent = "ACCESS DENIED";
        key.value = "";
        key.focus();
        return;
      }
      window.location.href = "/references";
    } catch (e) {
      status.textContent = "ACCESS DENIED";
    } finally {
      go.disabled = false;
    }
  }

  trigger.addEventListener("click", open);
  panel.querySelector(".refs-gate-x").addEventListener("click", close);
  go.addEventListener("click", submit);
  panel.addEventListener("click", function (ev) { if (ev.target === panel) close(); });
  panel.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(); }
    if (ev.key === "Enter") { ev.preventDefault(); submit(); }
  });
})();

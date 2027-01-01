// Server-side HTML for the private Life Record. Callers supply the record after auth.

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatLaTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const pick = (type) => (parts.find((part) => part.type === type) || {}).value || "";
  return `${pick("month")} ${pick("day")}, ${pick("hour")}:${pick("minute")} ${pick("dayPeriod")} PT`;
}

const PAGE_CSS = `
@font-face{font-family:"Share Tech Mono";src:url(/fonts/ShareTechMono-Regular.woff2) format("woff2");font-display:swap}
:root{color-scheme:dark;--bg:#000;--well:#06100b;--fg:#e9f3ee;--muted:#9fb8ab;--accent:#5c9b7f;--line:rgba(92,155,127,.55);--line-dim:rgba(92,155,127,.28);--mono:"Share Tech Mono",ui-monospace,Menlo,Consolas,monospace}
*{box-sizing:border-box;border-radius:0}
html,body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 var(--mono)}
body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.wrap{max-width:820px;margin:0 auto;padding:28px 20px 64px}
.kicker,.sn,.label,.serial{letter-spacing:.16em;text-transform:uppercase}
.chip{letter-spacing:.04em}
.kicker{margin:0;color:var(--accent);font-size:11px}
h1{margin:8px 0 6px;font-size:28px;font-weight:400;letter-spacing:.08em}
.sub{margin:0 0 22px;color:var(--muted);font-style:italic}
.frame{position:relative;border:1px solid var(--line);background:
 linear-gradient(var(--accent),var(--accent)) 0 0/10px 1px no-repeat,
 linear-gradient(var(--accent),var(--accent)) 0 0/1px 10px no-repeat,
 linear-gradient(var(--accent),var(--accent)) 100% 0/10px 1px no-repeat,
 linear-gradient(var(--accent),var(--accent)) 100% 0/1px 10px no-repeat,
 linear-gradient(var(--accent),var(--accent)) 0 100%/10px 1px no-repeat,
 linear-gradient(var(--accent),var(--accent)) 0 100%/1px 10px no-repeat,
 linear-gradient(var(--accent),var(--accent)) 100% 100%/10px 1px no-repeat,
 linear-gradient(var(--accent),var(--accent)) 100% 100%/1px 10px no-repeat,
 #020806}
.profile,.chapter,.now,.owner,.login{padding:18px 16px;margin:0 0 16px}
.profile p,.story,.now p{margin:0;color:var(--fg)}
.timeline{position:relative;padding-left:18px}
.timeline:before{content:"";position:absolute;left:4px;top:8px;bottom:8px;width:1px;background:var(--line-dim)}
.chapter{position:relative}
.chapter:before{content:"";position:absolute;left:-18px;top:22px;width:7px;height:7px;border:1px solid var(--accent);background:#000}
.bar{display:flex;justify-content:space-between;gap:12px;margin:0 0 8px;color:var(--muted);font-size:11px}
.serial{color:var(--accent)}
h2{margin:0 0 6px;font-size:18px;font-weight:400}
.place{margin:0 0 12px;color:var(--muted);font-style:italic}
.meta{margin:12px 0 0;color:var(--muted);font-size:13px}
.meta b{color:var(--accent);font-weight:400;letter-spacing:.12em}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0}
.chip{border:1px solid var(--line-dim);padding:3px 7px;color:var(--muted);font-size:11px}
.owner h2,.login h2{margin-bottom:12px}
.owner label,.login label{display:grid;gap:6px;margin:0 0 12px;color:var(--muted);font-size:11px;letter-spacing:.16em}
.owner input,.login input{width:100%;padding:8px 10px;border:1px solid var(--line-dim);background:#000;color:var(--fg);font:14px/1.3 var(--mono);-webkit-user-select:text;user-select:text}
.row{display:flex;gap:8px;flex-wrap:wrap}
button{padding:8px 10px;border:1px solid var(--line);background:#04110c;color:var(--fg);font:12px/1 var(--mono);letter-spacing:.16em;cursor:pointer}
button.go{border-color:var(--accent);color:var(--accent)}
button:active{transform:translateY(1px)}
.status{min-height:1.2em;margin:0 0 12px;color:#e07a62;font-size:11px;letter-spacing:.14em}
table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px}
th,td{border:1px solid var(--line-dim);padding:7px 8px;text-align:left;vertical-align:top}
td.when{white-space:nowrap}
th{color:var(--accent);font-weight:400;letter-spacing:.12em}
.muted{color:var(--muted)}
.fresh{margin:12px 0 0;padding:10px;border:1px solid var(--line);word-break:break-all}
.mark{position:fixed;right:12px;bottom:10px;color:rgba(92,155,127,.18);font-size:10px;letter-spacing:.14em;pointer-events:none}
@media (max-width:640px){h1{font-size:22px}.wrap{padding:20px 14px 48px}table,thead,tbody,tr,th,td{display:block}th{border-bottom:0}td{border-top:0}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
@media print{html,body,.wrap,.mark{display:none!important;visibility:hidden!important}}
`;

const LOCK_JS = `
(function(){
  var root=document.querySelector("[data-lock]");
  if(!root) return;
  function stop(ev){ev.preventDefault();}
  ["copy","cut","contextmenu","dragstart","selectstart"].forEach(function(name){
    root.addEventListener(name, stop);
    document.addEventListener(name, function(ev){
      if(ev.target && ev.target.closest && ev.target.closest("input,textarea,button")) return;
      stop(ev);
    });
  });
  document.addEventListener("keydown", function(ev){
    var k=(ev.key||"").toLowerCase();
    if((ev.ctrlKey||ev.metaKey) && (k==="c"||k==="x"||k==="a"||k==="s"||k==="p"||k==="u")) ev.preventDefault();
  });
})();
`;

function shell({ title, body, lock = false }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow, noarchive"><meta name="referrer" content="no-referrer"><title>${escapeHtml(title)}</title><style>${PAGE_CSS}</style></head><body>${body}${lock ? `<script>${LOCK_JS}</script>` : ""}</body></html>`;
}

export function renderLogin({ denied = false } = {}) {
  return shell({
    title: "Authentication required",
    body: `<main class="wrap"><section class="frame login"><p class="kicker">KP-A · ACCESS</p><p class="sn muted">SN 7C-04A</p><h2>OWNER KEY</h2><form id="lr-login"><label>ID<input name="id" autocomplete="username" spellcheck="false"></label><label>KEY<input name="key" type="password" autocomplete="current-password"></label><p class="status" role="status">${denied ? "ACCESS DENIED" : ""}</p><div class="row"><button class="go" type="submit">ENTER</button></div></form></section></main><script>
(function(){
  var form=document.getElementById("lr-login");
  form.addEventListener("submit", async function(ev){
    ev.preventDefault();
    var status=form.querySelector(".status");
    status.textContent="";
    var id=form.id.value, key=form.key.value;
    try{
      var res=await fetch("/api/lr-login",{method:"POST",headers:{"content-type":"application/json"},credentials:"same-origin",body:JSON.stringify({id:id,key:key})});
      if(!res.ok){status.textContent="ACCESS DENIED";form.key.value="";form.key.focus();return;}
      location.reload();
    }catch(e){status.textContent="ACCESS DENIED";}
  });
})();
</script>`,
  });
}

export function renderInactive() {
  return shell({
    title: "Link inactive",
    body: `<main class="wrap"><section class="frame login"><p class="kicker">KP-A · ACCESS</p><p>This link is no longer active</p></section></main>`,
  });
}

export function renderDenied() {
  return shell({
    title: "Authentication required",
    body: `<main class="wrap"><p class="kicker">AUTHENTICATION REQUIRED</p></main>`,
  });
}

function tagsHtml(tags) {
  return String(tags || "")
    .split("·")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map((tag) => `<span class="chip">${escapeHtml(tag)}</span>`)
    .join("");
}

function chapterHtml(chapter, index) {
  const serial = `LR-${String(index + 1).padStart(2, "0")}`;
  const lives = chapter.livesOn
    ? `<p class="meta"><b>Lives on in:</b> ${escapeHtml(chapter.livesOn)}</p>`
    : "";
  return `<article class="frame chapter"><div class="bar"><span class="serial">${serial}</span></div><h2>${escapeHtml(chapter.title)}</h2><p class="place">${escapeHtml(chapter.place)}</p><p class="story">${escapeHtml(chapter.story)}</p><p class="meta"><b>Lesson:</b> ${escapeHtml(chapter.lesson)}</p><div class="tags">${tagsHtml(chapter.tags)}</div><p class="meta"><b>Status:</b> ${escapeHtml(chapter.status)}</p>${lives}</article>`;
}

function ownerHtml(links) {
  const rows = (links || []).map((link) => {
    const state = link.revokedAt ? "REVOKED" : "ACTIVE";
    const seen = [link.lastDevice, link.lastBrowser, link.lastCountry].filter(Boolean).join(" · ") || "—";
    const revoke = link.revokedAt
      ? ""
      : `<button type="button" data-revoke="${escapeHtml(link.id)}">REVOKE</button>`;
    return `<tr><td>${escapeHtml(link.label)}</td><td>${escapeHtml(state)}</td><td class="when">${escapeHtml(formatLaTime(link.createdAt))}</td><td class="when">${escapeHtml(formatLaTime(link.firstOpenAt))}</td><td class="when">${escapeHtml(formatLaTime(link.lastOpenAt))}</td><td>${escapeHtml(String(link.openCount || 0))}</td><td>${escapeHtml(seen)}</td><td>${revoke}</td></tr>`;
  }).join("");
  return `<section class="frame owner" data-owner>
    <p class="kicker">OWNER VIEW</p>
    <h2>SHARE LINKS</h2>
    <form id="lr-create"><label>LABEL<input name="label" maxlength="80" spellcheck="false" placeholder="Elon recruiter"></label><div class="row"><button class="go" type="submit">CREATE LINK</button><button type="button" id="lr-logout">LOG OUT</button></div></form>
    <p class="status" id="lr-owner-status" role="status"></p>
    <div class="fresh" id="lr-fresh" hidden><p class="muted">NEW LINK</p><p id="lr-fresh-url"></p><button type="button" id="lr-copy">COPY</button></div>
    <table><thead><tr><th>LABEL</th><th>STATE</th><th>CREATED</th><th>FIRST OPEN</th><th>LAST OPEN</th><th>OPENS</th><th>CLIENT</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="8" class="muted">NO LINKS YET</td></tr>`}</tbody></table>
  </section>
  <script>
  (function(){
    var status=document.getElementById("lr-owner-status");
    var fresh=document.getElementById("lr-fresh");
    var freshUrl=document.getElementById("lr-fresh-url");
    document.getElementById("lr-create").addEventListener("submit", async function(ev){
      ev.preventDefault();
      status.textContent="";
      var label=ev.target.label.value.trim();
      var base=location.pathname.endsWith("/")?location.pathname.slice(0,-1):location.pathname;
      var res=await fetch(base+"/links",{method:"POST",headers:{"content-type":"application/json"},credentials:"same-origin",body:JSON.stringify({label:label})});
      var data=await res.json().catch(function(){return {};});
      if(!res.ok || !data.url){status.textContent="CREATE FAILED";return;}
      fresh.hidden=false;
      freshUrl.textContent=data.url;
    });
    document.getElementById("lr-copy").addEventListener("click", async function(){
      try{await navigator.clipboard.writeText(freshUrl.textContent||""); status.textContent="COPIED";}
      catch(e){status.textContent="COPY FAILED";}
    });
    document.getElementById("lr-logout").addEventListener("click", async function(){
      await fetch("/api/lr-login",{method:"POST",headers:{"content-type":"application/json"},credentials:"same-origin",body:JSON.stringify({logout:true})});
      location.reload();
    });
    document.querySelectorAll("[data-revoke]").forEach(function(btn){
      btn.addEventListener("click", async function(){
        var base=location.pathname.endsWith("/")?location.pathname.slice(0,-1):location.pathname;
        var res=await fetch(base+"/links",{method:"POST",headers:{"content-type":"application/json"},credentials:"same-origin",body:JSON.stringify({revoke:btn.getAttribute("data-revoke")})});
        if(res.ok) location.reload();
        else status.textContent="REVOKE FAILED";
      });
    });
  })();
  </script>`;
}

export function renderRecord(record, { owner = false, links = [], mark = "" } = {}) {
  const chapters = Array.isArray(record.chapters) ? record.chapters : [];
  const body = `<main class="wrap" data-lock>
    <p class="kicker">PRIVATE RECORD</p>
    <h1>${escapeHtml(record.title)}</h1>
    <p class="sub">${escapeHtml(record.subtitle)}</p>
    ${owner ? ownerHtml(links) : ""}
    <section class="frame profile"><p class="kicker">PROFILE</p><p>${escapeHtml(record.profile)}</p></section>
    <div class="timeline">${chapters.map(chapterHtml).join("")}</div>
    <section class="frame now"><p class="kicker">NOW</p><h2>${escapeHtml(record.nowTitle)}</h2><p>${escapeHtml(record.nowStory)}</p></section>
  </main>${mark ? `<div class="mark">${escapeHtml(mark)}</div>` : ""}`;
  return shell({ title: record.title || "Life Record", body, lock: true });
}

export function recordLooksComplete(record) {
  if (!record || typeof record !== "object") return false;
  if (!record.title || !record.subtitle || !record.profile || !record.nowTitle || !record.nowStory) return false;
  if (!Array.isArray(record.chapters) || record.chapters.length !== 10) return false;
  return record.chapters.every((ch) => ch && ch.title && ch.place && ch.story && ch.lesson && ch.tags && ch.status);
}

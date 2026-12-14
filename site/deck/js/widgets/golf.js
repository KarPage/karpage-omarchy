// Music station (internal id golf): YouTube (official IFrame API, visible player >= 200x200), plain audio links,
// or OmaRaptor through the optional local bridge. LED spectrum + per-track TIME ruler.
import { h, bus, clamp, setChip } from '../util.js';
import { topo } from '../art.js';
import * as bridge from '../bridge.js';
import { waveFx } from '../eva-wave.js';

export const meta = { title: 'Music station', serial: 'MUS-0002', chip: true };
const VIZ = ['bars', 'mirror', 'scope'];
const VIZ_LABEL = { bars: 'LED bars', mirror: 'Mirror VU', scope: 'Scope line' };
const MAX_DUR = 24 * 3600;      // longer (or forged) durations are treated as a live stream

export function ytId(s) {
  try {
    const u = new URL(s.trim());
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1);
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = u.searchParams.get('v') || (u.pathname.match(/^\/(embed|shorts|live)\/([^/?#]+)/) || [])[2];
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}
export const fmt = s => { if (!isFinite(s) || s < 0) return '--:--'; s = Math.floor(s); const hh = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (hh ? hh + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0'); };
export function rulerSteps(dur) {
  const majors = [10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200];
  const major = majors.find(m => dur / m <= 8) || 7200;
  const med = major / 2, minor = major >= 60 ? major / 6 : major / 5;
  return { major, med, minor };
}

// ---- YouTube IFrame API loader ----
let ytP;
function ytApi() {
  return ytP ||= new Promise((res, rej) => {
    if (window.YT?.Player) return res(window.YT);
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = h('script', { src: 'https://www.youtube.com/iframe_api' });
    s.onerror = () => { ytP = null; rej(new Error('YouTube API blocked')); };
    document.head.append(s);
    setTimeout(() => rej(new Error('YouTube API timeout')), 15000);
  });
}

export function mount(body, { cfg, panel, save, toast }) {
  const g = cfg.golf;
  const st = panel.querySelector('.chip-st');
  panel.querySelector('.ph .sp').after(h('span', { class: 'raptor' }, 'OMARAPTOR BRIDGE'));
  // ---------- DOM ----------
  const vwell = h('div', { class: 'vwell' }, topo(62, 20, 2, 14, 2.6, 1.0, 'lime'), h('span', { class: 'vl' }, 'VIDEO'), h('span', { class: 'vmsg' }, 'Paste a link to start'));
  const wavefx = waveFx(vwell);   // 0.4.0
  const wellcap = h('div', { class: 'wellcap' }, 'YouTube player stays visible · 200×200 min');
  const input = h('input', { type: 'url', placeholder: 'Paste YouTube or audio link …', 'aria-label': 'YouTube or audio link', spellcheck: 'false', autocomplete: 'off', maxlength: 2048 });
  const go = h('button', { class: 'kc sm', onclick: () => loadInput() }, 'Enter');
  const title = h('div', { class: 't' }, 'Nothing playing'), sub = h('div', { class: 'a' }, 'YouTube · audio URL');
  // 0.6.17: data-idle lets narrow decks show the short whole-word label IDLE instead of a mid-word ellipsis
  const idleTag = () => { const on = title.textContent === 'Nothing playing'; title.toggleAttribute('data-idle', on); sub.toggleAttribute('data-idle', on); };
  new MutationObserver(idleTag).observe(title, { childList: true, characterData: true, subtree: true }); idleTag();
  // on narrow decks the idle source reads YOUTUBE (the full line would run under the elapsed time); the full line returns when there is room
  const golfPanel = body.closest('.w-golf');
  const fitIdleSub = () => { const narrow = document.documentElement.dataset.pro === '1' && golfPanel && golfPanel.clientWidth > 0 && golfPanel.clientWidth <= 400; const want = narrow ? 'YouTube' : 'YouTube · audio URL'; if (sub.hasAttribute('data-idle') && sub.firstChild?.nodeValue !== undefined && sub.childNodes[0].nodeValue !== want) sub.childNodes[0].nodeValue = want; };
  new ResizeObserver(fitIdleSub).observe(golfPanel); new MutationObserver(fitIdleSub).observe(sub, { attributes: true, attributeFilter: ['data-idle'], childList: true }); fitIdleSub();
  const mYT = h('span', { class: 'tog' }, 'YT'), mAU = h('span', { class: 'tog' }, 'Audio URL'), mRP = h('button', { class: 'tog', title: 'Control OmaRaptor on this desktop (bridge)', hidden: true, onclick: () => setBridge(!useBridge) }, 'Raptor');
  const loop = h('button', { class: 'kc', 'aria-label': 'Loop', 'aria-pressed': String(g.loop), onclick: () => { g.loop = !g.loop; loop.setAttribute('aria-pressed', String(g.loop)); save(); } }, 'Loop');
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const vt = h('span', { class: 'vt' });
  const spec = h('button', { class: 'spec', title: 'Click to change the visualizer style', 'aria-label': 'Visualizer style', onclick: () => { g.viz = VIZ[(VIZ.indexOf(g.viz) + 1) % VIZ.length]; save(); label(); draw(true); } }, canvas, vt);
  const ticks = h('svg:svg', { viewBox: '0 0 1000 24', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const rl = h('div', { class: 'rl' }), prog = h('div', { class: 'prog' }), head = h('div', { class: 'head' });
  const ruler = h('div', { class: 'ruler', role: 'slider', tabindex: '0', 'aria-label': 'Seek (Left/Right = 5 s)', 'aria-valuemin': '0' }, ticks, rl, prog, head);
  const el = h('span', { class: 'e dseg' }, '0:00'), er = h('span', { class: 'r' }, 'END --:--');
  const bPrev = h('button', { class: 'kc', 'aria-label': 'Previous', onclick: () => step(-1) }, h('i', { class: 'ic prev' }));
  const bPlay = h('button', { class: 'kc on', 'aria-label': 'Play or pause (Space)', onclick: () => toggle() }, h('i', { class: 'ic play' }));
  const bNext = h('button', { class: 'kc', 'aria-label': 'Next', onclick: () => step(1) }, h('i', { class: 'ic next' }));
  const bPop = h('button', { class: 'kc', 'aria-label': 'Pop out video (P)', onclick: () => setFloat(!floating) }, h('i', { class: 'ic pop' }), 'Pop out', h('span', { class: 'kc sm' }, 'P'));
  const segs = Array.from({ length: 10 }, (_, i) => h('i', { 'data-i': i }));
  const volEl = h('span', { class: 'segs', role: 'slider', tabindex: '0', 'aria-label': 'Volume', 'aria-valuemin': '0', 'aria-valuemax': '100' }, segs);
  // Volume knob: the one round control on the faceplate (Nik asked for it). Drag up/down, mouse wheel, arrow keys; mirrors the segment bar.
  // v1.3: raised retro-military cap with an engraved reticle (rotates with the knob); the light overlay stays fixed.
  const S = (t, a, ...k) => h('svg:' + t, a, ...k);
  const kcap = S('svg', { class: 'kcap', viewBox: '0 0 100 100' },
    S('circle', { class: 'kc-rim', cx: 50, cy: 50, r: 30 }),
    S('circle', { class: 'kc-eng', cx: 50, cy: 50, r: 22 }),
    S('polygon', { class: 'kc-eng', points: '50,36 62.1,43 62.1,57 50,64 37.9,57 37.9,43' }),
    ...[0, 90, 180, 270].map(r => S('line', { class: 'kc-eng', x1: 50, y1: 22, x2: 50, y2: 30, transform: `rotate(${r} 50 50)` })),
    ...Array.from({ length: 24 }, (_, i) => S('line', { class: 'kc-dot', x1: 50, y1: 25.5, x2: 50, y2: 27, transform: `rotate(${i * 15} 50 50)` })),
    S('rect', { class: 'kc-hatch', x: 45.5, y: 45.5, width: 9, height: 9 }),
    S('line', { class: 'kc-ptr', x1: 50, y1: 6, x2: 50, y2: 24 }),
    S('polygon', { class: 'kc-tri', points: '50,29 46.6,35 53.4,35' }));
  const kdial = h('div', { class: 'kdial', 'aria-hidden': 'true' }, kcap);
  const kval = h('span', { class: 'kval dseg' }, '70');
  const kscale = h('i', { class: 'kscale', 'aria-hidden': 'true' });   // level meter: amber fill behind the ticks follows the volume
  const knob = h('div', { class: 'knob', role: 'slider', tabindex: '0', 'aria-label': 'Volume knob (drag, wheel or arrow keys)', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-keyshortcuts': 'ArrowUp ArrowDown ArrowLeft ArrowRight' }, kscale, kdial);
  const knobCol = h('div', { class: 'knobcol' }, h('span', { class: 'klab' }, 'VOL'), knob, h('span', { class: 'kread' }, kval));
  body.append(topo(20, 26, 3, 20, 2.6, 2.2, 'lime'),
    h('div', { class: 'well' }, vwell, wellcap),
    h('div', { class: 'gctl' },
      h('div', { class: 'linkin' }, h('b', null, '▸'), input, go),
      // LCD window: track readout + source tags, spectrum, seek scale and elapsed time share one recessed display.
      h('div', { class: 'hu' }, h('div', { class: 'hl' }, h('div', { class: 'lcdwin' },
        h('div', { class: 'np' }, h('div', null, title, sub), h('div', { class: 'm' }, mRP, mYT, mAU)),
        h('div', { class: 'sndrow' }, h('div', { class: 'vlab' }, h('span', null, 'SOUND')), spec),
        h('div', { class: 'timerow' }, h('div', { class: 'vlab' }, h('span', null, 'TIME')), ruler, h('div', { class: 'clk' }, el, er))),
        h('div', { class: 'trans' }, bPrev, bPlay, bNext, loop, h('span', { class: 'vol' }, 'VOL', volEl))), knobCol)));

  // ---------- floating / docked video window (lives outside the grid, never re-parented) ----------
  const scr = h('div', { class: 'scr' });
  const bPip = h('button', { class: 'kc sm', hidden: !('documentPictureInPicture' in window), onclick: () => docPip() }, 'PiP');
  const bDock = h('button', { class: 'kc sm', 'aria-label': 'Dock video', onclick: () => setFloat(false) }, '✕');
  const tb = h('div', { class: 'tb' }, h('i', { class: 'grip' }), h('b', null, 'Video · floating'), h('span', { class: 'sp' }), h('span', null, 'Drag anywhere'), bPip, bDock);
  const rz = h('i', { class: 'rz' });
  const vwin = h('div', { class: 'vwin' }, tb, scr, rz);
  document.body.append(vwin);
  let floating = false;
  function place() {
    if (!vwin.classList.contains('show')) return;
    if (floating) {
      const w = clamp(g.float.w, 220, innerWidth - 20), hgt = Math.round(w * 9 / 16) + tb.offsetHeight;
      const x = clamp(g.float.x ?? innerWidth - w - 48, 0, innerWidth - w), y = clamp(g.float.y ?? innerHeight - hgt - 70, 0, innerHeight - hgt);
      Object.assign(vwin.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: hgt + 'px' });
    } else {
      const r = vwell.getBoundingClientRect();
      Object.assign(vwin.style, { left: r.left + 1 + 'px', top: r.top + 1 + 'px', width: Math.max(200, r.width - 2) + 'px', height: Math.max(200, r.height - 2) + 'px' });
    }
  }
  function setFloat(on) {
    if (mode !== 'yt') { toast(mode === 'raptor' ? 'Video plays in OmaRaptor on your desktop' : 'No video for audio links'); return; }
    floating = on; vwin.classList.toggle('float', on); bPop.setAttribute('aria-pressed', String(on)); place();
    vwell.querySelector('.vmsg').textContent = on ? 'Video is floating · P to dock' : '';
  }
  drag(tb, (dx, dy, s) => { g.float.x = s.x + dx; g.float.y = s.y + dy; place(); }, () => ({ x: vwin.offsetLeft, y: vwin.offsetTop }), save);
  drag(rz, (dx, dy, s) => { g.float.w = clamp(s.w + dx, 220, innerWidth - 20); place(); }, () => ({ w: vwin.offsetWidth }), save);
  const ro = new ResizeObserver(place); ro.observe(vwell);
  addEventListener('resize', place);

  // ---------- backends ----------
  let mode = 'idle', yt = null, ytReady = false, audio = null, actx = null, analyser = null, real = false, sim = true;
  let dur = NaN, pos = 0, playing = false, raptor = null, useBridge = false, rpTimer, levels = null, idx = -1;
  const vol = () => g.vol;
  function setMode(m) {
    mode = m;
    mYT.classList.toggle('on', m === 'yt'); mAU.classList.toggle('on', m === 'audio'); mRP.setAttribute('aria-pressed', String(m === 'raptor'));
    vwin.classList.toggle('show', m === 'yt'); place();
    panel.classList.toggle('bridge', m === 'raptor');
    vwell.querySelector('.vl').textContent = m === 'yt' ? 'YOUTUBE PLAYER' : m === 'audio' ? 'AUDIO LINK · NO VIDEO' : m === 'raptor' ? 'OMARAPTOR · DESKTOP' : 'VIDEO';
    wellcap.textContent = m === 'raptor' ? 'Video plays in OmaRaptor on your desktop' : m === 'audio' ? 'Audio only · real spectrum when the host allows CORS' : 'YouTube player stays visible · 200×200 min';
    if (m !== 'yt') { floating = false; vwin.classList.remove('float'); }
    label();
  }
  function label() {
    const src = mode === 'raptor' ? (levels ? 'OmaRaptor levels' : 'Simulated') : real ? 'Live FFT' : mode === 'idle' ? 'Idle' : 'Simulated';
    vt.textContent = VIZ_LABEL[g.viz] + ' · ' + src;
    vt.classList.toggle('sim', src === 'Simulated');
    setChip(st, mode === 'idle' ? 'off' : playing ? 'live' : 'stale', mode === 'idle' ? 'Idle' : (playing ? 'Playing · ' : 'Paused · ') + (mode === 'yt' ? 'YouTube' : mode === 'audio' ? 'Audio link' : 'OmaRaptor'));
  }
  async function loadUrl(url, autoplay = true) {
    const id = ytId(url);
    let u; try { u = new URL(url); } catch { toast('That is not a link'); return; }
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && useBridge)) { toast('Use an https:// link'); return; }
    if (!g.queue.includes(u.href)) { g.queue.push(u.href); if (g.queue.length > 50) g.queue.shift(); save(); }
    idx = g.queue.indexOf(u.href);
    sub.textContent = 'Loading…';
    if (useBridge && raptor) {
      // OmaRaptor running: hand it the link. Not running (bridge 409) or unreachable: play it right here in the deck instead,
      // so Play / Enter always plays the link (never launches OmaRaptor).
      let up = false; try { up = !!(await bridge.call(raptor, '/v1/status')).player; } catch {}
      if (up) { try { await bridge.call(raptor, '/v1/cmd', { cmd: 'load', url: u.href }); toast('Sent to OmaRaptor'); return; } catch (e) { toast('OmaRaptor: ' + e.message + ' · playing in the deck'); } }
      else toast('OmaRaptor is not running · playing in the deck');
      if (u.protocol !== 'https:') { sub.textContent = 'Use an https:// link'; return; }
      useBridge = false; clearTimeout(rpTimer); levels = null; mode = 'idle';
    }
    stopAudio();
    if (id) {
      setMode('yt'); title.textContent = 'YouTube video'; dur = NaN; pos = 0;
      fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id))
        .then(r => r.ok ? r.json() : null).then(j => { if (j) { title.textContent = j.title.slice(0, 140); sub.textContent = (j.author_name || 'YouTube').slice(0, 60) + ' · YouTube'; } }).catch(() => {});
      try {
        const YT = await ytApi();
        if (yt && ytReady) { autoplay ? yt.loadVideoById(id) : yt.cueVideoById(id); }
        else {
          scr.replaceChildren(h('div'));
          yt = new YT.Player(scr.firstChild, {
            host: 'https://www.youtube-nocookie.com', videoId: id, width: '100%', height: '100%',
            playerVars: { playsinline: 1, rel: 0, enablejsapi: 1, origin: location.origin, autoplay: autoplay ? 1 : 0 },
            events: {
              onReady: () => { ytReady = true; yt.setVolume(vol()); if (!autoplay) yt.cueVideoById(id); },
              onStateChange: e => { playing = e.data === 1; if (e.data === 0) ended(); bPlay.firstChild.className = 'ic ' + (playing ? 'pause' : 'play'); label(); },
              onError: e => { const m = { 2: 'Bad video id', 5: 'Player error', 100: 'Video not found or private', 101: 'Owner blocks embedding', 150: 'Owner blocks embedding', 153: 'Embed refused (no referrer)' }[e.data] || 'YouTube error ' + e.data; sub.textContent = m + ' · open on YouTube'; toast(m); },
            },
          });
        }
      } catch (e) { sub.textContent = 'YouTube unavailable · ' + e.message; setChip(st, 'error', 'YouTube blocked'); }
    } else {
      setMode('audio');
      title.textContent = decodeURIComponent(u.pathname.split('/').pop() || u.host).slice(0, 120);
      sub.textContent = u.host + ' · audio link';
      startAudio(u.href, true, autoplay);
    }
  }
  function startAudio(src, withCors, autoplay) {
    audio = new Audio(); audio.preload = 'metadata';
    if (withCors) audio.crossOrigin = 'anonymous';
    audio.volume = vol() / 100;
    audio.onloadedmetadata = () => { dur = audio.duration; real = withCors; label(); buildRuler(); };
    audio.onplay = () => { playing = true; ensureCtx(); bPlay.firstChild.className = 'ic pause'; label(); };
    audio.onpause = () => { playing = false; bPlay.firstChild.className = 'ic play'; label(); };
    audio.onended = ended;
    audio.onerror = () => {
      if (withCors) { stopAudio(); startAudio(src, false, autoplay); return; }   // host has no CORS: play without analyser
      sub.textContent = 'Could not play this link'; setChip(st, 'error', 'Audio error');
    };
    audio.src = src;
    if (autoplay) audio.play().catch(() => { sub.textContent += ' · press play'; });
  }
  function ensureCtx() {
    if (!real || analyser || !audio) return;
    try {
      actx ||= new AudioContext();
      const srcNode = actx.createMediaElementSource(audio);
      analyser = actx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.72;
      srcNode.connect(analyser); analyser.connect(actx.destination);
      actx.resume();
    } catch { real = false; }
    label();
  }
  function stopAudio() { if (audio) { audio.onerror = null; audio.pause(); audio.removeAttribute('src'); audio.load(); audio = null; } analyser = null; real = false; }
  function ended() { if (g.loop) { seek(0); play(); } else step(1, true); }
  function play() { if (mode === 'yt' && ytReady) yt.playVideo(); else if (mode === 'audio') audio?.play(); else if (mode === 'raptor') rp('play'); }
  function toggle() {
    if (input.value.trim()) { loadInput(); return; }   // a pasted / dropped link in the field: Play plays it (Nik, Dec 8)
    if (mode === 'idle') { if (g.queue.length) loadUrl(g.queue[Math.max(0, idx)]); else input.focus(); return; }
    if (mode === 'yt' && ytReady) playing ? yt.pauseVideo() : yt.playVideo();
    else if (mode === 'audio' && audio) audio.paused ? audio.play() : audio.pause();
    else if (mode === 'raptor') rp('toggle');
  }
  function seek(s) {
    if (!isFinite(dur) || dur > MAX_DUR) return;
    s = clamp(s, 0, dur);
    if (mode === 'yt' && ytReady) yt.seekTo(s, true); else if (mode === 'audio' && audio) audio.currentTime = s; else if (mode === 'raptor') rp('seek', { value: s });
    pos = s; paintTime();
  }
  function step(d, auto) {
    if (mode === 'raptor') return rp(d > 0 ? 'next' : 'prev');
    if (!g.queue.length) return;
    const n = idx + d;
    if (n < 0 || n >= g.queue.length) { if (!auto) toast(d > 0 ? 'End of queue' : 'Start of queue'); return; }
    loadUrl(g.queue[n]);
  }
  function setVol(v) {
    v = clamp(Math.round(v), 0, 100); if (v === g.vol) return;
    g.vol = v; save();
    if (mode === 'yt' && ytReady) yt.setVolume(g.vol); if (audio) audio.volume = g.vol / 100; if (mode === 'raptor') rp('volume', { value: g.vol });
    paintVol();
  }
  function paintVol() { segs.forEach((s, i) => s.classList.toggle('on', i < Math.round(g.vol / 10))); volEl.setAttribute('aria-valuenow', g.vol); knob.setAttribute('aria-valuenow', g.vol); kdial.style.setProperty('--a', (-135 + g.vol * 2.7) + 'deg'); kval.textContent = String(g.vol); kscale.style.setProperty('--f', (g.vol * 2.7) + 'deg'); }
  { let d0 = null;
    // 1 % detents with friction (Nik, Dec 8): nothing moves until the pointer travels DEAD px, then one click per STEP px.
    const DEAD = 6, STEP = 4;
    knob.addEventListener('pointerdown', e => { d0 = { y: e.clientY, x: e.clientX, v: g.vol }; knob.setPointerCapture(e.pointerId); knob.classList.add('drag'); e.preventDefault(); knob.focus(); });
    knob.addEventListener('pointermove', e => { if (!d0) return; const t = (d0.y - e.clientY) + (e.clientX - d0.x), m = Math.max(0, Math.abs(t) - DEAD);
      setVol(d0.v + Math.sign(t) * Math.floor(m / STEP)); });
    const end = () => { d0 = null; knob.classList.remove('drag'); };
    knob.addEventListener('pointerup', end); knob.addEventListener('pointercancel', end);
    knob.addEventListener('wheel', e => { e.preventDefault(); setVol(g.vol + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    knob.addEventListener('keydown', e => { const k = e.key, st = k === 'PageUp' || k === 'PageDown' ? 10 : 1;
      if (['ArrowRight', 'ArrowUp', 'PageUp'].includes(k)) setVol(g.vol + st); else if (['ArrowLeft', 'ArrowDown', 'PageDown'].includes(k)) setVol(g.vol - st); else if (k === 'Home') setVol(0); else if (k === 'End') setVol(100); else return;
      e.preventDefault(); e.stopPropagation(); }); }
  volEl.addEventListener('click', e => { const i = e.target.dataset?.i; if (i != null) setVol((+i + 1) * 10); });
  volEl.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); setVol(g.vol + (e.key === 'ArrowRight' ? 10 : -10)); } });
  // Drop a link on the player or the field: it lands in the field (Play / Enter / ENTER plays it); the page never navigates away.
  const linkOf = dt => (dt.getData('text/uri-list') || dt.getData('text/plain') || '').split(/\r?\n/).map(x => x.trim()).find(x => x && !x.startsWith('#')) || '';
  const hasLink = dt => [...(dt?.types || [])].some(t => t === 'text/uri-list' || t === 'text/plain');
  const noNav = e => { if (hasLink(e.dataTransfer) || e.dataTransfer?.types?.includes('Files')) e.preventDefault(); };
  addEventListener('dragover', noNav); addEventListener('drop', noNav);
  panel.addEventListener('dragover', e => { if (!hasLink(e.dataTransfer)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; panel.classList.add('dropok'); });
  panel.addEventListener('dragleave', e => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('dropok'); });
  panel.addEventListener('drop', e => { panel.classList.remove('dropok'); const u = linkOf(e.dataTransfer); if (!u) return; e.preventDefault(); e.stopPropagation();
    input.value = u.slice(0, 2048); input.focus(); toast('Link ready · press Play or Enter'); });
  function loadInput() { const v = input.value.trim(); if (v) { loadUrl(v); input.value = ''; } }
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); loadInput(); } });

  // ---------- OmaRaptor bridge ----------
  async function rp(cmd, extra) { if (!raptor) return; try { await bridge.call(raptor, '/v1/cmd', { cmd, ...extra }); poll(); } catch (e) { toast('OmaRaptor: ' + e.message); } }
  async function poll() {
    clearTimeout(rpTimer);
    if (!useBridge || !raptor) return;
    try {
      const s = await bridge.call(raptor, '/v1/status');
      if (s.player && s.idle) { title.textContent = 'OmaRaptor is idle'; sub.textContent = 'Paste a link to play it on the desktop'; playing = false; dur = NaN; pos = 0; levels = null; }
      else if (!s.player) { title.textContent = 'OmaRaptor is not running'; sub.textContent = 'Start it, or paste a link to open one'; playing = false; dur = NaN; levels = null; }
      else {
        title.textContent = (s.title || 'OmaRaptor').slice(0, 140); sub.textContent = 'OmaRaptor · ' + (s.host || 'desktop') + (s.muted ? ' · muted' : '');
        playing = !s.paused; dur = s.duration; pos = s.position || 0; levels = s.levels || null;
        if (isFinite(s.volume)) { g.vol = clamp(Math.round(s.volume), 0, 100); paintVol(); }
        bPlay.firstChild.className = 'ic ' + (playing ? 'pause' : 'play');
      }
      label(); buildRuler(); paintTime();
    } catch { setChip(st, 'error', 'Bridge unreachable'); }
    rpTimer = setTimeout(poll, document.hidden ? 5000 : 700);
  }
  function setBridge(on) {
    useBridge = on && !!raptor;
    if (useBridge) { stopAudio(); if (yt) { try { yt.pauseVideo(); } catch {} } setMode('raptor'); poll(); }
    else { clearTimeout(rpTimer); setMode('idle'); title.textContent = 'Nothing playing'; sub.textContent = 'YouTube · audio URL'; dur = NaN; levels = null; buildRuler(); }
  }
  bridge.detect(cfg).then(b => { raptor = b; bus.emit('src', { k: 'bridge', s: b ? 'live' : 'off' }); if (b) { mRP.hidden = false; setBridge(true); } });

  // ---------- TIME ruler ----------
  let builtFor = null;
  function buildRuler() {
    const live = !isFinite(dur) || dur <= 0 || dur > MAX_DUR;
    const key = live ? 'live' : Math.round(dur);
    if (key === builtFor) return; builtFor = key;
    ruler.setAttribute('aria-valuemax', live ? '0' : String(Math.round(dur)));
    er.textContent = live ? (mode === 'idle' ? 'END --:--' : 'LIVE') : 'END ' + fmt(dur);
    if (live) { ticks.replaceChildren(); rl.replaceChildren(); return; }
    const { major, med, minor } = rulerSteps(dur);
    const L = [], labs = [];
    for (let s = 0, n = 0; s <= dur + 1e-6 && n < 400; s += minor, n++) {
      const sr = Math.round(s * 1000) / 1000;
      const cls = sr % major === 0 ? 'mj' : sr % med === 0 ? 'md' : 'sm';
      const x = (sr / dur * 1000).toFixed(1);
      L.push(h('svg:line', { class: cls, 'data-s': sr, x1: x, x2: x, y1: 0, y2: cls === 'mj' ? 22 : cls === 'md' ? 15 : 9 }));
      if (cls === 'mj' && sr > 0 && dur - sr > major * 0.35) { const sp = h('span', null, fmt(sr)); sp.style.left = (sr / dur * 100) + '%'; labs.push(sp); }
    }
    L.push(h('svg:line', { class: 'mj', x1: 1000, x2: 1000, y1: 0, y2: 22 }));
    const endl = h('span', { class: 'endl' }, 'END ' + fmt(dur)); endl.style.left = '100%'; labs.push(endl);
    ticks.replaceChildren(...L); rl.replaceChildren(...labs);
  }
  let litTo = -1, rw = 0, unitPx = 0;
  const rro = new ResizeObserver(() => { rw = ruler.clientWidth; unitPx = 0; paintTime(); }); rro.observe(ruler);
  function paintTime() {
    const live = !isFinite(dur) || dur <= 0 || dur > MAX_DUR;
    el.textContent = fmt(pos);
    const f = live ? 0 : clamp(pos / dur, 0, 1);
    if (!unitPx) unitPx = .42 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    prog.style.width = (rw ? Math.floor(f * rw / unitPx) * unitPx : 0) + 'px'; head.style.left = f * 100 + '%';   // 0.4.0: progress in whole square segments
    ruler.setAttribute('aria-valuenow', String(Math.round(pos)));
    const lt = Math.floor(pos);
    if (lt !== litTo) { litTo = lt; for (const l of ticks.children) l.classList.toggle('lit', +l.dataset.s <= pos); }
  }
  ruler.addEventListener('click', e => { const b = ruler.getBoundingClientRect(); seek((e.clientX - b.left) / b.width * dur); });
  ruler.addEventListener('keydown', e => {
    const k = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 }[e.key];
    if (k) { e.preventDefault(); e.stopPropagation(); seek(pos + k); } else if (e.key === 'Home') seek(0); else if (e.key === 'End') seek(dur - 1);
  });

  // ---------- spectrum (canvas; draws only while playing and visible) ----------
  const COLS = 44, ROWS = 12; const lv = new Float32Array(COLS), pk = new Float32Array(COLS), pkt = new Float32Array(COLS);
  const fft = new Uint8Array(128), wave = new Uint8Array(256);
  let raf = 0, lastFrame = 0, seed = 1;
  let painted = false;   // 0.5.5: LED graphic held while paused
  function target(now) {
    const out = new Float32Array(COLS);
    if (analyser) {
      analyser.getByteFrequencyData(fft);
      for (let c = 0; c < COLS; c++) { const a = Math.floor(2 ** (c / COLS * 6.3)) , b = Math.max(a + 1, Math.floor(2 ** ((c + 1) / COLS * 6.3))); let m = 0; for (let i = a; i < b && i < 128; i++) m = Math.max(m, fft[i]); out[c] = m / 255; }
    } else if (mode === 'raptor' && levels) {
      const db = v => clamp((v + 45) / 45, 0, 1);
      const L = db(levels.l), R = db(levels.r), M = db(levels.rms ?? Math.max(levels.l, levels.r));
      for (let c = 0; c < COLS; c++) { const t = c / COLS; out[c] = clamp((t < 0.5 ? L : R) * (1 - t * 0.55) * (0.75 + 0.25 * Math.sin(now / 170 + c * 1.7)) + M * 0.15, 0, 1); }
    } else if (playing) {
      for (let c = 0; c < COLS; c++) { const t = c / COLS; seed = (seed * 16807) % 2147483647; out[c] = clamp((0.85 * Math.exp(-t / 0.55) + 0.1) * (0.55 + 0.35 * Math.sin(now / 210 + c * 0.9) * Math.sin(now / 530 + c * 0.37) + 0.2 * seed / 2147483647), 0.04, 1); }
    }
    return out;
  }
  function draw(force) {
    const now = performance.now();
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    const dpr = devicePixelRatio || 1;
    // 0.5.5 (Nik): while playback is paused the LED graphic holds its last frame (no decay, no simulated movement); a style change or resize repaints it frozen.
    const held = !playing && mode !== 'idle';
    if (held && painted && !force && canvas.width === Math.round(W * dpr) && canvas.height === Math.round(H * dpr)) return;
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const tg = held && painted ? null : target(now); const dt = Math.min(0.1, (now - lastFrame) / 1000 || 0.016); lastFrame = now;
    for (let i = 0; tg && i < COLS; i++) {
      lv[i] = tg[i] > lv[i] ? tg[i] : Math.max(tg[i], lv[i] - dt * 1.4);
      if (lv[i] >= pk[i]) { pk[i] = lv[i]; pkt[i] = now; } else if (now - pkt[i] > 600) pk[i] = Math.max(lv[i], pk[i] - dt * 0.9);
    }
    const cw = W / COLS, ch = H / ROWS, gap = Math.max(1.5, cw * 0.22);
    const ACC = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#3fd8a4';
    const col = r => r < 7 ? ACC : r < 10 ? '#f5b544' : '#e07a62';
    if (g.viz === 'scope') {
      c.strokeStyle = '#10201a'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
      c.strokeStyle = ACC; c.lineWidth = 1.5; c.shadowColor = ACC; c.shadowBlur = 4; c.beginPath();
      if (analyser) { analyser.getByteTimeDomainData(wave); for (let i = 0; i < wave.length; i++) { const x = i / (wave.length - 1) * W, y = H / 2 + (wave[i] - 128) / 128 * H * 0.45; i ? c.lineTo(x, y) : c.moveTo(x, y); } }
      else for (let i = 0; i <= 160; i++) { const x = i / 160 * W, a = lv[Math.floor(i / 160 * (COLS - 1))]; const y = H / 2 + Math.sin(i * 0.55 + now / 90) * Math.sin(i * 0.13 + now / 400) * a * H * 0.45; i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke(); c.shadowBlur = 0;
    } else {
      for (let i = 0; i < COLS; i++) {
        const n = Math.round(lv[i] * ROWS), p = Math.min(ROWS - 1, Math.round(pk[i] * ROWS));
        for (let r = 0; r < ROWS; r++) {
          const on = r < n || (r === p && p > 0 && g.viz === 'bars');
          c.fillStyle = on ? col(r) : '#0c1713';
          if (g.viz === 'bars') c.fillRect(i * cw, H - (r + 1) * ch + gap / 2, cw - gap, ch - gap);
          else if (r < ROWS / 2) { const half = H / ROWS, mid = H / 2, on2 = r < Math.round(lv[i] * ROWS / 2); c.fillStyle = on2 ? col(r * 2) : '#0c1713'; c.fillRect(i * cw, mid - (r + 1) * half + gap / 4, cw - gap, half - gap / 2); c.fillRect(i * cw, mid + r * half + gap / 4, cw - gap, half - gap / 2); }
        }
      }
    }
    wavefx.draw(now, lv, playing || lv.some(v => v > 0.01), mode !== 'yt');   // 0.4.0 phase-harmonics waveform in the video well (same levels)
    painted = true;
    void force;
  }
  function frame() {
    raf = 0;
    if (mode === 'yt' && ytReady && yt.getCurrentTime) { pos = yt.getCurrentTime() || 0; const d = yt.getDuration?.(); if (d && d !== dur) { dur = d; buildRuler(); } }
    else if (mode === 'audio' && audio) pos = audio.currentTime;
    paintTime();
    const active = playing || lv.some(v => v > 0.01);
    if (now() - lastPaint > 1000 / 30) { lastPaint = now(); draw(); }
    if (!document.hidden && active) raf = requestAnimationFrame(frame);
  }
  let lastPaint = 0; const now = () => performance.now();
  const kickIv = setInterval(() => { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }, 500);
  label(); paintVol(); buildRuler(); requestAnimationFrame(() => draw(true));
  // 0.5.6 (Nik): PRO board shows the visualizer label as a tag on the source line; elsewhere it stays on the visualizer. Same element, moved, never copied.
  const rootEl = document.documentElement, placeVt = () => { const to = rootEl.dataset.pro === '1' ? sub : spec; if (vt.parentElement !== to) to.append(vt); };
  const proMo = new MutationObserver(placeVt); proMo.observe(rootEl, { attributes: true, attributeFilter: ['data-pro'] }); proMo.observe(sub, { childList: true }); placeVt();   // sub.textContent updates drop the tag; re-place it

  const offs = [bus.on('key:play', toggle), bus.on('layout', place)];
  // demo hook: ?cue=<https link> loads a link paused (never autoplays), ?float pops the video out
  const qs = new URLSearchParams(location.search), q = qs.get('cue');
  if (q && /^https:\/\//.test(q)) setTimeout(() => !useBridge && loadUrl(q, false), 50);
  if (qs.has('float')) setTimeout(() => setFloat(true), 1500);

  // ---------- Document Picture-in-Picture (experimental, Chromium / Firefox 151+) ----------
  async function docPip() {
    if (!('documentPictureInPicture' in window) || mode !== 'yt' || !yt) return;
    const t = pos, was = playing, id = yt.getVideoData?.().video_id;
    try {
      const w = await documentPictureInPicture.requestWindow({ width: vwin.offsetWidth, height: Math.round(vwin.offsetWidth * 9 / 16) });
      w.document.head.append(h('link', { rel: 'stylesheet', href: document.querySelector('link[rel=stylesheet]').href }));
      w.document.body.style.margin = '0'; w.document.body.style.background = '#000';
      const host = w.document.createElement('div'); w.document.body.append(host);
      yt.destroy(); ytReady = false; vwin.classList.remove('show');
      const YT = await ytApi();
      const mk = (elx, start) => new YT.Player(elx, { host: 'https://www.youtube-nocookie.com', videoId: id, width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, start: Math.floor(start), autoplay: was ? 1 : 0, origin: location.origin }, events: { onReady: () => { ytReady = true; yt.setVolume(vol()); }, onStateChange: e => { playing = e.data === 1; label(); } } });
      yt = mk(host, t);
      w.addEventListener('pagehide', () => { const t2 = ytReady ? yt.getCurrentTime() : t; try { yt.destroy(); } catch {} ytReady = false; scr.replaceChildren(h('div')); yt = mk(scr.firstChild, t2); vwin.classList.add('show'); place(); }, { once: true });
    } catch { toast('Picture-in-Picture is not available here · using the in-page window'); setFloat(true); }
  }

  return {
    unmount() {
      offs.forEach(f => f()); wavefx.destroy(); rro.disconnect(); proMo.disconnect(); removeEventListener('dragover', noNav); removeEventListener('drop', noNav); clearInterval(kickIv); clearTimeout(rpTimer); cancelAnimationFrame(raf);
      ro.disconnect(); removeEventListener('resize', place); stopAudio(); try { yt?.destroy(); } catch {} vwin.remove();
    },
  };
}

function drag(handle, onMove, start, end) {
  handle.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    e.preventDefault(); handle.setPointerCapture(e.pointerId);
    const s = start(), x0 = e.clientX, y0 = e.clientY;
    const mv = ev => onMove(ev.clientX - x0, ev.clientY - y0, s);
    const up = () => { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); end(); };
    handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up);
  });
}

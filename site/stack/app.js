import { VHF, UHF, INDIA_TV, INDIA_MUSIC, SPORTS_RACING, SPORTS_LIVE, MUSIC_VIDEOS, MUSIC_MIXES, AMBIENT_SPA, AMBIENT_SCENES, FASHION_TV, FASHION_RUNWAY, USA_WEST, USA_EAST, CAMS_CITIES, CAMS_VIEWS } from './channels.js';
import { mech } from './sound.js';
import { setPlugged } from './cables.js';
import { drawGraticule, drawTrace, fill, setPatch } from './scope.js';
import { clickEngage } from './click-engage.js';
import { armLight, setPlate } from './plates.js';

const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mod = (a, n) => ((a % n) + n) % n;
const pad = n => String(n).padStart(2, '0');
const root = document.documentElement, face = $('#face'), tube = $('#tube'), panel = $('#controls');
/* ---------- STREAMS bank: dynamic Live Now lists (Twitch), filled from /api/stack/live-streams ---------- */
// Each row keeps 12 slots so every bank shares the same 12-key indexing; slots 7-12 stay empty and hidden.
const streamSlot = (n, tag) => [n, 'twitch:', tag === 'CODE' ? 'SCANNING LIVE CODING…' : 'SCANNING LIVE GAMING…', '', 0, tag, false];
const STREAM_CODE = Array.from({ length: 12 }, (_, i) => streamSlot(i + 1, 'CODE'));
const STREAM_GAME = Array.from({ length: 12 }, (_, i) => streamSlot(i + 7, 'GAME'));
const BANKS = { vhf: VHF, uhf: UHF, in1: INDIA_TV, in2: INDIA_MUSIC, sp1: SPORTS_RACING, sp2: SPORTS_LIVE, mu1: MUSIC_VIDEOS, mu2: MUSIC_MIXES, am1: AMBIENT_SPA, am2: AMBIENT_SCENES, fa1: FASHION_TV, fa2: FASHION_RUNWAY, us1: USA_WEST, us2: USA_EAST, ca1: CAMS_CITIES, ca2: CAMS_VIEWS, st1: STREAM_CODE, st2: STREAM_GAME };
const INDIA = { in1: true, in2: true };
const SPORTS = { sp1: true, sp2: true };
const MUSIC = { mu1: true, mu2: true };
const AMBIENT = { am1: true, am2: true };
const FASHION = { fa1: true, fa2: true };
const USA = { us1: true, us2: true };
const CAMS = { ca1: true, ca2: true };
const STREAMS = { st1: true, st2: true };
const REGIONS = ['usa', 'world', 'sports', 'fashion', 'ambient', 'music', 'cams', 'india', 'streams'];
const regionOfBank = bank => STREAMS[bank] ? 'streams' : USA[bank] ? 'usa' : CAMS[bank] ? 'cams' : SPORTS[bank] ? 'sports' : INDIA[bank] ? 'india' : MUSIC[bank] ? 'music' : AMBIENT[bank] ? 'ambient' : FASHION[bank] ? 'fashion' : 'world';
const BANK_LABEL = { vhf: 'VHF', uhf: 'UHF', in1: 'INDIA', in2: 'INDIA', sp1: 'SPORTS', sp2: 'SPORTS', mu1: 'MUSIC', mu2: 'MUSIC', am1: 'AMBIENT', am2: 'AMBIENT', fa1: 'FASHION', fa2: 'FASHION', us1: 'USA', us2: 'USA', ca1: 'CAMS', ca2: 'CAMS', st1: 'STREAMS', st2: 'STREAMS' };
const bandOf = bank => BANK_LABEL[bank] || String(bank).toUpperCase();
const YT = 'https://www.youtube-nocookie.com';

/* ---------- state ---------- */
const S = { power: false, display: 'tv', color: true, wide: false, muted: true, bank: 'vhf', vhf: 0, uhf: 0, in1: 0, in2: 0, sp1: 0, sp2: 0, mu1: 0, mu2: 0, am1: 0, am2: 0, fa1: 0, fa2: 0, us1: 0, us2: 0, ca1: 0, ca2: 0, st1: 0, st2: 0, st1ch: '', st2ch: '', region: 'world', user: '',
  contrast: .5, bright: .5, vhold: .5, level: .6, gain: .5, left: .5, right: .5 };
try { const old = JSON.parse(localStorage.worldtv || '{}'); for (const k in S) if (typeof old[k] === typeof S[k]) S[k] = old[k]; } catch { /* first run */ }
if (!BANKS[S.bank]) S.bank = 'vhf';
for (const b in BANKS) if (!Number.isInteger(S[b]) || S[b] < 0 || S[b] >= BANKS[b].length) S[b] = 0;
if (!REGIONS.includes(S.region)) S.region = 'world';
const channel = () => { const [n, id, name] = BANKS[S.bank][S[S.bank]]; return { n, id: id || S.user, name, own: !id }; };
let light = sessionStorage.worldtvLight === 'library' ? 'library' : 'daylight'; // a fresh start is always daylight; a reload keeps the room
const save = () => {
  localStorage.worldtv = JSON.stringify(S);
  root.dataset.view = [S.power ? 'ON' : 'OFF', S.display.toUpperCase(), 'CH ' + pad(channel().n) + ' ' + bandOf(S.bank), light].join(' · ');
};

/* ---------- sheet scale ---------- */
let scale = 1;
const open = { bay: false, drawer: false };
const fit = () => { // the photograph is 1920 wide; opening a part re-frames it, the way a camera would
  if (root.dataset.layout === 'mobile') return; // phone framing lives in mobile.js
  const top = open.bay ? 34 : 128, h = 1024 + (open.drawer ? 232 : 0) - top;
  scale = Math.min(innerWidth / 1920, innerHeight / h);
  $('#stage').style.transform = 'translate(' + (innerWidth - 1920 * scale) / 2 + 'px,' + ((innerHeight - h * scale) / 2 - top * scale) + 'px) scale(' + scale + ')';
};
const settle = () => { fit(); setTimeout(() => dispatchEvent(new Event('resize')), 340); }; // pins re-seat once the move ends
addEventListener('resize', fit); fit();

/* ---------- silkscreen: ink on the photographed metal. Units are photo px / 2 ---------- */
const NS = 'http://www.w3.org/2000/svg';
const print = (x, y, text, cls = '') => { const t = el('div', 't ' + cls, text); t.style.cssText = 'left:' + x + 'px;top:' + y + 'px'; panel.append(t); return t; };
const inked = document.createElementNS(NS, 'path'); let ink = '';
{ const s = document.createElementNS(NS, 'svg'); s.id = 'lines'; s.setAttribute('viewBox', '0 0 1920 1080'); s.append(inked); panel.append(s); }
const line = (x1, y1, x2, y2) => { ink += 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'L' + x2.toFixed(1) + ' ' + y2.toFixed(1); inked.setAttribute('d', ink); };
const ray = (x, y, a, r1, r2) => line(x + Math.sin(a) * r1, y - Math.cos(a) * r1, x + Math.sin(a) * r2, y - Math.cos(a) * r2);
{
  const g = $('#scale');
  const add = (tag, a, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text) e.textContent = text; g.append(e); };
  const X = 131, Y = 206; // the needle pivots below the glass
  for (let i = -20; i <= 20; i++) {
    const r = i * 2 * Math.PI / 180, s = Math.sin(r), c = Math.cos(r), big = i % 5 === 0, o = big ? 164 : 157;
    add('line', { x1: X + s * 150, y1: Y - c * 150, x2: X + s * o, y2: Y - c * o, stroke: 'currentColor', 'stroke-width': big ? 1.5 : .8 });
    if (i % 10 === 0) add('text', { x: X + s * 173, y: Y - c * 173 + 3, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 600, fill: 'currentColor' }, i ? String(Math.abs(i) / 2) : '0');
  }
  add('path', { d: 'M34.6 91.1A150 150 0 0 1 227.4 91.1', fill: 'none', stroke: 'currentColor', 'stroke-width': 1 });
  add('text', { x: X, y: 82, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, 'letter-spacing': 1.6, fill: 'currentColor' }, 'TUNING');
  add('path', { d: 'M108 97l13-5v10zM154 97l-13-5v10z', fill: 'currentColor' });
  add('text', { x: X, y: 118, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': 600, 'letter-spacing': 1.2, fill: 'currentColor' });
  for (const [w, s, t] of [[800, 8, 'KARPAGE '], [400, 6.6, 'LABS']]) { const n = document.createElementNS(NS, 'tspan'); n.setAttribute('font-weight', w); n.setAttribute('font-size', s); n.textContent = t; g.lastChild.append(n); }
}

/* ---------- mechanical sound ---------- */
let ac, noise, hissGain, hissDry;
const wake = () => {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  ac = window.KPStack?.context ?? new AudioContext();
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
  hissGain = ac.createGain(); hissGain.gain.value = 0;
  src.connect(hissGain); hissDry = ac.createGain(); hissDry.gain.value = 1; hissGain.connect(hissDry).connect(ac.destination); src.start();
};
const click = kind => { if (navigator.userActivation.hasBeenActive) { wake(); mech(ac, kind); } }; // hardware clicks even with the TV muted
const hissSound = () => { if (!ac) return; const on = hissing && S.power && !S.muted; hissGain.gain.setTargetAtTime(on ? (phonesIn ? .055 : .022 * S.level) : 0, ac.currentTime, .02); if (hissDry) hissDry.gain.setTargetAtTime(phonesIn ? 0 : 1, ac.currentTime, .03); if (phonesIn) phonesFilter(); else if (phoneBus) phoneBus.out.gain.setTargetAtTime(0, ac.currentTime, .03); };

/* ---------- on-screen display ---------- */
let osdTimer;
let held = false; // RUN / HOLD is on HOLD: the green HOLD sign stays on the CRT until playback runs again or the set goes off
const holdShown = () => held && S.power && !playing;
const muteShown = () => S.muted && S.power; // MUTING on MUTE: the MUTE sign stays on the CRT too
const badgeText = () => holdShown() && muteShown() ? 'HOLD \u00b7 MUTE' : holdShown() ? 'HOLD' : muteShown() ? 'MUTE' : '';
const isBadge = t => t === 'HOLD' || t === 'MUTE' || t === 'HOLD \u00b7 MUTE';
const showHold = () => { const t = badgeText(), o = $('#osd'); if (!t) { o.classList.remove('show'); return; } o.textContent = t; o.classList.remove('warn'); o.classList.add('show'); };
const osd = (big, small, { warn = false, hold = 2600 } = {}) => {
  if (!S.power) return;
  const o = $('#osd');
  o.textContent = big;
  if (small) o.append(el('small', '', small));
  o.classList.toggle('warn', warn);
  o.classList.add('show');
  clearTimeout(osdTimer);
  if (hold) osdTimer = setTimeout(() => { if (badgeText()) showHold(); else o.classList.remove('show'); }, hold);
  else if (badgeText() && !isBadge(big) && !warn) osdTimer = setTimeout(() => { if (badgeText()) showHold(); }, 2600); // a sticky readout while held or muted gives way to the badge again
};
const bar = v => '▮'.repeat(Math.round(v * 12)) + '▯'.repeat(12 - Math.round(v * 12));

/* ---------- the station: one YouTube frame, driven by its postMessage API (no outside script) ---------- */
let frame = null, playing = false, hissing = false, heard = false, tuneTimer, giveUp, hello;
let media = null, hls = null, mediaScope = null, loadSeq = 0, hlsLib = null;
const loadHls = () => hlsLib ||= new Promise((ok, no) => { if (window.Hls) return ok(window.Hls); const s = el('script'); s.src = '/stack/hls.min.js'; s.onload = () => ok(window.Hls); s.onerror = no; document.head.append(s); });
const cmd = (func, ...args) => { if (heard) frame?.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), YT); };
const setHiss = on => { hissing = on; tube.classList.toggle('hiss', on); hissSound(); };
const setPlaying = on => {
  playing = on; drawRun();
  if (on && held) { // running again (RUN / HOLD, the player, or a new picture)
    held = false;
    const o = $('#osd');
    if (isBadge(o.textContent)) { clearTimeout(osdTimer); if (badgeText()) showHold(); else o.classList.remove('show'); } // MUTE stays if still muted
  } else if (!on && badgeText()) { // paused while held or muted: bring the badge back once any temporary readout has gone
    const o = $('#osd');
    if (!o.classList.contains('show') || isBadge(o.textContent)) showHold(); // also upgrades MUTE to HOLD · MUTE once the pause lands
  }
};
// Twitch's own player protocol (what its embed script sends): only a Twitch frame hears it.
const TWITCH = 'https://player.twitch.tv', TWITCH_NS = 'twitch-embed-player-proxy', TW = { pause: 2, play: 3, muted: 10, volume: 11 };
let twitch = null;
const twitchCmd = (eventName, params) => { if (twitch && twitch === frame) twitch.contentWindow?.postMessage({ eventName, params, namespace: TWITCH_NS }, TWITCH); };
function sound() {
  twitchCmd(TW.volume, Math.min(1, S.level * (window.KPStack?.tvGain ?? 1)));
  twitchCmd(TW.muted, S.muted || !navigator.userActivation.hasBeenActive);
  cmd('setVolume', Math.min(100, Math.round(S.level * 100 * (window.KPStack?.tvGain ?? 1))));
  cmd(S.muted || !navigator.userActivation.hasBeenActive ? 'mute' : 'unMute');
  if (media) { media.volume = S.level; media.muted = S.muted || !navigator.userActivation.hasBeenActive; }
  hissSound();
}
function unload() {
  clearTimeout(tuneTimer); clearTimeout(giveUp); clearInterval(hello);
  if (twitch) { uncovered.disconnect(); delete root.dataset.twitch; }
  frame?.remove(); frame = twitch = null; heard = false; lift.hidden = true;
  loadSeq++;
  if (hls) { try { hls.destroy(); } catch { /* already gone */ } hls = null; }
  if (media) { media.pause(); media.removeAttribute('src'); media.load(); media = null; }
  if (mediaScope) { mediaScope = null; if (!patched) setPatch(null); }
  tube.classList.remove('pic');
  setPlaying(false);
}
const YT_HOSTS = ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com'];
const isId = v => /^[\w-]{11}$/.test(v || '');
function parseLink(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (isId(s) && !s.includes('.')) return { href: s, yt: { id: s } };
  if (!/^https?:\/\//i.test(s)) {
    if (/^[a-z][a-z\d+.-]*:/i.test(s) && !/^[\w.-]+\.\w+:\d+/.test(s)) return null; // javascript:, file:, data: ...
    s = 'https://' + s;
  }
  let u; try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
  return { href: u.href, u, yt: youtubeOf(u) };
}
function youtubeOf(u) {
  const h = u.hostname.toLowerCase(), parts = u.pathname.split('/').filter(Boolean);
  if (h === 'youtu.be') return isId(parts[0]) ? { id: parts[0], list: u.searchParams.get('list') } : null;
  if (!YT_HOSTS.includes(h)) return null;
  const list = u.searchParams.get('list');
  let id = ['live', 'embed', 'shorts', 'v'].includes(parts[0]) ? parts[1] : u.searchParams.get('v');
  if (parts[0] === 'embed' && parts[1] === 'videoseries') id = '';
  if (isId(id)) return { id, list };
  if (list && /^[\w-]{10,64}$/.test(list)) return { list };
  return { live: true }; // channel live pages have no video id; CH 80 accepts a video, playlist, or live id only
}
const directKind = u => /\.m3u8$/i.test(u.pathname) ? 'hls' : /\.(mp4|webm|ogg|ogv|mov|m4v)$/i.test(u.pathname) ? 'video' : '';

function showPicture(seq, title) {
  if (seq !== loadSeq || !S.power) return;
  clearTimeout(giveUp); setPlaying(true);
  setTimeout(() => {
    if (seq !== loadSeq || !S.power) return;
    tube.classList.add('pic'); setHiss(false);
    const c = channel();
    if (title && c.own) $('#now').textContent = 'CH 80 · ' + title.slice(0, 60);
    osd(STREAMS[S.bank] ? streamHead() : 'CH ' + pad(c.n) + ' · ' + bandOf(S.bank), (STREAMS[S.bank] ? c.name : (title || c.name)) + (!S.muted && !navigator.userActivation.hasBeenActive ? '\nCLICK ANYWHERE FOR SOUND' : ''));
  }, 450);
}
function failPicture(seq, big, small) {
  if (seq !== loadSeq || !S.power) return;
  clearTimeout(giveUp); setPlaying(false); setHiss(true); tube.classList.remove('pic');
  osd(big, small, { warn: true, hold: 0 });
}
function loadYouTube(seq, spec) {
  const ch = channel();
  const quiet = S.muted || !navigator.userActivation.hasBeenActive;
  const f = frame = el('iframe');
  f.title = ch.name; f.allow = 'autoplay; encrypted-media'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.tabIndex = -1;
  const q = { autoplay: 1, mute: quiet ? 1 : 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, playsinline: 1, rel: 0, enablejsapi: 1, origin: location.origin };
  if (spec.list) q.list = spec.list;
  f.src = YT + '/embed/' + (spec.id || 'videoseries') + '?' + new URLSearchParams(q);
  f.onload = () => {
    let tries = 0;
    clearInterval(hello);
    hello = setInterval(() => { if (heard || frame !== f || ++tries > 40) return clearInterval(hello); f.contentWindow.postMessage('{"event":"listening","id":"tube","channel":"widget"}', YT); }, 200);
  };
  $('#video').replaceChildren(f);
  // If it never starts, show whatever YouTube is saying instead of endless snow.
  giveUp = setTimeout(() => { if (!playing) { if (heard) tube.classList.add('pic'), setHiss(false); osd('NO PICTURE', heard ? 'WAITING FOR YOUTUBE' : 'CHECK THE CONNECTION', { warn: true, hold: 0 }); } }, 12000);
}
function hookScope(v) { // HLS media can feed the Audioscope and the SOUND TUNING meter when the host allows the samples
  try {
    wake();
    if (!ac) return;
    const src = ac.createMediaElementSource(v), sp = ac.createChannelSplitter(2);
    src.connect(sp); src.connect(window.KPStack?.tv(ac) ?? ac.destination);
    const an = [0, 1].map(c => { const a = ac.createAnalyser(); a.fftSize = 2048; sp.connect(a, c); return a; });
    mediaScope = { an, data: [new Float32Array(2048), new Float32Array(2048)] };
    if (!patched) setPatch(mediaScope);
  } catch { /* no WebAudio route: the scope keeps its synthesised programme */ }
}
async function loadMedia(seq, kind, src, title) {
  const v = media = el('video');
  v.autoplay = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  if (kind === 'hls') v.crossOrigin = 'anonymous';
  v.volume = S.level; v.muted = S.muted || !navigator.userActivation.hasBeenActive;
  $('#video').replaceChildren(v);
  v.addEventListener('playing', () => { if (media === v) showPicture(seq, title); });
  v.addEventListener('pause', () => { if (media === v) setPlaying(false); });
  v.addEventListener('ended', () => { if (media === v) setPlaying(false); });
  v.addEventListener('error', () => { if (media === v) failPicture(seq, 'STREAM OFFLINE OR UNSUPPORTED', 'THE VIDEO COULD NOT BE PLAYED'); });
  giveUp = setTimeout(() => { if (!playing && media === v) osd('NO PICTURE', 'WAITING FOR THE STREAM', { warn: true, hold: 0 }); }, 15000);
  if (kind === 'hls') {
    let Hls = null; try { Hls = await loadHls(); } catch { /* fall back to native HLS */ }
    if (seq !== loadSeq || media !== v) return;
    if (Hls?.isSupported()) {
      const h = hls = new Hls({ enableWorker: true, lowLatencyMode: true });
      h.on(Hls.Events.ERROR, (_, d) => { if (d.fatal && hls === h) failPicture(seq, 'STREAM OFFLINE OR UNSUPPORTED', String(d.details || '').replace(/([A-Z])/g, ' $1').toUpperCase().trim()); });
      h.loadSource(src); h.attachMedia(v);
    } else if (v.canPlayType('application/vnd.apple.mpegurl')) v.src = src;
    else return failPicture(seq, 'STREAM OFFLINE OR UNSUPPORTED', 'HLS IS NOT SUPPORTED IN THIS BROWSER');
  } else v.src = src;
  hookScope(v);
  v.play().catch(() => { if (media === v && !v.muted) { v.muted = true; v.play().catch(() => {}); } });
}
/* ---------- STREAMS bank playback ---------- */
const twitchLogin = id => { const m = /^twitch:([a-z0-9_]{3,30})$/i.exec(id || ''); return m ? m[1].toLowerCase() : ''; };
/* Twitch plays only while its frame is fully visible: not scaled, filtered, faded, or under anything. Inside the CRT it is all
   of those, so the frame sits on #twlift, an untouched layer laid exactly over the tube. Covered or scrolled away it pauses
   itself; `running` remembers that nobody pressed HOLD, so it starts again once it is back in full view. */
let running = false;
const uncovered = new IntersectionObserver(es => { const e = es.at(-1); if (running && !playing && (e.isVisible ?? e.isIntersecting)) twitchCmd(TW.play); }, { threshold: [0, .5, 1], trackVisibility: true, delay: 300 });
const lift = el('div'); lift.id = 'twlift'; lift.hidden = true; document.body.append(lift);
function seatLift() {
  if (lift.hidden) return;
  const q = $('#raster').getBoundingClientRect();
  lift.style.left = q.left + scrollX + 'px'; lift.style.top = q.top + scrollY + 'px';
  lift.style.width = q.width + 'px'; lift.style.height = q.height + 'px';
  lift.style.visibility = tube.classList.contains('scope') ? 'hidden' : '';
  requestAnimationFrame(seatLift);
}
addEventListener('stack:closeup', () => setTimeout(() => { if (twitch && running && !playing) load(); }, 1200)); // phones: back in view at a size it accepts
function loadTwitch(seq, login) { // Official Twitch embed. Parent must match this host.
  const quiet = S.muted || !navigator.userActivation.hasBeenActive;
  const f = frame = twitch = el('iframe');
  f.title = login; f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.tabIndex = -1;
  f.src = TWITCH + '/?' + new URLSearchParams({ channel: login, parent: location.hostname, autoplay: 'true', muted: quiet ? 'true' : 'false' });
  $('#video').replaceChildren(); lift.replaceChildren(f); lift.hidden = false; seatLift();
  root.dataset.twitch = '1'; running = true; uncovered.observe(f);
  giveUp = setTimeout(() => { if (frame === f && !heard) { unload(); failPicture(loadSeq, 'NO PICTURE', 'THE STREAM PAGE DID NOT START'); } }, 14000);
}
const streamRow = () => BANKS[S.bank][S[S.bank]];
const streamTag = () => STREAMS[S.bank] ? (streamRow()[5] || (S.bank === 'st1' ? 'CODE' : 'GAME')) : '';
const streamIsLive = () => STREAMS[S.bank] && !!twitchLogin(streamRow()[1]) && streamRow()[6] !== false;
const streamHead = () => 'CH ' + pad(channel().n) + ' · STREAMS · ' + streamTag() + ' · ' + (streamIsLive() ? 'LIVE' : 'OFFLINE');
const streamLine = () => channel().name;
const streamStat = el('div'); streamStat.id = 'streamstat'; $('#osd').after(streamStat);
function drawStreamStat() { // persistent CRT tag while a STREAMS channel is tuned: CODE/GAME + LIVE/OFFLINE (HOLD / MUTE keep their own badge)
  const on = !!STREAMS[S.bank] && S.power && streamsLoaded;
  streamStat.classList.toggle('show', on);
  if (!on) return;
  const live = streamIsLive();
  streamStat.classList.toggle('offline', !live);
  streamStat.replaceChildren(el('b', '', streamTag()), el('i'), el('span', '', live ? 'LIVE' : 'OFFLINE'));
}
function setStreamLive(login, live) {
  for (const bank of ['st1', 'st2']) for (const row of BANKS[bank]) if (twitchLogin(row[1]) === login) row[6] = live;
  if (typeof paintStreams === 'function') paintStreams();
  drawStreamStat();
}
function load() {
  unload();
  const seq = loadSeq;
  const ch = channel();
  if (STREAMS[S.bank]) { // dynamic Live Now keys carry twitch:<login>
    const login = twitchLogin(ch.id);
    if (login) return loadTwitch(seq, login);
    if (!streamsLoaded) { osd('STREAMS · LIVE NOW', 'SCANNING LIVE CODING & GAMING STREAMS…', { hold: 0 }); streamsWantTune = true; return; }
    return failPicture(seq, 'NO LIVE STREAM', 'THIS KEY HAS NO LIVE STREAM RIGHT NOW');
  }
  if (!ch.id) { osd('CH ' + pad(ch.n) + ' · UHF', 'NO LINK LOADED. PRESS T AND PASTE ONE', { warn: true, hold: 0 }); return; }
  if (isId(ch.id)) return loadYouTube(seq, { id: ch.id }); // preset stations and saved bare YouTube ids
  if (!ch.own && /^https:\/\//i.test(ch.id)) { // preset HLS, played directly when the host sends CORS
    const preset = parseLink(ch.id);
    if (!preset) return failPicture(seq, 'STREAM OFFLINE OR UNSUPPORTED', 'NOT A WEB LINK');
    const kind = directKind(preset.u);
    if (kind === 'hls') return loadMedia(seq, kind, preset.href);
    return failPicture(seq, 'STREAM OFFLINE OR UNSUPPORTED', 'THIS CHANNEL CANNOT PLAY IN THE BROWSER');
  }
  const link = parseLink(ch.id);
  if (!link) return failPicture(seq, 'STREAM OFFLINE OR UNSUPPORTED', 'NOT A WEB LINK');
  if (link.yt && (link.yt.id || link.yt.list) && !link.yt.live) return loadYouTube(seq, link.yt);
  failPicture(seq, 'YOUTUBE LINK ONLY', 'CH 80 PLAYS A YOUTUBE VIDEO, PLAYLIST OR LIVE ID');
}
addEventListener('stack:gain', () => sound());
addEventListener('message', e => { // Twitch: the player reports back, so RUN / HOLD and MUTING follow what it is really doing
  if (e.origin !== TWITCH || !twitch || twitch !== frame || e.source !== twitch.contentWindow) return;
  const m = e.data;
  if (m?.namespace === 'twitch-embed' && m.eventName === 'video.ready') sound(); // it may have missed a mute or volume change while loading
  if (m?.namespace !== TWITCH_NS || m.eventName !== 'UPDATE_STATE') return;
  heard = true;
  const state = m.params?.playback;
  if (state === 'Playing') {
    if (!tube.classList.contains('pic')) { if (!playing) showPicture(loadSeq, channel().name); } else if (!playing) setPlaying(true);
  } else if ((state === 'Idle' || state === 'Ended') && playing) setPlaying(false);
});
addEventListener('message', e => {
  if (e.origin !== YT || !frame || e.source !== frame.contentWindow) return;
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (!heard) { heard = true; sound(); }
  if (m.event === 'onError') {
    clearTimeout(giveUp); setPlaying(false); setHiss(true); tube.classList.remove('pic');
    return osd('NO SIGNAL', 'YOUTUBE CODE ' + m.info + '. THIS STATION IS OFF AIR OR BLOCKS EMBEDS', { warn: true, hold: 0 });
  }
  const state = m.event === 'onStateChange' ? m.info : m.info?.playerState;
  if (m.info?.videoData?.title && channel().own) $('#now').textContent = 'CH 80 · ' + m.info.videoData.title.slice(0, 60);
  if (typeof state !== 'number') return;
  if (state === 1 && !playing) {
    clearTimeout(giveUp); setPlaying(true);
    const f = frame;
    setTimeout(() => {
      if (frame !== f || !S.power) return;
      tube.classList.add('pic'); setHiss(false);
      const c = channel();
      osd('CH ' + pad(c.n) + ' · ' + bandOf(S.bank), c.name + (!S.muted && !navigator.userActivation.hasBeenActive ? '\nCLICK ANYWHERE FOR SOUND' : ''));
    }, 450);
  } else if (state === 2 || state === 0) setPlaying(false);
});
// A click on the picture would keep the keyboard inside YouTube: hand it back.
addEventListener('blur', () => setTimeout(() => { if (document.activeElement === frame) { frame.blur(); focus(); } }, 60));

function tune(bank, turn, wait = 340) {
  S.bank = bank; S[bank] = mod(turn, 12); save();
  if (STREAMS[bank]) S[bank + 'ch'] = twitchLogin(BANKS[bank][S[bank]][1]);
  const ch = channel();
  $('#now').textContent = STREAMS[bank] ? streamHead() + ' · ' + ch.name : 'CH ' + pad(ch.n) + ' · ' + ch.name;
  dials.vhf.classList.toggle('sel', bank === 'vhf'); dials.uhf.classList.toggle('sel', bank === 'uhf');
  lamps.vhf.classList.toggle('lit', bank === 'vhf'); lamps.uhf.classList.toggle('lit', bank === 'uhf');
  const region = channel().n === 80 && S.region !== 'world' && !SPORTS[bank] && !INDIA[bank] && !USA[bank] && !CAMS[bank] ? S.region : regionOfBank(bank); // tuning a station brings its own bank onto the remote (CH 80 stays on whichever bank is open)
  if (S.region !== region) { S.region = region; save(); }
  drawLog();
  noteTune();
  drawStreamStat();
  if (!S.power) return;
  unload(); setHiss(true);
  needle.v += (Math.random() < .5 ? -1 : 1) * 210; rollKick = 1;
  if (STREAMS[bank]) osd(streamHead(), streamLine(), { hold: 0 }); else osd('CH ' + pad(ch.n) + ' · ' + bandOf(bank), ch.name, { hold: 0 });
  tuneTimer = setTimeout(load, wait);
  run();
}

/* ---------- rotary controls ---------- */
function rotary({ x, y, r, big, label, value, now, angle, move, text }) {
  const k = el('div', 'knob' + (big ? ' dial' : ''));
  k.style.cssText = 'left:' + (x - r) + 'px;top:' + (y - r) + 'px;width:' + r * 2 + 'px;height:' + r * 2 + 'px;'
    + (big ? '--it:11px;--iw:5px;--ih:26px' : r > 38 ? '--it:7px;--iw:4.2px;--ih:18px' : r > 28 ? '--it:6px;--iw:3.6px;--ih:14px' : '--it:5px;--iw:3.2px;--ih:11px');
  // slots are cut through the metal with a lamp behind. The shading filters sit on parents that never turn, so the light stays put
  const turns = [], layer = (kind, shape) => { const c = el('i', kind), t = el('i', 'turn'); t.append(el('i', shape)); c.append(t); k.append(c); turns.push(t); };
  layer('hole', 'slot'); layer('led', 'slot');
  k.tabIndex = 0; k.setAttribute('role', 'slider'); k.setAttribute('aria-label', label);
  k.setAttribute('aria-valuemin', 0); k.setAttribute('aria-valuemax', big ? 11 : 100);
  k.draw = (extra = 0) => { for (const t of turns) t.style.transform = 'rotate(' + (angle() + extra) + 'deg)'; k.setAttribute('aria-valuenow', now()); k.setAttribute('aria-valuetext', text()); };
  const at = e => { const b = k.getBoundingClientRect(); return [e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2]; };
  let drag = null;
  k.onpointerdown = e => {
    if (e.button) return;
    k.setPointerCapture(e.pointerId);
    const [px, py] = at(e);
    drag = { px, py, a: Math.atan2(py, px), sum: 0, far: 0, from: value() };
  };
  k.onpointermove = e => {
    if (!drag) return;
    const [px, py] = at(e), a = Math.atan2(py, px);
    drag.far = Math.max(drag.far, Math.hypot(px - drag.px, py - drag.py));
    if (big) {
      drag.sum += Math.atan2(Math.sin(a - drag.a), Math.cos(a - drag.a)) * 180 / Math.PI; drag.a = a;
      const n = Math.round(drag.sum / 30);
      if (drag.far > 4) move(drag.from + n);
      k.draw((drag.sum - n * 30) * .3); // the detent pulls back
    } else move(drag.from + ((px - drag.px) - (py - drag.py)) / scale / 200);
  };
  k.onpointerup = () => { drag = null; k.draw(); }; // a still click engages the dial (click-to-engage) instead of stepping it
  k.onpointercancel = () => { drag = null; k.draw(); };
  // mouse wheel always scrolls the page; knobs turn by click-and-drag or arrow keys when focused
  k.onkeydown = e => {
    const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (s) { e.preventDefault(); move(value() + s * (big ? 1 : .04)); }
  };
  k.reset = v => { k.ondblclick = () => move(v); };
  // click-to-engage: once clicked, pointer motion (no button) and the wheel turn this control
  let det = 0;
  clickEngage(k, {
    hover: (dx, dy) => {
      if (big) { // stepped tuner dial: clean detents, up = next channel
        det += -dy / scale;
        while (Math.abs(det) >= 24) { const s = Math.sign(det); det -= s * 24; move(value() + s); }
      } else move(value() + (dx - dy) / scale / 200); // up / right = increase
    },
    wheel: dir => move(value() + dir * (big ? 1 : .04)),
    reset: () => k.ondblclick?.(),
  });
  panel.append(k);
  return k;
}

const lamps = {}, dials = {};
function dial(bank, x, y, r) {
  const list = BANKS[bank];
  let turns = S[bank]; // unwrapped, so the dial keeps rolling past the last station
  const d = dials[bank] = rotary({
    x, y, r, big: true, label: bank.toUpperCase() + ' tuner', value: () => turns, now: () => S[bank], angle: () => turns * 30,
    text: () => 'Channel ' + list[S[bank]][0] + ' ' + list[S[bank]][2],
    move: v => { if (v === turns) return; turns = v; click('tick'); tune(bank, turns); d.draw(); },
  });
  d.jump = i => { turns += mod(i - turns + 6, 12) - 6; tune(bank, turns, 200); d.draw(); };
  list.forEach(([n], i) => { const a = i * Math.PI / 6; print(x - 3 + Math.sin(a) * 107, y - Math.cos(a) * 107, String(n), 's'); ray(x - 3, y, a, 92, 97); });
  print(x - 3, y - 128, bank.toUpperCase(), 'b');
  const l = lamps[bank] = el('i', 'lamp'); l.style.cssText = 'left:' + (x - 42) + 'px;top:' + (y - 128) + 'px'; panel.append(l);
}
dial('uhf', 1407.5, 372.5, 78); dial('vhf', 1657.8, 372.5, 78);

function pot(key, label, x, y, r, home, show, ticks) {
  const k = rotary({
    x, y, r, label, value: () => S[key], now: () => Math.round(S[key] * 100), angle: () => (S[key] - .5) * 280, text: () => Math.round(S[key] * 100) + '%',
    move: v => {
      v = clamp(v, 0, 1); if (Math.abs(v - .5) < .012) v = .5; // light centre notch
      if (Math.floor(v * 25) !== Math.floor(S[key] * 25)) click('notch');
      S[key] = v; k.draw(); apply(); save();
      if (key === 'left' || key === 'right') positionOsd(key); else osd(show || label, bar(v), { hold: 1100 });
    },
  });
  k.reset(home); k.draw();
  if (ticks) for (let i = 0; i <= 10; i++) {
    const a = (i * 28 - 140) * Math.PI / 180;
    ray(x, y, a, 47, i % 5 ? 51 : 54);
    if (i % 5 === 0) print(x + Math.sin(a) * 62, y - Math.cos(a) * 62, String(i), 's');
  }
  return k;
}
[['contrast', 'CONTRAST', 508.4], ['bright', 'BRIGHT', 601.4], ['vhold', 'V.HOLD', 696]].forEach(([k, l, y]) => { print(980.6, y - 42, l); pot(k, l, 980.6, y, 24, .5); });
print(1110, 568, 'HEADPHONE LEVEL'); pot('level', 'HEADPHONE LEVEL', 1111, 648.5, 42, .6, 'VOLUME', true);
print(1248, 568, 'WAVE GAIN'); pot('gain', 'WAVE GAIN', 1248.5, 648.5, 42, .5, '', true);
print(420, 763, 'LEFT'); const posL = pot('left', 'LEFT POSITION', 478, 762.5, 32, .5, 'L POSITION');
print(790, 763, 'RIGHT'); const posR = pot('right', 'RIGHT POSITION', 729, 762.5, 32, .5, 'R POSITION');
// Double-click recentres, and says so on the CRT
posL.ondblclick = () => { S.left = .5; posL.draw(); apply(); save(); positionOsd('left', true); };
posR.ondblclick = () => { S.right = .5; posR.draw(); apply(); save(); positionOsd('right', true); };

/* ---------- POSITION knobs: TV = H-POS / V-POS framing, SCOPE / SPLIT = L / R trace height ---------- */
const signed = n => (n > 0 ? '+' : n < 0 ? '-' : '') + Math.abs(n);
function positionOsd(key, reset = false) {
  const tv = S.display === 'tv';
  if (reset) return osd(tv ? (key === 'left' ? 'H-POS CENTER' : 'V-POS CENTER') : 'TRACE CENTER', '', { hold: 1200 });
  const pct = Math.round((S[key] - .5) * 200);
  if (tv) osd((key === 'left' ? 'H-POS ' : 'V-POS ') + signed(pct) + '%', '', { hold: 1100 });
  else osd((key === 'left' ? 'L-TRACE ' : 'R-TRACE ') + signed(pct), '', { hold: 1100 });
}
function labelPositionKnobs() {
  const tv = S.display === 'tv';
  const set = (k, label, title) => { k.setAttribute('aria-label', label); k.title = title; };
  set(posL, tv ? 'LEFT POSITION · H-POS' : 'LEFT POSITION · L-TRACE',
    tv ? 'H-POS: drag to shift the picture left or right. Double-click to center.' : 'L-TRACE: drag to move the left trace up or down. Double-click to center.');
  set(posR, tv ? 'RIGHT POSITION · V-POS' : 'RIGHT POSITION · R-TRACE',
    tv ? 'V-POS: drag to shift the picture up or down. Double-click to center.' : 'R-TRACE: drag to move the right trace up or down. Double-click to center.');
}
// Where the picture sits inside the tube at rest, in tube px (layout size, before any framing transform)
function pictureBox() {
  const W = tube.clientWidth || 504, H = tube.clientHeight || 404;
  const ifr = $('#video iframe');
  if (ifr) return { pw: ifr.offsetWidth, ph: ifr.offsetHeight, kind: 'iframe' };
  const v = $('#video video');
  if (!v) return null;
  if (!S.wide) return { pw: W, ph: H, kind: 'cover', v }; // 4:3 crops the stream to fill the tube
  const ar = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9; // 16:9 letterboxes
  return ar > W / H ? { pw: W, ph: W / ar, kind: 'contain', v } : { pw: H * ar, ph: H, kind: 'contain', v };
}
function framePicture() {
  const vid = $('#video'), v = $('#video video');
  const hx = S.display === 'tv' ? (S.left - .5) * 2 : 0;   // + = picture moves right
  const vy = S.display === 'tv' ? (S.right - .5) * 2 : 0;  // + = picture moves up
  const box = pictureBox();
  const clear = () => {
    vid.style.setProperty('--fx', '0px'); vid.style.setProperty('--fy', '0px'); vid.style.setProperty('--fs', '1');
    if (v) { v.classList.remove('framed-fit'); v.style.width = v.style.height = ''; }
    vid.dataset.frame = '1.000,0.0,0.0';
  };
  if (!box || (Math.abs(hx) < 1e-4 && Math.abs(vy) < 1e-4)) return clear();
  const W = tube.clientWidth || 504, H = tube.clientHeight || 404;
  const a = Math.min(1, Math.hypot(hx, vy));
  // overscan grows as the picture is nudged, always far enough that the tube stays covered (no blank bars)
  const needX = hx ? W / box.pw : 1, needY = vy ? H / box.ph : 1;
  // ...and leaves real travel: at full deflection the picture can slide about 70 tube px on each nudged axis
  const roomX = hx ? (W + 140) / box.pw : 1, roomY = vy ? (H + 140) / box.ph : 1;
  const sFull = Math.max(1.18, needX * 1.1, needY * 1.1, roomX, roomY);
  const s = 1 + (sFull - 1) * Math.pow(a, .38);
  const ax = Math.max(0, (s * box.pw - W) / 2 - 1), ay = Math.max(0, (s * box.ph - H) / 2 - 1);
  const tx = hx * ax, ty = -vy * ay;
  if (box.kind === 'contain') { // size the element to the letterboxed picture so its own black bars are not scaled along
    v.classList.add('framed-fit'); v.style.width = box.pw.toFixed(2) + 'px'; v.style.height = box.ph.toFixed(2) + 'px';
  } else if (v) { v.classList.remove('framed-fit'); v.style.width = v.style.height = ''; }
  vid.style.setProperty('--fx', tx.toFixed(2) + 'px');
  vid.style.setProperty('--fy', ty.toFixed(2) + 'px');
  vid.style.setProperty('--fs', s.toFixed(4));
  vid.dataset.frame = [s.toFixed(3), tx.toFixed(1), ty.toFixed(1)].join(',');
}
print(603.5, 763, 'POSITION'); line(524, 763, 560, 763); line(647, 763, 683, 763);
print(1101, 268, 'SOUND TUNING');
{ const m = print(135, 206, '', 'maker'); m.append(el('b', '', 'KARPAGE'), el('span', '', 'LABS')); } print(1786, 205, 'AUDIOSCOPE TV TUNER', 'model').append(el('b', '', 'VT-M5'));

/* ---------- levers ---------- */
const levers = [];
const FRAMES = 7, SWAP = 9; // every switch is a strip of seven photographed positions, top to bottom
function lever(label, strip, [x, y, w, h], stops, get, set, voice = 'snap') {
  const l = el('div', 'lever');
  l.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px';
  for (const lit of ['day', 'night']) { const f = el('i', lit); setPlate(f, '/stack/plate/' + lit + '-' + strip + '.webp', lit); l.append(f); }
  let at = -1, timer;
  const show = n => { at = n; for (const f of l.children) f.style.backgroundPositionX = -n * w + 'px'; };
  const slide = to => { clearTimeout(timer); if (at < 0) return show(to); if (at === to) return; show(at + Math.sign(to - at)); timer = setTimeout(slide, SWAP, to); };
  l.tabIndex = 0; l.setAttribute('role', 'slider'); l.setAttribute('aria-label', label); l.setAttribute('aria-valuemin', 0); l.setAttribute('aria-valuemax', stops.length - 1);
  l.draw = () => {
    const i = stops.indexOf(get());
    slide(Math.round(i * (FRAMES - 1) / (stops.length - 1)));
    l.setAttribute('aria-valuenow', i); l.setAttribute('aria-valuetext', stops[i]);
  };
  const go = i => { i = clamp(i, 0, stops.length - 1); if (stops[i] === get()) return; click(voice); set(stops[i]); l.draw(); save(); };
  let moved = false, down = false;
  const near = e => { const b = l.getBoundingClientRect(); return clamp(Math.floor((e.clientY - b.top) / b.height * stops.length), 0, stops.length - 1); };
  l.onpointerdown = e => { if (e.button) return; down = true; moved = false; l.setPointerCapture(e.pointerId); l.y0 = e.clientY; };
  l.onpointermove = e => { if (down && (moved ||= Math.abs(e.clientY - l.y0) > 6)) go(near(e)); };
  l.onpointerup = () => { if (down && !moved) go((stops.indexOf(get()) + 1) % stops.length); down = false; }; // every click cycles to the next stop
  l.onpointercancel = () => { down = false; };
  // mouse wheel always scrolls the page; levers move by click, drag or arrow keys when focused
  l.onkeydown = e => {
    const i = stops.indexOf(get());
    if (e.key === 'ArrowUp') go(i - 1); else if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'Enter' || e.key === ' ') go((i + 1) % stops.length); else return;
    e.preventDefault();
  };
  panel.append(l); l.draw();
  return l;
}
print(220, 312, 'POWER'); print(164, 366, 'ON', 's'); print(164, 440, 'OFF', 's');
lever('POWER', 'power', [180, 322.5, 96, 172.5], ['ON', 'OFF'], () => S.power ? 'ON' : 'OFF', v => power(v === 'ON'), 'power');
print(1375.5, 545, 'DISPLAY'); print(1337, 620, 'TV', 's'); print(1331, 652, 'SCOPE', 's'); print(1332, 684, 'SPLIT', 's');
lever('DISPLAY', 'row0', [1351.5, 574.5, 81, 175.5], ['tv', 'scope', 'split'], () => S.display, v => { S.display = v; apply(); osd({ tv: 'TV', scope: 'AUDIOSCOPE', split: 'SPLIT' }[v], v === 'tv' ? channel().name : patched ? 'LINE IN' : 'TEST SIGNAL. PLUG LINE IN FOR REAL SOUND'); });
print(1456.5, 545, 'TUBE'); print(1456.5, 565, 'COLOR', 's'); print(1456.5, 732, 'MONO', 's');
lever('TUBE', 'row1', [1432.5, 574.5, 81, 175.5], ['color', 'mono'], () => S.color ? 'color' : 'mono', v => { S.color = v === 'color'; apply(); });
print(1538, 545, 'SIZE'); print(1538, 565, '4:3', 's'); print(1538, 732, '16:9', 's');
lever('SIZE', 'row2', [1514.0, 574.5, 81, 175.5], ['4:3', '16:9'], () => S.wide ? '16:9' : '4:3', v => { S.wide = v === '16:9'; apply(); });
print(1620.5, 545, 'MUTING'); print(1620.5, 565, 'OSC', 's'); print(1620.5, 732, 'MUTE', 's');
lever('MUTING', 'row3', [1596.5, 574.5, 78, 175.5], ['osc', 'mute'], () => S.muted ? 'mute' : 'osc', v => { S.muted = v === 'mute'; sound(); if (S.muted) { clearTimeout(osdTimer); osd(badgeText(), '', { hold: 0 }); } else osd('SOUND ON', bar(S.level), { hold: 1400 }); });

/* ---------- run / hold ---------- */
print(1716.5, 604, 'RUN / HOLD');
const runKey = el('button'); runKey.id = 'run'; panel.append(runKey);
function drawRun() {
  if (!runKey) return;
  runKey.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  const glyph = '<svg viewBox="0 0 20 20"><path d="' + (playing ? 'M4 3h4v14H4zM12 3h4v14h-4z' : 'M5 2.5v15L17 10z') + '"/></svg>';
  runKey.classList.toggle('playing', playing);
  runKey.innerHTML = '<i class="day"></i><i class="night"></i><span class="hole">' + glyph + '</span><span class="led">' + glyph + '</span>';
}
drawRun();
for (const [ev, kind] of [['pointerdown', 'press'], ['pointerup', 'release']]) runKey.addEventListener(ev, () => { wake(); mech(ac, kind); });
runKey.onclick = () => {
  if (!S.power) return;
  if (!frame && !media) return tune(S.bank, S[S.bank], 0);
  if (media) { if (media.paused) media.play().catch(() => {}); else media.pause(); setPlaying(media.paused); }
  else if (twitch) { running = !playing; twitchCmd(playing ? TW.pause : TW.play); }
  else cmd(playing ? 'pauseVideo' : 'playVideo');
  held = playing;
  if (held) { clearTimeout(osdTimer); osd(S.muted ? 'HOLD \u00b7 MUTE' : 'HOLD', '', { hold: 0 }); } // playback is still flagged as playing until the player reports the pause
  else osd('RUN', '', { hold: 1200 });
};

/* ---------- line in: patches this tab's real sound into the scope ---------- */
print(219, 598, 'LINE IN'); print(219, 616, 'TV SOUND', 's');
const jack = el('button'); jack.id = 'jack'; jack.setAttribute('aria-label', 'Line in: patch the TV sound into the scope'); panel.append(jack);
print(219, 706, 'PHONES'); print(219, 724, 'MONITOR', 's');
const phones = el('button'); phones.id = 'phones'; phones.setAttribute('aria-label', 'Phones: plug in the headphone monitor'); phones.setAttribute('aria-pressed', 'false');
phones.innerHTML = '<img class="day" alt="" draggable="false"><img class="night" alt="" draggable="false">';
setPlate(phones.querySelector('.day'), '/stack/plate/jack-day.webp', 'day');
setPlate(phones.querySelector('.night'), '/stack/plate/jack-night.webp', 'night');
panel.append(phones);
let patched = null, asking = false, lineIn = false, phonesIn = false;
function unplug() { patched?.getTracks().forEach(t => t.stop()); patched = null; setPatch(mediaScope); jack.classList.remove('in'); if (lineIn) { lineIn = false; setPlugged('line', false); } }
function clunk() { if (navigator.userActivation.hasBeenActive) { wake(); mech(ac, 'clunk'); } }
jack.onclick = async () => {
  if (lineIn || patched) { unplug(); clunk(); return osd('LINE IN', 'UNPLUGGED', { hold: 1400 }); }
  lineIn = true; setPlugged('line', true); clunk();
  if (asking) return;
  if (!navigator.mediaDevices?.getDisplayMedia) return osd('LINE IN', 'NOT SUPPORTED IN THIS BROWSER', { warn: true });
  asking = true;
  try {
    const st = await navigator.mediaDevices.getDisplayMedia({ video: { width: 160, frameRate: 1 }, audio: { channelCount: 2, echoCancellation: false, noiseSuppression: false, autoGainControl: false }, preferCurrentTab: true, selfBrowserSurface: 'include' });
    if (!st.getAudioTracks().length) { st.getTracks().forEach(t => t.stop()); return osd('LINE IN', 'NO SOUND SHARED. TICK "SHARE TAB AUDIO"', { warn: true, hold: 5000 }); }
    wake();
    const src = ac.createMediaStreamSource(new MediaStream(st.getAudioTracks())), sp = ac.createChannelSplitter(2);
    src.connect(sp);
    const mono = st.getAudioTracks()[0].getSettings().channelCount === 1;
    const an = [0, 1].map(c => { const a = ac.createAnalyser(); a.fftSize = 2048; sp.connect(a, mono ? 0 : c); return a; });
    setPatch({ an, data: [new Float32Array(2048), new Float32Array(2048)] });
    patched = st; jack.classList.add('in');
    st.getAudioTracks()[0].onended = unplug;
    osd('LINE IN', 'LIVE TV SOUND' + (S.muted ? '. SET MUTING TO OSC' : ''));
  } catch (e) { osd('LINE IN', e.name === 'NotAllowedError' ? 'NOT CONNECTED' : 'COULD NOT CONNECT', { warn: true }); } finally { asking = false; }
};

/* ---------- phones: headphone monitor with a warm 1978 tube/CRT speaker voice ---------- */
let phoneBus = null;
function phonesFilter() {
  if (!ac) return;
  if (!phoneBus) {
    const input = ac.createGain();
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = .7;
    const body = ac.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 220; body.Q.value = .8; body.gain.value = 4.5;
    const warm = ac.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 3400; warm.Q.value = .6;
    const cab = ac.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 5200; cab.Q.value = .5;
    const shaper = ac.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); }
    shaper.curve = curve;
    const out = ac.createGain(); out.gain.value = 0;
    input.connect(hp).connect(body).connect(warm).connect(cab).connect(shaper).connect(out).connect(ac.destination);
    phoneBus = { input, out };
    if (hissGain) { try { hissGain.connect(phoneBus.input); } catch {} }
  }
  const level = phonesIn && S.power && !S.muted ? Math.max(.0001, S.level * .9) : 0;
  phoneBus.out.gain.setTargetAtTime(level, ac.currentTime, .04);
}
phones.onclick = () => {
  phonesIn = !phonesIn;
  phones.setAttribute('aria-pressed', phonesIn ? 'true' : 'false');
  phones.classList.toggle('in', phonesIn);
  setPlugged('phones', phonesIn);
  clunk();
  wake();
  phonesFilter();
  osd('PHONES', phonesIn ? 'MONITOR PLUGGED IN' : 'UNPLUGGED', { hold: 1400 });
};
const hissBase = hissSound;
print(1786, 796, 'WORLD TV', 'foot');

/* ---------- picture ---------- */
function apply() {
  tube.classList.toggle('scope', S.display === 'scope');
  tube.classList.toggle('split', S.display === 'split');
  tube.classList.toggle('wide', S.wide);
  framePicture(); labelPositionKnobs();
  tube.style.setProperty('--crt', 'contrast(' + (.45 + S.contrast * 1.2).toFixed(3) + ') brightness(' + (.35 + S.bright * 1.36).toFixed(3) + ')' + (S.color ? '' : ' grayscale(1) sepia(1) hue-rotate(172deg) saturate(1.7)'));
  sound();
  run();
}

/* ---------- power ---------- */
let powerTimer;
function power(on) {
  S.power = on; save();
  clearTimeout(powerTimer);
  face.classList.toggle('on', on); $('#unit').classList.toggle('on', on);
  tube.classList.remove('off', 'warming', 'dying');
  if (on) {
    void tube.offsetWidth; tube.classList.add('warming');
    powerTimer = setTimeout(() => tube.classList.remove('warming'), 1200);
    tune(S.bank, S[S.bank], 300);
  } else {
    held = false;
    $('#osd').classList.remove('show'); clearTimeout(osdTimer);
    setHiss(false); unload();
    drawStreamStat();
    tube.classList.add('dying');
    powerTimer = setTimeout(() => { tube.classList.remove('dying'); tube.classList.add('off'); }, 760);
  }
}

/* ---------- one frame loop, asleep while the set is off ---------- */
const snow = $('#snow').getContext('2d');
const flakes = Array.from({ length: 6 }, () => {
  const im = snow.createImageData(168, 126);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() ** 1.7 * 235; im.data[i] = v * .9; im.data[i + 1] = v * .96; im.data[i + 2] = v; im.data[i + 3] = 255; }
  return im;
});
const needle = { a: -36, v: 0 };
let raf = 0, last = 0, tick = 0, level = 0, roll = 0, rollKick = 0;
function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }
function step(now) {
  const dt = Math.min(.05, (now - last) / 1000), t = now / 1000;
  last = now; tick++;
  const slip = Math.abs(S.vhold - .5) < .06 ? 0 : (S.vhold - .5) * 2;
  if (S.power) {
    const kind = hissing ? 'hiss' : patched || mediaScope ? 'line' : playing ? 'music' : 'idle';
    const l = fill(kind, t);
    level += (l - level) * Math.min(1, dt * 9);
    if (S.display !== 'tv') drawTrace($('#trace'), S.gain * 2, [0, 0], slip * 5 * Math.random(), [-(S.left * 2 - 1) * 96, -(S.right * 2 - 1) * 96]);
    if (hissing && tick % 2) snow.putImageData(flakes[Math.floor(Math.random() * 6)], 0, 0);
    // vertical hold: locked in the middle, rolling faster the further it is turned
    rollKick = Math.max(0, rollKick - dt * 2.4);
    if (slip) { roll += slip * 620 * dt; if (roll > 404) roll -= 808; if (roll < -404) roll += 808; } else roll += (rollKick * 46 * Math.sin(t * 40) - roll) * Math.min(1, dt * 12);
    const skew = slip ? (Math.random() - .5) * slip * 3 : 0;
    $('#roll').style.transform = Math.abs(roll) < .3 && !slip ? '' : 'translateY(' + roll.toFixed(1) + 'px) skewX(' + skew.toFixed(2) + 'deg)';
  }
  const goal = !S.power ? -36 : hissing ? -15 + Math.random() * 6 : clamp((level - .3) * 34, -9, 20);
  needle.v += ((goal - needle.a) * 95 - needle.v * 9.5) * dt;
  needle.a = clamp(needle.a + needle.v * dt, -40, 40);
  $('#needle').style.transform = 'rotate(' + needle.a.toFixed(2) + 'deg)';
  raf = S.power || Math.abs(needle.v) + Math.abs(goal - needle.a) > .1 ? requestAnimationFrame(step) : 0;
}

/* ---------- tuning tray and lights ---------- */
// a word too long for the cap is set in the condensed cut instead of running off the edge
const nameTag = name => { const long = Math.max(...name.split(' ').map(w => w.length)); return el('span', long > 12 ? 'long xlong' : long > 9 ? 'long' : '', name.replace(' \u00b7 ', ' ')); };
const cells = [], heads = [];
for (const bank of ['vhf', 'uhf']) BANKS[bank].forEach(([n, , name], i) => {
  if (bank === 'uhf' && !i) { const h = el('h2', '', 'UHF'); h.dataset.region = 'world'; heads.push(h); $('#log').append(h); }
  const b = el('button', 'key'); b.dataset.region = 'world'; b.append(el('i'), el('b', '', pad(n)), nameTag(name));
  b.onclick = () => { click('press'); dials[bank].jump(i); if (!BANKS[bank][i][1] && !S.user) $('#url').focus({ preventScroll: true }); };
  cells.push([b, bank, i]); $('#log').append(b);
});
$('#log h2').dataset.region = 'world'; heads.push($('#log h2'));
/* ---------- INDIA bank: two rows of Indian stations on the same remote keys ---------- */
for (const bank of ['in1', 'in2']) dials[bank] = { jump: i => tune(bank, i, 200) };
for (const bank of ['in1', 'in2']) {
  const h = el('h2', '', bank === 'in1' ? 'TV' : 'MUSIC'); h.dataset.region = 'india'; h.title = bank === 'in1' ? 'INDIA · PUBLIC TV, NEWS & DOCUMENTARY' : 'INDIA · MUSIC, CULTURE & DOCUMENTARY'; heads.push(h); $('#log').append(h);
  BANKS[bank].forEach(([n, id, name], i) => {
    const b = el('button', 'key'); b.dataset.region = 'india'; b.append(el('i'), el('b', '', pad(n)), nameTag(name));
    b.onclick = () => {
      click('press');
      if (n === 80) { dials.uhf.jump(11); if (!S.user) $('#url').focus({ preventScroll: true }); return; } // CH 80 YOUR LINK is shared by both banks
      dials[bank].jump(i);
    };
    cells.push([b, n === 80 ? 'uhf' : bank, i]); $('#log').append(b);
  });
}
/* ---------- SPORTS bank: racing & motorsport, then live sports, on the same remote keys ---------- */
for (const bank of ['sp1', 'sp2']) dials[bank] = { jump: i => tune(bank, i, 200) };
for (const bank of ['sp1', 'sp2']) {
  const h = el('h2', '', bank === 'sp1' ? 'RACING' : 'SPORTS'); h.dataset.region = 'sports'; h.title = bank === 'sp1' ? 'SPORTS · RACING, MOTORSPORT & DRIFT' : 'SPORTS · LIVE SPORTS & SURF'; heads.push(h); $('#log').append(h);
  BANKS[bank].forEach(([n, id, name], i) => {
    const b = el('button', 'key'); b.dataset.region = 'sports'; b.append(el('i'), el('b', '', pad(n)), nameTag(name));
    b.onclick = () => {
      click('press');
      if (n === 80) { S.region = 'sports'; dials.uhf.jump(11); if (!S.user) $('#url').focus({ preventScroll: true }); return; } // CH 80 YOUR LINK is shared by every bank
      dials[bank].jump(i);
    };
    cells.push([b, n === 80 ? 'uhf' : bank, i]); $('#log').append(b);
  });
}
/* ---------- MUSIC, AMBIENT & FASHION banks: two rows each on the same remote keys ---------- */
const EXTRA_BANKS = [
  ['usa', [['us1', 'WEST', 'USA · LOS ANGELES, LAS VEGAS & NEW YORK LIVE'], ['us2', 'STATES', 'USA · NEW YORK, TEXAS, MIAMI, SAN FRANCISCO, CHICAGO & DC']]],
  ['cams', [['ca1', 'CITIES', 'CAMS · TOKYO, KYOTO, VENICE, PARIS & ROME'], ['ca2', 'VIEWS', 'CAMS · LONDON, SWISS ALPS, AMSTERDAM, DUBLIN & MORE']]],
  ['music', [['mu1', 'VIDEOS', 'MUSIC · VIDEO MUSIC CHANNELS'], ['mu2', 'MIXES', 'MUSIC · MUSIC VIDEO STREAMS, DJ & SYNTHWAVE']]],
  ['ambient', [['am1', 'SPA', 'AMBIENT · SPA, LOUNGE & AQUARIUM'], ['am2', 'SCENES', 'AMBIENT · OCEAN, FIREPLACE, RAIN & NATURE']]],
  ['fashion', [['fa1', 'FTV', 'FASHION · FASHIONTV & FASHION CHANNELS'], ['fa2', 'RUNWAY', 'FASHION · RUNWAY SHOWS & FASHION WEEKS']]],
];
for (const [, rows] of EXTRA_BANKS) for (const [bank] of rows) dials[bank] = { jump: i => tune(bank, i, 200) };
for (const [region, rows] of EXTRA_BANKS) for (const [bank, label, title] of rows) {
  const h = el('h2', '', label); h.dataset.region = region; h.title = title; heads.push(h); $('#log').append(h);
  BANKS[bank].forEach(([n, id, name], i) => {
    const b = el('button', 'key'); b.dataset.region = region; b.append(el('i'), el('b', '', pad(n)), nameTag(name));
    b.onclick = () => {
      click('press');
      if (n === 80) { S.region = region; dials.uhf.jump(11); if (!S.user) $('#url').focus({ preventScroll: true }); return; } // CH 80 YOUR LINK is shared by every bank
      dials[bank].jump(i);
    };
    cells.push([b, n === 80 ? 'uhf' : bank, i]); $('#log').append(b);
  });
}
/* ---------- STREAMS bank: Live Now coding & gaming streamers, refreshed from /api/stack/live-streams ---------- */
let streamsLoaded = false, streamsWantTune = false, streamsAt = 0, streamsBusy = false, streamsTimer = 0;
const streamCells = { st1: [], st2: [] }, streamHeads = {};
for (const bank of ['st1', 'st2']) dials[bank] = { jump: i => tune(bank, i, 200) };
for (const [bank, label, title] of [['st1', 'CODE', 'STREAMS · LIVE NOW · CODING, SOFTWARE & GAME DEV, VIBE-CODING'], ['st2', 'GAME', 'STREAMS · LIVE NOW · TOP GAMING STREAMS']]) {
  const h = el('h2', 'streams'); h.dataset.region = 'streams'; h.title = title;
  h.append(el('b', 'rowkind', label), el('small', 'rowlive', ''));
  heads.push(h); streamHeads[bank] = h; $('#log').append(h);
  for (let i = 0; i < 6; i++) {
    const b = el('button', 'key stream'); b.dataset.region = 'streams';
    const body = el('span', 'scbody'), top = el('span', 'sctop'), who = el('span', 'scwho'), stat = el('span', 'scstat'), bot = el('span', 'scbot');
    who.append(el('b', 'scnum', pad(BANKS[bank][i][0])), el('span', 'scname', ''));
    stat.append(el('em', 'livetag', 'LIVE'), el('span', 'scviews', ''));
    top.append(who, stat);
    bot.append(el('em', 'cattag', bank === 'st1' ? 'CODE' : 'GAME'), el('span', 'scwhat', ''));
    body.append(top, bot);
    b.append(el('i'), body);
    b.onclick = () => { click('press'); if (twitchLogin(BANKS[bank][i][1])) dials[bank].jump(i); else refreshStreams(true); };
    cells.push([b, bank, i]); streamCells[bank].push(b); $('#log').append(b);
  }
}
const fmtViewers = v => { v = Math.max(0, v | 0); if (v < 1000) return String(v); const k = v / 1000; if (k < 999.5) return (k < 10 ? k.toFixed(1).replace(/\.0$/, '') : String(Math.round(k))) + 'K'; return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'; };
function codeWhat(title) { // what a CODE streamer is building: their title, minus leading [tags], emoji and decoration
  let t = String(title || '').replace(/\s+/g, ' ').trim();
  for (let k = 0; k < 3; k++) t = t.replace(/^\[[^\]]*\]\s*/, '').replace(/^[^\p{L}\p{N}("'#]+/u, '').trim();
  return t || 'Coding / Dev';
}
function paintStreams() {
  for (const bank of ['st1', 'st2']) {
    let liveCount = 0;
    streamCells[bank].forEach((b, i) => {
      const [n, id, name, title, viewers, tag, liveFlag, game] = BANKS[bank][i], has = !!twitchLogin(id), live = has && liveFlag !== false;
      if (live) liveCount++;
      b.classList.toggle('live', live); b.classList.toggle('offline', !live); b.classList.toggle('empty', !has);
      b.querySelector('.scnum').textContent = pad(n);
      b.querySelector('.scname').textContent = has ? name : streamsLoaded ? 'No streamer' : 'Scanning…';
      b.querySelector('.cattag').textContent = tag; b.dataset.tag = tag;
      b.querySelector('.livetag').textContent = live ? 'LIVE' : has || streamsLoaded ? 'OFFLINE' : '···';
      b.querySelector('.scviews').textContent = live ? fmtViewers(viewers) : '';
      b.querySelector('.scwhat').textContent = !has ? (streamsLoaded ? 'NO LIVE STREAM' : 'SCANNING LIVE ' + tag + '…') : !live ? 'NO LIVE STREAM' : tag === 'CODE' ? codeWhat(title) : (game || title || 'Gaming');
      b.disabled = !has && streamsLoaded;
      b.title = has ? tag + ' · ' + (live ? 'LIVE' : 'OFFLINE') + ' · ' + name + (live ? ' · ' + (game ? game + ' · ' : '') + title + ' · ' + viewers.toLocaleString('en-US') + ' VIEWERS' : ' · NOT LIVE RIGHT NOW') + ' · TWITCH' : 'STREAMS · ' + tag + ' · ' + (streamsLoaded ? 'OFFLINE · NO LIVE STREAM ON THIS KEY' : name);
      b.setAttribute('aria-label', tag + ' ' + (live ? 'live' : 'offline') + ', ' + name + (live ? ', ' + viewers + ' viewers' : ''));
    });
    streamHeads[bank].querySelector('.rowlive').textContent = streamsLoaded ? liveCount + ' LIVE' : 'SCAN';
  }
  drawLog();
  drawStreamStat();
}
let keptLive = {}, keptDetail = {};
function fillStreamRow(bank, list, tag) {
  const keep = S[bank + 'ch'];
  const rows = list.slice(0, 6).map(c => ({ ...c }));
  if (keep && STREAMS[S.bank] && S.bank === bank && !rows.some(c => c.channel === keep)) { // the streamer being watched dropped off the top list: keep their key
    const at = Math.min(S[bank], 5), old = BANKS[bank][at], det = keptDetail[keep] || {};
    rows.splice(at, 0, { channel: keep, name: det.name || old[2], title: det.title || old[3] || '', viewers: det.live ? det.viewers : (old[4] || 0), game: det.game || old[7] || '', live: keptLive[keep] === true }); rows.length = Math.min(rows.length, 6); // dropped off the top list: LIVE only if Twitch still reports them live
  }
  for (let i = 0; i < 12; i++) {
    const c = rows[i], n = (bank === 'st1' ? 1 : 7) + i;
    BANKS[bank][i] = c ? [n, 'twitch:' + c.channel, c.name, c.title || '', c.viewers | 0, tag, c.live !== false, c.game || c.category || ''] : [n, 'twitch:', streamsLoaded || list.length ? 'NO LIVE STREAM' : 'SCANNING…', '', 0, tag, false, ''];
  }
  if (keep) { const at = BANKS[bank].findIndex(r => twitchLogin(r[1]) === keep); if (at >= 0) S[bank] = at; }
}
async function refreshStreams(force = false) {
  if (streamsBusy || (!force && Date.now() - streamsAt < 85e3)) return;
  streamsBusy = true;
  try {
    const liveNow = new Set();
    let d = await (await fetch('/api/stack/live-streams')).json();
    for (const c of d?.channels || []) if (c?.channel) liveNow.add(c.channel);
    const missing = ['st1', 'st2'].filter(bk => STREAMS[S.bank] && S.bank === bk && S[bk + 'ch'] && !liveNow.has(S[bk + 'ch'])).map(bk => S[bk + 'ch']);
    if (missing.length) { try { d = await (await fetch('/api/stack/live-streams?check=' + missing.join(','))).json(); } catch { /* keep previous status */ } }
    keptLive = { ...keptLive, ...(d?.status || {}) };
    keptDetail = { ...keptDetail, ...(d?.statusDetail || {}) };
    const list = Array.isArray(d?.channels) ? d.channels.filter(c => c && c.kind === 'twitch' && /^[a-z0-9_]{3,30}$/i.test(c.channel || '')) : [];
    if (list.length) {
      streamsLoaded = true; streamsAt = Date.now();
      fillStreamRow('st1', list.filter(c => c.tag === 'CODE'), 'CODE');
      fillStreamRow('st2', list.filter(c => c.tag === 'GAME'), 'GAME');
      paintStreams();
      if (STREAMS[S.bank]) {
        const c = channel();
        $('#now').textContent = 'CH ' + pad(c.n) + ' · ' + c.name;
        if (streamsWantTune && S.power) { streamsWantTune = false; tune(S.bank, S[S.bank], 0); }
      }
    }
  } catch { /* Twitch discovery unavailable: keep the last list */ }
  streamsBusy = false;
  if (!streamsLoaded) setTimeout(() => refreshStreams(true), 20e3);
}
function streamsTick() { // gentle refresh every 90 s while the remote is open on STREAMS or a STREAMS channel is on
  if (open.drawer && (S.region === 'streams' || STREAMS[S.bank])) refreshStreams();
}
const regionKeys = [];
const REGION_OSD = { usa: ['USA BANK', 'LA · LAS VEGAS · NEW YORK · TEXAS'], cams: ['CAMS BANK', 'WORLD WEBCAMS · CITIES & LANDMARKS'], world: ['WORLD BANK', 'VHF · UHF'], india: ['INDIA BANK', 'PUBLIC TV · NEWS · MUSIC · DOCUMENTARY'], sports: ['SPORTS BANK', 'RACING · MOTORSPORT · LIVE SPORTS'], music: ['MUSIC BANK', 'VIDEO MUSIC CHANNELS · MIXES'], ambient: ['AMBIENT BANK', 'SPA · LOUNGE · AQUARIUM · NATURE'], fashion: ['FASHION BANK', 'FASHIONTV · RUNWAY SHOWS'], streams: ['STREAMS BANK', 'LIVE NOW · CODING · VIBE-CODING · GAMING'] };
function setRegion(region) {
  S.region = REGIONS.includes(region) ? region : 'world'; save(); drawLog();
  osd(...REGION_OSD[S.region], { hold: 1400 });
}
function drawLog() {
  const india = S.region !== 'world', c = channel(); // 'india' here means a bank that shares the UHF CH 80 YOUR LINK key
  $('#log').dataset.region = S.region;
  for (const h of heads) h.hidden = h.dataset.region !== S.region;
  for (const [b, bank, i] of cells) {
    b.hidden = b.dataset.region !== S.region;
    const on = bank === 'uhf' && BANKS.uhf[i][0] === 80 ? c.n === 80 && (S.bank === 'uhf' || india) : S.bank === bank && S[bank] === i;
    b.setAttribute('aria-current', on && b.dataset.region === S.region);
  }
  for (const [b, r] of regionKeys) b.setAttribute('aria-pressed', r === S.region);
  drawMem();
}

/* ---------- LAST channel recall: every press swaps current <-> previous tuned channel (A -> B -> A -> B) ---------- */
const tunedSnap = () => { const c = channel(); return { bank: S.bank, i: S[S.bank], n: c.n, region: S.region, user: c.own ? (S.user || '') : '' }; };
const sameTune = (a, b) => !!a && !!b && a.bank === b.bank && a.i === b.i && a.user === b.user && (a.n !== 80 || a.region === b.region);
const tuneLabel = t => (t.n === 80 ? (t.region === 'world' ? 'UHF' : t.region.toUpperCase()) : bandOf(t.bank)) + ' ' + pad(t.n);
let tunedNow = null, tunedPrev = null, recallingLast = false;
const lastKey = el('button', 'key last'); lastKey.append(el('span', 'lastglyph', '↩'), el('b', '', 'LAST')); // utility key: no bank LED strip
function drawLast() {
  const ready = !!tunedPrev;
  lastKey.classList.toggle('ready', ready);
  lastKey.setAttribute('aria-disabled', ready ? 'false' : 'true');
  lastKey.title = ready ? 'LAST · ' + tuneLabel(tunedPrev) + ' · ' + BANKS[tunedPrev.bank][tunedPrev.i][2] + ' · SWAP BACK AND FORTH (L)' : 'LAST CH · NO PREVIOUS CHANNEL YET';
  lastKey.setAttribute('aria-label', ready ? 'Last channel, swap to ' + tuneLabel(tunedPrev) : 'Last channel, no previous channel yet');
}
function noteTune() { // called by tune() once the new channel and its bank tab are settled
  const next = tunedSnap();
  if (!tunedNow) tunedNow = next;
  else if (!recallingLast && !sameTune(tunedNow, next)) { tunedPrev = tunedNow; tunedNow = next; }
  drawLast();
}
function recallLast() {
  click('press');
  if (!tunedPrev) return osd('LAST CH', 'NO PREVIOUS CHANNEL YET. TUNE A SECOND CHANNEL', { hold: 1400 });
  const target = tunedPrev, leaving = tunedSnap();
  recallingLast = true;
  if (target.n === 80) { S.user = target.user || ''; S.region = REGIONS.includes(target.region) ? target.region : 'world'; save(); } // CH 80 returns to the bank tab it was watched on
  dials[target.bank].jump(target.i);
  recallingLast = false;
  tunedNow = tunedSnap(); tunedPrev = leaving; // the channel we left becomes the new "previous", so the next press swaps back
  drawLast();
}
lastKey.onclick = recallLast;

/* ---------- memory presets: hold (or Shift+click) to save, click to recall, right-click to clear ---------- */
const MEM_KEY = 'karpage_vtm5_mem_v1', memKeys = [];
let MEM = Array(12).fill(null);
try { const m = JSON.parse(localStorage.getItem(MEM_KEY) || 'null'); if (Array.isArray(m)) MEM = Array.from({ length: 12 }, (_, k) => { const v = m[k]; return v && BANKS[v.bank] && Number.isInteger(v.i) && v.i >= 0 && v.i < 12 ? v : null; }); } catch { /* nothing saved yet */ }
const saveMem = () => { try { localStorage.setItem(MEM_KEY, JSON.stringify(MEM)); } catch { /* storage unavailable */ } };
const memName = m => 'CH ' + pad(m.n) + ' · ' + (m.title || m.name);
function drawMem() {
  const c = channel();
  memKeys.forEach((b, k) => {
    const m = MEM[k];
    b.classList.toggle('stored', !!m);
    const live = !!m && m.bank === S.bank && m.i === S[S.bank] && (!c.own || (m.user || '') === S.user);
    b.setAttribute('aria-current', live);
    b.title = m ? 'MEM ' + pad(k + 1) + ' · ' + memName(m) + ' · HOLD TO OVERWRITE · RIGHT-CLICK TO CLEAR' : 'MEM ' + pad(k + 1) + ' · EMPTY · HOLD TO SAVE';
    b.setAttribute('aria-label', 'Memory ' + (k + 1) + (m ? ', ' + memName(m) : ', empty'));
  });
}
function memSave(k) {
  const c = channel();
  let title = c.name;
  if (c.own) { const t = $('#now').textContent.replace(/^CH 80 · /, '').trim(); title = t && t !== 'YOUR LINK' ? t : (S.user ? S.user.replace(/^https?:\/\//, '').slice(0, 60) : 'YOUR LINK'); }
  MEM[k] = { bank: S.bank, i: S[S.bank], n: c.n, name: c.name, user: c.own ? S.user : '', title };
  saveMem(); drawMem();
  click('press');
  const b = memKeys[k]; b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash');
  osd('MEM ' + pad(k + 1) + ' SAVED', memName(MEM[k]));
}
function memRecall(k) {
  const m = MEM[k];
  click('press');
  if (!m) return osd('MEM ' + pad(k + 1) + ' EMPTY · HOLD TO SAVE', 'HOLD THE KEY TO STORE THE CURRENT CHANNEL');
  if (BANKS[m.bank][m.i][0] === 80) { S.user = m.user || ''; save(); }
  dials[m.bank].jump(m.i);
  drawMem();
}
function memClear(k) {
  if (!MEM[k]) return osd('MEM ' + pad(k + 1) + ' EMPTY', '');
  MEM[k] = null; saveMem(); drawMem(); click('press');
  osd('MEM ' + pad(k + 1) + ' CLEARED', '');
}
$('#log').append(el('h2', 'mem', 'MEM'));
const membank = el('div', 'membank'); $('#log').append(membank);
for (let k = 0; k < 12; k++) {
  const b = el('button', 'key mem'); b.dataset.mem = k; b.append(el('i'), el('b', '', pad(k + 1)));
  let timer = 0, held = false;
  b.onpointerdown = e => { if (e.button !== 0) return; held = false; clearTimeout(timer); timer = setTimeout(() => { held = true; memSave(k); }, 550); };
  const cancel = () => clearTimeout(timer);
  b.onpointerup = cancel; b.onpointerleave = cancel; b.onpointercancel = () => { cancel(); held = false; };
  b.onclick = e => { if (held) { held = false; return; } if (e.shiftKey) memSave(k); else memRecall(k); };
  b.oncontextmenu = e => { e.preventDefault(); cancel(); memClear(k); };
  memKeys.push(b); membank.append(b);
}
/* bank selector: WORLD | INDIA, machined gunmetal keys at the right end of the MEM row */
const regionsel = el('div', 'regionsel'); regionsel.setAttribute('role', 'group'); regionsel.setAttribute('aria-label', 'Channel bank');
regionsel.append(el('span', 'bankcap', 'BANK'));
for (const r of REGIONS) {
  const b = el('button', 'key bank'); b.dataset.region = r; b.append(el('i'), el('b', '', r.toUpperCase()));
  b.title = ({ usa: 'USA BANK · LOS ANGELES, LAS VEGAS, NEW YORK, TEXAS & US LIVE CAMS', cams: 'CAMS BANK · WORLD WEBCAMS FROM CITIES & ICONIC DESTINATIONS', india: 'INDIA BANK · INDIAN PUBLIC TV, NEWS, MUSIC & DOCUMENTARY', sports: 'SPORTS BANK · RACING, MOTORSPORT & LIVE SPORTS', music: 'MUSIC BANK · VIDEO MUSIC CHANNELS, MIXES & SYNTHWAVE', ambient: 'AMBIENT BANK · SPA, LOUNGE, AQUARIUM & NATURE', fashion: 'FASHION BANK · FASHIONTV, FASHION CHANNELS & RUNWAY SHOWS', streams: 'STREAMS BANK · LIVE NOW: TOP CODING, VIBE-CODING & GAMING STREAMS' })[r] || 'WORLD BANK · VHF & UHF';
  b.onclick = () => { click('press'); setRegion(r); if (r === 'streams') refreshStreams(); };
  regionKeys.push([b, r]); regionsel.append(b);
}
$('#log').prepend(regionsel); // hero BANK row: first row of the channel plate, directly under the VFD
membank.append(el('span', 'memcap', 'HOLD TO SAVE'));
membank.append(el('span', 'lastdiv')); // engraved divider: LAST is a utility key, not a bank tab
membank.append(lastKey);
drawLast();
drawMem();
const drawer = $('#drawer');
const consoleEl = $('#console');
function paintConsolePower(on) { // standby: clock + date only on the VFD, drawer shut, amber LED; on: full display, jade LED
  consoleEl.classList.toggle('standby', !on);
  consoleEl.dataset.consolePower = on ? 'on' : 'standby';
  const tab = $('#tab');
  tab.setAttribute('aria-pressed', on ? 'true' : 'false');
  tab.setAttribute('aria-label', on ? 'Power: remote console on' : 'Power: remote console standby');
  tab.title = on ? 'POWER · ON · CLICK OR PRESS T FOR STANDBY' : 'POWER · STANDBY · CLICK OR PRESS T TO TURN ON';
}
paintConsolePower(false);
const part = (name, btn, box) => { // an expanding part of the stack: its key, its panel, one state
  const go = on => { open[name] = on; box.inert = !on; btn.setAttribute('aria-expanded', on);
    if (name === 'drawer') paintConsolePower(on); if (!on && box.contains(document.activeElement)) document.activeElement.blur(); sessionStorage['worldtv-' + name] = on ? '1' : ''; settle(); };
  btn.onclick = () => { click('press'); go(!open[name]); };
  // The remote console is a power switch. Every load starts OFF (standby),
  // so an earlier session's open drawer is never restored.
  if (name === 'drawer') { try { sessionStorage.removeItem('worldtv-drawer'); } catch { /* no storage */ } }
  else if (sessionStorage['worldtv-' + name]) go(true);
  return go;
};
const tray = part('drawer', $('#tab'), drawer);
part('bay', $('#radio'), $('#bay'));
$('#tune').onsubmit = e => {
  e.preventDefault();
  const raw = $('#url').value.trim(), out = $('#tunemsg');
  if (!raw) return;
  const link = parseLink(raw);
  if (!link?.yt || link.yt.live || !(link.yt.id || link.yt.list)) { out.textContent = 'PASTE A YOUTUBE VIDEO, PLAYLIST OR LIVE LINK'; return; }
  S.user = link.yt.id && !link.yt.list && isId(raw) ? raw : link.href; out.textContent = S.power ? 'TUNED' : 'SAVED TO CH 80. POWER IS OFF';
  save();
  $('#url').value = '';
  dials.uhf.jump(11);
};
function lights(v) {
  armLight(v);
  light = root.dataset.light = sessionStorage.worldtvLight = v;
  $('#light').textContent = 'LIGHT · ' + v.toUpperCase();
  levers.forEach(l => l.draw()); save();
}
$('#light').onclick = () => lights(light === 'library' ? 'daylight' : 'library');
addEventListener('keydown', e => {
  if (e.target.matches('input,textarea')) { if (e.key === 'Escape' && e.target.id === 'url') tray(false); return; }
  if (e.key.toLowerCase() === 't' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); click('press'); tray(drawer.inert); }
  if (e.key.toLowerCase() === 'l' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !e.target.isContentEditable) { e.preventDefault(); recallLast(); }
});
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { wake(); sound(); }, { once: true });

/* ---------- start ---------- */
document.fonts.load('500 10px Archivo').finally(() => drawGraticule($('#grat')));
lights(light);
dials.vhf.draw(); dials.uhf.draw();
apply();
if (S.power) power(true); else tune(S.bank, S[S.bank]);
paintStreams();
refreshStreams(true);
streamsTimer = setInterval(streamsTick, 90e3);


/* ---------- flagship VFD header display ---------- */
{
  const seg = (id) => document.getElementById(id);
  const ZONES = [
    { tz: 'America/Los_Angeles', h12: true, label: 'LA PT' },
    { tz: 'America/Los_Angeles', h12: false, label: 'LA 24H' },
    { tz: 'America/New_York', h12: true, label: 'NY ET' },
    { tz: 'Asia/Tokyo', h12: true, label: 'TOKYO' },
    { tz: 'UTC', h12: false, label: 'UTC' },
  ];
  let zi = +(localStorage.karpage_vtm5_clock || 0) % ZONES.length || 0;
  let unit = localStorage.karpage_vtm5_tempunit === 'C' ? 'C' : 'F';
  const parts = (tz, opts) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }).formatToParts(new Date()).map(p => [p.type, p.value]));
  function drawClock() {
    const z = ZONES[zi];
    const t = parts(z.tz, { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: z.h12 });
    const hh = z.h12 ? String(+t.hour) : String(t.hour).padStart(2, '0');
    seg('vfdTime').textContent = hh.padStart(2, ' ') + ':' + t.minute + ':' + t.second;
    seg('vfdAmpm').textContent = z.h12 ? (t.dayPeriod || '').toUpperCase() : '';
    seg('vfdZone').textContent = z.label;
    const d = parts(z.tz, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
    seg('vfdDate').textContent = (d.weekday + ' ' + d.day + ' ' + d.month + ' ' + d.year).toUpperCase();
  }
  seg('vfdClock').onclick = () => { zi = (zi + 1) % ZONES.length; localStorage.karpage_vtm5_clock = zi; click('press'); drawClock(); osd('CLOCK · ' + ZONES[zi].label, '', { hold: 1200 }); };
  setInterval(drawClock, 1000); drawClock();

  const WMO = { 0: 'CLR', 1: 'FAIR', 2: 'PCLDY', 3: 'CLOUD', 45: 'FOG', 48: 'FOG', 51: 'DRZL', 53: 'DRZL', 55: 'DRZL', 56: 'ICE', 57: 'ICE', 61: 'RAIN', 63: 'RAIN', 65: 'HVY RN', 66: 'ICE', 67: 'ICE', 71: 'SNOW', 73: 'SNOW', 75: 'SNOW', 77: 'SNOW', 80: 'SHWRS', 81: 'SHWRS', 82: 'SHWRS', 85: 'SNOW', 86: 'SNOW', 95: 'TSTORM', 96: 'TSTORM', 99: 'TSTORM' };
  let wx = null;
  try { wx = JSON.parse(localStorage.karpage_vtm5_wx || 'null'); } catch { wx = null; }
  function drawWx() {
    seg('vfdUnit').textContent = unit === 'C' ? '\u00b0C' : '\u00b0F';
    if (!wx || typeof wx.f !== 'number') { seg('vfdTemp').textContent = '--'; seg('vfdCond').textContent = ''; return; }
    const v = unit === 'C' ? (wx.f - 32) * 5 / 9 : wx.f;
    seg('vfdTemp').textContent = String(Math.round(v));
    seg('vfdCond').textContent = WMO[wx.code] || '';
  }
  async function loadWx() {
    if (wx && Date.now() - wx.at < 15 * 60e3) return drawWx();
    try {
      const d = await (await fetch('/api/weather')).json();
      if (typeof d?.current?.temperature_2m === 'number') { wx = { f: d.current.temperature_2m, code: d.current.weather_code, at: Date.now() }; try { localStorage.karpage_vtm5_wx = JSON.stringify(wx); } catch { /* no storage */ } }
    } catch { /* offline: keep the cached reading */ }
    drawWx();
  }
  seg('vfdWx').onclick = () => { unit = unit === 'C' ? 'F' : 'C'; localStorage.karpage_vtm5_tempunit = unit; click('press'); drawWx(); };
  drawWx(); loadWx(); setInterval(loadWx, 15 * 60e3);

  let lastName = '';
  function drawVfd() {
    const c = channel();
    seg('vfdCh').textContent = pad(c.n);
    seg('vfdBand').textContent = c.own ? (regionOfBank(S.bank) !== 'world' ? bandOf(S.bank) : S.region !== 'world' ? S.region.toUpperCase() : 'STREAM') : bandOf(S.bank);
    let mem = '';
    try { MEM.forEach((m, k) => { if (!mem && m && m.bank === S.bank && m.i === S[S.bank] && (!c.own || (m.user || '') === S.user)) mem = 'MEM ' + pad(k + 1); }); } catch { /* before init */ }
    seg('vfdMem').textContent = mem;
    seg('vfdSrc').textContent = c.own && S.user ? 'CH 80 IN' : '';
    let name = c.name;
    if (c.own) { const t = $('#now').textContent.replace(/^CH 80 · /, '').trim(); name = t || (S.user ? 'YOUR LINK' : 'NO LINK LOADED'); }
    name = name.replace(/ · /g, '  ').toUpperCase();
    if (name !== lastName) {
      lastName = name;
      const n = seg('vfdName'); n.textContent = name; n.classList.remove('scroll');
      requestAnimationFrame(() => {
        const over = n.scrollWidth - n.parentElement.clientWidth;
        if (over > 4) { n.style.setProperty('--shift', -(over + 24) + 'px'); n.style.setProperty('--dur', Math.max(8, (over + 24) / 28) + 's'); n.classList.add('scroll'); }
      });
    }
    seg('vfdMode').textContent = { tv: 'TV', scope: 'SCOPE', split: 'SPLIT' }[S.display] || 'TV';
    seg('vfdMute').classList.toggle('off', !(S.muted || !navigator.userActivation.hasBeenActive));
    seg('vfdLive').classList.toggle('off', !(S.power && playing));
    seg('vfdStereo').classList.toggle('off', !S.power);
    const base = !S.power ? 0 : S.muted ? .04 : Math.max(.08, S.level);
    const t = performance.now() / 1000;
    const act = playing || patched ? 1 : hissing ? .35 : .15;
    const l = base * act * (.62 + .3 * Math.sin(t * 7.1) * Math.sin(t * 2.3) + .08 * Math.sin(t * 17));
    const r = base * act * (.6 + .3 * Math.sin(t * 6.3 + 1.7) * Math.sin(t * 1.9 + .4) + .08 * Math.sin(t * 15 + 2));
    seg('vfdL').style.setProperty('--lv', Math.round(clamp(l, 0, 1) * 100) + '%');
    seg('vfdR').style.setProperty('--lv', Math.round(clamp(r, 0, 1) * 100) + '%');
  }
  setInterval(drawVfd, 120); drawVfd();
  const station = seg('vfdStation');
  station.onclick = () => { click('press'); tray(drawer.inert); };
  station.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tray(drawer.inert); } };
}

/* ---------- double-click / double-tap the CRT for fullscreen ---------- */
{
  const tubeEl = $('#tube');
  for (const f of [tubeEl]) f.addEventListener('dblclick', e => {
    if (document.body.classList.contains('fb')) return;
    e.preventDefault();
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (tubeEl.requestFullscreen || tubeEl.webkitRequestFullscreen)?.call(tubeEl);
  });
  tubeEl.style.cursor = 'default';
}

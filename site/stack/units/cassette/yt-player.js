// Minimal stand-in for YouTube's IFrame API, spoken over postMessage, so the page runs no outside script.
const HOST = 'https://www.youtube-nocookie.com';
const players = new Set();
let gain = 1; // the TA-M5's volume, power and mute

class Player {
  constructor(mount, { events = {} } = {}) {
    this.mount = mount; this.events = events; this.info = {}; this.volume = 80; this.quiet = false; this.state = null;
    this.onMessage = e => this.receive(e);
    addEventListener('message', this.onMessage);
    players.add(this);
    queueMicrotask(() => events.onReady?.({ target: this }));
  }
  open(path, params) {
    const f = this.frame = document.createElement('iframe');
    this.heard = false; this.info = {}; this.state = null;
    f.allow = 'autoplay; encrypted-media'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.width = 200; f.height = 120; f.tabIndex = -1; f.title = 'TC-M5 tape player';
    f.src = HOST + '/embed/' + path + '?' + new URLSearchParams({ autoplay: 1, enablejsapi: 1, playsinline: 1, controls: 0, disablekb: 1, rel: 0, origin: location.origin, ...params });
    f.onload = () => {
      let tries = 0; clearInterval(this.hello);
      this.hello = setInterval(() => { if (this.heard || ++tries > 60) return clearInterval(this.hello); f.contentWindow?.postMessage('{"event":"listening","id":"tape","channel":"widget"}', HOST); }, 200);
    };
    this.mount.replaceChildren(f);
  }
  send(func, ...args) { if (this.heard) this.frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), HOST); }
  receive(e) {
    if (e.origin !== HOST || !this.frame || e.source !== this.frame.contentWindow) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (!this.heard) { this.heard = true; this.sound(); }
    if (m.info && typeof m.info === 'object') Object.assign(this.info, m.info);
    if (m.event === 'onError') return this.events.onError?.({ data: m.info });
    const s = m.event === 'onStateChange' ? m.info : m.info?.playerState;
    if (typeof s === 'number' && s !== this.state) { this.state = s; this.events.onStateChange?.({ data: s }); }
  }
  sound() { this.send('setVolume', Math.min(100, Math.round(this.volume * gain))); this.send(this.quiet ? 'mute' : 'unMute'); }
  loadVideoById(id, start = 0) { this.state = null; this.heard ? this.send('loadVideoById', id, start) : this.open(id, { start }); }
  loadPlaylist({ list, index = 0 }) { this.open('videoseries', { list, index }); }
  playVideo() { this.send('playVideo'); }
  pauseVideo() { this.send('pauseVideo'); }
  stopVideo() { this.send('stopVideo'); }
  seekTo(t, ahead) { this.send('seekTo', t, ahead); }
  setVolume(v) { this.volume = v; this.sound(); }
  mute() { this.quiet = true; this.sound(); }
  unMute() { this.quiet = false; this.sound(); }
  getDuration() { return this.info.duration || 0; }
  getCurrentTime() { return this.info.currentTime || 0; }
  getVideoData() { return this.info.videoData || {}; }
  getPlaylist() { return this.info.playlist || null; }
  getPlaylistIndex() { return this.info.playlistIndex ?? 0; }
  destroy() { clearInterval(this.hello); removeEventListener('message', this.onMessage); players.delete(this); this.frame?.remove(); }
}
window.YT = { Player, setGain(g) { gain = g; players.forEach(p => p.sound()); } };

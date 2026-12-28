// Shared LINK / YT (OmaRaptor) playback for KP Radio. YouTube IFrame API + native <audio>. No other libraries.
const YT_ID = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

export function parseLink(raw) {
  const text = String(raw || '').trim().split(/\s+/)[0];
  if (!text) return null;
  const yt = YT_ID.exec(text);
  if (yt) return { kind: 'yt', id: yt[1], url: 'https://www.youtube.com/watch?v=' + yt[1], title: 'YouTube ' + yt[1] };
  try {
    const u = new URL(text);
    if (u.protocol === 'https:') return { kind: 'stream', url: u.href, title: u.hostname.replace(/^www\./, '') };
  } catch {}
  return null;
}

let ytReady;
function loadYT() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytReady) return ytReady;
  ytReady = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { try { prev?.(); } catch {} resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => reject(new Error('yt'));
    document.head.append(s);
  });
  return ytReady;
}

export function createLinkPlayer(host, { onState } = {}) {
  const audio = document.createElement('audio');
  audio.preload = 'none';
  const ytBox = document.createElement('div');
  ytBox.className = 'kp-yt';
  ytBox.hidden = true;
  const mount = document.createElement('div');
  ytBox.append(mount);
  host.append(audio, ytBox);

  let player = null, kind = '', vol = 70, muted = false, status = 'standby', title = '', url = '';
  const emit = () => onState?.({ status, title, url, kind });

  const stopYT = () => {
    try { player?.stopVideo?.(); } catch {}
    ytBox.hidden = true;
  };
  const stopAudio = () => { audio.pause(); audio.removeAttribute('src'); audio.load(); };

  audio.addEventListener('playing', () => { status = 'live'; emit(); });
  audio.addEventListener('waiting', () => { if (kind === 'stream') { status = 'buffering'; emit(); } });
  audio.addEventListener('pause', () => { if (kind === 'stream' && status !== 'standby') { status = 'paused'; emit(); } });
  audio.addEventListener('error', () => { if (kind === 'stream') { status = 'error'; emit(); } });

  async function ensureYT() {
    const YT = await loadYT();
    if (player) return player;
    player = await new Promise((resolve) => {
      const p = new YT.Player(mount, {
        width: '100%',
        height: '100%',
        playerVars: { autoplay: 0, controls: 0, modestbranding: 1, rel: 0, playsinline: 1, origin: location.origin },
        events: {
          onReady: () => resolve(p),
          onStateChange: e => {
            if (kind !== 'yt') return;
            if (e.data === YT.PlayerState.PLAYING) status = 'live';
            else if (e.data === YT.PlayerState.BUFFERING) status = 'buffering';
            else if (e.data === YT.PlayerState.PAUSED) status = 'paused';
            else if (e.data === YT.PlayerState.ENDED) status = 'paused';
            const t = p.getVideoData?.()?.title;
            if (t) title = t;
            emit();
          },
          onError: () => { status = 'error'; emit(); }
        }
      });
    });
    return player;
  }

  return {
    ytBox,
    state: () => ({ status, title, url, kind }),
    setVol(v) {
      vol = v;
      audio.volume = v / 100;
      try { player?.setVolume?.(v); } catch {}
    },
    setMute(m) {
      muted = !!m;
      audio.muted = muted;
      try { muted ? player?.mute?.() : player?.unMute?.(); } catch {}
    },
    place(el) { if (el && ytBox.parentNode !== el) el.append(ytBox); },
    async load(link, autoplay) {
      if (!link) return;
      kind = link.kind; url = link.url; title = link.title; status = 'buffering'; emit();
      if (link.kind === 'yt') {
        stopAudio();
        ytBox.hidden = false;
        try {
          const p = await ensureYT();
          p.setVolume?.(vol);
          if (muted) p.mute?.(); else p.unMute?.();
          if (autoplay) p.loadVideoById(link.id); else p.cueVideoById(link.id);
        } catch { status = 'error'; emit(); }
      } else {
        stopYT();
        audio.src = link.url; audio.volume = vol / 100; audio.muted = muted;
        if (autoplay) audio.play().catch(() => { status = 'error'; emit(); });
        else { status = 'paused'; emit(); }
      }
    },
    play() {
      if (kind === 'yt') { ytBox.hidden = false; try { player?.playVideo?.(); } catch {} }
      else if (audio.getAttribute('src')) audio.play().catch(() => { status = 'error'; emit(); });
    },
    pause() {
      if (kind === 'yt') try { player?.pauseVideo?.(); } catch {}
      else audio.pause();
      if (status === 'live' || status === 'buffering') { status = 'paused'; emit(); }
    },
    stop() {
      if (kind === 'yt') try { player?.pauseVideo?.(); player?.seekTo?.(0, true); } catch {}
      else { audio.pause(); try { audio.currentTime = 0; } catch {} }
      status = url ? 'paused' : 'standby';
      emit();
    },
    halt() {
      stopYT(); stopAudio();
      kind = ''; url = ''; title = ''; status = 'standby';
      emit();
    },
    destroy() {
      this.halt();
      try { player?.destroy?.(); } catch {}
      audio.remove(); ytBox.remove();
    }
  };
}

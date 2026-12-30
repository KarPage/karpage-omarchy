const ROOT = new URL('./', import.meta.url);

const pct = v => (v * 100) + '%';
function place(el, box) {
  el.style.left = pct(box.x);
  el.style.top = pct(box.y);
  el.style.width = pct(box.w);
  el.style.height = pct(box.h);
}

function el(tag, cls, attrs) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  return node;
}

async function loadJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error('load ' + url);
  return res.json();
}

function clickSound() {
  const audio = new Audio(new URL('click.wav', ROOT).href);
  audio.volume = 0.28;
  return () => {
    try {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } catch {}
  };
}

function tickerLines(game) {
  const creator = (game.creator || '').toUpperCase();
  return ['NOW PLAYING ' + String(game.title || '').toUpperCase(), '/// BY ' + creator];
}

function shotsOf(game) {
  const shots = Array.isArray(game.shots) ? game.shots.filter(Boolean) : [];
  if (shots.length) return shots;
  return game.cover ? [game.cover] : [];
}

export async function mountArcadeDevice(host, opts = {}) {
  const skin = opts.skin || await loadJson(new URL('skin.json', ROOT));
  const data = opts.games || await loadJson(new URL('games.json', ROOT));
  const listed = Array.isArray(data) ? data : (data.games || []);
  const games = listed.filter(game => game && !game.todo);
  if (!games.length) throw new Error('no games');

  const playClick = clickSound();
  const stage = el('div', 'ad');
  stage.style.setProperty('--ad-ar', skin.aspect[0] + ' / ' + skin.aspect[1]);

  const chassis = el('img', 'ad-chassis', {
    src: new URL(skin.chassis, ROOT).href,
    alt: '',
    decoding: 'sync',
    draggable: 'false'
  });
  if (skin.chassisFallback) {
    chassis.addEventListener('error', () => {
      chassis.src = new URL(skin.chassisFallback, ROOT).href;
    }, { once: true });
  }

  const ticker = el('div', 'ad-layer ad-ticker');
  const line1 = el('div', 'ad-ticker-line');
  const line2 = el('div', 'ad-ticker-line');
  const track1 = el('div', 'ad-ticker-track');
  const track2 = el('div', 'ad-ticker-track');
  const tickA = el('span');
  const tickB = el('span');
  const tickC = el('span');
  const tickD = el('span');
  track1.append(tickA, tickB);
  track2.append(tickC, tickD);
  line1.append(track1);
  line2.append(track2);
  ticker.append(line1, line2);
  place(ticker, skin.ticker);

  const windowEl = el('div', 'ad-layer ad-window');
  const windowImg = el('img', '', { alt: '' });
  windowEl.append(windowImg);
  place(windowEl, skin.window);

  const thumbL = el('div', 'ad-layer ad-thumb');
  const thumbLImg = el('img', '', { alt: '' });
  thumbL.append(thumbLImg);
  place(thumbL, skin.thumbL);

  const thumbR = el('div', 'ad-layer ad-thumb');
  const thumbRImg = el('img', '', { alt: '' });
  thumbR.append(thumbRImg);
  place(thumbR, skin.thumbR);

  const info = el('div', 'ad-layer ad-info');
  place(info, skin.screen);

  const fanWell = el('div', 'ad-layer ad-fan-well');
  fanWell.append(el('img', '', { src: new URL('fan-well.webp', ROOT).href, alt: '', draggable: 'false' }));
  place(fanWell, skin.fan);

  const fanSpin = el('div', 'ad-layer ad-fan-spin');
  fanSpin.style.backgroundImage = 'url("' + new URL('fan-spin.webp', ROOT).href + '")';
  place(fanSpin, skin.fan);

  const fanRim = el('div', 'ad-layer ad-fan-rim');
  fanRim.append(el('img', '', { src: new URL('fan-rim.webp', ROOT).href, alt: '', draggable: 'false' }));
  place(fanRim, skin.fan);

  const fanFrames = Math.max(1, Number(skin.fan.frames) || 24);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let fanFrame = 0;
  let fanTimer = 0;
  const paintFan = () => {
    const x = fanFrames <= 1 ? 0 : (fanFrame / (fanFrames - 1)) * 100;
    fanSpin.style.backgroundPosition = x + '% 0';
  };
  const stopFan = () => {
    if (fanTimer) clearInterval(fanTimer);
    fanTimer = 0;
  };
  const startFan = () => {
    stopFan();
    if (reduceMotion.matches) {
      fanFrame = 0;
      paintFan();
      return;
    }
    // One blade pitch, slow and calm.
    fanTimer = setInterval(() => {
      fanFrame = (fanFrame + 1) % fanFrames;
      paintFan();
    }, 80);
  };
  paintFan();
  startFan();
  reduceMotion.addEventListener('change', startFan);

  const cool = el('div', 'ad-layer ad-cool');
  place(cool, skin.coolant);

  const status = el('div', 'ad-layer ad-status');
  const read = el('div', 'ad-read', { text: '42' });
  const unit = el('div', 'ad-deg', { text: '°C' });
  status.append(read, unit);
  place(status, skin.status);

  const leds = (skin.leds || []).map(spec => {
    const lamp = el('i', 'ad-led', { 'data-led': spec.id });
    place(lamp, spec);
    return lamp;
  });

  const playLab = el('div', 'ad-layer ad-playlab', { text: 'INFO' });
  place(playLab, skin.playLabel);

  const keys = {};
  for (const id of ['back', 'play', 'next']) {
    const spec = skin.keys[id];
    const btn = el('button', 'ad-key', { type: 'button', 'data-key': id, 'aria-label': id });
    btn.append(el('img', '', { src: new URL(spec.sprite, ROOT).href, alt: '', draggable: 'false' }));
    place(btn, spec);
    keys[id] = btn;
  }

  stage.append(chassis, fanWell, fanSpin, fanRim, thumbL, thumbR, windowEl, ticker, info, cool, status, ...leds, playLab, keys.back, keys.play, keys.next);
  host.replaceChildren(stage);

  let idx = 0;
  let shotIdx = 0;
  let infoOpen = false;
  let loadTimer = 0;
  let ledTimer = 0;
  const assetUrl = path => new URL(path, ROOT).href;

  function gameAt(i) {
    const n = games.length;
    return games[(i % n + n) % n];
  }

  function setThumb(box, img, path) {
    if (!path) {
      box.classList.add('is-empty');
      img.removeAttribute('src');
      return;
    }
    box.classList.remove('is-empty');
    img.src = assetUrl(path);
  }

  function paint() {
    const cur = gameAt(idx);
    const shots = shotsOf(cur);
    const shot = shots.length ? shots[(shotIdx % shots.length + shots.length) % shots.length] : cur.cover;
    windowImg.src = assetUrl(shot);
    windowImg.alt = cur.title;
    if (games.length > 1) {
      setThumb(thumbL, thumbLImg, gameAt(idx - 1).cover || shotsOf(gameAt(idx - 1))[0]);
      setThumb(thumbR, thumbRImg, gameAt(idx + 1).cover || shotsOf(gameAt(idx + 1))[0]);
    } else if (shots.length > 1) {
      const n = shots.length;
      const i = (shotIdx % n + n) % n;
      setThumb(thumbL, thumbLImg, shots[(i - 1 + n) % n]);
      setThumb(thumbR, thumbRImg, shots[(i + 1) % n]);
    } else {
      setThumb(thumbL, thumbLImg, '');
      setThumb(thumbR, thumbRImg, '');
    }
    const [top, bot] = tickerLines(cur);
    tickA.textContent = top;
    tickB.textContent = top;
    tickC.textContent = bot;
    tickD.textContent = bot;
    const fitTicker = () => {
      for (const track of [track1, track2]) {
        const line = track.parentElement;
        const copy = track.firstElementChild;
        const overflow = line.clientWidth > 0 && copy.getBoundingClientRect().width > line.clientWidth - 6;
        track.classList.toggle('is-scroll', overflow);
        track.lastElementChild.hidden = !overflow;
        track.style.animation = overflow ? '' : 'none';
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(fitTicker));
    if (document.fonts?.ready) document.fonts.ready.then(fitTicker);
    const infoMode = !cur.phonePlayable;
    stage.classList.toggle('is-infoplay', infoMode);
    keys.play.setAttribute('aria-label', infoMode ? 'Info' : 'Play');
    if (infoOpen) showInfo(cur);
    else {
      stage.classList.remove('is-info');
      info.replaceChildren();
    }
  }

  function showInfo(game) {
    infoOpen = true;
    stage.classList.add('is-info');
    const title = el('b', '', { text: game.title });
    const credit = el('p', '', { text: game.credit || game.creator || '' });
    const note = el('small', '', { text: game.url || '' });
    info.replaceChildren(title, credit, note);
  }

  function pulseLoad() {
    stage.classList.add('is-load');
    leds.forEach(l => l.classList.remove('on'));
    let step = 0;
    clearInterval(ledTimer);
    ledTimer = setInterval(() => {
      leds.forEach((l, i) => l.classList.toggle('on', i === step % leds.length));
      step += 1;
    }, 140);
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => {
      clearInterval(ledTimer);
      leds.forEach(l => l.classList.remove('on'));
      stage.classList.remove('is-load');
    }, 980);
  }

  function go(delta) {
    infoOpen = false;
    if (games.length > 1) {
      idx = (idx + delta + games.length) % games.length;
      shotIdx = 0;
    } else {
      const n = Math.max(1, shotsOf(gameAt(idx)).length);
      shotIdx = (shotIdx + delta + n) % n;
    }
    pulseLoad();
    paint();
  }

  function press(btn, fn) {
    let downAt = 0;
    const down = () => { downAt = performance.now(); btn.classList.add('is-down'); playClick(); };
    const up = () => {
      const wait = Math.max(0, 140 - (performance.now() - downAt));
      setTimeout(() => btn.classList.remove('is-down'), wait);
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('click', fn);
  }

  press(keys.back, () => {
    if (infoOpen) { infoOpen = false; paint(); return; }
    go(-1);
  });
  press(keys.next, () => go(1));
  press(keys.play, () => {
    const cur = gameAt(idx);
    if (!cur.phonePlayable || !cur.url) {
      showInfo(cur);
      return;
    }
    window.open(cur.url, '_blank', 'noopener,noreferrer');
  });

  const tickStatus = () => {
    read.textContent = String(41 + Math.round(Math.random() * 3));
  };
  tickStatus();
  setInterval(tickStatus, 4200);

  paint();
  return { stage, next: () => go(1), back: () => go(-1) };
}

const host = document.getElementById('arcade-device');
if (host) mountArcadeDevice(host).catch(err => {
  host.textContent = 'Arcade device failed to load.';
  console.error(err);
});

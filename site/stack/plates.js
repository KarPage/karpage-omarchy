// Photographed plates load for the light on screen. A stacked unit waits until it is on the rack.
import { PHONE_PLATES } from './phone-plates.js';

const held = [], waiting = [];
const phone = () => document.documentElement.dataset.layout === 'mobile';

export const plateKind = () => document.documentElement.dataset.light === 'library' ? 'night' : 'day';

/** Phone layout swaps a generated plate/phone/ variant; desktop keeps the 4K master. */
export function plateUrl(url) {
  if (!url || !phone()) return url;
  let path = url, prefix = '', suffix = '';
  try {
    if (/^https?:/i.test(url) || url.startsWith('//')) {
      const u = new URL(url, location.href);
      if (u.origin !== location.origin) return url;
      path = u.pathname; prefix = u.origin; suffix = u.search + u.hash;
    } else {
      const q = url.search(/[?#]/);
      if (q >= 0) { suffix = url.slice(q); path = url.slice(0, q); }
    }
  } catch { return url; }
  if (path.includes('/plate/phone/') || !PHONE_PLATES.has(path)) return url;
  return prefix + path.replace('/plate/', '/plate/phone/') + suffix;
}

function unitOf(node) {
  if (!node) return null;
  const root = node.getRootNode?.();
  const host = root && root.host ? root.host : node;
  return host.closest ? host.closest('.deck-unit,#unit') : null;
}

function unitReady(node) {
  if (node && node.isConnected === false) return false;
  // a drawer or full-screen view keeps its plates back until a hand is near its key
  if (node?.closest?.('[data-plates-wait]')) return false;
  // the room photograph has the VT-M5 in it; the bare shelf is only needed once another unit is the base
  const vtBase = document.documentElement.dataset.vtBase !== '0';
  if (node?.classList?.contains('photo')) return vtBase;
  if (node?.classList?.contains('shelf-empty')) return !vtBase;
  // Hidden crops and phone-only omitted furniture should not decode a second 4K plate.
  if (vtBase && node?.closest?.('.vt-plate')) return false;
  if (phone() && (node?.closest?.('#grille') || node?.closest?.('.wood-brand') || node?.classList?.contains('wood-brand'))) return false;
  const unit = unitOf(node);
  if (!unit) return true;
  return !unit.hidden && unit.style.display !== 'none';
}

function dropNode(node) {
  if (node.dataset.plateOn) delete node.dataset.plateOn;
  if (node.tagName === 'IMG') {
    if (node.getAttribute('src')) node.removeAttribute('src');
    node.style.visibility = 'hidden';
  } else if (node.style.backgroundImage) {
    node.style.backgroundImage = '';
  }
}

function applyNode(node) {
  const url = plateUrl(node.dataset.plate);
  if (!url || node.dataset.plateOn === url) return;
  node.dataset.plateOn = url;
  if (node.tagName === 'IMG') { node.src = url; node.style.visibility = ''; }
  else node.style.backgroundImage = 'url("' + url + '")';
}

function wanted(kind, light) {
  return !kind || kind === light;
}

export function setPlate(node, url, kind) {
  node.dataset.plate = url;
  node.dataset.plateLight = kind || '';
  if (wanted(kind, plateKind()) && unitReady(node)) applyNode(node);
  else if (node.tagName === 'IMG' && !node.getAttribute('src')) node.style.visibility = 'hidden'; // Chrome outlines an image that has no source yet
  return node;
}

export function holdImage(img, url, kind, anchor, onload) {
  if (onload) img.addEventListener('load', onload);
  held.push({ img, url, kind: kind || '', anchor });
  if (wanted(kind, plateKind()) && unitReady(anchor)) img.src = plateUrl(url);
  return img;
}

/** Resolves once the unit that holds this node stands on the rack: for images a module fetches by itself. */
export function onShelf(node) {
  return unitReady(node) ? Promise.resolve() : new Promise(done => waiting.push({ node, done }));
}

/** Opens a part marked data-plates-wait and fetches its plates. */
export function fetchPlates(part) {
  if (!part.hasAttribute('data-plates-wait')) return;
  part.removeAttribute('data-plates-wait');
  releasePlates();
}

export function armLight(mode) {
  const html = document.documentElement;
  if (mode === 'library') html.dataset.platesNight = '1';
  else html.dataset.platesDay = '1';
  const light = mode === 'library' ? 'night' : 'day';
  for (const img of document.querySelectorAll('img[data-plate]')) {
    if (img.closest('#bay') || !unitReady(img)) continue;
    if (!img.dataset.plateLight || img.dataset.plateLight === light) applyNode(img);
  }
  releasePlates(light);
}

const unitOff = unit => !!(unit && (unit.hidden || unit.style.display === 'none'));

/** Phone canvases follow the pixels actually on screen. Hidden units drop to 1×1 until they return to the rack. */
export function fitPlateCanvas(canvas, logicalW, logicalH) {
  if (!phone()) {
    if (canvas.width !== logicalW || canvas.height !== logicalH) { canvas.width = logicalW; canvas.height = logicalH; }
    return 1;
  }
  const unit = unitOf(canvas);
  const box = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const k = unitOff(unit) || !box.width ? 0 : Math.min(1, box.width * dpr / logicalW);
  const w = k ? Math.max(1, Math.round(logicalW * k)) : 1;
  const h = k ? Math.max(1, Math.round(logicalH * k)) : 1;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  if (g && k) g.setTransform(canvas.width / logicalW, 0, 0, canvas.height / logicalH, 0, 0);
  return k || 1;
}

/** Device-pixel ratio for a canvas sized from clientWidth. Phone uses the scaled on-screen box. */
export function phoneDeviceRatio(canvas) {
  if (!phone()) return window.devicePixelRatio || 1;
  const unit = unitOf(canvas);
  const box = canvas.getBoundingClientRect();
  if (unitOff(unit) || !box.width || !canvas.clientWidth) return 0;
  return box.width / canvas.clientWidth * Math.min(3, window.devicePixelRatio || 1);
}

function parkHiddenCanvases() {
  if (!phone()) return;
  const visit = root => {
    root.querySelectorAll('canvas').forEach(canvas => {
      if (unitOff(unitOf(canvas)) && (canvas.width > 1 || canvas.height > 1)) { canvas.width = 1; canvas.height = 1; }
    });
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) visit(el.shadowRoot); });
  };
  visit(document);
}

export function releasePlates(light = plateKind()) {
  const visit = root => {
    root.querySelectorAll('[data-plate]').forEach(node => {
      if (node.closest && node.closest('#bay')) return;
      if (wanted(node.dataset.plateLight, light) && unitReady(node)) applyNode(node);
      else if (phone()) dropNode(node);
    });
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) visit(el.shadowRoot); });
  };
  visit(document);
  parkHiddenCanvases();
  for (const item of held) {
    const ready = wanted(item.kind, light) && unitReady(item.anchor);
    if (ready) {
      if (!item.img.getAttribute('src')) item.img.src = plateUrl(item.url);
    } else if (phone() && item.img.getAttribute('src')) {
      item.img.removeAttribute('src');
    }
  }
  for (let i = waiting.length; i--;) if (unitReady(waiting[i].node)) waiting.splice(i, 1)[0].done();
}

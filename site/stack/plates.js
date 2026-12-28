// Photographed plates load for the light on screen. A stacked unit waits until it is on the rack.
const held = [], waiting = [];

export const plateKind = () => document.documentElement.dataset.light === 'library' ? 'night' : 'day';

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
  if (document.documentElement.dataset.layout === 'mobile' && (node?.closest?.('#grille') || node?.closest?.('.wood-brand') || node?.classList?.contains('wood-brand'))) return false;
  const unit = unitOf(node);
  if (!unit) return true;
  return !unit.hidden && unit.style.display !== 'none';
}

function applyNode(node) {
  const url = node.dataset.plate;
  if (!url || node.dataset.plateOn === url) return;
  node.dataset.plateOn = url;
  if (node.tagName === 'IMG') {
    node.src = url;
    node.style.visibility = '';
    if (node.decode) node.decode().catch(() => {});
  } else node.style.backgroundImage = 'url("' + url + '")';
}

function belongsTo(host, node) {
  if (!host || !node) return false;
  if (host === node || host.contains(node)) return true;
  const root = node.getRootNode?.();
  const owner = root && root.host;
  return !!(owner && (owner === host || host.contains(owner)));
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
  if (wanted(kind, plateKind()) && unitReady(anchor)) img.src = url;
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

export function releasePlates(light = plateKind(), warmHost = null) {
  const allow = node => {
    if (node?.closest?.('[data-plates-wait]')) return false;
    // Warming a hidden unit fetches its chassis plates without putting it on the rack.
    if (warmHost && belongsTo(warmHost, node) && unitOf(node) === warmHost) return true;
    return unitReady(node);
  };
  const visit = root => {
    root.querySelectorAll('[data-plate]').forEach(node => {
      if (node.closest && node.closest('#bay')) return;
      if (wanted(node.dataset.plateLight, light) && allow(node)) applyNode(node);
    });
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) visit(el.shadowRoot); });
  };
  if (warmHost) visit(warmHost);
  else visit(document);
  for (const item of held) {
    if (item.img.src) continue;
    if (!wanted(item.kind, light)) continue;
    if (unitReady(item.anchor) || (warmHost && belongsTo(warmHost, item.anchor))) item.img.src = item.url;
  }
  if (warmHost) return; // onShelf waiters stay parked until the unit is actually stacked
  for (let i = waiting.length; i--;) if (unitReady(waiting[i].node)) waiting.splice(i, 1)[0].done();
}

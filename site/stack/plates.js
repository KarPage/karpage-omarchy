// Photographed plates load for the light on screen. A stacked unit waits until it is on the rack.
const held = [];

export const plateKind = () => document.documentElement.dataset.light === 'library' ? 'night' : 'day';

function unitOf(node) {
  if (!node) return null;
  const root = node.getRootNode?.();
  const host = root && root.host ? root.host : node;
  return host.closest ? host.closest('.deck-unit,#unit,#sl-seat,#ta-foot') : null;
}

function unitReady(node) {
  if (node && node.isConnected === false) return false;
  // the room photograph has the VT-M5 in it; the bare shelf is only needed once another unit is the base
  const vtBase = document.documentElement.dataset.vtBase !== '0';
  if (node?.classList?.contains('photo')) return vtBase;
  if (node?.classList?.contains('shelf-empty')) return !vtBase;
  const unit = unitOf(node);
  if (!unit) return true;
  return !unit.hidden && unit.style.display !== 'none';
}

function applyNode(node) {
  const url = node.dataset.plate;
  if (!url || node.dataset.plateOn === url) return;
  node.dataset.plateOn = url;
  if (node.tagName === 'IMG') node.src = url;
  else node.style.backgroundImage = 'url("' + url + '")';
}

function wanted(kind, light) {
  return !kind || kind === light;
}

export function setPlate(node, url, kind) {
  node.dataset.plate = url;
  node.dataset.plateLight = kind || '';
  if (wanted(kind, plateKind()) && unitReady(node)) applyNode(node);
  return node;
}

export function holdImage(img, url, kind, anchor, onload) {
  if (onload) img.addEventListener('load', onload);
  held.push({ img, url, kind: kind || '', anchor });
  if (wanted(kind, plateKind()) && unitReady(anchor)) img.src = url;
  return img;
}

export function armLight(mode) {
  const html = document.documentElement;
  if (mode === 'library') html.dataset.platesNight = '1';
  else html.dataset.platesDay = '1';
  const light = mode === 'library' ? 'night' : 'day';
  for (const img of document.querySelectorAll('img[data-plate]')) {
    if (img.closest('#bay') || !unitReady(img)) continue;
    if (!img.dataset.plateLight || img.dataset.plateLight === light) img.src = img.dataset.plate;
  }
  releasePlates(light);
}

export function releasePlates(light = plateKind()) {
  const visit = root => {
    root.querySelectorAll('[data-plate]').forEach(node => {
      if (node.closest && node.closest('#bay')) return;
      if (wanted(node.dataset.plateLight, light) && unitReady(node)) applyNode(node);
    });
    root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) visit(el.shadowRoot); });
  };
  visit(document);
  for (const item of held) {
    if (item.img.src) continue;
    if (wanted(item.kind, light) && unitReady(item.anchor)) item.img.src = item.url;
  }
}

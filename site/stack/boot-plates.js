const html = document.documentElement;
const kind = html.dataset.light === 'library' ? 'night' : 'day';
const offShelf = html.dataset.vtBase === '0' ? '.photo' : '.shelf-empty';
const phone = html.dataset.layout === 'mobile';
const phonePlate = url => {
  if (!phone || !url || url.indexOf('/plate/phone/') !== -1) return url;
  // Boot images that ship a phone variant. Small furniture stays on the master.
  if (!/\/plate\/(?:day|night|shelf-empty-(?:day|night)|credenza-(?:day|night)|plaque-(?:day|night))\.webp$/.test(url)) return url;
  return url.replace('/plate/', '/plate/phone/');
};
for (const img of document.querySelectorAll('img[data-plate]')) {
  if (img.closest('#bay,#unit') || img.matches(offShelf)) continue;
  if (phone && img.closest('#grille, .wood-brand')) continue;
  if (!img.dataset.plateLight || img.dataset.plateLight === kind) img.src = phonePlate(img.dataset.plate);
}

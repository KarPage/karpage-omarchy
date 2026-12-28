const html = document.documentElement;
const kind = html.dataset.light === 'library' ? 'night' : 'day';
const offShelf = html.dataset.vtBase === '0' ? '.photo' : '.shelf-empty';
const phone = html.dataset.layout === 'mobile';
for (const img of document.querySelectorAll('img[data-plate]')) {
  if (img.closest('#bay,#unit') || img.matches(offShelf)) continue;
  if (phone && img.closest('#grille, .wood-brand')) continue;
  if (!img.dataset.plateLight || img.dataset.plateLight === kind) img.src = img.dataset.plate;
}

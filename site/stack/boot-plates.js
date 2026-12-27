const kind = document.documentElement.dataset.light === 'library' ? 'night' : 'day';
const offShelf = document.documentElement.dataset.vtBase === '0' ? '.photo' : '.shelf-empty';
for (const img of document.querySelectorAll('img[data-plate]')) {
  if (img.closest('#bay,#unit') || img.matches(offShelf)) continue;
  if (!img.dataset.plateLight || img.dataset.plateLight === kind) img.src = img.dataset.plate;
}

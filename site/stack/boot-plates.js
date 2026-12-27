const kind = document.documentElement.dataset.light === 'library' ? 'night' : 'day';
for (const img of document.querySelectorAll('img[data-plate]')) {
  if (img.closest('#bay')) continue;
  if (!img.dataset.plateLight || img.dataset.plateLight === kind) img.src = img.dataset.plate;
}

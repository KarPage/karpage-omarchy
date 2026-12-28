// Seat the phone stage as soon as it exists, so the first paint is already the mobile frame.
(function () {
  const html = document.documentElement;
  if (html.dataset.layout !== 'mobile') return;
  const stage = document.getElementById('stage');
  if (!stage) return;
  const scale = html.style.getPropertyValue('--phone-scale') || '1';
  const tx = html.style.getPropertyValue('--phone-tx') || '0px';
  const ty = html.style.getPropertyValue('--phone-ty') || '0px';
  stage.style.transform = 'translate(' + tx + ',' + ty + ') scale(' + scale + ')';
})();

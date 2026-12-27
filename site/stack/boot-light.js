try {
  if (sessionStorage.getItem('worldtvLight') === 'library') {
    document.documentElement.dataset.light = 'library';
    document.documentElement.dataset.platesNight = '1';
  } else {
    document.documentElement.dataset.platesDay = '1';
  }
} catch {
  document.documentElement.dataset.platesDay = '1';
}

try {
  const order = JSON.parse(localStorage.getItem('kpstack-order-v3'));
  document.documentElement.dataset.vtBase = !Array.isArray(order) || order[0] === 'vt-m5' ? '1' : '0';
} catch {
  document.documentElement.dataset.vtBase = '1';
}

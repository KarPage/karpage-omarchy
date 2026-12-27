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

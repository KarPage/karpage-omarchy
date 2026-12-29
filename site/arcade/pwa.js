if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/arcade/sw.js", { scope: "/arcade/" }).catch(function () {});
  });
}

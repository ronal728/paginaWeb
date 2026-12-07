// Apply the saved theme before first paint. Only a local preference is stored.
(() => {
  let theme = "dark";
  try { if (localStorage.getItem("ronal-theme") === "light") theme = "light"; } catch {}
  document.documentElement.dataset.theme = theme;
})();

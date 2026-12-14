// Aplica el tema guardado antes del primer renderizado para evitar parpadeos.
(() => {
  let theme = "dark";

  // Si el almacenamiento local no está disponible, se conserva el tema oscuro.
  try {
    if (localStorage.getItem("ronal-theme") === "light") theme = "light";
  } catch {}

  // El atributo data-theme permite que CSS seleccione la apariencia.
  document.documentElement.dataset.theme = theme;
})();

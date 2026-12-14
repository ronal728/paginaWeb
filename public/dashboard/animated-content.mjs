// Native interpretation of React Bits Animated Content (no React, CDN or paid dependency).
// https://reactbits.dev/c/animations/animated-content
// Escalona la aparición de elementos y ajusta tiempos en pantallas compactas.
export function entranceTiming(index, compact) {
  return {
    duration: compact ? 550 : 720,
    delay: Math.min(Math.max(index, 0), 5) * (compact ? 45 : 65),
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    fill: "backwards",
  };
}

// Gestiona animaciones y respeta la preferencia de movimiento reducido.
export function createAnimatedContent(win) {
  const preference = win.matchMedia("(prefers-reduced-motion: reduce)");
  const compact = win.matchMedia("(max-width: 900px)");
  let observer = null;
  const running = new Map();
  const waiting = new Map();

  // Desconecta el observador y cancela animaciones pendientes.
  function cancel() {
    observer?.disconnect();
    observer = null;
    waiting.clear();
    for (const animation of running.values()) animation.cancel();
    running.clear();
  }

  // No anima elementos con el foco activo para proteger la navegación por teclado.
  function play(element, index) {
    if (
      preference.matches ||
      typeof element.animate !== "function" ||
      element.contains(win.document.activeElement)
    )
      return;
    const distance = compact.matches ? 20 : 34;
    const animation = element.animate(
      [
        { opacity: 0.15, transform: `translateY(${distance}px) scale(0.985)` },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ],
      entranceTiming(index, compact.matches)
    );
    running.set(element, animation);
    animation.finished.then(
      () => {
        if (running.get(element) === animation) running.delete(element);
      },
      () => {
        if (running.get(element) === animation) running.delete(element);
      }
    );
  }

  // Activa las animaciones cuando los elementos entran en la zona visible.
  function show(elements) {
    cancel();
    if (preference.matches) return;
    const visible = Array.from(elements);
    if (!win.IntersectionObserver) {
      visible.forEach(play);
      return;
    }
    observer = new win.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || !waiting.has(entry.target)) continue;
          const index = waiting.get(entry.target);
          waiting.delete(entry.target);
          observer?.unobserve(entry.target);
          play(entry.target, index);
        }
      },
      { threshold: 0.1 }
    );
    visible.forEach((element, index) => {
      waiting.set(element, index);
      observer.observe(element);
    });
  }

  const onPreference = () => {
    if (preference.matches) cancel();
  };
  if (preference.addEventListener) preference.addEventListener("change", onPreference);
  else preference.addListener?.(onPreference);

  // Never leave keyboard focus in moving/fading content.
  win.document.addEventListener("focusin", (event) => {
    for (const [element, animation] of running) {
      if (element.contains(event.target)) {
        animation.cancel();
        running.delete(element);
      }
    }
  });
  return { show, cancel };
}

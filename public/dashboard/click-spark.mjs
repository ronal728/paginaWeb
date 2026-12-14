// Native Click Spark adaptation for CyberDefense Center.
// Reference: https://reactbits.dev/c/animations/click-spark
export const SPARK_COUNT = 8;
export const SPARK_DURATION = 400;
// Calcula la geometría y opacidad de cada destello a partir del progreso.
export function sparkSegments(progress, count = SPARK_COUNT) {
  const p = Math.min(1, Math.max(0, progress));
  const eased = p * (2 - p);
  const radius = 25 * eased;
  const length = 10 * (1 - eased);
  return Array.from({ length: count }, (_, i) => {
    const angle = (i * 2 * Math.PI) / count;
    const x = Math.cos(angle),
      y = Math.sin(angle);
    return {
      x1: x * radius,
      y1: y * radius,
      x2: x * (radius + length),
      y2: y * (radius + length),
      opacity: 1 - p,
    };
  });
}

// Crea una capa de dibujo decorativa sin alterar los controles del dashboard.
export function installClickSpark(win) {
  const doc = win.document;
  const reduced = win.matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = doc.createElement("canvas");
  canvas.className = "click-spark-layer";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  doc.body.append(canvas);
  let bursts = [],
    frame = 0,
    width = 0,
    height = 0;
  // Ajusta el lienzo a la pantalla y limita su densidad de píxeles.
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(win.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  function clear() {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    bursts = [];
    ctx.clearRect(0, 0, width, height);
  }
  // Elimina partículas vencidas y solicita otro cuadro solo si quedan destellos.
  function draw(now) {
    frame = 0;
    ctx.clearRect(0, 0, width, height);
    bursts = bursts.filter((b) => now - b.start < SPARK_DURATION);
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    for (const b of bursts) {
      ctx.strokeStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 5;
      for (const s of sparkSegments((now - b.start) / SPARK_DURATION)) {
        ctx.globalAlpha = s.opacity;
        ctx.beginPath();
        ctx.moveTo(b.x + s.x1, b.y + s.y1);
        ctx.lineTo(b.x + s.x2, b.y + s.y2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    if (bursts.length) frame = win.requestAnimationFrame(draw);
  }
  // Solo procesa clics reales de puntero y respeta la accesibilidad.
  function onClick(event) {
    // Native click covers mouse and taps without duplicating touch events.
    // Ignore keyboard activation, synthetic clicks and reduced-motion settings.
    if (reduced.matches || !event.isTrusted || event.detail === 0 || event.button !== 0) return;
    if (!width || !height) resize();
    const color = doc.documentElement.dataset.theme === "light" ? "#16834d" : "#63ffb5";
    bursts.push({ x: event.clientX, y: event.clientY, start: win.performance.now(), color });
    if (bursts.length > 12) bursts.shift();
    if (!frame) frame = win.requestAnimationFrame(draw);
  }
  resize();
  win.addEventListener(
    "resize",
    () => {
      clear();
      resize();
    },
    { passive: true }
  );
  doc.addEventListener("click", onClick, { capture: true, passive: true });
  doc.addEventListener("visibilitychange", () => {
    if (doc.hidden) clear();
  });
  if (reduced.addEventListener) reduced.addEventListener("change", clear);
  else reduced.addListener?.(clear);
}

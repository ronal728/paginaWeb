// Mediciones observadas en el navegador; no equivalen a vigilancia continua.
// Live measurements, not simulation. No cookies, visitor IDs or personal telemetry.
export const summarize = (rows) => ({
  total: rows.length,
  ok: rows.filter((r) => r.ok).length,
  availability: rows.length ? (100 * rows.filter((r) => r.ok).length) / rows.length : null,
});
export async function probe(fetcher, url, clock = () => performance.now()) {
  const t = clock();
  try {
    const r = await fetcher(url, {
      method: "HEAD",
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(8000),
    });
    return { ok: r.ok, status: r.status, ms: Math.max(0, Math.round(clock() - t)) };
  } catch {
    return { ok: false, status: null, ms: null };
  }
}
export function installLiveMonitoring(win) {
  const doc = win.document,
    $ = (id) => doc.getElementById(id);
  const panel = $("live-monitor"),
    history = [];
  let busy = false,
    timer = null;
  if (!panel) return;
  const time = () => new Date().toLocaleTimeString("es-CO", { timeZone: "America/Bogota" });
  function chart() {
    const root = $("live-chart");
    root.replaceChildren();
    if (!history.length) return;
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 600 180");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Latencia HTTP real de las últimas comprobaciones");
    const values = history.filter((r) => r.ok && Number.isFinite(r.ms)),
      max = Math.max(100, ...values.map((r) => r.ms)) * 1.15;
    const node = (tag, a) => {
      const e = doc.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
      svg.append(e);
      return e;
    };
    for (let i = 0; i <= 3; i++) {
      const y = 15 + i * 45;
      node("line", {
        x1: 48,
        y1: y,
        x2: 580,
        y2: y,
        stroke: "currentColor",
        "stroke-opacity": 0.15,
      });
      node("text", {
        x: 42,
        y: y + 4,
        "text-anchor": "end",
        fill: "currentColor",
        "font-size": 11,
      }).textContent = Math.round(max * (1 - i / 3));
    }
    let last = null;
    history.forEach((r, i) => {
      const x = 48 + (i * 532) / Math.max(1, history.length - 1);
      if (r.ok && Number.isFinite(r.ms)) {
        const y = 150 - (r.ms / max) * 135;
        if (last)
          node("line", {
            x1: last.x,
            y1: last.y,
            x2: x,
            y2: y,
            stroke: "#34e88d",
            "stroke-width": 2,
          });
        node("circle", { cx: x, cy: y, r: 3, fill: "#34e88d" });
        last = { x, y };
      } else {
        node("circle", { cx: x, cy: 150, r: 4, fill: "#ff656b" });
        last = null;
      }
    });
    node("text", { x: 48, y: 174, fill: "currentColor", "font-size": 11 }).textContent =
      history[0].time;
    node("text", {
      x: 580,
      y: 174,
      "text-anchor": "end",
      fill: "currentColor",
      "font-size": 11,
    }).textContent = history.at(-1).time;
    root.append(svg);
  }
  async function firewall() {
    const status = $("live-firewall-state"),
      list = $("live-actions");
    list.replaceChildren();
    $("live-denied").textContent = "—";
    $("live-attacks").textContent = "—";
    try {
      const r = await win.fetch("/api/monitoring", {
        credentials: "same-origin",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      const data = await r.json();
      if (!r.ok) {
        status.textContent =
          data.status === "not_configured"
            ? "API privada pendiente de credencial. Consulta Vercel para eventos reales."
            : "Fuente de firewall no disponible.";
        return;
      }
      if (data.source !== "Vercel Firewall") throw Error("invalid source");
      if (Number.isSafeInteger(data.attackReports) && data.attackReports >= 0)
        $("live-attacks").textContent = String(data.attackReports);
      if (data.actions && Number.isSafeInteger(data.actions.deny)) {
        $("live-denied").textContent = (data.partial ? "≥" : "") + data.actions.deny;
        for (const [k, label] of [
          ["deny", "Denegadas"],
          ["challenge", "Desafíos"],
          ["log", "Registradas"],
          ["other", "Otras"],
        ]) {
          const p = doc.createElement("p");
          p.textContent = label + ": " + (data.partial ? "≥" : "") + data.actions[k];
          list.append(p);
        }
      }
      status.textContent =
        "Vercel Firewall · " +
        new Date(data.checkedAt).toLocaleString("es-CO") +
        " · " +
        (data.partial ? "muestra parcial" : "consulta completada") +
        (data.actions === null ? " · acciones no disponibles" : "") +
        (data.attackReports === null ? " · informes no disponibles" : "");
    } catch {
      status.textContent = "Fuente de firewall no disponible. No se muestran valores inventados.";
    }
  }
  async function refresh() {
    if (busy || panel.hidden || doc.hidden) return;
    busy = true;
    $("live-refresh").disabled = true;
    try {
      const p = await probe(win.fetch.bind(win), "/");
      history.push({ ...p, time: time() });
      if (history.length > 60) history.shift();
      const s = summarize(history);
      $("live-latency").textContent = p.ms === null ? "—" : p.ms + " ms";
      $("live-availability").textContent = s.availability.toFixed(1) + "%";
      $("live-status").textContent = p.ok
        ? "Accesible · HTTP " + p.status
        : p.status === null
          ? "Sin respuesta desde este navegador"
          : "Respuesta HTTP " + p.status;
      $("live-samples").textContent =
        s.ok + "/" + s.total + " comprobaciones recientes · no es disponibilidad 24/7";
      $("live-updated").textContent = "Última comprobación: " + time() + " · " + win.location.host;
      chart();
      await firewall();
    } finally {
      busy = false;
      $("live-refresh").disabled = false;
    }
  }
  function sync() {
    if (timer !== null) {
      win.clearInterval(timer);
      timer = null;
    }
    if (!panel.hidden && !doc.hidden) {
      refresh();
      timer = win.setInterval(refresh, 60000);
    }
  }
  $("live-refresh").addEventListener("click", refresh);
  doc.addEventListener("visibilitychange", sync);
  new win.MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  sync();
}

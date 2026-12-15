// Controlador del dashboard: navegación, laboratorio y utilidades.
import { baseline, traffic, statistics, anomalies, events, findings } from "./model.mjs";
import { createAnimatedContent } from "./animated-content.mjs";
import { installClickSpark } from "./click-spark.mjs";
import { installIntegrityVerifier } from "./integrity.mjs";
import { installConverter } from "./converter.mjs";
import { installLiveMonitoring } from "./live-monitor.mjs";
const reveal = createAnimatedContent(window);
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const svgEl = (tag, attrs = {}) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};
let samples = [...traffic],
  threshold = 3,
  view = "live-monitor",
  risk = 12;
const stats = statistics(baseline);
const currentAnomalies = () => anomalies(samples, baseline, threshold);
// Cambia el módulo visible y actualiza el estado de navegación.
function navigate(next) {
  if (!document.querySelector('section[data-panel][id="' + next + '"]')) return;
  view = next;
  for (const p of document.querySelectorAll("[data-panel]")) p.hidden = p.id !== next;
  for (const b of document.querySelectorAll("[data-view]"))
    b.setAttribute("aria-current", b.dataset.view === next ? "page" : "false");
  if (next === "firewall") renderEvents();
  if (next === "anomalies") renderAnomalyList();
  if (next === "assets") renderAssets();
  reveal.show($(next).querySelectorAll(".panel"));
}
for (const b of document.querySelectorAll("[data-view]"))
  b.addEventListener("click", () => navigate(b.dataset.view));
for (const b of document.querySelectorAll("[data-go]"))
  b.addEventListener("click", () => navigate(b.dataset.go));
// Representa las métricas de demostración, no los datos reales del firewall.
function renderMetrics() {
  $("m-critical").textContent = events.filter((e) => e.severity === "Crítica").length;
  $("m-blocked").textContent = events.filter((e) => e.action === "Bloqueada").length;
  $("m-risk").textContent = risk + "/25";
  $("m-availability").textContent = "99.9%";
}
function renderEvents() {
  const query = $("search").value.trim().toLocaleLowerCase("es");
  const severity = $("severity").value;
  const filtered = events.filter(
    (e) =>
      Object.values(e).join(" ").toLocaleLowerCase("es").includes(query) &&
      (severity === "Todas" || e.severity === severity)
  );
  for (const [id, rows] of [
    ["firewall-mini", filtered.slice(0, 5)],
    ["firewall-full", filtered],
  ]) {
    const body = $(id);
    body.replaceChildren();
    for (const e of rows) {
      const tr = el("tr"),
        sev = el("td");
      sev.append(
        el(
          "i",
          undefined,
          "dot " +
            (e.severity === "Crítica" ? "critical" : e.severity === "Alta" ? "high" : "medium")
        ),
        document.createTextNode(e.severity)
      );
      tr.append(sev);
      tr.append(el("td", e.ip), el("td", e.rule));
      const action = el("td");
      action.append(el("span", e.action, "tag"));
      tr.append(action, el("td", e.time));
      body.append(tr);
    }
    if (!rows.length) {
      const tr = el("tr"),
        td = el("td", "Sin coincidencias.", "empty");
      td.colSpan = 5;
      tr.append(td);
      body.append(tr);
    }
  }
}
$("search").addEventListener("input", () => {
  if (view !== "overview" && view !== "firewall" && view !== "live-monitor") navigate("firewall");
  if (view === "live-monitor") return;
  renderEvents();
});
$("severity").addEventListener("change", renderEvents);
// Dibuja muestras y anomalías del modelo estadístico.
function renderChart() {
  const hits = currentAnomalies(),
    set = new Map(hits.map((a) => [a.i, a]));
  const w = 720,
    h = 250,
    left = 45,
    right = 18,
    top = 22,
    bottom = 36;
  const max = Math.ceil(Math.max(...samples, stats.mean + 3 * stats.sigma) / 25) * 25 + 25;
  const x = (i) => left + (i * (w - left - right)) / Math.max(1, samples.length - 1);
  const y = (v) => h - bottom - (v / max) * (h - bottom - top);
  const s = svgEl("svg", {
    viewBox: "0 0 " + w + " " + h,
    role: "img",
    "aria-label": "Tráfico simulado: " + hits.length + " anomalías",
  });
  const title = svgEl("title");
  title.textContent = "Gráfico de solicitudes por minuto. " + hits.length + " anomalías.";
  s.append(title);
  const defs = svgEl("defs"),
    grad = svgEl("linearGradient", { id: "chart-fill", x1: "0", y1: "0", x2: "0", y2: "1" });
  grad.append(
    svgEl("stop", { offset: "0%", "stop-color": "#2de98b", "stop-opacity": ".45" }),
    svgEl("stop", { offset: "100%", "stop-color": "#2de98b", "stop-opacity": "0" })
  );
  defs.append(grad);
  s.append(defs);
  s.append(
    svgEl("rect", {
      x: left,
      y: y(stats.mean + 3 * stats.sigma),
      width: w - left - right,
      height: y(Math.max(0, stats.mean - 3 * stats.sigma)) - y(stats.mean + 3 * stats.sigma),
      fill: "#29be7a",
      "fill-opacity": ".13",
    })
  );
  for (let i = 0; i <= 4; i++) {
    const v = (max * i) / 4,
      yy = y(v);
    s.append(
      svgEl("line", {
        x1: left,
        y1: yy,
        x2: w - right,
        y2: yy,
        stroke: "currentColor",
        "stroke-opacity": ".15",
      })
    );
    const t = svgEl("text", {
      x: left - 7,
      y: yy + 4,
      fill: "currentColor",
      "font-size": 11,
      "text-anchor": "end",
    });
    t.textContent = Math.round(v);
    s.append(t);
  }
  for (let i = 0; i < 7; i++) {
    const xx = left + (i * (w - left - right)) / 6;
    s.append(
      svgEl("line", {
        x1: xx,
        y1: top,
        x2: xx,
        y2: h - bottom,
        stroke: "currentColor",
        "stroke-opacity": ".1",
      })
    );
    const t = svgEl("text", {
      x: xx,
      y: h - 12,
      fill: "currentColor",
      "font-size": 11,
      "text-anchor": "middle",
    });
    t.textContent = String(i * 4).padStart(2, "0") + ":00";
    s.append(t);
  }
  s.append(
    svgEl("line", {
      x1: left,
      y1: y(stats.mean),
      x2: w - right,
      y2: y(stats.mean),
      stroke: "#37c68a",
      "stroke-dasharray": "5 5",
      "stroke-width": 1.5,
    })
  );
  const path = samples.map((v, i) => (i ? "L" : "M") + x(i) + " " + y(v)).join(" ");
  s.append(
    svgEl("path", {
      d:
        path +
        " L" +
        x(samples.length - 1) +
        " " +
        (h - bottom) +
        " L" +
        left +
        " " +
        (h - bottom) +
        " Z",
      fill: "url(#chart-fill)",
    }),
    svgEl("path", {
      d: path,
      fill: "none",
      stroke: "#34e88d",
      "stroke-width": 2.5,
      "stroke-linejoin": "round",
    })
  );
  for (const [i, a] of set) {
    const dot = svgEl("circle", {
      cx: x(i),
      cy: y(a.value),
      r: 5,
      fill: "#ff656b",
      stroke: "#fff",
      "stroke-width": 1.4,
    });
    const hint = svgEl("title");
    hint.textContent = "Z = " + a.z.toFixed(2);
    dot.append(hint);
    s.append(dot);
    const label = svgEl("text", {
      x: x(i),
      y: Math.max(12, y(a.value) - 10),
      fill: "#ff777c",
      "font-size": 11,
      "text-anchor": "middle",
    });
    label.textContent = "Z " + a.z.toFixed(1);
    s.append(label);
  }
  $("chart").replaceChildren(s);
  $("anomaly-summary").textContent =
    hits.length + " anomalías · μ " + stats.mean.toFixed(1) + " · σ " + stats.sigma.toFixed(1);
  renderAnomalyList();
}
function renderAnomalyList() {
  const list = $("anomaly-list");
  list.replaceChildren();
  const hits = currentAnomalies();
  if (!hits.length) list.append(el("p", "No hay muestras fuera del umbral seleccionado."));
  for (const a of hits) {
    const row = el("div", undefined, "alert");
    row.append(
      el("b", "Muestra " + (a.i + 1) + " · " + a.value + " solicitudes/min"),
      el("small", "Puntuación Z: " + a.z.toFixed(2) + " · Umbral: " + threshold)
    );
    list.append(row);
  }
}
$("threshold").addEventListener("change", () => {
  threshold = Number($("threshold").value);
  renderChart();
});
$("simulate").addEventListener("click", () => {
  if (samples.length >= traffic.length + 5) {
    $("anomaly-summary").textContent = "Máximo de 5 simulaciones; restablece para continuar.";
    return;
  }
  samples.push(Math.round(stats.mean + (threshold + 2) * stats.sigma));
  renderChart();
});
$("reset").addEventListener("click", () => {
  samples = [...traffic];
  threshold = 3;
  $("threshold").value = "3";
  renderChart();
});
function renderVulnerabilities() {
  const total = findings.reduce((n, a) => n + a.count, 0),
    svg = svgEl("svg", { viewBox: "0 0 120 120", "aria-hidden": "true" }),
    length = 2 * Math.PI * 47;
  let offset = 0;
  svg.append(
    svgEl("circle", { cx: 60, cy: 60, r: 47, fill: "none", stroke: "#365749", "stroke-width": 15 })
  );
  for (const a of findings) {
    if (a.count) {
      const arc = (a.count / total) * length;
      svg.append(
        svgEl("circle", {
          cx: 60,
          cy: 60,
          r: 47,
          fill: "none",
          stroke: a.color,
          "stroke-width": 15,
          "stroke-dasharray": arc + " " + (length - arc),
          "stroke-dashoffset": -offset,
          transform: "rotate(-90 60 60)",
        })
      );
      offset += arc;
    }
  }
  $("donut").replaceChildren(svg, el("strong", String(total)));
  for (const id of ["vuln-legend", "vuln-full"]) {
    const box = $(id);
    box.replaceChildren();
    for (const a of findings) {
      const row = el("div", undefined, "legend-row");
      row.append(el("span", a.label), el("strong", String(a.count)));
      box.append(row);
    }
  }
}
for (let impact = 5; impact >= 1; impact--)
  for (let probability = 1; probability <= 5; probability++) {
    const score = impact * probability,
      level = score >= 20 ? 5 : score >= 12 ? 4 : score >= 6 ? 3 : score >= 3 ? 2 : 1;
    const b = el("button", String(score), "r" + level);
    b.type = "button";
    b.setAttribute(
      "aria-label",
      "Probabilidad " + probability + ", impacto " + impact + ", riesgo " + score
    );
    b.addEventListener("click", () => {
      risk = score;
      $("risk-detail").textContent = "P " + probability + " × I " + impact + " = " + score + "/25";
      renderMetrics();
    });
    $("risk-grid").append(b);
  }
installIntegrityVerifier(document, crypto);
for (const e of events.slice(0, 3)) {
  const a = el("div", undefined, "alert");
  a.append(el("b", e.rule), el("small", e.severity + " · " + e.time));
  $("alerts").append(a);
}
let assets = [
    { id: 1, name: "Servidor RHEL (ejemplo)", type: "Servidor" },
    { id: 2, name: "Router de laboratorio", type: "Red" },
    { id: 3, name: "Estación de pruebas", type: "Estación" },
  ],
  nextId = 4,
  editing = null;
function resetAssetForm() {
  editing = null;
  $("asset-form").reset();
  $("asset-save").textContent = "Agregar";
  $("asset-cancel").hidden = true;
}
// Actualiza la vista del inventario de laboratorio.
function renderAssets() {
  const list = $("asset-list");
  list.replaceChildren();
  for (const a of assets) {
    const row = el("div", undefined, "asset-row"),
      name = el("span");
    name.append(el("b", a.name), el("small", a.type + " · ID " + a.id));
    const edit = el("button", "Editar"),
      remove = el("button", "Eliminar");
    edit.type = remove.type = "button";
    edit.addEventListener("click", () => {
      editing = a.id;
      $("asset-name").value = a.name;
      $("asset-type").value = a.type;
      $("asset-save").textContent = "Guardar";
      $("asset-cancel").hidden = false;
      $("asset-name").focus();
    });
    remove.addEventListener("click", () => {
      assets = assets.filter((x) => x.id !== a.id);
      if (editing === a.id) resetAssetForm();
      renderAssets();
    });
    row.append(name, edit, remove);
    list.append(row);
  }
  if (!assets.length) list.append(el("p", "Sin activos. Agrega uno para continuar."));
}
$("asset-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("asset-name").value.trim();
  if (!name) return;
  const type = $("asset-type").value;
  if (editing === null) assets.push({ id: nextId++, name, type });
  else assets = assets.map((a) => (a.id === editing ? { ...a, name, type } : a));
  resetAssetForm();
  renderAssets();
});
$("asset-cancel").addEventListener("click", resetAssetForm);
$("export").addEventListener("click", () => {
  const report = {
    mode: "simulado",
    baseline,
    samples,
    threshold,
    statistics: stats,
    anomalies: currentAnomalies(),
    events,
    assets,
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2)], { type: "application/json" })
  );
  const a = el("a");
  a.href = url;
  a.download = "cyberdefense-demo.json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("theme").textContent = theme === "dark" ? "☀" : "☾";
}
try {
  applyTheme(localStorage.getItem("ronal-theme") === "light" ? "light" : "dark");
} catch {
  applyTheme("dark");
}
function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  try {
    localStorage.setItem("ronal-theme", next);
  } catch {}
}
$("theme").addEventListener("click", toggleTheme);
$("theme-settings").addEventListener("click", toggleTheme);
renderMetrics();
renderEvents();
renderChart();
renderVulnerabilities();
renderAssets();
reveal.show(document.querySelectorAll(".top, .notice, #live-monitor .panel"));

installClickSpark(window);

installConverter(window);

installLiveMonitoring(window);

$("logout")?.addEventListener("click", async () => {
  const button = $("logout");
  button.disabled = true;
  try {
    const r = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      redirect: "manual",
      cache: "no-store",
    });
    if (r.type === "opaqueredirect" || r.status === 303) {
      location.replace("/acceso/index.html");
      return;
    }
    throw Error("logout");
  } catch {
    $("logout-status").textContent = "No se pudo cerrar la sesión. Intenta nuevamente.";
    button.disabled = false;
  }
});

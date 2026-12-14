// Datos ficticios reproducibles: no utiliza tráfico, IP ni credenciales reales.
export const baseline = [92, 105, 98, 110, 96, 102, 91, 108, 100, 95, 104, 99];
export const traffic = [
  101, 96, 109, 95, 103, 98, 114, 100, 108, 97, 102, 95, 123, 99, 96, 110, 102, 97, 151, 103, 98,
  107, 100, 93, 104, 111, 96, 102, 168, 104, 100, 97, 108, 102, 94, 106,
];

// Calcula la media y la desviación estándar poblacional de una muestra válida.
export function statistics(values) {
  if (!Array.isArray(values) || values.length < 2 || values.some((v) => !Number.isFinite(v)))
    throw new TypeError("Muestra no válida");
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const sigma = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
  return { mean, sigma };
}

// Una desviación estándar igual a cero impide calcular la puntuación Z.
export function zScore(value, stats) {
  return stats.sigma > 0 ? (value - stats.mean) / stats.sigma : null;
}

// Selecciona las muestras cuya desviación absoluta alcanza el umbral indicado.
export function anomalies(samples, reference, threshold = 3) {
  if (!Number.isFinite(threshold) || threshold <= 0) throw new RangeError("Umbral no válido");
  const stats = statistics(reference);
  return samples
    .map((value, i) => ({ i, value, z: zScore(value, stats) }))
    .filter((x) => x.z !== null && Math.abs(x.z) >= threshold);
}

// Eventos de demostración con direcciones reservadas para documentación.
export const events = [
  {
    severity: "Crítica",
    ip: "192.0.2.21",
    rule: "Escaneo de puertos",
    action: "Bloqueada",
    time: "14:36",
  },
  {
    severity: "Alta",
    ip: "198.51.100.42",
    rule: "Fuerza bruta SSH",
    action: "Bloqueada",
    time: "14:28",
  },
  {
    severity: "Media",
    ip: "203.0.113.14",
    rule: "Recurso restringido",
    action: "Denegada",
    time: "14:14",
  },
  {
    severity: "Alta",
    ip: "192.0.2.83",
    rule: "Inyección SQL",
    action: "Bloqueada",
    time: "14:09",
  },
  {
    severity: "Media",
    ip: "198.51.100.17",
    rule: "Tráfico anómalo",
    action: "Registrada",
    time: "13:58",
  },
];

// Distribución ilustrativa de hallazgos, no resultados de un escaneo real.
export const findings = [
  { label: "Críticas", count: 0, color: "#ef5964" },
  { label: "Altas", count: 0, color: "#ff9c51" },
  { label: "Medias", count: 2, color: "#f3cc57" },
  { label: "Bajas", count: 4, color: "#42d98f" },
];

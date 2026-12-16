"use strict";
// Fixed, aggregate-only read API. Never accepts URLs, project IDs, or credentials from clients.
const PROJECT = "prj_d4PmH3YQfM3C8sTYLXwRJ2DDebmW";
const TEAM = "team_Tcnhqlj4RgZCRH3zXbBW22CZ";
const HOST = "paginawebportafolio.vercel.app";
const ENDPOINT = "https://api.vercel.com/v1/security/firewall/";
const validCount = (v) => Number.isSafeInteger(v) && v >= 0;
// Consulta únicamente rutas fijas de la API de Vercel.
async function getJson(path, params, token, fetcher) {
  const u = new URL(ENDPOINT + path);
  for (const [k, v] of Object.entries({ projectId: PROJECT, teamId: TEAM, ...params }))
    u.searchParams.set(k, String(v));
  const r = await fetcher(u, {
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(6500),
  });
  if (!r.ok) throw Error("upstream unavailable");
  return r.json();
}
// Obtiene estadísticas agregadas y distingue respuestas parciales.
async function aggregate(token, fetcher = fetch, now = Date.now()) {
  const result = {
    source: "Vercel Firewall",
    checkedAt: new Date(now).toISOString(),
    windowMinutes: 60,
    attackReports: null,
    actions: null,
    partial: false,
  };
  const attack = getJson("attack-status", {}, token, fetcher)
    .then((v) => {
      if (Array.isArray(v?.anomalies)) result.attackReports = v.anomalies.length;
    })
    .catch(() => {});
  const actions = (async () => {
    const totals = { deny: 0, challenge: 0, log: 0, other: 0 };
    let cursor,
      complete = false;
    for (let page = 0; page < 3; page++) {
      const v = await getJson(
        "events",
        {
          hosts: HOST,
          startTimestamp: now - 3600000,
          endTimestamp: now,
          limit: 100,
          ...(cursor ? { cursor } : {}),
        },
        token,
        fetcher
      );
      if (!Array.isArray(v?.actions) || !v.pagination || v.actions.length > 100)
        throw Error("unexpected response");
      for (const a of v.actions) {
        if (!validCount(a.count)) throw Error("unexpected count");
        const k = Object.hasOwn(totals, a.action) && a.action !== "other" ? a.action : "other";
        totals[k] += a.count;
        if (!validCount(totals[k])) throw Error("count overflow");
      }
      if (!v.pagination.next && !v.pagination.hasMore) {
        complete = true;
        break;
      }
      if (
        typeof v.pagination.next !== "string" ||
        v.pagination.next.length > 2048 ||
        v.pagination.next === cursor
      )
        throw Error("unexpected pagination");
      cursor = v.pagination.next;
    }
    result.actions = totals;
    result.partial = !complete;
  })().catch(() => {});
  await Promise.all([attack, actions]);
  return result;
}
// Consulta alertas abiertas del repositorio fijo; no devuelve detalles ni credenciales.
async function dependencyAlerts(token, fetcher = fetch, now = Date.now()) {
  const url = "https://api.github.com/repos/ronal728/paginaWeb/dependabot/alerts?state=open&per_page=100";
  const response = await fetcher(url, {
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    redirect: "error",
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) throw Error("source unavailable");
  const alerts = await response.json();
  if (!Array.isArray(alerts) || alerts.length > 100) throw Error("invalid alerts");
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const alert of alerts) {
    const severity = alert?.security_vulnerability?.severity;
    if (alert.state !== "open" || !Object.hasOwn(counts, severity)) throw Error("invalid alert");
    counts[severity]++;
  }
  return {
    source: "GitHub Dependabot",
    checkedAt: new Date(now).toISOString(),
    counts,
    partial: alerts.length === 100 || /rel="next"/.test(response.headers.get("link") || ""),
  };
}
// Verifica la autorización administrativa antes de consultar la fuente externa.
async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  const { config, session, adminValid } = require("../lib/dashboard-users.cjs");
  const cfg = config();
  if (!adminValid(req.headers.cookie || "", cfg))
    return res
      .status(session(req.headers.cookie || "", cfg) ? 403 : 401)
      .json({ status: "access_denied" });
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ status: "method_not_allowed" });
  }
  // La fuente de dependencias tiene una credencial separada y solo de lectura.
  if (new URL(req.url, "https://" + HOST).searchParams.get("source") === "dependabot") {
    const token = process.env.CYBERDEFENSE_DEPENDABOT_TOKEN;
    if (!token) return res.status(503).json({ status: "not_configured" });
    try {
      return res.status(200).json(await dependencyAlerts(token));
    } catch {
      return res.status(503).json({ status: "source_unavailable" });
    }
  }
  // Intentional opt-in: no privileged upstream data is read unless explicitly configured.
  const token = process.env.CYBERDEFENSE_MONITOR_TOKEN;
  if (!token) return res.status(503).json({ status: "not_configured" });
  const result = await aggregate(token);
  if (result.attackReports === null && result.actions === null)
    return res.status(503).json({ status: "source_unavailable" });
  res.setHeader("Cache-Control", "private, no-store");
  return res.status(200).json(result);
}
module.exports = handler;
module.exports.aggregate = aggregate;
module.exports.dependencyAlerts = dependencyAlerts;

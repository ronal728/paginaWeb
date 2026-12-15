"use strict";
const { createHmac, createHash, randomBytes, timingSafeEqual } = require("node:crypto");
const SESSION = "__Host-cd-session",
  STATE = "__Host-cd-oauth";
const OWNER = 204519372,
  TTL = 7200;
const b64 = (b) => Buffer.from(b).toString("base64url");
function config(env = process.env) {
  const {
    CYBERDEFENSE_AUTH_ORIGIN: origin,
    CYBERDEFENSE_GITHUB_CLIENT_ID: id,
    CYBERDEFENSE_GITHUB_CLIENT_SECRET: secret,
    CYBERDEFENSE_SESSION_KEY: key,
  } = env;
  if (!origin || !id || !secret || !/^[a-f0-9]{64}$/i.test(key || "")) return null;
  try {
    const u = new URL(origin);
    if (
      u.protocol !== "https:" ||
      u.origin !== origin ||
      u.username ||
      u.password ||
      !u.hostname.endsWith(".vercel.app")
    )
      return null;
  } catch {
    return null;
  }
  return { origin, id, secret, key, owner: OWNER };
}
// Firma el contenido de la sesión mediante HMAC-SHA256.
function mac(payload, cfg) {
  return createHmac("sha256", Buffer.from(cfg.key, "hex")).update(payload).digest();
}
function seal(data, cfg) {
  const payload = b64(JSON.stringify(data));
  return payload + "." + b64(mac(payload, cfg));
}
// Rechaza firmas, audiencias o vigencias que no correspondan.
function unseal(value, cfg, kind, now = Date.now()) {
  if (
    !cfg ||
    typeof value !== "string" ||
    value.length > 2048 ||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)
  )
    return null;
  try {
    const [p, s] = value.split(".");
    const sig = Buffer.from(s, "base64url"),
      expected = mac(p, cfg);
    if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) return null;
    const v = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    if (
      v.kind !== kind ||
      v.aud !== cfg.origin ||
      !Number.isSafeInteger(v.exp) ||
      v.exp <= Math.floor(now / 1000)
    )
      return null;
    return v;
  } catch {
    return null;
  }
}
// Extrae únicamente la cookie solicitada.
function cookieValue(header, name) {
  const values = (header || "")
    .split(";")
    .map((x) => x.trim())
    .filter((x) => x.startsWith(name + "="));
  return values.length === 1 ? values[0].slice(name.length + 1) : null;
}
function sessionValid(header, cfg, now = Date.now()) {
  const s = unseal(cookieValue(header, SESSION), cfg, "session", now);
  return Boolean(s && s.sub === cfg.owner);
}
function sessionToken(cfg, now = Date.now()) {
  return seal(
    {
      kind: "session",
      aud: cfg.origin,
      sub: cfg.owner,
      exp: Math.floor(now / 1000) + TTL,
      nonce: b64(randomBytes(16)),
    },
    cfg
  );
}
function beginOAuth(cfg, now = Date.now()) {
  const state = b64(randomBytes(32)),
    verifier = b64(randomBytes(32));
  const challenge = b64(createHash("sha256").update(verifier).digest());
  const cookie = seal(
    { kind: "oauth", aud: cfg.origin, state, verifier, exp: Math.floor(now / 1000) + 600 },
    cfg
  );
  const url = new URL("https://github.com/login/oauth/authorize");
  for (const [k, v] of Object.entries({
    client_id: cfg.id,
    redirect_uri: cfg.origin + "/api/auth/callback",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    scope: "",
    allow_signup: "false",
  }))
    url.searchParams.set(k, v);
  return { url: url.toString(), cookie };
}
// Restringe las cookies al origen HTTPS y evita el acceso desde JavaScript.
function cookie(name, value, maxAge) {
  return name + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + maxAge;
}
function protectedPath(path) {
  return (
    /^\/(?:dashboard|api\/monitoring)(?:\/|$)/i.test(path) ||
    /^\/api\/monitoring\.js(?:\/|$)/i.test(path)
  );
}
const headers = () =>
  new Headers({
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  });
function redirect(location, cookies = []) {
  const h = headers();
  h.set("Location", location);
  for (const c of cookies) h.append("Set-Cookie", c);
  return new Response(null, { status: 303, headers: h });
}
function deny(status = 401) {
  const h = headers();
  h.set("Content-Type", "application/json");
  return new Response(JSON.stringify({ error: "access_denied" }), { status, headers: h });
}
async function gate(request, { cfg = config(), fetcher = fetch, now = Date.now() } = {}) {
  const u = new URL(request.url),
    path = u.pathname,
    method = request.method,
    raw = request.headers.get("cookie") || "";
  const login = "/acceso/index.html",
    clear = cookie(STATE, "", 0);
  if (path === "/api/auth/start") {
    if (method !== "GET") return deny(405);
    if (!cfg || u.origin !== cfg.origin) return redirect(login + "?estado=configuracion");
    const a = beginOAuth(cfg, now);
    return redirect(a.url, [cookie(STATE, a.cookie, 600)]);
  }
  if (path === "/api/auth/callback") {
    if (method !== "GET") return deny(405);
    if (!cfg || u.origin !== cfg.origin) return redirect(login + "?estado=configuracion", [clear]);
    const flow = unseal(cookieValue(raw, STATE), cfg, "oauth", now);
    const code = u.searchParams.get("code"),
      state = u.searchParams.get("state");
    if (
      !flow ||
      typeof code !== "string" ||
      code.length > 512 ||
      !code ||
      !state ||
      state !== flow.state
    )
      return redirect(login + "?estado=sesion", [clear]);
    try {
      const exchange = await fetcher("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          client_id: cfg.id,
          client_secret: cfg.secret,
          code,
          code_verifier: flow.verifier,
          redirect_uri: cfg.origin + "/api/auth/callback",
        }),
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (!exchange.ok) throw Error("exchange");
      const result = await exchange.json();
      if (typeof result.access_token !== "string" || result.access_token.length > 2048)
        throw Error("token");
      const user = await fetcher("https://api.github.com/user", {
        headers: {
          Authorization: "Bearer " + result.access_token,
          Accept: "application/vnd.github+json",
          "User-Agent": "CyberDefense-Center",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (!user.ok) throw Error("identity");
      const profile = await user.json();
      if (profile.id !== cfg.owner) return redirect(login + "?estado=denegado", [clear]);
      return redirect("/dashboard/index.html", [
        clear,
        cookie(SESSION, sessionToken(cfg, now), TTL),
      ]);
    } catch {
      return redirect(login + "?estado=error", [clear]);
    }
  }
  if (path === "/api/auth/logout") {
    if (
      method !== "POST" ||
      !cfg ||
      u.origin !== cfg.origin ||
      request.headers.get("origin") !== cfg.origin
    )
      return deny(403);
    return redirect(login, [cookie(SESSION, "", 0), clear]);
  }
  if (path.startsWith("/api/auth/")) return deny(404);
  if (protectedPath(path)) {
    if (cfg && u.origin === cfg.origin && sessionValid(raw, cfg, now)) return null;
    if (path.startsWith("/api/")) return deny();
    if (method !== "GET" && method !== "HEAD") return deny();
    return redirect(login);
  }
  return null;
}

module.exports = {
  SESSION,
  STATE,
  config,
  seal,
  unseal,
  cookieValue,
  sessionValid,
  sessionToken,
  beginOAuth,
  cookie,
  protectedPath,
  gate,
};

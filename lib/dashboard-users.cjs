"use strict";
const { createHash, randomBytes } = require("node:crypto");
const { seal, unseal, cookie, cookieValue } = require("./dashboard-auth.cjs");
const SESSION = "__Host-cd-user",
  FLOW = "__Host-cd-flow",
  RECOVERY = "__Host-cd-recovery",
  LOGIN = "/acceso/index.html";
const uuid = (v) =>
  typeof v === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
// Valida la configuración del servidor; sin valores válidos no se concede acceso.
function config(env = process.env) {
  const origin = env.CYBERDEFENSE_AUTH_ORIGIN,
    url = env.CYBERDEFENSE_SUPABASE_URL,
    key = env.CYBERDEFENSE_SESSION_KEY,
    apiKey = env.CYBERDEFENSE_SUPABASE_PUBLISHABLE_KEY;
  if (
    !origin ||
    !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin) ||
    !url ||
    !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
    !/^[a-f0-9]{64}$/i.test(key || "") ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(apiKey || "")
  )
    return null;
  return {
    origin,
    url,
    key,
    apiKey,
    admin: uuid(env.CYBERDEFENSE_ADMIN_USER_ID) ? env.CYBERDEFENSE_ADMIN_USER_ID : null,
    registration: env.CYBERDEFENSE_REGISTRATION_ENABLED === "true",
    // Google se habilita de forma independiente y permanece cerrado por defecto.
    google: env.CYBERDEFENSE_GOOGLE_ENABLED === "true",
    googleTestUser: uuid(env.CYBERDEFENSE_GOOGLE_TEST_USER_ID)
      ? env.CYBERDEFENSE_GOOGLE_TEST_USER_ID
      : null,
  };
}
// Comprueba firma, audiencia, caducidad y formato de la identidad.
function session(header, cfg, now = Date.now()) {
  const v = unseal(cookieValue(header, SESSION), cfg, "cd-user", now);
  return v && uuid(v.sub) ? v : null;
}
function adminValid(header, cfg, now = Date.now()) {
  const s = session(header, cfg, now);
  return !!(s && cfg.admin && s.sub === cfg.admin);
}
// Solo emite una sesión local para una identidad confirmada por Supabase.
function issue(user, cfg, now) {
  if (
    !uuid(user?.id) ||
    !user.email_confirmed_at ||
    user.is_anonymous === true ||
    user.role !== "authenticated"
  )
    throw Error("unverified");
  const ttl = 600;
  return cookie(
    SESSION,
    seal(
      { kind: "cd-user", aud: cfg.origin, sub: user.id, exp: Math.floor(now / 1000) + ttl },
      cfg
    ),
    ttl
  );
}
const headers = () =>
  new Headers({
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  });
function json(status, data, cookies = []) {
  const h = headers();
  h.set("Content-Type", "application/json");
  for (const c of cookies) h.append("Set-Cookie", c);
  return new Response(JSON.stringify(data), { status, headers: h });
}
function redirect(path, cookies = []) {
  const h = headers();
  h.set("Location", path);
  for (const c of cookies) h.append("Set-Cookie", c);
  return new Response(null, { status: 303, headers: h });
}
// Limita el tamaño del cuerpo antes de interpretar el JSON.
async function body(request) {
  if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body)
    throw Error("body");
  const reader = request.body.getReader();
  let bytes = 0;
  const decoder = new TextDecoder();
  let out = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 8192) {
        await reader.cancel();
        throw Error("size");
      }
      out += decoder.decode(value, { stream: true });
    }
    return JSON.parse(out + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}
// Valida los datos de entrada sin registrar contraseñas.
function credentials(v, signup) {
  if (
    typeof v?.email !== "string" ||
    v.email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim()) ||
    typeof v.password !== "string" ||
    Buffer.byteLength(v.password, "utf8") > 72 ||
    v.password.length < (signup ? 12 : 1)
  )
    throw Error("invalid");
  const data = { email: v.email.trim(), password: v.password };
  if (signup) {
    for (const k of ["first_name", "last_name"]) {
      if (
        typeof v[k] !== "string" ||
        !v[k].trim() ||
        v[k].trim().length > 80 ||
        /[\u0000-\u001f]/.test(v[k])
      )
        throw Error("invalid");
    }
    if (v.consent !== true || v.terms !== true) throw Error("consent");
    data.data = { first_name: v.first_name.trim(), last_name: v.last_name.trim() };
  }
  return data;
}
// Pwned Passwords range lookup: only five hexadecimal characters leave this server.
// SHA-1 is used for lookup compatibility, never for password storage.
async function passwordExposed(password, fetcher = fetch) {
  const hash = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const r = await fetcher("https://api.pwnedpasswords.com/range/" + hash.slice(0, 5), {
    headers: { "Add-Padding": "true", "User-Agent": "CyberDefense-Center" },
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw Error("screen unavailable");
  const data = await r.text();
  if (data.length > 100000) throw Error("invalid screen");
  const rows = data.trim().split(/\r?\n/);
  if (rows.length < 1 || rows.some((row) => !/^[0-9A-F]{35}:\d+$/i.test(row)))
    throw Error("invalid screen");
  return rows.some(
    (row) => row.slice(0, 35).toUpperCase() === hash.slice(5) && Number(row.slice(36)) > 0
  );
}
// Vincula la confirmación o el acceso OAuth al navegador mediante PKCE.
function pkce(cfg, now, kind) {
  const verifier = randomBytes(32).toString("base64url"),
    challenge = createHash("sha256").update(verifier).digest("base64url"),
    ttl = kind === "signup" ? 86400 : kind === "recovery" ? 3600 : 600;
  return {
    challenge,
    cookie: cookie(
      FLOW,
      seal(
        {
          kind: "cd-flow",
          aud: cfg.origin,
          verifier,
          flow: kind,
          accepted: kind !== "recovery",
          exp: Math.floor(now / 1000) + ttl,
        },
        cfg
      ),
      ttl
    ),
  };
}
// Consulta exclusivamente el proveedor configurado, con límite de tiempo.
async function call(cfg, fetcher, path, data, access, method = data ? "POST" : "GET") {
  const h = { apikey: cfg.apiKey, Accept: "application/json", "Content-Type": "application/json" };
  if (access) h.Authorization = "Bearer " + access;
  const r = await fetcher(cfg.url + "/auth/v1/" + path, {
    method,
    headers: h,
    ...(data ? { body: JSON.stringify(data) } : {}),
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) {
    // Solo clasificar errores conocidos del cambio de contraseña; no exponer el cuerpo.
    if (method === "PUT" && path === "user" && (r.status === 400 || r.status === 422)) {
      const detail = await r.json().catch(() => null);
      if (detail?.error_code === "weak_password") throw Error("weak_password");
      if (detail?.error_code === "same_password") throw Error("same_password");
    }
    throw Error("provider");
  }
  return r.json();
}
// Comprueba la identidad y la constancia de consentimiento antes de entregar la sesión.
async function verifiedSession(cfg, fetcher, result, now, accepted = false, google = false) {
  if (typeof result?.access_token !== "string" || result.access_token.length > 8192)
    throw Error("token");
  const user = await call(cfg, fetcher, "user", null, result.access_token);
  // Durante el piloto, solo la identidad de prueba autorizada obtiene una sesión.
  if (google && (!cfg.google || user.id !== cfg.googleTestUser)) throw Error("unverified");
  const sessionCookie = issue(user, cfg, now);
  const endpoint = cfg.url + "/rest/v1/consent_receipts";
  const headers = {
    apikey: cfg.apiKey,
    Authorization: "Bearer " + result.access_token,
    Accept: "application/json",
  };
  const query = "?select=policy_version&policy_version=eq.1.0";
  const read = async () => {
    const r = await fetcher(endpoint + query, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw Error("consent read");
    const rows = await r.json();
    return Array.isArray(rows) && rows.some((x) => x.policy_version === "1.0");
  };
  if (!(await read())) {
    if (!accepted) throw Error("consent required");
    const r = await fetcher(endpoint, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ user_id: user.id }),
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok && r.status !== 409) throw Error("consent write");
    if (!(await read())) throw Error("consent missing");
  }
  return sessionCookie;
}
// Control de acceso del servidor: deniega rutas protegidas sin sesión válida.
async function gate(request, { cfg = config(), fetcher = fetch, now = Date.now() } = {}) {
  const u = new URL(request.url),
    p = u.pathname,
    method = request.method,
    raw = request.headers.get("cookie") || "";
  const auth = /^\/api\/auth(?:\/|$)/i.test(p),
    monitor = /^\/api\/monitoring(?:\.js)?(?:\/|$)/i.test(p),
    dashboard = /^\/dashboard(?:\/|$)/i.test(p);
  if (!auth && !monitor && !dashboard) return null;
  if (!cfg || u.origin !== cfg.origin) {
    if (auth && method === "POST") return json(503, { status: "not_configured" });
    if (monitor) return json(401, { status: "access_denied" });
    return redirect(LOGIN + (auth ? "?estado=configuracion" : ""));
  }
  if (p === "/api/auth/logout") {
    if (method !== "POST" || request.headers.get("origin") !== cfg.origin)
      return json(403, { status: "access_denied" });
    return redirect(LOGIN, [cookie(SESSION, "", 0), cookie(FLOW, "", 0), cookie(RECOVERY, "", 0)]);
  }
  // Solicitud de recuperación: respuesta uniforme y CAPTCHA validado por Supabase.
  if (p === "/api/auth/recover") {
    if (method !== "POST" || request.headers.get("origin") !== cfg.origin)
      return json(403, { status: "access_denied" });
    let input;
    try {
      input = await body(request);
      if (
        typeof input?.email !== "string" ||
        input.email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()) ||
        typeof input.captcha_token !== "string" ||
        !input.captcha_token ||
        input.captcha_token.length > 2048
      )
        throw Error("invalid");
    } catch {
      return json(400, { status: "invalid_input" });
    }
    const flow = pkce(cfg, now, "recovery");
    try {
      await call(
        cfg,
        fetcher,
        "recover?redirect_to=" + encodeURIComponent(cfg.origin + "/api/auth/callback"),
        {
          email: input.email.trim(),
          code_challenge: flow.challenge,
          code_challenge_method: "s256",
          gotrue_meta_security: { captcha_token: input.captcha_token },
        }
      );
    } catch {
      // No revelar si existe la cuenta ni detalles del proveedor.
    }
    return json(200, { status: "recovery_email" }, [flow.cookie, cookie(RECOVERY, "", 0)]);
  }
  // La cookie de recuperación solo autoriza el intercambio PKCE, nunca el dashboard.
  if (p === "/api/auth/reset") {
    if (method !== "POST" || request.headers.get("origin") !== cfg.origin)
      return json(403, { status: "access_denied" });
    const recovery = unseal(cookieValue(raw, RECOVERY), cfg, "cd-recovery", now);
    const clear = cookie(RECOVERY, "", 0);
    if (!recovery || typeof recovery.code !== "string" || typeof recovery.verifier !== "string")
      return json(401, { status: "recovery_expired" }, [clear]);
    let input;
    try {
      input = await body(request);
      if (
        typeof input?.password !== "string" ||
        input.password.length < 12 ||
        Buffer.byteLength(input.password, "utf8") > 72 ||
        input.password !== input.confirmation
      )
        throw Error("invalid");
    } catch {
      return json(400, { status: "invalid_input" });
    }
    // Validar la política antes de consumir el código PKCE de un solo uso.
    if (
      !/[a-z]/.test(input.password) ||
      !/[A-Z]/.test(input.password) ||
      !/[0-9]/.test(input.password) ||
      !/[!@#$%^&*()_+\-=\[\]{};'\\:"|<>?,./`~]/.test(input.password)
    )
      return json(400, { status: "weak_password" });
    try {
      if (await passwordExposed(input.password, fetcher))
        return json(400, { status: "compromised_password" });
    } catch {
      return json(503, { status: "password_check_unavailable" });
    }
    try {
      const result = await call(cfg, fetcher, "token?grant_type=pkce", {
        auth_code: recovery.code,
        code_verifier: recovery.verifier,
      });
      if (typeof result?.access_token !== "string" || result.access_token.length > 8192)
        throw Error("token");
      const user = await call(cfg, fetcher, "user", null, result.access_token);
      // No convertir cuentas exclusivamente Google en cuentas de contraseña.
      if (
        !uuid(user?.id) ||
        !user.email_confirmed_at ||
        user.role !== "authenticated" ||
        user.is_anonymous === true ||
        !Array.isArray(user.identities) ||
        !user.identities.some((identity) => identity.provider === "email")
      )
        throw Error("recovery_identity");
      await call(cfg, fetcher, "user", { password: input.password }, result.access_token, "PUT");
      return json(200, { status: "password_updated" }, [
        clear,
        cookie(FLOW, "", 0),
        cookie(SESSION, "", 0),
      ]);
    } catch (error) {
      // Tras intentar el intercambio, no reutilizar el código de un solo uso.
      const status =
        error.message === "weak_password"
          ? "recovery_weak_password"
          : error.message === "same_password"
            ? "recovery_same_password"
            : error.message === "recovery_identity"
              ? "recovery_identity"
              : "recovery_failed";
      return json(400, { status }, [clear]);
    }
  }
  if (p === "/api/auth/register" || p === "/api/auth/login") {
    if (method !== "POST" || request.headers.get("origin") !== cfg.origin)
      return json(403, { status: "access_denied" });
    const signup = p.endsWith("/register");
    if (signup && !cfg.registration) return json(503, { status: "registration_disabled" });
    let data, input;
    try {
      input = await body(request);
      data = credentials(input, signup);
      if (input.captcha_token !== undefined) {
        if (
          typeof input.captcha_token !== "string" ||
          input.captcha_token.length < 1 ||
          input.captcha_token.length > 2048
        )
          throw Error("captcha");
        data.gotrue_meta_security = { captcha_token: input.captcha_token };
      }
    } catch {
      return json(400, { status: "invalid_input" });
    }
    try {
      if (signup) {
        // Never proceed with a new account if screening is unavailable.
        try {
          if (await passwordExposed(data.password, fetcher))
            return json(400, { status: "compromised_password" });
        } catch {
          return json(503, { status: "password_check_unavailable" });
        }
        const flow = pkce(cfg, now, "signup");
        await call(
          cfg,
          fetcher,
          "signup?redirect_to=" + encodeURIComponent(cfg.origin + "/api/auth/callback"),
          { ...data, code_challenge: flow.challenge, code_challenge_method: "s256" }
        );
        // Never grant a session on registration; require email confirmation.
        return json(200, { status: "check_email" }, [flow.cookie]);
      }
      const r = await call(cfg, fetcher, "token?grant_type=password", data);
      return json(200, { status: "signed_in" }, [
        await verifiedSession(cfg, fetcher, r, now, input.consent === true && input.terms === true),
      ]);
    } catch {
      return json(400, { status: signup ? "registration_error" : "invalid_credentials" });
    }
  }
  if (p === "/api/auth/google" || p === "/api/auth/start") {
    if (method !== "POST" || request.headers.get("origin") !== cfg.origin)
      return json(403, { status: "access_denied" });
    if (!cfg.google || !cfg.googleTestUser) return json(503, { status: "google_disabled" });
    let v;
    try {
      v = await body(request);
    } catch {
      return json(400, { status: "invalid_input" });
    }
    if (v?.consent !== true || v?.terms !== true) return json(400, { status: "invalid_input" });
    const flow = pkce(cfg, now, "google"),
      target = new URL(cfg.url + "/auth/v1/authorize");
    for (const [k, v] of Object.entries({
      provider: "google",
      redirect_to: cfg.origin + "/api/auth/callback",
      code_challenge: flow.challenge,
      code_challenge_method: "s256",
    }))
      target.searchParams.set(k, v);
    return json(200, { status: "oauth_redirect", url: target.toString() }, [flow.cookie]);
  }
  if (p === "/api/auth/callback") {
    if (method !== "GET") return json(405, { status: "method_not_allowed" });
    const clear = cookie(FLOW, "", 0),
      flow = unseal(cookieValue(raw, FLOW), cfg, "cd-flow", now),
      code = u.searchParams.get("code");
    if (
      !flow ||
      !["google", "signup", "recovery"].includes(flow.flow) ||
      !code ||
      code.length > 512
    )
      return redirect(LOGIN + "?estado=sesion", [clear]);
    // La recuperación conserva el código y el verificador en una cookie HttpOnly
    // de corta duración. El código no se intercambia hasta validar la nueva contraseña.
    if (flow.flow === "recovery") {
      const ttl = Math.min(240, flow.exp - Math.floor(now / 1000));
      return redirect(LOGIN + "?estado=reset", [
        clear,
        cookie(
          RECOVERY,
          seal(
            {
              kind: "cd-recovery",
              aud: cfg.origin,
              code,
              verifier: flow.verifier,
              exp: Math.floor(now / 1000) + ttl,
            },
            cfg
          ),
          ttl
        ),
      ]);
    }
    // Vuelve a comprobar el permiso al regresar del proveedor externo.
    if (flow.flow === "google" && (!cfg.google || !cfg.googleTestUser))
      return redirect(LOGIN + "?estado=google_disabled", [clear]);
    try {
      const r = await call(cfg, fetcher, "token?grant_type=pkce", {
        auth_code: code,
        code_verifier: flow.verifier,
      });
      return redirect("/dashboard/index.html", [
        clear,
        await verifiedSession(cfg, fetcher, r, now, flow.accepted === true, flow.flow === "google"),
      ]);
    } catch {
      return redirect(LOGIN + "?estado=error", [clear]);
    }
  }
  if (auth) return json(404, { status: "not_found" });
  if (monitor)
    return adminValid(raw, cfg, now)
      ? null
      : json(session(raw, cfg, now) ? 403 : 401, { status: "access_denied" });
  if (dashboard) return session(raw, cfg, now) ? null : redirect(LOGIN);
  return null;
}
module.exports = { config, gate, session, adminValid, SESSION, passwordExposed };

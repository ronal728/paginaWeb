// Pruebas de autenticación Supabase y autorización con identidades ficticias.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import users from "../lib/dashboard-users.cjs";
import legacy from "../lib/dashboard-auth.cjs";
const admin = "12345678-1234-1234-1234-123456789012",
  member = "12345678-1234-1234-1234-123456789013";
const cfg = users.config({
  CYBERDEFENSE_AUTH_ORIGIN: "https://example.vercel.app",
  CYBERDEFENSE_SUPABASE_URL: "https://example.supabase.co",
  CYBERDEFENSE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
  CYBERDEFENSE_SESSION_KEY: "ab".repeat(32),
  CYBERDEFENSE_ADMIN_USER_ID: admin,
  CYBERDEFENSE_REGISTRATION_ENABLED: "true",
  CYBERDEFENSE_GOOGLE_ENABLED: "true",
  CYBERDEFENSE_GOOGLE_TEST_USER_ID: member,
});
const now = 1700000000000,
  req = (p, options = {}) => new Request(cfg.origin + p, options),
  post = (p, data) =>
    req(p, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: cfg.origin },
      body: JSON.stringify(data),
    });
const valid = {
  email: "test@example.com",
  password: "example-password",
  first_name: "Test",
  last_name: "User",
  consent: true,
  terms: true,
};
const signed = (id) =>
  users.SESSION +
  "=" +
  legacy.seal({ kind: "cd-user", aud: cfg.origin, sub: id, exp: now / 1000 + 600 }, cfg);
test("public pages stay public; private routes fail closed without configuration", async () => {
  assert.equal(await users.gate(req("/"), { cfg: null, now }), null);
  assert.equal((await users.gate(req("/dashboard/index.html"), { cfg: null, now })).status, 303);
  assert.equal(
    (await users.gate(post("/api/auth/register", valid), { cfg: null, now })).status,
    503
  );
});
test("registration validates origin, consent, password and enabled flag", async () => {
  const never = () => {
    throw Error("unexpected upstream");
  };
  assert.equal(
    (
      await users.gate(post("/api/auth/register", valid), {
        cfg: { ...cfg, registration: false },
        now,
        fetcher: never,
      })
    ).status,
    503
  );
  for (const v of [
    { ...valid, consent: false },
    { ...valid, terms: false },
    { ...valid, password: "short" },
    { ...valid, last_name: "" },
  ])
    assert.equal(
      (await users.gate(post("/api/auth/register", v), { cfg, now, fetcher: never })).status,
      400
    );
  assert.equal(
    (
      await users.gate(
        req("/api/auth/login", { method: "POST", headers: { Origin: "https://evil.example" } }),
        { cfg, now, fetcher: never }
      )
    ).status,
    403
  );
});
test("registration sends only validated profile data, does not issue a user session", async () => {
  const r = await users.gate(post("/api/auth/register", { ...valid, role: "admin" }), {
    cfg,
    now,
    fetcher: async (url, opts) => {
      if (url.startsWith("https://api.pwnedpasswords.com/range/"))
        return new Response("A".repeat(35) + ":0");
      assert.equal(new URL(url).pathname, "/auth/v1/signup");
      const data = JSON.parse(opts.body);
      assert.deepEqual(data.data, { first_name: "Test", last_name: "User" });
      assert.ok(data.code_challenge);
      assert.equal(data.role, undefined);
      return Response.json({ user: { id: member }, access_token: "unexpected-token" });
    },
  });
  assert.equal((await r.json()).status, "check_email");
  assert.doesNotMatch(r.headers.get("set-cookie"), /__Host-cd-user=/);
});
test("login verifies identity and email; only admin UUID may query telemetry", async () => {
  const mock = (confirmed) => async (url) =>
    Response.json(
      url.includes("/rest/v1/consent_receipts")
        ? [{ policy_version: "1.0" }]
        : url.endsWith("/user")
          ? {
              id: member,
              email_confirmed_at: confirmed ? "2026-01-01" : null,
              role: "authenticated",
              user_metadata: { role: "admin" },
            }
          : { access_token: "mock" }
    );
  assert.equal(
    (await users.gate(post("/api/auth/login", valid), { cfg, now, fetcher: mock(false) })).status,
    400
  );
  const r = await users.gate(post("/api/auth/login", valid), { cfg, now, fetcher: mock(true) });
  assert.equal((await r.json()).status, "signed_in");
  const h = r.headers.get("set-cookie").split(";")[0];
  assert.ok(users.session(h, cfg, now));
  assert.equal(users.adminValid(h, cfg, now), false);
  assert.equal(
    (await users.gate(req("/api/monitoring", { headers: { cookie: h } }), { cfg, now })).status,
    403
  );
  assert.equal(
    await users.gate(req("/api/monitoring", { headers: { cookie: signed(admin) } }), { cfg, now }),
    null
  );
  assert.equal(users.session(h, cfg, now + 600000), null);
});
// Verifica que los dos mecanismos se habiliten por separado y sin llamadas externas.
test("Google pilot is independent of email registration and fails closed", async () => {
  const input = { consent: true, terms: true };
  const closed = { ...cfg, registration: false };
  for (const config of [
    { ...closed, google: false },
    { ...closed, googleTestUser: null },
  ]) {
    const r = await users.gate(post("/api/auth/google", input), { cfg: config, now });
    assert.equal(r.status, 503);
    assert.equal((await r.json()).status, "google_disabled");
  }
  assert.equal(
    (await users.gate(post("/api/auth/google", input), { cfg: closed, now })).status,
    200
  );
  assert.equal(
    (await users.gate(post("/api/auth/register", valid), { cfg: closed, now })).status,
    503
  );
});
test("Google PKCE redirects to configured provider; callback requires original cookie", async () => {
  assert.equal(
    (await users.gate(post("/api/auth/google", { consent: false, terms: true }), { cfg, now }))
      .status,
    400
  );
  const r = await users.gate(post("/api/auth/google", { consent: true, terms: true }), {
    cfg,
    now,
  });
  const u = new URL((await r.json()).url);
  assert.equal(u.origin, cfg.url);
  assert.equal(u.searchParams.get("provider"), "google");
  assert.equal(u.searchParams.get("code_challenge_method"), "s256");
  const flow = r.headers.get("set-cookie").split(";")[0];
  assert.equal(
    (await users.gate(req("/api/auth/callback?code=test"), { cfg, now })).headers.get("location"),
    "/acceso/index.html?estado=sesion"
  );
  // Un permiso revocado o una identidad distinta nunca deben emitir sesión.
  const blocked = await users.gate(
    req("/api/auth/callback?code=test", { headers: { cookie: flow } }),
    { cfg: { ...cfg, google: false }, now }
  );
  assert.equal(blocked.headers.get("location"), "/acceso/index.html?estado=google_disabled");
  const wrong = await users.gate(
    req("/api/auth/callback?code=test", { headers: { cookie: flow } }),
    {
      cfg,
      now,
      fetcher: async (url) =>
        Response.json(
          url.endsWith("/user")
            ? { id: admin, role: "authenticated", email_confirmed_at: "2026-01-01" }
            : { access_token: "mock" }
        ),
    }
  );
  assert.equal(wrong.headers.get("location"), "/acceso/index.html?estado=error");
  assert.doesNotMatch(wrong.headers.get("set-cookie"), /__Host-cd-user=/);
  let stored = false;
  const cb = await users.gate(req("/api/auth/callback?code=test", { headers: { cookie: flow } }), {
    cfg,
    now,
    fetcher: async (url, opts) => {
      if (url.includes("/rest/v1/consent_receipts")) {
        if (opts.method === "POST") {
          assert.deepEqual(JSON.parse(opts.body), { user_id: member });
          stored = true;
          return new Response(null, { status: 201 });
        }
        return Response.json(stored ? [{ policy_version: "1.0" }] : []);
      }
      if (url.includes("grant_type=pkce")) {
        assert.ok(JSON.parse(opts.body).code_verifier);
        return Response.json({ access_token: "mock" });
      }
      return Response.json({ id: member, role: "authenticated", email_confirmed_at: "2026-01-01" });
    },
  });
  assert.equal(stored, true);
  assert.equal(cb.headers.get("location"), "/dashboard/index.html");
  assert.match(cb.headers.get("set-cookie"), /__Host-cd-user=/);
});

test("compromised passwords rejected without transmitting full hash or password", async () => {
  const hash = createHash("sha1").update(valid.password).digest("hex").toUpperCase();
  let calls = 0;
  const r = await users.gate(post("/api/auth/register", valid), {
    cfg,
    now,
    fetcher: async (url, options) => {
      calls++;
      assert.equal(url, "https://api.pwnedpasswords.com/range/" + hash.slice(0, 5));
      assert.equal(options.headers["Add-Padding"], "true");
      assert.equal(options.body, undefined);
      return new Response(hash.slice(5) + ":25");
    },
  });
  assert.equal(calls, 1);
  assert.equal(r.status, 400);
  assert.equal((await r.json()).status, "compromised_password");
  assert.equal(
    await users.passwordExposed(valid.password, async () => new Response(hash.slice(5) + ":0")),
    false
  );
});
test("registration fails closed when password screening fails; existing login unchanged", async () => {
  for (const reply of [
    () => new Response(null, { status: 503 }),
    () => new Response("malformed"),
  ]) {
    let calls = 0;
    const r = await users.gate(post("/api/auth/register", valid), {
      cfg,
      now,
      fetcher: async () => {
        calls++;
        return reply();
      },
    });
    assert.equal(calls, 1);
    assert.equal(r.status, 503);
    assert.equal((await r.json()).status, "password_check_unavailable");
  }
});

test("Turnstile token is forwarded to Supabase Auth and invalid input is rejected", async () => {
  const token = "mock-turnstile-token";
  let calls = 0;
  const mock = async (url, opts) => {
    calls++;
    if (url.includes("grant_type=password")) {
      const data = JSON.parse(opts.body);
      assert.deepEqual(data.gotrue_meta_security, { captcha_token: token });
      return Response.json({ access_token: "mock" });
    }
    if (url.includes("/rest/v1/consent_receipts"))
      return Response.json([{ policy_version: "1.0" }]);
    return Response.json({ id: member, email_confirmed_at: "2026-01-01", role: "authenticated" });
  };
  const response = await users.gate(post("/api/auth/login", { ...valid, captcha_token: token }), {
    cfg,
    now,
    fetcher: mock,
  });
  assert.equal(response.status, 200);
  assert.equal(calls, 3);
  const bad = await users.gate(
    post("/api/auth/login", { ...valid, captcha_token: "x".repeat(2049) }),
    {
      cfg,
      now,
      fetcher: () => {
        throw Error("unexpected provider call");
      },
    }
  );
  assert.equal(bad.status, 400);
});


// La recuperación exige CAPTCHA y PKCE y no otorga sesión local.
test("password recovery is generic and requires original browser", async () => {
  const payload = { email: valid.email, captcha_token: "mock-captcha" };
  const start = await users.gate(post("/api/auth/recover", payload), {
    cfg,
    now,
    fetcher: async (url, opts) => {
      assert.equal(new URL(url).pathname, "/auth/v1/recover");
      assert.equal(new URL(url).searchParams.get("redirect_to"), cfg.origin + "/api/auth/callback");
      const data = JSON.parse(opts.body);
      assert.equal(data.code_challenge_method, "s256");
      assert.ok(data.code_challenge);
      assert.equal(data.gotrue_meta_security.captcha_token, payload.captcha_token);
      return Response.json({});
    },
  });
  assert.equal((await start.json()).status, "recovery_email");
  const flow = start.headers.get("set-cookie").split(";")[0];
  const callback = await users.gate(
    req("/api/auth/callback?code=recovery-code", { headers: { cookie: flow } }),
    { cfg, now }
  );
  assert.equal(callback.headers.get("location"), "/acceso/index.html?estado=reset");
  const cookies = callback.headers.get("set-cookie");
  assert.doesNotMatch(cookies, /__Host-cd-user=/);
  assert.match(cookies, /__Host-cd-recovery=/);
  const recovery = cookies.match(/__Host-cd-recovery=[^;]+/)[0];
  assert.equal(users.session(recovery, cfg, now), null);
  const newPassword = "Example-Reset!42";
  const resetRequest = (cookie, password = newPassword) =>
    req("/api/auth/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: cfg.origin, Cookie: cookie },
      body: JSON.stringify({ password, confirmation: password }),
    });
  const noCalls = () => {
    throw Error("unexpected request");
  };
  assert.equal(
    (await users.gate(resetRequest(""), { cfg, now, fetcher: noCalls })).status,
    401
  );
  assert.equal(
    (await users.gate(resetRequest(recovery), { cfg, now: now + 241000, fetcher: noCalls }))
      .status,
    401
  );
  // Un rechazo local no consume el código ni consulta al proveedor.
  let unexpected = 0;
  const weak = await users.gate(resetRequest(recovery, "onlylowercase123"), {
    cfg,
    now,
    fetcher: async () => {
      unexpected++;
      throw Error("unexpected request");
    },
  });
  assert.equal((await weak.json()).status, "weak_password");
  assert.equal(unexpected, 0);
  assert.equal(weak.headers.get("set-cookie"), null);
  let updated = false;
  const reset = await users.gate(resetRequest(recovery), {
    cfg,
    now,
    fetcher: async (url, opts) => {
      if (url.startsWith("https://api.pwnedpasswords.com/range/"))
        return new Response("A".repeat(35) + ":0");
      if (url.includes("grant_type=pkce")) {
        assert.equal(JSON.parse(opts.body).auth_code, "recovery-code");
        assert.ok(JSON.parse(opts.body).code_verifier);
        return Response.json({ access_token: "mock-recovery-token" });
      }
      assert.equal(opts.headers.Authorization, "Bearer mock-recovery-token");
      if (opts.method === "PUT") {
        assert.equal(JSON.parse(opts.body).password, newPassword);
        updated = true;
        return Response.json({ id: member });
      }
      return Response.json({
        id: member,
        role: "authenticated",
        email_confirmed_at: "2026-01-01",
        identities: [{ provider: "email" }],
      });
    },
  });
  assert.equal(updated, true);
  assert.equal((await reset.json()).status, "password_updated");
  assert.match(reset.headers.get("set-cookie"), /__Host-cd-recovery=;/);
  assert.match(reset.headers.get("set-cookie"), /__Host-cd-user=;/);
  // El rechazo de Supabase se distingue de un enlace caducado.
  const providerRejected = await users.gate(resetRequest(recovery), {
    cfg,
    now,
    fetcher: async (url, opts) => {
      if (url.startsWith("https://api.pwnedpasswords.com/range/"))
        return new Response("A".repeat(35) + ":0");
      if (url.includes("grant_type=pkce")) return Response.json({ access_token: "mock" });
      if (opts.method === "PUT")
        return Response.json({ error_code: "weak_password" }, { status: 422 });
      return Response.json({
        id: member,
        role: "authenticated",
        email_confirmed_at: "2026-01-01",
        identities: [{ provider: "email" }],
      });
    },
  });
  assert.equal((await providerRejected.json()).status, "recovery_weak_password");
  assert.match(providerRejected.headers.get("set-cookie"), /__Host-cd-recovery=;/);
  const rejected = await users.gate(post("/api/auth/recover", payload), {
    cfg,
    now,
    fetcher: async () => new Response(null, { status: 400 }),
  });
  assert.equal((await rejected.json()).status, "recovery_email");
  const missing = await users.gate(post("/api/auth/recover", { email: valid.email }), {
    cfg,
    now,
    fetcher: noCalls,
  });
  assert.equal(missing.status, 400);
});

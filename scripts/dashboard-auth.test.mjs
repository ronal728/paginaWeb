// Pruebas de firma y del flujo de autenticación anterior.
import test from "node:test";
import assert from "node:assert/strict";
import {
  config,
  gate,
  sessionToken,
  sessionValid,
  beginOAuth,
  cookieValue,
  SESSION,
  STATE,
} from "../lib/dashboard-auth.mjs";
const cfg = config({
  CYBERDEFENSE_AUTH_ORIGIN: "https://example.vercel.app",
  CYBERDEFENSE_GITHUB_CLIENT_ID: "test-client",
  CYBERDEFENSE_GITHUB_CLIENT_SECRET: "test-secret",
  CYBERDEFENSE_SESSION_KEY: "ab".repeat(32),
});
const now = 1700000000000,
  origin = cfg.origin;
const request = (p, opts = {}) => new Request(origin + p, opts);
test("public portfolio and login are not protected", async () => {
  for (const p of ["/", "/index.html", "/acceso/index.html", "/assets/icon.svg"])
    assert.equal(await gate(request(p), { cfg, now }), null);
});
test("direct dashboard and asset access is denied without session, including missing config", async () => {
  for (const p of [
    "/dashboard",
    "/dashboard/",
    "/dashboard/index.html",
    "/dashboard/vendor/office/browser.js",
  ]) {
    const r = await gate(request(p), { cfg, now });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/acceso/index.html");
  }
  assert.equal((await gate(request("/api/monitoring"), { cfg, now })).status, 401);
  assert.equal((await gate(request("/dashboard/index.html"), { cfg: null, now })).status, 303);
});
test("signed session is bound to owner, origin and expiration; altered cookie rejected", async () => {
  const token = sessionToken(cfg, now),
    header = SESSION + "=" + token;
  assert.equal(sessionValid(header, cfg, now), true);
  assert.equal(sessionValid(header, cfg, now + 7200000), false);
  assert.equal(sessionValid(header, { ...cfg, origin: "https://other.vercel.app" }, now), false);
  assert.equal(sessionValid(header, { ...cfg, owner: 999 }, now), false);
  assert.equal(sessionValid(SESSION + "=x" + token, cfg, now), false);
  assert.equal(sessionValid(header + "; " + header, cfg, now), false);
  assert.equal(
    await gate(request("/dashboard/index.html", { headers: { cookie: header } }), { cfg, now }),
    null
  );
});
test("OAuth state and PKCE prevent forged callback; unauthorized account denied", async () => {
  const flow = beginOAuth(cfg, now),
    state = new URL(flow.url).searchParams.get("state");
  assert.equal(new URL(flow.url).searchParams.get("code_challenge_method"), "S256");
  assert.equal(
    (
      await gate(
        request("/api/auth/callback?code=test&state=wrong", {
          headers: { cookie: STATE + "=" + flow.cookie },
        }),
        {
          cfg,
          now,
          fetcher: () => {
            throw Error("must not fetch");
          },
        }
      )
    ).headers.get("location"),
    "/acceso/index.html?estado=sesion"
  );
  const callback = request("/api/auth/callback?code=test&state=" + state, {
    headers: { cookie: STATE + "=" + flow.cookie },
  });
  const mock = (id) => async (url, opts) => {
    if (url === "https://github.com/login/oauth/access_token") {
      assert.ok(opts.body.get("code_verifier"));
      return Response.json({ access_token: "mock-token" });
    }
    assert.equal(url, "https://api.github.com/user");
    return Response.json({ id });
  };
  assert.equal(
    (await gate(callback, { cfg, now, fetcher: mock(999) })).headers.get("location"),
    "/acceso/index.html?estado=denegado"
  );
  const valid = await gate(callback, { cfg, now, fetcher: mock(cfg.owner) });
  assert.equal(valid.headers.get("location"), "/dashboard/index.html");
  const cookies = valid.headers.getSetCookie();
  const session = cookies.find((c) => c.startsWith(SESSION + "="));
  assert.match(session, /Secure; HttpOnly; SameSite=Lax/);
  assert.equal(sessionValid(session.split(";")[0], cfg, now), true);
});
test("logout requires POST from configured origin and clears cookies", async () => {
  assert.equal((await gate(request("/api/auth/logout"), { cfg, now })).status, 403);
  assert.equal(
    (
      await gate(
        request("/api/auth/logout", {
          method: "POST",
          headers: { origin: "https://other.vercel.app" },
        }),
        { cfg, now }
      )
    ).status,
    403
  );
  const r = await gate(request("/api/auth/logout", { method: "POST", headers: { origin } }), {
    cfg,
    now,
  });
  assert.equal(r.status, 303);
  assert.match(r.headers.get("set-cookie"), /Max-Age=0/);
});

// Pruebas de disponibilidad y autorización del monitoreo.
import test from "node:test";
import assert from "node:assert/strict";
import { summarize, probe, observedRisk } from "../public/dashboard/live-monitor.mjs";
import handler from "../api/monitoring.js";
test("availability is observed and no samples are not 100%", () => {
  assert.equal(summarize([]).availability, null);
  assert.equal(summarize([{ ok: true }, { ok: false }]).availability, 50);
});
test("real HTTP failures are not successful or fabricated timing", async () => {
  let n = 0;
  const p = await probe(
    async (url, opts) => {
      assert.equal(url, "/");
      assert.equal(opts.method, "HEAD");
      return { ok: true, status: 200 };
    },
    "/",
    () => n++ * 20
  );
  assert.deepEqual(p, { ok: true, status: 200, ms: 20 });
  assert.deepEqual(
    await probe(async () => {
      throw Error("network");
    }, "/"),
    { ok: false, status: null, ms: null }
  );
});
test("firewall aggregate excludes private event fields and validates pagination", async () => {
  const calls = [];
  const result = await handler.aggregate(
    "fake-test-token",
    async (u, options) => {
      calls.push(u.toString());
      assert.equal(u.hostname, "api.vercel.com");
      assert.equal(options.headers.Authorization, "Bearer fake-test-token");
      if (u.pathname.endsWith("attack-status"))
        return { ok: true, json: async () => ({ anomalies: [{ ip: "192.0.2.1" }] }) };
      return {
        ok: true,
        json: async () => ({
          actions: [
            { action: "deny", count: 3, public_ip: "192.0.2.2", ruleName: "private" },
            { action: "log", count: 5 },
          ],
          pagination: { hasMore: false, next: null },
        }),
      };
    },
    1797272600000
  );
  assert.equal(result.attackReports, 1);
  assert.equal(result.actions.deny, 3);
  assert.equal(result.actions.log, 5);
  assert.equal(result.partial, false);
  assert.doesNotMatch(JSON.stringify(result), /192\.0\.2|private|fake-test-token/);
  assert.equal(calls.length, 2);
});
test("failed source reports null, never zero", async () => {
  const r = await handler.aggregate("test", async () => ({ ok: false }), 1797272600000);
  assert.equal(r.attackReports, null);
  assert.equal(r.actions, null);
});

test("risk requires observed samples and explicit impact", () => {
  assert.equal(observedRisk([], 5), null);
  assert.equal(observedRisk(Array(5).fill({ ok: true }), 0), null);
  assert.deepEqual(observedRisk(Array(5).fill({ ok: true }), 3), {
    failures: 0,
    probability: 1,
    impact: 3,
    score: 3,
  });
  assert.equal(observedRisk([{ ok: false }, ...Array(4).fill({ ok: true })], 4).score, 12);
});
test("Dependabot returns only open alert counts and labels incomplete coverage", async () => {
  const result = await handler.dependencyAlerts("test-token", async (url, options) => {
    assert.equal(new URL(url).hostname, "api.github.com");
    assert.equal(new URL(url).searchParams.get("state"), "open");
    assert.equal(options.headers.Authorization, "Bearer test-token");
    return Response.json(
      [{ state: "open", security_vulnerability: { severity: "high" }, secret: "hidden" }],
      { headers: { link: '<https://api.github.com/example>; rel="next"' } }
    );
  }, 1797272600000);
  assert.deepEqual(result.counts, { critical: 0, high: 1, medium: 0, low: 0 });
  assert.equal(result.partial, true);
  assert.doesNotMatch(JSON.stringify(result), /hidden|test-token/);
  await assert.rejects(handler.dependencyAlerts("test", async () => new Response(null, { status: 403 })));
});

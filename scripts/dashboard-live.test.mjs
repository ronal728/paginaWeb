// Pruebas de disponibilidad y autorización del monitoreo.
import test from "node:test";
import assert from "node:assert/strict";
import {
  summarize,
  probe,
  recentSamples,
  firewallMessage,
} from "../public/dashboard/live-monitor.mjs";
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

test("session history keeps only valid recent samples and at most 60 entries", () => {
  const now = 1797272600000;
  const valid = { ok: true, status: 200, ms: 50 };
  const rows = Array.from({ length: 65 }, (_, i) => ({ ...valid, at: now - i * 1000 }));
  rows.push({ ...valid, at: now - 3600001 }, { ...valid, at: now + 1 }, { at: now });
  const result = recentSamples(rows, now);
  assert.equal(result.length, 60);
  assert.equal(result.at(-1).at, now);
  assert.equal(result[0].at, now - 59000);
  assert.deepEqual(recentSamples(null, now), []);
});
test("firewall failures distinguish admin access, missing credentials and unavailable source", () => {
  assert.match(firewallMessage(401, "access_denied"), /Sesión vencida/);
  assert.match(firewallMessage(403, "access_denied"), /administrador/);
  assert.match(firewallMessage(503, "not_configured"), /credencial/);
  assert.match(firewallMessage(503, "source_unavailable"), /automáticamente/);
});

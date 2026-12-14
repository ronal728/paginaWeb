// Pruebas del modelo estadístico y de la detección reproducible de anomalías.
import test from "node:test";
import assert from "node:assert/strict";
import {
  statistics,
  zScore,
  anomalies,
  traffic,
  baseline,
  events,
} from "../public/dashboard/model.mjs";
test("media y desviación poblacional", () => {
  const s = statistics([2, 4]);
  assert.equal(s.mean, 3);
  assert.equal(s.sigma, 1);
  assert.equal(zScore(6, s), 3);
});
test("umbral bilateral y varianza cero", () => {
  assert.equal(anomalies([0, 6], [2, 4]).length, 2);
  assert.equal(zScore(5, statistics([2, 2])), null);
  assert.throws(() => anomalies([5], [1, 2], 0));
});
test("muestra reproducible", () => {
  assert.equal(anomalies(traffic, baseline).length, 3);
  assert.equal(events.filter((e) => e.action === "Bloqueada").length, 3);
});

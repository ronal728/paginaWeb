// Pruebas de simetría, expansión y desvanecimiento de los destellos.
import test from "node:test";
import assert from "node:assert/strict";
import { sparkSegments, SPARK_DURATION, SPARK_COUNT } from "../public/dashboard/click-spark.mjs";
test("eight symmetric radial sparks", () => {
  const segments = sparkSegments(0);
  assert.equal(segments.length, SPARK_COUNT);
  assert.equal(segments[0].x1, 0);
  assert.equal(segments[0].x2, 10);
  assert.ok(Math.abs(segments[4].x2 + 10) < 1e-9);
});
test("sparks expand and fade", () => {
  const mid = sparkSegments(0.5)[0];
  assert.equal(mid.opacity, 0.5);
  assert.ok(mid.x1 > 0 && mid.x2 > mid.x1);
  const end = sparkSegments(1)[0];
  assert.equal(end.x1, 25);
  assert.equal(end.x2, 25);
  assert.equal(end.opacity, 0);
  assert.equal(SPARK_DURATION, 400);
});
test("progress is clamped", () => {
  assert.deepEqual(sparkSegments(-1), sparkSegments(0));
  assert.deepEqual(sparkSegments(2), sparkSegments(1));
});

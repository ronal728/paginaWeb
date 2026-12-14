// Pruebas de duración, animación escalonada y accesibilidad de movimiento reducido.
import test from "node:test";
import assert from "node:assert/strict";
import { entranceTiming, createAnimatedContent } from "../public/dashboard/animated-content.mjs";

test("stagger is bounded, with shorter mobile timing", () => {
  assert.equal(entranceTiming(0, false).delay, 0);
  assert.equal(entranceTiming(9, false).delay, 325);
  assert.equal(entranceTiming(9, true).delay, 225);
  assert.ok(entranceTiming(1, true).duration < entranceTiming(1, false).duration);
});
function fixture(reduced = false) {
  let current,
    calls = 0,
    cancelled = 0;
  const media = { matches: reduced, addEventListener() {} };
  class Observer {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      current = this;
    }
    observe(t) {
      this.targets.push(t);
    }
    unobserve(t) {
      this.targets = this.targets.filter((x) => x !== t);
    }
    disconnect() {
      this.targets = [];
    }
    enter(t) {
      this.cb([{ isIntersecting: true, target: t }]);
    }
  }
  const win = {
    matchMedia: (q) => (q.includes("reduced") ? media : { matches: false }),
    document: { activeElement: null, addEventListener() {} },
    IntersectionObserver: Observer,
  };
  const target = {
    contains: () => false,
    animate() {
      calls++;
      return {
        finished: new Promise(() => {}),
        cancel() {
          cancelled++;
        },
      };
    },
  };
  return {
    controller: createAnimatedContent(win),
    target,
    observer: () => current,
    calls: () => calls,
    cancelled: () => cancelled,
  };
}
test("animates on intersection once and cancels when switching modules", () => {
  const f = fixture();
  f.controller.show([f.target]);
  assert.equal(f.calls(), 0);
  const observer = f.observer();
  observer.enter(f.target);
  observer.enter(f.target);
  assert.equal(f.calls(), 1);
  f.controller.show([f.target]);
  assert.equal(f.cancelled(), 1);
  f.observer().enter(f.target);
  assert.equal(f.calls(), 2);
});
test("reduced motion leaves content static", () => {
  const f = fixture(true);
  f.controller.show([f.target]);
  assert.equal(f.calls(), 0);
  assert.equal(f.observer(), undefined);
});

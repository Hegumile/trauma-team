import test from "node:test";
import assert from "node:assert/strict";
import { buildMission, CONTRACTS } from "../scripts/game.mjs";
import { NativeScene } from "../scripts/native.mjs";

function mission() {
  const stage = { pivot: {}, scale: {} };
  globalThis.window = { innerWidth: 1400, innerHeight: 900 };
  globalThis.canvas = {
    scene: { id: "mission" }, stage, ready: true, dimensions: { scale: { min: 0.1 } },
    pan({ x, y, scale }) {
      stage.pivot = { x, y };
      stage.scale.x = scale;
    }
  };
  const native = new NativeScene({});
  native.scene = canvas.scene;
  native.tactical = buildMission(CONTRACTS[2], 42, 0);
  native.fit(native.tactical, { immediate: true });
  return native;
}

test("La vue libre conserve les cases explorées et reste en place jusqu'à une action", () => {
  const native = mission();
  const t = native.tactical;
  const seen = [...t.seen];
  const initial = structuredClone(canvas.stage);
  native.browse(0, 0, 0.5);
  assert.ok(canvas.stage.scale.x < initial.scale.x);
  native.browse(120, -60);
  const manual = structuredClone(canvas.stage);
  native.fit(t);
  assert.deepEqual(canvas.stage, manual);
  assert.deepEqual(t.seen, seen);
  native.focusAction(t);
  assert.deepEqual(canvas.stage, initial);
});

test("Le défilement en diagonale s'arrête dès le retour au groupe", () => {
  const native = mission();
  const initial = structuredClone(canvas.stage);
  let next;
  globalThis.document = { hasFocus: () => true };
  globalThis.requestAnimationFrame = callback => { next = callback; return 1; };
  globalThis.cancelAnimationFrame = () => { next = null; };
  native.scrollAt(1049, 450);
  assert.equal(next, undefined, "Aucun défilement avant le panneau");
  native.scrollAt(1399, 899);
  next(performance.now() + 16);
  assert.ok(canvas.stage.pivot.x > initial.pivot.x);
  assert.ok(canvas.stage.pivot.y > initial.pivot.y);
  native.focusAction(native.tactical);
  assert.equal(next, null);
  assert.deepEqual(canvas.stage, initial);
  native.scrollAt(0, 62);
  native.scrollAt(400, 400);
  assert.equal(next, null);
});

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

test("Le zoom centre les deux personnages hors du panneau puis revient au groupe", async () => {
  const native = mission();
  const initial = structuredClone(canvas.stage);
  window.matchMedia = () => ({ matches: false });
  canvas.animatePan = async position => canvas.pan(position);
  const result = await native.frameAction(native.tactical, 1, 3, () => {
    const { pivot, scale } = canvas.stage;
    assert.ok(scale.x > initial.scale.x);
    assert.equal(700 + (2.5 * 96 - pivot.x) * scale.x, 525);
    assert.equal(native.browse(100, 0), false);
    return 42;
  });
  assert.equal(result, 42);
  assert.deepEqual(canvas.stage, initial);
  await assert.rejects(native.frameAction(native.tactical, 1, 3, () => { throw Error("tir"); }), /tir/);
  assert.deepEqual(canvas.stage, initial);
  assert.equal(native.camera.moving, false);
});

test("La réduction des animations conserve la vue pendant l’action", async () => {
  const native = mission();
  window.matchMedia = () => ({ matches: true });
  assert.equal(await native.frameAction(native.tactical, 1, 3, () => 42), 42);
});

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
  for (const [x, y, vx, vy] of [
    [54, 450, -150, 0], [1346, 450, 150, 0],
    [700, 116, 0, -150], [700, 846, 0, 150]
  ]) {
    native.scrollAt(x, y);
    assert.deepEqual(native.velocity, { x: vx, y: vy });
    native.scrollAt(72, 134);
    assert.equal(next, null);
  }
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

test("ZQSD : diagonales, touches opposées et arrêt", () => {
  const native = mission();
  let next;
  globalThis.requestAnimationFrame = fn => { next = fn; return 1; };
  globalThis.cancelAnimationFrame = () => { next = null; };
  native.cameraKey("z", true);
  native.cameraKey("q", true);
  native.scrollAt(700, 400);
  assert.ok(native.velocity.x < 0 && native.velocity.y < 0);
  assert.ok(Math.abs(Math.hypot(native.velocity.x, native.velocity.y) - 600) < 0.001);
  native.cameraKey("d", true);
  assert.deepEqual(native.velocity, { x: 0, y: -600 });
  native.cameraKey("s", true);
  assert.equal(next, null);
  native.cameraKey("q", false);
  assert.deepEqual(native.velocity, { x: 600, y: 0 });
  native.cameraKey("z", false);
  native.cameraKey("d", false);
  assert.deepEqual(native.velocity, { x: 0, y: 600 });
  native.cameraKey("s", false);
  assert.equal(next, null);
});

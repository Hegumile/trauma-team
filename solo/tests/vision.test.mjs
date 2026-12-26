import test from "node:test";
import assert from "node:assert/strict";
import { NativeScene } from "../scripts/native.mjs";
import { scout, visibleCells } from "../scripts/game.mjs";

async function travel(frames, reduced = false) {
  const agent = { id: "echo", pos: 5, hp: 10, vision: 1 };
  const t = {
    width: 5, height: 3, cells: Array(15).fill("."), team: [agent],
    enemies: [{ id: "guard", pos: 2, hp: 10, enemy: true }],
    client: 12, found: false, seen: [], log: []
  };
  scout(t);
  let tick;
  globalThis.document = { hidden: true };
  globalThis.window = { matchMedia: () => ({ matches: reduced }) };
  globalThis.requestAnimationFrame = fn => { tick = fn; };
  globalThis.cancelAnimationFrame = () => { tick = null; };
  const position = { x: 48, y: 144, clone() { return { ...this }; } };
  const tokens = ["echo", "guard", "client"].map(id => ({
    getFlag: () => id, hidden: id !== "echo", texture: {},
    object: { visible: true, mesh: { position } },
    async update() {}
  }));
  const snapshots = [];
  tokens[0].move = async () => {
    for (const x of frames) {
      position.x = x * 96 + 48;
      tick();
      snapshots.push([agent.pos, tokens[1].object.mesh.visible, tokens[2].object.mesh.visible]);
    }
    return true;
  };
  globalThis.canvas = { scene: { id: "test", tokens }, ready: true };
  const native = new NativeScene({ step() {} });
  native.scene = canvas.scene;
  let draws = 0;
  canvas.interface = {};
  native.actionGraphics = {
    parent: canvas.interface, clear() { return this; },
    lineStyle() { return this; }, beginFill() { return this; }, drawRect() { return this; }, endFill() { return this; }
  };
  native.graphics = {
    parent: canvas.interface, clear() { draws++; return this; },
    beginFill() { return this; }, drawRect() { return this; }, endFill() { return this; }
  };
  await native.move(t, agent, [6, 7, 8, 9]);
  return { t, snapshots, draws };
}

test("La vision suit les cases et masque de nouveau un ennemi hors de vue", async () => {
  const { snapshots, draws, t } = await travel([1, 2, 2.2, 3, 4]);
  assert.deepEqual(snapshots, [
    [6, false, false], [7, true, true], [7, true, true], [8, false, true], [9, false, true]
  ]);
  assert.equal(draws, 4);
  assert.ok(t.seen.includes(2) && !visibleCells(t).has(2));
  assert.equal(t.log.length, 1);
});

test("Les cases sautées par le rendu et le mode sans animation restent explorées", async () => {
  for (const reduced of [false, true]) {
    const { t } = await travel([4], reduced);
    assert.ok(t.seen.includes(2));
    assert.equal(t.found, true);
  }
});

globalThis.Hooks = { once() {} };
const { SoloGame } = await import("../scripts/main.mjs");

test("Les tirs ne sont pas sélectionnables hors combat ou sans ennemi visible", () => {
  const agent = { id: "echo", pos: 0, hp: 10, vision: 2, action: true, ammo: 5, rof: 1 };
  const enemy = { id: "guard", pos: 4, hp: 10, enemy: true };
  const t = { width: 5, height: 1, cells: Array(5).fill("."), team: [agent], enemies: [enemy], log: [], seen: [] };
  let renders = 0;
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t },
    selected: "echo",
    mode: "move",
    busy: false,
    root: { querySelector: () => null },
    render() { renders++; }
  });

  // Hors combat : même si l'ennemi est visible
  enemy.pos = 1;
  assert.equal(app.canFire(agent, false), false);
  assert.equal(app.canFire(agent, true), false);
  app.selectMode("shot");
  app.selectMode("aim");
  assert.equal(app.mode, "move");
  assert.equal(renders, 0);

  // En combat, mais ennemi hors de vue
  t.order = [{ id: "echo" }];
  t.turn = 0;
  enemy.pos = 4;
  assert.equal(app.canFire(agent, false), false);
  assert.equal(app.canFire(agent, true), false);
  app.selectMode("shot");
  assert.equal(app.mode, "move");

  // En combat, ennemi visible mais en fuite / neutralisé
  enemy.pos = 1;
  enemy.fled = true;
  assert.equal(app.canFire(agent, false), false);
  enemy.fled = false;
  enemy.hp = 0;
  assert.equal(app.canFire(agent, false), false);

  // En combat, ennemi actif et visible
  enemy.hp = 10;
  assert.equal(app.canFire(agent, false), true);
  assert.equal(app.canFire(agent, true), true);
  app.selectMode("shot");
  assert.equal(app.mode, "shot");
  assert.equal(renders, 1);
});

import test from "node:test";
import assert from "node:assert/strict";

globalThis.Hooks = { once() {} };
const { SoloGame } = await import("../scripts/main.mjs");

function setup() {
  const team = ["a", "b", "c"].map((id, i) => ({ id, pos: i ? 2 : 1, hp: 10 }));
  const actions = [];
  const app = Object.assign(Object.create(SoloGame.prototype), {
    nativeView: true, mode: "move", selected: "a", group: ["a", "b"],
    run: { tactical: { team } }, native: { cellAt: x => x },
    root: { querySelector: () => null }, render() {},
    obstacleAt: () => null,
    tacticalSelection: () => ({ movement: [2, 3], targets: [{ pos: 4 }] }),
    moveTo: pos => actions.push(["move", pos]),
    fire: target => actions.push(["fire", target.pos])
  });
  return { app, actions, click: (button, clientX) => app.handleCanvasClick({ button, clientX }) };
}

test("Clic gauche sur une case accessible occupée : sélection et alternance des alliés", () => {
  const { app, actions, click } = setup();
  click(0, 2);
  assert.equal(app.selected, "b");
  assert.deepEqual(app.group, []);
  click(0, 2);
  assert.equal(app.selected, "c");
  assert.deepEqual(actions, []);
});

test("Seul le clic droit sur une case accessible déplace le groupe", () => {
  const { app, actions, click } = setup();
  click(0, 3);
  click(2, 3);
  assert.deepEqual(actions, [["move", 3]]);
  assert.deepEqual(app.group, ["a", "b"]);
});

for (const mode of ["shot", "aim"]) test(`En mode ${mode}, seul le clic droit tire et le clic gauche sélectionne`, () => {
  const { app, actions, click } = setup();
  app.mode = mode;
  click(0, 4);
  click(2, 3);
  assert.deepEqual(actions, []);
  click(2, 4);
  click(0, 2);
  assert.equal(app.selected, "b");
  assert.deepEqual(actions, [["fire", 4]]);
});

test("En exploration, un clic hors zone efface la sélection individuelle ou collective", () => {
  for (const button of [0, 2]) for (const pos of [5, null]) {
    const { app, actions, click } = setup();
    click(button, pos);
    assert.deepEqual(app.group, []);
    assert.equal(app.member, undefined);
    assert.deepEqual(app.party, []);
    click(2, 3);
    assert.deepEqual(actions, []);
    click(0, 2);
    assert.equal(app.member.id, "b");
    click(button, pos);
    assert.deepEqual(app.party, []);
  }
});

test("En combat, un clic hors zone conserve l’agent actif", () => {
  const { app, click } = setup();
  Object.assign(app.encounter, { order: [{ id: "a" }], turn: 0 });
  click(0, 5);
  click(2, 5);
  assert.equal(app.selected, "a");
  assert.equal(app.member.id, "a");
});

test("Round 1 : les cases d’Echo puis sa cible restent cliquables après le contact", async () => {
  const { NativeScene } = await import("../scripts/native.mjs");
  const { app, actions, click } = setup();
  const echo = { id: "echo", pos: 6, hp: 16, movement: 2, action: true, ammo: 30 };
  const enemy = { id: "guard", pos: 8, enemy: true, hp: 10 };
  const t = app.run.tactical = {
    width: 5, height: 3, cells: Array(15).fill("."), team: [echo], enemies: [enemy],
    seen: [], round: 1, order: [{ id: "guard" }, { id: "echo" }], turn: 1
  };
  globalThis.canvas = {
    ready: true, scene: { id: "mission", tokens: [] },
    interface: { addChild(layer) { layer.parent = this; } },
    canvasCoordinatesFromClient: ({ x }) => ({ x: x % 5 * 96, y: Math.floor(x / 5) * 96 })
  };
  globalThis.PIXI = { Graphics: class {
    clear() { this.colors = []; return this; }
    beginFill(color) { this.colors.push(color); return this; }
    endFill() { return this; }
    drawRect() { return this; }
    lineStyle() { return this; }
    moveTo() { return this; }
    lineTo() { return this; }
  }};
  const native = app.native = new NativeScene({});
  native.scene = canvas.scene;
  native.tactical = t;
  delete app.tacticalSelection;
  native.mark(t, [], [], []);
  const paint = () => {
    const { party, movement, targets, visible } = app.tacticalSelection();
    native.mark(t, party, movement, targets, visible);
    return native.actionGraphics.colors;
  };
  assert.ok(paint().includes(0x087aff));
  assert.notEqual(native.graphics, native.actionGraphics);
  click(2, 7);
  app.mode = "shot";
  const colors = paint();
  assert.ok(!colors.includes(0x087aff) && colors.includes(0xfa5276));
  click(2, 8);
  assert.deepEqual(actions, [["move", 7], ["fire", 8]]);
});

test("enemyAt ne retourne que les ennemis vivants et visibles", () => {
  const { app } = setup();
  const visibleEnemy = { id: "hostile-0", name: "Gonk Maelstrom 1", role: "Éclaireur chromé", pos: 4, hp: 10, enemy: true };
  const hiddenEnemy = { id: "hostile-1", name: "Briseur Maelstrom 2", role: "Choc courte portée", pos: 6, hp: 10, enemy: true };
  const deadEnemy = { id: "hostile-2", name: "Cyber-tueur Maelstrom 3", role: "Appui lourd", pos: 7, hp: 0, enemy: true };
  app.run.tactical.enemies = [visibleEnemy, hiddenEnemy, deadEnemy];
  app.native.visible = new Set([4, 7]);
  assert.equal(app.enemyAt(4), visibleEnemy);
  assert.equal(app.enemyAt(6), null);
  assert.equal(app.enemyAt(7), null);
  assert.equal(app.enemyAt(5), null);
  assert.equal(app.enemyAt(null), null);
});

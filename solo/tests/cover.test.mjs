import test from "node:test";
import assert from "node:assert/strict";
import { canShoot, takeCover, coverBonus, reachable, seekCover, visibleCells } from "../scripts/game.mjs";

for (const tile of ["b", "c"]) test("Obstacle " + tile + " et couvert directionnel", () => {
  const agent = { id: "a", hp: 10, pos: 5 };
  const enemy = { id: "e", hp: 10, pos: 9, enemy: true, move: 2 };
  const t = { width: 5, height: 3, cells: Array(15).fill("."), team: [agent], enemies: [enemy] };
  t.cells[7] = tile;
  assert.ok(visibleCells(t).has(9));
  assert.ok(canShoot(t, agent, enemy) && canShoot(t, enemy, agent));
  for (const unit of [agent, enemy]) assert.ok(!reachable(t, unit, 4).has(7));
  assert.equal(coverBonus(t, agent, enemy), 0);
  assert.equal(seekCover(t, enemy, undefined, () => true), 8);
  enemy.pos = 8;
  assert.equal(coverBonus(t, agent, enemy), 0);
  assert.equal(takeCover(t, enemy), false);
  enemy.action = true;
  assert.equal(takeCover(t, enemy), true);
  assert.equal(enemy.action, false);
  assert.equal(seekCover(t, enemy, undefined, () => true), undefined);
  assert.equal(coverBonus(t, agent, enemy), 4);
  assert.equal(coverBonus(t, enemy, agent), 0);
  agent.action = true;
  assert.equal(takeCover(t, agent), false);
  agent.pos = 6;
  assert.equal(coverBonus(t, enemy, agent), 0);
  assert.equal(takeCover(t, agent), true);
  assert.equal(coverBonus(t, enemy, agent), 4);
  agent.inCover = false;
  agent.pos = 3;
  assert.equal(coverBonus(t, agent, enemy), 0);
  agent.pos = 5;
  t.cells[7] = "#";
  assert.ok(!visibleCells(t).has(8));
  assert.ok(!canShoot(t, agent, enemy));
});

globalThis.Hooks = { once() {} };
const { SoloGame } = await import("../scripts/main.mjs");

test("Un ennemi contourne le couvert en plusieurs tours et tire de flanc", async () => {
  const agent = { id: "a", hp: 10, pos: 6, inCover: true };
  const enemy = { id: "e", hp: 10, pos: 9, enemy: true, move: 1, ammo: 5, rof: 1 };
  const t = { width: 5, height: 3, cells: Array(15).fill("."), team: [agent], enemies: [enemy],
    log: [], seen: [], order: [{id:"e"}], turn: 0 };
  t.cells[7] = "c";
  const bonuses = [];
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t }, group: [],
    native: { clearShot: from => from.pos >= 5, move() {}, fit() {}, syncEnemyVisibility() {}, mark() {} },
    fireTurret() {}, resolveShot(t, from, to) { bonuses.push(coverBonus(t, from, to)); }
  });
  for (let turn = 0; turn < 3; turn++) {
    const before = enemy.pos;
    await app.enemyAction(t, enemy);
    assert.ok([1, 5].includes(Math.abs(enemy.pos - before)));
    assert.notEqual(enemy.pos, 7);
  }
  assert.equal(enemy.pos, 12);
  assert.deepEqual(bonuses, [4, 4, 0]);
  assert.ok(agent.inCover);
});

test("Un ennemi consacre son action au couvert puis tire au tour suivant", async () => {
  const agent = { id: "a", hp: 10, pos: 5 };
  const enemy = { id: "e", hp: 10, pos: 9, enemy: true, move: 2, ammo: 5, rof: 1 };
  const t = { width: 5, height: 3, cells: Array(15).fill("."), team: [agent], enemies: [enemy], log: [], seen: [], order: [{id:"e"}], turn: 0 };
  t.cells[7] = "c";
  let shots = 0;
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t }, group: [], native: { clearShot: () => true, move() {}, fit() {}, syncEnemyVisibility() {}, mark() {} },
    fireTurret() {}, resolveShot() { shots++; }
  });
  await app.enemyAction(t, enemy);
  assert.equal(enemy.pos, 8);
  assert.equal(enemy.inCover, true);
  assert.equal(shots, 0);
  await app.enemyAction(t, enemy);
  assert.equal(shots, 1);
  assert.equal(enemy.inCover, true);
  await app.travel([enemy], 9);
  assert.equal(enemy.inCover, false);
});

test("Le bouton propose le couvert, affiche le guide une fois et permet la sortie gratuite", () => {
  const agent = { id: "a", hp: 10, pos: 6, action: true };
  const t = { width: 5, height: 3, cells: Array(15).fill("."), team: [agent], log: [] };
  t.cells[7] = "b";
  let guides = 0;
  const store = new Map();
  globalThis.localStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
  globalThis.game = { user: { id: "test" } };
  globalThis.window = { innerWidth: 1200, innerHeight: 800 };
  let frame;
  globalThis.requestAnimationFrame = callback => { frame = callback; };
  globalThis.document = { createElement: tag => ({
    tag, children: [], isConnected: true, offsetWidth: 198, offsetHeight: 74, style: { setProperty() {} },
    append(...nodes) { this.children.push(...nodes); },
    addEventListener(name, callback) { this[name] = callback; },
    setAttribute() {}, querySelector() {}, replaceChildren() {}, showModal() { guides++; }
  }) };
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t }, root: document.createElement("section"), transaction: fn => fn(),
    native: { coverAnchor(pos, encounter, collapsed) { assert.equal(pos, 7); return { x: 400, y: collapsed ? 328 : 300 }; } }
  });
  app.renderCover(agent);
  const control = app.root.children[0];
  assert.equal(control.style.top, "216px");
  assert.equal(control.children[0].children[0], "Se mettre à couvert");
  assert.match(control.children[1].children[1].children[0], /[+]4 défense · −2 précision/);
  const fold = control.children[2];
  fold.click();
  assert.equal(app.coverCollapsed, true);
  control.offsetWidth = control.offsetHeight = 30;
  frame();
  assert.equal(control.style.left, "385px");
  assert.equal(control.style.top, "313px");
  assert.ok(agent.action && !agent.inCover);
  fold.click();
  assert.equal(app.coverCollapsed, false);
  control.offsetWidth = 198;
  control.offsetHeight = 74;
  frame();
  assert.equal(control.style.top, "216px");
  control.children[0].click();
  assert.ok(agent.inCover && !agent.action);
  agent.action = true;
  app.renderCover(agent);
  const exit = app.root.children.at(-1).children[0];
  assert.equal(exit.children[0], "Sortir du couvert");
  exit.click();
  assert.ok(!agent.inCover && agent.action);
  assert.equal(guides, 1);
});

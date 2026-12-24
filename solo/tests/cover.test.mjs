import test from "node:test";
import assert from "node:assert/strict";
import { canShoot, takeCover, coverBonus, hasCoverShield, reachable, seekCover, visibleCells, wallCorners, adjacentCover, adjacentCovers } from "../scripts/game.mjs";

test("Un coin intérieur ne fournit aucun couvert, mais un obstacle voisin reste utilisable", () => {
  for (const wall of [1, 7]) for (const other of [3, 5]) {
    const agent = { hp: 10, pos: 4, action: true };
    const t = { width: 3, height: 3, cells: Array(9).fill("."), team: [agent], enemies: [] };
    t.cells[wall] = t.cells[other] = t.cells[wall + other - agent.pos] = "#";
    assert.deepEqual(wallCorners(t, agent), []);
    assert.equal(takeCover(t, agent), false);
    assert.equal(agent.action, true);
    t.cells[8 - wall] = "b";
    assert.equal(takeCover(t, agent), true);
  }
});

test("Angle de mur : exposition réciproque, aucun couvert et repli", () => {
  const agent = { hp: 10, pos: 6, action: true };
  const enemy = { hp: 10, pos: 14, enemy: true };
  const t = { width: 5, height: 3, cells: [..."..#....#......."], team: [agent], enemies: [enemy] };
  assert.deepEqual(wallCorners(t, agent), [{ wall: 7, side: 11 }]);
  assert.equal(adjacentCover(t, agent), undefined);
  assert.equal(takeCover(t, agent), false);
  assert.ok(!visibleCells(t).has(14) && !canShoot(t, enemy, agent));
  agent.lean = 11;
  assert.ok(visibleCells(t).has(14));
  assert.ok(canShoot(t, agent, enemy) && canShoot(t, enemy, agent));
  assert.equal(coverBonus(t, enemy, agent), 0);
  assert.equal(coverBonus(t, { pos: 1 }, agent), 0);
  assert.equal(agent.pos, 6);
  delete agent.lean;
  assert.ok(!canShoot(t, agent, enemy) && !canShoot(t, enemy, agent));
  t.cells[12] = "#";
  assert.deepEqual(wallCorners(t, agent), []);
});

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
  enemy.action = true;
  assert.equal(takeCover(t, enemy), true);
  assert.equal(enemy.action, true);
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
  for (let turn = 0; turn < 4; turn++) {
    const before = enemy.pos;
    await app.enemyAction(t, enemy);
    assert.ok([1, 5].includes(Math.abs(enemy.pos - before)));
    assert.notEqual(enemy.pos, 7);
  }
  assert.equal(enemy.pos, 11);
  assert.deepEqual(bonuses, [4, 4, 4, 0]);
  assert.ok(agent.inCover);
});

test("Un ennemi se met à couvert gratuitement et tire au même tour", async () => {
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
  assert.equal(shots, 1);
  await app.enemyAction(t, enemy);
  assert.equal(shots, 2);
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
    tag, children: [], isConnected: true, offsetWidth: 30, offsetHeight: 30, style: { setProperty() {} },
    append(...nodes) { this.children.push(...nodes); },
    addEventListener(name, callback) { this[name] = callback; },
    setAttribute() {}, querySelector() {}, replaceChildren() {}, showModal() { guides++; }
  }) };
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t }, root: document.createElement("section"), transaction: fn => fn(),
    native: { coverAnchor(pos, encounter, collapsed) {
      assert.equal(collapsed, true);
      return { x: pos === 7 ? 464 : 400, y: 328 };
    } }
  });
  app.renderCover(agent);
  const control = app.root.children[0];
  assert.equal(app.coverCollapsed instanceof Map, true);
  assert.equal(control.children[2].textContent, "🛡︎");
  assert.equal(control.children[0].children[0], "Se mettre à couvert");
  assert.match(control.children[1].children[1].children[0], /[+]4 défense · −2 précision/);
  const fold = control.children[2];
  assert.equal(control.style.left, "417px");
  assert.equal(control.style.top, "313px");
  assert.ok(agent.action && !agent.inCover);
  fold.click();
  assert.equal(app.coverCollapsed.get(7), false);
  assert.equal(fold.textContent, "−");
  control.offsetWidth = 198;
  control.offsetHeight = 74;
  frame();
  assert.equal(control.style.left, "333px");
  assert.equal(control.style.top, "291px");
  fold.click();
  assert.equal(app.coverCollapsed.get(7), true);
  assert.equal(fold.textContent, "🛡︎");
  control.offsetWidth = control.offsetHeight = 30;
  frame();
  assert.equal(control.style.left, "417px");
  assert.equal(control.style.top, "313px");
  fold.click();
  assert.equal(app.coverCollapsed.get(7), false);
  control.offsetWidth = 198;
  control.offsetHeight = 74;
  frame();
  assert.equal(control.style.left, "333px");
  assert.equal(control.style.top, "291px");
  assert.equal(control.children[1].children[0].children[0], "Gratuit");
  control.children[0].click();
  assert.ok(agent.inCover && agent.action);
  assert.equal(agent.rotation, 90);
  agent.action = true;
  app.renderCover(agent);
  const exit = app.root.children.at(-1).children[0];
  assert.equal(exit.children[0], "Sortir du couvert");
  exit.click();
  assert.ok(!agent.inCover && agent.action);
  assert.equal(guides, 0);
  assert.match(control.children[1].children[2].children[0], /Clique sur/);
  assert.equal(app.root.children.at(-1).children[1].children.length, 2);
});

test("Aucun couvert depuis un obstacle en diagonale", () => {
  const agent = { id: "a", hp: 10, pos: 6, action: true };
  const enemy = { id: "e", hp: 10, pos: 13, enemy: true };
  const t = { width: 5, height: 3, cells: Array(15).fill("."), team: [agent], enemies: [enemy] };
  t.cells[12] = "c";
  assert.equal(adjacentCover(t, agent), undefined);
  assert.equal(takeCover(t, agent), false);
  assert.equal(agent.action, true);
  t.cells[5] = "b";
  assert.equal(takeCover(t, agent), true);
  assert.equal(coverBonus(t, enemy, agent), 0);
  assert.equal(coverBonus(t, { pos: 1 }, agent), 0);
});

test("Le couvert s'applique strictement à moins de 90° de l'obstacle", () => {
  const agent = { id: "a", hp: 10, pos: 6, inCover: true };
  const t = { width: 5, height: 5, cells: Array(25).fill("."), team: [agent], enemies: [] };
  t.cells[7] = "c"; // (2, 1), à droite de l'agent (1, 1)
  assert.equal(coverBonus(t, { pos: 9 }, agent), 4);  // 0°
  assert.equal(coverBonus(t, { pos: 12 }, agent), 4); // 45°
  assert.equal(coverBonus(t, { pos: 17 }, agent), 4); // ~63°
  assert.equal(coverBonus(t, { pos: 11 }, agent), 0); // 90°
  assert.equal(coverBonus(t, { pos: 1 }, agent), 0);  // 90°
  assert.equal(coverBonus(t, { pos: 10 }, agent), 0); // 135°
  assert.equal(coverBonus(t, { pos: 5 }, agent), 0);  // 180°
});

test("Les boutons Se mettre à couvert et Se pencher sont rendus dans deux panneaux séparés", () => {
  const agent = { id: "a", hp: 10, pos: 6, action: true };
  // Mur en (2, 1)=7 (angle de mur vers le haut (1, 0)=1) et caisse en (1, 2)=11
  const t = { width: 5, height: 3, cells: Array(15).fill("."), team: [agent], log: [] };
  t.cells[7] = "#";
  t.cells[11] = "b";
  const store = new Map([["ligne-rouge.coverGuide.test", "1"]]);
  globalThis.localStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
  globalThis.game = { user: { id: "test" } };
  globalThis.window = { innerWidth: 1200, innerHeight: 800 };
  globalThis.requestAnimationFrame = () => {};
  globalThis.document = { createElement: tag => ({
    tag, children: [], isConnected: true, offsetWidth: 140, offsetHeight: 40, style: { setProperty() {} },
    append(...nodes) { this.children.push(...nodes); },
    addEventListener(name, callback) { this[name] = callback; },
    setAttribute() {}, querySelector() {}, replaceChildren() {}
  }) };
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t }, root: document.createElement("section"), transaction: fn => fn(),
    native: { coverAnchor(pos) { return { x: pos === 7 ? 464 : 400, y: pos === 7 ? 332 : 300 }; } }
  });
  app.renderCover(agent);
  assert.equal(app.root.children.length, 2);
  const [coverPanel, leanPanel] = app.root.children;
  assert.equal(coverPanel.className, "lr-cover");
  assert.equal(coverPanel.children[0].children[0], "Se mettre à couvert");
  assert.equal(coverPanel.children.length, 3);
  assert.equal(leanPanel.className, "lr-cover lr-lean");
  assert.equal(leanPanel.children.length, 1);
  assert.match(leanPanel.children[0].children[0], /^Se pencher /);
  const coverLeft = parseFloat(coverPanel.style.left);
  const coverTop = parseFloat(coverPanel.style.top);
  const leanLeft = parseFloat(leanPanel.style.left);
  const leanTop = parseFloat(leanPanel.style.top);
  const noOverlap = leanLeft >= coverLeft + coverPanel.offsetWidth
    || leanLeft + leanPanel.offsetWidth <= coverLeft
    || leanTop >= coverTop + coverPanel.offsetHeight
    || leanTop + leanPanel.offsetHeight <= coverTop;
  assert.ok(noOverlap, "Le panneau Se pencher ne chevauche pas le panneau de couvert");
});

test("Se pencher à un coin oriente le token vers le côté visé", async () => {
  const agent = { id: "a", name: "Echo", hp: 10, pos: 6, action: true, rotation: 90 };
  const t = { width: 5, height: 3, cells: [..."..#....#......."], team: [agent], enemies: [], log: [], seen: [] };
  const store = new Map([["ligne-rouge.coverGuide.test", "1"]]);
  globalThis.localStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
  globalThis.game = { user: { id: "test" } };
  globalThis.window = { innerWidth: 1200, innerHeight: 800 };
  globalThis.requestAnimationFrame = () => {};
  globalThis.document = { createElement: tag => ({
    tag, children: [], isConnected: true, offsetWidth: 140, offsetHeight: 40, style: { setProperty() {} },
    append(...nodes) { this.children.push(...nodes); },
    addEventListener(name, callback) { this[name] = callback; },
    setAttribute() {}, querySelector() {}, replaceChildren() {}
  }) };
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t }, root: document.createElement("section"),
    transaction: fn => fn(),
    native: { coverAnchor: () => ({ x: 400, y: 300 }), async syncEnemyVisibility() {} }
  });
  app.renderCover(agent);
  const leanButton = app.root.children[0].children[0];
  await leanButton.click();
  assert.equal(agent.lean, 11);
  assert.equal(agent.rotation, 180);
});

test("Entre deux couverts, un bouton est affiché pour chaque obstacle et oriente vers celui choisi", () => {
  const agent = { id: "a", name: "Suture", hp: 10, pos: 6, action: true };
  // Un couvert au-dessus (1,0)=1 et un couvert en dessous (1,2)=11
  const t = { width: 5, height: 3, cells: Array(15).fill("."), team: [agent], log: [] };
  t.cells[1] = "b";
  t.cells[11] = "c";
  assert.deepEqual(adjacentCovers(t, agent), [11, 1]);
  const store = new Map([["ligne-rouge.coverGuide.test", "1"]]);
  globalThis.localStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
  globalThis.game = { user: { id: "test" } };
  globalThis.window = { innerWidth: 1200, innerHeight: 800 };
  const frames = [];
  globalThis.requestAnimationFrame = callback => { frames.push(callback); };
  globalThis.document = { createElement: tag => ({
    tag, children: [], attrs: {}, isConnected: true, offsetWidth: 30, offsetHeight: 30, style: { setProperty() {} },
    append(...nodes) { this.children.push(...nodes); },
    addEventListener(name, callback) { this[name] = callback; },
    setAttribute(name, value) { this.attrs[name] = value; }, querySelector() {}, replaceChildren() {}
  }) };
  const anchors = { 1: { x: 400, y: 200 }, 6: { x: 400, y: 264 }, 11: { x: 400, y: 328 } };
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t }, root: document.createElement("section"), coverCollapsed: true,
    transaction: fn => fn(),
    native: { coverAnchor: pos => anchors[pos] }
  });
  app.renderCover(agent);
  assert.equal(app.root.children.length, 2);
  const [bottomPanel, topPanel] = app.root.children;
  assert.equal(bottomPanel.attrs["data-cover"], "11");
  assert.equal(topPanel.attrs["data-cover"], "1");
  assert.equal(bottomPanel.style.top, "281px");
  assert.equal(topPanel.style.top, "217px");
  // Cliquer sur le bouton du couvert du haut oriente le token vers le haut (0°)
  topPanel.children[0].click();
  assert.equal(agent.inCover, true);
  assert.equal(agent.rotation, 0);
  // Chaque panneau est replié de base et indépendant des autres
  assert.equal(bottomPanel.children[2].textContent, "🛡︎");
  assert.equal(topPanel.children[2].textContent, "🛡︎");
  const foldTop = topPanel.children[2];
  const foldBottom = bottomPanel.children[2];
  foldTop.click();
  assert.equal(app.coverCollapsed.get(1), false);
  assert.equal(app.coverCollapsed.get(11), undefined);
  assert.equal(topPanel.children[2].textContent, "−");
  assert.equal(bottomPanel.children[2].textContent, "🛡︎");
  // Déplier l'autre panneau indépendamment, puis vérifier l'absence de chevauchement
  foldBottom.click();
  assert.equal(app.coverCollapsed.get(11), false);
  assert.equal(bottomPanel.children[2].textContent, "−");
  assert.equal(topPanel.children[2].textContent, "−");
  // En mode déplié, les panneaux ne se chevauchent pas
  bottomPanel.offsetWidth = topPanel.offsetWidth = 198;
  bottomPanel.offsetHeight = topPanel.offsetHeight = 74;
  for (const fn of frames.splice(0)) fn();
  for (const fn of frames.splice(0)) fn();
  const bTop = parseFloat(bottomPanel.style.top);
  const tTop = parseFloat(topPanel.style.top);
  assert.ok(tTop + 74 <= bTop || bTop + 74 <= tTop, "Les panneaux dépliés ne doivent pas se chevaucher");
  // Replier un seul panneau ne replie pas l'autre et l'état est conservé entre personnages
  foldTop.click();
  assert.equal(topPanel.children[2].textContent, "🛡︎");
  assert.equal(bottomPanel.children[2].textContent, "−");
  const other = { id: "b", name: "Echo", hp: 10, pos: 6, action: true };
  app.root.children.length = 0;
  app.renderCover(other);
  const [otherBottom, otherTop] = app.root.children;
  assert.equal(otherBottom.children[2].textContent, "−");
  assert.equal(otherTop.children[2].textContent, "🛡︎");
});

test("L'icône de bouclier disparaît quand un ennemi contourne le couvert", () => {
  const agent = { id: "a", hp: 10, pos: 6, inCover: true };
  const enemy = { id: "e", hp: 10, pos: 9, enemy: true };
  const t = { width: 5, height: 3, cells: Array(15).fill("."), team: [agent], enemies: [enemy] };
  t.cells[7] = "c";
  assert.equal(hasCoverShield(t, agent), true);
  enemy.pos = 11; // 90°, couvert contourné
  assert.equal(coverBonus(t, enemy, agent), 0);
  assert.equal(hasCoverShield(t, agent), false);
  // Si un autre ennemi reste derrière l'obstacle, le bouclier reste affiché
  const other = { id: "e2", hp: 10, pos: 9, enemy: true };
  t.enemies.push(other);
  assert.equal(hasCoverShield(t, agent), true);
  // Si aucun ennemi visible (ex. exploration), le bouclier reste affiché
  t.enemies.length = 0;
  assert.equal(hasCoverShield(t, agent), true);
  // Hors couvert, jamais de bouclier
  agent.inCover = false;
  assert.equal(hasCoverShield(t, agent), false);
});

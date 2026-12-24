import test from "node:test";
import assert from "node:assert/strict";
import { careTutorialContract, finishRadioTest, nextStep, radioTest, showTutorial } from "../scripts/tutorial.mjs";
import {
  advanceMissionRound, buildMission, careWindow, CONTRACTS, CREW,
  distance, identifyVictim, lineOfSight, newRun, prepareMissionRounds,
  reachable, resolveVictim, scout, traceRoute, triageStep, visibleCells
} from "../scripts/game.mjs";
import { instruments } from "../scripts/medical-station.mjs";

test("Le test radio laisse la première réplique intacte et peut être rejoué", async () => {
  globalThis.Hooks = { once() {} };
  const { SoloGame } = await import("../scripts/main.mjs");
  const intro = {id:"appel", tutorials:{novel:true}, text:"Salut le nouveau."};
  const run = {node:intro.id, phase:"novel", campaign:{nodes:[intro]}};
  const before = structuredClone(run);
  const app = Object.create(SoloGame.prototype);
  assert.equal(app.dialogueScene(run, false), radioTest);
  assert.equal(app.guideTarget, intro);
  app.guideKey = app.guideId("novel", "novel", intro, run);
  app.render = () => assert.equal(app.dialogueScene(run, false), intro);
  for (let attempt = 0; attempt < 2; attempt++) {
    app.tour = {key:app.guideKey};
    assert.equal(app.dialogueScene(run, false), radioTest);
    finishRadioTest(app);
  }
  assert.deepEqual(run, before);
});

test("Le soin guidé fait pratiquer les quatre modules même avec un ancien contrat", () => {
  const original = {client:"Iris", threats:2, reward:650, triage:["hémorragie","respiration","hémorragie"]};
  assert.equal(careTutorialContract(original), original);
  const contract = careTutorialContract({...original, tutorials:{care:true}});
  assert.deepEqual(contract.triage, ["hémorragie","respiration","choc","fibrillation"]);
  const run = newRun({});
  run.phase = "care";
  run.care = {step:0, integrity:1};
  triageStep(run, contract, "hémorragie", {guided:true, timedOut:true});
  assert.equal(run.care.integrity, 1);
  for (const [step, device] of instruments.entries()) {
    assert.equal(run.phase, "care");
    assert.equal(run.care.step, step);
    const {left,right} = careWindow(step, contract.threats);
    triageStep(run, contract, device.key, {guided:true, position:(left+right)/2});
  }
  assert.equal(run.phase, "report");
  assert.equal(run.history[0].success, true);
});

test("La lecture mène au choix après fermeture du lexique", () => {
  const app = {tour:{}};
  const controls = new Set([".lr-term", ".lr-menu .lr-primary"]);
  const step = () => nextStep(app, "novel", selector => controls.has(selector));
  assert.equal(step()[0], ".lr-term");
  app.tour[step()[3]] = true;
  controls.add(".lr-lexicon[open]");
  assert.equal(step()[0], ".lr-lexicon button");
  controls.delete(".lr-lexicon[open]");
  assert.equal(step()[0], ".lr-menu .lr-primary");
});

test("L’armurerie conduit au départ sans achat obligatoire", () => {
  const app = {tour:{}, crew:["a","b","c"]};
  const step = () => nextStep(app, "dispatch", () => true);
  assert.match(step()[0], /dispatch-head/);
  app.tour[step()[3]] = true;
  app.shop = {};
  assert.match(step()[0], /arm-team/);
  app.tour[step()[3]] = true;
  assert.match(step()[0], /arm-list/);
  app.tour[step()[3]] = true;
  assert.match(step()[0], /arm-title/);
  app.shop = null;
  assert.match(step()[0], /contract/);
});

test("Le guide tactique attend un ordre puis suit les cases accessibles et le triage", () => {
  const app = {tour:{}, nativeView:true, encounter:{},
    tacticalSelection:() => ({movement:[1], targets:[]})};
  const step = () => nextStep(app, "tactical", selector => selector.startsWith("[data-unit"))[0];
  assert.equal(step(), "[data-unit]:enabled");
  app.tour.unit = true;
  app.mode = "move";
  assert.equal(step(), "[data-mode=move]");
  app.tour.command = true;
  assert.equal(step(), ".lr-canvas-click");
  app.tacticalSelection = () => ({movement:[], targets:[]});
  assert.equal(step(), "[data-end]");
  app.encounter.pendingTriage = {};
  assert.match(step(), /lr-actions/);
});

test("Le guide indique la fin du tour puis reprend le transport dès que l’action revient", () => {
  const app = {tour:{unit:true}, nativeView:true, encounter:{}, member:{id:"patch", action:false},
    mode:"move", tacticalSelection:() => ({movement:[1], targets:[]})};
  const controls = new Set(["[data-end]"]);
  const step = () => nextStep(app, "tactical", selector => controls.has(selector));
  assert.equal(step()[0], "[data-end]");
  assert.match(step()[2], /tour d’équipe/);
  app.encounter.order = [app.member];
  assert.match(step()[2], /« Fin du tour »/);
  controls.add("[data-mode=shot]:enabled");
  assert.equal(step()[0], "[data-mode=shot]");
  controls.delete("[data-mode=shot]:enabled");
  app.member.action = true;
  controls.add("[data-lift]");
  assert.equal(step()[0], "[data-lift]");
  app.member.action = false;
  controls.delete("[data-lift]");
  app.encounter.carrier = app.member.id;
  app.tour.command = true;
  assert.equal(step()[0], ".lr-canvas-click");
  controls.add("[data-extract]");
  assert.equal(step()[0], "[data-extract]");
});

test("Chaque alerte cible le module du contrat, puis le signal manuel", () => {
  const app = {tour:{}, run:{care:{step:0}}, contract:{triage:instruments.map(i => i.key)},
    carePulse:{mode:"alert", settings:{automatic:false}}};
  for (const [index, device] of instruments.entries()) {
    app.run.care.step = index;
    const [target, title] = nextStep(app, "care");
    assert.equal(target, ".lr-device:nth-of-type(" + (index + 1) + ")");
    assert.equal(title, device.cue);
  }
  app.carePulse.mode = "timing";
  assert.equal(nextStep(app, "care")[0], ".lr-biosignal");
});

test("Exploration 3 agents : déplacement partiel du 2e agent, round 2 et reprise après désélection", () => {
  const contract = { ...CONTRACTS[0], roundLimit: 22, tutorials: { tactical: true } };
  const roster = [CREW[0], CREW[1], CREW[2]].map(u => ({
    ...u, hp: 30, maxHp: 30, move: u.id === "echo" ? 8 : 6, ammo: 10, maxAmmo: 10, reserve: 20, rof: 1
  }));
  const t = buildMission(contract, 12, 0, roster);
  prepareMissionRounds(t, contract);
  const [rook, suture, echo] = t.team;

  const app = {
    tour: {}, nativeView: true, encounter: t, mode: "move", selected: rook.id, group: [],
    moveAllowance: u => u.movement ?? u.move,
    get member() {
      if (this.selected === null) return undefined;
      return t.team.find(u => u.id === this.selected && u.hp > 0);
    },
    get party() {
      if (this.group.length) return t.team.filter(u => this.group.includes(u.id));
      return this.member ? [this.member] : [];
    },
    tacticalSelection() {
      const m = this.member;
      if (!m) return { party: [], movement: [], targets: [] };
      const vis = visibleCells(t);
      const paths = reachable(t, m, this.moveAllowance(m));
      return { party: this.party, visible: vis, movement: [...paths.keys()].filter(p => p !== m.pos && vis.has(p)), targets: [] };
    }
  };
  const step = () => nextStep(app, "tactical", sel => sel === "[data-end]" || sel === "[data-mode=move]");

  // 1. First selects the medic (Suture)
  let s = step();
  assert.equal(s[0], '[data-unit="suture"]:enabled');
  app.selected = suture.id;
  app.tour.unit = suture.id;

  // 2. Deselection & group recovery
  app.selected = null;
  assert.equal(step()[0], '[data-unit="suture"]:enabled');
  app.selected = rook.id;
  app.group = [rook.id, suture.id];
  assert.equal(step()[0], '[data-unit="suture"]:enabled');
  app.group = [];
  app.selected = suture.id;
  app.tour.unit = suture.id;

  // 3. First move asks to click Déplacer [M], then frames an exact cell
  s = step();
  assert.equal(s[0], "[data-mode=move]");
  app.tour.command = true;
  app.mode = "move";
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.equal(typeof s[4], "number");
  suture.pos = s[4];
  suture.movement = 0;
  app.tour.moved.add(suture.id);
  scout(t);

  // 4. Advances to 2nd agent (Rook) and skips redundant [data-mode=move] click
  s = step();
  assert.equal(s[0], '[data-unit="rook"]:enabled');
  app.selected = rook.id;
  app.tour.unit = rook.id;
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.equal(typeof s[4], "number");
  // Partial move: only spend 3 of 6 MP!
  rook.pos = s[4];
  rook.movement = 3;
  app.tour.moved.add(rook.id);
  scout(t);

  // 5. Immediately advances to 3rd agent (Echo) instead of soft-locking on Rook
  s = step();
  assert.equal(s[0], '[data-unit="echo"]:enabled');
  app.selected = echo.id;
  app.tour.unit = echo.id;
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  echo.pos = s[4];
  echo.movement = 2;
  app.tour.moved.add(echo.id);
  scout(t);

  // 6. All 3 moved -> Fin du tour d’équipe
  s = step();
  assert.equal(s[0], "[data-end]");
  assert.match(s[1], /Fin du tour d’équipe/);

  // 7. Round 2 resets tour.moved and starts cleanly with Suture again
  advanceMissionRound(t);
  s = step();
  assert.equal(s[0], '[data-unit="suture"]:enabled');
  assert.equal(app.tour.moved.size, 0);
});

test("Combat guidé : placement conseillé, tir à la tête, tir standard, second tir, sans boucle sans LOS, couvert, grenade et rechargement", () => {
  const width = 9, height = 5;
  const cells = Array(width * height).fill(".");
  cells[2 * width + 4] = "c"; // cover obstacle
  const rook = { id: "rook", name: "Rook", pos: 2 * width + 1, hp: 30, maxHp: 30, move: 5, movement: 5, action: true, ammo: 8, maxAmmo: 8, reserve: 16, rof: 2, shotsLeft: 0 };
  const enemy = { id: "hostile-0", name: "Hostile 1", pos: 2 * width + 6, hp: 20, maxHp: 20, enemy: true };
  const t = {
    width, height, cells, team: [rook], enemies: [enemy],
    round: 1, order: [{ id: "rook" }, { id: "hostile-0" }], turn: 0, seen: [...cells.keys()], integrity: 80
  };
  const controls = new Set(["[data-mode=move]", "[data-mode=shot]:enabled", "[data-mode=aim]:enabled", "[data-reload]:enabled", "[data-end]"]);
  const app = {
    tour: { unit: "rook", command: true }, nativeView: true, encounter: t, mode: "move", member: rook, party: [rook],
    native: { recommendedCell: 2 * width + 3, clearShot: () => true },
    moveAllowance: u => u.movement,
    tacticalSelection(mode = this.mode) {
      const vis = visibleCells(t);
      const movement = mode === "move" ? [...reachable(t, rook, rook.movement).keys()].filter(p => p !== rook.pos && vis.has(p)) : [];
      const targets = mode !== "move" ? t.enemies.filter(e => e.hp > 0 && vis.has(e.pos)) : [];
      return { party: [rook], visible: vis, movement, targets };
    }
  };
  const step = () => nextStep(app, "tactical", sel => controls.has(sel));

  // 1. Recommended firing position
  let s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.equal(s[4], 2 * width + 3);
  assert.match(s[1], /Position de tir conseillée/);
  rook.pos = 2 * width + 3;
  app.tour.positioned = true;

  // 2. Discover headshot (aim)
  s = step();
  assert.equal(s[0], "[data-mode=aim]:enabled");
  app.mode = "aim";
  app.tour.aimed = true;

  // 3. Switch to standard shot
  s = step();
  assert.equal(s[0], "[data-mode=shot]:enabled");
  app.mode = "shot";

  // 4. Shoot exact enemy cell
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.equal(s[4], enemy.pos);
  assert.match(s[1], /Tirer sur Hostile 1/);

  // 5. ROF 2 second shot
  rook.action = false;
  rook.shotsLeft = 1;
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.equal(s[4], enemy.pos);
  assert.match(s[1], /Second tir/);

  // 6. Action & shots spent -> end turn
  rook.shotsLeft = 0;
  controls.delete("[data-mode=shot]:enabled");
  s = step();
  assert.equal(s[0], "[data-end]");

  // 7. No-LOS combat turn with [data-mode=shot]:enabled must NEVER loop shot<->move
  t.cells = Array(width * height).fill(".");
  for (let y = 0; y < height; y++) if (y !== 0) t.cells[y * width + 4] = "#";
  rook.pos = 2 * width + 1;
  rook.action = true;
  rook.movement = 2;
  app.mode = "move";
  app.tour.command = true;
  controls.add("[data-mode=shot]:enabled");
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.match(s[1], /Prendre une ligne de tir/);

  // With 0 movement left and adjacent cover available -> offer cover button
  rook.movement = 0;
  controls.add(".lr-cover > button:first-child:enabled");
  s = step();
  assert.equal(s[0], ".lr-cover > button:first-child:enabled");
  assert.match(s[1], /Se mettre à couvert/);

  // 8. Grenade evasion even with action === false
  t.grenade = { pos: rook.pos, source: enemy.id };
  rook.action = false;
  rook.movement = 4;
  controls.delete("[data-mode=shot]:enabled");
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.match(s[1], /Quitter la zone rouge/);
  delete t.grenade;

  // 9. Empty magazine in combat -> reload
  rook.action = true;
  rook.ammo = 0;
  s = step();
  assert.equal(s[0], "[data-reload]:enabled");
  assert.equal(s[3], "reloaded");
});

test("Triage, échec de stabilisation client, portage par un allié et extraction", () => {
  const width = 9, height = 5;
  const cells = Array(width * height).fill(".");
  const rook = { id: "rook", name: "Rook", pos: 2 * width + 4, hp: 30, maxHp: 30, move: 6, movement: 6, action: true, ammo: 10, maxAmmo: 10, reserve: 10 };
  const suture = { id: "suture", name: "Suture", medic: true, pos: 2 * width + 4, hp: 30, maxHp: 30, move: 6, movement: 6, action: true, ammo: 8, maxAmmo: 8, reserve: 8 };
  const t = {
    width, height, cells, exit: 2 * width + 1, client: 2 * width + 5,
    navi: { id: "navi", pos: 2 * width, footprint: [width, width + 1, 2 * width, 2 * width + 1] },
    team: [rook, suture], enemies: [], round: 1, integrity: 80, found: false, medicineUsed: false, carrier: null,
    victims: [
      { id: "victim-1", pos: 2 * width + 4, number: 1, insured: false, identified: false, stabilized: null },
      { id: "client", pos: 2 * width + 5, number: 2, insured: true, identified: false, stabilized: null }
    ],
    seen: [...cells.keys()],
    log: []
  };
  const controls = new Set(["[data-identify]:enabled", "[data-stabilize]:enabled", "[data-lift]:enabled", "[data-end]"]);
  const app = {
    tour: { unit: "rook", command: true, reloaded: true }, nativeView: true, encounter: t, mode: "move",
    selected: "rook", party: [rook],
    get member() { return t.team.find(u => u.id === this.selected); },
    moveAllowance: u => u.movement,
    tacticalSelection() { return { party: this.party, visible: visibleCells(t), movement: [], targets: [] }; }
  };
  const step = () => nextStep(app, "tactical", sel => controls.has(sel));

  // Non-medic selected while medic can identify -> switches to Suture
  assert.equal(step()[0], '[data-unit="suture"]:enabled');
  app.selected = "suture";
  app.tour.unit = "suture";
  app.party = [suture];
  assert.equal(step()[0], "[data-identify]:enabled");

  // Civilian triage
  identifyVictim(t, suture, "victim-1");
  assert.equal(step()[0], ".lr-actions button:enabled");
  resolveVictim({ tactical: t, credits: 200, personnel: {} }, suture, "victim-1", true);

  // Client triage next round
  advanceMissionRound(t);
  identifyVictim(t, suture, "client");
  assert.equal(step()[0], "[data-stabilize]:enabled");

  // Failed stabilization roll clears pendingTriage while keeping stabilized === null
  delete t.pendingTriage;
  suture.action = false;
  advanceMissionRound(t);
  assert.equal(step()[0], "[data-stabilize]:enabled");

  // Client stabilized -> Rook lifts the client
  t.medicineUsed = true;
  t.victims[1].stabilized = true;
  suture.action = false;
  assert.equal(step()[0], '[data-unit="rook"]:enabled');
  app.selected = "rook";
  app.tour.unit = "rook";
  app.party = [rook];
  assert.equal(step()[0], "[data-lift]:enabled");

  // Carrying -> nearNavi -> extract
  t.carrier = "rook";
  rook.action = false;
  assert.equal(step()[0], ".lr-canvas-click");
  controls.add("[data-extract]");
  assert.equal(step()[0], "[data-extract]");
});

test("showTutorial encadre exactement la case retournée par cellAnchor", () => {
  const prevDoc = globalThis.document;
  const prevRAF = globalThis.requestAnimationFrame;
  const prevCAF = globalThis.cancelAnimationFrame;
  const prevInnerW = globalThis.innerWidth;
  const prevInnerH = globalThis.innerHeight;
  try {
    const created = [];
    const makeEl = (tag, props = {}) => {
      const node = {
        tag, ...props, style: {}, children: [], isConnected: true, offsetWidth: 260, offsetHeight: 90,
        classList: { add() {}, remove() {} },
        append(...items) { this.children.push(...items); },
        addEventListener() {}, removeAttribute() {}, setAttribute() {}, scrollIntoView() {},
        remove() { this.isConnected = false; },
        getBoundingClientRect: () => ({ left: 0, top: 62, right: 900, bottom: 720, width: 900, height: 658 })
      };
      created.push(node);
      return node;
    };
    globalThis.document = { createElement: makeEl, createTextNode: text => ({ text }) };
    globalThis.requestAnimationFrame = () => 1;
    globalThis.cancelAnimationFrame = () => {};
    globalThis.innerWidth = 1280;
    globalThis.innerHeight = 720;

    const canvasTarget = makeEl("div");
    const root = {
      ...makeEl("section"),
      querySelector: sel => sel === ".lr-canvas-click" ? canvasTarget : null,
      querySelectorAll: sel => sel === ".lr-canvas-click" ? [canvasTarget] : []
    };
    const t = { width: 5, height: 5, cells: Array(25).fill("."), team: [{ id: "rook", name: "Rook", pos: 0, hp: 10, movement: 2, action: true }], enemies: [], round: 1, seen: [0, 1] };
    const app = {
      root, screen: "play", run: { phase: "tactical" }, tour: { unit: "rook", command: true },
      nativeView: true, encounter: t, mode: "move", member: t.team[0], party: t.team,
      native: { cellAnchor: pos => ({ x: 300, y: 240, size: 60 }) },
      moveAllowance: u => u.movement,
      tacticalSelection: () => ({ party: t.team, visible: new Set([1]), movement: [1], targets: [] })
    };
    showTutorial(app);
    const mask = created.find(n => n.className === "lr-spotlight");
    assert.ok(mask);
    assert.equal(mask.style.left, "266px");
    assert.equal(mask.style.top, "206px");
    assert.equal(mask.style.width, "68px");
    assert.equal(mask.style.height, "68px");
    app.clearTutorial();
  } finally {
    globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRAF;
    globalThis.cancelAnimationFrame = prevCAF;
    globalThis.innerWidth = prevInnerW;
    globalThis.innerHeight = prevInnerH;
  }
});

test("Le tutoriel tactique garantit un atterrissage calme et un contact sur la route du client", () => {
  const contract = { ...CONTRACTS[0], roundLimit: 22, tutorials: { tactical: true } };
  for (let seed = 1; seed <= 50; seed++) {
    const t = buildMission(contract, seed, 0);
    const landing = visibleCells(t);
    assert.equal(t.enemies.filter(e => landing.has(e.pos)).length, 0, "Combat dès l’atterrissage sur la seed " + seed);
    const route = traceRoute(t, { pos: t.exit }, t.client, reachable({ ...t, team: [], enemies: [] }, { pos: t.exit }, t.cells.length));
    const sawEnemy = route.some(step => t.enemies.some(e => distance(step, e.pos, t) <= 7 && lineOfSight(t, step, e.pos)));
    assert.ok(sawEnemy, "Aucun combat garanti sur la route pour la seed " + seed);
  }
});

test("Tuto tactique : couvert, se pencher au coin d’un mur, pousser (Rook/Fuse) et franchir (Echo/Kite)", () => {
  const width = 5, height = 5;
  const cells = Array(width * height).fill(".");
  // Wall corner for leaning: wall at (2, 1)=7, agent at (1, 1)=6 -> side (1, 0)=1, gap (2, 0)=2
  cells[7] = "#";
  // Crate/obstacle at (1, 2)=11 with empty dest at (1, 3)=16 for cover / push / vault
  cells[11] = "b";

  const makeAgent = (id, name, pos) => ({
    id, name, pos, hp: 20, maxHp: 20, move: 5, movement: 5, action: true, ammo: 6, maxAmmo: 6, reserve: 12, rof: 1
  });

  // 1. Exploration: lean at wall corner, then push crate (Rook), then vault (Echo), nothing for Suture
  const rook = makeAgent("rook", "Rook", 6);
  const t = { width, height, cells: [...cells], team: [rook], enemies: [], round: 1, seen: [...cells.keys()] };
  const controls = new Set(["[data-mode=move]", "[data-end]", ".lr-cover [data-lean]:enabled", ".lr-cover > button:first-child:enabled"]);
  const app = {
    tour: { unit: "rook", command: true }, nativeView: true, encounter: t, mode: "move", member: rook, party: [rook],
    coverCollapsed: false,
    moveAllowance: u => u.movement,
    tacticalSelection() { return { party: [rook], visible: visibleCells(t), movement: [5, 11], targets: [] }; }
  };
  const step = () => nextStep(app, "tactical", sel => controls.has(sel));

  // Lean is suggested first in exploration when standing at a wall corner
  let s = step();
  assert.equal(s[0], ".lr-cover [data-lean]:enabled");
  assert.equal(s[3], "leaned");
  assert.match(s[1], /Se pencher au coin du mur/);

  // Collapsed cover panel skips lean prompt
  app.coverCollapsed = true;
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.equal(s[4], 11);
  assert.match(s[1], /Pousser la caisse/);
  assert.match(s[2], /Rook \/ Fuse/);

  // Requires move mode before right-clicking obstacle
  app.mode = "shot";
  s = step();
  assert.equal(s[0], "[data-mode=move]");
  assert.match(s[1], /Préparer la poussée/);
  app.mode = "move";

  // Once pushed is marked, it does not repeat
  app.tour.pushed = true;
  app.coverCollapsed = false;
  app.tour.leaned = true;
  s = step();
  assert.doesNotMatch(s[1], /Pousser la caisse/);

  // Fuse can also push
  const fuse = makeAgent("fuse", "Fuse", 6);
  t.team = [fuse];
  app.member = fuse;
  app.party = [fuse];
  app.tour.unit = "fuse";
  app.tour.pushed = false;
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.equal(s[4], 11);
  assert.match(s[1], /Pousser la caisse/);

  // Echo vaults instead of pushing
  const echo = makeAgent("echo", "Echo", 6);
  t.team = [echo];
  app.member = echo;
  app.party = [echo];
  app.tour.unit = "echo";
  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.equal(s[4], 11);
  assert.match(s[1], /Franchir l’obstacle/);
  assert.match(s[2], /Echo \/ Kite/);

  // Kite also vaults
  const kite = makeAgent("kite", "Kite", 6);
  t.team = [kite];
  app.member = kite;
  app.party = [kite];
  app.tour.unit = "kite";
  s = step();
  assert.match(s[1], /Franchir l’obstacle/);

  // Suture (medic) gets neither push nor vault prompt
  const suture = makeAgent("suture", "Suture", 6);
  t.team = [suture];
  app.member = suture;
  app.party = [suture];
  app.tour.unit = "suture";
  s = step();
  assert.doesNotMatch(s[1], /Pousser|Franchir/);

  // 2. Combat: cover is suggested before shooting (free), then lean when no target
  t.order = [{ id: "echo" }];
  t.turn = 0;
  t.team = [echo];
  t.enemies = [{ id: "e1", name: "Hostile", pos: 14, hp: 10, maxHp: 10, enemy: true }];
  app.member = echo;
  app.party = [echo];
  app.tour = { unit: "echo", command: true };
  app.coverCollapsed = false;
  app.tacticalSelection = () => ({ party: [echo], visible: visibleCells(t), movement: [5], targets: [] });
  controls.add("[data-mode=shot]:enabled");

  s = step();
  assert.equal(s[0], ".lr-cover > button:first-child:enabled");
  assert.equal(s[3], "covered");
  assert.match(s[1], /Se mettre à couvert/);
  app.tour.covered = true;

  s = step();
  assert.equal(s[0], ".lr-cover [data-lean]:enabled");
  assert.equal(s[3], "leaned");
  assert.match(s[1], /Se pencher au coin du mur/);
  app.tour.leaned = true;

  s = step();
  assert.equal(s[0], ".lr-canvas-click");
  assert.equal(s[4], 11);
  assert.match(s[1], /Franchir l’obstacle/);
});

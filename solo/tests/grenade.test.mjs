import test from "node:test";
import assert from "node:assert/strict";
import { throwGrenade, inBlast } from "../scripts/game.mjs";

globalThis.Hooks = { once() {} };
const { SoloGame } = await import("../scripts/main.mjs");

function mission() {
  const agent = { id: "a", hp: 30, pos: 8, inCover: true };
  const enemy = { id: "e", hp: 30, pos: 13, enemy: true };
  const t = { width: 7, height: 3, cells: Array(21).fill("."), team: [agent], enemies: [enemy],
    order: [{id:"e"}, {id:"a"}], turn: 0, round: 1, integrity: 100, log: [] };
  t.cells[9] = "c";
  return { t, agent, enemy };
}

test("Priorité au couvert, sans exposer un allié", () => {
  const { t, enemy, agent } = mission();
  const attempt = () => throwGrenade(t, enemy, () => true, () => 0.5);
  agent.inCover = false;
  assert.equal(attempt(), false);
  agent.inCover = true;
  t.enemies.push({hp: 10, pos: 7});
  assert.equal(attempt(), false);
  t.enemies.pop();
  t.team.unshift({hp: 10, pos: 0});
  assert.ok(attempt());
  assert.equal(t.grenade.pos, agent.pos);
  assert.equal(enemy.action, false);
  t.cells[9] = "#";
  assert.equal(inBlast(t, 8, 10), false);
});

test("Explosion au tour suivant malgré la mort du lanceur, sur la case initiale", async () => {
  const { t, enemy, agent } = mission();
  globalThis.foundry = { dice: { Roll: class { evaluate() { return { total: 20 }; } } } };
  const hits = [], effects = [];
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t }, audio: { explosion() { effects.push("son"); } },
    native: { clearShot: () => true,
      animateExplosion(t, pos, sound) { effects.push(pos); sound(); },
      blastDamage(source, target) { hits.push(target.id); return 0; } },
    nextMissionRound() { t.round++; return true; }
  });
  assert.ok(throwGrenade(t, enemy, () => true, () => 0));
  await app.advanceCombat(true);
  assert.equal(app.member, agent);
  assert.deepEqual(hits, []);
  assert.deepEqual(effects, []);
  agent.pos = 11;
  enemy.hp = 0;
  t.team.push({id:"b", hp: 20, pos: 7});
  await app.advanceCombat(true);
  assert.equal(t.round, 2);
  assert.equal(t.grenade, undefined);
  assert.deepEqual(hits, ["b"]);
  assert.deepEqual(effects, [8, "son"]);
});

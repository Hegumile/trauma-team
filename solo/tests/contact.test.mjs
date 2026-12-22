import test from "node:test";
import assert from "node:assert/strict";
import { hasContact } from "../scripts/game.mjs";

test("Un ennemi hors de vue maintient le combat jusqu’à 10 cases incluses", () => {
  const agent = { hp: 1, pos: 0, vision: 7 };
  const enemy = { hp: 1, pos: 10 };
  const t = { width: 12, height: 1, cells: Array(12).fill("."), team: [agent], enemies: [enemy] };
  assert.equal(hasContact(t), false);
  t.order = [{ id: "agent" }];
  assert.equal(hasContact(t), true);
  enemy.pos = 11;
  assert.equal(hasContact(t), false);
  agent.vision = 11;
  assert.equal(hasContact(t), true);
  agent.vision = 7;
  t.team.push({ hp: 1, pos: 1 });
  assert.equal(hasContact(t), true);
  t.team[1].hp = 0;
  assert.equal(hasContact(t), false);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  MORALE_DV,
  canExtractHere,
  canShoot,
  fleeEnemy,
  hasContact,
  isBorderCell,
  isEnemyActive,
  needsMoraleCheck,
  resolveMoraleCheck
} from "../scripts/game.mjs";

test("needsMoraleCheck triggers only for living enemies at or below half HP taking damage", () => {
  const enemy = { id: "e1", enemy: true, hp: 16, maxHp: 30 };
  assert.equal(needsMoraleCheck(enemy, 5), false);

  enemy.hp = 15;
  assert.equal(needsMoraleCheck(enemy, 0), false);
  assert.equal(needsMoraleCheck(enemy, 5), true);

  // Subsequent damage while below half HP keeps triggering until fleeing or dead
  enemy.hp = 10;
  assert.equal(needsMoraleCheck(enemy, 5), true);

  enemy.fleeing = true;
  assert.equal(needsMoraleCheck(enemy, 5), false);

  enemy.fleeing = false;
  enemy.fled = true;
  assert.equal(needsMoraleCheck(enemy, 5), false);

  enemy.fled = false;
  enemy.hp = 0;
  assert.equal(needsMoraleCheck(enemy, 5), false);

  const ally = { id: "a1", enemy: false, hp: 10, maxHp: 30 };
  assert.equal(needsMoraleCheck(ally, 5), false);
});

test("resolveMoraleCheck uses 1d10 + will against MORALE_DV", () => {
  const t = { log: [] };
  const enemy = { id: "e1", name: "Gonk Maelstrom", enemy: true, hp: 12, maxHp: 30, will: 4 };

  const pass = resolveMoraleCheck(t, enemy, 7);
  assert.equal(pass.total, 11);
  assert.equal(pass.dv, MORALE_DV);
  assert.equal(pass.held, true);
  assert.equal(pass.fleeing, false);
  assert.equal(Boolean(enemy.fleeing), false);
  assert.match(t.log[0], /réussit son jet de moral/);

  const fail = resolveMoraleCheck(t, enemy, 6);
  assert.equal(fail.total, 10);
  assert.equal(fail.held, false);
  assert.equal(fail.fleeing, true);
  assert.equal(enemy.fleeing, true);
  assert.match(t.log[0], /rate son jet de moral/);
});

test("fleeEnemy moves away from threats and prefers map border cells", () => {
  const w = 7, h = 3;
  const agent = { id: "a1", hp: 20, pos: w + 3 };
  const enemy = { id: "e1", enemy: true, hp: 10, maxHp: 30, pos: w + 4, move: 2 };
  const t = { width: w, height: h, cells: Array(w * h).fill("."), team: [agent], enemies: [enemy] };

  assert.equal(isBorderCell(t, enemy.pos), false);
  const dest = fleeEnemy(t, enemy);
  assert.equal(dest, w + 6);
  assert.equal(isBorderCell(t, dest), true);

  // When border is out of reach, fleeEnemy moves further away from the player and toward the edge
  const farEnemy = { id: "e2", enemy: true, hp: 10, maxHp: 30, pos: 2 * 9 + 4, move: 1 };
  const farT = { width: 9, height: 5, cells: Array(9 * 5).fill("."), team: [{ id: "a1", hp: 20, pos: 2 * 9 + 3 }], enemies: [farEnemy] };
  const farDest = fleeEnemy(farT, farEnemy);
  assert.notEqual(farDest, farEnemy.pos);
  assert.equal(isBorderCell(farT, farDest), false);
  assert.equal(farDest, 3 * 9 + 4);
});

test("fled enemies stop counting as active for contact, shooting, and extraction", () => {
  const agent = { id: "a1", hp: 20, pos: 0, vision: 7 };
  const enemy = { id: "e1", enemy: true, hp: 10, maxHp: 30, pos: 2, fled: false };
  const t = {
    width: 6, height: 1, cells: Array(6).fill("."),
    team: [agent], enemies: [enemy],
    integrity: 100, medicineUsed: true, carrier: "a1"
  };

  assert.equal(isEnemyActive(enemy), true);
  assert.equal(hasContact(t), true);
  assert.equal(canShoot(t, agent, enemy), true);
  assert.equal(canExtractHere(t), false);

  enemy.fled = true;
  assert.equal(isEnemyActive(enemy), false);
  assert.equal(hasContact(t), false);
  assert.equal(canShoot(t, agent, enemy), false);
  assert.equal(canExtractHere(t), true);
});

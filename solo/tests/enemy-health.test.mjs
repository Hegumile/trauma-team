import test from "node:test";
import assert from "node:assert/strict";
import { enemyHealthStatus } from "../scripts/game.mjs";

test("enemyHealthStatus classe correctement tous les états de santé", () => {
  assert.deepEqual(
    (({ key, label, ratio, hp, maxHp }) => ({ key, label, ratio, hp, maxHp }))(enemyHealthStatus({ hp: 35, maxHp: 35 })),
    { key: "unharmed", label: "Indemne", ratio: 1, hp: 35, maxHp: 35 }
  );
  assert.equal(enemyHealthStatus({ hp: 25, maxHp: 35 }).key, "grazed");
  assert.equal(enemyHealthStatus({ hp: 25, maxHp: 35 }).label, "Touché");
  assert.equal(enemyHealthStatus({ hp: 17, maxHp: 35 }).key, "wounded");
  assert.equal(enemyHealthStatus({ hp: 17, maxHp: 35 }).label, "Blessé");
  assert.equal(enemyHealthStatus({ hp: 8, maxHp: 35 }).key, "critical");
  assert.equal(enemyHealthStatus({ hp: 8, maxHp: 35 }).label, "Critique");
  assert.equal(enemyHealthStatus({ hp: 0, maxHp: 35 }).key, "dead");
  assert.equal(enemyHealthStatus({ hp: 0, maxHp: 35 }).label, "Neutralisé");
});

test("enemyHealthStatus borne les valeurs invalides ou hors limites", () => {
  const negative = enemyHealthStatus({ hp: -5, maxHp: 20 });
  assert.equal(negative.hp, 0);
  assert.equal(negative.ratio, 0);
  assert.equal(negative.key, "dead");

  const over = enemyHealthStatus({ hp: 50, maxHp: 20 });
  assert.equal(over.hp, 20);
  assert.equal(over.ratio, 1);
  assert.equal(over.key, "unharmed");

  const missing = enemyHealthStatus({});
  assert.equal(missing.maxHp, 1);
  assert.equal(missing.hp, 0);
  assert.equal(missing.key, "dead");
});

import test from "node:test";
import assert from "node:assert/strict";
import { buildMission, CONTRACTS, distance, flood, reachable, turretTarget, units, visibleCells } from "../scripts/game.mjs";

test("La Navi laisse les objectifs accessibles dans les trois tailles de carte", () => {
  for (const contract of CONTRACTS) for (let seed = 1; seed <= 100; seed++) {
    const t = buildMission(contract, seed, 0);
    const hull = t.navi.footprint;
    assert.equal(new Set(hull).size, 8);
    assert.equal(Math.min(...hull.map(pos => distance(pos, t.exit, t))), 1);
    const paths = flood(t, t.exit);
    assert.equal(paths.size, t.cells.filter(tile => tile === ".").length - hull.length);
    for (const pos of [t.patient, ...units(t).map(unit => unit.pos)]) assert.ok(paths.has(pos));
    const moves = reachable(t, t.team[0], 12);
    for (const pos of hull) {
      assert.equal(t.cells[pos], ".");
      assert.ok(!paths.has(pos) && !moves.has(pos) && t.seen.includes(pos));
    }
  }
});

test("La tourelle respecte la visibilité, les collisions et la cadence après sauvegarde", () => {
  const t = buildMission(CONTRACTS[0], 42, 0);
  const near = {hp:1, pos:t.exit+1}, far = {hp:1, pos:t.exit+2};
  t.cells[far.pos] = ".";
  t.enemies = [far, {hp:0, pos:t.exit}, near];
  const clear = () => true;
  assert.equal(turretTarget(t, clear), near);
  assert.ok(visibleCells(t).has(near.pos));
  assert.equal(turretTarget(t, (_, enemy) => enemy !== near), far);
  assert.equal(turretTarget(t, () => false), undefined);
  t.navi.lastRound = t.round;
  assert.equal(turretTarget(structuredClone(t), clear), undefined);
  t.round++;
  assert.equal(turretTarget(t, clear), near);
  for (const tile of ["#", "b", "c"]) {
    t.cells[t.exit] = tile;
    assert.equal(turretTarget(t, clear), undefined);
  }
});

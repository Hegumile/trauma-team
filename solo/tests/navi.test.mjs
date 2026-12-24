import test from "node:test";
import assert from "node:assert/strict";
import { balconyZone, buildMission, canExtract, canShoot, CONTRACTS, distance, flood, indexOf, reachable, turretTarget, units, visibleCells } from "../scripts/game.mjs";

test("La Navi laisse voir les personnages mais bloque leurs tirs dans les deux sens", () => {
  const member = { hp: 1, pos: 5 }, enemy = { hp: 1, pos: 9 };
  const t = { width: 5, height: 3, cells: Array(15).fill("."), team: [member],
    navi: { pos: 6, footprint: [6, 7] }, enemies: [enemy] };
  assert.ok(visibleCells(t, false).has(enemy.pos));
  assert.equal(canShoot(t, member, enemy), false);
  assert.equal(canShoot(t, enemy, member), false);
  assert.equal(canShoot(t, member, { hp: 1, pos: 0 }), true);
  assert.equal(canShoot(t, { hp: 1, pos: 0 }, { hp: 1, pos: 12 }), false);
  assert.equal(turretTarget({ ...t, round: 1, navi: { ...t.navi, vision: 5 } }, () => true), enemy);
});

test("La Navi laisse les objectifs accessibles dans les trois tailles de carte", () => {
  for (const contract of CONTRACTS) for (let seed = 1; seed <= 100; seed++) {
    const t = buildMission(contract, seed, 0);
    const hull = t.navi.footprint;
    assert.equal(new Set(hull).size, 8);
    assert.equal(Math.min(...hull.map(pos => distance(pos, t.exit, t))), 1);
    const paths = flood(t, t.exit);
    assert.equal(paths.size, t.cells.filter(tile => tile === ".").length - hull.length);
    for (const pos of [t.client, ...units(t).map(unit => unit.pos)]) assert.ok(paths.has(pos));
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
    assert.equal(turretTarget(t, clear), tile === "#" ? undefined : near);
  }
});

test("Embarquement tout autour de la Navi, coins compris", () => {
  const carrier = {id: 1, hp: 1};
  const t = {width: 6, height: 6, integrity: 1, team: [carrier], carrier: 1,
    exit: 13, navi: {footprint: [14,15,20,21]}};
  for (let pos = 0; pos < 36; pos++) {
    carrier.pos = pos;
    assert.equal(canExtract(t), [7,8,9,10,13,16,19,22,25,26,27,28].includes(pos));
  }
});

test("Le tuto garde Iris à distance de la Navi avec un retour possible", () => {
  const contract = {...CONTRACTS.find(c => c.id === "tanner"), roundLimit:22};
  for (let seed = 0; seed < 100; seed++) {
    const t = buildMission(contract,seed,0);
    assert.ok(distance(t.exit,t.client,t) >= 10, String(seed));
    assert.ok(flood(t,t.exit).get(t.client) <= 30, String(seed));
    assert.equal(t.victims.find(v => v.id === "client").pos,t.client);
    assert.equal(new Set(t.victims.map(v => v.pos)).size,t.victims.length);
  }
});

test("La zone de la Navi forme un balcon ouvert sur le précipice", () => {
  for (const contract of CONTRACTS) for (let seed = 1; seed <= 20; seed++) {
    const t = buildMission(contract, seed, 0);
    const balcony = balconyZone(t);
    assert.ok(balcony);
    assert.equal(balcony.side, "left");
    assert.equal(balcony.top, 0);
    assert.equal(balcony.bottom, t.height - 1);
    assert.equal(balcony.ledgeX, t.navi.x + t.navi.width);
    for (const pos of t.navi.footprint) {
      assert.ok(balcony.abyssCells.has(pos));
    }
    for (let y = 0; y < t.height; y++) for (let x = 0; x < balcony.ledgeX; x++) {
      const pos = indexOf(x, y, t);
      assert.ok(t.cells[pos] === "#" || t.navi.footprint.includes(pos));
      assert.ok(balcony.abyssCells.has(pos));
    }
  }
});

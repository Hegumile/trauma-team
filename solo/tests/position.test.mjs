import test from "node:test";
import assert from "node:assert/strict";
import { firingPosition } from "../scripts/rules.mjs";

const enemy = { pos: 0, gun: "pistol", ammo: 5 };
const choose = (gun, enemies = [enemy], clear = () => true) =>
  firingPosition({ pos: 4, gun }, [6, 10, 30], enemies, unit => unit.gun,
    (a,b) => Math.abs(a-b), clear);

test("rifle favours distance against a pistol, equal pistols favour staying close", () => {
  assert.equal(choose("assaultRifle"), 30);
  assert.equal(choose("pistol"), 4);
});

test("avoid a second line of fire while keeping a target", () => {
  const second = { ...enemy, pos: 34 };
  assert.equal(choose("assaultRifle", [enemy, second],
    (a,b) => a.pos !== 34 && b.pos !== 34 || a.pos !== 10 && b.pos !== 10), 10);
});

test("no marker without a clear shot or known weapon table", () => {
  assert.equal(choose("pistol", [enemy], () => false), undefined);
  assert.equal(choose("custom"), undefined);
});

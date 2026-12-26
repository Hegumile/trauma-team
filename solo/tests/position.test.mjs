import test from "node:test";
import assert from "node:assert/strict";
import { firingPosition, standardDV } from "../scripts/rules.mjs";

const enemy = { pos: 0, gun: "pistol", ammo: 5 };
const choose = (gun, enemies = [enemy], clear = () => true) =>
  firingPosition({ pos: 4, gun }, [6, 10, 30], enemies, unit => unit.gun,
    (a,b) => Math.abs(a-b), clear);

test("getting closer never increases DV for firearms", () => {
  const distances = [4, 10, 20, 40, 80, 150, 300, 600];
  const firearms = [
    "pistol", "medPistol", "heavyPistol", "vHeavyPistol",
    "smg", "heavySmg", "shotgun",
    "assaultRifle", "sniperRifle", "grenadeLauncher", "rocketLauncher"
  ];
  for (const gun of firearms) {
    let previous = 0;
    for (const meters of distances) {
      const dv = standardDV(gun, meters);
      if (dv === null) break;
      assert.ok(dv >= previous, `${gun} à ${meters}m (SD ${dv}) ne doit pas être plus facile qu’à plus courte portée (SD ${previous})`);
      previous = dv;
    }
  }
  assert.equal(standardDV("smg", 4), 10);
  assert.equal(standardDV("smg", 10), 11);
  assert.equal(standardDV("assaultRifle", 4), 8);
  assert.equal(standardDV("assaultRifle", 10), 9);
  assert.equal(standardDV("assaultRifle", 20), 10);
  assert.equal(standardDV("assaultRifle", 40), 11);
  assert.equal(standardDV("sniperRifle", 4), 9);
  assert.equal(standardDV("sniperRifle", 10), 10);
  assert.equal(standardDV("sniperRifle", 20), 11);
  assert.equal(standardDV("sniperRifle", 40), 12);
  assert.equal(standardDV("sniperRifle", 80), 13);
  assert.equal(standardDV("grenadeLauncher", 4), 11);
  assert.equal(standardDV("grenadeLauncher", 10), 12);
  assert.equal(standardDV("grenadeLauncher", 20), 13);
  assert.equal(standardDV("rocketLauncher", 4), 10);
  assert.equal(standardDV("rocketLauncher", 10), 11);
  assert.equal(standardDV("rocketLauncher", 20), 12);
  assert.equal(standardDV("rocketLauncher", 40), 13);
  assert.equal(standardDV("bow", 4), 13);
  assert.equal(standardDV("bow", 10), 11);
});

test("rifle favours distance against a pistol, equal rifles and pistols favour staying close", () => {
  assert.equal(choose("assaultRifle"), 30);
  assert.equal(choose("pistol"), 4);
  assert.equal(choose("assaultRifle", [{ pos: 0, gun: "assaultRifle", ammo: 5 }]), 4);
});

test("sniper favours distance against a pistol instead of backing off only to lower its own DV", () => {
  assert.equal(
    firingPosition({ pos: 4, gun: "sniperRifle" }, [6, 10, 30, 80], [{ pos: 0, gun: "pistol", ammo: 5 }],
      unit => unit.gun, (a, b) => Math.abs(a - b), () => true),
    80
  );
  assert.equal(
    firingPosition({ pos: 4, gun: "sniperRifle" }, [6, 10, 30, 80], [{ pos: 0, gun: "sniperRifle", ammo: 5 }],
      unit => unit.gun, (a, b) => Math.abs(a - b), () => true),
    4
  );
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

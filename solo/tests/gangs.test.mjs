import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  GANGS,
  GANG_WEAPONS,
  TACTIC_PROFILES,
  gangsForArea,
  pickGangForArea,
  pickGangEnemies,
  enemyProfileById,
  enemyWeaponLabels,
  selectEnemyTarget,
  gangSprite,
  tacticFor
} from "../scripts/gangs.mjs";
import { QUARTERS, buildMission, rng, throwGrenade, distance, isMedic, coverBonus, canEnemyAttack } from "../scripts/game.mjs";
import { standardDV, weaponTable } from "../scripts/rules.mjs";
import { buildAttack, readSheet } from "../scripts/cpr.mjs";

test("Chaque quartier de Night City possède au moins un gang Cyberpunk 2077", () => {
  for (const quarter of QUARTERS) {
    const local = gangsForArea(quarter.area);
    assert.ok(local.length >= 1, "Aucun gang pour " + quarter.area);
    for (const gang of local) {
      assert.ok(gang.areas.includes(quarter.area), gang.name + " ne couvre pas " + quarter.area);
    }
  }
});

test("Chaque gang possède 3 profils distincts, armes valides et sprites existants", () => {
  assert.ok(GANGS.length >= 7);
  const seenProfiles = new Set();
  for (const gang of GANGS) {
    assert.equal(gang.enemies.length, 3, gang.name + " devrait avoir 3 profils");
    const spriteRel = gang.sprite.replace(/^systems\/trauma-team\//, "");
    assert.ok(fs.existsSync(path.resolve(spriteRel)), "Sprite manquant : " + spriteRel);
    for (const enemy of gang.enemies) {
      assert.ok(!seenProfiles.has(enemy.id), "Profil dupliqué : " + enemy.id);
      seenProfiles.add(enemy.id);
      const weapon = GANG_WEAPONS[enemy.weapon];
      assert.ok(weapon, "Arme introuvable : " + enemy.weapon);
      assert.notEqual(standardDV(weapon.type, 10), undefined, "Table DV manquante pour " + weapon.type);
      assert.equal(enemy.stats.length, 10);
      assert.ok(TACTIC_PROFILES[enemy.tactic], "Tactique inconnue : " + enemy.tactic);
      assert.ok(enemyProfileById(enemy.id));
    }
  }
});

test("Une mission ne contient qu'un seul gang, toujours présent dans son quartier", () => {
  for (const quarter of QUARTERS) {
    const allowed = new Set(gangsForArea(quarter.area).map(g => g.id));
    for (const seed of [101, 202, 303, 404, 505]) {
      const contract = {
        id: "test-" + quarter.area,
        client: "Test",
        ...quarter,
        priority: "Platine",
        threats: 4,
        difficulty: 3,
        roundLimit: 40,
        triage: ["hémorragie"]
      };
      const tactical = buildMission(contract, seed, 0);
      assert.ok(allowed.has(tactical.gang), "Gang invalide " + tactical.gang + " à " + quarter.area);
      assert.equal(tactical.enemies.length, 4);
      const missionGangs = new Set(tactical.enemies.map(e => e.gang));
      assert.equal(missionGangs.size, 1, "Plusieurs gangs dans la même mission à " + quarter.area);
      assert.equal([...missionGangs][0], tactical.gang);
      for (const enemy of tactical.enemies) {
        const profile = enemyProfileById(enemy.profileId);
        assert.equal(profile.gangId, tactical.gang);
        assert.equal(gangSprite(enemy), profile.sprite);
      }
    }
  }
});

test("Correspondance territoriale emblématique de Cyberpunk 2077", () => {
  assert.equal(pickGangForArea("Northside Industrial District", rng(1)).id, "maelstrom");
  assert.equal(pickGangForArea("The Glen", rng(1)).id, "valentinos");
  assert.equal(pickGangForArea("Arroyo", rng(1)).id, "sixth-street");
  assert.equal(pickGangForArea("Coast View", rng(1)).id, "voodoo-boys");
  assert.equal(pickGangForArea("West End Estate", rng(1)).id, "animals");
  assert.equal(pickGangForArea("Corpo Plaza", rng(1)).id, "arasaka");
  assert.equal(pickGangForArea("Japan Town", rng(1)).id, "tyger-claws");
});

test("Les tactiques modifient le choix de cible et la probabilité de grenade", () => {
  const t = { width: 10, height: 10, cells: Array(100).fill("."), carrier: "rook", round: 1, team: [], enemies: [] };
  const rookie = { id: "rook", pos: 2, hp: 30, inCover: false };
  const medic = { id: "suture", medic: true, pos: 5, hp: 20, inCover: true };
  const scout = { id: "echo", pos: 8, hp: 10, inCover: false };
  t.team = [rookie, medic, scout];
  const candidates = [rookie, medic, scout];

  assert.equal(selectEnemyTarget(t, { pos: 0, tactic: "rusher" }, candidates, distance, isMedic, coverBonus).id, "rook");
  assert.equal(selectEnemyTarget(t, { pos: 0, tactic: "marksman" }, candidates, distance, isMedic, coverBonus).id, "suture");
  assert.equal(selectEnemyTarget(t, { pos: 0, tactic: "sniper" }, candidates, distance, isMedic, coverBonus).id, "rook");
  assert.equal(selectEnemyTarget(t, { pos: 0, tactic: "opportunist" }, candidates, distance, isMedic, coverBonus).id, "echo");

  const scav = { id: "hostile-0", name: "Pilleur", pos: 1, tactic: "opportunist", hp: 1 };
  assert.equal(throwGrenade(t, scav, () => true, () => 0), false);
  const supp = { id: "hostile-1", name: "Appui", pos: 1, tactic: "suppressor", hp: 1 };
  assert.equal(tacticFor(supp).grenadeCovered, 0.8);
});

test("pickGangEnemies adapte les profils au niveau de contrat", () => {
  const gang = GANGS.find(g => g.id === "arasaka");
  const silver = pickGangEnemies(gang, 2, 1, rng(42));
  assert.equal(silver.length, 2);
  assert.ok(silver.every(e => e.gang === "arasaka"));
  const gold = pickGangEnemies(gang, 3, 2, rng(42));
  assert.equal(gold.at(-1).profileId, "arasaka-sniper");
});

test("Seuls Briseur Maelstrom, Brute Animal's et Exécuteur Tyger Claws ont une arme de corps à corps", () => {
  const withMelee = GANGS.flatMap(g => g.enemies).filter(e => e.meleeWeapon).map(e => e.id).sort();
  assert.deepEqual(withMelee, ["animal-bruiser", "maelstrom-enforcer", "tyger-claw-enforcer"]);
  assert.deepEqual(enemyWeaponLabels({ profileId: "tyger-claw-enforcer" }), ["Pistolet très lourd", "Lames Mantis — Corps à corps"]);
  assert.deepEqual(enemyWeaponLabels({ profileId: "maelstrom-enforcer" }), ["Budget Arms Carnage — Fusil à pompe", "Lames Mantis — Corps à corps"]);
  assert.deepEqual(enemyWeaponLabels({ profileId: "animal-bruiser" }), ["Fusil à pompe", "Bras de gorille — Corps à corps"]);
  assert.deepEqual(enemyWeaponLabels({ profileId: "maelstrom-cyborg" }), ["Fusil d’assaut"]);

  const t = { width: 5, height: 5, cells: Array(25).fill("."), team: [], enemies: [] };
  const enemy = { id: "hostile-0", pos: 12, hp: 20 };
  const adjacent = { id: "rook", pos: 13, hp: 20 };
  const distant = { id: "echo", pos: 14, hp: 20 };
  assert.equal(canEnemyAttack(t, enemy, adjacent), true);
  assert.equal(canEnemyAttack(t, enemy, distant), true);
});

test("Les armes spéciales ennemies (dont Budget Arms Carnage) utilisent la table DV de leur type", () => {
  assert.equal(GANG_WEAPONS.carnage.type, "shotgun");
  assert.equal(weaponTable(GANG_WEAPONS.carnage.type), "DV Shotgun (Slug)");
  for (const meters of [4, 10, 20, 40, 80, 150]) {
    assert.equal(standardDV(GANG_WEAPONS.carnage.type, meters), standardDV("shotgun", meters));
  }
  assert.equal(weaponTable(GANG_WEAPONS.satara.type), weaponTable("shotgun"));
  assert.equal(weaponTable(GANG_WEAPONS.masamune.type), weaponTable("assaultRifle"));
  assert.equal(weaponTable(GANG_WEAPONS.shingen.type), weaponTable("smg"));
  assert.equal(weaponTable(GANG_WEAPONS.grad.type), weaponTable("sniperRifle"));
});

test("readSheet calcule minAmmo et buildAttack évite le crash si createRoll retourne null ou si la rafale manque de munitions", async () => {
  const autoWeapon = {
    id: "rifle",
    name: "Fusil d’assaut",
    system: {
      isRanged: true,
      equipped: "equipped",
      weaponType: "assaultRifle",
      fireModes: { autoFire: 4, suppressiveFire: true },
      magazine: { value: 5, max: 25 }
    },
    getFlag: () => true,
    getUpgradedMagazine: () => 20,
    getInstalledItems: () => [{ system: { amount: 0 } }],
    update() {},
    createRoll: () => null
  };
  const enemyActor = {
    system: { externalData: {}, derivedStats: { hp: { value: 20, max: 20 } } },
    itemTypes: { weapon: [autoWeapon], skill: [] },
    getStat: () => 6,
    getArmorPenaltyMods: () => 0
  };
  const unit = {};
  readSheet(unit, enemyActor);
  assert.equal(unit.ammo, 5);
  assert.equal(unit.minAmmo, 10);
  assert.equal(unit.reserve, 0);

  const victim = { actor: { getStat: () => 5, itemTypes: { skill: [] } } };
  assert.equal(await buildAttack({ actor: enemyActor }, victim, 10, false, true, false), null);

  const pistol = {
    ...autoWeapon,
    system: {
      isRanged: true,
      equipped: "equipped",
      weaponType: "heavyPistol",
      fireModes: { autoFire: 0, suppressiveFire: false },
      magazine: { value: 1, max: 8 }
    }
  };
  const pistolActor = { ...enemyActor, itemTypes: { weapon: [pistol], skill: [] } };
  assert.equal(await buildAttack({ actor: pistolActor }, victim, 10, false, true, false), null);
});

test("Les ennemis ont une armure réduite et une défense abaissée de 2 points", async () => {
  for (const gang of GANGS) {
    for (const enemy of gang.enemies) {
      assert.ok(enemy.sp <= 7, enemy.id + " devrait avoir au plus 7 PA");
    }
  }
  const item = {
    system: { isRanged: true, equipped: "equipped", weaponType: "heavyPistol", magazine: { value: 8 } },
    getFlag: () => true, update() {},
    createRoll: () => ({ roll() {}, resultTotal: 8 })
  };
  const source = { actor: { system: { externalData: {} }, itemTypes: { weapon: [item] } } };
  const target = { actor: { getStat: () => 6, itemTypes: { skill: [] } } };
  const vsAlly = await buildAttack(source, target, 4, false, false, false);
  const vsEnemy = await buildAttack(source, target, 4, false, false, true);
  assert.equal(vsEnemy.defense, vsAlly.defense - 2);
});

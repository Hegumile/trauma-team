import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { CONTRACTS, QUARTERS, buildMission, randomMission, newRun, pickChoice, report } from "../scripts/game.mjs";
import { assignPlan, contractsFor, dispatchContracts } from "../scripts/operations.mjs";
import { validateCampaign } from "../scripts/editor.mjs";

const mission = { ...CONTRACTS[0], id: "mission-test", successNode: "merci", failureNode: "perte" };
const library = { contracts: [mission] };
const choice = { label: "Décoller", action: "dispatch", missionId: mission.id, next: "suite" };
const campaign = {
  version: 1, title: "Test", start: "appel",
  nodes: ["appel", "merci", "perte", "suite"].map(id => ({
    id, title: id, speaker: "", text: "", choices: id === "appel" ? [choice] : []
  }))
};

test("Les quartiers ont des coordonnées distinctes et un décor disponible", () => {
  assert.equal(QUARTERS.length, 17);
  assert.equal(new Set(QUARTERS.map(q => q.pin.join(","))).size, 17);
  for (const {area, pin, theme} of QUARTERS) {
    assert.ok(!["Watson", "City Center", "Westbrook", "Heywood", "Pacifica", "Santo Domingo", "Badlands"].includes(area));
    assert.ok(pin.every(n => n > 0 && n < 100));
    assert.ok(existsSync(new URL("../assets/terrain/" + theme + "-0.png", import.meta.url)));
  }
});

test("Les anciens contrats retrouvent leur quartier sans perdre les personnalisations", () => {
  const old = { ...mission, area: "City Center", pin: [53, 47.5] };
  const migrated = contractsFor({ contracts: [old] }).at(-1);
  assert.equal(migrated.area, "Corpo Plaza");
  assert.deepEqual(migrated.pin, [55.2, 48.4]);
  assert.equal(migrated.successNode, "merci");
  assert.equal(old.area, "City Center");
});

test("Un choix lié impose sa mission et permet les deux retours ou la destination par défaut", () => {
  const saved = validateCampaign(JSON.parse(JSON.stringify(campaign)));
  for (const success of [true, false]) {
    const run = newRun(saved);
    run.campaign = saved;
    pickChoice(run, saved.nodes[0].choices[0]);
    assert.equal(run.phase, "dispatch");
    assert.deepEqual(dispatchContracts(library, run.missionId), [mission]);
    report(run, mission, success, "Test");
    assert.equal(run.node, success ? "merci" : "perte");
    pickChoice(run, { action: "dispatch", next: "suite" });
    assert.equal(dispatchContracts(library, run.missionId).length, 4);
    report(run, CONTRACTS[0], success, "Test");
    assert.equal(run.node, "suite");
  }
  assert.equal(dispatchContracts({}, mission.id).length, 3);
});

test("La transition aléatoire survit à l’export et respecte le retour du dialogue", () => {
  const draft = structuredClone(campaign);
  const transition = draft.nodes[0].choices[0];
  transition.action = "random";
  assert.throws(() => validateCampaign(draft));
  delete transition.missionId;
  const saved = validateCampaign(JSON.parse(JSON.stringify(draft)));
  for (const success of [true, false]) {
    const run = { ...newRun(saved), campaign: saved };
    pickChoice(run, saved.nodes[0].choices[0], library);
    assert.equal(run.phase, "dispatch");
    const restored = JSON.parse(JSON.stringify(run));
    const contract = restored.randomMission;
    assert.deepEqual(buildMission(contract, contract.seed, 0),
      buildMission(run.randomMission, run.randomMission.seed, 0));
    report(restored, contract, success, "Test");
    assert.equal(restored.node, "suite");
    pickChoice(restored, { action: "dispatch", next: "suite" });
    assert.equal(restored.randomMission, undefined);
  }
});

test("Le tirage dissocie client, quartier et difficulté et fige le plan personnalisé", () => {
  const rows = ["e......", ...Array(5).fill("......."), "......p"];
  const client = { ...mission, client: "Test", clientImage: "assets/test.png" };
  const data = { contracts: [client], plans: [{ id: "test", name: "Toit", rows }] };
  for (const [index, tier] of CONTRACTS.entries()) {
    const rolls = [index / 3, 0.99, 0, 0, 0.99];
    const contract = randomMission(data, () => rolls.shift() ?? 0.5);
    assert.equal(contract.client, "Malik Vega");
    assert.equal(contract.clientImage, undefined);
    assert.equal(contract.portrait, undefined);
    assert.equal(contract.successNode, undefined);
    assert.equal(contract.area, QUARTERS[0].area);
    assert.deepEqual(contract.pin, QUARTERS[0].pin);
    assert.equal(contract.priority, tier.priority);
    assert.equal(contract.reward, tier.reward);
    assert.equal(contract.difficulty, index + 1);
    assert.equal(contract.planName, "Toit");
    assert.notEqual(contract.plan, rows);
    const tactical = buildMission(contract, contract.seed, 0);
    assert.equal(tactical.width, 7);
    assert.equal(tactical.enemies.length, [4, 6, 8][index]);
  }
});

test("Le didacticiel du plan complète les phases du contrat sans modifier le brouillon", () => {
  const contract = { ...mission, planId: "toit", tutorials: { flight: true, tactical: false } };
  const plan = { id: "toit", rows: ["..."], tutorials: { tactical: true } };
  const snapshot = assignPlan(contract, { plans: [plan] });
  assert.deepEqual(snapshot.tutorials, { flight: true, tactical: true });
  assert.equal(contract.tutorials.tactical, false);
  assert.equal(assignPlan(mission, {}).tutorials, undefined);
  assert.equal(randomMission({ plans: [plan] }, () => 0.9).tutorials.tactical, true);
});

test("Le didacticiel narratif reste attaché à la scène après import", () => {
  const draft = structuredClone(campaign);
  draft.nodes[0].tutorials = { novel: true };
  const imported = validateCampaign(JSON.parse(JSON.stringify(draft)));
  assert.equal(imported.nodes[0].tutorials.novel, true);
  assert.equal(imported.nodes[1].tutorials, undefined);
});

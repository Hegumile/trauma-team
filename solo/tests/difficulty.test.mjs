import test from "node:test";
import assert from "node:assert/strict";
import { modes, modeFor, newRun, careChallenge, careDefaults } from "../scripts/game.mjs";
import { prepare } from "../scripts/preparation.mjs";

test("Anciennes sauvegardes et modes inconnus conservent le réglage standard", () => {
  for (const run of [{}, {mode:"unknown"}, newRun({})]) {
    assert.equal(modeFor(run).id, "normal");
  }
});

test("Le mode sauvegardé conserve une minute de préparation et ajuste les tirs et les soins indépendamment du contrat", () => {
  const contract = { difficulty: 2, threats: 3 };
  const base = careChallenge(0, contract);
  assert.equal(modes.length, 3);
  for (const [id, accuracy, time] of [["easy", -2, 1.3], ["normal", 0, 1], ["hard", 2, .8]]) {
    const mode = modeFor(JSON.parse(JSON.stringify(newRun({}, id))));
    assert.equal(mode.accuracy, accuracy);
    assert.equal(prepare({mode:id},0).deadline, 60_000);
    const pulse = careChallenge(0, contract, careDefaults, mode.time);
    assert.equal(pulse.reaction, base.reaction * time);
    assert.equal(pulse.timing.duration, base.timing.duration * time);
  }
});

test("Changer de difficulté pendant la préparation conserve la mission et enregistre le choix", async () => {
  globalThis.Hooks = { once() {} };
  const { SoloGame } = await import("../scripts/main.mjs");
  const run = { ...newRun({}), phase:"flight", flight:prepare({},0) };
  let saved;
  globalThis.game = { settings:{ set:(_, key, value) => { saved = structuredClone(value); } } };
  const app = Object.assign(Object.create(SoloGame.prototype), { run,
    chooseMode:async () => { return "hard"; } });
  await app.changeMode({});
  assert.equal(saved.mode, "hard");
  assert.equal(saved.flight.deadline, 60_000);
  app.chooseMode = async () => "";
  await app.changeMode({});
  assert.deepEqual(run, saved);
});

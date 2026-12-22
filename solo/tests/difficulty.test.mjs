import test from "node:test";
import assert from "node:assert/strict";
import { modes, modeFor, newRun, careChallenge, careDefaults } from "../scripts/game.mjs";
import { FlightGame } from "../scripts/flight.mjs";

test("Anciennes sauvegardes et modes inconnus conservent le réglage standard", () => {
  for (const run of [{}, {mode:"unknown"}, newRun({})]) {
    assert.equal(modeFor(run).id, "normal");
  }
});

test("Le mode sauvegardé ajuste le trafic, les tirs et les soins indépendamment du contrat", () => {
  const contract = { difficulty: 2, threats: 3 };
  const base = careChallenge(0, contract);
  assert.equal(modes.length, 3);
  for (const [id, traffic, accuracy, time] of [["easy", .75, -2, 1.3], ["normal", 1, 0, 1], ["hard", 1.25, 2, .8]]) {
    const mode = modeFor(JSON.parse(JSON.stringify(newRun({}, id))));
    assert.equal(mode.accuracy, accuracy);
    const flight = {time:0, steer(){}, settings:{density:100, traffic:100}, tier:2,
      nextWave:5, trafficFactor:mode.traffic, obstacles:[], delay:100};
    FlightGame.prototype.step.call(flight, 1);
    assert.equal(flight.nextWave, 5 - traffic);
    const pulse = careChallenge(0, contract, careDefaults, mode.time);
    assert.equal(pulse.reaction, base.reaction * time);
    assert.equal(pulse.timing.duration, base.timing.duration * time);
  }
});

test("Changer de difficulté en vol conserve la mission et enregistre le choix", async () => {
  globalThis.Hooks = { once() {} };
  const { SoloGame } = await import("../scripts/main.mjs");
  const run = { ...newRun({}), phase:"flight", flight:{misses:2} };
  let saved;
  globalThis.game = { settings:{ set:(_, key, value) => { saved = structuredClone(value); } } };
  const flightGame = { pause(value){ this.paused = value; } };
  const app = Object.assign(Object.create(SoloGame.prototype), { run, flightGame,
    chooseMode:async () => { assert.equal(flightGame.paused, true); return "hard"; } });
  await app.changeMode({});
  assert.equal(saved.mode, "hard");
  assert.equal(saved.flight.misses, 2);
  assert.equal(flightGame.trafficFactor, 1.25);
  assert.equal(flightGame.paused, false);
  app.chooseMode = async () => "";
  await app.changeMode({});
  assert.deepEqual(run, saved);
});

import test from "node:test";
import assert from "node:assert/strict";
import {newRun, triageStep} from "../scripts/game.mjs";

const contract = {client:"Test", threats:2, reward:200, triage:["choc","choc"]};

test("Deux soins manqués entraînent le décès et un malus unique", () => {
  const run = newRun({});
  run.care = {step:0, integrity:100};
  triageStep(run, contract, "choc", {timedOut:true});
  assert.equal(run.credits, 0);
  triageStep(run, contract, "autre", {position:0.37});
  assert.equal(run.history[0].success, false);
  assert.match(run.history[0].reason, /décédé/);
  assert.equal(run.history[0].reward, -200);
  assert.equal(run.credits, -200);
});

for (const integrity of [1,100]) {
  test("Un soin réussi puis un échec avec vitalité initiale de "+integrity, () => {
    const run = newRun({});
    run.care = {step:0, integrity};
    triageStep(run, contract, "choc", {position:0.64});
    triageStep(run, contract, "choc", {timedOut:true});
    assert.equal(run.history[0].success, integrity === 100);
    assert.equal(run.credits, integrity === 100 ? 200 : -200);
  });
}

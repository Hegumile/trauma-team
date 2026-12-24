import test from "node:test";
import assert from "node:assert/strict";
import { treatAlly, fieldCareCost } from "../scripts/game.mjs";

function setup() {
  const medic = {id:"suture", hp:15, maxHp:30, action:true, pos:0};
  const ally = {id:"kite", hp:12, maxHp:30, pos:1};
  const tactical = {team:[medic, ally], log:[], width:8};
  return {medic, ally, run:{credits:100, tactical}};
}

test("Le médecin dépense une action et paie une seule fois", () => {
  const {medic, ally, run} = setup();
  assert.equal(treatAlly(run, medic, ally.id), ally);
  treatAlly(run, medic, ally.id);
  assert.equal(ally.hp, 22);
  assert.equal(run.credits, 100 - fieldCareCost);
  assert.equal(medic.action, false);
});

test("Le soin respecte le maximum de PV avec le solde exact", () => {
  const {medic, ally, run} = setup();
  ally.hp = 29;
  run.credits = fieldCareCost;
  treatAlly(run, medic, ally.id);
  assert.equal(ally.hp, 30);
  assert.equal(run.credits, 0);
});

test("Un soin impossible ne coûte rien", () => {
  for (const change of [
    ({run}) => run.credits = fieldCareCost - 1,
    ({ally}) => ally.pos = 3,
    ({ally}) => ally.hp = 0,
    ({ally}) => ally.hp = ally.maxHp,
    ({medic}) => medic.medic = false,
    ({run, ally}) => Object.assign(run.tactical, {order:[ally], turn:0}),
    ({run}) => run.tactical.pendingTriage = {}
  ]) {
    const state = setup();
    change(state);
    const {medic, ally, run} = state;
    const before = structuredClone(run);
    treatAlly(run, medic, medic.id);
    treatAlly(run, medic, ally.id);
    assert.deepEqual(run, before);
  }
});

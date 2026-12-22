import test from "node:test";
import assert from "node:assert/strict";
import { buildMission, CONTRACTS, flood, units, identifyVictim, resolveVictim, scout } from "../scripts/game.mjs";

test("Victim pools are reachable, distinct and concealed even in sight", () => {
  const counts = new Set();
  for (let seed = 0; seed < 24; seed++) {
    const t = buildMission(CONTRACTS[0], seed, 0);
    counts.add(t.victims.length);
    const paths = flood(t, t.exit);
    const occupied = new Set(units(t).map(u => u.pos));
    for (const v of t.victims) {
      assert.ok(paths.has(v.pos) && !occupied.has(v.pos));
      occupied.add(v.pos);
    }
    const clients = t.victims.filter(v => v.id === "client");
    assert.equal(clients.length, 1);
    assert.ok(clients[0].insured);
    assert.equal(clients[0].pos, t.client);
    const agent = t.team[0];
    agent.pos = t.client;
    scout(t);
    assert.equal(t.found, false);
    identifyVictim(t, agent, "client");
    assert.equal(t.found, true);
  }
  assert.ok(counts.size > 1);
});

for (const [insured, stabilize, credits, humanity] of [
  [true, true, 200, 0], [true, false, 100, -1],
  [false, true, 100, 1], [false, false, 200, -1]
]) test("Triage once after identification: " + JSON.stringify({ insured, stabilize }), () => {
  const t = buildMission(CONTRACTS[0], 42, 0);
  const v = t.victims.find(v => v.id !== "client");
  v.insured = insured;
  const agent = t.team[0];
  agent.action = true;
  identifyVictim(t, agent, v.id);
  assert.equal(v.identified, false);
  agent.pos = v.pos;
  const run = { tactical:t, credits:200 };
  resolveVictim(run, agent, v.id, stabilize);
  assert.equal(v.stabilized, null);
  identifyVictim(t, agent, v.id);
  assert.equal(t.found, false);
  resolveVictim(run, agent, v.id, stabilize);
  assert.equal(agent.action, false);
  const saved = JSON.parse(JSON.stringify(run));
  saved.tactical.team[0].action = true;
  resolveVictim(saved, saved.tactical.team[0], v.id, !stabilize);
  assert.equal(saved.credits, credits);
  for (const {id} of t.team) {
    const delta = (saved.personnel?.[id]?.humanity ?? 50) - 50;
    assert.equal(Math.sign(delta), humanity);
    assert.ok(Math.abs(delta) <= 6);
  }
  assert.equal(saved.personnel?.patch, undefined);
  assert.equal(saved.tactical.victims.find(entry => entry.id === v.id).stabilized, stabilize);
});

globalThis.Hooks = { once() {} };
const { SoloGame } = await import("../scripts/main.mjs");

for (const success of [true, false]) test("Client transport after medical roll: " + success, async () => {
  const t = buildMission(CONTRACTS[0], 42, 0);
  const agent = t.team[0];
  Object.assign(agent, { pos:t.client, medic:true, action:true });
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run:{ tactical:t, credits:200 },
    transaction: change => change(),
    native:{ stabilize:async () => ({ success }) }
  });
  await app.lift();
  assert.equal(t.carrier, null);
  identifyVictim(t, agent, "client");
  await app.stabilize();
  assert.equal(app.run.credits, 200);
  assert.equal(agent.action, false);
  agent.action = true;
  await app.lift();
  assert.equal(t.carrier, agent.id);
  assert.equal(app.run.credits, success ? 200 : 100);
  const value = app.run.personnel?.[agent.id]?.humanity ?? 50;
  assert.ok(success ? value === 50 : value >= 44 && value <= 49);
});

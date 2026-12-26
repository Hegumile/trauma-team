import test from "node:test";
import assert from "node:assert/strict";
import { buildMission, CONTRACTS, CREW, flood, units, nearbyVictims, identifyVictim, resolveVictim, scout } from "../scripts/game.mjs";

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
    const agent = t.team[1];
    agent.action = true;
    agent.pos = t.client;
    scout(t);
    assert.equal(t.found, false);
    identifyVictim(t, agent, "client");
    assert.equal(t.found, true);
    assert.match(t.log[0], /Client identifié/);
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
  const agent = t.team[1];
  agent.action = true;
  identifyVictim(t, agent, v.id);
  assert.equal(v.identified, false);
  agent.pos = v.pos;
  const run = { tactical:t, credits:200 };
  resolveVictim(run, agent, v.id, stabilize);
  assert.equal(v.stabilized, null);
  identifyVictim(t, agent, v.id);
  assert.equal(t.found, false);
  assert.match(t.log[0], /Pas le client/);
  resolveVictim(run, agent, v.id, stabilize);
  assert.equal(agent.action, false);
  const saved = JSON.parse(JSON.stringify(run));
  saved.tactical.team[1].action = true;
  resolveVictim(saved, saved.tactical.team[1], v.id, !stabilize);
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

test("Seul le médecin disponible qui identifie peut décider, même après rechargement", () => {
  const t = buildMission(CONTRACTS[0], 42, 0, [CREW[0], CREW[1], CREW[3]]);
  const [rook, suture, patch] = t.team;
  for (const unit of t.team) Object.assign(unit, {pos:t.client, action:true});
  identifyVictim(t, rook, "client");
  assert.equal(t.found, false);
  suture.action = false;
  identifyVictim(t, suture, "client");
  assert.equal(t.found, false);
  suture.action = true;
  identifyVictim(t, suture, "client");
  const run = structuredClone({tactical:t, credits:200});
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run, selected:rook.id, transaction:() => assert.fail("Action pendant le triage")
  });
  assert.equal(app.member.id, suture.id);
  app.selectUnit(rook);
  app.moveTo(t.exit);
  app.reload();
  app.fire({});
  app.lift();
  app.endMissionTurn();
  app.beginCare();
  const other = run.tactical.victims.find(v => v.id !== "client");
  other.pos = t.client;
  identifyVictim(run.tactical, app.member, other.id);
  assert.equal(other.identified, false);
  for (const unit of run.tactical.team.filter(u => u !== app.member)) {
    resolveVictim(run, unit, "client", false);
    assert.equal(unit.action, true);
    assert.equal(run.credits, 200);
  }
  resolveVictim(run, app.member, "client", false);
  assert.equal(run.tactical.pendingTriage, undefined);
  assert.equal(run.credits, 100);
  identifyVictim(run.tactical, run.tactical.team.find(u => u.id === patch.id), other.id);
  assert.equal(other.identified, true);
});

for (const success of [true, false]) test("Client transport after medical roll: " + success, async () => {
  const t = buildMission(CONTRACTS[0], 42, 0);
  const agent = t.team[1];
  Object.assign(agent, { pos:t.client, action:true });
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run:{ tactical:t, credits:200 }, selected:agent.id,
    transaction: change => change(),
    native:{ stabilize:async () => ({ success }) }
  });
  await app.lift();
  assert.equal(t.carrier, null);
  identifyVictim(t, agent, "client");
  await app.stabilize();
  assert.equal(app.run.credits, 200);
  assert.equal(agent.action, false);
  assert.equal(t.pendingTriage, undefined);
  const carrier = t.team[0];
  Object.assign(carrier, { pos:t.client, action:true });
  app.selected = carrier.id;
  if (!success) {
    await app.lift();
    assert.equal(t.carrier, null);
    agent.action = true;
    resolveVictim(app.run, agent, "client", false);
    assert.equal(agent.action, false);
  }
  await app.lift();
  assert.equal(t.carrier, carrier.id);
  assert.equal(app.run.credits, success ? 200 : 100);
  const value = app.run.personnel?.[agent.id]?.humanity ?? 50;
  assert.ok(success ? value === 50 : value >= 44 && value <= 49);
});

test("Drop client and hand off client between agents", async () => {
  const t = buildMission(CONTRACTS[0], 42, 0);
  const first = t.team[0];
  const second = t.team[1];
  Object.assign(first, { pos: t.client, action: true });
  Object.assign(second, { pos: t.client, action: true });
  identifyVictim(t, second, "client");
  const client = t.victims.find(v => v.id === "client");
  const app = Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t, credits: 200 }, selected: first.id,
    transaction: change => change()
  });
  resolveVictim(app.run, second, "client", false);

  await app.lift();
  assert.equal(t.carrier, first.id);

  // Move carrier to a new position before handing off
  first.pos = t.exit;
  second.pos = t.exit;
  second.action = true;
  app.selected = second.id;
  await app.lift();
  assert.equal(t.carrier, second.id);
  assert.equal(second.action, false);
  assert.match(t.log[0], new RegExp(first.name));

  // Cannot take client if out of range
  first.pos = t.client;
  if (first.pos !== second.pos) {
    first.action = true;
    app.selected = first.id;
    await app.lift();
    assert.equal(t.carrier, second.id);
  }

  // Carrier can drop the client at their current position
  app.selected = second.id;
  await app.drop();
  assert.equal(t.carrier, null);
  assert.equal(t.client, second.pos);
  assert.equal(client.pos, second.pos);
});

test("Nearby unidentified victims remain visible when medic action is consumed, but cannot be identified", () => {
  const t = buildMission(CONTRACTS[0], 42, 0, [CREW[0], CREW[1], CREW[3]]);
  const medic = t.team[1];
  const victim = t.victims.find(v => v.id !== "client");
  medic.pos = victim.pos;
  medic.action = false;
  assert.ok(nearbyVictims(t, medic).some(v => v.id === victim.id && !v.identified));
  identifyVictim(t, medic, victim.id);
  assert.equal(victim.identified, false);
  assert.equal(t.pendingTriage, undefined);
});

import test from "node:test";
import assert from "node:assert/strict";
import { clientPosition, applyClientDamage } from "../scripts/game.mjs";

globalThis.Hooks = { once() {} };
const { SoloGame } = await import("../scripts/main.mjs");

function createApp(t, synced = [], strikeResult = null) {
  return Object.assign(Object.create(SoloGame.prototype), {
    run: { tactical: t, difficulty: "normal" },
    audio: { explosion() {}, pain() {} },
    native: {
      clearShot: () => true,
      animateExplosion: (_t, _pos, sound) => sound(),
      blastDamage: (_source, target) => {
        target.hp = Math.max(0, target.hp - 10);
        return 10;
      },
      strike: async () => strikeResult,
      syncClientHealth: async value => { synced.push(value); },
      fit: () => {}
    }
  });
}

test("clientPosition suit le porteur et sinon reste sur t.client", () => {
  const agent = { id: "a", pos: 12, hp: 20 };
  const t = { team: [agent], client: 4, carrier: null };
  assert.equal(clientPosition(t), 4);
  t.carrier = "a";
  assert.equal(clientPosition(t), 12);
});

test("applyClientDamage borne l'intégrité à 0", () => {
  const t = { integrity: 15 };
  assert.equal(applyClientDamage(t, 6), 6);
  assert.equal(t.integrity, 9);
  assert.equal(applyClientDamage(t, 20), 9);
  assert.equal(t.integrity, 0);
  assert.equal(applyClientDamage(t, 5), 0);
});

test("Explosion de grenade : blesse le client au sol dans la zone", async () => {
  globalThis.foundry = { dice: { Roll: class { evaluate() { return { total: 20 }; } } } };
  const t = {
    width: 7, height: 3, cells: Array(21).fill("."),
    team: [{ id: "a", name: "Rook", hp: 30, maxHp: 30, pos: 0 }],
    enemies: [{ id: "e", name: "Gang", hp: 30, maxHp: 30, pos: 13, enemy: true }],
    client: 8, carrier: null, victims: [{ id: "client", pos: 8 }],
    grenade: { pos: 9, source: "e" }, integrity: 70, log: []
  };
  const synced = [];
  const app = createApp(t, synced);
  await app.explodeGrenade(t, t.enemies[0]);
  assert.equal(t.integrity, 50);
  assert.deepEqual(synced, [50]);
  assert.match(t.log[0], /Grenade → client · −20 % intégrité \(50 %\)\./);
});

test("Explosion de grenade : pas de dégât au client hors zone ou derrière un mur", async () => {
  globalThis.foundry = { dice: { Roll: class { evaluate() { return { total: 20 }; } } } };
  const t = {
    width: 7, height: 3, cells: Array(21).fill("."),
    team: [{ id: "a", name: "Rook", hp: 30, maxHp: 30, pos: 0 }],
    enemies: [{ id: "e", name: "Gang", hp: 30, maxHp: 30, pos: 13, enemy: true }],
    client: 10, carrier: null, grenade: { pos: 8, source: "e" }, integrity: 70, log: []
  };
  t.cells[9] = "#";
  const synced = [];
  const app = createApp(t, synced);
  await app.explodeGrenade(t, t.enemies[0]);
  assert.equal(t.integrity, 70);
  assert.deepEqual(synced, []);
});

test("Explosion de grenade : blesse le client transporté une seule fois", async () => {
  globalThis.foundry = { dice: { Roll: class { evaluate() { return { total: 18 }; } } } };
  const agent = { id: "a", name: "Rook", hp: 30, maxHp: 30, pos: 8 };
  const t = {
    width: 7, height: 3, cells: Array(21).fill("."),
    team: [agent],
    enemies: [{ id: "e", name: "Gang", hp: 30, maxHp: 30, pos: 13, enemy: true }],
    client: 0, carrier: "a", victims: [{ id: "client", pos: 0 }],
    grenade: { pos: 8, source: "e" }, integrity: 60, log: []
  };
  const synced = [];
  const app = createApp(t, synced);
  await app.explodeGrenade(t, t.enemies[0]);
  assert.equal(agent.hp, 20);
  assert.equal(t.integrity, 42);
  assert.deepEqual(synced, [42]);
});

test("Tir sur le porteur : blesse le client et synchronise sa position à la mort du porteur", async () => {
  const agent = { id: "a", name: "Rook", hp: 0, maxHp: 30, pos: 8 };
  const enemy = { id: "e", name: "Gang", hp: 30, maxHp: 30, pos: 13, enemy: true };
  const clientVictim = { id: "client", pos: 0 };
  const t = {
    width: 7, height: 3, cells: Array(21).fill("."),
    team: [agent], enemies: [enemy],
    client: 0, carrier: "a", victims: [clientVictim],
    integrity: 50, log: []
  };
  const synced = [];
  const app = createApp(t, synced, { damage: 12, hpLoss: 12, melee: false });
  await app.resolveShot(t, enemy, agent, false);
  assert.equal(t.integrity, 38);
  assert.deepEqual(synced, [38]);
  assert.equal(t.carrier, null);
  assert.equal(t.client, 8);
  assert.equal(clientVictim.pos, 8);
});

test("Tir bloqué/manqué ou attaque de mêlée sur le porteur : pas de dégât au client", async () => {
  const agent = { id: "a", name: "Rook", hp: 30, maxHp: 30, pos: 8 };
  const enemy = { id: "e", name: "Gang", hp: 30, maxHp: 30, pos: 13, enemy: true };
  const t = {
    width: 7, height: 3, cells: Array(21).fill("."),
    team: [agent], enemies: [enemy],
    client: 0, carrier: "a", integrity: 50, log: []
  };
  const synced = [];
  const missApp = createApp(t, synced, { damage: 0, hpLoss: 0, melee: false });
  await missApp.resolveShot(t, enemy, agent, false);
  assert.equal(t.integrity, 50);

  const meleeApp = createApp(t, synced, { damage: 7, hpLoss: 7, melee: true });
  await meleeApp.resolveShot(t, enemy, agent, false, true);
  assert.equal(t.integrity, 50);
  assert.deepEqual(synced, []);
});

test("Dégât létal sur le client : intégrité à 0 et message de décès", async () => {
  globalThis.foundry = { dice: { Roll: class { evaluate() { return { total: 25 }; } } } };
  const t = {
    width: 7, height: 3, cells: Array(21).fill("."),
    team: [{ id: "a", name: "Rook", hp: 30, maxHp: 30, pos: 0 }],
    enemies: [{ id: "e", name: "Gang", hp: 30, maxHp: 30, pos: 13, enemy: true }],
    client: 8, carrier: null, grenade: { pos: 8, source: "e" }, integrity: 15, log: []
  };
  const synced = [];
  const app = createApp(t, synced);
  await app.explodeGrenade(t, t.enemies[0]);
  assert.equal(t.integrity, 0);
  assert.deepEqual(synced, [0]);
  assert.match(t.log[0], /Client décédé/);
});

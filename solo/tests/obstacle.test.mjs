import test from "node:test";
import assert from "node:assert/strict";
import { useObstacle } from "../scripts/game.mjs";
import { NativeScene } from "../scripts/native.mjs";

test("Foundry franchit le mur et recale un pion arrêté entre deux cases", async () => {
  for (const id of ["echo", "kite"]) {
    const { t, agent } = setup(id);
    agent.name = id;
    assert.ok(useObstacle(t, agent, 12));
    const token = {
      x: 96, y: 192, texture: {}, getFlag: () => id,
      async move([dest]) {
        assert.deepEqual(dest, { x: 288, y: 192, action: "displace" });
        this.x = dest.x;
        this.y = dest.y;
        return true;
      }
    };
    const scene = { tokens: [token], async updateEmbeddedDocuments() {} };
    const native = Object.assign(Object.create(NativeScene.prototype), {
      prepare: async () => scene, read() {}, syncClientHealth() {}
    });
    for (const x of [96, 142]) {
      token.x = x;
      await native.sync({ tactical: t }, {});
      assert.equal(token.x, 288);
    }
    token.x = 96;
    token.move = async () => false;
    await assert.rejects(native.sync({ tactical: t }, {}), /Impossible de replacer/);
  }
});

function setup(id, pos = 11) {
  const agent = { id, pos, hp: 5, movement: 3, action: true, shotsLeft: 2, inCover: true };
  const t = { width: 5, height: 5, cells: Array(25).fill("."), team: [agent], enemies: [] };
  t.cells[12] = "b";
  return { t, agent };
}

for (const id of ["echo", "kite", "rook", "fuse"]) test(id + " utilise une action devant un obstacle", () => {
  for (const pos of [7, 11, 13, 17]) {
    const { t, agent } = setup(id, pos);
    const push = id === "rook" || id === "fuse";
    assert.ok(useObstacle(t, agent, 12));
    assert.equal(agent.rotation, { 7: 180, 11: 90, 13: 270, 17: 0 }[pos]);
    assert.equal(agent.pos, push ? pos : 24 - pos);
    assert.equal(t.cells[12], push ? "." : "b");
    assert.equal(t.cells[24 - pos], push ? "b" : ".");
    assert.equal(agent.inCover, false);
    assert.equal(agent.movement, 3);
    assert.equal(agent.action, false);
    assert.equal(agent.shotsLeft, 0);
  }
});

test("Une manœuvre impossible ne change rien au plateau", () => {
  for (const id of ["rook", "kite"]) for (const change of [
    (t, a) => a.id = "patch", (t, a) => a.action = false,
    (t, a) => a.pos = 6, (t, a) => a.pos = 10,
    t => t.cells[13] = "#", t => t.cells[13] = "c",
    t => t.enemies.push({ hp: 1, pos: 13 }), t => t.victims = [{ pos: 13 }],
    t => t.navi = { footprint: [13] }
  ]) {
    const { t, agent } = setup(id);
    change(t, agent);
    const before = structuredClone(t);
    assert.equal(useObstacle(t, agent, 12), false);
    assert.deepEqual(t, before);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  TOKEN_OUTLINE_COLORS,
  outlineColorForToken,
  applyTokenOutline
} from "../scripts/token-outline.mjs";

const MODULE_ID = "trauma-team";

function makeToken({ unit = "rook", disposition = 1, actorType = "character", filters = null } = {}) {
  return {
    document: {
      disposition,
      actor: actorType ? { type: actorType } : null,
      getFlag: (id, key) => (id === MODULE_ID && key === "unit" ? unit : undefined)
    },
    mesh: {
      destroyed: false,
      filters
    }
  };
}

test("outlineColorForToken maps Trauma Team, victims and hostiles accurately", () => {
  assert.equal(outlineColorForToken(makeToken({ unit: "rook", disposition: 1 }), MODULE_ID), TOKEN_OUTLINE_COLORS.team);
  assert.equal(outlineColorForToken(makeToken({ unit: "client", disposition: 0 }), MODULE_ID), TOKEN_OUTLINE_COLORS.victim);
  assert.equal(outlineColorForToken(makeToken({ unit: "victim-1", disposition: 0 }), MODULE_ID), TOKEN_OUTLINE_COLORS.victim);
  assert.equal(outlineColorForToken(makeToken({ unit: "hostile-1", disposition: -1 }), MODULE_ID), TOKEN_OUTLINE_COLORS.hostile);
  assert.equal(outlineColorForToken(makeToken({ unit: "navi", disposition: 1 }), MODULE_ID), null);
  assert.equal(outlineColorForToken(makeToken({ unit: "loot", disposition: 0, actorType: "container" }), MODULE_ID), null);
  assert.equal(outlineColorForToken(makeToken({ unit: "other", disposition: -2 }), MODULE_ID), null);
});

test("applyTokenOutline attaches, preserves other filters, updates on change and removes cleanly", () => {
  const originalPIXI = globalThis.PIXI;
  globalThis.PIXI = {
    Filter: class FakeFilter {
      constructor(vert, frag, uniforms) {
        this.vert = vert;
        this.frag = frag;
        this.uniforms = uniforms;
        this.padding = 0;
        this.destroyed = false;
      }
    }
  };
  try {
    const otherFilter = { name: "existing-effect" };
    const token = makeToken({ unit: "rook", disposition: 1, filters: [otherFilter] });

    assert.equal(applyTokenOutline(token, MODULE_ID), true);
    assert.equal(token.mesh.filters.length, 2);
    assert.equal(token.mesh.filters[0], otherFilter);
    assert.equal(token.mesh.filters[1]._lrOutlineColor, TOKEN_OUTLINE_COLORS.team);
    assert.ok(token.mesh.filters[1].padding >= 5);

    // Calling again with same disposition is a no-op
    assert.equal(applyTokenOutline(token, MODULE_ID), false);

    // Changing disposition swaps only our filter and keeps existing filter
    token.document.disposition = -1;
    assert.equal(applyTokenOutline(token, MODULE_ID), true);
    assert.equal(token.mesh.filters.length, 2);
    assert.equal(token.mesh.filters[0], otherFilter);
    assert.equal(token.mesh.filters[1]._lrOutlineColor, TOKEN_OUTLINE_COLORS.hostile);

    // Removing eligibility (e.g. navi) removes only our filter
    const naviToken = makeToken({ unit: "navi", disposition: 1, filters: token.mesh.filters });
    assert.equal(applyTokenOutline(naviToken, MODULE_ID), true);
    assert.deepEqual(naviToken.mesh.filters, [otherFilter]);
  } finally {
    globalThis.PIXI = originalPIXI;
  }
});

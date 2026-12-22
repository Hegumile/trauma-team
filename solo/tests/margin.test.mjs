import test from "node:test";
import assert from "node:assert/strict";
import { addMarginDice } from "../../automation/scripts/margin.mjs";

test("Chaque tranche complète de 5 points ajoute un d6 sans plafond", () => {
  for (const [margin, dice] of [[-1,3],[0,3],[4,3],[5,4],[9,4],[10,5],[15,6],[55,14]]) {
    const roll = { formula: "3d6" };
    addMarginDice(roll, margin);
    assert.equal(roll.formula, dice + "d6");
  }
});

test("La rafale garde les dés de marge hors du multiplicateur", () => {
  const roll = { formula: "2d6", isAutofire: true };
  addMarginDice(roll, 10);
  assert.equal(roll.formula, "2d6 + 2d6");
});

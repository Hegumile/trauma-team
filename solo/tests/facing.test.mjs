import test from "node:test";
import assert from "node:assert/strict";
import { routeFacings } from "../scripts/game.mjs";

test("Orientation à chaque virage et à l’arrivée", () => {
  const t = { width: 5, height: 5 };
  assert.deepEqual(routeFacings(12, [11, 6, 7, 8], t), [315, 45, 90, 90]);
  assert.deepEqual(routeFacings(12, [17], t), [180]);
  assert.deepEqual(routeFacings(12, [13, 12], t), [270, 270]);
});

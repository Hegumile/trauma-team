import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newRun, pickChoice } from "../scripts/game.mjs";
import { validateCampaign } from "../scripts/editor.mjs";
import { dialogueParts, discoverTerms } from "../scripts/lexicon.mjs";

const campaign = validateCampaign(JSON.parse(readFileSync(new URL("../content/campagne.json", import.meta.url))));

test("La lecture ne révèle que les scènes visitées et conserve les termes sans doublon", () => {
  const run = { ...newRun(campaign), campaign };
  discoverTerms(run);
  const restored = JSON.parse(JSON.stringify(run));
  discoverTerms(restored);
  assert.deepEqual(restored.lexicon.map(item => item.term), ["balises"]);
  pickChoice(restored, { next: "contrat", action: "dispatch" });
  discoverTerms(restored);
  assert.equal(restored.lexicon.length, 1);
  restored.phase = "novel";
  discoverTerms(restored);
  assert.deepEqual(restored.lexicon.map(item => item.term), ["balises", "télémétrie cabine"]);
  assert.equal(run.lexicon.length, 1);
});

test("Mots entiers, expressions, accents et ponctuation littérale", () => {
  const text = "L’Écho, écho et échos. AV-4 et AV. C++.";
  const terms = ["écho", "AV", "AV-4", "C++"].map(term => ({ term, definition: "Test" }));
  const parts = dialogueParts({ text, terms });
  assert.deepEqual(parts.filter(item => item.entry).map(item => item.text), ["Écho", "écho", "AV-4", "AV", "C++"]);
  assert.equal(parts.map(item => item.text ?? item).join(""), text);
  assert.deepEqual(dialogueParts({ text }), [text]);
});

test("Le contrôle de campagne signale les définitions vides et les mots supprimés", () => {
  const draft = structuredClone(campaign);
  const scene = draft.nodes[0];
  scene.terms[0].definition = " ";
  assert.throws(() => validateCampaign(draft), /lexique/);
  scene.terms[0].definition = "Test";
  scene.text = "Autre dialogue";
  assert.throws(() => validateCampaign(draft), /lexique/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { newContract } from "../scripts/operations.mjs";
import { randomMission, missionRoundLimit } from "../scripts/game.mjs";

test("Le modèle est copié et reste facultatif pour le tirage aléatoire", () => {
  const library = {missionDefaults:{priority:"Or", difficulty:2, threats:7, reward:0,
    roundLimit:14, triage:["choc"], tutorials:{flight:true}}};
  const contract = newContract(library,"test",2);
  assert.equal(contract.reward,0);
  assert.equal(contract.threats,7);
  assert.equal(missionRoundLimit(contract),14);
  contract.triage.pop();
  assert.equal(randomMission(library,()=>0.5).threats,3);
  library.useDefaultsForRandom=true;
  const mission=randomMission(library,()=>0.5);
  assert.deepEqual(mission.triage,["choc"]);
  assert.equal(mission.tutorials.flight,true);
  assert.equal(missionRoundLimit(mission),14);
  assert.equal(newContract({},"test").threats,4);
});

test("Chaque priorité conserve ses valeurs d’origine et ses propres réglages",()=>{
  const values=library=>[1,2,3].map(level=>{
    const c=newContract(library,"test",level);
    return [c.priority,c.threats,c.reward,missionRoundLimit(c)];
  });
  const original=[["Argent",4,650,44],["Or",6,1100,40],["Platine",8,1800,36]];
  assert.deepEqual(values({}),original);
  const library={defaultsByTier:{Or:{reward:750,threats:6,roundLimit:12,successNode:"merci",failureNode:"perte",applyRandom:true},
    Platine:{reward:2500,successNode:"merci-platine",failureNode:"perte-platine",applyRandom:false}}};
  assert.deepEqual(values(library),[original[0],["Or",6,750,12],["Platine",8,2500,36]]);
  assert.deepEqual([0,0.5,0.9].map(n=>randomMission(library,()=>n).reward),[650,750,1800]);
  const orMission = randomMission(library,()=>0.5);
  assert.equal(orMission.successNode,"merci");
  assert.equal(orMission.failureNode,"perte");
  assert.equal(randomMission(library,()=>0).successNode,undefined);
  assert.equal(randomMission(library,()=>0.9).failureNode,undefined);
  const orContract = newContract(library,"test",2);
  assert.equal(orContract.successNode,"merci");
  assert.equal(orContract.failureNode,"perte");
});

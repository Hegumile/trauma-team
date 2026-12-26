import test from "node:test";
import assert from "node:assert/strict";
import { CONTRACTS, treatAlly, visibleCells, canShoot, inBlast, inSmoke, advanceMissionRound } from "../scripts/game.mjs";
import { insertTeam, prepare } from "../scripts/preparation.mjs";
import { NativeScene } from "../scripts/native.mjs";

const launch = choice => insertTeam({crew:["suture","echo","rook"],seed:23,flight:{choice}},CONTRACTS[0]);

test("Les optiques améliorent la vision de chaque agent pour une seule mission",()=>{
  const optics = launch("optics"), base = launch("care");
  assert.deepEqual(optics.team.map(u=>u.vision),base.team.map(u=>(u.vision??7)+2));
  assert.equal(base.freeCare,true);
  assert.equal(optics.freeCare,false);
});

test("Le kit offre le premier soin valide, même sans argent",()=>{
  const run = {credits:0,tactical:launch("care")};
  const [medic,ally] = run.tactical.team;
  Object.assign(medic,{action:true,pos:0});
  ally.pos=1;
  assert.equal(treatAlly(run,medic,ally.id),undefined);
  ally.hp-=12;
  assert.equal(treatAlly(run,medic,ally.id),ally);
  assert.equal(ally.hp,ally.maxHp-2);
  assert.equal(run.credits,0);
  medic.action=true;
  assert.equal(treatAlly(run,medic,ally.id),undefined);
});

test("Un chargeur supplémentaire sur la fiche temporaire, sans cumul à la restauration",async()=>{
  const tactical=launch("ammo"), unit=tactical.team[0];
  const ammo={system:{amount:50},async update(change){this.system.amount=change["system.amount"];}};
  const item={id:"gun",system:{isRanged:true,equipped:"equipped",magazine:{value:25,max:25}},
    getInstalledItems:()=>[ammo],getUpgradedMagazine:()=>0,async update(){}};
  const actor={itemTypes:{weapon:[item]},system:{externalData:{currentWeapon:item},derivedStats:{hp:{max:unit.hp,value:unit.hp}}},async update(){}};
  const scene={tokens:[{actor,actorLink:false,getFlag:()=>unit.id}]};
  const initialize=()=>NativeScene.prototype.initializeSheets({tactical},scene);
  await initialize();
  assert.equal(ammo.system.amount,75);
  tactical.sheetModel=1;
  Object.assign(unit,{reserve:46,ammo:25});
  await initialize();
  assert.equal(ammo.system.amount,46);
});

const equip = choices => insertTeam({crew:["rook","suture","echo"],seed:23,
  flight:JSON.parse(JSON.stringify({...prepare({}), choices}))}, CONTRACTS[0]);

test("Les choix par défaut suivent le rôle et restent propres à la mission",()=>{
  const base = equip({});
  assert.deepEqual(base.team.map(u=>u.supply),["ammo","care","optics"]);
  assert.equal(base.team[2].vision,11);
  const [rook,suture,echo] = equip({rook:"scope",suture:"triage",echo:"sprint"}).team;
  assert.deepEqual(rook.kit.bonus,{aim:3,initiative:-2});
  assert.deepEqual(suture.kit.bonus,{move:-1,care:3});
  assert.equal(suture.freeCare,undefined);
  assert.equal(echo.kit.bonus.move,2);
  assert.equal(echo.vision,7);
  assert.deepEqual(equip({}).team,base.team);
});

test("Le délai est collectif et chaque porteur paie sa propre pénalité",()=>{
  const t = equip({rook:"time",suture:"time",echo:"reflex"});
  assert.equal(t.roundLimit,equip({}).roundLimit+4);
  assert.deepEqual(t.team.map(u=>u.kit.bonus.move),[-1,-1,undefined]);
  assert.equal(t.team[2].kit.bonus.initiative,4);
  assert.equal(t.team[2].vision,8);
});

test("Un kit reste réservé au médecin équipé et ne sert qu’une fois",()=>{
  const tactical = insertTeam({crew:["suture","patch","rook"],seed:23,
    flight:{choices:{suture:"care",patch:"triage",rook:"care"}}},CONTRACTS[0]);
  const run = {credits:0,tactical};
  const [suture,patch,rook] = tactical.team;
  assert.equal(rook.supply,"ammo");
  Object.assign(suture,{action:true,pos:0});
  Object.assign(patch,{action:true,pos:2});
  rook.pos=1;
  rook.hp-=15;
  assert.equal(treatAlly(run,patch,"rook"),undefined);
  assert.equal(treatAlly(run,suture,"rook"),rook);
  suture.action=true;
  assert.equal(treatAlly(run,suture,"rook"),undefined);
});

test("Les grenades et la vision thermique sont équipées avec leurs contreparties",()=>{
  const [rook,suture,echo] = equip({rook:"frag",suture:"smoke",echo:"thermal"}).team;
  assert.deepEqual(rook.grenade,{type:"frag",count:1});
  assert.equal(rook.kit.bonus.move,-1);
  assert.deepEqual(suture.grenade,{type:"smoke",count:1});
  assert.equal(suture.kit.bonus.move,-1);
  assert.equal(echo.thermal,true);
  assert.equal(echo.vision,8);

  const [emp] = equip({rook:"emp"}).team;
  assert.deepEqual(emp.grenade,{type:"emp",count:1});
  assert.equal(emp.vision,6);
});

test("La vision thermique voit à travers les murs et la fumée, et la fumée se dissipe",()=>{
  const agent = {id:"echo",pos:0,hp:10,vision:4,thermal:false};
  const enemy = {id:"e",pos:4,hp:10,enemy:true};
  const t = {width:5,height:1,cells:[".",".","#",".","."],team:[agent],enemies:[enemy],round:1,roundLimit:10,integrity:100,seen:[],log:[]};
  assert.equal(visibleCells(t).has(4),false);
  agent.thermal = true;
  assert.equal(visibleCells(t).has(4),true);
  // Wall still blocks shooting even with thermal vision.
  assert.equal(canShoot(t,agent,enemy),false);

  // Replace wall with smoke cloud.
  t.cells[2] = ".";
  t.smokes = [{pos:2,radius:1,rounds:2}];
  assert.equal(inSmoke(t,2),true);
  assert.equal(inBlast(t,0,2),true);
  assert.equal(canShoot(t,agent,enemy),true);
  agent.thermal = false;
  assert.equal(visibleCells(t).has(4),false);
  assert.equal(canShoot(t,agent,enemy),false);

  advanceMissionRound(t);
  assert.equal(t.smokes[0].rounds,1);
  advanceMissionRound(t);
  assert.equal(t.smokes,undefined);
  assert.equal(visibleCells(t).has(4),true);
  assert.equal(canShoot(t,agent,enemy),true);
});

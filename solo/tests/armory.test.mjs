import test from "node:test";
import assert from "node:assert/strict";
import { catalog, changeKit, worn, stock, deploy, loadout, offers, buyers, legacyReserve } from "../scripts/armory.mjs";
import cemk from "../content/cemk.mjs";
import red from "../content/red.mjs";
import { CREW, buildMission, CONTRACTS, report } from "../scripts/game.mjs";
import { applyKit, buildAttack, stabilizeClient } from "../scripts/cpr.mjs";

const find = en=>catalog.find(r=>r.en===en);
const start = ()=>({phase:"dispatch",credits:10000,history:[],flags:{},sorties:0});
const buy = (run,id,en)=>changeKit(run,id,find(en).id,"buy");

test("Quatre choix de rôle et trois communs, tous avec un effet en extraction",()=>{
  assert.equal(new Set(catalog.map(r=>r.id)).size,23);
  assert.ok(catalog.some(r=>r.cemk));
  assert.ok(catalog.every(r=>r.gun||r.head||r.body||Object.keys(r.bonus).length));
  for(const {id} of CREW) {
    const rows=offers(id);
    assert.equal(rows.length,7);
    assert.equal(rows.filter(r=>buyers(r).length===6).length,3);
    assert.ok(rows.some(r=>buyers(r).length===1));
    for(const r of rows) changeKit(start(),id,r.id,"buy");
  }
});
test("Aucune mutation en cas de refus, de budget insuffisant ou de double achat",()=>{
  const run=start();
  run.credits=100;
  for(const en of ["Gorilla Arm","Medscanner","Militech M-10AF Lexington"]) assert.throws(()=>buy(run,"suture",en));
  assert.equal(run.credits,100);
  assert.equal(run.stock,undefined);
  buy(run,"suture","Medtech Bag");
  assert.throws(()=>buy(run,"suture","Medtech Bag"));
  assert.equal(run.credits,0);
  run.phase="flight";
  assert.throws(()=>changeKit(run,"suture",find("Medtech Bag").id,"remove"));
});
test("Retour, transfert, sauvegarde et prime sans duplication de stock",()=>{
  const run=start(), r=find("Medtech Bag");
  buy(run,"patch",r.en);
  assert.throws(()=>changeKit(run,"suture",r.id,"equip"));
  buy(run,"patch","Cryopump");
  assert.equal(stock(run,r),1);
  changeKit(run,"suture",r.id,"equip");
  assert.equal(stock(run,r),0);
  assert.equal(loadout(run,"patch").bonus.recovery,10);
  const old=run.credits;
  report(run,CONTRACTS[0],true,"ok");
  const save=JSON.parse(JSON.stringify(run));
  assert.equal(save.credits,old+CONTRACTS[0].reward);
  assert.deepEqual(worn(save,"suture"),[r]);
});
test("Déploiement sans cumul du même avantage, sans modifier la base",()=>{
  const run=start(), echo=CREW.find(u=>u.id==="echo");
  buy(run,"echo","TeleOptics");
  buy(run,"echo","Flashlight");
  const t=buildMission(CONTRACTS[0],52,0,CREW.slice(0,3).map(u=>deploy(run,u)));
  assert.equal(t.team[2].vision,11);
  assert.equal(echo.vision,9);
  assert.equal(t.team[0].kit,undefined);
});
test("Les anciens achats restent portables et transférables sans rouvrir le catalogue",()=>{
  const run=start();
  const old=en=>red.find(r=>r.en===en).id;
  const ids=["Extended Magazine (Heavy Pistol)","Heavy Pistol (Rubber)","Medium Pistol","Bodyweight Suit"].map(old);
  run.stock=Object.fromEntries(ids.map(key=>[key,1]));
  run.armory={suture:ids.slice(0,2)};
  assert.ok(loadout(run,"suture").capacity>8);
  assert.equal(loadout(run,"suture").ammo.type,"rubber");
  assert.equal(legacyReserve(run,"suture").length,2);
  assert.throws(()=>changeKit(run,"suture",ids[2],"buy"));
  changeKit(run,"suture",ids[2],"equip");
  assert.equal(loadout(run,"suture").capacity,0);
  assert.equal(loadout(run,"suture").ammo,undefined);
  run.stock[old("Light Armorjack (Head)")]=1;
  changeKit(run,"suture",old("Light Armorjack (Head)"),"equip");
  changeKit(run,"suture",ids[3],"equip");
  assert.equal(worn(run,"suture").filter(r=>r.group==="armor").length,1);
  changeKit(run,"suture",ids[3],"remove");
  changeKit(run,"patch",ids[3],"equip");
  assert.equal(loadout(run,"patch").body.body,11);
});
test("La réserve respecte les spécialités, même si la compétence d’arme est commune",()=>{
  const run=start(), r=find("Constitutional Arms Unity");
  buy(run,"suture",r.en);
  changeKit(run,"suture",r.id,"remove");
  assert.throws(()=>changeKit(run,"kite",r.id,"equip"));
  assert.equal(stock(run,r),1);
});
test("Jeton de mission, arme de service, munitions et gilet",async()=>{
  const run=start(),updates=[],created=[];
  buy(run,"rook","Arasaka HJSH-18 Masamune");
  buy(run,"rook","Heavy Armorjack (Body)");
  const actor={system:{externalData:{}},itemTypes:{skill:[{name:"Armes d’épaule"}],armor:[],weapon:[
    {id:"gun",system:{isRanged:true,equipped:"equipped"},getFlag:()=>true,getInstalledItems:()=>[{id:"ammo"}]}
  ]},updateEmbeddedDocuments:(_,docs)=>updates.push(...docs),createEmbeddedDocuments:(_,docs)=>created.push(...docs)};
  await applyKit(actor,loadout(run,"rook"));
  assert.equal(created[0].system.bodyLocation.sp,13);
  assert.equal(updates[0]["system.weaponSkill"],"Armes d’épaule");
  assert.equal(updates[0]["system.magazine.max"],24);
  assert.equal(updates[0]["system.damage"],"6d6");
  assert.equal(updates[1]["system.amount"],48);
});
test("Power, tir visé Unity, Smart et dépenses par attaque",async t=>{
  const previous=globalThis.Hooks;
  t.after(()=>{globalThis.Hooks=previous;});
  globalThis.Hooks={callAll(){}};
  for (const [en,id,aimed,remaining,bonus,dice,penetration=0] of [
    // À 4 m avec un score de 20, sauf pour le fusil d’assaut, la marge ajoute 1d6.
    ["Arasaka HJSH-18 Masamune","rook",false,21,10,"6d6"],
    ["Budget Arms Carnage","fuse",false,4,10,"1d6 + 5d6+2"],
    ["Rostović DB-2 Satara","fuse",true,1,5,"7d6",50],
    ["Constitutional Arms Unity","suture",false,11,10,"5d6"],
    ["Constitutional Arms Unity","suture",true,11,10,"6d6"],
    ["Militech M-76e Omaha","kite",true,8,5,"5d6",50],
    ["Militech M-10AF Lexington","echo",false,20,10,"4d6"],
    ["Arasaka HJKE-11 Yukimura","echo",false,27,5,"4d6"]
  ]) {
    const run=start();
    if(find(en)) buy(run,id,en);
    else {
      const legacy=cemk.find(r=>r.en===en);
      run.armory={[id]:[legacy.id]};
    }
    const kit=loadout(run,id),gun=kit.gun;
    let formula,mag;
    const item={id:"weapon",system:{isRanged:true,equipped:"equipped",weaponType:gun.type,magazine:{value:gun.mag}},
      getFlag:()=>true,update:data=>{mag=data["system.magazine.value"];},
      createRoll:()=>({formula:gun.damage,resultTotal:20,rollCardExtraArgs:{},wasCritical:()=>true,bonusDamage:5,roll(){formula=this.formula;}})};
    const actor={itemTypes:{weapon:[item]},system:{externalData:{}},getSkillLevel:()=>6};
    const result=await buildAttack({actor},{actor:{getStat:()=>7}},4,aimed,false,false,kit);
    assert.equal(formula,dice);
    assert.equal(result.damage.bonus,bonus);
    assert.equal(result.damage.ignoreArmorPercent,penetration);
    assert.equal(result.attack,kit.mode==="Smart"?21:20);
    assert.equal(mag,remaining);
  }
});
test("Un bonus médical fait franchir le seuil strict de stabilisation",async()=>{
  const actor={itemTypes:{skill:[{name:"First Aid",createRoll:()=>({roll(){},resultTotal:15})}]}};
  let hp=0;
  const client={system:{derivedStats:{hp:{value:0,max:20}}},update:data=>{hp=Object.values(data)[0];}};
  assert.equal((await stabilizeClient(actor,client)).success,false);
  assert.equal((await stabilizeClient(actor,client,1)).success,true);
  assert.equal(hp,1);
});

test("La défense conserve le meilleur score entre portée et esquive dès 8 en REF", async () => {
  const item = {
    system: { isRanged: true, equipped: "equipped", weaponType: "heavyPistol", magazine: { value: 8 } },
    getFlag: () => true, update() {},
    createRoll: () => ({ roll() {}, resultTotal: 13 })
  };
  const source = { actor: { system: { externalData: {} }, itemTypes: { weapon: [item] } } };
  for (const [ref, dodge, expected] of [[7, 19, 13], [8, 9, 13], [8, 13, 13], [8, 19, 19]]) {
    let rolls = 0;
    const skill = { name: "Esquive", createRoll: () => ({ roll() { rolls++; }, resultTotal: dodge }) };
    const victim = { actor: { getStat: () => ref, itemTypes: { skill: [skill] } } };
    const result = await buildAttack(source, victim, 4, false);
    assert.equal(result.defense, expected);
    assert.equal(rolls, ref >= 8 ? 1 : 0);
    assert.equal(result.damage, undefined);
  }
});

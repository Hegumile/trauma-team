import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { advanceMissionRound, canAbandon, canExtract, canRetreat, buildMission, CONTRACTS, careDefaults, careImpulse, resizeNavi, roundsRemaining } from "../scripts/game.mjs";
import { naviBounds } from "../scripts/native.mjs";
import { SoloAudio } from "../scripts/audio.mjs";

globalThis.Hooks = { once() {} };
const { SoloGame } = await import("../scripts/main.mjs");
const settings = new Map();
globalThis.game = { settings:{
  get:(_,key)=>settings.get(key),
  async set(_,key,value){ settings.set(key,value); }
}};
globalThis.foundry = { utils:{ getRoute:path=>path } };
globalThis.document = { createElement:()=>({
  setAttribute(){}, addEventListener(){}, append(){}, querySelector(){return this;},
  getAnimations(){return [{finished:descent.promise}];}
}) };
let descent;
function session() {
  return Object.assign(Object.create(SoloGame.prototype), {
    root:{setAttribute(){},removeAttribute(){},replaceChildren(){},focus(){}},
    run:{contractData:CONTRACTS[0]},render(){}
  });
}

for (const slow of ["scène","animation"]) test("La tourelle attend la carte visible · dernière étape "+slow, async () => {
  const app=session(), events=[];
  descent=Promise.withResolvers();
  const scene=Promise.withResolvers();
  const [first,last]=slow==="scène" ? [descent,scene] : [scene,descent];
  app.run.phase="tactical";
  app.run.tactical=buildMission(CONTRACTS[0],42,0);
  app.native={open:()=>scene.promise,fit(){},updateCombat(){}};
  app.render=()=>events.push("carte");
  globalThis.requestAnimationFrame=callback=>{events.push("image");callback();};
  app.fireTurret=async t=>{events.push("tourelle");t.enemies=[];};
  const action=app.transaction(()=>{});
  first.resolve();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(events,[]);
  last.resolve();
  await action;
  assert.equal(app.error,"");
  assert.deepEqual(events,["carte","image","image","tourelle"]);
});

test("Une stabilisation au dernier tour supprime le délai sans arrêter les rounds",()=>{
  const t=buildMission(CONTRACTS[0],9,0);
  t.round=t.roundLimit;
  assert.equal(roundsRemaining(t),1);
  const integrity=t.integrity;
  t.medicineUsed=true;
  assert.equal(roundsRemaining(t),null);
  assert.equal(advanceMissionRound(t),true);
  assert.equal(advanceMissionRound(t),true);
  assert.equal(t.round,t.roundLimit+2);
  assert.equal(roundsRemaining(t),null);
  assert.equal(t.integrity,integrity);
});

test("Un échec de stabilisation laisse le décompte actif",()=>{
  const t=buildMission(CONTRACTS[0],9,0);
  t.round=t.roundLimit-1;
  t.medicineUsed=false;
  assert.equal(advanceMissionRound(t),true);
  assert.equal(roundsRemaining(t),1);
  assert.equal(advanceMissionRound(t),false);
  assert.equal(t.integrity,0);
});

test("Ancienne sauvegarde, dimensions et cadence",()=>{
  const t=buildMission(CONTRACTS[0],9,0);
  const old={...t.navi, x:t.navi.x-1,y:t.navi.y-2,width:3,height:7,lastRound:1};
  t.navi=old;
  resizeNavi(t);
  assert.equal(naviBounds(old).width,1.5);
  assert.equal(naviBounds(old).height,3.5);
  assert.equal(old.footprint.length,8);
  assert.equal(old.lastRound,1);
});

test("La préparation valide une seule dotation et passe à la carte",async()=>{
  const app=session();
  Object.assign(app.run,{phase:"flight", flight:{choice:"time"},seed:9,crew:["echo","suture","rook"]});
  app.transaction=async change=>change();
  await app.finishPrep();
  assert.equal(app.run.phase,"tactical");
  assert.equal(app.selected,"echo");
  assert.equal(app.run.tactical.roundLimit,buildMission(CONTRACTS[0],9,0).roundLimit+2);
  assert.equal(app.run.tactical.freeCare,false);
  const mission=app.run.tactical;
  await app.finishPrep();
  assert.equal(app.run.tactical,mission);
});

test("La barre de soin rebondit aux deux bords sauf en mode passage unique",()=>{
  const pulse={settings:session().careSettings(),timing:{duration:1000}};
  assert.equal(pulse.settings.bounce,true);
  for (const [elapsed,position] of [[0,0],[1000,1],[1250,0.75],[2000,0],[2250,0.25],[5500,0.5]]) {
    assert.deepEqual(careImpulse(pulse,elapsed),{position,timedOut:false});
  }
  pulse.settings.bounce=false;
  assert.deepEqual(careImpulse(pulse,750),{position:0.75,timedOut:false});
  assert.deepEqual(careImpulse(pulse,1000),{position:1,timedOut:true});
});

test("Une simulation utilise le brouillon et ne modifie pas la mission",()=>{
  const app=session();
  globalThis.requestAnimationFrame=()=>1;
  globalThis.cancelAnimationFrame=()=>{};
  app.run.phase="care";
  app.run.care={step:2,integrity:11};
  const before=structuredClone(app.run);
  app.careDraft={...careDefaults,automatic:true,gain:19,timeout:30};
  app.testCare();
  app.carePulse.mode="alert";
  app.pickCareModule("hémorragie");
  assert.equal(app.careTrial.care.integrity,69);
  app.testCare();
  app.deliverCarePulse(true);
  assert.equal(app.careTrial.care.integrity,20);
  assert.deepEqual(app.run,before);
});

test("Le DAE se teste indépendamment du contrat et confirme le résultat",()=>{
  const app=session(), cues=[];
  globalThis.requestAnimationFrame=()=>1;
  globalThis.cancelAnimationFrame=()=>{};
  app.audio={medicalCue:success=>cues.push(success)};
  const before=structuredClone(app.run);
  app.careDraft={...careDefaults,automatic:true,delay:0};
  for (const key of ["fibrillation","choc"]) {
    app.testCare("fibrillation");
    app.carePulse.mode="alert";
    app.pickCareModule(key);
  }
  assert.deepEqual(cues,[true,false]);
  assert.deepEqual(app.run,before);
});

test("Les voix de blessure ne se déclenchent que pour une perte de PV",async()=>{
  const app=session(), calls=[];
  app.audio={pain:unit=>calls.push(unit.id)};
  app.native={strike:async (_,source,target)=>({hpLoss:target.loss})};
  const t={log:[]};
  for (const [id,enemy,loss] of [["echo",false,2],["hostile-0",true,3],["rook",false,0]]) {
    await app.resolveShot(t,{}, {id,enemy,loss,hp:3,pos:1},false);
  }
  assert.deepEqual(calls,["echo","hostile-0"]);
  for (const prefix of ["human","human-female"]) for(let i=1;i<=3;i++) {
    const data=readFileSync(new URL("../assets/voices/"+prefix+"-hit-"+i+".ogg",import.meta.url));
    assert.equal(data.toString("ascii",0,4),"OggS");
    assert.ok(data.includes("vorbis"));
  }
});

test("Signatures de tir distinctes",()=>{
  const audio=new SoloAudio(), rates=new Set();
  audio.context={state:"running",currentTime:0,
    createBufferSource:()=>({playbackRate:{},connect(){return this;},start(){rates.add(this.playbackRate.value);},stop(){}}),
    createGain:()=>({gain:{setValueAtTime(){},setTargetAtTime(){}}})};
  audio.shotSample={duration:2};
  audio.tone=audio.texture=()=>{};
  for (const type of ["smg","assaultRifle","heavyPistol","medPistol","shotgun","turret","heavySmg","vHeavyPistol","sniperRifle","grenadeLauncher","rocketLauncher"]) audio.gunshot(false,type);
  assert.equal(rates.size,11);
});

test("Le moniteur accélère et les appareils respectent le mode silencieux",()=>{
  const audio=new SoloAudio(), events=[];
  audio.context={state:"running",currentTime:0,
    createBuffer:()=>({copyToChannel:data=>{
      assert.ok(data.length && data.every(v=>Number.isFinite(v) && Math.abs(v)<1));
      events.push(data.length);
    }}),
    createBufferSource:()=>({connect(){},start(){}})};
  audio.muted=false;
  const normal=audio.medicalBeat(90,false,Infinity);
  const critical=audio.medicalBeat(20,true,Infinity);
  assert.ok(normal>critical && critical>audio.medicalBeat(20,true,900));
  const sounds=new Set();
  for (const key of ["hémorragie","respiration","choc","fibrillation"]) {
    events.length=0;
    audio.medicalDevice(key,true);
    assert.ok(events.length);
    sounds.add(JSON.stringify(events));
  }
  assert.equal(sounds.size,4);
  audio.muted=true;
  events.length=0;
  audio.medicalBeat(10,true,500);
  audio.medicalDevice("fibrillation");
  audio.medicalAlert();
  audio.medicalCue(false);
  assert.equal(events.length,0);
});

test("Les extraits médicaux restent dans le fichier et la décharge coupe la charge",async()=>{
  const {clips}=await import("../scripts/medical-audio.mjs");
  const file=readFileSync(new URL("../assets/navi-medical.wav",import.meta.url));
  const duration=file.readUInt32LE(40)/file.readUInt32LE(28);
  for(const [offset,length] of Object.values(clips)) assert.ok(offset>=0 && length>0 && offset+length<=duration+.00001);
  const audio=new SoloAudio(), started=[];
  audio.muted=false;
  audio.medicalBank={duration};
  audio.context={state:"running",currentTime:0,createGain:()=>({gain:{},connect(){}}),
    createBufferSource:()=>({playbackRate:{},connect(gain){return gain;},
      start(time,offset,length){started.push([offset,length]);},stop(){this.stopped=true;}})};
  audio.medicalDevice("fibrillation");
  audio.medicalDevice("fibrillation",true);
  assert.equal(audio.priming.stopped,true);
  assert.deepEqual(started,[clips.charge,clips.shock]);
});

test("Repli après la perte du médecin uniquement avec un survivant près de la Navi",()=>{
  const medic={id:"patch",hp:5,pos:5}, agent={id:"a",hp:5,pos:9};
  const t={width:5,height:3,navi:{footprint:[6,7]},team:[medic,agent],integrity:70};
  assert.equal(canRetreat(t),false);
  medic.hp=0;
  assert.equal(canRetreat(t),false);
  agent.pos=13;
  assert.equal(canRetreat(t),true);
  t.carrier=agent.id;
  assert.equal(canExtract(t),true);
  agent.hp=0;
  assert.equal(canRetreat(t),false);
});

test("La mort du client laisse les survivants jouer et rejoindre la Navi",async()=>{
  const app=session(), t=app.run.tactical=buildMission(CONTRACTS[0],9,0);
  const agent=t.team[0];
  agent.pos=t.exit;
  agent.action=false;
  t.carrier=agent.id;
  t.round=t.roundLimit;
  const health=[];
  app.native={syncClientHealth:value=>health.push(value)};
  app.fireTurret=async()=>{};
  await app.nextMissionRound();
  assert.equal(agent.action,true);
  assert.equal(canExtract(t),false);
  assert.equal(canRetreat(t),true);
  assert.equal(roundsRemaining(t),null);
  await app.nextMissionRound();
  assert.deepEqual(health,[0]);
  assert.equal(app.encounter,t);
});

test("Abandon de mission uniquement près de la Navi et sans repli déjà actif",()=>{
  const medic={id:"patch",hp:5,pos:5}, agent={id:"a",hp:5,pos:9};
  const t={width:5,height:3,navi:{footprint:[6,7]},team:[medic,agent],integrity:70};
  assert.equal(canAbandon(t),true);
  medic.pos=9;
  assert.equal(canAbandon(t),false);
  agent.pos=13;
  assert.equal(canAbandon(t),true);
  medic.hp=0;
  assert.equal(canAbandon(t),false);
  assert.equal(canRetreat(t),true);
  medic.hp=5;
  t.integrity=0;
  assert.equal(canAbandon(t),false);
  assert.equal(canRetreat(t),true);
});

import red from "../content/red.mjs";
import cemk from "../content/cemk.mjs";
import { CREW, humanityOf, maxHumanity } from "./game.mjs";
import { crewEquipment } from "./cpr.mjs";

export const categories = { weapons:"Armes", cyberware:"Implants", gear:"Matériel", armor:"Protections", ammo:"Munitions",
  upgrades:"Accessoires", drugs:"Pharmacie", programs:"Programmes", clothing:"Vêtements", vehicles:"Véhicules" };
// Le catalogue complet reste lisible pour les anciennes sauvegardes.
const common=["Smartgun Link","Flashlight","Radio Communicator"];
const specialties={
  rook:["Gorilla Arm","Berserk Implant","Arasaka HJSH-18 Masamune","Heavy Armorjack (Body)"],
  suture:["Medtech Bag","Medscanner","Speedheal","Constitutional Arms Unity"],
  patch:["Medtech Bag","Grapple Hand","Cryopump","Light Armorjack (Body)"],
  echo:["TeleOptics","Sniping Scope","Militech M-10AF Lexington","Light Armorjack (Body)"],
  fuse:["Budget Arms Carnage","Rostović DB-2 Satara","Heavy Armorjack (Body)","Grafted Muscle and Bone Lace"],
  kite:["Mantis Blade","Sandevistan","Militech M-76e Omaha","Light Armorjack (Body)"]
};
const everyone = CREW.map(u=>u.id);
const heavy = ["rook","fuse"], rescue = ["patch","suture"], scouts = ["echo","kite"];
const exclusive = {
  rook:/^(Gorilla Arm|Berserk Implant|Popup Shield|Bullet Proof Shield)$/,
  suture:/^(Cryotank|Speedheal|Antibiotic|Rapidetox|Immunoblockers)$/,
  patch:/^(Cryopump|Grapple Hand|Jump Booster)$/,
  fuse:/Projectile Launch System|Popup Grenade|Helix|Hurricane|Railgun/,
  echo:/^(TeleOptics|Radar\/Sonar Implant|Sniping Scope)$/,
  kite:/^(Monowire|Mantis Blade|Lock Picking Set|Ex-Disk|Neuroport Cyberdeck Port)$/
};
function access(r) {
  const name = r.en || r.name;
  if (r.key==="vehicles" || r.type==="vehicle" || /Vial of|Sexual Implant|Black Lace|Blue Glass|^Boost$|^Smash$|Synthcoke|Biotoxin|Poison|Flamethrower|Experimental Sandevistan/.test(name)) return [];
  for (const [id,pattern] of Object.entries(exclusive)) if(pattern.test(name)) return [id];
  if (r.key==="drugs" || /Medscanner|Medtech Bag|Airhypo/.test(name)) return rescue;
  if (r.type==="sniperRifle") return ["echo"];
  if (["rocketLauncher","grenadeLauncher","rocket","grenade"].includes(r.type) || ["rocket","grenade"].includes(r.ammo) || /grenade launcher|rocket launcher|roquette/i.test(name)) return ["fuse"];
  if (["shotgun","assaultRifle","veryHeavyMelee","borgware"].includes(r.type) || r.penalty>=2 || /Burya|Linear Frame|Crusher/.test(name)) return heavy;
  if (r.key==="programs" || /Cyberdeck|Virtuality|Bug Detector|Homing Tracer|Tracer Button|Low Light|Binoculars/.test(name) || r.type==="cyberdeck") return scouts;
  if (r.type==="bow") return ["kite"];
  return everyone;
}
const benefits = [
  [/^Monowire$|^Lock Picking Set$/, {initiative:1}], [/^Projectile Launch System$|^Popup Grenade Launcher$/, {initiative:1}],
  [/^Medscanner$/, {care:2}], [/^Medtech Bag$|^Airhypo$|^Stim$/, {care:1}],
  [/^Cryopump$/, {recovery:10}], [/^Cryotank$|^Speedheal$/, {recovery:15}],
  [/TeleOptics|Radar\/Sonar|Low Light|Binoculars|Infrared Nightvision/, {vision:2}],
  [/Image Enhance|Amplified Hearing|Smart Glasses|Flashlight|Sensor Array|Neuroport$|Homing Tracer|Virtuality|Tracer Button|MicroOptics/, {vision:1}],
  [/Jump Booster|Skate Foot|Grapple Hand/, {move:2}],
  [/Grapple Gun|Grip Foot|Gorilla Arm|Mantis Blade|Linear Frame|Grafted Muscle/, {move:1}],
  [/Sandevistan/, {initiative:3}], [/Kerenzikov|Berserk Implant/, {initiative:2}],
  [/Radio Communicator|Internal Agent|^Agent$|^Self-ICE$|^Bug Detector$|^Scrambler|^Radar Detector|^Ex-Disk/, {initiative:1}],
  [/^Targeting Scope$|^Sniping Scope$/, {aim:1}], [/^Smartgun Link$/, {hit:1}]
];
export const effects = {care:"stabilisation",recovery:"intégrité après stabilisation",move:"MOUV",vision:"cases de vision",initiative:"initiative",aim:"tir visé",hit:"tir"};
// Équilibrage de la campagne solo, sans modifier le catalogue CEMK.
const weaponStats = new Map([
  ["Arasaka HJSH-18 Masamune", {damage:"6d6"}],
  ["Budget Arms Carnage", {damage:"5d6+2"}],
  ["Rostović DB-2 Satara", {damage:"6d6"}],
  ["Constitutional Arms Unity", {damage:"4d6", aimedDamage:"5d6"}],
  ["Militech M-76e Omaha", {damage:"4d6"}]
]);
function prepare(r) {
  const stats=weaponStats.get(r.en);
  if(stats) r={...r,...stats,desc:stats.aimedDamage
    ? r.desc.replace("4d6",stats.aimedDamage) : r.desc};
  const group = r.key==="weapons-branded"?"weapons":r.key;
  const gun = group==="weapons" && r.mag>0 && r.damage!=="0" && r.en!=="Dartgun";
  const slot = r.key==="gear" && /^(Radio Communicator|Agent|Scrambler|Disposable Cell)/.test(r.en)?"Communications":
    r.key==="gear" && /^(Grapple Gun|Rope|Carryall)/.test(r.en)?"Mobilité":
    gun?"Arme":group==="weapons"?"Secondaire":r.body?"Gilet":r.head?"Casque":
    group==="cyberware" ? r.base ? "Support "+r.type : "Implant "+r.type :
    group==="gear" && /Medtech|Medscanner|Cryo|Airhypo/.test(r.en)?"Secours":categories[group];
  const bonus = benefits.find(([pattern])=>pattern.test(r.en))?.[1]??{};
  const subsidy = !r.price && group==="drugs";
  return {...r,group,gun,slot,bonus,access:access(r),price:subsidy?100:r.price,subsidy};
}
const index = new Map([...red,...cemk].map(prepare).map(r=>[r.id,r]));
const selection = new Map();
for (const item of index.values()) {
  if (item.key==="cyberware" && ["Radio Communicator","Medscanner"].includes(item.en)) continue;
  const agents=everyone.filter(id=>item.access.includes(id) &&
    (common.includes(item.en) || specialties[id].includes(item.en)));
  if (agents.length) selection.set(item.id,agents);
}
export const catalog = [...index.values()].filter(r=>selection.has(r.id));
export const buyers = r=>selection.get(r.id)??[];
export function offers(id) {
  return catalog.filter(r=>buyers(r).includes(id)).sort((a,b)=>
    Number(common.includes(a.en))-Number(common.includes(b.en)) || a.price-b.price);
}
export function legacyReserve(run,id) {
  return Object.keys(run.stock??{}).map(key=>index.get(key)).filter(r=>
    r?.access.includes(id) && !buyers(r).length && stock(run,r)>0);
}
export const worn = (run,id) => (run.armory?.[id]??[]).map(key=>index.get(key)).filter(Boolean);
export const stock = (run,r) => (run.stock?.[r.id]??0)-everyone.filter(id=>worn(run,id).includes(r)).length;
export function conflicts(a,b) {
  return a.slot===b.slot || (a.head && b.head) || (a.body && b.body);
}
export function changeKit(run,id,key,action) {
  const r = index.get(key);
  if(run.phase!=="dispatch" || !humanityOf(run,id) || !r?.access.includes(id)) throw Error("Dotation non autorisée.");
  const items = worn(run,id);
  if(action==="remove" && items.includes(r)) {
    run.armory[id]=items.filter(x=>x!==r).map(x=>x.id);
    return;
  }
  if(items.includes(r) || !["buy","equip"].includes(action)) throw Error("Attribution impossible.");
  if((action==="buy" || buyers(r).length) && !buyers(r).includes(id)) throw Error("Article hors sélection pour cet agent.");
  if(action==="buy"){
    if(!Number.isFinite(run.credits)||run.credits<r.price) throw Error("Budget insuffisant.");
    run.credits-=r.price;
    run.stock??={};
    run.stock[key]=(run.stock[key]??0)+1;
  } else if(stock(run,r)<1) throw Error("Aucun exemplaire en réserve.");
  run.armory??={};
  run.armory[id]=[...items.filter(x=>!conflicts(x,r)),r].map(x=>x.id);
}

const family = {medPistol:"Medium Pistol",heavyPistol:"Heavy Pistol",vHeavyPistol:"Very Heavy Pistol",smg:"SMG",shotgun:"Shotgun",
  assaultRifle:"Assault Rifle",sniperRifle:"Sniper Rifle",rocketLauncher:"Rocket Launcher",grenadeLauncher:"Grenade Launcher"};
export function loadout(run,id) {
  const items=worn(run,id), base=crewEquipment(id);
  const bonus={};
  for(const item of items) for(const [key,n] of Object.entries(item.bonus)) bonus[key]=Math.max(bonus[key]??0,n);
  const gun=items.find(r=>r.gun), body=items.find(r=>r.body), head=items.find(r=>r.head);
  const weapon=gun??base.gun;
  const ammo=items.find(r=>r.group==="ammo" && r.ammo===weapon.ammo && ["basic","armorPiercing","rubber","incendiary","expansive","smart"].includes(r.type));
  const accessory=items.find(r=>r.group==="upgrades");
  const standard=!gun || (!gun.cemk && gun.page<347);
  const canConvert=standard && !(accessory?.mode==="Tech" && weapon.type.endsWith("Launcher"));
  const mode=gun?.mode || (canConvert && accessory?.mode) || null;
  const model=weapon.type==="smg" && weapon.ammo==="heavyPistol"?"Heavy SMG":family[weapon.type];
  const capacity=accessory?.capacity && accessory.en.endsWith("("+model+")") && standard ? accessory.capacity : 0;
  const inventory=items.filter(r=>!r.gun&&!r.body&&!r.head&&r!==ammo).map(({name,desc})=>({name,desc}));
  const penalty=Math.max(body?.penalty??0,head?.penalty??0);
  return {bonus,gun,body,head,ammo,capacity,mode,penalty,inventory,ids:items.map(x=>x.id)};
}
export const healingCost = 100;
export const blockerCost = 100;
export function buyBlockers(run,id,random=Math.random) {
  const before = humanityOf(run,id);
  if (run.phase !== "dispatch" || !CREW.some(unit=>unit.id===id) ||
      !(before>0 && before<maxHumanity) || !Number.isFinite(run.credits) || run.credits<blockerCost)
    throw Error("Achat de bêtahalopéridol impossible.");
  const dice = Array.from({length:2},()=>1+Math.floor(random()*6));
  const after = Math.min(maxHumanity,before+dice.reduce((sum,d)=>sum+d,0));
  run.personnel ??= {};
  (run.personnel[id] ??= {}).humanity = after;
  run.credits -= blockerCost;
  return {dice,gain:after-before};
}
export function healthOf(run,id) {
  const agent = run.personnel?.[id];
  const maxHp = agent?.maxHp ?? crewEquipment(id).maxHp;
  return {hp:agent?.hp ?? maxHp, maxHp};
}
export function canDeploy(run,id) {
  return CREW.some(u=>u.id===id) && humanityOf(run,id)>0 && healthOf(run,id).hp>0;
}
export function heal(run,id) {
  const {hp,maxHp} = healthOf(run,id);
  if (run.phase !== "dispatch" || !humanityOf(run,id) || hp >= maxHp ||
      !Number.isFinite(run.credits) || run.credits < healingCost) throw Error("Soins impossibles.");
  run.credits -= healingCost;
  run.personnel[id].hp = maxHp;
}

export function deploy(run,unit) {
  unit = {...unit,...healthOf(run,unit.id)};
  const kit=loadout(run,unit.id);
  if(!kit.ids.length) return unit;
  return {...unit,kit,vision:(unit.vision??7)+(kit.bonus.vision??0)};
}

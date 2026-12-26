import { CREW, buildMission, modeFor, log } from "./game.mjs";
import { deploy, loadout } from "./armory.mjs";

export const supplies = [
  {id:"care", icon:"kit-medical", name:"Kit médical", detail:"1 soin gratuit par ce médecin", medic:true},
  {id:"ammo", icon:"boxes-stacked", name:"Munitions", detail:"+1 chargeur en réserve"},
  {id:"optics", icon:"binoculars", name:"Optiques", detail:"+2 cases de vision", vision:2},
  {id:"time", icon:"stopwatch", name:"Cryostabilisateur", detail:"+2 tours pour l’équipe", cost:"−1 MOUV", bonus:{move:-1}},
  {id:"sprint", icon:"person-running", name:"Exo-jambières", detail:"+2 MOUV", cost:"−2 cases de vision", vision:-2, bonus:{move:2}},
  {id:"scope", icon:"crosshairs", name:"Viseur de précision", detail:"+3 au tir visé", cost:"−2 en initiative", bonus:{aim:3,initiative:-2}},
  {id:"reflex", icon:"bolt", name:"Accélérateur neural", detail:"+4 en initiative", cost:"−1 case de vision", vision:-1, bonus:{initiative:4}},
  {id:"triage", icon:"heart-pulse", name:"Station de triage", detail:"+3 en stabilisation", cost:"−1 MOUV", medic:true, bonus:{care:3,move:-1}},
  {id:"thermal", icon:"eye", name:"Vision thermique", detail:"Voit à travers les murs et la fumée", cost:"−1 case de vision", vision:-1, thermal:true},
  {id:"frag", icon:"bomb", name:"Grenade frag", detail:"1 grenade · 6d6 en zone", cost:"−1 MOUV", grenade:"frag", bonus:{move:-1}},
  {id:"emp", icon:"plug-circle-bolt", name:"Grenade IEM", detail:"1 grenade · étourdit 1 tour en zone", cost:"−1 case de vision", vision:-1, grenade:"emp"},
  {id:"smoke", icon:"smog", name:"Grenade fumigène", detail:"1 fumigène · coupe la vue (2 tours)", cost:"−1 MOUV", grenade:"smoke", bonus:{move:-1}}
];

export function prepare(run, now = Date.now(), crew = run.crew ?? CREW.slice(0,3).map(unit => unit.id)) {
  const duration = modeFor(run).prepSeconds * 1000;
  const choices = Object.fromEntries(crew.map(id => [id, supplyFor(null, CREW.find(unit => unit.id === id)).id]));
  return {duration, deadline:now + duration, choices};
}

export function supplyFor(prep, unit) {
  const id = prep?.choices?.[unit.id] ?? prep?.choice;
  const fallback = unit.medic ? "care" : unit.vision ? "optics" : "ammo";
  return supplies.find(item => item.id === id && (!item.medic || unit.medic))
    ?? supplies.find(item => item.id === fallback);
}

export function insertTeam(run, contract) {
  const prep = run.flight;
  const crew = run.crew ?? CREW.slice(0,3).map(unit => unit.id);
  // Former saves had one shared kit or timer, and no movement penalty.
  const legacy = !prep?.choices && prep?.choice;
  const team = crew.map(id => {
    const unit = CREW.find(unit => unit.id === id);
    const member = deploy(run, unit);
    if (legacy === "care" || legacy === "time") return member;
    const supply = supplyFor(prep, unit);
    member.supply = supply.id;
    if (supply.vision) member.vision = (member.vision ?? 7) + supply.vision;
    if (supply.thermal) member.thermal = true;
    if (supply.grenade) member.grenade = { type: supply.grenade, count: 1 };
    if (supply.id === "care") member.freeCare = true;
    if (supply.bonus) {
      member.kit ??= loadout(run, id);
      const bonus = member.kit.bonus;
      for (const [stat, delta] of Object.entries(supply.bonus)) bonus[stat] = (bonus[stat] ?? 0) + delta;
    }
    return member;
  });
  const tactical = buildMission(contract, run.seed, 0, team);
  tactical.freeCare = legacy === "care";
  if (legacy === "time") tactical.roundLimit += 2;
  for (const member of team) {
    if (member.supply === "time") tactical.roundLimit += 2;
    const supply = supplies.find(item => item.id === member.supply);
    if (supply) log(tactical, member.name + " · " + supply.name);
  }
  return tactical;
}

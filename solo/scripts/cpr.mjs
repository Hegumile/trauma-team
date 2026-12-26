import { standardDV, weaponTable, shotCapacity } from "./rules.mjs";
import { prepareDamage, addMarginDice } from "../../automation/scripts/margin.mjs";
import { clientPortrait, crewPortrait } from "./game.mjs";
import { GANG_WEAPONS, enemyProfileById, gangSprite } from "./gangs.mjs";

export const ID = "trauma-team";
export const HP = "system.derivedStats.hp.value";
const MAG = "system.magazine.value";
const statNames = ["int", "ref", "dex", "tech", "cool", "will", "luck", "move", "body", "emp"];
const weapons = GANG_WEAPONS;
const roles = {
  rook: { stats: [5,8,7,5,7,7,6,6,7,4], role: "Solo", weapon: "rifle", sp: 11, implant: "Bras cybernétique", cyberware: "Cyberarm",
    skills: { "Shoulder Arms": 6, Handgun: 4, Evasion: 6, Athletics: 4, Perception: 4, Brawling: 4, Tactics: 6, Concentration: 6 } },
  suture: { stats: [7,7,6,8,5,6,6,6,5,6], role: "Medtech", weapon: "heavy", sp: 7, implant: "Biomoniteur", cyberware: "Biomonitor",
    skills: { Handgun: 6, "First Aid": 6, "Paramedic": 6, Perception: 4, Evasion: 4, Conversation: 6, "Human Perception": 6 } },
  echo: { stats: [7,8,8,5,5,6,5,8,4,6], role: "Solo", weapon: "smg", sp: 7, implant: "Cyberoptique · vision 9 cases", cyberware: "Cybereye",
    skills: { Handgun: 6, Stealth: 6, Perception: 6, Athletics: 6, Evasion: 6, Tracking: 6, "Local Expert": 4 } },
  patch: { stats:[6,6,7,7,6,5,5,8,5,6], role:"Medtech", weapon:"pistol", sp:7, implant:"Biomoniteur", cyberware:"Biomonitor",
    skills:{Handgun:5, "First Aid":6, Paramedic:5, Athletics:6, Evasion:4} },
  fuse: { stats:[5,7,6,6,5,7,5,5,8,5], role:"Solo", weapon:"shotgun", sp:11, implant:"Bras cybernétique", cyberware:"Cyberarm",
    skills:{"Shoulder Arms":6, Tactics:5, Evasion:5, Brawling:6} },
  kite: { stats:[6,8,7,5,5,6,5,8,5,5], role:"Solo", weapon:"heavy", sp:7, implant:"Cyberoptique · vision 8 cases", cyberware:"Cybereye",
    skills:{Handgun:5, Stealth:6, Evasion:6, Perception:5, Athletics:6} }
};
export function crewEquipment(id) {
  const {stats,weapon,sp,implant} = roles[id];
  return {maxHp:10+5*Math.ceil((stats[8]+stats[5])/2),ref:stats[1],tech:stats[3],move:stats[7],body:stats[8],sp,implant,gun:weapons[weapon],weapon:weapons[weapon].name};
}
const threats = [
  { stats: [3,5,5,3,4,3,3,5,3,3], weapon: "pistol", sp: 2, skills: { Handgun: 3, Evasion: 2 } },
  { stats: [4,6,5,3,4,4,3,5,4,3], weapon: "heavy", sp: 2, skills: { Handgun: 4, Evasion: 3 } },
  { stats: [4,6,6,4,5,4,3,6,5,3], weapon: "smg", sp: 4, skills: { Handgun: 4, Evasion: 4 } },
  { stats: [5,7,6,4,5,5,4,6,5,4], weapon: "rifle", sp: 4, skills: { "Shoulder Arms": 4, Evasion: 4 } }
];
const ENEMY_DEFENSE_REDUCTION = 2;
const armorName = sp => sp >= 11 ? "Light Armorjack" : sp >= 7 ? "Kevlar" : sp >= 4 ? "Leather" : "Vêtements renforcés";
const civilian = { stats: [5,4,4,5,4,4,4,4,4,5], skills: {} };
const systemUtils = () => import(foundry.utils.getRoute("systems/" + game.system.id + "/modules/utils/cpr-systemUtils.js")).then(module => module.default);
const skillAliases = { "Shoulder Arms": ["Épaules", "Armes d’épaule", "Armes d'épaule"], Handgun: ["Armes de poing","Pistolet"] };
const asset = key => "systems/trauma-team/solo/assets/" + key + "-2070.png";
const normalize = name => name.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
const health = actor => actor.system.derivedStats.hp;

function actorItems(profile, coreSkills, roleDocs, cyberDocs) {
  const skillName = key => {
    const choices = [key, ...(skillAliases[key] ?? [])].map(normalize);
    return coreSkills.find(item => choices.includes(normalize(item.name)))?.name ?? key;
  };
  const ranks = new Map(Object.entries(profile.skills).map(([key, rank]) => [skillName(key), rank]));
  const items = coreSkills.map(item => ({
    name: item.name, type: item.type, img: item.img,
    system: { ...item.toObject().system, level: ranks.get(item.name) ?? (item.system.basic ? 2 : 0) }
  }));
  for (const [name, level] of ranks) {
    if (!items.some(skill => skill.name === name)) {
      items.push({ name, type: "skill", system: { level, stat: name === "First Aid" || name === "Paramedic" ? "tech" : "ref" } });
    }
  }
  const role = roleDocs.find(item => item.name === profile.role);
  if (role) items.push({ name: role.name, type: "role", img: role.img, system: { ...role.toObject().system, rank: 4 } });
  const implant = cyberDocs.find(item => normalize(item.name) === normalize(profile.cyberware ?? ""));
  if (implant) items.push({name:implant.name,type:implant.type,img:implant.img,system:implant.toObject().system});
  if (!profile.weapon) return items;

  const weapon = weapons[profile.weapon];
  const isMelee = Boolean(weapon.melee);
  if (!isMelee) {
    const ammoId = foundry.utils.randomID();
    items.push({
      _id: ammoId, name: "Munition standard · " + weapon.name, type: "ammo",
      system: { amount: weapon.magazine * 2, variety: weapon.ammo }
    }, {
      name: weapon.name, type: "weapon",
      flags: {
        [ID]: {
          primary: true,
          smart: Boolean(weapon.smart),
          ignoreArmorPercent: weapon.ignoreArmorPercent ?? 0,
          quality: weapon.quality ?? "standard"
        }
      },
      system: {
        equipped: "equipped", isRanged: true, weaponType: weapon.type,
        weaponSkill: skillName(weapon.skill), damage: weapon.damage, rof: weapon.rof, dvTable: weaponTable(weapon.type),
        quality: weapon.quality ?? "standard",
        fireModes: { autoFire: weapon.auto ?? 0, suppressiveFire: Boolean(weapon.auto) },
        magazine: { value: weapon.magazine, max: weapon.magazine },
        ammoVariety: [weapon.ammo], installedItems: { allowedTypes: ["ammo", "itemUpgrade"], list: [ammoId] }
      }
    });
  } else {
    items.push({
      name: weapon.name, type: "weapon",
      flags: {
        [ID]: {
          primary: true,
          melee: true,
          ignoreArmorPercent: weapon.ignoreArmorPercent ?? 0,
          quality: weapon.quality ?? "standard"
        }
      },
      system: {
        equipped: "equipped", isRanged: false, weaponType: weapon.type,
        weaponSkill: skillName(weapon.skill), damage: weapon.damage, rof: weapon.rof ?? 2,
        quality: weapon.quality ?? "standard"
      }
    });
  }
  const meleeWeapon = profile.meleeWeapon ? weapons[profile.meleeWeapon] : null;
  if (meleeWeapon) {
    items.push({
      name: meleeWeapon.name, type: "weapon",
      flags: {
        [ID]: {
          melee: true,
          implant: Boolean(meleeWeapon.implant),
          ignoreArmorPercent: meleeWeapon.ignoreArmorPercent ?? 0,
          quality: meleeWeapon.quality ?? "standard"
        }
      },
      system: {
        equipped: "equipped", isRanged: false, weaponType: meleeWeapon.type,
        weaponSkill: skillName(meleeWeapon.skill), damage: meleeWeapon.damage, rof: meleeWeapon.rof ?? 2,
        quality: meleeWeapon.quality ?? "standard"
      }
    });
  }
  items.push({
    name: armorName(profile.sp),
    type: "armor", system: { equipped: "equipped", bodyLocation: { sp: profile.sp } }
  });
  return items;
}

export async function roster(tactical, contract) {
  const entries = [
    ...(tactical.navi ? [{ key:"navi", name:tactical.navi.name, type:"mook", portrait:"navi",
      profile:{stats:roles.rook.stats, weapon:"rifle", sp:11, skills:{"Shoulder Arms":6}},
      bio:"Défense automatique du point d’extraction." }] : []),
    ...tactical.team.map(unit => ({ key: unit.id, name: unit.name, type: "character", portrait: unit.id,
      profile: roles[unit.id], bio: unit.bio })),
    ...tactical.enemies.map((unit, i) => {
      const archetype = unit.profileId ? enemyProfileById(unit.profileId) : null;
      return {
        key: unit.profileId ? "enemy-" + unit.profileId : unit.id,
        name: archetype?.name ?? unit.name,
        type: "mook",
        portrait: i < 2 ? "hostile" : "security",
        sprite: archetype ? gangSprite(unit) : null,
        profile: archetype ?? threats[i % threats.length],
        bio: archetype?.bio ?? "Opposition de terrain."
      };
    }),
    { key: "client-" + contract.id, name: contract.client, type: "mook", portrait: "client",
      profile: civilian, bio: contract.details }
  ];
  const byKey = new Map(game.actors.filter(actor => actor.getFlag(ID, "roster")).map(actor => [actor.getFlag(ID, "roster"), actor]));
  const missing = entries.filter(entry => !byKey.has(entry.key));
  if (missing.length) {
    const folder = game.folders.find(doc => doc.type === "Actor" && doc.getFlag(ID, "rosterFolder"))
      ?? await Folder.create({ name: "Ligne rouge", type: "Actor", color: "#b1384e", flags: { [ID]: { rosterFolder: true } } });
    const utils = await systemUtils();
    const [skills, roleDocs, cyberDocs] = await Promise.all([
      utils.GetCoreSkills(), game.packs.get(game.system.id + ".core_roles")?.getDocuments() ?? [],
      game.packs.get(game.system.id + ".core_cyberware")?.getDocuments() ?? []
    ]);
    const created = await CONFIG.Actor.documentClass.createDocuments(missing.map(({ key, name, type, portrait, sprite, profile, bio }) => {
      const stats = Object.fromEntries(statNames.map((stat, i) => [stat, { value: profile.stats[i] }]));
      stats.luck.max = stats.luck.value;
      stats.emp.max = stats.emp.value;
      const hp = 10 + 5 * Math.ceil((stats.body.value + stats.will.value) / 2);
      const humanity = stats.emp.value * 10;
      const image = key === "navi" ? "systems/trauma-team/solo/assets/navi-secours.png"
        : key.startsWith("client-") ? clientPortrait(contract)
        : type === "character" ? crewPortrait(key)
        : sprite || asset(portrait);
      return {
        name, type, folder: folder.id, img: image, items: actorItems(profile, skills, roleDocs, cyberDocs),
        flags: { [ID]: { roster: key } },
        system: {
          stats, information: { alias: name, description: bio },
          derivedStats: { hp: { value: hp, max: hp }, humanity: { value: humanity, max: humanity } },
          ...(type === "character" ? { lifepath: { personality: bio } } : {})
        },
        prototypeToken: { actorLink: false, texture: { src: image }, bar1: { attribute: "derivedStats.hp" } }
      };
    }), { keepEmbeddedIds: true });
    for (const actor of created) byKey.set(actor.getFlag(ID, "roster"), actor);
  }
  for (const entry of entries) {
    const actor = byKey.get(entry.key);
    if (entry.key === "client-random" && (actor.name !== entry.name || actor.system.information.description !== entry.bio)) {
      await actor.update({ name: entry.name, "system.information.alias": entry.name, "system.information.description": entry.bio });
    }
    const weapon = actor.itemTypes.weapon.find(item => item.getFlag(ID, "primary"));
    const spec = entry.profile?.weapon ? weapons[entry.profile.weapon] : null;
    if (weapon && spec && !spec.melee) {
      const updates = {};
      const table = weaponTable(spec.type);
      if (weapon.system.weaponType !== spec.type) updates["system.weaponType"] = spec.type;
      if (table && weapon.system.dvTable !== table) updates["system.dvTable"] = table;
      if (weapon.system.quality !== (spec.quality ?? "standard")) updates["system.quality"] = spec.quality ?? "standard";
      const flags = weapon.flags?.[ID] ?? {};
      if (Boolean(flags.smart) !== Boolean(spec.smart)) updates[`flags.${ID}.smart`] = Boolean(spec.smart);
      if ((flags.quality ?? "standard") !== (spec.quality ?? "standard")) updates[`flags.${ID}.quality`] = spec.quality ?? "standard";
      if ((flags.ignoreArmorPercent ?? 0) !== (spec.ignoreArmorPercent ?? 0)) updates[`flags.${ID}.ignoreArmorPercent`] = spec.ignoreArmorPercent ?? 0;
      if (Object.keys(updates).length) await weapon.update(updates);
    } else {
      await alignWeaponTable(weapon);
    }
    if (/^(?:enemy|hostile)-/.test(entry.key) && Number.isFinite(entry.profile?.sp)) {
      const armor = actor.itemTypes.armor.find(item => item.system.equipped === "equipped" && item.system.bodyLocation);
      if (armor && armor.system.bodyLocation.sp !== entry.profile.sp) {
        await armor.update({ name: armorName(entry.profile.sp), "system.bodyLocation.sp": entry.profile.sp });
      }
    }
    if (/^systems\/trauma-team\/solo\/assets\/(?:rook|suture|echo|hostile|client)\.png$/.test(actor.img)) {
      await actor.update({ img: asset(entry.portrait), "prototypeToken.texture.src": asset(entry.portrait) });
    }
  }
  return byKey;
}

export async function alignWeaponTable(weapon) {
  const name = weaponTable(weapon?.system.weaponType);
  if (name && weapon.system.dvTable !== name) await weapon.update({ "system.dvTable": name });
}

const MELEE_TYPES = new Set(["lightMelee", "medMelee", "heavyMelee", "veryHeavyMelee", "unarmed", "brawling"]);

export function isMeleeWeapon(item) {
  if (!item) return false;
  return item.system?.isRanged === false || Boolean(item.flags?.[ID]?.melee) || MELEE_TYPES.has(item.system?.weaponType);
}

export function meleeWeaponOf(actor) {
  return actor?.itemTypes?.weapon?.find(item => item.system.equipped === "equipped" && isMeleeWeapon(item));
}

export function weaponOf(actor) {
  const weapons = actor.itemTypes.weapon.filter(item => item.system.equipped === "equipped");
  return weapons.find(item => item.id === actor.system.externalData.currentWeapon?.id)
    ?? weapons.find(item => item.getFlag(ID, "primary"))
    ?? weapons.find(item => item.system.isRanged)
    ?? weapons[0];
}

export function readSheet(unit, actor) {
  const weapon = weaponOf(actor);
  const melee = isMeleeWeapon(weapon);
  unit.hp = Math.max(0, health(actor).value);
  unit.maxHp = health(actor).max;
  unit.move = Math.max(1, actor.getStat("move") + actor.getArmorPenaltyMods("move") + (unit.kit?.bonus.move??0));
  unit.ref = actor.getStat("ref");
  unit.will = actor.getStat("will");
  unit.rof = shotCapacity(weapon?.system.rof);
  unit.weapon = weapon?.name ?? "Sans arme équipée";
  unit.melee = melee;
  const burst = !melee && (weapon?.system.fireModes?.autoFire > 0 ||
    ["assaultRifle", "smg", "heavySmg"].includes(weapon?.system.weaponType));
  unit.ammo = melee ? 0 : (weapon?.system.magazine.value ?? 0);
  unit.minAmmo = melee ? 0 : (burst ? 10 : 1);
  unit.maxAmmo = !melee && weapon ? unit.ammo + weapon.getUpgradedMagazine() : 0;
  unit.reserve = melee ? 0 : (weapon?.getInstalledItems("ammo")[0]?.system.amount ?? 0);
}

export async function reloadWeapon(actor) {
  const item = weaponOf(actor);
  if (!item || item.getUpgradedMagazine() <= 0 || !item.getInstalledItems("ammo")[0]?.system.amount) return false;
  await item.reload();
  return true;
}

function findSkill(actor, aliases) {
  const names = aliases.map(normalize);
  return actor.itemTypes.skill.find(skill => names.includes(normalize(skill.name)));
}

export async function stabilizeClient(actor, client, bonus = 0) {
  const skills = [["First Aid", "Premiers secours", "Premiers soins"], ["Paramedic", "Assistance médicale"]]
    .map(names => findSkill(actor, names)).filter(Boolean);
  const skill = skills.sort((a, b) => b.system.level - a.system.level)[0];
  const hp = health(client);
  const defense = hp.value <= 0 ? 15 : hp.value < Math.ceil(hp.max / 2) ? 13 : 10;
  if (!skill) return { defense, total: null, success: false };
  const roll = skill.createRoll("skill", actor);
  await roll.roll();
  const total = roll.resultTotal + bonus;
  if (total > defense && hp.value <= 0) await client.update({ [HP]: 1 });
  return { defense, total, success: total > defense };
}

async function rollCPR(test, silent) {
  if (!silent) return test.roll();
  // Keep the system's result calculation, including the single critical d10, without its 3D dice bridge.
  const Roll = foundry.dice.Roll;
  test._roll = await new Roll(test.formula).evaluate();
  test.initialRoll = test._roll.total;
  const term = test._roll.terms[0];
  test.faces = term.results?.map(result => result.result) ?? [];
  if (test.wasCritical() && test.calculateCritical) {
    test._critRoll = await new Roll(test.formula).evaluate();
    test.criticalRoll = test._critRoll.total;
  }
  test._computeResult();
}

export async function buildAttack(source, victim, meters, aimed, silent = false, targetEnemy = false, kit, cover = 0, penalty = 0, accuracy = 0, preferMelee = false) {
  const actor = source.actor;
  const item = (preferMelee && meleeWeaponOf(actor)) || weaponOf(actor);
  const melee = isMeleeWeapon(item);
  if (!item || (!melee && !item.system.magazine.value)) return null;
  const attackType = aimed ? "aimed" : "single";
  const burst = !melee && (item.system.fireModes?.autoFire > 0 ||
    ["assaultRifle", "smg", "heavySmg"].includes(item.system.weaponType));
  if (!melee && burst && !kit?.gun && item.system.magazine.value < 10) return null;
  let dv = melee ? 10 : standardDV(item.system.weaponType, meters);
  if (dv === null) return null;
  if (dv === undefined) {
    const utils = await systemUtils();
    const table = utils.FindWeaponDvTable(await utils.GetDvTables(), utils.GetWeaponDvName(item));
    const entry = table?.results.find(result => Math.ceil(meters) >= result.range[0] && Math.ceil(meters) <= result.range[1]);
    dv = Number.parseInt(entry?.name || entry?.text || entry?.description, 10);
  }
  if (!Number.isFinite(dv)) throw new Error("Table de difficulté introuvable pour « " + item.name + " ».");
  let defense = dv;
  if (melee || victim.actor.getStat("ref") >= 8) {
    const skill = findSkill(victim.actor, melee ? ["Evasion", "Esquive", "Brawling", "Bagarre"] : ["Evasion", "Esquive"]);
    const roll = skill?.createRoll("skill", victim.actor);
    if (roll) { await rollCPR(roll, silent || targetEnemy); defense = Math.max(dv, roll.resultTotal); }
  }
  if (!melee) defense += cover;
  if (targetEnemy) defense = Math.max(1, defense - ENEMY_DEFENSE_REDUCTION);
  const attack = item.createRoll(aimed ? "aimed" : "attack", actor);
  if (!attack) return null;
  await rollCPR(attack, silent);
  const itemFlags = item.flags?.[ID] ?? {};
  const quality = kit?.gun?.quality ?? itemFlags.quality ?? item.system?.quality;
  const total = attack.resultTotal + accuracy - penalty + (aimed ? kit?.bonus.aim??0 : 0)
    + Math.max(kit?.bonus.hit??0, (kit?.mode==="Smart" || itemFlags.smart)?1:0)
    + (quality === "excellent" ? 1 : 0);
  const hit = total > defense;
  let damage;
  if (hit) {
    const options = { attackType, useWeaponDamage: false };
    Hooks.callAll("cprCombatAutomation.configureDamage", options);
    const roll = item.createRoll("damage", actor, { targetTokenUuid: victim.uuid, damageType: aimed ? "aimed" : "damage", ignoreForcedAutofire: options.useWeaponDamage });
    prepareDamage({
      roll, attackType, margin: total - defense, dvMargin: total - dv - (melee ? 0 : cover),
      skillRank: actor.getSkillLevel(item.system.weaponSkill), useWeaponDamage: options.useWeaponDamage
    });
    if (aimed && kit?.gun?.aimedDamage) roll.formula=kit.gun.aimedDamage;
    else if (aimed && kit?.gun?.en==="Constitutional Arms Unity") roll.formula="4d6"; // Mission sauvegardée avant le rééquilibrage.
    if (kit?.gun?.cost===3 && item.system.magazine.value<3) roll.formula=kit.gun.type==="smg"?"2d6":"4d6";
    addMarginDice(roll, total - defense);
    await rollCPR(roll, silent);
    const extra = roll.rollCardExtraArgs;
    damage = {
      total: Math.max(0, roll.resultTotal), bonus: roll.wasCritical() ? roll.bonusDamage : 0,
      isCritical: roll.wasCritical(), location: roll.location, ablation: extra.ablationValue ?? 1,
      ammoVariety: extra.ammoVariety, ammoType: extra.ammoType, ignoreArmorPercent: extra.ignoreArmorPercent ?? 0,
      ignoreBelowSP: extra.ignoreBelowSP ?? 0, lethal: extra.ammoType !== "rubber"
    };
  }
  if (damage) {
    if (kit?.mode==="Power" && damage.isCritical) damage.bonus+=5;
    if (kit?.mode==="Tech" && aimed) damage.ignoreArmorPercent=50;
    else if (itemFlags.ignoreArmorPercent) damage.ignoreArmorPercent=Math.max(damage.ignoreArmorPercent ?? 0, itemFlags.ignoreArmorPercent);
    if (kit?.gun?.ignore) damage.ignoreBelowSP=kit.gun.ignore;
    if (kit?.ammo) damage.ablation=kit.ammo.ablation;
    if (kit?.gun?.en==="Stun Gun" || kit?.ammo?.type==="rubber") {
      Object.assign(damage,{lethal:false,ablation:0,isCritical:false,bonus:0});
    }
  }
  if (!melee) {
    const ammoCost = burst ? 10 : (kit?.gun?.cost ?? 1);
    await item.update({ [MAG]: Math.max(0, item.system.magazine.value - ammoCost) });
  }
  return { attackType, attack: total, defense, cover: melee ? 0 : cover, penalty, damage, burst, melee };
}

async function addCriticalInjury(actor, location) {
  const part = location === "head" ? "head" : "body";
  const pack = game.packs.get(game.settings.get(game.system.id, "criticalInjuryRollTableCompendium"));
  const tables = await pack?.getDocuments() ?? [];
  const isHead = table => /head|tête/i.test(table.name);
  const table = tables.find(candidate => isHead(candidate) === (part === "head"));
  if (!table) return;
  const { results } = await table.roll();
  const result = results[0];
  if (!result) return;
  let injury = result.documentUuid ? await fromUuid(result.documentUuid).catch(() => null) : null;
  if (injury?.type !== "criticalInjury") {
    const injuries = game.packs.get(game.system.id + ".core_critical-injuries-" + part);
    const index = await injuries?.getIndex();
    const entry = index?.find(item => item.name === (result.name || result.text));
    injury = entry ? await injuries.getDocument(entry._id) : null;
  }
  if (injury?.type === "criticalInjury") {
    const data = injury.toObject();
    delete data._id;
    await actor.createEmbeddedDocuments("Item", [data]);
  }
}

export async function applyDamage(source, victim, attackType, damage) {
  const automation = game.traumaAutomation;
  if (automation?.applyDamage) {
    await automation.applyDamage({ targetTokenUuid: victim.uuid, attackerTokenUuid: source.uuid, attackType, damage });
    return;
  }
  const reduction = { damageReductionRole: true, damageReductionAE: true, useShield: true, brainDamageReduction: true };
  await victim.actor._applyDamage(damage.total, damage.bonus, damage.location, damage.ablation, damage.ammoVariety,
    damage.ignoreArmorPercent, damage.ignoreBelowSP, damage.lethal, reduction);
  if (damage.isCritical) await addCriticalInjury(victim.actor, damage.location).catch(error => console.warn(ID, error));
}




// Only called on unlinked mission tokens. Keep the roster actor and its item IDs intact.
export async function applyKit(actor, kit) {
  const {gun,body,head,ammo,capacity}=kit;
  if (kit.inventory?.length) {
    // Passive records avoid running a second set of CPR active effects or charging humanity twice.
    await actor.createEmbeddedDocuments("Item",kit.inventory.map(r=>({
      name:r.name,type:"gear",flags:{[ID]:{dispatch:true}},system:{description:{value:r.desc},amount:1}
    })));
  }
  if (body || head) {
    const old = actor.itemTypes.armor.filter(a=>a.system.equipped==="equipped" &&
      ((body && a.system.isBodyLocation) || (head && a.system.isHeadLocation)));
    if (old.length) await actor.updateEmbeddedDocuments("Item",old.map(a=>({_id:a.id,"system.equipped":"owned"})));
    const armor = [...new Map([body,head].filter(Boolean).map(r=>[r.id,r])).values()];
    await actor.createEmbeddedDocuments("Item",armor.map(r=>({
      type:"armor",name:r.name,system:{equipped:"equipped",isBodyLocation:!!r.body,isHeadLocation:!!r.head,
        bodyLocation:{sp:r.body},headLocation:{sp:r.head},penalty:r.penalty}
    })));
  }
  if (!gun && !ammo && !capacity) return;
  const item=weaponOf(actor), rounds=item?.getInstalledItems("ammo")[0];
  if (!item || !rounds) throw Error("Arme de service ou chargeur absent pour "+actor.name);
  const max=capacity || gun?.mag || item.system.magazine.max;
  const changes={"system.magazine.max":max,"system.magazine.value":max};
  if (gun) {
    const aliases={"Heavy Weapons":["Armes lourdes"],Archery:["Tir à l’arc","Tir à l'arc","Archerie"],Autofire:["Tir automatique"],...skillAliases};
    const skill=findSkill(actor,[gun.skill,...(aliases[gun.skill]??[])]);
    if (!skill) throw Error("Compétence introuvable pour "+gun.name+" · "+gun.skill);
    Object.assign(changes,{name:gun.name,"system.weaponType":gun.type,"system.weaponSkill":skill.name,
      "system.damage":gun.damage,"system.rof":gun.rof,"system.dvTable":weaponTable(gun.type),
      "system.ammoVariety":[gun.ammo],"system.quality":gun.quality,"system.handsReq":gun.hands,
      "system.fireModes.autoFire":gun.auto??0,"system.fireModes.suppressiveFire":!!gun.auto});
  }
  await actor.updateEmbeddedDocuments("Item",[
    {_id:item.id,...changes},
    {_id:rounds.id,name:ammo?.name??("Dotation · "+(gun?.name??item.name)),
      "system.amount":max*2,"system.variety":gun?.ammo??rounds.system.variety,
      "system.type":ammo?.type??"basic","system.ablationValue":ammo?.ablation??1}
  ]);
}

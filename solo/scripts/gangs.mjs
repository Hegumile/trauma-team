// Profils d'ennemis et gangs inspirés de Cyberpunk 2077.
// Chaque mission tire un unique gang parmi ceux présents dans le quartier.

export const GANG_WEAPONS = {
  pistol: { name: "Pistolet moyen", type: "medPistol", skill: "Handgun", damage: "2d6", magazine: 12, ammo: "medPistol", rof: 2 },
  heavy: { name: "Pistolet lourd", type: "heavyPistol", skill: "Handgun", damage: "3d6", magazine: 8, ammo: "heavyPistol", rof: 2 },
  unity: { name: "Constitutional Arms Unity", type: "heavyPistol", skill: "Handgun", damage: "3d6", magazine: 12, ammo: "heavyPistol", rof: 2 },
  lexington: { name: "Militech M-10AF Lexington", type: "heavyPistol", skill: "Handgun", damage: "3d6", magazine: 21, ammo: "heavyPistol", rof: 2 },
  omaha: { name: "Militech M-76e Omaha (Tech)", type: "heavyPistol", skill: "Handgun", damage: "3d6", magazine: 9, ammo: "heavyPistol", rof: 2, ignoreArmorPercent: 25 },
  vHeavyPistol: { name: "Pistolet très lourd", type: "vHeavyPistol", skill: "Handgun", damage: "4d6", magazine: 8, ammo: "vHeavyPistol", rof: 1 },
  goldPistol: { name: "Pistolet très lourd doré", type: "vHeavyPistol", skill: "Handgun", damage: "4d6", magazine: 8, ammo: "vHeavyPistol", rof: 1, quality: "excellent" },
  smg: { name: "Pistolet-mitrailleur", type: "smg", skill: "Handgun", damage: "2d6", magazine: 30, ammo: "medPistol", rof: 1, auto: 3 },
  heavySmg: { name: "Pistolet-mitrailleur lourd", type: "smg", skill: "Handgun", damage: "3d6", magazine: 40, ammo: "heavyPistol", rof: 1, auto: 3 },
  shingen: { name: "Arasaka TKI-20 Shingen (Smart)", type: "smg", skill: "Handgun", damage: "3d6", magazine: 30, ammo: "heavyPistol", rof: 1, auto: 3, smart: true },
  yukimura: { name: "Arasaka HJKE-11 Yukimura (Smart)", type: "smg", skill: "Handgun", damage: "3d6", magazine: 30, ammo: "medPistol", rof: 1, auto: 3, smart: true },
  shotgun: { name: "Fusil à pompe", type: "shotgun", skill: "Shoulder Arms", damage: "5d6", magazine: 4, ammo: "shotgunSlug", rof: 1 },
  carnage: { name: "Budget Arms Carnage", type: "shotgun", skill: "Shoulder Arms", damage: "5d6", magazine: 5, ammo: "shotgunSlug", rof: 1, quality: "poor" },
  satara: { name: "Rostović DB-2 Satara (Tech)", type: "shotgun", skill: "Shoulder Arms", damage: "5d6", magazine: 2, ammo: "shotgunSlug", rof: 1, ignoreArmorPercent: 25 },
  hurricane: { name: "Hurricane d’assaut", type: "shotgun", skill: "Shoulder Arms", damage: "5d6", magazine: 16, ammo: "shotgunSlug", rof: 2 },
  rifle: { name: "Fusil d’assaut", type: "assaultRifle", skill: "Shoulder Arms", damage: "5d6", magazine: 25, ammo: "rifle", rof: 1, auto: 4 },
  masamune: { name: "Arasaka HJSH-18 Masamune", type: "assaultRifle", skill: "Shoulder Arms", damage: "5d6", magazine: 24, ammo: "rifle", rof: 1, auto: 3 },
  grad: { name: "Techtronika SPT32 Grad", type: "sniperRifle", skill: "Shoulder Arms", damage: "5d6", magazine: 4, ammo: "rifle", rof: 1, quality: "excellent" },
  nekomata: { name: "Tsunami Arms Nekomata (Tech)", type: "sniperRifle", skill: "Shoulder Arms", damage: "5d6", magazine: 4, ammo: "rifle", rof: 1, ignoreArmorPercent: 25 },
  mantisBlades: { name: "Lames Mantis", type: "heavyMelee", skill: "Melee Weapon", damage: "3d6", rof: 2, melee: true, implant: true },
  gorillaArms: { name: "Bras de gorille", type: "heavyMelee", skill: "Brawling", damage: "3d6", rof: 2, melee: true, implant: true }
};

export const TACTIC_PROFILES = {
  rusher: {
    label: "Assaut brutal",
    preferCover: false,
    flank: false,
    charge: true,
    keepDistance: 0,
    targetPriority: "closest",
    grenadeCovered: 0.15,
    grenadeOpen: 0.05
  },
  flanker: {
    label: "Contournement rapide",
    preferCover: false,
    flank: true,
    charge: false,
    keepDistance: 0,
    targetPriority: "covered",
    grenadeCovered: 0.2,
    grenadeOpen: 0.05
  },
  marksman: {
    label: "Tir de précision",
    preferCover: true,
    flank: false,
    charge: false,
    keepDistance: 4,
    targetPriority: "medic",
    grenadeCovered: 0.25,
    grenadeOpen: 0.05
  },
  sniper: {
    label: "Tireur embusqué",
    preferCover: true,
    flank: false,
    charge: false,
    keepDistance: 6,
    targetPriority: "carrier",
    grenadeCovered: 0.15,
    grenadeOpen: 0
  },
  tactical: {
    label: "Discipline tactique",
    preferCover: true,
    flank: true,
    charge: false,
    keepDistance: 0,
    targetPriority: "lowestHp",
    grenadeCovered: 0.7,
    grenadeOpen: 0.1
  },
  suppressor: {
    label: "Tir de suppression",
    preferCover: true,
    flank: false,
    charge: false,
    keepDistance: 3,
    targetPriority: "closest",
    grenadeCovered: 0.8,
    grenadeOpen: 0.25
  },
  duelist: {
    label: "Dueliste mobile",
    preferCover: true,
    flank: true,
    charge: false,
    keepDistance: 0,
    targetPriority: "lowestHp",
    grenadeCovered: 0.35,
    grenadeOpen: 0.1
  },
  ambusher: {
    label: "Embuscade",
    preferCover: true,
    flank: true,
    charge: false,
    keepDistance: 3,
    targetPriority: "lowestHp",
    grenadeCovered: 0.45,
    grenadeOpen: 0.1
  },
  opportunist: {
    label: "Opportuniste",
    preferCover: true,
    flank: false,
    charge: false,
    keepDistance: 3,
    targetPriority: "lowestHp",
    grenadeCovered: 0,
    grenadeOpen: 0
  }
};

const spritePath = id => "systems/trauma-team/solo/assets/gangs/" + id + "-top.png";

export const GANGS = [
  {
    id: "maelstrom",
    name: "Maelstrom",
    short: "Maelstrom",
    color: "#e63946",
    description: "Cyber-fanatiques chromés de Northside. Privilégient l’assaut brutal et les tirs de barrage.",
    areas: ["Northside Industrial District"],
    sprite: spritePath("maelstrom"),
    enemies: [
      {
        id: "maelstrom-gonk",
        name: "Gonk Maelstrom",
        role: "Éclaireur chromé",
        tier: 1,
        tactic: "rusher",
        stats: [3, 6, 5, 3, 4, 4, 2, 6, 5, 1],
        sp: 4,
        weapon: "heavySmg",
        skills: { Handgun: 4, Evasion: 3 },
        cyberware: "Cybereye",
        bio: "Drogué aux réflexes et aveuglé par le chrome bon marché."
      },
      {
        id: "maelstrom-enforcer",
        name: "Briseur Maelstrom",
        role: "Choc courte portée",
        tier: 2,
        tactic: "rusher",
        stats: [3, 6, 5, 4, 5, 5, 2, 6, 6, 1],
        sp: 7,
        weapon: "carnage",
        meleeWeapon: "mantisBlades",
        skills: { "Shoulder Arms": 4, "Melee Weapon": 4, Evasion: 3 },
        cyberware: "Cyberarm",
        bio: "Fonce droit sur les cibles avec un Carnage bricolé et ses lames Mantis."
      },
      {
        id: "maelstrom-cyborg",
        name: "Cyber-tueur Maelstrom",
        role: "Appui lourd",
        tier: 3,
        tactic: "suppressor",
        stats: [4, 7, 6, 4, 5, 6, 2, 6, 7, 1],
        sp: 11,
        weapon: "rifle",
        skills: { "Shoulder Arms": 5, Evasion: 4, Tactics: 3 },
        cyberware: "Cyberarm",
        bio: "Blindé de plaques soudées, couvre la zone de balles et de grenades."
      }
    ]
  },
  {
    id: "tyger-claws",
    name: "Tyger Claws",
    short: "Tyger Claws",
    color: "#ff5ca8",
    description: "Syndicat urbain rapide de Japantown et Watson. Spécialiste du contournement et de l’esquive.",
    areas: ["Japan Town", "Charter Hill", "Kabuki", "Little China"],
    sprite: spritePath("tyger-claws"),
    enemies: [
      {
        id: "tyger-claw-runner",
        name: "Coursier Tyger Claws",
        role: "Harceleur rapide",
        tier: 1,
        tactic: "flanker",
        stats: [4, 8, 7, 3, 4, 4, 3, 8, 4, 3],
        sp: 4,
        weapon: "shingen",
        skills: { Handgun: 4, Evasion: 5, Stealth: 4 },
        cyberware: "Cybereye",
        bio: "Mobile et insaisissable, contourne les lignes de tir."
      },
      {
        id: "tyger-claw-enforcer",
        name: "Exécuteur Tyger Claws",
        role: "Flanqueur",
        tier: 2,
        tactic: "flanker",
        stats: [4, 8, 7, 4, 5, 4, 3, 7, 4, 3],
        sp: 7,
        weapon: "vHeavyPistol",
        meleeWeapon: "mantisBlades",
        skills: { Handgun: 5, "Melee Weapon": 5, Evasion: 5 },
        cyberware: "Cyberarm",
        bio: "Cherche les angles morts pour punir les équipes statiques au pistolet ou aux lames Mantis."
      },
      {
        id: "tyger-claw-marksman",
        name: "Tireur de Japantown",
        role: "Précision mobile",
        tier: 3,
        tactic: "marksman",
        stats: [5, 8, 7, 4, 5, 5, 4, 7, 4, 3],
        sp: 7,
        weapon: "masamune",
        skills: { "Shoulder Arms": 5, Evasion: 5, Perception: 4 },
        cyberware: "Cybereye",
        bio: "Tient les lignes en hauteur et vise prioritairement les médecins."
      }
    ]
  },
  {
    id: "valentinos",
    name: "Valentinos",
    short: "Valentinos",
    color: "#f4b942",
    description: "Fiers tireurs d’Heywood. Mêlent pistolets lourds, duel à couvert et tirs précis.",
    areas: ["The Glen", "Vista Del Rey", "Well Springs"],
    sprite: spritePath("valentinos"),
    enemies: [
      {
        id: "valentino-pistolero",
        name: "Pistolero Valentino",
        role: "Dueliste",
        tier: 1,
        tactic: "duelist",
        stats: [4, 6, 6, 3, 5, 4, 4, 6, 4, 4],
        sp: 4,
        weapon: "unity",
        skills: { Handgun: 4, Evasion: 3 },
        bio: "Double tir précis à moyenne portée, toujours prêt à changer d’angle."
      },
      {
        id: "valentino-sicario",
        name: "Sicario Valentino",
        role: "Tireur choisi",
        tier: 2,
        tactic: "marksman",
        stats: [4, 7, 6, 4, 6, 5, 4, 6, 5, 4],
        sp: 7,
        weapon: "goldPistol",
        skills: { Handgun: 5, Evasion: 4, Perception: 4 },
        bio: "Arme gravée à l’or fin, ne rate jamais un soignant à découvert."
      },
      {
        id: "valentino-jefe",
        name: "Jefe d’Heywood",
        role: "Chef de rue",
        tier: 3,
        tactic: "tactical",
        stats: [5, 7, 6, 4, 6, 5, 5, 6, 5, 4],
        sp: 7,
        weapon: "shotgun",
        skills: { "Shoulder Arms": 5, Evasion: 4, Tactics: 4 },
        bio: "Protège son quartier à coups de fusil à pompe et de grenades."
      }
    ]
  },
  {
    id: "sixth-street",
    name: "6th Street",
    short: "6th Street",
    color: "#6ea865",
    description: "Anciens soldats et miliciens de Santo Domingo. Disciplinés, coordonnés et amateurs de grenades.",
    areas: ["Arroyo", "Rancho Coronado"],
    sprite: spritePath("sixth-street"),
    enemies: [
      {
        id: "sixth-street-militia",
        name: "Milicien 6th Street",
        role: "Fantassin",
        tier: 1,
        tactic: "tactical",
        stats: [4, 6, 5, 4, 5, 5, 3, 5, 5, 3],
        sp: 7,
        weapon: "lexington",
        skills: { Handgun: 4, Evasion: 3, Tactics: 3 },
        bio: "Applique la doctrine militaire : couvert d’abord, tir ensuite."
      },
      {
        id: "sixth-street-rifleman",
        name: "Fusilier 6th Street",
        role: "Appui escouade",
        tier: 2,
        tactic: "suppressor",
        stats: [4, 7, 6, 4, 5, 5, 3, 6, 5, 3],
        sp: 7,
        weapon: "rifle",
        skills: { "Shoulder Arms": 4, Evasion: 4, Tactics: 4 },
        bio: "Maintient la pression par rafales et grenades à fragmentation."
      },
      {
        id: "sixth-street-veteran",
        name: "Vétéran 6th Street",
        role: "Tireur d’élite",
        tier: 3,
        tactic: "sniper",
        stats: [5, 7, 6, 5, 6, 6, 4, 5, 6, 3],
        sp: 11,
        weapon: "grad",
        skills: { "Shoulder Arms": 5, Evasion: 4, Tactics: 5, Perception: 4 },
        bio: "Ancien sniper de guerre corporative, punit le porteur du client."
      }
    ]
  },
  {
    id: "voodoo-boys",
    name: "Voodoo Boys",
    short: "Voodoo Boys",
    color: "#39d2c0",
    description: "Netrunners et gardiens secrets de Pacifica. Armement Smart/Tech et embuscades calculées.",
    areas: ["Coast View"],
    sprite: spritePath("voodoo-boys"),
    enemies: [
      {
        id: "voodoo-scout",
        name: "Veilleur VDB",
        role: "Éclaireur Smart",
        tier: 1,
        tactic: "ambusher",
        stats: [6, 6, 6, 6, 5, 5, 4, 6, 4, 3],
        sp: 4,
        weapon: "yukimura",
        skills: { Handgun: 4, Evasion: 4, Perception: 5 },
        cyberware: "Cybereye",
        bio: "Utilise des balles autoguidées pour débusquer les intrus à Coast View."
      },
      {
        id: "voodoo-guard",
        name: "Garde du Réseau",
        role: "Protecteur Tech",
        tier: 2,
        tactic: "tactical",
        stats: [6, 6, 6, 6, 5, 5, 4, 6, 5, 3],
        sp: 7,
        weapon: "satara",
        skills: { "Shoulder Arms": 5, Evasion: 4, Tactics: 4 },
        bio: "Verrouille les couloirs d’accès avec un Satara chargé."
      },
      {
        id: "voodoo-netrunner",
        name: "Netrunner VDB",
        role: "Contrôle distant",
        tier: 3,
        tactic: "sniper",
        stats: [7, 7, 6, 7, 6, 6, 4, 6, 4, 3],
        sp: 7,
        weapon: "omaha",
        skills: { Handgun: 5, Evasion: 4, Perception: 6 },
        cyberware: "Biomonitor",
        bio: "Évite le corps à corps et neutralise méthodiquement le porteur."
      }
    ]
  },
  {
    id: "animals",
    name: "Animals",
    short: "Animals",
    color: "#ff8c2b",
    description: "Colosses dopés de West End. Endurance hors norme, charge directe et puissance à bout portant.",
    areas: ["West End Estate"],
    sprite: spritePath("animals"),
    enemies: [
      {
        id: "animal-bruiser",
        name: "Brute Animal's",
        role: "Batailleur",
        tier: 1,
        tactic: "rusher",
        stats: [2, 5, 5, 2, 4, 6, 2, 7, 8, 2],
        sp: 7,
        weapon: "shotgun",
        meleeWeapon: "gorillaArms",
        skills: { "Shoulder Arms": 4, Brawling: 5, Evasion: 2 },
        bio: "Énorme masse musculaire sous stimulants, encaisse et frappe au corps à corps."
      },
      {
        id: "animal-bouncer",
        name: "Videur GIM",
        role: "Brise-ligne",
        tier: 2,
        tactic: "rusher",
        stats: [3, 6, 5, 2, 4, 6, 2, 6, 8, 2],
        sp: 7,
        weapon: "vHeavyPistol",
        skills: { Handgun: 4, Evasion: 3 },
        cyberware: "Cyberarm",
        bio: "Ne se cache jamais derrière un mur, progresse au contact."
      },
      {
        id: "animal-alpha",
        name: "Alpha dopé",
        role: "Mastodonte",
        tier: 3,
        tactic: "rusher",
        stats: [3, 6, 6, 3, 5, 7, 2, 7, 9, 2],
        sp: 11,
        weapon: "hurricane",
        skills: { "Shoulder Arms": 5, Evasion: 3 },
        cyberware: "Cyberarm",
        bio: "Chef de meute armé d’un Hurricane, redoutable en couloir."
      }
    ]
  },
  {
    id: "scavengers",
    name: "Scavengers",
    short: "Scavengers",
    color: "#9aa0a6",
    description: "Pilleurs d’implants des bas-fonds de Watson. Armement récupéré, tactique prudente et opportuniste.",
    areas: ["Little China", "Kabuki"],
    sprite: spritePath("scavengers"),
    enemies: [
      {
        id: "scav-looter",
        name: "Pilleur Scav",
        role: "Charognard",
        tier: 1,
        tactic: "opportunist",
        stats: [3, 5, 5, 3, 3, 3, 3, 5, 3, 2],
        sp: 4,
        weapon: "pistol",
        skills: { Handgun: 3, Evasion: 2 },
        bio: "Peu entraîné mais prêt à abattre toute cible affaiblie."
      },
      {
        id: "scav-chopper",
        name: "Désosseur Scav",
        role: "Embusqué",
        tier: 2,
        tactic: "ambusher",
        stats: [3, 5, 5, 4, 4, 4, 3, 5, 4, 2],
        sp: 4,
        weapon: "smg",
        skills: { Handgun: 4, Evasion: 3 },
        bio: "Défend les planques de charcudoc clandestine à la rafale."
      },
      {
        id: "scav-butcher",
        name: "Boucher Scav",
        role: "Brute d’intérieur",
        tier: 3,
        tactic: "rusher",
        stats: [3, 6, 5, 3, 4, 4, 3, 5, 5, 2],
        sp: 7,
        weapon: "carnage",
        skills: { "Shoulder Arms": 4, Evasion: 3 },
        bio: "Tient les portes avec un fusil de récup’ dévastateur."
      }
    ]
  },
  {
    id: "arasaka",
    name: "Arasaka",
    short: "Arasaka",
    color: "#d92b3a",
    description: "Sécurité corporative d’élite du centre et du port. Blindage lourd, discipline stricte et optiques Tech.",
    areas: ["Corpo Plaza", "Downtown", "Arasaka Waterfront", "North Oaks", "Orbital Air Space Center"],
    sprite: spritePath("arasaka"),
    enemies: [
      {
        id: "arasaka-guard",
        name: "Agent Arasaka",
        role: "Sécurité interne",
        tier: 1,
        tactic: "tactical",
        stats: [5, 7, 6, 5, 6, 5, 4, 6, 5, 4],
        sp: 11,
        weapon: "shingen",
        skills: { Handgun: 4, Evasion: 4, Tactics: 4 },
        cyberware: "Biomonitor",
        bio: "Protège les étages privatisés avec une discipline corporative."
      },
      {
        id: "arasaka-trooper",
        name: "Soldat Arasaka",
        role: "Intervention lourde",
        tier: 2,
        tactic: "tactical",
        stats: [5, 7, 7, 5, 6, 6, 4, 6, 6, 4],
        sp: 11,
        weapon: "masamune",
        skills: { "Shoulder Arms": 5, Evasion: 4, Tactics: 5 },
        cyberware: "Cyberarm",
        bio: "Unité de confinement armée de fusils d’assaut Masamune."
      },
      {
        id: "arasaka-sniper",
        name: "Tireur Arasaka",
        role: "Élimination",
        tier: 3,
        tactic: "sniper",
        stats: [6, 8, 7, 6, 6, 6, 4, 6, 5, 4],
        sp: 11,
        weapon: "nekomata",
        skills: { "Shoulder Arms": 5, Evasion: 5, Perception: 5, Tactics: 5 },
        cyberware: "Cybereye",
        bio: "Sniper d’élite équipé d’un Nekomata capable de percer les armures."
      }
    ]
  }
];

const LEGACY_AREAS = {
  Watson: "Little China",
  Westbrook: "Charter Hill",
  "City Center": "Corpo Plaza"
};

const normalizeArea = area => LEGACY_AREAS[area] ?? area;

export function gangById(id) {
  return GANGS.find(gang => gang.id === id);
}

export function gangsForArea(area) {
  const target = normalizeArea(area);
  const matches = GANGS.filter(gang => gang.areas.includes(target));
  return matches.length ? matches : [gangById("scavengers")];
}

export function pickGangForArea(area, roll = n => Math.floor(Math.random() * n)) {
  const options = gangsForArea(area);
  return options[roll(options.length)];
}

export function enemyProfileById(profileId) {
  for (const gang of GANGS) {
    const profile = gang.enemies.find(entry => entry.id === profileId);
    if (profile) return { ...profile, gangId: gang.id, gangName: gang.name, color: gang.color, sprite: gang.sprite };
  }
  return null;
}

const WEAPON_TYPE_LABELS = {
  medPistol: "Pistolet moyen",
  heavyPistol: "Pistolet lourd",
  vHeavyPistol: "Pistolet très lourd",
  smg: "Pistolet-mitrailleur",
  shotgun: "Fusil à pompe",
  assaultRifle: "Fusil d’assaut",
  sniperRifle: "Fusil de précision",
  heavyMelee: "Corps à corps"
};

function formatWeaponLabel(weapon) {
  if (!weapon?.name) return null;
  const typeLabel = WEAPON_TYPE_LABELS[weapon.type];
  if (!typeLabel) return weapon.name;
  const lowerName = weapon.name.toLowerCase();
  const lowerType = typeLabel.toLowerCase();
  if (lowerName.includes(lowerType)) return weapon.name;
  return `${weapon.name} — ${typeLabel}`;
}

export function enemyWeaponLabels(enemy) {
  const profile = enemy?.profileId ? enemyProfileById(enemy.profileId) : null;
  const keys = [profile?.weapon, profile?.meleeWeapon].filter(Boolean);
  if (keys.length) return keys.map(key => formatWeaponLabel(GANG_WEAPONS[key])).filter(Boolean);
  return enemy?.weapon ? [enemy.weapon] : [];
}

export function tacticFor(enemy) {
  return TACTIC_PROFILES[enemy?.tactic] ?? TACTIC_PROFILES.tactical;
}

export function gangSprite(enemy) {
  if (enemy?.sprite) return enemy.sprite;
  const gang = gangById(enemy?.gang);
  if (gang?.sprite) return gang.sprite;
  return /^hostile-[23]$/.test(enemy?.id)
    ? "systems/trauma-team/solo/assets/security-top.png"
    : "systems/trauma-team/solo/assets/hostile-top.png";
}

// Choisit un profil du gang selon la difficulté (1=Argent, 2=Or, 3=Platine)
// et le rang de l'ennemi dans l'escouade (au plus un seul gang par mission).
export function pickGangEnemies(gang, count, tier = 1, roll = n => Math.floor(Math.random() * n)) {
  const sorted = [...gang.enemies].sort((a, b) => a.tier - b.tier);
  const pool = tier <= 1
    ? sorted.filter(e => e.tier <= 2)
    : sorted;
  const list = [];
  for (let i = 0; i < count; i++) {
    let profile;
    if (i === count - 1 && tier >= 2 && sorted.some(e => e.tier === 3)) {
      profile = sorted.find(e => e.tier === 3);
    } else if (tier === 1 && i === 0) {
      profile = sorted[0];
    } else {
      profile = pool[roll(pool.length)];
    }
    list.push({
      profileId: profile.id,
      gang: gang.id,
      gangName: gang.name,
      role: profile.role,
      tactic: profile.tactic,
      name: profile.name + (count > 1 ? " " + (i + 1) : ""),
      sprite: gang.sprite,
      color: gang.color,
      mark: "!"
    });
  }
  return list;
}

export function selectEnemyTarget(t, enemy, candidates, distanceFn, isMedicFn, coverBonusFn) {
  if (!candidates.length) return undefined;
  const rule = tacticFor(enemy).targetPriority;
  const ranked = [...candidates];
  switch (rule) {
    case "closest":
      return ranked.sort((a, b) => distanceFn(enemy.pos, a.pos, t) - distanceFn(enemy.pos, b.pos, t) || a.hp - b.hp)[0];
    case "medic":
      return ranked.sort((a, b) => Number(isMedicFn(b)) - Number(isMedicFn(a)) || a.hp - b.hp)[0];
    case "carrier":
      return ranked.sort((a, b) =>
        Number(t.carrier === b.id) - Number(t.carrier === a.id) ||
        Number(isMedicFn(b)) - Number(isMedicFn(a)) ||
        a.hp - b.hp
      )[0];
    case "covered":
      return ranked.sort((a, b) => coverBonusFn(t, enemy, b) - coverBonusFn(t, enemy, a) || a.hp - b.hp)[0];
    case "lowestHp":
    default:
      return ranked.sort((a, b) => a.hp - b.hp || distanceFn(enemy.pos, a.pos, t) - distanceFn(enemy.pos, b.pos, t))[0];
  }
}

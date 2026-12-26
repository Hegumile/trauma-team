import { pickGangForArea, pickGangEnemies, tacticFor, gangsForArea, gangById, gangSprite, selectEnemyTarget, enemyProfileById, enemyWeaponLabels } from "./gangs.mjs";

export { gangsForArea, gangById, gangSprite, tacticFor, selectEnemyTarget, enemyProfileById, enemyWeaponLabels };

export const CREW = [
  { id: "rook", mark: "R", name: "Rook", role: "Assaut", bio: "Protège son équipe quitte à contredire le dispatch." },
  { id: "suture", mark: "S", name: "Suture", role: "Médecin", medic: true, bio: "Juge ses contrats au nombre de personnes ramenées." },
  { id: "echo", mark: "E", name: "Echo", role: "Éclaireuse", vision: 9, bio: "Se fie aux murs et aux gens, dans cet ordre." },
  { id: "patch", mark: "P", name: "Patch", role: "Secours mobile", medic: true, bio: "Privilégie la mobilité et l’accès au client." },
  { id: "fuse", mark: "F", name: "Fuse", role: "Appui lourd", bio: "Protège les couloirs et les portes." },
  { id: "kite", mark: "K", name: "Kite", role: "Infiltration", vision: 8, bio: "Repère les accès avant le reste de l’équipe." }
];

const portraitDirectory = "systems/trauma-team/solo/assets/portraits/";
export const crewPortrait = id => portraitDirectory + id + "-secours.png";
export function dialoguePortrait(path) {
  const member = CREW.find(unit => path === portraitDirectory + unit.id + ".png");
  return member ? crewPortrait(member.id) : path;
}

// Centres des quartiers en pourcentage de nightcity-io.jpg. Le thème choisit les tuiles tactiques.
export const QUARTERS = [
  ["Arasaka Waterfront", 45.4, 18.6, "watson"],
  ["Arroyo", 66.7, 59.5, "watson"],
  ["Charter Hill", 81.5, 50.4, "westbrook"],
  ["Coast View", 49.9, 70.9, "westbrook"],
  ["Corpo Plaza", 55.2, 48.4, "center"],
  ["Downtown", 43.8, 44.6, "center"],
  ["Japan Town", 66.7, 34.1, "westbrook"],
  ["Kabuki", 60.5, 25.2, "watson"],
  ["Little China", 52, 27.5, "watson"],
  ["North Oaks", 82.1, 39.9, "westbrook"],
  ["Northside Industrial District", 60.6, 13.6, "watson"],
  ["Orbital Air Space Center", 25, 38.9, "center"],
  ["Rancho Coronado", 76.4, 71.4, "watson"],
  ["The Glen", 54.2, 61.6, "center"],
  ["Vista Del Rey", 62.2, 52.6, "center"],
  ["Well Springs", 45.4, 54.9, "center"],
  ["West End Estate", 42.1, 80.9, "westbrook"]
].map(([area, x, y, theme]) => ({ area, pin: [x, y], theme }));

export function quarterFor(area) {
  const legacy = { Watson: "Little China", Westbrook: "Charter Hill", "City Center": "Corpo Plaza" };
  return QUARTERS.find(item => item.area === (legacy[area] ?? area));
}

export const CONTRACTS = [
  { id: "tanner", client: "Iris Tanner", portrait: "iris-tanner", ...quarterFor("Little China"), priority: "Argent", details: "Une technicienne est coincée dans un bloc résidentiel verrouillé.", threats: 2, reward: 650, triage: ["hémorragie", "respiration", "hémorragie"] },
  { id: "rao", client: "Niko Rao", portrait: "niko-rao", ...quarterFor("Charter Hill"), priority: "Or", details: "Un cadre blessé a disparu des caméras d’un étage privatisé.", threats: 3, reward: 1100, triage: ["respiration", "choc", "hémorragie"] },
  { id: "sato", client: "Akari Sato", portrait: "akari-sato", ...quarterFor("Corpo Plaza"), priority: "Platine", details: "Le terminal annonce une extraction VIP. Deux groupes cherchent la même balise.", threats: 4, reward: 1800, triage: ["choc", "hémorragie", "respiration", "fibrillation"] }
];

export function clientPortrait(contract) {
  if (contract.clientImage) return contract.clientImage;
  return "systems/trauma-team/solo/assets/" + (contract.portrait ? "portraits/" + contract.portrait + ".png" : "client-top.png");
}

export const WIDTH = 17;
export const HEIGHT = 13;
export const mapWidth = t => t?.width ?? WIDTH;
export const mapHeight = t => t?.height ?? HEIGHT;
const directions = [[1,0],[-1,0],[0,1],[0,-1]];
export const indexOf = (x,y,t) => y * mapWidth(t) + x;
export const point = (i,t) => ({x:i % mapWidth(t), y:Math.floor(i / mapWidth(t))});
export function facingBetween(from,to,t) {
  const a = point(from,t), b = point(to,t);
  return (Math.atan2(b.x-a.x,a.y-b.y)*180/Math.PI+360)%360;
}
export function routeFacings(origin, route, t) {
  const headings = route.map((cell, i) => facingBetween(i ? route[i - 1] : origin, cell, t));
  return headings.map((incoming, i) => {
    const outgoing = headings[i + 1] ?? incoming;
    const turn = (outgoing - incoming + 540) % 360 - 180;
    return turn === -180 ? outgoing : (incoming + turn / 2 + 360) % 360;
  });
}
export function distance(a,b,t) {
  const p = point(a,t), q = point(b,t);
  return Math.abs(p.x-q.x)+Math.abs(p.y-q.y);
}
export const difficulty = contract => contract.difficulty ?? Math.max(1, Math.min(3, contract.threats-1));
const defaultRoundLimits = [44, 40, 36];
export const missionRoundLimit = contract => contract.roundLimit ?? defaultRoundLimits[difficulty(contract) - 1];
export const roundsRemaining = tactical => tactical.medicineUsed || tactical.integrity <= 0
  ? null
  : Math.max(0, tactical.roundLimit - tactical.round + 1);

export function rng(seed) {
  let n = seed >>> 0;
  return max => {
    n = (Math.imul(n,1664525)+1013904223) >>> 0;
    return Math.floor(n/4294967296*max);
  };
}

function makeNavi(t, x, y) {
  const width = 2, height = 4;
  const footprint = Array.from({length: width * height}, (_, i) =>
    indexOf(x + i % width, y + Math.floor(i / width), t));
  return {id:"navi", name:"Tourelle Navi", x, y, width, height, footprint,
    pos:footprint[width + (point(t.exit,t).x < x ? 0 : 1)], vision:9};
}

// Keep the smaller hull against the exit, entirely inside the original footprint.
export function resizeNavi(t) {
  const gun = t.navi;
  if (gun?.width !== 3 || gun.height !== 7) return;
  const entry = point(t.exit,t);
  Object.assign(gun, makeNavi(t, gun.x + Number(entry.x > gun.x), Math.max(gun.y, Math.min(gun.y+3,entry.y-1))));
}

export const occupiedByNavi = (t, pos) => t.navi?.footprint.includes(pos);

export function balconyZone(t) {
  const gun = t?.navi;
  if (!gun) return null;
  const width = mapWidth(t), height = mapHeight(t);
  const entry = point(t.exit, t);
  const side = entry.x >= gun.x + gun.width ? "left" : "right";
  const top = 0;
  const bottom = height - 1;
  const ledgeX = side === "left" ? gun.x + gun.width : gun.x;
  const minX = side === "left" ? 0 : gun.x;
  const maxX = side === "left" ? gun.x + gun.width - 1 : width - 1;
  const overhangX = side === "left" ? gun.x : gun.x + gun.width - 1;
  const abyssCells = new Set();
  for (let y = top; y <= bottom; y++) {
    for (let x = minX; x <= maxX; x++) {
      const pos = indexOf(x, y, t);
      if (t.cells[pos] === "#" || occupiedByNavi(t, pos)) abyssCells.add(pos);
    }
  }
  return {
    side, top, bottom, ledgeX, overhangX,
    minX, maxX,
    abyssCells
  };
}

export function flood(t, origin) {
  const reached = new Map([[origin,0]]), queue = [origin];
  for (const pos of queue) for (const next of neighbors(pos,t)) {
    if (blocks(t.cells[next]) || occupiedByNavi(t, next) || reached.has(next)) continue;
    reached.set(next,reached.get(pos)+1);
    queue.push(next);
  }
  return reached;
}

export function generatePlan(tier, seed) {
  const roll = rng(seed);
  const cliffCols = 6;
  const t = {width:22+tier*5+roll(3),height:15+tier*4+roll(3)};
  t.cells = Array(t.width*t.height).fill("#");
  const root = {x:cliffCols,y:1,w:t.width-cliffCols-1,h:t.height-2}, leaves = [root];
  const count = 3+tier*2+roll(3);
  while (leaves.length < count) {
    const choices = leaves.filter(room=>room.w>=12 || room.h>=12).sort((a,b)=>b.w*b.h-a.w*a.h);
    if (!choices.length) break;
    const room = choices[roll(Math.min(choices.length,2))];
    const vertical = room.h<12 || (room.w>=12 && (room.w>=room.h*1.35 || roll(2)===0));
    const size = vertical ? room.w : room.h;
    const split = 6+roll(size-11);
    room.children = vertical
      ? [{x:room.x,y:room.y,w:split,h:room.h},{x:room.x+split,y:room.y,w:size-split,h:room.h}]
      : [{x:room.x,y:room.y,w:room.w,h:split},{x:room.x,y:room.y+split,w:room.w,h:size-split}];
    leaves.splice(leaves.indexOf(room),1,...room.children);
  }
  const floor = (x,y)=>{t.cells[indexOf(x,y,t)]=".";};
  function corridor(a,b) {
    let {x,y}=a;
    const stepX=()=>{while(x!==b.x){x+=Math.sign(b.x-x);floor(x,y);}};
    const stepY=()=>{while(y!==b.y){y+=Math.sign(b.y-y);floor(x,y);}};
    if (roll(2)) {stepX();stepY();} else {stepY();stepX();}
  }
  function connect(room) {
    if (room.children) {
      const [a,b]=room.children.map(connect);
      corridor(a,b);
      return roll(2)?a:b;
    }
    const w=3+roll(room.w-4), h=3+roll(room.h-4);
    const x=room.x+1+roll(room.w-w-1),y=room.y+1+roll(room.h-h-1);
    room.anchor={x:x+Math.floor(w/2),y:y+Math.floor(h/2)};
    room.interior=[];
    for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++){
      floor(i,j);
      room.interior.push(indexOf(i,j,t));
    }
    return room.anchor;
  }
  connect(root);
  for (let loop=1;loop<tier;loop++) {
    const i=roll(leaves.length), offset=1+roll(leaves.length-1);
    corridor(leaves[i].anchor,leaves[(i+offset)%leaves.length].anchor);
  }
  const [entry,...others]=[...leaves].sort((a,b)=>a.anchor.x-b.anchor.x);
  // Place the Navi hovering completely outside the straight west balcony edge over the precipice.
  const x = cliffCols;
  const y = Math.max(5, Math.min(t.height-6, entry.anchor.y));
  const exit=indexOf(x,y,t);
  t.navi = makeNavi({...t,exit}, x-2, y-1);
  for (const pos of t.navi.footprint) t.cells[pos] = ".";
  const landing = new Set();
  for (let j=y-2;j<=y+3;j++) for (let i=x;i<=x+2;i++) {
    floor(i,j);
    landing.add(indexOf(i,j,t));
  }
  corridor({x:x+1,y}, entry.anchor);
  const connected = flood(t, exit);
  for (let pos = 0; pos < t.cells.length; pos++) {
    if (t.cells[pos] === "." && !occupiedByNavi(t, pos) && !connected.has(pos)) t.cells[pos] = "#";
  }
  let free=t.cells.filter(value=>value===".").length - t.navi.footprint.length;
  function placeObstacle(pos) {
    t.cells[pos]=roll(3)?"c":"b";
    if(flood(t,exit).size!==free-1)t.cells[pos]=".";
    else free--;
  }
  for (const room of leaves) {
    const options=room.interior.filter(pos=>!landing.has(pos) && t.cells[pos]===".");
    const amount=Math.min(options.length,roll(2+tier));
    for(let i=0;i<amount;i++){
      const [pos]=options.splice(roll(options.length),1);
      placeObstacle(pos);
    }
  }
  // Keep the original placements, then add isolated cover in open areas.
  const w=t.width;
  const square=[-w-1,-w,1-w,-1,0,1,w-1,w,w+1];
  for (const room of leaves) {
    if (roll(4)===0) continue;
    const open=room.interior.filter(pos=>!landing.has(pos) &&
      square.every(offset=>t.cells[pos+offset]==="."));
    if (open.length) placeObstacle(open[roll(open.length)]);
  }
  const distances=flood(t,exit);
  const targets=others.flatMap(room=>room.interior).filter(pos=>distances.has(pos) && !landing.has(pos)).sort((a,b)=>distances.get(b)-distances.get(a));
  // Leave room for the return at half speed, even when the longest branch is unusually long.
  const maximumDistance = 2 * (defaultRoundLimits[tier - 1] - 7);
  const viableTargets = targets.filter(pos => distances.get(pos) <= maximumDistance);
  const candidates = viableTargets.length ? viableTargets : targets.slice(-1);
  const client = candidates[roll(Math.max(1, Math.floor(candidates.length / 5)))];
  return {...t,exit,client,spawns:[],rooms:leaves.length};
}

export function parsePlan(rows) {
  const height=rows.length,width=rows[0]?.length??0;
  if (width<7 || height<7 || width>39 || height>31 || rows.some(row=>row.length!==width || /[^#.cbeph]/.test(row))) {
    throw Error("Le plan doit être rectangulaire, de 7 × 7 à 39 × 31 cases.");
  }
  const cells=[...rows.join("")],exit=cells.indexOf("e"),client=cells.indexOf("p"),spawns=[];
  if(exit<0 || client<0 || exit!==cells.lastIndexOf("e") || client!==cells.lastIndexOf("p")) throw Error("Place exactement une extraction et un client.");
  cells.forEach((value,i)=>{
    if(value==="h") spawns.push(i);
    if("eph".includes(value)) cells[i]=".";
  });
  const plan={width,height,cells,exit,client,spawns};
  if(flood(plan,exit).size!==cells.filter(value=>value===".").length || flood(plan,exit).size<12) {
    throw Error("Toutes les cases de sol doivent communiquer et il faut au moins 12 cases libres.");
  }
  // On hand-painted maps preserve walls, spawn points and connectivity.
  const entry = point(exit, plan);
  const free = cells.filter(tile => tile === ".").length;
  for (const x of [entry.x-2, entry.x+1]) {
    const y = Math.max(0, Math.min(height-4, entry.y-1));
    if (x < 0 || x+2 > width) continue;
    const navi = makeNavi(plan, x, y);
    const remaining = free - navi.footprint.length;
    if (remaining < 12 || navi.footprint.some(pos => cells[pos] !== "." || pos === client || spawns.includes(pos))) continue;
    if (flood({...plan,navi},exit).size === remaining) {
      plan.navi = navi;
      break;
    }
  }
  return plan;
}

export function buildMission(contract,seed,flightErrors,roster=CREW.slice(0,3)) {
  const roll=rng(seed^0x54f8932a);
  const plan=contract.plan?.length?parsePlan(contract.plan):generatePlan(difficulty(contract),seed);
  const {exit,client:initialPosition}=plan;
  const distances = flood(plan,exit);
  const near=[...distances].filter(([pos])=>pos!==initialPosition);
  const team=roster.map((member,i)=>({...member,hp:member.hp??1,maxHp:member.maxHp??1,pos:near[i]?.[0]??exit}));
  const reserved=new Set([...team.map(unit=>unit.pos),initialPosition]);
  const available=near.filter(([pos,steps])=>steps>=3 &&
    (!plan.navi || plan.navi.footprint.every(cell=>distance(cell,pos,plan)>1))).map(([pos])=>pos);
  const gang = pickGangForArea(contract.area, roll);
  const archetypes = pickGangEnemies(gang, contract.threats, difficulty(contract), roll);
  const enemies = archetypes.map((profile, i) => {
    const desired = plan.spawns.filter(pos => !reserved.has(pos));
    const farther = available.filter(pos => !reserved.has(pos));
    const options = desired.length ? desired : farther.length ? farther : near.map(([pos]) => pos).filter(pos => !reserved.has(pos));
    const pos = options[roll(options.length)];
    reserved.add(pos);
    return { id: "hostile-" + i, ...profile, pos, hp: 1, maxHp: 1, enemy: true };
  });
  // Keep the authored rescue point in the pool and spread the rest across distance bands.
  const maxSteps = 2 * (missionRoundLimit(contract) - 7);
  const free = available.filter(pos => !reserved.has(pos));
  const count = Math.min(free.length, 2 + roll(4));
  const positions = [initialPosition];
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * free.length / count);
    const end = Math.floor((i + 1) * free.length / count);
    positions.push(free[start + roll(end - start)]);
  }
  const viable = positions.filter(pos => pos === initialPosition || distances.get(pos) <= maxSteps);
  let candidates = viable;
  if (contract.id === "tanner") {
    const validTarget = pos => distance(exit,pos,plan) >= 10 && distances.get(pos) <= maxSteps;
    candidates = positions.filter(validTarget);
    if (!candidates.length) {
      // Keep the victim count when the random sample misses the distant rooms.
      candidates = free.filter(validTarget);
      if (!candidates.length) throw Error("Le tutoriel exige une case libre à au moins 10 cases de la sortie de la Navi, accessible dans le délai de la mission.");
    }
  }
  const client = candidates[roll(candidates.length)];
  if (!positions.includes(client)) positions[positions.length - 1] = client;
  const victims = positions.map((pos, i) => ({
    id: pos === client ? "client" : "victim-" + i, pos, number: i + 1,
    insured: pos === client || roll(2) === 1, identified: false, stabilized: null
  }));
  if (contract.tutorials?.tactical && !plan.spawns.length && enemies.length) {
    const landingSight = visibleCells({ ...plan, team, enemies: [] });
    const taken = new Set([...team.map(u => u.pos), client, ...victims.map(v => v.pos), ...enemies.map(e => e.pos)]);
    const hiddenPool = available.filter(pos => !landingSight.has(pos));
    for (const enemy of enemies) {
      if (!landingSight.has(enemy.pos)) continue;
      const replacement = hiddenPool.find(pos => !taken.has(pos));
      if (replacement != null) {
        taken.delete(enemy.pos);
        enemy.pos = replacement;
        taken.add(replacement);
      }
    }
    const route = traceRoute(plan, { pos: exit }, client, reachable({ ...plan, team: [], enemies: [], client: -1 }, { pos: exit }, plan.cells.length));
    const seesEnemy = pos => enemies.some(enemy => distance(pos, enemy.pos, plan) <= 7 && lineOfSight(plan, pos, enemy.pos));
    if (route.length && !route.some(seesEnemy)) {
      const mid = Math.floor(route.length / 2);
      const steps = route.map((pos, index) => ({ pos, dist: Math.abs(index - mid) })).sort((a, b) => a.dist - b.dist);
      let ambush = null;
      for (const { pos: step } of steps) {
        const candidate = hiddenPool.find(pos => !taken.has(pos) && distance(step, pos, plan) <= 7 && lineOfSight(plan, step, pos));
        if (candidate != null) {
          ambush = candidate;
          break;
        }
      }
      if (ambush != null) {
        taken.delete(enemies[0].pos);
        enemies[0].pos = ambush;
        taken.add(ambush);
      }
    }
  }
  const tactical={...plan,client,victims,carrier:null,found:false,gang:gang.id,gangName:gang.name,enemies,team,round:1,roundLimit:missionRoundLimit(contract),terrainVersion:1,
    integrity:Math.max(34,86-flightErrors*8-(difficulty(contract)-1)*7),
    seen:[],log:["Équipe au point d’entrée · Présence hostile identifiée : " + gang.name + ". Approchez un médecin des victimes pour les identifier."]};
  scout(tactical);
  return tactical;
}

export function units(t) {
  return [...t.team, ...t.enemies];
}

function resetTurnActions(unit) {
  unit.movement = unit.move;
  unit.action = true;
  unit.shotsLeft = 0;
}

export function prepareMissionRounds(tactical, contract) {
  if (!Number.isInteger(tactical.roundLimit)) {
    // Older saves counted rounds but used seconds for the turn limit.
    tactical.roundLimit = Math.max(tactical.round, missionRoundLimit(contract));
    if (tactical.order) {
      const completed = new Set(tactical.order.slice(0, tactical.turn).map(entry => entry.id));
      const current = tactical.order[tactical.turn]?.id;
      for (const unit of tactical.team) {
        if (unit.id === current) continue;
        resetTurnActions(unit);
        if (completed.has(unit.id)) {
          unit.movement = 0;
          unit.action = false;
        }
      }
    } else {
      for (const unit of tactical.team) resetTurnActions(unit);
    }
  }
  for (const unit of tactical.team) {
    unit.movement ??= unit.move;
    unit.action ??= true;
    unit.shotsLeft ??= 0;
  }
}

export function advanceMissionRound(tactical) {
  tactical.round++;
  for (const unit of tactical.team) resetTurnActions(unit);
  if (tactical.smokes?.length) {
    tactical.smokes = tactical.smokes.map(cloud => ({ ...cloud, rounds: cloud.rounds - 1 })).filter(cloud => cloud.rounds > 0);
    if (!tactical.smokes.length) delete tactical.smokes;
  }
  if (roundsRemaining(tactical) === 0) {
    tactical.integrity = 0;
    return false;
  }
  return true;
}

export const isEnemyActive = enemy => Boolean(enemy && enemy.hp > 0 && !enemy.fled);

export function enemyHealthStatus(enemy) {
  const maxHp = Number.isFinite(enemy?.maxHp) && enemy.maxHp > 0 ? enemy.maxHp : 1;
  const hp = Number.isFinite(enemy?.hp) ? Math.max(0, Math.min(maxHp, enemy.hp)) : 0;
  const ratio = hp / maxHp;
  if (hp <= 0) return { hp, maxHp, ratio: 0, key: "dead", label: "Neutralisé", hex: 0x7b8d99, css: "#7b8d99" };
  if (ratio <= 0.25) return { hp, maxHp, ratio, key: "critical", label: "Critique", hex: 0xff455a, css: "#ff455a" };
  if (ratio <= 0.5) return { hp, maxHp, ratio, key: "wounded", label: "Blessé", hex: 0xffa73b, css: "#ffa73b" };
  if (ratio < 1) return { hp, maxHp, ratio, key: "grazed", label: "Touché", hex: 0xd8ea63, css: "#d8ea63" };
  return { hp, maxHp, ratio: 1, key: "unharmed", label: "Indemne", hex: 0x54efb6, css: "#54efb6" };
}

export const MORALE_DV = 10;

export function isBorderCell(t, pos) {
  const { x, y } = point(pos, t);
  return x === 0 || y === 0 || x === mapWidth(t) - 1 || y === mapHeight(t) - 1;
}

export function needsMoraleCheck(unit, hpLoss) {
  return Boolean(
    unit?.enemy && hpLoss > 0 && unit.hp > 0 && !unit.fleeing && !unit.fled
    && unit.maxHp > 0 && unit.hp <= Math.floor(unit.maxHp / 2)
  );
}

export function resolveMoraleCheck(t, enemy, roll) {
  const will = Number.isFinite(enemy.will) ? enemy.will : 5;
  const total = roll + will;
  const held = total > MORALE_DV;
  if (!held) {
    enemy.fleeing = true;
    log(t, enemy.name + " rate son jet de moral (" + total + " / SD " + MORALE_DV + ") et panique ! Il va fuir.");
  } else {
    log(t, enemy.name + " réussit son jet de moral (" + total + " / SD " + MORALE_DV + ") et tient bon.");
  }
  return { roll, will, total, dv: MORALE_DV, held, fleeing: !held };
}

export function canExtractHere(t) {
  return Boolean(t.integrity > 0 && t.medicineUsed && t.team.some(unit => unit.id === t.carrier && unit.hp > 0)
    && t.enemies.every(enemy => !isEnemyActive(enemy)));
}

export function canExtract(t) {
  if (canExtractHere(t)) return true;
  const carrier = t.team.find(member => member.id === t.carrier && member.hp > 0);
  if (!(t.integrity > 0) || !carrier) return false;
  return nearNavi(t, carrier.pos);
}

export function retreatReason(t) {
  if (t.integrity <= 0) return "Le client est mort.";
  if (t.team.some(unit => isMedic(unit) && unit.hp <= 0)) return "Un médecin de l’équipe est mort.";
  return null;
}

export function canRetreat(t) {
  return Boolean(retreatReason(t) && t.team.some(unit => unit.hp > 0 && nearNavi(t, unit.pos)));
}

export function canAbandon(t) {
  return Boolean(!retreatReason(t) && t.team.some(unit => unit.hp > 0 && nearNavi(t, unit.pos)));
}

export function nearNavi(t, position) {
  if (!t.navi) return distance(position, t.exit, t) <= 1;
  const {x, y} = point(position, t);
  return !occupiedByNavi(t, position) && t.navi.footprint.some(pos => {
    const cell = point(pos, t);
    return Math.max(Math.abs(x - cell.x), Math.abs(y - cell.y)) === 1;
  });
}

export function neighbors(pos,t) {
  const { x, y } = point(pos,t);
  return directions.map(([dx, dy]) => [x + dx, y + dy])
    .filter(([nx, ny]) => nx >= 0 && nx < mapWidth(t) && ny >= 0 && ny < mapHeight(t))
    .map(([nx, ny]) => indexOf(nx,ny,t));
}

export const isObstacle = tile => tile === "c" || tile === "b";
export const blocks = tile => tile === undefined || tile === "#" || isObstacle(tile);

export function obstacleAction(t, unit, pos) {
  if (!unit?.action || unit.hp <= 0 || !isObstacle(t.cells[pos]) || !neighbors(unit.pos, t).includes(pos)) return;
  const push = ["rook", "fuse"].includes(unit.id);
  if (!push && !["echo", "kite"].includes(unit.id)) return;
  const dest = pos + (pos - unit.pos);
  if (!neighbors(pos, t).includes(dest) || t.cells[dest] !== "." || occupiedByNavi(t, dest)
      || units(t).some(other => other.hp > 0 && other.pos === dest)
      || (!t.carrier && dest === t.client) || t.victims?.some(v => v.pos === dest && !(v.id === "client" && t.carrier))
      || (push && dest === t.exit)) return;
  return { push, dest };
}

export function useObstacle(t, unit, pos) {
  const action = obstacleAction(t, unit, pos);
  if (!action) return false;
  unit.rotation = facingBetween(unit.pos, pos, t);
  if (action.push) {
    t.cells[action.dest] = t.cells[pos];
    t.cells[pos] = ".";
    for (const other of units(t)) {
      if (other.inCover && adjacentCover(t, other) == null) other.inCover = false;
    }
  } else {
    unit.pos = action.dest;
    delete unit.lean;
    unit.inCover = false;
  }
  unit.action = false;
  unit.shotsLeft = 0;
  return true;
}

export const COVER = 4;
export const COVER_PENALTY = 2;

export function wallCorners(t, unit) {
  const sides = neighbors(unit.pos, t);
  const corners = [];
  const walls = sides.filter(p => t.cells[p] === "#");
  // Perpendicular walls beside the unit form an inside corner, even on short walls.
  const { x, y } = point(unit.pos, t);
  if (walls.some(w => point(w, t).x === x) && walls.some(w => point(w, t).y === y)) return [];
  for (const wall of walls) {
    for (const side of sides) {
      if (blocks(t.cells[side]) || occupiedByNavi(t, side)) continue;
      // The square beyond the shoulder must open past the end of the wall.
      const gap = side + wall - unit.pos;
      if (gap === unit.pos || blocks(t.cells[gap]) || occupiedByNavi(t, gap)) continue;
      corners.push({ wall, side });
    }
  }
  return corners;
}

export function sightOrigin(t, unit) {
  return unit.lean != null && wallCorners(t, unit).some(c => c.side === unit.lean) ? unit.lean : unit.pos;
}

export function adjacentCovers(t, unit) {
  const { x, y } = point(unit.pos, t);
  const covers = [];
  for (const [dx, dy] of directions) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || nx >= mapWidth(t) || ny < 0 || ny >= mapHeight(t)) continue;
    const pos = indexOf(nx, ny, t);
    if (isObstacle(t.cells[pos]) && lineOfSight(t, unit.pos, pos)) covers.push(pos);
  }
  return covers;
}

export function adjacentCover(t, unit) {
  return adjacentCovers(t, unit)[0];
}

export function takeCover(t, unit, preferred) {
  const covers = adjacentCovers(t, unit);
  const cover = preferred != null && covers.includes(preferred) ? preferred : covers[0];
  if (unit.inCover || unit.hp <= 0 || cover == null) return false;
  unit.inCover = true;
  unit.rotation = facingBetween(unit.pos, cover, t);
  delete unit.lean;
  return true;
}

export function coverBonus(t, attacker, target) {
  if (!target.inCover) return 0;
  return protection(t, attacker, target);
}

export function hasCoverShield(t, unit, visible = visibleCells(t)) {
  if (!unit.inCover) return false;
  const threats = unit.enemy
    ? t.team.filter(other => other.hp > 0)
    : t.enemies.filter(other => other.hp > 0 && !other.fled && visible.has(other.pos));
  return !threats.length || threats.some(other => coverBonus(t, other, unit) > 0);
}

function protection(t, attacker, target) {
  const { x, y } = point(target.pos, t);
  const from = point(sightOrigin(t, attacker), t);
  const dx = from.x - x, dy = from.y - y;
  const nx = x + Math.sign(dx), ny = y + Math.sign(dy);
  const obstacle = (i, j) => isObstacle(t.cells[indexOf(i, j, t)]);
  // Grant cover when the attacker is strictly less than 90 degrees from an adjacent obstacle.
  if (dx && obstacle(nx, y)) return COVER;
  if (dy && obstacle(x, ny)) return COVER;
  return 0;
}

export function hasContact(t) {
  const visible = visibleCells(t);
  // Proximity sustains an existing fight without revealing enemies during exploration.
  return t.enemies.some(enemy => isEnemyActive(enemy) && (
    visible.has(enemy.pos) ||
    (t.order && t.team.some(member => member.hp > 0 && distance(member.pos, enemy.pos, t) <= 10))
  ));
}

// Stop every route on the same step when any agent sees a hostile.
export function explorationRoutes(t, party, destination, allowance, canStep) {
  const routes = party.map(unit => routeTo(t, unit, destination, allowance(unit), canStep));
  if (routes.some((route, i) => !route.length && party[i].pos !== destination)) return [];
  const preview = { ...t, team: t.team.map(unit => ({ ...unit })) };
  const agents = party.map(unit => preview.team.find(other => other.id === unit.id));
  const length = Math.max(...routes.map(route => route.length));
  for (let step = 0; step < length; step++) {
    agents.forEach((unit, i) => { unit.pos = routes[i][step] ?? unit.pos; });
    if (hasContact(preview)) {
      return routes.map(route => route.slice(0, step + 1));
    }
  }
  return routes;
}

export function routeTo(t, unit, destination, steps, canStep = () => true) {
  const paths = reachable(t, unit, steps, canStep);
  return traceRoute(t, unit, destination, paths, canStep);
}

export function traceRoute(t, unit, destination, paths, canStep = () => true) {
  if (!paths.has(destination) || destination === unit.pos) return [];
  const route = [destination];
  while (paths.get(route[0]) > 1) {
    const next = route[0];
    const previous = neighbors(next,t).find(pos => paths.get(pos) === paths.get(next) - 1 && canStep(unit, pos, next));
    route.unshift(previous);
  }
  return route;
}

export function reachable(t, unit, steps, canStep = () => true) {
  const blocked = new Set(units(t).filter(other => other.hp > 0 && !other.fled && other.id !== unit.id && (unit.enemy || other.enemy)).map(other => other.pos));
  if (!t.carrier && (!t.victims || t.found)) blocked.add(t.client);
  const paths = new Map([[unit.pos, 0]]);
  const queue = [unit.pos];
  for (const pos of queue) {
    const length = paths.get(pos);
    if (length === steps) continue;
    for (const next of neighbors(pos,t)) {
      if (blocks(t.cells[next]) || occupiedByNavi(t, next) || blocked.has(next) || paths.has(next) || !canStep(unit, pos, next)) continue;
      paths.set(next, length + 1);
      queue.push(next);
    }
  }
  return paths;
}

export function inSmoke(t, pos) {
  return Boolean(t?.smokes?.some(cloud => cloud.rounds > 0 && distance(cloud.pos, pos, t) <= (cloud.radius ?? 2)));
}

export function lineOfSight(t, start, end, ignoreSmoke = false) {
  return clearLine(t, start, end, false, ignoreSmoke);
}

function clearLine(t, start, end, checkNavi, ignoreSmoke = false) {
  const obstructed = pos => t.cells[pos] === undefined || t.cells[pos] === "#" || (checkNavi && occupiedByNavi(t, pos)) || (!ignoreSmoke && inSmoke(t, pos));
  let { x, y } = point(start,t);
  const to = point(end,t);
  const dx = Math.abs(to.x - x), dy = Math.abs(to.y - y);
  const sx = Math.sign(to.x - x), sy = Math.sign(to.y - y);
  let error = dx - dy;
  while (x !== to.x || y !== to.y) {
    const lastX = x, lastY = y;
    const twice = 2 * error;
    if (twice > -dy) { error -= dy; x += sx; }
    if (twice < dx) { error += dx; y += sy; }
    const pos = indexOf(x,y,t);
    if (obstructed(pos)) return false;
    if (x !== lastX && y !== lastY && (obstructed(indexOf(x,lastY,t)) || obstructed(indexOf(lastX,y,t)))) return false;
  }
  return true;
}

export function turretTarget(t, clearShot) {
  const gun = t.navi;
  if (!gun || gun.lastRound === t.round) return;
  return t.enemies.filter(enemy => isEnemyActive(enemy) && distance(gun.pos, enemy.pos, t) <= gun.vision
    && lineOfSight(t, gun.pos, enemy.pos) && clearShot(gun, enemy))
    .sort((a,b) => distance(gun.pos,a.pos,t) - distance(gun.pos,b.pos,t))[0];
}

export function visibleCells(t, includeNavi = true) {
  const active = t.team.filter(member => member.hp > 0);
  if (includeNavi && t.navi) active.push(t.navi);
  const observers = active.map(member => ({ member, origin: sightOrigin(t, member) }));
  return new Set([...t.cells.keys()].filter(pos =>
    observers.some(({member, origin}) => distance(member.pos,pos,t) <= (member.vision ?? (member.id === "echo" ? 9 : 7)) &&
      (member.thermal || lineOfSight(t, member.pos, pos) || (origin !== member.pos && lineOfSight(t, origin, pos))))
  ));
}

export const victimFee = 100;

export function isMedic(member) {
  return member?.medic ?? (member?.id === "suture" || member?.id === "patch");
}

export const fieldCareCost = 20;

export function fieldCareTargets(t, medic) {
  if (!isMedic(medic) || !t.team.includes(medic) || medic.hp <= 0 || !medic.action ||
      t.pendingTriage || (t.order && t.order[t.turn]?.id !== medic.id)) return [];
  return t.team.filter(unit => unit.id !== medic.id && unit.hp > 0 && unit.hp < unit.maxHp &&
    distance(medic.pos, unit.pos, t) <= 1);
}

export const fieldCareGain = unit => Math.min(10, unit.maxHp - unit.hp);

export function treatAlly(run, medic, id) {
  const ally = fieldCareTargets(run.tactical, medic).find(unit => unit.id === id);
  const cost = run.tactical.freeCare || medic.freeCare ? 0 : fieldCareCost;
  if (!ally || !Number.isFinite(run.credits) || run.credits < cost) return;
  const gain = fieldCareGain(ally);
  ally.hp += gain;
  run.credits -= cost;
  if (medic.freeCare) medic.freeCare = false;
  else if (!cost) run.tactical.freeCare = false;
  medic.action = false;
  log(run.tactical, medic.name + " soigne " + ally.name + " · +" + gain + " PV · −" + cost + " €$.");
  return ally;
}

export function nearbyVictims(t, member) {
  if (!isMedic(member) || member.hp <= 0) return [];
  if (t.order && t.order[t.turn]?.id !== member.id) return [];
  const pending = t.pendingTriage;
  if (pending && pending.medic !== member.id) return [];
  return (t.victims ?? []).filter(v => (!pending || pending.victim === v.id) &&
    (v.id !== "client" || t.integrity > 0) && v.stabilized === null && distance(member.pos, v.pos, t) <= 1);
}

export function identifyVictim(t, member, id) {
  if (!member?.action) return;
  const victim = nearbyVictims(t, member).find(v => v.id === id);
  if (!victim || victim.identified) return;
  victim.identified = true;
  t.pendingTriage = { medic: member.id, victim: id };
  if (id === "client") t.found = true;
  log(t, "Victime " + victim.number + " · " + (id === "client" ? "Client identifié" : "Pas le client") + " · " + (victim.insured ? "Assuré" : "Non-assuré"));
}

export const maxHumanity = 6 * 10;
export const humanityOf = (run,id) => run.personnel?.[id]?.humanity ?? maxHumanity - 10;

export function humanityStatus(value) {
  if (!value) return "Démission";
  if (value < 10) return "Instabilité critique";
  if (value < 20) return "Pré-cyberpsychose";
  if (value < 30) return "Troubles comportementaux";
  if (value < 40) return "Désensibilisation";
  return value < 60 ? "Détachement émotionnel" : "Équilibré";
}

export function recordTeam(run) {
  if (!run.tactical?.team) return;
  run.personnel ??= {};
  for (const {id,hp,maxHp} of run.tactical.team) {
    const agent = run.personnel[id] ??= {humanity: humanityOf(run,id)};
    if (maxHp > 1) Object.assign(agent, {hp: Math.max(0,hp), maxHp});
    // Stock includes assigned copies.
    if (agent.humanity === 0 && run.armory) delete run.armory[id];
  }
}

export function resolveVictim(run, member, id, stabilize, random = Math.random) {
  const t = run.tactical;
  const victim = nearbyVictims(t, member).find(v => v.id === id);
  if (!victim?.identified || !member.action || typeof stabilize !== "boolean") return;
  if (id === "client" && stabilize && !t.medicineUsed) return;
  victim.stabilized = stabilize;
  delete t.pendingTriage;
  member.action = false;
  const fee = victim.insured !== stabilize ? victimFee : 0;
  const humanity = stabilize ? (victim.insured ? 0 : 1) : -1;
  run.credits -= fee;
  const changes = [];
  if (humanity) {
    run.personnel ??= {};
    for (const {id,name} of t.team) {
      const before = humanityOf(run,id);
      if (!before) continue;
      const delta = humanity * (1 + Math.floor(random() * 6));
      const after = Math.max(0, Math.min(maxHumanity, before + delta));
      (run.personnel[id] ??= {}).humanity = after;
      changes.push(name + " " + (delta > 0 ? "+" : "") + delta + " → " + (after || "démission"));
    }
  }
  log(t, "Victime " + victim.number + (stabilize ? " stabilisée" : " non stabilisée") +
    (fee ? " · −" + fee + " €$" : "") + (changes.length ? " · Humanité · " + changes.join(", ") : ""));
}

export function scout(t) {
  const local = visibleCells(t);
  t.seen = [...new Set([...t.seen, ...local])];
  if (!t.victims && !t.found && local.has(t.client)) {
    t.found = true;
    log(t, "Balise localisée. Rejoignez le client.");
  }
  return local;
}

export function log(t, message) {
  t.log = [message, ...t.log].slice(0, 8);
}

export function shotLine(t, attacker, target) {
  const start = sightOrigin(t, attacker), end = sightOrigin(t, target);
  const ignoreSmoke = Boolean(attacker?.thermal);
  if (clearLine(t, start, end, attacker !== t.navi, ignoreSmoke)) return { start, end };
  if (end !== target.pos && clearLine(t, start, target.pos, attacker !== t.navi, ignoreSmoke)) return { start, end: target.pos };
}

export function canShoot(t, attacker, target) {
  return attacker.hp > 0 && !attacker.fled && target.hp > 0 && !target.fled && Boolean(shotLine(t, attacker, target));
}

export function isMeleeRange(a, b, t) {
  return distance(a, b, t) <= 1;
}

export function canEnemyAttack(t, enemy, target) {
  return canShoot(t, enemy, target);
}

export function inBlast(t, origin, pos) {
  return distance(origin, pos, t) <= 2 && lineOfSight(t, origin, pos, true);
}

export function clientPosition(t) {
  const carrier = t.carrier ? t.team.find(unit => unit.id === t.carrier) : null;
  return carrier ? carrier.pos : t.client;
}

export function applyClientDamage(t, amount) {
  const loss = Math.max(0, Math.round(amount));
  if (!t || t.integrity <= 0 || loss <= 0) return 0;
  const before = t.integrity;
  t.integrity = Math.max(0, before - loss);
  return before - t.integrity;
}

export function throwGrenade(t, enemy, clear, random = Math.random) {
  if (enemy.grenadeUsed || t.grenade || !t.round) return false;
  const behavior = tacticFor(enemy);
  if (!behavior.grenadeCovered && !behavior.grenadeOpen) return false;
  const target = t.team.filter(member =>
    distance(enemy.pos, member.pos, t) <= 8 && canShoot(t, enemy, member) && clear(enemy, member)
    && !t.enemies.some(ally => ally.hp > 0 && inBlast(t, member.pos, ally.pos)))
    .sort((a, b) => coverBonus(t, enemy, b) - coverBonus(t, enemy, a))[0];
  const chance = target && coverBonus(t, enemy, target) ? behavior.grenadeCovered : behavior.grenadeOpen;
  if (!target || random() >= chance) return false;
  t.grenade = { pos: target.pos, source: enemy.id };
  enemy.grenadeUsed = true;
  enemy.action = false;
  log(t, enemy.name + " lance une grenade vers " + target.name + " ! Quittez la zone rouge.");
  return true;
}

export function flankTarget(t, enemy, target, canStep, clearShot) {
  if (!enemy.ammo || !enemy.move || !coverBonus(t, enemy, target)) return;
  // reachable visits cells in increasing path length, including longer detours.
  const paths = reachable(t, enemy, t.cells.length, canStep);
  for (const [pos, steps] of paths) {
    const from = { ...enemy, pos, inCover: false };
    if (coverBonus(t, from, target) || !canShoot(t, from, target) || !clearShot(from, target)) continue;
    if (steps <= enemy.move) return pos;
    return traceRoute(t, enemy, pos, paths, canStep)[enemy.move - 1];
  }
}

export function seekCover(t, enemy, canStep, clearShot) {
  const protectedFrom = (unit, member) => protection(t, member, unit)
    && canShoot(t, unit, member) && clearShot(unit, member);
  const threats = t.team.filter(member => member.hp > 0);
  if (threats.some(member => protectedFrom(enemy, member))) return enemy.inCover ? undefined : enemy.pos;
  for (const pos of reachable(t, enemy, enemy.move, canStep).keys()) {
    const unit = { ...enemy, pos };
    if (threats.some(member => protectedFrom(unit, member)) && adjacentCover(t, unit) != null) return pos;
  }
}

export function advanceEnemy(t, enemy, canStep) {
  const active = t.team.filter(member => member.hp > 0);
  const target = active.sort((a, b) => distance(enemy.pos,a.pos,t) - distance(enemy.pos,b.pos,t))[0];
  if (!target || (!t.seen.includes(enemy.pos) && distance(enemy.pos,target.pos,t) > 8)) return;
  const paths = reachable(t, enemy, enemy.move, canStep);
  const future = reachable(t, target, t.cells.length, canStep);
  const candidates = [...paths.keys()];
  const score = pos => future.get(pos) ?? (mapWidth(t)+mapHeight(t)+distance(pos,target.pos,t));
  return candidates.sort((a, b) => score(a) - score(b))[0];
}

export function fleeEnemy(t, enemy, canStep = () => true) {
  if (isBorderCell(t, enemy.pos)) return enemy.pos;
  const active = t.team.filter(member => member.hp > 0);
  const w = mapWidth(t), h = mapHeight(t);
  const minDist = pos => active.length ? Math.min(...active.map(member => distance(pos, member.pos, t))) : 0;
  const edgeDist = pos => {
    const { x, y } = point(pos, t);
    return Math.min(x, y, w - 1 - x, h - 1 - y);
  };
  const paths = reachable(t, enemy, enemy.move, canStep);
  const candidates = [...paths.keys()];
  const borderCells = candidates.filter(pos => isBorderCell(t, pos));
  if (borderCells.length) {
    return borderCells.sort((a, b) => minDist(b) - minDist(a) || paths.get(a) - paths.get(b))[0];
  }
  const score = pos => minDist(pos) * 2 - edgeDist(pos);
  return candidates.sort((a, b) => score(b) - score(a) || edgeDist(a) - edgeDist(b))[0];
}

export const modes = [
  { id: "easy", name: "Recrue", prepSeconds: 60, accuracy: -2, time: 1.3,
    description: "1 min de préparation, tirs ennemis à −2 et 30 % de temps en plus pour les soins." },
  { id: "normal", name: "Standard", prepSeconds: 60, accuracy: 0, time: 1,
    description: "1 min de préparation, précision ennemie et délais de soins habituels." },
  { id: "hard", name: "Vétéran", prepSeconds: 60, accuracy: 2, time: 0.8,
    description: "1 min de préparation, tirs ennemis à +2 et 20 % de temps en moins pour les soins." }
];
export const modeFor = run => modes.find(mode => mode.id === run?.mode) ?? modes[1];

export function newRun(campaign, mode = "normal") {
  return { version: 1, mode, phase: "novel", node: campaign.start, flags: {}, history: [], credits: 0, personnel: {}, sorties: 0 };
}

export function tierSettings(library, level) {
  const {priority, reward, triage} = CONTRACTS[level-1];
  const legacy = library.missionDefaults;
  const saved = library.defaultsByTier?.[priority] ??
    (legacy?.priority === priority ? {...legacy, applyRandom:!!library.useDefaultsForRandom} : {});
  return structuredClone({threats:[4,6,8][level-1], reward, triage, roundLimit:null, tutorials:{},
    successNode:"", failureNode:"", applyRandom:true,
    ...saved, priority, difficulty:level});
}

export function contractsFor(library) {
  const list = new Map(CONTRACTS.map(contract=>[contract.id,contract]));
  for (const contract of library.contracts ?? []) list.set(contract.id, { ...contract, ...quarterFor(contract.area) });
  return [...list.values()];
}

const CLIENT_FIRST_NAMES = [
  "Alex", "Maya", "Ren", "Jules", "Zara", "Diego", "Yuna", "Milo",
  "Sasha", "Kira", "Eli", "Noor", "Luca", "Mei", "Rafa", "Sam",
  "Dante", "Inès", "Kai", "Nadia", "Ari", "Tao", "Vera", "Malik"
];
const CLIENT_LAST_NAMES = [
  "Vega", "Park", "Okafor", "Moreau", "Chen", "Reyes", "Novak", "Silva",
  "Khan", "Morales", "Tanaka", "Diallo", "Quinn", "Kim", "Costa", "Patel",
  "Torres", "Lin", "Brooks", "Nakamura", "Haddad", "Cruz", "Weber", "Tran"
];

export function randomMission(library = {}, random = Math.random) {
  const pick = items => items[Math.floor(random() * items.length)];
  const base = pick(CONTRACTS);
  const settings = tierSettings(library,difficulty(base));
  const defaults = settings.applyRandom;
  const tier = defaults ? settings : base;
  const client = pick(CLIENT_FIRST_NAMES) + " " + pick(CLIENT_LAST_NAMES);
  const quarter = pick(QUARTERS);
  const plan = pick([null, ...(library.plans ?? [])]);
  return structuredClone({
    id: "random", client, ...quarter,
    priority: tier.priority, difficulty: difficulty(tier), reward: tier.reward,
    threats: tier.threats, triage: defaults ? tier.triage : tier.triage.map(() => pick(["hémorragie", "respiration", "choc", "fibrillation"])),
    ...(defaults ? {
      roundLimit:tier.roundLimit, tutorials:tier.tutorials,
      ...(tier.successNode ? {successNode:tier.successNode} : {}),
      ...(tier.failureNode ? {failureNode:tier.failureNode} : {})
    } : {}),
    details: "Balise de détresse localisée à " + quarter.area + ". Stabilisez le client et évacuez-le.",
    planName: plan?.name ?? "Génération procédurale",
    ...(plan ? { plan: plan.rows } : {}),
    ...(plan?.tutorials?.tactical ? {tutorials:{...tier.tutorials,tactical:true}} : {}),
    seed: Math.floor(random() * 4294967296)
  });
}

export function pickChoice(run, choice, library) {
  if (choice.set) run.flags[choice.set] = true;
  if (choice.clear) delete run.flags[choice.clear];
  run.node = choice.next;
  if (choice.action === "dispatch" || choice.action === "random") {
    run.phase = "dispatch";
    run.missionId = choice.missionId ?? null;
    if (choice.action === "random") run.randomMission = randomMission(library);
    else delete run.randomMission;
  }
}

export function report(run, contract, success, reason, penalty = 0) {
  const reward = success ? contract.reward : penalty > 0 ? -penalty : 0;
  run.credits += reward;
  run.sorties++;
  run.history.unshift({ client: contract.client, success, reason, reward });
  run.history.length = Math.min(run.history.length, 20);
  if (success) run.flags.sauvetage = true;
  else delete run.flags.sauvetage;
  const next = success ? contract.successNode : contract.failureNode;
  if (run.campaign?.nodes.some(node => node.id === next)) run.node = next;
  run.phase = "report";
  recordTeam(run);
  delete run.tactical;
}

export const careDefaults = {
  reaction: 500, duration: 90, width: 60, delay: 3000, jitter: 900,
  gain: 9, wrong: 23, miss: 17, timeout: 17,
  unlimited: false, assist: false, bounce: true, automatic: false
};

export function careWindow(step, threat, settings = careDefaults) {
  const half = Math.max(0.09, 0.16 - Math.max(0, threat - 2) * 0.025);
  const mid = [0.64, 0.37, 0.73, 0.47][step % 4];
  const width = 2 * half * settings.width / 100;
  const left = Math.min(1 - width, Math.max(0, mid - width / 2));
  const duration = Math.max(1050, 1700 - step * 140 - (threat - 2) * 90) * settings.duration / 100;
  return { left, right: left + width, duration };
}

export function careChallenge(step, contract, settings = careDefaults, time = 1) {
  const timing = careWindow(step, contract.threats, settings);
  timing.duration *= time;
  return {
    settings,
    delay: settings.delay + Math.random() * settings.jitter,
    reaction: settings.unlimited ? Infinity : [1750, 1390, 1080][difficulty(contract)-1] * settings.reaction / 100 * time,
    timing
  };
}

export function carePosition(elapsed, duration, bounce = careDefaults.bounce) {
  const passes = Math.max(0, elapsed) / duration;
  return bounce ? 1 - Math.abs(1 - (passes % 2)) : Math.min(1, passes);
}

export function careImpulse(pulse, elapsed) {
  const { duration } = pulse.timing;
  const { bounce = careDefaults.bounce } = pulse.settings;
  return {
    position: carePosition(elapsed, duration, bounce),
    timedOut: !bounce && elapsed >= duration
  };
}

export function triageStep(run, contract, intervention, { position, timedOut = false, settings = careDefaults, guided = false }) {
  const care = run.care;
  const correct = contract.triage[care.step] === intervention;
  const window = careWindow(care.step, contract.threats, settings);
  const onTime = !timedOut && position >= window.left && position <= window.right;
  if (guided && (!correct || !onTime)) {
    care.message = "Geste manqué · Réessaie cette alerte sans perte de vitalité.";
    return;
  }
  if (correct && onTime) care.hasSuccess = true;
  const change = timedOut ? -settings.timeout : !correct ? -settings.wrong : onTime ? settings.gain : -settings.miss;
  const before = care.integrity;
  care.integrity = Math.max(0, Math.min(100, before + change));
  const applied = care.integrity - before;
  const result = timedOut ? "Intervention hors délai" : !correct ? "Mauvais module"
    : onTime ? "Impulsion synchronisée" : "Impulsion hors de la zone";
  care.message = result + " · " + (applied > 0 ? "+" : "") + applied + " pts";
  care.step++;
  if (care.integrity === 0 || care.step >= contract.triage.length) {
    const survived = care.integrity > 0 && care.hasSuccess === true;
    report(run, contract, survived, survived ? "Client transféré vivant." : "Client décédé en vol. Aucune prime versée.", contract.reward);
  }
}


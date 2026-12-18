export const CREW = [
  { id: "rook", mark: "R", name: "Rook", role: "Assaut", bio: "Protège son équipe quitte à contredire le dispatch." },
  { id: "suture", mark: "S", name: "Suture", role: "Médecin", medic: true, bio: "Juge ses contrats au nombre de personnes ramenées." },
  { id: "echo", mark: "E", name: "Echo", role: "Éclaireuse", vision: 9, bio: "Se fie aux murs et aux gens, dans cet ordre." },
  { id: "patch", mark: "P", name: "Patch", role: "Secours mobile", medic: true, bio: "Privilégie la mobilité et l’accès au patient." },
  { id: "fuse", mark: "F", name: "Fuse", role: "Appui lourd", bio: "Protège les couloirs et les portes." },
  { id: "kite", mark: "K", name: "Kite", role: "Infiltration", vision: 8, bio: "Repère les accès avant le reste de l’équipe." }
];

const portraitDirectory = "systems/trauma-team/solo/assets/portraits/";
export const crewPortrait = id => portraitDirectory + id + "-secours.png";
export function dialoguePortrait(path) {
  const member = CREW.find(unit => path === portraitDirectory + unit.id + ".png");
  return member ? crewPortrait(member.id) : path;
}

export const CONTRACTS = [
  { id: "tanner", title: "Signal sous béton", client: "Iris Tanner", portrait: "iris-tanner", area: "Watson", theme: "watson", pin: [56, 27], priority: "Argent", details: "Une technicienne est coincée dans un bloc résidentiel verrouillé.", threats: 2, reward: 650, triage: ["hémorragie", "respiration", "hémorragie"] },
  { id: "rao", title: "Fenêtre de verre", client: "Niko Rao", portrait: "niko-rao", area: "Westbrook", theme: "westbrook", pin: [74, 45], priority: "Or", details: "Un cadre blessé a disparu des caméras d’un étage privatisé.", threats: 3, reward: 1100, triage: ["respiration", "choc", "hémorragie"] },
  { id: "sato", title: "Balise fantôme", client: "Akari Sato", portrait: "akari-sato", area: "City Center", theme: "center", pin: [53, 47.5], priority: "Platine", details: "Le terminal annonce une extraction VIP. Deux groupes cherchent la même balise.", threats: 4, reward: 1800, triage: ["choc", "hémorragie", "respiration", "choc"] }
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
export function distance(a,b,t) {
  const p = point(a,t), q = point(b,t);
  return Math.abs(p.x-q.x)+Math.abs(p.y-q.y);
}
export const difficulty = contract => contract.difficulty ?? Math.max(1, Math.min(3, contract.threats-1));
const defaultRoundLimits = [44, 40, 36];
export const missionRoundLimit = contract => contract.roundLimit ?? defaultRoundLimits[difficulty(contract) - 1];
export const roundsRemaining = tactical => Math.max(0, tactical.roundLimit - tactical.round + 1);

export function rng(seed) {
  let n = seed >>> 0;
  return max => {
    n = (Math.imul(n,1664525)+1013904223) >>> 0;
    return Math.floor(n/4294967296*max);
  };
}

export function flood(t, origin) {
  const reached = new Map([[origin,0]]), queue = [origin];
  for (const pos of queue) for (const next of neighbors(pos,t)) {
    if (blocks(t.cells[next]) || reached.has(next)) continue;
    reached.set(next,reached.get(pos)+1);
    queue.push(next);
  }
  return reached;
}

export function generatePlan(tier, seed) {
  const roll = rng(seed);
  const t = {width:20+tier*5+roll(3),height:15+tier*4+roll(3)};
  t.cells = Array(t.width*t.height).fill("#");
  const root = {x:1,y:1,w:t.width-2,h:t.height-2}, leaves = [root];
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
  const exit=indexOf(entry.anchor.x,entry.anchor.y,t);
  let free=t.cells.filter(value=>value===".").length;
  for (const room of leaves) {
    const options=room.interior.filter(pos=>pos!==exit);
    const amount=Math.min(options.length,roll(2+tier));
    for(let i=0;i<amount;i++){
      const [pos]=options.splice(roll(options.length),1);
      t.cells[pos]=roll(3)?"c":"b";
      if(flood(t,exit).size!==free-1)t.cells[pos]=".";
      else free--;
    }
  }
  const distances=flood(t,exit);
  const targets=others.flatMap(room=>room.interior).filter(pos=>distances.has(pos)).sort((a,b)=>distances.get(b)-distances.get(a));
  // Leave room for the return at half speed, even when the longest branch is unusually long.
  const maximumDistance = 2 * (defaultRoundLimits[tier - 1] - 7);
  const viableTargets = targets.filter(pos => distances.get(pos) <= maximumDistance);
  const candidates = viableTargets.length ? viableTargets : targets.slice(-1);
  const patient = candidates[roll(Math.max(1, Math.floor(candidates.length / 5)))];
  return {...t,exit,patient,spawns:[],rooms:leaves.length};
}

export function parsePlan(rows) {
  const height=rows.length,width=rows[0]?.length??0;
  if (width<7 || height<7 || width>39 || height>31 || rows.some(row=>row.length!==width || /[^#.cbeph]/.test(row))) {
    throw Error("Le plan doit être rectangulaire, de 7 × 7 à 39 × 31 cases.");
  }
  const cells=[...rows.join("")],exit=cells.indexOf("e"),patient=cells.indexOf("p"),spawns=[];
  if(exit<0 || patient<0 || exit!==cells.lastIndexOf("e") || patient!==cells.lastIndexOf("p")) throw Error("Place exactement une extraction et un patient.");
  cells.forEach((value,i)=>{
    if(value==="h") spawns.push(i);
    if("eph".includes(value)) cells[i]=".";
  });
  const plan={width,height,cells,exit,patient,spawns};
  if(flood(plan,exit).size!==cells.filter(value=>value===".").length || flood(plan,exit).size<12) {
    throw Error("Toutes les cases de sol doivent communiquer et il faut au moins 12 cases libres.");
  }
  return plan;
}

export function buildMission(contract,seed,flightErrors,roster=CREW.slice(0,3)) {
  const roll=rng(seed^0x54f8932a);
  const plan=contract.plan?.length?parsePlan(contract.plan):generatePlan(difficulty(contract),seed);
  const {exit,patient}=plan;
  const near=[...flood(plan,exit)].filter(([pos])=>pos!==patient);
  const team=roster.map((member,i)=>({...member,hp:1,maxHp:1,pos:near[i]?.[0]??exit}));
  const reserved=new Set([...team.map(unit=>unit.pos),patient]);
  const available=near.filter(([,steps])=>steps>=3).map(([pos])=>pos);
  const enemies=Array.from({length:contract.threats},(_,i)=>{
    const desired=plan.spawns.filter(pos=>!reserved.has(pos));
    const farther=available.filter(pos=>!reserved.has(pos));
    const options=desired.length?desired:farther.length?farther:near.map(([pos])=>pos).filter(pos=>!reserved.has(pos));
    const pos=options[roll(options.length)];
    reserved.add(pos);
    return {id:"hostile-"+i,name:"Hostile "+(i+1),mark:"!",pos,hp:1,maxHp:1,enemy:true};
  });
  const tactical={...plan,carrier:null,found:false,enemies,team,round:1,roundLimit:missionRoundLimit(contract),terrainVersion:1,
    integrity:Math.max(34,86-flightErrors*8-(difficulty(contract)-1)*7),
    seen:[],log:["Équipe au point d’entrée. Localisez la balise."]};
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
  if (!roundsRemaining(tactical)) {
    tactical.integrity = 0;
    return false;
  }
  for (const unit of tactical.team) resetTurnActions(unit);
  return true;
}

export function canExtract(t) {
  const carrier = t.team.find(member => member.id === t.carrier && member.hp > 0);
  return Boolean(t.integrity > 0 && carrier && distance(carrier.pos, t.exit, t) <= 1);
}

export function neighbors(pos,t) {
  const { x, y } = point(pos,t);
  return directions.map(([dx, dy]) => [x + dx, y + dy])
    .filter(([nx, ny]) => nx >= 0 && nx < mapWidth(t) && ny >= 0 && ny < mapHeight(t))
    .map(([nx, ny]) => indexOf(nx,ny,t));
}

export const blocks = tile => tile === undefined || tile === "#" || tile === "c" || tile === "b";

export function routeTo(t, unit, destination, steps, canStep = () => true) {
  const paths = reachable(t, unit, steps, canStep);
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
  const blocked = new Set(units(t).filter(other => other.hp > 0 && other.id !== unit.id && (unit.enemy || other.enemy)).map(other => other.pos));
  if (!t.carrier) blocked.add(t.patient);
  const paths = new Map([[unit.pos, 0]]);
  const queue = [unit.pos];
  for (const pos of queue) {
    const length = paths.get(pos);
    if (length === steps) continue;
    for (const next of neighbors(pos,t)) {
      if (blocks(t.cells[next]) || blocked.has(next) || paths.has(next) || !canStep(unit, pos, next)) continue;
      paths.set(next, length + 1);
      queue.push(next);
    }
  }
  return paths;
}

export function lineOfSight(t, start, end) {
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
    if (blocks(t.cells[indexOf(x,y,t)]) && (x !== to.x || y !== to.y || t.cells[indexOf(x,y,t)] === "#")) return false;
    if (x !== lastX && y !== lastY && (blocks(t.cells[indexOf(x,lastY,t)]) || blocks(t.cells[indexOf(lastX,y,t)]))) return false;
  }
  return true;
}

export function visibleCells(t) {
  const active = t.team.filter(member => member.hp > 0);
  return new Set([...t.cells.keys()].filter(pos =>
    active.some(member => distance(member.pos,pos,t) <= (member.vision ?? (member.id === "echo" ? 9 : 7)) && lineOfSight(t, member.pos, pos))
  ));
}

export function scout(t) {
  const local = visibleCells(t);
  t.seen = [...new Set([...t.seen, ...local])];
  if (!t.found && local.has(t.patient)) {
    t.found = true;
    log(t, "Balise localisée. Rejoignez le client.");
  }
}

export function log(t, message) {
  t.log = [message, ...t.log].slice(0, 8);
}

export function canShoot(t, attacker, target) {
  return attacker.hp > 0 && target.hp > 0 && lineOfSight(t, attacker.pos, target.pos);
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

export function newRun(campaign) {
  return { version: 1, phase: "novel", node: campaign.start, flags: {}, history: [], credits: 0, sorties: 0 };
}

export function pickChoice(run, choice) {
  if (choice.set) run.flags[choice.set] = true;
  if (choice.clear) delete run.flags[choice.clear];
  run.node = choice.next;
  if (choice.action === "dispatch") run.phase = "dispatch";
}

export function report(run, contract, success, reason) {
  const reward = success ? contract.reward : 0;
  run.credits += reward;
  run.sorties++;
  run.history.unshift({ client: contract.client, success, reason, reward });
  run.history.length = Math.min(run.history.length, 20);
  if (success) run.flags.sauvetage = true;
  else delete run.flags.sauvetage;
  const next = success ? contract.successNode : contract.failureNode;
  if (run.campaign?.nodes.some(node => node.id === next)) run.node = next;
  run.phase = "report";
  delete run.tactical;
}

export function careWindow(step, threat) {
  const half = Math.max(0.09, 0.16 - Math.max(0, threat - 2) * 0.025);
  const mid = [0.64, 0.37, 0.73, 0.47][step % 4];
  return { left: mid - half, right: mid + half, duration: Math.max(1050, 1700 - step * 140 - (threat - 2) * 90) };
}

export function carePosition(elapsed, duration) {
  return Math.min(1, Math.max(0, elapsed) / duration);
}

export function triageStep(run, contract, intervention, { position, timedOut = false }) {
  const care = run.care;
  const correct = contract.triage[care.step] === intervention;
  const window = careWindow(care.step, contract.threats);
  const onTime = !timedOut && position >= window.left && position <= window.right;
  const change = timedOut ? -17 : !correct ? -23 : onTime ? 9 : -17;
  care.integrity = Math.max(0, Math.min(100, care.integrity + change));
  care.message = timedOut ? "Intervention hors délai."
    : !correct ? "Mauvais module. Le signal se dégrade."
    : onTime ? "Impulsion synchronisée. Le signal se stabilise." : "Impulsion hors de la zone. Le signal chute.";
  care.step++;
  if (care.integrity === 0 || care.step >= contract.triage.length) {
    report(run, contract, care.integrity > 0, care.integrity > 0 ? "Patient transféré vivant." : "Signal vital perdu en vol.");
  }
}


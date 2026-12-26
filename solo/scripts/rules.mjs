// Cyberpunk RED, Livre de Règles, p. 173 imprimée (p. 177 dans le PDF).
// Portées courtes des armes à feu : −1 SD par tranche rapprochée, et −2 sur tous les SD.
const ranges = [6, 12, 25, 50, 100, 200, 400, 800];
const rows = {
  pistol: { table: "DV Pistol", values: [11, 13, 18, 23, 28, 28] },
  smg: { table: "DV SMG", values: [10, 11, 13, 18, 23, 23, 28] },
  shotgun: { table: "DV Shotgun (Slug)", values: [11, 13, 18, 23, 28, 33] },
  assaultRifle: { table: "DV Assault Rifle", values: [8, 9, 10, 11, 13, 18, 23, 28] },
  sniperRifle: { table: "DV Sniper Rifle", values: [9, 10, 11, 12, 13, 14, 15, 18] },
  bow: { table: "DV Bows & Crossbows", values: [13, 11, 13, 15, 18, 20] },
  grenadeLauncher: { table: "DV Grenade Launcher", values: [11, 12, 13, 15, 18, 20, 23] },
  rocketLauncher: { table: "DV Rocket Launcher", values: [10, 11, 12, 13, 18, 18, 23, 28] }
};
const aliases = { medPistol: "pistol", heavyPistol: "pistol", vHeavyPistol: "pistol", heavySmg: "smg" };

function rowFor(type) {
  const name = aliases[type] ?? type;
  return Object.hasOwn(rows, name) ? rows[name] : null;
}

export function weaponTable(type) {
  return rowFor(type)?.table;
}

// undefined means a custom weapon; null means that the official row has no DV for this range.
export function standardDV(type, meters) {
  const row = rowFor(type);
  if (!row) return undefined;
  if (!Number.isFinite(meters) || meters < 0) return null;
  const band = ranges.findIndex(max => meters <= max);
  return row.values[band] ?? null;
}


export const shotCapacity = rof => Number(rof) === 2 ? 2 : 1;

// Movement is in breadth-first order, so equal scores favour fewer steps.
export function firingPosition(unit, movement, enemies, weaponType, measure, clear, cover = () => 0) {
  const type = weaponType(unit);
  if (!rowFor(type)) return;
  const threats = enemies.map(enemy => [enemy, weaponType(enemy)]);
  let best, bestScore = -Infinity, bestDV = Infinity;
  for (const pos of [unit.pos, ...movement]) {
    const shooter = { ...unit, pos, inCover: pos === unit.pos && unit.inCover };
    let attack = Infinity, exposure = 0;
    for (const [enemy, gun] of threats) {
      const meters = measure(pos, enemy.pos);
      const dv = standardDV(type, meters);
      if (dv != null && dv < attack && clear(shooter, enemy)) attack = Math.min(attack, dv + cover(shooter, enemy));
      if (!enemy.ammo || !clear(enemy, shooter)) continue;
      const incoming = standardDV(gun, meters);
      // 35 is the hardest standard shot. Count unknown tables conservatively.
      if (incoming !== null) exposure += Math.max(0, 36 - (incoming ?? 13) - cover(enemy, shooter));
    }
    if (!Number.isFinite(attack)) continue;
    const score = 36 - attack - exposure;
    if (score > bestScore || (score === bestScore && attack < bestDV)) {
      best = pos;
      bestScore = score;
      bestDV = attack;
    }
  }
  return best;
}

export function shotsAvailable(unit, aimed = false) {
  if (!unit?.ammo) return 0;
  if (unit.action) return aimed ? 1 : shotCapacity(unit.rof);
  return !aimed && shotCapacity(unit.rof) === 2 && unit.shotsLeft === 1 ? 1 : 0;
}

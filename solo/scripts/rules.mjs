// Cyberpunk RED, Livre de Règles, p. 173 imprimée (p. 177 dans le PDF).
const ranges = [6, 12, 25, 50, 100, 200, 400, 800];
const rows = {
  pistol: { table: "DV Pistol", values: [13, 15, 20, 25, 30, 30] },
  smg: { table: "DV SMG", values: [15, 13, 15, 20, 25, 25, 30] },
  shotgun: { table: "DV Shotgun (Slug)", values: [13, 15, 20, 25, 30, 35] },
  assaultRifle: { table: "DV Assault Rifle", values: [17, 16, 15, 13, 15, 20, 25, 30] },
  sniperRifle: { table: "DV Sniper Rifle", values: [30, 25, 25, 20, 15, 16, 17, 20] },
  bow: { table: "DV Bows & Crossbows", values: [15, 13, 15, 17, 20, 22] },
  grenadeLauncher: { table: "DV Grenade Launcher", values: [16, 15, 15, 17, 20, 22, 25] },
  rocketLauncher: { table: "DV Rocket Launcher", values: [17, 16, 15, 15, 20, 20, 25, 30] }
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

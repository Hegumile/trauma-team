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

export function shotsAvailable(unit, aimed = false) {
  if (!unit?.ammo) return 0;
  if (unit.action) return aimed ? 1 : shotCapacity(unit.rof);
  return !aimed && shotCapacity(unit.rof) === 2 && unit.shotsLeft === 1 ? 1 : 0;
}

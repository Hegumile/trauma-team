/**
 * Distances and DV (difficulty value) look-ups from the system's DV roll tables.
 */
import { Bridge } from "./bridge.js";
import { stripHTML } from "./constants.js";

let dvTablesCache = null;

export function clearDvCache() {
  dvTablesCache = null;
}

function getDvTables() {
  dvTablesCache ??= Bridge.SystemUtils.GetDvTables().catch((error) => {
    console.error(error);
    return [];
  });
  return dvTablesCache;
}

/** Distance in scene units (meters for CPR) between two Token placeables, elevation included. */
export function measureDistance(a, b) {
  if (!a || !b || !canvas?.ready) return null;
  if (a.scene?.id && b.scene?.id && a.scene.id !== b.scene.id) return null;
  if (a.document?.parent?.id !== b.document?.parent?.id) return null;
  let d;
  try {
    d = canvas.grid.measurePath([a.center, b.center]).distance;
  } catch (e) {
    const dx = a.center.x - b.center.x;
    const dy = a.center.y - b.center.y;
    d = (Math.hypot(dx, dy) / canvas.grid.size) * canvas.grid.distance;
  }
  const dz = (b.document.elevation ?? 0) - (a.document.elevation ?? 0);
  if (dz) d = Math.hypot(d, dz);
  return Math.round(d * 10) / 10;
}

function tableEntries(table) {
  const results = table.results?.contents ?? Array.from(table.results ?? []);
  return results
    .map((r) => {
      const raw = r.name || r.text || stripHTML(r.description);
      return { lo: Number(r.range[0]), hi: Number(r.range[1]), dv: Number.parseInt(raw, 10) };
    })
    .filter((e) => Number.isFinite(e.dv))
    .sort((x, y) => x.lo - y.lo);
}

/**
 * Find the DV for a ranged attack.
 * @returns {Promise<{dv:number|null, tableName:string|null, outOfRange?:boolean, maxRange?:number, reason?:string}>}
 */
export async function lookupDV(item, attackType, distance) {
  const { SystemUtils } = Bridge;
  const base = SystemUtils.GetWeaponDvName(item);
  if (!base) return { dv: null, tableName: null, reason: "noTable" };
  const tables = await getDvTables();
  const autofire = attackType === "autofire" && !SystemUtils.UsesStandardDv();
  const baseName = SystemUtils.GetDvBaseName(base);
  const table = SystemUtils.FindWeaponDvTable(tables, base, autofire);
  const wanted = autofire ? `${baseName} (Autofire)` : baseName;
  if (!table) return { dv: null, tableName: wanted, reason: "tableNotFound" };
  if (distance === null || distance === undefined) {
    return { dv: null, tableName: table.name, reason: "noDistance" };
  }
  const entries = tableEntries(table);
  const entry =
    entries.find((e) => distance >= e.lo && distance <= e.hi) ??
    entries.find((e) => distance <= e.hi);
  if (!entry) {
    return { dv: null, tableName: table.name, outOfRange: true, maxRange: entries.at(-1)?.hi };
  }
  return { dv: entry.dv, tableName: table.name, range: [entry.lo, entry.hi] };
}

/** Find the token placeable used by an actor on the current canvas. */
export function resolveActorToken(actor, tokenId = null) {
  if (!actor) return null;
  if (tokenId) {
    const tk = canvas?.tokens?.get(tokenId);
    if (tk) return tk;
  }
  if (actor.token?.object) return actor.token.object;
  const controlled = canvas?.tokens?.controlled?.find((tk) => tk.actor?.id === actor.id);
  if (controlled) return controlled;
  return actor.getActiveTokens?.()[0] ?? null;
}

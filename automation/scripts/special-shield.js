/**
 * House rule: "special shields" (Bouclier / Skin Weave of the table's characters).
 *
 * An equipped armor item whose name matches the `specialShieldNames` setting (and that is not a
 * regular CPR shield) is treated as a force field:
 *   - Every weapon is stopped: no damage, the shield is not even scratched.
 *   - Melee weapons go through the shield: normal damage, as if the shield wasn't there
 *     (other armor still counts).
 *   - Very heavy pistols damage the shield: it loses 1 SP per hit, the character takes nothing.
 *   - Machetes: on a hit, 50% chance to damage the shield (as above); within that, 10% chance to also
 *     deal 1d6 direct damage to the character. Otherwise the blow glances off.
 * Once the shield's SP is down to 0 it no longer protects and the normal rules apply.
 */
import { t, setting, escapeHTML } from "./constants.js";
import { postCard } from "./cards.js";

const MELEE_TYPES = new Set(["lightMelee", "medMelee", "heavyMelee", "vHeavyMelee", "unarmed", "martialArts"]);
const MACHETE_RX = /mach[eè]tt?e/i;

/** Serialisable weapon info put in the damage payload. */
export function weaponInfo(item) {
  if (!item) return null;
  const weaponType = item.system?.weaponType ?? "";
  return {
    name: item.name,
    weaponType,
    isRanged: !!item.system?.isRanged,
    isMelee: MELEE_TYPES.has(weaponType) || !item.system?.isRanged,
    isMachete: MACHETE_RX.test(item.name ?? ""),
    isVeryHeavyPistol: weaponType === "vHeavyPistol",
  };
}

function namePattern() {
  const src = String(setting("specialShieldNames") ?? "").trim();
  if (!src) return null;
  try {
    return new RegExp(src, "i");
  } catch (e) {
    return null;
  }
}

export function isSpecialShield(item, rx = namePattern()) {
  return !!rx && item?.type === "armor" && !item.system?.isShield && rx.test(item.name ?? "");
}

function maxSp(item, loc) {
  const base = Number(item.system?.[`${loc}Location`]?.sp ?? 0);
  const up = item.getTotalUpgradeValues?.(`${loc}Sp`);
  if (!up) return base;
  return up.type === "override" ? Number(up.value) : base + Number(up.value || 0);
}

function remainingSp(item, loc) {
  return maxSp(item, loc) - Number(item.system?.[`${loc}Location`]?.ablation ?? 0);
}

/** The strongest special shield covering this location that still has SP, or null. */
export function findSpecialShield(actor, location) {
  if (!setting("specialShieldEnabled")) return null;
  const rx = namePattern();
  if (!rx) return null;
  const loc = location === "head" ? "head" : "body";
  const shields = (actor.getEquippedArmors?.(loc) ?? []).filter((a) => isSpecialShield(a, rx) && remainingSp(a, loc) > 0);
  shields.sort((a, b) => remainingSp(b, loc) - remainingSp(a, loc));
  return shields[0] ?? null;
}

/** Take `amount` off the shield's SP (it is one pool: head and body go down together). */
async function damageShield(shield, amount) {
  const update = {};
  for (const loc of ["body", "head"]) {
    const sp = maxSp(shield, loc);
    if (sp <= 0) continue;
    const abl = Number(shield.system[`${loc}Location`].ablation ?? 0);
    update[`system.${loc}Location.ablation`] = Math.min(abl + amount, sp);
  }
  await shield.update(update);
}

async function rollD(formula) {
  const r = await new Roll(formula).evaluate();
  return r.total;
}

/**
 * Apply the damage with the special-shield rule (GM side).
 * @param {Function} applyNormally - () => Promise, the regular damage application
 * @returns {Promise<{handled: boolean, absorbed: boolean}>}
 */
export async function applyWithSpecialShield(actor, tokenDoc, payload, location, applyNormally) {
  const weapon = payload.weapon;
  const shield = weapon ? findSpecialShield(actor, location) : null;
  if (!shield) {
    await applyNormally();
    return { handled: false, absorbed: false };
  }

  const loc = location === "head" ? "head" : "body";
  // A hit that "damages the shield" only wears 1 point off it, whatever the damage roll.
  const amount = 1;
  const target = escapeHTML(tokenDoc?.name ?? actor.name);
  const shieldName = escapeHTML(shield.name);
  const lines = [];
  let absorbed = true;
  let icon = "fa-shield-halved";

  if (weapon.isMachete) {
    const roll1 = await rollD("1d100");
    if (roll1 <= 50) {
      await damageShield(shield, amount);
      lines.push(t("specialShield.macheteShield", { roll: roll1, amount }));
      const roll2 = await rollD("1d100");
      if (roll2 <= 10) {
        const direct = await rollD("1d6");
        const hp = Number(actor.system.derivedStats.hp.value ?? 0);
        await actor.update({ "system.derivedStats.hp.value": hp - direct });
        lines.push(t("specialShield.macheteDirect", { roll: roll2, direct }));
        icon = "fa-droplet";
      } else {
        lines.push(t("specialShield.macheteNoDirect", { roll: roll2 }));
      }
    } else {
      lines.push(t("specialShield.macheteGlance", { roll: roll1 }));
    }
  } else if (weapon.isMelee) {
    // Through the shield: normal damage, ignoring every special shield (other armor still counts).
    const rx = namePattern();
    const orig = actor.getEquippedArmors;
    actor.getEquippedArmors = (l) => orig.call(actor, l).filter((a) => !isSpecialShield(a, rx));
    try {
      await applyNormally();
    } finally {
      delete actor.getEquippedArmors;
      if (actor.getEquippedArmors !== orig) actor.getEquippedArmors = orig;
    }
    absorbed = false;
    icon = "fa-khanda";
    lines.push(t("specialShield.meleeThrough"));
  } else if (weapon.isVeryHeavyPistol) {
    await damageShield(shield, amount);
    lines.push(t("specialShield.vHeavyPistol", { amount }));
  } else {
    lines.push(t("specialShield.blocked"));
  }

  const left = remainingSp(shield, loc);
  const max = maxSp(shield, loc);
  const status = left <= 0 ? t("specialShield.broken") : t("specialShield.remaining", { left, max });
  await postCard(
    `<div class="cca-card cca-note${left <= 0 ? " cca-danger" : ""}">
      <i class="fa-solid ${icon}"></i> <b>${t("specialShield.title", { target, shield: shieldName })}</b>
      <br><small>${escapeHTML(weapon.name)}</small>
      <ul class="cca-shield-lines">${lines.map((l) => `<li>${l}</li>`).join("")}</ul>
      <small>${status}</small>
    </div>`,
    { type: "note" }
  );
  return { handled: true, absorbed };
}

/**
 * Defense: choose the means of defense (DV, dodge, manual DV, auto hit/miss) and resolve it.
 * Runs on the client of whoever decides (GM, target owner, or the attacker in auto mode).
 */
import { t, setting, escapeHTML, fromUuidSyncSafe } from "./constants.js";
import { Bridge } from "./bridge.js";
import { formToObject } from "./targeting.js";

export function getDefenseStats(actor) {
  const stat = (k) => {
    try {
      return actor.getStat?.(k) ?? Number(actor.system?.stats?.[k]?.value ?? 0);
    } catch (e) {
      return 0;
    }
  };
  const skill = (n) => {
    try {
      return actor.getSkillLevel?.(n) ?? 0;
    } catch (e) {
      return 0;
    }
  };
  const hasStats = !!actor.system?.stats;
  return {
    hasStats,
    ref: hasStats ? stat("ref") : 0,
    dex: hasStats ? stat("dex") : 0,
    will: hasStats ? stat("will") : 0,
    evasion: skill("Evasion"),
    concentration: skill("Concentration"),
  };
}

/** Can this defender dodge this attack? */
export function canDodge(payload) {
  if (!payload.defStats.hasStats) return false;
  if (!payload.isRanged) return true;
  return setting("allowRangedDodge") && payload.defStats.ref >= 8;
}

/* -------------------------------------------- */
/*  Parry (house rule): melee weapon vs melee weapon */
/* -------------------------------------------- */

const UNARMED_TYPES = new Set(["unarmed", "martialArts"]);

/** Melee weapons the defender holds and can parry with (equipped weapons, installed cyberweapons). */
export function parryWeapons(actor) {
  if (!actor?.items || !actor.system?.stats) return [];
  return actor.items.filter((i) => {
    const s = i.system ?? {};
    if (s.isRanged || UNARMED_TYPES.has(s.weaponType)) return false;
    if (i.type === "weapon") return s.equipped === "equipped";
    if (i.type === "cyberware") return !!s.isWeapon && !!s.isInstalledInActor;
    return false;
  });
}

/** Parry is offered against a melee attack made with a weapon (not fists / martial arts). */
export function attackCanBeParried(payload) {
  return !payload.isRanged && !UNARMED_TYPES.has(payload.weaponType ?? "");
}

function skillLabel(name) {
  const key = `CPR.global.itemType.skill.${String(name ?? "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .split(" ")
    .map((w, i) => (i ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()))
    .join("")}`;
  return game.i18n.has?.(key) ? game.i18n.localize(key) : name;
}

function parryInfo(actor, weapon) {
  const skill = weapon.system?.weaponSkill || "Melee Weapon";
  let level = 0;
  try {
    level = actor.getSkillLevel?.(skill) ?? 0;
  } catch (e) {
    level = 0;
  }
  return { weapon, skill, level, avg: getDefenseStats(actor).dex + level + 5.5 };
}

/** Default choice used by "auto" mode and as dialog pre-selection. */
export function autoChoice(payload, actor = null) {
  const dodgeAvg = payload.defStats.dex + payload.defStats.evasion + 5.5;
  if (!payload.isRanged) {
    if (!payload.defStats.hasStats) return { mode: "manual", manualDv: 8, mod: 0 };
    if (actor && attackCanBeParried(payload)) {
      const best = parryWeapons(actor)
        .map((w) => parryInfo(actor, w))
        .sort((a, b) => b.avg - a.avg)[0];
      if (best && best.avg > dodgeAvg) return { mode: "parry", parryWeaponId: best.weapon.id, mod: 0 };
    }
    return { mode: "dodge", mod: 0 };
  }
  if (payload.dv === null) {
    if (payload.outOfRange) return { mode: "autoMiss", mod: 0 };
    if (canDodge(payload)) return { mode: "dodge", mod: 0 };
    return { mode: "manual", manualDv: 15, mod: 0 };
  }
  if (canDodge(payload) && dodgeAvg > payload.dv) return { mode: "dodge", mod: 0 };
  return { mode: "dv", mod: 0 };
}

async function defenseDialog(payload, actor) {
  const def = autoChoice(payload, actor);
  const s = payload.defStats;
  const dodgeOk = canDodge(payload);
  const parries = attackCanBeParried(payload) ? parryWeapons(actor).map((w) => parryInfo(actor, w)) : [];
  let parryHtml = "";
  if (parries.length) {
    const selected = def.parryWeaponId ?? parries.sort((a, b) => b.avg - a.avg)[0].weapon.id;
    const options = parries
      .map(
        (p) =>
          `<option value="${p.weapon.id}" ${p.weapon.id === selected ? "selected" : ""}>${escapeHTML(p.weapon.name)} — ${escapeHTML(
            skillLabel(p.skill)
          )} ${p.level}</option>`
      )
      .join("");
    parryHtml = `
    <label class="cca-radio">
      <input type="radio" name="mode" value="parry" ${def.mode === "parry" ? "checked" : ""}>
      ${t("defense.optParry", { dex: s.dex })}
      <select name="parryWeaponId">${options}</select>
    </label>`;
  } else if (!payload.isRanged && attackCanBeParried(payload) && s.hasStats) {
    parryHtml = `<label class="cca-radio cca-disabled"><input type="radio" disabled> ${t("defense.parryNone")}</label>`;
  }
  const radio = (mode, label, enabled = true) => `
    <label class="cca-radio ${enabled ? "" : "cca-disabled"}">
      <input type="radio" name="mode" value="${mode}" ${def.mode === mode ? "checked" : ""} ${enabled ? "" : "disabled"}>
      ${label}
    </label>`;

  let dvLabel;
  if (payload.dv !== null) dvLabel = t("defense.optDv", { dv: payload.dv, table: escapeHTML(payload.dvTableName ?? "") });
  else if (payload.outOfRange) dvLabel = t("defense.optDvOutOfRange", { max: payload.maxRange ?? "?" });
  else dvLabel = t("defense.optDvUnavailable");

  const dodgeLabel = t("defense.optDodge", { dex: s.dex, evasion: s.evasion }) +
    (payload.isRanged && !dodgeOk ? ` <em>(${t("defense.dodgeNeedsRef", { ref: s.ref })})</em>` : "");

  const distTxt = payload.distance !== null ? `${payload.distance} m` : "—";
  const typeTxt = t(`attackType.${payload.attackType}`);
  const locTxt = payload.attackType === "aimed" ? ` — ${t(`location.${payload.location}`)}` : "";

  const content = `
  <div class="cca-defense-form">
    <p class="cca-defense-head">
      <b>${escapeHTML(payload.attackerName)}</b> ${t("defense.attacks")} <b>${escapeHTML(payload.targetName)}</b><br>
      <i>${escapeHTML(payload.weaponName)}</i> · ${typeTxt}${locTxt} · ${payload.isRanged ? t("defense.ranged") : t("defense.melee")}
    </p>
    <div class="cca-defense-attack">
      ${t("defense.attackRoll")} <span class="cca-big">${payload.attackTotal}</span>
      <small>(${t("defense.die")} ${payload.attackInitial}${payload.attackCritSuccess ? " · " + t("defense.critSuccess") : ""}${payload.attackCritFail ? " · " + t("defense.critFail") : ""})</small>
      <br><small>${t("defense.distance")} : ${distTxt}${payload.meleeOutOfReach ? ` · <b>${t("defense.meleeOutOfReach")}</b>` : ""}</small>
    </div>
    <fieldset>
      <legend>${t("defense.choose")}</legend>
      ${payload.isRanged ? radio("dv", dvLabel, payload.dv !== null) : ""}
      ${radio("dodge", dodgeLabel, s.hasStats)}
      ${parryHtml}
      <label class="cca-radio">
        <input type="radio" name="mode" value="manual" ${def.mode === "manual" ? "checked" : ""}>
        ${t("defense.optManual")} <input type="number" name="manualDv" value="${def.manualDv ?? payload.dv ?? 13}" class="cca-small-input">
      </label>
      ${radio("autoHit", t("defense.optAutoHit"))}
      ${radio("autoMiss", t("defense.optAutoMiss"))}
    </fieldset>
    <div class="cca-row">
      <label>${t("defense.modifier")} <input type="number" name="mod" value="0" class="cca-small-input"></label>
      <label><input type="checkbox" name="showDialog"> ${t("defense.openRollDialog")}</label>
    </div>
    <div class="cca-row">
      <label><input type="checkbox" name="extraD10"> <i class="fa-solid fa-dice-d10"></i> ${t("defense.extraD10")}</label>
    </div>
  </div>`;

  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: t("defense.title", { name: payload.targetName }), icon: "fa-solid fa-shield-halved" },
    position: { width: 500 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "ok",
        label: t("defense.validate"),
        icon: "fa-solid fa-check",
        default: true,
        callback: (event, button) => formToObject(button.form),
      },
    ],
  });
  if (!res) return null;
  return {
    mode: res.mode ?? def.mode,
    manualDv: Number(res.manualDv ?? 13),
    parryWeaponId: res.parryWeaponId ?? def.parryWeaponId ?? null,
    mod: Number(res.mod ?? 0),
    showDialog: !!res.showDialog,
    extraD10: !!res.extraD10,
  };
}

/** Optional extra 1d10 added to the defense value (rolled visibly in chat). */
async function addExtraD10(result, actor, tokenDoc) {
  if (!result || typeof result.value !== "number") return result;
  const roll = await new Roll("1d10").evaluate();
  try {
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor, token: tokenDoc }),
      flavor: t("defense.extraD10"),
    });
  } catch (e) {
    console.warn(e);
  }
  const before = result.value;
  result.value = before + roll.total;
  result.extraD10 = roll.total;
  result.label = `${result.label} ${t("defense.extraD10Res", { die: roll.total, total: result.value })}`;
  return result;
}

/**
 * Roll a skill check for an actor with the system's own skill roll (mods, wound penalties, AEs...).
 * Posts the system roll card. Returns null if the dialog was cancelled.
 */
export async function rollActorSkill(actor, tokenDoc, skillName, statKey, { mod = 0, modLabel = "", showDialog = false } = {}) {
  const { CPRSkillRoll } = Bridge.rolls;
  const skillItem = actor.itemTypes?.skill?.find((s) => s.name === skillName) ?? null;
  let roll;
  if (skillItem) {
    roll = skillItem.createRoll("skill", actor);
  } else {
    const statLabel = game.i18n.localize(`CPR.global.stats.${statKey}`);
    roll = new CPRSkillRoll(statLabel, actor.getStat?.(statKey) ?? 0, skillName, 0);
  }
  if (mod) roll.addMod([{ value: mod, source: modLabel || t("defense.modifier") }]);
  const go = await roll.handleRollDialog({ ctrlKey: !showDialog, metaKey: false, type: "cca" }, actor, skillItem);
  if (!go) return null;
  if (skillItem) roll = await skillItem.confirmRoll(roll);
  await roll.roll();

  if (Number.isInteger(roll.luck) && roll.luck > 0 && actor.isOwner) {
    const luck = actor.system.stats.luck.value;
    await actor.update({ "system.stats.luck.value": Math.max(luck - roll.luck, 0) });
  }

  roll.entityData = { actor: actor.id, token: tokenDoc?.id ?? null };
  roll._ccaSkip = true;
  await Bridge.renderRollCard(roll);
  return {
    total: roll.resultTotal,
    initial: roll.initialRoll,
    critSuccess: roll.wasCritSuccess(),
    critFail: roll.wasCritFail(),
  };
}

async function executeDefense(choice, payload, actor, tokenDoc) {
  switch (choice.mode) {
    case "dv":
      if (payload.dv === null) break;
      return {
        mode: "dv",
        value: payload.dv + (choice.mod || 0),
        label: t("defense.resDv", { dv: payload.dv + (choice.mod || 0), table: payload.dvTableName ?? "" }),
      };
    case "dodge": {
      const r = await rollActorSkill(actor, tokenDoc, "Evasion", "dex", {
        mod: choice.mod,
        modLabel: t("defense.modifier"),
        showDialog: choice.showDialog,
      });
      if (!r) break;
      return { mode: "dodge", value: r.total, label: t("defense.resDodge", { total: r.total }), roll: r };
    }
    case "parry": {
      const weapon = parryWeapons(actor).find((w) => w.id === choice.parryWeaponId) ?? parryWeapons(actor)[0];
      if (!weapon || !attackCanBeParried(payload)) break;
      const info = parryInfo(actor, weapon);
      const r = await rollActorSkill(actor, tokenDoc, info.skill, "dex", {
        mod: choice.mod,
        modLabel: t("defense.modifier"),
        showDialog: choice.showDialog,
      });
      if (!r) break;
      return {
        mode: "parry",
        value: r.total,
        weaponName: weapon.name,
        label: t("defense.resParry", { weapon: weapon.name, total: r.total }),
        roll: r,
      };
    }
    case "manual":
      return {
        mode: "manual",
        value: (choice.manualDv || 0) + (choice.mod || 0),
        label: t("defense.resManual", { dv: (choice.manualDv || 0) + (choice.mod || 0) }),
      };
    case "autoHit":
      return { mode: "autoHit", forceResult: "hit", label: t("defense.resAutoHit") };
    case "autoMiss":
      return {
        mode: "autoMiss",
        forceResult: "miss",
        label: payload.outOfRange ? t("defense.resOutOfRange") : t("defense.resAutoMiss"),
      };
    default:
  }
  // Fallback (cancelled roll or unavailable option): range DV if known, otherwise no defense.
  if (payload.dv !== null && choice.mode !== "dv") {
    return executeDefense({ mode: "dv", mod: choice.mod }, payload, actor, tokenDoc);
  }
  return { mode: "autoHit", forceResult: "hit", label: t("defense.resNoDefense") };
}

/** Socket handler: decide & resolve the defense. */
export async function handleDefense(payload) {
  const tokenDoc = fromUuidSyncSafe(payload.targetTokenUuid);
  const actor = tokenDoc?.actor;
  if (!actor) throw new Error("Target actor not found");
  let choice = null;
  if (!payload.forceAuto) choice = await defenseDialog(payload, actor);
  if (!choice) choice = autoChoice(payload, actor);
  const result = await executeDefense(choice, payload, actor, tokenDoc);
  return choice.extraD10 ? addExtraD10(result, actor, tokenDoc) : result;
}

/** Socket handler: concentration check against suppressive fire. */
export async function handleConcentration(payload) {
  const tokenDoc = fromUuidSyncSafe(payload.targetTokenUuid);
  const actor = tokenDoc?.actor;
  if (!actor) throw new Error("Target actor not found");
  if (!actor.system?.stats) return { total: null, success: true, label: t("suppressive.immune") };
  const r = await rollActorSkill(actor, tokenDoc, "Concentration", "will", {});
  if (!r) return { total: null, success: false, label: t("suppressive.cancelled") };
  return { total: r.total, success: r.total > payload.attackTotal };
}

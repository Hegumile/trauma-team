/**
 * Damage: roll with the system's damage roll, apply with the system's _applyDamage,
 * then handle critical injuries, aimed-shot effects and mortal wounds.
 */
import { SYSTEM_ID, t, setting, escapeHTML, fromUuidSyncSafe, stripHTML } from "./constants.js";
import { Bridge } from "./bridge.js";
import { request, activeGM } from "./socket.js";
import { postCard } from "./cards.js";
import { applyWithSpecialShield } from "./special-shield.js";
import { prepareDamage, addMarginDice } from "./margin.mjs";

/**
 * Roll damage for a hit (attacker's client). Posts the system's damage card.
 * @returns {Promise<object|null>} serialisable damage data, or null if cancelled
 */
export async function rollDamage({
  actor, item, attackType, location, margin, resolvedMargin = margin, dvMargin = 0,
  skillRank, attackerTokenId, targetTokens = [],
}) {
  const damageOptions = { attackType, useWeaponDamage: false };
  Hooks.callAll("cprCombatAutomation.configureDamage", damageOptions);
  const { useWeaponDamage } = damageOptions;
  const autofireDamage = attackType === "autofire" && !useWeaponDamage;
  const damageType = attackType === "aimed" ? "aimed" : autofireDamage ? "autofire" : "damage";
  let dmg = item.createRoll("damage", actor, { damageType, ignoreForcedAutofire: useWeaponDamage });
  if (!dmg) return null;
  if (attackType === "aimed") {
    dmg.isAimed = true;
    dmg.location = location || "head";
  }
  if (autofireDamage) {
    dmg.autofireMultiplier = Math.max(1, margin || 1);
  }
  prepareDamage({
    roll: dmg, attackType, margin: resolvedMargin, dvMargin, skillRank, useWeaponDamage,
  });
  const showDialog = setting("showDamageDialog");
  const go = await dmg.handleRollDialog({ ctrlKey: !showDialog, metaKey: false, type: "cca" }, actor, item);
  if (!go) return null;
  dmg = await item.confirmRoll(dmg);
  addMarginDice(dmg, resolvedMargin);
  await dmg.roll();

  dmg.entityData = {
    actor: actor.id,
    token: attackerTokenId ?? null,
    item: item.id,
    tokens: targetTokens.filter(Boolean),
  };
  dmg._ccaSkip = true;
  await Bridge.renderRollCard(dmg);

  const extra = dmg.rollCardExtraArgs ?? {};
  const isCritical = dmg.wasCritical();
  return {
    total: Number(dmg.resultTotal) || 0,
    bonus: isCritical ? Number(dmg.bonusDamage) || 5 : 0,
    isCritical,
    location: dmg.isAimed ? dmg.location : "body",
    ablation: Number.isFinite(Number(extra.ablationValue)) ? Number(extra.ablationValue) : 1,
    ammoVariety: extra.ammoVariety ?? "",
    ammoType: extra.ammoType ?? "",
    ignoreArmorPercent: Number(extra.ignoreArmorPercent) || 0,
    ignoreBelowSP: Number(extra.ignoreBelowSP) || 0,
    lethal: extra.ammoType !== "rubber",
    autofireMultiplier: dmg.isAutofire ? Math.min(dmg.autofireMultiplier, dmg.autofireMultiplierMax) : null,
  };
}

/**
 * Send the damage to whoever can apply it (GM preferred).
 * @returns {Promise<object|null>}
 */
export async function requestApplyDamage(payload) {
  const mode = setting("applyDamageMode");
  if (mode === "off") return null;
  if (mode === "confirm") {
    await postPendingDamageCard(payload);
    return { pending: true };
  }
  const gm = activeGM();
  const tokenDoc = fromUuidSyncSafe(payload.targetTokenUuid);
  if (gm) {
    try {
      return await request(gm.id, "applyDamage", payload, 60000);
    } catch (err) {
      console.error(err);
      ui.notifications.error(t("damage.applyFailed"));
      await postPendingDamageCard(payload);
      return null;
    }
  }
  if (tokenDoc?.actor?.isOwner) return handleApplyDamage(payload);
  ui.notifications.warn(t("damage.noGM"));
  await postPendingDamageCard(payload);
  return null;
}

async function postPendingDamageCard(payload) {
  const tokenDoc = fromUuidSyncSafe(payload.targetTokenUuid);
  const d = payload.damage;
  const content = `
    <div class="cca-card cca-pending">
      <header class="cca-title"><i class="fa-solid fa-hourglass-half"></i> ${t("damage.pendingTitle")}</header>
      <p>${t("damage.pendingText", {
        target: escapeHTML(tokenDoc?.name ?? "?"),
        total: d.total,
        bonus: d.bonus,
        loc: t(`location.${d.location}`),
      })}</p>
      <button type="button" class="cca-btn" data-cca-action="applyPending">
        <i class="fa-solid fa-bolt"></i> ${t("damage.applyNow")}
      </button>
    </div>`;
  await postCard(content, { type: "pendingDamage", payload }, { gmOnly: true });
}

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/** Socket handler (GM): apply damage to the target actor and handle consequences. */
export async function handleApplyDamage(payload) {
  const tokenDoc = fromUuidSyncSafe(payload.targetTokenUuid);
  const actor = tokenDoc?.actor;
  if (!actor) throw new Error("Target actor not found");
  if (typeof actor._applyDamage !== "function") throw new Error("Actor cannot take damage");
  const d = payload.damage;
  const applyLocation = d.location === "head" ? "head" : "body";
  const formData = { damageReductionRole: true, damageReductionAE: true, useShield: true, brainDamageReduction: true };
  const args = [d.total, d.bonus, applyLocation, d.ablation, d.ammoVariety, d.ignoreArmorPercent, d.ignoreBelowSP, d.lethal, formData];

  // Actors without hit points (e.g. Black ICE / demons): let the system do what it can.
  if (!actor.system.derivedStats?.hp) {
    await actor._applyDamage(...args);
    Hooks.callAll("cprCombatAutomation.damageApplied", {
      actor, tokenDoc, damage: d, attackType: payload.attackType,
      hpBefore: null, hpAfter: null, hpLoss: null, blockedByShield: false, mortallyWounded: false,
    });
    return { hpBefore: null, hpAfter: null, hpLoss: null, notes: [] };
  }

  const shieldHp = () =>
    (actor.getEquippedArmors?.("shield") ?? []).reduce((sum, s) => sum + Number(s.system.shieldHitPoints?.value ?? 0), 0);
  const shieldBefore = shieldHp();
  const hpBefore = Number(actor.system.derivedStats.hp.value ?? 0);

  // House rule: special shields (Bouclier / Skin Weave) may stop, absorb or let the hit through.
  const special = await applyWithSpecialShield(actor, tokenDoc, payload, applyLocation, () => actor._applyDamage(...args));

  const hpAfter = Number(actor.system.derivedStats.hp.value ?? 0);
  const hpLoss = hpBefore - hpAfter;
  // The shield took the hit and the character was untouched: no injury, no aimed-shot effect.
  const blockedByShield = special.absorbed || (hpLoss === 0 && shieldHp() < shieldBefore);
  const penetrated = hpLoss > d.bonus;
  const notes = [];

  /** Public hook for FX modules (runs where the damage is applied, normally the GM). */
  Hooks.callAll("cprCombatAutomation.damageApplied", {
    actor,
    tokenDoc,
    damage: d,
    attackType: payload.attackType,
    hpBefore,
    hpAfter,
    hpLoss,
    blockedByShield,
    mortallyWounded: hpAfter <= 0 && hpBefore > 0,
  });

  if (blockedByShield && special.handled) {
    // The special-shield card already explains what happened.
  } else if (blockedByShield) {
    await postCard(
      `<div class="cca-card cca-note"><i class="fa-solid fa-shield"></i> ${t("damage.blockedByShield", {
        target: escapeHTML(tokenDoc.name),
      })}</div>`,
      { type: "note" }
    );
  } else if (d.isCritical && setting("autoCriticalInjury")) {
    const inj = await rollCriticalInjury(actor, tokenDoc, applyLocation, {
      reason: t("crit.reasonCritical"),
    });
    if (inj) notes.push(inj);
  }

  if (!blockedByShield && setting("aimedShotEffects") && payload.attackType === "aimed" && penetrated) {
    if (d.location === "leg") {
      const inj = await rollCriticalInjury(actor, tokenDoc, "body", { forceRoll: 8, reason: t("crit.reasonLeg") });
      if (inj) notes.push(inj);
    } else if (d.location === "heldItem") {
      await postCard(
        `<div class="cca-card cca-note"><i class="fa-solid fa-hand"></i> ${t("aimed.heldItemDropped", {
          target: escapeHTML(tokenDoc.name),
        })}</div>`,
        { type: "note" }
      );
    }
  }

  if (hpAfter <= 0 && hpBefore > 0) {
    await handleMortallyWounded(actor, tokenDoc);
  } else if (hpAfter <= 0 && hpBefore <= 0 && hpLoss > 0) {
    await postCard(
      `<div class="cca-card cca-note cca-danger"><i class="fa-solid fa-skull"></i> ${t("damage.hitWhileMortal", {
        target: escapeHTML(tokenDoc.name),
      })}</div>`,
      { type: "note" }
    );
  }

  return { hpBefore, hpAfter, hpLoss, notes };
}

async function handleMortallyWounded(actor, tokenDoc) {
  await postCard(
    `<div class="cca-card cca-note cca-danger"><i class="fa-solid fa-heart-crack"></i> ${t("damage.mortallyWounded", {
      target: escapeHTML(tokenDoc.name),
    })}</div>`,
    { type: "note" }
  );
  const status = setting("defeatedStatus");
  if (status !== "none" && !actor.hasPlayerOwner && typeof actor.toggleStatusEffect === "function") {
    try {
      await actor.toggleStatusEffect(status, { active: true, overlay: status === "dead" });
    } catch (e) {
      console.warn(e);
    }
  }
}

/* -------------------------------------------- */
/*  Critical injuries                           */
/* -------------------------------------------- */

const HEAD_RX = /head|t[êe]te|kopf|cabe[çz]a|testa|g[łl]owa|hlava|頭|头|голов/i;

async function getInjuryTable(location) {
  const packId = game.settings.get(SYSTEM_ID, "criticalInjuryRollTableCompendium");
  const pack = game.packs.get(packId);
  if (!pack) return null;
  const tables = await pack.getDocuments();
  const head = tables.filter((tb) => HEAD_RX.test(tb.name));
  const body = tables.filter((tb) => !HEAD_RX.test(tb.name));
  if (location === "head") return head[0] ?? null;
  return body.find((tb) => /body|corps|k[öo]rper|cuerpo|corpo|ciało|tělo/i.test(tb.name)) ?? body[0] ?? null;
}

function resultName(r) {
  return r.name || r.text || stripHTML(r.description);
}

async function findInjuryDocument(table, result) {
  const name = resultName(result);
  if (result.documentUuid) {
    try {
      const doc = await fromUuid(result.documentUuid);
      if (doc) return doc;
    } catch (e) {
      /* ignore */
    }
  }
  const byLabel = game.packs.find((p) => p.metadata.type === "Item" && p.metadata.label === table.name);
  if (byLabel) {
    const entry = byLabel.index.find((i) => i.name === name);
    if (entry) return byLabel.getDocument(entry._id);
  }
  for (const pack of game.packs.filter((p) => p.metadata.type === "Item")) {
    const entry = pack.index.find((i) => i.name === name && (!i.type || i.type === "criticalInjury"));
    if (entry) {
      const doc = await pack.getDocument(entry._id);
      if (doc?.type === "criticalInjury") return doc;
    }
  }
  return game.items.find((i) => i.type === "criticalInjury" && i.name === name) ?? null;
}

/**
 * Roll (or force) a critical injury on the target and add it to the actor.
 * @param {object} opts.forceRoll - force a specific table result (e.g. 8 = Broken Leg on the body table)
 */
export async function rollCriticalInjury(actor, tokenDoc, location, { forceRoll = null, reason = "" } = {}) {
  const table = await getInjuryTable(location);
  if (!table) {
    ui.notifications.warn(t("crit.noTable"));
    return null;
  }
  const dupeSetting = game.settings.get(SYSTEM_ID, "preventDuplicateCriticalInjuries");
  const owned = new Set(actor.itemTypes.criticalInjury.map((i) => i.name));
  const results = table.results?.contents ?? Array.from(table.results);

  let result = null;
  let rollTotal = forceRoll;
  if (forceRoll !== null) {
    result = results.find((r) => forceRoll >= r.range[0] && forceRoll <= r.range[1]) ?? null;
  } else {
    const allOwned = results.every((r) => owned.has(resultName(r)));
    for (let i = 0; i < 50; i += 1) {
      const draw = await table.roll();
      result = draw.results?.[0] ?? null;
      rollTotal = draw.roll?.total ?? null;
      if (!result) break;
      if (dupeSetting === "reroll" && !allOwned && owned.has(resultName(result))) continue;
      break;
    }
  }
  if (!result) return null;

  const injuryName = resultName(result);
  if (owned.has(injuryName) && dupeSetting === "warn") {
    ui.notifications.warn(game.i18n.localize("CPR.messages.criticalInjuryDuplicateWarning"));
  }
  const injury = await findInjuryDocument(table, result);
  let created = null;
  if (injury) {
    const data = injury.toObject();
    delete data._id;
    [created] = await actor.createEmbeddedDocuments("Item", [data]);
  } else {
    ui.notifications.warn(t("crit.notFound", { name: injuryName }));
  }

  const img = created?.img ?? injury?.img ?? "icons/svg/blood.svg";
  const desc = injury?.system?.description?.value ?? "";
  await postCard(
    `<div class="cca-card cca-crit">
      <header class="cca-title"><i class="fa-solid fa-droplet"></i> ${t("crit.title")}</header>
      <div class="cca-crit-body">
        <img src="${escapeHTML(img)}" alt="">
        <div>
          <b>${escapeHTML(tokenDoc?.name ?? actor.name)}</b> — <span class="cca-crit-name">${escapeHTML(injuryName)}</span><br>
          <small>${escapeHTML(table.name)}${rollTotal !== null ? ` · ${t("crit.roll")} ${rollTotal}` : ""}${reason ? ` · ${escapeHTML(reason)}` : ""}</small>
        </div>
      </div>
      ${desc ? `<details class="cca-crit-desc"><summary>${t("crit.details")}</summary>${desc}</details>` : ""}
    </div>`,
    { type: "crit" }
  );
  return injuryName;
}

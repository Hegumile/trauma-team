/**
 * The attack workflow:
 *   weapon click -> target designation -> system attack roll -> defense (GM proposal)
 *   -> hit/miss -> system damage roll -> damage application (GM) -> criticals / effects.
 */
import { t, setting, escapeHTML, fromUuidSyncSafe, warn } from "./constants.js";
import { Bridge } from "./bridge.js";
import { request, activeGM } from "./socket.js";
import { measureDistance, lookupDV, resolveActorToken } from "./geometry.js";
import { pickTargets, setUserTargets } from "./targeting.js";
import { getDefenseStats, handleDefense, handleConcentration } from "./defense.js";
import { rollDamage, requestApplyDamage, handleApplyDamage } from "./damage.js";
import { postCard, registerCardAction, markMessage } from "./cards.js";
import { weaponInfo } from "./special-shield.js";
import { isExplosive, pickImpact, resolveExplosive, explosiveDamage } from "./explosive.js";

export function attackTypeOf(roll) {
  const R = Bridge.rolls;
  if (roll instanceof R.CPRAimedAttackRoll) return "aimed";
  if (roll instanceof R.CPRAutofireRoll) return "autofire";
  if (roll instanceof R.CPRSuppressiveFireRoll) return "suppressive";
  return "attack";
}

/* -------------------------------------------- */
/*  Step 1: before the attack roll (targeting)  */
/* -------------------------------------------- */

/**
 * Called from the patched handleRollDialog, before the system's roll dialog.
 * @returns {Promise<boolean>} false to abort the attack
 */
export async function prepareAttack(roll, actor, item) {
  const attackType = attackTypeOf(roll);
  const attackerToken = resolveActorToken(actor);
  let targets = Array.from(game.user.targets);
  let impact = null;

  // Grenades & rockets: aim at a square, not at a person.
  if (item && isExplosive(item) && attackType !== "suppressive") {
    if (canvas?.ready && (targets.length || setting("promptTarget"))) {
      const res = await pickImpact({ attackerToken, item, presetTargets: targets });
      if (res === null) return false;
      if (res !== "none") impact = res;
    }
    roll._cca = {
      prepared: true,
      actorUuid: actor.uuid,
      itemId: item.id,
      attackerTokenUuid: attackerToken?.document?.uuid ?? null,
      targetUuids: [],
      impact,
      explosive: true,
    };
    return true;
  }

  if (!targets.length && setting("promptTarget") && canvas?.ready) {
    const multiple = attackType === "suppressive";
    const picked = await pickTargets({ attackerToken, item, attackType, multiple });
    if (picked === null) return false;
    if (picked !== "none") {
      targets = picked;
      setUserTargets(picked);
    }
  }

  roll._cca = {
    prepared: true,
    actorUuid: actor.uuid,
    itemId: item?.id ?? null,
    attackerTokenUuid: attackerToken?.document?.uuid ?? null,
    targetUuids: targets.map((tk) => tk.document.uuid),
  };
  return true;
}

/* -------------------------------------------- */
/*  Step 2: after the attack card is posted     */
/* -------------------------------------------- */

function resolveActorFromEntity(ed) {
  if (ed?.token) {
    const tk = canvas?.tokens?.get(ed.token);
    if (tk?.actor) return tk.actor;
    const ta = game.actors.tokens?.[ed.token];
    if (ta) return ta;
  }
  return ed?.actor ? game.actors.get(ed.actor) : null;
}

export async function runAttackWorkflow(roll) {
  const ed = roll.entityData ?? {};
  const cca = roll._cca ?? {};
  const actor = fromUuidSyncSafe(cca.actorUuid) ?? resolveActorFromEntity(ed);
  const item = actor?.items?.get(cca.itemId ?? ed.item);
  if (!actor || !item) return;

  const attackerToken = fromUuidSyncSafe(cca.attackerTokenUuid)?.object ?? resolveActorToken(actor, ed.token);
  const attackType = attackTypeOf(roll);
  const baseCtx = {
    actor,
    item,
    attackerToken,
    attackerTokenId: attackerToken?.id ?? ed.token ?? null,
    attackType,
    isRanged: !!item.system.isRanged,
    location: roll.location ?? "body",
    attackTotal: Number(roll.resultTotal),
    skillRank: Number(roll.skillValue),
    attackInitial: Number(roll.initialRoll),
    attackCritSuccess: !!roll.wasCritSuccess?.(),
    attackCritFail: !!roll.wasCritFail?.(),
  };

  // Explosives: area attack on a square.
  if (attackType !== "suppressive" && (cca.explosive || isExplosive(item))) {
    let impact = cca.impact ?? null;
    if (!impact && !cca.prepared && canvas?.ready) {
      const preset = Array.isArray(ed.tokens) && ed.tokens.length ? ed.tokens : Array.from(game.user.targets);
      if (preset.length || setting("promptTarget")) {
        const res = await pickImpact({ attackerToken, item, presetTargets: preset });
        if (res && res !== "none") impact = res;
      }
    }
    if (!impact) return;
    try {
      await resolveExplosive(baseCtx, impact);
    } catch (err) {
      console.error(err);
      ui.notifications.error(t("errors.workflow", { name: item.name }));
    }
    return;
  }

  let targetDocs = (cca.targetUuids ?? []).map((u) => fromUuidSyncSafe(u)).filter(Boolean);
  if (!targetDocs.length && Array.isArray(ed.tokens)) targetDocs = ed.tokens.map((tk) => tk.document ?? tk).filter(Boolean);
  if (!targetDocs.length && !cca.prepared) targetDocs = Array.from(game.user.targets).map((tk) => tk.document);
  if (!targetDocs.length && !cca.prepared && setting("promptTarget") && canvas?.ready) {
    const picked = await pickTargets({
      attackerToken,
      item,
      attackType,
      multiple: attackType === "suppressive",
    });
    if (Array.isArray(picked)) targetDocs = picked.map((tk) => tk.document);
  }
  if (!targetDocs.length) return;

  const ctx = baseCtx;

  for (const tokenDoc of targetDocs) {
    try {
      if (ctx.attackType === "suppressive") await resolveSuppressive(ctx, tokenDoc);
      else await resolveTarget(ctx, tokenDoc);
    } catch (err) {
      console.error(err);
      ui.notifications.error(t("errors.workflow", { name: tokenDoc?.name ?? "?" }));
    }
  }
}

function chooseDecider(tActor) {
  const mode = setting("defenseDecider");
  if (mode === "auto") return { userId: game.user.id, forceAuto: true };
  if (mode === "owner") {
    const owner = game.users.find(
      (u) => u.active && !u.isGM && tActor.testUserPermission(u, "OWNER")
    );
    if (owner) return { userId: owner.id, forceAuto: false };
  }
  const gm = activeGM();
  if (gm) return { userId: gm.id, forceAuto: false };
  return { userId: game.user.id, forceAuto: true };
}

function meleeReach(attackerToken, targetToken) {
  const gd = canvas.scene?.grid?.distance ?? 2;
  if (!attackerToken || !targetToken) return gd;
  const sizeA = Math.max(attackerToken.document.width, attackerToken.document.height);
  const sizeB = Math.max(targetToken.document.width, targetToken.document.height);
  return gd * ((sizeA + sizeB) / 2) + 0.01;
}

async function resolveTarget(ctx, tokenDoc) {
  const tActor = tokenDoc.actor;
  if (!tActor) return;
  const targetToken = tokenDoc.object;
  const distance = measureDistance(ctx.attackerToken, targetToken);

  let dvInfo = { dv: null };
  if (ctx.isRanged) dvInfo = await lookupDV(ctx.item, ctx.attackType, distance);

  const decider = chooseDecider(tActor);
  const payload = {
    attackerName: ctx.attackerToken?.name ?? ctx.actor.name,
    targetName: tokenDoc.name,
    weaponName: ctx.item.name,
    weaponType: ctx.item.system?.weaponType ?? "",
    attackType: ctx.attackType,
    location: ctx.location,
    isRanged: ctx.isRanged,
    attackTotal: ctx.attackTotal,
    attackInitial: ctx.attackInitial,
    attackCritSuccess: ctx.attackCritSuccess,
    attackCritFail: ctx.attackCritFail,
    distance,
    dv: dvInfo.dv ?? null,
    dvTableName: dvInfo.tableName ?? null,
    outOfRange: !!dvInfo.outOfRange,
    maxRange: dvInfo.maxRange ?? null,
    meleeOutOfReach: !ctx.isRanged && distance !== null && distance > meleeReach(ctx.attackerToken, targetToken),
    defStats: getDefenseStats(tActor),
    targetTokenUuid: tokenDoc.uuid,
    forceAuto: decider.forceAuto,
  };

  if (decider.userId !== game.user.id) {
    ui.notifications.info(t("defense.waiting", { name: tokenDoc.name }));
  }
  let defense;
  try {
    defense = await request(decider.userId, "defense", payload, setting("defenseTimeout") * 1000);
  } catch (err) {
    warn("Défense : réponse non reçue, résolution automatique.", err);
    ui.notifications.warn(t("defense.timeout", { name: tokenDoc.name }));
    defense = await handleDefense({ ...payload, forceAuto: true });
  }

  let hit;
  let margin = null;
  if (defense.forceResult) {
    hit = defense.forceResult === "hit";
    if (hit) margin = payload.dv !== null ? Math.max(1, ctx.attackTotal - payload.dv) : 1;
  } else {
    margin = ctx.attackTotal - defense.value;
    hit = margin > 0;
  }

  /**
   * Public hook for FX modules (runs on the attacker's client, once per target).
   * Hooks.on("cprCombatAutomation.attackResolved", (data) => { ... })
   */
  Hooks.callAll("cprCombatAutomation.attackResolved", {
    actor: ctx.actor,
    item: ctx.item,
    attackerToken: ctx.attackerToken ?? null,
    targetToken: targetToken ?? null,
    targetTokenDoc: tokenDoc,
    attackType: ctx.attackType,
    isRanged: ctx.isRanged,
    location: ctx.location,
    hit,
    margin,
    defenseMode: defense.mode,
    critSuccess: ctx.attackCritSuccess,
    critFail: ctx.attackCritFail,
  });

  const autoRoll = setting("autoRollDamage");
  const resolvedMargin = defense.forceResult && payload.dv === null ? 0 : margin;
  const dvMargin = Number.isFinite(payload.dv) ? Math.max(0, ctx.attackTotal - payload.dv) : 0;
  const margins = { margin, resolvedMargin, dvMargin };
  const message = await postResultCard(ctx, tokenDoc, payload, defense, hit, margins, !autoRoll);

  if (!hit || !autoRoll) return;
  await doDamage(ctx, tokenDoc, margins, message);
}

async function doDamage(ctx, tokenDoc, { margin, resolvedMargin, dvMargin }, message) {
  const dmg = await rollDamage({
    actor: ctx.actor,
    item: ctx.item,
    attackType: ctx.attackType,
    location: ctx.location,
    margin,
    resolvedMargin,
    dvMargin,
    skillRank: ctx.skillRank,
    attackerTokenId: ctx.attackerTokenId,
    targetTokens: [tokenDoc.object],
  });
  if (!dmg) return false;
  if (message) await markMessage(message, { damageRolled: true });
  await requestApplyDamage({
    targetTokenUuid: tokenDoc.uuid,
    attackType: ctx.attackType,
    attackerName: ctx.attackerToken?.name ?? ctx.actor.name,
    weaponName: ctx.item.name,
    weapon: weaponInfo(ctx.item),
    damage: dmg,
  });
  return true;
}

async function resolveSuppressive(ctx, tokenDoc) {
  const tActor = tokenDoc.actor;
  if (!tActor) return;
  const decider = chooseDecider(tActor);
  const payload = { targetTokenUuid: tokenDoc.uuid, attackTotal: ctx.attackTotal };
  let res;
  try {
    res = await request(decider.userId, "concentration", payload, setting("defenseTimeout") * 1000);
  } catch (err) {
    res = await handleConcentration(payload);
  }
  Hooks.callAll("cprCombatAutomation.suppressiveFire", {
    actor: ctx.actor,
    item: ctx.item,
    attackerToken: ctx.attackerToken ?? null,
    targetToken: tokenDoc.object ?? null,
    targetTokenDoc: tokenDoc,
    pinned: !res.success,
  });

  const cls = res.success ? "cca-miss" : "cca-hit";
  const outcome = res.success
    ? t("suppressive.success", { target: escapeHTML(tokenDoc.name) })
    : t("suppressive.failure", { target: escapeHTML(tokenDoc.name) });
  await postCard(
    `<div class="cca-card ${cls}">
      <header class="cca-title"><i class="fa-solid fa-person-rifle"></i> ${t("attackType.suppressive")} — ${escapeHTML(ctx.item.name)}</header>
      <div class="cca-vs">
        <span class="cca-atk">${ctx.attackTotal}</span><span class="cca-vs-sep">vs</span>
        <span class="cca-def">${res.total ?? "—"}</span>
      </div>
      <small>${t("suppressive.check")}</small>
      <div class="cca-outcome">${outcome}</div>
    </div>`,
    { type: "suppressive" },
    { speaker: ChatMessage.getSpeaker({ actor: ctx.actor, token: ctx.attackerToken?.document }) }
  );
}

async function postResultCard(ctx, tokenDoc, payload, defense, hit, { margin, resolvedMargin, dvMargin }, showDamageButton) {
  const attackerImg = ctx.attackerToken?.document?.texture?.src ?? ctx.actor.img;
  const targetImg = tokenDoc.texture?.src ?? tokenDoc.actor?.img;
  const typeTxt = t(`attackType.${ctx.attackType}`);
  const locTxt = ctx.attackType === "aimed" ? ` — ${t(`location.${ctx.location}`)}` : "";
  const notes = [];
  if (payload.distance !== null) notes.push(`${t("defense.distance")} : ${payload.distance} m`);
  if (payload.meleeOutOfReach) notes.push(`<b>${t("defense.meleeOutOfReach")}</b>`);
  if (ctx.attackCritSuccess) notes.push(t("defense.critSuccess"));
  if (ctx.attackCritFail) notes.push(`<b>${t("defense.critFail")}</b>`);
  if (hit && ctx.attackType === "autofire" && margin && !game.modules.get("deadlier-as-a-bullet")?.active) {
    notes.push(t("result.autofireMult", { mult: margin }));
  }

  const defValue = defense.forceResult ? "—" : defense.value;
  let outcome;
  if (hit) outcome = margin !== null && !defense.forceResult ? t("result.hitBy", { margin }) : t("result.hit");
  else outcome = t("result.miss");

  const content = `
  <div class="cca-card ${hit ? "cca-hit" : "cca-miss"}">
    <header class="cca-duel">
      <img src="${escapeHTML(attackerImg)}" alt=""><span>${escapeHTML(payload.attackerName)}</span>
      <i class="fa-solid fa-angles-right"></i>
      <span>${escapeHTML(tokenDoc.name)}</span><img src="${escapeHTML(targetImg)}" alt="">
    </header>
    <div class="cca-weapon">${escapeHTML(ctx.item.name)} · ${typeTxt}${locTxt}</div>
    <div class="cca-vs">
      <span class="cca-atk" data-tooltip="${t("result.attack")}">${ctx.attackTotal}</span>
      <span class="cca-vs-sep">vs</span>
      <span class="cca-def" data-tooltip="${t("result.defense")}">${defValue}</span>
    </div>
    <div class="cca-defense-label">${escapeHTML(defense.label ?? "")}</div>
    <div class="cca-outcome">${outcome}</div>
    ${notes.length ? `<div class="cca-notes">${notes.join(" · ")}</div>` : ""}
    ${
      hit && showDamageButton
        ? `<button type="button" class="cca-btn" data-cca-action="rollDamage"><i class="fa-solid fa-burst"></i> ${t("result.rollDamage")}</button>`
        : ""
    }
  </div>`;

  return postCard(
    content,
    {
      type: "result",
      hit,
      margin,
      resolvedMargin,
      dvMargin,
      skillRank: ctx.skillRank,
      attackType: ctx.attackType,
      location: ctx.location,
      attackerActorUuid: ctx.actor.uuid,
      attackerTokenId: ctx.attackerTokenId,
      itemId: ctx.item.id,
      targetTokenUuid: tokenDoc.uuid,
      damageRolled: false,
    },
    { speaker: ChatMessage.getSpeaker({ actor: ctx.actor, token: ctx.attackerToken?.document }) }
  );
}

/* -------------------------------------------- */
/*  Card buttons                                */
/* -------------------------------------------- */

registerCardAction("rollDamage", async (message, flags, btn) => {
  const actor = fromUuidSyncSafe(flags.attackerActorUuid);
  const item = actor?.items?.get(flags.itemId);
  const tokenDoc = fromUuidSyncSafe(flags.targetTokenUuid);
  if (!actor || !item || !tokenDoc) throw new Error(t("errors.missingData"));
  const ctx = {
    actor,
    item,
    attackerToken: resolveActorToken(actor, flags.attackerTokenId),
    attackerTokenId: flags.attackerTokenId,
    attackType: flags.attackType,
    skillRank: flags.skillRank,
    location: flags.location,
  };
  const done = await doDamage(ctx, tokenDoc, flags, message);
  if (done) btn.remove();
  else btn.disabled = false;
});

registerCardAction("applyPending", async (message, flags, btn) => {
  if (!game.user.isGM) return;
  await handleApplyDamage(flags.payload);
  await markMessage(message, { done: true });
  btn.remove();
});

registerCardAction("rollExplosiveDamage", async (message, flags, btn) => {
  const actor = fromUuidSyncSafe(flags.attackerActorUuid);
  const item = actor?.items?.get(flags.itemId);
  if (!actor || !item) throw new Error(t("errors.missingData"));
  const ctx = {
    actor,
    item,
    attackerToken: resolveActorToken(actor, flags.attackerTokenId),
    attackerTokenId: flags.attackerTokenId,
    skillRank: flags.skillRank,
    explosiveMargin: flags.explosiveMargin,
  };
  const done = await explosiveDamage(ctx, flags.hitVictims ?? [], message);
  if (done) btn.remove();
  else btn.disabled = false;
});

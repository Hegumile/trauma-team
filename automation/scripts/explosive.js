/**
 * Explosives (grenades & rockets).
 *
 * Cyberpunk RED rules: an explosive targets a 2 m square (not a person) and damages everything
 * in a 10 m x 10 m area (5 x 5 squares) centred on it. On a miss, the GM decides where in that
 * 10 x 10 area it actually lands and the blast is centred there instead. Anyone with REF 8+ may
 * try to dodge the blast individually. One damage roll applies to everyone caught in the blast.
 */
import { t, setting, escapeHTML, fromUuidSyncSafe, warn } from "./constants.js";
import { request, activeGM, broadcast } from "./socket.js";
import { measureDistance, lookupDV } from "./geometry.js";
import { formToObject, setUserTargets } from "./targeting.js";
import { rollActorSkill } from "./defense.js";
import { rollDamage, requestApplyDamage } from "./damage.js";
import { postCard } from "./cards.js";
import { weaponInfo } from "./special-shield.js";

export const EXPLOSIVE_VARIETIES = ["grenade", "rocket"];
/** Ammo types that deal no damage (their effect is described on the ammo item). */
export const NON_DAMAGING_TYPES = ["biotoxin", "emp", "flashbang", "poison", "sleep", "smoke", "teargas"];

const DialogV2 = () => foundry.applications.api.DialogV2;

/* -------------------------------------------- */
/*  Geometry                                    */
/* -------------------------------------------- */

function gridIsSquare(scene = canvas.scene) {
  return scene.grid.type !== CONST.GRID_TYPES.GRIDLESS;
}

export function snapPoint(pt) {
  if (!gridIsSquare()) return { x: pt.x, y: pt.y };
  if (typeof canvas.grid.getCenterPoint === "function") {
    const c = canvas.grid.getCenterPoint(pt);
    return { x: c.x, y: c.y };
  }
  const s = canvas.grid.size;
  return { x: Math.floor(pt.x / s) * s + s / 2, y: Math.floor(pt.y / s) * s + s / 2 };
}

/** Side of the blast square, in pixels. */
export function blastSidePx(scene = canvas.scene) {
  const meters = setting("blastSize");
  return (meters / scene.grid.distance) * scene.grid.size;
}

export function blastRect(center, scene = canvas.scene) {
  const side = blastSidePx(scene);
  return { x: center.x - side / 2, y: center.y - side / 2, w: side, h: side };
}

function overlaps(a, b) {
  const eps = 1;
  return a.x < b.x + b.w - eps && a.x + a.w > b.x + eps && a.y < b.y + b.h - eps && a.y + a.h > b.y + eps;
}

/** TokenDocuments of the scene caught in the blast (works even if the scene is not viewed). */
export function tokensInBlast(scene, center) {
  const r = blastRect(center, scene);
  const gs = scene.grid.size;
  return scene.tokens.filter((doc) => {
    if (!doc.actor) return false;
    return overlaps(r, { x: doc.x, y: doc.y, w: doc.width * gs, h: doc.height * gs });
  });
}

function distanceToPoint(token, point) {
  if (!token) return null;
  try {
    return Math.round(canvas.grid.measurePath([token.center, point]).distance * 10) / 10;
  } catch (e) {
    return null;
  }
}

function clientToCanvas(ev) {
  if (typeof canvas.canvasCoordinatesFromClient === "function") {
    return canvas.canvasCoordinatesFromClient({ x: ev.clientX, y: ev.clientY });
  }
  const rect = canvas.app.view.getBoundingClientRect();
  const p = new PIXI.Point(ev.clientX - rect.left, ev.clientY - rect.top);
  return canvas.stage.worldTransform.applyInverse(p);
}

function overlayLayer() {
  return canvas.interface ?? canvas.controls ?? canvas.stage;
}

function drawRect(g, rect, color, alpha = 0.25) {
  g.lineStyle(3, color, 0.9);
  g.beginFill(color, alpha);
  g.drawRect(rect.x, rect.y, rect.w, rect.h);
  g.endFill();
}

/* -------------------------------------------- */
/*  Visual feedback                             */
/* -------------------------------------------- */

/** Broadcast handler: flash the blast area on every client viewing the scene. */
export function showBlast({ sceneId, center, intended = null, duration = 8000 }) {
  if (!canvas?.ready || canvas.scene?.id !== sceneId) return;
  const g = new PIXI.Graphics();
  if (intended && (intended.x !== center.x || intended.y !== center.y)) {
    g.lineStyle(2, 0xffffff, 0.6);
    const ir = blastRect(intended);
    g.drawRect(ir.x, ir.y, ir.w, ir.h);
  }
  drawRect(g, blastRect(center), 0xff4500, 0.3);
  const s = canvas.grid.size;
  g.lineStyle(0);
  g.beginFill(0xffd000, 0.8);
  g.drawCircle(center.x, center.y, s / 5);
  g.endFill();
  overlayLayer().addChild(g);
  setTimeout(() => {
    g.parent?.removeChild(g);
    g.destroy();
  }, duration);
}

/**
 * Let the user click a square on the canvas, with a live preview of the blast area.
 * @param {object} [opts]
 * @param {{x,y,w,h}} [opts.constrain] - rectangle the impact point must stay in
 * @param {{x,y}} [opts.zoneCenter] - draws the allowed landing zone
 * @returns {Promise<{x:number,y:number}|null>}
 */
export function pickCanvasPoint({ constrain = null, zoneCenter = null, hint = null } = {}) {
  return new Promise((resolve) => {
    if (!canvas?.ready) return resolve(null);
    ui.notifications.info(hint ?? t("explosive.pickHint"));
    const view = canvas.app.view;
    const g = new PIXI.Graphics();
    overlayLayer().addChild(g);
    let current = null;

    const clamp = (pt) => {
      if (!constrain) return pt;
      const s = gridIsSquare() ? canvas.grid.size / 2 : 0;
      return {
        x: Math.min(Math.max(pt.x, constrain.x + s), constrain.x + constrain.w - s),
        y: Math.min(Math.max(pt.y, constrain.y + s), constrain.y + constrain.h - s),
      };
    };
    const redraw = () => {
      g.clear();
      if (zoneCenter) {
        g.lineStyle(2, 0xffffff, 0.8);
        const z = blastRect(zoneCenter);
        g.drawRect(z.x, z.y, z.w, z.h);
      }
      if (current) {
        drawRect(g, blastRect(current), 0xff4500, 0.2);
        const s = canvas.grid.size;
        drawRect(g, { x: current.x - s / 2, y: current.y - s / 2, w: s, h: s }, 0xffd000, 0.5);
      }
    };
    const onMove = (ev) => {
      if (ev.target !== view) return;
      current = snapPoint(clamp(clientToCanvas(ev)));
      redraw();
    };
    const onDown = (ev) => {
      if (ev.target !== view) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      if (ev.button === 2) return finish(null);
      if (ev.button !== 0) return undefined;
      return finish(snapPoint(clamp(clientToCanvas(ev))));
    };
    const onKey = (ev) => {
      if (ev.key === "Escape") finish(null);
    };
    const swallow = (ev) => {
      if (ev.target === view) {
        ev.stopPropagation();
        ev.stopImmediatePropagation();
      }
    };
    let done = false;
    function finish(val) {
      if (done) return;
      done = true;
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", swallow, true);
      window.removeEventListener("contextmenu", swallow, true);
      window.removeEventListener("keydown", onKey, true);
      g.parent?.removeChild(g);
      g.destroy();
      resolve(val);
    }
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", swallow, true);
    window.addEventListener("contextmenu", swallow, true);
    window.addEventListener("keydown", onKey, true);
    redraw();
  });
}

/* -------------------------------------------- */
/*  Step 1: choose the intended impact square   */
/* -------------------------------------------- */

/**
 * @returns {Promise<{x,y,sceneId}|"none"|null>}
 */
export async function pickImpact({ attackerToken, item, presetTargets = [] }) {
  if (!canvas?.ready) return "none";
  if (presetTargets.length) {
    const c = snapPoint(presetTargets[0].center);
    return { ...c, sceneId: canvas.scene.id };
  }
  const tokens = canvas.tokens.placeables
    .filter((tk) => tk.actor && tk !== attackerToken && (game.user.isGM || (tk.visible && !tk.document.hidden)))
    .map((tk) => ({ tk, dist: measureDistance(attackerToken, tk) }))
    .sort((a, b) => (a.dist ?? 9999) - (b.dist ?? 9999));

  const rows = [];
  for (const { tk, dist } of tokens) {
    let dvText = "";
    if (dist !== null) {
      const dv = await lookupDV(item, "attack", dist);
      if (dv.dv !== null) dvText = `DV ${dv.dv}`;
      else if (dv.outOfRange) dvText = t("target.outOfRange");
    }
    rows.push(`
      <label class="cca-target-row">
        <input type="radio" name="target" value="${tk.id}">
        <img src="${escapeHTML(tk.document.texture.src)}" alt="">
        <span class="cca-target-name">${escapeHTML(tk.name)}</span>
        <span class="cca-target-dist">${dist !== null ? `${dist} m` : "—"}</span>
        <span class="cca-target-dv">${escapeHTML(dvText)}</span>
      </label>`);
  }

  const content = `
    <div class="cca-target-picker">
      <p class="cca-hint">${t("explosive.pickIntro", {
        weapon: escapeHTML(item.name),
        size: setting("blastSize"),
      })}</p>
      <div class="cca-target-list">${rows.join("") || `<p class="cca-empty">${t("target.noneOnScene")}</p>`}</div>
    </div>`;

  const res = await DialogV2().wait({
    window: { title: t("explosive.pickTitle"), icon: "fa-solid fa-bomb" },
    position: { width: 480 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "map",
        label: t("explosive.pickOnMap"),
        icon: "fa-solid fa-map-location-dot",
        default: true,
        callback: () => ({ kind: "map" }),
      },
      {
        action: "token",
        label: t("explosive.centerOnToken"),
        icon: "fa-solid fa-crosshairs",
        callback: (event, button) => ({ kind: "token", id: formToObject(button.form).target }),
      },
      { action: "none", label: t("target.noTarget"), icon: "fa-solid fa-ban", callback: () => ({ kind: "none" }) },
    ],
  });
  if (!res) return null;
  if (res.kind === "none") return "none";
  if (res.kind === "token") {
    const tk = canvas.tokens.get(res.id);
    if (!tk) {
      ui.notifications.warn(t("target.noneSelected"));
      return null;
    }
    return { ...snapPoint(tk.center), sceneId: canvas.scene.id };
  }
  const pt = await pickCanvasPoint();
  if (!pt) return null;
  return { ...pt, sceneId: canvas.scene.id };
}

/* -------------------------------------------- */
/*  Step 2 (GM): landing point and victims      */
/* -------------------------------------------- */

function randomLanding(intended, scene) {
  if (!gridIsSquare(scene)) {
    const half = blastSidePx(scene) / 2;
    return { x: intended.x + (Math.random() * 2 - 1) * half, y: intended.y + (Math.random() * 2 - 1) * half };
  }
  const s = scene.grid.size;
  const n = Math.max(1, Math.floor(blastSidePx(scene) / s / 2));
  let dx = 0;
  let dy = 0;
  while (dx === 0 && dy === 0) {
    dx = Math.floor(Math.random() * (2 * n + 1)) - n;
    dy = Math.floor(Math.random() * (2 * n + 1)) - n;
  }
  return { x: intended.x + dx * s, y: intended.y + dy * s };
}

function canDodgeBlast(actor) {
  const ref = actor.system?.stats?.ref?.value;
  return setting("allowRangedDodge") && Number(ref) >= 8;
}

async function chooseLanding(payload, scene, interactive) {
  const intended = { x: payload.intended.x, y: payload.intended.y };
  if (payload.hit === true) return { point: intended, how: "hit" };
  if (!interactive) return { point: randomLanding(intended, scene), how: "random" };

  const status = payload.hit === false
    ? t("explosive.missed", { attack: payload.attackTotal, dv: payload.dv })
    : t("explosive.unknownDv", { attack: payload.attackTotal });
  const choice = await DialogV2().wait({
    window: { title: t("explosive.landingTitle"), icon: "fa-solid fa-bomb" },
    position: { width: 460 },
    content: `<div class="cca-defense-form">
      <p><b>${escapeHTML(payload.attackerName)}</b> — <i>${escapeHTML(payload.weaponName)}</i> (${escapeHTML(payload.ammoName)})</p>
      <p>${status}</p>
      <p class="cca-hint">${t("explosive.landingHint", { size: setting("blastSize") })}</p>
    </div>`,
    rejectClose: false,
    buttons: [
      { action: "map", label: t("explosive.landingMap"), icon: "fa-solid fa-hand-pointer", default: true },
      { action: "random", label: t("explosive.landingRandom"), icon: "fa-solid fa-dice" },
      { action: "hit", label: t("explosive.landingOnTarget"), icon: "fa-solid fa-bullseye" },
    ],
  });
  if (choice === "hit") return { point: intended, how: "gm" };
  if (choice === "map") {
    const pt = await pickCanvasPoint({
      constrain: blastRect(intended),
      zoneCenter: intended,
      hint: t("explosive.landingPickHint"),
    });
    if (pt) return { point: pt, how: "gm" };
  }
  return { point: randomLanding(intended, scene), how: "random" };
}

async function chooseVictims(payload, tokens, interactive) {
  // tokens are TokenDocuments
  const defaults = tokens.map((tk) => ({ tk, mode: canDodgeBlast(tk.actor) ? "dodge" : "blast" }));
  if (!interactive || !tokens.length) return defaults;

  const opt = (v, label, sel, disabled = false) =>
    `<option value="${v}" ${sel ? "selected" : ""} ${disabled ? "disabled" : ""}>${label}</option>`;
  const rows = defaults
    .map(({ tk, mode }) => {
      const dodgeOk = canDodgeBlast(tk.actor);
      return `<div class="cca-victim-row">
        <img src="${escapeHTML(tk.texture.src)}" alt="">
        <span class="cca-target-name">${escapeHTML(tk.name)}</span>
        <small>REF ${tk.actor.system?.stats?.ref?.value ?? "—"}</small>
        <select name="v_${tk.id}">
          ${opt("blast", t("explosive.modeBlast"), mode === "blast")}
          ${opt("dodge", t("explosive.modeDodge"), mode === "dodge", !dodgeOk)}
          ${opt("cover", t("explosive.modeCover"), false)}
        </select>
      </div>`;
    })
    .join("");

  const res = await DialogV2().wait({
    window: { title: t("explosive.victimsTitle"), icon: "fa-solid fa-burst" },
    position: { width: 500 },
    content: `<div class="cca-defense-form">
      <p class="cca-hint">${t("explosive.victimsHint", { attack: payload.attackTotal })}</p>
      <div class="cca-victims">${rows}</div>
    </div>`,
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
  if (!res) return defaults;
  return defaults.map(({ tk, mode }) => ({ tk, mode: res[`v_${tk.id}`] ?? mode }));
}

/**
 * Socket handler (GM, or attacker when no GM): resolve where the explosive lands and who is hit.
 */
export async function handleExplosive(payload) {
  const scene = game.scenes.get(payload.sceneId);
  if (!scene) throw new Error("Scene not found");
  const onScene = canvas?.ready && canvas.scene?.id === payload.sceneId;
  const interactive = !payload.forceAuto;

  const landing = await chooseLanding(payload, scene, interactive && onScene);
  const point = landing.point;

  broadcast("showBlast", { sceneId: payload.sceneId, center: point, intended: payload.intended });

  const tokens = tokensInBlast(scene, point);
  const victims = await chooseVictims(payload, tokens, interactive);

  const results = [];
  for (const { tk, mode } of victims) {
    const entry = { uuid: tk.uuid, name: tk.name, mode, dodged: false, dodgeTotal: null };
    if (mode === "dodge") {
      const r = await rollActorSkill(tk.actor, tk, "Evasion", "dex", {});
      entry.dodgeTotal = r?.total ?? null;
      entry.dodged = r ? r.total > payload.attackTotal : false;
    }
    results.push(entry);
  }

  const offsetM =
    Math.round(
      (Math.hypot(point.x - payload.intended.x, point.y - payload.intended.y) / scene.grid.size) *
        scene.grid.distance *
        10
    ) / 10;
  return { point, how: landing.how, offset: offsetM, victims: results };
}

/* -------------------------------------------- */
/*  Workflow (attacker's client)                */
/* -------------------------------------------- */

export function loadedAmmoInfo(item) {
  let ammo = null;
  try {
    ammo = item.system?.loadedAmmo ?? item.getInstalledItems?.("ammo")?.[0] ?? null;
  } catch (e) {
    ammo = null;
  }
  return {
    name: ammo?.name ?? item.name,
    type: ammo?.system?.type ?? "",
    variety: ammo?.system?.variety ?? "",
    description: ammo?.system?.description?.value ?? "",
  };
}

export function isExplosive(item) {
  return EXPLOSIVE_VARIETIES.includes(loadedAmmoInfo(item).variety);
}

export async function resolveExplosive(ctx, impact) {
  const ammo = loadedAmmoInfo(ctx.item);
  const intended = { x: impact.x, y: impact.y };
  const distance = canvas.scene?.id === impact.sceneId ? distanceToPoint(ctx.attackerToken, intended) : null;
  const dvInfo = await lookupDV(ctx.item, "attack", distance);
  let hit = null;
  if (dvInfo.dv !== null) hit = ctx.attackTotal > dvInfo.dv;
  else if (dvInfo.outOfRange) hit = false;

  const payload = {
    sceneId: impact.sceneId,
    intended,
    attackTotal: ctx.attackTotal,
    dv: dvInfo.dv ?? null,
    dvTableName: dvInfo.tableName ?? null,
    distance,
    hit,
    attackerName: ctx.attackerToken?.name ?? ctx.actor.name,
    weaponName: ctx.item.name,
    ammoName: ammo.name,
    forceAuto: setting("defenseDecider") === "auto",
  };

  const gm = activeGM();
  const decider = payload.forceAuto || !gm ? game.user.id : gm.id;
  if (decider !== game.user.id) ui.notifications.info(t("explosive.waiting"));
  let res;
  try {
    res = await request(decider, "explosive", payload, setting("defenseTimeout") * 1000);
  } catch (err) {
    warn("Explosif : pas de réponse du MJ, résolution automatique.", err);
    ui.notifications.warn(t("explosive.timeout"));
    res = await handleExplosive({ ...payload, forceAuto: true });
  }

  const damaging = !NON_DAMAGING_TYPES.includes(ammo.type);
  const hitVictims = res.victims.filter((v) => v.mode === "blast" || (v.mode === "dodge" && !v.dodged));
  ctx.explosiveMargin = res.how === "hit" && payload.dv !== null
    ? Math.max(0, ctx.attackTotal - payload.dv)
    : 0;

  /** Public hook for FX modules (attacker's client). */
  Hooks.callAll("cprCombatAutomation.explosion", {
    actor: ctx.actor,
    item: ctx.item,
    attackerToken: ctx.attackerToken ?? null,
    sceneId: impact.sceneId,
    point: res.point,
    intended,
    ammoType: ammo.type,
    ammoVariety: ammo.variety,
    damaging,
    victimUuids: hitVictims.map((v) => v.uuid),
  });

  const msg = await postExplosionCard(ctx, payload, res, ammo, damaging, hitVictims);

  if (!hitVictims.length) return;
  if (!damaging) return;
  if (!setting("autoRollDamage")) return;
  await explosiveDamage(ctx, hitVictims, msg);
}

export async function explosiveDamage(ctx, hitVictims, message = null) {
  const targetTokens = hitVictims.map((v) => fromUuidSyncSafe(v.uuid)?.object).filter(Boolean);
  if (targetTokens.length && canvas?.ready) setUserTargets(targetTokens);
  const dmg = await rollDamage({
    actor: ctx.actor,
    item: ctx.item,
    attackType: "attack",
    location: "body",
    margin: 1,
    resolvedMargin: ctx.explosiveMargin ?? 0,
    skillRank: ctx.skillRank,
    attackerTokenId: ctx.attackerTokenId,
    targetTokens,
  });
  if (!dmg) return false;
  if (message && (message.isAuthor || game.user.isGM)) {
    await message.update({ "flags.cpr-combat-automation.damageRolled": true });
  }
  for (const v of hitVictims) {
    await requestApplyDamage({
      targetTokenUuid: v.uuid,
      attackType: "explosive",
      attackerName: ctx.attackerToken?.name ?? ctx.actor.name,
      weaponName: ctx.item.name,
      weapon: weaponInfo(ctx.item),
      damage: dmg,
    });
  }
  return true;
}

async function postExplosionCard(ctx, payload, res, ammo, damaging, hitVictims) {
  let landing;
  if (res.how === "hit") landing = t("explosive.landedOnTarget");
  else landing = res.offset > 0 ? t("explosive.landedOff", { m: res.offset }) : t("explosive.landedOnTarget");

  const dvTxt = payload.dv !== null ? payload.dv : "—";
  const hitTxt = payload.hit === true ? t("explosive.onTarget") : payload.hit === false ? t("explosive.offTarget") : t("explosive.gmDecided");

  const rows = res.victims.length
    ? res.victims
        .map((v) => {
          let state;
          if (v.mode === "cover") state = `<span class="cca-safe">${t("explosive.stateCover")}</span>`;
          else if (v.mode === "dodge" && v.dodged) state = `<span class="cca-safe">${t("explosive.stateDodged", { total: v.dodgeTotal })}</span>`;
          else if (v.mode === "dodge") state = `<span class="cca-hurt">${t("explosive.stateDodgeFailed", { total: v.dodgeTotal ?? "—" })}</span>`;
          else state = `<span class="cca-hurt">${t("explosive.stateHit")}</span>`;
          return `<li><b>${escapeHTML(v.name)}</b> — ${state}</li>`;
        })
        .join("")
    : `<li>${t("explosive.nobody")}</li>`;

  const effect = !damaging && ammo.description
    ? `<details class="cca-crit-desc" open><summary>${t("explosive.effect")}</summary>${ammo.description}</details>`
    : "";

  const showButton = damaging && hitVictims.length && !setting("autoRollDamage");
  const content = `
  <div class="cca-card ${hitVictims.length ? "cca-hit" : "cca-miss"}">
    <header class="cca-title"><i class="fa-solid fa-bomb"></i> ${t("explosive.title")} — ${escapeHTML(ammo.name)}</header>
    <div class="cca-weapon">${escapeHTML(ctx.item.name)}</div>
    <div class="cca-vs">
      <span class="cca-atk">${payload.attackTotal}</span><span class="cca-vs-sep">vs</span>
      <span class="cca-def">${dvTxt}</span>
    </div>
    <div class="cca-defense-label">${payload.distance !== null ? `${payload.distance} m · ` : ""}${escapeHTML(payload.dvTableName ?? "")}</div>
    <div class="cca-outcome">${hitTxt}</div>
    <div class="cca-notes">${landing} · ${t("explosive.area", { size: setting("blastSize") })}</div>
    <ul class="cca-victim-list">${rows}</ul>
    ${!damaging ? `<div class="cca-notes">${t("explosive.noDamage")}</div>` : ""}
    ${effect}
    ${showButton ? `<button type="button" class="cca-btn" data-cca-action="rollExplosiveDamage"><i class="fa-solid fa-burst"></i> ${t("result.rollDamage")}</button>` : ""}
  </div>`;

  return postCard(
    content,
    {
      type: "explosion",
      attackerActorUuid: ctx.actor.uuid,
      attackerTokenId: ctx.attackerTokenId,
      itemId: ctx.item.id,
      skillRank: ctx.skillRank,
      explosiveMargin: ctx.explosiveMargin,
      hitVictims: hitVictims.map((v) => ({ uuid: v.uuid, name: v.name })),
      damageRolled: false,
    },
    { speaker: ChatMessage.getSpeaker({ actor: ctx.actor, token: ctx.attackerToken?.document }) }
  );
}

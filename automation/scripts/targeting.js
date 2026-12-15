/**
 * Target selection: a picker listing tokens by distance, or picking directly on the map.
 */
import { t, escapeHTML } from "./constants.js";
import { measureDistance, lookupDV } from "./geometry.js";

const DialogV2 = () => foundry.applications.api.DialogV2;

function FormDataExtendedClass() {
  return foundry.applications.ux?.FormDataExtended ?? globalThis.FormDataExtended;
}

export function formToObject(form) {
  const FDE = FormDataExtendedClass();
  return new FDE(form).object;
}

/** Replace the user's targets with the given tokens. */
export function setUserTargets(tokens) {
  const ids = tokens.map((tk) => tk.id);
  if (typeof canvas.tokens.setTargets === "function") {
    canvas.tokens.setTargets(ids, { mode: "replace" });
    return;
  }
  for (const tk of Array.from(game.user.targets)) tk.setTarget(false, { releaseOthers: false, groupSelection: true });
  tokens.forEach((tk, i) =>
    tk.setTarget(true, { user: game.user, releaseOthers: i === 0, groupSelection: i > 0 })
  );
}

function candidateTokens(attackerToken) {
  if (!canvas?.ready) return [];
  return canvas.tokens.placeables.filter((tk) => {
    if (!tk.actor || tk === attackerToken) return false;
    if (game.user.isGM) return true;
    return tk.visible && !tk.document.hidden;
  });
}

function dispositionClass(tk) {
  const d = tk.document.disposition;
  const D = CONST.TOKEN_DISPOSITIONS;
  if (d === D.HOSTILE) return "cca-hostile";
  if (d === D.FRIENDLY) return "cca-friendly";
  if (d === D.SECRET) return "cca-secret";
  return "cca-neutral";
}

/**
 * Wait for the user to target a token on the canvas (T key / double right-click).
 * @returns {Promise<Token[]|null>}
 */
export function waitForMapTarget() {
  return new Promise((resolve) => {
    ui.notifications.info(t("target.mapHint"));
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      Hooks.off("targetToken", hookId);
      document.removeEventListener("keydown", onKey, true);
      clearTimeout(timer);
      resolve(val);
    };
    const hookId = Hooks.on("targetToken", (user, token, targeted) => {
      if (user.id !== game.user.id || !targeted) return;
      finish([token]);
    });
    const onKey = (ev) => {
      if (ev.key === "Escape") finish(null);
    };
    document.addEventListener("keydown", onKey, true);
    const timer = setTimeout(() => finish(null), 90000);
  });
}

/**
 * Show the target picker.
 * @param {object} opts
 * @param {Token|null} opts.attackerToken
 * @param {Item} opts.item
 * @param {string} opts.attackType
 * @param {boolean} opts.multiple
 * @returns {Promise<Token[]|"none"|null>} tokens, "none" (roll without target), or null (cancel)
 */
export async function pickTargets({ attackerToken, item, attackType, multiple }) {
  const tokens = candidateTokens(attackerToken);
  const rows = [];
  for (const tk of tokens) {
    const dist = measureDistance(attackerToken, tk);
    let dvText = "";
    if (item?.system?.isRanged && attackType !== "suppressive" && dist !== null) {
      const dv = await lookupDV(item, attackType, dist);
      if (dv.dv !== null) dvText = `DV ${dv.dv}`;
      else if (dv.outOfRange) dvText = t("target.outOfRange");
    }
    rows.push({ tk, dist, dvText });
  }
  rows.sort((a, b) => (a.dist ?? 9999) - (b.dist ?? 9999));

  const inputType = multiple ? "checkbox" : "radio";
  const list = rows.length
    ? rows
        .map(
          ({ tk, dist, dvText }, i) => `
      <label class="cca-target-row ${dispositionClass(tk)}">
        <input type="${inputType}" name="${multiple ? `t_${tk.id}` : "target"}" value="${tk.id}" ${
            !multiple && i === 0 ? "checked" : ""
          }>
        <img src="${escapeHTML(tk.document.texture.src)}" alt="">
        <span class="cca-target-name">${escapeHTML(tk.name)}</span>
        <span class="cca-target-dist">${dist !== null ? `${dist} ${canvas.scene.grid.units || "m"}` : "—"}</span>
        <span class="cca-target-dv">${escapeHTML(dvText)}</span>
      </label>`
        )
        .join("")
    : `<p class="cca-empty">${t("target.noneOnScene")}</p>`;

  const content = `
    <div class="cca-target-picker">
      <p class="cca-hint">${t(multiple ? "target.pickMany" : "target.pickOne", {
        weapon: escapeHTML(item?.name ?? ""),
      })}</p>
      <div class="cca-target-list">${list}</div>
    </div>`;

  const result = await DialogV2().wait({
    window: { title: t("target.title"), icon: "fa-solid fa-crosshairs" },
    position: { width: 480 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "attack",
        label: t("target.attack"),
        icon: "fa-solid fa-gun",
        default: true,
        callback: (event, button) => {
          const data = formToObject(button.form);
          let ids = [];
          if (multiple) ids = Object.entries(data).filter(([k, v]) => k.startsWith("t_") && v).map(([k]) => k.slice(2));
          else if (data.target) ids = [data.target];
          return { kind: "tokens", ids };
        },
      },
      { action: "map", label: t("target.onMap"), icon: "fa-solid fa-map-location-dot", callback: () => ({ kind: "map" }) },
      { action: "none", label: t("target.noTarget"), icon: "fa-solid fa-ban", callback: () => ({ kind: "none" }) },
    ],
  });

  if (!result) return null;
  if (result.kind === "none") return "none";
  if (result.kind === "map") return waitForMapTarget();
  const picked = result.ids.map((id) => canvas.tokens.get(id)).filter(Boolean);
  if (!picked.length) {
    ui.notifications.warn(t("target.noneSelected"));
    return null;
  }
  return picked;
}

/**
 * Bridge to the Cyberpunk RED - CORE system internals.
 *
 * The system does not expose its roll / chat classes globally, so we import the very
 * same ES modules it uses. Browsers cache ES modules by URL, so importing the same URL
 * returns the same module instance (and therefore the same classes) the system uses.
 */
import { SYSTEM_ID, warn } from "./constants.js";

export const Bridge = {
  ok: false,
  rolls: null,
  CPRChat: null,
  SystemUtils: null,
  /** Original (un-patched) RenderRollCard, set by patches.js */
  renderRollCard: null,
};

function route(path) {
  const fn = foundry.utils?.getRoute ?? globalThis.getRoute;
  return fn ? fn(path) : `/${path}`;
}

export async function loadBridge() {
  const base = `systems/${SYSTEM_ID}/modules/`;
  try {
    const [rolls, chat, utils, combat] = await Promise.all(
      [
        "rolls/cpr-rolls.js",
        "chat/cpr-chat.js",
        "utils/cpr-systemUtils.js",
        "combat/cpr-combat.js",
      ].map((p) => import(route(base + p)))
    );
    Bridge.rolls = rolls;
    Bridge.CPRChat = chat.default;
    Bridge.SystemUtils = utils.default;
    // Sanity check: are we really sharing the system's module instances?
    Bridge.ok = CONFIG.Combat.documentClass === combat.default;
    if (!Bridge.ok) {
      warn("Les modules du système importés ne correspondent pas à ceux chargés par Foundry.");
    }
  } catch (err) {
    warn("Impossible de charger les modules du système Cyberpunk RED.", err);
    Bridge.ok = false;
  }
  return Bridge.ok;
}

/**
 * Chat cards of the module and their buttons.
 */
import { MODULE_ID, t, fromUuidSyncSafe } from "./constants.js";

/**
 * Create a chat message with the module's flags.
 * @param {string} content
 * @param {object} flags
 * @param {object} [opts]
 * @param {boolean} [opts.gmOnly]
 * @param {object} [opts.speaker]
 */
export async function postCard(content, flags = {}, { gmOnly = false, speaker = null } = {}) {
  const data = {
    content,
    speaker: speaker ?? { alias: t("cardAlias") },
    flags: { [MODULE_ID]: flags },
  };
  if (gmOnly) data.whisper = game.users.filter((u) => u.isGM).map((u) => u.id);
  return ChatMessage.create(data);
}

/** Lazily injected so cards.js does not import workflow.js (avoid cycles). */
const actions = {};
export function registerCardAction(name, fn) {
  actions[name] = fn;
}

export function registerCardHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const flags = message.flags?.[MODULE_ID];
    if (!flags) return;
    const root = html instanceof HTMLElement ? html : html[0];
    if (!root) return;

    root.querySelectorAll("[data-cca-action]").forEach((btn) => {
      const action = btn.dataset.ccaAction;
      // Visibility of buttons
      if (action === "applyPending" && !game.user.isGM) btn.remove();
      if (action === "rollDamage" || action === "rollExplosiveDamage") {
        const actor = fromUuidSyncSafe(flags.attackerActorUuid);
        const allowed = game.user.isGM || actor?.isOwner;
        if (!allowed || flags.damageRolled) btn.remove();
      }
      if (flags.done && action === "applyPending") btn.remove();
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const fn = actions[action];
        if (!fn) return;
        btn.disabled = true;
        try {
          await fn(message, flags, btn);
        } catch (err) {
          console.error(err);
          ui.notifications.error(String(err?.message ?? err));
          btn.disabled = false;
        }
      });
    });
  });
}

/** Only the author of a message or a GM can update it. */
export async function markMessage(message, data) {
  if (message.isAuthor || game.user.isGM) {
    await message.update({ [`flags.${MODULE_ID}`]: data });
  }
}

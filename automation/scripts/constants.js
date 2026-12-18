export const MODULE_ID = "trauma-team";
export const SYSTEM_ID = "trauma-team";
export const SOCKET_NAME = `system.trauma-team`;

/** Localize a key of this module (prefix CCA.). */
export function t(key, data) {
  const full = key.startsWith("CCA.") ? key : `CCA.${key}`;
  return data ? game.i18n.format(full, data) : game.i18n.localize(full);
}

export function setting(key) {
  return game.settings.get(MODULE_ID, key);
}

export function log(...args) {
  console.log(`${MODULE_ID} |`, ...args);
}

export function warn(...args) {
  console.warn(`${MODULE_ID} |`, ...args);
}

export function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function stripHTML(str) {
  return String(str ?? "").replace(/<[^>]*>/g, "").trim();
}

export function fromUuidSyncSafe(uuid) {
  if (!uuid) return null;
  try {
    const fn = foundry.utils.fromUuidSync ?? globalThis.fromUuidSync;
    return fn(uuid);
  } catch (e) {
    return null;
  }
}

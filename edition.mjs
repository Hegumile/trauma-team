const local = ["localhost", "127.0.0.1", "[::1]"].includes(globalThis.location?.hostname);
const localDeveloper = local && await import("./developer.local.mjs")
  .then(module => module.default === true)
  .catch(() => false);

const previewKey = "trauma-team.playerPreview";
export const developer = localDeveloper && sessionStorage.getItem(previewKey) !== "1";

// Reload so Foundry also registers the settings for the selected edition.
export const togglePlayerPreview = localDeveloper ? () => {
  if (developer) sessionStorage.setItem(previewKey, "1");
  else sessionStorage.removeItem(previewKey);
  location.reload();
} : null;

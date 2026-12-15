import { MODULE_ID, SYSTEM_ID, t, log } from "./constants.js";
import { registerSettings } from "./settings.js";
import { Bridge, loadBridge } from "./bridge.js";
import { installPatches } from "./patches.js";
import { initSocket, registerHandler } from "./socket.js";
import { registerCardHooks } from "./cards.js";
import { handleDefense, handleConcentration } from "./defense.js";
import { handleApplyDamage, rollCriticalInjury } from "./damage.js";
import { pickTargets, setUserTargets } from "./targeting.js";
import { measureDistance, lookupDV, clearDvCache } from "./geometry.js";
import { registerRangePreview } from "./range-preview.js";
import { handleExplosive, showBlast, pickCanvasPoint, tokensInBlast } from "./explosive.js";

let bridgePromise = null;

Hooks.once("ready", async () => {
  if (game.world.id !== "cyberpunk-universe" || game.system.id !== SYSTEM_ID) return;
  try {
    const { mountWeaponShortcuts } = await import("../../../worlds/cyberpunk-universe/assets/weapon-shortcuts.mjs");
    mountWeaponShortcuts();
  } catch (error) {
    console.error("Cyberpunk 2070 | Raccourcis d’armes", error);
    ui.notifications.error("Impossible de charger les raccourcis d’armes de Cyberpunk 2070.");
  }
});

Hooks.once("init", () => {
  registerSettings();
  if (game.system.id !== SYSTEM_ID) return;
  bridgePromise = loadBridge();
  registerCardHooks();
});

Hooks.once("ready", async () => {
  if (game.system.id !== SYSTEM_ID) return;
  const ok = await bridgePromise;
  if (!ok) {
    ui.notifications.error(t("errors.bridge"), { permanent: true });
    return;
  }
  if (game.user === game.users.activeGM && !game.settings.get(MODULE_ID, "defenseOwnerMigrated")) {
    await game.settings.set(MODULE_ID, "defenseDecider", "owner");
    await game.settings.set(MODULE_ID, "defenseOwnerMigrated", true);
  }
  registerHandler("defense", handleDefense);
  registerHandler("concentration", handleConcentration);
  registerHandler("explosive", handleExplosive);
  registerHandler("showBlast", showBlast);
  registerHandler("applyDamage", async (payload) => {
    if (!game.user.isGM) throw new Error("GM only");
    return handleApplyDamage(payload);
  });
  initSocket();
  installPatches();
  if (game.world.id === "cyberpunk-universe") registerRangePreview();

  game.traumaAutomation = {
    Bridge,
    pickTargets,
    setUserTargets,
    measureDistance,
    lookupDV,
    clearDvCache,
    applyDamage: handleApplyDamage,
    rollCriticalInjury,
    pickCanvasPoint,
    tokensInBlast,
  };
  log("prêt");
});

// DV tables can be edited/rebuilt: refresh the cache when tables change.
Hooks.on("updateRollTable", () => clearDvCache());

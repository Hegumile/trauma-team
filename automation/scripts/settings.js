import { MODULE_ID } from "./constants.js";

export function registerSettings() {
  const reg = (key, data) =>
    game.settings.register(MODULE_ID, key, {
      name: `CCA.settings.${key}.name`,
      hint: `CCA.settings.${key}.hint`,
      ...data,
    });

  reg("enabled", { scope: "world", config: true, type: Boolean, default: true });

  reg("promptTarget", { scope: "client", config: true, type: Boolean, default: true });

  reg("defenseDecider", {
    scope: "world",
    config: true,
    type: String,
    default: "owner",
    choices: {
      gm: "CCA.settings.defenseDecider.gm",
      owner: "CCA.settings.defenseDecider.owner",
      auto: "CCA.settings.defenseDecider.auto",
    },
  });

  // One-time switch of the table to "the targeted player chooses their defense" (2026-12-01).
  game.settings.register(MODULE_ID, "defenseOwnerMigrated", { scope: "world", config: false, type: Boolean, default: false });

  reg("defenseTimeout", {
    scope: "world",
    config: true,
    type: Number,
    default: 120,
    range: { min: 10, max: 600, step: 10 },
  });

  reg("allowRangedDodge", { scope: "world", config: true, type: Boolean, default: true });

  reg("blastSize", {
    scope: "world",
    config: true,
    type: Number,
    default: 10,
    range: { min: 2, max: 40, step: 2 },
  });

  reg("autoRollDamage", { scope: "world", config: true, type: Boolean, default: true });

  reg("showDamageDialog", { scope: "client", config: true, type: Boolean, default: false });

  reg("applyDamageMode", {
    scope: "world",
    config: true,
    type: String,
    default: "auto",
    choices: {
      auto: "CCA.settings.applyDamageMode.auto",
      confirm: "CCA.settings.applyDamageMode.confirm",
      off: "CCA.settings.applyDamageMode.off",
    },
  });

  reg("autoCriticalInjury", { scope: "world", config: true, type: Boolean, default: true });

  reg("aimedShotEffects", { scope: "world", config: true, type: Boolean, default: true });

  reg("specialShieldEnabled", { scope: "world", config: true, type: Boolean, default: true });

  reg("specialShieldNames", {
    scope: "world",
    config: true,
    type: String,
    default: "^\\s*(bouclier|skin ?weave)\\s*$",
  });

  reg("defeatedStatus", {
    scope: "world",
    config: true,
    type: String,
    default: "none",
    choices: {
      none: "CCA.settings.defeatedStatus.none",
      unconscious: "CCA.settings.defeatedStatus.unconscious",
      dead: "CCA.settings.defeatedStatus.dead",
    },
  });
}

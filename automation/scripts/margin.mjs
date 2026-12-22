export function prepareDamage(data) {
  // Deadlier As A Bullet caps its own margin bonus at the skill rank.
  // Keep its burst rules without adding a second talent bonus.
  if (globalThis.game?.modules?.get("deadlier-as-a-bullet")?.active) {
    data.skillRank = 0;
  }
  Hooks.callAll("cprCombatAutomation.prepareDamage", data);
}

export function addMarginDice(roll, margin) {
  const count = Number.isFinite(margin) ? Math.floor(margin / 5) : 0;
  if (count < 1) return;
  const base = /^(\d+)d6$/i.exec(roll.formula);
  if (roll.isAutofire) {
    // Keep these dice outside the automatic fire multiplier.
    roll.formula += ` + ${count}d6`;
    roll.marginDice = count;
  } else {
    roll.formula = base ? `${Number(base[1]) + count}d6` : `${count}d6 + ${roll.formula}`;
  }
  roll.die = "d6";
  roll.rollTitle = `${roll.rollTitle ?? ""} · Marge +${count}d6`;
}

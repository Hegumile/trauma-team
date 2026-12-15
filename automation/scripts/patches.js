/**
 * Hook the module into the system's own roll pipeline:
 *  - CPRRoll#handleRollDialog : for attack rolls, designate the target first.
 *  - CPRChat.RenderRollCard   : once an attack card is posted, start the workflow.
 * Both wrappers call the original code, so the system behaves as usual.
 */
import { setting, log } from "./constants.js";
import { Bridge } from "./bridge.js";
import { prepareAttack, runAttackWorkflow } from "./workflow.js";

let installed = false;

export function installPatches() {
  if (installed) return;
  const { CPRRoll, CPRAttackRoll, CPRSkillRoll } = Bridge.rolls;
  const { CPRChat } = Bridge;

  const originalDialog = CPRRoll.prototype.handleRollDialog;
  CPRRoll.prototype.handleRollDialog = async function ccaHandleRollDialog(event, actor, item) {
    if (game.world.id === "cyberpunk-universe" && Hooks.call("cyberpunkCanAttack", this, actor, item) === false) {
      return false;
    }
    if (setting("enabled") && this instanceof CPRAttackRoll && !this._cca?.prepared && actor) {
      const proceed = await prepareAttack(this, actor, item);
      if (!proceed) return false;
    }
    const proceed = await originalDialog.call(this, event, actor, item);
    if (proceed && game.world.id === "cyberpunk-universe" && this instanceof CPRSkillRoll
      && event?.cyberpunkCombatAction) {
      this.rollTitle = `${event.cyberpunkCombatAction} · ${this.rollTitle}`;
    }
    return proceed;
  };

  const originalRender = CPRChat.RenderRollCard;
  Bridge.renderRollCard = (roll) => originalRender.call(CPRChat, roll);
  CPRChat.RenderRollCard = function ccaRenderRollCard(roll) {
    const promise = originalRender.call(this, roll);
    if (game.world.id === "cyberpunk-universe") {
      Hooks.callAll("cyberpunkCombatRoll", roll, promise);
    }
    if (setting("enabled") && roll instanceof CPRAttackRoll && !roll._ccaSkip) {
      roll._ccaSkip = true;
      Promise.resolve(promise)
        .then(() => runAttackWorkflow(roll))
        .catch((err) => console.error(err));
    }
    return promise;
  };

  installed = true;
  log("patches installés");
}

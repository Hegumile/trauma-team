import LOGGER from "../utils/cpr-logger.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

export default function overrideRulerFunctions() {
  let dvTables = [];
  Hooks.once("ready", async () => {
    try {
      dvTables = await SystemUtils.GetDvTables();
    } catch (error) {
      LOGGER.warn(error);
    }
  });

  const foundryPrototype = Ruler.prototype._getSegmentLabel;
  Ruler.prototype._getSegmentLabel = function _getSegmentLabel(
    segment,
    totalDistance
  ) {
    const { distance } = segment;
    let returnLabel = foundryPrototype.call(this, segment, totalDistance);
    if (this.user.isSelf) {
      let token = canvas.tokens.controlled["0"];
      if (!token) {
        const ownedTokens = canvas.tokens.ownedTokens.filter(
          (t) =>
            t.actor.constructor.name === "CPRCharacterActor" ||
            t.actor.constructor.name === "CPRMookActor"
        );
        token = ownedTokens.length === 1 ? ownedTokens[0] : false;
      }
      if (token) {
        let DvTable = token.document.getFlag(game.system.id, "cprDvTable");
        if (SystemUtils.UsesStandardDv() && DvTable?.name &&
            DvTable.name !== SystemUtils.GetDvBaseName(DvTable.name)) {
          const table = SystemUtils.FindWeaponDvTable(dvTables, DvTable.name);
          DvTable = SystemUtils.GetDvTableSetting(table);
        }
        if (DvTable && typeof DvTable === "object") {
          const displayTable = DvTable.name.replace(/^DV /, "");
          const table = foundry.utils.duplicate(DvTable.table);
          if (typeof table === "object" && Object.keys(table).length > 0) {
            let DV = 0;
            for (const range of Object.keys(table)) {
              const [start, end] = range.split("_");
              if (
                parseInt(distance, 10) >= parseInt(start, 10) &&
                parseInt(distance, 10) <= parseInt(end, 10)
              ) {
                DV = table[range];
              }
            }
            if (DV > 0) {
              returnLabel = `${returnLabel}\nDV: ${DV} ${displayTable}`;
            }
          }
        }
      } else {
        const noToken = game.i18n.localize("CPR.messages.warningRulerNoToken");
        returnLabel = `${returnLabel}\nDV: ${noToken}`;
      }
    }
    return returnLabel;
  };
}

const foundryValidate = foundry.abstract.DataModel.prototype.validate;
/**
 * Override for the validate function of Foundry's DataModel.
 * If migration is running, always return true.
 * Otherwise, call the original validate function.
 * @param {object} options
 * @returns {boolean} - The result of the validation.
 */
export function validateOverride(options) {
  if (game.cpr.MigrationRunner.needsMigration) return true;
  return foundryValidate.call(this, options);
}

/**
 * Render the primary resource bar (HP) at the top of character tokens
 * instead of the bottom (and move the secondary bar to the bottom so they
 * never overlap if both are enabled).
 */
export function overrideTokenBarPosition() {
  const TokenClass = CONFIG.Token?.objectClass;
  if (!TokenClass?.prototype?._drawBar) {
    LOGGER.warn("Could not override Token._drawBar: class not found.");
    return;
  }

  const originalDrawBar = TokenClass.prototype._drawBar;
  TokenClass.prototype._drawBar = function _drawBar(number, bar, data) {
    const result = originalDrawBar.call(this, number, bar, data);
    if (this.actor?.type === "character" && bar) {
      if (number === 0) {
        bar.position.y = 0;
      } else if (number === 1) {
        const size = canvas.dimensions?.size ?? 100;
        let h = Math.max(size / 12, 8);
        if (this.document.height >= 2) h *= 1.6;
        bar.position.y = this.h - h;
      }
    }
    return result;
  };
}

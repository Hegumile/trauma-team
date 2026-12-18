/**
 * Foundry VTT v14 compatibility for update payloads.
 *
 * Throughout the CPR code base, documents are updated by mutating the live
 * `document.system` TypeDataModel and then passing that same instance back as
 * update data, e.g. `item.update({ system: item.system })` or
 * `actor.updateEmbeddedDocuments("Item", [{ _id, system: item.system }])`.
 *
 * Foundry v14 silently drops such updates when the value is a DataModel
 * instance: nothing is sent to the server, no update hook fires and sheets do
 * not re-render (e.g. the equip/carried glyph never changes, ammo is not
 * saved, ...). Converting the instance to a plain object with its current
 * values restores the previous behaviour; Foundry then diffs it against the
 * stored source and only sends the fields that actually changed.
 */

/**
 * Recursively replace DataModel instances in update data with plain objects.
 *
 * @param {*} value - update data (object, array or primitive)
 * @returns {*} the same structure with DataModel instances serialized
 */
export function cprPlainUpdateData(value) {
  if (value instanceof foundry.abstract.DataModel) return value.toObject(false);
  if (Array.isArray(value)) return value.map((v) => cprPlainUpdateData(v));
  if (value && typeof value === "object" && value.constructor === Object) {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = cprPlainUpdateData(v);
    return out;
  }
  return value;
}

/**
 * Normalize an `updateDocuments` updates array.
 *
 * @param {Array<Object>} updates - the updates passed to Document.updateDocuments
 * @returns {Array<Object>}
 */
export function cprPlainUpdates(updates) {
  if (!Array.isArray(updates)) return updates;
  return updates.map((u) => cprPlainUpdateData(u));
}

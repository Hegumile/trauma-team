# Cyberpunk RED - CORE — Foundry VTT 14.359 compatibility port

Target: Foundry Virtual Tabletop **14.359 Stable 1**.

## v14.359.4 (2026-12-01, not upstream)

- Manifest/download now point to this port's GitHub releases (https://github.com/El1xio/fvtt-trauma-team-v14), so Foundry updates come from the port, never from upstream v0.89.1.

- **Updates silently dropped**: CPR code often mutates `doc.system` and then calls `update({ system: doc.system })` / `updateEmbeddedDocuments("Item", [{ _id, system: item.system }])`. Foundry v14 ignores a DataModel instance passed as update data (nothing sent, no re-render). `CPRItem.updateDocuments` and `CPRActor.updateDocuments` now serialize such instances via `modules/utils/cpr-v14-update-compat.js`. Fixes equip/carried glyph, pin, ammo, reload, cyberdeck, tracked armor, etc.
- **Sheet tabs squeezed**: `.tab.fight-tab` / `.tab.lifepath-tab` / `.tab.cyberware-tab` wrappers forced back to `display:block` at the end of `main.css` (v14 dropped core's `.tab[data-tab].active {display:block}`). Backup: `main.css.bak-20261201`.

## v14.359.3 Foundry default Actor portrait

- New standard Character actors no longer receive CPR's bundled `Default_CPR_Mystery_Man.svg`.
- They now use Foundry's built-in default Actor artwork: `icons/svg/mystery-man.svg`.
- Specialized Actor types (Black ICE, Demon, Container and Mook) keep their dedicated CPR artwork.
- The prototype token continues to inherit the same image as the newly-created Actor.
- Existing Actors are not modified.

## v14.359.2 sidebar regression fix

- Namespaced CPR's legacy `flexrow`, `flexcol`, `flex-center`, and `flex-nowrap` CSS helpers to `cpr-flex*`. Foundry v14 uses similarly named layout helpers throughout its ApplicationV2 UI, including the main sidebar; overriding them globally can make all sidebar applications render at once.
- Added a narrowly-scoped main-sidebar visibility guard for inactive sidebar applications.
- No world-data migration is required for this patch.

## Compatibility work

- Package manifest now targets Foundry 14.359 / generation 14.
- Actor and Item sheets explicitly use Foundry's supported v14 ApplicationV1 bridge (`foundry.appv1`) instead of removed/deprecated global aliases.
- Form applications explicitly use `foundry.appv1.api.FormApplication`.
- Handlebars rendering/template preloading and TextEditor calls use their v14 namespaces.
- UUID resolution uses `foundry.utils.fromUuid`.
- Legacy Dialog construction uses the namespaced AppV1 API.
- The custom CPR Active Effect editor is not registered on v14. Foundry v14 replaced `ActiveEffectConfig` with an ApplicationV2 sheet, so attempting to reuse the old V1 lifecycle is unsafe. Existing Active Effects continue to apply normally and can be edited using Foundry's native v14 Active Effect sheet.

## Important

This port is designed to make the supplied v0.89.1 codebase load safely on Foundry 14.359 while preserving the main Actor, Item, combat, roll, chat, data-model, migration and compendium behavior. The upstream CPR project itself still officially lists Foundry v12 as its supported generation, so test a copy of your world before using this port for a live campaign.

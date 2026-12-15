# Cyberpunk RED - CORE: Foundry VTT 14.359 compatibility build

This package is based on Cyberpunk RED - CORE v0.89.1 and is a local compatibility port for Foundry VTT 14.359.

## Changes applied

- Manifest compatibility targets Foundry VTT 14.359.
- Removed the obsolete `templateVersion` manifest field.
- Removed `CONFIG.ActiveEffect.legacyTransferral`, which was removed by Foundry V14.
- Actor, Item, and Form Application V1 classes explicitly use the supported `foundry.appv1` compatibility namespace.
- The old custom CPR Active Effect configuration sheet is not registered on V14; Foundry's native V14 Active Effect configuration sheet is used instead. The CPR ActiveEffect document class remains enabled.
- Update/download URLs point to this port's GitHub releases (https://github.com/El1xio/fvtt-trauma-team-v14) so Foundry does not overwrite this compatibility build with the upstream v0.89.1 package.

## Important

This is a compatibility port of the supplied v0.89.1 package, not the upstream unreleased 0.93 branch. Foundry's ApplicationV1 compatibility layer remains available in V14 but is deprecated and scheduled for removal in V16.

Back up your Foundry User Data and world before opening a migrated world. Test first with modules disabled.

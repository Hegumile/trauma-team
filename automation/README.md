# Cyberpunk RED – Automatisation du combat

Module pour Foundry VTT v14 (testé pour 14.359 → 14.370) et le système **Cyberpunk RED - CORE v0.89.1-v14.359.3**.

## Déroulement d'une attaque

1. **Le joueur clique sur son arme** (fiche, macro de la barre rapide) comme d'habitude.
2. **Désignation de la cible** : si aucun jeton n'est ciblé, une fenêtre liste les jetons de la scène triés par distance, avec le DV de portée estimé. On peut aussi « Cibler sur la carte » (touche T / double clic droit) ou attaquer « Sans cible ».
3. Le **jet d'attaque du système** est lancé normalement (fenêtre de confirmation, chance, modificateurs, munitions consommées).
4. **Défense proposée au MJ** (réglable) pour chaque cible :
   - **DV de portée**, calculé à partir de la distance et de la table DV de l'arme (table « Autofire » pour le tir automatique) ;
   - **Esquive** : DEX + Évasion + 1d10 avec le jet du système (toujours en mêlée, à distance seulement si REF 8+) ;
   - **DV manuel**, **aucune défense** ou **raté automatique** (couvert, hors de portée…) ;
   - un modificateur de défense et l'option d'ouvrir la fenêtre de jet (chance).
5. **Résultat** : carte TOUCHÉ / RATÉ (l'attaquant doit dépasser la défense).
6. **Jet de dégâts du système** lancé automatiquement : tir visé (tête, jambe, objet tenu), tir automatique (multiplicateur = marge, plafonné par l'arme), munitions spéciales.
7. **Application des dégâts** par le MJ via `_applyDamage` du système : armure (SP), ablation, boucliers, perforation, tête x2, munitions non létales, réductions de dégâts. La carte du système permet d'annuler (« reverse »).
8. **Critiques** : sur 2 six ou plus, +5 dégâts (déjà gérés par le système) et **blessure critique tirée et ajoutée** (table tête ou corps).
   **Tir visé jambe** : Jambe cassée si les dégâts traversent l'armure. **Objet tenu** : la cible lâche l'objet.
9. **0 PV** : message « mortellement blessé » et statut optionnel pour les PNJ.
10. **Grenades et roquettes** (arme chargée de munitions « grenade » ou « roquette » : arme de lancer, lance-grenades, lance-roquettes) :
    - on vise une **case**, pas une personne (clic sur la carte avec aperçu de la zone, ou centré sur un jeton) ;
    - DV selon la distance jusqu'à la case ; en cas d'échec, le MJ choisit où l'explosif tombe dans la zone de 10 m × 10 m (sur la carte ou case aléatoire) ;
    - la zone d'explosion (10 m × 10 m, 5 × 5 cases, réglable) s'affiche sur la carte de tous les joueurs ;
    - le MJ valide les jetons touchés : subit l'explosion, esquive (REF 8+, doit battre le jet d'attaque) ou protégé ;
    - **un seul jet de dégâts** appliqué à chaque victime (boucliers et explosifs gérés par le système, critiques pour chacun) ;
    - grenades sans dégâts (flash, fumigène, lacrymogène, sommeil, poison, biotoxine, IEM) : pas de jet de dégâts, l'effet de la munition est affiché avec la liste des personnes touchées.
11. **Tir de suppression** : chaque cible fait VOL + Concentration + 1d10 contre le jet ; en cas d'échec elle doit se mettre à couvert.

## Réglages (Configuration → Paramètres des modules)

- Qui choisit la défense : MJ / joueur propriétaire de la cible / automatique
- Délai de réponse, esquive à distance REF 8+
- Dégâts automatiques ou bouton, fenêtre de jet de dégâts
- Application des dégâts : automatique / après confirmation du MJ / désactivée
- Blessures critiques automatiques, effets des tirs visés, statut des PNJ à 0 PV

## Règle maison : parade (v1.5.0, `scripts/defense.js`)

Contre une attaque de mêlée faite **avec une arme** (pas aux poings ni en arts martiaux), la fenêtre de défense propose **Parer** si le défenseur a une arme de mêlée équipée (ou une cyberarme de mêlée installée) : DEX + compétence de l'arme (ex. Arme de mêlée) + 1d10 contre le jet d'attaque, avec le choix de l'arme. En mode automatique, la parade est choisie si elle est en moyenne meilleure que l'esquive. Le hook `attackResolved` transmet `defenseMode` ; cpr-combat-fx joue un choc de lames pour une parade réussie.

## Dé de défense supplémentaire (v1.6.0)

Case à cocher dans la fenêtre de défense : ajoute **+1d10** (lancé dans le chat) à la valeur de défense, quel que soit le moyen choisi (esquive, parade, DV de portée, DV manuel). Sans effet sur « Aucune défense » / « Raté automatiquement ».

## Règle maison : boucliers spéciaux (v1.3.0, `scripts/special-shield.js`)

Toute armure **équipée** dont le nom correspond au réglage « Noms des boucliers spéciaux » (par défaut `Bouclier` ou `Skin Weave`, jamais un bouclier normal du système) fonctionne comme un champ de force :

| Arme | Effet |
|---|---|
| Toutes les armes (tir, rafale, explosif…) | arrêtées : aucun dégât, bouclier intact |
| Corps à corps (armes blanches, contondantes, poings, arts martiaux) | passent au travers : dégâts normaux, les autres armures comptent toujours |
| Pistolet très lourd | le bouclier perd **1 SP** (tête et corps ensemble), personnage intact |
| Machette | 1d100 ≤ 50 : le bouclier perd **1 SP**, puis 1d100 ≤ 10 : 1d6 dégâts directs au personnage ; sinon la lame glisse |

Quand le SP du bouclier tombe à 0, il ne protège plus et les règles normales s'appliquent. Une carte de chat détaille chaque résolution. La règle ne s'applique qu'aux dégâts passés par l'automatisation (pas au bouton « Appliquer les dégâts » du système).

## Notes

- Le module réutilise les jets, cartes de chat et calculs du système : pas de règles réécrites.
- Un MJ doit être connecté pour appliquer les dégâts aux jetons qui n'appartiennent pas à l'attaquant (sinon une carte « Dégâts en attente » est créée pour le MJ).
- API : `game.modules.get("cpr-combat-automation").api`.

## Hooks publics (pour modules d'effets, ex. cpr-combat-fx)

- `cprCombatAutomation.attackResolved` — client de l'attaquant, une fois par cible : `{ actor, item, attackerToken, targetToken, targetTokenDoc, attackType, isRanged, location, hit, margin, critSuccess, critFail }`
- `cprCombatAutomation.suppressiveFire` — client de l'attaquant : `{ actor, item, attackerToken, targetToken, targetTokenDoc, pinned }`
- `cprCombatAutomation.explosion` — client de l'attaquant : `{ actor, item, attackerToken, sceneId, point, intended, ammoType, ammoVariety, damaging, victimUuids }`
- `cprCombatAutomation.damageApplied` — là où les dégâts sont appliqués (MJ) : `{ actor, tokenDoc, damage, attackType, hpBefore, hpAfter, hpLoss, blockedByShield, mortallyWounded }`
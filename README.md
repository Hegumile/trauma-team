# Trauma Team — Ligne rouge

Système autonome pour Foundry VTT 14.366. Le moteur Cyberpunk RED et le jeu solo sont intégrés dans le même système.

## Installation

Dans Configuration, Systèmes de jeu, Installer un système, utiliser le manifest de la dernière release.

https://github.com/Hegumile/trauma-team/releases/latest/download/system.json

Créer un nouveau monde avec le système « Trauma Team — Ligne rouge ». Le menu se lance à la connexion du MJ. Dice So Nice est une dépendance déclarée, activée automatiquement dans ce nouveau monde. Les dés CRPQWL jaunes du MJ de Cyberpunk 2070 sont appliqués une fois par utilisateur. Leur personnalisation ultérieure reste disponible.

Le système contient les six agents, les portraits casqués et sans casque, les clients, les armes et implants, les règles de jets et dégâts, les scènes tactiques, les niveaux procéduraux, le bullet hell, les soins par réflexe et timing, la carte de dispatch, les musiques et sons locaux, l’éditeur de dialogues, de missions et de niveaux.

Les contrats, dialogues et médias enregistrés dans Cyberpunk 2070 au 15 décembre 2026 sont intégrés comme configuration initiale. Un nouveau monde commence une nouvelle partie. Les scènes et acteurs des missions sont générés par le système. Les journaux, comptes et scènes de JDR étrangers au jeu solo ne sont pas inclus.

## Développement

Les sources JavaScript sont incluses. Le moteur amont est dérivé de Cyberpunk RED CORE v0.89.1-v14.359.4, Project Red Team et port v14 El1xio, sous GPL v3. Voir UPSTREAM.md et les notices conservées dans les sources. Les marques et médias conservent leurs droits respectifs. Le texte GPL couvre le code, sans relicencier les médias.

Créer un tag correspondant à la version du manifest pour publier les deux fichiers system.json et trauma-team.zip avec GitHub Actions.

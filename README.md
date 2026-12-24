<div align="center">
  <img src=".github/ligne-rouge.svg" width="100%" alt="Trauma Team — Ligne rouge">
  <img src="solo/assets/menu-trauma-team.png" width="100%" alt="Un agent casqué devant l’emblème rouge de Trauma Team">
  <p><strong>Night City &nbsp; / &nbsp; Sauvetage tactique en solo &nbsp; / &nbsp; Foundry VTT 14 &nbsp; / &nbsp; Français &nbsp; / &nbsp; v1.5.0</strong></p>
  <a href="#installation"><strong>Installer le jeu</strong></a> &nbsp; · &nbsp;
  <a href="#fonctionnalités">Nouveautés</a> &nbsp; · &nbsp;
  <a href="solo/README.md">Guide de terrain</a> &nbsp; · &nbsp;
  <a href="solo/README.md#créer-un-récit">Créer une campagne</a> &nbsp; · &nbsp;
  <a href="https://github.com/Hegumile/trauma-team/releases/latest">Dernière version</a>
</div>

## À la tête d’une équipe de Trauma Team

Dans **Trauma Team — Ligne rouge**, tu incarnes le nouveau superviseur d’une équipe de Trauma Team à Night City. Tu es responsable des opérations de secours en zone hostile, de la préparation des missions à l’évacuation des clients.

Pour chaque contrat, tu sélectionnes **trois agents parmi six** selon leurs spécialités, tu répartis leur équipement et tu pilotes la Navi jusqu’à la zone d’intervention. Au sol, tu coordonnes les déplacements et les tirs au tour par tour, tu prodigues les soins d’urgence et tu organises l’extraction.

Entre les missions, tu dépenses tes primes à l’armurerie et tu découvres l’histoire de ton équipe au fil de dialogues à embranchements.

Cette campagne solo pour **Foundry VTT 14** associe gestion d’équipe, combat tactique et roman visuel dans l’univers de **Cyberpunk RED**.

## Installation

1. Dans Foundry VTT 14, ouvre **Configuration → Systèmes de jeu → Installer un système**.
2. Colle cette adresse dans le champ **URL du manifeste**, puis clique sur **Installer**.

   ```text
   https://github.com/Hegumile/trauma-team/releases/latest/download/system.json
   ```

3. Accepte l’installation de **Dice So Nice** si Foundry te la propose.
4. Crée un nouveau monde avec **Trauma Team — Ligne rouge**. Laisse le canevas activé et connecte-toi comme **MJ**. Le menu s’ouvre automatiquement : choisis **Nouvelle partie** puis ta difficulté (**Recrue**, **Standard** ou **Vétéran**).

> [!TIP]
> Pendant le transit médical, sélectionne le module demandé (`1` Hémostase, `2` Ventilation, `3` Perfusion, `4` Défibrillateur), puis appuie sur `Espace` au signal **MAINTENANT**.

## Compose ton équipe

| <img src="solo/assets/portraits/rook-secours.png" width="115" alt="Rook"> | <img src="solo/assets/portraits/suture-secours.png" width="115" alt="Suture"> | <img src="solo/assets/portraits/echo-secours.png" width="115" alt="Echo"> | <img src="solo/assets/portraits/patch-secours.png" width="115" alt="Patch"> | <img src="solo/assets/portraits/fuse-secours.png" width="115" alt="Fuse"> | <img src="solo/assets/portraits/kite-secours.png" width="115" alt="Kite"> |
|:---:|:---:|:---:|:---:|:---:|:---:|
| **Rook** | **Suture** | **Echo** | **Patch** | **Fuse** | **Kite** |
| Assaut | Médecin | Éclaireuse | Secours mobile | Appui lourd | Infiltration |

Choisis trois agents au dispatch. **Suture et Patch** identifient les victimes (assurées ou non) et peuvent stabiliser le client sur place pour arrêter le compte à rebours.

- **Armurerie du dispatch** · après chaque sortie, dépense tes primes dans [l’armurerie](solo/README.md#armurerie-du-dispatch) : équipements spécialisés par agent et dotations communes (lampe, liaison Smartgun, radio), transférables via la réserve.
- **Équipement secondaire en cabine** · pendant la minute d’approche dans la Navi, équipe chaque agent d’un consommable ou module tactique (*Kit médical*, *Munitions*, *Optiques*, *Cryostabilisateur*, *Exo-jambières*, *Viseur de précision*, *Accélérateur neural* ou *Station de triage*), chacun avec ses bonus et contreparties.
- **Humanité et suivi du personnel** · tes décisions de triage sur le terrain influencent l’humanité de chaque agent (de *Équilibré* à *Pré-cyberpsychose*, voire *Démission*).

## Du décollage au débriefing

| Phase | Objectif | Commandes |
| --- | --- | --- |
| **Approche finale (Navi)** | En cabine (1 min), attribue l’équipement secondaire de chaque agent avant l’atterrissage. | Clic sur chaque agent · décompte auto |
| **Intervention** | Repère et identifie le client, profite des couverts, gère les obstacles et ouvre un chemin de repli. | Clic gauche ou rectangle de sélection, clic droit pour agir, `1` `2` `3`, `M` déplacer, `T` tirer, `R` recharger, `Début (Home)` recentrer |
| **Extraction** | Ramène le client jusqu’à la zone verte, ou évacue directement si tous les hostiles sont neutralisés et le client porté et stabilisé. | **Embarquer le client** / **Extraction** / **Extraction d’urgence** |
| **Transit médical** | Sélectionne le module adapté à l’alerte et déclenche l’impulsion dans la zone verte. | `1` Hémostase · `2` Ventilation · `3` Perfusion · `4` Défibrillateur · puis `Espace` |

Le débriefing calcule ta prime (selon l’intégrité du client et les interventions effectuées) et reprend le récit.

## Fonctionnalités

### Factions et IA tactique

Chaque mission tire un gang parmi **8 factions de Night City**, chacune associée à ses quartiers, son armement (armes Tech, Smart, rafales, mêlée implantée) et ses comportements tactiques (assaut brutal, contournement, tir de précision, suppression, embuscade, grenades, jets de moral et fuite).

| <img src="solo/assets/gangs/maelstrom-top.png" width="70" alt="Maelstrom"> | <img src="solo/assets/gangs/tyger-claws-top.png" width="70" alt="Tyger Claws"> | <img src="solo/assets/gangs/valentinos-top.png" width="70" alt="Valentinos"> | <img src="solo/assets/gangs/sixth-street-top.png" width="70" alt="6th Street"> | <img src="solo/assets/gangs/voodoo-boys-top.png" width="70" alt="Voodoo Boys"> | <img src="solo/assets/gangs/animals-top.png" width="70" alt="Animals"> | <img src="solo/assets/gangs/scavengers-top.png" width="70" alt="Scavengers"> | <img src="solo/assets/gangs/arasaka-top.png" width="70" alt="Arasaka"> |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Maelstrom | Tyger Claws | Valentinos | 6th Street | Voodoo Boys | Animals | Scavengers | Arasaka |

### Combat et terrain

- **Actions contextuelles** · s’appuyer aux angles de mur pour prendre le couvert, **pousser les caisses** (*Rook*, *Fuse*) ou **franchir les obstacles** (*Echo*, *Kite*).
- **Triage et soins de terrain** · soins d’urgence sur alliés, identification de plusieurs victimes sur site (assurées ou non) avec choix d’intervention impactant primes et humanité.
- **Menaces dynamiques** · grenades ennemies avec zone de souffle visible, tirs automatiques en rafales, tourelle et tests de moral ennemis avec fuite possible.
- **Confort de jeu** · sélection de groupe au clic-glissé, brouillard de guerre, tuiles raccordées par quartier, traceurs, traces de sang temporaires et caméra tactique auto-cadrée.

### Récit, tutoriels et modes de jeu

- **3 difficultés** · **Recrue** (tirs ennemis −2, +30 % de temps en soins), **Standard** et **Vétéran** (tirs ennemis +2, −20 % de temps en soins).
- **Tutoriel guidé et lexique intégré** · parcours pas à pas (test radio, dispatch, terrain, transit médical) et **Lexique** consultable en cliquant sur les termes soulignés dans les dialogues.
- **Ambiance sonore dédiée** · cabine de la Navi (moteurs, gyro, volets), poste médical mixé, bruitages de tirs et voix d’impact.
- **Notification de mise à jour** · alerte discrète en jeu lorsqu’une nouvelle version est publiée sur GitHub.
- **Outils de création (édition locale de développement)** · [éditeur narratif](solo/README.md#créer-un-récit) (embranchements, marqueurs, portraits avec/sans casque, lexique, export/import JSON), [éditeur de niveaux et créateur de missions](solo/README.md#créer-un-niveau-et-un-contrat), missions aléatoires et réglage/test des soins.

<details>
<summary><strong>Installation locale et développement</strong></summary>

La branche <code>main</code> contient les évolutions en cours. Le manifeste ci-dessus installe la dernière version publiée, qui peut différer de cette présentation.

Le manifeste installe l’édition joueur (préparée par [package-player.cjs](.github/package-player.cjs)), sans les éditeurs, les commandes de débogage ni l’entraînement aux soins.

Pour essayer les sources, place le dépôt dans <code>Data/systems/trauma-team</code> et vérifie que <a href="system.json">system.json</a> se trouve à la racine de ce dossier. Redémarre Foundry et crée un monde de test. Le manifeste indique Foundry 14.359 comme version minimale. Le projet est développé sur 14.366.

Avec Node.js 22, lance les tests à la racine du dépôt :

```sh
node --test solo/tests/*.test.mjs
```

Le [workflow de publication](.github/workflows/release.yml) produit `system.json` et `trauma-team.zip` à partir d’un tag `v…` correspondant à la version et à l’URL de téléchargement du manifeste.

</details>

## Crédits et licence

**Guilhem** · Trauma Team — Ligne rouge<br>
**The Project Red Team** · Cyberpunk RED CORE<br>
**El1xio** · Portage Foundry VTT 14

Le moteur intégré dérive de [Cyberpunk RED CORE v0.89.1-v14.359.4](UPSTREAM.md). Le code est sous [GPL v3](LICENSE). Les marques, illustrations, musiques et sons restent soumis aux droits de leurs titulaires respectifs. Voir les [crédits des médias](solo/README.md#visuels) et les [crédits audio de la cabine](solo/assets/cabin/README.md).

<div align="center">
  <img src=".github/ligne-rouge.svg" width="100%" alt="Trauma Team — Ligne rouge">
  <img src="solo/assets/menu-trauma-team.png" width="100%" alt="Un agent casqué devant l’emblème rouge de Trauma Team">
  <p><strong>Night City &nbsp; / &nbsp; Sauvetage tactique en solo &nbsp; / &nbsp; Foundry VTT 14 &nbsp; / &nbsp; Français</strong></p>
  <a href="#installation"><strong>Installer le jeu</strong></a> &nbsp; · &nbsp;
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
4. Crée un nouveau monde avec **Trauma Team — Ligne rouge**. Laisse le canevas activé et connecte-toi comme **MJ**. Le menu s’ouvre automatiquement. Choisis **Nouvelle partie**.

> [!TIP]
> Pendant les soins, choisis le module adapté à l’alerte, puis appuie sur Espace au signal **MAINTENANT**.

## Compose ton équipe

| <img src="solo/assets/portraits/rook-secours.png" width="115" alt="Rook"> | <img src="solo/assets/portraits/suture-secours.png" width="115" alt="Suture"> | <img src="solo/assets/portraits/echo-secours.png" width="115" alt="Echo"> | <img src="solo/assets/portraits/patch-secours.png" width="115" alt="Patch"> | <img src="solo/assets/portraits/fuse-secours.png" width="115" alt="Fuse"> | <img src="solo/assets/portraits/kite-secours.png" width="115" alt="Kite"> |
|:---:|:---:|:---:|:---:|:---:|:---:|
| **Rook** | **Suture** | **Echo** | **Patch** | **Fuse** | **Kite** |
| Assaut | Médecin | Éclaireuse | Secours mobile | Appui lourd | Infiltration |

Choisis trois agents au dispatch. **Suture et Patch** peuvent stabiliser le client sur place et arrêter le compte à rebours. Après chaque sortie, dépense tes primes à [l’armurerie](solo/README.md#armurerie-du-dispatch) et répartis les équipements entre les agents.

## Du décollage au débriefing

| Phase | Objectif | Commandes |
| --- | --- | --- |
| **Approche** | Pilote la Navi entre les appareils cerclés d’orange. | Flèches, `ZQSD` ou clic |
| **Intervention** | Repère le client, utilise les couverts et ouvre un chemin de repli. | `1` `2` `3` pour sélectionner, `M` pour bouger, `T` pour tirer, `R` pour recharger (toute l’action) |
| **Extraction** | Porte le client jusqu’à la zone verte. | **Embarquer le client** |
| **Transit médical** | Sélectionne le module demandé et déclenche l’impulsion dans la zone verte. | `1` `2` `3` puis `Espace` |

Le débriefing calcule ta prime et reprend le récit. Dans l’édition de développement locale, pour écrire ta propre campagne, relie les [dialogues à embranchements](solo/README.md#créer-un-récit) à tes [niveaux et contrats](solo/README.md#créer-un-niveau-et-un-contrat).

<details>
<summary><strong>Installation locale et développement</strong></summary>

La branche <code>main</code> contient les évolutions en cours. Le manifeste ci-dessus installe la dernière version publiée, qui peut différer de cette présentation.

Le manifeste installe l’édition joueur, sans les éditeurs, les commandes de débogage ni l’entraînement aux soins.

Pour essayer les sources, place le dépôt dans <code>Data/systems/trauma-team</code> et vérifie que <a href="system.json">system.json</a> se trouve à la racine de ce dossier. Redémarre Foundry et crée un monde de test. Le manifeste indique Foundry 14.359 comme version minimale. Le projet est développé sur 14.366.

Avec Node.js 22, lance les tests à la racine du dépôt.

```sh
node --test solo/tests/*.test.mjs
```

Le [workflow de publication](.github/workflows/release.yml) produit `system.json` et `trauma-team.zip` à partir d’un tag `v…` correspondant à la version et à l’URL de téléchargement du manifeste.

</details>

## Crédits et licence

**Guilhem** · Trauma Team — Ligne rouge<br>
**The Project Red Team** · Cyberpunk RED CORE<br>
**El1xio** · Portage Foundry VTT 14

Le moteur intégré dérive de [Cyberpunk RED CORE v0.89.1-v14.359.4](UPSTREAM.md). Le code est sous [GPL v3](LICENSE). Les marques, illustrations, musiques et sons restent soumis aux droits de leurs titulaires respectifs. Voir les [crédits des médias](solo/README.md#visuels).

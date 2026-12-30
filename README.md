<div align="center">
  <img src="images/menu.png" width="100%" alt="Écran d’accueil de Trauma Team, Ligne rouge">
  <h1>Trauma Team · Ligne rouge</h1>
  <p><strong>Sauvetage tactique en solo à Night City · Windows · Français</strong></p>
  <p><a href="https://github.com/Hegumile/trauma-team/releases/latest/download/TraumaTeam.zip"><strong>Télécharger le jeu</strong></a> · <a href="https://github.com/Hegumile/trauma-team/releases">Toutes les versions</a></p>
</div>

Tu diriges une équipe de Trauma Team. Choisis tes contrats et tes trois agents, prépare leur équipement dans la Navi, sors le client de la zone hostile au tour par tour, puis garde-le en vie jusqu’à l’hôpital.

## Installer

1. [Télécharge TraumaTeam.zip](https://github.com/Hegumile/trauma-team/releases/latest/download/TraumaTeam.zip).
2. Clic droit sur le fichier, puis **Extraire tout**.
3. Ouvre le dossier `TraumaTeam` et lance `TraumaTeam.exe`.

Il faut Windows 64 bits. Foundry VTT n’est plus nécessaire.

> [!NOTE]
> Le jeu n’est pas signé : Windows peut afficher « Windows a protégé votre ordinateur ». Clique sur **Informations complémentaires**, puis sur **Exécuter quand même**.

**Mettre à jour** : le jeu vérifie au lancement s’il existe une nouvelle version et propose de l’installer depuis l’écran d’accueil. Tu peux aussi télécharger le zip et remplacer l’ancien dossier. Ta partie est conservée à part, dans `%LOCALAPPDATA%\TraumaTeam-Joueur`.

## En images

| Dispatch | Extraction |
| --- | --- |
| <img src="images/preparation.png" alt="Carte de Night City, contrat et choix des trois agents"> | <img src="images/combat.png" alt="Combat au tour par tour près de la Navi"> |

<img src="images/triage.png" width="100%" alt="Soins du client pendant le transit médical">

## Commandes principales

| Touche | Action |
| --- | --- |
| `1` `2` `3` | Choisir un agent |
| `M` / `T` / `R` | Se déplacer / tirer / recharger |
| `O` | Vigilance |
| `Espace` | Fin du tour, ou impulsion pendant les soins |
| `ZQSD`, molette, `Début` | Déplacer la carte, zoomer, recentrer |
| `F1` | Didacticiel |

## Code source

Le jeu est sous [licence GPL v3](LICENSE). Pour jouer, tu n’en as pas besoin : le code de chaque version est joint à part, dans `TraumaTeam-source.zip`. Pour le compiler sous Windows, avec [Rust](https://rustup.rs) (chaîne `stable-x86_64-pc-windows-gnu`) :

```powershell
cargo build --release --features joueur
```

Les musiques ne sont pas dans ce zip : copie le dossier `assets\musique` du jeu.

## Ancienne version Foundry VTT

La version pour Foundry VTT 14 n’évolue plus. Elle reste disponible dans la [version 1.6.0](https://github.com/Hegumile/trauma-team/releases/tag/v1.6.0).

## Crédits

**Hegumile** · Trauma Team, Ligne rouge<br>
**The Project Red Team** et **El1xio** · Cyberpunk RED CORE pour Foundry VTT, dont le jeu reprend des règles et des données (GPL v3)<br>
**macroquad** · moteur graphique (MIT / Apache 2.0)

Projet de fan non officiel. Les marques, illustrations, musiques et sons restent soumis aux droits de leurs titulaires respectifs.

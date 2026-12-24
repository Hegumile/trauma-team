# Trauma Team — Ligne rouge · Guide de terrain

[Retour à l’accueil](../README.md) · [Installation](../README.md#installation) · [Armurerie](#armurerie-du-dispatch) · [Éditeur narratif](#créer-un-récit)

## Installation et lancement

Installe le système autonome **Trauma Team — Ligne rouge** puis connecte-toi comme MJ dans un nouveau monde. Le menu s’ouvre automatiquement. Utilise le bouton **Trauma Team** pour le rouvrir, reprendre ta partie ou lancer l’éditeur narratif.

À l’atterrissage, le jeu affiche automatiquement une scène Foundry avec des murs, des couverts, un point d’extraction et les jetons de la mission. Le canevas doit être activé. Retourner au menu, quitter ou embarquer le client restaure la scène précédente.

Foundry conserve en interne les acteurs RED, les blessures, les munitions et l’ablation de la mission. Le terminal solo masque les commandes et les fiches de personnage.

## Une sortie

- **Dispatch** · choisis le contrat sur la carte ou dans le sélecteur. Compose une équipe de trois agents parmi six. Les cartes indiquent les armes, l’armure, les implants et les caractéristiques.
- **Préparation dans la Navi** · 1 minute pour toutes les difficultés. Choisis un équipement secondaire par agent. Les médecins commencent avec un kit de soin, les éclaireurs avec des optiques et les autres avec des munitions. Les cryostabilisateurs se cumulent (+2 tours chacun), mais chaque porteur perd 1 MOUV. Le délai continue dans le menu. Débarque immédiatement ou laisse le décompte valider ton choix.
- **Exploration** · sélectionne un allié avec un clic gauche ou maintiens le clic gauche et trace un rectangle autour de plusieurs agents. Fais un clic droit sur une case bleue pour les y envoyer ensemble. Un cadre vert à coins blancs repère chaque agent sélectionné. Clique sur une case vide hors de la zone bleue pour annuler la sélection. Le groupe s’arrête au premier contact. Pour revenir à un seul agent, clique sur son nom ou utilise sa touche numérique. Les contrats Argent, Or et Platine donnent respectivement 44, 40 et 36 tours pour stabiliser le client ou le mettre à bord. Une stabilisation réussie supprime le compte à rebours. Hors combat, « Fin du tour d’équipe » dépense un tour après les déplacements et actions de l’équipe. Le contact lance l’initiative et un tour est décompté à chaque cycle complet des agents et des hostiles. Tu peux réfléchir aussi longtemps que tu veux.
- **Combat** · chaque agent a son tour selon son initiative, avec son mouvement et une action. Le mouvement peut être fractionné. Chaque combattant fait au plus un tir pendant son tour, ou deux avec une arme de cadence 2. Une arme automatique affiche une rafale pour chaque tir résolu. Viser la tête utilise toute l’action d’attaque. Un personnage avec RÉF 8 peut basculer sa défense entre portée et esquive. Les murs et les obstacles pleins bloquent les tirs.
- **Atterrissage** · La Navi descend sur la plateforme pendant le chargement. La tourelle et les jets de combat attendent que la carte soit affichée. La Navi mesure 1,5 × 3,5 cases et bloque les 2 × 4 cases qu’elle recouvre.
- **Test des soins (édition développeur uniquement)** · Depuis l’accueil ou les paramètres, essaie une alerte sur un client fictif à 50 % avec les valeurs actuelles. Reviens aux paramètres pour ajuster ou enregistrer.
- **Extraction** · trouve le client, approche-toi et prends-le en charge. La personne qui le transporte se déplace plus lentement. Suture et Patch peuvent tenter un jet de stabilisation pour améliorer son intégrité. Si tous les hostiles sont neutralisés et que le client est porté et stabilisé, clique sur **Extraction** depuis n’importe quelle case pour passer aux soins. Sinon, ramène le client au contact de la Navi, diagonales comprises, puis clique sur **Embarquer le client**. L’évacuation reste possible pendant le dernier tour.
- **Paramètres des soins (édition développeur uniquement)** · depuis l’accueil ou entre deux alertes, règle le temps de réaction, la durée du passage, la largeur de la cible et les variations d’intégrité. Le profil **Par défaut** double les deux durées par rapport à **Original**. **Détente** indique le bon module et laisse le choix sans limite de temps. Tu peux aussi automatiser l’impulsion. Clique sur **Enregistrer** pour conserver tes réglages sur cet appareil.
- **Transit médical** · arme le moniteur et surveille le scanner du client. À l’alerte, sélectionne l’injecteur hémostatique (1), le masque respiratoire (2), la pompe de perfusion (3) ou le défibrillateur (4). Superpose les anneaux, aligne les poumons, vise le segment vert de pression ou synchronise la décharge sur le pic vert. Clique sur l’écran ou appuie sur Espace au signal **MAINTENANT**. L’intégrité monte si tu réussis le geste. Une mauvaise sélection, un geste mal placé ou un délai dépassé la font baisser. Le débriefing met à jour la prime et reprend la scène narrative prévue.

Les touches **1**, **2**, **3** sélectionnent un agent lors de l’exploration. **M** active le déplacement, **T** prépare le tir (clic droit sur la cible pour tirer) et **R** recharge l’arme. Recharger consomme toute l’action de l’agent. Les trois agents peuvent traverser et occuper la même case. Sélectionne-les dans le panneau ou clique à nouveau sur leur case pour changer d’agent. Les tirs déclenchent un effet de bouche et un traceur. Les pertes de PS produisent une projection et une trace de sang sur la scène pour la durée de la sortie. Les animations respectent le réglage de réduction des mouvements du navigateur.

La caméra se centre entre les agents valides et ajuste le zoom au champ visible. Utilise la **molette** pour zoomer ou dézoomer. Approche la souris des bords de la carte (pour aller à droite, place le pointeur au bord de l’écran, après le panneau) pour faire défiler la vue. La touche **Début (Home)** recentre la caméra sur le groupe. Un déplacement, un tir ou un contact rétablit automatiquement le cadrage tactique. Les bords des tuiles de couloir se raccordent aux cases voisines. Les zones inexplorées restent voilées et les ennemis apparaissent dès qu’ils entrent dans le champ de vision de l’équipe. Les sprites se tournent avant de partir ou de tirer. Les repères indiquent le type de contrat. Si plusieurs missions partagent un quartier, clique à nouveau sur son repère pour les parcourir. Le dispatch utilise la carte NightCity.io fournie dans `Data/Images/Cyberpunk/8UCPckO.jpg`.

## Armurerie du dispatch

Ouvre **Armurerie · Dotations** avant le départ. Sélectionne un agent pour voir quatre achats adaptés à son rôle et trois communs à l’équipe (lampe, liaison Smartgun et radio). Chaque fiche indique le gain en extraction. Les bonus identiques ne se cumulent pas.

Les primes financent les achats. Un achat équipe immédiatement l’agent. Pour transférer une pièce, utilise **Remettre en réserve**, puis **Attribuer** sur un autre agent habilité. Une pièce remplacée retourne automatiquement en réserve. Les anciens achats hors sélection restent utilisables via **Ancienne réserve**.

## Son

Le bouton **Son** coupe ou réactive la bande-son de la partie. Dans l’édition développeur, **Musique et pointeur**, depuis le menu principal, accepte les fichiers audio du monde et un pointeur local au format PNG ou CUR. Pour des pistes officielles, place tes fichiers de l’Original Score dans Data, puis choisis les deux pistes via **Parcourir**. Les boutons et les pas ont des sons originaux, et la musique change automatiquement entre les menus et le terrain. En mode DEV, pour utiliser tes enregistrements, indique leurs chemins dans **Paramètres → Configurer les paramètres → Trauma Team — Ligne rouge**. Renseigne un chemin relatif à `Data`, par exemple `audio/ligne-rouge/ambiance.ogg`, dans les quatre champs **Musique des menus**, **Musique d’exploration**, **Son des boutons** et **Son des pas**. CD Projekt propose le score original à ses joueurs via [My Rewards](https://www.cyberpunk.net/en/myrewards).

Les tirs reprennent le fichier `long-gun-shot-fx.wav` utilisé dans le monde Cyberpunk 2070. Chaque traceur déclenche un coup sonore. Une rafale joue les coups successivement au rythme des éclairs de bouche.

## Référence de règles

Les pages indiquées renvoient au livre de règles de Cyberpunk RED.

| Élément | Pages du livre |
| --- | --- |
| Points de santé, compétences de personnage | 79, 81–89 |
| Initiative, déplacement, action, cadence et tir visé | 168–170 |
| Attaques à distance, portée et esquive | 171–173 |
| Tableau des SD de chaque famille au tir simple | 173 (177 dans le fichier PDF) |
| Couvert, armure, blessures et ablation | 182, 186–188 |
| Stabilisation et seuils de soins | 222–223 |

Les dés et armures sont ceux du système RED. Un jet peut demander un deuxième d10 sur un 1 ou un 10. Une esquive est un jet opposé, et une arme de cadence 2 peut effectuer un deuxième tir. Les jets liés aux attaques des PNJ restent invisibles en solo. Les cases bloquantes représentent des obstacles fixes. Pour cette boucle solo, les combattants à 0 PS sont retirés de la file active. Le transport du client, sa jauge d’intégrité et les deux minijeux restent des règles de mission. Quand les extensions sont disponibles, `cpr-combat-automation` traite les dégâts et `cpr-combat-fx` ajoute ses propres effets. L’extension facultative `deadlier-as-a-bullet` peut aussi appliquer son modificateur de dégâts aux tirs concernés.

## Créer un récit

1. Ouvre **Éditeur narratif** depuis le menu. Ajoute une scène dans la colonne de gauche, puis saisis son titre, son personnage et son dialogue.
2. Choisis une **Scène de départ**. Pour chaque branche, ajoute un choix, son texte et sa destination.
3. Dans **Transition**, choisis un contrat précis, **Mission aléatoire** pour tirer un seul appel ou **Dispatch libre** pour laisser le joueur choisir. Après le débriefing, le récit rejoint la scène de réussite ou d’échec du contrat. Si elle est vide, il reprend à la **Destination** du choix.
4. Si tu veux garder une décision en mémoire, saisis un nom comme `promesse` dans **Poser le marqueur**. Sur un choix ultérieur, mets `promesse` dans **Marqueur requis** pour n’afficher ce choix qu’après la décision. Le marqueur `sauvetage` est posé automatiquement quand la dernière sortie réussit.
5. Utilise **Parcourir** pour choisir un décor et, si tu veux, un **Portrait du personnage**. Choisis l’entrée depuis la gauche ou la droite. Une image transparente fonctionne le mieux pour les portraits détourés. Pour partager une campagne avec ses images, copie aussi celles-ci en conservant leurs chemins relatifs à `Data`.
6. **Aperçu** joue le dialogue depuis la scène sélectionnée avec des marqueurs de départ vides. Tu peux y simuler la réussite ou l’échec de chaque mission. **Enregistrer** publie le brouillon pour les prochaines nouvelles parties. Une partie en cours garde sa propre version de la campagne.

Pour enrichir le **Lexique**, sélectionne un mot ou une expression dans le dialogue, clique sur **Ajouter la sélection au lexique** et saisis sa définition. Le marquage couvre toutes les occurrences du terme dans cette scène. Pour le faire découvrir dans une autre branche, marque-le aussi dans la scène correspondante. La définition est partagée entre ces scènes. En jeu, chaque terme rejoint le lexique dès la première scène lue où il est marqué. Clique sur le terme souligné ou sur **Lexique** pour le consulter. L’aperçu a son propre lexique temporaire.
7. Utilise **Exporter JSON** pour garder une copie ou réutiliser le récit dans un autre monde. **Importer JSON** charge un fichier dans le brouillon. Clique ensuite sur **Enregistrer** pour l’utiliser.

**Mission aléatoire** tire une priorité, un prénom et un nom pour le client, un quartier et des alertes médicales. La fiche de mission affiche le nom du client sans portrait. Le niveau est tiré parmi les plans enregistrés et la génération procédurale. La priorité fixe la prime, le nombre d’hostiles et le délai. Le tirage reste identique après une reprise et le récit rejoint la **Destination** du choix, même en cas d’échec.

Dans le créateur de missions et l’éditeur de niveaux, **Mission aléatoire** ouvre la carte sans modifier le brouillon. Reviens au brouillon pour refaire un tirage ou accepte la mission pour démarrer une nouvelle partie après confirmation.

Un chapitre peut se terminer par une scène sans choix. Tu peux aussi relier le débriefing à une nouvelle branche ou ramener une branche au dispatch pour enchaîner des sorties. Les trois contrats, la génération d’étage et les règles tactiques sont fournis avec le jeu. 

## Créer un niveau et un contrat

1. Dans **Éditeur de niveaux**, génère un brouillon ou modifie un plan enregistré. Peins les murs, le sol, les obstacles, les couverts, l’extraction, le client et les départs ennemis. Enregistre le plan.
2. Dans **Créateur de missions**, choisis le quartier et fixe le client, le portrait, la priorité, la réserve de tours, la prime, le nombre d’ennemis et les alertes médicales. Choisis ton plan, ou laisse **Génération procédurale** pour varier l’étage à chaque sortie.
3. Choisis **Scène après réussite** et **Scène après échec**. Un choix dans ces champs prend la main sur la destination définie dans le dialogue de départ de mission. La scène s’ouvre avec **Reprendre le récit**. Pour une transition commune à tous les contrats, garde **Retour prévu par le dialogue**.
4. Si la suite dépend d’une décision antérieure, utilise un **Marqueur requis** sur le choix concerné. Dans l’éditeur narratif, ouvre **Comment utiliser les marqueurs** pour un exemple pas à pas.

## Portraits sans casque · 0.8.3

Dans l’éditeur de dialogues, ouvre « Portrait du personnage » et choisis « Avec casque » ou « Sans casque » pour chaque réplique. Les six variantes transparentes se trouvent dans `assets/portraits/*-sans-casque.png`. Les anciens dialogues conservent leur apparence et les jetons restent casqués.

## Visuels 0.8.2

Les six agents et la navi ont été générés avec imagegen. Les trois images fournies servent de références pour les casques, les plaques marquées TRAUMA TEAM, les écussons rouges et la silhouette de la navi.

- Portraits. Six agents originaux sur fond transparent, toile vert forêt, casques et plaques en céramique claire, sacoches médicales, attaches graphite et accents rouge secours.
- Jetons. Les six agents en vue de dessus, alignés vers le nord, avec des silhouettes lisibles à l’échelle de la grille.
- Navi. Ambulance aérienne vue du dessus, cabine vitrée vers le haut, toit blanc allongé, trappe ronde et nacelles grises à extrémités vertes.

Les fichiers PNG sont dans `assets`, avec le suffixe `-secours` pour les portraits et la navi, et `-secours-top` pour les jetons.

## Visuels 0.8.0

Les nouveaux personnages et la navi ont été générés avec imagegen. Les références du Mission Kit comprenaient les fiches Edgerunners et le livre de règles fourni. Les briefs portent sur des silhouettes originales. [Cyberpunk Edgerunners Mission Kit](https://rtalsoriangames.com/cyberpunk-edgerunners-mission-kit/)

- Équipe. Six portraits découpés de soignants et tacticiens aux plaques d’armure ivoire, textiles verts, marquages rouges, neuroports visibles et implants fonctionnels, en aplats de roman graphique.
- Clients et seconds rôles. Six silhouettes au trait angulaire, avec vêtements professionnels distincts, interfaces au poignet, cybermâchoire, implants oculaires et éclairage cyan ou ambre.
- Navi. Ambulance aérienne originale de dessus, située plein nord, blindage vert et ivoire, nacelles articulées et éclairage d’urgence rouge orangé, sur fond transparent.

## Visuels

Illustration générée avec l’outil imagegen intégré, puis convertie en JPEG pour le module. Voir [assets/night-city.jpg](assets/night-city.jpg).


<details>
<summary>Prompt du visuel</summary>

Wide 16:9 environment concept art for an original French cyberpunk rescue dispatch visual novel called Ligne Rouge. View from a rain-streaked aerial ambulance cockpit approaching dense Night City skyscrapers at blue hour, anonymous brutalist megablocks, restrained cyan navigation lights and emergency scarlet lighting in cabin, film-grain, sharp cinematic photorealism, moody teal and black, dense skyline on right, left frame mostly dark soft-focused cockpit silhouette for UI overlay. No people required, no guns, no graphics or UI overlay, no lettering or brand logos.

</details>



Les portraits et les textures ont été générés avec l’outil imagegen intégré. Les textures évoquent les plans de conapt du monde et le contraste des intérieurs corporatifs, notamment *Penthouse Office*. Le terminal de dispatch a sa propre composition et ses commandes.

<details>
<summary>Prompts des visuels de la version 0.3.0</summary>

**Décors tactiques**

Generate a production-ready ORIGINAL square raster texture atlas for an original cyberpunk tactical RPG with three equal columns and three equal rows, NINE square tiles occupying exactly the canvas edge-to-edge without gaps or margins. The camera must be strictly orthographic top-down, tile materials aligned to screen, no perspective, no readable text, no humans. Row 1: grimy green ceramic apartment floor, worn green apartment hallway metal patterned treadplate, top-down low grimy crate on muted green flooring. Row 2: upscale dark blue-black marble with restraining magenta accent seams, dark ribbed blue corporate hallway metal, a blue storage counter atop corporate black floor viewed directly from above. Row 3: pale desaturated grey/white laboratory poured floor with faded hazard seams, grey frosted metal service hallway with amber recessed seams, pale medical supply crates viewed from above against grey flooring. Tile edges exact and physically practical, no stand-alone frames. Artistic references: retrofuturistic dystopian megabuilding apartments, sleek neon corporate penthouse and premium biomedical interiors with weathered finishes. Game map readability, photoreal detailed texture, light uniform across each tile.

**Jetons**

Create a landscape 3:2 production-ready portrait token atlas for an original west-coast cyberpunk rescue squad, photoreal gritty pre-rendered game art. Exactly 3 equal columns and 2 equal rows, six separate centered circular portrait badges on uniform dark charcoal square cells. Each circle has diameter exactly about 78% of each cell width, within its own cell. No logo, letters, text, weapon held up, or overlapping. Top row left: armored male heavy rescue responder, close-cropped dark hair, short beard, red emergency shoulder and dark armor. Top row middle: woman field medic with dark curly undercut, amber transparent medical visor, bone-white collar with emergency red stripe. Top row right: young Asian woman recon operator in black soft armor and indigo optical monocle. Bottom row left: masked male street ganger with ragged chrome half mask and magenta eye light. Bottom row middle: male corporate security operative with mirrored closed visor, cold steel armor with red trim. Bottom row right: distressed but alert adult dark-skinned civilian with office jacket. Frame from chest up; canted light, distinctive silhouettes, visible facial features where applicable. Cyan rims for the three responders, red rims for the two enemies, amber rim for civilian. Exact equal evenly spaced grid, original fictional individuals.

</details>



Le terminal de Ligne rouge reprend la palette et les lignes de séparation de la [capture Keystone publiée par 4Gamer](https://www.4gamer.net/games/189/G018964/20230714067/screenshot.html?num=002). Il utilise sa propre composition et ses propres commandes. Les figurines originales vues du dessus ont été générées avec l’outil imagegen intégré.

<details>
<summary>Prompt des figurines de la version 0.4.0</summary>

Original 2D game sprite atlas, 3 equal columns by 2 equal rows, square cells, exactly six individual full-body figures for an original cyberpunk emergency extraction tactics game. Top-down camera perpendicular to the ground directly above head at ninety degrees, never isometric; see top of head/shoulders, legs and boots in a readable staggered ready stance, weapons only as small silhouette detail. All figures face due north (up) in cell, hidden face because directly overhead. Exact even grid of six centered figures separated by empty space. Charcoal saturated solid magenta chroma key backdrop HEX #ff00ff truly flat, every background pixel vivid magenta, no shadows or glow, no magenta in figures. Row 1 all three belong to the same urban emergency medical extraction team wearing coordinated warm off-white ceramic rescue armor and strong dark teal-green fabric over charcoal suits, original fictional designs with lime accents, no company branding or letters. Left bulky heavily armored male point man with scarlet arm patch. Middle female medic with white compact medical pack and amber highlights. Right slim female scout with indigo shoulders and blue sensor light. Row 2 left red-lit dark street gang fighter with gray armor, row 2 middle charcoal corporate security with red armor details, row 2 right injured charcoal civil office worker with beige jacket and no weapon. Ground-level uniform ambient light. Modern rendered video game character textures but clean silhouettes at 64px projected size. No logos, no graphics, no portrait framing, no labels, no duplicate characters. Each figure occupies 78% of cell height and fits fully in its cell.

</details>


La version 0.5.0 ajoute trois portraits de dialogue détourés, générés avec imagegen. Elle livre aussi un kit de sols à 16 raccords et un décor d’obstacle pour chaque quartier. Les fichiers de sol utilisent les mêmes motifs aux bords qui se touchent.

<details>
<summary>Prompt des portraits 0.5.0</summary>

Original production-ready 3-panel character sprite atlas for a French cyberpunk rescue dispatch visual novel. Exactly three equal vertical columns within a wide landscape 3:2 canvas, each sprite fully inside its column with an empty margin, filling the cell vertically from hair to upper thighs. Plain uniform saturated #ff00ff magenta chroma-key background, no shadow on background or gradients, no panels, no borders, no icons, no text, no brand. Three completely new fictional characters, illustrated believable 3D-painted graphic-novel portrait art with cool teal and dark violet rim lighting and subtle warm facial light, dramatic detailed faces readable at 320px. Left: Mara, middle-aged East Asian dispatch chief, silver blunt bob, tactical dark charcoal suit with discrete red dispatch insignia that is just an abstract patch, holding a comms earpiece, stern observant. Middle: Suture, brown-skinned field medic with dark curly undercut, amber transparent medical visor, bone-white ceramic rescue armor and dark teal fabric, thoughtful look, arms in front of body, red medical stripe. Right: Vex, androgynous olive-skinned aerial ambulance pilot with close-shaven cut, earpiece with small blue light and orange-trimmed charcoal flight jacket, confident subtle expression. All face slightly toward camera, straight head and no weapons, separated cut-out silhouettes. Original pictorial style, no existing game character or exact composition.

</details>


## Sons de combat et références

Les armes à feu et la tourelle combinent le son de tir local et des effets Web Audio propres à chaque arme. Les arcs et les armes de jet utilisent des effets synthétiques. Une perte de PV déclenche une voix parmi trois variantes. Les voix de Suture, Echo et Kite sont féminines. Celles de Rook, Patch et Fuse sont masculines. Les hostiles alternent selon leur numéro.

Les six enregistrements Ogg inchangés de `assets/voices` (human-hit et human-female-hit, 1 à 3) proviennent de [The Battle for Wesnoth 1.12.6](https://github.com/wesnoth/wesnoth/tree/1.12.6/data/core/sounds), © contributeurs de Wesnoth, [GNU GPL v2 ou ultérieure](https://github.com/wesnoth/wesnoth/blob/1.12.6/README.md#license). Une copie de la GPL v3 se trouve dans [LICENSE](../LICENSE).

L’approche en vol stationnaire s’inspire du [sauvetage sur le balcon décrit par RPGFan](https://www.classic.rpgfan.com/previews/Cyberpunk_2077/index.html) et des [captures de la mission Le Sauvetage](https://www.gamepressure.com/cyberpunk-2077/the-rescue/zcdf1a). La plateforme et l’animation utilisent les visuels locaux de Ligne rouge.

## Sons du poste médical

Extraits montés et mixés dans `solo/assets/navi-medical.wav` sous [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

- [Ventilateur · VoxHumanaMusiCurators](https://freesound.org/people/VoxHumanaMusiCurators/sounds/703025/)
- [Pompe à perfusion · SonoRec](https://freesound.org/people/SonoRec/sounds/617280/)
- [Alarme de pompe · SonoRec](https://freesound.org/people/SonoRec/sounds/617170/)
- [Défibrillateur (bruitage) · reg7783](https://freesound.org/people/reg7783/sounds/321800/)
- [Seringue · taure](https://freesound.org/people/taure/sounds/465495/)
- [Moniteur ECG · guitarguy1985](https://freesound.org/people/guitarguy1985/sounds/65401/)
- [Battements cardiaques · RICHERlandTV](https://freesound.org/people/RICHERlandTV/sounds/798674/)

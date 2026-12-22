import { button, element as el } from "./editor.mjs";
import { COVER, COVER_PENALTY, victimFee } from "./game.mjs";
import { instruments } from "./medical-station.mjs";

const guides = {
  novel: [
    ["Lire la scène", "Lis la réplique sous le nom du personnage. Clique sur un mot souligné en bleu pour consulter sa définition."],
    ["Retrouver un terme", "Ouvre « Lexique » et saisis un mot dans la barre de recherche. Clique sur « Fermer » pour revenir à la conversation."],
    ["Répondre", "Clique sur une réponse ou sélectionne-la avec Tab puis Entrée. Ton choix peut modifier la suite du récit ou lancer une mission."]
  ],
  dispatch: [
    ["Comparer les contrats", "Vérifie la prime, le nombre d’hostiles et le délai pour stabiliser ou évacuer le client. Si plusieurs missions sont disponibles, utilise la carte ou la liste des contrats."],
    ["Composer l’équipe", "Sélectionne trois agents. Pour en remplacer un, clique d’abord sur sa fiche pour libérer une place. Emmène Suture ou Patch pour identifier les victimes."],
    ["Soigner les blessés", "Les blessures persistent entre les sorties. À 0 PV, un agent ne peut plus partir. « Soins complets » lui rend tous ses PV pour 100 €$."],
    ["Surveiller l’humanité", "Chaque agent commence à 50/60. Au dispatch, sélectionne un agent puis achète du bêtahalopéridol sur sa fiche pour regagner 2d6 points, jusqu’à 60. Les décisions de soin peuvent faire gagner ou perdre 1d6 à chacun des trois agents. À zéro, l’agent démissionne en fin de sortie. Son équipement revient en réserve sans remboursement."],
    ["Préparer le départ", "Ouvre « Armurerie · Dotations » pour équiper tes agents. Tu peux y consulter un didacticiel dédié. De retour au dispatch, clique sur « Accepter la mission »."]
  ],
  armory: [
    ["Comparer les dotations", "Choisis un agent puis un article. Consulte ses effets en extraction et compare-les à la dotation actuelle. Vérifie notamment la protection de la tête et du corps, la mobilité et la vision."],
    ["Équiper un agent", "Clique sur « Attribuer » pour utiliser un exemplaire en réserve ou sur « Acheter » pour le payer et l’équiper. Avant de valider, vérifie les articles qui retourneront en réserve."],
    ["Transférer du matériel", "Dans « Dotation », clique sur l’article puis sur « Remettre en réserve ». Sélectionne ensuite un agent compatible pour lui attribuer l’article. Clique sur « ← Dispatch » pour retrouver le contrat."]
  ],
  flight: [
    ["Tenir jusqu’à l’arrivée", "Ajuste les réglages dans « Paramètres », puis clique sur « Prendre les commandes ». Garde au moins un point de coque jusqu’à la fin du compte à rebours."],
    ["Piloter la Navi", "Utilise les flèches ou ZQSD. À la souris ou au toucher, vise une destination et fais glisser pour corriger ta trajectoire. Relâche les touches un peu à l’avance pour compenser l’inertie."],
    ["Éviter le trafic", "Regarde le nez des appareils pour prévoir leur trajectoire. Les cargos sont lents et les petits drones très rapides. Chaque collision retire un point de coque sur cinq et dégrade l’état du client."],
    ["Faire une pause", "Ouvre « Paramètres » pour suspendre le vol et ajuster les réglages. Clique sur « Reprendre le vol » quand tu es prêt. Le didacticiel suspend aussi le vol."]
  ],
  cover: [
    ["Manœuvrer devant un obstacle", "En mode déplacement, sélectionne un seul agent et clique sur un obstacle adjacent en ligne droite. Pour une action, Echo et Kite passent de l’autre côté. Rook et Fuse repoussent l’obstacle d’une case. La case derrière doit être libre."],
    ["Se mettre à couvert", "Sélectionne un seul agent à côté d’un obstacle. Clique sur « Se mettre à couvert » au-dessus de l’obstacle pour dépenser une action. Le bouton − replie le panneau. Clique sur le petit bouclier pour le rouvrir. Le bouclier sur le pion confirme la protection."],
    ["Vérifier l’angle", `Tu gagnes +${COVER} en défense si le tir traverse un obstacle adjacent. Consulte la liste des tireurs face auxquels tu es protégé. Une cible orange profite elle aussi du couvert contre ton tir.`],
    ["Contourner ou sortir", `Change d’angle pour contourner le couvert adverse. Rester à couvert est gratuit, mais tu subis −${COVER_PENALTY} en précision. « Sortir du couvert » est gratuit. Tout déplacement annule la protection.`]
  ],
  tactical: [
    ["Explorer la carte", "Zoome avec la molette, déplace la caméra avec ZQSD ou en approchant le pointeur des bords et appuie sur Début pour recentrer la vue. Surveille le nombre de tours avant la mort du client."],
    ["Déplacer un agent", "En exploration, clique sur un pion ou un nom, ou appuie sur 1, 2 ou 3. Appuie sur M puis clique sur une case bleue. Une fois tes déplacements terminés, clique sur « Fin du tour d’équipe »."],
    ["Avancer en groupe", "Hors combat, maintiens le bouton gauche et trace un rectangle autour des agents à déplacer. Relâche le bouton puis clique sur une case bleue pour avancer ensemble."],
    ["Tirer ou recharger", "Au tour de ton agent, appuie sur T puis clique sur une cible rose. Vérifie les tirs restants. « Tir à la tête » permet un seul tir. Recharger avec R consomme toute l’action. Termine avec « Fin du tour »."],
    ["Utiliser le couvert", `Sélectionne un seul agent à côté d’un obstacle et clique sur « Se mettre à couvert » au-dessus de l’obstacle. Pour une action, tu gagnes +${COVER} en défense dans l’axe du couvert et subis −${COVER_PENALTY} en précision. Une cible orange est protégée contre ton tir.`],
    ["Échapper à une grenade", "Si une zone rouge apparaît, lis le nom du lanceur dans l’alerte. Fais sortir les agents menacés de la zone avant le prochain tour de cet ennemi, même s’ils sont à couvert."],
    ["Identifier les victimes", "Approche Suture ou Patch à une case de la victime avec son action disponible et clique sur « Identifier ». Ce médecin doit immédiatement choisir de stabiliser ou non la victime. Elle révèle si tu as trouvé le client et si la victime est assurée."],
    ["Décider des soins", `Chaque décision coûte une action. Stabiliser une personne assurée est gratuit. Sans assurance, les soins coûtent ${victimFee} €$ et rapportent 1d6 d’humanité par agent. Refuser les soins fait perdre 1d6 par agent et coûte ${victimFee} €$ si la victime est assurée.`],
    ["Stabiliser le client", "Place un médecin près du client identifié et clique sur « Stabiliser avec… ». Chaque tentative coûte une action. Une réussite arrête le compte à rebours et restaure une partie de l’intégrité du client."],
    ["Prendre le client", `Avec un agent à proximité, dépense une action pour prendre le client. Après un échec, un médecin doit réessayer ou refuser les soins avant le transport. Le refus est définitif et coûte ${victimFee} €$ et 1d6 d’humanité par agent. Prévois le retour, car chaque case coûte au porteur deux points de déplacement.`],
    ["Évacuer", "Place le porteur au contact de la Navi, même en diagonale, puis clique sur « Embarquer le client ». Si le client est stabilisé et tous les hostiles neutralisés, le porteur peut lancer « Extraction » depuis sa position."]
  ],
  care: [
    ["Armer le moniteur", "Clique sur « Armer le moniteur » et attends l’alerte. Dès qu’elle apparaît, clique sur le module correspondant ou appuie sur son numéro. Ouvrir le didacticiel suspend le chronomètre."],
    ["Reconnaître les alertes", instruments.map(({cue, name}, i) => `${cue} → ${i + 1} (${name})`).join(". ") + "."],
    ["Synchroniser le geste", "En mode automatique, il suffit de choisir le bon module. En mode manuel, suis le repère vert et appuie sur Espace ou clique sur l’écran du module au signal « MAINTENANT »."],
    ["Maintenir le client en vie", "Une erreur ou un retard réduit l’intégrité vitale. Après chaque geste, vérifie le résultat puis clique sur « Attendre la prochaine alerte ». Garde l’intégrité au-dessus de zéro jusqu’au transfert."]
  ],
  report: [
    ["Lire le bilan", "Vérifie la cause du succès ou de l’échec, le résultat du dernier soin s’il est affiché et le versement reçu. Le solde en haut de l’écran tient aussi compte des frais engagés."],
    ["Poursuivre la partie", "Clique sur « Reprendre le récit » pour découvrir les conséquences de la sortie. Au prochain dispatch, consulte le « Journal des sorties » et vérifie l’état des agents avant de repartir."]
  ]
};

export function tutorialDialog(stage) {
  const steps = guides[stage];
  const dialog = el("dialog", { className: "lr-guide", "aria-label": "Didacticiel",
    onkeydown: event => event.stopPropagation() });
  const content = el("div", { "aria-live": "polite", "aria-atomic": "true" });
  let index = 0;
  const previous = button("Précédent", () => show(index - 1));
  const next = button("Suivant", () => index === steps.length - 1 ? dialog.close() : show(index + 1),
    {kind:"lr-primary", autofocus:true});
  const skip = button("Passer", () => dialog.close());
  function show(step) {
    index = step;
    const [title, body] = steps[index];
    content.replaceChildren(el("strong", {}, "DIDACTICIEL · " + (index + 1) + " / " + steps.length),
      el("h2", {}, title), el("p", {}, body));
    previous.disabled = !index;
    next.textContent = index === steps.length - 1 ? "Terminer" : "Suivant";
    if (dialog.open && !index) next.focus();
  }
  dialog.append(content, el("div", {className:"lr-row"}, skip, previous, next));
  show(0);
  return dialog;
}

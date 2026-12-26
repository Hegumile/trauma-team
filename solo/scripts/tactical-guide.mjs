import {
  canExtractHere, canShoot, coverBonus, distance, inBlast, isMedic, MORALE_DV, nearbyVictims,
  nearNavi, neighbors, obstacleAction, point, reachable, retreatReason, traceRoute, visibleCells, wallCorners
} from "./game.mjs";

function obstacleGuide(t, unit, obs) {
  return boardStep(
    t,
    obs.pos,
    (obs.push ? "Pousser la caisse · " : "Franchir l’obstacle · ") + unit.name,
    "Fais un clic droit",
    obs.push
      ? "Action (1) · Profils Rook / Fuse : pousse cet obstacle d’une case pour dégager un passage ou déplacer un couvert."
      : "Action (1) · Profils Echo / Kite : franchis cet obstacle pour passer de l’autre côté sans le contourner."
  );
}

function boardStep(t, pos, title, action, detail = "") {
  const { x, y } = point(pos, t);
  return [
    ".lr-canvas-click",
    title,
    action + " sur la case encadrée (colonne " + (x + 1) + ", ligne " + (y + 1) + ")." + (detail ? " " + detail : ""),
    null,
    pos
  ];
}

function fallbackGuide(app, t, tour, has) {
  if (app.member?.action === false && !has("[data-mode=shot]:enabled") && has("[data-end]")) {
    const canStillMove = (t.grenade || (t.carrier && t.carrier === app.member.id)) &&
      (app.mode !== "move" || app.tacticalSelection().movement.length > 0);
    if (!canStillMove) return ["[data-end]", "Action déjà utilisée", t.order
      ? "Clique sur « Fin du tour » ou appuie sur Espace. Cet agent pourra agir à son prochain tour."
      : "Si tes autres agents ont fini, clique sur « Fin du tour d’équipe » ou appuie sur Espace pour récupérer ton action."];
  }
  if (has("[data-identify]:enabled")) return ["[data-identify]:enabled", "Vérifier l’identité", "Identifie la victime voisine pour savoir si elle est ton client."];
  if (has("[data-stabilize]")) return ["[data-stabilize]", "Soigner le client", "Stabilise le client avant le transport."];
  if (has("[data-lift]")) return ["[data-lift]", "Transporter le client", "Prends le client. Chaque case coûtera deux points de déplacement au porteur."];
  if (!tour.unit && has("[data-unit]:enabled")) return ["[data-unit]:enabled", "Choisir un agent", "Fais un clic gauche sur un nom disponible ou sur son pion. En exploration, commence avec un soignant."];
  const { movement, targets } = app.tacticalSelection();
  if (targets.length) return [".lr-canvas-click", "Ajuster le tir", "Fais un clic droit sur un ennemi en rose. Un obstacle peut protéger une cible orange."];
  if (t.order && app.mode === "move" && !tour.aimed && has("[data-mode=shot]:enabled"))
    return ["[data-mode=shot]", "Repérer les cibles", "Active Tir avec T ou le bouton pour voir les ennemis à portée."];
  if (app.mode !== "move") return ["[data-mode=move]", "Changer d’angle", "Aucune cible disponible. Active Déplacer pour chercher une meilleure position."];
  if (!movement.length) return ["[data-end]", "Passer la main", "Cet agent ne peut plus avancer. Vérifie les actions restantes et les autres agents avant de terminer le tour."];
  if (!tour.command) return ["[data-mode=move]", "Préparer le déplacement", "Clique sur Déplacer ou appuie sur M pour vérifier les cases accessibles."];
  return [".lr-canvas-click", "Avancer sur le terrain", t.grenade ? "Fais un clic droit sur une case bleue hors de la zone rouge avant l’explosion." : t.carrier ? "Ramène le porteur au contact de la Navi avec un clic droit sur une case bleue." : "Fais un clic droit sur une case bleue pour avancer vers une victime. Approche un soignant à une case pour l’identifier."];
}

export const CAMERA_STEPS = [
  {
    flag: "cameraPan",
    title: "Caméra · Déplacer la vue",
    instruction: "Utilise les touches Z, Q, S, D pour faire défiler la carte, ou approche la souris des bords de l’écran.",
    actionLabel: "Suivant"
  },
  {
    flag: "cameraZoom",
    title: "Caméra · Zoomer et dézoomer",
    instruction: "Fais tourner la molette de la souris sur la carte pour zoomer ou dézoomer librement.",
    actionLabel: "Suivant"
  },
  {
    flag: "cameraRecenter",
    title: "Caméra · Recentrer la vue",
    instruction: "Appuie sur la touche Début (Home) pour ramener aussitôt la caméra sur l’agent sélectionné.",
    actionLabel: "C’est compris"
  }
];

export const INITIATIVE_STEPS = [
  {
    flag: "initContact",
    selector: ".lr-contact",
    title: "Initiative · 1/4 · Entrée en combat",
    instruction: "Dès qu’un ennemi est en ligne de vue ou qu’une grenade est en jeu, la mission quitte l’exploration (« Contact ! »). Le tour d’équipe laisse alors place à un ordre de jeu individuel.",
    actionLabel: "Suivant"
  },
  {
    flag: "initRoll",
    selector: ".lr-contact",
    title: "Initiative · 2/4 · Calcul du score",
    instruction: "Chaque combattant vivant et non en fuite (alliés et ennemis) lance son initiative : RÉF + bonus d’initiative (équipement, cyberware, accélérateur neural) + 1d10. Les ex æquo relancent un d10 pour se départager.",
    actionLabel: "Suivant"
  },
  {
    flag: "initOrder",
    selector: ".lr-unit-list",
    title: "Initiative · 3/4 · Ordre de jeu individuel",
    instruction: "Les tours s’enchaînent du score le plus élevé au plus bas. Le jeu sélectionne automatiquement l’agent actif : tu ne peux plus changer librement d’unité. Les ennemis jouent automatiquement à leur rang, et une grenade explose au tour de son lanceur (même neutralisé).",
    actionLabel: "Suivant"
  },
  {
    flag: "initRound",
    selector: "[data-end]",
    title: "Initiative · 4/4 · Rounds et fin du combat",
    instruction: "Clique sur « Fin du tour » ou appuie sur Espace pour passer au combattant suivant. Une fois toute la liste jouée, un nouveau round commence (déplacements et actions renouvelés, délai du client avancé). Sans contact ni grenade en cours, tu repasses en exploration.",
    actionLabel: "C’est compris"
  }
];

const COVER_BUTTON = '.lr-cover:not(.lr-lean):not([data-collapsed="true"]) > button:first-child:enabled';

export function guideTurn(app, has) {
  if (!app.nativeView) {
    return [".lr-page .lr-primary", "Rejoindre le terrain", "Clique sur « Ouvrir la scène » pour déployer l’équipe et afficher la zone d’intervention."];
  }
  const t = app.encounter ?? {};
  const tour = app.tour ?? {};
  if (typeof tour.cameraStep === "number" && tour.cameraStep < CAMERA_STEPS.length) {
    const step = CAMERA_STEPS[tour.cameraStep];
    return [".lr-canvas-click", step.title, step.instruction, step.flag];
  }
  if (t.round != null && tour.round !== t.round) {
    tour.round = t.round;
    tour.moved = new Set();
    tour.unavailable = new Set();
  }
  if (t.pendingTriage) {
    if (t.pendingTriage.victim === "client" && has("[data-stabilize]:enabled")) {
      return ["[data-stabilize]:enabled", "Stabiliser le client", "C’est ton client ! Clique sur ce bouton pour lancer le jet médical (1 action) et stopper le compte à rebours."];
    }
    return [".lr-actions button:enabled", "Décider des soins", "Vérifie l’assurance, les frais en €$ et l’effet sur l’humanité, puis choisis l’intervention à effectuer avec ton action."];
  }
  if (has("[data-extract]")) {
    if (Array.isArray(t.team) && Array.isArray(t.enemies) && canExtractHere(t)) {
      return [
        "[data-extract]",
        "Extraction sur place",
        "Client vivant, stabilisé et porté, et plus aucun ennemi actif (tous neutralisés ou enfuis) : l’extraction peut se faire immédiatement sans revenir à la Navi. Clique sur « Extraction » pour passer aux soins en vol."
      ];
    }
    return [
      "[data-extract]",
      "Embarquer le client",
      "Le porteur est au contact de la Navi avec le client en vie : l’embarquement est possible même s’il reste des ennemis actifs ou si le client n’est pas stabilisé. Clique sur « Embarquer le client » pour passer aux soins en vol. (Pour extraire sur place sans revenir à la Navi, il faut stabiliser le client et neutraliser ou faire fuir tous les ennemis.)"
    ];
  }
  if (!Array.isArray(t.team) || !Array.isArray(t.cells)) {
    return fallbackGuide(app, t, tour, has);
  }

  const alive = t.team.filter(u => u.hp > 0);
  const visible = visibleCells(t);
  const known = new Set([...(t.seen ?? []), ...visible]);
  const canStep = app.native?.canStep;
  const escape = t.integrity <= 0 || (!t.found && Boolean(t.victims?.length) && alive.length > 0 && !alive.some(isMedic));

  if (escape && has("[data-retreat]:enabled")) {
    const reason = retreatReason(t) ?? "Aucun médecin vivant pour identifier ou stabiliser le client.";
    return [
      "[data-retreat]:enabled",
      "Extraction d’urgence",
      reason + " Un survivant est au contact de la Navi : clique sur « Extraction d’urgence » pour évacuer l’équipe (échec de la mission sans prime). Tant qu’aucune de ces conditions n’est remplie, le repli à la Navi est un abandon sans prime."
    ];
  }

  const unitMoveCells = u => {
    const steps = app.moveAllowance ? app.moveAllowance(u) : (u.movement ?? u.move ?? 0);
    if (steps <= 0) return [];
    const paths = reachable(t, u, steps, canStep);
    return [...paths.keys()].filter(pos => pos !== u.pos && visible.has(pos));
  };

  const occupiedByAlly = (u, pos) => alive.some(other => other.id !== u.id && other.pos === pos);
  const coverCollapsed = app.coverCollapsed instanceof Map
    ? [...app.coverCollapsed.values()].every(Boolean)
    : Boolean(app.coverCollapsed);
  const canLeanAt = u => !tour.leaned && u?.lean == null && !coverCollapsed
    && wallCorners(t, u).length > 0 && has(".lr-cover [data-lean]:enabled");
  const findObstacleStep = u => {
    if (!u?.action || u.hp <= 0 || escape || u.id === t.carrier) return null;
    for (const pos of neighbors(u.pos, t)) {
      const action = obstacleAction(t, u, pos);
      if (!action) continue;
      if (action.push && tour.pushed) continue;
      if (!action.push && tour.vaulted) continue;
      return { pos, push: action.push };
    }
    return null;
  };

  const routeStep = (u, movement, goal, fallbackUnseen = false) => {
    if (!movement.length || goal(u.pos)) return null;
    const paths = reachable(t, u, t.cells.length, canStep);
    const cells = [...paths.keys()];
    const dest = cells.find(pos => goal(pos) && !occupiedByAlly(u, pos))
      ?? cells.find(goal)
      ?? (fallbackUnseen
        ? (cells.find(pos => !known.has(pos) && !occupiedByAlly(u, pos)) ?? cells.find(pos => !known.has(pos)))
        : undefined);
    if (dest == null || dest === u.pos) return null;
    const route = traceRoute(t, u, dest, paths, canStep);
    for (let i = route.length - 1; i >= 0; i--) {
      if (movement.includes(route[i])) return route[i];
    }
    return null;
  };

  const clientVictim = t.victims?.find(v => v.id === "client");
  const carrier = alive.find(other => other.id === t.carrier);
  const clientUnstabilized = t.found && !t.medicineUsed && (!clientVictim || (clientVictim.identified && clientVictim.stabilized === null));
  const clientReadyForLift = t.found && !carrier && (!clientVictim || clientVictim.stabilized !== null);
  const knownVictims = t.victims?.filter(v => v.stabilized === null && known.has(v.pos)) ?? [];

  const explorationPlan = u => {
    const movement = unitMoveCells(u);
    if (!movement.length) return null;
    if (t.grenade && inBlast(t, t.grenade.pos, u.pos)) {
      const safe = movement.find(pos => !inBlast(t, t.grenade.pos, pos));
      if (safe != null) return { pos: safe, title: "Quitter la zone rouge", detail: "Éloigne cet agent avant l’explosion de la grenade.", urgent: true };
    }
    if (escape || u.id === t.carrier) {
      const pos = routeStep(u, movement, cell => nearNavi(t, cell));
      if (pos != null) {
        return {
          pos,
          title: "Rejoindre la Navi",
          detail: u.id === t.carrier
            ? "Chaque case coûte 2 points de déplacement au porteur. Ramène-le contre la Navi pour embarquer (ou neutralise/fais fuir tous les ennemis avec le client stabilisé pour une extraction sur place)."
            : (t.integrity <= 0 ? "Client décédé : " : "Sans médecin vivant : ") + "un survivant doit rejoindre une case adjacente à la Navi pour l’extraction d’urgence (échec sans prime).",
          urgent: true
        };
      }
      return null;
    }
    if (clientUnstabilized && isMedic(u)) {
      const pos = routeStep(u, movement, cell => distance(cell, t.client, t) <= 1);
      if (pos != null) {
        return {
          pos,
          title: "Rejoindre le client",
          detail: "Place le médecin à une case du client pour le stabiliser.",
          urgent: distance(pos, t.client, t) <= 1 && Boolean(u.action)
        };
      }
    }
    if (clientReadyForLift) {
      const pos = routeStep(u, movement, cell => distance(cell, t.client, t) <= 1);
      if (pos != null) {
        return {
          pos,
          title: "Rejoindre le client",
          detail: "Approche un agent à une case pour prendre le client.",
          urgent: distance(pos, t.client, t) <= 1 && Boolean(u.action)
        };
      }
    }
    if (carrier) {
      const pos = routeStep(u, movement, cell => nearNavi(t, cell) || distance(cell, carrier.pos, t) <= 1);
      if (pos != null) {
        return {
          pos,
          title: "Escorter le porteur",
          detail: "Couvre le retour du porteur vers la Navi.",
          urgent: false
        };
      }
    }
    if (knownVictims.length) {
      const pos = routeStep(u, movement, cell => knownVictims.some(v => distance(cell, v.pos, t) <= 1), true);
      if (pos != null) {
        const reachesNow = isMedic(u) && Boolean(u.action) && knownVictims.some(v => distance(pos, v.pos, t) <= 1);
        return {
          pos,
          title: isMedic(u) ? "Approcher une victime" : "Sécuriser l’approche",
          detail: isMedic(u) ? "À une case, le médecin pourra identifier la victime." : "Avance avec le médecin pour sécuriser la zone.",
          urgent: reachesNow
        };
      }
    }
    const pos = routeStep(u, movement, cell => !known.has(cell), true);
    if (pos != null) {
      return {
        pos,
        title: "Explorer la zone",
        detail: "Avance dans le brouillard pour localiser les victimes.",
        urgent: false
      };
    }
    return null;
  };

  if (!t.order) {
    const partyLength = app.party?.length ?? (app.member ? 1 : 0);
    const activeControl = (u, key, selector) => {
      const id = key + ":" + u.id;
      if (tour.unavailable?.has(id)) return false;
      if (u === app.member && partyLength === 1 && !has(selector)) {
        (tour.unavailable ??= new Set()).add(id);
        return false;
      }
      return true;
    };
    const canIdentify = u => Boolean(u.action) && nearbyVictims(t, u).some(v => !v.identified) && activeControl(u, "identify", "[data-identify]:enabled");
    const canStabilize = u => t.integrity > 0 && t.found && !t.medicineUsed
      && (!clientVictim || (clientVictim.identified && clientVictim.stabilized === null))
      && isMedic(u) && Boolean(u.action) && distance(u.pos, carrier?.pos ?? t.client, t) <= 1
      && activeControl(u, "stabilize", "[data-stabilize]:enabled");
    const canLift = u => t.integrity > 0 && t.found && !carrier
      && (!clientVictim || clientVictim.stabilized !== null)
      && Boolean(u.action) && distance(u.pos, t.client, t) <= 1
      && activeControl(u, "lift", "[data-lift]:enabled");
    const canReload = u => !tour.reloaded && !escape && Boolean(u.action) && u.ammo < u.maxAmmo && u.reserve > 0
      && activeControl(u, "reload", "[data-reload]:enabled");

    const unit = alive.find(u => t.grenade && inBlast(t, t.grenade.pos, u.pos) && explorationPlan(u)?.urgent)
      ?? (escape ? alive.find(u => explorationPlan(u)) : null)
      ?? alive.find(canIdentify)
      ?? alive.find(canStabilize)
      ?? alive.find(canLift)
      ?? (carrier && explorationPlan(carrier) ? carrier : null)
      ?? alive.find(canReload)
      ?? alive.find(u => explorationPlan(u)?.urgent)
      ?? alive.find(u => !tour.moved?.has(u.id) && isMedic(u) && u.action && explorationPlan(u))
      ?? alive.find(u => !tour.moved?.has(u.id) && (explorationPlan(u) || findObstacleStep(u) || (u === app.member && canLeanAt(u))));

    if (!unit) {
      return [
        "[data-end]",
        "Fin du tour d’équipe",
        "Toute l’équipe a terminé ses actions pour ce tour. Clique sur « Fin du tour d’équipe » ou appuie sur Espace pour récupérer tes déplacements et actions (surveille le délai du client)."
      ];
    }

    if (unit !== app.member || tour.unit !== unit.id || partyLength !== 1) {
      const index = t.team.indexOf(unit) + 1;
      const reason = canIdentify(unit) ? "Ce médecin est à côté d’une victime à identifier."
        : canStabilize(unit) ? "Ce médecin peut stabiliser le client."
        : canLift(unit) ? "Cet agent peut prendre le client."
        : canReload(unit) ? "Cet agent peut recharger son arme avant de reprendre la progression."
        : unit.id === t.carrier ? "Fais avancer le porteur vers la Navi."
        : isMedic(unit) ? "Fais avancer ton médecin pour repérer et identifier les victimes."
        : "Fais avancer cet agent pour accompagner et couvrir l’escouade.";
      return [
        '[data-unit="' + unit.id + '"]:enabled',
        "Sélectionner " + unit.name,
        "Clique sur « " + index + " " + unit.name + " » dans la liste des agents ou appuie sur " + index + ". " + reason
      ];
    }

    if (canIdentify(unit) && has("[data-identify]:enabled")) {
      return ["[data-identify]:enabled", "Identifier la victime", "Clique sur « Identifier » pour vérifier s’il s’agit de ton client (gratuit avant la décision médicale)."];
    }
    if (canStabilize(unit) && has("[data-stabilize]:enabled")) {
      return ["[data-stabilize]:enabled", "Stabiliser le client", "Clique sur « Stabiliser avec " + unit.name + " » pour lancer le jet médical (1 action)."];
    }
    if (canLift(unit) && has("[data-lift]:enabled")) {
      return ["[data-lift]:enabled", "Transporter le client", "Clique sur « Prendre le client » (1 action). Le transport coûtera 2 points de déplacement par case. Pour extraire, ramène le porteur contre la Navi — ou évacue sur place si le client est stabilisé et qu’il ne reste aucun ennemi actif."];
    }
    if (canReload(unit) && has("[data-reload]:enabled")) {
      return ["[data-reload]:enabled", "Recharger [R]", "Clique sur « Recharger [R] » ou appuie sur R pour remplir ton chargeur depuis ta réserve (utilise l’action, mais conserve ton déplacement).", "reloaded"];
    }
    if (!escape && canLeanAt(unit)) {
      return [".lr-cover [data-lean]:enabled", "Se pencher au coin du mur", "Action gratuite : clique sur « Se pencher » au-dessus de " + unit.name + " pour voir et tirer depuis la case voisine sans quitter ta position (tu peux aussi être visé de ce côté). Utilise « Se redresser » pour revenir.", "leaned"];
    }
    const obs = findObstacleStep(unit);
    if (obs) {
      if (app.mode !== "move" || !tour.command) {
        return ["[data-mode=move]", obs.push ? "Préparer la poussée [M]" : "Préparer le franchissement [M]", "Clique sur « Déplacer [M] » ou appuie sur M pour mettre en surbrillance jaune l’obstacle que " + unit.name + " peut " + (obs.push ? "pousser (profils Rook / Fuse)." : "franchir (profils Echo / Kite).")];
      }
      return obstacleGuide(t, unit, obs);
    }

    const plan = explorationPlan(unit);
    if (!plan) {
      return [
        "[data-end]",
        "Fin du tour d’équipe",
        "Toute l’équipe a terminé ses actions pour ce tour. Clique sur « Fin du tour d’équipe » ou appuie sur Espace pour renouveler les actions et déplacements."
      ];
    }
    if (app.mode !== "move" || !tour.command) {
      return [
        "[data-mode=move]",
        "Déplacer " + unit.name + " [M]",
        "Clique sur « Déplacer [M] » ou appuie sur M. Le compteur indique tes cases restantes et les cases bleues montrent où tu peux aller."
      ];
    }
    return boardStep(t, plan.pos, plan.title + " · " + unit.name, "Fais un clic droit", plan.detail);
  }

  // Combat mode
  if (typeof tour.initStep === "number" && tour.initStep < INITIATIVE_STEPS.length) {
    const step = INITIATIVE_STEPS[tour.initStep];
    const selector = has(step.selector)
      ? step.selector
      : has("[data-end]")
        ? "[data-end]"
        : ".lr-canvas-click";
    return [selector, step.title, step.instruction, step.flag];
  }
  const unit = app.member;
  if (!unit) {
    return ["[data-end]", "Fin du tour", "Clique sur « Fin du tour » ou appuie sur Espace pour laisser l’initiative avancer."];
  }

  const danger = Boolean(t.grenade && inBlast(t, t.grenade.pos, unit.pos));
  const moveCells = app.tacticalSelection("move").movement;
  if (danger) {
    const safe = moveCells.find(pos => !inBlast(t, t.grenade.pos, pos));
    if (safe != null) {
      if (app.mode !== "move" || !tour.command) {
        return ["[data-mode=move]", "Urgence grenade !", "Une grenade va exploser dans la zone rouge ! Clique sur « Déplacer [M] » ou appuie sur M pour afficher les cases hors de portée."];
      }
      return boardStep(t, safe, "Quitter la zone rouge", "Fais un clic droit", "Sors de la zone d’explosion avant le tour du lanceur.");
    }
  }

  const shotEnabled = has("[data-mode=shot]:enabled");
  const shotTargets = shotEnabled ? app.tacticalSelection("shot").targets : [];

  if (!danger && !shotTargets.length) {
    if (has("[data-identify]:enabled")) {
      return ["[data-identify]:enabled", "Identifier la victime", "Aucune cible en vue : clique sur « Identifier » pendant que ton médecin est au contact."];
    }
    if (has("[data-stabilize]:enabled")) {
      return ["[data-stabilize]:enabled", "Stabiliser le client", "Clique sur « Stabiliser avec " + unit.name + " » pour sauver le client."];
    }
    if (has("[data-lift]:enabled")) {
      return ["[data-lift]:enabled", "Prendre le client", "Clique sur « Prendre le client » pour commencer l’évacuation (2 points de déplacement par case). Rejoins la Navi pour embarquer, ou neutralise/fais fuir tous les ennemis avec le client stabilisé pour extraire sur place."];
    }
  }

  if (!danger && !unit.ammo && has("[data-reload]:enabled")) {
    return ["[data-reload]:enabled", "Chargeur vide · Recharger", "Plus de munitions dans le chargeur ! Clique sur « Recharger [R] » ou appuie sur R (1 action) pour préparer le prochain tour.", "reloaded"];
  }

  if (!danger && !tour.covered && !unit.inCover && !coverCollapsed && has(COVER_BUTTON)) {
    return [COVER_BUTTON, "Se mettre à couvert", "Gratuit : clique sur « Se mettre à couvert » au-dessus de " + unit.name + " pour gagner +4 en défense face à cet obstacle (−2 précision au tir). Bouger annule le couvert.", "covered"];
  }

  if (!danger && !shotTargets.length && canLeanAt(unit)) {
    return [".lr-cover [data-lean]:enabled", "Se pencher au coin du mur", "Gratuit : aucune cible en vue directe. Clique sur « Se pencher » pour observer et tirer depuis l’angle du mur (exposition réciproque).", "leaned"];
  }

  if (!danger && !shotTargets.length) {
    const obs = findObstacleStep(unit);
    if (obs) {
      if (app.mode !== "move" || !tour.command) {
        return ["[data-mode=move]", obs.push ? "Préparer la poussée [M]" : "Préparer le franchissement [M]", "Clique sur « Déplacer [M] » ou appuie sur M pour afficher l’obstacle en jaune : " + unit.name + " peut le " + (obs.push ? "pousser (profils Rook / Fuse)." : "franchir (profils Echo / Kite).")];
      }
      return obstacleGuide(t, unit, obs);
    }
  }

  if (!danger && shotEnabled) {
    const clear = (from, to) => canShoot(t, from, to) && (app.native?.clearShot ? app.native.clearShot(from, to) : true);
    const rec = app.mode === "move" ? app.native?.recommendedCell : undefined;
    if (rec != null && rec !== unit.pos && moveCells.includes(rec)) {
      const movedUnit = { ...unit, pos: rec, inCover: false };
      const afterTeam = t.team.map(u => u.id === unit.id ? movedUnit : u);
      const afterVis = visibleCells({ ...t, team: afterTeam });
      const recHasTarget = t.enemies.some(e => e.hp > 0 && afterVis.has(e.pos) && clear(movedUnit, e));
      if (recHasTarget && (!shotTargets.length || (!tour.positioned && !unit.inCover))) {
        if (!tour.command) {
          return ["[data-mode=move]", "Préparer le placement", "Clique sur « Déplacer [M] » ou appuie sur M pour voir la position de tir conseillée."];
        }
        return boardStep(t, rec, "Position de tir conseillée", "Fais un clic droit", "Les coins jaunes indiquent le meilleur compromis entre portée de ton arme et protection contre la riposte.");
      }
    }

    if (shotTargets.length > 0) {
      const target = [...shotTargets].sort((a, b) =>
        coverBonus(t, unit, a) - coverBonus(t, unit, b) || a.hp - b.hp || distance(unit.pos, a.pos, t) - distance(unit.pos, b.pos, t)
      )[0];
      if (!tour.aimed && app.mode !== "aim" && has("[data-mode=aim]:enabled")) {
        return ["[data-mode=aim]:enabled", "Découvrir le tir à la tête", "Clique sur « Tir à la tête » pour inspecter ce mode : il vise la tête (−8 au jet, dégâts doublés après armure) et consomme toute l’action. Ne tire pas encore."];
      }
      if (app.mode !== "shot") {
        return ["[data-mode=shot]:enabled", "Activer le tir standard [T]", "Clique sur « Tir [T] » ou appuie sur T. Chaque tir lance un jet de dés pour toucher, puis un jet de dés pour les dégâts. Une cible rose est à découvert ; une cible orange est protégée par un obstacle (+4 défense). Un ennemi à 50 % de ses PV ou moins qui subit des dégâts fait un jet de moral (1d10 + Volonté > SD " + MORALE_DV + ") : s’il échoue, il panique et fuit vers le bord de la carte."];
      }
      const covered = coverBonus(t, unit, target) > 0;
      const moraleHint = target.fleeing
        ? " Cet ennemi panique et fuit vers le bord de la carte."
        : target.maxHp > 0 && target.hp <= Math.floor(target.maxHp / 2)
          ? " À 50 % de ses PV ou moins, de nouveaux dégâts déclenchent un jet de moral (1d10 + Volonté > SD " + MORALE_DV + ") : en cas d’échec, il fuit."
          : "";
      return boardStep(
        t,
        target.pos,
        unit.action ? "Tirer sur " + target.name : "Second tir · Cadence 2",
        "Fais un clic droit sur " + target.name,
        (!unit.action
          ? "Ton arme a une cadence de 2 : profite de ton second tir gratuit avant la fin du tour (jet de dés pour toucher, puis pour les dégâts)."
          : covered
            ? "Cible orange : son couvert ajoute +4 à sa défense (jet de dés pour toucher, puis pour les dégâts)."
            : "Cible rose : ligne de tir dégagée (jet de dés pour toucher, puis pour les dégâts).") + moraleHint
      );
    }
  }

  if (!unit.action && !shotEnabled && unit.id !== t.carrier && !escape) {
    return ["[data-end]", "Fin du tour de " + unit.name, "Action utilisée. Clique sur « Fin du tour » ou appuie sur Espace pour passer au combattant suivant selon l’initiative."];
  }

  if (moveCells.length > 0) {
    if (escape || unit.id === t.carrier) {
      const navPos = routeStep(unit, moveCells, cell => nearNavi(t, cell));
      if (navPos != null) {
        if (app.mode !== "move" || !tour.command) {
          return ["[data-mode=move]", "Replier " + unit.name, "Clique sur « Déplacer [M] » ou appuie sur M pour afficher le chemin vers la Navi."];
        }
        return boardStep(
          t,
          navPos,
          "Rejoindre la Navi",
          "Fais un clic droit",
          unit.id === t.carrier
            ? "Ramène le porteur au contact de la Navi pour embarquer (ou neutralise/fais fuir tous les ennemis avec le client stabilisé pour extraire sur place)."
            : (t.integrity <= 0 ? "Client décédé : " : "Sans médecin vivant : ") + "rejoins une case adjacente à la Navi pour l’extraction d’urgence (échec sans prime)."
        );
      }
    }

    if (shotEnabled) {
      const clear = (from, to) => canShoot(t, from, to) && (app.native?.clearShot ? app.native.clearShot(from, to) : true);
      const allEnemies = t.enemies.filter(e => e.hp > 0);
      const visibleEnemies = allEnemies.filter(e => visible.has(e.pos));
      const hostiles = visibleEnemies.length ? visibleEnemies : allEnemies;

      let combatPos = moveCells.find(cell => {
        const movedUnit = { ...unit, pos: cell, inCover: false };
        const afterTeam = t.team.map(u => u.id === unit.id ? movedUnit : u);
        const afterVis = visibleCells({ ...t, team: afterTeam });
        return allEnemies.some(e => afterVis.has(e.pos) && clear(movedUnit, e));
      });
      if (combatPos == null && hostiles.length) {
        combatPos = routeStep(unit, moveCells, cell => hostiles.some(e => canShoot(t, { ...unit, pos: cell, inCover: false }, e)));
      }
      if (combatPos != null) {
        if (app.mode !== "move" || !tour.command) {
          return ["[data-mode=move]", "Chercher un angle de tir", "Aucune cible visible depuis cette case. Clique sur « Déplacer [M] » ou appuie sur M pour contourner l’obstacle."];
        }
        return boardStep(t, combatPos, "Prendre une ligne de tir", "Pour avancer " + unit.name + ", fais un clic droit", "Rapproche-toi d’un angle de vue sur l’hostile.");
      }
    }
  }

  if (unit.action) {
    if (!unit.inCover && !coverCollapsed && has(COVER_BUTTON)) {
      return [COVER_BUTTON, "Se mettre à couvert", "Aucune cible à portée ce tour : clique sur « Se mettre à couvert » (gratuit) au-dessus de ton agent pour gagner +4 en défense jusqu’à ton prochain déplacement.", "covered"];
    }
    if (has("[data-reload]:enabled") && (!tour.reloaded || unit.ammo <= Math.floor(unit.maxAmmo / 2))) {
      return ["[data-reload]:enabled", "Recharger à couvert [R]", "Aucune cible en vue : profite de ton action disponible pour cliquer sur « Recharger [R] » ou appuyer sur R.", "reloaded"];
    }
  }

  return ["[data-end]", "Fin du tour de " + unit.name, "Plus d’action utile pour ce tour. Clique sur « Fin du tour » ou appuie sur Espace pour faire avancer l’initiative."];
}

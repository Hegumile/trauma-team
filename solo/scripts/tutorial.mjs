import { button, element as el } from "./editor.mjs";
import { instruments } from "./medical-station.mjs";
import { guideTurn } from "./tactical-guide.mjs";

export const radioTest = {
  speaker: "Dispatch",
  title: "Test radio · Entraînement",
  text: "Ici le Dispatch. On vérifie la liaison avec la Navi avant le départ. Tu me reçois ?",
  terms: [{term: "Navi", definition: "Véhicule aérien qui transporte l’équipe médicale et les patients."}],
  choices: [{label: "Reçu cinq sur cinq. Terminer le test."}]
};

export function finishRadioTest(app) {
  app.tour = null;
  app.render();
}

export function careTutorialContract(contract) {
  if (!contract?.tutorials?.care) return contract;
  return {...contract, triage: instruments.map(device => device.key)};
}

// Re-evaluate the next useful action against the actual controls after each render.
export function nextStep(app, phase, has) {
  const tour = app.tour;
  if (phase === "novel") {
    if (has(".lr-lexicon[open]")) return [".lr-lexicon button", "Retrouve le dialogue", "Lis la définition, puis ferme le lexique pour revenir à la scène."];
    if (!tour.read && has(".lr-term")) return [".lr-term", "Comprendre la réplique", "Lis la phrase, puis clique sur un mot souligné pour voir ce qu’il signifie.", "read"];
    if (!tour.read && has(".lr-dialogue")) return [".lr-dialogue", "Lire la scène", "Lis la réplique sous le nom du personnage. Clique sur le texte pour passer aux réponses.", "read"];
    if (has(".lr-menu .lr-primary")) return [".lr-menu .lr-primary", "À toi de répondre", "Réponds au Dispatch pour terminer le test. Dans l’histoire, tes réponses peuvent déclencher une mission."];
    return [".lr-menu button", "Fin de la scène", "Utilise le bouton pour quitter cette scène."];
  }
  if (phase === "dispatch") {
    if (app.shop) {
      if (!tour.agent) return [".lr-arm-team button", "Consulter l’équipement", "Clique sur un portrait pour examiner la dotation. Pour modifier ton équipe, retourne au Dispatch.", "agent"];
      if (!tour.item) return [".lr-arm-list button", "Comparer le matériel", "Clique sur un article pour voir son effet sur la protection et la mobilité de cet agent.", "item"];
      return [".lr-arm-title button", "Terminer la préparation", "Compare les effets sur la fiche. Tu peux attribuer du matériel ou l’acheter. Clique sur « Dispatch » pour revenir au contrat."];
    }
    if (app.crew.length < 3 && has("[data-crew]:enabled:not(.lr-selected)"))
      return ["[data-crew]:enabled:not(.lr-selected)", "Équipe au sol · " + app.crew.length + "/3", "Clique sur un agent disponible pour l’ajouter à ton équipe. Pense à inclure Suture ou Patch pour identifier le client."];
    if (!tour.crewReady && app.crew.length === 3 && has("[data-crew]:enabled.lr-selected"))
      return ["[data-crew]:enabled.lr-selected", "Choisir ton équipe au Dispatch", "Même pour la mission du didacticiel, tu peux choisir tes trois agents avant d’accepter la mission. Pour remplacer un agent, clique sur sa fiche, puis sur un agent disponible. Prévois Suture ou Patch pour identifier le client."];
    return [".lr-contract button:enabled", "Confirmer le départ", "Vérifie la prime, les hostiles et le délai en tours. Quand ton équipe est prête, clique sur « Accepter la mission »."];
  }
  if (phase === "flight") return [".lr-prep-console", "Avant le feu vert", "Clique sur chaque agent pour choisir son équipement secondaire. Les pénalités sont en orange. À zéro, les trois choix sont validés."];
  if (phase === "care") {
    const pulse = app.carePulse;
    if (!pulse) return [".lr-console .lr-primary", "Surveiller le client", "Vérifie l’intégrité vitale puis active le moniteur pour détecter la prochaine urgence."];
    if (pulse.mode === "waiting") return [".lr-med-status", "Repérer l’alerte", "Observe le moniteur. Dès qu’il détectera un problème, tu devras choisir le bon module."];
    if (pulse.mode === "timing") return [".lr-biosignal", "Synchroniser le geste", "Clique sur le signal ou appuie sur Espace quand le repère atteint la zone verte."];
    const client = app.careTrial ?? app.run;
    const key = (app.careTrial?.contract ?? app.contract).triage[client.care.step];
    const i = instruments.findIndex(device => device.key === key);
    const device = instruments[i];
    return [".lr-device:nth-of-type(" + (i + 1) + ")", device.cue, "Chrono suspendu. Active " + device.name + " avec le bouton ou la touche " + (i + 1) + (pulse.settings.automatic ? "." : ", puis vise la zone verte avec Espace.")];
  }
  if (phase === "report") return [".lr-medicine .lr-primary", "Retour au récit", "Vérifie le résultat et la prime reçue, puis reprends le récit pour découvrir les conséquences de ta sortie."];
  if (phase !== "tactical") return;
  return guideTurn(app, has);
}

export function showTutorial(app) {
  app.clearTutorial?.();
  const { root, tour } = app;
  if (!tour) return;
  const phase = app.careTrial ? "care" : (app.screen === "preview" ? app.test : app.run).phase;
  const step = nextStep(app, phase, selector => root.querySelector(selector));
  if (!step) return;
  const [selector, title, instruction, flag, cell] = step;
  const targets = [...root.querySelectorAll(selector)];
  if (!targets.length) return;
  const stop = () => {
    if (phase === "novel") return finishRadioTest(app);
    app.tour = null;
    app.clearTutorial();
  };
  const tip = el("aside", {className:"lr-coach", role:"status"},
    button("Quitter le tuto", stop), el("strong", {}, title), el("p", {}, instruction));
  if (selector === "[data-crew]:enabled.lr-selected") {
    tip.append(button("Équipe prête", () => {
      tour.crewReady = true;
      showTutorial(app);
    }));
  }
  const mask = el("div", {className:"lr-spotlight", "aria-hidden":"true"});
  const modal = root.querySelector(".lr-lexicon[open]");
  const context = {
    ".lr-term": ".lr-dialogue",
    ".lr-menu .lr-primary": ".lr-dialogue",
    ".lr-contract button:enabled": ".lr-contract",
    ".lr-medicine .lr-primary": ".lr-medicine article",
    ".lr-arm-title button": ".lr-arm-detail"
  }[selector];
  const area = context ? [...targets, ...root.querySelectorAll(context)] : targets;
  (modal ?? root).append(mask, tip);
  const controller = new AbortController();
  const options = {signal:controller.signal, capture:true};
  if (selector === ".lr-dialogue") {
    const text = targets[0];
    text.tabIndex = 0;
    text.setAttribute("role","button");
    text.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      text.click();
    }, options);
  }
  // Let the game finish the click (including opening a modal) before retargeting.
  const refresh = () => setTimeout(() => {
    if (tip.isConnected && app.tour === tour) showTutorial(app);
  }, 0);
  if (flag) for (const target of targets) target.addEventListener("click", () => {
    tour[flag] = true;
    refresh();
  }, options);
  modal?.addEventListener("close", refresh, options);
  const pulse = app.carePulse;
  if (phase === "care" && pulse?.mode === "alert") {
    pulse.guided = (app.careTrial?.contract ?? app.contract).triage[(app.careTrial ?? app.run).care.step];
    pulse.holdStart = performance.now();
  }
  const board = selector === ".lr-canvas-click";
  const useCell = board && cell != null && typeof app.native?.cellAnchor === "function" && Boolean(app.encounter);
  if (useCell) {
    const bounds = targets[0].getBoundingClientRect();
    const anchor = app.native.cellAnchor(cell, app.encounter);
    if (bounds.width > 0 && bounds.height > 0 && (anchor.x < bounds.left + 16 || anchor.x > bounds.right - 16 || anchor.y < bounds.top + 16 || anchor.y > bounds.bottom - 16)) {
      app.native.fit?.(app.encounter, { immediate: true, force: true });
    }
  }
  if (!useCell) for (const target of targets) target.classList.add("lr-guided");
  if (!board) targets[0].scrollIntoView({block:"nearest", inline:"nearest"});
  let frame;
  function place() {
    if (!tip.isConnected) return;
    let left, top, right, bottom;
    if (useCell) {
      const { x, y, size } = app.native.cellAnchor(cell, app.encounter);
      const pad = 4, half = size / 2 + pad;
      left = x - half;
      top = y - half;
      right = x + half;
      bottom = y + half;
    } else {
      const rects = area.map(node => node.getBoundingClientRect());
      left = Math.min(...rects.map(r => r.left)) - 5;
      top = Math.min(...rects.map(r => r.top)) - 5;
      right = Math.max(...rects.map(r => r.right)) + 5;
      bottom = Math.max(...rects.map(r => r.bottom)) + 5;
    }
    const maxRight = useCell ? Math.min(innerWidth, (targets[0].getBoundingClientRect().right || innerWidth)) : innerWidth;
    const minTop = useCell ? Math.max(8, (targets[0].getBoundingClientRect().top || 8)) : 8;
    Object.assign(mask.style, {left:left+"px", top:top+"px", width:right-left+"px", height:bottom-top+"px"});
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = (left+right-w)/2, y = bottom+10;
    if (y+h > innerHeight-8) {
      if (top > h+minTop+10) y = top-h-10;
      else {
        x = right+w+18 < maxRight ? right+10 : left-w-10;
        y = Math.max(minTop, top);
      }
    }
    tip.style.left = Math.max(8,Math.min(maxRight-w-8,x))+"px";
    tip.style.top = Math.max(minTop,Math.min(innerHeight-h-8,y))+"px";
    frame = requestAnimationFrame(place);
  }
  app.clearTutorial = () => {
    controller.abort();
    if (selector === ".lr-dialogue") {
      targets[0].removeAttribute("tabindex");
      targets[0].removeAttribute("role");
    }
    cancelAnimationFrame(frame);

    if (pulse?.guided) {
      pulse.started += performance.now() - pulse.holdStart;
      delete pulse.guided;
    }
    for (const target of targets) target.classList.remove("lr-guided");
    mask.remove();
    tip.remove();
    app.clearTutorial = null;
  };
  place();
}

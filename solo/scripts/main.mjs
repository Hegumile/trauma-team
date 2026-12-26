import { developer, togglePlayerPreview } from "../../edition.mjs";
import { medicalStation, instruments, updateStation } from "./medical-station.mjs";
import { defaultsReady } from '../../standalone.mjs';
import {
  fieldCareTargets, fieldCareCost, fieldCareGain, treatAlly,
  modes, modeFor, isMedic, nearbyVictims, identifyVictim, resolveVictim, victimFee, neighbors, obstacleAction, useObstacle, wallCorners, point,
  CONTRACTS, CREW, units, distance, reachable, routeTo, explorationRoutes, canExtractHere, retreatReason, canRetreat, canAbandon, hasContact, visibleCells, scout,
  log, canShoot, canEnemyAttack, isMeleeRange, turretTarget, canExtract, advanceEnemy, fleeEnemy, flankTarget, seekCover, throwGrenade, inBlast, clientPosition, applyClientDamage, adjacentCovers, facingBetween,
  isEnemyActive, enemyHealthStatus, isBorderCell, needsMoraleCheck, resolveMoraleCheck,
  gangsForArea, tacticFor, selectEnemyTarget, enemyWeaponLabels, takeCover, coverBonus, COVER, COVER_PENALTY, newRun, pickChoice, report, triageStep, careChallenge, careDefaults, careImpulse,
  humanityOf, humanityStatus, maxHumanity, recordTeam, clientPortrait, crewPortrait, dialoguePortrait, missionRoundLimit, roundsRemaining, prepareMissionRounds, advanceMissionRound
} from "./game.mjs";
import { careTutorialContract, finishRadioTest, radioTest, showTutorial } from "./tutorial.mjs";
import { checkForUpdate } from "./updates.mjs";
import { available, button, CampaignEditor, element as el, validateCampaign } from "./editor.mjs";
import { dialogueParts, discoverTerms } from "./lexicon.mjs";
import { ID, NativeScene, startLandingNaviFx } from "./native.mjs";
import { applyTokenOutline } from "./token-outline.mjs";
import { audioSettings, SoloAudio } from "./audio.mjs";
import { shotsAvailable } from "./rules.mjs";
import { armoryView } from "./armory-view.mjs";
import { canDeploy, healthOf, heal, healingCost, buyBlockers, blockerCost, loadout } from "./armory.mjs";
import { crewEquipment } from "./cpr.mjs";
import { prepare, supplies, supplyFor, insertTeam } from "./preparation.mjs";
import { OperationEditor, dispatchContracts, contractsFor, assignPlan } from "./operations.mjs";

function vitalColor(ratio) {
  const hue = ratio >= 0.5
    ? 34 + (ratio - 0.5) * 2 * (152 - 34)
    : 2 + ratio * 2 * (34 - 2);
  return `hsl(${Math.round(hue)} 92% 57%)`;
}

function vitalSvg(pathD, className) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 320 48");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", className);
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pathD);
  svg.append(path);
  return svg;
}

function clientVitalBar(t, remaining) {
  const alive = t.integrity > 0;
  const timed = alive && remaining !== null;
  const max = timed ? Math.max(1, t.roundLimit) : 100;
  const value = !alive ? 0 : timed ? remaining : t.integrity;
  const ratio = Math.max(0, Math.min(1, value / max));
  const percent = ratio * 100;
  const speed = alive ? Math.max(0.32, 0.32 + Math.pow(ratio, 1.35) * 1.88) : 0;
  const color = vitalColor(ratio);
  const critical = alive && (timed ? remaining <= 3 : ratio <= 0.25);
  const beat = "h10q4 -5 8 0l3 3 3 -7 4 19 5 -31 5 35 4 -19 4 4 3 -4h6q6 -10 13 0h12";
  const pathD = alive ? "M0 24" + beat.repeat(5) : "M0 24H400";
  const statusText = !alive
    ? "Client mort · 0 tour"
    : !timed
      ? "Stabilisé · " + t.integrity + " %"
      : remaining === 1
        ? "Dernier tour !"
        : remaining + " / " + t.roundLimit + " tours";
  const ariaLabel = timed
    ? (remaining === 1 ? "Dernier tour avant la mort du client" : remaining + " tours restants avant la mort du client")
    : !alive
      ? "Client mort"
      : "Client stabilisé à " + t.integrity + " %";
  return el("div", {
    className: "lr-client-vital lr-round-limit",
    role: "progressbar",
    "aria-label": ariaLabel,
    "aria-valuemin": "0",
    "aria-valuemax": String(max),
    "aria-valuenow": String(value),
    "data-critical": String(critical),
    "data-dead": String(!alive),
    style: "--vital-color:" + color + ";--vital-pct:" + percent.toFixed(2) + "%;--vital-speed:" + speed.toFixed(2) + "s"
  },
    el("div", { className: "lr-client-vital-head" },
      el("span", { className: "lr-client-vital-label" },
        el("i", { className: "fa-solid fa-heart-pulse", "aria-hidden": "true" }),
        "Vie du client"),
      el("strong", {}, statusText)),
    el("div", { className: "lr-client-vital-track" },
      el("div", { className: "lr-client-vital-fill" }),
      el("div", { className: "lr-client-vital-wave is-muted" }, vitalSvg(pathD, "lr-client-vital-svg")),
      el("div", { className: "lr-client-vital-wave is-active" }, vitalSvg(pathD, "lr-client-vital-svg")),
      alive ? el("div", { className: "lr-client-vital-edge" }) : null));
}

function indicator(label, icon, content, kind = "") {
  return el("span", { className: "lr-indicator " + kind, role: "img", title: label, "aria-label": label },
    el("i", { className: "fa-solid fa-" + icon, "aria-hidden": "true" }), content);
}

function actionState(unit, encounter) {
  if (unit.action) return { key: "available", label: "Action disponible", short: "Action prête", icon: "bolt" };
  if (encounter?.order && shotsAvailable(unit)) return { key: "second-shot", label: "Second tir disponible", short: "2e tir", icon: "crosshairs" };
  return { key: "used", label: "Action consommée", short: "Consommée", icon: "ban" };
}

function actionBadge(unit, encounter, className = "lr-action-status") {
  const state = actionState(unit, encounter);
  return el("div", { className, "data-action": state.key, role: "status", "aria-label": state.label },
    el("i", { className: "fa-solid fa-" + state.icon, "aria-hidden": "true" }),
    el("span", {}, state.label));
}

function actionPip(unit, encounter) {
  if (unit.hp <= 0) return null;
  const state = actionState(unit, encounter);
  return el("span", { className: "lr-unit-action-pip", "data-action": state.key, title: state.label, "aria-label": state.label },
    el("i", { className: "fa-solid fa-" + state.icon, "aria-hidden": "true" }));
}

function actionCostTag(text, kind = "action") {
  return el("span", { className: "lr-action-cost", "data-cost": kind }, text);
}

function gauge(label, icon, value, max, kind = "") {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return indicator(label + " · " + value + "/" + max, icon,
    el("span", { className: "lr-track" }, el("span", { style: "width:" + ratio * 100 + "%" })),
    kind === "health" ? (ratio <= .25 ? "critical" : ratio <= .5 ? "wounded" : "healthy") : kind);
}

function vitals(hp, maxHp, humanity) {
  return el("div", { className: "lr-vitals" },
    gauge("PV", "heart-pulse", hp, maxHp, "health"),
    gauge("Humanité", "brain", humanity, maxHumanity, "humanity"));
}

function marks(label, icon, value, capacity = value, kind = "") {
  return indicator(label + " · " + value + (capacity !== value || kind === "rounds" ? "/" + capacity : ""), icon,
    Array.from({ length: Math.max(1, capacity) }, (_, i) =>
      el("span", { className: "lr-mark", style: "--fill:" + Math.min(1, Math.max(0, value - i)) * 100 + "%" })), kind);
}

function magazine(unit) {
  return unit.maxAmmo ? marks("Chargeur", "crosshairs", unit.ammo, unit.maxAmmo, "rounds") : null;
}

function ammunitionReserve(unit) {
  if (!unit.maxAmmo) return null;
  const magazines = unit.reserve > 0 ? Math.ceil(unit.reserve / unit.maxAmmo) : 0;
  const count = unit.reserve / unit.maxAmmo;
  const summary = unit.reserve + "/" + magazines;
  const row = marks("Réserve", "box", count, magazines, "magazines");
  row.append(el("span", { className: "lr-reserve-count" }, summary));
  row.title = "Réserve · " + unit.reserve + " munitions dans " + magazines + " chargeur" + (magazines > 1 ? "s" : "");
  row.setAttribute("aria-label", row.title);
  return row;
}

const SYSTEM = "trauma-team";
const modulePath = "systems/trauma-team/solo/";
const title = "Trauma Team — Ligne rouge";
const primary = "lr-primary";
const muted = "lr-muted";
const stageNames = {
  careOptions: "Paramètres des soins", menu: "Accueil", novel: "Récit", dispatch: "Dispatch", flight: "Préparation", tactical: "Extraction", care: "Transit médical",
  report: "Débriefing", editor: "Éditeur", preview: "Aperçu", missions: "Contrats", levels: "Plans", media: "Médias"
};
let session;
let launching = false;

function applyCursor(value) {
  const path = value.trim();
  const style = document.documentElement.style;
  // Existing worlds may still reference the oversized source image.
  const bundled = ["imported/cursor.png", "cyan-cursor.png", "terminal-cursor.png"]
    .some(file => path === modulePath + "assets/" + file);
  if (!bundled && /^[\p{L}\p{N}_][\p{L}\p{N} _/().-]*\.(?:png|cur)$/iu.test(path) && !path.includes("..")) {
    style.setProperty("--lr-cursor", `url("${foundry.utils.getRoute(encodeURI(path))}"), var(--lr-default-cursor)`);
  } else style.removeProperty("--lr-cursor");
}

Hooks.once("init", () => {
  if (game.system.id !== SYSTEM) return;
  Hooks.on("refreshToken", token => {
    // Older scenes may still request bars on hover or selection.
    if (token.bars) token.bars.renderable = false;
    if (token.border && token.document.getFlag(ID, "unit") === "navi") {
      token.border.renderable = false;
    }
    applyTokenOutline(token, ID);
  });
  // Foundry also draws combat history on hover, independently of move({ showRuler: false }).
  const Ruler = CONFIG.Token.rulerClass;
  if (Ruler) CONFIG.Token.rulerClass = class extends Ruler {
    get isVisible() {
      return !this.token.document.getFlag(ID, "unit") && super.isVisible;
    }
  };
  for (const key of ["campaign", "save", "operations"]) {
    game.settings.register(ID, key, { scope: "world", config: false, type: Object, default: {} });
  }
  game.settings.register(ID, "careSettings", { scope: "client", config: false, type: Object, default: {} });
  game.settings.register(ID, "audioVolumes", { scope: "client", config: false, type: Object, default: { master: 1, effects: 1, music: 1 } });
  game.settings.register(ID, "muted", { scope: "client", config: false, type: Boolean, default: false });
  game.settings.register(ID, "cursor", { scope: "world", config: false, type: String, default: "", onChange: applyCursor });
  for (const [key, [name, hint]] of Object.entries(audioSettings)) {
    game.settings.register(ID, key, { name, hint, scope: "world", config: developer, type: String, default: "", filePicker: "audio" });
  }
});

Hooks.once("ready", async () => {
  if (game.system.id !== SYSTEM) return;
  void checkForUpdate(game.system.version);
  if (!game.user.isGM) return;
  await defaultsReady;
  applyCursor(game.settings.get(ID, "cursor"));
  const launch = async () => {
    if (launching) return;
    launching = true;
    try {
      if (session?.root.isConnected) return session.root.focus();
      session = new SoloGame();
      session.audio.activate();
      session.audio.effect("clickSound");
      await session.open();
    } catch (error) {
      session?.audio.close();
      session?.root.remove();
      console.error(ID, error);
      ui.notifications.error(error.message);
    } finally {
      launching = false;
    }
  };
  document.body.append(button("Trauma Team", launch, { kind: "lr-launch", title, "aria-haspopup": "dialog" }));
  game.traumaTeam = { ...(game.traumaTeam ?? {}), launch };
  await launch();
});

function confirm(title, content) {
  return new Promise(resolve => {
    const dialog = el("dialog", { className: "lr-confirm", "aria-label": title },
      el("h2", {}, title), el("p", {}, content),
      el("form", { method: "dialog" },
        el("button", { value: "no", autofocus: true }, "Annuler"),
        el("button", { value: "yes" }, "Confirmer"))
    );
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "yes");
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
  });
}

const row = (...children) => el("div", { className: "lr-row" }, ...children);
const badge = label => el("span", { className: "lr-badge" }, label);
const heading = (label, text) => el("header", { className: "lr-heading" }, el("p", {}, label), el("h1", {}, text));
const asset = path => foundry.utils.getRoute(modulePath + "assets/" + path);
function cabin(prep, now = Date.now()) {
  const elapsed = prep ? Math.max(0, now - prep.deadline + prep.duration) : 0;
  return el("div", {className:"lr-cabin", style:"--flight-offset:-" + elapsed + "ms"},
    el("div", {className:"lr-cabin-frame"},
      el("img", {src:asset("navi-agents.png"), alt:"Agents en tenue d’intervention dans la soute de la Navi"})));
}
const art = () => asset("night-city.jpg");
const d10 = async () => (await new foundry.dice.Roll("1d10").evaluate()).total;

export class SoloGame {
  constructor() {
    this.screen = "menu";
    this.root = el("section", { className: "lr-shell", role: "dialog", tabindex: "-1", "aria-label": title });
    this.root.addEventListener("keydown", event => this.handleKeys(event));
    this.clearEdgeCursor = () => this.root.classList.remove("lr-edge-cursor");
    this.stopEdgeScroll = () => this.native.stopScroll();
    this.cameraInput = event => {
      const key = event.key.toLowerCase();
      if (event.type === "keyup") return this.native.cameraKey(key, false);
      if (!["z", "q", "s", "d"].includes(key) || this.busy || event.isComposing ||
          event.ctrlKey || event.altKey || event.metaKey || event.target.isContentEditable ||
          event.target.closest?.("input,textarea,select,dialog,[role=dialog]:not(.lr-shell)") ||
          !this.root.classList.contains("lr-native") ||
          (event.target !== document.body && !this.root.contains(event.target) && !event.target.closest?.("#board"))) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) this.native.cameraKey(key, true);
    };
    this.leaveViewport = () => {
      this.clearEdgeCursor();
      this.native.stopScroll();
    };
    this.updateEdges = event => {
      if (event.pointerType !== "mouse" || !this.root.classList.contains("lr-native") ||
          (!this.root.contains(event.target) && !event.target.closest?.("#board"))) return this.leaveViewport();
      const { clientX: x, clientY: y } = event;
      const rectOf = selector => {
        const rect = this.root.querySelector(selector)?.getBoundingClientRect();
        return rect?.width > 0 && rect?.height > 0 ? rect : null;
      };
      const memberRect = rectOf(".lr-active-member");
      const opsRect = rectOf(".lr-ops");
      const blocked = !!event.target.closest?.(".lr-ops, .lr-active-member")
        || !!(memberRect && x <= memberRect.right && y >= memberRect.top)
        || !!(opsRect && x >= opsRect.left && y <= opsRect.bottom);
      const rightStartY = opsRect ? opsRect.bottom : 62;
      if (!this.busy && !event.buttons && y >= 62) this.native.scrollAt(x, y, blocked, rightStartY);
      else this.native.stopScroll();
      if (document.documentElement.style.getPropertyValue("--lr-cursor")) return this.clearEdgeCursor();
      // Chromium can discard a large cursor when its bitmap crosses the viewport.
      const right = x + 40 > window.innerWidth;
      const bottom = y + 48 > window.innerHeight;
      if (!right && !bottom) return this.clearEdgeCursor();
      this.root.style.setProperty("--lr-edge-transform",
        `translate3d(${x - 2}px, ${y - 3}px, 0)`);
      this.root.classList.add("lr-edge-cursor");
    };
    this.audio = new SoloAudio();
    this.native = new NativeScene({
      step: () => this.audio.effect("footstepSound"),
      shot: (burst, type) => this.audio.gunshot(burst, type)
    });
    this.group = [];
    this.selected = CREW[0].id;
    this.crew = [];
    this.mode = "move";
  }

  async open() {
    this.library = game.settings.get(ID, "operations");
    const savedCampaign = game.settings.get(ID, "campaign");
    if (savedCampaign.version) this.campaign = validateCampaign(savedCampaign);
    else {
      const response = await fetch(foundry.utils.getRoute("systems/trauma-team/solo/content/campagne.json"));
      if (!response.ok) throw new Error("La campagne d’exemple n’a pas pu être chargée.");
      this.campaign = validateCampaign(await response.json());
    }
    const save = game.settings.get(ID, "save");
    if (save.version === 1 && save.campaign && stageNames[save.phase]) this.run = structuredClone(save);
    const tactical = this.run?.tactical;
    if (tactical && Object.hasOwn(tactical, "patient")) {
      tactical.client ??= tactical.patient;
      delete tactical.patient;
    }
    if (save.crew?.length === 3 && save.crew.every(id => CREW.some(unit => unit.id === id))) this.crew = [...save.crew];
    this.resize = () => { if (this.nativeView) this.native.fit(this.encounter, { immediate: true, force: true, unit: this.member }); };
    this.playClick = event => {
      if (event.target.closest(".lr-shell button:not(:disabled), .lr-confirm button:not(:disabled)")) {
        this.audio.activate();
        this.audio.effect("clickSound");
      }
    };
    this.outsideAudioClick = event => {
      if (this.audioMenuOpen && !event.target.closest(".lr-audio-menu")) {
        this.setAudioMenuOpen(false);
      }
    };
    window.addEventListener("resize", this.resize);
    window.addEventListener("keydown", this.cameraInput, true);
    window.addEventListener("keyup", this.cameraInput, true);
    document.addEventListener("focusin", this.stopEdgeScroll);
    document.addEventListener("pointermove", this.updateEdges, true);
    document.addEventListener("pointerdown", this.stopEdgeScroll, true);
    document.addEventListener("pointerdown", this.outsideAudioClick, true);
    document.addEventListener("pointercancel", this.leaveViewport, true);
    document.documentElement.addEventListener("pointerleave", this.leaveViewport);
    window.addEventListener("blur", this.leaveViewport);
    document.addEventListener("click", this.playClick, true);
    document.body.append(this.root);
    this.render();
    this.root.focus();
  }

  async close() {
    this.clearTutorial?.();
    this.cancelCarePulse();
    clearInterval(this.prepTimer);
    await this.native.restore();
    this.audio.close();
    document.removeEventListener("click", this.playClick, true);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.cameraInput, true);
    window.removeEventListener("keyup", this.cameraInput, true);
    document.removeEventListener("focusin", this.stopEdgeScroll);
    document.removeEventListener("pointermove", this.updateEdges, true);
    document.removeEventListener("pointerdown", this.stopEdgeScroll, true);
    document.removeEventListener("pointerdown", this.outsideAudioClick, true);
    document.removeEventListener("pointercancel", this.leaveViewport, true);
    document.documentElement.removeEventListener("pointerleave", this.leaveViewport);
    window.removeEventListener("blur", this.leaveViewport);
    this.root.remove();
    document.querySelector(".lr-launch")?.focus();
  }

  async transaction(change) {
    if (this.busy) return;
    this.busy = true;
    const initial = this.run;
    if (initial) this.run = structuredClone(initial);
    this.root.setAttribute("aria-busy", "true");
    this.error = "";
    let committed = false;
    try {
      if (this.nativeView && this.encounter) {
        this.native.read(this.encounter);
      }
      await change();
      if (this.screen === "play" && this.run) discoverTerms(this.run);
      if (this.run?.phase === "tactical") {
        const opening = !this.nativeView || canvas.scene?.id !== this.native.scene?.id;
        if (opening) await this.land();
        else await this.native.sync(this.run, this.contract);
        prepareMissionRounds(this.encounter, this.contract);
        if (opening) {
          this.nativeView = true;
          this.native.fit(this.encounter, { immediate: true, unit: this.member });
          this.render();
          // Paint the map without the overlay before rolling initiative or firing.
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }
        if (!this.encounter.pendingTriage) await this.syncCombat();
      }
      if (this.run !== initial) await game.settings.set(ID, "save", this.run);
      committed = true;
      if (this.run?.phase === "tactical") await this.native.updateCombat(this.run);
      else if (this.nativeView) {
        this.nativeView = false;
        await this.native.restore();
      }
    } catch (error) {
      console.error(ID, error);
      if (!committed) this.run = initial;
      if (!this.run) this.screen = "menu";
      this.error = (committed ? "Partie sauvegardée. " : "") + error.message;
    } finally {
      this.busy = false;
      this.root.removeAttribute("aria-busy");
      if (this.root.isConnected) { this.render(); this.root.focus({ preventScroll: true }); }
    }
  }

  async land() {
    const fxBack = el("canvas", { className: "lr-landing-fx-back", "aria-hidden": "true" });
    const fxFront = el("canvas", { className: "lr-landing-fx-front", "aria-hidden": "true" });
    const navi = el("div", { className: "lr-landing-navi" },
      fxBack,
      el("img", { src: asset("navi-secours.png"), alt: "Navi en descente" }),
      fxFront);
    const approach = el("section", { className:"lr-landing", role:"status",
      style:"background-image:linear-gradient(#03141c55,#02131edd),url(" + asset("night-city-flight.png") + ")" },
      heading("NAVI   /   APPROCHE FINALE", this.contract.area),
      el("div", { className:"lr-helipad" }, el("span", {}, "+")),
      navi,
      el("p", {}, "Insertion en cours…"));
    this.root.replaceChildren(approach);
    const stopFx = startLandingNaviFx(fxBack, fxFront);
    try {
      const descent = navi.getAnimations()[0];
      await Promise.all([this.native.open(this.run, this.contract), descent?.finished.catch(() => {}), new Promise(resolve => setTimeout(resolve, 5000))]);
    } finally {
      stopFx();
    }
  }

  get contract() {
    const contract = this.run?.contractData ?? contractsFor(this.library).find(contract => contract.id === this.run?.contract);
    return this.run?.phase === "care" ? careTutorialContract(contract) : contract;
  }

  get encounter() {
    return this.run?.tactical;
  }

  get member() {
    const t = this.encounter;
    if (t?.pendingTriage) return t.team.find(unit => unit.id === t.pendingTriage.medic);
    if (t?.order) return t.team.find(unit => unit.id === t.order[t.turn]?.id && unit.hp > 0);
    if (this.selected === null) return undefined;
    return t?.team.find(unit => unit.id === this.selected && unit.hp > 0) ??
      this.encounter?.team.find(unit => unit.hp > 0);
  }

  handleKeys(event) {
    if (event.key === "Escape" && this.audioMenuOpen) {
      this.setAudioMenuOpen(false);
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!this.busy && this.carePulse && (this.careTrial || (this.screen === "play" && this.run?.phase === "care")) && !event.repeat &&
        !event.target.closest("input,textarea,select") && ["1","2","3","4"," "].includes(event.key)) {
      if (event.key === " ") this.deliverCarePulse();
      else this.pickCareModule(instruments[Number(event.key)-1].key);
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (this.busy || event.ctrlKey || event.altKey || event.metaKey ||
        event.target.closest("input,textarea,select") || this.screen !== "play" || this.run?.phase !== "tactical") return;
    const member = this.encounter.team[Number(event.key) - 1];
    if (event.key === "Home") this.native.fit(this.encounter, { immediate: true, force: true, unit: this.member });
    else if (member?.hp > 0) this.selectUnit(member);
    else if (event.key.toLowerCase() === "r" && this.member && this.canAct(this.member) && this.member.ammo < this.member.maxAmmo && this.member.reserve) this.reload();
    else if (event.key.toLowerCase() === "m") this.selectMode("move");
    else if (event.key.toLowerCase() === "t") this.selectMode("shot");
    else if (event.key.toLowerCase() === "g" && this.canThrowGrenade(this.member)) this.selectMode("grenade");
    else if (event.key === " " || event.code === "Space") {
      if (!event.repeat) this.endMissionTurn();
    }
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  render() {
    this.clearTutorial?.();
    this.native.stopScroll();
    const stage = this.careTrial ? "care" : this.screen === "play" ? this.run.phase : this.screen;
    this.audio.stage(stage);
    if (stage !== "novel" && stage !== "preview") this.lastPortrait = null;
    this.root.classList.toggle("lr-native", stage === "tactical" && Boolean(this.nativeView));
    const page = stage === "preview" && this.test.phase === "dispatch" && this.test.randomMission ? "dispatch" : stage;
    this.guideTarget = null;
    const host = el("main", { className: "lr-page lr-page-" + page });
    this.root.replaceChildren(...[
      el("header", { className: "lr-top" },
        el("div", { className: "lr-brand" }, el("span", { "aria-hidden": "true" }, "+"), developer ? "LIGNE ROUGE · DEV" : "LIGNE ROUGE"),
        el("strong", {}, stageNames[stage]),
        row(this.run ? badge(this.run.credits + " €$") : null,
          this.run && !this.careTrial && ["play", "menu"].includes(this.screen)
            ? button("Difficulté · " + modeFor(this.run).name, event => this.changeMode(event.currentTarget), { disabled: this.busy }) : null,
          this.audioControl(),
          button("Menu", () => this.goMenu(), { disabled: this.busy || this.screen === "menu" }),
          button("Quitter", () => { if (!this.busy) void this.close().catch(error => ui.notifications.error(error.message)); }, { disabled: this.busy }))
      ),
      this.error ? el("p", { className: "lr-error lr-notice", role: "alert" }, this.error) : null,
      stage === "tactical" && this.nativeView ? this.canvasInput() : null,
      host
    ].filter(Boolean));
    if (stage === "editor") this.editor.mount(host);
    else if (stage === "missions" || stage === "levels") this.operationEditor.mount(host, stage);
    else host.append(this[stage]());
    if (stage !== "flight") clearInterval(this.prepTimer);
    if (stage !== "care") this.cancelCarePulse();
    if (stage === "tactical" && this.nativeView) {
      const { party, movement, targets, visible, grenadeCells } = this.tacticalSelection();
      const recommendationCells = this.mode === "move" ? movement
        : this.encounter.order && !this.encounter.grenade && party.length === 1 && shotsAvailable(party[0])
          ? this.tacticalSelection("move").movement : [];
      this.native.mark(this.encounter, party, movement, targets, visible, this.obstacleOptions(), recommendationCells, grenadeCells);
      if (!this.busy && !this.encounter.pendingTriage && party.length === 1) this.renderCover(party[0]);
    }
    if (!this.busy) this.renderGuide(stage);
  }

  audioIconClass() {
    if (this.audio.muted || this.audio.volumes.master <= 0) return "fa-solid fa-volume-xmark";
    return this.audio.volumes.master < 0.5 ? "fa-solid fa-volume-low" : "fa-solid fa-volume-high";
  }

  setAudioMenuOpen(open) {
    this.audioMenuOpen = open;
    const panel = this.root.querySelector(".lr-audio-panel");
    const trigger = this.root.querySelector(".lr-audio-trigger");
    if (panel) panel.hidden = !open;
    if (trigger) trigger.setAttribute("aria-expanded", String(open));
  }

  audioControl() {
    const icon = el("i", { className: this.audioIconClass(), "aria-hidden": "true" });
    const trigger = el("button", {
      type: "button",
      className: "lr-audio-trigger",
      title: "Sons du jeu",
      "aria-label": "Sons du jeu",
      "aria-haspopup": "true",
      "aria-expanded": String(Boolean(this.audioMenuOpen)),
      "aria-controls": "lr-audio-panel"
    }, icon);
    trigger.addEventListener("click", () => this.setAudioMenuOpen(!this.audioMenuOpen));

    const muteBtn = el("button", {
      type: "button",
      className: "lr-audio-mute",
      "aria-pressed": String(this.audio.muted)
    }, this.audio.muted ? "Activer" : "Couper");
    muteBtn.addEventListener("click", () => {
      this.audio.toggle();
      muteBtn.textContent = this.audio.muted ? "Activer" : "Couper";
      muteBtn.setAttribute("aria-pressed", String(this.audio.muted));
      icon.className = this.audioIconClass();
    });

    const channels = [
      ["master", "Principal"],
      ["effects", "Effets sonores"],
      ["music", "Musiques"]
    ];
    const sliders = channels.map(([key, label]) => {
      const value = Math.round(this.audio.volumes[key] * 100);
      const output = el("output", { className: "lr-audio-value" }, value + " %");
      const input = el("input", {
        type: "range",
        min: "0",
        max: "100",
        step: "1",
        value: String(value),
        "aria-label": label
      });
      input.addEventListener("input", () => {
        const next = Number(input.value);
        output.textContent = next + " %";
        this.audio.setVolume(key, next / 100);
        if (key === "master") icon.className = this.audioIconClass();
      });
      return el("label", { className: "lr-audio-row" },
        el("span", { className: "lr-audio-label" }, label, output),
        input);
    });

    const panel = el("div", {
      id: "lr-audio-panel",
      className: "lr-audio-panel",
      role: "dialog",
      "aria-label": "Réglages audio",
      hidden: !this.audioMenuOpen
    },
      el("div", { className: "lr-audio-head" }, el("strong", {}, "Sons du jeu"), muteBtn),
      ...sliders);

    return el("div", { className: "lr-audio-menu" }, trigger, panel);
  }

  renderCover(unit) {
    const t = this.encounter;
    const covers = adjacentCovers(t, unit);
    const corners = wallCorners(t, unit);
    if (!covers.length && !corners.length) return;
    const leaving = Boolean(unit.inCover);
    const coverRects = [];
    if (!(this.coverCollapsed instanceof Map)) this.coverCollapsed = new Map();
    const coverCollapsed = this.coverCollapsed;
    for (const [index, pos] of covers.entries()) {
      const control = el("div", { className: "lr-cover", "data-cover": String(pos) });
      const effectsId = "lr-cover-effects-" + pos;
      const isCollapsed = () => (coverCollapsed.has(pos) ? coverCollapsed.get(pos) : true);
      const toggle = () => this.transaction(() => {
        const current = this.member;
        if (current?.id !== unit.id || Boolean(current.inCover) !== leaving) return;
        if (leaving) {
          current.inCover = false;
          delete current.lean;
        }
        else if (!takeCover(this.encounter, current, pos)) return;
        else if (this.tour) this.tour.covered = true;
        log(this.encounter, current.name + (leaving ? " quitte le couvert." : " se met à couvert."));
        if (!leaving) this.mode = "move";
      });
      control.append(
        button(leaving ? "Sortir du couvert" : "Se mettre à couvert", toggle,
          { "aria-describedby": effectsId }),
        el("div", { id: effectsId },
          el("strong", {}, leaving ? "Gratuit · fin des effets" : "Gratuit"),
          el("div", {}, (leaving ? "Actuel · " : "") + "+" + COVER + " défense · −" + COVER_PENALTY + " précision")));
      const fold = button("", () => {
        coverCollapsed.set(pos, !isCollapsed());
        updateFold();
        if (this.tour) showTutorial(this);
      }, { kind: "lr-cover-fold" });
      const updateFold = () => {
        const collapsed = isCollapsed();
        control.setAttribute("data-collapsed", String(collapsed));
        fold.textContent = collapsed ? "🛡︎" : "−";
        fold.title = collapsed ? "Afficher le couvert" : "Replier le panneau de couvert";
        fold.setAttribute("aria-label", fold.title);
        fold.setAttribute("aria-expanded", String(!collapsed));
      };
      control.append(fold);
      updateFold();
      this.root.append(control);
      let lastX, lastY, lastWidth, lastHeight, lastCollapsed, lastPrevKey;
      const follow = () => {
        if (!control.isConnected) return;
        if (this.busy) { control.remove(); return; }
        const collapsed = isCollapsed();
        const unitPoint = this.native.coverAnchor(unit.pos, t, true);
        const coverPoint = this.native.coverAnchor(pos, t, true);
        const x = (unitPoint.x + coverPoint.x) / 2;
        const y = (unitPoint.y + coverPoint.y) / 2;
        const prevRects = coverRects.slice(0, index).filter(Boolean);
        const prevKey = prevRects.map(r => `${r.left},${r.top},${r.right},${r.bottom}`).join("|");
        requestAnimationFrame(follow);
        if (x === lastX && y === lastY && lastWidth === window.innerWidth && lastHeight === window.innerHeight && lastCollapsed === collapsed && lastPrevKey === prevKey) return;
        lastCollapsed = collapsed;
        lastX = x;
        lastY = y;
        lastWidth = window.innerWidth;
        lastHeight = window.innerHeight;
        lastPrevKey = prevKey;
        const width = window.innerWidth - Math.min(350, window.innerWidth * .42);
        control.hidden = x < 0 || x > width || y > window.innerHeight || y < 0;
        const size = control.offsetWidth;
        const height = control.offsetHeight;
        if (collapsed) {
          const left = x - size / 2;
          const top = y - height / 2;
          control.style.left = left + "px";
          control.style.top = top + "px";
          coverRects[index] = control.hidden ? null : { left, top, right: left + size, bottom: top + height };
          return;
        }
        let left = Math.max(4, Math.min(width - size - 4, x - size / 2));
        let top = Math.max(66, Math.min(window.innerHeight - height - 4, y - height / 2));
        for (const prev of prevRects) {
          if (left < prev.right + 6 && left + size > prev.left - 6 && top < prev.bottom + 6 && top + height > prev.top - 6) {
            if (coverPoint.y > unitPoint.y && prev.bottom + 8 + height <= window.innerHeight - 4) top = prev.bottom + 8;
            else if (coverPoint.y < unitPoint.y && prev.top - 8 - height >= 66) top = prev.top - 8 - height;
            else if (coverPoint.x > unitPoint.x && prev.right + 8 + size <= width - 4) left = prev.right + 8;
            else if (coverPoint.x < unitPoint.x && prev.left - 8 - size >= 4) left = prev.left - 8 - size;
            else top = Math.min(window.innerHeight - height - 4, prev.bottom + 8);
          }
        }
        control.style.left = left + "px";
        control.style.top = top + "px";
        coverRects[index] = control.hidden ? null : { left, top, right: left + size, bottom: top + height };
      };
      follow();
      const key = ID + ".coverGuide." + game.user.id;
      if (!leaving && !localStorage.getItem(key)) {
        control.children[1].append(el("small", {}, "Clique sur « Se mettre à couvert » pour te protéger des tirs qui traversent cet obstacle. Bouger annule la protection."));
        localStorage.setItem(key, "1");
      }
    }
    if (corners.length) {
      const hasCover = covers.length > 0;
      const leanControl = el("div", { className: "lr-cover lr-lean" });
      const sides = new Set(corners.map(c => c.side));
      const lean = side => this.tacticalAction(async () => {
        const current = this.member, mission = this.encounter;
        if (current?.id !== unit.id || current.pos !== unit.pos) return;
        if (side == null) delete current.lean;
        else if (wallCorners(mission, current).some(c => c.side === side)) {
          current.lean = side;
          current.rotation = facingBetween(current.pos, side, mission);
        }
        else return;
        if (this.tour && side != null) this.tour.leaned = true;
        scout(mission);
        log(mission, current.name + (side == null ? " se redresse." : " se penche à l’angle du mur."));
        await this.native.syncEnemyVisibility(mission);
      });
      if (unit.lean != null) leanControl.append(button("Se redresser", () => lean(null)));
      else for (const side of sides) {
        const a = point(unit.pos, t), b = point(side, t);
        const arrow = b.x > a.x ? "→" : b.x < a.x ? "←" : b.y > a.y ? "↓" : "↑";
        leanControl.append(button("Se pencher " + arrow, () => lean(side),
          { "data-lean": String(side), title: "Gratuit · Voir et tirer depuis la case voisine. Vous pouvez aussi être visé de ce côté." }));
      }
      this.root.append(leanControl);
      const wallPos = corners[0].wall;
      let lastX, lastY, lastWidth, lastHeight, lastCoverKey;
      const followLean = () => {
        if (!leanControl.isConnected) return;
        if (this.busy) { leanControl.remove(); return; }
        const anchor = hasCover ? wallPos : unit.pos;
        const { x, y } = this.native.coverAnchor(anchor, t, hasCover);
        const coverKey = coverRects.filter(Boolean).map(r => `${r.left},${r.top},${r.right},${r.bottom}`).join("|");
        requestAnimationFrame(followLean);
        if (x === lastX && y === lastY && lastWidth === window.innerWidth && lastHeight === window.innerHeight && coverKey === lastCoverKey) return;
        lastX = x;
        lastY = y;
        lastWidth = window.innerWidth;
        lastHeight = window.innerHeight;
        lastCoverKey = coverKey;
        const width = window.innerWidth - Math.min(350, window.innerWidth * .42);
        leanControl.hidden = x < 0 || x > width || y > window.innerHeight || y < 0;
        const size = leanControl.offsetWidth;
        const height = leanControl.offsetHeight;
        let left = Math.max(4, Math.min(width - size - 4, x - size / 2));
        let top = hasCover
          ? Math.max(66, Math.min(window.innerHeight - height - 4, y - height / 2))
          : Math.max(66, y - 10 - height);
        for (const coverRect of coverRects) {
          if (coverRect && left < coverRect.right + 6 && left + size > coverRect.left - 6 && top < coverRect.bottom + 6 && top + height > coverRect.top - 6) {
            const u = point(unit.pos, t), w = point(wallPos, t);
            if (w.x > u.x && coverRect.right + 8 + size <= width - 4) left = coverRect.right + 8;
            else if (w.x < u.x && coverRect.left - 8 - size >= 4) left = coverRect.left - 8 - size;
            else top = Math.max(66, coverRect.top - height - 8);
          }
        }
        leanControl.style.left = left + "px";
        leanControl.style.top = top + "px";
        leanControl.style.setProperty("--tip", Math.min(size - 8, Math.max(8, x - left)) + "px");
      };
      followLean();
    }
  }

  guideId(stage, phase, target, run) {
    return [stage,phase,target?.id,run?.operation].join("/");
  }

  renderGuide(stage) {
    const run = stage === "preview" ? this.test : this.screen === "play" ? this.run : null;
    if (!run && !this.careTrial) { this.tour = null; return; }
    const phase = this.careTrial ? "care" : run.phase;
    const target = ["novel","dispatch"].includes(phase) ? this.guideTarget : this.contract;
    const key = phase === "dispatch" && this.shop && this.guideKey
      ? this.guideKey : this.guideId(stage, phase, target, run);
    const first = key !== this.guideKey;
    const inArmory = phase === "dispatch" && this.shop && stage !== "preview";
    if (!inArmory) this.guideKey = key;
    if (this.tour?.key !== key) this.tour = null;
    const open = () => {
      this.tour = phase === "tactical" ? { key, cameraStep: 0, initStep: 0 } : { key };
      showTutorial(this);
    };
    this.root.querySelector(".lr-top .lr-row").prepend(button("Didacticiel", () => {
      if (phase !== "novel") return open();
      this.tour = { key };
      this.render();
    }));
    if (first && !this.careTrial && !this.shop && !this.error && target?.tutorials?.[phase] === true) open();
    else if (this.tour) showTutorial(this);
  }

  async goMenu() {
    this.tour = this.guideKey = null;
    this.shop = null;
    if (this.busy) return;
    if (["editor", "preview", "missions", "levels"].includes(this.screen) &&
        !await confirm("Quitter l’éditeur", "Les modifications du brouillon qui n’ont pas été enregistrées seront perdues.")) return;
    if (this.nativeView) {
      this.nativeView = false;
      try { await this.native.restore(); }
      catch (error) { console.warn(ID, error); }
    }
    this.cancelCarePulse();
    this.careTrial = null;
    this.error = "";
    this.screen = "menu";
    this.render();
  }

  chooseMode(current) {
    return new Promise(resolve => {
      const dialog = el("dialog", { className: "lr-confirm lr-difficulty", "aria-label": "Difficulté" },
        el("h2", {}, "Choisir la difficulté"),
        el("p", {}, "Modifiable à tout moment. Les soins déjà commencés gardent leur délai."),
        el("form", { method: "dialog" },
          modes.map(mode => el("button", { value: mode.id, "aria-pressed": String(current === mode.id) },
            el("strong", {}, mode.name + (current === mode.id ? " · Actuel" : "")), mode.description)),
          el("button", { value: "" }, "Annuler")));
      dialog.addEventListener("close", () => {
        dialog.remove();
        resolve(dialog.returnValue);
      }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  async changeMode(control) {
    if (this.busy) return;
    const pulse = this.carePulse;
    if (pulse) pulse.pausedAt = performance.now();
    this.busy = true;
    try {
      const current = modeFor(this.run).id;
      const mode = await this.chooseMode(current);
      if (!mode || mode === current) return;
      await game.settings.set(ID, "save", { ...this.run, mode });
      this.run.mode = mode;
      control.textContent = "Difficulté · " + modeFor(this.run).name;
    } catch (error) {
      ui.notifications.error(error.message);
    } finally {
      this.busy = false;
      if (pulse && pulse === this.carePulse) {
        pulse.started += performance.now() - pulse.pausedAt;
        delete pulse.pausedAt;
        this.root.focus({ preventScroll: true });
      }
    }
  }

  menu() {
    return el("div", { className: "lr-hero", style: "background-image:linear-gradient(90deg,#090f17eb,#090f17b3 30%,transparent 55%),url(" + asset("menu-trauma-team.png") + ")" },
      el("div", { className: "lr-hero-content" },
        heading("TRAUMA TEAM  /  NIGHT CITY 2070", "Ligne rouge"),
        el("p", {}, "Une équipe d’extraction. Des balises en détresse. À vous de choisir le prochain appel."),
        el("div", { className: "lr-menu" },
          this.run ? button("Reprendre la partie", () => this.transaction(() => { this.screen = "play"; }), { kind: primary }) : null,
          button("Nouvelle partie", async () => {
            if (this.busy) return;
            const mode = await this.chooseMode();
            if (!mode) return;
            if (this.run && !await confirm("Remplacer la sauvegarde", "Commencer une nouvelle partie efface la progression solo de ce monde.")) return;
            return this.transaction(() => {
              this.run = { ...newRun(this.campaign, mode), campaign: structuredClone(this.campaign) };
              this.crew = [];
              this.screen = "play";
            });
          }, { kind: this.run ? "" : primary }),
          ...(developer ? [
            button("Éditeur narratif", () => this.openEditor()),
            button("Créateur de missions", () => this.openOperations("missions")),
            button("Éditeur de niveaux", () => this.openOperations("levels")),
            button("Paramètres des soins", () => this.openCareOptions()),
            button("Tester les soins", () => { this.openCareOptions(); this.testCare(); }),
            button("Musique et pointeur", () => { this.screen = "media"; this.render(); }),
          ] : []),
          togglePlayerPreview ? button(developer ? "Aperçu joueur" : "Retour au mode DEV",
            togglePlayerPreview, { disabled: this.busy }) : null
        )
      ));
  }

  openEditor() {
    if (!developer) return;
    this.editor = new CampaignEditor(this.campaign, {
      contracts: contractsFor(this.library),
      save: async campaign => {
        await game.settings.set(ID, "campaign", campaign);
        this.campaign = campaign;
      },
      close: () => this.goMenu(), confirm,
      preview: (campaign, node) => {
        this.previewOrigin = "editor";
        this.test = { ...newRun(campaign), campaign, node };
        this.screen = "preview";
        this.render();
      }
    });
    this.screen = "editor";
    this.render();
  }

  openOperations(stage) {
    if (!developer) return;
    this.operationEditor = new OperationEditor(this.library, this.campaign, async library => {
      await game.settings.set(ID,"operations",library);
      this.library = library;
    }, confirm, () => {
      this.previewOrigin = stage;
      this.test = { ...newRun(this.campaign), campaign: structuredClone(this.campaign) };
      pickChoice(this.test, { action: "random", next: this.campaign.start }, this.library);
      this.screen = "preview";
      this.render();
    });
    this.screen = stage;
    this.render();
  }

  media() {
    const keys = ["menuTrack","combatTrack","cursor"];
    const labels = ["Musique des menus","Musique de mission","Fichier du pointeur (.cur ou .png)"];
    const status = el("p", {role:"status"});
    const inputs = keys.map(key => {
      const input = el("input");
      input.value = game.settings.get(ID,key);
      return input;
    });
    const fields = inputs.map((input,i) => el("div", {className:"lr-image-field"},
      el("label",{},labels[i],input),
      i < 2 ? button("Parcourir", () => new foundry.applications.apps.FilePicker({
        type:"audio", current:input.value, classes:["lr-art-picker"], callback:path=>{input.value=path;}
      }).render({force:true})) : null));
    return el("div",{className:"lr-wrap lr-medicine"},heading("LIGNE ROUGE","Musique et pointeur"),
      el("article",{className:"lr-card"},fields,
        el("p", { className: muted }, "Les chemins commencent dans le dossier Data de Foundry."),
        button("Enregistrer", async () => {
          try {
            for (const [i,key] of keys.entries()) await game.settings.set(ID,key,inputs[i].value.trim());
            this.audio.stopTrack();
            this.audio.stage("media");
            status.textContent = "Médias enregistrés.";
          } catch (error) {status.textContent=error.message;}
        }, { kind: primary }),status));
  }

  preview() {
    const run = this.test;
    if (run.phase !== "dispatch") return this.story(run, true);
    if (run.randomMission) return this.dispatch(run);
    const missions = dispatchContracts(this.library, run.missionId);
    return el("div", { className: "lr-wrap" },
      el("h1", {}, "Simuler une mission"),
      button("Retour au brouillon", () => { this.screen = "editor"; this.render(); }),
      missions.map(contract => el("article", { className: "lr-card" },
        el("h2", {}, contract.client + " · " + contract.priority + " · " + contract.area),
        this.simulationButtons(contract))));
  }

  novel() {
    return this.story(this.run, false);
  }

  dialogueScene(run, preview) {
    const target = run.campaign.nodes.find(item => item.id === run.node);
    this.guideTarget = target;
    const guide = this.guideId(preview ? "preview" : "novel", "novel", target, run);
    const practice = this.tour?.key === guide ||
      (guide !== this.guideKey && !this.error && !this.shop && target.tutorials?.novel === true);
    return practice ? radioTest : target;
  }

  story(run, preview) {
    const scene = this.dialogueScene(run, preview);
    const practice = scene === radioTest;
    if (preview && !practice) discoverTerms(run);
    const entries = practice ? radioTest.terms : [...(run.lexicon ?? [])].sort((a, b) => a.term.localeCompare(b.term, "fr"));
    const glossary = el("dialog", { className: "lr-guide lr-lexicon", "aria-label": "Lexique" });
    const results = el("div", {});
    const filter = () => {
      const query = search.value.trim().toLowerCase();
      const matches = entries.filter(entry => entry.term.toLowerCase().includes(query));
      results.replaceChildren(...matches.map(entry => el("section", {},
        el("h2", {}, entry.term), el("p", {}, entry.definition))));
      if (!matches.length) results.textContent = entries.length ? "Aucun résultat." : "Aucun terme découvert pour le moment.";
    };
    const search = el("input", { type: "search", placeholder: "Rechercher un terme", "aria-label": "Rechercher un terme", oninput: filter });
    glossary.append(row(el("strong", {}, "LEXIQUE"), button("Fermer", () => glossary.close())), search, results);
    const open = term => {
      search.value = term;
      filter();
      glossary.showModal();
      search.select();
      glossary.scrollTop = 0;
    };
    const choices = available(scene, run.flags);
    const actions = choices.map(choice => button(choice.label, () => {
      if (practice) return finishRadioTest(this);
      if (!preview) return this.transaction(() => pickChoice(this.run, choice, this.library));
      pickChoice(run, choice, this.library);
      this.render();
    }, { kind: primary }));
    const side = scene.portraitSide === "left" ? "left" : "right";
    const key = scene.portrait ? JSON.stringify([preview, scene.portrait, side]) : null;
    const enter = Boolean(key && key !== this.lastPortrait);
    this.lastPortrait = key;
    return el("div", { className: "lr-story lr-visual-novel" + (key ? " lr-vn-" + side : "") },
      el("div", { className: "lr-story-stage" },
        el("img", { className: "lr-story-image", src: scene.image ? foundry.utils.getRoute(scene.image) : art(), alt: "" }),
        scene.portrait ? el("figure", { className: "lr-portrait lr-portrait-" + side + (enter ? " lr-portrait-enter" : "") },
          el("img", { src: foundry.utils.getRoute(dialoguePortrait(scene.portrait)), alt: "" })) : null
      ),
      el("article", {},
        row(heading(scene.speaker || run.campaign.title, scene.title || "Dialogue"),
          button("Lexique · " + entries.length, () => open(""))),
        glossary,
        el("p", { className: "lr-dialogue" }, dialogueParts(scene).map(part => typeof part === "string" ? part :
          button(part.text, () => open(part.entry.term), { kind: "lr-term", title: "Consulter le lexique" }))),
        el("div", { className: "lr-menu" }, actions,
          !choices.length ? el("p", { className: muted }, "Fin de la scène.") : null,
          !choices.length && !preview ? button("Menu principal", () => this.goMenu()) : null,
          preview ? button("Retour au brouillon", () => { this.screen = "editor"; this.render(); }) : null)
      ));
  }

  simulationButtons(contract) {
    const simulate = success => {
      report(this.test, contract, success, "Aperçu");
      delete this.test.randomMission;
      this.test.phase = "novel";
      this.render();
    };
    return row(button("Réussite", () => simulate(true)), button("Échec", () => simulate(false)));
  }

  async acceptMission(run, selected) {
    const preview = run !== this.run;
    if (new Set(this.crew).size !== 3 || !this.crew.every(id=>canDeploy(run,id))) return;
    const mode = preview ? await this.chooseMode() : this.run.mode;
    if (preview && !mode) return;
    if (preview && !await confirm("Lancer une nouvelle partie",
      "Le brouillon non enregistré sera perdu. La mission remplacera la sauvegarde solo éventuelle.")) return;
    return this.transaction(() => {
      if (preview) {
        this.run = structuredClone(run);
        this.run.mode = mode;
        this.screen = "play";
      }
      const contract = assignPlan(selected, this.library);
      delete this.run.missionId;
      delete this.run.randomMission;
      if (contract.successNode || contract.failureNode) {
        this.run.campaign = structuredClone(this.campaign);
        if (!this.run.campaign.nodes.some(node => node.id === this.run.node)) this.run.node = this.run.campaign.start;
      }
      Object.assign(this.run, { phase: "flight", contract: contract.id, contractData: contract, crew: [...this.crew],
        operation: foundry.utils.randomID(), seed: contract.seed ?? Math.floor(Math.random() * 4294967296),
        flight: prepare(this.run, Date.now(), this.crew) });
    });
  }

  dispatch(run = this.run) {
    const preview = run !== this.run;
    this.crew = this.crew.filter(id=>canDeploy(run,id));
    const armorer = this.crew[0] ?? CREW.find(u=>humanityOf(run,u.id)>0)?.id;
    if (!preview && this.shop) return armoryView(this);
    const simulate = preview && this.previewOrigin === "editor";
    const contracts = run.randomMission ? [run.randomMission] : dispatchContracts(this.library, run.missionId);
    const groups = new Map();
    for (const contract of contracts) {
      if (!groups.has(contract.area)) groups.set(contract.area, []);
      groups.get(contract.area).push(contract);
    }
    const selected = contracts.find(contract => contract.id === this.dispatchSelection) ?? contracts[0];
    this.guideTarget = selected;
    const selectContract = id => { this.dispatchSelection = id; this.render(); };
    const missionSelect = el("select",{ "aria-label":"Contrat actif",onchange:event=>selectContract(event.target.value) },
      contracts.map(item=>el("option",{value:item.id},item.client + " · " + item.area)));
    missionSelect.value=selected.id;
    return el("div", { className: "lr-wrap lr-dispatch" },
      el("div", { className: "lr-dispatch-head" },
        heading("POSTE DE VEILLE", "Night City"),
        !preview && armorer ? button("Armurerie · Dotations", () => { this.shop = {agent:armorer}; this.render(); }, {kind:primary}) : null,
        preview ? button("Retour au brouillon", () => { this.screen = this.previewOrigin; this.render(); }) : this.run.history.length ? el("details", {}, el("summary", {}, "Journal des sorties (" + this.run.sorties + ")"),
          el("ul", {}, this.run.history.map(item => el("li", {}, item.client + " — " + item.reason + (item.reward < 0 ? "  Malus " : "  +") + item.reward + " €$")))) : null
      ),
      el("div", { className: "lr-dispatch-grid" },
        el("div", { className: "lr-city-frame" }, el("div", { className: "lr-city", "aria-label": "Carte des appels de Night City" },
          el("img", { src: asset("nightcity-io.jpg"), alt: "Carte des districts de Night City" }),
          [...groups.values()].map((group, index) => {
            const active = group.indexOf(selected);
            const contract = group[active] ?? group[0];
            const count = group.length > 1 ? " ×" + group.length : "";
            return button(contract.priority + count, () => {
              selectContract(group[(active + 1) % group.length].id);
              this.root.querySelector('[data-pin="' + index + '"]')?.focus();
            }, {
              kind: "lr-pin" + (active >= 0 ? " lr-selected" : ""),
              "aria-pressed": String(active >= 0), "data-pin": index,
              title: contract.area + " · " + contract.client + (count ? " · Cliquer pour changer de mission" : ""),
              style: "left:" + contract.pin[0] + "%;top:" + contract.pin[1] + "%"
            });
          })
        )),
        el("article", { className: "lr-card lr-contract" },
          row(badge(selected.priority), contracts.length === 1 ? selected.area : missionSelect),
          run.missionId && contracts.length > 1
            ? el("p", { role: "alert" }, "Mission introuvable. Choisis un autre contrat.") : null,
          el("div", { className: "lr-dispatch-client" },
            run.randomMission ? null : el("img", { src: foundry.utils.getRoute(clientPortrait(selected)), alt: "" }),
            el("h2", {}, selected.client)),
          el("p", {}, selected.details),
          run.randomMission ? el("p", { className: muted }, "Mission aléatoire · Plan · " + selected.planName) : null,
          el("p", { className: muted }, selected.reward + " €$ · " + selected.threats + " hostiles · " + missionRoundLimit(selected) + " tours pour stabiliser ou évacuer"),
          el("p", { className: muted }, "Faction locale · " + gangsForArea(selected.area).map(g => g.name).join(" ou ")),
          simulate ? this.simulationButtons(selected) : button("Accepter la mission",
            () => this.acceptMission(run, selected), { kind: primary, disabled: this.crew.length !== 3 })
        ),
        simulate ? null : el("div", { className: "lr-team-info" },
          el("h2", {}, "Équipe au sol · " + this.crew.length + "/3"),
          !CREW.some(unit => unit.medic && this.crew.includes(unit.id))
            ? el("p", { role: "alert" }, "Sans Suture ou Patch, vous ne pourrez pas identifier le client.") : null,
          run===this.run ? el("p", { className: muted },
            "Sélectionne un agent pour acheter du bêtahalopéridol sur sa fiche · "+blockerCost+" €$ · +2d6 humanité (max. "+maxHumanity+")") : null
        ),
        simulate ? null : this.dispatchRoster(run)
      ),
    );
  }

  dispatchRoster(run) {
    return el("div", { className: "lr-roster" }, CREW.map(unit => {
      const kit=crewEquipment(unit.id), gear=loadout(run,unit.id), chosen=this.crew.includes(unit.id);
      const {hp,maxHp} = healthOf(run,unit.id);
      const humanity = humanityOf(run,unit.id);
      const select = button(el("span", {className:"lr-crew-option"},
        el("img", { src: foundry.utils.getRoute(crewPortrait(unit.id)), alt: "" }),
        el("span",{},el("strong",{},unit.name+" · "+unit.role),
          el("span",{},gear.gun?.name??kit.weapon),
          marks("Armure du corps", "shield-halved", gear.body?.body??kit.sp),
          gear.head ? marks("Armure de tête", "helmet-safety", gear.head.head) : null,
          el("span",{},kit.implant+(gear.ids.length?" · "+gear.ids.length+" ajouts":"")),
          el("span", { className: "lr-traits" },
            marks("Réflexes", "bolt", kit.ref-gear.penalty),
            marks("Technique", "wrench", kit.tech),
            marks("Mouvement", "person-running", Math.max(1,kit.move-gear.penalty+(gear.bonus.move??0))),
            marks("Corps", "dumbbell", kit.body)))
      ), () => {
        this.crew=chosen?this.crew.filter(id=>id!==unit.id):[...this.crew,unit.id];
        this.render();
        this.root.querySelector('[data-crew="'+unit.id+'"]')?.focus({preventScroll:true});
      },{kind:chosen?"lr-selected":"",disabled:!canDeploy(run,unit.id) || (!chosen && this.crew.length>=3),
        "aria-pressed":String(chosen),"data-crew":unit.id});
      return el("div",{className:"lr-agent"},select,
        vitals(hp, maxHp, humanity),
        el("small",{},humanityStatus(humanity)),
        run===this.run && chosen && humanity>0 && humanity<maxHumanity
          ? button("Bêtahalopéridol · +2d6 humanité · "+blockerCost+" €$",async ()=>{
              let result;
              await this.transaction(()=>{ result=buyBlockers(this.run,unit.id); });
              if (result && !this.error) ui.notifications.info(unit.name+" · Bêtahalopéridol ("+result.dice.join(" + ")+") · +"+result.gain+" humanité · "+humanityOf(this.run,unit.id)+"/"+maxHumanity);
            },{disabled:run.credits<blockerCost,title:"À 0 humanité, le personnage quitte l’équipe."})
          : null,
        run===this.run && humanity>0 && hp<maxHp
          ? button("Soins complets · "+healingCost+" €$",()=>this.transaction(()=>heal(this.run,unit.id)),
              {disabled:run.credits<healingCost, title:"Soigner "+unit.name})
          : null);

    }));
  }

  // Keep the flight phase key for campaign tutorials and existing saves.
  flight() {
    clearInterval(this.prepTimer);
    if (!this.run.flight?.deadline) this.run.flight = prepare(this.run);
    const prep = this.run.flight;
    const clock = el("strong", {role:"timer"});
    const bar = el("div", {className:"lr-prep-track"});
    const crew = (this.run.crew ?? this.crew).map(id => CREW.find(unit => unit.id === id));
    const active = crew.find(unit => unit.id === prep.agent) ?? crew[0];
    const current = supplyFor(prep, active);
    const selectAgent = id => {
      if (this.busy || this.run.flight !== prep) return;
      prep.agent = id;
      this.render();
      this.root.querySelector('[data-agent="' + id + '"]')?.focus({preventScroll:true});
    };
    const choose = async id => {
      if (this.busy || (this.prepHold ?? Date.now()) >= prep.deadline || this.run.flight !== prep) return;
      await this.transaction(() => {
        const flight = this.run.flight;
        flight.choices ??= Object.fromEntries(crew.map(unit => [unit.id, supplyFor(flight, unit).id]));
        delete flight.choice;
        flight.choices[active.id] = id;
      });
      this.root.querySelector('[data-supply="' + id + '"]')?.focus({preventScroll:true});
    };
    const panel = el("section", {className:"lr-prep"},
      cabin(prep, this.prepHold ?? Date.now()),
      el("div", {className:"lr-prep-clock"}, "DÉBARQUEMENT", clock, bar),
      el("div", {className:"lr-prep-console"},
        el("small", {}, "NAVI   /   " + this.contract.area),
        el("h2", {}, "Équipement secondaire · " + active.name),
        el("div", {className:"lr-prep-agents"}, crew.map(unit =>
          button([el("strong", {}, unit.name), el("span", {}, supplyFor(prep, unit).name)],
            () => selectAgent(unit.id), {"data-agent":unit.id, "aria-pressed":String(unit === active)}))),
        el("div", {className:"lr-supplies"}, supplies.map(({id,name,detail,cost,icon,medic}) =>
          button([el("i", {className:"fa-solid fa-"+icon,"aria-hidden":"true"}),
            el("strong", {}, name), el("span", {}, medic && !active.medic ? "Personnel médical requis" : detail),
            cost && (!medic || active.medic) ? el("em", {}, cost) : null], () => choose(id),
            {"data-supply":id, disabled:medic && !active.medic, "aria-pressed":String(id === current.id)}))),
        el("div", {className:"lr-prep-footer"},
          el("span", {}, "Sélectionnez un agent puis son équipement. Les trois choix seront validés à zéro."),
          button(this.error ? "Réessayer" : "Débarquer maintenant", () => this.finishPrep(), {kind:primary}))));
    const tick = () => {
      const ms = Math.max(0, prep.deadline - (this.prepHold ?? Date.now()));
      this.audio.cabin?.update(prep.duration - ms, ms);
      const seconds = Math.ceil(ms / 1000);
      clock.textContent = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2,"0")).join(":");
      bar.style.setProperty("--left", Math.min(1, ms / prep.duration));
      panel.classList.toggle("urgent", ms <= 5000);
      panel.classList.toggle("departure", prep.duration - ms < 3000);
      if (!ms && !this.busy && this.prepHold == null) {
        clearInterval(this.prepTimer);
        if (!this.error && this.screen === "play" && this.run.flight === prep) this.finishPrep();
      }
    };
    this.prepTimer = setInterval(tick, 100);
    queueMicrotask(() => { if (panel.isConnected) tick(); });
    return panel;
  }

  finishPrep() {
    if (this.busy || this.run.phase !== "flight") return;
    clearInterval(this.prepTimer);
    return this.transaction(() => {
      this.run.tactical = insertTeam(this.run, this.contract);
      this.run.phase = "tactical";
      this.mode = "move";
      this.group = [];
      this.selected = this.run.tactical.team[0].id;
    });
  }

  tacticalAction(change) {
    if (!this.encounter.pendingTriage) return this.transaction(change);
  }

  selectUnit(unit) {
    if (this.busy || this.encounter.pendingTriage || (this.encounter.order && this.member?.id !== unit.id)) return;
    this.group = [];
    if (this.tour) this.tour.unit = unit.id;
    this.selected = unit.id;
    this.mode = "move";
    this.native.fit(this.encounter, { force: true, keepZoom: true, unit });
    this.render();
    this.root.querySelector('[data-unit="' + unit.id + '"]')?.focus({ preventScroll: true });
  }

  selectMode(mode) {
    if (this.busy || this.encounter.pendingTriage) return;
    if (mode === "move" && !this.canSelectMove()) return;
    if (mode === "grenade" && !this.canThrowGrenade(this.member)) return;
    if (mode !== "move" && mode !== "grenade" && !this.canFire(this.member, mode === "aim")) return;
    const scrollTop = this.root.querySelector(".lr-page")?.scrollTop;
    if (this.tour) this.tour.command = true;
    if (this.tour && mode === "aim") this.tour.aimed = true;
    this.mode = mode;
    this.render();
    const selected = this.root.querySelector('[data-mode="' + mode + '"]');
    if (selected && scrollTop) selected.closest(".lr-page").scrollTop = scrollTop;
    selected?.focus({ preventScroll: true });
    selected?.scrollIntoView({ block: "nearest" });
  }

  cycleCombatMode(event) {
    if (this.busy || event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const modes = [...event.currentTarget.querySelectorAll("button[data-mode]:enabled")].map(b => b.dataset.mode);
    if (modes.length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    // Group small trackpad deltas across renders.
    const direction = Math.sign(event.deltaY);
    if (event.timeStamp - this.lastModeWheel > 180 || Math.sign(this.modeDelta) !== direction) this.modeDelta = 0;
    this.lastModeWheel = event.timeStamp;
    this.modeDelta += event.deltaMode ? direction * 40 : event.deltaY;
    if (Math.abs(this.modeDelta) < 40) return;
    this.modeDelta = 0;
    const index = modes.indexOf(this.mode);
    this.selectMode(modes[index < 0 ? 0 : (index + direction + modes.length) % modes.length]);
  }

  moveAllowance(unit) {
    const remaining = unit.movement ?? unit.move;
    return this.encounter.carrier === unit.id ? Math.floor(remaining / 2) : remaining;
  }

  canMove(party = this.party) {
    if (!party.length || this.encounter.pendingTriage) return false;
    return party.every(unit => this.moveAllowance(unit) > 0);
  }

  canSelectMove() {
    if (this.canMove()) return true;
    return this.party.length === 1 && !this.encounter.pendingTriage && Boolean(this.member)
      && neighbors(this.member.pos, this.encounter).some(pos => obstacleAction(this.encounter, this.member, pos));
  }

  canAct(unit) {
    return unit.action;
  }

  canThrowGrenade(unit) {
    return Boolean(unit?.grenade?.count > 0 && this.canAct(unit));
  }

  canFire(unit, aimed) {
    const t = this.encounter;
    if (!t?.order || !shotsAvailable(unit, aimed)) return false;
    const visible = visibleCells(t);
    return t.enemies.some(enemy => isEnemyActive(enemy) && visible.has(enemy.pos));
  }

  get party() {
    const t = this.encounter;
    if (!t.pendingTriage && !t.order && this.group.length) return t.team.filter(unit => unit.hp > 0 && this.group.includes(unit.id));
    return this.member ? [this.member] : [];
  }

  tacticalSelection(mode = this.mode) {
    const t = this.encounter;
    const member = this.member;
    const visible = visibleCells(t);
    const party = this.party;
    if (t.pendingTriage) return { party, visible, movement: [], targets: [], grenadeCells: [] };
    if (mode === "grenade") {
      const grenadeCells = this.canThrowGrenade(member)
        ? [...visible].filter(pos => t.cells[pos] !== "#" && distance(member.pos, pos, t) <= 8)
        : [];
      return { party, visible, movement: [], targets: [], grenadeCells };
    }
    const paths = mode === "move"
      ? party.map(unit => reachable(t, unit, this.moveAllowance(unit), this.native.canStep)) : [];
    const movement = paths.length ? [...paths[0].keys()].filter(pos => visible.has(pos)
      && paths.every(path => path.has(pos)) && party.some(unit => unit.pos !== pos)) : [];
    const targets = mode !== "move" && this.canFire(member, mode === "aim")
      ? t.enemies.filter(unit => visible.has(unit.pos) && canShoot(t, member, unit) && this.native.clearShot(member, unit)) : [];
    return { party, visible, movement, targets, grenadeCells: [] };
  }

  victimActions(member) {
    const disabled = !this.canAct(member);
    return nearbyVictims(this.encounter, member).map(v => {
      const label = "Victime " + v.number;
      if (!v.identified) return button(
        [el("span", { className: "lr-action-label" }, "Identifier · " + label), actionCostTag("Triage · 1 action", "triage")],
        () => this.transaction(() => identifyVictim(this.encounter, this.member, v.id)),
        {
          kind: disabled ? "" : primary,
          disabled,
          "data-identify": true,
          title: disabled
            ? "Action déjà consommée : terminez le tour pour identifier cette victime."
            : "Nécessite une action disponible. L’identification ouvre la décision médicale qui consomme l’action."
        });
      const client = v.id === "client";
      const decide = stabilize => this.transaction(() => resolveVictim(this.run, this.member, v.id, stabilize));
      return el("div", { className: "lr-actions" },
        el("p", {
          className: "lr-victim-identity",
          "data-client": client ? "true" : "false",
          role: "status"
        },
        el("strong", {}, client ? "Client confirmé" : "Pas le client"),
        el("span", {}, client
          ? this.contract.client + " correspond au contrat."
          : "Cette victime n’est pas " + this.contract.client + ".")),
        el("strong", {}, label + (v.insured ? " · Assuré" : " · Non-assuré")),
        client ? button(
          [el("span", { className: "lr-action-label" }, "Stabiliser avec " + member.name), actionCostTag("1 action", "action")],
          () => this.stabilize(),
          { kind: primary, disabled, "data-stabilize": true, title: disabled ? "Action déjà consommée." : "Consomme l’action de cet agent." }) :
        button(
          [el("span", { className: "lr-action-label" }, "Stabiliser" + (v.insured ? " · Aucun frais" : " · −" + victimFee + " €$ · +1d6 humanité par agent")), actionCostTag("1 action", "action")],
          () => decide(true), { disabled, title: disabled ? "Action déjà consommée." : "Consomme l’action de cet agent." }),
        button(
          [el("span", { className: "lr-action-label" }, "Ne pas stabiliser · " + (v.insured ? "−" + victimFee + " €$ · " : "") + "−1d6 humanité par agent"), actionCostTag("1 action", "action")],
          () => decide(false), { disabled, title: disabled ? "Action déjà consommée." : "Consomme l’action de cet agent." }));
    });
  }

  tactical() {
    if (!this.nativeView) return el("div", { className: "lr-wrap" },
      heading(this.contract.area, t.gangName ? "Scène · " + t.gangName : "Scène de mission"),
      button("Ouvrir la scène", () => this.transaction(() => {}), { kind: primary }));
    const t = this.encounter;
    const member = this.member;
    const supply = member && supplies.find(item => item.id === member.supply);
    if (t.pendingTriage) {
      const isClient = t.pendingTriage.victim === "client";
      return el("div", { className: "lr-tactical" },
        el("aside", { className: "lr-ops" },
          heading(member.name, isClient ? "Client identifié" : "Autre victime"),
          el("p", {}, isClient
            ? "Le contrat correspond. Choisissez les soins avant toute autre action. Ce choix utilise votre action."
            : "Ce n’est pas le client recherché. Choisissez les soins avant toute autre action. Ce choix utilise votre action."),
          this.victimActions(member)));
    }
    const remaining = roundsRemaining(t);
    const maneuver = this.obstacleAt(this.obstacleOptions()[0]);
    const protectedAgainst = member && t.order ? t.enemies.filter(enemy =>
      coverBonus(t, enemy, member) && canShoot(t, enemy, member) && visibleCells(t).has(enemy.pos)
      && this.native.clearShot(enemy, member)) : [];
    const carrier = t.team.find(unit => unit.id === t.carrier);
    const client = t.victims?.find(v => v.id === "client");
    const retreat = retreatReason(t);
    const canDrop = Boolean(member && carrier === member);
    const canLift = t.integrity > 0 && client?.stabilized !== null && t.found && member && this.canAct(member) && carrier !== member
      && distance(member.pos, carrier ? carrier.pos : t.client, t) <= 1;
    const extractionReady = canExtract(t);
    const immediate = canExtractHere(t);
    const party = this.party;
    const canCare = t.integrity > 0 && !client && isMedic(member) && t.found && this.canAct(member) && !t.medicineUsed
      && distance(member.pos,carrier?.pos??t.client,t) <= 1;
    const turnComplete = Boolean(t.order && member && !this.canAct(member) && !shotsAvailable(member) && this.moveAllowance(member) <= 0);
    return el("div", { className: "lr-tactical" },
      el("aside", { className: "lr-ops" },
        t.order ? el("strong", { className: "lr-contact" }, "Contact !") : null,
        el("header", { className: "lr-heading" },
          el("p", { className: "lr-ops-status" },
            el("span", {}, this.contract.area),
            el("span", {}, t.order ? "Round " + t.round : "Exploration")),
          el("h1", {},
            this.contract.priority ? el("span", {
              className: "lr-contract-tier",
              "data-tier": this.contract.priority.toLowerCase()
            }, this.contract.priority) : null,
            this.contract.client)),
        el("h2", {}, t.integrity <= 0 ? "Repli vers la Navi" : !t.found ? (t.victims ? "Identifiez les victimes avec un médecin" : "Localiser le client") : !carrier ? "Rejoindre le client" : extractionReady ? "Embarquement disponible" : "Revenir près de la Navi"),
        clientVitalBar(t, remaining),
        retreat ? el("p", {}, retreat + " Un survivant doit rejoindre la Navi pour évacuer l’équipe.") : null,
        el("div", { className: "lr-unit-list" }, t.team.map((unit, index) =>
          button([
            el("span", { className: "lr-unit-head" },
              el("span", { className: "lr-unit-name" }, (index + 1) + "  " + unit.name + (t.carrier === unit.id ? "  + client" : "")),
              actionPip(unit, t)),
            gauge("PV de " + unit.name, "heart-pulse", unit.hp, unit.maxHp, "health")
          ],
            () => this.selectUnit(unit), { disabled: unit.hp <= 0 || (t.order && unit.id !== member?.id),
              kind: party.includes(unit) ? "lr-selected" : "", "data-unit": unit.id,
              "data-action-state": unit.hp > 0 ? actionState(unit, t).key : "down",
              title: supplies.find(item => item.id === unit.supply)?.name })
        )),
        member ? el("div", { className: "lr-actions", onwheel: event => this.cycleCombatMode(event) },
          el("h3", {}, party.length > 1 ? party.length + " agents · destination commune" : [member.weapon, magazine(member)]),
          actionBadge(member, t, "lr-action-status"),
          button([el("span", { className: "lr-action-label" }, "Déplacer [M]"), actionCostTag("Gratuit", "free"), marks("Cases", "person-running", Math.min(...party.map(unit => this.moveAllowance(unit))))], () => this.selectMode("move"),
            { kind: this.mode === "move" ? "lr-selected" : "", disabled: !this.canSelectMove(), "data-mode": "move",
              title: this.canMove(party)
                ? "Ne consomme pas l’action. Clic gauche sur un allié pour le sélectionner. Clic droit sur une case bleue pour avancer."
                : this.canSelectMove()
                  ? "Plus de déplacement disponible. Clic droit sur l’obstacle en jaune pour le pousser ou le franchir."
                  : "Plus de déplacement disponible." }),
          t.order ? button([el("span", { className: "lr-action-label" }, "Tir [T]"), actionCostTag(!this.canAct(member) && shotsAvailable(member) ? "2e tir" : "1 action", "action"), marks("Tirs restants", "crosshairs", shotsAvailable(member))], () => this.selectMode("shot"),
            { kind: this.mode === "shot" ? "lr-selected" : "", disabled: !this.canFire(member, false), "data-mode": "shot", title: "Consomme l’action (ou le 2e tir disponible). Clic droit sur une cible pour tirer." }) : null,
          t.order ? (() => {
            const aimBonus = member.kit?.bonus?.aim ?? 0;
            const aimMod = aimBonus ? `−8/+${aimBonus}` : "−8";
            const aimTitle = `Malus ${aimBonus ? `−8 (+${aimBonus} bonus de visée)` : "−8"} au jet d’attaque, dégâts ×2 après armure. Consomme toute l’action (pas de 2e tir). Clic droit sur une cible pour tirer.`;
            return button([
              el("span", { className: "lr-action-label" }, "Tir à la tête"),
              actionCostTag("1 action", "action"),
              el("span", { className: "lr-action-hint" }, `${aimMod} au jet · dégâts ×2`)
            ], () => this.selectMode("aim"),
              { kind: this.mode === "aim" ? "lr-selected" : "", disabled: !this.canFire(member, true), "data-mode": "aim", title: aimTitle });
          })() : null,
          member.grenade ? button([el("span", { className: "lr-action-label" }, (member.grenade.type === "emp" ? "Grenade IEM" : member.grenade.type === "smoke" ? "Fumigène" : "Grenade frag") + " [G]"), actionCostTag("1 action", "action"), marks("Grenades", "bomb", member.grenade.count)], () => this.selectMode("grenade"),
            { kind: this.mode === "grenade" ? "lr-selected" : "", disabled: !this.canThrowGrenade(member), "data-mode": "grenade", title: "Consomme 1 action. Clic droit sur une case visible à portée (8 cases) pour lancer." }) : null,
          button([el("span", { className: "lr-action-label" }, "Recharger [R]"), actionCostTag("1 action", "action")], () => this.reload(), { "data-reload": true, title: "Recharger consomme toute l’action de cet agent.", disabled: !this.canAct(member) || member.ammo >= member.maxAmmo || !member.reserve }),
          member.ref >= 8 ? el("span", {
            className: "lr-badge",
            title: "À chaque tir reçu, le jeu compare le SD de portée au jet d’esquive et garde le score le plus élevé."
          }, "Défense automatique") : null,
          member.inCover ? el("span", { className: "lr-badge" }, "À couvert · précision −" + COVER_PENALTY) : null,
          protectedAgainst.length ? el("span", { className: "lr-badge",
            title: "Obstacle adjacent entre vous et le tireur. Un tir de flanc peut contourner le couvert."
          }, "Couvert +" + COVER + " face à " + protectedAgainst.map(enemy => enemy.name).join(", ")) : null,
          maneuver ? el("span", { className: "lr-badge" },
            "Faites un clic droit sur l’obstacle en jaune pour le " + (maneuver.push ? "pousser" : "franchir") + " · 1 action") : null,
          fieldCareTargets(t, member).map(ally => button(
            [el("span", { className: "lr-action-label" }, "Soigner " + ally.name + " · +" + fieldCareGain(ally) + " PV · " + (t.freeCare || member.freeCare ? "Kit gratuit" : fieldCareCost + " €$")), actionCostTag("1 action", "action")],
            () => this.tacticalAction(async () => {
              const patient = treatAlly(this.run, this.member, ally.id);
              if (patient) await this.native.applyCare(patient);
            }), { disabled: !t.freeCare && !member.freeCare && this.run.credits < fieldCareCost,
              title: "Consomme 1 action · Solde de l’équipe : " + this.run.credits + " €$" })),
          this.victimActions(member),
          canDrop ? button([el("span", { className: "lr-action-label" }, "Poser le client"), actionCostTag("Gratuit", "free")], () => this.drop(), { "data-drop": true, title: "Ne consomme pas l’action." }) : null,
          canLift ? button([el("span", { className: "lr-action-label" }, carrier ? "Prendre le client (de : " + carrier.name + ")" : "Prendre le client"), actionCostTag("1 action", "action")], () => this.lift(), { kind: primary, "data-lift": true, title: "Consomme 1 action." }) : null,
          canCare ? button([el("span", { className: "lr-action-label" }, "Stabiliser avec " + member.name), actionCostTag("1 action", "action")], () => this.stabilize(), { "data-stabilize": true, title: "Consomme 1 action." }) : null
        ) : null,
        extractionReady ? button(immediate ? "Extraction" : "Embarquer le client", () => this.beginCare(), { kind: primary, "data-extract": true }) : null,
        retreat ? button("Extraction d’urgence", () => this.retreat(), { "data-retreat": true, disabled: !canRetreat(t) }) : null,
        canAbandon(t) ? button("Abandonner la mission", () => this.abandon(), { "data-abandon": true }) : null,
        t.grenade ? badge("Grenade · quittez la zone rouge avant le prochain tour de " +
          t.enemies.find(enemy => enemy.id === t.grenade.source)?.name) : null,
        button(t.order ? "Fin du tour [Espace]" : "Fin du tour d’équipe [Espace]", () => this.endMissionTurn(), {
          kind: turnComplete ? primary + " lr-turn-ready" : primary,
          "data-end": true,
          "data-turn-ready": turnComplete ? "true" : undefined
        }),
        el("p", { className: muted }, (t.order ? "Molette sur les actions pour changer de mode · " : "") + "Molette sur la carte pour zoomer · ZQSD ou bords pour défiler · Début pour recentrer"),
        el("ol", { className: "lr-log", "aria-label": "Journal tactique", role: "log" }, t.log.map(entry => el("li", {}, entry)))
      ),
      member ? el("div", { className: "lr-active-member" },
        el("img", { src: foundry.utils.getRoute("systems/trauma-team/solo/assets/portraits/" + member.id + "-sans-casque.png"), alt: "" }),
        el("div", { className: "lr-member-details" },
          el("div", { className: "lr-member-identity" },
            el("strong", {}, member.name), el("span", {}, member.role)),
          vitals(member.hp, member.maxHp, humanityOf(this.run, member.id)),
          marks("Cases", "person-running", this.moveAllowance(member)),
          carrier === member ? "Porte le client" : null,
          el("div", {}, member.weapon),
          magazine(member),
          ammunitionReserve(member),
          supply ? el("div", { className: "lr-member-supply" },
            el("div", { className: "lr-member-supply-title" },
              el("i", { className: "fa-solid fa-" + supply.icon, "aria-hidden": "true" }),
              el("strong", {}, supply.name),
              (supply.id === "care" && !member.freeCare) || (supply.grenade && !member.grenade?.count) ? el("span", { className: "lr-member-supply-used" }, "Utilisé") : null),
            el("div", { className: "lr-member-supply-effect" },
              supply.detail,
              supply.cost ? el("em", {}, " · " + supply.cost) : null)
          ) : null,
          actionBadge(member, t, "lr-member-status")
        )
      ) : null);
  }

  obstacleOptions() {
    return this.member ? neighbors(this.member.pos, this.encounter).filter(pos => this.obstacleAt(pos)) : [];
  }

  obstacleAt(pos) {
    if (this.mode === "move" && this.party.length === 1 && !this.encounter.pendingTriage)
      return obstacleAction(this.encounter, this.member, pos);
  }

  enemyAt(pos) {
    if (pos == null || !this.encounter?.enemies) return null;
    const visible = this.native?.visible ?? visibleCells(this.encounter);
    if (!visible.has(pos)) return null;
    return this.encounter.enemies.find(enemy => isEnemyActive(enemy) && enemy.pos === pos) ?? null;
  }

  canvasInput() {
    let start, box;
    const tip = this.native.positionTip = el("div", { className: "lr-position-tip" },
      el("strong", {}, "Position de tir conseillée"),
      "Cette case offre le meilleur compromis entre la facilité de toucher une cible et le risque de riposte des ennemis visibles.");
    const advice = [...tip.childNodes];
    let shownEnemyKey = null;
    const leave = () => {
      shownEnemyKey = null;
      tip.classList.remove("lr-enemy-tip");
      tip.style.removeProperty("--enemy-color");
      tip.remove();
      this.native.stopScroll();
    };
    const layer = el("div", { className: "lr-canvas-click", "aria-hidden": "true",
      oncontextmenu: event => {
        event.preventDefault();
        event.stopPropagation();
        if (!start && !box && event.button === 2) this.handleCanvasClick(event);
      },
      ondblclick: event => event.preventDefault(),
      onwheel: event => {
        tip.remove();
        event.preventDefault();
        event.stopPropagation();
        if (this.busy || start || !event.deltaY) return;
        const delta = event.deltaMode ? Math.sign(event.deltaY) * 100 : event.deltaY;
        this.native.browse(0, 0, Math.exp(-Math.max(-200, Math.min(200, delta)) / 500));
      },
      onpointerleave: leave,
      onpointercancel: leave,
      onclick: event => { if (!box) this.handleCanvasClick(event); },
      onpointerdown: event => {
        leave();
        if (this.busy || this.encounter.pendingTriage || this.encounter.order || event.button !== 0 || !event.isPrimary) return;
        layer.setPointerCapture(event.pointerId);
        start = { x: event.clientX, y: event.clientY };
      },
      onpointermove: event => {
        if (!this.busy && !start && !event.buttons && event.pointerType === "mouse") {
          const pos = this.native.cellAt(event.clientX, event.clientY);
          const enemy = this.enemyAt(pos);
          const action = !enemy && this.obstacleAt(pos);
          if (enemy || action || (pos != null && pos === this.native.recommendedCell)) {
            if (enemy) {
              const enemyKey = enemy.id + ":" + enemy.hp + ":" + enemy.maxHp + ":" + Boolean(enemy.fleeing);
              if (shownEnemyKey !== enemyKey) {
                shownEnemyKey = enemyKey;
                const weapons = enemyWeaponLabels(enemy).join(" · ");
                const health = enemyHealthStatus(enemy);
                const nodes = [el("strong", {}, enemy.name || "Ennemi")];
                nodes.push(el("div", {
                  className: "lr-enemy-health",
                  role: "img",
                  "aria-label": health.label,
                  style: "--enemy-health-color:" + health.css
                },
                  el("span", { className: "lr-enemy-health-track", "aria-hidden": "true" },
                    el("span", { className: "lr-enemy-health-fill", style: "width:" + (health.ratio * 100).toFixed(1) + "%" }))));
                if (enemy.fleeing) nodes.push(el("div", { className: "lr-enemy-fleeing" }, "En fuite"));
                if (weapons) nodes.push(el("div", {}, weapons));
                tip.replaceChildren(...nodes);
                tip.classList.add("lr-enemy-tip");
                if (enemy.color) tip.style.setProperty("--enemy-color", enemy.color);
                else tip.style.removeProperty("--enemy-color");
              }
            } else {
              shownEnemyKey = null;
              tip.classList.remove("lr-enemy-tip");
              tip.style.removeProperty("--enemy-color");
              if (action) tip.textContent = "Clic droit · " + (action.push ? "Pousser d’une case" : "Franchir l’obstacle") + " · 1 action";
              else if (tip.firstChild !== advice[0]) tip.replaceChildren(...advice);
            }
            if (!tip.isConnected) layer.append(tip);
            const rect = layer.getBoundingClientRect();
            const x = event.clientX - rect.left, y = event.clientY - rect.top;
            tip.style.left = Math.max(0, Math.min(x + 16, rect.width - tip.offsetWidth)) + "px";
            tip.style.top = (y + 22 + tip.offsetHeight > rect.height ? y - tip.offsetHeight - 12 : y + 22) + "px";
          } else {
            shownEnemyKey = null;
            tip.classList.remove("lr-enemy-tip");
            tip.style.removeProperty("--enemy-color");
            tip.remove();
          }
        }
        if (!start || !event.isPrimary) return;
        const dx = event.clientX - start.x, dy = event.clientY - start.y;
        if (!box && Math.hypot(dx, dy) < 6) return;
        if (!box) {
          box = el("div", { className: "lr-selection-box" });
          layer.append(box);
        }
        const rect = layer.getBoundingClientRect();
        Object.assign(box.style, {
          left: Math.min(start.x, event.clientX) - rect.left + "px",
          top: Math.min(start.y, event.clientY) - rect.top + "px",
          width: Math.abs(dx) + "px", height: Math.abs(dy) + "px"
        });
      },
      onlostpointercapture: () => {
        start = null;
        box?.remove();
        box = null;
      },
      onpointerup: event => {
        if (!start || !event.isPrimary) return;
        if (box && !this.busy && !this.encounter.pendingTriage) {
          const agents = this.native.agentsInBox(this.encounter, start, { x: event.clientX, y: event.clientY });
          this.group = agents.map(unit => unit.id);
          this.selected = this.group[0] ?? null;
          this.mode = "move";
          this.render();
        }
        start = null;
      }
    });
    return layer;
  }

  clearExplorationSelection() {
    if (this.encounter.order || !this.party.length) return;
    this.selected = null;
    this.group = [];
    this.mode = "move";
    this.render();
  }

  handleCanvasClick(event) {
    if (this.busy || !this.nativeView || this.encounter.pendingTriage) return;
    const pos = this.native.cellAt(event.clientX, event.clientY);
    if (event.button !== 0 && event.button !== 2) return;
    if (pos === null) return this.clearExplorationSelection();
    if (event.button === 0) {
      const allies = this.encounter.team.filter(unit => unit.pos === pos && unit.hp > 0);
      if (allies.length) {
        const current = allies.findIndex(unit => unit.id === this.selected);
        this.selectUnit(allies[(current + 1) % allies.length]);
        return;
      }
      if (this.mode === "move" && !this.encounter.order && !this.tacticalSelection().movement.includes(pos)) {
        this.clearExplorationSelection();
      }
      return;
    }
    if (this.mode === "grenade") {
      if (this.tacticalSelection("grenade").grenadeCells.includes(pos)) void this.throwAgentGrenade(pos);
      return;
    }
    if (this.mode !== "move") {
      const target = this.tacticalSelection().targets.find(unit => unit.pos === pos);
      if (target) void this.fire(target);
      return;
    }
    if (!this.party.length) return;
    if (this.obstacleAt(pos)) void this.tacticalAction(async () => {
      const t = this.encounter, member = this.member;
      const action = this.obstacleAt(pos);
      if (!action || !useObstacle(t, member, pos)) return;
      await this.native.faceUnit(t, member, member.rotation);
      if (action.push) await this.native.pushObstacle(t, pos, action.dest);
      if (this.tour) {
        if (action.push) this.tour.pushed = true;
        else this.tour.vaulted = true;
      }
      log(t, member.name + (action.push ? " pousse l’obstacle." : " franchit l’obstacle."));
      scout(t);
    });
    else if (this.tacticalSelection().movement.includes(pos)) void this.moveTo(pos);
    else this.clearExplorationSelection();
  }

  async travel(party, pos) {
    const t = this.encounter;
    const routes = t.order
      ? [routeTo(t, party[0], pos, party[0].enemy ? party[0].move : this.moveAllowance(party[0]), this.native.canStep)]
      : explorationRoutes(t, party, pos, unit => this.moveAllowance(unit), this.native.canStep);
    await Promise.all(routes.map(async (route, i) => {
      if (!route.length) return;
      const unit = party[i];
      unit.inCover = false;
      delete unit.lean;
      await this.native.move(t, unit, route);
      unit.pos = route.at(-1);
      if (!unit.enemy) unit.movement -= route.length * (t.carrier === unit.id ? 2 : 1);
    }));
    scout(t);
    await this.native.syncEnemyVisibility(t);
    this.native.mark(t, this.party, [], []);
  }

  moveTo(pos) {
    return this.tacticalAction(async () => {
      const member = this.member;
      if (!member || !visibleCells(this.encounter).has(pos)) return;
      const start = member.pos;
      await this.travel(this.party, pos);
      if (this.tour && member.pos !== start) {
        if (this.encounter.order) this.tour.positioned = true;
        else {
          if (this.tour.round !== this.encounter.round) {
            this.tour.round = this.encounter.round;
            this.tour.moved = new Set();
          }
          this.tour.moved.add(member.id);
        }
      }
    });
  }

  reload() {
    return this.tacticalAction(async () => {
      const unit = this.member;
      if (!unit || !this.canAct(unit) || !await this.native.reload(unit)) return;
      unit.action = false;
      if (this.tour) this.tour.reloaded = true;
      log(this.encounter, unit.name + " recharge.");
    });
  }

  lift() {
    return this.tacticalAction(() => {
      const t = this.encounter, member = this.member;
      const from = t.team.find(unit => unit.id === t.carrier);
      if (t.integrity <= 0 || !member || !this.canAct(member) || from === member || !t.found || distance(member.pos, from ? from.pos : t.client, t) > 1) return;
      if (t.victims?.some(v => v.id === "client" && v.stabilized === null)) return;
      member.action = false;
      t.carrier = member.id;
      log(t, from
        ? member.name + " prend le client des mains de " + from.name + ". Rejoignez le point d’extraction."
        : member.name + " porte le client. Rejoignez le point d’extraction.");
    });
  }

  drop() {
    return this.tacticalAction(() => {
      const t = this.encounter, member = this.member;
      if (!member || t.carrier !== member.id) return;
      t.carrier = null;
      t.client = member.pos;
      const client = t.victims?.find(v => v.id === "client");
      if (client) client.pos = member.pos;
      log(t, member.name + " pose le client.");
    });
  }

  stabilize() {
    return this.transaction(async () => {
      const t = this.encounter, medic = this.member;
      const carrier = t.team.find(unit => unit.id === t.carrier);
      if (t.integrity <= 0 || !isMedic(medic) || medic.hp <= 0 || !t.found || !this.canAct(medic) || t.medicineUsed ||
          distance(medic.pos,carrier?.pos??t.client,t) > 1) return;
      if (t.victims && !nearbyVictims(t, medic).some(v => v.id === "client" && v.identified)) return;
      const result = await this.native.stabilize(medic);
      t.medicineUsed = result.success;
      if (result.success) resolveVictim(this.run, medic, "client", true);
      else delete t.pendingTriage;
      medic.action = false;
      if (result.success) t.integrity = Math.min(100, t.integrity + 10 + (medic.kit?.bonus.recovery??0));
      log(t, medic.name + " · " + (result.total ?? "—") + " / SD " + result.defense + (result.success ? " · client stabilisé." : " · échec."));
    });
  }

  fire(oldTarget) {
    return this.tacticalAction(async () => {
      const t = this.encounter, member = this.member;
      const aimed = this.mode === "aim";
      const target = t.enemies.find(unit => unit.id === oldTarget.id);
      if (!target || !this.canFire(member, aimed) || !canShoot(t, member, target) || !this.native.clearShot(member, target)) return;
      const remaining = shotsAvailable(member, aimed);
      const result = await this.resolveShot(t, member, target, aimed);
      if (!result) return;
      member.shotsLeft = remaining - 1;
      member.action = false;
      if (!member.shotsLeft) this.mode = "move";
    });
  }

  async resolveShot(t, attacker, target, aimed, preferMelee = false) {
    const carryingClient = !target.enemy && t.carrier === target.id;
    const result = await this.native.strike(t, attacker, target, aimed, attacker.enemy ? modeFor(this.run).accuracy : 0, preferMelee);
    if (!result) return null;
    const outcome = result.damage ? result.hpLoss + " dégâts." : (result.melee ? "attaque manquée." : "tir manqué.");
    log(t, attacker.name + " → " + target.name + (result.penalty ? " · précision −" + result.penalty : "") + (result.cover ? " · couvert +" + result.cover : "") + (attacker.enemy ? " · " : " (" + result.attack + " / SD " + result.defense + ") · ") + outcome);
    if (carryingClient && !result.melee && result.hpLoss > 0) {
      await this.damageClient(t, result.hpLoss, "Tir sur " + target.name);
    }
    await this.recordDamage(t, target, result.hpLoss);
    return result;
  }

  async damageClient(t, amount, sourceLabel) {
    if (!t || t.integrity <= 0 || !(amount > 0)) return 0;
    const loss = applyClientDamage(t, amount);
    if (!loss) return 0;
    await this.native.syncClientHealth?.(t.integrity);
    log(t, sourceLabel + " → client · −" + loss + " % intégrité (" + t.integrity + " %).");
    if (t.integrity <= 0) {
      log(t, "Client décédé. Rejoignez la Navi pour une extraction d’urgence.");
    }
    return loss;
  }

  async recordDamage(t, target, hpLoss) {
    if (hpLoss > 0) {
      this.audio.pain(target);
      t.stains = [...new Set([...(t.stains ?? []), target.pos])];
    }
    if (target.hp <= 0 && t.carrier === target.id) {
      t.carrier = null;
      t.client = target.pos;
      const client = t.victims?.find(v => v.id === "client");
      if (client) client.pos = target.pos;
      log(t, "Le client est au sol.");
    }
    if (needsMoraleCheck(target, hpLoss)) {
      resolveMoraleCheck(t, target, await d10());
    }
  }

  async throwAgentGrenade(pos) {
    return this.tacticalAction(async () => {
      const t = this.encounter, member = this.member;
      if (!member?.grenade?.count || !this.canAct(member)) return;
      const type = member.grenade.type;
      member.grenade.count--;
      member.action = false;
      this.mode = "move";
      await this.native.animateGrenade?.(t, member.pos, pos);
      if (type === "smoke") {
        t.smokes ??= [];
        t.smokes.push({ pos, radius: 2, rounds: 2 });
        log(t, member.name + " lance un fumigène · vue bloquée (2 tours).");
        scout(t);
        await this.native.syncEnemyVisibility?.(t);
        return;
      }
      await this.native.animateExplosion(t, pos, () => this.audio.explosion());
      if (type === "emp") {
        let count = 0;
        for (const enemy of t.enemies) {
          if (!isEnemyActive(enemy) || !inBlast(t, pos, enemy.pos)) continue;
          enemy.stunned = 1;
          count++;
        }
        log(t, member.name + " lance une grenade IEM · " + (count ? count + " cible" + (count > 1 ? "s" : "") + " étourdie" + (count > 1 ? "s" : "") + "." : "aucune cible touchée."));
        return;
      }
      const roll = await new foundry.dice.Roll("6d6").evaluate();
      log(t, member.name + " lance une grenade frag · " + roll.total + " avant armure.");
      const clientPos = clientPosition(t);
      for (const target of units(t)) {
        if (target.hp <= 0 || !inBlast(t, pos, target.pos)) continue;
        const loss = await this.native.blastDamage(member, target, roll.total);
        await this.recordDamage(t, target, loss);
        log(t, "Grenade frag → " + target.name + " · " + loss + " dégâts.");
      }
      if (t.integrity > 0 && clientPos != null && inBlast(t, pos, clientPos)) {
        await this.damageClient(t, roll.total, "Grenade frag");
      }
    });
  }

  async explodeGrenade(t, source) {
    const { pos } = t.grenade;
    delete t.grenade;
    await this.native.animateExplosion(t, pos, () => this.audio.explosion());
    const roll = await new foundry.dice.Roll("6d6").evaluate();
    log(t, "Explosion de la grenade · " + roll.total + " avant armure.");
    const clientPos = clientPosition(t);
    for (const target of units(t)) {
      if (target.hp <= 0 || !inBlast(t, pos, target.pos)) continue;
      const loss = await this.native.blastDamage(source, target, roll.total);
      await this.recordDamage(t, target, loss);
      log(t, "Grenade → " + target.name + " · " + loss + " dégâts.");
    }
    if (t.integrity > 0 && clientPos != null && inBlast(t, pos, clientPos)) {
      await this.damageClient(t, roll.total, "Grenade");
    }
  }

  async fireTurret(t) {
    const target = turretTarget(t, (gun, enemy) => this.native.clearShot(gun, enemy));
    if (!target) return;
    const gun = t.navi;
    gun.lastRound = t.round;
    if (gun.ammo === 0) {
      if (await this.native.reload(gun)) log(t, "La tourelle de la Navi recharge.");
      return;
    }
    await this.resolveShot(t, gun, target, false);
    await this.native.syncEnemyVisibility(t);
  }

  async syncCombat() {
    const t = this.encounter;
    await this.fireTurret(t);
    if (!t.grenade && !hasContact(t)) {
      if (t.order || t.turn != null) {
        this.selected = this.member?.id ?? this.selected;
        this.mode = "move";
        this.group = [];
        delete t.order;
        delete t.turn;
        for (const unit of t.team) unit.shotsLeft = 0;
        log(t, "Fin du combat · retour en exploration.");
      }
      return;
    }
    if (t.order) return;
    const groups = new Map();
    for (const unit of units(t).filter(unit => unit.hp > 0 && !unit.fled)) {
      const score = unit.ref + (unit.kit?.bonus.initiative??0) + await d10();
      if (!groups.has(score)) groups.set(score, []);
      groups.get(score).push(unit.id);
    }
    this.group = [];
    t.order = [];
    for (const [score, tied] of [...groups].sort(([a], [b]) => b - a)) {
      const pending = [...tied];
      for (let rank = 0; pending.length; rank++) {
        let contenders = pending;
        for (let attempts = 0; contenders.length > 1 && attempts < 32; attempts++) {
          const rolls = await Promise.all(contenders.map(async id => ({ id, roll: await d10() })));
          const high = Math.max(...rolls.map(entry => entry.roll));
          contenders = rolls.filter(entry => entry.roll === high).map(entry => entry.id);
        }
        const id = contenders[0];
        pending.splice(pending.indexOf(id), 1);
        t.order.push({ id, score: score - rank / 100 });
      }
    }
    log(t, "Contact · initiative lancée.");
    t.turn = 0;
    await this.advanceCombat(false);
    if (this.encounter) await this.native.sync(this.run, this.contract);
  }

  async advanceCombat(next) {
    const t = this.encounter;
    if (!t.order) return;
    const participants = new Map(units(t).map(unit => [unit.id, unit]));
    while (t.team.some(unit => unit.hp > 0)) {
      if (next && ++t.turn >= t.order.length) {
        t.turn = 0;
        await this.nextMissionRound();
      }
      next = true;
      const unit = participants.get(t.order[t.turn].id);
      // Resolve before skipping a dead thrower's initiative slot.
      if (t.grenade?.source === unit.id) {
        await this.explodeGrenade(t, unit);
        if (!t.team.some(member => member.hp > 0)) break;
        if (!hasContact(t)) return;
      }
      if (unit.hp <= 0 || unit.fled) continue;
      if (unit.enemy && unit.stunned > 0) {
        unit.stunned--;
        log(t, unit.name + " est étourdi par l’IEM et perd son tour.");
        continue;
      }
      if (!unit.enemy) {
        this.selected = unit.id;
        this.mode = "move";
        this.native.fit(t, { force: true, keepZoom: true, unit });
        log(t, "Round " + t.round + " · " + unit.name);
        return;
      }
      if (visibleCells(t).has(unit.pos)) {
        this.native.fit(t, { force: true, keepZoom: true, unit });
      }
      await this.enemyAction(t, unit);
      if (!t.grenade && !hasContact(t)) return;
    }
    report(this.run, this.contract, false, "L’équipe a été neutralisée.");
  }

  async nextMissionRound() {
    const t = this.encounter;
    if (!advanceMissionRound(t)) {
      await this.native.syncClientHealth(0);
      log(t, "Client décédé. Rejoignez la Navi pour une extraction d’urgence.");
    }
    await this.fireTurret(t);
  }

  async retreat() {
    const t = this.encounter;
    if (!canRetreat(t) || !await confirm("Extraction d’urgence",
      "Évacuer les survivants sans le client ? La mission sera comptée comme un échec sans prime.")) return;
    if (this.encounter !== t || !canRetreat(t)) return;
    return this.tacticalAction(() => report(this.run, this.contract, false,
      retreatReason(t) + " Les survivants ont été évacués par la Navi."));
  }

  async abandon() {
    const t = this.encounter;
    if (!canAbandon(t) || !await confirm("Abandonner la mission",
      "Abandonner la mission et évacuer l’équipe sans le client ? La mission sera comptée comme un échec sans prime.")) return;
    if (this.encounter !== t || !canAbandon(t)) return;
    return this.tacticalAction(() => report(this.run, this.contract, false,
      "Mission abandonnée. Les survivants ont été évacués par la Navi."));
  }

  endMissionTurn() {
    return this.tacticalAction(async () => {
      if (this.encounter.order) await this.advanceCombat(true);
      else await this.nextMissionRound();
    });
  }

  async enemyAction(t, enemy) {
    const hasMelee = this.native.isMelee(enemy);
    const minAmmo = enemy.minAmmo ?? 1;
    const hasUsableAmmo = (enemy.ammo ?? 0) >= minAmmo;
    const canReload = (enemy.reserve ?? 0) > 0 && (enemy.maxAmmo ?? 0) > (enemy.ammo ?? 0);
    const outOfAmmo = !hasUsableAmmo && !canReload;
    if (!hasMelee && outOfAmmo && !enemy.fleeing) {
      enemy.fleeing = true;
      log(t, enemy.name + " est à court de munitions et prend la fuite !");
    }
    if (enemy.fleeing) {
      enemy.action = true;
      enemy.inCover = false;
      if (isBorderCell(t, enemy.pos)) {
        enemy.fled = true;
        log(t, enemy.name + " s’enfuit de la zone !");
        await this.native.syncEnemyVisibility(t);
        return;
      }
      const escape = fleeEnemy(t, enemy, this.native.canStep);
      if (escape !== undefined && escape !== enemy.pos) {
        await this.travel([enemy], escape);
        await this.fireTurret(t);
        if (enemy.hp <= 0) return;
        if (isBorderCell(t, enemy.pos)) {
          enemy.fled = true;
          log(t, enemy.name + " s’enfuit de la zone !");
          await this.native.syncEnemyVisibility(t);
        }
      } else {
        log(t, enemy.name + " tente de fuir mais est bloqué.");
      }
      return;
    }
    const behavior = tacticFor(enemy);
    const choose = () => {
      const candidates = t.team.filter(member => canEnemyAttack(t, enemy, member) && this.native.clearShot(enemy, member));
      if (hasMelee) {
        const adjacent = candidates.filter(member => isMeleeRange(enemy.pos, member.pos, t));
        if (adjacent.length) return selectEnemyTarget(t, enemy, adjacent, distance, isMedic, coverBonus);
      }
      return selectEnemyTarget(t, enemy, candidates, distance, isMedic, coverBonus);
    };
    enemy.action = true;
    const clear = (from, to) => this.native.clearShot(from, to);
    if (throwGrenade(t, enemy, clear)) {
      await this.native.animateGrenade(t, enemy.pos, t.grenade.pos);
      return;
    }
    const initial = choose();
    const canMeleeNow = hasMelee && initial && isMeleeRange(enemy.pos, initial.pos, t);
    const forceMelee = hasMelee && outOfAmmo;
    const flank = initial && !canMeleeNow && !forceMelee && behavior.flank ? flankTarget(t, enemy, initial, this.native.canStep, clear) : undefined;
    const coverMove = initial && !canMeleeNow && !forceMelee && behavior.preferCover ? seekCover(t, enemy, this.native.canStep, clear) : undefined;
    const chargeMove = !initial || (hasMelee && (behavior.charge || forceMelee) && !canMeleeNow);
    const next = flank !== undefined ? flank
      : coverMove !== undefined ? coverMove
      : (chargeMove ? advanceEnemy(t, enemy, this.native.canStep) : undefined);
    if (next !== undefined && next !== enemy.pos) {
      await this.travel([enemy], next);
      await this.fireTurret(t);
      if (enemy.hp <= 0) return;
    }
    const canShelter = t.team.some(member => canShoot(t, enemy, member) && clear(enemy, member)
      && coverBonus(t, member, { ...enemy, inCover: true }));
    if (!canShelter) enemy.inCover = false;
    else if (behavior.preferCover && flank === undefined && !hasMelee && takeCover(t, enemy)) {
      if (visibleCells(t).has(enemy.pos)) log(t, enemy.name + " se met à couvert.");
    }
    if (!hasMelee && !hasUsableAmmo) {
      if (canReload) {
        await this.native.reload(enemy);
      }
      return;
    }
    for (let i = 0; i < enemy.rof; i++) {
      const target = flank !== undefined && canEnemyAttack(t, enemy, initial) && clear(enemy, initial)
        ? initial : choose();
      if (!target) break;
      const useMelee = hasMelee && isMeleeRange(enemy.pos, target.pos, t);
      if (!useMelee && !hasUsableAmmo) {
        if (i === 0 && canReload) await this.native.reload(enemy);
        break;
      }
      await this.resolveShot(t, enemy, target, false, useMelee);
    }
  }

  beginCare() {
    return this.tacticalAction(() => {
      const t = this.run.tactical;
      if (!canExtract(t)) return;
      this.run.care = { step: 0, integrity: t.integrity, message: "" };
      this.run.phase = "care";
      recordTeam(this.run);
      delete this.run.tactical;
    });
  }

  careSettings() {
    return { ...careDefaults, ...game.settings.get(ID, "careSettings") };
  }

  openCareOptions() {
    if (!developer) return;
    this.careReturn = this.screen;
    this.careDraft = this.careSettings();
    this.screen = "careOptions";
    this.render();
  }

  careOptions() {
    const draft = this.careDraft;
    const close = () => {
      this.screen = this.careReturn;
      this.error = "";
      this.render();
    };
    const save = async () => {
      this.busy = true;
      this.root.setAttribute("aria-busy", "true");
      try {
        await game.settings.set(ID, "careSettings", { ...draft });
        close();
      } catch (error) {
        this.error = error.message;
        this.render();
      } finally {
        this.busy = false;
        this.root.removeAttribute("aria-busy");
      }
    };
    const preset = (label, values) => button(label, () => {
      this.careDraft = { ...careDefaults, ...values };
      this.render();
    });
    const inputs = {};
    const slider = (key, label, min, max, step, unit) => {
      const output = el("output", {}, draft[key] + " " + unit);
      const input = el("input", { type:"range", min, max, step, value:draft[key],
        oninput: () => {
          draft[key] = input.valueAsNumber;
          output.value = draft[key] + " " + unit;
        } });
      inputs[key] = input;
      return el("label", { className:"lr-flight-control" }, label, input, output);
    };
    const updateInputs = () => {
      inputs.reaction.disabled = draft.unlimited;
      inputs.duration.disabled = inputs.width.disabled = inputs.miss.disabled = draft.automatic;
      inputs.timeout.disabled = draft.unlimited && (draft.automatic || draft.bounce);
    };
    const toggle = (key, label) => el("label", { className:"lr-row" },
      el("input", { type:"checkbox", checked:draft[key], onchange:event => {
        draft[key] = event.target.checked;
        updateInputs();
      } }), label);
    const panel = el("div", { className:"lr-wrap lr-medicine" },
      heading("TRANSIT MÉDICAL", "Paramètres des soins"),
      el("section", { className:"lr-card lr-flight-console" },
        row(preset("Détente", { unlimited:true, assist:true, duration:300, width:160 }),
          preset("Par défaut", {}), preset("Original", { reaction:100, duration:100, bounce:false })),
        el("p", { className:muted }, "100 % correspond au rythme d’origine du contrat. À 200 %, tu as deux fois plus de temps."),
        el("h2", {}, "Alerte et choix du module"),
        slider("delay", "Attente minimale", 0, 3000, 100, "ms"),
        slider("jitter", "Ajout aléatoire maximal", 0, 3000, 100, "ms"),
        slider("reaction", "Temps de réaction", 50, 500, 10, "%"),
        toggle("unlimited", "Choisir sans limite de temps"),
        toggle("assist", "Indiquer le bon module par une coche"),
        el("h2", {}, "Impulsion"),
        slider("duration", "Durée du passage", 50, 500, 10, "%"),
        slider("width", "Largeur de la zone verte", 50, 250, 10, "%"),
        toggle("bounce", "Répéter le cycle jusqu’au déclenchement"),
        toggle("automatic", "Réussir automatiquement le timing après le choix du module"),
        el("h2", {}, "Intégrité vitale"),
        slider("gain", "Gain en cas de réussite", 0, 50, 1, "pts"),
        slider("wrong", "Perte · mauvais module", 0, 50, 1, "pts"),
        slider("miss", "Perte · hors zone", 0, 50, 1, "pts"),
        slider("timeout", "Perte · délai dépassé", 0, 50, 1, "pts"),
        el("p", { className:muted }, "Réglages conservés sur cet appareil et appliqués dès la prochaine alerte."),
        ...(developer ? [
          el("h2", {}, "Simuler une alerte"),
          row(instruments.map(device => button(device.name, () => this.testCare(device.key))))
        ] : []),
        row(developer ? button("Tester ces réglages", () => this.testCare()) : null,
          button("Enregistrer", save, { kind:primary }), button("Annuler", close))
      ));
    updateInputs();
    return panel;
  }

  testCare(key) {
    if (!developer) return;
    const base = this.contract ?? CONTRACTS[0];
    const step = this.run?.phase === "care" ? this.run.care.step : 0;
    const contract = structuredClone(base);
    if (key) contract.triage[step] = key;
    this.careTrial = { contract, care:{step, integrity:50} };
    this.beginCarePulse();
  }

  finishPulse(intervention, outcome) {
    if (!outcome.timedOut) this.audio?.medicalDevice?.(intervention, true);
    const apply = (run, contract) => {
      triageStep(run,contract,intervention,{...outcome, guided:Boolean(this.tour && !this.careTrial && contract.tutorials?.care)});
      const result = run.care.message.split(" · ")[0];
      this.audio?.medicalCue(result === "Impulsion synchronisée");
    };
    if (!this.careTrial) return this.transaction(()=>apply(this.run,this.contract));
    const { care, contract } = this.careTrial;
    const trial = { ...newRun({}), care:{...care} };
    apply(trial,contract);
    care.message = trial.care.message;
    care.integrity = trial.care.integrity;
    this.render();
  }

  beginCarePulse() {
    if(this.busy || this.carePulse || (!this.careTrial && this.run?.phase!=="care"))return;
    const pulse={mode:"waiting",started:performance.now(),
      ...careChallenge((this.careTrial ?? this.run).care.step,this.careTrial?.contract ?? this.contract,
        this.careTrial ? this.careDraft : this.careSettings(), this.careTrial ? 1 : modeFor(this.run).time)};
    this.carePulse=pulse;
    pulse.nextBeat = 0;
    this.render();
    this.root.focus({preventScroll:true});
    const frame=now=>{
      if(this.carePulse!==pulse || !this.root.isConnected)return;
      if (pulse.pausedAt != null || pulse.guided) {
        pulse.frame = requestAnimationFrame(frame);
        return;
      }
      const elapsed=now-pulse.started;
      if(pulse.mode==="waiting" && elapsed>=pulse.delay){
        pulse.mode="alert";
        const client = this.careTrial ?? this.run;
        this.audio?.medicalAlert((this.careTrial?.contract ?? this.contract).triage[client.care.step]);
        pulse.nextBeat = now + 380;
        pulse.started=now;
        this.render();
      }else if(pulse.mode==="alert" && elapsed>=pulse.reaction){
        this.deliverCarePulse(true);
        return;
      }else if(pulse.mode==="timing"){
        const impulse=careImpulse(pulse,elapsed);
        if(impulse.timedOut){
          this.deliverCarePulse(true);
          return;
        }
        updateStation(this.root, impulse.position);
      } else if (pulse.mode === "alert" && !pulse.settings.unlimited) {
        updateStation(this.root, null, pulse.reaction - elapsed);
      }
      if (now >= pulse.nextBeat) {
        const remaining = pulse.mode === "alert" ? pulse.reaction - (now - pulse.started) : Infinity;
        const interval = this.audio?.medicalBeat((this.careTrial ?? this.run).care.integrity, pulse.mode !== "waiting", remaining);
        pulse.nextBeat = now + (interval ?? 800);
      }
      pulse.frame=requestAnimationFrame(frame);
    };
    pulse.frame=requestAnimationFrame(frame);
  }

  cancelCarePulse() {
    if (this.carePulse) cancelAnimationFrame(this.carePulse.frame);
    this.carePulse = null;
  }

  pickCareModule(intervention) {
    const pulse=this.carePulse;
    if(this.busy || !pulse || pulse.mode!=="alert")return;
    if(!pulse.guided && performance.now()-pulse.started>=pulse.reaction){this.deliverCarePulse(true);return;}
    if (pulse.guided && intervention !== pulse.guided) return;
    delete pulse.guided;
    pulse.intervention=intervention;
    if(pulse.settings.automatic){
      this.cancelCarePulse();
      return this.finishPulse(intervention,{
        position:(pulse.timing.left+pulse.timing.right)/2, settings:pulse.settings
      });
    }
    this.audio?.medicalDevice?.(intervention);
    pulse.mode="timing";
    pulse.started=performance.now();
    this.render();
    this.root.focus({preventScroll:true});
  }

  deliverCarePulse(timedOut=false) {
    const pulse=this.carePulse;
    if(!pulse || this.busy || (!timedOut && pulse.mode!=="timing"))return;
    const elapsed=performance.now()-pulse.started;
    const impulse=careImpulse(pulse,elapsed);
    this.cancelCarePulse();
    return this.finishPulse(pulse.intervention,{position:impulse.position,timedOut:timedOut || impulse.timedOut,settings:pulse.settings});
  }

  care() {
    const trial = this.careTrial;
    return medicalStation({
      care: (trial ?? this.run).care, contract: trial?.contract ?? this.contract,
      pulse: this.carePulse, simulation: Boolean(trial),
      settings: trial ? this.careDraft : this.careSettings(),
      arm: () => trial ? this.testCare(trial.contract.triage[trial.care.step]) : this.beginCarePulse(),
      pick: key => this.pickCareModule(key),
      trigger: () => this.deliverCarePulse(),
      options: developer ? () => {
        if (!trial) return this.openCareOptions();
        this.cancelCarePulse();
        this.careTrial = null;
        this.render();
      } : null
    });
  }

  report() {
    const last = this.run.history[0];
    return el("div", { className: "lr-wrap lr-medicine" },
      heading(last.client, last.success ? "Contrat rempli" : "Mission échouée"),
      el("article", { className: "lr-card" },
        el("p", {}, last.reason),
        this.run.care?.message ? el("p", {}, this.run.care.message) : null,
        el("p", {}, (last.reward < 0 ? "Malus · " : "Versement · ") + last.reward + " €$"),
        button("Reprendre le récit", () => this.transaction(() => { this.run.phase = "novel"; }), { kind: primary })
      ));
  }
}











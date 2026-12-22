import { developer, togglePlayerPreview } from "../../edition.mjs";
import { medicalStation, instruments, updateStation } from "./medical-station.mjs";
import { defaultsReady } from '../../standalone.mjs';
import {
  modes, modeFor, isMedic, nearbyVictims, identifyVictim, resolveVictim, victimFee, neighbors, obstacleAction, useObstacle,
  CONTRACTS, CREW, buildMission, units, distance, reachable, routeTo, explorationRoutes, canExtractHere, hasContact, visibleCells, scout,
  log, canShoot, turretTarget, canExtract, advanceEnemy, flankTarget, seekCover, throwGrenade, inBlast, adjacentCover, takeCover, coverBonus, COVER, COVER_PENALTY, newRun, pickChoice, report, triageStep, careChallenge, careDefaults, careImpulse,
  humanityOf, humanityStatus, maxHumanity, recordTeam, clientPortrait, crewPortrait, dialoguePortrait, missionRoundLimit, roundsRemaining, prepareMissionRounds, advanceMissionRound
} from "./game.mjs";
import { tutorialDialog } from "./tutorial.mjs";
import { checkForUpdate } from "./updates.mjs";
import { available, button, CampaignEditor, element as el, validateCampaign } from "./editor.mjs";
import { dialogueParts, discoverTerms } from "./lexicon.mjs";
import { ID, NativeScene } from "./native.mjs";
import { audioSettings, SoloAudio } from "./audio.mjs";
import { shotsAvailable } from "./rules.mjs";
import { armoryView } from "./armory-view.mjs";
import { canDeploy, healthOf, heal, healingCost, buyBlockers, blockerCost, deploy, loadout } from "./armory.mjs";
import { crewEquipment } from "./cpr.mjs";
import { FlightGame, flightDefaults } from "./flight.mjs";
import { OperationEditor, dispatchContracts, contractsFor, assignPlan } from "./operations.mjs";

const SYSTEM = "trauma-team";
const modulePath = "systems/trauma-team/solo/";
const title = "Trauma Team — Ligne rouge";
const primary = "lr-primary";
const muted = "lr-muted";
const stageNames = {
  careOptions: "Paramètres des soins", menu: "Accueil", novel: "Récit", dispatch: "Dispatch", flight: "Approche", tactical: "Extraction", care: "Transit médical",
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
  game.settings.register(ID, "flightSettings", { scope: "client", config: false, type: Object, default: {} });
  game.settings.register(ID, "careSettings", { scope: "client", config: false, type: Object, default: {} });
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
const bar = (value, label) => el("progress", { value, max: 100, "aria-label": label });
const asset = path => foundry.utils.getRoute(modulePath + "assets/" + path);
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
      // Observe the panel and the map together without intercepting panel clicks.
      if (!this.busy && !event.buttons && y >= 62) this.native.scrollAt(x, y);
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
    this.crew = CREW.slice(0, 3).map(unit => unit.id);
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
    this.resize = () => { if (this.nativeView) this.native.fit(this.encounter, { immediate: true, force: true }); };
    this.playClick = event => {
      if (event.target.closest(".lr-shell button:not(:disabled), .lr-confirm button:not(:disabled)")) {
        this.audio.activate();
        this.audio.effect("clickSound");
      }
    };
    window.addEventListener("resize", this.resize);
    window.addEventListener("keydown", this.cameraInput, true);
    window.addEventListener("keyup", this.cameraInput, true);
    document.addEventListener("focusin", this.stopEdgeScroll);
    document.addEventListener("pointermove", this.updateEdges, true);
    document.addEventListener("pointerdown", this.stopEdgeScroll, true);
    document.addEventListener("pointercancel", this.leaveViewport, true);
    document.documentElement.addEventListener("pointerleave", this.leaveViewport);
    window.addEventListener("blur", this.leaveViewport);
    document.addEventListener("click", this.playClick, true);
    document.body.append(this.root);
    this.render();
    this.root.focus();
  }

  async close() {
    this.cancelCarePulse();
    this.flightGame?.close();
    await this.native.restore();
    this.audio.close();
    document.removeEventListener("click", this.playClick, true);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.cameraInput, true);
    window.removeEventListener("keyup", this.cameraInput, true);
    document.removeEventListener("focusin", this.stopEdgeScroll);
    document.removeEventListener("pointermove", this.updateEdges, true);
    document.removeEventListener("pointerdown", this.stopEdgeScroll, true);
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
        this.native.focusAction(this.encounter);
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
          this.native.fit(this.encounter, { immediate:true });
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
    const approach = el("section", { className:"lr-landing", role:"status",
      style:"background-image:linear-gradient(#03141c55,#02131edd),url(" + asset("night-city-flight.png") + ")" },
      heading("NAVI   /   APPROCHE FINALE", this.contract.area),
      el("div", { className:"lr-helipad" }, el("span", {}, "+")),
      el("img", { src:asset("navi-secours.png"), alt:"Navi en descente" }),
      el("p", {}, "Insertion en cours…"));
    this.root.replaceChildren(approach);
    const descent = approach.querySelector("img").getAnimations()[0];
    await Promise.all([this.native.open(this.run, this.contract), descent?.finished.catch(() => {})]);
  }

  get contract() {
    return this.run?.contractData ?? contractsFor(this.library).find(contract => contract.id === this.run?.contract);
  }

  get encounter() {
    return this.run?.tactical;
  }

  get member() {
    const t = this.encounter;
    if (t?.pendingTriage) return t.team.find(unit => unit.id === t.pendingTriage.medic);
    if (t?.order) return t.team.find(unit => unit.id === t.order[t.turn]?.id && unit.hp > 0);
    return t?.team.find(unit => unit.id === this.selected && unit.hp > 0) ??
      this.encounter?.team.find(unit => unit.hp > 0);
  }

  handleKeys(event) {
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
    if (event.key === "Home") this.native.fit(this.encounter, { immediate: true, force: true });
    else if (member?.hp > 0) this.selectUnit(member);
    else if (event.key.toLowerCase() === "r" && this.member && this.canAct(this.member) && this.member.ammo < this.member.maxAmmo && this.member.reserve) this.reload();
    else if (event.key.toLowerCase() === "m") this.selectMode("move");
    else if (event.key.toLowerCase() === "t") this.selectMode("shot");
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  render() {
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
          button(this.audio.muted ? "Son coupé" : "Son actif", () => { this.audio.toggle(); this.render(); },
            { "aria-label": "Son du jeu", "aria-pressed": String(!this.audio.muted) }),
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
    if (!this.busy) this.renderGuide(stage);
    if (stage !== "flight") {
      this.flightGame?.close();
      this.flightGame = null;
      this.flightPanel = false;
    }
    if (stage !== "care") this.cancelCarePulse();
    if (stage === "tactical" && this.nativeView) {
      const { party, movement, targets, visible } = this.tacticalSelection();
      this.native.mark(this.encounter, party, movement, targets, visible, this.obstacleOptions());
      this.native.fit(this.encounter);
      if (!this.busy && !this.encounter.pendingTriage && party.length === 1) this.renderCover(party[0]);
    }
  }

  renderCover(unit) {
    const t = this.encounter;
    const pos = adjacentCover(t, unit);
    if (pos == null) return;
    const leaving = Boolean(unit.inCover);
    const toggle = () => this.transaction(() => {
      const current = this.member;
      if (current?.id !== unit.id || Boolean(current.inCover) !== leaving) return;
      if (leaving) current.inCover = false;
      else if (!takeCover(this.encounter, current)) return;
      log(this.encounter, current.name + (leaving ? " quitte le couvert." : " se met à couvert."));
      if (!leaving) this.mode = "move";
    });
    const control = el("div", { className: "lr-cover" },
      button(leaving ? "Sortir du couvert" : "Se mettre à couvert", toggle,
        { disabled: !leaving && !unit.action, "aria-describedby": "lr-cover-effects" }),
      el("div", { id: "lr-cover-effects" },
        el("strong", {}, leaving ? "Gratuit · fin des effets" : unit.action ? "1 action" : "1 action · indisponible"),
        el("div", {}, (leaving ? "Actuel · " : "") + "+" + COVER + " défense · −" + COVER_PENALTY + " précision")));
    const fold = button("", () => {
      this.coverCollapsed = !this.coverCollapsed;
      updateFold();
    }, { kind: "lr-cover-fold" });
    const updateFold = () => {
      const collapsed = Boolean(this.coverCollapsed);
      control.setAttribute("data-collapsed", String(collapsed));
      fold.textContent = collapsed ? "🛡︎" : "−";
      fold.title = collapsed ? "Afficher le couvert" : "Replier le panneau de couvert";
      fold.setAttribute("aria-label", fold.title);
      fold.setAttribute("aria-expanded", String(!collapsed));
    };
    control.append(fold);
    updateFold();
    this.root.append(control);
    let lastX, lastY, lastWidth, lastHeight, lastCollapsed;
    const follow = () => {
      if (!control.isConnected) return;
      if (this.busy) { control.remove(); return; }
      const { x, y } = this.native.coverAnchor(pos, t, this.coverCollapsed);
      requestAnimationFrame(follow);
      if (x === lastX && y === lastY && lastWidth === window.innerWidth && lastHeight === window.innerHeight && lastCollapsed === this.coverCollapsed) return;
      lastCollapsed = this.coverCollapsed;
      lastX = x;
      lastY = y;
      lastWidth = window.innerWidth;
      lastHeight = window.innerHeight;
      const width = window.innerWidth - Math.min(350, window.innerWidth * .42);
      control.hidden = x < 0 || x > width || y > window.innerHeight || y < 0;
      const size = control.offsetWidth;
      if (this.coverCollapsed) {
        control.style.left = (x - size / 2) + "px";
        control.style.top = (y - control.offsetHeight / 2) + "px";
        return;
      }
      const left = Math.max(4, Math.min(width - size - 4, x - size / 2));
      control.style.left = left + "px";
      control.style.top = Math.max(66, y - 10 - control.offsetHeight) + "px";
      control.style.setProperty("--tip", Math.min(size - 8, Math.max(8, x - left)) + "px");
    };
    follow();
    const key = ID + ".coverGuide." + game.user.id;
    const explain = () => {
      if (!control.isConnected || localStorage.getItem(key)) return;
      const guide = tutorialDialog("cover");
      this.root.append(guide);
      guide.showModal();
      localStorage.setItem(key, "1");
      guide.addEventListener("close", () => guide.remove(), { once: true });
    };
    const intro = this.root.querySelector("dialog[open]");
    if (intro) intro.addEventListener("close", explain, { once: true });
    else explain();
  }

  renderGuide(stage) {
    const run = stage === "preview" ? this.test : this.screen === "play" ? this.run : null;
    if (!run && !this.careTrial) return;
    const phase = this.careTrial ? "care" : run.phase;
    const target = ["novel","dispatch"].includes(phase) ? this.guideTarget : this.contract;
    const key = [stage,phase,target?.id,run?.operation].join("/");
    const first = key !== this.guideKey;
    const inArmory = phase === "dispatch" && this.shop && stage !== "preview";
    if (!inArmory) this.guideKey = key;
    const open = () => {
      const dialog = tutorialDialog(inArmory ? "armory" : phase);
      this.root.append(dialog);
      dialog.showModal();
      const flight = phase === "flight" && !this.flightPanel ? this.flightGame : null;
      const pulse = this.carePulse;
      flight?.pause(true);
      if (pulse) pulse.pausedAt = performance.now();
      dialog.addEventListener("close", () => {
        dialog.remove();
        if (flight && flight === this.flightGame && !this.flightPanel) flight.pause(false);
        if (pulse && pulse === this.carePulse) {
          pulse.started += performance.now() - pulse.pausedAt;
          delete pulse.pausedAt;
          this.root.focus({preventScroll:true});
        }
      }, {once:true});
    };
    this.root.querySelector(".lr-top .lr-row").prepend(button("Didacticiel", open));
    if (first && !this.careTrial && !this.shop && !this.error && target?.tutorials?.[phase] === true) open();
  }

  async goMenu() {
    this.guideKey = null;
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
    const flight = this.flightGame;
    const pulse = this.carePulse;
    const resume = flight && !flight.paused;
    if (resume) flight.pause(true);
    if (pulse) pulse.pausedAt = performance.now();
    this.busy = true;
    try {
      const current = modeFor(this.run).id;
      const mode = await this.chooseMode(current);
      if (!mode || mode === current) return;
      await game.settings.set(ID, "save", { ...this.run, mode });
      this.run.mode = mode;
      if (flight) flight.trafficFactor = modeFor(this.run).traffic;
      control.textContent = "Difficulté · " + modeFor(this.run).name;
    } catch (error) {
      ui.notifications.error(error.message);
    } finally {
      this.busy = false;
      if (resume && flight === this.flightGame) flight.pause(false);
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

  story(run, preview) {
    const scene = run.campaign.nodes.find(item => item.id === run.node);
    if (preview) discoverTerms(run);
    const entries = [...(run.lexicon ?? [])].sort((a, b) => a.term.localeCompare(b.term, "fr"));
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
    this.guideTarget = scene;
    const choices = available(scene, run.flags);
    const actions = choices.map(choice => button(choice.label, () => {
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
        flight: { misses: 0 } });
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
          el("ul", {}, this.run.history.map(item => el("li", {}, item.client + " — " + item.reason + "  +" + item.reward + " €$")))) : null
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
          el("span",{},(gear.gun?.name??kit.weapon)+" · PA "+(gear.body?.body??kit.sp)+(gear.head?" / "+gear.head.head:"")),
          el("span",{},kit.implant+(gear.ids.length?" · "+gear.ids.length+" ajouts":"")),
          el("span",{},"RÉF "+(kit.ref-gear.penalty)+" · TECH "+kit.tech+" · MOUV "+Math.max(1,kit.move-gear.penalty+(gear.bonus.move??0))+" · CORPS "+kit.body))
      ), () => {
        this.crew=chosen?this.crew.filter(id=>id!==unit.id):[...this.crew,unit.id];
        this.render();
        this.root.querySelector('[data-crew="'+unit.id+'"]')?.focus({preventScroll:true});
      },{kind:chosen?"lr-selected":"",disabled:!canDeploy(run,unit.id) || (!chosen && this.crew.length>=3),
        "aria-pressed":String(chosen),"data-crew":unit.id});
      return el("div",{className:"lr-agent"},select,
        el("div",{},hp+"/"+maxHp+" PV · Humanité "+humanity+"/"+maxHumanity),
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

  saveFlight(settings) {
    void game.settings.set(ID,"flightSettings",{...settings}).catch(error => ui.notifications.error(error.message));
  }

  flightConsole(settings,close) {
    const controls=[
      ["speed","Vitesse de la Navi",90,340,5,"px/s"],
      ["inertia","Inertie",50,350,10,"ms"],
      ["traffic","Vitesse des obstacles",50,160,5,"%"],
      ["density","Densité du trafic",40,160,5,"%"],
      ["brightness","Luminosité du décor",15,100,5,"%"]
    ];
    const panel=el("section",{className:"lr-card lr-flight-console"},
      el("h2",{},"Console de débogage · "+(this.flightGame?"Vol en pause":"Avant le départ")),
      controls.map(([key,label,min,max,step,unit])=>{
        const output=el("output",{},settings[key]+" "+unit);
        const input=el("input",{type:"range",min,max,step,value:settings[key], onchange:()=>this.saveFlight(settings),
          oninput:()=>{
            settings[key]=input.valueAsNumber;
            output.value=settings[key]+" "+unit;
          }});
        return el("label",{className:"lr-flight-control"},label,input,output);
      }),
      [["debug","Afficher les zones de collision et la vitesse"],["collisions","Activer les dégâts de collision"]].filter(([key]) => developer || key !== "debug").map(([key,label])=>
        el("label",{className:"lr-row"},el("input",{type:"checkbox",checked:settings[key],
          onchange:event=>{settings[key]=event.target.checked;this.saveFlight(settings);}}),label)),
      el("p",{className:muted},"Réglages conservés sur cet appareil entre les missions. Une inertie élevée allonge le freinage."),
      row(button(this.flightGame?"Reprendre le vol":"Retour",close,{kind:primary}),
        button("Rétablir les valeurs par défaut",()=>{
          Object.assign(settings,flightDefaults);
          this.saveFlight(settings);
          panel.replaceWith(this.flightConsole(settings,close));
        })));
    return panel;
  }

  flight() {
    const settings=this.flightSettings ??= {...flightDefaults, ...game.settings.get(ID,"flightSettings")};
    const status = el("p",{className:"lr-flight-status"});
    const board = this.flightGame ? el("canvas",{className:"lr-flight-board",tabindex:"0","aria-label":"Champ de vol de la navi"}) : null;
    if (board) queueMicrotask(() => { if (board.isConnected) this.flightGame?.mount(board,status); });
    const toggle=button("⚙ Paramètres",()=>{
      this.flightGame?.pause(true);
      this.flightPanel=true;
      this.render();
    });
    const title=heading("VEX / NAVI D’EXTRACTION","Approche de " + this.contract.area);
    if(this.flightPanel)return el("div",{className:"lr-wrap lr-flight"},title,this.flightConsole(settings,()=>{
      this.flightPanel=false;
      this.flightGame?.pause(false);
      this.render();
    }));
    return el("div",{className:"lr-wrap lr-flight"},
      el("div",{className:"lr-row lr-flight-title"},title,toggle),
      board ? el("div",{className:"lr-flight-frame"},board,status) :
        el("article",{className:"lr-card"},
          el("p",{},"Évite les cargos lourds et lents, les Navis civiles et les petits drones très rapides. Chaque impact endommage la coque et dégrade l’état du client."),
          button("Prendre les commandes",()=>{
            this.flightGame=new FlightGame(this.contract,this.run.seed,asset("navi-secours.png"),result=>this.finishFlight(result),settings);
            this.flightGame.trafficFactor = modeFor(this.run).traffic;
            this.render();
          },{kind:primary})),
      el("p",{className:muted},"Flèches ou ZQSD pour piloter. Clique ou touche une destination, ou fais glisser pour ajuster le cap. Relâche les touches un peu avant de t’arrêter."));
  }

  finishFlight({hits,crashed}) {
    this.flightGame?.close();
    this.flightGame=null;
    return this.transaction(()=>{
      const previous=this.run.flight?.misses ?? 0;
      this.run.flight={misses:previous+hits};
      if(crashed){report(this.run,this.contract,false,"La navi n’a pas atteint le point d’insertion.");return;}
      const roster=(this.run.crew??CREW.slice(0,3).map(unit=>unit.id)).map(id=>CREW.find(unit=>unit.id===id)).filter(Boolean);
      this.run.tactical=buildMission(this.contract,this.run.seed,previous+hits,roster.map(unit=>deploy(this.run,unit)));
      this.run.phase="tactical";
      this.mode="move";
      this.group = [];
      this.selected=roster[0].id;
    });
  }

  tacticalAction(change) {
    if (!this.encounter.pendingTriage) return this.transaction(change);
  }

  selectUnit(unit) {
    if (this.busy || this.encounter.pendingTriage || (this.encounter.order && this.member?.id !== unit.id)) return;
    this.group = [];
    this.selected = unit.id;
    this.mode = "move";
    this.render();
    this.root.querySelector('[data-unit="' + unit.id + '"]')?.focus({ preventScroll: true });
  }

  selectMode(mode) {
    if (this.busy || this.encounter.pendingTriage) return;
    this.mode = mode;
    this.render();
    this.root.querySelector('[data-mode="' + mode + '"]')?.focus({ preventScroll: true });
  }

  moveAllowance(unit) {
    const remaining = unit.movement ?? unit.move;
    return this.encounter.carrier === unit.id ? Math.floor(remaining / 2) : remaining;
  }

  canAct(unit) {
    return unit.action;
  }

  canFire(unit, aimed) {
    return Boolean(this.encounter.order && shotsAvailable(unit, aimed));
  }

  get party() {
    const t = this.encounter;
    if (!t.pendingTriage && !t.order && this.group.length) return t.team.filter(unit => unit.hp > 0 && this.group.includes(unit.id));
    return this.member ? [this.member] : [];
  }

  tacticalSelection() {
    const t = this.encounter;
    const member = this.member;
    const visible = visibleCells(t);
    const party = this.party;
    if (t.pendingTriage) return { party, visible, movement: [], targets: [] };
    const paths = this.mode === "move"
      ? party.map(unit => reachable(t, unit, this.moveAllowance(unit), this.native.canStep)) : [];
    const movement = paths.length ? [...paths[0].keys()].filter(pos => visible.has(pos)
      && paths.every(path => path.has(pos)) && party.some(unit => unit.pos !== pos)) : [];
    const targets = this.mode !== "move" && this.canFire(member, this.mode === "aim")
      ? t.enemies.filter(unit => visible.has(unit.pos) && canShoot(t, member, unit) && this.native.clearShot(member, unit)) : [];
    return { party, visible, movement, targets };
  }

  victimActions(member) {
    return nearbyVictims(this.encounter, member).map(v => {
      const label = "Victime " + v.number;
      if (!v.identified) return button("Identifier · " + label, () =>
        this.transaction(() => identifyVictim(this.encounter, this.member, v.id)), { kind: primary });
      const client = v.id === "client";
      const decide = stabilize => this.transaction(() => resolveVictim(this.run, this.member, v.id, stabilize));
      const disabled = !this.canAct(member);
      return el("div", { className: "lr-actions" },
        el("strong", {}, label + (client ? " · Client assuré" : v.insured ? " · Assurance Trauma Team" : " · Sans assurance")),
        client ? button("Stabiliser avec " + member.name, () => this.stabilize()) :
        button("Stabiliser" + (v.insured ? " · Aucun frais" : " · −" + victimFee + " €$ · +1d6 humanité par agent"), () => decide(true), { disabled }),
        button("Ne pas stabiliser · " + (v.insured ? "−" + victimFee + " €$ · " : "") + "−1d6 humanité par agent", () => decide(false), { disabled }));
    });
  }

  tactical() {
    if (!this.nativeView) return el("div", { className: "lr-wrap" },
      heading(this.contract.area, "Scène de mission"),
      button("Ouvrir la scène", () => this.transaction(() => {}), { kind: primary }));
    const t = this.encounter;
    const member = this.member;
    if (t.pendingTriage) return el("div", { className: "lr-tactical" },
      el("aside", { className: "lr-ops" },
        heading(member.name, "Décision médicale"),
        el("p", {}, "Choisissez les soins avant toute autre action. Ce choix utilise votre action."),
        this.victimActions(member)));
    const remaining = roundsRemaining(t);
    const maneuver = this.obstacleAt(this.obstacleOptions()[0]);
    const protectedAgainst = member && t.order ? t.enemies.filter(enemy =>
      coverBonus(t, enemy, member) && canShoot(t, enemy, member) && visibleCells(t).has(enemy.pos)
      && this.native.clearShot(enemy, member)) : [];
    const carrier = t.team.find(unit => unit.id === t.carrier);
    const client = t.victims?.find(v => v.id === "client");
    const canLift = client?.stabilized !== null && !carrier && t.found && member && this.canAct(member) && distance(member.pos,t.client,t) <= 1;
    const extractionReady = canExtract(t);
    const immediate = canExtractHere(t);
    const party = this.party;
    const canCare = !client && isMedic(member) && t.found && this.canAct(member) && !t.medicineUsed
      && distance(member.pos,carrier?.pos??t.client,t) <= 1;
    return el("div", { className: "lr-tactical" },
      el("aside", { className: "lr-ops" },
        t.order ? el("strong", { className: "lr-contact" }, "Contact !") : null,
        heading(this.contract.area + (t.order ? "  /  ROUND " + t.round : "  /  EXPLORATION"), this.contract.client),
        el("h2", {}, !t.found ? (t.victims ? "Identifiez les victimes avec un médecin" : "Localiser le client") : !carrier ? "Rejoindre le client" : extractionReady ? "Embarquement disponible" : "Revenir près de la Navi"),
        el("p", { className: muted }, "Intégrité " + t.integrity + " %"),
        bar(t.integrity, "Intégrité du client"),
        remaining === null ? null : el("div", { className: "lr-round-limit", "data-critical": String(remaining <= 3) },
          el("strong", {}, remaining === 1 ? "Dernier tour avant la mort du client" : remaining + " tours avant la mort du client"),
          el("progress", { max: t.roundLimit, value: remaining, "aria-label": "Tours avant la mort du client" })),
        el("div", { className: "lr-unit-list" }, t.team.map((unit, index) =>
          button((index + 1) + "  " + unit.name + " · " + unit.hp + "/" + unit.maxHp + " PS" +
            (t.carrier === unit.id ? "  + client" : ""),
            () => this.selectUnit(unit), { disabled: unit.hp <= 0 || (t.order && unit.id !== member?.id),
              kind: party.includes(unit) ? "lr-selected" : "", "data-unit": unit.id })
        )),
        member ? el("div", { className: "lr-actions" },
          el("h3", {}, party.length > 1 ? party.length + " agents · destination commune" : member.weapon + " · " + member.ammo + "/" + member.maxAmmo),
          button("Déplacer [M] · " + Math.min(...party.map(unit => this.moveAllowance(unit))) + " cases", () => this.selectMode("move"),
            { kind: this.mode === "move" ? "lr-selected" : "", "data-mode": "move" }),
          t.order ? button("Tir [T] · " + shotsAvailable(member) + " restant(s)", () => this.selectMode("shot"),
            { kind: this.mode === "shot" ? "lr-selected" : "", disabled: !this.canFire(member, false), "data-mode": "shot" }) : null,
          t.order ? button("Tir à la tête", () => this.selectMode("aim"),
            { kind: this.mode === "aim" ? "lr-selected" : "", disabled: !this.canFire(member, true), "data-mode": "aim" }) : null,
          button("Recharger [R]", () => this.reload(), { title: "Recharger consomme toute l’action de cet agent.", disabled: !this.canAct(member) || member.ammo >= member.maxAmmo || !member.reserve }),
          member.ref >= 8 ? el("span", {
            className: "lr-badge",
            title: "À chaque tir reçu, le jeu compare le SD de portée au jet d’esquive et garde le score le plus élevé."
          }, "Défense automatique") : null,
          member.inCover ? el("span", { className: "lr-badge" }, "À couvert · précision −" + COVER_PENALTY) : null,
          protectedAgainst.length ? el("span", { className: "lr-badge",
            title: "Obstacle adjacent entre vous et le tireur. Un tir de flanc peut contourner le couvert."
          }, "Couvert +" + COVER + " face à " + protectedAgainst.map(enemy => enemy.name).join(", ")) : null,
          maneuver ? el("span", { className: "lr-badge" },
            "Cliquez sur l’obstacle en jaune pour le " + (maneuver.push ? "pousser" : "franchir") + " · 1 action") : null,
          this.victimActions(member),
          canLift ? button("Prendre le client", () => this.lift(), { kind: primary }) : null,
          canCare ? button("Stabiliser avec " + member.name, () => this.stabilize()) : null
        ) : null,
        extractionReady ? button(immediate ? "Extraction" : "Embarquer le client", () => this.beginCare(), { kind: primary }) : null,
        t.grenade ? badge("Grenade · quittez la zone rouge avant le prochain tour de " +
          t.enemies.find(enemy => enemy.id === t.grenade.source)?.name) : null,
        button(t.order ? "Fin du tour" : "Fin du tour d’équipe", () => this.endMissionTurn(), { kind: primary }),
        el("p", { className: muted }, "Molette pour zoomer · ZQSD ou bords pour défiler · Début pour recentrer"),
        el("ol", { className: "lr-log", "aria-label": "Journal tactique", role: "log" }, t.log.map(entry => el("li", {}, entry)))
      ),
      member ? el("div", { className: "lr-active-member" },
        el("img", { src: foundry.utils.getRoute("systems/trauma-team/solo/assets/portraits/" + member.id + "-sans-casque.png"), alt: "" }),
        el("div", { className: "lr-member-details" },
          el("div", { className: "lr-member-identity" },
            el("strong", {}, member.name), el("span", {}, member.role)),
          el("div", {}, member.hp + "/" + member.maxHp + " PS · Humanité " + humanityOf(this.run,member.id) + " · " + this.moveAllowance(member) + " cases" +
            (carrier === member ? " · Porte le client" : "")),
          el("progress", { value: member.hp, max: member.maxHp, "aria-label": "Santé de " + member.name }),
          el("div", {}, member.weapon),
          member.maxAmmo ? el("div", {}, "Chargeur " + member.ammo + "/" + member.maxAmmo + " · Réserve " + member.reserve) : null,
          el("div", { className: "lr-member-status" },
            this.canAct(member) ? "Action disponible" : t.order && shotsAvailable(member) ? "Second tir disponible" : "Action utilisée")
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

  canvasInput() {
    let start, box;
    const tip = this.native.positionTip = el("div", { className: "lr-position-tip" },
      el("strong", {}, "Position de tir conseillée"),
      "Cette case offre le meilleur compromis entre la facilité de toucher une cible et le risque de riposte des ennemis visibles.");
    const advice = [...tip.childNodes];
    const leave = () => {
      tip.remove();
      this.native.stopScroll();
    };
    const layer = el("div", { className: "lr-canvas-click", "aria-hidden": "true",
      oncontextmenu: event => event.preventDefault(),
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
          const action = this.obstacleAt(pos);
          if (action || (pos != null && pos === this.native.recommendedCell)) {
            if (action) tip.textContent = (action.push ? "Pousser d’une case" : "Franchir l’obstacle") + " · 1 action";
            else if (tip.firstChild !== advice[0]) tip.replaceChildren(...advice);
            if (!tip.isConnected) layer.append(tip);
            const rect = layer.getBoundingClientRect();
            const x = event.clientX - rect.left, y = event.clientY - rect.top;
            tip.style.left = Math.max(0, Math.min(x + 16, rect.width - tip.offsetWidth)) + "px";
            tip.style.top = (y + 22 + tip.offsetHeight > rect.height ? y - tip.offsetHeight - 12 : y + 22) + "px";
          } else tip.remove();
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
          this.selected = this.group[0] ?? this.selected;
          this.mode = "move";
          this.render();
        }
        start = null;
      }
    });
    return layer;
  }

  handleCanvasClick(event) {
    if (this.busy || !this.nativeView || this.encounter.pendingTriage) return;
    const pos = this.native.cellAt(event.clientX, event.clientY);
    if (pos === null) return;
    const { movement, targets } = this.tacticalSelection();
    const allies = this.encounter.team.filter(unit => unit.pos === pos && unit.hp > 0);
    const target = targets.find(unit => unit.pos === pos);
    if (target) void this.fire(target);
    else if (this.obstacleAt(pos)) void this.tacticalAction(async () => {
      const t = this.encounter, member = this.member;
      const action = this.obstacleAt(pos);
      if (!action || !useObstacle(t, member, pos)) return;
      await this.native.faceUnit(t, member, member.rotation);
      if (action.push) await this.native.pushObstacle(t, pos, action.dest);
      log(t, member.name + (action.push ? " pousse l’obstacle." : " franchit l’obstacle."));
      scout(t);
    });
    else if (movement.includes(pos)) void this.moveTo(pos);
    else if (allies.length) {
      const current = allies.findIndex(unit => unit.id === this.selected);
      this.selectUnit(allies[(current + 1) % allies.length]);
    }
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
      await this.native.move(t, unit, route);
      unit.pos = route.at(-1);
      if (!unit.enemy) unit.movement -= route.length * (t.carrier === unit.id ? 2 : 1);
    }));
    scout(t);
    this.native.fit(t, { immediate: true });
    await this.native.syncEnemyVisibility(t);
    this.native.mark(t, this.party, [], []);
  }

  moveTo(pos) {
    return this.tacticalAction(async () => {
      const member = this.member;
      if (!member || !visibleCells(this.encounter).has(pos)) return;
      await this.travel(this.party, pos);
    });
  }

  reload() {
    return this.tacticalAction(async () => {
      const unit = this.member;
      if (!unit || !this.canAct(unit) || !await this.native.reload(unit)) return;
      unit.action = false;
      log(this.encounter, unit.name + " recharge.");
    });
  }

  lift() {
    return this.tacticalAction(() => {
      const t = this.encounter, member = this.member;
      if (!member || !this.canAct(member) || t.carrier || !t.found || distance(member.pos,t.client,t) > 1) return;
      if (t.victims?.some(v => v.id === "client" && v.stabilized === null)) return;
      member.action = false;
      t.carrier = member.id;
      log(t, member.name + " porte le client. Rejoignez le point d’extraction.");
    });
  }

  stabilize() {
    return this.transaction(async () => {
      const t = this.encounter, medic = this.member;
      const carrier = t.team.find(unit => unit.id === t.carrier);
      if (!isMedic(medic) || medic.hp <= 0 || !t.found || !this.canAct(medic) || t.medicineUsed ||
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

  async resolveShot(t, attacker, target, aimed) {
    const result = await this.native.strike(t, attacker, target, aimed, attacker.enemy ? modeFor(this.run).accuracy : 0);
    if (!result) return null;
    const outcome = result.damage ? result.hpLoss + " dégâts." : "tir manqué.";
    log(t, attacker.name + " → " + target.name + (result.penalty ? " · précision −" + result.penalty : "") + (result.cover ? " · couvert +" + result.cover : "") + (attacker.enemy ? " · " : " (" + result.attack + " / SD " + result.defense + ") · ") + outcome);
    this.recordDamage(t, target, result.hpLoss);
    return result;
  }

  recordDamage(t, target, hpLoss) {
    if (hpLoss > 0) {
      this.audio.pain(target);
      t.stains = [...new Set([...(t.stains ?? []), target.pos])];
    }
    if (target.hp <= 0 && t.carrier === target.id) {
      t.carrier = null;
      t.client = target.pos;
      log(t, "Le client est au sol.");
    }
  }

  async explodeGrenade(t, source) {
    const { pos } = t.grenade;
    delete t.grenade;
    await this.native.animateExplosion(t, pos, () => this.audio.explosion());
    const roll = await new foundry.dice.Roll("6d6").evaluate();
    log(t, "Explosion de la grenade · " + roll.total + " avant armure.");
    for (const target of units(t)) {
      if (target.hp <= 0 || !inBlast(t, pos, target.pos)) continue;
      const loss = await this.native.blastDamage(source, target, roll.total);
      this.recordDamage(t, target, loss);
      log(t, "Grenade → " + target.name + " · " + loss + " dégâts.");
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
    for (const unit of units(t).filter(unit => unit.hp > 0)) {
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
    while (t.integrity > 0 && t.team.some(unit => unit.hp > 0)) {
      if (next && ++t.turn >= t.order.length) {
        t.turn = 0;
        if (!await this.nextMissionRound()) return;
      }
      next = true;
      const unit = participants.get(t.order[t.turn].id);
      // Resolve before skipping a dead thrower's initiative slot.
      if (t.grenade?.source === unit.id) {
        await this.explodeGrenade(t, unit);
        if (!t.team.some(member => member.hp > 0)) break;
        if (!hasContact(t)) return;
      }
      if (unit.hp <= 0) continue;
      if (!unit.enemy) {
        this.selected = unit.id;
        this.mode = "move";
        log(t, "Round " + t.round + " · " + unit.name);
        return;
      }
      await this.enemyAction(t, unit);
    }
    report(this.run, this.contract, false, "L’équipe a été neutralisée.");
  }

  async nextMissionRound() {
    if (advanceMissionRound(this.encounter)) {
      await this.fireTurret(this.encounter);
      return true;
    }
    await this.native.syncClientHealth(0);
    report(this.run, this.contract, false, "Le client est mort avant l’embarquement.");
    return false;
  }

  endMissionTurn() {
    return this.tacticalAction(async () => {
      if (this.encounter.order) await this.advanceCombat(true);
      else await this.nextMissionRound();
    });
  }

  async enemyAction(t, enemy) {
    const choose = () => t.team.filter(member => canShoot(t, enemy, member) && this.native.clearShot(enemy, member))
      .sort((a, b) => a.hp - b.hp)[0];
    enemy.action = true;
    const clear = (from, to) => this.native.clearShot(from, to);
    if (throwGrenade(t, enemy, clear)) {
      await this.native.animateGrenade(t, enemy.pos, t.grenade.pos);
      return;
    }
    const initial = choose();
    const flank = initial && flankTarget(t, enemy, initial, this.native.canStep, clear);
    const next = flank ?? (initial ? seekCover(t, enemy, this.native.canStep, clear)
      : advanceEnemy(t, enemy, this.native.canStep));
    if (next !== undefined && next !== enemy.pos) {
      await this.travel([enemy], next);
      await this.fireTurret(t);
      if (enemy.hp <= 0) return;
    }
    const canShelter = t.team.some(member => canShoot(t, enemy, member) && clear(enemy, member)
      && coverBonus(t, member, { ...enemy, inCover: true }));
    if (!canShelter) enemy.inCover = false;
    else if (flank === undefined && takeCover(t, enemy)) {
      if (visibleCells(t).has(enemy.pos)) log(t, enemy.name + " se met à couvert.");
      return;
    }
    if (!enemy.ammo) {
      await this.native.reload(enemy);
      return;
    }
    for (let i = 0; i < enemy.rof && enemy.ammo; i++) {
      const target = flank !== undefined && canShoot(t, enemy, initial) && clear(enemy, initial)
        ? initial : choose();
      if (!target) break;
      await this.resolveShot(t, enemy, target, false);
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
      triageStep(run,contract,intervention,outcome);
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
      if (pulse.pausedAt != null) {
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
    if(performance.now()-pulse.started>=pulse.reaction){this.deliverCarePulse(true);return;}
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
        el("p", {}, "Versement · " + last.reward + " €$"),
        button("Reprendre le récit", () => this.transaction(() => { this.run.phase = "novel"; }), { kind: primary })
      ));
  }
}











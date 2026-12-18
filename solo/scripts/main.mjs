import { defaultsReady } from '../../standalone.mjs';
import {
  CREW, CONTRACTS, buildMission, units, distance, reachable, routeTo, visibleCells, scout,
  log, canShoot, canExtract, advanceEnemy, newRun, pickChoice, report, triageStep, careWindow, carePosition,
  clientPortrait, crewPortrait, dialoguePortrait, difficulty, missionRoundLimit, roundsRemaining, prepareMissionRounds, advanceMissionRound
} from "./game.mjs";
import { available, button, CampaignEditor, element as el, validateCampaign } from "./editor.mjs";
import { ID, NativeScene } from "./native.mjs";
import { audioSettings, SoloAudio } from "./audio.mjs";
import { shotsAvailable } from "./rules.mjs";
import { crewEquipment } from "./cpr.mjs";
import { FlightGame } from "./flight.mjs";
import { OperationEditor, contractsFor, assignPlan } from "./operations.mjs";

const SYSTEM = "trauma-team";
const modulePath = "systems/trauma-team/solo/";
const title = "Trauma Team — Ligne rouge";
const primary = "lr-primary";
const muted = "lr-muted";
const operations = {
  hémorragie: ["Débit critique", "Module hémostatique"],
  respiration: ["Oxygénation basse", "Module respiratoire"],
  choc: ["Pression instable", "Module de perfusion"]
};
const stageNames = {
  menu: "Accueil", novel: "Récit", dispatch: "Dispatch", flight: "Approche", tactical: "Extraction", care: "Transit médical",
  report: "Débriefing", editor: "Éditeur", preview: "Aperçu", missions: "Contrats", levels: "Plans", media: "Médias"
};
let session;
let launching = false;

Hooks.once("init", () => {
  if (game.system.id !== SYSTEM) return;
  for (const key of ["campaign", "save", "operations"]) {
    game.settings.register(ID, key, { scope: "world", config: false, type: Object, default: {} });
  }
  game.settings.register(ID, "muted", { scope: "client", config: false, type: Boolean, default: false });
  game.settings.register(ID, "cursor", { scope: "world", config: false, type: String, default: "" });
  for (const [key, [name, hint]] of Object.entries(audioSettings)) {
    game.settings.register(ID, key, { name, hint, scope: "world", config: true, type: String, default: "", filePicker: "audio" });
  }
});

Hooks.once("ready", async () => {
  if (game.system.id !== SYSTEM || !game.user.isGM) return;
  await defaultsReady;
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

class SoloGame {
  constructor() {
    this.screen = "menu";
    this.root = el("section", { className: "lr-shell", role: "dialog", tabindex: "-1", "aria-label": title });
    this.root.addEventListener("keydown", event => this.handleKeys(event));
    this.audio = new SoloAudio();
    this.native = new NativeScene({
      step: () => this.audio.effect("footstepSound"),
      shot: burst => this.audio.gunshot(burst)
    });
    this.selected = CREW[0].id;
    this.crew = CREW.slice(0, 3).map(unit => unit.id);
    this.mode = "move";
  }

  async open() {
    this.library = game.settings.get(ID, "operations");
    this.applyCursor();
    const savedCampaign = game.settings.get(ID, "campaign");
    if (savedCampaign.version) this.campaign = validateCampaign(savedCampaign);
    else {
      const response = await fetch(foundry.utils.getRoute("systems/trauma-team/solo/content/campagne.json"));
      if (!response.ok) throw new Error("La campagne d’exemple n’a pas pu être chargée.");
      this.campaign = validateCampaign(await response.json());
    }
    const save = game.settings.get(ID, "save");
    if (save.version === 1 && save.campaign && stageNames[save.phase]) this.run = structuredClone(save);
    if (save.crew?.length === 3 && save.crew.every(id => CREW.some(unit => unit.id === id))) this.crew = [...save.crew];
    this.resize = () => { if (this.nativeView) this.native.fit(this.encounter, { immediate: true, force: true }); };
    this.playClick = event => {
      if (event.target.closest(".lr-shell button:not(:disabled), .lr-confirm button:not(:disabled)")) {
        this.audio.activate();
        this.audio.effect("clickSound");
      }
    };
    window.addEventListener("resize", this.resize);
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
      if (this.nativeView && this.encounter) this.native.read(this.encounter);
      await change();
      if (this.run?.phase === "tactical") {
        if (this.nativeView && canvas.scene?.id === this.native.scene?.id) {
          await this.native.sync(this.run, this.contract);
        } else {
          await this.native.open(this.run, this.contract);
          this.nativeView = true;
          this.native.fit(this.encounter, { immediate: true });
        }
        prepareMissionRounds(this.encounter, this.contract);
        await this.startCombat();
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

  get contract() {
    return this.run?.contractData ?? contractsFor(this.library).find(contract => contract.id === this.run?.contract);
  }

  get encounter() {
    return this.run?.tactical;
  }

  get member() {
    const t = this.encounter;
    if (t?.order) return t.team.find(unit => unit.id === t.order[t.turn]?.id && unit.hp > 0);
    return t?.team.find(unit => unit.id === this.selected && unit.hp > 0) ??
      this.encounter?.team.find(unit => unit.hp > 0);
  }

  handleKeys(event) {
    if (!this.busy && this.screen === "play" && this.run?.phase === "care" && !event.repeat &&
        !event.target.closest("input,textarea,select") && ["1","2","3"," "].includes(event.key)) {
      if (event.key === " ") this.deliverCarePulse();
      else this.pickCareModule(Object.keys(operations)[Number(event.key)-1]);
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (this.busy || event.ctrlKey || event.altKey || event.metaKey ||
        event.target.closest("input,textarea,select") || this.screen !== "play" || this.run?.phase !== "tactical") return;
    const member = this.encounter.team[Number(event.key) - 1];
    if (member?.hp > 0) this.selectUnit(member);
    else if (event.key.toLowerCase() === "r" && this.member && this.canAct(this.member) && this.member.ammo < this.member.maxAmmo && this.member.reserve) this.reload();
    else if (event.key.toLowerCase() === "m") this.selectMode("move");
    else if (event.key.toLowerCase() === "t") this.selectMode("shot");
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  render() {
    const stage = this.screen === "play" ? this.run.phase : this.screen;
    this.audio.stage(stage);
    if (stage !== "novel" && stage !== "preview") this.lastPortrait = null;
    this.root.classList.toggle("lr-native", stage === "tactical" && Boolean(this.nativeView));
    const host = el("main", { className: "lr-page lr-page-" + stage });
    this.root.replaceChildren(...[
      el("header", { className: "lr-top" },
        el("div", { className: "lr-brand" }, el("span", { "aria-hidden": "true" }, "+"), "LIGNE ROUGE"),
        el("strong", {}, stageNames[stage]),
        row(this.run ? badge(this.run.credits + " €$") : null,
          button(this.audio.muted ? "Son coupé" : "Son actif", () => { this.audio.toggle(); this.render(); },
            { "aria-label": "Son du jeu", "aria-pressed": String(!this.audio.muted) }),
          button("Menu", () => this.goMenu(), { disabled: this.busy || this.screen === "menu" }),
          button("Quitter", () => { if (!this.busy) void this.close().catch(error => ui.notifications.error(error.message)); }, { disabled: this.busy }))
      ),
      this.error ? el("p", { className: "lr-error lr-notice", role: "alert" }, this.error) : null,
      stage === "tactical" && this.nativeView ? el("div", { className: "lr-canvas-click", onclick: event => this.handleCanvasClick(event), oncontextmenu: event => event.preventDefault(), ondblclick: event => event.preventDefault(), "aria-hidden": "true" }) : null,
      host
    ].filter(Boolean));
    if (stage === "editor") this.editor.mount(host);
    else if (stage === "missions" || stage === "levels") this.operationEditor.mount(host, stage);
    else host.append(this[stage]());
    if (stage !== "flight" && this.flightGame) { this.flightGame.close(); this.flightGame = null; }
    if (stage !== "care") this.cancelCarePulse();
    if (stage === "tactical" && this.nativeView) {
      const { member, movement, targets } = this.tacticalSelection();
      this.native.mark(this.encounter, member, movement, targets);
      this.native.fit(this.encounter);
    }
  }

  async goMenu() {
    if (this.busy) return;
    if (["editor", "preview", "missions", "levels"].includes(this.screen) &&
        !await confirm("Quitter l’éditeur", "Les modifications du brouillon qui n’ont pas été enregistrées seront perdues.")) return;
    if (this.nativeView) {
      this.nativeView = false;
      try { await this.native.restore(); }
      catch (error) { console.warn(ID, error); }
    }
    this.cancelCarePulse();
    this.error = "";
    this.screen = "menu";
    this.render();
  }

  menu() {
    return el("div", { className: "lr-hero", style: "background-image:linear-gradient(90deg,#090f17 5%,#090f17ef 30%,#090f1710 95%),url(" + art() + ")" },
      el("div", { className: "lr-hero-content" },
        heading("TRAUMA TEAM  /  NIGHT CITY 2070", "Ligne rouge"),
        el("p", {}, "Une équipe d’extraction. Des balises en détresse. À vous de choisir le prochain appel."),
        el("div", { className: "lr-menu" },
          this.run ? button("Reprendre la partie", () => this.transaction(() => { this.screen = "play"; }), { kind: primary }) : null,
          button("Nouvelle partie", async () => {
            if (this.busy) return;
            if (this.run && !await confirm("Remplacer la sauvegarde", "Commencer une nouvelle partie efface la progression solo de ce monde.")) return;
            return this.transaction(() => {
              this.run = { ...newRun(this.campaign), campaign: structuredClone(this.campaign) };
              this.screen = "play";
            });
          }, { kind: this.run ? "" : primary }),
          button("Éditeur narratif", () => this.openEditor()),
          button("Créateur de missions", () => this.openOperations("missions")),
          button("Éditeur de niveaux", () => this.openOperations("levels")),
          button("Musique et pointeur", () => { this.screen = "media"; this.render(); })
        )
      ));
  }

  openEditor() {
    this.editor = new CampaignEditor(this.campaign, {
      save: async campaign => {
        await game.settings.set(ID, "campaign", campaign);
        this.campaign = campaign;
      },
      close: () => this.goMenu(), confirm,
      preview: (campaign, node) => {
        this.test = { ...newRun(campaign), campaign, node };
        this.screen = "preview";
        this.render();
      }
    });
    this.screen = "editor";
    this.render();
  }

  openOperations(stage) {
    this.operationEditor = new OperationEditor(this.library, this.campaign, async library => {
      await game.settings.set(ID,"operations",library);
      this.library = library;
    }, confirm);
    this.screen = stage;
    this.render();
  }

  applyCursor() {
    const path = game.settings.get(ID,"cursor").trim();
    if (/^[\p{L}\p{N}_][\p{L}\p{N} _/().-]*\.(?:png|cur)$/iu.test(path) && !path.includes("..")) {
      this.root.style.setProperty("--lr-cursor", 'url("' + foundry.utils.getRoute(encodeURI(path)) + '"), auto');
    } else this.root.style.removeProperty("--lr-cursor");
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
            this.applyCursor();
            this.audio.stopTrack();
            this.audio.stage("media");
            status.textContent = "Médias enregistrés.";
          } catch (error) {status.textContent=error.message;}
        }, { kind: primary }),status));
  }

  preview() {
    return this.story(this.test, true);
  }

  novel() {
    return this.story(this.run, false);
  }

  story(run, preview) {
    const scene = run.campaign.nodes.find(item => item.id === run.node);
    const choices = available(scene, run.flags);
    const actions = choices.map(choice => button(choice.label, () => {
      if (!preview) return this.transaction(() => pickChoice(this.run, choice));
      pickChoice(run, choice);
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
        heading(scene.speaker || run.campaign.title, scene.title || "Dialogue"),
        el("p", { className: "lr-dialogue" }, scene.text),
        el("div", { className: "lr-menu" }, actions,
          !choices.length ? el("p", { className: muted }, "Fin de la scène.") : null,
          !choices.length && !preview ? button("Menu principal", () => this.goMenu()) : null,
          preview ? button("Retour au brouillon", () => { this.screen = "editor"; this.render(); }) : null)
      ));
  }

  dispatch() {
    const contracts = contractsFor(this.library);
    const selected = contracts.find(contract => contract.id === this.dispatchSelection) ?? contracts[0];
    const selectContract = id => { this.dispatchSelection = id; this.render(); };
    const missionSelect = el("select",{ "aria-label":"Contrat actif",onchange:event=>selectContract(event.target.value) },
      contracts.map(item=>el("option",{value:item.id},item.title + " · " + item.area)));
    missionSelect.value=selected.id;
    return el("div", { className: "lr-wrap lr-dispatch" },
      heading("POSTE DE VEILLE", "Night City"),
      el("div", { className: "lr-dispatch-grid" },
        el("div", { className: "lr-city-frame" }, el("div", { className: "lr-city", "aria-label": "Carte des appels de Night City" },
          el("img", { src: asset("nightcity-io.jpg"), alt: "Carte des districts de Night City" }),
          CONTRACTS.map(district => {
            const contract=contracts.find(item=>item.theme===district.theme && item.id===selected.id)
              ?? contracts.find(item=>item.theme===district.theme);
            return button(district.area, () => {
              selectContract(contract.id);
              this.root.querySelector('[data-district="' + district.id + '"]')?.focus();
            }, {
              kind: "lr-pin" + (district.theme === selected.theme ? " lr-selected" : ""),
              "aria-pressed": String(district.theme === selected.theme), "data-district": district.id,
              style: "left:" + district.pin[0] + "%;top:" + district.pin[1] + "%"
            });
          })
        )),
        el("article", { className: "lr-card lr-contract" },
          row(badge(selected.priority), el("span", { className: muted }, selected.area)),
          missionSelect,
          el("h2", {}, selected.title),
          el("div", { className: "lr-dispatch-client" },
            el("img", { src: foundry.utils.getRoute(clientPortrait(selected)), alt: "" }),
            el("strong", {}, selected.client)),
          el("p", {}, selected.details),
          el("p", { className: muted }, selected.reward + " €$ · " + selected.threats + " hostiles · " + missionRoundLimit(selected) + " tours pour évacuer"),
          button("Accepter la mission", () => this.transaction(() => {
            const contract=assignPlan(selected,this.library);
            if(contract.successNode || contract.failureNode){
              this.run.campaign=structuredClone(this.campaign);
              if(!this.run.campaign.nodes.some(node=>node.id===this.run.node))this.run.node=this.run.campaign.start;
            }
            Object.assign(this.run, { phase: "flight", contract: contract.id, contractData:contract, crew:[...this.crew],
              operation: foundry.utils.randomID(), seed: Math.floor(Math.random() * 4294967296),
              flight: { misses:0 } });
          }), { kind: primary, disabled: this.crew.length!==3 })
        )
      ),
      el("h2", {}, "Équipe au sol · " + this.crew.length + "/3"),
      el("div", { className: "lr-grid3 lr-roster" }, CREW.map(unit => {
        const kit=crewEquipment(unit.id), chosen=this.crew.includes(unit.id);
        return button(el("span", {className:"lr-crew-option"},
          el("img", { src: foundry.utils.getRoute(crewPortrait(unit.id)), alt: "" }),
          el("span",{},el("strong",{},unit.name+" · "+unit.role),
            el("span",{},kit.weapon+" · PA "+kit.sp),
            el("span",{},kit.implant),
            el("span",{},"RÉF "+kit.ref+" · TECH "+kit.tech+" · MOUV "+kit.move+" · CORPS "+kit.body))
        ), () => {
          this.crew=chosen?this.crew.filter(id=>id!==unit.id):[...this.crew,unit.id];
          this.render();
          this.root.querySelector('[data-crew="'+unit.id+'"]')?.focus({preventScroll:true});
        },{kind:chosen?"lr-selected":"",disabled:!chosen && this.crew.length>=3,
          "aria-pressed":String(chosen),"data-crew":unit.id});
      })),
      this.run.history.length ? el("details", {}, el("summary", {}, "Journal des sorties (" + this.run.sorties + ")"),
        el("ul", {}, this.run.history.map(item => el("li", {}, item.client + " — " + item.reason + "  +" + item.reward + " €$")))) : null);
  }

  flight() {
    const status = el("p",{className:"lr-flight-status"});
    const board = this.flightGame ? el("canvas",{className:"lr-flight-board",tabindex:"0","aria-label":"Champ de vol de la navi"}) : null;
    if (board) queueMicrotask(() => { if (board.isConnected) this.flightGame?.mount(board,status); });
    return el("div",{className:"lr-wrap lr-flight"},
      heading("VEX / NAVI D’EXTRACTION","Approche de " + this.contract.area),
      board ? el("div",{className:"lr-flight-frame",style:"background-image:url("+art()+")"},board,status) :
        el("article",{className:"lr-card"},
          el("p",{},"Survis jusqu’à la zone d’atterrissage. Chaque impact dégrade l’état du patient."),
          button("Prendre les commandes",()=>{
            this.flightGame=new FlightGame(this.contract,this.run.seed,asset("navi-secours.png"),result=>this.finishFlight(result));
            this.render();
          },{kind:primary})),
      el("p",{className:muted},"Flèches ou ZQSD pour piloter, espace pour tirer. À la souris et au tactile, déplace le pointeur et maintiens pour tirer."));
  }

  finishFlight({hits,crashed}) {
    this.flightGame?.close();
    this.flightGame=null;
    return this.transaction(()=>{
      const previous=this.run.flight?.misses ?? 0;
      this.run.flight={misses:previous+hits};
      if(crashed){report(this.run,this.contract,false,"La navi n’a pas atteint le point d’insertion.");return;}
      const roster=(this.run.crew??CREW.slice(0,3).map(unit=>unit.id)).map(id=>CREW.find(unit=>unit.id===id)).filter(Boolean);
      this.run.tactical=buildMission(this.contract,this.run.seed,previous+hits,roster);
      this.run.phase="tactical";
      this.mode="move";
      this.selected=roster[0].id;
    });
  }

  selectUnit(unit) {
    if (this.busy || (this.encounter.order && this.member?.id !== unit.id)) return;
    this.selected = unit.id;
    this.mode = "move";
    this.render();
    this.root.querySelector('[data-unit="' + unit.id + '"]')?.focus({ preventScroll: true });
  }

  selectMode(mode) {
    if (this.busy) return;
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

  tacticalSelection() {
    const t = this.encounter;
    const member = this.member;
    const visible = visibleCells(t);
    const steps = member ? this.moveAllowance(member) : 0;
    const movement = steps > 0 && this.mode === "move"
      ? [...reachable(t, member, steps, this.native.canStep).keys()].filter(pos => pos !== member.pos && visible.has(pos)) : [];
    const targets = this.mode !== "move" && this.canFire(member, this.mode === "aim")
      ? t.enemies.filter(unit => visible.has(unit.pos) && canShoot(t, member, unit) && this.native.clearShot(member, unit)) : [];
    return { member, visible, movement, targets };
  }

  tactical() {
    if (!this.nativeView) return el("div", { className: "lr-wrap" },
      heading(this.contract.area, "Scène de mission"),
      button("Ouvrir la scène", () => this.transaction(() => {}), { kind: primary }));
    const t = this.encounter;
    const member = this.member;
    const remaining = roundsRemaining(t);
    const carrier = t.team.find(unit => unit.id === t.carrier);
    const canLift = !carrier && t.found && member && this.canAct(member) && distance(member.pos,t.patient,t) <= 1;
    const extractionReady = canExtract(t);
    const canCare = (member?.medic || member?.id === "suture") && t.found && this.canAct(member) && !t.medicineUsed
      && distance(member.pos,carrier?.pos??t.patient,t) <= 1;
    return el("div", { className: "lr-tactical" },
      el("aside", { className: "lr-ops" },
        heading(this.contract.area + (t.order ? "  /  ROUND " + t.round : "  /  EXPLORATION"), this.contract.title),
        el("h2", {}, !t.found ? "Localiser le client" : !carrier ? "Rejoindre le client" : extractionReady ? "Embarquement disponible" : "Revenir à l’extraction"),
        el("p", { className: muted }, "Intégrité " + t.integrity + " %"),
        bar(t.integrity, "Intégrité du patient"),
        el("div", { className: "lr-round-limit", "data-critical": String(remaining <= 3) },
          el("strong", {}, remaining === 1 ? "Dernier tour avant la mort du patient" : remaining + " tours avant la mort du patient"),
          el("progress", { max: t.roundLimit, value: remaining, "aria-label": "Tours avant la mort du patient" })),
        el("div", { className: "lr-unit-list" }, t.team.map((unit, index) =>
          button((index + 1) + "  " + unit.name + " · " + unit.hp + "/" + unit.maxHp + " PS" +
            (t.carrier === unit.id ? "  + patient" : ""),
            () => this.selectUnit(unit), { disabled: unit.hp <= 0 || (t.order && unit.id !== member?.id),
              kind: unit.id === member?.id ? "lr-selected" : "", "data-unit": unit.id })
        )),
        member ? el("div", { className: "lr-actions" },
          el("h3", {}, member.weapon + " · " + member.ammo + "/" + member.maxAmmo),
          button("Déplacer [M] · " + this.moveAllowance(member) + " cases", () => this.selectMode("move"),
            { kind: this.mode === "move" ? "lr-selected" : "", "data-mode": "move" }),
          t.order ? button("Tir [T] · " + shotsAvailable(member) + " restant(s)", () => this.selectMode("shot"),
            { kind: this.mode === "shot" ? "lr-selected" : "", disabled: !this.canFire(member, false), "data-mode": "shot" }) : null,
          t.order ? button("Tir à la tête", () => this.selectMode("aim"),
            { kind: this.mode === "aim" ? "lr-selected" : "", disabled: !this.canFire(member, true), "data-mode": "aim" }) : null,
          button("Recharger [R]", () => this.reload(), { disabled: !this.canAct(member) || member.ammo >= member.maxAmmo || !member.reserve }),
          member.ref >= 8 ? button(member.evade ? "Défense : esquive" : "Défense : portée", () => this.transaction(() => {
            this.member.evade = !this.member.evade;
          })) : null,
          canLift ? button("Prendre le patient", () => this.lift(), { kind: primary }) : null,
          canCare ? button("Stabiliser avec " + member.name, () => this.stabilize()) : null
        ) : null,
        extractionReady ? button("Embarquer le patient", () => this.beginCare(), { kind: primary }) : null,
        button(t.order ? "Fin du tour" : "Fin du tour d’équipe", () => this.endMissionTurn(), { kind: primary }),
        row(badge("Bleu · mouvement"), badge("Vert · extraction"), badge("Rose · cible")),
        el("ol", { className: "lr-log", "aria-label": "Journal tactique", role: "log" }, t.log.map(entry => el("li", {}, entry)))
      ));
  }

  handleCanvasClick(event) {
    if (this.busy || !this.nativeView) return;
    const pos = this.native.cellAt(event.clientX, event.clientY);
    if (pos === null) return;
    const { movement, targets } = this.tacticalSelection();
    const allies = this.encounter.team.filter(unit => unit.pos === pos && unit.hp > 0);
    const target = targets.find(unit => unit.pos === pos);
    if (target) void this.fire(target);
    else if (movement.includes(pos)) void this.moveTo(pos);
    else if (allies.length) {
      const current = allies.findIndex(unit => unit.id === this.selected);
      this.selectUnit(allies[(current + 1) % allies.length]);
    }
  }

  async travel(unit, pos, steps) {
    const t = this.encounter;
    const route = routeTo(t, unit, pos, steps, this.native.canStep);
    if (!route.length) return;
    if (!t.order && !unit.enemy) {
      const start = unit.pos;
      const contact = route.findIndex(cell => {
        unit.pos = cell;
        const seen = visibleCells(t);
        return t.enemies.some(enemy => enemy.hp > 0 && seen.has(enemy.pos));
      });
      unit.pos = start;
      if (contact >= 0) route.splice(contact + 1);
    }
    await this.native.move(t, unit, route);
    unit.pos = route.at(-1);
    if (!unit.enemy) unit.movement -= route.length * (t.carrier === unit.id ? 2 : 1);
    scout(t);
    await this.native.syncEnemyVisibility(t);
    this.native.mark(t, this.member, [], []);
  }

  moveTo(pos) {
    return this.transaction(async () => {
      const member = this.member;
      if (!member || !visibleCells(this.encounter).has(pos)) return;
      await this.travel(member, pos, this.moveAllowance(member));
    });
  }

  reload() {
    return this.transaction(async () => {
      const unit = this.member;
      if (!unit || !this.canAct(unit) || !await this.native.reload(unit)) return;
      unit.action = false;
      log(this.encounter, unit.name + " recharge.");
    });
  }

  lift() {
    return this.transaction(() => {
      const t = this.encounter, member = this.member;
      if (!member || !this.canAct(member) || t.carrier || !t.found || distance(member.pos,t.patient,t) > 1) return;
      member.action = false;
      t.carrier = member.id;
      log(t, member.name + " porte le patient. Rejoignez le point d’extraction.");
    });
  }

  stabilize() {
    return this.transaction(async () => {
      const t = this.encounter, medic = this.member;
      const carrier = t.team.find(unit => unit.id === t.carrier);
      if ((!medic?.medic && medic?.id !== "suture") || !t.found || !this.canAct(medic) || t.medicineUsed ||
          distance(medic.pos,carrier?.pos??t.patient,t) > 1) return;
      const result = await this.native.stabilize(medic);
      medic.action = false;
      t.medicineUsed = result.success;
    if (result.success) t.integrity = Math.min(100, t.integrity + 10);
      log(t, medic.name + " · " + (result.total ?? "—") + " / SD " + result.defense + (result.success ? " · patient stabilisé." : " · échec."));
    });
  }

  fire(oldTarget) {
    return this.transaction(async () => {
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
      if (!t.enemies.some(unit => unit.hp > 0)) delete t.order;
    });
  }

  async resolveShot(t, attacker, target, aimed) {
    const result = await this.native.strike(t, attacker, target, aimed, target.evade);
    if (!result) return null;
    const outcome = result.damage ? result.hpLoss + " dégâts." : "tir manqué.";
    log(t, attacker.name + " → " + target.name + (attacker.enemy ? " · " : " (" + result.attack + " / SD " + result.defense + ") · ") + outcome);
    if (result.hpLoss > 0) t.stains = [...new Set([...(t.stains ?? []), target.pos])];
    if (target.hp <= 0 && t.carrier === target.id) {
      t.carrier = null;
      t.patient = target.pos;
      log(t, "Le patient est au sol.");
    }
    return result;
  }

  async startCombat() {
    const t = this.encounter;
    if (t.order || !t.enemies.some(enemy => enemy.hp > 0 && visibleCells(t).has(enemy.pos))) return;
    const groups = new Map();
    for (const unit of units(t).filter(unit => unit.hp > 0)) {
      const score = unit.ref + await d10();
      if (!groups.has(score)) groups.set(score, []);
      groups.get(score).push(unit.id);
    }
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
    if (advanceMissionRound(this.encounter)) return true;
    await this.native.syncPatientHealth(0);
    report(this.run, this.contract, false, "Le patient est mort avant l’embarquement.");
    return false;
  }

  endMissionTurn() {
    return this.transaction(async () => {
      if (this.encounter.order) await this.advanceCombat(true);
      else await this.nextMissionRound();
    });
  }

  async enemyAction(t, enemy) {
    const choose = () => t.team.filter(member => canShoot(t, enemy, member) && this.native.clearShot(enemy, member))
      .sort((a, b) => a.hp - b.hp)[0];
    if (!choose()) {
      const next = advanceEnemy(t, enemy, this.native.canStep);
      if (next !== undefined) await this.travel(enemy, next, enemy.move);
    }
    if (!enemy.ammo) {
      await this.native.reload(enemy);
      return;
    }
    for (let i = 0; i < enemy.rof && enemy.ammo; i++) {
      const target = choose();
      if (!target) break;
      await this.resolveShot(t, enemy, target, false);
    }
  }

  beginCare() {
    return this.transaction(() => {
      const t = this.run.tactical;
      if (!canExtract(t)) return;
      this.run.care = { step: 0, integrity: t.integrity, message: "" };
      this.run.phase = "care";
      delete this.run.tactical;
    });
  }

  beginCarePulse() {
    if(this.busy || this.carePulse || this.run.phase!=="care")return;
    const pulse={mode:"waiting",started:performance.now(),
      delay:600+Math.random()*900,
      reaction:[1750,1390,1080][difficulty(this.contract)-1],
      timing:careWindow(this.run.care.step,this.contract.threats)};
    this.carePulse=pulse;
    this.render();
    this.root.focus({preventScroll:true});
    const frame=now=>{
      if(this.carePulse!==pulse || !this.root.isConnected)return;
      const elapsed=now-pulse.started;
      if(pulse.mode==="waiting" && elapsed>=pulse.delay){
        pulse.mode="alert";
        pulse.started=now;
        this.render();
      }else if(pulse.mode==="alert" && elapsed>=pulse.reaction){
        this.deliverCarePulse(true);
        return;
      }else if(pulse.mode==="timing"){
        if(elapsed>=pulse.timing.duration){
          this.deliverCarePulse(true);
          return;
        }
        const cursor=this.root.querySelector(".lr-pulse-cursor");
        if(cursor)cursor.style.left=carePosition(elapsed,pulse.timing.duration)*100+"%";
      }
      const meter=this.root.querySelector(".lr-reaction-meter");
      if(meter && pulse.mode==="alert")meter.value=Math.max(0,pulse.reaction-(now-pulse.started));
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
    pulse.mode="timing";
    pulse.started=performance.now();
    this.render();
    this.root.focus({preventScroll:true});
  }

  deliverCarePulse(timedOut=false) {
    const pulse=this.carePulse;
    if(!pulse || this.busy || (!timedOut && pulse.mode!=="timing"))return;
    const elapsed=performance.now()-pulse.started;
    const position=carePosition(elapsed,pulse.timing.duration);
    const expired=timedOut || elapsed>=pulse.timing.duration;
    this.cancelCarePulse();
    return this.transaction(()=>triageStep(this.run,this.contract,pulse.intervention,{position,timedOut:expired}));
  }

  care() {
    const care=this.run.care, pulse=this.carePulse;
    const hint=pulse?.mode==="alert" ? operations[this.contract.triage[care.step]][0]
      : pulse?.mode==="timing" ? "Synchronise l’impulsion" : pulse ? "En attente du signal…" : "Moniteur de soins";
    const tools=pulse?.mode==="timing" ? el("div",{className:"lr-skill-panel"},
      el("p",{className:muted},"Espace ou clic lors du passage dans la zone verte. Un seul passage."),
      el("div",{className:"lr-pulse-track","aria-hidden":"true"},
        el("div",{className:"lr-pulse-target",style:"left:"+pulse.timing.left*100+"%;width:"+
          (pulse.timing.right-pulse.timing.left)*100+"%"}),
        el("div",{className:"lr-pulse-cursor"})),
      button("Déclencher [Espace]",()=>this.deliverCarePulse(),{kind:primary})
    ) : pulse?.mode==="alert" ? el("div",{className:"lr-skill-panel"},
      el("progress",{className:"lr-reaction-meter",max:pulse.reaction,value:pulse.reaction,"aria-label":"Temps de réaction"}),
      el("div",{className:"lr-row"},Object.entries(operations).map(([key,[,label]],i)=>
        button((i+1)+" · "+label,()=>this.pickCareModule(key),{kind:primary})))
    ) : pulse ? null : button(care.step ? "Attendre la prochaine alerte" : "Armer le moniteur",()=>this.beginCarePulse(),{kind:primary});
    return el("div",{className:"lr-wrap lr-medicine"},
      heading("RETOUR EN NAVI / "+(care.step+1)+" SUR "+this.contract.triage.length,this.contract.client),
      el("article",{className:"lr-card"},
        el("p",{className:muted},"Intégrité vitale · "+care.integrity+" %"),
        bar(care.integrity,"Intégrité vitale"),el("h2",{role:"status"},hint),
        el("p",{},pulse?.mode==="timing"?operations[pulse.intervention][1]:
          pulse?.mode==="alert"?"Réagis avec 1, 2 ou 3.":care.message||"Sélectionne le module à l’alerte, puis synchronise le geste."),
        tools
      ));
  }

  report() {
    const last = this.run.history[0];
    return el("div", { className: "lr-wrap lr-medicine" },
      heading(last.client, last.success ? "Contrat rempli" : "Mission échouée"),
      el("article", { className: "lr-card" },
        el("p", {}, last.reason),
        el("p", {}, "Versement · " + last.reward + " €$"),
        button("Reprendre le récit", () => this.transaction(() => { this.run.phase = "novel"; }), { kind: primary })
      ));
  }
}











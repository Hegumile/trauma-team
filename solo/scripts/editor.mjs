import { CREW, dialoguePortrait } from "./game.mjs";
import { termKey, validateTerms } from "./lexicon.mjs";

const ID = /^[a-z][a-z0-9_-]{0,47}$/;
const reserved = new Set(["constructor", "prototype", "__proto__"]);
const validId = value => typeof value === "string" && ID.test(value) && !reserved.has(value);

const portraits = new Map([
  ["mara", "Mara"], ["vex", "Vex"],
  ...CREW.flatMap(({ id, name }) => [
    [id, name + " · Avec casque"],
    [id + "-sans-casque", name + " · Sans casque"]
  ]),
  ["iris-tanner", "Iris Tanner"], ["niko-rao", "Niko Rao"], ["akari-sato", "Akari Sato"],
  ["guetteur", "Guetteur de gang"], ["securite", "Agente de sécurité"], ["mecanicienne", "Mécanicienne d’AV"],
  ["sol", "Sol · Clinique"], ["nacre", "Nacre · Courtier de données"]
].map(([file, label]) => [dialoguePortrait("systems/trauma-team/solo/assets/portraits/" + file + ".png"), label]));

export function available(node, flags) {
  return node.choices.filter(choice => !choice.require || Object.hasOwn(flags, choice.require));
}

export function validImage(path) {
  if (path === undefined || path === null || path === "") return true;
  if (typeof path !== "string") return false;
  try {
    const local = decodeURIComponent(path);
    return /^(?:systems|modules|worlds|assets|uploads|images|icons|dragupload|drag_uploads)\/[\p{L}\p{N}\s_/% .(),'’-]+\.(?:png|webp|jpe?g|avif)$/iu.test(local)
      && !local.includes("..") && !/[\r\n\t]/.test(local);
  } catch {
    return false;
  }
}

export function validateCampaign(campaign) {
  if (campaign?.version !== 1 || typeof campaign.title !== "string" || !campaign.title.trim() ||
      !Array.isArray(campaign.nodes) || !campaign.nodes.length || campaign.nodes.length > 200) {
    throw new Error("Une campagne doit avoir un titre et entre 1 et 200 scènes (format 1).");
  }
  const ids = new Set();
  for (const node of campaign.nodes) {
    if (!validId(node?.id) || ids.has(node.id)) throw new Error("Chaque scène doit avoir un identifiant unique (a-z, 0-9, _ ou -).");
    ids.add(node.id);
    if (typeof node.text === "string") validateTerms(node);
    if (!["title", "speaker", "text"].every(key => typeof node[key] === "string") ||
        !Array.isArray(node.choices) || node.choices.length > 15 ||
        !validImage(node.image) || !validImage(node.portrait) ||
        (node.portraitSide && !["left", "right"].includes(node.portraitSide))) {
      throw new Error("Vérifiez les champs ou le chemin d’image local de la scène « " + node.id + " ».");
    }
  }
  if (!ids.has(campaign.start)) throw new Error("Sélectionnez une scène de départ valide.");
  for (const node of campaign.nodes) {
    for (const choice of node.choices) {
      if (typeof choice?.label !== "string" || !choice.label.trim() || !ids.has(choice.next)) {
        throw new Error("Un choix de « " + node.id + " » n’a pas de texte ou de destination valide.");
      }
      if (["require", "set", "clear"].some(key => choice[key] && !validId(choice[key])) ||
          (choice.action && !["dispatch", "random"].includes(choice.action)) ||
          (choice.missionId != null && (!validId(choice.missionId) || choice.action !== "dispatch"))) {
        throw new Error("Condition, conséquence ou action invalide dans « " + node.id + " ».");
      }
    }
  }
  return campaign;
}

const controls = {
  title: "Titre de la scène", speaker: "Personnage", text: "Dialogue ou narration"
};

export function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (name === "className") node.className = value;
    else if (name === "disabled") node.disabled = value;
    else node.setAttribute(name, value);
  }
  node.append(...children.flat().filter(child => child != null));
  return node;
}

const el = element;
export function button(text, onclick, { kind = "", disabled = false, ...attributes } = {}) {
  return el("button", { type: "button", className: kind, onclick, disabled, ...attributes }, text);
}

export function tutorialOption(target, stage, label) {
  return el("label", {className:"lr-guide-option"},
    el("input", {type:"checkbox", checked:target.tutorials?.[stage] === true,
      onchange:event => {
        target.tutorials = {...target.tutorials, [stage]:event.target.checked};
      }}), label);
}

function field(label, value, edit, multiline = false) {
  const input = el(multiline ? "textarea" : "input", { oninput: event => edit(event.target.value) });
  input.value = value ?? "";
  return el("label", {}, label, input);
}

function dialogueField(node, draft) {
  const dialogue = field(controls.text, node.text, value => { node.text = value; }, true);
  const input = dialogue.querySelector("textarea");
  const list = el("div", { className: "lr-terms" });
  const hint = el("p", { role: "status" });
  const entries = () => draft.nodes.flatMap(scene => scene.terms ?? []);
  function refresh() {
    list.replaceChildren(...(node.terms ?? []).map(entry => {
      const definition = field("Définition de « " + entry.term + " »", entry.definition, value => {
        for (const other of entries()) {
          if (termKey(other.term) === termKey(entry.term)) other.definition = value;
        }
      }, true);
      return el("div", {}, definition, button("Retirer de cette scène", () => {
        node.terms = node.terms.filter(other => other !== entry);
        refresh();
      }));
    }));
  }
  refresh();
  const mark = button("Ajouter la sélection au lexique", () => {
    const term = input.value.slice(input.selectionStart, input.selectionEnd).trim();
    if (!term) {
      hint.textContent = "Sélectionnez un mot ou une expression dans le dialogue.";
      input.focus();
      return;
    }
    hint.textContent = "";
    const same = entry => termKey(entry.term) === termKey(term);
    const terms = node.terms ??= [];
    if (!terms.some(same)) {
      terms.push({ term, definition: entries().find(same)?.definition ?? "" });
      refresh();
    }
    list.querySelectorAll("textarea")[terms.findIndex(same)].focus();
  });
  return el("div", { className: "lr-terms" }, dialogue, mark, hint,
    el("small", {}, "Toutes les occurrences de cette scène seront marquées. La définition est commune aux scènes qui utilisent le même terme."), list);
}

function select(label, value, options, edit) {
  const input = el("select", { onchange: event => edit(event.target.value) },
    options.map(([key, text]) => el("option", { value: key }, text)));
  input.value = value;
  return el("label", {}, label, input);
}

function imageField(label, value, edit, presets) {
  const library = presets ? el("select", { "aria-label": "Portraits de Ligne rouge", onchange: event => {
    if (event.target.value) setPath(event.target.value);
  } }, el("option", { value: "" }, "Choisir un portrait de Ligne rouge"),
  [...presets].map(([path, name]) => el("option", { value: path }, name))) : null;
  const input = el("input", { oninput: event => {
    const path = event.target.value.trim();
    if (library) library.value = presets.has(path) ? path : "";
    edit(path);
  } });
  function setPath(path) {
    input.value = path;
    if (library) library.value = presets.has(path) ? path : "";
    edit(path);
  }
  input.value = value ?? "";
  if (library) library.value = dialoguePortrait(value) ?? "";
  const pick = button("Parcourir", () => {
    const picker = new foundry.applications.apps.FilePicker({
      type: "image", current: input.value, classes: ["lr-art-picker"],
      callback: setPath
    });
    void picker.render({ force: true });
  }, { "aria-label": "Parcourir · " + label });
  return el("div", { className: "lr-image-field" }, el("label", {}, label, input), pick, library);
}

// BEGIN EDITOR
export class CampaignEditor {
  constructor(campaign, { contracts = [], save, close, preview, confirm }) {
    this.draft = structuredClone(campaign);
    this.selected = campaign.start;
    Object.assign(this, { contracts, save, close, preview, confirm });
  }

  mount(container) {
    this.container = container;
    this.render();
  }

  transition(choice) {
    const options = [["", "Dialogue"], ["dispatch", "Dispatch libre"], ["random", "Mission aléatoire"]];
    for (const contract of this.contracts) {
      options.push(["mission:" + contract.id, contract.client + " · " + contract.priority + " · " + contract.area]);
    }
    const current = choice.missionId ? "mission:" + choice.missionId : choice.action ?? "";
    if (!options.some(([key]) => key === current)) options.push([current, "Mission introuvable · " + choice.missionId]);
    return select("Transition", current, options, value => {
      choice.action = value.startsWith("mission:") ? "dispatch" : value;
      if (value.startsWith("mission:")) choice.missionId = value.slice(8);
      else delete choice.missionId;
    });
  }

  render() {
    const { draft } = this;
    const node = draft.nodes.find(scene => scene.id === this.selected) ?? draft.nodes[0];
    const targets = draft.nodes.map(scene => [scene.id, (scene.title || scene.id) + " · " + scene.id]);
    this.error = el("p", { className: "lr-error", role: "alert" });
    const importInput = el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async () => {
      try {
        const file = importInput.files[0];
        if (!file) return;
        if (file.size > 2_000_000) throw new Error("Fichier trop volumineux.");
        const incoming = validateCampaign(JSON.parse(await file.text()));
        if (!await this.confirm("Remplacer le brouillon", "Importer « " + incoming.title + " » dans l’éditeur ?")) return;
        this.draft = incoming;
        this.selected = incoming.start;
        this.render();
      } catch (error) { this.error.textContent = error.message; }
    } });
    this.container.replaceChildren(el("div", { className: "lr-editor" },
      el("aside", {},
        el("h2", {}, "Scènes"),
        draft.nodes.map(scene => button(scene.title || scene.id, () => {
          this.selected = scene.id;
          this.render();
        }, { kind: scene.id === node.id ? "lr-selected" : "" })),
        button("+ Ajouter une scène", () => {
          let number = draft.nodes.length + 1;
          while (draft.nodes.some(scene => scene.id === "scene-" + number)) number++;
          this.selected = "scene-" + number;
          draft.nodes.push({ id: this.selected, title: "Nouvelle scène", speaker: "", text: "", choices: [] });
          this.render();
        }, { disabled: draft.nodes.length >= 200 })
      ),
      el("article", {},
        el("div", { className: "lr-pair" },
          field("Titre de la campagne", draft.title, value => { draft.title = value; }),
          select("Scène de départ", draft.start, targets, value => { draft.start = value; })
        ),
        el("div", { className: "lr-pair" }, el("h2", {}, "Scène · " + node.id),
          button("Supprimer cette scène", async () => {
            if (!await this.confirm("Supprimer la scène", "Les choix qui conduisent à cette scène seront supprimés du brouillon.")) return;
            draft.nodes = draft.nodes.filter(scene => scene !== node);
            for (const scene of draft.nodes) scene.choices = scene.choices.filter(choice => choice.next !== node.id);
            if (draft.start === node.id) draft.start = draft.nodes[0].id;
            this.selected = draft.start;
            this.render();
          }, { disabled: draft.nodes.length <= 1 })),
        tutorialOption(node, "novel", "Mode didacticiel pour cette scène"),
        Object.entries(controls).map(([key, label]) => key === "text" ? dialogueField(node, draft)
          : field(label, node[key], value => { node[key] = value; })),
        imageField("Décor de la scène (facultatif)", node.image, value => { node.image = value; }),
        imageField("Portrait du personnage (facultatif)", node.portrait, value => { node.portrait = value; }, portraits),
        select("Entrée du personnage", node.portraitSide ?? "right",
          [["left", "Depuis la gauche"], ["right", "Depuis la droite"]], value => { node.portraitSide = value; }),
        el("h2", {}, "Choix"),
        el("details", {}, el("summary", {}, "Comment utiliser les marqueurs"),
          el("p", {}, "Un marqueur est une mémoire de la partie. Il commence absent. Utilise le même identifiant dans les choix qui doivent se répondre."),
          el("ol", {},
            el("li", {}, "Sur « Ouvrir le canal aux civils », écris civils dans « Poser le marqueur ». Cliquer ce choix rend civils actif."),
            el("li", {}, "Sur un choix ultérieur, écris civils dans « Marqueur requis ». Ce choix ne s’affiche que si civils est actif."),
            el("li", {}, "Écris civils dans « Effacer le marqueur » si le choix doit le désactiver pour les scènes suivantes. Laisse les champs vides pour un choix ordinaire.")),
          el("p", {}, "Dans Transition, choisis un contrat, « Mission aléatoire » pour tirer un seul appel ou « Dispatch libre » pour laisser le joueur choisir. Les scènes de réussite et d’échec définies dans la mission ont priorité sur la destination du choix.")),
        node.choices.map((choice, index) => el("fieldset", {},
          el("legend", {}, "Choix " + (index + 1)),
          field("Texte du choix", choice.label, value => { choice.label = value; }),
          el("div", { className: "lr-pair" },
            select("Destination", choice.next, targets, value => { choice.next = value; }),
            this.transition(choice)),
          el("div", { className: "lr-triple" },
            ...[["require", "Marqueur requis"], ["set", "Poser le marqueur"], ["clear", "Effacer le marqueur"]].map(([key, label]) =>
              field(label, choice[key], value => { choice[key] = value.trim(); }))),
          el("div", { className: "lr-row" },
            button("Monter", () => {
              [node.choices[index - 1], node.choices[index]] = [choice, node.choices[index - 1]];
              this.render();
            }, { disabled: index === 0 }),
            button("Retirer", () => { node.choices.splice(index, 1); this.render(); }))
        )),
        button("+ Ajouter un choix", () => {
          node.choices.push({ label: "", next: node.id });
          this.render();
        }, { disabled: node.choices.length >= 15 }),
        this.error,
        el("div", { className: "lr-row lr-editor-actions" }, importInput,
          button("Enregistrer", () => this.check(data => this.save(data), true), { kind: "lr-primary" }),
          button("Aperçu", () => this.check(data => this.preview(data, node.id))),
          button("Importer JSON", () => importInput.click()),
          button("Exporter JSON", () => this.check(data => {
            foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", "campagne-ligne-rouge.json");
          })),
          button("Fermer l’éditeur", () => this.close()))
      )));
  }

  async check(action, saved = false) {
    try {
      await action(validateCampaign(structuredClone(this.draft)));
      this.error.textContent = saved ? "Campagne enregistrée." : "";
    } catch (error) {
      this.error.textContent = error.message;
    }
  }
}
// END EDITOR

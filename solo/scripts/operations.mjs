import { contractsFor, CONTRACTS, QUARTERS, quarterFor, clientPortrait, difficulty, generatePlan, parsePlan, point, missionRoundLimit, tierSettings } from "./game.mjs";
import { button, element as el, tutorialOption, validImage } from "./editor.mjs";

const tiles = [
  ["#","Mur"],[".","Sol"],["b","Obstacle"],["c","Couvert"],["e","Extraction"],["p","Client"],["h","Hostile"]
];
const cues = ["hémorragie","respiration","choc","fibrillation"];
const clone = data => structuredClone(data);
const id = prefix => prefix + "-" + foundry.utils.randomID(10).toLowerCase();

export { contractsFor };

function contractSettings(library, level) {
  const {applyRandom, ...settings}=tierSettings(library,level);
  return settings;
}

export function newContract(library, missionId, level=1) {
  return {...clone(CONTRACTS[0]), ...contractSettings(library,level),
    id:missionId, client:"Nouveau client", portrait:"", details:"", planId:""};
}

export function dispatchContracts(library, missionId) {
  const contracts = contractsFor(library);
  const mission = contracts.find(item => item.id === missionId);
  return mission ? [mission] : contracts;
}

export function assignPlan(contract,library) {
  const selected = library.plans?.find(plan=>plan.id===contract.planId);
  const snapshot = clone(contract);
  if (selected) snapshot.plan=clone(selected.rows);
  if (selected?.tutorials?.tactical) snapshot.tutorials = {...snapshot.tutorials, tactical:true};
  return snapshot;
}

const group=(label,input)=>el("label",{},label,input);
function field(label, value, set, options={}) {
  const input=el("input",{...options,oninput:event=>set(event.target.value)});
  input.value=value??"";
  return group(label,input);
}
function choice(label,value,options,set) {
  const input=el("select",{onchange:event=>set(event.target.value)},options.map(([key,text])=>el("option",{value:key},text)));
  input.value=value??"";
  return group(label,input);
}
const options=(items,key="name")=>items.map(item=>[item.id,item[key]]);
function planRows(plan) {
  const cells=plan.cells.slice();
  cells[plan.exit]="e"; cells[plan.client]="p";
  plan.spawns.forEach(pos=>{cells[pos]="h";});
  return Array.from({length:plan.height},(_,y)=>cells.slice(y*plan.width,(y+1)*plan.width).join(""));
}

// BEGIN EDITOR
export class OperationEditor {
  constructor(library,campaign,save,confirm,openRandom) {
    this.openRandom=openRandom;
    this.library=clone(library);
    this.campaign=campaign;
    this.save=save;
    this.confirm=confirm;
    this.tool=".";
    this.level=null;
    this.contract=null;
  }

  mount(host,stage) {
    this.host=host;
    this.stage=stage;
    this.render();
  }

  render() {
    this.notice=el("p",{className:"lr-muted",role:"status"});
    this.host.replaceChildren(this.stage==="levels"?this.levels():this.missions());
  }

  async commit(update) {
    if(this.saving)return;
    this.saving=true;
    try{
      const data=clone(this.library);
      update(data);
      await this.save(data);
      this.library=data;
      this.render();
      this.notice.textContent="Enregistré.";
    }catch(error){this.notice.textContent=error.message;}
    finally{this.saving=false;}
  }

  missions() {
    const list=contractsFor(this.library);
    const editingDefaults=!!this.defaultsLevel;
    const contract=editingDefaults
      ? (this.drafts[this.defaultsLevel] ??= tierSettings(this.library,this.defaultsLevel))
      : (this.contract ??= clone(list[0]));
    const tiers=CONTRACTS.map(({priority},i)=>[String(i+1),priority]);
    const nodes=[["","Retour prévu par le dialogue"],...options(this.campaign.nodes,"title")];
    const plans=this.library.plans??[];
    return el("div",{className:"lr-wrap lr-mission-edit"},
      el("h1",{},editingDefaults?"Paramètres par défaut des missions":"Créateur de missions"),
      el("article",{className:"lr-card"},
        editingDefaults ? el("div",{},
          choice("Type de contrat",String(this.defaultsLevel),tiers,value=>{
            this.defaultsLevel=Number(value);this.render();
          }),
          el("p",{},"Enregistre chaque type séparément. Ces réglages s’appliquent aux nouveaux contrats de ce type."),
          el("label",{className:"lr-guide-option"},el("input",{type:"checkbox",checked:contract.applyRandom,
            onchange:event=>{contract.applyRandom=event.target.checked;}}),
            "Appliquer aussi aux missions aléatoires de type "+contract.priority))
        : [
        choice("Contrat",contract.id,[...options(list,"client"),...(list.some(item=>item.id===contract.id)?[]:[[contract.id,contract.client]])],value=>{
          this.contract=clone(list.find(item=>item.id===value));this.render();
        }),
        button("Mission aléatoire",this.openRandom),
        button("Paramètres par défaut",()=>{
          this.defaultsLevel=difficulty(contract);
          this.drafts={};
          this.render();
        })],
        el("fieldset",{},el("legend",{},"Mode didacticiel par phase"),
          el("div",{className:"lr-row"},Object.entries({dispatch:"Dispatch",flight:"Préparation",tactical:"Tactique",care:"Soins",report:"Débriefing"})
            .map(([stage,label])=>tutorialOption(contract,stage,label)))),
        editingDefaults ? null : button("Créer un contrat",()=>{
          this.contract=newContract(this.library,id("mission"));
          this.render();
        }),
        el("div",{className:"lr-pair"},
          editingDefaults ? null : [
          field("Nom du client",contract.client,value=>{contract.client=value;}),
          field("Consignes",contract.details,value=>{contract.details=value;}),
          field("Portrait du client · chemin Data",contract.clientImage || clientPortrait(contract),value=>{contract.clientImage=value;contract.portrait="";}),
          choice("Quartier",contract.area,QUARTERS.map(({area})=>[area,area]),value=>{
            Object.assign(contract,quarterFor(value));
          })],
          editingDefaults ? null : choice("Type de contrat (charge les paramètres par défaut)",String(difficulty(contract)),tiers,value=>{
            Object.assign(contract,contractSettings(this.library,Number(value)));
            this.render();
          }),
          field("Nombre d’hostiles",contract.threats,value=>{contract.threats=Number(value);},{type:"number",min:1,max:8}),
          field("Prime en €$",contract.reward,value=>{contract.reward=Number(value);},{type:"number",min:0,max:50000}),
          field("Tours avant la mort du client (vide = selon priorité)", contract.roundLimit ?? "", value => {
            if (value) contract.roundLimit = Number(value);
            else delete contract.roundLimit;
          }, { type: "number", min: 1, max: 90, placeholder: String(missionRoundLimit({difficulty:difficulty(contract)})) }),
          editingDefaults ? null : choice("Plan d’exploration",contract.planId,[["","Génération procédurale"],...options(plans)],value=>{contract.planId=value;}),
          choice("Scène après réussite",contract.successNode,nodes,value=>{contract.successNode=value;}),
          choice("Scène après échec",contract.failureNode,nodes,value=>{contract.failureNode=value;}),
          field("Alertes médicales séparées par une virgule",contract.triage.join(", "),value=>{
            contract.triage=value.split(",").map(key=>key.trim().toLowerCase()).filter(Boolean);
          })
        ),
        el("p",{className:"lr-muted"},"Alertes disponibles · hémorragie, respiration, choc, fibrillation. Les scènes choisies s’ouvrent avec « Reprendre le récit », après le débriefing."),
        el("div",{className:"lr-row"},
          button(editingDefaults?"Enregistrer · "+contract.priority:"Enregistrer le contrat",()=>this.commit(data=>{
            if(!editingDefaults && !contract.client.trim())throw Error("Renseigne le nom du client.");
            if(!validImage(contract.clientImage))throw Error("Le portrait doit être un chemin d’image relatif à Data.");
            if(!Number.isInteger(contract.threats) || contract.threats<1 || contract.threats>8 ||
                !Number.isInteger(contract.reward) || contract.reward<0 || contract.reward>50000)throw Error("Vérifie les hostiles et la prime.");
            if (contract.roundLimit != null && (!Number.isInteger(contract.roundLimit) || contract.roundLimit < 1 || contract.roundLimit > 90)) {
              throw Error("Fixe une réserve de 1 à 90 tours.");
            }
            if(contract.triage.length<1 || contract.triage.length>8 || contract.triage.some(key=>!cues.includes(key)))throw Error("Choisis 1 à 8 alertes médicales valides.");
            if([contract.successNode,contract.failureNode].some(node=>node && !nodes.some(([key])=>key===node)))throw Error("Une scène de récit est introuvable.");
            if(editingDefaults){
              data.defaultsByTier ??= {};
              data.defaultsByTier[contract.priority]=clone({...contract,roundLimit:contract.roundLimit??null});
              return;
            }
            if(contract.planId && !plans.some(plan=>plan.id===contract.planId))throw Error("Ce plan n’est plus disponible.");
            const saved = clone(contract);
            delete saved.turnSeconds;
            delete saved.title;
            data.contracts = [...(data.contracts ?? []).filter(item => item.id !== saved.id), saved];
          }),{kind:"lr-primary"}),
          editingDefaults ? [
            button("Rétablir les valeurs d’origine · "+contract.priority,()=>{
              this.drafts[this.defaultsLevel]=tierSettings({},this.defaultsLevel);
              this.render();
              this.notice.textContent="Enregistre pour confirmer la réinitialisation.";
            }),
            button("Retour aux contrats",()=>{this.defaultsLevel=null;this.render();})
          ] : (this.library.contracts??[]).some(item=>item.id===contract.id) ? button("Retirer la personnalisation",async()=>{
            if(!await this.confirm("Retirer le contrat","Ce contrat personnalisé sera retiré du dispatch."))return;
            await this.commit(data=>{data.contracts=data.contracts.filter(item=>item.id!==contract.id);this.contract=null;});
          }):null
        ),this.notice
      ));
  }

  levels() {
    const plans=this.library.plans??[];
    const plan=this.level ??= {id:id("plan"),name:"Nouveau plan",rows:planRows(generatePlan(1,Date.now()))};
    const palette=tiles.map(([key,label])=>button(label,()=>{
      this.tool=key;
      for(const entry of palette)entry.setAttribute("aria-pressed",String(entry.dataset.tile===key));
    },{ "aria-pressed":String(key===this.tool),"data-tile":key }));
    const cells=[...plan.rows.join("")], width=plan.rows[0].length;
    const paint=(pos,target)=>{
      if("ep".includes(this.tool)){
        const old=cells.indexOf(this.tool);
        if(old>=0 && old!==pos){
          cells[old]=".";
          target.parentElement.children[old].dataset.tile=".";
          target.parentElement.children[old].setAttribute("aria-label","Sol");
        }
      }
      cells[pos]=this.tool;
      target.dataset.tile=this.tool;
      target.setAttribute("aria-label",tiles.find(([symbol])=>symbol===this.tool)[1]);
      plan.rows=Array.from({length:plan.rows.length},(_,y)=>cells.slice(y*width,(y+1)*width).join(""));
    };
    return el("div",{className:"lr-wrap lr-level-edit"},
      el("h1",{},"Éditeur de niveaux"),
      el("article",{className:"lr-card"},
        el("div",{className:"lr-pair"},
          choice("Plan",plan.id,[...options(plans),...(plans.some(item=>item.id===plan.id)?[]:[[plan.id,"Nouveau plan"]])],value=>{
            this.level=clone(plans.find(item=>item.id===value));this.render();
          }),
          field("Nom du plan",plan.name,value=>{plan.name=value;})
        ),
        el("div",{className:"lr-row"},
          button("Mission aléatoire",this.openRandom),
          button("Nouveau plan",()=>{this.level=null;this.render();}),
          button("Générer un brouillon",()=>{
            this.level.rows=planRows(generatePlan(this.planTier??1,Date.now()));
            this.render();
          }),
          choice("Taille du brouillon",String(this.planTier??1),[["1","Petit"],["2","Moyen"],["3","Grand"]],value=>{this.planTier=Number(value);})
        ),
        tutorialOption(plan,"tactical","Mode didacticiel tactique pour toutes les missions sur ce plan"),
        el("div",{className:"lr-row lr-level-palette"},palette),
        el("div",{className:"lr-level-scroll"},el("div",{className:"lr-level-grid",style:"--cols:"+width},cells.map((tile,pos)=>{
          const cell=button("",event=>paint(pos,event.currentTarget),{"data-tile":tile,
            "aria-label":tiles.find(([symbol])=>symbol===tile)[1],
            title: (point(pos,{width}).x+1)+" × "+(point(pos,{width}).y+1)});
          cell.addEventListener("pointerenter",event=>{if(event.buttons===1)paint(pos,cell);});
          return cell;
        }))),
        el("p",{className:"lr-muted"},"Peins le plan avec la palette. Place une extraction, un client et des points hostiles si tu veux fixer leur position. Les passages doivent rester reliés."),
        el("div",{className:"lr-row"},
          button("Enregistrer le plan",()=>this.commit(data=>{
            if(!plan.name.trim())throw Error("Donne un nom au plan.");
            parsePlan(plan.rows);
            data.plans=[...(data.plans??[]).filter(item=>item.id!==plan.id),clone(plan)];
          }),{kind:"lr-primary"}),
          plans.some(item=>item.id===plan.id)?button("Supprimer le plan",async()=>{
            if(this.library.contracts?.some(contract=>contract.planId===plan.id)){this.notice.textContent="Ce plan est utilisé par un contrat.";return;}
            if(!await this.confirm("Supprimer le plan","Ce plan ne sera plus disponible dans le créateur de missions."))return;
            await this.commit(data=>{data.plans=data.plans.filter(item=>item.id!==plan.id);this.level=null;});
          }):null
        ),this.notice
      ));
  }
}
// END EDITOR

import { element as el, button } from "./editor.mjs";
import { humanityOf, CREW, crewPortrait } from "./game.mjs";
import { crewEquipment } from "./cpr.mjs";
import { offers, buyers, legacyReserve, changeKit, stock, worn, loadout, conflicts, effects } from "./armory.mjs";

const money = n=>n.toLocaleString("fr-FR")+" €$";
const line = (...parts)=>parts.filter(Boolean).join(" · ");
const note = text=>el("p",{className:"lr-muted"},text);
const benefits = bonus=>line(...Object.entries(bonus).map(([k,v])=>"+"+v+" "+(k==="vision"&&v===1?"case de vision":effects[k])));
const modes={Smart:"+1 au tir",Power:"+5 dégâts sur critique",Tech:"50 % des PA ignorés en tir visé"};
function summary(r) {
  if(r.gun) return line(r.damage+" dégâts","cadence "+r.rof);
  if(r.head||r.body) return line(r.head&&r.head+" PA tête",r.body&&r.body+" PA corps",r.penalty&&"−"+r.penalty+" RÉF, DEX et MOUV");
  return benefits(r.bonus) || r.slot;
}
function comparison(r,kit,base,unit) {
  const weapon=kit.gun??base.gun;
  if(r.gun) return line("Arme actuelle",weapon.name,weapon.damage,"cadence "+weapon.rof);
  if(r.body||r.head) return line("Protection actuelle",(kit.body?.body??base.sp)+" PA corps",(kit.head?.head??0)+" PA tête");
  const key=Object.keys(r.bonus)[0];
  if(!key) return "";
  const current=kit.bonus[key]??0;
  if(current>=r.bonus[key]) return "Bonus déjà couvert par la dotation. Les bonus identiques ne se cumulent pas.";
  const start=key==="move"?base.move-kit.penalty:key==="vision"?unit.vision??7:0;
  return (key==="vision"?"Vision":effects[key])+" · "+(start+current)+" → "+(start+r.bonus[key]);
}

export function armoryView(app) {
  const {run,shop:s}=app;
  const unit=CREW.find(u=>u.id===s.agent), id=unit.id, base=crewEquipment(id), kit=loadout(run,id), items=worn(run,id);
  const title=el("div",{className:"lr-arm-title"},button("← Dispatch",()=>{app.shop=null;app.render();}),
    el("h2",{},"Armurerie"),el("strong",{},money(run.credits)));
  const agents=el("nav",{className:"lr-arm-team","aria-label":"Attribution"},CREW.filter(u=>humanityOf(run,u.id)>0).map(u=>
    button(el("span",{},el("img",{src:foundry.utils.getRoute(crewPortrait(u.id)),alt:""}),
      el("span",{},el("strong",{},u.name),el("small",{},u.role))),
    ()=>{app.shop={agent:u.id};app.render();},{kind:u.id===id?"lr-selected":"","aria-pressed":String(u.id===id)})));
  const list=el("div",{className:"lr-arm-list"}), detail=el("article",{className:"lr-arm-detail"});
  const rows=offers(id), previous=legacyReserve(run,id);
  function act(r,action) {
    s.scroll=list.scrollTop;
    return app.transaction(()=>changeKit(app.run,id,r.id,action));
  }
  function show(r) {
    s.selected=r.id;
    for(const node of list.children) node.classList.toggle("lr-selected",node.dataset.key===r.id);
    const owned=items.includes(r), left=stock(run,r), replacing=items.filter(x=>x!==r&&conflicts(x,r));
    const users=CREW.filter(u=>humanityOf(run,u.id)>0 && buyers(r).includes(u.id)).map(u=>u.name);
    const key=Object.keys(r.bonus)[0];
    const redundant=key && kit.bonus[key]>=r.bonus[key];
    detail.replaceChildren(
      el("small",{},users.length===6?"Dotation commune":users.length?users.join(" · "):"Ancienne dotation"),
      el("h2",{},r.name),el("h3",{},"En extraction"),el("p",{},summary(r)));
    if(r.gun) detail.append(note(line("Chargeur de "+r.mag,r.cost>1&&r.cost+" balles par tir",modes[r.mode],
      r.aimedDamage&&r.aimedDamage+" en tir visé")));
    if(!owned) {
      detail.append(note(comparison(r,kit,base,unit)));
      if(replacing.length) detail.append(note("Retour en réserve · "+replacing.map(x=>x.name).join(", ")));
    }
    if(owned) detail.append(button("Remettre en réserve",()=>act(r,"remove")));
    else if(left>0) detail.append(button("Attribuer à "+unit.name,()=>act(r,"equip"),{kind:"lr-primary",disabled:!!redundant}));
    else {
      const missing=r.price-run.credits;
      detail.append(button("Acheter pour "+unit.name+" · "+money(r.price),()=>act(r,"buy"),{kind:"lr-primary",disabled:missing>0||!!redundant}));
      if(missing>0) detail.append(note("Il manque "+money(missing)+"."));
    }
    detail.append(el("small",{},line(r.cemk?"Edgerunners Mission Kit":"Cyberpunk RED","p. "+r.page)));
    detail.scrollTop=0;
  }
  for(const r of rows) {
    if(r===rows[0] || r===rows.find(x=>buyers(x).length===6))
      list.append(el("h3",{},r===rows[0]?unit.role:"Équipe"));
    list.append(button(el("span",{},el("strong",{},r.name),
      el("small",{},line(items.includes(r)?"Attribué":stock(run,r)?"En réserve":money(r.price),summary(r)))),
      ()=>show(r),{"data-key":r.id}));
  }
  const locker=el("aside",{className:"lr-arm-locker"},el("h2",{},unit.name+" · "+unit.role),
    note(kit.gun?.name??base.weapon),
    el("p",{},line("Corps "+(kit.body?.body??base.sp)+" PA","Tête "+(kit.head?.head??0)+" PA")),
    el("p",{},line("MOUV "+Math.max(1,base.move-kit.penalty+(kit.bonus.move??0)),"Vision "+((unit.vision??7)+(kit.bonus.vision??0)))),
    el("p",{},benefits(Object.fromEntries(Object.entries(kit.bonus).filter(([k])=>!["move","vision"].includes(k))))),
    el("h3",{},"Dotation"),items.length?items.map(r=>button(r.name,()=>show(r))):note("Équipement de service"),
    previous.length?el("details",{},el("summary",{},"Ancienne réserve · "+previous.length),previous.map(r=>button(r.name,()=>show(r)))):null);
  show([...rows,...items,...previous].find(r=>r.id===s.selected)??rows[0]);
  requestAnimationFrame(()=>{list.scrollTop=s.scroll??0;});
  return el("div",{className:"lr-arm"},title,agents,el("div",{className:"lr-arm-grid"},list,detail,locker));
}

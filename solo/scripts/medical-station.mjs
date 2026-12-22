import { element as el, button } from "./editor.mjs";

export const instruments = [
  { key: "hémorragie", name: "Hémostase", cue: "Débit critique", color: "#ff796f",
    action: "Injecter", guide: "Superpose les anneaux sur la fuite", tool: "Injecteur", icon: "M20 6h24M32 6v11M16 17h32M22 17v27l10 8 10-8V17M32 52v10M22 28h20M22 34h8M22 40h8" },
  { key: "respiration", name: "Ventilation", cue: "Oxygénation basse", color: "#65e4ff",
    action: "Insuffler", guide: "Aligne les poumons sur le contour vert", tool: "Masque O₂", icon: "M23 14Q32 0 41 14L55 43Q56 56 32 56T9 43ZM16 28H4v15h5M48 28h12v15h-5M23 39a9 9 0 1 0 18 0a9 9 0 1 0-18 0M32 48v15" },
  { key: "choc", name: "Perfusion", cue: "Pression instable", color: "#ffca71",
    action: "Activer la pompe", guide: "Vise le segment vert de la courbe", tool: "Pompe IV", icon: "M26 10V4h12v6M15 10h34v30l-9 7H24l-9-7ZM15 25h34M20 31h9M20 37h6M28 47v7h8v-7M32 54q0 8 9 8t9-8" },
  { key: "fibrillation", name: "Défibrillateur", cue: "Fibrillation", color: "#f6ef69",
    action: "Décharger", guide: "Synchronise la décharge avec le pic vert", tool: "DAE",
    icon: "M32 57Q2 36 4 20T32 13Q56 -3 60 20T32 57ZM5 32H21L28 21 35 43 41 32H59" }
];

// Only fixed drawing data goes through the SVG parser. Client data stays in text nodes.
function drawing(viewBox, paths) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = paths;
  return svg;
}

function scan(active) {
  const half = `<path fill="currentColor" fill-opacity=".09" d="M100 8Q78 8 82 35L90 49V59L60 71Q49 75 47 103L40 137 24 193 18 207 21 222 29 218 35 196Q54 166 57 141L68 108 73 148Q60 179 69 222L76 270Q70 284 82 348L72 365Q71 372 94 368L94 340 96 277 100 199"/>
    <path d="M98 73L70 79 56 94 51 130M49 138L31 192M100 167L78 155 73 183 94 197M80 190L86 261M85 270L87 279M85 287L88 341"/>
    <path fill="currentColor" fill-opacity=".18" d="M94 81Q74 85 75 123Q75 134 94 122Z"/>
    ${Array.from({length:7},(_,i)=>`<path opacity=".6" d="M100 ${87+i*7}q-25 -14 -29 4"/>`).join("")}`;
  return drawing("0 0 200 380", `
    <g fill="none" stroke="currentColor">
      ${half}<g transform="translate(200 0) scale(-1 1)">${half}</g>
      <path stroke-width="3" stroke-dasharray="4 2" d="M100 49V174"/>
      <path d="M84 26Q100 36 116 26M91 41H109M100 65V83L87 95M100 83L113 95"/>
      <path opacity=".5" stroke-dasharray="3 4" d="M0 104H200M0 164H200M0 272H200"/>
      ${instruments.map(({key,color},i)=>{
        if (i === 3) return active === key ? `<g stroke="${color}" stroke-width="2" fill="#ffee5244"><rect x="71" y="77" width="17" height="22" rx="4"/><rect x="114" y="110" width="17" height="22" rx="4"/><path fill="none" stroke-dasharray="3 3" d="M80 77Q2 42 5 152M123 132Q150 185 195 140"/></g>` : "";
        const [x,y] = [[80,190],[113,94],[103,116]][i];
        return `<g transform="translate(${x} ${y})" stroke="${color}" opacity="${active===key?1:.36}">
          <circle r="4" fill="${color}"/><circle r="10"/>
          ${active===key?'<circle r="19" stroke-width="2"/><path d="M-50 0H-15M15 0H50M0-30V-15M0 15V30"/>':""}
        </g>`;
      }).join("")}
    </g>`);
}

// The SVG and scoring use the same normalized clock, including reverse passes.
function monitor(device, timing, trigger) {
  const {left, right} = timing;
  const mid = (left+right)/2;
  const green = "#65ffb0";
  let art, animate;
  if (device.key === "hémorragie") {
    const radius = p => 74-62*p;
    art = `<g stroke="#ff5c68" fill="none" stroke-linecap="round">
      <path stroke-width="14" opacity=".23" d="M0 125Q90 126 180 80T360 31"/>
      <path stroke-width="4" d="M0 125Q90 126 180 80T360 31M87 113Q90 60 42 13M91 85L145 10M250 49Q255 120 342 140M276 106L327 85"/>
      <path stroke-width="2" d="M65 42L10 51M291 117L286 154M125 105L83 157"/>
      <circle cx="180" cy="80" r="${radius(mid)}" stroke="${green}" stroke-width="${radius(left)-radius(right)}" opacity=".7"/>
      <circle class="target" cx="180" cy="80" stroke="white" stroke-width="2"/>
      <circle class="leak" cx="180" cy="80" fill="#ff485b"/></g>`;
    animate = (svg,p) => {
      svg.querySelector(".target").setAttribute("r",radius(p));
      svg.querySelector(".leak").setAttribute("r",6+3*Math.sin(p*16));
    };
  } else if (device.key === "respiration") {
    const lungs = [1,-1].map(side=>`<g transform="scale(${side} 1)">
      <path d="M13 -43C40 -80 105 13 96 53Q94 77 22 53Q8 49 9 23Z"/>
      <path d="M0 -18L45 13 71 42M45 13L46 -12M33 5L24 36M60 30L80 25"/></g>`).join("");
    const scale = p => .5+.58*p;
    art = `<path stroke="#68eaff" stroke-width="6" d="M180 9V80"/>
      <g transform="translate(180 79)" fill="none" stroke-width="2">
        ${[left,right].map(p=>`<g stroke="${green}" stroke-dasharray="5 3" transform="scale(${scale(p)})">${lungs}</g>`).join("")}
        <g class="target" fill="#46dafa33" stroke="#90ebff">${lungs}</g></g>`;
    animate = (svg,p) => svg.querySelector(".target").setAttribute("transform","scale("+scale(p)+")");
  } else {
    const dae = device.key === "fibrillation";
    const x = p => 12+336*p;
    const y = p => {
      const t = p-mid;
      const peak = (offset,width) => Math.exp(-(((t-offset)/width)**2));
      return dae ? 91+16*peak(-.04,.02)-65*peak(0,.018)+34*peak(.034,.017)-20*peak(.16,.06)
        : 119-85*peak(0,.14)-29*peak(.22,.08)+5*Math.sin(t*23);
    };
    const curve = (a,b) => Array.from({length:201},(_,i)=>{
      const p = a+(b-a)*i/200;
      return x(p).toFixed(2)+","+y(p).toFixed(2);
    }).join(" ");
    art = `<rect x="${x(left)}" width="${x(right)-x(left)}" height="138" fill="#54ff9420"/>
      <polyline points="${curve(0,1)}" fill="none" stroke="currentColor" stroke-width="2"/>
      <polyline points="${curve(left,right)}" fill="none" stroke="${green}" stroke-width="5"/>
      <circle class="target" r="7" stroke="#071a23" stroke-width="2" fill="white"/>
      ${dae ? '<path class="charge" stroke="currentColor" stroke-width="9" stroke-dasharray="10 4" d="M12 149H348"/>' : ""}`;
    animate = (svg,p) => {
      svg.querySelector(".target").setAttribute("transform",`translate(${x(p)} ${y(p)})`);
      if (dae) svg.querySelector(".charge").style.clipPath = `inset(0 ${100*(1-Math.min(1,p/Math.max(.001,left)))}% 0 0)`;
    };
  }
  const svg = drawing("0 0 360 160",art);
  const state = el("small",{});
  const panel = button([svg,state,device.action+"  [Espace]"],trigger,
    {kind:"lr-biosignal",style:"--signal:"+device.color});
  panel.updateSignal = p => {
    animate(svg,p);
    const ready = p>=left && p<=right;
    panel.classList.toggle("is-ready",ready);
    const label = ready ? "● MAINTENANT" : device.key==="fibrillation" && p<left ? "CHARGE EN COURS" : "SYNCHRONISATION";
    if (state.textContent!==label) state.textContent=label;
  };
  panel.updateSignal(0);
  return panel;
}

const seconds = ms => (Math.max(0,ms)/1000).toFixed(2).replace(".",",")+" s";

export function updateStation(root, position, remaining) {
  if (position != null) {
    root.querySelector(".lr-biosignal")?.updateSignal(position);
  } else {
    const clock = root.querySelector(".lr-med-clock");
    if (clock) clock.textContent = seconds(remaining);
  }
}

function scope(integrity, alarm) {
  const beat = "h18q4 -8 8 0h6l4 6 5 -34 5 45 4 -17h6q8 -14 16 0h8";
  return el("div",{className:"lr-scope"},
    el("div",{}, "INTÉGRITÉ VITALE",el("strong",{},integrity+" %")),
    drawing("0 0 320 60", `<path fill="none" stroke="${alarm || integrity<30 ? "#ff796f":"#68f6bc"}" stroke-width="2" d="M0 33${beat.repeat(5)}"/>`));
}

export function medicalStation({care, contract, pulse, simulation, settings, arm, pick, trigger, options}) {
  const alert = pulse?.mode === "alert";
  const timing = pulse?.mode === "timing";
  const fault = (alert || timing) && instruments.find(item => item.key === contract.triage[care.step]);
  const selected = instruments.find(item => item.key === pulse?.intervention);
  const title = timing ? selected.name : alert ? fault.cue : pulse ? "Analyse en cours…" : care.message ? care.message.split(" · ")[0] : "Moniteur en veille";
  const prompt = timing ? selected.guide + (settings.bounce ? "" : " · passage unique")
    : alert ? "Active le module correspondant" : pulse ? "Attends le signal du moniteur"
    : care.message ? "Intégrité vitale · "+care.message.split(" · ")[1] : (settings.automatic ? "Impulsion automatique après sélection" : "Choisis un module à l’alerte, puis synchronise le geste");
  return el("section",{className:"lr-med"+(care.integrity<30?" is-critical":"")},
    el("div",{className:"lr-med-head"},
      el("div",{},el("small",{}, simulation ? "SIMULATION  /  SANS SAUVEGARDE" : "TRAUMA TEAM  /  NAVI  •  TRANSIT MÉDICAL"),
        el("h2",{},contract.client)),
      el("small",{},"SÉQUENCE  "+(care.step+1)+" / "+contract.triage.length),
      options && (simulation || !pulse) ? button(simulation ? "Retour aux paramètres" : "Paramètres des soins",options) : null),
    el("div",{className:"lr-med-grid"},
      el("div",{className:"lr-scan"},el("small",{},"SCAN  /  CLIENT"),scan(fault?.key)),
      el("div",{className:"lr-console"},
        scope(care.integrity, fault),
        el("div",{className:"lr-med-status",role:"status",style:fault?"color:"+(selected ?? fault).color:null},
          el("strong",{},title), el("p",{},prompt)),
        timing ? monitor(selected,pulse.timing,trigger)
        : alert ? el("strong",{className:"lr-med-clock"},settings.unlimited ? "Temps libre" : seconds(pulse.reaction))
        : pulse ? el("small",{},"●  CAPTEURS CONNECTÉS")
        : button(simulation ? "Rejouer le test" : care.step ? "Attendre la prochaine alerte" : "Armer le moniteur",arm,{kind:"lr-primary"})),
      el("div",{className:"lr-rack"},el("small",{},"MODULES DE SOINS"),
        instruments.map(({key,name,tool,color,icon},i)=>{
          const active = timing ? selected.key===key : alert && settings.assist && fault.key===key;
          return button([drawing("0 0 64 66",`<path d="${icon}" fill="none" stroke="currentColor" stroke-width="2.5"/>`),
            el("span",{},el("strong",{},name),tool,el("small",{},active ? timing ? "ENGAGÉ" : "✓ CONSEILLÉ" : alert ? "ACTIVER" : "VEILLE")),
            el("kbd",{},String(i+1))],()=>pick(key),{kind:"lr-device"+(active?" is-active":""),style:"--device:"+color,disabled:!alert});
        }))));
}

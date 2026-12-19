const modes = {
  Power: "Blessure critique +5 dégâts. Ricochet à −4 si la trajectoire est libre, ou pénalité de visée seule.",
  Tech: "Optique à travers les couverts fins. Sacrifier le déplacement charge le tir pour 20 tours au plus. Cadence 1, traverse le couvert fin et ignore la moitié des PA.",
  Smart: "Connexion personnelle ou prise sous-cutanée requise. +1 au tir et accès aux munitions Smart améliorées."
};
const guns = [
  ["Arasaka HJKE-11 Yukimura",500,"smg",3,1,30,"medPistol","Smart",3,"Tir groupé. Avec moins de trois balles, dégâts réduits à 2d6."],
  ["Arasaka HJSH-18 Masamune",500,"assaultRifle",5,1,24,"rifle","Power",3,"Avec moins de trois balles, vide le chargeur pour 4d6."],
  ["Arasaka TKI-20 Shingen",1000,"smg",3,1,30,"heavyPistol","Smart",3,"Tir automatique ×4. Avec moins de trois balles, dégâts réduits à 2d6."],
  ["Budget Arms Carnage",100,"shotgun",5,1,5,"shotgunSlug","Power",1,"Mauvaise qualité. Sur un 1 naturel, une action pour désenrayer après le tir."],
  ["Constitutional Arms Unity",500,"heavyPistol",3,2,12,"heavyPistol","Power",1,"Un tir visé inflige 4d6."],
  ["Kang Tao L-69 Zhuo",1000,"shotgun",4,1,32,"shotgunShell","Smart",8,"Chevrotine uniquement. Huit cartouches nécessaires par attaque de zone."],
  ["Militech Crusher (207X)",1000,"vHeavyPistol",3,1,12,"shotgunShell","Power",1,"Chevrotine uniquement. Tir de zone à une main."],
  ["Militech M-10AF Lexington",1000,"heavyPistol",3,2,21,"heavyPistol","Power",1,"Grande autonomie pour les tirs de protection."],
  ["Militech M-76e Omaha",500,"heavyPistol",3,2,9,"heavyPistol","Tech",1,"Chargé, conserve la cadence 2 et la charge jusqu’à la fin du tour de tir. Jusqu’à trois balles par attaque."],
  ["Rostović DB-2 Satara",500,"shotgun",5,1,2,"shotgunSlug","Tech",1,"Deux canons chargeables séparément, y compris avec des munitions spéciales."],
  ["Techtronika RT-46 Burya",1000,"vHeavyPistol",4,1,4,"vHeavyPistol","Tech",1,"Charge sans sacrifier le déplacement. Risque de fracture sans cyberbras ou renfort musculosquelettique."],
  ["Techtronika SPT32 Grad",500,"sniperRifle",5,1,4,"rifle","Power",1,"Excellente qualité, accepte les munitions spéciales. Une action pour réarmer après chaque tir."],
  ["Tsunami Arms Nekomata",1000,"sniperRifle",5,1,4,"rifle","Tech",1,"Chargé, localise et touche aussi les cibles derrière les couverts épais."]
];
const implants = [
  ["Berserk Implant","Implant Berserk",1000,2,"clinic","Une action pour ignorer les malus de blessures graves et mortelles durant 20 tours. Jets de sauvegarde contre la mort maintenus. Recharge 1 h."],
  ["David’s Experimental Sandevistan","Sandevistan expérimental de David",250000,4,"hospital","Passe en tête d’initiative. À son tour, déplacement ou action supplémentaire. −2d6 Humanité par activation, risque de cyberpsychose et dégâts directs. Accélérateur unique."],
  ["Ex-Disk","Ex-Disk",1000,1,"hospital","Nécessite le port de cyberconsole. Ajoute un emplacement matériel. Deux disques donnent une action NET supplémentaire par tour en connexion physique."],
  ["Gorilla Arm","Bras de gorille",1000,4,"hospital","Arme lourde excellente. COR 11 pour manier une arme. Par paire, force aussi les portes, déplace les couverts lourds et facilite projections et étranglements."],
  ["Mantis Blade","Lame mante",500,4,"hospital","Arme lourde excellente escamotable sans action, occupe la main. Deux lames déployées annulent le malus d’escalade."],
  ["Monowire","Monocâble",1000,2,"clinic","Arme lourde dissimulée à une main, portée 6 m. Choix entre deux résultats en cas de blessure critique."],
  ["Neuroport","Neuroport",1000,2,"hospital","Interface neurale à cinq emplacements, liaison personnelle, affichage tête haute, holophone, suivi vital et deux ports de puces. Expose au piratage rapide."],
  ["Neuroport Cyberdeck Port","Port de cyberconsole",100,1,"hospital","Neuroport requis. Une action pour changer de console. Portée 20 m en architecture NET et 50 m vers un Neuroport, hors obstacles."],
  ["Projectile Launch System","Système de lancement de projectiles",1000,4,"clinic","Lanceur dissimulé à un coup, grenade ou roquette. Déploiement gratuit, main occupée. Seule la conversion Smart est compatible."],
  ["Self-ICE","Glace personnelle",500,1,"hospital","Ajoute une barrière au Neuroport. Jusqu’à trois installations pour une difficulté de 6, 8 puis 10 sur chaque barrière."]
];
const smart = "Arme Smart uniquement. Ignore l’obscurité, le brouillard et la fumée. Échec de 5 ou moins, seconde tentative à 1d10 + 14 avec les mêmes pénalités.";
export default [
  ...guns.map(([name,price,type,dice,rof,mag,ammo,mode,cost,note],i)=>({
    name,en:name,price,type,damage:dice+"d6",rof,mag,ammo,mode,cost,key:"weapons",page:i===0?31:i<8?32:i<12?33:34,
    desc:note+" "+modes[mode],quality:i===11?"excellent":i===3?"poor":"standard",hands:[1,2,3,5,9,11,12].includes(i)?2:1,
    hidden:[0,4,7,8].includes(i),skill:["shotgun","assaultRifle","sniperRifle"].includes(type)?"Shoulder Arms":"Handgun"
  })),
  ...implants.map(([en,name,price,dice,install,desc],i)=>({
    en,name,price,install,desc,key:"cyberware",page:i<2?34:i<7?35:36,loss:dice+"d6",
    type:[3,4,5,8].includes(i)?"cyberArm":"neuralWare",slots:[1,3,4,8].includes(i)?2:1,base:i===6
  })),
  ...Object.entries(modes).map(([mode,text])=>({name:"Conversion "+mode,en:mode+" Rebuild",key:"upgrades",type:"weapon",mode,price:1000,page:mode==="Power"?30:31,desc:"Deux emplacements, une seule conversion par arme compatible non exotique. "+(mode==="Tech"?"Hors lance-grenades et lance-roquettes. ":"")+text})),
  {name:"Munitions Smart améliorées ×10",key:"ammo",price:50,page:31,desc:"Flèches, balles ou cartouches. "+smart},
  {name:"Grenade ou roquette Smart améliorée",key:"ammo",price:500,page:31,desc:smart},
  {name:"Immunobloquants",en:"Immunoblockers",key:"drugs",price:100,page:30,desc:"Restaure temporairement 2d6 Humanité dans la limite thérapeutique, un mois au maximum. Sevrage SD 21, hallucinations et risque de perte de 4d6 Humanité."}
].map(item=>({...item,id:"cemk-"+(item.en||item.name).toLowerCase().replace(/[^a-z0-9]+/g,"-"),cemk:true}));

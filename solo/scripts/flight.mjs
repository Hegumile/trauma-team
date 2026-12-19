import { difficulty, rng } from "./game.mjs";

const SIZE = {width: 860, height: 480};
const SHIP_HEIGHT = 96;
const movement = new Map(Object.entries({
  ArrowLeft:[-1,0], q:[-1,0], a:[-1,0], ArrowRight:[1,0], d:[1,0],
  ArrowUp:[0,-1], z:[0,-1], w:[0,-1], ArrowDown:[0,1], s:[0,1]
}));
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
const near = (a,b,radius) => (a.x-b.x)**2+(a.y-b.y)**2 < radius**2;

export const flightDefaults = Object.freeze({
  speed:175, inertia:160, traffic:100, density:100, brightness:65,
  collisions:true, debug:false
});
const types = [
  {kind:"drone",radius:20},
  {kind:"cargo",radius:30},
  {kind:"patrol",radius:24}
];
const shipRadius=15;

export class FlightGame {
  constructor(contract, seed, image, finish, settings={...flightDefaults}) {
    this.tier = difficulty(contract);
    this.delay = [18,23,28][this.tier-1];
    this.hull = 5;
    this.hits = 0;
    this.roll = rng(seed);
    this.ship = { x:430,y:390,vx:0,vy:0 };
    this.obstacles = [];
    this.keys = new Set();
    this.time = 0;
    this.nextWave = 0.6;
    this.randomLane = false;
    this.settings = settings;
    this.city = new Image();
    this.city.src = new URL("../assets/night-city-flight.png",import.meta.url);
    this.sprite = new Image();
    this.sprite.src = image;
    this.finish = finish;
    this.keyDown = event => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (this.paused || !movement.has(key) || event.target.closest("button,input,textarea,select") || !this.canvas?.isConnected) return;
      this.pointer = null;
      this.keys.add(key);
      event.preventDefault();
      event.stopPropagation();
    };
    this.keyUp = event => this.keys.delete(event.key.length===1 ? event.key.toLowerCase() : event.key);
    this.blur = () => {this.keys.clear();this.pointer=null;};
    window.addEventListener("keydown",this.keyDown,true);
    window.addEventListener("keyup",this.keyUp,true);
    window.addEventListener("blur",this.blur);
    this.frame=requestAnimationFrame(this.tick);
  }

  mount(canvas, status) {
    this.canvas=canvas;
    this.g=canvas.getContext("2d");
    this.status=status;
    canvas.width=SIZE.width;
    canvas.height=SIZE.height;
    const aim=event=>{
      const r=canvas.getBoundingClientRect();
      this.pointer={x:(event.clientX-r.left)*SIZE.width/r.width,y:(event.clientY-r.top)*SIZE.height/r.height};
    };
    canvas.addEventListener("pointermove",event=>{
      if(event.pointerId===this.pointerId && !this.paused) aim(event);
    });
    canvas.addEventListener("pointerdown",event=>{
      if(this.paused || !event.isPrimary || event.button!==0)return;
      canvas.focus();
      canvas.setPointerCapture(event.pointerId);
      this.pointerId=event.pointerId;
      this.keys.clear();
      aim(event);
    });
    canvas.addEventListener("lostpointercapture",()=>{this.pointerId=null;});
    this.draw();
    canvas.focus({preventScroll:true});
  }

  close() {
    cancelAnimationFrame(this.frame);
    window.removeEventListener("keydown",this.keyDown,true);
    window.removeEventListener("keyup",this.keyUp,true);
    window.removeEventListener("blur",this.blur);
  }

  tick = now => {
    const dt=Math.min(0.04,(now-(this.last??now))/1000);
    this.last=now;
    if(this.canvas?.isConnected && !this.paused && !document.hidden) {
      this.step(dt);
      this.draw();
      if(this.hull<=0 || this.time>=this.delay) {
        this.close();
        this.finish({hits:this.hits,crashed:this.hull<=0});
        return;
      }
    }
    this.frame=requestAnimationFrame(this.tick);
  };

  pause(value) {
    this.paused=value;
    this.blur();
    this.pointerId=null;
    this.last=undefined;
    if(!value)this.canvas?.focus({preventScroll:true});
  }

  steer(dt) {
    const {ship,pointer,settings}=this;
    let dx=0,dy=0;
    for(const key of this.keys){
      const [x,y]=movement.get(key);
      dx+=x;dy+=y;
    }
    if(pointer){dx=pointer.x-ship.x;dy=pointer.y-ship.y;}
    const distance=Math.hypot(dx,dy);
    const tau=settings.inertia/1000;
    // Slow down on approach so the pointer target doesn't cause oscillation.
    const speed=pointer?Math.min(settings.speed,distance/(2*tau)):settings.speed;
    const response=1-Math.exp(-dt/tau);
    for(const [axis,delta,margin] of [["x",dx,25],["y",dy,SHIP_HEIGHT/2]]){
      const v="v"+axis;
      const target=distance?speed*delta/distance:0;
      ship[v]+=(target-ship[v])*response;
      const next=ship[axis]+ship[v]*dt;
      ship[axis]=clamp(next,margin,axis==="x"?SIZE.width-margin:SIZE.height-margin);
      if(next!==ship[axis])ship[v]=0;
    }
  }

  spawnTraffic() {
    // At most two occupied lanes out of five. Keep each formation parallel.
    const laneWidth=SIZE.width/5;
    const alignWithShip=!this.randomLane;
    const lane=alignWithShip?Math.floor(this.ship.x/laneWidth):this.roll(5);
    this.randomLane=!this.randomLane;
    const lanes=[lane];
    if(this.roll(100)<this.tier*23)lanes.push((lane+2+this.roll(2))%5);
    for(const index of lanes){
      const center=index===lane && alignWithShip ? this.ship.x : (index+0.5)*laneWidth;
      this.obstacles.push({...types[this.roll(types.length)],
        x:clamp(center+this.roll(51)-25,40,SIZE.width-40),y:-40});
    }
  }

  step(dt) {
    this.time+=dt;
    this.steer(dt);
    const speed=(92+this.tier*12)*this.settings.traffic/100;
    this.nextWave-=dt*this.settings.density/100;
    if(this.nextWave<=0 && this.time+(this.ship.y+40)/speed<this.delay+1){
      this.spawnTraffic();
      this.nextWave=3.25-this.tier*0.35;
    }
    for(const obstacle of this.obstacles){
      obstacle.y+=speed*dt;
      if(this.settings.collisions && this.time>=(this.safeUntil??0)
        && near(obstacle,this.ship,obstacle.radius+shipRadius)){
        obstacle.dead=true;
        this.safeUntil=this.time+1.5;
        this.hits++;
        this.hull--;
      }
    }
    this.obstacles=this.obstacles.filter(o=>!o.dead && o.y<SIZE.height+44);
  }

  draw() {
    const {g,city,ship,settings}=this;
    if(!g)return;
    const {width,height}=SIZE;
    g.fillStyle="#06121f";
    g.fillRect(0,0,width,height);
    if(city.naturalWidth){
      const h=width*city.naturalHeight/city.naturalWidth;
      g.globalAlpha=settings.brightness/100;
      g.drawImage(city,0,(height-h)*(1-Math.min(this.time/this.delay,1)),width,h);
      g.globalAlpha=1;
    }
    for(const obstacle of this.obstacles)drawTraffic(g,obstacle,this.time);
    g.save();
    g.translate(ship.x,ship.y);
    g.rotate(ship.vx/settings.speed*0.19);
    g.shadowColor=this.time<this.safeUntil?"#ff6749":"#53ffe2";
    g.shadowBlur=12;
    if(this.time<this.safeUntil)g.globalAlpha=0.65+0.3*Math.sin(this.time*22);
    if(this.sprite.naturalWidth){
      const w=SHIP_HEIGHT*this.sprite.naturalWidth/this.sprite.naturalHeight;
      g.drawImage(this.sprite,-w/2,-SHIP_HEIGHT/2,w,SHIP_HEIGHT);
    }else{
      g.fillStyle="#92ffde";g.fillRect(-18,-35,36,70);
    }
    g.fillStyle="#93ffef";
    for(const x of [-14,10])g.fillRect(x,36,4,8-ship.vy/settings.speed*4);
    g.restore();
    if(settings.debug){
      g.strokeStyle="#bfff34";g.lineWidth=2;
      for(const o of [...this.obstacles,ship]){
        g.beginPath();g.arc(o.x,o.y,o.radius??shipRadius,0,Math.PI*2);g.stroke();
      }
    }
    const label="Coque "+this.hull+"/5 · Arrivée dans "+Math.max(0,Math.ceil(this.delay-this.time))+" s"
      +(!settings.collisions?" · Entraînement":"")
      +(settings.debug?" · "+Math.round(Math.hypot(ship.vx,ship.vy))+" px/s":"");
    if(this.status && this.status.textContent!==label)this.status.textContent=label;
  }
}

function drawTraffic(g,{x,y,kind,radius},time){
  g.save();
  g.translate(x,y);
  const rect=(color,x,y,w,h)=>{
    g.fillStyle=color;
    g.fillRect(x,y,w,h);
  };
  const circle=(color,x,y,r)=>{
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill();
  };
  g.shadowColor="#000";g.shadowBlur=8;
  circle("#150c16bb",0,0,radius+4);
  g.shadowBlur=0;
  g.lineWidth=3;g.strokeStyle="#ff7951";
  for(let i=0;i<4;i++){
    g.beginPath();g.arc(0,0,radius+7,i*Math.PI/2+0.3,(i+1)*Math.PI/2-0.3);g.stroke();
  }
  if(kind==="drone"){
    for(const dx of [-13,13])for(const dy of [-13,13]){
      circle("#a5bac4",dx,dy,9);
      circle("#162434",dx,dy,7);
      g.save();g.translate(dx,dy);g.rotate(time*25);
      rect("#7797ab",-6,-1,12,2);g.restore();
    }
    rect("#ff633e",-8,-12,16,24);
    circle("#241d24",0,4,6);circle("#fff6cc",0,4,3);
  }else if(kind==="cargo"){
    rect("#372521",-28,-17,56,34);
    rect("#ffb231",-25,-15,50,30);
    for(let i=-21;i<=21;i+=6)rect("#b65919",i,-13,3,26);
    for(const dy of [-24,16]){
      rect("#9aafbd",-19,dy,38,8);
      rect("#293446",-16,dy+2,32,4);
    }
    rect("#181e29",-14,-7,28,14);
    g.fillStyle="#ffe19c";g.font="bold 11px monospace";g.fillText("KANG",-13,4);
  }else{
    rect("#dde4ef",-13,-25,26,50);
    rect("#173250",-11,6,22,12);
    for(const dx of [-21,13]){
      rect("#8098ad",dx,-15,8,31);rect("#1e3145",dx+2,-12,4,25);
    }
    const flash=Math.sin(time*10)>0;
    rect(flash?"#ff3744":"#9b2939",-13,-3,13,6);
    rect(flash?"#2359bd":"#37bdff",0,-3,13,6);
    g.fillStyle="#10273c";g.font="bold 9px monospace";g.fillText("NCPD",-11,-9);
  }
  g.restore();
}

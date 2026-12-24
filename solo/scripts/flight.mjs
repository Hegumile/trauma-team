import { developer } from "../../edition.mjs";
import { difficulty, rng } from "./game.mjs";

const SIZE = {width: 860, height: 480};
const SHIP_HEIGHT = 96;
const movement = new Map(Object.entries({
  ArrowLeft:[-1,0], q:[-1,0], a:[-1,0], ArrowRight:[1,0], d:[1,0],
  ArrowUp:[0,-1], z:[0,-1], w:[0,-1], ArrowDown:[0,1], s:[0,1]
}));
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
// Distance to the centre line of the rounded hull, in vehicle coordinates.
function touchesShip(o,ship){
  const x=ship.x-o.x,y=ship.y-o.y;
  const along=Math.max(0,Math.abs(x*o.dx+y*o.dy)-(o.length/2-o.radius));
  const across=x*o.dy-y*o.dx;
  return along**2+across**2<(o.radius+shipRadius)**2;
}

export const flightDefaults = Object.freeze({
  speed:340, inertia:350, traffic:160, density:160, brightness:100,
  collisions:true, debug:false
});
const types = [
  {kind:"drone",length:42,radius:12,pace:1.75,crop:[62,301,426,414]},
  {kind:"cargo",length:196,radius:29,pace:0.55,crop:[1118,8,324,1008]},
  {kind:"navi",length:92,radius:15,pace:1,crop:[72,8,656,1944]}
];
const shipRadius=15;
const approaches=[
  {dx:0,dy:1}, {dx:0,dy:-1}, {dx:1,dy:0}, {dx:-1,dy:0}
];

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
    this.trafficFactor = 1;
    this.city = new Image();
    this.city.src = new URL("../assets/night-city-flight.png",import.meta.url);
    this.trafficAtlas = new Image();
    this.trafficAtlas.src = new URL("../assets/flight-traffic.png",import.meta.url);
    this.civilian = new Image();
    this.civilian.src = new URL("../assets/navi-civile.png",import.meta.url);
    this.sprite = new Image();
    this.sprite.src = image;
    this.finish = finish;
    this.keyDown = event => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (this.paused || !movement.has(key) || event.target.closest("button,input,textarea,select") || !this.canvas?.isConnected) return;
      this.pointer = null;
      this.onFirstMove?.();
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
      this.onFirstMove?.();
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
    if(this.canvas?.isConnected && !this.paused && !document.hidden && this.trafficAtlas.complete && this.civilian.complete) {
      if (!this.onFirstMove) this.step(dt);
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

  spawnTraffic(speed) {
    const type=types[this.roll(types.length)];
    const margin=type.length/2;
    const available=approaches.filter(({dx,dy})=>{
      const distance=dx ? (dx>0?this.ship.x:SIZE.width-this.ship.x)
        : (dy>0?this.ship.y:SIZE.height-this.ship.y);
      return this.time+(distance+margin)/(speed*type.pace)<this.delay+1;
    });
    if(!available.length)return;
    const {dx,dy}=available[this.roll(available.length)];
    const span=dx?SIZE.height:SIZE.width;
    const target=dx?this.ship.y:this.ship.x;
    // At most two occupied lanes out of five. Keep each formation parallel.
    const laneWidth=span/5;
    const alignWithShip=!this.randomLane;
    const lane=alignWithShip?Math.floor(target/laneWidth):this.roll(5);
    this.randomLane=!this.randomLane;
    const lanes=[lane];
    if(this.roll(100)<this.tier*23)lanes.push((lane+2+this.roll(2))%5);
    for(const index of lanes){
      const center=index===lane && alignWithShip ? target : (index+0.5)*laneWidth;
      const offset=clamp(center+this.roll(51)-25,40,span-40);
      this.obstacles.push({...type,dx,dy,
        x:dx===0?offset:dx>0?-margin:SIZE.width+margin,
        y:dy===0?offset:dy>0?-margin:SIZE.height+margin});
    }
  }

  step(dt) {
    this.time+=dt;
    this.steer(dt);
    const speed=(115+this.tier*15)*this.settings.traffic/100;
    this.nextWave-=dt*this.settings.density/100*this.trafficFactor;
    if(this.nextWave<=0){
      this.spawnTraffic(speed);
      this.nextWave=3.25-this.tier*0.35;
    }
    for(const obstacle of this.obstacles){
      obstacle.x+=obstacle.dx*speed*obstacle.pace*dt;
      obstacle.y+=obstacle.dy*speed*obstacle.pace*dt;
      if(this.settings.collisions && this.time>=(this.safeUntil??0)
        && touchesShip(obstacle,this.ship)){
        obstacle.dead=true;
        this.safeUntil=this.time+1.5;
        this.hits++;
        this.hull--;
      }
    }
    this.obstacles=this.obstacles.filter(o=>!o.dead && o.x>-o.length/2 && o.x<SIZE.width+o.length/2
      && o.y>-o.length/2 && o.y<SIZE.height+o.length/2);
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
    for(const obstacle of this.obstacles){
      drawTraffic(g,obstacle,obstacle.kind==="navi"?this.civilian:this.trafficAtlas);
    }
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
    if(developer && settings.debug){
      g.strokeStyle="#bfff34";g.lineWidth=2;
      g.beginPath();g.arc(ship.x,ship.y,shipRadius,0,Math.PI*2);g.stroke();
      for(const o of this.obstacles){
        const w=o.dx?o.length:2*o.radius,h=o.dy?o.length:2*o.radius;
        g.beginPath();g.roundRect(o.x-w/2,o.y-h/2,w,h,o.radius);g.stroke();
      }
    }
    const label="Coque "+this.hull+"/5 · Arrivée dans "+Math.max(0,Math.ceil(this.delay-this.time))+" s"
      +(!settings.collisions?" · Entraînement":"")
      +(developer && settings.debug?" · "+Math.round(Math.hypot(ship.vx,ship.vy))+" px/s":"");
    if(this.status && this.status.textContent!==label)this.status.textContent=label;
  }
}

// All source images face up. Downsample once for the small flight canvas.
const hulls=new Map();
function trafficHull(atlas,{kind,crop,length}){
  if(hulls.has(kind))return hulls.get(kind);
  const canvas=document.createElement("canvas");
  canvas.height=length;
  canvas.width=Math.round(length*crop[2]/crop[3]);
  const g=canvas.getContext("2d");
  g.imageSmoothingQuality="high";
  if(kind==="drone")g.filter="brightness(1.65) saturate(1.4)";
  if(kind==="cargo")g.filter="brightness(1.25)";
  g.drawImage(atlas,...crop,0,0,canvas.width,length);
  hulls.set(kind,canvas);
  return canvas;
}

function drawTraffic(g,o,atlas){
  g.save();
  g.translate(o.x,o.y);
  g.rotate(Math.atan2(o.dx,-o.dy));
  g.shadowColor="#000";
  g.shadowBlur=5;
  if(atlas.naturalWidth){
    const hull=trafficHull(atlas,o);
    g.drawImage(hull,-hull.width/2,-o.length/2);
  }else{
    g.fillStyle="#d7dee6";
    g.beginPath();g.roundRect(-o.radius,-o.length/2,2*o.radius,o.length,o.radius);g.fill();
  }
  if(o.kind==="drone"){
    g.shadowColor="#ff1500";g.shadowBlur=6;
    g.fillStyle="#ff3020";
    g.beginPath();g.arc(0,-13,3,0,Math.PI*2);g.fill();
    g.fillStyle="#fff6dc";
    g.beginPath();g.arc(0,-13,1.5,0,Math.PI*2);g.fill();
  }else if(o.kind==="navi"){
    g.shadowColor="#ffde9c";g.shadowBlur=4;
    g.fillStyle="#fff6dc";g.fillRect(-6,-46,12,1.5);
    g.shadowColor="#ff1313";
    g.fillStyle="#ff3737";g.fillRect(-8,44,16,1.5);
  }
  g.restore();
}

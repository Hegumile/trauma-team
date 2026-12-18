import { difficulty, rng } from "./game.mjs";

const SIZE = {width: 860, height: 480};
const SHIP_HEIGHT = 96;
const movement = new Map(Object.entries({
  ArrowLeft:[-1,0], q:[-1,0], a:[-1,0], ArrowRight:[1,0], d:[1,0],
  ArrowUp:[0,-1], z:[0,-1], w:[0,-1], ArrowDown:[0,1], s:[0,1], " ":[0,0]
}));
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
const near = (a,b,radius) => (a.x-b.x)**2+(a.y-b.y)**2 < radius**2;

export class FlightGame {
  constructor(contract, seed, image, finish) {
    this.tier = difficulty(contract);
    this.delay = [18,23,28][this.tier-1];
    this.hull = 5;
    this.hits = 0;
    this.roll = rng(seed);
    this.ship = { x:430,y:390 };
    this.drones = [];
    this.shots = [];
    this.fire = [];
    this.keys = new Set();
    this.time = 0;
    this.nextWave = 1;
    this.sprite = new Image();
    this.sprite.src = image;
    this.finish = finish;
    this.keyDown = event => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (!movement.has(key) || event.target.closest("button,input,textarea,select") || !this.canvas?.isConnected) return;
      this.pointer = null;
      this.keys.add(key);
      event.preventDefault();
      event.stopPropagation();
    };
    this.keyUp = event => this.keys.delete(event.key.length===1 ? event.key.toLowerCase() : event.key);
    this.blur = () => {this.keys.clear();this.pointerDown=false;};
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
    canvas.addEventListener("pointermove",aim);
    canvas.addEventListener("pointerdown",event=>{
      canvas.focus();
      canvas.setPointerCapture(event.pointerId);
      this.pointerDown=true;
      aim(event);
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"]) {
      canvas.addEventListener(type,()=>{this.pointerDown=false;});
    }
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
    if(this.canvas?.isConnected && !document.hidden) {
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

  step(dt) {
    this.time+=dt;
    let dx=0,dy=0;
    for(const key of this.keys){const [x,y]=movement.get(key);dx+=x;dy+=y;}
    const {ship,pointer}=this;
    if(pointer){dx=pointer.x-ship.x;dy=pointer.y-ship.y;}
    const magnitude=Math.hypot(dx,dy);
    if(magnitude){
      const step=pointer?Math.min(magnitude,440*dt):280*dt;
      ship.x=clamp(ship.x+step*dx/magnitude,23,SIZE.width-23);
      ship.y=clamp(ship.y+step*dy/magnitude,70,SIZE.height-SHIP_HEIGHT/2);
    }
    if(this.time>=this.nextWave){
      const spread=2+this.tier;
      for(let i=0;i<spread;i++) this.drones.push({
        x:(i+0.65+this.roll(50)/100)*SIZE.width/spread,
        y:-15-i*7, fireAt:this.time+0.55+i*0.17, phase:this.roll(100)/20,
        speed:43+this.roll(34)+this.tier*9
      });
      this.nextWave+=3.8-this.tier*0.47;
    }
    if((this.keys.has(" ") || this.pointerDown) && this.time >= (this.nextShot??0)){
      this.fire.push({x:ship.x,y:ship.y-SHIP_HEIGHT/2});
      this.nextShot=this.time+0.14;
    }
    for(const drone of this.drones){
      drone.y+=drone.speed*dt;
      drone.x+=Math.sin(this.time*2+drone.phase)*32*dt;
      if(this.time < drone.fireAt || drone.y<0)continue;
      drone.fireAt=this.time+1.9-this.tier*0.22+this.roll(80)/100;
      const aim=Math.atan2(ship.y-drone.y,ship.x-drone.x);
      for(let i=-this.tier;i<=this.tier;i++){
        const angle=aim+i*0.19,speed=130+this.tier*34;
        this.shots.push({x:drone.x,y:drone.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed});
      }
    }
    for(const shot of this.shots){
      shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;
      if(this.time>=(this.safeUntil??0) && near(shot,ship,13)){
        shot.dead=true;
        this.safeUntil=this.time+0.8;
        this.hits++;
        this.hull--;
      }
    }
    for(const shot of this.fire){
      shot.y-=540*dt;
      const target=this.drones.find(drone=>!drone.dead && near(shot,drone,18));
      if(target){target.dead=true;shot.dead=true;}
    }
    this.drones=this.drones.filter(drone=>!drone.dead && drone.y<SIZE.height+24);
    this.fire=this.fire.filter(shot=>!shot.dead && shot.y>-10);
    this.shots=this.shots.filter(shot=>!shot.dead && shot.x>-12 && shot.x<SIZE.width+12 && shot.y>-12 && shot.y<SIZE.height+12);
  }

  draw() {
    const g=this.g;
    if(!g)return;
    const {width,height}=SIZE;
    g.clearRect(0,0,width,height);
    g.fillStyle="#071723bb";g.fillRect(0,0,width,height);
    g.strokeStyle="#65d5e12e";g.lineWidth=1;
    for(let i=0;i<height;i+=38){
      const y=(i+this.time*96)%height;
      g.beginPath();g.moveTo(0,y);g.lineTo(width,y);g.stroke();
    }
    for(const drone of this.drones){
      g.fillStyle="#ff5c73";g.beginPath();g.moveTo(drone.x,drone.y+13);
      g.lineTo(drone.x-15,drone.y-7);g.lineTo(drone.x+15,drone.y-7);g.fill();
      g.fillStyle="#ffdfb4";g.fillRect(drone.x-3,drone.y-3,6,6);
    }
    for(const shot of this.shots){
      g.fillStyle="#ff7059";g.beginPath();g.arc(shot.x,shot.y,4.7,0,Math.PI*2);g.fill();
      g.fillStyle="#ffe2a3";g.beginPath();g.arc(shot.x,shot.y,2,0,Math.PI*2);g.fill();
    }
    g.fillStyle="#92ffde";
    for(const shot of this.fire)g.fillRect(shot.x-1,shot.y-9,3,14);
    if((this.safeUntil??0)<=this.time || Math.floor(this.time*19)%2){
      const {x,y}=this.ship;
      if (this.sprite.complete && this.sprite.naturalWidth) {
        const width = SHIP_HEIGHT * this.sprite.naturalWidth / this.sprite.naturalHeight;
        g.drawImage(this.sprite, x - width / 2, y - SHIP_HEIGHT / 2, width, SHIP_HEIGHT);
      }
      else {
        g.fillStyle="#9cf9e5";g.beginPath();g.moveTo(x,y-23);g.lineTo(x-25,y+19);
        g.lineTo(x+25,y+19);g.fill();
      }
      g.lineWidth=3;g.strokeStyle="#18212b";g.beginPath();g.arc(x,y,5,0,Math.PI*2);g.stroke();
      g.lineWidth=1.5;g.strokeStyle="#f1ffe9";g.beginPath();g.arc(x,y,5,0,Math.PI*2);g.stroke();
    }
    if(this.status)this.status.textContent="Coque "+this.hull+"/5 · Arrivée dans "+Math.max(0,Math.ceil(this.delay-this.time))+" s";
  }
}

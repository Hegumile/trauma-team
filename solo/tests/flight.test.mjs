import test from "node:test";
import assert from "node:assert/strict";
import {FlightGame,flightDefaults} from "../scripts/flight.mjs";

function flight(type,edge){
  const game=Object.assign(Object.create(FlightGame.prototype),{
    ship:{x:430,y:390,vx:0,vy:0},keys:new Set(),settings:flightDefaults,
    roll:n=>n===4?edge:n===3?type:Math.floor(n/2),tier:1,delay:18,time:0,
    nextWave:100,obstacles:[],hits:0,hull:5
  });
  game.spawnTraffic(208);
  return game;
}

for(const [edge,name] of ["top","bottom","left","right"].entries()){
  for(const [type,kind] of ["drone","cargo","navi"].entries()){
    test(kind+" enters from "+name+" and only hits in its lane",()=>{
      const game=flight(type,edge);
      const [o]=game.obstacles;
      assert.equal(o.kind,kind);
      const m=o.length/2;
      assert.deepEqual([o.x,o.y],[[430,-m],[430,480+m],[-m,390],[860+m,390]][edge]);
      game.obstacles.push({...o,x:o.dx?o.x:100,y:o.dy?o.y:100});
      for(let i=0;i<600;i++)game.step(1/60);
      assert.equal(game.hits,1);
      assert.equal(game.obstacles.length,0);
    });
  }
}

test("larger aircraft travel more slowly",()=>{
  const [cargo,navi,drone]=[1,2,0].map(type=>{
    const game=flight(type,0);
    const [o]=game.obstacles;
    const start=o.y;
    game.step(1/60);
    return {length:o.length,travel:o.y-start};
  });
  assert.ok(cargo.length>navi.length && navi.length>drone.length);
  assert.ok(cargo.travel<navi.travel && navi.travel<drone.travel);
});

test("cargo nose and tail collide but the space beside the hull is clear",()=>{
  for(const [x,y,hits] of [[75,0,1],[-75,0,1],[0,50,0]]){
    const game=flight(1,2);
    Object.assign(game.obstacles[0],{x:game.ship.x+x,y:game.ship.y+y});
    game.step(0);
    assert.equal(game.hits,hits);
  }
});

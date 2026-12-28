import assert from 'node:assert/strict';
import {World,T,W,H} from '../js/world.js';
import {Factory,PRICES} from '../js/factory.js';
import {isPipe,isOil,isTank,isValve,pipeTopology,PIPE_LIMIT,TANK_LIMIT,validateWaterNetworkSave} from '../js/pipes.js';
import {decodeFactorySave} from '../engine/save-transfer.js';
import {createCore} from '../engine/core.js';
import {Dynamics} from '../engine/dynamics.js';
import {LivingWorld} from '../engine/living.js';
import {Intelligence} from '../engine/intelligence.js';
import {Autonomy} from '../engine/autonomy.js';
import {createHybrid} from '../engine/hybrid.js';
import {createStructures} from '../engine/structures.js';
import {createSimulationCycle} from '../engine/simulation-cycle.js';
import {createTerrainSync} from '../engine/terrain-sync.js';
import {snapshot,restore,transferList,matches} from '../engine/terrain-state.js';
const total=(w,f,oil)=>w.grid.reduce((n,t)=>n+(t===(oil?T.OIL:T.WATER)),0)+f.machines.filter(m=>isPipe(m)&&isOil(m)===oil).reduce((n,m)=>n+m.pipeWater,0);
const balance=({w,f})=>[total(w,f,false),total(w,f,true)];
function fixture(){
 const w=new World(),f=new Factory(w);f.weather=false;f.credits=10000;
 assert.match(f.place('oilpump',20,30),/Mine 25 ore/);f.mined=25;
 assert.equal(f.place('generator',10,10),null);
 for(const [row,prefix,material] of [[30,'oil',T.OIL],[37,'water',T.WATER]]){
  const kinds=prefix==='oil'?['oilpump','oilpipe','oiltank','oilvalve','oiloutlet']:['pump','pipe','watertank','pipevalve','pipeoutlet'];
  // Nearby separate parallel rows; explicit cross-fluid adjacency tested below.
  for(const [i,x] of [20,29,35,41,47].entries()) assert.equal(f.place(kinds[i],x,row),null,kinds[i]);
  // Two physically independent source volumes, within the corresponding 8-cell intake.
 }
 for(let x=12;x<=18;x++)for(let y=22;y<=28;y++)w.set(x,y,T.OIL);
 for(let x=12;x<=18;x++)for(let y=38;y<=44;y++)w.set(x,y,T.WATER);
 const [generator,op,oi,ot,ov,oo,wp,wi,wt,wv,wo]=f.machines;
 return{w,f,op,oi,ot,ov,oo,wp,wi,wt,wv,wo}
}
function cycles(v,n,drain=false){const b=balance(v);for(let i=0;i<n;i++){
 v.f.operate();
 if(drain)for(const row of [30,37]){const tile=v.w.at(51,row);if(tile===T.OIL||tile===T.WATER){const x=Array.from({length:180},(_,j)=>j+20).find(x=>v.w.at(x,row===30?5:6)===T.AIR);assert(x!==undefined);v.w.set(51,row,T.AIR);v.w.set(x,row===30?5:6,tile)}}
 assert.deepEqual(balance(v),b,'independent conservation cycle '+i);
}}
const a=fixture(),initial=balance(a);
assert.deepEqual(['oilpump','oilpipe','oiltank','oilvalve','oiloutlet'].map(k=>PRICES[k]),[260,20,125,40,45]);
for(const m of a.f.machines.filter(isPipe))assert(pipeTopology(a.f.machines).neighbors.get(m).every(n=>isOil(n)===isOil(m)));
a.f.setValve(a.ov,true);a.f.setValve(a.wv,true);cycles(a,39);
assert.equal(a.ot.pipeWater,32);assert.equal(a.wt.pipeWater,32);assert(a.ot.pipePressure>0);assert(a.wt.pipePressure>0);assert.equal(a.ov.pipePressure,0);assert.equal(a.oo.pipePressure,0);assert.equal(a.f.oilDelivered,0);assert.equal(a.f.pipeDelivered,0);
a.op.pumpClosed=true;cycles(a,10);assert.equal(a.ot.pipePressure,0);assert(a.wt.pipePressure>0||a.wt.pipeBurst);assert.equal(a.ot.pipeWater,32);
a.wp.pumpClosed=true;a.f.setValve(a.ov,false);cycles(a,50,true);assert.equal(a.ot.pipeWater,0);assert(a.f.oilDelivered>=32);assert.equal(a.f.pipeDelivered,0);assert(a.wt.pipeWater>0);assert.deepEqual(balance(a),initial);
const save=JSON.parse(JSON.stringify(a.f.serialize())),grid=Array.from(a.w.grid),w2=new World();w2.import(grid);const f2=new Factory(w2);f2.load(save);assert.deepEqual(balance({w:w2,f:f2}),initial);assert.equal(f2.oilDelivered,a.f.oilDelivered);assert.equal(f2.machines.find(m=>m.kind==='pipevalve').valveClosed,true);
assert.equal(decodeFactorySave(JSON.stringify({grid,seed:1,factory:save}),W*H,Object.keys(T).length).factory.oilDelivered,a.f.oilDelivered);
const emptyCash=a.f.credits;assert.match(a.f.dismantlePipe(a.ot),/dismantled/);assert.equal(a.f.credits,emptyCash);assert.deepEqual(balance(a),initial);
const b=fixture();b.wp.pumpClosed=true;b.f.setValve(b.ov,true);b.ot.integrity=90;cycles(b,54);assert(b.ot.pipeBurst);assert.equal(b.f.oilBursts,1);assert.equal(b.f.pipeBursts,0);assert(b.ot.pipeWater>0);assert.match(b.f.dismantlePipe(b.ot),/Drain stored oil/);b.op.pumpClosed=true;const stored=b.ot.pipeWater,cash=b.f.credits;assert.match(b.f.repair(b.ot),/repaired/);assert.equal(b.f.credits,cash-Math.max(8,Math.ceil(PRICES.oiltank*75/100)));assert.equal(b.ot.pipeWater,stored);assert.equal(b.ot.pipeBurst,false);
// Oil and water mismatch: no direct bypass, even with a compatible segment behind.
const w=new World(),f=new Factory(w);f.mined=25;f.credits=5000;f.weather=false;
for(const [k,x,y] of [['generator',10,10],['oilpump',20,30],['pipe',29,30],['oilpipe',34,30],['oiloutlet',40,30]])assert.equal(f.place(k,x,y),null);
w.set(19,30,T.OIL);w.set(19,31,T.WATER);const c={w,f},base=balance(c);cycles(c,8);assert.equal(f.diagnose(f.machines[1]).condition,'Pump fluid mismatch');assert.equal(w.at(19,30),T.OIL);assert.equal(f.oilDelivered,0);assert.deepEqual(balance(c),base);
const blockedCore=createCore(f,{pollutionPeak:0,heatPeak:0},{summary:()=>[],history:[]},{alerts:[]});assert(blockedCore.snapshot().issues.some(i=>/fluid mismatch/i.test(i.label)));
assert.match(f.dismantlePipe(f.machines[2]),/Pause/);f.machines[1].pumpClosed=true;assert.match(f.dismantlePipe(f.machines[2]),/dismantled/);
assert.equal(f.place('oilvalve',29,30,1),null);const valve=f.machines.at(-1);f.machines[1].pumpClosed=false;cycles(c,2);assert.equal(f.diagnose(f.machines[1]).condition,'Pump valve blocked');f.rotateMachine(valve);f.setValve(valve,true);cycles(c,2);assert.equal(w.at(19,30),T.OIL);
f.setValve(valve,false);cycles(c,7);assert.equal(w.at(19,30),T.AIR);assert.equal(w.at(19,31),T.WATER);assert.equal(f.oilDelivered,1);
const graph=pipeTopology([{kind:'oilpipe',x:10,y:10},{kind:'pipe',x:10,y:15},{kind:'oilpipe',x:10,y:16}]);assert(graph.nodes.every(n=>graph.neighbors.get(n).length===0),'incompatible nearest node cuts both flow and pressure');
// A free oil pump remains a physical pump if no segment is present; never consumes water.
const directWorld=new World(),directFactory=new Factory(directWorld);directFactory.mined=25;directFactory.credits=5000;directFactory.weather=false;
assert.equal(directFactory.place('oilpump',20,30),null);directWorld.set(19,30,T.OIL);directWorld.set(19,31,T.WATER);const directV={w:directWorld,f:directFactory},directTotal=balance(directV);
cycles(directV,2);assert.equal(directWorld.at(19,30),T.OIL);assert.equal(directFactory.place('generator',10,10),null);cycles(directV,1);assert.equal(directWorld.at(29,30),T.OIL);assert.equal(directWorld.at(19,31),T.WATER);assert.deepEqual(balance(directV),directTotal);cycles(directV,2);assert.equal(directWorld.at(19,31),T.WATER);
const p=new World(),pf=new Factory(p);pf.mined=25;pf.credits=5000;for(const [x,tile] of [[30,T.OIL],[42,T.OIL],[60,T.OIL],[85,T.OIL],[100,T.WATER]])p.set(x,40,tile);
const start=balance({w:p,f:pf});for(const [k,x] of [['oilpipe',30],['oilvalve',42],['oiltank',60],['oilpump',85]])assert.equal(pf.place(k,x,40),null);assert.deepEqual(balance({w:p,f:pf}),start);assert.match(pf.place('oilpipe',100,40),/incompatible/);assert.equal(p.at(100,40),T.WATER);
assert.match(pf.place('pipe',60,40),/Too close/);pf.sell();assert.deepEqual(balance({w:p,f:pf}),start);
const trap=new World(),tf=new Factory(trap);tf.mined=25;trap.grid.fill(T.STONE);trap.set(50,50,T.OIL);assert.match(tf.place('oilpump',50,50),/displace oil/);assert.equal(trap.at(50,50),T.OIL);
const old=new World(),of=new Factory(old);old.set(30,40,T.WATER);old.set(50,40,T.OIL);of.load({m:[{kind:'pipe',x:30,y:40},{kind:'oilpipe',x:50,y:40}],credits:300});assert.deepEqual(balance({w:old,f:of}),[1,1]);assert.equal(of.oilDelivered,0);
const unchanged=Array.from(old.grid);assert.throws(()=>of.load({m:[{kind:'oiltank',x:30,y:40,pipeWater:33}],credits:999}),/Invalid stored oil/);assert.deepEqual(Array.from(old.grid),unchanged);assert.equal(of.credits,300);
old.set(70,40,T.WATER);assert.throws(()=>validateWaterNetworkSave([{kind:'oilpipe',x:70,y:40}],old.grid),/Incompatible liquid/);
assert.throws(()=>validateWaterNetworkSave(Array.from({length:PIPE_LIMIT+1},(_,i)=>({kind:i%2?'oilpipe':'pipe',x:i,y:50}))),/network limit/);
assert.throws(()=>validateWaterNetworkSave(Array.from({length:TANK_LIMIT+1},(_,i)=>({kind:i%2?'oiltank':'watertank',x:i,y:50}))),/tank limit/);
console.log('Alpha 0.50 independent oil/water conservation, misalignment, mismatch, storage, pressure, leak, repair, placement, costs, save and shared limits passed');
function timed(){
 const v=fixture();for(let x=11;x<21;x++)for(const y of [20,29,37,45])v.w.set(x,y,T.STONE);for(let y=20;y<=45;y++){v.w.set(11,y,T.STONE);if(y!==30&&y!==37)v.w.set(20,y,T.STONE)}
 const world=v.w,factory=v.f,dynamics=new Dynamics(world,factory),living=new LivingWorld(world,factory,dynamics),intelligence=new Intelligence(world,factory,dynamics,living),autonomy=new Autonomy(factory,intelligence),hybrid=createHybrid(world,factory,dynamics),structures=createStructures(world,factory),core=createCore(factory,dynamics,living,intelligence),cycle=createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core});
 factory.setValve(v.ov,true);return{...v,world,factory,dynamics,living,intelligence,autonomy,hybrid,structures,cycle}
}
let transport;const sync=createTerrainSync({spawn:()=>transport={packet:null,postMessage(m,transfer){assert(!this.packet);this.packet=structuredClone(m,{transfer})},flush(){const {id,state}=this.packet;this.packet=null;const w=restore(state);w.dirty=false;w.simulate();const next=snapshot(w);this.onmessage({data:structuredClone({id,state:next},{transfer:transferList(next)})})},terminate(){}}});sync.enable(true);
const x=timed(),y=timed();
for(let i=0;i<240;i++){
 assert.equal(sync.advance(y.world),'waiting');
 if(i===30)for(const v of [x,y])assert.equal(v.f.place('oiltank',35,24),null);
 if(i===120)for(const v of [x,y])v.f.setValve(v.ov,false);
 if(i===180)for(const v of [x,y])v.op.pumpClosed=true;
 transport.flush();x.world.simulate();assert.equal(sync.advance(y.world),i===30?'sync':'worker');
 for(const v of [x,y]){const random=Math.random;let seed=i+1;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};try{v.cycle.finish()}finally{Math.random=random}}
 assert(matches(x.world,snapshot(y.world)),'terrain parity '+i);assert.deepEqual(x.f.serialize(),y.f.serialize(),'oil network parity '+i);
 if(i%12===0){for(const k of ['dynamics','structures','living','intelligence','autonomy'])assert.deepEqual(x[k].snapshot(),y[k].snapshot());assert.deepEqual(x.hybrid.stats(),y.hybrid.stats())}
}
assert.equal(sync.stats.stale,1);assert.equal(sync.stats.commits,239);assert.equal(x.f.cycle,40);assert(x.f.oilDelivered>0);
console.log('Alpha 0.50 exact full 240 committed ticks oil/water parity, stale placement, valve switch and pump pause passed');

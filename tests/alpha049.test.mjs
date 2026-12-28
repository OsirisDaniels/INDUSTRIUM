import assert from 'node:assert/strict';
import {World,T,W,H} from '../js/world.js';
import {Factory,PRICES} from '../js/factory.js';
import {isPipe,pipeCapacity,pipeTopology,PIPE_LIMIT,TANK_LIMIT,TANK_CAPACITY,validateWaterNetworkSave} from '../js/pipes.js';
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
const units=(w,f)=>w.grid.reduce((n,t)=>n+(t===T.WATER),0)+f.machines.filter(isPipe).reduce((n,m)=>n+m.pipeWater,0);
function fixture(tank=true){
 const w=new World(),f=new Factory(w);f.weather=false;f.credits=5000;
 const machines=[['generator',10,10],['pump',20,30],['pipe',29,30],...(tank?[['watertank',35,30]]:[['pipe',35,30]]),['pipevalve',41,30],['pipeoutlet',47,30]];
 for(const [k,x,y] of machines)assert.equal(f.place(k,x,y),null,k);
 for(let x=12;x<=18;x++)for(let y=22;y<=38;y++)w.set(x,y,T.WATER);
 return{w,f,pump:f.machines[1],tank:f.machines[3],valve:f.machines[4],outlet:f.machines[5]}
}
function operate(v,n,drain=false){const total=units(v.w,v.f);for(let i=0;i<n;i++){v.f.operate();if(drain&&v.w.at(51,30)===T.WATER){const tile=Array.from({length:200},(_,k)=>k+20).find(x=>v.w.at(x,5)===T.AIR);assert(tile!==undefined);v.w.set(51,30,T.AIR);v.w.set(tile,5,T.WATER)}assert.equal(units(v.w,v.f),total,'water conservation at cycle '+i)}}
const a=fixture(),original=units(a.w,a.f);
assert.equal(PRICES.pipevalve,30);assert.equal(PRICES.watertank,95);assert.equal(pipeCapacity(a.tank),32);assert.equal(a.valve.valveClosed,false);
a.f.setValve(a.valve,true);a.outlet.pipePressure=50;operate(a,39);
assert.equal(a.tank.pipeWater,TANK_CAPACITY);assert.equal(a.outlet.pipeWater,0);assert.equal(a.outlet.pipePressure,0);assert.equal(a.valve.pipePressure,0);assert.equal(a.f.pipeDelivered,0);assert.equal(a.f.pipeBursts,0);assert(a.tank.pipePressure>0,'full tank stops relieving pressure');assert.equal(a.f.diagnose(a.valve).condition,'Valve closed');
const saved=JSON.parse(JSON.stringify(a.f.serialize())),savedGrid=Array.from(a.w.grid);
const fresh=new World();fresh.import(savedGrid);const restored=new Factory(fresh);restored.load(saved);const r={w:fresh,f:restored,pump:restored.machines[1],tank:restored.machines[3],valve:restored.machines[4],outlet:restored.machines[5]};
assert.equal(r.tank.pipeWater,32);assert.equal(r.valve.valveClosed,true);assert.equal(units(fresh,restored),original);
assert.equal(decodeFactorySave(JSON.stringify({grid:savedGrid,seed:137,factory:saved}),W*H,Object.keys(T).length).factory.m[3].pipeWater,32);
r.pump.pumpClosed=true;operate(r,10);assert.equal(r.tank.pipePressure,0);assert.equal(r.tank.pipeWater,32);const held=units(r.w,r.f);r.f.sell();assert.equal(units(r.w,r.f),held,'inventory sales never sell buffered water');
r.f.setValve(r.valve,false);operate(r,45,true);assert(r.f.pipeDelivered>=32);assert(r.f.machines.filter(isPipe).every(m=>m.pipeWater===0&&m.pipePressure===0));assert.equal(units(r.w,r.f),original);
const cash=r.f.credits;assert.match(r.f.dismantlePipe(r.tank),/dismantled/);assert.equal(r.f.credits,cash);assert.equal(r.w.blocks[30*W+35],0);assert.equal(units(r.w,r.f),original);
// Closed valve separates pressure; upstream ordinary pipe can still burst.
const b=fixture(false);b.f.setValve(b.valve,true);b.outlet.pipePressure=70;operate(b,20);assert.equal(b.f.pipeBursts,1);assert.equal(b.outlet.pipePressure,0);assert.equal(b.outlet.pipeWater,0);assert.equal(b.valve.pipePressure,0);assert.equal(b.valve.pipeWater,0);
const c=fixture();c.f.setValve(c.valve,true);c.tank.integrity=90;operate(c,53);assert(c.tank.pipeBurst,'full tank can fail under continued pumping');const retained=c.tank.pipeWater;assert(retained>0);assert.match(c.f.dismantlePipe(c.tank),/Drain/);c.pump.pumpClosed=true;const beforeCash=c.f.credits,repair=Math.max(8,Math.ceil(PRICES.watertank*(100-c.tank.integrity)/100));assert.match(c.f.repair(c.tank),/repaired/);assert.equal(c.f.credits,beforeCash-repair);assert.equal(c.tank.pipeWater,retained);assert.equal(c.tank.pipeBurst,false);
// Valve on the inlet must not fall through to legacy direct water emission.
const d=new World(),df=new Factory(d);df.weather=false;df.credits=2000;for(const [k,x,y,dir] of [['generator',10,10,0],['pump',20,30,0],['pipevalve',29,30,1],['pipeoutlet',35,30,0]])assert.equal(df.place(k,x,y,dir),null);d.set(19,30,T.WATER);const du=units(d,df);
df.operate();assert.equal(df.diagnose(df.machines[1]).condition,'Pump valve blocked');assert.equal(units(d,df),du);assert.equal(d.at(19,30),T.WATER);assert.equal(pipeTopology(df.machines).neighbors.get(df.machines[2]).length,0);
df.rotateMachine(df.machines[2]);df.setValve(df.machines[2],true);df.operate();assert.equal(d.at(19,30),T.WATER);assert.equal(df.machines[2].pipeWater,0);assert.match(df.machines[1].lastAction,/Valve closed/);
const core=createCore(df,{pollutionPeak:0,heatPeak:0},{summary:()=>[],history:[]},{alerts:[]});assert(core.snapshot().issues.some(i=>i.label.includes('valve blocked')));
df.setValve(df.machines[2],false);df.operate();assert.equal(d.at(19,30),T.AIR);assert.equal(units(d,df),du);
assert.match(df.dismantlePipe(df.machines[2]),/Drain|Pause/);
// Existing terrain water at placement or legacy import is preserved exactly.
const e=new World(),ef=new Factory(e);ef.credits=2000;e.set(30,40,T.WATER);e.set(42,40,T.WATER);e.set(60,40,T.WATER);e.set(85,40,T.WATER);const eu=units(e,ef);
for(const [k,x] of [['pipe',30],['pipevalve',42],['watertank',60],['pump',85]])assert.equal(ef.place(k,x,40),null);
assert.equal(units(e,ef),eu);assert(ef.machines.filter(isPipe).every(m=>m.pipeWater===1));assert.equal(e.at(85,40),T.AIR);const trappedValve=ef.machines.find(m=>m.kind==='pipevalve');ef.setValve(trappedValve,true);for(let i=0;i<6;i++)ef.operate();assert.equal(trappedValve.pipeWater,1,'closed valve retains its internal water');assert.equal(units(e,ef),eu);
const trapped=new World(),tf=new Factory(trapped);trapped.grid.fill(T.STONE);trapped.set(50,50,T.WATER);const tc=tf.credits;assert.match(tf.place('pump',50,50),/displace water/);assert.equal(tf.credits,tc);assert.equal(trapped.at(50,50),T.WATER);
const old=new World(),of=new Factory(old);old.set(30,40,T.WATER);old.set(50,40,T.WATER);of.load({m:[{kind:'pipe',x:30,y:40},{kind:'pump',x:50,y:40}],credits:300});assert.equal(units(old,of),2);assert.equal(of.machines[0].pipeWater,1);assert.equal(of.machines[1].pumpClosed,false);
const snapshotCredits=of.credits,oldGrid=Array.from(old.grid);assert.throws(()=>of.load({m:[{kind:'watertank',x:30,y:40,pipeWater:33}],credits:999}),/Invalid stored water/);assert.equal(of.credits,snapshotCredits);assert.deepEqual(Array.from(old.grid),oldGrid);
assert.throws(()=>validateWaterNetworkSave(Array.from({length:PIPE_LIMIT+1},(_,i)=>({kind:'pipe',x:i,y:50}))),/network limit/);
assert.throws(()=>validateWaterNetworkSave(Array.from({length:TANK_LIMIT+1},(_,i)=>({kind:'watertank',x:i,y:50}))),/tank limit/);
assert.throws(()=>decodeFactorySave(JSON.stringify({grid:oldGrid,seed:1,factory:{m:[{kind:'watertank',x:30,y:40,pipeWater:33}]}}),W*H,Object.keys(T).length),/stored water/);
const limit=new Factory(new World());limit.credits=9999;limit.machines=Array.from({length:TANK_LIMIT},(_,i)=>({kind:'watertank',x:i*5,y:30}));assert.equal(limit.canPlace('watertank',100,80),'Water tank limit reached');
console.log('Alpha 0.49 valve isolation, pressure, real storage and drain, burst/repair, costs, placement, dismantle and save validation passed');
// Full timed cycles through speculative terrain worker and standard path.
function timedSetup(){
 const v=fixture();for(let x=10;x<=20;x++)v.w.set(x,39,T.STONE);for(let y=20;y<39;y++){v.w.set(10,y,T.STONE);v.w.set(20,y,T.STONE)}v.f.setValve(v.valve,true);
 const world=v.w,factory=v.f,dynamics=new Dynamics(world,factory),living=new LivingWorld(world,factory,dynamics),intelligence=new Intelligence(world,factory,dynamics,living),autonomy=new Autonomy(factory,intelligence),hybrid=createHybrid(world,factory,dynamics),structures=createStructures(world,factory),core=createCore(factory,dynamics,living,intelligence),cycle=createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core});
 return {...v,world,factory,dynamics,living,intelligence,autonomy,hybrid,structures,cycle}
}
let transport;const sync=createTerrainSync({spawn:()=>transport={packet:null,postMessage(m,transfer){assert(!this.packet);this.packet=structuredClone(m,{transfer})},flush(){const {id,state}=this.packet;this.packet=null;const w=restore(state);w.dirty=false;w.simulate();const next=snapshot(w);this.onmessage({data:structuredClone({id,state:next},{transfer:transferList(next)})})},terminate(){}}});sync.enable(true);
const x=timedSetup(),y=timedSetup();
for(let i=0;i<240;i++){
 assert.equal(sync.advance(y.world),'waiting');
 if(i===30)for(const v of [x,y])assert.equal(v.f.place('watertank',35,36),null);
 if(i===120)for(const v of [x,y])v.f.setValve(v.valve,false);
 if(i===180)for(const v of [x,y])v.pump.pumpClosed=true;
 transport.flush();x.world.simulate();assert.equal(sync.advance(y.world),i===30?'sync':'worker');
 for(const v of [x,y]){const random=Math.random;let seed=i+1;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};try{v.cycle.finish()}finally{Math.random=random}}
 assert(matches(x.world,snapshot(y.world)),'terrain parity '+i);assert.deepEqual(x.f.serialize(),y.f.serialize(),'water network parity '+i);
 if(i%12===0){for(const k of ['dynamics','structures','living','intelligence','autonomy'])assert.deepEqual(x[k].snapshot(),y[k].snapshot());assert.deepEqual(x.hybrid.stats(),y.hybrid.stats())}
}
assert.equal(sync.stats.stale,1);assert.equal(sync.stats.commits,239);assert.equal(x.f.cycle,40);assert(x.f.pipeDelivered>0);
console.log('Alpha 0.49 full 240-tick standard/worker water network parity, placement stale replay, valve change and pump isolation passed');

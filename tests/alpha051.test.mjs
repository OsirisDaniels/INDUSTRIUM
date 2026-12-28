import assert from 'node:assert/strict';
import {World,T,W,H} from '../js/world.js';
import {Factory,PRICES,DEMAND} from '../js/factory.js';
import {isPipe,isOil,isSteam,isTank,isValve,fluidMaterial,pipeTopology,PIPE_LIMIT,TANK_LIMIT,validateWaterNetworkSave} from '../js/pipes.js';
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
const total=(w,f,tile)=>w.grid.reduce((n,t)=>n+(t===tile),0)+f.machines.filter(m=>isPipe(m)&&fluidMaterial(m)===tile).reduce((n,m)=>n+m.pipeWater,0);
const balance=({w,f})=>[total(w,f,T.WATER),total(w,f,T.OIL),total(w,f,T.STEAM)];
const KINDS=[['steampump','steampipe','steamtank','steamvalve','steamoutlet'],['pump','pipe','watertank','pipevalve','pipeoutlet'],['oilpump','oilpipe','oiltank','oilvalve','oiloutlet']];
function fixture(){
 const w=new World(),f=new Factory(w);f.weather=false;f.credits=10000;
 assert.match(f.place('steampump',20,30),/Mine 25 ore/);f.mined=25;
 assert.equal(f.place('generator',10,10),null);
 for(const [row,kinds] of [[30,KINDS[0]],[37,KINDS[1]],[44,KINDS[2]]])for(const [i,x] of [20,29,35,41,47].entries())assert.equal(f.place(kinds[i],x,row),null,kinds[i]);
 for(let x=12;x<=18;x++){for(let y=22;y<=28;y++)w.set(x,y,T.STEAM);for(let y=32;y<=38;y++)w.set(x,y,T.WATER);for(let y=46;y<=52;y++)w.set(x,y,T.OIL)}
 const [generator,sp,si,st,sv,so,wp,wi,wt,wv,wo,op,oi,ot,ov,oo]=f.machines;
 return{w,f,sp,si,st,sv,so,wp,wi,wt,wv,wo,op,oi,ot,ov,oo}
}
// Transport-only boundary: terrain simulation deliberately not invoked. Each fluid conserved independently.
function cycles(v,n,drain=false){const b=balance(v);for(let i=0;i<n;i++){
 v.f.operate();
 if(drain)for(const row of [30,37,44]){const tile=v.w.at(51,row);if([T.STEAM,T.WATER,T.OIL].includes(tile)){const x=Array.from({length:180},(_,j)=>j+20).find(x=>v.w.at(x,row===30?5:row===37?6:7)===T.AIR);assert(x!==undefined);v.w.set(51,row,T.AIR);v.w.set(x,row===30?5:row===37?6:7,tile)}}
 assert.deepEqual(balance(v),b,'independent transport conservation cycle '+i);
}}
assert.deepEqual(KINDS[0].map(k=>PRICES[k]),[300,25,150,50,55]);assert.equal(DEMAND.steampump,9);
const a=fixture(),initial=balance(a);assert.deepEqual(initial,[49,49,49]);
for(const m of a.f.machines.filter(isPipe))assert(pipeTopology(a.f.machines).neighbors.get(m).every(n=>fluidMaterial(n)===fluidMaterial(m)));
for(const valve of [a.sv,a.wv,a.ov])a.f.setValve(valve,true);cycles(a,39);
for(const tank of [a.st,a.wt,a.ot]){assert.equal(tank.pipeWater,32);assert(tank.pipePressure>0)}
assert.equal(a.sv.pipePressure,0);assert.equal(a.so.pipePressure,0);assert.equal(a.f.steamDelivered,0);assert.equal(a.f.pipeDelivered,0);assert.equal(a.f.oilDelivered,0);
a.sp.pumpClosed=true;cycles(a,10);assert.equal(a.st.pipePressure,0);assert.equal(a.st.pipeWater,32);assert(a.wt.pipePressure>0||a.wt.pipeBurst);assert(a.ot.pipePressure>0||a.ot.pipeBurst);
a.wp.pumpClosed=true;a.op.pumpClosed=true;
const save=JSON.parse(JSON.stringify(a.f.serialize())),grid=Array.from(a.w.grid),w2=new World();w2.import(grid);const f2=new Factory(w2);f2.load(save);
assert.deepEqual(balance({w:w2,f:f2}),initial);assert.equal(f2.machines.find(m=>m.kind==='steamtank').pipeWater,32);assert(f2.machines.find(m=>m.kind==='steamvalve').valveClosed);assert.equal(f2.steamDelivered,0);
assert.equal(decodeFactorySave(JSON.stringify({grid,seed:1,factory:save}),W*H,Object.keys(T).length).factory.m.find(m=>m.kind==='steamtank').pipeWater,32);
const storedCash=a.f.credits;assert.match(a.f.dismantlePipe(a.st),/Drain stored steam/);assert.equal(a.f.credits,storedCash);
const sealed=a.f.machines.filter(m=>isPipe(m)&&isSteam(m)).reduce((n,m)=>n+m.pipeWater,0);a.f.setValve(a.sv,false);cycles(a,50,true);assert.equal(a.st.pipeWater,0);assert.equal(a.f.steamDelivered,sealed);assert.equal(a.f.pipeDelivered,0);assert.equal(a.f.oilDelivered,0);assert(a.wt.pipeWater>0);assert(a.ot.pipeWater>0);assert.deepEqual(balance(a),initial);
assert.equal(a.w.at(20,5),T.STEAM);const cash=a.f.credits;assert.match(a.f.dismantlePipe(a.st),/dismantled/);assert.equal(a.f.credits,cash);assert.deepEqual(balance(a),initial);
const b=fixture();b.wp.pumpClosed=true;b.op.pumpClosed=true;b.f.setValve(b.sv,true);b.st.integrity=90;cycles(b,54);assert(b.st.pipeBurst);assert.equal(b.f.steamBursts,1);assert.equal(b.f.oilBursts,0);assert.equal(b.f.pipeBursts,0);assert(b.st.pipeWater>0);assert.equal(b.w.at(b.st.x+1,b.st.y),T.STEAM);
assert.match(b.f.dismantlePipe(b.st),/Drain stored steam/);b.sp.pumpClosed=true;const retained=b.st.pipeWater,cash2=b.f.credits;assert.match(b.f.repair(b.st),/repaired/);assert.equal(b.f.credits,cash2-Math.max(8,Math.ceil(PRICES.steamtank*75/100)));assert.equal(b.st.pipeWater,retained);assert.equal(b.st.pipeBurst,false);
// Three-way mismatch and nearest-port blocking; neither wrongly aimed pump nor adjacent network may draw steam.
for(const [pump,pipe,source] of [['steampump','pipe',T.STEAM],['steampump','oilpipe',T.STEAM],['pump','steampipe',T.WATER],['oilpump','steampipe',T.OIL]]){
 const w=new World(),f=new Factory(w);f.mined=25;f.credits=5000;f.weather=false;
 for(const[k,x,y]of [['generator',10,10],[pump,20,30],[pipe,29,30]])assert.equal(f.place(k,x,y),null);
 w.set(19,30,source);w.set(19,31,T.VAPOUR);const v={w,f};cycles(v,3);
 assert.equal(f.diagnose(f.machines[1]).condition,'Pump fluid mismatch');assert.equal(w.at(19,30),source);assert.equal(w.at(19,31),T.VAPOUR);assert.equal(f.machines[2].pipeWater,0);
 const core=createCore(f,{pollutionPeak:0,heatPeak:0},{summary:()=>[],history:[]},{alerts:[]});assert(core.snapshot().issues.some(i=>/fluid mismatch/i.test(i.label)));
 assert.match(f.dismantlePipe(f.machines[2]),/Pause/);
}
const graph=pipeTopology([{kind:'steampipe',x:10,y:10},{kind:'pipe',x:10,y:15},{kind:'oilpipe',x:10,y:16},{kind:'steampipe',x:10,y:20}]);assert(graph.nodes.every(n=>graph.neighbors.get(n).length===0));
// Direct steam pump and valve axis, source specificity incl petroleum vapour.
const dw=new World(),df=new Factory(dw);df.mined=25;df.credits=5000;df.weather=false;
assert.equal(df.place('steampump',20,30),null);for(const [y,t]of [[29,T.VAPOUR],[30,T.STEAM],[31,T.WATER],[32,T.OIL]])dw.set(19,y,t);
const direct={w:dw,f:df},base=balance(direct);cycles(direct,2);assert.equal(dw.at(19,30),T.STEAM);assert.equal(df.place('generator',10,10),null);cycles(direct,1);assert.equal(dw.at(29,30),T.STEAM);assert.equal(dw.at(19,29),T.VAPOUR);assert.deepEqual(balance(direct),base);
assert.equal(df.place('steamvalve',29,30,1),null);const valve=df.machines.at(-1);assert.equal(valve.pipeWater,1);dw.set(18,30,T.STEAM);cycles(direct,2);assert.equal(df.diagnose(df.machines[0]).condition,'Pump valve blocked');df.rotateMachine(valve);df.setValve(valve,true);cycles(direct,2);assert.equal(dw.at(18,30),T.STEAM);assert.equal(valve.pipeWater,1);
df.setValve(valve,false);cycles(direct,1);assert.equal(dw.at(18,30),T.AIR);assert.equal(valve.pipeWater,2);
const p=new World(),pf=new Factory(p);pf.mined=25;pf.credits=5000;
for(const [x,t]of [[30,T.STEAM],[42,T.STEAM],[60,T.STEAM],[85,T.STEAM],[100,T.WATER],[110,T.OIL],[120,T.VAPOUR]])p.set(x,40,t);
const pb=balance({w:p,f:pf});for(const[k,x]of [['steampipe',30],['steamvalve',42],['steamtank',60],['steampump',85]])assert.equal(pf.place(k,x,40),null);assert.deepEqual(balance({w:p,f:pf}),pb);
for(const x of [100,110,120])assert.match(pf.place('steampipe',x,40),/incompatible/);assert.equal(p.at(120,40),T.VAPOUR);pf.sell();assert.deepEqual(balance({w:p,f:pf}),pb);
const trap=new World(),tf=new Factory(trap);tf.mined=25;trap.grid.fill(T.STONE);trap.set(50,50,T.STEAM);assert.match(tf.place('steampump',50,50),/displace steam/);assert.equal(trap.at(50,50),T.STEAM);
const old=new World(),of=new Factory(old);old.set(30,40,T.WATER);old.set(50,40,T.OIL);of.load({m:[{kind:'pipe',x:30,y:40},{kind:'oilpipe',x:50,y:40},{kind:'pipevalve',x:60,y:40,pipeWater:2,valveClosed:true},{kind:'oiltank',x:70,y:40,pipeWater:15}],credits:500});assert.deepEqual(balance({w:old,f:of}),[3,16,0]);assert.equal(of.steamDelivered,0);assert.equal(of.steamBursts,0);assert(of.machines[2].valveClosed);
const unchanged=Array.from(old.grid);assert.throws(()=>of.load({m:[{kind:'steamtank',x:30,y:40,pipeWater:33}],credits:999}),/Invalid stored steam/);assert.deepEqual(Array.from(old.grid),unchanged);assert.equal(of.credits,500);
old.set(90,40,T.STEAM);assert.throws(()=>validateWaterNetworkSave([{kind:'oilpipe',x:90,y:40}],old.grid),/Incompatible liquid/);
assert.throws(()=>validateWaterNetworkSave(Array.from({length:PIPE_LIMIT+1},(_,i)=>({kind:['pipe','oilpipe','steampipe'][i%3],x:i,y:50}))),/network limit/);
assert.throws(()=>validateWaterNetworkSave(Array.from({length:TANK_LIMIT+1},(_,i)=>({kind:['watertank','oiltank','steamtank'][i%3],x:i,y:50}))),/tank limit/);
// Phase boundary: trapped aged terrain steam converts to water; sealed units do not age.
// No heat or sand here: combined steam+water units remain constant across this existing conversion.
const phase=new World(),phaseFactory=new Factory(phase);phaseFactory.mined=25;phaseFactory.credits=5000;
for(let x=39;x<=41;x++)for(let y=39;y<=41;y++)phase.set(x,y,T.STONE);
phase.set(40,40,T.STEAM);phase.age[40*W+40]=82;assert.equal(phaseFactory.place('steamtank',60,40),null);phaseFactory.machines[0].pipeWater=4;
const phaseBefore=balance({w:phase,f:phaseFactory});phase.simulate();assert.equal(phase.at(40,40),T.WATER);assert.equal(phaseFactory.machines[0].pipeWater,4);
const phaseAfter=balance({w:phase,f:phaseFactory});assert.equal(phaseAfter[0]+phaseAfter[2],phaseBefore[0]+phaseBefore[2]);assert.equal(phaseAfter[2],phaseBefore[2]-1);
console.log('Alpha 0.51 sealed steam/water/oil transport conservation, isolation, pressure, leaks, repairs, placement, old/new saves, phase accounting and limits passed');
function timed(){
 const v=fixture();for(let x=11;x<=20;x++)for(const y of [21,29,39,53])v.w.set(x,y,T.STONE);for(let y=21;y<=53;y++){v.w.set(11,y,T.STONE);if(![30,37,44].includes(y))v.w.set(20,y,T.STONE)}
 const world=v.w,factory=v.f,dynamics=new Dynamics(world,factory),living=new LivingWorld(world,factory,dynamics),intelligence=new Intelligence(world,factory,dynamics,living),autonomy=new Autonomy(factory,intelligence),hybrid=createHybrid(world,factory,dynamics),structures=createStructures(world,factory),core=createCore(factory,dynamics,living,intelligence),cycle=createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core});
 factory.setValve(v.sv,true);return{...v,world,factory,dynamics,living,intelligence,autonomy,hybrid,structures,cycle}
}
let transport;const sync=createTerrainSync({spawn:()=>transport={packet:null,postMessage(m,transfer){assert(!this.packet);this.packet=structuredClone(m,{transfer})},flush(){const {id,state}=this.packet;this.packet=null;const w=restore(state);w.dirty=false;w.simulate();const next=snapshot(w);this.onmessage({data:structuredClone({id,state:next},{transfer:transferList(next)})})},terminate(){}}});sync.enable(true);
const x=timed(),y=timed();
for(let i=0;i<240;i++){
 assert.equal(sync.advance(y.world),'waiting');
 if(i===30)for(const v of [x,y])assert.equal(v.f.place('steamtank',35,24),null);
 if(i===120)for(const v of [x,y])v.f.setValve(v.sv,false);
 if(i===180)for(const v of [x,y])v.sp.pumpClosed=true;
 transport.flush();x.world.simulate();assert.equal(sync.advance(y.world),i===30?'sync':'worker');
 for(const v of [x,y]){const random=Math.random;let seed=i+1;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};try{v.cycle.finish()}finally{Math.random=random}}
 assert(matches(x.world,snapshot(y.world)),'terrain parity '+i);assert.deepEqual(x.f.serialize(),y.f.serialize(),'steam network parity '+i);
 if(i%12===0){for(const k of ['dynamics','structures','living','intelligence','autonomy'])assert.deepEqual(x[k].snapshot(),y[k].snapshot());assert.deepEqual(x.hybrid.stats(),y.hybrid.stats())}
}
assert.equal(sync.stats.stale,1);assert.equal(sync.stats.commits,239);assert.equal(x.f.cycle,40);assert(x.f.steamDelivered>0);
console.log('Alpha 0.51 exact full 240 committed ticks steam/water/oil parity, live phase evolution, stale placement, valve switch and pump pause passed');

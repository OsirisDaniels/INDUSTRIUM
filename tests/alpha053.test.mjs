import assert from 'node:assert/strict';
import {World,W,H,T} from '../js/world.js';
import {Factory} from '../js/factory.js';
import {createStructures} from '../engine/structures.js';
import {createHybrid} from '../engine/hybrid.js';
import {buildPressureReport} from '../engine/pressure-debug.js';
import {decodeFactorySave} from '../engine/save-transfer.js';
const w=new World(),f=new Factory(w);f.credits=10000;f.mined=25;f.weather=false;
for(const [k,x,y] of [['generator',10,10],['pump',20,30],['pipe',29,30],['pipevalve',35,30],['watertank',41,30],['pipeoutlet',47,30],['oilpump',20,50],['steampipe',29,50],['oilpipe',35,50],['steamoutlet',41,50]])assert.equal(f.place(k,x,y),null);
const [g,p,seg,valve,tank,out,oil,steam,op,so]=f.machines;
p.pumpClosed=true;seg.pipePressure=70;seg.pipeWater=3;f.setValve(valve,true);valve.pipeWater=2;tank.pipeWater=5;out.pipeWater=1;
steam.pipePressure=15;steam.pipeWater=2;op.pipeWater=3;so.pipeBurst=true;w.set(19,50,T.OIL);w.set(51,30,T.STONE);
const st=createStructures(w,f),hy=createHybrid(w,f,{});const serialize=()=>JSON.stringify({grid:Array.from(w.grid),factory:f.serialize(),struct:st.snapshot(),hybrid:hy.stats()});const before=serialize(),r=buildPressureReport(f,st,hy);assert.equal(serialize(),before);
const water=r.components.filter(c=>c.fluid==='Water');assert.equal(water.length,3);assert.equal(water.find(c=>c.nodes[0].x===29).pressure,70);assert.equal(water.find(c=>c.nodes[0].x===35).nodes[0].closed,true);assert.equal(water.find(c=>c.nodes[0].x===41).outlets,0);assert.equal(water.find(c=>c.nodes[0].x===41).freeStorage,27);assert.equal(r.unmatched.find(p=>p.kind==='oilpump').condition,'Pump fluid mismatch');assert.equal(r.unmatched.find(p=>p.kind==='oilpump').inlet.fluid,'Steam');assert(r.components.every(c=>c.nodes.every(n=>n.name.startsWith(c.fluid))));assert.equal(r.components.find(c=>c.nodes[0].kind==='steamoutlet').nodes[0].burst,true);
assert.equal(r.components.find(c=>c.nodes[0].x===29&&c.fluid==='Water').pumps[0].condition,'Pump stopped');
assert.deepEqual(buildPressureReport(f,st,hy),r);st.enabled=false;hy.enabled=false;assert.equal(buildPressureReport(f,st,hy).terrain.enabled,false);assert.equal(buildPressureReport(f,st,hy).terrain.hybridEnabled,false);
const grid=w.grid.slice(),ages=w.age.slice(),hyBefore=hy.stats();for(let i=0;i<80;i++)hy.step();assert.deepEqual(w.grid,grid);assert.deepEqual(w.age,ages);assert.deepEqual(hy.stats(),hyBefore);
const pw=new World(),pf=new Factory(pw);for(let y=95;y<=105;y++)for(let x=99;x<=101;x++)pw.set(x,y,T.STONE);for(let y=96;y<=104;y++)pw.set(100,y,T.WATER);const ps=createStructures(pw,pf);for(let i=0;i<600;i++)ps.step();const psBefore=JSON.stringify(ps.snapshot()),samples=ps.pressureDiagnostics();assert(samples.length>0&&samples.length<=8);assert(samples.every(v=>v.score>100&&v.x===100));assert.equal(JSON.stringify(ps.snapshot()),psBefore);ps.enabled=false;assert.deepEqual(ps.pressureDiagnostics(),[]);
console.log('Alpha 0.53 diagnostics read-only, three-fluid components, closed/burst cuts, blocked outlet, real stored units and mismatch, hybrid off verified');
// Original manual legacy imports preserve the old rectangle and explicit career/creative flags;
// current transfer preserves all serialized factory details and slots use the same decoder.
for(const creative of [false,true]){
 const legacy=Array(160*120).fill(T.AIR);legacy[45*160+30]=T.ORE;legacy[50*160+40]=T.WATER;
 const old=new World();assert(old.import(legacy));const factory=new Factory(old);factory.load({m:[{kind:'generator',x:12,y:30}],money:987,ore:12,creative});
 assert.equal(factory.creative,creative);assert.equal(factory.credits,987);assert.equal(factory.ore,12);assert.equal(old.at(30,45),T.ORE);assert.equal(old.at(40,50),T.WATER);
 const data={version:7,seed:42,grid:Array.from(old.grid),factory:factory.serialize()};const decoded=decodeFactorySave(JSON.stringify(data),W*H,Object.keys(T).length);const current=new World();assert(current.import(decoded.grid));const restored=new Factory(current);restored.load(decoded.factory);
 assert.equal(restored.creative,creative);assert.deepEqual(current.grid,old.grid);assert.deepEqual(restored.serialize(),factory.serialize());
}
for(const seed of [7,42,123]){
 const a=new World(),b=new World();a.generate(seed);b.generate(seed);b.chunked=false;
 for(let i=0;i<110;i++){if(i===45){a.chunked=false;a.chunkEpoch=-1}if(i===70){a.chunked=true;a.chunkEpoch=-1}a.simulate();b.simulate();assert.deepEqual(a.grid,b.grid);assert.deepEqual(a.age,b.age)}
}
console.log('Alpha 0.53 explicit legacy/current Career and Creative save transfer, 330 full-vs-chunk ticks and toggles verified');

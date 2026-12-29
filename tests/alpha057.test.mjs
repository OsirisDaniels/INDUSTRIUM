import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const base=process.env.TERRAIN_BASELINE;
if(!base)throw Error('Set TERRAIN_BASELINE to exact Build 0.56 checkout');
const load=async root=>{
 const url=pathToFileURL(resolve(root)+'/').href;
 const [{World,T,W,H},{Factory},{Dynamics},{LivingWorld},{Intelligence},{Autonomy},{createCore},{createHybrid},{createStructures},{createSimulationCycle},{populateRenderFixture,canonicalRenderState,seededCycle},{snapshot,restore,matches,apply}]=await Promise.all(['js/world.js','js/factory.js','engine/dynamics.js','engine/living.js','engine/intelligence.js','engine/autonomy.js','engine/core.js','engine/hybrid.js','engine/structures.js','engine/simulation-cycle.js','engine/render-lab-runtime.js','engine/terrain-state.js'].map(p=>import(url+p)));
 return {World,T,W,H,snapshot,restore,matches,apply,createFixture(mode){
  const world=new World(),factory=new Factory(world);populateRenderFixture(world,factory,mode);
  const dynamics=new Dynamics(world,factory),living=new LivingWorld(world,factory,dynamics),intelligence=new Intelligence(world,factory,dynamics,living),autonomy=new Autonomy(factory,intelligence),core=createCore(factory,dynamics,living,intelligence),hybrid=createHybrid(world,factory,dynamics),structures=createStructures(world,factory),cycle=createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core});
  const systems={world,factory,dynamics,living,intelligence,autonomy,core,hybrid,structures,cycle};
  return {...systems,step(measure,terrain){seededCycle(cycle.count,()=>{(terrain||(()=>world.simulate()))();cycle.finish(measure)})},state(){return canonicalRenderState(systems)}};
 }};
};
const old=await load(base),current=await load('.');
const {W,H,T}=old;
const digest=s=>createHash('sha256').update(s).digest('hex');
const arrays=['grid','age','blocks','activeChunks'];
const fields=['tick','seed','generated','chunked','chunkEpoch','chunkVisits','chunkSkips','dirty'];
function exact(a,b,label){for(const k of arrays.concat(fields))assert.deepEqual(a[k],b[k],label+' '+k)}
function sameFixture(a,b,label){assert.equal(digest(a.state()),digest(b.state()),label)}
function seeded(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
// Generated worlds, sparse/dense and cross-chunk edge fixtures. All bytes and
// counters (not just rendered terrain) must agree after EACH canonical tick.
for(const seed of [1,73,137,4294967295]){
 const a=new old.World(),b=new current.World();a.generate(seed);b.generate(seed);
 const rnd=seeded(seed);
 for(let step=0;step<144;step++){
  if(step%9===0){
   const y=1+Math.floor(rnd()*(H-2)),x=Math.floor(rnd()*W),material=Math.floor(rnd()*26);
   for(const w of [a,b]){w.set(x,y,material);w.block(Math.min(W-1,x+1),y,step%18===0);w.set(Math.max(0,x-1),Math.min(H-1,y+1),T.WATER)}
  }
  if(step%11===0){
   // Legacy writers bypass wake; compare the exact 12-tick reconciliation.
   const x=(Math.floor(rnd()*15)*16),y=(1+Math.floor(rnd()*8))*16,i=y*W+x;
   for(const w of [a,b]){w.grid[i]=step%22===0?T.FIRE:T.OIL;w.age[i]=step%22===0?17:99;w.blocks[i]=0}
  }
  if(step===36||step===71){for(const w of [a,b]){w.chunked=!w.chunked;w.chunkEpoch=-1}}
  if(step===90){const save=old.snapshot(a);old.apply(a,save);current.apply(b,save);b.dirty=a.dirty}
  a.dirty=b.dirty=false;a.simulate();b.simulate();exact(a,b,'generated '+seed+' '+step);
 }
}
// All tiles, blocked positions, both outer rows, edge columns and chunk seams.
// Explicit near-expiry gas ages, raw unknown byte treated as non-static, and
// wet/hot neighboring conversions exercise every original classification.
for(const chunked of [true,false]){
 const a=new old.World(),b=new current.World();
 for(const w of [a,b]){
  w.chunked=chunked;
  for(let m=0;m<26;m++)for(const x of [0,15,16,31,32,239]){
   const y=3+m*5;w.set(x,y,m);w.set(x,y+1,T.STONE);
   w.age[y*W+x]=m===T.FIRE?17:m===T.STEAM?82:m===T.VAPOUR?125:2;
   if(m%4===0)w.block(x,y+2,true);
   w.set(x,y-1,m===T.OIL||m===T.FUEL?T.LAVA:T.WATER);
  }
  w.grid[0]=T.WATER;w.grid[W*(H-1)+W-1]=T.LAVA;
  w.grid[W*145+16]=255;w.grid[W*155+239]=T.ACID;
  w.refreshChunks();
 }
 exact(a,b,'initial seam occupancy');
 for(let i=0;i<180;i++){a.dirty=b.dirty=false;a.simulate();b.simulate();exact(a,b,'seams '+chunked+' '+i)}
}
// In a mostly empty world, entering a later newly woken span must not miss
// that span even if it was inactive at start; same-chunk wake dedup must retain
// all adjacent chunk marks and blocked moves must leave them unchanged.
for(const reverse of [false,true]){
 const a=new old.World(),b=new current.World();
 for(const w of [a,b]){w.tick=reverse?0:1;w.set(reverse?16:15,32,T.OIL);w.set(reverse?16:15,33,T.STONE);w.refreshChunks();w.activeChunks.fill(0);w.activeChunks[2*15+(reverse?1:0)]=1;w.chunkEpoch=w.tick}
 for(let i=0;i<36;i++){a.simulate();b.simulate();exact(a,b,'woken scan '+reverse+' '+i)}
}
// Full downstream stress progression, factory direct terrain mutation, pipe
// valve toggles, canonical save round-trip and warmed terrain snapshot reload.
const a=old.createFixture('stress'),b=current.createFixture('stress');sameFixture(a,b,'stress initial');
for(let i=0;i<312;i++){
 for(const f of [a,b]){
  if(i===48)f.factory.setValve(f.factory.machines.find(m=>m.kind==='pipevalve'),true);
  if(i===72)f.factory.setValve(f.factory.machines.find(m=>m.kind==='pipevalve'),false);
  if(i===90)f.world.grid[W*22+78]=T.VAPOUR;
  if(i===126){f.world.chunked=false;f.world.chunkEpoch=-1}
  if(i===162){f.world.chunked=true;f.world.chunkEpoch=-1}
  if(i===210){const s=JSON.parse(JSON.stringify(f.factory.serialize()));f.factory.load(s)}
 }
 a.step();b.step();exact(a.world,b.world,'stress terrain '+i);
 if(i%6===5)sameFixture(a,b,'stress downstream '+i);
}
assert.deepEqual(a.core.snapshot(),b.core.snapshot());assert.deepEqual(a.factory.pendingEvents,b.factory.pendingEvents);
// Benchmark the real stress simulation, not a shortcut or reduced work.
// Warm-up one pair, then six reversed pairs of 240 ticks; timing is informational.
function sample(impl){
 const f=impl.createFixture('stress');let terrainMs=0,downstreamMs=0;
 const start=performance.now();
 for(let i=0;i<240;i++)f.step((label,fn)=>{const t=performance.now();fn();downstreamMs+=performance.now()-t},()=>{const t=performance.now();f.world.simulate();terrainMs+=performance.now()-t});
 const totalMs=performance.now()-start;
 return {totalMs,terrainMs,downstreamMs,final:digest(f.state())};
}
sample(old);sample(current);
const rounds=[];
for(let r=0;r<6;r++){const pair={};for(const key of r%2===0?['baseline','candidate']:['candidate','baseline'])pair[key]=sample(key==='baseline'?old:current);assert.equal(pair.baseline.final,pair.candidate.final);rounds.push(pair)}
const median=a=>{const t=[...a].sort((x,y)=>x-y);return(t[2]+t[3])/2};
const summary=Object.fromEntries(['baseline','candidate'].map(key=>[key,Object.fromEntries(['terrainMs','totalMs','downstreamMs'].map(field=>[field,median(rounds.map(r=>r[key][field]))]))]));
console.log('CPU-only Build 0.56→0.57 matched stress benchmark (not physical FPS)',JSON.stringify({rounds,summary}));
console.log('Build 0.57 differential PASS: 1,320 canonical ticks checked individually, generated/direct edits, all material seams, chunk toggles/wake, save reload and full 160-machine stress with exact downstream and benchmark checksums.');

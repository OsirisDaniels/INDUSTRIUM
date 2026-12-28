import assert from 'node:assert/strict';
import {World,T,W} from '../js/world.js';
import {Factory} from '../js/factory.js';
import {Dynamics} from '../engine/dynamics.js';
import {LivingWorld} from '../engine/living.js';
import {Intelligence} from '../engine/intelligence.js';
import {Autonomy} from '../engine/autonomy.js';
import {createCore} from '../engine/core.js';
import {createHybrid} from '../engine/hybrid.js';
import {createStructures} from '../engine/structures.js';
import {createPlayer} from '../engine/player.js';
import {createSimulationCycle} from '../engine/simulation-cycle.js';
import {createTerrainSync} from '../engine/terrain-sync.js';
import {snapshot,restore,transferList,matches} from '../engine/terrain-state.js';
function fakeWorker(){
 let packet=null;return {
  postMessage(m,transfer){assert.equal(packet,null,'only one outstanding request');packet=structuredClone(m,{transfer})},
  flush(change){const {id,state}=packet;packet=null;const w=restore(state);w.dirty=false;w.simulate();const next=snapshot(w);change?.(next);this.onmessage({data:structuredClone({id,state:next},{transfer:transferList(next)})})},
  terminate(){this.dead=true},fail(){this.onerror({message:'unsupported worker',preventDefault(){}})}
 };
}
let worker,now=0;const sync=createTerrainSync({spawn:()=>worker=fakeWorker(),clock:()=>now,timeout:20});
const w=new World();w.generate(42);assert.equal(sync.enabled,false);assert.equal(sync.advance(w),'sync');
sync.enable(true);const initial=snapshot(w);const array=w.grid;
assert.equal(sync.advance(w),'waiting');assert.equal(sync.advance(w),'waiting');assert.ok(matches(w,initial));
worker.flush();assert.equal(sync.advance(w),'worker');assert.equal(w.grid,array);assert.equal(w.tick,2);
assert.equal(sync.advance(w),'waiting');w.grid[20*W+20]=T.WATER;const edited=restore(snapshot(w));edited.simulate();worker.flush();assert.equal(sync.advance(w),'sync');assert.ok(matches(w,snapshot(edited)));assert.equal(sync.stats.stale,1);
assert.equal(sync.advance(w),'waiting');const old=worker;sync.cancel();w.generate(99);const reset=snapshot(w);old.flush();assert.ok(matches(w,reset));assert.equal(sync.advance(w),'waiting');worker.flush();assert.equal(sync.advance(w),'worker');assert.equal(w.tick,1);
assert.equal(sync.advance(w),'waiting');now=30;assert.equal(sync.advance(w),'sync');assert.equal(sync.enabled,false);assert.match(sync.stats.error,/timed out/);assert.equal(w.tick,2);
sync.enable(true);assert.equal(sync.advance(w),'waiting');worker.flush(s=>s.tick+=1);assert.equal(sync.advance(w),'sync');assert.match(sync.stats.error,/Invalid/);assert.equal(w.tick,3);
sync.enable(true);assert.equal(sync.advance(w),'waiting');worker.fail();assert.equal(sync.advance(w),'sync');assert.equal(w.tick,4);assert.equal(sync.enabled,false);
sync.enable(true);assert.equal(sync.advance(w),'waiting');const faster=worker;assert.equal(sync.advance(w,false),'sync');assert.equal(w.tick,5);faster.flush();assert.equal(w.tick,5);assert.equal(sync.enabled,true);
const unavailable=createTerrainSync({spawn:()=>{throw Error('Worker unavailable')}});unavailable.enable(true);assert.equal(unavailable.advance(w),'sync');assert.equal(w.tick,6);
function setup(){
 const world=new World();world.generate(137);const factory=new Factory(world);factory.credits=10000;factory.mined=100;factory.refined=30;
 for(const [kind,x,y] of [['generator',10,76],['drill',20,100],['pump',30,110],['furnace',40,90],['belt',47,90],['storage',55,90],['wind',65,75]]){
  assert.equal(factory.place(kind,x,y),null);world.paint(x+2,y+2,T.ORE,2);
 }
 factory.ore=30;factory.planSupply(factory.supplyOffers()[0].id);factory.setPlanAuto(true);
 const dynamics=new Dynamics(world,factory),living=new LivingWorld(world,factory,dynamics),intelligence=new Intelligence(world,factory,dynamics,living),autonomy=new Autonomy(factory,intelligence),hybrid=createHybrid(world,factory,dynamics),structures=createStructures(world,factory),core=createCore(factory,dynamics,living,intelligence),player=createPlayer(world);player.spawn();
 const saves=[],events=[];
 const cycle=createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core,hooks:{delivery:()=>saves.push({tick:world.tick,cycle:factory.cycle,living:living.cycle,intelligence:intelligence.cycle,credits:factory.credits}),event:msg=>events.push(msg)}});
 return {world,factory,dynamics,living,intelligence,autonomy,hybrid,structures,core,player,cycle,saves,events};
}
const a=setup(),b=setup();let transport;
const s=createTerrainSync({spawn:()=>transport=fakeWorker()});s.enable(true);
for(let i=0;i<360;i++){
 assert.equal(s.advance(b.world),'waiting');
 assert.equal(b.cycle.count,i,'no downstream cycle until terrain commit');
 // The engineer reads only the committed terrain even while the worker is outstanding.
 for(const v of [a,b]){v.player.setInput(i%80<40?1:-1);if(i%50===0)v.player.jump();v.player.step(16)}
 // Deliberately interleave machine placement and both public and direct material writes.
 if(i===40)for(const v of [a,b])assert.equal(v.factory.place('generator',90,75),null);
 if(i===80)for(const v of [a,b])v.world.grid[60*W+100]=T.WATER;
 if(i===120)for(const v of [a,b])v.world.paint(120,60,T.SAND,4);
 if(i===160)for(const v of [a,b])v.world.dirty=false; // rendering alone must not invalidate
 if(i===200)for(const v of [a,b]){v.world.chunked=false;v.world.chunkEpoch=-1}
 transport.flush();a.world.simulate();assert.equal(s.advance(b.world),[40,80,120,200].includes(i)?'sync':'worker');
 const rand=Math.random;const finish=v=>{let seed=i+1;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};try{v.cycle.finish()}finally{Math.random=rand}};finish(a);finish(b);
 assert.ok(matches(a.world,snapshot(b.world)),'terrain at '+i);
 assert.deepEqual(a.factory.serialize(),b.factory.serialize(),'factory at '+i);
 assert.deepEqual(a.player.snapshot(),b.player.snapshot(),'engineer at '+i);
 if(i%12===0){
  assert.deepEqual(a.dynamics.snapshot(),b.dynamics.snapshot());
  assert.deepEqual(a.structures.snapshot(),b.structures.snapshot());
  assert.deepEqual(a.hybrid.stats(),b.hybrid.stats());
  assert.deepEqual(a.living.snapshot(),b.living.snapshot());
  assert.deepEqual(a.autonomy.snapshot(),b.autonomy.snapshot());
  assert.deepEqual(a.intelligence.snapshot(),b.intelligence.snapshot());
 }
}
assert.equal(s.stats.commits,356);assert.equal(s.stats.stale,4);assert.equal(b.world.tick,360);assert.equal(b.factory.cycle,60);assert.equal(b.factory.supplyDelivered,1);assert.equal(b.factory.economy.round,2);
assert.deepEqual(a.saves,b.saves);assert.equal(b.saves.length,1);assert.equal(b.saves[0].tick,6);assert.equal(b.saves[0].living,1);assert.equal(b.saves[0].intelligence,1);assert.deepEqual(a.events,b.events);
console.log('PASS 360 synchronized ticks, 60 factory cycles, player collision, direct edits, placement, chunk change, save boundary, cancellation, timeout, error and stale reply fallback');

import assert from 'node:assert/strict';
import {World,T} from '../js/world.js';
import {createProfiler} from '../engine/profiler.js';
import {snapshot,restore,transferList,advance} from './world-worker-protocol.js';
let clock=0;const p=createProfiler(()=>clock);
p.start();p.add('Terrain physics',10);p.frame(0,12,10);clock=20;p.frame(20,4,0);
assert.equal(p.result().fps,50);assert.equal(p.result().p95,20);
assert.equal(p.result().stages.find(s=>s.label==='Terrain physics').ms,10);
clock=10000;assert.equal(p.frame(clock,4,0),true);assert.equal(p.active,false);
p.start();assert.equal(p.result().frames,0);p.stop();p.add('Terrain physics',100);assert.equal(p.result().stages[0].ms,0);
for(const seed of [42,137,2026]){
 const a=new World();a.generate(seed);const state=snapshot(a);
 const b=restore(structuredClone(state,{transfer:transferList(state)}));
 assert.equal(state.grid.byteLength,0);assert.equal(a.grid.byteLength,38400);
 for(let i=0;i<60;i++){
  const commands=[{kind:'paint',x:20+i,y:65,material:T.WATER,radius:2},{kind:'block',x:80,y:70,on:i%2===0},{kind:'set',x:110,y:50,material:T.SAND}];
  advance(a,commands,2);advance(b,commands,2);
  assert.deepEqual(snapshot(a),snapshot(b));
 }
 const prior=snapshot(a);assert.throws(()=>advance(a,[{kind:'set',x:2,y:3,material:T.WATER},{kind:'paint',x:4,y:5,material:T.WATER,radius:99}],1));
 assert.deepEqual(snapshot(a),prior);assert.throws(()=>advance(a,[],5));
}
console.log('PASS bounded profiling, state transfer, 360 deterministic ticks, command validation');

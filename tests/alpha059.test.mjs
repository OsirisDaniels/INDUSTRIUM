import assert from 'node:assert/strict';
import {addFrameCredit,drainPacedTicks,tickPeriod,MAX_BACKLOG_MS,MAX_TICKS_PER_FRAME,STABLE_STEP_MS} from '../engine/simulation-clock.js';
import {createPerformance} from '../engine/performance.js';
import {World,T} from '../js/world.js';
import {Factory} from '../js/factory.js';
import {Dynamics} from '../engine/dynamics.js';
import {LivingWorld} from '../engine/living.js';
import {Intelligence} from '../engine/intelligence.js';
import {Autonomy} from '../engine/autonomy.js';
import {createCore} from '../engine/core.js';
import {createHybrid} from '../engine/hybrid.js';
import {createStructures} from '../engine/structures.js';
import {createSimulationCycle} from '../engine/simulation-cycle.js';
import {populateRenderFixture,canonicalRenderState,seededCycle} from '../engine/render-lab-runtime.js';

assert.equal(addFrameCredit(0,5000),100);assert.equal(addFrameCredit(199,100),MAX_BACKLOG_MS);
assert.equal(addFrameCredit(7,-2),7);assert.equal(tickPeriod(48,4),12);
let clock=0,commits=0;
let r=drainPacedTicks({credit:48,step:48,speed:4,steps:2,clock:()=>clock,advance:()=>{clock+=5;return 'sync'},finish:()=>commits++});
assert.equal(r.commits,3);assert.equal(r.credit,12);assert.equal(commits,3);assert.equal(clock,15,'no fourth tick begins after CPU budget exceeded');
r=drainPacedTicks({credit:r.credit,step:48,speed:4,steps:2,clock:()=>clock,advance:()=>{clock+=5;return 'sync'},finish:()=>commits++});
assert.equal(r.commits,1);assert.equal(r.credit,0);assert.equal(commits,4,'last due tick committed on next frame instead of lost on partial batch');
r=drainPacedTicks({credit:200,step:48,speed:4,steps:99,clock:()=>0,advance:()=> 'sync',finish:()=>{}});
assert.equal(r.commits,MAX_TICKS_PER_FRAME);assert.equal(r.credit,104);
r=drainPacedTicks({credit:48,step:48,speed:1,steps:2,clock:()=>0,advance:()=> 'waiting',finish:()=>{throw Error('Waiting must not finish')}});
assert(r.waiting);assert.equal(r.credit,48);assert.equal(r.commits,0);
r=drainPacedTicks({credit:48,step:48,speed:4,steps:2,allowed:()=>false,advance:()=>{throw Error('Paused must not advance')},finish:()=>{}});
assert.equal(r.credit,48);assert.equal(r.commits,0);
assert.throws(()=>drainPacedTicks({credit:48,step:0,advance:()=> 'sync',finish:()=>{}}),/Invalid/);
// Reproduce preceding batch accounting exactly under deterministic CPU load.
function preceding(credit,step,speed,max,cost){
 let elapsed=0,count=0,ticks=0;
 while(credit>=step&&count<max&&elapsed<12){for(let s=0;s<speed;s++){if(s===0){credit-=step;count++}elapsed+=cost;ticks++;if(elapsed>12)break}}
 return {credit,commits:ticks}
}
function pacedRun({speed,step=48,cost=5,old=false,frames=360,delta=1000/60,steps=2}){
 let credit=0,commits=0;
 for(let n=0;n<frames;n++){
  credit=addFrameCredit(credit,delta);
  let now=0;
  const q=old?preceding(credit,step,speed,steps,cost):drainPacedTicks({credit,step,speed,steps,clock:()=>now,advance:()=>{now+=cost;return 'sync'},finish:()=>{}});
  credit=q.credit;commits+=q.commits;
 }
 return {commits,credit}
}
const old4=pacedRun({speed:4,old:true}),new4=pacedRun({speed:4});assert.equal(old4.commits,375);assert(new4.commits>=499&&new4.commits<=500);assert(new4.credit<12.000001);
const old2=pacedRun({speed:2,cost:13,old:true}),new2=pacedRun({speed:2,cost:13});assert.equal(old2.commits,125);assert(new2.commits>=249&&new2.commits<=250);
const old1=pacedRun({speed:1,old:true}),new1=pacedRun({speed:1});assert.deepEqual(old1,new1,'normal 1x cadence remains same');
const overloaded=pacedRun({speed:4,cost:13});assert(overloaded.commits<=360);assert(overloaded.credit<=MAX_BACKLOG_MS&&overloaded.credit>=0);
// The graphics profile still chooses existing rates by default. Stable pace
// is opt-in, retains graphics intervals, respects battery-saving override.
for(const mobile of [false,true]){
 const p=createPerformance(mobile);
 for(const [mode,step] of [['full',40],['balanced',48],['fast',65],['ultra',85]]){
  p.setMode(mode);const normal=p.config(false),stable=p.config(false,true),battery=p.config(true,true);
  assert.equal(normal.simStep,step);assert.equal(stable.simStep,STABLE_STEP_MS);assert.equal(stable.steps,2);
  for(const field of ['terrainMs','machineMs','fxMs','hudMs','name'])assert.equal(stable[field],normal[field]);
  assert.equal(battery.simStep,Math.max(65,step));assert.equal(battery.steps,1);
 }
 p.setMode('auto');for(let i=0;i<310;i++)p.report(20,12,8,i*34,34);assert.equal(p.name,'Ultra');assert.equal(p.config(false,true).simStep,48);assert.equal(p.config(true,true).simStep,85);
}
// Compare full canonical simulation after the same number of commits, with
// partial batches, factory cycles and pipe/terrain edits applied by tick.
function fixture(){
 const world=new World(),factory=new Factory(world);populateRenderFixture(world,factory,'stress');
 const dynamics=new Dynamics(world,factory),living=new LivingWorld(world,factory,dynamics),intelligence=new Intelligence(world,factory,dynamics,living),autonomy=new Autonomy(factory,intelligence),core=createCore(factory,dynamics,living,intelligence),hybrid=createHybrid(world,factory,dynamics),structures=createStructures(world,factory),cycle=createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core});
 return {world,factory,dynamics,living,intelligence,autonomy,core,hybrid,structures,cycle};
}
function terrain(f){if(f.world.tick===48)f.factory.setValve(f.factory.machines.find(m=>m.kind==='pipevalve'),true);if(f.world.tick===72)f.factory.setValve(f.factory.machines.find(m=>m.kind==='pipevalve'),false);if(f.world.tick===90)f.world.set(18,32,T.WATER);f.world.simulate();return 'sync'}
const a=fixture(),b=fixture();let credit=0;
for(let n=0;n<600&&b.world.tick<240;n++){
 credit=addFrameCredit(credit,n%4===0?34:16.7);let now=0;const speed=n%4===0?2:4;
 const q=drainPacedTicks({credit,step:48,speed,steps:2,clock:()=>now,allowed:()=>b.world.tick<240,advance:()=>{now+=6;return terrain(b)},finish:()=>seededCycle(b.cycle.count,()=>b.cycle.finish())});credit=q.credit;
 for(let i=0;i<q.commits;i++){terrain(a);seededCycle(a.cycle.count,()=>a.cycle.finish())}
 assert.equal(a.world.tick,b.world.tick);assert.equal(a.cycle.count,b.cycle.count);
 assert.equal(canonicalRenderState(a),canonicalRenderState(b),'same state at committed tick '+a.world.tick)
}
assert.equal(b.world.tick,240);
console.log('Build 0.59 deterministic pacing: previous grouped budget 4x '+old4.commits+' vs per-tick '+new4.commits+' commits/6s; 2x '+old2.commits+' vs '+new2.commits+'; 1x unchanged '+new1.commits+'; bounded overload '+overloaded.commits+'. Exact full 240-tick downstream state, stable clock/battery/quality, waiting and paused guards PASS (synthetic time, not phone FPS).');

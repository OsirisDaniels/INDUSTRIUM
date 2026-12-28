import assert from 'node:assert/strict';
import {World,T,W} from '../js/world.js';
import {snapshot,matches,restore} from '../engine/terrain-state.js';
import {createTerrainSync} from '../engine/terrain-sync.js';
import {createFramePump} from '../engine/frame-pump.js';
import {runMatchedBenchmark,benchmarkReport} from '../engine/matched-benchmark.js';
function fakeWorker(automatic=false){
 let packet=null;return {postMessage(m){assert.equal(packet,null,'one in-flight request');packet={id:m.id,state:snapshot(m.state)};if(automatic)queueMicrotask(()=>{if(packet&&!this.dead)this.flush()})},
 flush(){assert(packet);const {id,state}=packet;packet=null;const temp=restore(state);temp.dirty=false;temp.simulate();this.onmessage({data:{id,state:snapshot(temp),computeMs:1}})},terminate(){this.dead=true},get pending(){return !!packet}}
}
let now=0,credit=8,allowed=true,worker,pump,finished=0;const w=new World(),ref=new World();w.generate(55);ref.generate(55);
const sync=createTerrainSync({clock:()=>now,spawn:()=>worker=fakeWorker(),onReady:()=>pump.wake()});sync.enable(true);
const finish=()=>{credit--;finished++;ref.simulate();assert(matches(w,snapshot(ref)),'full terrain parity after downstream '+finished)};
pump=createFramePump({clock:()=>now,allowed:()=>allowed&&credit>0,advance:()=>sync.advance(w),finish});
assert.equal(pump.beginFrame({steps:2,budget:10,wall:14}),0);assert(worker.pending);assert.equal(finished,0);
now=4;worker.flush();assert.equal(finished,1);assert(worker.pending,'next dispatch after first downstream commit');
now=8;worker.flush();assert.equal(finished,2);assert(!worker.pending);assert.equal(pump.stats.wakeCommits,2);assert.equal(pump.stats.multiCommitFrames,1);assert.equal(pump.stats.maxCommitsPerFrame,2);assert.equal(pump.wake(),0,'no extra frame credits');
now=17;pump.beginFrame();w.grid[20*W+20]=T.WATER;ref.grid[20*W+20]=T.WATER;now=20;worker.flush();assert.equal(sync.stats.stale,1);assert.equal(finished,3);assert(worker.pending);
now=40;worker.flush();assert.equal(finished,3,'late wall-budget reply cannot commit');assert(pump.stats.wallDeferrals>0);
now=52;pump.beginFrame();assert.equal(finished,4);assert(sync.stats.queueWaitMs>=12);const old=worker;assert(old.pending);
allowed=false;pump.invalidate();sync.cancel();now=54;old.flush();assert.equal(finished,4,'late cancelled reply cannot change live state');assert(!sync.stats.pending);
allowed=true;now=70;pump.beginFrame();assert(worker!==old);const pending=worker;pump.invalidate();sync.cancel();const before=w.tick;now=72;pending.flush();assert.equal(w.tick,before);
assert.equal(sync.advance(w,false),'sync');finish();assert.equal(finished,5,'fast speed fallback committed once');assert(matches(w,snapshot(ref)));
let count=0,t=0;const cpu=createFramePump({clock:()=>t,advance:()=>{t+=11;return 'sync'},finish:()=>count++});cpu.beginFrame({steps:99,budget:10,wall:14});assert.equal(count,1);assert(cpu.stats.cpuDeferrals>0);assert.equal(cpu.wake(),0);
let cap=0;const capped=createFramePump({clock:()=>0,advance:()=> 'sync',finish:()=>cap++});capped.beginFrame({steps:99,budget:10,wall:14});assert.equal(cap,2);assert.equal(capped.wake(),0);
console.log('Alpha 0.46 bounded response pump, same-frame commits, stale edit replay, late wall deferral, pause/cancel and speed fallback passed');
// ASYNC_BENCH
let time=0;const report=await runMatchedBenchmark({ticks:12,comparison:true,rounds:2,now:()=>time,requestFrame:fn=>setImmediate(()=>{time+=16.7;fn()}),cancelFrame:clearImmediate,createSync:opts=>createTerrainSync({...opts,spawn:()=>fakeWorker(true)})});
assert.equal(report.samples.length,12);assert(report.passed&&report.workerAvailable);
for(const x of report.samples){assert.equal(x.ticks,12);assert(x.maxCommitsPerFrame<=2);if(x.mode==='worker-response'){assert(x.wakeCommits>0);assert(x.multiCommitFrames>0)}if(x.mode==='worker-raf')assert.equal(x.wakeCommits,0)}
assert.match(benchmarkReport(report),/MEAN QUIET/);assert.match(benchmarkReport(report),/Quiet PASS · Busy PASS/);
console.log('Alpha 0.46 repeated matched benchmark, exact state & response vs RAF scheduling passed');

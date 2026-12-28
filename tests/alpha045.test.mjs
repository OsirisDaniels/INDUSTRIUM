import assert from 'node:assert/strict';
import {World,T} from '../js/world.js';
import {snapshot,copySnapshot,releaseWorkerState,adoptWorkerState,transferList,matches,reuseCount,validResult} from '../engine/terrain-state.js';
import {createTerrainSync} from '../engine/terrain-sync.js';
import {createBenchmarkFixture,runMatchedBenchmark,benchmarkReport} from '../engine/matched-benchmark.js';
const w=new World();w.generate(73);
const base=snapshot(w),again=copySnapshot(w,{}),ids=['grid','age','blocks','activeChunks'].map(k=>again[k]);
assert.equal(reuseCount(w,again),4);copySnapshot(w,again);for(let i=0;i<4;i++)assert.equal(again[['grid','age','blocks','activeChunks'][i]],ids[i]);
for(const k of ['grid','age','blocks','activeChunks']){const i=w[k].length-1;w[k][i]^=1;assert(!matches(w,base),k+' tail byte must be detected');w[k][i]^=1;assert(matches(w,base))}
assert.throws(()=>copySnapshot(w,w),/alias/);
const alias={grid:w.age,age:w.grid,blocks:w.blocks,activeChunks:w.activeChunks};copySnapshot(w,alias);assert.notEqual(alias.grid.buffer,w.age.buffer);assert(matches(w,base));
const packet=structuredClone(snapshot(w)),privateWorld=new World();adoptWorkerState(privateWorld,packet);assert.equal(privateWorld.grid,packet.grid);privateWorld.simulate();const result=releaseWorkerState(privateWorld);assert.equal(result.grid,packet.grid);const returned=structuredClone(result,{transfer:transferList(result)});assert.equal(result.grid.length,0);assert(validResult(base,returned));adoptWorkerState(privateWorld,structuredClone(returned));assert.equal(privateWorld.tick,1);
const malformed={...returned,age:returned.grid};assert(!validResult(base,malformed));
function mockWorker(automatic=false){
 let packet=null;const world=new World();return {
 postMessage(m,transfer){assert(!packet);packet=structuredClone(m,{transfer});if(automatic)queueMicrotask(()=>{if(packet&&!this.dead)this.flush()})},
 flush(){const {id,state}=packet;packet=null;adoptWorkerState(world,state);world.dirty=false;world.simulate();const next=releaseWorkerState(world);this.onmessage({data:structuredClone({id,state:next,computeMs:1},{transfer:transferList(next)})})},terminate(){this.dead=true}
 };
}
let worker;const sync=createTerrainSync({spawn:()=>worker=mockWorker()});sync.enable(true);
const reference=new World();reference.generate(73);
for(let n=0;n<36;n++){assert.equal(sync.advance(w),'waiting');const keep=w.grid;if(n===10){w.age[w.age.length-1]^=1;reference.age[reference.age.length-1]^=1}worker.flush();assert.equal(sync.advance(w),n===10?'sync':'worker');reference.simulate();assert(matches(w,snapshot(reference)));assert.equal(w.grid,keep)}
assert.equal(sync.stats.commits,35);assert.equal(sync.stats.stale,1);assert.equal(sync.stats.copiedArrays,36*8);assert(sync.stats.reusedArrays>=36*8-16);assert.equal(sync.stats.workerMs,36);
sync.enable(false);assert.equal(sync.enabled,false);
assert.equal(createBenchmarkFixture('quiet').factory.machines.length,4);assert.equal(createBenchmarkFixture('busy').factory.machines.length,96);
let now=0;const options={ticks:12,now:()=>now,requestFrame:fn=>setImmediate(()=>{now+=16.7;fn()}),cancelFrame:clearImmediate,createSync:()=>createTerrainSync({spawn:()=>mockWorker(true)})};
const report=await runMatchedBenchmark(options);
assert.equal(report.samples.length,4);assert.equal(report.passed,true);assert.equal(report.workerAvailable,true);assert.deepEqual(report.samples.map(s=>s.ticks),[12,12,12,12]);assert(report.samples.every(s=>s.ticksPerSecond>0&&s.frameIntervals>0));assert.match(benchmarkReport(report),/Quiet PASS · Busy PASS/);assert.match(benchmarkReport(report),/not a full busy-rendered/);
const abort=new AbortController();abort.abort();await assert.rejects(runMatchedBenchmark({...options,signal:abort.signal}),/cancelled/);
const fallback=await runMatchedBenchmark({...options,createSync:()=>createTerrainSync({spawn:()=>{throw Error('Unavailable')}})});assert(fallback.passed);assert.equal(fallback.workerAvailable,false);assert.match(benchmarkReport(fallback),/speed comparison is not valid/);
console.log('Alpha 0.45 reusable snapshots/transfer ownership, all-byte parity, direct edits, quiet/busy diagnostics, cancellation and worker fallback passed');

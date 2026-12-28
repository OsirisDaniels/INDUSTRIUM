import assert from 'node:assert/strict';
import {parseRenderLab,gameStorage,createRenderRecorder,matchRenderSamples,renderReport,populateRenderFixture,seededCycle,canonicalRenderState} from '../engine/render-lab-runtime.js';
import {World,T} from '../js/world.js';
import {Factory} from '../js/factory.js';
import {createBenchmarkFixture} from '../engine/matched-benchmark.js';
import {matches,snapshot} from '../engine/terrain-state.js';
const q=parseRenderLab('?renderLab=1&token=test&load=busy&mode=worker');
assert.equal(parseRenderLab('?normal=1'),null);assert.equal(q.load,'busy');assert.equal(q.mode,'worker');assert.equal(q.ticks,120);
assert.equal(parseRenderLab('?renderLab=oops&token=%3Cbad%3E').token,'standalone');
let calls=0;const canonical={getItem(){calls++;return 'real user save'},setItem(){calls++},removeItem(){calls++}};
const a=gameStorage(q,canonical),b=gameStorage(q,canonical);assert.equal(a.getItem('industrium-phaser-engine-v1'),null);a.setItem('industrium-phaser-engine-v1','disposable');assert.equal(a.getItem('industrium-phaser-engine-v1'),'disposable');assert.equal(b.getItem('industrium-phaser-engine-v1'),null);a.removeItem('industrium-phaser-engine-v1');assert.equal(calls,0);assert.equal(gameStorage(null,canonical),canonical);
let time=0;const rec=createRenderRecorder(q,()=>time),meta={tier:'Balanced',speed:1,gpu:'Off',sprites:'On',effects:'On',chunks:'On',weather:'Off',audio:'Off',battery:'Off',structures:'On',hybrid:'On',renderer:'WebGL',width:360,height:800,zoom:1.4,cameraX:240,cameraY:350,machines:96};
rec.draw('machines',99);rec.postRender();assert.throws(()=>rec.commit(1),/outside/);rec.start();assert.throws(()=>rec.commit(2),/lost tick/);
for(let i=1;i<=120;i++){time+=48;rec.frame({elapsed:48,workMs:4,simMs:2,renderMs:1});rec.draw('terrain');rec.draw('machines',8);rec.draw('engineer');rec.postRender();rec.commit(i)}
assert(rec.ending);assert.throws(()=>rec.commit(121),/outside/);const m=rec.finish(meta,{commits:120,received:120,roundTripMs:360,queueWaitMs:12,workerMs:200});assert.equal(m.ticks,120);assert.equal(m.seconds,5.76);assert.equal(m.ticksPerSecond,20.83);assert.equal(m.p95,48);assert.equal(m.postRenders,120);assert.equal(m.visibleMachines,8);assert.equal(m.workPerFrame,4);assert.equal(m.replyQueue,.1);
const standard={metrics:{...m,mode:'standard',workerCommits:0},state:'same'},worker={metrics:m,state:'same'};const pair=matchRenderSamples(standard,worker);assert.deepEqual(pair,{comparable:true,rendered:true,exact:true,workerComplete:true});
for(const [key,value] of [['width',390],['tier','Ultra'],['gpu','On'],['renderer','Canvas'],['sprites','Off']])assert(!matchRenderSamples(standard,{metrics:{...m,[key]:value},state:'same'}).comparable);
assert(!matchRenderSamples(standard,{metrics:{...m,postRenders:0},state:'same'}).rendered);
assert(!matchRenderSamples(standard,{metrics:m,state:'different'}).exact);assert(!matchRenderSamples(standard,{metrics:{...m,workerCommits:119},state:'same'}).workerComplete);
const report=renderReport([standard,worker],{busy:pair});assert.match(report,/actual rendering PASS/);assert.match(report,/exact terrain\/downstream state PASS/);assert.match(report,/not physical Samsung/);
const rand=Math.random;assert.throws(()=>seededCycle(1,()=>{throw Error('test')}),/test/);assert.equal(Math.random,rand);
for(const load of ['quiet','busy']){const world=new World(),factory=new Factory(world);assert.equal(populateRenderFixture(world,factory,load),load==='busy'?96:4);const old=createBenchmarkFixture(load);assert(matches(world,snapshot(old.world)));assert.deepEqual(factory.serialize(),old.factory.serialize())}
const world=new World();world.generate(137);const empty={snapshot:()=>({})},fake={world,factory:{serialize:()=>({})},dynamics:empty,structures:empty,hybrid:{stats:()=>({})},living:empty,intelligence:empty,autonomy:empty,cycle:{count:0}};
const state=canonicalRenderState(fake);world.dirty=!world.dirty;assert.equal(canonicalRenderState(fake),state);world.grid[world.grid.length-1]=world.grid[world.grid.length-1]===T.WATER?T.STONE:T.WATER;assert.notEqual(canonicalRenderState(fake),state);
console.log('Alpha 0.47 disposable storage isolation, fixed conditions, actual-render counters, exact state/fixture equivalence, report and RNG restoration passed');

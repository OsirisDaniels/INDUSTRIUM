// Stage 5.3 preparation: bounded deterministic disposable diagnostic, not a phone certification.
import {World,T} from '../js/world.js?v=0242';
import {Factory} from '../js/factory.js?v=0420';
import {Dynamics} from './dynamics.js?v=0120';
import {LivingWorld} from './living.js?v=0231';
import {Intelligence} from './intelligence.js?v=0233';
import {Autonomy} from './autonomy.js?v=0233';
import {createCore} from './core.js?v=0420';
import {createHybrid} from './hybrid.js?v=0280';
import {createStructures} from './structures.js?v=0420';
import {createSimulationCycle} from './simulation-cycle.js?v=0420';
import {createTerrainSync} from './terrain-sync.js?v=0450';
import {snapshot,matches} from './terrain-state.js?v=0450';
export const BENCHMARK_TICKS=120;
const KINDS=['generator','generator','drill','furnace','pump','belt','storage','generator','sifter','hopper','battery','cooler'];
export function createBenchmarkFixture(load){
 const n=load==='busy'?96:4,world=new World();world.generate(137);
 const factory=new Factory(world);factory.credits=1000000;factory.mined=100;factory.refined=30;factory.weather=false;
 for(let i=0;i<n;i++){
  const kind=KINDS[i%KINDS.length],x=6+i%20*12,y=70+Math.floor(i/20)*12;
  const error=factory.place(kind,x,y,0);if(error)throw Error('Diagnostic fixture: '+error);
  if(kind==='drill')world.paint(x+2,y+2,T.ORE,3);
  if(kind==='pump'||kind==='cooler')world.paint(x+2,y+2,T.WATER,3);
  if(kind==='sifter')world.paint(x+2,y+2,T.WET_SAND,3);
 }
 const dynamics=new Dynamics(world,factory),living=new LivingWorld(world,factory,dynamics),intelligence=new Intelligence(world,factory,dynamics,living),autonomy=new Autonomy(factory,intelligence),hybrid=createHybrid(world,factory,dynamics),structures=createStructures(world,factory),core=createCore(factory,dynamics,living,intelligence);
 // No production, delivery, burst or automation hooks: the diagnostic never saves.
 const cycle=createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core});
 function finish(){const original=Math.random;let seed=cycle.count+1;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};try{cycle.finish()}finally{Math.random=original}}
 function state(){return{terrain:snapshot(world),systems:JSON.stringify({factory:factory.serialize(),dynamics:dynamics.snapshot(),structures:structures.snapshot(),hybrid:hybrid.stats(),living:living.snapshot(),intelligence:intelligence.snapshot(),autonomy:autonomy.snapshot(),cycles:cycle.count})}}
 return {world,factory,finish,state,get count(){return cycle.count}};
}
export function compareBenchmarkState(a,b){return matches(a.terrain,b.terrain)&&a.systems===b.systems}
const rounded=n=>Math.round(n*100)/100;
export function summarizeBenchmark({load,mode,ticks,machines,elapsed,frames,stats}){
 const sorted=frames.slice().sort((a,b)=>a-b),s=frames.reduce((n,v)=>n+v,0),rx=stats.received||0;
 return{load,mode,ticks,machines,seconds:rounded(elapsed/1000),ticksPerSecond:rounded(ticks*1000/Math.max(1,elapsed)),fps:rounded(s?1000*frames.length/s:0),p95:rounded(sorted.length?sorted[Math.ceil(.95*sorted.length)-1]:0),frameIntervals:frames.length,workerCommits:stats.commits,staleReplays:stats.stale,fallbacks:stats.fallbacks,error:stats.error||'',reusedArrays:stats.reusedArrays||0,copiedArrays:stats.copiedArrays||0,copyMs:rounded(stats.copyMs||0),validationMs:rounded(stats.validationMs||0),applyMs:rounded(stats.applyMs||0),workerComputeMs:rounded(stats.workerMs||0),meanRoundTripMs:rounded(rx?stats.roundTripMs/rx:0),nativeWorker:mode==='worker'&&stats.commits===ticks&&stats.fallbacks===0};
}
export function runMatchedBenchmark({ticks=BENCHMARK_TICKS,now=()=>performance.now(),requestFrame=fn=>requestAnimationFrame(fn),cancelFrame=id=>cancelAnimationFrame(id),createSync=()=>createTerrainSync(),signal,onProgress=()=>{}}={}){
 ticks=Math.min(240,Math.max(12,Math.floor(ticks)));
 function runCase(load,mode){
  return new Promise((resolve,reject)=>{
   if(signal?.aborted){reject(Error('Benchmark cancelled'));return}
   let fixture,sync,frameId=null,finished=false,start=0,previous=null,intervals=[];
   function cleanup(){finished=true;if(frameId!==null)cancelFrame(frameId);sync?.cancel();signal?.removeEventListener('abort',abort)}
   function abort(){cleanup();reject(Error('Benchmark cancelled'))}
   function fail(e){cleanup();reject(e)}
   try{fixture=createBenchmarkFixture(load);sync=createSync();sync.enable(mode==='worker');start=now();signal?.addEventListener('abort',abort,{once:true});onProgress({load,mode,completed:0,ticks})}catch(e){fail(e);return}
   function frame(){
    frameId=null;if(finished)return;
    try{
     const t=now();if(t-start>20000)throw Error('Diagnostic timed out; try again with other apps closed');
     if(previous!==null&&t>previous)intervals.push(t-previous);previous=t;
     const before=fixture.count;let attempts=0;
     // Identical scheduler for main and worker. Up to two complete ticks/frame,
     // then yield. Worker can dispatch the next tick at the end of a commit.
     while(fixture.count<ticks&&fixture.count-before<2&&attempts++<3&&now()-t<10){
      const outcome=sync.advance(fixture.world,true);if(outcome==='waiting')break;fixture.finish();
     }
     if(fixture.count!==before&&(fixture.count%30===0||fixture.count===ticks))onProgress({load,mode,completed:fixture.count,ticks});
     if(fixture.count===ticks){
      const result=summarizeBenchmark({load,mode,ticks,machines:fixture.factory.machines.length,elapsed:now()-start,frames:intervals,stats:sync.stats}),state=fixture.state();
      cleanup();resolve({result,state});return;
     }
     frameId=requestFrame(frame);
    }catch(e){fail(e)}
   }
   if(!finished)frameId=requestFrame(frame)
  })
 }
 return (async()=>{const samples=[],equivalence={};
  for(const load of ['quiet','busy']){
   const a=await runCase(load,'standard'),b=await runCase(load,'worker');samples.push(a.result,b.result);equivalence[load]=compareBenchmarkState(a.state,b.state);
  }
  return {ticks,samples,equivalence,passed:equivalence.quiet&&equivalence.busy,workerAvailable:samples.filter(s=>s.mode==='worker').every(s=>s.nativeWorker)}
 })()
}
export function benchmarkReport(report){
 const lines=['INDUSTRIUM 0.45 · Stage 5.3 diagnostic','Seed 137 · '+report.ticks+' committed ticks per sample · fixed fixtures','Measured beside paused real game; not a full busy-rendered or hardware FPS test.'];
 for(const s of report.samples){lines.push('',s.load.toUpperCase()+' · '+s.machines+' machines · '+s.mode, s.ticks+' ticks / '+s.seconds+' s · '+s.ticksPerSecond+' ticks/s · '+s.fps+' FPS · p95 '+s.p95+' ms ('+s.frameIntervals+' intervals)');
 if(s.mode==='worker')lines.push('Worker commits '+s.workerCommits+' · stale '+s.staleReplays+' · fallback '+s.fallbacks, 'Reuse '+s.reusedArrays+'/'+s.copiedArrays+' arrays · copy '+s.copyMs+' ms · validation '+s.validationMs+' ms · apply '+s.applyMs+' ms', 'Mean round trip '+s.meanRoundTripMs+' ms · worker compute '+s.workerComputeMs+' ms'+(s.error?' · '+s.error:''))}
 lines.push('', 'Exact state match · Quiet '+(report.equivalence.quiet?'PASS':'FAIL')+' · Busy '+(report.equivalence.busy?'PASS':'FAIL'),report.workerAvailable?'Worker transport completed both samples.':'Worker fell back; worker speed comparison is not valid.', 'Experimental worker remains OFF by default. Physical Android gate still open.');
 return lines.join('\n');
}

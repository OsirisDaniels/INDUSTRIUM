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
import {createTerrainSync} from './terrain-sync.js?v=0460';
import {createFramePump} from './frame-pump.js?v=0460';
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
export function summarizeBenchmark({load,mode,round=1,ticks,machines,elapsed,frames,stats,pumpStats={}}){
 const sorted=frames.slice().sort((a,b)=>a-b),s=frames.reduce((a,b)=>a+b,0),rx=stats.received||0;
 return{load,mode,round,ticks,machines,seconds:rounded(elapsed/1000),ticksPerSecond:rounded(ticks*1000/Math.max(1,elapsed)),fps:rounded(s?1000*frames.length/s:0),p95:rounded(sorted.length?sorted[Math.ceil(.95*sorted.length)-1]:0),frameIntervals:frames.length,workerCommits:stats.commits,staleReplays:stats.stale,fallbacks:stats.fallbacks,error:stats.error||'',reusedArrays:stats.reusedArrays||0,copiedArrays:stats.copiedArrays||0,copyMs:rounded(stats.copyMs||0),validationMs:rounded(stats.validationMs||0),applyMs:rounded(stats.applyMs||0),workerComputeMs:rounded(stats.workerMs||0),meanRoundTripMs:rounded(rx?stats.roundTripMs/rx:0),meanReplyQueueMs:rounded(rx?(stats.queueWaitMs||0)/rx:0),nativeWorker:mode!=='standard'&&stats.commits===ticks&&stats.fallbacks===0,wakeCommits:pumpStats.wakeCommits||0,multiCommitFrames:pumpStats.multiCommitFrames||0,maxCommitsPerFrame:pumpStats.maxCommitsPerFrame||0,mainThreadCpuMs:rounded(pumpStats.mainThreadCpuMs||0),cpuDeferrals:pumpStats.cpuDeferrals||0,wallDeferrals:pumpStats.wallDeferrals||0};
}
export function runMatchedBenchmark({ticks=BENCHMARK_TICKS,comparison=false,rounds=1,now=()=>performance.now(),requestFrame=fn=>requestAnimationFrame(fn),cancelFrame=id=>cancelAnimationFrame(id),createSync=opts=>createTerrainSync(opts),signal,onProgress=()=>{}}={}){
 ticks=Math.min(240,Math.max(12,Math.floor(ticks)));rounds=Math.min(2,Math.max(1,Math.floor(rounds)));
 function runCase(load,mode,round){
  return new Promise((resolve,reject)=>{
   if(signal?.aborted){reject(Error('Benchmark cancelled'));return}
   let fixture,sync,pump,frameId=null,finished=false,start=0,previous=null,intervals=[],lastProgress=-1;
   const response=mode==='worker-response'||mode==='worker';
   function cleanup(){finished=true;pump?.invalidate();if(frameId!==null)cancelFrame(frameId);sync?.cancel();signal?.removeEventListener('abort',abort)}
   function abort(){cleanup();reject(Error('Benchmark cancelled'))}
   function fail(e){cleanup();reject(e)}
   function complete(){
    if(finished)return true;
    const count=fixture.count;
    if(count!==lastProgress&&(count%30===0||count===ticks)){lastProgress=count;onProgress({load,mode,round,rounds,completed:count,ticks})}if(finished)return true;
    if(count!==ticks)return false;
    const result=summarizeBenchmark({load,mode,round,ticks,machines:fixture.factory.machines.length,elapsed:now()-start,frames:intervals,stats:sync.stats,pumpStats:pump.stats}),state=fixture.state();
    cleanup();resolve({result,state});return true
   }
   try{
    fixture=createBenchmarkFixture(load);
    sync=createSync({onReady:()=>{if(!finished&&response&&pump){try{pump.wake();complete()}catch(e){fail(e)}}}});
    sync.enable(mode!=='standard');
    pump=createFramePump({clock:now,allowed:()=>!finished&&!signal?.aborted&&fixture.count<ticks,advance:()=>sync.advance(fixture.world,true),finish:()=>fixture.finish()});
    start=now();signal?.addEventListener('abort',abort,{once:true});onProgress({load,mode,round,rounds,completed:0,ticks});
   }catch(e){fail(e);return}
   function frame(){
    frameId=null;if(finished)return;
    try{
     const t=now();if(t-start>20000)throw Error('Diagnostic timed out; try again with other apps closed');
     if(previous!==null&&t>previous)intervals.push(t-previous);previous=t;
     // Same budget for all paths. RAF-only differs only in ignoring response wakes.
     pump.beginFrame({steps:2,budget:10,wall:14,wake:response});
     if(!complete())frameId=requestFrame(frame);
    }catch(e){fail(e)}
   }
   if(!finished)frameId=requestFrame(frame)
  })
 }
 return (async()=>{const samples=[],equivalence={};
  for(const load of ['quiet','busy']){
   let reference=null;equivalence[load]=true;
   for(let round=1;round<=rounds;round++){
    const modes=comparison?(round%2?['standard','worker-raf','worker-response']:['worker-response','worker-raf','standard']):['standard','worker'];
    for(const mode of modes){
     const v=await runCase(load,mode,round);samples.push(v.result);
     if(!reference)reference=v.state;else if(!compareBenchmarkState(reference,v.state))equivalence[load]=false;
    }
   }
  }
  return {ticks,samples,equivalence,comparison,rounds,passed:equivalence.quiet&&equivalence.busy,workerAvailable:samples.filter(s=>s.mode!=='standard').every(s=>s.nativeWorker)}
 })()
}
export function benchmarkReport(report){
 const lines=['INDUSTRIUM 0.46 · Stage 5.3 diagnostic','Seed 137 · '+report.ticks+' committed ticks per sample · fixed fixtures','Measured beside paused real game; not a full busy-rendered or hardware FPS test.'];
 if(report.comparison)lines.push('Same two-tick / 10ms CPU / 14ms wall budget per frame; only response wakes differ. '+report.rounds+' rounds, reversed order.');
 for(const s of report.samples){lines.push('',s.load.toUpperCase()+' · '+s.machines+' machines · '+s.mode+' · round '+s.round, s.ticks+' ticks / '+s.seconds+' s · '+s.ticksPerSecond+' ticks/s · '+s.fps+' FPS · p95 '+s.p95+' ms ('+s.frameIntervals+' intervals)', 'Main-thread simulation '+s.mainThreadCpuMs+' ms · multi-tick frames '+s.multiCommitFrames+' · max '+s.maxCommitsPerFrame+'/frame');
 if(s.mode!=='standard')lines.push('Worker commits '+s.workerCommits+' · stale '+s.staleReplays+' · fallback '+s.fallbacks,'Response commits '+s.wakeCommits+' · copy '+s.copyMs+' ms · validation '+s.validationMs+' ms · apply '+s.applyMs+' ms', 'Reuse '+s.reusedArrays+'/'+s.copiedArrays+' arrays · mean round trip '+s.meanRoundTripMs+' ms · reply queue '+s.meanReplyQueueMs+' ms · worker compute '+s.workerComputeMs+' ms'+(s.error?' · '+s.error:''))}
 if(report.comparison)for(const load of ['quiet','busy']){
  const sample=mode=>report.samples.filter(s=>s.load===load&&s.mode===mode),avg=mode=>{const a=sample(mode);return rounded(a.reduce((n,s)=>n+s.ticksPerSecond,0)/a.length)};
  const a=avg('standard'),b=avg('worker-raf'),c=avg('worker-response');lines.push('','MEAN '+load.toUpperCase()+': standard '+a+' · RAF-only '+b+' · response '+c+' ticks/s ('+rounded(c/Math.max(.01,b))+'× RAF-only)');
 }
 lines.push('', 'Exact state match · Quiet '+(report.equivalence.quiet?'PASS':'FAIL')+' · Busy '+(report.equivalence.busy?'PASS':'FAIL'),report.workerAvailable?(report.comparison?'Worker transport completed all worker samples.':'Worker transport completed both samples.'):'Worker fell back; worker speed comparison is not valid.', 'Experimental worker remains OFF by default. Physical Android gate still open.');
 return lines.join('\n');
}

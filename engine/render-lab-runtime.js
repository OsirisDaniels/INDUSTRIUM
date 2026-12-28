// Disposable full-render lab: no canonical storage access; fixed matched conditions.
import {T} from '../js/world.js?v=0242';
import {snapshot} from './terrain-state.js?v=0450';
export const RENDER_LAB_TICKS=120,RENDER_LAB_SEED=137,RENDER_LAB_TIER='Balanced';
const KINDS=['generator','generator','drill','furnace','pump','belt','storage','generator','sifter','hopper','battery','cooler'];
export function parseRenderLab(search){
 const p=new URLSearchParams(search);if(!p.has('renderLab'))return null;
 // Any lab URL, even malformed, stays disposable; never silently opens a real save.
 return Object.freeze({token:/^[a-zA-Z0-9-]{1,80}$/.test(p.get('token')||'')?p.get('token'):'standalone',load:p.get('load')==='busy'?'busy':'quiet',mode:p.get('mode')==='worker'?'worker':'standard',ticks:RENDER_LAB_TICKS,seed:RENDER_LAB_SEED});
}
export function memoryStorage(){
 const map=new Map();return {getItem:k=>map.has(String(k))?map.get(String(k)):null,setItem:(k,v)=>map.set(String(k),String(v)),removeItem:k=>map.delete(String(k)),clear:()=>map.clear()}
}
export function gameStorage(lab,normal){return lab?memoryStorage():normal}
export function populateRenderFixture(world,factory,load){
 const n=load==='busy'?96:4;world.generate(RENDER_LAB_SEED);factory.credits=1000000;factory.mined=100;factory.refined=30;factory.weather=false;
 for(let i=0;i<n;i++){
  const kind=KINDS[i%KINDS.length],x=6+i%20*12,y=70+Math.floor(i/20)*12;
  const error=factory.place(kind,x,y,0);if(error)throw Error('Render fixture: '+error);
  if(kind==='drill')world.paint(x+2,y+2,T.ORE,3);
  if(kind==='pump'||kind==='cooler')world.paint(x+2,y+2,T.WATER,3);
  if(kind==='sifter')world.paint(x+2,y+2,T.WET_SAND,3);
 }
 return n;
}
export function seededCycle(count,fn){
 const original=Math.random;let seed=count+1;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 try{return fn()}finally{Math.random=original}
}
export function canonicalRenderState({world,factory,dynamics,structures,hybrid,living,intelligence,autonomy,cycle}){
 const terrain=snapshot(world);delete terrain.dirty;
 for(const k of ['grid','age','blocks','activeChunks'])terrain[k]=Array.from(terrain[k]);
 return JSON.stringify({terrain,factory:factory.serialize(),dynamics:dynamics.snapshot(),structures:structures.snapshot(),hybrid:hybrid.stats(),living:living.snapshot(),intelligence:intelligence.snapshot(),autonomy:autonomy.snapshot(),cycles:cycle.count});
}
const round=n=>Math.round(n*100)/100;
export function createRenderRecorder(config,clock=()=>performance.now()){
 let active=false,ending=false,finished=false,started=0,committedAt=0,ticks=0,intervals=[],frames=0,postRenders=0,work=0,sim=0,render=0,terrainDraws=0,machineDraws=0,effectDraws=0,engineerDraws=0,visibleMachines=0;
 function start(){if(active||finished)throw Error('Render sample already started');active=true;started=clock()}
 function commit(tick){if(!active||ending)throw Error('Render sample commit outside bound');if(tick!==ticks+1)throw Error('Render sample lost tick');ticks=tick;if(ticks===config.ticks){committedAt=clock();ending=true}}
 function frame({elapsed,workMs,simMs,renderMs}){if(!active)return;if(frames>0&&elapsed>0&&Number.isFinite(elapsed))intervals.push(elapsed);frames++;work+=Math.max(0,workMs);sim+=Math.max(0,simMs);render+=Math.max(0,renderMs)}
 function draw(kind,count=0){if(!active)return;if(kind==='terrain')terrainDraws++;if(kind==='machines'){machineDraws++;visibleMachines=Math.max(visibleMachines,count)}if(kind==='effects')effectDraws++;if(kind==='engineer')engineerDraws++}
 function postRender(){if(active)postRenders++}
 function finish(meta,stats){if(!active||!ending||ticks!==config.ticks)throw Error('Incomplete render sample');active=false;finished=true;
  const sorted=intervals.slice().sort((a,b)=>a-b),sum=intervals.reduce((n,v)=>n+v,0),seconds=Math.max(.001,(committedAt-started)/1000),rx=stats.received||0;
  return {...meta,load:config.load,mode:config.mode,ticks,seed:config.seed,seconds:round(seconds),ticksPerSecond:round(ticks/seconds),fps:round(sum?1000*intervals.length/sum:0),p95:round(sorted.length?sorted[Math.ceil(.95*sorted.length)-1]:0),frames,frameIntervals:intervals.length,postRenders,workMs:round(work),simMs:round(sim),renderMs:round(render),workPerFrame:round(work/Math.max(1,frames)),renderPerFrame:round(render/Math.max(1,frames)),terrainDraws,machineDraws,effectDraws,engineerDraws,visibleMachines,workerCommits:stats.commits||0,stale:stats.stale||0,fallbacks:stats.fallbacks||0,roundTrip:round(rx?stats.roundTripMs/rx:0),replyQueue:round(rx?(stats.queueWaitMs||0)/rx:0),workerCompute:round(stats.workerMs||0),error:stats.error||''}
 }
 return {start,commit,frame,draw,postRender,finish,get active(){return active},get ending(){return ending},get finished(){return finished},get ticks(){return ticks}}
}
export function matchRenderSamples(a,b){
 const m=a.metrics,n=b.metrics;
 const conditions=['load','seed','ticks','tier','speed','gpu','sprites','effects','chunks','weather','audio','battery','structures','hybrid','renderer','width','height','zoom','cameraX','cameraY','machines'];
 const normalized=x=>x.tier===RENDER_LAB_TIER&&x.speed===1&&x.gpu==='Off'&&x.sprites==='On'&&x.effects==='On'&&x.chunks==='On'&&x.weather==='Off'&&x.audio==='Off'&&x.battery==='Off'&&x.structures==='On'&&x.hybrid==='On'&&x.zoom===1.4&&x.seed===RENDER_LAB_SEED&&x.ticks===RENDER_LAB_TICKS&&x.machines===(x.load==='busy'?96:4)&&x.width>0&&x.height>0&&['WebGL','Canvas'].includes(x.renderer);
 const comparable=conditions.every(k=>m[k]===n[k])&&normalized(m)&&normalized(n)&&new Set([m.mode,n.mode]).size===2&&[m.mode,n.mode].includes('standard')&&[m.mode,n.mode].includes('worker');
 const rendered=x=>x.postRenders>0&&x.terrainDraws>0&&x.machineDraws>0&&x.engineerDraws>0&&x.visibleMachines>0&&x.frames>0;
 const worker=m.mode==='worker'?m:n;
 return {comparable,rendered:rendered(m)&&rendered(n),exact:a.state===b.state,workerComplete:worker.workerCommits===worker.ticks&&worker.fallbacks===0&&!worker.error};
}
export function renderReport(samples,pairs){
 const lines=['INDUSTRIUM 0.47 · Actual game renderer diagnostic','Disposable seed 137 · 120 paced committed ticks/sample','Balanced 1× · fixed camera/zoom · sprites/effects on · GPU lighting/audio/weather off','Browser frame cadence and CPU preparation, not physical Samsung acceleration or GPU execution timings.'];
 for(const s of samples){const m=s.metrics;lines.push('',m.load.toUpperCase()+' · '+m.mode+' · '+m.machines+' machines · '+m.renderer+' '+m.width+'×'+m.height,m.ticks+' ticks / '+m.seconds+' s · '+m.ticksPerSecond+' ticks/s · '+m.fps+' FPS · p95 '+m.p95+' ms',m.postRenders+' actual render events · '+m.terrainDraws+' terrain / '+m.machineDraws+' machinery / '+m.engineerDraws+' engineer draws · '+m.visibleMachines+' max camera-culled machinery','CPU '+m.workPerFrame+' ms/frame · simulation '+m.simMs+' ms total · render prep '+m.renderPerFrame+' ms/frame',m.workerCommits+' worker commits · stale '+m.stale+' · fallback '+m.fallbacks+' · reply queue '+m.replyQueue+' ms · round trip '+m.roundTrip+' ms'+(m.error?' · '+m.error:''))}
 for(const [load,p] of Object.entries(pairs)){const a=samples.find(s=>s.metrics.load===load&&s.metrics.mode==='standard')?.metrics,b=samples.find(s=>s.metrics.load===load&&s.metrics.mode==='worker')?.metrics;lines.push('',load.toUpperCase()+' · equal settings '+(p.comparable?'PASS':'FAIL')+' · actual rendering '+(p.rendered?'PASS':'FAIL')+' · exact terrain/downstream state '+(p.exact?'PASS':'FAIL')+' · worker completed '+(p.workerComplete?'PASS':'FAIL'));if(a&&b)lines.push('Standard → worker: '+a.ticksPerSecond+' → '+b.ticksPerSecond+' ticks/s; '+a.fps+' → '+b.fps+' FPS; p95 '+a.p95+' → '+b.p95+' ms; CPU '+a.workPerFrame+' → '+b.workPerFrame+' ms/frame')}
 lines.push('','Frame-driven player/cosmetics and view-only exploration awards are outside the exact comparison. Real saves were not accessed. Worker remains Off by default; physical Stage 5.3 gate is open.');
 return lines.join('\n')
}

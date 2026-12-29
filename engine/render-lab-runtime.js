// Disposable full-render lab: no canonical storage access; fixed matched conditions.
import {T,W,H} from '../js/world.js?v=0242';
import {snapshot} from './terrain-state.js?v=0450';
export const RENDER_LAB_TICKS=120,RENDER_LAB_SEED=137,RENDER_LAB_TIER='Balanced';
export const STRESS_LAB_TICKS=240,STRESS_LAB_MACHINES=160;
export const renderLabTicks=load=>load==='stress'?STRESS_LAB_TICKS:RENDER_LAB_TICKS;
export const renderLabMachines=load=>load==='stress'?STRESS_LAB_MACHINES:load==='busy'?96:4;
const KINDS=['generator','generator','drill','furnace','pump','belt','storage','generator','sifter','hopper','battery','cooler'];
export function parseRenderLab(search){
 const p=new URLSearchParams(search);if(!p.has('renderLab'))return null;
 // Any lab URL, even malformed, stays disposable; never silently opens a real save.
 const load=p.get('load')==='stress'?'stress':p.get('load')==='busy'?'busy':'quiet';
 return Object.freeze({token:/^[a-zA-Z0-9-]{1,80}$/.test(p.get('token')||'')?p.get('token'):'standalone',load,round:load==='stress'&&p.get('round')==='2'?2:1,mode:p.get('mode')==='worker'?'worker':'standard',ticks:renderLabTicks(load),seed:RENDER_LAB_SEED});
}
export function memoryStorage(){
 const map=new Map();return {getItem:k=>map.has(String(k))?map.get(String(k)):null,setItem:(k,v)=>map.set(String(k),String(v)),removeItem:k=>map.delete(String(k)),clear:()=>map.clear()}
}
export function gameStorage(lab,normal){return lab?memoryStorage():normal}
export function populateRenderFixture(world,factory,load){
 const n=renderLabMachines(load);world.generate(RENDER_LAB_SEED);factory.credits=1000000;factory.mined=100;factory.refined=30;factory.weather=false;
 if(load==='stress')return populateStress(world,factory);
 for(let i=0;i<n;i++){
  const kind=KINDS[i%KINDS.length],x=6+i%20*12,y=70+Math.floor(i/20)*12;
  const error=factory.place(kind,x,y,0);if(error)throw Error('Render fixture: '+error);
  if(kind==='drill')world.paint(x+2,y+2,T.ORE,3);
  if(kind==='pump'||kind==='cooler')world.paint(x+2,y+2,T.WATER,3);
  if(kind==='sifter')world.paint(x+2,y+2,T.WET_SAND,3);
 }
 return n;
}
// Fixed 160-machine factory with 3 actual fluid networks + 100 powered production machines.
function populateStress(world,factory){
 factory.up.energy=1;
 const add=(kind,x,y)=>{world.set(x,y,T.AIR);const e=factory.place(kind,x,y,0);if(e)throw Error('Stress fixture: '+kind+' '+x+','+y+' '+e)};
 // First three rows: powered source, 19 typed components including two tanks,
 // one valve and directional outlet per row. Shared 57-segment cap is respected.
 for(const [row,fluid,kind] of [[64,T.WATER,'water'],[76,T.OIL,'oil'],[88,T.STEAM,'steam']]){
  const keys=kind==='water'?['pump','pipe','watertank','pipevalve','pipeoutlet']:kind==='oil'?['oilpump','oilpipe','oiltank','oilvalve','oiloutlet']:['steampump','steampipe','steamtank','steamvalve','steamoutlet'];
  add(keys[0],6,row);for(let i=1;i<20;i++){const k=i===19?4:i===8?3:i===5||i===12?2:1;add(keys[k],15+(i-1)*6,row)}
  // Source pockets: contained and within the real pump's eight-cell search.
  for(let y=row-4;y<=row+4;y++)for(let x=1;x<=5;x++)world.set(x,y,x===1||y===row+4||y===row-4?T.STONE:fluid);
  // Clear outlet space so observed transport feeds actual terrain, not abstract inventory.
  for(let x=126;x<=131;x++)for(let y=row-3;y<=row+3;y++)world.set(x,y,T.AIR);
 }
 // Five rows of varied production, generation and mineral logistics across the planet.
 const kinds=['generator','drill','collector','furnace','belt','storage','generator','sifter','hopper','generator','generator','cooler','crusher','refinery','oilrig','distiller','generator','crystaldrill','excavator','generator'];
 for(let r=0;r<5;r++)for(let c=0;c<20;c++){
  const kind=kinds[(c+r*3)%kinds.length],x=6+c*12,y=100+r*12;add(kind,x,y);
  if(['drill','collector','crusher','refinery'].includes(kind))world.paint(x+2,y+2,T.ORE,3);
  if(kind==='cooler')world.paint(x+2,y+2,T.WATER,3);
  if(kind==='sifter')world.paint(x+2,y+2,T.WET_SAND,3);
  if(kind==='oilrig')world.paint(x+2,y+2,T.OIL,3);
  if(kind==='crystaldrill')world.paint(x+2,y+2,T.CRYSTAL,3)
 }
 // Broad active terrain away from the factory origins; finite actual cells with mixed
 // falling granules/liquid columns and hot/cold boundaries. No per-tick injection.
 for(let y=12;y<53;y++)for(let x=12;x<228;x++){
  const col=Math.floor(x/18)%6;
  const t=(x%18===0||y===52)?T.STONE:y<19?T.AIR:col===0?T.SAND:col===1?T.WATER:col===2?T.OIL:col===3?T.SILT:col===4?T.LAVA:T.SNOW;
  world.set(x,y,t)
 }
 if(factory.machines.length!==STRESS_LAB_MACHINES)throw Error('Wrong stress machine count');
 return factory.machines.length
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
 let active=false,ending=false,finished=false,started=0,committedAt=0,ticks=0,intervals=[],frames=0,postRenders=0,work=0,sim=0,render=0,terrainDraws=0,machineDraws=0,effectDraws=0,engineerDraws=0,visibleMachines=0,sections={};
 function start(){if(active||finished)throw Error('Render sample already started');active=true;started=clock()}
 function commit(tick){if(!active||ending)throw Error('Render sample commit outside bound');if(tick!==ticks+1)throw Error('Render sample lost tick');ticks=tick;if(ticks===config.ticks){committedAt=clock();ending=true}}
 function frame({elapsed,workMs,simMs,renderMs}){if(!active)return;if(frames>0&&elapsed>0&&Number.isFinite(elapsed))intervals.push(elapsed);frames++;work+=Math.max(0,workMs);sim+=Math.max(0,simMs);render+=Math.max(0,renderMs)}
 function draw(kind,count=0){if(!active)return;if(kind==='terrain')terrainDraws++;if(kind==='machines'){machineDraws++;visibleMachines=Math.max(visibleMachines,count)}if(kind==='effects')effectDraws++;if(kind==='engineer')engineerDraws++}
 function postRender(){if(active)postRenders++}
 function section(label,ms){if(active&&Number.isFinite(ms)&&ms>=0)sections[label]=(sections[label]||0)+ms}
 function finish(meta,stats){if(!active||!ending||ticks!==config.ticks)throw Error('Incomplete render sample');active=false;finished=true;
  const sorted=intervals.slice().sort((a,b)=>a-b),sum=intervals.reduce((n,v)=>n+v,0),seconds=Math.max(.001,(committedAt-started)/1000),rx=stats.received||0;
  return {...meta,load:config.load,round:config.round||1,mode:config.mode,ticks,seed:config.seed,seconds:round(seconds),ticksPerSecond:round(ticks/seconds),fps:round(sum?1000*intervals.length/sum:0),p95:round(sorted.length?sorted[Math.ceil(.95*sorted.length)-1]:0),p99:round(sorted.length?sorted[Math.ceil(.99*sorted.length)-1]:0),sections:Object.fromEntries(Object.entries(sections).map(([k,v])=>[k,round(v)])),frames,frameIntervals:intervals.length,postRenders,workMs:round(work),simMs:round(sim),renderMs:round(render),workPerFrame:round(work/Math.max(1,frames)),renderPerFrame:round(render/Math.max(1,frames)),terrainDraws,machineDraws,effectDraws,engineerDraws,visibleMachines,workerCommits:stats.commits||0,stale:stats.stale||0,fallbacks:stats.fallbacks||0,roundTrip:round(rx?stats.roundTripMs/rx:0),replyQueue:round(rx?(stats.queueWaitMs||0)/rx:0),workerCompute:round(stats.workerMs||0),error:stats.error||''}
 }
 return {start,commit,frame,draw,section,postRender,finish,get active(){return active},get ending(){return ending},get finished(){return finished},get ticks(){return ticks}}
}
export function matchRenderSamples(a,b){
 const m=a.metrics,n=b.metrics;
 const conditions=['load','round','seed','ticks','tier','speed','gpu','sprites','effects','chunks','weather','audio','battery','structures','hybrid','renderer','width','height','zoom','cameraX','cameraY','machines'];
 const normalized=x=>x.tier===RENDER_LAB_TIER&&x.speed===1&&x.gpu==='Off'&&x.sprites==='On'&&x.effects==='On'&&x.chunks==='On'&&x.weather==='Off'&&x.audio==='Off'&&x.battery==='Off'&&x.structures==='On'&&x.hybrid==='On'&&x.zoom===1.4&&x.seed===RENDER_LAB_SEED&&x.ticks===renderLabTicks(x.load)&&x.machines===renderLabMachines(x.load)&&x.width>0&&x.height>0&&['WebGL','Canvas'].includes(x.renderer);
 const comparable=conditions.every(k=>m[k]===n[k])&&normalized(m)&&normalized(n)&&new Set([m.mode,n.mode]).size===2&&[m.mode,n.mode].includes('standard')&&[m.mode,n.mode].includes('worker');
 const rendered=x=>x.postRenders>0&&x.terrainDraws>0&&x.machineDraws>0&&x.engineerDraws>0&&x.visibleMachines>0&&x.frames>0;
 const worker=m.mode==='worker'?m:n;
 return {comparable,rendered:rendered(m)&&rendered(n),exact:a.state===b.state,workerComplete:worker.workerCommits===worker.ticks&&worker.fallbacks===0&&!worker.error};
}
export function renderReport(samples,pairs){
 const lines=['INDUSTRIUM Build 0.56 · Actual game renderer diagnostic','Disposable seed 137 · 120 reference / 240 stress paced committed ticks/sample','Balanced 1× · fixed camera/zoom · sprites/effects on · GPU lighting/audio/weather off','Browser frame cadence and CPU preparation, not physical Samsung acceleration or GPU execution timings.'];
 for(const s of samples){const m=s.metrics;lines.push('',m.load.toUpperCase()+(m.load==='stress'?' · round '+m.round:'')+' · '+m.mode+' · '+m.machines+' machines · '+m.renderer+' '+m.width+'×'+m.height,m.ticks+' ticks / '+m.seconds+' s · '+m.ticksPerSecond+' ticks/s · '+m.fps+' FPS · p95 '+m.p95+' ms · p99 '+(m.p99??m.p95)+' ms',m.postRenders+' actual render events · '+m.terrainDraws+' terrain / '+m.machineDraws+' machinery / '+m.engineerDraws+' engineer draws · '+m.visibleMachines+' max camera-culled machinery','CPU '+m.workPerFrame+' ms/frame · simulation '+m.simMs+' ms total · render prep '+m.renderPerFrame+' ms/frame','Active terrain cells '+(m.activeCells??'n/a')+' · active chunks '+(m.activeChunks??'n/a')+' · visited/skipped cells '+(m.chunkVisits??'n/a')+'/'+(m.chunkSkips??'n/a')+' · render link cache hits/misses '+(m.pipeCacheHits??0)+'/'+(m.pipeCacheMisses??0)+' · sampled sections (ms total; Pipe links nested in Machine render prep) '+JSON.stringify(m.sections||{}),m.workerCommits+' worker commits · stale '+m.stale+' · fallback '+m.fallbacks+' · reply queue '+m.replyQueue+' ms · round trip '+m.roundTrip+' ms'+(m.error?' · '+m.error:''))}
 for(const [load,p] of Object.entries(pairs)){const [name,roundId]=load.split('-'),same=s=>s.metrics.load===name&&(!roundId||s.metrics.round===Number(roundId)),a=samples.find(s=>same(s)&&s.metrics.mode==='standard')?.metrics,b=samples.find(s=>same(s)&&s.metrics.mode==='worker')?.metrics;lines.push('',name.toUpperCase()+(roundId?' · round '+roundId:'')+' · equal settings '+(p.comparable?'PASS':'FAIL')+' · actual rendering '+(p.rendered?'PASS':'FAIL')+' · exact terrain/downstream state '+(p.exact?'PASS':'FAIL')+' · worker completed '+(p.workerComplete?'PASS':'FAIL'));if(a&&b)lines.push('Standard → worker: '+a.ticksPerSecond+' → '+b.ticksPerSecond+' ticks/s; '+a.fps+' → '+b.fps+' FPS; p95 '+a.p95+' → '+b.p95+' ms; CPU '+a.workPerFrame+' → '+b.workPerFrame+' ms/frame')}
 lines.push('','Frame-driven player/cosmetics and view-only exploration awards are outside the exact comparison. Real saves were not accessed. Worker remains Off by default; Stage 5.3 worker-default promotion gate is open.');
 return lines.join('\n')
}

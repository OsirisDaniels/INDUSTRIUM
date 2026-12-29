import {cameraPose,clampPose,cameraView,applyCameraPose,screenToWorld,panPose,pinchPose,followPose,damp,viewNeedsRefresh,createEngineerMotion} from './motion.js?v=0480';
import {createTerrainSync} from './terrain-sync.js?v=0570';
import {parseRenderLab,gameStorage,populateRenderFixture,seededCycle,canonicalRenderState,createRenderRecorder} from './render-lab-runtime.js?v=0610';
import {createFramePump} from './frame-pump.js?v=0460';
import {runMatchedBenchmark,benchmarkReport} from './matched-benchmark.js?v=0570';
import {createSimulationCycle} from './simulation-cycle.js?v=0510';
import {createProfiler} from './profiler.js?v=0390';
import {decodeFactorySave} from './save-transfer.js?v=0510';
import {createEngineerSprite} from './engineer-sprite.js?v=0480';
import {createIndustrialSprites} from './sprites.js?v=0510';
import {createStructures} from './structures.js?v=0530';
import {createHybrid} from './hybrid.js?v=0480';
import {Autonomy} from './autonomy.js?v=0510';
import {createPlayer} from './player.js?v=0480';
import {LivingWorld} from './living.js?v=0231';
import {Intelligence} from './intelligence.js?v=0510';
import {createCore} from './core.js?v=0510';
import {createCoreUI} from './core-ui.js?v=0420';
import {createPerformance} from './performance.js?v=0590';
import {addFrameCredit,drainPacedTicks,tickPeriod} from './simulation-clock.js?v=0590';
import {createSound} from './sound.js?v=0231';
import {createGPUFluidEffects} from './gpu-fluid.js?v=0440';
import {createTerrainRefraction} from './terrain-refraction.js?v=0520';
import {paintTerrain,paintedTerrainGrid,pipeRenderCacheStats,drawMachines,drawPipeLinks,drawSupportLinks,drawAtmosphere,drawPlacement,drawMachineRoute} from './visuals.js?v=0580';
import {createGameShell} from './shell.js?v=0610';
import {readMenuSave,validMenuSave} from './start-menu.js?v=0540';
import {createMigration} from './migration.js?v=0540';
import {Dynamics} from './dynamics.js?v=0120';
import {createOperations} from './operations.js?v=0510';
import {createPressureDebug} from './pressure-debug.js?v=0530';
import {isPipe,isValve,validateWaterNetworkSave} from '../js/pipes.js?v=0560';
import {World,W,H,T,COLORS,REGIONS} from '../js/world.js?v=0570';
import {Factory,PRICES,DEMAND,ROTATABLE_MACHINES,COLORS as MACHINE_COLORS} from '../js/factory.js?v=0560';
import {CATALOG,unlocked,unlockHint} from '../js/catalog.js?v=0510';

// Phaser owns the game scene, graphics texture, camera, pointer input and update loop.
// INDUSTRIUM's deterministic cellular physics and factory rules are kept as game systems.
// Engine saves use a separate key so the stable release is never overwritten.
const $=id=>document.getElementById(id),KEY='industrium-phaser-engine-v1';
const labConfig=parseRenderLab(location.search),storage=gameStorage(labConfig,{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)}),renderLab=labConfig?createRenderRecorder(labConfig):null;
let labWarmUntil=0,labFinalizeReady=false;
const world=new World(),factory=new Factory(world),dynamics=new Dynamics(world,factory),sound=createSound(),perfController=createPerformance(window.matchMedia('(pointer: coarse)').matches);
const living=new LivingWorld(world,factory,dynamics),intelligence=new Intelligence(world,factory,dynamics,living),autonomy=new Autonomy(factory,intelligence),player=createPlayer(world),core=createCore(factory,dynamics,living,intelligence),hybrid=createHybrid(world,factory,dynamics),structures=createStructures(world,factory);
const engineerMotion=createEngineerMotion();let lastMachineView=null,lastEffectsView=null;
let coreUI,lastCoreRender=0,playerGraphics,lastFootstep=0,lastHazardSound=0,joyAxis=0,joyPointer=null,joyJumpLatched=false;
try{perfController.setMode(storage.getItem('industrium-performance')||'auto')}catch(e){}
try{world.chunked=storage.getItem('industrium-chunks')!=='off'}catch(e){}
try{structures.enabled=storage.getItem('industrium-structures')!=='off'}catch(e){}
try{hybrid.enabled=storage.getItem('industrium-hybrid')!=='off';hybrid.detail=storage.getItem('industrium-hybrid-detail')||'auto'}catch(e){}
try{sound.setEnabled(storage.getItem('industrium-sound')!=='off');sound.setVolume(Number(storage.getItem('industrium-volume')??35)/100);sound.setAmbience(storage.getItem('industrium-ambience')!=='off')}catch(e){}
if(labConfig){perfController.setMode('balanced');world.chunked=true;structures.enabled=true;hybrid.enabled=true;hybrid.detail='auto';sound.setEnabled(false);sound.setAmbience(false);document.body.dataset.renderLab='true'}
const WIDTH=960,HEIGHT=640,SCALE=4;
let lastRouteKey='',lastPreviewKey='',lastPreviewText='',lastTerrainAt=0,lastMachinesAt=0,lastEffectsAt=0,hoverCell=null,targetZoom=1.4,worldTime=0,previewReason=null,previewGraphics,ambienceGraphics,miniOpen=false,lastMini=0,lastHud=0,previousUpdate=0;let engineerSprite=null,industrialSprites=null,spriteMode=true,shell,migration,operations,hybridGraphics,structureGraphics,fxGraphics,fxClock=0,frameCount=0,perfTime=0,autoSaveTime=0,showEffects=true,showGrid=false,batterySaver=false;let gpuFluid=null,gpuRequested=false,gpuClock=0,gpuLabel='',refraction=null,refractionRequested=false,refractionLabel='';let game,scene,texture,terrain,buildGraphics,pipeGraphics,overlayGraphics,mode='pan',material=-1,building='drill',brush=3,paused=false,speed=1,buildCell=null,buildDirection=0,lastFrame=0,acc=0;
try{spriteMode=storage.getItem('industrium-sprites')!=='off'}catch(e){}
let stableClock=false,paceSampleAt=null,paceSampleTick=world.tick,paceMeasured=null;
try{stableClock=!labConfig&&storage.getItem('industrium-clock-stable')==='on'}catch(e){}
let noticeTimer;
const notice=s=>{
 const el=$('notice');
 if(el.textContent!==s)el.textContent=s;
 el.hidden=false;clearTimeout(noticeTimer);
 noticeTimer=setTimeout(()=>{el.hidden=true},3400);
};
const materialNames=[['Sand',T.SAND],['Water',T.WATER],['Stone',T.STONE],['Ore',T.ORE],['Fire',T.FIRE],['Metal',T.METAL],['Steam',T.STEAM],['Wet Sand',T.WET_SAND],['Gold',T.GOLD],['Residue',T.RESIDUE],['Ash',T.BURNT_RESIDUE],['Ice',T.ICE],['Lava',T.LAVA],['Glass',T.GLASS],['Sandsoil',T.SANDSOIL],['Silt',T.SILT],['Oil',T.OIL],['Crystal',T.CRYSTAL],['Basalt',T.BASALT],['Acid',T.ACID],['Vapour',T.VAPOUR],['Snow',T.SNOW],['Artefact',T.ARTIFACT],['Obsidian',T.OBSIDIAN],['Fuel',T.FUEL],['Erase',T.AIR],['Dig',-1]];
const restrictedMaterials=new Set([T.ORE,T.GOLD,T.WET_SAND,T.RESIDUE,T.BURNT_RESIDUE,T.OIL,T.CRYSTAL,T.FUEL,T.ARTIFACT]);
const buildNames=['generator','drill','collector','furnace','solar','wind','storage','belt','pump','pipe','pipeoutlet','pipevalve','watertank','oilpump','oilpipe','oiloutlet','oilvalve','oiltank','steampump','steampipe','steamoutlet','steamvalve','steamtank','mixer','sifter','oilrig','distiller','combustor','battery','crystaldrill','surveyor','stabilizer','support','crusher','warehouse','deepdrill','refinery','hopper','kiln','press','filter','cooler','excavator','condenser','waterwheel'];
let livePump=null,liveStep=0,liveFrameMeasure=null,asyncSimWork=0,asyncMeasured=0,workerWakeBase=0;
const performanceNow=()=>performance.now(),profiler=createProfiler(),terrainSync=createTerrainSync({onReady:()=>livePump?.wake()});
const cycle=createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core,hooks:{
 automation:()=>sound.play('automation'),production:()=>operations?.recordProduction(),
 delivery:()=>{saveEngine(true);operations?.render();coreUI?.render()},pipeBurst:()=>saveEngine(true),structureEvent:()=>saveEngine(true),
 event:msg=>{notice(msg);if(/damage|lost|overheat|warning|failure/i.test(msg))sound.play('warning')}
}});
// Response tasks are still main-thread commits: debit the existing accumulator and
// finish downstream work in the same turn. No more than the current frame credit.
function postLab(type,data={}){
 if(!labConfig)return;
 if(window.parent!==window)window.parent.postMessage({kind:'industrium-render-lab',type,token:labConfig.token,...data},location.origin==='null'?'*':location.origin);
}
function finishGameCycle(measure){
 if(!renderLab)return cycle.finish(measure);
 seededCycle(cycle.count,()=>cycle.finish(measure));
 renderLab.commit(world.tick);
 if(world.tick%30===0)postLab('progress',{ticks:world.tick});
}
function finishRenderLab(){
 if(!renderLab?.active||!renderLab.ending||!labFinalizeReady)return;
 const camera=scene.cameras.main,stats=terrainSync.stats;
 const metrics=renderLab.finish({tier:perfController.name,speed,gpu:gpuRequested?'On':'Off',sprites:spriteMode?'On':'Off',effects:showEffects?'On':'Off',chunks:world.chunked?'On':'Off',weather:factory.weather?'On':'Off',audio:'Off',battery:batterySaver?'On':'Off',structures:structures.enabled?'On':'Off',hybrid:hybrid.enabled?'On':'Off',renderer:game.renderer.type===Phaser.WEBGL?'WebGL':'Canvas',width:camera.width,height:camera.height,zoom:camera.zoom,cameraX:Math.round(camera.midPoint.x*100)/100,cameraY:Math.round(camera.midPoint.y*100)/100,machines:factory.machines.length,activeCells:world.grid.reduce((n,t,i)=>n+(!world.blocks[i]&&t!==T.AIR&&![T.STONE,T.METAL,T.GLASS,T.SANDSOIL,T.BASALT,T.ARTIFACT,T.OBSIDIAN].includes(t)),0),activeChunks:world.activeChunks.reduce((n,t)=>n+(t?1:0),0),chunkVisits:world.chunkVisits,chunkSkips:world.chunkSkips,pipeCacheHits:pipeRenderCacheStats(factory).hits,pipeCacheMisses:pipeRenderCacheStats(factory).misses},stats);
 const state=canonicalRenderState({world,factory,dynamics,structures,hybrid,living,intelligence,autonomy,cycle});
 paused=true;invalidateTerrain();refreshButtons();$('labBanner').textContent='Disposable render sample complete';
 postLab('complete',{metrics,state});
}
function pumpMeasure(reason,label,fn){
 if(reason==='frame'&&liveFrameMeasure)return liveFrameMeasure(label,fn);
 if(!profiler.active&&!renderLab?.active)return fn();
 const start=performanceNow();try{return fn()}finally{const ms=performanceNow()-start;if(profiler.active){profiler.add(label,ms);asyncMeasured+=ms}renderLab?.section(label,ms)}
}
livePump=createFramePump({clock:performanceNow,allowed:()=>!paused&&!document.hidden&&speed===1&&terrainSync.enabled&&acc>=liveStep&&liveStep>0&&!renderLab?.ending,
 advance:reason=>pumpMeasure(reason,'Terrain physics',()=>terrainSync.advance(world,true)),
 finish:(_outcome,reason)=>{acc-=liveStep;finishGameCycle((label,fn)=>pumpMeasure(reason,label,fn))},
 onWork:({reason,ms})=>{if(reason==='wake')asyncSimWork+=ms}
});
let profileTick=0,profileWorkerStats=null,profilePumpStats=null,profileMode='',profileStartedAt=0,benchmarkController=null;
function syncClockUI(now=worldTime,sample=false){
 const target=1000/tickPeriod(perfController.config(batterySaver,stableClock).simStep,speed),b=$('clockLock'),label=$('clockStatus');
 if(sample&&!paused&&!document.hidden){
  if(paceSampleAt===null||world.tick<paceSampleTick){paceSampleAt=now;paceSampleTick=world.tick;paceMeasured=null}
  else if(now-paceSampleAt>=2500){paceMeasured=(world.tick-paceSampleTick)*1000/Math.max(1,now-paceSampleAt);paceSampleAt=now;paceSampleTick=world.tick}
 }
 if(b){const pressed=String(stableClock);if(b.getAttribute('aria-pressed')!==pressed||b.textContent!==(stableClock?'Clock On':'Clock Off')){b.textContent=stableClock?'Clock On':'Clock Off';b.classList.toggle('active',stableClock);b.setAttribute('aria-pressed',pressed)}}
 const text=(batterySaver?'Battery saver overrides clock':stableClock?'Stable clock · graphics-independent':'Graphics profile clock')+' · target '+target.toFixed(1)+' ticks/s'+(paused?' · Paused':document.hidden?' · App hidden':paceMeasured===null?' · Measuring…':' · actual '+paceMeasured.toFixed(1)+' ticks/s');
 if(label&&label.textContent!==text)label.textContent=text;
 return text;
}
function resetPace(){paceSampleAt=null;paceSampleTick=world.tick;paceMeasured=null;syncClockUI()}
function syncWorkerUI(){
 const s=terrainSync.stats,b=$('workerToggle');
 b.textContent=s.enabled?'Worker On':'Worker Off';b.classList.toggle('active',s.enabled);b.setAttribute('aria-pressed',String(s.enabled));
 const description=s.error?'Fallback: '+s.error:s.enabled?(speed===1?'Experimental worker · 1×':'Main thread at '+speed+'× speed'):'Main-thread engine';
 const text=description+' · '+s.commits+' worker commits · '+s.stale+' stale replays · '+s.fallbacks+' error fallbacks · '+Math.max(0,livePump.stats.wakeCommits-workerWakeBase)+' response-driven steps';
 if($('workerStatus').textContent!==text)$('workerStatus').textContent=text;
}
function invalidateTerrain(){livePump?.invalidate();terrainSync.cancel();syncWorkerUI()}
function resetTerrainProfile(){cancelBenchmark();acc=0;invalidateTerrain();resetPace();stopProfile('Stopped when factory changed')}
function showProfile(message='Recording complete'){
 const r=profiler.result(),w=terrainSync.stats,base=profileWorkerStats||w,seconds=Math.max(.001,(performanceNow()-profileStartedAt)/1000),ticks=Math.max(0,world.tick-profileTick);$('profileStart').textContent='Record 10 seconds';
 $('profileResult').textContent=message+' · '+r.frames+' frame intervals\n'+r.fps+' FPS average · '+r.p95+' ms p95 · '+r.over33+' frames over 33 ms\n'+r.stages.map(s=>s.label+': '+s.ms+' ms ('+s.share+'%)').join('\n')+'\nTerrain ticks: '+ticks+' ('+(ticks/seconds).toFixed(1)+' ticks/s) · '+Math.max(0,w.commits-base.commits)+' worker commits · '+Math.max(0,w.stale-base.stale)+' stale replays\nMode: '+profileMode+' → '+(w.enabled&&speed===1?'Worker':'Main thread')+'\nWorker copy '+Math.max(0,w.copyMs-base.copyMs).toFixed(2)+' ms · validation '+Math.max(0,w.validationMs-base.validationMs).toFixed(2)+' ms · apply '+Math.max(0,w.applyMs-base.applyMs).toFixed(2)+' ms · returned compute '+Math.max(0,w.workerMs-base.workerMs).toFixed(2)+' ms. Reply queue '+Math.max(0,w.queueWaitMs-base.queueWaitMs).toFixed(2)+' ms · '+Math.max(0,livePump.stats.wakeCommits-(profilePumpStats?.wakeCommits||0))+' response-driven commits. GPU work is not measured.';
}
function stopProfile(message){if(profiler.active){profiler.stop();showProfile(message)}}
function profileStart(){if(profiler.active){stopProfile('Stopped early');return}if(paused){notice('Resume the factory to record performance');return}profileTick=world.tick;profileStartedAt=performanceNow();profileWorkerStats=terrainSync.stats;profilePumpStats=livePump.stats;asyncMeasured=0;asyncSimWork=0;profileMode=terrainSync.enabled&&speed===1?'Worker':'Main thread';profiler.start();$('profileStart').textContent='Stop recording';$('profileResult').textContent='Recording for 10 seconds. Keep playing, or leave this panel open.'}
function cancelBenchmark(){benchmarkController?.abort()}
async function startBenchmark(){
 if(benchmarkController){cancelBenchmark();return}
 if(!scene||document.hidden){notice('Open the factory before running diagnostics');return}
 stopProfile('Stopped for matched diagnostic');paused=true;acc=0;invalidateTerrain();refreshButtons();
 const c=new AbortController();benchmarkController=c;
 const b=$('benchmarkStart'),status=$('benchmarkStatus'),result=$('benchmarkResult'),copy=$('benchmarkCopy');
 b.textContent='Cancel benchmark';copy.disabled=true;result.value='Running isolated factories…';status.textContent='Preparing disposable worlds. Your factory is paused.';
 try{
  const report=await runMatchedBenchmark({comparison:true,rounds:2,signal:c.signal,onProgress:p=>{status.textContent=p.load+' · '+p.mode+' · round '+p.round+'/'+p.rounds+' · '+p.completed+'/'+p.ticks+' ticks'}});
  result.value=benchmarkReport(report);copy.disabled=false;status.textContent=report.passed?(report.workerAvailable?'Complete · exact quiet and busy state match':'Complete · state match, worker fell back'):'Complete · state mismatch: keep worker off';
  notice('Diagnostic finished. Your factory remains paused.');
 }catch(e){result.value=c.signal.aborted?'Cancelled. Disposable worlds discarded.':'Diagnostic failed: '+(e.message||e);status.textContent=c.signal.aborted?'Cancelled':'Diagnostic failed';copy.disabled=false}
 finally{if(benchmarkController===c){benchmarkController=null;b.textContent='Run matched benchmark'}}
}
async function copyBenchmark(){const field=$('benchmarkResult');try{await navigator.clipboard.writeText(field.value);notice('Benchmark report copied')}catch(e){field.focus();field.select();notice('Select and copy the report')}}
document.addEventListener('visibilitychange',()=>{updateGPU();acc=0;resetPace();if(document.hidden){cancelBenchmark();invalidateTerrain();stopProfile('Stopped when app was hidden')}});
const valid=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
function status(recordVisit=true){
 const p=factory.power(),c=scene?.cameras.main,x=c?Math.max(0,Math.min(W-1,Math.floor(c.midPoint.x/SCALE))):0;
 const region=world.region(x);if(recordVisit&&factoryStarted&&!shell?.menuBlocking()&&!labConfig&&!factory.regionVisits.includes(region.id)){factory.regionVisits.push(region.id);const r=living.regions[Math.floor(x/60)];if(r)r.visits++;living.record('Expedition reached '+region.title,region.id)}
 $('power').textContent='Power '+p.production+' / '+p.use;
 $('credits').textContent='Credits $'+Math.floor(factory.credits);
 $('machines').textContent=factory.machines.length+' machines';
 $('heat').textContent='Heat '+dynamics.heatPeak;
 $('pollution').textContent='Pollution '+dynamics.pollutionPeak;
 $('worldBiome').textContent=region.title.toUpperCase()+' · '+living.getWeather(x).toUpperCase();$('worldCoords').textContent=x+', '+(c?Math.max(0,Math.min(H-1,Math.floor(c.midPoint.y/SCALE))):0);
 $('power').classList.toggle('warning',p.production<p.use);
 $('worldTime').textContent='CYCLE '+Math.max(1,Math.floor(world.tick/900)+1);
 $('playerTitle').textContent=player.style.toUpperCase()+' 01';$('playerStatus').textContent='HP '+Math.round(player.health)+' · Energy '+Math.round(player.stamina);
 updateMachineInspector();syncWorkerUI();syncClockUI(worldTime,true);
 operations?.updateOverview();operations?.updateEconomy();
}
function updateMachineInspector(){
 const visible=!$('gameSheet').hidden&&!$('operationsBody').hidden&&!$('tabInspector').closest('[data-section]').hidden&&$('tabInspector').classList.contains('active');
 const m=(mode==='inspect'||visible)?operations?.selection():null;
 const info=m?factory.diagnose(m):null,route=info?.route;
 if(visible)operations?.updateInspector(info);
 const key=m?[m.x,m.y,route?.x,route?.y,info.condition].join(':'):'';
 if(overlayGraphics&&key!==lastRouteKey){lastRouteKey=key;drawMachineRoute(overlayGraphics,m,route,info?.condition)}
}
function refreshButtons(){
 if(mode!=='build')buildCell=null;
 if(mode!=='pan'&&miniOpen){miniOpen=false;$('miniMapPanel').hidden=true;$('mapToggle').setAttribute('aria-expanded','false')}
 refreshBuildControls();
 for(const b of document.querySelectorAll('[data-material]'))b.classList.toggle('active',mode==='paint'&&material===Number(b.dataset.material));
 for(const b of document.querySelectorAll('[data-machine]'))b.classList.toggle('active',mode==='build'&&building===b.dataset.machine);
 for(const id of ['pan','walk','inspect']){
  $(id).classList.toggle('active',mode===id);
  $(id).setAttribute('aria-pressed',String(mode===id));
 }
 $('paint').classList.toggle('active',mode==='paint'&&material===-1);
 document.querySelector('[data-pane="build"]').classList.toggle('toolActive',mode==='build');
 document.querySelector('[data-pane="terrain"]').classList.toggle('toolActive',mode==='paint');
 $('playerHud').hidden=mode!=='walk';
 $('cameraRail').hidden=mode!=='pan';
 $('terrainHint').hidden=factory.creative;
 $('playerStyle').value=player.style;$('touchControls').hidden=mode!=='walk';$('followPlayer').textContent=player.follow?'Follow On':'Follow Off';$('followPlayer').classList.toggle('active',player.follow);
 $('pause').textContent=paused?'Resume':'Pause';
 $('pause').setAttribute('aria-pressed',String(paused));
 $('speed').textContent=speed+'× speed';syncClockUI();$('toolName').textContent=(mode==='build'?(CATALOG[building]?.title||building):mode==='paint'?(material===-1?'Excavate':materialNames.find(m=>m[1]===material)?.[0]||'Terrain'):mode==='inspect'?'Inspector':mode==='walk'?'Engineer':'Camera');
}
function updateGPU(time=worldTime){
 if(!paused)gpuClock=time;
 const state=gpuFluid?.update(gpuClock,{requested:gpuRequested,quality:perfController.name,battery:batterySaver,effects:showEffects,hidden:document.hidden})||'Unavailable';
 if(state!==gpuLabel){gpuLabel=state;const b=$('gpuEffects'),status=$('gpuStatus');if(b){b.textContent=gpuRequested?'GPU On':'GPU Off';b.classList.toggle('active',gpuRequested);b.setAttribute('aria-pressed',String(gpuRequested));b.disabled=state==='Unavailable'||state==='Fallback'}if(status)status.textContent=state==='Active'?'WebGL active · subtle terrain sheen':state==='Standby'?'Standby · quality, effects or battery saver':state==='Unavailable'?'Unavailable · classic rendering':state==='Fallback'?'GPU unavailable this session · classic rendering':'Optional WebGL · disabled by default'}
 const refState=refraction?.update(gpuClock,{requested:refractionRequested,quality:perfController.name,battery:batterySaver,effects:showEffects,hidden:document.hidden})||'Unavailable';
 if(refState!==refractionLabel){refractionLabel=refState;const b=$('refractionToggle'),status=$('refractionStatus');if(b){b.textContent=refractionRequested?'Refraction On':'Refraction Off';b.classList.toggle('active',refractionRequested);b.setAttribute('aria-pressed',String(refractionRequested));b.disabled=refState==='Unavailable'||refState==='Fallback'}if(status)status.textContent=refState==='Active'?'WebGL active · terrain-only refraction':refState==='Standby'?'Standby · quality, effects, display or battery saver':refState==='Unavailable'?'Unavailable · classic rendering':refState==='Fallback'?'Fallback · classic rendering':'Optional WebGL · disabled by default'}
 return state
}
function makeTools(){
 $('profileStart').onclick=profileStart;$('benchmarkStart').onclick=startBenchmark;$('benchmarkCopy').onclick=copyBenchmark;
 $('workerToggle').onclick=()=>{stopProfile('Stopped when engine mode changed');livePump.invalidate();workerWakeBase=livePump.stats.wakeCommits;terrainSync.enable(!terrainSync.enabled);syncWorkerUI();notice(terrainSync.enabled?'Experimental terrain worker enabled at 1× speed':'Standard engine enabled')};syncWorkerUI();
 const mat=$('materials'),machines=$('factoryTools');
 for(const [name,id] of materialNames){if(id===-1)continue;const b=document.createElement('button');b.textContent=name;b.dataset.material=id;b.dataset.restricted=restrictedMaterials.has(id)?'1':'0';if(id>=0&&COLORS[id]){const color=COLORS[id];b.style.borderLeft='4px solid rgb('+color.join(',')+')'}b.onclick=()=>{if(!factory.creative&&id!==-1){notice('Career Mode: free material spawning is locked. Use Excavate or switch to Creative.');sound.play('error');return}material=id;mode='paint';refreshButtons();sound.play('select');notice(name+' tool selected')};mat.append(b)}
 for(const kind of buildNames){const b=document.createElement('button');const title=document.createElement('strong'),price=document.createElement('small');title.textContent=CATALOG[kind]?.title||kind;price.textContent='$'+PRICES[kind];b.append(title,price);b.dataset.machine=kind;b.onclick=()=>{if(!unlocked(kind,factory)){notice((CATALOG[kind]?.title||kind)+' locked: '+unlockHint(kind));shell?.refreshCatalog();return}building=kind;buildCell=null;buildDirection=0;mode='build';refreshButtons();sound.play('select');notice('Touch the world to preview '+(CATALOG[kind]?.title||kind))};machines.append(b)}
 for(const id of ['paint','pan','walk','inspect'])$(id).onclick=()=>{shell?.closeSheet();if(id==='paint')material=-1;player.follow=id==='walk';hoverCell=null;mode=id;sound.play('select');refreshButtons();notice(id==='pan'?'Drag to pan · Pinch to zoom':id==='walk'?'Use the joystick or tap to walk':id==='inspect'?'Tap a machine to inspect it':'Drag over terrain to excavate')};
 $('buildConfirm').onclick=()=>{if(mode==='build'&&buildCell)placeBuilding(buildCell)};
 $('buildRotate').onclick=()=>{buildDirection=(buildDirection+1)%4;refreshBuildControls()};
 $('buildCancel').onclick=()=>{buildCell=null;hoverCell=null;refreshBuildControls()};
 $('pause').onclick=()=>{if(!factoryStarted||shell?.menuBlocking())return;paused=!paused;acc=0;resetPace();renderEngineer(worldTime,0,true);if(paused)invalidateTerrain();else cancelBenchmark();sound.play(paused?'pause':'resume');refreshButtons()};
 $('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;acc=0;invalidateTerrain();resetPace();sound.play('click');refreshButtons()};
 $('clockLock').onclick=()=>{stableClock=!stableClock;acc=0;livePump.invalidate();resetPace();try{storage.setItem('industrium-clock-stable',stableClock?'on':'off')}catch(e){}notice(stableClock?'Stable simulation clock enabled (battery saver still takes priority)':'Graphics profile controls simulation pace')};syncClockUI();
 $('refractionToggle').onclick=()=>{refractionRequested=!refractionRequested;refractionLabel='';updateGPU();notice(refractionRequested?'Optional terrain refraction requested':'Terrain refraction off')};
 $('gpuEffects').onclick=()=>{gpuRequested=!gpuRequested;gpuLabel='';updateGPU();notice(gpuRequested?'Optional GPU fluid lighting requested':'GPU fluid lighting off')};
 $('effects').onclick=()=>{showEffects=!showEffects;$('effects').classList.toggle('active',showEffects);$('effects').textContent='Effects '+(showEffects?'On':'Off');if(!showEffects){fxGraphics?.clear();hybridGraphics?.clear();structureGraphics?.clear()}updateGPU()};
 $('grid').onclick=()=>{showGrid=!showGrid;$('grid').classList.toggle('active',showGrid);$('grid').textContent='Grid '+(showGrid?'On':'Off')};
 $('soundToggle').textContent=sound.enabled?'Sound On':'Sound Off';$('soundToggle').classList.toggle('active',sound.enabled);$('soundVolume').value=Math.round(sound.volume*100);
 $('soundToggle').onclick=()=>{sound.setEnabled(!sound.enabled);$('soundToggle').textContent=sound.enabled?'Sound On':'Sound Off';$('soundToggle').classList.toggle('active',sound.enabled);try{storage.setItem('industrium-sound',sound.enabled?'on':'off')}catch(e){}if(sound.enabled)sound.play('select')};
 $('playerStyle').onchange=e=>{player.style=e.target.value;sound.play('select');saveEngine(true);refreshButtons()};
 $('soundAmbience').textContent=sound.ambience?'Ambience On':'Ambience Off';$('soundAmbience').classList.toggle('active',sound.ambience);
 $('soundAmbience').onclick=()=>{sound.setAmbience(!sound.ambience);$('soundAmbience').textContent=sound.ambience?'Ambience On':'Ambience Off';$('soundAmbience').classList.toggle('active',sound.ambience);try{storage.setItem('industrium-ambience',sound.ambience?'on':'off')}catch(e){}};
 $('soundVolume').oninput=e=>{sound.setVolume(Number(e.target.value)/100);try{storage.setItem('industrium-volume',e.target.value)}catch(e){}};
 $('performanceMode').value=perfController.mode;
 $('performanceMode').onchange=e=>{livePump.invalidate();perfController.setMode(e.target.value);acc=0;resetPace();try{storage.setItem('industrium-performance',perfController.mode)}catch(err){}updateGPU();notice('Performance profile: '+perfController.mode)};
 $('chunkToggle').textContent=world.chunked?'Chunks On':'Chunks Off';$('chunkToggle').classList.toggle('active',world.chunked);
 $('chunkToggle').onclick=()=>{invalidateTerrain();world.chunked=!world.chunked;world.chunkEpoch=-1;$('chunkToggle').textContent=world.chunked?'Chunks On':'Chunks Off';$('chunkToggle').classList.toggle('active',world.chunked);try{storage.setItem('industrium-chunks',world.chunked?'on':'off')}catch(e){}notice('Chunk acceleration '+(world.chunked?'enabled':'disabled'))};
 $('spriteToggle').textContent=spriteMode?'Sprites On':'Sprites Off';$('spriteToggle').classList.toggle('active',spriteMode);
 $('spriteToggle').onclick=()=>{spriteMode=!spriteMode;$('spriteToggle').textContent=spriteMode?'Sprites On':'Sprites Off';$('spriteToggle').classList.toggle('active',spriteMode);buildGraphics?.setVisible(!spriteMode);if(!spriteMode)industrialSprites?.destroy();else renderMachines(worldTime);try{storage.setItem('industrium-sprites',spriteMode?'on':'off')}catch(e){}notice('Animated machine sprites '+(spriteMode?'enabled':'disabled'))};
 $('structureToggle').textContent=structures.enabled?'Structures On':'Structures Off';$('structureToggle').classList.toggle('active',structures.enabled);
 $('structureToggle').onclick=()=>{structures.enabled=!structures.enabled;$('structureToggle').textContent=structures.enabled?'Structures On':'Structures Off';$('structureToggle').classList.toggle('active',structures.enabled);if(!structures.enabled)structureGraphics?.clear();try{storage.setItem('industrium-structures',structures.enabled?'on':'off')}catch(e){}notice('Structural physics '+(structures.enabled?'enabled':'disabled'))};
 $('hybridToggle').textContent=hybrid.enabled?'Hybrid On':'Hybrid Off';$('hybridToggle').classList.toggle('active',hybrid.enabled);
 $('hybridToggle').onclick=()=>{hybrid.enabled=!hybrid.enabled;$('hybridToggle').textContent=hybrid.enabled?'Hybrid On':'Hybrid Off';$('hybridToggle').classList.toggle('active',hybrid.enabled);if(!hybrid.enabled)hybridGraphics?.clear();try{storage.setItem('industrium-hybrid',hybrid.enabled?'on':'off')}catch(e){}notice('Hybrid rendering and microphysics '+(hybrid.enabled?'enabled':'disabled'))};
 $('hybridDetail').value=hybrid.detail;
 $('hybridDetail').onchange=e=>{hybrid.detail=e.target.value;try{storage.setItem('industrium-hybrid-detail',hybrid.detail)}catch(err){}notice('Hybrid detail: '+hybrid.detail)};
 $('batterySaver').onclick=()=>{livePump.invalidate();batterySaver=!batterySaver;acc=0;resetPace();$('batterySaver').classList.toggle('active',batterySaver);$('batterySaver').textContent='Saver '+(batterySaver?'On':'Off');updateGPU();notice('Battery saver '+(batterySaver?'enabled: reduced render and simulation frequency':'disabled'))};
 $('environment').onclick=()=>{dynamics.active=!dynamics.active;$('environment').textContent='Dynamics '+(dynamics.active?'On':'Off');$('environment').classList.toggle('active',dynamics.active);notice('Environmental simulation '+(dynamics.active?'enabled':'paused'))};
 $('home').onclick=()=>travel(120,87.5);
 $('followPlayer').onclick=()=>{player.follow=!player.follow;refreshButtons();sound.play('select');notice(player.follow?'Camera follows engineer':'Free camera enabled')};
 const requestJump=()=>{if(mode==='walk'&&!paused)player.jump()};
 $('jumpBtn').onpointerdown=e=>{e.preventDefault();requestJump()};
 $('jumpBtn').onclick=e=>{if(e.detail===0)requestJump()};
 const pad=$('joyPad'),knob=$('joyKnob');
 const moveJoy=e=>{const r=pad.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),radius=r.width*.38;joyAxis=Math.max(-1,Math.min(1,dx/radius));knob.style.transform='translate('+Math.round(Math.max(-radius,Math.min(radius,dx)))+'px,'+Math.round(Math.max(-radius,Math.min(radius,dy)))+'px)';if(dy<-radius*.6&&!joyJumpLatched){joyJumpLatched=true;requestJump()}if(dy>-radius*.25)joyJumpLatched=false};
 pad.addEventListener('pointerdown',e=>{e.preventDefault();joyPointer=e.pointerId;pad.setPointerCapture(e.pointerId);moveJoy(e)});
 pad.addEventListener('pointermove',e=>{if(e.pointerId===joyPointer){e.preventDefault();moveJoy(e)}});
 const releaseJoy=e=>{if(e.pointerId===joyPointer){joyPointer=null;joyAxis=0;joyJumpLatched=false;knob.style.transform='translate(0,0)'}};
 pad.addEventListener('pointerup',releaseJoy);pad.addEventListener('pointercancel',releaseJoy);pad.addEventListener('lostpointercapture',releaseJoy);
 $('mapToggle').onclick=()=>{miniOpen=!miniOpen;$('miniMapPanel').hidden=!miniOpen;$('mapToggle').setAttribute('aria-expanded',String(miniOpen));if(miniOpen)drawMiniMap(true)};
 $('miniMapClose').onclick=()=>{miniOpen=false;$('miniMapPanel').hidden=true;$('mapToggle').setAttribute('aria-expanded','false')};
 $('miniMap').onclick=e=>{if(!scene)return;const r=e.currentTarget.getBoundingClientRect(),x=Math.max(0,Math.min(W-1,Math.floor((e.clientX-r.left)/r.width*W))),y=Math.max(0,Math.min(H-1,Math.floor((e.clientY-r.top)/r.height*H)));travel(x,y);notice('Camera moved to '+world.region(x).title)};
 $('zoomIn').onclick=()=>{sound.play('zoom');setZoom(1.25)};
 $('zoomOut').onclick=()=>{sound.play('zoom');setZoom(.8)};
 $('save').onclick=()=>saveEngine();
 const code=$('factorySaveCode');
 const showTransfer=importing=>{
  $('factoryTransfer').hidden=false;
  $('copyFactory').hidden=importing;
  $('importFactory').hidden=!importing;
  code.readOnly=!importing;
  code.value=importing?'':storage.getItem(KEY);
  code.focus();
  if(!importing)code.select();
 };
 $('exportFactory').onclick=()=>{if(saveEngine(true))showTransfer(false)};
 $('openImportFactory').onclick=()=>showTransfer(true);
 $('copyFactory').onclick=async()=>{
  code.focus();code.select();
  try{await navigator.clipboard.writeText(code.value);notice('Save code copied')}
  catch{notice('Save code selected. Long press the selection and tap Copy.')}
 };
 $('importFactory').onclick=()=>{
  let data;
  try{data=decodeFactorySave(code.value,W*H,Object.keys(T).length)}catch{notice('That save code is invalid or incomplete');return}
  if(!confirm('Import factory — Seed '+data.seed+' · '+data.factory.m.length+' machines? This replaces only this game’s current factory. The source game stays unchanged. Keep your private backup.'))return;
  if(factoryStarted&&!saveEngine(true))return;
  const previous=storage.getItem(KEY);
  try{
   storage.setItem(KEY,JSON.stringify(data));
   if(!loadEngine()){
    if(previous===null)storage.removeItem(KEY);else storage.setItem(KEY,previous);loadEngine();notice('Import failed. Previous factory restored.');return;
   }
   refreshLoadedFactory();$('factoryTransfer').hidden=true;code.value='';shell?.resumeAfterLoad();notice('Factory imported');
  }catch{notice('Could not save the imported factory')}
 };
 $('load').onclick=()=>{if(loadEngine()){refreshLoadedFactory();notice('Engine save loaded')}else notice('No engine save found')};
 $('new').onclick=()=>{if(!confirm('Replace the Phaser autosave with a new random planet?'))return;newWorld()};
 refreshButtons();
}
function refreshLoadedFactory(){
 coreUI?.render();renderTerrain();renderMachines();status();operations?.render();migration?.render();
 shell?.updateMenu();shell?.refreshCatalog();shell?.syncMaterials();
}
function setZoom(mult){if(!scene)return;targetZoom=Phaser.Math.Clamp(targetZoom*mult,.65,4.5);status()}
function clampCamera(){if(scene){const c=scene.cameras.main;applyCameraPose(c,clampPose(cameraPose(c)))}}
function renderEngineer(time=worldTime,delta=0,reset=false){
 const pose=reset?engineerMotion.reset(player):engineerMotion.update(player,delta);
 if(engineerSprite){if(reset||pose.snapped)engineerSprite.reset(time,perfController.name,pose);else engineerSprite.update(time,perfController.name,pose)}
 else if(playerGraphics)player.draw(playerGraphics,time,pose);
 renderLab?.draw('engineer');return pose;
}
function resetPresentation(){
 const pose=renderEngineer(worldTime,0,true);lastMachineView=null;lastEffectsView=null;
 if(scene){const c=scene.cameras.main;targetZoom=c.zoom;applyCameraPose(c,player.follow?followPose(cameraPose(c),pose.x*SCALE,pose.y*SCALE-40,0,true):clampPose(cameraPose(c)))}
}
function saveEngine(silent=false){if(labConfig)return true;if(!factoryStarted){if(!silent)notice('Start or load a factory before saving');return false}try{if(!silent)sound.play('save');storage.setItem(KEY,JSON.stringify({grid:Array.from(world.grid),seed:world.seed,factory:factory.serialize(),environment:dynamics.snapshot(),living:living.snapshot(),intelligence:intelligence.snapshot(),autonomy:autonomy.snapshot(),player:player.snapshot(),structures:structures.snapshot(),savedAt:Date.now()}));if(!silent)notice('Factory saved');return true}catch(e){notice('Save failed: '+e.message);return false}}
function newWorld(seed,options={}){resetTerrainProfile();buildCell=null;refreshBuildControls();const creative=options.creative??factory.creative,weather=options.weather??factory.weather;factoryStarted=true;world.generate(seed);factory.load({creative,weather});operations?.resetOverview();dynamics.reset();living.reset();intelligence.reset();autonomy.reset();player.spawn();core.reset();hybrid.reset();structures.reset();resetPresentation();world.dirty=true;saveEngine(true);renderTerrain();renderMachines();status();operations?.render();migration?.render();coreUI?.render();shell?.refreshCatalog();shell?.updateMenu();notice('New planet ready · Seed '+world.seed)}
function travel(x,y,recordVisit=true){if(!scene)return;const c=scene.cameras.main;targetZoom=c.zoom;applyCameraPose(c,clampPose({...cameraPose(c),x:x*SCALE,y:y*SCALE}));lastMachineView=null;lastEffectsView=null;status(recordVisit)}
function loadEngine(){resetTerrainProfile();try{const s=JSON.parse(storage.getItem(KEY));if(!validMenuSave(s,{legacy:true}))return false;validateWaterNetworkSave(s.factory?.m||s.factory?.machines||[],s.grid);if(!world.import(s.grid))return false;buildCell=null;refreshBuildControls();world.seed=s.seed||0;factory.load(s.factory||{});operations?.resetOverview();dynamics.restore(s.environment);living.restore(s.living);intelligence.restore(s.intelligence);autonomy.restore(s.autonomy);player.restore(s.player);core.reset();hybrid.reset();structures.restore(s.structures);resetPresentation();$('structureToggle').textContent=structures.enabled?'Structures On':'Structures Off';$('structureToggle').classList.toggle('active',structures.enabled);factoryStarted=true;return true}catch(e){return false}}
function labSection(label,fn){if(!renderLab?.active)return fn();const t=performanceNow();try{return fn()}finally{renderLab.section(label,performanceNow()-t)}}
function renderTerrain(time=worldTime){renderLab?.draw('terrain');gpuFluid?.sync();if(paintTerrain(texture,world,time,!batterySaver))refraction?.sync()}
function drawMiniMap(force=false){
 if(!miniOpen||!scene||!texture||(!force&&worldTime-lastMini<800))return;lastMini=worldTime;
 const el=$('miniMap'),ctx=el.getContext('2d',{alpha:false});if(!ctx)return;
 ctx.clearRect(0,0,W,H);ctx.drawImage(texture.getSourceImage(),0,0,W,H);
 ctx.fillStyle='#f2fff6';for(const m of factory.machines)ctx.fillRect(m.x-1,m.y-1,3,3);
 ctx.fillStyle='#f9c179';ctx.fillRect(Math.round(player.x)-1,Math.round(player.y)-1,3,3);
 const camera=scene.cameras.main,v=cameraView(camera,SCALE),left=Math.max(0,v.left),top=Math.max(0,v.top),ww=Math.max(0,Math.min(W,v.right)-left),hh=Math.max(0,Math.min(H,v.bottom)-top);
 ctx.strokeStyle='#8ef4cf';ctx.lineWidth=1.4;ctx.strokeRect(left+.5,top+.5,ww,hh);
}
function renderMachines(time=0){if(scene)lastMachineView=cameraView(scene.cameras.main);labSection('Pipe links',()=>drawPipeLinks(pipeGraphics,factory,scene?.cameras.main));drawSupportLinks(pipeGraphics,factory,scene?.cameras.main);if(spriteMode&&industrialSprites){buildGraphics?.setVisible(false);industrialSprites.draw(time,scene?.cameras.main,perfController.name);renderLab?.draw('machines',industrialSprites.count());return}buildGraphics?.setVisible(true);const cam=scene?.cameras.main,view=cam?cameraView(cam,SCALE):null;drawMachines(buildGraphics,factory,time,view,perfController.name);renderLab?.draw('machines',0)}
function renderEffects(time){if(scene)lastEffectsView=cameraView(scene.cameras.main);renderLab?.draw('effects');drawAtmosphere(fxGraphics,world,time,showEffects,showGrid,scene?.cameras.main.zoom||1,factory.weather?living.weather:[]);if(hybridGraphics){if(showEffects&&hybrid.enabled)hybrid.draw(hybridGraphics,time,hybrid.detail==='auto'?perfController.name:hybrid.detail,factory.weather?living.weather:[],scene?.cameras.main);else hybridGraphics.clear()}if(structureGraphics){if(showEffects&&structures.enabled)structures.draw(structureGraphics,scene?.cameras.main,hybrid.detail);else structureGraphics.clear()}if(ambienceGraphics)ambienceGraphics.clear()}
function worldPoint(pointer){const p=screenToWorld(cameraPose(scene.cameras.main),pointer.x,pointer.y);return{x:Math.floor(p.x/SCALE),y:Math.floor(p.y/SCALE)}}
function refreshBuildControls(){
 const active=mode==='build'&&buildCell!==null;
 $('buildControls').hidden=!active;
 if(!active)return;
 const reason=factory.canPlace(building,buildCell.x,buildCell.y);
 $('buildConfirm').disabled=!!reason;
 $('buildStatus').textContent=reason||((CATALOG[building]?.title||building)+' · $'+PRICES[building]);
 $('buildRotate').hidden=!ROTATABLE_MACHINES.has(building);
 $('buildRotate').textContent=isValve({kind:building})?'Axis '+((buildDirection&1)?'↕ vertical':'↔ horizontal'):'Rotate '+['→','↓','←','↑'][buildDirection];
}
function placeBuilding(p){
 const result=factory.place(building,p.x,p.y,buildDirection);
 sound.play(result?'error':['generator','solar','wind','battery'].includes(building)?'power':['drill','deepdrill','oilrig','excavator'].includes(building)?'drill':'build');
 notice(result||'Built '+(CATALOG[building]?.title||building));
 if(!result){buildCell=null;hoverCell=null;core.refresh();saveEngine(true);renderMachines();status();operations?.render()}
 refreshBuildControls();
}
function editTerrain(p,first){
 if(!valid(p.x,p.y))return;
 if(!factory.creative&&material!==-1){if(first){notice('Career Mode cannot spawn material. Select Excavate instead.');sound.play('error')}return}
 if(material===-1){if(first)sound.play('dig');const n=factory.dig(p.x,p.y,brush);if(first)notice('Excavated '+n+' terrain cells')}
 else{if(first)sound.play(material===T.WATER?'water':material===T.LAVA?'lava':material===T.STEAM?'steam':'paint');world.paint(p.x,p.y,material,brush)}
}
function interact(pointer){
 const p=worldPoint(pointer);if(!valid(p.x,p.y))return;
 if(mode==='walk'){player.walkTo(p.x);sound.play('select');return}
 if(mode==='inspect'){sound.play('inspect');const m=factory.machines.find(m=>m.x===p.x&&m.y===p.y)||factory.machineAt(p.x,p.y);operations?.inspect(m);if(m){coreUI?.hide();shell?.openSheet('industry',true)}updateMachineInspector();notice(m?(CATALOG[m.kind]?.title||m.kind)+' · '+(m.lastAction||'Ready')+' · Health '+(m.integrity??100)+'%':world.region(p.x).title+' · material '+world.at(p.x,p.y));return}
 if(mode==='build'){
  if(isPipe({kind:building}))Object.assign(p,factory.snapPipeCell(p.x,p.y,building));
  if(pointer.wasTouch){buildCell=p;refreshBuildControls()}
  else placeBuilding(p);
 }
}
function startPhaser(){
 if(!window.Phaser){$('error').textContent='Phaser could not load. Check your connection and try reloading.';$('loading').textContent='Game engine unavailable';return}
 class FactoryScene extends Phaser.Scene{
  constructor(){super({key:'FactoryWorld'})}
  create(){
   scene=this;
   const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
   texture=this.textures.addCanvas('planet-terrain',canvas);
   terrain=this.add.image(0,0,'planet-terrain').setOrigin(0,0).setScale(SCALE).setDepth(0);
   gpuFluid=createGPUFluidEffects(this,world,SCALE,Phaser);refraction=createTerrainRefraction(this,texture,()=>paintedTerrainGrid(texture),SCALE,Phaser);gpuLabel='';refractionLabel='';updateGPU(0);
   pipeGraphics=this.add.graphics().setDepth(4);buildGraphics=this.add.graphics().setDepth(5);
   industrialSprites=createIndustrialSprites(this,factory);
   overlayGraphics=this.add.graphics().setDepth(10);
   previewGraphics=this.add.graphics().setDepth(9);
   ambienceGraphics=this.add.graphics().setDepth(2);
   hybridGraphics=this.add.graphics().setDepth(3);
   structureGraphics=this.add.graphics().setDepth(4);
   fxGraphics=this.add.graphics().setDepth(6);
   engineerSprite=createEngineerSprite(this,player);
   playerGraphics=engineerSprite?null:this.add.graphics().setDepth(8);
   this.cameras.main.removeBounds().setRoundPixels(false).setZoom(targetZoom).centerOn(240,350);clampCamera();
   this.scale.on('resize',()=>{const c=this.cameras.main;targetZoom=c.zoom;applyCameraPose(c,clampPose({...cameraPose(c),x:c.midPoint.x,y:c.midPoint.y}));lastMachineView=null;lastEffectsView=null;status()});
   const touches=new Map(),stroke=new Map();
   let press=null,pinch=null,gesturing=false;
   const moveCamera=(dx,dy)=>{
    if(player.follow){player.follow=false;refreshButtons()}
    const cam=this.cameras.main;
    targetZoom=cam.zoom;applyCameraPose(cam,panPose(cameraPose(cam),dx,dy));
   };
   const pinchSample=()=>{
    const [a,b]=touches.values();
    return {distance:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2};
   };
   const stageTerrain=p=>{
    const cell=worldPoint(p);
    if(valid(cell.x,cell.y))stroke.set(cell.y*W+cell.x,cell);
   };
   const cancelPress=()=>{press=null;stroke.clear();hoverCell=null};
   this.keys=this.input.keyboard?.addKeys('W,A,D,UP,LEFT,RIGHT,SPACE');
   this.input.on('pointerdown',p=>{
    sound.unlock();
    if(p.wasTouch){
     touches.set(p.id,p);
     if(touches.size>=2){gesturing=true;targetZoom=this.cameras.main.zoom;pinch=pinchSample();cancelPress();return}
     if(gesturing)return;
    }
    press={id:p.id,mode,x:p.x,y:p.y,lastX:p.x,lastY:p.y,panning:mode==='pan'};
    if(mode==='paint'){
     if(p.wasTouch){stageTerrain(p);hoverCell=worldPoint(p)}
     else editTerrain(worldPoint(p),true);
    }
   });
   this.input.on('pointermove',p=>{
    if(touches.size>=2){
     if(!touches.has(p.id))return;
     const next=pinchSample();
     if(pinch&&pinch.distance>4&&next.distance>4){
      if(player.follow){player.follow=false;refreshButtons()}
      const cam=this.cameras.main,pose=pinchPose(cameraPose(cam),pinch,next);targetZoom=pose.zoom;applyCameraPose(cam,pose);
     }
     pinch=next;return;
    }
    if(gesturing)return;
    if(!press||press.id!==p.id||!p.isDown){if(!p.wasTouch)hoverCell=worldPoint(p);return}
    if(press.mode!==mode){cancelPress();return}
    if(mode!=='paint'&&Math.hypot(p.x-press.x,p.y-press.y)>=13)press.panning=true;
    if(press.panning){
     moveCamera(p.x-press.lastX,p.y-press.lastY);hoverCell=null;
     press.lastX=p.x;press.lastY=p.y;return;
    }
    hoverCell=worldPoint(p);
    if(mode==='paint'){
     if(p.wasTouch)stageTerrain(p);
     else editTerrain(hoverCell,false);
    }
   });
   const finishPointer=(p,cancelled=false)=>{
    if(p.wasTouch)touches.delete(p.id);
    if(gesturing){
     if(!touches.size){gesturing=false;pinch=null}
     else if(touches.size>=2)pinch=pinchSample();
     return;
    }
    if(!press||press.id!==p.id)return;
    if(!cancelled&&press.mode===mode&&!press.panning){
     if(mode==='paint'&&p.wasTouch){
      stageTerrain(p);
      let first=true;
      for(const cell of stroke.values()){editTerrain(cell,first);first=false}
     }else if(mode!=='paint'&&Math.hypot(p.x-press.x,p.y-press.y)<13)interact(p);
    }
    cancelPress();
   };
   this.input.on('pointerup',p=>finishPointer(p,p.event?.type==='touchcancel'));
   this.input.on('pointerupoutside',p=>finishPointer(p,true));
   this.input.on('gameout',()=>{touches.clear();gesturing=false;pinch=null;cancelPress()});
   this.input.on('wheel',(_pointer,_objects,_dx,dy)=>{setZoom(dy>0?.9:1.1)});


   this.input.addPointer(2);
   renderTerrain();renderMachines();
   resetPresentation();
   status();
   $('loading').classList.add('hide');
   $('engine').textContent='Phaser '+Phaser.VERSION+' · '+(this.game.renderer.type===Phaser.WEBGL?'WebGL':'Canvas');
   if(renderLab){labWarmUntil=performanceNow()+500;this.input.enabled=false;this.game.events.on('postrender',()=>{renderLab.postRender();finishRenderLab()});postLab('ready')}
  }
  update(time,delta){
   const elapsed=previousUpdate?time-previousUpdate:delta;
   previousUpdate=time;
   worldTime=time;
   updateGPU(time);
   const frameStart=performanceNow(),queuedAsync=asyncSimWork,queuedMeasured=asyncMeasured;asyncSimWork=0;asyncMeasured=0;let simCost=0,renderCost=0;
   const camera=this.cameras.main;
   if(camera.zoom!==targetZoom){applyCameraPose(camera,clampPose({...cameraPose(camera),zoom:damp(camera.zoom,targetZoom,elapsed,55)}))}
   const cell=buildCell||hoverCell;
   const previewKey=cell&&['build','paint','inspect'].includes(mode)?[mode,cell.x,cell.y,brush,material,building,buildDirection,Math.floor(factory.credits),factory.machines.length].join(':'):'';
   if(previewKey!==lastPreviewKey){
    lastPreviewKey=previewKey;
    if(previewKey){
     previewReason=drawPlacement(previewGraphics,{mode,cell,brush,material,building,factory,world,direction:buildDirection});
     const label=$('previewHint');label.hidden=!!buildCell;if(buildCell)refreshBuildControls();
     const message=mode==='build'?(previewReason||'Ready · $'+PRICES[building]):mode==='inspect'?'Select a machine':'Brush '+brush;
     if(message!==lastPreviewText){label.textContent=message;lastPreviewText=message}
    }else{previewGraphics?.clear();$('previewHint').hidden=true}
   }
   if(renderLab&&!renderLab.active&&!renderLab.finished&&labWarmUntil&&performanceNow()>=labWarmUntil){paused=false;acc=0;terrainSync.enable(labConfig.mode==='worker');renderLab.start();refreshButtons();syncWorkerUI();$('labBanner').textContent='Disposable · '+labConfig.load+' · '+labConfig.mode;postLab('progress',{ticks:0})}
   if(paused){const view=cameraView(camera);if(viewNeedsRefresh(lastMachineView,view,32)||(time-lastMachinesAt>=33&&viewNeedsRefresh(lastMachineView,view,16))){labSection('Machine render prep',()=>renderMachines(time));lastMachinesAt=time}if(time-lastEffectsAt>=65&&viewNeedsRefresh(lastEffectsView,view,24)){labSection('Effect render prep',()=>renderEffects(time));lastEffectsAt=time}stopProfile('Stopped when game paused');return}
   const keyLeft=this.keys?.A?.isDown||this.keys?.LEFT?.isDown,keyRight=this.keys?.D?.isDown||this.keys?.RIGHT?.isDown;
   player.setInput(mode==='walk'?(joyAxis+(keyRight?1:0)-(keyLeft?1:0)):0);
   if(mode==='walk'&&(this.keys?.W?.isDown||this.keys?.UP?.isDown||this.keys?.SPACE?.isDown)&&player.grounded)player.jump();
   const wasGrounded=player.grounded,oldHealth=player.health;if(player.step(delta))sound.play('jump');if(!wasGrounded&&player.grounded)sound.play('land');if(player.health<oldHealth&&time-lastHazardSound>3200){sound.play('warning');lastHazardSound=time}
   if(mode==='walk'&&player.moving&&time-lastFootstep>320){lastFootstep=time;sound.play('footstep')}
   const visual=renderEngineer(time,elapsed);if(player.follow)applyCameraPose(camera,followPose(cameraPose(camera),visual.x*SCALE,visual.y*SCALE-40,elapsed,visual.snapped));
   acc=addFrameCredit(acc,delta);
   const cfg=perfController.config(batterySaver,stableClock),step=cfg.simStep;
   let measured=queuedMeasured;
   const timed=(label,start)=>{if(profiler.active||renderLab?.active){const ms=performanceNow()-start;if(profiler.active){profiler.add(label,ms);measured+=ms}renderLab?.section(label,ms)}};
   const measure=(label,fn)=>{const t=profiler.active||renderLab?.active?performanceNow():0;const result=fn();timed(label,t);return result};
   const simStart=performanceNow();
   if(speed===1&&terrainSync.enabled&&!document.hidden){liveStep=step;liveFrameMeasure=measure;try{livePump.beginFrame({steps:cfg.steps,budget:12,wall:14,wake:true})}finally{liveFrameMeasure=null}}
   else{livePump.invalidate();const result=drainPacedTicks({credit:acc,step,speed,steps:cfg.steps,clock:performanceNow,startedAt:simStart,
    allowed:()=>!renderLab?.ending,
    advance:()=>{const t=profiler.active||renderLab?.active?performanceNow():0;const outcome=terrainSync.advance(world,speed===1&&!document.hidden);timed('Terrain physics',t);return outcome},
    finish:()=>finishGameCycle(measure)});acc=result.credit}

   simCost=performanceNow()-simStart+queuedAsync;
   const renderStart=performanceNow(),view=cameraView(camera),finalLab=!!renderLab?.ending;
   // Each expensive layer has its own cadence; camera motion refreshes only
   // camera-culled layers before their padding is exhausted.
   if(finalLab||(world.dirty&&time-lastTerrainAt>=cfg.terrainMs)){labSection('Terrain render prep',()=>renderTerrain(time));lastTerrainAt=time}
   if(finalLab||time-lastMachinesAt>=cfg.machineMs||viewNeedsRefresh(lastMachineView,view,32)||(time-lastMachinesAt>=33&&viewNeedsRefresh(lastMachineView,view,16))){labSection('Machine render prep',()=>renderMachines(time));lastMachinesAt=time}
   if(finalLab||time-lastEffectsAt>=cfg.fxMs||(time-lastEffectsAt>=65&&viewNeedsRefresh(lastEffectsView,view,24))){labSection('Effect render prep',()=>renderEffects(time));lastEffectsAt=time}
   if(time-lastHud>=cfg.hudMs){status();if(coreUI?.open&&time-lastCoreRender>4300){coreUI.render();lastCoreRender=time}lastHud=time}
   if(time-lastFrame>=65){drawMiniMap();sound.step({weather:living.getWeather(player.x),machines:factory.machines.length,nearbyKinds:factory.machines.filter(m=>Math.abs(m.x-player.x)<28&&Math.abs(m.y-player.y)<28&&!m.autoHold&&!m.safetyHold).map(m=>m.kind),moving:player.moving,hot:dynamics.heatPeak>150,now:time});lastFrame=time}
   renderCost=performanceNow()-renderStart;
   if(profiler.active){profiler.add('Render preparation',renderCost);measured+=renderCost;if(profiler.frame(performanceNow(),performanceNow()-frameStart+queuedAsync,measured))showProfile()}
   perfController.report(performanceNow()-frameStart+queuedAsync,simCost,renderCost,time,elapsed);
   if(renderLab?.active){renderLab.frame({elapsed,workMs:performanceNow()-frameStart+queuedAsync,simMs:simCost,renderMs:renderCost});if(renderLab.ending)labFinalizeReady=true}
   if(!labConfig&&time-autoSaveTime>90000){autoSaveTime=time;if('requestIdleCallback' in window)window.requestIdleCallback(()=>saveEngine(true),{timeout:10000});else saveEngine(true)}
   frameCount++;if(time-perfTime>3000){const fps=Math.round(frameCount*1000/Math.max(1,time-perfTime));const el=$('fps');if(el)el.textContent=fps+' FPS';const d=$('perfDetail'),stats=perfController.stats;if(d)d.textContent=perfController.name+' · '+stats.work.toFixed(1)+' ms/frame · Physics '+stats.simulation.toFixed(1)+' ms · Graphics '+stats.graphics.toFixed(1)+' ms · Hybrid '+hybrid.stats().pressureEvents+' pressure / '+hybrid.stats().heatEvents+' heat';frameCount=0;perfTime=time}
  }
 }
 try{game=new Phaser.Game({type:Phaser.AUTO,parent:'viewport',width:WIDTH,height:HEIGHT,backgroundColor:'#08121d',pixelArt:true,roundPixels:false,antialias:false,render:{pixelArt:true,antialias:false,roundPixels:false},scale:{mode:Phaser.Scale.RESIZE,autoCenter:Phaser.Scale.NO_CENTER,width:window.innerWidth,height:window.innerHeight},input:{activePointers:3},scene:[FactoryScene],audio:{noAudio:true},banner:false})}
 catch(e){$('loading').textContent='Phaser startup failed';$('error').textContent=e.message;postLab('error',{message:e.message})}
}
document.addEventListener('pointerdown',e=>{if(e.target.closest('button')){sound.unlock();sound.play('click')}},{passive:true});
let factoryStarted=!!labConfig,sessionPlayed=false;
makeTools();if(labConfig){populateRenderFixture(world,factory,labConfig.load);player.spawn();player.follow=false;$('labBanner').hidden=false;$('labBanner').textContent='Disposable render lab · warming up'}else if(!loadEngine()){world.generate();player.spawn()}refreshButtons();
function focusMachine(m,readOnly=false){
 mode='inspect';player.follow=false;refreshButtons();
 coreUI?.hide();operations.inspect(m);
 travel(m.x,m.y,!readOnly);
 // A bottom sheet can cover the centre of the canvas on phones.
 const sheetTop=$('gameSheet').getBoundingClientRect().top;
 const camera=scene?.cameras.main;
 if(camera&&sheetTop<camera.height/2){
  camera.scrollY+=(camera.height/2-sheetTop/2)/camera.zoom;
  clampCamera();
 }
}
function focusTerrain(x,y,label='Roof risk',readOnly=false){mode='pan';player.follow=false;hoverCell=null;refreshButtons();coreUI?.hide();shell?.closeSheet();travel(x,y,!readOnly);notice(label+' at '+x+', '+y+(label==='Roof risk'?' · build support beneath the roof':''))}
operations=createOperations(factory,{notice,save:()=>saveEngine(true),status,focusMachine,focusTerrain,refreshNetworks:()=>{core.refresh();renderMachines(worldTime);coreUI?.render()}});
coreUI=createCoreUI({core,living,intelligence,autonomy,factory,notice,save:()=>saveEngine(true),sound,focusMachine,focusTerrain});
migration=createMigration({storage,canSave:()=>factoryStarted,onRestore:()=>{factoryStarted=true},onLoaded:()=>shell?.resumeAfterLoad(),world,factory,dynamics,living,intelligence,autonomy,player,core,structures,save:()=>saveEngine(true),refresh:()=>{resetTerrainProfile();resetPresentation();operations?.resetOverview();renderTerrain();renderMachines();status();operations?.render();shell?.refreshCatalog();shell?.updateMenu();coreUI?.render()},notice,travel:i=>{if(shell?.menuBlocking()){notice('Continue your factory to travel');return}travel(i*60+30,90)}});
shell=createGameShell({world,factory,dynamics,operations,migration,notice,getSave:()=>readMenuSave(storage,KEY,{legacy:true}),canPlay:()=>factoryStarted,isPaused:()=>paused,onTravel:travel,onNewWorld:newWorld,onPause:p=>{paused=!!p;if(!paused&&factoryStarted)sessionPlayed=true;acc=0;resetPace();renderEngineer(worldTime,0,true);if(paused)invalidateTerrain();else cancelBenchmark();refreshButtons()},onSave:saveEngine,onBrush:n=>{brush=n},onCreativeChange:creative=>{if(!creative){material=-1;if(mode==='paint')notice('Career Mode: excavation only')}refreshButtons()}});
const pressureDebug=createPressureDebug({factory,structures,hybrid,root:$('pressureDebug'),focus:m=>{if(m?.kind){shell.openSheet('industry',true);focusMachine(m,true)}else if(m)focusTerrain(m.x,m.y,'Sampled terrain condition',true)}});
$('pressureDiagnostics').addEventListener('toggle',()=>{if($('pressureDiagnostics').open)pressureDebug.render()});
$('coreOpen').onclick=()=>{shell.openSheet('industry',true);coreUI.show()};
if(labConfig){shell.setMenu(false);paused=true;refreshButtons();for(const el of document.querySelectorAll('button,input,select,textarea,a'))el.tabIndex=-1}else shell.setMenu(true);startPhaser();
window.addEventListener('pagehide',()=>{cancelBenchmark();acc=0;resetPace();invalidateTerrain();stopProfile('Stopped when app was hidden');if(scene&&sessionPlayed)saveEngine(true)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&scene&&sessionPlayed)saveEngine(true)});

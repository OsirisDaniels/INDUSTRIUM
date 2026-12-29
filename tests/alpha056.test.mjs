import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

// Compare the production modules against the exact preceding Build 0.55
// checkout. The benchmark is unpaced CPU-only; the real renderer has its own
// stress tests. CI deliberately does not assert a noisy elapsed-time threshold.
const base=process.env.FACTORY_BASELINE;
if(!base)throw Error('Set FACTORY_BASELINE to exact Build 0.55 source checkout');
async function implementation(root){
 const url=pathToFileURL(resolve(root)+'/').href;
 const get=path=>import(url+path);
 const [{World,T},{Factory},{Dynamics},{LivingWorld},{Intelligence},{Autonomy},{createCore},{createHybrid},{createStructures},{createSimulationCycle},{populateRenderFixture,canonicalRenderState,seededCycle},{snapshot,apply}]=await Promise.all(['js/world.js','js/factory.js','engine/dynamics.js','engine/living.js','engine/intelligence.js','engine/autonomy.js','engine/core.js','engine/hybrid.js','engine/structures.js','engine/simulation-cycle.js','engine/render-lab-runtime.js','engine/terrain-state.js'].map(get));
 return {World,T,Factory,populateRenderFixture,seededCycle,snapshot,apply,createFixture(load){
  const world=new World(),factory=new Factory(world);populateRenderFixture(world,factory,load);
  const dynamics=new Dynamics(world,factory),living=new LivingWorld(world,factory,dynamics),intelligence=new Intelligence(world,factory,dynamics,living),autonomy=new Autonomy(factory,intelligence),core=createCore(factory,dynamics,living,intelligence),hybrid=createHybrid(world,factory,dynamics),structures=createStructures(world,factory),cycle=createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core});
  const systems={world,factory,dynamics,living,intelligence,autonomy,core,hybrid,structures,cycle};
  return {...systems,step(measure){seededCycle(cycle.count,()=>{world.simulate();cycle.finish(measure)})},state(){return canonicalRenderState(systems)}};
 }};
}
const old=await implementation(base),current=await implementation('.');
function same(a,b,msg){assert.equal(createHash('sha256').update(a.state()).digest('hex'),createHash('sha256').update(b.state()).digest('hex'),msg);}
function layoutEdits(f,T,i){
 const {factory,world}=f,find=k=>factory.machines.find(m=>m.kind===k);
 if(i===36){factory.setValve(find('pipevalve'),true);find('oilvalve').pipeBurst=true;find('oilvalve').pipeWater=3;find('steamtank').pipeWater=32;factory.setValve(find('steamvalve'),true)}
 if(i===60){factory.setValve(find('pipevalve'),false);factory.setValve(find('steamvalve'),false);factory.repair(find('oilvalve'));find('oilpump').pumpClosed=true}
 if(i===84){find('oilpump').pumpClosed=false;factory.rotateMachine(find('pipevalve'));find('steamvalve').dir=2}
 if(i===108){const m=find('pipe');world.block(m.x,m.y,false);m.y-=5;world.set(m.x,m.y,T.AIR);world.block(m.x,m.y,true);find('oilpipe').kind='steampipe'}
 if(i===132){const m=find('steamoutlet');factory.machines[factory.machines.indexOf(m)]={...m,dir:2};factory.machines.reverse()}
 if(i===156){factory.machines=[...factory.machines];const m=find('oilpipe');m.pipeWater=0;m.pipePressure=0;factory.dismantlePipe(m);const x=m.x,y=m.y;world.set(x,y,T.AIR);assert.equal(factory.place('oilpipe',x,y),null)}
 if(i===180){factory.up.logistics=3;factory.autoSell=true;const m=find('generator');m.integrity=1;world.set(m.x-1,m.y,T.LAVA);world.set(m.x+1,m.y,T.LAVA)}
 if(i===204){find('steamvalve').dir=0;find('oilpipe').pipePressure=95;find('pipevalve').dir=0;find('steampump').dir=1;find('belt').smartRoute=true}
}
const a=old.createFixture('stress'),b=current.createFixture('stress');same(a,b,'initial same');
for(let i=0;i<300;i++){
 layoutEdits(a,old.T,i);layoutEdits(b,current.T,i);
 a.step();b.step();
 if(i%6===5||i===299)same(a,b,'downstream tick '+(i+1));
}
assert.deepEqual(a.core.snapshot(),b.core.snapshot(),'CORE diagnostic state');
assert.deepEqual(a.factory.pendingEvents,b.factory.pendingEvents);
assert.deepEqual(a.factory.goals(),b.factory.goals());
// Load old serialized factory data with a pre-existing warm topology cache.
// Fresh copies of old and candidate save round-trips must stay equivalent.
const saved=JSON.parse(JSON.stringify(a.factory.serialize())),terrain=old.snapshot(a.world);
for(const [impl,f] of [[old,a],[current,b]]){impl.apply(f.world,terrain);f.factory.load(JSON.parse(JSON.stringify(saved)));}
same(a,b,'loaded old factory equivalently');
for(let i=0;i<72;i++){a.step();b.step();if(i%6===5)same(a,b,'resumed tick '+(i+1));}
// Outside operate(), normalization of distant acceptable machines remains
// untouched. Tie scoring still picks first eligible machine in list order.
for(const impl of [old,current]){
 const f=new impl.Factory(new impl.World()),inv={ore:0,metal:0};
 const source={kind:'drill',x:50,y:50,inventory:{...inv},capacity:8};
 const left={kind:'furnace',x:45,y:50,inventory:{...inv},capacity:12};
 const right={kind:'furnace',x:55,y:50,inventory:{...inv},capacity:12};
 const far={kind:'furnace',x:100,y:100,capacity:12,inventory:{ore:NaN}};
 f.machines=[source,left,right,far];
 assert.equal(f.target(source,'ore'),left);assert.equal(far.inventory.ore,0);assert.equal(far.inventory.metal,0);
 f.machines=[source,right,left,far];assert.equal(f.target(source,'ore'),right);
 right.safetyHold=true;assert.equal(f.target(source,'ore'),left);
}
// Repeated alternating AB/BA CPU-only timings, identical deterministic work,
// setup and correctness hashing excluded. Each sample executes 240 terrain
// ticks and 40 production cycles with original downstream ordering.
function sample(impl){
 const f=impl.createFixture('stress');let factory=0;
 const t=performance.now(),measure=(label,fn)=>{const at=performance.now();fn();if(label==='Factory + CORE')factory+=performance.now()-at};
 for(let i=0;i<240;i++)f.step(measure);
 const ms=performance.now()-t;
 return {ms,factory,final:createHash('sha256').update(f.state()).digest('hex')};
}
sample(old);sample(current);
const rounds=[];
for(let r=0;r<6;r++){
 const pair={};
 for(const name of r%2===0?['baseline','candidate']:['candidate','baseline'])pair[name]=sample(name==='baseline'?old:current);
 assert.equal(pair.baseline.final,pair.candidate.final,'CPU sample state');rounds.push(pair)
}
const median=a=>{const t=[...a].sort((x,y)=>x-y);return (t[2]+t[3])/2};
const summary=Object.fromEntries(['baseline','candidate'].map(name=>[name,{totalMs:median(rounds.map(r=>r[name].ms)),factoryCoreMs:median(rounds.map(r=>r[name].factory))}]));
console.log('CPU-only Build 0.55→0.56 paired benchmark (not device FPS)',JSON.stringify({rounds,summary}));
console.log('Build 0.56 differential PASS: 372 terrain ticks and every factory cycle, warm graph edits/valve/pressure/type/rotation/reorder/replacement/dismantling/reinsertion/old-save reload, CORE and pending events, matched benchmark checksums.');

import assert from 'node:assert/strict';
import {World,T,W,H} from '../js/world.js';
import {Factory,PRICES} from '../js/factory.js';
import {createStructures} from '../engine/structures.js';
import {buildSupportReports,naturalRoof,braceRoof,SUPPORT_LIMIT} from '../js/supports.js';
import {createCore} from '../engine/core.js';
const roofY=90,floorY=100;
function fixture(left=55,right=65,type=T.SANDSOIL){
 const world=new World();world.grid.fill(T.STONE);const f=new Factory(world);f.credits=3000;f.weather=false;
 for(let x=left;x<=right;x++){world.set(x,roofY,type);for(let y=roofY+1;y<floorY;y++)world.set(x,y,T.AIR)}
 const structures=createStructures(world,f);return{world,f,structures};
}
function step(v,count){for(let i=0;i<count;i++){v.world.tick+=3;v.structures.step()}}
const small=fixture(58,62);assert.equal(naturalRoof(small.world,60,90).load,0);
const unsupported=fixture(),protectedWorld=fixture();
for(const x of [57,63])assert.equal(protectedWorld.f.place('support',x,95),null);
assert.equal(protectedWorld.f.credits,3000-2*PRICES.support);
const brace=buildSupportReports(protectedWorld.world,protectedWorld.f.machines);
assert(brace.every(r=>r.anchored&&r.condition==='Bearing load'));
assert.equal(braceRoof(naturalRoof(protectedWorld.world,60,90),brace).risk,0);
assert.match(protectedWorld.f.canPlace('support',40,50),/open tunnel air/);
assert.match(protectedWorld.f.canPlace('support',60,95),/Too close/);
step(unsupported,45);assert(unsupported.structures.stats().risks.length,'visible stress before collapse');
const warning=unsupported.structures.snapshot();assert.equal(warning.version,2);assert(warning.stressCells.some(([,v])=>v>=110));
const core=createCore(unsupported.f,{pollutionPeak:0,heatPeak:0},{summary:()=>[],history:[]},{alerts:[]});
assert(core.analyse().some(i=>i.terrain&&i.label.includes('Cave-in risk')));
const copyWorld=new World();copyWorld.grid.set(unsupported.world.grid);copyWorld.tick=unsupported.world.tick;const copyFactory=new Factory(copyWorld);copyFactory.load(JSON.parse(JSON.stringify(unsupported.f.serialize())));const restored={world:copyWorld,f:copyFactory,structures:createStructures(copyWorld,copyFactory)};restored.structures.restore(warning);
assert.deepEqual(restored.structures.snapshot(),warning);
step(unsupported,100);step(restored,100);assert.deepEqual(restored.world.grid,unsupported.world.grid);assert.deepEqual(restored.structures.snapshot(),unsupported.structures.snapshot());
assert(unsupported.structures.stats().collapses>0);assert(unsupported.world.grid.includes(T.SAND),'physical rubble');
step(protectedWorld,145);assert.equal(protectedWorld.structures.stats().collapses,0,'properly supported roof stays intact');
for(let x=55;x<=65;x++)assert.equal(protectedWorld.world.at(x,90),T.SANDSOIL);
const repair=protectedWorld.f.machines[0];repair.integrity=50;const cost=Math.ceil(PRICES.support*.5),before=protectedWorld.f.credits;assert.match(protectedWorld.f.repair(repair),/repaired/);assert.equal(protectedWorld.f.credits,before-cost);
for(let y=100;y<=103;y++)protectedWorld.world.set(57,y,T.AIR);step(protectedWorld,1);assert.equal(protectedWorld.f.diagnose(repair).condition,'Support unanchored');
protectedWorld.world.set(57,100,T.STONE);step(protectedWorld,1);assert.equal(protectedWorld.f.diagnose(repair).condition,'Bearing load');
const wide=fixture(45,75);assert.equal(wide.f.place('support',60,95),null);assert.equal(wide.f.diagnose(wide.f.machines[0]).condition,'Support overloaded');
step(wide,12);assert(wide.f.machines[0].integrity<100,'overload degrades prop');
wide.structures.enabled=false;const beforeOff=Array.from(wide.world.grid),oldHealth=wide.f.machines[0].integrity;step(wide,120);assert.deepEqual(Array.from(wide.world.grid),beforeOff);assert.equal(wide.f.machines[0].integrity,oldHealth);assert.equal(wide.f.diagnose(wide.f.machines[0]).condition,'Structural physics off');
const old=fixture();old.structures.restore({version:1,enabled:true,collapses:3,pressureReleases:2,damageEvents:1});assert.equal(old.structures.stats().collapses,3);assert.equal(old.structures.stats().watched,0);
const rock=fixture(42,78,T.STONE);assert(naturalRoof(rock.world,60,90).load>0);step(rock,160);assert(rock.structures.stats().collapses>0,'wide, deep unsupported rock can collapse');
const sedimentCount=unsupported.world.grid.reduce((n,t)=>n+(t===T.SANDSOIL||t===T.SAND),0);assert.equal(sedimentCount,11,'cave-in transfers material, not creates it');
const limited=fixture();limited.f.machines=Array.from({length:SUPPORT_LIMIT},(_,i)=>({kind:'support',x:i,y:80}));assert.equal(limited.f.canPlace('support',60,95),'Mine support limit reached');
console.log('PASS span/load risk, warning and rubble conservation, brace protection, shared rating, paid repair, foundation loss/restore, overload damage, disable, persisted stress, legacy save, CORE warning and support limit');

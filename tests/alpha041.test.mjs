import assert from 'node:assert/strict';
import {World,T,W,H} from '../js/world.js';
import {Factory,PRICES} from '../js/factory.js';
import {isPipe,PIPE_LIMIT,PIPE_CAPACITY,pipeTopology} from '../js/pipes.js';
import {decodeFactorySave} from '../engine/save-transfer.js';

function fixture(outlet=true){
 const world=new World();world.grid.fill(T.AIR);const f=new Factory(world);f.weather=false;f.credits=5000;
 for(const [kind,x,y] of [['generator',10,10],['pump',20,30],['pipe',29,30],['pipe',35,30],...(outlet?[['pipeoutlet',41,30]]:[])]){
  assert.equal(f.place(kind,x,y),null,kind)
 }
 for(let x=13;x<=16;x++)for(let y=27;y<=33;y++)world.set(x,y,T.WATER);
 return {world,f};
}
function units(world,f){return world.grid.reduce((n,t)=>n+(t===T.WATER),0)+f.machines.filter(isPipe).reduce((n,m)=>n+m.pipeWater,0)}
const a=fixture(),n=units(a.world,a.f);
for(let i=0;i<15;i++){a.f.operate();assert.equal(units(a.world,a.f),n,'water conserved');
 // Move discharged water to a distinct empty tile, rather than deleting or recreating units.
 if(a.world.at(45,30)===T.WATER){assert.equal(a.world.at(150+i,10),T.AIR);a.world.set(45,30,T.AIR);a.world.set(150+i,10,T.WATER)}
 assert.equal(units(a.world,a.f),n);
}
assert(a.f.pipeDelivered>=10,'open line transfers water continuously');assert.equal(a.f.pipeBursts,0);assert(a.f.machines.filter(isPipe).every(m=>m.pipePressure===0));
const b=fixture();b.world.set(45,30,T.STONE);const blockedCount=units(b.world,b.f);
for(let i=0;i<20;i++){b.f.operate();assert.equal(units(b.world,b.f),blockedCount)}
assert.equal(b.f.pipeBursts,1);const burst=b.f.machines.find(m=>m.pipeBurst);assert(burst);assert(burst.integrity<=25);assert.equal(b.f.diagnose(burst).condition,'Pipe burst');
const snap=JSON.parse(JSON.stringify(b.f.serialize())),grid=Array.from(b.world.grid);
const migrated=new Factory(b.world);migrated.load(snap);const savedBurst=migrated.machines.find(m=>m.pipeBurst);assert(savedBurst);assert.equal(migrated.pipeBursts,1);assert.equal(units(b.world,migrated),blockedCount);
const decoded=decodeFactorySave(JSON.stringify({seed:123,grid,factory:snap}),W*H,16+16);assert.equal(decoded.factory.pipeBursts,1);
b.world.set(45,30,T.AIR);const cash=migrated.credits,expenses=migrated.expenses,money=Math.max(8,Math.ceil(PRICES[savedBurst.kind]*(100-savedBurst.integrity)/100));
assert.match(migrated.repair(savedBurst),/repaired/);assert.equal(migrated.credits,cash-money);assert.equal(migrated.expenses,expenses+money);assert.equal(savedBurst.pipeBurst,false);assert.equal(savedBurst.pipePressure,0);
for(let i=0;i<9;i++){migrated.operate();if(b.world.at(45,30)===T.WATER){b.world.set(45,30,T.AIR);b.world.set(180+i,10,T.WATER)}}
assert(migrated.pipeDelivered>0,'repaired network drains');assert.equal(migrated.pipeBursts,1);assert.equal(units(b.world,migrated),blockedCount);
const c=fixture(false);for(let i=0;i<20;i++)c.f.operate();assert.equal(c.f.pipeBursts,1,'no outlet causes a burst');
const legacy=new Factory(new World());legacy.load({m:[{kind:'pump',x:20,y:30,dir:0}],credits:200});assert.equal(legacy.pipeDelivered,0);assert.equal(legacy.pipeBursts,0);
legacy.world.set(19,30,T.WATER);legacy.pumpWater(legacy.machines[0]);assert.equal(legacy.world.at(29,30),T.WATER,'legacy pump direct discharge unchanged');
assert.equal(PRICES.pipe,15);assert.equal(PRICES.pipeoutlet,35);assert.equal(pipeTopology(a.f.machines).nodes.length,3);assert.equal(pipeTopology(a.f.machines).neighbors.get(a.f.machines[2]).length,1);
const empty=fixture();empty.world.grid.fill(T.AIR);for(let i=0;i<9;i++)empty.f.operate();assert.equal(empty.f.pipeBursts,0);assert.equal(empty.f.pipeDelivered,0);
const isolated=fixture();isolated.world.set(45,30,T.STONE);for(let i=0;i<13;i++)isolated.f.operate();assert(isolated.f.machines.some(m=>m.pipePressure>=60));const pump=isolated.f.machines.find(m=>m.kind==='pump');pump.pumpClosed=true;for(let i=0;i<20;i++)isolated.f.operate();assert.equal(isolated.f.pipeBursts,0);assert(isolated.f.machines.filter(isPipe).every(m=>m.pipePressure===0));assert.equal(isolated.f.diagnose(pump).condition,'Pump paused');
const noPower=fixture();noPower.f.machines=noPower.f.machines.filter(m=>m.kind!=='generator');for(let i=0;i<9;i++)noPower.f.operate();assert.equal(noPower.f.pipeDelivered,0);assert.equal(noPower.f.pipeBursts,0);
const tooMany=fixture();tooMany.f.machines=Array.from({length:PIPE_LIMIT},(_,i)=>({kind:'pipe',x:i,y:50}));assert.equal(tooMany.f.canPlace('pipe',10,90),'Pipe network limit reached');
console.log('PASS connected flow, conservation, blocked and dead-end bursts, save/restore, repair cost, legacy direct pump, starvation, power and network limit');

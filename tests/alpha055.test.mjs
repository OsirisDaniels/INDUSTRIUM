import assert from 'node:assert/strict';
import {World,W,H,T} from '../js/world.js';
import {Factory} from '../js/factory.js';
import {isPipe,isPump,isOil,isSteam,pipeTopology,pipeInlet} from '../js/pipes.js';
import {parseRenderLab,populateRenderFixture,canonicalRenderState,createRenderRecorder,matchRenderSamples,gameStorage,renderLabMachines,renderLabTicks} from '../engine/render-lab-runtime.js';
import {buildPipeRenderTopology,createPipeRenderTopologyCache,drawPipeLinks,pipeRenderCacheStats} from '../engine/visuals.js';
import {snapshot,matches} from '../engine/terrain-state.js';
const c=parseRenderLab('?renderLab=1&load=stress&mode=worker&round=2');assert.equal(c.load,'stress');assert.equal(c.round,2);assert.equal(c.ticks,240);assert.equal(renderLabMachines('stress'),160);assert.equal(renderLabTicks('busy'),120);
const a=new World(),b=new World(),fa=new Factory(a),fb=new Factory(b);assert.equal(populateRenderFixture(a,fa,'stress'),160);assert.equal(populateRenderFixture(b,fb,'stress'),160);assert(matches(a,snapshot(b)));assert.deepEqual(fa.serialize(),fb.serialize());
assert(fa.power().online,'stress factory has adequate real grid supply');const pipes=fa.machines.filter(isPipe);assert.equal(pipes.length,57);assert.equal(fa.machines.filter(isPump).length,3);assert.equal(pipes.filter(isOil).length,19);assert.equal(pipes.filter(isSteam).length,19);
assert(a.grid.filter(t=>t===T.WATER||t===T.OIL||t===T.SAND||t===T.LAVA||t===T.SNOW).length>3000);
const sig=g=>JSON.stringify({nodes:g.nodes.map(m=>[m.kind,m.x,m.y,m.dir]),neighbors:g.nodes.map(m=>g.neighbors.get(m).map(n=>[n.kind,n.x,n.y])),pumps:g.pumps.map(([p,n])=>[p.kind,p.x,p.y,n.kind,n.x,n.y])});
const cache=createPipeRenderTopologyCache(),original=cache.get(fa.machines);assert.equal(sig(original),sig(buildPipeRenderTopology(fa.machines)));assert.equal(cache.get(fa.machines),original);assert.deepEqual(cache.stats,{hits:1,misses:1});
const node=pipes[0];node.pipeWater=2;node.pipePressure=84;node.pipeBurst=true;assert.equal(cache.get(fa.machines),original);assert.equal(original.nodes[0].pipePressure,84);
for(const mutate of [()=>{node.x++},()=>{node.dir=(node.dir+1)%4},()=>{node.kind='oilpipe'},()=>{fa.machines[2]={...fa.machines[2]}},()=>{fa.machines.reverse()},()=>{fa.machines.push({kind:'pipe',x:220,y:55})}]){
 mutate();const actual=cache.get(fa.machines);assert.equal(sig(actual),sig(buildPipeRenderTopology(fa.machines)));
}
assert.equal(cache.stats.misses,7);assert.equal(cache.stats.hits,2);
const copy=fa.machines.slice();cache.get(copy);assert.equal(cache.stats.misses,8);
const commands=[];const graphics={clear(){commands.push(['clear'])},lineStyle(...a){commands.push(['style',...a])},lineBetween(...a){commands.push(['line',...a])}};
drawPipeLinks(graphics,fb,null);const first=JSON.stringify(commands);commands.length=0;drawPipeLinks(graphics,fb,null);assert.equal(JSON.stringify(commands),first);assert.deepEqual(pipeRenderCacheStats(fb),{hits:1,misses:1});
fb.machines.find(isPipe).pipePressure=85;commands.length=0;drawPipeLinks(graphics,fb,null);assert.notEqual(JSON.stringify(commands),first,'live warning color updates with cached layout');assert.deepEqual(pipeRenderCacheStats(fb),{hits:2,misses:1});
const real={getItem(){throw Error('canonical')},setItem(){throw Error('canonical')}};assert.equal(gameStorage(c,real).getItem('industrium-phaser-engine-v1'),null);
const q=createRenderRecorder(c,()=>1000);q.start();for(let i=1;i<=240;i++){q.frame({elapsed:10,workMs:2,simMs:1,renderMs:.5});q.section('Terrain physics',1);q.draw('terrain');q.draw('machines',30);q.draw('engineer');q.postRender();q.commit(i)}
const meta={tier:'Balanced',speed:1,gpu:'Off',sprites:'On',effects:'On',chunks:'On',weather:'Off',audio:'Off',battery:'Off',structures:'On',hybrid:'On',renderer:'WebGL',width:360,height:800,zoom:1.4,cameraX:240,cameraY:350,machines:160};
const metrics=q.finish(meta,{commits:240,received:240});assert.equal(metrics.sections['Terrain physics'],240);assert.equal(metrics.p99,10);assert.equal(metrics.round,2);
assert(matchRenderSamples({metrics:{...metrics,mode:'standard',workerCommits:0},state:'same'},{metrics,state:'same'}).exact);
assert(!matchRenderSamples({metrics:{...metrics,mode:'standard',round:1},state:'same'},{metrics,state:'same'}).comparable);
console.log('Build 0.55 stress fixture: 160 machines / 57 typed segments, deterministic layout, validated render-only cache invalidation and live warning state, isolated 240-tick report and round matching passed');

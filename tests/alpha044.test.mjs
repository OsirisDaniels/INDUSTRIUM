import assert from 'node:assert/strict';
import {W,H,T} from '../js/world.js';
import {GPU_PIXEL_BUDGET,gpuState,materialCode,writeMaterialMask,createGPUFluidEffects,GPU_KEY,MASK_KEY,FRAG_SHADER} from '../engine/gpu-fluid.js';
const grid=Uint8Array.from([T.AIR,T.WATER,T.OIL,T.LAVA,T.ACID,T.STONE,T.WATER,T.WATER,T.OIL,T.LAVA,T.ACID,T.FIRE]),original=grid.slice(),data=new Uint8ClampedArray(grid.length*4);
assert(writeMaterialMask(grid,data,6,2));assert.deepEqual(grid,original);
for(let i=0;i<grid.length;i++){assert.equal(data[4*i],materialCode(grid[i]));assert.equal(data[4*i+3],255);assert.equal(data[4*i+2],0)}
assert.equal(data[4*1+1],255);assert.equal(data[4*7+1],0);assert.equal(data[4*6+1],255);assert(!writeMaterialMask(grid,data,6,2));grid[1]=T.STONE;assert(writeMaterialMask(grid,data,6,2));assert.equal(data[4*7+1],255);
assert.equal(new Set([T.AIR,T.WATER,T.OIL,T.LAVA,T.ACID,T.STONE].map(materialCode)).size,6);
assert.equal(gpuState({available:true}),'Off');assert.equal(gpuState({requested:true,available:false}),'Unavailable');assert.equal(gpuState({requested:true,available:true,quality:'Full',width:360,height:800}),'Active');
for(const opts of [{quality:'Fast'},{quality:'Ultra'},{battery:true},{effects:false},{hidden:true},{width:GPU_PIXEL_BUDGET+1,height:1}])assert.equal(gpuState({requested:true,available:true,...opts}),'Standby');
assert.equal(gpuState({requested:true,available:true,failed:true}),'Fallback');
assert.match(FRAG_SHADER,/texture2D\(uMainSampler,outTexCoord\)/);assert.match(FRAG_SHADER,/clamp\(strength,0.0,0.20\)/);
function fixture({canvasRenderer=false,link=true,throwAdd=false}={}){
 const events=new Map(),layers=[],pipelines=new Map(),textures=new Map();let lost=false,uploads=0,allocs=0;
 class SinglePipeline {constructor(){this.currentShader={program:{webGLProgram:{}}}}set1f(){}destroy(){this.dead=true}}
 const renderer={type:canvasRenderer?1:2,width:360,height:800,gl:{isContextLost:()=>lost,getProgramParameter:()=>link,LINK_STATUS:1},pipelines:{add(k,p){pipelines.set(k,p);if(throwAdd)throw Error('mock compile error');return p},has:k=>pipelines.has(k),remove:k=>pipelines.delete(k)}};
 const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:()=>uploads++};
 const scene={game:{renderer,canvas:{addEventListener:(n,f)=>events.set(n,f),removeEventListener:n=>events.delete(n)}},events:{once(){}},textures:{addCanvas(k){allocs++;const t={getContext:()=>ctx,refresh(){}};textures.set(k,t);return t},remove:k=>textures.delete(k)},add:{image(){const l={visible:false,pipeline:null,setOrigin(){return this},setScale(){return this},setDepth(){return this},setVisible(b){this.visible=b;return this},setPipeline(k){this.pipeline=pipelines.get(k);return this},destroy(){this.visible=false}};layers.push(l);return l}}};
 const world={grid:new Uint8Array(W*H)},Phaser={WEBGL:2,Renderer:{WebGL:{Pipelines:{SinglePipeline}}}};
 return {scene,world,Phaser,events,layers,pipelines,textures,lose(){lost=true;events.get('webglcontextlost')?.()},get uploads(){return uploads},get allocs(){return allocs}};
}
const old=globalThis.document;globalThis.document={createElement:()=>({})};
try{
 const f=fixture(),fx=createGPUFluidEffects(f.scene,f.world,4,f.Phaser);
 assert.equal(fx.update(0),'Off');assert.equal(f.allocs,0);
 assert.equal(fx.update(10,{requested:true,quality:'Full'}),'Active');assert(f.layers[0].visible);assert.equal(f.allocs,1);assert.equal(f.uploads,1);
 assert(!fx.sync());f.world.grid[0]=T.LAVA;assert(fx.sync());assert.equal(f.uploads,2);
 assert.equal(fx.update(20,{requested:true,quality:'Fast'}),'Standby');assert(!f.layers[0].visible);assert(!fx.sync());
 assert.equal(fx.update(30,{requested:true,quality:'Full'}),'Active');assert(f.layers[0].visible);assert.equal(f.allocs,1);
 f.lose();assert.equal(fx.state,'Fallback');assert(!f.layers[0].visible);assert.equal(fx.update(40,{requested:true}),'Fallback');fx.destroy();assert(!f.pipelines.has(GPU_KEY));assert(!f.textures.has(MASK_KEY));
 for(const opts of [{link:false},{throwAdd:true}]){const x=fixture(opts),g=createGPUFluidEffects(x.scene,x.world,4,x.Phaser);assert.equal(g.update(0,{requested:true}),'Fallback');assert.equal(x.layers.length,0);assert(!x.pipelines.has(GPU_KEY))}
 const fallback=fixture({canvasRenderer:true}),g=createGPUFluidEffects(fallback.scene,fallback.world,4,fallback.Phaser);assert.equal(g.update(0,{requested:true}),'Unavailable');assert.equal(fallback.allocs,0)
}finally{globalThis.document=old}
console.log('Alpha 0.44 material mask, quality budget, lazy GPU lifecycle, context loss, Canvas and compile fallback passed');

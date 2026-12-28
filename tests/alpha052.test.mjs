import assert from 'node:assert/strict';
import {W,H,T} from '../js/world.js';
import {REFRACTION_KEY,REFRACTION_PIPELINE,REFRACTION_PIXEL_BUDGET,REFRACTION_ATLAS_WIDTH,REFRACTION_ATLAS_HEIGHT,REFRACTION_MAX_OFFSET,refractionCode,heatMaskAt,writeRefractionMask,refractionState,REFRACTION_FRAGMENT,createTerrainRefraction} from '../engine/terrain-refraction.js';
import {paintTerrain,paintedTerrainGrid} from '../engine/visuals.js';
const grid=Uint8Array.from([T.AIR,T.AIR,T.AIR,T.AIR,T.AIR,T.STONE,T.AIR,T.ACID,T.WATER,T.OIL,T.STEAM,T.AIR,T.LAVA,T.STONE,T.AIR]),original=grid.slice(),mask=new Uint8ClampedArray(grid.length*4);
assert.equal(REFRACTION_ATLAS_WIDTH,480);assert.equal(REFRACTION_ATLAS_HEIGHT,160);assert.equal(REFRACTION_MAX_OFFSET,1);
assert.equal(new Set([T.AIR,T.WATER,T.OIL,T.LAVA,T.STEAM,T.STONE].map(refractionCode)).size,6);
assert.equal(refractionCode(T.ACID),0);assert.equal(refractionCode(T.VAPOUR),0);
const affected=writeRefractionMask(grid,mask,5,3);assert(affected>4);assert.deepEqual(grid,original);
for(let i=0;i<grid.length;i++){assert.equal(mask[i*4],refractionCode(grid[i]));assert.equal(mask[i*4+3],255);assert.equal(mask[i*4+2],0)}
assert.equal(heatMaskAt(grid,0,0,5,3),2);assert.equal(heatMaskAt(grid,4,0,5,3),0);assert.equal(heatMaskAt(grid,2,1,5,3),0);
assert.equal(heatMaskAt(grid,1,1,5,3),3);assert.throws(()=>writeRefractionMask(grid,new Uint8Array(2),5,3),/Invalid/);
assert.equal(refractionState({available:true}),'Off');assert.equal(refractionState({requested:true,available:false}),'Unavailable');
assert.equal(refractionState({requested:true,available:true,width:360,height:800}),'Active');
for(const opts of [{quality:'Fast'},{quality:'Ultra'},{battery:true},{effects:false},{hidden:true},{width:REFRACTION_PIXEL_BUDGET+1,height:1}])assert.equal(refractionState({requested:true,available:true,...opts}),'Standby');
assert.equal(refractionState({available:true,requested:true,failed:true}),'Fallback');
// Structural shader checks supplement actual WebGL screenshot tests: sample source half,
// same-material guard, bounded displacement, no color invention and transparent unaffected output.
assert.match(REFRACTION_FRAGMENT,/texture2D\(uMainSampler,\(sampleCell\+vec2\(0.5\)\)\/atlas\)\.rgb/);
assert.match(REFRACTION_FRAGMENT,/codeOf\(maskAt\(sampleCell\)\)!=code/);
assert.match(REFRACTION_FRAGMENT,/clamp\(offset,vec2\(-1.0\),vec2\(1.0\)\)/);
assert.match(REFRACTION_FRAGMENT,/gl_FragColor=vec4\(sampleColor\*outTint.a,outTint.a\)/);
assert.match(REFRACTION_FRAGMENT,/gl_FragColor=vec4\(0.0\)/);
function fixture({canvasRenderer=false,link=true,throwAdd=false,failedUpload=false,overBudget=false}={}){
 const events=new Map(),layers=[],pipelines=new Map(),textures=new Map();let lost=false,uploads=0,allocs=0,draws=0,maskWrites=0,painted=new Uint8Array(W*H),calls=[];
 class SinglePipeline{constructor(){this.currentShader={program:{webGLProgram:{}}}}set1f(){}destroy(){}}
 const renderer={type:canvasRenderer?1:2,width:360,height:800,gl:{drawingBufferWidth:overBudget?2000:360,drawingBufferHeight:800,isContextLost:()=>lost,getProgramParameter:()=>link,LINK_STATUS:1},pipelines:{add(k,p){pipelines.set(k,p);if(throwAdd)throw Error('compile');return p},has:k=>pipelines.has(k),remove:k=>pipelines.delete(k)}};
 const sourceCanvas={},source={getSourceImage:()=>sourceCanvas};
 const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),drawImage(...v){assert.equal(v[0],sourceCanvas);assert.deepEqual(v.slice(1),[0,0,W,H]);if(failedUpload)throw Error('upload');draws++},putImageData(p,x,y){assert.equal(p.data.length,W*H*4);assert.equal(x,W);assert.equal(y,0);maskWrites++}};
 const scene={game:{renderer,canvas:{addEventListener:(n,f)=>events.set(n,f),removeEventListener:n=>events.delete(n)}},events:{once(){}},textures:{addCanvas(k,c){allocs++;assert.equal(c.width,W*2);assert.equal(c.height,H);const t={getContext:()=>ctx,refresh(){uploads++},add(...v){calls.push(v);return{}},setFilter(v){assert.equal(v,1)}};textures.set(k,t);return t},remove:k=>textures.delete(k)},add:{image(...a){assert.deepEqual(a,[0,0,REFRACTION_KEY,'terrain']);const l={visible:false,pipeline:null,setOrigin(){return this},setScale(){return this},setDepth(d){assert.equal(d,.5);return this},setVisible(b){this.visible=b;return this},setName(){return this},setPipeline(k){this.pipeline=pipelines.get(k);return this},destroy(){this.visible=false}};layers.push(l);return l}}};
 const Phaser={WEBGL:2,Textures:{FilterMode:{NEAREST:1}},Renderer:{WebGL:{Pipelines:{SinglePipeline}}}};
 return {scene,source,Phaser,events,layers,pipelines,textures,calls,painted:()=>painted,setPainted(g){painted=g},lose(){lost=true;events.get('webglcontextlost')?.()},get uploads(){return uploads},get allocs(){return allocs},get draws(){return draws},get maskWrites(){return maskWrites}}
}
const old=globalThis.document;globalThis.document={createElement:()=>({})};
try{
 const f=fixture(),fx=createTerrainRefraction(f.scene,f.source,f.painted,4,f.Phaser);
 assert.equal(fx.update(0),'Off');assert.equal(f.allocs,0);assert.equal(fx.sync(),false);
 assert.equal(fx.update(10,{requested:true,quality:'Full'}),'Active');assert.equal(f.allocs,1);assert.equal(f.draws,0,'no eligible terrain means no upload or overlay');assert.equal(f.layers[0].visible,false);
 f.painted()[1]=T.WATER;assert(fx.sync());assert.equal(f.draws,1);assert.equal(f.maskWrites,1);assert.equal(f.uploads,1);assert.deepEqual(f.calls[0],['terrain',0,0,0,W,H]);assert(f.layers[0].visible);
 assert.equal(fx.update(11,{requested:true,quality:'Full'}),'Active');assert.equal(f.uploads,1,'frame-time uniform updates do not copy texture');
 assert.equal(fx.update(20,{requested:true,quality:'Fast'}),'Standby');assert(!f.layers[0].visible);assert(!fx.sync());assert.equal(f.uploads,1);
 assert.equal(fx.update(30,{requested:true,quality:'Full'}),'Active');assert(f.layers[0].visible);assert.equal(f.allocs,1);assert.equal(f.uploads,2);
 f.lose();assert.equal(fx.state,'Fallback');assert(!f.layers[0].visible);assert.equal(fx.update(40,{requested:true}),'Fallback');fx.destroy();assert(!f.pipelines.has(REFRACTION_PIPELINE));assert(!f.textures.has(REFRACTION_KEY));
 for(const opts of [{link:false},{throwAdd:true}]){const x=fixture(opts),g=createTerrainRefraction(x.scene,x.source,x.painted,4,x.Phaser);assert.equal(g.update(0,{requested:true}),'Fallback');assert.equal(x.layers.length,0);assert(!x.pipelines.has(REFRACTION_PIPELINE))}
 const bad=fixture({failedUpload:true});bad.painted()[0]=T.OIL;const bg=createTerrainRefraction(bad.scene,bad.source,bad.painted,4,bad.Phaser);assert.equal(bg.update(0,{requested:true}),'Fallback');assert(!bad.layers[0].visible);
 for(const opts of [{canvasRenderer:true},{overBudget:true}]){const x=fixture(opts),g=createTerrainRefraction(x.scene,x.source,x.painted,4,x.Phaser);assert.equal(g.update(0,{requested:true}),opts.canvasRenderer?'Unavailable':'Standby');assert.equal(x.allocs,0)}
}finally{globalThis.document=old}
// Mask is synchronized against exact painted state, not arbitrary newer world grid.
const world={grid:new Uint8Array(W*H),dirty:true,seed:42},ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}},source={getContext:()=>ctx,refresh(){}};
assert.equal(paintedTerrainGrid(source),null);assert.equal(paintTerrain(source,world),true);assert.equal(paintedTerrainGrid(source)[1],T.AIR);
world.grid[1]=T.STEAM;assert.equal(paintedTerrainGrid(source)[1],T.AIR);assert(paintTerrain(source,world));assert.equal(paintedTerrainGrid(source)[1],T.STEAM);assert.equal(paintTerrain(source,world),false);
console.log('Alpha 0.52 bounded material/heat mask, same-material source displacement, texture budget, exact painted state, lazy lifecycle, quality/Canvas/context/compile/upload fallback passed');

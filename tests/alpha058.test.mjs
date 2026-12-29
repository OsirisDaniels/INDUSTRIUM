import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const baseline=process.env.PAINT_BASELINE;
if(!baseline)throw Error('Set PAINT_BASELINE to exact 0.57 source');
const old=await import(pathToFileURL(resolve(baseline,'engine/visuals.js')).href),current=await import('../engine/visuals.js');
const {World,W,H,T}=await import('../js/world.js');
const {Factory}=await import('../js/factory.js');
const {populateRenderFixture}=await import('../engine/render-lab-runtime.js');
const N=W*H,digest=b=>createHash('sha256').update(b).digest('hex');
function texture(){
 let pixels=null,refreshes=0,puts=0;
 const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){pixels=image.data;puts++}};
 return {getContext:()=>ctx,refresh(){refreshes++},get pixels(){return pixels},get refreshes(){return refreshes},get puts(){return puts}}
}
function testPair(g,seed,quality,a,at,b,bt,label,full=false){
 const w0={grid:g,seed,dirty:true},w1={grid:g,seed,dirty:true},gridHash=digest(g);
 assert.equal(a.paintTerrain(at,w0,1234,quality),b.paintTerrain(bt,w1,9876,quality),label+' return');
 assert.deepEqual(at.pixels,bt.pixels,label+' RGBA');assert.deepEqual(a.paintedTerrainGrid(at),b.paintedTerrainGrid(bt),label+' painted snapshots');
 assert.deepEqual(b.paintedTerrainGrid(bt),g,label+' snapshot equals supplied grid');
 assert.notEqual(b.paintedTerrainGrid(bt).buffer,g.buffer,label+' snapshot independent');
 assert.equal(at.refreshes,bt.refreshes,label+' refresh count');assert.equal(at.puts,bt.puts,label+' canvas upload count');
 assert.equal(w0.dirty,false);assert.equal(w1.dirty,false);assert.equal(digest(g),gridHash,label+' world bytes not edited');
 if(full){const fresh=texture();a.paintTerrain(fresh,{grid:g,seed,dirty:true},0,quality);assert.deepEqual(bt.pixels,fresh.pixels,label+' same as fresh full redraw')}
}
const a=texture(),b=texture(),rnd=(()=>{let s=137;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)})();
let grid=new Uint8Array(N);
for(let i=0;i<N;i++)grid[i]=i%26;
testPair(grid,73,true,old,a,current,b,'every material full',true);
testPair(grid,73,true,old,a,current,b,'unchanged');
assert.equal(b.refreshes,1);
// Explicit every material around directional edge shading and seams, including
// the bottom and right border (no accidental row wrap) and unknown raw bytes.
for(let m=0;m<26;m++){
 for(const i of [0,3,4,15,16,W-1,W,W+1,31*W+239,32*W,N-W,N-1])grid[i]=m;
 grid[W*70+80]=255;grid[W*70+81]=m;grid[W*71+80]=m;
 testPair(grid,73,true,old,a,current,b,'edge/material '+m,m%5===0)
}
for(let n=0;n<128;n++){
 if(n===31){const next=new Uint8Array(new ArrayBuffer(N+1),1,N);next.set(grid);grid=next}
 if(n===64){grid=grid.slice();assert.equal(grid.byteOffset,0)}
 const count=n%33===0?N:1+n*3;for(let i=0;i<count;i++)grid[Math.floor(rnd()*N)]=Math.floor(rnd()*26);
 const seed=n<95?73:nextSeed(n),quality=(n%19)!==0;
 testPair(grid,seed,quality,old,a,current,b,'raw edits/replacement/quality/seed '+n,n%16===0)
}
function nextSeed(n){return n%2?4294967295:137}
// Render real changing terrain with the same stress fixture used in live render
// lab; capture exact frames at a cadence representative of Balanced tier.
const world=new World(),factory=new Factory(world);populateRenderFixture(world,factory,'stress');
const frames=[];for(let i=0;i<240;i++){world.simulate();if(i%3===0||i===239)frames.push(world.grid.slice())}
const c=texture(),d=texture();
for(let i=0;i<frames.length;i++)testPair(frames[i],world.seed,true,old,c,current,d,'stress frame '+i,i%17===0);
function sample(impl){const tex=texture();const w={grid:frames[0],seed:world.seed,dirty:true};impl.paintTerrain(tex,w,0,true);const start=performance.now();for(const frame of frames.slice(1)){w.grid=frame;w.dirty=true;impl.paintTerrain(tex,w,0,true)}const ms=performance.now()-start;return {ms,refreshes:tex.refreshes,final:digest(tex.pixels)}}
sample(old);sample(current);const rounds=[];
for(let i=0;i<6;i++){const p={};for(const key of i%2===0?['baseline','candidate']:['candidate','baseline'])p[key]=sample(key==='baseline'?old:current);assert.equal(p.baseline.final,p.candidate.final);assert.equal(p.baseline.refreshes,p.candidate.refreshes);rounds.push(p)}
const median=rows=>{const a=rows.slice().sort((x,y)=>x-y);return(a[2]+a[3])/2};
const summary={baselineMs:median(rounds.map(r=>r.baseline.ms)),candidateMs:median(rounds.map(r=>r.candidate.ms))};
console.log('Build 0.58 exact RGBA terrain-paint CPU-only benchmark (mock canvas, no GPU/phone FPS)',JSON.stringify({frames:frames.length,rounds,summary}));
console.log('Build 0.58 exact pixel PASS: 237 matched images, all material classes, directional edge dependencies, word boundaries/unaligned/replaced buffers, unchanged refresh, seed/quality resets, and real changing 160-machine stress terrain. No simulation bytes edited.');

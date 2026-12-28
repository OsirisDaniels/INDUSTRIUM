// Stage 5 experimental lab only; never used by the live simulation.
// World owns terrain here; factory/environment/engineer still require an interleaved authority design.
import {World,W,H,COLORS} from '../js/world.js';
export function snapshot(w){
 return {grid:w.grid.slice(),age:w.age.slice(),blocks:w.blocks.slice(),activeChunks:w.activeChunks.slice(),
 tick:w.tick,seed:w.seed,generated:w.generated,dirty:w.dirty,chunked:w.chunked,chunkEpoch:w.chunkEpoch,
 chunkVisits:w.chunkVisits,chunkSkips:w.chunkSkips};
}
export function transferList(s){return ['grid','age','blocks','activeChunks'].map(k=>s[k].buffer)}
export function restore(s){
 const w=new World();
 for(const k of ['grid','age','blocks','activeChunks']){
  if(!(s[k] instanceof Uint8Array)||s[k].length!==w[k].length)throw Error('Invalid '+k);
  w[k].set(s[k]);
 }
 for(const k of ['tick','seed','generated','dirty','chunked','chunkEpoch','chunkVisits','chunkSkips'])w[k]=s[k];
 return w;
}
export function advance(w,commands,steps){
 if(!Number.isInteger(steps)||steps<1||steps>4||!Array.isArray(commands)||commands.length>128)throw Error('Unbounded step or queue');
 for(const c of commands){
  if(!Number.isInteger(c.x)||!Number.isInteger(c.y)||c.x<0||c.x>=W||c.y<0||c.y>=H)throw Error('Bad cell');
  if(c.kind==='block'){if(typeof c.on!=='boolean')throw Error('Bad block flag')}
  else if(c.kind==='set'||c.kind==='paint'){
   if(!Number.isInteger(c.material)||c.material<0||c.material>=COLORS.length)throw Error('Bad material');
   if(c.kind==='paint'&&(!Number.isInteger(c.radius)||c.radius<0||c.radius>12))throw Error('Bad radius');
  }else throw Error('Unknown command');
 }
 for(const c of commands){
  if(c.kind==='block')w.block(c.x,c.y,c.on);
  else if(c.kind==='paint')w.paint(c.x,c.y,c.material,c.radius);
  else w.set(c.x,c.y,c.material);
 }
 for(let i=0;i<steps;i++)w.simulate();
}

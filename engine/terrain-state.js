// Complete in-memory terrain state. This is a transient transport, not the save schema.
import {World} from '../js/world.js?v=0570';
const ARRAYS=['grid','age','blocks','activeChunks'];
const FIELDS=['tick','seed','generated','chunked','chunkEpoch','chunkVisits','chunkSkips'];
// Reuse private snapshots / returned transfer buffers; never borrow a live world array.
const transferable=(a,n)=>a instanceof Uint8Array&&a.length===n&&a.byteOffset===0&&a.buffer.byteLength===n&&a.buffer instanceof ArrayBuffer;
export function copySnapshot(w,state={}){
 if(state===w)throw Error('Snapshot cannot alias authoritative world');
 const sourceBuffers=new Set(ARRAYS.map(k=>w[k].buffer)),used=new Set();state.dirty=w.dirty;
 for(const k of ARRAYS){
  const source=w[k],dest=state[k];
  if(transferable(dest,source.length)&&!sourceBuffers.has(dest.buffer)&&!used.has(dest.buffer))dest.set(source);else state[k]=source.slice();used.add(state[k].buffer);
 }
 for(const k of FIELDS)state[k]=w[k];
 return state
}
export function snapshot(w){return copySnapshot(w)}
export function reuseCount(w,state={}){const sources=new Set(ARRAYS.map(k=>w[k].buffer)),used=new Set();let n=0;for(const k of ARRAYS){const a=state[k];if(transferable(a,w[k].length)&&!sources.has(a.buffer)&&!used.has(a.buffer)){used.add(a.buffer);n++}}return n}
// Worker only: move exclusive transfer buffers directly into its private World.
const workerLengths=new WeakMap();
export function adoptWorkerState(w,s){
 let lengths=workerLengths.get(w);if(!lengths){lengths=ARRAYS.map(k=>w[k].length);workerLengths.set(w,lengths)}
 if(!s||!ARRAYS.every((k,i)=>transferable(s[k],lengths[i]))||new Set(ARRAYS.map(k=>s[k].buffer)).size!==ARRAYS.length||!FIELDS.every(k=>typeof s[k]===typeof w[k]&&(typeof s[k]!=='number'||Number.isSafeInteger(s[k])))||typeof s.dirty!=='boolean')throw Error('Invalid worker request');
 for(const k of ARRAYS)w[k]=s[k];for(const k of FIELDS)w[k]=s[k];w.dirty=s.dirty;return w;
}
export function releaseWorkerState(w){
 // Do not use the worker's arrays after transferring this state.
 const state={dirty:w.dirty};for(const k of ARRAYS)state[k]=w[k];for(const k of FIELDS)state[k]=w[k];return state;
}
export function transferList(s){return ARRAYS.map(k=>s[k].buffer)}
function sameArray(a,b){
 if(!a||!b||a.length!==b.length)return false;
 // Word comparison covers exactly the same bytes, with aligned fast path and tail bytes.
 // Direct writes to any byte (including age, blocks, chunks) still invalidate a result.
 let i=0;
 if(a instanceof Uint8Array&&b instanceof Uint8Array&&a.byteOffset%4===0&&b.byteOffset%4===0){
  const n=Math.floor(a.length/4),aw=new Uint32Array(a.buffer,a.byteOffset,n),bw=new Uint32Array(b.buffer,b.byteOffset,n);
  for(let j=0;j<n;j++)if(aw[j]!==bw[j])return false;i=n*4;
 }
 for(;i<a.length;i++)if(a[i]!==b[i])return false;return true;
}
export function matches(w,s){
 return FIELDS.every(k=>w[k]===s[k])&&ARRAYS.every(k=>sameArray(w[k],s[k]));
}
function shape(w,s){return !!s&&ARRAYS.every(k=>s[k] instanceof Uint8Array&&s[k].length===w[k].length)&&FIELDS.every(k=>typeof s[k]===typeof w[k]&&(typeof s[k]!=='number'||Number.isSafeInteger(s[k])))&&typeof s.dirty==='boolean'}
export function apply(w,s){
 if(!shape(w,s))throw Error('Invalid terrain state');
 // Preserve buffer identities and renderer invalidation already requested by the UI.
 for(const k of ARRAYS)w[k].set(s[k]);
 for(const k of FIELDS)w[k]=s[k];
 w.dirty=w.dirty||s.dirty;
}
export function restore(s){const w=new World();apply(w,s);w.dirty=s.dirty;return w}
export function validResult(base,s){
 return shape(base,s)&&ARRAYS.every(k=>transferable(s[k],base[k].length))&&new Set(ARRAYS.map(k=>s[k].buffer)).size===ARRAYS.length&&s.tick===base.tick+1&&s.seed===base.seed&&s.generated===base.generated&&s.chunked===base.chunked&&sameArray(s.blocks,base.blocks)
  &&s.chunkVisits>=base.chunkVisits&&s.chunkSkips>=base.chunkSkips&&s.chunkEpoch<=s.tick&&s.chunkEpoch>=-1;
}

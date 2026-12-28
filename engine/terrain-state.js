// Complete in-memory terrain state. This is a transient transport, not the save schema.
import {World} from '../js/world.js?v=0242';
const ARRAYS=['grid','age','blocks','activeChunks'];
const FIELDS=['tick','seed','generated','chunked','chunkEpoch','chunkVisits','chunkSkips'];
export function snapshot(w){
 const state={dirty:w.dirty};
 for(const k of ARRAYS)state[k]=w[k].slice();
 for(const k of FIELDS)state[k]=w[k];
 return state;
}
export function transferList(s){return ARRAYS.map(k=>s[k].buffer)}
function sameArray(a,b){if(!a||!b||a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true}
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
 return shape(base,s)&&s.tick===base.tick+1&&s.seed===base.seed&&s.generated===base.generated&&s.chunked===base.chunked&&sameArray(s.blocks,base.blocks)
  &&s.chunkVisits>=base.chunkVisits&&s.chunkSkips>=base.chunkSkips&&s.chunkEpoch<=s.tick&&s.chunkEpoch>=-1;
}

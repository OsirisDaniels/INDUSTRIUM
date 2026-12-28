// At most one speculative worker tick is in flight. Commit only at an update boundary,
// after proving no player/factory/terrain edit has changed the authoritative base.
import {snapshot,transferList,matches,apply,validResult} from './terrain-state.js?v=0400';
const makeWorker=()=>new Worker(new URL('./terrain-worker.js?v=0400',import.meta.url),{type:'module'});
export function createTerrainSync({spawn=makeWorker,clock=()=>performance.now(),timeout=750}={}){
 let enabled=false,worker=null,pending=null,serial=0,error='',commits=0,stale=0,fallbacks=0,cancelled=0,syncSteps=0;
 function cancel(){
  if(pending)cancelled++;
  pending=null;
  if(worker){const old=worker;worker=null;old.terminate()}
 }
 function enable(on){
  cancel();enabled=!!on;error='';
  if(enabled){commits=0;stale=0;fallbacks=0;cancelled=0;syncSteps=0}
 }
 function sync(w){w.simulate();syncSteps++;return 'sync'}
 function fail(w,message){error=String(message);enabled=false;fallbacks++;cancel();return sync(w)}
 function advance(w,allowWorker=true){
  if(!enabled||!allowWorker){if(pending||worker)cancel();return sync(w)}
  if(pending){
   if(pending.error)return fail(w,pending.error);
   if(!pending.response){if(clock()-pending.started>=timeout)return fail(w,'Worker timed out');return 'waiting'}
   const p=pending;pending=null;
   // Direct array edits are legal in older simulation modules. Compare all terrain state,
   // not just a version counter, to prevent a result from overwriting those edits.
   if(!matches(w,p.base)){stale++;return sync(w)}
   if(!validResult(p.base,p.response))return fail(w,'Invalid worker result');
   apply(w,p.response);commits++;return 'worker';
  }
  try{
   if(!worker){
    const instance=spawn();worker=instance;
    instance.onmessage=e=>{
     if(worker!==instance||!pending||e.data?.id!==pending.id||pending.response||pending.error)return;
     if(e.data.error)pending.error=e.data.error;else pending.response=e.data.state||{};
    };
    instance.onerror=e=>{if(worker===instance){e.preventDefault?.();if(pending)pending.error=e.message||'Worker could not run';else {error=e.message||'Worker could not run';enabled=false;fallbacks++;cancel()}}};
    instance.onmessageerror=()=>{if(worker===instance&&pending)pending.error='Worker message could not be decoded'};
   }
   const base=snapshot(w),packet=snapshot(w),id=++serial;
   pending={id,base,started:clock(),response:null,error:null};
   worker.postMessage({id,state:packet},transferList(packet));return 'waiting';
  }catch(e){return fail(w,e.message||'Worker unavailable')}
 }
 return {enable,cancel,advance,get enabled(){return enabled},get stats(){return {enabled,pending:!!pending,commits,stale,fallbacks,cancelled,syncSteps,error}}};
}

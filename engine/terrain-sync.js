// At most one speculative worker tick is in flight. Commit only at an explicitly granted main-thread scheduler boundary,
// after proving no player/factory/terrain edit has changed the authoritative base.
import {copySnapshot,reuseCount,transferList,matches,apply,validResult} from './terrain-state.js?v=0570';
const makeWorker=()=>new Worker(new URL('./terrain-worker.js?v=0570',import.meta.url),{type:'module'});
export function createTerrainSync({spawn=makeWorker,clock=()=>performance.now(),timeout=750,onReady=()=>{}}={}){
 let baseSlot={},packetSlot={},copyMs=0,validationMs=0,applyMs=0,roundTripMs=0,queueWaitMs=0,workerMs=0,reusedArrays=0,copiedArrays=0,dispatches=0,received=0;
 let enabled=false,worker=null,pending=null,serial=0,error='',commits=0,stale=0,fallbacks=0,cancelled=0,syncSteps=0;
 function cancel(){
  if(pending)cancelled++;
  pending=null;
  if(worker){const old=worker;worker=null;old.terminate()}
 }
 function enable(on){
  cancel();enabled=!!on;error='';
  baseSlot={};packetSlot={};if(enabled){commits=0;stale=0;fallbacks=0;cancelled=0;syncSteps=0;copyMs=validationMs=applyMs=roundTripMs=queueWaitMs=workerMs=reusedArrays=copiedArrays=dispatches=received=0}
 }
 function sync(w){w.simulate();syncSteps++;return 'sync'}
 function fail(w,message){error=String(message);enabled=false;fallbacks++;cancel();baseSlot={};packetSlot={};return sync(w)}
 function advance(w,allowWorker=true){
  if(!enabled||!allowWorker){if(pending||worker)cancel();return sync(w)}
  if(pending){
   if(pending.error)return fail(w,pending.error);
   if(!pending.response){if(clock()-pending.started>=timeout)return fail(w,'Worker timed out');return 'waiting'}
   const p=pending;pending=null;queueWaitMs+=Math.max(0,clock()-p.receivedAt);
   // Direct array edits are legal in older simulation modules. Compare all terrain state,
   // not just a version counter, to prevent a result from overwriting those edits.
   const v=clock();const current=matches(w,p.base);
   if(!current){validationMs+=Math.max(0,clock()-v);stale++;return sync(w)}
   const valid=validResult(p.base,p.response);validationMs+=Math.max(0,clock()-v);
   if(!valid)return fail(w,'Invalid worker result');
   const a=clock();apply(w,p.response);applyMs+=Math.max(0,clock()-a);packetSlot=p.response;commits++;return 'worker';
  }
  try{
   if(!worker){
    const instance=spawn();worker=instance;
    instance.onmessage=e=>{
     if(worker!==instance||!pending||e.data?.id!==pending.id||pending.response||pending.error)return;
     if(e.data.error)pending.error=e.data.error;else {pending.response=e.data.state||{};pending.receivedAt=clock();received++;roundTripMs+=Math.max(0,pending.receivedAt-pending.started);if(Number.isFinite(e.data.computeMs)&&e.data.computeMs>=0)workerMs+=e.data.computeMs}onReady();
    };
    instance.onerror=e=>{if(worker===instance){e.preventDefault?.();if(pending){pending.error=e.message||'Worker could not run';onReady()}else {error=e.message||'Worker could not run';enabled=false;fallbacks++;cancel()}}};
    instance.onmessageerror=()=>{if(worker===instance&&pending){pending.error='Worker message could not be decoded';onReady()}};
   }
   const t=clock(),reuseBase=reuseCount(w,baseSlot),base=copySnapshot(w,baseSlot),reusePacket=reuseCount(base,packetSlot),packet=copySnapshot(base,packetSlot),id=++serial;
   reusedArrays+=reuseBase+reusePacket;copiedArrays+=8;copyMs+=Math.max(0,clock()-t);dispatches++;packetSlot={};
   pending={id,base,started:clock(),response:null,error:null};
   worker.postMessage({id,state:packet},transferList(packet));return 'waiting';
  }catch(e){return fail(w,e.message||'Worker unavailable')}
 }
 return {enable,cancel,advance,get enabled(){return enabled},get stats(){return {enabled,pending:!!pending,commits,stale,fallbacks,cancelled,syncSteps,error,copyMs,validationMs,applyMs,roundTripMs,queueWaitMs,workerMs,reusedArrays,copiedArrays,dispatches,received}}};
}

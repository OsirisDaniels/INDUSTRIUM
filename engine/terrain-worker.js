// One speculative terrain tick per request. The main thread remains the authority.
import {restore,snapshot,transferList} from './terrain-state.js?v=0400';
self.onmessage=e=>{
 const {id,state}=e.data||{};
 try{
  if(!Number.isSafeInteger(id))throw Error('Invalid request ID');
  const world=restore(state);world.dirty=false;world.simulate();
  const next=snapshot(world);self.postMessage({id,state:next},transferList(next));
 }catch(error){self.postMessage({id,error:String(error.message||error)})}
};

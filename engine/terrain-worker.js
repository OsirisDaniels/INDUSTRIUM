// Single private worker World; ownership of each packet transfers in and back out.
import {World} from '../js/world.js?v=0242';
import {adoptWorkerState,releaseWorkerState,transferList} from './terrain-state.js?v=0450';
const world=new World();
self.onmessage=e=>{
 const {id,state}=e.data||{};
 try{
  if(!Number.isSafeInteger(id))throw Error('Invalid request ID');
  adoptWorkerState(world,state);world.dirty=false;
  const start=performance.now();world.simulate();const computeMs=performance.now()-start;
  const next=releaseWorkerState(world);self.postMessage({id,state:next,computeMs},transferList(next));
 }catch(error){self.postMessage({id,error:String(error.message||error)})}
};

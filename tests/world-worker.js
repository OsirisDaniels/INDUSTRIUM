import {restore,snapshot,transferList,advance} from './world-worker-protocol.js';
let world=null,last=0;
self.onmessage=e=>{
 const {id,type,state,commands,steps}=e.data;
 try{
  if(type==='init'){world=restore(state);last=id;self.postMessage({id,ready:true});return}
  if(type!=='step'||!world||id!==last+1)throw Error('Out-of-order request');
  const start=performance.now();advance(world,commands,steps);const computeMs=performance.now()-start;
  const result=snapshot(world);last=id;self.postMessage({id,state:result,computeMs},transferList(result));
 }catch(e){self.postMessage({id,error:e.message})}
};

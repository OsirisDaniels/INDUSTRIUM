// One completed terrain tick owns exactly one downstream cycle. Keep the original ordering;
// worker results, synchronous replays and standard mode all use this same commit boundary.
const direct=(_label,fn)=>fn();
export function createSimulationCycle({dynamics,hybrid,structures,factory,autonomy,living,intelligence,core,hooks={}}){
 let ops=0;
 function finish(measure=direct){
  const structuralBefore=structures.revision;
  measure('Environmental physics',()=>dynamics.step());
  if((ops&1)===0)measure('Hybrid physics',()=>hybrid.step());
  if(ops%3===0)measure('Structural physics',()=>structures.step());
  if(++ops%6===0){
   measure('Factory + CORE',()=>{
    const actions=autonomy.actions;autonomy.step();
    if(autonomy.actions>actions)hooks.automation?.();
    const deliveries=factory.supplyDelivered,bursts=factory.pipeBursts+(factory.oilBursts||0)+(factory.steamBursts||0);factory.operate();const delivered=factory.supplyDelivered>deliveries,burst=factory.pipeBursts+(factory.oilBursts||0)+(factory.steamBursts||0)>bursts;
    hooks.production?.();living.step();intelligence.step();core.observe();core.refresh();
    // A delivery save must contain all systems after this terrain tick, not a half-tick.
    if(delivered)hooks.delivery?.();
    if(burst&&!delivered)hooks.pipeBurst?.();
    if(factory.pendingEvents.length){const msg=factory.pendingEvents.shift();hooks.event?.(msg)}
   });
  }
  if(structures.revision!==structuralBefore)hooks.structureEvent?.();
 }
 return {finish,get count(){return ops}};
}

// Alpha 0.51: separated water, oil and steam transport. One terrain cell = one sealed unit.
// Steam in a sealed buffer is a game abstraction: no phase change or heat simulation inside the pipe.
// Released/leaked steam resumes normal terrain ageing, buoyancy and condensation.
// Pressure is a simple discrete gameplay score, not physical pressure units.
import {T,W,H} from './world.js?v=080-frontiers-final';
export const PIPE_LIMIT=192, PIPE_CAPACITY=4, PIPE_RANGE=6, TANK_CAPACITY=32, TANK_LIMIT=16;
const OIL_KINDS=Object.freeze({oilpump:'pump',oilpipe:'pipe',oiloutlet:'pipeoutlet',oilvalve:'pipevalve',oiltank:'watertank'});
const STEAM_KINDS=Object.freeze({steampump:'pump',steampipe:'pipe',steamoutlet:'pipeoutlet',steamvalve:'pipevalve',steamtank:'watertank'});
export const isOil=m=>Object.hasOwn(OIL_KINDS,m?.kind),isSteam=m=>Object.hasOwn(STEAM_KINDS,m?.kind);
export const hydraulicKind=m=>isOil(m)?OIL_KINDS[m.kind]:isSteam(m)?STEAM_KINDS[m.kind]:m?.kind;
export const isPipe=m=>['pipe','pipeoutlet','pipevalve','watertank'].includes(hydraulicKind(m));
export const isPump=m=>hydraulicKind(m)==='pump',isTank=m=>hydraulicKind(m)==='watertank',isValve=m=>hydraulicKind(m)==='pipevalve',isOutlet=m=>hydraulicKind(m)==='pipeoutlet';
export const fluidName=m=>isOil(m)?'Oil':isSteam(m)?'Steam':'Water',fluidMaterial=m=>isOil(m)?T.OIL:isSteam(m)?T.STEAM:T.WATER;
export const sameFluid=(a,b)=>fluidMaterial(a)===fluidMaterial(b);
export const incompatibleFluid=(tile,m)=>[T.WATER,T.OIL,T.STEAM,T.VAPOUR,T.ACID,T.LAVA].includes(tile)&&tile!==fluidMaterial(m);
export const pipeCapacity=m=>isTank(m)?TANK_CAPACITY:PIPE_CAPACITY;
export const isClosedValve=m=>isValve(m)&&m.valveClosed===true;
const DIRS=[[1,0],[0,1],[-1,0],[0,-1]],key=(x,y)=>x+','+y;
const num=(n,max)=>Number.isFinite(n)?Math.max(0,Math.min(max,Math.floor(n))):0;
export function normalizePipe(m){m.pipeWater=num(m.pipeWater,pipeCapacity(m));m.pipePressure=num(m.pipePressure,100);m.pipeBurst=m.pipeBurst===true||m.integrity<=0;if(isValve(m))m.valveClosed=m.valveClosed===true;if(m.pipeBurst)m.integrity=Math.min(Math.max(1,m.integrity||1),25);if(isClosedValve(m))m.pipePressure=0;return m}
const available=(g,x,y)=>g.inside(x,y)&&g.at(x,y)===T.AIR&&!g.blocks[y*W+x];
function findFree(x,y,free){for(let r=1;r<=8;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)if(Math.max(Math.abs(dx),Math.abs(dy))===r&&free(x+dx,y+dy))return{x:x+dx,y:y+dy};return null}
export function pumpDisplacement(g,x,y){return findFree(x,y,(xx,yy)=>available(g,xx,yy))}
export function validateWaterNetworkSave(machines=[],grid=null){
 if(!Array.isArray(machines))throw Error('Invalid factory machinery');
 const nodes=machines.filter(isPipe);
 if(nodes.length>PIPE_LIMIT)throw Error('Save exceeds fluid network limit; nothing was imported');
 if(nodes.filter(isTank).length>TANK_LIMIT)throw Error('Save exceeds fluid tank limit; nothing was imported');
 const counts=new Map();for(const m of machines)if(m){const k=key(m.x,m.y);counts.set(k,(counts.get(k)||0)+1)}
 const occupied=new Set(counts.keys()),hydraulic=new Set(),reserved=new Set(),centerWater=new Set(),pumpMoves=new Map();
 const width=grid?.length===W*H?W:grid?.length===160*120?160:0,height=width===W?H:width?120:0;
 const at=(x,y)=>width&&x>=0&&x<width&&y>=0&&y<height?grid[y*width+x]:null;
 for(const m of machines){
  if(!isPipe(m)&&!isPump(m))continue;
  const k=key(m.x,m.y);
  if(!Number.isInteger(m.x)||!Number.isInteger(m.y)||m.x<0||m.y<0||m.x>=W||m.y>=H||hydraulic.has(k)||counts.get(k)>1||(width&&(m.x>=width||m.y>=height)))throw Error('Invalid or overlapping fluid machinery; nothing was imported');hydraulic.add(k);
  const center=at(m.x,m.y);
  if(incompatibleFluid(center,m))throw Error('Incompatible liquid under hydraulic machinery; nothing was imported');
  if(isPipe(m)){
   const n=m.pipeWater===undefined?0:m.pipeWater,cap=pipeCapacity(m);
   if(!Number.isInteger(n)||n<0||n>cap)throw Error('Invalid stored '+fluidName(m).toLowerCase()+' amount; nothing was imported');
   if(center===fluidMaterial(m)){if(n===cap)throw Error('Liquid occupies a full segment; nothing was imported');centerWater.add(k)}
  }else if(center===fluidMaterial(m)){
   const to=findFree(m.x,m.y,(x,y)=>at(x,y)===T.AIR&&!occupied.has(key(x,y))&&!reserved.has(key(x,y)));
   if(!to)throw Error('No room to preserve liquid under a pump; nothing was imported');reserved.add(key(to.x,to.y));pumpMoves.set(k,to)
  }
 }
 return {centerWater,pumpMoves};
}
export function valvePort(m,dx,dy){return !isValve(m)||(((m.dir||0)&1)===0?dy===0:dx===0)}
export function pipeAcceptsPump(n,m){const [dx,dy]=DIRS[(m.dir||0)&3];return sameFluid(n,m)&&!isClosedValve(n)&&valvePort(n,-dx,-dy)}
export function pipeOutlet(m){const [dx,dy]=DIRS[(m.dir||0)&3];return {x:m.x+dx*4,y:m.y+dy*4,label:fluidName(m)+' discharge'}}
export function pipeInlet(m,machines){const [dx,dy]=DIRS[(m.dir||0)&3];for(let d=7;d<=11;d++){const n=machines.find(n=>isPipe(n)&&n.x===m.x+dx*d&&n.y===m.y+dy*d);if(n)return n}return null}
export function pipeTopology(machines){
 const nodes=machines.filter(isPipe).slice(0,PIPE_LIMIT),index=new Map(nodes.map(n=>[key(n.x,n.y),n])),neighbors=new Map(nodes.map(n=>[n,[]]));
 // Nearest node blocks that port even if its valve axis is incompatible.
 for(const n of nodes)for(const [dx,dy] of DIRS)for(let d=1;d<=PIPE_RANGE;d++){const next=index.get(key(n.x+dx*d,n.y+dy*d));if(next){if(sameFluid(n,next)&&valvePort(n,dx,dy)&&valvePort(next,-dx,-dy))neighbors.get(n).push(next);break}}
 return {nodes,index,neighbors};
}
// Simulation cache owns geometry only. Every operation uses the same live
// objects for pressure, valve state, inventory and integrity. Array identity,
// order, object identity and direct coordinate/type/direction edits must all
// invalidate; saves and hazard losses therefore cannot retain old graph nodes.
const operationLayouts=new WeakMap();
function operationTopology(factory){
 const machines=factory.machines,prior=operationLayouts.get(factory);
 let same=prior?.machines===machines&&prior.layout.length===machines.length;
 if(same)for(let i=0;i<machines.length;i++){const m=machines[i],r=prior.layout[i];if(m!==r.m||m.kind!==r.kind||m.x!==r.x||m.y!==r.y||m.dir!==r.dir){same=false;break}}
 if(same)return prior;
 const graph=pipeTopology(machines),inlets=new Map();
 if(graph.nodes.length)for(const m of machines)if(isPump(m))inlets.set(m,pipeInlet(m,graph.nodes));
 const entry={machines,layout:machines.map(m=>({m,kind:m.kind,x:m.x,y:m.y,dir:m.dir})),...graph,inlets};
 operationLayouts.set(factory,entry);return entry
}
const connected=n=>!n.pipeBurst&&!isClosedValve(n);
function connectedComponents(nodes,neighbors){const seen=new Set(),result=[];for(const n of nodes){if(!connected(n)||seen.has(n))continue;const component=[n];seen.add(n);for(let i=0;i<component.length;i++)for(const p of neighbors.get(component[i])||[])if(connected(p)&&!seen.has(p)){seen.add(p);component.push(p)}result.push(component)}return result}
// Same nearest-first, row-major perimeter order, without visiting interior
// coordinates or repeatedly deriving the pump's fixed fluid material.
function sourceFor(g,m){const material=fluidMaterial(m);for(let r=1;r<=8;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r,step=Math.abs(dy)===r?1:r*2;dx<=r;dx+=step){const x=m.x+dx,y=m.y+dy;if(g.at(x,y)===material&&g.inside(x,y)&&!g.blocks[y*W+x])return {x,y}}return null}
export function leakPipe(g,m){if(!m.pipeWater)return;for(let r=1;r<=3;r++)for(const [dx,dy] of DIRS){const x=m.x+dx*r,y=m.y+dy*r;if(available(g,x,y)){g.set(x,y,fluidMaterial(m));m.pipeWater--;return}}}
export function breakPipe(factory,m){if(m.pipeBurst)return;m.pipeBurst=true;m.pipePressure=0;m.integrity=Math.max(1,Math.min(25,m.integrity||1));m.lastAction='Pipe burst';if(isOil(m))factory.oilBursts++;else if(isSteam(m))factory.steamBursts++;else factory.pipeBursts++;factory.pendingEvents.push('WARNING: '+fluidName(m).toLowerCase()+' segment burst at '+m.x+','+m.y+' · repair after clearing the outlet');factory.world.dirty=true}
export function runPipes(factory,power){
 const g=factory.world,{nodes,index,neighbors,inlets}=operationTopology(factory);
 if(!nodes.length)return;
 const sources=new Set(),blocked=new Set();
 for(const n of nodes){normalizePipe(n);if(n.pipeBurst){leakPipe(g,n);n.lastAction='Pipe burst · leaking '+n.pipeWater+' '+fluidName(n).toLowerCase()}else if(isClosedValve(n))n.lastAction='Valve closed';else if(isTank(n))n.lastAction=n.pipeWater>=pipeCapacity(n)?'Tank full':n.pipeWater?fluidName(n)+' stored':'Waiting for '+fluidName(n).toLowerCase();else n.lastAction=n.pipeWater?fluidName(n)+' buffered':'Waiting for '+fluidName(n).toLowerCase()}
 // Physical outlet release occurs before routing; only into free terrain.
 const ready=new Set();
 for(const n of nodes)if(isOutlet(n)&&!n.pipeBurst){const o=pipeOutlet(n);if(available(g,o.x,o.y)&&!index.has(key(o.x,o.y))){ready.add(n);if(n.pipeWater){g.set(o.x,o.y,fluidMaterial(n));n.pipeWater--;if(isOil(n))factory.oilDelivered++;else if(isSteam(n))factory.steamDelivered++;else factory.pipeDelivered++;n.lastAction=fluidName(n)+' discharged'}}else n.lastAction='Outlet blocked'}
 const pumped=new Set();
 for(const m of factory.machines)if(isPump(m)&&!m.pumpClosed&&!m.autoHold&&!m.safetyHold&&power.online){
  const n=inlets.get(m);if(!n)continue;pumped.add(m); // no direct bypass around closed/misaligned valve
  if(!sameFluid(n,m)){m.lastAction='Wrong fluid · pump blocked';continue}
  if(n.pipeBurst){m.lastAction='Pipe burst · repair inlet';continue}
  if(!pipeAcceptsPump(n,m)){m.lastAction=isClosedValve(n)?'Valve closed · pump blocked':'Valve misaligned · pump blocked';continue}
  const from=sourceFor(g,m);if(!from){m.lastAction='Waiting for '+fluidName(n).toLowerCase();continue}
  sources.add(n);
  if(n.pipeWater<pipeCapacity(n)){g.set(from.x,from.y,T.AIR);n.pipeWater++;factory.automated++;m.lastAction='Feeding pipe network'}else{blocked.add(n);m.lastAction='Pipe backpressure · inlet full'}
 }
 // Closed valves and ruptured segments are graph cuts. A reservoir is a
 // passive four-port buffer, never a magical source. Open discharge gets
 // priority; otherwise route toward available storage. No two-hop transfer.
 for(const component of connectedComponents(nodes,neighbors)){
  const outlets=component.filter(n=>ready.has(n)),storage=component.filter(n=>isTank(n)&&n.pipeWater<pipeCapacity(n));
  const distance=new Map(),queue=(outlets.length?outlets:storage).slice();for(const n of queue)distance.set(n,0);
  for(let i=0;i<queue.length;i++)for(const p of neighbors.get(queue[i]))if(connected(p)&&!distance.has(p)){distance.set(p,distance.get(queue[i])+1);queue.push(p)}
  const before=new Map(component.map(n=>[n,n.pipeWater])),moved=new Set();
  for(const n of component.slice().sort((a,b)=>(distance.get(a)??999)-(distance.get(b)??999)||a.y-b.y||a.x-b.x)){
   if(!before.get(n)||!n.pipeWater||moved.has(n)||isTank(n)&&!outlets.length)continue;
   const choices=neighbors.get(n).filter(p=>connected(p)&&p.pipeWater<pipeCapacity(p)&&!moved.has(p)&&(distance.has(n)?(distance.get(p)??999)<distance.get(n):before.get(p)+1<before.get(n))).sort((a,b)=>(distance.get(a)??999)-(distance.get(b)??999)||a.pipeWater-b.pipeWater);
   const to=choices[0];if(to){n.pipeWater--;to.pipeWater++;moved.add(to);n.lastAction=isTank(n)?'Tank draining':fluidName(n)+' flowing';if(to.lastAction!=='Outlet blocked')to.lastAction=isTank(to)?'Tank filling':fluidName(to)+' received'}
  }
  // Free, reachable storage relieves backpressure while it can receive.
  // A full tank provides no relief; closed valves never share pressure.
  const storageRelief=component.some(n=>isTank(n)&&n.pipeWater<pipeCapacity(n)&&(!outlets.length||moved.has(n)||sources.has(n)));
  const pressurized=component.some(n=>sources.has(n)),backpressure=pressurized&&(!outlets.length&&!storageRelief||component.some(n=>blocked.has(n))&&!storageRelief),previous=Math.max(...component.map(n=>n.pipePressure));
  const pressure=Math.max(0,Math.min(100,previous+(backpressure?5:-8)));
  for(const n of component){n.pipePressure=pressure;if(pressure>=60&&n.lastAction!=='Outlet blocked')n.lastAction='High pipe pressure'}
  if(pressure>=100){const weakest=component.filter(n=>n.pipeWater>0).sort((a,b)=>(a.integrity??100)-(b.integrity??100)||b.pipeWater-a.pipeWater||a.y-b.y||a.x-b.x)[0];if(weakest){breakPipe(factory,weakest);leakPipe(g,weakest);for(const n of component)n.pipePressure=0}}
 }
 return pumped;
}

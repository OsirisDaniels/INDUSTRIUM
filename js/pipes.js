// Alpha 0.41: bounded water transport. One terrain particle = one buffered unit.
// This is a discrete game pressure model, not fluid dynamics or real pressure units.
import {T,W,H} from './world.js?v=080-frontiers-final';
export const PIPE_LIMIT=192, PIPE_CAPACITY=4, PIPE_RANGE=6;
export const isPipe=m=>m?.kind==='pipe'||m?.kind==='pipeoutlet';
const DIRS=[[1,0],[0,1],[-1,0],[0,-1]],key=(x,y)=>x+','+y;
const num=(n,max)=>Number.isFinite(n)?Math.max(0,Math.min(max,Math.floor(n))):0;
export function normalizePipe(m){m.pipeWater=num(m.pipeWater,PIPE_CAPACITY);m.pipePressure=num(m.pipePressure,100);m.pipeBurst=m.pipeBurst===true||m.integrity<=0;if(m.pipeBurst)m.integrity=Math.min(Math.max(1,m.integrity||1),25);return m}
const available=(g,x,y)=>g.inside(x,y)&&g.at(x,y)===T.AIR&&!g.blocks[y*W+x];
export function pipeOutlet(m){const [dx,dy]=DIRS[(m.dir||0)&3];return {x:m.x+dx*4,y:m.y+dy*4,label:'Water discharge'}}
export function pipeInlet(m,machines){const [dx,dy]=DIRS[(m.dir||0)&3];for(let d=7;d<=11;d++){const n=machines.find(n=>isPipe(n)&&n.x===m.x+dx*d&&n.y===m.y+dy*d);if(n)return n}return null}
export function pipeTopology(machines){
 const nodes=machines.filter(isPipe).slice(0,PIPE_LIMIT),index=new Map(nodes.map(n=>[key(n.x,n.y),n])),neighbors=new Map(nodes.map(n=>[n,[]]));
 for(const n of nodes)for(const [dx,dy] of DIRS)for(let d=1;d<=PIPE_RANGE;d++){const next=index.get(key(n.x+dx*d,n.y+dy*d));if(next){neighbors.get(n).push(next);break}}
 return {nodes,index,neighbors};
}
function connectedComponents(nodes,neighbors){const seen=new Set(),result=[];for(const n of nodes){if(n.pipeBurst||seen.has(n))continue;const component=[n];seen.add(n);for(let i=0;i<component.length;i++)for(const p of neighbors.get(component[i])||[])if(!p.pipeBurst&&!seen.has(p)){seen.add(p);component.push(p)}result.push(component)}return result}
function sourceFor(g,m){for(let r=1;r<=8;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;const x=m.x+dx,y=m.y+dy;if(g.at(x,y)===T.WATER&&g.inside(x,y)&&!g.blocks[y*W+x])return {x,y}}return null}
export function leakPipe(g,m){if(!m.pipeWater)return;for(let r=1;r<=3;r++)for(const [dx,dy] of DIRS){const x=m.x+dx*r,y=m.y+dy*r;if(available(g,x,y)){g.set(x,y,T.WATER);m.pipeWater--;return}}}
export function breakPipe(factory,m){if(m.pipeBurst)return;m.pipeBurst=true;m.pipePressure=0;m.integrity=Math.max(1,Math.min(25,m.integrity||1));m.lastAction='Pipe burst';factory.pipeBursts++;factory.pendingEvents.push('WARNING: pipe burst at '+m.x+','+m.y+' · repair after clearing the outlet');factory.world.dirty=true}
export function runPipes(factory,power){
 const g=factory.world,{nodes,index,neighbors}=pipeTopology(factory.machines);
 if(!nodes.length)return;
 const sources=new Set(),blocked=new Set();
 for(const n of nodes){normalizePipe(n);if(n.pipeBurst){leakPipe(g,n);n.lastAction='Pipe burst · leaking '+n.pipeWater+' water'}else n.lastAction=n.pipeWater?'Water buffered':'Waiting for water'}
 // Each outlet releases at most one unit per cycle into actual free terrain.
 const ready=new Set();
 for(const n of nodes)if(n.kind==='pipeoutlet'&&!n.pipeBurst){const o=pipeOutlet(n);if(available(g,o.x,o.y)&&!index.has(key(o.x,o.y))){ready.add(n);if(n.pipeWater){g.set(o.x,o.y,T.WATER);n.pipeWater--;factory.pipeDelivered++;n.lastAction='Water discharged'}}else n.lastAction='Outlet blocked'}
 const pumped=new Set();
 for(const m of factory.machines)if(m.kind==='pump'&&!m.pumpClosed&&!m.autoHold&&!m.safetyHold&&power.online){
  const n=pipeInlet(m,nodes);if(!n)continue;pumped.add(m);
  if(n.pipeBurst){m.lastAction='Pipe burst · repair inlet';continue}
  const from=sourceFor(g,m);if(!from){m.lastAction='Waiting for water';continue}
  sources.add(n);
  if(n.pipeWater<PIPE_CAPACITY){g.set(from.x,from.y,T.AIR);n.pipeWater++;factory.automated++;m.lastAction='Feeding pipe network'}else{blocked.add(n);m.lastAction='Pipe backpressure · inlet full'}
 }
 // Route a single hop toward an open outlet; if no outlet, spread into emptier
 // neighbours. Incoming fluid cannot travel a second hop in the same cycle.
 for(const component of connectedComponents(nodes,neighbors)){
  const distance=new Map(),queue=component.filter(n=>ready.has(n));for(const n of queue)distance.set(n,0);
  for(let i=0;i<queue.length;i++)for(const p of neighbors.get(queue[i]))if(!p.pipeBurst&&!distance.has(p)){distance.set(p,distance.get(queue[i])+1);queue.push(p)}
  const before=new Map(component.map(n=>[n,n.pipeWater])),moved=new Set();
  for(const n of component.slice().sort((a,b)=>(distance.get(a)??999)-(distance.get(b)??999)||a.y-b.y||a.x-b.x)){
   if(!before.get(n)||!n.pipeWater||moved.has(n))continue;
   const choices=neighbors.get(n).filter(p=>!p.pipeBurst&&p.pipeWater<PIPE_CAPACITY&&!moved.has(p)&&(distance.has(n)?(distance.get(p)??999)<distance.get(n):before.get(p)+1<before.get(n))).sort((a,b)=>(distance.get(a)??999)-(distance.get(b)??999)||a.pipeWater-b.pipeWater);
   const to=choices[0];if(to){n.pipeWater--;to.pipeWater++;moved.add(to);n.lastAction='Water flowing';if(to.lastAction!=='Outlet blocked')to.lastAction='Water received'}
  }
  const pressurized=component.some(n=>sources.has(n)),backpressure=pressurized&&(!component.some(n=>ready.has(n))||component.some(n=>blocked.has(n))),previous=Math.max(...component.map(n=>n.pipePressure));
  const pressure=Math.max(0,Math.min(100,previous+(backpressure?5:-8)));
  for(const n of component){n.pipePressure=pressure;if(pressure>=60&&n.lastAction!=='Outlet blocked')n.lastAction='High pipe pressure'}
  // Only one burst per component per cycle; charge no credits and create no water.
  if(pressure>=100){const weakest=component.filter(n=>n.pipeWater>0).sort((a,b)=>(a.integrity??100)-(b.integrity??100)||b.pipeWater-a.pipeWater||a.y-b.y||a.x-b.x)[0];if(weakest){breakPipe(factory,weakest);leakPipe(g,weakest);for(const n of component)n.pipePressure=0}}
 }
 return pumped;
}

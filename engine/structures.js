import {cameraView} from './motion.js?v=0480';
// Alpha 0.42: bounded roof stress, load-bearing mine supports and fluid containment.
// No new terrain IDs; structural state is saved sparsely and older saves remain compatible.
import {W,H,T} from '../js/world.js?v=0242';
import {firmTerrain,naturalRoof,buildSupportReports,braceRoof,SUPPORT_FAILURE} from '../js/supports.js?v=0420';
const liquid=new Set([T.WATER,T.OIL,T.ACID,T.LAVA]);
const solid=new Set([...firmTerrain,T.GLASS,T.ICE]);
const cap=(n,a,b)=>Math.max(a,Math.min(b,n)),SCAN=320,HOT_LIMIT=192,HOT_SCAN=64,WARNING=110,COLLAPSE=220;
export function createStructures(world,factory){
 let enabled=true,frame=0,cursor=0,collapses=0,pressureReleases=0,damageEvents=0,supportFailures=0,revision=0,lastNotice=-999;
 const stress=new Uint8Array(W*H),pressure=new Uint8Array(W*H),hot=new Map(),recent=[];
 factory.structuralActive=true;factory.structuralRisks=[];factory.supportReports=new Map();
 function log(message,notify=false){recent.unshift({cycle:world.tick,message});if(recent.length>18)recent.length=18;if(notify&&frame-lastNotice>=12&&factory.pendingEvents?.length<16){factory.pendingEvents.push('WARNING: '+message);lastNotice=frame}}
 function reset(){stress.fill(0);pressure.fill(0);hot.clear();frame=0;cursor=0;collapses=0;pressureReleases=0;damageEvents=0;supportFailures=0;lastNotice=-999;recent.length=0;factory.structuralRisks=[];factory.supportReports=new Map();factory.structuralActive=enabled;revision++}
 function snapshot(){return{version:2,enabled,frame,cursor,collapses,pressureReleases,damageEvents,supportFailures,stressCells:[...hot].map(([p])=>[p,stress[p]]),events:recent.slice(0,12)}}
 function restore(s){reset();if(!s||typeof s!=='object')return;enabled=s.enabled!==false;factory.structuralActive=enabled;frame=Number.isSafeInteger(s.frame)?cap(s.frame,0,100000000):0;cursor=Number.isSafeInteger(s.cursor)?cap(s.cursor,0,W*(H-71)-1):0;collapses=cap(Number(s.collapses)||0,0,1000000);pressureReleases=cap(Number(s.pressureReleases)||0,0,1000000);damageEvents=cap(Number(s.damageEvents)||0,0,1000000);supportFailures=cap(Number(s.supportFailures)||0,0,1000000);if(Array.isArray(s.stressCells))for(const item of s.stressCells.slice(0,HOT_LIMIT)){if(!Array.isArray(item))continue;const [p,v]=item;if(Number.isInteger(p)&&p>=68*W&&p<(H-3)*W&&Number.isInteger(v)&&v>=0&&v<=255){stress[p]=v;hot.set(p,null)}}if(Array.isArray(s.events))for(const e of s.events.slice(0,12))if(e&&typeof e.message==='string')recent.push({cycle:Number(e.cycle)||0,message:e.message.slice(0,140)})}
 function step(){
  if(!enabled)return;
  frame++;
  const g=world.grid,b=world.blocks,reports=buildSupportReports(world,factory.machines||[]);
  // Overload progressively weakens a prop; it remains on the map for repair.
  if(frame%12===0)for(const r of reports){if(r.condition!=='Support overloaded')continue;const old=r.m.integrity??100;r.m.integrity=Math.max(1,old-cap(Math.ceil((r.load-r.rating)/20),1,6));if(old>SUPPORT_FAILURE&&r.m.integrity<=SUPPORT_FAILURE){supportFailures++;damageEvents++;revision++;log('Mine support failed at '+r.m.x+', '+r.m.y,true)}}
  const live=frame%12===0&&reports.some(r=>r.condition==='Support overloaded')?buildSupportReports(world,factory.machines||[]):reports;
  factory.supportReports=new Map(live.map(r=>[r.m,r]));
  // Deterministic scan of 320 underground cells/call. A separate bounded
  // watchlist makes already-detected high stress react promptly.
  const rows=H-71,area=rows*W;
  for(let n=0;n<SCAN;n++){
   const i=(cursor+n)%area,y=68+(i/W|0),x=i%W;
   if(x<2||x>W-3||y>H-4)continue;
   const p=y*W+x,t=g[p];if(b[p])continue;
   const roof=naturalRoof(world,x,y);
   if(roof){const risk=braceRoof(roof,live);if(risk.risk>20&&hot.size<HOT_LIMIT&&!hot.has(p)){stress[p]=0;hot.set(p,risk)}}
   else if(liquid.has(t)){
    const head=g[p-W]===t&&g[p-2*W]===t&&g[p+W]!==T.AIR;
    const contained=solid.has(g[p-1])||b[p-1]||solid.has(g[p+1])||b[p+1];
    pressure[p]=head&&contained?Math.min(255,pressure[p]+35):Math.max(0,pressure[p]-28);
    if(pressure[p]>=140){const dir=(frame+n)&1?1:-1;for(const dx of [dir,-dir]){const target=p+dx;if(g[target]===T.AIR&&!b[target]){world.swap(p,target);pressure[p]=0;pressureReleases++;if(pressureReleases%8===1)log('Liquid pressure escaped at '+x+', '+y);break}}}
   }
  }
  cursor=(cursor+SCAN)%area;
  let dropped=0;
  for(const p of [...hot.keys()].slice(0,HOT_SCAN)){
   hot.delete(p);
   const x=p%W,y=p/W|0,roof=naturalRoof(world,x,y),risk=roof?braceRoof(roof,live):null;
   if(!risk||risk.risk<=20){stress[p]=Math.max(0,stress[p]-24);if(stress[p])hot.set(p,risk);continue}
   const before=stress[p];stress[p]=Math.min(255,before+cap(Math.ceil(risk.risk/12),3,14));
   if(before<WARNING&&stress[p]>=WARNING)log('Roof stress rising at '+x+', '+y,true);
   // Recheck live terrain at the commit boundary. At most two cells fall per call.
   if(stress[p]>=COLLAPSE&&dropped<2&&g[p+W]===T.AIR&&!b[p+W]){
    const t=g[p],falling=t===T.ICE?T.SNOW:t===T.GLASS?T.GLASS:T.SAND;
    world.set(x,y,T.AIR);world.set(x,y+1,falling);stress[p]=0;collapses++;dropped++;revision++;
    // Rubble can strike nearby machinery, never deleting it by this rule.
    for(const m of factory.machines||[])if(Math.abs(m.x-x)<=2&&m.y>=y+1&&m.y<=y+4&&(m.integrity??100)>1){m.integrity=Math.max(1,(m.integrity??100)-5);damageEvents++}
    log('Cave-in at '+x+', '+y,true);
   }else hot.set(p,risk);
  }
  factory.structuralRisks=[...hot].filter(([p,r])=>r&&r.risk>20&&stress[p]>=WARNING).sort((a,b)=>stress[b[0]]-stress[a[0]]).slice(0,8).map(([p,r])=>({x:r.x,y:r.y,stress:stress[p],span:r.span,load:r.load,capacity:r.capacity}));
  // Retain existing bounded corrosive/thermal damage checks.
  if(frame%24===0){
   const machines=factory.machines||[],max=Math.min(24,machines.length),start=(frame/24*24)%Math.max(1,machines.length);
   for(let k=0;k<max;k++){
    const m=machines[(start+k)%machines.length];if(!m||m.integrity==null||m.integrity<=1)continue;
    const x=cap(m.x|0,2,W-3),y=cap(m.y|0,3,H-4),i=y*W+x;
    const hazardous=[g[i-1],g[i+1],g[i-W],g[i+W]].filter(t=>t===T.LAVA||t===T.ACID).length;
    if(hazardous){m.integrity=Math.max(1,m.integrity-hazardous*.35);damageEvents++;if(damageEvents%12===1)log('Corrosive or thermal exposure damaged '+m.kind+' at '+x+', '+y)}
   }
  }
 }
 function stats(){return{enabled,collapses,pressureReleases,damageEvents,supportFailures,watched:hot.size,risks:factory.structuralRisks||[],events:recent.slice(0,5)}}
 function draw(graphics,camera,detail='auto'){
  if(!graphics)return;graphics.clear();if(!enabled||!camera)return;
  const view=cameraView(camera,4,3),x0=cap(Math.floor(view.left),0,W-1),y0=cap(Math.floor(view.top),0,H-1);
  const x1=cap(Math.ceil(view.right),0,W-1),y1=cap(Math.ceil(view.bottom),0,H-1);
  let drawn=0;
  for(const [p,r] of hot){const x=p%W,y=p/W|0;if(stress[p]<60||x<x0||x>x1||y<y0||y>y1||drawn>=100)continue;graphics.fillStyle(stress[p]>=WARNING?0xff795c:0xffca72,.65);graphics.fillRect(x*4,y*4+2,4,2);drawn++}
  const stride=detail==='low'?5:3;
  for(let y=y0;y<=y1&&drawn<100;y+=stride)for(let x=x0;x<=x1&&drawn<100;x+=stride){const i=y*W+x;if(pressure[i]>100){graphics.fillStyle(0x85d8ff,.13);graphics.fillCircle(x*4+2,y*4+2,2);drawn++}}
 }
 // Explicit read-only diagnostic, never called by the render or simulation loop.
 // Values are sampled scores (not instantaneous physical pressure) and not persisted.
 function pressureDiagnostics(limit=8){
  if(!enabled)return [];
  const max=Math.max(0,Math.min(8,Math.floor(limit)||0)),rows=[];
  if(!max)return rows;
  const g=world.grid,b=world.blocks;
  for(let i=68*W+2;i<(H-3)*W;i++){const x=i%W,y=i/W|0,t=g[i];if(x<2||x>W-3||pressure[i]<=100||!liquid.has(t)||b[i])continue;
   if(g[i-W]!==t||g[i-2*W]!==t||g[i+W]===T.AIR||!(solid.has(g[i-1])||b[i-1]||solid.has(g[i+1])||b[i+1]))continue;
   rows.push({x,y,material:t,score:pressure[i]});rows.sort((a,b)=>b.score-a.score||a.y-b.y||a.x-b.x);if(rows.length>max)rows.pop()
  }
  return rows
 }
 return{step,reset,restore,snapshot,stats,draw,pressureDiagnostics,get revision(){return revision},get enabled(){return enabled},set enabled(v){enabled=!!v;factory.structuralActive=enabled;if(!enabled)factory.structuralRisks=[]}};
}

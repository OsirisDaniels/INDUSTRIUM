// Alpha 0.53: read-only pressure diagnostic at an explicit snapshot boundary.
import {W,H,T} from '../js/world.js?v=080-frontiers-final';
import {pipeTopology,isPipe,isPump,isTank,isOutlet,isClosedValve,fluidName,fluidMaterial,pipeInlet,pipeOutlet,pipeAcceptsPump,sameFluid,pipeCapacity} from '../js/pipes.js?v=0510';
const names={pump:'Water pump',pipe:'Water pipe',pipevalve:'Water valve',pipeoutlet:'Water outlet',watertank:'Water tank',oilpump:'Oil pump',oilpipe:'Oil pipe',oilvalve:'Oil valve',oiloutlet:'Oil outlet',oiltank:'Oil tank',steampump:'Steam pump',steampipe:'Steam pipe',steamvalve:'Steam valve',steamoutlet:'Steam outlet',steamtank:'Steam tank'};
const key=m=>m.x+','+m.y,number=n=>Number.isFinite(n)?Math.max(0,Math.floor(n)):0;
const cut=m=>m.pipeBurst||isClosedValve(m);
const free=(g,x,y)=>g.inside(x,y)&&g.at(x,y)===T.AIR&&!g.blocks[y*W+x];
function nearbySource(g,m){
 for(let r=1;r<=8;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
  if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
  const x=m.x+dx,y=m.y+dy;if(g.inside(x,y)&&!g.blocks[y*W+x]&&g.at(x,y)===fluidMaterial(m))return true
 }return false
}
function nodeReport(m,neighbors,index,g){
 const out=isOutlet(m)?pipeOutlet(m):null;
 return {kind:m.kind,x:m.x,y:m.y,name:names[m.kind]||m.kind,stored:number(m.pipeWater),capacity:pipeCapacity(m),pressure:number(m.pipePressure),burst:!!m.pipeBurst,closed:isClosedValve(m),tank:isTank(m),action:m.lastAction||'No recorded action',links:(neighbors.get(m)||[]).map(key),outlet:out?{x:out.x,y:out.y,clear:!m.pipeBurst&&free(g,out.x,out.y)&&!index.has(key(out))}:null}
}
function pumpReport(m,inlet,power,g){
 const source=nearbySource(g,m),paused=!!m.pumpClosed||!!m.autoHold||!!m.safetyHold;
 let condition=paused?'Pump stopped':!power.online?'Insufficient power':inlet&&!sameFluid(inlet,m)?'Pump fluid mismatch':inlet?.pipeBurst?'Inlet burst':inlet&&!pipeAcceptsPump(inlet,m)?'Pump valve blocked':!source?'No matching source nearby':!inlet?'Direct pump (no pipe inlet)':number(inlet.pipeWater)>=pipeCapacity(inlet)?'Inlet full':'Supply available';
 return {kind:m.kind,x:m.x,y:m.y,name:names[m.kind],fluid:fluidName(m),condition,source,action:m.lastAction||'No recorded action',inlet:inlet?{x:inlet.x,y:inlet.y,fluid:fluidName(inlet)}:null}
}
function advice(c){
 if(c.nodes.some(n=>n.burst))return 'Pause feeding pumps, clear discharge, then inspect and repair the burst.';
 if(c.nodes.every(n=>n.closed))return 'Closed valve isolates flow and pressure. Open only when the downstream route is safe.';
 if(c.pressure>=60)return 'High recorded pressure. Pause supply, check outlet/valve alignment, or add free tank capacity.';
 if(c.pumps.some(p=>p.condition==='Pump fluid mismatch'))return 'Wrong fluid inlet. Pause and connect matching hardware.';
 if(c.outlets===0&&c.freeStorage===0&&c.pumps.some(p=>p.condition==='Supply available'||p.condition==='Inlet full'))return 'No clear discharge or free tank capacity; pause supply before pressure rises.';
 if(c.freeStorage>0&&c.outlets===0)return 'Free tank storage can receive fluid until full; open a safe outlet to drain.';
 if(c.pumps.every(p=>p.condition!=='Supply available'&&p.condition!=='Inlet full')&&c.pumps.length)return 'Check supply pump power, isolation, source and inlet.';
 if(c.outlets)return 'Clear outlet path observed. Last actions below describe the previous factory cycle.';
 return 'No active supply or clear outlet observed; inspect connections before adding a pump.'
}
export function buildPressureReport(factory,structures,hybrid){
 const g=factory.world,{nodes,index,neighbors}=pipeTopology(factory.machines),power=factory.power(),seen=new Set(),components=[],owner=new Map();
 for(const m of nodes){
  if(seen.has(m))continue;
  const group=[m];seen.add(m);
  if(!cut(m))for(let i=0;i<group.length;i++)for(const n of neighbors.get(group[i])||[])if(!cut(n)&&!seen.has(n)){seen.add(n);group.push(n)}
  const rows=group.map(n=>nodeReport(n,neighbors,index,g)),c={id:fluidName(m)+' '+key(m),fluid:fluidName(m),nodes:rows,pressure:Math.max(...rows.map(n=>n.pressure)),storage:rows.reduce((n,v)=>n+v.stored,0),capacity:rows.reduce((n,v)=>n+v.capacity,0),freeStorage:rows.filter(n=>n.tank&&!n.burst).reduce((n,v)=>n+Math.max(0,v.capacity-v.stored),0),outlets:rows.filter(n=>n.outlet?.clear).length,pumps:[],pumpCount:0};
  for(const n of group)owner.set(n,c);components.push(c)
 }
 const unmatched=[],allPumps=factory.machines.filter(isPump),maxPumps=256;let totalDisplayed=0;
 for(const m of allPumps){
  const n=pipeInlet(m,nodes),c=n&&owner.get(n);
  // A wrong fluid pump is displayed under its own type, not assigned to the incompatible component.
  const compatible=c&&sameFluid(n,m);if(compatible)c.pumpCount++;
  if(totalDisplayed>=maxPumps)continue;
  const p=pumpReport(m,n,power,g);totalDisplayed++;
  if(compatible)c.pumps.push(p);else unmatched.push(p)
 }
 for(const c of components)c.advice=advice(c);
 const structure=structures?.stats?.()||{},hybridStats=hybrid?.stats?.()||{};
 return {cycle:factory.cycle,tick:g.tick,power:{online:power.online,production:power.production,use:power.use},components,unmatched,pumpsOmitted:allPumps.length-totalDisplayed,totals:{Water:{delivered:factory.pipeDelivered,bursts:factory.pipeBursts},Oil:{delivered:factory.oilDelivered,bursts:factory.oilBursts},Steam:{delivered:factory.steamDelivered,bursts:factory.steamBursts}},terrain:{enabled:!!structure.enabled,pressureReleases:number(structure.pressureReleases),hybridEnabled:!!hybridStats.enabled,hybridPressureEvents:number(hybridStats.pressureEvents),risks:(structure.risks||[]).slice(0,8).map(r=>({...r})),pressure:structures?.pressureDiagnostics?.(8)||[],events:(structure.events||[]).slice(0,5).map(e=>({...e}))}}
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const loc=m=>'<button type="button" data-pressure-locate="'+key(m)+'" style="max-width:100%;white-space:normal">Locate '+esc(m.name||'terrain')+' ('+m.x+','+m.y+')</button>';
const node=n=>'<div class="metricsLine">'+esc(n.name)+' · Storage '+n.stored+'/'+n.capacity+' · Pressure '+n.pressure+'/100'+(n.closed?' · Closed valve · isolated':'')+(n.burst?' · Burst':'')+(n.outlet?(n.outlet.clear?' · Clear outlet':' · Blocked outlet'):'')+'<br><small>Last action: '+esc(n.action)+'</small><br>'+loc(n)+'</div>';
const pump=p=>'<div class="metricsLine">'+esc(p.name)+' · '+esc(p.condition)+(p.inlet?' · Inlet '+esc(p.inlet.fluid)+' '+p.inlet.x+','+p.inlet.y:'')+'<br><small>Matching source nearby: '+(p.source?'yes':'no')+' · Last action: '+esc(p.action)+'</small><br>'+loc(p)+'</div>';
export function createPressureDebug({factory,structures,hybrid,root,focus}){
 function render(){
  if(!root)return;
  const r=buildPressureReport(factory,structures,hybrid),sections=['Water','Oil','Steam'].map(fluid=>{
   const cs=r.components.filter(c=>c.fluid===fluid),ps=r.unmatched.filter(p=>p.fluid===fluid),tot=r.totals[fluid];
   return '<section><h3>'+fluid+'</h3><p class="metricsLine">'+cs.length+' isolated/connected groups · '+number(tot.delivered)+' delivered · '+number(tot.bursts)+' bursts</p>'+cs.map(c=>'<details'+(c.pressure>=60||c.nodes.some(n=>n.burst)?' open':'')+'><summary style="overflow-wrap:anywhere">'+esc(c.id)+' · Pressure '+c.pressure+'/100 · Storage '+c.storage+'/'+c.capacity+' · '+c.nodes.length+' segments'+(c.nodes.some(n=>n.closed)?' · Closed valve · isolated':'')+'</summary><p>'+esc(c.advice)+'</p><p class="metricsLine">'+c.outlets+' clear outlets · '+c.freeStorage+' free tank units · '+c.pumpCount+' connected pumps</p>'+c.pumps.map(pump).join('')+c.nodes.map(node).join('')+'</details>').join('')+ps.map(pump).join('')+(cs.length||ps.length?'':'<p>No installed hardware</p>')+'</section>'
  }).join('');
  const t=r.terrain;
  root.innerHTML='<h3>Pressure diagnostics</h3><p class="metricsLine">Snapshot · cycle '+r.cycle+' · terrain tick '+r.tick+' · grid '+r.power.production+'/'+r.power.use+' power</p><p>Read-only diagnostic. Pressure is a game score; flow is the last recorded action, not a measured rate. Refresh for current conditions.</p><button id="pressureRefresh" type="button">Refresh snapshot</button>'+sections+(r.pumpsOmitted?'<p>'+r.pumpsOmitted+' additional pumps omitted from this bounded view.</p>':'')+'<section><h3>Terrain and roof</h3><p>Structural '+(t.enabled?'On':'Off')+' · '+t.pressureReleases+' pressure releases · Hybrid '+(t.hybridEnabled?'On':'Off')+' · '+t.hybridPressureEvents+' pressure events</p>'+t.pressure.map(p=>'<p>Sampled confined-liquid score '+p.score+'/255 · '+loc(p)+'</p>').join('')+(t.pressure.length?'':'<p>No recent high sampled confined-liquid score in current qualifying cells.</p>')+t.risks.map(p=>'<p>Roof stress '+p.stress+'/255 · span '+p.span+' · load '+p.load+'/'+p.capacity+' · '+loc(p)+'</p>').join('')+(t.risks.length?'':'<p>No currently recorded high-risk roofs.</p>')+t.events.map(e=>'<small>'+esc(e.message)+'<br></small>').join('')+'</section>';
 }
 root?.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='pressureRefresh'){render();return}const k=b.dataset.pressureLocate;if(!k)return;const [x,y]=k.split(',').map(Number);if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=W||y<0||y>=H)return;focus?.(factory.machines.find(m=>m.x===x&&m.y===y)||{x,y})});
 return {render}
}

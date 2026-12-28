// Alpha 0.20: local deterministic factory intelligence. No network or external AI.
import {DEMAND} from '../js/factory.js?v=0510';
import {isPump,isPipe,isOil,isSteam,fluidName} from '../js/pipes.js?v=0510';
import {CATALOG} from '../js/catalog.js?v=0510';
const title=s=>s.charAt(0).toUpperCase()+s.slice(1);
export function createCore(factory,dynamics,living,intelligence){
 let lastCycle=-1,cached=[],samples=[];
 const powerKinds=new Set(['generator','solar','wind','waterwheel','combustor','battery']);
 const mineKinds=new Set(['drill','deepdrill','oilrig','crystaldrill','collector','excavator']);
 const routes=new Set(['belt','filter','hopper','storage','warehouse','pump','pipe','pipeoutlet','pipevalve','watertank']);
 function observe(){if(samples.length&&factory.cycle-samples.at(-1).cycle<20)return;const p=factory.power();samples.push({cycle:factory.cycle,mined:factory.mined,refined:factory.refined,automated:factory.automated,credits:factory.credits,power:p.production,use:p.use});if(samples.length>12)samples.shift()}
 function estimate(key){if(samples.length<2)return 0;const a=samples[0],b=samples.at(-1),period=Math.max(1,b.cycle-a.cycle);return Math.max(0,Math.round((b[key]-a[key])/period*100))}
 function reset(){lastCycle=-1;cached=[];samples=[]}
 function analyse(){
  if(factory.cycle===lastCycle)return cached;lastCycle=factory.cycle;
  const machines=factory.machines,p=factory.power(),issues=[];
  const add=(priority,label,detail,action,m)=>issues.push({priority,label,detail,action,...(m?{location:{x:m.x,y:m.y}}:{})});
  if(!machines.length)add(2,'Your planet is waiting','Build a generator and drill to start producing resources.','Open Build and choose Power or Extraction.');
  if(!p.online&&p.use>0)add(3,'Power grid overloaded','Your grid needs '+Math.max(0,p.use-p.production)+' additional power to operate every machine.','Add power generation or reduce consumption.');
  if(p.production>p.use*2&&p.use>0)add(1,'Unused power capacity','Your generators produce considerably more energy than your factory uses.','Expand production before investing in more generators.');
  for(const m of machines){
   const name=(isOil(m)||isSteam(m)?CATALOG[m.kind]?.title||title(m.kind):title(m.kind))+' ('+m.x+', '+m.y+')',action=m.lastAction||'';
   if(m.kind==='support'&&factory.structuralActive!==false){const info=factory.diagnose(m);if(info.condition!=='Bearing load')add(3,name+' '+info.condition.toLowerCase(),'Load '+(info.supportLoad??0)+' / '+(info.supportRating??0)+' rating.','Restore solid anchors, add nearby support or repair the prop.',m)}
   if(m.pipeBurst)add(3,name+' burst','Stored '+fluidName(m).toLowerCase()+' can leak into the terrain.','Clear the outlet, then inspect and repair the pipe.',m);
   else if(m.pipePressure>=60)add(3,name+' high pressure','Backpressure '+m.pipePressure+'/100.','Open a blocked valve or outlet, add free storage, or pause the supply pump to depressurize.',m);
   if(isPump(m)&&factory.diagnose(m,p).condition==='Pump valve blocked')add(2,name+' valve blocked','The inlet valve is closed or not aligned.','Inspect the inlet valve to open or rotate it, or pause the pump.',m);
   if(isPump(m)&&factory.diagnose(m,p).condition==='Pump fluid mismatch')add(2,name+' fluid mismatch','Nearest inlet belongs to a different fluid network.','Pause the pump and connect matching water, oil or steam equipment; do not bypass the blocked inlet.',m);
   if(m.safetyHold)add(3,name+' safety shutdown','High temperatures have stopped this machine to prevent further damage.','Inspect cooling and nearby heat sources.',m);
   if((m.integrity??100)<40)add(3,name+' critical condition','Integrity '+Math.round(m.integrity)+'%. Failure risk is elevated.','Inspect and repair the machine.',m);
   else if((m.wear||0)>=65)add(2,name+' maintenance due','Wear '+Math.round(m.wear)+'%. Servicing can restore reliability.','Inspect and service the machine.',m);
   if(/needs|blocked|waiting|searching|insufficient/i.test(action)&&DEMAND[m.kind]!==0)add(1,name+' production bottleneck',action+'.','Check nearby raw materials, power and output routes.',m);
  }
  for(const r of (factory.structuralRisks||[]).slice(0,4))issues.push({priority:3,label:'Cave-in risk ('+r.x+', '+r.y+')',detail:'Roof stress '+r.stress+'/255 · Unsupported span '+r.span+' cells.',action:'Build a mine support underneath or leave firm side pillars.',location:{x:r.x,y:r.y},terrain:true});
  if(dynamics.pollutionPeak>170)add(2,'Regional pollution rising','Industrial emissions have reached '+dynamics.pollutionPeak+'.','Reduce dirty machinery and add stabilisers.');
  if(dynamics.heatPeak>190)add(2,'Thermal warning','Peak environmental heat is '+dynamics.heatPeak+'.','Install cooling and avoid concentrating hot machines.');
  const storms=living.summary().filter(r=>r.weather!=='Clear');
  if(storms.length)add(1,'Planetary conditions',storms.map(r=>r.region+': '+r.weather).join(' · '),'Monitor regional machinery and environmental conditions.');
  issues.sort((a,b)=>b.priority-a.priority);
  cached=issues.slice(0,14);return cached;
 }
 function snapshot(){const p=factory.power(),all=factory.machines,working=all.filter(m=>!m.autoHold&&!m.safetyHold&&!m.valveClosed&&!m.pipeBurst&&!m.pumpClosed&&!/needs|blocked|insufficient|shutdown|waiting/i.test(m.lastAction||'')).length;
 const groups=[{name:'Power & utilities',count:0},{name:'Extraction',count:0},{name:'Processing',count:0},{name:'Logistics',count:0},{name:'Support',count:0}];
 for(const m of all){const i=powerKinds.has(m.kind)?0:mineKinds.has(m.kind)?1:(routes.has(m.kind)||isPump(m)||isPipe(m))?3:['surveyor','stabilizer','cooler','support'].includes(m.kind)?4:2;groups[i].count++}
 const efficiency=all.length?Math.round(working/all.length*100):0;
 const powerHeadroom=Math.max(0,p.production-p.use);
 const forecast={ore:estimate('mined'),metal:estimate('refined'),transport:estimate('automated')};
 return{market:factory.marketOverview(),productionPlan:factory.productionAdvice(),machines:all.length,working,efficiency,powerHeadroom,groups,forecast,power:p.production,powerUse:p.use,credits:factory.credits,issues:analyse(),weather:living.summary(),alerts:intelligence.alerts.slice(0,6),history:living.history.slice(0,8)}}
 return{analyse,snapshot,observe,reset,refresh(){lastCycle=-1}};
}

// Operations UI is isolated from the Phaser rendering scene.
import {isPipe,pipeCapacity,isSteam,isPump,isValve,isTank,fluidName} from '../js/pipes.js?v=0510';
import {ROTATABLE_MACHINES} from '../js/factory.js?v=0510';
import {CATALOG} from '../js/catalog.js?v=0510';
const $=id=>document.getElementById(id);
const research={drill:['Extraction',30],refining:['Metallurgy',40],energy:['Generation',45],sifting:['Separation',40],logistics:['Logistics',55],survey:['Geology',60],petro:['Petrochemistry',75],grid:['Power grid',65],stability:['Hazard control',90]};
const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function createOperations(factory,{notice,save,status,focusMachine,focusTerrain,refreshNetworks}){
 let tab='overview',selected=null,lastEconomyRound=-1;
 const tabs=['Overview','Career','Research','Market','Economy','Inspector'];
 const windowSize=30;
 const counters=()=>[factory.mined,factory.refined,factory.automated];
 let samples=[counters()],lastOverviewMarkup='';
 function resetOverview(){samples=[counters()];lastOverviewMarkup='';lastEconomyRound=-1}
 function recordProduction(){
  samples.push(counters());
  if(samples.length>windowSize+1)samples.shift();
 }
 function updateOverview(){
  if(tab!=='overview'||root.hidden||$('gameSheet').hidden||root.closest('[data-section]').hidden)return;
  const power=factory.power();
  const groups=new Map([['Safety shutdown',[]],['Insufficient power',[]],['Output blocked',[]],['Buffer full',[]],['Pump valve blocked',[]],['Pump fluid mismatch',[]],['High pipe pressure',[]],['Pipe burst',[]],['Support overloaded',[]],['Support unanchored',[]],['Support failed',[]]]);
  for(const machine of factory.machines){
   const {condition}=factory.diagnose(machine,power);
   groups.get(condition)?.push(machine);
  }
  const count=[...groups.values()].reduce((sum,machines)=>sum+machines.length,0);
  const totals=samples.at(-1).map((value,i)=>value-samples[0][i]);
  const production='<p class="metricsLine">Production over '+(samples.length-1)+' recent factory cycles</p><div class="inventory">'+['Ore mined','Metal smelted','Transfers'].map((label,i)=>'<span>'+label+' <b>'+totals[i]+'</b></span>').join('')+'</div>';
  const faults=[...groups].filter(([,machines])=>machines.length).map(([name,machines])=>
   '<details class="operation faultGroup" data-fault="'+name+'" open><summary>'+name+' · '+machines.length+'</summary>'+
   machines.map(m=>'<button type="button" data-machine-focus="'+m.x+','+m.y+'">'+esc(CATALOG[m.kind]?.title||m.kind)+' · '+m.x+', '+m.y+'</button>').join('')+'</details>').join('');
  const pipeStats=['Water','Oil','Steam'].map(fluid=>{
   const segments=factory.machines.filter(m=>isPipe(m)&&fluidName(m)===fluid);
   if(!segments.length)return '';
   const tanks=segments.filter(isTank),valves=segments.filter(isValve),oil=fluid==='Oil',steam=fluid==='Steam';
   return '<p class="metricsLine">'+(oil?'Oil pipes: ':steam?'Steam pipes: ':'Pipes: ')+(oil?(factory.oilDelivered??0):steam?(factory.steamDelivered??0):factory.pipeDelivered)+' '+fluid.toLowerCase()+' delivered · '+(oil?(factory.oilBursts??0):steam?(factory.steamBursts??0):factory.pipeBursts)+' bursts'+(tanks.length?' · Tanks '+tanks.reduce((n,m)=>n+(m.pipeWater||0),0)+'/'+tanks.reduce((n,m)=>n+pipeCapacity(m),0)+' stored':'')+(valves.length?' · Valves '+valves.filter(m=>m.valveClosed).length+'/'+valves.length+' closed':'')+'</p>';
  }).join('');
  const risks=(factory.structuralRisks||[]).slice(0,5),roofStats=risks.length?'<details class="operation faultGroup" data-fault="Roof stress" open><summary>Roof stress · '+risks.length+' nearby points</summary>'+risks.map(r=>'<button type="button" data-roof-focus="'+r.x+','+r.y+'">Roof '+r.x+', '+r.y+' · '+r.stress+'/255 stress</button>').join('')+'</details>':'';
  const supportCount=factory.machines.filter(m=>m.kind==='support').length;
  const markup=production+pipeStats+(supportCount?'<p class="metricsLine">Mine supports: '+supportCount+' installed</p>':'')+'<p class="metricsLine">'+(count?count+(count===1?' machine needs attention':' machines need attention'):risks.length?'Roof hazards detected':factory.machines.length?'No urgent bottlenecks':'Build a machine to start tracking bottlenecks')+'</p>'+roofStats+faults;
  if(markup===lastOverviewMarkup)return;
  const sections=new Map(Array.from(root.querySelectorAll('[data-fault]'),el=>[el.dataset.fault,el.open]));
  const focus=document.activeElement?.dataset.machineFocus;
  root.innerHTML=markup;
  lastOverviewMarkup=markup;
  for(const section of root.querySelectorAll('[data-fault]')){
   if(sections.has(section.dataset.fault))section.open=sections.get(section.dataset.fault);
  }
  for(const button of root.querySelectorAll('[data-roof-focus]'))button.onclick=()=>{const [x,y]=button.dataset.roofFocus.split(',').map(Number);focusTerrain?.(x,y)};
  for(const button of root.querySelectorAll('[data-machine-focus]')){
   button.onclick=()=>{
    const [x,y]=button.dataset.machineFocus.split(',').map(Number);
    const machine=factory.machines.find(m=>m.x===x&&m.y===y);
    if(machine)focusMachine(machine);
   };
   if(focus===button.dataset.machineFocus)button.focus({preventScroll:true});
  }
 }
 const root=$('operationsBody');
 const selection=()=>selected&&factory.machines.includes(selected)?selected:null;
 const card=(title,detail,button,action,disabled=false)=>'<div class="operation"><strong>'+esc(title)+'</strong><small>'+esc(detail)+'</small>'+(button?'<button data-act="'+esc(action)+'" '+(disabled?'disabled':'')+'>'+esc(button)+'</button>':'')+'</div>';
 function updateInspector(report){
  if(tab!=='inspector'||root.hidden)return;
  const label=$('machineCondition'),m=selection();
  if(!m){if(label)render();return}
  if(!label)return;
  const info=report||factory.diagnose(m),detail=$('machineReadout');
  const inventory=Object.entries(m.inventory).filter(([,count])=>count>0).map(([key,count])=>key.replaceAll('_',' ')+' '+count).join(', ');
  const parts=['Health '+(m.integrity??100)+'%',info.demand?info.demand+' power required':'No power required'];
  if(m.capacity)parts.push('Buffer '+info.used+'/'+m.capacity+(inventory?' ('+inventory+')':''));
  if(info.pipeCapacity)parts.push(fluidName(m)+' '+info.pipeWater+'/'+info.pipeCapacity+' · Pressure '+info.pipePressure+'/100');
  if(info.valveAxis)parts.push('Valve '+(info.valveClosed?'closed · isolated':'open')+' · '+info.valveAxis);
  const dismantle=root.querySelector('[data-act=pipeDismantle]');if(dismantle)dismantle.disabled=info.pipeWater>0||info.pipePressure>0;
  if(info.supportRating!==undefined)parts.push('Load '+info.supportLoad+' / '+info.supportRating+' rating · Roof '+(info.supportRoof===null?'missing':info.supportRoof)+' · Foundation '+(info.supportFloor===null?'missing':info.supportFloor));
  if(info.route)parts.push(info.route.label+' '+info.route.x+', '+info.route.y);
  if(info.lastAction!==info.condition&&info.lastAction!=='Ready')parts.push('Last cycle: '+info.lastAction);
  if(label.textContent!==info.condition)label.textContent=info.condition;
  const text=parts.join(' · ');
  if(detail.textContent!==text)detail.textContent=text;
 }
 function updateEconomy(){
  if(tab!=='economy'||root.hidden||$('gameSheet').hidden||root.closest('[data-section]').hidden)return;
  if(lastEconomyRound!==factory.economy.round){const scroll=root.closest('.sheetBody'),top=scroll?.scrollTop||0;root.innerHTML=economyBoard();lastEconomyRound=factory.economy.round;root.querySelector('[data-act=refresh]').onclick=render;if(scroll)scroll.scrollTop=top;}
  const timer=root.querySelector('[data-market-timer]');if(timer)timer.textContent='Market round '+factory.economy.round+' · Next update in '+(30-factory.cycle%30)+' factory cycles';
 }
 function economyBoard(){
  const market=factory.marketOverview(),head=market.news[0];
  const quotes=market.quotes.map(q=>'<div class="quoteCard"><b>'+esc(q.title)+'</b><strong>$'+q.price.toFixed(2)+'</strong><small class="'+(q.change<0?'priceDown':q.change>0?'priceUp':'')+'">'+(q.change>0?'+':'')+q.change+'% last round</small></div>').join('');
  const rivals=market.rivals.map((r,i)=>'<div class="rivalRow '+(r.player?'yourFactory':'')+'"><span class="rankNumber">#'+(i+1)+'</span><div><b>'+esc(r.name)+'</b><small>'+esc(r.sector)+' · '+r.lastVolume+' units shipped</small><div class="planProgress"><i style="width:'+r.share+'%"></i></div></div><strong>$'+Math.floor(r.lastRevenue).toLocaleString('en-NZ')+'</strong></div>').join('');
  const news=market.news.map(n=>'<li><b>'+esc(n.title)+'</b><small>Round '+n.round+' · '+esc(n.detail)+'</small></li>').join('');
  return '<div class="economyHero"><span class="eyebrow">INDUSTRIUM NEWS NETWORK</span><h3>'+esc(head?.title||'Markets online')+'</h3><p>'+esc(head?.detail||'Watch prices to plan sales.')+'</p><small data-market-timer>Market round '+market.round+' · Next update in '+market.cyclesLeft+' factory cycles</small></div><h4>Commodity exchange</h4><div class="quoteGrid">'+quotes+'</div><p class="metricsLine">Spot prices reflect actual rival shipments, world demand and your own sales. Fixed supply offers remain unchanged until expiry.</p><h4>Rival businesses</h4><p class="metricsLine">Last completed trading window: gross turnover and shipped units, not total wealth.</p><div class="rivalList">'+rivals+'</div><h4>Market news archive</h4><ul class="newsList">'+news+'</ul><button data-act="refresh" type="button">Refresh economy</button>';
 }
 function supplyBoard(){
  const plan=factory.productionAdvice(),rep=factory.supplyReputation();
  const progress=plan?Math.min(100,Math.floor(plan.available/plan.quantity*100)):0;
  const planMarkup=plan?'<div class="productionPlan"><span class="eyebrow">ACTIVE PRODUCTION TARGET</span><strong>'+esc(plan.quantity+' '+plan.label)+'</strong><div class="planProgress"><i style="width:'+progress+'%"></i></div><p>'+Math.min(plan.available,plan.quantity)+' / '+plan.quantity+' reserved · '+plan.cyclesLeft+' cycles remaining</p><p>'+esc(plan.advice)+'</p><div class="planActions"><button data-act="planAuto">'+(plan.auto?'Auto-delivery ON':'Enable auto-delivery')+'</button><button data-act="planCancel">Cancel target</button></div></div>':'<div class="productionPlan"><strong>Set a production target</strong><p>Choose a contract below. The factory will reserve stock even when auto-sell is on. You can optionally automate delivery.</p></div>';
  const offers=factory.supplyOffers().map(o=>'<div class="operation"><strong>'+esc((o.bulk?'BULK · ':'')+o.quantity+' '+o.label)+'</strong><small>Inventory '+o.available+' · Gross $'+o.gross+' · Spot value $'+Math.floor(factory.spotPrice(o.key)*o.quantity)+' · Closes in '+(o.expires-factory.cycle)+' cycles</small><div class="planActions"><button data-act="supply:'+esc(o.id)+'" '+(o.delivered||o.available<o.quantity?'disabled':'')+'>'+(o.delivered?'Delivered':'Deliver')+'</button><button data-act="plan:'+esc(o.id)+'" '+(o.delivered||plan?'disabled':'')+'>'+(plan?.id===o.id?'Target active':'Set target')+'</button></div></div>').join('');
  const history=factory.supplyHistory.map(h=>'<li>'+esc(h.quantity+' '+h.label)+' · $'+h.net+' net</li>').join('');
  return '<h4>Supply contracts</h4>'+planMarkup+'<div class="supplierRank"><strong>'+esc(rep.tier)+'</strong><span>'+rep.delivered+' delivered · $'+rep.revenue+' gross revenue</span><small>'+(rep.next?rep.next-rep.delivered+' deliveries to next rank':'Highest supplier rank')+' · '+(rep.bulkTier?'Bulk contracts unlocked':'Bulk orders unlock after 3 deliveries, next market round')+' · '+rep.expired+' expired</small></div><button data-act="refresh" type="button">Refresh offers</button>'+offers+'<h4>Delivery history</h4><ul class="coreLog">'+(history||'<li>No deliveries yet.</li>')+'</ul>';
 }
 function render(){
  for(const name of tabs)$('tab'+name).classList.toggle('active',tab===name.toLowerCase());
  if(tab==='overview'){lastOverviewMarkup='';updateOverview();return}
  if(tab==='career'){
   const goals=factory.goals();root.innerHTML='<div class="metricsLine">'+goals.filter(g=>g.claimed).length+' / '+goals.length+' contracts complete · '+factory.rp+' RP</div>'+goals.map(g=>card(g.title,g.detail+' · $'+g.reward+' + '+g.rp+' RP',g.claimed?'Completed':g.done?'Claim reward':'Locked','claim:'+g.id,g.claimed||!g.done)).join('');
  }else if(tab==='research'){
   root.innerHTML='<div class="metricsLine">'+factory.rp+' research points available</div>'+Object.entries(research).map(([key,[title,base]])=>{const lv=factory.up[key]||0,cost=base*(lv+1);return card(title+' · Level '+lv+'/5',lv>=5?'Fully researched':'Next upgrade: '+cost+' RP',lv>=5?'Complete':'Research','research:'+key,lv>=5||factory.rp<cost)}).join('');
  }else if(tab==='market'){
   root.innerHTML='<div class="metricsLine">Live commodity exchange · Debt $'+factory.debt+' · Revenue $'+factory.revenue+'</div><div class="inventory">'+[['Ore',factory.ore],['Metal',factory.metal],['Gold',factory.gold],['Quartz',factory.crystal],['Oil',factory.oil],['Fuel',factory.fuel]].map(([k,v])=>'<span>'+k+': <b>'+v+'</b></span>').join('')+'</div>'+card('Inventory sales','Sell unreserved inventory at the current market price','Sell inventory','sell')+card('Auto-sell',factory.autoSell?'Enabled':'Disabled',factory.autoSell?'Disable':'Enable','auto')+supplyBoard();
  }else if(tab==='economy'){
   root.innerHTML=economyBoard();lastEconomyRound=factory.economy.round;
  }else{
   const m=selection();
   root.innerHTML=m?card((CATALOG[m.kind]?.title||m.kind)+' · '+m.x+','+m.y,'','Repair machine','repair')+
    '<div class="operation"><strong id="machineCondition"></strong><small id="machineReadout"></small></div>'+
    (ROTATABLE_MACHINES.has(m.kind)?card('Orientation',isValve(m)?'Two-port valve: '+((m.dir&1)?'vertical':'horizontal')+' axis; pause pump before rotating':'Turn directional machines clockwise','Rotate','rotate'):'')+
    (isPump(m)?card('Pump isolation',m.pumpClosed?'Pump stopped; line can depressurize.':'Pause pump before building or repairing a pipe network.',m.pumpClosed?'Resume pump':'Pause pump','pumpToggle'):'')+
    (isValve(m)?card(fluidName(m)+' valve',m.valveClosed?'Closed: both sides isolated; stored '+fluidName(m).toLowerCase()+' retained.':'Open: flow and pressure join matching ports.',m.valveClosed?'Open valve':'Close valve','valveToggle'):'')+
    (isTank(m)?card(fluidName(m)+' reservoir','Stores actual '+fluidName(m).toLowerCase()+'. Close downstream valve to fill; open discharge to drain. Full tanks stop relieving pressure.'+(isSteam(m)?' No internal condensation; released steam resumes terrain physics.':''),'',''):'')+
    (isPipe(m)?card('Dismantle '+fluidName(m).toLowerCase()+' segment','Empty and pressure zero only. Pause feeding pump. No refund.','Dismantle','pipeDismantle',m.pipeWater>0||m.pipePressure>0):''):
    card('Inspect a machine','Select Inspect and tap a machine on the map','','');
   updateInspector();
  }
  root.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{
   const [action,...detail]=b.dataset.act.split(':');const key=detail.join(':');let msg='';
   if(action==='refresh'){render();return}
   if(action==='claim')msg=factory.claim(key)||'Not ready';
   if(action==='research'){const level=factory.up[key]||0,base=research[key]?.[1],cost=base*(level+1);if(base&&level<5&&factory.rp>=cost){factory.rp-=cost;factory.up[key]++;msg='Research upgraded: '+research[key][0]}else msg='Not enough RP'}
   if(action==='supply')msg=factory.deliverSupply(key);
   if(action==='plan')msg=factory.planSupply(key);
   if(action==='planCancel')msg=factory.cancelProductionPlan();
   if(action==='planAuto')msg=factory.setPlanAuto(!factory.productionPlan?.auto);
   if(action==='sell')msg='Inventory sold for $'+factory.sell();
   if(action==='auto'){factory.autoSell=!factory.autoSell;msg='Auto-sell '+(factory.autoSell?'on':'off')}
   if(action==='repair')msg=selected?factory.repair(selected):'Select a machine first';
   if(action==='pumpToggle'&&isPump(selection())){selected.pumpClosed=!selected.pumpClosed;msg=selected.pumpClosed?'Pump paused':'Pump resumed'}
   if(action==='valveToggle'&&isValve(selection()))msg=factory.setValve(selected,!selected.valveClosed);
   if(action==='pipeDismantle'&&selection()){msg=factory.dismantlePipe(selected);if(!factory.machines.includes(selected))selected=null}
   if(action==='rotate')msg=factory.rotateMachine(selection())?'Rotated':'Machine cannot rotate';
   if(['valveToggle','pipeDismantle','pumpToggle','rotate','repair'].includes(action))refreshNetworks?.();
   notice(msg);status();render();save();if(action==='plan')root.querySelector('.productionPlan')?.scrollIntoView({block:'start'});
  });
 }
 for(const name of tabs)$('tab'+name).onclick=()=>{tab=name.toLowerCase();render()};
 $('borrow').onclick=()=>{notice(factory.borrow());status();render();save()};
 render();
 return {render,selection,updateInspector,updateOverview,updateEconomy,recordProduction,resetOverview,inspect(m){selected=m;tab='inspector';render()}};
}

// Deterministic local economy. These businesses are fictional and do not own
// or modify the player's world; their shipments create market competition.
export const COMMODITIES = {
 ore:{title:'Ore',base:9,demand:38}, metal:{title:'Metal',base:27,demand:20},
 gold:{title:'Gold',base:85,demand:8}, crystal:{title:'Quartz',base:135,demand:6},
 oil:{title:'Oil',base:8,demand:30}, fuel:{title:'Fuel',base:17,demand:24}
};
const KEYS=Object.keys(COMMODITIES);
const RIVALS=[
 {id:'basalt',name:'Basalt Mining Co.',sector:'Extraction',output:{ore:25,gold:3}},
 {id:'northlight',name:'Northlight Steel',sector:'Metallurgy',output:{metal:14,ore:5}},
 {id:'ember',name:'Ember Energy',sector:'Petroleum',output:{oil:20,fuel:17}},
 {id:'violet',name:'Violet Materials',sector:'Rare materials',output:{crystal:4,gold:2}}
];
const EVENTS=[
 {title:'Infrastructure boom',detail:'Construction firms order extra ore and steel.',demand:{ore:1.35,metal:1.6}},
 {title:'Energy shortage',detail:'Power shortages increase demand for oil and fuel.',demand:{oil:1.55,fuel:1.7}},
 {title:'New crystal deposits',detail:'Rare-material producers report higher output.',supply:{crystal:1.75},demand:{crystal:.9}},
 {title:'Mining expansion',detail:'Basalt producers flood the ore market.',supply:{ore:1.65,gold:1.25}},
 {title:'Electronics orders surge',detail:'Manufacturers increase quartz and gold orders.',demand:{crystal:1.65,gold:1.35}},
 {title:'Refinery maintenance',detail:'Ember Energy cuts petroleum shipments this period.',supply:{oil:.55,fuel:.5}},
 {title:'Construction slowdown',detail:'Demand for processed metal and ore softens.',demand:{metal:.65,ore:.8}},
 {title:'Steady trading',detail:'No major disruption; local supply and demand determine prices.'}
];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const tidy=n=>Math.round(n*100)/100;
const num=(n,fallback=0)=>typeof n==='number'&&Number.isFinite(n)?n:fallback;
const empty=()=>Object.fromEntries(KEYS.map(k=>[k,0]));
const amounts=s=>Object.fromEntries(KEYS.map(k=>[k,Math.max(0,num(s?.[k]))]));
function rng(seed){let state=seed|0;return()=>{state=(state+0x6D2B79F5)|0;let t=Math.imul(state^state>>>15,1|state);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
export class Economy{
 constructor(legacyMultiplier=1){
  const m=clamp(num(legacyMultiplier,1),.70,1.6);
  this.round=0;this.quotes=Object.fromEntries(KEYS.map(k=>[k,m]));this.previous={...this.quotes};
  this.rivals=RIVALS.map(r=>({id:r.id,capacity:1,revenue:0,lastRevenue:0,lastVolume:0}));
  this.playerSupply=empty();this.playerTurnover=0;this.playerLastRevenue=0;this.playerLastVolume=0;
  this.news=[{round:0,title:'Market opens',detail:'Prices begin at the prevailing market rate.'}];
 }
 price(key){return COMMODITIES[key]?tidy(COMMODITIES[key].base*this.quotes[key]):0}
 recordTrade(key,quantity,gross){if(!COMMODITIES[key])return;this.playerSupply[key]+=Math.max(0,num(quantity));this.playerTurnover+=Math.max(0,num(gross))}
 advance(round,seed){
  if(round<=this.round)return null;
  const random=rng((seed|0)^Math.imul(round,0x45d9f3b)),event=EVENTS[Math.floor(random()*EVENTS.length)];
  const totalSupply={...this.playerSupply},shipments=[];
  for(const r of RIVALS){
   const rival=this.rivals.find(v=>v.id===r.id);const goods=empty();
   for(const [key,base] of Object.entries(r.output)){
    // Profitable prices encourage output; disruptions change real simulated shipments.
    goods[key]=Math.max(0,Math.round(base*rival.capacity*clamp(this.quotes[key],.8,1.25)*(event.supply?.[key]??1)*(.85+random()*.3)));
    totalSupply[key]+=goods[key];
   }
   shipments.push({rival,goods});
  }
  this.previous={...this.quotes};
  for(const k of KEYS){
   const demand=COMMODITIES[k].demand*(event.demand?.[k]??1);
   const pressure=(demand-totalSupply[k])/Math.max(1,demand);
   const target=clamp(1+pressure*.48+(random()-.5)*.08,.70,1.6);
   this.quotes[k]=tidy(clamp(this.previous[k]*.35+target*.65,.70,1.6));
  }
  for(const {rival,goods} of shipments){
   rival.lastVolume=Object.values(goods).reduce((n,v)=>n+v,0);
   rival.lastRevenue=Math.floor(KEYS.reduce((n,k)=>n+goods[k]*this.price(k),0));
   rival.revenue+=rival.lastRevenue;
   // Expansion is funded abstractly from trading activity; never charges the player.
   if(rival.lastRevenue>250&&round%3===0)rival.capacity=tidy(Math.min(1.65,rival.capacity+.04));
  }
  this.playerLastVolume=Object.values(this.playerSupply).reduce((n,v)=>n+v,0);
  this.playerLastRevenue=this.playerTurnover;this.playerSupply=empty();this.playerTurnover=0;this.round=round;
  const change=KEYS.map(k=>({key:k,pct:Math.round((this.quotes[k]/this.previous[k]-1)*100)})).sort((a,b)=>Math.abs(b.pct)-Math.abs(a.pct))[0];
  const headline={round,title:event.title,detail:event.detail+' '+COMMODITIES[change.key].title+' '+(change.pct>0?'+':'')+change.pct+'% this round.'};
  this.news.unshift(headline);this.news=this.news.slice(0,8);return headline.title+' · '+COMMODITIES[change.key].title+' '+(change.pct>0?'+':'')+change.pct+'%';
 }
 summary(){
  const quotes=KEYS.map(k=>({key:k,title:COMMODITIES[k].title,price:this.price(k),multiplier:this.quotes[k],change:Math.round((this.quotes[k]/this.previous[k]-1)*100)}));
  const rivals=RIVALS.map(r=>({...this.rivals.find(v=>v.id===r.id),name:r.name,sector:r.sector,player:false}));
  rivals.push({id:'player',name:'Your factory',sector:'Player',lastRevenue:this.playerLastRevenue,lastVolume:this.playerLastVolume,player:true});
  const total=rivals.reduce((n,r)=>n+r.lastRevenue,0);
  return {round:this.round,quotes,rivals:rivals.sort((a,b)=>b.lastRevenue-a.lastRevenue).map(r=>({...r,share:total?Math.round(r.lastRevenue/total*100):0})),news:this.news.slice(),next:30};
 }
 snapshot(){return {round:this.round,quotes:{...this.quotes},previous:{...this.previous},rivals:this.rivals.map(r=>({...r})),playerSupply:{...this.playerSupply},playerTurnover:this.playerTurnover,playerLastRevenue:this.playerLastRevenue,playerLastVolume:this.playerLastVolume,news:this.news.map(n=>({...n}))}}
 restore(s){
  if(!s||typeof s!=='object')return;
  this.round=Math.max(0,Math.floor(num(s.round)));
  for(const k of KEYS){this.quotes[k]=clamp(num(s.quotes?.[k],this.quotes[k]),.70,1.6);this.previous[k]=clamp(num(s.previous?.[k],this.quotes[k]),.70,1.6)}
  for(const rival of this.rivals){const old=Array.isArray(s.rivals)?s.rivals.find(r=>r?.id===rival.id):null;if(old){rival.capacity=clamp(num(old.capacity,1),1,1.65);for(const k of ['revenue','lastRevenue','lastVolume'])rival[k]=Math.max(0,num(old[k]))}}
  this.playerSupply=amounts(s.playerSupply);this.playerTurnover=Math.max(0,num(s.playerTurnover));this.playerLastRevenue=Math.max(0,num(s.playerLastRevenue));this.playerLastVolume=Math.max(0,num(s.playerLastVolume));
  if(Array.isArray(s.news))this.news=s.news.filter(n=>n&&typeof n.title==='string'&&typeof n.detail==='string'&&Number.isFinite(n.round)).slice(0,8);
 }
}

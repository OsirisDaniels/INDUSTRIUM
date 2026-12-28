// Opt-in bounded CPU/frame recording. No saves, network calls or persistent settings.
const LABELS=['Terrain physics','Environmental physics','Hybrid physics','Structural physics','Factory + CORE','Render preparation','Other update work'];
const LIMIT=1800, DURATION=10000;
export function createProfiler(clock=()=>performance.now()){
 let recording=false,started=0,frames=[],costs={},previous=null;
 const reset=()=>{frames=[];costs=Object.fromEntries(LABELS.map(k=>[k,0]));previous=null};reset();
 function start(){reset();started=clock();recording=true}
 function add(label,ms){if(recording&&Object.hasOwn(costs,label)&&Number.isFinite(ms)&&ms>=0)costs[label]+=ms}
 function frame(now,work,measured){
  if(!recording)return false;
  if(previous!==null&&now>previous)frames.push(now-previous);
  previous=now;add('Other update work',Math.max(0,work-measured));
  if(now-started>=DURATION||frames.length>=LIMIT){recording=false;return true}return false;
 }
 function stop(){recording=false}
 function result(){
  const sorted=frames.slice().sort((a,b)=>a-b),sum=frames.reduce((a,b)=>a+b,0),total=Object.values(costs).reduce((a,b)=>a+b,0);
  const pct=n=>total?Math.round(100*n/total):0;
  return {frames:frames.length,fps:sum?Math.round(1000*frames.length/sum*10)/10:0,p95:sorted.length?Math.round(sorted[Math.ceil(.95*sorted.length)-1]*10)/10:0,over33:frames.filter(n=>n>33.34).length,stages:Object.entries(costs).sort((a,b)=>b[1]-a[1]).map(([label,ms])=>({label,ms:Math.round(ms*10)/10,share:pct(ms)}))};
 }
 return {start,add,frame,stop,result,get active(){return recording}};
}

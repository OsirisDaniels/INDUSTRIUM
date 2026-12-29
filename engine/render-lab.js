import {matchRenderSamples,renderReport} from './render-lab-runtime.js?v=0600';
const $=id=>document.getElementById(id),run=$('run'),stress=$('stressRun'),cancel=$('cancel'),copy=$('copy'),status=$('status'),report=$('report'),overlay=$('runOverlay'),runStatus=$('runStatus'),quick=$('quickReport');
let controller=null,seq=0;
const defaultJobs=[['quiet','standard',1,120],['quiet','worker',1,120],['busy','worker',1,120],['busy','standard',1,120]];
const stressJobs=[['stress','standard',1,240],['stress','worker',1,240],['stress','worker',2,240],['stress','standard',2,240]];
const group=(load,round)=>load==='stress'?load+'-'+round:load;
function description(load,mode,round){return load+' '+mode+(load==='stress'?' · round '+round:'')}
function sample(load,mode,round,ticks,index,signal){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error('Cancelled'));return}
  const token='sample-'+Date.now()+'-'+(++seq);
  const frame=document.createElement('iframe');frame.id='sampleFrame';frame.title='Disposable '+description(load,mode,round)+' rendered factory';frame.tabIndex=-1;frame.inert=true;
  const url=new URL('./index.html',location.href);url.search=new URLSearchParams({renderLab:'1',load,mode,round:String(round),token}).toString();
  let done=false;
  const timeout=setTimeout(()=>finish(Error('Sample timed out; keep this tab visible and try again')),load==='stress'?90000:24000);
  function finish(error,value){if(done)return;done=true;clearTimeout(timeout);window.removeEventListener('message',onMessage);signal.removeEventListener('abort',abort);frame.remove();if(error)reject(error);else resolve(value)}
  function abort(){finish(Error('Cancelled'))}
  function onMessage(e){
   if(e.source!==frame.contentWindow||e.origin!==location.origin||e.data?.kind!=='industrium-render-lab'||e.data.token!==token)return;
   const d=e.data;
   if(d.type==='ready')runStatus.textContent=(index+1)+'/4 · '+description(load,mode,round)+' · warming renderer';
   else if(d.type==='progress')runStatus.textContent=(index+1)+'/4 · '+description(load,mode,round)+' · '+d.ticks+'/'+ticks+' ticks';
   else if(d.type==='error'){finish(Error(d.message||'Child render startup failed'))}
   else if(d.type==='complete'){
    if(d.metrics?.load!==load||d.metrics?.mode!==mode||d.metrics?.ticks!==ticks||(load==='stress'&&d.metrics?.round!==round)||typeof d.state!=='string'){finish(Error('Invalid sample report'));return}
    finish(null,{metrics:d.metrics,state:d.state});
   }
  }
  window.addEventListener('message',onMessage);signal.addEventListener('abort',abort,{once:true});runStatus.textContent=(index+1)+'/4 · loading '+description(load,mode,round);frame.src=url.href;document.body.append(frame)
 })
}
function showQuick(samples,pairs){
 quick.replaceChildren();quick.hidden=!samples.length;
 for(const {metrics:m} of samples){
  const card=document.createElement('article');card.className='sampleCard';const title=document.createElement('strong');title.textContent=description(m.load,m.mode,m.round||1)+' · '+m.machines+' machines';
  const primary=document.createElement('span');primary.textContent=m.fps+' FPS · '+m.ticksPerSecond+' ticks/s · p95 '+m.p95+' ms'+(Number.isFinite(m.p99)?' · p99 '+m.p99+' ms':'');
  const secondary=document.createElement('span');secondary.textContent='CPU '+m.workPerFrame+' ms/frame · '+m.stale+' stale · '+m.fallbacks+' fallbacks';card.append(title,primary,secondary);
  const p=pairs[group(m.load,m.round||1)];if(p){const match=document.createElement('span');match.className='match';match.textContent=p.comparable&&p.rendered&&p.exact&&p.workerComplete?'Pair: exact state PASS':'Pair: check comparison';card.append(match)}
  quick.append(card);
 }
}
async function start(jobs){
 if(controller)return;const c=new AbortController();controller=c;run.disabled=stress.disabled=true;copy.disabled=true;report.value='Running isolated renderer samples…';quick.hidden=true;quick.replaceChildren();document.body.classList.add('running');overlay.hidden=false;
 const samples=[],pairs={};
 try{
  for(let i=0;i<jobs.length;i++){
   const [load,mode,round,ticks]=jobs[i],s=await sample(load,mode,round,ticks,i,c.signal);samples.push(s);
   const id=group(load,round),pair=samples.filter(x=>group(x.metrics.load,x.metrics.round||1)===id);
   if(pair.length===2){pairs[id]=matchRenderSamples(pair[0],pair[1]);for(const x of pair)x.state=''}
  }
  report.value=renderReport(samples,pairs);showQuick(samples,pairs);copy.disabled=false;
  const good=Object.keys(pairs).length===2&&Object.values(pairs).every(p=>p.comparable&&p.rendered&&p.exact&&p.workerComplete);
  status.textContent=good?'Complete · matched conditions, real rendering and exact state PASS':'Complete · check failed comparisons; keep worker off';
 }catch(e){report.value=samples.length?renderReport(samples,pairs)+'\n\nStopped: '+e.message:(c.signal.aborted?'Cancelled. Disposable frame removed.':'Stopped: '+e.message);showQuick(samples,pairs);status.textContent=c.signal.aborted?'Cancelled · no real save changed':'Diagnostic stopped';copy.disabled=false}
 finally{controller=null;run.disabled=stress.disabled=false;overlay.hidden=true;document.body.classList.remove('running')}
}
run.onclick=()=>start(defaultJobs);stress.onclick=()=>start(stressJobs);cancel.onclick=()=>controller?.abort();
copy.onclick=async()=>{try{await navigator.clipboard.writeText(report.value);status.textContent='Report copied'}catch(e){report.focus();report.select();status.textContent='Select and copy the report'}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)controller?.abort()});
window.addEventListener('resize',()=>controller?.abort());
window.addEventListener('pagehide',()=>controller?.abort());
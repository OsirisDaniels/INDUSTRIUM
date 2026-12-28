import {matchRenderSamples,renderReport} from './render-lab-runtime.js?v=0470';
const $=id=>document.getElementById(id),run=$('run'),cancel=$('cancel'),copy=$('copy'),status=$('status'),report=$('report'),overlay=$('runOverlay'),runStatus=$('runStatus');
let controller=null,seq=0;
const jobs=[['quiet','standard'],['quiet','worker'],['busy','worker'],['busy','standard']];
function sample(load,mode,index,signal){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error('Cancelled'));return}
  const token='sample-'+Date.now()+'-'+(++seq);
  const frame=document.createElement('iframe');frame.id='sampleFrame';frame.title='Disposable '+load+' '+mode+' rendered factory';frame.tabIndex=-1;frame.inert=true;
  const url=new URL('./index.html',location.href);url.search=new URLSearchParams({renderLab:'1',load,mode,token}).toString();
  let done=false;
  const timeout=setTimeout(()=>finish(Error('Sample timed out; keep this tab visible and try again')),24000);
  function finish(error,value){if(done)return;done=true;clearTimeout(timeout);window.removeEventListener('message',onMessage);signal.removeEventListener('abort',abort);frame.remove();if(error)reject(error);else resolve(value)}
  function abort(){finish(Error('Cancelled'))}
  function onMessage(e){
   if(e.source!==frame.contentWindow||e.origin!==location.origin||e.data?.kind!=='industrium-render-lab'||e.data.token!==token)return;
   const d=e.data;
   if(d.type==='ready')runStatus.textContent=(index+1)+'/4 · '+load+' '+mode+' · warming renderer';
   else if(d.type==='progress')runStatus.textContent=(index+1)+'/4 · '+load+' '+mode+' · '+d.ticks+'/120 ticks';
   else if(d.type==='error'){finish(Error(d.message||'Child render startup failed'))}
   else if(d.type==='complete'){
    if(d.metrics?.load!==load||d.metrics?.mode!==mode||d.metrics?.ticks!==120||typeof d.state!=='string'){finish(Error('Invalid sample report'));return}
    finish(null,{metrics:d.metrics,state:d.state});
   }
  }
  window.addEventListener('message',onMessage);signal.addEventListener('abort',abort,{once:true});runStatus.textContent=(index+1)+'/4 · loading '+load+' '+mode;frame.src=url.href;document.body.append(frame)
 })
}
async function start(){
 if(controller)return;const c=new AbortController();controller=c;run.disabled=true;copy.disabled=true;report.value='Running isolated renderer samples…';document.body.classList.add('running');overlay.hidden=false;
 const samples=[],pairs={};
 try{
  for(let i=0;i<jobs.length;i++){
   const [load,mode]=jobs[i],s=await sample(load,mode,i,c.signal);samples.push(s);
   const pair=samples.filter(x=>x.metrics.load===load);
   if(pair.length===2){pairs[load]=matchRenderSamples(pair[0],pair[1]);for(const x of pair)x.state=''}
  }
  report.value=renderReport(samples,pairs);copy.disabled=false;
  const good=Object.values(pairs).every(p=>p.comparable&&p.rendered&&p.exact&&p.workerComplete);
  status.textContent=good?'Complete · matched conditions, real rendering and exact state PASS':'Complete · check failed comparisons; keep worker off';
 }catch(e){report.value=samples.length?renderReport(samples,pairs)+'\n\nStopped: '+e.message:(c.signal.aborted?'Cancelled. Disposable frame removed.':'Stopped: '+e.message);status.textContent=c.signal.aborted?'Cancelled · no real save changed':'Diagnostic stopped';copy.disabled=false}
 finally{controller=null;run.disabled=false;overlay.hidden=true;document.body.classList.remove('running')}
}
run.onclick=start;cancel.onclick=()=>controller?.abort();
copy.onclick=async()=>{try{await navigator.clipboard.writeText(report.value);status.textContent='Report copied'}catch(e){report.focus();report.select();status.textContent='Select and copy the report'}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)controller?.abort()});
window.addEventListener('resize',()=>controller?.abort());
window.addEventListener('pagehide',()=>controller?.abort());

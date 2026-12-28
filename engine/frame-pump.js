// A driver may react to a validated worker reply between animation frames, but
// only inside the CURRENT frame's already-granted commit, CPU and wall budget.
// No timers, recursive work or accumulator credit are manufactured here.
export function createFramePump({advance,finish,allowed=()=>true,clock=()=>performance.now(),onWork=()=>{}}){
 let active=false,running=false,allowWake=false,epoch=0,start=0,used=0,cpu=0,maxSteps=0,cpuMs=0,wallMs=0;
 const stats={frames:0,commits:0,wakeCommits:0,wakeDrains:0,rejectedWakes:0,cpuDeferrals:0,wallDeferrals:0,maxCommitsPerFrame:0,multiCommitFrames:0,mainThreadCpuMs:0};
 function invalidate(){active=false;epoch++}
 function drain(reason){
  if(!active||running||!allowed()){if(reason==='wake')stats.rejectedWakes++;return 0}
  if(reason==='wake'&&!allowWake){stats.rejectedWakes++;return 0}
  let n=0;const generation=epoch;running=true;
  if(reason==='wake')stats.wakeDrains++;
  try{
   // Each iteration either commits exactly one tick or dispatches/waits once.
   while(active&&epoch===generation&&used<maxSteps&&allowed()){
    if(cpu>=cpuMs){stats.cpuDeferrals++;break}
    if(clock()-start>=wallMs){stats.wallDeferrals++;break}
    const t=clock();let outcome;
    try{
     outcome=advance(reason);
     if(outcome==='waiting')break;
     if(outcome!=='worker'&&outcome!=='sync')throw Error('Invalid terrain outcome');
     // No further request or state check can intervene between this commit and downstream work.
     used++;n++;stats.commits++;if(reason==='wake')stats.wakeCommits++;
     if(used===2)stats.multiCommitFrames++;
     stats.maxCommitsPerFrame=Math.max(stats.maxCommitsPerFrame,used);
     finish(outcome,reason);
    }finally{const ms=Math.max(0,clock()-t);cpu+=ms;stats.mainThreadCpuMs+=ms;onWork({reason,ms,outcome})}
   }
  }finally{running=false}
  return n
 }
 function beginFrame({steps=2,budget=10,wall=14,wake=true}={}){
  // The browser owns frame boundaries. Do not grant extra credits from worker messages.
  epoch++;active=true;allowWake=!!wake;used=0;cpu=0;start=clock();
  maxSteps=Math.max(0,Math.min(2,Math.floor(Number(steps)||0)));
  cpuMs=Math.max(0,Math.min(12,Number(budget)||0));wallMs=Math.max(0,Math.min(16,Number(wall)||0));stats.frames++;
  return drain('frame')
 }
 function wake(){return drain('wake')}
 return {beginFrame,wake,invalidate,get stats(){return {...stats}}}
}

// Wall-time credit belongs to individual canonical commits, not grouped
// fast-forward batches. Never debit until terrain actually commits; preserve
// the unspent credit when the current frame's CPU budget is exhausted.
export const STABLE_STEP_MS=48,MAX_FRAME_CREDIT_MS=100,MAX_BACKLOG_MS=200,MAX_TICKS_PER_FRAME=8;
export const tickPeriod=(step,speed)=>step/speed;
export function addFrameCredit(credit,delta){
 return Math.min(MAX_BACKLOG_MS,Math.max(0,Number(credit)||0)+Math.min(MAX_FRAME_CREDIT_MS,Math.max(0,Number(delta)||0)));
}
export function drainPacedTicks({credit,step,speed=1,steps=2,budget=12,clock=()=>performance.now(),startedAt=clock(),allowed=()=>true,advance,finish}){
 const period=tickPeriod(step,speed),cap=Math.max(0,Math.min(MAX_TICKS_PER_FRAME,Math.floor(steps*speed)));
 if(!Number.isFinite(period)||period<=0||!Number.isFinite(credit)||credit<0)throw Error('Invalid simulation clock');
 let commits=0,waiting=false;
 while(credit>=period&&commits<cap&&clock()-startedAt<budget&&allowed()){
  const outcome=advance();
  if(outcome==='waiting'){waiting=true;break}
  if(outcome!=='sync'&&outcome!=='worker')throw Error('Invalid terrain outcome');
  credit-=period;commits++;finish(outcome);
 }
 return {credit,commits,waiting,period}
}

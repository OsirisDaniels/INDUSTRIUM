import {cameraView} from './motion.js?v=0480';
import {isSupport,supportGeometry} from '../js/supports.js?v=0420';
import {isPipe,isOil,isSteam,sameFluid,isPump,isValve,isTank,isOutlet,hydraulicKind,pipeTopology,pipeInlet,pipeOutlet,pipeCapacity,isClosedValve,pipeAcceptsPump} from '../js/pipes.js?v=0510';
// INDUSTRIUM Alpha 0.15: deterministic hybrid pixel-terrain and vector-machine art.
import {W,H,T,COLORS,REGIONS} from '../js/world.js?v=080-frontiers-final';
import {COLORS as MACHINE_COLOURS,DEMAND,ROTATABLE_MACHINES} from '../js/factory.js?v=0510';
const hash=(x,y,seed=0)=>{let n=Math.imul(x+seed,374761393)+Math.imul(y+seed*3,668265263);n=Math.imul(n^(n>>>13),1274126177);return(n^(n>>>16))>>>0};
const clamp=v=>Math.max(0,Math.min(255,v|0));
const WATER=1,GAS=2,MINERALS=4,ROCKY=8;
const materialFlags=new Uint8Array(256);
for(const [mask,types] of [[WATER,[T.WATER,T.OIL,T.LAVA,T.ACID]],[GAS,[T.STEAM,T.VAPOUR,T.FIRE]],[MINERALS,[T.ORE,T.GOLD,T.CRYSTAL,T.METAL,T.FUEL,T.ARTIFACT]],[ROCKY,[T.STONE,T.BASALT,T.OBSIDIAN,T.SANDSOIL,T.GLASS]]])for(const t of types)materialFlags[t]|=mask;
// Cache the painted terrain and update only tiles that actually changed.
const pixelBuffers=new WeakMap();
// The refraction mask must match the exact visually painted grid, not a newer simulation tick.
export const paintedTerrainGrid=texture=>pixelBuffers.get(texture)?.previous||null;
export function paintTerrain(texture,world,now=0,quality=true){
 if(!texture)return false;
 const ctx=texture.getContext(),g=world.grid,N=W*H;
 let state=pixelBuffers.get(texture);
 if(!state){const previous=new Uint8Array(N);state={pixels:ctx.createImageData(W,H),previous,words:new Uint32Array(previous.buffer),marks:new Uint32Array(N),changed:new Uint16Array(N),epoch:0,seed:null,quality:null};pixelBuffers.set(texture,state)}
 const data=state.pixels.data,seed=world.seed|0,full=state.seed!==seed||state.quality!==quality;
 state.seed=seed;state.quality=quality;
 const paintCell=i=>{
  const x=i%W,y=(i/W)|0,t=g[i],j=i*4;
  if(t===T.AIR){const depth=y/H,sky=hash(x>>4,y>>4,seed)%9;
   data[j]=clamp(9+depth*4+sky*.2);data[j+1]=clamp(20+depth*8+sky*.45);data[j+2]=clamp(30+depth*13+sky*.6);data[j+3]=255;return}
  const c=COLORS[t]||COLORS[0],h=hash(x,y,seed),grain=h%19-9,flags=materialFlags[t];
  let shade=grain*(quality?.68:.38),glow=0;
  if(flags&ROCKY){shade+=(x+y*3)%7===0?12:0;if(x>0&&g[i-1]!==t)shade-=15;if(y>0&&g[i-W]!==t)shade+=18}
  if(flags&MINERALS){glow=h%13===0?38:0;if(y>0&&g[i-W]!==t)glow+=18}
  if(flags&WATER){shade+=(h%11-5)*.9;if(y>0&&g[i-W]!==t){shade+=26;glow+=t===T.LAVA?26:8}}
  if(flags&GAS)shade+=(h%19-9)*1.2;
  if(t===T.SAND||t===T.SNOW||t===T.SILT)shade+=h%7===0?13:0;
  data[j]=clamp(c[0]+shade+glow);data[j+1]=clamp(c[1]+shade*.85+glow*.6);data[j+2]=clamp(c[2]+shade*.7+glow*(t===T.CRYSTAL?1:.35));data[j+3]=255;
 };
 if(full){state.previous.set(g);for(let i=0;i<N;i++)paintCell(i)}
 else{
  const changed=state.changed,marks=state.marks,previous=state.previous;let count=0;
  if(state.epoch===0xffffffff){marks.fill(0);state.epoch=0}
  const epoch=++state.epoch;
  const mark=i=>{if(marks[i]===epoch)return;marks[i]=epoch;changed[count++]=i};
  const compare=i=>{if(previous[i]===g[i])return;previous[i]=g[i];mark(i);
   // Pixel shading reads only its left/top neighbors: only a rock to
   // the right or a shaded material below can change when this byte changes.
   if(i%W<W-1&&(materialFlags[g[i+1]]&ROCKY))mark(i+1);
   if(i<N-W&&(materialFlags[g[i+W]]&(ROCKY|MINERALS|WATER)))mark(i+W)
  };
  // Never borrow live terrain as the painted snapshot. Read exact words
  // for a fast equality check, then inspect every byte of unequal words.
  // Misaligned/replaced compatibility buffers keep the ordinary byte path.
  if(g instanceof Uint8Array&&g.length===N&&g.byteOffset%4===0){
   const words=new Uint32Array(g.buffer,g.byteOffset,N/4),previousWords=state.words;
   for(let w=0;w<words.length;w++)if(words[w]!==previousWords[w]){const i=w*4;compare(i);compare(i+1);compare(i+2);compare(i+3)}
  }else for(let i=0;i<N;i++)compare(i);
  if(!count){world.dirty=false;return false}
  for(let i=0;i<count;i++)paintCell(changed[i]);
 }
 ctx.putImageData(state.pixels,0,0);texture.refresh();world.dirty=false;return true;
}
const palettes={
 generator:['#1b4e48','#64d8ae','#c1ffde'],solar:['#193c64','#69bde7','#d4f4ff'],wind:['#255047','#8bdfc0','#f2fff7'],waterwheel:['#1c5261','#6dc4e7','#d2f9ff'],battery:['#42542d','#a9d573','#e6f9bb'],
 drill:['#694b2b','#e9a95e','#ffe3a0'],deepdrill:['#664024','#f2a05c','#ffce86'],crystaldrill:['#4a3972','#a791ef','#e4d4ff'],excavator:['#654528','#e5aa63','#ffe0a0'],oilrig:['#2a3b65','#6f91d0','#d6e3ff'],
 furnace:['#653329','#eb8268','#ffcf8e'],kiln:['#6d3428','#dc7259','#ffd7a2'],combustor:['#6d4225','#ef9e55','#ffe0a0'],refinery:['#59343a','#e78e8b','#ffd4d0'],distiller:['#4d3861','#bd93d4','#ead8f8'],crusher:['#644a29','#d5ae6d','#fff0bc'],
 belt:['#5b5130','#d6b95e','#fff3b6'],hopper:['#3e5855','#8bbfb7','#d5f4ed'],storage:['#513f62','#bfa0da','#f3e2ff'],warehouse:['#4e3f62','#a995d7','#e6dafa'],pump:['#254c69','#58b2df','#c9edff'],oilpump:['#4f3924','#d7a349','#ffdb90'],steampump:['#483e68','#bea9ef','#f6edff'],filter:['#285a46','#78c9a1','#d9f9e8'],
 mixer:['#365c5b','#79beb7','#d4f7f2'],sifter:['#5b4c2e','#d5ae70','#fce7b4'],press:['#574166','#c99dd7','#f5ddff'],cooler:['#285467','#8ccde6','#e6f9ff'],condenser:['#235a63','#7ed8db','#d7fcff'],
 collector:['#3f406a','#a7a6f1','#eeeaff'],stabilizer:['#3d594d','#9ed7b6','#effff5'],surveyor:['#635329','#e9c76d','#fff0b8']
};
const mining=new Set(['drill','deepdrill','crystaldrill','excavator','oilrig']);
const thermal=new Set(['furnace','kiln','combustor','refinery','distiller']);
const logistics=new Set(['belt','hopper','filter','storage','warehouse','collector']);
const power=new Set(['generator','solar','wind','waterwheel','battery']);
const pipes=new Set(['pump','oilpump','steampump','condenser','cooler','mixer','distiller']);
const hex=s=>Number.parseInt(s.slice(1),16);
export function drawMachines(g,factory,time=0,view=null,quality='Balanced'){
 if(!g)return;g.clear();
 const powerState=factory.power(),powered=powerState.production>=powerState.use;
 const simple=quality==='Fast'||quality==='Ultra';
 for(const m of factory.machines){
  if(view&&(m.x<view.left-5||m.x>view.right+5||m.y<view.top-5||m.y>view.bottom+5))continue;
  const x=m.x*4,y=m.y*4,kind=m.kind,p=palettes[kind]||['#34434f',MACHINE_COLOURS[kind]||'#8ab5c7','#ecffff'];
  const dark=hex(p[0]),main=hex(p[1]),light=hex(p[2]),phase=time*.004+m.x*.31;
  if(isSupport(m)){g.fillStyle((m.integrity??100)<=15?0xff766e:0xbebca8,1);g.fillRect(x-7,y-5,14,10);g.lineStyle(1,0xe4e7df,.9);g.strokeRect(x-7,y-5,14,10);continue}
  if(isPipe(m)){
   const oil=isOil(m),steam=isSteam(m),liquid=oil?0xd6ab55:steam?0xd5c4fa:0x64ccec,color=m.pipeBurst?0xff7967:m.pipePressure>=60?0xffc275:m.pipeWater?liquid:oil?0x776041:steam?0x82749b:0x4a6373;
   if(isTank(m)){g.fillStyle(oil?0x573c22:steam?0x473c65:0x294653,1);g.fillRoundedRect(x-10,y-13,20,26,4);g.lineStyle(2,color,.95);g.strokeRoundedRect(x-10,y-13,20,26,4);const fill=20*(m.pipeWater||0)/pipeCapacity(m);g.fillStyle(liquid,.95);if(fill>0)g.fillRect(x-7,y+10-fill,14,fill);g.lineStyle(1,0xc7e5e4,.9);g.lineBetween(x-7,y-9,x-7,y+10)}
   else if(isValve(m)){const dx=(m.dir&1)?0:1,dy=(m.dir&1)?1:0;g.lineStyle(6,color,1);g.lineBetween(x-dx*12,y-dy*12,x+dx*12,y+dy*12);g.fillStyle(oil?0x574128:steam?0x4e426b:0x263d49,1);g.fillRoundedRect(x-7,y-7,14,14,2);g.lineStyle(3,m.valveClosed?0xffbf73:0x8be2ba,1);g.lineBetween(x-(m.valveClosed?dy:dx)*9,y-(m.valveClosed?dx:dy)*9,x+(m.valveClosed?dy:dx)*9,y+(m.valveClosed?dx:dy)*9)}
   else{g.fillStyle(color,1);g.fillCircle(x,y,hydraulicKind(m)==='pipe'?7:10);g.lineStyle(1,0xd7e8ee,.9);g.strokeCircle(x,y,hydraulicKind(m)==='pipe'?7:10)}continue}
  const active=!m.safetyHold&&!m.autoHold&&!m.pumpClosed&&((DEMAND[kind]||0)===0||powered),health=m.integrity??100;
  g.fillStyle(0x020b12,.58);g.fillRoundedRect(x-13,y-10,28,27,4);
  g.fillStyle(0x081b27,1);g.fillRoundedRect(x-14,y-14,28,28,4);
  g.lineStyle(1,0x4d6874,.95);g.strokeRoundedRect(x-13,y-13,26,26,4);
  g.fillStyle(dark,1);g.fillRoundedRect(x-11,y-11,22,22,3);
  g.fillStyle(main,.94);g.fillRect(x-9,y-9,18,3);
  g.fillStyle(0x0b1a25,.9);g.fillRect(x-8,y+7,16,3);
  g.fillStyle(0xffffff,.12);g.fillRect(x-10,y-10,3,16);
  if(mining.has(kind)){
   g.fillStyle(light,.95);g.fillTriangle(x,y-9,x-5,y+3,x+5,y+3);
   g.fillStyle(0x162b35,1);g.fillRect(x-3,y-2,6,9);
   g.fillStyle(main,1);g.fillRect(x-7,y+6,14,3);
   if(active){g.lineStyle(2,light,.85);g.lineBetween(x-7,y+9,x-7+((time/95|0)%14),y+9)}
  }else if(thermal.has(kind)){
   g.fillStyle(0x0d1a22,1);g.fillRoundedRect(x-7,y-5,14,12,2);
   const pulse=active?(Math.sin(phase)+1)*.5:0;
   g.fillStyle(0xffa95e,.3+pulse*.65);g.fillRect(x-5,y-3,10,8);
   g.fillStyle(0xffe3a4,.45+pulse*.5);g.fillTriangle(x-3,y+5,x,y-4,x+3,y+5);
   g.fillStyle(light,.85);g.fillRect(x+4,y-10,4,5);
  }else if(logistics.has(kind)){
   if(kind==='belt'||kind==='filter'){
    g.fillStyle(0x0d2832,1);g.fillRect(x-10,y-4,20,9);
    g.lineStyle(2,main,1);g.lineBetween(x-8,y-5,x+8,y-5);g.lineBetween(x-8,y+5,x+8,y+5);
    const moving=active?((time/120|0)%6):0;for(let j=-1;j<2;j++){g.fillStyle(light,.85);g.fillRect(x-8+j*7+moving,y-1,3,3)}
   }else{
    g.fillStyle(0x0d2632,1);g.fillRoundedRect(x-7,y-6,14,13,2);
    g.fillStyle(main,1);g.fillRect(x-6,y-6,12,3);g.fillRect(x-5,y+4,10,2);
    g.fillStyle(light,.8);g.fillRect(x-4,y-1,8,2);
   }
  }else if(power.has(kind)){
   g.lineStyle(2,light,.95);g.strokeCircle(x,y,7);
   const a=phase*(active?1:0),xx=Math.cos(a)*5,yy=Math.sin(a)*5;
   g.lineBetween(x-xx,y-yy,x+xx,y+yy);g.lineBetween(x-yy,y+xx,x+yy,y-xx);
   g.fillStyle(main,1);g.fillCircle(x,y,3);
  }else if(pipes.has(kind)){
   g.lineStyle(4,light,.8);g.lineBetween(x-9,y+4,x+8,y+4);g.lineBetween(x+4,y+4,x+4,y-7);
   g.fillStyle(dark,1);g.fillCircle(x,y,6);g.lineStyle(2,main,1);g.strokeCircle(x,y,6);
   g.fillStyle(light,1);g.fillCircle(x,y,2);
  }else{
   g.fillStyle(0x112e38,1);g.fillRect(x-6,y-6,12,12);g.lineStyle(2,light,.8);g.strokeRect(x-6,y-6,12,12);
   g.fillStyle(main,.9);g.fillRect(x-3,y-3,6,6);
  }
  if(['belt','filter','hopper','pump','oilpump','steampump','mixer','excavator','oilrig','distiller','condenser'].includes(kind)){
   const dir=(m.dir||0)&3,dx=[1,0,-1,0][dir],dy=[0,1,0,-1][dir];
   g.fillStyle(0x0b2028,.95);g.fillTriangle(x+dx*11,y+dy*11,x+dx*5-dy*3,y+dy*5+dx*3,x+dx*5+dy*3,y+dy*5-dx*3);
  }
  g.fillStyle(health<35?0xff6b66:active?0x7ef4c7:0xffcf74,1);g.fillCircle(x+9,y-9,2.4);
  if(health<40){g.lineStyle(1.5,0xff7b72,.95);g.strokeRoundedRect(x-14,y-14,28,28,4)}
  if(!simple&&active){
   if(mining.has(kind)){const bob=Math.sin(time*.012+m.x)*3;g.lineStyle(1.5,0xffd08c,.75);g.lineBetween(x-6,y+12,x-6+bob,y+15)}
   if(pipes.has(kind)){const flow=(time/160|0)%12;g.fillStyle(isOil(m)?0xffd580:isSteam(m)?0xf4edff:0xa7f4f0,.8);g.fillCircle(x-6+flow,y+4,1.4)}
   if(thermal.has(kind)){const flicker=Math.sin(time*.01+m.y)*2;g.fillStyle(0xffc075,.45);g.fillCircle(x+5,y-14+flicker,2)}
   if(kind==='battery'){g.fillStyle(0xafffd2,.65);g.fillRect(x-7,y+11,Math.max(1,14*((Math.sin(time*.001+m.x)+1)/2)),2)}
  }
 }
}
// Render-only cache: validate the complete relevant layout before reusing geometry.
// Live pressure, buffer, burst and valve state remain on original machine objects.
export function buildPipeRenderTopology(machines){
 const {nodes,neighbors}=pipeTopology(machines),pumps=[];
 if(nodes.length)for(const p of machines)if(isPump(p)){const inlet=pipeInlet(p,nodes);if(inlet)pumps.push([p,inlet])}
 return {nodes,neighbors,pumps}
}
export function createPipeRenderTopologyCache(){
 let layout=null,records=[],graph=null,hits=0,misses=0;
 function get(machines){
  let same=layout===machines&&records.length===machines.length;
  if(same)for(let i=0;i<machines.length;i++){const m=machines[i],r=records[i];if(m!==r.m||m.kind!==r.kind||m.x!==r.x||m.y!==r.y||m.dir!==r.dir){same=false;break}}
  if(same){hits++;return graph}
  misses++;layout=machines;records=machines.map(m=>({m,kind:m.kind,x:m.x,y:m.y,dir:m.dir}));graph=buildPipeRenderTopology(machines);return graph
 }
 return {get,get stats(){return {hits,misses}}}
}
const pipeRenderCaches=new WeakMap();
export function pipeRenderCacheStats(factory){return pipeRenderCaches.get(factory)?.stats||{hits:0,misses:0}}
export function drawPipeLinks(g,factory,camera){
 if(!g)return;g.clear();let cache=pipeRenderCaches.get(factory);if(!cache){cache=createPipeRenderTopologyCache();pipeRenderCaches.set(factory,cache)}const {nodes,neighbors,pumps}=cache.get(factory.machines);if(!nodes.length)return;
 const view=camera?cameraView(camera,4,12):null;
 const visible=n=>!view||(n.x>=view.left&&n.x<=view.right&&n.y>=view.top&&n.y<=view.bottom);
 const line=(a,b)=>{if(!visible(a)&&!visible(b))return;const col=a.pipeBurst||b.pipeBurst?0xff766e:Math.max(a.pipePressure||0,b.pipePressure||0)>=60?0xffc275:isClosedValve(a)||isClosedValve(b)||(isPump(a)&&!pipeAcceptsPump(b,a))?0xb98954:a.pipeWater||b.pipeWater?(isOil(a)?0xe0b65e:isSteam(a)?0xd5c4fa:0x63dafa):(isOil(a)?0x9a8055:isSteam(a)?0x9c8ab6:0x7596a9);g.lineStyle(6,0x102531,.95);g.lineBetween(a.x*4,a.y*4,b.x*4,b.y*4);g.lineStyle(3,col,.95);g.lineBetween(a.x*4,a.y*4,b.x*4,b.y*4)};
 for(const a of nodes){for(const b of neighbors.get(a))if(a.y<b.y||a.y===b.y&&a.x<b.x)line(a,b);if(isOutlet(a))line(a,pipeOutlet(a))}
 for(const [p,a] of pumps){if(a){if(sameFluid(p,a))line(p,a);else if(visible(p)||visible(a)){const x=(p.x+a.x)*2,y=(p.y+a.y)*2;g.lineStyle(2,0xff766e,1);g.lineBetween(p.x*4,p.y*4,x+(p.x-a.x),y+(p.y-a.y));g.lineBetween(x+(a.x-p.x),y+(a.y-p.y),a.x*4,a.y*4);g.lineBetween(x-3,y-3,x+3,y+3);g.lineBetween(x+3,y-3,x-3,y+3)}}}
}
export function drawSupportLinks(g,factory,camera){
 if(!g)return;const view=camera?cameraView(camera,4,9):null;
 for(const m of factory.machines){if(!isSupport(m))continue;
  if(view&&(m.x<view.left||m.x>view.right||m.y<view.top||m.y>view.bottom))continue;
  const r=factory.supportReports?.get(m)||supportGeometry(factory.world,m),x=m.x*4,y=m.y*4;
  const top=(r.roof??m.y-3)*4,bottom=(r.floor??m.y+3)*4;
  const color=factory.structuralActive===false?0x6a7f88:(m.integrity??100)<=15||!r.anchored?0xff796e:r.condition==='Support overloaded'?0xffc275:0xaac7b2;
  g.lineStyle(6,0x192a2e,.95);g.lineBetween(x,top,x,bottom);g.lineStyle(3,color,1);g.lineBetween(x,top,x,bottom);
  g.lineStyle(4,color,1);g.lineBetween(x-9,top,x+9,top);g.lineBetween(x-9,bottom,x+9,bottom);
  g.lineStyle(2,color,.8);g.lineBetween(x-8,top,x,y);g.lineBetween(x+8,top,x,y);
 }
}
export function drawAtmosphere(g,world,time=0,enabled=true,grid=false,zoom=1,weather=[]){
 if(!g)return;g.clear();
 if(grid&&zoom>=1.8){g.lineStyle(1,0x8abcc4,.14);for(let x=0;x<=W*4;x+=40)g.lineBetween(x,0,x,H*4);for(let y=0;y<=H*4;y+=40)g.lineBetween(0,y,W*4,y)}
 if(!enabled)return;
 const t=time*.001;
 for(let i=0;i<4;i++){
  const x=i*60*4,y=0,w=60*4,colors=[0x579fc3,0xe2a764,0xe67b59,0xb9d9f0];
  g.fillStyle(colors[i],.045);g.fillRect(x,y,w,78*4);
 }
 // Regional weather is drawn with small fixed budgets to keep GPU work bounded.
 for(let i=0;i<4;i++){
  const state=weather[i]||0,x0=i*240;
  if(state===1){g.lineStyle(1,0xa0cfff,.36);for(let k=0;k<17;k++){const x=x0+((k*71+(time*.09|0))%240),y=((k*59+(time*.23|0))%375);g.lineBetween(x,y,x-3,y+11)}}
  else if(state===2){g.lineStyle(1,0xd8e5de,.28);for(let k=0;k<13;k++){const x=x0+((k*47+(time*.24|0))%240),y=35+((k*73)%305);g.lineBetween(x,y,x+13,y-2)}}
  else if(state===5){for(let k=0;k<15;k++){const x=x0+((k*41+(time*.035|0))%240),y=(k*53+(time*.09|0))%350;g.fillStyle(0x9caaa6,.27);g.fillCircle(x,y,1.4+(k%2))}}
  else if(state===4){for(let k=0;k<10;k++){const x=x0+((k*31+(time*.03|0))%240),y=(k*71+(time*.065|0))%350;g.fillStyle(0xd1efff,.45);g.fillCircle(x,y,1.1)}}
  else if(state===3){g.fillStyle(0xef8153,.025);g.fillRect(x0,0,240,370)}
 }
 // Low-cost atmospheric particles from visible world activity.
 const sparks=world.tick%3;
 for(let k=0;k<14;k++){
  const x=((k*73+Math.sin(t*.28+k)*12+W*4)%(W*4)),y=20+((k*47+Math.sin(t*.7+k)*9)%260);
  g.fillStyle(k%3===0?0xb0e8e9:0x8bb9d0,.1);g.fillCircle(x,y,1+(k%2));
 }
}
export function drawPlacement(g,{mode,cell,brush,material,building,factory,world,direction=0}){
 if(!g)return;g.clear();if(!cell)return;
 const x=cell.x,y=cell.y;if(x<0||y<0||x>=W||y>=H)return;
 const cx=x*4,cy=y*4;
 if(mode==='build'){
  const reason=factory.canPlace(building,x,y),ok=!reason,color=ok?0x72f3ba:0xff766e;
  g.fillStyle(color,.19);g.fillRoundedRect(cx-14,cy-14,28,28,4);
  g.lineStyle(2,color,.9);g.strokeRoundedRect(cx-14,cy-14,28,28,4);
  g.lineStyle(1,color,.3);g.strokeCircle(cx,cy,28);
  g.fillStyle(color,1);g.fillCircle(cx,cy,2);
  if(building==='support'&&ok){const r=supportGeometry(world,{x,y});g.lineStyle(2,color,.9);g.lineBetween(cx,r.roof*4,cx,r.floor*4);g.lineBetween(cx-9,r.roof*4,cx+9,r.roof*4);g.lineBetween(cx-9,r.floor*4,cx+9,r.floor*4)}
  if(ROTATABLE_MACHINES.has(building)){
   const dx=[1,0,-1,0][direction],dy=[0,1,0,-1][direction];
   g.lineStyle(2,color,1);if(isValve({kind:building})){g.lineBetween(cx-dx*20,cy-dy*20,cx+dx*20,cy+dy*20);g.strokeCircle(cx-dx*20,cy-dy*20,3);g.strokeCircle(cx+dx*20,cy+dy*20,3);return reason||null}g.lineBetween(cx,cy,cx+dx*19,cy+dy*19);
   g.fillTriangle(cx+dx*24,cy+dy*24,cx+dx*16-dy*5,cy+dy*16+dx*5,cx+dx*16+dy*5,cy+dy*16-dx*5);
  }
  return reason||null;
 }
 if(mode==='paint'){
  const size=Math.max(1,brush)*4,color=material<0?0xffd29a:0x92e8f0;
  g.lineStyle(1.5,color,.95);g.strokeCircle(cx,cy,size);
  g.fillStyle(color,.12);g.fillCircle(cx,cy,size);
 }
 if(mode==='inspect'){g.lineStyle(1,0xd9f6ff,.85);g.strokeCircle(cx,cy,12)}
 return null;
}

export function drawMachineRoute(g,m,route,condition){
 g.clear();
 if(!m)return;
 const color=['Output blocked','Pump valve blocked','Pump fluid mismatch','High pipe pressure','Pipe burst'].includes(condition)?0xff766e:0x81eacd,x=m.x*4,y=m.y*4;
 g.lineStyle(2,color,.95);g.strokeCircle(x,y,17);
 if(!route)return;
 const tx=route.x*4,ty=route.y*4,angle=Math.atan2(ty-y,tx-x);
 g.lineBetween(x,y,tx,ty);
 g.lineBetween(tx,ty,tx-9*Math.cos(angle-.5),ty-9*Math.sin(angle-.5));
 g.lineBetween(tx,ty,tx-9*Math.cos(angle+.5),ty-9*Math.sin(angle+.5));
 g.strokeCircle(tx,ty,5);
}

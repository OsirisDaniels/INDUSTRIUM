import {isSupport,SUPPORT_LIMIT,supportPlacement,buildSupportReports} from './supports.js?v=0420';
import {isPipe,isPump,isTank,isValve,isOutlet,isOil,fluidName,fluidMaterial,sameFluid,incompatibleFluid,PIPE_LIMIT,TANK_LIMIT,pipeCapacity,normalizePipe,pipeInlet,pipeOutlet,pipeAcceptsPump,valvePort,pumpDisplacement,validateWaterNetworkSave,runPipes,breakPipe} from './pipes.js?v=0560';
import {Economy} from './economy.js?v=0380';
import {unlocked,unlockHint} from './catalog.js?v=0510';
import {T,W,H,REGIONS} from './world.js?v=080-frontiers-final';
export const PRICES={generator:170,drill:130,collector:155,furnace:240,solar:350,belt:12,storage:110,wind:420,crusher:290,warehouse:320,deepdrill:680,refinery:760,pump:210,sifter:190,hopper:90,kiln:330,press:480,filter:160,cooler:260,mixer:260,excavator:390,oilrig:470,distiller:550,combustor:900,crystaldrill:580,condenser:360,waterwheel:440,stabilizer:1100,surveyor:240,battery:460,pipe:15,pipeoutlet:35,pipevalve:30,watertank:95,oilpump:260,oilpipe:20,oiloutlet:45,oilvalve:40,oiltank:125,steampump:300,steampipe:25,steamoutlet:55,steamvalve:50,steamtank:150,support:45};
export const DEMAND={generator:0,drill:8,collector:6,furnace:12,solar:0,belt:0,storage:0,wind:0,crusher:10,warehouse:0,deepdrill:18,refinery:24,pump:7,sifter:10,hopper:2,kiln:14,press:18,filter:3,cooler:11,mixer:7,excavator:18,oilrig:12,distiller:18,combustor:0,crystaldrill:16,condenser:10,waterwheel:0,stabilizer:24,surveyor:6,battery:0,pipe:0,pipeoutlet:0,pipevalve:0,watertank:0,oilpump:7,oilpipe:0,oiloutlet:0,oilvalve:0,oiltank:0,steampump:9,steampipe:0,steamoutlet:0,steamvalve:0,steamtank:0,support:0};
export const SUPPLY={generator:24,solar:14,wind:32};
export const COLORS={generator:'#62d3aa',drill:'#f0b76d',collector:'#a9a8f6',furnace:'#ed8577',solar:'#79c4ef',belt:'#efcc76',storage:'#d0a1e8',wind:'#9ee0bd',crusher:'#edb75b',warehouse:'#ba9edb',deepdrill:'#f5a25f',refinery:'#f28c8b',pump:'#56aee0',sifter:'#d1aa6d',hopper:'#90c3bb',kiln:'#e37966',press:'#d39bd8',filter:'#85d2a7',cooler:'#8ed3f3',mixer:'#81bdb8',excavator:'#e0aa75',oilrig:'#6979b4',distiller:'#ba91d7',combustor:'#f5a561',crystaldrill:'#b69af2',condenser:'#78dbe2',waterwheel:'#83c7eb',stabilizer:'#b2debd',surveyor:'#edc872',battery:'#b3d581',pipe:'#6ad4e7',pipeoutlet:'#99f2de',pipevalve:'#f3b45e',watertank:'#78d4e6',oilpump:'#d7a762',oilpipe:'#b88a51',oiloutlet:'#e6b567',oilvalve:'#d6a154',oiltank:'#c8a05f',steampump:'#d3c9ef',steampipe:'#aba0d6',steamoutlet:'#e7dff8',steamvalve:'#bcb0e2',steamtank:'#cfc6ef',support:'#bcb9a5'};
export const ROTATABLE_MACHINES=new Set(['belt','pump','filter','hopper','mixer','excavator','oilrig','distiller','condenser','pipeoutlet','pipevalve','oilpump','oiloutlet','oilvalve','steampump','steamoutlet','steamvalve']);
const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
const directionalTransport=new Set(['belt','filter','hopper']);
const KEYS=['ore','gold','wet_sand','residue','burnt_residue','oil','fuel','crystal'];
const MATERIAL={[T.ORE]:'ore',[T.GOLD]:'gold',[T.WET_SAND]:'wet_sand',[T.RESIDUE]:'residue',[T.BURNT_RESIDUE]:'burnt_residue',[T.OIL]:'oil',[T.FUEL]:'fuel',[T.CRYSTAL]:'crystal'};
const MATERIAL_ID={ore:T.ORE,gold:T.GOLD,wet_sand:T.WET_SAND,residue:T.RESIDUE,burnt_residue:T.BURNT_RESIDUE,oil:T.OIL,fuel:T.FUEL,crystal:T.CRYSTAL};
const CAP={belt:2,filter:4,hopper:28,storage:100,warehouse:300,drill:8,collector:12,deepdrill:25,sifter:18,kiln:18,press:20,crusher:24,furnace:12,refinery:30,mixer:16,excavator:30,oilrig:24,distiller:24,combustor:22,crystaldrill:24,surveyor:0};
const SUPPLY_PRODUCTS=[['ore','Ore',9,10],['metal','Metal',27,5],['gold','Gold',85,3],['crystal','Quartz',135,2],['fuel','Fuel',17,8],['oil','Oil',8,12]];
const GOALS=[
 {id:'first_ore',title:'Strike ore',detail:'Mine five ore',reward:150,rp:12,test:f=>f.mined>=5},
 {id:'first_metal',title:'First steelworks',detail:'Refine five metal',reward:240,rp:20,test:f=>f.refined>=5},
 {id:'wet_factory',title:'Wet works',detail:'Sift eight wet sand',reward:350,rp:35,test:f=>f.sifted>=8},
 {id:'gold_rush',title:'Gold rush',detail:'Produce five gold',reward:500,rp:60,test:f=>f.goldProduced>=5},
 {id:'automation',title:'Automate the line',detail:'Route fifty material units',reward:650,rp:55,test:f=>f.automated>=50},
 {id:'high_industry',title:'Heavy industry',detail:'Produce twenty gold and refine thirty metal',reward:1200,rp:100,test:f=>f.goldProduced>=20&&f.refined>=30},
 {id:'deeper',title:'Down to bedrock',detail:'Excavate one hundred blocks',reward:280,rp:30,test:f=>f.terrainDug>=100},
 {id:'quartz',title:'Violet frontier',detail:'Recover ten crystals',reward:450,rp:35,test:f=>f.crystalMined>=10},
 {id:'oilrush',title:'Black gold',detail:'Refine fifteen oil into fuel',reward:600,rp:65,test:f=>f.oilRefined>=15},
 {id:'thermal',title:'Power revolution',detail:'Burn fuel to generate electricity',reward:800,rp:75,test:f=>f.fuelBurned>=3},
 {id:'relic',title:'Buried history',detail:'Recover your first ancient artefact',reward:1400,rp:110,test:f=>f.artifacts>=1},
 {id:'master',title:'Planetary industry',detail:'Recover two artefacts and produce forty gold',reward:3200,rp:230,test:f=>f.artifacts>=2&&f.goldProduced>=40},
 {id:'independent',title:'Debt free',detail:'Repay an industrial finance loan',reward:900,rp:55,test:f=>f.loans>0&&f.debt<=0},
 {id:'fourcorners',title:'Four corners',detail:'Explore all four planetary regions',reward:950,rp:90,test:f=>f.regionVisits.length>=4},
 {id:'energystore',title:'Power reserve',detail:'Store at least 200 battery energy',reward:700,rp:55,test:f=>f.machines.some(m=>m.kind==='battery'&&m.charge>=200)},
 {id:'sciencefrontier',title:'Research pioneer',detail:'Purchase ten industrial research upgrades',reward:1200,rp:80,test:f=>Object.values(f.up).reduce((n,v)=>n+v,0)>=10}
];
export class Factory{
 // During a synchronous operation all live machine inventories have already
 // been normalized. Only that scope can skip distant candidate quantities.
 #routingPhase=false;
 constructor(world){this.world=world;this.machines=[];this.credits=600;this.ore=0;this.metal=0;this.gold=0;this.rp=0;this.up={drill:0,refining:0,energy:0,sifting:0,logistics:0,survey:0,petro:0,grid:0,stability:0};this.autoSell=false;this.market=1;this.marketTime=0;this.economy=new Economy();this.mined=0;this.refined=0;this.goldProduced=0;this.sifted=0;this.revenue=0;this.expenses=0;this.cycle=0;this.automated=0;this.claimed=[];this.weather=true;this.pendingEvents=[];this.lastEvent='Calm';this.crystal=0;this.fuel=0;this.oil=0;this.terrainDug=0;this.crystalMined=0;this.oilRefined=0;this.fuelBurned=0;this.artifacts=0;this.surveys=[];this.regionVisits=[];this.debt=0;this.loans=0;this.creative=false;this.supplyClaims=[];this.productionPlan=null;this.supplyHistory=[];this.supplyDelivered=0;this.supplyRevenue=0;this.supplyExpired=0;this.supplyTier=0;this.pipeDelivered=0;this.pipeBursts=0;this.oilDelivered=0;this.oilBursts=0;this.steamDelivered=0;this.steamBursts=0;this.supportReports=new Map();this.structuralRisks=[];this.structuralActive=true}
 snapPipeCell(x,y,kind='pipe'){let best={x,y},score=2.1;for(const m of this.machines){if((!isPipe(m)&&!isPump(m))||!sameFluid(m,{kind}))continue;const offsets=isPump(m)?[this.outlet(m,9)]:dirs.filter(([dx,dy])=>valvePort(m,dx,dy)).flatMap(([dx,dy])=>[4,5,6].map(d=>({x:m.x+dx*d,y:m.y+dy*d})));for(const p of offsets){const d=Math.hypot(x-p.x,y-p.y);if(d<score&&this.world.inside(p.x,p.y)&&!this.near(p.x,p.y,4)){best=p;score=d}}}return best}
 near(x,y,r=7){return this.machines.find(m=>Math.abs(m.x-x)<r&&Math.abs(m.y-y)<r)}
 inventory(m){if(!m.inventory)m.inventory={};for(const k of KEYS)if(!Number.isFinite(m.inventory[k]))m.inventory[k]=0;if(!Number.isFinite(m.inventory.metal))m.inventory.metal=0;return m.inventory}
 quantity(m){const inv=this.inventory(m);return KEYS.reduce((sum,k)=>sum+inv[k],0)}
 accepts(m,key){if(m.kind==='belt'||m.kind==='hopper')return true;if(m.kind==='filter')return key==='gold';if(m.kind==='storage'||m.kind==='warehouse')return ['ore','gold','crystal','fuel','oil'].includes(key);if(m.kind==='sifter')return key==='wet_sand';if(m.kind==='kiln')return key==='residue';if(m.kind==='press')return key==='burnt_residue';if(m.kind==='furnace'||m.kind==='refinery'||m.kind==='crusher')return key==='ore';if(m.kind==='collector')return key==='ore'||key==='gold';if(m.kind==='oilrig')return key==='oil';if(m.kind==='distiller')return key==='oil';if(m.kind==='combustor')return key==='fuel';if(m.kind==='crystaldrill')return key==='crystal';if(m.kind==='mixer')return key==='wet_sand';if(m.kind==='excavator')return ['ore','gold','crystal'].includes(key);return false}
 canPlace(kind,x,y){if(!Object.hasOwn(PRICES,kind))return 'Unknown machine';if(!this.world.inside(x,y))return 'Outside factory';if(!unlocked(kind,this))return unlockHint(kind);if(kind==='support'){if(this.machines.filter(isSupport).length>=SUPPORT_LIMIT)return 'Mine support limit reached';const reason=supportPlacement(this.world,x,y);if(reason)return reason}if(isPipe({kind})&&this.machines.filter(isPipe).length>=PIPE_LIMIT)return 'Pipe network limit reached';if(isTank({kind})&&this.machines.filter(isTank).length>=TANK_LIMIT)return fluidName({kind})+' tank limit reached';if(isPipe({kind})||isPump({kind})){const tile=this.world.at(x,y),material=fluidMaterial({kind});if(incompatibleFluid(tile,{kind}))return 'Cannot place '+fluidName({kind}).toLowerCase()+' machinery on incompatible liquid';if(isPump({kind})&&tile===material&&!pumpDisplacement(this.world,x,y))return 'Pump needs free space to displace '+fluidName({kind}).toLowerCase()}if(this.credits<PRICES[kind])return 'Not enough credits';if(this.near(x,y,isPipe({kind})||kind==='support'?4:kind==='belt'||kind==='filter'?1:kind==='storage'||kind==='hopper'?3:7))return 'Too close to another machine';return null}
 place(kind,x,y,direction=0){const error=this.canPlace(kind,x,y);if(error)return error;this.credits-=PRICES[kind];const m={kind,x,y,dir:ROTATABLE_MACHINES.has(kind)&&Number.isInteger(direction)?direction&3:0,inventory:{ore:0,metal:0,gold:0,wet_sand:0,residue:0,burnt_residue:0,oil:0,fuel:0,crystal:0},burn:0,charge:0,integrity:100,capacity:CAP[kind]||0,progress:0,lastAction:'Ready'};if(isPipe(m)){normalizePipe(m);if(this.world.at(x,y)===fluidMaterial(m))m.pipeWater=1}if(isPump(m)){m.pumpClosed=false;if(this.world.at(x,y)===fluidMaterial(m)){const to=pumpDisplacement(this.world,x,y);this.world.set(to.x,to.y,fluidMaterial(m))}}this.machines.push(m);if(isSupport(m))this.supportReports.clear();this.world.block(x,y,true);return null}
 power(){const daylight=Math.max(0,(Math.sin(this.world.tick/450)+1)/2),wind=Math.max(.35,(Math.sin(this.world.tick/180)+1)/2);
 const base=Math.floor(this.machines.reduce((n,m)=>n+(m.safetyHold?0:(m.kind==='solar'?Math.floor(14*daylight):m.kind==='wind'?Math.floor(32*wind):SUPPLY[m.kind]||0)+(m.kind==='combustor'&&m.burn>0?90:0)+(m.kind==='waterwheel'&&this.flowing(m.x,m.y)?22:0)),0)*(1+this.up.energy*.2));
 const use=this.machines.reduce((n,m)=>n+(m.autoHold||m.safetyHold||isPump(m)&&m.pumpClosed?0:(DEMAND[m.kind]||0)),0),reserve=this.machines.reduce((n,m)=>n+(m.kind==='battery'?Math.min(25+this.up.grid*5,m.charge||0):0),0),production=base+(base<use?Math.min(use-base,reserve):0);
 return {production,base,reserve,use,online:production>=use&&production>0,efficiency:use===0?100:Math.min(100,Math.round(production/use*100)),daylight}
 }

 setValve(m,closed){if(!this.machines.includes(m)||!isValve(m))return 'Select a fluid valve';m.valveClosed=!!closed;if(m.valveClosed)m.pipePressure=0;if(!m.pipeBurst)m.lastAction=m.valveClosed?'Valve closed':'Valve opened';this.world.dirty=true;return m.valveClosed?'Valve closed · isolated':'Valve opened'}
 dismantlePipe(m){if(!this.machines.includes(m)||!isPipe(m))return 'Select a fluid segment';if(m.pipeWater>0||m.pipePressure>0)return 'Drain stored '+fluidName(m).toLowerCase()+' and release pressure before dismantling';if(this.machines.some(p=>isPump(p)&&!p.pumpClosed&&pipeInlet(p,this.machines)===m))return 'Pause feeding pump before dismantling';this.machines.splice(this.machines.indexOf(m),1);this.world.block(m.x,m.y,false);return 'Empty '+fluidName(m).toLowerCase()+' segment dismantled · no refund'}
 rotateMachine(m){if(!m||!ROTATABLE_MACHINES.has(m.kind))return false;m.dir=(m.dir+1)%4;this.world.dirty=true;return true}
 rotate(x,y){return this.rotateMachine(this.machines.find(m=>Math.abs(m.x-x)<=3&&Math.abs(m.y-y)<=3&&ROTATABLE_MACHINES.has(m.kind)))}
 machineAt(x,y){return this.machines.find(m=>Math.abs(m.x-x)<=3&&Math.abs(m.y-y)<=3)}
 // Visit only the perimeter, in the original increasing-radius / row-major order.
 intake(m,keys,radius=4){if(!m.capacity||this.quantity(m)>=m.capacity)return false;const g=this.world;for(let r=1;r<=radius;r++){for(let dy=-r;dy<=r;dy++)for(let dx=-r,step=Math.abs(dy)===r?1:r*2;dx<=r;dx+=step){const x=m.x+dx,y=m.y+dy,k=MATERIAL[g.at(x,y)];if(k&&keys.includes(k)&&this.accepts(m,k)){g.set(x,y,T.AIR);m.inventory[k]++;m.lastAction='Collected '+k.replaceAll('_',' ');return true}}}return false}
 transfer(from,to,key){if(!from.inventory[key]||!this.accepts(to,key)||this.quantity(to)>=to.capacity)return false;from.inventory[key]--;to.inventory[key]++;this.automated++;from.lastAction='Sending '+key.replaceAll('_',' ');to.lastAction='Receiving '+key.replaceAll('_',' ');return true}
 target(from,key){let best=null,score=Infinity;for(const m of this.machines){
  if(m===from||m.safetyHold||m.autoHold)continue;
  const dx=m.x-from.x,dy=m.y-from.y,d2=dx*dx+dy*dy;
  // Reject out-of-range geometry before expensive inventory normalization.
  // Standalone diagnostics retain the original normalization side effect.
  if(this.#routingPhase&&d2>100)continue;
  if(!this.accepts(m,key)||this.quantity(m)>=m.capacity||d2>100)continue;
  const priority=['sifter','kiln','press','furnace','refinery','crusher','distiller','combustor'].includes(m.kind)?-7:0;
  const s=priority+Math.sqrt(d2);if(s<score){score=s;best=m}
 }return best}
 emit(m,key){const t=MATERIAL_ID[key];if(t==null)return false;const [dx,dy]=dirs[m.dir],g=this.world;const positions=[[dx*4,dy*4],[dx*5,dy*5],[0,4],[4,0],[-4,0],[0,-4],[3,3],[-3,3],[3,-3],[-3,-3]];for(const [ox,oy] of positions){const x=m.x+ox,y=m.y+oy;if(g.inside(x,y)&&g.at(x,y)===T.AIR&&!g.blocks[y*W+x]){g.set(x,y,t);m.lastAction='Released '+key.replaceAll('_',' ');return true}}return false}
 output(m,keys=['ore']){for(const key of keys){if(!m.inventory[key])continue;const to=this.target(m,key);if(to){this.transfer(m,to,key);return true}if(['sifter','kiln','press','hopper','mixer','oilrig','distiller','excavator','crystaldrill'].includes(m.kind)&&this.emit(m,key)){m.inventory[key]--;return true}}return false}
 collectLooseOre(m){return this.intake(m,KEYS,2)}
 outlet(m,distance){const [dx,dy]=dirs[m.dir&3];return{x:m.x+dx*distance,y:m.y+dy*distance}}
 transportKeys(m){return m.kind==='filter'?['gold','crystal']:KEYS}
 transportTarget(m,key,direct,moved){
  let to=direct;
  if((!to||to===m||moved?.has(to)||!this.accepts(to,key)||this.quantity(to)>=to.capacity)&&m.smartRoute)to=this.target(m,key);
  return to&&to!==m&&!moved?.has(to)&&!to.autoHold&&!to.safetyHold&&this.accepts(to,key)&&this.quantity(to)<to.capacity?to:null;
 }
 diagnose(m,power){
  const demand=DEMAND[m.kind]||0,used=this.quantity(m),lastAction=m.lastAction||'Ready';
  const full=m.capacity>0&&used>=m.capacity,logistics=directionalTransport.has(m.kind);
  let route=null,blocked=false,support=null,valveBlocked=false,fluidMismatch=false;
  if(isSupport(m)){support=this.supportReports.get(m)||buildSupportReports(this.world,this.machines).find(r=>r.m===m);if(support?.roof!==null&&support?.roof!==undefined)route={x:m.x,y:support.roof,label:'Roof anchor'}}
  if(logistics){
   const outlet=this.outlet(m,6),direct=this.machineAt(outlet.x,outlet.y);
   const keys=this.transportKeys(m).filter(key=>m.inventory[key]>0);
   const receiver=keys.map(key=>this.transportTarget(m,key,direct)).find(Boolean);
   route={...outlet,label:'Facing output'};
   if(receiver)route={x:receiver.x,y:receiver.y,label:'Available receiver'};
   blocked=keys.length>0&&!receiver&&m.kind!=='hopper';
  }else if(isPipe(m)){
   if(isOutlet(m))route=pipeOutlet(m);
  }else if(isPump(m)||m.kind==='condenser'){
   const {x,y}=this.outlet(m,isPump(m)?9:5),g=this.world;
   blocked=!g.inside(x,y)||g.at(x,y)!==T.AIR||(isPump(m)&&!!g.blocks[y*W+x]);
   const inlet=isPump(m)?pipeInlet(m,this.machines):null;
   if(inlet){route={x:inlet.x,y:inlet.y,label:'Pipe inlet'};fluidMismatch=!sameFluid(inlet,m);valveBlocked=!fluidMismatch&&!inlet.pipeBurst&&!pipeAcceptsPump(inlet,m);blocked=fluidMismatch||inlet.pipeBurst||inlet.pipePressure>=60||valveBlocked}else route={x,y,label:'Outlet'};
  }
  let condition=lastAction;
  if(isSupport(m))condition=this.structuralActive===false?'Structural physics off':support?.condition||'Support unanchored';
  else if(isPipe(m)&&m.pipeBurst)condition='Pipe burst';
  else if(isValve(m)&&m.valveClosed)condition='Valve closed';
  else if(isPipe(m)&&m.pipePressure>=60)condition='High pipe pressure';
  else if(isPump(m)&&m.pumpClosed)condition='Pump paused';
  else if(m.safetyHold)condition='Safety shutdown';
  else if(m.autoHold)condition='Automation standby';
  else if(demand&&!(power??this.power()).online)condition='Insufficient power';
  else if(fluidMismatch)condition='Pump fluid mismatch';
  else if(valveBlocked)condition='Pump valve blocked';
  else if(blocked||(!route&&/^(Outlet|Output) blocked$/.test(lastAction)))condition='Output blocked';
  else if(lastAction==='Outlet blocked')condition='Outlet clear';
  else if(full)condition='Buffer full';
  else if(logistics&&!used)condition='Waiting for material';
  return {condition,lastAction,used,demand,route,...(isPipe(m)?{fluidName:fluidName(m),pipeWater:m.pipeWater,pipeCapacity:pipeCapacity(m),pipePressure:m.pipePressure,...(isValve(m)?{valveClosed:!!m.valveClosed,valveAxis:(m.dir&1)?'Vertical':'Horizontal'}:{})}: {}),...(support?{supportLoad:support.load,supportRating:support.rating,supportRoof:support.roof,supportFloor:support.floor}: {})};
 }
 pumpWater(m){const {x:outX,y:outY}=this.outlet(m,9),g=this.world;if(!g.inside(outX,outY)||g.at(outX,outY)!==T.AIR||g.blocks[outY*W+outX]){m.lastAction='Outlet blocked';return}
 const material=fluidMaterial(m);for(let radius=1;radius<=8;radius++)for(let yy=-radius;yy<=radius;yy++)for(let xx=-radius,step=Math.abs(yy)===radius?1:radius*2;xx<=radius;xx+=step){const sx=m.x+xx,sy=m.y+yy;if(g.at(sx,sy)!==material||!g.inside(sx,sy)||g.blocks[sy*W+sx])continue;g.set(sx,sy,T.AIR);g.set(outX,outY,material);this.automated++;m.lastAction='Pumping '+fluidName(m).toLowerCase();return}m.lastAction='Waiting for '+fluidName(m).toLowerCase()}
 excavate(m){const g=this.world,depth=m.kind==='deepdrill'?8:4;for(let dy=1;dy<=depth;dy++)for(let dx=-2;dx<=2;dx++){const x=m.x+dx,y=m.y+dy,v=g.at(x,y);if(v!==T.SAND&&v!==T.WET_SAND&&v!==T.STONE&&v!==T.SANDSOIL)continue;if(Math.random()>.4)continue;g.set(x,y,T.AIR);for(const [ox,oy] of [[-3,0],[3,0],[0,-2]])if(g.inside(x+ox,y+oy)&&g.at(x+ox,y+oy)===T.AIR){g.set(x+ox,y+oy,T.SAND);break}m.lastAction='Excavating earth';return}}
 mine(m){const max=m.kind==='deepdrill'?5+this.up.drill:m.kind==='drill'?2+this.up.drill:3,radius=m.kind==='deepdrill'?10:m.kind==='drill'?6:4;let amount=0;for(let k=0;k<max;k++){if(this.quantity(m)>=m.capacity)break;let found=false;for(let dy=-radius;dy<=radius&&!found;dy++)for(let dx=-radius;dx<=radius;dx++)if(dx*dx+dy*dy<=radius*radius&&this.world.at(m.x+dx,m.y+dy)===T.ORE){this.world.set(m.x+dx,m.y+dy,T.AIR);m.inventory.ore++;this.mined++;amount++;found=true;break}if(!found)break}if(m.kind!=='collector')this.excavate(m);m.lastAction=amount?'Mining '+amount+' ore':'Searching for ore';this.output(m,['ore'])}
 logistics(online=true){const moved=new Set();for(const m of this.machines){if(m.autoHold||m.safetyHold||!['belt','filter','hopper'].includes(m.kind)||(m.kind==='filter'&&!online))continue;const outlet=this.outlet(m,6),direct=this.machineAt(outlet.x,outlet.y);for(const k of this.transportKeys(m)){if(!m.inventory[k])continue;const to=this.transportTarget(m,k,direct,moved);if(to&&this.transfer(m,to,k)){moved.add(to);break}}}}
 processSifter(m){this.intake(m,['wet_sand'],5);const n=Math.min(m.inventory.wet_sand,1+this.up.sifting);if(n){m.inventory.wet_sand-=n;m.inventory.residue+=n;this.sifted+=n;this.rp+=n;for(let i=0;i<n;i++)if(Math.random()<.25&&this.quantity(m)<m.capacity){m.inventory.gold++;this.goldProduced++;this.rp+=2}m.lastAction='Sifting '+n+' wet sand'}else m.lastAction='Needs wet sand';this.output(m,['gold']);this.output(m,['residue'])}
 processKiln(m){this.intake(m,['residue'],5);if(m.inventory.residue>0){m.inventory.residue--;m.inventory.burnt_residue++;m.lastAction='Firing residue'}else if(!m.inventory.residue)m.lastAction='Needs residue';this.output(m,['burnt_residue'])}
 processPress(m){this.intake(m,['burnt_residue'],5);if(m.inventory.burnt_residue>=4){m.inventory.burnt_residue-=4;m.inventory.gold++;this.goldProduced++;this.rp+=3;m.lastAction='Pressing gold'}else m.lastAction='Needs 4 burnt residue';this.output(m,['gold'])}
 // Cooling uses the original column-major perimeter order (unlike collection).
 processCooler(m){const g=this.world,[dx,dy]=dirs[m.dir];for(let r=1;r<=5;r++)for(let ox=-r;ox<=r;ox++)for(let oy=-r,step=Math.abs(ox)===r?1:r*2;oy<=r;oy+=step){const x=m.x+ox,y=m.y+oy;if(g.at(x,y)!==T.WATER)continue;g.set(x,y,T.ICE);m.lastAction='Freezing water';return}m.lastAction='Needs water'}
 flowing(x,y){let wet=0;for(let dy=-4;dy<=4;dy+=2)for(let dx=-4;dx<=4;dx+=2)if(this.world.at(x+dx,y+dy)===T.WATER)wet++;return wet>=3}
 findCell(m,types,r=7){for(let depth=1;depth<=r;depth++)for(let dy=-depth;dy<=depth;dy++)for(let dx=-depth,step=Math.abs(dy)===depth?1:depth*2;dx<=depth;dx+=step){const x=m.x+dx,y=m.y+dy;if(this.world.inside(x,y)&&types.includes(this.world.at(x,y)))return {x,y,v:this.world.at(x,y)}}return null}
 processMixer(m){const sand=this.findCell(m,[T.SAND],6),water=this.findCell(m,[T.WATER],7);if(!sand||!water){m.lastAction='Needs loose sand and water';return}if(this.quantity(m)>=m.capacity){this.output(m,['wet_sand']);return}this.world.set(sand.x,sand.y,T.AIR);this.world.set(water.x,water.y,T.AIR);m.inventory.wet_sand+=2;m.lastAction='Hydrating loose sand';this.output(m,['wet_sand'])}
 processOilrig(m){this.intake(m,['oil'],9);this.intake(m,['oil'],9);m.lastAction=m.inventory.oil?'Extracting petroleum':'Needs oil reservoir';this.output(m,['oil'])}
 processDistiller(m){this.intake(m,['oil'],5);if(m.inventory.oil>0){m.inventory.oil--;m.inventory.fuel+=2+Math.floor(this.up.petro/2);this.oilRefined++;this.rp+=2;m.lastAction='Distilling oil into fuel'}else m.lastAction='Needs petroleum';this.output(m,['fuel'])}
 processCrystaldrill(m){const collected=this.intake(m,['crystal'],9);if(collected){this.crystalMined++;this.rp+=1;m.lastAction='Recovering quartz crystals'}else m.lastAction='Searching for crystal veins';this.output(m,['crystal'])}
 processExcavator(m){const [dx,dy]=dirs[m.dir],g=this.world;for(let depth=2;depth<=11;depth++)for(let across=-1;across<=1;across++){const x=m.x+dx*depth+(dy?across:0),y=m.y+dy*depth+(dx?across:0);if(!g.inside(x,y)||g.blocks[y*W+x])continue;const t=g.at(x,y);if(t===T.AIR||t===T.ARTIFACT||t===T.METAL)continue;if(t===T.CRYSTAL){this.crystalMined++;this.crystal++;this.rp+=2}else if(t===T.GOLD){this.gold++;this.goldProduced++}else if(t===T.ORE){this.ore++;this.mined++}else if(t===T.SANDSOIL||t===T.STONE||t===T.BASALT){if(g.at(x,y-1)===T.AIR)g.set(x,y-1,T.SAND)}g.set(x,y,T.AIR);this.terrainDug++;m.lastAction='Excavating '+x+', '+y;return}m.lastAction='Tunnel complete / blocked'}
 processCondenser(m){const cell=this.findCell(m,[T.STEAM,T.VAPOUR],7);if(!cell){m.lastAction='Needs steam or vapour';return}const {x,y}=this.outlet(m,5);if(!this.world.inside(x,y)||this.world.at(x,y)!==T.AIR){m.lastAction='Outlet blocked';return}this.world.set(cell.x,cell.y,T.AIR);this.world.set(x,y,cell.v===T.STEAM?T.WATER:T.OIL);this.automated++;m.lastAction='Condensing '+(cell.v===T.STEAM?'water':'petroleum')}
 processStabilizer(m){let cleared=0;for(let dy=-6;dy<=6&&cleared<3;dy++)for(let dx=-6;dx<=6&&cleared<3;dx++){if(dx*dx+dy*dy>36)continue;const x=m.x+dx,y=m.y+dy,v=this.world.at(x,y);if(v===T.LAVA){this.world.set(x,y,T.BASALT);cleared++}else if(v===T.ACID){this.world.set(x,y,T.SILT);cleared++}else if(v===T.FIRE){this.world.set(x,y,T.STEAM);cleared++}}m.lastAction=cleared?'Contained '+cleared+' hazards':'Defence field stable'}
 processSurveyor(m){if(this.cycle%30!==0)return;const r=25+5*this.up.survey;let found=null;for(let dy=-r;dy<=r&&!found;dy++)for(let dx=-r;dx<=r;dx++){if(dx*dx+dy*dy>r*r)continue;const x=m.x+dx,y=m.y+dy,v=this.world.at(x,y);if(v!==T.ARTIFACT&&v!==T.CRYSTAL&&v!==T.OIL)continue;const key=x+','+y;if(this.surveys.some(s=>s.x===x&&s.y===y))continue;found={x,y,type:v===T.ARTIFACT?'relic':v===T.CRYSTAL?'crystal':'oil'};break}if(found){this.surveys.push(found);if(this.surveys.length>90)this.surveys.shift();this.rp+=6;this.pendingEvents.push('Survey discovered '+found.type+' at '+found.x+', '+found.y);m.lastAction='Survey marker acquired'}else m.lastAction='Searching beneath the surface'}
 repair(m){if(!this.machines.includes(m))return 'Machine not found';const damage=Math.max(0,100-(m.integrity??100));if(!damage)return 'Machine already at full integrity';const cost=isPipe(m)||isSupport(m)?Math.max(8,Math.ceil(PRICES[m.kind]*damage/100)):Math.max(12,Math.ceil(damage*2));if(this.credits<cost)return 'Repair requires $'+cost+' credits';this.credits-=cost;this.expenses+=cost;m.integrity=100;if(isPipe(m)){m.pipeBurst=false;m.pipePressure=0;m.lastAction='Pipe repaired'}if(isSupport(m))this.supportReports.clear();this.world.dirty=true;return m.kind+' repaired for $'+cost}
 hazardDamage(){const removed=[];for(const m of this.machines){let hazard=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){if(dx*dx+dy*dy>5)continue;const t=this.world.at(m.x+dx,m.y+dy);if(t===T.LAVA)hazard+=2;else if(t===T.ACID||t===T.FIRE)hazard++}if(!hazard)continue;m.integrity=Math.max(0,(m.integrity??100)-Math.max(0,Math.min(4,hazard)-this.up.stability));if(m.integrity===0&&isPipe(m)){breakPipe(this,m);m.integrity=1}else if(m.integrity===0&&isSupport(m)){m.integrity=1;this.supportReports.clear();m.lastAction='Support failed'}else if(m.integrity===0)removed.push(m);else m.lastAction='Environmental damage · '+m.integrity+'%'}
 for(const m of removed){this.machines.splice(this.machines.indexOf(m),1);this.world.block(m.x,m.y,false);this.pendingEvents.push('Equipment lost to a terrain hazard: '+m.kind+' at '+m.x+', '+m.y)}}
 environmentalCycle(){if(!this.weather||this.cycle%180!==0)return;const g=this.world,roll=Math.random();let msg='';
 if(roll<.42){let count=0;for(let i=0;i<26;i++){const x=5+Math.floor(Math.random()*(W-10)),y=4+Math.floor(Math.random()*5);if(g.at(x,y)===T.AIR){g.set(x,y,T.WATER);count++}}msg='Rainstorm: '+count+' droplets falling toward your factory'}
 else if(roll<.75){let count=0;for(let i=0;i<80&&count<18;i++){const x=8+Math.floor(Math.random()*(W-16)),y=96+Math.floor(Math.random()*(H-105));if(g.at(x,y)!==T.STONE||this.near(x,y,5))continue;g.set(x,y,T.SAND);count++}msg='Underground tremor: '+count+' stone cells loosened into sand'}
 else{let count=0;for(let i=0;i<100&&count<13;i++){const x=5+Math.floor(Math.random()*(W-10)),y=96+Math.floor(Math.random()*(H-105));if(g.at(x,y)!==T.WATER)continue;g.set(x,y,T.STEAM);count++}msg=count?'Geothermal pulse: '+count+' water cells became steam':'Geothermal readings stable'}
 this.lastEvent=msg;this.pendingEvents.push(msg)}
 operate(){
 this.cycle++;if(this.cycle%90===0)this.supplyTier=this.supplyDelivered>=20?3:this.supplyDelivered>=8?2:this.supplyDelivered>=3?1:0;if(this.cycle%4===0)this.hazardDamage();for(const m of this.machines)if(m.kind==='combustor'&&!m.safetyHold){if(m.burn>0)m.burn--;else if(m.inventory.fuel>0){m.inventory.fuel--;m.burn=18;this.fuelBurned++;this.rp++;m.lastAction='Combusting fuel'}}const p=this.power();for(const m of this.machines){this.inventory(m);m.lastAction=m.safetyHold?'Safety shutdown':m.autoHold?'Automation standby':'Ready'}
 this.#routingPhase=true;try{
 for(const m of this.machines)if(!m.safetyHold&&!m.autoHold&&['belt','filter','hopper'].includes(m.kind)&&(!DEMAND[m.kind]||p.online)){const keys=m.kind==='filter'?['gold','crystal']:KEYS;this.intake(m,keys,m.kind==='hopper'?5:2)}
 this.logistics(p.online);
 const pipedPumps=runPipes(this,p);
 for(const m of this.machines){
 if(['generator','solar','wind','belt','filter','storage','warehouse','waterwheel','combustor','battery'].includes(m.kind))continue;
 if(m.safetyHold){m.lastAction='Safety shutdown';continue}
 if(m.autoHold){m.lastAction='Automation standby';continue}
 if(DEMAND[m.kind]&&!p.online){m.lastAction='Insufficient power';continue}
 if(['drill','collector','deepdrill'].includes(m.kind))this.mine(m);
 if(isPump(m)&&m.pumpClosed)m.lastAction='Pump paused';else if(isPump(m)&&!pipedPumps?.has(m))this.pumpWater(m);
 if(m.kind==='sifter')this.processSifter(m);
 if(m.kind==='kiln')this.processKiln(m);
 if(m.kind==='press')this.processPress(m);
 if(m.kind==='cooler')this.processCooler(m);
 if(m.kind==='mixer')this.processMixer(m);
 if(m.kind==='oilrig')this.processOilrig(m);
 if(m.kind==='distiller')this.processDistiller(m);
 if(m.kind==='crystaldrill')this.processCrystaldrill(m);
 if(m.kind==='excavator')this.processExcavator(m);
 if(m.kind==='condenser')this.processCondenser(m);
 if(m.kind==='stabilizer')this.processStabilizer(m);
 if(m.kind==='surveyor')this.processSurveyor(m);
 if(m.kind==='hopper')this.output(m,KEYS);
 if(m.kind==='crusher'){if(!m.progress&&m.inventory.ore>=2){m.inventory.ore-=2;m.progress=3;this.rp++}if(m.progress){const to=this.target(m,'ore');if(to){to.inventory.ore++;m.progress--;this.automated++;m.lastAction='Crushing ore'}else if(this.emit(m,'ore')){m.progress--;m.lastAction='Crushing ore'}else m.lastAction='Output blocked'}else m.lastAction='Needs 2 ore'}
 if(m.kind==='furnace'||m.kind==='refinery'){if(m.inventory.ore){const amount=Math.min(m.inventory.ore,(m.kind==='refinery'?3:1)+this.up.refining);m.inventory.ore-=amount;this.metal+=amount;this.refined+=amount;this.rp++;m.lastAction='Smelting '+amount+' metal'}else m.lastAction='Needs ore'}
 }
 // A second belt pass makes newly generated items visible to transport immediately.
 for(let bonus=0;bonus<Math.min(5,this.up.logistics);bonus++)this.logistics(p.online);
 }finally{this.#routingPhase=false}
 for(const m of this.machines)if(['storage','warehouse'].includes(m.kind)){if(m.inventory.ore){this.ore+=m.inventory.ore;m.inventory.ore=0}if(m.inventory.gold){this.gold+=m.inventory.gold;m.inventory.gold=0}if(m.inventory.crystal){this.crystal+=m.inventory.crystal;m.inventory.crystal=0}if(m.inventory.fuel){this.fuel+=m.inventory.fuel;m.inventory.fuel=0}if(m.inventory.oil){this.oil+=m.inventory.oil;m.inventory.oil=0}}
 // Batteries buffer surplus renewable power and support the grid after sundown.
 let spare=Math.max(0,p.base-p.use),deficit=Math.max(0,p.use-p.base);for(const m of this.machines)if(m.kind==='battery'){m.charge=Math.max(0,m.charge||0);if(spare>0){const add=Math.min(25+this.up.grid*5,spare,400+this.up.grid*100-m.charge);m.charge+=add;spare-=add;m.lastAction='Charging · '+m.charge+'/400'}else if(deficit>0){const take=Math.min(25+this.up.grid*5,deficit,m.charge);m.charge-=take;deficit-=take;m.lastAction=take?'Powering grid · '+m.charge+'/400':'Battery empty'}else m.lastAction='Standby · '+m.charge+'/400'}
 this.stepProductionPlan();
 if(this.autoSell&&(this.ore>20||this.metal>10||this.gold>=3||this.crystal>=2||this.fuel>=8))this.sell();
 if(this.machines.length&&this.cycle%2===0){const upkeep=Math.max(1,Math.ceil(this.machines.filter(m=>m.kind!=='belt'&&m.kind!=='filter'&&!isPipe(m)&&!isSupport(m)).length*.35));this.credits=Math.max(0,this.credits-upkeep);this.expenses+=upkeep}
 if(this.cycle%30===0){const headline=this.economy.advance(Math.floor(this.cycle/30),this.world.seed);if(headline)this.pendingEvents.push('MARKET · '+headline);this.market=Math.round(Object.values(this.economy.quotes).reduce((n,v)=>n+v,0)/6*100)/100;this.marketTime=0}this.marketTime++;this.environmentalCycle()
 }
 dig(x,y,r=2){let collected=0;const loose=[];for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(dx*dx+dy*dy>r*r)continue;const xx=x+dx,yy=y+dy;if(!this.world.inside(xx,yy)||this.world.blocks[yy*W+xx])continue;const v=this.world.at(xx,yy);if(v===T.AIR)continue;if(v===T.ORE){this.ore++;this.mined++;collected++}else if(v===T.GOLD){this.gold++;this.goldProduced++;collected++}else if(v===T.CRYSTAL){this.crystal++;this.crystalMined++;this.rp+=2;collected++}else if(v===T.ARTIFACT){this.artifacts++;this.rp+=100;this.credits+=450;this.pendingEvents.push('Ancient artefact recovered! +100 RP and $450');collected++}else if(v===T.SANDSOIL)loose.push([xx,yy]);this.world.set(xx,yy,T.AIR);this.terrainDug++}
 for(const [xx,yy] of loose)for(const [dx,dy] of [[0,0],[0,-1],[-1,0],[1,0]]){const sx=xx+dx,sy=yy+dy;if(this.world.inside(sx,sy)&&this.world.at(sx,sy)===T.AIR&&!this.world.blocks[sy*W+sx]){this.world.set(sx,sy,T.SAND);break}}return collected}

 borrow(){if(this.debt>0)return 'Repay your existing loan first';if(this.loans>=2)return 'Credit limit reached';this.loans++;this.debt=1900;this.credits+=1500;return 'Industrial loan approved: +$1,500, repay $1,900 from future sales'}
 // Reserved inventory belongs to an explicitly selected production plan.
 sell(){
  const active=this.activeProductionPlan(),available=SUPPLY_PRODUCTS.map(([key,,price])=>{
   const reserve=active?.key===key?Math.min(this[key],active.quantity):0;
   return {key,price:this.spotPrice(key),qty:Math.max(0,this[key]-reserve)};
  });
  const earned=Math.floor(available.reduce((sum,v)=>sum+v.qty*v.price,0));
  const repayment=this.debt>0?Math.min(this.debt,Math.ceil(earned*.25)):0;
  this.debt-=repayment;this.credits+=earned-repayment;this.revenue+=earned;this.expenses+=repayment;
  for(const v of available){this[v.key]-=v.qty;if(v.qty>0)this.economy.recordTrade(v.key,v.qty,0);}
  this.economy.playerTurnover+=earned;return earned-repayment;
 }
 spotPrice(key){return this.economy.price(key)}
 marketOverview(){const m=this.economy.summary();return {...m,cyclesLeft:30-this.cycle%30}}
 activeProductionPlan(){
  return this.productionPlan?this.supplyOffers().find(o=>o.id===this.productionPlan.id&&!o.delivered)||null:null;
 }
 planSupply(id){
  const offer=this.supplyOffers().find(o=>o.id===id&&!o.delivered);
  if(!offer)return 'Choose an available supply contract';
  if(this.activeProductionPlan()&&this.productionPlan.id!==id)return 'Cancel your current production plan first';
  if(this.productionPlan?.id===id)return 'This order is already your production target';
  this.productionPlan={id,auto:false};
  return 'Production target set: '+offer.quantity+' '+offer.label+'. Stock is reserved.';
 }
 cancelProductionPlan(){
  if(!this.productionPlan)return 'No production target';
  this.productionPlan=null;return 'Production target cancelled; reserved stock released';
 }
 setPlanAuto(enabled){
  if(!this.activeProductionPlan())return 'No active production target';
  this.productionPlan.auto=!!enabled;
  return 'Automatic contract delivery '+(enabled?'enabled':'disabled');
 }
 stepProductionPlan(){
  if(!this.productionPlan)return;
  const offer=this.activeProductionPlan();
  if(!offer){
   this.supplyExpired++;
   this.productionPlan=null;
   this.pendingEvents.push('Production order expired; stock released, no fee charged');
   return;
  }
  if(this.productionPlan.auto&&this[offer.key]>=offer.quantity){
   const message=this.deliverSupply(offer.id);
   this.pendingEvents.push(message);
  }
 }
 productionAdvice(){
  const o=this.activeProductionPlan();
  if(!o)return null;
  const producers={ore:['drill','collector','deepdrill','excavator'],metal:['furnace','refinery'],gold:['sifter','press','excavator'],crystal:['crystaldrill','excavator'],oil:['oilrig'],fuel:['distiller']};
  const candidates=this.machines.filter(m=>producers[o.key].includes(m.kind));
  const needed=Math.max(0,o.quantity-this[o.key]);
  let advice=needed===0?'Stock ready. Deliver this contract, or enable automatic delivery.':'';
  if(needed&&candidates.length===0)advice='No suitable machine yet. Build '+producers[o.key][0]+' or gather resources manually.';
  if(needed&&candidates.length){
   const power=this.power(),fault=candidates.map(m=>({m,d:this.diagnose(m,power)})).find(x=>/blocked|needs|insufficient|standby|shutdown|full|searching/i.test(x.d.condition));
   advice=fault?fault.m.kind+' at '+fault.m.x+', '+fault.m.y+': '+fault.d.condition+'. Open Inspect to resolve it.':'Keep the production line running and route output to storage.';
  }
  return {...o,needed,auto:this.productionPlan.auto,advice,cyclesLeft:o.expires-this.cycle};
 }
 supplyReputation(){
  return {delivered:this.supplyDelivered,revenue:this.supplyRevenue,expired:this.supplyExpired,bulkTier:this.supplyTier,
    tier:this.supplyDelivered>=20?'Industrial leader':this.supplyDelivered>=8?'Preferred supplier':this.supplyDelivered>=3?'Trusted supplier':'New supplier',
    next:this.supplyDelivered>=20?null:this.supplyDelivered>=8?20:this.supplyDelivered>=3?8:3};
 }

 supplyOffers(){
  const round=Math.floor(this.cycle/90),expires=(round+1)*90;
  const products=[SUPPLY_PRODUCTS[round%2],SUPPLY_PRODUCTS[2+(round%4)],SUPPLY_PRODUCTS[2+((round+2)%4)]];
  const offers=products.map(([key,label,unit,base],i)=>{
   const quantity=base*(1+round%3),gross=Math.floor(quantity*unit*(1.12+i*.08)),id=round+':'+key;
   return {id,key,label,quantity,gross,expires,available:this[key],delivered:this.supplyClaims.includes(id)};
  });
  if(this.supplyTier>0){
   const [key,label,unit,base]=SUPPLY_PRODUCTS.find(product=>!products.includes(product));
   const quantity=base*(2+this.supplyTier),gross=Math.floor(quantity*unit*(1.25+this.supplyTier*.1)),id=round+':bulk:'+key;
   offers.push({id,key,label,quantity,gross,expires,available:this[key],delivered:this.supplyClaims.includes(id),bulk:true});
  }
  return offers;
 }
 deliverSupply(id){
  const offer=this.supplyOffers().find(o=>o.id===id);
  if(!offer)return 'Offer expired. Check the new supply board.';
  if(offer.delivered)return 'Contract already delivered';
  if(this[offer.key]<offer.quantity)return 'Not enough '+offer.label.toLowerCase();
  this[offer.key]-=offer.quantity;
  const repayment=this.debt>0?Math.min(this.debt,Math.ceil(offer.gross*.25)):0;
  this.debt-=repayment;this.credits+=offer.gross-repayment;this.revenue+=offer.gross;this.expenses+=repayment;
  this.supplyClaims=this.supplyClaims.filter(k=>k.startsWith(Math.floor(this.cycle/90)+':'));
  this.supplyClaims.push(id);this.economy.recordTrade(offer.key,offer.quantity,offer.gross);
  if(this.productionPlan?.id===id)this.productionPlan=null;
  this.supplyDelivered++;this.supplyRevenue+=offer.gross;
  this.supplyHistory.unshift({id:offer.id,label:offer.label,quantity:offer.quantity,gross:offer.gross,net:offer.gross-repayment,cycle:this.cycle});this.supplyHistory=this.supplyHistory.slice(0,10);
  return 'Delivered '+offer.quantity+' '+offer.label+' · +$'+(offer.gross-repayment)+(repayment?' after loan payment':'');
 }
 goals(){return GOALS.map(g=>({id:g.id,title:g.title,detail:g.detail,reward:g.reward,rp:g.rp,done:g.test(this),claimed:this.claimed.includes(g.id)}))}
 claim(id){const goal=GOALS.find(g=>g.id===id);if(!goal||!goal.test(this)||this.claimed.includes(id))return null;this.claimed.push(id);this.credits+=goal.reward;this.rp+=goal.rp;return goal.title+' completed: +$'+goal.reward+' and +'+goal.rp+' RP'}
 serialize(){return {pipeDelivered:this.pipeDelivered,pipeBursts:this.pipeBursts,oilDelivered:this.oilDelivered,oilBursts:this.oilBursts,steamDelivered:this.steamDelivered,steamBursts:this.steamBursts,marketSnapshot:this.economy.snapshot(),productionPlan:this.productionPlan,supplyHistory:this.supplyHistory,supplyDelivered:this.supplyDelivered,supplyRevenue:this.supplyRevenue,supplyExpired:this.supplyExpired,supplyTier:this.supplyTier,supplyClaims:this.supplyClaims,m:this.machines,credits:this.credits,ore:this.ore,metal:this.metal,gold:this.gold,rp:this.rp,up:this.up,autoSell:this.autoSell,market:this.market,marketTime:this.marketTime,mined:this.mined,refined:this.refined,goldProduced:this.goldProduced,sifted:this.sifted,revenue:this.revenue,expenses:this.expenses,cycle:this.cycle,automated:this.automated,claimed:this.claimed,weather:this.weather,crystal:this.crystal,fuel:this.fuel,oil:this.oil,terrainDug:this.terrainDug,crystalMined:this.crystalMined,oilRefined:this.oilRefined,fuelBurned:this.fuelBurned,artifacts:this.artifacts,surveys:this.surveys,regionVisits:this.regionVisits,debt:this.debt,loans:this.loans,creative:this.creative}}
 load(s){const waterPlan=validateWaterNetworkSave(s.m||s.machines||[],this.world.grid);this.supportReports=new Map();this.structuralRisks=[];this.pipeDelivered=Math.max(0,Number(s.pipeDelivered)||0);this.pipeBursts=Math.max(0,Number(s.pipeBursts)||0);this.oilDelivered=Math.max(0,Number(s.oilDelivered)||0);this.oilBursts=Math.max(0,Number(s.oilBursts)||0);this.steamDelivered=Math.max(0,Number(s.steamDelivered)||0);this.steamBursts=Math.max(0,Number(s.steamBursts)||0);this.productionPlan=s.productionPlan&&typeof s.productionPlan.id==='string'?{id:s.productionPlan.id,auto:s.productionPlan.auto===true}:null;this.supplyHistory=Array.isArray(s.supplyHistory)?s.supplyHistory.filter(h=>h&&typeof h.label==='string'&&Number.isFinite(h.gross)&&Number.isFinite(h.quantity)).slice(0,10):[];this.supplyDelivered=Math.max(0,Number(s.supplyDelivered)||0);this.supplyRevenue=Math.max(0,Number(s.supplyRevenue)||0);this.supplyExpired=Math.max(0,Number(s.supplyExpired)||0);this.supplyTier=Math.max(0,Math.min(3,Math.floor(Number(s.supplyTier)||0)));this.supplyClaims=Array.isArray(s.supplyClaims)?s.supplyClaims.filter(k=>typeof k==='string').slice(0,4):[];this.machines=(s.m||s.machines||[]).filter(m=>Object.hasOwn(PRICES,m.kind)).map(m=>({...m,dir:m.dir??0,inventory:{ore:0,metal:0,gold:0,wet_sand:0,residue:0,burnt_residue:0,oil:0,fuel:0,crystal:0,...m.inventory},capacity:CAP[m.kind]??m.capacity??0,smartRoute:!!m.smartRoute,...(isPump(m)?{pumpClosed:m.pumpClosed===true}:{}),progress:m.progress||0,burn:m.burn||0,charge:m.charge||0,integrity:m.integrity??100,wear:m.wear||0,autoHold:false,lastAction:m.lastAction||'Ready'}));let pipeCount=0,supportCount=0;this.machines=this.machines.filter(m=>(!isPipe(m)||++pipeCount<=PIPE_LIMIT)&&(!isSupport(m)||++supportCount<=SUPPORT_LIMIT));for(const m of this.machines)if(isPipe(m))normalizePipe(m);this.credits=s.credits??s.money??600;this.ore=s.ore||0;this.metal=s.metal||0;this.gold=s.gold||0;this.rp=s.rp||0;this.up={drill:0,refining:0,energy:0,sifting:0,logistics:0,survey:0,petro:0,grid:0,stability:0,...s.up};this.autoSell=!!(s.autoSell??s.autosell);this.market=s.market||1;this.marketTime=s.marketTime||0;this.economy=new Economy(this.market);this.economy.restore(s.marketSnapshot);this.mined=s.mined||0;this.refined=s.refined||0;this.goldProduced=s.goldProduced||0;this.sifted=s.sifted||0;this.revenue=s.revenue||0;this.expenses=s.expenses||0;this.cycle=s.cycle||0;this.automated=s.automated||0;this.claimed=Array.isArray(s.claimed)?s.claimed:[];this.weather=s.weather!==false;this.pendingEvents=[];this.lastEvent='Calm';this.crystal=s.crystal||0;this.fuel=s.fuel||0;this.oil=s.oil||0;this.terrainDug=s.terrainDug||0;this.crystalMined=s.crystalMined||0;this.oilRefined=s.oilRefined||0;this.fuelBurned=s.fuelBurned||0;this.artifacts=s.artifacts||0;this.surveys=Array.isArray(s.surveys)?s.surveys:[];this.regionVisits=Array.isArray(s.regionVisits)?s.regionVisits:[];this.debt=s.debt||0;this.loans=s.loans||0;this.creative=s.creative===undefined?Array.isArray(s.m)||Array.isArray(s.machines):!!s.creative;this.world.blocks.fill(0);for(const m of this.machines){const key=m.x+','+m.y;if(isPipe(m)&&waterPlan.centerWater.has(key))m.pipeWater++;const to=isPump(m)?waterPlan.pumpMoves.get(key):null;if(to)this.world.set(to.x,to.y,fluidMaterial(m));this.world.block(m.x,m.y,true)}this.world.dirty=true}
}
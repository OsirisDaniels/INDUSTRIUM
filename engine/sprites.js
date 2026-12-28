// Alpha 0.27: procedural Phaser sprite-atlas for industrial machinery.
// The hand-drawn machine frames share the existing runtime texture atlas.
import {cameraView} from './motion.js?v=0480';
import {machineArt,isMachineAnimating} from "./machine-art.js?v=0510";
import {pipeCapacity,isTank,isValve,isOutlet,hydraulicKind} from '../js/pipes.js?v=0510';
import {ROTATABLE_MACHINES} from '../js/factory.js?v=0510';
const customKinds=Object.keys(machineArt);
const thermal=new Set(['furnace','kiln','combustor','refinery','distiller']);
const mining=new Set(['drill','deepdrill','crystaldrill','excavator','oilrig']);
const transport=new Set(['belt','filter','hopper','pump','condenser','cooler','pipe','pipeoutlet','pipevalve','watertank','oilpump','oilpipe','oiloutlet','oilvalve','oiltank','steampump','steampipe','steamoutlet','steamvalve','steamtank']);
const energy=new Set(['generator','wind','waterwheel','battery']);
const groups=['thermal','mining','transport','energy','general'];
const colors={thermal:0xe98665,mining:0xe3b66b,transport:0x74c9ce,energy:0x89e3b5,general:0xb4b7d5};
export function createIndustrialSprites(scene,factory){
 const atlasKey='industrium-industrial-051';
 if(!scene.textures.exists(atlasKey)){
  const g=scene.make.graphics({x:0,y:0},false);
  const atlas=document.createElement('canvas');atlas.width=32*5;atlas.height=32*(groups.length+customKinds.length);
  const ctx=atlas.getContext('2d');
  if(!ctx){g.destroy();return null}
  for(let row=0;row<groups.length;row++)for(let f=0;f<4;f++){
   const type=groups[row],x=f*32,y=row*32,col=colors[type],pulse=f%2;
   g.clear();g.fillStyle(0x091823,1);g.fillRoundedRect(2,2,28,28,4);
   g.lineStyle(1,0x547281,1);g.strokeRoundedRect(3,3,26,26,3);
   g.fillStyle(0x18343e,1);g.fillRect(5,6,22,20);
   g.fillStyle(col,1);g.fillRect(6,6,20,4);
   if(type==='thermal'){g.fillStyle(0xffa04e,.5+pulse*.35);g.fillRect(9,12,14,12);g.fillStyle(0xffdf91,1);g.fillTriangle(12,24,16,11+f,20,24)}
   else if(type==='mining'){g.fillStyle(col,1);g.fillTriangle(16,8+f,9,21,23,21);g.fillRect(12,21,8,5)}
   else if(type==='transport'){g.fillStyle(col,1);g.fillRect(7,14,18,4);g.fillStyle(0xd9faff,1);g.fillCircle(9+f*4,16,2)}
   else if(type==='energy'){g.lineStyle(2,col,1);g.strokeCircle(16,17,9);g.lineBetween(16,17,16+Math.cos(f*Math.PI/2)*8,17+Math.sin(f*Math.PI/2)*8)}
   else{g.fillStyle(col,1);g.fillRoundedRect(9,12,14,12,2);g.fillStyle(0xe4faff,1);g.fillRect(12+f%2,15,6,3)}
   g.generateTexture('__industrium_temp_027',32,32);
   const img=scene.textures.get('__industrium_temp_027').getSourceImage();
   ctx.drawImage(img,x,y);
   scene.textures.remove('__industrium_temp_027');
  }
  g.destroy();
  scene.textures.addCanvas(atlasKey,atlas);
  const tex=scene.textures.get(atlasKey);
  for(let row=0;row<groups.length;row++)for(let f=0;f<4;f++)tex.add(groups[row]+'-'+f,0,f*32,row*32,32,32);
  for(const [row,kind] of customKinds.entries()){
   const y=(groups.length+row)*32;
   for(let frame=0;frame<5;frame++){
    const x=frame*32;
    machineArt[kind]((rx,ry,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x+rx,y+ry,w,h)},frame);
    tex.add(kind+'-'+frame,0,x,y,32,32);
   }
  }
  tex.refresh();
 }
 const sprites=new Map();
 const typeOf=k=>thermal.has(k)?'thermal':mining.has(k)?'mining':transport.has(k)?'transport':energy.has(k)?'energy':'general';
 function draw(time,camera,quality='Balanced'){
  const fast=quality==='Fast'||quality==='Ultra',alive=new Set(),list=factory.machines||[];
  const {left,right,top,bottom}=camera?cameraView(camera,4,12):{left:0,right:240,top:0,bottom:160};
  const power=factory.power();
  for(let i=0;i<list.length;i++){
   const m=list[i];if(m.x<left||m.x>right||m.y<top||m.y>bottom)continue;
   const id=i;alive.add(id);
   let sp=sprites.get(id);if(!sp){sp=scene.add.image(0,0,atlasKey,'general-0').setDepth(5);sprites.set(id,sp)}
   const active=!m.autoHold&&!m.safetyHold&&m.integrity!==0;
   const custom=Object.hasOwn(machineArt,m.kind);
   const moving=active&&(!custom||isMachineAnimating(m,m.kind==='waterwheel'?{...power,waterFlow:factory.flowing(m.x,m.y)}:power));
   let frame=moving?(fast?(Math.floor(time/400+i)%2)*2:Math.floor(time/145+i)%4)+(custom?1:0):0;
   if(isValve(m))frame=m.valveClosed?0:Math.max(1,frame);if(isTank(m))frame=Math.max(0,Math.min(4,Math.ceil((m.pipeWater||0)*4/pipeCapacity(m))));
   const angle=ROTATABLE_MACHINES.has(m.kind)?(m.dir&3)*90:0;
   sp.setFrame((custom?m.kind:typeOf(m.kind))+'-'+frame).setPosition(m.x*4,m.y*4).setAngle(angle).setScale(m.kind==='support'?.45:hydraulicKind(m)==='pipe'?.5:isOutlet(m)||isValve(m)?.7:1).setAlpha(active?.96:.55).setVisible(true);
   if(m.integrity!=null&&m.integrity<35)sp.setTint(0xff9b86);else if(m.pipePressure>=60||isValve(m)&&m.valveClosed)sp.setTint(0xffc275);else sp.clearTint();
  }
  for(const [id,sp] of sprites)if(!alive.has(id)){sp.destroy();sprites.delete(id)}
 }
 function destroy(){for(const sp of sprites.values())sp.destroy();sprites.clear()}
 return{draw,destroy,count:()=>sprites.size};
}

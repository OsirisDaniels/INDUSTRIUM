import assert from 'node:assert/strict';
import {CATALOG} from '../js/catalog.js';
import {ROTATABLE_MACHINES} from '../js/factory.js';
import {machineArt,isMachineAnimating} from '../engine/machine-art.js';
import {createIndustrialSprites} from '../engine/sprites.js';
import {OUTFITS,POSES,FRAMES,engineerFrame,engineerPose,createEngineerSprite} from '../engine/engineer-sprite.js';
const paint=(w,h,draw)=>{const p=Array(w*h).fill('');draw((x,y,ww,hh,c)=>{assert([x,y,ww,hh].every(Number.isInteger));assert(x>=0&&y>=0&&ww>0&&hh>0&&x+ww<=w&&y+hh<=h,'sprite rectangle outside frame');assert(/^#[0-9a-f]{6}$/i.test(c));for(let yy=y;yy<y+hh;yy++)for(let xx=x;xx<x+ww;xx++)p[yy*w+xx]=c});return p.join('|')};
assert.deepEqual(Object.keys(machineArt).sort(),Object.keys(CATALOG).sort());
const idle=new Set();
for(const [k,draw] of Object.entries(machineArt)){const frames=Array.from({length:5},(_,i)=>paint(32,32,r=>draw(r,i)));assert(frames[0].replaceAll('|','').length>100);idle.add(frames[0]);if(k!=='support')assert(new Set(frames).size>=2,k+' has no distinct active frame')}
assert.equal(idle.size,Object.keys(CATALOG).length);
for(const style of Object.keys(OUTFITS)){const walk=Array.from({length:FRAMES},(_,i)=>paint(32,40,r=>engineerFrame(r,style,'walk',i)));assert.equal(new Set(walk).size,6);assert.notEqual(paint(32,40,r=>engineerFrame(r,style,'rise',0)),paint(32,40,r=>engineerFrame(r,style,'fall',0)));for(const pose of POSES)for(let f=0;f<FRAMES;f++)paint(32,40,r=>engineerFrame(r,style,pose,f))}
assert(isMachineAnimating({kind:'pipe',pipeWater:1},{}));assert(!isMachineAnimating({kind:'pipe',pipeWater:1,pipeBurst:true},{}));assert(isMachineAnimating({kind:'pipeoutlet',pipeWater:0,lastAction:'Water discharged'},{}));assert(!isMachineAnimating({kind:'pump',pumpClosed:true,lastAction:'Pumping water'},{online:true}));assert(isMachineAnimating({kind:'belt',lastAction:'Sending ore'},{online:false}));assert(!isMachineAnimating({kind:'drill',lastAction:'Mining ore'},{online:false}));assert(isMachineAnimating({kind:'drill',lastAction:'Mining ore'},{online:true}));assert(!isMachineAnimating({kind:'support'},{}));
const p={x:4,y:10,face:1,health:100,grounded:true,moving:true,style:'mechanic'};
assert.equal(engineerPose(p,99,10,0,'Balanced').frame,1);assert.equal(engineerPose(p,180,10,0,'Fast').frame,2);assert.equal(engineerPose({...p,grounded:false,y:9},100,10,0,'Balanced').state,'rise');assert.equal(engineerPose({...p,grounded:false,y:11},100,10,0,'Balanced').state,'fall');assert.equal(engineerPose(p,100,10,200,'Balanced').state,'hurt');
function fakeScene(){const textures=new Map(),images=[],makeTexture=()=>({frames:new Set(),add(k){this.frames.add(k)},getSourceImage(){return{}},refresh(){}});const manager={exists:k=>textures.has(k),get:k=>textures.get(k),remove:k=>textures.delete(k),addCanvas:k=>{const t=makeTexture();textures.set(k,t);return t}};
 const g=new Proxy({}, {get(_,name){if(name==='generateTexture')return k=>textures.set(k,makeTexture());return ()=>g}});
 const scene={textures:manager,make:{graphics:()=>g},add:{image(x,y,key,frame){const sp={frame,key,dead:false,angle:0,setFrame(k){assert(textures.get(key).frames.has(k),k);this.frame=k;return this},setPosition(x,y){this.x=x;this.y=y;return this},setAngle(a){this.angle=a;return this},setFlipX(v){this.flip=v;return this},destroy(){this.dead=true}};for(const method of ['setDepth','setScale','setAlpha','setVisible','setTint','clearTint'])sp[method]=()=>sp;images.push(sp);return sp}}};return {scene,textures,images}}
const previousDocument=globalThis.document;
try{
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}})})};
 const {scene,textures,images}=fakeScene(),machines=[...ROTATABLE_MACHINES].map((kind,i)=>({kind,x:i*5+3,y:10,dir:i%4,lastAction:'Sending ore',integrity:100}));
 machines.push({kind:'support',x:250,y:5,integrity:100});
 const factory={machines,power:()=>({online:true}),flowing:()=>true};
 const sprites=createIndustrialSprites(scene,factory);sprites.draw(145,null,'Balanced');
 assert.equal(sprites.count(),ROTATABLE_MACHINES.size);assert.equal(textures.get('industrium-industrial-051').frames.size,5*Object.keys(CATALOG).length+5*4);
 for(let i=0;i<ROTATABLE_MACHINES.size;i++){assert.equal(images[i].angle,i%4*90);assert(images[i].frame.startsWith(machines[i].kind+'-'))}
 sprites.draw(400,{scrollX:900,scrollY:0,width:40,height:40,zoom:1},'Fast');assert.equal(sprites.count(),0);sprites.destroy();
 const valves=[{kind:'pipevalve',x:15,y:10,dir:1,valveClosed:true,pipeWater:2,integrity:100},{kind:'watertank',x:22,y:10,pipeWater:16,integrity:100}];const waterSprites=createIndustrialSprites(scene,{machines:valves,power:()=>({online:true}),flowing:()=>true});waterSprites.draw(145,null);assert.equal(images.at(-2).frame,'pipevalve-0');assert.equal(images.at(-1).frame,'watertank-2');valves[0].valveClosed=false;valves[1].pipeWater=32;waterSprites.draw(300,null);assert.notEqual(images.at(-2).frame,'pipevalve-0');assert.equal(images.at(-1).frame,'watertank-4');waterSprites.destroy();
 const oil=[{kind:'oilvalve',x:15,y:10,dir:1,valveClosed:true,pipeWater:2,integrity:100},{kind:'oiltank',x:22,y:10,pipeWater:16,integrity:100}];const oilSprites=createIndustrialSprites(scene,{machines:oil,power:()=>({online:true}),flowing:()=>true});oilSprites.draw(145,null);assert.equal(images.at(-2).frame,'oilvalve-0');assert.equal(images.at(-1).frame,'oiltank-2');oil[0].valveClosed=false;oil[1].pipeWater=32;oilSprites.draw(300,null);assert.notEqual(images.at(-2).frame,'oilvalve-0');assert.equal(images.at(-1).frame,'oiltank-4');oilSprites.destroy();
 assert(isMachineAnimating({kind:'oiloutlet',pipeWater:0,lastAction:'Oil discharged'},{}));assert(!isMachineAnimating({kind:'oilpump',pumpClosed:true,lastAction:'Pumping oil'},{online:true}));
 const steam=[{kind:'steamvalve',x:15,y:10,dir:1,valveClosed:true,pipeWater:2,integrity:100},{kind:'steamtank',x:22,y:10,pipeWater:16,integrity:100}];const steamSprites=createIndustrialSprites(scene,{machines:steam,power:()=>({online:true}),flowing:()=>true});steamSprites.draw(145,null);assert.equal(images.at(-2).frame,'steamvalve-0');assert.equal(images.at(-1).frame,'steamtank-2');steam[0].valveClosed=false;steam[1].pipeWater=32;steamSprites.draw(300,null);assert.notEqual(images.at(-2).frame,'steamvalve-0');assert.equal(images.at(-1).frame,'steamtank-4');steamSprites.destroy();
 assert(isMachineAnimating({kind:'steamoutlet',pipeWater:0,lastAction:'Steam discharged'},{}));assert(!isMachineAnimating({kind:'steampump',pumpClosed:true,lastAction:'Pumping steam'},{online:true}));
 const a=createEngineerSprite(scene,p);a.update(100,'Balanced');const avatar=images.at(-1);assert.equal(avatar.frame,'mechanic-walk-1');p.face=-1;p.grounded=false;p.y=9;a.update(200);assert.equal(avatar.frame,'mechanic-rise-0');assert(avatar.flip);assert.equal(avatar.y,19);p.health=80;a.update(250);assert(avatar.frame.startsWith('mechanic-hurt-'));a.destroy();assert(avatar.dead);
 globalThis.document={createElement:()=>({getContext:()=>null})};
 const fresh=fakeScene().scene;assert.equal(createIndustrialSprites(fresh,factory),null);assert.equal(createEngineerSprite(fresh,p),null);
}finally{globalThis.document=previousDocument}
console.log('Alpha 0.43 authored atlas, activity, direction, pose, culling and fallback checks passed');

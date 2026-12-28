// Presentation only. Phaser scroll is center minus HALF UNZOOMED viewport,
// not the left edge of the visible world. None of these values feed physics.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const WORLD_PIXELS={width:960,height:640};
export function damp(current,target,dt,halfLife=75){
 if(!Number.isFinite(current))return target;
 const ms=clamp(Number(dt)||0,0,50),v=target+(current-target)*Math.pow(.5,ms/Math.max(1,halfLife));
 return Math.abs(v-target)<.003?target:v;
}
export function cameraPose(camera){
 return {x:camera.scrollX+camera.width/2,y:camera.scrollY+camera.height/2,zoom:camera.zoom,width:camera.width,height:camera.height,screenX:camera.x||0,screenY:camera.y||0}
}
export function clampPose(p,bounds=WORLD_PIXELS){
 const z=clamp(p.zoom,.65,4.5),hw=p.width/(2*z),hh=p.height/(2*z);
 return {...p,zoom:z,x:hw*2>=bounds.width?bounds.width/2:clamp(p.x,hw,bounds.width-hw),y:hh*2>=bounds.height?bounds.height/2:clamp(p.y,hh,bounds.height-hh)}
}
export function cameraView(camera,scale=1,pad=0){
 const p=cameraPose(camera),hw=p.width/(2*p.zoom),hh=p.height/(2*p.zoom);
 return {left:(p.x-hw)/scale-pad,right:(p.x+hw)/scale+pad,top:(p.y-hh)/scale-pad,bottom:(p.y+hh)/scale+pad}
}
export function screenToWorld(p,screenX,screenY){return {x:p.x+(screenX-p.screenX-p.width/2)/p.zoom,y:p.y+(screenY-p.screenY-p.height/2)/p.zoom}}
export function panPose(p,dx,dy,bounds=WORLD_PIXELS){return clampPose({...p,x:p.x-dx/p.zoom,y:p.y-dy/p.zoom},bounds)}
export function pinchPose(p,previous,next,bounds=WORLD_PIXELS){
 if(previous.distance<=4||next.distance<=4)return clampPose(p,bounds);
 const anchor=screenToWorld(p,previous.x,previous.y),zoom=clamp(p.zoom*next.distance/previous.distance,.65,4.5);
 return clampPose({...p,zoom,x:anchor.x-(next.x-p.screenX-p.width/2)/zoom,y:anchor.y-(next.y-p.screenY-p.height/2)/zoom},bounds)
}
export function followPose(p,x,y,dt,snap=false,bounds=WORLD_PIXELS){
 return clampPose({...p,x:snap?x:damp(p.x,x,dt,75),y:snap?y:damp(p.y,y,dt,75)},bounds)
}
export function applyCameraPose(camera,p){
 if(camera.zoom!==p.zoom)camera.setZoom(p.zoom);const sx=p.x-camera.width/2,sy=p.y-camera.height/2;if(camera.scrollX!==sx||camera.scrollY!==sy)camera.setScroll(sx,sy);
 // Keep midPoint coherent for status and other readers BEFORE Phaser preRender.
 camera.midPoint?.set?.(p.x,p.y);return p;
}
export function viewNeedsRefresh(previous,next,threshold=16){
 if(!previous)return true;
 return next.left<previous.left-threshold||next.right>previous.right+threshold||next.top<previous.top-threshold||next.bottom>previous.bottom+threshold;
}
// The player steps every render frame already. Do not interpolate horizontal
// position behind input, or airborne motion behind jump/collision. Only ease
// a small downward step while grounded; cap visual separation to 0.6 cell.
export function createEngineerMotion(){
 let pose=null,previous=null;
 function reset(p){pose={x:p.x,y:p.y,snapped:true};previous={x:p.x,y:p.y,grounded:!!p.grounded,respawns:p.respawns||0};return {...pose}}
 function update(p,dt){
  if(!previous||Math.abs(p.x-previous.x)>3||Math.abs(p.y-previous.y)>3||(p.respawns||0)!==previous.respawns)return reset(p);
  let y=p.y;
  if(p.grounded&&previous.grounded&&p.y>=pose.y&&p.y-pose.y<=1.25)y=Math.max(p.y-.6,damp(pose.y,p.y,dt,28));
  pose={x:p.x,y,snapped:false};previous={x:p.x,y:p.y,grounded:!!p.grounded,respawns:p.respawns||0};return {...pose}
 }
 return {reset,update,get pose(){return pose?{...pose}:null}}
}

// Alpha 0.52: optional terrain-only refraction and heat displacement.
// The source is the already-painted terrain canvas, not the scene framebuffer.
// Pack the source and mask side by side so one WebGL sampler remains feedback-safe.
import {W,H,T} from '../js/world.js?v=080-frontiers-final';
export const REFRACTION_KEY='industrium-terrain-refraction-052',REFRACTION_PIPELINE='industrium-terrain-displacement-052';
export const REFRACTION_PIXEL_BUDGET=1000000,REFRACTION_ATLAS_WIDTH=W*2,REFRACTION_ATLAS_HEIGHT=H;
export const REFRACTION_MAX_OFFSET=1; // each component, in terrain cells (4 world pixels)
const CODE=Object.freeze({[T.AIR]:32,[T.WATER]:64,[T.OIL]:96,[T.LAVA]:128,[T.STEAM]:192});
export const refractionCode=t=>CODE[t]||0;
export function heatMaskAt(grid,x,y,width=W,height=H){
 if(grid[y*width+x]!==T.AIR)return 0;
 // Limited plume immediately above real hot material; no distortion of solids, acid, or ordinary sky.
 for(let dy=1;dy<=3&&y+dy<height;dy++)for(let dx=-1;dx<=1;dx++){
  if(x+dx<0||x+dx>=width)continue;
  const t=grid[(y+dy)*width+x+dx];if(t===T.LAVA||t===T.STEAM)return 4-dy;
 }
 return 0
}
export function writeRefractionMask(grid,data,width=W,height=H){
 if(grid.length!==width*height||data.length!==grid.length*4)throw Error('Invalid refraction mask size');
 let affected=0;
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  const code=refractionCode(grid[i]),heat=code===32?heatMaskAt(grid,x,y,width,height):0;
  if(code>32||heat)affected++;
  const j=i*4;data[j]=code;data[j+1]=heat*85;data[j+2]=0;data[j+3]=255
 }
 return affected
}
export function refractionState({requested=false,available=false,failed=false,quality='Balanced',battery=false,effects=true,hidden=false,width=0,height=0}={}){
 if(failed)return 'Fallback';
 if(!available)return 'Unavailable';
 if(!requested)return 'Off';
 if(!effects||battery||hidden||quality==='Fast'||quality==='Ultra'||width*height>REFRACTION_PIXEL_BUDGET)return 'Standby';
 return 'Active'
}
export const REFRACTION_FRAGMENT=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform float uTime;
varying vec2 outTexCoord;
varying vec4 outTint;
const vec2 atlas=vec2(480.0,160.0);
const vec2 dimensions=vec2(240.0,160.0);
vec2 safeCell(vec2 p){return clamp(floor(p),vec2(0.0),dimensions-1.0);}
vec4 maskAt(vec2 p){return texture2D(uMainSampler,(safeCell(p)+vec2(240.5,0.5))/atlas);}
float codeOf(vec4 m){return floor(m.r*255.0+0.5);}
void main(){
 vec2 p=outTexCoord*atlas;
 vec2 cell=safeCell(p);
 vec4 m=maskAt(cell);
 float code=codeOf(m);
 vec2 offset=vec2(0.0);
 if(code==64.0){
   // Water waves: relatively quick transverse ripple.
   offset=vec2(0.86*sin(cell.y*0.57+uTime*2.1),0.32*cos(cell.x*0.29+uTime*1.4));
 }else if(code==96.0){
   // Viscous oil: smaller and slower than the water wave.
   offset=vec2(0.54*sin(cell.y*0.32+uTime*0.86),0.24*cos(cell.x*0.19-uTime*0.78));
 }else if(code==128.0){
   offset=vec2(0.74*sin(cell.y*0.64-uTime*2.4),0.28*sin(cell.x*0.43+uTime*1.2));
 }else if(code==192.0){
   // Rising steam shimmer, separate from the liquid profiles.
   offset=vec2(0.91*sin(cell.y*0.51+uTime*2.8),0.35*cos(cell.x*0.31-uTime*1.5));
 }else if(code==32.0&&m.g>0.0){
   offset=m.g*vec2(0.84*sin(cell.y*0.83-uTime*2.8+cell.x*0.31),0.22*cos(cell.x*0.44-uTime));
 }else{
   gl_FragColor=vec4(0.0);return;
 }
 vec2 samplePoint=clamp(p+clamp(offset,vec2(-1.0),vec2(1.0)),vec2(0.001),dimensions-vec2(0.001));
 vec2 sampleCell=safeCell(samplePoint);
 // Never pull a solid, another fluid, acid or a hazard boundary into this cell.
 // Heat plumes may borrow ordinary AIR but cannot alter the ordinary AIR destination pixels.
 if(codeOf(maskAt(sampleCell))!=code||all(equal(sampleCell,cell))){
   gl_FragColor=vec4(0.0);return;
 }
 // Sample the exact neighboring painted terrain texel, with no tint or invented color.
 vec3 sampleColor=texture2D(uMainSampler,(sampleCell+vec2(0.5))/atlas).rgb;
 gl_FragColor=vec4(sampleColor*outTint.a,outTint.a);
}`;
export function createTerrainRefraction(scene,source,paintedGrid,scale,Phaser){
 const renderer=scene?.game?.renderer,canvas=scene?.game?.canvas,gl=renderer?.gl;
 const available=!!(Phaser?.WEBGL===renderer?.type&&gl&&renderer.pipelines&&source);
 let layer=null,texture=null,pixels=null,pipeline=null,failed=false,active=false,state=available?'Off':'Unavailable',time=0,affected=0,uploads=0;
 function hide(){active=false;layer?.setVisible(false)}
 function fail(){failed=true;state='Fallback';hide()}
 const lost=()=>fail();
 canvas?.addEventListener('webglcontextlost',lost);
 function release(){
  try{layer?.destroy()}catch(_){}layer=null;
  try{if(texture)scene.textures.remove(REFRACTION_KEY)}catch(_){}texture=null;pixels=null;
  try{if(renderer?.pipelines?.has(REFRACTION_PIPELINE))renderer.pipelines.remove(REFRACTION_PIPELINE);pipeline?.destroy()}catch(_){}pipeline=null
 }
 function prepare(){
  if(layer)return true;
  try{
   if(gl.isContextLost())throw Error('Context lost');
   class DisplacementPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline{
    constructor(game){super({game,fragShader:REFRACTION_FRAGMENT})}
    onBind(){this.set1f('uTime',(time%60000)/1000)}
   }
   pipeline=new DisplacementPipeline(scene.game);renderer.pipelines.add(REFRACTION_PIPELINE,pipeline);
   const program=pipeline?.currentShader?.program?.webGLProgram;
   if(!program||!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Refraction shader link failed');
   const c=document.createElement('canvas');c.width=REFRACTION_ATLAS_WIDTH;c.height=REFRACTION_ATLAS_HEIGHT;
   texture=scene.textures.addCanvas(REFRACTION_KEY,c);
   if(!texture?.add('terrain',0,0,0,W,H))throw Error('Terrain atlas frame unavailable');
   if(Phaser?.Textures?.FilterMode?.NEAREST!==undefined)texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
   pixels=texture.getContext().createImageData(W,H);
   layer=scene.add.image(0,0,REFRACTION_KEY,'terrain').setOrigin(0,0).setScale(scale).setDepth(0.5).setVisible(false);
   layer.setName?.(REFRACTION_KEY);
   layer.setPipeline(REFRACTION_PIPELINE);
   if(layer.pipeline!==pipeline)throw Error('Refraction shader unavailable');
   return true
  }catch(e){fail();release();return false}
 }
 function sync(){
  if(!active||!pixels||!texture)return false;
  try{
   const grid=paintedGrid();
   if(!grid){layer.setVisible(false);return false}
   const ctx=texture.getContext();
   affected=writeRefractionMask(grid,pixels.data);
   if(!affected){layer.setVisible(false);return false}
   ctx.imageSmoothingEnabled=false;
   ctx.drawImage(source.getSourceImage(),0,0,W,H);
   ctx.putImageData(pixels,W,0);
   texture.refresh();uploads++;layer.setVisible(true);return true
  }catch(e){fail();return false}
 }
 function update(now,options={}){
  time=Number.isFinite(now)?now:0;
  if(available&&gl.isContextLost())fail();
  const width=Math.max(renderer?.width||0,gl?.drawingBufferWidth||0),height=Math.max(renderer?.height||0,gl?.drawingBufferHeight||0);
  state=refractionState({...options,available,failed,width,height});
  if(state!=='Active'){if(active)hide();return state}
  if(!active){
   if(!prepare())return state;
   active=true;sync()
  }
  return state
 }
 function destroy(){hide();canvas?.removeEventListener('webglcontextlost',lost);release()}
 scene?.events?.once('shutdown',destroy);
 return {update,sync,destroy,get state(){return state},get active(){return active},get affected(){return affected},get uploads(){return uploads}}
}

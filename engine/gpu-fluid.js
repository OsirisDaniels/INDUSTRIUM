// Alpha 0.44: optional material-mask GPU lighting. Purely render-side; not refraction.
import {W,H,T} from '../js/world.js?v=080-frontiers-final';
export const GPU_KEY='industrium-fluid-glow-044', MASK_KEY='industrium-fluid-mask-044';
export const GPU_PIXEL_BUDGET=2400000;
// Red is an exact material code; green marks an exposed upper fluid edge.
// Opaque input texels avoid browser premultiplication changing the mask's codes.
export function materialCode(t){return t===T.AIR?32:t===T.WATER?64:t===T.OIL?96:t===T.LAVA?128:t===T.ACID?160:0}
export function writeMaterialMask(grid,data,width=W,height=H){
 let changed=false;
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  const code=materialCode(grid[i]),edge=code>=64&&(y===0||grid[i-width]!==grid[i])?255:0,j=i*4;
  if(data[j]!==code||data[j+1]!==edge||data[j+2]!==0||data[j+3]!==255){data[j]=code;data[j+1]=edge;data[j+2]=0;data[j+3]=255;changed=true}
 }
 return changed;
}
export function gpuState({requested=false,available=false,failed=false,quality='Balanced',battery=false,effects=true,hidden=false,width=0,height=0}={}){
 if(failed)return 'Fallback';
 if(!available)return 'Unavailable';
 if(!requested)return 'Off';
 if(!effects||battery||hidden||quality==='Fast'||quality==='Ultra'||width*height>GPU_PIXEL_BUDGET)return 'Standby';
 return 'Active';
}
export const FRAG_SHADER=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform float uTime;
varying vec2 outTexCoord;
varying vec4 outTint;
void main(){
 vec2 cell=floor(outTexCoord*vec2(240.0,160.0));
 vec4 m=texture2D(uMainSampler,outTexCoord);
 float code=floor(m.r*255.0+0.5);
 float phase=uTime*1.7+cell.x*0.19+cell.y*0.11;
 float wave=0.5+0.5*sin(phase);
 float edge=m.g;
 float strength=0.0;
 vec3 color=vec3(0.0);
 if(code>15.0&&code<48.0){
   // Very faint daylight shafts in open space; vanishes underground.
   float beam=pow(max(0.0,sin(cell.x*0.105+cell.y*0.018+uTime*0.12)),8.0);
   strength=0.045*beam*(1.0-smoothstep(28.0,82.0,cell.y));
   color=vec3(0.43,0.72,0.89);
 }else if(code>48.0&&code<80.0){
   // Water: cool blue animated surface sheen and very subtle interior ripple.
   strength=0.025+0.035*wave+edge*(0.035+0.09*wave);
   color=vec3(0.51,0.90,1.0);
 }else if(code>80.0&&code<112.0){
   // Oil: muted violet / gold film, rather than bright blue water.
   strength=0.025+0.035*wave+edge*0.065;
   color=mix(vec3(0.52,0.39,0.80),vec3(0.94,0.68,0.36),wave);
 }else if(code>112.0&&code<144.0){
   // Lava: warm emissive pulse; solid hazards are never blurred.
   strength=0.045+0.07*wave+edge*0.055;
   color=vec3(1.0,0.62,0.23);
 }else if(code>144.0&&code<176.0){
   // Acid remains recognizably green.
   strength=0.020+edge*(0.055+0.045*wave);
   color=vec3(0.73,1.0,0.38);
 }
 float a=clamp(strength,0.0,0.20)*outTint.a;
 gl_FragColor=vec4(color*a,a);
}`;
export function createGPUFluidEffects(scene,world,scale,Phaser){
 const renderer=scene?.game?.renderer,canvas=scene?.game?.canvas,gl=renderer?.gl;
 let layer=null,mask=null,pixels=null,pipeline=null,failed=false,available=!!(Phaser?.WEBGL===renderer?.type&&gl&&renderer.pipelines),state=available?'Off':'Unavailable',time=0,active=false;
 // No GPU resources are allocated until opted in and the quality budget allows it.
 function hide(){active=false;layer?.setVisible(false)}
 function fail(){failed=true;state='Fallback';hide()}
 function lost(){fail()}
 canvas?.addEventListener('webglcontextlost',lost);
 function prepare(){
  if(layer)return true;
  try{
   if(gl.isContextLost())throw Error('WebGL context lost');
   class GlowPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline{
    constructor(game){super({game,fragShader:FRAG_SHADER})}
    onBind(){this.set1f('uTime',(time%60000)/1000)}
   }
   pipeline=new GlowPipeline(scene.game);renderer.pipelines.add(GPU_KEY,pipeline);
   const program=pipeline?.currentShader?.program?.webGLProgram;
   if(!program||!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Fluid shader link failed');
   const c=document.createElement('canvas');c.width=W;c.height=H;
   mask=scene.textures.addCanvas(MASK_KEY,c);
   pixels=mask.getContext().createImageData(W,H);
   layer=scene.add.image(0,0,MASK_KEY).setOrigin(0,0).setScale(scale).setDepth(1).setVisible(false);
   layer.setPipeline(GPU_KEY);
   if(layer.pipeline!==pipeline)throw Error('Fluid shader unavailable');
   return true
  }catch(e){fail();try{renderer.pipelines.remove(GPU_KEY);pipeline?.destroy()}catch(_){}pipeline=null;return false}
 }
 function sync(){
  if(!active||!mask||!pixels)return false;
  try{if(writeMaterialMask(world.grid,pixels.data)){mask.getContext().putImageData(pixels,0,0);mask.refresh();return true}}catch(e){fail()}
  return false
 }
 function update(now,options={}){
  time=Number.isFinite(now)?now:0;
  if(available&&gl.isContextLost())fail();
  const next=gpuState({...options,available,failed,width:renderer?.width||0,height:renderer?.height||0});
  state=next;
  if(next!=='Active'){if(active)hide();return state}
  if(!active){
   if(!prepare())return state;
   active=true;sync();if(active)layer.setVisible(true);
  }
  return state
 }
 function destroy(){hide();canvas?.removeEventListener('webglcontextlost',lost);layer?.destroy();if(mask)scene.textures.remove(MASK_KEY);if(pipeline&&renderer.pipelines?.has(GPU_KEY)){renderer.pipelines.remove(GPU_KEY);pipeline.destroy()}}
 scene?.events?.once('shutdown',destroy);
 return {update,sync,destroy,get state(){return state},get active(){return active}};
}

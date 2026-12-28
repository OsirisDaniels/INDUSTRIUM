// Authored 32×40 engineer atlas: three outfits, six walk poses and directional flight.
export const OUTFITS={
 engineer:{coat:'#75cba7',shade:'#3c8576',helmet:'#e8cf83',glint:'#fff1b4'},
 surveyor:{coat:'#86bce7',shade:'#4d779f',helmet:'#b4d8ed',glint:'#e7faff'},
 mechanic:{coat:'#e4b778',shade:'#a77a4b',helmet:'#d89c61',glint:'#ffe3aa'}
};
export const POSES=['idle','walk','rise','fall','hurt'];
export const FRAMES=6;
export function engineerFrame(r,style,state,f){
 const o=OUTFITS[style]||OUTFITS.engineer,walk=state==='walk',air=state==='rise'||state==='fall';
 const phase=walk?[-3,-2,1,3,2,-1][f]:0, bob=walk?[0,-1,0,0,-1,0][f]:state==='rise'?-2:state==='fall'?1:state==='idle'&&f===3?1:0;
 const bodyY=18+bob,headY=6+bob,hurt=state==='hurt';
 // Rear leg and arm are darker to read clearly against the foreground silhouette.
 r(12-phase,27+bob,4,air?6:8,'#294653');r(11-phase,air?33+bob:35,6,3,'#122d3b');
 r(8,bodyY+2+phase,4,9,'#ad895d');r(8,bodyY+7+phase,4,3,'#d2bd91');
 r(10,bodyY,12,12,'#163846');r(11,bodyY+1,10,10,hurt?'#d47772':o.coat);
 r(11,bodyY+2,3,7,o.shade);r(11,bodyY+9,10,2,'#e7c989');
 // Utility pack, high-vis stripe, and forward tool arm.
 r(7,bodyY+1,4,9,'#406371');r(7,bodyY+2,2,6,'#8da9a5');
 r(21,bodyY+2-phase-(air?3:0),4,8,'#c59d6b');r(22,bodyY+7-phase-(air?3:0),4,3,'#e6cda0');
 r(17+phase,27+bob,4,air?5:8,'#557482');r(16+phase,air?32+bob:35,7,3,'#1c3541');
 r(12,headY+4,10,9,'#d9ae78');r(10,headY+1,14,6,o.helmet);r(12,headY,9,2,o.glint);r(9,headY+6,16,2,o.glint);
 r(14,headY+8,10,5,'#17303c');r(20,headY+9,3,2,hurt?'#ff9586':'#9fe8e9');
 if(style==='surveyor')r(8,headY+5,2,3,'#96f2d9');
 if(style==='mechanic')r(8,bodyY+4,3,3,'#e8c56e');
}
export function engineerPose(player,time,previousY,hurtUntil,quality){
 const state=time<hurtUntil?'hurt':!player.grounded?(player.y<previousY?'rise':'fall'):player.moving?'walk':'idle';
 const slow=quality==='Fast'||quality==='Ultra';
 const f=state==='walk'?(slow?Math.floor(time/180)%3*2:Math.floor(time/95)%FRAMES):state==='idle'?(slow?0:Math.floor(time/480)%FRAMES):state==='hurt'?Math.floor(time/120)%2:0;
 return {state,frame:f,style:OUTFITS[player.style]?player.style:'engineer'};
}
export function createEngineerSprite(scene,player){
 const key='engineer-043',styles=Object.keys(OUTFITS);
 if(!scene.textures.exists(key)){
  const canvas=document.createElement('canvas');canvas.width=32*FRAMES;canvas.height=40*styles.length*POSES.length;
  const c=canvas.getContext('2d');if(!c)return null;
  for(let s=0;s<styles.length;s++)for(let a=0;a<POSES.length;a++)for(let f=0;f<FRAMES;f++){
   const x=f*32,y=(s*POSES.length+a)*40;
   engineerFrame((rx,ry,w,h,color)=>{c.fillStyle=color;c.fillRect(x+rx,y+ry,w,h)},styles[s],POSES[a],f)
  }
  const tex=scene.textures.addCanvas(key,canvas);
  for(let s=0;s<styles.length;s++)for(let a=0;a<POSES.length;a++)for(let f=0;f<FRAMES;f++)tex.add(styles[s]+'-'+POSES[a]+'-'+f,0,f*32,(s*POSES.length+a)*40,32,40);
 }
 const sprite=scene.add.image(0,0,key,'engineer-idle-0').setDepth(8);
 let previousHealth=player.health,previousY=player.y,hurtUntil=0,lastFrame=null,lastX=null,lastY=null,lastFlip=null;
 function update(time,quality='Balanced',visual=player){
  if(player.health<previousHealth)hurtUntil=time+400;else if(time<hurtUntil-400)hurtUntil=0;
  previousHealth=player.health;
  const {state,frame,style}=engineerPose(player,time,previousY,hurtUntil,quality);previousY=player.y;
  const key=style+'-'+state+'-'+frame,x=visual.x*4,y=visual.y*4-17,flip=player.face<0;
  if(key!==lastFrame){sprite.setFrame(key);lastFrame=key}if(x!==lastX||y!==lastY){sprite.setPosition(x,y);lastX=x;lastY=y}if(flip!==lastFlip){sprite.setFlipX(flip);lastFlip=flip}
 }
 function reset(time=0,quality='Balanced',visual=player){previousHealth=player.health;previousY=player.y;hurtUntil=0;lastFrame=lastX=lastY=lastFlip=null;update(time,quality,visual)}
 return{update,reset,destroy:()=>sprite.destroy()};
}

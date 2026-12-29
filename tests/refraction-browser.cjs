const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const KEY='industrium-terrain-refraction-052', SAVE='industrium-phaser-engine-v1';
(async()=>{
 const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://127.0.0.1').pathname.slice(1);try{
  res.setHeader('Content-Type',p.endsWith('.js')||p.endsWith('.mjs')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');
  if(p==='engine/phaser.min.js'){res.end(fs.readFileSync(process.env.PHASER_FILE));return}
  let content=fs.readFileSync(path.join(process.cwd(),p));
  if(p==='engine/index.html')content=content.toString().replace('<script src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js"></script>','<script src="./phaser.min.js"></script><script>(()=>{const Original=Phaser.Game;Phaser.Game=function(config){const g=new Original(config);window.__refractionGame=g;return g};Phaser.Game.prototype=Original.prototype})()</script>');
  res.end(content)
 }catch(e){res.writeHead(404);res.end('Missing '+p)}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const url='http://127.0.0.1:'+server.address().port+'/engine/index.html';
 const errors=[];
 const create=async(canvasOnly=false)=>{
  const ctx=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({canvasOnly,saveKey})=>{
   if(canvasOnly){const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return /^webgl|^experimental-webgl/.test(kind)?null:get.call(this,kind,...args)}}
   const grid=Array.from({length:240*160},(_,i)=>Math.floor(i/240)>=100?3:0);
   // Separated fluid pockets, textured interiors, acid and ordinary stone/air controls.
   const box=(x0,x1,y0,y1,type,lo,hi)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)grid[y*240+x]=x===x0||x===x1||y===y0||y===y1?3:(y>=lo&&y<=hi?type:0)};
   box(94,109,50,73,2,55,72);box(112,126,50,73,17,55,72);
   box(129,144,50,73,13,62,72);box(94,109,77,96,7,78,93);
   box(112,126,77,89,20,78,88);
   for(let y=80;y<=92;y++)for(let x=132;x<=143;x++)grid[y*240+x]=3;
   localStorage.setItem('industrium-performance','balanced');localStorage.setItem('industrium-sound','off');
   localStorage.setItem(saveKey,JSON.stringify({grid,seed:142,factory:{credits:5000,weather:false,mined:25,m:[{kind:'generator',x:136,y:110}]},player:{x:120,y:99,follow:false,health:100,stamina:100,style:'engineer'}}));
  },{canvasOnly,saveKey:SAVE});
  await page.goto(url);await page.locator('#viewport canvas').waitFor({timeout:25000});
  await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hide')&&window.__refractionGame);
  await page.locator('#menuResume').tap();await page.locator('#pause').tap();
  assert.equal(await page.locator('#pause').textContent(),'Resume');
  await page.locator('#home').tap();await page.waitForTimeout(250);
  await page.locator('#menuOpen').tap();await page.locator('[data-menu-action=settings]').tap();await page.locator('#menuPlay').tap();await page.locator('#pause').tap();assert.equal(await page.locator('#pause').textContent(),'Resume');
  const group=page.locator('details').filter({has:page.locator('summary',{hasText:'Graphics and performance'})});
  if(!await group.evaluate(el=>el.open))await group.locator('summary').tap();
  const toggle=page.locator('#refractionToggle'),status=page.locator('#refractionStatus');
  await toggle.waitFor({state:'visible',timeout:10000});
  if(canvasOnly){assert.match(await status.textContent(),/Unavailable|Fallback/i);assert(await toggle.isDisabled());return {ctx,page,toggle,status}}
  assert.match(await toggle.textContent(),/Refraction Off/i);assert.match(await status.textContent(),/disabled by default/i);
  assert.match(await page.locator('#gpuEffects').textContent(),/GPU Off/);
  // Disable optional hybrid overlays while preserving effects eligibility; no terrain mutation.
  if(/On/.test(await page.locator('#hybridToggle').textContent()))await page.locator('#hybridToggle').tap();
  await page.waitForTimeout(250);
  return {ctx,page,toggle,status};
 };
 const waitState=async(page,re)=>page.waitForFunction(({source,flags})=>new RegExp(source,flags).test(document.getElementById('refractionStatus')?.textContent||''),{source:re.source,flags:re.flags},{timeout:6000});
 const active=async(page)=>{await waitState(page,/WebGL active.*terrain-only refraction/i);assert(await page.evaluate(k=>window.__refractionGame.scene.getScene('FactoryWorld').children.list.some(o=>o.texture?.key===k&&o.visible&&o.depth===.5),KEY),'terrain-only overlay at depth 0.5 is actually visible')};
 const standby=async(page)=>{await waitState(page,/Standby/i);assert(await page.evaluate(k=>!window.__refractionGame.scene.getScene('FactoryWorld').children.list.some(o=>o.texture?.key===k&&o.visible),KEY),'standby must hide overlay')};
 // Capture the actual renderer framebuffer during its postrender event, before the browser clears WebGL backbuffer.
 // This one-shot diagnostic is test-only; no readback is added to the game runtime.
 const capture=page=>page.evaluate(async k=>{const {paintedTerrainGrid}=await import('/engine/visuals.js?v=0550');return new Promise(resolve=>{const game=window.__refractionGame;game.events.once('postrender',()=>{
  const scene=game.scene.getScene('FactoryWorld'),c=scene.cameras.main,canvas=game.canvas;
  const sprites=scene.children.list.filter(o=>o.visible&&(o.texture?.key==='engineer-043'||/^industrium-industrial-/.test(o.texture?.key||''))).map(o=>({key:o.texture.key,x:o.x,y:o.y,w:o.displayWidth,h:o.displayHeight,originX:o.originX,originY:o.originY}));
  const atlas=scene.textures.exists(k)?scene.textures.get(k).getSourceImage():null,terrain=scene.textures.get('planet-terrain').getSourceImage();
  resolve({png:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height,camera:{x:c.scrollX+c.width/2,y:c.scrollY+c.height/2,w:c.width,h:c.height,z:c.zoom},sprites,atlas:atlas?{w:atlas.width,h:atlas.height}:null,atlasPng:atlas?atlas.toDataURL('image/png'):null,terrain:terrain.toDataURL('image/png'),grid:Array.from(paintedTerrainGrid(scene.textures.get('planet-terrain')))});
 })})},KEY);
 const snapshot=page=>page.evaluate(k=>{window.dispatchEvent(new Event('pagehide'));return JSON.parse(localStorage.getItem(k))},SAVE);
 const writeShot=(s,n)=>{if(process.env.OUTPUT_DIR)fs.writeFileSync(path.join(process.env.OUTPUT_DIR,n),Buffer.from(s.png.split(',')[1],'base64'))};
 try{
  const {ctx,page,toggle}=await create();
  // The atmospheric graphics overlay applies *different* translucent
  // regional colors on either side of x=480, through the oil pocket.
  // Adjacent terrain texels across that boundary cannot be compared against
  // their differently composited off-frame colors. Hide only this purely
  // decorative layer during the exact source-pixel proof; retain all other
  // sprites, terrain and the actual depth-0.5 shader. Restore it immediately
  // after the exact Off restoration capture, before the gameplay checks.
  await page.evaluate(()=>{const scene=window.__refractionGame.scene.getScene('FactoryWorld'),fx=scene.children.list.find(o=>o.type==='Graphics'&&o.depth===6);if(!fx||!fx.visible)throw Error('Expected visible regional atmosphere layer');fx.setVisible(false);});
  const saved=await snapshot(page),off=await capture(page);
  await toggle.tap();await active(page);
  assert.match(await page.locator('#gpuEffects').textContent(),/GPU Off/,'lighting option remains separate');
  const on=await capture(page);assert.deepEqual(on.camera,off.camera);assert.deepEqual(on.sprites,off.sprites);assert.deepEqual(on.atlas,{w:480,h:160});
  assert.equal(on.terrain,off.terrain,'source terrain unchanged by optional presentation');
  const comparison=await page.evaluate(async({off,on,grid})=>{
   const decode=async(url)=>{const bm=await createImageBitmap(await (await fetch(url)).blob());const cv=document.createElement('canvas');cv.width=bm.width;cv.height=bm.height;const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(bm,0,0);return {w:cv.width,h:cv.height,data:ctx.getImageData(0,0,cv.width,cv.height).data}};
   const a=await decode(off.png),b=await decode(on.png),terrain=await decode(off.terrain),atlas=await decode(on.atlasPng);if(a.w!==b.w||a.h!==b.h)throw Error('frame dimensions differ');
   const ca=off.camera,sx=a.w/ca.w,sy=a.h/ca.h,wx=p=>ca.x+((p+.5)/sx-ca.w/2)/ca.z,wy=p=>ca.y+((p+.5)/sy-ca.h/2)/ca.z;
   const screen=(x,y)=>({x:Math.floor(((x-ca.x)*ca.z+ca.w/2)*sx),y:Math.floor(((y-ca.y)*ca.z+ca.h/2)*sy)});
   const within=(x,y)=>x>=0&&x<240&&y>=0&&y<160,tile=(x,y)=>within(x,y)?grid[y*240+x]:-1;
   const same=(data,i,other,j)=>data[i]===other[j]&&data[i+1]===other[j+1]&&data[i+2]===other[j+2]&&data[i+3]===other[j+3];
   // Actual packed heat mask: air above lava/steam in a three-cell vertical cone.
   const heat=(x,y)=>{for(let dy=1;dy<=3;dy++)for(let dx=-1;dx<=1;dx++)if(tile(x+dx,y+dy)===13||tile(x+dx,y+dy)===7)return 85*(4-dy);return 0};
   let sourceMismatch=0,maskMismatch=0;const codes={0:32,2:64,17:96,13:128,7:192};for(let y=0;y<160;y++)for(let x=0;x<240;x++){const p=(y*240+x)*4,at=(y*480+x)*4,m=(y*480+x+240)*4,t=tile(x,y);if(!same(terrain.data,p,atlas.data,at))sourceMismatch++;if(atlas.data[m]!== (codes[t]??0)||atlas.data[m+1]!== (t===0?heat(x,y):0))maskMismatch++;}
   const type=(x,y)=>{const t=tile(x,y);return t===2?'water':t===17?'oil':t===13?'lava':t===7?'steam':t===0&&heat(x,y)?'heatAir':t===20?'acid':t===0?'air':t===3?'solid':'other'};
   let changed=0,changedInterior=0,rawSampleMatches=0,sourceInteriorMatches=0,visibleSpritePixels=0,spriteChanged=0;
   const counts={};
   const insideSprite=(x,y)=>off.sprites.some(s=>x>=s.x-s.w*s.originX&&x<s.x+s.w*(1-s.originX)&&y>=s.y-s.h*s.originY&&y<s.y+s.h*(1-s.originY));
   for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x++){
    const i=(y*a.w+x)*4,X=wx(x),Y=wy(y),cx=Math.floor(X/4),cy=Math.floor(Y/4),fx=X/4-cx,fy=Y/4-cy;
    const different=!same(a.data,i,b.data,i);if(different)changed++;
    if(insideSprite(X,Y)){visibleSpritePixels++;if(different)spriteChanged++;continue}
    if(!within(cx,cy)||fx<.19||fx>.81||fy<.19||fy>.81)continue; // exclude raster boundary ambiguity
    const cls=type(cx,cy),entry=counts[cls]??={pixels:0,changed:0,neighbor:0};entry.pixels++;
    const source=(cy*240+cx)*4;if(same(a.data,i,terrain.data,source))sourceInteriorMatches++;
    if(!different)continue;entry.changed++;changedInterior++;
    // Look for exact color from an adjacent *different coordinate* on the unchanged rendered terrain.
    // Compare same intra-cell location as well as cell center, avoiding overlays, sprite bounds and material edges.
    let matching=false,rawMatch=false;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
     if((!dx&&!dy)||!within(cx+dx,cy+dy)||tile(cx+dx,cy+dy)!==tile(cx,cy))continue;
     const raw=( (cy+dy)*240+cx+dx)*4;if(same(b.data,i,terrain.data,raw))rawMatch=true;
     for(const [ux,uy] of [[X+dx*4,Y+dy*4],[(cx+dx+.5)*4,(cy+dy+.5)*4]]){
      if(insideSprite(ux,uy))continue;const q=screen(ux,uy);if(q.x>=0&&q.x<a.w&&q.y>=0&&q.y<a.h&&same(b.data,i,a.data,(q.y*a.w+q.x)*4))matching=true;
     }
    }
    if(matching||rawMatch)entry.neighbor++;if(rawMatch)rawSampleMatches++;
   }
   return {changed,changedInterior,counts,rawSampleMatches,sourceInteriorMatches,sourceMismatch,maskMismatch,visibleSpritePixels,spriteChanged};
  },{off,on,grid:off.grid});
  console.log('REFRACTION PIXELS '+JSON.stringify(comparison));
  assert.equal(comparison.sourceMismatch,0,'packed source exactly matches painted terrain');assert.equal(comparison.maskMismatch,0,'packed material and heat mask matches actual world cells');
  assert(comparison.sourceInteriorMatches>100,'framebuffer diagnostic must contain actual terrain pixels');
  assert(comparison.visibleSpritePixels>100&&comparison.spriteChanged===0,'engineer and machine rendered pixels unchanged');
  assert(comparison.changedInterior>100,'substantial real terrain pixel displacement');
  for(const fluid of ['water','oil']){const c=comparison.counts[fluid];assert(c?.changed>20,fluid+' pixels really changed');assert(c.neighbor/c.changed>=.92,fluid+' changed pixels must match neighboring off-frame/source color, not tint');}
  const heatChanged=['lava','steam','heatAir'].reduce((n,k)=>n+(comparison.counts[k]?.changed||0),0),heatNeighbor=['lava','steam','heatAir'].reduce((n,k)=>n+(comparison.counts[k]?.neighbor||0),0);
  assert(heatChanged>20&&heatNeighbor/heatChanged>=.92,'actual heat-region refraction samples neighboring terrain colors');
  for(const control of ['solid','acid','air','other']){const c=comparison.counts[control];if(control!=='other')assert(c?.pixels>100,'visible control area '+control);assert.equal(c?.changed||0,0,control+' interior pixels remain unchanged')}
  assert.deepEqual((await snapshot(page)).grid,saved.grid,'refraction never edits paused terrain');
  writeShot(off,'refraction-off.png');writeShot(on,'refraction-on.png');
  await toggle.tap();await waitState(page,/disabled by default/i);
  const restored=await capture(page);assert.equal(restored.png,off.png,'toggle off exactly restores original framebuffer');writeShot(restored,'refraction-restored.png');
  await page.evaluate(()=>{const scene=window.__refractionGame.scene.getScene('FactoryWorld'),fx=scene.children.list.find(o=>o.type==='Graphics'&&o.depth===6);if(!fx||fx.visible)throw Error('Expected isolated atmosphere layer');fx.setVisible(true);});
  await toggle.tap();await active(page);
  for(const tier of ['fast','ultra']){await page.locator('#performanceMode').selectOption(tier);await standby(page)}
  await page.locator('#performanceMode').selectOption('balanced');await active(page);
  await page.locator('#batterySaver').tap();await standby(page);await page.locator('#batterySaver').tap();await active(page);
  await page.locator('#effects').tap();await standby(page);await page.locator('#effects').tap();await active(page);
  // Verify real touch hit mapping with refraction active, rather than manipulating game state.
  await page.locator('#sheetClose').tap();await page.locator('button[data-pane=build]').tap();await page.locator('[data-machine=generator]').tap();
  const target=await page.evaluate(({grid})=>{const c=window.__refractionGame.scene.getScene('FactoryWorld').cameras.main;
   for(let sy=180;sy<=390;sy+=15)for(let sx=80;sx<=280;sx+=20){
    const p=c.getWorldPoint(sx,sy),x=Math.floor(p.x/4),y=Math.floor(p.y/4);
    if(x>0&&x<240&&y>0&&y<160&&grid[y*240+x]===0&&Math.hypot(x-136,y-110)>10){
     const X=(x*4+2-(c.scrollX+c.width/2))*c.zoom+c.width/2,Y=(y*4+2-(c.scrollY+c.height/2))*c.zoom+c.height/2;
     if(document.elementFromPoint(X,Y)?.tagName==='CANVAS')return {x,y,X,Y};
    }
   }return null},{grid:saved.grid});
  assert(target,'visible empty build touch cell');await page.touchscreen.tap(target.X,target.Y);
  assert(await page.locator('#buildConfirm').isEnabled(),await page.locator('#buildStatus').textContent());await page.locator('#buildConfirm').tap();
  const built=await snapshot(page);assert.equal(built.factory.credits,saved.factory.credits-170);
  assert(built.factory.m.some(m=>m.kind==='generator'&&m.x===target.x&&m.y===target.y),'actual mapped build');
  assert(built.factory.m.length===2);assert.equal(await page.evaluate(()=>window.__refractionGame.scene.getScene('FactoryWorld').children.list.filter(o=>o.texture?.key==='engineer-043').length),1);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.OUTPUT_DIR)await page.screenshot({path:path.join(process.env.OUTPUT_DIR,'refraction-touch-build.png')});
  await ctx.close();
  // Two fresh disposable fixtures, same renderer, camera/quality, no input. This is a short
  // software-WebGL live frame diagnostic, not a hardware benchmark or deterministic A/B.
  const records=[];
  for(const requested of [false,true]){
   const sample=await create();if(requested){await sample.toggle.tap();await active(sample.page)}
   const before=await snapshot(sample.page);await sample.page.locator('#pause').tap();
   const result=await sample.page.evaluate(({key})=>new Promise(resolve=>{
    const game=window.__refractionGame,scene=game.scene.getScene('FactoryWorld'),gaps=[];let last=0,activeFrames=0,frames=0;
    const event=()=>{const now=performance.now();if(last)gaps.push(now-last);last=now;frames++;if(scene.children.list.some(o=>o.texture?.key===key&&o.visible))activeFrames++};
    game.events.on('postrender',event);setTimeout(()=>{game.events.off('postrender',event);const sorted=gaps.slice().sort((a,b)=>a-b),p=q=>sorted[Math.max(0,Math.ceil(sorted.length*q)-1)]||0;resolve({frames,activeFrames,fps:gaps.length*1000/Math.max(1,gaps.reduce((n,v)=>n+v,0)),p95:p(.95),p99:p(.99)})},3000);
   }),{key:KEY});await sample.page.locator('#pause').tap();const after=await snapshot(sample.page);
   assert(result.frames>15);assert(after.factory.cycle>before.factory.cycle,'actual factory simulation ran');assert(requested?result.activeFrames>15:result.activeFrames===0);
   records.push({requested,cycles:after.factory.cycle-before.factory.cycle,...result});await sample.ctx.close()
  }
  console.log('REFRACTION LIVE FRAME DIAGNOSTIC (software Chromium only) '+JSON.stringify(records));if(process.env.OUTPUT_DIR)fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'refraction-live-frames.json'),JSON.stringify(records,null,2));
  const fallback=await create(true);assert.equal(await fallback.page.evaluate(()=>window.__refractionGame.renderer.type),1,'actual Canvas renderer fallback');
  assert(await fallback.page.evaluate(k=>!window.__refractionGame.scene.getScene('FactoryWorld').children.list.some(o=>o.texture?.key===k&&o.visible),KEY));
  await fallback.ctx.close();assert.deepEqual(errors,[]);
  console.log('REFRACTION TOUCH PASS: exact adjacent terrain sampling, stationary controls and sprites, exact off restore, independent lighting toggle, quality/battery/effects standby, mapped build, real Canvas fallback, no errors/overflow');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
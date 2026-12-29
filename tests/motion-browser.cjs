const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0,pct=(a,p)=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[Math.ceil(p*s.length)-1]:0},round=n=>Math.round(n*100)/100;
(async()=>{
 const roots={before:path.join(process.cwd(),'motion-baseline'),after:process.cwd()},server=http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),parts=u.pathname.split('/').slice(1),which=parts.shift(),p=parts.join('/');try{
 if(u.pathname==='/phaser.min.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(process.env.PHASER_FILE));return}
 if(!roots[which])throw Error('bad root');res.setHeader('Content-Type',p.endsWith('.js')||p.endsWith('.mjs')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');let content=fs.readFileSync(path.join(roots[which],p));
 if(p==='engine/index.html')content=content.toString().replace('<script src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js"></script>','<script src="/phaser.min.js"></script><script>(()=>{const Original=Phaser.Game;Phaser.Game=function(config){const instance=new Original(config);window.__motionGame=instance;return instance};Phaser.Game.prototype=Original.prototype})()</script>');
 res.end(content)
 }catch(e){res.writeHead(404);res.end('Missing '+p)}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const results=[],errors=[],base='http://127.0.0.1:'+server.address().port;
 try{
 for(const [which,roundNo] of [['before',1],['after',1],['after',2],['before',2]]){
  const ctx=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1}),page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
  page.on('pageerror',e=>errors.push(which+': '+e.message));
  await page.addInitScript(()=>{const grid=Array.from({length:240*160},(_,i)=>Math.floor(i/240)>=85?3:0);localStorage.setItem('industrium-performance','balanced');localStorage.setItem('industrium-sound','off');localStorage.setItem('industrium-phaser-engine-v1',JSON.stringify({grid,seed:137,factory:{credits:1000,m:[],weather:false},player:{x:60,y:84,follow:false,health:100,stamina:100,style:'engineer'}}))});
  await page.goto(base+'/'+which+'/engine/index.html');await page.locator('#viewport canvas').waitFor({timeout:25000});await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hide')&&window.__motionGame);
  await page.locator('#menuResume').tap();await page.locator('#walk').tap();await page.waitForTimeout(500);
  const capture=()=>page.evaluate(()=>{const game=window.__motionGame,scene=game.scene.getScene('FactoryWorld');window.__motionFrames=[];
   window.__captureMotion=()=>{const sprites=scene.children.list.filter(x=>x.texture?.key==='engineer-043');if(sprites.length!==1)return;const s=sprites[0],c=scene.cameras.main,cx=c.scrollX+c.width/2,cy=c.scrollY+c.height/2;window.__motionFrames.push({t:performance.now(),x:s.x,y:s.y,cx,cy,sx:(s.x-cx)*c.zoom+c.width/2,sy:(s.y-cy)*c.zoom+c.height/2})};game.events.on('postrender',window.__captureMotion)});
  const stop=()=>page.evaluate(()=>{window.__motionGame.events.off('postrender',window.__captureMotion);return window.__motionFrames});
  const camera=()=>page.evaluate(()=>{const c=window.__motionGame.scene.getScene('FactoryWorld').cameras.main;return {x:c.scrollX+c.width/2,y:c.scrollY+c.height/2,z:c.zoom}});
  const worldAt=(x,y)=>page.evaluate(([x,y])=>{const p=window.__motionGame.scene.getScene('FactoryWorld').cameras.main.getWorldPoint(x,y);return {x:p.x,y:p.y}},[x,y]);
  const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y,id])=>({x,y,id,radiusX:2,radiusY:2,force:1}))});
  const pad=await page.locator('#joyPad').boundingBox();assert(pad);await capture();await touch('touchStart',[[pad.x+pad.width*.84,pad.y+pad.height*.5,1]]);await page.waitForTimeout(1600);const frames=await stop();await touch('touchEnd',[]);
  const first=frames[0].t,last=frames.at(-1).t,held=frames.filter(f=>f.t-first>220&&last-f.t>180);assert(held.length>30,'sustained walk frame sample');
  const ds=[],dts=[],speeds=[],screenD=[];for(let i=1;i<held.length;i++){const dt=held[i].t-held[i-1].t,dx=held[i].x-held[i-1].x;dts.push(dt);ds.push(Math.abs(dx));speeds.push(dx/Math.max(.1,dt));screenD.push(held[i].sx-held[i-1].sx)}
  const mean=avg(speeds),sd=Math.sqrt(avg(speeds.map(v=>(v-mean)**2)));assert(held.at(-1).x-held[0].x>45,'joystick advances engineer');
  const m={which,round:roundNo,frames:held.length,fps:round(1000/avg(dts)),p95:round(pct(dts,.95)),p99:round(pct(dts,.99)),zeroDisplacement:round(100*ds.filter(n=>n<.02).length/ds.length),p95Displacement:round(pct(ds,.95)),velocityCV:round(sd/Math.max(.001,mean)),screenJitter:round(Math.sqrt(avg(screenD.map(v=>(v-avg(screenD))**2))))};
  // Touch jump on flat floor, same input sequence and camera conditions.
  await page.waitForTimeout(180);await capture();await page.locator('#jumpBtn').tap();await page.waitForTimeout(900);const jump=await stop();m.jumpHeight=round(jump[0].y-Math.min(...jump.map(f=>f.y)));assert(m.jumpHeight>7,'touch jump animated');
  await page.locator('#pan').tap();await page.locator('#home').tap();await page.waitForTimeout(300);
  const anchor=await worldAt(110,340);await touch('touchStart',[[70,340,1],[150,340,2]]);
  for(let i=1;i<=5;i++){const t=i/5;await touch('touchMove',[[70-15*t,340+15*t,1],[150+45*t,340+15*t,2]]);await page.waitForTimeout(22)}
  await touch('touchEnd',[]);await page.waitForTimeout(500);const mapped=await worldAt(125,355),c0=await camera();m.pinchAnchorDrift=round(Math.hypot(anchor.x-mapped.x,anchor.y-mapped.y));m.pinchZoom=round(c0.z);
  await touch('touchStart',[[180,420,3]]);await touch('touchMove',[[230,440,3]]);await touch('touchEnd',[]);await page.waitForTimeout(150);const c1=await camera();m.dragError=round(Math.hypot(c1.x-(c0.x-50/c0.z),c1.y-(c0.y-20/c0.z)));
  results.push(m);console.log(JSON.stringify(m));
  if(which==='after'){
   assert(m.pinchAnchorDrift<2,'pinch retains world anchor');assert(m.dragError<2,'drag follows finger without inertia');assert(m.pinchZoom>2.2&&m.pinchZoom<2.7);
   if(roundNo===1){
    await page.locator('#pause').tap();assert.equal(await page.locator('#pause').textContent(),'Resume');
    await page.locator('button[data-pane=build]').tap();await page.locator('[data-machine=generator]').tap();
    const planned=await worldAt(180,400);await page.touchscreen.tap(180,400);assert(await page.locator('#buildConfirm').isEnabled(),'mapped touch shows build preview');await page.locator('#buildConfirm').tap();
    const saved=()=>page.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));return JSON.parse(localStorage.getItem('industrium-phaser-engine-v1'))});
    const save=await saved(),machines=save.factory.m||save.factory.machines;assert.equal(machines.length,1,'only confirmed placement built');assert.equal(machines[0].x,Math.floor(planned.x/4));assert.equal(machines[0].y,Math.floor(planned.y/4));
    if(process.env.OUTPUT_DIR)await page.screenshot({path:path.join(process.env.OUTPUT_DIR,'smoothness-build.png')});
    await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('industrium-phaser-engine-v1'));s.player.x=30;s.player.y=84;s.player.follow=false;localStorage.setItem('industrium-phaser-engine-v1',JSON.stringify(s))});
    await page.locator('#menuOpen').tap();await page.locator('[data-menu-action=settings]').tap();if(await page.locator('#menuPlay').count())await page.locator('#menuPlay').tap();await page.locator('#pause').tap();const group=page.locator('details').filter({has:page.locator('summary',{hasText:'World management'})});if(!await group.evaluate(el=>el.open))await group.locator('summary').tap();await page.locator('#load').tap();
    const avatar=await page.evaluate(()=>{const d=window.__motionGame.scene.getScene('FactoryWorld').children.list.filter(x=>x.texture?.key==='engineer-043');return {count:d.length,x:d[0].x,y:d[0].y}});assert.equal(avatar.count,1);assert.equal(avatar.x,120,'paused load updates avatar immediately');assert.equal(avatar.y,84*4-17);assert.equal((await saved()).factory.m.length,1,'existing construction saved');
   }
  }
  await ctx.close()
 }
 const before=results.filter(r=>r.which==='before'),after=results.filter(r=>r.which==='after'),summary={before:{},after:{}};
 for(const k of ['fps','p95','p99','zeroDisplacement','p95Displacement','velocityCV','screenJitter','pinchAnchorDrift','dragError']){summary.before[k]=round(avg(before.map(x=>x[k])));summary.after[k]=round(avg(after.map(x=>x[k])))}
 console.log('MOTION SUMMARY '+JSON.stringify(summary));
 assert(summary.before.zeroDisplacement-summary.after.zeroDisplacement>25,'per-render displacement improves');assert(summary.after.p95Displacement<summary.before.p95Displacement,'large positional jumps reduced');assert(summary.after.pinchAnchorDrift<summary.before.pinchAnchorDrift,'pinch anchor improves');assert.deepEqual(errors,[]);
 if(process.env.OUTPUT_DIR)fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'motion-comparison.json'),JSON.stringify({results,summary,note:'World sprite transform samples, screen-relative camera jitter and actual software-WebGL frame intervals; not physical hardware acceleration.'},null,2));
 console.log('REAL TOUCH MOTION PASS: paired old/new, smooth walk transforms, touch jump, anchored pinch, drag, mapped build, paused restore, single engineer, no page errors');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});

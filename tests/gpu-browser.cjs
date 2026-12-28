const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const root=process.env.PREVIEW_ROOT||process.cwd(),overlay=globalThis.__OVERLAY||{},engineSrc=process.env.PHASER_FILE;
 const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname.slice(1);try{
  const mime=p.endsWith('.js')||p.endsWith('.mjs')?'text/javascript':p.endsWith('.css')?'text/css':'text/html';res.setHeader('Content-Type',mime);
  if(p==='engine/phaser.min.js'){res.end(fs.readFileSync(engineSrc));return}
  let b=Object.hasOwn(overlay,p)?overlay[p]:fs.readFileSync(path.join(root,p));
  if(p==='engine/index.html')b=b.toString().replace('https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js','./phaser.min.js');
  res.end(b)
 }catch(e){res.writeHead(404);res.end('Missing '+p)}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 const args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
 const exe=process.env.CHROME_PATH||'/usr/bin/google-chrome';
 const browser=await chromium.launch({executablePath:exe,args});
 const errors=[];
 try{
 const ctx=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log('console error:',m.text())});
 // Disposable world, the actual game loads its normal save key.
 await page.addInitScript(()=>{if(localStorage.getItem('industrium-phaser-engine-v1'))return;const grid=Array(240*160).fill(3);for(let y=0;y<66;y++)for(let x=0;x<240;x++)grid[y*240+x]=0;for(let y=68;y<98;y++)for(let x=5;x<235;x++){const t=[2,17,13,20][Math.floor(x/15)%4];grid[y*240+x]=t}localStorage.setItem('industrium-phaser-engine-v1',JSON.stringify({grid,seed:42,factory:{credits:1000,weather:false}}));});
 await page.goto(base+'/engine/index.html');await page.locator('#viewport canvas').waitFor({timeout:25000});await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hide'));
 await page.locator('#menuResume').tap();
 const openSettings=async()=>{await page.locator('#menuOpen').tap();await page.locator('[data-menu-action=settings]').tap();const group=page.locator('details').filter({has:page.locator('summary',{hasText:'Graphics and performance'})});if(!await group.evaluate(el=>el.open))await group.locator('summary').tap()};
 await openSettings();await page.locator('#pause').tap();assert.equal(await page.locator('#pause').textContent(),'Resume');await page.locator('#performanceMode').selectOption('full');assert.equal(await page.locator('#gpuEffects').textContent(),'GPU Off');
 const offStatus=await page.locator('#gpuStatus').textContent();assert(offStatus.includes('disabled by default'),offStatus);
 const snapshot=()=>page.locator('#viewport canvas').screenshot({style:'body > :not(#viewport){visibility:hidden!important}'});await page.waitForTimeout(250);const off=await snapshot();
 await page.locator('#gpuEffects').tap();await page.waitForFunction(()=>document.getElementById('gpuStatus').textContent.includes('WebGL active'));await page.waitForTimeout(250);const on=await snapshot();
 assert.notDeepEqual(on,off,'GPU must change rendered canvas pixels in paused game');
 if(process.env.OUTPUT_DIR){await page.screenshot({path:path.join(process.env.OUTPUT_DIR,'gpu-fluid-on.png')});fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'gpu-fluid-canvas-off.png'),off);fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'gpu-fluid-canvas-on.png'),on);}
 await page.locator('#performanceMode').selectOption('fast');assert.match(await page.locator('#gpuStatus').textContent(),/Standby/);
 await page.locator('#performanceMode').selectOption('full');assert.match(await page.locator('#gpuStatus').textContent(),/WebGL active/);
 await page.locator('#batterySaver').tap();assert.match(await page.locator('#gpuStatus').textContent(),/Standby/);await page.locator('#batterySaver').tap();assert.match(await page.locator('#gpuStatus').textContent(),/WebGL active/);
 await page.locator('#gpuEffects').tap();assert.match(await page.locator('#gpuStatus').textContent(),/disabled by default/);
 await page.waitForTimeout(250);const offAgain=await snapshot();assert.deepEqual(offAgain,off,'Disabling GPU must restore exact paused classic rendering');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 console.log('GAME WEBGL PASS: 360×800 touch game, paused pixel change, exact off restoration, Fast and Battery Saver standby, settings toggle, no page errors');
 await ctx.close();
 const fallback=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1});const cp=await fallback.newPage();cp.on('pageerror',e=>errors.push(e.message));
 await cp.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){if(/webgl/i.test(kind))return null;return original.call(this,kind,...args)}});
 await cp.goto(base+'/engine/index.html');await cp.locator('#viewport canvas').waitFor({timeout:25000});await cp.waitForFunction(()=>document.getElementById('loading').classList.contains('hide'));
 await cp.locator('#menuResume').tap();await cp.locator('#menuOpen').tap();await cp.locator('[data-menu-action=settings]').tap();const cg=cp.locator('details').filter({has:cp.locator('summary',{hasText:'Graphics and performance'})});if(!await cg.evaluate(el=>el.open))await cg.locator('summary').tap();
 assert.match(await cp.locator('#gpuStatus').textContent(),/Unavailable/);assert(await cp.locator('#gpuEffects').isDisabled());assert.deepEqual(errors,[]);await fallback.close();console.log('GAME CANVAS FALLBACK PASS: WebGL unavailable, classic game boot and disabled GPU control');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});

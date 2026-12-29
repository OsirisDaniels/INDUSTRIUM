const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://127.0.0.1').pathname.slice(1);try{
 res.setHeader('Content-Type',p.endsWith('.js')||p.endsWith('.mjs')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');if(p==='engine/phaser.min.js'){res.end(fs.readFileSync(process.env.PHASER_FILE));return}
 let content=fs.readFileSync(path.join(process.cwd(),p));if(p==='engine/index.html')content=content.toString().replace('<script src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js"></script>','<script src="./phaser.min.js"></script><script>(()=>{const Original=Phaser.Game;Phaser.Game=function(config){const g=new Original(config);window.__pressureGame=g;return g};Phaser.Game.prototype=Original.prototype})()</script>');res.end(content)
 }catch(e){res.writeHead(404);res.end('Missing '+p)}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const ctx=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
 const grid=Array.from({length:240*160},(_,i)=>Math.floor(i/240)>=100?3:0);
 for(let y=80;y<98;y++)for(let x=42;x<=48;x++)grid[y*240+x]=2;
 localStorage.setItem('industrium-performance','balanced');localStorage.setItem('industrium-sound','off');
 localStorage.setItem('industrium-phaser-engine-v1',JSON.stringify({grid,seed:53,factory:{credits:5000,weather:false,mined:25,m:[
 {kind:'generator',x:38,y:75},{kind:'pump',x:50,y:90,dir:0,pumpClosed:true},{kind:'pipe',x:59,y:90,pipeWater:3,pipePressure:84},
 {kind:'pipevalve',x:65,y:90,dir:0,valveClosed:true,pipeWater:1},{kind:'watertank',x:71,y:90,pipeWater:11},
 {kind:'oilpump',x:80,y:70,dir:0},{kind:'steampipe',x:89,y:70,pipeWater:2,pipePressure:0},{kind:'oilpipe',x:90,y:90,pipeWater:1}
 ]},player:{x:60,y:99,follow:false,health:100,stamina:100,style:'engineer'}}))
 });
 await page.goto('http://127.0.0.1:'+server.address().port+'/engine/index.html');await page.locator('#viewport canvas').waitFor({timeout:25000});await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hide')&&window.__pressureGame);
 await page.locator('[data-menu-action=settings]').tap();await page.locator('#menuPlay').tap();await page.locator('#pause').tap();assert.equal(await page.locator('#pause').textContent(),'Resume');
 const saved=()=>page.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));return JSON.parse(localStorage.getItem('industrium-phaser-engine-v1'))});
 const before=await saved(),pipe=before.factory.m.find(m=>m.kind==='pipe'),valve=before.factory.m.find(m=>m.kind==='pipevalve');
 assert(pipe.pipePressure>=60,'fixture remains pressurized while paused');assert(valve.valveClosed);
 const details=page.locator('#pressureDiagnostics'),panel=page.locator('#pressureDebug');await details.locator('summary').tap();await page.locator('#pressureRefresh').waitFor({state:'visible'});await page.locator('#pressureRefresh').tap();
 const report=await panel.textContent();for(const expected of [/Pressure diagnostics/i,/Snapshot.*cycle/i,/Water/,/Oil/,/Steam/,/Closed valve.*isolated/i,/Storage/i,/Pump fluid mismatch/i])assert.match(report,expected);
 assert(report.includes('Pressure '+pipe.pipePressure+'/100'),'report uses actual saved pressure score');
 const after=await saved();assert.deepEqual(after.grid,before.grid,'read-only terrain');assert.deepEqual(after.factory,before.factory,'read-only factory snapshot');assert.deepEqual(after.structures,before.structures,'read-only structural state');
 await page.locator('#pressureRefresh').tap();assert.equal(await panel.textContent(),report,'same paused snapshot on explicit refresh');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile document fits');
 assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'pressure panel fits phone width');
 if(process.env.OUTPUT_DIR)await page.screenshot({path:path.join(process.env.OUTPUT_DIR,'pressure-report.png')});
 const locate=panel.locator('[data-pressure-locate="59,90"]');assert(await locate.count()>0,'live pipe coordinate locator');await locate.first().tap();
 await page.locator('#machineReadout').waitFor({state:'visible'});assert.match(await page.locator('#machineReadout').textContent(),new RegExp('Water 3/4.*Pressure '+pipe.pipePressure+'/100'));
 const afterLocate=await saved();assert.deepEqual(afterLocate.grid,before.grid);assert.deepEqual(afterLocate.factory,before.factory);assert.deepEqual(afterLocate.living,before.living);assert.deepEqual(afterLocate.structures,before.structures);assert.equal(await page.locator('#pause').textContent(),'Resume');
 const camera=await page.evaluate(()=>{const c=window.__pressureGame.scene.getScene('FactoryWorld').cameras.main;return {x:c.scrollX+c.width/2,y:c.scrollY+c.height/2,z:c.zoom}});
 assert(Math.abs(camera.x-59*4)<5,'locate focuses actual world x coordinate');assert.equal(await page.evaluate(()=>window.__pressureGame.scene.getScene('FactoryWorld').children.list.filter(o=>o.texture?.key==='engineer-043').length),1);
 if(process.env.OUTPUT_DIR)await page.screenshot({path:path.join(process.env.OUTPUT_DIR,'pressure-located.png')});
 assert.deepEqual(errors,[]);
 console.log('PRESSURE DIAGNOSTICS TOUCH PASS: saved pressure '+pipe.pipePressure+'/100; water valve isolated, oil/steam mismatch shown, repeat read-only refresh, actual inspected pipe and camera location, no factory changes/overflow/errors');
 await ctx.close();
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
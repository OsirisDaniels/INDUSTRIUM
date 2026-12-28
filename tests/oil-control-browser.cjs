const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://127.0.0.1').pathname.slice(1);try{
 res.setHeader('Content-Type',p.endsWith('.js')||p.endsWith('.mjs')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');if(p==='engine/phaser.min.js'){res.end(fs.readFileSync(process.env.PHASER_FILE));return}
 let content=fs.readFileSync(path.join(process.cwd(),p));if(p==='engine/index.html')content=content.toString().replace('<script src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js"></script>','<script src="./phaser.min.js"></script><script>(()=>{const Original=Phaser.Game;Phaser.Game=function(config){const g=new Original(config);window.__oilGame=g;return g};Phaser.Game.prototype=Original.prototype})()</script>');res.end(content)
 }catch(e){res.writeHead(404);res.end('Missing '+p)}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const ctx=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{if(localStorage.getItem('industrium-phaser-engine-v1'))return;const grid=Array.from({length:240*160},(_,i)=>Math.floor(i/240)>=100?3:0);
 for(let y=80;y<=98;y++){grid[y*240+40]=3;grid[y*240+50]=3}for(let x=40;x<=50;x++)grid[98*240+x]=3;
 for(let y=82;y<98;y++)for(let x=42;x<=48;x++)grid[y*240+x]=17;
 // Adjacent water reservoir, separated by solid walls and floor. No heat, no water/oil reaction.
 for(let y=88;y<100;y++){grid[y*240+85]=3;grid[y*240+91]=3}for(let y=95;y<100;y++)for(let x=86;x<=90;x++)grid[y*240+x]=2;
 localStorage.setItem('industrium-performance','balanced');localStorage.setItem('industrium-sound','off');
 localStorage.setItem('industrium-phaser-engine-v1',JSON.stringify({grid,seed:42,factory:{credits:5000,weather:false,mined:25,m:[{kind:'generator',x:38,y:75}]},player:{x:60,y:99,follow:false,health:100,stamina:100,style:'engineer'}}))
 });
 const boot=async()=>{await page.locator('#viewport canvas').waitFor({timeout:25000});await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hide')&&window.__oilGame);await page.locator('#menuResume').tap();await page.locator('#pause').tap();assert.equal(await page.locator('#pause').textContent(),'Resume')};
 const saved=()=>page.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));return JSON.parse(localStorage.getItem('industrium-phaser-engine-v1'))});
 const snap=async()=>{const s=await saved();return {s,oil:s.grid.reduce((n,t)=>n+(t===17),0)+s.factory.m.filter(m=>['oilpipe','oiloutlet','oilvalve','oiltank'].includes(m.kind)).reduce((n,m)=>n+(m.pipeWater||0),0),water:s.grid.reduce((n,t)=>n+(t===2),0)+s.factory.m.filter(m=>['pipe','pipeoutlet','pipevalve','watertank'].includes(m.kind)).reduce((n,m)=>n+(m.pipeWater||0),0)}};
 const cell=(x,y)=>page.evaluate(([x,y])=>{const c=window.__oilGame.scene.getScene('FactoryWorld').cameras.main;return {x:(x*4+2-(c.scrollX+c.width/2))*c.zoom+c.width/2,y:(y*4+2-(c.scrollY+c.height/2))*c.zoom+c.height/2}},[x,y]);
 const tap=async(x,y)=>{const p=await cell(x,y);assert(p.x>5&&p.x<355&&p.y>140&&p.y<690,'target cell visible '+JSON.stringify(p));await page.touchscreen.tap(p.x,p.y)};
 const close=async()=>{if(await page.locator('#sheetClose').isVisible())await page.locator('#sheetClose').tap()};
 const build=async(kind,x,y)=>{await close();await page.locator('button[data-pane=build]').tap();await page.locator('[data-machine='+kind+']').tap();await tap(x,y);assert(await page.locator('#buildConfirm').isEnabled(),await page.locator('#buildStatus').textContent());await page.locator('#buildConfirm').tap();};
 const inspect=async(x,y)=>{await close();await page.locator('#inspect').tap();await tap(x,y);await page.locator('#machineReadout').waitFor({state:'visible'})};
 await page.goto('http://127.0.0.1:'+server.address().port+'/engine/index.html');await boot();const before=await snap();
 await build('oilpump',50,90);await build('oilpipe',59,90);await build('oiltank',65,90);await build('oilvalve',71,90);await build('oiloutlet',77,90);const built=await snap();assert.equal(built.s.factory.credits,before.s.factory.credits-490);assert.equal(built.water,before.water);assert.equal(built.oil,before.oil);assert(built.s.factory.m.some(m=>m.kind==='oiltank'&&m.x===65&&m.y===90));assert(built.s.factory.m.some(m=>m.kind==='oilvalve'&&m.x===71&&m.y===90));
 await inspect(71,90);assert.match(await page.locator('#machineReadout').textContent(),/Valve open · Horizontal/);await page.locator('[data-act=valveToggle]').tap();assert.match(await page.locator('#machineReadout').textContent(),/Valve closed · isolated · Horizontal/);
 await inspect(65,90);await page.locator('#pause').tap();await page.waitForFunction(()=>{const s=document.getElementById('machineReadout')?.textContent||'';const m=s.match(/Oil (\d+)\/32/);return m&&Number(m[1])>=6},{},{timeout:20000});await page.locator('#pause').tap();
 const filled=await snap(),tank=filled.s.factory.m.find(m=>m.kind==='oiltank');assert(tank.pipeWater>=6);assert.equal(tank.pipePressure,0);assert.equal(filled.s.factory.oilDelivered,0);assert.equal(filled.water,built.water);assert.equal(filled.oil,built.oil);assert.equal(filled.s.factory.pipeDelivered,0);assert(await page.locator('[data-act=pipeDismantle]').isDisabled());
 console.log('ACTUAL OIL STORAGE FILLED '+tank.pipeWater+'/32, pressure '+tank.pipePressure+', delivered '+filled.s.factory.oilDelivered+', total oil '+filled.oil+' · neighboring water '+filled.water);
 if(process.env.OUTPUT_DIR)await page.screenshot({path:path.join(process.env.OUTPUT_DIR,'oil-tank-filled.png')});
 await page.reload();await boot();const loaded=await snap();assert.equal(loaded.water,filled.water);assert.equal(loaded.oil,filled.oil);assert(loaded.s.factory.m.find(m=>m.kind==='oilvalve').valveClosed);assert(loaded.s.factory.m.find(m=>m.kind==='oiltank').pipeWater>=tank.pipeWater);
 await inspect(50,90);assert.match(await page.locator('[data-act=pumpToggle]').textContent(),/Pause pump/);await page.locator('[data-act=pumpToggle]').tap();assert.match(await page.locator('#machineCondition').textContent(),/Pump paused/);
 await inspect(71,90);assert.match(await page.locator('#machineReadout').textContent(),/Valve closed/);await page.locator('[data-act=valveToggle]').tap();assert.match(await page.locator('#machineReadout').textContent(),/Valve open/);
 if(process.env.OUTPUT_DIR)await page.screenshot({path:path.join(process.env.OUTPUT_DIR,'oil-valve-open.png')});
 await inspect(65,90);await page.locator('#pause').tap();await page.waitForFunction(()=>/Oil 0\/32 · Pressure 0\/100/.test(document.getElementById('machineReadout')?.textContent||''),{},{timeout:25000});
 // Let trailing buffered units reach the physical outlet, then freeze again.
 await page.waitForTimeout(1200);await page.locator('#pause').tap();const drained=await snap(),restoredTank=drained.s.factory.m.find(m=>m.kind==='oiltank');assert.equal(restoredTank.pipeWater,0);assert(drained.s.factory.oilDelivered>=tank.pipeWater);assert.equal(drained.water,filled.water);assert.equal(drained.oil,filled.oil);assert.equal(drained.s.factory.pipeDelivered,0);assert.equal(drained.s.factory.oilBursts,0);assert(!drained.s.factory.m.find(m=>m.kind==='oilvalve').valveClosed);
 console.log('ACTUAL OIL STORAGE DRAINED, '+drained.s.factory.oilDelivered+' physical oil discharged; total oil '+drained.oil+' and neighboring water '+drained.water+' conserved');
 if(process.env.OUTPUT_DIR)await page.screenshot({path:path.join(process.env.OUTPUT_DIR,'oil-tank-drained.png')});
 assert(await page.locator('[data-act=pipeDismantle]').isEnabled());const cash=drained.s.factory.credits;await page.locator('[data-act=pipeDismantle]').tap();const removed=await snap();assert(!removed.s.factory.m.some(m=>m.kind==='oiltank'));assert.equal(removed.s.factory.credits,cash);assert.equal(removed.water,drained.water);assert.equal(removed.oil,drained.oil);
 assert.equal(await page.evaluate(()=>window.__oilGame.scene.getScene('FactoryWorld').children.list.filter(x=>x.texture?.key==='engineer-043').length),1);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 console.log('OIL CONTROL TOUCH PASS: built all five petroleum components, isolated, filled, reloaded, opened, physically drained, independently conserved oil and water, safe empty removal, single engineer, no overflow or errors');await ctx.close()
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});

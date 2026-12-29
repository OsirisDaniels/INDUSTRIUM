const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://127.0.0.1').pathname.slice(1);try{
 res.setHeader('Content-Type',p.endsWith('.js')||p.endsWith('.mjs')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');if(p==='engine/phaser.min.js'){res.end(fs.readFileSync(process.env.PHASER_FILE));return}
 let content=fs.readFileSync(path.join(process.cwd(),p));if(p==='engine/index.html')content=content.toString().replace('https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js','./phaser.min.js');res.end(content)
 }catch(e){res.writeHead(404);res.end('Missing '+p)}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const ctx=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1}),normal=await ctx.newPage(),errors=[];
 normal.on('pageerror',e=>errors.push(e.message));
 await ctx.addInitScript(()=>{if(!new URLSearchParams(location.search).has('renderLab'))return;
  for(const method of ['getItem','setItem','removeItem','clear','key'])Storage.prototype[method]=function(){parent.postMessage({kind:'test-storage-access',method},location.origin);throw Error('Canonical Storage access prohibited in render lab')}
 });
 await normal.goto('http://127.0.0.1:'+server.address().port+'/engine/index.html');await normal.locator('#viewport canvas').waitFor({timeout:25000});await normal.waitForFunction(()=>document.getElementById('loading').classList.contains('hide'));
 if(await normal.locator('#menuResume').isDisabled()){await normal.locator('[data-menu-action=new]').tap();await normal.locator('#worldSeed').fill('42');await normal.locator('#newWorldConfirm').tap()}else await normal.locator('#menuResume').tap();await normal.locator('#menuOpen').tap();await normal.locator('[data-menu-action=settings]').tap();await normal.locator('#menuPlay').tap();
 const group=normal.locator('details').filter({has:normal.locator('summary',{hasText:'Diagnostics'})});if(!await group.evaluate(el=>el.open))await group.locator('summary').tap();await normal.locator('#pause').tap();assert.equal(await normal.locator('#pause').textContent(),'Resume');
 // Deliberately conflict with the lab's normalized settings and preserve real slots.
 await normal.evaluate(()=>{localStorage.setItem('industrium-performance','ultra');localStorage.setItem('industrium-sprites','off');localStorage.setItem('industrium-chunks','off');localStorage.setItem('industrium-hybrid','off');localStorage.setItem('industrium-engine-slot-1','{"sentinel":"manual slot"}');localStorage.setItem('industrium-save-v3','{"sentinel":"original"}');window.dispatchEvent(new Event('pagehide'))});
 const [lab]=await Promise.all([ctx.waitForEvent('page'),normal.locator('#renderLabLink').tap()]);await lab.waitForLoadState('domcontentloaded');lab.on('pageerror',e=>errors.push(e.message));await lab.locator('#run').waitFor();
 await lab.evaluate(()=>{window.testStorageCalls=[];window.addEventListener('message',e=>{if(e.data?.kind==='test-storage-access')window.testStorageCalls.push(e.data.method)})});
 const storage=()=>normal.evaluate(()=>{const all={};for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);let val=localStorage.getItem(key);if(key==='industrium-phaser-engine-v1'){val=JSON.parse(val);delete val.savedAt}all[key]=val}return all});
 const before=await storage();await lab.locator('#run').tap();await lab.locator('#sampleFrame').waitFor();
 await lab.waitForFunction(()=>/3\/4 · busy worker · (30|60|90)\/120 ticks/.test(document.getElementById('runStatus').textContent),{},{timeout:100000});
 await lab.frameLocator('#sampleFrame').locator('#viewport canvas').waitFor();
 if(process.env.OUTPUT_DIR)await lab.screenshot({path:path.join(process.env.OUTPUT_DIR,'live-render-busy.png')});
 await lab.waitForFunction(()=>!document.getElementById('run').disabled,{},{timeout:120000});
 const result=await lab.locator('#report').inputValue(),summary=await lab.locator('#status').textContent();console.log(result);
 assert.match(summary,/Complete · matched conditions, real rendering and exact state PASS/);assert.match(result,/QUIET · equal settings PASS · actual rendering PASS · exact terrain\/downstream state PASS · worker completed PASS/);assert.match(result,/BUSY · equal settings PASS · actual rendering PASS · exact terrain\/downstream state PASS · worker completed PASS/);
 assert.equal((result.match(/120 ticks \/ /g)||[]).length,4);assert.equal((result.match(/120 worker commits · stale 0 · fallback 0/g)||[]).length,2);
 const renders=[...result.matchAll(/(\d+) actual render events/g)].map(m=>+m[1]);assert.equal(renders.length,4);assert(renders.every(n=>n>30));
 assert(await lab.locator('#copy').isEnabled());assert.deepEqual(await storage(),before,'Canonical preferences/save/slots must be unchanged');
 assert.deepEqual(await lab.evaluate(()=>window.testStorageCalls),[],'No actual storage calls from render-lab child');
 if(process.env.OUTPUT_DIR){fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'live-render-report.txt'),result);await lab.screenshot({path:path.join(process.env.OUTPUT_DIR,'live-render-results.png')})}
 await lab.locator('#run').tap();await lab.locator('#sampleFrame').waitFor();await lab.locator('#cancel').tap();await lab.waitForFunction(()=>!document.getElementById('run').disabled);assert.match(await lab.locator('#status').textContent(),/Cancelled/);assert.equal(await lab.locator('#sampleFrame').count(),0);assert.deepEqual(await storage(),before);assert.deepEqual(await lab.evaluate(()=>window.testStorageCalls),[]);
 assert(await lab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 console.log('LIVE RENDER LAB PASS: opened from real Diagnostics, actual busy renderer, exact paced states, storage blocked, real preferences/slots identical, cancel removed frame, no errors or overflow');await ctx.close()
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});

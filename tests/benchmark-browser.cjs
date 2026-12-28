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
 const ctx=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/engine/index.html');await page.locator('#viewport canvas').waitFor({timeout:25000});await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hide'));
 await page.locator('#menuResume').tap();await page.locator('#menuOpen').tap();await page.locator('[data-menu-action=settings]').tap();
 const group=page.locator('details').filter({has:page.locator('summary',{hasText:'Diagnostics'})});if(!await group.evaluate(el=>el.open))await group.locator('summary').tap();
 await page.locator('#pause').tap();assert.equal(await page.locator('#pause').textContent(),'Resume');assert.equal(await page.locator('#workerToggle').textContent(),'Worker Off');
 const saved=()=>page.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));const data=JSON.parse(localStorage.getItem('industrium-phaser-engine-v1'));delete data.savedAt;return data});
 const before=await saved();
 await page.locator('#benchmarkStart').tap();
 assert.equal(await page.locator('#benchmarkStart').textContent(),'Cancel benchmark');assert.equal(await page.locator('#pause').textContent(),'Resume');
 await page.waitForFunction(()=>document.getElementById('benchmarkStart').textContent==='Run matched benchmark',{},{timeout:100000});
 const status=await page.locator('#benchmarkStatus').textContent(),report=await page.locator('#benchmarkResult').inputValue();console.log(report);
 assert.match(status,/Complete · exact quiet and busy state match/);assert.match(report,/Quiet PASS · Busy PASS/);assert.match(report,/Worker transport completed both samples/);
 assert.equal((report.match(/120 ticks \/ /g)||[]).length,4);
 assert.equal((report.match(/Worker commits 120 · stale 0 · fallback 0/g)||[]).length,2);assert.match(report,/BUSY · 96 machines/);assert.match(report,/QUIET · 4 machines/);
 assert(await page.locator('#benchmarkCopy').isEnabled());assert.equal(await page.locator('#workerToggle').textContent(),'Worker Off');
 if(process.env.OUTPUT_DIR){fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'matched-benchmark-report.txt'),report);await page.locator('#benchmarkResult').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(process.env.OUTPUT_DIR,'matched-benchmark-game.png')})}
 const after=await saved();assert.deepEqual(after,before,'Actual factory save unchanged by disposable benchmark');
 await page.locator('#benchmarkStart').tap();await page.locator('#benchmarkStart').tap();await page.waitForFunction(()=>document.getElementById('benchmarkStart').textContent==='Run matched benchmark');assert.match(await page.locator('#benchmarkStatus').textContent(),/Cancelled/);assert.deepEqual(await saved(),before,'Cancellation must preserve actual save');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 console.log('GAME MATCHED BENCHMARK PASS: actual touch UI, worker, exact matched states, repeat cancellation, unchanged save, no overflow or page errors');await ctx.close()
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});

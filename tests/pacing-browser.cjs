const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const SAVE='industrium-phaser-engine-v1',CLOCK='industrium-clock-stable';
(async()=>{
 const roots={baseline:path.resolve(process.env.PACE_BASELINE),candidate:process.cwd()};
 const server=http.createServer((req,res)=>{
  try{const [,name,...parts]=new URL(req.url,'http://127.0.0.1').pathname.split('/'),p=parts.join('/');if(!roots[name])throw Error('Unknown build');
   res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');
   if(p==='engine/phaser.min.js'){res.end(fs.readFileSync(process.env.PHASER_FILE));return}
   let content=fs.readFileSync(path.join(roots[name],p));if(p==='engine/index.html')content=content.toString().replace('https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js','./phaser.min.js');res.end(content)
  }catch(e){res.writeHead(404);res.end('Missing')}
 }).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[],samples=[];
 const settings=async p=>{await p.locator('[data-menu-action=settings]').tap();await p.locator('#gameSheet').waitFor({state:'visible'});assert.equal(await p.locator('#pause').textContent(),'Resume')};
 const graphics=async p=>{const g=p.locator('details').filter({has:p.locator('summary',{hasText:'Graphics and performance'})});if(!await g.evaluate(el=>el.open))await g.locator('summary').tap()};
 const fixture={version:7,seed:59,grid:Array.from({length:240*160},(_,i)=>Math.floor(i/240)>=100?3:0),factory:{credits:100000,creative:true,weather:false,m:[{kind:'generator',x:45,y:90}]},player:{x:60,y:99,follow:false,health:100,stamina:100,style:'engineer'}};
 const sample=async(build,round)=>{
  const c=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1}),p=await c.newPage();
  try{
   p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(({save,key})=>{localStorage.setItem('industrium-performance','balanced');localStorage.setItem('industrium-sound','off');localStorage.setItem('industrium-ambience','off');localStorage.setItem(key,JSON.stringify(save))},{save:fixture,key:SAVE});
   await p.goto('http://127.0.0.1:'+server.address().port+'/'+build+'/engine/index.html');
   await p.locator('#viewport canvas').waitFor({timeout:25000});await p.waitForFunction(()=>document.getElementById('loading').classList.contains('hide'));await settings(p);
   const originalSave=await p.evaluate(key=>localStorage.getItem(key),SAVE);
   if(build==='candidate'&&round===1){
    assert.equal(await p.locator('#clockLock').getAttribute('aria-pressed'),'false');
    assert.match(await p.locator('#clockStatus').textContent(),/target 20\.8 ticks\/s.*Paused/);
    await p.locator('#clockLock').tap();assert.equal(await p.locator('#clockLock').getAttribute('aria-pressed'),'true');assert.equal(await p.evaluate(k=>localStorage.getItem(k),CLOCK),'on');
    await graphics(p);await p.locator('#performanceMode').selectOption('ultra');
    assert.match(await p.locator('#clockStatus').textContent(),/Stable clock.*target 20\.8 ticks\/s/);
    await p.locator('#batterySaver').tap();assert.match(await p.locator('#clockStatus').textContent(),/Battery saver.*target 11\.8 ticks\/s/);
    await p.locator('#batterySaver').tap();assert.match(await p.locator('#clockStatus').textContent(),/target 20\.8 ticks\/s/);
    assert.equal(await p.evaluate(key=>localStorage.getItem(key),SAVE),originalSave,'clock choice cannot modify saves');
    await p.reload();await p.locator('#viewport canvas').waitFor({timeout:25000});await p.waitForFunction(()=>document.getElementById('loading').classList.contains('hide'));await settings(p);
    assert.equal(await p.locator('#clockLock').getAttribute('aria-pressed'),'true','clock setting persisted separately');assert.match(await p.locator('#clockStatus').textContent(),/Stable clock/);
    await p.locator('#clockLock').tap();assert.equal(await p.evaluate(k=>localStorage.getItem(k),CLOCK),'off');
   }
   await graphics(p);await p.locator('#performanceMode').selectOption('balanced');await p.locator('#speed').tap();await p.locator('#speed').tap();
   assert.equal(await p.locator('#speed').textContent(),'4× speed');if(build==='candidate')assert.match(await p.locator('#clockStatus').textContent(),/target 83\.3 ticks\/s/);
   // Test-only real per-tick CPU floor exposes the partial-batch issue while
   // leaving terrain/factory work intact. Production code has no busy wait.
   await p.evaluate(async ({build})=>{const {World}=await import('/'+build+'/js/world.js?v=0570');const original=World.prototype.simulate;window.__pacingCount=0;World.prototype.simulate=function(){const start=performance.now();const result=original.call(this);while(performance.now()-start<5.2){}window.__pacingCount++;return result}},{build});
   await p.locator('#menuPlay').tap();assert.equal(await p.locator('#pause').textContent(),'Pause');await p.waitForTimeout(800);
   const measure=await p.evaluate(()=>new Promise(resolve=>{
    const start=performance.now(),initial=window.__pacingCount,dts=[];let last;
    const frame=t=>{if(last!==undefined)dts.push(t-last);last=t;if(performance.now()-start>=4000){const elapsed=performance.now()-start;resolve({elapsed,ticks:window.__pacingCount-initial,frames:dts.length,dts})}else requestAnimationFrame(frame)};requestAnimationFrame(frame)
   }));
   await p.locator('#pause').tap();assert.equal(await p.locator('#pause').textContent(),'Resume');const paused=await p.evaluate(()=>window.__pacingCount);await p.waitForTimeout(250);assert.equal(await p.evaluate(()=>window.__pacingCount),paused,'pause prevents further commits');
   const {elapsed,ticks,frames,dts}=measure;assert(ticks>100&&frames>30,'actual game progressed and rendered');const sorted=dts.slice().sort((a,b)=>a-b),sum=dts.reduce((a,b)=>a+b,0),r={build,round,ticks,seconds:+(elapsed/1000).toFixed(2),ticksPerSecond:+(ticks*1000/elapsed).toFixed(2),fps:+(frames*1000/sum).toFixed(2),p95:+sorted[Math.ceil(.95*sorted.length)-1].toFixed(2)};
   console.log('PACED ACTUAL GAME SAMPLE',JSON.stringify(r));samples.push(r);
  }finally{await c.close()}
 };
 try{
  for(let round=1;round<=2;round++)for(const build of round===1?['baseline','candidate']:['candidate','baseline'])await sample(build,round);
  assert.deepEqual(errors,[]);
  const summary={};for(const build of ['baseline','candidate']){const rows=samples.filter(s=>s.build===build);summary[build]={};for(const field of ['ticksPerSecond','fps','p95'])summary[build][field]=+(rows.reduce((n,s)=>n+s[field],0)/rows.length).toFixed(2)}
  console.log('PACED ACTUAL GAME COMPARISON (4×, artificial 5.2ms terrain CPU floor, software Chromium, not physical FPS)',JSON.stringify(summary));
  if(process.env.OUTPUT_DIR)fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'pace-comparison.json'),JSON.stringify({samples,summary},null,2));
  console.log('PACED ACTUAL GAME PASS: settings target and battery override, retained separate clock preference, no save modification, real fast-forward and pause, no page errors; timing informational')
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});

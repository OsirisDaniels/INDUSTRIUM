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
 if(await normal.locator('#menuResume').isDisabled()){await normal.locator('[data-menu-action=new]').tap();await normal.locator('#worldSeed').fill('42');await normal.locator('#newWorldConfirm').tap()}else await normal.locator('#menuResume').tap();
 await normal.locator('#menuOpen').tap();await normal.locator('[data-menu-action=settings]').tap();await normal.locator('#menuPlay').tap();
 const group=normal.locator('details').filter({has:normal.locator('summary',{hasText:'Diagnostics'})});if(!await group.evaluate(el=>el.open))await group.locator('summary').tap();await normal.locator('#pause').tap();assert.equal(await normal.locator('#pause').textContent(),'Resume');
 await normal.evaluate(()=>{localStorage.setItem('industrium-performance','ultra');localStorage.setItem('industrium-sprites','off');localStorage.setItem('industrium-chunks','off');localStorage.setItem('industrium-hybrid','off');localStorage.setItem('industrium-engine-slot-1','{"sentinel":"manual slot"}');localStorage.setItem('industrium-save-v3','{"sentinel":"original"}');window.dispatchEvent(new Event('pagehide'))});
 const [lab]=await Promise.all([ctx.waitForEvent('page'),normal.locator('#renderLabLink').tap()]);await lab.waitForLoadState('domcontentloaded');lab.on('pageerror',e=>errors.push(e.message));await lab.locator('#stressRun').waitFor();
 await lab.evaluate(()=>{
  window.testStorageCalls=[];window.testSamples=[];window.testMaxFrames=0;
  window.addEventListener('message',e=>{if(e.origin!==location.origin)return;if(e.data?.kind==='test-storage-access')window.testStorageCalls.push(e.data.method);
   if(e.data?.kind==='industrium-render-lab'&&e.data.type==='complete'&&e.source===document.querySelector('#sampleFrame')?.contentWindow)window.testSamples.push(e.data.metrics)});
  new MutationObserver(()=>{window.testMaxFrames=Math.max(window.testMaxFrames,document.querySelectorAll('#sampleFrame').length)}).observe(document.body,{childList:true});
 });
 const storage=()=>normal.evaluate(()=>{const all={};for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);let val=localStorage.getItem(key);if(key==='industrium-phaser-engine-v1'){val=JSON.parse(val);delete val.savedAt}all[key]=val}return all});
 const before=await storage();await lab.locator('#stressRun').tap();await lab.locator('#sampleFrame').waitFor();assert(await lab.locator('#run').isDisabled());assert(await lab.locator('#stressRun').isDisabled());
 await lab.waitForFunction(()=>/3\/4 · stress worker · round 2 · (30|60|90|120|150|180|210)\/240 ticks/.test(document.getElementById('runStatus').textContent),{},{timeout:285000});
 await lab.frameLocator('#sampleFrame').locator('#viewport canvas').waitFor();
 if(process.env.OUTPUT_DIR)await lab.screenshot({path:path.join(process.env.OUTPUT_DIR,'stress-render-active.png')});
 await lab.waitForFunction(()=>!document.getElementById('stressRun').disabled,{},{timeout:195000});
 const result=await lab.locator('#report').inputValue(),summary=await lab.locator('#status').textContent();console.log(result);
 assert.match(summary,/Complete · matched conditions, real rendering and exact state PASS/);
 for(const round of [1,2])assert.match(result,new RegExp('STRESS.*round '+round+'.*equal settings PASS · actual rendering PASS · exact terrain/downstream state PASS · worker completed PASS','i'));
 const samples=await lab.evaluate(()=>window.testSamples);
 assert.equal(samples.length,4);assert.deepEqual(samples.map(m=>[m.load,m.round,m.mode]),[['stress',1,'standard'],['stress',1,'worker'],['stress',2,'worker'],['stress',2,'standard']]);
 for(const m of samples){
  assert.equal(m.ticks,240);assert.equal(m.machines,160);assert.equal(m.tier,'Balanced');assert.equal(m.speed,1);assert.equal(m.width,360);assert.equal(m.height,800);assert.equal(m.gpu,'Off');
  assert(m.postRenders>30);assert(m.terrainDraws>0);assert(m.machineDraws>0);assert(m.engineerDraws>0);assert(m.visibleMachines>0);assert(m.frames>30);
  for(const n of ['fps','p95','p99','ticksPerSecond','workMs','simMs','renderMs','workPerFrame','renderPerFrame'])assert(Number.isFinite(m[n])&&m[n]>0,n+' is real measured positive value');
  assert(m.p99>=m.p95);assert.equal(m.fallbacks,0);assert.equal(m.stale,0);assert.equal(m.error,'');
  assert.equal(m.workerCommits,m.mode==='worker'?240:0);
  for(const n of ['activeCells','activeChunks','chunkVisits','chunkSkips','pipeCacheHits','pipeCacheMisses'])assert(Number.isFinite(m[n])&&m[n]>=0,n+' reported');assert(m.activeCells>0&&m.activeChunks>0&&m.chunkVisits>0&&m.pipeCacheHits>0&&m.pipeCacheMisses>0);
  assert(m.sections&&typeof m.sections==='object');const sections=Object.values(m.sections);assert(sections.length>=3);assert(sections.every(v=>Number.isFinite(v)&&v>=0));assert(sections.some(v=>v>0));
 }
 assert.equal(await lab.locator('#sampleFrame').count(),0);assert.equal(await lab.evaluate(()=>window.testMaxFrames),1);
 assert(await lab.locator('#copy').isEnabled());assert(await lab.locator('#quickReport').isVisible());assert.equal(await lab.locator('#quickReport .sampleCard').count(),4);assert.deepEqual(await storage(),before,'Canonical preferences/save/slots must be unchanged');assert.deepEqual(await lab.evaluate(()=>window.testStorageCalls),[],'No actual storage calls from stress child');
 if(process.env.OUTPUT_DIR){fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'stress-render-report.txt'),result);fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'stress-render-metrics.json'),JSON.stringify(samples,null,2));await lab.screenshot({path:path.join(process.env.OUTPUT_DIR,'stress-render-results.png'),fullPage:true})}
 await lab.locator('#stressRun').tap();await lab.locator('#sampleFrame').waitFor();await lab.locator('#cancel').tap();await lab.waitForFunction(()=>!document.getElementById('stressRun').disabled);assert.match(await lab.locator('#status').textContent(),/Cancelled/);assert.equal(await lab.locator('#sampleFrame').count(),0);assert.deepEqual(await storage(),before);assert.deepEqual(await lab.evaluate(()=>window.testStorageCalls),[]);
 // Isolated CPU layout-preparation comparison, no rendering/GPU/device performance claim.
 const micro=await lab.evaluate(async()=>{
  const [{World},{Factory},{populateRenderFixture},{buildPipeRenderTopology,createPipeRenderTopologyCache}]=await Promise.all([import('../js/world.js?v=0570'),import('../js/factory.js'),import('./render-lab-runtime.js?v=0570'),import('./visuals.js?v=0550')]);
  const world=new World(),factory=new Factory(world),count=populateRenderFixture(world,factory,'stress'),machines=factory.machines,cache=createPipeRenderTopologyCache();
  const point=m=>m?[m.kind,m.x,m.y,m.dir||0]:null,signature=t=>JSON.stringify({nodes:t.nodes.map(point),neighbors:t.nodes.map(n=>[point(n),(t.neighbors.get(n)||[]).map(point)]),pumps:t.pumps.map(([p,n])=>[point(p),point(n)])});
  const canonical=buildPipeRenderTopology(machines),expected=signature(canonical);if(signature(cache.get(machines))!==expected)throw Error('Cached topology differs on stress fixture');
  for(let i=0;i<100;i++){buildPipeRenderTopology(machines);cache.get(machines)}
  const rounds=[];let checksum=0;const measure=fn=>{const t=performance.now();for(let i=0;i<500;i++){const g=fn(machines);checksum+=g.nodes.length+g.pumps.length}return performance.now()-t};
  for(let i=0;i<4;i++){const r={};for(const kind of i%2===0?['uncached','cached']:['cached','uncached'])r[kind]=measure(kind==='uncached'?buildPipeRenderTopology:m=>cache.get(m));rounds.push(r)}
  if(signature(cache.get(machines))!==expected||signature(buildPipeRenderTopology(machines))!==expected)throw Error('Topology changed during CPU sample');
  const median=k=>{const a=rounds.map(r=>r[k]).sort((a,b)=>a-b);return (a[1]+a[2])/2};
  return {machines:count,nodes:canonical.nodes.length,pumpLinks:canonical.pumps.length,iterationsPerRound:500,rounds,medianMs:{uncached:median('uncached'),cached:median('cached')},stats:cache.stats,checksum}
 });
 assert.equal(micro.machines,160);assert(micro.nodes>0&&micro.pumpLinks>0);assert.equal(micro.rounds.length,4);assert.equal(micro.stats.misses,1);assert(micro.stats.hits>=2100);assert(Object.values(micro.medianMs).every(n=>Number.isFinite(n)&&n>=0));console.log('PIPE LAYOUT CPU DIAGNOSTIC (software Chromium only; no GPU/device claim)',JSON.stringify(micro));if(process.env.OUTPUT_DIR)fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'stress-render-topology-cpu.json'),JSON.stringify(micro,null,2));
 assert(await lab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 console.log('STRESS RENDER LAB PASS: real 160-machine 360x800 renderer, 4 x 240 exact paced ticks, reversed paired order, measured p95/p99 and stage timings, one child, no real-save access/change, cancel removed frame, no errors/overflow');await ctx.close()
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
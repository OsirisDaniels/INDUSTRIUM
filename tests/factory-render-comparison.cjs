const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),{createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const roots={baseline:path.resolve(process.env.RENDER_BASELINE||process.env.FACTORY_BASELINE),candidate:process.cwd()};
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  if(pathname==='/comparison.html'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style></head><body></body></html>');return}
  try{
   const [,name,...parts]=pathname.split('/'),p=parts.join('/');
   if(!roots[name])throw Error('Unknown build');
   res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');
   if(p==='engine/phaser.min.js'){res.end(fs.readFileSync(process.env.PHASER_FILE));return}
   let content=fs.readFileSync(path.join(roots[name],p));if(p==='engine/index.html')content=content.toString().replace('<script src="https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js"></script>','<script src="./phaser.min.js"></script><script>(()=>{const Original=Phaser.Game;Phaser.Game=function(config){const game=new Original(config);window.__comparisonGame=game;return game};Phaser.Game.prototype=Original.prototype})()</script>');res.end(content)
  }catch(e){res.writeHead(404);res.end('Missing '+pathname)}
 }).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.addInitScript(()=>{if(!location.search.includes('renderLab='))return;for(const method of ['getItem','setItem','removeItem','clear','key'])Storage.prototype[method]=function(){throw Error('Canonical storage access forbidden')};});
  await page.goto('http://127.0.0.1:'+server.address().port+'/comparison.html');
  const client=await ctx.newCDPSession(page);await client.send('Emulation.setCPUThrottlingRate',{rate:3});
  const samples=[];
  for(let round=1;round<=2;round++){
   const jobs=round===1?[['baseline','standard'],['candidate','standard'],['candidate','worker'],['baseline','worker']]:[['baseline','worker'],['candidate','worker'],['candidate','standard'],['baseline','standard']];
   for(const [build,mode] of jobs){
    const token=build+'-'+mode+'-'+round;
    const result=await page.evaluate(({build,mode,round,token})=>new Promise((resolve,reject)=>{
     const frame=document.createElement('iframe');frame.src='/'+build+'/engine/index.html?'+new URLSearchParams({renderLab:'1',load:'stress',mode,round:String(round),token});
     let timer;const cleanup=()=>{clearTimeout(timer);window.removeEventListener('message',receive);frame.remove();};
     const receive=e=>{if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.kind!=='industrium-render-lab'||e.data.token!==token)return;if(e.data.type==='error'){cleanup();reject(Error(e.data.message))}else if(e.data.type==='complete'){
      // Test-only readback after the reported final frame; never part of measured frame work.
      try{const game=frame.contentWindow.__comparisonGame,scene=game.scene.getScene('FactoryWorld'),terrain=scene.textures.get('planet-terrain').getSourceImage(),bytes=terrain.getContext('2d').getImageData(0,0,terrain.width,terrain.height).data;
       if(terrain.width!==240||terrain.height!==160||bytes.length!==240*160*4)throw Error('Invalid final terrain canvas');
       crypto.subtle.digest('SHA-256',bytes).then(hash=>{const pixelHash=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');cleanup();resolve({metrics:e.data.metrics,state:e.data.state,pixelHash})},error=>{cleanup();reject(error)})
      }catch(error){cleanup();reject(error)}
     }};
     timer=setTimeout(()=>{cleanup();reject(Error('Timed out '+token))},110000);window.addEventListener('message',receive);document.body.append(frame)
    }),{build,mode,round,token});
    const m=result.metrics,h=createHash('sha256').update(result.state).digest('hex');
    assert.equal(m.ticks,240);assert.equal(m.machines,160);assert.equal(m.width,360);assert.equal(m.height,800);
    assert.equal(m.mode,mode);assert.equal(m.round,round);assert.equal(m.fallbacks,0);assert.equal(m.stale,0);assert.equal(m.error,'');
    assert.equal(m.workerCommits,mode==='worker'?240:0);assert(m.postRenders>30&&m.terrainDraws>0&&m.machineDraws>0&&m.engineerDraws>0);
    assert(m.sections['Factory + CORE']>0&&m.sections['Terrain physics']>0);if(mode==='worker')assert(m.workerCompute>0);assert(m.ticksPerSecond>0&&m.p95>0&&m.sections['Terrain render prep']>0);assert.match(result.pixelHash,/^[a-f0-9]{64}$/);
    samples.push({build,mode,round,h,pixelHash:result.pixelHash,metrics:m});
    console.log('CONSTRAINED RENDER SAMPLE',JSON.stringify({build,mode,round,hash:h,pixelHash:result.pixelHash,paintMs:m.sections['Terrain render prep'],factoryMs:m.sections['Factory + CORE'],terrainMainMs:m.sections['Terrain physics'],workerComputeMs:m.workerCompute,ticksPerSecond:m.ticksPerSecond,fps:m.fps,p95:m.p95,p99:m.p99,workPerFrame:m.workPerFrame,replyQueue:m.replyQueue}));
   }
  }
  assert.equal(new Set(samples.map(s=>s.h)).size,1,'Cross-build and cross-mode exact state');
  assert.equal(new Set(samples.map(s=>s.pixelHash)).size,1,'Exact final terrain canvas RGBA across both builds and modes');
  const fields=['load','seed','ticks','tier','speed','gpu','sprites','effects','chunks','weather','audio','battery','structures','hybrid','renderer','width','height','zoom','cameraX','cameraY','machines'];
  for(const s of samples)for(const k of fields)assert.equal(s.metrics[k],samples[0].metrics[k],k+' equality');
  assert.deepEqual(errors,[]);
  const averages={};
  for(const build of Object.keys(roots)){
   averages[build]={};
   for(const mode of ['standard','worker']){
    const a=samples.filter(s=>s.build===build&&s.mode===mode).map(s=>s.metrics),mean=fn=>Number((a.reduce((n,m)=>n+fn(m),0)/a.length).toFixed(2));
    averages[build][mode]={paintMs:mean(m=>m.sections['Terrain render prep']),factoryMs:mean(m=>m.sections['Factory + CORE']),terrainMainMs:mean(m=>m.sections['Terrain physics']),workerComputeMs:mean(m=>m.workerCompute),ticksPerSecond:mean(m=>m.ticksPerSecond),fps:mean(m=>m.fps),p95:mean(m=>m.p95),p99:mean(m=>m.p99),workPerFrame:mean(m=>m.workPerFrame),replyQueue:mean(m=>m.replyQueue)};
   }
  }
  console.log('CONSTRAINED RENDER COMPARISON (software Chromium 3x synthetic main-thread CPU slowdown, not A15)',JSON.stringify(averages));
  if(process.env.OUTPUT_DIR)fs.writeFileSync(path.join(process.env.OUTPUT_DIR,'factory-render-comparison.json'),JSON.stringify({samples,averages},null,2));
  console.log('CROSS-BUILD RENDER PASS: 1,920 exact committed ticks, both modes, 2 reversed rounds, matched conditions, actual renderer and exact final terrain canvas RGBA, no fallback/stale; no hardware claim');
  await ctx.close();
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});

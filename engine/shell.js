// INDUSTRIUM Alpha 0.14: unified Phaser-first game shell.
import {W,H,COLORS,T} from '../js/world.js?v=080-frontiers-final';
import {CATALOG,unlocked,unlockHint} from '../js/catalog.js?v=0510';
const $=id=>document.getElementById(id);
export function createGameShell({world,factory,operations,migration,notice,onTravel,onNewWorld,onPause,onSave,onBrush,onCreativeChange}){
 let current='',filter='All';const menu=$('mainMenu'),sheet=$('gameSheet'),map=$('atlasMap');
 const titles={build:'Factory construction',terrain:'Terrain laboratory',industry:'Industrial operations',map:'World atlas & saves',settings:'Game settings',guide:'Field manual'};
 function closeSheet(){current='';sheet.hidden=true;document.querySelectorAll('[data-pane]').forEach(b=>b.classList.remove('active'))}
 function menuVisible(){return !menu.hidden}
 function updateMenu(){const goals=factory.goals();$('menuCredits').textContent='$'+Math.floor(factory.credits).toLocaleString('en-NZ');$('menuMachines').textContent=factory.machines.length+' machines';$('menuSeed').textContent='Seed '+world.seed;$('menuProgress').textContent=goals.filter(g=>g.claimed).length+' / '+goals.length+' contracts'}
 function setMenu(open){menu.hidden=!open;if(open){closeSheet();onPause(true);updateMenu()}else onPause(false)}
 function syncSettings(){$('creative').textContent=factory.creative?'Creative On':'Career Mode';$('creative').classList.toggle('active',factory.creative);$('weather').textContent=factory.weather?'Weather On':'Weather Off';$('weather').classList.toggle('active',factory.weather)}
 function syncMaterials(){for(const b of document.querySelectorAll('[data-material]')){const locked=!factory.creative&&Number(b.dataset.material)!==-1;b.classList.toggle('locked',locked);b.disabled=locked;b.hidden=locked}}
 function refreshCatalog(){
  const q=$('machineSearch').value.trim().toLowerCase(),showLocked=$('showLocked').checked;
  let visible=0,hiddenLocked=0;
  for(const button of document.querySelectorAll('[data-machine]')){
   const kind=button.dataset.machine,info=CATALOG[kind]||{},category=info.category||'Other';
   const broad=['Fluids','Fluid systems'].includes(category)?'Fluid':['Separation','Refining','Smelting','Petrochemical'].includes(category)?'Processing':category;
   const matches=(filter==='All'||filter===category||filter===broad)&&(!q||(String(info.title||kind)+' '+category+' '+kind).toLowerCase().includes(q));
   const locked=!unlocked(kind,factory);
   button.hidden=!matches||(locked&&!showLocked);
   button.classList.toggle('locked',locked);
   button.title=locked?unlockHint(kind):info.description||kind;
   if(matches&&locked&&!showLocked)hiddenLocked++;
   if(!button.hidden)visible++;
  }
  $('buildCount').textContent=(visible?visible+(visible===1?' machine':' machines'):'No machines found')+(hiddenLocked?' · '+hiddenLocked+' locked':'');
 }
 function drawAtlas(){const ctx=map.getContext('2d',{alpha:false});if(!ctx)return;const pixels=ctx.createImageData(W,H),d=pixels.data;for(let i=0;i<world.grid.length;i++){const col=COLORS[world.grid[i]]||COLORS[0],j=i*4;d[j]=col[0];d[j+1]=col[1];d[j+2]=col[2];d[j+3]=255}ctx.putImageData(pixels,0,0);ctx.fillStyle='#effff2';for(const m of factory.machines)ctx.fillRect(m.x-1,m.y-1,3,3);ctx.fillStyle='#ffd477';for(const s of factory.surveys||[])ctx.fillRect(s.x-1,s.y-1,3,3);ctx.strokeStyle='#ffffff77';for(const x of [60,120,180]){ctx.beginPath();ctx.moveTo(x+.5,0);ctx.lineTo(x+.5,H);ctx.stroke()}}
 function openSheet(page,force=false){if(!Object.hasOwn(titles,page))return;if(menuVisible())setMenu(false);if(current===page&&!sheet.hidden){if(force){operations.render();return}closeSheet();return}current=page;sheet.hidden=false;$('sheetTitle').textContent=titles[page];document.querySelectorAll('[data-section]').forEach(el=>el.hidden=el.dataset.section!==page);document.querySelectorAll('[data-pane]').forEach(el=>el.classList.toggle('active',el.dataset.pane===page));if(page==='industry')operations.render();if(page==='map'){migration.render();$('migAtlas').click();drawAtlas()}if(page==='build')refreshCatalog();if(page==='terrain')syncMaterials();if(page==='settings')syncSettings()}
 const categories=['All','Power','Mining','Processing','Logistics','Fluid','Thermal','Exploration','Safety','Other'];
 $('machineFilters').innerHTML=categories.map((name,i)=>'<button type="button" data-category="'+name+'" class="'+(i===0?'active':'')+'">'+name+'</button>').join('');
 $('machineFilters').onclick=e=>{const b=e.target.closest('[data-category]');if(!b)return;filter=b.dataset.category;for(const el of $('machineFilters').querySelectorAll('button'))el.classList.toggle('active',el===b);refreshCatalog()};
 $('machineSearch').oninput=refreshCatalog;$('showLocked').onchange=refreshCatalog;
 $('brushSize').oninput=e=>{$('brushLabel').textContent=e.target.value+' px';onBrush(Number(e.target.value))};
 for(const b of document.querySelectorAll('[data-pane]'))b.onclick=()=>openSheet(b.dataset.pane);
 $('sheetClose').onclick=closeSheet;$('menuOpen').onclick=()=>setMenu(true);$('menuResume').onclick=()=>setMenu(false);$('menuClose').onclick=()=>setMenu(false);
 function openNewWorld(){$('worldSeed').value=Math.floor(Math.random()*2147483645)+1;$('newWorldDialog').hidden=false;closeSheet();onPause(true)}
 for(const b of document.querySelectorAll('[data-menu-action]'))b.onclick=()=>{const a=b.dataset.menuAction;if(a==='resume')setMenu(false);else if(a==='new'){setMenu(false);openNewWorld()}else{setMenu(false);openSheet(a==='import'||a==='saves'||a==='atlas'?'map':a);if(a==='import')$('migImport').click();if(a==='saves')$('migSlots').click()}};
 $('newWorldOpen').onclick=openNewWorld;$('newWorldCancel').onclick=()=>{$('newWorldDialog').hidden=true;onPause(menuVisible())};$('randomSeed').onclick=()=>{$('worldSeed').value=Math.floor(Math.random()*2147483645)+1};
 $('newWorldConfirm').onclick=()=>{const seed=Number($('worldSeed').value);if(!Number.isInteger(seed)||seed<1||seed>2147483646){notice('Enter a valid world seed');return}if(!confirm('Replace the Phaser autosave with a new world? Save a manual slot first if needed.'))return;onNewWorld(seed);$('newWorldDialog').hidden=true;onPause(false);updateMenu();notice('New world generated · Seed '+seed)};
 map.onclick=e=>{const r=map.getBoundingClientRect(),x=Math.max(0,Math.min(W-1,Math.floor((e.clientX-r.left)/r.width*W))),y=Math.max(0,Math.min(H-1,Math.floor((e.clientY-r.top)/r.height*H)));onTravel(x,y);closeSheet();notice('Travelled to '+world.region(x).title)};
 $('creative').onclick=()=>{factory.creative=!factory.creative;onCreativeChange?.(factory.creative);syncSettings();syncMaterials();refreshCatalog();onSave(true);notice(factory.creative?'Creative Sandbox enabled':'Career Mode enabled')};
 $('weather').onclick=()=>{factory.weather=!factory.weather;syncSettings();onSave(true);notice('World weather '+(factory.weather?'enabled':'disabled'))};
 $('guideSteps').innerHTML=[['01 · Power the factory','Build a Generator before installing powered equipment.','build'],['02 · Mine resources','Place drills near orange ore and collect the output.','build'],['03 · Shape the landscape','Career permits digging; Creative unlocks unlimited sand, water, oil and lava.','terrain'],['04 · Sell your products','Use the Market to turn processed inventory into credits.','industry'],['05 · Research and contracts','Claim industrial contracts and improve your machinery.','industry'],['06 · Explore four biomes','Travel to the coast, dunes, volcanoes and frozen highlands.','map'],['07 · Career or Creative','In Career, earn materials and excavate; Creative allows free painting.','settings'],['08 · Save and import','Manual slots preserve your engineer, automation and planetary history.','map'],['09 · Play on foot','Select Walk, use the phone joystick and JUMP, or tap the world to travel.','map'],['10 · Industrial intelligence','Open Industry then CORE to manage automation and inspect forecasts.','industry'],['12 · Mine supports','Leave firm pillars or build a Mine Support in tunnel air with the roof and floor within seven cells. CORE and Overview warn of rising roof stress. Inspect load versus rating; add supporting props or repair a damaged one.','build'],['11 · Water pipe networks','Pause while building. Put the first pipe at the pump outlet; place more pipes 4–6 cells apart in straight rows, then a Pipe Outlet facing clear terrain. Inspect pressure and pause the pump before repairing a burst. Rotate an inline Water Valve to match the pipe axis; close it to isolate sections. A connected Water Tank stores 32 units while discharge is closed and drains when reopened.','build'],['14 · Steam networks','Unlock with advanced fluid machinery. Lilac Steam Pumps capture actual steam, and matching Pipes, Valves, Tanks and Outlets carry it separately from water and oil. A sealed tank stores 32 game units, without modeling internal condensation. Released steam resumes normal terrain physics.','build'],['13 · Oil networks','Unlocks with petroleum-era machinery. Amber Oil Pumps, Pipes, Valves, Tanks and Outlets move actual crude oil separately from water. Use matching equipment only, and inspect pressure and tank fill. No oil is created by the network.','build']].map(([a,b,c])=>'<button type="button" class="guideStep" data-guide="'+c+'"><b>'+a+'</b><small>'+b+'</small></button>').join('');
 $('guideSteps').onclick=e=>{const b=e.target.closest('[data-guide]');if(b)openSheet(b.dataset.guide)};
 $('factoryTools').addEventListener('click',e=>{const b=e.target.closest('[data-machine]');if(!b)return;if(unlocked(b.dataset.machine,factory))closeSheet()});
 $('materials').addEventListener('click',e=>{const b=e.target.closest('[data-material]');if(b&&b.dataset.restricted==='1'&&!factory.creative)notice('This resource requires Creative Sandbox. Change playstyle in Settings.');else if(b)closeSheet()});
 syncSettings();syncMaterials();updateMenu();return{openSheet,closeSheet,setMenu,menuVisible,refreshCatalog,syncMaterials,drawAtlas,updateMenu};
}

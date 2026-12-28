// Hand-drawn 32 px sprites. Conveyor and pump outlets point east in the atlas.
export const machineArt = {
 generator(rect, frame) {
  rect(4, 25, 24, 4, '#17262c');
  rect(5, 9, 22, 17, '#385950');
  rect(7, 7, 15, 3, '#74978b');
  rect(8, 12, 15, 11, '#132c2b');
  rect(23, 5, 4, 9, '#648178');
  for (let i = 0; i < 4; i++) {
   rect(9 + i * 3, 14, 2, 7, frame === i + 1 ? '#bbffe3' : '#5aa589');
  }
  rect(4, 26, 5, 4, '#577269');
  rect(23, 26, 5, 4, '#577269');
 },
 drill(rect, frame) {
  rect(4, 7, 5, 21, '#8f6a44');
  rect(23, 7, 5, 21, '#8f6a44');
  rect(3, 26, 8, 3, '#e9b562');
  rect(21, 26, 8, 3, '#e9b562');
  rect(7, 5, 18, 11, '#d29244');
  rect(8, 6, 16, 3, '#ffe096');
  rect(10, 10, 12, 4, '#5b4734');
  rect(14, 14, 4, 8, '#b7cbcc');
  const bitY = 19 + [0, 1, 3, 4, 2][frame];
  rect(11, bitY, 10, 3, '#728a90');
  rect(13, bitY + 3, 6, 3, '#b7cbcc');
  rect(15, bitY + 6, 2, 2, '#ffe096');
 },
 belt(rect, frame) {
  rect(2, 10, 28, 12, '#253b43');
  rect(3, 10, 26, 2, '#8babaa');
  rect(3, 20, 26, 2, '#8babaa');
  for (let i = 0; i < 6; i++) rect(4 + i * 4, 13, 2, 6, '#526d75');
  if (frame) rect(4 + (frame - 1) * 5, 14, 4, 4, '#f4c777');
  rect(19, 15, 8, 2, '#d4ece4');
  rect(24, 13, 2, 6, '#d4ece4');
 },
 pump(rect, frame) {
  rect(6, 25, 18, 3, '#42747d');
  rect(7, 8, 15, 17, '#337783');
  rect(10, 6, 9, 3, '#91c8ce');
  rect(19, 13, 10, 7, '#618b93');
  rect(27, 12, 3, 9, '#92b8bb');
  rect(10, 11, 10, 11, '#173f53');
  rect(11, 16 - (frame % 3), 8, 5 + (frame % 3), frame ? '#6be2f3' : '#427c99');
  if (frame) rect(22, 15, 4, 3, '#a3f4ff');
 },

 // All frames are authored on a 32px grid. East-oriented machinery has a visible outlet.
 collector(r,f){base(r,'#a57a4d');r(5,6,22,4,'#efd39a');r(7,10,18,3,'#a57a4d');r(10,13,12,4,'#594738');r(13,17,6,9,'#e6aa60');r(12,19+(f%3),8,3,'#f5cd81')},
 furnace(r,f){heat(r,f,false);r(5,7,4,12,'#c78561')},
 refinery(r,f){heat(r,f,true);r(22,4,5,15,'#9faaa9');r(21,3,7,3,'#c0cbca')},
 kiln(r,f){base(r,'#a97655');r(4,9,24,15,'#5f4b47');r(7,11,18,11,'#3d2527');r(9,13,14,7,f?'#fda859':'#a95543');r(11+f%3,14,6,4,'#ffd089');r(9,6,5,4,'#ad8473')},
 solar(r,f){base(r,'#607c8c');r(3,5,26,18,'#1d3e5e');r(4,6,24,16,'#3b80b0');for(let i=0;i<3;i++)r(6+i*8,7,1,14,'#acd9ee');r(4,13,24,1,'#a1d8f1');r(14,24,4,4,'#b1c5c6');if(f)r(5+f*4,7,3,4,'#e4faff')},
 storage(r,f){depot(r,f,false)},
 warehouse(r,f){depot(r,f,true)},
 wind(r,f){base(r,'#96aab1');r(14,12,4,15,'#b3c8cb');r(12,9,8,5,'#507883');const phase=f%4; if(phase===0||phase===2){r(15,1,2,11,'#d5e4df');r(4,10,12,2,'#a2c6ca');r(16,12,2,10,'#b9d5d5')}else{r(8,3,3,8,'#d5e4df');r(17,11,12,3,'#b9d5d5');r(12,14,3,8,'#a2c6ca');if(phase===3)r(19,14,3,5,'#e2f0e8')}r(14,10,4,4,'#f1df9c')},
 crusher(r,f){base(r,'#d2a56b');r(4,5,24,18,'#635646');r(6,6,20,3,'#e1be78');r(7,11,8,9,'#9ba3a0');r(17,11,8,9,'#c0c9c3');for(let i=0;i<3;i++){r(13,12+i*3,3,2,'#e4e4cc');r(16,12+i*3,3,2,'#626a69')}r(13,22-(f%3),6,4,'#c28d4e')},
 deepdrill(r,f){machineArt.drill(r,f);r(2,4,4,23,'#936f41');r(26,4,4,23,'#936f41');r(7,3,18,3,'#e4b966');r(11,8,10,4,'#583e31')},
 support(r){r(3,3,26,4,'#b1c6c6');r(3,25,26,4,'#788d91');r(11,7,10,18,'#465b62');r(13,7,6,18,'#c1d0c7');r(14,12,4,7,'#ecbf71');r(8,17,4,4,'#9eaab0');r(20,17,4,4,'#9eaab0')},
 pipe(r,f){r(12,3,8,26,'#547985');r(3,12,26,8,'#547985');r(13,3,6,26,'#9cb6ba');r(3,13,26,6,'#9cb6ba');r(8,8,16,16,'#375964');r(10,10,12,12,'#899fa4');r(13,13,6,6,f?'#7fe6ee':'#3e6c81');r(9,9,2,2,'#dae0d5');r(21,21,2,2,'#dae0d5')},
 pipevalve(r,f){r(2,12,28,8,'#526e76');r(2,13,28,4,'#a8c4c4');r(4,10,3,12,'#73949a');r(25,10,3,12,'#73949a');r(10,8,12,16,'#354c58');r(11,10,10,12,'#b4a581');r(14,11,4,10,'#223b46');if(f===0){r(14,4,4,18,'#df914e');r(12,4,8,4,'#f7c274');r(12,15,8,3,'#efad6e')}else{r(9,4,14,4,'#9be6cc');r(15,8,2,6,'#c0e6d5');r(5+f*4,14,3,3,'#70d9ec')}},
 watertank(r,f){r(6,27,20,3,'#28434e');r(4,12,24,7,'#648f99');r(12,4,8,24,'#6c969f');r(7,5,18,23,'#274653');r(8,6,16,21,'#829da5');r(10,8,12,17,'#244954');r(11,24-f*4,10,f?f*4:1,f?'#5abbd5':'#53717a');r(11,9,2,15,'#9cc3c6');r(15,25,5,2,'#c6d8d5');r(7,4,18,3,'#aec6c7');r(7,26,18,3,'#64858c')},
 pipeoutlet(r,f){r(3,10,16,12,'#4d7f8b');r(4,12,12,3,'#a2bec0');r(13,8,6,16,'#365964');r(18,11,10,10,'#8cb7be');r(26,10,3,12,'#bfd9d9');if(f){r(25,14,5,3,'#8df1ff');r(27,18,3,2,'#63b5e5')}},
 steampump(r,f){machineArt.pump(steamPaint(r),f);r(7,8,4,2,'#e2d6fc');r(14,8,4,2,'#e2d6fc')},
 steampipe(r,f){machineArt.pipe(steamPaint(r),f);r(8,10,4,2,'#f5edff');r(20,20,4,2,'#f5edff')},
 steamvalve(r,f){machineArt.pipevalve(steamPaint(r),f);r(4,10,4,2,'#e4d5ff');r(24,10,4,2,'#e4d5ff')},
 steamtank(r,f){machineArt.watertank(steamPaint(r),f);r(8,4,5,2,'#f5edff');r(19,4,5,2,'#f5edff')},
 steamoutlet(r,f){machineArt.pipeoutlet(steamPaint(r),f);r(5,10,4,2,'#f5edff');r(11,10,4,2,'#f5edff')},
 oilpump(r,f){machineArt.pump(oilPaint(r),f);r(7,8,4,2,'#f5c46e');r(14,8,4,2,'#f5c46e')},
 oilpipe(r,f){machineArt.pipe(oilPaint(r),f);r(8,10,4,2,'#ffd67e');r(20,20,4,2,'#ffd67e')},
 oilvalve(r,f){machineArt.pipevalve(oilPaint(r),f);r(4,10,4,2,'#f1bd63');r(24,10,4,2,'#f1bd63')},
 oiltank(r,f){machineArt.watertank(oilPaint(r),f);r(8,4,5,2,'#ffd67e');r(19,4,5,2,'#ffd67e')},
 oiloutlet(r,f){machineArt.pipeoutlet(oilPaint(r),f);r(5,10,4,2,'#ffd67e');r(11,10,4,2,'#ffd67e')},
 sifter(r,f){base(r,'#5f9090');r(4,7,24,5,'#85b8b6');r(6,12,20,10,'#41666f');for(let i=0;i<4;i++)r(7,13+i*2,18,1,'#a0c9c3');r(7+f*3,14,3,3,'#e3c17d');r(12,23,8,4,'#99734f')},
 hopper(r,f){base(r,'#9eaa78');r(4,5,22,6,'#c1b894');r(6,11,18,5,'#947f5c');r(9,16,13,5,'#6f644d');r(13,21,14,5,'#c1aa76');if(f)r(20+f,22,3,3,'#ffe2a3')},
 press(r,f){base(r,'#a68f69');r(4,5,5,20,'#7f8887');r(23,5,5,20,'#7f8887');r(4,5,24,5,'#b9b8a3');r(13,10,6,6+f,'#c7cfc6');r(9,16+f,14,4,'#798f91');r(11,24,10,3,'#ebbd57')},
 filter(r,f){machineArt.belt(r,f);r(7,8,10,16,'#816d46');r(9,11,6,10,'#edc059');r(10,12,3,3,'#fff0aa')},
 cooler(r,f){base(r,'#4788ac');r(4,7,24,17,'#527e9c');for(let i=0;i<4;i++)r(7+i*5,8,3,13,'#a4d6ed');r(14,8,4,16,'#d4f5ff');r(7,14,18,3,'#d4f5ff');if(f)r(7+f*4,23,3,3,'#99edff')},
 mixer(r,f){base(r,'#a79771');r(5,6,22,5,'#bbd1c7');r(7,11,18,14,'#647d7e');r(10,12,12,10,'#3d666c');r(11,17-(f%3),10,5+(f%3),'#a99268');r(14+(f%3),11,3,8,'#d4d4b5');r(24,21,5,4,'#8eacaa')},
 surveyor(r,f){base(r,'#507f94');r(14,12,4,15,'#9cbac0');r(5,5,22,4,'#bccbd0');r(7,9,18,4,'#789eaa');r(10,13,12,3,'#527c9d');r(13,15,6,4,'#a0ced5');r(4+f*4,7,4,2,f?'#70e5bd':'#567c82')},
 excavator(r,f){base(r,'#a78454');r(3,20,21,7,'#4a575b');for(let i=0;i<4;i++)r(5+i*5,22,3,3,'#93a5a2');r(5,7,17,13,'#b78a48');r(7,9,8,7,'#294d63');r(18,13,7,7,'#d9b879');r(24,10+(f%3),5,12,'#869da1');r(27,11+(f%3),3,3,'#cfd5bd')},
 oilrig(r,f){base(r,'#6f7f7d');r(5,4,22,3,'#a8b8b3');r(7,7,4,20,'#788681');r(21,7,4,20,'#788681');r(7,14,18,2,'#b9a77b');r(12,8,5,13,'#303e47');r(14,8+f*2,3,7,'#d3be88');r(16,22,13,4,'#4f797a')},
 distiller(r,f){base(r,'#a18165');r(5,6,12,20,'#8e9e9c');r(7,7,7,17,'#c1c6ad');r(18,8,8,16,'#667e87');r(20,10,4,12,'#bcad7d');r(16,8,4,3,'#b5c4ba');r(25,20,5,3,'#d7be79');if(f)r(21,12+f*2,2,3,'#ffdd88')},
 crystaldrill(r,f){machineArt.drill(r,f);r(7,5,18,5,'#8f66c3');r(9,7,14,3,'#e1b4f2');r(12,19+(f%3),8,5,'#b8a6e8');r(14,22+(f%3),4,5,'#e8c7ff')},
 condenser(r,f){base(r,'#628c98');r(4,8,23,16,'#476b7d');for(let i=0;i<4;i++)r(6+i*5,9,3,13,'#b1d5d5');r(24,16,6,5,'#89b6c3');if(f)r(26,17,3,3,'#93eff3')},
 waterwheel(r,f){base(r,'#5c8e9d');r(5,6,22,20,'#264b61');r(8,4,16,24,'#528995');r(5,8,22,16,'#528995');r(9,9,14,14,'#2d5367');r(14,6,4,20,'#acc7c4');r(6,14,20,4,'#acc7c4');if(f%2){r(10,10,4,4,'#9fe3e8');r(18,18,4,4,'#9fe3e8');if(f===3)r(18,10,4,4,'#d5eff1')}r(14,14,4,4,'#e0c997')},
 combustor(r,f){heat(r,f,true);r(4,5,9,4,'#ac8d6b');r(17,3,5,6,'#ad9b86');r(23,5,4,8,'#ad9b86');r(7,24,18,3,'#caa158')},
 stabilizer(r,f){base(r,'#6c9a85');r(4,6,24,18,'#365d59');r(7,9,18,12,'#7bb6a0');r(10,12,12,6,'#2d5e5b');r(14,10,4,10,f?'#e7ffd4':'#a6dcab');r(10,13,12,4,f?'#e7ffd4':'#a6dcab')},
 battery(r,f){base(r,'#658a72');r(5,8,22,17,'#365f53');r(8,5,4,4,'#c3d1b5');r(20,5,4,4,'#c3d1b5');for(let i=0;i<4;i++)r(7+i*5,11,4,11,i<f?'#a4f0ad':'#618e78');r(13,15,6,2,'#e5e9a2')}

};

const oilPalette={"#42747d":"#765332","#337783":"#8d6430","#91c8ce":"#e2b96c","#618b93":"#9d7842","#92b8bb":"#e3bd77","#173f53":"#392d20","#6be2f3":"#ffcf75","#427c99":"#996b33","#a3f4ff":"#ffe098","#547985":"#856439","#9cb6ba":"#c8a66b","#375964":"#503a24","#899fa4":"#a68c5f","#7fe6ee":"#e7b451","#3e6c81":"#684521","#dae0d5":"#f8db9b","#526e76":"#765838","#a8c4c4":"#d8b97d","#73949a":"#a58450","#354c58":"#534128","#b4a581":"#b69160","#223b46":"#3e2c1d","#70d9ec":"#e0b65e","#28434e":"#4b3622","#648f99":"#947347","#6c969f":"#9b7a49","#274653":"#5c4227","#829da5":"#ae905d","#244954":"#3f2d20","#5abbd5":"#bd8838","#53717a":"#785b39","#9cc3c6":"#e2c48c","#c6d8d5":"#e8ce98","#aec6c7":"#d3ad68","#64858c":"#957245","#4d7f8b":"#897044","#a2bec0":"#d0b078","#365964":"#513c27","#8cb7be":"#c09d61","#bfd9d9":"#f0d39a","#8df1ff":"#ffda88","#63b5e5":"#c59b4b"};
const oilPaint=r=>(x,y,w,h,c)=>r(x,y,w,h,oilPalette[c]||c);
const steamPalette={"#42747d":"#75678f","#337783":"#8273a5","#91c8ce":"#d5c4f4","#618b93":"#9a8eb2","#92b8bb":"#dbcaf4","#173f53":"#3d3657","#6be2f3":"#e9d9ff","#427c99":"#756598","#a3f4ff":"#faf3ff","#547985":"#8b7ba5","#9cb6ba":"#beb3d9","#375964":"#51446c","#899fa4":"#a69aba","#7fe6ee":"#e1d3fa","#3e6c81":"#685980","#dae0d5":"#f4edff","#526e76":"#77698e","#a8c4c4":"#cfc4e6","#73949a":"#a896c1","#354c58":"#51456b","#b4a581":"#b7a4cf","#223b46":"#3d3558","#70d9ec":"#d4bff4","#28434e":"#473c65","#648f99":"#9686b6","#6c969f":"#9e8dc0","#274653":"#51436e","#829da5":"#a99bc2","#244954":"#473c62","#5abbd5":"#c3a9ee","#53717a":"#786994","#9cc3c6":"#decff8","#c6d8d5":"#ece3fa","#aec6c7":"#cfc1e8","#64858c":"#9b8bb5","#4d7f8b":"#8b7ca8","#a2bec0":"#c7badd","#365964":"#53466f","#8cb7be":"#b2a1cf","#bfd9d9":"#f0e4ff","#8df1ff":"#f7efff","#63b5e5":"#c4acee"};
const steamPaint=r=>(x,y,w,h,c)=>r(x,y,w,h,steamPalette[c]||c);
function base(r,c){r(3,26,26,3,'#172a31');r(4,24,24,3,c);r(6,28,5,2,'#647c80');r(21,28,5,2,'#647c80')}
function heat(r,f,large){base(r,'#a77860');r(4,7,24,17,'#72544d');r(6,8,20,3,'#c78f68');r(7,12,18,12,'#3c3438');r(10,14,12,8,f?'#f38f51':'#974b43');r(13,16-(f%3),6,6+(f%3),f?'#ffda8e':'#af654c');if(large)r(23,3,4,6,'#b9a08c')}
function depot(r,f,wide){base(r,'#8d9c8c');r(4,6,24,20,'#647e79');r(4,5,24,4,'#adba9e');r(6,10,wide?20:13,14,'#3b5b59');for(let i=0;i<(wide?4:3);i++)r(7+i*4,12,2,10,'#9cae9a');if(!wide){r(21,12,5,12,'#a9b59c');r(22,14,3,3,f?'#e9c774':'#c7d5b8')}else r(9+f*3,18,4,3,'#ddc48c')}

export function isMachineAnimating(m,power) {
 if(m.autoHold||m.safetyHold||m.integrity===0)return false;
 const action=m.lastAction||'';
 if(m.kind==='support')return false;
 if(['watertank','oiltank','steamtank'].includes(m.kind))return false;
 if(['pipevalve','oilvalve','steamvalve'].includes(m.kind))return !m.pipeBurst&&!m.valveClosed&&m.pipeWater>0;
 if(['pipe','pipeoutlet','oilpipe','oiloutlet','steampipe','steamoutlet'].includes(m.kind))return !m.pipeBurst&&(m.pipeWater>0||/^(Water|Oil|Steam) discharged$/.test(action));
 if(m.kind==='generator'||m.kind==='wind'||m.kind==='solar')return true;
 if(m.kind==='waterwheel')return !!power?.waterFlow;
 if(m.kind==='combustor')return m.burn>0;
 if(m.kind==='battery')return /^(Charging|Powering grid)/.test(action);
 if(['pump','oilpump','steampump'].includes(m.kind)&&m.pumpClosed)return false;
 if(!power?.online&&!['belt','storage','warehouse'].includes(m.kind))return false;
 return /^(Mining|Sending|Receiving|Collected|Released|Extracting|Excavating|Crushing|Smelting|Sifting|Firing|Pressing|Freezing|Hydrating|Recovering|Condensing|Contained|Survey marker|Searching beneath|Pumping|Feeding pipe|Pumped|Banked)/.test(action);
}

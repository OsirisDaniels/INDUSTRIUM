// Alpha 0.42: discrete game roof loads and load-bearing mine props.
// These are bounded gameplay scores, not real structural engineering calculations.
import {T,W,H} from './world.js?v=080-frontiers-final';
export const SUPPORT_LIMIT=64,SUPPORT_REACH=6,SUPPORT_HEIGHT=7,SUPPORT_FAILURE=15;
export const isSupport=m=>m?.kind==='support';
export const roofMaterial=new Set([T.SANDSOIL,T.ICE,T.GLASS,T.STONE]);
export const firmTerrain=new Set([T.STONE,T.BASALT,T.METAL,T.OBSIDIAN,T.SANDSOIL]);
const structuralTerrain=new Set([...firmTerrain,T.ICE,T.GLASS]);
const maxSpan=12;
export function supportGeometry(world,m){
 const {x,y}=m;
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<2||x>W-3||y<69||y>H-4)return {roof:null,floor:null,anchored:false};
 const scan=(dy,set)=>{for(let d=1;d<=SUPPORT_HEIGHT;d++){
  const py=y+dy*d;if(!world.inside(x,py)||world.blocks[py*W+x])return null;
  const t=world.at(x,py);if(set.has(t))return py;
  if(structuralTerrain.has(t))return null;
 }return null};
 const roof=scan(-1,structuralTerrain),floor=scan(1,firmTerrain);
 return {roof,floor,anchored:roof!==null&&floor!==null};
}
export function supportPlacement(world,x,y){
 if(!world.inside(x,y)||world.at(x,y)!==T.AIR||world.blocks[y*W+x])return 'Place a mine support in open tunnel air';
 const g=supportGeometry(world,{x,y});return g.roof===null?'Needs solid roof within 7 cells':g.floor===null?'Needs firm floor within 7 cells':null;
}
// Evaluate a roof cell exposed to air underneath. The closest solid side
// pillars and the contiguous overburden determine a conservative load.
export function naturalRoof(world,x,y){
 if(x<2||x>W-3||y<68||y>H-4)return null;
 const p=y*W+x,g=world.grid,b=world.blocks,t=g[p];
 if(!roofMaterial.has(t)||b[p]||g[p+W]!==T.AIR||b[p+W]||!structuralTerrain.has(g[p-W]))return null;
 let depth=1;
 for(let d=1;d<=7&&structuralTerrain.has(g[p-d*W]);d++)depth++;
 const anchor=dir=>{
  for(let d=1;d<=maxSpan;d++){const xx=x+d*dir;if(xx<1||xx>=W-1)return d;const i=y*W+xx;
   if(!structuralTerrain.has(g[i]))break;
   if(firmTerrain.has(g[i+W])&&!b[i+W])return d;
  }
  return maxSpan+1;
 };
 const span=anchor(-1)+anchor(1)-1;
 const safe=t===T.STONE?15:t===T.SANDSOIL?6:5;
 // Strong rock only fails under especially wide, deep unsupported arches.
 const load=span<=safe||t===T.STONE&&depth<5?0:Math.min(180,(span-safe)*(t===T.STONE?5:7)+Math.max(0,depth-2)*5);
 return {x,y,p,t,span,depth,load};
}
export function buildSupportReports(world,machines){
 const reports=machines.filter(isSupport).slice(0,SUPPORT_LIMIT).map(m=>{
  const geometry=supportGeometry(world,m),rating=Math.max(0,Math.floor(m.integrity??100));
  return {m,...geometry,rating,load:0,condition:rating<=SUPPORT_FAILURE?'Support failed':!geometry.anchored?'Support unanchored':'Bearing load'};
 });
 // Sample five roof positions per prop, and share the estimated load of
 // nearby overlapping anchored props. No full physics/grid pass.
 const active=reports.filter(r=>r.anchored&&r.rating>SUPPORT_FAILURE);
 for(const r of active){
  let load=0;
  for(const dx of [-4,-2,0,2,4]){
   const roof=naturalRoof(world,r.m.x+dx,r.roof);if(!roof)continue;
   const shared=active.filter(a=>Math.abs(a.m.x-roof.x)<=SUPPORT_REACH&&Math.abs(a.roof-roof.y)<=1).length;
   load=Math.max(load,Math.ceil(roof.load/Math.max(1,shared)));
  }
  r.load=load;
  r.condition=load>r.rating?'Support overloaded':'Bearing load';
 }
 return reports;
}
export function braceRoof(roof,reports){
 let capacity=0;
 for(const r of reports){if(!r.anchored||r.rating<=SUPPORT_FAILURE||Math.abs(r.roof-roof.y)>1)continue;const d=Math.abs(r.m.x-roof.x);if(d<=SUPPORT_REACH)capacity+=Math.floor(r.rating*(1-d/(SUPPORT_REACH+2)))}
 return {...roof,capacity,risk:Math.max(0,roof.load-capacity)};
}

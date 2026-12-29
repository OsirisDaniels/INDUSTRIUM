// Read actual durable saved metadata without generating/replacing a world.
import {W,H,T} from '../js/world.js?v=080-frontiers-final';
import {validateWaterNetworkSave} from '../js/pipes.js?v=0510';
const TILE_COUNT=Object.keys(T).length;
export function validMenuSave(s,{legacy=false}={}){
 if(!s||!Array.isArray(s.grid)||!(s.grid.length===W*H||legacy&&s.grid.length===160*120)||!s.factory||typeof s.factory!=='object')return false;
 if(s.grid.some(t=>!Number.isInteger(t)||t<0||t>=TILE_COUNT))return false;
 const machines=s.factory.m||s.factory.machines||[];
 if(!Array.isArray(machines)||machines.some(m=>!m||typeof m.kind!=='string'||!Number.isInteger(m.x)||!Number.isInteger(m.y)))return false;
 try{validateWaterNetworkSave(machines,s.grid);return true}catch{return false}
}
export function saveSummary(s,locale='en-NZ'){
 const f=s.factory||{},machines=f.m||f.machines||[],savedAt=Number(s.savedAt);
 return {credits:Math.floor(Number(f.credits??f.money??600)||0),machines:machines.length,seed:Number.isFinite(s.seed)?s.seed:null,mode:f.creative===undefined?(Array.isArray(f.m)||Array.isArray(f.machines)?'Creative':'Career'):f.creative?'Creative':'Career',cycle:Math.max(0,Math.floor(Number(f.cycle)||0)),contracts:Array.isArray(f.claimed)?f.claimed.length:0,date:Number.isFinite(savedAt)&&savedAt>0&&savedAt<8640000000000000?new Date(savedAt).toLocaleString(locale):'Date unavailable'}
}
export function readMenuSave(storage,key,{legacy=false}={}){
 try{const raw=storage.getItem(key);if(raw===null||raw===undefined)return {exists:false,valid:false,summary:null};const save=JSON.parse(raw);return validMenuSave(save,{legacy})?{exists:true,valid:true,summary:saveSummary(save)}:{exists:true,valid:false,summary:null}}catch{return {exists:true,valid:false,summary:null}}
}

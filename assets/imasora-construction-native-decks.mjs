import {readReel,reelParts} from './imasora-construction-reel.mjs?v=121tq-upper-roads';
import {FIELD} from './imasora-construction-shared-field.mjs?v=120ey';
import {createVehicleSurfaceIndex} from './imasora-construction-vehicle-elevation.mjs?v=120ov';
import {chooseVehicleHeight} from './imasora-construction-vehicle-elevation.mjs?v=120ov';
import {rampItems,rampPoint} from './imasora-construction-reel-ramp.mjs?v=121tv-ramp-load';
import {curedConcreteDecks,hasPlacedConcrete} from './imasora-construction-concrete-decks.mjs?v=121uf-cured-floor';
import {highProjects,highWorldGeometry,highWorldPoint} from './imasora-construction-high-world.mjs?v=121rh';
import {highFloorPieces} from './imasora-construction-high-shape.mjs?v=120gn';
import {isCapturedConstructionJson} from './imasora-construction-json-capture.mjs';
const snapshots=new WeakMap(),geometry=new WeakMap(),checked=new WeakSet(),signatures=new WeakMap();
const sign=d=>{if(!checked.has(d))return JSON.stringify(d);let s=signatures.get(d);if(!s){s=JSON.stringify(d);signatures.set(d,s);}return s;};
const freeze=d=>{if(d&&typeof d==='object'){Object.values(d).forEach(freeze);Object.freeze(d);}return d;};
// Only the current authored shapes are retained, never stock, undo history,
// expanded ramp treads or a second copy of the native earth allocation.
const concreteSnapshots=new WeakMap(),legacySnapshots=new WeakMap(),archivedShapes=new WeakMap();
const noSlabs=Object.freeze([]);
const archivalKinds=['floor','wall','column','beam'];
function legacyParts(collection){
 if(!collection)return null;
 const trusted=isCapturedConstructionJson(collection);
 if(trusted&&archivedShapes.has(collection))return archivedShapes.get(collection);
 const parts=[];
 for(const {record} of highProjects(collection)){
  const {work,site}=record;
  if(!work?.levels)continue;
  const swapped=site.turn%2!==0;
  // Only built floors carry soil. The live stair, hoist and temporary
  // scaffold are handled by the older building controller.
  for(let storey=1;storey<=work.levels;storey++)for(const part of highFloorPieces(work,storey)){
   const {x,y,z}=highWorldPoint(site,part);
   parts.push([0,x,y-1.25,z,swapped?part.d:part.w,2.5,swapped?part.w:part.d]);
  }
  const g=highWorldGeometry(record);
  for(const {kind,x,y,z,w,h,d,angle=g.angle} of g.boxes){
   const type=archivalKinds.indexOf(kind);
   if(type<=0)continue;
   const turn=Math.round(angle/(Math.PI/2));
   if(Math.abs(angle-turn*Math.PI/2)>.001)continue;
   parts.push([type,x,y,z,turn%2?d:w,h,turn%2?w:d]);
  }
 }
 const result=parts.length?freeze(parts):null;
 if(trusted)archivedShapes.set(collection,result);
 return result;
}
export function nativeDeckSnapshot(world){
 const structure=world?.constructionHighBuild,reel=structure?.reel;
 const legacy=legacyParts(structure);
 const slabs=hasPlacedConcrete(world?.constructionProfileProject)?curedConcreteDecks(world):noSlabs;
 if(legacy||slabs.length){
  const previous=legacy?legacySnapshots.get(legacy):concreteSnapshots.get(slabs);
  if(previous&&previous.reel===reel&&previous.slabs===slabs)return previous.snapshot;
  const concrete=slabs.filter(slab=>slab.grounded).flatMap(slab=>slab.panels.map(
   ({x,y,z,w,h,d})=>({x,y,z,w,h,d})
  ));
  if(legacy||concrete.length){
   const data={version:legacy?3:2,rooms:structuredClone(reel?.rooms??[]),concrete};
   if(legacy){
    const upper=slabs.filter(slab=>slab.bearingDeckId).flatMap(slab=>slab.panels.map(
     ({x,y,z,w,h,d})=>[0,x,y,z,w,h,d]
    ));
    data.legacy=upper.length?legacy.concat(upper):legacy;
   }
   const snapshot=validateNativeDecks(data);
   if(legacy)legacySnapshots.set(legacy,{reel,slabs,snapshot});
   else concreteSnapshots.set(slabs,{reel,slabs,snapshot});
   return snapshot;
  }
 }
 if(!reel?.rooms?.length)return null;
 let snapshot=snapshots.get(reel);
 if(!snapshot){
  snapshot=validateNativeDecks({version:1,rooms:structuredClone(reel.rooms)});
  snapshots.set(reel,snapshot);
 }
 return snapshot;
}
export function validateNativeDecks(d){
 if(checked.has(d))return d;
 if(!d||Object.getPrototypeOf(d)!==Object.prototype||![1,2,3].includes(d.version)||
    Object.keys(d).sort().join('|')!==['','rooms|version','concrete|rooms|version','concrete|legacy|rooms|version'][d.version]||
    !Array.isArray(d.rooms)||d.rooms.length>16)throw Error('車を支える床の記録を確認できません。');
 if(d.version>=2&&(!Array.isArray(d.concrete)||d.version===2&&!d.concrete.length||d.concrete.length>316||d.concrete.some(p=>
  !p||Object.getPrototypeOf(p)!==Object.prototype||Object.keys(p).sort().join('|')!=='d|h|w|x|y|z'||
  !Object.values(p).every(Number.isFinite)||Math.abs(p.x)>2508||Math.abs(p.z)>1608||
  ![8,16].includes(p.w)||![8,16].includes(p.d)||p.h<=0||p.h>8||p.y-p.h/2< -32||p.y-p.h/2>48)))
  throw Error('コンクリート床の形を確認できません。');
 if(d.version===3&&(!Array.isArray(d.legacy)||!d.legacy.length||d.legacy.length>16000||d.legacy.some(p=>{
  if(!Array.isArray(p)||p.length!==7||!p.every(Number.isFinite))return true;
  const [type,x,y,z,w,h,depth]=p;
  return !Number.isInteger(type)||type<0||type>=archivalKinds.length||
   Math.abs(x)>4096||Math.abs(z)>3000||y-h/2< -64||y+h/2>630||
   [w,h,depth].some(n=>n<=0||n>640);
 })))
  throw Error('建物の床と柱の形を確認できません。');
 // The synthetic reel needs the reader version that permits steel and tile floors.
 const s={version:5,nextId:Math.max(0,...d.rooms.map(r=>r.id))+1,selected:null,rooms:d.rooms,past:[],book:{nextId:1,entries:[]}};
 if(!readReel(JSON.stringify(s),FIELD))throw Error('車を支える床の形を確認できません。');
 freeze(d);checked.add(d);return d;
}
export function withNativeDecks(frame,d){if(frame.version!==2||!d&&!frame.decks)return frame;d??=freeze({version:1,rooms:[]});validateNativeDecks(d);if(frame.decks&&sign(frame.decks)===sign(d))return frame;return{...frame,decks:d};}
export function nativeDeckGeometry(d){if(!d)return null;validateNativeDecks(d);let g=geometry.get(d);if(g)return g;const archived=(d.legacy??[]).map(([type,x,y,z,w,h,depth])=>({kind:archivalKinds[type],x,y,z,w,h,d:depth})),parts=reelParts(d.rooms).concat((d.concrete??[]).map(p=>({...p,kind:'floor'})),archived),surfaces=parts.filter(p=>['floor','stair-tread'].includes(p.kind)).map(p=>({...p,halfX:p.w/2,halfZ:p.d/2,height:p.y+p.h/2}));
 const ramps=d.rooms.flatMap(r=>rampItems(r).map(i=>{const a=rampPoint(r,i,0),b=rampPoint(r,i,1),axis=i.side==='east'||i.side==='west'?'x':'z',n=i.run/(i.step??4),ys=Float64Array.from({length:n+1},(_,k)=>rampPoint(r,i,k/n).y);return{axis,a:a[axis],length:b[axis]-a[axis],cross:i.center,width:i.width,n,ys,continuous:i.step===1};}));
 const cells=new Map(),wide=[];for(const p of parts){const x0=Math.floor((p.x-p.w/2)/64),x1=Math.floor((p.x+p.w/2)/64),z0=Math.floor((p.z-p.d/2)/64),z1=Math.floor((p.z+p.d/2)/64);if((x1-x0+1)*(z1-z0+1)>256){wide.push(p);continue;}for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const key=x+','+z,a=cells.get(key)??[];a.push(p);cells.set(key,a);}}
 const near=(x,z,r)=>{const found=new Set(wide);for(let a=Math.floor((x-r)/64);a<=Math.floor((x+r)/64);a++)for(let b=Math.floor((z-r)/64);b<=Math.floor((z+r)/64);b++)for(const p of cells.get(a+','+b)??[])found.add(p);return [...found];};
 g={parts,ramps,near,index:createVehicleSurfaceIndex(surfaces,(x,z,p)=>Math.abs(x-p.x)<=p.w/2+.001&&Math.abs(z-p.z)<=p.d/2+.001)};geometry.set(d,g);return g;}
export function nativeDeckHeight(frame,x,z,earth,reference=0){const g=nativeDeckGeometry(frame.decks);if(!g)return earth;const o=frame.soil.field?.origin??[0,0],wx=x+o[0],wz=z+o[1];let y=g.index.heightAt(wx,wz,earth,reference);if(!Number.isFinite(y))return y;for(const p of g.ramps){const along=p.axis==='x'?wx:wz,cross=p.axis==='x'?wz:wx,u=(along-p.a)/p.length;if(u<0||u>1||Math.abs(cross-p.cross)>p.width/2+.001)continue;const t=u*p.n,k=Math.min(p.n-1,Math.floor(t)),h=p.continuous?p.ys[k]+(p.ys[k+1]-p.ys[k])*(t-k):(()=>{const v=(k+.5)/p.n;return p.ys[0]+(p.ys.at(-1)-p.ys[0])*v*v*(3-2*v);})();y=chooseVehicleHeight(y,[h],reference);}return y;}
export function nativeDeckBoxes(frame,{footY=null,vehicleY=null,x=null,z=null,r=180}={}){const g=nativeDeckGeometry(frame.decks);if(!g)return[];const o=frame.soil.field.origin;return (Number.isFinite(x)&&Number.isFinite(z)?g.near(x+o[0],z+o[1],r):g.parts).filter(p=>{
  if(['floor','ramp-tread','stair-tread'].includes(p.kind)){const y=p.y+p.h/2;if(Number.isFinite(footY)&&y<=footY+2.1||Number.isFinite(vehicleY)&&y<=vehicleY+8)return false;}
  return true;
 }).map(p=>({position:[p.x-o[0],p.y,p.z-o[1]],half:[p.w/2,p.h/2,p.d/2],heading:0}));}
export function nativeDeckMatchesWorld(frame,world){const d=nativeDeckSnapshot(world);return !frame.decks?!d:sign(frame.decks)===sign(d??{version:1,rooms:[]});}

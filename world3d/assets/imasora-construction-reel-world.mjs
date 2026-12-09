import{validateTankWaterReceipt}from'./imasora-construction-tank-water-history.mjs?v=120ph';
import{rampItems,rampParts}from'./imasora-construction-reel-ramp.mjs?v=121tv-ramp-load';
import{createVehicleSurfaceIndex}from'./imasora-construction-vehicle-elevation.mjs?v=121sl-high-work-road';
import{girders}from'./imasora-construction-girder-shape.mjs?v=120pl';
import{isCapturedConstructionJson}from'./imasora-construction-json-capture.mjs';
import{floorParts,stairItems,stairParts,stairTransition}from'./imasora-construction-reel-stairs.mjs?v=120pi';
import{newReel,readReel,commitReel,undoReel,reelParts,reelVolume}from'./imasora-construction-reel.mjs?v=121tq-upper-roads';
import{FIELD}from'./imasora-construction-shared-field.mjs?v=120ey';
import{curveParts,curveVolume}from'./imasora-construction-reel-curves.mjs?v=121rh';
const ok=(v,m)=>{if(!v)throw Error(m);},keys=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).sort().join('|')===k;
export const reelWorld=c=>c?.version===6?c.reel:null;
export function validateWorldReel(s){
 ok(keys(s,s?.version===7?'book|curves|nextId|past|rooms|selected|version':s?.version>=3?'book|nextId|past|rooms|selected|version':'nextId|past|rooms|selected|version')&&readReel(JSON.stringify(s),FIELD),'建築リールの記録を残して止めたよ。');
 for(const h of s.past){ok(keys(h,(s.version===7&&Object.hasOwn(h,'curves')?'curves|':'')+(s.version>=6&&h.tankWater?'rooms|selected|tankWater':'rooms|selected')),'もどす前の記録をたしかめよう。');if(h.tankWater)validateTankWaterReceipt(h.tankWater);}
 for(const rooms of[s.rooms,...s.past.map(h=>h.rooms)])for(const r of rooms)ok(keys(r,(Object.hasOwn(r,'floorMaterial')?'floorMaterial|':'')+(r.structure?'id|structure|walls|x0|x1|y|z0|z1':'id|walls|x0|x1|y|z0|z1'))&&Number.isFinite(r.y)&&(!r.structure||s.version>=2),'床と部品の記録をたしかめよう。');return s;
}
export function editWorldReel(old,a){
 const before=old??newReel();if(old)validateWorldReel(old);
 if(a.type==='REEL_UNDO'){ok(keys(a,'type')&&before.past.length,'もどせる作業はまだないよ。');ok(!girders(before.rooms).some(g=>g.item.stage==='carried'),'運んでいる梁を据え付けてから、もどそう。');ok(!before.past.at(-1).tankWater,'庭とタンクの水をいっしょにもどそう。');const next=undoReel(before);for(const g of girders(next.rooms)){const live=girders(before.rooms).find(p=>p.room.id===g.room.id&&p.item.id===g.item.id);if(live?.item.stage==='installed')Object.assign(g.item,live.item);else ok(g.item.stage!=='carried','運搬途中の梁へは戻せないよ。');}return validateWorldReel(next);}
 ok(keys(a,'edit|type')&&a.type==='REEL_EDIT','建築リールの道具をえらび直そう。');const e=a.edit;
 const shapes={CURVE_REMOVE:'id|type',CURVE:'baseY|id|kind|points|type',PIPE_BRANCH:'id|parentId|segment|side|to|toRoom|type',PIPE_NETWORK_SEND:'amountQ|from|id|to|toRoom|type',PIPE_LINK:'from|id|side|to|toRoom|type',PIPE_SEND:'amountQ|detailId|id|reverse|type',PIPE_TRANSFER:'amountQ|detailId|from|id|type',LEVEL_COPY:'count|id|type',FLOOR:'baseY|end|start|type',WALL:'height|id|side|type',RESIZE:'coordinate|id|side|type',DETAIL:'id|item|type',DETAIL_REMOVE:'detailId|id|type',DOOR_TOGGLE:'detailId|id|type',FLOOR_REPEAT:'count|id|side|type',WALL_REPEAT:'count|direction|id|side|type',COLUMN_ARRAY:'axis|count|detailId|direction|id|spacing|type',RAIL_RUN:'end|height|id|side|start|type',BOOK_SAVE:'id|name|type',BOOK_IMPORT:'code|type',BOOK_REMOVE:'designId|type',BOOK_PLACE:'baseY|designId|turn|type|x|z'};ok(e&&Object.hasOwn(shapes,e.type),'作る場所をえらび直そう。');ok(keys(e,e.type==='BOOK_SAVE'&&Object.hasOwn(e,'levels')?'id|levels|name|type':e.type==='FLOOR'&&Object.hasOwn(e,'material')?'baseY|end|material|start|type':e.type==='RAIL_RUN'&&Object.hasOwn(e,'material')?'end|height|id|material|side|start|type':shapes[e.type]),'作る形をえらび直そう。');
 if(e.type==='DETAIL'&&['riser','branch'].includes(e.item?.kind))throw Error('配管はタンクどうしを押してつなごう。');
 if(e.type==='DETAIL'&&e.item?.kind==='girder')ok(e.item.id===0&&e.item.stage==='ready','大型梁は用意してからクレーンで据え付けよう。');
 const inTransit=girders(before.rooms).filter(g=>g.item.stage==='carried');
 if(inTransit.length){
  const addingSupport=e.type==='DETAIL'&&e.item?.kind==='column'&&e.item.id===0&&inTransit.every(g=>g.room.id!==e.id);
  ok(addingSupport,'運んでいる梁を据え付けてから、建築しよう。');
 }
 if(e.type==='FLOOR')ok(keys(e.start,'x|z')&&keys(e.end,'x|z')&&Number.isFinite(e.baseY)&&e.baseY>=-32&&e.baseY<=48,'床の高さをたしかめよう。');
 const result=commitReel(before,e,FIELD);ok(!result.problem,result.problem);ok(result.changed,'形は変わっていないよ。');return validateWorldReel(result.state);
}
export const reelWorldParts=c=>reelParts(reelWorld(c)?.rooms??[]).concat((reelWorld(c)?.curves??[]).flatMap(curveParts)).map(p=>({...p,id:'reel-'+p.id+'-'+(p.key??p.side??p.kind),angle:0}));
export const reelTimber=c=>reelVolume(reelWorld(c)?.rooms??[])+curveVolume(reelWorld(c)?.curves);
export const reelDecoration=c=>(reelWorld(c)?.rooms??[]).reduce((n,r)=>n+(r.structure?.items??[]).filter(i=>['door','window','furniture'].includes(i.kind)).length,0);
// Tile is a finish on the usual wooden floor, not a different load-bearing slab.
export const reelTilesUsed=rooms=>rooms.reduce((total,r)=>r.floorMaterial==='tile'
 ?total+Math.ceil(floorParts(r).reduce((area,p)=>area+p.w*p.d,0)/256):total,0);
export const reelTilesLeft=world=>(world.constructionPackTrialLedger?.quantities.auxiliaryUnits.tiles??0)
 -reelTilesUsed(reelWorld(world.constructionHighBuild)?.rooms??[]);
// Check the solid volume that this edit adds. An existing contact beside an
// unchanged floor must not prevent extending its other end.
export function reelAddedParts(before,after){
 const epsilon=.00001;
 const extent=p=>({lo:[p.x-p.w/2,p.y-p.h/2,p.z-p.d/2],hi:[p.x+p.w/2,p.y+p.h/2,p.z+p.d/2]});
 const old=reelWorldParts(before),byId=new Map(old.map(p=>[p.id,p])),occupied=old.map(extent),added=[];
 for(const p of reelWorldParts(after)){
  const same=byId.get(p.id);
  if(same&&['x','y','z','w','h','d'].every(k=>same[k]===p[k]))continue;
  const extentOfPart=extent(p);
  let pending=[p];
  for(const box of occupied){
   // A remaining fragment can only be inside the original part.
   if(box.lo[0]>extentOfPart.hi[0]||box.hi[0]<extentOfPart.lo[0]
     ||box.lo[1]>extentOfPart.hi[1]||box.hi[1]<extentOfPart.lo[1]
     ||box.lo[2]>extentOfPart.hi[2]||box.hi[2]<extentOfPart.lo[2])continue;
   const next=[];
   for(const q of pending){
    const {lo,hi}=extent(q);
    const cutLo=box.lo.map((v,i)=>Math.max(v,lo[i])),cutHi=box.hi.map((v,i)=>Math.min(v,hi[i]));
    if(cutLo.some((v,i)=>v>=cutHi[i]-epsilon)){next.push(q);continue;}
    const put=(l,h)=>{
     if(h.every((v,i)=>v-l[i]>epsilon))next.push({...q,x:(l[0]+h[0])/2,y:(l[1]+h[1])/2,z:(l[2]+h[2])/2,w:h[0]-l[0],h:h[1]-l[1],d:h[2]-l[2]});
    };
    for(let axis=0;axis<3;axis++){
     const l=lo.slice(),h=hi.slice();h[axis]=cutLo[axis];put(l,h);
     const l2=lo.slice(),h2=hi.slice();l2[axis]=cutHi[axis];put(l2,h2);
     lo[axis]=cutLo[axis];hi[axis]=cutHi[axis];
    }
   }
   pending=next;
   if(!pending.length)break;
  }
  added.push(...pending);
 }
 return added;
}
export function reelGeometry(c){const parts=reelWorldParts(c);return{surfaces:parts.filter(p=>p.kind!=='glass').map(p=>({...p,y:p.y+p.h/2,underside:p.y-p.h/2})),boxes:parts.filter(p=>p.kind!=='floor'&&p.kind!=='curve-path'&&p.kind!=='stair-tread')};}
const walkCache=new WeakMap();
const WALK_EDGE=.001;
function buildWalkParts(s){
 const parts=(s.rooms??[]).flatMap(r=>floorParts(r).concat(stairItems(r).flatMap(i=>stairParts(r,i).filter(p=>p.kind==='stair-tread')),rampItems(r).flatMap(i=>rampParts(r,i).filter(p=>p.kind==='ramp-tread'))));
 parts.push(...(s.curves??[]).filter(c=>c.kind==='path').flatMap(curveParts));
 return parts;
}
function indexWalkParts(s){
 const surfaces=buildWalkParts(s).map(p=>({...p,halfX:p.w/2,halfZ:p.d/2,height:p.y+p.h/2}));
 return createVehicleSurfaceIndex(surfaces,()=>true,{edgeMargin:WALK_EDGE});
}
// Published geometry can share the point lookup across identical ledger saves.
// The mutable editor draft still reads its current parts without caching.
export function prepareReelWalking(reel,previousIdenticalReel=null){
 if(!reel||walkCache.has(reel))return;
 walkCache.set(reel,walkCache.get(previousIdenticalReel)??indexWalkParts(reel));
}
function walkParts(s,x,z){
 if(!s)return [];
 if(isCapturedConstructionJson(s))prepareReelWalking(s);
 return walkCache.get(s)?.candidatesAt(x,z)??buildWalkParts(s);
}
export function reelTop(s,x,z,maxY=Infinity){let top=null;for(const p of walkParts(s,x,z))if(Math.abs(x-p.x)<=p.w/2+.001&&Math.abs(z-p.z)<=p.d/2+.001&&p.y+p.h/2+(p.supportSlopeX??0)*(x-p.x)+(p.supportSlopeZ??0)*(z-p.z)<=maxY)top=Math.max(top??-Infinity,p.y+p.h/2+(p.supportSlopeX??0)*(x-p.x)+(p.supportSlopeZ??0)*(z-p.z));return top;}
export function reelStep(s,x,z,height){let top=null;for(const p of walkParts(s,x,z))if(Math.abs(x-p.x)<=p.w/2+.001&&Math.abs(z-p.z)<=p.d/2+.001&&p.y+p.h/2+(p.supportSlopeX??0)*(x-p.x)+(p.supportSlopeZ??0)*(z-p.z)<=height+(p.kind==='stair-tread'?6.01:3.01))top=Math.max(top??-Infinity,p.y+p.h/2+(p.supportSlopeX??0)*(x-p.x)+(p.supportSlopeZ??0)*(z-p.z));return top;}
export const reelStairPass=(s,x,z,from,to,id)=>stairTransition(s?.rooms??[],x,z,from,to,id);
// A walking descent follows one real riser at a time. Outside the flight, or
// more than one riser below the feet, the ordinary falling rules still apply.
export function reelStairGround(s,x,z,height){const y=reelStep(s,x,z,height);if(y===null)return null;for(const r of s?.rooms??[])for(const i of stairItems(r))if(stairTransition([r],x,z,height,y,'reel-'+r.id+'-stair-step-'+i.id+'-walk'))return y;return null;}

// Only a real downward crossing can land on a higher reel floor.
export function reelLanding(s,x,z,previousFeet,feet){if(![x,z,previousFeet,feet].every(Number.isFinite)||feet>previousFeet)return null;const y=reelTop(s,x,z,previousFeet+.001);return y!==null&&feet<=y+.001?y:null;}

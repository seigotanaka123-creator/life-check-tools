import {validateNativeDecks,nativeDeckHeight,nativeDeckBoxes} from './imasora-construction-native-decks.mjs?v=120ps';
import {nativeSoilLayers} from './imasora-construction-native-soil-layers.mjs?v=120pv';
import {assertVehicleHeight} from './imasora-construction-vehicle-elevation.mjs?v=120ov';
import {bucketContactGeometry} from './imasora-construction-excavator-contact.js?v=120fc';
import {excavatorGroundFrame,groundPoint} from './imasora-construction-native-excavator-ground.mjs?v=120pv';
import {earthBaseReader,earthPatches,patchColumns} from './imasora-construction-field-earth.mjs?v=120ov';
import {transportArea,transportFences,transportPoseKey,assertTransportField,transportDigProtection,nativeStorageBin,storageBinBox} from './imasora-construction-transport-field.mjs?v=120ov';
import {dumpCabLift} from './imasora-construction-dump-cab.mjs?v=120ov';
import {nativeDumpPoint,nativeDumpLocal,nativeDumpBox,nativeDumpPose,boxLocal,boxExtent,boxesOverlap3D,nativeDumpWheelOffsets} from './imasora-construction-native-dump-pose.mjs?v=120pv';
import {EXCAVATION_FENCES} from './imasora-construction-world-excavation-model.js?v=120ov';
import {canonical} from './imasora-construction-state.js';
import {createNativeSoilTransport,validateSoilTransport,soilTransportCommand,soilVoxel,soilLooseVoxel,soilBlockKey,soilBlockPhases,soilCanPlace,soilPlacementRow,soilTransportGeometry,NATIVE_SOIL_MAX_ROW,handEarthSoilDelta,handEarthPlacedPiece,scoopTerrainDelta,SOIL_LIMITS,SOIL_CAPACITY} from './imasora-construction-soil-transport.mjs?v=120pv';
import {unpackExcavation} from './imasora-construction-excavator-save.js?v=120ov';
import {armPose,PLOT} from './imasora-construction-excavator.js?v=120ov';
import {WALKER,SITE} from './imasora-construction-loader-physics.js?v=120ov';

export const SHOVEL_WORK_SCOPE='imasora-shared-soil-hand-work-isolated-v1';
export const SHOVEL_WORK_FORMAT='imasora-shared-soil-hand-work-checkpoint-v1';
export const SHOVEL_REACH=32,SHOVEL_STROKE=1.4;
// Ground placement has a wider working area. Digging, loading and storage
// retain their original reach; the full blade/shaft sweep is still checked.
export const SHOVEL_PLACE_REACH=48;
const toolReach=kind=>kind==='drop'?SHOVEL_PLACE_REACH:SHOVEL_REACH;
const withinReach=(kind,hand,tip,casting=false)=>Math.hypot(...tip.map((v,j)=>v-hand[j]))<=toolReach(kind)&&(kind!=='drop'||Math.abs(tip[1]-hand[1])<=(casting?SHOVEL_PLACE_REACH:SHOVEL_REACH));
const check=(ok,msg)=>{if(!ok)throw Error('シャベル作業：'+msg);},copy=structuredClone;
const nativeCoordinateLimits=[8400,650,5200];
function workCoordinate(s,value,axis){
 const limit=s.version===2?nativeCoordinateLimits[axis]:650;
 return finite(value,-limit,limit);
}
const exact=(v,names)=>check(v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join('|')===[...names].sort().join('|'),'保存の項目が不正です。');
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v);
const boxesCache=new WeakMap(),machineCache=new WeakMap(),certifiedSoil=new WeakMap(),machineSourceCache=new WeakMap();
export function shovelMachineState(s){const source=s.soil.initial.source;let w=machineSourceCache.get(source);if(!w){w=freeze(unpackExcavation(source.excavation.packet));machineSourceCache.set(source,w);}const g=s.version===2?excavatorGroundFrame(s):null;return s.machineArm?{...w,...(g&&(g.slope>1e-12||Math.abs(g.position[1])>1e-12)?{groundPose:g}:{}),groundPatches:earthPatches(s.soil),binCollider:nativeStorageBin(s),arm:s.machineArm,load:s.soil.containers.bucket.amount/64,...(s.machineVehicle?{loader:{...w.loader,vehicle:{...w.loader.vehicle,...s.machineVehicle,field:s.soil.field,speed:0}}}:{})}:w;}
function freeze(value){if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const v of Object.values(value))freeze(v);Object.freeze(value);}return value;}
function certify(soil){if(!certifiedSoil.has(soil)){validateSoilTransport(soil);freeze(soil);certifiedSoil.set(soil,{site:canonical(soil.site),initial:canonical(soil.initial)});}return certifiedSoil.get(soil);}
export const shovelForward=p=>({x:Math.sin(p.heading),z:Math.cos(p.heading)});
export const shovelHand=p=>{const f=shovelForward(p);return[p.x+f.x*14,p.y+18,p.z+f.z*14];};
export function createShovelWork(source){return validateShovelWork({format:SHOVEL_WORK_FORMAT,scope:SHOVEL_WORK_SCOPE,version:1,revision:0,soil:createNativeSoilTransport(source),player:{x:83,y:0,z:26,heading:-Math.PI/2,travel:0},dump:{x:135,z:0,heading:0},job:null});}
export function shovelSoilBoxes(soil){let b=boxesCache.get(soil);if(!b){const delta=scoopTerrainDelta(soil);b=(delta&&['release','reserve'].includes(delta.command.type)&&boxesCache.get(delta.previous))||freeze(soilTransportGeometry(soil));boxesCache.set(soil,b);}return b;}
export function shovelExcavatorBody(vehicle,ground){
 return ground?{position:groundPoint(ground,0,24,0),half:[35,20,44],axes:ground.axes,heading:vehicle.heading}:
  {position:[vehicle.x,22,vehicle.z],half:[35,22,44],heading:vehicle.heading};
}
export function shovelMachines(s){const key=s.machineArm??s.soil.initial.source;const source=s.soil.initial.source;let entry=machineCache.get(key),m=entry?.source===source&&entry.soil===s.soil&&entry.pose===transportPoseKey(s)&&entry.decks===s.decks?entry.boxes:null;if(!m){const w=shovelMachineState(s),v=w.loader.vehicle,pose=armPose(w);const g=s.version===2?excavatorGroundFrame(s):w.groundPose;m=[shovelExcavatorBody(v,g),storageBinBox(s)];if(g)for(const x of[-28,28])m.push({position:groundPoint(g,x,8,0),half:[5.25,8,38.2],axes:g.axes,heading:v.heading});for(let k=0;k<2;k++){const a=pose.world[k],b=pose.world[k+1],n=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/4);for(let i=0;i<=n;i++){const t=i/n;m.push({position:[a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t],half:[5,5,5],heading:0});}}if(g){const {min,max}=bucketContactGeometry(w,pose).bounds;m.push({position:min.map((n,i)=>(n+max[i])/2),half:min.map((n,i)=>(max[i]-n)/2),heading:0});}else m.push({position:[pose.bucket.x,pose.bucket.y,pose.bucket.z],half:[12,8,13],heading:pose.heading});machineCache.set(key,{source,soil:s.soil,pose:transportPoseKey(s),decks:s.decks,boxes:m});}return m;}
const dumpBody=s=>{const p=nativeDumpPose(s),tilted=p.enabled;return nativeDumpBox(s,[0,(tilted?24.5:23)+dumpCabLift/2,0],[34,(tilted?20:23)+dumpCabLift/2,43]);};
function local(point,b){return boxLocal(point,b);}
export function shovelSegmentHits(a,b,box,padding=.25){
 const p=box.position,aligned=!box.axes&&(box.heading??0)===0;
 const start=aligned?a:local(a,box),end=aligned?b:local(b,box);
 const half=box.half??[box.size/2,box.size/2,box.size/2];
 let lo=0,hi=1;
 for(let j=0;j<3;j++){
  const offset=aligned?p[j]:0,from=start[j]-offset,to=end[j]-offset;
  const d=to-from,min=-half[j]-padding,max=half[j]+padding;
  if(Math.abs(d)<1e-9){
   if(from<min||from>max)return false;
  }else{
   const u=(min-from)/d,v=(max-from)/d;
   lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
   if(lo>hi)return false;
  }
 }
 if(box.kind==='wheel'){
  const y=start[1]-(aligned?p[1]:0),z=start[2]-(aligned?p[2]:0);
  const dy=end[1]-(aligned?p[1]:0)-y,dz=end[2]-(aligned?p[2]:0)-z;
  const den=dy*dy+dz*dz,t=den?Math.max(lo,Math.min(hi,-(y*dy+z*dz)/den)):lo;
  return Math.hypot(y+dy*t,z+dz*t)<=half[1]+padding;
 }
 return true;
}
function circleHits(p,r,b){if(b.axes)return boxesOverlap3D({position:[p.x,p.y+WALKER.height/2,p.z],half:[r,WALKER.height/2,r]},b,.05);const l=local([p.x,p.y,p.z],b),h=b.half??Array(3).fill(b.size/2);if(p.y+WALKER.height<=b.position[1]-h[1]+.05||p.y>=b.position[1]+h[1]-.05)return false;return Math.hypot(Math.max(0,Math.abs(l[0])-h[0]),Math.max(0,Math.abs(l[2])-h[2]))<r;}
const groundColumns=new WeakMap(),hardColumns=new WeakMap(),soilAreaQueries=new WeakMap(),looseContactBoxes=new WeakSet();
const terrainBoxKey=b=>b.size===8?b.position.map(n=>(n-4)/8).join(','):soilBlockKey(b.position.map(n=>(n-1)/2));
function indexSoilBoxes(index,boxes){
 for(const b of boxes){
  const r=b.size/2;
  for(let x=Math.floor((b.position[0]-r)/8);x<=Math.floor((b.position[0]+r)/8);x++)for(let z=Math.floor((b.position[2]-r)/8);z<=Math.floor((b.position[2]+r)/8);z++){
   const key=x+','+z,parts=index.get(key)??[];parts.push(b);index.set(key,parts);
  }
 }
}
function hardSoilColumns(soil){
 let index=hardColumns.get(soil);
 if(index)return index;
 // The scoop checks earth separately at each cut. Build the hard-contact
 // index from non-earth material only; occupancy and cell bounds are exact.
 const nonEarth=entries=>Object.fromEntries(Object.entries(entries).filter(([,b])=>b.materialId!=='earth-soil'));
 index=new Map();
 indexSoilBoxes(index,soilTransportGeometry({blocks:nonEarth(soil.blocks),loose:nonEarth(soil.loose??{})}));
 hardColumns.set(soil,index);
 return index;
}
function soilColumns(soil){
 let index=groundColumns.get(soil);if(index)return index;
 const scoop=scoopTerrainDelta(soil);
 if(scoop&&['release','reserve'].includes(scoop.command.type)){
  index=soilColumns(scoop.previous);groundColumns.set(soil,index);return index;
 }
 // A checked save may reconstruct the unchanged loose collection as a
 // different object. Terrain-only deltas still leave every loose box intact.
 const terrainOnly=scoop&&(scoop.command.type==='open-ground'||
  scoop.command.type==='reserve-batch'&&soil.pending?.segments.every(part=>part.from==='terrain'));
 if(scoop&&(scoop.previous.loose===soil.loose||terrainOnly)){
  const prior=soilColumns(scoop.previous);
  if((prior.depth??0)<24){
   const keys=new Set(),changes=new Map();
   if(scoop.command.type==='open-ground')for(const patch of scoop.command.patches){
    for(const [x,z] of patchColumns(soil,patch))for(let y=-4;y<0;y++)keys.add([x,y,z].join(','));
   }
   if(scoop.command.type==='reserve-batch')for(const part of soil.pending.segments){
    for(const p of part.positions)keys.add(soilBlockKey(p));
   }
   for(const key of keys){
    const [x,,z]=key.split(',').map(Number);
    for(let i=x;i<=x+1;i++)for(let k=z;k<=z+1;k++){
     const cell=i+','+k;
     if(!changes.has(cell))changes.set(cell,(prior.get(cell)??[]).filter(box=>
      looseContactBoxes.has(box)||!keys.has(terrainBoxKey(box))));
    }
   }
   const blocks=Object.fromEntries([...keys].filter(key=>soil.blocks[key]).map(key=>[key,soil.blocks[key]]));
   indexSoilBoxes(changes,freeze(soilTransportGeometry({blocks,loose:{}})));
   index={get:key=>changes.has(key)?changes.get(key):prior.get(key),depth:(prior.depth??0)+1};
   groundColumns.set(soil,index);return index;
  }
 }
 const delta=handEarthSoilDelta(soil),previous=delta&&groundColumns.get(delta.previous);
 if(previous&&(previous.depth??0)<24){
  const changes=new Map(),[x,,z]=delta.base.map(n=>Math.floor(n/4)),keys=new Set(delta.keys);
  for(const dx of [0,1])for(const dz of [0,1]){
   const key=(x+dx)+','+(z+dz);
   changes.set(key,(previous.get(key)??[]).filter(b=>looseContactBoxes.has(b)||!keys.has(terrainBoxKey(b))));
  }
  // An earlier legacy loose fragment may use the same world cell as a
  // tracked terrain key. The source list comes from the immutable blocks.
  const changed=Object.fromEntries(delta.keys.filter(key=>soil.blocks[key]).map(key=>[key,soil.blocks[key]]));
  indexSoilBoxes(changes,soilTransportGeometry({blocks:changed,loose:{}}));
  index={get:key=>changes.has(key)?changes.get(key):previous.get(key),depth:(previous.depth??0)+1};
 }else{
  index=new Map();
  const boxes=shovelSoilBoxes(soil);
  if(Object.keys(soil.loose??{}).length){
   const count=soilTransportGeometry({blocks:{},loose:soil.loose}).length;
   if(count)for(const box of boxes.slice(-count))looseContactBoxes.add(box);
  }
  indexSoilBoxes(index,boxes);
 }
 groundColumns.set(soil,index);return index;
}
function groundColumn(soil,x,z){return soilColumns(soil).get(Math.floor(x/8)+","+Math.floor(z/8))??[];}
// This is only a conservative broad phase. Keep the real cube faces, heights
// and exact narrow-phase tests, including boxes spanning a column boundary.
// The immutable soil reference changes with every reservation/completion, so
// a new shape always gets a new index; old worlds are weakly held.
export function shovelNearbySoil(soil,x,z,r){
 check(finite(x,-8400,8400)&&finite(z,-5200,5200)&&finite(r,0,640),'接触範囲が不正です。');
 return shovelSoilContactCandidates(soil,x-r,x+r,z-r,z+r).slice();
}
const noSoilContact=Object.freeze([]);
export function shovelSoilContactCandidates(soil,minX,maxX,minZ,maxZ,minY=-Infinity,ignoreEarth=false){
 const index=ignoreEarth?hardSoilColumns(soil):soilColumns(soil);
 if(index.size===0)return noSoilContact;
 const left=Math.floor(minX/8),right=Math.floor(maxX/8),near=Math.floor(minZ/8),far=Math.floor(maxZ/8);
 // Adjacent swept steps often query the same columns. Key by the exact
 // inclusive column range and index identity so terrain edits invalidate it.
 // Round down before rejecting soil below the lowest possible contact.
 const bottom=Math.floor(minY/8)*8;
 const key=left+','+right+','+near+','+far+','+bottom;
 let cache=soilAreaQueries.get(index);
 if(!cache){cache=new Map();soilAreaQueries.set(index,cache);}
 if(cache.has(key))return cache.get(key);
 const found=new Set();
 for(let x=left;x<=right;x++)for(let z=near;z<=far;z++){
  for(const box of index.get(x+','+z)??[]){
   if(box.position[1]+box.size/2>=bottom)found.add(box);
  }
 }
 const candidates=Object.freeze([...found]);
 if(cache.size>=128)cache.delete(cache.keys().next().value);
 cache.set(key,candidates);
 return candidates;
}
function floorAt(s,x,z,y,legacy=false){
 const base=earthBaseReader(s.soil);
 // On the mountain, the steps and the walker must agree on the drawn slope.
 // The old voxel height remains readable for saved walkers.
 if(s.decks&&base.surface&&!legacy)
  return nativeDeckHeight(s,x,z,nativeSoilLayers(s.soil).read(x,z,y,2.01),y-5.99);
 let h=base(x,z);
 for(const b of groundColumn(s.soil,x,z)){
  const r=b.size/2,top=b.position[1]+r;
  if(top<=y+2.01&&x>=b.position[0]-r&&x<b.position[0]+r&&z>=b.position[2]-r&&z<b.position[2]+r)h=Math.max(h,top);
 }
 return nativeDeckHeight(s,x,z,h,y-5.99);
}
function lowHandStep(s,p,b){
 if(b.size!==2||looseContactBoxes.has(b))return false;
 const [x,y,z]=b.position,top=y+1;
 if(top<=p.y||top-p.y>2.01)return false;
 return handEarthPlacedPiece(s.soil,[Math.floor(x/8)*4,(top-2)/2,Math.floor(z/8)*4])?.shape==='step';
}
function standing(s,p,legacy=false){
 const area=transportArea(s);
 if(!finite(p.x,area.minX+WALKER.radius,area.maxX-WALKER.radius)||!finite(p.z,area.minZ+WALKER.radius,area.maxZ-WALKER.radius))return false;
 for(const b of [...shovelMachines(s),dumpBody(s),...nativeDeckBoxes(s,{footY:p.y,x:p.x,z:p.z,r:20}),...shovelNearbySoil(s.soil,p.x,p.z,WALKER.radius)])
  if(circleHits(p,WALKER.radius,b)&&!lowHandStep(s,p,b))return false;
 if(Math.abs(floorAt(s,p.x,p.z,p.y,legacy)-p.y)>.05)return false;
 const mountain=!legacy&&earthBaseReader(s.soil).mountainHeight;
 const onMountain=mountain&&p.y>0&&Math.abs(mountain(p.x,p.z)-p.y)<.05;
 for(const [dx,dz]of [[-8,0],[8,0],[0,-8],[0,8]]){
  const x=p.x+dx,z=p.z+dz,h=floorAt(s,x,z,p.y,legacy);
  // Lower ground beside a supported foot is an edge, not a wall. On a
  // continuous hillside a point uphill can also sit above the opposite foot.
  if(h>p.y+2.01&&!(onMountain&&Math.abs(mountain(x,z)-h)<.05))return false;
 }
 return true;
}
export function walkShovelWork(s,dx,dz,dt,{fast=false}={}){
 check(!s.job,'作業を終えるか戻してから歩いてください。');
 check([dx,dz,dt].every(Number.isFinite)&&dt>0&&dt<=.05,'移動の時間が不正です。');
 const len=Math.max(1,Math.hypot(dx,dz)),travel=WALKER.speed*(fast?2.5:1)*dt,n=Math.max(1,Math.ceil(travel/.5));
 const sx=dx/len*travel/n,sz=dz/len*travel/n;
 let p=s.player,distance=0;
 function step(x,z){
  const y=floorAt(s,p.x+x,p.z+z,p.y),candidate={...p,x:p.x+x,y,z:p.z+z};
  if(y>p.y+2.01||!standing(s,candidate))return null;
  if(y<p.y-2.01){
   const low=y+WALKER.height,high=p.y;
   // Check the space between the upper and lower stances on a sheer drop.
   if(high>low&&[...shovelMachines(s),dumpBody(s),...nativeDeckBoxes(s,{x:candidate.x,z:candidate.z,r:20}),
    ...shovelNearbySoil(s.soil,candidate.x,candidate.z,WALKER.radius)].some(b=>shovelSegmentHits(
     [candidate.x,low,candidate.z],[candidate.x,high,candidate.z],b,WALKER.radius)))return null;
  }
  return candidate;
 }
 for(let i=0;i<n;i++){
  let next=step(sx,sz);
  if(!next&&sx&&sz)next=Math.abs(sx)>=Math.abs(sz)?step(sx,0)??step(0,sz):step(0,sz)??step(sx,0);
  if(!next)break;
  distance+=Math.hypot(next.x-p.x,next.z-p.z);p=next;
 }
 return distance?{...s,revision:s.revision+1,player:{...p,travel:p.travel+distance}}:s;
}
export function turnShovelWork(s,heading){check(finite(heading,-Math.PI,Math.PI),'向きが不正です。');check(!s.job,'作業中は向きを保持します。');return heading===s.player.heading?s:{...s,revision:s.revision+1,player:{...s.player,heading}};}
function cubePositions(base){const p=[];for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++)p.push([base[0]+x,base[1]+y,base[2]+z]);return p;}
function near(s,target,kind,casting=false){const hand=shovelHand(s.player),f=shovelForward(s.player),dx=target[0]-s.player.x,dz=target[2]-s.player.z,d=Math.hypot(dx,dz);return withinReach(kind,hand,target,casting)&&d>WALKER.radius&&d>0&&(dx*f.x+dz*f.z)/d>=.65;}
function omittedBoxes(s,t){const hand=shovelHand(s.player),source=t.from==='loose'?s.soil.loose[t.looseId]:null,removedWorld=t.positions.map(p=>source?p.map((n,j)=>source.position[j]-4+n*2+1):p.map(n=>n*2+1)),removed=new Set(removedWorld.map(p=>p.join(','))),out=[];
 // Every tip is checked against SHOVEL_REACH. The blade extends two units
 // horizontally and the shaft's padding is .55, hence this three-unit margin.
 for(const b of shovelNearbySoil(s.soil,hand[0],hand[2],SHOVEL_REACH+3)){
  if(b.size===2){if(!removed.has(b.position.join(',')))out.push(b);continue;}
  if(!removedWorld.some(p=>p.every((v,j)=>Math.abs(v-b.position[j])<b.size/2))){out.push(b);continue;}
  const cells=Array.from({length:64},(_,i)=>({position:[i%4,Math.floor(i/4)%4,Math.floor(i/16)].map((n,j)=>b.position[j]-4+n*2+1),size:2}));
  if(!cells.some(v=>removed.has(v.position.join(','))))out.push(b);else for(const v of cells)if(!removed.has(v.position.join(',')))out.push(v);
 }return out;}
function shovelReachStructures(s,hand){
 // Include the floor below an elevated actor: its slab can be crossed
 // by a downward stroke aimed at soil on a different storey.
 return nativeDeckBoxes(s,{x:hand[0],z:hand[2],r:SHOVEL_REACH+3});
}
export function shovelDigTargets(s){
 if(s.job||s.soil.containers.shovel.amount||s.soil.pending)return[];
 const hand=shovelHand(s.player),area=transportArea(s);
 const reach=SHOVEL_REACH+10,min=hand.map(n=>Math.ceil((n-reach-4)/8)),max=hand.map(n=>Math.floor((n+reach-4)/8));
 const nearby=[];
 const phases=s.decks?soilBlockPhases(s.soil.blocks):[0];
 for(const phase of phases){
  const y0=Math.ceil((hand[1]-reach-4)/8-phase),y1=Math.floor((hand[1]+reach-4)/8-phase);
  for(let x=min[0];x<=max[0];x++)for(let y=y0;y<=y1;y++)for(let z=min[2];z<=max[2];z++){
   const key=[x,y+phase,z].join(','),block=s.soil.blocks[key];
   if(block&&Math.hypot(x*8+4-hand[0],(y+phase)*8+4-hand[1],z*8+4-hand[2])<=reach)nearby.push([key,block,[x,y+phase,z]]);
  }
 }
 let blockOrder,fixedObstacles;
 const native=s.soil.schema===3;
 const voxelInside=p=>p[1]>=-80&&p[1]<=(s.decks?NATIVE_SOIL_MAX_ROW:255)&&(native
  ?p[0]*2>=area.minX&&p[0]*2+2<=area.maxX&&p[2]*2>=area.minZ&&p[2]*2+2<=area.maxZ
  :p[0]>=-640&&p[0]<640&&p[2]>=-640&&p[2]<640);
 // Keep existing targets first. A deposited pile need not start on the old
 // four-unit grid: if that grid offers no clear stroke, try each voxel origin,
 // including cubes that cross a storage-block boundary. The scoop is still
 // real voxels of one material, with the same collision sweep. Thin deposits
 // can provide a four-voxel surface scoop; never invent a full eight-voxel cube.
 for(const pass of [0,1,2,3]){
  const shifted=pass>0,flat=pass>=2,partial=pass===3,targets=[],step=shifted?1:2;
  const scoopPositions=base=>flat?[[0,0,0],[1,0,0],[0,0,1],[1,0,1]].map(p=>p.map((v,j)=>v+base[j])):cubePositions(base);
  const seen=partial?new Set():null;
  function addTarget(source,positions,target,occupied,offset){
   if(!partial){
    if(positions.every(occupied))targets.push({...source,positions,target});
    return;
   }
   const present=positions.filter(occupied);
   if(!present.length||present.length===4)return;
   // A blade can lift an L-shaped remnant. Diagonally separated grains
   // are two separate targets; the tip must reach the one actually taken.
   const diagonal=present.length===2&&present[0][0]!==present[1][0]&&present[0][2]!==present[1][2];
   for(const grains of diagonal?present.map(p=>[p]):[present]){
    const key=(source.looseId??'terrain')+'|'+grains.map(String).join('|');
    if(seen.has(key))continue;
    seen.add(key);
    const centre=[0,1,2].map(i=>grains.reduce((sum,p)=>sum+p[i]*2+1,0)/grains.length+(offset?.[i]??0));
    if(near(s,centre))targets.push({...source,positions:grains,target:centre});
   }
  }
  for(const[k,b]of Object.entries(s.soil.loose)){
   if(Math.hypot(...b.position.map((v,j)=>v-hand[j]))>SHOVEL_REACH+7)continue;
   for(let x=0;x<=(partial?3:2);x+=step)for(let y=0;y<=(flat?3:2);y+=step)for(let z=0;z<=(partial?3:2);z+=step){
    if(pass===1&&x%2===0&&y%2===0&&z%2===0)continue;
    const target=[x,y,z].map((n,j)=>b.position[j]-4+n*2+(flat&&j===1?1:2));if(!partial&&!near(s,target))continue;
    addTarget({from:'loose',looseId:k,materialId:b.materialId},scoopPositions([x,y,z]),target,p=>p[0]<4&&p[2]<4&&soilLooseVoxel(s.soil,k,p),partial?b.position.map(n=>n-4):null);
   }
  }
  for(const [k,b,c] of nearby){
   for(let x=0;x<4;x+=step)for(let y=0;y<4;y+=step)for(let z=0;z<4;z+=step){
    if(pass===1&&x%2===0&&y%2===0&&z%2===0)continue;
    const base=[x,y,z].map((v,j)=>c[j]*4+v),target=base.map((n,j)=>n*2+(flat&&j===1?1:2));if(!partial&&!near(s,target))continue;
    addTarget({from:'terrain',parent:k,materialId:b.materialId},scoopPositions(base),target,p=>voxelInside(p)&&!transportDigProtection(s,p[0]*2+1,p[2]*2+1)&&soilVoxel(s.soil,p)===b.materialId);
   }
  }
  targets.sort((a,b)=>{
   if(partial&&a.positions.length!==b.positions.length)return b.positions.length-a.positions.length;
   const distance=Math.hypot(...a.target.map((v,j)=>v-hand[j]))-Math.hypot(...b.target.map((v,j)=>v-hand[j]));
   if(distance||a.parent===b.parent)return distance;
   if(!a.parent||!b.parent)return a.parent?1:-1;
   blockOrder??=new Map(Object.keys(s.soil.blocks).map((key,i)=>[key,i]));
   return blockOrder.get(a.parent)-blockOrder.get(b.parent);
  });
  if(targets.length)fixedObstacles??=[...shovelMachines(s),dumpBody(s),...shovelReachStructures(s,hand)];
  for(const t of targets){
   const obstacles=[...fixedObstacles,...omittedBoxes(s,t)];
   if(!obstacles.some(b=>shovelSegmentHits(hand,t.target,b))&&strokeClear(s,'dig',t.target,obstacles))return[t];
  }
 }
 return[];
}
function dumpLocal(s,x,y,z){return nativeDumpPoint(s,x,y,z);}
export function shovelBladeHits(tip,b){if(b.kind==='wheel'){const p=local(tip,b);return Math.abs(p[0])<=4.5+2&&Math.hypot(Math.max(0,Math.abs(p[1])-.35),Math.max(0,Math.abs(p[2])-2))<=8.65;}return shovelSegmentHits(tip,tip,{...b,half:(b.half??Array(3).fill(b.size/2)).map((v,j)=>v+(j===1?.35:2)-1e-6)},0);}
export function shovelDumpObstacles(s,{tailgate=true}={}){const offsets=nativeDumpWheelOffsets(s);return[nativeDumpBox(s,[0,26+dumpCabLift/2,18],[29,18+dumpCabLift/2,18]),nativeDumpBox(s,[0,16,-22],[27,1,18]),...[-27,27].map(x=>nativeDumpBox(s,[x,22,-22],[1,6,19])),...(tailgate?[-40,-4]:[-4]).map(z=>nativeDumpBox(s,[0,22,z],[27,6,1])),...[-31,18].flatMap((z,j)=>[-25.5,25.5].map((x,i)=>nativeDumpBox(s,[x,8.9+offsets[j*2+i],z],[4.5,8.65,8.65],{kind:'wheel'})))];}
function strokeClear(s,kind,target,boxes,cast=null){const hand=shovelHand(s.player),test={...s,soil:{...s.soil,pending:{amount:8}},job:{kind,target,elapsed:0,...(cast?{cast}:{})}},poses=[],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<=512;i++){test.job.elapsed=SHOVEL_STROKE*i/512;const pose=shovelToolPose(test);if(!withinReach(kind,pose.hand,pose.tip))return false;poses.push(pose);for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],pose.hand[j],pose.tip[j]);hi[j]=Math.max(hi[j],pose.hand[j],pose.tip[j]);}}
 // The sweep bounds include every sample, both ends of the handle, and the
 // rotated blade (2*sqrt(2) horizontally). They discard only unreachable
 // obstacles; the same 513 exact segment/blade checks decide actual contact.
 const margin=[3,.55,3],obstacles=boxes.filter(b=>{const h=b.half??Array(3).fill(b.size/2),extent=boxExtent(b);return b.position.every((v,j)=>v+extent[j]>=lo[j]-margin[j]&&v-extent[j]<=hi[j]+margin[j])&&Math.hypot(...b.position.map((v,j)=>v-hand[j]))<=toolReach(kind)+Math.hypot(...h);});
 for(const pose of poses)for(const b of obstacles)if(shovelSegmentHits(pose.hand,pose.tip,b,.55)||shovelBladeHits(pose.tip,b))return false;return true;}
function loadPathClear(s,target,structures=[]){return strokeClear(s,'load',target,[...shovelDumpObstacles(s),...shovelMachines(s),...structures,...shovelSoilBoxes(s.soil)]);}
// The walker still collides with the whole bin. A shovel reaches over its
// actual rims and bottom; it must not pass through the walls or another hull.
export function shovelStorageObstacles(s,{dumpGateOpen=false}={}){const bin=nativeStorageBin(s);return[
 ...shovelMachines(s).filter((_,i)=>i!==1),
 ...shovelDumpObstacles(s,{tailgate:!dumpGateOpen}),...shovelSoilBoxes(s.soil),
 {position:[bin.x,1.5,bin.z],half:[bin.width/2,1.5,bin.depth/2]},
 ...[-1,1].flatMap(side=>[
  {position:[bin.x+side*(bin.width/2-1.5),5,bin.z],half:[1.5,5,bin.depth/2]},
  {position:[bin.x,5,bin.z+side*(bin.depth/2-1.5)],half:[bin.width/2,5,1.5]}
 ])];}
function storageContact(s,kind){
 const p=s.player,bin=nativeStorageBin(s);
 if(!['store','take'].includes(kind)||Math.abs(p.y)>.05||Math.hypot(Math.max(0,Math.abs(p.x-bin.x)-bin.width/2),Math.max(0,Math.abs(p.z-bin.z)-bin.depth/2))>72||!standing(s,p))return null;
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),x=clamp(p.x,bin.x-bin.width/2+8,bin.x+bin.width/2-8),z=clamp(p.z,bin.z-bin.depth/2+8,bin.z+bin.depth/2-8);
 const targets=[[-1,0],[1,0],[0,-1],[0,1]].map(([dx,dz])=>[dx?bin.x+dx*(bin.width/2-8):x,5.5,dz?bin.z+dz*(bin.depth/2-8):z]);
 const obstacles=shovelStorageObstacles(s),hand=shovelHand(p);
 for(const target of targets.filter(t=>near(s,t)).sort((a,b)=>Math.hypot(...a.map((v,i)=>v-hand[i]))-Math.hypot(...b.map((v,i)=>v-hand[i]))))if(strokeClear(s,kind,target,obstacles))return{target};
 return null;
}
export function shovelStorageTarget(s,kind){
 if(s.job||s.soil.pending||!['store','take'].includes(kind))return null;
 const from=s.soil.containers[kind==='store'?'shovel':'storage'],to=s.soil.containers[kind==='store'?'storage':'shovel'];
 if(!from.amount||(kind==='take'&&to.amount)||to.amount>=SOIL_CAPACITY[kind==='store'?'storage':'shovel']||to.materialId&&to.materialId!==from.materialId)return null;
 const contact=storageContact(s,kind);return contact?{...contact,amount:Math.min(from.amount,SOIL_CAPACITY[kind==='store'?'storage':'shovel']-to.amount,8)}:null;
}
export const shovelStorageContact=s=>!s.job&&!s.soil.pending?storageContact(s,'take'):null;
export function shovelLoadTarget(s){if(s.job||s.soil.pending||!s.soil.containers.shovel.amount||s.soil.containers.dump.amount>=1392)return null;const p=nativeDumpLocal(s,[s.player.x,s.player.y,s.player.z]),side=p[0]<0?-1:1;if(Math.abs(p[0])<49||Math.abs(p[0])>60||p[2]<-38||p[2]>-6||Math.abs(p[1])>2.01)return null;const target=dumpLocal(s,side*22,38,Math.max(-34,Math.min(-10,p[2]))),hand=shovelHand(s.player);if(!near(s,target)||[...shovelMachines(s),...shovelSoilBoxes(s.soil)].some(b=>shovelSegmentHits(hand,target,b))||!loadPathClear(s,target,shovelReachStructures(s,hand)))return null;return{target,side};}
// Keep flat placements byte-compatible. On a cut/uneven surface, settle the
// actual quantity into supported empty columns, lowest first; never replace
// another voxel or send a falling portion through a legacy loose-soil ledge.
function placementFloor(s,x,z){let h=floorAt(s,x,z,s.decks?s.player.y:256);if(s.decks){const c=nativeSoilLayers(s.soil).columnAt(x,z);for(const [lo,hi] of c?.intervals??[])if(lo<=h+.05&&hi>h)h=hi;}return h;}
export function shovelDropSurface(s,point=null,{amount=s.soil.containers.shovel.amount,materialId=s.soil.containers.shovel.materialId,allowProtected=false,allowOffset=true,legacyPartial=false}={}){
 const SITE=transportArea(s);if(!Number.isSafeInteger(amount)||amount<1||amount>8||!materialId)return null;
 if(point!==null&&(!Array.isArray(point)||point.length!==2||!finite(point[0],SITE.minX,SITE.maxX)||!finite(point[1],SITE.minZ,SITE.maxZ)))return null;
 const f=shovelForward(s.player),x=point?Math.floor(point[0]/4)*4:Math.round((s.player.x+f.x*26)/4)*4,z=point?Math.floor(point[1]/4)*4:Math.round((s.player.z+f.z*26)/4)*4;
 if(x<SITE.minX||x+4>SITE.maxX||z<SITE.minZ||z+4>SITE.maxZ)return null;
 if(!allowProtected&&transportDigProtection(s,x+2,z+2,2))return null;
 const boxes=shovelNearbySoil(s.soil,x+2,z+2,4),support=[0,1].flatMap(dx=>[0,1].map(dz=>placementFloor(s,x+dx*2+1,z+dz*2+1))),y=Math.max(...support);
 const rowAt=h=>{
  const base=Math.round(h/2);
  return Math.abs(base*2-h)<.05?base:soilPlacementRow(h,allowOffset&&!!s.decks);
 };
 const rowLimit=s.decks?NATIVE_SOIL_MAX_ROW:127;
 const empty=(p,limit=rowLimit)=>{
  const world=p.map(v=>v*2+1);
  return p[1]>=-40&&p[1]<=limit&&soilCanPlace(s.soil,p,materialId)&&
   !boxes.some(b=>world.every((v,j)=>Math.abs(v-b.position[j])<1+b.size/2-.01));
 };
 const row=rowAt(y);
 if(row!==null&&Number.isInteger(row)&&support.every(h=>Math.abs(h-y)<.05)){
  const cells=cubePositions([x/2,row,z/2]);
  // Partial shovelfuls settle on the surface first so a half scoop
  // can be scooped back up as one contiguous layer.
  if(s.version===2&&amount<cells.length&&!legacyPartial)cells.sort((a,b)=>a[1]-b[1]);
  const flat=cells.slice(0,amount);
  if(flat.every(p=>empty(p,s.decks?NATIVE_SOIL_MAX_ROW:255)))return{positions:flat,target:[x+2,y+2,z+2],previewTarget:[x+2,y+2,z+2]};
 }
 const columns=[];
 for(let dx=0;dx<2;dx++)for(let dz=0;dz<2;dz++){
  const cx=x+dx*2+1,cz=z+dz*2+1,heights=[[0,0],[-.9,-.9],[-.9,.9],[.9,-.9],[.9,.9]].map(([a,b])=>placementFloor(s,cx+a,cz+b)),h=Math.max(...heights);
  const y=rowAt(h);
  if(y===null||heights.some(v=>!(Math.abs(v-h)<=(Number.isInteger(y)?.05:1e-8))))continue;
  columns.push({x:x/2+dx,z:z/2+dz,y});
 }
 const positions=[];
 for(let i=0;i<amount;i++){
  columns.sort((a,b)=>a.y-b.y||a.x-b.x||a.z-b.z);const c=columns.find(c=>empty([c.x,c.y,c.z]));if(!c)return null;
  positions.push([c.x,c.y++,c.z]);
 }
 const low=Math.min(...positions.map(p=>p[1])),high=Math.max(...positions.map(p=>p[1]));
 return{positions,target:[x+2,high*2+1,z+2],previewTarget:[x+2,low+high+1,z+2]};
}
// A raised mound may block the shaft while its top remains a valid landing.
// Cast only the carried soil: the physical tool keeps a short clear stroke,
// and every cube follows a swept, bounded arc to its reserved empty cell.
export function shovelDropFlight(s,u,index){
 const p=s.soil.pending, dest=p.positions[index].map(v=>v*2+1),cast=s.job.cast;
 if(!cast)return [dest[0],dest[1]+Math.max(0,s.job.target[1]+1-Math.min(...p.positions.map(q=>q[1]*2+1)))*(1-u),dest[2]];
 const start=cast.tip.map((v,j)=>v+([Math.floor(index/4),Math.floor(index/2)%2,index%2][j]*2-1));
 return start.map((v,j)=>v+(dest[j]-v)*u+(j===1?Math.sin(Math.PI*u)*cast.arc:0));
}
function castOnMound(s,surface,obstacles){
 if(Math.min(...surface.positions.map(p=>p[1]*2))<s.player.y+4||!near(s,surface.target,'drop',true))return null;
 obstacles=[...obstacles,...(transportFences(s)?EXCAVATION_FENCES:[]).map(b=>({position:[b.x,20,b.z],half:[b.w/2,20,b.d/2]}))];
 const h=shovelHand(s.player),f=shovelForward(s.player),tip=[h[0]+f.x*6,h[1]+4,h[2]+f.z*6];
 const cells=surface.positions.map(p=>p.map(v=>v*2+1)),margin=3;
 for(const arc of [12,20,28]){
  const cast={tip,arc};if(!strokeClear(s,'drop',surface.target,obstacles,cast))continue;
  const low=[0,1,2].map(j=>Math.min(tip[j]-2,...cells.map(p=>p[j]-1))),high=[0,1,2].map(j=>Math.max(tip[j]+2,...cells.map(p=>p[j]+1))+(j===1?arc:0));
  const nearby=obstacles.filter(b=>{const extent=boxExtent(b);return b.position.every((v,j)=>v+extent[j]>=low[j]-margin&&v-extent[j]<=high[j]+margin);});
  const test={soil:{pending:{positions:surface.positions}},job:{target:surface.target,cast}};let clear=true;
  for(let i=0;i<cells.length&&clear;i++){let last=shovelDropFlight(test,0,i);for(let k=0;k<=512;k++){const p=shovelDropFlight(test,k/512,i);if(nearby.some(b=>shovelSegmentHits(last,p,b,.99))){clear=false;break;}last=p;}}
  if(clear)return {...surface,cast};
 }
 return null;
}
function dropTarget(s,point,portion){
 const surface=shovelDropSurface(s,point,portion);if(!surface)return null;
 const obstacles=[...shovelMachines(s),dumpBody(s),...nativeDeckBoxes(s,{footY:s.player.y}),...shovelSoilBoxes(s.soil)];
 for(const p of surface.positions){const position=p.map(v=>v*2+1);if(circleHits(s.player,WALKER.radius,{position,half:[1,1,1]})||obstacles.some(o=>shovelSegmentHits(position,position,o,.99)))return null;}
 // Empty holes are filled from above their rim. The blade/shaft retain their
 // complete swept collision check; only released soil travels down to cells.
 if(near(s,surface.target,'drop')&&strokeClear(s,'drop',surface.target,obstacles))return surface;
 // Lift only to clear the selected hole/mound's own rim. A wall elsewhere
 // along the shaft must still block the old flat-ground placement.
 const x=surface.target[0]-2,z=surface.target[2]-2,rim=Math.max(...[-1,1,3,5].flatMap(dx=>[-1,1,3,5].map(dz=>placementFloor(s,x+dx,z+dz))));
 if(rim<=surface.target[1])return castOnMound(s,surface,obstacles);
 const liftLimit=Math.min(32,Math.ceil((rim+4-surface.target[1])/2)*2);
 for(let lift=2;lift<=liftLimit;lift+=2){const target=[surface.target[0],surface.target[1]+lift,surface.target[2]];if(!near(s,target,'drop'))continue;if(strokeClear(s,'drop',target,obstacles))return{...surface,target};}
 return castOnMound(s,surface,obstacles);
}
export function shovelDropTarget(s,point=null){return s.job||s.soil.pending?null:dropTarget(s,point);}
const dropValidationCache=new WeakMap();
function reservedDropMatches(s,p,j){
 const key=canonical([s.player,s.dump,s.machineArm??null,s.machineVehicle??null,s.decks??null,j.target,j.cast??null]),cached=dropValidationCache.get(s.soil);if(cached?.key===key)return cached.matches;
 const point=[Math.floor(p.positions[0][0]/2)*4,Math.floor(p.positions[0][2]/2)*4];
 const options={amount:p.amount,materialId:p.materialId,allowProtected:true};
 const matchesPlan=t=>!!t&&canonical(t.positions)===canonical(p.positions)&&
  canonical(t.target)===canonical(j.target)&&canonical(t.cast??null)===canonical(j.cast??null);
 const modes=[options];
 if(s.decks&&p.positions.every(q=>Number.isInteger(q[1])))modes.push({...options,allowOffset:false});
 const matches=modes.some(mode=>matchesPlan(dropTarget(s,point,mode))||
  s.version===2&&p.amount<8&&matchesPlan(dropTarget(s,point,{...mode,legacyPartial:true})));
 dropValidationCache.set(s.soil,{key,matches});return matches;
}
const command=(s,type,job,extra={})=>soilTransportCommand(s.soil,{type,id:job.id+'_'+type,expectedRevision:s.soil.revision,transferId:job.id,...extra});
export function startShovelWork(s,kind,operationId,point=null){check(point===null||kind==='drop','置き先の指定は土を置く操作だけで使えます。');check(id(operationId),'操作番号が不正です。');check(!s.job&&!s.soil.pending,'前の作業を終えてください。');check(s.soil.journal.length<=SOIL_LIMITS.history-3,'保存の作業数が上限です。土を保持して止めます。');check(standing(s,s.player),'足元か通り道がふさがっています。');let t,soil;if(kind==='dig'){t=shovelDigTargets(s)[0];check(t,'土の前へ近づき、土の方を向いてください。');soil=command(s,t.from==='loose'?'reserve-loose':'reserve',{id:operationId},{from:t.from,to:'shovel',materialId:t.materialId,amount:t.positions.length,positions:t.positions,...(t.from==='loose'?{looseId:t.looseId}:{})});}
 else if(kind==='load'||kind==='drop'){t=kind==='load'?shovelLoadTarget(s):shovelDropTarget(s,point);check(t,kind==='load'?'荷台の横へ近づき、荷台の方を向いてください。満杯なら土は手元に残ります。':'土を受け止められる場所を選んでください。土は手元に残っています。');soil=command(s,'reserve',{id:operationId},{from:'shovel',to:kind==='load'?'dump':'terrain',materialId:s.soil.containers.shovel.materialId,amount:s.soil.containers.shovel.amount,positions:kind==='drop'?t.positions.slice(0,s.soil.containers.shovel.amount):[]});}else if(kind==='store'||kind==='take'){
 t=shovelStorageTarget(s,kind);check(t,'保管箱へ近づき、箱の方を向いてください。土と空きを確認してください。');
 const from=kind==='store'?'shovel':'storage',to=kind==='store'?'storage':'shovel';
 soil=command(s,'reserve',{id:operationId},{from,to,materialId:s.soil.containers[from].materialId,amount:t.amount,positions:[]});
 }else throw Error('シャベル作業：未対応の作業です。');
 return{...s,revision:s.revision+1,soil,job:{id:operationId,kind,elapsed:0,returning:false,target:[...t.target],...(t.cast?{cast:copy(t.cast)}:{})}};}
export function progressShovelWork(s,dt){check(s.job&&finite(dt,0,.05),'作業の時間が不正です。');const j=s.job,elapsed=j.returning?Math.max(0,j.elapsed-dt):Math.min(SHOVEL_STROKE,j.elapsed+dt);return{...s,revision:s.revision+1,job:{...j,elapsed}};}
export const shovelJobReady=s=>!!s.job&&(s.job.returning?s.job.elapsed===0:s.job.elapsed===SHOVEL_STROKE);
export function returnShovelWork(s){check(s.job,'進行中の作業がありません。');return{...s,revision:s.revision+1,job:{...s.job,returning:true}};}
export function finishShovelWork(s){check(shovelJobReady(s),'道具が戻るまでお待ちください。');let soil;if(s.job.returning)soil=command(s,'cancel',s.job);else{soil=command(s,'release',s.job);soil=soilTransportCommand(soil,{type:'complete',id:s.job.id+'_complete',expectedRevision:soil.revision,transferId:s.job.id});}return{...s,revision:s.revision+1,soil,job:null};}
export function shovelToolPose(s){const h=shovelHand(s.player),f=shovelForward(s.player),rest=[h[0]-f.x*.5,h[1]-9,h[2]-f.z*.5];if(!s.job)return{hand:h,tip:rest,soil:s.soil.containers.shovel.amount,contact:false};const j=s.job,u=j.elapsed/SHOVEL_STROKE,t=u<.45?u/.45:u<.6?1:1-(u-.6)/.4,tip=rest.map((v,i)=>v+((j.cast?.tip??j.target)[i]-v)*Math.max(0,t));if(['load','store','take'].includes(j.kind))tip[1]+=Math.sin(Math.PI*t)*22;else if(j.kind==='dig')tip[1]+=Math.sin(Math.PI*t)*8;else if(j.cast)tip[1]+=Math.sin(Math.PI*t)*4;if(['store','take'].includes(j.kind))h[1]+=9*Math.max(0,t);if(j.kind==='dig'&&s.soil.schema===3&&j.target[1]<0){const travel=Math.min(1,t/.6);for(const i of[0,2]){h[i]+=(j.target[i]-h[i])*travel;tip[i]=rest[i]+(j.target[i]-rest[i])*travel;}tip[1]=t<.6?rest[1]+(3-rest[1])*travel:3+(j.target[1]-3)*(t-.6)/.4;}
 const picked=u>=.55;return{hand:h,tip,soil:['dig','take'].includes(j.kind)?(picked?s.soil.pending.amount:0):(picked?s.soil.containers.shovel.amount:s.soil.containers.shovel.amount+s.soil.pending.amount),contact:t>=.95};}
export function shovelVisibleSource(s){if(!s.job||s.job.kind!=='dig'||s.job.elapsed/SHOVEL_STROKE>=.55)return[];const p=s.soil.pending;if(p.from==='loose'){const b=s.soil.loose[p.looseId];return p.positions.map(q=>({position:q.map((n,j)=>b.position[j]-4+n*2+1),size:2,materialId:p.materialId}));}return p.positions.map(q=>({position:q.map(n=>n*2+1),size:2,materialId:p.materialId}));}
export function validateShovelWork(s,{mobileDump=false,aboardDump=false,unloading=false,liveArm=false,aboardExcavator=false,bucketTransfer=false,storageTransfer=false}={}){const SITE=transportArea(s);exact(s,['format','scope','version','revision','soil','player','dump','job',...(liveArm?['machineArm']:[]),...(s.version===2?['machineVehicle']:[]),...(s.decks?['decks']:[])]);check(s.format===SHOVEL_WORK_FORMAT&&s.scope===SHOVEL_WORK_SCOPE&&[1,2].includes(s.version),'通常保存・練習用ダンプは読み込めません。');check(Number.isSafeInteger(s.revision)&&s.revision>=0&&s.revision<Number.MAX_SAFE_INTEGER-1000,'保存番号が不正です。');certify(s.soil);check(s.version===2?liveArm&&s.soil.schema===3:s.soil.schema===2,'由来付き地形が必要です。');if(s.decks){check(s.version===2,'建物の床に対応した保存が必要です。');validateNativeDecks(s.decks);}if(s.version===2){assertTransportField(s.soil);exact(s.machineVehicle,['x','z','heading','wheelTravel',...(s.machineVehicle.groundY===undefined?[]:['groundY'])]);assertVehicleHeight(s.machineVehicle);check(finite(s.machineVehicle.x,SITE.minX,SITE.maxX)&&finite(s.machineVehicle.z,SITE.minZ,SITE.maxZ)&&finite(s.machineVehicle.heading,-Math.PI,Math.PI)&&finite(s.machineVehicle.wheelTravel,-1e12,1e12),'ショベルの位置が不正です。');}exact(s.player,['x','y','z','heading','travel']);check(finite(s.player.x,SITE.minX,SITE.maxX)&&finite(s.player.z,SITE.minZ,SITE.maxZ)&&finite(s.player.y,-32,s.decks?600:256)&&finite(s.player.heading,-Math.PI,Math.PI)&&finite(s.player.travel,0,1e12),'人物の位置が不正です。');exact(s.dump,['x','z','heading',...(s.dump.groundY===undefined?[]:['groundY'])]);assertVehicleHeight(s.dump);check(mobileDump?finite(s.dump.x,SITE.minX,SITE.maxX)&&finite(s.dump.z,SITE.minZ,SITE.maxZ)&&finite(s.dump.heading,-Math.PI,Math.PI):canonical(s.dump)===canonical({x:135,z:0,heading:0}),'車両の位置が不正です。');if(!aboardDump&&!aboardExcavator)check(standing(s,s.player)||!!(s.decks&&earthBaseReader(s.soil).surface&&standing(s,s.player,true)),'人物が土や車体と重なっています。');if(s.job){exact(s.job,['id','kind','elapsed','returning','target',...(s.job.cast?['cast']:[])]);if(s.job.cast){exact(s.job.cast,['tip','arc']);check(s.job.kind==='drop'&&Array.isArray(s.job.cast.tip)&&s.job.cast.tip.length===3&&s.job.cast.tip.every((v,i)=>workCoordinate(s,v,i))&&[12,20,28].includes(s.job.cast.arc),'盛土へ置く動作が不正です。');}const j=s.job,p=s.soil.pending;check(id(j.id)&&['dig','load','drop','store','take'].includes(j.kind)&&finite(j.elapsed,0,SHOVEL_STROKE)&&typeof j.returning==='boolean'&&Array.isArray(j.target)&&j.target.length===3&&j.target.every((v,i)=>workCoordinate(s,v,i)),'作業の途中状態が不正です。');check(p?.id===j.id&&p.phase==='reserved'&&near(s,j.target,j.kind,!!j.cast),'移送と道具の動きが一致しません。');check(j.kind==='dig'?['loose','terrain'].includes(p.from)&&p.to==='shovel':j.kind==='take'?p.from==='storage'&&p.to==='shovel':p.from==='shovel'&&p.to===(j.kind==='load'?'dump':j.kind==='store'?'storage':'terrain'),'移送先が不正です。');const reserve=s.soil.journal.at(-1);check(reserve.transferId===j.id&&['reserve','reserve-loose'].includes(reserve.type),'作業開始の履歴が不正です。');if(j.kind==='dig'){const positions=p.positions.map(q=>p.from==='loose'?q.map((v,i)=>s.soil.loose[p.looseId].position[i]-4+v*2+1):q.map(v=>v*2+1));const centre=[0,1,2].map(i=>positions.reduce((a,b)=>a+b[i],0)/positions.length);check(centre.every((v,i)=>Math.abs(v-j.target[i])<1e-9),'掘る場所と土が一致しません。');}else if(j.kind==='load'){const p=nativeDumpLocal(s,j.target);check(Math.abs(Math.abs(p[0])-22)<1e-8&&Math.abs(p[1]-38)<1e-8&&p[2]>=-34&&p[2]<=-10,'荷台の受取口が不正です。');}else if(j.kind==='store'||j.kind==='take'){
 const t=storageContact(s,j.kind),from=s.soil.containers[p.from],to=s.soil.containers[p.to];
 check(t&&canonical(t.target)===canonical(j.target)&&p.positions.length===0&&reserve.type==='reserve'&&reserve.id===j.id+'_reserve'&&p.amount===Math.min(from.amount+p.amount,SOIL_CAPACITY[p.to]-to.amount,8)&&(j.kind!=='take'||to.amount===0),'保管箱の接触・量・予約が一致しません。');
 }else{check(p.positions.length===p.amount&&(!j.cast&&p.positions.every(q=>q.every((v,i)=>Math.abs(v*2+1-j.target[i])<=1.01))||reservedDropMatches(s,p,j)),'置く土と道具が一致しません。');}}
 else check(s.soil.pending===null||unloading&&s.soil.pending.from==='dump'&&['terrain','storage'].includes(s.soil.pending.to)&&s.soil.pending.phase==='reserved'||bucketTransfer&&s.soil.pending.from==='bucket'&&s.soil.pending.to===(bucketTransfer==='ground'?'terrain':bucketTransfer==='storage'?'storage':'dump')&&s.soil.pending.phase==='reserved'||storageTransfer&&s.soil.pending.from==='storage'&&s.soil.pending.to==='bucket'&&s.soil.pending.phase==='reserved','途中の土に道具がありません。');if(s.job?.kind==='dig'){const p=s.soil.pending,t={from:p.from,looseId:p.looseId,positions:p.positions,parent:p.from==='terrain'?soilBlockKey(p.positions[0]):null};check(strokeClear(s,'dig',s.job.target,[...shovelMachines(s),dumpBody(s),...omittedBoxes(s,t)]),'掘削の通り道がふさがっています。');}if(s.job?.kind==='load')check(loadPathClear(s,s.job.target),'積込の通り道がふさがっています。');return s;}
export function validateShovelContinuation(a,b){validateShovelWork(a);validateShovelWork(b);const ac=certify(a.soil),bc=certify(b.soil);check(a.soil.scope===b.soil.scope&&a.soil.format===b.soil.format&&ac.site===bc.site&&ac.initial===bc.initial,'別の現場へ切り替えられません。');check(b.soil.journal.length>=a.soil.journal.length&&a.soil.journal.every((c,i)=>canonical(c)===canonical(b.soil.journal[i])),'古い土の所有へ戻せません。');check(b.revision>=a.revision&&b.player.travel>=a.player.travel,'古い作業状態へ戻せません。');check(b.revision!==a.revision||canonical(a)===canonical(b),'同じ保存番号の内容が不正です。');return b;}
function checksum(t){let h=2166136261;for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),16777619);return(h>>>0).toString(16).padStart(8,'0');}
export function packShovelWork(s){validateShovelWork(s);return JSON.stringify({kind:SHOVEL_WORK_FORMAT,checksum:checksum(canonical(s)),state:s});}
export function unpackShovelWork(text){check(typeof text==='string'&&new TextEncoder().encode(text).length<=SOIL_LIMITS.bytes+16384,'保存の大きさが不正です。');let p;try{p=JSON.parse(text);}catch{throw Error('シャベル作業：保存を読み取れません。');}exact(p,['kind','checksum','state']);check(p.kind===SHOVEL_WORK_FORMAT&&p.checksum===checksum(canonical(p.state)),'保存の検査に失敗しました。');return validateShovelWork(p.state);}

// Shared helpers; legacy save validation still requires the stopped dump.
export {floorAt as shovelGroundHeight,standing as shovelStanding,dumpBody as shovelDumpBody,dumpLocal as shovelDumpPoint};

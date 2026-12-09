import {nativeSoilLayers} from './imasora-construction-native-soil-layers.mjs?v=120pv';
import {createBuildingGroundProbe} from './imasora-construction-building-ground.mjs?v=120et';
import {earthBase,earthHoles,earthPatches,patchColumns,quarryRock} from './imasora-construction-field-earth.mjs?v=120ov';
import {soilVoxel,soilTransportGeometry,isValidatedFrozenSoil} from './imasora-construction-soil-transport.mjs?v=120pv';
import {boxExtent} from './imasora-construction-native-dump-pose.mjs?v=120pv';
import {isCapturedConstructionJson} from './imasora-construction-json-capture.mjs';
import {fieldWorkOverlaps} from './imasora-construction-field-contact.mjs?v=120pv';
import {hasValidWorldFootprint} from './imasora-construction-world-yard-reservation.js?v=512';
import {transportFences} from './imasora-construction-transport-field.mjs?v=120ov';
import {SITE,WALKER} from './imasora-construction-loader-physics.js?v=120ov';
import {PLOT} from './imasora-construction-excavator.js?v=120ov';
import {EXCAVATION_YARDS,EXCAVATION_GATE,excavationReserved} from './imasora-construction-world-excavation.js?v=120ov';
import {worldTransportSoil} from './imasora-construction-transport-authority.mjs?v=120pv';
import {shovelSoilBoxes,shovelVisibleSource,shovelMachines,shovelDumpBody,shovelDumpObstacles} from './imasora-construction-shovel-work.mjs?v=120pv';
export {SITE as TRANSPORT_SITE};
const check=(ok,text)=>{if(!ok)throw Error('土運搬の現場：'+text);};
export function createTransportSceneReadStore(store){
 check(store?.name==='imasora-world-authority-v1'&&typeof store.read==='function','表示確認用の保存領域が違います。');
 return{name:store.name,read:()=>store.read(),commit:async()=>{throw Error('この現場の表示確認では保存を変更できません。');},close:()=>store.close?.()};
}
export function transportSiteOrigin(record){
 check(record?.version===2,'人物と車両を含む保存が必要です。');
 const source=worldTransportSoil(record)?.initial.source,site=source?.site,origin=source?.source?.yardOrigin,expected=EXCAVATION_YARDS[site];
 check(expected&&Array.isArray(origin)&&origin.length===3&&origin[0]===expected[0]&&origin[1]===0&&origin[2]===expected[1],'取得した区画と地形の位置が違います。');
 return [...origin];
}
// The renderer can receive a pending source twice (hand-tool and general source
// options). Draw each exact source box once to avoid coplanar duplicate faces.
export function visibleTransportSources(frame,extra=[]){
 const unique=new Map();for(const box of [...shovelVisibleSource(frame),...extra])unique.set(box.position.join(',')+'/'+box.size,box);return [...unique.values()];
}
export function transportWorldPose(record){const o=transportSiteOrigin(record),p=record.work.frame.player;return{x:o[0]+p.x,y:p.y,z:o[2]+p.z,heading:p.heading};}
export function transportSiteOpening(record){const o=transportSiteOrigin(record);return{minX:o[0]+PLOT.minX,maxX:o[0]+PLOT.maxX,minZ:o[2]+PLOT.minZ,maxZ:o[2]+PLOT.maxZ};}
export function transportSiteGate(record){const o=transportSiteOrigin(record);return{x:o[0]+EXCAVATION_GATE.x,y:0,z:o[2]+EXCAVATION_GATE.z,heading:0};}
const groundReservations=new WeakMap();
const canReuseReservations=soil=>isCapturedConstructionJson(soil)||isValidatedFrozenSoil(soil);
function openedGroundReservations(soil){
 let boxes=groundReservations.get(soil);if(boxes)return boxes;boxes=[];
 // Merely preparing natural ground for digging must not reserve the entire
 // patch against construction. Reserve only actual openings in its top layer.
 for(const patch of earthPatches(soil).values())for(const [x,z] of patchColumns(soil,patch))for(let dx=0;dx<4;dx++)for(let dz=0;dz<4;dz++){
  const vx=x*4+dx,vz=z*4+dz;if(!soilVoxel(soil,[vx,-1,vz]))boxes.push({x:vx*2+1,z:vz*2+1,w:2,d:2});
 }
 if(canReuseReservations(soil))groundReservations.set(soil,boxes);
 return boxes;
}
const buildingGroundProbes=new WeakMap();
const terrainReservationCache=new WeakMap(),vehicleReservationCache=new WeakMap();
const RESERVATION_CELL=64;

function reservationFootprint(box){
 const half=box.axes?boxExtent(box):box.half??Array(3).fill(box.size/2);
 return{x:box.position[0],z:box.position[2],w:half[0]*2,d:half[2]*2,angle:box.axes?0:box.heading??0};
}
function reservationCells(x,z,halfX,halfZ){
 const cell=value=>Math.floor(value/RESERVATION_CELL);
 return [cell(x-halfX),cell(x+halfX),cell(z-halfZ),cell(z+halfZ)];
}
function terrainReservationIndex(soil,supported){
 const cached=terrainReservationCache.get(soil);
 if(cached?.[Number(supported)])return cached[Number(supported)];
 const earth=supported
  ?soilTransportGeometry({blocks:{},loose:soil.loose??{}})
  :shovelSoilBoxes(soil).filter(box=>box.position[1]+box.size/2>.001);
 const all=earth.map(reservationFootprint);
 // Keep the plot-wide exclusion separate. Each dirt pile or dug hole goes
 // only into the cells its footprint actually crosses.
 if(!supported)all.push(...openedGroundReservations(soil));
 const cells=new Map();
 for(const box of all){
  const [x0,x1,z0,z1]=reservationCells(box.x,box.z,box.w/2,box.d/2);
  for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){
   const key=ix+','+iz;
   const cell=cells.get(key)??[];
   if(!cells.has(key))cells.set(key,cell);
   cell.push(box);
  }
 }
 const index={all,cells};
 if(canReuseReservations(soil)){
  const pair=cached??[];
  pair[Number(supported)]=index;
  terrainReservationCache.set(soil,pair);
 }
 return index;
}
function nearbyTerrainReservations(index,x,z,halfX,halfZ){
 const [x0,x1,z0,z1]=reservationCells(x,z,halfX,halfZ);
 if(![x0,x1,z0,z1].every(Number.isSafeInteger)||(x1-x0+1)*(z1-z0+1)>4096)return index.all;
 const visible=new Set();
 for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){
  for(const box of index.cells.get(ix+','+iz)??[])visible.add(box);
 }
 return visible;
}
const plotReservation=[{x:(PLOT.minX+PLOT.maxX)/2,z:(PLOT.minZ+PLOT.maxZ)/2,w:PLOT.maxX-PLOT.minX,d:PLOT.maxZ-PLOT.minZ}];
export function transportSiteReserved(record,position,size,{terrainSupport=false}={}){
 const o=transportSiteOrigin(record),f=record.work.frame;
 if(transportFences(f))return excavationReserved(worldTransportSoil(record).initial.source.site,position,size);
 if(!hasValidWorldFootprint(position,size))return true;
 const origin={x:o[0],z:o[2]};
 // Catalog placement measures the whole foundation again. Other callers
 // reserve the open plot and unsheltered earth, including approach planning.
 if(terrainSupport){
  if(f.job||f.soil.pending||record.work.scoop||record.work.link||record.work.unload)return true;
  let probe=buildingGroundProbes.get(f.soil);
  if(!probe){
   const read=transportGroundHeightReader(record);
   probe=createBuildingGroundProbe({heightAt:(x,z)=>read(x,z)??0});
   buildingGroundProbes.set(f.soil,probe);
  }
  const ground=probe.inspect(position,size);
  if(!ground.valid||!Number.isFinite(position[1])||Math.abs(ground.y-position[1])>=.001)return true;
 }else if(fieldWorkOverlaps(origin,position,size,plotReservation))return true;

 const x=position[0]-origin.x,z=position[2]-origin.z,halfX=size[0]/2,halfZ=size[2]/2;
 let vehicles=vehicleReservationCache.get(f);
 if(!vehicles){
  vehicles=[...shovelMachines(f),shovelDumpBody(f)].map(reservationFootprint);
  if(isCapturedConstructionJson(f))vehicleReservationCache.set(f,vehicles);
 }
 // Circumscribe each vehicle first. Keep the existing polygon test for
 // candidates so tyres, the bucket and exact edge contact retain their rules.
 const nearby=vehicles.filter(box=>{
  const radius=Math.hypot(box.w,box.d)/2;
  return Math.abs(x-box.x)<=radius+halfX&&Math.abs(z-box.z)<=radius+halfZ;
 });
 if(nearby.length&&fieldWorkOverlaps(origin,position,size,nearby))return true;
 const terrain=nearbyTerrainReservations(terrainReservationIndex(f.soil,Boolean(terrainSupport)),x,z,halfX,halfZ);
 return fieldWorkOverlaps(origin,position,size,Array.isArray(terrain)?terrain:[...terrain]);
}
export function transportGateFits(){return EXCAVATION_GATE.x>=SITE.minX+WALKER.radius&&EXCAVATION_GATE.x<=SITE.maxX-WALKER.radius&&EXCAVATION_GATE.z>=SITE.minZ+WALKER.radius&&EXCAVATION_GATE.z<=SITE.maxZ-WALKER.radius;}
export function requireTransportSceneCheckpoint(record){
 const w=record?.work,f=w?.frame;
 check(record?.version===2&&w.mode==='foot'&&!f.job&&!w.scoop&&!w.link&&!w.unload&&!f.soil.pending,'この表示確認は、徒歩で作業を終えて保存した現場を開いてください。途中の保存は保持しています。');
 check(f.soil.containers.shovel.amount===0&&f.soil.containers.storage.amount===0,'この表示確認では、手元の土と保管箱が空の現場を開いてください。保存した土は変更しません。');
 return record;
}
const columnsCache=new WeakMap();
function columns(soil){let index=columnsCache.get(soil);if(!index){index=new Map();for(const box of shovelSoilBoxes(soil)){const r=box.size/2;for(let x=Math.floor((box.position[0]-r)/8);x<=Math.floor((box.position[0]+r)/8);x++)for(let z=Math.floor((box.position[2]-r)/8);z<=Math.floor((box.position[2]+r)/8);z++){const key=x+','+z,list=index.get(key)??[];list.push(box);index.set(key,list);}}columnsCache.set(soil,index);}return index;}
// An inspection owns one read model for its duration. Mutable callers get a
// fresh model on the next inspection, not an identity-only persistent cache.
export function transportGroundHeightReader(record){
 let read=null;return(x,z,reference=null)=>{read??=buildTransportGroundHeightReader(record);return read(x,z,reference);};
}
const handCutLayers=new WeakMap();
function readTransportSoilLayers(frame,keepSource){
 const soil=frame.soil;
 if(!keepSource)return nativeSoilLayers(soil);
 const cacheable=canReuseReservations(soil);
 if(cacheable&&handCutLayers.has(soil))return handCutLayers.get(soil);
 // Restore the reserved grains to their own intervals while the blade
 // approaches. A visible pile on a deck cannot become the terrain below it.
 const layers=nativeSoilLayers(soil,soil.pending.positions);
 if(cacheable)handCutLayers.set(soil,layers);
 return layers;
}
function buildTransportGroundHeightReader(record){
 const o=transportSiteOrigin(record),f=record.work.frame,visible=visibleTransportSources(f);
 const layers=f.decks?readTransportSoilLayers(f,visible.length>0&&f.soil.pending?.from==='terrain'):null;
 return(x,z,reference=null)=>{
 if(!Number.isFinite(x)||!Number.isFinite(z))return undefined;const p={x:x-o[0],z:z-o[2]},inside=p.x>=PLOT.minX&&p.x<PLOT.maxX&&p.z>=PLOT.minZ&&p.z<PLOT.maxZ;
 if(layers)return layers.read(p.x,p.z,reference,2.01);
 let h=inside||earthBase(f.soil,p.x,p.z)<0?-32:undefined;
 for(const box of [...(columns(f.soil).get(Math.floor(p.x/8)+','+Math.floor(p.z/8))??[]),...visible]){const r=box.size/2;if(p.x>=box.position[0]-r&&p.x<box.position[0]+r&&p.z>=box.position[2]-r&&p.z<box.position[2]+r)h=Math.max(h??0,box.position[1]+r);}
 return h;
 };
}
export function transportGroundHeightAt(record,x,z,reference=null){return transportGroundHeightReader(record)(x,z,reference);}
export function transportVehicleBlockedAt(record,x,z,r=0){
 return createTransportVehicleProbe(record)(x,z,r);
}
// A path check can inspect thousands of positions against one unchanged frame.
// Prepare its actual chassis once, then discard the probe after that check.
export function createTransportVehicleProbe(record){const o=transportSiteOrigin(record),f=record.work.frame,boxes=[...shovelMachines(f),shovelDumpBody(f)].flatMap(b=>{const h=b.axes?boxExtent(b):b.half??Array(3).fill(b.size/2);return b.position[1]-h[1]>=80?[]:[{x:b.position[0],z:b.position[2],hx:h[0],hz:h[2],c:b.axes?1:Math.cos(b.heading??0),s:b.axes?0:Math.sin(b.heading??0)}];});return(x,z,r=0)=>{if(![x,z,r].every(Number.isFinite)||r<0)return true;const px=x-o[0],pz=z-o[2];return boxes.some(b=>{const dx=px-b.x,dz=pz-b.z;return Math.hypot(Math.max(0,Math.abs(b.c*dx-b.s*dz)-b.hx),Math.max(0,Math.abs(b.s*dx+b.c*dz)-b.hz))<=r;});};}

// Walkers use the same vehicle geometry as the work controls. Keep it out
// of the static scene so a vehicle never collides with its own parked body.
export function createTransportWalkingColliders(record){
 const frame=record.work.frame,[originX,,originZ]=transportSiteOrigin(record);
 const footprints=(id,boxes)=>{
  const colliders=boxes.map(box=>{
   const tilt=box.axes&&(Math.abs(box.axes[1][0])+Math.abs(box.axes[1][2])>1e-8);
   const [hx,hy,hz]=tilt?boxExtent(box):box.half??Array(3).fill(box.size/2);
   const [x,y,z]=box.position,rotation=tilt?0:box.heading??0;
   const c=Math.abs(Math.cos(rotation)),t=Math.abs(Math.sin(rotation));
   return {id,x:originX+x,z:originZ+z,rotation,localHalfX:hx,localHalfZ:hz,
    halfX:c*hx+t*hz,halfZ:t*hx+c*hz,minY:y-hy,maxY:y+hy,contactBox:{...box,position:[originX+x,y,originZ+z]}};
  });
  return {
   colliders,
   minX:Math.min(...colliders.map(c=>c.x-c.halfX)),maxX:Math.max(...colliders.map(c=>c.x+c.halfX)),
   minZ:Math.min(...colliders.map(c=>c.z-c.halfZ)),maxZ:Math.max(...colliders.map(c=>c.z+c.halfZ)),
  };
 };
 const vehicles=[
  footprints('ショベルカー',shovelMachines(frame).filter((_,index)=>index!==1)), // The storage bin is registered separately.
  footprints('ダンプカー',[shovelDumpBody(frame),...shovelDumpObstacles(frame)]),
 ];
 return (fromX,fromZ,toX=fromX,toZ=fromZ,margin=45)=>{
  // Broad phase only. The caller applies the measured footprint.
  return vehicles.flatMap(({colliders,minX,maxX,minZ,maxZ})=>
   Math.min(fromX,toX)>maxX+margin||Math.max(fromX,toX)<minX-margin
   ||Math.min(fromZ,toZ)>maxZ+margin||Math.max(fromZ,toZ)<minZ-margin?[]:colliders);
 };
}

const siteHolesCache=new WeakMap();export function transportSiteHoles(record){const o=transportSiteOrigin(record),holes=earthHoles(record.work.frame.soil);let result=siteHolesCache.get(holes);if(!result){result=[transportSiteOpening(record),...holes.map(p=>({minX:p.minX+o[0],maxX:p.maxX+o[0],minZ:p.minZ+o[2],maxZ:p.maxZ+o[2]}))];siteHolesCache.set(holes,result);}return result;}

// Conservative geometry bound, including every finite column intersecting the box.
// It is only an early-out above ground; near-contact still checks the full load.
export function transportGroundUpperBound(record,b){
 if(!b||![b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)||b.maxX-b.minX>1000||b.maxZ-b.minZ>1000||b.maxX<b.minX||b.maxZ<b.minZ)return undefined;
 const o=transportSiteOrigin(record),f=record.work.frame,q={minX:b.minX-o[0],maxX:b.maxX-o[0],minZ:b.minZ-o[2],maxZ:b.maxZ-o[2]},index=columns(f.soil),boxes=new Set(visibleTransportSources(f));
 const rock=quarryRock(f.soil);
 let top=(rock?.surface??rock)?.upperBound(q.minX,q.maxX,q.minZ,q.maxZ)??0;
 for(let x=Math.floor(q.minX/8);x<=Math.floor(q.maxX/8);x++)for(let z=Math.floor(q.minZ/8);z<=Math.floor(q.maxZ/8);z++)for(const box of index.get(x+','+z)??[])boxes.add(box);
 for(const box of boxes){const r=box.size/2,p=box.position;if(p[0]+r>=q.minX&&p[0]-r<=q.maxX&&p[2]+r>=q.minZ&&p[2]-r<=q.maxZ)top=Math.max(top,p[1]+r);}return top;
}

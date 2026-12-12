import {driveFactor} from './imasora-construction-travel-input.mjs?v=121cw';
import {nativeDeckBoxes} from './imasora-construction-native-decks.mjs?v=120ps';
import {transportArea,transportDigProtection} from './imasora-construction-transport-field.mjs?v=120ov';
import {nativeDumpPose,nativeDumpLocal,nativeDumpBox,nativeDumpAnchorPoint,boxExtent,boxesOverlap3D} from './imasora-construction-native-dump-pose.mjs?v=120pv';
import {nativeDumpHeightReader} from './imasora-construction-native-dump-support.mjs?v=120pv';
import {ascentTravelFactor,quarryAscentFactor} from './imasora-construction-locomotion.mjs?v=121gf';
import {canonical} from './imasora-construction-state.js';
import {createShovelWork,validateShovelWork,shovelSoilContactCandidates,shovelNearbySoil,shovelMachines,shovelGroundHeight,shovelStanding,shovelDumpBody,shovelDumpPoint,walkShovelWork,turnShovelWork,startShovelWork,progressShovelWork,finishShovelWork,returnShovelWork} from './imasora-construction-shovel-work.mjs?v=120pv';
import {soilTransportCommand,soilTransportCommands,soilVoxel,soilCanPlace,soilPlacementRow,NATIVE_SOIL_MAX_ROW,SOIL_CAPACITY,SOIL_LIMITS} from './imasora-construction-soil-transport.mjs?v=120pv';
import {LOADER,SITE} from './imasora-construction-loader-physics.js?v=120ov';
import {nativeStorageBin} from './imasora-construction-transport-field.mjs?v=120ov';
import {shovelStorageObstacles} from './imasora-construction-shovel-work.mjs?v=120pv';
import {nativeDumpSupport,nativeDumpRecoveryStep,nativeDumpTerrainUnloadReady} from './imasora-construction-native-dump-support.mjs?v=120pv';
import {CONSTRUCTION_STEERING_FACTOR,steerVehicleClearOfContact} from './imasora-construction-shared-field.mjs?v=120ey';

export const DUMP_WORK_SCOPE='imasora-shared-soil-dump-work-isolated-v1';
export const DUMP_WORK_FORMAT='imasora-shared-soil-dump-work-checkpoint-v1';
export const DUMP_UNLOAD_SECONDS=2.4;
const check=(ok,text)=>{if(!ok)throw Error('土を運ぶ：'+text);};
const finite=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;
const exact=(s,keys)=>check(s&&Object.getPrototypeOf(s)===Object.prototype&&Object.keys(s).sort().join('|')===[...keys].sort().join('|'),'保存の項目が不正です。');
const id=n=>typeof n==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(n);
const heading=n=>Math.atan2(Math.sin(n),Math.cos(n));
const identity=new WeakMap();
const local=(s,p)=>nativeDumpLocal(s,p);
const horizontalLocal=(s,p)=>{const dx=p[0]-s.dump.x,dz=p[2]-s.dump.z,c=Math.cos(s.dump.heading),sn=Math.sin(s.dump.heading);return[c*dx-sn*dz,p[1],sn*dx+c*dz];};
export function dumpBoxesOverlap(a,b){return boxesOverlap3D(a,b);}
function dumpContactVolume(frame,min,max,extra=[]){
 const x=(min[0]+max[0])/2,z=(min[2]+max[2])/2,r=Math.max(max[0]-x,max[2]-z)+.01;
 const deck=nativeDeckBoxes(frame,{vehicleY:nativeDumpPose(frame).groundPosition[1],x,z,r});
 const soil=shovelSoilContactCandidates(frame.soil,min[0],max[0],min[2],max[2],Math.max(.01,min[1]));
 const boxes=[...shovelMachines(frame),...deck,...soil.filter(b=>b.position[1]+b.size/2>.01),...extra];
 return boxes.filter(b=>{const e=boxExtent(b);return e.every((r,i)=>b.position[i]+r>min[i]&&b.position[i]-r<max[i]);});
}
export function dumpRaisedBoxes(frame,angle){
 check(finite(angle,0,.8),'荷台の角度が不正です。');const c=Math.cos(angle),sn=Math.sin(angle),gate=Math.min(1.45,angle*2),gc=Math.cos(gate),gs=Math.sin(gate);
 return[nativeDumpBox(frame,[0,16+6*c+18*sn,-40-6*sn+18*c],[27,7*c+20*sn,7*sn+20*c]),nativeDumpBox(frame,[0,16+12*c-6*gc,-40-12*sn-6*gs],[26,6*gc+.7*gs,6*gs+.7*gc])];
}
export function dumpRaiseClear(frame,extra=[]){
 const SITE=transportArea(frame),path=[];for(let k=0;k<=16;k++)path.push(...dumpRaisedBoxes(frame,.8*k/16));
 const extents=path.map(boxExtent),min=[0,1,2].map(i=>Math.min(...path.map((b,j)=>b.position[i]-extents[j][i]))),max=[0,1,2].map(i=>Math.max(...path.map((b,j)=>b.position[i]+extents[j][i])));
 const blocks=dumpContactVolume(frame,min,max,extra);
 return path.every((box,i)=>box.position[0]-extents[i][0]>=SITE.minX+1&&box.position[0]+extents[i][0]<=SITE.maxX-1&&box.position[2]-extents[i][2]>=SITE.minZ+1&&box.position[2]+extents[i][2]<=SITE.maxZ-1&&!blocks.some(b=>dumpBoxesOverlap(box,b)));
}
export function dumpPositionSafe(frame,{preciseArm=false,legacySupport=false}={}){
 const SITE=transportArea(frame),body=shovelDumpBody(frame),extent=boxExtent(body),c=Math.abs(Math.cos(frame.dump.heading)),sn=Math.abs(Math.sin(frame.dump.heading));
 if(body.position[0]-extent[0]<SITE.minX+1||body.position[0]+extent[0]>SITE.maxX-1||body.position[2]-extent[2]<SITE.minZ+1||body.position[2]+extent[2]>SITE.maxZ-1)return false;
 if(frame.dump.x-(34*c+43*sn)<SITE.minX+1||frame.dump.x+34*c+43*sn>SITE.maxX-1||frame.dump.z-(34*sn+43*c)<SITE.minZ+1||frame.dump.z+34*sn+43*c>SITE.maxZ-1)return false;
 if(legacySupport){
  // Keep existing v1 checkpoints readable. New moves/plans use every tyre
  // cell; a historical stop can leave only without adding unsupported area.
  for(const [x,z]of[[-25.5,-31],[25.5,-31],[-25.5,18],[25.5,18]]){const p=[frame.dump.x+Math.cos(frame.dump.heading)*x+Math.sin(frame.dump.heading)*z,0,frame.dump.z-Math.sin(frame.dump.heading)*x+Math.cos(frame.dump.heading)*z];for(const [dx,dz]of[[0,0],[-2,0],[2,0],[0,-2],[0,2]])if(Math.abs(shovelGroundHeight(frame,p[0]+dx,p[2]+dz,0))>.05)return false;}
 }else{const support=nativeDumpSupport(frame);if(!support.driveReady)return false;}
 // The live-arm bridge validates the real shell and swept shafts separately.
 // Its bucket can be above the open bed; the legacy broad body box cannot
 // describe that opening. Ordinary dump driving keeps the conservative guard.
 // Use the existing immutable-soil column index only as a broad phase. The
 // tilted body's full projected envelope includes the cab and both corners;
 // intersecting cubes (including loose fragments) keep the same exact SAT.
 const nearby=shovelNearbySoil(frame.soil,body.position[0],body.position[2],Math.max(extent[0],extent[2])+.01).filter(b=>b.position[1]+b.size/2>.01);
 const blocks=[...(preciseArm?shovelMachines(frame).slice(0,2):shovelMachines(frame)),...nativeDeckBoxes(frame,{vehicleY:nativeDumpPose(frame).groundPosition[1],x:frame.dump.x,z:frame.dump.z,r:80}),...nearby];
 return !blocks.some(b=>Math.abs(b.position[0]-body.position[0])<100+(b.size??90)&&Math.abs(b.position[2]-body.position[2])<100+(b.size??90)&&dumpBoxesOverlap(body,b));
}
export const dumpDriverSeat=frame=>{const p=nativeDumpAnchorPoint(frame,-14,LOADER.floor,18);return{...frame.player,x:p[0],y:p[1],z:p[2],heading:frame.dump.heading};};
const seat=dumpDriverSeat;
export function createDumpWork(source){return validateDumpWork({format:DUMP_WORK_FORMAT,scope:DUMP_WORK_SCOPE,version:1,revision:0,frame:createShovelWork(source),mode:'foot',vehicleTravel:0,wheelTravel:0,unload:null});}
const next=(s,frame,extra={})=>({...s,revision:s.revision+1,frame,...extra});
const idle=s=>check(!s.frame.job&&!s.unload&&!s.frame.soil.pending,'土を動かしている間は、移動や乗り降りを待ってください。');
// Use the standing surface at the step, including the two-unit soil layers.
export function dumpDoorFooting(frame,side){
 const [x,stepY,z]=nativeDumpAnchorPoint(frame,side*52,0,18);
 const y=shovelGroundHeight(frame,x,z,stepY);
 if(!Number.isFinite(y)||Math.abs(y-stepY)>2.01||!shovelStanding(frame,{x,y,z}))return null;
 return [x,y,z];
}
export function dumpBoardTarget(s){
 if(s.mode!=='foot'||s.frame.job||s.unload||s.frame.soil.pending)return null;
 const f=s.frame,p=f.player;
 for(const side of [-1,1]){
  const target=dumpDoorFooting(f,side);
  if(!target||Math.hypot(p.x-target[0],p.z-target[2])>10||!shovelStanding(f,p))continue;
  const difference=Math.abs(p.y-target[1]);
  if(difference<.05)return {side,target};
  // The door and the player can stand at slightly different heights on the
  // same slope. Confirm the short path across it before letting them board.
  if(f.decks&&difference<=2.01&&[.25,.5,.75].every(t=>{
   const x=p.x+(target[0]-p.x)*t,z=p.z+(target[2]-p.z)*t;
   const expected=p.y+(target[1]-p.y)*t,y=shovelGroundHeight(f,x,z,expected);
   return Math.abs(y-expected)<.5&&shovelStanding(f,{x,y,z});
  }))return {side,target};
 }
 return null;
}
export function boardDumpWork(s){idle(s);check(dumpBoardTarget(s),'運転席の横のドアへ近づいてください。');return next(s,{...s.frame,revision:s.frame.revision+1,player:seat(s.frame)},{mode:'driving'});}
export function leaveDumpWork(s){idle(s);check(s.mode==='driving','車に乗っていません。');
 for(const side of[-1,1]){const p=dumpDoorFooting(s.frame,side);if(!p)continue;const player={...s.frame.player,x:p[0],y:p[1],z:p[2]};if(shovelStanding(s.frame,player))return next(s,{...s.frame,revision:s.frame.revision+1,player},{mode:'foot'});}
 throw Error('土を運ぶ：ドアの横がふさがっています。空いた場所へ動かしてから降りてください。');
}
export function walkDumpWork(s,x,z,dt,opts){idle(s);check(s.mode==='foot','車に乗っている間は走行操作を使ってください。');const frame=walkShovelWork(s.frame,x,z,dt,opts);return frame===s.frame?s:next(s,frame);}
export function turnDumpWalker(s,h){idle(s);check(s.mode==='foot','人物の向きは降りてから変えてください。');const frame=turnShovelWork(s.frame,h);return frame===s.frame?s:next(s,frame);}
export function driveDumpWork(s,throttle,steer,dt,{fast=false,contactTurn=false,canMove=()=>true}={}){
 idle(s);check(s.mode==='driving','ドアの前で車に乗ってください。');check(finite(throttle,-1,1)&&finite(steer,-1,1)&&finite(dt,Number.EPSILON,.05),'走行の入力が不正です。');if(!throttle)return s;
 const steering=steer*(s.frame.soil.schema===3?CONSTRUCTION_STEERING_FACTOR:1);
 const slope=nativeDumpSupport(s.frame),up=throttle*Math.tan(slope.pitch??0),load=s.frame.soil.containers.dump.amount/SOIL_CAPACITY.dump,grade=up>0?Math.max(.45,1-up*(1.2+load)):up<0?Math.max(.55,1+up*(1.2+load)):1,speed=(throttle>0?150:88)*(1-load*.3)*driveFactor({fast});
 const nominal=throttle*speed*dt,travelFactor=Math.min(grade,ascentTravelFactor(1,Math.sign(nominal)*Math.tan(slope.pitch??0)),quarryAscentFactor(nativeDumpHeightReader(s.frame),s.frame.dump,nominal));
 const length=nominal*travelFactor,n=Math.max(1,Math.ceil(Math.abs(length)/.5));let frame=s.frame,moved=0;
 const checked=dump=>{
  let candidate={...frame,dump};
  if(frame.decks){const support=nativeDumpSupport(candidate);if(!support.driveReady)return null;candidate={...candidate,dump:{...dump,groundY:support.y}};}
  const climb=Math.abs(nativeDumpPose(candidate).groundPosition[1]-nativeDumpPose(frame).groundPosition[1]);
  if(climb>(frame.decks&&nativeDumpSupport(candidate).natural?4.01:2.01))return null;
  if(!dumpPositionSafe(candidate)&&!(dumpPositionSafe(frame,{legacySupport:true})&&dumpPositionSafe(candidate,{legacySupport:true})&&nativeDumpRecoveryStep(frame,candidate)))return null;
  candidate={...candidate,player:seat(candidate)};
  return canMove({...s,frame:candidate})?candidate:null;
 };
 for(let i=0;i<n;i++){
  const d=frame.dump,h=heading(d.heading-steering*length/n/65),candidate=contactTurn?null:checked({...d,x:d.x+Math.sin(h)*length/n,z:d.z+Math.cos(h)*length/n,heading:h});
  if(!candidate){
   // Back away along the chassis axis if the steering lock is still against
   // the bank. The same supports and the same swept hull check apply.
   if(throttle<0&&steering){
    const reverse=checked({...d,x:d.x+Math.sin(d.heading)*length/n,z:d.z+Math.cos(d.heading)*length/n});
    if(reverse){moved+=Math.abs(length/n);frame=reverse;continue;}
   }
   const turned=steerVehicleClearOfContact(d,{throttle,steer:steering,dt,halfWidth:35,halfLength:61,clear:p=>!!checked({...p,heading:heading(p.heading)})});
   if(turned)frame=checked({...turned,heading:heading(turned.heading)})??frame;
   break;
  }
  moved+=Math.abs(length/n);frame=candidate;
 }
 return frame!==s.frame?next(s,{...frame,revision:s.frame.revision+1},{vehicleTravel:s.vehicleTravel+moved,wheelTravel:s.wheelTravel+Math.sign(throttle)*moved}):s;
}
export function startDumpHandWork(s,kind,operationId,point=null){idle(s);check(s.mode==='foot','手作業は車を降りて行います。');return next(s,startShovelWork(s.frame,kind,operationId,point));}
export const progressDumpHandWork=(s,dt)=>next(s,progressShovelWork(s.frame,dt));
export const finishDumpHandWork=s=>next(s,finishShovelWork(s.frame));
export const returnDumpHandWork=s=>next(s,returnShovelWork(s.frame));

// Empty the full bed with one action, using bounded atomic batches. All planned
// voxels have support and clear volume before any soil leaves the bed.
const unloadBlocked='荷台の後ろに土を置けません。後ろに何もない平らな場所に停めてください。';
function flatUnloadCell(heightAt,x,z,reference,height){
 return [[-.99,-.99],[-.99,.99],[.99,-.99],[.99,.99]].every(([dx,dz])=>
  Math.abs(heightAt(x+dx,z+dz,reference)-height)<=1e-8);
}
export function inspectDumpUnload(s){
 if(s.mode!=='driving'||s.frame.job||s.unload||s.frame.soil.pending)return {problem:unloadBlocked};
 if(!s.frame.soil.containers.dump.amount)return {problem:'ダンプの荷台に土がありません。'};
 if(!dumpPositionSafe(s.frame)||!nativeDumpTerrainUnloadReady(s.frame))return {problem:unloadBlocked};
 const support=nativeDumpSupport(s.frame);
 if(Math.abs(support.pitch)>8*Math.PI/180||Math.abs(support.roll)>6*Math.PI/180)return {problem:unloadBlocked};
 if(!dumpRaiseClear(s.frame))return {problem:'荷台を上げると物に当たります。上と後ろが空いた場所に停めてください。'};
 const frame=s.frame,area=transportArea(frame),centre=shovelDumpPoint(frame,0,0,-62),columns=[];
 const heightAt=nativeDumpHeightReader(frame),reference=frame.dump.groundY??0;
 let unsupportedHeight=false,unevenLanding=false;
 for(let x=Math.floor((centre[0]-40)/2);x<=Math.ceil((centre[0]+40)/2);x++)for(let z=Math.floor((centre[2]-40)/2);z<=Math.ceil((centre[2]+40)/2);z++){
  const p=[x*2+1,0,z*2+1],l=horizontalLocal(frame,p);if(Math.abs(l[0])>23||l[2]<-76||l[2]>-48||(frame.version===2?(p[0]<area.minX+24||p[0]>area.maxX-24||p[2]<area.minZ+34||p[2]>area.maxZ-34):(Math.abs(p[0])>296||Math.abs(p[2])>216)))continue;
  if(transportDigProtection(frame,p[0],p[2]))continue;
  const h=heightAt(p[0],p[2],reference);
  if(!Number.isFinite(h))continue;
  const y=soilPlacementRow(h,!!frame.decks);
  if(y===null||!Number.isInteger(y)){
   if(!flatUnloadCell(heightAt,p[0],p[2],reference,h)){unevenLanding=true;continue;}
   if(y===null){unsupportedHeight=true;continue;}
  }
  columns.push({x,z,l,y});
 }
 columns.sort((a,b)=>Math.abs(a.l[2]+62)-Math.abs(b.l[2]+62)||Math.abs(a.l[0])-Math.abs(b.l[0])||a.x-b.x||a.z-b.z);
 const positions=[],amount=frame.soil.containers.dump.amount;
 if(!columns.length){
  if(unsupportedHeight)return {problem:'この高さには土を置けません。土の保管庫か、別の平らな場所へ運んでください。'};
  if(unevenLanding)return {problem:'荷台の後ろが平らではありません。土の保管庫か、後ろが平らな場所で下ろしてください。'};
  return {problem:unloadBlocked};
 }
 const min=[Math.min(...columns.map(c=>c.x*2)),Math.min(...columns.map(c=>c.y*2)),Math.min(...columns.map(c=>c.z*2))],max=[Math.max(...columns.map(c=>c.x*2+2)),Math.max(...columns.map(c=>c.y*2+10)),Math.max(...columns.map(c=>c.z*2+2))];
 // The exact contacts below are unchanged. Unrelated native terrain cannot
 // touch this bounded drop volume and must not be scanned for every voxel.
 const blocked=dumpContactVolume(frame,min,max,[shovelDumpBody(frame)]);
 // At a cured slab, settle the load on the surface under the outlet
 // first. Sending grains sideways through the raised edge to ground
 // at the same distance would have no clear path down.
 const panels=frame.decks?.concrete??[],origin=frame.soil.field?.origin;
 const contains=(p,x,z,edge=0)=>Math.abs(x+origin[0]-p.x)+edge<=p.w/2&&Math.abs(z+origin[1]-p.z)+edge<=p.d/2;
 const landingPanel=panels.find(p=>contains(p,centre[0],centre[2])&&p.y+p.h/2<=reference+8);
 const groups=[columns];
 if(landingPanel){
  const height=landingPanel.y+landingPanel.h/2;
  const sameLevel=panels.filter(p=>Math.abs(p.y+p.h/2-height)<.01);
  const onSlab=c=>c.y*2>=height-.01&&sameLevel.some(p=>contains(p,c.x*2+1,c.z*2+1,1));
  groups.splice(0,1,columns.filter(onSlab),columns.filter(c=>!onSlab(c)));
 }
 for(const area of groups)for(let y=0;y<5&&positions.length<amount;y++)for(const c of area){
  if(positions.length===amount)break;
  const p=[c.x,c.y+y,c.z],box={position:p.map(n=>n*2+1),size:2};
  const limit=frame.decks?NATIVE_SOIL_MAX_ROW:127;
  if(p[1]< -16||p[1]>limit||!soilCanPlace(frame.soil,p,frame.soil.containers.dump.materialId)||blocked.some(b=>dumpBoxesOverlap(box,b)))return {problem:unloadBlocked};
  positions.push(p);
 }
 if(positions.length!==amount)return {problem:unloadBlocked};
 return {plan:{positions,amount,materialId:frame.soil.containers.dump.materialId}};
}
export const dumpUnloadPlan=s=>inspectDumpUnload(s).plan??null;
const batchId=j=>j.id+'_'+Math.floor(j.done/SOIL_LIMITS.transfer);
function reserve(frame,j){const tid=batchId(j),storage=j.destination==='storage',positions=storage?[]:j.positions.slice(j.done,j.done+SOIL_LIMITS.transfer);return soilTransportCommand(frame.soil,{type:'reserve',id:tid+'_reserve',expectedRevision:frame.soil.revision,transferId:tid,from:'dump',to:storage?'storage':'terrain',materialId:j.materialId,amount:storage?Math.min(SOIL_LIMITS.transfer,j.total-j.done):positions.length,positions});}
// The rendered stream and its swept contact test share these coordinates.
// Each 2-unit soil particle stays above the bin bottom and inside its real rims.
export function dumpStorageFlowPoint(frame,target,index,u){
 const start=shovelDumpPoint(frame,0,17,-42),dest=[target[0]+(index%6-2.5)*4,target[1],target[2]+(Math.floor(index/6)-1.5)*3];
 return start.map((v,k)=>v+(dest[k]-v)*u+(k===1?Math.sin(Math.PI*u)*4:0));
}
const DROP_ARC_HEIGHT=4;
export function groundDumpFlowPoint(outlet,voxel,u){
 return outlet.map((start,i)=>start+(voxel[i]*2+1-start)*u+(i===1?DROP_ARC_HEIGHT*Math.sin(Math.PI*u):0));
}

// Match the rendered two-unit grains. The sine arc stays above each
// chord and within this bound, so a thin obstacle cannot be skipped
// between successive positions. Subdivide only close approaches.
export function groundDumpFlowClear(frame,positions,solids){
 if(!solids.length)return true;
 const outlet=shovelDumpPoint(frame,0,17,-42);
 const minimum=[...outlet],maximum=[...outlet];
 for(const q of positions)for(let i=0;i<3;i++){
  const end=q[i]*2+1;minimum[i]=Math.min(minimum[i],end);maximum[i]=Math.max(maximum[i],end);
 }
 maximum[1]+=DROP_ARC_HEIGHT;
 const envelope=(lo,hi)=>({position:lo.map((n,i)=>(n+hi[i])/2),half:lo.map((n,i)=>(hi[i]-n)/2+1)});
 const bounds=envelope(minimum,maximum);
 const near=solids.filter(solid=>boxesOverlap3D(bounds,solid));
 if(!near.length)return true;
 const arcBound=DROP_ARC_HEIGHT*Math.PI**2/8;
 function blocked(q,solid,lo,hi,a,b){
  const min=a.map((n,i)=>Math.min(n,b[i])),max=a.map((n,i)=>Math.max(n,b[i]));
  max[1]+=arcBound*(hi-lo)**2;
  if(!boxesOverlap3D(envelope(min,max),solid))return false;
  const middle=(lo+hi)/2,point=groundDumpFlowPoint(outlet,q,middle);
  if(boxesOverlap3D({position:point,size:2},solid))return true;
  // At this point the envelope overestimates the world-space path
  // by less than the contact tolerance of a soil box.
  if(hi-lo<=1/8192)return true;
  return blocked(q,solid,lo,middle,a,point)||blocked(q,solid,middle,hi,point,b);
 }
 return !positions.some(q=>near.some(solid=>blocked(q,solid,0,1,outlet,q.map(n=>n*2+1))));
}

const storageContacts=new WeakMap();
export function dumpStorageContact(frame){
 const bin=nativeStorageBin(frame);
 // The rear outlet cannot reach a distant bin, even with the chassis pitched.
 if(Math.hypot(bin.x-frame.dump.x,bin.z-frame.dump.z)>77+Math.hypot(bin.width/2,bin.depth/2))return null;
 const key=canonical([frame.dump,frame.machineArm,frame.machineVehicle??null,frame.decks??null]),cached=storageContacts.get(frame.soil);if(cached?.key===key)return cached.target;
 let target=null;
 const landing=shovelDumpPoint(frame,0,0,-70);landing[1]=5.2;
 if(Math.abs(landing[0]-bin.x)<=bin.width/2-13&&Math.abs(landing[2]-bin.z)<=bin.depth/2-8&&dumpPositionSafe(frame)&&dumpRaiseClear(frame)){
  const start=shovelDumpPoint(frame,0,17,-42),min=[Math.min(start[0],landing[0]-10)-1,landing[1]-1,Math.min(start[2],landing[2]-4.5)-1],max=[Math.max(start[0],landing[0]+10)+1,Math.max(start[1],landing[1])+4,Math.max(start[2],landing[2]+4.5)+1];
  // Flow starts only after the tailgate opens. Its raised positions below
  // replace the closed gate; the bin walls and the rest of the truck stay.
  const blocks=shovelStorageObstacles(frame,{dumpGateOpen:true}).filter(b=>{const ext=boxExtent(b);return ext.every((r,i)=>b.position[i]+r>=min[i]&&b.position[i]-r<=max[i]);});
  const gates=[.8*Math.sin(.8*Math.PI/2),.78,.8].map(a=>dumpRaisedBoxes(frame,a)[1]);
  let safe=true;
  for(let i=0;i<24&&safe;i++)for(let k=0;k<=128;k++){
   const u=k/128,bit={position:dumpStorageFlowPoint(frame,landing,i,u),size:2};
   if(blocks.some(b=>dumpBoxesOverlap(bit,b))||gates.some(gate=>dumpBoxesOverlap(bit,gate))){safe=false;break;}
  }
  if(safe)target=Object.freeze(landing);
 }
 storageContacts.set(frame.soil,{key,target});return target;
}
export function dumpStoragePlan(s){
 if(s.mode!=='driving'||s.frame.job||s.unload||s.frame.soil.pending)return null;
 const cargo=s.frame.soil.containers.dump,stored=s.frame.soil.containers.storage,amount=Math.min(cargo.amount,SOIL_CAPACITY.storage-stored.amount);
 if(amount<=0||stored.amount&&stored.materialId!==cargo.materialId)return null;const target=dumpStorageContact(s.frame);
 return target?{amount,materialId:cargo.materialId,target,retained:cargo.amount-amount}:null;
}
export function startDumpStorage(s,operationId){
 idle(s);check(id(operationId),'操作番号が不正です。');const plan=dumpStoragePlan(s);check(plan,'荷台の後ろを保管箱へ向けて停めてください。土と箱の空き、荷台の通り道を確認します。');
 check(s.frame.soil.journal.length+Math.ceil(plan.amount/SOIL_LIMITS.transfer)*3<=SOIL_LIMITS.history,'作業の記録が上限です。積荷を保持して止めます。');
 const unload={id:operationId,total:plan.amount,done:0,elapsed:0,returning:false,positions:[],materialId:plan.materialId,destination:'storage',target:plan.target,retained:plan.retained};
 return next(s,{...s.frame,revision:s.frame.revision+1,soil:reserve(s.frame,unload)},{unload});
}
export function startDumpUnload(s,operationId){
 idle(s);check(id(operationId),'操作番号が不正です。');const {plan,problem}=inspectDumpUnload(s);check(plan,problem);
 check(s.frame.soil.journal.length+Math.ceil(plan.amount/SOIL_LIMITS.transfer)*3<=SOIL_LIMITS.history,'作業の記録が上限です。積荷を保持して止めます。');
 const unload={id:operationId,total:plan.amount,done:0,elapsed:0,returning:false,positions:plan.positions,materialId:plan.materialId};return next(s,{...s.frame,revision:s.frame.revision+1,soil:reserve(s.frame,unload)},{unload});
}
export function progressDumpUnload(s,dt){check(s.unload&&finite(dt,0,.05),'荷下ろしの時間が不正です。');const j=s.unload,elapsed=j.returning?Math.max(0,j.elapsed-dt):Math.min(DUMP_UNLOAD_SECONDS,j.elapsed+dt);return next(s,s.frame,{unload:{...j,elapsed}});}
export const dumpUnloadReady=s=>!!s.unload&&(s.unload.returning?s.unload.elapsed===0:s.unload.elapsed===DUMP_UNLOAD_SECONDS);
export function cancelDumpUnload(s){check(s.unload,'荷下ろし中ではありません。');return next(s,s.frame,{unload:{...s.unload,returning:true}});}
export function finishDumpUnload(s){
 check(dumpUnloadReady(s),'荷台が戻るまでお待ちください。');const j=s.unload,tid=batchId(j);let soil=s.frame.soil;
 const command=type=>soil=soilTransportCommand(soil,{type,id:tid+'_'+type,expectedRevision:soil.revision,transferId:tid});
 if(j.returning){command('cancel');return next(s,{...s.frame,revision:s.frame.revision+1,soil},{unload:null});}
 const amount=soil.pending.amount;
 if(j.destination==='storage'){
  soil=soilTransportCommands(soil,[
   {type:'release',id:tid+'_release',expectedRevision:soil.revision,transferId:tid},
   {type:'complete',id:tid+'_complete',expectedRevision:soil.revision+1,transferId:tid},
  ]);
 }else{command('release');command('complete');}
 const done=j.done+amount;
 const unload=done===j.total?null:{...j,done,elapsed:0};if(unload)soil=reserve({...s.frame,soil},unload);
 return next(s,{...s.frame,revision:s.frame.revision+1,soil},{unload});
}
export function dumpUnloadVisual(s){const j=s.unload;if(!j)return{bed:0,cargo:s.frame.soil.containers.dump.amount,portion:0,progress:0};const u=j.elapsed/DUMP_UNLOAD_SECONDS,portion=Math.max(0,Math.min(1,(u-.2)/.6)),storage=j.destination==='storage',raised=storage&&j.done&&!j.returning?1:Math.sin(Math.min(1,u/.25)*Math.PI/2),last=!storage||j.done+s.frame.soil.pending.amount===j.total;return{bed:raised*.8*(last&&u>.85?(1-u)/.15:1),cargo:s.frame.soil.containers.dump.amount+s.frame.soil.pending.amount*(1-portion),portion,progress:(j.done+s.frame.soil.pending.amount*portion)/j.total};}
export function validateDumpWork(s,{liveArm=false,aboardExcavator=false,bucketTransfer=false,storageTransfer=false}={}){
 exact(s,['format','scope','version','revision','frame','mode','vehicleTravel','wheelTravel','unload']);check(s.format===DUMP_WORK_FORMAT&&s.scope===DUMP_WORK_SCOPE&&s.version===1,'通常保存や旧ダンプの練習データは読み込めません。');
 check(Number.isSafeInteger(s.revision)&&s.revision>=0&&s.revision<Number.MAX_SAFE_INTEGER-1000&&['foot','driving'].includes(s.mode)&&finite(s.vehicleTravel,0,1e12)&&finite(s.wheelTravel,-1e12,1e12)&&Math.abs(s.wheelTravel)<=s.vehicleTravel+1e-6,'車両の保存内容が不正です。');
 validateShovelWork(s.frame,{mobileDump:true,aboardDump:s.mode==='driving',unloading:!!s.unload,liveArm,aboardExcavator,bucketTransfer,storageTransfer});check(dumpPositionSafe(s.frame,{preciseArm:liveArm})||dumpPositionSafe(s.frame,{preciseArm:liveArm,legacySupport:true}),'車が障害物や支えのない地面へ重なっています。');
 if(s.mode==='driving'){const p=seat(s.frame);check(!s.frame.job&&['x','y','z','heading'].every(k=>Math.abs(p[k]-s.frame.player[k])<1e-8),'人物が運転席にいません。');}
 if(s.unload){
  const j=s.unload,p=s.frame.soil.pending,storage=j.destination==='storage';exact(j,['id','total','done','elapsed','returning','positions','materialId',...(storage?['destination','target','retained']:[])]);
  check(dumpRaiseClear(s.frame),'上げる荷台の通り道がふさがっています。');
  check(s.mode==='driving'&&!s.frame.job&&id(j.id)&&Number.isSafeInteger(j.total)&&j.total>0&&j.total<=SOIL_CAPACITY.dump&&Number.isSafeInteger(j.done)&&j.done>=0&&j.done<j.total&&j.done%SOIL_LIMITS.transfer===0&&finite(j.elapsed,0,DUMP_UNLOAD_SECONDS)&&typeof j.returning==='boolean'&&Array.isArray(j.positions)&&j.positions.length===(storage?0:j.total),'荷下ろしの途中状態が不正です。');
  const elevated=!!s.frame.decks,rowLimit=elevated?NATIVE_SOIL_MAX_ROW:127;
  check(j.positions.every(q=>Array.isArray(q)&&q.length===3&&Number.isSafeInteger(q[0])&&Number.isSafeInteger(q[2])&&typeof q[1]==='number'&&soilPlacementRow(q[1]*2,elevated)===q[1]&&q[1]>=-16&&q[1]<=rowLimit)&&new Set(j.positions.map(q=>q.join(','))).size===(storage?0:j.total),'盛土の座標が不正です。');
  check(p?.id===batchId(j)&&p.from==='dump'&&p.to===(storage?'storage':'terrain')&&p.phase==='reserved'&&p.materialId===j.materialId&&p.amount===Math.min(SOIL_LIMITS.transfer,j.total-j.done)&&canonical(p.positions)===canonical(j.positions.slice(j.done,j.done+p.amount)),'積荷と移送先の記録が一致しません。');
  if(storage){
   check(Array.isArray(j.target)&&j.target.length===3&&canonical(j.target)===canonical(dumpStorageContact(s.frame)),'保管箱への土の通り道が一致しません。');
   const stored=s.frame.soil.containers.storage.amount;check(Number.isSafeInteger(j.retained)&&j.retained>=0&&j.total+j.retained<=SOIL_CAPACITY.dump&&stored>=j.done&&j.total===Math.min(j.total+j.retained,SOIL_CAPACITY.storage-(stored-j.done)),'保管箱の空きと積荷の記録が一致しません。');
  }
  check(s.frame.soil.containers.dump.amount+p.amount===j.total-j.done+(storage?j.retained:0),'荷台の残量が一致しません。');
  const journal=s.frame.soil.journal,first=journal.findIndex(c=>c.type==='reserve'&&c.transferId===j.id+'_0');check(first>=0&&journal.length-first===j.done/SOIL_LIMITS.transfer*3+1,'荷下ろしの履歴数が不正です。');
  for(let k=0;k<=j.done/SOIL_LIMITS.transfer;k++){
   const r=journal[first+k*3],tid=j.id+'_'+k,amount=Math.min(SOIL_LIMITS.transfer,j.total-k*SOIL_LIMITS.transfer);
   check(r.type==='reserve'&&r.id===tid+'_reserve'&&r.transferId===tid&&r.from==='dump'&&r.to===(storage?'storage':'terrain')&&r.materialId===j.materialId&&r.amount===amount&&canonical(r.positions)===canonical(j.positions.slice(k*SOIL_LIMITS.transfer,k*SOIL_LIMITS.transfer+amount)),'下ろした部分の履歴が一致しません。');
   if(k<j.done/SOIL_LIMITS.transfer)for(const [i,type]of[[1,'release'],[2,'complete']]){const c=journal[first+k*3+i];check(c.type===type&&c.id===tid+'_'+type&&c.transferId===tid,'荷下ろし完了の履歴が一致しません。');}
  }
  if(storage)return s;
  const remaining=j.positions.slice(j.done);
  const min=[0,1,2].map(i=>Math.min(...remaining.map(q=>q[i]*2)));
  const max=[0,1,2].map(i=>Math.max(...remaining.map(q=>q[i]*2+2)));
  // Keep every actual contact in the receiving volume. Distant parts of
  // the mountain cannot obstruct one of these remaining two-unit cubes.
  const blocked=dumpContactVolume(s.frame,min,max,[shovelDumpBody(s.frame)]);
  const heightAt=nativeDumpHeightReader(s.frame),supporting=new Set();
  for(let i=0;i<j.positions.length;i++){
   const q=j.positions[i],l=horizontalLocal(s.frame,q.map(n=>n*2+1)),box={position:q.map(n=>n*2+1),size:2};check(Math.abs(l[0])<=23.01&&l[2]>=-76.01&&l[2]<=-47.99,'荷台の後ろ以外へ土は下ろせません。');
   if(i<j.done)check(soilVoxel(s.frame.soil,q)===j.materialId,'下ろした土が見つかりません。');
   const below=[q[0],q[1]-1,q[2]],supportedByPlan=supporting.has(below.join(','));
   const floorAtCell=()=>{
    const [x,,z]=box.position,height=q[1]*2,reference=height-8;
    return Math.abs(heightAt(x,z,reference)-height)<.05&&
     (Number.isInteger(q[1])||flatUnloadCell(heightAt,x,z,reference,height));
   };
   if(i>=j.done){
    check(soilCanPlace(s.frame.soil,q,j.materialId)&&!blocked.some(b=>dumpBoxesOverlap(box,b)),'置く場所に別の土や機械があります。');
    if(!supportedByPlan)check(floorAtCell(),'盛土の足元に地面がありません。');
   }
   if(q[1]>-16&&!supportedByPlan)check(!!soilVoxel(s.frame.soil,below)||q[1]===0||s.frame.decks&&(i>=j.done||floorAtCell()),'盛土に支えがありません。');
   supporting.add(q.join(','));
  }
 }else check(!s.frame.soil.pending||!!s.frame.job||bucketTransfer||storageTransfer,'途中の土に作業がありません。');return s;
}
function soilIdentity(soil){let v=identity.get(soil);if(!v){v=canonical({site:soil.site,initial:soil.initial});identity.set(soil,v);}return v;}
export function validateDumpContinuation(a,b){validateDumpWork(a);validateDumpWork(b);check(soilIdentity(a.frame.soil)===soilIdentity(b.frame.soil),'別の現場へ切り替えられません。');check(b.frame.soil.journal.length>=a.frame.soil.journal.length&&a.frame.soil.journal.every((c,i)=>canonical(c)===canonical(b.frame.soil.journal[i])),'古い土の所有へ戻せません。');check(b.revision>=a.revision&&b.frame.revision>=a.frame.revision&&b.vehicleTravel>=a.vehicleTravel&&b.frame.player.travel>=a.frame.player.travel,'古い作業へ戻せません。');check(b.revision!==a.revision||canonical(a)===canonical(b),'同じ保存番号の内容が不正です。');return b;}
function checksum(t){let h=2166136261;for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),16777619);return(h>>>0).toString(16).padStart(8,'0');}
export function packDumpWork(s){validateDumpWork(s);return JSON.stringify({kind:DUMP_WORK_FORMAT,checksum:checksum(canonical(s)),state:s});}
export function unpackDumpWork(text){check(typeof text==='string'&&new TextEncoder().encode(text).length<=SOIL_LIMITS.bytes+98304,'保存が大きすぎます。');let p;try{p=JSON.parse(text);}catch{throw Error('土を運ぶ：保存を読み取れません。');}exact(p,['kind','checksum','state']);check(p.kind===DUMP_WORK_FORMAT&&p.checksum===checksum(canonical(p.state)),'保存の検査に失敗しました。');return validateDumpWork(p.state);}

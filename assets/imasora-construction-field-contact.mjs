import {polygon,polygonsOverlap} from './imasora-construction-loader-physics.js?v=120ov';
import {hasValidWorldFootprint} from './imasora-construction-world-yard-reservation.js?v=512';
import {vehicleGroundFrame,groundPoint,flatGroundWork} from './imasora-construction-vehicle-ground-frame.mjs?v=120ou';
import {actorPose,localToWorld,worldToLocal,transitionPoints} from './imasora-construction-loader-physics.js?v=120ov';
import {CRANE_ACCESS_STEP} from './imasora-construction-crane-ground.mjs?v=120ov';
import {sharedParkingLayouts} from './imasora-construction-shared-field.mjs?v=121cw';
import {boxesOverlap3D} from './imasora-construction-native-dump-pose.mjs?v=120pv';
const travelFrames=new WeakMap();
export function returnFieldVehicleToParking(record,id,origin,heightAt,solids=[],parkedVehicles){
 const w=record.work,key=w.loader?'loader':'rig',rig=w[key],field=rig.vehicle.field;
 const bay=sharedParkingLayouts().find(p=>p.corner===field?.corner)?.vehicles.find(v=>v.id===id);
 if(!bay||rig.mode!=='driving'||rig.transition)throw Error('共通駐車場と運転席を確認しよう。');
 if(record.delivery||w.task||w.air?.length||w.work||w.deployment||w.held||w.rotation||w.joining)
  throw Error('作業を終え、荷を下ろして支持脚をしまってから戻ろう。');
 const vehicle={...rig.vehicle,x:bay.x-field.origin[0],z:bay.z-field.origin[1],heading:bay.heading,speed:0,steering:0,groundY:0};
 const nextRig={...rig,vehicle,hit:''};
 nextRig.player={...rig.player,...actorPose(nextRig)};
 const work={...w,revision:w.revision+1,[key]:nextRig};
 const ground=fieldGroundPose(work,origin,heightAt);
 if(!flatGroundWork(ground)||Math.abs(ground.position[1])>.05)throw Error('駐車枠の地面が平らではありません。');
 const body={position:groundPoint(ground,0,30,0),half:[42,30,50],axes:ground.axes};
 const near=parkedVehicles?.(bay.x,bay.z,bay.x,bay.z)??[];
 const inWorld={...body,position:[body.position[0]+origin.x,body.position[1],body.position[2]+origin.z]};
 if(near.some(c=>boxesOverlap3D(c.contactBox,inWorld))||solids.some(o=>o.y+o.h>.05&&boxesOverlap3D(body,{position:[o.x,o.y+o.h/2,o.z],half:[o.w/2,o.h/2,o.d/2],heading:o.angle??0})))
  throw Error('駐車枠が別の車や物でふさがっています。');
 return {...record,revision:record.revision+1,work};
}
export function fieldGroundPose(work,origin,heightAt){const v=(work.loader??work.rig).vehicle;if(origin.x===0&&origin.z===0&&typeof heightAt?.groundFrame==='function')return heightAt.groundFrame(v);const local=typeof heightAt==='function'?(x,z,reference)=>heightAt(origin.x+x,origin.z+z,reference):()=>0;
 if(heightAt?.quarryHeight)local.quarryHeight=(x,z)=>heightAt.quarryHeight(origin.x+x,origin.z+z);
 return vehicleGroundFrame(v,local);}
export function fieldActorPose(rig,origin,heightAt,frame=null){
 const p=actorPose(rig);if(typeof heightAt!=='function')return p;
 if(rig.mode==='foot')return{...p,y:p.y+(heightAt(origin.x+p.x,origin.z+p.z)??0)};
 const g=frame??fieldGroundPose({rig},origin,heightAt),q=worldToLocal(rig.vehicle,p.x,p.z),position=groundPoint(g,q.x,p.y,q.z);
 return{...p,x:position[0],y:position[1],z:position[2]};
}
export function fieldWorkGroundProblem(work,origin,heightAt){try{return flatGroundWork(fieldGroundPose(work,origin,heightAt))?'':'作業するときは、平らな地面に車を停めよう。';}catch(e){return e.message;}}
export function fieldGroundBounds(g,half=[44,22,45]){const p=groundPoint(g,0,half[1],0),e=[0,1,2].map(i=>g.axes.reduce((n,a,k)=>n+Math.abs(a[i])*half[k],0));return{x:p[0],z:p[2],width:e[0]*2,depth:e[2]*2,minY:p[1]-e[1],maxY:p[1]+e[1]};}
export function fieldWorkOverlaps(origin,position,size,boxes){if(!hasValidWorldFootprint(position,size))return true;const target=polygon({x:position[0]-origin.x,z:position[2]-origin.z,heading:0},size[0],size[2]);return boxes.some(b=>polygonsOverlap(target,polygon({x:b.x,z:b.z,heading:b.angle??b.heading??0},b.width??b.w,b.depth??b.d)));}
// Authored solids, buildings and other vehicles, already in world coordinates.
// This adapter intentionally does not turn a work origin into a reserved yard.
export function fieldStaticVolumes(origin,colliders,excludePrefix){return colliders.filter(c=>!(c.id??'').startsWith(excludePrefix)&&[c.x,c.z,c.rotation??0,c.localHalfX??c.halfX,c.localHalfZ??c.halfZ].every(Number.isFinite)).map(c=>({id:c.id,name:c.id||'建物',supportSurface:/reel-.*(?:floor|ramp-.*-deck-)/.test(c.id??''),x:c.x-origin.x,z:c.z-origin.z,y:c.minY??0,w:2*(c.localHalfX??c.halfX),d:2*(c.localHalfZ??c.halfZ),h:(c.maxY??c.obstacleHeight??100)-(c.minY??0),angle:c.rotation??0})).filter(b=>b.h>0);}
// Test the ground and the actual vehicle hulls along the whole movement.
const slopeProblem='ここは急な坂や穴があるよ。ゆるやかな道を通ろう。';
const parkedVehicleProblem='車がいるよ。通れるほうへ進もう。';
const craneStepProblem='乗降ステップが物に当たるよ。少し離れて進もう。';
const WATER_TRUCK_TRAVEL={center:[0,29,-1],half:[34,27,46]};
const STANDARD_TRAVEL={center:[0,24,0],half:[34,22,43]};
const sweptHullRadius=Math.max(...[WATER_TRUCK_TRAVEL,STANDARD_TRAVEL].map(({center,half})=>Math.hypot(...center)+Math.hypot(...half)))+.01;
function travelBody(ground,{center,half}){return {position:groundPoint(ground,...center),half:[...half],axes:ground.axes};}
export function waterTruckTravelBody(ground){return travelBody(ground,WATER_TRUCK_TRAVEL);}
export function fieldVehicleTravelBody(ground){return travelBody(ground,STANDARD_TRAVEL);}
function craneTravelSteps(vehicle,baseY){
 const step=CRANE_ACCESS_STEP;
 return [-1,1].map(side=>{
  const point=localToWorld(vehicle,side*step.sideOffset,step.z);
  return {position:[point.x,baseY+step.h/2,point.z],half:[step.w/2,step.h/2,step.d/2],heading:vehicle.heading};
 });
}
export function fieldGroundTravelProblem(before,next,origin,heightAt,solids=[],{parkedVehicles,worldOrigin=origin}={}){
 if(typeof heightAt!=='function')return '';
 const a=before.loader??before.rig,b=next.loader??next.rig;
 const vehicleMoved=Math.hypot(b.vehicle.x-a.vehicle.x,b.vehicle.z-a.vehicle.z)>1e-6||Math.abs(b.vehicle.heading-a.vehicle.heading)>1e-6||Math.abs((b.vehicle.steering??0)-(a.vehicle.steering??0))>1e-6;
 const pedestrianMoved=a.mode==='foot'&&b.mode==='foot'&&Math.hypot(a.player.x-b.player.x,a.player.z-b.player.z)>1e-6;
 if(!vehicleMoved&&!pedestrianMoved)return '';
 const start=vehicleMoved?a.vehicle:a.player,end=vehicleMoved?b.vehicle:b.player;
 const parked=parkedVehicles?.(worldOrigin.x+start.x,worldOrigin.z+start.z,worldOrigin.x+end.x,worldOrigin.z+end.z)??[];
 const hitsParked=body=>{if(!parked.length)return false;const vehicle={
  ...body,position:[worldOrigin.x+body.position[0],body.position[1],worldOrigin.z+body.position[2]]
 };return parked.some(c=>boxesOverlap3D(c.contactBox,vehicle));};
 if(vehicleMoved){
  const delta=Math.atan2(Math.sin(b.vehicle.heading-a.vehicle.heading),Math.cos(b.vehicle.heading-a.vehicle.heading));
  const steps=Math.max(1,Math.ceil(Math.hypot(b.vehicle.x-a.vehicle.x,b.vehicle.z-a.vehicle.z)),Math.ceil(Math.abs(delta)/.01));
  // Inclined chassis and hull stay inside these horizontal swept bounds.
  // Include the full radial extent of rotated solids before the actual 3D checks.
  const minX=Math.min(start.x,end.x)-sweptHullRadius,maxX=Math.max(start.x,end.x)+sweptHullRadius;
  const minZ=Math.min(start.z,end.z)-sweptHullRadius,maxZ=Math.max(start.z,end.z)+sweptHullRadius;
  const nearSolids=solids.filter(o=>{
   const radius=Math.hypot(o.w,o.d)/2;
   return o.x+radius>=minX&&o.x-radius<=maxX&&o.z+radius>=minZ&&o.z-radius<=maxZ;
  });
  let support=a.vehicle.groundY,lastFrame;
  try{support??=fieldGroundPose(before,origin,heightAt).position[1];}catch{return slopeProblem;}
  for(let i=1;i<=steps;i++){
   const t=i/steps,v={field:b.vehicle.field,x:a.vehicle.x+(b.vehicle.x-a.vehicle.x)*t,z:a.vehicle.z+(b.vehicle.z-a.vehicle.z)*t,heading:a.vehicle.heading+delta*t,groundY:support};
   v.steering=(a.vehicle.steering??0)+((b.vehicle.steering??0)-(a.vehicle.steering??0))*t;
   try{
    const g=fieldGroundPose({rig:{vehicle:v}},origin,heightAt);
    const body=b.vehicle.waterTruck?waterTruckTravelBody(g):fieldVehicleTravelBody(g);
    const heightChange=g.position[1]-support;
    if(g.quarryDescent&&g.slope>Math.tan(8*Math.PI/180)&&heightAt(origin.x+v.x,origin.z+v.z)>heightAt(origin.x+a.vehicle.x,origin.z+a.vehicle.z)+.05)return slopeProblem;
    const downhillRim=Math.abs(heightChange)>2.1&&heightAt.quarryHeight&&
     Math.abs(heightAt.quarryHeight(origin.x+v.x,origin.z+v.z)-heightAt(origin.x+v.x,origin.z+v.z))<.05&&
     heightAt(origin.x+v.x,origin.z+v.z)<=heightAt(origin.x+a.vehicle.x,origin.z+a.vehicle.z)+.05;
    if(Math.abs(heightChange)>2.1&&!downhillRim)return slopeProblem;
    // The loader bucket extends past its chassis. Keep the full loader
    // envelope used by the save check when approaching the excavator or dump.
    const nativeBody=parked.length&&before.loader&&!b.vehicle.waterTruck
     ?{position:groundPoint(g,0,38,0),half:[44,38,65],axes:g.axes}:body;
    if(parked.length&&hitsParked(nativeBody))return parkedVehicleProblem;
    if(nearSolids.some(o=>o.y+o.h>g.position[1]+.15&&boxesOverlap3D(body,{position:[o.x,o.y+o.h/2,o.z],half:[o.w/2,o.h/2,o.d/2],heading:o.angle??0})))return slopeProblem;
    // The crane model retracts both boarding steps in driving mode.
    if(before.rig&&!before.loader&&b.mode!=='driving'&&(nearSolids.length||parked.length)){
     const steps=craneTravelSteps(v,g.position[1]);
     if(steps.some(hitsParked))return parkedVehicleProblem;
     for(const solid of nearSolids){
      // At a continuous floor-to-ramp seam, fitted tyres can lower the
      // chassis a fraction before the side step leaves the flat floor.
      const rampDeck=solid.kind==='ramp-tread'||solid.supportSurface&&solid.id?.includes('-deck-');
      const floor=solid.supportSurface||solid.kind==='floor';
      const allowance=rampDeck?8:floor?.15:.02;
      if(solid.y+solid.h<=g.position[1]+allowance)continue;
      const box={position:[solid.x,solid.y+solid.h/2,solid.z],
       half:[solid.w/2,solid.h/2,solid.d/2],heading:solid.angle??0};
      if(steps.some(step=>boxesOverlap3D(step,box)))return craneStepProblem;
     }
    }
    support=g.position[1];lastFrame=g;
   }catch{return slopeProblem;}
  }
  if(lastFrame)travelFrames.set(next,{heightAt,x:origin.x,z:origin.z,vehicle:JSON.stringify(b.vehicle),frame:lastFrame});
 }
 if(pedestrianMoved){
  const p=b.player,base=heightAt(origin.x+a.player.x,origin.z+a.player.z);
  for(const [dx,dz] of [[0,0],[-14,0],[14,0],[0,-14],[0,14]]){
   const h=heightAt(origin.x+p.x+dx,origin.z+p.z+dz);
   if(!Number.isFinite(h)||!Number.isFinite(base))return slopeProblem;
   if(Math.abs(h-base)>3.1){
    const natural=heightAt.quarryHeight?.(origin.x+p.x+dx,origin.z+p.z+dz);
    if(!(Math.abs(natural-h)<.05)||heightAt(origin.x+p.x,origin.z+p.z)>base+.05)return slopeProblem;
   }
  }
  const h=heightAt(origin.x+p.x,origin.z+p.z),body={position:[p.x,h+p.y+14,p.z],half:[14,14,14],heading:0};
  if(hitsParked(body))return parkedVehicleProblem;
  if(solids.some(o=>o.y+o.h>h+.1&&boxesOverlap3D(body,{position:[o.x,o.y+o.h/2,o.z],half:[o.w/2,o.h/2,o.d/2],heading:o.angle??0})))return slopeProblem;
 }
 return '';
}
export function fieldGroundTravelAllowed(...args){
 return !fieldGroundTravelProblem(...args);
}

export function fieldRememberGround(work,origin,heightAt,before=null){const key=work.loader?'loader':'rig',rig=work[key];if(!rig?.vehicle.field||typeof heightAt!=='function')return work;const prior=(before?.loader??before?.rig)?.vehicle;if(prior&&Number.isFinite(prior.groundY)&&['x','z','heading','steering','groundY'].every(k=>prior[k]===rig.vehicle[k]))return work;const proof=travelFrames.get(work),g=proof?.heightAt===heightAt&&proof.x===origin.x&&proof.z===origin.z&&proof.vehicle===JSON.stringify(rig.vehicle)?proof.frame:fieldGroundPose(work,origin,heightAt),groundY=g.position[1];if(groundY===rig.vehicle.groundY)return work;return{...work,[key]:{...rig,vehicle:{...rig.vehicle,groundY}}};}

// A narrow driving bridge is not automatically a safe place to disembark.
// Check the actual chosen side, including the monster's whole footing.
export function fieldExitSafe(work,origin,heightAt,side){
 const rig=work.loader??work.rig,v=rig?.vehicle;
 if(!v?.field||typeof heightAt!=='function')return true;
 if(![-1,1].includes(side))return false;
 try{const end=transitionPoints(v,side,false).at(-1),local=worldToLocal(v,end.x,end.z),g=fieldGroundPose(work,origin,heightAt),p=groundPoint(g,local.x,0,local.z);
  return[[0,0],[-14,0],[14,0],[0,-14],[0,14]].every(([dx,dz])=>{const h=heightAt(origin.x+p[0]+dx,origin.z+p[2]+dz,v.groundY??g.position[1]);return Number.isFinite(h)&&Math.abs(h-p[1])<=3.1;});
 }catch{return false;}
}

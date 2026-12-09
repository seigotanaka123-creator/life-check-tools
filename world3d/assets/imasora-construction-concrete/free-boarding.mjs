import {atDriverDoor} from '../imasora-construction-boarding.js';
import {vehiclePoint,walkingBlocked} from './free-contact.mjs?v=120pv';
import * as T from '../three.module.min.js';
import {vehicleGroundPose} from './free-vehicle-ground.mjs?v=120ov';
import {walkingGroundAt,walkingGroundSegment,WALK_GROUND_MESSAGE} from './free-walking-ground.mjs?v=120pv';
const sides=[-1,1];
const sideAt=(v,p)=>(p.x-v.x)*Math.cos(v.heading)-(p.z-v.z)*Math.sin(v.heading)<0?-1:1;
function doorGeometry(f,v,heightAt,side){
 const ground=vehicleGroundPose(f,v,heightAt);
 const point=p=>{
  if(ground.slope<1e-12){const q=vehiclePoint(v,p);return{...q,y:(p.y??0)+ground.position.y};}
  const q=new T.Vector3(p.x,p.y??0,p.z).applyQuaternion(ground.rotation).add(ground.position);
  return {x:q.x,y:q.y,z:q.z};
 };
 const anchor=point({x:((v.legs?56:50)+ground.padX)*side,y:0,z:21});
 return {side,ground,anchor,point,steps:[point({x:side*42,y:10,z:21}),point({x:side*34,y:19,z:21}),point({x:-15,y:19,z:21})]};
}
function* doorLandings(f,v,base,read,preferred=null){
 const {anchor,side,ground}=base,heightAt=(x,z)=>read(x,z,ground.position.y);
 if(!Number.isFinite(heightAt(f.location.x+anchor.x,f.location.z+anchor.z)))return;
 const points=[anchor];
 if(preferred&&atDriverDoor({...preferred,y:anchor.y},anchor,v.heading))points.push(preferred);
 for(const [x,z] of [[2,0],[-2,0],[0,4],[0,-4],[2,4],[2,-4],[-2,4],[-2,-4],[7.75*side,0],[7.75*side,8],[7.75*side,-8]])
  points.push(vehiclePoint({...anchor,heading:v.heading},{x,z}));
 for(const p of points){
  if(!atDriverDoor({...p,y:anchor.y},anchor,v.heading))continue;
  const support=walkingGroundAt(f,p.x,p.z,heightAt);
  if(!support)continue;
  const door={x:p.x,y:support.height,z:p.z};
  yield {...base,door,support,steps:[door,...base.steps]};
 }
}
export function boardingAccess(f,v,heightAt=()=>0,side=-1){
 const base=doorGeometry(f,v,heightAt,side);
 const landing=doorLandings(f,v,base,heightAt).next().value;
 if(!landing)throw Error(WALK_GROUND_MESSAGE);
 return landing;
}
export const concreteDoor=(v,f=null,heightAt=()=>0,side=-1)=>f?boardingAccess(f,v,heightAt,side).door:vehiclePoint(v,{x:(v.legs?56:50)*side,y:0,z:21});
const pathIssue=(f,name,access,external,heightAt)=>{
 const {door,steps}=access;if(walkingBlocked(f,door.x,door.z,external,null,heightAt))return 'ドア前の通路を空けてください。';
 for(let i=1;i<steps.length;i++){const n=Math.max(1,Math.ceil(Math.hypot(steps[i].x-steps[i-1].x,steps[i].z-steps[i-1].z)));for(let j=0;j<=n;j++){const t=j/n,x=steps[i-1].x+(steps[i].x-steps[i-1].x)*t,z=steps[i-1].z+(steps[i].z-steps[i-1].z)*t;if(walkingBlocked(f,x,z,external,name,heightAt))return '乗降口がほかの車両や型枠と重なっています。';}}
 return '';
};
// The painted zone may be partly obstructed. Use a supported landing inside
// that same driver-door zone; never expand it or bypass pedestrian clearance.
function resolveDoorSide(f,name,external,heightAt,preferred,side){
 const v=f[name],base=doorGeometry(f,v,heightAt,side),y=base.ground.position.y;
 let firstIssue;
 for(const access of doorLandings(f,v,base,heightAt,preferred)){
  const issue=pathIssue(f,name,access,(x,z,m)=>external(x,z,m,y),(x,z)=>heightAt(x,z,y));
  if(!issue)return access;
  firstIssue??=issue;
 }
 throw Error(firstIssue??WALK_GROUND_MESSAGE);
}
export function resolveBoardingAccess(f,name,external=()=>false,heightAt=()=>0,preferred=null,side=null){
 const candidates=side===null?preferred?[sideAt(f[name],preferred)]:sides:[side];
 let failure;
 for(const candidate of candidates){try{return resolveDoorSide(f,name,external,heightAt,preferred,candidate);}catch(e){failure??=e;}}
 throw failure;
}
export function boardingPathProblem(f,name,external=()=>false,heightAt=()=>0,preferred=null){try{resolveBoardingAccess(f,name,external,heightAt,preferred);return '';}catch(e){return e.message;}}
export const freeLeaveProblem=(f,external=()=>false,heightAt=()=>0)=>f.aboard?boardingPathProblem(f,f.aboard,external,heightAt):'';
export function freeBoardProblem(f,player,name,external=()=>false,heightAt=()=>0){
 if(!['truck','pump'].includes(name)||f.aboard)return '車を降りてから乗り換えてください。';
 const v=f[name];let access;
 try{access=boardingAccess(f,v,heightAt,sideAt(v,player));}catch(e){return '足元・車輪の地面を確認してください。'+e.message;}
 if(!atDriverDoor(player,{...access.anchor,y:access.door.y},v.heading))return '車体横の空いているドア前に立ってください。';
 let door;
 try{door=resolveBoardingAccess(f,name,external,heightAt,player).door;}catch(e){return e.message;}
 const count=Math.max(1,Math.ceil(Math.hypot(player.x-door.x,player.z-door.z)));
 if(!walkingGroundSegment(f,player,door,heightAt))return WALK_GROUND_MESSAGE;
 for(let i=0;i<=count;i++){const x=player.x+(door.x-player.x)*i/count,z=player.z+(door.z-player.z)*i/count;if(walkingBlocked(f,x,z,external,null,heightAt))return 'ドア前の通路を空けてください。';}
 return '';
}
export function freeBoardStatus(f,player,name,external=()=>false,heightAt=()=>0){
 let near=false;try{
  const v=f[name],access=boardingAccess(f,v,heightAt,sideAt(v,player));
  near=!f.aboard&&atDriverDoor(player,{...access.anchor,y:access.door.y},v.heading);
 }catch{}
 return{near,problem:freeBoardProblem(f,player,name,external,heightAt)};
}

// Entry already changes to the workshop scene. Pick a nearby clear, supported spot
// if a saved parked vehicle or hose now occupies the former entry point.
export function freeEntryPose(f,preferred,external=()=>false,heightAt=()=>0,canStand=()=>true){
 const safe=p=>{if(walkingBlocked(f,p.x,p.z,external,null,heightAt))return null;const s=walkingGroundAt(f,p.x,p.z,heightAt),ground=heightAt(f.location.x+p.x,f.location.z+p.z);return s&&(Math.abs(s.height-preferred.y)<.15||Number.isFinite(ground)&&Math.abs(s.height-ground)<.15)&&canStand({...p,y:s.height},s)?s:null;};
 let support=safe(preferred);if(support)return{...preferred,y:support.height};
 for(let radius=8;radius<=160;radius+=8)for(let i=0;i<16;i++){const angle=i*Math.PI/8,p={...preferred,x:preferred.x+Math.cos(angle)*radius,z:preferred.z+Math.sin(angle)*radius};support=safe(p);if(support)return{...p,y:support.height};}
 throw Error('作業場所の入口に安全な足場がありません。通路を空けてから入ってください。');
}

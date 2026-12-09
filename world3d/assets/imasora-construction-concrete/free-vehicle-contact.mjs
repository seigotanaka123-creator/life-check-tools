import {Vector3} from '../three.module.min.js';
import {FIELD,withinQuarry} from '../imasora-construction-shared-field.mjs?v=121cw';
import {concreteReturnBay} from './free-parking.mjs?v=120ey';
import{chooseVehicleHeight}from'../imasora-construction-vehicle-elevation.mjs?v=120ov';
import {groundTile,groundHeight} from './ground-grid.mjs?v=120hb';
import {freePlacedFill} from './free-work-parts.mjs?v=120hb';
import {canonicalFreeAction,freeCell,freeVehicleProblem} from './free-build-state.mjs?v=121u0-vehicle-storeys';
import {FRAME_RACK} from './free-frames.mjs?v=120pv';
import {VEHICLE_WHEELS,VEHICLE_GROUND,vehicleGroundPose,createVehicleGroundReader,vehicleLevelWorkProblem} from './free-vehicle-ground.mjs?v=121ty-six-wheel-seam';
export {VEHICLE_WHEELS} from './free-vehicle-ground.mjs?v=121ty-six-wheel-seam';

export const FREE_VEHICLE_ACTIONS=new Set(['FREE_MOVE','FREE_LEGS']);
import {VEHICLE_CONTACT,VEHICLE_PADS,headingDelta,vehicleTravelHeading,vehicleContactPoint,vehiclePoseAt,vehicleSweepSteps,vehicleFootprints,liveVehicleFootprints,overlaps} from './free-vehicle-shape.mjs?v=121u0-vehicle-storeys';
export {VEHICLE_CONTACT,VEHICLE_PADS,headingDelta,vehicleTravelHeading,vehicleContactPoint,vehiclePoseAt,vehicleSweepSteps,vehicleFootprints,liveVehicleFootprints,overlaps} from './free-vehicle-shape.mjs?v=121u0-vehicle-storeys';
const rect=(v,hx,hz)=>({...v,hx,hz});
export function concreteVehicleGeometry(f,heightAt=()=>0,{reelDrivingHull=false}={}){
 if(!f?.location)return{floors:[],walls:[]};
 return{floors:[],walls:['truck','pump'].flatMap(name=>{const v=f[name];let ground;try{ground=vehicleGroundPose(f,v,heightAt);}catch{ground={padX:10,padZ:10,position:{y:0}};}
  const raise=Math.hypot(ground.padX,ground.padZ),top=VEHICLE_CONTACT.bodyTop,underside=VEHICLE_GROUND.underside;
  const tiltedDriver=reelDrivingHull&&f.aboard===name&&!v.legs&&ground.rotation&&ground.position.y>.05&&raise>1e-6;
  // The broad footprint covers the tilted roof and can dip below the wheels.
  // At a floor seam, compare the chassis from its checked underside upward.
  // Wheel contact and suspension are checked by the same ground pose.
  const axes=tiltedDriver?[[1,0,0],[0,1,0],[0,0,1]].map(a=>new Vector3(...a).applyQuaternion(ground.rotation).toArray()):null;
  const plain=axes?liveVehicleFootprints(v,name):null;
  return liveVehicleFootprints(v,name,ground).map((r,i)=>{
   let hull;
   if(axes){
    const p=plain[i],dx=p.x-v.x,dz=p.z-v.z,c=Math.cos(v.heading),s=Math.sin(v.heading);
    const center=new Vector3(c*dx-s*dz,(top+underside)/2,s*dx+c*dz).applyQuaternion(ground.rotation).add(ground.position);
    center.x+=f.location.x;center.z+=f.location.z;
    hull={position:center.toArray(),half:[p.hx,(top-underside)/2,p.hz],axes};
   }
   return {id:`construction-concrete-vehicle-${name}-${i}`,buildingId:'construction-concrete',x:r.x+f.location.x,z:r.z+f.location.z,
    rotation:r.heading,localHalfX:r.hx,localHalfZ:r.hz,minY:ground.position.y-raise,maxY:ground.position.y+top+raise,
    supportTop:ground.position.y,surfaceEdge:true,stepAdjacent:false,...(hull?{reelDrivingHull:hull}:{})};
  });
 })};
}
export function createConcreteSupportSampler({width,depth,hole=null,heightsAt=()=>[],earthHeightAt=()=>undefined}){
 return(x,z,reference)=>{
  if(!Number.isFinite(x+z+width+depth)||width<=0||depth<=0||Math.abs(x)>=width/2||Math.abs(z)>=depth/2)return null;
  const earth=earthHeightAt(x,z);if(earth!==undefined&&!Number.isFinite(earth))return null;
  if(earth===undefined&&hole&&x>=hole.minX&&x<=hole.maxX&&z>=hole.minZ&&z<=hole.maxZ)return null;
  const heights=heightsAt(x,z);if(!Array.isArray(heights)||heights.some(h=>!Number.isFinite(h)))return null;
  return Number.isFinite(reference)?chooseVehicleHeight(earth??0,heights,reference):Math.max(earth??0,...heights);
 };
}
function supports(v){return[...VEHICLE_WHEELS.map((p,i)=>({...p,id:'wheel-'+i,kind:'wheel',offsets:[-2.5,0,2.5],depths:[-1,0,1]})),...(v.legs?VEHICLE_PADS.map((p,i)=>({...p,id:'pad-'+i,kind:'pad',offsets:[-4.5,-2.25,0,2.25,4.5],depths:[-4.5,-2.25,0,2.25,4.5]})):[])];}
export function vehiclePoseProblem(f,name,v,{blockedAt=()=>false,supportHeightAt=()=>0,terrainTravel=false,foundation=null,loadProblem=()=>'',groundAt=null}={}){
 if(!f?.location||!['truck','pump'].includes(name)||![v.x,v.z,v.heading].every(Number.isFinite))return '車両の位置を確認できません。';
 if(Math.abs(f.location.x+v.x)>FIELD.maxX-100||Math.abs(f.location.z+v.z)>FIELD.maxZ-100)return '工事現場の端です。';
 const readGround=groundAt??(v=>vehicleGroundPose(f,v,supportHeightAt));
 let ground=null,otherGround=null;try{ground=readGround(v);}catch(e){return e.message;}
 const otherVehicle=f[name==='truck'?'pump':'truck'];try{otherGround=readGround(otherVehicle);}catch{otherGround={padX:10,padZ:10};}
 const bodies=liveVehicleFootprints(v,name,ground),other=liveVehicleFootprints(otherVehicle,name==='truck'?'pump':'truck',otherGround);
 if(foundation)for(let i=0;i<16;i++)if(foundation.mask&(1<<i)){const t=groundTile(i,foundation),r=rect({x:foundation.x-f.location.x+t.x,z:foundation.z-f.location.z+t.z,heading:0},t.w/2+.3,t.d/2+.3);if(bodies.some(body=>overlaps(body,r)))return '車体や注ぎ口が土台に当たります。少し離れて進もう。';}
 const separation=otherGround?.position&&Math.abs(ground.position.y-otherGround.position.y);
 const heightsOverlap=v.legs||otherVehicle.legs||!Number.isFinite(separation)||separation<=VEHICLE_CONTACT.bodyTop+
  Math.hypot(ground.padX,ground.padZ)+Math.hypot(otherGround?.padX??0,otherGround?.padZ??0)+VEHICLE_CONTACT.clearance;
 if(heightsOverlap&&bodies.some(body=>other.some(part=>overlaps(body,part))))return '車体がもう1台に当たります。車間を空けてください。';
 if(bodies.some(body=>overlaps(body,rect({...FRAME_RACK,heading:0},11,6))))return '車体が型枠の資材置き場に当たります。';
 const works=[...f.completed,...(!['design','complete'].includes(f.stage)?[{...f.location,fill:Array.from({length:16},(_,i)=>f.mask&(1<<i)?1:0),frame:true,...(f.layout?{layout:f.layout}:{})}]:[])];
 for(const w of works)for(let i=0;i<16;i++)if(freePlacedFill(w,i)){const c=groundTile(i,w),r=rect({x:w.x-f.location.x+c.x,z:w.z-f.location.z+c.z,heading:0},c.w/2+(w.frame?.3:0),c.d/2+(w.frame?.3:0));if(bodies.some(body=>overlaps(body,r)))return '車体が型枠・完成作品に当たります。';}
 // Cover the rotated footprint, including its interior. The coarse test avoids
 // hundreds of world queries on clear ground; overlapping broad bounds use tiles.
 const wx=f.location.x+v.x,wz=f.location.z+v.z;
 if(blockedAt(wx,wz,VEHICLE_CONTACT.radius+Math.hypot(ground?.padX??0,ground?.padZ??0),ground.position.y,VEHICLE_GROUND.bodyHeight+Math.hypot(ground.padX,ground.padZ))){
  for(const body of bodies){const nx=Math.ceil(body.hx*2/6),nz=Math.ceil(body.hz*2/6),sx=body.hx*2/nx,sz=body.hz*2/nz,margin=Math.hypot(sx,sz)/2+VEHICLE_CONTACT.clearance;
   for(let x=0;x<nx;x++)for(let z=0;z<nz;z++){const p=vehicleContactPoint(body,{x:-body.hx+(x+.5)*sx,z:-body.hz+(z+.5)*sz});if(blockedAt(f.location.x+p.x,f.location.z+p.z,margin,ground.position.y,VEHICLE_GROUND.bodyHeight+Math.hypot(ground.padX,ground.padZ)))return '車体の通り道に建物や障害物があります。';}
  }
 }
 for(const part of terrainTravel?[]:supports(v))for(const dx of part.offsets)for(const dz of part.depths){
  const p=vehicleContactPoint(v,{x:part.x+dx,z:part.z+dz}),h=supportHeightAt(f.location.x+p.x,f.location.z+p.z,v.groundY??0);
  if(!Number.isFinite(h)||Math.abs(h-ground.position.y)>1e-5)return part.kind==='pad'?'4本の支持脚を平らな地面に置ける場所へ停めてください。':'6輪すべてを平らな地面で支えられる場所へ停めてください。';
 }
 return loadProblem(f,name,v);
}
export function vehicleSweepProblem(f,name,from,to,environment,visit=()=>{}){
 const groundAt=environment?.groundAt??createVehicleGroundReader(f,environment?.supportHeightAt),sweep={...environment,groundAt};
 if(to.groundY!==undefined&&from.groundY===undefined)try{from={...from,groundY:groundAt(from).position.y};}catch(e){return e.message;}
 const n=vehicleSweepSteps(from,to);for(let i=0;i<=n;i++){const v=vehiclePoseAt(from,to,i/n),problem=vehiclePoseProblem(f,name,v,sweep);if(problem)return problem;visit(v); }
 return '';
}
export function vehicleActionProblem(f,a,environment,visit){
 if(a.type==='FREE_RETURN_PARKING'){
  try{return vehiclePoseProblem(f,a.vehicle,concreteReturnBay(f,a.vehicle),environment);}
  catch(error){return error.message;}
 }
 // Removing an empty hose moves neither vehicle; leave recovery available on changed ground.
 if(a.type==='FREE_CONNECT'&&a.connected===false)return ''; 
 if(a.type==='FREE_MOVE'&&a.groundY!==undefined){let g;try{g=(environment?.groundAt??createVehicleGroundReader(f,environment?.supportHeightAt))({...f[a.vehicle],x:a.x,z:a.z,heading:a.heading});}catch(e){return e.message;}if(g.quarryDescent&&g.slope>VEHICLE_GROUND.maxSlope&&environment?.supportHeightAt){const old=f[a.vehicle],height=(v)=>environment.supportHeightAt(f.location.x+v.x,f.location.z+v.z,old.groundY??0);if(height(a)>height(old)+.05)return '登りは緩やかな坂から進もう。';}if(Math.abs(g.position.y-a.groundY)>1e-5)return '車を支える床と、走る高さが合わないよ。';}
 if(a.type==='FREE_MOVE')return freeVehicleProblem(f,a.vehicle,a.x,a.z,a.groundY)||vehicleSweepProblem(f,a.vehicle,f[a.vehicle],{...f[a.vehicle],x:a.x,z:a.z,heading:a.heading,...(a.groundY===undefined?{}:{groundY:a.groundY})},{...environment,terrainTravel:true},visit);
 if(a.type==='FREE_BOARD'||a.type==='FREE_LEAVE'){const name=a.type==='FREE_BOARD'?a.vehicle:f.aboard;return name?vehiclePoseProblem(f,name,f[name],{...environment,terrainTravel:!f[name].legs}):'';}
 if(a.type==='FREE_LEGS')return vehiclePoseProblem(f,'pump',{...f.pump,legs:a.deployed},environment)||vehicleLevelWorkProblem(f,f.pump,environment?.supportHeightAt);
 const names=a.type==='FREE_BOARD'?[a.vehicle]:a.type==='FREE_LEAVE'&&f.aboard?[f.aboard]:a.type==='FREE_BUCKET_LOAD'||a.type==='FREE_MIX_START'?['truck']:a.type==='FREE_PRIME'||a.type==='FREE_CONNECT'?['truck','pump']:a.type==='FREE_POUR'&&a.source!=='bucket'?(a.source==='pump'?['truck','pump']:['truck']):[];
 for(const name of names){const problem=vehiclePoseProblem(f,name,f[name],environment)||vehicleLevelWorkProblem(f,f[name],environment?.supportHeightAt);if(problem)return problem;}
 return '';
}
function context(a,p){return JSON.stringify({profileId:p.profileId,action:canonicalFreeAction(a),freeBuild:p.freeBuild});}
export function newVehicleReceipt(a,p){return{type:a.type,operationId:a.operationId,revision:p.revision,context:context(a,p),min:1,max:0,samples:0,checkedPoses:0,maxPoseError:0,maxGroundError:0,supports:[],terrainSamples:0,maxSlope:0,maxSuspension:0,maxPatchError:0,...(a.groundY===undefined?{}:{groundY:a.groundY})};}
export function assertVehicleReceipt(a,p,revision,r){
 if(!FREE_VEHICLE_ACTIONS.has(a.type)||!r||r.type!==a.type||r.operationId!==a.operationId||r.revision!==revision||p.revision!==revision||r.context!==context(a,p))throw Error('車体・接地の確認記録が現在の作業と一致しません。');
 if(a.groundY!==undefined&&(!Number.isFinite(r.groundY)||Math.abs(r.groundY-a.groundY)>1e-5))throw Error('走行を終えた車の高さが一致しません。');
 const expected=newVehicleReceipt(a,p),f=p.freeBuild,name=a.type==='FREE_MOVE'?a.vehicle:'pump',v={...f[name],...(a.type==='FREE_LEGS'?{legs:a.deployed}:{x:a.x,z:a.z,heading:a.heading})};
 const ids=supports(v).map(s=>s.id),n=a.type==='FREE_MOVE'?vehicleSweepSteps(f[name],v)+1:1;
 if(JSON.stringify(Object.keys(r).sort())!==JSON.stringify(Object.keys(expected).sort())||!Number.isSafeInteger(r.samples)||r.samples<3||!Number.isSafeInteger(r.checkedPoses)||r.checkedPoses<n||r.min!==0||r.max!==1||![r.maxPoseError,r.maxGroundError].every(x=>Number.isFinite(x)&&x>=0&&x<=1e-5)||JSON.stringify(r.supports)!==JSON.stringify(ids))throw Error('車体の通過と全ての車輪・支持脚の接地を確認できません。');
 const maxSlope=a.type==='FREE_MOVE'&&withinQuarry(f.parkingCorner,f.location.x+v.x,f.location.z+v.z) ? .9 : VEHICLE_GROUND.maxSlope;
 if(!Number.isSafeInteger(r.terrainSamples)||r.terrainSamples<(a.type==='FREE_MOVE'?r.samples*6:0)||!['maxSlope','maxSuspension','maxPatchError'].every(k=>Number.isFinite(r[k])&&r[k]>=0&&r[k]<=(k==='maxSlope'?maxSlope:VEHICLE_GROUND[k])+1e-8))throw Error('斜面と6輪の接地を確認できません。');
 return true;
}

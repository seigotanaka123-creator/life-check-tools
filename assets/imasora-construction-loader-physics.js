import {SKY_WALK_SPEED,SKY_JUMP_VELOCITY,SKY_JUMP_GRAVITY,beginThreeJump,landThreeJump,updateJumpHold} from './imasora-construction-locomotion.mjs?v=120od';
import {LEGACY_WORK_AREA,workArea,inWorkArea} from './imasora-construction-field-area.mjs?v=120ov';
import {walkFactor,driveFactor} from './imasora-construction-travel-input.mjs?v=120lb';
import {CONSTRUCTION_STEERING_FACTOR,steerVehicleClearOfContact} from './imasora-construction-shared-field.mjs?v=120ey';
// Stage 3-1: flat-ground, kinematic vehicle/boarding prototype. No game-save access.
import {atDriverDoor} from './imasora-construction-boarding.js';
export const LOADER = Object.freeze({width:60,length:86,floor:9.12,seatZ:-8,seatX:-14,wheelbase:49,wheelRadius:8.9,maxSpeed:180,reverseSpeed:86.4,acceleration:125,coast:70,brake:305,steering:.47});
const SITE_DRIVE=Object.freeze({maxSpeed:248,reverseSpeed:117,acceleration:195,coast:101,brake:430});
// Previously saved vehicles could be travelling at twice the normal speed.
export const loaderDriveSpeedLimit=vehicle=>2*(vehicle?.field?SITE_DRIVE:LOADER).maxSpeed;
export const loaderCab=v=>v?.waterTruck?{floor:20,seatZ:20,seatX:-14}:LOADER;
export const WALKER = Object.freeze({radius:15.6,height:26.6,speed:SKY_WALK_SPEED});
export const SITE = LEGACY_WORK_AREA;
export const OBSTACLES = Object.freeze([
  {id:'横長のコンクリート壁',x:135,z:49,width:80,depth:18,height:20},
  {id:'積みブロック',x:-130,z:98,width:70,depth:54,height:25},
  {id:'側面のコンクリート壁',x:134,z:-80,width:18,depth:90,height:18}
]);
export const SAFE_ZONE = Object.freeze({id:'歩行者退避エリア',x:-260,z:-190,width:110,depth:110,height:0});
export const SAFE_SPAWN = Object.freeze({x:-260,z:-190,y:0,heading:0});
const EPS=.00001, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const approach=(value,target,amount)=>value<target?Math.min(target,value+amount):Math.max(target,value-amount);
// One input path for touch buttons and keyboard; steer +1 means the user's right.
export function loaderDrivingInput(actions=[],codes=[]){
  const held=new Set(actions),keys=new Set(codes),down=(action,...names)=>held.has(action)||names.some(name=>keys.has(name));
  return{steer:Number(down('right','KeyD','ArrowRight'))-Number(down('left','KeyA','ArrowLeft')),throttle:Number(down('accelerate','KeyW','ArrowUp'))-Number(down('reverse','KeyS','ArrowDown')),brake:down('brake','Space')};
}
export function localToWorld(vehicle,x,z){const s=Math.sin(vehicle.heading),c=Math.cos(vehicle.heading);return{x:vehicle.x+x*c+z*s,z:vehicle.z-x*s+z*c};}
export function worldToLocal(vehicle,x,z){const dx=x-vehicle.x,dz=z-vehicle.z,s=Math.sin(vehicle.heading),c=Math.cos(vehicle.heading);return{x:dx*c-dz*s,z:dx*s+dz*c};}
export function polygon(p,width,depth){return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>localToWorld(p,x*width/2,z*depth/2));}
export function polygonsOverlap(a,b){
  for(const poly of[a,b])for(let i=0;i<4;i++){
    const p=poly[i],q=poly[(i+1)%4],nx=q.z-p.z,nz=p.x-q.x;
    const aa=a.map(v=>v.x*nx+v.z*nz),bb=b.map(v=>v.x*nx+v.z*nz);
    if(Math.max(...aa)<=Math.min(...bb)+EPS||Math.max(...bb)<=Math.min(...aa)+EPS)return false;
  }return true;
}
const rect=o=>polygon({...o,heading:Number.isFinite(o.angle)?o.angle:0},o.width,o.depth);
const inside=(poly,vehicle)=>poly.every(p=>inWorkArea(p,vehicle));
export function vehicleBlocker(vehicle,obstacles=OBSTACLES){
  // Extra 4 units each side cover the steered tyre corners; bucket is inside length 86.
  const p=polygon(vehicle,68,vehicle.waterTruck?94:86);
  if(!inside(p,vehicle))return'外周の柵';
  for(const o of [...obstacles,...(vehicle.field?[]:[SAFE_ZONE])])if(!(vehicle.field&&(o.supportSurface||Number.isFinite(o.minY)&&(o.height+(o.heightOffset??0)<=(vehicle.groundY??0)+.15||o.minY+(o.heightOffset??0)>=(vehicle.groundY??0)+(vehicle.waterTruck?56:46))))&&polygonsOverlap(p,rect(o)))return o.id;
  return'';
}
function personClear(p,obstacles,vehicle){
  const poly=polygon({...p,heading:0},WALKER.radius*2,WALKER.radius*2);
  if(!inside(poly,vehicle))return false;
  return !obstacles.some(o=>{
    if(vehicle?.field&&Number.isFinite(o.height)){
      const y=(p.y??0)+(o.actorGround??vehicle.groundY??0),base=o.heightOffset??0;
      const lo=(o.minY??0)+base,hi=o.height+base;
      if(hi<=y+.15||lo>=y+WALKER.height||o.supportSurface&&hi<=y+3.1)return false;
    }
    return polygonsOverlap(poly,rect(o));
  });
}
export function walkingClear(p,vehicle,obstacles=OBSTACLES){
  if(!personClear(p,obstacles,vehicle))return false;
  const poly=polygon({...p,heading:0},WALKER.radius*2,WALKER.radius*2);
  // Use the same envelope when walking: parked tyres may still be steered.
  if(polygonsOverlap(poly,polygon(vehicle,68,vehicle.waterTruck?94:86)))return false;
  // Parked boarding steps extend beyond the travel envelope, only beside the cab.
  return ![-1,1].some(side=>polygonsOverlap(poly,polygon({...localToWorld(vehicle,side*35,loaderCab(vehicle).seatZ),heading:vehicle.heading},10,28)));
}
export function initialLoaderState(){return{mode:'foot',vehicle:{x:0,z:-80,heading:0,speed:0,steering:0,wheelTravel:0},player:{x:-58,z:-88,y:0,heading:0},transition:null,hit:'',message:'車体左側の足元へ近づき、「運転席に乗る」を押してください。'};}
export function stepVehicle(vehicle,input,dt,obstacles=OBSTACLES){
  if(!Number.isFinite(dt)||dt<=0||dt>.05)throw new Error('車両の更新刻みが不正です。');
  const v={...vehicle},throttle=clamp(input.throttle||0,-1,1),steer=clamp(input.steer||0,-1,1);
  // The vehicle faces local +Z with +Y up: driver's right is -X.
  // Positive input is right, but Three's positive yaw turns +Z toward +X (left).
  const maxSteering=LOADER.steering*(vehicle.field?CONSTRUCTION_STEERING_FACTOR:1);
  v.steering=approach(v.steering,-steer*maxSteering,dt*1.8);
  const limits=vehicle.field?SITE_DRIVE:LOADER,factor=driveFactor(input),target=throttle*(throttle>=0?limits.maxSpeed:limits.reverseSpeed)*factor;
  v.speed=approach(v.speed,input.brake?0:target,dt*(input.brake?limits.brake:throttle?limits.acceleration*factor:limits.coast));
  const nominalTravel=v.speed*dt,travel=nominalTravel*(input.climbFactor?.(v,nominalTravel)??1),angle=travel*2*Math.tan(v.steering)/LOADER.wheelbase;
  const count=Math.max(1,Math.ceil(Math.abs(travel)/.6),Math.ceil(Math.abs(angle)/.008));let hit='';
  for(let i=0;i<count;i++){
    const mid=v.heading+angle/count/2,candidate={...v,x:v.x+Math.sin(mid)*travel/count,z:v.z+Math.cos(mid)*travel/count,heading:v.heading+angle/count};
    hit=vehicleBlocker(candidate,obstacles);if(hit){
      const turn=!input.brake&&throttle*travel>0&&steer*v.steering<0?steerVehicleClearOfContact(v,{
        throttle,steer:-v.steering/LOADER.steering,dt,halfWidth:34,halfLength:v.waterTruck?47:43,
        clear:pose=>!vehicleBlocker(pose,obstacles),
      }):null;
      if(turn){Object.assign(v,turn);hit='';}
      v.speed=0;break;
    }
    v.x=candidate.x;v.z=candidate.z;v.heading=candidate.heading;v.wheelTravel+=travel/count;
  }
  v.heading=Math.atan2(Math.sin(v.heading),Math.cos(v.heading));return{vehicle:v,hit};
}
function boardingPath(side,vehicle){
  if(vehicle?.waterTruck){const x=side*58,z=20;return[{x,y:0,z},{x:side*55,y:5,z},{x:side*48,y:10,z},{x:side*41,y:15,z},{x:side*34,y:20,z},{x:side*27,y:20,z},{x:-14,y:20,z}];}
  const x=side*58,seat=LOADER.seatX;
  // Rise outside the sill, then cross the open doorway at floor height.
  // The short, visible step-up matches the three deployed 3-unit treads.
  return[{x,y:0,z:-8},{x:side*55,y:3,z:-8},{x:side*48,y:6,z:-8},{x:side*41,y:LOADER.floor,z:-8},{x:side*27,y:LOADER.floor,z:-8},{x:seat,y:LOADER.floor,z:-8}];
}
export function transitionPoints(vehicle,side,boarding=true){const p=boardingPath(side,vehicle).map(v=>({...localToWorld(vehicle,v.x,v.z),y:v.y,heading:vehicle.heading}));return boarding?p:p.reverse();}
export function samplePath(points,t){
  const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y,p.z-points[i].z));
  let distance=lengths.reduce((a,b)=>a+b,0)*clamp(t,0,1);
  for(let i=0;i<lengths.length;i++){if(distance<=lengths[i]||i===lengths.length-1){const q=clamp(distance/(lengths[i]||1),0,1),a=points[i],b=points[i+1];return{x:a.x+(b.x-a.x)*q,y:a.y+(b.y-a.y)*q,z:a.z+(b.z-a.z)*q,heading:b.heading};}distance-=lengths[i];}
  return{...points.at(-1)};
}
export function routeClear(points,obstacles=OBSTACLES,vehicle=null){
  // Check the entire corridor, not merely the final dismount point.
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.5));
    for(let j=0;j<=n;j++)if(!personClear({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n},obstacles,vehicle))return false;
  }return true;
}
export function boardOption(state,obstacles=OBSTACLES){
  if(Math.abs(state.player.y??0)>.05||Math.abs(state.player.vy??0)>.1)return null;
  if(state.mode!=='foot'||state.transition||Math.abs(state.vehicle.speed)>.8)return null;
  for(const side of [-1,1]){
    const points=transitionPoints(state.vehicle,side),start=points[0];
    if(!atDriverDoor(state.player,start,state.vehicle.heading))continue;
    const path=[{...state.player,heading:state.vehicle.heading},...points];
    if(routeClear(path,obstacles,state.vehicle))return{side,path};
  }
  return null;
}
export function exitOption(state,obstacles=OBSTACLES){
  if(state.mode!=='driving'||Math.abs(state.vehicle.speed)>.8)return null;
  for(const side of[-1,1]){const path=transitionPoints(state.vehicle,side,false);if(routeClear(path,obstacles,state.vehicle))return{side,path};}
  return null;
}
export function actLoader(state,action,obstacles=OBSTACLES){
  if(action==='home')return{...state,mode:'foot',vehicle:{...state.vehicle,speed:0,steering:0},player:{...SAFE_SPAWN},transition:null,hit:'',message:'レンだけ安全エリアへ戻りました。車両は停車した場所に残っています。'};
  if(action!=='interact')return state;
  const boarding=state.mode==='foot';const option=boarding?boardOption(state,obstacles):exitOption(state,obstacles);
  if(!option)return{...state,message:state.mode==='driving'?(Math.abs(state.vehicle.speed)>.8?'ブレーキで停車してから降りてください。':'左右の降車経路が塞がっています。空いている場所まで移動してください。'):'車体横の空いているステップに近づいてください。'};
  const duration=state.vehicle.field?(boarding ? .95 : 1.05):(boarding ? 1.9 : 2.1);
  return{...state,mode:boarding?'boarding':'exiting',vehicle:{...state.vehicle,speed:0},transition:{path:option.path,elapsed:0,duration,side:option.side},message:boarding?'ステップから運転席へ乗り込みます。':`${option.side<0?'左':'右'}の開いた経路から降ります。`};
}
export function actorPose(state){
  if(state.mode==='driving')return{...localToWorld(state.vehicle,loaderCab(state.vehicle).seatX,loaderCab(state.vehicle).seatZ),y:loaderCab(state.vehicle).floor,heading:state.vehicle.heading};
  if(state.transition)return samplePath(state.transition.path,state.transition.elapsed/state.transition.duration);
  return state.player;
}
export function stepLoader(state,input,dt,obstacles=OBSTACLES){
  if(!Number.isFinite(dt)||dt<=0||dt>.05)throw new Error('更新刻みが不正です。');
  const next={...state,hit:''};
  if(state.transition){
    next.transition={...state.transition,elapsed:Math.min(state.transition.duration,state.transition.elapsed+dt)};
    if(!routeClear(next.transition.path,obstacles,state.vehicle)){
      next.mode=state.mode==='boarding'?'foot':'driving';next.transition=null;next.message='経路が塞がったため乗り降りを中止しました。';return next;
    }
    next.player=actorPose(next);
    if(next.transition.elapsed>=next.transition.duration){next.mode=state.mode==='boarding'?'driving':'foot';next.transition=null;next.message=next.mode==='driving'?'前進・後退とハンドルで走れます。降りるときはブレーキで停車してください。':'降車しました。車体側面のステップから再び乗れます。';}
    return next;
  }
  if(state.mode==='driving'){const moved=stepVehicle(state.vehicle,input,dt,obstacles);Object.assign(next,moved);if(moved.hit)next.message=`${moved.hit}に接触したため止まりました。`;return next;}
  const p={...state.player},len=Math.max(1,Math.hypot(input.x||0,input.z||0)),dx=(input.x||0)/len*WALKER.speed*walkFactor(input)*dt,dz=(input.z||0)/len*WALKER.speed*walkFactor(input)*dt;
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.6));
  for(let i=0;i<count;i++){if(walkingClear({...p,x:p.x+dx/count},state.vehicle,obstacles))p.x+=dx/count;if(walkingClear({...p,z:p.z+dz/count},state.vehicle,obstacles))p.z+=dz/count;}
  if(Math.hypot(dx,dz)>.0001)p.heading=Math.atan2(dx,dz);
  // Special 3D walkers call the flat loader with {} and retain vertical ownership.
  if(Object.hasOwn(input,'jump')){p.grounded=(p.y??0)<=0&&(p.vy??0)<=0;landThreeJump(p);if(input.jump&&!p.jumpHeld)beginThreeJump(p);updateJumpHold(p,input.jump);if(!p.grounded){const dy=(p.vy??0)*dt-SKY_JUMP_GRAVITY*dt*dt/2;p.vy=(p.vy??0)-SKY_JUMP_GRAVITY*dt;p.y=Math.max(0,p.y+dy);if(!p.y){p.grounded=true;landThreeJump(p);}}}
  next.player=p;return next;
}

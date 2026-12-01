import {SKY_WALK_SPEED,SKY_JUMP_VELOCITY,SKY_JUMP_GRAVITY,beginThreeJump,landThreeJump,updateJumpHold}
 from '../assets/imasora-construction-locomotion.mjs?v=121d1';
import {BODY as TAG_BODY} from '../assets/imasora-sliding-tag-model.mjs';

export const WIDTH=60, DEPTH=15, HEIGHT=23, STEP=1/120;
export const RIDGE_FIELD=Object.freeze({width:WIDTH,depth:DEPTH,height:HEIGHT});
export const AIR=0, SOIL=1, STONE=2, SAND=3, SUPPORT=4, BEDROCK=5, INLET=6, ORE=7;
export const START={x:5.1,y:8.61,z:7.5};
export const RIDGE_BODY=Object.freeze({radius:.32, halfHeight:.60});
const {radius:RADIUS, halfHeight:HALF_HEIGHT}=RIDGE_BODY;
const FALL_STEP=.092, EXIT_X=49.5;
const mineWalkSpeed=5.25;
// Convert the world jump to the cave's distance scale, keeping its timing.
const mineDistanceScale=mineWalkSpeed/SKY_WALK_SPEED;
const mineJumpVelocity=SKY_JUMP_VELOCITY*mineDistanceScale;
const mineJumpGravity=SKY_JUMP_GRAVITY*mineDistanceScale;
// Match the current hunt's firm-ground dash and landing rest at cave scale.
const tagSpeedScale=mineWalkSpeed/TAG_BODY.max;
const mineDashSpeed=20*tagSpeedScale;
const mineJumpRest=1.1;
const duration=[0,.105,.26,.056,.12,Infinity,.126,.16];
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
const smooth=(value,goal,rate,dt)=>value+(goal-value)*(1-Math.exp(-rate*dt));
const around=[[0,0],[-1,0],[1,0],[0,-1],[0,1]];
export const cellId=(x,y,z,{width,depth}=RIDGE_FIELD)=>(y*depth+z)*width+x;
function coords(id){return {x:id%WIDTH,y:Math.floor(id/(WIDTH*DEPTH)),z:Math.floor(id/WIDTH)%DEPTH};}
const angleDelta=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

export function initialTerrain(){
 const grid=new Uint8Array(WIDTH*DEPTH*HEIGHT);
 const profile=[8,8,8,8,8,8,8,8,8,10,12,13,13,14,15,16,16,17,17,18,18,19,19,19,19,19,18,18,18,18,17,17,17,16,16,16,15,15,14,14,13,12,12,11,10,9,8,7,6];
 for(let x=0;x<WIDTH;x++)for(let z=0;z<DEPTH;z++){
  const edge=Math.abs(z-7),middle=edge<=2;
  const slope=x>=9&&x<49?Math.floor(edge/2.8):0;
  const height=(profile[x]??1)-slope;
  for(let y=0;y<height;y++){
   const rock=x>=28&&x<=42&&y>=9+Math.floor((x-28)/6)&&y<=12+Math.floor((x-28)/5);
   grid[cellId(x,y,z)]=!y||y<2&&x<15||rock?STONE:SOIL;
  }
  if(x>=15&&x<47&&edge<=4){
   const floor=x<20?4:x<24?3:x<28?2:1;
   for(let y=floor;y<=5;y++)grid[cellId(x,y,z)]=AIR;
   if(middle&&x>=19&&x<=28){
    grid[cellId(x,6,z)]=SUPPORT;
    for(let y=7;y<=8+(x>22&&x<27?1:0);y++)grid[cellId(x,y,z)]=SAND;
   }
  }
  if(x>=44&&edge<=4){
   for(let y=1;y<=3;y++)grid[cellId(x,y,z)]=AIR;
  }
  grid[cellId(x,0,z)]=STONE;
 }
 return grid;
}
export function createRidge(grid=initialTerrain(),field=RIDGE_FIELD){
 return{grid,field,player:{...START,vx:0,vy:0,vz:0,yaw:0,pitch:0,slide:false,skid:0},
  time:0,revision:0,cutProgress:0,lastMaterial:AIR,cutSerial:0,lastCut:null,target:null,
  falls:new Map(),settled:new Uint8Array(grid.length),sandArea:new Set(),cracks:new Map(),sandClock:0,
  supportCuts:0,fallCount:0,landCount:0,lastLand:null,slideDistance:0,turnCuts:0,done:false};
}
export function solid(s,x,y,z){
 const field=s.field??RIDGE_FIELD;
 if(x<0||x>=field.width||z<0||z>=field.depth||y<0)return STONE;
 return y>=field.height?AIR:s.grid[cellId(x,y,z,field)];
}
export function blocked(s,x,y,z,r=RADIUS,h=HALF_HEIGHT){
 for(let i=Math.floor(x-r);i<=Math.floor(x+r);i++)
  for(let k=Math.floor(z-r);k<=Math.floor(z+r);k++)
   for(let j=Math.floor(y-h);j<=Math.floor(y+h);j++)if(solid(s,i,j,k))return true;
 if(s.extraCollision?.(x,y,z,r,h))return true;
 return !s.puzzle&&(s.escape||s.mine)?hitsHinge(s,x,y,z,r,h):false;
}
function floor(s,x,y,z,max=5){
 const col=Math.floor(x),row=Math.floor(z),start=Math.floor(y-HALF_HEIGHT+.12);
 for(let j=start;j>=start-max;j--)if(solid(s,col,j,row))return j+1;
 return -1;
}
export function drillDirection(player){
 const horizontal=Math.cos(player.pitch);
 return {x:Math.cos(player.yaw)*horizontal,y:Math.sin(player.pitch),z:Math.sin(player.yaw)*horizontal};
}
function targetAt(s,dir){
 const p=s.player,sin=Math.sin(p.yaw),cos=Math.cos(p.yaw);
 const offsets=[[0,0],[0,-.41],[0,.41],[-.36,0],[.36,0]];
 for(let length=.44;length<1.57;length+=.105)for(const [side,height] of offsets){
  const x=Math.floor(p.x+dir.x*length-sin*side-Math.cos(p.yaw)*dir.y*height);
  const y=Math.floor(p.y+dir.y*length+Math.cos(p.pitch)*height);
  const z=Math.floor(p.z+dir.z*length+cos*side-Math.sin(p.yaw)*dir.y*height);
  if(x<=0||x>=WIDTH-1||z<0||z>=DEPTH||y<=0||y>=HEIGHT)continue;
  const id=cellId(x,y,z),material=s.grid[id];
  if(material&&!s.falls.has(id))return{x,y,z,material};
 }
 // A diagonal cut can leave a corner beside the bore. Clear that corner only
 // when it intersects the player's swept volume in front of the drill.
 const reach=.54;
 // A downward cut may meet a low lip while the solid floor still holds the
 // body up. Test the head's actual forward sweep before dropping the bore.
 const supported=s.mine&&dir.y<-.15&&blocked(s,p.x,p.y-.065,p.z);
 const vertical=supported?0:dir.y;
 const nextX=p.x+dir.x*reach,nextY=p.y+vertical*reach,nextZ=p.z+dir.z*reach;
 for(let y=Math.floor(nextY-HALF_HEIGHT);y<=Math.floor(nextY+HALF_HEIGHT);y++)
  for(let z=Math.floor(nextZ-RADIUS);z<=Math.floor(nextZ+RADIUS);z++)
   for(let x=Math.floor(nextX-RADIUS);x<=Math.floor(nextX+RADIUS);x++){
    if(x<=0||x>=WIDTH-1||z<0||z>=DEPTH||y<=0||y>=HEIGHT)continue;
    if((x+.5-p.x)*dir.x+(y+.5-p.y)*vertical+(z+.5-p.z)*dir.z<=0)continue;
    const id=cellId(x,y,z),material=s.grid[id];
    if(material&&!s.falls.has(id))return{x,y,z,material};
   }
 return null;
}
function wake(s,x,y,z){
 for(let side=-1;side<=1;side++)for(let other=-1;other<=1;other++)
  for(let height=-1;height<=1;height++)if(solid(s,x+side,y+height,z+other)===SAND)
   s.sandArea.add(cellId(x+side,y+height,z+other));
}
function weaken(s,x,y,z){
 // Each lane carries its own rib. Land left beside a cut still serves as a lateral support.
 for(const nx of [x-1,x+1]){
  const id=cellId(nx,y,z);
  if(solid(s,nx,y,z)!==SUPPORT||solid(s,nx,y-1,z)||s.cracks.has(id))continue;
  if(solid(s,nx,y+1,z)===SAND||solid(s,nx,y+2,z)===SAND){s.cracks.set(id,s.time+.14);s.revision++;}
 }
}
function carve(s,target,dir){
 const p=s.player;
 const changed=[];
 function remove(x,y,z,primary=false){
  if(y<=0||y>=HEIGHT||x<=0||x>=WIDTH-1||z<0||z>=DEPTH)return;
  const id=cellId(x,y,z),type=s.grid[id];
  if(!type||type===BEDROCK||s.falls.has(id)||!primary&&(type===STONE||type===SUPPORT))return;
  s.grid[id]=AIR;s.settled[id]=0;
  if(type===SUPPORT){s.cracks.delete(id);s.supportCuts++;weaken(s,x,y,z);}
  if(type===ORE&&s.mine)s.mine.samples++;
  wake(s,x,y,z);changed.push({x,y,z,material:type});
 }
 remove(target.x,target.y,target.z,true);
 if(target.material!==STONE){
  for(let dz=-1;dz<=1;dz++)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const x=target.x+dx,y=target.y+dy,z=target.z+dz;
   const axial=dx*dir.x+dy*dir.y+dz*dir.z;
   const sideX=x+.5-p.x,sideY=y+.5-p.y,sideZ=z+.5-p.z;
   const approach=sideX*dir.x+sideY*dir.y+sideZ*dir.z;
   if(Math.abs(axial)>.59||Math.hypot(sideX-approach*dir.x,sideY-approach*dir.y,sideZ-approach*dir.z)>.91)continue;
   remove(x,y,z);
  }
 }
 if(!changed.length)return;
 const last=s.lastCut;
 if(last&&(Math.abs(angleDelta(last.yaw,p.yaw))>.23||Math.abs(last.pitch-p.pitch)>.23))s.turnCuts++;
 s.lastCut={...target,yaw:p.yaw,pitch:p.pitch,at:s.time,changed};
 s.cutSerial++;
 s.revision++;
}
function settle(s,dt){
 for(const [id,due] of s.cracks){
  if(s.time<due)continue;
  s.cracks.delete(id);
  if(s.grid[id]!==SUPPORT)continue;
  const {x,y,z}=coords(id);
  s.grid[id]=SAND;
  wake(s,x,y,z);weaken(s,x,y,z);s.revision++;
 }
 let landed=0;
 for(const [id,fall] of s.falls){
  if(s.time<fall.until)continue;
  s.falls.delete(id);s.settled[id]=1;s.lastLand=fall;landed++;
 }
 if(landed){s.revision++;s.landCount+=landed;}
 s.sandClock-=dt;
 if(!s.sandArea.size||s.sandClock>0)return;
 s.sandClock=FALL_STEP;
 const source=[...s.sandArea].sort((a,b)=>a-b),reserved=new Set(),moves=[];
 s.sandArea.clear();
 const p=s.player;
 for(const id of source){
  if(s.grid[id]!==SAND)continue;
  if(s.falls.has(id)){s.sandArea.add(id);continue;}
  const {x,y,z}=coords(id);
  if(y<2)continue;
  let best=null,recheck=false;
  for(const [dx,dz] of around){
   const nx=x+dx,nz=z+dz,to=cellId(nx,y-1,nz);
   if(solid(s,nx,y-1,nz)||reserved.has(to)||(dx||dz)&&solid(s,nx,y,nz))continue;
   if(Math.abs(p.x-nx-.5)<RADIUS+.51&&Math.abs(p.z-nz-.5)<RADIUS+.51&&Math.abs(p.y-y+.5)<HALF_HEIGHT+.51){
    recheck=true;continue;
   }
   const nearbyFloor=floor(s,nx+.5,y,nz+.5);
   const score=dx||dz?y-nearbyFloor+dx*.09:Infinity;
   if(best===null||score>best.score)best={x,y,z,nx,nz,to,id,score};
  }
  if(best){reserved.add(best.to);moves.push(best);}
  else if(recheck)s.sandArea.add(id);
 }
 if(!moves.length)return;
 for(const move of moves){
  s.grid[move.id]=AIR;s.settled[move.id]=0;
  s.grid[move.to]=SAND;
  s.falls.set(move.to,{...move,at:s.time,until:s.time+FALL_STEP-.009});
 }
 for(const {x,y,z,nx,nz} of moves){wake(s,x,y,z);wake(s,nx,y-1,nz);}
 s.fallCount+=moves.length;s.revision++;
}
function onSettledSand(s,p){
 const support=floor(s,p.x,p.y,p.z,3);
 return support>0&&Math.abs(p.y-HALF_HEIGHT-support)<.08&&Boolean(s.settled[cellId(Math.floor(p.x),support-1,Math.floor(p.z))]);
}
function leanOfSand(s,p){
 const support=floor(s,p.x,p.y,p.z,3);
 if(support<1||p.y-HALF_HEIGHT-support>.72||!s.settled[cellId(Math.floor(p.x),support-1,Math.floor(p.z))])return null;
 const length=Math.hypot(p.vx,p.vz);
 const dx=length>.35?p.vx/length:Math.cos(p.yaw),dz=length>.35?p.vz/length:Math.sin(p.yaw);
 return floor(s,p.x+dx*1.45,p.y,p.z+dz*1.45,4)<support?{dx,dz}:null;
}
export function tickRidge(s,input,dt=STEP){
 if(s.done)return;
 s.time+=dt;
 const p=s.player,{x=0,z=0,tilt=0,dig=false,jump=false,jumpHeld=jump,dash=false}=input;
 const movement=Math.hypot(x,z);
 if(movement>.08){
  const turn=angleDelta(p.yaw,Math.atan2(z,x));
  p.yaw+=s.mine?turn*Math.min(1,dt*13):clamp(turn,-15*dt,15*dt);
 }
 p.pitch=smooth(p.pitch,dig||s.puzzle?tilt*Math.PI/4:0,19,dt);
 const direction=drillDirection(p);
 const manualDrill=s.puzzle||s.excavationDrill;
 s.target=manualDrill?null:targetAt(s,direction);
 const ribs=s.mine?miningRibs:s.escape?bearingRibIds:null;
 const bearingTarget=ribs&&s.target?.material===SUPPORT&&ribs.has(cellId(s.target.x,s.target.y,s.target.z));
 if(dig&&s.target&&s.target.material!==BEDROCK){
  const kind=s.target.material;
  const cutTime=bearingTarget ? .25 : duration[kind];
  if(s.lastMaterial!==kind)s.cutProgress=Math.min(s.cutProgress,cutTime*.28);
  s.lastMaterial=kind;
  s.cutProgress+=dt;
  if(s.cutProgress>=cutTime){
   carve(s,s.target,direction);s.cutProgress-=cutTime;
  }
 }else{s.cutProgress=0;s.lastMaterial=AIR;}
 const grounded=blocked(s,p.x,p.y-.065,p.z);
 if(s.mine){
  p.grounded=grounded&&p.vy<=0;
  const waiting=s.time<p.nextJumpAt&&p.jumpCount===0;
  if(!jumpHeld)p.jumpRestRelease=false;
  else if(waiting)p.jumpRestRelease=true;
  updateJumpHold(p,jumpHeld);
  if(jump&&!waiting&&!p.jumpRestRelease)beginThreeJump(p,mineJumpVelocity);
 }
 const biting=dig&&(s.target||s.time-(s.lastCut?.at??-2)<.16);
 const slope=manualDrill?null:leanOfSand(s,p)??(s.escape||s.mine?escapeSlip(s,p):null);
 const drillSteers=dig&&(!s.mine||movement<=.08);
 const moveScale=s.mine&&dig?Math.cos(p.pitch):1;
 const driveX=drillSteers?direction.x:x/Math.max(1,movement)*moveScale;
 const driveZ=drillSteers?direction.z:z/Math.max(1,movement)*moveScale;
 const hardBite=bearingTarget||s.target?.material===STONE||s.target?.material===BEDROCK;
 const speed=biting?(hardBite?2.4:6.2):mineWalkSpeed;
 if(slope&&driveX*slope.dx+driveZ*slope.dz>.10)p.skid=.62;
 else p.skid=Math.max(0,p.skid-dt*(grounded?1.6:1));
 if(driveX*p.vx+driveZ*p.vz<-1)p.skid=0;
 p.slide=p.skid>0&&Math.hypot(p.vx,p.vz)>2.1;
 const drag=p.slide?1.8:grounded||biting?14:6;
 const mineDash=s.mine&&!p.slide&&!biting&&(dash||p.dashMomentum);
 if(mineDash){
  const cap=dash?mineDashSpeed:mineWalkSpeed;
  const moving=movement>.05;
  const vx=moving?driveX*cap:0,vz=moving?driveZ*cap:0;
  if(grounded){
   const dx=vx-p.vx,dz=vz-p.vz;
   const distance=Math.hypot(dx,dz);
   const step=Math.min(1,(moving?100:150)*tagSpeedScale*dt/(distance||1));
   p.vx+=dx*step;p.vz+=dz*step;
  }else{
   const airDrag=Math.exp(-.08*dt),force=TAG_BODY.accel*.22*tagSpeedScale*dt;
   const oldSpeed=Math.hypot(p.vx,p.vz);
   p.vx=p.vx*airDrag+(moving?driveX*force:0);
   p.vz=p.vz*airDrag+(moving?driveZ*force:0);
   const speed=Math.hypot(p.vx,p.vz);
   const limit=Math.min(speed,Math.max(cap,oldSpeed-16*tagSpeedScale*dt));
   if(speed>limit){p.vx*=limit/speed;p.vz*=limit/speed;}
  }
  p.dashMomentum=(dash&&moving)||Math.hypot(p.vx-vx,p.vz-vz)>.001;
 }else{
  const directWalk=s.mine&&!p.slide&&!dig;
  p.vx=directWalk?driveX*speed:smooth(p.vx,driveX*speed,drag,dt);
  p.vz=directWalk?driveZ*speed:smooth(p.vz,driveZ*speed,drag,dt);
  if(s.mine)p.dashMomentum=false;
 }
 if(slope&&p.slide){
  p.vx+=slope.dx*35*dt;p.vz+=slope.dz*35*dt;
  const length=Math.hypot(p.vx,p.vz);
  if(length>9.5){p.vx*=9.5/length;p.vz*=9.5/length;}
 }
 const water=s.mine?mineLiquidSurface(s,s.mine.water,p):escapeWaterAt(s,p.x,p.z);
 let verticalDistance;
 if(s.mine&&p.jumpCount>0){
  verticalDistance=p.vy*dt-.5*mineJumpGravity*dt*dt;
  p.vy-=mineJumpGravity*dt;
 }else if(water!==null&&p.y-HALF_HEIGHT<water){
  // Buoyancy and the flow share the water height and extent drawn in the scene.
  p.vy=smooth(p.vy,clamp((water+.28-p.y)*7,-3.6,4.6),9,dt);
  if(!s.mine)p.vx+=dt*9;
  if(!s.mine&&jump&&!dig)p.vy=Math.max(p.vy,5.8);
 }else{
  p.vy=biting&&Math.abs(direction.y)>.15?smooth(p.vy,direction.y*speed,19,dt)
   :Math.max(-14,p.vy-(s.mine?mineJumpGravity:22)*dt);
  if(!s.mine&&jump&&grounded&&!dig)p.vy=7.6;
 }
 const oldX=p.x,oldZ=p.z;
 const recoil=s.mine?.recoil;
 for(const axis of ['x','z']){
  const velocity=axis==='x'?'vx':'vz',next=p[axis]+(p[velocity]+(recoil?.[axis]??0))*dt;
  const nx=axis==='x'?next:p.x,nz=axis==='z'?next:p.z;
  if(!blocked(s,nx,p.y,nz))p[axis]=next;
  else if(grounded&&(!dig||atEscapeShelf(s,nx,nz))){
   const surface=s.walkFloor?.(nx,nz,RADIUS,p.y-HALF_HEIGHT);
   const stepY=surface===undefined?p.y+.55:surface+HALF_HEIGHT+.0001;
   if(stepY>p.y&&stepY<=p.y+.55&&!blocked(s,nx,stepY,nz)){p[axis]=next;p.y=stepY;}
   else p[velocity]=0;
  }
  else p[velocity]=0;
 }
 if(Math.hypot(p.vx,p.vz)<.5&&p.slide){p.skid=0;p.slide=false;}
 const nextY=clamp(p.y+(verticalDistance??p.vy*dt),HALF_HEIGHT+1.01,s.mine?HEIGHT+8:HEIGHT-1);
 if(!blocked(s,p.x,nextY,p.z))p.y=nextY;
 else{
  let low=0,high=1;
  for(let k=0;k<7;k++){
   const mid=(low+high)/2;
   if(blocked(s,p.x,p.y+(nextY-p.y)*mid,p.z))high=mid;else low=mid;
  }
  const landing=nextY<p.y;
  p.y+=(nextY-p.y)*low;p.vy=0;
  if(s.mine&&landing){
   if(p.jumpCount>0)p.nextJumpAt=s.time+mineJumpRest;
   p.grounded=true;landThreeJump(p);
  }
 }
 if(p.slide)s.slideDistance+=Math.hypot(p.x-oldX,p.z-oldZ);
 settle(s,dt);
 if(!s.escape&&!s.mine&&p.x>=EXIT_X&&s.cutSerial>0){s.done=true;p.vx=p.vy=p.vz=0;}
}

const bearingRibs=Object.freeze([17,18,19].map(x=>Object.freeze({x,y:9,z:7})));
const bearingRibIds=new Set(bearingRibs.map(({x,y,z})=>cellId(x,y,z)));
const bearingTilt=[0,.065,.18,.69];
// Small pockets sit on the edges of the cut. Only the loaded lip crumbles
// when its rib gives way. The clay and sand then settle in the same terrain.
const sandShelves=[
 [[19,8,6]],
 [[20,8,8],[21,8,8]],
 [[21,8,6],[22,8,6],[22,8,8],[23,8,8],
  [24,7,6],[24,7,7],[24,7,8],[24,9,6],[24,9,7],[24,9,8],
  [25,7,6],[25,7,7],[25,7,8],[25,9,6],[25,9,7],[25,9,8]],
];

export const ESCAPE_LAYOUT=Object.freeze({
 start:{x:4.7,y:10.61,z:7.5}, hinge:{x:17,y:10,z:7.5,length:6.2,width:3,thickness:.46},
 bearing:bearingRibs[0],bearingRibs,spring:{x:26,y:4,z:7,height:3}, exit:49.95,
 shoulder:{x0:23,x1:27,z:9,floor:6,stairZ:12,steps:[[27,29,7],[29,31,8],[31,33,9],[33,36,10]]},
 upper:{y:10,z0:5,z1:12}, lower:{y:4,z0:5,z1:9}, stream:{x:26,x1:48.8,z0:6,z1:9},
});

function escapeTerrain(){
 const grid=new Uint8Array(WIDTH*DEPTH*HEIGHT);
 const fill=(x0,x1,y0,y1,z0,z1,type)=>{
  for(let x=x0;x<x1;x++)for(let y=y0;y<y1;y++)for(let z=z0;z<z1;z++)grid[cellId(x,y,z)]=type;
 };
 fill(0,WIDTH,0,19,0,DEPTH,STONE);
 // A working passage on the high side and the lower overflow channel.
 fill(1,50,10,14,5,12,AIR);
 fill(2,9,14,16,6,11,AIR);
 fill(6,9,13,14,4,12,AIR);
 fill(10,15,10,13,5,12,SOIL);
 // Solid bedrock keeps a sustained downward cut from burying the drill below the stream.
 fill(16,39,3,4,4,10,BEDROCK);
 fill(16,25,4,10,6,9,AIR);
 fill(25,39,4,10,6,9,AIR);
 fill(25,27,4,10,6,9,SOIL);
 const {spring}=ESCAPE_LAYOUT;
 fill(25,27,spring.y,spring.y+spring.height,6,9,INLET);
 // A low gutter beside the trench stays clear beneath the sand shelves.
 fill(17,26,4,5,5,6,AIR);
 fill(39,45,0,7,6,9,BEDROCK);
 fill(45,50,0,9,6,9,BEDROCK);
 fill(39,45,7,10,6,9,AIR);
 fill(45,50,9,10,6,9,AIR);
 // The fixed lip gives the player room to stop and turn above the channel.
 fill(16,17,9,10,6,9,BEDROCK);
 // Three clay ribs share the load under the rock slab.
 fill(17,24,9,10,6,9,AIR);
 for(const {x,y,z} of bearingRibs)grid[cellId(x,y,z)]=SUPPORT;
 for(const shelf of sandShelves)for(const [x,y,z] of shelf){
  grid[cellId(x,y,z)]=SUPPORT;
  grid[cellId(x,y+1,z)]=SUPPORT;
 }
 fill(18,23,9,10,9,12,STONE);
 // A continuous rock shelf lets a player step out to the high cut as the slab tips.
 fill(16,20,9,10,8,9,BEDROCK);
 fill(24,28,10,13,6,9,STONE);
 fill(28,31,10,13,5,12,SOIL);
 // The bypass beside the hinge requires its own short cut.
 fill(18,22,10,13,9,12,SOIL);
 // The side opening is two metres above the trench floor. A step on the
 // fallen sand is needed to reach its sill. The stairs beyond it are cut
 // outside the original high passage, which still has its own solid floor.
 const {x0,x1,z,floor:sideFloor}=ESCAPE_LAYOUT.shoulder;
 fill(x0,x1,sideFloor-1,sideFloor,z,14,BEDROCK);
 fill(x0,x1,sideFloor,9,z,14,AIR);
 const {stairZ,steps}=ESCAPE_LAYOUT.shoulder;
 for(const [start,end,height] of steps){
  fill(start,end,height-1,height,stairZ,14,BEDROCK);
  fill(start,end,height,14,stairZ,14,AIR);
 }
 const [topStart,topEnd,topHeight]=steps.at(-1);
 fill(topStart,topEnd,topHeight,14,stairZ-1,14,AIR);
 // The exposed end of the spring is visible from the flooded channel.
 fill(26,35,4,7,4,6,AIR);
 fill(26,29,4,7,5,6,SOIL);
 fill(49,WIDTH,9,19,5,12,AIR);
 fill(50,WIDTH-1,9,19,1,DEPTH-1,AIR);
 return grid;
}

export function createEscapeTrial(){
 const s=createRidge();
 s.grid=escapeTerrain();
 Object.assign(s.player,ESCAPE_LAYOUT.start);
 s.escape={angle:0,tipFrom:0,tipTime:0,supportLost:0,lavaX:1.15,lowerLava:17.5,released:false,waterTime:0,
  waterFront:ESCAPE_LAYOUT.stream.x,waterHeight:4.35,contactTime:0,heat:0,touches:0,
  fell:false,swam:false,foundSandStep:false,usedSideLedge:false,lastExitRoute:null,shortCut:false,cooled:false,finished:null};
 return s;
}

function atEscapeShelf(s,x,z){
 return s.escape&&s.player.y-HALF_HEIGHT>=9.35&&x>=16&&x<20&&z>=7.68&&z<=9.32;
}

function onHinge(s,x,z){
 const h=s.mine?MINE_LAYOUT.hinge:ESCAPE_LAYOUT.hinge;
 return x>=h.x&&Math.abs(z-h.z)<h.width/2;
}
function hingeTop(s,x,z){
 const h=s.mine?MINE_LAYOUT.hinge:ESCAPE_LAYOUT.hinge,a=(s.mine??s.escape).angle;
 if(!onHinge(s,x,z)||x>h.x+h.length*Math.cos(a))return null;
 return h.y-(x-h.x)*Math.tan(a);
}
function hitsHinge(s,x,y,z,r,h){
 const rock=s.mine?MINE_LAYOUT.hinge:ESCAPE_LAYOUT.hinge;
 if(Math.abs(z-rock.z)>=rock.width/2+r)return false;
 const a=(s.mine??s.escape).angle,cos=Math.cos(a),sin=Math.sin(a);
 const length=rock.length/2,thickness=rock.thickness/2;
 const dx=x-rock.x-(cos*length-sin*thickness),dy=y-rock.y+sin*length+cos*thickness;
 const skin=.003;
 return Math.abs(dx)<r+cos*length+sin*thickness-skin
  &&Math.abs(dy)<h+sin*length+cos*thickness-skin
  &&Math.abs(dx*cos-dy*sin)<length+cos*r+sin*h-skin
  &&Math.abs(dx*sin+dy*cos)<thickness+sin*r+cos*h-skin;
}
function escapeSlip(s,p){
 const top=hingeTop(s,p.x,p.z);
 return (s.mine??s.escape).angle>.08&&top!==null&&p.y-HALF_HEIGHT<top+.31&&p.y+HALF_HEIGHT>top
  ?{dx:1,dz:0}:null;
}
export function escapeWaterAt(s,x,z){
 const e=s.escape,w=ESCAPE_LAYOUT.stream;
 if(!e?.released||x<w.x||x>e.waterFront||z<=w.z0||z>=w.z1)return null;
 return e.waterHeight;
}
function lavaChannelOpen(s,x,z,lower){
 const {upper,lower:channel}=ESCAPE_LAYOUT,region=lower?channel:upper;
 const openHinge=!lower&&s.escape.angle>.10&&x<24&&onHinge(s,x,z);
 return !openHinge&&!solid(s,Math.floor(x),region.y,Math.floor(z));
}
function advanceLava(s,front,target,lower){
 const region=lower?ESCAPE_LAYOUT.lower:ESCAPE_LAYOUT.upper;
 for(let x=Math.floor(front);x<=Math.floor(target);x++){
  let open=false;
  for(let z=region.z0;z<region.z1;z++){
   if(lavaChannelOpen(s,x+.5,z+.5,lower)){open=true;break;}
  }
  if(!open)return Math.max(front,x-.001);
 }
 return target;
}

export function escapeLavaAt(s,x,z,lower=false){
 const e=s.escape,{upper,hinge,lower:channel}=ESCAPE_LAYOUT,region=lower?channel:upper;
 const start=lower?hinge.x:1,front=lower?e.lowerLava:e.lavaX;
 if(x<start||x>=front||z<=region.z0||z>=region.z1)return null;
 if(lower&&(e.angle<=.50||e.lavaX<hinge.x))return null;
 if(!lavaChannelOpen(s,x,z,lower))return null;
 return region.y+.31;
}
function heatTouches(s,p){
 for(const lower of [false,true])for(const x of [p.x-RADIUS,p.x+RADIUS]){
  const height=escapeLavaAt(s,x,p.z,lower);
  if(height!==null&&p.y-HALF_HEIGHT<height&&p.y+HALF_HEIGHT>height-.53)return true;
 }
 return false;
}
export const MINE_LAYOUT=Object.freeze({
 start:{x:5.15,y:17.61,z:7.5},
 hinge:{x:10.9,y:17,z:7.5,length:9.2,width:4.3,thickness:.58},
 spring:{x:17,y:17,z:3},seal:{x:16,z:3,levels:[17,18,19]},
 heat:{x:9,y:17,z:10},
});
const mineSupports=[[11,16,7],[12,16,7],[13,16,7]];
const miningRibs=new Set(mineSupports.map(([x,y,z])=>cellId(x,y,z)));
const FILL=4;

export function createMineTrial(){
 const s=createRidge();
 const {grid}=s;
 grid.fill(BEDROCK);
 function fill(x0,x1,y0,y1,z0,z1,type){
  for(let y=y0;y<y1;y++)for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++)grid[cellId(x,y,z)]=type;
 }
 fill(2,57,4,21,1,14,STONE);
 fill(2,11,17,21,2,14,AIR);
 // Back out to daylight without ending the run or replacing the dug volume.
 for(let x=3;x<=7;x++){
  const floorY=24-x;
  fill(x,x+1,17,Math.min(21,floorY),10,13,STONE);
  fill(x,x+1,floorY,HEIGHT,10,13,AIR);
 }
 fill(11,26,9,21,5,11,AIR);
 fill(11,24,17,21,2,6,AIR);
 fill(20,36,8,20,2,13,AIR);
 fill(31,56,4,19,2,13,AIR);
 // The ledge on the water side reaches around the rock above the dry drop.
 fill(19,24,10,16,2,6,STONE);
 fill(22,27,8,14,2,5,STONE);
 fill(25,31,8,11,2,5,STONE);
 fill(12,16,16,17,5,6,STONE);
 fill(15,16,17,21,2,5,SOIL);
 fill(16,17,17,21,2,5,STONE);
 for(const y of MINE_LAYOUT.seal.levels)for(const z of [2,3,4])grid[cellId(16,y,z)]=INLET;
 fill(11,12,17,20,6,9,SOIL);
 for(const [x,y,z] of mineSupports)grid[cellId(x,y,z)]=SUPPORT;
 // Loose deposits spill over the ledge once the ribs let go. The lower
 // wall has soft seams so a slide can be steered into a side bore.
 fill(13,18,16,17,5,6,SUPPORT);
 fill(14,19,16,17,9,10,SUPPORT);
 fill(13,18,17,19,5,6,SAND);
 fill(14,19,17,19,9,10,SAND);
 fill(10,11,16,17,10,11,AIR);
 fill(11,13,9,15,10,11,STONE);
 fill(13,15,9,13,10,11,STONE);
 fill(15,17,9,11,10,11,STONE);
 fill(18,23,10,14,10,11,SOIL);
 fill(16,23,10,14,11,12,SOIL);
 fill(22,24,11,15,7,9,SOIL);
 fill(27,30,8,13,5,9,SOIL);
 fill(31,36,4,8,6,10,SAND);
 fill(37,44,4,11,3,7,SOIL);
 for(const [x,y,z,length] of [[17,12,12,4],[20,11,10,6],[23,14,4,4],[34,6,9,8],[41,5,6,7]]){
  for(let i=0;i<length;i++)grid[cellId(x+i,y-Math.floor(i/3),z+(i%3===2?1:0))]=ORE;
 }
 Object.assign(s.player,MINE_LAYOUT.start,{jumpCount:0,jumpHeld:false,grounded:true,nextJumpAt:0,
  jumpRestRelease:false,dashMomentum:false});
 s.mine={angle:0,supports:0,water:new Map(),lava:new Map(),waterStarted:false,lavaStarted:false,
  liquidClock:0,liquidTick:0,heatTime:0,drillHeat:0,recoil:null,samples:0,quenched:0,lastCooling:null,minY:s.player.y,wet:false};
 return s;
}

function mineLiquidSurface(s,field,p){
 const x=Math.floor(p.x),z=Math.floor(p.z);
 for(let y=Math.floor(p.y+HALF_HEIGHT);y>=Math.max(1,Math.floor(p.y-HALF_HEIGHT-.35));y--){
  const amount=field.get(cellId(x,y,z));
  if(amount)return y+amount/FILL;
 }
 return null;
}

function mineFluidPass(s,liquid,other,source,hot){
 const m=s.mine;
 const level=id=>liquid.get(id)??0;
 function clear(x,y,z){
  return x>1&&x<WIDTH-1&&z>0&&z<DEPTH-1&&y>0&&y<HEIGHT-1
   &&!solid(s,x,y,z)&&!hitsHinge(s,x+.5,y+.5,z+.5,.42,.43);
 }
 if(source&&clear(source.x,source.y,source.z)){
  const id=cellId(source.x,source.y,source.z);
  liquid.set(id,FILL);
 }
 const direction=m.liquidTick%4;
 const sides=[[1,0],[0,-1],[-1,0],[0,1]];
 const list=[...liquid.keys()].sort((a,b)=>a-b);
 function transfer(from,x,y,z,requested){
  if(requested<=0||!clear(x,y,z))return 0;
  const to=cellId(x,y,z);
  if(other.has(to)){
   const lavaCell=hot?from:to;
   const place=coords(lavaCell),p=s.player;
   // Solidification never places a rock through the avatar.
   if(Math.abs(p.x-place.x-.5)<.86&&Math.abs(p.y-place.y-.5)<1.12&&Math.abs(p.z-place.z-.5)<.86)return 0;
   const waterCell=hot?to:from;
   const waterField=hot?other:liquid,lavaField=hot?liquid:other;
   const left=(waterField.get(waterCell)??0)-1;
   if(left>0)waterField.set(waterCell,left);else waterField.delete(waterCell);
   lavaField.delete(lavaCell);
   s.grid[lavaCell]=STONE;
   m.quenched++;
   m.lastCooling={...place,at:s.time};
   s.revision++;
   return hot?0:1;
  }
  const amount=Math.min(requested,level(from),FILL-level(to));
  if(!amount)return 0;
  liquid.set(to,level(to)+amount);
  const left=level(from)-amount;
  if(left)liquid.set(from,left);else liquid.delete(from);
  return amount;
 }
 for(const id of list){
  if(!level(id))continue;
  const {x,y,z}=coords(id);
  transfer(id,x,y-1,z,level(id));
  for(let i=0;i<4&&level(id);i++){
   const [dx,dz]=sides[(i+direction)%4],nx=x+dx,nz=z+dz;
   const down=clear(nx,y-1,nz);
   const spread=Math.floor((level(id)-level(cellId(nx,y,nz)))/2);
   transfer(id,nx,y,nz,down?Math.min(2,level(id)):spread);
  }
 }
}

function mineRecoil(s,p){
 for(const distance of [.7,1.15,1.65]){
  for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1],[.707,.707],[-.707,.707],[-.707,-.707],[.707,-.707]]){
   const x=p.x+dx*distance,z=p.z+dz*distance;
   // Use the actual floor and open body space throughout the nudge.
   const top=floor(s,x,p.y+.45,z,2);
   if(top<1||top<p.y-HALF_HEIGHT-.5||top>p.y-HALF_HEIGHT+.42)continue;
   const y=top+HALF_HEIGHT+.01;
   if(blocked(s,x,y,z)||mineLiquidSurface(s,s.mine.lava,{x,y,z})!==null)continue;
   let clear=true;
   for(let advance=.2;advance<distance;advance+=.2){
    if(blocked(s,p.x+dx*advance,p.y+.19,p.z+dz*advance)){clear=false;break;}
   }
   if(clear)return {x:dx*4.8,z:dz*4.8,remaining:distance/4.8};
  }
 }
 return null;
}

export function tickMineTrial(s,input,dt=STEP){
 const m=s.mine,p=s.player;
 const lost=mineSupports.reduce((sum,[x,y,z])=>sum+Number(solid(s,x,y,z)!==SUPPORT),0);
 if(lost>m.supports){
  // Soil left under the ledge determines the angle and which pockets fall.
  for(let x=13;x<19;x++)for(const z of [5,9]){
   if(lost<3&&(z!==5||x>=14+lost))continue;
   const id=cellId(x,16,z);
   if(s.grid[id]!==SUPPORT)continue;
   s.grid[id]=SAND;
   wake(s,x,16,z);
   s.revision++;
  }
  m.supports=lost;
 }
 m.angle=smooth(m.angle,[0,.12,.29,.72][lost],5.8,dt);
 const seal=MINE_LAYOUT.seal;
 m.waterStarted ||= seal.levels.some(y=>[seal.z-1,seal.z,seal.z+1].some(z=>!solid(s,seal.x,y,z)));
 m.lavaStarted ||= p.x>=8.35;
 m.liquidClock+=dt;
 if(m.liquidClock>=.09){
  m.liquidClock-=.09;
  m.liquidTick++;
  if(m.waterStarted)mineFluidPass(s,m.water,m.lava,MINE_LAYOUT.spring,false);
  if(m.lavaStarted&&m.liquidTick%2===0)mineFluidPass(s,m.lava,m.water,MINE_LAYOUT.heat,true);
 }
 m.heatTime=Math.max(0,m.heatTime-dt);
 m.drillHeat=Math.max(0,m.drillHeat-dt);
 const danger=mineLiquidSurface(s,m.lava,p);
 if(danger!==null&&p.y-HALF_HEIGHT<danger&&!m.heatTime){
  m.heatTime=1.15;m.drillHeat=.52;
  m.recoil=mineRecoil(s,p);
  p.vy=Math.max(4.8,p.vy);
 }
 tickRidge(s,m.drillHeat?{...input,dig:false}:input,dt);
 if(m.recoil&&(m.recoil.remaining-=dt)<=0)m.recoil=null;
 m.minY=Math.min(m.minY,p.y);
 const water=mineLiquidSurface(s,m.water,p);
 m.wet=water!==null&&p.y-HALF_HEIGHT<water;
}

export function tickEscapeTrial(s,input,dt=STEP){
 const e=s.escape,p=s.player;
 if(e.finished)return;
 const {spring,hinge,upper,exit,stream}=ESCAPE_LAYOUT;
 const lost=bearingRibs.reduce((count,{x,y,z})=>count+Number(solid(s,x,y,z)!==SUPPORT),0);
 if(lost>e.supportLost){
  for(const shelf of sandShelves.slice(e.supportLost,lost))for(const [x,lip,z] of shelf)for(const y of [lip,lip+1]){
   const id=cellId(x,y,z);
   if(s.grid[id]!==SUPPORT)continue;
   // The loose shelf collapses as a real mass and can be dug out again.
   s.grid[id]=SAND;
   wake(s,x,y,z);
   s.revision++;
  }
  e.supportLost=lost;
  e.tipFrom=e.angle;
  e.tipTime=0;
 }
 if(lost){
  e.tipTime+=dt;
  const t=clamp(e.tipTime/(lost===bearingRibs.length ? .79 : .30),0,1);
  e.angle=e.tipFrom+(bearingTilt[lost]-e.tipFrom)*t*t*(3-2*t);
 }
 if(!e.released){
  // Water can escape from any opening in the tall blue seal, including
  // one drilled from the top of the debris.
  for(let y=spring.y;y<spring.y+spring.height;y++){
   if(!solid(s,spring.x,y,spring.z)){e.released=true;break;}
  }
 }
 if(e.released){
  e.waterTime+=dt;
  e.waterFront=Math.min(stream.x1,stream.x+e.waterTime*8.9);
  e.waterHeight=4.35+Math.min(5.29,e.waterTime*2.20);
 }
 // The upper tongue only rises into passages which the terrain leaves open.
 if(p.x>=7.8||e.lavaX>1.15)e.lavaX=advanceLava(s,e.lavaX,Math.min(exit-.8,e.lavaX+dt*3.05),false);
 if(e.lavaX>=hinge.x&&e.angle>.50){
  const stop=e.released?stream.x-.15:42;
  if(e.lowerLava<stop)e.lowerLava=advanceLava(s,e.lowerLava,Math.min(stop,e.lowerLava+dt*3.45),true);
  else if(e.released)e.lowerLava=stop;
  e.cooled=e.released&&e.lowerLava>=stream.x-.28;
 }
 e.contactTime=Math.max(0,e.contactTime-dt);
 e.heat=Math.max(0,e.heat-dt);
 if(e.contactTime===0&&heatTouches(s,p)){
  e.touches++;e.contactTime=.85;e.heat=.38;
  p.vx=Math.max(p.vx,4.6);p.vy=Math.max(p.vy,3.3);
 }
 tickRidge(s,e.heat?{...input,dig:false}:input,dt);
 if(e.angle>.48&&p.x>hinge.x&&p.x<28&&p.y<8.8&&p.z>6&&p.z<9)e.fell=true;
 const surface=escapeWaterAt(s,p.x,p.z);
 if(e.fell&&surface!==null&&p.y-HALF_HEIGHT<surface-.12){
  e.swam=true;
  e.lastExitRoute='stream';
 }
 const side=ESCAPE_LAYOUT.shoulder;
 if(e.fell&&p.x>=side.x0-1&&p.x<side.x1){
  if(p.z<side.z&&p.y>5.55&&onSettledSand(s,p))e.foundSandStep=true;
  if(e.foundSandStep&&p.x>=side.x0&&p.z>=side.z&&p.y>=side.floor+HALF_HEIGHT-.06)e.usedSideLedge=true;
 }
 const [topStart,topEnd,topHeight]=side.steps.at(-1);
 if(e.usedSideLedge&&p.x>=topStart&&p.x<topEnd&&p.z>=side.stairZ&&p.y>=topHeight+HALF_HEIGHT-.06)
  e.lastExitRoute='sand-ledge';
 if(p.x>24&&p.y>upper.y&&p.z>=9.15&&!e.fell)e.shortCut=true;
 if(p.x>=exit&&p.x<52.2&&p.y>9.18&&p.y<13.4&&p.z>5.42&&p.z<11.60&&s.cutSerial>0){
  e.finished=e.lastExitRoute??(e.shortCut?'high':'ridge');
  s.done=true;p.vx=p.vy=p.vz=0;
 }
}


import {GLIDER_TIP,GLIDER_WHEEL,beginGroundContact,rollToStop,setWheelsOnGround,slideToStop} from './valley-glide-contact.mjs?v=121qq';

export {GLIDER_TIP};
export const VALLEY={x0:-46,x1:282,z0:-18,z1:143,step:1};
export const NEAR_TERRACE={x0:82,x1:113,z0:44,z1:69};
export const FAR_TERRACE={x0:176,x1:238,z0:65,z1:105};
export const RIDGE_CREST=134;
export const GLIDER_CLEARANCE=GLIDER_WHEEL.radius-GLIDER_WHEEL.y;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const smooth=(v,a,b)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const band=(v,a,b,c,d)=>smooth(v,a,b)*(1-smooth(v,c,d));
const mix=(a,b,t)=>a+(b-a)*t;
const inside=(r,x,z)=>x>=r.x0&&x<=r.x1&&z>=r.z0&&z<=r.z1;
const TAKEOFF={start:-22,end:12};

export function valleyLandscape(x,z){
  const folds=Math.sin(x*.06+z*.058)*2.65+Math.sin(z*.17-x*.118)*.9+Math.cos((x-z)*.13)*.84;
  let height=8.5+folds+16*band(z,-22,-7,18,37)+19*band(z,100,119,142,162);
  height+=23.5*(1-smooth(x,13,40))*band(z,19,39,74,93);
  const launchGrade=1-clamp((x-TAKEOFF.start)/(TAKEOFF.end-TAKEOFF.start),0,1);
  height+=16.4*launchGrade**1.17*band(z,31,45,67,82);
  height+=23*band(x,78,126,138,162)*band(z,-19,1,123,145);
  height+=14*band(x,147,174,220,247)*band(z,44,68,102,127);
  const near=band(x,63,NEAR_TERRACE.x0,NEAR_TERRACE.x1,128)*band(z,33,NEAR_TERRACE.z0,NEAR_TERRACE.z1,79);
  height=mix(height,24.9,near);
  const far=band(x,162,FAR_TERRACE.x0,FAR_TERRACE.x1,252)*band(z,53,FAR_TERRACE.z0,FAR_TERRACE.z1,119);
  return mix(height,23.1,far);
}

export function sampleValleyGround(x,z,area,landscape){
  const px=clamp(x,area.x0,area.x1-.00001),pz=clamp(z,area.z0,area.z1-.00001);
  const col=Math.floor(px),row=Math.floor(pz),u=px-col,v=pz-row;
  const a=landscape(col,row),b=landscape(col+1,row),c=landscape(col,row+1),d=landscape(col+1,row+1);
  return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}

export function valleyGround(x,z){
  return sampleValleyGround(x,z,VALLEY,valleyLandscape);
}

export function risingAir(x,y,z){
  const core=83+5*Math.sin((x-40)*.028);
  const across=1-smooth(Math.abs(z-core),7,21);
  const altitude=1-smooth(y,39,59);
  return band(x,27,46,105,137)*across*altitude*3.95;
}

export function makeValleyGlide(){
  const x=TAKEOFF.start,z=55;
  return {x,y:valleyGround(x,z)+GLIDER_CLEARANCE,z,heading:0,pitch:0,bank:0,speed:0,
    rise:0,wind:0,phase:'ready',crossed:false,time:0};
}

export function launchValleyGlide(s){
  if(s.phase!=='ready')return;
  s.phase='launching';
}

const classicCourse={
  bounds:VALLEY,ground:valleyGround,lift:risingAir,takeoffEnd:TAKEOFF.end,
  landing(s,x,z){
    if(inside(NEAR_TERRACE,x,z))return 'near';
    return s.crossed&&inside(FAR_TERRACE,x,z)?'far':null;
  },
};

function runDownSlope(s,dt,course){
  s.time+=dt;
  if(course.alignLaunch)s.heading*=Math.exp(-dt*2.2);
  const c=Math.cos(s.heading),sin=Math.sin(s.heading),ground=course.ground;
  const down=ground(s.x,s.z)-ground(s.x+.45*c,s.z+.45*sin);
  const push=s.speed<(course.alignLaunch?5.5:4)?(course.alignLaunch?2.8:2.1):0;
  s.speed=Math.max(0,s.speed+(9.8*down/.45+push-.32)*dt);
  s.x+=s.speed*c*dt;
  s.z+=s.speed*sin*dt;
  s.y=ground(s.x,s.z)+GLIDER_CLEARANCE;
  const rollingPitch=clamp(-down/.45,-.29,.06);
  const rotation=mix(rollingPitch,.065,smooth(s.x,course.takeoffEnd-8.5,course.takeoffEnd-1.7));
  s.pitch=mix(s.pitch,rotation,1-Math.exp(-dt*7));
  if(course.physicalLanding){
    setWheelsOnGround(s,ground);
    s.wheelDistance=(s.wheelDistance??0)+s.speed*dt;
  }
  if(s.x>=course.takeoffEnd&&s.speed>=12)s.phase='flying';
}

export function tickValleyGlide(s,{side=0,nose=0}={},dt=1/120,course=classicCourse){
  const {ground,bounds}=course;
  if(s.phase==='launching'){runDownSlope(s,dt,course);return;}
  if(s.phase==='sliding'){slideToStop(s,dt,course);return;}
  if(s.phase==='rollout'){
    if(course.physicalLanding){rollToStop(s,dt,course);return;}
    s.time+=dt;
    const response=1-Math.exp(-dt*5);
    s.pitch=mix(s.pitch,0,response);s.bank=mix(s.bank,0,response);
    s.x+=Math.cos(s.heading)*s.speed*dt;
    s.z+=Math.sin(s.heading)*s.speed*dt;
    s.y=ground(s.x,s.z)+GLIDER_CLEARANCE;
    s.speed=Math.max(0,s.speed-25*dt);
    if(s.speed===0)s.phase=s.landing;
    return;
  }
  if(s.phase!=='flying')return;
  if(course.wheelInGoal)s.flightSeconds+=dt;
  const from=course.physicalLanding?{x:s.x,y:s.y,z:s.z,heading:s.heading,pitch:s.pitch,bank:s.bank}:null;
  const response=1-Math.exp(-dt*3.6);
  s.time+=dt;
  s.bank=mix(s.bank,clamp(side,-1,1)*.68,response);
  s.pitch=mix(s.pitch,clamp(nose,-1,1)*.23,response);
  s.heading+=Math.tan(s.bank)*9.8/Math.max(10,s.speed)*dt;
  const stall=clamp((11-s.speed)/3.5,0,1);
  const descent=s.speed*(-.089+s.pitch*.66)-stall*3.1-Math.abs(s.bank)*.55;
  const drag=.82+.0028*(s.speed-16)**2+Math.abs(s.bank)*.68+Math.max(0,s.pitch)*1.45;
  s.speed=clamp(s.speed+(-9.8*descent/Math.max(8,s.speed)-drag)*dt,7,29);
  const air=s.weather?.(s.x,s.y,s.z,s.time);
  s.wind=air?air.y:course.lift(s.x,s.y,s.z);
  s.rise=descent+s.wind;
  const vx=Math.cos(s.heading)*s.speed+(air?.x??0),vz=Math.sin(s.heading)*s.speed+(air?.z??0);
  if(air){s.air=air;s.groundVX=vx;s.groundVZ=vz;}
  const nextX=s.x+vx*dt,nextZ=s.z+vz*dt;
  const nextY=s.y+s.rise*dt;
  if(from){
    Object.assign(s,{x:nextX,y:nextY,z:nextZ});
    if(nextX>RIDGE_CREST+9)s.crossed=true;
    if(nextX>bounds.x1-9||nextX<bounds.x0+8||nextZ>bounds.z1-6||nextZ<bounds.z0+6)s.phase='outside';
    else beginGroundContact(s,from,course);
    return;
  }
  const floor=ground(nextX,nextZ)+GLIDER_CLEARANCE;
  let wingFloor=-Infinity;
  for(const side of [-1,1]){
    const {x,y,z}=GLIDER_TIP;
    const ry=y*Math.cos(s.bank)-side*z*Math.sin(s.bank),rz=y*Math.sin(s.bank)+side*z*Math.cos(s.bank);
    const fx=x*Math.cos(s.pitch)-ry*Math.sin(s.pitch),fy=x*Math.sin(s.pitch)+ry*Math.cos(s.pitch);
    const wx=nextX+fx*Math.cos(s.heading)-rz*Math.sin(s.heading);
    const wz=nextZ+fx*Math.sin(s.heading)+rz*Math.cos(s.heading);
    wingFloor=Math.max(wingFloor,ground(wx,wz)-fy);
  }
  const wingContact=nextY<wingFloor;
  Object.assign(s,{x:nextX,y:nextY,z:nextZ});
  if(nextX>RIDGE_CREST+9)s.crossed=true;
  if(nextX>bounds.x1-9||nextX<bounds.x0+8||nextZ>bounds.z1-6||nextZ<bounds.z0+6){
    s.phase='outside';
    return;
  }
  if(nextY>floor&&!wingContact)return;
  s.y=Math.max(floor,wingFloor,nextY);
  const angle=ground(nextX+Math.cos(s.heading)*1.5,nextZ+Math.sin(s.heading)*1.5)-ground(nextX,nextZ);
  const landable=!wingContact&&Math.abs(s.bank)<.30&&Math.abs(angle)<.30&&s.rise> -3.5&&s.speed<23;
  s.landing=landable?course.landing(s,nextX,nextZ):null;
  s.phase=s.landing?'rollout':'stopped';
  if(!s.landing){s.speed=0;s.contact=wingContact?'wing':landable?'off-field':'rough';}
}

export const GLIDER_WHEEL={x:.31,y:-1.23,z:.43,radius:.15,width:.088};
export const GLIDER_TIP={x:-.77,y:1.1,z:2.56};
export const LANDING_BRAKE=10;
export const LEVEL_BANK=.30, MAX_TOUCHDOWN_SINK=4;

const tires=[-1,1].map(sign=>[-1,1].flatMap(edge=>{
  const {x,y,z,radius,width}=GLIDER_WHEEL;
  return [-1.05,-.52,0,.52,1.05].map(angle=>[
    x+Math.sin(angle)*radius,y-Math.cos(angle)*radius,sign*z+edge*width/2,
  ]);
}));
const wheels=tires.flat();

const frame=[
  [1.74,1.38,0],[-1.25,1.19,0],[.28,1.75,0],[.02,-.92,0],
  ...[-1,1].flatMap(sign=>[
    [GLIDER_TIP.x,GLIDER_TIP.y,sign*GLIDER_TIP.z],
    [.57,1.48,sign*1.21],[-1.6,1.18,sign*1.26],[-1.185,1.14,sign*1.91],
  ]),
];

const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const unit=[0,1,0];

function support(ground,s,points){
  const cb=Math.cos(s.bank),sb=Math.sin(s.bank),cp=Math.cos(s.pitch),sp=Math.sin(s.pitch);
  const ch=Math.cos(s.heading),sh=Math.sin(s.heading);
  let best={height:-Infinity};
  for(const [x,y,z] of points){
    const ry=y*cb-z*sb,rz=y*sb+z*cb;
    const fx=x*cp-ry*sp,fy=x*sp+ry*cp;
    const wx=s.x+fx*ch-rz*sh,wz=s.z+fx*sh+rz*ch;
    const height=ground(wx,wz)-fy;
    if(height>best.height)best={height,x:wx,z:wz};
  }
  return best;
}

function normal(ground,x,z){
  const d=.22;
  const dx=(ground(x+d,z)-ground(x-d,z))/(2*d),dz=(ground(x,z+d)-ground(x,z-d))/(2*d);
  const length=Math.hypot(dx,1,dz);
  return [-dx/length,1/length,-dz/length];
}

function contactAt(ground,s){
  const wheel=support(ground,s,wheels),wing=support(ground,s,frame);
  return wheel.height>=wing.height?{...wheel,wheel:true}:{...wing,wheel:false};
}

export function setWheelsOnGround(s,ground){
  s.y=support(ground,s,wheels).height;
}

function traceContact(ground,from,s){
  let lo=0,hi=1,hit=contactAt(ground,s);
  if(s.y>=hit.height)return null;
  // Keep the first point of contact even when this step crosses a steep face.
  const keys=['x','y','z','heading','pitch','bank'];
  const pose={};
  for(let i=0;i<8;i++){
    const t=(lo+hi)/2;
    for(const key of keys)pose[key]=mix(from[key],s[key],t);
    if(pose.y>=contactAt(ground,pose).height)lo=t;else hi=t;
  }
  for(const key of keys)s[key]=mix(from[key],s[key],hi);
  hit=contactAt(ground,s);
  s.y=hit.height;
  return hit;
}

function recordGoalContact(s,hit,course){
  if(!course.wheelInGoal||!hit.wheel||s.goalContact)return;
  let point=hit;
  if(!course.wheelInGoal(hit.x,hit.z)){
    // Two level wheels can touch together on opposite sides of the painted line.
    point=null;
    for(const tire of tires){
      const p=support(course.ground,s,tire);
      if(hit.height-p.height<=.005&&course.wheelInGoal(p.x,p.z)){point=p;break;}
    }
  }
  if(point){s.goalContact={x:point.x,z:point.z};s.landing='arrived';s.contact='wheels';}
}
export function beginGroundContact(s,from,course){
  const hit=traceContact(course.ground,from,s);
  if(!hit)return;
  const n=normal(course.ground,hit.x,hit.z),ch=Math.cos(s.heading),sh=Math.sin(s.heading);
  const incoming=[s.groundVX??ch*s.speed,s.rise,s.groundVZ??sh*s.speed];
  const inward=incoming[0]*n[0]+incoming[1]*n[1]+incoming[2]*n[2];
  const groundSpeed=Math.hypot(incoming[0],incoming[2]);
  let fault=null;
  if(!hit.wheel)fault='strike';
  else if(n[1]<=.98)fault='slope';
  else if(Math.abs(s.bank)>=LEVEL_BANK)fault='bank';
  else if(inward<=-MAX_TOUCHDOWN_SINK)fault='impact';
  if(course.wheelInGoal){
    s.touchdown={x:hit.x,z:hit.z,fault,bank:s.bank,impactSpeed:Math.max(0,-inward)};
  }
  const rolling=!fault&&(course.wheelInGoal||groundSpeed<24);
  s.wind=0;
  if(rolling){
    if(s.weather){s.track=Math.atan2(incoming[2],incoming[0]);s.speed=groundSpeed;}
    if(course.wheelInGoal){
      recordGoalContact(s,hit,course);
      if(s.goalContact)Object.assign(s.touchdown,s.goalContact);
    }else s.landing=course.landing(s,s.x,s.z);
    s.contact=s.landing?'wheels':'off-field';
    s.phase='rollout';
  }else{
    const impulse=Math.min(0,inward);
    s.motion=incoming.map((v,i)=>(v-n[i]*impulse)*.72);
    s.speed=Math.hypot(s.motion[0],s.motion[2]);
    s.landing=null;
    s.contact=hit.wheel?'rough':'wing';
    s.phase='sliding';
  }
}

function followGrade(s,ground,dt){
  const [nx,ny,nz]=normal(ground,s.x,s.z);
  const ch=Math.cos(s.heading),sh=Math.sin(s.heading);
  const pitch=clamp(Math.atan2(-nx*ch-nz*sh,ny),-.45,.45);
  const bank=clamp(Math.atan2(nx*-sh+nz*ch,ny),-.35,.35);
  const blend=1-Math.exp(-dt*6);
  s.pitch=mix(s.pitch,pitch,blend);
  s.bank=mix(s.bank,bank,blend);
}

export function rollToStop(s,dt,course){
  s.time+=dt;
  const distance=(s.speed+Math.max(0,s.speed-LANDING_BRAKE*dt))*dt/2;
  const track=s.track??s.heading;
  s.x+=Math.cos(track)*distance;
  s.z+=Math.sin(track)*distance;
  if(s.weather)s.heading+=Math.atan2(Math.sin(track-s.heading),Math.cos(track-s.heading))*(1-Math.exp(-dt*3));
  s.wheelDistance=(s.wheelDistance??0)+distance;
  followGrade(s,course.ground,dt);
  const hit=contactAt(course.ground,s);
  s.y=hit.height;
  s.speed=Math.max(0,s.speed-LANDING_BRAKE*dt);
  recordGoalContact(s,hit,course);
  if(!hit.wheel){
    if(!s.goalContact)s.landing=null;
    if(course.wheelInGoal)s.strike={x:hit.x,z:hit.z,fault:'strike'};
    s.contact='wing';
    s.motion=[Math.cos(s.heading)*s.speed,0,Math.sin(s.heading)*s.speed];
    s.phase='sliding';
  }else if(s.speed===0)s.phase=s.landing??'stopped';
}

export function slideToStop(s,dt,course){
  s.time+=dt;
  const v=s.motion;
  const from={...s};
  v[1]-=9.8*dt;
  s.x+=v[0]*dt;s.y+=v[1]*dt;s.z+=v[2]*dt;
  followGrade(s,course.ground,dt);
  const hit=contactAt(course.ground,s);
  const grounded=s.y<=hit.height+.002;
  const n=grounded?normal(course.ground,hit.x,hit.z):unit;
  if(grounded){
    s.y=hit.height;
    const into=Math.min(0,v[0]*n[0]+v[1]*n[1]+v[2]*n[2]);
    for(let i=0;i<3;i++)v[i]-=n[i]*into;
  }
  const speed=Math.hypot(...v);
  const loss=grounded?8.6*n[1]:.25;
  const friction=speed>0?Math.max(0,1-loss*dt/speed):0;
  for(let i=0;i<3;i++)v[i]*=friction;
  if(grounded&&hit.wheel)s.wheelDistance=(s.wheelDistance??0)+Math.hypot(s.x-from.x,s.z-from.z);
  s.speed=Math.hypot(v[0],v[2]);
  if(grounded&&Math.hypot(...v)<.13){s.speed=0;s.phase=s.landing??'stopped';}
  const {x0,x1,z0,z1}=course.bounds;
  if(s.x<x0+5||s.x>x1-5||s.z<z0+5||s.z>z1-5){s.speed=0;s.phase=s.landing??'stopped';}
}

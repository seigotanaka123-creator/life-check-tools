import { openWaveHeight } from './surf-waves.mjs?v=121va';

export function halfpipeCenter(z) {
  return 3.8*Math.sin(-z*.021)+1.6*Math.sin(z*.041);
}

function smoothstep(low, high, x) {
  const t = Math.max(0,Math.min(1,(x-low)/(high-low)));
  return t*t*(3-2*t);
}

function halfpipeProfile(x,z,time,seed,linkedRun) {
  const side=x-halfpipeCenter(z);
  const right=side>0;
  const distance=Math.abs(side);
  const rim=right&&!linkedRun?26:32;
  const section=Math.max(0,Math.min(1,(distance-3)/(rim-3)));
  const shoulder=.74;
  const wing=section<shoulder ? section**2/shoulder : 1-(1-section)**2/(1-shoulder);
  const turn=linkedRun ? smoothstep(101,157,-z)*(1-smoothstep(344,416,-z)) : 0;
  const runWidth=linkedRun?8:0;
  const entranceEdge=linkedRun?smoothstep(146,202,z):smoothstep(70,112,z);
  const edge=(1-smoothstep(31+runWidth+(right?0:14)*turn,79+runWidth+(right?2:25)*turn,distance))
    *smoothstep(-560,-470,z)*(1-entranceEdge);
  const swell=(right?17.4:13.6)+(right?.82:.52)*Math.sin(-z*.067-time*1.1+seed+(right?1.38:0));
  const left=Math.max(0,Math.min(1,(distance-3)/36));
  const leftBank=left<shoulder ? left**2/shoulder : 1-(1-left)**2/(1-shoulder);
  // Carry speed back into the valley on a wide face before the opposite takeoff.
  const returnBank=right ? 12.5*smoothstep(3,60,distance)
    : (8.8+.62*Math.sin(-z*.061-time*1.04+seed))*leftBank;
  const open=openWaveHeight(x,z,time,seed);
  const approach=linkedRun ? 47*smoothstep(-3,141,z) : 18*smoothstep(-15,66,z);
  const valley=1.15+approach+wing*swell*(1-turn)+returnBank*turn+.21*(open-4.9)+.008*z;
  return open+(valley-open)*edge;
}

export function halfpipeHeight(x,z,time,seed) {
  return halfpipeProfile(x,z,time,seed,false);
}

export function halfpipeSpinHeight(x,z,time,seed) {
  return halfpipeProfile(x,z,time,seed,true);
}

const WIND_PERIOD = 212;
export const CLOUD_PRESS_LENGTH = .48;
export const STANDARD_CLOUD_PRESS = Object.freeze({duration:CLOUD_PRESS_LENGTH, peak:.093, depth:.94, radius:8, drift:.54});
export const RIDGE_CLOUD_PRESS = Object.freeze({
  duration:.78, peak:.145, depth:4.65, radius:18, drift:.89, release:.40,
  rebound:Object.freeze({start:.28, peak:.445, lift:.62, drift:.48})
});

function cloudLobe(x,z) {
  return Math.max(0,1-x*x-z*z)**3;
}

export function windCloudWave(x,z,time,seed,strong) {
  const phase=z-windFront(time,seed)+(strong?0:-64);
  const offset=phase-WIND_PERIOD*Math.round(phase/WIND_PERIOD);
  const xCenter=windSide(time,seed);
  const across=x-xCenter-offset*.20;
  const fade=1-smoothstep(-183,-107,z);
  if (strong) return fade*cloudLobe(across/43,offset/61);
  return fade*cloudLobe((across-21)/32,offset/44);
}

function windFront(time,seed) {
  const speed=7.2+1.55*Math.sin(seed*.93);
  return -201-time*speed-25*Math.sin(seed*1.22);
}

function windSide(time,seed) {
  return -43+6*Math.sin(time*.40-2.8+seed*.42);
}

export function windCloudFlow(time,seed) {
  return {x:windSide(time,seed),z:windFront(time,seed),period:WIND_PERIOD};
}

export function cloudPress(time,mark,{duration,peak,depth,release=duration,rebound}=STANDARD_CLOUD_PRESS) {
  const age=time-mark.time;
  const depression=depth*smoothstep(0,peak,age)*(1-smoothstep(peak,release,age));
  const lift=rebound ? rebound.lift*smoothstep(rebound.start,rebound.peak,age)
    *(1-smoothstep(rebound.peak,duration,age)) : 0;
  return mark.strength*(depression-lift);
}

export function cloudPressDrift(time,mark,{duration,drift,peak,rebound}=STANDARD_CLOUD_PRESS) {
  const age=Math.max(0,Math.min(duration,time-mark.time));
  const forward=rebound ? rebound.drift*smoothstep(peak,rebound.peak,age) : 0;
  return age*(drift*(1-age/duration)+forward);
}

export function windHalfpipeHeight(x,z,time,seed) {
  const bank=halfpipeSpinHeight(x,z,time,0);
  const left=-x;
  const landing=smoothstep(51,73,left)*(1-smoothstep(132,174,left))
    *smoothstep(162,221,-z)*(1-smoothstep(465,535,-z));
  const apron=15.2-.143*(left-68)+.016*(z+241);
  return bank+(apron-bank)*landing
    +7.4*windCloudWave(x,z,time,seed,true)+2.4*windCloudWave(x,z,time,seed,false);
}

export function windCloudSink(x,z,time,marks,pressure=STANDARD_CLOUD_PRESS) {
  let sink=0;
  for (const mark of marks) {
    const depth=cloudPress(time,mark,pressure);
    if (depth===0) continue;
    const drift=cloudPressDrift(time,mark,pressure);
    const dx=(x-mark.x-mark.vx*drift)/pressure.radius, dz=(z-mark.z-mark.vz*drift)/pressure.radius;
    sink+=depth*cloudLobe(dx,dz);
  }
  return Math.max(sink,-(pressure.rebound?.lift ?? 0));
}

export const CLOUD_REBOUND_LENGTH = 1.68;

export function reboundFront(age) {
  return age*(116-39*age);
}

export function reboundCloud(x,z,time,mark) {
  const age=time-mark.time;
  if(!mark.returning || age<=0 || age>=CLOUD_REBOUND_LENGTH) return 0;
  const dx=x-mark.x, dz=z-mark.z;
  const sin=Math.sin(mark.heading), cos=Math.cos(mark.heading);
  const along=dx*sin-dz*cos, across=dx*cos+dz*sin;
  const front=reboundFront(age);
  const pulse=smoothstep(.40,.74,age)*(1-smoothstep(1.17,CLOUD_REBOUND_LENGTH,age));
  const distance=along-front;
  const outer=cloudLobe(distance/15,(across-11*age)/25);
  const fringe=cloudLobe((distance+12)/14,(across+17*age)/28);
  return mark.strength*pulse*(6.6*outer+4.55*fringe);
}

export function reboundHalfpipeHeight(x,z,time,seed,marks) {
  const bank=halfpipeSpinHeight(x,z,time,seed);
  const landing=smoothstep(112,135,x)*(1-smoothstep(182,230,x))
    *smoothstep(156,191,-z)*(1-smoothstep(270,324,-z));
  const face=4.6-.109*(x-153)+.114*(z+218);
  let result=bank+(face-bank)*landing;
  for(const mark of marks ?? []) result+=reboundCloud(x,z,time,mark);
  return result;
}

export function valleyForkCenter(z) {
  const along=-z;
  return -10+28*(1-smoothstep(108,223,along))-25*smoothstep(129,380,along)+2.8*Math.sin((along-146)*.024);
}

export function valleyForkJoin(z) {
  return smoothstep(106,160,-z)*(1-smoothstep(681,825,-z));
}

export function valleyForkHeight(x,z,time,seed) {
  const bank=halfpipeSpinHeight(x,z,time,seed);
  const join=valleyForkJoin(z);
  if(join===0) return bank;
  const along=-z;
  const wideBase=9.7-18*smoothstep(154,345,along)-3.6*smoothstep(160,385,along);
  const wide=wideBase+7.1*smoothstep(10,85,Math.abs(x-43));
  const side=x-valleyForkCenter(z);
  const depth=19.8-6.7*smoothstep(302,396,along);
  const u=Math.min(1,Math.max(0,(-side-4)/39));
  const edge=u<.72 ? u*u/.72 : 1-(1-u)**2/.28;
  const trough=wideBase-9+(side<0 ? depth*edge : 9*smoothstep(3,58,side));
  const branch=(1-smoothstep(35,71,side))*(1-smoothstep(44,134,-side));
  const floor=wide+(trough-wide)*branch;
  const left=-x;
  const landing=smoothstep(105,125,left)*(1-smoothstep(155,194,left))
    *smoothstep(293,323,along)*(1-smoothstep(366,414,along));
  const runout=wideBase+12.6-.14*(left-118)+.06*(z+341);
  return bank+(floor+(runout-floor)*landing-bank)*join;
}

// Keep the rendered bank, contact surface and landing effects on the same profile.
export const HALFPIPE_GLSL = `
  float halfpipeSide(vec2 p){
    return p.x-(3.8*sin(-p.y*.021)+1.6*sin(p.y*.041));
  }
  float halfpipeTurn(vec2 p,bool linkedRun){
    return linkedRun ? smoothstep(101.,157.,-p.y)*(1.-smoothstep(344.,416.,-p.y)) : 0.;
  }
  float halfpipeEdge(vec2 p,float side,float turn,bool linkedRun){
    bool right=side>0.;
    float runWidth=linkedRun?8.:0.;
    float entranceEdge=linkedRun?smoothstep(146.,202.,p.y):smoothstep(70.,112.,p.y);
    return (1.-smoothstep(31.+runWidth+(right?0.:14.)*turn,79.+runWidth+(right?2.:25.)*turn,abs(side)))
      *smoothstep(-560.,-470.,p.y)*(1.-entranceEdge);
  }
  float halfpipeProfile(vec2 p,float time,float seed,bool linkedRun){
    float side=halfpipeSide(p), distanceToCenter=abs(side);
    bool right=side>0.;
    float rim=right&&!linkedRun?26.:32.;
    float section=clamp((distanceToCenter-3.)/(rim-3.),0.,1.);
    float shoulder=.74;
    float over=1.-section;
    float wing=section<shoulder ? section*section/shoulder : 1.-over*over/(1.-shoulder);
    float swell=(right?17.4:13.6)+(right?.82:.52)*sin(-p.y*.067-time*1.1+seed+(right?1.38:0.));
    float left=clamp((distanceToCenter-3.)/36.,0.,1.);
    float leftBank=left<shoulder ? left*left/shoulder : 1.-(1.-left)*(1.-left)/(1.-shoulder);
    float returnBank=right ? 12.5*smoothstep(3.,60.,distanceToCenter)
      : (8.8+.62*sin(-p.y*.061-time*1.04+seed))*leftBank;
    float turn=halfpipeTurn(p,linkedRun);
    float open=openHeight(p,time,seed);
    float approach=linkedRun ? 47.*smoothstep(-3.,141.,p.y) : 18.*smoothstep(-15.,66.,p.y);
    float valley=1.15+approach+mix(wing*swell,returnBank,turn)+.21*(open-4.9)+.008*p.y;
    return mix(open,valley,halfpipeEdge(p,side,turn,linkedRun));
  }
  float halfpipeHeight(vec2 p,float time,float seed){
    return halfpipeProfile(p,time,seed,false);
  }
  float halfpipeSpinHeight(vec2 p,float time,float seed){
    return halfpipeProfile(p,time,seed,true);
  }
  float windCloudLobe(vec2 d){
    float profile=max(0.,1.-dot(d,d));
    return profile*profile*profile;
  }
  vec2 windCloudWaves(vec2 p,float time,float seed){
    float speed=7.2+1.55*sin(seed*.93);
    vec2 phase=p.y+201.+time*speed+25.*sin(seed*1.22)+vec2(0.,-64.);
    vec2 offset=mod(phase+106.,212.)-106.;
    float xCenter=-43.+6.*sin(time*.40-2.8+seed*.42);
    vec2 across=p.x-xCenter-.20*offset;
    float fade=1.-smoothstep(-183.,-107.,p.y);
    return fade*vec2(windCloudLobe(vec2(across.x/43.,offset.x/61.)),
      windCloudLobe(vec2((across.y-21.)/32.,offset.y/44.)));
  }
  float windHalfpipeHeight(vec2 p,float time,float seed,vec2 waves){
    float bank=halfpipeSpinHeight(p,time,0.), left=-p.x;
    float landing=smoothstep(51.,73.,left)*(1.-smoothstep(132.,174.,left))
      *smoothstep(162.,221.,-p.y)*(1.-smoothstep(465.,535.,-p.y));
    float apron=15.2-.143*(left-68.)+.016*(p.y+241.);
    return mix(bank,apron,landing)+dot(waves,vec2(7.4,2.4));
  }
  float reboundCloud(vec2 p,vec4 mark,float heading,float time){
    float age=time-mark.z;
    if(mark.w==0.||age<=0.||age>=1.68) return 0.;
    vec2 shift=p-mark.xy;
    vec2 forward=vec2(sin(heading),-cos(heading));
    float along=dot(shift,forward), across=dot(shift,vec2(-forward.y,forward.x));
    float distance=along-age*(116.-39.*age);
    float outer=windCloudLobe(vec2(distance/15.,(across-11.*age)/25.));
    float fringe=windCloudLobe(vec2((distance+12.)/14.,(across+17.*age)/28.));
    float pulse=smoothstep(.40,.74,age)*(1.-smoothstep(1.17,1.68,age));
    return mark.w*pulse*(6.6*outer+4.55*fringe);
  }
  float reboundBank(vec2 p,float time,float seed){
    float landing=smoothstep(112.,135.,p.x)*(1.-smoothstep(182.,230.,p.x))
      *smoothstep(156.,191.,-p.y)*(1.-smoothstep(270.,324.,-p.y));
    float face=4.6-.109*(p.x-153.)+.114*(p.y+218.);
    return mix(halfpipeSpinHeight(p,time,seed),face,landing);
  }
  float valleyForkCenter(float z){
    float along=-z;
    return -10.+28.*(1.-smoothstep(108.,223.,along))-25.*smoothstep(129.,380.,along)
      +2.8*sin((along-146.)*.024);
  }
  float valleyForkJoin(float z){
    return smoothstep(106.,160.,-z)*(1.-smoothstep(681.,825.,-z));
  }
  float valleyForkHeight(vec2 p,float time,float seed){
    float bank=halfpipeSpinHeight(p,time,seed), join=valleyForkJoin(p.y);
    if(join==0.) return bank;
    float along=-p.y;
    float wideBase=9.7-18.*smoothstep(154.,345.,along)-3.6*smoothstep(160.,385.,along);
    float wide=wideBase+7.1*smoothstep(10.,85.,abs(p.x-43.));
    float side=p.x-valleyForkCenter(p.y);
    float depth=19.8-6.7*smoothstep(302.,396.,along);
    float u=clamp((-side-4.)/39.,0.,1.);
    float edge=u<.72 ? u*u/.72 : 1.-(1.-u)*(1.-u)/.28;
    float trough=wideBase-9.+(side<0. ? depth*edge : 9.*smoothstep(3.,58.,side));
    float branch=(1.-smoothstep(35.,71.,side))*(1.-smoothstep(44.,134.,-side));
    float floor=mix(wide,trough,branch);
    float left=-p.x;
    float landing=smoothstep(105.,125.,left)*(1.-smoothstep(155.,194.,left))
      *smoothstep(293.,323.,along)*(1.-smoothstep(366.,414.,along));
    float runout=wideBase+12.6-.14*(left-118.)+.06*(p.y+341.);
    return mix(bank,mix(floor,runout,landing),join);
  }
  vec2 halfpipeSurface(vec2 p,bool linkedRun){
    float side=halfpipeSide(p), distanceToCenter=abs(side);
    float turn=halfpipeTurn(p,linkedRun);
    float rim=side>0.?mix(linkedRun?32.:26.,55.,turn):mix(32.,39.,turn);
    float bank=halfpipeEdge(p,side,turn,linkedRun)*smoothstep(4.,rim,distanceToCenter);
    float crest=(1.-smoothstep(1.,4.,abs(distanceToCenter-rim)))*(side>0.?1.-turn:1.);
    return vec2(bank,crest);
  }
`;

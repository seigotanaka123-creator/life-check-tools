import { openWaveHeight } from './surf-waves.mjs?v=121va';

export const SLOPESTYLE_START = 74;
const bigWave = { crest:125, climb:45, descent:82, height:14, crown:14 };
const smallWaves = [
  { crest:103, climb:28, descent:45, height:4.3, crown:0 },
  { crest:171, climb:31, descent:48, height:4.6, crown:0 },
  { crest:239, climb:31, descent:47, height:4.8, crown:0 }
];

function smoothstep(low,high,value) {
  const t=Math.max(0,Math.min(1,(value-low)/(high-low)));
  return t*t*(3-2*t);
}

function shoulder(progress,{ crest,climb,descent,height,crown }) {
  const offset=progress-crest;
  if (offset>=0) return height*(1-smoothstep(crown,crown+descent,offset));
  const u=Math.max(0,1+offset/climb);
  const turn=.74;
  return height*(u<turn ? u*u/turn : 1-(1-u)**2/(1-turn));
}

export function slopestyleHeight(x,z,time,seed) {
  const s=SLOPESTYLE_START-z;
  const left=1-smoothstep(10,25,Math.abs(x+24));
  const right=1-smoothstep(10,25,Math.abs(x-24-2.2*Math.sin(s*.03)));
  const fade=(1-smoothstep(43,79,Math.abs(x)))*smoothstep(-47,-16,s)*(1-smoothstep(301,396,s));
  const ocean=openWaveHeight(x,z,time,seed);
  const approach=4.9+13*(1-smoothstep(10,87,s))-.008*Math.max(0,s)+.18*(ocean-4.9);
  const waves=left*shoulder(s,bigWave)+right*smallWaves.reduce((sum,wave)=>sum+shoulder(s,wave),0);
  return ocean+(approach+waves-ocean)*fade;
}

export function slopestyleJumpImpulse(x) {
  return 14.6-5.2*smoothstep(-10,10,x);
}

const lineHighWave = { crest:125, climb:45, descent:79, height:14, crown:11 };
const lineLowWaves = [
  { crest:102, climb:28, descent:42, height:4.4, crown:0 },
  { crest:166, climb:29, descent:44, height:4.7, crown:0 },
  { crest:249, climb:34, descent:39, height:6.3, crown:0 }
];

const windLowWaves = [
  { crest:104, climb:31, descent:82, height:10.4, crown:0 },
  { crest:205, climb:33, descent:86, height:10.8, crown:0 },
  { crest:337, climb:34, descent:71, height:13.1, crown:0 }
];

function windTravel(time) { return (1-Math.cos(time*.32))*.5; }

export function slopestyleCrestX(time,wind) {
  const travel=windTravel(time);
  return -26+(wind===0 ? 16*travel : -3-12*travel);
}

export function slopestyleLongX(s,time,wind=null) {
  const center=-26+31*smoothstep(174,265,s);
  if(wind===null) return center;
  const travel=windTravel(time);
  const shift=wind===0 ? 22*travel : -9-45*travel;
  return center+shift*(1-smoothstep(185,278,s));
}

function shortCenter(s) { return -51-14*smoothstep(163,216,s); }
function thirdCenter(s,wind) { return 27-17*(wind===null?smoothstep(188,239,s):smoothstep(248,325,s)); }
function ribbon(x, center, inner, outer) { return 1-smoothstep(inner,outer,Math.abs(x-center)); }

function longLanding(x,s,time,wind) {
  const driven=wind!==null;
  const approach=smoothstep(135,156,s)*(1-(driven?smoothstep(426,504,s):smoothstep(354,420,s)));
  const thirdShoulder=ribbon(x,thirdCenter(s,wind),8,19)
    *(driven?smoothstep(279,304,s)*(1-smoothstep(334,356,s)):smoothstep(202,220,s)*(1-smoothstep(246,263,s)));
  const width=driven?6*smoothstep(289,343,s):0;
  return ribbon(x,slopestyleLongX(s,time,wind),12+width,25+width)*approach*(1-thirdShoulder);
}

function shortLanding(x,s) {
  return ribbon(x,shortCenter(s),10,24)*smoothstep(132,153,s)*(1-smoothstep(220,267,s));
}

export function slopestyleLandingAt(x,z,time=0,wind=null) {
  const s=SLOPESTYLE_START-z;
  if(longLanding(x,s,time,wind)>.62) return 'long';
  if(wind===null&&shortLanding(x,s)>.62) return 'short';
  return '';
}

function slopestyleContentHeight(x,z,time,seed,wind) {
  const s=SLOPESTYLE_START-z, driven=wind!==null;
  const fade=ribbon(x,0,87,157)*smoothstep(-44,-17,s)*(1-(driven?smoothstep(512,648,s):smoothstep(435,560,s)));
  const ocean=openWaveHeight(x,z,time,seed);
  const approach=4.9+13*(1-smoothstep(10,87,s))-12*smoothstep(181,398,s)+.12*(ocean-4.9);
  const waves=driven ? windLowWaves : lineLowWaves;
  const left=ribbon(x,driven?slopestyleCrestX(time,wind):-26,14,33)*shoulder(s,lineHighWave);
  const right=ribbon(x,26,11,24)*(shoulder(s,waves[0])+shoulder(s,waves[1]));
  const third=ribbon(x,thirdCenter(s,wind),10,24)*shoulder(s,waves[2]);
  const long=16.2-.116*Math.max(0,s-145)+(driven?.076*Math.max(0,s-245)-.023*Math.max(0,s-337):0);
  let height=approach+left+right+third;
  height+=(long-height)*longLanding(x,s,time,wind);
  if(!driven) height+=(16-.24*Math.max(0,s-145)-height)*shortLanding(x,s);
  return ocean+(height-ocean)*fade;
}

export function slopestyleLinesHeight(x,z,time,seed) {
  return slopestyleContentHeight(x,z,time,seed,null);
}

export function slopestyleWindHeight(x,z,time,wind) {
  return slopestyleContentHeight(x,z,time,wind,wind);
}

function shaderWaveArgs({ crest,climb,descent,height,crown }) {
  return [crest,climb,descent,height,crown].map(value=>value.toFixed(1)).join(',');
}

function shaderWave(wave) {
  const args=shaderWaveArgs(wave);
  return `slopestyleShoulder(s,${args})`;
}

export const SLOPESTYLE_GLSL=`
  vec2 slopestyleLanes(float x,float s){
    return 1.-smoothstep(vec2(10.),vec2(25.),abs(vec2(x+24.,x-24.-2.2*sin(s*.03))));
  }
  float slopestyleEdge(float x,float s){
    return (1.-smoothstep(43.,79.,abs(x)))*smoothstep(-47.,-16.,s)*(1.-smoothstep(301.,396.,s));
  }
  float slopestyleShoulder(float s,float crest,float climb,float descent,float height,float crown){
    float offset=s-crest;
    if(offset>=0.)return height*(1.-smoothstep(crown,crown+descent,offset));
    float u=max(0.,1.+offset/climb), rim=.74;
    return height*(u<rim ? u*u/rim : 1.-(1.-u)*(1.-u)/(1.-rim));
  }
  float slopestyleHeight(vec2 p,float time,float seed){
    float s=${SLOPESTYLE_START.toFixed(1)}-p.y, ocean=openHeight(p,time,seed);
    vec2 lanes=slopestyleLanes(p.x,s);
    float approach=4.9+13.*(1.-smoothstep(10.,87.,s))-.008*max(0.,s)+.18*(ocean-4.9);
    float largeWave=${shaderWave(bigWave)};
    float lowWaves=${smallWaves.map(shaderWave).join('+')};
    return mix(ocean,approach+dot(lanes,vec2(largeWave,lowWaves)),slopestyleEdge(p.x,s));
  }
  vec3 slopestyleSurface(vec2 p){
    float s=${SLOPESTYLE_START.toFixed(1)}-p.y;
    vec2 lanes=slopestyleLanes(p.x,s)*slopestyleEdge(p.x,s);
    float lowCrests=${smallWaves.map(wave=>`(1.-smoothstep(1.6,7.,abs(s-${wave.crest.toFixed(1)})))`).join('+')};
    float highCrest=1.-smoothstep(2.,12.,abs(s-${bigWave.crest.toFixed(1)}));
    return vec3(lanes,dot(lanes,vec2(highCrest,lowCrests)));
  }`;

export const SLOPESTYLE_LINES_GLSL = `
  float slopeRibbon(float x,float center,float inner,float outer){ return 1.-smoothstep(inner,outer,abs(x-center)); }
  float slopeTravel(float time){ return (1.-cos(time*.32))*.5; }
  float slopeCrestX(float time,float wind){
    if(wind<0.) return -26.;
    float travel=slopeTravel(time);
    return -26.+(wind<.5?16.*travel:-3.-12.*travel);
  }
  float slopeLongX(float s,float time,float wind){
    float center=-26.+31.*smoothstep(174.,265.,s);
    if(wind<0.) return center;
    float travel=slopeTravel(time);
    float shift=wind<.5?22.*travel:-9.-45.*travel;
    return center+shift*(1.-smoothstep(185.,278.,s));
  }
  float slopeThirdCenter(float s,bool driven){
    return 27.-17.*(driven?smoothstep(248.,325.,s):smoothstep(188.,239.,s));
  }
  vec2 slopeLandings(float x,float s,float time,float wind){
    bool driven=wind>=0.;
    float fade=1.-(driven?smoothstep(426.,504.,s):smoothstep(354.,420.,s));
    float third=slopeRibbon(x,slopeThirdCenter(s,driven),8.,19.)
      *(driven?smoothstep(279.,304.,s)*(1.-smoothstep(334.,356.,s)):smoothstep(202.,220.,s)*(1.-smoothstep(246.,263.,s)));
    float extra=driven?6.*smoothstep(289.,343.,s):0.;
    float longRun=slopeRibbon(x,slopeLongX(s,time,wind),12.+extra,25.+extra)*smoothstep(135.,156.,s)*fade*(1.-third);
    float shortCenter=-51.-14.*smoothstep(163.,216.,s);
    float shortRun=driven?0.:slopeRibbon(x,shortCenter,10.,24.)*smoothstep(132.,153.,s)*(1.-smoothstep(220.,267.,s));
    return vec2(longRun,shortRun);
  }
  vec4 slopestyleLinesSurface(vec2 p,float time,float wind){
    float s=${SLOPESTYLE_START.toFixed(1)}-p.y;
    bool driven=wind>=0.;
    vec2 landings=slopeLandings(p.x,s,time,wind);
    float high=slopeRibbon(p.x,slopeCrestX(time,wind),14.,33.)*(1.-smoothstep(2.,15.,abs(s-125.)));
    vec3 crests=driven?vec3(104.,205.,337.):vec3(102.,166.,249.);
    vec3 peaks=1.-smoothstep(vec3(2.),vec3(11.),abs(s-crests));
    float low=slopeRibbon(p.x,26.,11.,24.)*(peaks.x+peaks.y);
    low+=slopeRibbon(p.x,slopeThirdCenter(s,driven),10.,24.)*peaks.z;
    return vec4(high,low,landings);
  }
  float slopestyleLinesHeight(vec2 p,float time,float seed,float wind){
    float s=${SLOPESTYLE_START.toFixed(1)}-p.y;
    bool driven=wind>=0.;
    float fade=slopeRibbon(p.x,0.,87.,157.)*smoothstep(-44.,-17.,s)*(1.-(driven?smoothstep(512.,648.,s):smoothstep(435.,560.,s)));
    float ocean=openHeight(p,time,seed);
    float height=4.9+13.*(1.-smoothstep(10.,87.,s))-12.*smoothstep(181.,398.,s)+.12*(ocean-4.9);
    height+=slopeRibbon(p.x,slopeCrestX(time,wind),14.,33.)*${shaderWave(lineHighWave)};
    float lower=driven?(${windLowWaves.slice(0,2).map(shaderWave).join('+')}):(${lineLowWaves.slice(0,2).map(shaderWave).join('+')});
    float third=driven?${shaderWave(windLowWaves[2])}:${shaderWave(lineLowWaves[2])};
    height+=slopeRibbon(p.x,26.,11.,24.)*lower;
    height+=slopeRibbon(p.x,slopeThirdCenter(s,driven),10.,24.)*third;
    vec2 landings=slopeLandings(p.x,s,time,wind);
    float longRun=16.2-.116*max(0.,s-145.)+(driven?.076*max(0.,s-245.)-.023*max(0.,s-337.):0.);
    height=mix(height,longRun,landings.x);
    height=mix(height,16.-.240*max(0.,s-145.),landings.y);
    return mix(ocean,height,fade);
  }`;

export const SLOPESTYLE_RIDGES = [
  {crest:125,  climb:62, descent:101, height:33.1, crown:0},
  {crest:339,  climb:63, descent:104, height:33.9, crown:0},
  {crest:558,  climb:64, descent:106, height:34.5, crown:0},
  {crest:777,  climb:62, descent:104, height:33.3, crown:0},
  {crest:996,  climb:65, descent:108, height:35.0, crown:0},
  {crest:1222, climb:63, descent:106, height:34.2, crown:0},
  {crest:1440, climb:63, descent:103, height:33.5, crown:0},
  {crest:1663, climb:66, descent:114, height:35.1, crown:0}
];
export const ridgeFinish=SLOPESTYLE_RIDGES.at(-1).crest+205;
export const SMALL_LANE=59;
export const PAIR_COURSE_WIDTH=1.5;
export const RIDGE_FINISH_HALF_WIDTH=110;
const smallCrests=[-34,74];
const smallRidge={crest:0,climb:31,descent:76,height:9.6,crown:0};
export function ridgeDrift(progress,time,phase){
  const gust=time*(.20+.065*Math.sin(phase))+progress*.004+phase;
  return (6+2*Math.cos(phase*2))*Math.sin(gust)+3*Math.sin(gust*.57+phase*3);
}
export function ridgeSection(progress,paired=false){
  if(paired){
    const next=PAIR_RIDGES.findIndex(wave=>progress<wave.crest+178);
    return next<0?PAIR_RIDGES.length-1:next;
  }
  const end=SLOPESTYLE_RIDGES.findIndex((wave,i)=>i%2===1 && progress<wave.crest+176);
  return end<0?3:(end-1)/2;
}
export function ridgeFeature(x,progress,time,phase,width=1,paired=false){
  const lateral=(x-ridgeDrift(progress,time,phase))/width;
  const small=!paired && Math.abs(lateral-SMALL_LANE)<20;
  const ramps=paired?PAIR_RIDGES:SLOPESTYLE_RIDGES;
  if(!small && Math.abs(lateral)>44)return null;
  let nearest=null, distance=Infinity;
  for(let i=0;i<ramps.length;i++){
    const crest=ramps[i].crest;
    for(const offset of small?smallCrests:[0]){
      const delta=progress-crest-offset;
      if(delta < (small?-25:-48) || delta > (small?15:26) || Math.abs(delta)>=distance)continue;
      distance=Math.abs(delta);
      nearest={id:i+'/'+offset,section:paired?i:Math.floor(i/2),small};
    }
  }
  return nearest;
}

// The central lip steepens late. Its landing slope reaches farther down the
// course to receive the faster jump while the flanks fall away sooner.
const ridgeInner=15;
const ridgeOuter=47;
const runoutSpread=.36;
const runoutStart=22;
const runoutEnd=93;
const frontInner=8;
const frontOuter=24;
const frontApproach=48;
const frontLip=4;
const frontFall=104;
const frontRunout=170;
const landingInner=4.5;
const landingOuter=12;
const landingSpread=1.05;
const standardFront=[frontApproach,frontLip,2,frontFall];
const pairRunout=184;
export const PAIR_RIDGES=[
  {crest:145,climb:68,descent:136,height:34,crown:2,front:[53,3,2.05,8]},
  {crest:465,climb:70,descent:145,height:37,crown:2,front:[55,2.5,2.19,8]},
  {crest:805,climb:72,descent:151,height:43,crown:2,front:[58,2,2.45,9]},
];
export const pairRidgeFinish=PAIR_RIDGES.at(-1).crest+225;
const pairConnectors=PAIR_RIDGES.slice(1).map((next,index)=>{
  const from=PAIR_RIDGES[index].crest+pairRunout-18;
  const to=next.crest-next.climb;
  return {from,to,drop:(to-from)*.034};
});

function ridgeAcross(x,offset) {
  return x/(1+runoutSpread*smoothstep(runoutStart,runoutEnd,offset));
}

export function slopestyleRidgeHeight(x,z,time,seed,width=1,paired=false) {
  const s=SLOPESTYLE_START-z;
  const finish=paired?pairRidgeFinish:ridgeFinish, runout=paired?pairRunout:frontRunout;
  const edge=ribbon(x/width,0,99,159)*smoothstep(-47,-17,s)*(1-smoothstep(finish,finish+130,s));
  const across=(x-ridgeDrift(s,time,seed))/width;
  const ocean=openWaveHeight(x,z,time,seed);
  let floor=4.8+25*(1-smoothstep(6,86,s))-.021*Math.max(0,s)+.095*(ocean-4.9);
  if(paired)for(const link of pairConnectors)floor-=link.drop*smoothstep(link.from,link.to,s);
  for(const wave of (paired?PAIR_RIDGES:SLOPESTYLE_RIDGES)){
    const offset=s-wave.crest;
    if(offset < -75 || offset>runout) continue;
    const low=paired?0:ribbon(across,SMALL_LANE,11,27);
    if(low>0)for(const crest of smallCrests)floor+=low*shoulder(offset-crest,smallRidge);
    const side=shoulder(s,wave);
    const [approach,lip,power,fall]=wave.front??standardFront;
    const rise=1-smoothstep(lip,approach,-offset);
    const drop=paired ? .18*smoothstep(fall,91,offset)+.82*smoothstep(70,runout,offset)
      : smoothstep(fall,frontRunout,offset);
    const front=wave.height*(offset<0 ? rise**power : 1-drop);
    // A taller landing above the flank needs a broader cross-slope to meet it.
    const finale=paired?1:0;
    const landingWidth=Math.hypot(landingOuter+24*finale,Math.max(0,front-side)*landingSpread);
    const facing=offset<0 ? ribbon(across,0,frontInner+12*finale,frontOuter+10*finale)
      : ribbon(across,0,landingInner+14*finale,landingWidth);
    floor+=ribbon(ridgeAcross(across,offset),0,ridgeInner+11*finale,ridgeOuter+8*finale)*(side+(front-side)*facing);
  }
  return ocean+(floor-ocean)*edge;
}

export const pairRidgeHeight=(x,z,time,seed)=>slopestyleRidgeHeight(x,z,time,seed,PAIR_COURSE_WIDTH,true);

function ridgeTint(crest) {
  return "ridgeShoulders(q,"+crest.toFixed(1)+")";
}

export function slopestyleRidgesGLSL(width=1,paired=false){
  const scale=width.toFixed(2), ridges=paired?PAIR_RIDGES:SLOPESTYLE_RIDGES;
  const finish=paired?pairRidgeFinish:ridgeFinish, runout=paired?pairRunout:frontRunout;
  return `
  float ridgeRibbon(float x,float inner,float outer){ return 1.-smoothstep(inner,outer,abs(x)); }
  float ridgeAcross(float x,float offset){
    return x/(1.+${runoutSpread}*smoothstep(${runoutStart.toFixed(1)},${runoutEnd.toFixed(1)},offset));
  }
  float ridgeDrift(float progress,float t,float phase){
    float gust=t*(.20+.065*sin(phase))+progress*.004+phase;
    return (6.+2.*cos(phase*2.))*sin(gust)+3.*sin(gust*.57+phase*3.);
  }
  float lowRidge(vec2 p,float crest){
    float offset=p.y-crest;
    if(offset < -75. || offset>170.)return 0.;
    return ridgeRibbon(p.x-${SMALL_LANE.toFixed(1)},11.,27.)*(${smallCrests.map(crest=>'slopestyleShoulder(offset,'+shaderWaveArgs({...smallRidge,crest})+')').join('+')});
  }
  float ridgeProfile(vec2 p,float crest,float climb,float descent,float height,float crown,vec4 shape){
    float offset=p.y-crest;
    if(offset< -climb || offset>${runout.toFixed(1)}) return 0.;
    float across=ridgeAcross(p.x,offset);
    float side=slopestyleShoulder(p.y,crest,climb,descent,height,crown);
    float rise=1.-smoothstep(shape.y,shape.x,-offset);
    float drop=smoothstep(shape.w,${runout.toFixed(1)},offset);
    ${paired ? `drop=.18*smoothstep(shape.w,91.,offset)+.82*smoothstep(70.,${runout.toFixed(1)},offset);` : ''}
    float front=height*(offset<0. ? pow(rise,shape.z) : 1.-drop);
    float finalLanding=${paired?'1.':'0.'};
    float landingWidth=length(vec2(${landingOuter.toFixed(1)}+24.*finalLanding,max(0.,front-side)*${landingSpread}));
    float facing=offset<0. ? ridgeRibbon(p.x,${frontInner.toFixed(1)}+12.*finalLanding,${frontOuter.toFixed(1)}+10.*finalLanding)
      : ridgeRibbon(p.x,${landingInner.toFixed(1)}+14.*finalLanding,landingWidth);
    return ridgeRibbon(across,${ridgeInner.toFixed(1)}+11.*finalLanding,${ridgeOuter.toFixed(1)}+8.*finalLanding)*mix(side,front,facing);
  }
  vec2 ridgeShoulders(vec2 p,float crest){
    float offset=p.y-crest;
    float across=ridgeAcross(p.x,offset);
    float along=smoothstep(-43.,-12.,offset)*(1.-smoothstep(43.,101.,offset));
    float shoulderPath=mix(26.,18.,smoothstep(-32.,9.,offset));
    float shoulder=1.-smoothstep(6.,17.,abs(abs(across)-shoulderPath));
    float weight=along*shoulder;
    float front=along*.42*ridgeRibbon(p.x,4.,12.);
    return (across<0. ? vec2(weight,0.) : vec2(0.,weight))+vec2(front);
  }
  vec2 slopestyleRidgeTints(vec2 p,float t,float phase){
    vec2 q=vec2(p.x,${SLOPESTYLE_START.toFixed(1)}-p.y);
    q.x=(q.x-ridgeDrift(q.y,t,phase))/${scale};
    vec2 shoulders=${ridges.map(wave=>ridgeTint(wave.crest)).join("+")};
    float low=${paired?'0.':ridges.map(w=>"lowRidge(q,"+w.crest.toFixed(1)+")").join("+")};
    return vec2(max(shoulders.x,shoulders.y),clamp(low/${smallRidge.height.toFixed(1)},0.,1.));
  }
  float slopestyleRidgeHeight(vec2 p,float time,float seed){
    vec2 q=vec2(p.x,${SLOPESTYLE_START.toFixed(1)}-p.y);
    float edge=ridgeRibbon(q.x/${scale},99.,159.)*smoothstep(-47.,-17.,q.y)*(1.-smoothstep(${finish.toFixed(1)},${(finish+130).toFixed(1)},q.y));
    float ocean=openHeight(p,time,seed);
    float floor=4.8+25.*(1.-smoothstep(6.,86.,q.y))-.021*max(0.,q.y)+.095*(ocean-4.9);
    ${paired ? pairConnectors.map(({from,to,drop})=>`floor-=${drop.toFixed(4)}*smoothstep(${from.toFixed(1)},${to.toFixed(1)},q.y);`).join('\n    ') : ''}
    q.x=(q.x-ridgeDrift(q.y,time,seed))/${scale};
    floor+=${ridges.map(wave=>"ridgeProfile(q,"+shaderWaveArgs(wave)+",vec4("+(wave.front??standardFront).map(n=>n.toFixed(2)).join(',')+"))"+(paired?"":"+lowRidge(q,"+wave.crest.toFixed(1)+")")).join("+")};
    return mix(ocean,floor,edge);
  }`;
}

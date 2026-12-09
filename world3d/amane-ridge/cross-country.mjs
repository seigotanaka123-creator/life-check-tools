import {setWheelsOnGround} from './valley-glide-contact.mjs?v=121qq';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(a, b, value) {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
const hill = x => Math.exp(-x*x);
export const COURSES = {
  river: {
    name:'河原の谷', difficulty:'やさしい', description:'蛇行する河原を下る。張り出した段丘が前をふさいだら、川が曲がる側へ。',
    lip:271, floor:9, target:3340, z:12, length:150, width:112, air:3.4, depth:46,
    passes:[[.23,88,82],[.49,-92,87],[.75,85,84]], palette:[0x9d7163,0x657982,0xe1c9a1]
  },
  ridges: {
    name:'連なる尾根', difficulty:'ふつう', description:'三つの尾根を越える。左右の鞍部を通るか、風で高度を稼いで稜線を越えるか。',
    lip:272, floor:25, target:3370, z:28, length:122, width:82, air:4.7, depth:62,
    passes:[[.24,-92,112],[.51,105,119],[.78,-82,105]], palette:[0xa66b50,0x665a70,0xebc392]
  },
  canyon: {
    name:'対岸の大峡谷', difficulty:'むずかしい', description:'深い峡谷を左右に渡り、最後の岩棚から対岸の高台へ。上昇する風の中で高度を蓄えよう。',
    lip:306, floor:48, target:3480, z:-32, length:106, width:60, air:5.8, depth:86,
    passes:[[.19,105,145],[.43,-110,157],[.66,98,152],[.84,-73,128]], palette:[0x985747,0x524b67,0xe0b07d]
  }
};

export function valleyAxis(c,u){
  let lastU=0,lastZ=0;
  for(const [nextU,nextZ] of c.passes){
    if(u<nextU)return mix(lastZ,nextZ,smooth(lastU,nextU,u));
    lastU=nextU;lastZ=nextZ;
  }
  return mix(lastZ,c.z,smooth(lastU,1,u));
}
function terrain(id,c,x,z){
  const u=x/c.target,t=clamp(u,0,1);
  const axis=valleyAxis(c,u),across=Math.abs(z-axis);
  const relief=3.8*Math.sin(x*.021+z*.029)+2.3*Math.sin(z*.045-x*.014)+1.3*Math.cos(x*.051+z*.042);
  const shelf=c.floor+(c.lip-c.floor)*(1-t);
  const basin=shelf-c.depth*(1-smooth(.79,1,u));
  const side=smooth(id==='river'?49:32,178,across);
  let h=basin+relief+side*(c.depth+55+16*Math.sin(x*.009+z*.015));
  if(id==='river')h-=8*hill(across/25);
  if(id==='canyon')h+=18*smooth(.25,.40,side)+22*smooth(.64,.74,side)-15*(1-side);
  for(const [fraction,gap,crest] of c.passes){
    const along=(x-c.target*fraction-(z-gap)*.23)/(id==='river'?100:84);
    if(Math.abs(along)>2.7)continue;
    const aperture=hill((z-gap)/(id==='river'?70:id==='ridges'?54:44));
    h+=crest*hill(along)*(1-.93*aperture);
  }
  const shoulder = (1-smooth(69,156,x))*(1-smooth(28,142,Math.abs(z)));
  const grade = c.lip + (12-x)*.443;
  const nose = grade - 26*smooth(12,74,x);
  h = mix(h,Math.max(c.lip-47,Math.min(c.lip+30,nose)),shoulder);
  const dx = Math.abs(x-c.target)-c.length/2, dz = Math.abs(z-c.z)-c.width/2;
  h = mix(h,c.floor,1-smooth(9,36,Math.max(dx,dz)));
  const backdrop = Math.max(smooth(159,360,Math.abs(z)),smooth(c.target+100,c.target+350,x));
  return h+backdrop*(63+28*Math.sin(x*.021+z*.017)+25*Math.cos(z*.033-x*.013));
}

function windField(course, seed) {
  const c=course.config;
  let n = seed >>> 0;
  const random = () => {
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return n/4294967296;
  };
  const between = (lo,hi) => lo+(hi-lo)*random();
  function weather(start) {
    const angle=between(-Math.PI,Math.PI), speed=between(.4,1.0)*c.air;
    const cells=[];
    const count=Math.ceil(c.target/150), spacing=c.target/count;
    for(let i=0;i<count;i++){
      const x=(i+between(.18,.92))*c.target/count;
      const axis=valleyAxis(c,x/c.target);
      cells.push({x,z:axis+between(-90,90),width:between(33,76),span:between(55,125),
        lift:between(1.2,3.8)+c.air*.25, dx:between(-.75,.75),dz:between(-.9,.9)});
      cells.push({x:(i+random())*spacing,z:axis+between(-110,110),width:between(23,60),span:between(40,95),
        lift:-between(.85,3.5), dx:between(-.7,.7),dz:between(-.8,.8)});
    }
    return {start,duration:between(7,17),vx:Math.cos(angle)*speed,vz:Math.sin(angle)*speed,
      vertical:between(-.85,.85),phase:between(0,6.28),cells,spacing};
  }
  let prev=weather(0), next=weather(prev.duration);
  function sample(w,x,y,z,t) {
    const age=t-w.start;
    const curl=Math.sin(x*.012+z*.021+y*.014+age*.13+w.phase);
    let up=w.vertical+.58*curl-c.air*.17;
    // Cells are paired by valley sector; farther cells cannot contribute at this point.
    const sector=Math.floor(x/w.spacing);
    const first=Math.max(0,2*(sector-3)),end=Math.min(w.cells.length,2*(sector+4));
    for(let i=first;i<end;i++){
      const cell=w.cells[i];
      const a=(x-cell.x-cell.dx*age)/cell.span, b=(z-cell.z-cell.dz*age)/cell.width;
      if(a*a+b*b<7)up+=cell.lift*Math.exp(-a*a-b*b);
    }
    return {x:w.vx+.34*c.air*curl,z:w.vz+.40*c.air*Math.sin(z*.017-x*.012+age*.19+w.phase),y:up};
  }
  return (x,y,z,t)=>{
    while(t>=next.start){prev=next;next=weather(prev.start+prev.duration);}
    const f=smooth(prev.start,next.start,t);
    const a=sample(prev,x,y,z,t), b=sample(next,x,y,z,t);
    // The slope shelters the launch. At the landing site the wind still acts on the aircraft.
    const exposure=.20+.80*smooth(12,65,x);
    const liftScale=course.id==='river'?.65:course.id==='ridges'?.85:1;
    const clearance=y-course.ground(x,z);
    // Convective plumes weaken above the rim. Outside them the surrounding air sinks.
    // Rising air along the sun-warmed valley flank provides a traversable
    // corridor. Its strongest part drifts downwind; the lee can still sink.
    const horizontalX=mix(a.x,b.x,f), horizontalZ=mix(a.z,b.z,f);
    const u=clamp(x/c.target,0,1);
    const axis=valleyAxis(c,u);
    const warmSide=axis+30*Math.sin(u*18+.6)+horizontalZ*5;
    const width=course.id==='river'?110:course.id==='ridges'?87:73;
    const relative=(z-warmSide)/width;
    const warmLift=(1.1+c.air*.12)*Math.exp(-relative*relative)
      *smooth(30,115,x)*(1-smooth(.86,.98,u));
    const vertical=mix(a.y,b.y,f)+warmLift;
    const plumeCap=vertical>0?1-.6*smooth(60,145,clearance):1;
    const verticalExposure=smooth(0,19,clearance)*liftScale*plumeCap;
    return {x:horizontalX*exposure,y:vertical*exposure*verticalExposure,z:horizontalZ*exposure};
  };
}

export function makeCourse(id) {
  const config=COURSES[id];
  if(!config)throw new Error('Unknown flight course');
  const step=6, x0=-222, z0=-432, z1=432;
  const x1=step*Math.ceil((config.target+390)/step);
  const area={x0,x1,z0,z1,step};
  const cols=(x1-x0)/step+1, rows=(z1-z0)/step+1;
  const heights=new Float32Array(cols*rows);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)heights[j*cols+i]=terrain(id,config,x0+i*step,z0+j*step);
  function ground(x,z) {
    const px=clamp((x-x0)/step,0,cols-1.00001), pz=clamp((z-z0)/step,0,rows-1.00001);
    const i=Math.floor(px),j=Math.floor(pz), k=i+j*cols, u=px-i,v=pz-j;
    const a=heights[k],b=heights[k+1],d=heights[k+cols],e=heights[k+cols+1];
    return u+v<=1?a+(b-a)*u+(d-a)*v:e+(d-e)*(1-u)+(b-e)*(1-v);
  }
  const goal={x0:config.target-config.length/2,x1:config.target+config.length/2,
    z0:config.z-config.width/2,z1:config.z+config.width/2};
  const inside=(x,z)=>x>=goal.x0&&x<=goal.x1&&z>=goal.z0&&z<=goal.z1;
  return {id,config,area,goal,ground,physicalLanding:true,takeoffEnd:12,
    bounds:{x0:-120,x1:config.target+160,z0:-248,z1:248},
    wheelInGoal:inside,
  };
}

export function newFlight(course,seed=crypto.getRandomValues(new Uint32Array(1))[0]){
  const state={x:-22,z:0,y:0,speed:0,pitch:0,bank:0,heading:0,rise:0,wind:0,time:0,flightSeconds:0,phase:'ready',
    weather:windField(course,seed),seed};
  setWheelsOnGround(state,course.ground);
  return state;
}

import {floorParts} from './imasora-construction-reel-stairs.mjs?v=120pi';

// A real timber approach, shared by stock, drawing, support and contact.
export const rampItems=r=>r?.structure?.items.filter(i=>i.kind==='ramp')??[];
export function rampPoint(r,i,t){const xAxis=i.side==='east'||i.side==='west',sign=i.side==='east'||i.side==='south'?-1:1,end=xAxis?(i.side==='east'?r.x1:r.x0):(i.side==='south'?r.z1:r.z0),along=end-sign*i.run*(1-t),y=i.baseY+((r.y??0)+3-i.baseY)*t*t*(3-2*t);return{x:xAxis?along:i.center,z:xAxis?i.center:along,y};}
const grid=8;
const snapRun=n=>Math.ceil(n/grid)*grid;
export function rampRunLimits(r,i){
 return {min:snapRun(Math.max(128,((r.y??0)+3-i.baseY)*16)),max:i.road===true?4096:2048};
}
export function rampProblem(r,i){
 const keys='baseY|center|id|kind|run|side|width';
 if(!i||Object.keys(i).filter(k=>!['step','road'].includes(k)).sort().join('|')!==keys
    ||i.road!==undefined&&i.road!==true||i.step!==undefined&&i.step!==1
    ||(i.road||i.baseY>0)&&i.step!==1
    ||!['north','east','south','west'].includes(i.side)
    ||![i.center,i.width,i.run,i.baseY].every(Number.isFinite)
    ||i.width<96||i.width>192||i.width%8||i.center%8||i.run%8||i.baseY<0)
  return'広い床の端から坂道を引こう。';
 const {min,max}=rampRunLimits(r,i);
 if(i.run>max)return i.road?'車用の坂が長すぎるよ。作業床の高さを調整しよう。':'歩行用の坂が長すぎるよ。';
 const rise=(r.y??0)+3-i.baseY,xAxis=i.side==='east'||i.side==='west';
 const lo=xAxis?r.z0:r.x0,hi=xAxis?r.z1:r.x1;
 if(rise<=3||i.run<min||i.center-i.width/2<lo||i.center+i.width/2>hi||r.walls[i.side])
  return'壁のない広い辺をえらぼう。坂は高さの16倍以上の長さが必要だよ。';
 return'';
}

// The landing must have a solid run-on surface across the full width.
// A vehicle needs room on the floor for its wheelbase before it reaches the seam.
export const rampLandingDepth=i=>i.road?96:16;
function hasRampLanding(room,item,edge,direction){
 const along0=Math.min(edge,edge+direction*rampLandingDepth(item));
 const along1=Math.max(edge,edge+direction*rampLandingDepth(item));
 const across0=item.center-item.width/2,across1=item.center+item.width/2;
 const xAxis=item.side==='east'||item.side==='west';
 const [x0,x1,z0,z1]=xAxis?[along0,along1,across0,across1]:[across0,across1,along0,along1];
 const area=floorParts(room).reduce((total,p)=>{
  const w=Math.max(0,Math.min(x1,p.x+p.w/2)-Math.max(x0,p.x-p.w/2));
  const d=Math.max(0,Math.min(z1,p.z+p.d/2)-Math.max(z0,p.z-p.d/2));
  return total+w*d;
 },0);
 return area>=(x1-x0)*(z1-z0)-.001;
}

function fitRoadLane(upper,lower,item){
 const xAxis=item.side==='east'||item.side==='west';
 const low=xAxis?'z0':'x0',high=xAxis?'z1':'x1';
 const min=Math.max(upper[low],lower[low]),max=Math.min(upper[high],lower[high]);
 const widest=Math.min(item.width,Math.floor((max-min)/grid)*grid);
 for(let width=widest;width>=96;width-=grid){
  const left=Math.ceil((min+width/2)/grid)*grid;
  const right=Math.floor((max-width/2)/grid)*grid;
  if(left<=right)return {...item,width,center:Math.max(left,Math.min(right,item.center))};
 }
 return null;
}

export function rampLandings(rooms,upper,item,{fitWidth=false}={}){
 const sign=item.side==='east'||item.side==='south'?1:-1;
 const topEdge=upper[({east:'x1',west:'x0',south:'z1',north:'z0'})[item.side]];
 const bottomEdge=({east:'x0',west:'x1',south:'z0',north:'z1'})[item.side];
 const facing=({east:'west',west:'east',south:'north',north:'south'})[item.side];
 return rooms.flatMap(room=>{
  const lowerY=(room.y??0)+3;
  if(room.id===upper.id||lowerY<=0||lowerY>=upper.y||room.walls[facing])return [];
  const edge=room[bottomEdge],run=(edge-topEdge)*sign;
  const lane=item.road&&fitWidth?fitRoadLane(upper,room,item):item;
  if(!lane||item.road&&!hasRampLanding(upper,lane,topEdge,-sign))return [];
  const candidate={...lane,step:1,baseY:lowerY,run};
  return !rampProblem(upper,candidate)&&hasRampLanding(room,candidate,edge,sign)?[candidate]:[];
 });
}

function linkedRampSurface(r,i,p){
 const xAxis=i.side==='east'||i.side==='west';
 const start=rampPoint(r,i,0),end=rampPoint(r,i,1);
 const across=xAxis?p.z:p.x;
 if(Math.abs(across-i.center)>i.width/2+.001)return null;
 const lo=xAxis?start.x:start.z,hi=xAxis?end.x:end.z;
 const along=((xAxis?p.x:p.z)-lo)*Math.sign(hi-lo);
 if(along< -16||along>i.run+16)return null;
 const t=Math.min(1,Math.max(0,along/i.run));
 const k=Math.min(i.run-1,Math.floor(t*i.run)),a=rampPoint(r,i,k/i.run),b=rampPoint(r,i,(k+1)/i.run);
 return {onSlope:along>=0&&along<=i.run,y:a.y+(b.y-a.y)*(t*i.run-k)};
}

export function linkedWalkRampHeight(rooms,from,to,heightAt,contactId){
 for(const r of rooms)for(const i of rampItems(r)){
  if(i.baseY<=0)continue;
  if(contactId&&!contactId.startsWith(`reel-${r.id}-ramp-${i.id}-deck-`))continue;
  const a=linkedRampSurface(r,i,from),b=linkedRampSurface(r,i,to);
  if(!a||!b||!a.onSlope&&!b.onSlope||Math.abs(a.y-from.y)>.7)continue;
  const surface=heightAt(to.x,to.z);
  if(Number.isFinite(surface)&&Math.abs(b.y-surface)<=.02)return b.y;
 }
 return null;
}
export function rampFrames(i){
 // A 12-unit beam at distance 6 starts flush with the raised landing.
 // Its posts have their own ground contact beside the floor supports.
 const frames=[i.baseY>0?6:0];
 for(let distance=32;distance<i.run-8;distance+=32)frames.push(distance);
 if(i.run-8-frames.at(-1)<16)frames.pop();
 frames.push(i.run-8);
 return frames;
}
const frameRatingCache=new WeakMap();
export function roadFrameRatings(r,i){
 const key=[r.y,i.run,i.width,i.baseY].join('/');
 const cached=frameRatingCache.get(i);
 if(cached?.key===key)return cached.ratings;
 const stations=rampFrames(i),span=(i.width-12)/2;
 const ratings=stations.map((distance,k)=>{
  const height=rampPoint(r,i,distance/i.run).y-14;
  const bay=Math.max(distance-(stations[k-1]??distance),(stations[k+1]??distance)-distance,8);
  const plate=2*i.width*bay*36/(bay*bay),beam=600*12*64/(span*span)*2;
  const posts=3*144*12*Math.min(1,48/Math.max(1,height));
  return Object.freeze({distance,capacity:height<=1?Infinity:Math.min(plate,beam,posts),
   load:height<=1?0:(i.width*bay*6+i.width*12*8+3*144*height)/768});
 });
 Object.freeze(ratings);
 frameRatingCache.set(i,{key,ratings});
 return ratings;
}
const partsCache=new WeakMap();
export function rampParts(r,i){
 const key=[r.id,r.x0,r.x1,r.z0,r.z1,r.y,i.id,i.side,i.center,i.width,i.baseY,i.run,i.step,i.road].join('/'),cached=partsCache.get(i);
 if(cached?.key===key)return cached.parts;
 const out=[],step=i.step??4,n=i.run/step,xAxis=i.side==='east'||i.side==='west';
 const add=(key,kind,p,w,h,d)=>out.push({id:r.id,detailId:i.id,key:'ramp-'+i.id+'-'+key,kind,x:p.x,y:p.y-h/2,z:p.z,w,h,d});
 for(let k=0;k<n;k++){
  const p=rampPoint(r,i,(k+.5)/n),a=rampPoint(r,i,k/n),b=rampPoint(r,i,(k+1)/n);
  if(i.step===1)p.y=(a.y+b.y)/2;
  add('deck-'+k,'ramp-tread',p,xAxis?step:i.width,i.road?6:2,xAxis?i.width:step);
  if(i.step===1)Object.assign(out.at(-1),{supportSlopeX:xAxis?(b.y-a.y)/(b.x-a.x):0,supportSlopeZ:xAxis?0:(b.y-a.y)/(b.z-a.z)});
 }
 const supports=i.road?rampFrames(i):Array.from({length:Math.ceil(i.run/64)},(_,k)=>k*64);
 for(const k of supports){
  // The two ends meet their decks. Between them the posts reach the ground.
  if(i.baseY>0&&!k)continue;
  const p=rampPoint(r,i,k/i.run);
  if(i.road){
   if(p.y<=6)continue;
   add('beam-'+k,'ramp-beam',{...p,y:p.y-6},xAxis?12:i.width,Math.min(8,p.y-6),xAxis?i.width:12);
   if(p.y<=14)continue;
  }else if(p.y<4)continue;
  const pad=i.road?12:8,edge=i.width/2-pad/2,underside=p.y-(i.road?14:2);
  for(const side of (i.road?[-1,0,1]:[-1,1]))
   add('post-'+k+'-'+side,'ramp-post',{x:p.x+(xAxis?0:side*edge),z:p.z+(xAxis?side*edge:0),y:underside},pad,underside,pad);
 }
 const parts=Object.freeze(out.map(Object.freeze));
 partsCache.set(i,{key,parts});
 return parts;
}
export function rampCandidate(r,side,position,road=false){
 const xAxis=side==='east'||side==='west',lo=xAxis?r.z0:r.x0,hi=xAxis?r.z1:r.x1;
 // An odd number of eight-unit boards could leave the centre between
 // grid lines when the road fills an edge or touches its end.
 const run=Math.min(rampRunLimits(r,{road,baseY:0}).max,snapRun(Math.max(128,(r.y+3)*20)));
 let width=Math.floor(Math.min(road?160:128,hi-lo)/(grid*2))*grid*2;
 if(road){
  // Leave room in each frame for a normal loaded axle. A very wide, tall
  // timber road spends too much of its capacity on its own longer crossbeam.
  const lane={side,center:0,width,run,baseY:0};
  while(width>96&&!roadFrameRatings(r,{...lane,width}).every(frame=>frame.capacity-frame.load>=32))width-=grid*2;
 }
 const cursor=Math.round((xAxis?position.z:position.x)/grid)*grid;
 const center=Math.max(lo+width/2,Math.min(hi-width/2,cursor));
 return{id:0,kind:'ramp',step:1,...(road?{road:true}:{}),side,center,width,baseY:0,
  run};
}


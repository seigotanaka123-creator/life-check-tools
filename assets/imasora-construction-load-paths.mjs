// The same load network supports construction edits and moving vehicles.
// Units are game balance units, not a real building safety calculation.
const EPS=.02;
const distance=(p,b)=>Math.hypot(Math.max(0,Math.abs(p.x-b.x)-b.w/2),Math.max(0,Math.abs(p.z-b.z)-b.d/2));
function bearingLayout(point,bearings){
 const rows=bearings.map(bearing=>({bearing,distance:distance(point,bearing)}));
 const touching=rows.filter(row=>row.distance<EPS);
 return {touching:touching.length>0,chosen:touching.length?touching:rows};
}
function shareLoad({chosen}){
 const weights=chosen.map(({bearing,distance})=>
  Math.max(1,bearing.area??bearing.w*bearing.d)/(16+distance**2));
 const sum=weights.reduce((total,weight)=>total+weight,0);
 return chosen.map(({bearing},i)=>({bearing,weight:weights[i]/sum}));
}
export function distributeLoad(point,bearings){
 return shareLoad(bearingLayout(point,bearings));
}
export function panelLoads(panels,mass){
 const volume=panels.reduce((n,p)=>n+p.w*p.d*p.h,0);if(!volume||!mass)return[];
 return panels.flatMap(p=>{const nx=Math.max(1,Math.ceil(p.w/32)),nz=Math.max(1,Math.ceil(p.d/32)),load=mass*p.w*p.d*p.h/volume/(nx*nz);return Array.from({length:nx*nz},(_,n)=>({x:p.x-p.w/2+p.w*((n%nx)+.5)/nx,z:p.z-p.d/2+p.d*(Math.floor(n/nx)+.5)/nz,load}));});
}
const MAX_SHARED_POINTS_PER_FLOOR=512;
function loadPointLookup({grounded},limit=Infinity){
 const rows=new Map();
 let count=0;
 return (point,bearings)=>{
  let row=rows.get(point.x);
  let layout=row?.get(point.z);
  if(layout)return layout;
  if(count>=limit){
   rows.clear();
   count=0;
   row=undefined;
  }
  if(!row){
   row=new Map();
   rows.set(point.x,row);
  }
  const candidate=bearingLayout(point,bearings);
  layout={touching:candidate.touching,shares:grounded?[]:shareLoad(candidate)};
  row.set(point.z,layout);
  count++;
  return layout;
 };
}

export function createLoadPathEvaluator(nodes){
 // The caller holds these bearing geometries fixed for the lifetime of the
 // evaluator. Bound each floor's cache because a vehicle keeps finding new
 // contact points. Load amounts and reaction reports are always rebuilt.
 const byFloor=new Map(nodes.map(n=>[n.id,loadPointLookup(n,MAX_SHARED_POINTS_PER_FLOOR)]));
 return (loads=[])=>calculateLoadPaths(nodes,loads,byFloor);
}

export function evaluateLoadPaths(nodes,loads=[]){
 return calculateLoadPaths(nodes,loads,null);
}

function calculateLoadPaths(nodes,loads,byFloor){
 const byId=new Map(nodes.map(n=>[n.id,{...n,incoming:[],direct:[],reactions:new Map(),load:0,total:0,fromAbove:0}]));
 for(const p of loads){const n=byId.get(p.deckId);if(n)n.direct.push(p);}
 const issues=[];
 for(const n of [...byId.values()].sort((a,b)=>b.top-a.top)){
  n.fromAbove=n.incoming.reduce((sum,p)=>sum+p.load,0);
  // Aligned posts carry reactions through the joint, instead of pretending
  // that every upper post bends the entire lower wooden floor.
  const lookup=byFloor?.get(n.id)??loadPointLookup(n);
  const layoutAt=point=>lookup(point,n.bearings);
  const bending=n.incoming.filter(p=>!layoutAt(p).touching);
  n.load=n.direct.reduce((s,p)=>s+p.load,0)+bending.reduce((s,p)=>s+p.load,0);
  const points=[...n.direct,...n.incoming,...n.dead];n.total=points.reduce((s,p)=>s+p.load,0);
  if(!n.grounded&&!n.bearings.length&&n.total>.001)issues.push({id:n.id,kind:'support',load:n.total,capacity:0,excess:n.total});
  if(n.load>n.capacity+.001)issues.push({id:n.id,kind:'floor',load:n.load,capacity:n.capacity,excess:n.load-n.capacity});
  if(n.total>(n.girderCapacity??Infinity)+.001)issues.push({id:n.id,kind:'beam',load:n.total,capacity:n.girderCapacity,excess:n.total-n.girderCapacity});
  if(n.grounded)continue;
  for(const p of points){
   for(const {bearing:b,weight}of layoutAt(p).shares){
    const load=p.load*weight;
    const reaction=n.reactions.get(b.key);
    if(reaction){
     reaction.load+=load;
     reaction.bearing=b;
    }else n.reactions.set(b.key,{bearing:b,load:0+load});
    const parent=byId.get(b.to);if(parent&&parent.top<n.top-EPS)parent.incoming.push({x:Math.max(b.x-b.w/2,Math.min(b.x+b.w/2,p.x)),z:Math.max(b.z-b.d/2,Math.min(b.z+b.d/2,p.z)),load,from:n.id});
   }
  }
  // A shared post receives reactions from every connected floor/beam.
 }
 const reactions=new Map();
 for(const n of byId.values())for(const [bearingKey,reaction]of n.reactions){
  const b={...reaction.bearing,load:reaction.load};
  n.reactions.set(bearingKey,b);
  const key=b.to+'/'+b.key,old=reactions.get(key);
  reactions.set(key,{...b,load:(old?.load??0)+b.load,deckIds:[...(old?.deckIds??[]),n.id]});
 }
 for(const b of reactions.values())if(b.load>b.capacity+.001)issues.push({id:b.to+'/'+b.key,kind:'support',load:b.load,capacity:b.capacity,excess:b.load-b.capacity,deckIds:b.deckIds});
 return{decks:byId,reactions,issues};
}

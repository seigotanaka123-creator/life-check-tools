// Sample the stroke in the same two-unit cells used by the terrain. A row
// belongs to the union of the swept brush, including at sharp bends.
import{LEVEL_MAX_Y}from'./imasora-construction-reel-levels.mjs?v=120pm';
const cell=2;
const sizes={path:{width:24,height:3},wall:{width:8,height:32}};
const pointKeys=p=>p&&Object.keys(p).sort().join('|')==='x|z'&&Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.z)&&p.x%cell===0&&p.z%cell===0;
export function curveProblem(curve,bounds){
 if(!curve||Object.keys(curve).sort().join('|')!=='baseY|id|kind|points'||!Number.isSafeInteger(curve.id)||curve.id<1||!Object.hasOwn(sizes,curve.kind)||!Number.isFinite(curve.baseY)||curve.baseY< -32||curve.baseY>LEVEL_MAX_Y+3)return '曲線を描く面を選ぼう。';
 const points=curve.points,r=sizes[curve.kind].width/2;
 if(!Array.isArray(points)||points.length<2||points.length>64||!points.every(pointKeys))return '地面を引いて曲線を描こう。';
 if(points.some(p=>p.x-r<bounds.minX||p.x+r>bounds.maxX||p.z-r<bounds.minZ||p.z+r>bounds.maxZ))return '線の端まで現場の中に収めよう。';
 let length=0;
 for(let i=1;i<points.length;i++){
  const step=Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z);
  if(!step)return '同じ地点を重ねずに引こう。';
  length+=step;
 }
 if(length<16)return 'もう少し長く引こう。';
 if(length>384)return 'いったんここで指を離し、続きを描こう。';
 return '';
}
export function strokePoint(point){return {x:Math.round(point.x/cell)*cell,z:Math.round(point.z/cell)*cell};}
export function addStrokePoint(points,p,final=false){
 const next=strokePoint(p),last=points.at(-1);
 if(!last)return [next];
 const distance=Math.hypot(next.x-last.x,next.z-last.z);
 if(!distance||(!final&&distance<8))return points;
 const prev=points.at(-2);
 if(prev&&(last.x-prev.x)*(next.z-last.z)===(last.z-prev.z)*(next.x-last.x)&&(last.x-prev.x)*(next.x-last.x)+(last.z-prev.z)*(next.z-last.z)>0)return [...points.slice(0,-1),next];
 return [...points,next];
}
// Saves and previews clone the same stroke. Bound the cache and keep the shared geometry immutable.
const geometryCache=new Map();
export function curveParts(curve){
 if(!curve||curve.points.length<2)return [];
 const cacheKey=JSON.stringify([curve.id,curve.kind,curve.baseY,curve.points]);
 const cached=geometryCache.get(cacheKey);if(cached)return cached;
 const {width,height}=sizes[curve.kind],radius=width/2,rows=new Map();
 for(let i=1;i<curve.points.length;i++){
  const a=curve.points[i-1],b=curve.points[i],dx=b.x-a.x,dz=b.z-a.z;
  const square=dx*dx+dz*dz;if(!square)continue;
  // Walk along the segment. Only test the cells near each row, even on a
  // long diagonal. Adjacent strokes share material where their caps meet.
  for(let z=Math.min(a.z,b.z)-radius+1;z<=Math.max(a.z,b.z)+radius;z+=cell){
   const lo=dz?Math.max(0,Math.min(1,(z-radius-a.z)/dz)):0,hi=dz?Math.max(0,Math.min(1,(z+radius-a.z)/dz)):1;
   const left=Math.min(a.x+dx*lo,a.x+dx*hi)-radius,right=Math.max(a.x+dx*lo,a.x+dx*hi)+radius;
   for(let x=Math.floor(left/cell)*cell+1;x<right;x+=cell){
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/square));
    if((x-a.x-dx*t)**2+(z-a.z-dz*t)**2>radius**2)continue;
    if(!rows.has(z))rows.set(z,new Set());
    rows.get(z).add(x);
   }
  }
 }
 const parts=[],tails=new Map();
 function run(z,first,last){
  const key=first+'/'+last,prior=tails.get(key);
  if(prior&&prior.z+prior.d/2===z-1){prior.d+=cell;prior.z+=1;return;}
  const part={id:curve.id,key:'curve-'+curve.id+'-'+parts.length,kind:curve.kind==='path'?'curve-path':'curve-wall',x:(first+last)/2,y:curve.baseY+height/2,z,w:last-first+cell,d:cell,h:height};
  parts.push(part);tails.set(key,part);
 }
 for(const z of [...rows.keys()].sort((a,b)=>a-b)){
  const xs=[...rows.get(z)].sort((a,b)=>a-b);let first=xs[0],last=first;
  for(const x of xs.slice(1)){if(x!==last+cell){run(z,first,last);first=x;}last=x;}
  run(z,first,last);
 }
 for(const part of parts)Object.freeze(part);
 Object.freeze(parts);
 if(geometryCache.size>=64)geometryCache.delete(geometryCache.keys().next().value);
 geometryCache.set(cacheKey,parts);
 return parts;
}
export const curveVolume=curves=>(curves??[]).flatMap(curveParts).reduce((v,p)=>v+p.w*p.d*p.h,0);
export function curveOverlap(a,b){return a.y+a.h/2>b.y-b.h/2+.001&&a.y-a.h/2<b.y+b.h/2-.001&&Math.abs(a.x-b.x)<(a.w+b.w)/2-.001&&Math.abs(a.z-b.z)<(a.d+b.d)/2-.001;}

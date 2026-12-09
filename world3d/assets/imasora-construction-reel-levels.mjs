import{pipeLinksProblem,pipeJointContact}from'./imasora-construction-pipe-links.mjs?v=120pl';
import{holdsWater}from'./imasora-construction-reel-furniture.mjs?v=120pl';
import{girderFloorSupported}from'./imasora-construction-girder-shape.mjs?v=120pl';
import{floorParts,stairSupportProblem}from'./imasora-construction-reel-stairs.mjs?v=120pi';
import{rampItems,rampParts,rampPoint,rampLandingDepth,rampLandings}from'./imasora-construction-reel-ramp.mjs?v=121tv-ramp-load';
// Upward repetition uses the same solid boxes as ordinary walking and stock.
// Rails, glass and door leaves cannot bear a floor. No invisible support is added.
import{details,wallParts,structureParts}from'./imasora-construction-reel-structure.mjs?v=121tq-upper-roads';
const clone=structuredClone,ok=(v,m)=>{if(!v)throw Error(m);},eps=.001;
export const LEVEL_MAX_Y=512;
export const levelParts=r=>['north','east','south','west'].flatMap(s=>wallParts(r,s)).concat(structureParts(r).filter(p=>(!p.girder||p.installed)&&!p.kind.startsWith('ramp-')));
export function floorGroup(rooms,id){const first=rooms.find(r=>r.id===id);if(!first)return[];const found=[first],seen=new Set([id]);for(const a of found)for(const b of rooms){if(seen.has(b.id)||(b.y??0)!==(first.y??0))continue;const touch=(a.x1===b.x0||a.x0===b.x1)&&Math.min(a.z1,b.z1)>Math.max(a.z0,b.z0)||(a.z1===b.z0||a.z0===b.z1)&&Math.min(a.x1,b.x1)>Math.max(a.x0,b.x0);if(touch){seen.add(b.id);found.push(b);}}return found;}
function bearing(r,parts){const spanX=Math.min(16,(r.x1-r.x0)/2),spanZ=Math.min(16,(r.z1-r.z0)/2);return[0,1].flatMap(x=>[0,1].map(z=>{const x0=x?r.x1-spanX:r.x0,z0=z?r.z1-spanZ:r.z0;return parts.some(p=>['wall','column','beam'].includes(p.kind)&&Math.abs(p.y+p.h/2-r.y)<eps&&p.x+p.w/2>x0+eps&&p.x-p.w/2<x0+spanX-eps&&p.z+p.d/2>z0+eps&&p.z-p.d/2<z0+spanZ-eps);}));}
export const floorSupported=(r,rooms)=>girderFloorSupported(r,rooms)||bearing(r,rooms.filter(b=>b.id!==r.id&&(b.y??0)<r.y).flatMap(levelParts)).every(Boolean);
const overlaps=(a,b)=>a.x0<b.x1&&a.x1>b.x0&&a.z0<b.z1&&a.z1>b.z0;
const solidHit=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2-eps&&Math.abs(a.y-b.y)<(a.h+b.h)/2-eps&&Math.abs(a.z-b.z)<(a.d+b.d)/2-eps;
function linkedRampProblem(layout){
 const ramps=layout.flatMap(({r})=>rampItems(r).map(i=>({r,i})));
 for(const {r,i} of ramps){
  if(i.baseY===0)continue;
  if(!rampLandings(layout.map(p=>p.r),r,i).some(p=>p.run===i.run&&p.baseY===i.baseY))
   return'坂の入口に、同じ高さでつながる下の床を残そう。';
  const parts=rampParts(r,i);
  const xAxis=i.side==='east'||i.side==='west',sign=i.side==='east'||i.side==='south'?1:-1;
  const entry=rampPoint(r,i,0),exit=rampPoint(r,i,1);
  const depth=rampLandingDepth(i),height=i.road?88:32;
  const clear=[entry,exit].map((p,n)=>{
   const offset=(n===0?sign:-sign)*depth/2;
   return{x:p.x+(xAxis?offset:0),y:p.y+height/2,z:p.z+(xAxis?0:offset),w:xAxis?depth:i.width,h:height,d:xAxis?i.width:depth};
  });
  if(i.road){
   // Clearance above the road must also stay open, including at its midpoint.
   for(let d=0;d<i.run;d+=8){
    const a=rampPoint(r,i,d/i.run),b=rampPoint(r,i,(d+8)/i.run);
    clear.push({x:(a.x+b.x)/2,y:(a.y+b.y+height)/2,z:(a.z+b.z)/2,
     w:xAxis?8:i.width,h:height+(b.y-a.y),d:xAxis?i.width:8});
   }
  }
  const blocked=layout.some(({parts:other})=>other.some(b=>clear.some(p=>solidHit(p,b))||parts.some(p=>solidHit(p,b))));
  const crossing=ramps.some(({r:room,i:other})=>other!==i&&rampParts(room,other).some(b=>parts.some(p=>solidHit(p,b))));
  if(blocked||crossing)return'坂や乗り口がふさがっているよ。空いている床の辺につなごう。';
 }
 return'';
}
export function levelProblem(rooms){const links=pipeLinksProblem(rooms);if(links)return links;const stairs=stairSupportProblem(rooms);if(stairs)return stairs;for(const r of rooms){if(!Number.isFinite(r.y??0)||(r.y??0)<-32||(r.y??0)>LEVEL_MAX_Y)return'この高さまでだよ。';const lower=rooms.some(b=>b.id!==r.id&&(b.y??0)<(r.y??0)&&overlaps(r,b));if((lower||(r.y??0)>48)&&!floorSupported(r,rooms))return'上の床を支える壁や四隅の柱を残そう。';}
 const parts=rooms.map(r=>{const parts=[...floorParts(r),...levelParts(r),...structureParts(r).filter(p=>p.girder&&!p.installed)];return{r,parts,bounds:{x0:Math.min(...parts.map(p=>p.x-p.w/2)),x1:Math.max(...parts.map(p=>p.x+p.w/2)),z0:Math.min(...parts.map(p=>p.z-p.d/2)),z1:Math.max(...parts.map(p=>p.z+p.d/2))}};});for(let n=0;n<parts.length;n++)for(let k=0;k<n;k++){const a=parts[n],b=parts[k];if(a.bounds.x0>b.bounds.x1||b.bounds.x0>a.bounds.x1||a.bounds.z0>b.bounds.z1||b.bounds.z0>a.bounds.z1)continue;if(a.parts.some(p=>b.parts.some(q=>solidHit(p,q)&&!pipeJointContact(p,q))))return'上の階と壁や部品が重なるよ。';}return linkedRampProblem(parts);
}
function frame(r,height){if(girderFloorSupported({...r,id:-1,y:(r.y??0)+3+height},[r]))return;const future={...r,id:-1,y:(r.y??0)+3+height},points=[0,1].flatMap(x=>[0,1].map(z=>({x:x?r.x1-(r.x1-r.x0>=32?12:4):r.x0+(r.x1-r.x0>=32?12:4),z:z?r.z1-(r.z1-r.z0>=32?12:4):r.z0+(r.z1-r.z0>=32?12:4)})));for(let n=0;n<4;n++){if(bearing(future,levelParts(r))[n])continue;const p=points[n],existing=details(r).find(i=>i.kind==='column'&&i.x===p.x&&i.z===p.z);if(existing){ok(!details(r).some(i=>['beam','girder'].includes(i.kind)&&(i.a===existing.id||i.b===existing.id)),'梁につながる柱の高さをそろえよう。');existing.height=height;}else{r.structure??={version:1,nextId:1,items:[]};ok(r.structure.items.length<16,'支柱を立てるため、使わない部品を外そう。');const metal=r.floorMaterial==='steel';r.structure.version=Math.max(r.structure.version,metal?12:1);r.structure.items.push({id:r.structure.nextId++,kind:'column',...(metal?{material:'steel'}:{}),...p,height});}}}
export function repeatLevels(rooms,a,nextId){let room=rooms.find(r=>r.id===a.id);try{ok(room,'重ねる階の床を押してえらぼう。');ok(Number.isInteger(a.count)&&a.count>=1&&a.count<=3,'上へ引いて1〜3階を重ねよう。');const originals=clone(floorGroup(rooms,a.id));ok(rooms.length+originals.length*a.count<=16,'床は合わせて16枚までだよ。');const height=Math.max(48,...originals.flatMap(r=>levelParts(r).map(p=>Math.ceil((p.y+p.h/2-(r.y??0)-3)/8)*8))),step=height+3;ok(height<=128,'低い柱や壁の階から重ねよう。');ok((room.y??0)+a.count*step<=LEVEL_MAX_Y,'この高さまでだよ。');const previewRooms=[],originalIds=originals.map(r=>r.id);let below=originalIds.map(id=>rooms.find(r=>r.id===id));for(let level=1;level<=a.count;level++){for(const r of below){frame(r,height);if(level===1&&JSON.stringify(r)!==JSON.stringify(originals.find(o=>o.id===r.id)))previewRooms.push(clone(r));}const added=originals.map(r=>{const copy=clone(r);if(copy.structure){copy.structure.items=copy.structure.items.filter(i=>i.kind!=='girder'&&i.kind!=='ramp'&&i.kind!=='riser'&&i.kind!=='branch');for(const i of copy.structure.items)if(holdsWater(i))i.waterQ=0;}return{...copy,id:nextId++,y:(r.y??0)+step*level};});rooms.push(...added);previewRooms.push(...added);below=added;}room=below[originalIds.indexOf(a.id)];return{rooms,room,selected:room.id,nextId,previewRooms,addedCount:originals.length*a.count,levelCount:a.count,step,problem:''};}catch(e){return{room,problem:e.message};}}

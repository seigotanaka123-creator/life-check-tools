import {cranePoint,craneChassisFrame,cranePartGround,craneGroundHeight,cranePartFlatGround,craneGroundCeiling} from './imasora-construction-crane-ground.mjs?v=120ov';
import {boxesOverlap3D} from './imasora-construction-native-dump-pose.mjs?v=120pv';
import {groundPoint} from './imasora-construction-vehicle-ground-frame.mjs?v=120ou';
import {inWorkArea,sharedSupply,assertVehicleField,workArea} from './imasora-construction-field-area.mjs?v=120ov';
// Stage 4-1: inert, uniquely identified loan parts. No game inventory/economy access.
import {initialLoaderState,stepLoader,actLoader,boardOption,transitionPoints,routeClear,localToWorld,polygon,polygonsOverlap,SITE,SAFE_ZONE} from './imasora-construction-loader-physics.js?v=120ov';
import {cranePlayer,stepCraneWalker,craneWalkingRouteClear} from './imasora-construction-crane-walk.js?v=120pv';
import {craneOutriggerVolumes,overlapsOutrigger,hookSupportDepth,hookOutriggerHit} from './imasora-construction-crane-outriggers.js?v=120pv';
export const CRANE={minReach:42,maxReach:152,slew:.48,extend:26,hoist:23,gravity:65,snap:6,rotationSeconds:1.8};
export const PARTS=[
  {id:'panel-1',name:'床板 A',w:52,h:6,d:30,x:0,z:16,color:0xdab573},
  {id:'post-1',name:'柱 A',w:18,h:36,d:18,x:-75,z:30,color:0xc49d66},
  {id:'post-2',name:'柱 B',w:18,h:36,d:18,x:75,z:30,color:0xc49d66},
  {id:'wall-1',name:'壁 A',w:52,h:36,d:6,x:-88,z:95,color:0xe2c690},
  {id:'wall-2',name:'壁 B',w:52,h:36,d:6,x:88,z:95,color:0xe2c690},
  {id:'beam-1',name:'長い梁',w:100,h:8,d:18,x:0,z:145,color:0xac8152},
  {id:'panel-2',name:'床板 B',w:52,h:6,d:30,x:0,z:75,color:0xdab573}
];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),copy=s=>structuredClone(s),EPS=.02;
const rotationAngle=r=>{const t=clamp(r.elapsed/CRANE.rotationSeconds,0,1);return r.start+Math.PI/2*t*t*(3-2*t);};
export const bounds=p=>polygon({x:p.x,z:p.z,heading:p.angle||0},p.w,p.d);
export function initialCrane(){const rig=initialLoaderState();rig.player=cranePlayer(rig.player);return{schemaVersion:1,revision:0,rig,work:false,deployment:0,boom:{yaw:0,reach:70,cable:54.5},held:null,snap:true,parts:PARTS.map(p=>({...p,y:0,angle:0,vx:0,vz:0,vy:0,fixed:false})),history:[],message:'「運転席に乗る」→「クレーン作業へ」。最初の床板はフックの真下にあります。'};}
export function tip(s){return cranePoint(s,Math.sin(s.boom.yaw)*s.boom.reach,42+s.boom.reach*.35,26+Math.cos(s.boom.yaw)*s.boom.reach);}
export function hook(s){const p=s.parts.find(p=>p.id===s.held);return p?{x:p.x,z:p.z,y:p.y+p.h+4}:{...tip(s),y:tip(s).y-s.boom.cable};}
function footprint(o){return polygon({x:o.x,z:o.z,heading:Number.isFinite(o.angle)?o.angle:0},o.width,o.depth);}
function pointInside(p,poly){let sign=0;for(let i=0;i<4;i++){const a=poly[i],b=poly[(i+1)%4],cross=(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);if(Math.abs(cross)<.01)continue;const next=Math.sign(cross);if(sign&&sign!==next)return false;sign=next;}return true;}
const validExternal=o=>o&&[o.x,o.z,o.width,o.depth,o.height,o.minY??0,o.angle??0].every(Number.isFinite)&&o.width>0&&o.depth>0&&o.height>(o.minY??0);
const contactQueries=new WeakMap();
// Use the same conservative extents as externalNear. Keep the source order
// so simultaneous contacts still report the same first obstacle.
export function prepareCraneContacts(external){
 if(external.length<32||contactQueries.has(external))return;
 const cells=new Map(),large=[],size=48,cell=value=>Math.floor(value/size);
 external.forEach((obstacle,index)=>{
  if(!validExternal(obstacle))return;
  const radius=(obstacle.width+obstacle.depth)/2+EPS;
  const left=cell(obstacle.x-radius),right=cell(obstacle.x+radius);
  const front=cell(obstacle.z-radius),back=cell(obstacle.z+radius);
  const entry={obstacle,index};
  if(![left,right,front,back].every(Number.isSafeInteger)||(right-left+1)*(back-front+1)>64){large.push(entry);return;}
  for(let x=left;x<=right;x++)for(let z=front;z<=back;z++){
   const key=x+','+z,bucket=cells.get(key);
   if(bucket)bucket.push(entry);else cells.set(key,[entry]);
  }
 });
 contactQueries.set(external,(position,radius)=>{
  const left=cell(position.x-radius),right=cell(position.x+radius);
  const front=cell(position.z-radius),back=cell(position.z+radius);
  if(![left,right,front,back].every(Number.isSafeInteger)||(right-left+1)*(back-front+1)>128)return external;
  if(left===right&&front===back&&!large.length)return (cells.get(left+','+front)??[]).map(entry=>entry.obstacle);
  const found=new Set(large);
  for(let x=left;x<=right;x++)for(let z=front;z<=back;z++){
   for(const entry of cells.get(x+','+z)??[])found.add(entry);
  }
  return [...found].sort((a,b)=>a.index-b.index).map(entry=>entry.obstacle);
 });
}
function nearbyContacts(external,position,radius){
 return contactQueries.get(external)?.(position,radius)??external;
}
// The sum of half-sides encloses every heading of the authored rectangle.
// Leave the final contact and support tests to the existing polygons.
function externalNear(point,o,radius){
 const span=radius+(o.width+o.depth)/2+EPS;
 return Math.abs(point.x-o.x)<=span&&Math.abs(point.z-o.z)<=span;
}
function externalOverlap(p,o){return validExternal(o)&&externalNear(p,o,(p.w+p.d)/2)&&p.y<o.height-EPS&&p.y+p.h>(o.minY??0)+EPS&&polygonsOverlap(bounds(p),footprint(o));}
function externalPointOverlap(point,o,radius=4.2){return validExternal(o)&&externalNear(point,o,radius*2)&&point.y+5.6>(o.minY??0)+EPS&&point.y-2.7<o.height-EPS&&polygonsOverlap(polygon({x:point.x,z:point.z,heading:0},radius*2,radius*2),footprint(o));}
function externalBeamOverlap(point,o,radius=4){return validExternal(o)&&externalNear(point,o,radius*2)&&point.y+radius>(o.minY??0)+EPS&&point.y-radius<o.height-EPS&&polygonsOverlap(polygon({x:point.x,z:point.z,heading:0},radius*2,radius*2),footprint(o));}
function alongArm(base,end,visit){
 for(let i=1;i<=60;i++){
  const t=i/60,p={x:base.x+(end.x-base.x)*t,y:base.y+(end.y-base.y)*t,z:base.z+(end.z-base.z)*t};
  const result=visit(p);
  if(result)return result;
 }
 return null;
}
function armPartContact(s,p){
 const end=tip(s),base=cranePoint(s,0,42,26);
 const c=Math.cos(p.angle||0),sn=Math.sin(p.angle||0),w=p.w/2,d=p.d/2;
 const r=4*(Math.abs(c)+Math.abs(sn)),hx=4+Math.abs(c)*w+Math.abs(sn)*d,hz=4+Math.abs(sn)*w+Math.abs(c)*d;
 let sum=0,peak=0;
 if(p.x+hx<=Math.min(base.x,end.x)||p.x-hx>=Math.max(base.x,end.x)
    ||p.z+hz<=Math.min(base.z,end.z)||p.z-hz>=Math.max(base.z,end.z)
    ||p.y+p.h+4<=Math.min(base.y,end.y)||p.y-4>=Math.max(base.y,end.y))return {sum,peak};
 alongArm(base,end,q=>{
  const dx=q.x-p.x,dz=q.z-p.z;
  // Use both axes of the beam and both axes of the arm's collision box.
  const depth=Math.min(q.y+4-p.y,p.y+p.h-q.y+4,
   w+r-Math.abs(c*dx-sn*dz),d+r-Math.abs(sn*dx+c*dz),hx-Math.abs(dx),hz-Math.abs(dz));
  if(depth>0){sum+=depth;peak=Math.max(peak,depth);}
 });
 return {sum,peak};
}
function contactCaption(name){
 if(typeof name!=='string'||!name.startsWith('reel-'))return name;
 if(name.includes('-ramp-'))return '坂の部材';
 if(name.includes('-rail-'))return '手すり';
 if(name.endsWith('-post'))return '柱';
 if(name.includes('-girder-')||name.endsWith('-beam'))return '梁';
 if(name.includes('-stair-'))return '階段';
 if(name.includes('-wall-')||/-(north|east|south|west)$/.test(name))return '壁';
 return '建築部材';
}
function armMotionProblem(previous,s,external){
 // Straight retraction removes a section of the existing line. Re-sampling
 // that shorter line must never mistake an old contact for a new collision.
 const retracting=previous.deployment===s.deployment
  &&previous.boom.yaw===s.boom.yaw&&s.boom.reach<previous.boom.reach;
 if(retracting)return null;
 for(const p of s.parts){
  if(p.id===s.held)continue;
  const next=armPartContact(s,p);
  if(next.peak<=0)continue;
  const start=armPartContact(previous,p);
  // For older saves, permit only directions that reduce existing contact.
  if(start.peak<=0||next.peak>start.peak+1e-8||next.sum>=start.sum-1e-8)return p.name;
 }
 return alongArm(cranePoint(s,0,42,26),tip(s),point=>{
  const hit=nearbyContacts(external,point,8).find(o=>externalBeamOverlap(point,o));
  return hit?(hit.name||hit.id||'建材'):null;
 });
}
export function collides(s,p,{ignoreGround=false,external=[]}={}){
  const b=bounds(p);
  if(b.some(q=>!inWorkArea(q,s.rig.vehicle,2)))return'外周の柵';
  if(!ignoreGround){const floor=cranePartGround(p,external,{collision:true});if(floor===null||p.y<floor-.0001)return'地面';}
  if(!s.rig.vehicle.field&&polygonsOverlap(b,footprint(SAFE_ZONE)))return'歩行者退避エリア';
  const g=craneChassisFrame(s);if(g?boxesOverlap3D({position:[p.x,p.y+p.h/2,p.z],half:[p.w/2,p.h/2,p.d/2],heading:p.angle||0},{position:groundPoint(g,0,22,0),half:[34,22,43],axes:g.axes}):p.y<44&&polygonsOverlap(b,polygon(s.rig.vehicle,68,86)))return'車体';
  // Match all four beams, vertical legs and outer foot plates, also mid-extension.
  if(craneOutriggerVolumes(s).some(q=>overlapsOutrigger(p,q)))return'支持脚';
  for(const q of s.parts)if(q.id!==p.id&&p.y<q.y+q.h-EPS&&p.y+p.h>q.y+EPS&&polygonsOverlap(b,bounds(q)))return q.name;
  for(const o of nearbyContacts(external,p,(p.w+p.d)/2))if(externalOverlap(p,o))return o.name||o.id||'建材';
  return'';
}
export function supportAt(s,p,external=[]){
  const candidates=nearbyContacts(external,p,(p.w+p.d)/2);
  const upper=craneGroundCeiling(p,external),far=Number.isFinite(upper)&&p.y-upper>14,ground=far?upper:cranePartGround(p,external),poly=bounds(p),levels=[...(far||ground===null||!cranePartFlatGround(p,external)?[]:[ground]),...s.parts.filter(q=>q.id!==p.id&&q.fixed&&q.y+q.h<=p.y+14&&polygonsOverlap(poly,bounds(q))).map(q=>q.y+q.h),...candidates.filter(o=>validExternal(o)&&o.height<=p.y+14&&externalNear(p,o,(p.w+p.d)/2)&&polygonsOverlap(poly,footprint(o))).map(o=>o.height)].sort((a,b)=>b-a);
  for(const y of levels){
    if(y===ground)return{y,ids:[]};
    const supports=s.parts.filter(q=>q.id!==p.id&&q.fixed&&Math.abs(q.y+q.h-y)<.05);
    const materialSupports=candidates.filter(o=>validExternal(o)&&Math.abs(o.height-y)<.05&&externalNear(p,o,(p.w+p.d)/2));
    // Two separated bearing points carry a beam/bridge; unsupported cantilevers are refused.
    const pose={x:p.x,z:p.z,heading:p.angle};
    const spans=[.3,.4,.45].flatMap(r=>[[localToWorld(pose,-p.w*r,0),localToWorld(pose,p.w*r,0)],[localToWorld(pose,0,-p.d*r),localToWorld(pose,0,p.d*r)]]);
    if(spans.some(pair=>pair.every(v=>supports.some(q=>pointInside(v,bounds(q)))||materialSupports.some(o=>pointInside(v,footprint(o))))))return{y,ids:[...supports.filter(q=>polygonsOverlap(poly,bounds(q))).map(q=>q.id),...materialSupports.filter(o=>polygonsOverlap(poly,footprint(o))).map(o=>o.id||o.name||'建材')]};
  }return{y:ground??0,ids:[],unsupported:true};
}
export function placement(s,external=[],landing=null){
  const p=s.parts.find(p=>p.id===s.held);if(!p)return null;
  if(landing&&(Object.keys(landing).sort().join('|')!=='x|z'||![landing.x,landing.z].every(Number.isFinite)||Math.hypot(landing.x-p.x,landing.z-p.z)>1.2))throw Error('フックを置き先のすぐ上へ運ぼう。');
  const candidate={...p,x:landing?landing.x:s.snap?(Math.round(p.x/CRANE.snap)*CRANE.snap||0):p.x,z:landing?landing.z:s.snap?(Math.round(p.z/CRANE.snap)*CRANE.snap||0):p.z};
  const support=supportAt(s,candidate,external);candidate.y=support.y;
  let reason=candidate.y<0?'ここは低すぎるよ。高さ0より上の支えに置こう。':support.unsupported?'地面を平らにするか、支えの上へ置こう。':s.rotation?'部材を回転中です。止まってから設置できます。':collides(s,candidate,{external});
  if(!reason&&Math.abs(p.y-candidate.y)>14)reason='もう少し巻き下げてください';
  if(!reason&&Math.hypot(p.vx,p.vz)>12)reason='揺れが落ち着くまで少し待ってください';
  if(!reason&&landing)reason=cargoPathHit(s,p,candidate,external);
  const t=tip(s);if(!reason&&(t.y-(candidate.y+p.h+4)<3||Math.hypot(candidate.x-t.x,candidate.z-t.z)>22))reason='フックを置き場所の上へ寄せてください';
  if(!reason&&armPartContact(s,candidate).peak>0)reason='この位置ではアームが部材に当たるよ。アームが部材の上を通る位置に合わせよう。';
  return{candidate,support,ok:!reason,reason:typeof reason==='string'&&reason.startsWith('reel-')?`ここでは${contactCaption(reason)}に当たるよ。置く場所をずらそう。`:reason||'ここに設置できます'};
}
function pickCandidate(s){
  if(!s.work||s.deployment<1||s.held)return null;
  const h=hook(s);
  return s.parts.filter(p=>Math.hypot(p.x-h.x,p.z-h.z)<18&&h.y>=p.y+p.h-1&&h.y<=p.y+p.h+22&&Math.abs(p.vy)<.1).sort((a,b)=>Math.hypot(a.x-h.x,a.z-h.z)-Math.hypot(b.x-h.x,b.z-h.z))[0]||null;
}
function pickCableProblem(cable){
 if(cable<3)return 'アームを伸ばして、フックの高さを確保してください。';
 if(cable>100)return 'ワイヤーが届かないよ。アームを縮めて位置を合わせるか、部材の近くに停め直そう。';
 return '';
}
export function pickCraneCableProblem(s){
 const p=pickCandidate(s);
 return p?pickCableProblem(tip(s).y-(p.y+p.h+4)):'';
}
export function pickOption(s){
 const p=pickCandidate(s);
 return p&&!pickCableProblem(tip(s).y-(p.y+p.h+4))?p:null;
}
function record(s,action,id){s.revision++;s.history.push({revision:s.revision,action,id});if(s.history.length>60)s.history.shift();}
function obstacles(s,external=[]){
  const items=s.parts.filter(p=>p.y<(s.rig.mode==='foot'?26.8:44)).map(p=>({...p,id:p.name}));
  // Stowed supports belong to the moving chassis, not stationary obstacles to
  // feed back into the driver's own footprint test.
  if(s.deployment>0)items.push(...craneOutriggerVolumes(s));
  const local=items.map(p=>{const b=bounds(p),xs=b.map(v=>v.x),zs=b.map(v=>v.z);return{id:p.id,x:(Math.min(...xs)+Math.max(...xs))/2,z:(Math.min(...zs)+Math.max(...zs))/2,width:Math.max(...xs)-Math.min(...xs),depth:Math.max(...zs)-Math.min(...zs),height:p.y+p.h};});
  const maxY=s.rig.mode==='foot'?26.8:44;
  const base=craneChassisFrame(s)?.position[1]??0;return[...local,...external.filter(o=>validExternal(o)&&(o.minY??0)<base+maxY&&o.height>base+8&&o.height>(craneGroundHeight(external,o.x,o.z)??-Infinity)+.05)];
}
export function craneObstacles(s,external=[]){return obstacles(s,external);}
export function craneBoardOption(s,external=[]){
  if(Math.abs(s.rig.player.y)>.05||Math.abs(s.rig.player.vy||0)>.1)return null;
  const option=boardOption(s.rig,obstacles(s,external));return option&&craneWalkingRouteClear(s,option.path)?option:null;
}
export function craneExitOption(s,external=[]){
  if(s.rig.mode!=='driving'||Math.abs(s.rig.vehicle.speed)>.8)return null;
  for(const side of[-1,1]){const path=transitionPoints(s.rig.vehicle,side,false);if(routeClear(path,obstacles(s,external),s.rig.vehicle)&&craneWalkingRouteClear(s,path))return{side,path};}
  return null;
}
export function actCrane(state,action,external=[],landing=null){
  const s=copy(state);s.message='';
  if(action==='home'){delete s.rotation;s.rig=actLoader(s.rig,'home',obstacles(s,external));s.message='レンだけ安全エリアに戻りました。車両と部材はそのままです。';record(s,action,null);return s;}
  if(action==='interact'){
    if(s.work&&s.rig.mode==='driving'){s.message='先に部材を置き、「走行へ戻る」でクレーンを格納してください。';return s;}
    const boarding=s.rig.mode==='foot',option=boarding?craneBoardOption(s,external):craneExitOption(s,external);
    if(!option){s.message='乗降経路と頭上を空け、地面のステップ前から乗り降りしてください。';return s;}
    s.rig=actLoader(s.rig,'interact',obstacles(s,external));
    // The shared vehicle animation remains unchanged, but use the exit whose
    // complete head corridor passed the crane's 3D test, including the right side.
    s.rig.transition={...s.rig.transition,path:option.path,side:option.side};
    if(!boarding)s.rig.message=`${option.side<0?'左':'右'}の開いた経路から降ります。`;
    s.message=s.rig.message;record(s,action,null);return s;
  }
  if(action==='snap'){s.snap=!s.snap;s.message=s.snap?'面合わせ補助を有効にしました。':'自由位置で設置します。';record(s,action,null);return s;}
  if(s.rig.mode!=='driving'){s.message='運転席に乗って操作してください。';return s;}
  if(action==='mode'){
    if(s.held){s.message='吊った部材を設置するか、下ろしてから切り替えてください。';return s;}
    if(Math.abs(s.rig.vehicle.speed)>.8){s.message='ブレーキで停車してください。';return s;}
    const clearance=deploymentClearance(s,s.work?0:1,external);
    if(clearance==='部材'){s.message='支持脚の展開・格納経路が塞がっています。周囲の部材を離してください。';return s;}
    if(clearance==='フックと部材'){s.message=s.work?'格納するとフックが部材に当たるよ。先に巻き上げるか、部材から離そう。':'展開するとフックが部材に当たるよ。周りが空いた位置で作業しよう。';return s;}
    if(clearance==='フック'){
      if(s.work){s.message='格納経路でフックが支持脚に当たります。先に巻き上げてください。';return s;}
      // With no load, prepare a safe hook height while still folded. The normal
      // deployment animation then opens it gradually; no material is moved.
      s.boom.cable=Math.min(s.boom.cable,tip(s).y-16);
    }
    s.work=!s.work;s.rig.vehicle.speed=0;s.message=s.work?'支持脚を展開しています。':'クレーンを格納しています。';record(s,action,null);return s;
  }
  if(!s.work||s.deployment<1){s.message='作業モードの展開完了を待ってください。';return s;}
  if(action==='pick'){
    const p=pickCandidate(s);if(!p){s.message='フックを部材の中央の上へ。巻き下げて近づけてください。';return s;}
    if(collides(s,p,{external})){s.message='部材が本体のアマネ星土へ食い込んでいるため吊れません。先に接触を解消してください。';return s;}
    // Placement searches nearby heights for snapping; removal must only consider
    // actual bottom-to-top contact, not a lower floor within that search window.
    const dependent=s.parts.find(q=>q.id!==p.id&&q.fixed&&Math.abs(q.y-(p.y+p.h))<.05&&polygonsOverlap(bounds(q),bounds(p)));
    if(dependent){s.message=`${dependent.name}を支えています。上の部材から外してください。`;return s;}
    const t=tip(s),cable=t.y-(p.y+p.h+4),problem=pickCableProblem(cable);if(problem){s.message=problem;return s;}
    p.fixed=false;p.vx=p.vz=p.vy=0;s.held=p.id;s.boom.cable=cable;s.message=`${p.name}に吊り索を掛けました。「巻上げ」で持ち上げてください。`;record(s,action,p.id);return s;
  }
  const p=s.parts.find(p=>p.id===s.held);if(!p)return s;
  if(s.rotation&&['rotate','place','release'].includes(action)){s.message='部材を回転中です。停止までお待ちください。追加の回転は予約しません。';return s;}
  if(action==='rotate'){
    const start=p.angle;for(let i=1;i<=36;i++){const q={...p,angle:start+Math.PI/2*i/36};if(collides(s,q,{external})){s.message='回転する途中に部材や車体があるため回せません。先に持ち上げてください。';return s;}}
    p.angle=((start%(Math.PI*2))+Math.PI*2)%(Math.PI*2);s.rotation={partId:p.id,start:p.angle,elapsed:0};s.message=`${p.name}を機械で90°回転しています。`;record(s,action,p.id);
  }
  if(action==='place'){
    const preview=placement(s,external,landing);if(!preview.ok){s.message=preview.reason;return s;}
    Object.assign(p,preview.candidate,{fixed:true,vx:0,vz:0,vy:0});s.held=null;s.message=`${p.name}を設置しました。同じフックでまた外せます。`;record(s,action,p.id);
  }
  if(action==='release'){s.held=null;p.fixed=false;p.vy=0;s.message=`${p.name}の吊り索を外しました。部材は消えず、下の面に落下します。`;record(s,action,p.id);}
  return s;
}
// The motor changes the physical pose, not a separate render-only angle. Sweep
// small arc segments so a moving load cannot clip a thin wall between frames.
function stepCargoRotation(s,dt,external=[]){
  const r=s.rotation;if(!r)return;
  const p=s.parts.find(p=>p.id===s.held);
  if(!p||p.id!==r.partId||s.rig.mode!=='driving'){delete s.rotation;return;}
  const elapsed=Math.min(CRANE.rotationSeconds,r.elapsed+dt),target=rotationAngle({...r,elapsed});
  const start=p.angle,n=Math.max(1,Math.ceil(Math.abs(target-start)*Math.hypot(p.w,p.d)/2/.25));
  for(let i=1;i<=n;i++){
    const angle=start+(target-start)*i/n,hit=collides(s,{...p,angle},{external});
    if(hit){p.angle%=Math.PI*2;delete s.rotation;s.message=`回転中に${contactCaption(hit)}へ接触するため停止しました。巻上げや離れる方向へ操作してください。`;return;}
    p.angle=angle;
  }
  r.elapsed=elapsed;
  if(elapsed>=CRANE.rotationSeconds-1e-9){p.angle=(r.start+Math.PI/2)%(Math.PI*2);delete s.rotation;s.message=`${p.name}を90°回して停止しました。`;}
}
// Contact removes only obstructed motion. Never roll back an independent winch
// command merely because pendulum sway is pushing sideways into a column.
function cargoPathHit(s,old,p,external=[]){
  const steps=Math.max(1,Math.ceil(Math.hypot(p.x-old.x,p.y-old.y,p.z-old.z)/.3));
  for(let i=1;i<=steps;i++){
    const t=i/steps,q={...p,x:old.x+(p.x-old.x)*t,y:old.y+(p.y-old.y)*t,z:old.z+(p.z-old.z)*t};
    const hit=collides(s,q,{external});if(hit)return hit;
    if(hookOutriggerHit(s,{x:q.x,z:q.z,y:q.y+q.h+4}))return'支持脚';
  }return'';
}
// Check the swept extension/retraction, including the foot's vertical movement.
// The visible folded hook is above the front deck, not at its working endpoint.
function deploymentClearance(s,target,external=[]){
  let hookHit=false;
  const workingHook=hook({...s,deployment:1}),folded=cranePoint({...s,deployment:0},0,24,34);
  for(let i=0;i<=80;i++){
    const k=s.deployment+(target-s.deployment)*i/80,q={...s,deployment:k};
    for(const b of craneOutriggerVolumes(q)){
      const poly=bounds(b);
      if(poly.some(p=>!inWorkArea(p,s.rig.vehicle))||(!s.rig.vehicle.field&&polygonsOverlap(poly,footprint(SAFE_ZONE)))||s.parts.some(p=>overlapsOutrigger(p,b))||external.some(o=>validExternal(o)&&overlapsOutrigger({x:o.x,z:o.z,y:o.minY??0,w:o.width,h:o.height-(o.minY??0),d:o.depth,angle:o.angle??0},b)))return'部材';
    }
    const h={x:folded.x+(workingHook.x-folded.x)*k,z:folded.z+(workingHook.z-folded.z)*k,y:folded.y+(workingHook.y-folded.y)*k};
    if(nearbyContacts(external,h,8.4).some(o=>externalPointOverlap(h,o)))return'フックと部材';
    if(hookOutriggerHit(q,h))hookHit=true;
  }
  return hookHit?'フック':'';
}
// Empty hooks used to bypass cargo collision entirely. Sweep actual winch,
// extension and slew motion in <= .2-unit arc steps, stopping at contact. Try
// independent axes too, so the operator can always lift/retreat from a support.
function solveEmptyHookContact(s,prior,external=[]){
  const boxes=craneOutriggerVolumes(s),requested={...s.boom},old=prior.boom;
  const distance=Math.max(old.reach,requested.reach)*Math.abs(requested.yaw-old.yaw)+1.35*Math.abs(requested.reach-old.reach)+Math.abs(requested.cable-old.cable);
  const steps=Math.max(1,Math.ceil(distance/.2)),delta=Object.fromEntries(['yaw','reach','cable'].map(k=>[k,(requested[k]-old[k])/steps]));
  let boom={...old},contact=false;
  const blocked=(from,to)=>{
    const a=hook({...s,boom:from}),b=hook({...s,boom:to});
    const ground=craneGroundHeight(external,b.x,b.z);if(!Number.isFinite(ground)||b.y<ground+4-1e-7&&b.y<a.y-1e-8)return true;
    const distance=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),count=Math.max(1,Math.ceil(distance/.2));
    for(let i=1;i<=count;i++){const t=i/count,q={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};if(nearbyContacts(external,q,8.4).some(o=>externalPointOverlap(q,o)))return true;}
    // Old saves may already contain a penetrated empty hook. Allow motion out
    // without allowing deeper penetration or snapping the hook through the foot.
    return boxes.some(box=>hookSupportDepth(b,box)>Math.max(1e-6,hookSupportDepth(a,box)+1e-8));
  };
  for(let i=0;i<steps;i++){
    const full=Object.fromEntries(Object.keys(delta).map(k=>[k,boom[k]+delta[k]]));
    if(!blocked(boom,full)){boom=full;continue;}
    contact=true;
    for(const key of['cable','reach','yaw']){
      if(!delta[key])continue;
      const next={...boom,[key]:boom[key]+delta[key]};
      if(!blocked(boom,next)){boom=next;continue;}
      let low=0,high=1;
      for(let n=0;n<12;n++){const t=(low+high)/2;if(blocked(boom,{...boom,[key]:boom[key]+delta[key]*t}))high=t;else low=t;}
      boom[key]+=delta[key]*low;
    }
  }
  s.boom=boom;
  if(contact)s.message='フックが支持脚または本体アマネ星土に接触中です。巻上げや離れる方向へ操作できます。';
  else if(s.message.startsWith('フックが支持脚'))s.message='接触を抜けました。引き続きクレーンを操作できます。';
}
function solveCargoContact(s,prior,dt,external=[]){
  const old=prior.parts.find(p=>p.id===s.held),requested=s.boom,previous=prior.boom;
  const choices=[requested,{...requested,yaw:previous.yaw},{...requested,reach:previous.reach},
    {...previous,cable:requested.cable},{...requested,cable:previous.cable},
    {...previous,yaw:requested.yaw},{...previous,reach:requested.reach},previous];
  const seen=new Set();let contact='';
  for(const boom of choices){
    const key=JSON.stringify(boom);if(seen.has(key))continue;seen.add(key);
    const t=tip({...s,boom}),length=Math.max(4,boom.cable),spring=CRANE.gravity/length;
    const vx=old.vx+((t.x-old.x)*spring-old.vx*1.7)*dt,vz=old.vz+((t.z-old.z)*spring-old.vz*1.7)*dt;
    let x=old.x+vx*dt,z=old.z+vz*dt;
    const radial=Math.hypot(x-t.x,z-t.z),maxRadius=length*.65;
    if(radial>maxRadius){x=t.x+(x-t.x)*maxRadius/radial;z=t.z+(z-t.z)*maxRadius/radial;}
    const candidates=[[x,z],[old.x,z],[x,old.z],[old.x,old.z]];
    for(let i=0;i<candidates.length;i++){
      const [cx,cz]=candidates[i],r=Math.hypot(cx-t.x,cz-t.z);if(r>maxRadius+.000001)continue;
      const p={...old,x:cx,z:cz,y:t.y-Math.sqrt(Math.max(0,length*length-r*r))-old.h-4,
        vx:Math.abs(cx-x)<.000001?vx:0,vz:Math.abs(cz-z)<.000001?vz:0};
      const hit=cargoPathHit(s,old,p,external);if(hit){contact=hit;continue;}
      // Do not keep pulling the boom farther past a blocked load. Retreat and
      // tangential movement remain available; the winch remains independent.
      if(i>0&&(boom.yaw!==previous.yaw||boom.reach!==previous.reach)){
        const prevTip=tip(prior);
        if(Math.abs(cx-x)>.000001&&Math.abs(t.x-cx)>Math.abs(prevTip.x-old.x)+.000001)continue;
        if(Math.abs(cz-z)>.000001&&Math.abs(t.z-cz)>Math.abs(prevTip.z-old.z)+.000001)continue;
      }
      return{part:p,boom:{...boom},contact:i>0||key!==JSON.stringify(requested)?contact:''};
    }
  }
  return{part:{...old,vx:0,vz:0},boom:{...previous},contact:contact||'障害物'};
}
export function stepCrane(state,input,dt,external=[]){
  if(!Number.isFinite(dt)||dt<=0||dt>.05)throw new Error('更新刻みが不正です。');
  const s=copy(state),before=JSON.stringify([s.rig,s.boom,s.parts,s.deployment,s.rotation]);
  s.deployment=clamp(s.deployment+(s.work?1:-1)*dt/1.2,0,1);
  if((s.work||s.deployment>0)&&s.rig.mode==='driving')s.rig.vehicle.speed=0;
  else if(s.rig.mode==='foot'&&!s.rig.transition)s.rig=stepCraneWalker(s,s.rig,input,dt,external);
  else if(s.rig.transition&&!craneWalkingRouteClear(s,s.rig.transition.path)){
    s.rig={...s.rig,mode:s.rig.mode==='boarding'?'foot':'driving',transition:null,hit:'乗降経路',message:'頭上や乗降経路が塞がったため中止しました。'};
  }else s.rig=stepLoader(s.rig,input,dt,obstacles(s,external));
  if(s.rig.vehicle.steering===0)s.rig.vehicle.steering=0; // Canonicalize -0 for JSON round trips.
  if(s.work&&s.deployment===1&&s.rig.mode==='driving'){
    const cargo=s.parts.find(p=>p.id===s.held),hoistScale=cargo?.id.startsWith('structural-kit-')&&cargo.materialId==='earth-iron' ? .8 : 1;
    s.boom.yaw=clamp(s.boom.yaw+(input.slew||0)*CRANE.slew*dt,-Math.PI*.8,Math.PI*.8);
    s.boom.reach=clamp(s.boom.reach+(input.extend||0)*CRANE.extend*dt,CRANE.minReach,CRANE.maxReach);
    s.boom.cable=clamp(s.boom.cable-(input.hoist||0)*CRANE.hoist*hoistScale*dt,4,Math.min(100,tip(s).y-(craneGroundHeight(external,tip(s).x,tip(s).z)??0)-4));
    // The raised arm must not cut through an already-built upper wall/beam.
    const turning=s.boom.yaw!==state.boom.yaw||s.boom.reach!==state.boom.reach;
    const armHit=turning?armMotionProblem(state,s,external):null;
    if(armHit){s.boom={...state.boom,cable:clamp(s.boom.cable,4,Math.min(100,tip(state).y-4))};s.message=`アームが${contactCaption(armHit)}に当たるよ。離れる方向に旋回してから縮めよう。`;}
  }
  const held=s.parts.find(p=>p.id===s.held);
  if(held){
    const solved=solveCargoContact(s,state,dt,external);Object.assign(held,solved.part);s.boom=solved.boom;
    if(solved.contact)s.message=`${contactCaption(solved.contact)}に接触中です。接触する方向だけ止めています。巻上げや離れる方向へ操作できます。`;
    else if(/に接触中|に当たるため止めました/.test(s.message))s.message='接触を抜けました。引き続きクレーンを操作できます。';
  }else if(s.work&&s.deployment===1&&state.deployment===1)solveEmptyHookContact(s,state,external);
  stepCargoRotation(s,dt,external);
  for(const p of s.parts){
    if(p.fixed||p.id===s.held)continue;
    p.vy-=CRANE.gravity*dt;const target=p.y+p.vy*dt,n=Math.max(1,Math.ceil(Math.abs(target-p.y)/.35)),step=(target-p.y)/n;
    for(let i=0;i<n;i++){const q={...p,y:p.y+step};if(collides(s,q,{external})){p.vy=0;break;}p.y=q.y;}
    if(p.y<.02&&p.vy===0)p.y=0;
  }
  if(s.deployment===1&&state.deployment<1)s.message='作業準備OK。フック下の部材を「吊り索を掛ける」でつかめます。';
  if(s.deployment===0&&state.deployment>0)s.message='格納しました。走行・降車できます。';
  if(JSON.stringify([s.rig,s.boom,s.parts,s.deployment,s.rotation])!==before)s.revision++;
  return s;
}
function checksum(text){let n=2166136261;for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),16777619);return(n>>>0).toString(16);}
export function validateCrane(s,templates=PARTS,maxCargoHeight=s.highCargoVersion===1?260:180){
  if(s?.schemaVersion!==(s?.rig?.vehicle?.field?2:1)||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.parts)||s.parts.length!==templates.length||!Array.isArray(s.history)||s.history.length>60)throw new Error('クレーンの保存形式が不正です。');
  if(typeof s.work!=='boolean'||typeof s.snap!=='boolean'||!Number.isFinite(s.deployment)||s.deployment<0||s.deployment>1)throw new Error('作業状態が不正です。');
  if(!s.boom||!Number.isFinite(s.boom.yaw)||Math.abs(s.boom.yaw)>Math.PI*.8+.001||!Number.isFinite(s.boom.reach)||s.boom.reach<42||s.boom.reach>152||!Number.isFinite(s.boom.cable)||s.boom.cable<3||s.boom.cable>100)throw new Error('アームの状態が不正です。');
  for(const template of templates){const list=s.parts.filter(p=>p.id===template.id);if(list.length!==1)throw new Error('部材IDの重複・欠落があります。');const p=list[0];for(const k of['w','h','d','name','color'])if(p[k]!==template[k])throw new Error('部材の内容が一致しません。');for(const k of['x','y','z','angle','vx','vz','vy'])if(!Number.isFinite(p[k]))throw new Error('部材座標が不正です。');if(typeof p.fixed!=='boolean'||p.y<-.05||p.y>(typeof maxCargoHeight==='function'?maxCargoHeight(template):maxCargoHeight)||bounds(p).some(q=>!inWorkArea(q,s.rig.vehicle)))throw new Error('部材が保存範囲外です。');}
  if(s.held!==null&&(!s.work||!s.parts.some(p=>p.id===s.held&&!p.fixed)))throw new Error('吊り荷の台帳が不正です。');
  if(s.rotation!==undefined){
    const r=s.rotation,p=s.parts.find(p=>p.id===s.held);
    if(!r||!p||r.partId!==s.held||s.rig?.mode!=='driving'||!Number.isFinite(r.start)||r.start<0||r.start>=Math.PI*2||!Number.isFinite(r.elapsed)||r.elapsed<0||r.elapsed>=CRANE.rotationSeconds||Math.abs(p.angle-rotationAngle(r))>1e-7)throw new Error('部材回転の保存状態が不正です。');
  }
  if(!['foot','driving'].includes(s.rig?.mode)||s.rig.transition)throw new Error('乗り降りの完了後に保存してください。');
  for(const obj of[s.rig.vehicle,s.rig.player])for(const k of['x','z','heading'])if(!Number.isFinite(obj?.[k]))throw new Error('車両・乗員の位置が不正です。');
  for(const k of['speed','steering','wheelTravel'])if(!Number.isFinite(s.rig.vehicle[k]))throw new Error('走行状態が不正です。');
  if(!inWorkArea(s.rig.vehicle,s.rig.vehicle)||!inWorkArea(s.rig.player,s.rig.vehicle)||!Number.isFinite(s.rig.player.y))throw new Error('保存範囲外です。');
  if(s.rig.player.vy!==undefined&&(!Number.isFinite(s.rig.player.vy)||Math.abs(s.rig.player.vy)>2000))throw new Error('歩行速度が不正です。');
  for(const key of['grounded','ceilingHit','jumpHeld'])if(s.rig.player[key]!==undefined&&typeof s.rig.player[key]!=='boolean')throw new Error('歩行状態が不正です。');
  return s;
}
export function packCrane(s){validateCrane(s);const payload=JSON.stringify(s);return{kind:'crane-development-v1',payload,checksum:checksum(payload)};}
export function unpackCrane(p){if(p?.kind!=='crane-development-v1'||typeof p.payload!=='string'||p.checksum!==checksum(p.payload))throw new Error('保存データが壊れています。上書きせず停止しました。');return validateCrane(JSON.parse(p.payload));}

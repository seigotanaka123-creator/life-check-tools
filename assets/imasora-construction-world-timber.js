import{assertBeamUnpackContinuation}from'./imasora-construction-beam-unpack.mjs?v=120pv';
import{ownedTimberParts}from'./imasora-construction-kit-cargo.mjs?v=120pl';
import{releaseLiftCargo}from'./imasora-construction-board-lift-state.mjs?v=120pv';
import {TIMBER_YARDS} from './imasora-construction-yard-origins.mjs?v=120gb';
export {TIMBER_YARDS};
import {boxExtent} from './imasora-construction-native-dump-pose.mjs?v=120pv';
import {craneGroundContext,craneGroundObstacles} from './imasora-construction-crane-ground.mjs?v=120ov';
import {assertWorkField,inWorkArea} from './imasora-construction-field-area.mjs?v=120ov';
// Authoritative received timber; reuses the approved finite crane/float solver.
import {initialWorldTimberPhysics,validatePurchasedTimber,refreshTimberLedger,timberCopyTotals,timberPhysicsState,FLOOR_VOLUME} from './imasora-construction-purchased-timber.js?v=120pv';
import {cranePlayer,cranePersonBlocked,craneWalkVolumes} from './imasora-construction-crane-walk.js?v=120pv';
import {assemblyState,worldAssemblyAction,advanceWorldAssembly,validateWorldAssembly,floatingView,stepFloating} from './imasora-construction-world-timber-assembly.js?v=120pv';
import {polygon} from './imasora-construction-loader-physics.js?v=120ov';
export {FLOOR_VOLUME};

export const WORLD_TIMBER_SCOPE='construction-world-timber-v1';
const copy=structuredClone,ok=(v,m)=>{if(!v)throw Error(m);},int=v=>Number.isSafeInteger(v)&&v>=0;
export function initialWorldTimber(siteIndex=0,received=0){return validateWorldTimber({schema:1,scope:WORLD_TIMBER_SCOPE,siteIndex,revision:0,work:assemblyState(initialWorldTimberPhysics(received/FLOOR_VOLUME))},received);}
export function worldTimberTotals(s){const t=timberCopyTotals(s.work);return{...t,inUse:ownedTimberParts(s.work).length*FLOOR_VOLUME};}
export function validateWorldTimber(s,received){
  ok(s&&Object.keys(s).sort().join('|')==='revision|schema|scope|siteIndex|work','木材作業の項目が不正です。');
  ok([1,2].includes(s.schema)&&s.scope===WORLD_TIMBER_SCOPE&&int(s.siteIndex)&&!!TIMBER_YARDS[s.siteIndex]&&int(s.revision),'木材作業の区画・版が不正です。');
  assertWorkField(s,TIMBER_YARDS[s.siteIndex]);
  ok(int(received)&&received%FLOOR_VOLUME===0&&s.work?.source?.mode==='world'&&s.work.source.total*FLOOR_VOLUME<=received,'受取済みのアマネ星木材だけを使えます。');
  ok(!Object.hasOwn(s.work,'groundPose'),'地形から求める車の姿勢は保存しません。');validatePurchasedTimber(s.work);validateWorldAssembly(s.work);return s;
}
export function syncWorldTimber(s,received){validateWorldTimber(s,received);const delta=received/FLOOR_VOLUME-s.work.source.total;if(!delta)return s;const n=copy(s);n.work.source.total+=delta;n.work.stock+=delta;refreshTimberLedger(n.work);n.revision++;return validateWorldTimber(n,received);}
export function enterWorldTimber(s,position,received){
  const n=copy(syncWorldTimber(s,received)),[x,z]=TIMBER_YARDS[n.siteIndex],p=cranePlayer({...position,x:position.x-x,z:position.z-z,heading:position.heading||0,vy:0,grounded:true});
  ok([p.x,p.y,p.z,p.heading].every(Number.isFinite)&&p.y>=0&&p.y<=220,'着地してから木材作業を始めてください。');
  ok(Math.hypot(p.x-n.work.rig.vehicle.x,p.z-n.work.rig.vehicle.z)<=112,'クレーンに近づいてください。');
  if(n.work.rig.mode==='foot'){ok(!cranePersonBlocked(floatingView(timberPhysicsState(n.work)),p),'足元や車体から離れてください。');n.work.rig.player=p;}
  n.work=assemblyState(n.work);n.work.paused=false;n.revision++;return validateWorldTimber(n,received);
}
export function worldTimberMaterialObstacles(rig,external=[]){
  const v=rig?.vehicle;if(!v||!Array.isArray(external))return[];
  const actors=v.field?[v,rig.player]:[v];
  // A crane working from an upper floor can reach nearby solids above the
  // ground-level range. The arm, hook and load each check their own height.
  return external.filter(b=>{
    if(!b||![b.x,b.y,b.z,b.w,b.h,b.d,b.angle??0].every(Number.isFinite)||b.w<=0||b.h<=0||b.d<=0||b.y+b.h<=0)return false;
    const range=270+Math.hypot(b.w,b.d)/2;
    return actors.some(p=>Math.abs(b.x-p.x)<range&&Math.abs(b.z-p.z)<range);
  })
    .map(b=>({id:b.name||b.id||'建材',supportSurface:!!b.supportSurface,x:b.x,z:b.z,width:b.w,depth:b.d,height:b.y+b.h,minY:b.y,angle:b.angle||0}));
}
export function worldTimberAction(s,action,id,received,external=[],heightAt=null,landing=null){s=syncWorldTimber(s,received);const context=craneGroundContext(s.work,heightAt,{deploy:s.work.work||s.work.deployment>0||action==='mode'}),obstacles=craneGroundObstacles(s.work,worldTimberMaterialObstacles(s.work.rig,external),heightAt),raw=worldAssemblyAction(context?{...s.work,groundPose:context}:s.work,action,id,obstacles,landing),{groundPose,...w}=raw;if(raw===s.work)return s;const n={...s,revision:s.revision+1,work:w};if(w.held&&w.boardLifts)n.work=releaseLiftCargo(w);return w.rig.transition?n:validateWorldTimber(n,received);}
export function advanceWorldTimber(s,input,dt,external=[],heightAt=null){if(s.work.paused)return s;const context=craneGroundContext(s.work,heightAt),obstacles=craneGroundObstacles(s.work,worldTimberMaterialObstacles(s.work.rig,external),heightAt),raw=advanceWorldAssembly(context?{...s.work,groundPose:context}:s.work,input,dt,obstacles),{groundPose,...w}=raw;return raw===s.work?s:{...s,revision:s.revision+1,work:w};}
export function timberCheckpoint(s){validateWorldTimber(s,s.work.source.total*FLOOR_VOLUME);const n=copy(s);n.work.paused=true;n.work.rig.vehicle.speed=0;return n;}
export function validateTimberContinuation(old,next,world=null){if(old&&(old.schema!==next.schema||JSON.stringify((old.work.loader??old.work.rig).vehicle.field)!==JSON.stringify((next.work.loader??next.work.rig).vehicle.field)))throw Error('駐車場の移設は専用の保存で行ってください。');if(!old)return;
  ok(JSON.stringify(old.work.buildingKits??[])===JSON.stringify(next.work.buildingKits??[]),'建築キットの受け渡しは専用ボタンで行おう。');
  ok(old.siteIndex===next.siteIndex&&next.revision>=old.revision&&next.work.revision>=old.work.revision&&next.work.source.total>=old.work.source.total,'古い木材作業や別の区画へ戻せません。');
  ok(next.work.events.length>=old.work.events.length,'木材の履歴を消せません。');
  old.work.events.forEach((e,i)=>ok(JSON.stringify(e)===JSON.stringify(next.work.events[i]),'木材の履歴を変更できません。'));assertBeamUnpackContinuation(old,next,world);
  if(old.work.rotation&&next.work.rotation?.partId===old.work.rotation.partId&&next.work.rotation.start===old.work.rotation.start)ok(next.work.rotation.elapsed>=old.work.rotation.elapsed,'回転途中の時間を戻せません。');
  ok((next.work.assemblyRevision??0)>=(old.work.assemblyRevision??0),'接合・分離の作業番号を戻せません。');
  const a=old.work.joining,b=next.work.joining;
  if(a&&b&&a.operation===b.operation){ok(a.partId===b.partId&&a.targetId===b.targetId&&JSON.stringify(a.start)===JSON.stringify(b.start)&&JSON.stringify(a.end)===JSON.stringify(b.end)&&b.elapsed>=a.elapsed,'接合途中の経路や時間を戻せません。');}
}
// When main-world walking owns input, only the existing spring solver runs here.
// It returns the rider displacement; it never drives/walks the main character twice.
export function idleWorldTimber(s,actor,dt){
  if(!Number.isFinite(dt)||dt<0||dt>.1)throw Error('木材の更新刻みが不正です。');
  if(s.work.rig.mode!=='foot'||s.work.held||s.work.rotation||s.work.rig.transition||!s.work.parts.some(p=>p.hover))return{state:s,carry:{x:0,y:0,z:0}};
  const w={...assemblyState(s.work),phase:s.work.phase+dt},physics=copy(timberPhysicsState(w)),[x,z]=TIMBER_YARDS[s.siteIndex];
  const p=actor?cranePlayer({...actor,x:actor.x-x,z:actor.z-z}):{x:-260,y:0,z:-190,heading:0,vy:0,grounded:true};
  physics.rig={...physics.rig,player:p};const before={...p},revision=physics.revision;
  while(w.phase>=1/120-1e-9){stepFloating(physics,1/120);w.phase=Math.max(0,w.phase-1/120);}if(w.phase<1e-9)w.phase=0;
  w.parts=physics.parts;w.revision=physics.revision;
  // Saved actor follows a moving floor too, so re-entry/saves cannot keep buried feet.
  const safeActor=actor&&inWorkArea(p,w.rig.vehicle,16)&&p.y>=0&&p.y<=220&&!cranePersonBlocked(floatingView(physics),p);
  w.rig={...w.rig,player:safeActor?{...p}:cranePlayer({x:-260,y:0,z:-190,heading:0})};
  const carry={x:p.x-before.x,y:p.y-before.y,z:p.z-before.z};
  return{state:{...s,revision:s.revision+(physics.revision!==revision?1:0),work:w},carry};
}
export function worldTimberGeometry(s){const [x,z]=TIMBER_YARDS[s.siteIndex];return s.work.parts.map(p=>({
  id:`construction-timber-${p.id}`,buildingId:'construction-timber',x:x+p.x,z:z+p.z,rotation:p.angle,
  halfX:p.w/2,halfZ:p.d/2,localHalfX:p.w/2,localHalfZ:p.d/2,height:p.y+p.h,underside:p.y,
  minY:p.y,maxY:p.y+p.h,obstacleHeight:p.y+p.h,physicsSource:'authored-physics-mesh',polygon:polygon({x:x+p.x,z:z+p.z,heading:p.angle},p.w,p.d),
}));}
export function worldTimberVehicleVolumes(s){const[x,z]=TIMBER_YARDS[s.siteIndex];return craneWalkVolumes({...s.work,parts:[]}).map(b=>{if(!b.axes)return{...b,x:x+b.x,z:z+b.z};const e=boxExtent(b),{position,half,axes,...plain}=b;return{...plain,x:x+b.position[0],y:b.position[1]-e[1],z:z+b.position[2],w:e[0]*2,h:e[1]*2,d:e[2]*2,angle:0};});}
// Thin finite edges, not a wall extending from floating wood to the ground.
export function timberEdges(g){return g.polygon.map((a,i)=>{const b=g.polygon[(i+1)%4],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz),nx=-dz/l*.09,nz=dx/l*.09;return{
  id:`${g.id}-edge-${i}`,buildingId:g.buildingId,surfaceId:g.id,x:(a.x+b.x)/2,z:(a.z+b.z)/2,rotation:Math.atan2(-dz,dx),localHalfX:l/2,localHalfZ:.09,halfX:l/2,halfZ:.09,
  minY:g.minY,maxY:g.maxY,obstacleHeight:g.height,stepAdjacent:true,surfaceEdge:true,physicsSource:g.physicsSource,
  polygon:[{x:a.x+nx,z:a.z+nz},{x:b.x+nx,z:b.z+nz},{x:b.x-nx,z:b.z-nz},{x:a.x-nx,z:a.z-nz}],
};});}

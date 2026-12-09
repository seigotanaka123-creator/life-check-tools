import{girders,girderTarget,girderSupply,GIRDER_MATERIALS}from'./imasora-construction-girder-shape.mjs?v=120pl';
import{kitTemplate,validateKitBinding}from'./imasora-construction-kit-cargo.mjs?v=120pl';
import{kitObstacles}from'./imasora-construction-kit-transfer.mjs?v=121sc-girder-support';
import{reelWorldParts,validateWorldReel}from'./imasora-construction-reel-world.mjs?v=120ps';
import{validateHighWorld}from'./imasora-construction-high-world.mjs?v=121rh';
import{TIMBER_YARDS,validateWorldTimber}from'./imasora-construction-world-timber.js?v=120pv';
import{refreshTimberLedger,timberPhysicsState}from'./imasora-construction-purchased-timber.js?v=120pv';
import{craneGroundContext,craneGroundObstacles}from'./imasora-construction-crane-ground.mjs?v=120ov';
import{actCrane,pickOption,collides,hook}from'./imasora-construction-crane.js?v=120pv';
import{transportGroundHeightReader}from'./imasora-construction-transport-site.mjs?v=120pv';
import{concreteElevationEnvironment}from'./imasora-construction-concrete-elevation.mjs?v=121rh';
const ok=(v,m)=>{if(!v)throw Error(m);},origin=t=>({x:TIMBER_YARDS[t.siteIndex][0],z:TIMBER_YARDS[t.siteIndex][1]});
export function assertGirderBindings(world){const all=girders(world.constructionHighBuild?.reel?.rooms??[]),kits=world.constructionTimber?.work.buildingKits??[];for(const {room:r,item:i}of all.filter(g=>g.item.stage==='carried')){const b=kits.find(b=>b.version===2&&b.roomId===r.id&&b.detailId===i.id),p=world.constructionTimber.work.parts.find(p=>p.id===i.partId);ok(b&&p&&b.partId===i.partId&&b.material===i.material&&b.length===girderTarget(r,i).length,'運んでいる大型梁を消さずに残そう。');ok(!p.hover&&!p.carrierId,'梁は浮かせずに運ぼう。');const ctx=context(world,world.constructionTimber,world.constructionHighBuild);ok(!collides(ctx.physics,p,{external:ctx.external}),'運んでいる梁が柱やほかの建材に当たっているよ。');}for(const b of kits.filter(b=>b.version===2)){validateKitBinding(b);ok(all.some(g=>g.room.id===b.roomId&&g.item.id===b.detailId&&g.item.stage==='carried'&&g.item.partId===b.partId),'梁の運び先を消さずに残そう。');}return true;}
function context(world,t,high,{collision=true}={}){
 const o=origin(t),work=t.work,vehicle=work.rig.vehicle;
 const ground=world.constructionTransport?transportGroundHeightReader(world.constructionTransport):()=>0;
 const height=(x,z,reference)=>ground(x+o.x,z+o.z,reference)??0;
 // Match the same structural surfaces used to save a vehicle on a floor.
 // These support its chassis. The load still sees actual ground and boxes.
 const floors=vehicle.field&&vehicle.groundY>0?concreteElevationEnvironment(world).supportHeightAt:null;
 const support=floors?(x,z,reference)=>floors(x+o.x,z+o.z,reference):height;
 const pose=craneGroundContext(work,support);
 const physics={...timberPhysicsState(work),...(pose?{groundPose:pose}:{})};
 const external=collision?craneGroundObstacles(physics,kitObstacles(world,high,t),height):[];
 return {physics,external,o,height};
}
function stopped(t){ok(t&&t.work.rig.mode==='driving'&&t.work.work&&t.work.deployment===1&&!t.work.rig.transition&&!t.work.rotation&&!t.work.joining&&Math.abs(t.work.rig.vehicle.speed)<.01,'停車して支持脚を開き、回転を止めよう。');}
export function girderPickupOption(world,{collision=false}={}){
 try{
  const t=world.constructionTimber;
  stopped(t);
  ok(!t.work.held&&!t.work.buildingKits?.length&&t.work.parts.length<8,'吊っている建材を置いてから、梁を運ぼう。');
  const available=girders(world.constructionHighBuild?.reel?.rooms??[]).filter(g=>g.item.stage==='ready');
  ok(available.length,'建築リールの「大型木梁」か「鉄骨梁」で、先に柱をつなごう。');
  const {physics:crane,o,height}=context(world,t,world.constructionHighBuild,{collision:false});
  const h=hook(crane),distance=g=>{
   const p=girderSupply(g.item.corner,g.room);
   return Math.hypot(p.x-o.x-h.x,p.z-o.z-h.z);
  };
  const {room:r,item:i}=available.sort((a,b)=>distance(a)-distance(b))[0],q=girderTarget(r,i);
  const b={version:2,partId:'structural-kit-preview-00000000',roomId:r.id,detailId:i.id,material:i.material,length:q.length};
  const src=girderSupply(i.corner,r);
  const p={...kitTemplate(b),x:src.x-o.x,y:src.y,z:src.z-o.z,angle:0,vx:0,vy:0,vz:0,fixed:true,hover:null,carrierId:null};
  const physics={...crane,parts:[...t.work.parts,p]};
  ok(pickOption(physics)?.id===p.id,'床の脇の梁へフックを近づけ、巻き下げよう。');
  let external=[];
  if(collision){
   const high=structuredClone(world.constructionHighBuild);
   high.reel.rooms.find(r=>r.id===b.roomId).structure.items.find(i=>i.id===b.detailId).stage='carried';
   external=craneGroundObstacles(physics,kitObstacles(world,high,t),height);
   ok(!collides(physics,p,{external}),'梁のまわりの車や建材を動かそう。');
  }
  return {ok:true,reason:GIRDER_MATERIALS[i.material].name+'を吊るよ。',binding:b,part:p,physics,external};
 }catch(e){return {ok:false,reason:e.message};}
}
export function girderInstallOption(world,source=false){try{const t=world.constructionTimber;stopped(t);const b=t.work.buildingKits?.find(b=>b.version===2),g=girders(world.constructionHighBuild?.reel?.rooms??[]).find(g=>g.room.id===b?.roomId&&g.item.id===b.detailId),p=t.work.parts.find(p=>p.id===b?.partId);ok(g&&p&&g.item.stage==='carried'&&g.item.partId===p.id,'先に大型梁を吊って運ぼう。');const q=source?girderSupply(g.item.corner,g.room):girderTarget(g.room,g.item),o=origin(t),a=source?0:q.axis==='x'?0:Math.PI/2;ok(Math.abs(Math.sin(p.angle-a))<.001&&Math.hypot(p.x+o.x-q.x,p.z+o.z-q.z)<1.2&&Math.abs(p.y-q.y)<.2,source?'用意した梁の場所へ戻そう。「建物へ運ぶ」から戻る場所もえらべるよ。':'柱2本の真上に梁を合わせよう。「建物へ運ぶ」でも運べるよ。');ok(!p.hover&&!p.carrierId&&Math.hypot(p.vx,p.vy,p.vz)<.4,'梁の揺れが止まるまで待とう。');ok(!t.work.parts.some(x=>x.id!==p.id&&Math.abs(x.y-p.y-p.h)<.05&&Math.hypot(x.x-p.x,x.z-p.z)<Math.hypot(p.w,p.d)),'梁の上の建材を先に降ろそう。');return{ok:true,reason:'柱に梁を固定するよ。',binding:b,part:p};}catch(e){return{ok:false,reason:e.message};}}
export function transferReelGirder(world,a){ok(a&&['REEL_GIRDER_PICK','REEL_GIRDER_INSTALL','REEL_GIRDER_RETURN'].includes(a.type)&&Object.keys(a).sort().join('|')==='operationId|type'&&/^[\w-]{8,90}$/.test(a.operationId),'梁の運搬をえらび直そう。');assertGirderBindings(world);const pick=a.type==='REEL_GIRDER_PICK',q=pick?girderPickupOption(world,{collision:true}):girderInstallOption(world,a.type==='REEL_GIRDER_RETURN');ok(q.ok,q.reason);const high=structuredClone(world.constructionHighBuild),t=structuredClone(world.constructionTimber),b={...q.binding,partId:pick?'structural-kit-'+a.operationId:q.binding.partId},item=high.reel.rooms.find(r=>r.id===b.roomId).structure.items.find(i=>i.id===b.detailId);if(pick){const p={...q.part,...kitTemplate(b)},physics={...q.physics,parts:[...t.work.parts,p]},picked=actCrane(physics,'pick',q.external);ok(picked.held===p.id,'フックを梁の中央へ近づけよう。');t.work.parts=picked.parts;t.work.held=p.id;t.work.boom=picked.boom;t.work.buildingKits=[b];item.stage='carried';item.partId=p.id;}else{t.work.parts=t.work.parts.filter(p=>p.id!==b.partId);if(t.work.held===b.partId)t.work.held=null;delete t.work.buildingKits;item.stage=a.type==='REEL_GIRDER_RETURN'?'ready':'installed';delete item.partId;}t.revision++;t.work.revision++;high.revision++;t.work.message=a.type==='REEL_GIRDER_RETURN'?'梁を床の脇へ戻したよ。建築リールで外すと材料がもどるよ。':pick?'梁を吊ったよ！ 柱の上へ運ぼう。':'梁が柱につながった！ フックを上げてから走行へ戻ろう。';refreshTimberLedger(t.work);validateWorldReel(high.reel);validateHighWorld(high);validateWorldTimber(t,t.work.source.total*26880);assertGirderBindings({...world,constructionHighBuild:high,constructionTimber:t});return{high,timber:t};}

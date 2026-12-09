import {gardenFull,gardenItems,gardenWaterUsed,gardenParts} from './imasora-construction-garden.mjs?v=121rh';
import {lightItems,lightParts} from './imasora-construction-lights.mjs?v=120pl';
import {outdoorSignItems,outdoorSignParts} from './imasora-construction-outdoor-signs.mjs?v=121rg';
import {outdoorSignObstacles} from './imasora-construction-outdoor-sign-guard.mjs?v=121rh';
import {upperSegmentHitsBox} from './imasora-construction-high-casting.mjs?v=120pv';
import {waterNozzle,TRANSPORT} from './imasora-construction-water-transport.js?v=120ov';
import {breakWaterEdits} from './imasora-construction-water-undo.mjs?v=120fb';
import {transportGroundHeightReader} from './imasora-construction-transport-site.mjs?v=120pv';
import {WATER_YARDS} from './imasora-construction-yard-origins.mjs?v=120gb';

const check=(yes,message)=>{if(!yes)throw Error(message);};
export const usesTruckWater=a=>a.type==='GARDEN_EDIT'&&a.edit?.op==='water'&&a.edit.source==='truck';
export function truckGardenHose(world,bed,actor){
 const record=world.constructionWater,w=record?.work,v=w?.loader.vehicle;
 check(bed&&gardenFull(bed)&&bed.care?.wateredAt===0,'水を待っている花壇を選ぼう。');
 check(v?.waterTruck&&v.field&&w.load>=1,'給水車に水をくんで、花壇に注ぎ口を向けて停めよう。');
 check(w.paused&&w.loader.mode==='foot'&&!w.loader.transition&&Math.abs(v.speed)<.01&&!record.delivery&&!w.task&&!w.air.length,'給水車を停めて降車し、徒歩に戻ろう。');
 const [ox,oz]=WATER_YARDS[record.siteIndex],read=transportGroundHeightReader(world.constructionTransport);
 const ground=(x,z)=>read(x,z)??0,no=waterNozzle(w,(x,z)=>ground(ox+x,oz+z)),start={x:ox+no.x,y:no.y,z:oz+no.z};
 const tx=Math.sin(v.heading),tz=Math.cos(v.heading);
 check(Math.abs((v.groundY??ground(ox+v.x,oz+v.z))-bed.y)<=3,'花壇と同じ高さの地面に給水車を停めよう。');
 // Intersect the actual soil rectangles with the outlet's forward ray.
 // A steady stream must not curve sideways to reach a bed behind the nozzle.
 let end=null,nearest=Infinity;
 for(const soil of gardenParts(bed).filter(part=>part.kind==='soil')){
  let entry=0,exit=56;
  for(const [origin,dir,mid,half] of [[start.x,tx,soil.x,soil.w/2-.25],[start.z,tz,soil.z,soil.d/2-.25]]){
   if(Math.abs(dir)<.000001){if(Math.abs(origin-mid)>half){exit=-1;break;}continue;}
   const a=(mid-half-origin)/dir,b=(mid+half-origin)/dir;
   entry=Math.max(entry,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
  }
  if(exit<=entry)continue;
  const distance=(entry+exit)/2;
  if(distance>=nearest)continue;
  nearest=distance;end={x:start.x+tx*distance,z:start.z+tz*distance,y:soil.y+soil.h/2+.35};
 }
 check(end&&start.y>end.y&&Math.hypot(nearest,start.y-end.y)<=56,'水が届くよう、給水車の正面を花壇へ向けて近づけよう。');
 const dx=end.x-start.x,dz=end.z-start.z;
 check(actor&&Math.hypot(actor.x-end.x,actor.z-end.z)<=56&&Math.abs(actor.y-bed.y)<.2,'地上の花壇のそばで散水しよう。');
 const high=world.constructionHighBuild;
 const obstacles=outdoorSignObstacles(world,{omitWaterTruck:true}).concat(
  outdoorSignItems(high).flatMap(outdoorSignParts),lightItems(high).flatMap(lightParts),
  gardenItems(high).flatMap(g=>gardenParts(g).filter(p=>g.id!==bed.id||p.kind==='wood')),
  {x:actor.x,y:actor.y+13,z:actor.z,w:22,h:26,d:22});
 const path=[start];
 for(let i=1;i<=16;i++){
  const t=i/16,p={x:start.x+dx*t,y:start.y+(end.y-start.y)*t*t,z:start.z+dz*t};
  check(p.y>ground(p.x,p.z)+.7&&!obstacles.some(b=>upperSegmentHitsBox(path.at(-1),p,b,.7)),'車と花壇の間の水の通り道をあけよう。');
  path.push(p);
 }
 return path;
}
export function truckGardenTransfer(world,a,draft,high){
 const give=usesTruckWater(a),undo=a.type==='GARDEN_UNDO'&&world.constructionHighBuild?.garden?.history.at(-1)?.truckWater;
 if(!give&&!undo)return world.constructionWater;
 const current=world.constructionWater,w=current?.work,receipt=give?a.edit.receiptId:undo;
 check(current&&w&&!current.delivery&&!w.task&&!w.air.length&&!w.loader.transition,'給水車の水の移送が終わるまで待とう。');
 if(give){
  check(receipt==='garden-truck-'+world.constructionHighBuild.revision,'花壇と給水車の作業記録を確認しよう。');
  check(high.garden.history.at(-1)?.truckWater===receipt,'花壇の給水記録を確認しよう。');
  truckGardenHose(world,gardenItems(world.constructionHighBuild).find(b=>b.id===a.edit.id),draft.position);
 }else{
  check(w.paused&&w.loader.mode==='foot','給水車を停めて降車してから、花壇への給水をもどそう。');
  check(w.load<TRANSPORT.capacity&&current.allocated<TRANSPORT.total,'車載タンクと給水区画に250 mLの空きを作ってからもどそう。');
 }
 const id=give?receipt:'undo-'+receipt;
 check(!current.events.some(e=>e.id===id)&&(!undo||current.events.some(e=>e.kind==='garden'&&e.id===receipt)),'この給水の記録はすでに処理済みだよ。');
 check(current.events.length<(undo?2010:2000),'給水作業の記録がいっぱいだよ。');
 const delta=give?-1:1;
 return {...breakWaterEdits(current),revision:current.revision+1,allocated:current.allocated+delta,
  events:[...current.events,{id,kind:give?'garden':'garden-undo',q:1,status:'done'}],
  work:{...w,revision:w.revision+1,load:w.load+delta}};
}
export function validateTruckGardenLinks(world){
 const events=world.constructionWater?.events??[],history=world.constructionHighBuild?.garden?.history??[];
 if(!events.some(e=>e.kind==='garden')&&!history.some(h=>h.truckWater))return;
 const active=new Set();
 for(const e of events){
  if(e.kind==='garden')active.add(e.id);
  if(e.kind==='garden-undo')check(active.delete(e.id.slice(5)),'給水車と花壇の取消記録が一致しません。');
 }
 check(active.size*250<=gardenWaterUsed(world.constructionHighBuild)&&history.every(h=>!h.truckWater||active.has(h.truckWater)),'給水車から花壇へ渡した水量が一致しません。');
}

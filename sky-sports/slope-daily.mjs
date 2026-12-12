import {createMaterialSourceClient} from '../assets/imasora-construction-material-source.mjs?v=121z1';

// One delivery queue per live page. An unfinished run can earn only the participation item.
export function createSlopeDaily(monster,panel,client=createMaterialSourceClient()){
 const runs=new WeakMap();
 let busy=0,queue=Promise.resolve(),current=null;
 function show(run,text){
   if(current!==run)return;
   panel.textContent=text;
   panel.hidden=!text;
 }
 function send(run,kind,score){
   busy++;
   const event={...run.identity,kind,score,startDay:run.identity.day,day:new Date().toLocaleDateString('sv-SE')};
   const deliver=()=>client.grantSlope(event);
   queue=queue.then(async()=>{
     try{
       const result=await deliver().catch(deliver);
       for(const prize of result.grants)run.grants.set(prize.key,prize.name);
       const items=new Map();
       for(const name of run.grants.values())items.set(name,(items.get(name)||0)+1);
       const names=[...items].map(([name,count])=>name+(count>1?' ×'+count:'')).join('、');
       const next=['80','90','100'].find(k=>!result.paid.includes(k));
       show(run,(names?'獲得　'+names:'今回の特典は本日受け取り済み')+(next?'　次は'+next+'点':'　今日の得点特典をすべて獲得！'));
     }catch(e){show(run,'特典を保存できませんでした。'+e.message);}
     finally{busy--;}
   });
 }
 return {
  reset(){current=null;panel.hidden=true;panel.textContent='';},
  start(game){
   if(runs.has(game))return;
   const run={identity:{bornAt:monster.bornAt,seedId:monster.seedId,day:new Date().toLocaleDateString('sv-SE')},grants:new Map()};
   current=run;
   runs.set(game,run);
   send(run,'start');
  },
  finish(game,score){
   const run=runs.get(game);
   if(!run||run.finished)return;
   run.finished=true;
   show(run,'今日の特典を確認中…');
   send(run,'finish',score);
  },
  get busy(){return busy>0;},
  flushed(){return queue;}
 };
}

// Home owns both the daily receipts and inventory. Replays never call settle.
(function(root){
'use strict';
const labels=Object.freeze({hp:'HP',mp:'MP',spd:'すばやさ',atk:'攻撃力',def:'防御力',acc:'命中',eva:'回避'});
const items=[
 ['slope-drop','雲のしずく','雫','#2478db',1,false],
 ['slope-star','星雲のしずく','星','#bd6408',3,false],
 ['slope-rainbow','虹雲のしずく','虹','#7540be',3,true]
].map(([id,name,mark,color,points,all])=>Object.freeze({
 id,name,mark,color,points,all,type:'育成',use:'slopeBoost',slopeOnly:true,
 sub:(all?'全7能力':'選んだ能力ひとつ')+' ＋'+points,
 text:'スロープスタイルの'+(all?'満点':points===3?'90点以上':'挑戦または80点以上')+'で獲得。使うと今の相棒の'+(all?'全能力がそれぞれ':'選んだ能力が')+points+'上がります。'
}));
const tiers=[['challenge',0,0],['80',80,0],['90',90,1],['100',100,2]];
const day=ms=>new Date(ms).toLocaleDateString('sv-SE');
function settle(state,run,inventory,now=Date.now()){
 if(!state?.monster||!Number.isSafeInteger(run?.bornAt)||run.bornAt!==state.monster.bornAt||run.seedId!==state.monster.seedId)
   throw Error('相棒が変わりました。雲マップから入り直してください。');
 if(run.kind!=='start'&&run.kind!=='finish')throw Error('演技の記録を確認できません。');
 const finish=run.kind==='finish';
 const continued=finish&&run.startDay!=null&&run.startDay!==run.day;
 if(finish&&(!Number.isFinite(run.score)||run.score<0||run.score>100||Math.abs(run.score*100-Math.round(run.score*100))>.00001))
   throw Error('総合得点を確認できません。');
 const date=day(now);
 if(run.day!==date)throw Error('日付が変わりました。新しい演技で挑戦できます。');
 const prior=state.sideQuest?.date===date?state.sideQuest:{date,done:[],claimed:[]};
 if(!Array.isArray(prior.done)||!Array.isArray(prior.claimed)||!Array.isArray(prior.slopeAwards??[]))throw Error('今日のお仕事を読み込めません。');
 const paid=new Set(prior.slopeAwards);
 if(prior.claimed.includes('slope'))paid.add('challenge');
 const grants=[];
 for(const [key,min,i] of tiers){
  if((continued&&key==='challenge')||paid.has(key)||(!finish&&min>0)||(finish&&run.score<min))continue;
  paid.add(key);
  grants.push({key,id:items[i].id,name:items[i].name});
 }
 if(grants.length){
  inventory.receive(state,grants.map(g=>({id:g.id,at:now,reason:'スロープスタイル・'+(g.key==='challenge'?'挑戦':g.key+'点')})));
  const mark=list=>continued||list.includes('slope')?list:[...list,'slope'];
  state.sideQuest={...prior,done:mark(prior.done),claimed:mark(prior.claimed),slopeAwards:[...paid]};
 }
 return {grants,paid:[...paid]};
}
function bonus(monster,key){
 const n=monster?.slopeStats?.[key];
 return Object.hasOwn(labels,key)&&Number.isSafeInteger(n)&&n>0?n:0;
}
function apply(monster,id,key){
 const item=items.find(a=>a.id===id);
 if(!item||(!item.all&&!Object.hasOwn(labels,key)))throw Error('上げたい能力を選んでください。');
 const stats={...monster.slopeStats};
 for(const k of item.all?Object.keys(labels):[key])stats[k]=bonus(monster,k)+item.points;
 monster.slopeStats=stats;
 return (item.all?'全7能力':labels[key])+' ＋'+item.points;
}
root.ImasoraSlopeRewards=Object.freeze({labels,items:Object.freeze(items),settle,apply,bonus,day});
})(globalThis);

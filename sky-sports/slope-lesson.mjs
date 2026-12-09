import {lessons,lessonFrame,stepSeconds} from './slope-lesson-steps.mjs?v=121y1';
import {makeLessonStage} from './slope-lesson-stage.mjs?v=121y0';

const $=id=>document.getElementById(id);
const titles={launch:'助走と踏み切り',tuck:'かがむ・回転を追加する',rotations:'横回転・前回転・後ろ回転',grabs:'右手グラブ・左手グラブ',shifty:'シフティ',landing:'着地と板の角度',scoring:'採点の内訳'};
const query=new URLSearchParams(location.search);
const topic=Object.hasOwn(lessons,query.get('topic'))?query.get('topic'):'launch';
const steps=lessons[topic],motion=matchMedia('(prefers-reduced-motion: reduce)');
let touch=query.get('display')==='touch',stage=null,index=0,elapsed=0,last=0,raf=0,speed=0.5,reverse=false,playing=!motion.matches;
const labels={W:'前',A:'左',S:'後ろ',D:'右',J:'跳ぶ',K:'かがむ',L:'シフティ',I:'右手グラブ',O:'左手グラブ'};
const directions={W:[0,-1],S:[0,1],A:[-1,0],D:[1,0]};
const caps=new Map();
let pad=null;
$('title').textContent=titles[topic];
function span(text,cls){const el=document.createElement('span');el.textContent=text;if(cls)el.className=cls;return el;}
function addCap(group,key){
  const el=span('','keycap');el.dataset.key=key;
  if(!touch){const k=document.createElement('kbd');k.textContent=key;el.append(k);}
  el.append(span(labels[key]),document.createElement('i'));
  group.append(el);caps.set(key,el);
}
function markInputs(){
  const needed=new Set(steps[index].buttons.map(b=>b.key));
  for(const [key,cap] of caps)cap.toggleAttribute('data-used',needed.has(key));
  if(pad)for(const hint of pad.querySelectorAll('[data-direction]'))hint.toggleAttribute('data-used',needed.has(hint.dataset.direction));
}
function buildInputs(){
  document.documentElement.toggleAttribute('data-touch',touch);
  const left=span('',touch?'lesson-pad':'key-bank direction-bank'),right=span('','key-bank action-bank');
  caps.clear();pad=null;
  if(touch){
    pad=left;const face=span('','pad-face');
    for(const [key,arrow] of Object.entries({W:'▲',S:'▼',A:'◀',D:'▶'})){
      const hint=span(arrow,'pad-direction');hint.dataset.direction=key;hint.setAttribute('aria-label',labels[key]);face.append(hint);
    }
    face.append(span('','nub'));pad.append(face,span('左手パッド','pad-label'));
  }else for(const key of ['W','A','S','D'])addCap(left,key);
  for(const key of ['J','K','I','O','L'])addCap(right,key);
  $('inputs').replaceChildren(left,right);markInputs();
}
function selectStep(i){
  index=i;
  const step=steps[i];
  $('counter').textContent='手順 '+(i+1)+' / '+steps.length;
  $('step-title').textContent=step.title;
  $('how').textContent=step.how;
  $('effect').textContent=step.effect;
  for(const [n,b] of Array.from($('steps').children).entries())b.setAttribute('aria-pressed',String(n===index));
  markInputs();
}
function draw(){
  const step=steps[index],state=lessonFrame(step,Math.min(1,elapsed/stepSeconds));
  for(const [key,cap] of caps){
    const b=state.buttons.find(b=>b.key===key);
    cap.toggleAttribute('data-down',!!b?.down);
    cap.style.setProperty('--hold',(b?.held??0).toFixed(2));
  }
  if(pad){
    let dx=0,dy=0;
    for(const hint of pad.querySelectorAll('[data-direction]')){
      const key=hint.dataset.direction,down=state.buttons.some(b=>b.key===key&&b.down);
      hint.toggleAttribute('data-down',down);
      if(down){dx+=directions[key][0];dy+=directions[key][1];}
    }
    const factor=21/Math.max(1,Math.hypot(dx,dy));
    pad.style.setProperty('--x',dx*factor+'%');pad.style.setProperty('--y',dy*factor+'%');
  }
  stage?.draw(state,elapsed,reverse,step.motion);
}
function frame(now){
  if(last)elapsed=(elapsed+Math.min(.12,(now-last)/1000)*speed)%stepSeconds;
  last=now;draw();raf=requestAnimationFrame(frame);
}
function schedule(){
  cancelAnimationFrame(raf);last=0;
  $('play').textContent=playing?'とめる':'再生';
  if(playing&&!document.hidden)raf=requestAnimationFrame(frame);
}
function restart(i){
  elapsed=motion.matches ? .45*stepSeconds : 0;playing=!motion.matches;
  selectStep(i);draw();schedule();
}
steps.forEach((step,i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.setAttribute('aria-label',(i+1)+' '+step.title);
  button.append(String(i+1),span(step.title,'step-name'));
  button.onclick=()=>restart(i);
  $('steps').append(button);
});
$('play').onclick=()=>{playing=!playing;schedule();};
$('reset').onclick=()=>restart(index);
$('speed').onclick=()=>{speed=speed===0.5 ? 0.25 : 0.5;$('speed').textContent='速さ '+speed+'倍';};
$('angle').onclick=()=>{reverse=!reverse;$('angle').textContent=reverse?'元の向き':'反対側';draw();};
function closeGuide(){if(parent!==window)parent.postMessage({type:'slope-lesson-close'},location.origin);else location.assign('./index.html?game=surf&layout=slopestyle-ridges&pair=1');}
$('close-guide').onclick=closeGuide;
addEventListener('keydown',e=>{if(e.code==='F8'&&!e.repeat){e.preventDefault();closeGuide();}});
document.addEventListener('visibilitychange',schedule);
motion.addEventListener('change',()=>{if(motion.matches){playing=false;draw();schedule();}});
new ResizeObserver(()=>{if(stage)draw();}).observe($('model'));
function init(companion){
  if(stage)return;
  try{stage=makeLessonStage($('model'),companion);$('loading').hidden=true;}
  catch(error){$('loading').textContent='3Dの見本を表示できませんでした。ボタンの動きと手順を確認できます。';console.warn(error);}
  buildInputs();restart(0);
}
addEventListener('pagehide',()=>{cancelAnimationFrame(raf);stage?.dispose();stage=null;});
addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent)return;
  if(event.data?.type==='slope-lesson-init')init(event.data.companion);
  if(event.data?.type==='slope-lesson-display' && touch!==event.data.touch){touch=event.data.touch;buildInputs();draw();}
});
if(parent===window)init();else parent.postMessage({type:'slope-lesson-ready'},location.origin);


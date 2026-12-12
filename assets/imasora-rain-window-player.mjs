// First viewing and the theatre share one film. Only the first viewing can
// complete the story beat, and only after the last frame has played.
import {createWindowScene} from './imasora-rain-window-scene.mjs?v=121zi-voice';
export function windowCompanion(view,C){
 const id=String(view?.id??'').replace(/^current-/,'');
 const entry=C.MonsterNames.get(id);
 if(!entry||entry.id!==id||entry.stage==='タネ期'||
    (view.seedId&&'seed-'+entry.family!==view.seedId)){
   throw new Error('本人の姿を確認できないため再生を中断しました。');
 }
 return entry.id;
}
export function playWindowFilm({stage,view,T,C,makeRenderer,audio,volume,done,fail}){
 const companion=windowCompanion(view,C);
 const doc=stage.ownerDocument,win=doc.defaultView;
 const box=doc.createElement('div');
 box.className='rain-window-frame';box.dataset.companion=companion;
 box.innerHTML=`<style>
 .rain-window-frame{width:100%;height:100%;min-height:0;position:relative;display:grid;place-items:center;overflow:hidden;background:#080e1b;color:#fff;container-type:size}
 .rain-window-shot{position:relative;width:min(100%,177.77778cqh);aspect-ratio:16/9;overflow:hidden;container-type:inline-size}
 .rain-window-shot canvas{display:block;width:100%;height:100%;position:absolute;inset:0}
 .rain-window-shot>div{pointer-events:none;position:absolute;margin:0}
 .rain-window-shot .shade{inset:0;background:#000;opacity:1}
 .rain-window-shot .name{inset:7% auto auto 6%;font:600 clamp(14px,2.4cqw,37px)/1.4 "Yu Mincho",serif;letter-spacing:.14em;opacity:0;text-shadow:0 2px 7px #132c38;color:#fff9ea}
 .rain-window-shot .words{inset:auto 4% 6%;font:650 clamp(13px,2.45cqw,38px)/1.4 "Yu Gothic UI","Meiryo",sans-serif;text-shadow:0 1px 4px #081224,0 0 12px #071322,1px 1px 2px black;letter-spacing:.035em;white-space:pre-line;text-align:center;text-wrap:balance;color:#fff}
 .rain-window-frame .resume{position:absolute;z-index:1;inset:0;margin:auto;width:max-content;height:max-content;padding:13px 24px;border:1px solid #ffe4a9;border-radius:2em;background:#ffdb8b;color:#362409;font-weight:700;cursor:pointer}
 .rain-window-frame .resume[hidden]{display:none}
 </style><div class="rain-window-shot"><div class="shade"></div><div class="name"></div><div class="words" aria-live="off"></div></div><button type="button" hidden class="resume">続きを見る</button>`;
 const screen=box.querySelector('.rain-window-shot'),resume=box.querySelector('.resume');
 const fields={title:box.querySelector('.name'),mask:box.querySelector('.shade'),caption:box.querySelector('.words')};
 let ren,scene,gain,at=0,frame=0,timer=0,running=false,closed=false,paused=false;
 const lose=e=>{e.preventDefault();fault(new Error('窓辺の描画が中断しました。'))};
 function dispose(){
  if(closed)return;closed=true;running=false;
  win.cancelAnimationFrame(frame);win.clearTimeout(timer);
  doc.removeEventListener('visibilitychange',visible);
  audio.removeEventListener('statechange',changed);
  ren?.domElement.removeEventListener('webglcontextlost',lose);
  gain?.disconnect();scene?.dispose();ren?.dispose();ren?.forceContextLoss();box.remove();
 }
 function fault(error){if(!closed){dispose();fail(error)}}
 function pause(){
  if(!running||closed)return;
  running=false;win.cancelAnimationFrame(frame);win.clearTimeout(timer);
  scene.silence();paused=true;
 }
 function changed(){
  if(closed)return;
  if(audio.state!=='running'){pause();resume.hidden=doc.hidden;}
  else if(!doc.hidden&&!running&&!paused)play();
 }
 function visible(){
  if(closed)return;
  if(doc.hidden)pause();
  else if(audio.state==='running')play();
  else resume.hidden=false;
 }
 function updateCaption(){
  if(closed||!running)return;
  const t=scene.time(),cue=scene.captions.find(([,z])=>z>t);
  const text=cue&&cue[0]<=t?cue[2]:'';
  if(fields.caption.textContent!==text)fields.caption.textContent=text;
  if(cue)timer=win.setTimeout(updateCaption,Math.max(3,1000*((cue[0]>t?cue[0]:cue[1])-t)/scene.rate));
 }
 function tick(){
  if(closed||!running)return;
  try{
   if(audio.state!=='running'||doc.hidden){pause();return}
   if(!box.isConnected){dispose();return}
   const t=Math.max(at,scene.time());
   if(!at||t-at>=scene.rate/30||t>=scene.duration){at=t;scene.shot(at);}
   if(at>=scene.duration){dispose();done();return}
   frame=win.requestAnimationFrame(tick);
  }catch(error){fault(error)}
 }
 function play(){
  if(closed||running||doc.hidden)return;
  if(audio.state!=='running'){resume.hidden=false;return}
  try{
   paused=false;running=true;resume.hidden=true;
   gain.gain.value=.72*volume;
   scene.sound(at);updateCaption();tick();
  }catch(error){fault(error)}
 }
 try{
  ren=makeRenderer();
  const canvas=ren.domElement;
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label','セハルネと相棒が一緒に窓の外を見る');
  canvas.addEventListener('webglcontextlost',lose);
  screen.prepend(canvas);
  stage.replaceChildren(box);
  const px=ren.software?480:Math.min(1280,Math.max(640,Math.round(screen.getBoundingClientRect().width*(win.devicePixelRatio||1))));
  ren.setSize(px,Math.round(px*9/16),false);
  gain=audio.createGain();gain.connect(audio.destination);
  scene=createWindowScene({T,C,ren,audio,master:gain,companion,appearance:view,element:id=>fields[id]});
  if(scene.id!==companion)throw new Error('相棒の姿が一致しません。');
  scene.shot(0);
  doc.addEventListener('visibilitychange',visible);
  audio.addEventListener('statechange',changed);
  resume.onclick=()=>{audio.resume().then(play,()=>{resume.hidden=false})};
  play();
  return dispose;
 }catch(error){dispose();throw error}
}

import * as T from '../assets/three.module.min.js';
import {bindRaceActions} from '../assets/imasora-race-controls.mjs';
import {createHuntSound} from '../assets/imasora-sliding-tag-hunt-audio.mjs';
import {createJumpIntent} from '../assets/imasora-construction-locomotion.mjs?v=121d1';
import {createRidge,tickRidge,createEscapeTrial,tickEscapeTrial,createMineTrial,tickMineTrial,STEP,SAND,STONE,SUPPORT,INLET,ORE,ESCAPE_LAYOUT} from './ridge-terrain-3d.mjs?v=121nr-mine-controls';
import {createRidgeScene} from './ridge-scene-3d.mjs?v=121nr-mine-controls';

const get=id=>document.getElementById(id);
const canvas=get('ridge'),reset=get('reset'),status=get('status'),digButton=get('dig'),result=get('result');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
const query=new URLSearchParams(location.search);
const mode=query.get('trial');
const escape=mode==='escape',mine=mode==='mine';
const session=query.get('session');
function leaveEscape(completed){
 window.parent.postMessage({type:'amane-escape-return',session,completed,disturbed:s.cutSerial>0},location.origin);
}
const newTrial=mine?createMineTrial:escape?createEscapeTrial:createRidge;
const tick=mine?tickMineTrial:escape?tickEscapeTrial:tickRidge;
const cameraPresets=[
 {label:'標準',pitch:.58},{label:'近く',pitch:.42},{label:'上から',pitch:1.03},
];
const mineCamera={yaw:0,pitch:cameraPresets[0].pitch,preset:0};
const cameraButton=get('mine-camera');
const jumpButton=document.querySelector('[data-action="jump"]');
const dashButton=document.querySelector('[data-action="dash"]');
const jumpRest=get('mine-jump-rest');
const stage=createRidgeScene(renderer,{escape,mine,mineCamera});
const mineJumpKeys=['Space','KeyJ','KeyE','KeyB'];
const mineJumpHint='ジャンプ（Space・J・E・B）。長押しで高く、押し直すと3段まで';
let cameraDrag=null;
function advanceCameraPreset(){
 const preset=mineCamera.preset=(mineCamera.preset+1)%cameraPresets.length;
 mineCamera.pitch=cameraPresets[preset].pitch;
 cameraButton.firstChild.nodeValue=`視点・${cameraPresets[preset].label} `;
}
function finishCameraDrag(event){
 if(!cameraDrag||event&&event.pointerId!==cameraDrag.id)return;
 const {id}=cameraDrag;
 cameraDrag=null;
 if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
}
function bindMineCamera(){
 cameraButton.hidden=false;
 cameraButton.onclick=advanceCameraPreset;
 canvas.addEventListener('pointerdown',event=>{
  if(!active||cameraDrag||event.button!==0)return;
  try{canvas.setPointerCapture(event.pointerId);}catch{return;}
  cameraDrag={id:event.pointerId,x:event.clientX,y:event.clientY};
  event.preventDefault();
  canvas.focus({preventScroll:true});
 });
 canvas.addEventListener('pointermove',event=>{
  if(event.pointerId!==cameraDrag?.id)return;
  mineCamera.yaw+=(event.clientX-cameraDrag.x)*.006;
  mineCamera.pitch=Math.max(.15,Math.min(1.15,mineCamera.pitch+(event.clientY-cameraDrag.y)*.004));
  cameraDrag.x=event.clientX;
  cameraDrag.y=event.clientY;
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,finishCameraDrag);
}
if(mine){
 document.title='アマネ星｜地下を掘る試遊';
 document.body.classList.add('mine-trial');
 document.querySelector('h1').textContent='地下を掘る';
 document.querySelector('.heading p').textContent='アマネ星・下流の岩穴';
 reset.firstChild.nodeValue='入口から掘り直す ';
 jumpButton.title=mineJumpHint;
 dashButton.hidden=false;
 dashButton.title='ダッシュ（Kを押している間）';
 digButton.querySelector('kbd').textContent='L';
 document.querySelector('.guide').hidden=true;
 canvas.setAttribute('aria-label','アマネ星の地下をドリルで掘り進む');
}
if(escape){
 document.title='アマネ星｜溶岩からの脱出';
 document.body.classList.add('escape-trial');
 document.querySelector('h1').textContent='溶岩からの脱出';
 document.querySelector('.heading p').textContent='アマネ星・沢の下流';
 get('leave').hidden=false;
 get('leave').textContent='入口へ戻る';
 get('leave').onclick=()=>leaveEscape(false);
 reset.hidden=true;
 get('again').hidden=true;
 get('return-route').hidden=false;
 get('close').textContent='地上へ戻る';
 document.querySelector('.guide').innerHTML='<p><i class="shelf"></i><span>右の土壁を掘ると高い通路へ。</span></p><p><i class="stream"></i><span>岩の下では、砂を掘り直すか足場にして進めます。</span></p>';
 canvas.setAttribute('aria-label','アマネ星の地下で溶岩から脱出する');
 get('result-title').textContent='地上に出た！';

}
const effects=createHuntSound({enabled:true,volume:.33});
let s=newTrial(),enabled=true,active=true,jumpRequested=false,seenCut=0,seenSand=0,lag=0,last=performance.now(),resultShown=false;
const bindings={KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyW:'forward',KeyS:'back',ArrowUp:'raise',ArrowDown:'lower',Space:'jump'};
if(mine){
 for(const key of mineJumpKeys)bindings[key]='jump';
 bindings.KeyK='dash';
 bindings.KeyL='dig';
 bindMineCamera();
}else bindings.KeyJ='dig';
const mineJump=mine?createJumpIntent():null;
let mineJumpHeld=false;
function clearJumpInput(){
 jumpRequested=false;
 mineJump?.reset();
 finishCameraDrag();
}
const controls=bindRaceActions({root:document.querySelector('.control-dock'),canvas,bindings,
 paused:()=>!active||s.done,pause:()=>{clearJumpInput();controls.clear();effects.pause();}});
const queueJump=()=>{if(active&&!s.done)jumpRequested=true;};
function syncMineJump(){
 if(controls.has('jump'))mineJump.press();else mineJump.release();
}
if(mine){
 for(const type of ['pointerdown','pointerup','pointercancel','lostpointercapture']){
  jumpButton.addEventListener(type,syncMineJump);
 }
 document.addEventListener('keyup',event=>{if(mineJumpKeys.includes(event.code))syncMineJump();},true);
}else jumpButton.addEventListener('pointerdown',queueJump);

function resetTrial(){
 if(result.open)result.close();
 s=newTrial();
 controls.clear();
 mineCamera.yaw=0;
 mineCamera.preset=0;
 mineCamera.pitch=cameraPresets[0].pitch;
 cameraButton.firstChild.nodeValue='視点 ';
 stage.reset();
 seenCut=seenSand=0;
 resultShown=false;
 clearJumpInput();
 mineJumpHeld=false;
 lag=0;
 last=performance.now();
 canvas.focus({preventScroll:true});
}
reset.onclick=resetTrial;
get('again').onclick=resetTrial;
get('close').onclick=()=>escape?leaveEscape(true):result.close();
if(escape)result.addEventListener('cancel',event=>event.preventDefault());
get('sound').onclick=()=>{
 enabled=!enabled;
 effects.setEnabled(enabled);
 get('sound').textContent=enabled?'音あり':'音なし';
 get('sound').setAttribute('aria-pressed',String(enabled));
 if(enabled)effects.activate();
};
for(const type of ['pointerdown','keydown'])document.addEventListener(type,event=>{
 if(type==='keydown'&&(event.ctrlKey||event.metaKey||event.altKey))return;
 if(type==='keydown'&&!event.repeat){
  if(mine&&mineJumpKeys.includes(event.code))syncMineJump();
  else if(mine&&event.code==='KeyT'){event.preventDefault();advanceCameraPreset();}
  else if(!mine&&event.code==='Space')queueJump();
 }
 if(!escape&&type==='keydown'&&event.code==='KeyR'&&!event.repeat){event.preventDefault();resetTrial();}
 if(enabled)effects.activate();
},{capture:true});
document.addEventListener('visibilitychange',()=>{
 active=!document.hidden;controls.clear();lag=0;last=performance.now();clearJumpInput();
 if(!active)effects.pause();
});
function escapeStatus(){
 const e=s.escape,p=s.player;
 if(e.finished){
  if(e.finished==='sand-ledge')return '砂を足場に、岩棚から脱出';
  if(e.finished==='stream')return '支流を使って脱出';
  return e.finished==='high'?'高い通路の先から脱出':'岩場を掘り抜けて脱出';
 }
 if(e.heat>0)return '熱でドリルが止まった · 足場を確保しよう';
 if(e.fell){
  const side=ESCAPE_LAYOUT.shoulder;
  const [topStart,topEnd,topHeight]=side.steps.at(-1);
  if(p.z>=side.stairZ-.1&&p.x>=topStart&&p.x<topEnd&&p.y>=topHeight+.54)return 'A で左へ · 出口へ続く高い通路';
  if(p.z>=side.z&&p.x>=side.x0&&p.x<topStart&&p.y>=side.floor+.48)return 'Space で岩棚の段を上がる';
  if(!e.released&&p.x>=side.x0-1&&p.x<side.x1&&p.z<side.z&&(e.foundSandStep||s.target?.material===SAND)){
   if(p.y<side.floor+.46)return 'J で砂を掘り直す ／ Space で砂の上へ';
   return 'J で砂を掘り直す ／ D＋Space で右の岩棚へ';
  }
  if(e.cooled)return '水が溶岩を止めた · 水に乗って出口へ';
  if(e.released)return '水位が上がる · 流れに乗って出口へ';
  return '青い支流の入口を掘ろう';
 }
 if(p.x<7.8)return '灯りのある出口へ';
 const gap=Math.max(0,Math.ceil(p.x-e.lavaX));
 if(p.x>14.6&&p.x<23&&p.z>6&&p.z<9.25){
  if(e.supportLost===ESCAPE_LAYOUT.bearingRibs.length)return '足場が崩れた · 下の支流へ';
  if(gap<=4)return '溶岩まで '+gap+' m · 右にも掘り進める';
  if(e.supportLost===2)return '岩が傾いた · 右の高い通路にも抜けられる';
  if(e.supportLost===1)return '支えが欠け、少し砂が落ちた';
  return '足元の支えは J ＋ ↓ で掘れる';
 }
 return '溶岩まで '+gap+' m';
}
function mineStatus(){
 const m=s.mine,p=s.player,depth=Math.max(0,Math.floor(21.6-p.y));
 const level=depth?`地下 ${depth} m`:'地表の入口';
 const feedback=m.drillHeat>0?'ドリルが冷えるまで掘れません'
  :p.slide?'崩れた斜面を滑走中'
  :m.wet?'水に入った'
  :s.target?.material===INLET?'水がにじむ岩'
  :m.lastCooling&&s.time-m.lastCooling.at<1.8?'溶岩が冷えて岩になった'
  :s.target?.material===ORE?'鉱脈'
  :s.target?.material===SUPPORT?'砂を支える層'
  :null;
 const samples=m.samples?`鉱石 ${m.samples}`:'';
 return [level,feedback,samples].filter(Boolean).join('　·　');
}
function show(){
 const player=s.player,material=s.target?.material;
 const readyToLevel=controls.has('raise')&&player.y>=11.4?'↑を離すと水平に掘れます'
  :controls.has('lower')&&player.y<5.5?'↓を離すと水平に掘れます':null;
 const label=mine?mineStatus():escape?escapeStatus():s.done?'尾根の向こう側に到着':s.player.slide?'崩れた砂の斜面を滑走中'
  :readyToLevel?readyToLevel
  :s.falls.size?'砂が落ちて足元が変わります'
  :s.cracks.size?'支えにひびが入りました'
  :player.x>=15.5&&player.x<20.5&&Math.abs(player.y-8.6)<.3?'Jを押したまま ↑ 支えの上へ ／ ↓ 砂を崩す'
  :material===STONE?'硬い岩 · ドリルがゆっくり進む':material===SUPPORT?'砂を支える固い土'
  :'掘りながら尾根の向こうへ';
 if(status.textContent!==label)status.textContent=label;
 status.dataset.slide=String(s.player.slide);
 if(mine||!s.done||resultShown)return;
 resultShown=true;
 const descriptions=[];
 if(!s.supportCuts)descriptions.push('砂を支える層を残して通りました。');
 if(s.slideDistance>.25)descriptions.push('崩れた砂の坂を滑って進みました。');
 get('result-detail').textContent=escape
  ?(s.escape.finished==='stream'?'崩れた岩を下り、支流の水で出口まで上がりました。'
   :s.escape.finished==='sand-ledge'?'崩れた砂を足場にして、右の岩棚から高い通路へ上がりました。'
   :s.escape.finished==='high'?'高い通路を掘り、溶岩の先へ抜けました。':'岩場を掘り抜け、出口に着きました。')
  :descriptions.join(' ')||'掘り開いた道から、尾根の外へ出ました。';
 effects.play({type:'win'});
 controls.clear();
 result.showModal();
}
function frame(now){
 requestAnimationFrame(frame);
 const dt=Math.max(0,Math.min(.055,(now-last)/1000));
 last=now;
 if(!active)return;
 const dir=controls.vector(),dig=controls.has('dig'),dash=controls.has('dash');
 const forward=Math.max(-1,Math.min(1,-dir.z+Number(controls.has('forward'))-Number(controls.has('back'))));
 const side=Math.max(-1,Math.min(1,dir.x+Number(controls.has('right'))-Number(controls.has('left'))));
 const yaw=mine?mineCamera.yaw:0,sin=Math.sin(yaw),cos=Math.cos(yaw);
 const input={x:forward*cos-side*sin,z:forward*sin+side*cos,
  tilt:Number(controls.has('raise'))-Number(controls.has('lower')),dig,dash};
 lag+=dt;
 while(lag>=STEP){
  if(mine){
   const held=mineJump.read(),beforeJump=s.player.jumpCount;
   tick(s,{...input,jump:held&&!mineJumpHeld,jumpHeld:held});
   mineJumpHeld=held;
   if(s.player.jumpCount>beforeJump)effects.play({type:'jump',stage:s.player.jumpCount});
   else if(beforeJump>0&&s.player.jumpCount===0)effects.play({type:'land'});
  }else{
   tick(s,{...input,jump:jumpRequested});
   jumpRequested=false;
  }
  lag-=STEP;
 }
 const overheated=mine?s.mine.drillHeat>0:escape&&s.escape.heat>0;
 if(mine){
  const wait=s.player.jumpCount===0?Math.max(0,s.player.nextJumpAt-s.time):0;
  jumpRest.hidden=wait<=0;
  if(wait>0){
   const text=(Math.ceil(wait*10)/10).toFixed(1)+'秒';
   if(jumpRest.textContent!==text)jumpRest.textContent=text;
  }
  jumpButton.setAttribute('aria-disabled',String(wait>0));
  jumpButton.classList.toggle('pressed',mineJumpHeld&&wait<=0);
  dashButton.classList.toggle('pressed',dash);
 }
 digButton.classList.toggle('pressed',dig&&!overheated);
 digButton.classList.toggle('overheated',overheated);
 if(seenCut!==s.cutSerial){seenCut=s.cutSerial;effects.play({type:s.lastCut.material===SAND?'step':'land'});}
 if(seenSand!==s.landCount){seenSand=s.landCount;effects.play({type:'dive'});}
 effects.setGlide(s.player.slide?.38:0);
 stage.draw(s,dt,dig&&!overheated);
 show();
}
const resize=()=>stage.resize(innerWidth,innerHeight);
window.addEventListener('resize',resize);
resize();
stage.draw(s,.016,false);
if(mine)canvas.focus({preventScroll:true});
document.documentElement.dataset.ready='true';
requestAnimationFrame(frame);

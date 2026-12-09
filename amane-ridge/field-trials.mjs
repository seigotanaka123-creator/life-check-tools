import * as T from '../assets/three.module.min.js';
import {bindRaceActions,isRaceCommandEvent} from '../assets/imasora-race-controls.mjs?v=121t3-input-release';
import {GLIDER_CLEARANCE,makeValleyGlide,launchValleyGlide,tickValleyGlide,valleyGround} from './valley-glide-trial.mjs?v=121qr';
import {LEVEL_BANK,MAX_TOUCHDOWN_SINK} from './valley-glide-contact.mjs?v=121qq';
import {COURSES,makeCourse,newFlight} from './cross-country.mjs?v=121w5';
import {makeValleyRelay,launchValleyRelay,tickValleyRelay,relayGround} from './valley-glide-relay.mjs?v=121qo';
import {installFlightDisplay} from './flight-display.mjs?v=121sf-race-input';
import {bearing,landingDisplay,landingReadout} from './landing-display.mjs?v=121sf-glide-landing';

const get=id=>document.getElementById(id);
const query=new URLSearchParams(location.search), trial=query.get('trial');
const courseId=query.get('course');
const atStand=window.parent!==window&&query.get('from')==='mountain-stand'&&trial==='distance';
function returnToStand(){
  flightPhoto?.cancel();
  flightOutput?.close();
  window.parent.postMessage({type:'amane-glide-return'},location.origin);
}
const course=trial==='distance'?makeCourse(Object.hasOwn(COURSES,courseId)?courseId:'river'):null;
installFlightDisplay();
const touchDisplay=()=>document.documentElement.dataset.controlDisplay==='touch';
const relay=trial==='relay',rope=!(course||relay||trial==='glide');
// The legacy shaft only loads when opened explicitly. The approved
// mountain stand always opens the distance flight and its own scene.
const resources=rope?await Promise.all([
  import('./rope-shaft-trial.mjs?v=121qm'),
  import('./field-trials-shaft-scene.mjs?v=121uc-glide-loader'),
  import('../assets/imasora-sliding-tag-hunt-audio.mjs'),
  import('./strata-drill-audio.mjs?v=121ps'),
]):[null,await import('./field-trials-scenes.mjs?v=121w5')];
const [shaftLogic,scenes,shaftSound,drillSound]=resources;
// Both exercises already ran physics at 120 updates per second.
const STEP=1/120;
const canvas=get('ridge'),guide=get('guide'),status=get('status'),launch=get('launch'),audio=get('audio');
let flightOutput=null,loadingFlightOutput=false,flightPhoto=null,loadingFlightPhoto=false;
const view={above:false};
const pausePanel=get('flight-pause'),resumeButton=get('resume-flight');
const showLanding=course?landingDisplay(course.goal):null;
const make=course?()=>newFlight(course):rope?shaftLogic.makeRopeShaft:relay?makeValleyRelay:makeValleyGlide;
const tick=course?(s,input,dt)=>tickValleyGlide(s,input,dt,course):rope?shaftLogic.tickRopeShaft:relay?tickValleyRelay:tickValleyGlide;
let state=make();
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
const scene=rope?scenes.shaftScene(renderer,state.field,view):scenes.glideScene(renderer,view,relay,course);
const sound=rope?shaftSound.createHuntSound({enabled:true,volume:.26}):null;
const motor=sound?drillSound.createDrillAudio(()=>sound.context):null;
let soundOn=Boolean(sound),previous=performance.now(),lag=0,lastCut=0;
const keys=rope?[[['W','A','S','D'],'移動・振る'],[['L'],'掘る（長押し）']]:
  [[['A','D'],'旋回'],[['W'],'機首を下げる'],[['S'],'機首を上げる']];
const title=course?.config.name??(rope?'命綱の縦穴':relay?'谷を飛び継ぐ':'谷を滑空する');
get('courses').hidden=!(relay||course);
if(course){
  if(atStand){
    document.querySelector('.heading p').textContent='アマネ星・山道の乗り場';
    const back=get('courses');
    back.firstChild.nodeValue='乗り場に戻る ';
    back.removeAttribute('href');
    back.setAttribute('role','button');
    back.tabIndex=0;
    back.onclick=returnToStand;
    back.onkeydown=event=>{
      if(isRaceCommandEvent(event)&&(event.key==='Enter'||event.key===' ')){event.preventDefault();returnToStand();}
    };
    get('landed-return').onclick=returnToStand;
  }
  document.body.classList.add('distance');
  get('lift').firstElementChild.textContent='上下の風';
  get('route').hidden=false;
  get('flight-time').hidden=false;
  get('reset').firstChild.nodeValue='新しい風で再挑戦 ';
}
document.title=`${title}｜アマネ星`;
get('title').textContent=title;
get('help-title').textContent=title;
canvas.setAttribute('aria-label',rope?'命綱で振られて横の足場へ渡る3D試遊':relay?'着陸先を選んで谷を飛び継ぐ3D試遊':'上昇気流で尾根を越える3D滑空試遊');
get('dig').hidden=!rope;
audio.hidden=!rope;
get('flight').hidden=rope;
get('keymap').innerHTML=keys.map(([codes,desc])=>`<span>${codes.map(code=>`<kbd>${code}</kbd>`).join('')}<strong>${desc}</strong></span>`).join('');
function updateHelp(){
  get('help-body').innerHTML=(course?[
    course.config.description,
    touchDisplay()?'「滑空を始める」で滑走。左手のパッドで左右に旋回し、上に倒すと機首が下がり、下に倒すと引き起こします。水色の二重線が風、黄緑の枠が着陸地です。':
    'Spaceで滑走。A・Dで旋回、Wで機首を下げて加速、Sで引き起こします。水色の二重線で風を読みます。着陸地点が見えたら、黄緑の枠の中に光が走ります。',
    '着陸地の矢印と距離は、機体から黄緑の枠の一番近い所までを示します。矢印は機首が基準です。水平風は追い風が↑、右に流す風が→です。黄緑の枠内に翼を水平にして車輪から着地すれば成功です。手前で安全に接地し、そのまま車輪で枠内に入っても到達できます。',
    touchDisplay()?'「新しい風で再挑戦」を押すと、同じコースを別の風で飛べます。':'Rで同じ地形に新しい風が吹きます。F8で一時停止、Enterで飛行を再開します。',
  ]:rope?[
    '地上の岩盤に命綱を固定した状態から始まります。WとLを押し、縦穴の縁に張り出した土を掘ります。',
    '土が崩れたら、綱に体を預けてDで右の棚へ振ります。着地したら、DとLで棚の奥の土を掘ります。',
  ]:relay?[
    'Spaceで滑走開始。A・Dで旋回し、Wで機首を下げ、Sで引き起こします。Tで上からの視点に切り替えられます。',
    '正面の水色の目印は河原。右の上昇気流で最初の尾根を越えると、紫の目印がある高い段丘に着陸できます。',
    '停止したらSpaceで再離陸。河原からは尾根を左側から回り、高い段丘からは上昇気流を使って尾根を越えます。どちらも金色の目印がある平地が目的地です。',
    '翼を水平に戻して接地し、滑走して止まります。Rで離陸場からやり直せます。',
  ]:[
    'Spaceで離陸します。A・Dで旋回し、Wで機首を下げ、Sで引き起こします。',
    '正面の明るい段丘へ着陸できます。右側に水色の風が立ち上る場所があり、その風に乗ると奥の尾根を越えられます。',
    '着陸の前に翼を水平に戻し、地面の近くでSを軽く押して降下を抑えます。',
  ]).map(line=>`<p>${line}</p>`).join('');
}
updateHelp();
if(course)window.addEventListener('imasora-control-display-change',updateHelp);

if(atStand&&course){
  const outputTools=get('flight-output-tools'),openOutput=get('flight-output-open'),notice=get('flight-output-notice');
  const photoButton=get('flight-photo-save'),photoNotice=get('flight-photo-notice');
  outputTools.hidden=false;
  function closedOutput(){
    openOutput.textContent='ゲーム配信用画面を開く';
    notice.textContent='配信用画面を閉じました。';
  }
  openOutput.onclick=()=>{
    if(flightOutput?.opened){flightOutput.close();closedOutput();return;}
    if(graphicsLost){
      notice.textContent='3D表示が戻ってから開いてください。';
      return;
    }
    try {
      flightOutput.open();
      // A capture opened from the guide needs one new canvas frame.
      render(0);
      if(flightSuspended)flightOutput.update('飛行を一時停止中');
      openOutput.textContent='ゲーム配信用画面を閉じる';
      notice.textContent='配信用画面を開きました。OBSのウィンドウキャプチャで選べます。';
    } catch(error){notice.textContent=error.message;}
  };
  get('help').addEventListener('click',async()=>{
    if(flightOutput||loadingFlightOutput)return;
    loadingFlightOutput=true;
    notice.textContent='配信用画面を準備中';
    try {
      const {createLiveOutput}=await import('../assets/imasora-live-broadcast-output.mjs?v=121uz-map-output');
      flightOutput=createLiveOutput({
        canvas,gameName:'谷の滑空',videoOnly:true,
        onLost:closedOutput,
      });
      openOutput.disabled=false;
      notice.textContent='飛行の映像を別ウィンドウに表示します。';
    } catch {
      notice.textContent='配信用画面を準備できませんでした。「遊び方」を開き直してください。';
    } finally {loadingFlightOutput=false;}
  });
  get('help').addEventListener('click',async()=>{
    if(flightPhoto||loadingFlightPhoto)return;
    loadingFlightPhoto=true;
    try{
      const {createGamePhotoOutput}=await import('../assets/imasora-game-photo-output.mjs?v=121uz-map-output');
      flightPhoto=createGamePhotoOutput({canvas,getScene:()=>graphicsLost?null:course.config.name,onChange(text){
        photoButton.disabled=graphicsLost||flightPhoto.pending;
        photoNotice.textContent=text;
      }});
      photoButton.disabled=graphicsLost;
      photoNotice.textContent='';
    }catch{photoNotice.textContent='画像を準備できませんでした。「遊び方」を開き直してください。';}
    finally{loadingFlightPhoto=false;}
  });
  photoButton.onclick=()=>{if(flightPhoto?.request())render(0);};
  window.addEventListener('pagehide',()=>{flightPhoto?.cancel();flightOutput?.close();});
}

function focus(){canvas.focus({preventScroll:true});}
let graphicsLost=false,flightSuspended=false;
const paused=()=>graphicsLost||flightSuspended||document.hidden||guide.open;
function clear(){
  controls.clear();
  previous=performance.now();lag=0;
  motor?.stop();
}
function updatePausePanel(){
  pausePanel.hidden=!flightSuspended||graphicsLost;
  if(flightSuspended)status.hidden=true;
  if(graphicsLost||flightSuspended)flightOutput?.update(graphicsLost?'3D表示を復旧中':'飛行を一時停止中');
}
function pauseFlight(){
  clear();
  if(!course||!['launching','flying','rollout','sliding'].includes(state.phase))return;
  flightSuspended=true;
  updatePausePanel();
  if(document.hasFocus()&&!guide.open&&!graphicsLost)resumeButton.focus({preventScroll:true});
}
function resumeFlight(){
  if(!flightSuspended||graphicsLost||document.hidden||guide.open)return;
  clear();
  flightSuspended=false;
  updatePausePanel();
  render(0);
  focus();
}
resumeButton.onclick=resumeFlight;
const actions={KeyW:'forward',KeyS:'back',KeyA:'left',KeyD:'right',KeyL:'dig'};
const controls=bindRaceActions({root:document.querySelector('.control-dock'),canvas,bindings:actions,paused,pause:pauseFlight});
const canStart=s=>!rope&&(s.phase==='ready'||relay&&(s.phase==='near'||s.phase==='far'));
function start(){
  if(paused()||!canStart(state))return;
  if(relay)launchValleyRelay(state);else launchValleyGlide(state);
  focus();
}
function reset(){
  if(graphicsLost||flightSuspended)return;
  clear();
  state=make();lastCut=0;view.above=false;
  scene.reset();
  labelView();
  render(0);
  focus();
}
function labelView(){get('view').firstChild.nodeValue=view.above?'視点・上から ':'視点 ';}
function changeView(){
  if(graphicsLost)return;
  view.above=!view.above;
  labelView();render(0);focus();
}
function activate(){if(soundOn)sound?.activate();}
get('help').onclick=()=>{clear();guide.showModal();};
guide.addEventListener('close',()=>{clear();focus();});
get('view').onclick=changeView;
get('reset').onclick=reset;
launch.onclick=start;
audio.onclick=()=>{
  soundOn=!soundOn;
  sound.setEnabled(soundOn);
  if(soundOn)activate();else motor.stop();
  audio.textContent=soundOn?'音あり':'音なし';
  audio.setAttribute('aria-pressed',String(soundOn));focus();
};
document.addEventListener('pointerdown',activate,{capture:true});
window.addEventListener('keydown',event=>{
  if(!isRaceCommandEvent(event)||document.hidden||guide.open)return;
  if(!event.repeat&&event.code==='KeyC'&&(course||relay)){
    event.preventDefault();get('courses').click();return;
  }
  if(graphicsLost)return;
  activate();
  if(event.repeat)return;
  // Space and Enter activate the button selected with Tab, including help before takeoff.
  if((event.code==='Space'||event.code==='Enter'||event.code==='NumpadEnter')&&
     event.target?.closest?.('button, a[href], [role="button"]'))return;
  if(flightSuspended){
    if(event.code==='Enter'||event.code==='NumpadEnter'){event.preventDefault();resumeFlight();}
    return;
  }
  if((event.code==='Enter'||event.code==='NumpadEnter')&&atStand&&!get('landed-return').hidden){event.preventDefault();returnToStand();return;}
  if(event.code==='KeyR'){event.preventDefault();reset();}
  if(event.code==='KeyT'){event.preventDefault();changeView();}
  if(!rope&&event.code==='Space'){event.preventDefault();start();}
},true);

function ropeLine(s){
  const r=s.shaft;
  if(r.finished)return ['着地した棚から、奥の土を掘り抜いた','success'];
  if(r.landed)return ['棚に着地。DとLで赤茶色の土を掘ろう',''];
  if(r.held)return ['命綱が受け止めた。Dで棚へ',''];
  if(r.broken)return ['足元が崩れた。Dで右の棚へ','caution'];
  return ['WとLを押して、縦穴の縁の土を掘る',''];
}

function glideLine(s){
  if(s.phase==='ready')return ['Spaceで離陸。正面は手前の段丘、右には上昇気流',''];
  if(s.phase==='launching')return ['坂を滑走中。離陸したらA・Dで旋回',''];
  if(s.phase==='rollout')return ['接地。滑走して停止中',''];
  if(s.phase==='sliding')return [s.contact==='wing'?'翼が斜面に触れた。同じ斜面に沿って減速中':'斜面に接地。滑りながら減速中','caution'];
  if(s.phase==='near')return ['手前の段丘に着陸','success'];
  if(s.phase==='far')return ['尾根を越えて、奥の段丘に着陸','success'];
  if(s.phase==='outside')return ['谷の外へ出た。Rで再挑戦','caution'];
  if(s.phase==='stopped'){
    if(s.contact==='wing')return ['翼が地形に接触した。Rで再挑戦','caution'];
    if(s.contact==='off-field')return ['着陸範囲を外れた。Rで再挑戦','caution'];
    return ['着陸姿勢を保てず停止。Rで再挑戦','caution'];
  }
  if(s.speed<10.5)return ['速度が落ちた。Wで機首を下げる','caution'];
  if(s.crossed)return [s.y-valleyGround(s.x,s.z)>GLIDER_CLEARANCE+1.7?'尾根を越えた。Wで高度を落とし、奥の段丘へ':'翼を水平にして接地。Sで軽く引き起こす',''];
  if(s.wind>.8)return ['上昇気流に入った。高度を稼いで尾根へ',''];
  if(s.x>68&&s.y-valleyGround(s.x,s.z)<4.6)return ['手前に段丘。翼を水平にして着陸できる',''];
  return ['尾根へ向かうなら、右の水色の風が上がる方へ',''];
}

function relayLine(s){
  if(s.phase==='ready')return ['2回の滑空で山の向こうへ。Spaceで滑走開始',''];
  if(s.phase==='near')return ['河原に着陸。次は尾根の左を回り込む','success'];
  if(s.phase==='far')return ['高い段丘に着陸。次も風に乗って尾根を越える','success'];
  if(s.phase==='arrived')return [s.route==='near'?'河原を経由して山の向こうへ着陸':'高い段丘を経由して山の向こうへ着陸','success'];
  if(s.phase!=='flying'||s.speed<10.5)return glideLine(s);
  if(s.leg===1){
    if(s.crossed)return ['紫の目印の間へ。翼を水平にして着陸',''];
    if(s.wind>.8)return ['風に乗った。尾根の向こうに紫の目印の段丘',''];
    return ['正面の水色の目印は河原。高い段丘を目指すなら右の上昇気流へ',''];
  }
  if(s.route==='near'&&s.x<278)return ['尾根の左を進む。回り込んだ先の金色の目印が目的地',''];
  if(s.route==='near'&&s.x<308)return ['尾根の脇からDで右へ。金色の目印に進路を合わせる',''];
  if(s.route==='far'&&s.x<294)return ['上昇気流に沿って尾根を越える',''];
  if(s.route==='far'&&s.y-relayGround(s.x,s.z)>4.2)return ['尾根を越えた。Wで機首を下げて金色の目印へ',''];
  return ['金色の目印の間へ。翼を水平に戻して接地',''];
}

function distanceLine(s){
  if(s.phase==='ready')return [(touchDisplay()?'「滑空を始める」で離陸。':'Spaceで離陸。')+course.config.description,''];
  if(s.phase==='launching'&&touchDisplay())return ['坂を滑走中。離陸したらパッドを左右に動かして旋回',''];
  if(s.phase==='rollout')return [s.goalContact?'着陸地に接地。滑走して停止中':'枠の外に接地。車輪が黄緑の枠に入れば到達',''];
  if(s.phase==='sliding'){
    if(s.contact==='wing')return ['機体が地形に接触。減速中','caution'];
    if(s.touchdown?.fault==='slope')return ['斜面に接地。地面に沿って減速中','caution'];
    return ['着陸姿勢が崩れた。地面に沿って減速中','caution'];
  }
  if(s.goalContact)return [course.config.name+'の着陸地に到達','success'];
  if(s.phase==='flying'){
    if(s.speed<10.5)return [touchDisplay()?'速度低下。パッドを上に倒して機首を下げる':'速度低下。Wで機首を下げる','caution'];
    const bounds=course.bounds;
    if(s.x<bounds.x0+28||s.x>bounds.x1-38||s.z<bounds.z0+32||s.z>bounds.z1-32)return ['飛行範囲の端。着陸地の方向へ旋回','caution'];
    if(Math.hypot(s.x-course.config.target,s.z-course.config.z)<130){
      if(s.y-course.ground(s.x,s.z)<10){
        if(Math.abs(s.bank)>=LEVEL_BANK)return ['接地が近い。旋回をゆるめて翼を水平に','caution'];
        if(s.rise<=-MAX_TOUCHDOWN_SINK)return [touchDisplay()?'降下が速い。パッドを下に倒して引き起こす':'降下が速い。Sで引き起こす','caution'];
      }
      return ['黄緑の枠内へ。翼を水平に戻して着地',''];
    }
    if(s.wind>1)return ['上昇気流。地上高と着陸地の方向を確認',''];
    if(s.wind<-.85)return ['下降気流。水色の流れで次の風を探そう',''];
    const pass=course.config.passes.find(([u])=>s.x<course.config.target*u+25);
    if(pass){
      if(course.id==='ridges')return ['前方の稜線へ。低い鞍部と上昇気流を探そう',''];
      if(course.id==='canyon')return ['岩棚の先へ。上向きの水色の風で高度を稼ごう',''];
      return ['河原の曲がりに沿って、段丘の張り出しをかわそう',''];
    }
    return ['四つの吹き流しが目的地',''];
  }
  return glideLine(s);
}
const readouts=Object.fromEntries(['elapsed','wind-dir','where','height','wind','speed'].map(id=>[id,get(id)]));
function setReadout(id,value){
  const el=readouts[id],text=String(value);
  if(el.textContent!==text)el.textContent=text;
}
function setHidden(el,hidden){
  if(el.hidden!==hidden)el.hidden=hidden;
}
function showLift(active){
  const lift=get('lift'),value=String(active);
  if(lift.dataset.active!==value)lift.dataset.active=value;
}
function render(dt){
  const [line,tone]=course?distanceLine(state):rope?ropeLine(state):relay?relayLine(state):glideLine(state);
  if(course){
    const s=state;
    const landed=showLanding(s);
    setHidden(status,landed||flightSuspended||graphicsLost);
    setHidden(get('landed-return'),!atStand||!landed);
    const seconds=Math.floor(s.flightSeconds);
    setReadout('elapsed',Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'));
    if(flightOutput?.opened&&!flightSuspended&&!graphicsLost)flightOutput.update(get('elapsed').textContent+'　'+line);
    const w=s.weather(s.x,s.y,s.z,s.time);
    setReadout('wind-dir',bearing(Math.atan2(w.z,w.x)-s.heading)+' '+Math.hypot(w.x,w.z).toFixed(1));
    setReadout('where',landingReadout(course.goal,s));
    setReadout('height',Math.max(0,Math.round(s.y-course.ground(s.x,s.z)-GLIDER_CLEARANCE)));
    setReadout('wind',w.y.toFixed(1));
    showLift(w.y>.8);
  }
  if(status.textContent!==line)status.textContent=line;
  if(status.dataset.tone!==tone)status.dataset.tone=tone;
  if(!rope){
    setHidden(launch,!canStart(state));
    const launchLabel=state.leg===2||state.phase==='near'||state.phase==='far'?'もう一度離陸':'滑空を始める';
    if(launch.firstChild.nodeValue!==launchLabel+' ')launch.firstChild.nodeValue=launchLabel+' ';
    setReadout('speed',String(Math.round(state.speed*3.6)));
    if(!course){setReadout('wind',state.wind.toFixed(1));showLift(state.wind>.8);}
  }
  const dig=rope&&controls.has('dig')&&!state.shaft.finished;
  get('dig').classList.toggle('pressed',dig);
  motor?.setPower(dig&&soundOn,dig&&Boolean(state.excavationDrill.cut));
  try {scene.draw(state,dt,dig);}
  catch(error){if(!renderer.getContext().isContextLost())throw error;return;}
  flightPhoto?.captureFrame();
}

function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.max(0,Math.min(.081,(now-previous)/1000));
  previous=now;
  if(paused())return;
  lag+=dt;
  const axis=controls.vector();
  const forward=T.MathUtils.clamp(-axis.z+Number(controls.has('forward'))-Number(controls.has('back')),-1,1);
  const side=T.MathUtils.clamp(axis.x+Number(controls.has('right'))-Number(controls.has('left')),-1,1);
  const input=rope?{x:forward,z:side,dig:controls.has('dig')}:{side,nose:-forward};
  while(lag>=STEP){
    tick(state,input,STEP);
    lag-=STEP;
  }
  if(rope&&state.cutSerial!==lastCut){lastCut=state.cutSerial;sound.play({type:'step'});}
  render(dt);
}
function resize(){
  if(graphicsLost)return;
  scene.resize(innerWidth,innerHeight);render(0);
}
function setGraphicsLost(lost){
  graphicsLost=lost;
  if(atStand)get('flight-photo-save').disabled=lost||!flightPhoto||flightPhoto.pending;
  clear();
  get('render-recovery').hidden=!lost;
  status.hidden=lost||flightSuspended;
  updatePausePanel();
  for(const id of ['view','reset','launch','dig'])get(id).disabled=lost;
  if(!lost){
    resize();
    if(renderer.getContext().isContextLost())setGraphicsLost(true);
  }
}
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  setGraphicsLost(true);
});
canvas.addEventListener('webglcontextrestored',()=>setGraphicsLost(false));
window.addEventListener('resize',resize);
resize();
focus();
document.documentElement.dataset.ready='true';
if(atStand)window.parent.postMessage({type:'amane-glide-ready'},location.origin);
requestAnimationFrame(frame);

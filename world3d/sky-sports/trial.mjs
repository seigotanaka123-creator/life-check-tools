import { bindRaceActions, isRaceCommandEvent } from '../assets/imasora-race-controls.mjs?v=121ub-sky-keys';
import { createView } from './scene.mjs?v=121y0';
import { readWorldTownProfile, backToCloud, sharingRulesUrl } from './cloud-map-entry.mjs?v=121z1';
import { createSlopeDaily } from './slope-daily.mjs?v=121z1';
import { createSlopeTape } from './slope-replay-tape.mjs?v=121xx';
import { createSlopeReplay } from './slope-replay.mjs?v=121y6';
import { newPetanque, nextEnd, stepPetanque, turnOwner } from './petanque.mjs?v=121v4';
import { newTrampoline, startTrampoline, stepTrampoline } from './trampoline.mjs?v=121v4';
import { advanceSurf, newSurf, OPEN_SURF_METRES_PER_UNIT, startSurf, isBoardDown, canExtendYaw, canExtendPitch, inGrabTrimWindow } from './surf.mjs?v=121y8';
import { PAIR_POINTS, FINAL_PAIR_CREST, FINAL_TIMING_POINTS, PAIR_PERFORMANCE_LIMIT } from './surf-pair.mjs?v=121xx';
import { createSurfLandingSound } from './surf-sound.mjs?v=121xs';
import { createSlopePresentation } from './slope-presentation.mjs?v=121w6';
import { openWaveStrength } from './surf-waves.mjs?v=121va';
import { valleyForkCenter, valleyForkJoin } from './surf-halfpipe.mjs?v=121vp';
import { slopestyleCrestX, slopestyleLongX, slopestyleLandingAt, ridgeDrift, ridgeFinish, pairRidgeFinish, PAIR_RIDGES, RIDGE_FINISH_HALF_WIDTH, SLOPESTYLE_START, SLOPESTYLE_RIDGES } from './surf-slopestyle.mjs?v=121we';

const params = new URLSearchParams(location.search);

const games = {
  petanque: {
    name: '雲のペタンク',
    brief: '金の的球に近いチームが得点。自分の球を寄せたり、金の球を味方の球が多い場所へ動かしたりできます。',
    keys: [['A / D','方向'],['W / S','低く・高く'],['J','跳ぶ'],['F 長押し','離して投げる']],
    touch: '', next: 'trampoline', build: newPetanque, step: stepPetanque
  },
  trampoline: {
    name: '雲のトランポリン',
    brief: '相手と交代で3回跳びます。空中で体を丸めて回り、足を下に向けて着地。雲が戻るときに踏み切ると、次は高く跳べます。',
    keys: [['A / D','左右'],['J','跳ぶ'],['K 長押し','丸まる']],
    touch: '丸まる', next: 'surf', build: newTrampoline, begin: startTrampoline, step: stepTrampoline
  },
  surf: {
    name: '雲の波乗り 360°',
    brief: '左の低い波と右にそびえるうねりを滑り比べよう。A・Dで向きを変え、Wで滑り出す。勢いをつけて肩を越え、次の下り斜面へ。',
    keys: [['W / S','加速・ブレーキ'],['A / D','左右に旋回'],['J','跳ぶ'],['K 長押し','かがむ']],
    touch: 'かがむ', build: ride=>newSurf(ride,true,true), begin: startSurf, step: advanceSurf
  }
};

const chosen = params.get('game');
const mode = Object.hasOwn(games,chosen) ? chosen : 'petanque';
const surfLayouts = {
  halfpipe: {
    name:'雲のハーフパイプ',
    brief:'Wで助走の坂を下り、Kを押してかがむと勢いが残ります。斜面の肩を駆け上がると自然に浮きます。着地したらA・Dで向きを変え、谷を横切って次の斜面へ。'
  },
  'halfpipe-line': {
    name:'ハーフパイプ・奥の斜面へ',
    brief:'手前の広い斜面へ降りるか、奥の高い雲へつなぐか。Wで滑り、肩に入る向きをA・Dで整えよう。Kでかがんで助走の勢いを残すと、奥の斜面に届きます。'
  },
  'halfpipe-spin': {
    name:'ハーフパイプ・高速滑走',
    brief:'Wで高台から滑り出し、Kでかがんで長い下りを加速。空中はA・Dで回り、1回転はKを押し直して長押し。着地の勢いで谷を横切り、反対側の斜面へ。'
  },
  'halfpipe-wind': {
    name:'雲の波に先回り',
    brief:'W＋Kで助走し、右の肩から浮いたらAで半回転。着地後は谷を斜めに横切り、流れてくる大きな雲の肩を狙おう。高く浮いたらKを押し直し、AかDを長押しして1回転。'
  },
  'halfpipe-rebound': {
    name:'雲の反発で跳ぶ',
    brief:'W＋Kで助走し、右の肩から浮いたらAで半回転。着地したらAで内側へ、Dを短く押すと外へふくらみます。盛り上がる雲で高く浮いたら、Kを押し直し、AかDで1回転。'
  },
  'halfpipe-fork': {
    name:'二つの雲の谷',
    brief:'W＋Kで助走し、右の肩から浮いたらAで半回転。着地の勢いで左の深い谷へ斜めに入ろう。減速したら広い谷の下りで助走を取り直せます。深い谷の肩で浮いたら、Kを押し直してAかDで1回転。'
  },
  slopestyle: {
    name:'雲のスロープスタイル',
    brief:'左は大きな波と長い着地斜面。右は小さな波が三つ。A・Dで行き先を選び、Wで滑り出そう。波の肩で自然に浮きます。Jを使うと自分のタイミングで跳べます。'
  },
  'slopestyle-lines': {
    name:'雲のスロープスタイル',
    brief:'W＋Kで助走。左の大波は正面から長い下りへ、肩の手前から左斜めに進むと短い下りへ。右は小波が三つ。二つ目に着地したらAで左に向き直り、三つ目から長い下りへ。'
  },
  'slopestyle-wind': {
    name:'雲のスロープスタイル・風を読む',
    brief:'左の大波と青い下りは風で横に流れます。肩と下りがそろいそうなら大波へ。下りが離れそうなら右の三つの波へ。二つ目に着地してから少し左へ向き直ると、三つ目から青い下りにつながります。'
  },
  'slopestyle-ridges': {
    name:'雲のスロープスタイル・連続ジャンプ',
    brief:'W＋Kで助走し、反り上がる正面の坂へ。波の先の下りに着地したら、勢いをつないで次の波へ。左右の肩からも飛べます。'
  },
  moguls: {
    name:'雲のモーグル',
    brief:'Wでコブの斜面へ。Kを押してかがむと、コブを越える衝撃を吸収できます。A・Dでコブの間を縫って滑ることもできます。Jは低く跳びます。'
  }
};
const $ = id => document.getElementById(id);
const boardActionPreview=mode==='surf' && (!params.has('layout') || params.get('layout').startsWith('slopestyle') || params.get('compare')==='slopestyle' || params.get('actions')==='1');
const fromCloud = params.get('from')==='cloud-map';
const pairPreview=params.get('pair')==='1';
const compareSetting=params.get('compare');
const compareSlopestyle=mode==='surf' && compareSetting==='slopestyle';
const guideLeftToFront=boardActionPreview && params.get('line')==='left-front';
const compareCourses=$(compareSlopestyle?'compare-slopestyle':'compare-courses');
const comparisonOptions=[...compareCourses.querySelectorAll('[data-course]')];
const compareOnOpen=mode==='surf' && (compareSlopestyle || compareSetting==='1');
const layoutParam=params.get('layout');
const requestedLayout=mode==='surf' && !compareOnOpen && (!layoutParam || ['slopestyle','slopestyle-wind'].includes(layoutParam))?'slopestyle-ridges':layoutParam;
const requestedComparison=comparisonOptions.some(button=>button.dataset.course===requestedLayout);
const canCompare=mode==='surf' && (compareOnOpen || requestedComparison);
const comparisonName=compareSlopestyle ? 'スロープスタイルを飛び比べる' : '雲の波乗りを比べる';
let layout=compareOnOpen && !requestedComparison ? comparisonOptions[0].dataset.course
  : mode==='surf' && Object.hasOwn(surfLayouts,requestedLayout) ? requestedLayout : '';
let spec=courseSpec();

function courseSpec(){
  if(!layout)return games[mode];
  const boardActions=boardActionPreview && layout==='slopestyle-ridges';
  const paired=boardActions && pairPreview;
  return {...games.surf,...surfLayouts[layout],boardActions,paired,
    keys:boardActions ? [['W / S',paired?'加速・減速／前後回転':'加速・ブレーキ'],['A / D',paired?'旋回／横回転':'旋回・空中で半回転'],['J','跳ぶ'],
      ['K',paired?'かがむ／押し直して回転を追加':'かがむ・空中で押し直して回転を追加'],['I / O',paired?'右手・左手のグラブ。着地前はIで板の後ろ、Oで先を上げる':'右手・左手のグラブ'],['L','シフティ（板をひねる）']] : games.surf.keys,
    build:ride=>newSurf(ride,true,true,layout,boardActions,boardActions,paired)
  };
}
const canvas = $('course');
const rest = $('rest');
const elements = Object.fromEntries(['intro','finish','status','stage','label-a','label-b','score-a','score-b','feedback','power','next-end','throw','special','jump','retry','next-game','result','result-details'].map(id=>[id,$(id)]));
document.body.dataset.mode=mode;
if(canCompare){
  document.body.dataset.compare=compareSlopestyle?'slopestyle':'halfpipe';
  document.querySelector('.games').hidden=true;
  $('pause').textContent='コース選択';
  $('pause').setAttribute('aria-label','コース選択');
  $('rest-title').textContent=comparisonName;
  compareCourses.hidden=false;
  if(boardActionPreview && compareSlopestyle){
    compareCourses.querySelector('[data-course="slopestyle-ridges"] .course-detail').textContent=guideLeftToFront
      ? '左の肩で半回転。次の波は正面から飛び、板をつかんで1回転。'
      : '次の波へ滑りながら、半回転・1回転とグラブを試せます。';
  }
}
document.querySelector('[data-game="'+mode+'"]').setAttribute('aria-current','page');
if(mode==='surf'){
  elements['score-a'].parentElement.hidden=true;
  elements.status.setAttribute('aria-label','滑走の状況');
}
const pairLabels={timing:'大技のタイミング',big:'大技',medium:'中技',small:'小技'};
updateCourseDetails();
function showKeyGuide(){
  $('key-guide').replaceChildren(...spec.keys.map(([keys, action])=>{
    const line = document.createElement('span');
    const key = document.createElement('kbd');
    key.textContent=keys;
    line.append(key,' '+action);
    return line;
  }));
}
$('rest-controls').textContent=spec.keys.map(([key,action])=>key+' '+action).join('　');
$('special-name').textContent=spec.touch;
elements.special.hidden=!spec.touch;
elements.throw.hidden=mode!=='petanque';
elements['next-game'].hidden=!spec.next;
if(spec.next) elements['next-game'].href='?game='+spec.next;
function setScoreTiles(parent,entries){
  parent.replaceChildren(...entries.map(([label,score,suffix])=>{
    const tile=document.createElement('span'), points=document.createElement('b');
    points.textContent=score;
    tile.append(label+' ',points,suffix);
    return tile;
  }));
}

function updateCourseDetails(){
  const name=spec.paired?'雲のスロープスタイル・ペア滑走':spec.boardActions?'雲のスロープスタイル':spec.name;
  document.title=name+'｜イマソラーズウォーク';
  $('title').textContent=spec.paired?'雲のスロープスタイル':name;
  $('description').textContent=spec.paired
    ? 'セハルネで相棒と技をつなごう。最後の台では、相棒が腰を落とすのが合図。大技の回り始めを合わせよう。'
    : spec.boardActions
    ? '中央の大波で大技を決めるか、右の小波で着地をつなぐか。風を読んでラインを選び、ライバルと総合点を競おう。'
    : spec.brief;
  $('start').textContent=spec.boardActions?'滑り始める':'試遊を始める';
  $('retry').textContent=spec.boardActions?'新しい風で再挑戦':'もう一度';
  $('start-wind').hidden=!spec.boardActions;
  $('solo-start-keys').hidden=!spec.boardActions || spec.paired;
  for(const id of ['pair-event','pair-launch','pair-guide'])$(id).hidden=!spec.paired;
  $('rest-controls').hidden=Boolean(spec.paired && !canCompare);
  if(!canCompare)$('pause').setAttribute('aria-label',spec.paired?'一時停止・操作ガイド':'ひと休み');
  document.querySelector('.goal-call').hidden=!spec.boardActions || spec.paired;
  elements.result.hidden=Boolean(spec.paired);
  elements.finish.setAttribute('aria-labelledby',spec.paired?'pair-result-title':'result');
  $('score-format').hidden=!spec.boardActions || spec.paired;
  if(spec.paired){
    for(const field of $('pair-guide').querySelectorAll('[data-pair-score]'))field.textContent=PAIR_POINTS[field.dataset.pairScore]+'点';
    $('early-max').textContent=PAIR_POINTS.timing-FINAL_TIMING_POINTS;
    $('final-max').textContent=FINAL_TIMING_POINTS;
  }else if(spec.boardActions)setScoreTiles($('score-format'),[['技',70,'点'],['タイム',30,'点']]);
  $('pair-result').hidden=!spec.paired;
  $('slope-result').hidden=!spec.boardActions || spec.paired;
  elements['result-details'].hidden=Boolean(spec.boardActions);
  elements['score-a'].parentElement.hidden=mode==='surf' && !spec.boardActions;
  document.body.toggleAttribute('data-board-actions',Boolean(spec.boardActions));
  document.body.toggleAttribute('data-paired',Boolean(spec.paired));
  for(const id of ['grab','melon','trick']) { $(id).hidden=!spec.boardActions; $(id).disabled=true; }
  showKeyGuide();
  const slopeWind=layout==='slopestyle-wind';
  $('restart').textContent=spec.boardActions?'新しい風で再挑戦':'最初から';
  $('change-wave').textContent=slopeWind?'風を変える':'波を変える';
  $('change-wave').hidden=!slopeWind && layout!=='halfpipe-line' && layout!=='halfpipe-wind';
}

let companionSave;
if(fromCloud){
  for(const link of document.querySelectorAll('.cloud-return'))link.href=backToCloud();
  companionSave=(await readWorldTownProfile()).town ?? null;
}
const daily=fromCloud&&spec.paired&&companionSave?.monster?createSlopeDaily(companionSave.monster,document.getElementById('slope-daily')):null;
function returnToCloud(){
  if(daily?.busy)daily.flushed().then(()=>location.assign(backToCloud()));
  else location.assign(backToCloud());
}
if(daily)for(const link of document.querySelectorAll('.cloud-return'))link.addEventListener('click',event=>{
  if(daily.busy){event.preventDefault();returnToCloud();}
});
let view = createView(canvas,mode,mode==='surf',mode==='surf',layout,undefined,spec.boardActions,spec.paired,companionSave);
const landingSound = mode==='surf' ? createSurfLandingSound() : null;
const raceUi = createSlopePresentation({cue:$('race-cue'), landing:$('land-cue'), sound:landingSound});
let lastTouchdown = null, lastContact=null;
let game=spec.build(), running=false, paused=false, lastFrame=performance.now(), bank=0;
let jumpPressed=false, throwHeld=false, throwPressed=false, throwPointer=null, ride=0, fCancel=false;
let tuckPressed=false, trickDirection=0;
const stepSize=1 / 120;
const tape=pairPreview ? createSlopeTape(stepSize,advanceSurf) : null;
const replay=tape ? createSlopeReplay({
  tape,view:()=>view,canvas,sound:landingSound,
  onOpenChange(){if(broadcast)updateBroadcast();}
}) : null;
let broadcastPanelOpen=false;
const broadcast=spec.paired ? (await import('../assets/imasora-live-broadcast-ui.mjs?v=121xs')).createLiveBroadcastUI({
  canvas,audio:landingSound,gameName:'雲のスロープスタイル',rulesUrl:sharingRulesUrl(),
  onOpen(){broadcastPanelOpen=true;clearInput();},
  onClose(){broadcastPanelOpen=false;lastFrame=performance.now();replay?.refresh();},
  onOutput(){
    if(replay?.open){replay.refresh();replay.draw(performance.now());}
    else view.draw(game,0);
  }
}) : null;
const liveHosts=broadcast && {
  intro:document.querySelector('#intro .intro-actions'),
  run:document.querySelector('.top'),
  result:document.querySelector('.replay-entry'),
  replay:$('replay-actions')
};
if(broadcast)$('rest-actions').append(broadcast.settings);
function updateBroadcast(){
  const host=replay.open?liveHosts.replay:!running?liveHosts.intro:game.phase==='finished'?liveHosts.result:liveHosts.run;
  if(broadcast.button.parentElement!==host)host.append(broadcast.button);
  if(!broadcast.output.opened && canvas.dataset.liveOutput!=='ready' && canvas.dataset.liveOutput!=='waiting')return;
  const line=replay.open ? ['リプレイ', $('replay-title').textContent, $('replay-clock').textContent, $('replay-caption').textContent].filter(Boolean).join(' ｜ ')
    : !running?'スタート前':game.phase==='finished'?'演技結果 ｜ 総合 '+pairPoints(game.contest.totals.total)+'点'
    : raceUi.counting?'スタート準備':paused||broadcastPanelOpen?'ひと休み':'ペア滑走 ｜ '+pairPoints(game.contest.totals.total)+'点';
  broadcast.update(line);
}
const set = (node, text) => { if (node.textContent!==text) node.textContent=text; };

const keys = {
  KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back',
  KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',
  KeyJ:'jump',Space:'jump',KeyK:'special',
  ...(boardActionPreview ? {KeyI:'grab',KeyO:'melon',KeyL:'trick'} : {})
};
const controls = bindRaceActions({root:document.querySelector('.controls'),canvas,
  bindings:keys,keyHints:{jump:'KeyJ',special:'KeyK',grab:'KeyI',melon:'KeyO',trick:'KeyL'},paused:()=>!running||paused||broadcastPanelOpen||game.phase==='finished',pause
});
function clearInput() {
  controls.clear();
  if (game.holding) fCancel=true;
  throwHeld=throwPressed=jumpPressed=false;
  tuckPressed=false;
  trickDirection=0;
  if(throwPointer!==null && elements.throw.hasPointerCapture(throwPointer)) elements.throw.releasePointerCapture(throwPointer);
  throwPointer=null;
  delete elements.throw.dataset.held;
}
function pause(){
  if (!running || paused || broadcastPanelOpen || game.phase==='finished') return;
  openRest();
}
const pairGuide=$('pair-guide');
const lessonDialog=$('board-lesson');
let lessonTrigger=null;
const touchLesson=()=>document.documentElement.dataset.controlDisplay==='touch';
function openLesson(button){
  if(lessonDialog.open)return;
  const frame=document.createElement('iframe');
  const section=button.closest('details');
  frame.title=section.querySelector('summary').textContent.trim()+'の操作見本';
  const url=new URL('./slope-lesson.html',location.href);
  url.searchParams.set('topic',button.dataset.lesson);
  url.searchParams.set('display',touchLesson()?'touch':'keys');
  url.searchParams.set('v','121y2');
  frame.src=url.href;
  lessonTrigger=button;
  lessonDialog.replaceChildren(frame);
  lessonDialog.showModal();
  frame.focus();
}
pairGuide.addEventListener('click',event=>{
  const button=event.target.closest('button[data-lesson]');
  if(button)openLesson(button);
});
window.addEventListener('message',event=>{
  const child=lessonDialog.firstElementChild?.contentWindow;
  if(!lessonDialog.open||!child||event.source!==child||event.origin!==location.origin)return;
  if(event.data?.type==='slope-lesson-close')lessonDialog.close();
  if(event.data?.type==='slope-lesson-ready'){
    const companion=companionSave?{monster:companionSave.monster,companionColors:companionSave.companionColors}:undefined;
    child.postMessage({type:'slope-lesson-init',companion},location.origin);
    child.postMessage({type:'slope-lesson-display',touch:touchLesson()},location.origin);
  }
});
window.addEventListener('imasora-control-display-change',()=>{
  lessonDialog.firstElementChild?.contentWindow?.postMessage({type:'slope-lesson-display',touch:touchLesson()},location.origin);
});
lessonDialog.addEventListener('close',()=>{
  lessonDialog.replaceChildren();
  if(document.activeElement===document.body || document.activeElement===lessonDialog)lessonTrigger?.focus({preventScroll:true});
  lessonTrigger=null;
});
window.addEventListener('pagehide',()=>{if(lessonDialog.open)lessonDialog.close();});

function openRest(){
  paused=true;
  clearInput();
  if(canCompare){
    $('rest-actions').hidden=!running;
    $('rest-controls').textContent=running ? '別のコースを選ぶか、今の滑走をつづけられます。' : '気になるコースを選んで滑り出そう。';
    for(const button of comparisonOptions) button.setAttribute('aria-pressed',String(running && button.dataset.course===layout));
  }
  if(spec.paired)rest.append($('pair-guide'));
  rest.showModal();
  if(spec.paired)rest.scrollTop=0;
  if(canCompare) (running ? $('resume') : comparisonOptions[0]).focus();
}
function resume(){
  if(lessonDialog.open)lessonDialog.close();
  landingSound?.unlock();
  lastFrame=performance.now();
  paused=false;
  if(rest.open) rest.close();
  if($('pair-guide').parentElement===rest)elements.intro.append($('pair-guide'));
  canvas.focus();
}
function begin(repeat=false){
  replay?.reset();
  if(repeat && mode==='surf') ride++;
  bank=0;
  if(running || game.layout!==layout || !spec.boardActions)game=spec.build(ride);
  if(game.paired)game.contest.partnerCanGrab=view.companionCanGrab;
  scoredRun=null;
  daily?.reset();
  lastTouchdown=null;lastContact=null;
  if (!game.contest) spec.begin?.(game);
  fCancel=false;
  clearInput();
  running=true;
  elements.intro.hidden=true;
  elements.finish.hidden=true;
  resume();
  raceUi.reset(Boolean(game.contest));
  $('pair-cue').hidden=true;
  $('pair-limit').hidden=true;
}
function pushThrow(){
  if (mode!=='petanque' || !running || paused || game.phase!=='aim') return;
  throwPressed=throwHeld=true;
  elements.throw.dataset.held='';
}
function releaseThrow(){
  throwHeld=false;
  delete elements.throw.dataset.held;
}

function chooseCourse(nextLayout){
  if(nextLayout===layout && running){
    if(spec.boardActions){begin(true);return;}
    resume();
    return;
  }
  if(nextLayout!==layout){
    const previous=view;
    view=createView(canvas,'surf',true,true,nextLayout,previous.renderer,boardActionPreview && nextLayout==='slopestyle-ridges',pairPreview && nextLayout==='slopestyle-ridges');
    previous.dispose();
    view.resize();
    layout=nextLayout;
    spec=courseSpec();
    ride=0;
  }
  updateCourseDetails();
  const nextUrl=new URL(location.href);
  nextUrl.searchParams.set('layout',layout);
  history.replaceState(history.state,'',nextUrl);
  begin();
}

if(canCompare){
  for(const button of comparisonOptions) button.onclick=()=>chooseCourse(button.dataset.course);
  rest.addEventListener('keydown',event=>{
    if(event.target.closest?.('#pair-guide') || event.repeat || !isRaceCommandEvent(event) || !/^(Digit|Numpad)[1-3]$/.test(event.code))return;
    const button=comparisonOptions[Number(event.code.at(-1))-1];
    if(!button)return;
    event.preventDefault();
    chooseCourse(button.dataset.course);
  });
}

$('start').onclick=()=>begin();
$('retry').onclick=()=>begin(true);
$('pause').onclick=()=>{ if(canCompare && !running) openRest(); else pause(); };
$('resume').onclick=resume;
$('restart').onclick=()=>begin();
$('change-wave').onclick=()=>begin(true);
elements['next-end'].onclick=()=>{nextEnd(game);canvas.focus();};
rest.addEventListener('cancel',event=>{
  event.preventDefault();
  if(running || !compareOnOpen) resume();
});
elements.jump.addEventListener('pointerdown',()=>{if(running&&!paused&&!raceUi.counting)jumpPressed=true;});
function pressTuck(){
  if (running && !paused && game.player.air && (game.player.spin || game.player.boardActions)) tuckPressed=true;
}
elements.special.addEventListener('pointerdown',pressTuck);
function pressTrick(){
  if(spec.boardActions && running && !paused && (game.player.air || spec.paired)){
    trickDirection=Math.sign(input().x)||game.player.boardActions.spin.flight?.turn?.direction||1;
  }
}
$('trick').addEventListener('pointerdown',pressTrick);
elements.throw.addEventListener('pointerdown',event=>{
  if(event.button!==0 || paused || !running || game.phase!=='aim')return;
  event.preventDefault();
  throwPointer=event.pointerId;
  elements.throw.setPointerCapture(event.pointerId);
  pushThrow();
});
for(const eventName of ['pointerup','pointercancel','lostpointercapture']){
  elements.throw.addEventListener(eventName,event=>{
    if(event.pointerId!==throwPointer)return;
    if(eventName==='pointerup')releaseThrow();
    else {
      throwPressed=false;
      fCancel=true;
      releaseThrow();
    }
    throwPointer=null;
  });
}
window.addEventListener('keydown',event=>{
  if(lessonDialog.open)return;
  if(broadcastPanelOpen || event.repeat || !isRaceCommandEvent(event) || replay?.open)return;
  if(fromCloud && event.code==='KeyR' && (rest.open || !running || game.phase==='finished')){
    event.preventDefault();
    returnToCloud();
    return;
  }
  const guideAccessible=rest.open ? (!canCompare || event.target.closest?.('#pair-guide')) : !running && !elements.intro.hidden;
  if(spec.paired && guideAccessible && /^(Digit|Numpad)[12]$/.test(event.code)){
    event.preventDefault();
    const summary=$('pair-guide').querySelector('summary[aria-keyshortcuts="'+event.code.at(-1)+'"]');
    summary.focus();
    summary.click();
    return;
  }
  if(paused)return;
  if(event.code==='Enter' && !event.target?.closest?.('button,a,summary')){
    event.preventDefault();
    if(!running)begin();
    else if(game.phase==='finished'||(!game.paired && game.contest?.player.time!=null))begin(true);
    else if(mode==='petanque')nextEnd(game);
  }
  if(event.code==='KeyF' && mode==='petanque'){
    event.preventDefault();
    pushThrow();
  }
  if(keys[event.code]==='jump' && running && !raceUi.counting)jumpPressed=true;
  if(event.code==='KeyK')pressTuck();
  if(event.code==='KeyL')pressTrick();
});
window.addEventListener('keyup',event=>{if(event.code==='KeyF')releaseThrow();});
window.addEventListener('resize',()=>view.resize());

function input(){
  const ab=controls.vector();
  const x=Math.max(-1,Math.min(1,Number(controls.has('right'))-Number(controls.has('left'))+ab.x));
  const z=Math.max(-1,Math.min(1,Number(controls.has('back'))-Number(controls.has('forward'))+ab.z));
  const crouch=controls.has('special');
  return {x,z,jump:jumpPressed,hold:throwPressed||throwHeld,tuck:crouch,
    crouch,tighten:tuckPressed,push:z<-.15,brake:z>.15,
    grab:spec.boardActions && controls.has('grab'),melon:spec.boardActions && controls.has('melon'),trickDirection};
}

let lastKind='', scoredRun=null, previousBest=null;
const soloRecordKey='imasora.sky.slopestyle.best.v1';
const pairRecordKey=fromCloud?'imasora.sky.slopestyle.pair.best.world.v1':'imasora.sky.slopestyle.pair.best.v4';
function recordFinish(game){
  if(scoredRun===game)return;
  scoredRun=game;
  landingSound?.signal('finish');
  const result=game.paired?game.contest.totals:game.contest.player;
  if(game.paired)daily?.finish(game,result.total);
  const recordKey=game.paired?pairRecordKey:soloRecordKey;
  const summary=game.paired?{...result,wind:game.variant}
    :{total:result.total,time:result.time,tech:result.tech,timePoints:result.timePoints,sections:result.sections.map(s=>s.points),wind:game.variant};
  try{
    const entry=JSON.parse(localStorage.getItem(recordKey));
    previousBest=Number.isFinite(entry?.total)?entry.total:null;
    if(!game.timedOut && (previousBest===null || result.total>previousBest)){
      localStorage.setItem(recordKey,JSON.stringify(summary));
    }
  }catch{previousBest=null;}
}
const pairPoints=value=>value.toFixed(2).replace(/0$/,'');
function jumpTechniquePoints(part){
  return ['small','medium','big'].filter(kind=>part[kind]>0)
    .map(kind=>pairLabels[kind]+' ＋'+pairPoints(part[kind])+'点').join('　');
}
const techniqueKinds=['small','medium','big'];
const sumPoints=values=>Math.round(values.reduce((a,b)=>a+b,0)*100)/100;
const riderTechniqueMax=sumPoints(techniqueKinds.map(kind=>PAIR_POINTS[kind]/2));
function riderScoreCard(parts,marks,role,name,categoryTotals,total){
  const table=$('rider-score-card').content.firstElementChild.cloneNode(true);
  table.dataset.rider=role;
  table.caption.querySelector('span').textContent=name;
  table.caption.querySelector('strong').textContent=pairPoints(total);
  table.caption.querySelector('small').textContent='/ '+riderTechniqueMax;
  function addRow(section,title,values,note=''){
    const row=section.insertRow();
    const label=document.createElement('th');
    label.scope='row';
    label.textContent=title;
    if(note){
      const flag=document.createElement('small');
      flag.textContent=note;label.append(flag);
    }
    row.append(label);
    for(const value of [...values,sumPoints(values)])row.insertCell().textContent=pairPoints(value);
    return row;
  }
  parts.forEach((part,i)=>{
    const hit=marks[i]?.[role];
    const note=hit?.fall ? (role==='partner'?'転倒・半点':'転倒') : !hit?'未着地':'';
    addRow(table.tBodies[0],(i+1)+'台目',techniqueKinds.map(k=>part[role][k]),note);
  });
  const totalRow=addRow(table.tFoot,'合計',categoryTotals);
  techniqueKinds.forEach((kind,i)=>{
    const cap=document.createElement('small');
    cap.textContent='/ '+PAIR_POINTS[kind]/2;
    totalRow.cells[i+1].append(cap);
  });
  return table;
}
function showTimingBreakdown(parts,total){
  const [first,second,final]=parts;
  const recorded=part=>Number.isFinite(part.gap) || part.timing>0;
  const best=Math.max(first.timing,second.timing);
  const picked=parts.slice(0,2).map(part=>recorded(part) && part.timing===best);
  const tied=picked[0] && picked[1];
  const bestLabel=tied ? '同点の1台分' : picked[0] ? '1台目' : picked[1] ? '2台目' : '1・2台目';
  set($('sync-max'),PAIR_POINTS.timing+'点満点');
  set($('sync-early-points'),bestLabel+' '+best+'点');
  set($('sync-final-points'),'3台目 '+final.timing+'点');
  set($('sync-total'),total+'点');
  $('sync-jumps').replaceChildren(...parts.map((part,i)=>{
    const item=$('sync-jump').content.firstElementChild.cloneNode(true);
    const isFinal=i===2;
    let status='加算なし';
    if(!recorded(part))status='記録なし';
    else if(isFinal)status='加算';
    else if(tied)status='同点';
    else if(picked[i])status='採用';
    item.classList.toggle('counted',recorded(part) && (isFinal || picked[i]));
    item.querySelector('strong').textContent=(i+1)+'台目';
    item.querySelector('.sync-verdict').textContent=status;
    item.querySelector('b').textContent=part.timing;
    item.querySelector('small').textContent='/ '+(isFinal?FINAL_TIMING_POINTS:PAIR_POINTS.timing-FINAL_TIMING_POINTS)+'点';
    item.querySelector('.sync-gap').textContent=Number.isFinite(part.gap)?'開始差 '+part.gap.toFixed(2)+'秒':'開始差 ―';
    return item;
  }));
}
function showPairResult(game){
  const {totals,parts}=game.contest;
  set($('pair-outcome'),game.timedOut?'演技時間終了':'滑走完了');
  set($('pair-roster'),'セハルネ ＋ '+view.companionName);
  set($('pair-total'),pairPoints(totals.total));
  const marks=tape.sections;
  const riders=[['player','セハルネ'],['partner',view.companionName]];
  set($('partner-tech-name'),view.companionName);
  set($('pair-tech-max'),'各'+riderTechniqueMax+'点満点');
  $('pair-breakdown').replaceChildren(...riders.map(([role,name])=>{
    const categoryTotals=techniqueKinds.map(kind=>sumPoints(parts.map(part=>part[role][kind])));
    const total=sumPoints(categoryTotals);
    set($(role+'-tech-total'),pairPoints(total));
    return riderScoreCard(parts,marks,role,name,categoryTotals,total);
  }));
  showTimingBreakdown(parts,totals.timing);
  $('finish-move-list').replaceChildren(...parts.map((part,i)=>{
    const group=document.createElement('section'),title=document.createElement('h4');
    title.textContent=(i+1)+'台目';group.append(title);
    for(const [role,name] of riders){
      const hit=marks[i]?.[role],line=document.createElement('p');
      const landing=hit?.fall?'転倒':hit?.balance?'踏ん張って着地':'着地';
      line.textContent=name+'　'+(hit?(hit.move||'ストレート')+'　'+landing:'未着地');
      group.append(line);
    }
    return group;
  }));
  $('finish-moves').open=false;
  elements.finish.scrollTop=0;
  set($('pair-finish-best'),game.timedOut?'制限時間内に確定した得点'
    :'自己ベスト '+pairPoints(Math.max(previousBest??0,totals.total))+' 点');
}

const spinLabel=halves=>halves*180+'°';
const flipLabel=(direction,inverts=1)=>(direction<0?'前':'後ろ')+(inverts>1?inverts+'回転':'回転');
const touchHints=Object.fromEntries(['pad','jump','tuck','grab','melon','trick'].map(key=>[key,$(key+'-hint')]));
const tuckAction=$('tuck-action');
function touchGrabHint(action,hand,air,trim){
  if(!air)return '空中で長押し';
  if(action.activeGrab && action.activeGrab!==hand)return '先に片手を放す';
  if(trim && (action.activeGrab===hand || action.grabReady))return hand===1?'板の後ろを上げる':'板の先を上げる';
  if(action.activeGrab===hand)return '離すと放す';
  return action.queuedGrab===hand?'そのまま長押し':'長押しでつかむ';
}
const boardPad=$('pad-hint').parentElement;
const boardPadDirections=['forward','back','left','right'].map(direction=>$('pad-'+direction));
function showBoardPad(forward,back,left,right,grounded,diagonalOnly){
  const axis=controls.vector();
  const show=(label,text,pressed)=>{
    set(label,text);
    label.toggleAttribute('data-engaged',Boolean(text && pressed));
  };
  const threshold=grounded ? .15 : .45;
  const verticalActive=!diagonalOnly || Math.abs(axis.x)>.26;
  show(boardPadDirections[0],forward,axis.z< -threshold && verticalActive);
  show(boardPadDirections[1],back,axis.z>threshold && verticalActive);
  show(boardPadDirections[2],left,axis.x<-.26);
  show(boardPadDirections[3],right,axis.x>.26);
}
function showPairTouchActions(game,down){
  const rider=game.player,action=rider.boardActions,spin=action.spin;
  const flight=spin.flight,turn=flight?.turn,held=controls.has('special');
  const remaining=(flight?.touch??game.time)-game.time;
  let pad='親指を滑らせて操作';
  let forward='加速',back='減速',left='左ターン',right='右ターン',diagonalOnly=false;
  let title='かがむ',tuck=held?'回転中は押し直す':'長押しで構える',extra=false;
  if(down){
    forward=back=left=right='';pad='起き上がるまで';tuck=pad;
  }else if(rider.air){
    forward=back=left=right='';
    pad=rider.vy>0?'踏み切り':'着地に備える';
    tuck=held?'離すとゆるむ':'長押しでかがむ';
    if(turn){
      const pitch=canExtendPitch(game,turn,remaining);
      const yaw=canExtendYaw(game,flight,turn,remaining);
      const along=spin.vertical===turn.pitchDirection;
      pad='回転中';
      if(flight.canCombineTurn){
        if(turn.axis==='pitch'){left='左回転';right='右回転';}
        else{forward='前回転';back='後ろ回転';}
      }
      if(pitch){
        if(turn.pitchDirection<0)forward='前を保つ';
        else back='後ろを保つ';
      }
      if(yaw && !turn.pitchDirection){
        if(turn.direction<0)left='左を保つ';
        else right='右を保つ';
      }
      if(pitch && (along || !yaw || spin.vertical)){
        title=turn.pitchDirection<0?'前回転＋1回':'後ろ回転＋1回';
        pad=(turn.pitchDirection<0?'前':'後ろ')+(along?'に倒したまま':'へ倒して保つ');
        tuck=along?(held?'離して押し直す':'押して追加'):(turn.pitchDirection<0?'前':'後ろ')+(held?'＋押し直す':'＋タップ');
        extra=true;
      }else if(yaw && !(turn.pitchDirection && spin.vertical)){
        title='横回転＋180°';tuck=held?'離して押し直す':'押して追加';extra=true;
        pad=pitch?(turn.pitchDirection<0?'前＋押し直しで縦追加':'後ろ＋押し直しで縦追加')
          :flight.canCombineTurn?'かがんで前後に倒す\n縦回転を重ねる'
          :!turn.pitchDirection?(turn.direction<0?'左':'右')+'＋かがむを長押し\n横回転をつなぐ':'';
      }else if(yaw){
        pad='前後を中央に戻す\n横回転を追加できる';
      }else if(flight.canCombineTurn){
        pad=turn.axis==='pitch'?'かがんで左右に倒す\n横回転を重ねる':'かがんで前後に倒す\n縦回転を重ねる';
      }
    }else if(action.trickAge>=.72 && (flight?.canCompound || flight?.canFlip || flight?.canHalf)){
      if(flight.canHalf){left='左回転';right='右回転';}
      if(flight.canFlip){forward='前回転';back='後ろ回転';}
      else if(flight.canCompound){forward='↖ 前＋横 ↗';back='↙ 後ろ＋横 ↘';diagonalOnly=true;}
      pad=flight.canCompound?'かがむ＋斜め\n縦と横を同時に回る':flight.canFlip?'かがむ＋前後で縦回転':'左右に倒して横回転';
      tuck='長押し＋パッド';
    }
  }
  const padName=down?'転倒から復帰中':rider.air?'スロープスタイル・空中の技を入力':'スロープスタイル・滑走方向と速度を操作';
  if(boardPad.getAttribute('aria-label')!==padName)boardPad.setAttribute('aria-label',padName);
  showBoardPad(forward,back,left,right,!rider.air,diagonalOnly);
  set(tuckAction,title);set(touchHints.tuck,tuck);set(touchHints.pad,pad);
  elements.special.toggleAttribute('data-extra-spin',extra);
  set(touchHints.jump,down?'起き上がるまで':rider.air?'次は着地後':'タップで踏切');
  const trim=rider.air && inGrabTrimWindow(rider,game.time) && Math.cos(spin.flip)>.10;
  set(touchHints.grab,touchGrabHint(action,1,rider.air,trim));
  set(touchHints.melon,touchGrabHint(action,2,rider.air,trim));
  set(touchHints.trick,action.activeGrab || action.queuedGrab?'グラブを放す':rider.air?'タップでひねる':'空中でタップ');
}

function showGame(){
  const finished=game.phase==='finished' || (!game.paired && game.contest?.player.time!=null);
  const finishShot=game.paired && game.contest.player.time!==null && game.contest.partner.time!==null && !finished;
  document.body.toggleAttribute('data-finish-shot',Boolean(finishShot));
  elements.status.hidden=!running || raceUi.counting || finished || finishShot;
  elements['next-end'].hidden=mode!=='petanque' || game.phase!=='end';
  elements.power.hidden=mode!=='petanque' || game.phase!=='aim';
  if(finished && elements.finish.hidden && broadcast)updateBroadcast();
  elements.finish.hidden=!finished;
  if(!running){
    if(game.contest){
      const crest=(game.paired?PAIR_RIDGES:SLOPESTYLE_RIDGES)[0].crest;
      const flow=ridgeDrift(crest,1,game.variant)-ridgeDrift(crest,0,game.variant);
      set($('start-wind'),(game.paired?(view.demoCompanion?'試遊の相棒 ':'相棒 ')+view.companionName+'　・　':'')+'最初の波　'+(flow>=0?'右':'左')+'へ'+(Math.abs(flow)>1.25?'強い風':'弱い風'));
    }
    return;
  }
  let stage, a='', b, valueA='', valueB, feedback, details;
  if(mode==='petanque'){
    stage='第'+game.end+'エンド　'+Math.min(8,game.turn+1)+' / 8投';
    a='青';b='赤';[valueA,valueB]=game.scores;
    const owner=turnOwner(game);
    feedback=game.phase==='aim'?'あなたの番　方向と高さを決めよう'
      :game.phase==='cpu'?(owner<2?'青の味方':'赤の相手')+'が投げます'
      :game.phase==='rolling'?'球が止まるまで見届けよう':game.message;
    elements.throw.disabled=game.phase!=='aim';
    elements.jump.disabled=game.phase!=='aim';
    if(game.phase==='aim'){
      elements.power.firstElementChild.style.transform='scaleX('+game.charge+')';
      elements.power.setAttribute('aria-label','投げる強さ '+Math.round(game.charge*100)+'%');
    }
    details='青 '+valueA+' 点　・　赤 '+valueB+' 点';
  } else if(mode==='trampoline'){
    const p=game.jumpers[game.active];
    stage=(game.active===0?'あなた':'相手CPU')+'の演技　'+Math.min(3,p.judged-(p.turnBase??0)+1)+' / 3';
    a='あなた';b='相手';valueA=game.jumpers[0].score;valueB=game.jumpers[1].score;
    feedback=p.airborne?'空中　'+(p.tuck>.6?'回転中':'体を開く'):p.ready?'雲が戻る　いま踏み切る！':game.message||'Jで踏み切ろう';
    elements.jump.disabled=game.active!==0 || game.phase!=='play';
    elements.special.disabled=elements.jump.disabled;
    details='あなた '+valueA+' 点　・　相手 '+valueB+' 点';
  } else {
    const p=game.player;
    b='速さ';valueB=Math.round(Math.hypot(p.vx,p.vz)*OPEN_SURF_METRES_PER_UNIT*3.6)+' km/h';
    const wind=layout==='halfpipe-wind';
    const rebound=layout==='halfpipe-rebound';
    const fork=layout==='halfpipe-fork';
    const slopeWind=layout==='slopestyle-wind';
    const slopeLines=layout==='slopestyle-lines'||slopeWind;
    const slopeRidges=layout==='slopestyle-ridges';
    const progress=SLOPESTYLE_START-p.z;
    const nextRidge=slopeRidges && (game.paired?PAIR_RIDGES:SLOPESTYLE_RIDGES).find(wave=>progress<wave.crest+15);
    const slopeLanding=slopeLines ? slopestyleLandingAt(p.x,p.z,game.time,slopeWind?game.variant:null) : '';
    const inFork=fork && valleyForkJoin(p.z)>.55;
    const inDeep=inFork && p.x-valleyForkCenter(p.z)<31 && p.x-valleyForkCenter(p.z)>-47;
    if (fork) stage=inDeep?'深い谷':'広い谷';
    else if (layout.startsWith('halfpipe')) stage=spec.name;
    else if (layout==='moguls') stage='雲のモーグル';
    else if (slopeRidges) stage='連続ジャンプ';
    else if (slopeLines) {
      stage=slopeLanding==='long'?'長い下り':slopeLanding==='short'?'短い下り'
        :p.x< -10?'大波':p.x>10?'三つの小波':'左は大波　右は三つの小波';
      if(slopeWind && progress<70){
        const now=slopestyleCrestX(game.time,game.variant);
        const later=slopestyleCrestX(game.time+.4,game.variant);
        stage=later>=now?'雲が右へ流れている':'雲が左へ流れている';
      }
    } else if (layout==='slopestyle') {
      stage=p.x< -10?'大波のルート':p.x>10?'連続する波のルート':'左は大波　右は三つの波';
    } else {
      const rightX=Math.cos(p.heading), rightZ=Math.sin(p.heading);
      const lookX=p.x+rightZ*27, lookZ=p.z-rightX*27, time=game.time+.72;
      const strength=openWaveStrength(lookX,lookZ,time,game.variant);
      const left=openWaveStrength(lookX-rightX*17,lookZ-rightZ*17,time,game.variant);
      const right=openWaveStrength(lookX+rightX*17,lookZ+rightZ*17,time,game.variant);
      stage=right>.73&&left<.25?'左は穏やか　右は強い波'
        :left>.73&&right<.25?'左は強い波　右は穏やか'
        :strength>.71?'前方は強いうねり':strength<.29?'前方は穏やかな波':'波の肩を探す';
    }
    feedback=game.parked?(layout==='halfpipe'?'Wで助走、Kでかがむ':'A・Dで向きを選び、Wで滑り出す')
      :p.air&&p.airtime>.10?(p.launchKind==='wave'?'波の勢いで浮いた':'次の斜面へ')
      :p.until>game.time?(p.boost>0&&p.speedAfter-p.speedBefore>.5?'斜面に着地して加速！':p.status)
      :layout==='halfpipe'?'谷を横切って反対の斜面へ'
      :layout==='moguls'?(p.crouch>.55?'かがんで衝撃を吸収':'A・Dでコブの間を縫う')
      :'下り斜面に板を合わせよう';
    if(slopeRidges){
      feedback=p.air&&p.airtime>.09?'板を進む向きにそろえて下りへ'
        :p.until>game.time&&(p.recovery>0||p.status==='板が横を向いて減速')?'下りを使って助走を取り直そう'
        :!nextRidge?'長い下りを滑り抜けよう'
        :p.until>game.time&&p.status==='斜面に着地！'?'着地の勢いで次の波へ'
        :Math.abs(p.x)<11?'正面の急坂へ　W＋Kで助走':(p.x<0?'左':'右')+'の肩へ　W＋Kで助走';
    }
    if(slopeLines && !game.parked){
      if(p.air && p.airtime>.08){
        feedback='進む向きに板をそろえて下りへ';
      } else if(p.until>game.time && (p.status==='板が横を向いて減速' || p.recovery>0)){
        feedback='板を下りに向け、W＋Kで勢いを取り直そう';
      } else if(progress>(slopeWind?252:190) && progress<(slopeWind?323:238) && p.x>12){
        feedback='二つ目の着地からAで向き直り、三つ目へ';
      } else if(slopeLanding){
        feedback='下りに沿って着地の勢いをつなごう';
      } else if(slopeWind && progress<99){
        const approachSeconds=Math.min(4,(113-progress)/Math.max(19,-p.vz));
        const time=game.time+approachSeconds;
        const shoulder=slopestyleCrestX(time,game.variant);
        const expectedSlope=slopestyleLongX(170,time+1.35,game.variant);
        feedback=Math.abs(expectedSlope-shoulder)>16
          ? '青い下りが大波から離れる　Dで右の三つの波へ'
          : '青い下りを狙える　Aで左の大波へ';
      } else if(!slopeWind && progress>56 && progress<122 && p.x< -12){
        feedback='正面は長い下り　肩の手前から左斜めは短い下り';
      } else if(progress<73){
        feedback='Aで大波へ　Dで小波へ';
      }
    }
    if (p.line && !game.parked) {
      if (p.line.linked) feedback='奥の肩を越えて着地！';
      else if (p.line.landing==='upper') feedback=p.air?'奥の下りに板を合わせよう':'高い斜面から、奥の肩へ';
      else if (p.line.landing==='near') feedback='手前に着地。谷へ戻って狙い直せる';
      else if (!p.air) feedback='手前の斜面か、奥の高い雲へ';
    }
    if (p.spin && !game.parked) {
      if (p.air && p.airtime>.08) {
        const turned=Math.abs(p.spin.angle-p.spin.start);
        const full=p.spin.fast;
        const target=Math.PI*(full?2:1);
        const turnKey=p.spin.direction<0?'A':p.spin.direction>0?'D':'A・D';
        feedback=turned>target-.46 && Math.abs(Math.sin(p.spin.angle))<.40
          ? '板が揃ったら'+turnKey+'を離す' : full?'Kを長押しして'+turnKey+'で1回転'
          :p.forkTakeoff?'深い谷の肩で浮いた　Kを押し直して1回転'
          :rebound && p.reboundTakeoff>3 && p.spin.lift>18?'雲の反発で浮いた　Kを押し直して1回転'
          :p.spin.lift>22?'半回転はA・D　1回転は空中でKを押し直す':'空中でA・D　半回転を狙う';
      } else if(fork && (p.touchdown || inFork)){
        const turned=Math.abs(p.spin.angle-p.spin.start);
        if(p.forkTakeoff && p.spin.clean && turned>Math.PI*1.73 && p.spin.until>game.time){
          feedback='深い谷から1回転、着地！';
        } else if(inDeep){
          feedback='谷の勢いで、左の肩へ駆け上がろう';
        } else if(Math.hypot(p.vx,p.vz)*OPEN_SURF_METRES_PER_UNIT*3.6<38){
          feedback='W＋Kで広い谷の下りを加速';
        } else {
          feedback='Aで斜めに入り、青く沈む深い谷へ';
        }
      } else if(rebound && p.touchdown && p.spin.wall){
        const age=game.time-p.touchdown.time;
        const turned=Math.abs(p.spin.angle-p.spin.start);
        const full=p.spin.clean && turned>Math.PI*1.73;
        if(full && p.reboundTakeoff>3 && p.spin.until>game.time) feedback='雲の反発から1回転、着地！';
        else if(age<1.2) feedback='Aで内側へ　Dを短く入れて雲のふくらみへ';
        else feedback='下りで勢いをつけて、次の斜面へ';
      } else if (p.spin.linked && p.spin.until>game.time) {
        feedback=wind && p.windTakeoff==='strong' && p.spin.message.startsWith('1回転')
          ? '大きな波から1回転、着地！' : p.spin.message;
      } else if (wind && p.spin.wall===1) {
        feedback=Math.sin(p.heading)>-.48?'Aで谷へ斜めに向く':'流れてくる雲の肩に先回り';
      } else if (p.spin.wall) {
        const across=Math.sin(p.heading)*p.spin.wall;
        feedback=p.spin.crossed?'W＋Kで反対側の肩へ'
          :across>-.47?(p.spin.wall>0?'A':'D')+'で反対側へ斜めに向く'
          :'A・Dを離し、W＋Kで谷を横切る';
      } else if (p.spin.until>game.time) feedback=p.spin.message;
    }
  }
  if(spec.boardActions){
    const rider=game.player, action=rider.boardActions, spin=action.spin;
    const flight=spin.flight, turn=flight?.turn;
    $('grab').disabled=!rider.air;
    $('melon').disabled=!rider.air;
    const down=isBoardDown(rider,game.time);
    if(game.paired)elements.jump.disabled=elements.special.disabled=down;
    $('trick').disabled=down || (game.paired ? !rider.air && game.parked : !action.trickReady);
    const touch=document.documentElement.dataset.controlDisplay==='touch';
    if(touch && game.paired)showPairTouchActions(game,down);
    const directionKeys=touch?'パッド左右':'A・D';
    const fullKey=touch?'かがむ':'K';
    const grabLabel=action.grab>.5?' ＋ グラブ':'';
    if(rider.air && turn){
      const flip=turn.pitchDirection ? flipLabel(turn.pitchDirection,turn.inverts) : '';
      const move=turn.axis==='pitch' ? flip : flip ? flip+' ＋ '+spinLabel(turn.turns) : spinLabel(turn.turns);
      const done=turn.age>=turn.duration && (!flip || turn.flipAge>=turn.flipDuration);
      const grabCue=action.queuedGrab ? '　グラブ待機' : action.grabReady ? (touch?'　右手か左手でグラブ':'　I・Oでグラブ') : '';
      const landingCue=game.paired && controls.has('special') ? fullKey+'を離して回転をゆるめる' : '板をそろえて着地へ';
      feedback=done ? move+'　'+landingCue : move+grabLabel;
      if(!done && game.paired){
        const twistCue=Math.abs(action.twist)>.30?' ＋ シフティ':'';
        if(touch){
          feedback+=twistCue;
          if(action.queuedGrab)feedback+='　グラブ待機';
        }else if(flight.canCombineTurn && !action.activeGrab && !action.queuedGrab){
          feedback+=turn.axis==='pitch'?'　Kを押したままA・Dで横回転を追加':'　Kを押したままW・Sで縦回転を追加';
        }else if(twistCue)feedback+=twistCue;
        else if(!grabLabel && grabCue)feedback+=grabCue;
        else if(flight.canAddPitch && (turn.axis==='pitch' || Math.sign(input().z)===turn.pitchDirection)){
          feedback+='　前後を入れたまま'+fullKey+'を押し直すと2回転';
        }else if(flight.canAddTurn)feedback+='　'+fullKey+'を押し直して横＋180°';
      }
      const landingIn=flight.touch-game.time;
      if(game.paired && flip && rider.vy<0 && landingIn<.95 && landingIn>.31 && Math.cos(spin.flip)>.10){
        feedback=move+'　'+(touch?'左手で板の先、右手で後ろを上げる':'Oで板の先、Iで後ろを上げる');
      }
    } else if(!rider.air && game.time-spin.landedAt<1.5 && (game.paired ? !isBoardDown(rider,game.time) : !rider.recovery)){
      const move=[spin.landedFlip?flipLabel(spin.landedFlip,spin.landedInverts):'',spin.landedTurns?spinLabel(spin.landedTurns):''].filter(Boolean).join(' ＋ ');
      feedback=move+'で着地！　勢いを次の波へ';
    } else if(Math.abs(action.twist)>.28)feedback='シフティ'+grabLabel;
    else if(flight?.canCompound)feedback=touch ? 'かがむ＋パッド斜めで複合回転'
      : 'K＋A・Dで回転　W・Sを続けて入れると前後回転を追加';
    else if(flight?.canFlip)feedback=touch ? 'かがむ＋パッド上下で前後回転'
      : 'K＋Wで前回転　K＋Sで後ろ回転';
    else if(flight?.canBig)feedback=fullKey+' ＋ '+directionKeys+' で横540°';
    else if(flight?.canFull)feedback=flight.full
      ? fullKey+'を押したまま'+directionKeys+'で1回転'
      : directionKeys+'で半回転　'+fullKey+'を押し直すと1回転';
    else if(flight?.canHalf)feedback=directionKeys+'で半回転'+grabLabel;
    else if(action.grab>.5)feedback=action.grabSide<0?'左手グラブ':'右手グラブ';
    if(guideLeftToFront){
      const progress=SLOPESTYLE_START-rider.z;
      const first=SLOPESTYLE_RIDGES[0].crest, second=SLOPESTYLE_RIDGES[1].crest;
      if(progress<second+158)stage=progress<first+32?'最初の波・左の肩':'二つ目の波・正面';
      if(!rider.air && !rider.recovery && progress<second-12){
        if(progress<first+10){
          feedback=rider.x> -19 ? (touch?'パッドで最初の波の左の肩へ':'W＋Kで助走し、Aで左の肩へ')
            : '左の肩へ向けて、坂をまっすぐ上る';
        } else {
          feedback=rider.x< -8 ? (touch?'下りで右へ向け、次の波の正面へ':'下りでDを使い、次の波の正面へ')
            : rider.x>8 ? (touch?'左へ向けて坂の中央へ戻る':'Aで坂の中央へ戻る')
            : (touch?'坂の正面に板をそろえて助走':'坂の正面に板をそろえて、W＋Kで助走');
        }
      } else if(rider.air && !turn && flight?.canHalf && progress<first+47){
        feedback=touch?'パッドを左に倒して半回転':'Aで半回転し、下り斜面へ';
      }
    }
  }
  if(game.contest){
    const {player:run,rival}=game.contest, p=game.player;
    const progress=SLOPESTYLE_START-p.z;
    const drift=ridgeDrift(progress,game.time,game.variant);
    const flow=ridgeDrift(progress,game.time+1,game.variant)-drift;
    const lateral=(p.x-drift)/game.ridgeWidth;
    const wind=(flow>=0?'右':'左')+'へ'+(Math.abs(flow)>1.25?'強い風':'弱い風');
    const finish=game.paired?pairRidgeFinish:ridgeFinish;
    stage='第'+(run.section+1)+'区間 / '+run.sections.length+'　'+wind;
    a='技';valueA=run.tech.toFixed(1)+'/70';b='経過';valueB=(run.time??game.time).toFixed(1)+'秒';
    raceUi.update(run,game.time);
    if(!p.air)feedback=(progress>finish-140?'市松のゴールへ':lateral>35?'右の小波をつなぐ':'中央は大波　右は小波');
    if(game.paired){
      const pair=game.contest, totals=pair.totals;
      a='二人の得点';valueA=pairPoints(totals.total);
      b=pairLabels.timing;valueB=totals.timing.toFixed(1)+'/35';
      $('pair-limit').hidden=game.time<PAIR_PERFORMANCE_LIMIT-15 || finished || (run.time!==null && pair.partner.time!==null);
      set($('pair-limit'),game.timedOut?'演技時間終了':'演技終了まで '+Math.max(0,Math.ceil(PAIR_PERFORMANCE_LIMIT-game.time))+'秒');
      if(!p.air && progress<finish-140){
        feedback=lateral>35?'中央のジャンプ台へ向かおう'
          :progress<PAIR_RIDGES[0].crest-20?'正面のジャンプ台へ助走をつけよう':'着地の勢いで、次のジャンプ台へ';
      }
      if(game.parked)feedback=document.documentElement.dataset.controlDisplay==='touch'
        ? '左手で「加速」へ滑らせてスタート' : 'Wで滑り出す';
      if(!p.air && progress>=FINAL_PAIR_CREST-183 && progress<FINAL_PAIR_CREST+14){
        feedback=lateral>35?'最後の大波は中央へ。相棒を追おう':'最後の大波。相棒が腰を落とす動きに注目';
      }
      if(!p.air && p.touchdown?.balance && game.time-p.touchdown.time<.84)feedback='踏ん張って着地！';
      if(isBoardDown(p,game.time)){
        const fall=p.boardActions.fall;
        feedback=fall.riseAt!=null ? '板を引き寄せて起き上がる'
          : fall.edge ? 'エッジが引っかかって転倒' : '着地でバランスを崩して転倒';
      }
      if(run.time!==null && !finished)feedback=pair.partner.time===null?'ゴール！ 相棒の到着を待っています':'ゴール！';
      const cue=$('pair-cue'), match=pair.lastMatch, move=pair.lastPlayerMove;
      const matched=match && match.score>0 && game.time-match.time<2.6;
      const landed=move && game.time-move.time<1.65;
      cue.hidden=!matched&&!landed;
      const failed=landed && Boolean(move.fall);
      cue.toggleAttribute('data-failed',Boolean(failed));
      if(failed){
        const trick=move.move || (move.fall.flip ? flipLabel(move.fall.flip,1) : '');
        set(cue.firstElementChild,trick?'着地失敗　'+trick:'着地失敗');
        const points=jumpTechniquePoints(pair.parts[move.feature.section].player);
        set(cue.lastElementChild,points ? points+(move.halfPoints?'（大技は半分）':'') : '体勢を立て直そう');
      }else if(matched){
        set(cue.firstElementChild,'二人の回転の開始差');
        const gap=Math.abs(match.gap);
        const points=landed && move.feature.section===match.section ? jumpTechniquePoints(pair.parts[match.section].player) : '';
        set(cue.lastElementChild,(gap<.005?'同時':gap.toFixed(2)+'秒差')+
          (match.gain?'　タイミング ＋'+match.gain.toFixed(1)+'点':'')+(points?'　'+points:''));
      }else if(landed){
        set(cue.firstElementChild,pairLabels[move.kind]+'　'+(move.move || '二方向の回転'));
        const points=jumpTechniquePoints(pair.parts[move.feature.section].player);
        const {height,grip}=move.compound;
        const measured='高さ '+height.toFixed(1)+' m　グラブ '+grip.toFixed(2)+' 秒';
        const ownTotal=pair.parts.reduce((sum,part)=>sum+part.player[move.kind],0);
        const credit=points || (ownTotal>=PAIR_POINTS[move.kind]/2-1e-8 ? 'セハルネの'+pairLabels[move.kind]+'は満点' : '今回の加点 0.0点');
        const reason='前後と横の回転をもう少し続けよう';
        set(cue.lastElementChild,move.kind==='big' ? measured+'　'+credit
          : move.mixedAxes ? credit+'　'+reason : move.linked ? credit+'　連続で着地！' : credit);
      }
    }
    if(run.time===null && progress>=finish && Math.abs(p.x)>RIDGE_FINISH_HALF_WIDTH*game.ridgeWidth)feedback='市松のゴールへ戻ろう';
    if(game.paired){
      if(finished || (run.time!==null && game.contest.partner.time!==null))recordFinish(game);
      if(finished && lastKind!==game.phase){
        showPairResult(game);
        replay?.enable();
      }
    }else if(!game.paired && run.time!==null){
      recordFinish(game);
      set(document.querySelector('.goal-call'),'ゴール！');
      const rank=rival.time===null?'ライバル滑走中':run.total>rival.total?'あなたの勝ち':run.total===rival.total?'同点':'ライバルの勝ち';
      set(elements.result,'総合 '+run.total.toFixed(1)+' 点');
      const sections=run.sections.map(s=>s.points.toFixed(1)).join(' ／ ');
      details=run.time.toFixed(2)+'秒　技 '+run.tech.toFixed(1)+' / 70 ＋ タイム '+run.timePoints.toFixed(1)+' / 30'
        +'\n区間 '+sections+'　構成 '+Math.min(10,run.variety.size*2)+'/10'
        +'\n'+rank+(rival.time===null?'':'　相手 '+rival.total.toFixed(1)+'点')
        +'\n自己ベスト '+Math.max(previousBest??0,run.total).toFixed(1)+'点';
      set($('finish-place'),rank+(rival.time===null?'':'　相手 '+rival.total.toFixed(1)+'点'));
      set($('finish-tech'),run.tech.toFixed(1));
      set($('finish-speed'),run.timePoints.toFixed(1));
      set($('section-scores'),'区間点　'+sections+'　／　構成 '+Math.min(10,run.variety.size*2)+'/10');
      set($('finish-best'),run.time.toFixed(2)+'秒　・　自己ベスト '+Math.max(previousBest??0,run.total).toFixed(1)+'点');
      set(elements['result-details'],details);
    }
  }
  set(elements.stage,stage);
  set(elements['label-a'],a);
  set(elements['label-b'],b);
  set(elements['score-a'],String(valueA));
  set(elements['score-b'],String(valueB));
  set(elements.feedback,feedback);
  if(game.phase==='finished' && !game.contest){
    set(elements.result,valueA>valueB?'勝利！':valueA===valueB?'引き分け':'相手の勝利');
    set(elements['result-details'],details);
  }
  if(lastKind!==game.phase){
    document.body.dataset.phase=game.phase;
    lastKind=game.phase;
  }
}

function frame(now){
  requestAnimationFrame(frame);
  const elapsed=Math.min(.13,(now-lastFrame)/1000);
  lastFrame=now;
  if(broadcast)updateBroadcast();
  if(lessonDialog.open || broadcastPanelOpen || replay?.draw(now) || paused||document.hidden)return;
  if(running && game.phase!=='finished'){
    const wasCounting=raceUi.counting;
    const slidingTime=raceUi.advanceStart(elapsed);
    if(wasCounting && !raceUi.counting){
      spec.begin?.(game);
      if(game.paired)tape.reset(game);
    }
    bank+=slidingTime;
    while(bank>=stepSize){
      if(fCancel){
        game.holding=false;
        game.charge=0;
        fCancel=false;
      }
      const control=input(), record=game.paired && game.phase==='play';
      if(record){
        // Store the measured contact with this input. Replays use the same
        // fixed-step result even when the camera or playback rate changes.
        spec.step(game,control,stepSize,state=>(control.pairBodyTouch=view.pairBodiesTouch(state)),view.pairBodiesTouch);
      }else spec.step(game,control,stepSize);
      if(record){
        if(control.push)daily?.start(game);
        tape.record(game,control);
      }
      jumpPressed=throwPressed=tuckPressed=false;
      trickDirection=0;
      bank-=stepSize;
    }
  }
  showGame();
  view.draw(game,elapsed);
  const beat=game.contest?.contactBeat;
  if(beat!=null && beat!==lastContact){
    landingSound?.contact();
    lastContact=beat;
  }
  if (landingSound && game.player.touchdown!==lastTouchdown) {
    lastTouchdown=game.player.touchdown;
    if (lastTouchdown) landingSound.play(lastTouchdown.strength);
  }
}
view.resize();
document.body.dataset.courseReady='';
if(spec.paired && ['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
  const requested=new URLSearchParams(location.search).get('lesson');
  const button=Array.from(pairGuide.querySelectorAll('button[data-lesson]')).find(b=>b.dataset.lesson===requested);
  if(button){
    for(let el=button.parentElement;el!==pairGuide;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;
    openLesson(button);
  }
}
$('load').hidden=true;
if(compareOnOpen){
  view.draw(game,0);
  elements.intro.hidden=true;
  document.title=comparisonName+'｜イマソラーズウォーク';
  openRest();
}
requestAnimationFrame(frame);

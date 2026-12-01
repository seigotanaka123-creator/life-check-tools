import * as T from '../assets/three.module.min.js';
import { bindRaceActions } from '../assets/imasora-race-controls.mjs';
import { createHuntSound } from '../assets/imasora-sliding-tag-hunt-audio.mjs';
import { createJumpIntent } from '../assets/imasora-construction-locomotion.mjs?v=121d1';
import { STEP } from './ridge-terrain-3d.mjs?v=121pd';
import { createRidgeScene } from './ridge-scene-3d.mjs?v=121ps';
import { EASY_MOUTH_END, STRATA_FIELD, STRATA_LEVELS, chooseBoard, clueNeighbors, countDrops, createStrataTrial, tickStrata, toggleMark, volumeSurvey } from './strata-puzzle.mjs?v=121pt';
import { clueArtwork, comparisonNearby, strataScenery } from './strata-scene.mjs?v=121pu';
import { comparisonInks } from './strata-comparison.mjs?v=121pu';
import { depthColor, FIELD } from './strata-excavation.mjs?v=121pt';
import { createDrillAudio } from './strata-drill-audio.mjs?v=121ps';

const query = new URLSearchParams(location.search);
const requestedReplay = query.get('trial') === 'replay';
const token = query.get('session');
const localReplay = window.parent === window && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
  && query.get('preview') === 'replay';

function authorizeReplay() {
  if (!token || window.parent === window || !document.referrer) return false;
  const parentUrl = new URL(document.referrer);
  if (parentUrl.origin !== location.origin || !parentUrl.pathname.endsWith('/imasora-world-3d-dev.html')) return false;
  return new Promise(resolve => {
    const done = allowed => {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      resolve(allowed);
    };
    const receive = event => {
      if (event.source === window.parent && event.origin === location.origin
        && event.data?.type === 'amane-escape-start' && event.data.session === token) done(true);
    };
    const timer = setTimeout(() => done(false), 4500);
    window.addEventListener('message', receive);
    tellWorld('amane-escape-request');
  });
}
function tellWorld(type, completed = false) {
  window.parent.postMessage({ type, session: token, completed }, location.origin);
}
const attached = requestedReplay && await authorizeReplay();
if (requestedReplay && !attached) throw new Error('strata-locked');
const replay = attached || localReplay;
const get = id => document.getElementById(id);
const canvas = get('ridge'), status = get('status'), result = get('result'), guide = get('guide');
const difficulty = get('difficulty');
const progress = get('progress'), tally = get('tally'), drill = get('dig'), mark = get('mark');
const exitNote = get('exit-note');
const cluePreview = get('read-clue'), cluePreviewCanvas = get('read-symbol');
const cluePreviewContext = cluePreviewCanvas.getContext('2d');
const readScopes = get('read-scopes');
const notebook=get('clue-notebook'), notebookButton=get('clue-log'), notebookEntries=get('clue-log-entries');
const { faces: volumeFaces } = STRATA_LEVELS.easy.excavation;
function createScopeView(panel) {
  const slices = panel.lastElementChild, cells = new Map();
  const depths=[...new Set(volumeFaces.map(face=>face.x))].sort((a,b)=>a-b);
  const heights=[...new Set(volumeFaces.map(face=>face.y))].sort((a,b)=>b-a);
  const columns=[...new Set(volumeFaces.map(face=>face.z))].sort((a,b)=>a-b);
  const sections=depths.map(x=>{
    const section=document.createElement('section');
    const label=document.createElement('span'), grid=document.createElement('div');
    section.dataset.depth=String((x-FIELD.face)/2+1);
    section.style.setProperty('--depth-color',depthColor(x));
    label.textContent=section.dataset.depth;
    section.append(label,grid);
    slices.append(section);
    for(const y of heights)for(const z of columns){
      const tile=volumeFaces.find(face=>face.x===x&&face.y===y&&face.z===z);
      const cell=document.createElement('i');
      if(tile){
        cell.dataset.tile=String(tile.id);
        cells.set(tile.id,cell);
      }
      grid.append(cell);
    }
    return {x,section};
  });
  return {panel, title:panel.firstElementChild, count:panel.querySelector('b'), sections,cells};
}
const scopeViews=['previous-scope','current-scope'].map(id=>createScopeView(get(id)));
const notebookViews=['log-scope-a','log-scope-b'].map(id=>createScopeView(get(id)));
let currentScope = null, previousScope = null, scopeStamp = '';
const surveyed=new Map();
let notebookSelection=[];
let notebookPinned=false;
let drawnDrops = -1;
const jumpButton = document.querySelector('[data-action="jump"]');
const cameraButton = get('camera');
const views = [{ text: '標準', pitch: .36 }, { text: '近く', pitch: .24 }, { text: '上から', pitch: .95 }];
const camera = { yaw: 0, pitch: views[0].pitch, preset: 0, lookAhead: 2.25 };
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.55));
const stage = createRidgeScene(renderer, { mineCamera: camera, decorate: strataScenery, field: STRATA_FIELD, drillFeedback:true });
const sound = createHuntSound({ enabled: true, volume: .3 });
const drillSound=createDrillAudio(()=>sound.context);
let soundOn = true;

const freshSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const seedText = query.get('seed');
const seed = /^\d+$/.test(seedText ?? '') ? Number(seedText) : null;
let level = replay ? 'easy' : 'story', hasStarted = !replay;
let board = chooseBoard(null,-1,level), s = createStrataTrial(board,level);
let last = performance.now(), lag = 0, lastCut = 0, resultShown = false, exitAnnounced = false;
const jump = createJumpIntent();
let previousJump = false, markRequested = false, cameraDrag = null;
let cameraLane = 0;
const actionButtons = [...document.querySelectorAll('.control-dock [data-action]')];
const actions = {
  KeyW: 'forward', KeyA: 'left', KeyS: 'back', KeyD: 'right',
  ArrowLeft: 'left', ArrowRight: 'right',
  Space: 'jump', KeyJ: 'jump', KeyE: 'jump', KeyB: 'jump', KeyK: 'dash',
  KeyL: 'dig', KeyF: 'mark', KeyQ: 'read',
};
const paused = () => document.hidden || guide.open || notebook.open || result.open || difficulty.open || Boolean(s.puzzle.outcome);
const controls = bindRaceActions({ root: document.querySelector('.control-dock'), canvas,
  bindings: actions, paused, pause: clearInput });

function finishCameraDrag() {
  if (!cameraDrag) return;
  const { id } = cameraDrag;
  cameraDrag = null;
  if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}
function clearInput() {
  controls.clear();
  drillSound.stop();
  jump.reset();
  previousJump = markRequested = false;
  finishCameraDrag();
  lag = 0;
  last = performance.now();
}
function focusGame() { canvas.focus({ preventScroll: true }); }
function rotateView() {
  camera.preset = (camera.preset + 1) % views.length;
  camera.pitch = views[camera.preset].pitch;
  cameraButton.firstChild.nodeValue = `視点・${views[camera.preset].text} `;
  focusGame();
}

canvas.addEventListener('pointerdown', event => {
  if (paused() || event.button !== 0 || cameraDrag) return;
  canvas.setPointerCapture(event.pointerId);
  cameraDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  focusGame();
});
canvas.addEventListener('pointermove', event => {
  if (event.pointerId !== cameraDrag?.id) return;
  camera.yaw += (event.clientX - cameraDrag.x) * .006;
  camera.pitch = T.MathUtils.clamp(camera.pitch + (event.clientY - cameraDrag.y) * .004, .2, 1.12);
  cameraDrag.x = event.clientX;
  cameraDrag.y = event.clientY;
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(type, event => {
    if (event.pointerId === cameraDrag?.id) finishCameraDrag();
  });
}

function activateSound() { if (soundOn) sound.activate(); }
get('sound').onclick = () => {
  soundOn = !soundOn;
  sound.setEnabled(soundOn);
  if(!soundOn)drillSound.stop();
  get('sound').textContent = soundOn ? '音あり' : '音なし';
  get('sound').setAttribute('aria-pressed', String(soundOn));
  activateSound();
  focusGame();
};
cameraButton.onclick = rotateView;
get('help').onclick = () => {
  clearInput();
  guide.showModal();
};
guide.addEventListener('close', focusGame);
notebook.addEventListener('close', focusGame);
notebook.addEventListener('click',event=>{
  if(event.target!==notebook)return;
  const {left,right,top,bottom}=notebook.getBoundingClientRect();
  if(event.clientX<left || event.clientX>right || event.clientY<top || event.clientY>bottom)notebook.close();
});
notebookButton.onclick=()=>{
  if(!surveyed.size || paused())return;
  clearInput();
  notebookEntries.replaceChildren();
  if(!notebookPinned){
    notebookSelection=[previousScope,currentScope].filter(id=>surveyed.has(id));
    if(!notebookSelection.length)notebookSelection=[...surveyed.keys()].slice(-2);
  }
  for(const [id,number] of surveyed){
    const button=document.createElement('button');
    button.type='button';
    button.dataset.clueId=String(id);
    const drops=countDrops(s,id);
    button.textContent=`${number} · ${drops ? `水滴${drops}` : '白い輪'}`;
    button.setAttribute('aria-label',`手掛かり ${number}、${drops ? `水滴 ${drops}つ` : '白い輪'}`);
    button.onclick=()=>{
      notebookPinned=true;
      if(notebookSelection.includes(id))notebookSelection=notebookSelection.filter(other=>other!==id);
      else notebookSelection=[...notebookSelection.slice(-1),id];
      reflectNotebook();
    };
    notebookEntries.append(button);
  }
  reflectNotebook();
  notebook.showModal();
};

function restart(newLayout, selectedLevel = level) {
  if (newLayout || selectedLevel !== level) {
    board = chooseBoard(!hasStarted && seed !== null ? seed : freshSeed(),
      hasStarted && level === selectedLevel ? board : -1, selectedLevel);
  }
  level = selectedLevel;
  hasStarted = true;
  s = createStrataTrial(board,level);
  currentScope = previousScope = null;
  surveyed.clear();
  notebookSelection=[];
  notebookPinned=false;
  scopeStamp = '';
  lastCut = 0;
  resultShown = exitAnnounced = false;
  camera.yaw = 0;
  cameraLane = 0;
  camera.pitch = views[0].pitch;
  camera.preset = 0;
  cameraButton.firstChild.nodeValue = '視点 ';
  clearInput();
  stage.reset();
  if (result.open) result.close();
  if (difficulty.open) difficulty.close();
  focusGame();
}
function resultMenu() {
  const final = s.puzzle.outcome;
  clearInput();
  get('result-title').textContent = final?.type === 'win' ? '脱出成功！'
    : final?.type === 'loss' ? '天井が崩れた' : 'この発掘をやり直す？';
  get('result-detail').textContent = final?.type === 'win'
    ? `安全な土を${s.puzzle.digs}か所掘り、奥の土壁を開いて地上へ出ました。`
    : final?.type === 'loss' ? '危険な土を掘った場所の上で、天井が抜けました。'
    : 'やり直すと、掘った跡と付けた印が最初に戻ります。';
  get('resume').hidden = Boolean(final);
  result.showModal();
}
get('resume').onclick = () => { result.close(); focusGame(); };
get('same').onclick = () => restart(false);
get('new').onclick = () => restart(true);
get('restart').onclick = resultMenu;
get('new').hidden = get('change-difficulty').hidden = !replay;
function chooseDifficulty() {
  clearInput();
  if (result.open) result.close();
  get('difficulty-back').hidden = !hasStarted;
  difficulty.showModal();
}
const levelButtons = [...difficulty.querySelectorAll('[data-level]')];
levelButtons.forEach(button => button.onclick = () => restart(true, button.dataset.level));
get('change-difficulty').onclick = chooseDifficulty;
get('difficulty-back').onclick = () => {
  difficulty.close();
  if (s.puzzle.outcome) resultMenu();
  else focusGame();
};
for (const id of ['leave-strata','difficulty-leave','result-leave']) {
  const button = get(id);
  button.hidden = !attached;
  button.onclick = () => tellWorld('amane-strata-return', s.puzzle.outcome?.type === 'win');
}
for (const modal of [result, guide, difficulty, notebook]) modal.addEventListener('cancel', event => event.preventDefault());

function syncJump() {
  if (controls.has('jump')) jump.press();
  else jump.release();
}
for (const type of ['pointerdown','pointerup','pointercancel','lostpointercapture']) {
  jumpButton.addEventListener(type, syncJump);
}
mark.addEventListener('pointerdown', () => { if (!paused()) markRequested = true; });
window.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  activateSound();
  if (!event.repeat && difficulty.open && /^Digit[1-3]$/.test(event.code)) {
    event.preventDefault();
    levelButtons[Number(event.code.at(-1)) - 1].click();
    return;
  }
  if (event.repeat || paused()) return;
  if (actions[event.code] === 'jump') syncJump();
  else if (event.code === 'KeyF') markRequested = true;
  else if (event.code === 'KeyT') { event.preventDefault(); rotateView(); }
  else if (event.code === 'KeyR') { event.preventDefault(); resultMenu(); }
}, true);
window.addEventListener('keyup', event => { if (actions[event.code] === 'jump') syncJump(); }, true);
document.addEventListener('pointerdown', activateSound, true);

function readControls() {
  const axis = controls.vector(), sin = Math.sin(camera.yaw), cos = Math.cos(camera.yaw);
  const forward = T.MathUtils.clamp(-axis.z + Number(controls.has('forward')) - Number(controls.has('back')), -1, 1);
  const side = T.MathUtils.clamp(axis.x + Number(controls.has('right')) - Number(controls.has('left')), -1, 1);
  return {
    x: forward * cos - side * sin, z: forward * sin + side * cos,
    dig: controls.has('dig'), dash: controls.has('dash'), read: controls.has('read'),
  };
}

function renderScope({panel,title,count,sections,cells}, clue, heading, puzzle, comparisonInk){
  panel.hidden=clue===null;
  if (comparisonInk) {
    panel.dataset.comparison = comparisonInk.letter;
    panel.style.setProperty('--comparison-ink', comparisonInk.ink);
  } else {
    delete panel.dataset.comparison;
    panel.style.removeProperty('--comparison-ink');
  }
  if(clue===null)return;
  const drops=countDrops(s,clue), covered=new Set(clueNeighbors(s,clue));
  const source=puzzle.tiles[clue].comparisonSource??clue;
  const name=`手掛かり ${surveyed.get(source)}`;
  title.textContent=comparisonInk ? `${comparisonInk.letter} · ${heading}`
    : heading ? `${heading} · ${name}` : name;
  count.textContent=drops?`水滴 ${drops}つ`:'白い輪';
  for(const {x,section} of sections) section.hidden=!volumeFaces.some(face=>face.x===x&&covered.has(face.id));
  for(const face of volumeFaces){
    const inRange=covered.has(face.id);
    const cell=cells.get(face.id);
    cell.toggleAttribute('data-covered',inRange);
    cell.toggleAttribute('data-excavated',inRange && puzzle.open.has(face.id));
    cell.toggleAttribute('data-marked',puzzle.marked.has(face.id));
    cell.toggleAttribute('data-source',face.id===source);
    cell.textContent = comparisonInk && inRange && !puzzle.open.has(face.id) ? comparisonInk.letter : '';
  }
  const legend = comparisonInk ? `${comparisonInk.letter}の土がこの投影の範囲、斜線は掘った跡` : '枠と同じ色が範囲、斜線は掘った跡';
  panel.setAttribute('aria-label',`${title.textContent}、${count.textContent}。入口からの奥行き順。${legend}`);
}

function reflectNotebook(){
  for(const button of notebookEntries.children){
    button.setAttribute('aria-pressed',String(notebookSelection.includes(Number(button.dataset.clueId))));
  }
  notebookViews.forEach((scope,i)=>renderScope(scope,notebookSelection[i]??null,'',s.puzzle));
}

function reflectScopes(puzzle, openingReading, comparing) {
  if(level==='easy' && puzzle.digs>0 && !puzzle.outcome){
    for(const id of volumeSurvey(s).keys()){
      if(puzzle.tiles[id].comparisonSource!==undefined)continue;
      if(!surveyed.has(id))surveyed.set(id,surveyed.size+1);
    }
  }
  notebookButton.hidden=level!=='easy' || !surveyed.size || Boolean(puzzle.outcome);
  const id=puzzle.read;
  const tile=puzzle.tiles[id];
  const fieldClue=comparing || tile && (tile.probe || tile.fieldCell!==undefined);
  readScopes.hidden=!fieldClue;
  cluePreview.toggleAttribute('data-field',!!fieldClue);
  cluePreviewCanvas.hidden=!!fieldClue;
  if(!fieldClue)return;
  if(puzzle.comparison){
    const [small,wide]=puzzle.comparison;
    const stamp=[small.id,wide.id,id,puzzle.digs,...puzzle.marked].join(',');
    if(stamp===scopeStamp)return;
    scopeStamp=stamp;
    renderScope(scopeViews[0],small.id,'狭い範囲',puzzle,comparisonInks[0]);
    renderScope(scopeViews[1],wide.id,'広い範囲',puzzle,comparisonInks[1]);
    scopeViews.forEach(({panel},index)=>panel.toggleAttribute('data-inspecting',puzzle.comparison[index].id===id));
    return;
  }
  scopeViews.forEach(({panel})=>panel.removeAttribute('data-inspecting'));
  if(id!==currentScope){
    previousScope=currentScope;
    currentScope=id;
  }
  const stamp=[previousScope,currentScope,puzzle.digs,...puzzle.marked].join(',');
  if(stamp===scopeStamp)return;
  scopeStamp=stamp;
  renderScope(scopeViews[0],previousScope,'直前',puzzle);
  renderScope(scopeViews[1],currentScope,openingReading?'入口':'いま',puzzle);
}

function reflectState() {
  const { puzzle, player } = s;
  const hazardTotal = String(puzzle.danger.size);
  if (get('hazard-total').textContent !== hazardTotal) get('hazard-total').textContent = hazardTotal;
  const aimed = puzzle.aim, marked = aimed && puzzle.marked.has(aimed.id);
  const usable = Boolean(aimed && !marked && !puzzle.outcome && !puzzle.waitForDigRelease);
  const modeText = `アマネ星・${hasStarted ? STRATA_LEVELS[level].title : localReplay ? 'クリア後の試遊' : '下流の岩穴'}`;
  if (get('strata-mode').textContent !== modeText) get('strata-mode').textContent = modeText;
  const comparing = !puzzle.outcome && comparisonNearby(s);
  cluePreview.hidden = puzzle.read === null && !comparing;
  const openingReading=level==='easy' && puzzle.digs===1 && puzzle.tiles[puzzle.read]?.entryClue && countDrops(s,puzzle.read)===0;
  reflectScopes(puzzle,openingReading,comparing);
  if (puzzle.read !== null) {
    const drops = countDrops(s, puzzle.read);
    if (drawnDrops !== drops) {
      cluePreviewContext.clearRect(0, 0, 128, 128);
      cluePreviewContext.drawImage(clueArtwork(drops), 0, 0);
      cluePreviewCanvas.setAttribute('aria-label', drops ? `水滴 ${drops}つ` : '白い輪');
      drawnDrops = drops;
    }
  }
  if (progress.max !== puzzle.goal) progress.max = puzzle.goal;
  if (progress.value !== puzzle.digs) progress.value = puzzle.digs;
  const amount = `${puzzle.digs} / ${puzzle.goal}`;
  if (tally.textContent !== amount) tally.textContent = amount;
  const exitOpen = puzzle.exitOpen;
  const guideExit = level === 'easy'
    ? '手掛かりで安全と分かった土を掘り、その穴から奥へ入りましょう。Qで現地の枠と断面図を照合できます。手掛かり帳で、これまでに投影された範囲を見比べられます。'
    : `安全な土${puzzle.goal}か所をすべて掘ったら、曲がり角の先にある土壁を掘り、坂道を上って地上へ出ましょう。`;
  if (get('guide-exit').textContent !== guideExit) get('guide-exit').textContent = guideExit;
  const remaining = puzzle.goal - puzzle.digs;
  const note = exitOpen ? '光の差す坂道から地上へ'
    : remaining > 0 ? `安全な土があと ${remaining} か所`
    : '曲がり角の先にある土壁を掘る';
  if (exitNote.textContent !== note) exitNote.textContent = note;
  exitNote.dataset.open = String(exitOpen);
  drill.setAttribute('aria-disabled', String(!usable));
  mark.setAttribute('aria-disabled', String(!aimed || Boolean(aimed.exitSoil) || Boolean(puzzle.outcome)));
  mark.dataset.marked = String(Boolean(marked));
  mark.firstChild.nodeValue = marked ? '印を外す ' : '印をつける ';
  const landingWait = player.jumpCount === 0 ? Math.max(0, player.nextJumpAt - s.time) : 0;
  jumpButton.setAttribute('aria-disabled', String(landingWait > 0));
  const text = puzzle.outcome?.type === 'loss' ? '天井が崩れた'
    : puzzle.outcome?.type === 'win' ? '出口にたどり着いた'
    : comparing ? '同じ文字の土を数えた水滴です。AとBを見比べよう'
    : openingReading ? '白い輪の枠に危険な土は0か所'
    : puzzle.read !== null ? (level==='easy' ? '枠と断面図の色が対応します' : '青緑の枠が手掛かりの範囲')
    : puzzle.waitForDigRelease ? '掘る操作をいったん離して押し直す'
    : marked ? '印を付けた土。掘るには印を外す'
    : aimed?.exitSoil ? 'Lを長押しして、出口をふさぐ土を掘る'
    : level === 'easy' && puzzle.digs === 1 && player.x < FIELD.face-1 ? '光の印の近くでQを押すと、手掛かりの範囲が見える'
    : usable ? 'ドリルが金色の枠の土に届いています'
    : exitOpen ? '採掘場の奥、光が差す坂道を上る'
    : level === 'story' || level === 'easy' ? '土の正面へ / 光の印のそばで範囲を見る'
    : '土の正面へ / 高い土には脇の坂から';
  if (status.textContent !== text) status.textContent = text;
  status.dataset.kind = puzzle.outcome?.type === 'loss' ? 'danger' : '';
  for (const button of actionButtons) {
    const available = button.getAttribute('aria-disabled') !== 'true';
    button.classList.toggle('pressed', !paused() && available && controls.has(button.dataset.action));
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = T.MathUtils.clamp((now - last) / 1000, 0, .050);
  last = now;
  if (document.hidden || guide.open || notebook.open || result.open || difficulty.open) return;
  const input = readControls();
  if (!cameraDrag && Math.hypot(input.x, input.z) < .05) {
    const stageLanes = STRATA_LEVELS[level].lanes;
    const lane = stageLanes.findIndex(({ left, right }) => s.player.z > left + 1 && s.player.z < right - 1);
    if (lane >= 0 && lane !== cameraLane) {
      cameraLane = lane;
      camera.yaw = stageLanes[lane].dir === 1 ? 0 : Math.PI;
    }
  }
  lag += dt;
  while (lag >= STEP) {
    const held = jump.read(), before = s.player.jumpCount;
    if (markRequested) { toggleMark(s); markRequested = false; }
    tickStrata(s, { ...input, jump: held && !previousJump, jumpHeld: held });
    previousJump = held;
    if (s.player.jumpCount > before) sound.play({ type: 'jump', stage: s.player.jumpCount });
    else if (!s.player.jumpCount && before) sound.play({ type: 'land' });
    lag -= STEP;
  }
  const final = s.puzzle.outcome;
  if (s.cutSerial !== lastCut) {
    lastCut = s.cutSerial;
    sound.play({ type: final?.type === 'loss' ? 'dive' : 'step' });
  }
  if (!exitAnnounced && s.puzzle.exitOpen) {
    exitAnnounced = true;
    sound.play({ type: 'bell' });
  }
  camera.rearWallX=level==='easy' && s.puzzle.digs===1 && s.player.x>=EASY_MOUTH_END+.32 ? EASY_MOUTH_END : undefined;
  const drillPower=input.dig && !final;
  const cutting=drillPower && s.puzzle.cutId!==null;
  drillSound.setPower(drillPower && soundOn,cutting);
  stage.draw(s,dt,cutting,drillPower);
  reflectState();
  if (final && !resultShown && s.time - final.time > (final.type === 'loss' ? 2.55 : .40)) {
    resultShown = true;
    sound.play({ type: final.type });
    resultMenu();
  }
}

function resize() {
  stage.resize(innerWidth, innerHeight);
  stage.draw(s, 0, false);
}
window.addEventListener('resize', resize);
resize();
reflectState();
if (replay) chooseDifficulty();
else focusGame();
document.documentElement.dataset.ready = 'true';
if (attached) tellWorld('amane-escape-ready');
requestAnimationFrame(frame);

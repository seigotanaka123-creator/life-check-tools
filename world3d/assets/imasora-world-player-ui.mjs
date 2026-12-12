import {openConstructionGuide,closeConstructionGuide,constructionOverlayOpen} from './imasora-construction-overlays.mjs?v=120gm';
import {createVehicleSelector} from './imasora-construction-vehicle-select.mjs?v=121d2';
import {installPopMenus} from './imasora-pop-menu.mjs?v=120dm';
import {LESSONS,SHOVEL_ICON} from './imasora-construction-guide-data.mjs?v=121d3';
import {createTouchLayoutSettings} from './imasora-touch-layout.mjs?v=120og';

const videoMapNames=new Map([
 ['coast','海岸'],
 ['construction','工事現場'],
 ['sky','空マップ'],
 ['space','宇宙'],
 ['mars','アマネ星'],
]);
function createMapVideoOutput({canvas,getMap,canStart,redraw,getFieldAudio}){
 const includesFieldAudio=map=>!!getFieldAudio && (map==='coast'||map==='construction');
 let createOutputAudio=null;
 const panels=new Set();
 let createOutput=null,loading=false,view=null,noticeText='',guideNumber=0;
 let photo=null,photoNotice='',loadingPhoto=false;
 function refresh(){
  const supported=videoMapNames.has(getMap());
  const ready=supported&&canStart();
  const disabled=!view&&(!createOutput||!ready);
  const label=view?'配信用画面を閉じる':'配信用画面を開く';
  for(const {section,guide,button,notice,photoButton,photoStatus} of panels){
   const copy=includesFieldAudio(getMap())
     ? '3Dの映像と効果音を別ウィンドウに映せます。画像だけを保存することもできます。'
     : '3Dの映像を別ウィンドウに映したり、画像を保存したりできます。';
   if(guide.textContent!==copy)guide.textContent=copy;
   section.hidden=!supported;
   button.disabled=disabled;
   button.textContent=label;
   notice.textContent=noticeText;
   notice.hidden=!noticeText;
   photoButton.disabled=!ready||!photo||photo.pending;
   photoStatus.textContent=photoNotice;
   photoStatus.hidden=!photoNotice;
  }
 }
 function message(text){noticeText=text;refresh();}
 function close(text=''){
  view?.output.close();
  view=null;
  message(text);
 }
 async function prepareVideo(){
  refresh();
  if(!videoMapNames.has(getMap())||loading||createOutput)return;
  if(typeof canvas.captureStream!=='function'){
   message('このブラウザでは配信用画面を開けません。');
   return;
  }
  loading=true;
  message('配信用画面を準備しています。');
  try{
   ({createLiveOutput:createOutput,createLiveOutputAudio:createOutputAudio}=await import('./imasora-live-broadcast-output.mjs?v=121uz-map-output'));
   message('');
  }catch{message('配信用画面を読み込めませんでした。メニューを開き直してください。');}
  finally{loading=false;refresh();}
 }
 async function preparePhoto(){
  if(!videoMapNames.has(getMap())||loadingPhoto||photo)return;
  loadingPhoto=true;
  try{
   const {createGamePhotoOutput}=await import('./imasora-game-photo-output.mjs?v=121uz-map-output');
   photo=createGamePhotoOutput({canvas,getScene:()=>canStart()?videoMapNames.get(getMap()):null,onChange(text){photoNotice=text;refresh();}});
   photoNotice='';
  }catch{photoNotice='画像を準備できませんでした。メニューを開き直してください。';}
  finally{loadingPhoto=false;refresh();}
 }
 function prepare(){void prepareVideo();void preparePhoto();}
 function toggle(afterOpen){
  if(view){close('配信用画面を閉じました。');return;}
  const map=getMap(),gameName=videoMapNames.get(map);
  if(!createOutput||!gameName||!canStart())return;
  const sound=includesFieldAudio(map);
  const output=createOutput({canvas,gameName,videoOnly:!sound,
    makeAudio:sound?()=>createOutputAudio(getFieldAudio()):undefined,onLost(){
   if(view?.output!==output)return;
   view=null;message('配信用画面を終了しました。');
  }});
  try{output.open();}
  catch(error){message(error.message);return;}
  view={output,map};
  message('');
  afterOpen();
  redraw();
 }
 function attach(mount,afterOpen=()=>{}){
  const section=document.createElement('section'),guideId='world-video-output-guide-'+(++guideNumber);
  section.className='world-video-output';
  section.innerHTML=`<h3>ゲームの映像・写真</h3>
    <p></p>
    <div class="world-video-actions">
      <button type="button" data-world-video-toggle disabled>配信用画面を開く</button>
      <button type="button" data-world-photo-save disabled>画像で保存</button>
    </div>
    <p data-world-video-notice role="status" hidden></p>
    <p data-world-photo-notice role="status" hidden></p>`;
  section.querySelector('p').id=guideId;
  const button=section.querySelector('[data-world-video-toggle]'),photoButton=section.querySelector('[data-world-photo-save]');
  button.setAttribute('aria-describedby',guideId);
  photoButton.setAttribute('aria-describedby',guideId);
  button.onclick=()=>toggle(afterOpen);
  photoButton.onclick=()=>photo?.request();
  const binding={section,guide:section.querySelector('p'),button,photoButton,notice:section.querySelector('[data-world-video-notice]'),photoStatus:section.querySelector('[data-world-photo-notice]')};
  panels.add(binding);
  mount.prepend(section);
  refresh();
  return{prepare,dispose(){panels.delete(binding);section.remove();}};
 }
 function leave(){
  photo?.cancel();
  photoNotice='';
  close();
 }
 window.addEventListener('pagehide',leave);
 return{attach,refresh,capturePhotoFrame(){photo?.captureFrame();},keepMap(map){
  if(map!==getMap()||view&&view.map!==map)leave();
 },leave,status(text){view?.output.update(text);}};
}

// Existing action elements keep their handlers, save guards and entry checks.
export function createWorldPlayerUI({clearInput=()=>{},getMap=()=>'',onReturnTown=null,onWalkVehicle=null,canWalkVehicle=()=>false,onEarthBuild=null,videoCapture=null}={}){
 if(new URLSearchParams(location.search).get('developer')==='1'){document.body.classList.remove('world-player-game');return{get open(){return false;}};}
 const q=s=>document.querySelector(s),header=q('.world-header'),toolbar=q('.world-toolbar'),card=q('.control-card');
 card.querySelector('.panel-section')?.setAttribute('data-player-debug','');
 const menu=document.createElement('dialog');menu.className='world-player-menu';menu.setAttribute('aria-labelledby','world-player-menu-title');
 menu.innerHTML='<header><div><small>ひとやすみ</small><h2 id="world-player-menu-title">冒険メニュー</h2></div><button type="button" data-player-close>ゲームに戻る</button></header><nav class="world-menu-tabs" aria-label="メニューの種類"><button type="button" data-player-nav="home" aria-pressed="true">あそぶ</button><button type="button" data-player-nav="facilities" aria-pressed="false">施設</button><button type="button" data-player-nav="help" aria-pressed="false">遊び方</button></nav><div class="world-player-menu-scroll"><div data-player-pane="home"><section class="world-construction-start" hidden><h3>何をつくろう？</h3><p>床や壁をつくって、好きな色でかざろう！</p><div data-player-start></div><p class="world-start-hint">車を選べば、運転席から作業を始められます。</p></section><section><h3>行き先</h3><div data-player-maps></div></section><section><h3>持ちもの・建物・セーブ</h3><div data-player-tools></div></section></div><div data-player-pane="facilities" hidden><h3>施設</h3><p class="world-facilities-intro">工房や作業場を見つけよう。遊び方の見本は「遊び方」にあるよ。</p><div data-player-yard-list></div><div data-player-facilities></div></div><div data-player-pane="help" hidden><h3>見て覚えよう！</h3><p>車と道具の動きを、ひとつずつ見られるよ。</p><div data-player-lessons></div><section class="world-player-help"><h3>移動のしかた</h3><p>スマホ：左の丸いパッドで歩くよ。右のダッシュを押しながら動かすと走るよ。画面をスライドすると見回せるよ。</p><p>PC：WASDで歩くよ。同じキーを素早く2回押し、2回目を押し続けると走るよ。左ドラッグで見回す、Spaceでジャンプ。</p><p>重機は左右の乗り場から乗れます。離れた場所では、工事メニューで車を選べます。</p></section></div></div>';
 const bar=document.createElement('div');bar.className='world-player-bar';bar.innerHTML='<div class="world-player-brand" hidden><div data-player-status></div></div><button type="button" data-player-menu aria-haspopup="dialog" aria-expanded="false">メニュー</button><div class="world-construction-shortcuts" hidden><button type="button" data-player-build>自由につくる</button><button type="button" data-player-facility-shortcut>施設</button><button type="button" data-player-help-shortcut>遊び方</button></div>';
 const keyboard=globalThis.IMASORA_KEYS;
 const settingsNav=document.createElement('button');settingsNav.type='button';settingsNav.dataset.playerNav='settings';settingsNav.textContent='設定';settingsNav.setAttribute('aria-pressed','false');menu.querySelector('.world-menu-tabs').append(settingsNav);
 const touchLayout=createTouchLayoutSettings({clearInput});
 const settings=document.createElement('div');settings.dataset.playerPane='settings';settings.hidden=true;settings.append(touchLayout.panel);const keyboardPanel=keyboard?.createPanel({clearInput});if(keyboardPanel)settings.append(keyboardPanel);menu.querySelector('.world-player-menu-scroll').append(settings);
 const mapOutput=videoCapture&&createMapVideoOutput({...videoCapture,getMap});
 const outputSettings=mapOutput?.attach(settings,()=>close());
 const keyboardHelp=menu.querySelector('.world-player-help p:nth-of-type(2)');
 const status=bar.querySelector('[data-player-status]');status.append(q('#sceneTitle'),q('#saveState'));const cameras=document.createElement('div');cameras.className='world-camera-controls camera-distance-control';cameras.setAttribute('role','group');cameras.setAttribute('aria-label','カメラ');const distance=q('#cameraDistanceButton'),mode=q('#cameraModeButton');distance.before(cameras);mode.classList.add('camera-distance-control');cameras.append(q('#emergencyEscapeButton'),distance,mode);cameras.addEventListener('pointerdown',event=>event.stopPropagation());
 menu.querySelector('[data-player-maps]').append(q('#mapTabs'));const tools=menu.querySelector('[data-player-tools]');for(const id of ['materialGuideButton','constructionDeliveryButton','saveButton','resetButton','labelsButton']){const el=q('#'+id);if(el)tools.append(el);}
 const town=document.createElement('button');town.type='button';town.dataset.playerTown='';town.textContent='🏘️ 街へ戻る';town.style.cssText='display:block;width:100%;margin-top:10px';
 const townNote=document.createElement('p');townNote.setAttribute('role','status');townNote.style.cssText='font-size:13px;margin:6px 0 0';townNote.textContent='現場をセーブして、街へ戻るよ。';
 menu.querySelector('[data-player-maps]').after(town,townNote);let returning=false;
 town.onclick=async()=>{if(returning||!onReturnTown)return;returning=true;clearInput();town.disabled=true;menu.inert=true;town.textContent='セーブして街へ…';townNote.textContent='現場のセーブをたしかめているよ。';try{if(await onReturnTown()===false)townNote.textContent='セーブをたしかめてから、もう一度押してね。';}catch{townNote.textContent='セーブできなかったよ。現場に残って、セーブをたしかめてね。';}finally{returning=false;menu.inert=false;town.disabled=false;town.textContent='🏘️ 街へ戻る';}};
 const backup=q('.status-stack a');if(backup){backup.textContent='セーブのヘルプ';tools.append(backup);}const delivery=tools.querySelector('#constructionDeliveryButton')??q('#constructionDeliveryButton');if(delivery){const place=document.createElement('section');place.dataset.playerDelivery='';place.className='world-yard-delivery';place.innerHTML='<h3>建材受取所</h3><p>街の材料を受け取り、生コンの材料を工房へ運べるよ。海辺で開けた分は受取済みだよ。</p>';place.append(delivery);menu.querySelector('[data-player-facilities]').append(place);}menu.querySelector('[data-player-facilities]').append(card);
 const amaneFacility=document.createElement('section');
 amaneFacility.className='world-amane-facility';
 amaneFacility.innerHTML='<h3>パラグライダー乗り場</h3><p>山道の先の乗り場で、3つの滑空コースを選べます。</p>';
 const facilities=menu.querySelector('[data-player-facilities]');
 facilities.before(amaneFacility);
 const amaneUfoNote=document.createElement('p');
 amaneUfoNote.className='muted world-amane-ufo-note';
 amaneUfoNote.textContent='搭乗足場を渡り、UFOの操縦席まで歩いて乗ります。';
 card.querySelector('#ufoActions').before(amaneUfoNote);
 const updateKeyboardHelp=()=>{
   if(!keyboard)return;
   const amane=getMap()==='mars';
   const jump=amane?'J':keyboard.describe('jump');
   const movement='PC：'+keyboard.describe('forward')+'で前へ。'+keyboard.describe('back')+'で後ろへ。'+keyboard.describe('left')+'／'+keyboard.describe('right')+'で左右に移動。'+keyboard.describe('dash')+'を押しながら走る。'+jump+'でジャンプ。';
   const text=amane?movement:movement+'設定で好きなキーに変えられるよ。';
   if(keyboardHelp.textContent!==text)keyboardHelp.textContent=text;
 };
 updateKeyboardHelp();
 keyboard?.onChange(updateKeyboardHelp);

 let start=null;function connectStart(){if(start)return;start=[...card.querySelectorAll('.concrete-launcher>button')].find(b=>b.textContent==='自由建築をはじめる')??null;if(start){start.textContent=onEarthBuild?'生コンでつくる':'自由につくる';menu.querySelector('[data-player-start]').append(start);watch.observe(start,{attributes:true,attributeFilter:['disabled','hidden']});}}
 const yards=[['🚜','土を集める・運ぶ','ショベルとダンプ。シャベルでも土を運べるよ。'],['💧','水をくむ・流す','給水ローダーで水を運び、水路へ流そう。'],['🟣','土をならべる','ローダーでふしぎな土の床をつくろう。'],['🏗️','板を運ぶ・組み立てる','クレーンで板を運んで床や橋をつくろう。']];
 for(const [icon,name,description] of yards){const a=document.createElement('article');a.className='world-yard-card';a.innerHTML='<span aria-hidden="true"></span><div><strong></strong><p></p></div>';a.firstElementChild.textContent=icon;a.querySelector('strong').textContent=name;a.querySelector('p').textContent=description;menu.querySelector('[data-player-yard-list]').append(a);}
 const guide={get open(){return constructionOverlayOpen();}};
 function closeGuide(){closeConstructionGuide();}
 function openGuide(id){clearInput();openConstructionGuide(id);}
 const fleetSelector=createVehicleSelector({directBoarding:true,onOpen:clearInput,onClose:clearInput,canWalk:canWalkVehicle,onWalk:onWalkVehicle?(id=>{const go=()=>onWalkVehicle(id);if(menu.open){menu.addEventListener('close',go,{once:true});close();}else go();}):null});
 const buildShortcut=bar.querySelector('[data-player-build]');
 const earthButton=document.createElement('button');earthButton.type='button';earthButton.textContent='土でつくる';earthButton.hidden=!onEarthBuild;
 const openEarth=()=>{clearInput();if(menu.open)close();onEarthBuild?.();};
 if(onEarthBuild){buildShortcut.textContent='土でつくる';buildShortcut.setAttribute('aria-keyshortcuts','V');earthButton.setAttribute('aria-keyshortcuts','V');earthButton.onclick=openEarth;menu.querySelector('[data-player-start]').prepend(earthButton);}
 const fleetButton=document.createElement('button');fleetButton.type='button';fleetButton.dataset.playerFleet='';fleetButton.textContent='どの車に乗る？';menu.querySelector('[data-player-start]').after(fleetButton);fleetButton.onclick=()=>fleetSelector.show();
 for(const group of ['はじめに','働く車','手作業']){const h=document.createElement('h4');h.textContent=group;const grid=document.createElement('div');grid.className='world-lesson-grid';for(const l of LESSONS.filter(x=>x.group===group)){const b=document.createElement('button');b.type='button';b.dataset.playerLesson=l.id;b.innerHTML='<span aria-hidden="true"></span><strong></strong><small></small>';if(l.id==='shovel')b.querySelector('span').innerHTML=SHOVEL_ICON;else b.querySelector('span').textContent=l.icon;b.querySelector('strong').textContent=l.name;b.querySelector('small').textContent=l.summary;b.onclick=()=>openGuide(l.id);grid.append(b);}menu.querySelector('[data-player-lessons]').append(h,grid);}
 header.append(bar);document.body.append(menu);toolbar.hidden=true;
 const openButton=bar.querySelector('[data-player-menu]'),closeButton=menu.querySelector('[data-player-close]');
 function pane(name){keyboard?.cancelCapture();menu.classList.toggle('keyboard-settings-open',name==='settings');menu.querySelectorAll('[data-player-pane]').forEach(el=>el.hidden=el.dataset.playerPane!==name);menu.querySelectorAll('[data-player-nav]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.playerNav===name)));menu.querySelector('.world-player-menu-scroll').scrollTop=0;if(name==='settings')void outputSettings?.prepare();}
 const close=()=>{if(touchLayout.open){touchLayout.close();return;}keyboard?.cancelCapture();clearInput();if(guide.open)closeGuide();if(menu.open)menu.close();openButton.setAttribute('aria-expanded','false');};
 const openMenu=(name='home')=>{clearInput();sync();pane(name);if(!menu.open)menu.showModal();openButton.setAttribute('aria-expanded','true');closeButton.focus();};
 openButton.onclick=()=>openMenu();closeButton.onclick=close;menu.querySelectorAll('[data-player-nav]').forEach(b=>b.onclick=()=>pane(b.dataset.playerNav));
 bar.querySelector('[data-player-facility-shortcut]').onclick=()=>openMenu('facilities');bar.querySelector('[data-player-help-shortcut]').onclick=()=>openMenu('help');buildShortcut.onclick=()=>{if(onEarthBuild){openEarth();return;}clearInput();if(start&&!start.disabled&&!start.hidden)start.click();};
 menu.addEventListener('close',()=>{keyboard?.cancelCapture();clearInput();openButton.setAttribute('aria-expanded','false');});menu.addEventListener('cancel',e=>{keyboard?.cancelCapture();clearInput();if(returning)e.preventDefault();});
 menu.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.closest('.touch-layout-settings,.keyboard-settings,.world-video-output,.pop-choices,.pop-subpage,.pop-nav-card,.pop-check-choice')&&!b.matches('[data-player-close],[data-player-nav],[data-player-lesson],[data-player-town],[data-player-fleet],[data-player-parking]'))close();},true);
 let backdropStart=false;
 const outside=e=>{const r=menu.getBoundingClientRect();return e.target===menu&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);};
 menu.addEventListener('pointerdown',e=>{backdropStart=outside(e);});
 menu.addEventListener('click',e=>{if(backdropStart&&outside(e)&&!returning)close();backdropStart=false;});
 menu.addEventListener('keydown',e=>e.stopPropagation());menu.addEventListener('keyup',e=>e.stopPropagation());
 function sync(){connectStart();const map=getMap(),amane=map==='mars';amaneFacility.hidden=!amane;const construction=map==='construction';town.hidden=townNote.hidden=!['construction','coast'].includes(getMap())||typeof onReturnTown!=='function';menu.classList.toggle('world-play-menu',construction);if(backup)backup.hidden=true;const lateCatalog=card.querySelector('#buildCatalogButton');if(lateCatalog){if(lateCatalog.textContent!=='建物をえらぶ')lateCatalog.textContent='建物をえらぶ';const section=lateCatalog.closest('section'),heading=section?.querySelector('h2'),copy=section?.querySelector('.muted');if(heading&&heading.textContent!=='建物を建てる')heading.textContent='建物を建てる';if(copy&&copy.textContent!=='建てたい物をえらび、緑色の枠を見てから置こう。')copy.textContent='建てたい物をえらび、緑色の枠を見てから置こう。';}menu.querySelector('#world-player-menu-title').textContent=construction?'工事メニュー':amane?'アマネ星メニュー':'冒険メニュー';const notice=card.querySelector('#world-save-version-notice'),noticeText='セーブを新しい仕組みに引き継いだよ。前のセーブも大切に残しているよ。古い画面で遊んでいるときは、先にセーブしてから開きなおしてね。';if(notice&&notice.textContent!==noticeText)notice.textContent=noticeText;const intro=card.querySelector('.concrete-launcher>p');if(intro&&intro.textContent!=='材料を受け取り、床や壁をつくる工房だよ。')intro.textContent='材料を受け取り、床や壁をつくる工房だよ。';bar.querySelector('.world-construction-shortcuts').hidden=!construction;buildShortcut.hidden=!start&&!onEarthBuild;buildShortcut.disabled=!onEarthBuild&&(!start||start.disabled||start.hidden);menu.querySelector('.world-construction-start').hidden=!construction||!start&&!onEarthBuild;menu.querySelector('[data-player-yard-list]').hidden=!construction;const deliveryPane=menu.querySelector('[data-player-delivery]');if(deliveryPane)deliveryPane.hidden=!construction;menu.querySelector('[data-player-lessons]').hidden=!construction;menu.querySelector('[data-player-pane="help"]>h3').textContent=construction?'見て覚えよう！':'遊び方';menu.querySelector('[data-player-pane="help"]>p').hidden=!construction;menu.querySelector('.world-facilities-intro').hidden=!construction;document.body.classList.toggle('world-construction-menu',construction);updateKeyboardHelp();}
 const watch=new MutationObserver(sync);watch.observe(q('#sceneTitle'),{childList:true,subtree:true});watch.observe(card,{childList:true,subtree:true});sync();installPopMenus({onPeekStart:clearInput});
 return{get open(){return menu.open||guide.open||touchLayout.open||fleetSelector.open;},get guideOpen(){return guide.open;},close,show:openMenu,showFleet:()=>fleetSelector.show(),videoOutput:mapOutput};
}

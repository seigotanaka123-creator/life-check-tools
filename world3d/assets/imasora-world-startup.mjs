// Keep initial scene construction in its original order, with paint/input gaps.
// Ordinary in-game rebuilds remain synchronous, so collisions never use half a map.
// An explicit trip from town must win over a bookmark on a different map.
// Reopening the same destination still resumes the saved position and work.
const townRoutes=Object.freeze({
  'town-bridge1':Object.freeze({map:'construction',label:'工事現場',building:'bridge',returnArrival:'construction-return'}),
  'town-bridge2':Object.freeze({map:'coast',label:'海岸',building:'bridge2',returnArrival:'coast-return'}),
  'town-station':Object.freeze({map:'sky',label:'空駅',building:'station',returnArrival:'sky-return'}),
});
export function townArrivalRoute(arrival){
  return Object.hasOwn(townRoutes,arrival)?townRoutes[arrival]:null;
}

export function townTravelNotice(arrival,{town,world,progress}={}){
  const route=townArrivalRoute(arrival);
  if(!route)return '';
  const buildings=Array.isArray(town?.townBuildings)?town.townBuildings:[];
  const inheritedCoast=buildings.includes('bridge')
    && (town.inheritedCoastBridgeRoute===true||!Object.hasOwn(town,'inheritedCoastBridgeRoute'));
  const coastBuilt=buildings.includes('bridge2')||inheritedCoast;
  if(route.map==='construction'){
    return buildings.includes(route.building)?'':'街づくり工房で橋1を建てよう。';
  }
  const storyAccess=hasTownStationStoryAccess(world,progress);
  if(!coastBuilt&&(route.map==='coast'||!storyAccess)){
    if(town?.rainStoryRoomV1&&!world?.coastSkyDiagramRead&&!storyAccess&&!progress?.islandBriefed){
      if(town.rainStoryRoomV1==='pending')return 'ホームで窓辺の相棒に会おう。';
      return buildings.includes('arcade')?'ゲームセンターで海辺の住民に会おう。':'ゲームセンターを開いて、海辺の住民に会おう。';
    }
    return route.map==='coast'?'街づくり工房で橋2を建てよう。':'街づくり工房で橋2を建て、海岸へ行こう。';
  }
  if(route.map==='coast')return '';
  if(!storyAccess){
    if(!world?.coastSkyDiagramRead)return town?.rainStoryRoomV1&&!progress?.islandBriefed ? (buildings.includes('arcade')?'ゲームセンターで海辺の住民に会おう。':'ゲームセンターを開いて、海辺の住民に会おう。') : 'いかだで地図にない島へ渡り、潮の洞窟で空の図を見つけよう。';
    if(!progress?.catcher)return 'ゲームセンターでキャッチャーの景品を一つ取って、プレイを終えよう。';
    return 'ゲームセンターで海辺の住民に洞窟の図を見せよう。';
  }
  return buildings.includes(route.building)?'':'街づくり工房で駅を建てよう。';
}
// Shared by the room and the four walkable maps. Only saved story flags advance the objective.
export function mainStoryObjective(world, town, progress = {}, map = 'home', worksComplete = false, coastHint = '') {
  const last = world?.rainStoryV1?.at(-1);
  if (last === 'credits-finished') return '全18章クリア';
  if (last === 'earth-rain-restored') return 'エンドロールを見届けて、二人のホームへ戻ろう。';
  if (last === 'repair-trip-return') return '空駅でバルティアに包みを届ける場面が始まります。';
  if (last === 'amane-water-restored' || world?.rainRepairV1 === 'parcel-received')
    return map==='sky' ? '空駅でUFOを降り、バルティアに包みを届けよう。' : '両親から預かった包みを持って、UFOで空駅へ帰ろう。';
  // A return to the station during a visit does not reset any work on Amane.
  const atStation = map === 'sky' || (map === 'home' && world?.map === 'sky');
  const onAmane = hint => atStation ? 'UFOでアマネ星へ戻ろう。'+hint : hint;
  if (amaneRepairObjectives[world?.rainRepairV1]) return onAmane(amaneRepairObjectives[world.rainRepairV1]);
  if (last === 'cloud-rescue-complete') {
    const work = world.rainWorksV1;
    if (!work) return '空駅でバルティアと古い水路の図を広げ、依頼を受けよう。';
    if (work.cargo?.status === 'loaded') return '接続部を積んだUFOでアマネ星へ向かおう。';
    if (work.cargo) return '空駅のUFO乗り場で、水路の接続部を2つ積み込もう。';
    if (worksComplete) return '工事現場で通水試験を終えた接続部を2つ引き渡そう。';
    if (map === 'construction') return '第15章　工事現場のミッションを進めて、水路の接続部を2つ作ろう。';
    if (map === 'home' && town && !town.townBuildings?.includes('bridge')) return '第15章　街づくり工房で橋1を建て、工事現場のミッションへ向かおう。';
    if (map === 'mars') return '第15章　UFOで空駅へ戻り、街の工事現場で接続部づくりのミッションを進めよう。';
    return '第15章　街の橋1を渡り、工事現場のミッションで水路の接続部を2つ作ろう。';
  }
  const inspection = skyInspectionAccess(world, progress);
  if (inspection) return inspectionObjective(inspection, progress, map);
  const delivery = waterDeliveryObjectives[world?.rainDeliveryV1];
  if (delivery) return ['water-loaded','source-matched'].includes(world.rainDeliveryV1) ? delivery : onAmane(delivery);
  if (world?.rainSkyV1 === 'diagram-matched') return '空駅でバルティアから二便目の水を預かろう。';
  if (world?.rainSkyV1 === 'changed-wind') return '空駅で風見と雲の向きを洞窟の図と見比べよう。';
  if (world?.rainAmaneV1 === 'baltia-reported') {
    if (progress.windBriefed) return '街の駅から空駅に戻り、雲の様子を確かめよう。';
    if (!progress.triLink && Number.isInteger(town?.monster?.evolutionStage) && town.monster.evolutionStage < 3)
      return '相棒を開花期まで育て、街のゲームセンターでトライリンクに挑戦しよう。';
    return progress.triLink ? '街のゲームセンターで、給水を待つ人たちの話を聞こう。' : '街のゲームセンターでトライリンクを遊び、自分で1ゴール決めて試合を終えよう。';
  }
  const visit = firstVisitObjectives[world?.rainAmaneV1];
  if (visit) return ['shortage-seen','sky-landed'].includes(world.rainAmaneV1) ? visit : onAmane(visit);
  if (world?.rainSkyV1 === 'amane-visited') return onAmane('アマネ星の観測所で、古い資料室の入口を掘り出そう。');
  if (world?.skyMarsObservatoryClue) return '空駅から一便目のUFOを操縦してアマネ星へ向かおう。';
  if (world?.rainSkyV1 === 'baseline') return '空駅でバルティアに洞窟の図を見せよう。';
  if (world?.coastSkyDiagramRead) {
    if (!progress.catcher) return '街のゲームセンターでキャッチャーの景品を取り、プレイを終えよう。';
    if (!progress.stationBriefed) return '街のゲームセンターで海辺の住民に洞窟の図を見せよう。';
    return town && !town.townBuildings?.includes('station') ? '街づくり工房で駅を建てよう。' : '街の駅から列車で空駅へ向かおう。';
  }
  if (town?.rainStoryRoomV1 === 'pending') return 'ホームの窓辺で相棒に会おう。';
  if (town?.monster?.evolutionStage === 0 && !progress.islandBriefed && !town.rainStoryRoomV1) return 'ホームでタネを選び、相棒を迎えよう。';
  if (map !== 'coast' && !progress.islandBriefed && town) return town.townBuildings?.includes('arcade') ? '街のゲームセンターで海辺の住民に会おう。' : '街づくり工房でゲームセンターを開こう。';
  if (map !== 'coast' && town) {
    const notice = townTravelNotice('town-bridge2', {town, world, progress});
    if (notice) return notice;
  }
  if(map==='coast'&&coastHint)return coastHint;
  if(progress.islandBriefed){
    if(map==='coast')return '星待ちの桟橋へ行き、いかだで地図にない島を探そう。';
    if(town?.rainStoryRoomV1==='watched'&&town.rainStorySendoffV1!=='watched'&&
      typeof location!=='undefined'&&['127.0.0.1','localhost'].includes(location.hostname))
      return '街から橋2を渡り、二人で浜から沖を見てみよう。';
    return '橋2から海岸へ行き、いかだで地図にない島を探そう。';
  }
  if(map==='coast')return '海岸で海辺の住民に話を聞こう。';
  return '海岸で島の話を聞き、いかだで渡って潮の洞窟の空の図を探そう。';
}

const firstVisitObjectives = {
  'outer-soil-cleared':'アマネ星の観測所で、資料室の戸口に残った土を掘ろう。',
  'archive-entry-open':'観測所の古い資料室で、二つの記録を見比べよう。',
  'records-compared':'観測所の先にあるバルティアの両親の家を訪ねよう。',
  'parents-visited':'両親の家の外で貯水タンクの窓を確かめよう。',
  'shortage-seen':'UFOで空駅へ戻り、両親の伝言をバルティアに届けよう。',
  'sky-landed':'空駅でUFOを降り、両親の伝言をバルティアに届けよう。',
};
const waterDeliveryObjectives = {
  'water-loaded':'水の箱を積んだUFOを操縦して、アマネ星へ向かおう。',
  'water-landed':'アマネ星の着陸場で、水の箱を一つずつ荷車に下ろそう。',
  'one-crate':'アマネ星の着陸場で、残りの水の箱を荷車に下ろそう。',
  'crates-unloaded':'荷車の水をバルティアの両親の家に届けよう。',
  'water-delivered':'観測所の旧資料室で、水の荷札と洞窟の図を見比べよう。',
  'source-matched':'UFOで空駅に戻り、着陸して足場を下りよう。',
};
const amaneRepairObjectives = {
  landed:'アマネ星の沢で古い図を広げ、元の取水口を探そう。',
  surveyed:'沢の取水口で上流側の取水路を掘り出そう。',
  'upstream-dug':'下流側の取水路も掘り出そう。',
  dug:'上流用の接続部を台車で運ぼう。',
  'carrying-upstream':'上流側の取水口に接続部を据えよう。',
  'upstream-fitted':'下流用の接続部を台車で運ぼう。',
  'carrying-downstream':'下流側の水路に接続部を据えよう。',
  fitted:'取水口を開き、水路に沢の水を流そう。',
  flowing:'水路を東へたどり、浄水設備で水量を測ろう。',
  measured:'浄水設備を通った水が集落の貯水槽に届くか確かめよう。',
  'reservoir-filled':'バルティアの両親の家へ行き、水が届いたか確かめよう。',
  'supply-checked':'両親の家で包みを預かろう。',
};


export function hasTownStationStoryAccess(world,progress){
 return alreadyReachedRainStation(world)||(world?.coastSkyDiagramRead===true&&progress?.catcher===true&&progress.stationBriefed===true);
}
export function completedTownArrivalUrl(href,currentMap){
 const url=new URL(href),target=townArrivalRoute(url.searchParams.get('arrival'))?.map;
 if(!target||target!==currentMap)return null;
 url.searchParams.delete('arrival');return url.href;
}
export function shouldApplyTownArrival(saved,{arrival,auto=false,onOutboundPlatform=false}={}){
 const target=townArrivalRoute(arrival)?.map;
 if(!target)return false;
 if(saved?.map!==target)return true;
 if(arrival==='town-station'&&onOutboundPlatform)return true;
 return !auto&&saved?.autoSaveVersion!==1;
}
// Animation frames can stop entirely while a phone backgrounds or restores a
// tab. Scene preparation must not depend on receiving one to finish loading.
export function nextWorldSceneTask({frame=globalThis.requestAnimationFrame,cancel=globalThis.cancelAnimationFrame,timer=setTimeout,clear=clearTimeout}={}){
 return new Promise(resolve=>{let done=false,frameId=null,timerId=null;const finish=()=>{if(done)return;done=true;if(frameId!==null)cancel?.(frameId);if(timerId!==null)clear(timerId);resolve();};timerId=timer(finish,50);if(typeof frame==='function')frameId=frame(finish);});
}
const nextPaint=nextWorldSceneTask;
export async function buildWorldSceneSteps(steps,{yieldTask=nextPaint,sliceMs=8,now=()=>performance.now()}={}){
 let deadline=now()+sliceMs;
 for(const step of steps){if(now()>=deadline){await yieldTask();deadline=now()+sliceMs;}}
}

// The resident in the arcade dialogue and at the station is the same person.
export const RAIN_WATER_ORIGIN_RESIDENT_ID='star-hero-young-seed-walk-walk-cute-crown';

const prefix = 'imasora.rain.arcade.v1.';
const games = new Set(['catcher', 'triLink', 'pachicoin']);

export function rainArcadeProgress(storage) {
  const complete = game => storage.getItem(prefix + game + '.complete') === '1';
  const scene = name => storage.getItem(prefix + 'scene.' + name) === '1';
  return {
    catcher: complete('catcher'), triLink: complete('triLink'), pachicoin: complete('pachicoin'),
    stationBriefed: scene('station'), windBriefed: scene('wind'), originBriefed: scene('origin'),
    driverBriefed: scene('station-driver'), islandBriefed: scene('island'),
  };
}

export function recordRainArcadeResult(storage, game) {
  if (games.has(game) && game !== 'triLink') storage.setItem(prefix + game + '.result', '1');
}

export function finishRainArcadePlay(storage, game, match = null) {
  if (!games.has(game)) return false;
  const qualified = game === 'triLink'
    ? !!match?.id && Array.isArray(match.participants) &&
      match.participants.some(player => player.role === 'current' && Number(player.goalsFor) > 0)
    : storage.getItem(prefix + game + '.result') === '1';
  if (!qualified) return false;
  storage.setItem(prefix + game + '.complete', '1');
  return true;
}

export function alreadyReachedRainStation(world) {
  return !!(world?.rainSkyV1 || world?.skyMarsObservatoryClue || world?.rainStoryV1?.length);
}

export function canStartRainWindChapter(world, progress) {
  const story = world?.rainStoryV1 ?? [];
  return story.includes('water-delivery-return') ||
    ['changed-wind', 'diagram-matched'].includes(world?.rainSkyV1) ||
    (world?.rainAmaneV1 === 'baltia-reported' && progress.triLink && progress.windBriefed);
}

export function nextRainArcadeScene(storage, world, { introduced = false } = {}) {
  const progress = rainArcadeProgress(storage);
  const seen = name => storage.getItem(prefix + 'scene.' + name) === '1';
  if (world?.rainStoryV1?.includes('water-delivery-return')) {
    if (progress.pachicoin && !seen('origin') && !world.rainStoryV1.includes('cloud-rescue-complete')) return 'origin';
    return null;
  }
  if (world?.rainAmaneV1 === 'baltia-reported') {
    if (progress.triLink && !seen('wind') && !['changed-wind', 'diagram-matched'].includes(world.rainSkyV1)) return 'wind';
    return null;
  }
  if (world?.coastSkyDiagramRead && progress.catcher && !alreadyReachedRainStation(world) && !seen('station')) return 'station';
  if (introduced && !world?.coastSkyDiagramRead && !alreadyReachedRainStation(world) && !seen('island')) return 'island';
  return null;
}

export function markRainArcadeScene(storage, scene) {
  storage.setItem(prefix + 'scene.' + scene, '1');
}

export function rainFirstDepartureSeen(world, storage) {
  return Boolean(world && (world.rainAmaneV1 || world.rainStoryV1?.length ||
    storage.getItem(prefix + 'scene.first-departure') === '1'));
}

export function rainIntakeSurveySeen(world, storage) {
  return Boolean(world?.rainRepairV1 && world.rainRepairV1 !== 'landed' &&
    (world.rainIntakeSurveyV1 === true || storage.getItem(prefix + 'scene.amane-intake-survey') === '1'));
}

export function skyInspectionAccess(world, progress) {
  if (world?.rainStoryV1?.at(-1) !== 'water-delivery-return') return null;
  if (!progress?.originBriefed) return 'arcade';
  return progress.driverBriefed ? 'inspection' : 'driver';
}

// 第11章で集水所の位置は分かっている。住民から聞くのは四本を見渡せる場所。
export function inspectionObjective(stage, progress, map) {
  if (!stage) return '';
  if (map === 'mars') return 'UFOで空駅へ戻ろう。';
  if (stage === 'arcade') {
    const where = map === 'arcade' ? '' : '街のゲームセンターで';
    return where + (progress.pachicoin
      ? '海辺の住民に、四本の水路を見渡せる場所を聞こう。'
      : 'パチコイン落としの賞球を獲得し、プレイを終えよう。');
  }
  const route = map === 'sky' ? '' : '街の駅から空駅へ戻り、';
  if (stage === 'driver') return route + '運転士に点検路へ行くことを伝えよう。';
  return route + '駅裏の点検路で四本の水路を確かめよう。';
}

// The old kitchen is west of the archive. Leave a walking lane around its stone bed.
export const AMANE_EXCAVATION_SITE = Object.freeze({ x: -618, z: -148 });
export const AMANE_EXCAVATION_CLUE = '皿の内側に刻まれた二重丸。沢を越えて旧資料室の前へ戻り、二つの建物の間を抜けた先で、同じ印の石を探そう。';
export const AMANE_EXCAVATION_FIND = Object.freeze({
  clue: AMANE_EXCAVATION_CLUE,
  name: '継いだ取り分け皿',
  intro: '土の下から、火を使った跡といくつかの器が出てきた。どんな場所だったか、手掛かりを見てみよう。',
  location: 'アマネ星・観測所の西側',
  traces: [
    Object.freeze({ label: '皿の継ぎ目', text: 'ひびを挟んで小さな穴が二つ開いている。穴に留め具を通して、割れた皿を直して使っていたようだ。内側には小さな二重丸も刻んである。' }),
    Object.freeze({ label: 'かまどと器の並び', text: '火を使った跡は一か所だけ。そばに大皿と小さな器が寄せてあり、ここで煮炊きした料理を分けていたようだ。' }),
  ],
  record: 'ひびを直した大皿が、かまどのそばで見つかった。昔の集落では一つの火を囲み、料理を器に分けて持ち帰っていたようだ。',
});
export const AMANE_EXCAVATION_REAR_SITE = Object.freeze({ x: -349, z: -245, approachDepth: 44 });
export const AMANE_EXCAVATION_REAR_FIND = Object.freeze({
  clue: '「夕」の札の端に、角が一つ欠けた四角い印がある。観測所を出て、荷車のわだちに沿って山道を下り、道脇で同じ印の石を探そう。',
  name: '夜番の交代札',
  location: 'アマネ星・観測所の裏手',
  intro: '二重丸の石の脇から、穴の開いた二枚の札と、日付を刻んだ細い木片が出てきた。',
  traces: [
    Object.freeze({ label: '札の「朝」と「夕」', text: '二枚の札には「朝」と「夕」。穴の周りがすり減っている。見張り番が交代するたびに、札を掛け替えていたようだ。「夕」の札には、角が一つ欠けた四角い印もある。' }),
    Object.freeze({ label: '「観測所 開設三年」の刻印', text: '札と一緒に出てきた木片に「観測所 開設三年」と読める。共同のかまどが使われていた時代より後のものだ。' }),
  ],
  record: '観測所ができたころ、集落の人は朝と夕に当番を交代し、夜も雨の様子を見守っていたようだ。',
});
export const AMANE_EXCAVATION_ROAD_SITE = Object.freeze({ x: -474, z: 35, approachDirection: -1, approachDepth: 46 });
export const AMANE_EXCAVATION_ROAD_FIND = Object.freeze({
  clue: '「荷継」の木札には、二本線の入った丸い印もある。山道から集落のタンクへ向かい、タンク手前の空き地で、同じ印の石を探そう。',
  name: '荷継ぎの木札',
  location: 'アマネ星・山道の脇',
  intro: '印のある石の脇から、ひもの穴が開いた木札と、低い荷置き台が出てきた。',
  traces: [
    Object.freeze({ label: '木札の「荷継」', text: '木札には「荷継」と刻まれ、ひもの穴は片側だけすり減っている。荷に結びつけ、次の荷車に渡していたのだろう。反対の端には、二本線が入った丸い印がある。' }),
    Object.freeze({ label: '荷置き台と片側のわだち', text: '低い台には、かごを置いた丸い跡が二つ。台の脇には荷車一台分のわだちが残っている。山道が広がる前、ここで荷を置いて次の荷車を待ったようだ。' }),
  ],
  record: '山道が今より狭かったころ、道の脇の台で荷を受け渡し、次の荷車で集落へ運んでいたようだ。',
});

export const AMANE_EXCAVATION_SETTLEMENT_SITE = Object.freeze({ x: -528, z: -221, approachAxis: 'x', approachDepth: 50 });
export const AMANE_EXCAVATION_SETTLEMENT_FIND = Object.freeze({
  clue: '振り分け板の端には、山形の下に点が一つ。タンクから集落の奥へ進み、家の横を抜けた先で、同じ印のある低い石積みを探そう。',
  name: '材木の振り分け板',
  location: 'アマネ星・集落のタンク手前',
  intro: '印のある石の脇を掘ると、数字を刻んだ板と、細く削った木片が出てきた。',
  traces: [
    Object.freeze({ label: '「戸」と「荷車」の欄', text: '板には「戸 四」と「荷車 二」。使い道と本数を並べて書いている。山道を通って届いた材木を、家の戸と荷車の修繕に取り分けていたようだ。板の端には、山形の下に点が一つ刻んである。' }),
    Object.freeze({ label: '細く削った木片', text: 'そばの短い木片は、片方だけ細く削ってある。余った木も、継ぎ目を締めるくさびにして使い切っていたようだ。' }),
  ],
  record: '山道を通って届いた材木は、家の戸や荷車を直すために振り分けられた。短い切れ端も、継ぎ目を留めるくさびに使われたようだ。',
});

export const AMANE_EXCAVATION_WORKSHOP_SITE = Object.freeze({ x: -318, z: -360, approachDepth: 49 });
export const AMANE_EXCAVATION_WORKSHOP_FIND = Object.freeze({
  clue: '戸板の隅に、二本の線を斜めに結ぶ印がある。修繕場跡から家と反対の方へ進み、同じ印のある石造りの道具庫を探そう。',
  name: '戸と車輪の修繕見本',
  location: 'アマネ星・集落の奥の修繕場跡',
  intro: '山形の印がある石積みのそばから、異なる色の木を継いだ戸板と、くさびが残った車輪が出てきた。',
  traces: [
    Object.freeze({ label: '戸板にはめた木片', text: '戸板の端に、色の違う木片がはまっている。傷んだ部分だけ切り取り、新しい木をはめて、木の留めピンを二本打っていたようだ。戸板の隅には、二本の線を斜めに結ぶ印が残っている。' }),
    Object.freeze({ label: '車輪の付け根のくさび', text: '車輪の中心で、一本のスポークの付け根に細いくさびが残っている。ゆるんだ隙間にくさびを打ち、スポークを締め直した跡のようだ。' }),
  ],
  record: '戸は傷んだ部分だけ新しい木ではめ直し、荷車は車輪のスポークをくさびで締め直した。山道から運ばれた材木とその端材で、暮らしの道具を使い続けていたようだ。',
});

export const AMANE_EXCAVATION_TOOL_SHED = Object.freeze({
  entrance: Object.freeze({x:-220,z:-357,approachDepth:46}),
  workbench: Object.freeze({x:-220,z:-406,approachDepth:34}),
  sideDoor: Object.freeze({x:-256,z:-380,width:38}),
});
export const AMANE_TOOL_REPAIR_STAGES=Object.freeze(['part-ready','exit-open']);

export function atAmaneToolShedSideDoor(x,z){
  const door=AMANE_EXCAVATION_TOOL_SHED.sideDoor;
  const inside=x-door.x;
  return inside>=8&&inside<=23&&Math.abs(z-door.z)<=10;
}
export const AMANE_EXCAVATION_TOOL_FIND = Object.freeze({
  clue: '作業台の小さな札に「裏に軸受け」とある。修繕場跡の西脇を回って裏手へ進み、赤土の下を探査しよう。',
  name: '手回しきりと穴の型板',
  location: 'アマネ星・集落の古い道具庫',
  intro: '作業台に、手で回すきりと、同じ間隔で穴が開いた木の型板が残っている。',
  traces: [
    Object.freeze({label:'手回しきりの持ち手',text:'曲がった持ち手を回すと、細い先が回る。留めピンを打つ前に、同じ太さの穴を開けていたようだ。'}),
    Object.freeze({label:'穴のすり減った型板',text:'同じ間隔の穴が三つ並び、その周りがすり減っている。古い戸板や荷車の部品に型板を重ね、新しい木にも同じ位置に穴を開けていたのだろう。'}),
  ],
  record: '手回しきりと型板を使い、元の部品と同じ位置に留めピンの穴を開けた。寸法をそろえて作っておけば、傷んだ部品だけ取り替えられたようだ。',
});

export const AMANE_EXCAVATION_AXLE_SITE = Object.freeze({
  x:-372,z:-433,radius:42,edge:Object.freeze({halfX:23.1,halfZ:15.1,clearance:14}),
});
export const AMANE_EXCAVATION_AXLE_FIND = Object.freeze({
  name: '荷車の軸受けと油つぼ',
  location: 'アマネ星・修繕場跡の裏手',
  intro: '赤土の下から、車輪の軸を支える金具と、細い口の小さなつぼが出てきた。',
  traces: [
    Object.freeze({label:'軸受けの溝',text:'金具の内側に細い溝があり、軸が当たるところまで続いている。この溝に油を流すと、軸の触れる面に油がいき渡る。'}),
    Object.freeze({label:'油つぼの注ぎ口',text:'細い注ぎ口の先だけが黒ずんでいる。一度にたくさん使わず、溝に少しずつ油を差していたようだ。'}),
  ],
  record: '荷車の軸を支える金具には油を通す溝があった。小さなつぼで油を差し、車輪を回しやすくして、山道を行き来する荷車を手入れしていた。',
  clue: '軸受けのそばの札に「西の荷小屋」とある。両親の家の西へ回って、二本の車輪跡を探そう。',
});

const depotX=-585,depotZ=-420,depotFront=-394;
export const AMANE_EXCAVATION_DEPOT=Object.freeze({
  x:depotX,z:depotZ,front:depotFront,
  weight:Object.freeze({x:depotX-44,z:depotZ-4,approachAxis:'x',approachDirection:-1,approachDepth:35}),
  crank:Object.freeze({x:depotX-30,z:depotFront,approachDepth:28}),
  weighing:Object.freeze({x:depotX,z:depotZ-15,approachDepth:29}),
});
export const AMANE_EXCAVATION_DEPOT_FIND=Object.freeze({
  name:'荷箱の計り台と分銅',
  location:'アマネ星・西の荷小屋',
  intro:'戸の奥に、荷箱を載せる幅広い台と、取り外せる金属のおもりが残っていた。',
  traces:[
    Object.freeze({label:'台の浅い溝',text:'計り台の板に二本の浅い溝がある。荷車を横に寄せて、荷箱をこの溝に沿って台へ滑らせたようだ。'}),
    Object.freeze({label:'分銅の目盛り',text:'おもりの横の板に、空箱の重さが刻まれている。箱ごとの重さからこれを引けば、中身だけの重さが分かる。'}),
  ],
  record:'集落に届いた荷は、ここで箱ごと量った。板に刻まれた空箱の重さを引き、穀物や道具がどれだけ届いたかを記録していた。',
  clue:'計り台の荷札には「共同穀物庫」とある。荷小屋の南西、沢の手前で、上に穴が二つ並んだ石壁を探そう。',
});

const granaryX=-675,granaryZ=-371;
export const AMANE_EXCAVATION_GRANARY=Object.freeze({
  x:granaryX,z:granaryZ,front:granaryZ+31,width:96,depth:66,
  shelf:Object.freeze({x:granaryX-8,z:granaryZ-19,approachDepth:32}),
});
export const AMANE_EXCAVATION_GRANARY_FIND=Object.freeze({
  name:'すのこ棚と穀物の受取札',
  location:'アマネ星・沢の手前の共同穀物庫',
  intro:'赤土の下に、足の高い木の棚と、穀物を受け取ったときの札が残っていた。',
  traces:[
    Object.freeze({label:'棚の板のすき間',text:'棚は石の足で床から浮き、板の間にもすき間がある。壁の穴から入る風が、穀物の入ったかごの下にも通るようにしていた。'}),
    Object.freeze({label:'二箱分の受取札',text:'札には「受取 二箱」とある。西の荷小屋から届いた穀物を、冬まで集落で分け合えるよう、ここへ取り置いたようだ。'}),
  ],
  record:'西の荷小屋で量った穀物の一部は、共同穀物庫に運ばれた。風が通る棚で湿気を防ぎ、冬に集落で分け合う分を保管していた。',
  clue:'受取札の下に「冬の分け場」とある。穀物庫から東へ回り、石が扇の形に敷かれた広場を探そう。',
});

export const AMANE_EXCAVATION_SHARING_SITE=Object.freeze({
  x:-562,z:-338,approachAxis:'x',approachDirection:-1,approachDepth:47,
});
export const AMANE_EXCAVATION_SHARING_FIND=Object.freeze({
  name:'一人分の枡と届け札',
  location:'アマネ星・冬の分け場',
  intro:'石の作業台から、内側に細い線のある木の枡と、「届け」と書いた札が出てきた。',
  traces:[
    Object.freeze({label:'枡の内側の線',text:'枡の内側に同じ高さで線が続く。そばの板には「一人 一杯」。どの家にも、家族の人数に合わせて同じ枡で量ったようだ。'}),
    Object.freeze({label:'届け札を裏返す',text:'「届け」の反対には「済」とある。取りに来られなかった家の分は届け箱に分け、持っていった人が札を裏返して、届けたことを知らせたようだ。'}),
  ],
  record:'冬の分け場では、穀物を一人一杯ずつ、家族の人数に合わせて量った。取りに来られない家にも分け前を届け、札を裏返して配達を知らせていた。',
  clue:'届け札の端に短い線が二本ある。分け場の西脇から、同じしるしの石と薄い敷石をたどり、集落外れの家跡を探そう。',
});

export const AMANE_DELIVERY_TRAIL=Object.freeze([
  [-604,-343],[-603,-369],[-550,-369],[-529,-373],[-529,-400],[-503,-402],[-447,-402],[-397,-402],
  [-357,-400],[-358,-356],[-358,-322],[-344,-293],[-289,-289],[-238,-291],[-194,-303],
].map(Object.freeze));
export const AMANE_EXCAVATION_DOORSTEP_SITE=Object.freeze({
  x:-157,z:-303,approachAxis:'x',approachDirection:-1,approachDepth:45,
});
export const AMANE_EXCAVATION_DOORSTEP_FIND=Object.freeze({
  name:'軒下の受け箱と結び袋',
  location:'アマネ星・集落外れの家跡',
  intro:'戸口の土の中から、木の留め具が付いた箱が出てきた。回せそうな留め木がふたを押さえている。',
  traces:[
    Object.freeze({label:'底を浮かせた石',text:'箱は二つの石に載っていて、底が地面から離れている。溶けた雪や泥が箱の中まで上がってこないよう、軒下に据えたようだ。'}),
    Object.freeze({label:'留め木を回して箱を開ける',text:'箱の中には、口をひもで結んだ布袋があった。分け場で量った穀物を袋に包み、ここに預け、風でふたが開かないよう留め木を回して帰ったようだ。'}),
  ],
  record:'冬の配達では、分け場で量った穀物を口の結べる布袋に入れ、敷石の道を通って集落外れの家まで運んだ。袋を軒下の箱に預け、ふたを留めて雪や赤土から守った。',
  clue:'受け箱の留め木の横に三本線がある。家跡の南を回ると道が二手に分かれる。同じ三本線の石が並ぶ方をたどろう。',
});

export const AMANE_RELAY_TRAIL=Object.freeze([
  [-194,-303],[-194,-258],[-150,-256],[-109,-254],[-78,-251],[-65,-278],
  [-65,-310],[-66,-337],[-67,-355],
].map(Object.freeze));
export const AMANE_RELAY_SIDE_PATH=Object.freeze([
  AMANE_RELAY_TRAIL[4],[-48,-244],[-19,-230],
].map(Object.freeze));
export const AMANE_EXCAVATION_RELAY_SITE=Object.freeze({x:-67,z:-392,approachMin:32,approachDepth:47});
export const AMANE_EXCAVATION_RELAY_FIND=Object.freeze({
  name:'配達の中継棚と引き継ぎ札',
  location:'アマネ星・三本線の道の中継所',
  intro:'石積みの下に、袋を置ける低い棚と、木札が二枚入った引き出しが残っていた。',
  traces:[
    Object.freeze({label:'袋を置いた棚のくぼみ',text:'棚の端は、同じ場所ばかりすり減っている。ここまでの係が袋を置き、次の道をよく知る係が持っていったようだ。'}),
    Object.freeze({label:'「ここまで」と「この先」の札',text:'二枚の札は「ここまで 二軒」と「この先 三軒」。先の係に会えないときも、札を残して、どこまで届けたかと残りの軒数を伝えていたようだ。'}),
  ],
  record:'冬の配達は途中で交代していた。ここまで届けた家と、この先に届ける家の数を札で伝え、次の係が棚から袋を受け取って、集落の先まで運んだ。',
  clue:'「この先 三軒」の札のすみに輪の印がある。中継所から東へ、同じ輪を刻んだ敷石をたどり、丸い石垣の家跡を探そう。',
});

export const AMANE_WINDOW_TRAIL=Object.freeze([
  [-67,-355],[-40,-351],[-10,-339],[27,-332],[62,-340],[91,-352],[121,-357],
].map(Object.freeze));
export const AMANE_EXCAVATION_PULLEY_SITE=Object.freeze({x:121,z:-394,approachMin:29,approachDepth:47});
export const AMANE_EXCAVATION_PULLEY_FIND=Object.freeze({
  name:'窓辺の滑車と吊りかご',
  location:'アマネ星・丸い石垣の家跡',
  intro:'丸い石垣の内側に、高い窓と滑車が残っている。砂の下から、ひもでつながったかごが出てきた。',
  traces:[
    Object.freeze({label:'敷石と窓の輪の印',text:'窓の横にも、引き継ぎ札や敷石と同じ輪の印がある。中継所の札にあった三軒のうち、ここが最初の届け先だったようだ。'}),
    Object.freeze({label:'ひもを引いてかごを上げる',text:'窓の側のひもを引くと、下のかごが窓の高さまで上がる。配達係が包んだ穀物を軒先のかごに置き、家の中から引き上げて受け取っていたようだ。'}),
  ],
  record:'中継所から先の最初の家では、穀物を軒先のかごに入れて届けた。住民は滑車のひもを窓辺から引き、雪の積もった外へ出ずに受け取れた。',
  clue:'輪の札の下にも、小さな三角の印がある。丸い石垣の家跡から東南へ、三角を刻んだ敷石をたどり、横に長いひさしを探そう。',
});

export const AMANE_CHUTE_TRAIL=Object.freeze([
  [121,-357],[150,-352],[179,-334],[212,-319],[238,-316],[259,-307],
].map(Object.freeze));
export const AMANE_EXCAVATION_CHUTE_SITE=Object.freeze({x:259,z:-351,approachMin:35,approachDepth:50});
export const AMANE_EXCAVATION_CHUTE_FIND=Object.freeze({
  name:'穀物袋の滑り台とわらの敷物',
  location:'アマネ星・長いひさしの家跡',
  intro:'長いひさしの脇から、溝の付いた斜めの板と、その下に敷いたわらの跡が出てきた。',
  traces:[
    Object.freeze({label:'斜めの板と脇の溝',text:'二本の縁の間だけ木がすり減っている。板の高い方は配達路に向き、低い方はひさしの下に入っている。袋を横から滑らせて届けたようだ。'}),
    Object.freeze({label:'穀物袋を滑らせる',text:'袋は板を滑り、低い受け台のわらで止まる。袋を傷めず、雪が入らない屋根の下へ届けられる工夫だったようだ。'}),
  ],
  record:'中継所から先の二軒目では、穀物袋を斜めの板でひさしの下に滑らせた。脇の縁が袋の落下を防ぎ、わらを敷いた低い受け台で袋を傷めずに受け取れた。',
  clue:'滑り台を支える石の正面に四角い印がある。長いひさしの家跡から東南へ、四角を刻んだ敷石をたどって石窓の家跡を探そう。',
});

export const AMANE_STONE_WINDOW_TRAIL=Object.freeze([
  [259,-307],[294,-303],[330,-290],[366,-280],[390,-270],[408,-267],
].map(Object.freeze));
export const AMANE_EXCAVATION_TURNTABLE_SITE=Object.freeze({x:408,z:-310,approachMin:32,approachDepth:50});
export const AMANE_EXCAVATION_TURNTABLE_FIND=Object.freeze({
  name:'回転する受け箱と受取札',
  location:'アマネ星・石窓の家跡',
  intro:'石窓の下から、中央に仕切りのある丸い受け箱が出てきた。手前側には穀物を入れた袋が残っている。',
  traces:[
    Object.freeze({label:'箱の仕切りと中央の軸',text:'箱は石窓の下の軸で回り、仕切りが手前と奥を分けている。外側に置いた穀物袋を、窓の向こうへ回して受け取れる仕組みだ。'}),
    Object.freeze({label:'受け箱を半回転させる',text:'奥から、畳んだ空袋と「受取」の札が出てきた。家の人は穀物を受け取ったあと、同じ箱で空袋と返事の札を外へ返したようだ。ここが中継所の札にあった三軒目だ。'}),
  ],
  record:'中継所から先の三軒目では、石窓の回転する箱を使って穀物袋を渡した。家の人は空袋と「受取」の札を同じ箱で返し、配達が済んだことを知らせた。',
  clue:'「受取」の札の端に、短い線が四本刻まれている。石窓の家跡から南へ折れ、四本線の敷石が続く帰り道をたどろう。',
});
export const AMANE_DELIVERY_RETURN_TRAIL=Object.freeze([
  [408,-267],[430,-243],[429,-209],[423,-167],[412,-122],[402,-79],[368,-41],[336,-10],[328,16],[286,18],
].map(Object.freeze));
export const AMANE_EXCAVATION_DISPATCH_SITE=Object.freeze({x:286,z:-16,approachMin:26,approachDepth:44});
export const AMANE_EXCAVATION_DISPATCH_FIND=Object.freeze({
  name:'配達小屋の木の台と三枚の受取札',
  location:'アマネ星・帰り道の配達小屋',
  intro:'屋根の残る小屋で砂を払うと、三つのくぼみがある木の台と、印の違う木札が三枚出てきた。',
  traces:[
    Object.freeze({label:'木の台の三つのくぼみ',text:'三枚とも、家ごとの印が彫られた受取札だ。札が一枚ずつ収まるよう、木の台に三つのくぼみが削ってある。'}),
    Object.freeze({label:'札を配達順に並べる',text:'輪、三角、四角の札がそろった。配達係が帰りに札を残せば、分け場の人にも、三軒すべてに穀物が届いたと分かる。'}),
  ],
  record:'冬の配達係は、丸い石垣、長いひさし、石窓の家を回った。帰り道の小屋に三軒の受取札を並べ、次にここを通る分け場の人に配達が済んだことを伝えた。',
  clue:'木の台の隅に、荷車と西を指す矢印が彫られている。小屋を出て西へ向かい、二本の車輪跡をたどって、砂に埋まった石垣の切れ目を探そう。',
});
export const AMANE_CART_TRACKS=Object.freeze([
  [286,18],[257,19],[226,16],[216,-24],[187,-32],[155,-37],[126,-48],[98,-56],
].map(Object.freeze));
export const AMANE_EXCAVATION_WINDBREAK=Object.freeze({
  entrance:Object.freeze({x:98,z:-86,approachMin:11,approachDepth:39}),
  bay:Object.freeze({x:98,z:-123,approachMin:13,approachDepth:25}),
});
export const AMANE_EXCAVATION_WINDBREAK_FIND=Object.freeze({
  name:'荷車の車輪溝と引き綱の輪',
  location:'アマネ星・風よけの待避所',
  intro:'石垣の内側に入ると、車輪幅に合わせた二本の石溝があった。片方には車輪の一部が残り、すぐ脇に鉄の輪がある。',
  traces:[
    Object.freeze({label:'車輪が収まる石溝',text:'石溝の奥には浅いくぼみがある。車輪をここで止めれば、空の荷車が風で動き出しにくい。'}),
    Object.freeze({label:'引き綱を結んだ鉄の輪',text:'鉄の輪の内側だけがすり減っている。配達帰りの空の荷車をここに入れ、普段は引くために使う綱を、風が弱まるまで輪に結んでいたようだ。'}),
  ],
  record:'空の荷車は、風が強いとき、帰り道の石垣の内側へ入れた。溝のくぼみに車輪を止め、引き綱を鉄の輪に結んで、風が弱まってから分け場へ戻った。',
  clue:'鉄の輪の台座に、坂を表す斜めの線と西向きの矢印がある。待避所を出て西へ、斜めの線を刻んだ敷石をたどり、坂の上を調べよう。',
});
export const AMANE_CART_RISE_TRAIL=Object.freeze([
  [98,-56],[67,-48],[35,-40],[1,-32],[-27,-30],[-52,-42],
].map(Object.freeze));
export const AMANE_CART_RISE=Object.freeze({
  offsets:Object.freeze([-65,-24,24,65]),
  rows:Object.freeze([[-196,0],[-150,18],[-105,18],[-42,0]].map(Object.freeze)),
  site:Object.freeze({x:-52,z:-139,approachMin:13,approachDepth:23,minimumY:17.7}),
});
export const AMANE_EXCAVATION_CART_RISE_FIND=Object.freeze({
  name:'坂の木の車止めと刻み石',
  location:'アマネ星・帰り坂の荷車道',
  intro:'坂の上で砂を払うと、左右の車輪跡に沿って木板が二枚出てきた。二枚は一本の鉄の棒につながっている。',
  traces:[
    Object.freeze({label:'石に刻んだ二本の線',text:'石に残る二本の斜めの線は、下の待避所と同じ坂の印だ。荷車がここまで来ると、両方の車輪が二枚の木板の位置にそろう。'}),
    Object.freeze({label:'二枚の車止めを起こす',text:'持ち手を上げると、二枚の板が同時に起き、持ち手が脇の留め金に掛かる。坂側へ戻ろうとする車輪を支えるので、配達係は引き綱を持ち直せる。'}),
  ],
  record:'配達係は帰り坂を登ったところで二枚の板を起こした。空の荷車が強風で坂に押し戻されないよう車輪を支え、その間に引き綱を持ち直して分け場へ戻った。',
  clue:'刻み石の下に「空袋」と西向きの矢印がある。坂の西側を下り、点線が刻まれた敷石をたどって、分け場に戻す袋の手入れ場を探そう。',
});
export const AMANE_SACK_RETURN_TRAIL=Object.freeze([
  [-126,-118],[-160,-115],[-192,-127],[-218,-148],[-222,-183],[-231,-222],
].map(Object.freeze));
export const AMANE_EXCAVATION_SACK_RETURN_SITE=Object.freeze({
  x:-264,z:-222,approachAxis:'x',approachMin:24,approachDepth:43,
});
export const AMANE_EXCAVATION_SACK_RETURN_FIND=Object.freeze({
  name:'空袋の手入れ台とつぎ当ての袋',
  location:'アマネ星・空袋の手入れ場',
  intro:'木の台の上から、折り畳まれた布袋と短い留め板が出てきた。袋は穀物を届けた家から戻ってきたもののようだ。',
  traces:[
    Object.freeze({label:'袋の口を押さえる留め板',text:'台の端には袋の口を押さえられる留め板がある。風の日でも袋を動かさず、両手で布を直せる。'}),
    Object.freeze({label:'布袋を広げる',text:'折った布を広げると、底の角に色の違う布が縫い付けられていた。すり切れやすい角を補強し、次の配達にも同じ袋を使ったようだ。'}),
  ],
  record:'三軒を回って戻った配達係は、空袋を手入れ場へ運んだ。袋の口を台に留め、擦り切れた角につぎを当てて、次の配達に使えるよう分け場へ返した。',
  clue:'留め板の脇に十字の印と「貸し袋」の文字がある。手入れ場を出て北へ回り、十字の敷石をたどって、直った袋を預けた棚を探そう。',
});
export const AMANE_LOAN_SHELF_TRAIL=Object.freeze([
  [-232,-217],[-212,-219],[-206,-241],[-212,-266],[-231,-274],[-251,-271],
].map(Object.freeze));
export const AMANE_EXCAVATION_LOAN_SHELF_SITE=Object.freeze({x:-251,z:-303,approachMin:26,approachDepth:44});
export const AMANE_EXCAVATION_LOAN_SHELF_FIND=Object.freeze({
  name:'貸し袋棚の三枚の札と木の玉',
  location:'アマネ星・分け場の貸し袋棚',
  intro:'棚から、畳んだ布袋と、木の玉を左右に動かせる板が出てきた。',
  traces:[
    Object.freeze({label:'輪・三角・四角の札',text:'貸し出しの札には、輪・三角・四角。あの三軒に袋を一枚ずつ使ったようだ。棚には手入れを終えた袋が並んでいる。'}),
    Object.freeze({label:'戻った袋を木の玉で数える',text:'戻った袋と、貸し出した袋が同じ数になった。数を合わせておけば、次に配達を始める人も、使える袋がいくつあるかすぐ分かる。'}),
  ],
  record:'分け場から三軒へ穀物を届けたあとは、空袋を回収して直し、貸し袋棚へ戻した。木の玉を動かして戻った数を伝え、同じ袋を次の配達に使った。',
  clue:'木の玉の台の端に「東の風見」とある。素材ショップの南側を東へ抜け、二又に見える赤い岩を探そう。岩の段丘には南と北から登れる坂がある。',
});
export const AMANE_EAST_TERRACE=Object.freeze({
  offsets:Object.freeze([-91,-46,46,91]),
  rows:Object.freeze([[-274,0],[-185,34],[-105,34],[-33,0]].map(Object.freeze)),
  site:Object.freeze({x:590,z:-154,approachMin:24,approachDepth:43,minimumY:33.7}),
});
export const AMANE_EXCAVATION_WIND_STATION_FIND=Object.freeze({
  name:'東の段丘の風見と観測札',
  location:'アマネ星・東の段丘の見張り場',
  intro:'二又岩のそばで砂を払うと、軸で回る金属の風見と、「谷」「集落」の印がある木札が出てきた。',
  traces:[
    Object.freeze({label:'谷と集落の印',text:'木札には谷と集落の向きが刻まれ、その下に線が並ぶ。風見の向きを見て、どちらから風が来たかを一日ずつ記したようだ。'}),
    Object.freeze({label:'風見を支柱に戻す',text:'外れた風見を支柱に戻して谷の印に向けると、札の「谷から強く吹いた日」の列と重なる。その列には「荷車は石垣へ」とあり、見張り番が配達係へ知らせていたことが分かる。'}),
  ],
  record:'東の段丘では見張り番が風向きを記録していた。谷から強い風が吹くときは、配達係に石垣で荷車を待避させるよう知らせた。観測は集落の暮らしにも役立っていた。',
  clue:'「荷車は石垣へ」の横には白い一本線が刻まれている。二又岩の北の坂を下り、同じ白い筋のある敷石を右へたどろう。低い石垣の切れ目に着く。',
});
export const AMANE_WIND_SIGNAL_TRAIL=Object.freeze([
  [627,-274],[628,-283],[630,-293],[634,-303],[640,-312],[648,-320],[656,-328],
].map(Object.freeze));
export const AMANE_WIND_SIGNAL_SITE=Object.freeze({x:656,z:-366,approachMin:23,approachDepth:44});
export const AMANE_EXCAVATION_WIND_SIGNAL_FIND=Object.freeze({
  name:'石垣の合図板と止め金',
  location:'アマネ星・東の石垣の合図場',
  intro:'石垣の切れ目で赤砂を払うと、蝶番のついた木の板が現れた。板の表には、敷石と同じ白い筋が残っている。',
  traces:[
    Object.freeze({label:'板の白い筋',text:'白い筋の下には「石垣へ」の文字がある。板は石垣の切れ目に据えられ、荷車道の曲がり角から表が見える向きになっている。'}),
    Object.freeze({label:'合図板を起こして留める',text:'合図板を起こし、横から止め金を差すと、手を離しても板が倒れない。これなら風の音で声が届かなくても、配達係は道から白い合図を見て石垣に入れる。'}),
  ],
  record:'谷からの風が強くなると、見張り番は石垣で合図板を起こした。止め金で板を立てておくと、風の音で声が届かない日も、遠くにいる配達係に待避を知らせられた。',
  clue:'止め金の台座に「試し布」の文字と山形の刻みがある。石垣を出て西へ回り、北西へ続く山形の敷石をたどろう。二枚重ねの平たい岩のそばに、布を上げた柱が残っている。',
});
export const AMANE_WIND_CHECK_TRAIL=Object.freeze([
  [631,-336],[611,-328],[588,-332],[569,-348],[565,-371],[559,-390],[546,-403],[535,-410],
].map(Object.freeze));
export const AMANE_WIND_CHECK_SITE=Object.freeze({
  x:497,z:-410,approachAxis:'x',approachMin:26,approachDepth:46,
});
export const AMANE_EXCAVATION_WIND_CHECK_FIND=Object.freeze({
  name:'風待ち場の試し布と出発札',
  location:'アマネ星・西の風待ち場',
  intro:'二枚岩の脇で砂を払うと、細く縫った布が見つかった。柱の上には小さな滑車があり、布の端につながる綱が通っている。',
  traces:[
    Object.freeze({label:'出発札の文字',text:'「布がしばらく垂れたら出発」とある。石垣の陰にいるだけでは、この先の道の風が弱まったか分からない。'}),
    Object.freeze({label:'試し布を石垣より上へ揚げる',text:'柱の上へ出した布が風を受けて横へ伸び、風が止むと垂れた。布がすぐにまた広がる間は待ち、垂れたままになれば荷車を出せる。'}),
  ],
  record:'配達係は、風をよけて待てる石垣のそばで試し布を柱の上まで揚げた。布がしばらく垂れたままなのを確かめてから、風を受けやすい道へ荷車を出した。',
  clue:'出発札の脇の石に結び目の印がある。風待ち場の東口を出て北へ回り、同じ印を西へたどろう。真ん中が割れた岩の手前に、荷車を止めた跡がある。',
});
export const AMANE_LOAD_TIE_TRAIL=Object.freeze([
  [535,-414],[550,-438],[550,-455],[515,-457],[488,-461],[460,-459],[432,-454],[402,-443],[395,-421],[370,-419],
].map(Object.freeze));
export const AMANE_LOAD_TIE_SITE=Object.freeze({
  x:327,z:-431,approachAxis:'x',approachMin:25,approachDepth:48,
});
export const AMANE_EXCAVATION_LOAD_TIE_FIND=Object.freeze({
  name:'荷締め棒と綱の受け木',
  location:'アマネ星・割れ岩の荷締め場',
  intro:'割れ岩の手前で砂を払うと、袋を載せた荷台の跡と、短い木の棒が出てきた。棒の中央には綱の跡が残っている。',
  traces:[
    Object.freeze({label:'棒のすり減ったところ',text:'棒の中央には、綱がこすれてできた溝がある。棒を綱の輪の中で回すと、綱がねじれて短くなり、荷台の袋を押さえられる。'}),
    Object.freeze({label:'棒を回して綱を締める',text:'棒を回すとたるみが取れ、綱が二つの袋にぴんと張った。棒の端を受け木に掛けると、手を離しても回り戻らない。'}),
  ],
  record:'配達係は割れ岩を抜ける前に荷車を止め、棒を回して穀物袋を綱で締め直した。棒を受け木に掛けておけば、細い道で荷車が揺れても荷がずれにくい。',
  clue:'受け木の足元に、二つの車輪をつないだ印がある。割れ岩を西へ抜け、同じ印の敷石をたどると、車輪跡と足跡が分かれる場所に着く。',
});
export const AMANE_CART_FORK_SITE=Object.freeze({
  x:177,z:-433,approachAxis:'x',approachMin:29,approachDepth:53,
});
export const AMANE_CART_FORK_TRAIL=Object.freeze([
  [239,-446],[228,-446],[217,-447],[210,-449],
].map(Object.freeze));
export const AMANE_CART_FORK_BRANCHES=Object.freeze({
  north:Object.freeze([[214,-449],[207,-459],[188,-464],[168,-466],[145,-466],[120,-466],[96,-466],[72,-463]].map(Object.freeze)),
  south:Object.freeze([[214,-449],[219,-438],[221,-423],[217,-411],[208,-402],[198,-396],[196,-382]].map(Object.freeze)),
});
export const AMANE_EXCAVATION_CART_FORK_FIND=Object.freeze({
  name:'車輪印の道しるべと二本の轍',
  location:'アマネ星・轍の分かれ道',
  intro:'分かれ道の根元で砂を払うと、二つの車輪の印がついた木の矢印が出てきた。道の端には、矢印を据える軸も残っている。',
  traces:[
    Object.freeze({label:'二つの道に残る跡',text:'片方には、同じ間隔の二本の筋がずっと先まで続いている。もう片方には、足跡が一列だけ残っている。'}),
    Object.freeze({label:'荷車の道を見分ける',text:'二本の轍は、荷車の左右の車輪が通った跡。道しるべは荷車が通れる石敷きの道を示し、歩く人は細い道へ抜けられたようだ。'}),
  ],
  record:'割れ岩を抜けた配達係は、車輪印の道しるべを目印に、二本の轍が続く石敷きの道へ荷車を進めた。徒歩の人は足跡の残る細い道を使った。',
  clue:'道しるべの台座に、箱に板を掛けたような印がある。北の石敷きを西へ進み、同じ印の敷石が南へ曲がるところで、受け台の跡を探そう。',
});
export const AMANE_CART_LANDING_SITE=Object.freeze({
  x:14,z:-426,approachAxis:'x',approachMin:46,approachDepth:64,
});
export const AMANE_CART_LANDING_TRAIL=Object.freeze([
  [72,-463],[66,-461],[62,-456],[61,-449],[61,-437],[62,-429],
].map(Object.freeze));
export const AMANE_EXCAVATION_CART_LANDING_FIND=Object.freeze({
  name:'荷受け場の渡し板と受け金',
  location:'アマネ星・北の荷受け場',
  intro:'低い受け台に積もった砂を払うと、蝶番でつながった板と、その先を受けるくぼみの付いた金具が出てきた。',
  traces:[
    Object.freeze({label:'蝶番と受け金を調べる',text:'受け台と荷車の高さがそろっている。板を倒せば、先端が荷車側の受け金に収まり、二つの台の間を渡せそうだ。'}),
    Object.freeze({label:'渡し板を下ろす',text:'穀物袋が渡し板を通って受け台まで移った。袋をいったん地面に下ろす手間が減り、道に積もった雪や泥もつきにくかったようだ。'}),
  ],
  record:'北の荷受け場では、止めた荷車と受け台の間に渡し板を掛けた。受け金で板の先を固定し、届いた穀物を地面に置かずに受け台へ移せた。',
  clue:'受け台の端に、斜めの線が三本刻まれている。荷受け場の東口を出て南へ、同じ印の敷石をたどろう。低い窓にひさしの残る、小さな蔵が見えてくる。',
});
export const AMANE_DRY_SHED_SITE=Object.freeze({
  x:6,z:-316,approachAxis:'x',approachMin:36,approachDepth:54,
});
export const AMANE_DRY_SHED_TRAIL=Object.freeze([
  [62,-429],[60,-417],[57,-405],[53,-389],[45,-372],[47,-354],[49,-337],[50,-320],
].map(Object.freeze));
export const AMANE_EXCAVATION_DRY_SHED_FIND=Object.freeze({
  name:'乾かし蔵の通風板と角度の溝',
  location:'アマネ星・北の乾かし蔵',
  intro:'ひさしの下を掘ると、低い窓にはまる三枚の通風板が出てきた。横の取っ手を動かすと、板の角度が一緒に変わる。',
  traces:[
    Object.freeze({label:'板の染みと三つの溝',text:'板の外側だけに雨染みがある。取っ手には三つの止まり位置が残っている。風の通り道を残しつつ、外へ雨を落とせる角度を探そう。'}),
    Object.freeze({label:'通風板の角度を合わせる',text:'斜めの板の間を風が通り、雨は外側の低い縁へ流れる。濡れた袋を共同穀物庫へ運ぶ前に、ここで表面を乾かしたようだ。'}),
  ],
  record:'北の荷受け場で下ろした袋は、濡れていれば小さな蔵に仮置きした。通風板を斜めに保ち、雨の吹き込みを抑えながら風を通して、袋の表面を乾かした。',
  clue:'蔵の敷居に、弧の下に横線を引いた印がある。蔵の東を回って南西へ、同じ印の敷石をたどろう。低い石屋根の下に、帳面を置いた台が残っている。',
});
export const AMANE_DRY_LEDGER_SITE=Object.freeze({
  x:-15,z:-256,approachAxis:'x',approachMin:36,approachDepth:58,
});
export const AMANE_DRY_LEDGER_TRAIL=Object.freeze([
  [50,-320],[48,-302],[41,-288],[32,-278],[27,-266],[28,-253],
].map(Object.freeze));
export const AMANE_EXCAVATION_DRY_LEDGER_FIND=Object.freeze({
  name:'乾かし蔵の預かり帳と翌朝の荷札',
  location:'アマネ星・南の帳付け台',
  intro:'台の上の砂を払うと、二行分の帳面と、小さな木の荷札が出てきた。帳面には、同じ袋を預かったときと渡したときのことが書かれている。',
  traces:[
    Object.freeze({label:'帳面の二行を読む',text:'一行目は「夕方　乾かし蔵へ」、二行目は「翌朝　共同穀物庫へ」。荷札の裏を見れば、どちらの行に合わせる札か分かりそうだ。'}),
    Object.freeze({label:'荷札を裏返して照合する',text:'「翌朝」の行に荷札が収まった。夕方に濡れた袋を預かり、翌朝に乾いた袋を共同穀物庫へ渡した。札を残すと、交代した係にも引き渡しが済んだことが分かった。'}),
  ],
  record:'受け取った濡れた袋は夕方に乾かし蔵へ預け、翌朝に共同穀物庫へ運んだ。帳面の引き渡し欄に荷札を差し、次の係に知らせていた。',
  clue:'翌朝の行の端に「分け場の分は、丸印の口へ」とある。西の荷小屋の東側で、丸い印の敷石をたどろう。共同穀物庫から出した袋を量り分けた場所らしい。',
  related:Object.freeze({area:'granary',label:'共同穀物庫の記録を見る'}),
});
export const AMANE_GRAIN_OUTLET_SITE=Object.freeze({
  x:-500,z:-437,approachAxis:'x',approachMin:35,approachDepth:55,
});
export const AMANE_GRAIN_OUTLET_TRAIL=Object.freeze([
  [-332,-435],[-332,-450],[-332,-464],[-354,-464],[-376,-464],[-398,-464],[-420,-464],[-442,-464],[-456,-464],[-456,-450],[-456,-437],
].map(Object.freeze));
export const AMANE_EXCAVATION_GRAIN_OUTLET_FIND=Object.freeze({
  name:'穀物の荷出し口と引き板',
  location:'アマネ星・西の荷小屋の東側',
  intro:'丸印の先で砂を払うと、箱を置く二本の溝と、穀物を止めていた木の引き板が出てきた。',
  traces:[
    Object.freeze({label:'受け箱の溝と引き板を調べる',text:'穀物を入れた小さな貯め箱の底が、斜めの落とし口につながっている。手前の溝を使うと、受け箱を落とし口の真下に置けそうだ。'}),
    Object.freeze({label:'受け箱を溝に沿って据える',text:'引き板を引くと、穀物は斜めの口から受け箱へ落ちた。箱を据えてから引けばこぼれにくく、分け場へ運ぶ分だけを、持ち運びやすい受け箱に分けられた。'}),
  ],
  record:'共同穀物庫から袋を運び、冬の分け場へ渡す分を荷出し口で受け箱に移した。先に受け箱を溝で位置決めし、引き板で流れを止められるようにしていた。',
  clue:'土台に「雪で道が閉じた日　一箱残す」と刻まれている。北の柵沿いを東へ戻ろう。丸印の道から分かれる、三本の筋を刻んだ石をたどれば、取り置きの壺を探せそうだ。',
  related:Object.freeze({area:'sharing',label:'冬の分け場の記録を見る'}),
});
export const AMANE_GRAIN_RESERVE_SITE=Object.freeze({
  x:-210,z:-453,approachAxis:'x',approachDirection:-1,approachMin:33,approachDepth:54,
});
export const AMANE_GRAIN_RESERVE_TRAIL=Object.freeze([
  [-344,-464],[-322,-464],[-304,-462],[-286,-458],[-268,-453],[-252,-453],
].map(Object.freeze));
export const AMANE_EXCAVATION_GRAIN_RESERVE_FIND=Object.freeze({
  name:'予備の穀物壺と石の排水溝',
  location:'アマネ星・北の柵沿いの取り置き場',
  intro:'三本の筋を刻んだ石の先に、ふたをした壺と二本の石の溝が埋もれていた。',
  traces:[
    Object.freeze({label:'壺と取り置きの札を調べる',text:'札には「道が開かなければ、ここから」とある。雪で荷車を出せないときの分を、先にここへ置いたらしい。壺の周りには雨水がたまらない工夫もあったようだ。'}),
    Object.freeze({label:'溝にかぶさった石を外す',text:'低い段へ向いた溝を通って、水が土台の外へ落ちた。壺の足元を乾かしておけば、配達を待つ間も取り置きの穀物を守れた。'}),
  ],
  record:'雪で荷車を出せない日に備えて、荷出し口から穀物を一箱取り分け、ふた付きの壺に移した。石の溝に勾配をつけ、雨水を台の外へ落としていた。',
  clue:'壺の脇に「足跡の石へ」と刻んだ札があり、二本の細い跡も残っている。取り置き場から柵を背にし、道具庫の裏手を西へ。家々に続く細道の入り口で、足跡の印を探そう。',
  related:Object.freeze({area:'grainOutlet',label:'穀物の荷出し口の記録を見る'}),
});
export const AMANE_SNOW_SLED_SITE=Object.freeze({
  x:-312,z:-434,approachAxis:'x',approachMin:38,approachDepth:56,
});
export const AMANE_SNOW_SLED_TRAIL=Object.freeze([
  [-251,-445],[-259,-441],[-268,-439],[-276,-435],
].map(Object.freeze));
export const AMANE_EXCAVATION_SNOW_SLED_FIND=Object.freeze({
  name:'雪の日の手引きそりと滑り木',
  location:'アマネ星・道具庫の西の細道',
  intro:'足跡の印の先で砂を払うと、荷台と先の反った木、それに低い受け台が出てきた。',
  traces:[
    Object.freeze({label:'石の筋と荷台の裏を見る',text:'細道の筋は、荷車のわだちより狭い。荷台の横木には、先の反った板と幅が合う溝がある。板をはめれば、雪に車輪を取られずに箱を運べそうだ。'}),
    Object.freeze({label:'外れた滑り木をはめる',text:'滑り木の反った先が石の継ぎ目を越え、箱を載せたそりが受け台まで届いた。雪で荷車を出せない日も、この細道から穀物を渡せたようだ。'}),
  ],
  record:'雪で荷車が通れない日は、取り置き場の穀物を手引きそりに載せた。二本の滑り木で集落外れの細道を通り、戸口の受け台まで届けていた。',
  clue:'受け台の小さな札に「粉挽き場」の文字と、短い線が四本入った丸印がある。北の柵まで戻って西へ進み、同じ丸印の敷石から南へ折れよう。',
  related:Object.freeze({area:'grainReserve',label:'予備の穀物壺の記録を見る'}),
});
export const AMANE_HAND_MILL_SITE=Object.freeze({
  x:-430,z:-426,approachDirection:-1,approachMin:24,approachDepth:40,
});
export const AMANE_HAND_MILL_TRAIL=Object.freeze([
  [-415,-456],[-425,-453],[-430,-444],
].map(Object.freeze));
export const AMANE_EXCAVATION_HAND_MILL_FIND=Object.freeze({
  name:'手回しの石臼と粉受けの器',
  location:'アマネ星・北の柵から南の粉挽き場',
  intro:'丸印の石の先で砂を払うと、丸い石が二枚重なり、その横に浅い溝と器が残っていた。',
  traces:[
    Object.freeze({label:'石の溝と取っ手を調べる',text:'上の石の中央には粒を入れる穴がある。二枚の石に刻まれた浅い溝は外側まで届いている。上の石を回すと、粒はどうなるだろう？'}),
    Object.freeze({label:'取っ手を回して穀物を挽く',text:'石の合わせ目から出た粉を、木べらで器へ寄せた。そりで届いた穀物をここで少しずつ挽き、家で煮たり焼いたりできるようにしていた。'}),
  ],
  record:'冬の共同の粉挽き場では、手回しの石臼で届いた穀物を挽いた。石の縁に出た粉は木べらで器に集め、家で使う分だけを持ち帰った。',
  clue:'粉受け台の端に「窯へ」と、アーチと横線の印が残っている。粉挽き場の西脇から柵を背にして南へ。配達路に出たら、石垣の手前に並ぶ同じ印を探そう。',
  related:Object.freeze({area:'snowSled',label:'雪の日の手引きそりの記録を見る'}),
});
export const AMANE_BREAD_OVEN_SITE=Object.freeze({
  x:-479,z:-378,approachDirection:-1,approachMin:23,approachDepth:41,
});
export const AMANE_BREAD_OVEN_TRAIL=Object.freeze([
  [-460,-442],[-460,-429],[-460,-416],[-466,-408],[-478,-405],
].map(Object.freeze));
export const AMANE_EXCAVATION_BREAD_OVEN_FIND=Object.freeze({
  name:'石の焼き窯と木の差し板',
  location:'アマネ星・石垣手前の共同の焼き場',
  intro:'アーチの印の先に、石で組んだ窯と、薄い木の差し板が埋もれていた。',
  traces:[
    Object.freeze({label:'窯の内側と灰受けを調べる',text:'広い窯口の奥には、平らな石の床がある。横の小さな穴には灰をかき出した跡が残っている。粉をこねて薄くのばした生地は、どちらから入れたのだろう？'}),
    Object.freeze({label:'差し板にのせて焼き方を試す',text:'生地を石床へ移し、火を落とした窯の余熱で薄焼きを作った。取り分け台には、観測所の西で見つけた皿と同じ二重丸が刻まれている。焼き上がりを分けて持ち帰ったようだ。'}),
  ],
  record:'共同の焼き場では、挽いた粉をこね、窯の余熱で薄焼きを作った。差し板で焼き上がりを取り出し、二重丸の取り分け台で家ごとに分けていた。',
  clue:'窯の脇に「石は東の崖から」と刻んだ札がある。観測所の東へ向かい、低い稜線の南で斜め二本の筋がある敷石を探そう。',
  related:Object.freeze({area:'kitchen',label:'継いだ取り分け皿の記録を見る'}),
});
export const AMANE_RIDGE_LOOKOUT=Object.freeze({
  site:Object.freeze({x:-278,z:-81}),
  entrance:Object.freeze({x:-278,z:9,approachMin:15,approachDepth:47}),
  board:Object.freeze({x:-278,z:-81,approachMin:17,approachDepth:33,minimumY:23.25}),
  offsets:Object.freeze([-61,-35,35,61]),
  rows:Object.freeze([[-162,0],[-131,11.4],[-100,23.5],[-41,23.5],[-15,14],[23,0]].map(Object.freeze)),
});
export const AMANE_RIDGE_LOOKOUT_ROUTE=Object.freeze([
  [-278,-162],[-278,-131],[-282,-115],[-297,-104],[-306,-91],[-306,-65],[-290,-52],[-278,-41],[-278,-15],[-278,23],
].map(Object.freeze));
export const AMANE_RIDGE_LOOKOUT_TRAIL=Object.freeze([
  [-338,30],[-321,37],[-305,44],[-290,45],[-278,42],
].map(Object.freeze));
export const AMANE_EXCAVATION_RIDGE_LOOKOUT_FIND=Object.freeze({
  name:'崖道の石板と二本の筋',
  location:'アマネ星・観測所の東の崖道',
  intro:'砂をどけた坂を登ると、低い石柱の間に、谷の形と二本の筋を刻んだ石板が残っていた。',
  traces:[
    Object.freeze({label:'坂の筋と石板を見比べる',text:'石板には、坂の二本の筋を縮めたような刻みがある。窯の石を載せた台を、この坂で谷の向こうから運んだようだ。'}),
    Object.freeze({label:'北の下りを見渡す',text:'二本の石柱の間から、北へ下る坂とその先の平地が見える。石板の切れ目も同じ向きだ。登ってきた道が雪で閉じても、北側から回れたようだ。'}),
  ],
  record:'観測所の東の崖道では、谷から集落へ石を運んだ。坂の筋と石板の刻みが道を示し、稜線を越えると北側にも下り道があった。',
  clue:'石板の端に「採石場」とあり、小さなくぼみが三つ並んでいる。稜線を北へ下り、平地に出たら東へ。三点の敷石の先で、石を割った跡を探そう。',
  related:Object.freeze({area:'breadOven',label:'石の焼き窯の記録を見る'}),
});
export const AMANE_QUARRY_SITE=Object.freeze({
  x:-167,z:-161,approachAxis:'x',approachDirection:-1,approachMin:32,approachDepth:53,
});
export const AMANE_QUARRY_TRAIL=Object.freeze([
  [-292,-174],[-274,-174],[-256,-174],[-238,-173],[-219,-169],[-207,-164],
].map(Object.freeze));
export const AMANE_EXCAVATION_QUARRY_FIND=Object.freeze({
  name:'切り出した石と三本のくさび',
  location:'アマネ星・崖道を北へ下った先の採石場',
  intro:'三点の敷石の先に、赤土に埋もれた低い岩場があった。岩の前には、先の細い鉄のくさびと木づちが残っている。',
  traces:[
    Object.freeze({label:'岩に残る溝とくぼみを見る',text:'岩の端には不ぞろいのくぼみがある。中央には、細い割れ目に沿って溝が三つ並んでいる。石をその線から切り出すには、くさびをどこに入れたのだろう？'}),
    Object.freeze({label:'くさびを使った割り方を試す',text:'三本のくさびを少しずつ打ち込むと、割れ目がつながって石が外れた。外れた石の断面と、焼き窯で見た石の肌がよく似ている。'}),
  ],
  record:'崖道の先の採石場では、割れ目に沿って並べたくさびで、大きな岩から石を切り出した。切り出した石は、崖道を通って焼き窯や石垣の材料になった。',
  clue:'採石場の北の平地から、二つずつ並んだ敷石を東へたどろう。敷石が南に折れた先に、切り出した石を積んだ荷車が渡った橋があるようだ。',
  related:Object.freeze({area:'ridgeLookout',label:'崖道の石板の記録を見る'}),
});
const stoneBridgeHeight=12.6;
export const AMANE_STONE_BRIDGE=Object.freeze({
  x:488,northLip:-241,southLip:-185,height:stoneBridgeHeight,width:35,
  winch:Object.freeze({x:488,y:stoneBridgeHeight,z:-261,approachDirection:-1,approachMin:11,approachDepth:25,minimumY:12.32}),
  farMarker:Object.freeze({x:488,y:stoneBridgeHeight,z:-155,approachDirection:-1,approachMin:16,approachDepth:26,minimumY:12.32}),
  northBank:Object.freeze([[-321,0],[-286,stoneBridgeHeight],[-241,stoneBridgeHeight],[-229,0]].map(Object.freeze)),
  southBank:Object.freeze([[-197,0],[-185,stoneBridgeHeight],[-142,stoneBridgeHeight],[-106,0]].map(Object.freeze)),
});
export const AMANE_STONE_BRIDGE_TRAIL=Object.freeze([
  [-207,-206],[-171,-206],[-135,-206],[-99,-206],[-63,-208],[-27,-216],[9,-228],[45,-245],
  [81,-253],[117,-258],[153,-263],[189,-267],[225,-273],[261,-275],[297,-275],[333,-274],
  [366,-273],[400,-273],[432,-273],[461,-283],[461,-308],[463,-331],[486,-337],[488,-321],
  [488,-307],[488,-295],[488,-288],
].map(Object.freeze));
export const AMANE_EXCAVATION_STONE_BRIDGE_FIND=Object.freeze({
  name:'石運びの渡し橋と巻き綱',
  location:'アマネ星・採石場の東の渡し場',
  intro:'橋を渡った先に、石を留める木の受け台があった。橋板には細長い摩耗の跡が二本残っている。',
  traces:[
    Object.freeze({label:'橋板に残る車輪の跡を見る',text:'二本の跡は橋板の端で途切れず、この受け台に向かっている。採石場から来た荷車は、石を載せたまま向こう岸へ渡ったようだ。'}),
    Object.freeze({label:'受け台と留め木を調べる',text:'台の両端に、車輪止めをはめる溝がある。荷車を止めてから石だけを下ろせば、坂の途中で車輪が動き出す心配がない。'}),
  ],
  record:'採石場の東では、巻き綱で橋を下ろし、切り出した石を荷車で谷の向こうへ運んだ。向こう岸で車輪を留めて石を下ろし、集落への運搬に備えた。',
  clue:'受け台の西脇から、荷車の通った浅い轍が二本、南の坂へ続いている。坂を下り、石敷きの作業場で、下ろした石をどう分けていたか調べよう。',
  related:Object.freeze({area:'quarry',label:'切り出した石の記録を見る'}),
});
export const AMANE_STONE_SORT_SITE=Object.freeze({
  x:425,z:-19,approachDirection:-1,approachMin:24,approachDepth:42,
});
export const AMANE_STONE_SORT_TRAIL=Object.freeze([
  [467,-166],[467,-151],[468,-132],[466,-113],[458,-94],[445,-78],[433,-63],[425,-46],[425,-39],
].map(Object.freeze));
export const AMANE_EXCAVATION_STONE_SORT_FIND=Object.freeze({
  name:'切り石と二枚の木型',
  location:'アマネ星・渡し橋の南の石の仕分け場',
  intro:'轍の先の石敷きから、角を斜めに落とした切り石と、形の違う二枚の木の型が出てきた。',
  traces:[
    Object.freeze({label:'切り石と二枚の型を見比べる',text:'石の一角だけが斜めで、ほかの辺はまっすぐだ。二枚の木型は幅が同じだが、穴の角の形が違う。'}),
    Object.freeze({label:'切り石に型を重ねてみる',text:'木型が石の輪郭に沿って収まった。四角い石は土台に、角を落とした石は石垣が曲がるところに。運ぶ前に形を見分けていたようだ。'}),
  ],
  record:'渡し橋の南では、石の形を木型で確かめ、石垣の土台に使う四角い石と、曲がり角に使う石を分けてから送り出していた。',
  clue:'仕分け場の東脇から、白っぽい敷石が南東に続いている。畑跡の手前で石垣が折れるところを探そう。木型と同じ、斜めに切った角が目印だ。',
  related:Object.freeze({area:'stoneBridge',label:'渡し橋と巻き綱の記録を見る'}),
});
export const AMANE_STONE_CORNER_SITE=Object.freeze({
  x:565,z:40,approachAxis:'x',approachDirection:-1,approachMin:26,approachDepth:43,
});
export const AMANE_STONE_CORNER_TRAIL=Object.freeze([
  [458,-43],[473,-35],[487,-24],[501,-12],[515,1],[527,15],[534,29],[540,40],
].map(Object.freeze));
export const AMANE_EXCAVATION_STONE_CORNER_FIND=Object.freeze({
  name:'畑の石垣の角石と二段の継ぎ目',
  location:'アマネ星・仕分け場の南東の畑跡',
  intro:'畑を囲う石垣がここで折れている。曲がり角の石は、仕分け場の木型と同じように外側の一角が斜めだ。',
  traces:[
    Object.freeze({label:'斜めに切った角を見る',text:'正面と横の壁は、斜めに切った角でつながっている。角石と隣の石の境目は、積もった土の下に隠れている。'}),
    Object.freeze({label:'上の段の継ぎ目を出す',text:'上の角石は片方の壁に長く、下の角石はもう片方に長い。継ぎ目が上下でひと続きにならず、二つの壁が互いを支えている。'}),
  ],
  record:'畑跡では、仕分けた角石を曲がり角に使い、長い方の向きを上の段と下の段で入れ替えた。継ぎ目をずらすことで、折れ曲がる二つの壁をつないでいた。',
  clue:'石垣の外側を南へ進み、石垣が途切れたところで畑の奥へ回り込もう。細い畝が並ぶ区画に、同じ間隔で小さな穴が残っている。',
  related:Object.freeze({area:'stoneSort',label:'切り石と木型の記録を見る'}),
});
export const AMANE_SEED_WHEEL_SITE=Object.freeze({
  x:657,z:68,approachDirection:1,approachMin:27,approachDepth:41,
});
export const AMANE_SEED_WHEEL_TRAIL=Object.freeze([
  [543,42],[543,55],[543,69],[545,83],[553,97],[567,101],[585,103],[603,103],[622,103],[640,102],[655,101],
].map(Object.freeze));
export const AMANE_EXCAVATION_SEED_WHEEL_FIND=Object.freeze({
  name:'種まき車と等間隔の種穴',
  location:'アマネ星・石垣を回り込んだ先の畑跡',
  intro:'畝に残る小さな穴は、どれも同じ間隔だ。そばの赤土から、縁に木のくいを付けた小さな車が出てきた。',
  traces:[
    Object.freeze({label:'穴の列と車のくいを見比べる',text:'車の縁には同じ間隔でくいが並ぶ。車を畝に沿って転がすと、くいが地面に触れるたびに穴が開くようだ。'}),
    Object.freeze({label:'種まき車を畝に沿って転がす',text:'車が一回転すると、隣の畝と同じ間隔で穴が六つ並んだ。一穴ずつ種をまき、列の間から苗の手入れをしていたようだ。'}),
  ],
  record:'畑の奥では、木の種まき車を使って、畝に等間隔の穴を開けた。一穴ずつ種をまき、列の間を歩いて苗に水をやったり、草を取ったりしていた。',
  clue:'二列の畝の北端に、細い溝の跡がある。畑の東脇を北へ回り、溝を見下ろせる石造りの水だめを探そう。',
  related:Object.freeze({area:'stoneCorner',label:'畑の石垣と角石の記録を見る'}),
});
export const AMANE_FARM_WATER_SITE=Object.freeze({
  x:674,z:-25,approachAxis:'x',approachDirection:1,approachMin:25,approachDepth:44,
});
export const AMANE_FARM_WATER_TRAIL=Object.freeze([
  [688,102],[703,93],[708,75],[708,57],[708,39],[708,21],[708,3],[708,-15],[705,-25],
].map(Object.freeze));
export const AMANE_EXCAVATION_FARM_WATER_FIND=Object.freeze({
  name:'畑の水だめと二枚のせき板',
  location:'アマネ星・種まき畑の北の水分け場',
  intro:'畝に続く溝の先に石の水だめがあった。分かれ道には、木の板を上下させる細い溝が二つ残っている。',
  traces:[
    Object.freeze({label:'水だめと二本の溝を見比べる',text:'石の水だめは畝より高く、二本の溝はそこから畑まで下っている。溝の入口を木のせき板でふさげば、水を送る先を変えられそうだ。'}),
    Object.freeze({label:'西のせき板を上げて水を流す',text:'板を切り替えると水はもう片方の溝を下り、東の畝に届いた。ためた雨水を片方ずつ流すと、畝ごとに水をやる時期や量を変えられた。'}),
  ],
  record:'畑の北では、高い場所にためた雨水を二本の溝で畝に送った。木のせき板を片方ずつ開け、手入れする畝に必要な分だけ水を流した。',
  clue:'水だめの北側に、畝へ送る溝より高い位置で水を受けた跡がある。東脇の敷石を北へたどり、斜めに石を敷いた広場を探そう。',
  related:Object.freeze({area:'seedWheel',label:'種まき車と種穴の記録を見る'}),
});
export const AMANE_RAIN_CATCHMENT_SITE=Object.freeze({
  x:698,z:-123,approachDirection:1,approachMin:25,approachDepth:43,
});
export const AMANE_RAIN_CATCHMENT_TRAIL=Object.freeze([
  [707,-34],[709,-48],[710,-62],[710,-76],[708,-90],[705,-98],
].map(Object.freeze));
export const AMANE_RAIN_CATCHMENT_OUTLET=Object.freeze([
  [698,-109],[693,-104],[687,-95],[686,-82],[685,-67],[683,-55],[674,-47],[674,-43],
].map(Object.freeze));
export const AMANE_EXCAVATION_RAIN_CATCHMENT_FIND=Object.freeze({
  name:'雨受けの石敷きと泥ため',
  location:'アマネ星・畑の水だめの上流',
  intro:'石を敷いた斜面の下に、深いくぼみと、その縁から伸びる細い樋が残っている。くぼみの底には赤い泥がたまっていた跡がある。',
  traces:[
    Object.freeze({label:'石敷きの傾きとくぼみを見る',text:'石の面が手前の溝へ向かって傾いている。降った雨をこのくぼみに集め、泥が沈んでから縁の樋へ水を送ったようだ。'}),
    Object.freeze({label:'雨が降ったときの流れを再現する',text:'石敷きから落ちた雨は、くぼみの底に泥を残した。水位が樋の高さに達すると、上の水があふれて、畑の水だめまで届いた。'}),
  ],
  record:'畑の上流では、傾けて敷いた石に降った雨を集めた。泥を深いくぼみに沈め、縁からあふれた水だけを樋で畑の水だめへ送っていた。',
  clue:'樋に沿って南へ戻り、畑の水分け場を過ぎたところから敷石を西へたどろう。低い石台のそばに、泥ための手入れに使った道具が残っている。',
  related:Object.freeze({area:'farmWater',label:'畑の水だめとせき板の記録を見る'}),
});
export const AMANE_MUD_DRYING_SITE=Object.freeze({
  x:552,z:-13,approachAxis:'x',approachDirection:1,approachMin:30,approachDepth:48,
});
export const AMANE_MUD_DRYING_TRAIL=Object.freeze([
  [704,8],[686,14],[662,14],[638,12],[615,8],[596,0],[587,-10],
].map(Object.freeze));
export const AMANE_EXCAVATION_MUD_DRYING_FIND=Object.freeze({
  name:'泥干しの石台と傾ける箱',
  location:'アマネ星・雨受け場の手入れ道の先',
  intro:'低い石敷きに、開いた木箱と、箱を支えた横棒が残っていた。石台には乾いた泥が薄くこびりついている。',
  traces:[
    Object.freeze({label:'箱の支えと石台の溝を見る',text:'木箱の先は横棒の上に載る。箱を傾けると泥は低い石台へ落ち、水は台の脇に彫った細い溝へ流れそうだ。'}),
    Object.freeze({label:'箱を傾けて泥を移す',text:'泥は石台に残り、しみ出た水だけが脇の溝を下った。雨受け場の底をさらっておけば、次に降った雨も集められたんだ。'}),
  ],
  record:'雨受け場の底をさらい、運んだ泥を石台に広げた。水は脇の溝から逃がし、残った泥を乾かした。こうして泥ための深さを戻し、次の雨に備えた。',
  clue:'石台の手前から南へ進むと、敷石が西へ折れ、乾いた泥のかけらが点々と続いている。物置跡で、わらが見える土壁を調べよう。',
  related:Object.freeze({area:'rainCatchment',label:'雨受けの石敷きと泥ための記録を見る'}),
});
export const AMANE_CLAY_REPAIR_SITE=Object.freeze({
  x:433,z:64,approachDirection:-1,approachMin:28,approachDepth:46,
});
export const AMANE_CLAY_REPAIR_TRAIL=Object.freeze([
  [582,13],[565,17],[548,20],[527,21],[505,23],[483,24],[461,27],[444,31],[433,36],
].map(Object.freeze));
export const AMANE_EXCAVATION_CLAY_REPAIR_FIND=Object.freeze({
  name:'土壁の補修板とわら入りの泥',
  location:'アマネ星・泥干し場の西の物置跡',
  intro:'物置の土壁に、細い木を編んだ下地がのぞいている。そばには乾いた泥のかけらと、わらが付いた平たい板があった。',
  traces:[
    Object.freeze({label:'土壁の断面とわらを見る',text:'はがれた壁の断面には短いわらが混じっている。物置の壁を直すため、泥干し場の土に水とわらを足して使ったようだ。'}),
    Object.freeze({label:'乾いた泥を砕いてこね直す',text:'水とわらを混ぜた泥が木の下地のすき間を埋めた。乾かしておいた泥も、もう一度こね直せば、物置の壁をふさぐ材料になったんだ。'}),
  ],
  record:'泥干し場で乾かした泥を砕き、水と短いわらを混ぜてこね直した。平たい板で物置の壁のはがれた部分に塗り、古い壁を補修して使い続けた。',
  clue:'補修した壁の西端を回ると、奥へ続く敷石が残っている。壁の裏手で床を支えた石の脚を探そう。',
  related:Object.freeze({area:'mudDrying',label:'泥干しの石台と箱の記録を見る'}),
});
export const AMANE_SEED_STORAGE_SITE=Object.freeze({
  x:394,z:112,approachAxis:'x',approachDirection:-1,approachMin:26,approachDepth:43,
});
export const AMANE_SEED_STORAGE_TRAIL=Object.freeze([
  [409,37],[390,43],[379,54],[357,66],[352,82],[352,98],[355,112],[364,112],
].map(Object.freeze));
export const AMANE_EXCAVATION_SEED_STORAGE_FIND=Object.freeze({
  name:'種麦の引き出しとすのこ棚',
  location:'アマネ星・土壁の物置の奥',
  intro:'物置の奥で、石の脚に載った木の棚と、ふたのついた浅い引き出しが見つかった。',
  traces:[
    Object.freeze({label:'石の脚とすのこのすき間を見る',text:'棚は石の脚で地面から浮かせてある。板と板のすき間から下に風が通るようにして、引き出しを湿った地面から離していたんだ。'}),
    Object.freeze({label:'引き出しを手前に引く',text:'ふたを開けると、底に小さな麦の穂と粒が残っていた。仕切りの両側に穂がそろえて入れてある。次の種まきまで、使う分を取り分けておいたようだ。'}),
  ],
  record:'収穫した麦の一部を次の種まき用に取り分け、穂のままふた付きの引き出しにしまった。石の脚で地面から浮かせたすのこ棚に置き、棚の下に風を通して湿気を避けた。',
  clue:'種棚の手前から、西へ平石が続いている。敷石の先に、麦の穂を運び出した作業台の石脚が残っていた。',
  related:Object.freeze({area:'clayRepair',label:'物置の土壁を補修した記録を見る'}),
});
export const AMANE_SEED_THRESHING_SITE=Object.freeze({
  x:258,z:111,approachAxis:'x',approachDirection:1,approachMin:30,approachDepth:49,
});
export const AMANE_SEED_THRESHING_TRAIL=Object.freeze([
  [347,111],[336,110],[325,109],[314,109],[303,110],[292,111],
].map(Object.freeze));
export const AMANE_EXCAVATION_SEED_THRESHING_FIND=Object.freeze({
  name:'種麦をほぐす木づちとふるい',
  location:'アマネ星・物置の西の種まき支度場',
  intro:'石脚の上に縁付きの板が載っている。そばに木づちとふるいがあり、板のすき間に麦の穂が残っていた。',
  traces:[
    Object.freeze({label:'板に残る打ち跡と木づちを見る',text:'板の真ん中に木づちが当たった跡が三つ残っている。物置から運んだ穂を板に広げ、軽くたたいて種になる粒を外していたようだ。'}),
    Object.freeze({label:'木づちで麦の穂をほぐす',text:'わらや大きな穂のかけらはふるいの上に残り、麦の粒は下の箱に集まった。ここで粒を選んで、畑へ持っていく種をそろえていたんだ。'}),
  ],
  record:'物置に保管していた麦の穂を作業台に広げ、木づちで軽くたたいて粒を外した。ふるいで大きな殻やわらを除き、下に落ちた粒を拾い分けて、畑へまく種を用意した。',
  clue:'作業台の手前から南へ平石が折れ、物置の裏を回って畑の西口へ続いている。道の先には、左右に分かれた車輪の跡も残っていた。',
  related:Object.freeze({area:'seedStorage',label:'種麦の引き出しとすのこ棚の記録を見る'}),
});
export const AMANE_SEED_DELIVERY_SITE=Object.freeze({
  x:514,z:112,approachAxis:'x',approachDirection:-1,approachMin:31,approachDepth:49,
});
export const AMANE_SEED_DELIVERY_TRAIL=Object.freeze([
  [300,124],[312,142],[335,145],[361,145],[387,146],[416,144],[442,139],[462,131],[472,116],
].map(Object.freeze));
export const AMANE_EXCAVATION_SEED_DELIVERY_FIND=Object.freeze({
  name:'畝ごとの種袋と手押し車',
  location:'アマネ星・畑の西口の種分け場',
  intro:'小さな木の枡と、口ひもが残った二つの種袋が出てきた。手押し車の荷台にも、畑の入口の木札にも、一筋と二筋の印が刻んである。',
  traces:[
    Object.freeze({label:'種袋と木札の印を見比べる',text:'袋の札と入口の木札に同じ印がある。一筋は手前の畝、二筋は奥の畝。袋を置く場所が分かるようにしていたんだ。'}),
    Object.freeze({label:'枡一杯ずつ二つの袋に分ける',text:'同じ枡で一杯ずつ量ると、どちらの袋にも同じだけ入る。口をしばり、二袋を手押し車で畑の入口まで運んで、木札の印で行き先を確かめたようだ。'}),
  ],
  record:'ふるいで分けた種麦を、畝一本につき枡一杯ずつ用意した。一筋と二筋の印を付けた袋に分けて口をしばり、手押し車で畑の西口へ運んだ。入口の木札で袋の印を照らし合わせ、手前の畝と奥の畝に届けた。',
  clue:'畑の西口から木札の外側を回り、畝に沿う敷石をたどろう。一筋と二筋の札が立つ畝に、種まき車のくいと同じ間隔の穴が残っている。',
  related:Object.freeze({area:'seedThreshing',label:'種麦をほぐす木づちとふるいの記録を見る'}),
});
export const AMANE_SEED_SOWING_SITE=Object.freeze({
  x:650,z:129,approachAxis:'x',approachDirection:-1,approachMin:30,approachDepth:48,
});
export const AMANE_SEED_SOWING_TRAIL=Object.freeze([
  [484,127],[496,141],[518,145],[539,143],[558,133],[577,127],[595,127],[611,128],[620,129],
].map(Object.freeze));
export const AMANE_EXCAVATION_SEED_SOWING_FIND=Object.freeze({
  name:'一粒ずつの種まきと土ならし板',
  location:'アマネ星・畑の西口から続く二列の畝',
  intro:'一筋と二筋の木札の先に、小さな穴が同じ間隔で並んでいる。そばの赤土から、口の細い種入れと、平たい木の板が出てきた。',
  traces:[
    Object.freeze({label:'種まき車の穴と木の道具を見る',text:'穴の間隔は、前に見つけた種まき車のくいと同じだ。畝ごとに運んだ種を小さな種入れに移し、穴に一粒ずつ落とせるようにしていた。'}),
    Object.freeze({label:'穴に一粒ずつ種を落とす',text:'種を置いた穴は、木の板で脇の土をそっと寄せてふさいだ。表面をならすと種が見えなくなり、同じ深さにまいた種が薄い土で守られた。'}),
  ],
  record:'畑の西口で印を確かめた種袋を畝へ運び、種まき車で等間隔に開けた穴へ、口の細い種入れで一粒ずつ落とした。木の板で穴の両脇から土を寄せ、種に薄くかぶせてから畝の表面をならした。',
  clue:'土をかぶせた畝の脇に細い溝の跡がある。畝の南端を回る敷石を東へたどり、溝の入口にあった石の受け箱を探そう。',
  related:Object.freeze({area:'seedDelivery',label:'畝ごとの種袋と手押し車の記録を見る'}),
});
export const AMANE_SEED_WATER_SITE=Object.freeze({
  x:706,z:176,approachDirection:1,approachMin:30,approachDepth:48,
});
export const AMANE_SEED_WATER_TRAIL=Object.freeze([
  [616,150],[622,174],[645,175],[664,175],[670,193],[676,213],[693,216],[705,215],
].map(Object.freeze));
export const AMANE_EXCAVATION_SEED_WATER_FIND=Object.freeze({
  name:'穴あきの板と畝の浅い水溝',
  location:'アマネ星・種まき畑の東の受け箱跡',
  intro:'高さのある石の受け箱が出てきた。箱の穴あき板の裏に、上げ下げできる木の栓があり、低い溝が二列の畝の脇へ続いている。',
  traces:[
    Object.freeze({label:'穴あきの板と溝を見比べる',text:'出口には小さな穴が三つ並んでいる。その先で水をいったん石に受け、畝の上より低い溝に細く流す仕掛けだったようだ。'}),
    Object.freeze({label:'木の栓を上げて少しだけ流す',text:'水を止めても、畝の脇から土の色が濃くなっている。種の真上に水をかけず、溝から土にしみ込ませて、種を流さないようにしていたんだ。'}),
  ],
  record:'雨水を石の受け箱にため、穴を三つあけた板で細い流れに分けた。石で受けた水を二列の畝より低い浅い溝へ送り、土の脇からしみ込ませた。まいた種の上に水を流さず、必要な分だけ湿らせた。',
  clue:'受け箱の南から、西へ戻る手入れ道がある。敷石をたどると、畝のそばに道具を置いた平たい石が残っている。',
  related:Object.freeze({area:'seedSowing',label:'一粒ずつの種まきと土ならし板の記録を見る'}),
});
export const AMANE_SEED_TENDING_SITE=Object.freeze({
  x:550,z:205,approachAxis:'x',approachDirection:1,approachMin:30,approachDepth:48,
});
export const AMANE_SEED_TENDING_TRAIL=Object.freeze([
  [694,218],[673,218],[651,218],[629,217],[611,214],[594,210],[586,205],
].map(Object.freeze));
export const AMANE_EXCAVATION_SEED_TENDING_FIND=Object.freeze({
  name:'間引きばさみと草取りの小ぐわ',
  location:'アマネ星・畑の西の手入れ場',
  intro:'畝の端の平石から、小さなはさみと、刃の細いくわが出てきた。そばの木の棒には、残す芽の間隔を示すような刻みがある。',
  traces:[
    Object.freeze({label:'木の刻みと芽の間隔を見る',text:'芽が詰まったところは、育ちのよい芽を残して、近くの小さな芽を地面すれすれで切った。引き抜かないので、隣の芽の根が動きにくい。'}),
    Object.freeze({label:'小さな芽を根元で切って間引く',text:'畝の間には草を根ごと取った跡が続いている。細いくわを表面だけに入れ、残した芽のまわりは崩さずに手入れしていたようだ。'}),
  ],
  record:'芽が詰まったところでは、木の刻みを間隔の目安にして、育ちのよい芽を残した。小さな芽は根元で切って隣の根を動かさず、畝の間の草は細いくわで浅く起こして根ごと取り除いた。',
  clue:'手入れ場の北を回る敷石が、そのまま西の畑へ続いている。敷石の先で、刈った麦をそろえる低い木の台を探そう。',
  related:Object.freeze({area:'seedWater',label:'穴あきの板と畝の浅い水溝の記録を見る'}),
});
export const AMANE_SEED_HARVEST_SITE=Object.freeze({
  x:421,z:205,approachAxis:'x',approachDirection:1,approachMin:31,approachDepth:49,
});
export const AMANE_SEED_HARVEST_TRAIL=Object.freeze([
  [587,181],[577,166],[553,162],[530,164],[507,169],[487,179],[473,192],[460,204],
].map(Object.freeze));
export const AMANE_EXCAVATION_SEED_HARVEST_FIND=Object.freeze({
  name:'麦刈り鎌と束ね縄',
  location:'アマネ星・手入れ場の西の麦畑跡',
  intro:'畝の脇から、内側に刃の付いた小さな鎌が出てきた。低い木の台には、縄の跡と、同じ向きに並んだ穂の跡が残っている。',
  traces:[
    Object.freeze({label:'鎌の刃と木の台を見る',text:'鎌の内側に刃がある。実った麦を少しずつ寄せ、土に近いところで鎌を引くと、穂を付けたまま茎を刈り取れた。'}),
    Object.freeze({label:'実った麦を鎌で刈り取る',text:'刈った麦は、穂先を同じ向きにそろえて台に置いた。茎のまわりを縄で結び、束のまま持ち運べるようにしたんだ。'}),
  ],
  record:'実った麦を少しずつ寄せ、内側に刃が付いた鎌で茎の根元を刈った。穂を同じ向きにそろえて低い台に載せ、茎のまわりに縄を回して結び、運びやすい束にした。',
  clue:'刈り場の北から西へ、敷石のそばに細い車輪の跡が続いている。その先で、二列に残った柱の石脚を探そう。',
  related:Object.freeze({area:'seedTending',label:'間引きばさみと草取りの小ぐわの記録を見る'}),
});
export const AMANE_SEED_RACK_SITE=Object.freeze({
  x:277,z:205,approachAxis:'x',approachDirection:1,approachMin:31,approachDepth:49,
});
export const AMANE_SEED_RACK_TRAIL=Object.freeze([
  [451,186],[446,169],[424,165],[401,167],[379,172],[357,178],[336,186],[321,197],[315,205],
].map(Object.freeze));
export const AMANE_EXCAVATION_SEED_RACK_FIND=Object.freeze({
  name:'麦束を干した横木と吊り縄',
  location:'アマネ星・麦畑の西の屋根付き干し場',
  intro:'車輪の跡は屋根の柱を支えた石脚の前で止まっている。土から出た横木には、縄がすれた跡が三つ並んでいた。',
  traces:[
    Object.freeze({label:'車輪の跡と横木の縄跡を見る',text:'束ねた麦は車に載せ、畑の外の屋根付きの干し場まで運んだ。側面が開いているので、雨をよけながら風を通せる場所だったようだ。'}),
    Object.freeze({label:'手押し車で麦束を干し場へ運ぶ',text:'麦束を穂先が下になるように掛けた。束と束の間にすき間をあけると、重なったり地面に触れたりせず、風を通して乾かせた。'}),
  ],
  record:'畑で束ねた麦は手押し車で西の干し場へ運んだ。屋根の下の横木に縄を掛け、穂先を下にして束どうしの間をあけて吊るした。雨や地面の湿りを避け、開いた側面から風を通して乾かした。',
  clue:'干し場を出た轍は、北を回ってさらに西へ続いている。足で押さえたような跡のある木の台と、鉄の歯が並ぶ作業場を探そう。',
  related:Object.freeze({area:'seedHarvest',label:'麦刈り鎌と束ね縄の記録を見る'}),
});
export const AMANE_BULK_THRESH_SITE=Object.freeze({
  x:132,z:205,approachAxis:'x',approachDirection:1,approachMin:31,approachDepth:49,
});
export const AMANE_BULK_THRESH_TRAIL=Object.freeze([
  [316,185],[307,166],[285,162],[260,163],[236,167],[214,175],[193,185],[178,195],[170,205],
].map(Object.freeze));
export const AMANE_EXCAVATION_BULK_THRESH_FIND=Object.freeze({
  name:'千歯こきの鉄歯と粒受け箱',
  location:'アマネ星・麦干し場の西の共同脱穀場',
  intro:'干し場から続く轍は、広い作業場に着く。掘り出した横木には鉄の歯がくしのように並び、向こう側に粒を受ける大きな箱が置いてあった。',
  traces:[
    Object.freeze({label:'踏み板と鉄の歯を見る',text:'干した麦束は車でここに運び、縄をほどいた。台の下の踏み板を押さえると、穂を手前に引いても台がずれにくい。'}),
    Object.freeze({label:'麦束をほどいて穂をそろえる',text:'穂を歯のすき間に入れて茎を手前へ引くと、いくつもの穂から粒が外れて箱に落ちた。粒を取ったあとのわらは脇の台に積んだようだ。'}),
  ],
  record:'干し場から運んだ乾いた麦束を共同の脱穀場でほどいた。踏み板で台を押さえ、鉄の歯のすき間に穂を差し、茎をまとめて手前へ引いた。何本もの穂から外れた粒を下の箱で受け、わらは脇の台へ分けた。',
  clue:'受け箱のそばの荷車の跡が、脱穀場の南を回って西へ続いている。丸い羽根車の枠と、離れて置かれた二つの箱を目印に探そう。',
  related:Object.freeze({area:'seedRack',label:'麦束を干した横木と吊り縄の記録を見る'}),
});
export const AMANE_WINNOWING_SITE=Object.freeze({
  x:-63,z:246,approachAxis:'x',approachDirection:1,approachMin:30,approachDepth:49,
});
export const AMANE_WINNOWING_TRAIL=Object.freeze([
  [166,232],[146,241],[118,239],[88,236],[58,234],[28,235],[-1,238],[-20,242],[-25,246],
].map(Object.freeze));
export const AMANE_EXCAVATION_WINNOWING_FIND=Object.freeze({
  name:'唐箕の羽根車と二つの受け箱',
  location:'アマネ星・共同脱穀場の西の麦より場',
  intro:'受け箱から続く轍は、丸い胴と木のハンドルが残る作業場に着く。その口の先には、麦を落とす漏斗と二つの受け箱が並んでいた。',
  traces:[
    Object.freeze({label:'漏斗と二つの受け箱を見る',text:'脱穀を終えた麦は、まだ細かなわらくずが混じったまま荷車で麦より場へ運んだ。持ち手付きの浅い箱から、少しずつ落とすための漏斗に移したようだ。'}),
    Object.freeze({label:'麦とわらくずを漏斗に入れる',text:'手回しの羽根が横から風を送ると、重い麦粒は手前の箱に落ちた。軽いわらくずは風に押され、離れたかごに飛んだ。こうして同じ箱から来た麦とくずを分けていた。'}),
  ],
  record:'共同脱穀場の受け箱に落ちた麦を荷車で西の麦より場へ運んだ。混じったままの麦を漏斗から少しずつ落とし、手回しの唐箕で横から風を当てた。重い麦粒は近くの木箱で受け、風に飛ばされたわらくずは奥の編みかごに集めた。',
  clue:'麦粒の木箱を運んだ荷車の跡は、麦より場の南へ出て西に曲がっている。縁のすり減った木枡と、袋を開いたまま支える木の枠を探そう。',
  related:Object.freeze({area:'bulkThresh',label:'千歯こきの鉄歯と粒受け箱の記録を見る'}),
});
export const AMANE_GRAIN_BAG_SITE=Object.freeze({
  x:-257,z:248,approachAxis:'x',approachDirection:1,approachMin:30,approachDepth:49,
});
export const AMANE_GRAIN_BAG_TRAIL=Object.freeze([
  [-24,269],[-40,281],[-73,283],[-109,283],[-142,280],[-176,275],[-202,265],[-218,253],[-219,248],
].map(Object.freeze));
export const AMANE_EXCAVATION_GRAIN_BAG_FIND=Object.freeze({
  name:'麦の木枡とすり切り棒',
  location:'アマネ星・麦より場の西の袋詰め場',
  intro:'麦粒の木箱を運んだ跡は、作業台の前で止まっている。掘り出した木枡の縁はすり減り、脇には口を広げたまま袋を支える枠が残っていた。',
  traces:[
    Object.freeze({label:'木枡とすり切り棒を見る',text:'選り分けた麦粒は木箱ごと袋詰め場へ運んだ。木枡に少し多めに入れ、棒を縁に沿って引いて余った粒を受け皿に戻すと、毎回同じ量になる。'}),
    Object.freeze({label:'麦を枡に入れてすり切る',text:'すり切り二杯を一袋の目安にした。枠で袋の口を広げ、漏斗から麦を落とすとこぼれにくい。詰め終えた袋は枠から外し、口をひもでしばった。'}),
  ],
  record:'麦より場で選り分けた麦粒を木箱に入れて荷車で西の袋詰め場へ運んだ。木枡に盛り、縁に沿って棒を引いて余りを受け皿に戻した。すり切り二杯を漏斗から一袋に詰め、袋を枠から外して口をひもでしばった。',
  clue:'しばった袋を運んだ車輪の跡が、作業台の南を回って西へ続いている。太い柱を載せた石と、床まで上がる坂の跡を探そう。',
  related:Object.freeze({area:'winnowing',label:'唐箕の羽根車と二つの受け箱の記録を見る'}),
});
export const AMANE_GRAIN_STORE_SITE=Object.freeze({
  x:-446,z:248,approachAxis:'x',approachDirection:1,approachMin:34,approachDepth:51,
});
export const AMANE_GRAIN_STORE_TRAIL=Object.freeze([
  [-217,271],[-237,283],[-266,286],[-302,285],[-338,282],[-372,274],[-400,257],[-408,248],
].map(Object.freeze));
export const AMANE_EXCAVATION_GRAIN_STORE_FIND=Object.freeze({
  name:'高床の倉を支えた柱石と風窓の留め木',
  location:'アマネ星・袋詰め場の西の高床の麦倉',
  intro:'荷車の跡は、柱を載せた石が並ぶ倉跡へ続く。片側には小さな坂、石のそばには板戸を開けたまま押さえる留め木が残っていた。',
  traces:[
    Object.freeze({label:'柱石と床へ続く坂の跡を見る',text:'口をしばった麦袋を袋詰め場から荷車でこの倉へ運んだ。床を地面から持ち上げ、下に風が通るすき間をつくっていた。'}),
    Object.freeze({label:'麦袋を倉の入口まで運ぶ',text:'袋は壁から離し、すのこの上に置いた。空気が乾いた日には倉の左右の板戸を開け、湿気がこもらないようにした。雨の日には板戸を閉め、深いひさしでしぶきもよけた。'}),
  ],
  record:'袋詰め場から麦袋を荷車で西の高床の倉へ運んだ。袋は地面から離れた床のすのこに、壁との間を空けて置いた。乾いた日は左右の風窓を開け、湿った日は板戸を閉める。高い床と深いひさしで、地面の湿気や雨から麦を守った。',
  clue:'麦袋を持ち出した荷車の跡は、倉の南を回って西へ続く。石積みの高い水槽から延びる樋と、大きな軸を受けていた穴を探そう。',
  related:Object.freeze({area:'grainBag',label:'麦の木枡とすり切り棒の記録を見る'}),
});
export const AMANE_WATER_MILL_SITE=Object.freeze({
  x:-626,z:248,approachAxis:'x',approachDirection:1,approachMin:34,approachDepth:51,
});
export const AMANE_WATER_MILL_TRAIL=Object.freeze([
  [-385,251],[-385,273],[-385,294],[-415,294],[-454,293],[-488,292],[-524,288],[-556,279],[-580,264],[-587,249],
].map(Object.freeze));
export const AMANE_EXCAVATION_WATER_MILL_FIND=Object.freeze({
  name:'粉ひき水車の歯車と溝のある石臼',
  location:'アマネ星・高床の麦倉の西の水車小屋跡',
  intro:'倉から続く荷車の跡が、小屋跡の前で止まっている。石積みから樋が延び、その先には水車の軸を受けた穴と、溝のある丸い石が残っていた。',
  traces:[
    Object.freeze({label:'水の通り道と歯車を見る',text:'保管した麦は、粉にする分だけ袋で水車小屋へ運んだ。ためた雨水を樋から落とすと水車が回り、縦と横の歯車がかみ合って上の石臼を回した。'}),
    Object.freeze({label:'水門を開けて水車を回す',text:'麦粒を上の臼の穴へ少しずつ入れた。粒は回る石と下の石の間で砕かれ、溝を通って外へ出た。白い粉は臼のまわりの皿から木の樋へ流れ、手前の箱にたまった。'}),
  ],
  record:'高床の麦倉から、ひく分の麦を西の水車小屋へ運んだ。ためた雨水を樋に流して水車を回し、歯車で上の石臼に力を伝えた。上から入れた麦を二枚の石の間ですりつぶし、合わせ目から出た粉は木の樋を通して箱に受けた。',
  clue:'粉の受け箱を載せた荷車の跡が、小屋の東側から北へ続いている。浅い箱が二つ並び、その上に細かな網を張った木枠の跡がないか探そう。',
  related:Object.freeze({area:'grainStore',label:'高床の倉を支えた柱石と風窓の留め木の記録を見る'}),
});
export const AMANE_FLOUR_SIFT_SITE=Object.freeze({
  x:-522,z:149,approachAxis:'z',approachDirection:1,approachMin:32,approachDepth:49,
});
export const AMANE_FLOUR_SIFT_TRAIL=Object.freeze([
  [-569,251],[-560,233],[-550,213],[-539,198],[-525,190],
].map(Object.freeze));
export const AMANE_EXCAVATION_FLOUR_SIFT_FIND=Object.freeze({
  name:'粉ふるいの木枠と二つの受け箱',
  location:'アマネ星・水車小屋の北東の粉ふるい場',
  intro:'水車小屋からの轍は、低い作業台の前まで続いていた。掘り出した木枠の内側には細かな網を留めた跡があり、下と脇に浅い箱が残っていた。',
  traces:[
    Object.freeze({label:'網の木枠と二つの箱を見る',text:'石臼でひいた粉を箱に入れ、荷車で粉ふるい場へ運んだ。粉には麦の皮や、まだ粗い粒も混じっていた。木枠の網の上に載せて少しずつ分けたようだ。'}),
    Object.freeze({label:'ひいた粉を木枠の網へ入れる',text:'網の枠を前後にゆすると、細かい粉だけが下の箱へ落ちた。網に残った麦の皮と粗い粒は、枠を外して脇の箱に移した。'}),
  ],
  record:'水車小屋でひいた麦の粉を北東の粉ふるい場へ運んだ。網の木枠を前後にゆすって細かい粉を下の箱に集め、網に残った麦の皮や粗い粒は脇の箱に分けた。',
  clue:'細かい粉の箱を運んだ轍が、作業台の南から東へ折れている。浅く丸い鉢を置いた穴と、内側に横線のある小さな器を探そう。',
  related:Object.freeze({area:'waterMill',label:'粉ひき水車の歯車と溝のある石臼の記録を見る'}),
});
export const AMANE_DOUGH_SITE=Object.freeze({
  x:-363,z:138,approachAxis:'z',approachDirection:1,approachMin:32,approachDepth:51,
});
export const AMANE_DOUGH_TRAIL=Object.freeze([
  [-507,199],[-480,199],[-451,195],[-425,188],[-397,179],[-376,179],[-363,178],
].map(Object.freeze));
export const AMANE_EXCAVATION_DOUGH_FIND=Object.freeze({
  name:'こね鉢と水量をそろえる木の杯',
  location:'アマネ星・粉ふるい場の東の生地づくり場',
  intro:'ふるい場から続く轍の先に、丸い鉢を置いた作業台がある。粉が残る鉢の脇には、内側に横線を彫った木の杯が埋まっていた。',
  traces:[
    Object.freeze({label:'こね鉢と杯の横線を見る',text:'ふるった細かい粉を東の作業場へ運び、広い鉢へ入れた。杯の内側の横線を目印にすると、一度に使う水の量をそろえられた。'}),
    Object.freeze({label:'粉を鉢に入れ、目印まで水を量る',text:'量った水を二度に分けて粉に加えた。木べらで鉢の縁から湿った粉を寄せ、押しては折り返すうちに、ばらばらの粉がひとまとまりの生地になった。'}),
  ],
  record:'粉ふるい場から細かい粉を東の生地づくり場へ運んだ。こね鉢に粉を入れ、杯の内側の横線まで水を量った。水を少しずつ加え、木べらで寄せて押し、折り返して、ひとまとまりの生地にした。',
  clue:'こね鉢のそばに、布で包んだ生地を置ける浅い箱が残っている。作業場の南から続く石並びをたどり、低い石垣を回ると、低い作業台が見える。',
  related:Object.freeze({area:'flourSift',label:'粉ふるいの木枠と二つの受け箱の記録を見る'}),
});
export const AMANE_DOUGH_SHAPING_SITE=Object.freeze({
  x:-334,z:217,approachAxis:'z',approachDirection:1,approachMin:28,approachDepth:48,
});
export const AMANE_DOUGH_SHAPING_TRAIL=Object.freeze([
  [-376,178],[-383,198],[-384,225],[-384,250],[-360,255],[-334,254],
].map(Object.freeze));
export const AMANE_EXCAVATION_DOUGH_SHAPING_FIND=Object.freeze({
  name:'生地を分けるへらとのし棒',
  location:'アマネ星・生地づくり場の南の成形場',
  intro:'石並びの先に、間隔をそろえて短い線を彫った作業板が埋まっていた。傍らには幅の広いへらと、両端がすり減った木の棒がある。',
  traces:[
    Object.freeze({label:'作業板の二つの刻みを見る',text:'こねた生地を包んでここに運んだ。生地を長く伸ばして二つの刻みにへらを合わせると、大きさをそろえて三つに分けられた。'}),
    Object.freeze({label:'三つに分けた生地をのばす',text:'生地を離して並べ、一つずつのし棒を転がした。先に間を空けておくと、薄く広げても隣の生地とくっつかなかった。'}),
  ],
  record:'こねた生地を成形場に運び、作業板の刻みに合わせてへらで三つに分けた。生地同士がくっつかないよう間を空け、のし棒を転がして同じくらいの薄さに整えた。',
  clue:'成形場の南に、生地を運んだ道の平石が残っている。平石をたどり、すすで黒くなった低い石かまどを探そう。',
  related:Object.freeze({area:'dough',label:'こね鉢と水量をそろえる木の杯の記録を見る'}),
});
export const AMANE_GRIDDLE_SITE=Object.freeze({
  x:-347,z:337,approachAxis:'z',approachDirection:-1,approachMin:29,approachDepth:48,
});
export const AMANE_GRIDDLE_TRAIL=Object.freeze([
  [-337,258],[-342,271],[-351,283],[-352,296],[-347,302],
].map(Object.freeze));
export const AMANE_EXCAVATION_GRIDDLE_FIND=Object.freeze({
  name:'焼き台の鉄板と返しべら',
  location:'アマネ星・成形場の南の共同焼き場',
  intro:'平石の先で、灰の中から平らな鉄板が出てきた。石かまどのそばには、先が薄くすり減った、柄の長いへらが残っている。',
  traces:[
    Object.freeze({label:'石かまどと長いへらを見る',text:'のばした生地は、布を敷いた浅い箱に重ならないように並べ、南の共同焼き場に運んだ。石かまどに火を入れ、鉄板が温まってから生地を一枚ずつ置いた。'}),
    Object.freeze({label:'生地の両面を焼く',text:'縁が乾いて表に小さなふくらみが出たら、へらを差し入れて裏返した。反対の面にも焼き色がつくまで待ち、焼けたらすき間のある木の台で冷ました。'}),
  ],
  record:'のばした生地を布敷きの箱で南の共同焼き場へ運んだ。石かまどで温めた鉄板に置き、返しべらで裏返して両面を焼いた。焼き上がりは蒸れないよう、すき間のある木の台に広げて冷ました。',
  clue:'すのこの脇から東へ、浅い箱を運んだ道が続いている。縁に白い石が並ぶ道の先で、低い分け台の跡を探そう。',
  related:Object.freeze({area:'doughShaping',label:'生地を分けるへらとのし棒の記録を見る'}),
});
export const AMANE_BAKED_SHARING_SITE=Object.freeze({
  x:-214,z:337,approachAxis:'z',approachDirection:-1,approachMin:28,approachDepth:47,
});
export const AMANE_BAKED_SHARING_TRAIL=Object.freeze([
  [-330,301],[-305,300],[-278,299],[-252,300],[-228,301],[-214,302],
].map(Object.freeze));
export const AMANE_EXCAVATION_BAKED_SHARING_FIND=Object.freeze({
  name:'刻みのある分け板とふた付きの小箱',
  location:'アマネ星・共同焼き場の東の分け台',
  intro:'白い石が並ぶ道の先に、ひさしを支えた柱の跡がある。低い台の上から、二本の刻みがある板と、ふたがぴたりと合う小箱が見つかった。',
  traces:[
    Object.freeze({label:'分け板の刻みと小箱を見る',text:'焼いた生地はすのこで冷ましてから、布敷きの浅い箱で東の分け台へ運んだ。分け板の刻みにへらを当てて、一枚を同じくらいの大きさに三つに分けた。'}),
    Object.freeze({label:'分けたものを皿と小箱に移す',text:'二つはその場に来た人の皿へ。一つは水番で来られなかった人のために、小箱へ入れてふたをした。あとからでも、同じ分だけ受け取れた。'}),
  ],
  record:'共同焼き場で冷ましたものを東の分け台へ運び、板の刻みを目印に三つに分けた。その場にいた二人には一皿ずつ渡し、水番に出ていた人の分はふた付きの小箱に入れて取り置いた。',
  clue:'小箱を届けた道は、分け台から東へ続いている。平石をたどり、水路のわきに小さな窓と棚のある詰め所を探そう。',
  related:Object.freeze({area:'griddle',label:'焼き台の鉄板と返しべらの記録を見る'}),
});
export const AMANE_WATER_WATCH_SITE=Object.freeze({
  x:-82,z:337,approachAxis:'z',approachDirection:-1,approachMin:28,approachDepth:47,
});
export const AMANE_WATER_WATCH_TRAIL=Object.freeze([
  [-199,300],[-176,300],[-151,299],[-127,300],[-103,301],[-82,302],
].map(Object.freeze));
export const AMANE_EXCAVATION_WATER_WATCH_FIND=Object.freeze({
  name:'水位の目盛り板と受け渡し棚',
  location:'アマネ星・分け台の東の水番の詰め所',
  intro:'水路のわきに、土に埋もれた目盛り板が立っている。隣の詰め所では、小窓の下の棚が道側と室内の両方に張り出していた。',
  traces:[
    Object.freeze({label:'詰め所の窓と水位の目盛りを見る',text:'水番は詰め所の横窓から水面を見て、板の横線で水の高さを確かめた。水がたまるとせき板を上げ、畑へ続く水路に必要な分を流した。'}),
    Object.freeze({label:'小窓から小箱を受け取る',text:'分け台から運んだ小箱は、ひさしの下の棚に置いた。水番は内側から小窓を開け、棚に沿って小箱を引き寄せた。持ち場にいながら、取り置きの一切れを受け取れた。'}),
  ],
  record:'水番は詰め所の横窓から目盛り板を見て、せき板で畑へ送る水を調整した。分け台からの小箱は道側の棚に届き、水番は室内から小窓を開けて引き寄せ、取り置きの分を受け取った。',
  clue:'せき板の先で、水路は詰め所の裏を回って東へ延びている。水路の北側の平石をたどり、畑へ向かう三本の溝と、順番の刻みがある板を探そう。',
  related:Object.freeze({area:'bakedSharing',label:'刻みのある分け板とふた付きの小箱の記録を見る'}),
});
export const AMANE_IRRIGATION_TURNS_SITE=Object.freeze({
  x:64,z:337,approachAxis:'x',approachDirection:-1,approachMin:42,approachDepth:62,
});
export const AMANE_IRRIGATION_TURNS_TRAIL=Object.freeze([
  [-76,300],[-48,299],[-31,300],[-31,321],[-30,341],[-20,348],[-4,350],[12,346],
].map(Object.freeze));
export const AMANE_IRRIGATION_FEED=Object.freeze([
  [AMANE_WATER_WATCH_SITE.x+2.35,.25,AMANE_WATER_WATCH_SITE.z+12.63],
  [-76.91,.244,355.39],[-61,.230,362],[-43,.213,364],[-22,.193,360],[-3,.175,353],[14,.160,345],[29,.157,338],[35,.153,337],
].map(Object.freeze));
export const AMANE_EXCAVATION_IRRIGATION_TURNS_FIND=Object.freeze({
  name:'水の順番を刻んだ板と三枚のせき板',
  location:'アマネ星・水番の詰め所の東の三つ又の分水場',
  intro:'詰め所から延びた水路は、小さな水だめに入っていた。出口は三つある。脇の板には、一つ、二つ、三つと増える刻みが残っている。',
  traces:[
    Object.freeze({label:'番の刻みと三つの出口を見る',text:'水番の詰め所から流した水を、ここでいったんためた。水が少ない日は、先に道からいちばん遠い奥の畑へ。その間、ほかの二つの出口は閉じておいた。'}),
    Object.freeze({label:'三つの畑に水を送る',text:'奥の畑への出口を閉じて、次は真ん中。最後に道沿いの手前の畑へ流した。ひとつずつ切り替えると、近い畑で水を使い切らず、奥まで届けられた。'}),
  ],
  record:'水番の詰め所から届いた水を分水場にためた。水が少ない日は、板の刻みに従って奥の畑、真ん中の畑、道沿いの畑の順にせき板を一枚ずつ上げた。畝まで水が届くたびに出口を閉じ、次の畑の分を残した。',
  clue:'奥の畑の東端では、三本の畝の先が一本の浅い溝に合わさっている。畑の南の平石を回り、溝が流れ込む石囲いを探そう。',
  related:Object.freeze({area:'waterWatch',label:'水位の目盛り板と受け渡し棚の記録を見る'}),
});
export const AMANE_REUSE_WATER_SITE=Object.freeze({
  x:182,z:345,approachAxis:'x',approachDirection:-1,approachMin:39,approachDepth:59,
});
export const AMANE_REUSE_WATER_TRAIL=Object.freeze([
  [13,349],[13,380],[38,381],[65,381],[92,379],[112,376],[122,365],[130,355],
].map(Object.freeze));
export const AMANE_REUSE_WATER_DRAIN=Object.freeze([
  [101.95,.149,354.10],[113,.148,354.25],[126,.146,354.70],[140,.144,357.91],
  [152,.142,354.83],[158,.140,351.54],
].map(Object.freeze));
export const AMANE_EXCAVATION_REUSE_WATER_FIND=Object.freeze({
  name:'畝水の受け場と木の栓',
  location:'アマネ星・奥の畑の東の水受け場',
  intro:'三本の畝を出た溝は、低い石囲いの中に入っていた。底に泥が残り、横の小さな取水口からは、さらに低い共同菜園へ細い水路が延びている。',
  traces:[
    Object.freeze({label:'畝の溝と石囲いを見比べる',text:'奥の畑で土にしみ込まずに残った水は、畝の端の溝を通って石囲いに集まった。流れがゆるくなると、運ばれた泥が底へ沈んだ。'}),
    Object.freeze({label:'畝の水が集まる様子を見る',text:'底より少し高い取水口から木の栓を外すと、上の水が低い共同菜園へ流れた。畑を通った水を捨てず、葉ものの畝にもう一度使っていた。'}),
  ],
  record:'奥の畑の畝を抜けた水は、三本の溝が合わさる先の石囲いに集まった。泥が底に沈んだあと、横の取水口の栓を外し、上の水を一段低い共同菜園の畝へ流して再利用した。',
  clue:'取水口から出た水路は、東にある共同菜園の畝につながっている。水受け場の南の平石を東へたどり、菜園の脇でかごを置いた低い台を探そう。',
  related:Object.freeze({area:'irrigationTurns',label:'水の順番を刻んだ板と三枚のせき板の記録を見る'}),
});
export const AMANE_GARDEN_HARVEST_SITE=Object.freeze({
  x:AMANE_REUSE_WATER_SITE.x+24.45,z:AMANE_REUSE_WATER_SITE.z+1.32,
  approachAxis:'z',approachDirection:1,approachMin:27,approachDepth:47,
});
export const AMANE_GARDEN_HARVEST_TRAIL=Object.freeze([
  [130,361],[133,378],[155,382],[179,382],[202,382],[211,378],
].map(Object.freeze));
const AMANE_GARDEN_HARVEST_MAP_POINT=Object.freeze({x:271,z:374});
export const AMANE_EXCAVATION_GARDEN_HARVEST_FIND=Object.freeze({
  name:'外葉を切った小刀と浅い竹かご',
  location:'アマネ星・水受け場の東の共同菜園',
  intro:'再利用した水が届く畝には、太い白い葉柄と幅の広い緑の葉を持つ葉ものが育っていた。菜園脇の低い台から、刃の短い小刀とかごの縁が出てきた。',
  traces:[
    Object.freeze({label:'畝と葉のつけ根を見る',text:'畑を通った水を畝に流して、白い茎の葉ものを育てた。大きく広がった外葉の間には、まだ小さな葉が集まっている。'}),
    Object.freeze({label:'大きな外葉から収穫する',text:'外側の大きな葉を、白い茎のつけ根近くで一枚ずつ切り、浅い竹かごに重ねた。根と中心の小さな葉を残すと、同じ株からまた葉を採れた。'}),
  ],
  record:'畝を通った水を共同菜園へ回し、太い白い茎と幅の広い緑の葉を持つ葉ものを育てた。外側の大きな葉を小刀で切って浅い竹かごに入れ、根と中心の若い葉を残して次の収穫につないだ。',
  clue:'葉を入れたかごを置いた台から、平石が東へ続いている。その先で、水がめの台と、真ん中に仕切りのある石の洗い槽を探そう。',
  related:Object.freeze({area:'reuseWater',label:'畝水の受け場と木の栓の記録を見る'}),
});
export const AMANE_LEAF_WASH_SITE=Object.freeze({
  x:AMANE_GARDEN_HARVEST_SITE.x+64.55,z:AMANE_GARDEN_HARVEST_SITE.z-2.32,
  approachAxis:'z',approachDirection:1,approachMin:22,approachDepth:44,
});
export const AMANE_LEAF_WASH_TRAIL=Object.freeze([
  [211,378],[228,384],[249,383],[262,378],[271,373],
].map(Object.freeze));
const AMANE_LEAF_WASH_MAP_POINT=Object.freeze({x:354,z:373});
export const AMANE_EXCAVATION_LEAF_WASH_FIND=Object.freeze({
  name:'二つに仕切った石の洗い槽と竹ざる',
  location:'アマネ星・共同菜園の東の洗い場',
  intro:'菜園から続く平石の先に、真ん中を石で仕切った浅い槽があった。片方の底には砂が残り、もう片方の上には水がめから伸びる竹の注ぎ口があった。',
  traces:[
    Object.freeze({label:'石の仕切りと二つの水口を見る',text:'畝を通った水は菜園へ。洗い場には別の水がめに汲んだ水を使った。石の仕切りで、土を落とす側とすすぐ側を分けていた。'}),
    Object.freeze({label:'ざるをゆすいで葉を洗う',text:'竹かごで運んだ葉をざるに移し、水の中でゆすって砂を落とす。ざるだけを引き上げて、隣の竹口から注ぐ水ですすいだ。葉はすのこで水を切った。'}),
  ],
  record:'共同菜園で採った葉ものは、浅い竹かごで東の洗い場へ運んだ。ざるごと槽の水でゆすって土を落とし、引き上げて、隣で水がめの水をかけてすすいだ。すのこで水を切り、使った水は足元の溝へ流した。',
  clue:'水切り台の先から、東へ平石が続いている。その先に、鍋を置いた丸い石かまどと、その隣の板が残っていないか探そう。',
  related:Object.freeze({area:'gardenHarvest',label:'外葉を切った小刀と浅い竹かごの記録を見る'}),
});
export const AMANE_LEAF_COOK_SITE=Object.freeze({
  x:343,z:324,approachAxis:'z',approachDirection:1,approachMin:22,approachDepth:44,
});
export const AMANE_LEAF_COOK_TRAIL=Object.freeze([
  [271,375],[290,380],[311,379],[329,373],[341,364],[342,355],
].map(Object.freeze));
const AMANE_LEAF_COOK_MAP_POINT=Object.freeze({x:445,z:352});
export const AMANE_EXCAVATION_LEAF_COOK_FIND=Object.freeze({
  name:'すすのついた土鍋と切り分け板',
  location:'アマネ星・洗い場の東の共同炊事場',
  intro:'洗い場から続く敷石の先、低い石かまどに土鍋が残っていた。隣の板には短い切り跡が並び、長い木のひしゃくが鍋のそばに横たわっていた。',
  traces:[
    Object.freeze({label:'板の切り跡と鍋を見る',text:'洗った葉ものをこの台で受け取り、太い白い茎を切り分けた。かたい茎は火が通るまで時間がかかる。薄い葉は熱い汁に入れるとすぐにしんなりする。'}),
    Object.freeze({label:'葉ものの汁を作る',text:'短く切った白い茎から煮て、やわらかくなったところへ葉を加えた。汁を木のひしゃくでよそい、共同焼き場で焼いた麦の薄焼きと一緒に出した。'}),
  ],
  record:'洗い場で水を切った葉ものを、東の共同炊事場へ運んだ。太い白い茎を先に煮て、あとから緑の葉を加えた。土鍋の汁を木のひしゃくでよそい、麦の薄焼きと一緒に食卓へ出した。',
  clue:'汁をよそった台の東側から、平石が長机の方へ延びている。底に丸いくぼみのある、取っ手付きの運び箱を探そう。',
  related:Object.freeze({area:'leafWash',label:'二つに仕切った石の洗い槽と竹ざるの記録を見る'}),
});
export const AMANE_MEAL_CARRY_SITE=Object.freeze({
  x:427,z:322,approachAxis:'z',approachDirection:1,approachMin:23,approachDepth:45,
});
export const AMANE_MEAL_CARRY_TRAIL=Object.freeze([
  [342,355],[357,371],[379,378],[405,374],[421,364],[427,355],
].map(Object.freeze));
const AMANE_MEAL_CARRY_MAP_POINT=Object.freeze({x:539,z:348});
export const AMANE_EXCAVATION_MEAL_CARRY_FIND=Object.freeze({
  name:'ふた付きの汁入れと取っ手のある運び箱',
  location:'アマネ星・共同炊事場の東の食事場',
  intro:'炊事場から続く平石は、低い長机の前で途切れている。土の下には汁入れのふたと、丸いくぼみと細長い仕切りがある木の運び箱が残っていた。',
  traces:[
    Object.freeze({label:'箱の底の丸いくぼみを見る',text:'丸いくぼみには器の底と同じ形の擦れ跡がある。脇の細長い仕切りには、乾いた麦の薄焼きを並べた跡がある。'}),
    Object.freeze({label:'汁と薄焼きが届いた食卓を見る',text:'汁入れをくぼみに収め、ふたを閉めてから取っ手のある箱で運んだ。畑仕事を終えた人たちは長机を囲み、二つの椀に汁を分け、麦の薄焼きと食べた。'}),
  ],
  record:'炊事場の汁は、ふた付きの器を運び箱の丸いくぼみに収めて運んだ。麦の薄焼きは隣の仕切りに並べた。食事場の長机に着いてからふたを開け、畑仕事を終えた人たちが椀に分けて食べた。',
  clue:'長机の東から続く平石に、青緑の焼き物の欠片が落ちている。欠片を目印に、器を置く低い修繕台を探そう。',
  related:Object.freeze({area:'leafCook',label:'すすのついた土鍋と切り分け板の記録を見る'}),
});
export const AMANE_CERAMIC_REPAIR_SITE=Object.freeze({
  x:506,z:309,approachAxis:'z',approachDirection:1,approachMin:22,approachDepth:47,
});
export const AMANE_CERAMIC_REPAIR_TRAIL=Object.freeze([
  [427,355],[447,362],[472,361],[489,355],[504,342],
].map(Object.freeze));
const AMANE_CERAMIC_REPAIR_MAP_POINT=Object.freeze({x:628,z:332});
export const AMANE_EXCAVATION_CERAMIC_REPAIR_FIND=Object.freeze({
  name:'割れた汁椀と二つのかすがい',
  location:'アマネ星・食事場の東の器の修繕台',
  intro:'平石の先で、食事場の椀と同じ青緑の焼き物が見つかった。割れた縁には小さな穴があり、そばに曲がった金具が二つ落ちている。',
  traces:[
    Object.freeze({label:'椀の模様と小さな穴を見る',text:'青緑の縁に白い線が入っている。この線と割れ目の形を合わせると、二つの割れ目に、金具を入れる小さな穴が一対ずつ並ぶ。'}),
    Object.freeze({label:'金具で継ぎ直した椀を見る',text:'割れ目をまたぐ金具をかすがいという。欠片を合わせてから、外側の穴に金具の両端を入れて留めた。継いだ椀には、乾いた木札が残っていた。'}),
  ],
  record:'食事場で欠けた椀を、東の修繕台へ運んだ。縁の線と割れ目を合わせ、外側の穴に二つのかすがいをはめて留めた。継いだ椀には乾いた木札を入れ、道具のそばで使い続けた。',
  clue:'木札には丸、三角、四角の刻みがある。修繕台の東へ続く平石をたどり、同じ印のある棚を探そう。',
  related:Object.freeze({area:'mealCarry',label:'ふた付きの汁入れと取っ手のある運び箱の記録を見る'}),
});
export const AMANE_TOOL_LOAN_RACK_SITE=Object.freeze({
  x:584,z:307,approachAxis:'z',approachDirection:1,approachMin:22,approachDepth:45,
});
export const AMANE_TOOL_LOAN_RACK_TRAIL=Object.freeze([
  [504,342],[521,355],[544,356],[565,350],[582,339],
].map(Object.freeze));
const AMANE_TOOL_LOAN_RACK_MAP_POINT=Object.freeze({x:722,z:329});
export const AMANE_EXCAVATION_TOOL_LOAN_RACK_FIND=Object.freeze({
  name:'道具の形が残る棚と貸し出し札',
  location:'アマネ星・器の修繕台の東の共同道具場',
  intro:'修繕台から東へ進むと、三つの場所に仕切られた棚が出てきた。手前には木槌と錐があり、棚と木札には同じ三種類の印が刻んである。',
  traces:[
    Object.freeze({label:'棚の擦れ跡と木札を見る',text:'丸の木槌、三角のかんな、四角の錐。棚には道具を戻す場所があり、借りた道具の札は、空いた場所の下に掛けた。'}),
    Object.freeze({label:'戻った道具と貸し出し札を確かめる',text:'木槌と錐は棚へ戻った。かんなの場所だけが空いていたので、三角の札をそこに掛けた。離れた作業場で使われている間も、棚を見れば分かった。'}),
  ],
  record:'修繕で使う道具を集落で共有し、棚の印と木札をそろえた。丸の木槌と四角の錐が戻り、三角のかんなは貸し出し中だった。空いた場所に札を掛けて、どの道具が出ているか伝えた。',
  clue:'かんなを借りた人は、道具小屋の引き戸を直しに向かった。棚の東を回って北へ平石をたどり、三角印のかんなと、敷居に擦れ跡の残る戸を探そう。',
  related:Object.freeze({area:'ceramicRepair',label:'割れた汁椀と二つのかすがいの記録を見る'}),
});
export const AMANE_PLANED_DOOR_SITE=Object.freeze({
  x:605,z:241,approachAxis:'z',approachDirection:1,approachMin:22,approachDepth:47,
});
export const AMANE_PLANED_DOOR_TRAIL=Object.freeze([
  [582,339],[605,346],[621,333],[625,311],[623,291],[609,274],
].map(Object.freeze));
const AMANE_PLANED_DOOR_MAP_POINT=Object.freeze({x:712,z:236});
export const AMANE_EXCAVATION_PLANED_DOOR_FIND=Object.freeze({
  name:'削り跡のある引き戸と三角印のかんな',
  location:'アマネ星・共同道具場の北東の道具小屋',
  intro:'三角が刻まれたかんなが、小屋の低い作業台に残っていた。引き戸は開く途中で止まる。敷居の溝に、木肌が白く出た擦れ跡があった。',
  traces:[
    Object.freeze({label:'引き戸と敷居の擦れ跡を見る',text:'戸の下には、雨のあとにふくらんだところがある。戸を少し開けると、そこが敷居の継ぎ目に当たる。上の溝には新しい擦れ跡が見当たらない。'}),
    Object.freeze({label:'削った引き戸を開けてみる',text:'借りたかんなで、戸の下の当たる部分を薄く削った。戸を溝へ戻すと、敷居の継ぎ目を越えて、道具小屋の戸が最後まで開いた。'}),
  ],
  record:'共同道具場から借りた三角印のかんなで、小屋の引き戸を直した。雨のあとにふくらんで敷居に当たったところを薄く削り、戸を戻すと最後まで開くようになった。',
  clue:'開いた引き戸を通って小屋の奥へ。借りたかんなを返す前に刃を手入れした、木桶と二枚の砥石を探そう。',
  related:Object.freeze({area:'toolLoanRack',label:'道具の形が残る棚と貸し出し札の記録を見る'}),
});
export const AMANE_PLANED_DOOR_SCALE=6;
export const AMANE_PLANED_DOOR_HUT=Object.freeze({x:AMANE_PLANED_DOOR_SITE.x+9.6,z:AMANE_PLANED_DOOR_SITE.z});
export const AMANE_BLADE_CARE_SITE=Object.freeze({
  x:AMANE_PLANED_DOOR_SITE.x+5,z:AMANE_PLANED_DOOR_SITE.z-58,
  approachAxis:'z',approachDirection:1,approachMin:20,approachDepth:34,
});
const AMANE_BLADE_CARE_MAP_POINT=Object.freeze({x:615,z:245});
export const AMANE_EXCAVATION_BLADE_CARE_FIND=Object.freeze({
  name:'水を張る木桶と二枚の砥石',
  location:'アマネ星・開いた道具小屋の奥の研ぎ台',
  intro:'開いた引き戸の奥で、浅い木桶と、表面のきめが違う二枚の石が見つかった。台の端には刃を拭いた布が残っている。',
  traces:[
    Object.freeze({label:'砥石と水桶を見比べる',text:'三角印のかんなから刃を外し、水でぬらした中砥石に、斜めに削られた面を当てて研いだ。研ぐと、反対側の刃先に「かえり」という小さな引っかかりが出る。'}),
    Object.freeze({label:'研いだ刃を拭いて台に戻す',text:'きめの細かい仕上げの砥石に裏を平らに当て、表と裏を交互に研いで引っかかりを取った。水気を布で拭いてから、刃をかんなの木の台に差し戻した。'}),
  ],
  record:'借りた三角印のかんなを返す前に、小屋の奥で刃を手入れした。中砥石で刃を整え、仕上げの砥石で刃先の「かえり」を取った。刃の水気を拭いて木の台に戻し、次の人が使えるようにした。',
  clue:'研いだ三角印のかんなを持って、来た道を共同道具場まで戻ろう。棚の右脇に、同じ印がある低い台が埋まっている。',
  related:Object.freeze({area:'planedDoor',label:'削り跡のある引き戸と三角印のかんなの記録を見る'}),
});
export const AMANE_BLADE_RETURN_SITE=Object.freeze({
  x:609,z:305,approachAxis:'x',approachDirection:1,approachMin:22,approachDepth:48,
});
const AMANE_BLADE_RETURN_MAP_POINT=Object.freeze({x:554,z:285});
export const AMANE_EXCAVATION_BLADE_RETURN_FIND=Object.freeze({
  name:'かんなの返し台と裏に白い筋のある木札',
  location:'アマネ星・共同道具場の棚の右脇',
  intro:'棚の右脇から、三角の刻みがある低い台が出てきた。奥には木札を差す細い溝があり、溝の縁だけがすり減っている。',
  traces:[
    Object.freeze({label:'返し台のくぼみを調べる',text:'三角印は、研いだかんなの印と同じだ。台のくぼみに刃を合わせれば、刃先を木に当てずに置ける。棚にはまだ貸し出しの札が掛かっている。'}),
    Object.freeze({label:'研いだかんなを三角の台に戻す',text:'貸し出しの掛け棒から三角の札を外し、裏の白い二本線が見えるよう台の溝へ差した。次の人は白い線を見て、手入れの済んだかんなを借りられると分かった。'}),
  ],
  record:'研いだ三角印のかんなを、刃が台に当たらないくぼみへ戻した。貸し出しの掛け棒から同じ印の札を外し、裏の白い二本線を外へ向けて台の溝に差した。返しに来た人と次に借りる人は、顔を合わせなくても札と道具で受け渡しができた。',
  clue:'白い二本線を見て、次の人がかんなを借りていった。返し台の東から、削りくずが落ちた平石を北へたどって、板を置いた作業台を探そう。',
  related:Object.freeze({area:'bladeCare',label:'水を張る木桶と二枚の砥石の記録を見る'}),
});
export const AMANE_BENCH_BOARD_SITE=Object.freeze({
  x:690,z:255,approachAxis:'z',approachDirection:1,approachMin:25,approachDepth:46,
});
export const AMANE_BENCH_BOARD_TRAIL=Object.freeze([
  [641,311],[652,314],[664,311],[676,303],[686,293],[690,280],
].map(Object.freeze));
const AMANE_BENCH_BOARD_MAP_POINT=Object.freeze({x:680,z:376});
export const AMANE_EXCAVATION_BENCH_BOARD_FIND=Object.freeze({
  name:'かんなで仕上げた腰掛け板と二つの留め栓',
  location:'アマネ星・共同道具場の東の荷運びの休み場',
  intro:'平石の先に、長い板を載せた作業台があった。板のざらついた面に木目が走り、両端には丸い穴が一つずつ開いている。奥の石の脚には、穴と同じ間隔で木の受けが残っていた。',
  traces:[
    Object.freeze({label:'板の木目と二つの穴を見る',text:'板の端から端へ木目が延びている。両端の穴は、奥にある石の脚の上の受けと重なる。近くには荷物を下ろした低い石もある。'}),
    Object.freeze({label:'かんなを当てる向きを選ぶ',text:'木目に沿って薄く削り、板の表をなめらかにした。二つの穴を受けに重ね、木の栓を差して板がずれないようにした。荷を運ぶ人たちは、隣の石に荷を下ろし、この板に腰を下ろした。'}),
  ],
  record:'白い二本線の札を見た次の借り手が、東の作業台で三角印のかんなを使った。木目に沿って長い板を薄く仕上げ、石の脚の上の木の受けに載せた。二つの穴に木の留め栓を差した腰掛けは、荷を運ぶ人の休み場になった。',
  clue:'腰掛けの脇にあった荷袋のひもに、ぎざぎざの木札が結んである。南東へ続く平石をたどり、札のもう片方を置いた織り場を探そう。',
  related:Object.freeze({area:'bladeReturn',label:'かんなの返し台と裏に白い筋のある木札の記録を見る'}),
});
export const AMANE_WEAVING_DELIVERY_SITE=Object.freeze({
  x:704,z:356,approachAxis:'z',approachDirection:-1,approachMin:25,approachDepth:48,
});
export const AMANE_WEAVING_DELIVERY_TRAIL=Object.freeze([
  [691,285],[694,296],[698,308],[702,317],[705,326],[704,331],
].map(Object.freeze));
const AMANE_WEAVING_DELIVERY_MAP_POINT=Object.freeze({x:717,z:431});
export const AMANE_EXCAVATION_WEAVING_DELIVERY_FIND=Object.freeze({
  name:'糸巻きの荷袋と二つに割った木札',
  location:'アマネ星・荷運びの休み場の南東にある織り場の受け渡し口',
  intro:'平石の先で、道に面した低い受け渡し台と、糸巻きを並べる仕切り棚を掘り出した。台のくぼみには、切り口の違う木札が二つ残っている。',
  traces:[
    Object.freeze({label:'荷袋の木札と受け渡し台を見る',text:'荷袋のひもには、割った木札の片方が結んである。台の札と切り口がぴたりと合えば、この織り場に届ける荷だと分かる。'}),
    Object.freeze({label:'相手の木札を探す',text:'ぎざぎざが合った。袋を開け、運んできた糸巻きが三つあることを受け手と確かめ、棚に並べた。渡し手は、合わさった木札を受け取りのしるしとして持ち帰った。'}),
  ],
  record:'腰掛けで休んだ荷運びの人は、織り場の受け渡し口に糸巻き三つを届けた。荷袋と受け渡し台の木札を合わせ、切り口で行き先を確かめた。糸巻きを棚に並べ、一組になった木札を渡し手が持ち帰った。',
  clue:'受け渡し棚の奥につづく敷石に、青い糸くずが引っかかっている。台の西側から裏へ回り、織り場の奥を調べよう。',
  related:Object.freeze({area:'benchBoard',label:'かんなで仕上げた腰掛け板と二つの留め栓の記録を見る'}),
});
export const AMANE_HANDLOOM_SITE=Object.freeze({
  x:674,z:416,approachAxis:'z',approachDirection:-1,approachMin:27,approachDepth:46,
});
export const AMANE_HANDLOOM_TRAIL=Object.freeze([
  [684,327],[671,332],[662,345],[658,362],[659,377],[667,386],[674,388],
].map(Object.freeze));
const AMANE_HANDLOOM_MAP_POINT=Object.freeze({x:610,z:434});
export const AMANE_EXCAVATION_HANDLOOM_FIND=Object.freeze({
  name:'木の織り機と織りかけの青い布',
  location:'アマネ星・受け渡し棚の裏手にある織り場の奥',
  intro:'棚の裏手で、糸を張る二本の軸と、細い隙間の並んだくし形の道具が見つかった。横には、青い糸を収める舟形の道具がある。',
  traces:[
    Object.freeze({label:'糸の通り道を調べる',text:'生成りの糸を必要な長さと本数にそろえ、奥の軸に巻いた。糸の端を、一本おきに別々の枠の目へ通した。さらにくし形の筬（おさ）に通し、手前の軸につないで張った。'}),
    Object.freeze({label:'織り機に糸をかけて試す',text:'舟形の杼（ひ）で、開いたすき間へ青いよこ糸を通す。上げるたて糸を入れ替えるたび、よこ糸がたて糸の上下を交互にくぐる。筬で一段ずつ寄せると、青い布になる。'}),
  ],
  record:'織り場に届いた生成りの糸をそろえて奥の軸に巻き、二つの枠の目と筬に通して手前の軸に張った。上げるたて糸を一段ごとに入れ替え、杼で青いよこ糸を往復させた。筬で糸の間を詰めると、一本ずつの糸が織り合わさって布になった。',
  clue:'織り機の足元に、布を外すための糸切りばさみが残っている。糸巻きを置いた台の脇から、敷石を西へたどると石の洗い場がありそうだ。',
  related:Object.freeze({area:'weavingDelivery',label:'糸巻きの荷袋と二つに割った木札の記録を見る'}),
});
export const AMANE_CLOTH_WASH_SITE=Object.freeze({
  x:574,z:423,approachAxis:'z',approachDirection:-1,approachMin:27,approachDepth:47,
});
export const AMANE_CLOTH_WASH_TRAIL=Object.freeze([
  [661,384],[648,386],[633,392],[616,394],[599,392],[582,392],[574,396],
].map(Object.freeze));
const AMANE_CLOTH_WASH_MAP_POINT=Object.freeze({x:514,z:443});
export const AMANE_EXCAVATION_CLOTH_WASH_FIND=Object.freeze({
  name:'青い布を洗った石桶と干し竿',
  location:'アマネ星・織り機の西にある石の洗い場',
  intro:'西の敷石の先で、水をためる浅い石桶が二つ出てきた。奥には木の竿を渡した跡があり、脚元の石に青い糸が残っている。',
  traces:[
    Object.freeze({label:'石桶と干し竿の跡を調べる',text:'幅のある石桶なら布を広げたまま水に入れられる。一つ目で織りくずを落とし、隣のきれいな水ですすいだ。干し竿には布を留める木の留め具が二つある。'}),
    Object.freeze({label:'布を織り機から外してみる',text:'布から少し離れたところでたて糸を切り、手前の軸の結び目をほどいた。布の端の糸を数本ずつ結んでから、石桶へ運んで洗い、すすいで竿に広げた。'}),
  ],
  record:'織り上がった青い布は、端の糸を残して織り機から外した。糸を束にして結び、ほつれを防いでから西の石桶で洗った。隣のきれいな水ですすぎ、布を竿に広げて留め、風に当てて乾かした。',
  clue:'干し竿の西へ続く敷石に、青い端切れが残っている。乾いた布を運んだ先で、裁ち板と小さな袋の跡を探そう。',
  related:Object.freeze({area:'handloom',label:'木の織り機と織りかけの青い布の記録を見る'}),
});
export const AMANE_CLOTH_TAILOR_SITE=Object.freeze({
  x:491,z:420,approachAxis:'z',approachDirection:-1,approachMin:25,approachDepth:46,
});
export const AMANE_CLOTH_TAILOR_TRAIL=Object.freeze([
  [552,387],[542,390],[530,387],[517,387],[505,392],[491,393],
].map(Object.freeze));
const AMANE_CLOTH_TAILOR_MAP_POINT=Object.freeze({x:413,z:436});
export const AMANE_EXCAVATION_CLOTH_TAILOR_FIND=Object.freeze({
  name:'裁ち板と留め栓を入れた青い巾着',
  location:'アマネ星・石の洗い場の西の仕立て場',
  intro:'敷石の先の低い台に、幅を測る木の定規と裁ちばさみが残っていた。近くには、留め栓を入れた小さな青い巾着が見つかった。',
  traces:[
    Object.freeze({label:'裁ち板に残る二本の線を見る',text:'内側の線は縫うところ。外側の線までは、布を折って縫うための余りが必要だ。長い布の残りは、破れを直すときのために取っておいた。'}),
    Object.freeze({label:'干した青い布を運び、巾着に仕立てる',text:'乾いた布を仕立て場へ運び、縫う線の外側で裁った。半分に折って折り目を底にし、両脇を縫った。袋の口を折って縫い、通したひもを絞ると、留め栓がこぼれにくくなった。'}),
  ],
  record:'干した青い布を西の仕立て場へ運んだ。縫い代を残して裁ち、底を折り目にして両脇を縫った。折って縫った口にひもを通すと、小さな木の留め栓を入れて運べる巾着になった。残った布は修繕用に取っておいた。',
  clue:'裁ち板の西にある二本のわだちに、小さな折れ栓が落ちている。青い巾着を運んだ跡をたどって、わだちの途切れる石敷きを探そう。',
  related:Object.freeze({area:'clothWash',label:'青い布を洗った石桶と干し竿の記録を見る'}),
});
export const AMANE_CART_SIDE_SITE=Object.freeze({
  x:404,z:421,approachAxis:'z',approachDirection:-1,approachMin:26,approachDepth:48,
});
export const AMANE_CART_SIDE_TRAIL=Object.freeze([
  [474,392],[460,389],[447,389],[430,388],[416,391],[404,394],
].map(Object.freeze));
const AMANE_CART_SIDE_MAP_POINT=Object.freeze({x:309,z:438});
export const AMANE_EXCAVATION_CART_SIDE_FIND=Object.freeze({
  name:'荷車の横板と取り替えた留め栓',
  location:'アマネ星・仕立て場の西の荷車直し場',
  intro:'二本のわだちが止まる石敷きを掘ると、横板の外れかけた荷車が出てきた。片側の支柱に、途中で折れた木の留め栓が詰まっている。',
  traces:[
    Object.freeze({label:'横板と支柱の穴を見る',text:'横板の下の支柱は、荷台の受け木を下まで貫いている。栓が折れた側だけ、横板を引くと支柱が浮く。受け木の下に出る穴に長い栓を通せば、横板は抜けない。'}),
    Object.freeze({label:'巾着の留め栓で横板を直す',text:'仕立て場から持ってきた巾着を開け、折れた栓を抜いて新しい栓に取り替えた。横板を揺すって抜けないことを確かめ、荷箱を載せられるようにした。'}),
  ],
  record:'仕立て場で作った青い巾着に木の留め栓を入れ、わだちの先の荷車直し場へ運んだ。横板の支柱に残った折れ栓を抜き、支柱を受け木の奥まで差した。下に出た穴に新しい栓を横から通すと、道がでこぼこでも横板が持ち上がらず、荷箱が落ちにくくなった。',
  clue:'荷箱のふたに、道を横切る溝と小さな板の印がある。荷車直し場の西へ続くわだちをたどり、道の脇に石が集まった所を探そう。',
  related:Object.freeze({area:'clothTailor',label:'裁ち板と留め栓を入れた青い巾着の記録を見る'}),
});
export const AMANE_CART_DRAIN_SITE=Object.freeze({
  x:317,z:420,approachAxis:'z',approachDirection:-1,approachMin:28,approachDepth:49,
});
export const AMANE_CART_DRAIN_TRAIL=Object.freeze([
  [389,421.8],[378,425],[365,435],[351,445.5],[340,445.5],[330.5,445.5],
].map(Object.freeze));
const AMANE_CART_DRAIN_MAP_POINT=Object.freeze({x:205,z:437});
export const AMANE_EXCAVATION_CART_DRAIN_FIND=Object.freeze({
  name:'荷車道の石溝と水をそらす板',
  location:'アマネ星・荷車直し場の西の石溝',
  intro:'二本のわだちの先で、道を横切る石溝と、少し離れた低い所に石だまりが見つかった。道の上手には、幅の狭い板を差し込める切れ目がある。',
  traces:[
    Object.freeze({label:'わだちと石溝を見比べる',text:'道の上手から流れた雨がわだちに集まり、荷車が通るたびにくぼみが深くなった。石溝の低い出口は、道から離れた石だまりにつながっている。'}),
    Object.freeze({label:'車輪の下に水が残らない仕組みを見る',text:'荷車で届けた板を差すと、上手から来た雨はわだちへ入らず石溝を通った。試し水が低い出口まで届いてから、車輪が通るところに平らな石のふたを戻した。'}),
  ],
  record:'荷車直し場から小さな板を箱で運び、道の上手の切れ目に差した。雨水はわだちに入らず、道の下の石溝を通って低い石だまりに抜けた。車輪が渡るところだけ平石をかぶせ、溝の両端は泥をさらえるように開けておいた。',
  clue:'出口の石だまりに、泥をぬぐった小さなかごの跡がある。低い出口から西へ続く平石をたどり、三つの印が残る手入れ台を探そう。',
  related:Object.freeze({area:'cartSide',label:'荷車の横板と取り替えた留め栓の記録を見る'}),
});
export const AMANE_DRAIN_CARE_SITE=Object.freeze({
  x:246,z:418,approachAxis:'z',approachDirection:-1,approachMin:25,approachDepth:46,
});
export const AMANE_DRAIN_CARE_TRAIL=Object.freeze([
  [304,438],[293,432],[283,416],[271,399],[257,389],[246,389],
].map(Object.freeze));
const AMANE_DRAIN_CARE_MAP_POINT=Object.freeze({x:108,z:437});
export const AMANE_EXCAVATION_DRAIN_CARE_FIND=Object.freeze({
  name:'雨上がりの巡回札と泥かき',
  location:'アマネ星・荷車道の西の手入れ台',
  intro:'石だまりから西へたどると、浅いかご、短い泥かき、三つの札が掘り出された。台には「水の出口をあけてから、上の口へ」と薄い刻みが残っている。',
  traces:[
    Object.freeze({label:'石だまり、平石、上の口の跡を見る',text:'低い石だまりには泥がたまり、真ん中の平石の下には枝が引っかかっていた。上の口には、流れきらなかった雨水の跡がある。出口を先にあけると、あとから動かした枝や泥を下で受けられる。'}),
    Object.freeze({label:'昔の巡回順を確かめる',text:'まず低い石だまりの泥をかごへ移し、次に平石の下から枝を抜いた。最後に上の口をさらい、道に戻る前に平石と道具を元へ戻した。'}),
  ],
  record:'雨のあとには、まず低い石だまりの泥をかごに取り、次に道の平石を上げて枝を外し、最後に上の口をさらった。通った順に巡回札を台へ戻せば、次の人にもどこまで手入れしたか伝わった。',
  related:Object.freeze({area:'cartDrain',label:'荷車道の石溝と水をそらす板の記録を見る'}),
});
export const AMANE_EXCAVATION_AREAS = Object.freeze({
  kitchen: Object.freeze({point:AMANE_EXCAVATION_SITE,find:AMANE_EXCAVATION_FIND,prefix:''}),
  rear: Object.freeze({point:AMANE_EXCAVATION_REAR_SITE,find:AMANE_EXCAVATION_REAR_FIND,prefix:'rear-'}),
  road: Object.freeze({point:AMANE_EXCAVATION_ROAD_SITE,find:AMANE_EXCAVATION_ROAD_FIND,prefix:'road-'}),
  settlement: Object.freeze({point:AMANE_EXCAVATION_SETTLEMENT_SITE,find:AMANE_EXCAVATION_SETTLEMENT_FIND,prefix:'settlement-'}),
  workshop: Object.freeze({point:AMANE_EXCAVATION_WORKSHOP_SITE,find:AMANE_EXCAVATION_WORKSHOP_FIND,prefix:'workshop-'}),
  tools: Object.freeze({point:AMANE_EXCAVATION_TOOL_SHED.entrance,findPoint:AMANE_EXCAVATION_TOOL_SHED.workbench,find:AMANE_EXCAVATION_TOOL_FIND,prefix:'tools-'}),
  axle: Object.freeze({point:AMANE_EXCAVATION_AXLE_SITE,find:AMANE_EXCAVATION_AXLE_FIND,prefix:'axle-'}),
  depot: Object.freeze({point:AMANE_EXCAVATION_DEPOT.crank,findPoint:AMANE_EXCAVATION_DEPOT.weighing,
    preparePoint:AMANE_EXCAVATION_DEPOT.weight,mapPoint:AMANE_EXCAVATION_DEPOT,find:AMANE_EXCAVATION_DEPOT_FIND,prefix:'depot-'}),
  granary: Object.freeze({point:AMANE_EXCAVATION_GRANARY.shelf,mapPoint:AMANE_EXCAVATION_GRANARY,
    find:AMANE_EXCAVATION_GRANARY_FIND,prefix:'granary-'}),
  sharing: Object.freeze({point:AMANE_EXCAVATION_SHARING_SITE,find:AMANE_EXCAVATION_SHARING_FIND,prefix:'sharing-'}),
  doorstep: Object.freeze({point:AMANE_EXCAVATION_DOORSTEP_SITE,find:AMANE_EXCAVATION_DOORSTEP_FIND,prefix:'doorstep-'}),
  relay: Object.freeze({point:AMANE_EXCAVATION_RELAY_SITE,find:AMANE_EXCAVATION_RELAY_FIND,prefix:'relay-'}),
  pulley: Object.freeze({point:AMANE_EXCAVATION_PULLEY_SITE,find:AMANE_EXCAVATION_PULLEY_FIND,prefix:'pulley-'}),
  chute: Object.freeze({point:AMANE_EXCAVATION_CHUTE_SITE,find:AMANE_EXCAVATION_CHUTE_FIND,prefix:'chute-'}),
  turntable: Object.freeze({point:AMANE_EXCAVATION_TURNTABLE_SITE,find:AMANE_EXCAVATION_TURNTABLE_FIND,prefix:'turntable-'}),
  dispatch: Object.freeze({point:AMANE_EXCAVATION_DISPATCH_SITE,find:AMANE_EXCAVATION_DISPATCH_FIND,prefix:'dispatch-'}),
  windbreak: Object.freeze({point:AMANE_EXCAVATION_WINDBREAK.entrance,findPoint:AMANE_EXCAVATION_WINDBREAK.bay,find:AMANE_EXCAVATION_WINDBREAK_FIND,prefix:'windbreak-'}),
  cartRise: Object.freeze({point:AMANE_CART_RISE.site,find:AMANE_EXCAVATION_CART_RISE_FIND,prefix:'cart-rise-'}),
  sackReturn: Object.freeze({point:AMANE_EXCAVATION_SACK_RETURN_SITE,find:AMANE_EXCAVATION_SACK_RETURN_FIND,prefix:'sack-return-'}),
  loanShelf: Object.freeze({point:AMANE_EXCAVATION_LOAN_SHELF_SITE,find:AMANE_EXCAVATION_LOAN_SHELF_FIND,prefix:'loan-shelf-'}),
  windStation: Object.freeze({point:AMANE_EAST_TERRACE.site,find:AMANE_EXCAVATION_WIND_STATION_FIND,prefix:'wind-station-'}),
  windSignal: Object.freeze({point:AMANE_WIND_SIGNAL_SITE,find:AMANE_EXCAVATION_WIND_SIGNAL_FIND,prefix:'wind-signal-'}),
  windCheck: Object.freeze({point:AMANE_WIND_CHECK_SITE,find:AMANE_EXCAVATION_WIND_CHECK_FIND,prefix:'wind-check-'}),
  loadTie: Object.freeze({point:AMANE_LOAD_TIE_SITE,find:AMANE_EXCAVATION_LOAD_TIE_FIND,prefix:'load-tie-'}),
  cartFork: Object.freeze({point:AMANE_CART_FORK_SITE,find:AMANE_EXCAVATION_CART_FORK_FIND,prefix:'cart-fork-'}),
  cartLanding: Object.freeze({point:AMANE_CART_LANDING_SITE,find:AMANE_EXCAVATION_CART_LANDING_FIND,prefix:'cart-landing-'}),
  dryShed: Object.freeze({point:AMANE_DRY_SHED_SITE,find:AMANE_EXCAVATION_DRY_SHED_FIND,prefix:'dry-shed-'}),
  dryLedger: Object.freeze({point:AMANE_DRY_LEDGER_SITE,find:AMANE_EXCAVATION_DRY_LEDGER_FIND,prefix:'dry-ledger-'}),
  grainOutlet: Object.freeze({point:AMANE_GRAIN_OUTLET_SITE,
    mapPoint:Object.freeze({x:AMANE_GRAIN_OUTLET_SITE.x+24,z:AMANE_GRAIN_OUTLET_SITE.z}),
    find:AMANE_EXCAVATION_GRAIN_OUTLET_FIND,prefix:'grain-outlet-'}),
  grainReserve: Object.freeze({point:AMANE_GRAIN_RESERVE_SITE,find:AMANE_EXCAVATION_GRAIN_RESERVE_FIND,prefix:'grain-reserve-'}),
  snowSled: Object.freeze({point:AMANE_SNOW_SLED_SITE,
    mapPoint:Object.freeze({x:AMANE_SNOW_SLED_SITE.x+31,z:AMANE_SNOW_SLED_SITE.z+20}),
    find:AMANE_EXCAVATION_SNOW_SLED_FIND,prefix:'snow-sled-'}),
  handMill: Object.freeze({point:AMANE_HAND_MILL_SITE,
    mapPoint:Object.freeze({x:AMANE_HAND_MILL_SITE.x-2,z:AMANE_HAND_MILL_SITE.z+34}),
    find:AMANE_EXCAVATION_HAND_MILL_FIND,prefix:'hand-mill-'}),
  breadOven: Object.freeze({point:AMANE_BREAD_OVEN_SITE,
    mapPoint:Object.freeze({x:AMANE_BREAD_OVEN_SITE.x+24,z:AMANE_BREAD_OVEN_SITE.z+34}),
    find:AMANE_EXCAVATION_BREAD_OVEN_FIND,prefix:'bread-oven-'}),
  ridgeLookout: Object.freeze({point:AMANE_RIDGE_LOOKOUT.entrance,findPoint:AMANE_RIDGE_LOOKOUT.board,
    mapPoint:AMANE_RIDGE_LOOKOUT.board,find:AMANE_EXCAVATION_RIDGE_LOOKOUT_FIND,prefix:'ridge-lookout-'}),
  quarry: Object.freeze({point:AMANE_QUARRY_SITE,find:AMANE_EXCAVATION_QUARRY_FIND,prefix:'quarry-'}),
  stoneBridge: Object.freeze({point:AMANE_STONE_BRIDGE.winch,preparePoint:AMANE_STONE_BRIDGE.winch,
    findPoint:AMANE_STONE_BRIDGE.farMarker,mapPoint:Object.freeze({x:AMANE_STONE_BRIDGE.x,
      z:(AMANE_STONE_BRIDGE.northLip+AMANE_STONE_BRIDGE.southLip)/2}),
    find:AMANE_EXCAVATION_STONE_BRIDGE_FIND,prefix:'stone-bridge-'}),
  stoneSort: Object.freeze({point:AMANE_STONE_SORT_SITE,find:AMANE_EXCAVATION_STONE_SORT_FIND,prefix:'stone-sort-'}),
  stoneCorner: Object.freeze({point:AMANE_STONE_CORNER_SITE,find:AMANE_EXCAVATION_STONE_CORNER_FIND,prefix:'stone-corner-'}),
  seedWheel: Object.freeze({point:AMANE_SEED_WHEEL_SITE,find:AMANE_EXCAVATION_SEED_WHEEL_FIND,prefix:'seed-wheel-'}),
  farmWater: Object.freeze({point:AMANE_FARM_WATER_SITE,find:AMANE_EXCAVATION_FARM_WATER_FIND,prefix:'farm-water-'}),
  rainCatchment: Object.freeze({point:AMANE_RAIN_CATCHMENT_SITE,find:AMANE_EXCAVATION_RAIN_CATCHMENT_FIND,
    prefix:'rain-catchment-'}),
  mudDrying: Object.freeze({point:AMANE_MUD_DRYING_SITE,find:AMANE_EXCAVATION_MUD_DRYING_FIND,prefix:'mud-drying-'}),
  clayRepair: Object.freeze({point:AMANE_CLAY_REPAIR_SITE,find:AMANE_EXCAVATION_CLAY_REPAIR_FIND,prefix:'clay-repair-'}),
  seedStorage: Object.freeze({point:AMANE_SEED_STORAGE_SITE,find:AMANE_EXCAVATION_SEED_STORAGE_FIND,prefix:'seed-storage-'}),
  seedThreshing: Object.freeze({point:AMANE_SEED_THRESHING_SITE,find:AMANE_EXCAVATION_SEED_THRESHING_FIND,prefix:'seed-threshing-'}),
  seedDelivery: Object.freeze({point:AMANE_SEED_DELIVERY_SITE,find:AMANE_EXCAVATION_SEED_DELIVERY_FIND,prefix:'seed-delivery-'}),
  seedSowing: Object.freeze({point:AMANE_SEED_SOWING_SITE,find:AMANE_EXCAVATION_SEED_SOWING_FIND,prefix:'seed-sowing-'}),
  seedWater: Object.freeze({point:AMANE_SEED_WATER_SITE,find:AMANE_EXCAVATION_SEED_WATER_FIND,prefix:'seed-water-'}),
  seedTending: Object.freeze({point:AMANE_SEED_TENDING_SITE,find:AMANE_EXCAVATION_SEED_TENDING_FIND,prefix:'seed-tending-'}),
  seedHarvest: Object.freeze({point:AMANE_SEED_HARVEST_SITE,find:AMANE_EXCAVATION_SEED_HARVEST_FIND,prefix:'seed-harvest-'}),
  seedRack: Object.freeze({point:AMANE_SEED_RACK_SITE,find:AMANE_EXCAVATION_SEED_RACK_FIND,prefix:'seed-rack-'}),
  bulkThresh: Object.freeze({point:AMANE_BULK_THRESH_SITE,find:AMANE_EXCAVATION_BULK_THRESH_FIND,prefix:'bulk-thresh-'}),
  winnowing: Object.freeze({point:AMANE_WINNOWING_SITE,find:AMANE_EXCAVATION_WINNOWING_FIND,prefix:'winnowing-'}),
  grainBag: Object.freeze({point:AMANE_GRAIN_BAG_SITE,find:AMANE_EXCAVATION_GRAIN_BAG_FIND,prefix:'grain-bag-'}),
  grainStore: Object.freeze({point:AMANE_GRAIN_STORE_SITE,find:AMANE_EXCAVATION_GRAIN_STORE_FIND,prefix:'grain-store-'}),
  waterMill: Object.freeze({point:AMANE_WATER_MILL_SITE,find:AMANE_EXCAVATION_WATER_MILL_FIND,prefix:'water-mill-'}),
  flourSift: Object.freeze({point:AMANE_FLOUR_SIFT_SITE,find:AMANE_EXCAVATION_FLOUR_SIFT_FIND,prefix:'flour-sift-'}),
  dough: Object.freeze({point:AMANE_DOUGH_SITE,find:AMANE_EXCAVATION_DOUGH_FIND,prefix:'dough-'}),
  doughShaping: Object.freeze({point:AMANE_DOUGH_SHAPING_SITE,find:AMANE_EXCAVATION_DOUGH_SHAPING_FIND,prefix:'dough-shaping-'}),
  griddle: Object.freeze({point:AMANE_GRIDDLE_SITE,find:AMANE_EXCAVATION_GRIDDLE_FIND,prefix:'griddle-'}),
  bakedSharing: Object.freeze({point:AMANE_BAKED_SHARING_SITE,find:AMANE_EXCAVATION_BAKED_SHARING_FIND,prefix:'baked-sharing-'}),
  waterWatch: Object.freeze({point:AMANE_WATER_WATCH_SITE,find:AMANE_EXCAVATION_WATER_WATCH_FIND,prefix:'water-watch-'}),
  irrigationTurns: Object.freeze({point:AMANE_IRRIGATION_TURNS_SITE,find:AMANE_EXCAVATION_IRRIGATION_TURNS_FIND,prefix:'irrigation-turns-'}),
  reuseWater: Object.freeze({point:AMANE_REUSE_WATER_SITE,find:AMANE_EXCAVATION_REUSE_WATER_FIND,prefix:'reuse-water-'}),
  gardenHarvest: Object.freeze({point:AMANE_GARDEN_HARVEST_SITE,mapPoint:AMANE_GARDEN_HARVEST_MAP_POINT,
    find:AMANE_EXCAVATION_GARDEN_HARVEST_FIND,prefix:'garden-harvest-'}),
  leafWash: Object.freeze({point:AMANE_LEAF_WASH_SITE,mapPoint:AMANE_LEAF_WASH_MAP_POINT,
    find:AMANE_EXCAVATION_LEAF_WASH_FIND,prefix:'leaf-wash-'}),
  leafCook: Object.freeze({point:AMANE_LEAF_COOK_SITE,mapPoint:AMANE_LEAF_COOK_MAP_POINT,
    find:AMANE_EXCAVATION_LEAF_COOK_FIND,prefix:'leaf-cook-'}),
  mealCarry: Object.freeze({point:AMANE_MEAL_CARRY_SITE,mapPoint:AMANE_MEAL_CARRY_MAP_POINT,
    find:AMANE_EXCAVATION_MEAL_CARRY_FIND,prefix:'meal-carry-'}),
  ceramicRepair: Object.freeze({point:AMANE_CERAMIC_REPAIR_SITE,mapPoint:AMANE_CERAMIC_REPAIR_MAP_POINT,
    find:AMANE_EXCAVATION_CERAMIC_REPAIR_FIND,prefix:'ceramic-repair-'}),
  toolLoanRack: Object.freeze({point:AMANE_TOOL_LOAN_RACK_SITE,mapPoint:AMANE_TOOL_LOAN_RACK_MAP_POINT,
    find:AMANE_EXCAVATION_TOOL_LOAN_RACK_FIND,prefix:'tool-loan-rack-'}),
  planedDoor: Object.freeze({point:AMANE_PLANED_DOOR_SITE,mapPoint:AMANE_PLANED_DOOR_MAP_POINT,
    find:AMANE_EXCAVATION_PLANED_DOOR_FIND,prefix:'planed-door-'}),
  bladeCare: Object.freeze({point:AMANE_BLADE_CARE_SITE,mapPoint:AMANE_BLADE_CARE_MAP_POINT,
    find:AMANE_EXCAVATION_BLADE_CARE_FIND,prefix:'blade-care-'}),
  bladeReturn: Object.freeze({point:AMANE_BLADE_RETURN_SITE,preparePoint:AMANE_BLADE_CARE_SITE,
    mapPoint:AMANE_BLADE_RETURN_MAP_POINT,find:AMANE_EXCAVATION_BLADE_RETURN_FIND,prefix:'blade-return-'}),
  benchBoard: Object.freeze({point:AMANE_BENCH_BOARD_SITE,mapPoint:AMANE_BENCH_BOARD_MAP_POINT,
    find:AMANE_EXCAVATION_BENCH_BOARD_FIND,prefix:'bench-board-'}),
  weavingDelivery: Object.freeze({point:AMANE_WEAVING_DELIVERY_SITE,mapPoint:AMANE_WEAVING_DELIVERY_MAP_POINT,
    find:AMANE_EXCAVATION_WEAVING_DELIVERY_FIND,prefix:'weaving-delivery-'}),
  handloom: Object.freeze({point:AMANE_HANDLOOM_SITE,mapPoint:AMANE_HANDLOOM_MAP_POINT,
    find:AMANE_EXCAVATION_HANDLOOM_FIND,prefix:'handloom-'}),
  clothWash: Object.freeze({point:AMANE_CLOTH_WASH_SITE,mapPoint:AMANE_CLOTH_WASH_MAP_POINT,
    find:AMANE_EXCAVATION_CLOTH_WASH_FIND,prefix:'cloth-wash-'}),
  clothTailor: Object.freeze({point:AMANE_CLOTH_TAILOR_SITE,mapPoint:AMANE_CLOTH_TAILOR_MAP_POINT,
    find:AMANE_EXCAVATION_CLOTH_TAILOR_FIND,prefix:'cloth-tailor-'}),
  cartSide: Object.freeze({point:AMANE_CART_SIDE_SITE,mapPoint:AMANE_CART_SIDE_MAP_POINT,
    find:AMANE_EXCAVATION_CART_SIDE_FIND,prefix:'cart-side-'}),
  cartDrain: Object.freeze({point:AMANE_CART_DRAIN_SITE,mapPoint:AMANE_CART_DRAIN_MAP_POINT,
    find:AMANE_EXCAVATION_CART_DRAIN_FIND,prefix:'cart-drain-'}),
  drainCare: Object.freeze({point:AMANE_DRAIN_CARE_SITE,mapPoint:AMANE_DRAIN_CARE_MAP_POINT,
    find:AMANE_EXCAVATION_DRAIN_CARE_FIND,prefix:'drain-care-'}),
});
export const AMANE_EXCAVATION_AREA_LIST = Object.freeze(Object.entries(AMANE_EXCAVATION_AREAS).map(Object.freeze));
export const AMANE_EXCAVATION_STEPS=Object.freeze(AMANE_EXCAVATION_AREA_LIST.flatMap(([,area],areaIndex)=>{
  const {prefix}=area;
  const steps=[
    {stage:prefix+'uncovered',areaIndex,site:area.point},
    {stage:prefix+'recorded',areaIndex,site:area.findPoint??area.point},
  ];
  if(area.preparePoint)steps.unshift({stage:prefix+'prepared',areaIndex,site:area.preparePoint});
  return steps.map(Object.freeze);
}));
export const AMANE_EXCAVATION_STAGES=Object.freeze(AMANE_EXCAVATION_STEPS.map(({stage})=>stage));

export function amaneExcavationState(stage, area) {
  const {prefix,preparePoint}=AMANE_EXCAVATION_AREAS[area];
  const start=AMANE_EXCAVATION_STAGES.indexOf(prefix+'uncovered');
  const progress=AMANE_EXCAVATION_STAGES.indexOf(stage)-start;
  if(progress===-2&&preparePoint)return 'prepare';
  if(progress< -1)return null;
  if (progress === -1) return 'dig';
  return progress === 0 ? 'uncovered' : 'recorded';
}

export function amaneExcavationRecords(stage) {
  return AMANE_EXCAVATION_AREA_LIST
    .filter(([area]) => amaneExcavationState(stage, area) === 'recorded')
    .map(([, {find}]) => find);
}

export function amaneExcavationPoint(area, activity) {
  if(activity==='prepare')return area.preparePoint;
  return activity==='dig'?area.point:area.findPoint??area.point;
}

export function atAmaneExcavation(x, z, site = AMANE_EXCAVATION_SITE, y = 0) {
  if(site.minimumY!==undefined&&!(y>=site.minimumY))return false;
  if(site.radius!==undefined){
    const dx=x-site.x,dz=z-site.z;
    const {halfX,halfZ,clearance}=site.edge;
    const overPit=Math.abs(dx)<halfX+clearance&&Math.abs(dz)<halfZ+clearance;
    return !overPit&&Math.hypot(dx,dz)<=site.radius;
  }
  const fromSide=site.approachAxis==='x';
  const along=fromSide?x-site.x:z-site.z;
  const across=fromSide?z-site.z:x-site.x;
  const distance=along*(site.approachDirection??1);
  return Math.abs(across)<=21&&distance>=(site.approachMin??17)&&distance<=(site.approachDepth??36);
}


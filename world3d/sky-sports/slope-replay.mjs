import {createHuntReplayVideo,createHuntReplayAudio} from '../assets/imasora-sliding-tag-hunt-video.mjs?v=slope121wr';

import {createFixedMovie} from './slope-mp4.mjs?v=121ws';

function landingMove(hit) {
  // On a fall the judge can retain the attempted rotation count.
  if (!hit?.clean || hit.fall) return '';
  const turns = [];
  if (hit.flip) turns.push((hit.flip < 0 ? '前' : '後ろ') + (hit.inverts > 1 ? hit.inverts : '') + '回転');
  if (hit.halves) turns.push((hit.direction > 0 ? '右' : '左') + hit.halves * 180 + '°');
  const hands = ['左手', '右手'].filter((_, i) => hit.gripTimes?.[i] >= .16);
  const grab = hands.length ? hands.join('・') + 'グラブ' : '';
  if (turns.length) return turns.join('＋') + (grab ? 'と' + grab : '');
  return grab || (hit.shift ? '空中で板をひねるシフティ' : '');
}

function sideways(hit) {
  if (!hit?.clean || hit.fall || hit.flip || !hit.halves) return '';
  if (hit.halves === 1) return '半回転';
  if (hit.halves === 2) return '一回転';
  return hit.halves * 180 + '°';
}

function describeJump(section, camera) {
  const {player, partner} = section;
  const pair = camera === 'pair';
  const hit = camera === 'partner' ? partner : pair ? player ?? partner : player;
  // Use the starts of these particular jumps, including on the small-wave route.
  const gap = pair && Number.isFinite(player?.turnStart) && Number.isFinite(partner?.turnStart)
    ? Math.abs(player.turnStart - partner.turnStart) : null;
  const diff = gap?.toFixed(2);
  const story = (rank, title) => ({rank, title});

  const failed = pair ? [player, partner].find(rider => rider?.fall) : hit?.fall ? hit : null;
  if (failed) {
    if (pair && player?.fall && partner?.fall)
      return story(6, 'ふたりそろって雲の上で転倒');
    const flip = failed.fall.flip;
    const move = flip ? (flip < 0 ? '前回転' : '後ろ回転') : Number.isFinite(failed.turnStart) ? '空中スピン' : '';
    if (move) return story(6, move + 'から着地で転倒');
    return story(6, '着地で雲に転んだ瞬間');
  }
  if (hit?.clean && hit.balance) {
    const spin = hit.flip ? (hit.flip < 0 ? '前回転' : '後ろ回転') : sideways(hit);
    if (spin) return story(7, spin + 'からぎりぎりの着地');
    return story(7, 'ぎりぎりで耐えた着地');
  }
  if (gap !== null && gap <= .12)
    return story(8, diff + '秒差の空中スピン');
  if (pair && player?.clean && partner?.clean && player.flip * partner.flip < 0)
    return story(6, '前回転と後ろ回転のペアジャンプ');
  const a = sideways(player), b = sideways(partner);
  if (pair && a && b && a !== b)
    return story(6, a + 'と' + b + 'のペアジャンプ');
  const figure = landingMove(hit);
  if (figure) {
    if (!hit.flip && !hit.halves && hit.gripTimes?.filter(t => t >= .16).length === 1) {
      const hand = hit.gripTimes[0] >= .16 ? '左手' : '右手';
      return story(4, '空中で決めた' + hand + 'グラブ');
    }
    return story(hit.mixedAxes ? 6 : 4, figure);
  }
  if (gap !== null)
    return story(3, '回り始めは' + diff + '秒差');
  if (hit?.clean) return story(2, '雲の上のジャンプ');
  return story(0, '雲のスロープスタイル');
}

export function replayStory(sections, index, camera) {
  if (index >= 0 && sections[index]) return describeJump(sections[index], camera);
  let best = describeJump({}, camera);
  for (const section of sections) {
    if (section.start == null) continue;
    const candidate = describeJump(section, camera);
    if (candidate.rank > best.rank) best = candidate;
  }
  return best;
}
const $=id=>document.getElementById('replay-'+id);
const seconds=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');

export function createSlopeReplay({tape,view,canvas,sound,onOpenChange}){
  let open=false, playing=false, exporting=false, endRequested=false, dirty=false;
  let from=0,to=0,time=0,previous=0,token=0,origin=null,downloadUrl=null,file=null;
  let lastLanding=[null,null],lastContact=null,fixed=null;
  const panel=$('panel'),caption=$('caption'),section=$('section'),angle=$('camera'),format=$('format');
  const play=$('play'),save=$('download'),share=$('share'),exportButton=$('export');
  const message=text=>{$('message').textContent=text;$('message').hidden=!text;};
  let story;
  const title=()=>story.title;
  const publish=$('publish'),post=$('x');
  const drafts=new Map(),draftField=$('text'),draftBox=$('draft');
  const draftKey=()=>section.value+'/'+angle.value;
  const suggested=()=>title()+'\n#イマソラーズウォーク';
  const postText=()=>drafts.get(draftKey())??suggested();
  function updatePostLink(){
    const url=new URL('https://x.com/intent/tweet');
    url.searchParams.set('text',postText());
    post.href=url.href;
  }
  draftField.oninput=()=>{
    if(draftField.value===suggested())drafts.delete(draftKey());
    else drafts.set(draftKey(),draftField.value);
    if(file)updatePostLink();
  };
  const shareData=()=>({files:[file],title:title(),text:postText()});
  function replayCaption(){return tape.caption(time,Number(section.value),angle.value==='partner'?'partner':undefined);}
  function paintCaption(ctx,w,h){
      const tail=time>=to-1.8;
      const intro=time-from<1.8;
      const move=replayCaption();
      if(!intro && !move && !tail)return;
      const font=Math.round(Math.min(w,h)*.031);
      ctx.save();
      ctx.textAlign='center';ctx.textBaseline='middle';
      const lines=[intro?'雲の上でペア・スロープスタイル':'',intro?title():'',move,tail?'イマソラーズウォーク　雲のスロープスタイル':''].filter(Boolean);
      const lineHeight=font*1.5, top=h-h*.07-lineHeight*lines.length;
      ctx.fillStyle='#111e35e6';ctx.fillRect(0,top,w,lineHeight*lines.length+8);
      ctx.font='bold '+font+'px "Yu Gothic UI", system-ui';
      lines.forEach((line,i)=>{ctx.fillStyle=i===0?'#fff0ab':'#fff';ctx.fillText(line,w/2,top+lineHeight*(i+.5)+3,w*.93);});
      ctx.restore();
  }
  const encoder=createHuntReplayVideo({makeAudio:()=>createHuntReplayAudio(sound),paintCaption,
    outputSize:()=>format.value==='tall'?{width:720,height:1280}:{width:1280,height:720}});
  function cancelExport(){++token;encoder.cancel();fixed?.cancel();fixed=null;lock(false);}
  function discardVideo(){
    if(downloadUrl)URL.revokeObjectURL(downloadUrl);
    downloadUrl=null;file=null;save.removeAttribute('href');post.removeAttribute('href');publish.hidden=share.hidden=draftBox.hidden=true;draftBox.open=false;
  }
  function lock(value){
    exporting=value;
    for(const control of [section,angle,format,play,exportButton])control.disabled=value;
  }
  function startClock(){
    previous=performance.now();playing=time<to;dirty=true;
    play.textContent=playing?'一時停止':'最初から再生';
  }
  function rewind(){
    [from,to]=tape.range(Number(section.value));time=from;lastLanding=[null,null];lastContact=null;
    startClock();
  }
  function chosen(){
    story=replayStory(tape.sections,Number(section.value),angle.value);
    $('title').textContent=title();
    discardVideo();message('');
    document.body.dataset.replaying=format.value;
    view().resize();dirty=true;
  }
  function openPlayer(index,button){
    if(!tape.duration)return;
    origin=button;open=true;
    for(let i=0;i<tape.sections.length;i++)section.options[i+1].disabled=tape.sections[i].start===null;
    section.value=String(index);chosen();rewind();
    onOpenChange?.();
    panel.hidden=false;
    play.focus({preventScroll:true});
  }
  function close(){
    cancelExport();discardVideo();message('');
    open=playing=endRequested=false;
    panel.hidden=caption.hidden=true;
    onOpenChange?.();
    delete document.body.dataset.replaying;
    view().resize();origin?.focus({preventScroll:true});origin=null;
  }
  section.onchange=()=>{chosen();rewind();};
  angle.onchange=format.onchange=chosen;
  play.onclick=()=>{
    if(time>=to){rewind();return;}
    playing=!playing;previous=performance.now();play.textContent=playing?'一時停止':'再生';
  };
  $('return').onclick=close;
  $('best').onclick=()=>openPlayer(tape.sections.findLastIndex(s=>s.start!==null),$('best'));
  $('run').onclick=()=>openPlayer(-1,$('run'));
  exportButton.onclick=async()=>{
    if(!open || exporting)return;
    sound?.unlock();discardVideo();rewind();lock(true);endRequested=false;
    const id=++token;
    message('演技を動画にしています…');
    let blob=null, movie=null;
    try{
      movie=await createFixedMovie({portrait:format.value==='tall',seconds:to-from,sound,
        landings:tape.sounds(from,to),paint:paintCaption});
      if(id!==token){movie?.cancel();return;}
      if(movie){
        fixed=movie;playing=false;
        while(id===token && !movie.done){
          await new Promise(requestAnimationFrame);
          if(id!==token)return;
          if(!movie.ready)continue;
          time=from+movie.time;
          drawAt(1/24,false);
          movie.frame(canvas);
        }
        if(id===token)blob=await movie.finish();
      }
    }catch{movie?.cancel();}
    if(id!==token)return;
    fixed=null;
    if(!blob && globalThis.MediaRecorder && HTMLCanvasElement.prototype.captureStream){
      rewind();
      blob=await encoder.start(canvas,null,{scope:'full',seconds:to-from});
    }
    if(id!==token)return;
    lock(false);endRequested=false;playing=false;time=to;dirty=true;play.textContent='最初から再生';
    if(!blob){message('動画を作成できませんでした。もう一度お試しください。');return;}
    const ext=blob.type.startsWith('video/mp4')?'mp4':'webm';
    file=new File([blob],'イマソラーズウォーク_雲のスロープスタイル_'+title()+'_'+format.value+'.'+ext,{type:blob.type});
    downloadUrl=URL.createObjectURL(blob);
    save.href=downloadUrl;save.download=file.name;save.hidden=false;
    draftField.value=postText();updatePostLink();
    publish.hidden=draftBox.hidden=false;
    try{share.hidden=typeof navigator.share!=='function' || !navigator.canShare?.(shareData());}catch{share.hidden=true;}
    const hint=ext==='mp4'?'保存した動画をXの投稿画面に添付できます。':'この端末ではWebMで保存します。Xへの添付にMP4が必要な場合は変換してください。';
    message(share.hidden?hint:'共有先にXがある端末は「動画付きで共有」から送れます。'+hint);
    (share.hidden?save:share).focus({preventScroll:true});
  };
  share.onclick=async()=>{
    if(!file)return;
    try{await navigator.share(shareData());}
    catch(error){if(error.name!=='AbortError')message('「動画を保存」からファイルを保存できます。');}
  };
  document.addEventListener('visibilitychange',()=>{
    if(!open)return;
    if(document.hidden && exporting){cancelExport();message('録画を中断しました。画面を開いたまま、もう一度動画を作れます。');}
    if(document.hidden){playing=false;play.textContent='再生';}
    previous=performance.now();
  });
  window.addEventListener('pagehide',()=>{if(open)close();});
  function drawAt(elapsed,audible){
    const state=tape.read(time);
    const follow=angle.value==='partner'?'partner':'player', index=Number(section.value);
    const current=state[follow].boardActions?.fall;
    const recovering=current && (!current.brushed || time<=current.brushed.time+1);
    const fall=index<0 ? (recovering?current:null) : tape.sections[index]?.[follow]?.fall;
    view().draw(state,Math.min(.13,elapsed),{angle:angle.value,fullRun:index<0,fall,clock:tape.clock,clockPhase:tape.clockPhase});
    const beat=state.contest.contactBeat;
    if(audible && beat!=null && beat!==lastContact && beat>=from && time-beat<.15)sound?.contact();
    lastContact=beat;
    if(audible)for(const [i,rider] of [state.player,state.partner].entries()){
      if(rider.touchdown && rider.touchdown.time!==lastLanding[i] && time-rider.touchdown.time<.15)sound?.play(rider.touchdown.strength);
      lastLanding[i]=rider.touchdown?.time;
    }
    const line=replayCaption();caption.textContent=line;caption.hidden=!line;
    $('clock').textContent=seconds(time-from)+' / '+seconds(to-from);
  }
  function draw(now){
    if(!open)return false;
    if(document.hidden || fixed || (!playing && !dirty))return true;
    const elapsed=playing?Math.max(0,(now-previous)/1000):0;
    previous=now;time=Math.min(to,time+elapsed);
    drawAt(elapsed,true);
    if(exporting && !endRequested)encoder.draw(canvas,now);
    if(time>=to){
      playing=false;play.textContent='最初から再生';
      if(exporting && !endRequested){endRequested=true;encoder.finish();}
    }
    dirty=false;return true;
  }
  return {draw,refresh(){if(open){previous=performance.now();dirty=true;}},get open(){return open;},enable(){const any=tape.sections.some(s=>s.start!==null);$('best').disabled=!any;$('run').disabled=!tape.duration;},
    reset(){if(open)close();drafts.clear();$('best').disabled=$('run').disabled=true;}};
}

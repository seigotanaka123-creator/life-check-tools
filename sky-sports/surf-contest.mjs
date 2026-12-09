import { ridgeDrift, ridgeFeature, ridgeFinish, pairRidgeFinish, ridgeSection, RIDGE_FINISH_HALF_WIDTH, SLOPESTYLE_START, SMALL_LANE } from './surf-slopestyle.mjs?v=121we';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const tenth=n=>Math.round(n*10)/10;
// A well-centred takeoff in ordinary wind can earn full height marks on each ramp.
// These are measured rises from the first airborne frame, in metres.
const HEIGHT_TARGETS=[9.4,9.7,10.3];

function rateCompound(flight,halves,flip,inverts,clean,slopeLanding){
  const side=flight.halves*Math.min(1,flight.sideFraction)/2;
  const flips=flight.inverts*Math.min(1,flight.flipFraction);
  const longest=Math.max(side,flips);
  const height=flight.height,grip=flight.bestRotationGrip ?? flight.bestCompoundGrip;
  const released=flight.releasedCompoundGrip ?? flight.bestCompoundGrip;
  const turned=flight.compound && halves>=2 && flip!==0 && (!clean || (side>=.995 && flips>=.995));
  const qualified=turned && (clean || (flight.sideFraction>=.64 && flight.flipFraction>=.64))
    && height>=8 && released+1e-8>=.24;
  let rating=0;
  if(qualified){
    const rotation=Math.min(1,.60+.20*(halves-2)+.18*Math.max(0,inverts-1));
    const hold=.55+.45*clamp((released-.24)/(.70-.24),0,1);
    const lift=.50+.50*clamp((height-8)/(HEIGHT_TARGETS[flight.feature.section]-8),0,1);
    rating=.35*rotation+.25*hold+.20*lift+.20*(slopeLanding?1:.75);
  }else{
    const combined=flight.compound ? clamp((Math.min(side,flips)-.30)/.70,0,1) : 0;
    const heldTurn=clamp((longest-.65)/.35,0,1)*clamp(grip/.24,0,1);
    const extraTurn=clamp(Math.max(2*side-2,flips-1),0,1);
    rating=Math.max(.30*combined,.22*heldTurn,.18*extraTurn);
  }
  return {rating,height,grip,qualified,side,flips};
}

export function newRun(sectionCount=4){
  return {sections:Array.from({length:sectionCount},()=>({points:0,hits:new Set(),previousSmall:null})),section:0,
    variety:new Set(),flight:null,lastLanding:null,lastMove:'',lastX:0,lastProgress:0,time:null,total:0,timePoints:0,tech:0};
}

// A skid changes the rollout speed. Only an actual fall invalidates a pair landing.
export function successfulLanding(rider,time,paired){
  return paired ? rider.boardActions.fall?.time!==time : !rider.recovery && rider.status!=='板が横を向いて減速';
}

function judge(run,rider,flight,game){
  const feature=flight.feature, part=run.sections[feature.section];
  const smallAction=game.paired && (flight.shiftPeak>.001 || flight.grabReach?.some(reach=>reach>0));
  if(feature.section<run.section || part.hits.has(feature.id) || !rider.touchdown ||
     rider.touchdown.time<flight.start || (rider.airtime<.28 && !smallAction))return;
  part.hits.add(feature.id);
  const spin=rider.boardActions.spin;
  const fall=rider.boardActions.fall?.time===game.time ? rider.boardActions.fall : null;
  const clean=successfulLanding(rider,game.time,game.paired);
  const failedCompound=game.paired && !clean && flight.compound;
  const halves=failedCompound ? flight.halves : spin.landedAt===game.time ? spin.landedTurns : 0;
  const flip=failedCompound ? flight.flip : spin.landedAt===game.time ? spin.landedFlip : 0;
  const inverts=failedCompound ? flight.inverts : spin.landedAt===game.time ? spin.landedInverts : 0;
  const grab=flight.grip>=.16;
  const slopeLanding=rider.status==='斜面に着地！';
  const compound=game.paired ? rateCompound(flight,halves,flip,inverts,clean,slopeLanding) : null;
  const quality=clean ? (slopeLanding?4:3) : 1;
  const difficulty=(halves+(inverts??0)*2)*1.8+(grab?2:0)+(flight.shift?1.6:0)+(flight.switchStart&&halves?1:0);
  const value=Math.min(15,quality+Math.min(2,rider.airtime*.82)+difficulty);
  const named=[];
  if(flip)named.push((flip<0?'前':'後ろ')+(inverts>1?inverts+'回転':'回転'));
  if(halves)named.push((flight.switchStart?'スイッチ ':'')+(flight.direction>0?'右':'左')+(halves*180)+'°');
  if(game.paired && !halves && compound.side>.005)named.push('横回転の途中');
  if(game.paired && !flip && compound.flips>.005)named.push('縦回転の途中');
  if(game.paired && flight.grabReach){
    for(const [i,hand] of ['左手グラブ','右手グラブ'].entries()){
      if(flight.bestGrips[i]>=.16)named.push(hand);
      else if(flight.grabReach[i]>0)named.push('短い'+hand);
    }
  }else if(grab)named.push(flight.grabSide<0?'左手グラブ':'右手グラブ');
  if(!flight.shift && game.paired && flight.shiftPeak>.001)named.push('短いシフティ');
  if(flight.shift)named.push('シフティ');
  if(clean){
    if(halves){run.variety.add('turn'+halves);run.variety.add('dir'+flight.direction);}
    if(grab)run.variety.add('grab'+flight.grabSide);
    if(flight.shift)run.variety.add('shift');
    if(flight.switchStart&&halves)run.variety.add('switch');
  }
  let linked=false;
  if(feature.small){
    const previous=part.previousSmall;
    linked=Boolean(clean && previous) && flight.start-previous.time<6 && flight.progress>previous.progress+30;
    const pair=linked?Math.max(value,previous.value)+.80*Math.min(value,previous.value):value;
    part.points=Math.max(part.points,Math.min(15,tenth(pair)));
    part.previousSmall=clean?{value,time:game.time,progress:flight.progress}:null;
  }else{
    part.previousSmall=null;
    part.points=Math.max(part.points,tenth(value));
  }
  run.lastLanding={time:game.time, clean, linked, move:named.join(' ＋ '), small:feature.small,
    feature, halves, direction:flight.direction, flip, inverts, fall, balance:rider.touchdown.balance, grab, compound, mixedAxes:flight.compound,
    gripTimes:flight.bestGrips, grabReach:flight.grabReach, twist:flight.shiftPeak, shiftPeak:flight.shiftSettled ? flight.shiftPeak : 0, slopeLanding,
    shift:flight.shift, value:tenth(value), turnStart:flight.turnStart};
  run.lastMove=(feature.small?'小波':'大波')+'　'+(named.join(' ＋ ')||'ストレート')+'　'+(clean?'着地':'立て直し');
}

export function trackRun(run,rider,game,dt,metresPerUnit){
  if(run.time!==null)return;
  const progress=SLOPESTYLE_START-rider.z;
  if(rider.air){
    if(!run.flight){
      run.flight={feature:ridgeFeature(rider.x,progress,game.time,game.variant,game.ridgeWidth,game.paired),start:game.time,progress,
        switchStart:Math.abs(rider.boardActions.spin.stance)>1,grip:0,grabSide:1,shift:false,direction:0,halves:0,flip:0,inverts:0,
        launchHeight:rider.y,height:0,compound:false,compoundGrip:0,bestCompoundGrip:0,sideFraction:0,flipFraction:0,
        gripStreak:0,bestGrips:[0,0],grabReach:[0,0],releasedCompoundGrip:0,rotationGrip:0,bestRotationGrip:0,shiftPeak:0,shiftSettled:false};
    }
    const action=rider.boardActions, flight=run.flight;
    flight.height=Math.max(flight.height,(rider.y-flight.launchHeight)*metresPerUnit);
    const gripping=game.paired ? action.activeGrab && action.grab>=.92 : action.grab>=.72;
    if(game.paired && action.activeGrab){
      const hand=action.activeGrab===2?0:1;
      flight.grabReach[hand]=Math.max(flight.grabReach[hand],action.grab);
    }
    if(game.paired && action.releasedGrab){
      flight.releasedCompoundGrip=Math.max(flight.releasedCompoundGrip,flight.compoundGrip);
      const hand=action.releasedGrab===2?0:1;
      flight.bestGrips[hand]=Math.max(flight.bestGrips[hand],flight.gripStreak);
      flight.grip=Math.max(...flight.bestGrips);
    }
    if(game.paired && (action.releasedGrab || !action.activeGrab)){
      flight.gripStreak=0;
      flight.compoundGrip=0;
      flight.rotationGrip=0;
    }
    if(gripping){
      flight.gripStreak+=dt;
      if(!game.paired)flight.grip+=dt;
    }
    flight.shiftPeak=Math.max(flight.shiftPeak,Math.abs(action.twist));
    if(flight.shiftPeak>.42)flight.shift=true;
    if(action.trickAge>=.72 && flight.shift)flight.shiftSettled=true;
    const turn=action.spin.flight?.turn;
    if(turn){
      flight.direction=turn.direction;
      if(turn.pitchDirection){
        flight.flip=turn.pitchDirection;
        flight.inverts=turn.inverts??1;
      }
      if(turn.axis!=='pitch')flight.halves=turn.turns;
      flight.turnStart??=turn.begins;
      if(game.paired){
        const turning=turn.axis!=='pitch' && turn.age<turn.duration;
        const flipping=turn.pitchDirection && turn.flipAge<turn.flipDuration;
        if(turn.axis!=='pitch')flight.sideFraction=Math.abs(action.spin.yaw-turn.start)/(Math.PI*turn.turns);
        if(turn.pitchDirection)flight.flipFraction=Math.abs(action.spin.flip)/(2*Math.PI*flight.inverts);
        flight.rotationGrip=gripping && (turning || flipping) ? flight.rotationGrip+dt : 0;
        flight.bestRotationGrip=Math.max(flight.bestRotationGrip,flight.rotationGrip);
        if(turn.axis==='compound'){
          flight.compound=true;
          if(gripping && turning && flipping)flight.compoundGrip+=dt;
          flight.bestCompoundGrip=Math.max(flight.bestCompoundGrip,flight.compoundGrip);
        }
      }
    }
    if(gripping && !game.paired)flight.grabSide=action.grabSide;
    if(game.paired && action.releasedGrab && flight.grip===flight.bestGrips[action.releasedGrab===2?0:1]){
      flight.grabSide=action.releasedGrab===2?-1:1;
    }
  }else if(run.flight){
    if(run.flight.feature)judge(run,rider,run.flight,game);
    else if(rider.airtime>.35)run.sections[run.section].previousSmall=null;
    run.flight=null;
  }
  run.section=Math.max(run.section,ridgeSection(progress,game.paired));
  run.tech=tenth(run.sections.reduce((sum,part)=>sum+part.points,0)+Math.min(10,run.variety.size*2));
  const finish=game.paired?pairRidgeFinish:ridgeFinish;
  const crossed=run.lastProgress<finish && progress>=finish;
  const fraction=crossed?(finish-run.lastProgress)/(progress-run.lastProgress):0;
  const gateX=run.lastX+(rider.x-run.lastX)*fraction;
  run.lastX=rider.x;run.lastProgress=progress;
  if(crossed && Math.abs(gateX)<=RIDGE_FINISH_HALF_WIDTH*(game.ridgeWidth??1)){
    run.time=game.time-dt*(1-fraction);
    if(game.paired)return;
    // One clock for all routes. Above the slow reference a finish still counts.
    run.timePoints=tenth(clamp((82-run.time)*30/41,0,30));
    run.total=tenth(run.tech+run.timePoints);
  }
}

export function rivalInput(rider,game){
  const s=SLOPESTYLE_START-rider.z, spin=rider.boardActions.spin, flight=spin.flight;
  if(rider.air){
    const prepare=flight?.canFull && !flight.turn;
    const direction=ridgeSection(s)%2?1:-1;
    return {x:flight?.canHalf?direction:0,push:true,crouch:true,tighten:prepare,
      grab:true,trickDirection:0};
  }
  const lead=s+42, gust=ridgeDrift(lead,game.time+.85,game.variant);
  const lane=(ridgeSection(s)%2===1)?SMALL_LANE:0;
  const heading=clamp((lane+gust-rider.x)*.036,-.85,.85);
  return {x:clamp((heading-rider.heading)*2.65,-1,1),push:true,crouch:true};
}

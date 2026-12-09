import { newRun } from './surf-contest.mjs?v=121xx';
import { ridgeDrift, SLOPESTYLE_START, PAIR_RIDGES, PAIR_COURSE_WIDTH } from './surf-slopestyle.mjs?v=121we';

export const PAIR_POINTS = Object.freeze({timing:35, big:35, medium:20, small:10});
export const MEDIUM_LIMITS=Object.freeze({left:6,right:6,front:4,back:4});
export const SMALL_LIMITS=Object.freeze({left:3.5,right:3.5,shift:3});
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
const smoothstep=(from,to,value)=>{
  const u=clamp((value-from)/(to-from),0,1);
  return u*u*(3-2*u);
};
const tenth=value=>Math.round(value*10)/10;
const hundredth=value=>Math.round(value*100)/100;
const techniqueKinds=['small','medium','big'];
const partnerRampPoints=[
  {small:1.5,medium:3,big:5},
  {small:1.5,medium:3,big:5},
  {small:2,medium:4,big:7.5},
];
const emptyTechnique=()=>({small:0,medium:0,big:0});
const progress=rider=>SLOPESTYLE_START-rider.z;
export const PAIR_RIDER_OFFSET=3.7*PAIR_COURSE_WIDTH;
export const FINAL_PAIR_CREST=PAIR_RIDGES.at(-1).crest;
export const FINAL_TIMING_POINTS=20;
export const PAIR_PERFORMANCE_LIMIT=120;
const PAIR_START_DELAY=.40;
const PAIR_NOD_SECONDS=.42;

export function newPairRun(){
  const side=-1;
  const bigSlot=Math.floor(Math.random()*(PAIR_RIDGES.length-1));
  const moves=PAIR_RIDGES.map((_, index)=>{
    const finale=index===PAIR_RIDGES.length-1;
    const pick=Math.random();
    const turns=finale ? 3+Number(pick>.55)
      : index===bigSlot ? 3+Number(pick>.83)
        : pick<.40?0:1+Number(pick>.69);
    const openingBig=index===0 && turns>=3;
    const delay=finale ? .28+Math.random()*.23
      : openingBig ? .15+Math.random()*.10 : .21+Math.random()*.18;
    return {
      turns, direction:Math.random()<.5?-1:1, grab:Math.random()<.6,
      lateralOffset:side*(3.6+Math.random()*1.45), delay,
      flip:Math.random()<.5?-1:1, grabSide:Math.random()<.5?-1:1,
      approach:finale?61+Math.random()*10:37+Math.random()*7,
    };
  });
  return {
    side,moves,carve:null,
    player:newRun(PAIR_RIDGES.length), partner:newRun(PAIR_RIDGES.length),
    parts:PAIR_RIDGES.map(()=>({...emptyTechnique(),timing:0,gap:null,turnStarts:[null,null],
      player:emptyTechnique(),partner:emptyTechnique(),partnerLanding:null})),
    totals:{big:0,medium:0,small:0,timing:0,total:0},
    controlMarks:{small:{base:0,partial:0,awarded:0},medium:{base:0,partial:0,awarded:0}},
    riders:[{last:null},{last:null}],
    lastMatch:null,lastPlayerMove:null,
    partnerPose:0, partnerMove:moves[0], partnerCanGrab:false, nodAt:null, launchAt:null,
  };
}

export function partnerInput(game,dt,playerStarting){
  const {player,partner,contest:pair,time,variant}=game;
  if(pair.launchAt===null){
    if(playerStarting)pair.launchAt=time;
    else if(time>=PAIR_START_DELAY){
      pair.nodAt=time;
      pair.launchAt=time+PAIR_NOD_SECONDS;
    }
  }
  const rolling=pair.launchAt===null ? -1 : time-pair.launchAt;
  if(rolling<0)return {x:0,brake:true,drivePower:0};
  const startPower=smoothstep(.44,1.08,rolling);
  const pushOff=9*smoothstep(.12,.23,rolling)*(1-smoothstep(.27,.37,rolling));
  const s=progress(partner), p=progress(player), speed=Math.hypot(partner.vx,partner.vz);
  if(partner.air){
    pair.partnerPose*=Math.exp(-dt*9);
    const {flight}=partner.boardActions.spin, move=pair.partnerMove;
    const requestedTurns=move.turns;
    const spinReady=flight?.canHalf && requestedTurns>0 && partner.airtime>=move.delay;
    const turn=flight?.turn;
    const compound=spinReady && requestedTurns>=3 && flight.canCompound && !turn;
    const gripWindow=turn?.pitchDirection ? turn.flipAge>=.34 && turn.flipAge<1.29
      : turn ? turn.age>=.29 && turn.age<1.0 : requestedTurns===0 && partner.airtime>=.34 && partner.airtime<1.06;
    const grip=pair.partnerCanGrab && gripWindow && (requestedTurns>=3 || move.grab || requestedTurns===0);
    // Open before the rotation winds down to align the board with the landing.
    const opening=turn && (turn.age>.65*turn.duration ||
      (turn.pitchDirection && turn.flipAge>.65*turn.flipDuration));
    return {x:spinReady?move.direction:0,z:compound?move.flip:0,crouch:!opening,big:requestedTurns>=3,
      requestedTurns,grab:grip&&move.grabSide>0,melon:grip&&move.grabSide<0,
      trickDirection:requestedTurns===0 && !grip && partner.airtime>.17 && partner.airtime<.43 ? move.direction : 0};
  }

  const index=PAIR_RIDGES.findIndex(wave=>wave.crest+18>s);
  const wave=PAIR_RIDGES[index], room=wave ? wave.crest-s : Infinity;
  const move=pair.moves[index]??pair.moves.at(-1);
  pair.partnerMove=move;
  const preparing=move.turns>=3 && room<move.approach && room>-11 && speed>20;
  const anticipated=preparing ? clamp((move.approach-room)/23,0,1) : 0;
  pair.partnerPose+=(anticipated-pair.partnerPose)*(1-Math.exp(-9*dt));

  // Ease off the push when ahead. Keep gliding even if the player pauses
  // their descent, then change pace gradually on the next slope.
  const betweenJumps=index>0 && room>wave.climb-12;
  if(betweenJumps && pair.carve?.section!==index){
    // Start the traverse from the actual landing, which shifts with each jump and wind.
    pair.carve={section:index,from:s,to:wave.crest-wave.climb+12};
  }
  const gapAlong=s-p;
  const lead=pair.player.time!==null ? 20 : (index>0 ? -3 : 5)-gapAlong;
  const finalApproach=wave?.crest===FINAL_PAIR_CREST && room<122;
  const easeFinal=finalApproach ? clamp((122-room)/84,0,1) : 0;
  const desiredSpeed=clamp(-player.vz+lead*.78,betweenJumps?22:29,54)*(1-easeFinal)
    +clamp(-player.vz+lead*.45,43,47)*easeFinal;
  const climbing=room<52 && room>-4;
  const drivePower=clamp(22.2+(desiredSpeed-speed)*2.2,climbing?21:0,41);
  const glideDrag=clamp((speed-desiredSpeed-2)*.024,0,.30);
  // Let the initial push carry the board while the player is still at the line.
  const startingLane=1-smoothstep(44,85,s);
  const waitingForPlayer=startingLane*(1-smoothstep(1,10,-player.vz));
  const edgingAhead=startingLane*smoothstep(4,14,s-p);
  const linedUp=room<32 && room>-11;
  const lane=move.lateralOffset*PAIR_COURSE_WIDTH;
  let target=lane+ridgeDrift(s+(linedUp?12:24),time+(linedUp ? .27 : .50),variant);
  if(betweenJumps){
    const span=pair.carve.to-pair.carve.from;
    const lookAhead=clamp(speed*.38,6,19);
    const fraction=clamp((s+lookAhead-pair.carve.from)/span,0,1);
    // Take a wider arc when Seharune is still settling. Merge before the steep lip.
    const extraRoom=smoothstep(-6,22,gapAlong);
    const width=Math.min(span*.29,21+Math.abs(move.lateralOffset)*1.4+10*extraRoom);
    target+=pair.side*width*Math.sin(Math.PI*fraction)**2;
  }
  const gap=partner.x-player.x;
  const nearEachOther=Math.abs(p-s)<14 && Math.abs(gap)<7.2;
  const avoid=nearEachOther ? (Math.sign(gap)||pair.side)*(7.2-Math.abs(gap))*.043 : 0;
  const turnLimit=linedUp ? .115 : betweenJumps ? .78 : .61;
  const heading=clamp((target-partner.x)*.053-partner.vx*.010+(linedUp?0:avoid),-turnLimit,turnLimit);
  const jump=finalApproach && room<17 && room>13 && speed>=30 && speed<42 && time-partner.takeoff>.65;
  const rollingLimit=(51+clamp(lead*.12,0,7))*(1-easeFinal)+47.5*easeFinal;
  return {x:clamp((heading-partner.heading)*2.65,-1,1)*startPower,jump,
    push:true,drivePower:pushOff+drivePower*startPower*(1-waitingForPlayer)*(1-edgingAhead),
    glideDrag:glideDrag+.58*waitingForPlayer+1.12*edgingAhead,speedLimit:rollingLimit,crouch:true};
}

// Keep earned low-band credit separate so it cannot unlock a category maximum.
function creditControl(pair,part,kind,base,partial){
  const marks=pair.controlMarks[kind],limit=PAIR_POINTS[kind];
  marks.base=Math.min(limit,tenth(marks.base+tenth(base)));
  marks.partial+=partial;
  const room=1-marks.base/limit;
  const total=marks.base===limit ? limit : Math.min(limit-.1,tenth(marks.base+marks.partial*room*room));
  // Judge the player's performance on the original scale, then split the award exactly.
  part[kind]=tenth(total-marks.awarded)/2;
  marks.awarded=total;
}
function scoreControl(pair,part,hit){
  let medium=0,small=0;
  const height=hit.compound.height;
  const landing=hit.slopeLanding?1:.76;
  if(hit.halves){
    const side=hit.direction<0?'left':'right';
    const rotation=Math.min(1,.20+hit.halves*.20);
    const lift=.65+.35*clamp((height-2)/6.5,0,1);
    medium+=MEDIUM_LIMITS[side]*rotation*lift*landing;
  }
  if(hit.flip){
    const side=hit.flip<0?'front':'back';
    const lift=(.57+.43*clamp((height-3)/5.5,0,1))*(hit.inverts>1?1:.90);
    medium+=MEDIUM_LIMITS[side]*lift*landing;
  }
  for(const [index,side] of ['left','right'].entries()){
    const hold=hit.gripTimes[index];
    if(hit.grab && hold>=.16){
      const grip=.40*Math.min(1,hold/.22)+.60*clamp((hold-.22)/.42,0,1);
      small+=SMALL_LIMITS[side]*grip*landing;
    }
  }
  if(hit.shift){
    const control=.45*Math.min(1,hit.shiftPeak/.56)+.55*clamp((hit.shiftPeak-.56)/.39,0,1);
    small+=SMALL_LIMITS.shift*control*landing;
  }
  const landed=hit.clean;
  const partialTurn=(axis,completed)=>{
    if((landed && completed) || !(axis>.005))return 0;
    return .20+1.30*clamp(axis,0,1);
  };
  const turnCredit=partialTurn(hit.compound.side,hit.halves)+partialTurn(hit.compound.flips,hit.flip);
  let handCredit=0;
  for(const [i,reach] of (hit.grabReach??[]).entries()){
    if(reach>0 && !(landed && hit.gripTimes[i]>=.16)){
      handCredit+=.20+.48*reach+.27*clamp(hit.gripTimes[i]/.16,0,1);
    }
  }
  const shiftCredit=hit.twist>.001 && !(landed && hit.shift && hit.shiftPeak>0)
    ? .20+.65*hit.twist : 0;
  creditControl(pair,part,'medium',landed?medium:0,Math.min(2,turnCredit));
  creditControl(pair,part,'small',landed?small:0,Math.min(1.6,handCredit+shiftCredit));
}

function recordTurnStart(pair,index,jump){
  if(!jump?.feature || !Number.isFinite(jump.turnStart))return false;
  const section=jump.feature.section,part=pair.parts[section];
  if(part.turnStarts[index]!==null)return false;
  part.turnStarts[index]=jump.turnStart;
  const [playerStart,partnerStart]=part.turnStarts;
  if(playerStart===null || partnerStart===null)return false;

  const signedGap=playerStart-partnerStart;
  part.gap=Math.abs(signedGap);
  const finale=section===pair.parts.length-1;
  const max=finale ? FINAL_TIMING_POINTS : PAIR_POINTS.timing-FINAL_TIMING_POINTS;
  const full=finale ? .55 : .40;
  const limit=finale ? 4.85 : 4.05;
  // Keep the existing full-credit window and forgiving tail for later starts.
  const near=1-smoothstep(full,limit,part.gap);
  const tail=.75*(1-smoothstep(full,limit+.75,part.gap));
  const previous=finale ? part.timing : Math.max(...pair.parts.slice(0,-1).map(p=>p.timing));
  part.timing=part.gap<=full+1e-8 ? max : Math.min(max-.1,tenth(max*Math.max(near,tail)));
  pair.lastMatch={time:Math.max(playerStart,partnerStart),section,gap:signedGap,
    score:part.timing,gain:tenth(Math.max(0,part.timing-previous)),finale};
  return true;
}

function rateMove(pair,index,hit){
  const rider=pair.riders[index], {feature}=hit, part=pair.parts[feature.section];
  const prior=rider.last;
  rider.last=hit;
  const rotating=Boolean(hit.flip || hit.halves || hit.compound.side>.005 || hit.compound.flips>.005);
  const handling=hit.grab || hit.shift || hit.twist>.001 || hit.grabReach?.some(value=>value>0);
  const big=Boolean(hit.compound?.rating);
  const kind=big?'big':rotating?'medium':handling?'small':null;
  const halfPoints=big && !hit.clean;
  const linked=Boolean(prior?.clean && prior.move && hit.time-prior.time<14) && hit.feature.section===prior.feature.section+1;
  // The player's technique and the start-time agreement are judged independently.
  const ramp=partnerRampPoints[feature.section];
  if(index===0){
    const originalBig=big ? hit.compound.rating*(2*ramp.big)*(halfPoints ? .5 : 1) : 0;
    part.player.big=tenth(originalBig)/2;
    scoreControl(pair,part.player,hit);
  }else{
    // Award the partner's share only when this ramp actually has a judged landing.
    part.partnerLanding=hit.fall ? 'fall' : 'landed';
    for(const kind of techniqueKinds)part.partner[kind]=hit.fall ? ramp[kind]/2 : ramp[kind];
  }
  for(const kind of techniqueKinds)part[kind]=hundredth(part.player[kind]+part.partner[kind]);
  if(index===0 && (kind || hit.fall)){
    pair.lastPlayerMove={...hit,kind,linked:hit.clean && linked,halfPoints,bigAward:part.player.big};
  }
}

export function scorePair(pair){
  let changed=false;
  for(const [index,run] of [pair.player,pair.partner].entries()){
    const hit=run.lastLanding,flight=run.flight;
    // A turn is timed in the air, independently of how the rider later lands.
    if(flight?.feature && !run.sections[flight.feature.section].hits.has(flight.feature.id)){
      if(recordTurnStart(pair,index,flight))changed=true;
    }
    if(!hit || hit===pair.riders[index].last)continue;
    recordTurnStart(pair,index,hit);
    rateMove(pair,index,hit);
    changed=true;
  }
  if(!changed)return;
  for(const kind of techniqueKinds){
    pair.totals[kind]=hundredth(pair.parts.reduce((sum,part)=>sum+part[kind],0));
  }
  const firstTwo=Math.max(...pair.parts.slice(0,-1).map(part=>part.timing));
  pair.totals.timing=tenth(firstTwo+pair.parts.at(-1).timing);
  const {small,medium,big,timing}=pair.totals;
  pair.totals.total=hundredth(small+medium+big+timing);
}

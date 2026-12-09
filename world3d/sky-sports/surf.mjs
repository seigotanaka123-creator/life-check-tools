import { openWaveHeight, waveHeight } from './surf-waves.mjs?v=121va';
import { halfpipeCenter, halfpipeHeight, halfpipeSpinHeight, CLOUD_PRESS_LENGTH, RIDGE_CLOUD_PRESS, windCloudSink, windCloudWave, windHalfpipeHeight, reboundCloud, reboundHalfpipeHeight, CLOUD_REBOUND_LENGTH, valleyForkCenter, valleyForkJoin, valleyForkHeight } from './surf-halfpipe.mjs?v=121w1';
import { slopestyleHeight, slopestyleLinesHeight, slopestyleWindHeight, slopestyleRidgeHeight, pairRidgeHeight, PAIR_COURSE_WIDTH, PAIR_RIDGES, slopestyleLandingAt, slopestyleJumpImpulse, SLOPESTYLE_START } from './surf-slopestyle.mjs?v=121we';
import { newRun, rivalInput, trackRun, successfulLanding } from './surf-contest.mjs?v=121xx';
import { boardFlipAngle, boardYawAngle, deckClearanceForPitch, landingDeckContact } from './surf-board.mjs?v=121xq';
import { newPairRun, partnerInput, scorePair, PAIR_RIDER_OFFSET, PAIR_PERFORMANCE_LIMIT, FINAL_PAIR_CREST } from './surf-pair.mjs?v=121xx';
import { mogulsHeight, MOGULS_START } from './surf-moguls.mjs?v=121vh';
import { halfpipeLineHeight, moveHalfpipeSpin, recordLineLanding, recordSpinLanding } from './surf-halfpipe-challenges.mjs?v=121vl';

export const RIDE_SECONDS = 64;
export const OPEN_SURF_METRES_PER_UNIT = .235;
const GRAVITY = 22.8;
const OPEN_SURF_GRAVITY = 9.81 / OPEN_SURF_METRES_PER_UNIT;
const HALFPIPE_SPEED_LIMIT = 52;
const SPIN_SPEED_LIMIT = 68;
const SLOPESTYLE_SPEED_LIMIT = 44;
const RIDGE_SPEED_LIMIT = 48;
const RIDGE_LIFT_LIMIT = 80;
const PAIR_FINISH_GLIDE_SECONDS = 1.6;
export const PAIR_PULLBACK_SECONDS = 1.05;
const PAIR_WIDE_HOLD_SECONDS = 1.35;
export function pairWideShotStart(contest){
  if(contest.player.time===null)return Infinity;
  return Math.max(contest.player.time+1.55,contest.partner.time??PAIR_PERFORMANCE_LIMIT);
}
function pairFinishShotComplete(game){
  return game.contest.player.time===null ||
    game.time>=pairWideShotStart(game.contest)+PAIR_PULLBACK_SECONDS+PAIR_WIDE_HOLD_SECONDS;
}
const MOGULS_SPEED_LIMIT = 30;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function waves(x, z, t, variant) {
  const q = -z - t * 5.8;
  const side = Math.sin(q * .041 + t * .23 + variant) * 14;
  const lane = x - side;
  const ridge = 3.65 + 2.35 * Math.exp(-((lane - 13) ** 2) / 260);
  const front = Math.sin(q * .133 + Math.sin(x * .066 + variant) * .86);
  const shoulder = Math.sin(q * .178 - x * .106 - t * .39 + variant * 1.57);
  return 4.8 + ridge * front + 2.45 * shoulder + .61 * Math.sin(q * .067 + x * .23)
    + 11 * (1 - Math.exp(-.0011 * Math.max(0, Math.abs(x) - 36) ** 2));
}

function gradient(height, x, z, time, variant, step = .2) {
  return {
    x: (height(x + step, z, time, variant) - height(x - step, z, time, variant)) / (2 * step),
    z: (height(x, z + step, time, variant) - height(x, z - step, time, variant)) / (2 * step),
    t: (height(x, z, time + .01, variant) - height(x, z, time - .01, variant)) / .02
  };
}

function newRider(height, x, z, variant) {
  const y = height(x, z, 0, variant);
  return {
    x, z, y, vx: 0, vz: -14, vy: 0, heading: 0, turnRate: 0,
    air: false, airtime: 0, score: 0, recovery: 0, until: 0, takeoff: 0,
    combo: 0, highestCombo: 0, nice: 0, jumps: 0, missed: 0, boost: 0,
    speedBefore: 0, speedAfter: 0, grade: 0, face: y, status: '', pitch: 0, roll: 0,
    launchKind: '', naturalTakeoffs: 0, naturalLandings: 0, touchdown: null, crouch: 0
  };
}

function surfHeight(freeSteer, variableWaves, layout, paired) {
  if (layout==='halfpipe-line') return halfpipeLineHeight;
  if (layout==='halfpipe-fork') return valleyForkHeight;
  if (layout==='halfpipe-wind') return windHalfpipeHeight;
  if (layout==='halfpipe-rebound') return reboundHalfpipeHeight;
  if (layout==='halfpipe-spin') return halfpipeSpinHeight;
  if (layout?.startsWith('halfpipe')) return halfpipeHeight;
  if (layout==='slopestyle-ridges') return paired ? pairRidgeHeight : slopestyleRidgeHeight;
  if (layout==='slopestyle-wind') return slopestyleWindHeight;
  if (layout==='slopestyle-lines') return slopestyleLinesHeight;
  if (layout==='slopestyle') return slopestyleHeight;
  if (layout==='moguls') return mogulsHeight;
  return freeSteer ? openWaveHeight : variableWaves ? waveHeight : waves;
}

function openSpeedLimit(layout) {
  if (layout==='slopestyle-ridges') return RIDGE_SPEED_LIMIT;
  if (layout==='moguls') return MOGULS_SPEED_LIMIT;
  if (layout==='halfpipe-spin' || layout==='halfpipe-wind' || layout==='halfpipe-rebound' || layout==='halfpipe-fork') return SPIN_SPEED_LIMIT;
  return layout?.startsWith('halfpipe') ? HALFPIPE_SPEED_LIMIT : layout.startsWith('slopestyle') ? SLOPESTYLE_SPEED_LIMIT : 40;
}

let previousContestWind=null;
function newContestWind(){
  const unit=crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
  const circle=Math.PI*2, margin=.32;
  const phase=previousContestWind===null?unit*circle:(previousContestWind+margin+unit*(circle-2*margin))%circle;
  previousContestWind=phase;
  return phase;
}

export function newSurf(ride = 0, variableWaves = false, freeSteer = false, layout = '', actions = false, contest = false, paired = false) {
  const windySlope=layout==='slopestyle-wind';
  const pair=paired?newPairRun():null;
  const variant = contest ? newContestWind() : windySlope ? ride%2 : (ride % 6) * 1.36;
  const height = surfHeight(freeSteer,variableWaves,layout,paired);
  const halfpipe = layout.startsWith('halfpipe');
  const spinRun = layout==='halfpipe-spin' || layout==='halfpipe-wind' || layout==='halfpipe-rebound' || layout==='halfpipe-fork';
  const slopestyle = layout.startsWith('slopestyle');
  const moguls = layout==='moguls';
  const player = spinRun ? newRider(height,-36,124,variant) : halfpipe ? newRider(height,-16,57,variant)
    : slopestyle ? newRider(height,0,SLOPESTYLE_START,variant)
    : moguls ? newRider(height,0,MOGULS_START,variant) : newRider(height,-3,-1,variant);
  const partner = spinRun ? newRider(height,-18,135,variant) : halfpipe ? newRider(height,1,65,variant)
    : slopestyle ? newRider(height,13,SLOPESTYLE_START+13,variant)
    : moguls ? newRider(height,12,MOGULS_START+13,variant) : newRider(height,14,-5,variant);
  if (actions && layout==='slopestyle-ridges') {
    for(const rider of contest?[player,partner]:[player]){
      rider.boardActions={kickAge:-1,trickAge:.72,twist:0,direction:1,grab:0,grabSide:1,trickReady:false,
        grabKeys:0,activeGrab:0,queuedGrab:0,releasedGrab:0,grabReady:false,shiftUntil:-Infinity,shiftDirection:0,
        spin:{yaw:0,flip:0,stance:0,steer:0,vertical:0,flight:null,landedTurns:0,landedFlip:0,landedInverts:0,landedAt:-Infinity}};
    }
    if(contest){
      if(paired){
        player.x=-pair.side*PAIR_RIDER_OFFSET;
        player.face=player.y=height(player.x,player.z,0,variant);
        partner.x=pair.side*PAIR_RIDER_OFFSET;
      }
      partner.z=player.z;
      partner.face=partner.y=height(partner.x,partner.z,0,variant);
    }
  }
  if (layout==='halfpipe-line') player.line={landing:'',linked:false,takeoffS:0,takeoffX:0};
  if (spinRun) player.spin={
    angle:0,target:0,start:0,rate:0,until:0,message:'',clean:false,wall:0,crossed:false,launchSide:0,linked:false,
    fast:false,tuck:0,lift:0,direction:0
  };
  if (freeSteer) player.vz = partner.vz = 0;
  if (layout) {
    player.heading = spinRun ? .45 : halfpipe ? .57 : 0;
    for (const rider of [player,partner]) {
      const slope = gradient(height,rider.x,rider.z,0,variant);
      const sin = Math.sin(rider.heading), cos = Math.cos(rider.heading);
      rider.pitch = Math.atan(slope.x*sin-slope.z*cos);
      rider.roll = Math.atan(slope.x*cos+slope.z*sin);
    }
  }
  return { phase: 'ready', time: 0, variant, ride, contest:pair??(contest?{player:newRun(),rival:newRun()}:null), paired, ridgeWidth:paired?PAIR_COURSE_WIDTH:1, variableWaves: variableWaves || freeSteer, freeSteer, layout,
    parked: freeSteer, player, partner, cloudLandings:layout==='halfpipe-wind' || layout==='halfpipe-rebound' || layout==='halfpipe-fork' || layout==='slopestyle-lines' || layout==='slopestyle-ridges' || windySlope ? [] : null };
}

export function startSurf(game) {
  game.phase = 'play';
}

export function bodyClearanceForPitch(angle){
  const sine=Math.sin(angle), cosine=Math.cos(angle);
  // A crouched rider extends above the deck, with its rounded body centered over it.
  return Math.max(0,Math.hypot(sine*1.22,cosine*1.55)-cosine*2.08);
}

const FALL_RISE_SECONDS=1.20;
export const BRUSH_CONTACT=.34, BRUSH_END=1.27;

export function timeBackOnBoard(fall,time){
  return fall?.riseAt==null ? -Infinity : time-fall.riseAt-FALL_RISE_SECONDS;
}

export function isBoardDown(rider,time){
  const fall=rider.boardActions?.fall;
  return Boolean(fall && timeBackOnBoard(fall,time)<-1e-8);
}

export function brushAge(fall,time){
  if(fall?.waitingToBrush)return -Infinity;
  return fall?.brushStart==null ? timeBackOnBoard(fall,time) : time-fall.brushStart;
}

function finishingFall(rider,time){
  return !rider.air && rider.boardActions?.fall && brushAge(rider.boardActions.fall,time)<BRUSH_END;
}

// Record where the hand swept the cloud away. A detached wisp must stay in
// that patch of air even if the rider immediately accelerates or turns.
function releaseShoulderCloud(rider,time,slopeVelocity=0){
  const fall=rider.boardActions?.fall;
  if(!fall || fall.brushed || timeBackOnBoard(fall,time)<-1e-8)return;
  if(rider.air){fall.waitingToBrush=true;return;}
  if(fall.waitingToBrush){fall.waitingToBrush=false;fall.brushStart=time;}
  if(brushAge(fall,time)<BRUSH_CONTACT)return;
  fall.brushed={time,x:rider.x,y:rider.y,z:rider.z,vx:rider.vx,vz:rider.vz,
    pitch:rider.pitch,roll:rider.roll,vy:slopeVelocity,heading:rider.heading,yaw:rider.boardActions.spin.yaw};
}

export function standUpProgress(fall,time){
  if(fall.riseAt==null)return 0;
  const u=clamp((time-fall.riseAt)/FALL_RISE_SECONDS,0,1);
  return u;
}

function fallOnCloud(rider,time,turn,angle,boardMiss,contact,grade){
  const speed=Math.hypot(rider.vx,rider.vz);
  const tangentY=grade.x*rider.vx+grade.z*rider.vz;
  const normalLength=Math.hypot(grade.x,1,grade.z);
  const closing=Math.max(0,(tangentY+grade.t-rider.vy)/normalLength);
  // Only a buried, loaded part of the deck can trip the moving rider.
  const offsetX=(contact?.impactX??rider.x)-rider.x, offsetZ=(contact?.impactZ??rider.z)-rider.z;
  const leading=(offsetX*rider.vx+offsetZ*rider.vz)/Math.max(1,speed);
  const tilt=Math.acos(clamp(contact?.normalUp??Math.cos(angle),-1,1));
  const catchLoad=(contact?.end || contact?.edge || boardMiss)
    ? closing*Math.min(1.2,tilt)*clamp(.55+leading*.42,.24,1.25) : 0;
  const turns=speed>=30 && catchLoad>=18 ? 2 : speed>=15 && catchLoad>=7 ? 1 : 0;
  rider.boardActions.fall={time,riseAt:null,heading:rider.heading,flip:turn?.pitchDirection??0,angle,boardMiss,
    edge:contact?.edge??0,end:contact?.end??0,
    pitch:contact?.pitch,roll:contact?.roll,yaw:contact?.yaw,
    turns,rollAngle:0,settledAt:null,trail:[]};
  rider.touchdown={time,x:boardMiss ? rider.x : contact?.impactX??rider.x,
    z:boardMiss ? rider.z : contact?.impactZ??rider.z,heading:rider.heading,vx:rider.vx,vz:rider.vz,
    strength:clamp(-rider.vy/20,.35,.85)};
  rider.air=false;
  rider.vy=0;
  rider.missed++;
  rider.combo=0;
  rider.recovery=1;
  rider.until=time+1.7;
  rider.boost=0;
  // Carry the tangential part of the incoming speed onto the receiving slope.
  const inward=Math.min(closing/normalLength,10);
  const carry=turns ? .78 : .62+.22*clamp(speed/35,0,1);
  rider.vx=(rider.vx-inward*grade.x)*carry;
  rider.vz=(rider.vz-inward*grade.z)*carry;
  rider.status='着地失敗';
}

function slideAfterFall(rider,game,height,dt){
  const fall=rider.boardActions.fall, t=game.time;
  const grade=gradient(height,rider.x,rider.z,t,game.variant);
  const gravity=OPEN_SURF_GRAVITY/(1+grade.x*grade.x+grade.z*grade.z);
  const vx=rider.vx-gravity*grade.x*dt, vz=rider.vz-gravity*grade.z*dt;
  const speed=Math.hypot(vx,vz);
  // Body and board drag across the cloud. Friction can bring both to rest
  // without reversing their velocity or requiring the player to brake.
  const drag=(fall.turns ? 14 : 18)+Math.min(14,(t-fall.time)*4.8);
  const remaining=fall.riseAt==null ? Math.max(0,speed-drag*dt) : 0;
  const fraction=speed>0 ? remaining/speed : 0;
  const nextX=vx*fraction, nextZ=vz*fraction;
  const dx=(rider.vx+nextX)*dt*.5, dz=(rider.vz+nextZ)*dt*.5;
  rider.x+=dx;rider.z+=dz;
  const trail=fall.trail, last=trail.at(-1);
  if(remaining>3.5 && (!last || t-last.time>=.10) && (!last || Math.hypot(rider.x-last.x,rider.z-last.z)>.7)){
    const length=Math.hypot(dx,dz);
    if(length>0){
      if(trail.length===6)trail.shift();
      trail.push({time:t,x:rider.x,z:rider.z,acrossX:-dz/length,acrossZ:dx/length,strength:clamp(remaining/30,0,1)});
    }
  }
  if(fall.turns && fall.settledAt==null){
    const dy=grade.x*dx+grade.z*dz;
    const distance=Math.hypot(dx,dy,dz);
    if(distance>.00001){
      // Roll around the local cross-slope axis, in proportion to distance covered.
      const ax=dz+grade.z*dy, ay=grade.x*dz-grade.z*dx, az=-dx-grade.x*dy;
      const length=Math.hypot(ax,ay,az);
      fall.axisX=ax/length;fall.axisY=ay/length;fall.axisZ=az/length;
      const limit=2*Math.PI*fall.turns;
      const stoppingRate=Math.sqrt(2*24*Math.max(0,limit-fall.rollAngle));
      const angleStep=clamp((t-fall.time)/.14,0,1)*Math.min(distance/1.75,dt*8.8,dt*stoppingRate);
      fall.rollAngle=Math.min(limit,fall.rollAngle+angleStep);
    }
    if(fall.rollAngle>=2*Math.PI*fall.turns || remaining<2.8)fall.settledAt=t;
  }
  rider.vx=nextX;rider.vz=nextZ;
  rider.y=rider.face=height(rider.x,rider.z,t,game.variant);
  rider.turnRate=0;
  const sin=Math.sin(rider.heading),cos=Math.cos(rider.heading);
  const settle=1-Math.exp(-dt*10);
  rider.grade=grade.z*cos-grade.x*sin;
  rider.pitch+=(Math.atan(-rider.grade)-rider.pitch)*settle;
  rider.roll+=(Math.atan(grade.x*cos+grade.z*sin)-rider.roll)*settle;
  rider.crouch+=(0-rider.crouch)*settle;
  const action=rider.boardActions;
  action.spin.yaw=action.spin.stance;
  fall.brushSide??=Math.cos(action.spin.stance)>=0 ? -1 : 1;
  action.spin.flip=action.grab=action.twist=0;
  action.kickAge=.72;
  const restAge=t-(fall.turns ? fall.settledAt??t : fall.time);
  if(fall.riseAt==null && restAge>=(fall.turns ? .85 : 1.28) && remaining<2.8)fall.riseAt=t;
  rider.recovery=fall.riseAt==null ? 1 : Math.max(0,fall.riseAt+FALL_RISE_SECONDS-t);
  rider.status=fall.riseAt==null ? '転倒' : '起き上がり中';
  rider.until=t+dt;
}

function land(rider, grade, time, game, softLanding=false, balancedLanding=false) {
  const {freeSteer,layout,paired}=game;
  const verticalSurfaceSpeed = (grade.x * rider.vx + grade.z * rider.vz + grade.t);
  const normalLength = freeSteer ? Math.hypot(grade.x, 1, grade.z) : 1;
  const impact = (freeSteer ? Math.max(0, verticalSurfaceSpeed - rider.vy) : Math.abs(rider.vy - verticalSurfaceSpeed)) / normalLength;
  // An open rider can still flex on impact. Airborne tuck controls spin,
  // while the legs absorb the load after the deck meets the landing slope.
  const contactFlex=softLanding && rider.boardActions?.spin.flight?.turn ? Math.max(.96,rider.crouch) : rider.crouch;
  const load = impact*(1-(softLanding ? .66 : .44)*contactFlex);
  if (layout==='moguls') {
    const loss = clamp((impact-2)*.018,0,.23)*(1-.76*rider.crouch);
    rider.vx *= 1-loss;
    rider.vz *= 1-loss;
  }
  const speed = Math.hypot(rider.vx, rider.vz);
  const descent = verticalSurfaceSpeed - grade.t;
  const boardAngle = Math.atan2(descent, speed || 1);
  const mismatch = Math.abs(rider.pitch - boardAngle);
  rider.air = false;
  rider.vy = 0;
  if (rider.launchKind === 'wave') rider.naturalLandings++;
  const landedFromJump = rider.launchKind === 'jump' && rider.airtime >= .08;
  const landedFromWave = rider.launchKind === 'wave' && rider.airtime >= .18 && impact > 3;
  if (freeSteer && (landedFromJump || landedFromWave)) {
    rider.touchdown = {
      time, x: rider.x, z: rider.z, heading: rider.heading, vx: rider.vx, vz: rider.vz,
      strength: clamp(impact / 17, .3, 1), flex:contactFlex-rider.crouch
    };
  }
  if (rider.airtime < (freeSteer ? .21 : .28)) return;
  rider.until = time + 1.7;
  if (descent < -1.0 && load < 21 && mismatch < .85) {
    rider.nice++;
    rider.combo++;
    rider.highestCombo = Math.max(rider.combo, rider.highestCombo);
    rider.boost = 1.05;
    if (!freeSteer) rider.score += 45 + Math.round(rider.airtime * 28) + rider.combo * 16;
    rider.status = '斜面に着地！';
    rider.speedBefore = speed;
    if (freeSteer) {
      // Remove the inward normal speed on contact, keeping momentum along the slope.
      const along = Math.min(impact / normalLength, 15);
      rider.vx -= along * grade.x;
      rider.vz -= along * grade.z;
    } else {
      const velocityGain = Math.min(4.0, Math.hypot(speed, Math.min(20, speed * .78, Math.abs(verticalSurfaceSpeed) + impact * .7)) - speed);
      const ratio = (speed + velocityGain) / Math.max(1, speed);
      rider.vx *= ratio;
      rider.vz *= ratio;
    }
    rider.speedAfter = Math.hypot(rider.vx, rider.vz);
  } else if (!balancedLanding && (load > 18 || mismatch > .88)) {
    if(!paired)rider.missed++;
    rider.combo = 0;
    rider.recovery = .65;
    rider.boost = 0;
    rider.vz *= .59;
    rider.vx *= .56;
    rider.status = '雲床で立て直す';
  } else {
    rider.combo = 0;
    rider.status = '着地';
  }
}

function takeOff(rider, kind, vy, time) {
  rider.air = true;
  rider.airtime = 0;
  rider.takeoff = time;
  rider.vy = vy;
  rider.launchKind = kind;
  if (rider.line) {
    rider.line.takeoffS=-rider.z;
    rider.line.takeoffX=rider.x;
  }
  if (rider.spin) {
    rider.spin.start=rider.spin.angle;
    const carry=rider.turnRate*.35;
    rider.spin.rate=Math.abs(carry)>.08 ? carry : 0;
    rider.spin.direction=Math.sign(rider.spin.rate);
    rider.spin.launchSide=rider.x-halfpipeCenter(rider.z);
    rider.spin.fast=false;
    rider.spin.lift=vy;
  }
  if (kind === 'wave') rider.naturalTakeoffs++;
  else rider.jumps++;
}

function moveOpenBoard(rider, input, local, dt, recovery, layout) {
  const forwardX = Math.sin(rider.heading), forwardZ = -Math.cos(rider.heading);
  const power = (input.drivePower ?? (input.push ? 22.2 : 0)) * (recovery ? .42 : 1) + (input.followPower ?? 0);
  // Project gravity onto the incline so a descent feeds the next climb.
  const slopeGravity = layout ? OPEN_SURF_GRAVITY / (1 + local.x**2 + local.z**2) : 15.8;
  const vx = rider.vx + (power * forwardX - slopeGravity * local.x) * dt;
  const vz = rider.vz + (power * forwardZ - slopeGravity * local.z) * dt;
  // Flexing on a mogul absorbs the climb's jolt and preserves more of the approach speed.
  const uphill = Math.max(0,local.x*forwardX+local.z*forwardZ);
  const resistance = layout==='moguls' ? .40+uphill*(2.45-2.12*rider.crouch) : (input.crouch ? .22 : .47)+(input.glideDrag??0);
  const forward = (vx * forwardX + vz * forwardZ) * Math.exp(-(input.brake ? 3.0 : resistance) * dt);
  const right = (vx * -forwardZ + vz * forwardX) * Math.exp(-(input.brake ? 8.2 : 5.3) * dt);
  rider.vx = forward * forwardX - right * forwardZ;
  rider.vz = forward * forwardZ + right * forwardX;
  const speed = Math.hypot(rider.vx, rider.vz);
  const limit = (input.speedLimit ?? openSpeedLimit(layout))
    + (layout==='moguls' ? rider.boost*1.6-rider.crouch*4 : rider.boost*3.8);
  if (input.brake && speed < .65) {
    rider.vx = rider.vz = 0;
  } else if (speed > limit) {
    rider.vx *= limit / speed;
    rider.vz *= limit / speed;
  }
}

// A ground touch travels with the partner until the next jump. Each airborne
// rider owns their own landing, even when the two touch down seconds apart.
function partnerContactSection(game,rider){
  const run=game.contest.partner;
  if(run.time!==null)return -1;
  const flight=run.flight?.feature;
  if(rider.air && flight)return flight.section;
  const s=SLOPESTYLE_START-rider.z;
  return PAIR_RIDGES.findIndex((wave,i)=>s<=wave.crest+18 && !run.sections[i].hits.has(i+'/0'));
}

function inJump(rider,run){
  return rider.air && (run.flight?.feature || rider.launchKind==='jump' || rider.y-rider.face>.30);
}

function checkPartnerContact(game,rider,section,bodyContact){
  if(!bodyContact || game.timedOut)return;
  const pair=game.contest,other=game.player,dx=rider.x-other.x,dz=rider.z-other.z;
  if(Math.abs(dx)>10 || Math.abs(dz)>10 || Math.abs(rider.y-other.y)>12)return;
  if(typeof bodyContact==='function' && !bodyContact(game))return;
  const t=game.time;
  if(!pair.touchLastStep && pair.lastContactAt!==t)pair.contactStart=t;
  // Brief gaps can be inaudible; the landing rule still sees a new physical touch.
  if(t-(pair.lastContactAt??-Infinity)>.18)pair.contactBeat=t;
  pair.lastContactAt=t;
  const side=Math.sign(dx*Math.cos(rider.heading)+dz*Math.sin(rider.heading))||pair.side;
  const airborne=inJump(rider,pair.partner) && inJump(other,pair.player);
  if(!pair.partnerTouch && pair.usedPartnerContact!==pair.contactStart && (section>=0 || airborne)){
    pair.partnerTouch={section,time:t,side,air:rider.air};
  }
  if(airborne){
    if(pair.partnerTouch)pair.partnerTouch.takeoff=rider.takeoff;
    if(pair.playerTouch?.takeoff!==other.takeoff){
      pair.playerTouch={section:pair.player.flight?.feature?.section??section,time:t,
        side:-side,air:true,takeoff:other.takeoff};
    }
  }
}

function moveRider(rider, input, game, dt, height,sampleRiders) {
  const { time, variant, variableWaves, freeSteer, layout } = game;
  const gravity = freeSteer ? OPEN_SURF_GRAVITY : GRAVITY;
  const startTime = variableWaves ? time - dt : time;
  const sample = variableWaves ? .04 : .2;
  const partner=game.paired && rider===game.partner;
  const local = gradient(height, rider.x, rider.z, startTime, variant, sample);
  const startVx = rider.vx, startVz = rider.vz;
  const ridgeRide=layout==='slopestyle-ridges';
  const progress=SLOPESTYLE_START-rider.z;
  const launchRamp=game.paired && PAIR_RIDGES.find(wave=>Math.abs(progress-wave.crest)<43);
  const liftLimit=ridgeRide ? (launchRamp ? 49+launchRamp.height*.30 : RIDGE_LIFT_LIMIT) : Infinity;
  const tangentSpeed=Math.min(liftLimit,local.x*rider.vx+local.z*rider.vz+local.t);
  const drag = input.brake ? 1.86 : input.crouch ? .22 : .47;
  const power = (input.push ? 22.2 : 8.7) + (input.followPower ?? 0);
  const recovery = rider.recovery > 0;
  rider.recovery = Math.max(0, rider.recovery - dt);
  rider.boost = Math.max(0, rider.boost - dt);
  if (layout==='moguls' || game.cloudLandings) rider.crouch += (Number(Boolean(input.crouch))-rider.crouch)*(1-Math.exp(-dt*13));
  if (freeSteer) {
    const speed = Math.hypot(startVx, startVz);
    const target = input.x * (rider.air ? (rider.spin || rider.boardActions ? 0 : .69) : 2.13 - Math.min(40,speed) * .020);
    rider.turnRate += (target - rider.turnRate) * (1 - Math.exp(-dt * 8));
    rider.heading += rider.turnRate * dt;
  } else {
    rider.heading += (input.x * .94 - rider.heading) * Math.min(1, dt * (rider.air ? 1.25 : 2.8));
  }
  const crossSlope = layout && !rider.air
    ? Math.atan(local.x * Math.cos(rider.heading) + local.z * Math.sin(rider.heading)) : 0;
  const bankInput = rider.air && (rider.boardActions || (rider.spin && input.x*rider.spin.direction<0)) ? 0 : input.x;
  const touch=partner && game.contest.partnerTouch;
  const contactLean=touch ? touch.side*.08*Math.max(0,1-(time-touch.time)/.45) : 0;
  const bank = crossSlope - bankInput * (layout ? .28 : .48) + contactLean;
  rider.roll += (bank - rider.roll) * Math.min(1, dt * 5);
  rider.grade = freeSteer ? local.z * Math.cos(rider.heading) - local.x * Math.sin(rider.heading) : local.z;
  rider.face = height(rider.x, rider.z, time, variant);
  if (!rider.air) {
    if (freeSteer) {
      moveOpenBoard(rider, input, local, dt, recovery, layout);
    } else {
      const target = Math.sin(rider.heading) * Math.min(21, -rider.vz * .91);
      rider.vx += ((target - rider.vx) * 3.15 - local.x * 9.3) * dt;
      rider.vz += (-power * (recovery ? .42 : 1) - 15.8 * local.z - rider.vz * drag - rider.boost * 6.4) * dt;
      rider.vz = clamp(rider.vz, -(input.speedLimit ?? 40) - rider.boost * 3.8, -2);
    }
    const speed = Math.hypot(rider.vx, rider.vz);
    const incline = freeSteer ? Math.atan(-rider.grade) : Math.atan2(local.x * rider.vx + local.z * rider.vz, speed);
    const pitchRate=ridgeRide && incline>.26 ? 29 : 12;
    rider.pitch += (incline - rider.pitch) * Math.min(1, dt * pitchRate);
    if (!freeSteer) rider.score += Math.max(0, -rider.vz - 6) * Math.max(.04, rider.grade + .2) * dt;
    if (input.jump && !recovery) {
      const rise = local.x * rider.vx + local.z * rider.vz + local.t;
      const impulse = layout==='moguls' ? 8.7
        : layout.startsWith('slopestyle') ? slopestyleJumpImpulse(rider.x/game.ridgeWidth) : layout?.startsWith('halfpipe') ? 13.7 : 16.9;
      const upward = freeSteer ? rise + impulse / (1 + .075 * Math.max(0, rise))
        : Math.max(5.7, 10.6 + clamp(rise, -5.0, 7.2));
      takeOff(rider, 'jump', Math.min(liftLimit,upward), time);
      rider.windTakeoff = '';
      rider.reboundTakeoff = 0;
      if (layout==='halfpipe-fork') rider.forkTakeoff=false;
    }
  }
  if (rider.spin) moveHalfpipeSpin(rider,input,dt);
  if (rider.air) {
    rider.airtime += dt;
    if (variableWaves) rider.y += rider.vy * dt - .5 * gravity * dt * dt;
    rider.vy -= gravity * dt;
    const speed = freeSteer ? Math.hypot(rider.vx,rider.vz) : -rider.vz;
    let targetPitch=input.brake ? .42 : Math.atan2(rider.vy,Math.max(8,speed))*.57;
    const landingIn=rider.boardActions?.spin.flight?.touch-time;
    if(game.paired && landingIn>0 && landingIn<.29 && PAIR_RIDGES.some(wave=>progress>wave.crest && progress<wave.crest+184)){
      const contact=gradient(height,rider.x+rider.vx*landingIn,rider.z+rider.vz*landingIn,time+landingIn,variant,sample);
      const tangentPitch=Math.atan2(contact.x*rider.vx+contact.z*rider.vz,Math.max(8,speed));
      targetPitch+=(tangentPitch-targetPitch)*(1-landingIn/.29);
    }
    rider.pitch+=(targetPitch-rider.pitch)*Math.min(1,dt*3.4);
    if (!freeSteer) {
      rider.vx += Math.sin(rider.heading) * 4.4 * dt;
      if (input.brake) rider.vz *= Math.exp(-.46 * dt);
    }
    if (!variableWaves) rider.y += rider.vy * dt;
  }
  const stepVx = variableWaves ? (startVx + rider.vx) * .5 : rider.vx;
  const stepVz = variableWaves ? (startVz + rider.vz) * .5 : rider.vz;
  const nextX = rider.x + stepVx * dt;
  rider.x = freeSteer ? nextX : clamp(nextX, -52, 52);
  if (!freeSteer && Math.abs(rider.x) >= 51.999) rider.vx *= -.30;
  rider.z += stepVz * dt;
  const surface = height(rider.x, rider.z, time, variant);
  if(partner && rider.air)checkPartnerContact(game,rider,partnerContactSection(game,rider),sampleRiders);
  const spin=rider.boardActions?.spin;
  const turn=spin?.flight?.turn;
  const tumbling=rider.air && turn?.pitchDirection;
  const flip=tumbling ? boardFlipAngle(spin,game.paired) : 0;
  const angle=tumbling ? Math.atan2(Math.sin(flip),Math.cos(flip)) : 0;
  const approaching=game.paired && rider.air && (rider.airtime>.16 || rider.launchKind==='jump' || turn) && rider.y-surface<6
    && rider.vy<local.x*rider.vx+local.z*rider.vz+local.t;
  const touchFloor=approaching && game.cloudLandings?.length
    ? (x,z,t,seed)=>height(x,z,t,seed)-windCloudSink(x,z,t,game.cloudLandings,RIDGE_CLOUD_PRESS) : height;
  const landingGrade=approaching ? gradient(touchFloor,rider.x,rider.z,time,variant,sample) : null;
  const bumped=game.paired && (partner?game.contest.partnerTouch:game.contest.playerTouch);
  if(partner && approaching && !bumped){
    // Open out of the trick and level the base against the receiving slope.
    const closing=landingGrade.x*rider.vx+landingGrade.z*rider.vz+landingGrade.t-rider.vy;
    const room=Math.max(0,rider.y-surface)/Math.max(1,closing);
    const settle=1-Math.exp(-dt*26*clamp(1-room/.34,0,1));
    const sin=Math.sin(rider.heading),cos=Math.cos(rider.heading);
    rider.pitch+=(Math.atan(landingGrade.x*sin-landingGrade.z*cos)-rider.pitch)*settle;
    rider.roll+=(Math.atan(landingGrade.x*cos+landingGrade.z*sin)-rider.roll)*settle;
    spin.flip-=Math.atan2(Math.sin(spin.flip),Math.cos(spin.flip))*settle;
    spin.yaw+=(Math.round(spin.yaw/Math.PI)*Math.PI-spin.yaw)*settle;
  }
  const contact=approaching ? landingDeckContact(rider,landingGrade,touchFloor,time,variant) : null;
  const tipped=contact ? contact.normalUp<0 : !game.paired && Math.abs(angle)>.55;
  const deckContact=contact ? contact.floorY-surface : tipped ? deckClearanceForPitch(angle) : 0;
  const bodyContact=tipped ? contact
    ? touchFloor(rider.x,rider.z,time,variant)-surface+bodyClearanceForPitch(Math.acos(clamp(contact.normalUp,-1,1)))*contact.normalLength
    : bodyClearanceForPitch(angle) : -Infinity;
  if (!rider.air) {
    // The surface can push the board up but cannot pull it down. When the
    // ballistic path stays above the crest, leave with the incoming tangent speed.
    const ballistic = rider.y + tangentSpeed * dt - .5 * gravity * dt * dt;
    // A soft cloud still supports the board through tiny downward changes in grade.
    const compressing=layout==='halfpipe-rebound' && time-(rider.touchdown?.time ?? -2)<.82;
    const clearance=compressing && tangentSpeed<=0 ? .002 : .00005;
    if (variableWaves && ballistic > surface + clearance) {
      takeOff(rider, 'wave', tangentSpeed - gravity * dt, startTime);
      rider.airtime = dt;
      rider.y = ballistic;
      if (layout==='halfpipe-wind') rider.windTakeoff = windCloudWave(rider.x,rider.z,time,variant,true)>.24 ? 'strong' : '';
      if (layout==='halfpipe-fork' && rider.spin) {
        const side=rider.x-valleyForkCenter(rider.z);
        rider.forkTakeoff=valleyForkJoin(rider.z)>.6 && side< -19 && side> -52 && rider.spin.lift>15;
      }
      if (layout==='halfpipe-rebound') rider.reboundTakeoff = game.cloudLandings.reduce((depth,mark)=>depth+reboundCloud(rider.x,rider.z,time,mark),0);
    } else {
      rider.y = surface;
    }
    if(partner)checkPartnerContact(game,rider,partnerContactSection(game,rider),sampleRiders);
  } else if (rider.y <= surface+Math.max(deckContact,bodyContact) && (variableWaves || rider.vy <= 0 || rider.airtime > .14)) {
    const boardMiss=rider.y>surface+deckContact;
    rider.y = surface;
    const previousTouchdown = rider.touchdown;
    const where=SLOPESTYLE_START-rider.z;
    const softTouchdown=game.paired && PAIR_RIDGES.some(wave=>where>wave.crest+18 && where<wave.crest+184);
    const caughtEdge=Boolean(contact?.edge || contact?.end);
    const jumpSection=game.contest?.partner?.flight?.feature?.section;
    const contactFall=bumped && (bumped.takeoff===rider.takeoff ||
      (partner && bumped.section>=0 && jumpSection>=bumped.section && rider.airtime>=.28));
    const failed=contactFall || (!partner && (tipped || caughtEdge));
    if(failed){
      fallOnCloud(rider,time,turn,angle,boardMiss,contact,landingGrade??local);
      if(contactFall){
        const fall=rider.boardActions.fall;
        fall.edge=fall.edge || bumped.side;
        fall.bodyContact={...bumped};
        if(partner){
          game.contest.partnerTouch=null;
          game.contest.usedPartnerContact=game.contest.contactStart;
        }else game.contest.playerTouch=null;
      }
    }else{
      const balance=!partner && contact?.balance;
      land(rider,landingGrade??gradient(height,rider.x,rider.z,time,variant,sample),time,game,softTouchdown,partner || Boolean(balance));
      if(balance && rider.touchdown!==previousTouchdown)rider.touchdown.balance=balance;
    }
    if (!failed && (layout==='slopestyle-lines' || layout==='slopestyle-wind' || layout==='slopestyle-ridges') && rider.airtime>=.21) {
      // A sideways board scrubs part of its crosswise speed at first contact.
      const boardHeading=contact?.noseHeading??(rider.heading+(spin ? boardYawAngle(spin,game.paired) : 0));
      const sin=Math.sin(boardHeading), cos=Math.cos(boardHeading);
      const sideways=rider.vx*cos+rider.vz*sin;
      const before=Math.hypot(rider.vx,rider.vz);
      rider.vx-=sideways*.68*cos;
      rider.vz-=sideways*.68*sin;
      if(contact && turn && turn.axis!=='pitch'){
        // Either end may lead. Keep the incoming momentum and let edge grip
        // settle it along the landed board, including tail-first landings.
        const stance=startVx*sin-startVz*cos<0 ? Math.PI : 0;
        const offset=boardHeading-stance-rider.heading;
        const change=Math.atan2(Math.sin(offset),Math.cos(offset));
        if(rider.touchdown!==previousTouchdown)rider.touchdown.rolloutTurn=change;
        rider.heading+=change;
        spin.yaw=spin.stance=stance;
      }
      const after=Math.hypot(rider.vx,rider.vz);
      if(layout!=='slopestyle-ridges') rider.slopeLanding=slopestyleLandingAt(rider.x,rider.z,time,layout==='slopestyle-wind'?variant:null);
      if(!partner && before-after>3.1 && !rider.recovery){
        const mark=rider.touchdown!==previousTouchdown && rider.touchdown;
        if(mark && !mark.balance && game.paired && contact?.normalUp>=.88 && before-after<=3.8){
          mark.balance={side:Math.sign(sideways),end:0};
        }
        if(!mark?.balance)rider.status='板が横を向いて減速';
      }
    }
    if (game.cloudLandings && rider.touchdown!==previousTouchdown) {
      rider.touchdown.returning=layout==='halfpipe-rebound' && rider===game.player;
      if(game.cloudLandings.length===4) game.cloudLandings.shift();
      game.cloudLandings.push(rider.touchdown);
    }
    if (rider.line) recordLineLanding(rider,time,variant);
    if (rider.spin) recordSpinLanding(rider,time);
  }
}

export function stepSurf(game, input, dt) {
  if (game.phase !== 'play') return;
  if (game.time + dt >= RIDE_SECONDS) {
    game.time += dt;
    game.phase = 'finished';
    return;
  }
  advanceSurf(game, input, dt);
}

const HALF_SPIN_SECONDS=.94, FULL_SPIN_SECONDS=1.52;
const SPIN_INPUT_WINDOW=.075, SPIN_LANDING_MARGIN=.13;
const COMPOUND_SECONDS=1.96, COMPOUND_INPUT_WINDOW=1.0;
const SHIFT_SECONDS=.45, SHIFT_INPUT_WINDOW=.68, GRAB_RELEASE_MARGIN=.19;
const COMPOUND_RISE=5.8/OPEN_SURF_METRES_PER_UNIT;
const FULL_SPIN_RISE=3.6/OPEN_SURF_METRES_PER_UNIT;

function forecastRidgeFlight(rider, time, variant, height) {
  // Airborne horizontal velocity is constant. Check the floor along that
  // trajectory because the next shoulder can meet the board before the low cloud.
  let rise=0;
  for(let elapsed=1/30;elapsed<=5;elapsed+=1/30){
    const gained=rider.vy*elapsed-.5*OPEN_SURF_GRAVITY*elapsed**2;
    if(rider.y+gained<=height(rider.x+rider.vx*elapsed,rider.z+rider.vz*elapsed,time+elapsed,variant)) return {touch:time+elapsed,rise};
    rise=Math.max(rise,gained);
  }
  return {touch:time+5,rise};
}

// At the end of a trick the planned rotation slows down. Opening the tuck
// reduces the remaining angular velocity, but only ground contact can stop it.
function coastAngle(planned, previous, offset, signedRate, dt) {
  const direction=Math.sign(signedRate);
  const scheduledTravel=(planned+offset-previous)*direction;
  return offset+direction*Math.max(0,Math.abs(signedRate)*dt-scheduledTravel);
}

const yawExtensionTime=(flight,turn)=>flight.finale ? .25 : turn.axis==='compound' ? .32 : .55;
const pitchExtensionTime=turn=>turn.axis==='pitch' ? .94 : .69;

export function canExtendYaw(game,flight,turn,remaining){
  return turn.axis!=='pitch' && game.contest && (!game.paired || turn.age<turn.duration)
    && turn.turns<(flight.finale?6:4) && remaining>turn.duration-turn.age+yawExtensionTime(flight,turn)+SPIN_LANDING_MARGIN;
}
export function canExtendPitch(game,turn,remaining){
  return game.paired && turn.pitchDirection && !turn.inverts && turn.flipAge>.12
    && turn.flipAge<turn.flipDuration && remaining>turn.flipDuration-turn.flipAge+pitchExtensionTime(turn)+SPIN_LANDING_MARGIN;
}

function updateRidgeSpin(rider, input, dt, game, height) {
  const action=rider.boardActions, spin=action.spin, time=game.time;
  const steer=Math.abs(input.x)>.26 ? Math.sign(input.x) : 0;
  const pressed=steer!==spin.steer ? steer : 0;
  const vertical=Math.abs(input.z)>.45 ? Math.sign(input.z) : 0;
  const pitchPressed=vertical!==spin.vertical ? vertical : 0;
  spin.steer=steer;
  spin.vertical=vertical;
  if(!rider.air){
    // A deliberate carve in the last part of the lip can carry through takeoff.
    if(game.paired && input.crouch && pressed && rider.pitch>.20){
      spin.lipDirection=pressed;spin.lipTime=time;
    }
    const turn=spin.flight?.turn;
    const landingFlip=boardFlipAngle(spin,game.paired);
    if(turn){
      const pitch=turn.axis==='pitch';
      const pitchAligned=!turn.pitchDirection || turn.flipAge>=turn.flipDuration;
      const done=turn.age>=turn.duration && pitchAligned
        || (pitch && Math.abs(Math.sin(landingFlip*.5))<.27 && turn.age>turn.duration*.65);
      const landingYaw=boardYawAngle(spin,game.paired);
      const halfTurns=Math.round(landingYaw/Math.PI);
      spin.stance=halfTurns%2*Math.PI;
      spin.yaw=spin.stance+(landingYaw-halfTurns*Math.PI);
      if(done && successfulLanding(rider,time,game.paired)){
        spin.landedTurns=pitch ? 0 : turn.turns;
        spin.landedFlip=turn.pitchDirection??0;
        spin.landedInverts=turn.pitchDirection ? turn.inverts??1 : 0;
        spin.landedAt=time;
      }
    }
    if(game.paired){
      if(turn)spin.flip=Math.atan2(Math.sin(landingFlip),Math.cos(landingFlip));
      else spin.flip*=Math.exp(-dt*14);
    }else spin.flip=0;
    spin.flight=null;
    if(!turn || !game.paired)spin.yaw+=(spin.stance-spin.yaw)*Math.min(1,dt*12);
    return;
  }
  const flight=spin.flight??={
    ...forecastRidgeFlight(rider,time,game.variant,height),
    // The partner steers into position on the ground and cues its trick separately in the air.
    direction:game.paired && rider===game.player && input.crouch && steer===spin.lipDirection && time-spin.lipTime<.32 ? steer : 0,
    pitchDirection:0,pitchAt:0,startAt:0,full:false,turn:null,
    finale:game.paired && Math.abs(SLOPESTYLE_START-rider.z-FINAL_PAIR_CREST)<46
  };
  const remaining=flight.touch-time;
  // Allow a brief lift-off transition so a steering correction at the lip
  // does not trigger a trick before the controls are offered in the air.
  const clearOfLip=rider.airtime>=.12;
  flight.canHalf=clearOfLip && remaining>=HALF_SPIN_SECONDS+SPIN_LANDING_MARGIN+SPIN_INPUT_WINDOW;
  flight.canFull=clearOfLip && flight.rise>=FULL_SPIN_RISE && remaining>=FULL_SPIN_SECONDS+SPIN_LANDING_MARGIN+SPIN_INPUT_WINDOW;
  flight.canBig=game.paired && flight.canFull && remaining>=FULL_SPIN_SECONDS+.55+SPIN_LANDING_MARGIN+SPIN_INPUT_WINDOW;
  flight.canFlip=flight.finale && clearOfLip && remaining>.36 && rider.y-rider.face>2;

  // The runway for a second axis is the airtime still available to complete it.
  const neededAirtime=flight.turn ? 1.60 : 1.72;
  flight.canCompound=game.paired && clearOfLip && flight.rise>=COMPOUND_RISE && remaining>neededAirtime;
  if(!input.crouch || time-flight.pitchAt>COMPOUND_INPUT_WINDOW)flight.pitchDirection=0;
  if(!flight.turn && input.crouch && action.trickAge>=.72){
    if(pitchPressed && (flight.rise>=COMPOUND_RISE || flight.finale)){
      flight.pitchDirection=pitchPressed;
      flight.pitchAt=time;
    }
    if(flight.pitchDirection && flight.canCompound && (steer || flight.direction)){
      const turns=input.requestedTurns>=3 && remaining>COMPOUND_SECONDS+.48 ? 3 : 2;
      const duration=Math.min(COMPOUND_SECONDS+.32*(turns-2),remaining-.14);
      flight.turn={axis:'compound',direction:steer||flight.direction,pitchDirection:flight.pitchDirection,
        start:spin.yaw,begins:time,compoundAt:time,age:0,duration,turns,
        flipAge:0,flipDuration:Math.min(1.86,duration-.10)};
      flight.direction=flight.pitchDirection=0;
    }else if(flight.pitchDirection && flight.canFlip && (!flight.canCompound || time-flight.pitchAt>=.095)){
      flight.turn={axis:'pitch',direction:flight.pitchDirection,pitchDirection:flight.pitchDirection,
        begins:time,age:0,duration:1.53,turns:2,flipAge:0,flipDuration:1.53};
      flight.pitchDirection=0;
    }
  }
  if(!flight.turn){
    if(input.tighten && flight.canFull) flight.full=true;
    if(action.trickAge<.72){
      flight.direction=0;
      return;
    }
    if(pressed && (flight.canHalf || (game.paired && rider===game.player && !clearOfLip)) && !flight.direction){
      flight.direction=pressed;
      flight.startAt=time+SPIN_INPUT_WINDOW;
    }
    if(!flight.canHalf || !flight.direction || time<flight.startAt || (flight.pitchDirection && input.crouch)) return;
    const full=(flight.full || input.requestedTurns>=2) && input.crouch && remaining>=FULL_SPIN_SECONDS+SPIN_LANDING_MARGIN;
    // The direction has already spent its input window here.
    const big=game.paired && flight.rise>=FULL_SPIN_RISE
      && remaining>=FULL_SPIN_SECONDS+.55+SPIN_LANDING_MARGIN && (input.big ?? input.crouch);
    const extra=big && input.requestedTurns===4 && remaining>=FULL_SPIN_SECONDS+1.10+SPIN_LANDING_MARGIN;
    const duration=extra ? FULL_SPIN_SECONDS+1.10 : big ? FULL_SPIN_SECONDS+.55 : full ? FULL_SPIN_SECONDS : HALF_SPIN_SECONDS;
    const direction=flight.direction;
    flight.direction=0;
    if(remaining<duration+SPIN_LANDING_MARGIN) return;
    flight.turn={direction,start:spin.yaw,begins:time,age:0,duration,turns:extra?4:big?3:full?2:1};
  }
  const turn=flight.turn;
  // Either direction can come first. The second input adds its axis from zero
  // while the existing axis continues along its current trajectory.
  flight.canCombineTurn=flight.canCompound && time-turn.begins<=COMPOUND_INPUT_WINDOW
    && (turn.axis==='pitch' || (!turn.pitchDirection && turn.turns>=2));
  if(flight.canCombineTurn && input.crouch){
    if(!turn.pitchDirection && turn.turns>=2 && pitchPressed){
      Object.assign(turn,{axis:'compound',compoundAt:time,pitchDirection:pitchPressed,
        flipAge:0,flipDuration:Math.min(1.86,remaining-.14)});
    }else if(turn.axis==='pitch' && pressed){
      Object.assign(turn,{axis:'compound',compoundAt:time,direction:pressed,start:spin.yaw,
        age:0,duration:Math.min(COMPOUND_SECONDS,remaining-.14)});
    }
  }
  const previousFlip=spin.flip;
  let previousYaw=spin.yaw;
  const posture=.18+.82*rider.crouch;
  const addingPitch=Boolean(turn.pitchDirection && vertical && input.tighten);
  const morePitchTime=pitchExtensionTime(turn);
  flight.canAddPitch=canExtendPitch(game,turn,remaining);
  if(addingPitch && vertical===turn.pitchDirection && flight.canAddPitch){
    const rate=turn.pitchDirection*Math.PI**2*Math.sin(Math.PI*turn.flipAge/turn.flipDuration)/turn.flipDuration;
    turn.flipFrom=spin.flip;
    turn.flipRate=turn.pitchVelocity??rate;
    turn.pitchCoast=0;
    turn.flipDuration+=morePitchTime-turn.flipAge;
    turn.flipAge=0;
    turn.inverts=2;
    if(turn.axis==='pitch')turn.duration=turn.flipDuration;
  }
  if(turn.pitchDirection){
    turn.flipAge=Math.min(turn.flipDuration,turn.flipAge+dt);
    const u=turn.flipAge/turn.flipDuration;
    if(turn.inverts===2){
      const target=turn.pitchDirection*4*Math.PI, distance=target-turn.flipFrom;
      const rate=turn.pitchDirection*Math.min(Math.abs(turn.flipRate),3*Math.abs(distance)/turn.flipDuration);
      spin.flip=turn.flipFrom+distance*u*u*(3-2*u)+rate*turn.flipDuration*u*(1-u)*(1-u);
    }else spin.flip=turn.pitchDirection*Math.PI*(1-Math.cos(Math.PI*u));
    if(game.paired){
      if(u>.5){
        const rate=turn.pitchDirection*posture*Math.min(1.85,Math.PI*2*(turn.inverts??1)/turn.flipDuration*.35);
        turn.pitchCoast=coastAngle(spin.flip,previousFlip,turn.pitchCoast??0,rate,dt);
        spin.flip+=turn.pitchCoast;
      }
      turn.pitchVelocity=(spin.flip-previousFlip)/dt;
    }
  }
  if(turn.axis==='pitch'){
    turn.age=turn.flipAge;
    return;
  }
  const extendTime=yawExtensionTime(flight,turn);
  flight.canAddTurn=canExtendYaw(game,flight,turn,remaining);
  const holdingEdge=game.paired && rider===game.player && !turn.pitchDirection && input.crouch &&
    steer===turn.direction && turn.age>turn.duration*.52;
  if((input.tighten || holdingEdge) && !addingPitch && flight.canAddTurn){
    // Continue the existing rotation from its current angle on another tuck.
    const u=turn.age/turn.duration;
    const oldDistance=turn.start+turn.direction*turn.turns*Math.PI-(turn.segmentStart??turn.start);
    const rate=turn.segmentStart===undefined ? oldDistance*.5*Math.PI*Math.sin(Math.PI*u)/turn.duration
      : oldDistance*6*u*(1-u)/turn.duration+turn.segmentRate*(3*u*u-4*u+1);
    const left=turn.duration-turn.age;
    // Carry the board's actual angle and rate into the extended trick.
    const rawRate=turn.yawVelocity??rate;
    const segmentStart=boardYawAngle(spin,game.paired);
    const segmentRate=(segmentStart-boardYawAngle(spin,game.paired,spin.yaw-rawRate*dt))/dt;
    previousYaw=segmentStart;
    turn.turns++;turn.age=0;turn.duration=left+extendTime;
    turn.segmentStart=segmentStart;
    const distance=Math.abs(turn.start+turn.direction*turn.turns*Math.PI-spin.yaw);
    turn.segmentRate=turn.direction*Math.min(Math.abs(segmentRate),3*distance/turn.duration);
    turn.yawCoast=0;
  }
  turn.age=Math.min(turn.duration,turn.age+dt);
  const fraction=turn.age/turn.duration;
  const eased=.5-.5*Math.cos(Math.PI*fraction);
  if(turn.segmentStart!==undefined){
    // Preserve the exact target even when the rider tucks mid-spin.
    const target=turn.start+turn.direction*turn.turns*Math.PI;
    const u=fraction;
    spin.yaw=turn.segmentStart+(target-turn.segmentStart)*u*u*(3-2*u)
      +turn.segmentRate*turn.duration*u*(1-u)*(1-u);
  }else spin.yaw=turn.start+turn.direction*turn.turns*Math.PI*eased;
  if(game.paired){
    if(fraction>.5){
      const segment=turn.start+turn.direction*turn.turns*Math.PI-(turn.segmentStart??turn.start);
      const rate=turn.direction*posture*Math.min(2.25,Math.abs(segment)/turn.duration*.35);
      turn.yawCoast=coastAngle(spin.yaw,previousYaw,turn.yawCoast??0,rate,dt);
      spin.yaw+=turn.yawCoast;
    }
    turn.yawVelocity=(spin.yaw-previousYaw)/dt;
  }
}

function updateTimedGrab(rider,input,room,beforeTurn,beforeAxis,wasWindingUp,time){
  const action=rider.boardActions, flight=action.spin.flight, turn=flight?.turn;
  const keys=Number(Boolean(input.grab))+2*Number(Boolean(input.melon));
  const pressed=keys & ~action.grabKeys;
  const remaining=(flight?.touch??time)-time;
  const windingUp=!turn && (flight?.direction || flight?.pitchDirection);
  const tucked=turn?.pitchDirection ? turn.flipAge>=.20
    : turn ? turn.age>=.17 : !windingUp && rider.airtime>=.19;
  const canRequest=rider.air && remaining>.31 && keys!==3;
  action.grabReady=canRequest && tucked && room>.70 && action.trickAge>=.72;
  action.grabKeys=keys;
  action.releasedGrab=0;
  const startingTurn=turn && turn!==beforeTurn;
  const addingAxis=turn && turn===beforeTurn && turn.axis!==beforeAxis;
  if(!rider.air || keys===3 || (!wasWindingUp && (startingTurn || windingUp))){
    action.activeGrab=action.queuedGrab=0;
    return;
  }
  if(action.activeGrab && (!(keys & action.activeGrab) || remaining<GRAB_RELEASE_MARGIN)){
    action.releasedGrab=action.activeGrab;
    action.activeGrab=0;
  }
  if(!(keys & action.queuedGrab) || !canRequest)action.queuedGrab=0;
  // A separate press may wait for the tuck. Keep an existing hold across a second axis.
  if(canRequest && !addingAxis && !input.trickDirection && pressed===keys && keys){
    action.queuedGrab=keys;
  }
  if(!action.activeGrab && action.queuedGrab && action.grabReady){
    action.activeGrab=action.queuedGrab;
    action.queuedGrab=0;
    action.grabSide=action.activeGrab===2?-1:1;
  }
}

// The left palm reaches the nose-side rail and the right palm the tail-side rail.
export function inGrabTrimWindow(rider,time){
  const flight=rider.boardActions.spin.flight,turn=flight?.turn;
  return Boolean(turn?.pitchDirection && rider.vy<0 && flight.touch-time<=.95 && turn.flipAge>=turn.flipDuration*.55);
}
function trimLandingWithGrab(rider,input,dt,time){
  const action=rider.boardActions, spin=action.spin, turn=spin.flight?.turn;
  if(!inGrabTrimWindow(rider,time))return;
  const hand=action.activeGrab;
  if(!hand || input.grab===input.melon || !(hand===1 ? input.grab : input.melon))return;
  const grip=clamp((action.grab-.40)/.60,0,1);
  const upright=clamp((Math.cos(spin.flip)-.10)/.55,0,1);
  const pull=(hand===2 ? 1 : -1)*grip*upright*1.30*dt;
  // Keep the angle the rider set when the hand releases. The flip still coasts.
  turn.grabPitch=clamp((turn.grabPitch??0)+pull,-.40,.40);
}

function moveBoardRider(rider, input, dt, game, height, waiting=false,bodyContact=false) {
  const action=rider.boardActions;
  if(isBoardDown(rider,game.time)){
    slideAfterFall(rider,game,height,dt);
    return;
  }
  if(action.fall && rider.status==='起き上がり中'){
    rider.recovery=0;
    rider.status='';
  }
  const previousY=rider.y;
  const beforeFlight=action.spin.flight, beforeTurn=beforeFlight?.turn, beforeAxis=beforeTurn?.axis;
  const wasWindingUp=!beforeTurn && Boolean(beforeFlight?.direction || beforeFlight?.pitchDirection);
  const advancingAirSpin=game.paired && rider.air;
  if(advancingAirSpin){
    updateRidgeSpin(rider,input,dt,game,height);
    if(rider===game.player)trimLandingWithGrab(rider,input,dt,game.time);
  }
  moveRider(rider,waiting?{...input,brake:true}:input,game,dt,height,bodyContact);
  if(!rider.air && input.push && action.kickAge<0) action.kickAge=0;
  if(action.kickAge>=0) action.kickAge=Math.min(.72,action.kickAge+dt);
  const room=rider.air ? clamp((rider.y-rider.face-.75)/Math.max(2,-rider.vy*.24),0,1) : 0;
  if(game.paired && (!advancingAirSpin || !rider.air))updateRidgeSpin(rider,input,dt,game,height);
  const turn=action.spin.flight?.turn;
  const duration=game.paired ? SHIFT_SECONDS : .72;
  const timeToLand=(action.spin.flight?.touch??game.time)-game.time;
  const spinSettledInAir=!turn || (turn.pitchDirection ? turn.flipAge>=.20 : turn.age>=.10);
  const shiftWindow=game.paired ? spinSettledInAir && rider.airtime>=.14 && timeToLand>duration+.09
    && !action.activeGrab && action.grab<.12 : !turn;
  const canShift=shiftWindow && room>.6 && action.trickAge>=.72;
  if(game.paired && input.trickDirection && !input.grab && !input.melon){
    action.shiftUntil=game.time+SHIFT_INPUT_WINDOW;
    action.shiftDirection=input.trickDirection;
  }
  const shift=game.paired ? (game.time<=action.shiftUntil && !input.grab && !input.melon ? action.shiftDirection : 0)
    : input.trickDirection;
  if(shift && canShift){
    action.trickAge=0;
    action.direction=shift;
    action.shiftUntil=-Infinity;
  }
  action.trickAge=rider.air && action.trickAge+dt<duration ? action.trickAge+dt : .72;
  action.trickReady=canShift && action.trickAge>=.72;
  action.twist=action.trickAge<.72 ? Math.sin(Math.PI*action.trickAge/duration)*room*action.direction : 0;
  if(game.paired)updateTimedGrab(rider,input,room,beforeTurn,beforeAxis,wasWindingUp,game.time);
  else{
    updateRidgeSpin(rider,input,dt,game,height);
    if(action.grab<.12 && (input.grab||input.melon))action.grabSide=input.melon?-1:1;
  }
  const held=game.paired ? action.activeGrab : action.grabSide<0 ? input.melon : input.grab;
  const target=held ? room : 0;
  action.grab=rider.air ? (action.grab+(target-action.grab)*Math.min(1,dt*16))*room : 0;
  releaseShoulderCloud(rider,game.time,(rider.y-previousY)/dt);
}

// Resolve physical contact on the entire course. Only the approach or flight
// of an actual jump may additionally turn this contact into a missed landing.
function separatePair(game,input,height,measure,dx,dy,dz){
  const p=game.player,m=game.partner;
  if(!measure && !input.pairPush)return;
  if(Math.abs(p.x-m.x)>10 || Math.abs(p.z-m.z)>10 || Math.abs(p.y-m.y)>12)return;
  // Keep the incoming side even when the centres would cross on this tick.
  const freeY=Number(p.air)+Number(m.air);
  if(!freeY || (!p.air && dy>0) || (!m.air && dy<0))dy=0;
  let length=Math.hypot(dx,dy,dz);
  if(length<.001){dx=-game.contest.side;dy=dz=0;length=1;}
  const normal={x:dx/length,y:dy/length,z:dz/length};
  for(let pass=0;pass<4;pass++){
    const push=measure ? measure(game,normal) : input.pairPush?.[pass];
    if(!push)break;
    if(measure)(input.pairPush??=[]).push(push);
    if(!game.timedOut)checkPartnerContact(game,m,partnerContactSection(game,m),true);
    const normalSpeed=r=>r.vx*normal.x+r.vz*normal.z+(r.air?r.vy*normal.y:0);
    const a=normalSpeed(p),b=normalSpeed(m);
    // The approaching rider yields. Even a fast rear contact may add only a
    // little drift to the other rider. Never rebound or exchange full speeds.
    const yielding=a<b;
    const slower=yielding?clamp(0,a,b):0;
    const glide=clamp((a+b)*.5,slower-.55,slower+.55);
    for(const rider of [p,m]){
      const side=rider===p?1:-1;
      const oldFloor=height(rider.x,rider.z,game.time,game.variant);
      rider.x+=side*.5*push.x;
      rider.z+=side*.5*push.z;
      const adjust=yielding ? glide-(rider===p?a:b) : 0;
      rider.vx+=adjust*normal.x;
      rider.vz+=adjust*normal.z;
      rider.face=height(rider.x,rider.z,game.time,game.variant);
      if(rider.air){
        rider.y=Math.max(rider.face,rider.y+side*push.y/freeY);
        rider.vy+=adjust*normal.y;
      }else rider.y+=rider.face-oldFloor;
    }
  }
}

export function advanceSurf(game, input, dt, bodyContact=input.pairBodyTouch, measureSeparation) {
  if(game.phase!=='play' || dt<=0)return;
  if(game.paired)game.contest.touchLastStep=game.contest.lastContactAt===game.time;
  game.time += dt;
  const p = game.player;
  const mate = game.partner;
  const marks = game.cloudLandings;
  const rebound=game.layout==='halfpipe-rebound';
  const pressureLife=game.layout==='slopestyle-ridges' ? RIDGE_CLOUD_PRESS.duration
    : rebound ? CLOUD_REBOUND_LENGTH : CLOUD_PRESS_LENGTH;
  while (marks?.length && game.time-marks[0].time >= pressureLife) marks.shift();
  const height = rebound ? (x,z,t,seed)=>reboundHalfpipeHeight(x,z,t,seed,marks)
    : surfHeight(game.freeSteer,game.variableWaves,game.layout,game.paired);
  if(game.contest){
    const run=game.contest;
    if(game.paired && (input.push || input.jump))game.parked=false;
    const otherRun=game.paired?run.partner:run.rival;
    const dx=p.x-mate.x,dy=p.y-mate.y,dz=p.z-mate.z;
    // Judging ends at the limit. Finish any jump or fall already in progress
    // on the same replay clock without recording another judged landing.
    if(game.timedOut){
      for(const rider of [p,mate]){
        if(rider.air)moveBoardRider(rider,{x:0,z:0,brake:true},dt,game,height);
        else if(isBoardDown(rider,game.time))slideAfterFall(rider,game,height,dt);
        else releaseShoulderCloud(rider,game.time);
      }
      separatePair(game,input,height,measureSeparation,dx,dy,dz);
      if(!p.air && !mate.air && !finishingFall(p,game.time) && !finishingFall(mate,game.time) && pairFinishShotComplete(game))game.phase='finished';
      return;
    }
    const otherInput=game.paired?partnerInput(game,dt,(input.push || input.jump) && !p.air):rivalInput(mate,game);
    for(const [rider,record,control] of [[p,run.player,input],[mate,otherRun,otherInput]]){
      if(record.time!==null){
        const coasting=game.paired && game.time-record.time<PAIR_FINISH_GLIDE_SECONDS;
        const rollout={
          x:coasting && rider===p ? input.x*.55 : 0,
          brake:!coasting || (rider===p && input.brake),
          crouch:coasting && control.crouch
        };
        moveBoardRider(rider,rollout,dt,game,height);
        continue;
      }
      const waiting=game.paired && rider===p && game.parked;
      moveBoardRider(rider,control,dt,game,height,waiting,bodyContact);
    }
    if(game.paired)separatePair(game,input,height,measureSeparation,dx,dy,dz);
    trackRun(run.player,p,game,dt,OPEN_SURF_METRES_PER_UNIT);
    trackRun(otherRun,mate,game,dt,OPEN_SURF_METRES_PER_UNIT);
    if(input.push || input.jump)game.parked=false;
    if(game.paired)scorePair(run);
    const recovering=game.paired && (finishingFall(p,game.time) || finishingFall(mate,game.time));
    if(run.player.time!==null && otherRun.time!==null){
      if(!recovering && (!game.paired || pairFinishShotComplete(game)))game.phase='finished';
    }else if(game.paired && game.time>=PAIR_PERFORMANCE_LIMIT-1e-8){
      game.time=PAIR_PERFORMANCE_LIMIT;
      game.timedOut=true;
      if(!p.air && !mate.air && !recovering && pairFinishShotComplete(game))game.phase='finished';
    }
    return;
  }
  if (game.parked && (input.push || input.jump)) game.parked = false;
  if(p.boardActions)moveBoardRider(p,input,dt,game,height,game.parked);
  else moveRider(p,game.parked?{...input,brake:true}:input,game,dt,height);
  if (game.freeSteer) {
    const { x, z, heading, vx, vz } = p;
    const rightX = Math.cos(heading), rightZ = Math.sin(heading);
    const targetX = x + 11 * rightX + .30 * vx;
    const targetZ = z + 11 * rightZ + .30 * vz;
    const dx = targetX - mate.x, dz = targetZ - mate.z;
    const distance = Math.hypot(dx, dz);
    const targetHeading = Math.atan2(dx, -dz);
    const difference = Math.atan2(Math.sin(targetHeading - mate.heading), Math.cos(targetHeading - mate.heading));
    const excess = clamp((distance - 15) * .46, 0, 16);
    const mateSpeed = Math.hypot(mate.vx,mate.vz);
    moveRider(mate, {
      x: distance > 1.5 ? clamp(difference * 1.55, -1, 1) : 0,
      push: distance > 6 && Math.abs(difference) < 1.18,
      brake: distance < 4 || (mateSpeed > 11 && Math.abs(difference) > 1.39),
      crouch: distance > 16, followPower: excess, speedLimit: openSpeedLimit(game.layout) + excess * .4
    }, game, dt, height);
    const offset = (mate.x - p.x) * rightX + (mate.z - p.z) * rightZ;
    const forward = (mate.x - p.x) * rightZ - (mate.z - p.z) * rightX;
    const safeWidth = 2.75 * Math.sqrt(Math.max(0,1 - (forward / 5.8) ** 2));
    if (Math.abs(offset) < safeWidth && Math.abs(mate.y - p.y) < .95) {
      const separation = (Math.sign(offset) || 1) * (safeWidth - Math.abs(offset));
      mate.x += separation * rightX;
      mate.z += separation * rightZ;
      if (!mate.air) mate.y=height(mate.x,mate.z,game.time,game.variant);
    }
    return;
  }
  const side = p.x > 33 ? -1 : p.x < -33 ? 1 : mate.x >= p.x - 2 ? 1 : -1;
  const targetX = clamp(p.x + side * (13 + Math.sin(game.time * .36) * 5.8), -47, 47);
  const lead = p.z - mate.z;
  const followPower = clamp((-lead - 8) * .51, 0, 15);
  moveRider(mate, {
    x: clamp((targetX - mate.x) * .15, -1, 1),
    push: lead < -3, brake: lead > 13, crouch: lead < -9,
    followPower, speedLimit: 40 + followPower * .44,
    jump: !game.variableWaves && lead > -14 && mate.grade < -.06 && mate.grade > -.28 && game.time - mate.takeoff > 3.8 && mate.vz < -13
  }, game, dt, height);
  const dx = mate.x - p.x, dz = mate.z - p.z;
  const spacing = Math.hypot(dx / 3.2, dz / 7);
  if (spacing < 1 && Math.abs(mate.y - p.y) < .95) {
    const direction = Math.sign(dx) || side;
    mate.x = clamp(p.x + direction * 3.2 * Math.sqrt(Math.max(0,1 - (dz / 7) ** 2)), -52, 52);
    mate.vx += direction * .7;
    const floor = height(mate.x, mate.z, game.time, game.variant);
    mate.y = game.variableWaves && !mate.air ? floor : Math.max(mate.y, floor);
  }
}

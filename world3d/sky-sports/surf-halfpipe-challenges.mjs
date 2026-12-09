import { halfpipeCenter, halfpipeHeight } from './surf-halfpipe.mjs?v=121vk';

function smoothstep(low,high,value) {
  const t=Math.max(0,Math.min(1,(value-low)/(high-low)));
  return t*t*(3-2*t);
}

function upperSlope(x,s,time,variant) {
  const centre=20+.49*s+1.2*Math.sin(s*.047+variant*.5);
  const width=1-smoothstep(6,17,Math.abs(x-centre));
  const height=5.5+.65*Math.sin(s*.045-time*.85+variant);
  return width*smoothstep(17,38,s)*(1-smoothstep(39,109,s))*height;
}

function nextBank(x,s) {
  const offset=s-128;
  const u=Math.max(0,1+offset/44);
  const shoulder=.72;
  const bank=offset>=0 ? 1-smoothstep(9,107,offset)
    : u<shoulder ? u*u/shoulder : 1-(1-u)**2/(1-shoulder);
  return 16*(1-smoothstep(7,20,Math.abs(x-18-.60*s)))*bank;
}

export function halfpipeLineHeight(x,z,time,variant) {
  return halfpipeHeight(x,z,time,variant)+upperSlope(x,-z,time,variant)+nextBank(x,-z);
}

export const HALFPIPE_LINE_GLSL=`
  float lineUpperSlope(vec2 p,float time,float variant){
    float s=-p.y, centre=20.+.49*s+1.2*sin(s*.047+variant*.5);
    float width=1.-smoothstep(6.,17.,abs(p.x-centre));
    float height=5.5+.65*sin(s*.045-time*.85+variant);
    return width*smoothstep(17.,38.,s)*(1.-smoothstep(39.,109.,s))*height;
  }
  float lineNextBank(vec2 p){
    float s=-p.y, offset=s-128., u=max(0.,1.+offset/44.);
    float bank=offset>=0. ? 1.-smoothstep(9.,107.,offset)
      : u<.72 ? u*u/.72 : 1.-(1.-u)*(1.-u)/.28;
    return 16.*(1.-smoothstep(7.,20.,abs(p.x-18.-.60*s)))*bank;
  }
  float halfpipeLineHeight(vec2 p,float time,float variant){
    return halfpipeHeight(p,time,variant)+lineUpperSlope(p,time,variant)+lineNextBank(p);
  }
`;

export function recordLineLanding(rider,time,variant) {
  const line=rider.line;
  if (rider.airtime<.22) return;
  const s=-rider.z;
  if (s>14 && s<74 && rider.x>17 && line.takeoffS<14) {
    const upper = upperSlope(rider.x,s,time,variant)>3.4;
    if (upper || !line.landing) line.landing=upper ? 'upper' : 'near';
  }
  if (line.landing==='upper' && line.takeoffS>105 && line.takeoffS<137
    && nextBank(line.takeoffX,line.takeoffS)>9 && rider.status==='斜面に着地！') {
    line.linked=true;
  }
}

export function moveHalfpipeSpin(rider, input, dt) {
  const spin=rider.spin;
  if (spin.wall) {
    if (Math.hypot(rider.vx,rider.vz)<8) {
      spin.wall=0;
      spin.crossed=false;
    } else if (!rider.air && Math.abs(rider.x-halfpipeCenter(rider.z))<7) {
      spin.crossed=true;
    }
  }
  if (rider.air && input.tighten) spin.fast=true;
  if (rider.air && !spin.direction && input.x) spin.direction=Math.sign(input.x);
  const steering=input.x*spin.direction>0 ? input.x : 0;
  const tuck = rider.air && spin.fast && input.crouch && steering!==0 ? 1 : 0;
  spin.tuck+=(tuck-spin.tuck)*(1-Math.exp(-dt*17));

  if (rider.air) {
    const normalRate=input.crouch?3.30:2.77;
    const turn=steering*(normalRate+(6.0-normalRate)*spin.tuck);
    const grip=steering ? 11 : 17;
    spin.rate+=(turn-spin.rate)*(1-Math.exp(-dt*grip));
    spin.angle+=spin.rate*dt;
  } else {
    spin.angle+=(spin.target-spin.angle)*(1-Math.exp(-dt*10));
  }
}

export function recordSpinLanding(rider,time) {
  const spin=rider.spin;
  const travelHeading=Math.atan2(rider.vx,-rider.vz);
  const direction=spin.angle-(travelHeading-rider.heading);
  const sideSlip=Math.abs(Math.sin(direction));
  const turned=Math.abs(spin.angle-spin.start);
  spin.target=Math.round(spin.angle/Math.PI)*Math.PI;
  spin.rate=0;
  if (rider.airtime<.22 || turned<.35) return;
  const grip=1-.36*sideSlip**2;
  rider.vx*=grip;
  rider.vz*=grip;
  const clean=sideSlip<.37 && rider.recovery===0;
  const halfTurn=turned>Math.PI*.73 && turned<Math.PI*1.25;
  const fullTurn=turned>Math.PI*1.73 && turned<Math.PI*2.25;
  const landedSpin=clean && (halfTurn || fullTurn);
  const launchedFromWall=Math.abs(spin.launchSide)>12 && Math.abs(spin.launchSide)<36;
  let linked=false;
  if (landedSpin && launchedFromWall) {
    const wall=Math.sign(spin.launchSide);
    linked=Boolean(spin.wall && wall!==spin.wall && spin.crossed);
    spin.linked=linked;
    spin.wall=wall;
    spin.crossed=false;
  }
  const trick=fullTurn?'1回転':'半回転';
  spin.message=landedSpin ? (linked ? trick+'で着地、左右の技がつながった！' : trick+'で着地、反対側へ')
    : sideSlip>.52 ? '板が横を向いて減速' : '板を下りの向きに合わせよう';
  spin.clean=landedSpin;
  spin.until=time+1.8;
}

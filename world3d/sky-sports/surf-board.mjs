export const BOARD_DECK = .556;

// Lengthwise sections from the lifted nose to the rounded tail:
// [z, half width, bottom, thickness].
const profile = [
  [-3.62,.015,.60,.11],[-3.48,.25,.47,.21],[-3.18,.53,.29,.32],
  [-2.8,.74,.14,.44],[-2.3,.89,.03,.51],[-1.63,1.01,-.035,.57],
  [-.8,1.08,-.063,.610],[0,1.085,-.064,.620],[.8,1.055,-.053,.602],
  [1.53,.98,-.023,.54],[2.15,.87,.04,.46],[2.69,.70,.10,.40],
  [3.10,.50,.18,.33],[3.25,.28,.21,.26],[3.32,.015,.24,.15]
];

export function deckClearanceForPitch(angle, roll=0) {
  const sine=Math.sin(angle), cosine=Math.cos(angle);
  const normal=cosine*Math.cos(roll), side=Math.abs(cosine*Math.sin(roll));
  let clearance=0;
  for(const [z,width,base,thickness] of profile){
    const face=normal<0 ? base+thickness : base;
    clearance=Math.max(clearance,z*sine+width*side-face*normal);
  }
  return clearance;
}

export function spinPoseWeight(turn) {
  if(!turn)return 0;
  const ease=value=>{const u=Math.max(0,Math.min(1,value));return u*u*(3-2*u);};
  return ease(turn.age/.24)*(1-ease((turn.age/turn.duration-.65)/.35));
}

// Open the tuck slightly as the base comes underneath the rider. The phase
// keeps advancing through upright, including between two consecutive flips.
export function boardFlipAngle(spin, paired) {
  const phase=spin.flip;
  if(!paired || !spin.flight?.turn?.pitchDirection)return phase;
  const upright=(1+Math.cos(phase))*.5;
  return phase-.34*Math.sin(phase)*upright*upright+(spin.flight.turn.grabPitch??0);
}

// Ease through the intended landing direction only. A 360 still carries
// its momentum through the 180, including when starting in switch stance.
export function boardYawAngle(spin, paired, phase=spin.yaw) {
  const turn=spin.flight?.turn;
  if(!paired || turn?.start==null || !turn.direction || turn.axis==='pitch')return phase;
  const target=(Math.round(turn.start/Math.PI)+turn.direction*turn.turns)*Math.PI;
  const error=phase-target;
  const fraction=error/(Math.PI*.5);
  if(Math.abs(fraction)>=1)return phase;
  const weight=1-fraction*fraction;
  return phase-.36*error*weight**3;
}

export function trickDeckPose(action, paired) {
  const turn=action.spin.flight?.turn, weight=spinPoseWeight(turn), full=turn?.turns>=2;
  return {
    pitch:-(full ? .11:.055)*weight,
    roll:action.twist*.17+action.grab*.34*action.grabSide+(turn?.direction??0)*(full ? .18:.115)*weight,
    yaw:-boardYawAngle(action.spin,paired)+action.twist*(paired ? .76:.57)+action.grab*.23*action.grabSide,
    flip:boardFlipAngle(action.spin,paired)
  };
}

// The same rotation order and rounded hull as the visible board. Measure the
// first point that meets the slope, including the raised nose and tail.
export function landingDeckContact(rider, grade, height, time, variant) {
  const pose=trickDeckPose(rider.boardActions,true);
  const pitch=rider.pitch+pose.pitch, roll=rider.roll+pose.roll;
  const ch=Math.cos(rider.heading), sh=Math.sin(rider.heading);
  const cp=Math.cos(pitch), sp=Math.sin(pitch), cr=Math.cos(roll), sr=Math.sin(roll);
  const cy=Math.cos(pose.yaw), sy=Math.sin(pose.yaw), cf=Math.cos(pose.flip), sf=Math.sin(pose.flip);
  function worldAxis(x,y,z){
    const fy=cf*y-sf*z, fz=sf*y+cf*z;
    const tx=cy*x+sy*fz, tz=cy*fz-sy*x;
    const py=cp*fy-sp*tz, pz=sp*fy+cp*tz;
    const rx=cr*tx-sr*py;
    return {x:ch*rx-sh*pz,y:sr*tx+cr*py,z:sh*rx+ch*pz};
  }
  const right=worldAxis(1,0,0), up=worldAxis(0,1,0), back=worldAxis(0,0,1);
  const above=a=>a.y-grade.x*a.x-grade.z*a.z;
  const nx=above(right), ny=above(up), nz=above(back);
  const {x:cornerX,y:cornerY,z:cornerZ}=deckSupportPoint(nx,ny,nz);
  const impactX=rider.x+right.x*cornerX+up.x*cornerY+back.x*cornerZ;
  const impactZ=rider.z+right.z*cornerX+up.z*cornerY+back.z*cornerZ;
  const offsetY=right.y*cornerX+up.y*cornerY+back.y*cornerZ;
  const floorY=height(impactX,impactZ,time,variant)-offsetY-.06;
  const length=Math.hypot(nx,ny,nz);
  const tangentY=grade.x*rider.vx+grade.z*rider.vz;
  const travel=a=>a.x*rider.vx+a.y*tangentY+a.z*rider.vz;
  const closing=(tangentY+grade.t-rider.vy)/length;
  const tiltSide=nx/length, tiltEnd=nz/length;
  const incomingSide=-travel(right)*Math.sign(nx), incomingEnd=-travel(back)*Math.sign(nz);
  // A flat base can sideslip. Crossing onto a lowered rail catches it;
  // a board falling steeply onto one rail or end can also bury it directly.
  const sideLoad=closing>1 && Math.abs(tiltSide)>.12 && Math.abs(cornerX)>.34
    ? Math.max(incomingSide*Math.abs(tiltSide)/2.7,closing*(Math.abs(tiltSide)-.50)/7) : 0;
  // The raised tip first skims the cloud. Load grows with the part of the
  // angle that actually drives the end into it, including when riding switch.
  const buriedEnd=Math.max(0,Math.abs(tiltEnd)-.37);
  const endLoad=closing>1 && Math.abs(cornerZ)>1.45
    ? Math.max(incomingEnd*buriedEnd/2.2,closing*buriedEnd/4.2) : 0;
  const normalUp=ny/length, load=Math.max(sideLoad,endLoad);
  // A glancing rail or tip can still roll back onto the base. A buried edge,
  // an inverted deck or a body-first landing cannot be saved this way.
  const endFirst=endLoad>=sideLoad && Math.abs(cornerZ)>1.45 && Math.abs(tiltEnd)>.33 && closing>1;
  const balanced=normalUp>=.78 && (endFirst ? endLoad<=1.40 && sideLoad<=1.24 : load>=.92 && load<=1.24);
  const edge=!balanced && sideLoad>1 ? -Math.sign(nx) : 0;
  const end=!balanced && endLoad>1 ? -Math.sign(nz) : 0;
  const balance=balanced ? {side:endFirst ? 0 : -Math.sign(nx),end:endFirst ? -Math.sign(nz) : 0} : null;
  return {floorY,edge,end,balance,normalUp,normalLength:length,
    noseHeading:Math.atan2(-back.x,back.z),impactX,impactZ,pitch,roll,yaw:pose.yaw};
}

export function deckSupportPoint(nx,ny,nz) {
  let lowest=Infinity, cornerX=0, cornerY=0, cornerZ=0;
  const side=nx>0?-1:1;
  for(const [z,width,base,thickness] of profile){
    // Sample the curved underside between its center and the outer rail.
    for(const [rim,ordinate] of contactArc){
      const x=side*width*rim, y=base+thickness*(ny>=0?ordinate:1-ordinate);
      const separation=nx*x+ny*y+nz*z;
      if(separation<lowest){lowest=separation;cornerX=x;cornerY=y;cornerZ=z;}
    }
  }
  return {x:cornerX,y:cornerY,z:cornerZ};
}

const contactArc=Array.from({length:7},(_,i)=>{
  const a=i*Math.PI/12;
  return [Math.sin(a),(1-Math.cos(a)**.57)*.5];
});

function makeDeckTexture(THREE, inlay) {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width,canvas.height);
  const ivory=[244,229,193], wood=[218,178,125];
  for (let y=0;y<canvas.height;y++) {
    const v=y/(canvas.height-1);
    for (let x=0;x<canvas.width;x++) {
      const u=x/(canvas.width-1);
      const bend=Math.sin(v*9.8+u*.8)*.66+Math.sin(v*16.5)*.31;
      const grain=Math.sin(u*423+bend)+.52*Math.sin(u*841+bend*2)+.37*Math.sin(u*97-v*4);
      const fine=(Math.sin(x*34.531+y*49.259)*.5+.5)*3.6;
      const fromCenter=Math.abs(u-.5);
      // The grip is built into the finish. The long inlay and narrow pinstripes
      // read as part of the board, even directly below the rider's feet.
      const center=fromCenter<.145;
      const pinstripe=fromCenter>=.145 && fromCenter<.156;
      const edge=Math.max(0,fromCenter-.23)*42;
      const i=(y*canvas.width+x)*4;
      const base=pinstripe ? ivory : center ? inlay : wood;
      const chevrons=Math.cos((v+fromCenter*.64)*Math.PI*92);
      const finish=center ? grain*1.6+4.5*chevrons+fine : grain*5.1+fine-edge;
      for(let channel=0;channel<3;channel++)image.data[i+channel]=base[channel]+finish;
      image.data[i+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

const deckTextures=[];
const deckInlays=[[96,181,183],[214,152,115]];
let hull;

function sectionAt(index, fraction) {
  const a=profile[Math.max(0,index-1)];
  const b=profile[index];
  const c=profile[index+1];
  const d=profile[Math.min(profile.length-1,index+2)];
  return b.map((start,column)=>{
    if(column===0)return start+(c[0]-start)*fraction;
    const v=a[column], u=c[column], w=d[column];
    return .5*((2*start)+(-v+u)*fraction+(2*v-5*start+4*u-w)*fraction**2+(-v+3*start-3*u+w)*fraction**3);
  });
}

function hullGeometry(THREE) {
  const sectors=48, divisions=5;
  const stations=(profile.length-1)*divisions;
  const pos=[],uv=[],parts=[[],[],[],[]];
  for(let row=0;row<=stations;row++){
    const index=Math.min(profile.length-2,Math.floor(row/divisions));
    const [z,w,base,thickness]=sectionAt(index,(row-index*divisions)/divisions);
    for(let j=0;j<sectors;j++){
      const angle=j/sectors*Math.PI*2;
      const x=Math.max(.012,w)*Math.cos(angle);
      const ordinate=Math.sin(angle);
      const y=base+thickness*(.5+.5*Math.sign(ordinate)*Math.abs(ordinate)**.57);
      pos.push(x,y,z);
      uv.push(.5+x/2.27,(z-profile[0][0])/(profile.at(-1)[0]-profile[0][0]));
      if(row===stations)continue;
      const mid=Math.sin((j+.5)/sectors*Math.PI*2);
      const material=mid>.57?0:mid>.30?1:mid>-.67?2:3;
      const a=row*sectors+j,b=row*sectors+(j+1)%sectors;
      parts[material].push(a,b,b+sectors,a,b+sectors,a+sectors);
    }
  }
  for(let j=1;j<sectors-1;j++){
    parts[2].push(0,j+1,j);
    parts[2].push(stations*sectors,stations*sectors+j,stations*sectors+j+1);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(parts.flat());
  let start=0;
  parts.forEach((indices,index)=>{geometry.addGroup(start,indices.length,index);start+=indices.length;});
  geometry.computeVertexNormals();
  return geometry;
}

function makeFin(THREE, material) {
  const shape=new THREE.Shape();
  shape.moveTo(-.37,.04);
  shape.quadraticCurveTo(-.11,-.05,.04,-.28);
  shape.quadraticCurveTo(.23,-.54,.51,-.49);
  shape.quadraticCurveTo(.31,-.18,.29,.04);
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:.036,bevelSize:.019,bevelSegments:2,bevelThickness:.018,curveSegments:7});
  geometry.rotateY(-Math.PI/2);
  return new THREE.Mesh(geometry,material);
}

export function makeSurfBoard(THREE, index) {
  const board=new THREE.Group();
  const color=index===0 ? 0 : 1;
  const map=deckTextures[color]??=makeDeckTexture(THREE,deckInlays[color]);
  hull??=hullGeometry(THREE);
  const deck=new THREE.MeshStandardMaterial({map,roughness:.48});
  const veneer=new THREE.MeshStandardMaterial({color:0xd2aa73,roughness:.54});
  const rail=new THREE.MeshStandardMaterial({color:index===0?0x207486:0x802f48,roughness:.37,metalness:.23});
  const bottom=new THREE.MeshStandardMaterial({color:index===0?0x17485d:0x442e3e,roughness:.42});
  board.add(new THREE.Mesh(hull,[deck,veneer,rail,bottom]));
  for (const x of [-.55,0,.55]) {
    const fin=makeFin(THREE,bottom);
    fin.position.set(x,.11,x===0?2.36:1.90);
    if(x!==0)fin.scale.set(.86,.76,.76);
    board.add(fin);
  }
  return board;
}

// Live beach only. Each activity owns its local clock, never a quest or save flag.
import {drawBeach,paintTale} from './imasora-coast-hint-art.mjs?v=121zb';
import * as T from './three.module.min.js';
import {createCoastCrabView} from './imasora-coast-crab-view.mjs';
import {coastMainlandHeight as sand} from './imasora-coast-layout.mjs?v=121rg';
import {keepStoryPalmsClose,storyFootStep} from './imasora-character-360.js';

const {sin,cos,PI,atan2}=Math;
const ease=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const span=(a,b,c,d,t)=>ease(a,b,t)-ease(c,d,t);
const blend=(a,b,t)=>a+(b-a)*t;
const turn=(a,b)=>atan2(sin(b-a),cos(b-a));
const mat=color=>new T.MeshStandardMaterial({color,roughness:.8,side:T.DoubleSide});
function add(parent,geometry,material,x=0,y=0,z=0){
 const o=new T.Mesh(geometry,material);
 o.position.set(x,y,z);parent.add(o);return o;
}
function block(parent,paint,x,y,z,w,h,d){
 return add(parent,new T.BoxGeometry(w,h,d),paint,x,y,z);
}
function group(parent,name){
 const q=new T.Group();q.name=name;parent.add(q);return q;
}
function contact(parent,w,d){
 const obj=add(parent,new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x472917,transparent:true,opacity:.21,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 obj.rotation.order='YXZ';obj.rotation.x=-PI/2;
 obj.scale.set(w,d,1);return obj;
}
function onSand(shadow,x,z){
 const slope=(sand(x,z+1)-sand(x,z-1))/2;
 shadow.rotation.x=-PI/2-Math.atan(slope);
 shadow.position.set(x,sand(x,z)+.146,z);
}
// Windward folds, round axle and a bamboo handle. The wheel spins without
// changing the position of the grip in the hand.
function makeWheel(m){
 const stem=group(m,'浜風を読む風車'),bamboo=mat(0xb67036),gold=mat(0xffc33d);
 add(stem,new T.CylinderGeometry(.97,1.05,38,9),bamboo,0,12,0);
 const hub=group(stem,'羽根軸');hub.position.set(0,30,3);hub.scale.set(1.18,1.18,1);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute([
  0,0,0, -4,12,-1, 5,10,1,   0,0,.3, 5,10,1, 6,4,3.1,
  0,0,.4, 6,4,3.1, .6,-.3,2,
 ],3));
 geo.computeVertexNormals();
 const palette=[0xff5a39,0xffc134,0x099792,0xfff6db];
 for(let j=0;j<4;j++)add(hub,geo,mat(palette[j])).rotation.z=j*PI/2;
 add(stem,new T.CylinderGeometry(1.1,1.1,8,10),gold,0,30,3).rotation.x=PI/2;
 add(stem,new T.SphereGeometry(2.13,12,9),gold,0,30,6);
 let speed=1.2;
 return (dt,hand,gust,raise)=>{
  stem.position.copy(hand.position);
  stem.rotation.z=-.52+.28*raise;
  stem.rotation.x=.24-.19*raise;
  speed+=(1+gust*11-speed)*(1-Math.exp(-3.4*dt));
  hub.rotation.z=(hub.rotation.z+speed*dt)%(2*PI);
 };
}
// A little clothbound notebook. Keep the spine outside the chest, the two
// covers on the inner edges of the original hands, and the page on its hinge.
function makeBook(m){
 const book=group(m,'海辺の古い絵本'),cover=mat(0x66432e),trim=mat(0xf6b64d);
 const page=mat(0xffebbc),print=mat(0x216579),red=mat(0xcb513e);
 const leaf=group(book,'綴じ目');
 function picture(on,x,kind,front=false){
  const ink=paintTale(kind);
  const layer=add(on,new T.PlaneGeometry(22.84,17.39),new T.MeshBasicMaterial({map:ink}),x,0,front?.138:-.138);
  if(!front)layer.rotation.y=PI;
  return layer;
 }
 for(const sign of [-1,1]){
  const side=group(book,'表紙');side.rotation.y=sign*.212;
  block(side,cover,sign*13,0,.25,26.4,20.1,1.8).userData.beachBookCover=true;
  block(side,page,sign*12.66,0,-1.04,24.7,18.5,1.1);
  block(side,trim,sign*12.53,0,1.26,20.55,15.51,.24);
  block(side,print,sign*12.53,0,1.47,19.3,14.25,.26);
  // The compass design belongs to the cover. It grants no item or discovery.
  add(side,new T.RingGeometry(4,4.61,24),trim,sign*12.53,0,1.64);
  for(let i=0;i<4;i++){
   const point=add(side,new T.ConeGeometry(1.28,5.24,4),i===0?red:trim,sign*12.53,0,1.93);
   point.rotation.z=i*PI/2;point.translateY(2.68);
  }
  picture(side,sign*12.61,sign===1?'step':'coast').position.z=-1.698;
 }
 block(book,cover,0,0,.43,2.92,20.1,2.1);
 block(leaf,page,11.65,0,0,23.2,18,.2);
 leaf.position.set(0,0,-2.035);
 picture(leaf,11.65,'crossing');
 picture(leaf,11.65,'crystals',true);
 return (hands,read,flip,display,turnPage)=>{
  const a=hands[0].position,b=hands[1].position;
  book.position.lerpVectors(a,b,.5);book.position.z+=9.31;book.position.y-=2.6;
  book.position.z+=1.79*display;
  book.rotation.x=blend(.077+.225*read,1.052,display);
  leaf.rotation.y=.212+.103*flip*(1-display)+(PI-.424)*turnPage;
 };
}

// Keep the same registered body and feet. Translate and turn their original
// convex outlines about each mesh centre instead of accumulating offsets.
function trackPart(mesh,body,replica,baseAngle){
 const center=mesh.geometry.boundingBox.getCenter(new T.Vector3());
 const here=new T.Vector3(),outline=body.polygon.map(q=>[q.x-body.x,q.z-body.z]);
 const height=(body.maxY-body.minY)/2,angle=body.rotation;
 return yaw=>{
  const dx=yaw-baseAngle,c=cos(dx),s=sin(dx);
  here.copy(center).applyMatrix4(mesh.matrixWorld);
  body.x=here.x;body.z=here.z;body.rotation=angle+dx;
  body.minY=here.y-height;body.maxY=here.y+height;body.obstacleHeight=Math.max(0,body.maxY);
  for(let j=0;j<outline.length;j++){
   const [x,z]=outline[j],point=body.polygon[j];
   point.x=body.x+x*c+z*s;point.z=body.z-x*s+z*c;
  }
  if(replica){replica.matrix.copy(mesh.matrixWorld);replica.matrixWorldNeedsUpdate=true}
 };
}
function clearExtras(objects){
 const shapes=new Set(),paints=new Set();
 for(const o of objects){
  o.traverse(p=>{if(p.geometry)shapes.add(p.geometry);if(p.material)paints.add(p.material)});
  o.removeFromParent();
 }
 shapes.forEach(g=>g.dispose());paints.forEach(m=>{m.map?.dispose();m.dispose()});
}

export function createBeachActivity(resident,colliders,replicas=[],registerBook){
 const {model:m,id,x:x0,z:z0,seaHeading}=resident;
 const shore=id==='shore',sailor=id==='sailor',reader=id==='elder';
 const {body,hands,feet,faceFeatures}=m.userData,scale=m.scale.x;
 const tracks=[body,...feet].map((part,i)=>trackPart(part,colliders[i],replicas[i],m.rotation.y));
 const palm=hands.map(h=>h.position.clone());
 const soles=feet.map((f,i)=>new T.Vector3((i?1:-1)*10.82+(reader?1:-1),f.position.y,5.72+(i?1:-1)*1.33));
 const eyes=faceFeatures.map(e=>e.scale.y);
 const pivot=new T.Vector3(reader?1:-1,soles[0].y+6,5.72).multiplyScalar(scale);
 const groundOffset=m.position.y-resident.ground;
 const spin=new T.Quaternion(),level=new T.Quaternion(),v=new T.Vector3(),up=new T.Vector3(0,1,0);
 const shadow=contact(m.parent,12.6,9.76);
 const sketch=shore?drawBeach(m.parent,x0-56,z0+1):null;
 const crab=shore?createCoastCrabView():null;
 const tiny=shore?contact(m.parent,5.41,2.37):null;
 const gear=group(m,'浜辺の持ち物');
 const wheel=sailor?makeWheel(gear):null,book=reader?makeBook(gear):null;
 if(crab){
  crab.root.name='足元を横切るカニ';crab.root.scale.setScalar(.74);
  m.parent.add(crab.root);
 }
 const bookRoot=gear.getObjectByName('海辺の古い絵本');
 const windWheel=gear.getObjectByName('羽根軸');
 let syncBook,display=0,turnPage=0;
 let yaw=m.rotation.y,bend=0,lean=0,activityTime=0,age=0,focus=0,walking=0,turnStep=0;
 let dodge=0,crabMotion=0,crabX=x0-23,crabZ=z0+32;
 const dir=new T.Vector3(),offset=new T.Vector3();
 const run={dx:0,dz:0,progress:0};
 function update(dt,player,phase,heading,shot=0,leaf=false){
  const near=Math.hypot(player.x-resident.x,player.z-resident.z);
  if(!phase&&near>880)return;
  dt=Math.min(.07,dt);
  const looking=phase==='view',talking=phase==='talk';
  // Ease to rest before the visitor can intercept the walk. Keep the same
  // place in the activity while talking. No snap to a home marker on close.
  const pace=phase?0:ease(43,54,near);
  age+=dt;
  activityTime+=dt*pace;
  focus=blend(focus,phase?1:0,1-Math.exp(-7*dt));
  let x=x0,z=z0,dx=0,dz=0,part=0,goal=seaHeading,bow=0,tilt=0;
  const wind=.55+.27*sin(age*1.38)+.18*sin(age*2.6+.5);
  display=blend(display,looking?1:0,1-Math.exp(-6.9*dt));
  turnPage=blend(turnPage,looking&&leaf?1:0,1-Math.exp(-4.3*dt));
  const reading=span(.22,1.02,5.48,6.66,age%10.68)*(1-focus)*ease(43,56,near);
  const lifted=Math.max(display,span(.37,1.32,6.83,8.26,activityTime%13.69)*(1-focus));
  if(shore){
   // Two quick sideways bursts, then a pause. Follow it only after it moves.
   const t=activityTime%15.83;
   const scamper=span(.11,.93,8.065,8.886,t)+.374*span(1.313,1.912,7.112,7.893,t);
   // A dog-leg around the watcher, then a little sideways dash across the dry sand.
   const visit=looking?ease(.016,1.148,shot):0;
   const crossing=span(1.187,2.697,3.714,5.668,shot%7.6);
   const baseX=blend(x0-23+scamper*35,x0-41-31*crossing,ease(0,.748,visit));
   const baseZ=blend(z0+32+2.7*sin(scamper*4.5),z0+2+6*crossing,ease(.666,1,visit));
   // Skitter along the beach instead of waiting underneath an approaching foot.
   if(Math.hypot(player.z-baseZ,player.x-baseX)<(looking?19.7:29)){
    if(!dodge)dodge=player.x>=baseX?-1:1;
   }else dodge=0;
   const destination=baseX+(dodge?dodge*(38+1.8*sin(5*age)):0);
   const retreat=!looking&&crabZ<z0+23&&crabX<x0-28;
   const cx=retreat?crabX:crabX+T.MathUtils.clamp(destination-crabX,-89*dt,89*dt);
   const cz=crabZ+T.MathUtils.clamp(baseZ+9*ease(2,36,Math.abs(cx-baseX))-crabZ,-57*dt,57*dt);
   crabMotion+=Math.hypot(cx-crabX,cz-crabZ)*.047;
   crabX=cx;crabZ=cz;
   const look=span(2.66,3.55,5.58,6.51,t)+span(10.317,11.2,13.745,14.61,t);
   const follow=span(1.23,2.821,8.806,10.385,t);
   dx=20;dz=8;part=follow;
   x+=follow*dx;z+=follow*dz;
   goal=atan2(cx-x,cz-z);
   bow=.087+.24*look;
   tilt=.127*look*sin(age*2.724);
   const crabWalk=atan2(35,12);
   crab.update({visible:true,x:cx,z:cz,y:sand(cx,cz)-1.28,heading:crabWalk-PI,moveAge:crabMotion+.012*sin(age*3.71),age});
   onSand(tiny,cx,cz);
   const watch=span(5.623,6.806,7.44,8.159,t)+span(13.438,14.62,15.06,15.788,t);
   goal+=turn(goal,seaHeading)*watch;bow-=watch*.13;
   if(t>8&&t<12){dx=-dx;dz=-dz;part=1-part}
  }else if(sailor){
   const t=activityTime%13.69;
   dx=-22;dz=-9;
   const along=span(.66,2.883,8.099,10.27,t);
   x+=along*dx;z+=along*dz;part=along;
   const inland=span(7.246,8.311,10.226,11.715,t);
   goal=seaHeading+.15*sin(.822*age)+.832*span(3.213,4.116,5.048,6.277,t);
   goal+=turn(goal,atan2(-dx,-dz))*inland;
   bow=-.114*lifted+.072*sin(age*1.74);
   tilt=-.08*lifted;
   if(t>7.246){dx=-dx;dz=-dz;part=1-part}
  }else{
   goal=seaHeading+.31*reading+.473*(1-reading)*sin(.96*age);
   bow=.266*reading-.133*(1-reading)+.019*cos(age*3.27);
   tilt=-.098*reading*sin(.985*age);
  }
  const inFlight=part>0&&part<1;
  const stepping=inFlight?ease(0,.125,part)*(1-ease(.875,1,part))*pace:0;
  walking=blend(walking,stepping,1-Math.exp(-15*dt));
  if(inFlight)goal+=turn(goal,atan2(dx,dz))*stepping;
  const acknowledge=phase?1:1-ease(34,49,near);
  if(phase||acknowledge>0){
   const toward=looking?(shore?atan2(crabX-x,crabZ-z):reader?heading:seaHeading):talking?heading:atan2(player.x-x,player.z-z);
   goal+=turn(goal,toward)*acknowledge;
   bow=blend(bow,looking?(shore?.32:reader?.156:-.069):.02+.084*Math.max(0,sin(age*4.19)),acknowledge);
   tilt*=1-acknowledge;
  }
  const room=ease(36,46,near);
  bow*=room;tilt*=room;
  const old=yaw,rate=talking?7.95:4.65;
  yaw+=T.MathUtils.clamp(turn(yaw,goal)*(1-Math.exp(-9*dt)),-dt*rate,dt*rate);
  turnStep+=Math.abs(yaw-old);
  bend=blend(bend,bow,1-Math.exp(-6.8*dt));lean=blend(lean,tilt,1-Math.exp(-6.8*dt));
  const ground=sand(x,z);
  resident.x=x;resident.z=z;resident.ground=ground;
  const stride=sin(part*2*PI)*walking,bob=.117*walking*Math.abs(sin(part*2*PI));
  const squat=shore?Math.max(0,bend-.104)*1.3:0;
  // Tilt from the planted feet. Pitch does not swing the feet
  // through the beach. Plant each foot at the sand height under that foot.
  level.setFromAxisAngle(up,yaw);
  m.rotation.set(bend,yaw,lean+.034*stride,'YXZ');
  v.copy(pivot).applyQuaternion(m.quaternion);
  offset.copy(pivot).applyQuaternion(level).sub(v);
  m.position.set(x+offset.x,ground+groundOffset+offset.y+bob-squat,z+offset.z);
  spin.copy(m.quaternion).invert();
  run.dx=dx;run.dz=dz;run.progress=part;
  dir.set(dx,0,dz).normalize();
  const pivoting=(inFlight?0:1)*Math.min(1,Math.abs(yaw-old)/(dt*2.5))*(1-walking);
  for(let j=0;j<2;j++){
   const f=feet[j],step=storyFootStep(inFlight?run:null,33,j);
   v.copy(soles[j]).multiplyScalar(scale).applyQuaternion(level);
   v.addScaledVector(dir,step.forward*pace*.65);
   v.x+=x;v.z+=z;
   v.y=sand(v.x,v.z)+f.scale.y*scale+step.lift*pace*.74+
       (1-stepping)*pivoting*1.26*Math.max(0,sin(6*turnStep+j*PI));
   f.position.copy(v).sub(m.position).applyQuaternion(spin).divideScalar(scale);
   f.quaternion.copy(spin).multiply(level);f.rotateX(step.tip*pace);
   const h=hands[j],sign=j?1:-1;
   h.position.copy(palm[j]);
   if(reader){
    h.position.x=sign*24.2;
    h.position.y+=-4+5.6*reading+5.7*display;
    h.position.z+=15+3.9*display;
   }else{
    h.position.y+=1.65*sin(age*2.1+sign)+1.72*stride*sign;
    h.position.z+=stride*4*sign;
    if(sailor&&j===1){h.position.y+=8.23*lifted;h.position.z+=3.5*lifted}
    if(shore)h.position.z+=bend*13;
   }
  }
  keepStoryPalmsClose(m);
  if(wheel)wheel(dt,hands[1],wind,lifted);
  if(book)book(hands,reading,ease(2.76,3.59,age%10.68)-ease(8.38,9.73,age%10.68),display,turnPage);
  const eyelid=span(.01,.086,.112,.223,(age+(.31+x0%5+5))%4.76);
  for(let i=0;i<eyes.length;i++)faceFeatures[i].scale.y=eyes[i]*(1-.914*eyelid);
  onSand(shadow,x+sin(yaw)*(pivot.z+4*bend),z+cos(yaw)*(pivot.z+4*bend));
  m.updateWorldMatrix(true,true);
  tracks.forEach(sync=>sync(yaw));
  syncBook?.();
 }
 // A player may arrive on the raft with the beach far outside the camera.
 update(.001,{x:x0-95,z:z0},null,0);
 if(reader)syncBook=registerBook?.(gear);
 return {update,sketch,windWheel,bookRoot,crab:crab?.root,dispose(){
  crab?.dispose();clearExtras(tiny?[tiny,sketch,shadow,gear]:[shadow,gear]);
 }};
}

import * as T from '../assets/three.module.min.js';
import {buildMatureStarCharacter360} from '../assets/imasora-character-360.js?v=121mv-story-palms';
import {createRidgeScene} from './ridge-scene-3d.mjs?v=121ql';
import {SHAFT_ANCHOR,SHAFT_MOUNT,SHAFT_SHELF,SHAFT_BELT,SHAFT_ROPE,shaftShelfHeight} from './rope-shaft-trial.mjs?v=121qm';
import {VALLEY,NEAR_TERRACE,FAR_TERRACE,risingAir,valleyGround} from './valley-glide-trial.mjs?v=121qo';
import {createGliderAirframe,v,material,mesh,cylinder,connect} from './glider-airframe.mjs?v=121qu';
import {GLIDER_WHEEL} from './valley-glide-contact.mjs?v=121qo';
import {RELAY_VALLEY,RELAY_LANDINGS,RELAY_AIR,relayGround,relayLift} from './valley-glide-relay.mjs?v=121qo';

import {valleyAxis} from './cross-country.mjs?v=121qr';

import {landingProjection} from './landing-projection.mjs?v=121qt';

const WIND_BLUE=0x67d9ff;
const difference=v();

function decorateShaft(scene,earthMaterial){
  const a=SHAFT_ANCHOR,anchor=v(a.x,a.y,a.z);
  const fixed=SHAFT_MOUNT;
  const steel=material(0xb0bbbc,.44),dark=material(0x52656a,.27);
  mesh(scene,new T.BoxGeometry(.54,.12,.54),dark,fixed.x,11.06,fixed.z);
  mesh(scene,new T.BoxGeometry(.25,2.05,.25),steel,fixed.x,12.11,fixed.z);
  mesh(scene,new T.BoxGeometry(.37,.22,.37),dark,fixed.x,13.10,fixed.z);
  connect(cylinder(scene,.055,steel),v(fixed.x,13.16,fixed.z),anchor);
  connect(cylinder(scene,.042,dark),v(fixed.x,12.46,fixed.z),anchor);
  const eye=mesh(scene,new T.TorusGeometry(.127,.030,10,20),steel,a.x,a.y,a.z);
  eye.rotation.x=Math.PI/2;
  const {x0,x1,z0,z1,levelAt}=SHAFT_SHELF;
  const landPoints=[];
  const quad=(a,b,c,d)=>landPoints.push(...a,...b,...c,...a,...c,...d);
  const base=(x,z)=>[x,4,z],top=(x,z)=>[x,shaftShelfHeight(z),z];
  for(const [za,zb] of [[z0,levelAt],[levelAt,z1]]){
    quad(top(x0,za),top(x0,zb),top(x1,zb),top(x1,za));
    quad(top(x0,za),base(x0,za),base(x0,zb),top(x0,zb));
    quad(top(x1,zb),base(x1,zb),base(x1,za),top(x1,za));
  }
  quad(top(x1,z0),base(x1,z0),base(x0,z0),top(x0,z0));
  quad(top(x0,z1),base(x0,z1),base(x1,z1),top(x1,z1));
  const shelfGeometry=new T.BufferGeometry(),shelfUv=[],shelfColors=[];
  for(let i=0;i<landPoints.length;i+=3){
    const [x,y,z]=landPoints.slice(i,i+3);
    shelfUv.push((x+z*.46)*.37,(y+z*.54)*.37);
    shelfColors.push(.26,.33,.38);
  }
  shelfGeometry.setAttribute('position',new T.Float32BufferAttribute(landPoints,3));
  shelfGeometry.setAttribute('uv',new T.Float32BufferAttribute(shelfUv,2));
  shelfGeometry.setAttribute('color',new T.Float32BufferAttribute(shelfColors,3));
  shelfGeometry.computeVertexNormals();
  mesh(scene,shelfGeometry,earthMaterial);
  const ropeInk=material(0xffc571),traceInk=material(0xd97e44);
  const rope=Array.from({length:24},(_,i)=>cylinder(scene,.026,i%4===0?traceInk:ropeInk));
  const belt=mesh(scene,new T.TorusGeometry(.355,.024,9,28),material(0x59645d));
  belt.rotation.x=Math.PI/2;
  const clip=mesh(scene,new T.SphereGeometry(.063,10,8),steel);
  const soil=material(0xa36f50);
  const rubble=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),soil,72);
  rubble.count=0;rubble.frustumCulled=false;scene.add(rubble);
  const grain=new T.Object3D();
  const aim=mesh(scene,new T.SphereGeometry(.043,10,8),new T.MeshBasicMaterial({color:0xffe6a0}));
  const ledgeLight=new T.PointLight(0xcbe3f1,21,7.8,2);
  ledgeLight.position.set(9.25,10.55,11.3);scene.add(ledgeLight);
  const startLight=new T.PointLight(0xffdac3,21,8,2);
  startLight.position.set(5.6,14.2,7.75);scene.add(startLight);
  const harness=v(),clipPos=v(),p0=v(),p1=v();
  return s=>{
    const p=s.player,{fragments,brokenAt}=s.shaft;
    harness.set(p.x,p.y+SHAFT_BELT,p.z);
    belt.position.copy(harness);
    clipPos.copy(harness);
    const offset=difference.copy(anchor).sub(harness);
    offset.y=0;
    if(offset.lengthSq()>.001)clipPos.addScaledVector(offset.normalize(),.35);
    if(s.shaft.broken&&p.y<11.05&&p.x>=7)clipPos.x=Math.max(7.02,clipPos.x);
    clip.position.copy(clipPos);
    const slack=Math.max(0,SHAFT_ROPE-anchor.distanceTo(harness));
    const sag=s.shaft.taut?0:Math.min(.42,slack*.105);
    for(const [i,span] of rope.entries()){
      const t0=i/rope.length,t1=(i+1)/rope.length;
      p0.lerpVectors(anchor,clipPos,t0);p1.lerpVectors(anchor,clipPos,t1);
      p0.y-=sag*4*t0*(1-t0);p1.y-=sag*4*t1*(1-t1);
      connect(span,p0,p1);
    }
    const hit=s.excavationDrill.aim;
    aim.visible=Boolean(hit);
    if(hit)aim.position.set(hit.px-.024,hit.py,hit.pz);
    rubble.count=fragments.length;
    for(const [i,part] of fragments.entries()){
      const time=Math.max(0,s.time-brokenAt-part.delay);
      const bottom=4.05+part.r+(part.start>=11?.45:0);
      const fall=Math.min(part.start-bottom,time*time*10);
      const progress=fall/(part.start-bottom);
      grain.position.set(part.x+.35*progress*Math.sin(i*2),part.start-fall,part.z+.26*progress*Math.cos(i*2));
      grain.scale.setScalar(part.r*(1+.10*Math.sin(i)));
      grain.rotation.set(progress*part.turn,i*.63,progress*(.83+part.turn));
      grain.updateMatrix();rubble.setMatrixAt(i,grain.matrix);
    }
    if(fragments.length)rubble.instanceMatrix.needsUpdate=true;
  };
}

export function shaftScene(renderer,field,view){
  const camera={yaw:0,pitch:.55,preset:0,lookAhead:1.65,narrowExcavation:true};
  const stage=createRidgeScene(renderer,{mineCamera:camera,field,decorate:decorateShaft,drillFeedback:true});
  return {
    resize:stage.resize,reset:stage.reset,
    draw(s,dt,dig){
      const inside=s.shaft.broken&&s.player.y<10.9;
      camera.yaw=T.MathUtils.lerp(camera.yaw,inside?1.54:0,dt>0?1-Math.exp(-dt*9):1);
      camera.pitch=view.above?.95:inside?.56:.52;
      camera.lookAhead=inside?1.05:1.65;
      camera.preset=view.above?1:0;
      stage.draw(s,dt,dig&&Boolean(s.excavationDrill.cut),dig);
    },
  };
}

function valleyMesh(scene,area,ground,terraces,course){
  const {x0,x1,z0,z1,step=1}=area,columns=(x1-x0)/step+1,rows=(z1-z0)/step+1;
  const points=new Float32Array(columns*rows*3),colors=new Float32Array(points.length);
  const IndexArray=columns*rows>65536?Uint32Array:Uint16Array;
  const uv=new Float32Array(columns*rows*2),indices=new IndexArray((columns-1)*(rows-1)*6);
  const palette=course?.config.palette??[0x9b6250,0x565b73,0xc49870];
  const [rust,slate,sand]=palette.map(color=>new T.Color(color)),tone=new T.Color();
  const gravel=new T.Color(0xb9aa94);
  const valleyCenters=course?Array.from({length:columns},(_,col)=>valleyAxis(course.config,(x0+col*step)/course.config.target)):null;
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const i=row*columns+col,x=x0+col*step,z=z0+row*step,y=ground(x,z);
    points[i*3]=x; points[i*3+1]=y; points[i*3+2]=z;
    uv[i*2]=x*.21; uv[i*2+1]=z*.21;
    const slope=Math.hypot(ground(x+1,z)-y,ground(x,z+1)-y);
    let onTerrace=0;
    for(const t of terraces){
      if(x<=t.x0-5||x>=t.x1+6||z<=t.z0-5||z>=t.z1+6)continue;
      const blend=T.MathUtils.smoothstep(x,t.x0-5,t.x0+1)*(1-T.MathUtils.smoothstep(x,t.x1-1,t.x1+6))*
        T.MathUtils.smoothstep(z,t.z0-5,t.z0+1)*(1-T.MathUtils.smoothstep(z,t.z1-1,t.z1+6));
      onTerrace=Math.max(onTerrace,blend);
    }
    const band=.93+.095*Math.sin(y*2.2+x*.2+Math.sin(z*.26)*.7)+.025*Math.sin(z*1.35+x*.95+6.2*Math.sin(x*.17));
    tone.copy(rust).lerp(slate,Math.min(.84,slope*.38)).lerp(sand,.09+.63*onTerrace).multiplyScalar(band);
    if(course){
      const u=x/course.config.target;
      const bed=Math.abs(z-valleyCenters[col]);
      const sediment=course.id==='river'?1-T.MathUtils.smoothstep(bed,6,38):.28*(1+Math.sin(y*.34+z*.008));
      tone.lerp(sand,.42*sediment).multiplyScalar(.98+.08*Math.sin(y*.68+u*5));
    }
    if(area===RELAY_VALLEY){
      const bed=43+2.6*Math.sin(x*.095)+.7*Math.sin(x*.31);
      const gravelCover=(1-T.MathUtils.smoothstep(Math.abs(z-bed),3,16))*T.MathUtils.smoothstep(x,60,88)
        *(1-T.MathUtils.smoothstep(x,274,304));
      tone.lerp(gravel,gravelCover*.54);
    }
    tone.toArray(colors,i*3);
    if(row+1<rows&&col+1<columns){
      const k=(row*(columns-1)+col)*6;
      indices[k]=i; indices[k+1]=i+columns; indices[k+2]=i+1;
      indices[k+3]=i+1; indices[k+4]=i+columns; indices[k+5]=i+columns+1;
    }
  }
  const detail=new Uint8Array(64*64*4);
  for(let i=0;i<64*64;i++){
    const hash=Math.imul(i^0x9e3779b9,0x85ebca6b);
    const gray=216+((hash^(hash>>>15))&31);
    detail.set([gray,gray,gray,255],i*4);
  }
  const texture=new T.DataTexture(detail,64,64);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.generateMipmaps=true;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.needsUpdate=true;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(points,3));
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  geometry.setIndex(new T.BufferAttribute(indices,1));geometry.computeVertexNormals();
  mesh(scene,geometry,new T.MeshStandardMaterial({map:texture,vertexColors:true,roughness:.95}));
}

function buildGlider(scene){
  const {frame,wheels}=createGliderAirframe(scene);
  const pilot=buildMatureStarCharacter360('white-michi-road-saber-ren');
  const bounds=new T.Box3().setFromObject(pilot),height=bounds.getSize(v()).y;
  const scale=1.04/height;
  pilot.scale.setScalar(scale);
  pilot.rotation.y=Math.PI/2;
  pilot.position.set(-.04,-.92-bounds.min.y*scale,0);
  frame.add(pilot);
  const hands=pilot.userData.hands;
  for(const [i,hand] of hands.entries()){
    const side=Math.sign(hand.position.x)||(i?1:-1);
    hand.position.set(side*.24/scale,(-.65-pilot.position.y)/scale,.30/scale);
  }
  return {frame,wheels};
}

// Keep the two traces on opposite sides of the projected wind vector at either camera angle.
function windPair(buffer,index,x,y,z,dx,dy,dz,camera,halfPixelGap){
  const vx=x-camera.position.x,vy=y-camera.position.y,vz=z-camera.position.z;
  let nx=vy*dz-vz*dy,ny=vz*dx-vx*dz,nz=vx*dy-vy*dx;
  let length=Math.hypot(nx,ny,nz);
  if(length<.00001){
    const right=camera.matrixWorld.elements;
    nx=right[0];ny=right[1];nz=right[2];length=1;
  }
  const scale=halfPixelGap*Math.hypot(vx,vy,vz)/length;
  nx*=scale;ny*=scale;nz*=scale;
  buffer.setXYZ(index,x-nx,y-ny,z-nz);
  buffer.setXYZ(index+1,x+dx-nx,y+dy-ny,z+dz-nz);
  buffer.setXYZ(index+2,x+nx,y+ny,z+nz);
  buffer.setXYZ(index+3,x+dx+nx,y+dy+ny,z+dz+nz);
}
function airTrails(scene,ground,lift,fields){
  const count=126,points=new T.BufferAttribute(new Float32Array(count*fields.length*12),3);
  points.setUsage(T.DynamicDrawUsage);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',points);
  const trails=new T.LineSegments(geometry,new T.LineBasicMaterial({color:WIND_BLUE,toneMapped:false,transparent:true,opacity:.8,depthWrite:false}));
  trails.frustumCulled=false;scene.add(trails);
  const fract=n=>n-Math.floor(n);
  return (time,camera,gap)=>{
    let used=0;
    for(const field of fields)for(let i=0;i<count;i++){
      const x=field.x0+fract(i*.61803)*(field.x1-field.x0);
      const z=field.z0+fract(i*.41317)*(field.z1-field.z0);
      const base=ground(x,z),rate=lift(x,field.sampleHeight??Math.max(12,base+3),z);
      if(rate<.45)continue;
      const y=base+1.6+fract(i*.75488+time*(.035+rate*.028))*23;
      windPair(points,used,x,y,z,.29,.4+rate*.19,.19,camera,gap);used+=4;
    }
    geometry.setDrawRange(0,used);points.needsUpdate=true;
  };
}

function markLandings(scene,ground,landings=RELAY_LANDINGS,colours=[0x8bd2c7,0xd7bbef,0xffcc7b]){
  for(const [i,area] of landings.entries()){
    const ink=material(colours[i]);
    ink.emissive.setHex(colours[i]);ink.emissiveIntensity=.24;
    for(const x of [area.x0+1,area.x1-7])for(const z of [area.z0+1,area.z1-3.3]){
      const strip=new T.PlaneGeometry(6,2.3);
      strip.rotateX(-Math.PI/2);
      mesh(scene,strip,ink,x+3,ground(x+3,z+1.15)+.025,z+1.15);
    }
  }
}

function landingFlags(scene,course){
  const {goal,ground}=course;
  const posts=[],pole=material(0xdfccb1),bands=[material(0x8bf02f),material(0xf4ffdf)];
  // Paint the actual scoring rectangle on the flat field. Windsocks stand on the same corners.
  const line=new T.MeshBasicMaterial({color:0xb0ff48,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2});
  const cx=(goal.x0+goal.x1)/2,cz=(goal.z0+goal.z1)/2;
  const stripe=(x,z,length,width)=>{
    const strip=new T.PlaneGeometry(length,width);
    strip.rotateX(-Math.PI/2);
    mesh(scene,strip,line,x,ground(x,z)+.04,z);
  };
  for(const x of [goal.x0+.85,goal.x1-.85])stripe(x,cz,1.7,goal.z1-goal.z0);
  for(const z of [goal.z0+.85,goal.z1-.85])stripe(cx,z,goal.x1-goal.x0,1.7);
  for(const x of [goal.x0,goal.x1])for(const z of [goal.z0,goal.z1]){
    const base=ground(x,z),pivot=new T.Group();
    mesh(scene,new T.CylinderGeometry(.17,.27,7,8),pole,x,base+3.5,z);
    const lamp=mesh(scene,new T.BoxGeometry(.87,.48,.66),material(0x33494b),x,base+4.9,z);
    lamp.lookAt(cx,base+.1,cz);
    mesh(lamp,new T.CircleGeometry(.19,16),line,0,0,.34);
    pivot.position.set(x,base+7,z);scene.add(pivot);
    for(let i=0;i<4;i++){
      const segment=mesh(pivot,new T.CylinderGeometry(.78-i*.13,.65-i*.13,1.1,10,1,true),bands[i%2],.55+i*1.1,0,0);
      segment.rotation.z=Math.PI/2;
    }
    posts.push(pivot);
  }
  return s=>{
    for(const p of posts){
      const w=s.weather(p.position.x,p.position.y,p.position.z,s.time);
      p.rotation.order='YZX';p.rotation.y=-Math.atan2(w.z,w.x);
      p.rotation.z=-.85/(1+Math.hypot(w.x,w.z))+.08*Math.sin(s.time*3+p.position.x*.2);
    }
  };
}
function touchdownDust(scene,ground){
  const count=32;
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const geo=new T.BufferGeometry();geo.setAttribute('position',positions);
  const stamp=document.createElement('canvas');stamp.width=stamp.height=32;
  const ctx=stamp.getContext('2d'),fade=ctx.createRadialGradient(16,16,0,16,16,16);
  fade.addColorStop(0,'#fff');fade.addColorStop(.52,'#ffffff8c');fade.addColorStop(1,'#ffffff00');
  ctx.fillStyle=fade;ctx.fillRect(0,0,32,32);
  const material=new T.PointsMaterial({map:new T.CanvasTexture(stamp),color:0xdfb68c,size:.55,transparent:true,depthWrite:false});
  const cloud=new T.Points(geo,material);cloud.frustumCulled=false;cloud.visible=false;scene.add(cloud);
  let previous=null,elapsed=0;
  return (s,dt)=>{
    const point=s.strike??s.touchdown;
    if(!point){previous=null;cloud.visible=false;return;}
    if(point!==previous){previous=point;elapsed=0;}
    elapsed+=dt;
    const hard=Boolean(point.fault),duration=hard?1.15:.62;
    cloud.visible=elapsed<duration;
    if(!cloud.visible)return;
    const spread=hard?3.4:1.4;
    for(let i=0;i<count;i++){
      const angle=i*2.39996,r=elapsed*(.3+(i%9)/9)*spread;
      const x=point.x+Math.cos(angle)*r,z=point.z+Math.sin(angle)*r;
      const height=.07+elapsed*(1-elapsed/duration)*(.45+(i%7)*.23)*(hard?2:1);
      positions.setXYZ(i,x,ground(x,z)+height,z);
    }
    positions.needsUpdate=true;
    material.size=hard?.9:.45;
    material.opacity=(hard?.56:.32)*(1-elapsed/duration);
  };
}

function windDust(scene,course){
  const count=240, vertices=new Float32Array(count*12);
  const points=new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage);
  const geo=new T.BufferGeometry();geo.setAttribute('position',points);
  const dust=new T.LineSegments(geo,new T.LineBasicMaterial({color:WIND_BLUE,toneMapped:false,transparent:true,opacity:.88,depthWrite:false}));
  dust.frustumCulled=false;scene.add(dust);
  const grains=Array.from({length:count},()=>({x:0,y:0,z:0,age:Infinity}));
  return (s,dt,camera,gap)=>{
    for(let i=0;i<count;i++){
      const p=grains[i];
      if(p.age>4.5||Math.hypot(p.x-s.x,p.z-s.z)>240){
        const a=Math.random()*Math.PI*2, r=10+210*Math.random();
        p.x=s.x+Math.cos(a)*r;p.z=s.z+Math.sin(a)*r;
        const base=course.ground(p.x,p.z);
        p.y=i%3===0?Math.max(base+1,s.y+(Math.random()-.5)*36):base+1+Math.random()*Math.max(8,s.y-base+8);p.age=Math.random()*2;
      }
      const w=s.weather(p.x,p.y,p.z,s.time);
      p.x+=w.x*dt;p.z+=w.z*dt;p.y+=w.y*dt;p.age+=dt;
      p.y=Math.max(p.y,course.ground(p.x,p.z)+.12);
      const endY=Math.max(course.ground(p.x+w.x*.75,p.z+w.z*.75)+.12,p.y+w.y*.75);
      windPair(points,i*4,p.x,p.y,p.z,w.x*.75,endY-p.y,w.z*.75,camera,gap);
    }
    points.needsUpdate=true;
  };
}

export function glideScene(renderer,view,relay=false,course=null){
  const reach=course?.config.target??0;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.07,course?reach+650:470);
  const ground=course?.ground??(relay?relayGround:valleyGround);
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;
  scene.background=new T.Color(0x161932);
  new T.TextureLoader().load(new URL('../assets/amane-night-sky.webp',import.meta.url).href,texture=>{
    texture.colorSpace=T.SRGBColorSpace;texture.mapping=T.EquirectangularReflectionMapping;scene.background=texture;
  });
  scene.fog=new T.Fog(0x292b47,course?450:145,course?1920:340);
  scene.add(new T.HemisphereLight(0xd9e5ff,0x88717b,2.0));
  const sun=new T.DirectionalLight(0xffdbb7,2.3);sun.position.set(-100,110,-90);scene.add(sun);
  valleyMesh(scene,course?.area??(relay?RELAY_VALLEY:VALLEY),ground,course?[course.goal]:relay?RELAY_LANDINGS:[NEAR_TERRACE,FAR_TERRACE],course);
  const {frame:glider,wheels}=buildGlider(scene);
  const drawAir=course?null:airTrails(scene,ground,relay?relayLift:risingAir,relay?RELAY_AIR:[{x0:29,x1:136,z0:73,z1:98,sampleHeight:25}]);
  const drawDust=course?windDust(scene,course):null;
  const drawFlags=course?landingFlags(scene,course):null;
  const drawContact=course?touchdownDust(scene,ground):null;
  const drawProjection=course?landingProjection(scene,course,document.getElementById('landing-sighting'),glider):null;
  if(course)markLandings(scene,ground,[course.goal],[0xddffad]);
  if(relay)markLandings(scene,ground);
  const shadowGeo=new T.CircleGeometry(1,32);
  shadowGeo.rotateX(-Math.PI/2);
  const shadow=mesh(scene,shadowGeo,new T.MeshBasicMaterial({color:0x312b37,transparent:true,opacity:.26,depthWrite:false}));
  shadow.frustumCulled=false;
  const shadowPoints=shadowGeo.attributes.position,shadowTemplate=Float32Array.from(shadowPoints.array);
  const desired=v(),look=v();
  let following=false,windGap=0;
  return{
    resize(w,h){camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
      windGap=3.2*Math.tan(camera.fov*Math.PI/360)/h;
    },
    reset(){following=false;},
    draw(s,dt){
      const c=Math.cos(s.heading),sin=Math.sin(s.heading);
      glider.position.set(s.x,s.y,s.z);
      glider.rotation.set(s.bank,-s.heading,s.pitch,'YZX');
      for(const wheel of wheels)wheel.rotation.z=-(s.wheelDistance??0)/GLIDER_WHEEL.radius;
      const distance=view.above?14.8:12.2,raise=view.above?10:5.2;
      desired.set(s.x-distance*c+1.1*sin,s.y+raise,s.z-distance*sin-1.1*c);
      desired.y=Math.max(desired.y,ground(desired.x,desired.z)+1.4);
      if(!following){camera.position.copy(desired);following=true;}
      else camera.position.lerp(desired,1-Math.exp(-Math.min(dt,.08)*7.2));
      if(relay||course)camera.position.y=Math.max(camera.position.y,ground(camera.position.x,camera.position.z)+1.4);
      look.set(s.x+c*9,s.y-1.45,s.z+sin*9);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      if(drawDust){
        drawDust(s,dt,camera,windGap);drawFlags(s);drawContact(s,dt);
        drawProjection(s,camera,renderer.domElement);
      }else drawAir(s.time,camera,windGap);
      const below=ground(s.x,s.z),height=s.y-below;
      shadow.material.opacity=Math.max(.045,.27-height*.009);
      for(let i=0;i<shadowPoints.count;i++){
        const forward=shadowTemplate[i*3]*1.85,side=shadowTemplate[i*3+2]*2.95;
        const x=s.x+forward*c-side*sin,z=s.z+forward*sin+side*c;
        shadowPoints.setXYZ(i,x,ground(x,z)+.06,z);
      }
      shadowPoints.needsUpdate=true;
      renderer.render(scene,camera);
    },
  };
}

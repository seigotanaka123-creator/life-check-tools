import * as T from '../assets/three.module.min.js';
import {createRidgeScene} from './ridge-scene-3d.mjs?v=121ql';
import {SHAFT_ANCHOR,SHAFT_MOUNT,SHAFT_SHELF,SHAFT_BELT,SHAFT_ROPE,shaftShelfHeight} from './rope-shaft-trial.mjs?v=121qm';
import {v,material,mesh,cylinder,connect} from './glider-airframe.mjs?v=121qu';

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

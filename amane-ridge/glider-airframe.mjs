import * as T from '../assets/three.module.min.js';
import {GLIDER_TIP,GLIDER_WHEEL} from './valley-glide-contact.mjs?v=121qo';

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const material=(color,metalness=0)=>new T.MeshStandardMaterial({color,metalness,roughness:.72});
const mesh=(parent,geometry,ink,x=0,y=0,z=0)=>{
  const object=new T.Mesh(geometry,ink);
  object.position.set(x,y,z);
  parent.add(object);
  return object;
};

function cylinder(parent,radius,color,length=1){
  return mesh(parent,new T.CylinderGeometry(radius,radius,length,8),color);
}

const up=v(0,1),difference=v();
function connect(object,a,b){
  difference.subVectors(b,a);
  const length=difference.length();
  object.visible=length>.002;
  if(!object.visible)return;
  object.position.copy(a).addScaledVector(difference,.5);
  object.quaternion.setFromUnitVectors(up,difference.multiplyScalar(1/length));
  object.scale.y=length;
}

export {v,material,mesh,cylinder,connect};

function gliderSail(){
  // One print per half-wing. Shared plan-view UVs carry the stripes across the sewn panels.
  const style={side:T.DoubleSide,roughness:.82};
  const print=globalThis.document?.createElement('canvas');
  if(!print)return new T.MeshStandardMaterial({color:0x852af1,...style});
  print.width=512;print.height=256;
  const ctx=print.getContext('2d');
  if(!ctx)return new T.MeshStandardMaterial({color:0x852af1,...style});
  ctx.scale(print.width,print.height);
  ctx.fillStyle='#852af1';
  ctx.fillRect(0,0,1,1);
  function panel(color,points){
    ctx.fillStyle=color;ctx.beginPath();
    for(const [i,[u,v]] of points.entries()){
      if(i===0)ctx.moveTo(u,v);else ctx.lineTo(u,v);
    }
    ctx.closePath();ctx.fill();
  }
  panel('#40216e',[[0,.02],[1,.68],[1,0],[0,0]]);
  panel('#ff278c',[[0,.60],[.47,.77],[.71,.68],[1,.71],[1,1],[0,1]]);
  panel('#381852',[[.04,.48],[.56,.58],[.48,.66],[.99,.69],[.55,.78],[.58,.70],[.12,.65]]);
  panel('#ffeb57',[[.04,.48],[.56,.58],[.48,.66],[.99,.69],[.60,.73],[.65,.65],[.12,.60]]);
  const map=new T.CanvasTexture(print);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,...style});
}

export function createGliderAirframe(scene){
  const frame=new T.Group();
  const wheels=[];
  scene.add(frame);
  const ribInk=material(0x444858,.54),cloth=gliderSail();
  const rubber=material(0x343b42),hub=material(0x87909b,.6);
  const nose=v(1.74,1.38,0),tail=v(-1.25,1.19,0),top=v(.28,1.75,0);
  for(const side of [-1,1]){
    const tip=v(GLIDER_TIP.x,GLIDER_TIP.y,GLIDER_TIP.z*side),leading=v(.57,1.48,1.21*side),trail=v(-1.6,1.18,1.26*side);
    for(const vertices of [[nose,leading,top],[top,leading,tip],[top,tip,trail],[top,trail,tail]]){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(vertices.flatMap(p=>p.toArray()),3));
      geometry.setAttribute('uv',new T.Float32BufferAttribute(vertices.flatMap(p=>[
        Math.abs(p.z)/GLIDER_TIP.z,(p.x-trail.x)/(nose.x-trail.x)
      ]),2));
      geometry.computeVertexNormals();mesh(frame,geometry,cloth);
    }
    for(const [a,b,r] of [[nose,leading,.035],[leading,tip,.032],[tip,trail,.023],[trail,tail,.024],
      [v(.28,1.72,0),tip,.018],[tip,v(.31,-.83,.43*side),.014],
      [v(.28,1.65,0),v(.31,-.83,.43*side),.036]]){
      connect(cylinder(frame,r,ribInk),a,b);
    }
    const {x,y,z,radius,width}=GLIDER_WHEEL;
    const axle=new T.Group();frame.add(axle);axle.position.set(x,y,z*side);
    const tire=cylinder(axle,radius,rubber,width);tire.rotation.x=Math.PI/2;
    const rim=cylinder(axle,.087,hub,.014);rim.rotation.x=Math.PI/2;rim.position.z=side*.047;
    mesh(axle,new T.BoxGeometry(.062,.018,.008),ribInk,.032,0,.057*side);
    wheels.push(axle);
    connect(cylinder(frame,.037,ribInk),v(x,-.82,z*side),axle.position);
  }
  connect(cylinder(frame,.043,ribInk),nose,tail);
  connect(cylinder(frame,.04,ribInk),v(.31,-.83,-.44),v(.31,-.83,.44));
  connect(cylinder(frame,.043,material(0x645148)),top,v(.02,.23,0));
  mesh(frame,new T.BoxGeometry(.29,.17,.64),material(0x58463b),0,-.64,0);
  return {frame,wheels};
}

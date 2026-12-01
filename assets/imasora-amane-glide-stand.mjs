import * as T from './three.module.min.js';
import {createGliderAirframe} from '../amane-ridge/glider-airframe.mjs?v=121qw';
import {GLIDER_WHEEL} from '../amane-ridge/valley-glide-contact.mjs?v=121qo';

// West fence gate, the rising trail and its far launch terrace use one profile.
export const GLIDE_GATE=Object.freeze({x:-734,z:238,halfWidth:24});
export const GLIDE_STAND=Object.freeze({x:-888,y:22,z:GLIDE_GATE.z+8});
export const GLIDE_APPROACH=Object.freeze({x:-540,y:0,z:GLIDE_GATE.z,heading:-Math.PI/2});
const approachWaypoints=[[-351,62],[-396,122],[-449,195],[-521,238],[-579,238]];
const centerZ=GLIDE_GATE.z;
const rows=[
  // x, half width, walking surface
  [-722,24,0],[-751,24,0],[-780,24,5],[-820,29,15],[-844,42,21],
  [-857,56,22],[-916,56,22],[-933,45,22]
];
function sectionAt(x){
  if(x>rows[0][0]||x<rows.at(-1)[0])return null;
  for(let i=1;i<rows.length;i++){
    const [a,w0,h0]=rows[i-1],[b,w1,h1]=rows[i];
    if(x>=b){const k=(a-x)/(a-b);return {width:w0+(w1-w0)*k,height:h0+(h1-h0)*k};}
  }
}
export function glideTrailContains(x,z,margin=0){
  const row=sectionAt(x);
  return !!row&&x>=rows.at(-1)[0]+margin&&Math.abs(z-centerZ)<=row.width-margin;
}
export function glideTrailHeightAt(x,z){
  const row=sectionAt(x);
  return row&&Math.abs(z-centerZ)<=row.width?row.height:undefined;
}
export function inGlideBoardingArea(x,z){
  return x<=GLIDE_STAND.x+32&&glideTrailContains(x,z);
}

export function addGlideStand({group,strip,paint,box,piece,collider,wood,roadMaterial}){
  const {x,y,z}=GLIDE_STAND;
  const enamel=paint(0x366d73,{metalness:.22});
  const brass=paint(0xb88c55,{metalness:.28});
  const limestone=paint(0xe5cba7);
  const lantern=paint(0xffe9b6,{emissive:0xe7a359,emissiveIntensity:.85});
  const bend=new T.CatmullRomCurve3(approachWaypoints.map(([px,pz])=>new T.Vector3(px,.093,pz)));
  const path=[...bend.getSpacedPoints(38).map(point=>point.toArray()),[-644,.093,238],[-722,.093,238]];
  const approachInk=paint(0xffffff,{side:T.DoubleSide,vertexColors:true,transparent:true,depthWrite:false});
  // The transparent shoulder lets the existing dirt show through at the fork and along the verge.
  const widths=[-23,-18,-13,13,18,23];
  const approach=strip(path,widths.map(w=>[w,0]),approachInk,
    {colors:[0x87614b,0x9b7158,0xaa7d62,0xaa7d62,0x9b7158,0x87614b].map(c=>new T.Color(c)),
      widthAt:pz=>T.MathUtils.lerp(.62,1,T.MathUtils.smoothstep(pz,62,113))});
  const rgb=approach.geometry.attributes.color;
  const edges=[0,.60,.92,.92,.60,0];
  const rgba=[];
  for(let i=0;i<rgb.count;i++){
    const opacity=edges[i%widths.length]*T.MathUtils.smoothstep(Math.floor(i/widths.length),0,4);
    rgba.push(rgb.getX(i),rgb.getY(i),rgb.getZ(i),opacity);
  }
  approach.geometry.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
  approach.name='荷車道から南へ分かれる滑空の歩道';
  approach.castShadow=false;
  approach.receiveShadow=true;
  group.add(approach);

  // A few low lamps follow one shoulder, leaving the walking width clear.
  for(const [lampX,lampZ] of [[-379,157],[-463,256],[-576,276],[-666,276]]){
    box(group,limestone,lampX,.65,lampZ,4.7,1.3,4.7);
    piece(group,new T.CylinderGeometry(1.15,1.55,7,12),enamel,lampX,4.2,lampZ);
    piece(group,new T.CylinderGeometry(1.43,1.43,2.45,12),lantern,lampX,8.82,lampZ);
    piece(group,new T.ConeGeometry(1.9,1.28,12),brass,lampX,10.69,lampZ);
    collider(lampX,lampZ,[4.7,4.7],0,'amane-glide-trail-lamp-'+lampX,0,{minY:0,maxY:11.33});
  }
  const vertices=[],colors=[],indices=[];
  const tints=[0x835641,0x9c6a4f,0xc0845f,0xbd855e,0x98654b,0x784c3e].map(c=>new T.Color(c));
  for(const [i,[rx,width,height]] of rows.entries()){
    const flank=5+height*.8;
    for(const [j,side] of [-width-flank,-width,-width+3,width-3,width,width+flank].entries()){
      vertices.push(rx,j===0||j===5?-2:height+.07,centerZ+side);
      colors.push(...tints[j].toArray());
      const n=6*i+j;
      if(i&&j)indices.push(n-7,n-1,n,n-7,n,n-6);
    }
  }
  // Slope the exposed back of the terrace down to the valley floor behind the end rail.
  const [farX,farWidth]=rows.at(-1);
  const lastRow=vertices.length/3-6;
  for(let j=0;j<6;j++){
    const n=vertices.length/3;
    const zAtEdge=vertices[(lastRow+j)*3+2]-centerZ;
    vertices.push(farX-18,-2,centerZ+Math.max(-farWidth,Math.min(farWidth,zAtEdge)));
    colors.push(...tints[j].toArray());
    if(j)indices.push(lastRow+j-1,n-1,n,lastRow+j-1,n,lastRow+j);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
  const trail=piece(group,geo,roadMaterial,0,0,0);trail.name='西の柵から谷へ上がる滑空台地';trail.castShadow=false;
  function rail(a,b,id){
    const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y;
    const middle=a.clone().lerp(b,.5);middle.y+=6.5;
    const beam=piece(group,new T.CylinderGeometry(.56,.56,Math.hypot(dx,dy,dz),8),enamel,middle.x,middle.y,middle.z);
    beam.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());
    collider(middle.x,middle.z,[1.2,Math.hypot(dx,dz)],Math.atan2(dx,dz),id,0,
      {minY:Math.min(a.y,b.y),maxY:Math.max(a.y,b.y)+7.1});
  }
  // Low rails trace the actual edge of the raised path. The entrance stays open.
  for(const sign of [-1,1]){
    let prev=null;
    for(const [i,[rx,w,h]] of rows.entries()){
      if(i===0)continue;
      const p=new T.Vector3(rx,h,centerZ+sign*(w-.7));
      box(group,enamel,p.x,p.y+3.6,p.z,1,7.2,1);
      if(prev)rail(prev,p,'glide-edge-'+sign+'-'+i);
      prev=p;
    }
  }
  const [end,ew,eh]=rows.at(-1);
  const endMid=new T.Vector3(end,eh,centerZ);
  box(group,enamel,end,eh+3.6,centerZ,1,7.2,1);
  for(const sign of [-1,1])rail(endMid,new T.Vector3(end,eh,centerZ+sign*(ew-.7)),'glide-terrace-end-'+sign);
  const stand=new T.Group();stand.position.set(x,y,z);stand.name='パラグライダー乗り場';
  stand.userData.nearbyName={id:'amane-glide-stand',name:stand.name,hx:30,hz:35,height:54};
  group.add(stand);
  const gravel=paint(0x98725d,{roughness:1});

  const scale=14,offset=-7,base=.14+(GLIDER_WHEEL.radius-GLIDER_WHEEL.y)*scale;
  const {frame}=createGliderAirframe(stand);
  frame.scale.setScalar(scale);frame.position.set(offset,base,0);
  const propX=offset-1.25*scale,propTop=base+1.19*scale;
  box(stand,enamel,propX,.8,0,6,1.6,12);
  box(stand,enamel,propX,propTop/2,0,1.4,propTop,2.2);
  box(stand,wood,propX,propTop-.65,0,4,1.3,4.5);
  collider(x+propX,z,[6,6],0,'amane-glide-stand-prop',0,{minY:y,maxY:y+propTop});
  for(const side of [-1,1]){
    const axleZ=side*scale*GLIDER_WHEEL.z;
    for(const dir of [-1,1])box(stand,wood,offset+scale*GLIDER_WHEEL.x+dir*2,.68,axleZ,1.3,1.08,3.4);
    collider(x+offset+scale*.30,z+axleZ,[4.8,3.4],0,'amane-glide-wheel-'+side,0,{minY:y,maxY:y+4.4});
  }
  collider(x+offset,z,[16,14],0,'amane-glide-harness',0,{minY:y+3,maxY:y+base+23});
  for(const side of [-1,1]){
    collider(x+offset-4,z+side*22,[23,25],0,'amane-glide-sail-'+side,0,{minY:y+base+15,maxY:y+base+24});
  }

  // The sleeve hangs from a swivel ring at the mast head.
  const mastX=24,mastZ=20;
  piece(stand,new T.CylinderGeometry(3,4,2,12),gravel,mastX,1,mastZ);
  piece(stand,new T.CylinderGeometry(.48,.8,39,12),enamel,mastX,21,mastZ);
  const sleeve=new T.Group();sleeve.position.set(mastX,39.5,mastZ);sleeve.rotation.z=-.16;
  stand.add(sleeve);
  const orange=paint(0xff7946,{side:T.DoubleSide}),cream=paint(0xffeac6,{side:T.DoubleSide});
  for(let i=0;i<4;i++){
    const band=piece(sleeve,new T.CylinderGeometry(2.1-i*.29,2.1-(i+1)*.29,3,16,1,true),
      i%2?cream:orange,1.5+i*3,0,0);
    band.rotation.z=Math.PI/2;
  }
  collider(x+mastX,z+mastZ,[3,3],0,'amane-glide-mast',0,{minY:y,maxY:y+41});
  return {
    update(t){sleeve.rotation.y=.22*Math.sin(t*.86);sleeve.rotation.z=-.16+.05*Math.sin(t*2.4);},
    dispose(){
      const materials=new Set();
      frame.traverse(object=>{if(object.material)materials.add(object.material);});
      for(const material of materials){material.map?.dispose();material.dispose();}
    }
  };
}

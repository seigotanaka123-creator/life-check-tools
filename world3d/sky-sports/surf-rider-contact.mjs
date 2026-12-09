import {Box3,Vector3} from '../assets/three.module.min.js';

// The body, hands and feet are convex meshes. Use their transformed vertices so
// a board, a shadow or the space between two limbs cannot register a contact.
function part(mesh){
  mesh.geometry.computeBoundingBox();
  return {mesh,box:new Box3()};
}

const direction=new Vector3(),local=new Vector3(),furthest=new Vector3();
function support(part,d,out){
  const m=part.mesh.matrixWorld.elements, p=part.mesh.geometry.attributes.position;
  local.set(m[0]*d.x+m[1]*d.y+m[2]*d.z,m[4]*d.x+m[5]*d.y+m[6]*d.z,m[8]*d.x+m[9]*d.y+m[10]*d.z);
  let best=-Infinity, at=0;
  for(let i=0;i<p.count;i++){
    const dot=p.getX(i)*local.x+p.getY(i)*local.y+p.getZ(i)*local.z;
    if(dot>best){best=dot;at=i;}
  }
  return out.fromBufferAttribute(p,at).applyMatrix4(part.mesh.matrixWorld);
}

const ao=new Vector3(), ab=new Vector3(), ac=new Vector3(), normal=new Vector3(), test=new Vector3();
function line(points,d){
  const [a,b]=points;
  ab.subVectors(b,a);
  if(ab.dot(ao)<=0){points.length=1;d.copy(ao);return;}
  d.crossVectors(ab,ao).cross(ab);
}
function triangle(points,d){
  const [a,b,c]=points;
  ab.subVectors(b,a);ac.subVectors(c,a);normal.crossVectors(ab,ac);
  if(test.crossVectors(normal,ac).dot(ao)>0){
    points.length=2;
    if(ac.dot(ao)>0)points[1]=c;
    line(points,d);
  }else if(test.crossVectors(ab,normal).dot(ao)>0){
    points.length=2;line(points,d);
  }else if(normal.dot(ao)>=0)d.copy(normal);
  else{points[1]=c;points[2]=b;d.copy(normal).negate();}
}
function intersects(a,b,shift){
  const points=[],d=direction.set(1,0,0);
  for(let step=0;step<32;step++){
    const vertex=support(a,d,new Vector3());
    d.negate();vertex.sub(support(b,d,furthest));d.negate();
    if(shift)vertex.add(shift);
    if(vertex.dot(d)<0)return false;
    points.unshift(vertex);ao.copy(vertex).negate();
    if(points.length===1)d.copy(ao);
    else if(points.length===2)line(points,d);
    else if(points.length===3)triangle(points,d);
    else{
      const [p,q,r,s]=points;
      let outside=false;
      for(const [u,v,w] of [[q,r,s],[r,s,q],[s,q,r]]){
        normal.crossVectors(ab.subVectors(u,p),ac.subVectors(v,p));
        if(normal.dot(test.subVectors(w,p))>0)normal.negate();
        if(normal.dot(ao)<=0)continue;
        points.length=3;points[1]=u;points[2]=v;triangle(points,d);
        outside=true;break;
      }
      if(!outside)return true;
    }
    if(d.lengthSq()<1e-16)return true;
    d.normalize();
  }
  return false;
}

export function makeRiderContact(actors){
  const shapes=actors.map(({actionRig,feet})=>[actionRig.model.userData.body,
    ...actionRig.hands.map(j=>j.hand),...feet.map(([foot])=>foot)].map(part));
  const movedBox=new Box3(), offset=new Vector3();
  const overlaps=shift=>shapes[0].some(a=>{
    movedBox.copy(a.box);
    if(shift)movedBox.translate(shift);
    return shapes[1].some(b=>movedBox.intersectsBox(b.box) && intersects(a,b,shift));
  });
  return normal=>{
    for(const parts of shapes)for(const p of parts){
      p.mesh.updateWorldMatrix(true,false);
      p.box.copy(p.mesh.geometry.boundingBox).applyMatrix4(p.mesh.matrixWorld);
    }
    if(!overlaps(null))return false;
    if(!normal)return true;
    // Find the first clear pose along the incoming side, using the same curved
    // bodies, hands and feet as the touch test to avoid a jump on glancing contact.
    let low=0,high=.03;
    while(overlaps(offset.copy(normal).multiplyScalar(high))){low=high;high*=2;}
    while(high-low>.008){
      const middle=(low+high)*.5;
      if(overlaps(offset.copy(normal).multiplyScalar(middle)))low=middle;
      else high=middle;
    }
    const distance=high+.012;
    return {x:normal.x*distance,y:normal.y*distance,z:normal.z*distance};
  };
}

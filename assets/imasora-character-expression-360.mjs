// Face-only styling. Original eyes remain the first two faceFeatures for cameras, blinking and sunglasses.
export function applyMonsterEyeAppearance360(THREE,model,{surfaceZ,style}={}){
 const {eyeAppearance:appearance,facePlacement,eyeGlint}=globalThis.ImasoraMonsterExpressions;
 const eyes=model.userData.faceFeatures?.slice(0,2)??[];
 const gloss=eyeGlint(style);
 if(!eyes.length||eyes.every(eye=>eye.userData.eyeGloss===gloss))return model;
 const shift=(part,dy)=>{
  const {x,y}=part.position;
  const depthChange=surfaceZ?.(x,y+dy)-surfaceZ?.(x,y);
  part.position.y+=dy;
  if(Number.isFinite(depthChange))part.position.z+=depthChange;
 };
 const stockMouth=model.children.find(part=>part.name==='little-mouth');
 if(stockMouth&&eyes.every(eye=>eye.userData.eyeGloss===undefined))shift(stockMouth,-facePlacement.mouthDrop);

 const matteMaterials=new Map();
 for(const eye of eyes){
  // Eye meshes remain the original references for blinking, eyewear and camera anchors.
  if(eye.userData.eyeGloss===undefined){
   if(eye.parent===model)shift(eye,facePlacement.eyeLift);
   eye.scale.x*=appearance.scale;
   eye.scale.y*=appearance.scale;
  }
  if(!gloss&&!eye.material.isMeshPhysicalMaterial){
   const source=eye.material;
   if(!matteMaterials.has(source))matteMaterials.set(source,new THREE.MeshPhysicalMaterial({color:source.color,toneMapped:source.toneMapped}));
   eye.material=matteMaterials.get(source);
  }
  eye.material.roughness=gloss?appearance.roughness:1;
  eye.material.metalness=0;
  if(eye.material.isMeshPhysicalMaterial){
   eye.material.clearcoat=0;
   eye.material.specularIntensity=gloss?appearance.specularIntensity:0;
  }
  const previous=eye.getObjectByName('base-expression-glint');
  if(gloss){
   const highlight=previous??new THREE.Mesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshBasicMaterial({color:appearance.glintColor,toneMapped:false}));
   highlight.name='base-expression-glint';
   highlight.position.set(-.22,.28,.97);
   highlight.scale.set(gloss*appearance.glintScale,gloss*appearance.glintScale,.10);
   if(!previous)eye.add(highlight);
  }else if(previous){
   eye.remove(previous);
   previous.geometry.dispose();
   previous.material.dispose();
  }
  eye.userData.eyeGloss=gloss;
 }
 for(const [original,matte] of matteMaterials){
  if(model.userData.materials?.eye===original)model.userData.materials.eye=matte;
  original.dispose();
 }
 return model;
}
export function applyMonsterExpression360(THREE,model,id,{surfaceZ}={}){
 const api=globalThis.ImasoraMonsterExpressions,row=api.get(id),p=api.style(row),early=api.earlyMouth(id);
 const eyes=model.userData.faceFeatures?.slice(0,2);if(eyes?.length!==2)return model;
 applyMonsterEyeAppearance360(THREE,model,{surfaceZ,style:p});
 if((!p&&!early)||model.getObjectByName('base-expression-mouth'))return model;
 const sorted=[...eyes].sort((a,b)=>a.position.x-b.position.x),centerX=(sorted[0].position.x+sorted[1].position.x)/2,eyeY=(sorted[0].position.y+sorted[1].position.y)/2-api.facePlacement.eyeLift,gap=sorted[1].position.x-sorted[0].position.x;if(!(gap>0))return model;
 // The old front band on trail-shaped young forms crosses the new mouth and reads as a second mouth.
 // Each early face gets one mouth, including the neutral expressions.
 const dark=eyes[0].material,parts=eyes.map(eye=>eye.getObjectByName('base-expression-glint')).filter(Boolean);
 for(const child of [...model.children]){
  if(child.name==='little-mouth'||child.name==='trail-scarf'){
   model.remove(child);child.geometry?.dispose();if(child.material!==dark)child.material?.dispose();
  }
 }
 const front=(x,y)=>Number.isFinite(surfaceZ?.(x,y))?surfaceZ(x,y):Math.max(...eyes.map(e=>e.position.z))+.2;
 // Project the brows and mouth onto the body so their outlines stay visible around the face.
 model.updateMatrixWorld(true);const body=model.userData.body,bodyBounds=body?new THREE.Box3().setFromObject(body).applyMatrix4(model.matrixWorld.clone().invert()):null,probe=new THREE.Raycaster(),probeDirection=new THREE.Vector3(0,0,-1).transformDirection(model.matrixWorld);
 const faceSurface=(x,y)=>{if(!bodyBounds)return front(x,y);probe.set(model.localToWorld(new THREE.Vector3(x,y,bodyBounds.max.z+gap*2)),probeDirection);const hit=probe.intersectObject(body,false)[0];return hit?model.worldToLocal(hit.point.clone()).z:front(x,y);};
 const faceInk=new THREE.MeshBasicMaterial({color:dark.color,toneMapped:false});
 const curve=(name,points,radius,material=faceInk)=>{const plan=new THREE.CatmullRomCurve3(points.map(([x,y])=>new THREE.Vector3(x,y,0))).getPoints(32),positions=plan.map(({x,y})=>new THREE.Vector3(x,y,faceSurface(x,y)+radius*1.18+.04)),mesh=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(positions),64,radius,8,false),material);mesh.name=name;mesh.renderOrder=4;model.add(mesh);parts.push(mesh);return mesh;};
 const appearance=api.eyeAppearance;
 const browMaterial=p?.brow?faceInk:null;
 if(p)for(const[side,eye]of[[-1,sorted[0]],[1,sorted[1]]]){const originalRadius=eye.scale.x/appearance.scale;eye.rotation.z=side*p.tilt;
  if(p.brow){
   const name=side<0?'base-expression-brow-left':'base-expression-brow-right';
   const radius=gap*(.008+p.brow*.00135);
   if(early){
    const controls=api.earlyBrowPoints(id,side,eye.position.x,eye.position.y,originalRadius);
    const knots=controls.map(([x,y])=>new THREE.Vector2(x,y));
    const rise=new THREE.CubicBezierCurve(...knots.slice(0,4)).getPoints(8);
    const tail=new THREE.CubicBezierCurve(...knots.slice(3)).getPoints(8);
    const points=rise.concat(tail.slice(1)).map(({x,y})=>[x,y]).sort((a,b)=>a[0]-b[0]);
    curve(name,points,radius,browMaterial);
   }else{
    const half=originalRadius*.96,y=eye.position.y+originalRadius+gap*.12;
    const slope=side*p.browTilt,arch=p.browArch===undefined?gap*.05:originalRadius*p.browArch*.5;
    const points=[[-half,y-half*slope],[0,y+arch],[half,y+half*slope]].map(([x,py])=>[eye.position.x+x,py]);
    curve(name,points,radius,browMaterial);
   }
  }
 }
 const cape=model.userData.decorationType==='forest',w=gap*(early?.width??p.mouthWidth),openMouth=!early&&p.kind==='curious';
 let y=eyeY-gap*(cape?.10:.28),mouthDepth=gap*(early?.curve??p.smile)*(cape?.65:1);
 const clasp=model.userData.capeClasp??model.userData.capeFastener?.userData?.clasp;
 let mouthDrop=api.facePlacement.mouthDrop;
 if(cape&&clasp){
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(clasp).applyMatrix4(model.matrixWorld.clone().invert());
  const clearance=bounds.max.y+gap*(.035+.018),ceiling=eyeY-gap*.015;
  y=Math.min(ceiling,Math.max(y,clearance+mouthDepth));
  mouthDepth=Math.min(mouthDepth,Math.max(gap*.006,y-clearance));
  const lowerEdge=y-(openMouth?w*.68:mouthDepth);
  mouthDrop=Math.min(mouthDrop,Math.max(0,lowerEdge-bounds.max.y-gap*.026));
 }
 y-=mouthDrop;
 if(openMouth){const points=[];for(let i=0;i<=24;i++){const a=i/24*Math.PI*2;points.push([centerX+Math.cos(a)*w*.55,y+Math.sin(a)*w*.68]);}curve('base-expression-mouth',points,gap*.018);}
 else{const points=[];for(let i=0;i<=8;i++){const t=i/8;points.push([centerX+(t*2-1)*w,y-4*t*(1-t)*mouthDepth]);}curve('base-expression-mouth',points,gap*.0155);}
 if(p)model.userData.baseExpression={id:row.id,kind:row.kind,label:row.label,catchphrase:row.catchphrase,strength:row.strength,sourceVersion:api.version};model.userData.expressionParts=parts;return model;
}

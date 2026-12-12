import * as T from './three.module.min.js';
import {createStoryFootPlacement,keepStoryPalmClose,keepStoryPalmsClose,storyWalk,storyWalkFacing} from './imasora-character-360.js?v=121mv-story-palms';
import {coastSurfaceTexture} from './imasora-coast-scenery-detail.mjs';
import {eveningLight,createLightHalos,createLightPools} from './imasora-evening-light.mjs';
import {RAIN_WATER_ORIGIN_RESIDENT_ID} from './imasora-world-startup.mjs?v=121nf-town-wait';
import {buildMatureStarCharacter360,disposeMatureCharacterModel,WHITE_MICHI_ROAD_SABER_REN_ID} from './imasora-character-360.js?v=120ob';
// Detail stays on the existing house envelope; it never changes bridge, ground,
// body collisions, saved buildings or the map connection.
export function createTownDetails({houses,wallMaterials=[],roofMaterial,roofs=false,front=false,streets=[]}){
 const group=new T.Group();group.name='town-architectural-detail';group.userData.nonCollidable=true;
 const geometry=new T.BoxGeometry(1,1,1),matrix=new T.Matrix4(),rows=new Map(),gableMatrices=[],materials=[],textures=[],lamps=[],pools=[];
 const mat=(color,extra={})=>{const m=new T.MeshStandardMaterial({color,roughness:.8,...extra});materials.push(m);return m;};
 const masonry=coastSurfaceTexture('stone');masonry.repeat.set(3,2);textures.push(masonry);for(const m of wallMaterials){m.map=masonry;m.bumpMap=masonry;m.bumpScale=.09;m.roughness=.92;}
 const roofTexture=coastSurfaceTexture('wood');roofTexture.repeat.set(4,3);textures.push(roofTexture);if(roofMaterial&&!roofMaterial.map){roofMaterial.map=roofTexture;roofMaterial.bumpMap=roofTexture;roofMaterial.bumpScale=.12;}
 const asphalt=mat(0x64747a),sill=mat(0xe4ddd0),metal=mat(0x576773,{metalness:.35,roughness:.52}),stone=mat(0xa8a498),dark=mat(0x45606a,{metalness:.18,roughness:.24}),warm=mat(0xbcd0cb,{emissive:0xffbe72,emissiveIntensity:0}),cream=mat(0xbcd0cb,{emissive:0xffe2ac,emissiveIntensity:0}),cool=mat(0xbcd0cb,{emissive:0xafd8ed,emissiveIntensity:0});const glow=[warm,cream,cool];
 const put=(m,x,y,z,w,h,d,angle=0)=>{if(!rows.has(m))rows.set(m,[]);matrix.compose(new T.Vector3(x,y,z),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),angle),new T.Vector3(w,h,d));rows.get(m).push(matrix.clone());};
 houses.forEach((a,n)=>{const{x,z,h,w=68,d=62}=a;
  // Recessed side windows, projecting sills, narrow frames and floor bands.
  for(const side of[-1,1])for(let floor=0;floor<(h>45?3:2);floor++)for(const col of[-1,1]){
   const wx=x+side*(w/2+.55),wz=z+col*d*.24,y=10+floor*14,lit=(n*7+floor*5+col+9)%5!==0,m=lit?glow[(n+floor)%7===0?2:(n+floor)%2]:dark;
   put(sill,wx,y,wz,1.4,12,10);put(m,wx+side*.8,y,wz,.3,9.8,7.8);put(metal,wx+side*1.1,y,wz,.35,.65,8);put(metal,wx+side*1.1,y,wz,.35,10,.6);put(stone,wx+side*1.6,y-6,wz,3,1.3,12);
   if(lit)lamps.push({x:wx+side*1.3,y,z:wz,size:13,color:m===cool?0xbbe1ff:m===warm?0xffbd72:0xffdfab});
  }
  if(front){for(const dx of[-20,0,20])for(const y of[11,27]){if(dx===0&&y===11)continue;put(sill,x+dx,y,z+d/2+.1,12,13,.4);put(metal,x+dx,y,z+d/2+.6,.6,11,.4);put(metal,x+dx,y,z+d/2+.6,10,.6,.4);put(stone,x+dx,y-6.5,z+d/2+1,14,1.3,3);}put(metal,x,7,z+d/2+.6,9,14,.8);}
  put(stone,x,.05,z+d/2+7,w+8,.1,14);for(const y of[3,h-2])put(sill,x,y,z,w+1.8,1.2,d+1.8);
  for(const side of[-1,1]){put(metal,x+side*(w/2+3),h+1,z,1.2,1.3,d+9);put(metal,x+side*(w/2+2),h/2,z-d/2-1.4,1.2,h,1.2);}
  // Modest entrance canopy, real chimney cap and practical roof fittings.
  put(metal,x,19,z+d/2+3,13,1,7);put(warm,x,18,z+d/2+3,5,.4,3);lamps.push({x,y:18,z:z+d/2+4,size:18,color:0xffc888});pools.push({x,z:z+d/2+5,radius:17});
  put(stone,x+w*.22,h+7,z-d*.18,5,14,6);put(metal,x+w*.22,h+14.5,z-d*.18,7,1.2,8);put(metal,x-w*.2,h+2,z+d*.14,9,2,7);
  if(roofs){
   const pitch=a.roofPitch??.38,half=w/2+4,span=Math.tan(pitch)*half,wallRise=Math.tan(pitch)*w/2,len=half/Math.cos(pitch);
   for(const side of[-1,1]){
    matrix.compose(new T.Vector3(x,h,z+side*d/2),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),side<0?Math.PI:0),new T.Vector3(w,wallRise,1));
    gableMatrices.push(matrix.clone());
    put(a.roofMaterial??roofMaterial,x+side*half/2,h+wallRise-span/2,z,len,2,d+8,-side*pitch);
   }
   put(metal,x,h+wallRise+.7,z,2,1.4,d+10);
  }
 });
 for(const street of streets){if(street.connector){const c=street.connector;put(asphalt,c.x,.035,c.z,c.w,.07,c.d);}put(asphalt,street.x,.035,street.z,street.w,.07,street.d);for(const side of[-1,1])put(stone,street.x,.09,street.z+side*(street.d/2+2),street.w,.16,4);for(let x=street.x-street.w/2+28;x<street.x+street.w/2;x+=110){const z=street.z+street.d/2+5;put(metal,x,12,z,1,24,1);put(metal,x+2,24,z,6,1.2,3);put(warm,x+2,23,z,4,.4,2);lamps.push({x:x+2,y:23,z,size:20,color:0xffd19a});pools.push({x:x+2,z:street.z,radius:24});}}
 for(const[m,list]of rows){const mesh=new T.InstancedMesh(geometry,m,list.length);list.forEach((v,i)=>mesh.setMatrixAt(i,v));mesh.name='town-detail-'+(glow.includes(m)?'lit-windows':'solid');mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);}
 let gableGeometry=null;if(gableMatrices.length){gableGeometry=new T.BufferGeometry();gableGeometry.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,0,1,0],3));gableGeometry.computeVertexNormals();const mesh=new T.InstancedMesh(gableGeometry,sill,gableMatrices.length);gableMatrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.name='town-roof-gables';mesh.computeBoundingSphere();group.add(mesh);}
 const halos=createLightHalos(group,lamps.length);halos.set(lamps);const lightPools=createLightPools(group,pools,()=>.05);let last=-Infinity,disposed=false;
 function update(date=new Date()){if(disposed||Math.abs(+date-last)<10000)return;last=+date;const n=eveningLight(date).strength;warm.emissiveIntensity=n*2.4;cream.emissiveIntensity=n*2.1;cool.emissiveIntensity=n*1.7;halos.strength(n*1.1);lightPools.strength(n*.8);}
 update();return{group,update,stats:{houses:houses.length,draws:rows.size+2+(gableMatrices.length?1:0),realLights:0,windows:lamps.length-houses.length},dispose(){if(disposed)return;disposed=true;halos.dispose();lightPools.dispose();for(const o of group.children)if(o.isInstancedMesh)o.dispose();geometry.dispose();gableGeometry?.dispose();materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());group.removeFromParent();}};
}

// Chapter 18. The clock is advanced by the viewer only while the scene is
// playing; a hidden tab or a closed page cannot complete the credits.
export const RAIN_STORY_END_SECONDS = 62;
const firstDropAt = 12.4;
const rainbowAt = 29.5;
const ease = (a,b,t) => T.MathUtils.smoothstep(t,a,b);
const mix = T.MathUtils.lerp;
const fract = n => n-Math.floor(n);
const sample = n => fract(Math.sin(n*87.19+11.7)*43758.5453);
const shots = [
  {at:0, key:'station', from:[13,5.6,17], to:[9,4.6,15], aim:[0,2,-5]},
  {at:4.8, key:'reunion', from:[3.8,2.8,8.6], to:[2.9,2.35,7.9], aim:[-.1,1.23,-.45]},
  {at:13.9, key:'rain', from:[2.75,1.35,5.5], to:[3,2.2,7.2], aim:[-.28,1.15,.1]},
  {at:17.8, key:'shelter', from:[19,2.82,10.1], to:[17.7,2.54,9.6], aim:[11.18,1.55,2.35]},
  {at:28.3, key:'coast', from:[37,22,34], to:[34,24,40], aim:[1,19,-82], credit:['イマソラーズウォーク','雨の物語']},
  {at:36.1, key:'blue-door', from:[-25,3,13], to:[-25,3.4,10], aim:[-21,1.6,5.1], credit:['セハルネとバルティア','街で出会った親子']},
  {at:43, key:'amane', from:[11,3.0,13], to:[8.5,2.9,11.6], aim:[-.2,1.45,-3.8], credit:['アマネ星','バルティアの母と父']},
  {at:49.8, key:'sky', from:[9,3.7,11.6], to:[7,3.3,10.6], aim:[-.7,1.6,-2.9], credit:['空駅','街と空を結ぶ運転士']},
  {at:56.7, key:'return', from:[-17,5.4,18], to:[-17,6.3,19.5], aim:[-14,4.1,-13], credit:['イマソラーズウォーク','雨の物語　おわり']},
];

export function rainStoryEndingFrame(time) {
  const t = Math.min(RAIN_STORY_END_SECONDS, Math.max(0,time));
  const index = shots.findLastIndex(shot => shot.at <= t);
  const shot = shots[index];
  const next = shots[index+1]?.at ?? RAIN_STORY_END_SECONDS;
  return {
    shot, t, travel: ease(shot.at,next,t),
    rain: ease(firstDropAt,18,t)*(1-.85*ease(27.5,34,t))*(1-ease(34,38,t)),
    sun: ease(25,33,t), rainbow: ease(rainbowAt,33,t)*(1-ease(35.4,36.1,t)),
    creditOpacity: shot.credit ? ease(shot.at+.6,shot.at+1.6,t)*(1-ease(next-1,next-.15,t)) : 0,
    curtain: 1-ease(0,1.0,t)+ease(60.7,RAIN_STORY_END_SECONDS,t),
    finished: t>=RAIN_STORY_END_SECONDS,
  };
}

function makeEndingWeather(scene, material, geometry) {
  const rain = new T.Group(); scene.add(rain);
  const drops = new Float32Array(520*6);
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position',new T.BufferAttribute(drops,3).setUsage(T.DynamicDrawUsage));
  const rainInk = new T.LineBasicMaterial({color:0xc8e2eb,transparent:true,opacity:0,depthWrite:false});
  const streaks = new T.LineSegments(rainGeo,rainInk);
  streaks.frustumCulled = false; rain.add(streaks);
  const ripples = Array.from({length:18},(_,i)=>{
    const ring = new T.Mesh(geometry.ring,new T.MeshBasicMaterial({color:0xcce7e6,transparent:true,depthWrite:false}));
    ring.rotation.x=-Math.PI/2;
    ring.position.set(i===0?-1.4:sample(i+31)*26-13,.027,i===0?1:sample(i+94)*12-3);
    rain.add(ring);
    return ring;
  });
  const wetInk = new T.ShaderMaterial({
    uniforms:{amount:{value:0},sun:{value:0}},
    vertexShader:'varying vec2 tex; void main(){tex=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec2 tex; uniform float amount,sun;
      void main(){
        vec2 p=tex*2.-1.;
        float edge=length(p)+sin(p.x*14.)*.06+sin(p.y*17.)*.035;
        vec3 color=mix(vec3(.16,.24,.28),vec3(.49,.55,.51),sun);
        gl_FragColor=vec4(color,(1.-smoothstep(.63,1.,edge))*amount);
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,
  });
  const sheen = new T.PlaneGeometry(1,1);
  for(let i=0;i<11;i++){
    const pool=new T.Mesh(sheen,wetInk);
    pool.rotation.x=-Math.PI*.5;
    pool.scale.set(.8+sample(i+38)*3.5,.62+sample(i+75)*2,1);
    pool.position.set(sample(i+230)*28-14,.022,2+sample(i+178)*9);
    rain.add(pool);
  }
  const droplet = new T.Mesh(geometry.ball,material.drop);
  droplet.scale.set(.031,.091,.031); rain.add(droplet);
  const shoulderDrop = droplet.clone();rain.add(shoulderDrop);
  const rainbowInk = new T.ShaderMaterial({
    uniforms:{amount:{value:0}},
    vertexShader:'varying vec2 tex; void main(){tex=uv; gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);}',
    fragmentShader:`
      uniform float amount; varying vec2 tex;
      void main(){
        vec2 p=vec2((tex.x-.5)*2.,tex.y-.04);
        float radius=length(p);
        float spectrum=clamp((.925-radius)/.086,0.,1.);
        vec3 hue=.58+.36*cos(6.283*(spectrum*.68+vec3(0.,-.333,.333)));
        float rim=smoothstep(.827,.858,radius)*(1.-smoothstep(.906,.936,radius));
        float air=smoothstep(.05,.28,tex.y)*(.78+.22*sin(tex.x*6.28));
        gl_FragColor=vec4(hue,amount*rim*air*.52);
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,
  });
  const rainbow = new T.Mesh(new T.PlaneGeometry(146,70),rainbowInk);
  rainbow.position.set(0,33,-114); scene.add(rainbow);
  function update(frame) {
    const {t}=frame;
    rain.visible=t>=firstDropAt-.32 && t<38 && frame.shot.key!=='blue-door';
    rainbow.visible=frame.rainbow>0;
    rainbowInk.uniforms.amount.value=frame.rainbow;
    wetInk.uniforms.amount.value=ease(13.3,23,t)*.43;
    wetInk.uniforms.sun.value=frame.sun;
    if(!rain.visible)return;
    droplet.visible=t>=firstDropAt-.32&&t<firstDropAt;
    droplet.position.set(-1.4,Math.max(.02,(firstDropAt-t)*4.2),1);
    shoulderDrop.visible=t>=firstDropAt+.36&&t<firstDropAt+.64;
    shoulderDrop.position.set(-.80,1.62+Math.max(0,(firstDropAt+.64-t)*4.6),.67);
    rainInk.opacity=frame.rain*.48;
    for(let i=0;i<520;i++){
      const fall=fract(sample(i+19)-t*(.48+sample(i+64)*.28)+60);
      const x=sample(i)*58-29+(1-fall)*1.7, y=fall*14, z=sample(i+160)*35-19, j=i*6;
      drops[j]=x;drops[j+1]=y;drops[j+2]=z;
      drops[j+3]=x-.066;drops[j+4]=y+.18+sample(i+100)*.23;drops[j+5]=z+.022;
    }
    rainGeo.attributes.position.needsUpdate=true;
    for(const [i,ring] of ripples.entries()){
      const age=i===0&&t<firstDropAt+1 ? t-firstDropAt : fract(t*.89+sample(i+111));
      const strength=i===0&&t<firstDropAt+1 ? .85 : frame.rain*.55;
      ring.visible=age>=0&&strength>.04;
      ring.scale.setScalar(.048+age*.55);
      ring.material.opacity=(1-age)*strength;
    }
  }
  return {update,rain,rainbow};
}

function createRainStoryCast(){
  const actorRoots=[],placeFeet=createStoryFootPlacement(T);
  const soleOrigin=new T.Vector3(),actorOrigin=new T.Vector3();
  const shadowMap=document.createElement('canvas');shadowMap.width=shadowMap.height=64;
  const ctx=shadowMap.getContext('2d');
  const falloff=ctx.createRadialGradient(32,32,4,32,32,32);
  falloff.addColorStop(0,'rgba(18,30,35,.58)');falloff.addColorStop(.52,'rgba(18,30,35,.28)');falloff.addColorStop(1,'rgba(18,30,35,0)');
  ctx.fillStyle=falloff;ctx.fillRect(0,0,64,64);
  const softShadow=new T.CanvasTexture(shadowMap);
  const shadowInk=new T.MeshBasicMaterial({map:softShadow,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const shadowGeo=new T.PlaneGeometry(1,1);
  function actor(parent,id,height) {
    const base=new T.Group();parent.add(base);
    const model=buildMatureStarCharacter360(id,{baseExpression:false,bodyEmissiveIntensity:.04});
    const bounds=new T.Box3().setFromObject(model),ratio=height/(bounds.max.y-bounds.min.y);
    model.scale.multiplyScalar(ratio);
    base.add(model);actorRoots.push(model);
    const contact=new T.Mesh(shadowGeo,shadowInk);
    contact.rotation.x=-Math.PI*.5;contact.scale.set(height*1.43,height*1.12,1);
    contact.position.y=.008;base.add(contact);
    return {base,model,height,y:-bounds.min.y*ratio,scaleY:model.scale.y,
      feet:(model.userData.feet??[]).map(part=>({part,x:part.rotation.x,position:part.position.clone()})),
      hands:(model.userData.hands??[]).map(part=>({part,x:part.rotation.x,z:part.rotation.z,xPos:part.position.x,yPos:part.position.y,zPos:part.position.z})),
      eyes:(model.userData.faceFeatures??[]).slice(0,2).map(part=>({part,y:part.scale.y})),
    };
  }
  function pose(a,x,z,yaw,{bob=0,pitch=0,tilt=0,steps=0,crouch=0,reach=0,embrace=0,eyes=1,y=0,walk=null,faceTravel=1}={}) {
    a.base.position.set(x,y,z);
    a.model.position.y=a.y*(1-crouch)+bob;
    a.model.rotation.set(pitch,storyWalkFacing(yaw,walk,faceTravel),tilt);
    a.model.scale.y=a.scaleY*(1-crouch);
    for(const [i,{part,x:rest,position}] of a.feet.entries()){
      part.position.copy(position);
      part.rotation.x=rest+(i%2?-1:1)*steps;
    }
    placeFeet(a.model,a.feet,walk,a.height,bob);
    a.base.getWorldPosition(actorOrigin);
    let lift=0;
    for(const {part} of a.feet){
      part.getWorldPosition(soleOrigin);
      const m=part.matrixWorld.elements;
      const sole=soleOrigin.y-Math.hypot(m[1],m[5],m[9])*(part.geometry.parameters.radius??1);
      lift=Math.max(lift,actorOrigin.y-sole);
    }
    a.model.position.y+=lift/Math.hypot(a.base.matrixWorld.elements[4],a.base.matrixWorld.elements[5],a.base.matrixWorld.elements[6]);
    for(const [i,{part,x:rest,z:rz,xPos,yPos,zPos}] of a.hands.entries()){
      part.rotation.x=rest+reach*.64-(i%2?-1:1)*steps*.43;
      part.rotation.z=rz+(i%2?1:-1)*reach*.32;
      part.position.x=i===0?mix(xPos,-13,embrace):xPos;
      part.position.y=yPos+reach*2.3-2*embrace;
      part.position.z=i===0?mix(zPos+reach*2.8,37,embrace):zPos+reach*2.8;
    }
    keepStoryPalmsClose(a.model);
    for(const row of a.eyes)row.part.scale.y=row.y*eyes;
  }
  function dispose(){
    for(const model of actorRoots){model.parent?.removeFromParent();disposeMatureCharacterModel(model);}
    shadowGeo.dispose();shadowInk.dispose();softShadow.dispose();
  }
  return {actor,pose,dispose};
}

export function createRainStoryPrologue({reducedMotion=false}={}) {
  return createRainStoryEnding({reducedMotion, prologue:true});
}

export function createRainStoryWaterQueue({reducedMotion=false}={}) {
  return createRainStoryEnding({reducedMotion, waterQueue:true});
}

export function createRainStoryStreetMessage({reducedMotion=false}={}) {
  return createRainStoryEnding({reducedMotion,waterQueue:true,message:true});
}

export function createRainStoryStreetLetter({reducedMotion=false}={}) {
  return createRainStoryEnding({reducedMotion,waterQueue:true,letter:true});
}

export function createRainStoryEnding({baltiaId, reducedMotion=false, prologue=false, stationWaiting=false, waterQueue=false, message=false, letter=false, reunion=false}) {
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(39,1,.05,280);
  const ambient=new T.HemisphereLight(0xdbe9f3,0x796654,2.17);
  const sun=new T.DirectionalLight(0xffdcaf,1.4);
  sun.position.set(-30,38,7);
  const fill=new T.DirectionalLight(0xe6f4ff,.5);
  fill.position.set(14,11,-13);scene.add(ambient,sun,fill);
  const town=new T.Group(),amane=new T.Group(),cloudStation=new T.Group();
  scene.add(town,amane,cloudStation);
  const geo={
    box:new T.BoxGeometry(1,1,1),ball:new T.SphereGeometry(1,20,12),
    cylinder:new T.CylinderGeometry(1,1,1,18),ring:new T.RingGeometry(.92,1,24),
  };
  const gable=new T.Shape();
  gable.moveTo(-.5,0);gable.lineTo(.5,0);gable.lineTo(0,1);gable.closePath();
  geo.gable=new T.ExtrudeGeometry(gable,{depth:1,bevelEnabled:false});
  const materials=[];
  const mat=(color,opts={})=>{
    const value=new T.MeshStandardMaterial({color,roughness:.84,...opts});
    materials.push(value);return value;
  };
  const stone=coastSurfaceTexture('stone');stone.repeat.set(12,12);
  const woodTexture=coastSurfaceTexture('wood');woodTexture.repeat.set(3,3);
  const m={
    plaza:mat(0x9b9b8b,{map:stone,bumpMap:stone,bumpScale:.03}), grout:mat(0x97968f),
    cream:mat(0xffe2b6), pale:mat(0xd5d4c6), trim:mat(0xddd5c6),
    blue:mat(0x326282), warm:mat(0xc19070), red:mat(0xbd7760), sage:mat(0x849686),
    wood:mat(0x987454,{map:woodTexture}), steel:mat(0x515b5b,{metalness:.46,roughness:.34}),
    chrome:mat(0xa7a8a2,{metalness:.41,roughness:.26}), rail:mat(0x4e4c4c,{metalness:.46,roughness:.38}),
    dark:mat(0x253438), train:mat(0x536b60,{roughness:.41,metalness:.14}),
    window:mat(0x254454,{roughness:.23,metalness:.13}),
    lit:mat(0xe0cfa6,{emissive:0xe8b45e,emissiveIntensity:.34,roughness:.34}),
    lamp:mat(0xffe3a7,{emissive:0xfbbd6a,emissiveIntensity:.7}),
    water:mat(0x5e8c9b,{roughness:.24,metalness:.25}),
    roof:mat(0x6d6358,{map:woodTexture,roughness:.66}), roofWarm:mat(0x805e4f,{map:woodTexture}),
    roofCool:mat(0x587078,{map:woodTexture,roughness:.64}),
    hill:mat(0x749487), tree:mat(0x488070), amane:mat(0x9e7156),
    cliff:mat(0xa89ea0,{flatShading:true}), drop:mat(0xb4e6ff,{roughness:.19,metalness:.1}),
  };
  const mesh=(parent,g,material,x,y,z,sx,sy,sz)=>{
    const o=new T.Mesh(g,material);o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o;
  };
  const box=(parent,material,x,y,z,w,h,d)=>mesh(parent,geo.box,material,x,y,z,w,h,d);
  const ball=(parent,material,x,y,z,w,h,d)=>mesh(parent,geo.ball,material,x,y,z,w,h,d);
  const cylinder=(parent,material,x,y,z,w,h)=>mesh(parent,geo.cylinder,material,x,y,z,w,h,w);
  const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;};
  function beam(parent,material,a,b,width) {
    const start=new T.Vector3(...a),end=new T.Vector3(...b),mid=start.clone().lerp(end,.5);
    const bar=box(parent,material,...mid.toArray(),width,start.distanceTo(end),width);
    bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
    return bar;
  }
  const skyInk=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{light:{value:0},earth:{value:1},mars:{value:0}},
    vertexShader:'varying vec3 ray; void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      uniform float light,earth,mars; varying vec3 ray;
      float hash(vec2 p){return fract(sin(dot(p,vec2(128.3,51.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        vec3 r=normalize(ray);
        float up=smoothstep(-.10,.72,r.y);
        float cloud=noise(r.xz*5./(max(.13,r.y+.42))) *.63+noise(r.xz*17./(max(.13,r.y+.37)))*.37;
        vec3 grey=mix(vec3(.67,.74,.76),vec3(.23,.33,.39),up);
        vec3 bright=mix(vec3(.95,.81,.63),vec3(.30,.58,.78),up);
        vec3 sky=mix(grey,bright,light);
        float clearing=pow(max(0.,dot(r,normalize(vec3(-.56,.28,-.62)))),16.);
        sky+=vec3(.25,.16,.06)*light*clearing;
        sky=mix(sky,vec3(.84,.85,.82),smoothstep(.45,.83,cloud)*(.38+.30*light));
        sky=mix(sky,vec3(.5,.32,.26)+vec3(.26,.24,.19)*(1.-up),mars*.82);
        sky=mix(sky,vec3(.52,.66,.81)+vec3(.21,.21,.17)*(1.-up),(1.-earth-mars)*.76);
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  });
  const sky=new T.Mesh(new T.SphereGeometry(200,28,16),skyInk);sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);
  function house(parent,x,z,w,h,d,wall,{blueDoor=false,detail=true,roofInk=m.roof,interior=false}={}) {
    const g=group(parent,x,0,z);
    const clearWidth=blueDoor&&interior?2.74:1.38,clearHeight=blueDoor&&interior?2.64:2.24;
    const left=-.65-clearWidth*.5,right=-.65+clearWidth*.5;
    if(interior){
      // The open doorway and its trim have the same clear span.
      box(g,wall,(-w*.5+left)*.5,h*.5,d*.5,left+w*.5,h,.24);
      box(g,wall,(right+w*.5)*.5,h*.5,d*.5,w*.5-right,h,.24);
      box(g,wall,(left+right)*.5,(h+clearHeight)*.5,d*.5,right-left,h-clearHeight,.24);
      box(g,wall,0,h*.5,-d*.5,w,h,.24);
      for(const side of [-1,1])box(g,wall,side*w*.5,h*.5,0,.24,h,d);
      box(g,m.wood,0,.08,0,w,.16,d);
    }else{
      box(g,wall,0,h*.5,0,w,h,d);
      box(g,m.grout,0,.25,0,w+.18,.5,d+.2);
    }
    const ridge=h+w*.23;
    mesh(g,geo.gable,wall,0,h,-d*.5,w,ridge-h,d);
    beam(g,roofInk,[-w*.575,h-.31,d*.5+.42],[0,ridge+.07,d*.5+.42],.16);
    beam(g,roofInk,[w*.575,h-.31,d*.5+.42],[0,ridge+.07,d*.5+.42],.16);
    for(const side of [-1,1]){
      const roof=box(g,roofInk,side*w*.282,ridge+.12-w*.132,0,w*.628,.18,d+.86);
      roof.rotation.z=side*-.433;
      box(g,m.trim,side*w*.558,h-.17,0,.12,.115,d+.85);
    }
    box(g,m.wood,w*.26,ridge-.19,-d*.18,.55,1.08,.68);
    box(g,roofInk,w*.26,ridge+.37,-d*.18,.64,.12,.76);
    if(detail){
      for(let y=1.25;y<h-.4;y+=1.08){
        if(interior&&y<clearHeight){
          box(g,m.trim,(-w*.5+left)*.5,y,d*.5,left+w*.5,.038,.055);
          box(g,m.trim,(w*.5+right)*.5,y,d*.5,w*.5-right,.038,.055);
        }else box(g,m.trim,0,y,d*.5,w+.04,.038,.055);
      }
      for(const side of [-1,1]){
        // Build on the outside face of the wall, with separate jambs and a seated pane.
        const wx=interior ? (side<0 ? (-w*.5+left)*.5 : (right+w*.5)*.5) : w*side*.28;
        const wz=d*.5+(interior?.12:0), wy=h*.68;
        const ww=Math.min(1.03,interior?(side<0?left+w*.5:w*.5-right)-.18:1.03);
        box(g,m.window,wx,wy,wz+.036,ww,1.39,.066);
        box(g,m.lit,wx,wy,wz+.081,ww-.15,1.21,.018);
        for(const sign of [-1,1]){
          box(g,m.wood,wx+sign*(ww-.075)*.5,wy,wz+.091,.075,1.39,.09);
          box(g,m.wood,wx,wy+sign*.65,wz+.091,ww-.15,.09,.09);
        }
        box(g,m.wood,wx,wy,wz+.112,.043,1.20,.052);
        for(const sign of [-1,1])box(g,m.wood,wx+sign*(ww-.11)*.25,wy,wz+.112,(ww-.20)*.5,.045,.052);
      }
    }
    const opening=group(g,-.65,0,d*.5+.08);
    if(!interior){
      box(opening,m.dark,0,1.12,0,1.38,2.24,.13);
      box(opening,m.lit,0,1.1,.08,1.2,2.1,.075);
    }
    const half=clearWidth*.5;
    const door=group(opening,-half+.06,0,.19);
    box(door,blueDoor?m.blue:m.wood,half-.07,clearHeight*.5-.01,0,clearWidth-.16,clearHeight-.09,.1);
    box(door,m.trim,half-.06,clearHeight*.70,.06,clearWidth*.52,.56,.045);
    ball(door,m.chrome,clearWidth-.33,1.1,.09,.058,.058,.058);
    box(g,m.grout,-.65,.09,d*.5+.49,clearWidth+.34,.18,.98);
    return {group:g,door};
  }
  function vessel(parent,x,y,z) {
    const g=group(parent,x,y,z);
    cylinder(g,m.pale,0,.40,0,.37,.78);
    cylinder(g,m.chrome,0,.81,0,.41,.092);
    cylinder(g,m.steel,0,.883,0,.12,.077);
    beam(g,m.steel,[-.29,.83,0],[-.22,1.06,0],.046);
    beam(g,m.steel,[-.22,1.06,0],[.22,1.06,0],.046);
    beam(g,m.steel,[.22,1.06,0],[.29,.83,0],.046);
    return g;
  }
  function emptyWaterVessel(parent,x,z) {
    const can=group(parent,x,0,z);
    geo.emptyWaterCan??=new T.LatheGeometry([[0,0],[.32,0],[.36,.08],[.41,.77],[.40,.79],[.37,.79],[.33,.08],[0,.08]]
      .map(([r,y])=>new T.Vector2(r,y)),24);
    mesh(can,geo.emptyWaterCan,m.steel,0,0,0,1,1,1);
    beam(can,m.steel,[-.30,.78,0],[-.18,1.04,0],.035);
    beam(can,m.steel,[-.18,1.04,0],[.18,1.04,0],.035);
    beam(can,m.steel,[.18,1.04,0],[.30,.78,0],.035);
    return can;
  }
  const gripUp=new T.Vector3(0,1,0),gripSpan=new T.Vector3();
  function poseHandle(bars,start,left,right,end){
    const line=[start,left,right,end];
    bars.forEach((bar,i)=>{
      const a=line[i],b=line[i+1];
      gripSpan.copy(b).sub(a);
      bar.position.copy(a).lerp(b,.5);
      bar.scale.y=gripSpan.length();
      if(bar.scale.y>1e-6)bar.quaternion.setFromUnitVectors(gripUp,gripSpan.normalize());
    });
  }
  const {actor,pose,dispose:disposeCast}=createRainStoryCast();

  box(town,m.plaza,0,-.15,-2,89,.30,74);
  for(let x=-24;x<=24;x+=2.4)box(town,m.grout,x,.005,3,.034,.014,21);
  for(let z=-6;z<13;z+=1.9)box(town,m.grout,0,.006,z,48,.014,.034);
  box(town,m.grout,0,.079,-4.55,61,.13,1.4);
  box(town,m.cream,0,.151,-4.87,57,.037,.13);
  for(const z of [-11.9,-8.6])box(town,m.rail,0,.075,z,118,.145,.13);
  for(let x=-48;x<49;x+=1.9)box(town,m.wood,x,.009,-10.25,.225,.12,4.15);
  const shed=group(town,11.1,0,2.0);
  box(shed,m.pale,0,2.34,-1.32,8.3,4.67,.32);
  box(shed,m.wood,0,4.72,-.14,8.9,.25,4.9);
  box(shed,m.trim,0,4.53,2.26,8.85,.28,.19);
  for(const x of [-4.02,3.98])box(shed,m.wood,x,2.28,1.95,.21,4.55,.24);
  for(const x of [-2.7,.1,2.8]){
    box(shed,m.dark,x,3.1,-1.13,2.0,1.86,.16);
    box(shed,m.lit,x,3.1,-1.02,1.76,1.64,.05);
    box(shed,m.trim,x,3.1,-.98,.07,1.72,.08);
  }
  box(shed,m.wood,2.4,.57,.18,2.55,.13,.58);
  box(shed,m.steel,2.4,.31,.18,2.15,.62,.36);
  const blueDoor=house(town,-21,5,7,5,5.5,m.sage,{blueDoor:true,interior:prologue});
  const neighborDoors=[
    house(town,-17,-15,7.1,5.3,6.4,m.cream).door,
    house(town,19,-16,7.4,5.8,6.4,m.warm).door,
  ];
  for(let i=0;i<24;i++){
    const x=(i%8-3.5)*13+sample(i+81)*5,z=-25-Math.floor(i/8)*15-sample(i+5)*7;
    house(town,x,z,6+sample(i+11)*4,3.8+sample(i)*6,5+sample(i+31)*3,[m.pale,m.cream,m.warm,m.sage][i%4],
      {detail:!prologue&&!waterQueue&&i<16,roofInk:[m.roofWarm,m.roof,m.roofCool][(i*7+Math.floor(i/3))%3]});
  }
  const seaInk=new T.ShaderMaterial({
    uniforms:{uTime:{value:0},light:{value:0}},
    vertexShader:`varying vec3 point; void main(){point=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);}`,
    fragmentShader:`
      varying vec3 point;
      uniform float uTime, light;
      void main(){
        float ripples=sin(point.z*2.13+sin(point.x*.41)+uTime*.65)*sin(point.x*.27+point.z*.72);
        float shore=1.-smoothstep(0.,9.,abs(point.z+75.+sin(point.x*.051)*3.));
        float spark=pow(.5+.5*ripples,16.)*light;
        vec3 sea=mix(vec3(.113,.218,.276),vec3(.42,.53,.49),light*.65);
        vec3 horizon=mix(vec3(.56,.65,.67),vec3(.86,.77,.62),light);
        vec3 rgb=mix(sea+vec3(.50,.35,.20)*spark*.48+shore*.13,horizon,smoothstep(60.,204.,-point.z));
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`,
  });
  const sea=new T.Mesh(new T.PlaneGeometry(620,190),seaInk);
  sea.rotation.x=-Math.PI/2;sea.position.set(0,-.65,-164);town.add(sea);
  for(let i=0;i<12;i++){
    ball(town,m.hill,(i-5.5)*21,-.35,-79+sample(i+150)*11,14,1.7+sample(i+29)*7,11);
    const x=(i-5.5)*7;
    if(Math.abs(x)>6){
      cylinder(town,m.wood,x,1.06,-17,.105,2.12);
      ball(town,m.tree,x,2.45,-17,.88,1.36,.88);
    }
  }
  function addWaterCistern() {
    const cistern=group(town,-6.2,0,3.8);
    cylinder(cistern,m.grout,0,.49,0,.9,.98);
    const rim=mesh(cistern,geo.ring,m.chrome,0,.99,0,.91,.91,1);
    rim.rotation.x=-Math.PI/2;
    cylinder(cistern,m.steel,0,1.02,0,.88,.07);
    box(cistern,m.wood,0,.62,.92,1.46,.36,.075);
  }
  if(prologue||waterQueue){
    addWaterCistern();
    const washHouse=house(town,-6.1,-2.7,5.2,4.1,4.8,m.cream,{roofInk:m.roofWarm,interior:true});
    washHouse.door.rotation.y=-1.63;

    const notice=group(town,-6.23,1.43,4.78);
    notice.name='給水所のひっくり返る札';
    for(const x of [-.74,.74])box(notice,m.wood,x,-.69,0,.09,1.48,.12);
    const axle=group(notice);
    for(const side of [-1,1]){
      const hinge=cylinder(notice,m.steel,side*.72,0,0,.047,.13);
      hinge.rotation.z=Math.PI/2;
    }
    box(axle,m.wood,0,0,0,1.40,.54,.062);
    const cardGeometry=new T.PlaneGeometry(1.31,.45),signTextures=[];
    const notices=waterQueue?['給水中','本日終了']:['給水中','次は夕方'];
    for(const [index,text] of notices.entries()){
      const canvas=document.createElement('canvas');
      canvas.width=512;canvas.height=176;
      const ink=canvas.getContext('2d');
      ink.fillStyle=index?'#f5dfb5':'#e6e9cf';ink.fillRect(0,0,512,176);
      ink.strokeStyle='#776049';ink.lineWidth=6;ink.strokeRect(13,13,486,150);
      ink.textAlign='center';ink.textBaseline='middle';ink.font='bold 77px sans-serif';
      ink.fillStyle='#322916';ink.fillText(text,256,91,430);
      const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;signTextures.push(texture);
      const label=new T.Mesh(cardGeometry,new T.MeshBasicMaterial({map:texture,toneMapped:false}));
      label.position.z=index?-.036:.036;
      if(index)label.rotation.set(0,Math.PI,Math.PI);
      axle.add(label);
    }

    function disposeStreet(){
      disposeCast();
      for(const child of axle.children)if(child.geometry===cardGeometry)child.material.dispose();
      for(const texture of signTextures)texture.dispose();
      cardGeometry.dispose();
      Object.values(geo).forEach(geometry=>geometry.dispose());
      materials.forEach(material=>material.dispose());
      sky.geometry.dispose();skyInk.dispose();
      sea.geometry.dispose();seaInk.dispose();
      stone.dispose();woodTexture.dispose();
    }

    if(waterQueue){
      const child=actor(town,'star-hero-young-seed-sky-walk-cute-comet',1.37);
      const friend=actor(town,'star-hero-young-seed-city-walk-cute-forest',1.40);
      const hero=actor(town,WHITE_MICHI_ROAD_SABER_REN_ID,2.65);
      child.base.name='青い戸の子';friend.base.name='小石を弾く友達';
      const facing=(x,z,tx,tz)=>Math.atan2(tx-x,tz-z);
      function compose(renderer,eye,look,t){
        camera.aspect=renderer.domElement.width/Math.max(1,renderer.domElement.height);
        camera.fov=camera.aspect<1?50:38;
        camera.position.fromArray(eye);
        const target=new T.Vector3().fromArray(look);
        if(camera.aspect<1.5)camera.position.lerp(target,1-1.5/camera.aspect);
        camera.lookAt(target);camera.updateProjectionMatrix();
        sky.position.copy(camera.position);seaInk.uniforms.uTime.value=t;
        renderer.render(scene,camera);
      }
      skyInk.uniforms.light.value=.61;seaInk.uniforms.light.value=.61;
      const pebble=ball(town,m.warm,0,0,0,.13,.052,.11);
      pebble.name='遊びに残した平たい小石';
      if(letter){
        const father=actor(town,'star-hero-young-seed-sky-walk-cool-b-forest',2.33);
        const signed=group(town,-6.22,1.61,4.97);
        const paper=new T.PlaneGeometry(1.74,1.12);
        const page=(lines)=>{
          const canvas=document.createElement('canvas');canvas.width=800;canvas.height=512;
          const ink=canvas.getContext('2d');ink.fillStyle='#f3e6c9';ink.fillRect(0,0,800,512);
          ink.fillStyle='#382d24';ink.font='bold 49px serif';
          lines.forEach((line,i)=>ink.fillText(line,50,89+i*93,705));
          const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
          signTextures.push(texture);return texture;
        };
        const writing=page(['街のみなさんへ','雨を海へそらしたのは僕です。','水を二箱、両親の家へ送りました。','バルティア']);
        const report=page(['水の便り','集落の貯水槽　　まだ','山道の奥の家　　まだ','空駅からの知らせを待っています']);
        const ink=mat(0xffffff,{map:writing});const note=new T.Mesh(paper,ink);signed.add(note);
        box(signed,m.wood,0,0,-.04,1.85,1.22,.07);
        pebble.visible=false;
        return {dispose(){paper.dispose();disposeStreet();},render(renderer,t){
          const later=t>=17.65;
          ink.map=later?report:writing;
          const approach=ease(0,2.8,t),reread=ease(18,21.75,t);
          const x=later?mix(-2.0,-5.03,reread):mix(-3.13,-5.03,approach),z=later?mix(9.15,6.08,reread):mix(8.15,6.08,approach);
          const glance=ease(5.9,7.2,t)-ease(9.2,10.7,t);
          pose(father,x,z,facing(x,z,-6.22,4.97)+.67*glance,{walk:later?storyWalk(reread,-3.03,-3.07):storyWalk(approach,-1.90,-2.07),pitch:.12*ease(19.7,21.7,t)});
          pose(child,-4.1,7.92,facing(-4.1,7.92,x,z));pose(friend,-2.60,7.15,-2.1);pose(hero,-7.48,6.92,1.75);
          child.base.visible=friend.base.visible=hero.base.visible=!later;
          if(t>2.8&&t<6.2||t>20.8)compose(renderer,[-6.18,1.79,7.53],[-6.22,1.61,4.97],t);
          else compose(renderer,[-10.40,3.02,12.60],[-5.5,1.31,6.48],t);
          const line=t>=6.65&&t<8.95?'父「あの日だったのか」':
            t>=9.4&&t<12?'セハルネ「水を運んだのは私です」':
            t>=12.35&&t<17.1?'父「できなかった日も、そのまま書いてくれよ」':'';
          return {line,curtain:Math.max(1-ease(0,.4,t),ease(17.15,17.65,t)-ease(17.65,18.25,t),ease(23.8,24.6,t)),finished:t>=24.6};
        }};
      }
      if(message){
        // The familiar courtyard now seen from the house, on the way back to the station.
        pebble.position.set(-21.50,.057,9.0);
        return {dispose:disposeStreet,render(renderer,t){
          const approach=ease(0,3.3,t),leave=ease(10.9,14.2,t);
          const x=mix(-15.5,-18.5,approach)+2.5*leave,z=mix(11.8,9.6,approach)+1.8*leave;
          const glance=ease(1.2,2.8,t),nod=ease(8.7,9.05,t)-ease(9.05,9.55,t);
          pose(hero,x,z,facing(x,z,-21.1,8.7),{pitch:.16*nod,walk:storyWalk(approach,-3,-2.2)??storyWalk(leave,2.5,1.8)});
          pose(child,-20.6,8.2,mix(-.65,facing(-20.6,8.2,x,z),glance),{pitch:.16*(1-glance)});
          pose(friend,-22.5,8.9,mix(1.5,facing(-22.5,8.9,x,z),glance),{reach:.26*(ease(5.6,6.3,t)-ease(7.8,8.4,t))});
          compose(renderer,[-20.7,3.15,16.4],[-20.35,1.12,9.1],t);
          const line=t>=2.3&&t<5.6?'子「空駅、行くの？　帰りはバルティアも一緒がいい」':
            t>=5.85&&t<8.4?'友達「ここで待ってるって、言っといて」':
            t>=8.75&&t<10.65?'セハルネ「うん。伝える」':'';
          return {line,curtain:1-ease(0,.45,t)+ease(13.6,14.4,t),finished:t>=14.4};
        }};
      }
      const baltia=actor(town,'star-hero-young-seed-walk-walk-cool-a-comet',2.46);
      if(baltia.model.userData.soraDama)baltia.model.userData.soraDama.visible=false;
      const attendant=actor(town,'star-hero-young-seed-leaf-walk-cute-crown',1.45);
      const resident=actor(town,RAIN_WATER_ORIGIN_RESIDENT_ID,1.93);
      const can=emptyWaterVessel(town,-1.95,7.65);
      const otherCan=emptyWaterVessel(town,-4.78,6.0);
      const bx=-3.74,bz=8.85,yaw=-2.94;
      const flickPose={pitch:.18,crouch:.17,reach:.24};
      const palmWorld=new T.Vector3(),palmBounds=new T.Box3();
      function shooter(x,z,angle,amount,walk=null){
        pose(baltia,x,z,angle,{pitch:flickPose.pitch*amount,crouch:flickPose.crouch*amount,reach:flickPose.reach*amount,walk,faceTravel:0});
        const palm=baltia.hands[0].part;
        palm.position.y-=3.2*amount;keepStoryPalmClose(baltia.model,palm);
        return palm;
      }
      const striker=shooter(bx,bz,yaw,1);
      striker.getWorldPosition(palmWorld);palmBounds.setFromObject(striker,true);
      const startX=palmBounds.max.x+.125, stoneY=palmWorld.y,stoneZ=palmWorld.z;
      const top=stoneY-.052,slide=1.10,endX=startX+slide,backZ=stoneZ-.39;
      const board=group(town);board.name='小石遊びの石台';
      const left=startX-.13,right=endX+.14,far=stoneZ-.70,near=stoneZ+.18;
      box(board,m.grout,(left+right)/2,top/2,(far+near)/2,right-left,top,near-far);
      const cup=emptyWaterVessel(town,endX-.03,backZ);
      cup.position.y=top;cup.scale.setScalar(.33);
      const otherPalm=friend.hands[0].part;
      const returnYaw=.06;
      function returnPose(x,z,amount){
        pose(friend,x,z,returnYaw,{pitch:.12*amount,reach:.23*amount});
        otherPalm.getWorldPosition(palmWorld);palmWorld.y=stoneY;
        otherPalm.position.lerp(friend.model.worldToLocal(palmWorld),amount);
        keepStoryPalmClose(friend.model,otherPalm);
      }
      returnPose(0,0,1);palmBounds.setFromObject(otherPalm,true);otherPalm.getWorldPosition(palmWorld);
      const fx=endX+.128-palmBounds.min.x,fz=stoneZ-.11-palmWorld.z;
      function render(renderer,t){
        const first=ease(2.25,2.58,t),reset=ease(12.65,13.40,t),second=ease(22.58,22.97,t);
        const draw=ease(1.58,1.93,t)-ease(1.94,2.25,t)+ease(21.88,22.20,t)-ease(22.21,22.58,t);
        const stepOut=ease(8.4,10.7,t),back=ease(16.4,19.9,t);
        const shift=stepOut-back,x=bx-1.75*shift-.155*draw,z=bz+1.42*shift;
        const prepare=1-ease(2.66,4.05,t)+ease(20.2,22.0,t);
        shooter(x,z,mix(yaw,-2.66,shift),prepare,storyWalk(stepOut,-1.75,1.42)??storyWalk(back,1.75,-1.42));
        const strike=ease(2.25,2.58,t)-ease(2.58,2.90,t);
        pebble.position.set(startX+slide*first*(1-reset)+.34*second,stoneY,stoneZ-.11*first*(1-reset)-.10*strike-.07*second);
        cup.rotation.z=.036*(ease(2.56,2.68,t)-ease(2.68,2.95,t));
        const approach=ease(11.84,12.65,t),retreat=ease(12.70,13.65,t);
        const close=approach-retreat;
        returnPose(fx+.46*(1-close),fz,close);
        const childX=startX-.45,childZ=far-1.25;
        const waiting=ease(9.1,12,t)-ease(19.4,21,t);
        pose(child,childX,childZ,facing(childX,childZ,x,z),{pitch:.15*(1-waiting)});
        pose(hero,1.9,9.15,facing(1.9,9.15,x,z),{pitch:.065});
        pose(attendant,-7.3,5.1,1.48,{reach:.3*(ease(10.1,11.2,t)-ease(12.1,12.8,t))});
        axle.rotation.x=Math.PI*ease(10.9,12.1,t);
        const collect=ease(8.3,10.2,t),depart=ease(13.2,16.5,t);
        const rx=-4.48-.86*collect-3.3*depart,rz=6.94-.78*collect+.8*depart;
        pose(resident,rx,rz,-1.5,{walk:storyWalk(collect,-.86,-.78)??storyWalk(depart,-3.3,.8)});
        otherCan.position.set(rx-.3,.21*(1-ease(10,10.5,t)+ease(12.8,13.3,t)),rz-1);
        const holding=ease(8.2,9.0,t)-ease(19.6,20.35,t);
        const carry=baltia.hands[1].part.getWorldPosition(palmWorld);
        can.position.set(mix(bx-1.57,carry.x,holding),Math.max(0,(carry.y-1.08)*holding),mix(bz+.50,carry.z,holding));
        if(t<2.86||t>=21.8)compose(renderer,[startX+.95,top+2.02,near+2.33],[startX+.31,top+.19,stoneZ-.12],t);
        else if(t<8.4||t>=12.18&&t<14.08)compose(renderer,[startX+.38,2.76,near+3.90],[startX+.39,1.05,stoneZ-.14],t);
        else compose(renderer,[-3.12,3.72,15.4],[-3.55,1.17,7.36],t);
        const line=t>=3.05&&t<4.75?'友達「次、ちょっと弱く」':t>=4.9&&t<6.6?'バルティア「それ、前にも聞いた」':
          t>=6.7&&t<8.4?'子「前も強かったもん」':t>=16.4&&t<19.6?'子「今の、やり直す？」':'';
        return {tap:t>=2.58,line,curtain:1-ease(0,.42,t)+ease(24.6,25.4,t),finished:t>=25.4};
      }
      return {render,dispose:disposeStreet};
    }
    const child=actor(town,'star-hero-young-seed-sky-walk-cute-comet',1.37);
    const parent=actor(town,'star-hero-young-seed-sky-walk-cool-b-forest',2.33);
    const hero=actor(town,WHITE_MICHI_ROAD_SABER_REN_ID,2.65);
    const jug=vessel(town,-11.3,0,11.96);jug.name='青い戸まで運ぶ水のバケツ';
    const lid=jug.children[1];
    const shopkeeper=actor(town,'star-hero-young-seed-leaf-walk-cute-crown',1.30);
    const washer=actor(town,'star-hero-young-seed-leaf-sky-cool-b-forest',1.70);
    const shopBucket=group(town,-6.40,0,.88);
    shopBucket.name='店先の桶';
    cylinder(shopBucket,m.wood,0,.21,0,.48,.43);
    cylinder(shopBucket,m.steel,0,.415,0,.49,.055);
    cylinder(shopBucket,m.dark,0,.446,0,.408,.028);
    const grip=mesh(shopBucket,new T.TorusGeometry(.22,.022,8,20,Math.PI),m.steel,0,.445,0,1,1,1);
    grip.name='桶の取っ手';
    const shopHandle=Array.from({length:3},()=>box(shopBucket,m.steel,0,0,0,.034,1,.034));
    const washX=-10, washZ=.55;
    box(town,m.pale,washX,.57,washZ,1.65,.16,1.20);
    box(town,m.wood,washX,.26,washZ,1.32,.52,.92);
    const bowl=group(town,washX,.65,washZ);
    bowl.name='洗い桶';
    cylinder(bowl,m.steel,0,.085,0,.60,.17);
    cylinder(bowl,m.water,0,.177,0,.55,.018);
    const bowlRim=mesh(bowl,geo.ring,m.chrome,0,.182,0,.57,.57,1);bowlRim.rotation.x=-Math.PI/2;
    const clothGeometry=new T.PlaneGeometry(1,1,12,5);
    const cloth=new T.Mesh(clothGeometry,mat(0xe3d9a9,{side:T.DoubleSide}));
    cloth.name='洗い場の布';cloth.frustumCulled=false;town.add(cloth);
    const drops=Array.from({length:5},()=>ball(bowl,m.drop,0,0,0,.018,.043,.018));
    const leftHand=new T.Vector3(),rightHand=new T.Vector3();
    const contactPoint=new T.Vector3(),handTarget=new T.Vector3(),palmWorld=new T.Vector3();
    function reachTo(actor,hand,point,weight){
      hand.part.position.lerp(actor.model.worldToLocal(handTarget.copy(point)),weight);
      keepStoryPalmClose(actor.model,hand.part);
    }
    const openingBeats=[
      {end:3.05,from:[-4.55,2.28,8.36],to:[-5.09,2.10,8.07],focus:[-6.24,1.36,4.73]},
      {end:6.25,from:[-3.59,2.50,3.69],to:[-3.50,2.36,3.42],focus:[-6.63,1.15,.09]},
      {end:9.55,from:[-12.30,2.45,-.63],to:[-12.13,2.36,-.53],focus:[-9.99,1.04,1.02]},
    ];
    const openingLength=openingBeats.at(-1).end,originalOpening=3.8;
    function prepareOpening(time){
      axle.rotation.x=-Math.PI*ease(.72,1.55,time);
      const walk=ease(4.18,5.49,time),lift=ease(3.44,3.98,time),setDown=ease(5.42,5.88,time);
      const holding=ease(3.05,3.44,time)*(1-ease(5.88,6.14,time));
      const shopZ=mix(1.59,-1.48,walk);
      pose(shopkeeper,-6.75,shopZ,Math.PI,{
        y:.18*ease(4.24,4.54,time)-.02*ease(4.73,4.96,time),
        crouch:.075*(ease(3.05,3.42,time)*(1-ease(3.74,4.09,time))+ease(5.40,5.64,time)*(1-ease(5.89,6.19,time))),
        walk:storyWalk(walk,0,-3.07)
      });
      shopBucket.position.set(-6.40,.16*ease(3.98,4.62,time)+.17*lift*(1-setDown),shopZ-1.23);
      grip.rotation.x=.68*holding;
      grip.localToWorld(contactPoint.set(0,.22,0));
      reachTo(shopkeeper,shopkeeper.hands[0],contactPoint,holding);
      grip.visible=holding<=.01;
      shopHandle.forEach(bar=>bar.visible=!grip.visible);
      if(!grip.visible){
        shopBucket.worldToLocal(shopkeeper.hands[0].part.getWorldPosition(palmWorld));
        poseHandle(shopHandle,new T.Vector3(-.22,.44,0),new T.Vector3(-.1,.64,0).lerp(palmWorld,holding),
          new T.Vector3(.1,.64,0).lerp(palmWorld,holding*.79),new T.Vector3(.22,.44,0));
      }
      washHouse.door.rotation.y=mix(-1.63,-.14,ease(5.95,6.24,time));

      const wet=ease(6.28,6.85,time)*(1-ease(6.96,7.48,time));
      const twist=ease(7.50,8.07,time)*(1-ease(8.88,9.37,time));
      const holdingCloth=1-ease(9.05,9.49,time);
      const pinch=.40-.11*twist, handHeight=1.015-.042*wet+.045*twist;
      leftHand.set(washX-pinch,handHeight+.045*twist,washZ+.40-.11*twist);
      rightHand.set(washX+pinch,handHeight-.045*twist,washZ+.40+.11*twist);
      pose(washer,washX,2.03,Math.PI,{crouch:.10*wet,pitch:.09*wet,reach:.30});
      reachTo(washer,washer.hands[1],leftHand,holdingCloth);
      reachTo(washer,washer.hands[0],rightHand,holdingCloth);
      washer.hands[1].part.getWorldPosition(leftHand);
      washer.hands[0].part.getWorldPosition(rightHand);
      const clothPositions=clothGeometry.attributes.position;
      const clothUV=clothGeometry.attributes.uv;
      for(let i=0;i<clothPositions.count;i++){
        const u=clothUV.getX(i),v=clothUV.getY(i),span=Math.sin(Math.PI*u);
        clothPositions.setXYZ(i,
          mix(washX+(u-.5)*.79,mix(leftHand.x,rightHand.x,u),holdingCloth),
          mix(.84+span*.012,mix(leftHand.y,rightHand.y,u)-v*(.035+span*(.04+.10*wet+.09*twist)),holdingCloth),
          mix(washZ+.21-v*.52,mix(leftHand.z,rightHand.z,u)-v*(.41-.19*twist),holdingCloth));
      }
      clothPositions.needsUpdate=true;clothGeometry.computeVertexNormals();
      for(const [index,drop] of drops.entries()){
        const age=(time-7.91-index*.11)*2.35;
        drop.visible=age>=0&&age<1;
        if(drop.visible)drop.position.set((index-2)*.058,mix(.34,.19,age*age),.23+(index%2)*.055);
      }
    }
    skyInk.uniforms.light.value=.64;
    seaInk.uniforms.light.value=.64;
    sun.position.set(-22,27,18);
    const dialogue=[
      [4.0,7.1,'ここまでは、持てたんだけど'],
      [7.5,9.8,'おうちはどこ？'],
      [10.2,14.6,'あの青い戸の所。お父さんが台所で待ってる'],
      [21.54,25.61,'あ、お父さん！持って帰れたけど途中で持ってもらった'],
      [25.9,29.55,'おかえり、あとはお父さんが持つよ。ほら、入ろう'],
      [30.57,34.02,'ありがとう、セハルネ。お茶、飲んでって'],
      [36.75,38.65,'父「なんで外なの」'],
      [39.10,43.10,'子「ここがいちばんいい音する。雨の日にまた来て」'],
    ];
    const shots=[
      {end:10.2,from:[-10.2,2.67,16.9],to:[-10.5,2.43,16.5],focus:[-10.85,1.1,11.03]},
      {end:16,from:[-11.45,2.60,16.1],to:[-12.6,2.45,15.8],focus:[-11.10,1.08,10.95]},
      {end:21.34,fov:43,from:[-12.5,2.5,15.1],to:[-19.3,2.8,14.8],focus:[-17.75,1.2,9.35],startFocus:[-13.0,1.25,10.25]},
      {end:23.75,from:[-24.68,2.32,10.66],to:[-24.53,2.30,10.62],focus:[-20.31,.94,12.00]},
      {end:25.72,from:[-18.7,3.03,15.0],to:[-18.57,2.94,14.89],focus:[-20.5,1.25,9.4]},
      {end:29.54,from:[-24.26,2.97,13.40],to:[-24.02,2.80,13.02],focus:[-20.61,1.10,10.15]},
      {end:34.4,from:[-18.57,2.94,14.89],to:[-18.5,2.78,14.65],focus:[-20.5,1.25,9.4]},
      {end:44.65,from:[-20.78,2.43,16.7],to:[-20.58,2.37,16.4],focus:[-20.65,1.33,9.55]},
    ];
    const end=44.65, focus=new T.Vector3();
    const tea=group(town,-21.12,0,10.12);
    box(tea,m.wood,0,1.07,0,1.63,.12,.92);
    for(const x of [-.65,.65])for(const z of [-.33,.33])box(tea,m.wood,x,.51,z,.09,1.02,.09);
    for(const [x,z] of [[-.51,-.11],[.49,-.15],[.12,.24]]){
      cylinder(tea,m.cream,x,1.24,z,.12,.22);
      cylinder(tea,m.wood,x,1.351,z,.098,.008);
    }
    // The shade over this table is the same one the family returns to in chapter 18.
    box(tea,m.roofCool,.12,3,-1.12,7.35,.11,4.0).rotation.x=.045;
    for(const x of [-3.38,3.62])box(tea,m.wood,x,1.5,.75,.10,3,.10);
    const frontStepY=z=>.18*(1-ease(9.12,9.48,z))-.02*(1-ease(7.60,7.90,z));
    let openingPoseAt=-1;
    function render(renderer,seconds){
      const establishing=seconds<openingLength;
      const time=establishing?originalOpening:seconds-(openingLength-originalOpening);
      let start=establishing?0:originalOpening;
      const activeShots=establishing?openingBeats:shots;
      const shotTime=establishing?seconds:time;
      const shot=activeShots.find(shot=>{
        if(shotTime<shot.end)return true;
        start=shot.end;
        return false;
      })??activeShots.at(-1);
      const u=reducedMotion?0:ease(start,shot.end,shotTime);
      camera.position.set(...shot.from.map((value,i)=>mix(value,shot.to[i],u)));
      focus.set(...shot.focus.map((value,i)=>mix(shot.startFocus?.[i]??value,value,u)));
      camera.lookAt(focus);
      const {width,height}=renderer.domElement;
      camera.aspect=width/Math.max(1,height);
      camera.fov=shot.fov??38;
      camera.updateProjectionMatrix();
      sky.position.copy(camera.position);
      seaInk.uniforms.uTime.value=seconds;
      const openingTime=Math.min(seconds,openingLength);
      if(openingPoseAt!==openingTime){prepareOpening(openingTime);openingPoseAt=openingTime;}
      hero.base.visible=child.base.visible=!establishing;

      const approach=ease(4.0,7.5,time), lower=ease(6,8.4,time)*(1-ease(13,15.3,time));
      const route=ease(15.6,21,time),leave=ease(34.55,40.1,time);
      const nearHero=ease(24.63,26.52,time),stepBack=ease(28.82,29.92,time);
      const nearDad=ease(25.35,26.72,time),dadBack=ease(28.72,29.57,time);
      const facing=mix(mix(-1.49,-1.57,ease(14,15.5,time)),1.6,ease(34.17,34.78,time));
      const heroWalk=storyWalk(approach,-1.9,-.42)??storyWalk(route,-8.6,-1.01)
        ??storyWalk(nearHero,-.74,0)??storyWalk(stepBack,1.24,0)??storyWalk(leave,7.16,1.45);
      const heroX=mix(mix(-8.1,-10.0,approach),-18.6,route)-.74*nearHero +1.24*stepBack+leave*7.16;
      const heroZ=mix(mix(10.9,10.48,approach),9.47,route)+leave*1.45;
      pose(hero,heroX,heroZ,facing,{
        crouch:.09*lower,pitch:.13*lower,
        walk:heroWalk,faceTravel:stepBack>0&&stepBack<1?0:1,
      });
      const enter=ease(29.94,31.11,time),threshold=ease(31.11,32.0,time),inside=ease(32.0,33.76,time);
      const seesDad=ease(21.19,21.51,time),looksAtHero=ease(23.3,23.82,time)*(1-ease(25.4,25.86,time));
      const aroundBucket=.26*ease(29.88,30.27,time)*(1-ease(30.48,30.90,time));
      const childX=mix(-12.65,-20.12,route)-.22*enter-1.50*threshold+1.68*inside+aroundBucket;
      const childZ=mix(11.38,12.18,route)-2.74*enter-1.65*threshold-3.72*inside;
      let childDirection=mix(mix(1.8,-1.54,ease(14.5,15.9,time)),-2.29,seesDad);
      childDirection=mix(childDirection,1.97-2*Math.PI,looksAtHero);
      childDirection=mix(childDirection,-Math.PI,ease(29.29,30.01,time));
      const perk=seesDad*(1-ease(21.75,22.65,time));
      pose(child,childX,childZ,childDirection,{
        pitch:.12*(1-ease(6.7,8.6,time))-.12*perk,eyes:1+.09*perk,reach:.26*perk,
        walk:storyWalk(route,-7.47,.80)??storyWalk(enter,-.22,-2.74)??storyWalk(threshold,-1.50,-1.65)
          ??storyWalk(inside,1.68,-3.72),y:frontStepY(childZ),
      });
      blueDoor.door.rotation.y=-2.54*ease(20.51,21.86,time)*(1-ease(36.77,37.83,time));
      const doorStep=ease(20.84,22.08,time),aside=ease(22.08,22.91,time);
      const lineUp=ease(34.60,35.35,time),returnInside=ease(35.35,36.72,time);
      const makeRoom=ease(29.65,30.45,time),stayBack=ease(32.96,34.08,time);
      parent.base.visible=!establishing;
      const fatherX=-21.66-.96*aside+.74*(nearDad-dadBack)+.96*lineUp;
      const fatherZ=6.81+2.88*doorStep+.64*(makeRoom-stayBack)-3.04*returnInside;
      const fatherYaw=mix(mix(.30,1.64,ease(24.5,26.35,time)),Math.PI,ease(33.97,34.66,time));
      pose(parent,fatherX,fatherZ,fatherYaw,{
        walk:storyWalk(doorStep,0,2.88)??storyWalk(aside,-.96,0)??storyWalk(nearDad,.74,0)
          ??storyWalk(dadBack,-.74,0)??storyWalk(makeRoom,0,.64)??storyWalk(stayBack,0,-.64)
          ??storyWalk(lineUp,.96,0)??storyWalk(returnInside,0,-3.04),faceTravel:0,y:frontStepY(fatherZ),
      });
      // Keep the free palm inside the opening on both passes through the doorway.
      if(parent.hands[1]){
        const stepsOut=ease(20.91,21.09,time)*(1-ease(21.40,21.61,time));
        const stepsIn=ease(35.43,35.63,time)*(1-ease(36.02,36.36,time));
        const tuck=Math.max(stepsOut,stepsIn);
        if(tuck>0){
          const palm=parent.hands[1].part;
          palm.position.x*=1-.26*tuck;
          keepStoryPalmClose(parent.model,palm);
        }
      }
      const lift=ease(13.4,15.6,time),extend=ease(25.52,27.04,time);
      const accept=ease(28.51,29.64,time),release=ease(28.18,28.75,time);
      const nearSide=Math.sin(fatherYaw),inFront=Math.cos(fatherYaw);
      const inDoor=ease(33.98,34.82,time);
      const dadForward=mix(1.36,1.58,inDoor),dadSide=mix(1.02,.10,inDoor);
      const heldX=mix(heroX-.88,(heroX+fatherX)*.5,extend);
      const heldZ=mix(heroZ+1.39,(heroZ+fatherZ)*.5+1.28,extend);
      jug.position.set(
        mix(mix(-11.58,heldX,lift),fatherX+dadForward*nearSide-dadSide*inFront,accept),
        mix(lift*mix(.21,.25,extend),.21+frontStepY(fatherZ),accept),
        mix(mix(12.27,heldZ,lift),fatherZ+dadForward*inFront+dadSide*nearSide,accept),
      );
      jug.rotation.y=(fatherYaw-1.64)*accept;
      // The carrier keeps hold until the receiving palm is fully on the handle.
      const heroHand=hero.hands[1],fatherHand=parent.hands[0];
      const heroSupport=ease(12.88,13.49,time)*(1-release);
      const parentSupport=ease(26.32,27.47,time);
      if(heroHand){
        const grip=ease(12.88,13.49,time);
        jug.localToWorld(contactPoint.set(.195,1.18+.32*Math.sin(Math.PI*grip)+.57*Math.sin(Math.PI*release),0));
        reachTo(hero,heroHand,contactPoint,grip*(1-release));
        heroHand.part.position.y+=.27*Math.sin(Math.PI*release)/hero.base.scale.y;
        keepStoryPalmClose(hero.model,heroHand.part);
      }
      if(fatherHand){
        const grip=ease(26.32,27.47,time);
        jug.localToWorld(contactPoint.set(-.195,1.18+.46*Math.sin(Math.PI*grip),0));
        reachTo(parent,fatherHand,contactPoint,grip);
      }
      // Keep the bucket away from both bodies. Its bail rises toward the
      // attached palm, and both palms support it during the brief handoff.
      const right=new T.Vector3(.22,1.06,0),left=new T.Vector3(-.22,1.06,0);
      if(heroHand&&heroSupport>0)right.lerp(jug.worldToLocal(heroHand.part.getWorldPosition(palmWorld)),heroSupport);
      if(fatherHand&&parentSupport>0)left.lerp(jug.worldToLocal(fatherHand.part.getWorldPosition(palmWorld)),parentSupport);
      if(heroSupport>0&&parentSupport<1)left.lerp(right,heroSupport*(1-parentSupport)*.72);
      if(parentSupport>0&&heroSupport<1)right.lerp(left,parentSupport*(1-heroSupport)*.72);
      poseHandle(jug.children.slice(3,6),new T.Vector3(-.29,.83,0),left,right,new T.Vector3(.29,.83,0));
      jug.visible=!establishing;
      lid.position.x=.11*ease(13.7,14.4,time)*(1-ease(14.7,15.45,time));
      const teaTime=!establishing&&time>=34.4;
      tea.visible=teaTime;
      if(teaTime){
        jug.visible=false;
        pose(parent,-22.62,9.36,1.14,{pitch:.07});
        pose(child,-20.42,8.97,.44,{pitch:-.27*ease(38.79,40.24,time)});
        pose(hero,-19.74,10.23,-1.92,{pitch:.11*(1-ease(40.3,41.55,time))-.15*ease(40.3,41.55,time)});
      }
      renderer.render(scene,camera);
      const line=establishing?'':dialogue.find(([from,to])=>time>=from&&time<to)?.[2]??'';
      return {line,curtain:Math.max(1-ease(0,.62,seconds),ease(34.05,34.4,time)-ease(34.4,35.08,time),ease(43.65,end,time)),finished:time>=end};
    }
    return {render,dispose(){
      clothGeometry.dispose();grip.geometry.dispose();
      disposeStreet();
    }};
  }
  const train=group(town,0,0,-10.22);
  const bodyInk=stationWaiting?mat(0x0d63bd,{roughness:.35,metalness:.38}):m.train;
  const brimInk=stationWaiting?mat(0xf0b63b,{roughness:.29,metalness:.48}):m.trim;
  const sillInk=stationWaiting?mat(0x782272,{roughness:.46,metalness:.25}):m.trim;
  const windowInk=stationWaiting?mat(0x389bb1,{roughness:.22,metalness:.18}):m.window;
  const trainDoors=[];
  if(!reunion){
  box(train,m.rail,0,.58,0,35,.55,3.5);
  box(train,bodyInk,0,4,0,35,.48,3.6);
  box(train,sillInk,0,1.12,0,35,.45,3.6);
  box(train,bodyInk,0,2.42,-1.69,35,2.65,.15);
  box(train,m.dark,0,2.5,.03,2.55,2.70,.08);
  box(train,m.lit,0,3.63,.42,2.12,.094,.30);
  box(train,m.wood, .95,1.89,.38,.46,.16,.52);
  box(train,brimInk,0,3.88,1.83,35,.094,.08);
  box(train,m.pale,0,1.28,.9,2.52,.09,1.84);
  for(const x of [-17.45,17.45])box(train,bodyInk,x,2.53,0,.3,2.71,3.54);
  for(const x of [-9.43,9.43]){
    box(train,bodyInk,x,2.52,1.72,16.02,2.56,.19);
    box(train,stationWaiting?brimInk:m.cream,x,1.77,1.84,16.02,.13,.08);
  }
  for(const x of [-15.6,-12.5,-9.4,-6.3,-3.2,3.2,6.3,9.4,12.5,15.6]){
    box(train,stationWaiting?brimInk:m.steel,x,2.94,1.848,2.55,1.28,.1);
    box(train,windowInk,x,2.94,1.91,2.29,1.03,.04);
    if(!stationWaiting)box(train,m.lit,x,3.21,1.937,2.26,.33,.023);
    box(train,m.chrome,x,2.75,1.937,2.28,.034,.025);
    box(train,m.steel,x,2.94,1.96,.07,1.03,.03);
  }
  for(const x of [-14,-11,11,14]){
    const wheel=cylinder(train,m.rail,x,.51,1.76,.49,.18);wheel.rotation.x=Math.PI/2;
    const hub=cylinder(train,stationWaiting?brimInk:m.chrome,x,.51,1.86,.24,.07);hub.rotation.x=Math.PI/2;
  }
  for(const side of [-1,1]){
    const door=group(train,side*.65,0,1.82);
    box(door,bodyInk,0,2.57,0,1.26,2.42,.12);
    box(door,stationWaiting?windowInk:m.lit,0,3.08,.078,.77,.83,.038);
    box(door,m.chrome,-side*.46,2.28,.081,.035,.42,.044);
    trainDoors.push(door);
  }
  }

  const childId='star-hero-young-seed-sky-walk-cute-comet';
  const parentId='star-hero-young-seed-sky-walk-cool-b-forest';
  const hero=actor(town,WHITE_MICHI_ROAD_SABER_REN_ID,2.65);
  const child=actor(town,childId,1.37),parent=actor(town,parentId,2.33);
  const baltia=actor(town,baltiaId,2.45);
  const neighbor=actor(town,'star-hero-young-seed-leaf-walk-cute-forest',1.95);
  // Trace the original body surface so the small reunion smile stays clear of the cape clasp.
  const smilePoints=[],faceRay=new T.Raycaster(),front=new T.Vector3(0,0,-1);
  const {eyeLift,mouthDrop}=globalThis.ImasoraMonsterExpressions.facePlacement;
  hero.model.updateWorldMatrix(true,true);
  const clasp=hero.model.userData.capeClasp??hero.model.userData.capeFastener?.userData?.clasp;
  const claspTop=clasp?new T.Box3().setFromObject(clasp).applyMatrix4(hero.model.matrixWorld.clone().invert()).max.y:-Infinity;
  const smileY=Math.max(hero.eyes[0].part.position.y-4.28-eyeLift-mouthDrop,claspTop+3.1/4+.42);
  for(let i=0;i<=8;i++){
    const u=i/8,x=mix(-3.8,3.8,u),y=smileY-3.1*u*(1-u);
    faceRay.set(hero.model.localToWorld(new T.Vector3(x,y,70)),front);
    const hit=faceRay.intersectObject(hero.model.userData.body,false)[0];
    if(hit){const point=hero.model.worldToLocal(hit.point);point.z+=.58;smilePoints.push(point);}
  }
  const smile=smilePoints.length===9
    ? new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(smilePoints),12,.32,6,false),new T.MeshStandardMaterial({color:0x263238,roughness:.76}))
    : null;
  if(smile)hero.model.add(smile);
  const jug=vessel(town,5.7,0,3.1);
  const tear=ball(town,m.drop,0,0,0,.027,.05,.027);
  const eyePoint=new T.Vector3();

  box(amane,m.amane,0,-.26,-5,65,.50,58);
  const familyHouse=house(amane,-2.0,-8.1,9,5,7,m.warm);
  familyHouse.door.rotation.y=.58;
  cylinder(amane,m.steel,5.2,1.0,-8,1.42,2.0);
  cylinder(amane,m.chrome,5.2,2.0,-8,1.46,.18);
  beam(amane,m.chrome,[5.2,.43,-6.5],[5.2,.43,-2.9],.15);
  beam(amane,m.chrome,[5.2,.43,-2.9],[.1,.43,-2.9],.15);
  beam(amane,m.chrome,[.1,.43,-2.9],[.1,.43,-4.6],.15);
  const stream=box(amane,m.water,-6.3,.015,-4.3,2.45,.044,29);stream.rotation.y=.13;
  for(let i=0;i<14;i++){
    const x=(i-6.5)*5,z=-22-sample(371+i)*14;
    ball(amane,m.amane,x,1.5,z,4.9,2.4+sample(i+90)*5,6);
  }
  box(amane,m.wood,-1.1,.94,-3.65,2.83,.14,1.32);
  for(const x of [-2.3,.13])for(const z of [-4.15,-3.15])box(amane,m.wood,x,.47,z,.12,.94,.12);
  for(const x of [-1.8,-.45]){
    cylinder(amane,m.cream,x,1.06,-3.65,.34,.054);
    cylinder(amane,m.warm,x,1.090,-3.65,.21,.019);
  }
  const mother=actor(amane,'star-hero-young-seed-walk-walk-cute-forest',2.26);
  const father=actor(amane,'star-hero-young-seed-walk-sky-cool-b-forest',2.36);
  // The family stays beneath the open kitchen eaves, beside the two prepared plates.
  box(amane,m.wood,-1.45,3.30,-3.1,5.8,.15,3.54);
  for(const x of [-4.12,1.27])box(amane,m.wood,x,1.66,-1.53,.15,3.20,.15);
  box(amane,m.grout,-1.45,.012,-3.2,5.8,.05,3.76);
  box(amane,m.grout,-8.9,.011,-14.1,7.3,.028,32).rotation.y=.27;
  const carts=[group(amane,-7,0,-9),group(amane,-9,0,-8)];
  for(const cart of carts){
    box(cart,m.wood,0,.64,0,1.78,.18,1.26);
    for(const z of [-.63,.63]){
      const wheel=cylinder(cart,m.rail,0,.39,z,.39,.11);wheel.rotation.x=Math.PI/2;
      box(cart,m.wood,-1.36,.66,z*.75,1.35,.082,.10);
    }
    vessel(cart,0,.72,0);
  }
  carts[1].rotation.y=Math.PI;
  const haulers=[
    actor(carts[0],'star-hero-young-seed-luck-walk-cool-a-forest',1.68),
    actor(carts[1],'star-hero-young-seed-city-walk-cute-forest',1.72),
  ];
  const pour=new T.Group();
  pour.position.set(.13,.46,-3.40);amane.add(pour);
  box(pour,m.chrome,0,.11,.03,.22,.20,.37);
  const flowingDrops=Array.from({length:6},(_,i)=>ball(pour,m.drop,.04*sample(i),0,.23,.026,.055,.026));

  box(cloudStation,m.grout,0,-.30,-3,28,.58,14);
  box(cloudStation,m.pale,-3.6,2.55,-4.16,7.9,5.1,.68);
  box(cloudStation,m.cream,-3.6,5.2,-3.7,8.7,.26,2.7);
  box(cloudStation,m.dark,-3.55,1.67,-3.77,2.5,3.34,.20);
  box(cloudStation,m.blue,-3.55,1.67,-3.62,2.34,3.22,.13);
  box(cloudStation,m.chrome,-2.62,1.44,-3.51,.15,.5,.105);
  for(const x of [-14,-8,1,6,12])box(cloudStation,m.steel,x,.65,-7.4,.11,1.3,.13);
  box(cloudStation,m.steel,0,1.25,-7.4,27,.13,.125);
  for(let i=0;i<16;i++)ball(cloudStation,i%3?m.pale:m.cliff,(i%8-3.5)*6,-2.0-sample(i)*3,-13-Math.floor(i/8)*5,6.9,2.8,5.2);
  const worker=actor(cloudStation,baltiaId,2.45);
  const driver=actor(cloudStation,'star-hero-young-seed-leaf-walk-cool-b-forest',2.35);
  const weather=makeEndingWeather(scene,m,geo);
  const grayFog=new T.Color(0x8dabb4),goldFog=new T.Color(0xc7d5cb),amaneFog=new T.Color(0xbd8e74);
  scene.fog=new T.FogExp2(grayFog,.013);
  const look=new T.Vector3(),camA=new T.Vector3(),camB=new T.Vector3(),size=new T.Vector2();
  if(stationWaiting){
    if(!reunion){
    const roof=mesh(train,new T.CylinderGeometry(1.82,1.82,35,28,1,true,0,Math.PI),bodyInk,0,4.22,0,.39,1,1);
    roof.rotation.z=Math.PI/2;
    const ribGeo=new T.TorusGeometry(1.83,.04,7,24,Math.PI);
    for(const x of [-16.4,-12.3,-8.2,-4.1,0,4.1,8.2,12.3,16.4]){
      const rib=mesh(train,ribGeo,brimInk,x,4.22,0,1,.39,1);rib.rotation.y=Math.PI/2;
    }
    for(const [z,y] of [[2.01,.98],[2.49,.53],[2.97,.19]])
      box(train,m.steel,0,y-.075,z,1.61,.15,.54);
    }
    if(reunion){
      const scale=.34, deck=10.6*scale,trainDoorZ=-8.50;
      const stock=createStationRollingStock({openCabin:true});
      stock.group.rotation.y=-Math.PI/2;stock.group.scale.setScalar(scale);
      stock.group.position.set((30-48*.11)*scale,0,trainDoorZ-train.position.z-12*scale);
      train.add(stock.group);
      // One level from the carriage floor across the platform. The platform never travels with the train.
      const platform=group(town,0,0,0);platform.name='駅の乗降ホーム';
      const edge=trainDoorZ+.38,back=5.8;
      box(platform,m.grout,0,(deck-.14)/2,(edge+back)/2,54,deck-.14,back-edge);
      box(platform,m.pale,0,deck-.07,(edge+back)/2,54,.14,back-edge);
      box(platform,brimInk,0,deck+.007,edge+.37,53.9,.014,.095);
      const bridge=box(train,m.rail,0,deck-.065,trainDoorZ+.17-train.position.z,4.15,.13,.49);
      bridge.name='乗降口の渡り板';
      const friend=actor(town,'star-hero-young-seed-city-walk-cute-forest',1.40);
      const parcel=group(town);
      box(parcel,m.cream,0,0,0,.58,.16,.36);
      box(parcel,m.wood,.06,.003,0,.025,.169,.37);
      const held=new T.Vector3();
      const roof=group(town,-21,3.00,9.0);
      box(roof,m.roofCool,0,0,0,7.35,.11,4.0).rotation.x=.045;
      for(const x of [-3.5,3.5])box(roof,m.wood,x,-1.50,1.87,.10,3.0,.10);
      amane.visible=cloudStation.visible=neighbor.base.visible=jug.visible=false;
      if(baltia.model.userData.soraDama)baltia.model.userData.soraDama.visible=false;
      const stepHeight=()=>deck;
      const face=(x,z,toX,toZ)=>Math.atan2(toX-x,toZ-z);
      return {dispose,render(renderer,t){
        const underRoof=t>=29.35,arrive=ease(0,2.5,t),open=ease(2.55,3.32,t);
        const trainX=mix(-46,0,arrive);
        train.position.x=trainX;
        stock.setDoorOpening(open);bridge.visible=open>.98;
        hero.base.visible=baltia.base.visible=true;
        const off=ease(3.34,6.62,t),z=mix(-10.45,-3.20,off),sx=trainX-.78*ease(5.3,6.62,t);
        const run=ease(4.6,7.5,t),embrace=ease(6.98,7.75,t),release=ease(12.6,14.4,t);
        const cx=mix(5.18,.62,run)+.96*release,cz=mix(.74,-2.88,run)+.49*release;
        pose(hero,sx,z,mix(.07,1.12,embrace),{walk:storyWalk(off,-.78,5.38),y:stepHeight(z),crouch:.17*embrace*(1-release),
          pitch:.18*embrace*(1-release),reach:.72*embrace*(1-release),embrace:embrace*(1-release)});
        pose(child,cx,cz,face(cx,cz,sx,z),{y:deck,walk:storyWalk(run,-4.56,-3.62,{running:true})??storyWalk(release,.96,.49),
          reach:.45*embrace*(1-release),pitch:.13*embrace*(1-release)});
        if(smile)smile.visible=t>=7.2;
        const aisle=ease(8.15,9.85,t),down=ease(9.86,14.4,t),towardFather=ease(15,17.15,t);
        const bz=mix(-13.82,-10.38,aisle)+8.48*down+.79*towardFather,bx=trainX+.48*ease(11.88,14.4,t)+1.72*towardFather;
        const px=4.53,pz=-.73;
        const byaw=mix(.06,face(bx,bz,px,pz),towardFather);
        pose(baltia,bx,bz,byaw,{walk:storyWalk(aisle,0,3.44)??storyWalk(down,.48,8.48)??storyWalk(towardFather,1.72,.79),y:stepHeight(bz),
          pitch:.17*ease(22.7,24.6,t),eyes:1-.21*ease(22.9,24.1,t),reach:.11});
        pose(parent,px,pz,face(px,pz,bx,bz),{y:deck,pitch:.06*(ease(17.4,18.4,t)-ease(19.7,20.5,t))});
        const approach=ease(12.8,15,t),fx=-2.94+.78*approach,fz=-2.19+1.66*approach;
        const initialFace=face(fx,fz,0,-8.5),turn=ease(11.12,12.24,t);
        const finalFace=face(fx,fz,sx,z);
        pose(friend,fx,fz,initialFace+Math.atan2(Math.sin(finalFace-initialFace),Math.cos(finalFace-initialFace))*turn,
          {y:deck,walk:storyWalk(approach,.78,1.66),pitch:.06*turn});
        if(underRoof){
          // Cut on the child's invitation, after the family has walked home.
          pose(hero,-20.92,10.01,.18,{pitch:-.12});
          pose(child,-19.35,9.66,-.22,{pitch:-.24});
          pose(parent,-23.30,8.80,.44,{pitch:-.08});
          pose(friend,-19.48,8.18,-.40,{pitch:-.14});
          pose(baltia,-22.84,10.43,.10,{pitch:-.08,reach:.12});
        }
        const grip=baltia.hands[1]?.part;
        parcel.visible=baltia.base.visible;
        if(grip){grip.getWorldPosition(held);parcel.position.copy(held);parcel.position.y+=.12;parcel.rotation.y=baltia.model.rotation.y;}
        tear.visible=t>=23.90&&t<25.55;
        if(tear.visible&&baltia.eyes[1]){baltia.eyes[1].part.getWorldPosition(eyePoint);tear.position.copy(eyePoint);tear.position.x+=.066*Math.sin(byaw);tear.position.z+=.066*Math.cos(byaw);tear.position.y-=ease(23.9,25.55,t)*.34;}
        const rainClock=firstDropAt+(t-26.1);
        weather.update({t:rainClock,shot:{key:'station'},rain:ease(26.1,30,t),rainbow:0,sun:0});
        weather.rain.position.y=underRoof?0:deck;
        platform.visible=!underRoof;
        seaInk.uniforms.uTime.value=t;skyInk.uniforms.earth.value=1;skyInk.uniforms.mars.value=0;
        skyInk.uniforms.light.value=.20;seaInk.uniforms.light.value=.20;scene.fog.density=.008;
        let eye,aim;
        if(t<3.60){eye=[13.7,5.32,14.4];aim=[7.5,1.8,-8.0];}
        else if(t<8.15){eye=[1.65,2.48,2.73];aim=[-.05,1.20,-3.5];}
        else if(t<11.55){eye=[-2.4,2.65,-.68];aim=[0,1.35,-8.7];}
        else if(t<13.8){eye=[-.95,2.1,-5.95];aim=[-2.76,.94,-2.17];}
        else if(t<17.1){eye=[-4.22,2.55,4.8];aim=[.42,1.27,-1.85];}
        else if(t<22.65){eye=[3.35,2.05,3.25];aim=[3.38,1.28,-.98];}
        else if(t<26.0){eye=[3.78,2.18,3.24];aim=[2.17,1.43,-1.08];}
        else if(t<29.35){eye=[2.1,2.6,4.6];aim=[.70,1.15,-2.05];}
        else {eye=[-21,2.48,18.55];aim=[-21.2,1.44,9.35];}
        renderer.getSize(size);camera.aspect=size.x/Math.max(1,size.y);camera.fov=39;
        if(!underRoof){eye[1]+=deck;aim[1]+=deck;}
        look.fromArray(aim);camera.position.fromArray(eye);camera.lookAt(look);camera.updateProjectionMatrix();sky.position.copy(camera.position);
        renderer.render(scene,camera);
        return {line:t>=11.55&&t<14.1?'友達「ちゃんと、二人だ」':t>=17.35&&t<21.30?'父「あんたのお父さんとお母さんも、今日は水が飲めたかい」':
          t>=21.48&&t<23.68?'バルティア「……はい。家まで、ちゃんと」':t>=23.75&&t<25.9?'父「そうか。よかった」':
          t>=26.9&&t<29.15?'子「早く。降りはじめ、終わっちゃう！」':''};
      }};
    }
    const railDriver=actor(town,'star-hero-young-seed-leaf-walk-cool-b-forest',2.05);
    const playmate=actor(town,'star-hero-young-seed-city-walk-cute-forest',1.40);
    playmate.base.name='青い戸の子と帰りを待つ友達';
    const attendant=actor(town,'star-hero-young-seed-leaf-walk-cool-a-crown',2.12);
    const waiting=actor(town,RAIN_WATER_ORIGIN_RESIDENT_ID,1.95);
    waiting.base.name='荷札を見た海辺の住民';
    child.base.name='セハルネの無事を待つ子';
    parent.base.name='子のそばで待つ親';
    addWaterCistern();
    const waitingCan=emptyWaterVessel(town,-2.72,1.56);
    waitingCan.name='海辺の住民の空の容器';
    const familyCan=emptyWaterVessel(town,3.86,2.30);
    familyCan.name='親子の空の容器';
    for(const [id,x,z,height] of [
      ['star-hero-young-seed-leaf-sky-cool-b-forest',-6.55,6.04,2.11],
      ['star-hero-young-seed-leaf-walk-cute-crown',-8.60,7.27,1.90],
      ['star-hero-young-seed-luck-walk-cool-a-forest',-10.62,8.52,2.17],
    ]){
      const person=actor(town,id,height);
      person.base.name='給水を待つ住民';
      pose(person,x,z,-2.03,{pitch:.06});
      emptyWaterVessel(town,x+.70,z-1.55).name='給水を待つ空の容器';
    }
    jug.visible=false;
    for(const a of [hero,baltia])a.base.visible=false;
    amane.visible=cloudStation.visible=false;
    weather.rain.visible=weather.rainbow.visible=false;
    if(railDriver.model.userData.soraDama)railDriver.model.userData.soraDama.visible=false;
    skyInk.uniforms.light.value=.06;skyInk.uniforms.earth.value=1;skyInk.uniforms.mars.value=0;
    seaInk.uniforms.light.value=.06;
    scene.fog.density=.008;
    const heading=(x,z,toX,toZ)=>Math.atan2(toX-x,toZ-z);
    const turnToward=(a,b,amount)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*amount;
    return {dispose,render(renderer,t,report=false){
      const arrived=ease(0,2.0,t);
      train.position.x=mix(-44,0,arrived);
      const open=ease(2.0,2.47,t)*(1-ease(12.3,13.5,t));
      for(const [i,door] of trainDoors.entries())door.position.x=(i===0?-1:1)*(.65+open*1.18);
      railDriver.base.visible=t>=2.48;
      const descend=ease(2.48,3.78,t),step=ease(3.78,4.84,t);
      const dx=-1.5*step,dz=mix(-8.50,-6.52,descend)+2.41*step;
      const zAtDoor=dz-train.position.z;
      const atStep=1.345-.365*ease(2.30,2.52,zAtDoor)-.45*ease(2.83,3.04,zAtDoor)
        -.34*ease(3.22,3.44,zAtDoor)-.046*ease(3.72,4.08,zAtDoor);
      pose(railDriver,dx,dz,mix(0,heading(dx,dz,1.6,-.8),step),
        {y:atStep,walk:storyWalk(step,-1.5,2.41)??storyWalk(descend,0,1.98)});
      pose(attendant,1.57,-3.08,-.57,{reach:report?0:.56*ease(11.5,12.6,t),pitch:.045});
      const worry=report?.48:ease(7.4,14.3,t),childX=1.05,childZ=.35;
      const residentX=-3.35,residentZ=-.1;
      const turn=ease(5.7,6.4,t)*(1-ease(8.7,9.6,t));
      // The last word ends at station time 14.6. Let the look travel from
      // the driver to the cans and on to the child before the child speaks.
      const lookAtVessel=report?0:ease(14.62,15.42,t);
      const lookAlongLine=report?0:ease(15.55,16.24,t);
      const towardCan=heading(residentX,residentZ,waitingCan.position.x,waitingCan.position.z);
      const towardLine=heading(residentX,residentZ,-6.55,6.04);
      const residentGaze=turnToward(heading(residentX,residentZ,dx,dz),
        turnToward(towardCan,towardLine,lookAlongLine*.55),lookAtVessel);
      pose(waiting,residentX,residentZ,residentGaze,{
        reach:.48*turn,pitch:mix(.08*turn,mix(.32,.18,lookAlongLine),lookAtVessel),eyes:1-.1*lookAtVessel,
      });
      const followGaze=report?0:ease(15.65,16.37,t);
      const skyward=report?0:ease(16.51,17.25,t);
      const listen=heading(childX,childZ,dx,dz);
      const seeCan=heading(childX,childZ,waitingCan.position.x,waitingCan.position.z);
      const gaze=report?turnToward(listen,.07,worry)
        :turnToward(turnToward(listen,seeCan,followGaze),.10,skyward);
      pose(child,childX,childZ,gaze,{
        pitch:report?-.28*worry:mix(.19*followGaze,-.34,skyward),
        eyes:1-(report?.14:.10)*worry-.06*skyward,
        bob:reducedMotion?0:.017*skyward*Math.sin(t*4.1),
      });
      const watchChild=report?worry:ease(16.01,16.81,t);
      const join=report?1:ease(12.2,16.0,t),fx=-1.65+.98*join,fz=2.15-1.44*join;
      const listenFriend=heading(fx,fz,dx,dz);
      pose(playmate,fx,fz,turnToward(listenFriend,heading(fx,fz,childX,childZ),report?.30:skyward*.78),
        {walk:report?null:storyWalk(join,.98,-1.44),pitch:.06*worry});
      const parentListen=report?heading(3.21,.45,1.2,-1.9):heading(3.21,.45,dx,dz);
      pose(parent,3.21,.45,turnToward(parentListen,heading(3.21,.45,childX,childZ),watchChild),
        {pitch:(report?.06:.08)*watchChild,eyes:.96});
      pose(neighbor,-4.6,-1.95,heading(-4.6,-1.95,dx,dz),{pitch:.13*worry,crouch:.085*worry});
      tear.visible=!report&&t>=17.31&&t<20.1;
      if(tear.visible){
        child.eyes[0]?.part.getWorldPosition(eyePoint);
        tear.position.copy(eyePoint);
        tear.position.x+=.042*Math.sin(gaze);
        tear.position.z+=.042*Math.cos(gaze);
        tear.position.y-=fract((t-17.31)*.75)*.22;
      }
      renderer.getSize(size);camera.aspect=Math.max(.35,size.x/Math.max(1,size.y));
      const portrait=camera.aspect<1;
      const establishQueue=report?0:1-ease(.45,2.25,t);
      if(!report&&t>=14.62&&t<16.52){
        camera.position.set(portrait?-1.12:-.13,2.89,portrait?6.24:4.96);
        camera.lookAt(-2.82,1.04,.82);
      }else if(!report&&t>=16.52){
        const closer=ease(16.53,19.8,t);
        camera.position.set(mix(1.85,1.55,closer),mix(2.46,1.88,closer),mix(portrait?7.28:5.78,portrait?6.70:5.14,closer));
        camera.lookAt(mix(.75,.42,closer),.99,.50);
      }else{
        const push=report?ease(1.8,6.4,t):ease(10.1,17,t);
        camera.position.set(mix(-5.65,.12,push)-2.35*establishQueue,
          mix(2.95,1.92,push)+1.85*establishQueue,mix(11.5,6.33,push)+6.6*establishQueue);
        camera.lookAt(mix(.18,1.65,push)-5.35*establishQueue,mix(1.40,.88,push),mix(-3.92,-.35,push)+3.2*establishQueue);
      }
      camera.fov=portrait?48+8*establishQueue:39+5*establishQueue;camera.updateProjectionMatrix();
      sky.position.copy(camera.position);seaInk.uniforms.uTime.value=t;
      renderer.render(scene,camera);
    }};
  }
  function render(renderer,frame) {
    const {shot,t,sun:light}=frame;
    const inAmane=shot.key==='amane',inSky=shot.key==='sky';
    town.visible=!inAmane&&!inSky;amane.visible=inAmane;cloudStation.visible=inSky;
    skyInk.uniforms.light.value=inAmane?.86:light;
    skyInk.uniforms.earth.value=town.visible?1:0;
    skyInk.uniforms.mars.value=inAmane?1:0;
    seaInk.uniforms.light.value=light;seaInk.uniforms.uTime.value=t;
    ambient.intensity=mix(2.12,1.71,light);
    sun.intensity=mix(.87,2.25,light);
    scene.fog.density=inAmane?.017:inSky?.018:.008;
    scene.fog.color.copy(inAmane?amaneFog:grayFog);
    if(!inAmane)scene.fog.color.lerp(goldFog,light);
    m.plaza.roughness=mix(.92,.27,ease(firstDropAt,21,t));
    m.plaza.color.setHex(0xada99c).lerp(m.water.color,ease(firstDropAt,19,t)*.32);
    m.lit.emissiveIntensity=mix(.53,.26,light);
    train.position.x=mix(-33,0,ease(0,3.5,t));
    for(const [i,door] of trainDoors.entries())door.position.x=(i===0?-1:1)*(.65+ease(2.9,4.3,t)*1.18);
    const disembark=ease(4.0,6.9,t), run=ease(5.0,8.65,t), hug=ease(8.25,9.4,t);
    const childRunning=4*run*(1-run), walk=4*disembark*(1-disembark);
    pose(hero,mix(-.05,-.94,disembark),mix(-7.4,.16,disembark),mix(-.12,1.15,hug),
      {bob:Math.sin(t*16)*walk*.053+Math.sin(t*3)*hug*.011,pitch:hug*.23,tilt:-hug*.051,walk:storyWalk(disembark,-.89,7.56),crouch:hug*.17,reach:hug*.95,embrace:hug,eyes:mix(1,.68,hug)});
    if(smile)smile.visible=t>=8.05;
    pose(child,mix(6.7,.57,run),mix(4.7,.74,run),mix(-2.2,-.90,hug),
      {bob:Math.abs(Math.sin(t*19))*childRunning*.18,walk:storyWalk(run,-6.13,-3.96,{running:true}),pitch:childRunning*.22,tilt:hug*.09,reach:hug*.56,eyes:mix(1,.70,hug)});
    const lower=ease(19.2,21.2,t);
    pose(baltia,10.4,2.54,mix(-.56,.1,lower),{pitch:mix(-.16,.25,lower),eyes:1-.42*lower,tilt:-.06*lower,bob:Math.sin(t*3.1)*.015});
    const stand=ease(21.05,25.1,t),stride=4*stand*(1-stand);
    pose(parent,mix(15.55,13.05,stand),mix(4.31,2.54,stand),mix(-1.85,.13,stand),{bob:Math.abs(Math.sin(t*12))*stride*.064,walk:storyWalk(stand,-2.5,-1.77)});
    const seesRain=ease(14.7,17.3,t);
    pose(neighbor,-6.8,2.3,1.16,{pitch:-.28*seesRain,eyes:mix(1,.89,seesRain),bob:.045*seesRain*Math.sin(t*2.8)});
    const wetEye=baltia.eyes[1]?.part;
    tear.visible=t>=20.6&&t<28.3&&!!wetEye;
    if(tear.visible){
      baltia.model.updateWorldMatrix(true,true);
      wetEye.getWorldPosition(eyePoint);
      tear.position.copy(eyePoint);
      tear.position.z+=.072;
      tear.position.y-=fract((t-20.6)*.8)*.48;
    }
    for(const [i,door] of neighborDoors.entries())door.rotation.y=-ease(15+i*.8,18+i*.5,t)*.93;
    if(shot.key==='blue-door'){
      train.visible=false;hero.base.visible=false;baltia.base.visible=false;neighbor.base.visible=false;
      const walkHome=ease(36.1,41.5,t),step=4*walkHome*(1-walkHome);
      const x=mix(-18.45,-21.35,walkHome),z=mix(10.5,8.0,walkHome);
      blueDoor.door.rotation.y=-ease(39,40.7,t)*1.23;
      pose(parent,x,z,-2.71,{bob:Math.abs(Math.sin(t*12))*step*.043,walk:storyWalk(walkHome,-2.9,-2.5),reach:.6});
      pose(child,x+.74,z+.48,-2.5,{bob:Math.abs(Math.sin(t*15))*step*.055,walk:storyWalk(walkHome,-2.9,-2.5),reach:.68});
      jug.position.set(x+.40,.3,z-.09);
    }else{
      train.visible=true;hero.base.visible=true;baltia.base.visible=true;neighbor.base.visible=true;
      jug.position.set(5.7,0,3.1);
    }
    pose(mother,-2.42,-4.57,.41,{pitch:.08,bob:Math.sin(t*2.6)*.018});
    pose(father,.18,-4.61,-.42,{pitch:.06,bob:Math.sin(t*2.1)*.015});
    const pass=ease(43,49.8,t);
    carts[0].position.set(mix(-12.5,-5.8,pass),0,mix(-9.4,-12.4,pass));
    carts[1].position.set(mix(-5.2,-12.6,pass),0,mix(-10.5,-7.5,pass));
    for(const [i,hauler] of haulers.entries()){
      const walk=Math.sin(t*10+i*2);
      pose(hauler,-2.47,0,Math.PI/2,{pitch:.12,reach:.88,bob:Math.abs(walk)*.038,walk:storyWalk(pass,i?-7.4:6.7,i?3:-3)});
    }
    for(const [i,drop] of flowingDrops.entries())drop.position.y=.06-fract(t*4+i/flowingDrops.length)*.48;
    pose(worker,-2.22,-2.94,-2.23,{pitch:.21,reach:.72+Math.sin(t*7)*.15});
    pose(driver,2.45,-1.9,-.68,{eyes:.94,bob:Math.sin(t*2.5)*.013});
    weather.update(frame);
    renderer.getSize(size);
    const aspect=Math.max(.3,size.x/Math.max(1,size.y));
    camera.aspect=aspect;
    camera.fov=aspect<1.2?mix(53,39,ease(.53,1.2,aspect)):39;
    camera.updateProjectionMatrix();
    look.fromArray(shot.aim);
    const pan=reducedMotion?.54:frame.travel;
    camera.position.copy(camA.fromArray(shot.from).lerp(camB.fromArray(shot.to),pan));
    if(aspect<1.1)camera.position.lerp(look,-(1.1-aspect)*.47);
    camera.lookAt(look);
    sky.position.copy(camera.position);
    renderer.render(scene,camera);
  }
  function dispose(){
    disposeCast();
    const geometries=new Set(Object.values(geo)),inks=new Set(materials);
    scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)inks.add(o.material);});
    for(const item of geometries)item.dispose();
    for(const item of inks)item.dispose();
    for(const tex of [stone,woodTexture])tex.dispose();
  }
  return {render,dispose};
}

const restorationShots=[
  {at:0,key:'landing',from:[8.6,4.3,9.3],to:[6.4,3.65,8.3],aim:[-.4,1.65,-1.95]},
  {at:3.5,key:'return-report',from:[4.1,2.55,6.8],to:[3.2,2.35,6.15],aim:[.05,1.38,-.35]},
  {at:9.1,key:'package',from:[2.6,2.29,4.45],to:[2.01,2.21,4.1],aim:[.22,1.23,.11]},
  {at:15.6,key:'invitation',from:[2.4,2.30,5.6],to:[3.2,2.6,6.8],aim:[.25,1.5,-.2]},
  {at:19.1,key:'upper-walk',from:[14,6.1,10.0],to:[17.2,6.6,9.1],aim:[11.5,2.4,-2]},
  {at:24.1,key:'switch',from:[21.45,5.6,4.55],to:[20.5,5.05,3.7],aim:[17.8,3.2,-1.45]},
  {at:29.1,key:'clouds',from:[17.6,7.3,2.9],to:[19.3,7.7,1.8],aim:[17,7.8,-55]},
];
const trainShots=[
  {at:0,key:'boarding',from:[5.9,3.9,8.1],to:[5.3,3.51,7.5],aim:[0,1.67,-1.8]},
  {at:3.5,key:'train-window',from:[3.25,2.88,6.45],to:[2.68,2.81,5.82],aim:[.85,2.79,-3.2]},
];

function chapter17Frame(seconds,shots,duration,train=false){
  const t=Math.max(0,Math.min(duration,seconds));
  const index=shots.findLastIndex(shot=>shot.at<=t),shot=shots[index];
  const report=t>=4.1&&t<6.8?['セハルネ','家まで出たよ。集落の槽にも入ってる']
    :t>=7.3&&t<8.9?['バルティア','……そっか']
    :t>=16.3&&t<18.7?['バルティア','一緒に来てくれる？']:null;
  return {
    t,shot,travel:ease(shot.at,shots[index+1]?.at??duration,t),
    subtitle:train?null:report,
    wind:train?0:1-.86*ease(16.8,20.2,t), switched:train?1:ease(26.5,30.15,t),
    ambience:train?.26+.34*ease(1,5,t):.62-.44*ease(16.8,20.2,t),
    curtain:1-ease(0,.58,t)+ease(duration-.8,duration,t),
    finished:t>=duration,
  };
}

export const rainStoryRestorationFrame=seconds=>chapter17Frame(seconds,restorationShots,35.7);
export const rainStoryTrainFrame=seconds=>chapter17Frame(seconds,trainShots,8.5,true);

// Station and observation decks are a closed set. Cinematic props cannot
// become construction objects, loot or dynamic collision in the live world.
export function createRainStoryRestoration({baltiaId,reducedMotion=false,train=false}){
  const scene=new T.Scene();scene.background=new T.Color(0xcbdce8);scene.fog=new T.FogExp2(0xc3d5e3,.008);
  const camera=new T.PerspectiveCamera(40,1,.08,510);
  const hemis=new T.HemisphereLight(0xe8f5ff,0x7a807a,1.48);
  const sun=new T.DirectionalLight(0xffe2bf,2.13);sun.position.set(-23,30,7);
  const rim=new T.DirectionalLight(0xc6ddff,.75);rim.position.set(8,8,-19);scene.add(hemis,sun,rim);
  const {actor,pose,dispose:disposeCast}=createRainStoryCast();
  const boxGeo=new T.BoxGeometry(1,1,1),ellipsoid=new T.SphereGeometry(1,32,18);
  const railGeo=new T.CylinderGeometry(.5,.5,1,16);
  const stone=coastSurfaceTexture('stone'),wood=coastSurfaceTexture('wood');
  stone.repeat.set(6,6);wood.repeat.set(2,2);
  const mat=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.77,...options});
  const stoneInk=mat(0xb4c2be,{map:stone,bumpMap:stone,bumpScale:.035});
  const plaster=mat(0xd8ded2),blue=mat(0x476985),steel=mat(0x53646c,{metalness:.26,roughness:.44});
  const bronze=mat(0xaf8d54,{metalness:.25}),cedar=mat(0x9f8266,{map:wood});
  const dark=mat(0x24384d),light=mat(0xf3deb0,{emissive:0xc6a975,emissiveIntensity:.22});
  const dry=mat(0xb89c76),green=mat(0x6b9b85),red=mat(0x9c6955);
  const group=(parent,x=0,y=0,z=0)=>{
    const node=new T.Group();node.position.set(x,y,z);parent.add(node);return node;
  };
  const mesh=(parent,geometry,material,x,y,z,w,h,d)=>{
    const object=new T.Mesh(geometry,material);object.position.set(x,y,z);object.scale.set(w,h,d);parent.add(object);return object;
  };
  const box=(parent,material,x,y,z,w,h,d)=>mesh(parent,boxGeo,material,x,y,z,w,h,d);
  const orb=(parent,material,x,y,z,w,h,d)=>mesh(parent,ellipsoid,material,x,y,z,w,h,d);
  const beam=(parent,material,a,b,width)=>{
    const from=new T.Vector3(...a),to=new T.Vector3(...b),mid=from.clone().lerp(to,.5);
    const rod=mesh(parent,railGeo,material,...mid.toArray(),width,from.distanceTo(to),width);
    rod.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),to.sub(from).normalize());
    return rod;
  };
  function writtenTag(text){
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=96;
    const g=canvas.getContext('2d');
    g.fillStyle='#f1e4cb';g.fillRect(0,0,256,96);g.strokeStyle='#b7a079';g.strokeRect(7,7,242,82);
    g.fillStyle='#354245';g.font='bold 30px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,128,48);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    return mat(0xffffff,{map:texture,roughness:.89});
  }

  const platform=group(scene),insideTrain=group(scene),stationTrain=group(platform,0,0,-4.4);
  box(platform,stoneInk,8,-.33,1,39,.65,18);
  for(let i=-10;i<=25;i+=2)box(platform,steel,i,.012,2,.027,.016,10);
  box(platform,stoneInk,17.8,1.54,-1.6,10,.48,7.7);
  const ramp=box(platform,stoneInk,11.65,.78,-.5,6.25,.28,2.8);
  ramp.rotation.z=.273;
  for(const y of [-.77,-.44])box(platform,dark,8,y,8.9,39,.2,.26);
  for(const x of [-9,-5,-1,3,7,11,15,19,23,27]){
    box(platform,steel,x,.70,-7.35,.08,1.43,.09);
    box(platform,steel,x,.70,9.87,.08,1.43,.09);
  }
  for(const z of [-7.4,9.9]){
    box(platform,steel,8,1.34,z,39,.084,.1);
    box(platform,steel,8,.66,z,39,.060,.08);
  }
  for(const x of [12.9,15,17.3,19.8,22.7]){
    box(platform,steel,x,2.35,-5.48,.095,1.3,.095);
    box(platform,steel,x,2.35,2.13,.095,1.3,.095);
  }
  for(const z of [-5.48,2.13])box(platform,steel,17.8,2.98,z,10,.10,.09);
  box(platform,plaster,-3.7,1.9,-5.4,12,3.8,.52);
  box(platform,blue,-3.7,3.86,-4.06,13,.24,4);
  for(const x of [-9.7,2.31])box(platform,steel,x,1.88,-2.06,.15,3.76,.15);
  for(const x of [-7.7,-5,-2.3,.4]){
    box(platform,dark,x,2.05,-5.1,2.0,1.83,.08);
    box(platform,light,x,2.11,-5.047,1.77,1.53,.03);
    box(platform,steel,x,2.11,-5.014,.075,1.54,.038);
  }
  box(platform,cedar,2.63,.71,-2.2,1.45,.12,.69);
  for(const x of [2.0,3.26])box(platform,steel,x,.37,-2.2,.14,.73,.55);
  box(platform,dark,2.83,.87,-2.24,.72,.23,.45);
  const slip=orb(platform,dry,2.43,.80,-2.30,.195,.075,.077);
  slip.rotation.z=-.17;
  box(platform,writtenTag('点検路'),3.87,1.05,-2.66,.73,.28,.047);
  beam(platform,steel,[3.87,.04,-2.67],[3.87,1,-2.67],.055);
  const saucer=group(platform,-5.9,.37,-3.35);
  orb(saucer,steel,0,.47,0,3.42,.64,2.43);
  orb(saucer,blue,0,.73,0,2.92,.43,2.24);
  orb(saucer,plaster,0,1.08,0,1.74,.93,1.67);
  orb(saucer,dark,0,1.21,.29,1.49,.66,1.47);
  for(const x of [-1.31,1.31])orb(saucer,light,x,.77,1.48,.25,.11,.18);

  const hero=actor(platform,WHITE_MICHI_ROAD_SABER_REN_ID,2.53);
  const baltia=actor(platform,baltiaId,2.37);
  const parcel=group(platform);
  box(parcel,dry,0,0,0,.73,.20,.48);
  box(parcel,plaster,0,.105,0,.15,.013,.51);
  box(parcel,writtenTag('バルティアへ'),0,.018,.248,.67,.17,.022);
  const packageStart=new T.Vector3(),packageEnd=new T.Vector3(),packageTable=new T.Vector3(2.28,.82,-2.05);
  const mast=group(platform,15.34,1.82,-3.62);
  beam(mast,steel,[0,0,0],[0,3.55,0],.10);
  const flagGeometry=new T.PlaneGeometry(1.58,.72,22,8);
  const flag=mesh(mast,flagGeometry,mat(0xc27855,{side:T.DoubleSide}),.81,3.12,0,1,1,1);
  const rest=Float32Array.from(flagGeometry.attributes.position.array);
  const switchBox=group(platform,18.9,1.82,-2.15);
  box(switchBox,dark,0,.64,0,1.38,1.28,.83);
  box(switchBox,steel,0,1.32,0,1.45,.11,.9);
  box(switchBox,writtenTag('海　　街'),0,1.06,.435,1.01,.26,.038);
  orb(switchBox,green,.38,1.25,.456,.087,.059,.032);
  const handle=group(switchBox,0,1.4,.07);
  beam(handle,steel,[0,0,0],[0,.68,0],.10);
  orb(handle,bronze,0,.71,0,.19,.125,.115);

  const cloudCanvas=document.createElement('canvas');cloudCanvas.width=256;cloudCanvas.height=128;
  const brush=cloudCanvas.getContext('2d');
  for(let i=0;i<25;i++){
    const x=30+sample(i)*196,y=35+sample(i+39)*58,r=15+sample(i+112)*34;
    const grad=brush.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,'rgba(255,255,252,0.25)');grad.addColorStop(.49,'rgba(233,244,250,0.17)');grad.addColorStop(1,'rgba(233,244,250,0)');
    brush.fillStyle=grad;brush.fillRect(x-r,y-r,r*2,r*2);
  }
  const puffTexture=new T.CanvasTexture(cloudCanvas);puffTexture.colorSpace=T.SRGBColorSpace;
  const horizon=group(scene);
  for(let i=0;i<28;i++){
    const cloud=new T.Sprite(new T.SpriteMaterial({map:puffTexture,color:0xecf5fa,opacity:.85,depthWrite:false}));
    cloud.position.set((i%9-4)*25+sample(i+1)*14,-5+sample(i+36)*9,-25-Math.floor(i/9)*27-sample(i+12)*14);
    cloud.scale.set(34+sample(i+14)*29,16+sample(i+49)*9,1);horizon.add(cloud);
  }
  const routeClouds=Array.from({length:7},(_,i)=>{
    const cloud=new T.Sprite(new T.SpriteMaterial({map:puffTexture,color:i%2?0xeaf5ff:0xfffbef,opacity:.95,depthWrite:false}));
    cloud.scale.set(15+i*.75,8+i*.26,1);horizon.add(cloud);return cloud;
  });
  box(horizon,mat(0x80aabe),-39,-9.5,-71,67,.15,58);
  for(let i=0;i<11;i++){
    const x=29+(i%6)*3.2,z=-70-Math.floor(i/6)*7.4,h=1.1+sample(i+93)*3.4;
    box(horizon,i%3?plaster:dry,x,-8.25+h*.5,z,2.6,h,2.4);
    const roof=box(horizon,i%2?red:blue,x,-8.2+h,z,2.85,.25,2.59);
    roof.rotation.z=(i%2?1:-1)*.10;
  }
  const rainMesh=new T.BufferGeometry();
  const rainPositions=new Float32Array(180*6);
  for(let i=0;i<180;i++){
    const x=sample(i+42)*31+28,y=sample(i+261)*21,z=-64-sample(i+71)*23;
    rainPositions.set([x,y,z,x+.9,y-5.4,z],i*6);
  }
  rainMesh.setAttribute('position',new T.BufferAttribute(rainPositions,3));
  const remoteRain=new T.LineSegments(rainMesh,new T.LineBasicMaterial({color:0x7e98b0,transparent:true,opacity:.23,depthWrite:false}));
  horizon.add(remoteRain);

  box(stationTrain,blue,0,.8,0,18,.62,3.4);
  box(stationTrain,blue,0,3.9,0,18,.22,3.55);
  box(stationTrain,plaster,0,2.30,-1.4,18,2.82,.22);
  for(const side of [-1,1]){
    box(stationTrain,blue,side*5.07,2.36,1.7,7.92,2.93,.18);
    for(const j of [2.6,4.75,7.0]){
      box(stationTrain,dark,side*j,2.69,1.806,1.76,1.30,.072);
      box(stationTrain,light,side*j,2.71,1.855,1.52,1.05,.028);
    }
  }
  box(stationTrain,writtenTag('街行き'),0,3.83,1.81,1.1,.29,.05);
  for(const x of [-6,6])orb(stationTrain,dark,x,.38,1.68,.48,.46,.12);
  const cabinDoor=[-1,1].map(side=>box(stationTrain,blue,side*1.65,2.38,1.84,1.17,2.91,.18));
  box(insideTrain,cedar,0,-.14,0,11,.28,11);
  box(insideTrain,cedar,0,.64,-3.95,11,1.28,.30);
  box(insideTrain,plaster,0,4.68,-3.95,11,1.27,.32);
  for(const x of [-4.7,-2.65,2.93,4.8])box(insideTrain,steel,x,2.5,-3.95,.25,2.52,.16);
  for(const y of [1.34,4.03])box(insideTrain,steel,0,y,-3.84,11,.10,.27);
  box(insideTrain,blue,-2.72,.64,-2.6,3.38,.39,1.24);
  box(insideTrain,blue,-2.72,1.29,-3.02,3.38,1.20,.33);
  box(insideTrain,cedar,3.8,.63,-2.67,2.25,.15,1.21);
  box(insideTrain,light,0,4.26,-2.83,5.4,.074,.28);
  const cabinHero=actor(insideTrain,WHITE_MICHI_ROAD_SABER_REN_ID,2.53);
  const cabinBaltia=actor(insideTrain,baltiaId,2.37);

  const camSize=new T.Vector2(),start=new T.Vector3(),end=new T.Vector3(),look=new T.Vector3();
  function render(renderer,frame){
    const {t,shot}=frame;
    const windowView=shot.key==='train-window';
    insideTrain.visible=windowView;platform.visible=!windowView;
    stationTrain.visible=train;saucer.visible=!train;
    parcel.visible=!train;flag.visible=!train;
    if(train){
      const board=ease(.60,2.8,t);
      pose(hero,-.49,mix(.42,-3.30,board),Math.PI,{bob:Math.sin(t*16)*.06,steps:Math.sin(t*16)*.37});
      pose(baltia,.65,mix(1.33,-2.87,ease(1,3.27,t)),Math.PI,{bob:Math.sin(t*15)*.044,steps:Math.sin(t*15)*.32});
      cabinDoor.forEach((door,i)=>{door.position.x=(i?1:-1)*mix(1.65,.59,ease(2.85,3.48,t));});
      pose(cabinHero,-2.24,-1.89,2.75,{y:.61,crouch:.14,pitch:-.04,bob:Math.sin(t*2.1)*.012});
      pose(cabinBaltia,-3.52,-1.93,2.73,{y:.61,crouch:.16,pitch:-.035,bob:Math.sin(t*2.1+.6)*.011});
    }else{
      const arrival=ease(.8,3.35,t),travel=ease(19,25,t);
      const grip=ease(9.35,10.6,t)*(1-ease(14,15.5,t));
      const invite=ease(16,17.4,t),work=ease(25.9,27.55,t);
      const walk=4*travel*(1-travel),breath=Math.sin(t*2.8)*.021;
      pose(hero,mix(mix(-3.65,-1.25,arrival),16.08,travel),mix(.9,.05,travel),mix(1.06,2.68,travel),{
        y:1.78*ease(.69,.86,travel),reach:grip*.76+frame.switched*.37,bob:breath+Math.sin(t*14)*walk*.047,walk:storyWalk(travel,17.33,-.85)??storyWalk(arrival,2.4,0),pitch:.042,
      });
      pose(baltia,mix(1.28,18.4,travel),mix(-.17,-1.10,travel),mix(-.94,2.60,Math.max(invite*.32,travel)),{
        y:1.78*ease(.61,.81,travel),reach:grip*.8+work*.82,bob:breath+Math.sin(t*13)*walk*.048,walk:storyWalk(travel,17.12,-.93),
        pitch:.19*ease(10,12,t)*(1-invite)+work*(1-frame.switched)*.16,
        eyes:1-.08*grip,
      });
      packageStart.set(hero.base.position.x+.55,1.04,.41);
      packageEnd.set(baltia.base.position.x-.49,1.08,.49);
      parcel.position.copy(packageStart.lerp(packageEnd,ease(9.65,10.74,t)).lerp(packageTable,ease(13.8,15.5,t)));
      parcel.rotation.set(mix(-.07,.11,ease(10.7,13,t)),mix(-.20,.42,ease(10.3,13.8,t)),.05);
      slip.rotation.y=ease(1.4,3.4,t)*.33;
    }
    handle.rotation.z=mix(.66,-.65,frame.switched);
    const pos=flagGeometry.attributes.position;
    if(!windowView)for(let i=0;i<pos.count;i++){
      const x=rest[i*3],y=rest[i*3+1],width=(x+.79)/1.58;
      pos.setXYZ(i,x-width*width*.14*frame.wind,y-width*.19*(1-frame.wind),width*Math.sin(t*8.9-width*10)*(.045+frame.wind*.32));
    }
    pos.needsUpdate=true;
    const course=mix(-.97,.67,frame.switched);
    for(const [i,cloud] of routeClouds.entries()){
      const offset=fract(t*.070+i*.095)*1.05;
      cloud.position.set(9+Math.sin(course)*offset*61,5+i*.51,-16-Math.cos(course)*offset*66);
      cloud.material.opacity=(.33+.65*ease(0,.22,offset))*(1-ease(.78,1.03,offset));
    }
    remoteRain.visible=windowView;
    horizon.position.x=windowView?mix(-26,-35,ease(3.5,8.5,t)):0;
    horizon.position.y=windowView?mix(-2,2.74,ease(3.5,8.5,t)):0;
    renderer.getSize(camSize);
    camera.aspect=Math.max(.33,camSize.x/Math.max(camSize.y,1));
    camera.fov=mix(53,40,ease(.55,1.2,camera.aspect));
    look.fromArray(shot.aim);
    camera.position.copy(start.fromArray(shot.from).lerp(end.fromArray(shot.to),reducedMotion?.5:frame.travel));
    if(camera.aspect<1.12)camera.position.lerp(look,-(1.12-camera.aspect)*.38);
    camera.lookAt(look);camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  function dispose(){
    disposeCast();
    const geos=new Set(),mats=new Set(),textures=new Set([stone,wood,puffTexture]);
    scene.traverse(object=>{
      if(object.geometry)geos.add(object.geometry);
      if(object.material){mats.add(object.material);if(object.material.map)textures.add(object.material.map);}
    });
    for(const item of geos)item.dispose();
    for(const item of mats)item.dispose();
    for(const item of textures)item.dispose();
  }
  return {render,dispose};
}

export function createRainStoryEndingSound({effects,music,part='ending'}) {
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio||(!effects&&!music))return null;
  const context=new Audio();
  const output=context.createGain();output.gain.value=.74;output.connect(context.destination);
  const rainGain=context.createGain();rainGain.gain.value=0;rainGain.connect(output);
  const filter=context.createBiquadFilter();filter.type='bandpass';filter.frequency.value=part==='ending'?1020:part==='train'?146:298;filter.Q.value=.33;filter.connect(rainGain);
  const source=context.createBufferSource();
  const noise=context.createBuffer(1,context.sampleRate*3,context.sampleRate),data=noise.getChannelData(0);
  let seed=2921,brown=0;
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const white=seed/2147483648-1;
    brown=.984*brown+.016*white;
    data[i]=white*.36+brown*1.3;
  }
  source.buffer=noise;source.loop=true;source.connect(filter);source.start();
  void context.resume().catch(()=>{});
  function tone(hz,level,decay,type='sine'){
    if(level<=0)return;
    const now=context.currentTime,osc=context.createOscillator(),gain=context.createGain();
    osc.type=type;osc.frequency.value=hz;osc.connect(gain);gain.connect(output);
    gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(Math.max(level,.00015),now+.022);
    gain.gain.exponentialRampToValueAtTime(.0001,now+decay);
    osc.start(now);osc.stop(now+decay+.03);
  }
  const cues=part!=='ending'?(part==='train'
    ? [[2.88,()=>tone(140,effects*.23,.18,'triangle')],[4.3,()=>tone(196,music*.045,2.01)]]
    : [[26.58,()=>tone(136,effects*.22,.18,'triangle')],[26.69,()=>tone(320,effects*.10,.24)],[29.6,()=>tone(293.66,music*.061,2.15)]]):[
    [firstDropAt,()=>{tone(792,effects*.12,.17);tone(1211,effects*.026,.11);}],
    [firstDropAt+.63,()=>tone(523,effects*.07,.14)],
    [14.75,()=>tone(286,effects*.08,.29)],
    [15.26,()=>tone(382,effects*.06,.22)],
    [16.04,()=>tone(322,effects*.068,.2)],
  ];
  const melody=[293.66,440,392,329.63,293.66,246.94,261.63,329.63,392,440,329.63,293.66,261.63,220,246.94,293.66,261.63,196,261.63];
  if(part==='ending')melody.forEach((note,i)=>cues.push([28.5+i*1.67,()=>{
    tone(note,music*.085,1.8,'triangle');
    tone(note*2,music*.018,1.18);
    if(i%4===0)tone(note*.5,music*.047,3.1);
  }]));
  let cue=0;
  const suspend=()=>{if(context.state==='running')void context.suspend().catch(()=>{});};
  return {
    update(frame){
      rainGain.gain.setTargetAtTime((part==='ending'?frame.rain*.57:frame.ambience*.28)*effects,context.currentTime,.12);
      while(cue<cues.length&&frame.t>=cues[cue][0])cues[cue++][1]();
    },
    pause:suspend,
    resume:()=>{if(context.state==='suspended')void context.resume().catch(()=>{});},
    dispose:()=>{source.stop();void context.close().catch(()=>{});},
  };
}

import * as THREE from './three.module.min.js';
function physicalMaterial(colorValue, roughness = .68, metalness = .04, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({ color: colorValue, roughness, metalness, emissive, emissiveIntensity });
}

function addBox(parent, size, position, material, rotationY = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.y = rotationY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}


function makeBarrelRoofGeometry(width, depth, rise, segments = 28) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let index = 0; index <= segments; index += 1) {
    const t = index / segments;
    const x = -width / 2 + width * t;
    const y = Math.sin(t * Math.PI) * rise;
    positions.push(x, y, -depth / 2, x, y, depth / 2);
    uvs.push(t, 0, t, 1);
  }
  for (let index = 0; index < segments; index += 1) {
    const a = index * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // 上面から見た時に表面になる頂点順。逆順だと屋根が透明に欠け、
    // 駅全体が平らな箱に見えてしまう。
    indices.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addBarrelRoofGrid(group, centerX, centerY, centerZ, width, depth, rise, material) {
  const makeArc = z => {
    const points = [];
    for (let index = 0; index <= 24; index += 1) {
      const t = index / 24;
      points.push(new THREE.Vector3(
        centerX - width / 2 + width * t,
        centerY + Math.sin(t * Math.PI) * rise + .45,
        z,
      ));
    }
    const rib = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, .65, 8, false),
      material,
    );
    rib.castShadow = true;
    group.add(rib);
  };
  [-.5, -.25, 0, .25, .5].forEach(rate => makeArc(centerZ + depth * rate));
  [-.36, -.18, 0, .18, .36].forEach(rate => {
    const x = centerX + width * rate;
    const t = rate + .5;
    const y = centerY + Math.sin(t * Math.PI) * rise + .45;
    addBox(group, [1.1, 1.1, depth], [x, y, centerZ], material);
  });
}


function addStationFinial(group, x, y, z, stone, gold, height = 13) {
  addBox(group, [5.5, 3, 5.5], [x, y + 1.5, z], stone);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 2.3, height * .58, 12), gold);
  stem.position.set(x, y + 3 + height * .29, z);
  stem.castShadow = true;
  group.add(stem);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(2.25, 14, 10), gold);
  orb.position.set(x, y + height * .72, z);
  orb.castShadow = true;
  group.add(orb);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(1.5, height * .28, 10), gold);
  tip.position.set(x, y + height * .91, z);
  tip.castShadow = true;
  group.add(tip);
}


export function createStationRollingStock({openCabin=false}={}) {
  const group=new THREE.Group(),doors=[];
  const blue = physicalMaterial(0x0d63bd, .24, .54, 0x052d63, .18);
  const blueLight = physicalMaterial(0x247fd1, .24, .48, 0x07386f, .16);
  const blueDark = physicalMaterial(0x082f6d, .34, .5, 0x031633, .1);
  const gold = physicalMaterial(0xf0b63b, .2, .8, 0x704000, .14);
  const goldBright = physicalMaterial(0xffd45d, .18, .78, 0x8a4f00, .16);
  const silver = physicalMaterial(0xd7d5cb, .27, .7);
  const purple = physicalMaterial(0x782272, .3, .5, 0x2e082b, .08);
  const dark = physicalMaterial(0x17202c, .38, .62);
  const glass = physicalMaterial(0x38b9bd, .13, .3, 0x0d5f68, .58);
  const wood = physicalMaterial(0x694625, .9, .02);

  const addWheel = (x, z, radius = 4) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 2, 24), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, radius + 1.3, z);
    wheel.castShadow = true;
    group.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * .52, radius * .52, 2.35, 20), blueDark);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(x + Math.sign(x) * .18, radius + 1.3, z);
    group.add(hub);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * .64, .5, 9, 24), gold);
    rim.rotation.y = Math.PI / 2;
    rim.position.set(x + Math.sign(x) * 1.05, radius + 1.3, z);
    group.add(rim);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(radius * .15, radius * .15, 2.7, 14), goldBright);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(x + Math.sign(x) * 1.18, radius + 1.3, z);
    group.add(axle);
  };
  const addTrainWindow = (x, y, z, width = 7.2, height = 7.2) => {
    const outward = Math.sign(x) || 1;
    addBox(group, [1, height + 2.2, width + 2.2], [x, y, z], blueDark);
    addBox(group, [1.16, height, width], [x + outward * .18, y, z], glass);
    [-1, 1].forEach(side => {
      addBox(group, [1.35, height + 1.2, .65], [x + outward * .34, y, z + side * width / 2], gold);
    });
    addBox(group, [1.35, .65, width + 1.25], [x + outward * .34, y + height / 2, z], gold);
    addBox(group, [1.35, .65, width + 1.25], [x + outward * .34, y - height / 2, z], gold);
    addBox(group, [1.42, .5, width - .5], [x + outward * .42, y, z], silver);
  };
  const addSideCrest = (x, y, z, scale = 1) => {
    const outward = Math.sign(x) || 1;
    const crestX = x + outward * .74;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2 * scale, .5 * scale, 9, 28), goldBright);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(crestX, y, z);
    group.add(ring);
    const stem = addBox(group, [.8 * scale, 6.7 * scale, .7 * scale], [crestX + outward * .08, y - .25 * scale, z], goldBright);
    stem.rotation.x = -.03;
    [-1, 1].forEach(side => {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1.45 * scale, 14, 9), goldBright);
      leaf.scale.set(.5, 1.15, .7);
      leaf.position.set(crestX + outward * .12, y + .8 * scale, z + side * 2.05 * scale);
      leaf.rotation.x = side * .72;
      group.add(leaf);
    });
    const crownLeaf = new THREE.Mesh(new THREE.SphereGeometry(1.55 * scale, 14, 9), goldBright);
    crownLeaf.scale.set(.5, 1.35, .7);
    crownLeaf.position.set(crestX + outward * .12, y + 2.25 * scale, z);
    group.add(crownLeaf);
  };
  const addCar = (z, length, rearCar = false) => {
    // 青い車体、濃紺の腰板、金の骨組み、銀縁の丸屋根を原画どおり積層。
    const boarding = openCabin && !rearCar;
    const center = z - length * .11;
    const half = 6.18, innerFace = 11.98, floorY = 10.6, headY = 23.36;
    function panel(width, bottom, top, material, extra = 0) {
      const start = z - (length + extra) / 2, end = z + (length + extra) / 2;
      const left = center - half, right = center + half;
      addBox(group,[width,top-bottom,left-start],[0,(bottom+top)/2,(start+left)/2],material);
      addBox(group,[width,top-bottom,end-right],[0,(bottom+top)/2,(right+end)/2],material);
    }
    if (boarding) {
      panel(24,6,24,blue);
      addBox(group,[24,24-headY,2*half],[0,(24+headY)/2,center],blue);
      addBox(group,[24,.38,2*half],[0,floorY-.19,center],wood);
      addBox(group,[.25,headY-floorY,2*half],[-innerFace,(headY+floorY)/2,center],blueDark);
      for(const side of [-1,1]){
        const leaf=new THREE.Group(); leaf.name='station-passenger-door';group.add(leaf);
        leaf.position.set(innerFace-.38,0,center+side*half/2); doors.push({leaf,side,center,half});
        addBox(leaf,[.26,headY-floorY,half],[0,(headY+floorY)/2,0],blue);
        addBox(leaf,[.32,4.9,half-.9],[.13,18.8,0],gold);
        addBox(leaf,[.35,4.25,half-1.55],[.18,18.8,0],glass);
      }
    } else addBox(group, [24, 18, length], [0, 15, z], blue);
    if(boarding) {
      panel(24.8,6.85,12.15,blueDark,.5);
      addBox(group,[24.8,3.75,2*half],[0,8.725,center],blueDark);
    } else addBox(group, [24.8, 5.3, length + .5], [0, 9.5, z], blueDark);
    addBox(group, [25.7, 1.9, length + 1.2], [0, 7, z], purple);
    addBox(group, [25.9, 1.05, length + 1.5], [0, 8.25, z], gold);
    addBox(group, [25.4, .8, length + 1], [0, 23.9, z], silver);
    const roof = new THREE.Mesh(makeBarrelRoofGeometry(26, length + 2, 8), blueLight);
    roof.position.set(0, 24, z);
    roof.castShadow = true;
    group.add(roof);
    addBarrelRoofGrid(group, 0, 24, z, 26, length + 2, 8, gold);
    [-12.35, 12.35].forEach(x => {
      [-length * .34, -length * .11, length * .12].forEach(dz => { if(!boarding || x < 0 || dz !== -length*.11) addTrainWindow(x, 17, z + dz); });
      addBox(group, [1.2, 15.8, 1.35], [x + Math.sign(x) * .16, 15, z - length * .47], gold);
      addBox(group, [1.2, 15.8, 1.35], [x + Math.sign(x) * .16, 15, z + length * .47], gold);
      if (boarding && x>0) {
        for(const [a,b] of [[z-length/2+.9,center-half],[center+half,z+length/2-.9]])
          addBox(group,[1.25,.9,b-a],[x+.18,11.2,(a+b)/2],gold);
      } else addBox(group,[1.25,.9,length-1.8],[x+Math.sign(x)*.18,11.2,z],gold);
      addSideCrest(x, 16.3, z + length * .34, rearCar ? .92 : .78);
    });
    [-length * .31, length * .31].forEach(dz => {
      addWheel(-12.2, z + dz, 3.8);
      addWheel(12.2, z + dz, 3.8);
    });
    if (rearCar) {
      [-10.5, 10.5].forEach(x => [-length / 2 + 2, length / 2 - 2].forEach(dz => addStationFinial(group, x, 31, z + dz, purple, goldBright, 10)));
      [-10.5, 10.5].forEach(x => addBox(group, [1, 3.2, length - 5], [x, 34.3, z], purple));
      addBox(group, [22, 1.1, 1.1], [0, 35.6, z + length / 2 - 2], goldBright);
    }
  };

  // 後方2客車と連結蛇腹。
  addCar(30, 48, false);
  addCar(82, 48, true);
  [5, 56].forEach(z => {
    addBox(group, [20, 17, 5], [0, 15, z], dark);
    for (let y = 9; y <= 21; y += 3) addBox(group, [21, .7, 5.8], [0, y, z], silver);
  });

  // 機関室。
  addBox(group, [24, 20, 37], [0, 16, -24], blue);
  addBox(group, [24.8, 5, 37.5], [0, 9.5, -24], blueDark);
  addBox(group, [25.7, 1.2, 38], [0, 7.2, -24], gold);
  const cabRoof = new THREE.Mesh(makeBarrelRoofGeometry(26, 39, 8), blueLight);
  cabRoof.position.set(0, 26, -24);
  cabRoof.castShadow = true;
  group.add(cabRoof);
  addBarrelRoofGrid(group, 0, 26, -24, 26, 39, 8, gold);
  [-12.35, 12.35].forEach(x => {
    [-10, 3].forEach(dz => addTrainWindow(x, 18, -24 + dz, 8, 9));
    addSideCrest(x, 15.3, -8.5, .55);
    [-11, 11].forEach(dz => addWheel(x, -24 + dz, 4));
  });

  // 蒸気機関車本体。
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 43, 30), blueLight);
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 16, -62);
  boiler.castShadow = true;
  group.add(boiler);
  [-76, -64, -52, -42].forEach(z => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(9.35, .75, 10, 30), gold);
    band.position.set(0, 16, z);
    group.add(band);
  });
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(9.8, 9.8, 3.5, 30), goldBright);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 16, -84.8);
  group.add(nose);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(8.7, 8.7, 1.5, 30), blueDark);
  face.rotation.x = Math.PI / 2;
  face.position.set(0, 16, -86.9);
  group.add(face);
  const starShape = new THREE.Shape();
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 ? 2.6 : 5.4;
    const angle = -Math.PI / 2 + index * Math.PI / 5;
    const sx = Math.cos(angle) * radius;
    const sy = Math.sin(angle) * radius;
    if (!index) starShape.moveTo(sx, sy); else starShape.lineTo(sx, sy);
  }
  starShape.closePath();
  const star = new THREE.Mesh(new THREE.ShapeGeometry(starShape), gold);
  star.position.set(0, 16, -87.8);
  group.add(star);
  [-12.3, 12.3].forEach(x => [-75, -62, -49].forEach(z => addWheel(x, z, z === -62 ? 5.6 : 4.7)));
  [-12.8, 12.8].forEach(x => addBox(group, [1.6, 1.8, 34], [x, 7, -62], gold));
  // 原画の側面にある金の蒸気管と連結ロッド。
  [-1, 1].forEach(side => {
    addBox(group, [1.25, 1.25, 38], [side * 10.05, 13, -62], goldBright);
    const rod = addBox(group, [1.35, 1.25, 31], [side * 13.25, 6.2, -62], goldBright);
    rod.rotation.x = side * .018;
  });

  // 煙突、蒸気ドーム、前照灯、カウキャッチャー。
  const chimneyStem = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.3, 13, 18), gold);
  chimneyStem.position.set(0, 30, -70);
  chimneyStem.castShadow = true;
  group.add(chimneyStem);
  const chimneyTop = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 3.2, 5.5, 18), goldBright);
  chimneyTop.position.set(0, 38, -70);
  group.add(chimneyTop);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.7, 7, 18), gold);
  dome.position.set(0, 29, -52);
  group.add(dome);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(3.2, 18, 12), physicalMaterial(0xffe58d, .18, .1, 0xffb126, 2.2));
  lamp.position.set(0, 24, -86.8);
  group.add(lamp);
  const catcherBase = addBox(group, [28, 2.2, 12], [0, 4.2, -94], gold);
  catcherBase.rotation.x = -.16;
  for (let x = -12; x <= 12; x += 4) {
    const bar = addBox(group, [2, 1.8, 13], [x, 5.2, -95], x % 8 === 0 ? blueLight : blueDark);
    bar.rotation.x = -.42;
  }
  group.name='imasora-walk-passenger-train';
  return {group, setDoorOpening(fraction){
    for(const {leaf,side,center,half} of doors) leaf.position.z=center+side*half*(.5+THREE.MathUtils.clamp(fraction,0,1));
  }};
}

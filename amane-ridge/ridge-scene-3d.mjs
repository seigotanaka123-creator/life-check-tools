import * as T from '../assets/three.module.min.js';
import {buildMatureStarCharacter360,keepStoryPalmClose} from '../assets/imasora-character-360.js';
import {RIDGE_FIELD,WIDTH,HEIGHT,DEPTH,SOIL,STONE,SAND,SUPPORT,BEDROCK,START,solid,cellId,drillDirection,ESCAPE_LAYOUT,escapeLavaAt,escapeWaterAt,MINE_LAYOUT,ORE} from './ridge-terrain-3d.mjs?v=121p6';


function addEscapeScenery(scene){
 const root=new T.Group();
 const h=ESCAPE_LAYOUT.hinge;
 const pivot=new T.Group();pivot.position.set(h.x,h.y,h.z);root.add(pivot);
 const basalt=new T.MeshStandardMaterial({vertexColors:true,color:0x8d8077,roughness:.93});
 const slab=new T.BoxGeometry(h.length,h.thickness,h.width,20,3,9);
 const vertices=slab.attributes.position,colors=[];
 for(let i=0;i<vertices.count;i++){
  const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
  const mineral=.62+.21*Math.sin(y*15+x*2.1+Math.sin(z*3)*1.4)+.17*random(x,y,z);
  colors.push(.91*mineral,.83*mineral,.81*mineral);
 }
 slab.setAttribute('color', new T.Float32BufferAttribute(colors,3));
 const hilt=new T.Mesh(slab,basalt);
 hilt.position.set(h.length/2,-h.thickness/2,0);pivot.add(hilt);
 const axle=new T.Mesh(new T.CylinderGeometry(.26,.26,3.58,16),
  new T.MeshStandardMaterial({color:0x60534b,roughness:.58,metalness:.42}));
 axle.position.set(h.x,h.y-.18,h.z);axle.rotation.x=Math.PI/2;root.add(axle);
 const rim=new T.MeshStandardMaterial({color:0x544c3b,roughness:.62});
 const amber=new T.MeshStandardMaterial({color:0xffd5a0,emissive:0xf6a34c,emissiveIntensity:1.8});
 const cyan=new T.MeshStandardMaterial({color:0x42afb6,emissive:0x146d85,emissiveIntensity:.85});
 const add=(width,height,depth,mat,x,y,z)=>{
  const mesh=new T.Mesh(new T.BoxGeometry(width,height,depth),mat);mesh.position.set(x,y,z);root.add(mesh);
 };
 for(const z of [5.2,11.8]){
  add(.46,3.6,.28,rim,49,11.75,z);
  add(.22,2.9,.145,amber,48.75,11.82,z);
 }
 add(.46,.28,6.88,rim,49,13.52,8.5);
 add(.28,.12,6.60,amber,48.75,13.53,8.5);
 add(.17,.15,.62,amber,17.8,11.6,11.89);
 add(.43,.15,.18,cyan,26.7,5.85,5.93);
 // Amber along the sill marks the dry side opening above the blue seal.
 const side=ESCAPE_LAYOUT.shoulder;
 for(const x of [side.x0+.13,side.x1-.13])add(.16,.51,.17,amber,x,side.floor+.32,side.z+.13);
 for(const [x,,y] of side.steps)
  add(.17,.12,.56,amber,x+.09,y+.071,13.82);
 const ledgeLight=new T.PointLight(0xffbd76,6.6,7);
 ledgeLight.position.set(24.5,7.74,10.2);root.add(ledgeLight);
 const exitLight=new T.PointLight(0xffc477,13,10);
 exitLight.position.set(48.7,12.2,8.5);root.add(exitLight);
 const waterLight=new T.PointLight(0x57c7ff,6,8);
 waterLight.position.set(26.1,5.8,6.1);root.add(waterLight);
 const lavaInk=new T.MeshStandardMaterial({color:0xff7031,emissive:0xef4618,emissiveIntensity:1.35,roughness:.53});
 const waterInk=new T.MeshStandardMaterial({color:0x2da9b8,emissive:0x134f68,emissiveIntensity:.5,
  roughness:.3,metalness:.12,transparent:true,opacity:.77,depthWrite:false});
 const streamClock={value:0};
 waterInk.onBeforeCompile=shader=>{
  shader.uniforms.streamClock=streamClock;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec2 vStream;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvStream=(instanceMatrix*vec4(transformed,1.0)).xz;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec2 vStream;uniform float streamClock;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    float wave=.5+.5*sin(vStream.x*2.9-streamClock*6.7+sin(vStream.y*5.8+streamClock*.8)*.64);
    diffuseColor.rgb=diffuseColor.rgb*(.90+.16*wave)+pow(wave,15.0)*vec3(.10,.18,.19);`);
 };
 const cube=new T.BoxGeometry(1,1,1),surface=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
 const lava=new T.InstancedMesh(cube,lavaInk,650),water=new T.InstancedMesh(surface,waterInk,70);
 lava.frustumCulled=water.frustumCulled=false;water.renderOrder=1;root.add(lava,water);
 const hot=new T.PointLight(0xff632e,9,9);
 root.add(hot);
 const mistCanvas=document.createElement('canvas');mistCanvas.width=mistCanvas.height=64;
 const ctx=mistCanvas.getContext('2d'),soft=ctx.createRadialGradient(32,32,3,32,32,32);
 soft.addColorStop(0,'#ffffffce');soft.addColorStop(1,'#ffffff00');
 ctx.fillStyle=soft;ctx.fillRect(0,0,64,64);
 const mist=new T.CanvasTexture(mistCanvas);
 const steam=Array.from({length:7},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:mist,color:0xc9d7e2,transparent:true,depthWrite:false}));
  root.add(sprite);return sprite;
 });
 const cell=new T.Object3D(),color=new T.Color();
 const place=(mesh,index,x,y,z,w,height)=>{
  cell.position.set(x,y,z);cell.scale.set(w,height,1);
  cell.updateMatrix();mesh.setMatrixAt(index,cell.matrix);
 };
 function draw(s){
  root.visible=Boolean(s.escape);
  if(!s.escape)return;
  const e=s.escape;
  streamClock.value=s.time;
  pivot.rotation.z=-e.angle;
  let lavaCells=0,waterCells=0;
  for(const lower of [false,true]){
   const region=lower?ESCAPE_LAYOUT.lower:ESCAPE_LAYOUT.upper;
   const from=lower?ESCAPE_LAYOUT.hinge.x:1,front=lower?e.lowerLava:e.lavaX;
   for(let x=Math.floor(from);x<front;x++)for(let z=region.z0;z<region.z1;z++){
    const first=Math.max(x,from),last=Math.min(x+1,front),middle=(first+last)/2;
    const height=escapeLavaAt(s,middle,z+.5,lower);
    if(height===null||last-first<=.003)continue;
    place(lava,lavaCells,middle,height-.15,z+.5,last-first,.30);
    const hue=.038+Math.sin(x*1.59+z*2.42-s.time*3.7)*.016;
    color.setHSL(hue,.94,.43+.15*random(x,0,z));
    lava.setColorAt(lavaCells++,color);
   }
  }
  const stream=ESCAPE_LAYOUT.stream;
  for(let x=stream.x;x<e.waterFront;x++)for(let z=stream.z0;z<stream.z1;z++){
   const w=Math.min(1,e.waterFront-x),y=escapeWaterAt(s,x+w/2,z+.5);
   if(y===null||w<=.003||solid(s,x,Math.floor(y),z))continue;
   place(water,waterCells++,x+w/2,y,z+.5,w,1);
  }
  lava.count=lavaCells;water.count=waterCells;
  lava.instanceMatrix.needsUpdate=water.instanceMatrix.needsUpdate=true;
  if(lava.instanceColor)lava.instanceColor.needsUpdate=true;
  for(const [i,sprite] of steam.entries()){
   sprite.visible=e.cooled;
   if(!sprite.visible)continue;
   const age=(s.time*.77+i/steam.length)%1;
   const scale=.28+age*.85;
   sprite.position.set(e.lowerLava+.24+age*.45,4.42+2.15*age,6.35+random(i,2,0)*2.25);
   sprite.scale.set(scale,scale,1);
   sprite.material.opacity=.30*Math.sin(Math.PI*age);
  }
  const atWater=e.released?e.waterFront:26;
  waterLight.position.set(Math.min(32,atWater),Math.min(9,e.waterHeight+.8),7.4);
  waterLight.intensity=e.released?8+Math.sin(s.time*3)*.7:5;
  const lower=s.player.y<8.9&&e.lavaX>=h.x&&e.angle>.5;
  hot.position.set(lower?e.lowerLava:e.lavaX,lower?5.2:10.7,s.player.z);
  hot.intensity=e.cooled&&lower?2.2:8+Math.sin(s.time*11)*1.25;
 }
 scene.add(root);return draw;
}

function addMineScenery(scene){
 const h=MINE_LAYOUT.hinge;
 const pivot=new T.Group();
 pivot.position.set(h.x,h.y,h.z);
 scene.add(pivot);
 const rock=new T.Mesh(new T.BoxGeometry(h.length,h.thickness,h.width),
  new T.MeshStandardMaterial({color:0x79716e,roughness:.93}));
 rock.position.set(h.length/2,-h.thickness/2,0);
 pivot.add(rock);
 // Mineral bands are on the rock faces and turn with the slab.
 const mineral=new T.MeshStandardMaterial({color:0xac8669,roughness:.89});
 for(const side of [-1,1])for(let i=0;i<3;i++){
  const seam=new T.Mesh(new T.BoxGeometry(h.length*(.56+i*.14),.025,.012),mineral);
  seam.position.set(h.length*.48,-.1-i*.15,side*h.width/2);
  seam.rotation.z=(i-1)*.016;
  pivot.add(seam);
 }
 const clock={value:0};
 function ink(color,emissive,roughness,hot){
  const material=new T.MeshStandardMaterial({color,emissive,emissiveIntensity:hot?1.36:.14,roughness,
   transparent:!hot,opacity:hot?1:.85,depthWrite:hot,metalness:hot?.08:.18,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
   shader.uniforms.uMineTime=clock;
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vMineLiquid;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvMineLiquid=transformed;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
    '#include <common>\nvarying vec3 vMineLiquid; uniform float uMineTime;')
    .replace('#include <color_fragment>',`#include <color_fragment>
     vec3 p=vMineLiquid;
     float ripple=.5+.5*sin(p.x*7.6+p.z*4.8-uMineTime*7.+sin(p.z*9.-p.x*4.)*.65);
     float bands=.5+.5*sin(p.x*2.8-p.z*8.2+uMineTime*4.8+sin(p.x*9.)*.45);
     diffuseColor.rgb=(.68+.30*bands)*diffuseColor.rgb+pow(ripple,11.)*vec3(.15,.17,.17);
    `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     totalEmissiveRadiance*=.42+.44*bands+.70*pow(ripple,8.);
    `);
  };
  return material;
 }
 const water=new T.Mesh(new T.BufferGeometry(),ink(0x418c9c,0x153e4c,.24,false));
 const lava=new T.Mesh(new T.BufferGeometry(),ink(0xa5431a,0xd62c08,.43,true));
 scene.add(water,lava);
 water.renderOrder=1;
 const hotLight=new T.PointLight(0xff592e,7.7,12,1.6);
 const waterLight=new T.PointLight(0x71d1f1,2.2,9,1.6);
 scene.add(hotLight,waterLight);
 const plume=document.createElement('canvas');plume.width=plume.height=64;
 const context=plume.getContext('2d');
 const vapor=context.createRadialGradient(32,32,3,32,32,30);
 vapor.addColorStop(0,'#f0f4ffa6');vapor.addColorStop(1,'#f0f4ff00');
 context.fillStyle=vapor;context.fillRect(0,0,64,64);
 const vaporMap=new T.CanvasTexture(plume);
 const steam=Array.from({length:4},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:vaporMap,transparent:true,depthWrite:false}));
  sprite.renderOrder=2;scene.add(sprite);return sprite;
 });
 let lastTick=-1,lastMine=null;
 function put(mesh,field,s){
  const points=[];
  const quad=(a,b,c,d)=>points.push(...a,...b,...c,...a,...c,...d);
  const size=(x,y,z)=>x>=0&&x<WIDTH&&z>=0&&z<DEPTH?((field.get(cellId(x,y,z))??0)*.25):0;
  for(const [id,amount] of field){
   const x=id%WIDTH,y=Math.floor(id/(WIDTH*DEPTH)),z=Math.floor(id/WIDTH)%DEPTH;
   if(solid(s,x,y,z))continue;
   const high=y+amount*.25;
   // Adjacent fluid cells share edges. Rock hides buried faces, and only
   // exposed drops get a vertical sheet.
   if(!size(x,y+1,z))quad([x,high,z],[x,high,z+1],[x+1,high,z+1],[x+1,high,z]);
   for(const [dx,dz,ax,az,bx,bz] of [
    [-1,0,x,z,x,z+1],[1,0,x+1,z+1,x+1,z],
    [0,-1,x+1,z,x,z],[0,1,x,z+1,x+1,z+1],
   ]){
    if(solid(s,x+dx,y,z+dz))continue;
    const neighboring=size(x+dx,y,z+dz),low=y+neighboring;
    if(low<high)quad([ax,low,az],[bx,low,bz],[bx,high,bz],[ax,high,az]);
   }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.computeVertexNormals();
  mesh.geometry.dispose();
  mesh.geometry=geometry;
 }
 return s=>{
  const m=s.mine;
  pivot.rotation.z=-m.angle;
  clock.value=s.time;
  for(const [i,sprite] of steam.entries()){
   const cooling=m.lastCooling,age=cooling?s.time-cooling.at-i*.09:-1;
   sprite.visible=age>=0&&age<.92;
   if(!sprite.visible)continue;
   sprite.position.set(cooling.x+.4+i*.07,cooling.y+1+age*(1.35+i*.19),cooling.z+.5+(i-1.5)*.16);
   sprite.scale.setScalar(.38+age*1.27);
   sprite.material.opacity=Math.sin(age/.92*Math.PI)*.48;
  }
  if(m===lastMine&&m.liquidTick===lastTick)return;
  lastMine=m;lastTick=m.liquidTick;
  put(water,m.water,s);put(lava,m.lava,s);
  hotLight.visible=m.lavaStarted;
  const {x,y,z}=MINE_LAYOUT.heat;
  hotLight.position.set(x+.5,y+1.25,z+.5);
  waterLight.visible=m.waterStarted;
  const source=MINE_LAYOUT.spring;
  waterLight.position.set(source.x-.1,source.y+1.4,source.z+.5);
 };
}

const colors=[0,0xae7256,0x656578,0xe9b47b,0xb98357,0x3c515d,0x538691,0xb97451].map(value=>new T.Color(value));
const clamp=T.MathUtils.clamp,blend=T.MathUtils.lerp;
const random=(x,y,z)=>{const n=Math.sin(x*119.7+y*57.9+z*89.5)*23897.77;return n-Math.floor(n);};
const faces=[
 {side:[-1,0,0],corners:[[0,0,1],[0,1,1],[0,1,0],[0,0,0]],shade:.80},
 {side:[1,0,0],corners:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]],shade:.84},
 {side:[0,-1,0],corners:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],shade:.64},
 {side:[0,1,0],corners:[[0,1,1],[1,1,1],[1,1,0],[0,1,0]],shade:1.05},
 {side:[0,0,-1],corners:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]],shade:.86},
 {side:[0,0,1],corners:[[1,0,1],[1,1,1],[0,1,1],[0,0,1]],shade:.91},
];
export function createRidgeScene(renderer,{escape=false,mine=false,mineCamera=null,decorate=null,field=RIDGE_FIELD,drillFeedback=false}={}){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(51,1,.035,270);
 const {width,depth,height}=field;
 const mineView=mine||Boolean(mineCamera);
 renderer.outputColorSpace=T.SRGBColorSpace;
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.06;
 scene.background=new T.Color(0x0c1323);
 new T.TextureLoader().load(new URL('../assets/amane-night-sky.webp',import.meta.url).href,texture=>{
  texture.colorSpace=T.SRGBColorSpace;
  texture.mapping=T.EquirectangularReflectionMapping;
  scene.background=texture;
 });
 scene.add(new T.HemisphereLight(0xe6e6ff,0x706263,1.35));
 const light=new T.DirectionalLight(0xffe0c5,2.47);
 light.position.set(-9,21,10);
 scene.add(light);
 const lantern=new T.PointLight(0xffe1b2,4.4,10,1.3);
 scene.add(lantern);
 const drawEscape=escape?addEscapeScenery(scene):null;
 const drawMine=mine?addMineScenery(scene):null;
 if(escape||mine)scene.fog=new T.FogExp2(0x241c29,mine?.048:.033);

 const gravel=new Uint8Array(128*128*4);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const a=x*Math.PI/64,b=y*Math.PI/64;
  const layering=Math.sin(5*b+a+Math.sin(2*a)*.94)*14+Math.sin(13*b+Math.sin(3*a-4*b)*1.4)*10;
  const lightness=190+random(x,y,3)*28+layering+10*Math.sin(8*a-9*b);
  const i=(y*128+x)*4;
  gravel.set([lightness,lightness,lightness,255],i);
 }
 const grain=new T.DataTexture(gravel,128,128);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.generateMipmaps=true;
 grain.minFilter=T.LinearMipmapLinearFilter;
 grain.magFilter=T.LinearFilter;
 grain.needsUpdate=true;
 const earthMaterial=new T.MeshStandardMaterial({vertexColors:true,map:grain,bumpMap:grain,bumpScale:.11,roughness:.94});
 earthMaterial.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 vRidgeStone;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvRidgeStone=position;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
    varying vec3 vRidgeStone;
    float ridgeHash(vec3 p){
     p=fract(p*.3183099+.1)*17.;
     return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
    }
    float ridgeStone(vec3 p){
     vec3 i=floor(p),f=fract(p);
     f=f*f*(3.-2.*f);
     return mix(mix(mix(ridgeHash(i),ridgeHash(i+vec3(1.,0.,0.)),f.x),
                    mix(ridgeHash(i+vec3(0.,1.,0.)),ridgeHash(i+vec3(1.,1.,0.)),f.x),f.y),
                mix(mix(ridgeHash(i+vec3(0.,0.,1.)),ridgeHash(i+vec3(1.,0.,1.)),f.x),
                    mix(ridgeHash(i+vec3(0.,1.,1.)),ridgeHash(i+vec3(1.,1.,1.)),f.x),f.y),f.z);
    }`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 p=vRidgeStone;
    float stone=ridgeStone(p*vec3(1.3,3.7,1.1));
    float fractures=ridgeStone(p*vec3(4.4,8.9,4.4));
    float vein=abs(sin(p.y*6.8+p.x*.43+p.z*.67+stone*3.2));
    diffuseColor.rgb*=.82+.31*stone+.16*fractures;
    diffuseColor.rgb+=vec3(.046,.033,.023)*(1.-smoothstep(.026,.18,vein))*(.36+.64*fractures);
   `);
 };
 const sections=[];
 const wide=width!==WIDTH||depth!==DEPTH;
 const sectionWidth=wide?12:width,sectionDepth=wide?12:depth;
 for(let z=0;z<depth;z+=sectionDepth)for(let x=0;x<width;x+=sectionWidth){
  const mesh=new T.Mesh(new T.BufferGeometry(),earthMaterial);
  sections.push({mesh,x0:x,x1:Math.min(x+sectionWidth,width),z0:z,z1:Math.min(z+sectionDepth,depth)});
  scene.add(mesh);
 }
 const drawDecoration=decorate?.(scene,earthMaterial);

 const distantWidth=width>220?width+180:220;
 const distant=new T.PlaneGeometry(distantWidth,180,Math.ceil(56*distantWidth/220),48);
 distant.rotateX(-Math.PI/2);distant.translate(width/2-4,0,depth/2-.5);
 const positions=distant.attributes.position,keep=[];
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),z=positions.getZ(i);
  const distance=Math.max(-x,x-width,-z,z-depth);
  const shoulders=T.MathUtils.smoothstep(distance,8,29)*(1-T.MathUtils.smoothstep(distance,46,89));
  const valley=Math.abs(Math.sin(x*.088-z*.093+Math.sin(z*.21)*.59));
  const height=shoulders*(.8+T.MathUtils.smoothstep(valley,.44,.91)*9.2);
  positions.setY(i,-.38+height+Math.cos(z*.15-x*.09)*.51);
 }
 for(let i=0;i<distant.index.count;i+=3){
  const tri=[distant.index.getX(i),distant.index.getX(i+1),distant.index.getX(i+2)];
  if(tri.some(k=>positions.getX(k)>-1&&positions.getX(k)<width+1&&positions.getZ(k)>-1&&positions.getZ(k)<depth+1))continue;
  keep.push(...tri);
 }
 distant.setIndex(keep);distant.computeVertexNormals();
 scene.add(new T.Mesh(distant,new T.MeshStandardMaterial({color:0x78534e,map:grain,roughness:1})));

 const shape=new T.BoxGeometry(.98,.98,.98),sand=new T.InstancedMesh(shape,
  new T.MeshStandardMaterial({color:colors[SAND],map:grain,roughness:1}),500);
 sand.instanceMatrix.setUsage(T.DynamicDrawUsage);sand.frustumCulled=false;sand.count=0;
 scene.add(sand);
 const dust=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({color:0xffffff}),125);
 dust.instanceMatrix.setUsage(T.DynamicDrawUsage);dust.frustumCulled=false;dust.count=0;
 scene.add(dust);
 const reticle=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.036,1.036,1.036)),
  new T.LineBasicMaterial({color:0xffdfa1,depthWrite:false,transparent:true,opacity:.9}));
 reticle.renderOrder=2;
 scene.add(reticle);

 const actor=new T.Group(),character=buildMatureStarCharacter360('white-michi-road-saber-ren');
 actor.rotation.order='YXZ';
 const bounds=new T.Box3().setFromObject(character),size=1.15/bounds.getSize(new T.Vector3()).y;
 character.scale.setScalar(size);character.position.y=-bounds.min.y*size-.6;
 actor.add(character);scene.add(actor);
 const feet=(character.userData.feet??[]).map(foot=>({foot,y:foot.position.y,z:foot.position.z}));

 // The existing palm stays on the body. The tool pivots around the grip inside it.
 const [holdingHand,freeHand]=character.userData.hands;
 const freeHandRest=freeHand?.position.clone();
 holdingHand.position.z+=.028/size;
 keepStoryPalmClose(character,holdingHand);
 character.traverse(part=>part.layers.set(1));
 holdingHand.layers.set(0);

 const drill=new T.Group();
 drill.position.copy(holdingHand.position).multiplyScalar(size).add(character.position);
 drill.position.x-=.031;
 drill.position.z+=.016;
 actor.add(drill);
 const drillRestZ=drill.position.z,palmRestZ=holdingHand.position.z;
 const drillRestY=drill.position.y,palmRestY=holdingHand.position.y;
 const drillRestX=drill.position.x,palmRestX=holdingHand.position.x;

 const dark=new T.MeshStandardMaterial({color:0x263842,roughness:.55});
 const steel=new T.MeshStandardMaterial({color:0x82b7be,metalness:.55,roughness:.34});
 const trim=new T.MeshStandardMaterial({color:0xebbc71,roughness:.45});
 const grip=new T.Mesh(new T.CylinderGeometry(.052,.053,.216,14),dark);
 const gripEnd=new T.Mesh(new T.CylinderGeometry(.064,.064,.028,14),trim);
 gripEnd.position.y=-.112;
 drill.add(grip,gripEnd);

 const barrel=new T.Group();
 barrel.position.set(0,.12,.07);
 drill.add(barrel);
 function alongBarrel(parent,geometry,material,z){
  const mesh=new T.Mesh(geometry,material);
  mesh.rotation.x=Math.PI/2;
  mesh.position.z=z;
  parent.add(mesh);
  return mesh;
 }
 alongBarrel(barrel,new T.CylinderGeometry(.114,.124,.32,16),dark,.114);
 alongBarrel(barrel,new T.CylinderGeometry(.119,.119,.065,16),trim,.286);
 const chuck=new T.Group();
 chuck.position.z=.31;
 barrel.add(chuck);
 alongBarrel(chuck,new T.ConeGeometry(.108,.34,16),steel,.185);
 if(drillFeedback){
  for(const phase of [0,Math.PI]){
   const points=Array.from({length:32},(_,i)=>{
    const t=.08+i/31*.79, angle=phase+t*Math.PI*3.4, radius=.108*(1-t);
    return new T.Vector3(Math.cos(angle)*radius,Math.sin(angle)*radius,.015+t*.34);
   });
   const flute=new T.TubeGeometry(new T.CatmullRomCurve3(points),32,.009,5,false);
   chuck.add(new T.Mesh(flute,dark));
  }
 }else{
  for(const [radius,z] of [[.096,.059],[.066,.143],[.039,.225]]){
   const ridge=new T.Mesh(new T.TorusGeometry(radius,.011,7,20),dark);
   ridge.rotation.y=.12;
   ridge.position.z=z;
   chuck.add(ridge);
  }
 }

 const transform=new T.Object3D(),tone=new T.Color(),follows=new T.Vector3(),desired=new T.Vector3(),probe=new T.Vector3(),look=new T.Vector3();
 const grains=[],veinColor=new T.Color(0xe7b46b);
 let revision=-1,terrainState=null,lastCut=0,lastLand=0,viewDistance=4.6,bitSpeed=0;

 function rebuild(s,{mesh,x0,x1,z0,z1}){
  const points=[],normal=[],rgb=[],uv=[];
  const visible=(x,y,z)=>x<0||x>=width||z<0||z>=depth||y<0||y>=height?0:
   s.falls.has(cellId(x,y,z,field))?0:s.grid[cellId(x,y,z,field)];
  for(let y=0;y<height;y++)for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++){
   const type=visible(x,y,z);
   if(!type)continue;
   const cracked=s.cracks.has(cellId(x,y,z,field));
   for(const {side,corners,shade} of faces){
    if(visible(x+side[0],y+side[1],z+side[2]))continue;
    const tint=type===SOIL?s.soilTintAt?.(x,y,z,side):null;
    for(const part of [0,1,2,0,2,3]){
     const [ix,iy,iz]=corners[part],wx=x+ix,wz=z+iz;
     const wy=iy===0&&type===SOIL?(s.soilBaseAt?.(x,y,z)??y):y+iy;
     const seam=wy*3.32+Math.sin(wx*.23+wz*.27)*1.1+wx*.14;
     const layering=.85+.18*Math.sin(seam)+random(wx,wy,wz)*.088;
     tone.copy(colors[type]).multiplyScalar(shade*layering*(cracked?1.25:1));
     if(tint){tone.r*=tint[0];tone.g*=tint[1];tone.b*=tint[2];}
     if(mine&&type===ORE)tone.lerp(veinColor,random(wx,wy,wz)>.48?.58:.19);
     normal.push(...side);rgb.push(tone.r,tone.g,tone.b);points.push(wx,wy,wz);
     uv.push((side[0]?wz:wx)*.32,(side[1]?wz:wy)*.32);
    }
   }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  mesh.geometry.dispose();mesh.geometry=geometry;
 }
 function updateTerrain(s){
  const changes=s.terrainChanges;
  for(const section of sections){
   if(s!==terrainState||!changes?.length||changes.some(change=>
    change.x0<=section.x1&&change.x1>=section.x0&&change.z0<=section.z1&&change.z1>=section.z0))
    rebuild(s,section);
  }
  if(changes)changes.length=0;
  terrainState=s;revision=s.revision;
 }
 function spawn(x,y,z,type,count){
  for(let i=0;i<count;i++){
   if(grains.length===125)grains.shift();
   grains.push({x:x+(Math.random()-.5)*.6,y:y+(Math.random()-.5)*.5,z:z+(Math.random()-.5)*.6,
    vx:(Math.random()-.5)*3.1,vy:Math.random()*3,vz:(Math.random()-.5)*3.2,age:0,
    radius:.028+Math.random()*.077,type});
  }
 }
 function captureCamera(s,dt,dir){
  const wall=(x,y,z)=>s.workGeometryAt?.(x,y,z)||solid(s,Math.floor(x),Math.floor(y),Math.floor(z));
  const p=s.player,under=wall(p.x,p.y+1.1,p.z);
  const anchorY=p.y+.32;
  follows.set(p.x,anchorY,p.z);
  const failure=s.puzzle?.outcome;
  const collapseAge=failure?.roof?.length?s.time-failure.time:null;
  const lowView=collapseAge===null?0:clamp(collapseAge*3.8,0,1);
  const baseYaw=mineCamera?.yaw??0,basePitch=mineCamera?.pitch??.58;
  const towardCut=Math.atan2(Math.sin(p.yaw-baseYaw),Math.cos(p.yaw-baseYaw));
  const yaw=baseYaw+towardCut*lowView,pitch=blend(basePitch,.12,lowView);
  const cx=Math.cos(yaw),cz=Math.sin(yaw),horizontal=Math.cos(pitch);
  if(mineView)desired.set(-cx*horizontal,Math.sin(pitch),-cz*horizontal);
  else desired.set(-1,under?.035:.64,under?.12:.35);
  desired.normalize();
  const usualMax=mineView?(mineCamera?.preset===1?3.65:under?4.3:6.8):under?3.4:6.8;
  const distanceLimit=mineCamera?.distanceLimit?.(p)??usualMax;
  const max=blend(Math.min(usualMax,distanceLimit),3.75,lowView);
  let clear=max;
  const mouth=mineCamera?.rearWallX;
  if(mouth!==undefined&&desired.x<0)clear=Math.min(clear,Math.max(.32,(p.x-mouth)/-desired.x));
  for(let i=.26;i<clear;i+=.16){
   probe.copy(follows).addScaledVector(desired,i);
   if(wall(probe.x,probe.y,probe.z)){clear=Math.max(.32,i-.18);break;}
  }
  viewDistance=Math.min(clear,blend(viewDistance,clear,1-Math.exp(-dt*7)));
  const narrowExcavation=mineCamera?.narrowExcavation;
  const first=viewDistance<(narrowExcavation ? .76 : 1.76);
  if(narrowExcavation){
   const fov=blend(71,51,clamp((viewDistance-.76)/2.1,0,1));
   if(Math.abs(camera.fov-fov)>.1){
    camera.fov=fov;camera.updateProjectionMatrix();
   }
  }
  if(first)camera.layers.disable(1);
  else camera.layers.enable(1);
  camera.position.copy(follows).addScaledVector(desired,viewDistance);
  if(mineView){
   const ahead=mineCamera?.lookAhead??0;
   look.copy(follows);look.x+=cx*ahead;look.z+=cz*ahead;
  }
  else look.set(p.x+1.9,anchorY+(under?.03:.3),p.z);
  if(first){
   const side=Math.min(.25,.14/camera.aspect);
   if(mineView)probe.set(p.x-cx*.24,p.y+.18,p.z-cz*.24);
   else probe.set(p.x-dir.x*.48-dir.z*side,p.y+.08-dir.y*.48,p.z-dir.z*.48+dir.x*side);
   const buried=wall(probe.x,probe.y,probe.z);
   camera.position.copy(buried?follows.set(p.x,p.y+.12,p.z):probe);
   if(mineView)look.set(p.x+cx*4,p.y+.18-Math.sin(pitch)*1.3,p.z+cz*4);
   else look.set(p.x+dir.x*4,p.y+dir.y*2.65,p.z+dir.z*4);
  }
  if(collapseAge!==null){
   const pan=lowView*clamp((2.24-collapseAge)*1.25,0,1);
   look.y+=pan*2.9;
  }
  camera.lookAt(look);
 }
 function draw(s,dt,working,drillPower=working){
  if(terrainState!==s||revision!==s.revision)updateTerrain(s);
  const p=s.player,dir=drillDirection(p);
  if(lastCut!==s.cutSerial&&s.lastCut){
   lastCut=s.cutSerial;
   const {x,y,z,material}=s.lastCut;
   spawn(x+.5,y+.5,z+.5,material,material===SAND?15:10);
  }
  if(lastLand!==s.landCount&&s.lastLand){
   lastLand=s.landCount;
   const {nx,nz,y}=s.lastLand;
   spawn(nx+.5,y-.35,nz+.5,SAND,12);
  }
  if(p.slide&&Math.random()<dt*20)spawn(p.x-dir.x*.28,p.y-.43,p.z-dir.z*.28,SAND,4);
  let count=0;
  for(let i=grains.length-1;i>=0;i--){
   const particle=grains[i];particle.age+=dt;
   if(particle.age>.59){grains.splice(i,1);continue;}
   particle.vy-=dt*7;particle.x+=particle.vx*dt;particle.y+=particle.vy*dt;particle.z+=particle.vz*dt;
   const size=particle.radius*(1-particle.age);
   transform.position.set(particle.x,particle.y,particle.z);
   transform.rotation.set(particle.age*5,particle.age*7,particle.age*2);
   transform.scale.setScalar(size);transform.updateMatrix();
   dust.setMatrixAt(count,transform.matrix);dust.setColorAt(count++,colors[particle.type]);
  }
  dust.count=count;
  if(count){dust.instanceMatrix.needsUpdate=true;dust.instanceColor.needsUpdate=true;}
  count=0;
  for(const fall of s.falls.values()){
   if(count===sand.instanceMatrix.count)break;
   const t=clamp((s.time-fall.at)/(fall.until-fall.at),0,1)**2;
   transform.position.set(blend(fall.x,fall.nx,t)+.5,fall.y+.5-t,blend(fall.z,fall.nz,t)+.5);
   transform.rotation.set(0,0,0);transform.scale.setScalar(1);transform.updateMatrix();
   sand.setMatrixAt(count++,transform.matrix);
  }
  sand.count=count;if(count)sand.instanceMatrix.needsUpdate=true;
  actor.position.set(p.x,p.y,p.z);actor.rotation.y=Math.atan2(dir.x,dir.z);
  const horizontalDrill=Boolean(s.puzzle||s.excavationDrill);
  actor.rotation.x=horizontalDrill?0:working?-p.pitch*.16:p.slide?.23:0;
  const speed=Math.min(1,Math.hypot(p.vx,p.vz)/3);
  for(const [i,{foot,y,z}] of feet.entries()){
   const phase=s.time*13*speed+i*Math.PI;
   foot.position.y=y+Math.max(0,Math.sin(phase))*.06/size*speed;
   foot.position.z=z+Math.cos(phase)*.10/size*speed;
  }
  const {tilt=0,drop=0,back=0,inset=0}=s.excavationDrill?.pose??{};
  drill.rotation.set(horizontalDrill?-tilt:-p.pitch-actor.rotation.x,horizontalDrill?0:.32,0,'YXZ');
  const drawback=(s.puzzle??s.excavationDrill)?.drillDrawback??0;
  const gripBack=back+drawback*Math.cos(tilt), gripDrop=drop+drawback*Math.sin(tilt);
  drill.position.z=drillRestZ-gripBack;
  drill.position.y=drillRestY-gripDrop;
  drill.position.x=drillRestX+inset;
  holdingHand.position.z=palmRestZ-gripBack/size;
  holdingHand.position.y=palmRestY-gripDrop/size;
  holdingHand.position.x=palmRestX+inset/size;
  if(s.cartTrial){
   const pushing=Number.isFinite(p.cartGrip);
   drill.visible=!pushing;
   if(pushing){
    const gripY=(p.cartGrip-p.y-character.position.y)/size;
    holdingHand.position.set(Math.sign(palmRestX)*.34/size,gripY,.32/size);
    freeHand?.position.set(-Math.sign(palmRestX)*.34/size,gripY,.32/size);
   }else if(freeHandRest)freeHand.position.copy(freeHandRest);
  }
  if(drillFeedback){
   const targetSpeed=drillPower?(working?47:77):0;
   bitSpeed=blend(bitSpeed,targetSpeed,1-Math.exp(-dt*(drillPower?25:29)));
   chuck.rotation.z=(chuck.rotation.z+dt*bitSpeed)%(Math.PI*2);
   if(working)drill.rotation.z=Math.sin(s.time*Math.PI*40)*.021;
  }else if(working)chuck.rotation.z+=dt*36;
  reticle.visible=working&&!!s.target;
  if(reticle.visible){
   reticle.position.set(s.target.x+.5,s.target.y+.5,s.target.z+.5);
   reticle.material.color.setHex(s.target.material===BEDROCK?0x8d9cac:s.target.material===STONE?0xd4e4ff:s.target.material===SUPPORT?0xffc071:s.target.material===ORE?0xffaf68:0xffe6b0);
  }
  lantern.position.set(p.x+.16,p.y+.35,p.z);
  captureCamera(s,dt,dir);
  drawEscape?.(s);
  drawMine?.(s);
  drawDecoration?.(s,dt);
  renderer.render(scene,camera);
 }
 function resize(w,h){
  camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
 }
 function reset(){
  revision=-1;terrainState=null;lastCut=lastLand=0;viewDistance=4.6;
  bitSpeed=0;chuck.rotation.z=0;
  grains.length=0;dust.count=sand.count=0;follows.set(START.x,START.y,START.z);
 }
 return{draw,resize,reset};
}

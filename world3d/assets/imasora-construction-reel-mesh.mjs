import{createIndustrialMaterial}from'./imasora-construction-industrial-materials.mjs?v=120pn';
import{furnitureWaterParts,holdsWater}from'./imasora-construction-reel-furniture.mjs?v=120pl';
import * as T from'./three.module.min.js';
import{reelParts}from'./imasora-construction-reel.mjs?v=121rh';
import{curveParts}from'./imasora-construction-reel-curves.mjs?v=121rh';
function tileFinish(){
 const material=new T.MeshStandardMaterial({color:'#b5d5cb',roughness:.34});
 material.customProgramCacheKey=()=> 'reel-tile-floor-v1';
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 reelTilePoint; varying float reelTileTop;');
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nreelTilePoint=(instanceMatrix*vec4(position,1.)).xyz; reelTileTop=step(.5,normal.y);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 reelTilePoint; varying float reelTileTop;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 grid=reelTilePoint.xz/16.;
   vec2 edge=abs(fract(grid-.5)-.5);
   vec2 aa=min(fwidth(grid),vec2(.45))*.55;
   float joint=1.-min(smoothstep(.018,.018+aa.x+.001,edge.x),smoothstep(.018,.018+aa.y+.001,edge.y));
   float checker=mod(floor(grid.x)+floor(grid.y),2.);
   float detail=1.-smoothstep(.08,.42,max(aa.x,aa.y));
   vec3 glaze=diffuseColor.rgb*(1.+(checker-.5)*.25*detail);
   diffuseColor.rgb=mix(vec3(.52,.36,.2),mix(glaze,vec3(.26,.37,.35),.85*joint*detail),reelTileTop);
  `);
 };
 return material;
}
export function createReelMesh(parent){
 const root=new T.Group();root.name='construction-reel';parent.add(root);const cube=new T.BoxGeometry(1,1,1),pose=new T.Object3D();
 const floorMat=new T.MeshStandardMaterial({color:'#e6c792',roughness:.78}),wallMat=new T.MeshStandardMaterial({color:'#f5dfb4',roughness:.78}),glassMat=new T.MeshStandardMaterial({color:'#8ed9ec',transparent:true,opacity:.44,roughness:.15,depthWrite:false,side:T.DoubleSide}),doorMat=new T.MeshStandardMaterial({color:'#9cdbcf',roughness:.65}),ghostMat=new T.MeshBasicMaterial({color:'#8de2ca',transparent:true,opacity:.45,depthWrite:false});
 const doors=new T.InstancedMesh(cube,doorMat,256);const floors=new T.InstancedMesh(cube,floorMat,2048),glass=new T.InstancedMesh(cube,glassMat,1024);let walls=new T.InstancedMesh(cube,wallMat,16384);for(const mesh of[floors,walls,glass,doors]){mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);}
 let ghosts=new T.InstancedMesh(cube,ghostMat,16384);ghosts.count=0;ghosts.frustumCulled=false;root.add(ghosts);let last=null,disposed=false,steel=null,steelMat=null,water=null,waterMat=null,deck=null,deckMat=null,tile=null,tileMat=null,vessel=null,vesselGeometry=null,vesselMat=null,ghostVessel=null,pipe=null,pipeMat=null,ghostPipe=null,lamps=null,lampMat=null;
 const put=(mesh,i,p)=>{pose.position.set(p.x,p.y,p.z);pose.scale.set(p.w,p.h,p.d);pose.rotation.set(0,0,0);if(p.primitive==='pipe'){if(p.axis==='x'){pose.rotation.z=-Math.PI/2;pose.scale.set(p.h,p.w,p.d);}else if(p.axis==='z'){pose.rotation.x=Math.PI/2;pose.scale.set(p.w,p.d,p.h);}}pose.updateMatrix();if(p.primitive!=='pipe'){pose.matrix.elements[1]=(p.supportSlopeX??0)*p.w;pose.matrix.elements[9]=(p.supportSlopeZ??0)*p.d;}mesh.setMatrixAt(i,pose.matrix);};
 // Strong access roads contribute thousands of boards, even in a valid room.
 // Keep every collidable piece visible as the batch grows.
 function grow(mesh,index){
  if(index<mesh.instanceMatrix.count)return mesh;
  const next=new T.InstancedMesh(cube,mesh.material,mesh.instanceMatrix.count*2);
  next.frustumCulled=mesh.frustumCulled;
  next.instanceMatrix.setUsage(mesh.instanceMatrix.usage);
  next.instanceMatrix.array.set(mesh.instanceMatrix.array);
  root.remove(mesh);mesh.dispose();root.add(next);
  return next;
 }
 function putWall(index,p){walls=grow(walls,index);put(walls,index,p);}
 const rampMeshes=new Map();
 function syncRampMeshes(parts){
  const rampParts=parts.filter(part=>part.kind.startsWith('ramp-'));
  const cells=new Map();
  // Small sites use the shared wall batch. Long ramps can span the map,
  // so group their original instances for ordinary camera frustum culling.
  if(rampParts.length>=1024){
   for(const part of rampParts){
    const key=Math.floor(part.x/384)+','+Math.floor(part.z/384);
    const cell=cells.get(key);
    if(cell)cell.push(part);
    else cells.set(key,[part]);
   }
  }
  for(const [key,mesh] of rampMeshes){
   if(cells.has(key))continue;
   root.remove(mesh);
   mesh.dispose();
   rampMeshes.delete(key);
  }
  for(const [key,cell] of cells){
   let mesh=rampMeshes.get(key);
   if(!mesh){
    mesh=new T.InstancedMesh(cube,wallMat,2**Math.ceil(Math.log2(cell.length)));
    mesh.name='reel-ramp-'+key;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
   }else while(mesh.instanceMatrix.count<cell.length){
    mesh=grow(mesh,cell.length-1);
    mesh.name='reel-ramp-'+key;
   }
   cell.forEach((part,index)=>put(mesh,index,part));
   mesh.count=cell.length;
   mesh.instanceMatrix.needsUpdate=true;
   mesh.computeBoundingBox();
   mesh.boundingBox.getBoundingSphere(mesh.boundingSphere??=new T.Sphere());
   rampMeshes.set(key,mesh);
  }
  return cells.size?parts.filter(part=>!part.kind.startsWith('ramp-')):parts;
 }
 function vessels(){if(vessel)return;vesselGeometry=new T.CylinderGeometry(.5,.5,1,24,1,false);vesselMat=createIndustrialMaterial('tank',{color:0x86b8c4});vessel=new T.InstancedMesh(vesselGeometry,vesselMat,256);vessel.name='industrial-water-tanks';ghostVessel=new T.InstancedMesh(vesselGeometry,ghostMat,256);ghostVessel.name='industrial-water-tank-preview';for(const m of[vessel,ghostVessel]){m.count=0;m.frustumCulled=false;root.add(m);}}
 function pipes(){if(pipe)return;vessels();pipeMat=createIndustrialMaterial('steel',{color:0x59a5b6});pipe=new T.InstancedMesh(vesselGeometry,pipeMat,2048);pipe.name='industrial-water-pipes';ghostPipe=new T.InstancedMesh(vesselGeometry,ghostMat,2048);ghostPipe.name='industrial-water-pipe-preview';for(const m of[pipe,ghostPipe]){m.count=0;m.frustumCulled=false;root.add(m);}}
 const curveMeshes=new Map();
 function syncCurves(curves){
  const grouped={path:[],wall:[]};
  for(const c of curves??[])grouped[c.kind].push(...curveParts(c));
  for(const [kind,parts] of Object.entries(grouped)){
   let mesh=curveMeshes.get(kind);
   if(!parts.length&&!mesh)continue;
   if(!mesh||mesh.instanceMatrix.count<parts.length){
    if(mesh){root.remove(mesh);mesh.dispose();}
    mesh=new T.InstancedMesh(cube,kind==='path'?floorMat:wallMat,2**Math.ceil(Math.log2(Math.max(1,parts.length))));
    mesh.name='reel-curve-'+kind;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);curveMeshes.set(kind,mesh);
   }
   parts.forEach((part,index)=>put(mesh,index,part));mesh.count=parts.length;mesh.instanceMatrix.needsUpdate=true;
  }
 }
 function sync(state){if(state===last)return;last=state;syncCurves(state?.curves);let f=0,w=0,g=0,k=0,st=0,dt=0,tt=0,vt=0,pt=0,lt=0;for(const p of syncRampMeshes(reelParts(state?.rooms??[])))if(p.lampFace){if(!lamps){lampMat=createIndustrialMaterial('lamp',{color:0xffedc5,glow:0xffe5bb});lamps=new T.InstancedMesh(cube,lampMat,512);lamps.name='industrial-tower-lamps';lamps.frustumCulled=false;root.add(lamps);}put(lamps,lt,p);lamps.setColorAt(lt++,new T.Color(p.lampMode==='off'?0x000000:p.lampMode==='on'?0xff0000:0x00ff00));}else if(p.primitive==='pipe'){pipes();put(pipe,pt++,p);}else if(p.primitive==='cylinder'){vessels();put(vessel,vt++,p);}else if(p.structuralMaterial==='steel'&&(p.kind==='floor'||p.kind==='stair-tread')){if(!deck){deckMat=createIndustrialMaterial('deck');deck=new T.InstancedMesh(cube,deckMat,1024);deck.name='metal-walkway';deck.frustumCulled=false;root.add(deck);}put(deck,dt++,p);}else if(p.finish==='tile'){if(!tile){tileMat=tileFinish();tile=new T.InstancedMesh(cube,tileMat,2048);tile.name='tiled-floor';tile.frustumCulled=false;root.add(tile);}put(tile,tt++,p);}else if(p.structuralMaterial==='steel'){if(!steel){steelMat=createIndustrialMaterial('frame',{color:0x70aebd});steel=new T.InstancedMesh(cube,steelMat,16384);steel.name='metal-frame';steel.frustumCulled=false;root.add(steel);}put(steel,st++,p);}else if(p.kind==='door-leaf')put(doors,k++,p);else if(p.kind==='glass')put(glass,g++,p);else if(p.kind==='floor'){const n=Math.ceil(p.w/8),span=p.w/n;for(let i=0;i<n;i++)put(floors,f++,{...p,x:p.x-p.w/2+span*(i+.5),w:span-.15});}else if(p.kind!=='wall')putWall(w++,p);else{const along=p.w>p.d,n=Math.ceil((along?p.w:p.d)/16),span=(along?p.w:p.d)/n;for(let i=0;i<n;i++)putWall(w++,{...p,x:along?p.x-p.w/2+span*(i+.5):p.x,z:along?p.z:p.z-p.d/2+span*(i+.5),w:along?span-.1:p.w,d:along?p.d:span-.1});}if(lamps){lamps.count=lt;lamps.instanceMatrix.needsUpdate=true;if(lamps.instanceColor)lamps.instanceColor.needsUpdate=true;}if(pipe){pipe.count=pt;pipe.instanceMatrix.needsUpdate=true;}if(vessel){vessel.count=vt;vessel.instanceMatrix.needsUpdate=true;}if(deck){deck.count=dt;deck.instanceMatrix.needsUpdate=true;}if(tile){tile.count=tt;tile.instanceMatrix.needsUpdate=true;}if(steel){steel.count=st;steel.instanceMatrix.needsUpdate=true;}const liquid=(state?.rooms??[]).flatMap(r=>(r.structure?.items??[]).filter(holdsWater).flatMap(i=>furnitureWaterParts(r,i)));if(liquid.length&&!water){waterMat=new T.MeshStandardMaterial({color:0x32bdd9,transparent:true,opacity:.72,roughness:.18,depthWrite:false});water=new T.InstancedMesh(cube,waterMat,256);water.frustumCulled=false;root.add(water);}if(water){water.count=liquid.length;liquid.forEach((p,i)=>put(water,i,p));water.instanceMatrix.needsUpdate=true;}floors.count=f;walls.count=w;glass.count=g;doors.count=k;for(const m of[floors,walls,glass,doors])m.instanceMatrix.needsUpdate=true;}
 function previewParts(parts=[],valid=true){ghostMat.color.set(valid?'#8de2ca':'#e77770');let n=0,v=0,pt=0;for(const p of parts){const next={...p,w:Math.max(.1,p.w)+.15,h:p.h+.1,d:Math.max(.1,p.d)+.15};if(p.primitive==='pipe'){pipes();put(ghostPipe,pt++,next);}else if(p.primitive==='cylinder'){vessels();put(ghostVessel,v++,next);}else{ghosts=grow(ghosts,n);put(ghosts,n++,next);}}if(ghostPipe){ghostPipe.count=pt;ghostPipe.instanceMatrix.needsUpdate=true;}ghosts.count=n;ghosts.instanceMatrix.needsUpdate=true;if(ghostVessel){ghostVessel.count=v;ghostVessel.instanceMatrix.needsUpdate=true;}}
 return{root,sync,previewParts,preview(room,valid=true){previewParts(room?reelParts(Array.isArray(room)?room:[room]):[],valid);},dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const mesh of [...curveMeshes.values(),...rampMeshes.values()])mesh.dispose();walls.dispose();ghosts.dispose();cube.dispose();floorMat.dispose();wallMat.dispose();glassMat.dispose();doorMat.dispose();ghostMat.dispose();steel?.dispose();steelMat?.dispose();waterMat?.dispose();deckMat?.dispose();deck?.dispose();tile?.dispose();tileMat?.dispose();vessel?.dispose();ghostVessel?.dispose();vesselGeometry?.dispose();vesselMat?.dispose();pipe?.dispose();ghostPipe?.dispose();pipeMat?.dispose();lamps?.dispose();lampMat?.dispose();}};
}

import * as T from './three.module.min.js';
import {islandTerrainAxes} from './imasora-coast-island-ground.mjs?v=121rg';
import {islandRelief,snorkelShelfWeight} from './imasora-coast-sea-regions.mjs?v=121rg';

import {ISLAND_PORT_DECKS} from './imasora-coast-island-harbors.mjs?v=121rg';

// The uncharted stone pier and the tidal flat both end at y=5. Only remove
// coplanar sand. The original triangles on the foreshore, the rising trail
// and all collision/height samples must survive the join unchanged.
function exposedShore(i,segments,xs,zs){
 if(!i.hidden||segments<=30)return [];
 const rows=[];
 for(const deck of ISLAND_PORT_DECKS){
  if(deck.x!==i.x||deck.z+deck.halfZ<i.edge||deck.z-deck.halfZ>=i.landingZ)continue;
  const left=xs.findIndex(x=>x>=-deck.halfX),right=xs.findIndex(x=>x>deck.halfX)-1;
  if(left<1||right<left||right+1>=xs.length)continue;
  for(let row=0;row+1<zs.length;row++){
   if(zs[row]+i.z<deck.z-deck.halfZ||zs[row+1]+i.z>Math.min(i.landingZ,deck.z+deck.halfZ))continue;
   rows.push({row,left,right,width:deck.halfX,y:deck.maxY});
  }
 }
 return rows.sort((a,b)=>a.row-b.row);
}

// Shorten only the two flat edge cells on each side of a cut, interpolating
// attributes at the exact deck edge. Keep the original grid and its normals.
function trimPierRows(rows,stride,indices,count,p,c,norm,uv){
 const columns=stride-1;
 let read=0,write=0;
 function copy(until){
  if(write!==read)indices.copyWithin(write,read,until);
  write+=until-read;read=until;
 }
 function vertex(a,b,x){
  if(p[a*3]===x)return a;
  if(p[b*3]===x)return b;
  const t=(x-p[a*3])/(p[b*3]-p[a*3]),out=count++;
  for(const buffer of [p,c,norm,uv]){
   const size=buffer===uv?2:3;
   for(let j=0;j<size;j++)buffer[size*out+j]=buffer[size*a+j]*(1-t)+buffer[size*b+j]*t;
  }
  p[out*3]=x;
  return out;
 }
 for(const {row,left,right,width,y} of rows){
  const a=row*stride+left-1,b=row*stride+right;
  let flat=true;
  for(let k=a;k<=b+1;k++)if(p[k*3+1]!==y||p[(k+stride)*3+1]!==y){flat=false;break}
  if(!flat)continue;
  copy((row*columns+left-1)*6);
  const l0=vertex(a,a+1,-width),l1=vertex(a+stride,a+stride+1,-width);
  const r0=vertex(b,b+1,width),r1=vertex(b+stride,b+stride+1,width);
  indices.set([a,a+stride,l0,l0,a+stride,l1,r0,r1,b+1,b+1,r1,b+1+stride],write);
  write+=12;read=(row*columns+right+1)*6;
 }
 copy(indices.length);
 return {count,triangles:indices.subarray(0,write)};
}

// Generate the original samples and normals in small resumable batches. The
// shoreline, colours and resolution are deliberately unchanged.
export function* buildIslandTerrain(i,segments){
 const {xs,zs}=islandTerrainAxes(i,segments);
 const cuts=exposedShore(i,segments,xs,zs);
 const count=xs.length*zs.length,capacity=count+4*cuts.length;
 const p=new Float32Array(capacity*3),c=new Float32Array(capacity*3),uv=new Float32Array(capacity*2),norm=new Float32Array(capacity*3),indices=new (capacity>65535?Uint32Array:Uint16Array)((xs.length-1)*(zs.length-1)*6);
 const sand=new T.Color(0xe5d6b3),grassColor=new T.Color(0x668554),stoneColor=new T.Color(i.seed===1?0xc5c3b4:0x858b80),col=new T.Color();
 const min=new T.Vector3(Infinity,Infinity,Infinity),max=new T.Vector3(-Infinity,-Infinity,-Infinity),point=new T.Vector3();
 for(let n=0;n<count;n++){
  const x=Math.fround(xs[n%xs.length]),z=Math.fround(zs[Math.floor(n/xs.length)]),y=islandRelief(i,x+i.x,z+i.z),k=n*3;
  p[k]=x;p[k+1]=y;p[k+2]=z;
  const slope=Math.hypot(islandRelief(i,x+i.x+2,z+i.z)-y,islandRelief(i,x+i.x,z+i.z+2)-y)/2;
  const patch=.5+.5*Math.sin(x*.013+Math.sin(z*.009)*2)*Math.cos(z*.016),grass=T.MathUtils.smoothstep(y,8,26);
  const shelf=i.id==='tide-island'?snorkelShelfWeight(x+i.x,z+i.z):0;
  const stone=Math.max(T.MathUtils.smoothstep(slope,.5,.95),shelf);
  col.copy(sand).lerp(grassColor,grass).lerp(stoneColor,stone).multiplyScalar(.82+patch*.17+Math.sin(y*.14+x*.003)*stone*.055);c[k]=col.r;c[k+1]=col.g;c[k+2]=col.b;uv[n*2]=x/45;uv[n*2+1]=z/45;
  point.fromArray(p,k);min.min(point);max.max(point);if(n%32===31)yield;
 }
 for(let z=0,k=0;z<zs.length-1;z++){for(let x=0;x<xs.length-1;x++){const a=z*xs.length+x,b=a+xs.length;indices[k++]=a;indices[k++]=b;indices[k++]=a+1;indices[k++]=a+1;indices[k++]=b;indices[k++]=b+1;}yield;}
 const pa=new T.Vector3(),pb=new T.Vector3(),pc=new T.Vector3(),cb=new T.Vector3(),ab=new T.Vector3();
 for(let n=0;n<indices.length;n+=3){const a=indices[n]*3,b=indices[n+1]*3,d=indices[n+2]*3;pa.fromArray(p,a);pb.fromArray(p,b);pc.fromArray(p,d);cb.subVectors(pc,pb);ab.subVectors(pa,pb);cb.cross(ab);for(const k of[a,b,d]){norm[k]+=cb.x;norm[k+1]+=cb.y;norm[k+2]+=cb.z;}if(n%768===765)yield;}
 const center=min.clone().add(max).multiplyScalar(.5);let radiusSq=0;
 for(let n=0;n<count;n++){const k=n*3;point.fromArray(norm,k).normalize().toArray(norm,k);point.fromArray(p,k);radiusSq=Math.max(radiusSq,point.distanceToSquared(center));if(n%256===255)yield;}
 const mesh=cuts.length?trimPierRows(cuts,xs.length,indices,count,p,c,norm,uv):{count,triangles:indices};
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(p.subarray(0,mesh.count*3),3));
 g.setAttribute('uv',new T.BufferAttribute(uv.subarray(0,mesh.count*2),2));
 g.setAttribute('color',new T.BufferAttribute(c.subarray(0,mesh.count*3),3));
 g.setAttribute('normal',new T.BufferAttribute(norm.subarray(0,mesh.count*3),3));
 g.setIndex(new T.BufferAttribute(mesh.triangles,1));
 g.boundingSphere=new T.Sphere(center,Math.sqrt(radiusSq));return g;
}

export function finishIslandTerrain(i,segments){const job=buildIslandTerrain(i,segments);let step;do{step=job.next();}while(!step.done);return step.value;}

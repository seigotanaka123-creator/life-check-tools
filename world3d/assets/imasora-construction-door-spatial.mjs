// Broad phase only: candidate colliders still use the world's exact contact test.
export function doorSpatialIndex(items,margin=40,cell=96,alwaysCheck=null){
 const grid=new Map(),wide=[],entries=items.slice();
 for(let n=0;n<entries.length;n++){
  const item=entries[n];
  if(alwaysCheck?.(item)){wide.push(n);continue;}
  const p=item.polygon,box=p?.length?{minX:Math.min(...p.map(v=>v.x)),maxX:Math.max(...p.map(v=>v.x)),minZ:Math.min(...p.map(v=>v.z)),maxZ:Math.max(...p.map(v=>v.z))}:{minX:item.x-item.halfX,maxX:item.x+item.halfX,minZ:item.z-item.halfZ,maxZ:item.z+item.halfZ};
  if(!Object.values(box).every(Number.isFinite)){wide.push(n);continue;}
  const a=Math.floor((box.minX-margin)/cell),b=Math.floor((box.maxX+margin)/cell),c=Math.floor((box.minZ-margin)/cell),d=Math.floor((box.maxZ+margin)/cell);
  if((b-a+1)*(d-c+1)>4096){wide.push(n);continue;}
  for(let x=a;x<=b;x++)for(let z=c;z<=d;z++){const key=x+','+z,list=grid.get(key)??[];list.push(n);grid.set(key,list);}
 }
 const at=p=>[...(grid.get(Math.floor(p.x/cell)+','+Math.floor(p.z/cell))??[]),...wide].map(i=>entries[i]);
 at.overlapping=({minX,maxX,minZ,maxZ})=>{
  if(![minX,maxX,minZ,maxZ].every(Number.isFinite))return entries;
  const a=Math.floor(minX/cell),b=Math.floor(maxX/cell),c=Math.floor(minZ/cell),d=Math.floor(maxZ/cell);
  if(a>b||c>d||(b-a+1)*(d-c+1)>256)return entries;
  const hits=new Set(wide);
  for(let x=a;x<=b;x++)for(let z=c;z<=d;z++){
   for(const n of grid.get(x+','+z)??[])hits.add(n);
  }
  // The first blocking object also supplies the diagnostic message. Keep
  // authored order across cells and across the always-checked objects.
  return [...hits].sort((i,j)=>i-j).map(i=>entries[i]);
 };
 return at;
}

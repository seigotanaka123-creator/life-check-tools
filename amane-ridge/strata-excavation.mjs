export const FIELD = Object.freeze({
  face: 22, floor: 6, safe: 9,
  exit: { entrance: 41, surfaceX: 49, floor: 8, surfaceY: 10, left: 4, right: 7, ceiling: 11 },
});
export const DEPTH_COLORS = ['#9aefd6','#80caff','#c1aaff'];
export function depthColor(x) {
  return DEPTH_COLORS[((x-FIELD.face)/2)%DEPTH_COLORS.length];
}

const coordinates = [
  [22,6,6], [22,6,8], [22,6,10],
  [24,6,6], [24,6,8], [24,6,10],
  [26,6,8], [26,6,10], [28,6,10], [30,6,8],
  [24,8,10], [28,8,6], [30,8,8],
  [32,8,6], [32,8,8], [34,8,8],
];
// Keep the same gap to the soil face before and after the first openings.
const projectionGap = 1;
const entranceProjectionX = FIELD.face-projectionGap;
const probeLocations = [
  { anchor:[20,6,6], point:[entranceProjectionX,7.1,7.48] },
  { anchor:[20,6,10], point:[entranceProjectionX,7.1,9.48] },
  { anchor:[22,6,4], point:[entranceProjectionX,7.04,5.14] },
  { anchor:[22,6,12], point:[entranceProjectionX,7.04,12.61] },
  { anchor:[34,8,10], point:[34.97,9.18,10.61] },
];
const neighbors = ([x,y,z], except=-1) => coordinates.flatMap(([a,b,c], i) =>
  i!==except && Math.max(Math.abs(a-x),Math.abs(b-y),Math.abs(c-z))<=2 ? [i] : []);
const nearby = coordinates.map((point,id) => neighbors(point,id));
const probeRanges = probeLocations.map(({anchor}) => neighbors(anchor));
const slopeAccess = coordinates.findIndex(([x,y,z]) => x===28 && y===FIELD.floor && z===10);
const laterSafe = [1,4,6,7,8,13,14,15];
const firstSideCuts=[0,2];
const boards = firstSideCuts.map((first, side) => ({
  hazards: new Set(coordinates.flatMap((_,id) => id===first || laterSafe.includes(id) ? [] : [id])),
  probes: probeLocations.map((_,id) => id),
  entry: [side, 1-side],
}));

function deduce(hazards, probes, alreadyOpen) {
  const opened=new Set(alreadyOpen), marked=new Set(), cuts=[];
  let firstChoices=0;
  for(;;){
    const knownSafe=new Set(), knownDanger=new Set(), ranges=[];
    function resolve(cells, count){
      if(count===0)cells.forEach(id=>knownSafe.add(id));
      else if(count===cells.length)cells.forEach(id=>knownDanger.add(id));
    }
    function read(ids){
      const remaining=ids.filter(id=>!opened.has(id)&&!marked.has(id));
      if(!remaining.length)return;
      const count=ids.filter(id=>hazards.has(id)&&!marked.has(id)).length;
      ranges.push({remaining,count});
      resolve(remaining,count);
    }
    for(const probe of probes){
      if(probeLocations[probe].anchor[1]===FIELD.floor || opened.has(slopeAccess))read(probeRanges[probe]);
    }
    for(const id of opened)read(nearby[id]);
    for(const a of ranges)for(const b of ranges){
      if(a.remaining.length>=b.remaining.length||!a.remaining.every(id=>b.remaining.includes(id)))continue;
      resolve(b.remaining.filter(id=>!a.remaining.includes(id)),b.count-a.count);
    }
    if(!knownSafe.size&&!knownDanger.size)break;
    if(knownSafe.size&&!firstChoices)firstChoices=knownSafe.size;
    for(const id of knownSafe){opened.add(id);cuts.push(id);}
    for(const id of knownDanger)marked.add(id);
  }
  return {complete:opened.size===coordinates.length-hazards.size,firstChoices,cuts};
}

export const FIELD_BOARD_COUNT = boards.length;
export function excavationBoard(index) { return boards[index]; }

export function excavationTiles(firstId) {
  const tilesFor = ids => ids.map(i => firstId+i);
  const faces = coordinates.map(([x,y,z],id) => ({
    id:firstId+id,x,y,z,fieldCell:id,
    projectionOffset:x===26 && z===10 ? {x:1.07,y:.82,z:.18} : {x:.56,y:.86,z:.53},
    neighbors: tilesFor(nearby[id]),
  }));
  const probes = probeLocations.map(({anchor:[x,y,z],point},i) => ({
    id:firstId+faces.length+i,x,y,z,probe:true,fieldProbe:i,entryClue:i<2,
    ...(y>FIELD.floor ? {unlockAfter: firstId+slopeAccess} : {}),
    projectionOffset:{x:point[0]-x,y:point[1]-y,z:point[2]-z},
    neighbors:tilesFor(probeRanges[i]),
  }));
  // Once the two entry faces are open, the fixed projectors can repeat
  // the side measurement and the reading from its cut at the central face.
  const comparisons=firstSideCuts.map((side,index)=>{
    const sources=[probes[2+index],faces[side]];
    return sources.map((source,slot)=>{
      const {x,y,z}=source;
      const face=faces[4];
      return {
        id:firstId+faces.length+probes.length+index*2+slot,x,y,z,
        probe:true,fieldProbe:source.fieldProbe,
        comparisonSource:source.id,
        unlockAfter:faces[side].id,
        neighbors:source.neighbors,
        projectionOffset:{x:face.x-projectionGap-x,y:face.y+1.42-y,z:face.z+.39+slot*1.22-z},
      };
    });
  });
  return {faces,probes,comparisons,centerMouth:faces[1].id,centerBehind:faces[4].id};
}

export function certifyExcavation(hazards,open,faces,probes) {
  const dangers=new Set(faces.filter(tile=>hazards.has(tile.id)).map(tile=>tile.fieldCell));
  const touched=probes.filter(tile=>open.has(tile.id)).map(tile=>tile.fieldProbe);
  const dug=faces.filter(tile=>open.has(tile.id)).map(tile=>tile.fieldCell);
  return deduce(dangers,touched,dug);
}

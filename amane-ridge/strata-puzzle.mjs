import { AIR, SOIL, STONE, BEDROCK, STEP, cellId, solid, createRidge, drillDirection, tickRidge } from './ridge-terrain-3d.mjs?v=121pd';
import { FIELD } from './strata-excavation.mjs?v=121pt';
import { MAX_TILES, SIZE, STRATA_FIELD, STRATA_LEVELS, boardState } from './strata-layouts.mjs?v=121pt';
import { rockBlocks, rockCrossSection } from './strata-work-floor.mjs?v=121pt';
export { SIZE, STRATA_FIELD, STRATA_LEVELS, STRATA_EXITS, chooseBoard } from './strata-layouts.mjs?v=121pt';

export const SURVEY_UNIT = Object.freeze({
  width: .63, depth: .51, deck: .137,
  bezelRadius: .156, bezelTop: .204, lensRadius: .092, lensTop: .248,
});
const { width: WIDTH, depth: DEPTH, height: HEIGHT } = STRATA_FIELD;
export const STRATA_DRILL = Object.freeze({ forward: .408, side: .490, height: -.029, length: .665, bit: .25, braceLimit: .55 });
export const EASY_MOUTH_END=STRATA_LEVELS.easy.gates[0].x+SIZE;
export const CUT_SECONDS = .14;
const EXIT_CUT_SECONDS = .46;
const EXIT_SOIL_ID = MAX_TILES;

export function exitRampY(x, exit) {
  const start = exit.entrance + 1;
  const fraction = Math.min(1, Math.max(0, (x - start) / (exit.surfaceX - start)));
  return exit.floor + (exit.surfaceY - exit.floor) * fraction;
}

function volume(grid, x0, x1, y0, y1, z0, z1, material) {
  for (let y = y0; y < y1; y++)
    for (let z = z0; z < z1; z++)
      for (let x = x0; x < x1; x++) grid[cellId(x, y, z, STRATA_FIELD)] = material;
}

function projectorSurface(x, z, radius, mounts, direction) {
  const { width, depth, deck, bezelRadius, bezelTop, lensRadius, lensTop } = SURVEY_UNIT;
  for (const [mx, mountY, mz] of mounts) {
    const dx = Math.max(0, Math.abs(x - mx) - radius);
    const dz = Math.max(0, Math.abs(z - mz) - radius);
    if (dx >= width / 2 || dz >= depth / 2) continue;
    const distance = Math.hypot(dx, dz);
    if (distance >= bezelRadius) return mountY + direction * deck;
    if (distance >= lensRadius) return mountY + direction * bezelTop;
    const protrusion = bezelTop + (lensTop - bezelTop) * Math.sqrt(1 - (distance / lensRadius) ** 2);
    return mountY + direction * protrusion;
  }
  return undefined;
}

function gallery(grid, roof, {x0,x1,left,right,floor}, ceiling) {
  volume(grid,x0,x1,floor,ceiling,left,right,AIR);
  volume(grid,x0,x1,ceiling,ceiling+2,left,right,SOIL);
  for(let x=x0;x<x1;x++)for(let z=left;z<right;z++)roof[x*DEPTH+z]=ceiling;
}

function buildExcavation(grid, owners, roof, floors, faces) {
  const { face, floor, exit } = FIELD;
  gallery(grid, roof, {x0:16,x1:face,left:4,right:14,floor}, floor+3);
  for(const tile of faces){
    const {x,y,z}=tile;
    volume(grid,x,x+SIZE,y,y+SIZE,z,z+SIZE,SOIL);
    volume(owners,x,x+SIZE,y,y+SIZE,z,z+SIZE,tile.id);
    volume(grid,x,x+SIZE,y+SIZE,y+SIZE+1,z,z+SIZE,SOIL);
  }

  // The lower cut meets a sloping rock shelf leading straight into the upper cut.
  gallery(grid,roof,{x0:30,x1:34,left:10,right:14,floor},floor+5);
  gallery(grid,roof,{x0:34,x1:37,left:10,right:14,floor:floor+2},floor+5);
  floors.push({x0:31,x1:34,z0:10,z1:14,bottom:floor-.1,start:floor,end:floor+2});

  // A bend in solid rock hides the sealed exit and the light from the surface.
  gallery(grid,roof,{x0:34,x1:39,left:5,right:7,floor:exit.floor},exit.ceiling);
  gallery(grid,roof,{x0:38,x1:exit.entrance,left:exit.left,right:exit.right,floor:exit.floor},exit.ceiling);
}

export function createStrataTrial(board,level='hard') {
  const layout=STRATA_LEVELS[level];
  const {lanes,gates,tiles,exit,start,goal,tileCount}=layout;
  const grid=new Uint8Array(WIDTH*DEPTH*HEIGHT).fill(BEDROCK);
  const owners=new Int16Array(grid.length).fill(-1);
  const roof=new Uint8Array(WIDTH*DEPTH);
  const workFloor=[];
  for(const lane of lanes)gallery(grid,roof,lane,lane.floor+3);
  for(let i=0;i<lanes.length-1;i++){
    const a=lanes[i],b=lanes[i+1];
    const x0=a.dir===1?a.x1-3:a.x0,x1=x0+3;
    const z0=a.right-1,z1=b.left;
    gallery(grid,roof,{x0,x1,left:z0,right:z1,floor:a.floor},b.floor+3);
    if(a.floor!==b.floor)workFloor.push({
      x0,x1,z0,z1,bottom:a.floor-1,start:a.floor,end:b.floor,axis:'z',
    });
  }
  for(const gate of gates){
    if(!gate.split)continue;
    const {x,left,right,floor}=gate,top=floor+2.36;
    gallery(grid,roof,{x0:x-4,x1:x+6,left,right,floor},floor+6);
    workFloor.push(
      {x0:x-4,x1:x-1,z0:left,z1:left+2,bottom:floor-1,start:floor,end:top},
      {x0:x-1,x1:x+3,z0:left,z1:right,bottom:floor+2,start:top,end:top},
      {x0:x+3,x1:x+6,z0:left,z1:left+2,bottom:floor-1,start:top,end:floor},
    );
  }
  const {danger,open}=boardState(board,level);
  for(const gate of gates){
    const {x,floor,left,right,faces}=gate;
    // A continuous rock rib fills the corridor. Every earth face extends
    // through the rib and only one of them can be excavated safely.
    volume(grid,x,x+SIZE,floor,HEIGHT,left,right,BEDROCK);
    for(const tile of faces){
      volume(grid,x,x+SIZE,tile.y,tile.y+SIZE,tile.z,tile.z+SIZE,SOIL);
      volume(owners,x,x+SIZE,tile.y,tile.y+SIZE,tile.z,tile.z+SIZE,tile.id);
      volume(grid,x,x+SIZE,tile.y+SIZE,tile.y+SIZE+1,tile.z,tile.z+SIZE,SOIL);
    }
  }
  if(layout.excavation){
    buildExcavation(grid,owners,roof,workFloor,layout.excavation.faces);
  }else{
    const end=exit.entrance-1;
    const pocket={x0:end-2,x1:end,left:lanes.at(-1).right-1,right:exit.right,floor:exit.floor};
    gallery(grid,roof,pocket,exit.ceiling);
    gallery(grid,roof,{x0:end-1,x1:exit.entrance,left:exit.left,right:exit.right,floor:exit.floor},exit.ceiling);
  }
  volume(grid,exit.entrance,exit.entrance+1,exit.floor,exit.ceiling,exit.left,exit.right,SOIL);
  volume(grid,exit.entrance+1,exit.surfaceX,exit.floor,exit.ceiling,exit.left,exit.right,AIR);
  volume(grid,exit.surfaceX-2,exit.surfaceX,exit.ceiling,exit.ceiling+3,exit.left,exit.right,AIR);
  volume(grid,exit.surfaceX,WIDTH,exit.surfaceY,HEIGHT,0,DEPTH,AIR);
  volume(grid,exit.surfaceX,WIDTH,exit.surfaceY-1,exit.surfaceY,0,DEPTH,SOIL);
  const s=createRidge(grid,STRATA_FIELD);
  s.owners=owners;
  s.terrainChanges=[];
  s.workFloor=workFloor;
  s.roofAt=(x,z)=>roof[x*DEPTH+z];
  const exitSurface=(x,z,radius)=>{
    if(x+radius>exit.entrance+1&&x-radius<exit.surfaceX&&z+radius>exit.left&&z-radius<exit.right)
      return exitRampY(x+radius,exit);
  };
  s.workGeometryAt=(x,y,z)=>rockBlocks(workFloor,x,y,z) || y<exitSurface(x,z,0);
  Object.assign(s.player,{...start,jumpCount:0,jumpHeld:false,grounded:true,nextJumpAt:0,jumpRestRelease:false,dashMomentum:false});
  s.mine={water:new Map(),recoil:null};
  s.puzzle={board,level,tileCount,tiles,exit,open,danger,marked:new Set(),digs:0,goal,exitOpen:false,
    aim:null,drillDrawback:0,cutId:null,cutProgress:0,read:null,comparison:null,outcome:null,waitForDigRelease:false};
  s.floorMounts=mountGalleryProjectors(s,gates);
  if(layout.excavation){
    const mounts=[
      [19.8,6,5], [19.8,6,7.7], [20.4,6,9.65], [19.8,6,12.4],
      [30.51,6,11.3], [35.55,8,11.48], [36.2,8,5.46],
    ];
    s.floorMounts.push(...mounts.filter(mount=>canAnchorProjector(s,mount)));
  }
  s.walkFloor=(x,z,radius,feet)=>{
    let contact=exitSurface(x,z,radius)??projectorSurface(x,z,radius,s.floorMounts,1);
    const limit=feet+.55;
    if(contact>limit)contact=undefined;
    for(const rock of workFloor){
      const top=rockCrossSection(rock,x,z,radius);
      if(top!==undefined&&top<=limit&&(contact===undefined||top>contact))contact=top;
    }
    return contact;
  };
  s.extraCollision=(x,y,z,radius,halfHeight)=>{
    if(rockBlocks(workFloor,x,y,z,radius,halfHeight)||y-halfHeight<exitSurface(x,z,radius))return true;
    const fixture=projectorSurface(x,z,radius,s.floorMounts,1);
    return fixture!==undefined&&y-halfHeight<fixture&&y+halfHeight>fixture-SURVEY_UNIT.lensTop;
  };
  return s;
}

function mountGalleryProjectors(s,gates){
  const mounts=[];
  for(const gate of gates){
    const {x,floor,dir,left,split,clues}=gate;
    const near=dir===1?x-.51:x+2.51;
    const before=dir===1?x-3.55:x+5.55;
    const candidates=[[before,floor,left+.9],[before,floor,left+9.1]];
    if(split)candidates.push([near,floor,left+8.9],[near,floor+2.36,left+1.1],[near,floor+2.36,left+8.9]);
    const unseen=new Set(clues);
    for(const mount of candidates){
      if(!canAnchorProjector(s,mount))continue;
      const [x,y,z]=mount,lens={x,y:y+SURVEY_UNIT.lensTop+.003,z};
      const covered=[...unseen].filter(t=>projectionVisible(s,lens,cluePosition(t)));
      if(covered.length===0)continue;
      mounts.push(mount);
      for(const tile of covered)unseen.delete(tile);
    }
  }
  return mounts;
}

export function countDrops(s,id) {
  return clueNeighbors(s,id).filter(neighbor=>s.puzzle.danger.has(neighbor)).length;
}

export function clueNeighbors(s,id) {
  return s.puzzle.tiles[id].neighbors;
}

export function cluePosition(tile) {
  const offset=tile.projectionOffset;
  return {x:tile.x+(offset?.x??SIZE/2),y:tile.y+(offset?.y??SIZE/2),
    z:tile.z+(offset?.z??SIZE/2)};
}

function collapseCeiling(s,tile){
  const roof=[];
  const x0=tile.x-1,x1=tile.x+SIZE+1,z0=tile.z,z1=tile.z+SIZE;
  for(let x=x0;x<x1;x++)for(let z=z0;z<z1;z++){
    const y0=x>=tile.x&&x<tile.x+SIZE?tile.y+SIZE:s.roofAt(x,z);
    if(!y0)continue;
    for(let y=y0;y<y0+2;y++){
      if(solid(s,x,y,z)!==SOIL)continue;
      const id=s.owners[cellId(x,y,z,STRATA_FIELD)];
      if(id>=0&&tile.fieldCell===undefined)continue;
      s.grid[cellId(x,y,z,STRATA_FIELD)]=AIR;
      roof.push({x,y,z});
    }
  }
  s.terrainChanges.push({x0,x1,z0,z1});
  return roof;
}

function crosses(s, start, end) {
  const { width, depth, height } = s.field;
  const steps = Math.ceil(Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z) / .085);
  for (let step = 1; step <= steps; step++) {
    const t = step / steps;
    const px = start.x + (end.x - start.x) * t;
    const py = start.y + (end.y - start.y) * t;
    const pz = start.z + (end.z - start.z) * t;
    const x = Math.floor(px), y = Math.floor(py), z = Math.floor(pz);
    if (s.workGeometryAt(px,py,pz)) return { id: -1, x, y, z, t, px, py, pz };
    if (solid(s, x, y, z)) {
      const inside = x >= 0 && x < width && y >= 0 && y < height && z >= 0 && z < depth;
      return { x, y, z, t, id: inside ? s.owners?.[cellId(x, y, z, s.field)] ?? -1 : -1 };
    }
  }
  return null;
}

export function projectionVisible(s, start, end) {
  return !crosses(s, start, end);
}

export function projectorLens([x,y,z]) {
  return {x,y:y+SURVEY_UNIT.lensTop+.003,z};
}

const volumeSurveys=new WeakMap();
export function volumeSurvey(s) {
  const cached=volumeSurveys.get(s);
  if(cached?.revision===s.revision)return cached.lit;
  const lit=new Map();
  const {puzzle}=s;
  if(puzzle.level==='easy' && puzzle.digs>0 && !puzzle.outcome){
    const lenses=s.floorMounts.map(projectorLens);
    for(const id of puzzle.open){
      const tile=puzzle.tiles[id];
      if(tile.fieldCell===undefined && !tile.probe)continue;
      if(tile.unlockAfter!==undefined && !puzzle.open.has(tile.unlockAfter))continue;
      const target=cluePosition(tile);
      let nearest=Infinity;
      for(const lens of lenses){
        const distance=Math.hypot(lens.x-target.x,lens.y-target.y,lens.z-target.z);
        if(distance>=nearest || !projectionVisible(s,lens,target))continue;
        nearest=distance;
        lit.set(id,lens);
      }
    }
  }
  volumeSurveys.set(s,{revision:s.revision,lit});
  return lit;
}

export function firstVolumeReading(s) {
  const {puzzle,player:p}=s;
  if(puzzle.level!=='easy' || puzzle.digs!==1 || p.x<EASY_MOUTH_END+.32)return null;
  const eye={x:p.x,y:p.y+.2,z:p.z};
  for(const id of volumeSurvey(s).keys()){
    const tile=puzzle.tiles[id];
    if(!tile.entryClue || countDrops(s,id)!==0)continue;
    if(projectionVisible(s,eye,cluePosition(tile)))return id;
  }
  return null;
}

function nearbyComparison(s) {
  const {player,puzzle}=s;
  const pair=puzzle.comparison;
  if(!pair || player.x<FIELD.face-2.7 || player.x>=FIELD.face+SIZE
    || player.z<6 || player.z>=12 || player.y>=FIELD.floor+SIZE)return null;
  return pair.every(tile=>volumeSurvey(s).has(tile.id)) ? pair[1].id : null;
}

function updateLocalProbes(puzzle, cutId) {
  if(puzzle.level!=='easy')return;
  const {comparisons,centerMouth,centerBehind}=STRATA_LEVELS.easy.excavation;
  const pair=comparisons[puzzle.board];
  if(cutId===centerBehind){
    for(const tile of pair)puzzle.open.delete(tile.id);
    if(puzzle.comparison)puzzle.read=null;
    puzzle.comparison=null;
    return;
  }
  const side=pair[0].unlockAfter;
  if((cutId===side || cutId===centerMouth)
    && puzzle.open.has(side) && puzzle.open.has(centerMouth) && !puzzle.open.has(centerBehind)){
    for(const tile of pair)puzzle.open.add(tile.id);
    puzzle.comparison=pair;
  }
}

export function canAnchorProjector(s, [x,y,z]) {
  const halfWidth = SURVEY_UNIT.width / 2 + .06, halfDepth = SURVEY_UNIT.depth / 2 + .06;
  for (const px of [x-halfWidth,x,x+halfWidth]) for (const pz of [z-halfDepth,z,z+halfDepth]) {
    const ix = Math.floor(px), iz = Math.floor(pz);
    const below = solid(s,ix,Math.floor(y-.015),iz);
    if (below !== STONE && below !== BEDROCK && !rockBlocks(s.workFloor,px,y-.015,pz)) return false;
    for (const py of [y+.012,y+SURVEY_UNIT.lensTop]) {
      if (s.workGeometryAt(px,py,pz) || solid(s,ix,Math.floor(py),iz)) return false;
    }
  }
  return true;
}

export function strataDrillContact(s,pose={}) {
  const p = s.player;
  const forward = Math.cos(p.yaw), side = Math.sin(p.yaw);
  const { tilt=0, drop=0, back=0, inset=0 }=pose;
  const { forward: grip, side: restSide, height, length, bit } = STRATA_DRILL;
  const offset=restSide-inset;
  const braceLimit=back ? .17 : STRATA_DRILL.braceLimit;
  const horizontal=Math.cos(tilt), vertical=Math.sin(tilt);
  const point = distance => ({
    x: p.x + forward * (grip-back+distance*horizontal) - side * offset,
    y: p.y + height - drop + distance * vertical,
    z: p.z + side * (grip-back+distance*horizontal) + forward * offset,
  });
  // Near a face, the hand and the drill move back together. The tip cannot
  // touch any point beyond the end of the actual drill.
  const hit = crosses(s, point(-braceLimit), point(length));
  if (!hit) return { drawback: 0, aim: null };
  const contact = hit.t * (length + braceLimit) - braceLimit;
  const drawback = Math.min(braceLimit, Math.max(0, length - bit * .56 - contact));
  const aim = p.grounded && contact + drawback >= length - bit ? hit : null;
  return { drawback, aim };
}

function updateAim(s) {
  const { puzzle } = s;
  const { drawback, aim: hit } = strataDrillContact(s);
  puzzle.aim = null;
  puzzle.drillDrawback = drawback;
  if (!hit) return;
  const { exit } = puzzle;
  if (!puzzle.exitOpen && hit.x === exit.entrance && hit.y >= exit.floor && hit.y < exit.ceiling
    && hit.z >= exit.left && hit.z < exit.right) {
    if (puzzle.level!=='easy' || puzzle.digs===puzzle.goal) puzzle.aim = { ...hit, id: EXIT_SOIL_ID, exitSoil: true };
  } else if (hit.id >= 0 && hit.id < puzzle.tileCount && !puzzle.open.has(hit.id)) {
    puzzle.aim = hit;
  }
}

export function nearClue(s) {
  const { player: p, puzzle } = s;
  const dir = drillDirection(p), eye = { x: p.x, y: p.y + .2, z: p.z };
  let closest = null, best = Infinity;
  for (const id of puzzle.open) {
    const tile = puzzle.tiles[id];
    if(!isClueProjected(puzzle,tile))continue;
    const fieldClue = tile.probe || tile.fieldCell !== undefined;
    const center = cluePosition(tile);
    const dx = center.x - eye.x, dy = center.y - eye.y, dz = center.z - eye.z;
    const distance = Math.hypot(dx, dy, dz);
    const approach=fieldClue ? Math.hypot(dx,dz) : distance;
    const forward = (dx * dir.x + dz * dir.z + (fieldClue ? 0 : dy * dir.y)) / (approach || 1);
    if (distance > 3.8 || forward < -.2 || !projectionVisible(s, eye, center)) continue;
    if (fieldClue && !volumeSurvey(s).has(id))continue;
    const score = fieldClue ? distance + (1 - forward) * .7 : approach * .4 + (1 - forward) * 4;
    if (score < best) { best = score; closest = id; }
  }
  return closest;
}

export function isClueProjected(puzzle,tile) {
  return !tile.omitCutClue && (puzzle.comparison
    ? puzzle.comparison.includes(tile)
    : tile.comparisonSource===undefined);
}

function updateReading(s,readPressed) {
  s.puzzle.read=(readPressed ? nearClue(s) : null) ?? nearbyComparison(s) ?? firstVolumeReading(s);
}

export function toggleMark(s) {
  const id = s.puzzle.aim?.id;
  if (s.puzzle.outcome || s.puzzle.aim?.exitSoil || id === undefined) return;
  const { marked } = s.puzzle;
  if (!marked.delete(id)) marked.add(id);
}

export function tickStrata(s, input, dt = STEP) {
  const puzzle = s.puzzle;
  const { exit } = puzzle;
  if (puzzle.outcome) {
    if (puzzle.outcome.type === 'loss') tickRidge(s, {}, dt);
    else s.time += dt;
    return;
  }
  // Movement and contact use the exact terrain being removed. The old drill's
  // multi-voxel sweep stays out of this mode so a cut only affects its aimed cell.
  const dig = Boolean(input.dig);
  if (!dig) puzzle.waitForDigRelease = false;
  tickRidge(s, { ...input, tilt: 0, dig: false }, dt);
  const p = s.player;
  if (puzzle.exitOpen && p.x >= exit.surfaceX + 1.1 && p.grounded && p.y >= exit.surfaceY) {
    puzzle.outcome = { type: 'win', time: s.time };
    puzzle.aim = null;
    return;
  }
  updateAim(s);
  updateReading(s,input.read);
  const aim = puzzle.aim;
  if (dig && puzzle.cutId !== null && aim?.id !== puzzle.cutId) {
    puzzle.waitForDigRelease = true;
  }
  if (!dig || !aim || puzzle.marked.has(aim.id) || puzzle.waitForDigRelease) {
    puzzle.cutId = null;
    puzzle.cutProgress = 0;
    return;
  }
  // One press locks onto one patch of soil, even if the player changes elevation.
  if (aim.id !== puzzle.cutId) {
    puzzle.cutId = aim.id;
    puzzle.cutProgress = 0;
  }
  puzzle.cutProgress += dt;
  if (puzzle.cutProgress < (aim.exitSoil ? EXIT_CUT_SECONDS : CUT_SECONDS)) return;
  s.lastCut = { ...aim, material: SOIL, at: s.time };
  s.cutSerial++;
  s.revision++;
  puzzle.cutProgress = 0;
  puzzle.waitForDigRelease = true;
  puzzle.cutId = null;
  if (aim.exitSoil) {
    volume(s.grid, exit.entrance, exit.entrance + 1, exit.floor, exit.ceiling, exit.left, exit.right, AIR);
    s.terrainChanges.push({ x0: exit.entrance, x1: exit.entrance + 1, z0: exit.left, z1: exit.right });
    puzzle.exitOpen = true;
    updateAim(s);
    return;
  }
  const tile = puzzle.tiles[aim.id];
  puzzle.open.add(tile.id);
  const endX=tile.x+SIZE;
  volume(s.grid, tile.x, endX, tile.y, tile.y + SIZE, tile.z, tile.z + SIZE, AIR);
  s.terrainChanges.push({ x0: tile.x, x1: endX, z0: tile.z, z1: tile.z + SIZE });
  if (puzzle.danger.has(tile.id)) {
    puzzle.open.delete(tile.id);
    puzzle.read = null;
    p.vx = p.vz = 0;
    p.dashMomentum = false;
    puzzle.outcome = { type: 'loss', id: tile.id, time: s.time, roof: collapseCeiling(s, tile) };
    return;
  }
  puzzle.digs++;
  updateLocalProbes(puzzle,tile.id);
  updateReading(s,input.read);
  updateAim(s);
}

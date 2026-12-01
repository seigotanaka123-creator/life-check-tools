import * as T from '../assets/three.module.min.js';
import { solid } from './ridge-terrain-3d.mjs?v=121pd';
import { STRATA_EXITS, SIZE, countDrops, clueNeighbors, cluePosition, exitRampY, isClueProjected, projectionVisible, volumeSurvey } from './strata-puzzle.mjs?v=121pt';
import { MAX_DROPS, MAX_TILES } from './strata-layouts.mjs?v=121pt';
import { addSurveyProjectors } from './strata-projector.mjs?v=121pt';
import { rockCrossSection, rockTop } from './strata-work-floor.mjs?v=121pt';
import { DEPTH_COLORS, depthColor } from './strata-excavation.mjs?v=121pt';
import { comparisonFaces, comparisonReadingMap } from './strata-comparison.mjs?v=121pu';

const mid = tile => [tile.x + 1, tile.y + 1, tile.z + 1];
const pipPositions = [
  [], [[0,0]], [[-1,0],[1,0]], [[-1,-1],[1,-1],[0,1]],
  [[-1,-1],[1,-1],[-1,1],[1,1]], [[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],
  [[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]],
];

const clueArt = new Map();
function dropPositions(count) {
  if (count < pipPositions.length) return pipPositions[count];
  const cols = count > 16 ? 5 : 4, rows = Math.ceil(count / cols);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / cols);
    const rowLength = Math.min(cols, count - row * cols);
    return [index % cols - (rowLength - 1) / 2, row - (rows - 1) / 2];
  });
}

export function clueArtwork(count) {
  if (clueArt.has(count)) return clueArt.get(count);
  const art = document.createElement('canvas');
  art.width = art.height = 128;
  const ctx = art.getContext('2d');
  ctx.translate(64, 64);
  const cyan = '#91eaff';
  const spill = ctx.createRadialGradient(0, 0, 4, 0, 0, 62);
  spill.addColorStop(0, '#64d9ff59');
  spill.addColorStop(.52, '#4ac8ff35');
  spill.addColorStop(1, '#55cfff00');
  ctx.fillStyle = spill;
  ctx.fillRect(-64, -64, 128, 128);
  ctx.strokeStyle = cyan;
  ctx.lineWidth = 2.6;
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(35 * x, 53 * y);
    ctx.lineTo(53 * x, 53 * y);
    ctx.lineTo(53 * x, 35 * y);
    ctx.stroke();
  }
  ctx.shadowColor = cyan;
  ctx.shadowBlur = 9;
  if (count === 0) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const [x, y] of dropPositions(count)) {
    ctx.save();
    const gap = count > 16 ? 15 : 19, scale = count > 6 ? .57 : count > 4 ? .72 : .94;
    ctx.translate(x * gap, y * (count > 4 ? gap + 1 : gap));
    ctx.scale(scale, scale);
    ctx.fillStyle = '#d5fff9';
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.bezierCurveTo(-5, -5, -9, 0, -9, 5);
    ctx.bezierCurveTo(-9, 15, 9, 15, 9, 5);
    ctx.bezierCurveTo(9, 0, 5, -5, 0, -13);
    ctx.fill();
    ctx.restore();
  }
  clueArt.set(count, art);
  return art;
}

const clueVisibility = tile => tile.entryClue ? 18 : 9;
export function comparisonNearby(s) {
  return s.puzzle.comparison?.some(tile => {
    const at = cluePosition(tile), p = s.player;
    return Math.hypot(at.x-p.x, at.y-p.y, at.z-p.z) < clueVisibility(tile);
  }) ?? false;
}

function clueProjectors(scene) {
  const updateSources = addSurveyProjectors(scene);
  let sources = [];
  const paths = new T.BufferGeometry();
  const vertices = new T.BufferAttribute(new Float32Array(MAX_TILES * 6), 3);
  vertices.setUsage(T.DynamicDrawUsage);
  paths.setAttribute('position', vertices);
  paths.setDrawRange(0, 0);
  const beams = new T.LineSegments(paths, new T.LineBasicMaterial({
    color: 0x78eaf8, opacity: .26, transparent: true, blending: T.AdditiveBlending,
    depthWrite: false, toneMapped: false,
  }));
  beams.frustumCulled = false;
  scene.add(beams);
  const lit = new Set();
  return (s, terrainChanged) => {
    if (terrainChanged) sources = updateSources(s);
    lit.clear();
    let used = 0;
    for (const id of s.puzzle.open) {
      const tile = s.puzzle.tiles[id], target = cluePosition(tile);
      if(!isClueProjected(s.puzzle,tile))continue;
      if (Math.hypot(target.x-s.player.x,target.y-s.player.y,target.z-s.player.z)>clueVisibility(tile)) continue;
      let closest = null, nearest = Infinity;
      if(tile.fieldCell!==undefined || tile.probe){
        closest=volumeSurvey(s).get(id);
      }else{
        for (const lens of sources) {
          const distance = Math.hypot(lens.x - target.x, lens.y - target.y, lens.z - target.z);
          if (distance < nearest && projectionVisible(s, lens, target)) {
            closest = lens;
            nearest = distance;
          }
        }
      }
      if (!closest) continue;
      lit.add(id);
      vertices.setXYZ(used++, closest.x, closest.y, closest.z);
      vertices.setXYZ(used++, target.x, target.y, target.z);
    }
    paths.setDrawRange(0, used);
    vertices.needsUpdate = true;
    return lit;
  };
}

function workFloorGeometry(floors, tone=0x717381) {
  const points = [], colors = [], uv = [];
  const stone = new T.Color(tone);
  const faces = [[0,3,2,1], [1,2,6,5], [5,6,7,4], [4,7,3,0], [3,7,6,2], [4,0,1,5]];
  for (const rock of floors) {
    const {x0,x1,z0,z1,bottom} = rock;
    const corners = [[x0,bottom,z0],[x1,bottom,z0],[x1,rockTop(rock,x1,z0),z0],[x0,rockTop(rock,x0,z0),z0],
      [x0,bottom,z1],[x1,bottom,z1],[x1,rockTop(rock,x1,z1),z1],[x0,rockTop(rock,x0,z1),z1]];
    for (const [face,cornersOfFace] of faces.entries()) for (const i of [0,1,2,0,2,3]) {
      const [x,y,z] = corners[cornersOfFace[i]];
      points.push(x,y,z);
      const shade = face === 4 ? 1 : face === 5 ? .65 : .8;
      colors.push(stone.r*shade,stone.g*shade,stone.b*shade);
      uv.push((face === 1 || face === 3 ? z : x)*.32,(face >= 4 ? z : y)*.32);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  return geometry;
}

function exitScenery(scene, earthMaterial, exit, aimInk) {
  const start = exit.entrance + 1;
  const midX = (start + exit.surfaceX) / 2, midZ = (exit.left + exit.right) / 2;
  const run = exit.surfaceX - start, rise = exit.surfaceY - exit.floor;
  const way = new T.Group();
  const geometry = new T.PlaneGeometry(Math.hypot(run, rise), exit.right - exit.left, 12);
  geometry.rotateX(-Math.PI / 2);
  geometry.rotateZ(Math.atan2(rise, run));
  geometry.translate(midX, exitRampY(midX, exit), midZ);
  const { position, uv } = geometry.attributes;
  const colors = [], tone = new T.Color();
  const shade = new T.Color(0x706270), daylight = new T.Color(0xdcb88f);
  for (let i = 0; i < position.count; i++) {
    tone.copy(shade).lerp(daylight, T.MathUtils.smoothstep(position.getX(i), start, exit.surfaceX));
    colors.push(tone.r, tone.g, tone.b);
    uv.setXY(i, position.getX(i) * .32, position.getZ(i) * .32);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const ramp = new T.Mesh(geometry, earthMaterial);
  const outside = new T.PointLight(0xffd4a8, 86, run + 1, 2);
  outside.position.set(exit.surfaceX + 1.2, exit.surfaceY + 2.5, midZ);
  const face = new T.BoxGeometry(1.013, exit.ceiling - exit.floor + .013, exit.right - exit.left + .013);
  const outline = new T.LineSegments(new T.EdgesGeometry(face), aimInk);
  face.dispose();
  outline.position.set(exit.entrance + .5, (exit.floor + exit.ceiling) / 2, midZ);
  way.add(ramp, outside, outline);
  scene.add(way);
  return { way, outline };
}

function roofFragmentGeometry() {
  const shape = new T.IcosahedronGeometry(1, 1);
  const vertices = shape.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const uneven = .90 + .14 * Math.sin(x * 7.2 + y * 4.8 + z * 6.9);
    vertices.setXYZ(i, x * uneven, y * uneven * .9, z * uneven);
  }
  shape.computeVertexNormals();
  return shape;
}

export function strataScenery(scene, earthMaterial) {
  const workFloor = new T.Mesh(new T.BufferGeometry(), earthMaterial);
  scene.add(workFloor);
  const edges = new T.EdgesGeometry(new T.BoxGeometry(SIZE + .013, SIZE + .013, SIZE + .013));
  const guideInk = new T.LineBasicMaterial({ color: 0x302326, transparent: true, opacity: .6 });
  const soilSeam = new T.LineBasicMaterial({ color: 0xc9997c, transparent: true, opacity: .74 });
  const rangeInk = new T.LineBasicMaterial({ color: 0x89ffde, transparent: true, opacity: .85 });
  const hiddenRangeInk = new T.LineBasicMaterial({
    color: 0x66dcc9, transparent: true, opacity: .35, depthFunc: T.GreaterDepth, depthWrite: false,
  });
  const depthInks = new Map(DEPTH_COLORS.map(color => {
    const surface=rangeInk.clone(), hidden=hiddenRangeInk.clone();
    surface.color.set(color);
    hidden.color.set(color);
    hidden.opacity=.55;
    return [color,{surface,hidden}];
  }));
  const focusInk = new T.LineBasicMaterial({ color: 0xe3f8ff });
  const aimInk = new T.LineBasicMaterial({ color: 0xffd882 });
  const markedInk = new T.LineBasicMaterial({ color: 0xf49164, transparent: true, opacity: .9 });
  const clueMaps = Array.from({length: MAX_DROPS+1},(_,count)=>{
    const texture = new T.CanvasTexture(clueArtwork(count));
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  });
  const comparisonMaps=new Map();
  const drawComparisonFaces = comparisonFaces(scene, SIZE, earthMaterial);
  const drawProjectors = clueProjectors(scene);
  const exits = Object.entries(STRATA_EXITS).map(([level, exit]) => [level, exitScenery(scene, earthMaterial, exit, aimInk)]);
  const getOutline = () => {
    const line = new T.LineSegments(edges, guideInk);
    scene.add(line);
    return line;
  };
  const projectionOptions = {
    color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending,
  };
  const overlays = Array.from({length:MAX_TILES}, () => {
    const outline = getOutline();
    const hiddenRange = getOutline();
    hiddenRange.material = hiddenRangeInk;
    hiddenRange.renderOrder = 3;
    const projection = new T.Sprite(new T.SpriteMaterial(projectionOptions));
    projection.scale.set(.94, .94, 1);
    scene.add(projection);
    return { outline, hiddenRange, projection };
  });

  const grains = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ color: 0xc28c65, roughness: .92 }), 112);
  grains.count = 0;
  grains.frustumCulled = false;
  grains.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(grains);
  const stamp = new T.Object3D(), pieces = [];
  const clodShape = roofFragmentGeometry();
  clodShape.computeBoundingSphere();
  const clods = new T.InstancedMesh(clodShape, new T.MeshStandardMaterial({
    color: 0xa87151, map: earthMaterial.map, bumpMap: earthMaterial.bumpMap,
    bumpScale: .13, roughness: .98,
  }), 72);
  clods.count = 0;
  clods.frustumCulled = false;
  clods.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(clods);
  const slump = [];
  let previous, serial = 0, beamRevision = -1, beamPosition = null, lastComparison = null, lit = new Set();

  return (s, dt) => {
    const { puzzle } = s;
    for (const [level, { way, outline }] of exits) {
      way.visible = level === puzzle.level;
      outline.visible = way.visible && !!puzzle.aim?.exitSoil && !puzzle.outcome;
    }
    if (s !== previous) {
      previous = s;
      workFloor.geometry.dispose();
      workFloor.geometry = workFloorGeometry(s.workFloor);
      for(const overlay of overlays){
        overlay.projection.visible=false;
      }
      for(const tile of puzzle.tiles){
        const overlay=overlays[tile.id];
        const {outline,hiddenRange,projection}=overlay;
        outline.position.set(...mid(tile));
        hiddenRange.position.copy(outline.position);
        projection.position.copy(cluePosition(tile));
        const caveClue=tile.probe || tile.fieldCell!==undefined;
        if (tile.comparisonSource !== undefined) projection.scale.set(.91, .49, 1);
        else projection.scale.setScalar(caveClue ? .71 : .94);
        projection.material.blending = tile.comparisonSource === undefined ? T.AdditiveBlending : T.NormalBlending;
        projection.renderOrder = tile.comparisonSource === undefined ? 0 : 5;
        overlay.depthInk=tile.fieldCell===undefined ? undefined : depthInks.get(depthColor(tile.x));
      }
      pieces.length = 0;
      slump.length = 0;
      serial = 0;
      beamRevision = -1;
      beamPosition = null;
    }
    const moved = !beamPosition || Math.hypot(s.player.x-beamPosition.x,s.player.y-beamPosition.y,s.player.z-beamPosition.z) > .8;
    if (beamRevision !== s.revision || moved || lastComparison!==puzzle.comparison) {
      const changed = beamRevision !== s.revision;
      lit = drawProjectors(s, changed);
      beamRevision = s.revision;
      lastComparison=puzzle.comparison;
      beamPosition = { x:s.player.x, y:s.player.y, z:s.player.z };
    }
    if (s.cutSerial !== serial) {
      serial = s.cutSerial;
      const last = s.lastCut, lost = puzzle.outcome?.type === 'loss';
      const { x, y, z } = last;
      const { exit } = puzzle;
      const opening = last.exitSoil;
      const length = opening ? 39 : lost ? 20 : 23;
      const spread = opening
        ? { x, y: exit.floor + .28, z: (exit.left + exit.right) / 2,
            depth: .5, height: exit.ceiling - exit.floor - .6, width: exit.right - exit.left - .4, lift: 0 }
        : { x: x + .05, y: y + .52, z: z + .5, depth: .9, height: 1, width: 1.4, lift: 1.1 };
      for (let i = 0; i < length; i++) {
        const side = (Math.random() - .5) * spread.width;
        pieces.push({
          x: spread.x + Math.random() * spread.depth, y: spread.y + Math.random() * spread.height,
          z: spread.z + side, vx: opening ? -Math.random() * 2 : (Math.random() - .54) * (lost ? 4.2 : 2.8),
          vy: spread.lift + Math.random() * (opening ? 1.3 : 2.7),
          vz: side * 2, size: .045 + Math.random() * (lost ? .16 : .09), age: 0,
        });
      }
      if (lost) {
        const roof = puzzle.outcome.roof;
        for (const { x, y, z } of roof) {
          pieces.push({
            x:x+.25+Math.random()*.5, y:y+.06, z:z+.25+Math.random()*.5,
            vx:(Math.random()-.5)*.4, vy:-.7, vz:(Math.random()-.5)*.4,
            size:.035+Math.random()*.05, age:0,
          });
        }
        const fragmentCount = Math.min(clods.instanceMatrix.count, roof.length * 3);
        for (let i = 0; i < fragmentCount; i++) {
          const origin = roof[i % roof.length];
          const large = i < roof.length;
          const size = origin.thin ? .06 + Math.random()*.06 : large ? .25 + Math.random()*.14 : .09 + Math.random()*.16;
          const radius = size * clodShape.boundingSphere.radius * 1.16;
          const x = origin.x + radius + Math.random() * (1 - 2 * radius);
          const z = origin.z + radius + Math.random() * (1 - 2 * radius);
          const releaseY = origin.y + (origin.thin ? .12 : .50);
          let floor = Math.floor(origin.y);
          while (!solid(s, Math.floor(x), floor - 1, Math.floor(z))) floor--;
          for (const rock of s.workFloor) {
            const top = rockCrossSection(rock,x,z);
            if (top !== undefined && top <= releaseY) floor = Math.max(floor,top);
          }
          if (floor + radius > releaseY) continue;
          slump.push({
            x, z, y: releaseY, size,
            floor: floor + radius, vy: 0, angle: i * 1.7,
            delay: (i % roof.length) / roof.length * .25 + (large ? .04 : .14),
          });
        }
      }
    }
    let visible = 0;
    for (let index = pieces.length - 1; index >= 0; index--) {
      const piece = pieces[index];
      piece.age += dt;
      if (piece.age > 1.15 || visible === grains.instanceMatrix.count) {
        pieces.splice(index, 1);
        continue;
      }
      piece.vy -= dt * 12;
      const h = piece.y + piece.vy * dt, x = piece.x + piece.vx * dt, z = piece.z + piece.vz * dt;
      if (s.workGeometryAt(x,h-piece.size,z) || solid(s, Math.floor(x), Math.floor(h - piece.size), Math.floor(z))) {
        piece.vy = Math.abs(piece.vy) * .28;
        piece.vx *= .65;
        piece.vz *= .65;
      } else {
        piece.x = x; piece.y = h; piece.z = z;
      }
      stamp.position.set(piece.x, piece.y, piece.z);
      stamp.rotation.set(piece.age * 4, index, piece.age * 5);
      stamp.scale.setScalar(piece.size * Math.min(1, (1.15 - piece.age) * 5));
      stamp.updateMatrix();
      grains.setMatrixAt(visible++, stamp.matrix);
    }
    grains.count = visible;
    if (visible) grains.instanceMatrix.needsUpdate = true;
    const collapsed = puzzle.outcome?.type === 'loss';
    const collapseAge = collapsed ? s.time - puzzle.outcome.time : 0;
    let clodCount = 0;
    for (const clod of slump) {
      if (collapseAge < clod.delay) continue;
      clod.vy -= dt * 14;
      clod.y += clod.vy * dt;
      if (clod.y <= clod.floor) {
        clod.y = clod.floor;
        clod.vy = Math.abs(clod.vy) < 1.25 ? 0 : -clod.vy * .20;
      } else clod.angle += dt * 2;
      stamp.position.set(clod.x, clod.y, clod.z);
      stamp.rotation.set(clod.angle, clod.angle * .6, clod.angle * -.3);
      stamp.scale.set(clod.size * 1.16, clod.size, clod.size * .94);
      stamp.updateMatrix();
      clods.setMatrixAt(clodCount++, stamp.matrix);
    }
    clods.count = clodCount;
    if (clodCount) clods.instanceMatrix.needsUpdate = true;

    const related = puzzle.comparison || puzzle.read === null ? []
      : clueNeighbors(s, puzzle.read).filter(id => !puzzle.open.has(id));
    for (const [id, { outline, hiddenRange, projection, depthInk }] of overlays.entries()) {
      const tile=puzzle.tiles[id];
      if (collapsed || !tile || tile.probe && !puzzle.open.has(id)) {
        outline.visible = hiddenRange.visible = projection.visible = false;
        continue;
      }
      const opened = puzzle.open.has(tile.id), aimed = puzzle.aim?.id === tile.id;
      const focused = puzzle.read === tile.id, inRange = related.includes(tile.id);
      outline.visible = !tile.probe && (!opened || focused || inRange);
      hiddenRange.visible = inRange;
      hiddenRange.material = tile.fieldCell!==undefined ? depthInk.hidden : hiddenRangeInk;
      outline.material = focused ? focusInk : puzzle.marked.has(tile.id) ? markedInk
        : aimed ? aimInk : inRange ? depthInk?.surface ?? rangeInk : tile.fieldCell!==undefined ? soilSeam : guideInk;
      const center = projection.position;
      const distance = Math.hypot(center.x-s.player.x,center.y-s.player.y,center.z-s.player.z);
      const visibility = clueVisibility(tile);
      projection.visible = opened && lit.has(tile.id) && distance < visibility;
      if (projection.visible) {
        const count=countDrops(s,tile.id);
        let map=clueMaps[count];
        if(tile.comparisonSource!==undefined){
          const slot = puzzle.comparison.indexOf(tile), key = slot + ':' + count;
          if (!comparisonMaps.has(key)) comparisonMaps.set(key, comparisonReadingMap(slot, count));
          map = comparisonMaps.get(key);
        }
        if (projection.material.map !== map) {
          projection.material.map = map;
          projection.material.needsUpdate = true;
        }
        projection.material.opacity = focused ? 1 : .86 * Math.min(1, (visibility - distance) / 2);
      }
    }
    drawComparisonFaces(s, !!puzzle.comparison?.some(tile => overlays[tile.id].projection.visible));
  };
}

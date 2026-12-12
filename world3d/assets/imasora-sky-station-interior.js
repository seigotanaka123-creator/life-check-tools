import * as THREE from './three.module.min.js';
import {coastTime} from './imasora-coast-layout.mjs?v=120mx';
import {positionCoastCrewCharacter} from './imasora-coast-crew-character.mjs?v=120oc';
import {createDriftingCloudTexture} from './imasora-sky-map-atmosphere.mjs?v=121jo';
import {createStoryFootPlacement,keepStoryPalmClose,keepStoryPalmsClose,storyWalk} from './imasora-character-360.js?v=121mv-story-palms';

import {WATER_SOURCE_SITE,createRainWaterTagCanvas} from './imasora-coast-tide-cave-view.mjs?v=121zg-site';

const placeStoryFeet=createStoryFootPlacement(THREE);

export const SKY_STATION_INTERIOR = Object.freeze({
  floorY: 7.3,
  ramps: Object.freeze([
    Object.freeze({ id: 'front', axis: 'z', minX: -12, maxX: 12, minZ: 26, maxZ: 58, highAt: 26, lowAt: 58, highY: 7.3, lowY: 0 }),
    Object.freeze({ id: 'platform', axis: 'x', minX: -57, maxX: -44, minZ: -17, maxZ: 11, highAt: -44, lowAt: -57, highY: 7.3, lowY: 1.656 }),
  ]),
});

function rampY(ramp, x, z) {
  const value = ramp.axis === 'x' ? x : z;
  const t = THREE.MathUtils.clamp((value - ramp.lowAt) / (ramp.highAt - ramp.lowAt), 0, 1);
  return THREE.MathUtils.lerp(ramp.lowY, ramp.highY, t);
}

const SKY_INSPECTION_RAMPS = Object.freeze([
  { axis: 'x', lowAt: 84, highAt: 111, lowY: 0, highY: 14, minX: 84, maxX: 111, minZ: -59.8, maxZ: -44.2 },
  { axis: 'x', lowAt: 56, highAt: 99, lowY: 0, highY: 5, minX: 56, maxX: 99, minZ: -81.5, maxZ: -66.5 },
]);
const SKY_STATION_RAMPS = [...SKY_STATION_INTERIOR.ramps, ...SKY_INSPECTION_RAMPS];

export function skyStationRampHeightAt(station, x, z) {
  if (!station) return null;
  const point = station.worldToLocal(new THREE.Vector3(x, 0, z));
  for (const ramp of SKY_STATION_RAMPS) {
    if (point.x < ramp.minX - .001 || point.x > ramp.maxX + .001
      || point.z < ramp.minZ - .001 || point.z > ramp.maxZ + .001) continue;
    point.y = rampY(ramp, point.x, point.z);
    return station.localToWorld(point).y;
  }
  return null;
}

// This changes only rendered upper-storey visibility. The camera's chosen
// distance/angle and all ceiling/wall collision descriptors remain unchanged.
export function updateSkyStationCutaway(station, position, enabled) {
  if (!station) return;
  const p = station.worldToLocal(position.clone());
  const inside = enabled && p.x > -44 && p.x < 44 && p.z > -29 && p.z < 30 && p.y < 30;
  station.userData.interiorVisible = inside;
  for (const mesh of station.userData.cutawayMeshes || []) mesh.visible = !inside;
}

function makeStationBrochureTexture() {
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=208;
  const c=canvas.getContext('2d');if(!c)return null;
  c.fillStyle='#f6ecd1';c.fillRect(0,0,384,208);
  c.fillStyle='#deeff0';c.fillRect(194,12,177,184);
  c.fillStyle='#b9dfec';c.fillRect(15,16,157,76);
  c.fillStyle='#fbf7ea';
  for(const [x,y,r] of [[57,55,19],[80,45,26],[107,52,22],[133,62,16]]){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  }
  c.fillStyle='#1b4054';c.font='bold 25px sans-serif';c.fillText('空駅の道案内',17,128);
  c.fillStyle='#617f80';c.fillRect(18,145,146,3);c.fillRect(18,164,117,3);
  c.strokeStyle='#417382';c.lineWidth=6;c.beginPath();c.moveTo(231,163);c.lineTo(269,115);c.lineTo(319,114);c.lineTo(344,49);c.stroke();
  for(const [x,y] of [[231,163],[269,115],[344,49]]){
    c.fillStyle='#c07639';c.beginPath();c.arc(x,y,9,0,Math.PI*2);c.fill();
  }
  c.fillStyle='#aba18c';c.fillRect(188,0,3,208);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

function makeStationTicketScreen() {
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=222;
  const c=canvas.getContext('2d');if(!c)return null;
  const light=c.createLinearGradient(0,0,256,222);
  light.addColorStop(0,'#c8f8f9');light.addColorStop(.43,'#61d5e0');light.addColorStop(1,'#168294');
  c.fillStyle=light;c.fillRect(0,0,256,222);
  c.fillStyle='#0b4a5e';c.fillRect(13,13,230,196);
  c.fillStyle='#167284';c.fillRect(22,22,212,178);
  c.fillStyle='#ffd891';c.fillRect(72,52,112,64);
  c.fillStyle='#167284';
  for(const x of [72,184]){c.beginPath();c.arc(x,84,10,0,Math.PI*2);c.fill();}
  c.strokeStyle='#ae7443';c.setLineDash([5,5]);c.lineWidth=3;c.beginPath();c.moveTo(151,56);c.lineTo(151,112);c.stroke();c.setLineDash([]);
  c.font='bold 32px sans-serif';c.textAlign='center';c.fillStyle='#fff6dd';c.fillText('記念きっぷ',128,164);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

export function addSkyStationInterior(station, materials, { addBox, addWalkableBox, makeLabelTexture = null }) {
  const group = new THREE.Group();
  group.name = 'sky-station-interior';
  station.add(group);
  const { stone, stoneLight, gold, blue, wood, darkStone, door } = materials;
  const green = new THREE.MeshStandardMaterial({ color: 0x24ba8a, emissive: 0x13614a, emissiveIntensity: .35, roughness: .4 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb7c9cb, roughness: .4, metalness: .55 });
  const screen = new THREE.MeshBasicMaterial({ color: 0x194a61 });
  const white = new THREE.MeshBasicMaterial({ color: 0xfff4d7 });
  const box = (name, size, pos, material, decorative = false, parent = group) => {
    const mesh = addBox(parent, size, pos, material);
    mesh.name = `sky-station-${name}`;
    if (decorative) mesh.userData.nonCollidable = true;
    return mesh;
  };
  const labelTexture = (text, bg) => {
    let texture = makeLabelTexture?.(text, bg);
    if (!texture && typeof document !== 'undefined') {
      const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 192;
      const c = canvas.getContext('2d');
      c.fillStyle = bg; c.fillRect(0, 0, 768, 192);
      c.strokeStyle = '#dfb75e'; c.lineWidth = 8; c.strokeRect(5, 5, 758, 182);
      c.fillStyle = '#fff5dc'; c.font = 'bold 48px "Yu Gothic", sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const lines = text.split('\n');
      lines.forEach((line, i) => c.fillText(line, 384, 96 + (i - (lines.length - 1) / 2) * 65, 720));
      texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    }
    return texture;
  };
  const sign = (name, text, pos, size, rotationY = 0, bg = '#10354c', backText = null, parent = group) => {
    const texture = labelTexture(text, bg);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ map: texture || null, color: texture ? 0xffffff : 0xffedbd, side: THREE.FrontSide, toneMapped: false }));
    mesh.name = `sky-station-sign-${name}`; mesh.position.set(...pos); mesh.rotation.y = rotationY;
    mesh.userData.nonCollidable = true; mesh.userData.text = text; parent.add(mesh);
    const rearTexture = backText ? labelTexture(backText, bg) : null;
    const back = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ map: rearTexture || null, color: rearTexture ? 0xffffff : bg, side: backText ? THREE.FrontSide : THREE.BackSide, toneMapped: false }));
    back.name = `sky-station-sign-${name}-back`; back.position.copy(mesh.position); back.rotation.copy(mesh.rotation);
    // Separate faces have real depth; rear text is upright rather than mirrored.
    back.position.add(new THREE.Vector3(0, 0, -.08).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY));
    if (backText) { back.rotation.y += Math.PI; back.userData.text = backText; }
    back.userData.nonCollidable = true; parent.add(back);
    return mesh;
  };

  // Real separated walls: no solid building-wide box behind either doorway.
  box('wall-east', [2, 26, 54], [42, 20.3, -2], stone);
  box('wall-rear', [86, 26, 2], [0, 20.3, -28], stone);

  // Keep the closed entrance in the open rear yard, clear of the station's
  // narrow perimeter landing and the railway on the other side.
  const passage = new THREE.Group();
  passage.name = 'sky-station-old-passage';
  passage.position.set(64, 0, -28);
  passage.rotation.y = -Math.PI / 2;
  group.add(passage);
  const passageBox = (name, size, pos, material, decorative = false) =>
    box(`old-passage-${name}`, size, pos, material, decorative, passage);
  const passageSteel = new THREE.MeshStandardMaterial({ color: 0x38545d, roughness: .84, metalness: .2 });
  const passageIron = new THREE.MeshStandardMaterial({ color: 0x383632, roughness: .72, metalness: .38 });
  const passageBronze = new THREE.MeshStandardMaterial({ color: 0xa48654, roughness: .62, metalness: .49 });
  // The closed façade keeps its original silhouette. Behind it there is now
  // an actual hollow corridor for the rescue, with the masonry on both sides.
  for(const side of [-1,1])passageBox('stonework-'+side,[1.35,20,7.4],[side*7.675,10,3.7],stone);
  passageBox('stonework-top',[14,1.6,7.4],[0,19.2,3.7],stone);
  const passageRoof = passageBox('roof', [17.4, 1.3, 8.65], [0, 20.4, 3.48], stoneLight);
  passageRoof.userData.physicsCeiling = true;
  passageRoof.userData.walkableSurface = true;
  passageBox('door', [14, 18.4, 1.05], [0, 9.2, -.66], passageSteel);
  for (const side of [-1, 1]) {
    passageBox(`jamb-${side}`, [1.45, 18.8, 1.8], [side * 7.62, 9.4, -1.03], darkStone, true);
    passageBox(`inset-${side}`, [5.9, 14.9, .22], [side * 3.38, 9.15, -1.19], passageIron, true);
    passageBox(`panel-${side}`, [5.46, 14.43, .21], [side * 3.38, 9.15, -1.28], passageSteel, true);
    for (const y of [2.5, 15.85]) {
      passageBox(`hinge-${side}-${y}`, [2.9, .78, .4], [side * 6.14, y, -1.54], passageBronze, true);
    }
  }
  passageBox('lintel', [16.7, 1.7, 1.96], [0, 19.1, -.99], darkStone, true);
  passageBox('seam', [.23, 18, .18], [0, 9.2, -1.25], passageIron, true);
  passageBox('latch', [5.2, .75, .53], [0, 8.2, -1.65], passageBronze, true);
  for (const x of [-1.95, 1.95]) {
    passageBox(`latch-keeper-${x}`, [.84, 1.55, .5], [x, 8.2, -1.89], passageIron, true);
  }
  sign('old-passage', '旧連絡通路\n閉鎖中', [0, 13, -1.72], [12.1, 3.45], Math.PI, '#2c3d42', null, passage);
  const passageLeaf=new THREE.Group();passageLeaf.name='old-passage-leaf';
  passageLeaf.position.set(-6.94,0,-.66);
  const leaves=passage.children.filter(mesh=>/^sky-station-(old-passage-(door|inset|panel|hinge|seam|latch)|sign-old-passage)/.test(mesh.name));
  passage.add(passageLeaf);
  for(const mesh of leaves){mesh.position.sub(passageLeaf.position);passageLeaf.add(mesh);}
  const insideLatch=passageBox('inside-latch',[2.45,.36,.52],[.04,4.7,.07],passageBronze,true);
  insideLatch.position.sub(passageLeaf.position);passageLeaf.add(insideLatch);
  passage.userData.leaf=passageLeaf;
  passage.userData.rear=passageBox('rear-grate',[13.8,18.25,.30],[0,9.15,7.24],passageIron);
  // The staff's small work tag belongs to this doorway on the playable map.
  passageBox('work-tag-hook',[1.46,.24,.68],[7.48,10.2,-2.12],passageIron,true);
  const workTag=passageBox('work-tag',[1.36,2.25,.18],[7.48,9.03,-2.49],passageBronze,true);
  const tagMark=new THREE.Mesh(new THREE.BoxGeometry(.83,.12,.045),passageIron);
  tagMark.position.set(0,.38,-.11);tagMark.userData.nonCollidable=true;workTag.add(tagMark);

  box('wall-west-rear', [2, 26, 12], [-42, 20.3, -23], stone);
  box('wall-west-front', [2, 26, 14], [-42, 20.3, 18], stone);
  box('platform-lintel', [4, 5, 28], [-43, 30.8, -3], stoneLight);
  [-27.5, 27.5].forEach((x, i) => box(`wall-front-${i}`, [31, 26, 2], [x, 20.3, 24], stone));
  [-14.5, 14.5].forEach((x, i) => box(`vestibule-side-${i}`, [5, 22, 18], [x, 18.3, 20], stoneLight));
  box('clock-tower-upper', [34, 24, 18], [0, 41.3, 20], stoneLight);
  // Open door leaves folded along the jambs, not a pane across the opening.
  [-1, 1].forEach(side => {
    box(`front-door-open-${side}`, [1.2, 20, 9], [side * 12, 17.5, 32.5], door);
    box(`front-door-inlay-${side}`, [1.3, 14, .6], [side * 12, 18, 32.5], gold, true);
    box(`platform-door-open-${side}`, [8, 20, 1], [-46.7, 17.5, -3 + side * 14], blue);
  });

  // One flush hall floor: the existing slab underneath remains authoritative.
  const floor = addWalkableBox(group, [82, .12, 52], [0, 7.24, -2], stoneLight);
  floor.name = 'sky-station-hall-floor'; floor.userData.physicsSurfaceId = 'hall-floor';
  // Flat tile joints and guidance lines are visual, never bumps/colliders.
  for (let x = -40; x <= 40; x += 8) box(`tile-x-${x}`, [.035, .02, 51], [x, 7.312, -2], darkStone, true);
  for (let z = -26; z <= 24; z += 8) box(`tile-z-${z}`, [81, .02, .035], [0, 7.312, z], darkStone, true);
  box('guidance-front', [1.4, .035, 34], [0, 7.33, 7], gold, true);
  box('guidance-platform', [43, .035, 1.4], [-21.5, 7.33, -10], gold, true);

  // Two retracting gate lanes, wide enough for the complete character.
  [-22, 0, 22].forEach((z, i) => {
    box(`ticket-gate-${i}`, [10, 7.5, 3.6], [-20, 11.05, z], metal);
    box(`ticket-gate-top-${i}`, [10.4, .5, 4], [-20, 15.05, z], blue);
    box(`ticket-reader-${i}`, [2.4, .35, 2.5], [-16.8, 15.45, z], green, true);
    box(`ticket-slot-${i}`, [.25, .6, 1.7], [-14.9, 12.2, z], screen, true);
  });
  const gatePanel = new THREE.MeshStandardMaterial({color:0x244c68, metalness:.22, roughness:.48});
  const gateStripe = new THREE.MeshStandardMaterial({color:0xffca77, emissive:0x9b5814, emissiveIntensity:.48, roughness:.4});
  station.userData.ticketLanes = [-11,11].map(z=>{
    const lane={z,openBy:0,phase:0,leaves:[]};
    for(const side of [-1,1]){
      const leaf=new THREE.Group();leaf.position.set(-19.4,7.31,z+side*9.2);
      group.add(leaf);
      const plate=new THREE.Mesh(new THREE.BoxGeometry(.74,5.9,9.2),gatePanel);
      plate.position.set(0,2.95,-side*4.6);
      plate.name='sky-station-ticket-gate-leaf';
      plate.userData.stationGate={isOpen:()=>lane.phase>=.94};
      leaf.add(plate);
      const edge=new THREE.Mesh(new THREE.BoxGeometry(.82,.45,9.05),gateStripe);
      edge.position.set(0,5.69,-side*4.6);edge.userData.nonCollidable=true;leaf.add(edge);
      lane.leaves.push(leaf);
    }
    return lane;
  });
  // Hang beyond the entrance jambs so the whole board is visible from the hall.
  // The opposite face reverses the arrow to keep pointing towards the same platform.
  sign('gates', '改札口　← ホーム', [-21, 26.5, -3], [34, 6], 0, '#10354c', '改札口　ホーム →');
  [-34, -8].forEach((x, i) => box(`gate-sign-hanger-${i}`, [.4, 2.2, .4], [x, 30.65, -3], gold, true));
  sign('exit', '出口　駅前広場', [0, 26, 22.8], [21, 4], Math.PI);

  // Ticket machines face the concourse, with screens, fare buttons and tray.
  const displayInk = new THREE.MeshStandardMaterial({color:0xb5f8ff,emissive:0x54eafb,emissiveIntensity:.78,roughness:.36});
  const ticketLight = new THREE.MeshStandardMaterial({color:0x9ef5bc,emissive:0x49d88d,emissiveIntensity:1.25,roughness:.36});
  const ticketScreen=makeStationTicketScreen();
  for (const [i,z] of [-4,7].entries()) {
    const face=31.86;
    box('ticket-machine-'+i, [6, 15, 8], [35, 14.8, z], blue);
    box('ticket-display-frame-'+i,[.45,5.85,6.25],[31.92,18.6,z],metal,true);
    box('ticket-machine-screen-'+i,[.25,4.68,5.36],[face-.15,18.6,z],displayInk,true);
    if(ticketScreen){
      const panel=new THREE.Mesh(new THREE.PlaneGeometry(5.29,4.6),new THREE.MeshBasicMaterial({map:ticketScreen,toneMapped:false}));
      panel.name='sky-station-ticket-display-label-'+i;
      panel.position.set(face-.291,18.6,z);
      panel.rotation.y=-Math.PI/2;panel.userData.nonCollidable=true;group.add(panel);
    }
    box('ticket-ready-'+i,[.36,.22,5.3],[face-.29,15.93,z],ticketLight,true);
    for(let row=0;row<2;row++)for(let col=0;col<3;col++)box('ticket-button-'+i+'-'+row+'-'+col,[.3,.76,.9],[31.7,14-row*1.25,z-1.7+col*1.7],row===1&&col===1?ticketLight:white,true);
    box('ticket-output-'+i,[.24,1.42,4.9],[face-.13,11.4,z],screen,true);
    box('ticket-tray-'+i,[1.5,.42,4.5],[31.5,10.6,z],metal);
  }
  sign('tickets', '記念きっぷ', [31.4, 24, 1.5], [18, 3.7], -Math.PI / 2);
  // Staff counter and timetable, positioned away from both walk-through lanes.
  box('information-counter', [20, 8, 7], [25, 11.3, 18], wood);
  box('information-counter-top', [21, .6, 8], [25, 15.6, 18], stoneLight);
  const leaflet = new THREE.MeshStandardMaterial({ color: 0xf9e5b6, roughness: .92 });
  box('information-leaflet-tray', [4.6, .25, 3], [18.9, 16.02, 16.7], wood, true);
  for (let i = 0; i < 3; i++) {
    box('information-leaflet-' + i, [1.05, .12, 2.25], [17.65 + i * 1.22, 16.19, 16.7], i === 1 ? blue : leaflet, true);
  }
  const guideBase=box('information-open-guide', [8.4, .25, 4.6], [27, 16.03, 16.9], blue, true);
  guideBase.rotation.y=-.15;
  const guideCover = makeStationBrochureTexture();
  if (guideCover) {
    const cover = new THREE.Mesh(new THREE.PlaneGeometry(8.14, 4.4),
      new THREE.MeshBasicMaterial({ map: guideCover, toneMapped: false }));
    cover.name = 'sky-station-information-guide-cover';
    cover.userData.nonCollidable = true;
    cover.position.set(27, 16.172, 16.9);
    cover.rotation.set(-Math.PI/2,0,Math.PI+.15);
    group.add(cover);
  }
  [12, 25].forEach((x, i) => {
    const seat = box(`waiting-seat-${i}`, [12, 1.2, 7.2], [x, 11.4, -17.9], wood);
    seat.userData.walkableSurface = true;
    seat.userData.physicsSource = 'sky-station-bench';
    seat.userData.physicsSurfaceId = 'waiting-seat-' + i;
    box(`waiting-back-${i}`, [12, 5, 1], [x, 14, -21.5], wood);
    [-4, 4].forEach(dx => box(`waiting-leg-${i}-${dx}`, [1, 3.6, 3], [x + dx, 9.1, -19], metal));
  });
  [-31, 24].forEach((x, i) => {
    box(`ceiling-lamp-${i}`, [14, .8, 3], [x, 30, -7], white, true);
    const light = new THREE.PointLight(0xffe4b8, 1.6, 145, 1.4);
    light.position.set(x, 26, -7); group.add(light);
  });

  for (const ramp of SKY_STATION_INTERIOR.ramps) {
    const corners = [[ramp.minX, ramp.minZ], [ramp.maxX, ramp.minZ], [ramp.maxX, ramp.maxZ], [ramp.minX, ramp.maxZ]];
    const vertices = corners.map(([x, z]) => [x, rampY(ramp, x, z), z]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
    geometry.setIndex([0, 2, 1, 0, 3, 2]); geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, stoneLight);
    mesh.name = `sky-station-${ramp.id}-access-ramp`;
    mesh.userData.nonCollidable = true; // Its exact sloped support plane is sampled by the movement solver.
    mesh.userData.stationRamp = ramp; mesh.receiveShadow = true; group.add(mesh);
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(geometry.clone(), gold);
      // Thin border follows the same slope, leaving the passage itself unobstructed.
      const a = strip.geometry.getAttribute('position');
      for (let j = 0; j < a.count; j++) {
        if (ramp.axis === 'z') a.setX(j, side * 11.7 + a.getX(j) / 12 * .12);
        else a.setZ(j, -3 + side * 13.7 + (a.getZ(j) + 3) / 14 * .12);
        a.setY(j, a.getY(j) + .025);
      }
      strip.name = `sky-station-${ramp.id}-ramp-border-${side}`;
      strip.userData.nonCollidable = true; group.add(strip);
    }
  }
  return group;
}

const smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
const mix=THREE.MathUtils.lerp;
const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const SKY_RESCUE_ENTRY=Object.freeze([78,0,-52]);
export const SKY_RESCUE_EXIT=Object.freeze([86,0,-28]);
export const SKY_RESCUE_EXIT_HEADING=Math.PI;
export const SKY_RESCUE_SECONDS=79;
const skyRescueDialogue=[
 [7.25,10.05,'セハルネ「家のタンクのこと、私が話した晩から？」'],
 [11.28,14.48,'セハルネ「街で、待ってるって」'],
 [17.0,22.2,'運転士「バルティアはまだ点検から戻ってない。セハルネも、あの道へ入った」'],
 [22.7,24.7,'住民「迎えに行けないの？」'],
 [25.0,29.3,'運転士「捜しに来た人には駅で待つように伝えてくれって。……そう言って行った」'],
 [31.9,34.5,'子「二人とも……帰ってきて」'],
 [35.5,36.9,'バルティア「上にいて！」'],
 [37.02,39.48,'セハルネ「バルティアーーーッ！」'],
 [47.75,50.5,'バルティア「駅へ戻る通路だ。あの壁の中にある」'],
 [53.95,55.45,'バルティア「ここにいる」'],
 [73.7,77.2,'運転士「二人とも無事だよ。空駅に戻った」'],
];
export function skyRescueFrame(seconds){
 const t=Math.max(0,Math.min(SKY_RESCUE_SECONDS,seconds));
 const part=t<14.7?'witness':t<34.8?'town-wait':t<44?'catch':t<56?'board':t<66.7?'passage':t<71?'safe-yard':t<77.7?'town-return':'handoff';
 return {t,part,line:skyRescueDialogue.find(([a,b])=>t>=a&&t<b)?.[2]??'',done:t>=SKY_RESCUE_SECONDS};
}

export function addSkyStationInspectionWorks(station){
 const root=new THREE.Group();root.name='rain-inspection-platform';station.add(root);
 const solid=new THREE.BoxGeometry(1,1,1);
 const standard=(color,options={})=>new THREE.MeshStandardMaterial({color,roughness:.84,...options});
 const timber=standard(0x776451),dry=[timber,standard(0x8d7960),standard(0x695b4b)];
 const iron=standard(0x2c4147,{metalness:.34}),brass=standard(0xad8754,{metalness:.45,roughness:.43});
 const stone=standard(0x66727b),sea=standard(0x335e71,{roughness:.45}),basin=standard(0x65999d,{roughness:.27});
 const box=(parent,name,x,y,z,w,h,d,material,contact='solid')=>{
  const mesh=new THREE.Mesh(solid,material);mesh.name=name;mesh.position.set(x,y,z);mesh.scale.set(w,h,d);
  mesh.receiveShadow=true;mesh.castShadow=w<85&&d<85;
  mesh.userData.nonCollidable=contact==='visual';
  mesh.userData.walkableSurface=contact==='deck'||contact==='roof';
  mesh.userData.physicsCeiling=mesh.userData.walkableSurface&&y-h/2>0;
  parent.add(mesh);return mesh;
 };
 function ramp(parent,x0,y0,x1,y1,z,width){
  const angle=Math.atan2(y1-y0,x1-x0),thick=.82,length=Math.hypot(y1-y0,x1-x0);
  const deck=box(parent,'graded-inspection-deck',(x0+x1)/2+thick/2*Math.sin(angle),(y0+y1)/2-thick/2*Math.cos(angle),z,length,thick,width,timber,'visual');
  deck.rotation.z=angle;return deck;
 }
 function decking(parent,min,max,top,z,width){
  const deckBaseY=top+parent.position.y;
  const n=Math.ceil((max-min)/1.75),step=(max-min)/n;
  const floor=box(parent,'inspection-deck',(min+max)/2,top-.42,z,max-min,.84,width,timber,'deck');
  // The plank finish and its continuous physical deck have the same top.
  // Disable rendering of the coincident base faces to avoid z-fighting.
  floor.layers.disable(0);
  floor.userData.physicsCeiling=deckBaseY>.84;
  // The ground-level cloud surface and the wooden tops otherwise share a depth.
  const plankY=top-.42+(top===0?.055:0);
  for(let i=0;i<n;i++)box(parent,'inspection-plank',min+step*(i+.5),plankY,z,step,.84,width,dry[i%3],'visual');
 }
 function fence(x0,x1,y,z){
  box(root,'inspection-rail',(x0+x1)/2,y+2.3,z,x1-x0,.3,.34,iron);
  for(let x=x0;x<=x1+.01;x+=(x1-x0)/4)box(root,'inspection-stanchion',x,y+1.13,z,.44,2.55,.46,iron);
 }
 for(const slope of SKY_INSPECTION_RAMPS){
  ramp(root,slope.lowAt,slope.lowY,slope.highAt,slope.highY,(slope.minZ+slope.maxZ)/2,slope.maxZ-slope.minZ);
 }
 const collapse=new THREE.Group();collapse.position.set(110.8,14,-52);root.add(collapse);
 decking(collapse,0,13.2,0,0,15.6);
 decking(root,124,153,14,-52,15.6);
 fence(124,153,14,-44.2);
 fence(133,153,14,-59.8);
 const gate=new THREE.Group();gate.name='inspection-entry-gate';gate.position.set(84,0,-52);root.add(gate);
 for(const z of [-7.7,7.7])box(root,'approach-post',84,2.0,-52+z,.68,4,.68,iron);
 const beam=box(gate,'closed-inspection-entry',0,2.05,0,1.25,2.6,15.4,iron);
 const sign=box(gate,'inspection-sign',-.67,2.27,0,.10,1.05,9.4,brass);
 if(typeof document!=='undefined'){
  const labelTexture=(text,background)=>{
   const canvas=document.createElement('canvas');canvas.width=768;canvas.height=88;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle=background;ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.strokeStyle='#be9e6d';ctx.lineWidth=4;ctx.strokeRect(6,6,756,76);
   ctx.fillStyle='#ffeecc';ctx.font='bold 58px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.fillText(text,384,46,716);
   const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
  };
  const routeLabel=labelTexture('空駅 点検路','#344952');
  const closureLabel=labelTexture('強風のため 一時閉鎖','#643b32');
  const label=new THREE.Mesh(new THREE.PlaneGeometry(9,1),new THREE.MeshBasicMaterial({map:routeLabel}));
  label.name='inspection-entry-label';
  label.position.set(sign.position.x-.08,2.27,0);label.rotation.y=-Math.PI/2;label.userData.nonCollidable=true;gate.add(label);

  // The terracotta cloth and brass finial match the wind shot on the return.
  const mast=new THREE.Group();mast.name='inspection-wind-mast';mast.position.set(83.7,0,-59.7);
  mast.rotation.y=-Math.PI/2;root.add(mast);
  box(mast,'wind-mast-stand',0,.27,0,.97,.54,.97,iron,'visual');
  box(mast,'wind-mast-pole',0,3.78,0,.26,7.45,.26,iron,'visual');
  const cap=new THREE.Mesh(new THREE.SphereGeometry(.24,12,8),brass);
  cap.position.y=7.53;cap.scale.y=.75;cap.userData.nonCollidable=true;mast.add(cap);
  const clothWidth=3.65;
  const cloth=new THREE.Mesh(new THREE.PlaneGeometry(clothWidth,1.39,16,4),standard(0xa66250,{side:THREE.DoubleSide}));
  cloth.name='inspection-wind-flag';cloth.position.set(.13,6.35,.03);
  cloth.userData.nonCollidable=true;cloth.frustumCulled=false;mast.add(cloth);
  const vertices=cloth.geometry.attributes.position,rest=vertices.array.slice();
  const wind=matchMedia('(prefers-reduced-motion: reduce)').matches?0:1;
  mast.visible=false;
  root.userData.updateWindClosure=(closed,time)=>{
   mast.visible=closed;
   const next=closed?closureLabel:routeLabel;
   if(label.material.map!==next)label.material.map=next;
   if(!closed)return;
   for(let i=0;i<vertices.count;i++){
    const x=rest[i*3]+clothWidth/2,u=x/clothWidth;
    vertices.setXYZ(i,x,rest[i*3+1]-.12*u+.32*wind*u*Math.sin(time*13-u*6),
     wind*u*(.53*Math.sin(time*15-u*7)+.21*Math.sin(time*21-u*11)));
   }
   vertices.needsUpdate=true;cloth.geometry.computeVertexNormals();
  };
 }
 decking(root,108,161,5,-76,29);
 fence(108,143,5,-62);
 for(const [x,z] of [[128,-51],[149,-51],[113,-78],[153,-80]]){
  const top=z>-60?13.55:4.55;
  box(root,'rivet-support',x,(top-11)/2,z,1.4,top+11,1.4,iron);
 }
 // This pillar is on the lower deck and carries the edge of the upper frame.
 box(root,'catch-brace',127.1,9.0,-89.25,1.6,8.2,1.6,iron);
 decking(root,46,56,0,-74,15);decking(root,46,55,0,-52,29);
 const board=new THREE.Group();board.position.set(103.5,5,-74);root.add(board);
 box(board,'gap-board',0,-.39,0,10,.78,15.3,timber,'deck').userData.physicsCeiling=true;
 for(const x of [-4.6,4.6])box(board,'board-grip',x,-.18,0,.48,.49,15.25,iron);
 for(const [x,z] of [[-4.86,7.52],[4.86,-7.52]]){
  box(board,'board-clamp-post',x,1.9,z,.44,3.8,.5,iron);
  box(board,'board-clamp-grip',x,3.8,z,.68,.36,1.28,brass);
 }
 // An open maintenance tunnel with a bend. Leave its camera side clear so
 // the board and the ordered crossing can be seen from the same side.
 box(root,'return-tunnel-wall',74,8.4,-83,52,16.8,1.5,stone);
 box(root,'return-tunnel-roof',73,17.3,-76,52,.95,15.8,stone,'roof');
 box(root,'return-tunnel-wall',40.3,5.9,-52,1.35,11.8,60.9,stone);
 box(root,'return-tunnel-roof',50.7,12.5,-52,11.5,.85,59.9,stone,'roof');
 const diverter=new THREE.Group();diverter.position.set(156,5,-65.5);root.add(diverter);
 box(diverter,'control-plinth',0,1.6,0,4.3,3.2,2.15,iron);
 const vanes=new THREE.Group();vanes.position.set(0,3.3,0);diverter.add(vanes);
 for(const z of [-.68,0,.68]){
  box(vanes,'cloud-vane',0,.73,z,4.65,1.48,.16,brass);
  box(vanes,'cloud-vane-rim',-1.88,.73,z-.11,.13,1.5,.1,iron);
 }
 box(diverter,'diverter-lever-housing',-2.04,3.42,-2.04,.75,.53,3.42,iron,'visual');
 const lever=new THREE.Group();lever.position.set(-2.14,3.25,-3.8);diverter.add(lever);
 const handle=box(lever,'diverter-lock',0,0,-.48,.34,.36,1.6,brass,'visual');
 const tool=box(root,'fallen-spanner',150,5.22,-89,.35,.4,2.05,brass,'visual');
 const far=new THREE.Group();far.name='coastal-catchment';far.visible=false;root.add(far);
 const water=new THREE.Mesh(new THREE.PlaneGeometry(9400,7300),sea);
 water.position.set(112,-88,-540);water.rotation.x=-Math.PI/2;water.userData.nonCollidable=true;far.add(water);
 const cape=new THREE.Shape();
 cape.moveTo(-310,-480);cape.lineTo(476,-450);cape.lineTo(437,-290);cape.lineTo(300,-263);
 // Leave open sea at the light, and connect the landward end to the headland.
 cape.quadraticCurveTo(218,-334,128,-317);cape.quadraticCurveTo(50,-314,53,-251);
 cape.lineTo(54,-239);cape.lineTo(153,-237);cape.quadraticCurveTo(194,-207,146,-193);
 cape.quadraticCurveTo(89,-181,30,-195);cape.lineTo(-18,-204);
 cape.quadraticCurveTo(-103,-225,-310,-168);cape.closePath();
 const land=new THREE.Mesh(new THREE.ShapeGeometry(cape,26),standard(0x6b806c,{roughness:1,side:THREE.DoubleSide}));
 land.rotation.x=Math.PI/2;land.position.y=-86.8;land.userData.nonCollidable=true;far.add(land);
 const shelf=(name,[x,z,w,d],y,h,ink)=>box(far,name,x,y,z,w,h,d,ink,'visual');
 const [basinX,basinZ,basinWidth,basinDepth]=WATER_SOURCE_SITE.basin;
 shelf('catchment-terrace',WATER_SOURCE_SITE.terrace,-88.13,2.98,standard(0x9d947b,{roughness:1}));
 // The same bend seen on the cave ceiling and water label. One solid
 // mitered top rather than two intersecting coplanar slabs at the turn.
 const [foot,elbow,tip]=WATER_SOURCE_SITE.mole,half=WATER_SOURCE_SITE.moleWidth/2;
 const dx=tip[0]-elbow[0],dz=tip[1]-elbow[1],length=Math.hypot(dx,dz);
 const nx=-dz/length,nz=dx/length,join=nx/(1+nz);
 const bankSide=k=>[
  [foot[0],-foot[1]-k],
  [elbow[0]+join*k,-elbow[1]-k],
  [tip[0]+nx*k,-tip[1]-nz*k],
 ];
 const bankPoints=[...bankSide(half),...bankSide(-half).reverse()];
 const wall=new THREE.Shape(bankPoints.map(([x,y])=>new THREE.Vector2(x,y)));
 const mole=new THREE.Mesh(new THREE.ExtrudeGeometry(wall,{depth:3.6,bevelEnabled:false}),stone);
 mole.name='harbour-breakwater';mole.rotation.x=-Math.PI/2;mole.position.y=-88.5;
 mole.userData.nonCollidable=true;mole.receiveShadow=true;far.add(mole);
 const red=standard(0xb34131);
 box(far,'harbour-beacon',tip[0],-82.9,tip[1],1.7,4,1.7,red,'visual');
 box(far,'harbour-beacon-light',tip[0],-80.55,tip[1],1.98,.7,1.98,standard(0xffca6d,{emissive:0xd46f22}),'visual');
 // Stone banks surround the water. Keep the outlet open and the four
 // reflective surfaces continuous with the header channel on the drawing.
 const edge=(x,z,w,d)=>shelf('catchment-bank',[x,z,w,d],-86.16,1.24,stone);
 const [cx,cz,cw,cd]=WATER_SOURCE_SITE.collector;
 edge(basinX,basinZ-basinDepth/2-.68,basinWidth+2.6,1.36);
 for(const side of [-1,1]){
  edge(basinX+side*(basinWidth/2+.65),basinZ,1.3,basinDepth);
  edge(cx+side*(cw+basinWidth)/4,cz-cd/2-.49,(cw-basinWidth)/2,.98);
  edge(cx+side*(cw/2+.45),cz,.9,cd+1.8);
 }
 shelf('catchment-water',[basinX,basinZ-.2,basinWidth,basinDepth-.4],-86,.42,basin);
 box(far,'catchment-service-wall',126,-84.64,-226,4.5,4,6.8,stone,'visual');
 box(far,'catchment-service-roof',126,-82.24,-226,5.6,.8,7.9,iron,'visual');
 shelf('catchment-collector',WATER_SOURCE_SITE.collector,-86,.42,basin);
 const reflectedWater=standard(0x65999d,{roughness:.19,emissive:0x69efff,emissiveIntensity:0});
 let left=cx-cw/2;
 WATER_SOURCE_SITE.channels.forEach(([x,z,w,d],i)=>{
  const head=cz+cd/2,end=z+d/2;
  const right=x-w/2;
  edge((left+right)/2,head+.43,right-left,.86);
  left=x+w/2;
  for(const side of [-1,1])edge(x+side*(w/2+.43),(head+.86+end)/2,.86,end-head-.86);
  shelf('harbour-channel-'+(i+1),[x,(head+end)/2,w,end-head],-86,.42,reflectedWater);
  edge(x,end+.32,w,.64);
 });
 edge((left+cx+cw/2)/2,cz+cd/2+.43,cx+cw/2-left,.86);
 const bank=new THREE.Group();bank.visible=false;root.add(bank);
 bank.name='点検路を通る雨雲';
 let cloudTexture=null;
 const clouds=Array.from({length:11},(_,i)=>{
  const material=new THREE.SpriteMaterial({color:0xaabed0,transparent:true,opacity:0,
   depthWrite:false,fog:true,toneMapped:false});
  const cloud=new THREE.Sprite(material);cloud.userData.nonCollidable=true;
  cloud.name='雨雲 '+(i+1);bank.add(cloud);
  return cloud;
 });
 const streaks=128,rainGeometry=new THREE.BufferGeometry(),droplets=new Float32Array(streaks*6),rainColors=new Float32Array(streaks*6);
 rainGeometry.setAttribute('position',new THREE.BufferAttribute(droplets,3));
 const rainInk=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.5,depthWrite:false});
 for(let i=0;i<streaks;i++)rainColors.set([.38,.48,.58,.81,.90,.95],i*6);
 rainGeometry.setAttribute('color',new THREE.BufferAttribute(rainColors,3));
 const rain=new THREE.LineSegments(rainGeometry,rainInk);
 rain.frustumCulled=false;rain.visible=false;root.add(rain);
 const passage=station.getObjectByName('sky-station-old-passage');
 function pose(t){
  const filming=t>=0;
  if(filming&&!cloudTexture&&typeof document!=='undefined'){
   cloudTexture=createDriftingCloudTexture();
   for(const {material} of clouds){material.map=cloudTexture;material.needsUpdate=true;}
  }else if(!filming&&cloudTexture){
   cloudTexture.dispose();cloudTexture=null;
   for(const {material} of clouds){material.map=null;material.needsUpdate=true;}
  }
  beam.visible=true;gate.position.y=filming?-3.6*smooth(.025,.43,t):0;
  collapse.rotation.x=filming?-.85*smooth(34.75,35.65,t):0;
  collapse.position.y=14-(filming?19*smooth(34.95,36.6,t):0);
  vanes.rotation.y=filming?-.72*smooth(6.35,7.45,t):0;
  lever.rotation.x=filming?-.65*smooth(6.1,6.6,t)+.65*smooth(7.6,8.1,t):0;
  handle.visible=true;
  tool.position.y=5.22-(filming?27*smooth(35.35,37.9,t):0);
  tool.rotation.x=filming?4*smooth(35.35,37.9,t):0;
  board.rotation.x=filming?.11*(1-smooth(48.8,50.0,t)):0;
  const storm=filming&&t>=34.7&&t<52.8;
  const coastShot=filming&&t>=8.16&&t<10.12;
  far.visible=coastShot;
  // The four channels catch the light only after the air current turns.
  reflectedWater.emissiveIntensity=coastShot?1.18*smooth(8.41,8.93,t)*(1-.32*smooth(9.48,10.12,t)):0;
  bank.visible=filming&&(t<14.7||storm);
  const turn=filming?smooth(7.1,8.6,t):0;
  for(const [i,cloud] of clouds.entries()){
   const p=((t*(storm?.067:.093)+i*.094)%1+1)%1,spread=Math.sin(i*1.7),edge=smooth(0,.12,p)*(1-smooth(.86,1,p));
   if(storm){
    cloud.position.set(mix(182,98,p),28+spread*4,-78+Math.cos(i*1.4)*11-(t-34.7)*.82);
    cloud.scale.set(34+i%3*5,18+i%4*2,1);
    cloud.material.color.setHex(0x889cb3);
   }else{
    const bend=smooth(.12,.86,p)*turn;
    cloud.position.set(mix(244,72,p)+spread*8,18+Math.cos(i*1.21)*3-11*bend,-145-100*bend+Math.sin(i*1.4)*7);
    cloud.scale.set(47+i%4*7,17+i%3*3,1);
    cloud.material.color.setHex(0xa0b3c4);
   }
   cloud.material.opacity=edge*(storm?.92:.90);
  }
  rain.visible=storm;
  if(rain.visible){
   rainInk.opacity=.58*(1-smooth(47.8,52.8,t));
   for(let i=0;i<streaks;i++){
    const cloud=clouds[i%clouds.length];
    const height=cloud.position.y-5,fall=((i*13.61+t*34)%32+32)%32;
    const x=cloud.position.x+(i*13%27-13)*.70-fall*.23;
    const z=cloud.position.z+(i*17%23-11)*.70+fall*.13;
    const y=height-fall,j=i*6;
    droplets.set([x,y,z,x-.74,y-2.55,z+.41],j);
   }
   rainGeometry.attributes.position.needsUpdate=true;
  }
  if(passage){
   passage.userData.rear.visible=!(filming&&t>=56&&t<66.9);
   const open=.28*smooth(61.52,61.98,t)+1.77*smooth(61.98,63.02,t);
   passage.userData.leaf.rotation.y=filming?open*(1-smooth(66.8,70.6,t)):0;
  }
 }
 root.userData.pose=pose;
 station.userData.rainInspection=root;
 pose(-1);
 return root;
}

function inspectionCast(root,makeModel,id,stationScale){
 const model=makeModel(id,{scale:.36/stationScale,baseExpression:false,bodyEmissiveIntensity:.03});
 if(model.userData.soraDama)model.userData.soraDama.visible=false;
 const bounds=new THREE.Box3().setFromObject(model);
 const actor=new THREE.Group();root.add(actor);actor.add(model);
 model.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=true;mesh.receiveShadow=true;}});
 const eyes=(model.userData.faceFeatures??[]).slice(0,2).map(mesh=>({mesh,y:mesh.scale.y}));
 let mouth=null;
 if(eyes.length===2&&model.userData.body){
  const x=(eyes[0].mesh.position.x+eyes[1].mesh.position.x)*.5,y=(eyes[0].mesh.position.y+eyes[1].mesh.position.y)*.5-9;
  model.updateWorldMatrix(true,true);
  const start=model.localToWorld(v(x,y,220)),direction=model.localToWorld(v(x,y,0)).sub(start).normalize();
  const hit=new THREE.Raycaster(start,direction).intersectObject(model.userData.body,false)[0];
  if(hit){
   mouth=new THREE.Mesh(new THREE.SphereGeometry(1,20,12),new THREE.MeshStandardMaterial({color:0x512d29,roughness:.88}));
   mouth.position.copy(model.worldToLocal(hit.point));mouth.position.z+=.26;
   mouth.visible=false;model.add(mouth);
  }
 }
 const feet=(model.userData.feet??[]).map(mesh=>({mesh,part:mesh,position:mesh.position.clone(),x:mesh.rotation.x}));
 const hands=(model.userData.hands??[]).map(mesh=>({mesh,x:mesh.position.x,y:mesh.position.y,z:mesh.position.z}));
 const wings=['left','right'].flatMap((side,index)=>['comet-wing-','comet-wing-vein-'].map(name=>{
  const group=model.getObjectByName(name+side);
  return group&&{group,yaw:group.rotation.y,side:index===0?-1:1};
 })).filter(Boolean);
 return {actor,model,lift:-bounds.min.y,height:bounds.max.y-bounds.min.y,eyes,feet,hands,wings,mouth};
}
function walkPose(cast,track,time,reduced,deckHeight,passageClearance=0){
 const upper=track.findIndex(row=>row[0]>time);
 const i=upper<0?track.length-1:Math.max(1,upper);
 const [a,b]=[track[i-1],track[i]],u=smooth(a[0],b[0],time);
 const p=Array.from({length:5},(_,j)=>mix(a[j+1]??0,b[j+1]??0,u));
 p[1]=deckHeight?.(time,p[0],p[1])??p[1];
 const speed=Math.hypot(a[1]-b[1],a[3]-b[3]);
 const delta=b[4]-a[4];p[3]=a[4]+Math.atan2(Math.sin(delta),Math.cos(delta))*u;
 const stride=reduced?0:smooth(0,.24,u)*(1-smooth(.76,1,u))*Math.min(1,speed*.28);
 cast.actor.position.set(p[0],p[1],p[2]);
 cast.actor.rotation.y=p[3];cast.model.rotation.set(p[4],0,0);
 cast.model.position.y=cast.lift;
 const dx=b[1]-a[1],dz=b[3]-a[3],sin=Math.sin(p[3]),cos=Math.cos(p[3]);
 const walk=reduced||(!deckHeight&&Math.abs(b[2]-a[2])>.1)?null:
  storyWalk(u,dx*cos-dz*sin,dx*sin+dz*cos);
 for(const foot of cast.feet){
  foot.mesh.position.copy(foot.position);
  foot.mesh.rotation.x=foot.x;
 }
 placeStoryFeet(cast.model,cast.feet,walk,cast.height);
 // Carry hands forward and fold the wings back before entering the narrow passage.
 const handTurn=passageClearance*.52;
 for(const [n,hand] of cast.hands.entries()){
  hand.mesh.position.x=hand.x*Math.cos(handTurn);
  hand.mesh.position.y=hand.y;
  hand.mesh.position.z=hand.z+Math.abs(hand.x)*Math.sin(handTurn)+stride*Math.cos(time*10+n*Math.PI)*.45;
 }
 for(const wing of cast.wings)wing.group.rotation.y=wing.yaw+wing.side*.84*passageClearance;
 for(const eye of cast.eyes)eye.mesh.scale.y=eye.y*(.97-.22*smooth(.91,.99,(time*.39)%1));
 // Feet stay on their supporting surface through slope changes and tilts.
 cast.actor.updateMatrixWorld(true);
 let lift=-Infinity;
 const modelParentInverse=cast.actor.parent.matrixWorld.clone().invert();
 for(const {mesh} of cast.feet){
  const e=new THREE.Matrix4().multiplyMatrices(modelParentInverse,mesh.matrixWorld).elements;
  const sole=e[13]-Math.hypot(e[1],e[5],e[9])*(mesh.geometry.parameters?.radius??1);
  lift=Math.max(lift,(deckHeight?.(time,e[12],p[1])??p[1])-sole);
 }
 if(Number.isFinite(lift))cast.model.position.y+=lift;
 keepStoryPalmsClose(cast.model);
 return p;
}

// Keep the bend, red light and all four mouths in the shot together. Fit
// against the camera's actual aspect, including portrait and split screen.
export function frameCoastalCatchment(eye,aim,filmCamera,pan){
 const {mole,channels}=WATER_SOURCE_SITE;
 const [start,,tip]=mole;
 aim.set((start[0]+tip[0])*.5,-85,-231-3*pan);
 const back=new THREE.Vector3(33-6*pan,125,76-5*pan).normalize();
 const right=new THREE.Vector3().crossVectors(filmCamera.up,back).normalize();
 const up=new THREE.Vector3().crossVectors(back,right);
 const vSlope=Math.tan(filmCamera.fov*Math.PI/360),hSlope=vSlope*filmCamera.aspect;
 let distance=0;
 const point=new THREE.Vector3();
 const include=(x,y,z)=>{
  point.set(x,y,z).sub(aim);
  const margin=Math.max(Math.abs(point.dot(right))/(hSlope*.83),Math.abs(point.dot(up))/(vSlope*.72));
  distance=Math.max(distance,point.dot(back)+margin);
 };
 for(const [x,z] of mole)include(x,-84.9,z);
 include(tip[0],-80,tip[1]);
 for(const [x,z,w,d] of channels){include(x+w/2,-86,z+d/2);include(x-w/2,-86,z+d/2)}
 // Reserve headroom for the rest of the shore on wide screens.
 eye.copy(aim).addScaledVector(back,Math.max(119,distance));
}

export function createSkyRescuePlayback(station,{start,heading,makeModel,disposeModel,heroId,baltiaId,guideExit,reduced=false}){
 const stage=station.userData.rainInspection;
 const castRoot=new THREE.Group();castRoot.name='sky-rescue-cast';station.add(castRoot);
 const hero=inspectionCast(castRoot,makeModel,heroId,station.scale.x);
 const baltia=inspectionCast(castRoot,makeModel,baltiaId,station.scale.x);
 const N=Math.PI,W=-Math.PI/2,E=Math.PI/2;
 const rise=x=>(x-84)*14/27;
 const grade=x=>(x-56)*5/43;
 // Time, position above the set's floor, facing, torso lean. Positions are
 // shared by all cameras including either side of the town intercut.
 const h=[
  [0,start.x,start.y,start.z,heading],[.9,80,0,-52,E],[1.7,84,0,-52,E],
  [3.25,97,rise(97),-52,E],[4.8,111,14,-52,E],[6.6,130,14,-52,N],
  [12.6,130,14,-52,N,.12],[34.9,130,14,-52,N,.12],[36.8,130,14,-55,N,.04],
  [37.46,127.8,14,-59.15,N,.14],[38.28,130,5,-69,N,.19],[39.32,133,5,-81,0,.15],
  [40.5,135.23,5,-83.75,.02,.12],[41.3,134.23,5,-83.73,.10,.12],
  [43,134.3,5,-82,.15,.04],[44,134.3,5,-84,.15,.14],
  [49.75,134.3,5,-84,W,.04],[52.05,115.4,5,-74.0,W,.08],[52.9,112.2,5,-72.85,W,.10],
  [55.5,93.5,grade(93.5),-74,W,.03],[57.9,66,grade(66),-74,W],
  [60.0,51.1,0,-57,0],[63.15,51.1,0,-46,0],[63.5,50.25,0,-43,0],[64.5,50.7,0,-27.9,E],
  [65.2,59,0,-28,E],[65.95,70,0,-28,E,.08],[66.85,86,0,-28,E],
  [69.2,86,0,-28,E,.135],[71,86,0,-28,E,.08],[77.8,86,0,-28,E,.08],[79,86,0,-28,SKY_RESCUE_EXIT_HEADING],
 ];
 const b=[
  [0,148,5,-73,.03,.105],[5.9,148,5,-72.3,.04,.06],[8.25,147.3,5,-73.2,0,.05],
  [9.9,147,5,-73.3,2.8,-.13],[12.8,147,5,-73.3,2.8,-.05],[34.8,147,5,-73.3,2.8,-.05],
  [35.45,147,5,-76.8,N,.23],[37.4,147.8,5,-89.4,.06,.27],[39.25,147.3,5,-85.9,0,.17],
  [40.5,147.1,5,-83.8,.01,.155],[41.3,146.3,5,-83.9,.08,.14],
  [43,146.2,5,-80.4,.23,.09],[44,146.2,5,-79,.05,.12],
  [45.9,144.9,5,-66.8,0,.085],[48.5,118.2,5,-67,W],[49.7,113.8,5,-74,W],
  [52.1,94.1,grade(94.1),-74,W,.12],[53.5,85,grade(85),-74,W,.09],
  [55.6,65,grade(65),-74,W],[57.54,52.3,0,-61,0],[59.5,51.3,0,-45,0],
  [60.0,50.2,0,-43,0],[60.36,50.7,0,-38.5,0],[60.75,50.7,0,-33,0],[61.16,50.4,0,-27.9,E,.10],[61.74,56.8,0,-28,E,.08],
  [62.8,57.3,0,-28,E,.04],[64.05,70,0,-28,E],[65.15,86,0,-27.7,E],
  [66.7,94,0,-42,0,.045],[68.8,94,0,-42,0,.20],
  // Baltia heads back to his usual station post during the report in town.
  [69.42,104.5,0,-41.2,E,.03],[71,106,0,-13,.05],[73.75,100,0,39,0],
  [75.6,66,0,59,W],[77.35,guideExit.x,0,guideExit.z,guideExit.heading],
  [79,guideExit.x,0,guideExit.z,guideExit.heading],
 ];
 const lens=[
  [0,[62,10,-37],[92,5,-52]],[2.0,[79,10,-33],[99,8,-53]],
  [5.25,[113,29,-31],[139,12,-66]],[6.02,[169,20,-102],[153,9.8,-70]],
  [8.15,[169,19,-97],[152,9.7,-70]],
  [10.12,[173,18,-92],[148,12,-71]],[14.7,[159,21,-88],[135,13,-74]],
[34.8,[161,29,-79],[137,14,-69]],[36.2,[157,24,-79],[135,14.5,-66]],
  [37.45,[155,23,-79],[135,14.1,-67]],[39.48,[159,21,-62],[140,10,-80]],
  [43.95,[159,19,-57],[137,9,-78]],[47.7,[125,21,-48],[115,8,-74]],
  [55.9,[111,19,-51],[95,6,-74]],[57.1,[70,11.5,-51],[64,5,-73]],
  [64.16,[83,11,-16],[64,4.5,-28]],
  [66.7,[103,11,-19],[82,7,-34]],[71,[106,12,-16],[86,5.5,-36]],
  [77.7,[103,11,-19],[86,6,-34]],[79,[110,13,-14],[88,8,-33]],
 ];
 const aim=v(),eye=v(),gripPoint=v(),handWorld=v();
 const diverterLock=stage.getObjectByName('diverter-lock');
 const insideLatch=station.getObjectByName('sky-station-old-passage-inside-latch');
 function reachForLatch(latch,weight,clearance=0){
  if(weight<=.001||!latch||baltia.hands.length<2)return;
  latch.localToWorld(gripPoint.set(0,0,clearance));
  const hand=baltia.hands.reduce((nearest,{mesh})=>!nearest||
   mesh.getWorldPosition(handWorld).distanceToSquared(gripPoint)<nearest.getWorldPosition(aim).distanceToSquared(gripPoint)?mesh:nearest,null);
  const current=hand.getWorldPosition(handWorld);
  const distance=current.distanceTo(gripPoint);
  if(distance>.001){
   current.lerp(gripPoint,Math.min(1,station.scale.x*2.45/distance)*weight);
   hand.position.copy(hand.parent.worldToLocal(current));
   keepStoryPalmClose(baltia.model,hand);
  }
 }
 function sample(seconds,filmCamera){
  const frame=skyRescueFrame(seconds),{t}=frame;
  const lower=(x,y)=>Math.min(5,Math.max(0,grade(x)));
  const heroDeck=(s,x,y)=>{
   if(s>=.9&&s<=4.8){
    const stepOntoDeck=smooth(104,107.4,x)*(1-smooth(109.45,111,x));
    return Math.min(14,Math.max(0,rise(x))+stepOntoDeck);
   }
   return s>=52.9&&s<=60?lower(x,y):y;
  };
  const baltiaDeck=(s,x,y)=>s>=49.7&&s<=57.54?lower(x,y):y;
  const tuck=smooth(59.0,60.05,t)*(1-smooth(64.4,65.45,t));
  const hp=walkPose(hero,h,t,reduced,heroDeck),bp=walkPose(baltia,b,t,reduced,baltiaDeck,tuck);
  baltia.model.rotation.x+=.095*(smooth(10.08,10.46,t)-smooth(10.46,10.92,t));
  stage.userData.pose(t);
  if(diverterLock){
   const nearFace=Math.sign(diverterLock.worldToLocal(baltia.actor.getWorldPosition(aim)).z);
   reachForLatch(diverterLock,smooth(5.98,6.39,t)*(1-smooth(7.93,8.32,t)),nearFace*1.24);
  }
  reachForLatch(insideLatch,smooth(61.26,61.57,t)*(1-smooth(61.98,62.24,t)),.85);
  // Catch the breath at the lip, open on the name, then hold the final vowel through the descent.
  const inhale=smooth(36.78,36.98,t)*(1-smooth(37.02,37.12,t));
  const call=smooth(37.02,37.18,t)*(1-smooth(39.21,39.48,t));
  const vowel=call*(.55+.45*smooth(37.47,37.75,t));
  const speaks=frame.line.startsWith('セハルネ');
  if(hero.mouth){
   hero.mouth.visible=inhale>.02||speaks;
   const syllable=speaks&&!call?(reduced?.36:.35+.13*Math.sin(t*13)):0;
   hero.mouth.scale.set(2.05+.44*call,.33+.42*inhale+2.42*vowel+syllable,.62);
  }
  const speaking=frame.line.startsWith('バルティア');
  if(baltia.mouth){
   baltia.mouth.visible=speaking;
   baltia.mouth.scale.set(2.16,.44+(reduced?0:(.5+.5*Math.sin(t*12))*.78),.48);
  }
  // Palms stay on their respective bodies. The small shared displacement
  // after the grab carries the contact through the slide.
  const touch=smooth(39.25,40.5,t)*(1-smooth(41.7,43,t));
  if(touch>0 && hero.hands[1]){
   const palm=hero.hands[1].mesh;
   palm.position.y+=touch*1.7;
   keepStoryPalmClose(hero.model,palm);
  }
  if(touch>0 && baltia.hands[0]){
   const palm=baltia.hands[0].mesh;
   palm.position.y+=touch*1.2;
   keepStoryPalmClose(baltia.model,palm);
  }
  let i=lens.findIndex(row=>row[0]>t);if(i<0)i=lens.length-1;i=Math.max(1,i);
  const [a,z]=[lens[i-1],lens[i]],u=smooth(a[0],z[0],t);
  eye.fromArray(a[1]).lerp(v(...z[1]),u);aim.fromArray(a[2]).lerp(v(...z[2]),u);
  if(t>=8.16&&t<10.12){
   const pan=smooth(8.16,10.12,t);
   frameCoastalCatchment(eye,aim,filmCamera,pan);
  }
  if(t>=57.85&&t<61.32){
   const follow=smooth(57.85,61.32,t);
   eye.set(72,11,-56+7*follow);
   aim.set(56-6*follow,4.3,-64+19*follow);
   filmCamera.fov=Math.max(filmCamera.fov,54);
   filmCamera.updateProjectionMatrix();
  }else if(t>=61.32&&t<64.16){
   const follow=smooth(61.32,64.16,t);
   eye.set(78+5*follow,9+2*follow,-24+8*follow);
   aim.set(58+6*follow,4.5,-28);
   filmCamera.fov=Math.max(filmCamera.fov,52);
   filmCamera.updateProjectionMatrix();
  }
  if(filmCamera.aspect<1.0&&(t<8.16||t>=10.12))eye.lerp(aim,-.42*(1-filmCamera.aspect));
  filmCamera.position.copy(station.localToWorld(eye));filmCamera.lookAt(station.localToWorld(aim));
  return {...frame,hero:hp,baltia:bp};
 }
 function dispose(){
  stage.userData.pose(-1);castRoot.removeFromParent();
  disposeModel(hero.model);disposeModel(baltia.model);
 }
 return {sample,dispose,actors:[hero,baltia]};
}

const STATION_MEETING_SECONDS=32.2;
export const STATION_LATCH_SECONDS=5.45;

export function createSkyStationMeeting(station,{makeModel,disposeModel,heroId,baltiaId,start,heading,guide,guideHeading,diagram,reduced}){
 const passage=station.getObjectByName('sky-station-old-passage');
 const latch=passage?.getObjectByName('sky-station-old-passage-latch');
 if(!latch||!diagram)throw new Error('旧連絡通路の扉または空の図がありません。');
 const root=new THREE.Group();
 root.name='sky-station-meeting-cast';station.add(root);
 const hero=inspectionCast(root,makeModel,heroId,station.scale.x);
 const baltia=inspectionCast(root,makeModel,baltiaId,station.scale.x);
 hero.actor.name='station-meeting-seharune';baltia.actor.name='station-meeting-baltia';
 const latchRest=latch.position.clone();
 const toStation=(object,point)=>station.worldToLocal(object.localToWorld(point));
 const map=new THREE.CanvasTexture(diagram);
 map.colorSpace=THREE.SRGBColorSpace;
 const paper=new THREE.Group();
 paper.name='持参した洞窟の図';
 const backingGeo=new THREE.BoxGeometry(7.25,3.98,.12),artGeo=new THREE.PlaneGeometry(6.95,3.76);
 const backingMat=new THREE.MeshStandardMaterial({color:0xd3bd91,roughness:.96});
 const artMat=new THREE.MeshBasicMaterial({map,toneMapped:false});
 const illustration=new THREE.Mesh(artGeo,artMat);illustration.position.z=.071;
 paper.add(new THREE.Mesh(backingGeo,backingMat),illustration);
 root.add(paper);

 const home=v(start.x,start.y,start.z);
 const separation=v(guide.x-start.x,0,guide.z-start.z).normalize();
 if(separation.lengthSq()<.5)separation.set(0,0,-1);
 const side=v(-separation.z,0,separation.x);
 if(side.x<0)side.negate();
 const talkHeading=Math.atan2(separation.x+.47*side.x,separation.z+.47*side.z);
 const faceGuide=Math.atan2(-separation.x+.68*side.x,-separation.z+.68*side.z);
 const west=-Math.PI*.5;
 // Conversational poses lean in. Keep their bodies outside the ordinary
 // interaction radius until they turn back to their gameplay poses.
 const talk=home.clone().addScaledVector(separation,-6.3);
 const outerZ=Math.max(63,talk.z);
 const outerX=talk.z<guide.z-3?(talk.x<guide.x?Math.min(talk.x,25):Math.max(talk.x,62)):talk.x;
 const routeHeading=Math.atan2(outerX-67,outerZ-56);
 const towardTalk=Math.atan2(talk.x-outerX,talk.z-outerZ);
 const towardHome=Math.atan2(home.x-talk.x,home.z-talk.z);
 const towardGuide=Math.atan2(guide.x-57.2,guide.z-49.7);
 const h=[
  [0,89,0,-17.8,west,.035],[5.85,89,0,-17.8,west,.035],
  [6.8,89,0,-13.7,0],[9.05,85,0,16,0],[11.45,80,0,45.6,0],
  [12.1,67,0,56,routeHeading],[13.25,outerX,0,outerZ,towardTalk],
  [13.84,outerX,talk.y,talk.z,towardTalk],[14.5,talk.x,talk.y,talk.z,talkHeading],
  [15.6,talk.x,talk.y,talk.z,talkHeading],[16.35,talk.x,talk.y,talk.z,talkHeading,.10],
  [19.1,talk.x,talk.y,talk.z,talkHeading,.10],[20.3,talk.x,talk.y,talk.z,talkHeading],
  [29.4,talk.x,talk.y,talk.z,talkHeading],[30.15,talk.x,talk.y,talk.z,towardHome],
  [31.75,home.x,home.y,home.z,heading],[STATION_MEETING_SECONDS,home.x,home.y,home.z,heading]
 ];
 const b=[
  [0,72.55,0,-22.5,west,.07],[1.05,72.55,0,-22.5,west,.11],
  [2.05,72.55,0,-22.5,west+.30,-.025],[4.5,72.55,0,-22.5,west,.07],
  [6.20,72.55,0,-22.5,west,.08],[7.15,74.5,0,-12,0],
  [9.0,67.5,0,18,0],[11.1,57.5,0,38,0],[12.48,57.2,0,49.7,towardGuide],
  [14.15,guide.x,guide.y,guide.z,faceGuide],[15.6,guide.x,guide.y,guide.z,faceGuide],
  [16.34,guide.x,guide.y,guide.z,faceGuide,.19],[19.1,guide.x,guide.y,guide.z,faceGuide,.19],
  [20.3,guide.x,guide.y,guide.z,faceGuide],[29.4,guide.x,guide.y,guide.z,faceGuide],
  [30.32,guide.x,guide.y,guide.z,guideHeading],[STATION_MEETING_SECONDS,guide.x,guide.y,guide.z,guideHeading]
 ];
 const lines=[
  [2.13,3.34,'セハルネ「そこも通るの？」'],
  [3.57,6.75,'バルティア「風が強くて表の道を通れないときは、ここから駅に戻れるんだ」'],
  [16.1,20.67,'バルティア「この三本線、アマネ星の観測所でも見たよ。昔の観測記録が、まだ残ってるはず」'],
  [20.87,22.19,'セハルネ「地球の空のことも？」'],
  [22.44,25.70,'バルティア「そこまでは知らない。……観測所から坂を下りたところに、僕の両親が住んでるんだ」'],
  [25.79,29.36,'バルティア「もし会ったら、僕は元気だって伝えてくれる？」']
 ];
 const worldPoint=v(),eye=v(),aim=v(),latchPoint=v();
 const sheetCenter=v(),paperUp=v(),paperNormal=v(),paperRight=v();
 const paperBasis=new THREE.Matrix4();
 const heroPalm=v(),carryNormal=v(),carryUp=v(0,1,0),carryRight=v(),carryPoint=v();
 const carryRotation=new THREE.Quaternion();
 const readingDirection=side.x*separation.z-side.z*separation.x<0?1:-1;
 const mid=v(),follow=v();
 const handPosition=hand=>toStation(hand.mesh,worldPoint.set(0,0,0));
 function guideHand(cast,hand,target,weight){
  const local=cast.model.worldToLocal(station.localToWorld(worldPoint.copy(target)));
  hand.mesh.position.lerp(local,weight);
  keepStoryPalmClose(cast.model,hand.mesh);
 }
 const guideByLatch=baltia.hands[1];
 // Face one another with the paper at their side, clear of both bodies.
 const heroHolding=side.dot(v(Math.cos(talkHeading),0,-Math.sin(talkHeading)))>0?hero.hands[1]:hero.hands[0];
 function sample(seconds,camera){
  const t=Math.min(seconds,STATION_MEETING_SECONDS);
  walkPose(hero,h,t,reduced);walkPose(baltia,b,t,reduced);
  const close=smooth(4.80,STATION_LATCH_SECONDS,t);
  latch.position.copy(latchRest);latch.position.x-=.62*(1-close);
  const press=smooth(.46,1.13,t)*(1-smooth(1.70,2.16,t))+smooth(4.52,4.92,t)*(1-smooth(5.84,6.40,t));
  if(press){
   latchPoint.copy(toStation(latch,v(-.84,0,-.49)));
   latchPoint.x+=.52;
   guideHand(baltia,guideByLatch,latchPoint,press);
  }

  paper.visible=t>=14.32&&t<31.96;
  if(paper.visible){
   heroPalm.copy(handPosition(heroHolding));
   // Seharune supports the near edge while Baltia leans in to read.
   paperUp.copy(side).multiplyScalar(-.88);paperUp.y=.475;
   paperRight.copy(separation).multiplyScalar(readingDirection);
   paperNormal.crossVectors(paperRight,paperUp).normalize();
   paper.quaternion.setFromRotationMatrix(paperBasis.makeBasis(paperRight,paperUp,paperNormal));
   sheetCenter.copy(heroPalm).addScaledVector(separation,3.18).addScaledVector(side,.6);
   sheetCenter.y+=.31;
   paper.position.copy(sheetCenter);
   const carrying=smooth(29.52,30.17,t);
   if(carrying){
    carryNormal.copy(heroPalm).sub(hero.actor.position);carryNormal.y=0;carryNormal.normalize();
    carryRight.crossVectors(carryUp,carryNormal);
    carryRotation.setFromRotationMatrix(paperBasis.makeBasis(carryRight,carryUp,carryNormal));
    carryPoint.copy(heroPalm).addScaledVector(carryNormal,1.58);
    carryPoint.addScaledVector(carryRight,-2.95*carryRight.dot(separation));
    paper.position.lerp(carryPoint,carrying);
    paper.quaternion.slerp(carryRotation,carrying);
   }
  }

  if(t<1.8){
   const drift=reduced?0:smooth(0,1.8,t);
   eye.set(88.5-1.7*drift,13.2,-32.2+1.1*drift);
   aim.set(69.4,10.35,-27.4);
  }else if(t<6.42){
   eye.set(91.6,14.4,-40.9);
   aim.set(78.4,6.6,-22.4);
  }else if(t<14.35){
   follow.copy(hero.actor.position).lerp(baltia.actor.position,.5);
   eye.copy(follow).add(v(35,20,15));follow.y+=6.3;aim.copy(follow);
  }else{
   mid.copy(hero.actor.position).lerp(guide,.5);
   const read=reduced?0:smooth(14.35,16.95,t)*(1-smooth(18.65,20.3,t));
   eye.copy(mid).addScaledVector(side,33-3.6*read).addScaledVector(separation,-2.9-1.9*read);
   eye.y=12.5+5.0*read;
   aim.copy(mid).addScaledVector(side,1.65*read).addScaledVector(separation,-1.75);aim.y=5.8+read*.30;
  }
  if(camera.aspect<1)eye.lerp(aim,-(1-camera.aspect)*.60);
  camera.position.copy(station.localToWorld(eye));
  camera.lookAt(station.localToWorld(aim));
  return {line:lines.find(([a,z])=>t>=a&&t<z)?.[2]??'',done:t>=STATION_MEETING_SECONDS,
   fade:Math.max(1-smooth(0,.27,t),smooth(31.48,STATION_MEETING_SECONDS,t))};
 }
 function dispose(){
  latch.position.copy(latchRest);root.removeFromParent();
  disposeModel(hero.model);disposeModel(baltia.model);
  backingGeo.dispose();artGeo.dispose();backingMat.dispose();artMat.dispose();map.dispose();
 }
 return {sample,dispose};
}
export const SKY_DELIVERY_FAREWELL_SECONDS = 6.7;

export function rainWaterCabinCount(stage){
 if(stage==='water-loaded'||stage==='water-landed')return 2;
 return stage==='one-crate'?1:0;
}

export function createRainWaterCanister(index=0){
 const group=new THREE.Group();
 const owned=[];
 const ink=(color,features={})=>{const material=new THREE.MeshStandardMaterial({color,roughness:.64,...features});owned.push(material);return material;};
 const metal=ink(0x536876),strap=ink(0x273f4c),water=ink(0x69c9d8,{roughness:.27});
 const glass=ink(0xc7ebef,{transparent:true,opacity:.29,depthWrite:false,roughness:.22});
 const part=(geometry,material,x,y,z)=>{
  const p=new THREE.Mesh(geometry,material);owned.push(geometry);p.position.set(x,y,z);group.add(p);return p;
 };
 const box=(size,material,x,y,z)=>part(new THREE.BoxGeometry(...size),material,x,y,z);
 box([3.65,.24,3.55],metal,0,.12,0);
 box([3.65,.29,3.55],metal,0,3.59,0);
 box([3.52,3.36,3.42],glass,0,1.92,0).renderOrder=1;
 const waterHeight=index===0?2.28:2.07;
 box([3.38,waterHeight,3.27],water,0,.26+waterHeight/2,0);
 box([3.47,.075,3.35],ink(0xa2e8eb),0,.261+waterHeight,0);
 for(const x of [-1.73,1.73])for(const z of [-1.67,1.67])box([.14,3.38,.16],metal,x,1.91,z);
 part(new THREE.CylinderGeometry(.60,.60,.26,16),strap,-.89,3.85,.87);
 const handle=[-.65,0,.65].map(x=>box([.16,1,.21],strap,x,3.86,-.58));
 const up=v(0,1,0),span=v(),gripPoint=v(),anchorA=v(-.65,3.68,-.58),anchorB=v(.65,3.68,-.58);
 const leftGrip=v(),rightGrip=v();
 function poseCarryGrip(palm,weight=0){
  if(weight>0)group.worldToLocal(gripPoint.copy(palm));
  leftGrip.set(-.65,4.03,-.58).lerp(gripPoint,weight);
  rightGrip.set(.65,4.03,-.58).lerp(gripPoint,weight);
  leftGrip.x-=.27*weight;rightGrip.x+=.27*weight;
  const points=[anchorA,leftGrip,rightGrip,anchorB];
  for(const [i,bar] of handle.entries()){
   const [a,b]=[points[i],points[i+1]];
   span.subVectors(b,a);bar.position.copy(a).lerp(b,.5);
   bar.scale.y=span.length()+.07;
   if(span.lengthSq()>1e-6)bar.quaternion.setFromUnitVectors(up,span.normalize());
  }
 }
 poseCarryGrip(null);
 const canvas=createRainWaterTagCanvas();
 if(canvas){
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;owned.push(texture);
  const mark=new THREE.MeshBasicMaterial({map:texture,toneMapped:false,transparent:true,polygonOffset:true,polygonOffsetFactor:-2});
  owned.push(mark);
  const removable=index===1;
  const width=removable?2.04:2.8;
  const label=part(new THREE.PlaneGeometry(width,width*canvas.height/canvas.width),mark,
    removable?-1.505:0,removable?3.755:2.5,removable?-.72:1.83);
  if(removable)label.rotation.set(-Math.PI/2,-Math.PI/2,0,'YXZ');
  label.name='海沿いの集水所の荷札';label.renderOrder=2;
 }
 group.name='密閉した雨水の容器 '+(index+1);
 return {group,poseCarryGrip,dispose(){group.removeFromParent();owned.forEach(item=>item.dispose());}};
}

export function createSkyWaterCart({empty=false}={}){
 const cart=new THREE.Group(),material=new THREE.MeshStandardMaterial({color:0x6d5440,roughness:.84});
 cart.name='二便目の水を運ぶ荷車';
 const rubber=new THREE.MeshStandardMaterial({color:0x344c52,roughness:.74});
 const edge=new THREE.MeshStandardMaterial({color:0xa48260,roughness:.70});
 const parts=[],wheels=[];
 function part(geometry,ink,x,y,z){
  const mesh=new THREE.Mesh(geometry,ink);mesh.position.set(x,y,z);mesh.castShadow=true;cart.add(mesh);parts.push(geometry);return mesh;
 }
 part(new THREE.BoxGeometry(8.9,.58,10.3),material,0,2.15,0);
 for(const x of [-4.28,4.28])part(new THREE.BoxGeometry(.33,.72,10),edge,x,2.60,0);
 for(const z of [-3.45,3.45])for(const x of [-4.47,4.47]){
  const wheel=part(new THREE.CylinderGeometry(1.43,1.43,.76,18),rubber,x,1.43,z);
  wheel.rotation.z=Math.PI/2;
  part(new THREE.CylinderGeometry(.55,.55,.90,12),edge,x,1.43,z).rotation.z=Math.PI/2;
  wheels.push(wheel);
 }
 for(const x of [-3.6,3.6])part(new THREE.BoxGeometry(.38,1.42,.37),edge,x,2.49,-5.24);
 part(new THREE.BoxGeometry(7.5,.29,.36),edge,0,3.18,-5.24);
 const cans=empty?[]:[0,1].map(createRainWaterCanister);
 function load(){
  cans.forEach(({group,poseCarryGrip},i)=>{
   poseCarryGrip(null);
   cart.add(group);group.position.set(0,2.44,i===0?-2.35:2.35);group.rotation.set(0,0,0);
  });
 }
 load();
 return {cart,cans,load,deckHeight:2.44,roll(distance){for(const wheel of wheels)wheel.rotation.x=distance*.70;},dispose(){
  cart.removeFromParent();cans.forEach(can=>can.dispose());parts.forEach(p=>p.dispose());
  material.dispose();rubber.dispose();edge.dispose();
 }};
}

const waterLoadingLines=[
 [3.0,7.3,'バルティア「この水、アマネ星まで運んでくれる？　両親に届けたいんだ」'],
 [7.68,9.92,'セハルネ「全部、家まで運べるかな」'],
 [10.22,15.03,'バルティア「着陸場の荷車が使えるよ。一つずつ下ろせるように分けてある」'],
 [16.25,18.55,'セハルネ「これ、どこで集めたの？」'],
 [19.02,23.19,'バルティア「海沿いの集水所にたまった雨水だよ。……僕が用意した」'],
];

export function createSkyWaterLoading(station,{
 makeModel,disposeModel,heroId,baltiaId,start,heading,guide,cartRig,craft,diagram,reduced,
}){
 const {cart,cans}=cartRig,cartHome=cart.position.clone(),cartYaw=cart.rotation.y;
 const root=new THREE.Group();root.name='sky-water-loading-cast';station.add(root);
 const hero=inspectionCast(root,makeModel,heroId,station.scale.x);
 const baltia=inspectionCast(root,makeModel,baltiaId,station.scale.x);
 const parent=craft.craftAssembly;
 const texture=new THREE.CanvasTexture(diagram);texture.colorSpace=THREE.SRGBColorSpace;
 const paper=new THREE.Mesh(new THREE.PlaneGeometry(6.45,3.94),new THREE.MeshBasicMaterial({
  map:texture,side:THREE.DoubleSide,toneMapped:false}));
 paper.name='海岸で見つけた空の図';root.add(paper);
 const local=(x,y,z)=>station.worldToLocal(parent.localToWorld(v(x,y,z)));
 const end=local(146,0,4),waiting=local(143,0,22);
 const turn=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
 const direction=guide.clone().sub(start).setY(0).normalize();
 const visitor=start.clone().addScaledVector(direction,-3.6);
 const faceHero=turn(visitor,guide),faceGuide=turn(guide,visitor);
 const aimCart=turn(visitor,cartHome);
 const between=visitor.clone().lerp(guide,.43);
 const side=v(-direction.z,0,direction.x);
 if(side.z<0)side.negate();
 const row=(t,p,yaw,pitch=0)=>[t,p.x,p.y,p.z,yaw,pitch];
 const heroTalk=[
  row(0,start,heading),row(1.08,visitor,faceHero,.10),row(7.42,visitor,faceHero),
  row(14.95,visitor,aimCart,.11),row(15.65,visitor,aimCart,.14),row(16.21,visitor,faceHero),
  row(23.2,visitor,faceHero),row(24.5,visitor,aimCart),
 ];
 const guideTalk=[
  row(0,guide,faceGuide),row(1.18,guide,faceGuide,.15),row(2.42,guide,faceGuide),
  row(18.65,guide,faceGuide),row(21.92,guide,turn(guide,cartHome),.08),
  row(23.49,guide,faceGuide,.058),row(24.5,guide,faceGuide),
 ];
 const eye=v(),aim=v(),point=v(),otherHand=v(),across=v(),actualGrip=v();
 const padYaw=parent.getWorldQuaternion(new THREE.Quaternion());
 const relativeYaw=new THREE.Euler().setFromQuaternion(padYaw,'YXZ').y-station.rotation.y;
 const approach=-Math.PI/2+relativeYaw;
 const deck=x=>{
  const {rampOpenPosition,rampOpenRotation}=craft;
  const rail=rampOpenPosition.y+Math.sin(rampOpenRotation)*(x-rampOpenPosition.x)+Math.cos(rampOpenRotation)*1.825;
  return x>117.5?0:x<37?craft.cabinFloorTopY:Math.max(0,rail);
 };
 const cartAt=(x,y,z)=>{
  cart.position.copy(local(x,y,z));
  cart.rotation.set(0,approach,0);
  cart.rotateX(x>=39&&x<=116?craft.rampOpenRotation:0);
 };
 const actorPath=[
  row(24.5,local(150,0,0),approach),row(27.10,local(140,0,0),approach),
  row(32.85,local(50.3,deck(50.3),0),approach),
  row(33.26,local(48.7,deck(48.7),-7.4),approach-.35),
  row(34.54,local(40.8,deck(40.8),-11.5),approach+.28),
  row(34.94,local(51.9,deck(51.9),-11.7),approach+.39),
  row(35.19,local(51,deck(51),0),approach),
  row(35.51,local(47.5,deck(47.5),8.6),approach+.50),
  row(36.48,local(40.9,deck(40.9),11.5),approach-.22),
  row(36.77,local(51.9,deck(51.9),11.7),approach-.35),
  row(37.0,local(51.3,deck(51.3),0),approach+Math.PI),row(40.6,end,approach+Math.PI),row(42.8,end,approach+Math.PI),
 ];
 const support=(time,x,y)=>{
  if(time<27.1||time>=40.6)return y;
  const craftPoint=parent.worldToLocal(station.localToWorld(v(x,0,end.z)));
  return local(craftPoint.x,deck(craftPoint.x),0).y;
 };
 const guideAtPad=[row(0,waiting,approach),row(43,waiting,approach)];
 const endTime=42.8;
 function sample(t,camera){
  const atStation=t<24.50;
  const line=waterLoadingLines.find(([a,b])=>t>=a&&t<b)?.[2]??'';
  if(atStation){
   walkPose(hero,heroTalk,t,reduced);walkPose(baltia,guideTalk,t,reduced);
   paper.visible=true;
   const [left,right]=hero.hands;
   if(left&&right){
    station.worldToLocal(left.mesh.getWorldPosition(point));
    station.worldToLocal(right.mesh.getWorldPosition(otherHand));
    across.copy(otherHand).sub(point);
    paper.rotation.set(-.97,Math.atan2(-across.z,across.x),0,'YXZ');
    paper.position.copy(point.lerp(otherHand,.5)).addScaledVector(direction,.51);
    paper.position.y+=.35;
    paper.scale.x=(across.length()+.4)/6.45;
   }else{
    paper.rotation.set(-.97,faceHero,0,'YXZ');
    paper.position.copy(visitor).add(v(0,5,0)).addScaledVector(direction,3.9);
   }
   if(t<1.4||t>=14.5&&t<16.07){
    aim.copy(cartHome).add(v(0,4.7,0));
    eye.copy(aim).add(v(camera.aspect<1?13:8,8,19));
   }else if(t<2.85){
    aim.copy(paper.position).add(v(0,1.1,0));
    eye.copy(aim).addScaledVector(side,camera.aspect<1?26:19).addScaledVector(direction,-3.5);eye.y+=11;
   }else{
    aim.copy(between).add(v(0,5.4,0));
    eye.copy(aim).addScaledVector(side,camera.aspect<1?39:33).addScaledVector(direction,-3);
    eye.y+=7;
   }
   camera.position.copy(station.localToWorld(eye));camera.lookAt(station.localToWorld(aim));
  }else{
   paper.visible=false;
   const forward=smooth(27.1,32.85,t),back=smooth(37.0,40.6,t);
   const x=mix(mix(128,38.3,forward),129,back);
   cartAt(x,deck(x),0);
   cartRig.roll((128-x)*(back>0?-1:1));
   walkPose(hero,actorPath,t,reduced,support);
   walkPose(baltia,guideAtPad,t,reduced);
   if(t<32.85){
    const grip=smooth(26.58,27.14,t)*(1-smooth(32.42,32.83,t));
    for(const [i,{mesh}] of hero.hands.entries()){
     cart.localToWorld(point.set(i===0?-2.7:2.7,3.18,-5.24));
     mesh.position.lerp(hero.model.worldToLocal(point),grip);
     keepStoryPalmClose(hero.model,mesh);
    }
   }
   for(const [i,{group,poseCarryGrip}] of cans.entries()){
    const sliding=i===0?smooth(33.28,34.66,t):smooth(35.48,36.68,t);
    if(sliding===0){poseCarryGrip(null);continue;}
    root.add(group);
    const from=local(38.3+(i===0?2.35:-2.35),deck(38.3)+2.44,0);
    group.position.copy(from).lerp(local(29.2,craft.cabinFloorTopY,i===0?-9.5:9.5),sliding);
    group.position.y+=Math.sin(sliding*Math.PI)*1.75;
    group.rotation.set(0,mix(approach,relativeYaw,sliding),0);
    if(sliding<1){
     const pointOnCan=group.localToWorld(point.set(i===0?.84:-.84,4.18,-.58));
     const hand=hero.hands.reduce((nearest,{mesh})=>!nearest||
       mesh.getWorldPosition(actualGrip).distanceToSquared(pointOnCan)<
          nearest.getWorldPosition(otherHand).distanceToSquared(pointOnCan)?mesh:nearest,null);
     if(hand){
      const grip=smooth(0,.17,sliding)*(1-smooth(.76,1,sliding));
      hand.position.lerp(hero.model.worldToLocal(otherHand.copy(pointOnCan)),grip);
      keepStoryPalmClose(hero.model,hand);
      hand.getWorldPosition(actualGrip);
      poseCarryGrip(actualGrip,grip);
     }
    }else poseCarryGrip(null);
   }
   if(t<32.65){
    eye.set(x+22,deck(x)+20,camera.aspect<1?36:26);aim.set(x-17,deck(x)+5,0);
   }else if(t<37.05){
    eye.set(48,21,-8.5);aim.set(29.5,craft.cabinFloorTopY+2,0);
   }else{
    eye.set(164,23,camera.aspect<1?38:29);aim.set(x-10,7,0);
   }
   camera.position.copy(parent.localToWorld(eye));camera.lookAt(parent.localToWorld(aim));
  }
  const travelCut=smooth(23.9,24.45,t)*(1-smooth(24.75,25.18,t));
  return {line,fade:Math.max(1-smooth(0,.42,t),travelCut,smooth(42.08,endTime,t)),
   doorOpen:t>=24.35&&t<40.7,done:t>=endTime};
 }
 return {sample,end,waiting,dispose(){
  cart.position.copy(cartHome);cart.rotation.set(0,cartYaw,0);cartRig.roll(0);cartRig.load();
  root.removeFromParent();disposeModel(hero.model);disposeModel(baltia.model);
  paper.geometry.dispose();paper.material.dispose();texture.dispose();
 }};
}

const firstReturnLines=[
 [1.6,5.55,'バルティア「父さんと母さんに会えた？　元気そうだった？」'],
 [5.95,8.15,'セハルネ「二人とも、大丈夫だって」'],
 [8.65,9.92,'バルティア「……そっか」'],
 [10.38,15.05,'セハルネ「でも、家のタンクに水がほんの少ししか残ってなかった」'],
 [17.8,19.95,'バルティア「見てくれたんだね」'],
];

export function createSkyFirstReturn(station,{makeModel,disposeModel,heroId,baltiaId,start,heading,greeter,approach,end,reduced}){
 const tag=station.getObjectByName('sky-station-old-passage-work-tag');
 if(!tag)throw new Error('空駅の作業札が見つかりません。');
 const tagRest=tag.position.clone();
 const root=new THREE.Group();root.name='sky-first-return-cast';station.add(root);
 const hero=inspectionCast(root,makeModel,heroId,station.scale.x);
 const baltia=inspectionCast(root,makeModel,baltiaId,station.scale.x);
 hero.actor.name='chapter-7-seharune';baltia.actor.name='chapter-7-baltia';
 const direction=greeter.clone().sub(start);direction.y=0;direction.normalize();
 const side=v(-direction.z,0,direction.x);
 // Both faces stay visible from the same side of the conversation.
 if(side.z<0)side.negate();
 const headingTo=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
 const row=(time,p,yaw,pitch=0)=>[time,p.x,p.y,p.z,yaw,pitch];
 const talkHero=headingTo(start,greeter),talkBaltia=headingTo(greeter,start);
 const stationHeading=headingTo(greeter,v(75,0,-20.5));
 const stationAngle=Math.atan2(Math.sin(stationHeading-talkBaltia),Math.cos(stationHeading-talkBaltia));
 const glanceHeading=talkBaltia+THREE.MathUtils.clamp(stationAngle,-.78,.78);
 const walkHeading=start.distanceTo(end)>.01?headingTo(start,end):heading;
 const atHook=v(71.7,0,-20.52);
 const heroTrack=[
  row(0,start,heading),row(1.35,start,talkHero),row(9.5,start,talkHero),
  row(10.45,start,talkHero,.032),row(15.15,start,talkHero,.055),row(20.3,start,talkHero),
  row(21.45,start,walkHeading),row(22.75,end,walkHeading),row(32,end,walkHeading),
 ];
 const baltiaTrack=[
  row(0,approach,headingTo(approach,greeter)),row(1.45,greeter,talkBaltia),
  row(8.0,greeter,talkBaltia),row(8.75,greeter,talkBaltia,.055),row(10.35,greeter,talkBaltia),
  row(15.45,greeter,talkBaltia,-.018),row(16.35,greeter,glanceHeading,.055),
  row(17.68,greeter,talkBaltia,.032),row(20.1,greeter,talkBaltia,.032),
  row(22.95,greeter,stationHeading,.029),
 ];
 const hookTrack=[row(0,atHook,-Math.PI/2,.067),row(32,atHook,-Math.PI/2,.067)];
 const eye=v(),aim=v(),mid=v(),tagTouch=v();
 const duration=31.2,hookAt=23.15,cloudAt=27.65;
 const tagHand=baltia.hands[0];
 function sample(t,camera){
  const court=t<hookAt,cloudCut=t>=cloudAt;
  const line=firstReturnLines.find(([a,b])=>t>=a&&t<b)?.[2]??'';
  hero.actor.visible=court;
  baltia.actor.visible=!cloudCut;
  if(court){
   walkPose(hero,heroTrack,t,reduced);walkPose(baltia,baltiaTrack,t,reduced);
   const troubled=smooth(14.99,15.65,t)*(1-smooth(17.16,17.66,t));
   const blink=smooth(15.69,15.76,t)*(1-smooth(15.82,16,t));
   for(const {mesh,y} of baltia.eyes)mesh.scale.y=y*(1-.13*troubled-.70*blink);
   const hesitation=smooth(15.20,15.45,t)*(1-smooth(15.49,15.75,t));
   for(const [cast,speaker] of [[hero,'セハルネ'],[baltia,'バルティア']]){
    if(!cast.mouth)continue;
    const speaking=line.startsWith(speaker);
    cast.mouth.visible=speaking||(cast===baltia&&hesitation>.03);
    cast.mouth.scale.set(2.12,speaking?(reduced?.76:.67+.19*Math.sin(t*9)):.76*hesitation,.43);
   }
   mid.copy(hero.actor.position).lerp(baltia.actor.position,.5);
   aim.copy(mid);aim.y+=4.7;
   const onBaltia=t>=1.38&&t<5.72||t>=8.42&&t<10.23||t>=15.04&&t<20.35;
   const onHero=t>=5.72&&t<8.42||t>=10.23&&t<15.04;
   if(onBaltia||onHero){
    aim.copy(onBaltia?baltia.actor.position:hero.actor.position);aim.y+=5.3;
    eye.copy(aim).addScaledVector(side,camera.aspect<1?24:21)
     .addScaledVector(direction,onBaltia?-14:14);
    eye.y+=2.7;
   }else{
    eye.copy(mid).addScaledVector(side,camera.aspect<1?48:34).addScaledVector(direction,-3.8);eye.y+=13.1;
   }
   camera.position.copy(station.localToWorld(eye));camera.lookAt(station.localToWorld(aim));
  }else if(!cloudCut){
   walkPose(baltia,hookTrack,t,reduced);
   if(baltia.mouth)baltia.mouth.visible=false;
   for(const {mesh,y} of baltia.eyes)mesh.scale.y=y*.89;
   tag.position.copy(tagRest);
   const stop=smooth(23.95,25.22,t);
   // Hold the side of the tag within the palm’s reach until the hook takes it.
   tag.position.y+=.54*(1-stop);
   tag.position.z-=.61*(1-stop);
   if(tagHand){
    tag.localToWorld(tagTouch.set(-1.02,-.09,-.4));
    tagHand.mesh.position.lerp(baltia.model.worldToLocal(tagTouch),1-smooth(26.8,27.6,t));
    keepStoryPalmClose(baltia.model,tagHand.mesh);
   }
   eye.set(84,12,-10.6);aim.set(69.1,7.5,-22);
   if(camera.aspect<1)eye.lerp(aim,-.4);
   camera.position.copy(station.localToWorld(eye));camera.lookAt(station.localToWorld(aim));
  }else{
   const drift=reduced?0:smooth(cloudAt,duration,t);
   camera.position.set(67+12*drift,158,48);
   camera.lookAt(144+20*drift,114,320);
  }
  const fade=Math.max(1-smooth(0,.44,t),smooth(22.72,hookAt,t)*(1-smooth(hookAt,23.50,t)),smooth(30.55,duration,t));
  return {line,fade,cloudCut,done:t>=duration};
 }
 return {sample,dispose(){
  tag.position.copy(tagRest);root.removeFromParent();
  disposeModel(hero.model);disposeModel(baltia.model);
 }};
}

export function createSkyDeliveryFarewell(station,{makeModel,disposeModel,baltiaId,reduced=false}){
 const root=new THREE.Group();root.name='sky-delivery-farewell-cast';station.add(root);
 const baltia=inspectionCast(root,makeModel,baltiaId,station.scale.x);
 const east=Math.PI/2;
 // Stay on the broad lower deck. No passage across the plank used in the rescue.
 const track=[
  [0,117,5,-74,east,.02],[4.4,147,5,-74,east,.025],
  [5.4,147,5,-74,east,.082],[SKY_DELIVERY_FAREWELL_SECONDS,147,5,-74,east,.042],
 ];
 const eye=v(),aim=v();
 function sample(seconds,camera){
  const time=THREE.MathUtils.clamp(seconds,0,SKY_DELIVERY_FAREWELL_SECONDS);
  const pose=walkPose(baltia,track,time,reduced);
  const stop=smooth(4.1,5.0,time);
  const x=pose[0],support=pose[1];
  // Keep the camera on the open side of the roof and clear of its uprights.
  eye.set(x+21-stop*7,support+10.6-stop*.8,-63+stop);
  aim.set(x+1,support+4.2,-74);
  if(camera.aspect<1)eye.lerp(aim,-(1-camera.aspect)*.58);
  camera.position.copy(station.localToWorld(eye));
  camera.lookAt(station.localToWorld(aim));
  return pose;
 }
 function dispose(){root.removeFromParent();disposeModel(baltia.model);}
 return {sample,dispose,model:baltia.model};
}

export function createSkySecondReturn(station,{makeModel,disposeModel,heroId,baltiaId,start,heading,platform,reduced=false}){
 const root=new THREE.Group();root.name='二便目の帰着';station.add(root);
 const cast=id=>inspectionCast(root,makeModel,id,station.scale.x);
 const hero=cast(heroId),baltia=cast(baltiaId);
 const riders=[
  'star-hero-young-seed-leaf-walk-cool-b-forest',
  'star-hero-young-seed-walk-walk-cute-forest',
  'star-hero-young-seed-leaf-sky-cool-b-forest',
 ].map(cast);
 const duration=12.6,eye=v(),aim=v(),stand=station.worldToLocal(start.clone());
 const flagWorld=v(-1,44,-177),flag=station.worldToLocal(flagWorld.clone());
 const localHeading=heading-station.rotation.y;
 const relative=Math.atan2(flag.x-stand.x,flag.z-stand.z);
 const heroTrack=[
  [0,stand.x,stand.y,stand.z,localHeading,0],
  [1.38,stand.x,stand.y,stand.z,relative,-.12],
  [11.12,stand.x,stand.y,stand.z,relative,-.105],
  [12.6,stand.x,stand.y,stand.z,localHeading,0],
 ];
 const baltiaTrack=[
  [0,137,5,-74,Math.PI/2,.035],[9.15,137,5,-74,Math.PI/2,.035],
  [10.52,142,5,-74,Math.PI/2,.065],[12.6,142,5,-74,Math.PI/2,.065],
 ];
 function platformPoint(side,height,along){
  const cs=Math.cos(platform.rotation),sn=Math.sin(platform.rotation);
  return v(platform.x+side*cs+along*sn,platform.height+height,platform.z-side*sn+along*cs);
 }
 const queue=[[-8,-54],[4,-9],[-6,36]].map(([side,along],index)=>{
  const place=station.worldToLocal(platformPoint(side,0,along));
  const yaw=platform.rotation-Math.PI/2-station.rotation.y;
  return [[0,place.x,place.y,place.z,yaw,.03],[7,place.x,place.y,place.z,yaw+(index-1)*.16,.05],
   [duration,place.x,place.y,place.z,yaw+(index-1)*.16,.03]];
 });
 function sample(t,camera){
  const portrait=camera.aspect<1;
  walkPose(hero,heroTrack,t,reduced);
  walkPose(baltia,baltiaTrack,t,reduced);
  riders.forEach((rider,i)=>walkPose(rider,queue[i],t,reduced));
  const shot=t<1.12?'landed':t<4.62?'flag':t<6.95?'clouds':t<9.3?'platform':t<11.55?'inspection':'landed';
  if(shot==='flag'){
   const drift=smooth(1.12,4.62,t);
   eye.copy(flagWorld).add(v(35-drift*19,portrait?18:10,69+drift*22));
   aim.copy(flagWorld).add(v(-12-drift*24,9+drift*11,-12-drift*27));
  }else if(shot==='clouds'){
   const drift=smooth(4.62,6.95,t);
   eye.copy(platformPoint(136,portrait?128:112,-58+drift*33));
   aim.copy(platformPoint(-230,78,35+drift*45));
  }else if(shot==='platform'){
   eye.copy(platformPoint(-17,40,portrait?-138:-111));
   aim.copy(platformPoint(-4,13,-8));
  }else if(shot==='inspection'){
   const drift=smooth(9.3,11.55,t);
   eye.copy(station.localToWorld(v(91+drift*11,portrait?28:22,-105+drift*3)));
   aim.copy(station.localToWorld(v(137,10,-73)));
  }else{
   const angle=relative+.9;
   const normal=v(Math.sin(angle)*(portrait?64:56),22,Math.cos(angle)*(portrait?64:56));
   eye.copy(start).add(normal);
   aim.copy(start).add(v(0,14,0));
  }
  camera.position.copy(eye);
  camera.lookAt(aim);
  const fade=Math.max(1-smooth(0,.32,t),smooth(12.11,duration,t));
  return {line:'',fade,shot,returnGust:{time:t,platform},done:t>=duration};
 }
 function dispose(){
  root.removeFromParent();
  for(const {model} of [hero,baltia,...riders])disposeModel(model);
 }
 return {sample,dispose};
}

export function addStationFreightCrates(station){
 const root=new THREE.Group();root.name='空駅の運転士が片付ける荷箱';
 station.add(root);
 const wood=new THREE.MeshStandardMaterial({color:0x9a7250,roughness:.9});
 const strap=new THREE.MeshStandardMaterial({color:0x503b2b,roughness:.81});
 const box=(x,y,z,w,h,d,ink)=>{
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),ink);
  mesh.position.set(x,y,z);mesh.castShadow=ink===wood;mesh.receiveShadow=ink===wood;root.add(mesh);
 };
 const footprints=[
  {x:28.2,z:53.4,w:5.8,d:5.1,h:4.9},
  {x:33.8,z:53.9,w:4.5,d:4.3,h:3.5},
 ];
 for(const {x,z,w,d,h} of footprints){
  box(x,h*.5,z,w,h,d,wood);
  for(const offset of [-w*.32,w*.32]){
   box(x+offset,h*.5,z,.40,h+.045,d+.085,strap);
  }
 }
 function dispose(){
  root.removeFromParent();
  for(const mesh of root.children)mesh.geometry.dispose();
  wood.dispose();
  strap.dispose();
 }
 return {footprints,dispose};
}

export function createSkyDriverHandoff(station,{makeModel,disposeModel,heroId,driverId,start,driver,end,heading,reduced=false}){
 const root=new THREE.Group();root.name='空駅で運転士に行き先を伝える';station.add(root);
 const hero=inspectionCast(root,makeModel,heroId,station.scale.x);
 const conductor=inspectionCast(root,makeModel,driverId,station.scale.x);
 const from=station.worldToLocal(start.clone()),worker=station.worldToLocal(driver.clone()),exit=station.worldToLocal(end.clone());
 const turning=heading-station.rotation.y,eye=v(),aim=v();
 const face=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
 const toDriver=face(from,worker),toExit=from.distanceToSquared(exit)>.01?face(from,exit):turning;
 const backToStation=face(exit,v(0,0,20));
 const duration=14.75;
 const row=(time,p,yaw,pitch=0)=>[time,p.x,p.y,p.z,yaw,pitch];
 const heroTrack=[row(0,from,turning),row(.8,from,toDriver,.015),row(7.7,from,toDriver),
  row(8.2,from,toExit),row(11.42,exit,toExit,-.045),row(12.68,exit,backToStation,-.068),row(14.2,exit,toExit)];
 const toCargo=face(worker,v(28.2,2.1,53.4)),toHero=face(worker,from);
 const conductorTrack=[row(0,worker,toCargo,.18),row(6.65,worker,toCargo,.158),
  row(7.55,worker,toHero,-.03),row(duration,worker,toExit,0)];
 function sample(t,camera){
  walkPose(hero,heroTrack,t,reduced);
  walkPose(conductor,conductorTrack,t,reduced);
  const portrait=camera.aspect<1;
  if(t<7.8){
   // Look slightly across the two speakers, from the clear forecourt.
   const side=v(-(worker.z-from.z),0,worker.x-from.x).normalize();
   if(side.z<0)side.multiplyScalar(-1);
   const easing=smooth(.2,7.8,t);
   aim.copy(from).lerp(worker,.53).add(v(3.1,4.5,0));
   eye.copy(aim).addScaledVector(side,(portrait?42:35)-2*easing).add(v(0,9.4,0));
  }else{
   const part=smooth(7.8,11.42,t);
   aim.copy(from).lerp(exit,part).add(v(0,4.8,0));
   eye.copy(aim).add(v(portrait?11:16,8.5,portrait?34:29));
  }
  camera.position.copy(station.localToWorld(eye));
  camera.lookAt(station.localToWorld(aim));
  const fade=Math.max(1-smooth(0,.38,t),smooth(14.24,duration,t));
  const line=t>=1.15&&t<7.1
   ?'セハルネ「駅の裏の足場へ行きます。捜しに来た人がいたら、駅で待つよう伝えてもらえますか」':'';
  return {line,fade,done:t>=duration};
 }
 function dispose(){root.removeFromParent();disposeModel(hero.model);disposeModel(conductor.model);}
 return {sample,dispose,exitHeading:toExit+station.rotation.y};
}

export function createSkyWorksBriefing(station,{makeModel,disposeModel,heroId,baltiaId,start,visitor,guide,heading,guideHeading,side,intake,reduced=false}){
 if(!intake.paper)throw Error('旧取水路の図を用意できませんでした。');
 const root=new THREE.Group();root.name='三便目の準備';station.add(root);
 const hero=inspectionCast(root,makeModel,heroId,station.scale.x);
 const baltia=inspectionCast(root,makeModel,baltiaId,station.scale.x);
 hero.actor.name='works-brief-seharune';baltia.actor.name='works-brief-baltia';
 const direction=guide.clone().sub(visitor).setY(0).normalize();
 const middle=visitor.clone().lerp(guide,.5);
 const chartYaw=Math.atan2(direction.z,-direction.x);
 const up=v(0,1,0),chartBottom=v(0,0,1).applyAxisAngle(up,chartYaw);
 const width=13.4,depth=6.2,leafWidth=width/2-.09,leafDepth=depth-.12;
 // Use each printed page's visible rectangle, including the narrow centre fold.
 const point=([x,z],y)=>{
  const page=x<.5?0:1;
  return v((2*page-1)*width/4+(x*2-page-.5)*leafWidth,y,(z-.5)*leafDepth);
 };
 const marks=intake.connections.map(({uv})=>point(uv,.095));
 const duration=26.2;
 const row=(t,p,yaw,pitch=0)=>[t,p.x,p.y,p.z,yaw,pitch];
 const facePlanFromGuide=talkHeading(guide,middle.clone().addScaledVector(side,5.65));
 // Position the open sheet under the edge of the near hand in its natural pose.
 // The two marks are within one short gesture, without extending a hand off the body.
 const resting=row(0,guide,facePlanFromGuide,.15);
 walkPose(baltia,[resting,row(1,guide,facePlanFromGuide,.15)],0,reduced);
 const handAt=v(),handStart=v(),probe=v();
 const handAtSide=cast=>cast.hands.reduce((best,{mesh})=>{
  const reach=root.worldToLocal(mesh.getWorldPosition(probe)).dot(side);
  return !best||reach>best.reach?{mesh,reach}:best;
 },null)?.mesh;
 const pointer=handAtSide(baltia);
 const chartCenter=middle.clone().addScaledVector(side,5.65);
 const pointingEdge=v();
 if(pointer){
  keepStoryPalmClose(baltia.model,pointer);
  root.worldToLocal(pointer.getWorldPosition(handStart));
  const size=new THREE.Box3().setFromObject(pointer).getSize(probe);
  pointingEdge.copy(side).multiplyScalar(Math.min(size.x,size.z)*.46/station.scale.x);
  const centreMark=marks[0].clone().lerp(marks[1],.5).applyAxisAngle(up,chartYaw);
  chartCenter.copy(handStart).add(pointingEdge).addScaledVector(side,-.24).sub(centreMark);
  chartCenter.y=middle.y;
 }
 const facePlan=talkHeading(visitor,chartCenter);
 walkPose(hero,[row(0,visitor,facePlan),row(1,visitor,facePlan)],0,reduced);
 const carrier=handAtSide(hero)??hero.model;
 const faceGuide=talkHeading(visitor,guide),faceVisitor=talkHeading(guide,visitor);
 const walking=start.distanceToSquared(visitor)>.04;
 const backToStart=walking?talkHeading(visitor,start):heading;
 const firstStep=start.clone().lerp(visitor,.52);
 const heroTrack=[row(0,start,heading),row(.72,firstStep,walking?heading:facePlan),
  row(1.5,visitor,facePlan),row(3.1,visitor,facePlan,.15),row(10.9,visitor,facePlan,.13),
  row(11.52,visitor,faceGuide,.03),row(13.72,visitor,faceGuide,.06),row(14.28,visitor,faceGuide,.025),
  row(22.6,visitor,faceGuide,.034),row(23.33,visitor,facePlan,.13),
  row(24.60,visitor,facePlan),row(24.9,visitor,backToStart),row(25.97,start,backToStart),row(duration,start,heading)];
 const baltiaTrack=[row(0,guide,guideHeading),row(1.68,guide,facePlanFromGuide,.05),row(3.25,guide,facePlanFromGuide,.16),
  row(10.48,guide,facePlanFromGuide,.14),row(11.15,guide,faceVisitor,.09),row(13.82,guide,faceVisitor,.04),
  row(19.05,guide,faceVisitor,.045),row(23.35,guide,faceVisitor,.09),row(duration,guide,guideHeading)];
 const lines=[
  [5.0,10.72,baltia,'バルティア「山道の手前で水が分かれてたんだ。ここをつなぎ直せば、沢の水を集落に送れる」'],
  [11.05,14.12,hero,'セハルネ「次の雨に、工事が間に合わなかったら？」'],
  [14.26,19.18,baltia,'バルティア「それでも雨は街に戻すよ。家に運ぶ分は、みんなに頼む」'],
  [19.45,23.45,hero,'セハルネ「上流と下流の二つ、私が作る。家まで水が届くところも見てくる」'],
 ];
 const diagram=new THREE.Group();diagram.name='旧資料室から持ち帰った水路の図';root.add(diagram);
 const cover=new THREE.MeshStandardMaterial({color:0x826144,roughness:.96});
 const paperTexture=new THREE.CanvasTexture(intake.paper);
 paperTexture.colorSpace=THREE.SRGBColorSpace;paperTexture.anisotropy=4;
 const paper=new THREE.MeshBasicMaterial({map:paperTexture,toneMapped:false});
 const halves=[-1,1].map((direction,index)=>{
  const leaf=new THREE.Group();diagram.add(leaf);
  const backing=new THREE.Mesh(new THREE.BoxGeometry(width/2,.14,depth),cover);
  backing.position.x=direction*width/4;leaf.add(backing);
  const geometry=new THREE.PlaneGeometry(leafWidth,leafDepth);
  const uv=geometry.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setX(i,(index+uv.getX(i))*.5);
  const sheet=new THREE.Mesh(geometry,paper);sheet.rotation.x=-Math.PI/2;
  sheet.position.set(backing.position.x,.078,0);leaf.add(sheet);
  return leaf;
 });
 const noteTexture=new THREE.CanvasTexture(worksNotebook());
 noteTexture.colorSpace=THREE.SRGBColorSpace;noteTexture.anisotropy=4;
 const noteMat=new THREE.MeshBasicMaterial({map:noteTexture,toneMapped:false});
 const notes=new THREE.Group();diagram.add(notes);
 const sheet=new THREE.Mesh(new THREE.PlaneGeometry(4.6,1.58),noteMat);
 sheet.rotation.x=-Math.PI/2;notes.add(sheet);
 const markers=intake.connections.map(({color},i)=>{
  const ink=new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false});
  const ring=new THREE.Mesh(new THREE.RingGeometry(.24,.35,40),ink);
  ring.name=i===0?'図の上流の継ぎ目':'図の下流の継ぎ目';
  ring.rotation.x=-Math.PI/2;ring.position.copy(marks[i]);diagram.add(ring);
  return ring;
 });
 const aim=v(),eye=v(),palmPoint=v(),carryOut=v(),documentPoint=v(),handOffset=v();
 const closureShotSeconds=2.4;
 const updateWindClosure=station.userData.rainInspection?.userData.updateWindClosure;
 function sample(t,camera){
  if(updateWindClosure&&t<closureShotSeconds){
   root.visible=false;
   updateWindClosure(true,t);
   const glide=smooth(0,closureShotSeconds,t);
   eye.set(64+1.4*glide,6.65,-49.0);
   aim.set(83.45,4.35,-54.45);
   if(camera.aspect<1)eye.lerp(aim,-.72*(1/camera.aspect-1));
   camera.position.copy(station.localToWorld(eye));camera.lookAt(station.localToWorld(aim));
   return {line:'',fade:1-smooth(0,.42,t),done:false};
  }
  root.visible=true;
  if(updateWindClosure)t-=closureShotSeconds;
  walkPose(hero,heroTrack,t,reduced);
  walkPose(baltia,baltiaTrack,t,reduced);
  const caption=lines.find(([from,to])=>t>=from&&t<to);
  for(const actor of [hero,baltia]){
   if(!actor.mouth)continue;
   actor.mouth.visible=caption?.[2]===actor;
   actor.mouth.scale.set(2.03,.42+(reduced?0:(.5+.5*Math.sin(t*12))*.57),.5);
  }
  const setDown=smooth(1.49,2.68,t),pickUp=smooth(23.86,24.60,t);
  const opened=smooth(2.68,3.68,t)*(1-smooth(22.94,23.86,t));
  const laid=setDown*(1-pickUp);
  diagram.scale.set(.57+.43*opened,(.68+.32*opened)*(1-.73*laid*(1-opened)),.60+.40*opened);
  root.worldToLocal(carrier.getWorldPosition(palmPoint));
  // Carry the folded cover by its inside edge, on the open side of the body.
  carryOut.copy(palmPoint).sub(hero.actor.position).setY(0).normalize();
  palmPoint.addScaledVector(carryOut,depth*.5*diagram.scale.z);
  diagram.position.copy(chartCenter);
  diagram.position.y+=.07;
  diagram.position.lerp(palmPoint,1-laid);
  const heldYaw=Math.atan2(carryOut.x,carryOut.z);
  const angle=chartYaw-heldYaw;
  diagram.rotation.set(0,heldYaw+Math.atan2(Math.sin(angle),Math.cos(angle))*laid,0,'YXZ');
  for(const [i,leaf] of halves.entries())leaf.rotation.z=(i?1:-1)*1.32*(1-opened);
  const compare=smooth(4.07,4.99,t)*(1-smooth(22.86,23.43,t));
  notes.visible=compare>.02;
  notes.position.set(-2.8+.52*compare,.10,-3.91);
  for(const [i,marker] of markers.entries()){
   const appear=i===0?5.92:8.15;
   marker.material.opacity=.88*smooth(appear,appear+.42,t)*(1-smooth(22.67,23.39,t));
   marker.visible=marker.material.opacity>.01;
  }
  diagram.updateWorldMatrix(true,true);
  const gesture=smooth(5.1,5.92,t)*(1-smooth(9.11,10.24,t));
  if(pointer&&gesture>0){
   const across=smooth(7.19,8.15,t);
   documentPoint.copy(marks[0]).lerp(marks[1],across);
   root.worldToLocal(diagram.localToWorld(documentPoint)).sub(pointingEdge);
   root.worldToLocal(pointer.getWorldPosition(handAt));
   documentPoint.y=handStart.y-.22;
   handOffset.copy(documentPoint).sub(handAt).clampLength(0,1.9);
   root.localToWorld(handAt.addScaledVector(handOffset,gesture));
   pointer.position.copy(pointer.parent.worldToLocal(handAt));
   keepStoryPalmClose(baltia.model,pointer);
  }
  const portrait=camera.aspect<1;
  if(t>=4.42&&t<10.86){
   const glide=smooth(4.42,10.86,t);
   aim.copy(diagram.position).addScaledVector(chartBottom,-.78);
   eye.copy(aim).addScaledVector(chartBottom,1.18).add(v(0,20-2*glide,0));
  }else{
   const emphasis=smooth(13.35,15,t)*(1-smooth(18.45,19.19,t));
   aim.copy(hero.actor.position).lerp(guide,.51+emphasis*.11).add(v(0,5.5,0));
   eye.copy(aim).addScaledVector(side,(portrait?36:29)-3*emphasis).addScaledVector(direction,-5+7*emphasis).add(v(0,9,0));
  }
  camera.position.copy(station.localToWorld(eye));camera.lookAt(station.localToWorld(aim));
  return {line:caption?.[3]??'',fade:Math.max(updateWindClosure?0:1-smooth(0,.42,t),smooth(duration-.42,duration,t)),done:t>=duration};
 }
 function dispose(){
  root.removeFromParent();disposeModel(hero.model);disposeModel(baltia.model);
  diagram.traverse(part=>part.geometry?.dispose());
  for(const material of [cover,paper,noteMat,...markers.map(ring=>ring.material)])material.dispose();
  paperTexture.dispose();noteTexture.dispose();
 }
 return {sample,dispose};
}

function talkHeading(from,to){return Math.atan2(to.x-from.x,to.z-from.z);}

function worksNotebook(){
 const canvas=document.createElement('canvas');canvas.width=480;canvas.height=164;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#ede0b9';ctx.fillRect(0,0,480,164);
 ctx.strokeStyle='#ab9870';ctx.strokeRect(9,9,462,146);
 ctx.beginPath();ctx.moveTo(248,9);ctx.lineTo(248,155);ctx.stroke();
 for(const [x,title,measure,caption] of [
  [24,'沢の観測記録','毎分 6 L','乾季の最低流量'],
  [267,'集落の水','1日 1,800 L','約30人の生活用水'],
 ]){
  ctx.fillStyle='#4a4335';ctx.font='650 27px system-ui';ctx.fillText(title,x,46);
  ctx.font='bold 32px system-ui';ctx.fillText(measure,x,98);
  ctx.font='21px system-ui';ctx.fillText(caption,x,132);
 }
 return canvas;
}

const SIT_SECONDS = .66;
const TURN_AND_STEP = .37;
const ease = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);

function localPoint(station, x, y, z) {
  return station.localToWorld(new THREE.Vector3(x, y, z));
}

export function readSkyStationActivities(station) {
  if (!station) return [];
  const heading = station.getWorldQuaternion(new THREE.Quaternion());
  const find = name => station.getObjectByName('sky-station-' + name);
  const meshList = names => names.map(find).filter(Boolean);
  const entries = [];
  const add = (kind, id, worldPoint, outward, meshes, extra = {}) => {
    const normal = new THREE.Vector3(...outward).applyQuaternion(heading);
    entries.push({kind, id, meshes, heading, stand: worldPoint, normal, ...extra});
  };
  ['waiting-seat-0', 'waiting-seat-1', 'plaza-seat'].forEach((id, index) => {
    const inside = index < 2;
    const seat = find(id);
    const back = find(id.replace('seat', 'back'));
    if (!seat || !back) return;
    const supports = inside
      ? [-4, 4].map(x => 'waiting-leg-' + index + '-' + x)
      : [-8, 8].flatMap(x => ['plaza-leg-' + x, 'plaza-foot-' + x]);
    const meshes = [seat, back, ...meshList(supports)];
    const front = seat.position.z + seat.geometry.parameters.depth / 2;
    const backFace = back.position.z + back.geometry.parameters.depth / 2;
    const ground=inside?7.3:0;
    const stands=[[0,6.5],[0,8.5],[-2.5,8.5],[2.5,8.5],[0,10.5]].map(([dx,dz])=>localPoint(station,seat.position.x+dx,ground,front+dz));
    const birdPerch=new THREE.Vector3(seat.position.x+(index===1?5:-5),ground+.06,front+4.1);
    add('bench',id,stands[0],[0,0,1],meshes,{
      stands,birdPerch,inside,
      seat: localPoint(station,seat.position.x,seat.position.y + seat.geometry.parameters.height / 2,backFace + 4.9),
    });
  });
  const counter = find('information-counter');
  if (counter) {
    add('info','information',localPoint(station,25,7.3,7.4),[0,0,-1],meshList([
      'information-counter', 'information-counter-top', 'information-open-guide',
      'information-guide-cover', 'information-leaflet-tray',
      'information-leaflet-0', 'information-leaflet-1', 'information-leaflet-2',
    ]));
  }
  for(let i=0;i<2;i++){
    const machine=find('ticket-machine-'+i);
    if(!machine)continue;
    const z=machine.position.z;
    const buttons=Array.from({length:6},(_,j)=>'ticket-button-'+i+'-'+Math.floor(j/3)+'-'+j%3);
    add('machine','ticket-machine-'+i,localPoint(station,25.2,7.3,z),[-1,0,0],[
      machine,...meshList(['ticket-machine-screen-'+i,'ticket-display-label-'+i,'ticket-display-frame-'+i,'ticket-ready-'+i,'ticket-output-'+i,'ticket-tray-'+i,...buttons]),
    ],{z,reach:18});
  }
  for(const [i,lane] of (station.userData.ticketLanes??[]).entries()){
    const readers=[i,i+1].flatMap(n=>['ticket-gate-','ticket-gate-top-','ticket-reader-','ticket-slot-'].map(name=>name+n));
    add('gate','ticket-gate-'+i,localPoint(station,-8.8,7.3,lane.z),[1,0,0],
      [...meshList(readers),...lane.leaves.map(leaf=>leaf.children[0])],{lane,z:lane.z,reach:23});
  }
  return entries;
}

function stationReach(activity,actor,groundY){
  if(Math.abs(groundY-activity.stand.y)>2)return Infinity;
  const dx=actor.x-activity.stand.x,dz=actor.z-activity.stand.z;
  if(dx*activity.normal.x+dz*activity.normal.z < -6)return Infinity;
  const distance=Math.hypot(dx,dz);
  return distance<(activity.reach??23)?distance:Infinity;
}

export function nearbySkyStationActivity(activities, actor, groundY, heading) {
  let closest = null, best = Infinity;
  for (const activity of activities) {
    const distance=stationReach(activity,actor,groundY);
    const facing=Number.isFinite(heading) && activity.kind!=='bench'
      ? (1+Math.sin(heading)*activity.normal.x+Math.cos(heading)*activity.normal.z)*Math.min(8,distance*.7) : 0;
    if(distance+facing>=best)continue;
    closest=activity;
    best=distance+facing;
  }
  return closest;
}

function readPose(character) {
  return {
    position: character.position.clone(),
    heading: character.quaternion.clone(),
    limbs: [...character.userData.walkRig.feet, ...character.userData.walkRig.hands]
      .map(({part}) => ({part, position: part.position.clone(), rotation: part.quaternion.clone()})),
  };
}

function applyPose(character, from, to, placement, turning, tucking, lift = placement) {
  character.position.lerpVectors(from.position, to.position, placement);
  character.position.y = THREE.MathUtils.lerp(from.position.y, to.position.y, lift);
  character.quaternion.slerpQuaternions(from.heading, to.heading, turning);
  for (let i = 0; i < to.limbs.length; i++) {
    const a = from.limbs[i], b = to.limbs[i];
    b.part.position.lerpVectors(a.position, b.position, tucking);
    b.part.quaternion.slerpQuaternions(a.rotation, b.rotation, tucking);
  }
}

export function createSkyStationActivities({button, label, guide, canvas, station, camera, character, state,
  allowed, clearInput, walk, isClear, ticketPreview=null, notify=()=>{}, prepareGateSound=()=>{}, onTicketAccepted=()=>{}, onGateOpening=()=>{},
  trainAvailable=()=>false, boardTrain=()=>{}}) {
  const trainActivity = {kind:'train'};
  let owner = null, options = [], rest = null, pointer = null, sights = null;
  let ticket = null, noticeTime = 0, offeredActivity = null;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function reset() {
    sights?.dispose();
    sights = null;
    if (ticketPreview) ticketPreview.hidden = true;
    noticeTime = 0;
    owner = null;
    offeredActivity = null;
    options = [];
    rest = null;
    pointer = null;
    button.hidden = true;
    if (guide.open) guide.close();
  }
  function nearby() {
    const current = station();
    if (current !== owner) {
      reset();
      owner = current;
      options = readSkyStationActivities(current);
      if (current) {sights = createStationSightGags(current,onGateOpening);prepareGateSound();}
    }
    return allowed() ? nearbySkyStationActivity(options, state.position, state.groundY, state.heading) : null;
  }
  function stand() {
    if (rest?.phase !== 'seated') return false;
    rest.phase = 'rising';
    rest.time = 0;
    return true;
  }
  function activate(activity = nearby()) {
    if (!activity || !allowed()) return false;
    if (rest) return stand();
    if (activity === trainActivity) {
      if (!trainAvailable()) return false;
      void boardTrain();
      return true;
    }
    if (activity.kind === 'info') {
      clearInput();
      guide.showModal();
      return true;
    }
    if (activity.kind === 'machine') {
      if (sights?.printing) return false;
      ticket = skyStationTicket();
      sights?.print(activity.z, ticket);
      noticeTime = 4;
      if (ticketPreview) {
        ticketPreview.dataset.sky = ticket.phase;
        ticketPreview.querySelector('strong').textContent = ticket.label;
        ticketPreview.hidden = false;
      }
      return true;
    }
    if (activity.kind === 'gate') {
      if (!ticket) {
        notify('券売機で記念きっぷを受け取ろう。');
        return true;
      }
      if(!sights?.openGate(activity.lane))return false;
      ticket = null;
      if (ticketPreview) ticketPreview.hidden = true;
      sights.puff(activity.z);
      onTicketAccepted();
      return true;
    }
    const actor = character();
    if (!actor?.userData.walkRig?.feet.length) return false;
    const standPoint=activity.stands.find(isClear);
    if(!standPoint){notify('ベンチの正面に回ると座れます。');return false;}
    activity={...activity,stand:standPoint};
    clearInput();
    const start = readPose(actor), startWalk = state.position.clone();
    actor.userData.walkRig.footBlend = 0;
    walk(0, false);
    actor.position.set(activity.stand.x, start.position.y + activity.stand.y - state.groundY, activity.stand.z);
    actor.quaternion.copy(activity.heading);
    const standing = readPose(actor);
    positionCoastCrewCharacter(actor, {board: {q: activity.heading.toArray()}, point: activity.seat.toArray()});
    const sitting = readPose(actor);
    applyPose(actor, start, start, 0, 0, 0);
    const distance = Math.hypot(activity.stand.x - startWalk.x, activity.stand.z - startWalk.z);
    const approach = distance < 1 ? 0 : Math.max(.18, distance / 55);
    const toBench = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0),
      Math.atan2(activity.stand.x - startWalk.x, activity.stand.z - startWalk.z));
    rest = {activity, startWalk, start, standing, sitting, approach, toBench, phase: 'sitting', time: 0};
    return true;
  }
  function update(delta=0) {
    const activity = allowed() ? (rest?.activity ?? nearby() ?? (trainAvailable() ? trainActivity : null)) : null;
    offeredActivity=activity;
    if (owner && station() === owner) {
      sights?.tick(delta,state.position,rest?.phase==='seated'?rest.activity:null);
      if (noticeTime>0) {
        noticeTime-=delta;
        if (noticeTime<=0 && ticketPreview) ticketPreview.hidden=true;
      }
    }
    const text = rest ? '立ち上がる' : ({
      train: '街行きの列車に乗る',
      info: '駅の案内を読む',
      bench: 'ベンチに座る',
      machine: '記念きっぷを受け取る',
      gate: ticket ? 'きっぷを入れる' : '改札を調べる',
    })[activity?.kind];
    const visible = !!activity;
    if (button.hidden === visible) button.hidden = !visible;
    const disabled = (!!rest && rest.phase !== 'seated') || (activity?.kind==='machine' && sights?.printing) || false;
    if (button.disabled !== disabled) button.disabled = disabled;
    if (visible && label.textContent !== text) label.textContent = text;
  }
  button.addEventListener('click', () => {if(offeredActivity)activate(offeredActivity);});
  guide.addEventListener('close', clearInput);
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !allowed()) return;
    pointer = {id: event.pointerId, x: event.clientX, y: event.clientY};
  });
  canvas.addEventListener('pointercancel', () => { pointer = null; });
  canvas.addEventListener('pointerup', event => {
    const start = pointer;
    if (start?.id !== event.pointerId) return;
    pointer = null;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7 || !allowed()) return;
    if (!nearby() && !rest) return;
    if (!owner) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    ndc.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(ndc, camera());
    const hit = ray.intersectObject(owner, true).find(({object}) => {
      for (let target = object; target; target = target.parent) {
        if (!target.visible) return false;
        if (target === owner) return true;
      }
      return false;
    });
    const target = rest ? (rest.activity.meshes.includes(hit?.object) ? rest.activity : null)
      : options.find(activity => activity.meshes.includes(hit?.object)
        && Number.isFinite(stationReach(activity, state.position, state.groundY)));
    if (target) activate(target);
  });
  return {
    get reading() { return guide.open; },
    get resting() { return !!rest; },
    get seated() { return rest?.phase === 'seated'; },
    stand, reset, update,
    useKey() { return !button.hidden && !button.disabled && !!offeredActivity && activate(offeredActivity); },
    step(delta) {
      if (!rest) return false;
      const actor = character(), {activity, phase, startWalk, start, standing, sitting, approach, toBench} = rest;
      rest.time += delta;
      if (phase === 'seated') return true;
      if (phase === 'sitting' && rest.time < approach) {
        const fraction = rest.time / approach;
        state.position.lerpVectors(startWalk, activity.stand, fraction);
        state.position.y = 0;
        actor.position.lerpVectors(start.position, standing.position, fraction);
        walk(delta, true);
        actor.quaternion.slerpQuaternions(start.heading, toBench, ease(0,.7,fraction));
        return true;
      }
      const t = THREE.MathUtils.clamp((rest.time - (phase === 'sitting' ? approach : 0)) / (phase === 'sitting' ? SIT_SECONDS : .36), 0, 1);
      if (phase === 'sitting' && t < TURN_AND_STEP) {
        const u = ease(0, TURN_AND_STEP, t);
        if (approach > 0) {
          state.position.set(activity.stand.x, 0, activity.stand.z);
          actor.position.copy(standing.position);
          walk(delta, false);
          actor.quaternion.slerpQuaternions(toBench, standing.heading, u);
        } else {
          applyPose(actor, start, standing, u, u, u);
        }
      } else {
        const settle = phase === 'sitting' ? ease(TURN_AND_STEP, 1, t) : 1 - ease(0, 1, t);
        const slide = ease(.16, 1, settle);
        // Lift and tuck before the body and feet reach the front edge of the seat.
        // Standing up follows the same clear path in reverse.
        const lift = ease(0, .48, settle), tuck = ease(0, .57, settle);
        applyPose(actor, standing, sitting, slide, 1, tuck, lift);
      }
      if (t === 1) {
        state.position.set(activity.stand.x, 0, activity.stand.z);
        state.groundY = activity.stand.y;
        const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(activity.heading);
        state.heading = Math.atan2(facing.x, facing.z);
        if (phase === 'sitting') { rest.phase = 'seated'; rest.time = 0; }
        else rest = null;
      }
      return true;
    },
  };
}


const STATION_TICKET_ART = Object.freeze({
  morning: {label:'朝の空', color:0x8bcbd8},
  day: {label:'昼の空', color:0x55aedd},
  evening: {label:'夕暮れの空', color:0xdf8d72},
  night: {label:'夜の空', color:0x415882},
});

export function skyStationTicket(date=new Date()){
  const {phase}=coastTime(date);
  return {phase,...STATION_TICKET_ART[phase]};
}

function createStationSightGags(station,onGateOpening){
  const root=new THREE.Group();
  root.name='sky-station-small-sights';
  station.add(root);
  const dispose=[];
  const geometry=g=>{dispose.push(g);return g;};
  const material=(color,options={})=>{
    const m=new THREE.MeshStandardMaterial({color,roughness:.82,...options});
    dispose.push(m);
    return m;
  };
  const sphere=geometry(new THREE.SphereGeometry(1,12,8));
  function oval(parent,mat,position,scale){
    const mesh=new THREE.Mesh(sphere,mat);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    return mesh;
  }
  const paper=material(0x76bdda,{side:THREE.DoubleSide});
  const ticket=new THREE.Mesh(geometry(new THREE.PlaneGeometry(2.8,1.54)),paper);
  ticket.name='sky-station-souvenir-strip';ticket.rotation.x=-Math.PI/2;ticket.visible=false;root.add(ticket);
  const wool=material(0xffffff,{transparent:true,opacity:1,depthWrite:false,emissive:0x9eb5bf,emissiveIntensity:.22});
  const cloud=new THREE.Group();cloud.name='sky-station-ticket-cloud';cloud.visible=false;root.add(cloud);
  oval(cloud,wool,[0,0,0],[1.9,.91,1.05]);
  oval(cloud,wool,[.25,.52,0],[.94,.99,.91]);
  oval(cloud,wool,[-1.15,.23,.11],[.87,.77,.85]);
  oval(cloud,wool,[1.03,.14,-.14],[.85,.64,.78]);

  const bird=new THREE.Group(),head=new THREE.Group(),wings=[];
  bird.name='sky-station-rail-bird';
  root.add(bird);
  const feathers=material(0xcda770),chest=material(0xf2e7cd);
  const edge=material(0x635b46),eyes=material(0x252725),bill=material(0xc47e32);
  oval(bird,feathers,[0,.79,0],[.88,.67,1.1]);
  oval(bird,chest,[0,.65,.49],[.70,.51,.75]);
  oval(bird,edge,[0,.78,-.91],[.42,.21,1.02]).rotation.x=.19;
  head.position.set(0,1.24,.58);bird.add(head);
  oval(head,feathers,[0,.1,0],[.63,.63,.67]);
  oval(head,chest,[0,-.16,.35],[.49,.31,.37]);
  for(const side of [-1,1]){
    oval(head,eyes,[side*.46,.26,.36],[.09,.10,.09]);
    const wing=new THREE.Group();wing.position.set(side*.59,.83,-.06);bird.add(wing);wings.push({wing,side});
    oval(wing,edge,[side*.47,0,-.28],[.86,.17,.55]);
    oval(bird,bill,[side*.22,.1,.19],[.077,.14,.09]);
    oval(bird,bill,[side*.22,.027,.36],[.10,.04,.25]);
  }
  const beak=new THREE.Mesh(geometry(new THREE.ConeGeometry(.19,.45,7)),bill);
  beak.rotation.x=Math.PI/2;beak.position.set(0,.06,.77);head.add(beak);
  const perch=new THREE.Vector3(-34,10.55,38);
  const shelter=new THREE.Vector3(-67,23,49);
  bird.position.copy(perch);bird.rotation.y=.85;
  const birdPoint=localPoint(station,perch.x,perch.y,perch.z);
  let print=null,puff=null,birdState='perched',birdTime=0,priorNear=false;
  let seatVisit=null,seatTime=0,seatDeparture=false;
  const visitStart=new THREE.Vector3(),departureStart=new THREE.Vector3(),localActor=new THREE.Vector3();
  const gates=station.userData.ticketLanes??[];
  function startBird(next){birdState=next;birdTime=0;}
  function updateBird(dt,actor,seated){
    if(seated&&seatVisit?.id!==seated.id){
      seatVisit=seated;seatTime=0;seatDeparture=false;
      visitStart.copy(seated.birdPerch);
      visitStart.x+=seated.inside?-8:-11;
      visitStart.z+=seated.inside?9:13;
      visitStart.y+=seated.inside?6:9;
    }
    if(seatVisit){
      seatTime+=dt;
      if(seated){
        const t=ease(.55,1.7,seatTime),target=seatVisit.birdPerch;
        bird.visible=seatTime>=.55;
        bird.position.lerpVectors(visitStart,target,t);
        bird.position.y+=Math.sin(Math.PI*t)*2.5;
        bird.rotation.y=t<1?Math.atan2(target.x-visitStart.x,target.z-visitStart.z):.66;
        bird.scale.setScalar(1.4);
        const dip=t>=1?Math.max(0,Math.sin((seatTime-1.7)*4.8))*.75:0;
        head.rotation.set(.56*dip,-.45*dip,0);
        for(const {wing,side} of wings)wing.rotation.z=side*(t<1?.12+Math.sin(seatTime*45)*.85:.58);
        return;
      }
      if(!seatDeparture){
        seatDeparture=true;seatTime=0;departureStart.copy(bird.position);
      }
      if(bird.visible&&seatTime<1.12){
        const t=ease(0,1.12,seatTime);
        bird.position.lerpVectors(departureStart,visitStart,t);
        bird.position.y+=Math.sin(Math.PI*t)*2.6;
        bird.rotation.y=Math.atan2(visitStart.x-departureStart.x,visitStart.z-departureStart.z);
        head.rotation.set(0,0,0);
        for(const {wing,side} of wings)wing.rotation.z=side*(.12+Math.sin(seatTime*44)*.84);
        return;
      }
      seatVisit=null;seatDeparture=false;bird.scale.setScalar(1);startBird('away');
    }
    const near=Math.hypot(actor.x-birdPoint.x,actor.z-birdPoint.z)<49;
    birdTime+=dt;
    if(birdState==='perched'&&near&&!priorNear)startBird('flee');
    priorNear=near;
    if(birdState==='away'){
      if(!near&&birdTime>1.2)startBird('return');
    }
    if(birdState==='flee'||birdState==='return'){
      const leaving=birdState==='flee',raw=Math.min(1,birdTime/.97),t=ease(0,1,raw);
      bird.position.lerpVectors(leaving?perch:shelter,leaving?shelter:perch,t);
      bird.position.y+=Math.sin(t*Math.PI)*10;
      bird.rotation.y=leaving?-1.23:1.91;
      bird.visible=true;
      for(const {wing,side} of wings) wing.rotation.z=side*(.08+Math.sin(birdTime*41)*.92);
      if(raw===1)startBird(leaving?'away':'perched');
      return;
    }
    bird.visible=birdState!=='away';
    bird.position.copy(perch);
    bird.rotation.y=.86;
    const dip=.05*Math.sin(birdTime*2.5);
    head.rotation.set(.62*dip,-.79*dip,.12*dip);
    for(const {wing,side} of wings) wing.rotation.z=side*(.6-.11*dip);
  }
  return {
    openGate(gate){
      if(!gate||gate.openBy>0||gate.phase>.01)return false;
      gate.openBy=7;
      return true;
    },
    print(z,art){
      print={time:0,z};
      paper.color.setHex(art.color);
      ticket.position.set(31.1,11.0,z);ticket.visible=true;
    },
    get printing(){return print!==null;},
    puff(z){
      puff={time:0,z:z+(z<0?6:-6)};
      cloud.position.set(-13,9.2,puff.z);cloud.visible=true;cloud.scale.setScalar(.48);wool.opacity=1;
    },
    tick(dt,actor,seated){
      if(dt<=0)return;
      if(gates.length){
        station.worldToLocal(localActor.copy(actor));
        for(const g of gates){
          const offset=localActor.x+19.4,across=Math.abs(localActor.z-g.z);
          const inside=Math.abs(offset)<10&&across<13;
          // The platform side has no ticket machine: exit is free. Hold the
          // leaves open until the character is clear of the passage.
          const exiting=offset<-3&&offset>-17&&across<10;
          if(g.openBy>0)g.openBy=Math.max(0,g.openBy-dt);
          const opening=g.openBy>0||exiting||g.phase>.88&&inside;
          if(opening&&!g.wasOpening&&g.phase<.99)onGateOpening();
          g.wasOpening=opening;
          if(!opening&&!g.phase)continue;
          g.phase=THREE.MathUtils.clamp(g.phase+dt*(opening?2.7:-2),0,1);
          for(const leaf of g.leaves){leaf.scale.z=Math.max(.001,1-ease(0,1,g.phase));leaf.visible=g.phase<1;}
        }
      }
      if(print){
        print.time+=dt;
        const t=Math.min(1,print.time/.62);
        ticket.position.set(31.1-t*3.8,11+Math.sin(t*Math.PI)*.45,print.z);
        ticket.rotation.z=t*.17;
        if(t===1){print=null;ticket.visible=false;}
      }
      if(puff){
        puff.time+=dt;
        const t=Math.min(1,puff.time/1.43);
        const lane = THREE.MathUtils.lerp(puff.z, THREE.MathUtils.clamp(puff.z,-13,7), ease(.48,1,t));
        cloud.position.set(-13-t*28,9.2+Math.sin(t*Math.PI*4)*.31+ease(.63,1,t)*5,lane);
        cloud.scale.setScalar(.48+.39*ease(0,.17,t));
        cloud.rotation.y=puff.time*2.1;
        wool.opacity=1-ease(.63,1,t);
        if(t===1){puff=null;cloud.visible=false;}
      }
      updateBird(dt,actor,seated);
    },
    dispose(){root.removeFromParent();dispose.forEach(resource=>resource.dispose());},
  };
}

const waterwayPartMarks=Object.freeze({
  upstream:{color:0xd98b29,stripes:1},
  downstream:{color:0x237b9c,stripes:2},
});

function waterwayPartBlock(parent,x,y,z,width,height,depth,material){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),material);
  mesh.position.set(x,y,z);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

export function rainWorksPartMaterials(){
  const surface=color=>new THREE.MeshStandardMaterial({color,roughness:.83});
  return {
    concrete:surface(0x839ba1),paper:surface(0xfff3d4),
    wood:surface(0x996b46),iron:surface(0x4e6469),
    upstream:surface(waterwayPartMarks.upstream.color),downstream:surface(waterwayPartMarks.downstream.color),
  };
}

function waterwayPartPlate(parent,part,x,y,z,rotation,materials){
  const plate=new THREE.Group();
  const {stripes}=waterwayPartMarks[part.id];
  plate.position.set(x,y,z);
  plate.rotation.x=rotation;
  waterwayPartBlock(plate,0,0,0,5.8,3,.24,materials[part.id]);
  for(let i=0;i<stripes;i++){
    waterwayPartBlock(plate,(i-(stripes-1)/2)*1.58,0,.17,.74,2.05,.12,materials.paper);
  }
  parent.add(plate);
}

export function createRainWorksPart(part,materials){
  const root=new THREE.Group();
  root.name='rain-works-part-'+part.id;
  const {length,width,drop}=part;
  const channel=new THREE.Group();
  root.add(channel);
  channel.rotation.z=-Math.atan2(drop,length);
  const span=Math.hypot(length,drop);
  waterwayPartBlock(channel,0,-.625,0,span,1.25,width,materials.concrete);
  for(const side of [-1,1]){
    const z=side*width/2;
    waterwayPartBlock(channel,0,1.72,z,span,3.44,1.35,materials.concrete);
    for(const end of [-1,1]){
      waterwayPartBlock(channel,end*(length/2-1.6),3.44,z,3.1,.58,1.16,materials.iron);
    }
    waterwayPartPlate(channel,part,0,1.7,side*(width/2+.72),side===1?0:Math.PI,materials);
    waterwayPartPlate(channel,part,0,3.5,z,-Math.PI/2,materials);
  }
  return root;
}

export function createRainWorksCratedPart(part,materials){
  const crate=new THREE.Group();
  crate.name='rain-works-crate-'+part.id;
  const {length,width,drop}=part;
  const baseY=.6,partY=baseY+1.4+drop/2+1.25;
  waterwayPartBlock(crate,0,baseY,0,length+2.4,1.2,width+4,materials.wood);
  // Each crosspiece meets the underside of the sloping channel.
  for(const x of [-length*.31,length*.31]){
    const base=baseY*2;
    const top=partY-drop*x/length-1.25*Math.hypot(1,drop/length);
    const support=waterwayPartBlock(crate,x,(base+top)/2,0,2.5,top-base,width,materials.wood);
    support.rotation.z=-Math.atan2(drop,length);
  }
  const load=createRainWorksPart(part,materials);
  load.position.y=partY;
  crate.add(load);
  for(const end of [-1,1]){
    const x=end*(length/2+.2);
    waterwayPartBlock(crate,x,2,0,1.7,3.2,width+4,materials.wood);
    for(const side of [-1,1]){
      waterwayPartBlock(crate,x,4.1,side*(width/2+1.35),1.7,7.2,1.6,materials.wood);
    }
  }
  for(const side of [-1,1]){
    waterwayPartBlock(crate,0,2.4,side*(width/2+1.35),length+2.4,2.8,1.6,materials.wood);
    waterwayPartPlate(crate,part,0,2.5,side*(width/2+2.24),side===1?0:Math.PI,materials);
  }
  return crate;
}

import * as T from '../assets/three.module.min.js';
import { MAX_TILES } from './strata-layouts.mjs?v=121pt';
import { projectorLens, SURVEY_UNIT } from './strata-puzzle.mjs?v=121pt';

function housing(width, depth, height, corner, bevel) {
  const x = width / 2 - bevel, z = depth / 2 - bevel;
  const shape = new T.Shape();
  shape.moveTo(-x + corner, -z);
  shape.lineTo(x - corner, -z);
  shape.lineTo(x, -z + corner);
  shape.lineTo(x, z - corner);
  shape.lineTo(x - corner, z);
  shape.lineTo(-x + corner, z);
  shape.lineTo(-x, z - corner);
  shape.lineTo(-x, -z + corner);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, {
    depth: height - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
  }).rotateX(-Math.PI / 2).translate(0, bevel, 0);
}

function contactMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const shade = ctx.createRadialGradient(32,32,12,32,32,31);
  shade.addColorStop(0,'#000000a6');
  shade.addColorStop(.65,'#00000065');
  shade.addColorStop(1,'#00000000');
  ctx.fillStyle = shade;
  ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}

export function addSurveyProjectors(scene) {
  const cradle = new T.MeshStandardMaterial({ color: 0x353d43, metalness: .58, roughness: .44 });
  const casework = new T.MeshStandardMaterial({ color: 0x485b66, metalness: .62, roughness: .43 });
  const aluminum = new T.MeshStandardMaterial({ color: 0x9eafb4, metalness: .59, roughness: .29 });
  const gasket = new T.MeshStandardMaterial({ color: 0x13242e, metalness: .18, roughness: .62 });
  const lens = new T.MeshPhysicalMaterial({
    color: 0x1d7084, emissive: 0x227c9d, emissiveIntensity: .62,
    metalness: .26, roughness: .13, clearcoat: .82, clearcoatRoughness: .11,
  });
  const statusLight = new T.MeshBasicMaterial({ color: 0x75eaf8, toneMapped: false });
  const stripe = new T.MeshStandardMaterial({ color: 0xe5ac5a, metalness: .29, roughness: .47 });
  const shadow = new T.MeshBasicMaterial({ map: contactMap(), transparent: true, depthWrite: false, opacity: .77 });
  const stamp = new T.Object3D();
  const maxMounts = MAX_TILES;
  const parts = [];

  function batch(geometry, material, points) {
    const mesh = new T.InstancedMesh(geometry, material, points.length * maxMounts);
    mesh.frustumCulled = false;
    parts.push({ mesh, points });
    scene.add(mesh);
  }

  const level = (geometry) => geometry.rotateX(-Math.PI / 2);
  batch(level(new T.PlaneGeometry(.87,.72)), shadow, [[0,.002,0]]);
  batch(housing(SURVEY_UNIT.width, SURVEY_UNIT.depth,.061,.071,.012), cradle, [[0,0,0]]);
  batch(housing(.532,.424,SURVEY_UNIT.deck-.061,.052,.018), casework, [[0,.061,0]]);
  batch(new T.BoxGeometry(.012,.034,.225), stripe, [[-.268,.105,0],[.268,.105,0]]);
  const screws = [[-.225,.138,-.162],[-.225,.138,.162],[.225,.138,-.162],[.225,.138,.162]];
  batch(new T.CylinderGeometry(.021,.023,.011,12), aluminum, screws);
  batch(new T.BoxGeometry(.025,.002,.005), gasket, screws.map(([x,y,z]) => [x,y+.006,z]));
  const vents = [-.155,-.105,-.055,.055,.105,.155].map(x => [x,.138,.177]);
  batch(new T.BoxGeometry(.026,.004,.026), gasket, [...vents, ...vents.map(([x,y,z]) => [x,y,-z])]);
  batch(new T.CylinderGeometry(.14,SURVEY_UNIT.bezelRadius,.047,36), gasket, [[0,.1605,0]]);
  batch(level(new T.TorusGeometry(.12,.011,10,36)), aluminum, [[0,.191,0]]);
  batch(level(new T.TorusGeometry(.098,.007,8,36)), gasket, [[0,.199,0]]);
  const { bezelTop, lensRadius, lensTop } = SURVEY_UNIT;
  const dome = new T.SphereGeometry(lensRadius,32,14,0,Math.PI*2,0,Math.PI/2);
  dome.scale(1,(lensTop-bezelTop)/lensRadius,1);
  batch(dome, lens, [[0,bezelTop,0]]);
  batch(new T.BoxGeometry(.03,.005,.021), statusLight, [[-.174,.140,-.045],[-.174,.140,.045]]);

  return state => {
    for (const { mesh, points } of parts) {
      let index = 0;
      for (const [x, y, z] of state.floorMounts) for (const [dx, dy, dz] of points) {
        stamp.position.set(x + dx, y + dy, z + dz);
        stamp.updateMatrix();
        mesh.setMatrixAt(index++, stamp.matrix);
      }
      mesh.count = index;
      mesh.instanceMatrix.needsUpdate = true;
    }
    return state.floorMounts.map(projectorLens);
  };
}

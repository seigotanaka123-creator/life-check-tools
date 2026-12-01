import * as T from '../assets/three.module.min.js';

// The order is the order of the two readings, independent of camera or focus.
export const comparisonInks = [
  { letter:'A', ink:'#86f0ed' },
  { letter:'B', ink:'#e4b5ff' },
];

function frame(ctx, slot, x, y, w, h, corner) {
  ctx.beginPath();
  if (slot === 0) {
    ctx.roundRect(x, y, w, h, corner);
  } else {
    ctx.moveTo(x + corner, y);
    ctx.lineTo(x + w - corner, y);
    ctx.lineTo(x + w, y + corner);
    ctx.lineTo(x + w, y + h - corner);
    ctx.lineTo(x + w - corner, y + h);
    ctx.lineTo(x + corner, y + h);
    ctx.lineTo(x, y + h - corner);
    ctx.lineTo(x, y + corner);
    ctx.closePath();
  }
}

function texture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function letterAt(ctx, slot, x, y, size) {
  ctx.fillStyle = comparisonInks[slot].ink;
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(comparisonInks[slot].letter, x, y);
}

export function comparisonReadingMap(slot, count) {
  return texture(224, 120, ctx => {
    frame(ctx, slot, 6, 8, 212, 104, 18);
    ctx.fillStyle = 'rgba(14,29,45,.74)';
    ctx.fill();
    ctx.strokeStyle = comparisonInks[slot].ink;
    ctx.lineWidth = 6;
    if (slot === 1) ctx.setLineDash([17, 6]);
    ctx.stroke();
    letterAt(ctx, slot, 53, 61, 61);
    ctx.fillStyle = '#efffff';
    ctx.shadowColor = comparisonInks[slot].ink;
    ctx.shadowBlur = 8;
    for (let i = 0; i < count; i++) {
      const x = 145 + (i - (count-1)/2) * 37;
      ctx.beginPath();
      ctx.moveTo(x, 34);
      ctx.bezierCurveTo(x-4, 44, x-15, 57, x-15, 66);
      ctx.bezierCurveTo(x-15, 86, x+15, 86, x+15, 66);
      ctx.bezierCurveTo(x+15, 57, x+4, 44, x, 34);
      ctx.fill();
    }
  });
}

function faceMap(mask, upper) {
  return texture(256, 256, ctx => {
    for (const [slot, {ink}] of comparisonInks.entries()) {
      if (!(mask & (1 << slot))) continue;
      const inset = slot === 0 ? 16 : 5;
      frame(ctx, slot, inset, inset, 256 - 2*inset, 256 - 2*inset, 11);
      ctx.setLineDash(slot === 0 ? [] : [18, 8]);
      ctx.strokeStyle = '#182633';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
      const cx = mask === 3 ? 101 + slot*54 : 128;
      const cy = upper ? 208 : 46;
      frame(ctx, slot, cx-22, cy-21, 44, 42, 7);
      ctx.fillStyle = '#152634';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      letterAt(ctx, slot, cx, cy+1, 34);
    }
  });
}

export function comparisonFaces(scene, size, earthMaterial) {
  const group = new T.Group();
  group.visible = false;
  const terrain = scene.children.filter(mesh => mesh.material === earthMaterial);
  scene.add(group);
  const geometry = new T.PlaneGeometry(size, size);
  geometry.rotateY(-Math.PI/2);
  const inks = new Map();
  let lastState, lastPair, lastRevision;
  return (s, visible) => {
    const { puzzle, revision } = s;
    const pair = puzzle.comparison;
    if (group.visible !== visible) {
      // Paint the scan onto the terrain pass. The drill, player and particles
      // then occlude it normally, even where rock hides part of the survey.
      for (const mesh of terrain) mesh.renderOrder = visible ? -2 : 0;
      group.visible = visible;
    }
    if (!visible || (lastState === s && lastPair === pair && lastRevision === revision)) return;
    lastState = s;
    lastPair = pair;
    lastRevision = revision;
    group.clear();
    const masks = new Map();
    for (const [slot, clue] of pair.entries()) {
      for (const id of clue.neighbors) {
        if (!puzzle.open.has(id)) masks.set(id, (masks.get(id) ?? 0) | (1 << slot));
      }
    }
    for (const [id, mask] of masks) {
      const tile = puzzle.tiles[id], upper = tile.y > pair[1].y;
      const key = mask + (upper ? 4 : 0);
      if (!inks.has(key)) {
        const surface = new T.MeshBasicMaterial({map:faceMap(mask, upper), alphaTest:.025,
          blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:T.OneMinusSrcAlphaFactor,
          depthWrite:false, toneMapped:false, fog:false});
        // A faint scan of the same face remains registered behind an overhang.
        const hidden = surface.clone();
        hidden.depthFunc = T.GreaterDepth;
        hidden.opacity = .70;
        inks.set(key, [surface, hidden]);
      }
      for (const material of inks.get(key)) {
        const face = new T.Mesh(geometry, material);
        face.position.set(tile.x-.018, tile.y+size/2, tile.z+size/2);
        face.renderOrder = -1;
        group.add(face);
      }
    }
  };
}

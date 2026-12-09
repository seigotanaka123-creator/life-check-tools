// The driver's feet in the cab are not the chassis support height.
// Covers the full quarry relief (605) and the chassis at a crest.
export const VEHICLE_MAX_Y = 630;
export function validVehicleHeight(v) {
  return v?.groundY === undefined || Number.isFinite(v.groundY)
    && v.groundY >= -64 && v.groundY <= VEHICLE_MAX_Y;
}
export function assertVehicleHeight(v) {
  if (!validVehicleHeight(v)) throw Error('車が停まっている高さを確認できません。保存を残して止めたよ。');
}
export function chooseVehicleHeight(earth, tops, reference = 0) {
  if (!Number.isFinite(earth) || !Number.isFinite(reference)) return undefined;
  const reachable = tops.filter(y => Number.isFinite(y) && y >= earth - .15 && y <= reference + 8);
  return reachable.length ? Math.max(earth, ...reachable) : earth;
}
// Same loose circles as the old upper bound, indexed once per authored change.
// These bounds only decide whether a precise ground sample is still necessary.
export function createSurfaceUpperBound(surfaces) {
  const grid = new Map(), wide = [], size = 96;
  const cell = value => Math.floor(value / size);
  for (const surface of surfaces) {
    const radius = Math.hypot(surface.halfX ?? surface.localHalfX, surface.halfZ ?? surface.localHalfZ);
    const { x, z, height } = surface;
    if (![x, z, radius, height].every(Number.isFinite)) return () => undefined;
    const bound = { minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius, height };
    const left = cell(bound.minX), right = cell(bound.maxX), front = cell(bound.minZ), back = cell(bound.maxZ);
    if ((right - left + 1) * (back - front + 1) > 256) { wide.push(bound); continue; }
    for (let x = left; x <= right; x++) for (let z = front; z <= back; z++) {
      const key = x + ',' + z, list = grid.get(key);
      if (list) list.push(bound); else grid.set(key, [bound]);
    }
  }
  return (area, top) => {
    if (![area.minX, area.maxX, area.minZ, area.maxZ].every(Number.isFinite)) return undefined;
    const include = list => {
      for (const item of list) if (item.height > top && item.maxX >= area.minX && item.minX <= area.maxX
          && item.maxZ >= area.minZ && item.minZ <= area.maxZ) top = item.height;
    };
    const x0 = cell(area.minX), x1 = cell(area.maxX), z0 = cell(area.minZ), z1 = cell(area.maxZ);
    include(wide);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > grid.size) grid.forEach(include);
    else for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) include(grid.get(x + ',' + z) ?? []);
    return top;
  };
}
// Very large authored floors stay in a small separate list instead of creating
// hundreds of thousands of fine grid buckets. Ramp strips use the local grid.
export function createVehicleSurfaceIndex(surfaces, contains, {edgeMargin=0,isMovingSurface=null}={}) {
  const rows = new Map(), wide = [], moving = [], size = 16;
  const order = new Map();
  let cells = 0;
  for (const p of surfaces) {
    const hx = p.localHalfX ?? p.halfX, hz = p.localHalfZ ?? p.halfZ;
    if (![p.x, p.z, hx, hz, p.height].every(Number.isFinite)
      || p.physicsSource === 'ufo-opening-ramp' || p.physicsSource === 'ufo-interior-entry') continue;
    if(!order.has(p))order.set(p, order.size);
    if (isMovingSurface?.(p)) { moving.push(p); continue; }
    const a = p.rotation ?? 0, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const ex = (hx + edgeMargin) * c + (hz + edgeMargin) * s, ez = (hx + edgeMargin) * s + (hz + edgeMargin) * c;
    const x0 = Math.floor((p.x - ex) / size), x1 = Math.floor((p.x + ex) / size);
    const z0 = Math.floor((p.z - ez) / size), z1 = Math.floor((p.z + ez) / size);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 256) { wide.push(p); continue; }
    for (let x = x0; x <= x1; x++) {
      let row = rows.get(x);
      if (!row) rows.set(x, row = new Map());
      for (let z = z0; z <= z1; z++) {
        const bucket = row.get(z);
        if (bucket) bucket.push(p);
        else { row.set(z, [p]); cells++; }
      }
    }
  }
  for (const row of rows.values()) for (const bucket of row.values()) bucket.push(...wide);
  const near = (x, z) => rows.get(Math.floor(x / size))?.get(Math.floor(z / size)) ?? wide;
  const candidatesAt=(x,z)=>moving.length ? near(x,z).concat(moving) : near(x,z);
  function candidatesIn({minX,maxX,minZ,maxZ}){
    const x0=Math.floor(minX/size),x1=Math.floor(maxX/size);
    const z0=Math.floor(minZ/size),z1=Math.floor(maxZ/size);
    const count=(x1-x0+1)*(z1-z0+1);
    if(!Number.isFinite(count)||count>256)return surfaces;
    const hits=new Set(wide);
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      for(const surface of rows.get(x)?.get(z)??[])hits.add(surface);
    }
    for(const surface of moving)hits.add(surface);
    // At equal heights the walker keeps the first floor. Preserve the old
    // registration order even when the feet straddle two grid cells.
    return [...hits].sort((a,b)=>order.get(a)-order.get(b));
  }
  const top=(p,x,z)=>p.height+(p.supportSlopeX??0)*(x-p.x)+(p.supportSlopeZ??0)*(z-p.z);
  const allowed = (p, reference, exclude) => p.buildingId !== exclude
    && (!Number.isFinite(p.supportFromAbove) || reference >= p.supportFromAbove);
  const inside = (x, z, p) => !p.polygon && (p.rotation ?? 0) === 0
    ? Math.abs(x - p.x) < (p.localHalfX ?? p.halfX) + .02
      && Math.abs(z - p.z) < (p.localHalfZ ?? p.halfZ) + .02
    : contains(x, z, p);
  return {
    candidatesAt,candidatesIn,
    heightAt(x, z, earth, reference, exclude = '') {
      if (!Number.isFinite(earth) || !Number.isFinite(reference)) return undefined;
      const minimum = earth - .15, maximum = reference + 8;
      let y = earth;
      for (const p of candidatesAt(x, z)) {
        if (!allowed(p, reference, exclude)) continue;
        const h = top(p, x, z);
        if (h >= minimum && h <= maximum && inside(x, z, p)) y = Math.max(y, h);
      }
      return y;
    },
    heightsAt(x, z, reference, exclude = '') {
      return candidatesAt(x, z).filter(p => allowed(p, reference, exclude) && inside(x, z, p)).map(p => top(p,x,z));
    },
    cells,
  };
}

import{levelProblem}from'./imasora-construction-reel-levels.mjs?v=120pm';
import{holdsWater}from'./imasora-construction-reel-furniture.mjs?v=120pl';
// Shape-only notebook. Inventory, contacts and undo belong to the placed work.
import{designName}from'./imasora-construction-concrete/design-name.mjs';
import{curveParts,curveProblem}from'./imasora-construction-reel-curves.mjs?v=121rh';
const clone=v=>structuredClone(v),sides=['north','east','south','west'],keys=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).sort().join('|')===k;
export const BOOK_LIMIT=24;
export const bookEntries=s=>s?.book?.entries??[];
export function connectedReelRooms(rooms,id){const first=rooms.find(r=>r.id===id);if(!first)return[];const found=[first],seen=new Set([id]);for(const a of found)for(const b of rooms){if(seen.has(b.id)||b.y!==first.y)continue;const touch=(a.x1===b.x0||a.x0===b.x1)&&Math.min(a.z1,b.z1)>Math.max(a.z0,b.z0)||(a.z1===b.z0||a.z0===b.z1)&&Math.min(a.x1,b.x1)>Math.max(a.x0,b.x0);if(touch){seen.add(b.id);found.push(b);}}return found;}
// A building is the connected footprint graph, including supported floors above.
export function buildingReelRooms(rooms,id){const first=rooms.find(r=>r.id===id);if(!first)return[];const found=[first],seen=new Set([id]);for(const a of found)for(const b of rooms){if(seen.has(b.id))continue;const overlap=a.x0<b.x1&&a.x1>b.x0&&a.z0<b.z1&&a.z1>b.z0;const edge=((a.x1===b.x0||a.x0===b.x1)&&Math.min(a.z1,b.z1)>Math.max(a.z0,b.z0))||((a.z1===b.z0||a.z0===b.z1)&&Math.min(a.x1,b.x1)>Math.max(a.x0,b.x0));if(a.y===b.y?edge:overlap){seen.add(b.id);found.push(b);}}return found;}
export function normalizedReelRooms(rooms,levels=false){const x=Math.min(...rooms.map(r=>r.x0)),z=Math.min(...rooms.map(r=>r.z0)),base=levels?Math.min(...rooms.map(r=>r.y)):0;return clone(rooms).sort((a,b)=>(levels?a.y-b.y:0)||a.z0-b.z0||a.x0-b.x0).map((r,n)=>{r.id=n+1;r.x0-=x;r.x1-=x;r.z0-=z;r.z1-=z;r.y=levels?r.y-base:0;if(r.structure){r.structure.items=r.structure.items.filter(i=>i.kind!=='girder'&&i.kind!=='riser'&&i.kind!=='branch'&&(!levels||i.kind!=='ramp'));for(const i of r.structure.items)if(holdsWater(i))i.waterQ=0;}if(r.structure)for(const i of r.structure.items)if(i.kind==='column'||i.kind==='furniture'||i.kind==='stair'){i.x-=x;i.z-=z;}return r;});}
export function bookDimensions(design){
 const parts=(design.curves??[]).flatMap(curveParts);
 const xs=design.rooms.flatMap(r=>[r.x0,r.x1]).concat(parts.flatMap(p=>[p.x-p.w/2,p.x+p.w/2]));
 const zs=design.rooms.flatMap(r=>[r.z0,r.z1]).concat(parts.flatMap(p=>[p.z-p.d/2,p.z+p.d/2]));
 return {x0:Math.min(...xs),z0:Math.min(...zs),x1:Math.max(...xs),z1:Math.max(...zs)};
}
function bookCurves(state,rooms,id,levels){
 const curves=state.curves??[],chosen=curves.find(c=>c.id===id);
 const found=chosen?[chosen]:curves.filter(c=>rooms.some(r=>(Math.abs(r.y-c.baseY)<.001||Math.abs(r.y+3-c.baseY)<.001)&&curveParts(c).some(p=>p.x+p.w/2>=r.x0&&p.x-p.w/2<=r.x1&&p.z+p.d/2>=r.z0&&p.z-p.d/2<=r.z1)));
 if(!found.length)return [];
 const b=bookDimensions({rooms,curves:found});
 const x=rooms.length?Math.min(...rooms.map(r=>r.x0)):b.x0,z=rooms.length?Math.min(...rooms.map(r=>r.z0)):b.z0;
 const base=rooms.length?Math.min(...rooms.map(r=>r.y)):found[0].baseY;
 return found.map((c,i)=>({...c,id:rooms.length+i+1,baseY:c.baseY-base,points:c.points.map(p=>({x:p.x-x,z:p.z-z}))}));
}
export const REEL_WORD_LIMIT = 100_000;
const badWord = '建築リールのあいことばを読みとれなかったよ。コピーし直してね。';

function checksum(bytes) {
  let hash = 2166136261;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function shapePayload({ name, rooms, curves, version }) {
  return { name, rooms, ...(curves ? { curves } : {}), ...(version === 2 ? { version } : {}) };
}

export function encodeReelWord(design) {
  const bytes = new TextEncoder().encode(JSON.stringify(shapePayload(design)));
  if (Math.ceil(bytes.length * 4 / 3) + 13 > REEL_WORD_LIMIT) throw Error('この図面はあいことばにするには大きいよ。');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 4096) binary += String.fromCharCode(...bytes.subarray(i, i + 4096));
  const body = btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return 'IR1.' + body + '.' + checksum(bytes);
}

function minimumBookVersion(design) {
  if (design.curves) return 7;
  if (design.rooms.some(room => Object.hasOwn(room, 'floorMaterial'))) return 5;
  return design.version === 2 ? 4 : 3;
}

export function readReelWord(value, roomProblem, bounds) {
  try {
    if (typeof value !== 'string' || value.length > REEL_WORD_LIMIT) throw Error();
    const code = value.replace(/[ \t\r\n]/g, '');
    const word = /^IR1\.([A-Za-z0-9_-]+)\.([0-9a-f]{8})$/.exec(code);
    if (!word) throw Error();
    const bytes = Uint8Array.from(atob(word[1].replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
    if (word[2] !== checksum(bytes)) throw Error();
    const shape = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    const design = { id: 1, ...shape };
    const version = minimumBookVersion(design);
    if (!keys(shape, (Object.hasOwn(design, 'curves') ? 'curves|' : '') + (design.version === 2 ? 'name|rooms|version' : 'name|rooms'))) throw Error();
    const sample = { version, book: { nextId: 2, entries: [design] } };
    if (!validateReelBook(sample, roomProblem, bounds) || encodeReelWord(design) !== code) throw Error();
    return { code, design: shapePayload(design) };
  } catch {
    throw Error(badWord);
  }
}

export function sameReelDesign(a, b) {
  return JSON.stringify(a.rooms) === JSON.stringify(b.rooms) &&
    JSON.stringify(a.curves ?? []) === JSON.stringify(b.curves ?? []);
}

export function importReelWord(state, action, roomProblem, bounds) {
  if (!keys(action, 'code|type')) throw Error(badWord);
  const { design } = readReelWord(action.code, roomProblem, bounds);
  const current = state.book ?? { nextId: 1, entries: [] };
  if (current.entries.some(entry => sameReelDesign(entry, design))) throw Error('同じ図面が設計帳にあるよ。');
  if (current.entries.length >= BOOK_LIMIT) throw Error('図面は24こまで。使わない図面をはずそう。');
  const version = Math.max(state.version, minimumBookVersion(design));
  const book = { nextId: current.nextId + 1, entries: [...current.entries, { id: current.nextId, ...design }] };
  return { ...state, version, book, ...(version === 7 && !state.curves ? { curves: [] } : {}) };
}

export function editReelBook(state,a){const book=clone(state.book??{nextId:1,entries:[]});if(a.type==='BOOK_SAVE'){if(!keys(a,Object.hasOwn(a,'levels')?'id|levels|name|type':'id|name|type')||Object.hasOwn(a,'levels')&&a.levels!==true)throw Error('残す作品をえらび直そう。');const levels=a.levels===true,rooms=(levels?buildingReelRooms:connectedReelRooms)(state.rooms,a.id);const curves=bookCurves(state,rooms,a.id,levels);if(!rooms.length&&!curves.length)throw Error('残したい床か曲線を押してえらぼう。');if(!levels&&rooms.some(r=>r.structure?.items.some(i=>i.kind==='stair'||i.kind==='ramp')))throw Error('階段は上下の床とつながっているよ。今は階段のない階を図面に残そう。');const name=designName(a.name),shape=normalizedReelRooms(rooms,levels),same=book.entries.find(d=>sameReelDesign(d,{rooms:shape,curves}));if(levels&&levelProblem(shape))throw Error('図面の床を支える柱や壁を残そう。大型梁はクレーンで別に据え付けよう。');if(same)same.name=name;else{if(book.entries.length>=BOOK_LIMIT)throw Error('図面は24こまで。使わない図面をはずそう。');book.entries.push({id:book.nextId++,name,rooms:shape,...(curves.length?{curves}:{}),...(levels||curves.length?{version:2}:{})});}}
 else if(a.type==='BOOK_REMOVE'){if(!keys(a,'designId|type'))throw Error('はずす図面をえらび直そう。');const index=book.entries.findIndex(d=>d.id===a.designId);if(index<0)throw Error('その図面はノートにないよ。');book.entries.splice(index,1);}else throw Error('設計帳の道具をえらび直そう。');return{...state,version:Math.max(a.levels?4:3,state.version),book};}
export function validateReelBook(state,problem,bounds){if(state.version<3)return state.book===undefined;const b=state.book;if(!keys(b,'entries|nextId')||!Number.isSafeInteger(b.nextId)||b.nextId<1||b.nextId>1e8||!Array.isArray(b.entries)||b.entries.length>BOOK_LIMIT)return false;const ids=new Set();for(const d of b.entries){if(!keys(d,(Object.hasOwn(d,'curves')?'curves|':'')+(d.version===2?'id|name|rooms|version':'id|name|rooms'))||d.version===2&&state.version<4||!Number.isSafeInteger(d.id)||d.id<1||d.id>=b.nextId||ids.has(d.id)||designName(d.name)!==d.name||!Array.isArray(d.rooms)||!d.rooms.length&&!d.curves?.length||d.rooms.length>16)return false;ids.add(d.id);
 if(Object.hasOwn(d,'curves')){
  if(state.version!==7||d.version!==2||!Array.isArray(d.curves)||!d.curves.length||d.curves.length>8)return false;
  const spanX=bounds.maxX-bounds.minX,spanZ=bounds.maxZ-bounds.minZ;
  if(d.curves.some((c,i)=>curveProblem(c,{minX:-spanX,minZ:-spanZ,maxX:spanX,maxZ:spanZ})||c.id!==d.rooms.length+i+1))return false;
 }
 if(JSON.stringify(normalizedReelRooms(d.rooms,d.version===2))!==JSON.stringify(d.rooms))return false;for(const r of d.rooms)if(!keys(r,(Object.hasOwn(r,'floorMaterial')?'floorMaterial|':'')+(r.structure?'id|structure|walls|x0|x1|y|z0|z1':'id|walls|x0|x1|y|z0|z1'))||r.floorMaterial!==undefined&&state.version<5||(d.version===2?!Number.isFinite(r.y)||r.y<0:r.y!==0)||r.structure?.items.some(i=>i.kind==='ramp'||i.kind==='stair'&&d.version!==2)||problem(r,d.rooms,{minX:0,minZ:0,maxX:bounds.maxX-bounds.minX,maxZ:bounds.maxZ-bounds.minZ}))return false;if((d.version===2?buildingReelRooms:connectedReelRooms)(d.rooms,1).length!==d.rooms.length||d.version===2&&levelProblem(d.rooms))return false;}return true;}
export function placeReelBook(state,a){if(!keys(a,'baseY|designId|turn|type|x|z')||![a.x,a.z].every(n=>Number.isInteger(n)&&n%8===0)||!Number.isFinite(a.baseY)||a.baseY< -32||a.baseY>48||!Number.isInteger(a.turn)||a.turn<0||a.turn>3)return{problem:'図面の置き先をえらび直そう。'};const design=bookEntries(state).find(d=>d.id===a.designId);if(!design)return{problem:'その図面はノートにないよ。'};if(state.rooms.length+design.rooms.length>16)return{problem:'床は合わせて16枚までだよ。'};
 if((state.curves?.length??0)+(design.curves?.length??0)>8)return {problem:'曲線は現場に8本までだよ。'};
 let placed=clone(design.rooms),strokes=clone(design.curves??[]);for(let turn=0;turn<a.turn;turn++){const depth=placed.length?Math.max(...placed.map(r=>r.z1)):bookDimensions({rooms:[],curves:strokes}).z1;
 for(const c of strokes)c.points=c.points.map(p=>({x:depth-p.z,z:p.x}));placed=placed.map(r=>{const old=clone(r),rotate=(x,z)=>({x:depth-z,z:x});r.x0=depth-old.z1;r.x1=depth-old.z0;r.z0=old.x0;r.z1=old.x1;r.walls=Object.fromEntries(sides.map((s,n)=>[s,old.walls[sides[(n+3)%4]]]));if(r.structure)for(const i of r.structure.items)if(i.kind==='column'||i.kind==='furniture'||i.kind==='stair'){Object.assign(i,rotate(i.x,i.z));if(i.kind==='furniture')i.turn=(i.turn+1)%4;else if(i.kind==='stair'){if(i.axis==='x')i.axis='z';else{i.axis='x';i.direction=-i.direction;}};}else if(i.kind==='rail'){if(i.side==='east'||i.side==='west'){const length=old.z1-old.z0,start=i.start;i.start=length-i.end;i.end=length-start;}i.side=sides[(sides.indexOf(i.side)+1)%4];}else if(i.kind==='door'||i.kind==='window'){if(i.side==='east'||i.side==='west')i.u=old.z1-old.z0-i.u;i.side=sides[(sides.indexOf(i.side)+1)%4];}return r;});}
 let nextId=state.nextId;for(const r of placed){r.id=nextId++;r.x0+=a.x;r.x1+=a.x;r.z0+=a.z;r.z1+=a.z;r.y=a.baseY+(design.version===2?r.y:0);if(r.structure)for(const i of r.structure.items)if(i.kind==='column'||i.kind==='furniture'||i.kind==='stair'){i.x+=a.x;i.z+=a.z;}}for(const c of strokes){c.id=nextId++;c.baseY+=a.baseY;for(const p of c.points){p.x+=a.x;p.z+=a.z;}}return{rooms:state.rooms.concat(placed),nextId,selected:placed[0]?.id??state.selected,room:placed[0],previewRooms:placed,...(strokes.length?{curves:[...(state.curves??[]),...strokes],placedCurves:strokes}:{}),addedCount:placed.length,problem:''};}

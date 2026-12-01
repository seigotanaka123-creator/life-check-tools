import { FIELD, FIELD_BOARD_COUNT, certifyExcavation, excavationBoard, excavationTiles } from './strata-excavation.mjs?v=121pt';

export const STRATA_FIELD = Object.freeze({ width: 80, depth: 68, height: 28 });
export const SIZE = 2;
const START_X = 11;
const STRIDE = 7;
const LANE_WIDTH = 10;
const LANE_SPACING = 12;
const NORMAL_PAIRS = [1,3,5,7,9,11,13,15];
const HARD_SPLITS = new Map([[10,5],[23,4]]);
const HARD_PAIRS = [1,2,4,5,6,8,9,12,13,15,16,17,19,21,22,25,26,28,29,31,33];

const flat = positions => positions.map(z => [z, 0]);
const standard = {
  1: { faces: flat([4]), clues: flat([4]) },
  2: { faces: flat([2, 4]), clues: flat([0, 6]) },
  3: { faces: flat([2, 4, 6]), clues: flat([0, 4, 8]) },
  4: { faces: [...flat([2, 4, 6]), [4, 2]], clues: [...flat([0, 4, 8]), [2, 4], [8, 4]] },
  5: { faces: [...flat([2, 4, 6]), [4, 2], [6, 2]], clues: [...flat([0, 4, 8]), [2, 4], [8, 4]] },
};
const rules = {
  story: { title: '物語向け', rows: [2, 2, 2], pattern: i => standard[[0, 3].includes(i) ? 2 : 1] },
  easy: { title: 'やさしい', rows: [1], pattern: () => standard[1] },
  normal: { title: 'ふつう', rows: [6, 6, 6], pattern: i => standard[[0, 16].includes(i) ? 3 : NORMAL_PAIRS.includes(i) ? 2 : 1] },
  hard: { title: 'むずかしい', rows: [8, 7, 7, 7, 7], pattern: i => standard[HARD_SPLITS.get(i) ?? (HARD_PAIRS.includes(i) ? 2 : 1)] },
};

function galleryLayout(level, rule) {
  const end = START_X + Math.max(...rule.rows) * STRIDE;
  const tiles = [], gates = [], lanes = [];
  const add = (x,y,z)=>{const tile={id:tiles.length,x,y,z,neighbors:[]};tiles.push(tile);return tile;};
  let index = 0;
  for (const [row,length] of rule.rows.entries()) {
    const left = 2 + row*LANE_SPACING, right=left+LANE_WIDTH;
    const floor = 6 + (level==='story'?0:row*2);
    const dir=row%2===0?1:-1;
    const lane={left,right,floor,dir,x0:START_X-3,x1:end+3};
    lanes.push(lane);
    for(let i=0;i<length;i++,index++){
      const x=dir===1?START_X+STRIDE*i+3:end-STRIDE*i-5;
      const pattern = rule.pattern(index);
      const faces = pattern.faces.map(([z, rise]) => add(x, floor + rise, left + z));
      const clues = pattern.clues.map(([z, rise]) => add(x - dir * SIZE, floor + rise, left + z));
      const split = faces.some(face => face.y > floor);
      gates.push({ x, left, right, floor, dir, split, faces, clues, compare: level === 'hard' || !!pattern.compare });
    }
  }
  for(const a of tiles)for(const b of tiles){
    if(a!==b&&Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.z-b.z))<=SIZE)a.neighbors.push(b.id);
  }
  const last=lanes.at(-1);
  // The exit turns away from the final gallery behind a solid rib.
  const exit={ floor:last.floor, surfaceY:last.floor+2, ceiling:last.floor+3,
    entrance:end+1, surfaceX:end+8, left:last.right+1, right:last.right+4 };
  return {lanes,gates,tiles,exit,goal:gates.length,hazards:gates.reduce((n,g)=>n+g.faces.length-1,0),
    start:{x:START_X-.85,y:lanes[0].floor+.6001,z:lanes[0].left+5}};
}

export const STRATA_LEVELS = Object.fromEntries(Object.entries(rules).map(([id,rule])=>{
  const layout=galleryLayout(id,rule);
  if(id==='easy'){
    layout.gates[0].faces[0].omitCutClue=true;
    layout.excavation=excavationTiles(layout.tiles.length);
    layout.tiles.push(...layout.excavation.faces,...layout.excavation.probes,...layout.excavation.comparisons.flat());
    layout.goal+=FIELD.safe;
    layout.hazards+=layout.excavation.faces.length-FIELD.safe;
    layout.exit=FIELD.exit;
  }
  return [id,{...layout,title:rule.title,tileCount:layout.tiles.length}];
}));
export const STRATA_EXITS = Object.fromEntries(Object.entries(STRATA_LEVELS).map(([id,l])=>[id,l.exit]));
export const MAX_TILES = Math.max(...Object.values(STRATA_LEVELS).map(l=>l.tileCount));
export const MAX_DROPS = Math.max(...Object.values(STRATA_LEVELS).flatMap(l=>l.tiles.map(t=>t.neighbors.length)));

function canDeduce(gate, target) {
  const danger=new Set(gate.faces.filter(t=>t!==target).map(t=>t.id));
  const marked=new Set(), known=new Set(gate.clues.map(t=>t.id));
  for(;;){
    const constraints=gate.clues.map(t=>({
      left:t.neighbors.filter(n=>gate.faces.some(face=>face.id===n)&&!marked.has(n)&&!known.has(n)),
      count:t.neighbors.filter(n=>danger.has(n)&&!marked.has(n)).length,
    })).filter(c=>c.left.length);
    let progress=false;
    function infer(left, count){
      if(!left.length)return;
      if(count===0)for(const id of left){if(!known.has(id)){known.add(id);progress=true;}}
      else if(count===left.length)for(const id of left){if(!marked.has(id)){marked.add(id);progress=true;}}
    }
    for(const c of constraints)infer(c.left,c.count);
    if(gate.compare&&!progress){
      for(const a of constraints)for(const b of constraints){
        if(a.left.length<b.left.length&&a.left.every(id=>b.left.includes(id)))infer(b.left.filter(id=>!a.left.includes(id)),b.count-a.count);
      }
    }
    if(!progress)return known.has(target.id);
  }
}

const choices = Object.fromEntries(Object.entries(STRATA_LEVELS).map(([level,layout])=>[level,
  layout.gates.map(g=>{
    const possible=g.faces.filter(face=>canDeduce(g,face));
    if(!possible.length)throw Error('No deducible gallery opening');
    return possible;
  }),
]));

const variantCount = Object.fromEntries(Object.entries(choices).map(([level,gates])=>
  [level,gates.reduce((count,options)=>count*options.length,1)]));

export function chooseBoard(seed, previous=-1, level='hard') {
  if(level==='story'||seed===null)return 0;
  const count=level==='easy'?FIELD_BOARD_COUNT:Math.min(level==='hard'?64:24,variantCount[level]);
  const exclude=previous>=0&&previous<count;
  const mixed=(Math.imul(seed>>>0,1664525)+1013904223)>>>0;
  const n=Math.floor(mixed/4294967296*(count-Number(exclude)));
  return exclude&&n>=previous?n+1:n;
}

export function boardState(board,level='hard') {
  const layout=STRATA_LEVELS[level], danger=new Set(), open=new Set();
  if(layout.excavation){
    const {faces,probes}=layout.excavation;
    const field=excavationBoard(board);
    for(const id of field.hazards)danger.add(faces[id].id);
    for(const id of field.probes)open.add(probes[id].id);
  }
  let seed=(2654435761+layout.goal)>>>0;
  // Choose a distinct combination of openings for each board. Multiplying by
  // a prime spreads successive boards across the later choices as well.
  let combination=board*104729%variantCount[level];
  for(const [index,gate] of layout.gates.entries()){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const options=choices[level][index];
    const first=Math.floor(seed/4294967296*options.length);
    const safe=options[(first+combination%options.length)%options.length];
    combination=Math.floor(combination/options.length);
    for(const tile of gate.faces)if(tile!==safe)danger.add(tile.id);
    for(const clue of gate.clues)open.add(clue.id);
  }
  return {danger,open};
}

export function certifyBoard(danger, alreadyOpen, level='hard') {
  const layout=STRATA_LEVELS[level],open=new Set(alreadyOpen);
  const steps=[];
  for(const gate of layout.gates){
    const safe=gate.faces.filter(t=>!danger.has(t.id));
    if(safe.length!==1||!canDeduce(gate,safe[0]))return {complete:false,steps};
    if(!open.has(safe[0].id))steps.push(safe[0].id);
  }
  if(layout.excavation){
    const {faces,probes}=layout.excavation;
    const proof=certifyExcavation(danger,open,faces,probes);
    return {complete:proof.complete,steps:[...steps,...proof.cuts.map(id=>faces[id].id)],firstChoices:proof.firstChoices};
  }
  return {complete:true,steps};
}


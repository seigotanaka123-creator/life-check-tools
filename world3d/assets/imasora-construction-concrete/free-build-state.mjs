import {VEHICLE_MAX_Y} from '../imasora-construction-vehicle-elevation.mjs?v=120ov';
import {FIELD,withinQuarry} from '../imasora-construction-shared-field.mjs?v=120ey';
import {groundTile,groundHeight,groundLayout,assignGroundLayout} from './ground-grid.mjs?v=120hb';
export {groundTile,groundHeight} from './ground-grid.mjs?v=120hb';
import {levelDesign,assignDesignLevels,freePourLimit} from './design-levels.mjs?v=120hb';
import{validateDecorAction,applyDecorPaint}from'../imasora-construction-decor-paint.mjs?v=120hd';
import {validateBuildingPaintAction,applyBuildingPaint} from '../imasora-construction-building-paint.mjs?v=120pv';
import {HIGH_CAST_SPECS,validateHighCastingAction,applyHighCasting,highCastingStock,highCastingBoards} from './high-casting-state.mjs?v=120hc';
import {parkedConcreteVehicles,concreteReturnBay} from './free-parking.mjs?v=120ey';
import {retainFieldVehicles} from './free-shared-origin.mjs?v=120eh';
import {VEHICLE_CONTACT,foundationVehicleSweepBlocked} from './free-vehicle-shape.mjs?v=121u0-vehicle-storeys';
import {lastProjectOperation} from './project-history.mjs';
import {constructionBase,preparedFrameBuild,supportedWorkMatches} from './free-supported-build.mjs?v=120pv';
import {foundationBoardCount} from './free-foundation-state.mjs?v=120pv';
import {createMixer,availableMixCells,ingredientAmount,startMix,advanceMix,cancelMix} from './mixing.mjs';
import {freeWorkMask,freePlacedFill,freeWorkCells} from './free-work-parts.mjs?v=120hb';
import {rotateFreeWork} from './free-work-rotation.mjs?v=120hb';
import {supportedWorkMoveProblem} from './free-supported-work-move.mjs?v=120pv';
import {freeWorkMoveProblem} from './free-work-move.mjs?v=120pv';
import {freeWorkPartsProblem} from './free-work-placement.mjs?v=120pv';
import {validPaintColor} from './paint-colors.mjs?v=120ds';
import {FOUNDATION_ACTIONS,validateFoundationDesign,applyFoundation} from './free-foundation-state.mjs?v=120pv';
import {FREE_STEP_ACTIONS} from './free-step-undo.mjs?v=120hb';
import {PAINT_REMOVE_COLOR,paintResultColor} from './free-paint-removal.mjs?v=120dm';

// One quarter-cup is exactly 128 world volume units. No particles own stock.
export const FREE_GRID=4,FREE_TILE=16,FREE_QUARTER_VOLUME=128;
const fail=message=>{throw Error(message);};
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
export const freeCell=(i,w)=>{const t=groundTile(i,w);return{x:t.x,z:t.z};};
export function newFreeBuild(){return{location:null,mask:0,height:2,fill:Array(16).fill(0),stage:'design',elapsedMs:0,bucket:0,wet:0,hose:0,mixer:createMixer(),truck:{x:76,z:64,heading:Math.PI,legs:false},pump:{x:-76,z:48,heading:0,legs:false},aboard:null,connected:false,completed:[],paintUndo:null};}
const specs={DECOR_PAINT:['buildingId','plan','target','item','pixels','color','tool'],BUILDING_PAINT:['buildingId','plan','level','part','face','pixels','color','tool'],...HIGH_CAST_SPECS,PARK_VEHICLES:['corner'],RETURN_PARKING:['vehicle'],PLACE:['x','z'],DESIGN:['mask','height'],DESIGN_LEVELS:['levels'],DESIGN_SIZED:['levels','layout'],FRAME:[],FRAME_RAISED:['height'],UNFRAME:[],FOUNDATION_BUILD:['mask','deckY','bottoms'],FOUNDATION_REMOVE:[],SUPPLY:['cells'],MIX_START:['cells'],MIX_TICK:['elapsedMs'],MIX_CANCEL:[],BUCKET_LOAD:[],BUCKET_RETURN:[],POUR:['source','cell'],RECOVER:[],FINISH:[],CURE:[],CURE_TICK:['elapsedMs'],DEMOLD:[],NEXT:['x','z'],CHANGE_EMPTY_SITE:['x','z'],BOARD:['vehicle'],LEAVE:[],MOVE:['vehicle','x','z','heading'],LEGS:['deployed'],CONNECT:['connected'],PRIME:[],DRAIN:[],PAINT:['work','cell','face','pixels','color','tool'],UNDO_PAINT:[],SET_WORK_PARTS:['work','mask'],MOVE_WORK:['work','x','z'],TRANSFORM_WORK:['work','x','z','quarterTurns'],TRANSFORM_SUPPORTED_WORK:['work','x','z','quarterTurns']};
export function canonicalFreeAction(raw){
 const name=raw.type?.slice(5),keys=name==='UNDO_STEP'?['stepId']:specs[name];if(!keys)fail('UNKNOWN_FREE_ACTION');
 const optional=name==='MOVE'?['groundY']:FREE_STEP_ACTIONS.has(raw.type)?['recordStep',...(name==='BUILDING_PAINT'?['retire','interior']:[]),...(['FOUNDATION_BUILD','FRAME_RAISED'].includes(name)?['levels']:[]),...(name==='FRAME_RAISED'?['partial']:[]),...(['FOUNDATION_BUILD','FRAME_RAISED'].includes(name)?['layout']:[])]:name==='UNDO_STEP'?['multiStep']:['NEXT','CHANGE_EMPTY_SITE'].includes(name)?['retainVehicles']:[];
 if(Object.keys(raw).some(k=>!['type','operationId',...keys,...optional].includes(k))||keys.some(k=>!Object.hasOwn(raw,k)))fail('INVALID_FREE_FIELDS');
 const a={type:raw.type,operationId:raw.operationId};for(const k of keys)a[k]=structuredClone(raw[k]);
 if(Object.hasOwn(raw,'groundY')){if(!Number.isFinite(raw.groundY)||raw.groundY< -64||raw.groundY>VEHICLE_MAX_Y)fail('車の高さを確認できません。');a.groundY=raw.groundY;}
 if(Object.hasOwn(raw,'partial')){if(name!=='FRAME_RAISED'||raw.partial!==true||!Object.hasOwn(raw,'levels'))fail('土台の中につくる形をえらぼう。');a.partial=true;}
 if(Object.hasOwn(raw,'levels')&&['FOUNDATION_BUILD','FRAME_RAISED'].includes(name)){const d=levelDesign(raw.levels);if(name==='FOUNDATION_BUILD'&&d.mask!==a.mask||name==='FRAME_RAISED'&&d.height!==a.height)fail('土台の形と、マスごとの高さをたしかめてね。');a.levels=d.levels;}
 if(name==='DESIGN_SIZED'){a.levels=levelDesign(a.levels).levels;a.layout=groundLayout(levelDesign(a.levels).mask,a.layout);}
 if(Object.hasOwn(raw,'layout')&&name!=='DESIGN_SIZED'){if(!a.levels||name==='FRAME_RAISED'&&a.partial!==true)fail('細かい形と高さをえらぼう。');a.layout=groundLayout(levelDesign(a.levels).mask,raw.layout);}
 if(Object.hasOwn(raw,'interior'))a.interior=structuredClone(raw.interior);
 if(Object.hasOwn(raw,'retire'))a.retire=structuredClone(raw.retire);
 if(Object.hasOwn(raw,'retainVehicles')){if(raw.retainVehicles!==true)fail('INVALID_FREE_FIELDS');a.retainVehicles=true;}
 if(Object.hasOwn(raw,'recordStep')){if(![true,'ten'].includes(raw.recordStep))fail('INVALID_FREE_FIELDS');a.recordStep=raw.recordStep;}
 if(Object.hasOwn(raw,'multiStep')){if(raw.multiStep!==true)fail('INVALID_FREE_FIELDS');a.multiStep=true;}
 if(name==='UNDO_STEP'&&(typeof a.stepId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(a.stepId)||['__proto__','constructor','prototype'].includes(a.stepId)))fail('INVALID_FREE_STEP_ID');
 for(const k of ['x','z'])if(keys.includes(k)){
  const limit=name==='MOVE'?(k==='x'?FIELD.maxX+2400:5200):2400;
  if(!int(a[k],-limit,limit))fail('施工場所はマップの内側を選んでください。');
 }
 if(keys.includes('mask')&&!int(a.mask,name==='SET_WORK_PARTS'?0:1,65535))fail('型枠を1マス以上選んでください。');
 if(keys.includes('height')&&![2,4,8].includes(a.height))fail('INVALID_FORM_HEIGHT');
 if(keys.includes('cells')&&!int(a.cells,1,8))fail('一度に扱う量は1〜8杯です。');
 if(keys.includes('elapsedMs')&&!int(a.elapsedMs,1,30000))fail('INVALID_FREE_CLOCK');
 if(keys.includes('cell')&&!int(a.cell,0,15))fail('INVALID_FREE_CELL');
 if(keys.includes('vehicle')&&!['truck','pump'].includes(a.vehicle))fail('INVALID_CONCRETE_VEHICLE');
 if(keys.includes('heading')&&(!Number.isFinite(a.heading)||Math.abs(a.heading)>Math.PI*2))fail('INVALID_VEHICLE_HEADING');
 if(keys.includes('deployed')&&typeof a.deployed!=='boolean'||keys.includes('connected')&&typeof a.connected!=='boolean')fail('INVALID_SWITCH');
 if(keys.includes('source')&&!['bucket','truck','pump'].includes(a.source))fail('INVALID_POUR_SOURCE');
 if(keys.includes('work')&&!int(a.work,0,15))fail('INVALID_FREE_WORK');
 if(name==='PARK_VEHICLES'&&!['north-west','north-east','south-west','south-east'].includes(a.corner))fail('駐車場の場所を確認できません。');
 if(name==='DESIGN_LEVELS')a.levels=levelDesign(a.levels).levels;
 if(name==='DECOR_PAINT')validateDecorAction(a);if(name==='BUILDING_PAINT')validateBuildingPaintAction(a);
 if(name==='PAINT'){
  if(!int(a.work,0,15)||!['top','north','south','east','west'].includes(a.face)||!['roller','brush'].includes(a.tool)||typeof a.color!=='string'||!(validPaintColor(a.color)||a.color===PAINT_REMOVE_COLOR&&a.tool==='brush')||!Array.isArray(a.pixels)||!a.pixels.length||a.pixels.length>16||new Set(a.pixels).size!==a.pixels.length||a.pixels.some(n=>!int(n,0,15)))fail('INVALID_PAINT_GESTURE');
  a.pixels.sort((x,y)=>x-y);
 }
 if(name==='TRANSFORM_WORK'&&!int(a.quarterTurns,1,3))fail('回転は90度ずつ指定してください。');
 if(name==='TRANSFORM_SUPPORTED_WORK'&&!int(a.quarterTurns,0,3))fail('回転は90度ずつ指定してください。');
 if(name==='FOUNDATION_BUILD')validateFoundationDesign(a);
 if(name.startsWith('HIGH_'))validateHighCastingAction(a);
 return a;
}
export function freeStock(f){return highCastingStock(f)+availableMixCells(f.mixer)+(f.mixer.pending?.cells??0)+(f.wet+f.hose+f.bucket+f.fill.reduce((a,b)=>a+b,0)+f.completed.reduce((n,w)=>n+w.fill.reduce((a,b)=>a+b,0),0))/4;}
export function freeFormVolume(f){return f.fill.reduce((a,b)=>a+b,0)*128;}
export function freeFrameBoards(mask,w=null){
 return freeFramePanels(mask,w).length;
}
export function freeFramePanels(mask,w=null){
 const edges=new Set();for(let i=0;i<16;i++)if(mask&(1<<i)){const x=i%4,z=Math.floor(i/4);for(const e of [`v:${x}:${z}`,`v:${x+1}:${z}`,`h:${x}:${z}`,`h:${x}:${z+1}`])edges.add(e);}
 if(w?.layout){const l=w.layout,x0=l.x-l.columns.reduce((a,b)=>a+b,0)/2,z0=l.z-l.rows.reduce((a,b)=>a+b,0)/2;return [...edges].map(id=>{const [axis,a,b]=id.split(':'),x=Number(a),z=Number(b);return{id,x:x0+l.columns.slice(0,x).reduce((a,b)=>a+b,0)+(axis==='h'?l.columns[x]/2:0),z:z0+l.rows.slice(0,z).reduce((a,b)=>a+b,0)+(axis==='v'?l.rows[z]/2:0),width:axis==='h'?l.columns[x]:.35,depth:axis==='v'?l.rows[z]:.35};});}
 return [...edges].map(id=>{const [axis,a,b]=id.split(':'),x=Number(a),z=Number(b);return{id,x:-32+x*16+(axis==='h'?8:0),z:-32+z*16+(axis==='v'?8:0),width:axis==='h'?16:.35,depth:axis==='v'?16:.35};});
}
export function freeTruckLoad(f){return availableMixCells(f.mixer)+(f.mixer.pending?.cells??0)+f.wet/4;}
export function freeLocationProblem(p,position){
 if(Math.abs(position.x)>2350||Math.abs(position.z)>1450)return '施工区画がマップ外になります。';
 if(Math.abs(position.x-p.location.x)<280&&Math.abs(position.z-p.location.z)<280)return '既存の工房から離れた場所を選んでください。';
 const works=[...(p.completedFloors??[]),...(p.freeBuild?.completed??[]).filter(w=>freeWorkMask(w))];
 if(works.some(w=>Math.abs(w.x-position.x)<180&&Math.abs(w.z-position.z)<180))return '完成した作品と作業通路が重なります。';
 return '';
}
export function emptySiteProblem(p){
 const f=p.freeBuild;
 return !f?.location||f.stage!=='design'||p.foundation||f.fill.some(Boolean)||f.aboard||f.connected||f.hose||f.bucket||f.mixer.pending||f.truck.legs||f.pump.legs?'型枠・土台・作業中の道具を片付け、車を降りてから施工場所を選び直してください。':'';
}
export function freeTarget(f,cell){const c=freeCell(cell,f);return{x:f.location.x+c.x,z:f.location.z+c.z,y:constructionBase(f)+groundHeight(f,cell)};}
export function freePourProblem(f,source,cell){
 if(!['framed','wet'].includes(f.stage)||!(f.mask&(1<<cell)))return '打設中の型枠のマスを選んでください。';
 if(f.fill[cell]>=freePourLimit(f,cell))return 'このマスは満杯です。';
 if(source==='bucket')return f.aboard?'車を降りてください。':f.bucket<1?'バケツへ生コンを汲んでください。':'';
 if(f.aboard!==source)return '使う車両へ乗ってください。';
 const target=freeCell(cell,f),v=f[source],reach=source==='truck'?72:132;
 const distance=Math.hypot(target.x-v.x,target.z-v.z);
 if(distance>reach)return source==='truck'?'注ぎ口が届く位置まで近づいてください。':'ホースの届く範囲を選んでください。';
 if(source==='truck')return f.height>2?'高い型枠はポンプを使ってください。':f.connected?'接続を外してから直接打設してください。':f.wet<1?'ミキサー車の生コンがありません。':'';
 return !f.pump.legs?'支持脚を展開してください。':!f.connected?'ミキサー車を接続してください。':f.hose<1?'ホースへ生コンを送ってください。':'';
}
export function freeVehicleProblem(f,name,x,z,endY=f[name].groundY){
 const v=f[name],other=f[name==='truck'?'pump':'truck'];
 if(v.legs||f.connected||f.hose)return 'ホースを空にし、接続と支持脚を収納してから走行してください。';
 if(!f.location||Math.abs(f.location.x+x)>FIELD.maxX-100||Math.abs(f.location.z+z)>FIELD.maxZ-100)return '工事現場の端です。';
 // Legacy moves without a measured height keep the same horizontal guard.
 // Require clearance throughout the move even when both ends are saved.
 const y=v.groundY,otherY=other.groundY,clearance=VEHICLE_CONTACT.storeyClearance;
 const differentStoreys=!other.legs&&[y,endY,otherY].every(Number.isFinite)&&
  (Math.min(y,endY)>=otherY+clearance||Math.max(y,endY)<=otherY-clearance);
 const nearOther=(x,z)=>!differentStoreys&&Math.hypot(x-other.x,z-other.z)<96;
 if(nearOther(x,z))return 'もう1台に近すぎます。';
 // Swept chassis disks, not only the destination: no tunnelling through a form.
 const length=Math.hypot(x-v.x,z-v.z),n=Math.ceil(length/2);
 if(length>16.001)return '1回の走行距離が長すぎます。';
 for(let s=1;s<=Math.max(1,n);s++){
  const t=s/Math.max(1,n),px=v.x+(x-v.x)*t,pz=v.z+(z-v.z)*t;
  if(nearOther(px,pz))return 'もう1台に近すぎます。';
  if(!['design','complete'].includes(f.stage))for(let i=0;i<16;i++)if(f.mask&(1<<i)){
   const c=groundTile(i,f),distance=(x,z)=>Math.hypot(Math.max(0,Math.abs(x-c.x)-c.w/2),Math.max(0,Math.abs(z-c.z)-c.d/2)),d=distance(px,pz);
   if(d<48){
    // A form can be assembled beside an already parked, non-touching chassis.
    // Let it retreat out of this conservative disk only while every sampled
    // clearance strictly grows. The oriented chassis sweep still validates
    // the actual body/wheels and its rotation before a move can be saved.
    const from=distance(v.x,v.z),prior=distance(v.x+(x-v.x)*(s-1)/Math.max(1,n),v.z+(z-v.z)*(s-1)/Math.max(1,n));
    if(from>=48||d<=prior+1e-7)return '型枠・作品の手前で止まりました。';
   }
  }
 }
 return '';
}
export function freePaintCost(work,cell,face,pixels,color){
 if(!freePlacedFill(work,cell))fail('塗るコンクリートがありません。');
 const neighbor={north:cell>=4?cell-4:-1,south:cell<12?cell+4:-1,west:cell%4?cell-1:-1,east:cell%4<3?cell+1:-1}[face];
 if(neighbor>=0&&groundHeight(work,neighbor,freePlacedFill(work,neighbor))>=groundHeight(work,cell))fail('隣のコンクリートに隠れている面は塗れません。');
 const prior=work.paint[`${cell}:${face}`]??Array(16).fill(null),changed=pixels.filter(i=>prior[i]!==paintResultColor(color));
 // Each face is divided into 4 x 4 brush patches; credits measure area / 64.
 const cost=color===PAINT_REMOVE_COLOR?0:changed.length*(face==='top'?groundTile(cell,work).w*groundTile(cell,work).d/1024:groundHeight(work,cell)*(face==='north'||face==='south'?groundTile(cell,work).w:groundTile(cell,work).d)/1024);
 return{prior,changed,cost};
}
export function applyFreeAction(p,a,ledger){
 if(a.type==='FREE_UNDO_STEP')fail('FREE_STEP_PROJECT_REQUIRED');
 const f=p.freeBuild;if(!f)fail('FREE_BUILD_SCHEMA_REQUIRED');const name=a.type.slice(5);
 if(FOUNDATION_ACTIONS.has(a.type)){if(a.type==='FREE_FOUNDATION_BUILD'&&f.pourTargets&&!Object.hasOwn(a,'levels'))fail('マスごとの高さは平らな地面でつくろう。土台を使う時は、全マスを同じ高さにしてね。');applyFoundation(p,a,ledger);return true;}
 // The foundation fixes the datum and footprint until the whole work is stored.
 if(p.foundation&&['DESIGN','DESIGN_LEVELS','DESIGN_SIZED'].includes(name))fail('設置済みの土台の形を使います。設計を変える場合は土台を回収してください。');
 if(p.foundation&&['NEXT','MOVE_WORK','TRANSFORM_WORK'].includes(name))fail('土台と型枠・作品の重なりを避けてください。先に土台を片付けられます。');
 if(p.foundation&&name==='MOVE'){const v=f[a.vehicle];if(Math.hypot(a.x-v.x,a.z-v.z)>16.001)fail('1回の走行距離が長すぎます。');if(foundationVehicleSweepBlocked(p.foundation,f.location,v,{...v,x:a.x,z:a.z,heading:a.heading}))fail('土台の手前で止まりました。');}
 if(applyHighCasting(p,a,ledger,(p.site.formworkPanelsInUse??0)+(p.foundation?foundationBoardCount(p.foundation):0)+(!['design','complete'].includes(f.stage)?freeFrameBoards(f.mask,f):0)))return true;
 if(f.highCastings?.some(c=>c.pending)&&!['BOARD','LEAVE'].includes(name))fail('上の階へ送っているよ。送液を止めてから別の作業をしよう。');
 if(f.highPipe&&['MOVE','LEGS','CONNECT','NEXT','CHANGE_EMPTY_SITE','PLACE'].includes(name))fail('上階ホースを外してから車や支持脚を動かそう。');
 if(name==='DECOR_PAINT'){if(f.aboard||f.highPipe)fail('車を降り、上階ホースを外してからぬろう。');applyDecorPaint(p,a,ledger);return true;}
 if(name==='BUILDING_PAINT'){if(f.aboard||f.highPipe)fail('車を降り、上階ホースを外してからぬろう。');applyBuildingPaint(p,a,ledger);return true;}
 const stage=(...s)=>{if(!s.includes(f.stage))fail('この工程では操作できません。');};
 if(name==='PLACE'){if(f.location)fail('施工区画は設置済みです。');const problem=freeLocationProblem(p,a);if(problem)fail(problem);f.location={x:a.x,z:a.z};}
 else{
  if(!f.location)fail('先に施工場所を決めてください。');
  if(name==='PARK_VEHICLES'){Object.assign(f,parkedConcreteVehicles(f,a.corner));f.parkingCorner=a.corner;}
  else if(name==='RETURN_PARKING'){f[a.vehicle]=concreteReturnBay(f,a.vehicle);}
  else if(name==='DESIGN'){stage('design');f.mask=a.mask;f.height=a.height;delete f.pourTargets;delete f.layout;}
  else if(name==='DESIGN_SIZED'){stage('design');assignGroundLayout(f,a.levels,a.layout);}
  else if(name==='DESIGN_LEVELS'){stage('design');delete f.layout;const d=levelDesign(a.levels);f.mask=d.mask;f.height=d.height;if(d.levels.some(h=>h&&h!==d.height))f.pourTargets=d.levels.map(h=>h*2);else delete f.pourTargets;}
  else if(name==='FRAME'||name==='FRAME_RAISED'){if(name==='FRAME_RAISED'&&Object.hasOwn(a,'levels'))stage('design','complete');else stage('design');if(name==='FRAME_RAISED'&&!p.foundation)fail('高所施工には仮設土台が必要です。');if(p.foundation){if(p.schemaVersion<11)fail('SUPPORTED_BUILD_SCHEMA_REQUIRED');const prepared=preparedFrameBuild(p,a);f.mask=prepared.mask;f.baseY=prepared.baseY;if(name==='FRAME_RAISED')f.height=prepared.height;if(prepared.layout){f.layout=structuredClone(prepared.layout);f.pourTargets=[...prepared.pourTargets];}else{delete f.layout;if(Object.hasOwn(a,'levels'))assignDesignLevels(f,a.levels);}}if(!f.mask)fail('先に形を選んでください。');const loan=p.schemaVersion>=11?(p.site.formworkPanelsInUse??0)+(p.foundation?foundationBoardCount(p.foundation):0):0;if(freeFrameBoards(f.mask,f)+loan+highCastingBoards(f)>(ledger.quantities?.auxiliaryUnits?.formwork??0))fail('土台と型枠に使う板が不足しています。形を小さくするか、板を受け取ってください。');f.stage='framed';}
  else if(name==='UNFRAME'){stage('framed');if(p.schemaVersion<11||constructionBase(f)&&!p.foundation||f.fill.some(Boolean)||f.aboard||f.connected||f.hose)fail('生コンが空の型枠だけ回収できます。配管を外し、車を降りてください。');f.stage='design';f.baseY=0;}
  else if(name==='SUPPLY'){
   if(availableMixCells(p.mixer)<a.cells)fail('工房の原料が不足しています。');
   if(freeTruckLoad(f)+a.cells>8)fail('ミキサー車の容量は8杯です。');
   const q=ingredientAmount(a.cells);for(const k of Object.keys(q)){p.mixer.ingredients[k]-=q[k];f.mixer.ingredients[k]+=q[k];}f.mixer.receivedCells+=a.cells;
  }else if(name==='MIX_START'){if(f.aboard!=='truck')fail('ミキサー車へ乗ってください。');startMix(f.mixer,a.cells,a.operationId);}
  else if(name==='MIX_TICK'){if(!f.mixer.pending)fail('混練中ではありません。');f.wet+=advanceMix(f.mixer,f.mixer.pending.id,a.elapsedMs)*4;}
  else if(name==='MIX_CANCEL'){if(!f.mixer.pending)fail('混練中ではありません。');cancelMix(f.mixer,f.mixer.pending.id);}
  else if(name==='BUCKET_LOAD'){if(f.aboard||f.bucket)fail('車を降り、空のバケツを用意してください。');if(f.wet<4)fail('生コンが1杯分ありません。');f.wet-=4;f.bucket=4;}
  else if(name==='BUCKET_RETURN'){if(!f.bucket)fail('バケツは空です。');if(freeTruckLoad(f)+f.bucket/4>8)fail('車のタンクが満杯です。');f.wet+=f.bucket;f.bucket=0;}
  else if(name==='POUR'){const problem=freePourProblem(f,a.source,a.cell);if(problem)fail(problem);f[a.source==='bucket'?'bucket':a.source==='truck'?'wet':'hose']--;f.fill[a.cell]++;f.stage='wet';}
  else if(name==='RECOVER'){stage('framed','wet','finished');const q=f.fill.reduce((n,v)=>n+v,0);if(freeTruckLoad(f)+q/4>8)fail('回収先のタンクに空きがありません。');f.wet+=q;f.fill.fill(0);f.stage='framed';}
  else if(name==='FINISH'){stage('wet');if(!f.fill.some(Boolean))fail('生コンを流してください。');f.stage='finished';}
  else if(name==='CURE'){stage('finished');f.stage='curing';f.elapsedMs=0;}
  else if(name==='CURE_TICK'){stage('curing');if(a.elapsedMs>30000-f.elapsedMs)fail('INVALID_FREE_CLOCK');f.elapsedMs+=a.elapsedMs;if(f.elapsedMs===30000)f.stage='cured';}
  else if(name==='DEMOLD'){
   stage('cured');if(f.completed.length>=16)fail('自由施工の作品は16個までです。');
   f.completed.push({...f.location,mask:f.mask,height:f.height,fill:[...f.fill],paint:{},...(f.layout?{layout:structuredClone(f.layout)}:{}),...(constructionBase(f)?{baseY:f.baseY}:{})});f.fill.fill(0);f.stage='complete';if(p.schemaVersion>=11)f.baseY=0;
  }else if(name==='CHANGE_EMPTY_SITE'){
   const issue=emptySiteProblem(p)||freeLocationProblem(p,a);if(issue)fail(issue);
   if(a.x===f.location.x&&a.z===f.location.z)fail('施工場所は変わっていません。');
   if(a.retainVehicles||f.parkingCorner)Object.assign(f,retainFieldVehicles(f,a));f.location={x:a.x,z:a.z};
  }else if(name==='NEXT'){
   stage('complete');const problem=freeLocationProblem(p,a);if(problem)fail(problem);
   if((a.retainVehicles||f.parkingCorner)&&(f.aboard||f.connected||f.hose||f.bucket||f.mixer.pending||f.truck.legs||f.pump.legs))fail('車を降り、ホース・支持脚・手元の道具を片付けてから、つくる場所を変えよう。');
   const parked=(a.retainVehicles||f.parkingCorner)?retainFieldVehicles(f,a):{truck:{x:76,z:64,heading:Math.PI,legs:false},pump:{x:-76,z:48,heading:0,legs:false}};
   f.location={x:a.x,z:a.z};f.mask=0;f.height=2;delete f.layout;delete f.pourTargets;f.stage='design';if(p.schemaVersion>=11)f.baseY=0;f.elapsedMs=0;Object.assign(f,parked);f.connected=false;f.aboard=null;
   if(f.hose)fail('移設前にホースの残りを回収してください。');
  }else if(name==='BOARD'){if(f.aboard)fail('先に降車してください。');f.aboard=a.vehicle;}
  else if(name==='LEAVE'){if(!f.aboard)fail('すでに降車しています。');f.aboard=null;}
  else if(name==='MOVE'){if(f.aboard!==a.vehicle)fail('操作する車両へ乗ってください。');const problem=freeVehicleProblem(f,a.vehicle,a.x,a.z,a.groundY);if(problem)fail(problem);if(f[a.vehicle].groundY!==undefined&&a.groundY===undefined)fail('車が走る高さをたしかめよう。');if(a.groundY!==undefined&&f[a.vehicle].groundY!==undefined&&!(a.groundY<=f[a.vehicle].groundY&&withinQuarry(f.parkingCorner,f.location.x+a.x,f.location.z+a.z))&&Math.abs(a.groundY-f[a.vehicle].groundY)>2.1+Math.hypot(a.x-f[a.vehicle].x,a.z-f[a.vehicle].z)*Math.tan(8*Math.PI/180))fail('車は坂を通って上の階へ進もう。');Object.assign(f[a.vehicle],{x:a.x,z:a.z,heading:a.heading,...(a.groundY===undefined?{}:{groundY:a.groundY})});}
  else if(name==='LEGS'){if(f.aboard!=='pump')fail('ポンプ車へ乗ってください。');if(!a.deployed&&(f.hose||f.connected))fail('ホースを空にして接続を外してください。');if(a.deployed&&Math.abs(f.pump.x)<68&&Math.abs(f.pump.z)<68)fail('型枠から離れて支持脚を展開してください。');f.pump.legs=a.deployed;}
  else if(name==='CONNECT'){if(a.connected&&(!f.pump.legs||Math.hypot(f.pump.x-f.truck.x,f.pump.z-f.truck.z)>110))fail('支持脚を出し、ミキサー車を110以内に停めてください。');if(!a.connected&&f.hose)fail('先にホースの残りを回収してください。');f.connected=a.connected;}
  else if(name==='PRIME'){if(!f.connected||!f.pump.legs||f.hose||!f.wet)fail('接続・支持脚・空のホース・生コンを確認してください。');f.wet--;f.hose=1;}
  else if(name==='DRAIN'){if(!f.hose)fail('ホースは空です。');if(freeTruckLoad(f)+f.hose/4>8)fail('回収先のタンクに空きがありません。');f.wet+=f.hose;f.hose=0;}
  else if(name==='SET_WORK_PARTS'){
   if(p.schemaVersion<7)fail('FREE_WORK_PARTS_SCHEMA_REQUIRED');const problem=freeWorkPartsProblem(p,a.work,a.mask);if(problem)fail(problem);const restored=a.mask&~freeWorkMask(f.completed[a.work]);f.completed[a.work].placedMask=a.mask;if(p.schemaVersion>=13&&f.stage==='design'&&restored&&constructionBase(f.completed[a.work]))f.stage='complete';
  }else if(name==='TRANSFORM_SUPPORTED_WORK'){if(p.schemaVersion<13)fail('SUPPORTED_WORK_MOVE_SCHEMA_REQUIRED');const issue=supportedWorkMoveProblem(p,a.work,a,a.quarterTurns);if(issue)fail(issue);f.completed[a.work]={...rotateFreeWork(f.completed[a.work],a.quarterTurns),x:a.x,z:a.z};}
  else if(name==='MOVE_WORK'){
   if(p.schemaVersion<8)fail('FREE_WORK_MOVE_SCHEMA_REQUIRED');const problem=freeWorkMoveProblem(p,a.work,a);if(problem)fail(problem);Object.assign(f.completed[a.work],{x:a.x,z:a.z});
  }else if(name==='TRANSFORM_WORK'){
   if(p.schemaVersion<9)fail('FREE_WORK_ROTATION_SCHEMA_REQUIRED');const problem=freeWorkMoveProblem(p,a.work,a,a.quarterTurns);if(problem)fail(problem);f.completed[a.work]={...rotateFreeWork(f.completed[a.work],a.quarterTurns),x:a.x,z:a.z};
  }else if(name==='PAINT'){
   if(f.aboard)fail('塗装は車を降りて行います。');const w=f.completed[a.work];if(constructionBase(w)&&(p.schemaVersion<12||!supportedWorkMatches(p,w,1<<a.cell)))fail('元の土台と塗装用足場を確認してください。');const {prior,changed,cost}=freePaintCost(w,a.cell,a.face,a.pixels,a.color);if(!changed.length)fail(a.color===PAINT_REMOVE_COLOR?'ここはもう、もとの色だよ。':'同じ色です。');
   if(cost>(ledger.quantities?.paintSurfaceCredits??0)-p.paintUsed)fail('ペンキが不足しています。');
   const key=`${a.cell}:${a.face}`;f.paintUndo={work:a.work,key,prior:[...prior],cost,operationId:a.operationId};w.paint[key]=[...prior];for(const i of changed)w.paint[key][i]=paintResultColor(a.color);p.paintUsed+=cost;
  }else if(name==='UNDO_PAINT'){
   const u=f.paintUndo;if(!u||lastProjectOperation(p)?.operationId!==u.operationId)fail('直前の塗装だけ取り消せます。');f.completed[u.work].paint[u.key]=u.prior;p.paintUsed-=u.cost;f.paintUndo=null;
  }
 }
 return true;
}
export function freeGeometry(p){
 const f=p.freeBuild;if(!f)return[];
 return f.completed.flatMap((w,wi)=>w.fill.flatMap((q,i)=>{if(!freePlacedFill(w,i))return[];const c=groundTile(i,w);return[{id:`construction-concrete-free-${wi}-${i}-floor`,buildingId:'construction-concrete',x:w.x+c.x,z:w.z+c.z,height:constructionBase(w)+groundHeight(w,i),underside:constructionBase(w),rotation:0,halfX:c.w/2,halfZ:c.d/2,localHalfX:c.w/2,localHalfZ:c.d/2,size:[c.w,c.d],freeWork:wi,freeCell:i,paintPatches:w.paint}];}));
}

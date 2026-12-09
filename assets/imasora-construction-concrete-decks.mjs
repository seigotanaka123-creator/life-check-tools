import {transportGroundHeightReader} from './imasora-construction-transport-site.mjs?v=121t3-reservation-index';
import {worldSoilFloors} from './imasora-construction-world-soil.js?v=120pv';
import {inspectBuildingGround} from './imasora-construction-building-ground.mjs';
import {isCapturedConstructionJson} from './imasora-construction-json-capture.mjs';
import {floorMask,floorPanels} from './imasora-construction-concrete/floor-parts.mjs?v=120hb';
import {freeWorkCells,freeWorkMask} from './imasora-construction-concrete/free-work-parts.mjs?v=120hb';
import {assertFoundationSupport,supportedWorkMatches} from './imasora-construction-concrete/free-supported-build.mjs?v=120pv';
import {highProjects,highWorldPoint} from './imasora-construction-high-world.mjs?v=121rh';
import {highFloorPieces} from './imasora-construction-high-shape.mjs?v=120gn';
import {upperPieceBoxes} from './imasora-construction-upper-collection.mjs?v=120pv';

// Only cured, placed work is bearing material. Unmixed stock, wet work and
// stored pieces do not create an invisible floor or a strength bonus.
const cache=new WeakMap();
const isCuredUpperWork=work=>work.stage==='complete'&&!work.stored;
export function hasPlacedConcrete(profile){
 return !!(profile?.completedFloors?.some(floorMask)||
           profile?.freeBuild?.completed?.some(work=>!work.stored&&freeWorkMask(work))||
           profile?.freeBuild?.highCastings?.some(isCuredUpperWork));
}

// The earlier upstairs castings use the real building floor as their base.
// A form, a removed casting or an overhang cannot create a new bearing surface.
function supportedUpperCastDecks(world){
 const completed=world?.constructionProfileProject?.freeBuild?.highCastings?.filter(isCuredUpperWork);
 if(!completed?.length)return [];
 const collection=world.constructionHighBuild,projects=highProjects(collection);
 const decks=[];
 for(const work of completed){
  const anchor=work.anchor,record=projects.find(project=>project.id===anchor.buildingId)?.record;
  if(!record||record.work.levels<anchor.floor)continue;
  const base=record.site.y+anchor.floor*40,swap=record.site.turn%2!==0;
  const floors=highFloorPieces(record.work,anchor.floor).map(p=>({
   ...highWorldPoint(record.site,p),w:swap?p.d:p.w,d:swap?p.w:p.d
  }));
  const panels=upperPieceBoxes(collection,work).map(({x,y,z,w,h,d})=>({
   x,y,z,w:swap?d:w,h,d:swap?w:d,kind:'concrete'
  }));
  const covered=panel=>floors.reduce((area,floor)=>area+
   Math.max(0,Math.min(panel.x+panel.w/2,floor.x+floor.w/2)-Math.max(panel.x-panel.w/2,floor.x-floor.w/2))*
   Math.max(0,Math.min(panel.z+panel.d/2,floor.z+floor.d/2)-Math.max(panel.z-panel.d/2,floor.z-floor.d/2)),0);
  if(!panels.every(p=>Math.abs(covered(p)-p.w*p.d)<.001))continue;
  const byTop=new Map();
  for(const panel of panels){
   const top=base+panel.h;
   let deck=byTop.get(top);
   if(!deck){
    deck={id:'upper-concrete-'+work.id+'-'+top,label:'上階の固まったコンクリート',
     top,base,panels:[],site:null,material:'concrete',grounded:false,
     bearingDeckId:anchor.buildingId+':'+anchor.floor};
    byTop.set(top,deck);
   }
   deck.panels.push(panel);
  }
  decks.push(...byTop.values());
 }
 return decks;
}

export function curedConcreteDecks(world){
 const profile=world?.constructionProfileProject;
 const transport=world?.constructionTransport;
 const soil=world?.constructionSoil;
 const structure=profile?.freeBuild?.highCastings?.some(isCuredUpperWork)?world.constructionHighBuild:null;
 const trusted=profile&&isCapturedConstructionJson(profile)&&
  (!transport||isCapturedConstructionJson(transport))&&(!soil||isCapturedConstructionJson(soil))&&
  (!structure||isCapturedConstructionJson(structure));
 const old=trusted?cache.get(profile):null;
 if(old&&old.transport===transport&&old.soil===soil&&old.structure===structure)return old.decks;

 const floors=soil?worldSoilFloors(soil):[];
 const read=transport?transportGroundHeightReader(transport):()=>0;
 const heightAt=(x,z)=>{
  let y=read(x,z);
  for(const patch of floors){
   if(Math.abs(x-patch.x)<=patch.size[0]/2&&Math.abs(z-patch.z)<=patch.size[1]/2){
    y=Math.max(y??-Infinity,patch.height);
   }
  }
  return y;
 };
 let soundFoundation;
 function foundationSupports(work){
  if(!profile.foundation||!supportedWorkMatches(profile,work,freeWorkMask(work)))return false;
  if(soundFoundation===undefined){
   try{soundFoundation=assertFoundationSupport(profile,{heightAt,blockedAt:()=>false});}
   catch{soundFoundation=false;}
  }
  return soundFoundation;
 }
 const result=[];
 for(const [index,work] of (profile?.freeBuild?.completed??[]).entries()){
  if(work.stored)continue;
  const groups=new Map();
  for(const cell of freeWorkCells(work)){
   if(cell.height<=0)continue;
   const base=cell.baseY??0;
   const top=base+cell.height;
   const key=base+'/'+top;
   let deck=groups.get(key);
   if(!deck){
    deck={id:'concrete-'+index+'-'+key,label:'固まったコンクリート',top,base,panels:[],
     site:null,material:'concrete',foundationSupported:base>0&&foundationSupports(work)};
    groups.set(key,deck);
   }
   deck.panels.push({x:cell.x,y:base+cell.height/2,z:cell.z,w:cell.w??16,h:cell.height,d:cell.d??16,kind:'concrete'});
  }
  result.push(...groups.values());
 }
 for(const [index,floor] of (profile?.completedFloors??[]).entries()){
  const panels=floorPanels(floor).map(({x,z})=>({x,y:1,z,w:16,h:2,d:16,kind:'concrete'}));
  if(panels.length)result.push({id:'concrete-floor-'+index,label:'固まったコンクリート',
   top:2,base:0,panels,site:null,material:'concrete',foundationSupported:false});
 }
 for(const deck of result){
  deck.grounded=deck.panels.every(panel=>{
   const ground=inspectBuildingGround([panel.x,deck.base,panel.z],[panel.w,panel.h,panel.d],{heightAt});
   return ground.valid&&Math.abs(ground.y-deck.base)<.02;
  });
 }
 if(structure)result.push(...supportedUpperCastDecks(world));
 if(trusted)cache.set(profile,{transport,soil,structure,decks:result});
 return result;
}

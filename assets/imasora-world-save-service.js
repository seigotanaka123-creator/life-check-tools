import{assertCoastAccess,validateCoastAction,applyCoastEvent}from'./imasora-coast-forage.mjs?v=120ps';
import {coastRigAccess} from './imasora-coast-rig.mjs?v=120mx';
import {IndexedConstructionStore} from './imasora-construction-storage.js';
import {WORLD_LEDGER as L} from './imasora-world-live-ledger.js?v=121u0-vehicle-storeys';
import {EARTH_AUTHORITY_SCOPE,EARTH_LIVE_SCOPE} from './imasora-construction-earth-authority.js?v=120ov';
import {canonical} from './imasora-construction-state.js';
import {sameConstructionRecordValue} from './imasora-construction-record-equality.mjs';
import {commitEarthRestore,readEarthRestore,readEarthRestoreState,validateEarthRestoreBefore,validateEarthRestoreJournal,createEarthRestoreLedger} from './imasora-construction-earth-restore-store.js?v=120pv';
import {commitMapReset,readMapResetState,validateMapResetJournal,createMapResetLedger,validateMapResetBefore,mapBuildings,keptMapBuildings,removeOneMapBuilding,moveOneMapBuilding,mapResetKey} from './imasora-world-map-reset-store.js?v=120pv';
import {WorldDraftGuard} from './imasora-world-draft-guard.js';
import {commitVehicleRestore,readVehicleRestoreState,validateVehicleRestoreJournal} from './imasora-construction-vehicle-restore-store.js?v=120pv';
import {vehicleRestoreSpec,vehicleRestoreUndoCandidate,vehicleRestoreUndoMatches,validateVehicleRestoreBefore,createVehicleRestoreLedger} from './imasora-construction-vehicle-restore.js?v=121rh';
import {withWorkshopWriteLock,createEquipmentCraft,validateEquipmentCraft,equipmentCraftWasPaid} from './imasora-workshop-write-guard.js';
import {assertConstructionToolReceipt} from './imasora-construction-profile-site-controller.js?v=120pv';
import {FREE_CONTACT_ACTIONS,assertFreeReceipt} from './imasora-construction-concrete/free-contact.mjs?v=120pv';
import {FREE_VEHICLE_ACTIONS,assertVehicleReceipt} from './imasora-construction-concrete/free-vehicle-contact.mjs?v=120pv';
import {PIPE_ACTIONS,assertPipeReceipt} from './imasora-construction-concrete/free-boom-contact.mjs?v=120pv';
import {SUPPORTED_WORK_MOVE,assertSupportedWorkMoveReceipt} from './imasora-construction-concrete/free-supported-work-move.mjs?v=120pv';
import {FOUNDATION_ACTIONS} from './imasora-construction-concrete/free-foundation-state.mjs?v=120pv';
import {assertFoundationReceipt} from './imasora-construction-concrete/free-foundation-operation.mjs?v=120pv';
import {projectStarterToolkit,assertStarterTool,requiredStarterTool} from './imasora-construction-toolkit.mjs?v=120ho';
import {worldTransportTotals} from './imasora-construction-transport-authority.mjs?v=120pv';
import {prepareTransportRestorePlan,snapshotTransportRestoreRecord,sameTransportRestoreValue,validateTransportRestoreJournal} from './imasora-construction-transport-restore.mjs?v=120pv';
import {runTransportRecoveryTask} from './imasora-construction-recovery-client.mjs?v=120pv';
import {runWorldSaveTask,worldSaveCandidateNeedsWorker,isCheckedTransportRestorePoint} from './imasora-world-save-client.mjs?v=121u0-vehicle-storeys';
import {runSharedSaveTask} from './imasora-save-task-queue.mjs?v=121sp-intake-archive';
import {commitTransportRestore,readTransportRestoreState,rememberCheckedTransportRestore} from './imasora-construction-transport-restore-store.mjs?v=120pv';
import {assertWorldTransportWorkReceipt,assertWorldTransportWorkReceiptIdentity,isWorldTransportWorkSnapshot} from './imasora-construction-transport-work-flow.mjs?v=120pv';
const preparedTransportSaves=new WeakMap();
const concreteTravelPreviews=new WeakMap();
const transientSaveError=error=>['AbortError','UnknownError','InvalidStateError','WorldSaveTransientError'].includes(error?.name);
async function retryTransientSave(action){for(let n=0;;n++){try{return await action();}catch(error){if(n>=2||!transientSaveError(error))throw error;await new Promise(resolve=>setTimeout(resolve,25*(n+1)));}}}
import {captureConstructionJson,captureOwnedConstructionJson,isCapturedConstructionJson} from './imasora-construction-json-capture.mjs';
import {createTransportMigrationPlan,validateTransportMigrationJournal} from './imasora-construction-transport-migration.mjs?v=120pv';
import {commitTransportMigration,readTransportMigrationState} from './imasora-construction-transport-migration-store.mjs?v=120pv';

export const LIVE_WORLD_DB='imasora-world-authority-v1';
export const WORLD_SHOP_TEST_DB='imasora-world-shop-integration-development-v1';
export const LEGACY_WORLD_KEY='imasora-world-foundation-v3';
export const WORKSHOP_MATERIAL_KEY='imasora-ufo-workshop-materials-v1';
export const EXCAVATION_AUTHORITY_DB='imasora-world-excavation-authority-development-v1';
export const CONSTRUCTION_PROFILE_PROJECT_TEST_DB='imasora-construction-profile-project-development-v1';
// A worker reply is a fresh native clone. Capture its small string-only head
// before exposing it; no caller can mutate it during the commit acknowledgement.
// Other stores retain the original defensive deep-copy path.
const ownedWorldStoreRecords=new WeakSet();
function ownWorldStoreRecord(record){
  if(record&&Object.getPrototypeOf(record)===Object.prototype&&Reflect.ownKeys(record).length===3&&typeof record.current==='string'&&Number.isSafeInteger(record.generation)&&Array.isArray(record.backups)&&record.backups.length<=5&&record.backups.every(v=>typeof v==='string')){
    Object.freeze(record.backups);Object.freeze(record);ownedWorldStoreRecords.add(record);
  }
  return record;
}
export class ExcavationAuthorityStore extends IndexedConstructionStore{
  constructor(idb=globalThis.indexedDB){super(idb);this.name=EXCAVATION_AUTHORITY_DB;}
}
// Separate, explicit browser fixture for profile-funded C2 UI checks. This
// store is never the live world authority or the earlier C1/C2 trial database.
export class ConstructionProfileProjectPreviewStore extends IndexedConstructionStore{
  constructor(idb=globalThis.indexedDB){super(idb);this.name=CONSTRUCTION_PROFILE_PROJECT_TEST_DB;}
}
export function worldSaveMode(search,hostname){
  const p=new URLSearchParams(search),local=['127.0.0.1','localhost'].includes(hostname);
  if(p.get('constructionWaterPractice')==='1'||p.get('constructionSoilPractice')==='1'||p.get('constructionTimberPractice')==='1')return 'readonly';
  if(local&&p.get('worldShopPreview')==='1')return 'integration';
  if([...p.keys()].some(k=>/Test|Preview/.test(k)))return 'readonly';
  return 'live';
}
export class WorldAuthorityStore extends IndexedConstructionStore{
  constructor(mode,idb=globalThis.indexedDB){super(idb);if(!['live','integration'].includes(mode))throw Error('保存先が不正です。');this.name=mode==='live'?LIVE_WORLD_DB:WORLD_SHOP_TEST_DB;}
  commit(expectedGeneration,packet){
    // The native get/put also clones five protected backups. Keep that exact
    // strict atomic transaction, but run large live writes on the existing
    // worker connection so serializing the backups cannot stop walking.
    if(this.name===LIVE_WORLD_DB&&typeof document!=='undefined'&&typeof Worker==='function'&&this.indexedDB===globalThis.indexedDB&&!this.failNext&&typeof packet==='string'&&packet.length>=256*1024)
      return runSharedSaveTask('storage:world-commit',{name:this.name,expectedGeneration,packet}).then(ownWorldStoreRecord);
    return super.commit(expectedGeneration,packet);
  }
  commitTransportRestore(journal,options){return commitTransportRestore(this,journal,options);}
  readTransportRestoreState(options){return readTransportRestoreState(this,options);}
  commitTransportMigration(journal){return commitTransportMigration(this,journal);}
  readTransportMigrationState(){return readTransportMigrationState(this);}
  commitEarthRestore(journal){return commitEarthRestore(this,journal);}
  readEarthRestore(){return readEarthRestore(this);}
  readEarthRestoreState(){return readEarthRestoreState(this);}
  commitMapReset(journal){return commitMapReset(this,journal);}
  readMapResetState(map){return readMapResetState(this,map);}
  commitVehicleRestore(journal){return commitVehicleRestore(this,journal);}
  readVehicleRestoreState(kind){return readVehicleRestoreState(this,kind);}
}
export class WorldSaveService{
  constructor({mode='live',store,readLegacy=()=>null,materialsIO=null,onChange=()=>{},onError=()=>{},excavationPreview=false,excavationLive=false,constructionProjectPreview=false,excavationOrigin=null,transportAuthority=false,transportWork=false,guardedDrafts=false,workshopLock=withWorkshopWriteLock,backgroundSaveMinimumChars=2*1024*1024}={}){
    if(!['live','integration','readonly'].includes(mode))throw Error('保存区分が不正です。');
    if(!Number.isSafeInteger(backgroundSaveMinimumChars)||backgroundSaveMinimumChars<0)throw Error('セーブの処理設定が不正です。');
    this.backgroundSaveMinimumChars=backgroundSaveMinimumChars;
    Object.assign(this,{mode,store:store||(mode==='readonly'?null:new WorldAuthorityStore(mode)),readLegacy,materialsIO,onChange,onError});
    if(excavationPreview&&(mode!=='integration'||this.store?.name!==EXCAVATION_AUTHORITY_DB))throw Error('掘削の同時保存確認は専用の保存領域で行ってください。');
    if(excavationLive&&(excavationPreview||mode!=='live'||this.store?.name!==LIVE_WORLD_DB))throw Error('通常の地形は本体の保存領域だけで利用できます。');
    if(transportAuthority&&(!excavationLive||mode!=='live'||this.store?.name!==LIVE_WORLD_DB))throw Error('共有土は対応した通常保存の画面だけで利用できます。');
    this.transportAuthority=transportAuthority;
    if(transportWork&&!transportAuthority)throw Error('人物と車両の保存には共有土への対応が必要です。');
    this.transportWork=transportWork;
    if(constructionProjectPreview&&(mode!=='integration'||this.store?.name!==CONSTRUCTION_PROFILE_PROJECT_TEST_DB))throw Error('この区画の施工記録には、専用の保存先を選んでください。');
    if(this.store?.name===CONSTRUCTION_PROFILE_PROJECT_TEST_DB&&!constructionProjectPreview)throw Error('この施工記録は、対応する区画から開いてください。');
    this.constructionProjectPreview=constructionProjectPreview;
    this.excavationPreview=excavationPreview;this.excavationLive=excavationLive;this.excavationOrigin=excavationOrigin;
    this.draftGuard=guardedDrafts?new WorldDraftGuard():null;this.workshopLock=workshopLock;
    this.mapResetPoints={};this.ledger=null;this.raw=null;this.generation=null;this.blocked=false;this.jobs=[];this.running=false;this.ready=false;this.imported=false;
  }
  // A failed job stays queued for reconciliation, but is no longer running.
  // Keep `blocked` true to prohibit new work while allowing the retry UI.
  get busy(){return this.running||(!this.blocked&&this.jobs.length>0)||!!this.crafting||!!this.reconciling||!!this.preparingTransportRestore||!!this.preparingTransportSave||!!this.preparingReel||!!this.preparingTimber||!!this.preparingConcreteTravel;}
  get world(){return this.ledger?this.issueDraft(structuredClone(this.ledger.world)):null;}
  issueDraft(draft){return this.draftGuard?.issue(draft)??draft;}
  deriveDraft(draft,overrides){return this.draftGuard?this.draftGuard.derive(draft,overrides):{...structuredClone(draft),...structuredClone(overrides)};}
  enqueueDraft(draft,fn,{craft=false,prepare}={}){
    if(this.preparingConcreteTravel)return Promise.reject(Error('車の位置をセーブしています。'));
    if(this.preparingTransportSave)return Promise.reject(Error('現場の保存を準備しています。')); 
    if(this.preparingTransportRestore)return Promise.reject(Error('現場を戻す準備が終わるまでお待ちください。'));
    if(this.migratingTransport)return Promise.reject(Error('現場の引継ぎ結果を確認してから保存してください。'));
    if(this.restoringTransport)return Promise.reject(Error('現場の復元結果を確認してから保存してください。'));
    if(this.mode==='readonly')return Promise.resolve(null);
    if(this.restoringVehicle)return Promise.reject(Error('車両の復元結果を確認してから保存してください。'));
    if(this.restoringMapReset)return Promise.reject(Error('建造物の片付け結果を確認してから保存してください。'));
    if(this.restoringEarth)return Promise.reject(Error('地形の復元を確認してから保存してください。'));
    if(!this.ready||this.blocked||(!craft&&this.crafting))return Promise.reject(Error('保存を確認するまで操作できません。'));
    try{
      let captured;
      if(this.draftGuard)captured=this.draftGuard.consume(draft,prepare);
      else{const snapshot=structuredClone(draft);captured={snapshot,token:null,prepared:prepare?.(snapshot)};}
      const {snapshot,token,prepared}=captured;
      return this.enqueue(s=>fn(s,snapshot,prepared),{draftToken:token,craft});
    }catch(e){return Promise.reject(e);}
  }
  get shopState(){return L.projectLinkedShop(this.ledger);}
  get constructionStock(){return L.projectConstructionStock(this.ledger);}
  get constructionPackTrialStock(){return L.projectConstructionPackTrial(this.ledger);}
  get constructionPaintBudget(){return(this.constructionPackTrialStock?.quantities.paintSurfaceCredits??0)-(this.ledger?.world.constructionHighBuild?.outdoorSigns?.paintUsed??0);}
  get constructionToolkit(){
    if(!this.ledger)return null;
    if(this.toolkitLedger!==this.ledger){this.toolkitValue=projectStarterToolkit(this.constructionPackTrialStock,this.constructionTransferProfileId);this.toolkitLedger=this.ledger;}
    return structuredClone(this.toolkitValue);
  }
  // Read-only projections are independent copies of the requested vehicle.
  // Displaying a worksite must not clone or issue a writable draft for the
  // unrelated world, especially its multi-megabyte shared-soil history.
  readConstructionVehicleWork(kind){
    if(!['water','soil','timber'].includes(kind))throw Error('対応した車両の作業を選んでください。');
    const key={water:'constructionWater',soil:'constructionSoil',timber:'constructionTimber'}[kind];
    return structuredClone(this.ledger?.world[key]??null);
  }
  hasConstructionVehicleWork(kind){
    if(!['water','soil','timber'].includes(kind))throw Error('対応した車両の作業を選んでください。');
    const key={water:'constructionWater',soil:'constructionSoil',timber:'constructionTimber'}[kind];
    return !!this.ledger?.world[key];
  }
  get constructionWorkPlatform(){return structuredClone(this.ledger?.world.constructionWorkPlatform??null);}
  createConstructionSceneDraft(){
    if(!this.ledger)return null;const {constructionTransport,...world}=this.ledger.world;
    return this.issueDraft(structuredClone(world));
  }
  // Scene startup needs ordinary map data, not an editable copy of the soil
  // history. The authority and its checked actor/soil session remain intact.
  readWorldScene(){
    if(!this.ledger)return null;const world=this.ledger.world;
    const scene=Object.fromEntries(Object.keys(world).filter(key=>key!=='constructionTransport').map(key=>[key,world[key]]));
    return structuredClone(scene);
  }
  get constructionTransportVersion(){return this.ledger?.world.constructionTransport?.version??null;}
  get constructionTransport(){return structuredClone(this.ledger?.world.constructionTransport??null);}
  get constructionTransportTotals(){const s=this.ledger;return s?.world.constructionTransport?worldTransportTotals(s.world.constructionTransport,s.world.constructionExcavation,s.source.fingerprint):null;}
  get constructionConcreteProject(){return L.projectConstructionProfileProject(this.ledger);}
  get constructionConcreteStock(){return L.projectConstructionProfileStock(this.ledger);}
  canWriteConstructionProfileProject(){return(this.mode==='live'&&this.excavationLive&&this.store?.name===LIVE_WORLD_DB)||(this.constructionProjectPreview&&this.mode==='integration'&&this.store?.name===CONSTRUCTION_PROFILE_PROJECT_TEST_DB);}
  canReceiveConstructionPackTrial(){return(this.mode==='live'&&this.store?.name===LIVE_WORLD_DB)||(this.constructionProjectPreview&&this.mode==='integration'&&this.store?.name===CONSTRUCTION_PROFILE_PROJECT_TEST_DB);}
  get constructionTransferProfileId(){return this.ledger?.source?.fingerprint??null;}
  accept(record){
    if(!record||!Number.isSafeInteger(record.generation)||record.generation<1||!Array.isArray(record.backups))throw Error('保存管理情報が不正です。');
    const next=L.unpackWorldPurchaseLedger(record.current);
    this.#adoptCheckedRecord(record,next);
  }
  #backgroundSave(raw=this.raw?.current){return this.transportWork&&typeof raw==='string'&&raw.length>=this.backgroundSaveMinimumChars;}
  async acceptStored(record){
    // Small saves retain the original path: starting a new worker can cost
    // more than the work saved. Large shared-earth saves use the same checks
    // in a worker. No blocking fallback is used if that worker fails.
    if(!this.#backgroundSave(record?.current)){this.accept(record);return;}
    if(!record||!Number.isSafeInteger(record.generation)||record.generation<1||!Array.isArray(record.backups))throw Error('保存管理情報が不正です。');
    const frozen=structuredClone(record),ledger=this.ledger,gen=this.generation,raw=this.raw?.current;
    const next=await runWorldSaveTask('unpack',{raw:frozen.current});
    if(next.world.constructionTransport?.version===2)next.world.constructionTransport.work.frame.soil=await captureOwnedConstructionJson(next.world.constructionTransport.work.frame.soil);
    if(this.ledger!==ledger||this.generation!==gen||this.raw?.current!==raw)throw Error('読込み中に保存が変わりました。古い内容で置き換えず停止しました。');
    this.#adoptCheckedRecord(frozen,next);
  }
  async #acceptCommitted(record,job){
    if(!job.checkedLedger){await this.acceptStored(record);return;}
    // The worker fully validated the snapshot used to make this exact packet.
    // Adopt it only after the atomic store confirms both bytes and generation.
    if(!record||!Number.isSafeInteger(record.generation)||record.generation<1||record.generation!==job.expected+1||record.current!==job.packet||!Array.isArray(record.backups))throw Error('保存結果が準備した内容と一致しません。作業を保持して停止しました。');
    const physical=job.confirmedPhysicalRecord,checked=job.checkedLedger;
    const soil=physical?.work.frame.soil??job.confirmedRestoreSoil;
    if(soil&&checked.world.constructionTransport?.work.frame.soil!==soil){
      const transport=checked.world.constructionTransport;
      checked.world={...checked.world,constructionTransport:{...transport,work:{...transport.work,frame:{...transport.work.frame,soil}}}};
    }
    this.#adoptCheckedRecord(ownedWorldStoreRecords.has(record)?record:structuredClone(record),checked);
  }
  #adoptCheckedRecord(record,next){
    if(next.world.constructionTransport&&!this.transportAuthority)throw Error('共有土に対応した画面で保存を開いてください。古い地形で上書きせず停止しました。');
    if(next.world.constructionTransport?.version===2&&!this.transportWork)throw Error('人物・車両・作業途中に対応した画面で保存を開いてください。');
    const earth=next.world.constructionExcavation;
    if(earth){
      const live=this.mode==='live',scope=live?EARTH_LIVE_SCOPE:EARTH_AUTHORITY_SCOPE;
      if(earth.scope!==scope)throw Error('通常の地形と試験用の地形は相互に読み込めません。元の記録を保持して停止しました。');
      if(earth.origin!==this.excavationOrigin)throw Error('掘削の保存元が一致しません。別のアドレスへ移行せず停止しました。');
      if(live&&(!this.excavationLive||this.store?.name!==LIVE_WORLD_DB))throw Error('通常の掘削に対応した画面で保存を開いてください。');
      if(!live&&(!this.excavationPreview||this.store?.name!==EXCAVATION_AUTHORITY_DB))throw Error('試験地形は専用の確認画面で開いてください。');
    }
    this.raw=record;this.generation=record.generation;this.ledger=next;
  }
  async initialize(defaultWorld,{sceneOnly=false}={}){
    if(typeof sceneOnly!=='boolean')throw Error('画面の読込設定が不正です。');
    if(this.ready)throw Error('保存は初期化済みです。');
    this.initialScene??={world:structuredClone(defaultWorld),sceneOnly};
    try{
      if(this.mode==='readonly'){
        this.ledger=L.createWorldPurchaseLedger(this.readLegacy()??JSON.stringify(defaultWorld),'new-world');this.ready=true;return sceneOnly?this.readWorldScene():this.world;
      }
      const record=await retryTransientSave(()=>this.store.read());
      if(record)await retryTransientSave(()=>this.acceptStored(record));
      else{
        const legacy=this.mode==='live'?this.readLegacy():null;
        const seed=structuredClone(defaultWorld);
        if(this.mode==='integration')seed.ufoResources={...seed.ufoResources,spaceCoins:12};
        const next=L.createWorldPurchaseLedger(legacy??JSON.stringify(seed),legacy===null?'new-world':'legacy-world');
        const packet=L.packWorldPurchaseLedger(next);
        // First read/compare/write is atomic; another first importer wins, never gets overwritten.
        try{await this.acceptStored(await this.store.commit(null,packet));this.imported=legacy!==null;}
        catch(e){const winner=await this.store.read();if(!winner)throw e;await this.acceptStored(winner);}
        if(legacy!==null&&this.readLegacy()!==legacy)throw Error('移行中に旧画面が保存を変更しました。両方の保存を保護して停止します。旧画面を閉じて内容を確認してください。');
      }
      this.ready=true;
      this.draftGuard?.invalidate();
      if(this.ledger.world.equipmentCraftPending)await this.resumeEquipmentCraft();
      this.onChange(this);return sceneOnly?this.readWorldScene():this.world;
    }catch(e){this.blocked=true;this.onError(e);throw e;}
  }
  enqueue(fn,{draftToken=null,craft=false,earthRestore=null,mapReset=null,vehicleRestore=null,transportRestore=null,transportMigration=null,transportPriorPoint=null}={}){
    if(this.preparingConcreteTravel)return Promise.reject(Error('車の位置をセーブしています。'));
    if(this.preparingTransportSave)return Promise.reject(Error('現場の保存を準備しています。')); 
    if(this.preparingTransportRestore)return Promise.reject(Error('現場を戻す準備が終わるまでお待ちください。'));
    if(!this.ready||this.blocked||(!craft&&this.crafting))return Promise.reject(Error('保存を確認するまで操作できません。'));
    if(this.migratingTransport&&!transportMigration)return Promise.reject(Error('現場の引継ぎ結果を確認してから保存してください。'));
    if(this.restoringTransport&&!transportRestore)return Promise.reject(Error('現場の復元結果を確認してから保存してください。'));
    if(this.restoringVehicle&&!vehicleRestore)return Promise.reject(Error('車両の復元結果を確認してから保存してください。'));
    if(this.restoringMapReset&&!mapReset)return Promise.reject(Error('建造物の片付け結果を確認してから保存してください。'));
    if(this.restoringEarth&&!earthRestore)return Promise.reject(Error('地形の復元を確認してから保存してください。'));
    if(this.mode==='readonly')return Promise.resolve(null);
    const promise=new Promise((resolve,reject)=>this.jobs.push({fn,resolve,reject,packet:null,next:null,expected:null,draftToken,earthRestore,mapReset,vehicleRestore,transportRestore,transportMigration,transportPriorPoint}));
    this.onChange(this);void this.drain();return promise;
  }
  async commitHead(job){
    if(!job.packet){
      const base=this.ledger,raw=this.raw?.current;job.expected=this.generation;
      const candidate=job.fn(base);job.next=candidate instanceof Promise?await candidate:candidate;
      if(this.ledger!==base||this.generation!==job.expected||this.raw?.current!==raw)throw Error('保存の準備中に現場が変わりました。上書きせず停止しました。');
      // A flush marker only waits for earlier work. Do not encode or recheck
      // the same save while a completed transport operation adopts its view.
      if(job.next===base){
        if(job.draftToken)this.draftGuard.discard(job.draftToken);
        return;
      }
      // Use the incoming candidate as well as the previous packet. Otherwise
      // the first save to grow large would still encode/validate on the UI.
      const captured=preparedTransportSaves.get(job.next);
      const background=!captured&&(this.#backgroundSave()||(this.transportWork&&worldSaveCandidateNeedsWorker(job.next,this.backgroundSaveMinimumChars)));
      if(captured&&(captured.base!==base||captured.generation!==job.expected||captured.raw!==raw))throw Error('保存の準備後に現場が変わりました。');
      const prepared=captured??(background?await runWorldSaveTask('pack-checked',{ledger:job.next}):null);
      if(captured)preparedTransportSaves.delete(job.next);
      const packet=prepared?prepared.packet:L.packWorldPurchaseLedger(job.next);
      if(this.ledger!==base||this.generation!==job.expected||this.raw?.current!==raw)throw Error('保存の準備中に現場が変わりました。上書きせず停止しました。');
      job.packet=packet;if(prepared){job.checkedLedger=prepared.ledger;if(captured?.exactTransport===true&&isWorldTransportWorkSnapshot(captured.physicalRecord))job.confirmedPhysicalRecord=captured.physicalRecord;if(captured?.exactSoil===true)job.confirmedRestoreSoil=captured.confirmedSoil;}
    }
    if(job.transportMigration){
      if(job.expected!==job.transportMigration.expectedGeneration||job.packet!==job.transportMigration.appliedRaw)throw Error('引継ぎ確認後に保存が変わりました。');
      await this.#acceptCommitted(await this.store.commitTransportMigration(job.transportMigration),job);
      this.draftGuard?.invalidate();this.migratingTransport=false;
    }else if(job.transportRestore){
      if(job.expected!==job.transportRestore.expectedGeneration||job.packet!==job.transportRestore.appliedRaw)throw Error('現場の復元確認後に保存が変わりました。');
      await this.#acceptCommitted(await this.store.commitTransportRestore(job.transportRestore,{priorSnapshot:job.transportPriorPoint}),job);this.transportRestorePoint=this.#backgroundSave()?await captureConstructionJson(job.transportRestore):structuredClone(job.transportRestore);
      this.draftGuard?.invalidate();this.restoringTransport=false;
    }else if(job.vehicleRestore){
      if(job.expected!==job.vehicleRestore.expectedGeneration||job.packet!==job.vehicleRestore.appliedRaw)throw Error('車両復元の確認後に保存が変わりました。');
      await this.#acceptCommitted(await this.store.commitVehicleRestore(job.vehicleRestore),job);
      this.draftGuard?.invalidate();this.restoringVehicle=false;
    }else if(job.mapReset){
      if(job.expected!==job.mapReset.expectedGeneration||job.packet!==job.mapReset.appliedRaw)throw Error('片付けの確認後に保存内容が変わりました。');
      await this.#acceptCommitted(await this.store.commitMapReset(job.mapReset),job);
      this.mapResetPoints[job.mapReset.map]=structuredClone(job.mapReset);
      this.draftGuard?.invalidate();this.restoringMapReset=false;
    }else if(job.earthRestore){
      if(job.expected!==job.earthRestore.expectedGeneration||job.packet!==job.earthRestore.appliedRaw)throw Error('復元確認後に保存内容が変わりました。');
      await this.#acceptCommitted(await this.store.commitEarthRestore(job.earthRestore),job);
      this.draftGuard?.invalidate();this.restoringEarth=false;
    }else await this.#acceptCommitted(await this.store.commit(job.expected,job.packet),job);
    if(job.draftToken)this.draftGuard.committed(job.draftToken);
  }
  async commitWithRecovery(job){
    const ordinary=!job.earthRestore&&!job.mapReset&&!job.vehicleRestore&&!job.transportRestore&&!job.transportMigration;
    for(let attempts=0;;attempts++){
      try{await this.commitHead(job);return;}
      catch(error){
        if(!ordinary||attempts>=2||!transientSaveError(error))throw error;
        // Never repeat a debit/reward blindly: an interrupted acknowledgement
        // may follow a successful atomic write. Confirm its exact bytes first.
        await new Promise(resolve=>setTimeout(resolve,25*(attempts+1)));
        const record=await retryTransientSave(()=>this.store.read());
        if(job.packet&&record?.generation===job.expected+1&&record.current===job.packet){await this.#acceptCommitted(record,job);if(job.draftToken)this.draftGuard.committed(job.draftToken);return;}
        if((record?.generation??null)!==this.generation||record?.current!==this.raw?.current)throw Error('別の画面で保存が更新されています。古い状態で上書きしません。');
        // Same authority and same captured job: retry in the background while
        // the walker/boat keeps running. Later movement stays dirty for saving.
      }
    }
  }
  async drain(){
    if(this.running||this.blocked)return;this.running=true;
    try{
      while(this.jobs.length&&!this.blocked){
        const job=this.jobs[0];
        try{await this.commitWithRecovery(job);this.jobs.shift();job.resolve(this.shopState);}
        catch(e){this.blocked=true;for(const waiting of this.jobs)waiting.reject(e);this.onError(e);}
        this.onChange(this);
      }
    }finally{this.running=false;this.onChange(this);}
  }
  async flush(){
    if(this.blocked)throw Error('保存が停止しています。保存の再試行または記録確認が必要です。');
    if(this.jobs.length)await this.enqueue(s=>s,{craft:true});
    if(this.blocked)throw Error('保存が停止しています。');
  }
  async retry(){
    if(this.running||this.reconciling)throw Error('保存処理中です。');
    if(!this.ready&&this.initialScene){this.blocked=false;return this.initialize(this.initialScene.world,{sceneOnly:this.initialScene.sceneOnly});}
    this.reconciling=true;this.onChange(this);
    try{return await this.#reconcileRetry();}
    finally{this.reconciling=false;this.onChange(this);}
  }
  async #reconcileRetry(){
    const job=this.jobs[0];
    if(this.blocked&&!job&&this.ledger?.world.equipmentCraftPending){this.blocked=false;await this.resumeEquipmentCraft();return this.flush();}
    if(!this.blocked||!job)return this.flush();
    const state=job.transportMigration?await this.store.readTransportMigrationState():job.transportRestore?await this.store.readTransportRestoreState():job.vehicleRestore?await this.store.readVehicleRestoreState(job.vehicleRestore.vehicleKind):job.mapReset?await this.store.readMapResetState(job.mapReset.map):job.earthRestore?await this.store.readEarthRestoreState():{record:await this.store.read()},record=state.record;
    if(job.packet&&record?.generation===(job.expected??0)+1&&record?.current===job.packet){
      if(job.transportMigration){validateTransportMigrationJournal(state.journal);if(canonical(state.journal)!==canonical(job.transportMigration))throw Error('引継ぎ前の控えと保存結果が一致しません。記録を保持して停止します。');}
      if(job.transportRestore){
        if(job.transportRestore.expectedRaw.length>=2*1024*1024){
          const actual=await captureConstructionJson(state.journal),expected=await captureConstructionJson(job.transportRestore);
          if(await runWorldSaveTask('restore-result-check',{actual,expected})!==true)throw Error('現場の控えと復元結果が一致しません。停止して保持します。');
        }else{validateTransportRestoreJournal(state.journal);if(canonical(state.journal)!==canonical(job.transportRestore))throw Error('現場の控えと復元結果が一致しません。停止して保持します。');}
      }
      if(job.vehicleRestore){validateVehicleRestoreJournal(state.journal);if(canonical(state.journal)!==canonical(job.vehicleRestore))throw Error('車両の直前控えと復元結果が一致しません。記録を保持して停止します。');}
      if(job.mapReset){validateMapResetJournal(state.journal);if(canonical(state.journal)!==canonical(job.mapReset))throw Error('建造物の直前控えと保存の結果が一致しません。記録を保持して停止します。');}
      if(job.earthRestore){validateEarthRestoreJournal(state.journal);if(canonical(state.journal)!==canonical(job.earthRestore))throw Error('復元前控えと保存の結果が一致しません。記録を保持して停止します。');}
      await this.#acceptCommitted(record,job);if(job.draftToken)this.draftGuard.committed(job.draftToken);
      if(job.transportMigration){this.draftGuard?.invalidate();this.migratingTransport=false;}
      if(job.transportRestore){this.draftGuard?.invalidate();this.restoringTransport=false;this.transportRestorePoint=this.#backgroundSave()?await captureConstructionJson(job.transportRestore):structuredClone(job.transportRestore);}
      if(job.vehicleRestore){this.draftGuard?.invalidate();this.restoringVehicle=false;}
      if(job.mapReset){this.mapResetPoints[job.mapReset.map]=structuredClone(job.mapReset);this.draftGuard?.invalidate();this.restoringMapReset=false;}
      if(job.earthRestore){this.draftGuard?.invalidate();this.restoringEarth=false;}this.jobs.shift();job.resolve(this.shopState);
    }
    else if((record?.generation??null)!==job.expected)throw Error('別の画面で保存が更新されています。古い建築や残高で上書きはしません。記録を確認後、この画面を再読み込みしてください。');
    else if(job.transportMigration&&record?.current!==job.transportMigration.expectedRaw)throw Error('同じ保存番号の内容が変わりました。現場を引き継がず停止します。');
    else if(job.transportRestore&&record?.current!==job.transportRestore.expectedRaw)throw Error('同じ保存番号の内容が変わりました。現場を復元せず停止します。');
    else if(job.vehicleRestore&&record?.current!==job.vehicleRestore.expectedRaw)throw Error('同じ保存番号の内容が変更されています。車両を復元せず停止します。');
    else if(job.mapReset&&record?.current!==job.mapReset.expectedRaw)throw Error('同じ保存番号の内容が変更されています。片付けず停止します。');
    else if(job.earthRestore&&record?.current!==job.earthRestore.expectedRaw)throw Error('同じ保存番号の内容が変更されています。復元せず停止します。');
    this.blocked=false;await this.drain();await this.flush();
    if(this.ledger.world.equipmentCraftPending)await this.resumeEquipmentCraft();
  }
  async craftEquipment(draft,equipment,beforeRaw,afterRaw,id){
    if(this.mode!=='live')throw Error('接続確認モードでは実際の装備素材を消費しません。');
    if(this.restoringTransport)throw Error('現場の復元結果を確認してから装備を作成してください。');
    if(this.restoringVehicle)throw Error('車両の復元結果を確認してから装備を作成してください。');
    if(this.restoringMapReset)throw Error('建造物の片付け結果を確認してから装備を作成してください。');
    if(this.restoringEarth)throw Error('地形の復元を確認してから装備を作成してください。');
    if(this.crafting||this.ledger?.world.equipmentCraftPending)throw Error('前の装備作成を先に確認してください。');
    this.crafting=true;this.onChange(this);
    try{
      await this.flush();
      return await this.workshopLock(async()=>{
        const pending=createEquipmentCraft({id,beforeRaw,afterRaw,equipment});
        this.validateCraft(pending);
        if(!this.materialsIO||this.materialsIO.read()!==beforeRaw)throw Error('装備素材が別の画面で更新されています。消費せず停止しました。');
        await this.saveCraftWorld(this.deriveDraft(draft,{equipmentCraftPending:pending}));
        await this.resumeEquipmentCraftLocked();return this.world;
      });
    }catch(e){this.blocked=true;this.onError(e);throw e;}
    finally{this.crafting=false;this.onChange(this);}
  }
  validateCraft(p){
    validateEquipmentCraft(p);
  }
  async resumeEquipmentCraft(){
    if(!this.ledger?.world.equipmentCraftPending)return;
    if(this.crafting)throw Error('装備作成の保存処理中です。');
    this.crafting=true;this.onChange(this);
    try{await this.flush();return await this.workshopLock(()=>this.resumeEquipmentCraftLocked());}
    catch(e){if(!this.blocked){this.blocked=true;this.onError(e);}throw e;}
    finally{this.crafting=false;this.onChange(this);}
  }
  async resumeEquipmentCraftLocked(){
    let p=this.ledger?.world.equipmentCraftPending;if(!p)return;
    try{
      this.validateCraft(p);if(!this.materialsIO)throw Error('装備素材の保存へ接続できません。');
      const record=await this.store.read();
      if(record?.generation!==this.generation||record?.current!==this.raw?.current)throw Error('別の画面で保存が更新されています。素材を消費せず停止しました。');
      const current=this.materialsIO.read();
      if(!equipmentCraftWasPaid(p,current)){
        if(p.version===2){
          p={...p,debitPhase:'attempted'};
          await this.saveCraftWorld(this.deriveDraft(this.world,{equipmentCraftPending:p}));
          if(this.materialsIO.read()!==current)throw Error('素材の変更を検出したため消費せず停止しました。');
        }
        this.materialsIO.write(p.afterRaw);
      }
      if(!equipmentCraftWasPaid(p,this.materialsIO.read()))throw Error('装備素材の保存を確認できません。');
      await this.saveCraftWorld(this.deriveDraft(this.world,{ufoEquipment:structuredClone(p.equipment),equipmentCraftPending:null}));
    }catch(e){this.blocked=true;this.onError(e);throw e;}
  }
  #sceneSaveCandidate(s,snapshot,event=null,craft=false){
    // Packet bytes alone miss dense soil/operation histories below 2 MiB.
    // Route before saveLinkedWorldDraft replays that history, rather than
    // moving only the later encoding off the animation thread. This bounded
    // estimate schedules work; the worker still runs every original check.
    if((this.#backgroundSave()&&this.raw.current.length>=2*1024*1024)||
       (this.transportWork&&worldSaveCandidateNeedsWorker(s,2*1024*1024))){
      const generation=this.generation,raw=this.raw.current;
      return runWorldSaveTask('prepare-world',{ledger:s,draft:snapshot,event,craft}).then(result=>{
        const soil=s.world.constructionTransport?.work?.frame.soil;
        preparedTransportSaves.set(result.ledger,{...result,base:s,generation,raw,exactSoil:result.exactSoil===true&&isCapturedConstructionJson(soil),confirmedSoil:soil});
        return result.ledger;
      });
    }
    let next=s;if(event)next=L.awardLinkedFlightReward(next,event.resource,event.amount,event.id);return L.saveLinkedWorldDraft(next,snapshot,{craft});
  }
  saveWorld(draft,reward=null){
    const event=reward?structuredClone(reward):null;
    return this.enqueueDraft(draft,(s,snapshot)=>this.#sceneSaveCandidate(s,snapshot,event));
  }
  get rainStoryCleared(){
    return this.mode==='live'&&L.isRainStoryCleared(this.ledger?.world);
  }
  get rainStoryEndingReady(){
    return ['repair-trip-return','earth-rain-restored'].includes(this.rainStoryStep);
  }
  get rainStoryStep(){
    return this.mode==='live'?(this.ledger?.world.rainStoryV1?.at(-1)??null):null;
  }
  recordRainStoryMilestone(milestone,draft=null){
    if(this.mode!=='live')return Promise.resolve(null);
    if(draft)return this.enqueueDraft(draft,(s,snapshot)=>L.recordRainStoryMilestone(s,milestone,snapshot));
    return this.enqueue(s=>L.recordRainStoryMilestone(s,milestone));
  }
  recordRainWorks(action,draft){
    if(this.mode!=='live')return Promise.reject(Error('水路の作業を保存できません。'));
    const operation=structuredClone(action);
    return this.enqueueDraft(draft,(s,snapshot)=>L.recordRainWorks(s,operation,snapshot));
  }
  recordRainRepairStage(stage,draft){
    if(this.mode!=='live')return Promise.reject(Error('取水路の復旧を保存できません。'));
    return this.enqueueDraft(draft,(s,snapshot)=>L.recordRainRepairStage(s,stage,snapshot));
  }
  recordRainSkyStage(stage,draft){
    if(this.mode!=='live')return Promise.reject(Error('物語の進行を保存できません。'));
    return this.enqueueDraft(draft,(s,snapshot)=>L.recordRainSkyStage(s,stage,snapshot));
  }
  recordAmaneExcavation(stage,draft){
    if(this.mode!=='live')return Promise.reject(Error('発掘記録を保存できません。'));
    return this.enqueueDraft(draft,(s,snapshot)=>L.recordAmaneExcavation(s,stage,snapshot));
  }
  recordAmaneToolShedRepair(stage,draft){
    if(this.mode!=='live')return Promise.reject(Error('道具庫の修繕を保存できません。'));
    return this.enqueueDraft(draft,(s,snapshot)=>L.recordAmaneToolShedRepair(s,stage,snapshot));
  }
  recordRainAmaneStage(stage,draft){
    if(this.mode!=='live')return Promise.reject(Error('物語の進行を保存できません。'));
    return this.enqueueDraft(draft,(s,snapshot)=>L.recordRainAmaneStage(s,stage,snapshot));
  }
  recordRainDeliveryStage(stage,draft){
    if(this.mode!=='live')return Promise.reject(Error('物語の進行を保存できません。'));
    return this.enqueueDraft(draft,(s,snapshot)=>L.recordRainDeliveryStage(s,stage,snapshot));
  }
  completeRainStoryEnding(){
    if(this.mode!=='live')return Promise.reject(Error('物語の進行を保存できません。'));
    return this.enqueue(s=>{
      if(L.isRainStoryCleared(s.world))return s;
      const progress=s.world.rainStoryV1?.at(-1);
      const restored=progress==='repair-trip-return'?L.recordRainStoryMilestone(s,'earth-rain-restored'):s;
      return L.recordRainStoryMilestone(restored,'credits-finished');
    });
  }
  async hasSavedRainStoryEnding(){
    const source=this.ledger?.source?.fingerprint;
    if(this.mode!=='live'||this.store?.name!==LIVE_WORLD_DB||!source)return false;
    const record=await retryTransientSave(()=>this.store.read());
    if(typeof record?.current!=='string'||!Number.isSafeInteger(record.generation)||record.generation<=this.generation)return false;
    const latest=this.#backgroundSave(record.current)
      ?await runWorldSaveTask('unpack',{raw:record.current})
      :L.unpackWorldPurchaseLedger(record.current);
    return latest.source.fingerprint===source&&L.isRainStoryCleared(latest.world);
  }
  savePostStoryUfoArrival(origin,draft){
    if(!this.rainStoryCleared)return Promise.reject(Error('本編をクリアすると、UFOの操縦を省略できます。'));
    return this.enqueueDraft(draft,(s,snapshot)=>L.savePostStoryUfoArrival(s,origin,snapshot));
  }
  saveCraftWorld(draft){return this.enqueueDraft(draft,(s,snapshot)=>this.#sceneSaveCandidate(s,snapshot,null,true),{craft:true});}
  prepare(offer,q,id){return this.enqueue(s=>L.prepareLinkedOrder(s,offer,q,id));}
  checkExcavationWrite(origin,draft){
    const live=this.excavationLive&&this.mode==='live'&&this.store?.name===LIVE_WORLD_DB;
    const preview=this.excavationPreview&&this.mode==='integration'&&this.store?.name===EXCAVATION_AUTHORITY_DB;
    if(!live&&!preview)throw Error('この画面では掘削地形を保存できません。通常作業か専用の接続確認を開いてください。');
    if(origin!==this.excavationOrigin)throw Error('掘削の保存元が一致しません。');
    if(!this.ready||this.blocked||this.busy)throw Error('保存処理を確認してから掘削作業を保存してください。');
    if(draft?.map!=='construction')throw Error('工事現場の作業として保存してください。');
  }
  async allocateConstructionExcavation(site,origin,grantId,draft){
    this.checkExcavationWrite(origin,draft);const snapshot=structuredClone(draft);
    const checked=L.allocateConstructionExcavation(this.ledger,site,origin,grantId,snapshot,{live:this.excavationLive});
    if(checked!==this.ledger)await this.enqueueDraft(draft,(s,current)=>L.allocateConstructionExcavation(s,site,origin,grantId,current,{live:this.excavationLive}));
    return structuredClone(this.ledger.world.constructionExcavation);
  }
  async saveConstructionExcavation(record,draft,expectedRevision){
    this.checkExcavationWrite(record?.origin,draft);const next=structuredClone(record),snapshot=structuredClone(draft);
    L.saveConstructionExcavationDraft(this.ledger,next,snapshot,expectedRevision);
    await this.enqueueDraft(draft,(s,current)=>L.saveConstructionExcavationDraft(s,next,current,expectedRevision));
    return structuredClone(this.ledger.world.constructionExcavation);
  }
  // This is the single quantity writer. Scene controllers must still provide
  // physical work/actor checkpoints before enabling this mode in normal play.
  checkTransportWrite(draft){
    if(!this.transportAuthority||this.mode!=='live'||!this.excavationLive||this.store?.name!==LIVE_WORLD_DB)throw Error('共有土に対応した通常保存の画面で操作してください。');
    if(!this.ready||this.blocked||this.busy)throw Error('保存処理を確認してから土を動かしてください。');
    if(this.ledger?.world.constructionExcavation?.origin!==this.excavationOrigin)throw Error('土の保存元が一致しません。');
    if(draft?.map!=='construction')throw Error('工事現場の作業として保存してください。');
  }
  async enableConstructionTransport(draft,expectedEarthRevision){
    this.checkTransportWrite(draft);
    const checked=L.enableConstructionTransport(this.ledger,structuredClone(draft),expectedEarthRevision);
    if(checked!==this.ledger)await this.enqueueDraft(draft,(s,current)=>L.enableConstructionTransport(s,current,expectedEarthRevision));
    return this.constructionTransport;
  }
  async applyConstructionTransportCommand(command,draft){
    this.checkTransportWrite(draft);const frozen=structuredClone(command);
    const checked=L.applyConstructionTransportCommand(this.ledger,frozen,structuredClone(draft));
    if(checked!==this.ledger)await this.enqueueDraft(draft,(s,current)=>L.applyConstructionTransportCommand(s,frozen,current));
    return this.constructionTransport;
  }
  async enableConstructionTransportWork(draft,expectedEarthRevision){
    this.checkTransportWrite(draft);if(!this.transportWork)throw Error('人物と車両に対応した画面で操作してください。');
    const checked=L.enableConstructionTransportWork(this.ledger,structuredClone(draft),expectedEarthRevision);
    if(checked!==this.ledger)await this.enqueueDraft(draft,(s,current)=>L.enableConstructionTransportWork(s,current,expectedEarthRevision));
    return this.constructionTransport;
  }
  checkTransportMigration(gen,raw){
    if(!this.transportWork||!this.transportAuthority||this.mode!=='live'||!this.excavationLive||this.store?.name!==LIVE_WORLD_DB)throw Error('通常保存に対応した画面で引き継いでください。');
    if(!this.ready||this.blocked||this.busy||this.migratingTransport||this.restoringTransport||this.restoringEarth||this.restoringMapReset||this.restoringVehicle)throw Error('保存処理を確認してから引き継いでください。');
    if(this.ledger?.world.constructionExcavation?.origin!==this.excavationOrigin)throw Error('土の保存元が一致しません。');
    if(gen!==this.generation||raw!==this.raw?.current)throw Error('確認後に保存が変わりました。内容を確認し直してください。');
    if(typeof this.store.commitTransportMigration!=='function'||typeof this.store.readTransportMigrationState!=='function')throw Error('引継ぎ前の控えを同時保存できません。');
  }
  prepareConstructionTransportMigration(recoverLegacy=false,relocate=false){
    this.checkTransportMigration(this.generation,this.raw?.current);
    return createTransportMigrationPlan(this.raw.current,this.generation,crypto.randomUUID(),recoverLegacy,relocate);
  }
  async migrateConstructionTransport(point){
    validateTransportMigrationJournal(point);this.checkTransportMigration(point.expectedGeneration,point.expectedRaw);
    const frozen=structuredClone(point),next=L.unpackWorldPurchaseLedger(frozen.appliedRaw);this.migratingTransport=true;
    await this.enqueue(()=>next,{transportMigration:frozen});return this.constructionTransport;
  }
  async readConstructionTransportMigration(){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy||this.store?.name!==LIVE_WORLD_DB||!this.transportWork)throw Error('保存を確認してから引継ぎ前の控えを読んでください。');
    const gen=this.generation,raw=this.raw.current,state=await this.store.readTransportMigrationState();
    if(this.generation!==gen||this.raw.current!==raw||state.record?.generation!==gen||state.record?.current!==raw)throw Error('別の画面で保存が変わりました。');
    if(state.journal===null)return null;
    if(isCheckedTransportRestorePoint(state.journal))return state.journal;const point=validateTransportMigrationJournal(state.journal),before=L.unpackWorldPurchaseLedger(point.expectedRaw);
    if(before.source.fingerprint!==this.ledger.source.fingerprint||before.world.constructionExcavation.origin!==this.excavationOrigin)throw Error('引継ぎ前の控えの保存元が違います。');
    return structuredClone(point);
  }
  async readLatestConstructionTransportWork(beforeWork){
    if(!this.transportWork||!this.ready||this.blocked||this.busy)throw Error('保存待ちの作業を先に確認してください。');
    const base=this.ledger,generation=this.generation,raw=this.raw.current;
    if(!sameTransportRestoreValue(beforeWork,base.world.constructionTransport?.work))throw Error('現場と保存済みの作業が一致しません。現在の現場を保持しています。');
    const stored=await this.store.read();
    const unchanged=()=>this.ledger===base&&this.generation===generation&&this.raw.current===raw;
    if(!unchanged())throw Error('読込み中に保存が変わりました。現在の現場を保持しています。');
    if(!stored||!Number.isSafeInteger(stored.generation)||stored.generation<generation||!Array.isArray(stored.backups))throw Error('古い保存や不正な管理情報は読み込めません。');
    const captured=structuredClone(stored);
    const result=await runWorldSaveTask('read-transport',{ledger:base,raw:captured.current}),next=result.ledger,soil=base.world.constructionTransport.work.frame.soil;
    next.world.constructionTransport.work.frame.soil=result.exactSoil===true&&isCapturedConstructionJson(soil)?soil:await captureConstructionJson(next.world.constructionTransport.work.frame.soil);
    if(!unchanged())throw Error('読込み中に保存が変わりました。現在の現場を保持しています。');
    this.#adoptCheckedRecord(captured,next);this.draftGuard?.invalidate();
  }
  adoptConstructionTransportSnapshot(record,base,generation,raw){
    if(this.ledger!==base||this.generation!==generation||this.raw?.current!==raw||!isWorldTransportWorkSnapshot(record)||!sameTransportRestoreValue(base.world.constructionTransport,record))throw Error('現場の読込み中に保存が変わりました。今の作業は保持しています。');
    // Same complete values, privately owned and frozen. No store write, no
    // new generation, and no draft epoch change are implied by this adoption.
    const original=base.world.constructionTransport;
    this.ledger={...base,world:{...base.world,constructionTransport:{...original,work:{...original.work,frame:{...original.work.frame,soil:record.work.frame.soil}}}}};
  }
  #scoopBasePacket;
  warmConstructionScoopBase({predictSummit=false}={}){
    const raw=this.raw?.current;
    if(!this.transportWork||this.ledger?.world.constructionTransport?.version!==2||!raw||raw===this.#scoopBasePacket)return;
    this.#scoopBasePacket=raw;
    void runWorldSaveTask('warm-scoop-base',{raw,predictSummit}).catch(()=>{
      if(this.#scoopBasePacket===raw)this.#scoopBasePacket=undefined;
    });
  }
  async saveConstructionTransportWork(record,draft,expectedRevision,{readback=true,signal,rainTrial=null}={}){
    this.checkTransportWrite(draft);if(!this.transportWork)throw Error('人物と車両に対応した画面で操作してください。');
    // Keep the physical receipt's object identity through the write boundary.
    const base=this.ledger,generation=this.generation,raw=this.raw.current;
    const unchanged=()=>this.ledger===base&&this.generation===generation&&this.raw.current===raw;
    const changed=()=>{if(!unchanged())throw Error('保存の準備中に状態が変わりました。現在の現場から保存し直してください。');};
    const checkCancellation=()=>{if(signal?.aborted)throw new DOMException('オートセーブの準備を中止しました。','AbortError');};
    checkCancellation();
    if(signal||this.#backgroundSave()&&raw.length>=2*1024*1024||worldSaveCandidateNeedsWorker(record,Math.max(2*1024*1024,this.backgroundSaveMinimumChars))){
      assertWorldTransportWorkReceiptIdentity(base.world.constructionTransport,record,expectedRevision,this.constructionToolkit);
      this.preparingTransportSave=true;
      try{
        this.onChange(this);
        const prepare=async snapshot=>{
          changed();checkCancellation();
          if(snapshot.map!=='construction')throw Error('工事現場の作業として保存してください。');
          const compactTransport=isWorldTransportWorkSnapshot(record);
          const source=record.work.scoop&&raw===this.#scoopBasePacket?{basePacket:raw}:{ledger:base};
          const result=await runWorldSaveTask('prepare-transport',{...source,record,draft:snapshot,expectedRevision,compactTransport,compactScoopRecord:!!record.work.scoop,rainTrial},{signal});
          changed();checkCancellation();
          if(compactTransport&&result.exactTransport===true){
            if(result.ledger.world.constructionTransport===null&&record.work.scoop)
              result.ledger.world.constructionTransport=record;
            else{
              const frame=result.ledger.world.constructionTransport.work.frame;
              if(!Object.hasOwn(frame,'soil'))frame.soil=record.work.frame.soil;
            }
          }
          // Once preparation is accepted by the draft guard, the queued
          // IndexedDB write owns this immutable candidate until it settles.
          preparedTransportSaves.set(result.ledger,{...result,physicalRecord:record,base,generation,raw});
          return result.ledger;
        };
        const captured=this.draftGuard?await this.draftGuard.consumeAsync(draft,prepare):await (async()=>{const snapshot=structuredClone(draft);return {snapshot,token:null,prepared:await prepare(snapshot)};})();
        changed();this.preparingTransportSave=false;
        await this.enqueue(s=>{changed();if(s!==base)throw Error('保存の準備中に状態が変わりました。');return captured.prepared;},{draftToken:captured.token});
        return readback?this.constructionTransport:null;
      }finally{this.preparingTransportSave=false;this.onChange(this);}
    }
    await this.enqueueDraft(draft,(s,_snapshot,next)=>{
      // This candidate was fully checked before accepting the draft. It is
      // private to this queued save; no cache is reused by a different save.
      changed();if(s!==base)throw Error('保存の準備中に状態が変わりました。');return next;
    },{prepare:snapshot=>{
      changed();this.checkTransportWrite(snapshot);
      const next=L.prepareConstructionTransportWork(base,record,snapshot,expectedRevision,rainTrial);
      changed();this.checkTransportWrite(snapshot);return next;
    }});
    return readback?this.constructionTransport:null;
  }
  checkTransportRestore(gen,raw){
    if(!this.transportWork||!this.transportAuthority||this.mode!=='live'||!this.excavationLive||this.store?.name!==LIVE_WORLD_DB)throw Error('人物と車両に対応した通常保存で確認してください。');
    if(!this.ready||this.blocked||this.busy||this.restoringTransport||this.restoringEarth||this.restoringMapReset||this.restoringVehicle)throw Error('保存を停止してから現場を確認してください。');
    if(this.ledger?.pending||this.ledger?.world.equipmentCraftPending)throw Error('購入・装備作成を先に確認してください。');
    if(this.ledger?.world.constructionTransport?.version!==2||this.ledger.world.constructionExcavation?.origin!==this.excavationOrigin)throw Error('対応する現場の記録がありません。');
    if(this.generation!==gen||this.raw?.current!==raw)throw Error('比較後に保存が変わりました。もう一度内容を確認してください。');
    if(typeof this.store.commitTransportRestore!=='function'||typeof this.store.readTransportRestoreState!=='function')throw Error('復元前控えを同時保存できない保存先です。');
  }
  async readConstructionTransportRestore({signal}={}){
    const gen=this.generation,raw=this.raw?.current;this.checkTransportRestore(gen,raw);const state=await this.store.readTransportRestoreState({soil:this.ledger.world.constructionTransport.work.frame.soil});this.checkTransportRestore(gen,raw);
    if(state.record?.generation!==gen||state.record?.current!==raw)throw Error('別の画面で保存が変わりました。比較を止めました。');
    if(signal?.aborted)throw Error('控えの確認を中止しました。');
    if(state.journal===null)return null;
    // A fresh native read exactly matched this immutable, fully checked point.
    if(this.#backgroundSave()&&isCheckedTransportRestorePoint(state.journal))return state.journal;
    const current=this.#backgroundSave()?await captureConstructionJson(this.ledger.world.constructionTransport):null;
    const point=this.#backgroundSave()?await runWorldSaveTask('restore-point-bound',{journal:state.journal,current},{signal}):await runTransportRecoveryTask('journal',{journal:state.journal},{signal});
    this.checkTransportRestore(gen,raw);
    if(this.#backgroundSave())rememberCheckedTransportRestore(this.store,point);
    return this.#backgroundSave()?point:structuredClone(point);
  }
  async restoreConstructionTransport(candidate,before,gen,raw,{priorRestoreId=null,priorSnapshot=null,readback=true}={}){
    this.checkTransportRestore(gen,raw);
    const large=raw.length>=2*1024*1024||worldSaveCandidateNeedsWorker(candidate,2*1024*1024),base=this.ledger;
    (large?assertWorldTransportWorkReceiptIdentity:assertWorldTransportWorkReceipt)(base.world.constructionTransport,before,base.world.constructionTransport.work.revision,this.constructionToolkit);
    const args={ledger:base,generation:gen,raw,id:crypto.randomUUID(),priorRestoreId};
    if(!large){args.candidate=snapshotTransportRestoreRecord(candidate);args.before=snapshotTransportRestoreRecord(before);}
    this.preparingTransportRestore=true;
    try{
      this.onChange(this);
      if(large){const owned=await captureConstructionJson({candidate,before,saved:base.world.constructionTransport});args.candidate=owned.candidate;args.before=owned.before;args.ledger={...base,world:{...base.world,constructionTransport:owned.saved}};}
      const result=large?await runWorldSaveTask('restore-plan-checked',args):this.#backgroundSave()?await runWorldSaveTask('restore-plan',args):prepareTransportRestorePlan(args);
      const {next,packet,exactSoil}=result,point=large?await captureConstructionJson(result.point):result.point;
      if(large)preparedTransportSaves.set(next,{packet,ledger:next,exactSoil,confirmedSoil:point.applied.work.frame.soil,base,generation:gen,raw});
      if(this.ledger!==base||this.generation!==gen||this.raw?.current!==raw)throw Error('現場を戻す準備中に保存が変わりました。上書きせず停止しました。');
      // No await between releasing the preparation lock and taking the atomic
      // restore queue lock. Ordinary saves cannot enter either interval.
      this.preparingTransportRestore=false;this.checkTransportRestore(gen,raw);this.restoringTransport=true;
      await this.enqueue(()=>next,{transportRestore:point,transportPriorPoint:priorSnapshot});return readback?this.constructionTransport:null;
    }finally{this.preparingTransportRestore=false;this.onChange(this);}
  }
  async undoConstructionTransportRestore(before,gen,raw,id,{readback=true}={}){
    this.checkTransportRestore(gen,raw);const p=await this.readConstructionTransportRestore();this.checkTransportRestore(gen,raw);
    if(!p||p.kind!=='restore'||p.id!==id||!sameTransportRestoreValue(this.ledger.world.constructionTransport,p.applied)||!sameTransportRestoreValue(before,p.applied))throw Error('復元後に作業が変わったため、復元前へ戻せません。');
    return this.restoreConstructionTransport(p.beforeUnsaved,before,gen,raw,{priorRestoreId:p.id,priorSnapshot:p,readback});
  }
  checkEarthRestore(expectedGeneration,expectedRaw){
    if(this.ledger?.world.constructionTransport)throw Error('共有土の作業では地形だけを復元できません。荷台・手元・移送中の土も一緒に確認してください。');
    if(this.restoringVehicle)throw Error('車両の復元結果を確認してください。');
    if(this.mode!=='live'||!this.excavationLive||this.store?.name!==LIVE_WORLD_DB)throw Error('通常保存の地形だけを復元できます。');
    if(!this.ready||this.blocked||this.busy||this.restoringEarth||this.restoringMapReset)throw Error('保存や作業を停止してから地形を復元してください。');
    if(this.ledger?.pending||this.ledger?.world.equipmentCraftPending)throw Error('保留中の購入・装備作成を先に確認してください。');
    if(!this.ledger?.world.constructionExcavation)throw Error('取得済みの通常地形がありません。');
    if(this.ledger.world.constructionExcavation.origin!==this.excavationOrigin)throw Error('通常地形の保存元が一致しません。');
    if(this.generation!==expectedGeneration||this.raw?.current!==expectedRaw)throw Error('復元確認後に保存が変わりました。もう一度内容を確認してください。');
    if(typeof this.store.commitEarthRestore!=='function'||typeof this.store.readEarthRestoreState!=='function')throw Error('復元前控えを同時保存できない保存先です。');
  }
  async readConstructionExcavationRestore(){
    this.checkEarthRestore(this.generation,this.raw?.current);
    const state=await this.store.readEarthRestoreState();
    this.checkEarthRestore(this.generation,this.raw?.current);
    if(state.record?.generation!==this.generation||state.record?.current!==this.raw?.current)throw Error('別の画面で保存が変わりました。再読込みして確認してください。');
    if(state.journal===null)return null;
    const journal=validateEarthRestoreJournal(state.journal);
    if(journal.beforeSaved.origin!==this.excavationOrigin||canonical(journal.beforeSaved.source)!==canonical(this.ledger.world.constructionExcavation.source))throw Error('別の地形の復元前控えは使えません。');
    return structuredClone(journal);
  }
  async commitConstructionEarthRestore(candidate,beforeRecord,expectedGeneration,expectedRaw,{priorRestoreId=null}={}){
    this.checkEarthRestore(expectedGeneration,expectedRaw);
    validateEarthRestoreBefore(this.ledger.world.constructionExcavation,beforeRecord);
    const next=createEarthRestoreLedger(this.ledger,candidate),appliedRaw=L.packWorldPurchaseLedger(next);
    const journal={version:1,scope:'imasora-earth-restore-point-v1',id:globalThis.crypto.randomUUID(),kind:priorRestoreId===null?'restore':'undo',priorRestoreId,
      expectedGeneration,expectedRaw,appliedGeneration:expectedGeneration+1,appliedRaw,
      beforeSaved:structuredClone(this.ledger.world.constructionExcavation),beforeUnsaved:structuredClone(beforeRecord),applied:structuredClone(next.world.constructionExcavation)};
    validateEarthRestoreJournal(journal);this.checkEarthRestore(expectedGeneration,expectedRaw);
    this.restoringEarth=true;
    await this.enqueue(()=>next,{earthRestore:journal});
    return structuredClone(this.ledger.world.constructionExcavation);
  }
  async restoreConstructionExcavation(candidate,beforeRecord,expectedGeneration,expectedRaw){
    return this.commitConstructionEarthRestore(candidate,beforeRecord,expectedGeneration,expectedRaw);
  }
  async undoConstructionExcavationRestore(beforeRecord,expectedGeneration,expectedRaw,expectedRestoreId){
    this.checkEarthRestore(expectedGeneration,expectedRaw);
    const before=structuredClone(beforeRecord),journal=await this.readConstructionExcavationRestore();
    this.checkEarthRestore(expectedGeneration,expectedRaw);
    if(!journal||journal.kind!=='restore'||journal.id!==expectedRestoreId)throw Error('戻せる復元前控えがありません。');
    if(canonical(this.ledger.world.constructionExcavation)!==canonical(journal.applied))throw Error('復元後に地形が変更されているため戻せません。現在の作業を保存してください。');
    return this.commitConstructionEarthRestore(journal.beforeUnsaved,before,expectedGeneration,expectedRaw,{priorRestoreId:journal.id});
  }
  checkMapReset(map,expectedGeneration,expectedRaw){
    if(this.restoringVehicle)throw Error('車両の復元結果を確認してください。');
    mapResetKey(map);
    if(this.mode!=='live'||this.store?.name!==LIVE_WORLD_DB)throw Error('通常保存のマップだけで建造物を片付けられます。');
    if(!this.ready||this.blocked||this.busy||this.restoringEarth||this.restoringMapReset)throw Error('保存や作業を停止してから建造物を片付けてください。');
    if(this.ledger?.pending||this.ledger?.world.equipmentCraftPending)throw Error('保留中の購入・装備作成を先に確認してください。');
    if(this.generation!==expectedGeneration||this.raw?.current!==expectedRaw)throw Error('確認後に保存が変わりました。もう一度内容を確認してください。');
    if(typeof this.store.commitMapReset!=='function'||typeof this.store.readMapResetState!=='function')throw Error('直前控えを同時保存できない保存先です。');
  }
  async readMapReset(map){
    const generation=this.generation,raw=this.raw?.current;this.checkMapReset(map,generation,raw);
    const state=await this.store.readMapResetState(map);this.checkMapReset(map,generation,raw);
    if(state.record?.generation!==generation||state.record?.current!==raw)throw Error('別の画面で保存が変わりました。再読込みして確認してください。');
    if(state.journal===null){this.mapResetPoints[map]=null;return null;}
    const journal=validateMapResetJournal(state.journal);
    if(journal.map!==map||canonical(L.unpackWorldPurchaseLedger(journal.appliedRaw).source)!==canonical(this.ledger.source))throw Error('別マップ・別の保存元の直前控えは使えません。');
    this.mapResetPoints[map]=structuredClone(journal);return structuredClone(journal);
  }
  async commitMapBuildings(map,beforeBuilt,candidate,expectedGeneration,expectedRaw,{priorResetId=null,targetId=null,operation=null}={}){
    this.checkMapReset(map,expectedGeneration,expectedRaw);
    const before=structuredClone(validateMapResetBefore(map,mapBuildings(this.ledger.world,map),beforeBuilt));
    const next=createMapResetLedger(this.ledger,map,candidate),appliedRaw=L.packWorldPurchaseLedger(next);
    const moving=operation==='move'||operation==='move-undo',single=targetId!==null,version=moving?3:single?2:1;
    const journal={version,scope:version===3?'imasora-map-building-move-v3':version===2?'imasora-map-reset-point-v2':'imasora-map-reset-point-v1',id:globalThis.crypto.randomUUID(),kind:priorResetId===null?(operation??(single?'remove':'reset')):operation==='move-undo'?'move-undo':'undo',map,priorResetId,...(single?{targetId}:{}),
      expectedGeneration,expectedRaw,appliedGeneration:expectedGeneration+1,appliedRaw,
      beforeSaved:structuredClone(mapBuildings(this.ledger.world,map)),beforeUnsaved:before,applied:structuredClone(mapBuildings(next.world,map))};
    validateMapResetJournal(journal);this.checkMapReset(map,expectedGeneration,expectedRaw);this.restoringMapReset=true;
    await this.enqueue(()=>next,{mapReset:journal});return structuredClone(mapBuildings(this.ledger.world,map));
  }
  async resetMapBuildings(map,beforeBuilt,expectedGeneration,expectedRaw){
    this.checkMapReset(map,expectedGeneration,expectedRaw);
    return this.commitMapBuildings(map,beforeBuilt,keptMapBuildings(map,beforeBuilt),expectedGeneration,expectedRaw);
  }
  async removeMapBuilding(map,targetId,beforeBuilt,expectedGeneration,expectedRaw){
    this.checkMapReset(map,expectedGeneration,expectedRaw);
    return this.commitMapBuildings(map,beforeBuilt,removeOneMapBuilding(map,beforeBuilt,targetId),expectedGeneration,expectedRaw,{targetId});
  }
  async moveMapBuilding(map,targetId,position,beforeBuilt,expectedGeneration,expectedRaw){
    this.checkMapReset(map,expectedGeneration,expectedRaw);
    return this.commitMapBuildings(map,beforeBuilt,moveOneMapBuilding(map,beforeBuilt,targetId,position),expectedGeneration,expectedRaw,{targetId,operation:'move'});
  }
  async undoMapReset(map,beforeBuilt,expectedGeneration,expectedRaw,expectedResetId){
    this.checkMapReset(map,expectedGeneration,expectedRaw);
    validateMapResetBefore(map,mapBuildings(this.ledger.world,map),beforeBuilt);const before=structuredClone(beforeBuilt),journal=await this.readMapReset(map);
    this.checkMapReset(map,expectedGeneration,expectedRaw);
    if(!journal||!['reset','remove','move'].includes(journal.kind)||journal.id!==expectedResetId)throw Error('戻せる建物操作の控えがありません。');
    if(canonical(mapBuildings(this.ledger.world,map))!==canonical(journal.applied)||canonical(before)!==canonical(journal.applied))throw Error('片付け後に建造物が変更されています。現在の作業を保護して停止しました。');
    const operation=journal.kind==='move'?'move-undo':null;
    return this.commitMapBuildings(map,before,journal.beforeUnsaved,expectedGeneration,expectedRaw,{priorResetId:journal.id,targetId:journal.version>=2?journal.targetId:null,operation});
  }
  checkVehicleRestore(kind,expectedGeneration,expectedRaw){
    const spec=vehicleRestoreSpec(kind);
    if(this.mode!=='live'||this.store?.name!==LIVE_WORLD_DB)throw Error('通常保存の車両作業だけを復元できます。');
    if(!this.ready||this.blocked||this.busy||this.restoringEarth||this.restoringMapReset||this.restoringVehicle)throw Error('保存結果を確認してから車両を復元してください。');
    if(this.ledger?.pending||this.ledger?.world.equipmentCraftPending)throw Error('購入・装備作成を先に確認してください。');
    if(!this.ledger?.world[spec.key])throw Error('保存済みの車両作業がありません。');
    if(this.generation!==expectedGeneration||this.raw?.current!==expectedRaw)throw Error('復元確認後に保存が変わりました。もう一度確認してください。');
    if(typeof this.store.commitVehicleRestore!=='function'||typeof this.store.readVehicleRestoreState!=='function')throw Error('直前控えを同時保存できない保存先です。');
    return spec;
  }
  async readConstructionVehicleRestore(kind){
    const gen=this.generation,raw=this.raw?.current;this.checkVehicleRestore(kind,gen,raw);
    const state=await this.store.readVehicleRestoreState(kind);this.checkVehicleRestore(kind,gen,raw);
    if(state.record?.generation!==gen||state.record?.current!==raw)throw Error('別の画面で保存が更新されました。再読込みして確認してください。');
    if(state.journal===null)return null;
    const point=validateVehicleRestoreJournal(state.journal);
    if(point.vehicleKind!==kind||canonical(L.unpackWorldPurchaseLedger(point.appliedRaw).source)!==canonical(this.ledger.source))throw Error('別の車両・保存元の控えは使えません。');
    return structuredClone(point);
  }
  async commitConstructionVehicleRestore(kind,candidate,beforeRecord,gen,raw,{priorRestoreId=null}={}){
    const spec=this.checkVehicleRestore(kind,gen,raw),before=structuredClone(validateVehicleRestoreBefore(this.ledger,kind,beforeRecord));
    const frozen=structuredClone(candidate),next=createVehicleRestoreLedger(this.ledger,kind,frozen,before),appliedRaw=L.packWorldPurchaseLedger(next);
    const point={version:1,scope:'imasora-vehicle-restore-point-v1',id:globalThis.crypto.randomUUID(),kind:priorRestoreId===null?'restore':'undo',vehicleKind:kind,priorRestoreId,
      expectedGeneration:gen,expectedRaw:raw,appliedGeneration:gen+1,appliedRaw,beforeSaved:structuredClone(this.ledger.world[spec.key]),beforeUnsaved:before,candidate:frozen,applied:structuredClone(next.world[spec.key])};
    validateVehicleRestoreJournal(point);this.checkVehicleRestore(kind,gen,raw);this.restoringVehicle=true;
    await this.enqueue(()=>next,{vehicleRestore:point});return structuredClone(this.ledger.world[spec.key]);
  }
  async restoreConstructionVehicle(kind,candidate,beforeRecord,gen,raw){return this.commitConstructionVehicleRestore(kind,candidate,beforeRecord,gen,raw);}
  async undoConstructionVehicleRestore(kind,beforeRecord,gen,raw,restoreId){
    const spec=this.checkVehicleRestore(kind,gen,raw),before=structuredClone(beforeRecord),point=await this.readConstructionVehicleRestore(kind);this.checkVehicleRestore(kind,gen,raw);
    if(!point||point.kind!=='restore'||point.id!==restoreId)throw Error('戻せる車両の直前控えがありません。');
    if(!vehicleRestoreUndoMatches(kind,this.ledger.world[spec.key],point.applied)||!vehicleRestoreUndoMatches(kind,before,point.applied))throw Error('復元後に作業が変わったため戻せません。');
    return this.commitConstructionVehicleRestore(kind,vehicleRestoreUndoCandidate(point),before,gen,raw,{priorRestoreId:point.id});
  }
  async prepareSharedConstruction(options,draft){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('セーブが終わってから駐車場をひらこう。');
    const expected=this.ledger.revision,settings=structuredClone(options);
    await this.enqueueDraft(draft,(s,current,candidate)=>{
      if(s.revision!==expected)throw Error('別の保存が変わりました。もう一度ひらいてね。');
      return candidate;
    },{prepare:snapshot=>L.prepareSharedConstruction(this.ledger,settings,snapshot,expected)});
    return structuredClone(this.ledger.world.constructionParking);
  }
  async migrateTransportParking(draft){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('保存を終えてから車を移そう。');
    const expected=this.ledger.revision,snapshot=structuredClone(draft);L.migrateTransportParking(this.ledger,snapshot,expected);
    await this.enqueueDraft(draft,(s,current)=>L.migrateTransportParking(s,current,expected));
    return structuredClone(this.ledger.world.constructionParking);
  }
  async migrateConcreteParking(draft){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('保存を終えてから車を移そう。');
    const expected=this.ledger.revision,snapshot=structuredClone(draft);L.migrateConcreteParking(this.ledger,snapshot,expected);
    await this.enqueueDraft(draft,(s,current)=>L.migrateConcreteParking(s,current,expected));
    return structuredClone(this.ledger.world.constructionParking);
  }
  async migrateConstructionParking(corner,sites,draft){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('保存を終えてから駐車場を準備してください。');
    const base=this.ledger,expected=base.revision,snapshot=structuredClone(draft),positions=structuredClone(sites);
    L.migrateConstructionParking(base,corner,positions,snapshot,expected);
    await this.enqueueDraft(draft,(s,current)=>L.migrateConstructionParking(s,corner,positions,current,expected));
    return structuredClone(this.ledger.world.constructionParking);
  }
  async saveConstructionWater(work,draft,expectedRevision){
    if(this.mode==='readonly')throw Error('貸出・表示確認の水を本体へ保存できません。');
    if(!this.ready||this.blocked||this.busy)throw Error('保存処理を確認してから作業を保存してください。');
    const next=structuredClone(work),snapshot=structuredClone(draft);
    if(snapshot.map!=='construction')throw Error('工事現場の作業として保存してください。');
    L.saveConstructionWaterDraft(this.ledger,next,snapshot,expectedRevision);
    await this.enqueueDraft(draft,(s,current)=>L.saveConstructionWaterDraft(s,next,current,expectedRevision));
    return structuredClone(this.ledger.world.constructionWater);
  }
  async saveConstructionSoil(work,draft,expectedRevision,rainAction=null){
    if(this.mode==='readonly')throw Error('貸出・表示確認の土を本体へ保存できません。');
    if(!this.ready||this.blocked||this.busy)throw Error('保存処理を確認してから土作業を保存してください。');
    const next=structuredClone(work),snapshot=structuredClone(draft);
    if(snapshot.map!=='construction')throw Error('工事現場の作業として保存してください。');
    const action=rainAction?structuredClone(rainAction):null;
    L.saveConstructionSoilDraft(this.ledger,next,snapshot,expectedRevision,action);
    await this.enqueueDraft(draft,(s,current)=>L.saveConstructionSoilDraft(s,next,current,expectedRevision,action));
    return structuredClone(this.ledger.world.constructionSoil);
  }
  get coastForage(){
    if(!this.ledger)return null;if(this.coastLedger!==this.ledger){const p=L.projectCoastForage(this.ledger);this.coastValue={lastAt:p.lastAt,picked:p.picked,bag:p.bag,cleaned:p.cleaned,totalCleaned:p.totalCleaned,recoveries:p.recoveries};this.coastLedger=this.ledger;}
    return structuredClone(this.coastValue);
  }
  async saveAdventure(operation,value,draft,expectedRevision){
    const frozen=structuredClone(value);await this.enqueueDraft(draft,async(s,current)=>{
      const generation=this.generation,raw=this.raw.current,result=await runWorldSaveTask('prepare-adventure',{operation,value:frozen,ledger:s,draft:current,expectedRevision}),soil=s.world.constructionTransport?.work?.frame.soil;
      preparedTransportSaves.set(result.ledger,{...result,base:s,generation,raw,exactSoil:result.exactSoil===true&&isCapturedConstructionJson(soil),confirmedSoil:soil});return result.ledger;
    });
  }
  async saveCoastExploration(value,draft,expectedRevision){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('セーブが終わるまで待ってね。');
    await this.saveAdventure('exploration',value,draft,expectedRevision);return this.ledger.world.coastExploration;
  }
  async saveCoastArrival(island,draft,expectedRevision,contact){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('セーブが終わるまで待ってね。');
    if(this.ledger.world.coastRewards?.islands.includes(island))return this.ledger.world.coastRewards;
    await this.saveAdventure('arrival',contact?{island,contact}:island,draft,expectedRevision);return this.ledger.world.coastRewards;
  }
  async saveCoastPebbleFind(value,draft,expectedRevision){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('セーブが終わるまで待ってね。');
    const action={stone:value.stone,cycle:Math.floor(Date.now()/86400000)};if(value.cycle!==undefined&&value.cycle!==action.cycle)throw Error('石の下のパーツをもう一度たしかめよう。');
    await this.saveAdventure('pebble',action,draft,expectedRevision);return this.ledger.events.findLast(e=>e.kind==='coast-pebble-find'&&e.stone===action.stone&&e.cycle===action.cycle);
  }
  async saveCoastFruit(value,draft,expectedRevision){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('セーブが終わるまで待ってね。');
    // The caller selects a tree, never a prize or a clock. Preserve the same
    // receipt on retry; reopening cannot reroll a fallen or empty result.
    if(value.type==='shake')value={type:'shake',tree:value.tree,cycle:Math.floor(Date.now()/1800000)};
    await this.saveAdventure('fruit',value,draft,expectedRevision);
    return this.ledger.events.findLast(e=>e.kind==='coast-fruit'&&(value.type==='shake'?e.tree===value.tree&&e.cycle===value.cycle:e.id===value.id));
  }
  async saveCoastVisit(value,draft,expectedRevision){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('セーブが終わるまで待ってね。');
    await this.saveAdventure('visit',value,draft,expectedRevision);return this.ledger.world.coastVisits.islands[value.island];
  }
  async receiveSailingAwards(awards,draft,expectedRevision){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('セーブが終わるまで待ってね。');
    await this.saveAdventure('supplies',awards,draft,expectedRevision);return this.ledger.world.coastRewards;
  }
  async saveCoastRig(action,draft,expectedRevision){
    if(this.mode!=='live'||!this.ready||this.blocked||this.busy)throw Error('セーブが終わってから、もう一度ためそう。');
    // A stale/invalid shop approach is an action error, not a corrupt save.
    // Reject it before starting a protected write, and retain the world's state.
    coastRigAccess(draft,action);
    await this.saveAdventure('rig',action,draft,expectedRevision);return this.world.coastRig;
  }
  async saveCoastForage(action,draft,expectedRevision,id){
    if(this.mode!=='live'||this.store?.name!==LIVE_WORLD_DB||!this.ready||this.blocked||this.busy)throw Error('セーブが終わってから、もう一度ためそう。');
    const prior=this.ledger.events.find(e=>e.id===id),frozen=structuredClone(action);frozen.at=prior?.kind==='coast'?prior.action.at:Math.max(Date.now(),this.coastForage.lastAt);validateCoastAction(frozen);
    if(prior){if(canonical(prior)!==canonical({kind:'coast',id,action:frozen}))throw Error('同じ受取番号の中身が違うよ。');return this.coastForage;}
    else{if(this.ledger.revision!==expectedRevision)throw Error('別のセーブが進んだよ。もう一度ためそう。');assertCoastAccess(draft,frozen);applyCoastEvent(L.projectCoastForage(this.ledger),{kind:'coast',id,action:frozen},this.constructionTransferProfileId);}
    await this.enqueueDraft(draft,async(s,current)=>{
      const generation=this.generation,raw=this.raw.current,result=await runWorldSaveTask('prepare-coast',{ledger:s,action:frozen,draft:current,expectedRevision,id}),soil=s.world.constructionTransport?.work?.frame.soil;
      preparedTransportSaves.set(result.ledger,{...result,base:s,generation,raw,exactSoil:result.exactSoil===true&&isCapturedConstructionJson(soil),confirmedSoil:soil});return result.ledger;
    });return this.coastForage;
  }
  get constructionHighBuild(){return structuredClone(this.ledger?.world.constructionHighBuild??null);}
  async saveConstructionHighBuild(action,draft,expectedRevision){
    if(this.mode!=='live'||this.store?.name!==LIVE_WORLD_DB||!this.ready||this.blocked||this.busy)throw Error('セーブをたしかめてから、もう一度進もう。');
    const {stampGardenAction,gardenHarvestEvent}=await import('./imasora-construction-garden-harvest.mjs?v=121rh');
    const frozen=stampGardenAction(this.ledger,action);
    if(this.ledger.revision!==expectedRevision)throw Error('別のセーブが進んだよ。もう一度ひらいてね。');
    if(['REEL_EDIT','REEL_UNDO','REEL_GIRDER_PICK','REEL_GIRDER_INSTALL','REEL_GIRDER_RETURN'].includes(frozen.type)){
      // Validate expected gameplay rejections in the worker before entering the
      // durable queue. A blocked placement must not block ordinary autosaving.
      const base=this.ledger,generation=this.generation,raw=this.raw.current;let result;
      this.preparingReel=true;
      try{result=await runWorldSaveTask('prepare-high',{ledger:base,action:frozen,draft,expectedRevision});}finally{this.preparingReel=false;}
      if(this.ledger!==base||this.generation!==generation||this.raw.current!==raw)throw Error('現場が変わったよ。もう一度、同じ場所をえらぼう。');
      await this.enqueueDraft(draft,(s)=>{if(s!==base)throw Error('別のセーブが進んだよ。もう一度ためそう。');const soil=base.world.constructionTransport?.work?.frame.soil;preparedTransportSaves.set(result.ledger,{...result,base,generation,raw,exactSoil:result.exactSoil===true&&isCapturedConstructionJson(soil),confirmedSoil:soil});return result.ledger;});
      return this.constructionHighBuild;
    }
    const {transitionHighWorld,highMaterialCost,highWorldTimber}=await import('./imasora-construction-high-world.mjs?v=121to-reel-share');
    const {assertEntranceDoorClear}=await import('./imasora-construction-building-door-guard.mjs?v=120pv');assertEntranceDoorClear(this.ledger.world,frozen,draft);
    const {assertRoomLayoutWorld}=await import('./imasora-construction-room-layout-guard.mjs?v=120pv');assertRoomLayoutWorld(this.ledger.world,frozen);
    const {assertRoomWalkWorld}=await import('./imasora-construction-room-walk-guard.mjs?v=120pv');const roomContext=assertRoomWalkWorld(this.ledger.world,frozen);
    const candidateHigh=transitionHighWorld(this.ledger.world.constructionHighBuild??null,frozen,roomContext);gardenHarvestEvent(this.ledger,frozen,candidateHigh);if(['SIGN_EDIT','SIGN_UNDO'].includes(frozen.type)){const {assertOutdoorSignsWorld,assertOutdoorSignAction}=await import('./imasora-construction-outdoor-sign-guard.mjs?v=121rh');assertOutdoorSignsWorld({...this.ledger.world,constructionHighBuild:candidateHigh});assertOutdoorSignAction(this.ledger.world,frozen,draft,candidateHigh);}if(['VISIT_PAINT','VISIT_ROOM_PAINT'].includes(frozen.type)||frozen.type==='START'&&frozen.jobType==='DOOR_VISIT'){const {assertHighWorkAccess}=await import('./imasora-construction-high-casting.mjs?v=120pv');assertHighWorkAccess({...this.ledger.world,constructionHighBuild:candidateHigh});}
    const {assertBoardBayRetrofitWorld}=await import('./imasora-construction-board-bay-retrofit-guard.mjs?v=120pv');assertBoardBayRetrofitWorld(this.ledger.world,frozen,candidateHigh);
    const {assertOutdoorPaintBudget}=await import('./imasora-construction-outdoor-paint.mjs?v=120hh');assertOutdoorPaintBudget({...this.ledger.world,constructionHighBuild:candidateHigh});
    if(['GARDEN_EDIT','GARDEN_UNDO'].includes(frozen.type)){const {assertGardenWorld,assertGardenAction}=await import('./imasora-construction-garden-guard.mjs?v=121rh');const {gardenCost,assertGardenMaterials,gardenWaterUsed}=await import('./imasora-construction-garden.mjs?v=121rh');const {gardenEarthTransition}=await import('./imasora-construction-garden-earth.mjs?v=120pv');const world=gardenEarthTransition(this.ledger.world,frozen,draft,candidateHigh);const {usesTruckWater,truckGardenTransfer}=await import('./imasora-construction-truck-garden.mjs?v=121rh');const truckWater=truckGardenTransfer(this.ledger.world,frozen,draft,candidateHigh);if(truckWater)world.constructionWater=truckWater;assertGardenWorld(world);assertGardenAction(this.ledger.world,frozen,draft,candidateHigh);assertGardenMaterials(world);if(!usesTruckWater(frozen)&&gardenWaterUsed(candidateHigh)-gardenWaterUsed(this.ledger.world.constructionHighBuild)>this.constructionStock.stored['mars-water'])throw Error('保管庫の水が足りないよ。建材受取所で受け取ろう。');if(gardenCost(candidateHigh).soil-gardenCost(this.ledger.world.constructionHighBuild).soil>this.constructionStock.stored['mars-soil'])throw Error('土が足りないよ。建材受取所で受け取ろう。');}
    if(['LIGHT_EDIT','LIGHT_UNDO'].includes(frozen.type)){const {assertLightsWorld,assertLightAction}=await import('./imasora-construction-lights-guard.mjs?v=120pv');const {assertGardenMaterials}=await import('./imasora-construction-garden.mjs?v=121rh');const world={...this.ledger.world,constructionHighBuild:candidateHigh};assertLightsWorld(world);assertLightAction(this.ledger.world,frozen,draft,candidateHigh);assertGardenMaterials(world);}
    const extraTimber=highWorldTimber(candidateHigh)-highWorldTimber(this.ledger.world.constructionHighBuild);if(extraTimber>this.constructionStock.stored['mars-timber'])throw Error('木材が足りないよ。建材受取所で受け取ろう。');
    if(frozen.type==='PLACE'&&this.constructionStock.stored['mars-timber']<highMaterialCost(frozen.blueprint))throw Error('この形をつくる木材が足りないよ。受取所で受け取ろう。');
    await this.enqueueDraft(draft,async(s,current)=>{
      const generation=this.generation,raw=this.raw.current;
      const result=await runWorldSaveTask('prepare-high',{ledger:s,action:frozen,draft:current,expectedRevision});
      const soil=s.world.constructionTransport?.work?.frame.soil;
      preparedTransportSaves.set(result.ledger,{...result,base:s,generation,raw,exactSoil:result.exactSoil===true&&isCapturedConstructionJson(soil),confirmedSoil:soil});
      return result.ledger;
    });
    return this.constructionHighBuild;
  }
  async transferConstructionKit(action,draft,expectedRevision){
    if(this.mode!=='live'||this.store?.name!==LIVE_WORLD_DB||!this.ready||this.blocked||this.busy)throw Error('セーブをたしかめてから、もう一度進もう。');
    const frozen=structuredClone(action);L.transferConstructionKit(this.ledger,frozen,structuredClone(draft),expectedRevision);
    await this.enqueueDraft(draft,async(s,current)=>{
      const generation=this.generation,raw=this.raw.current,result=await runWorldSaveTask('prepare-kit-transfer',{ledger:s,action:frozen,draft:current,expectedRevision}),soil=s.world.constructionTransport?.work?.frame.soil;
      preparedTransportSaves.set(result.ledger,{...result,base:s,generation,raw,exactSoil:result.exactSoil===true&&isCapturedConstructionJson(soil),confirmedSoil:soil});return result.ledger;
    });
    return this.readConstructionVehicleWork('timber');
  }
  async unpackConstructionBeam(partId,id,draft,expectedRevision){
    if(this.mode!=='live'||this.store?.name!==LIVE_WORLD_DB||!this.ready||this.blocked||this.busy)throw Error('セーブをたしかめてから、もう一度進もう。');
    const base=this.ledger,generation=this.generation,raw=this.raw.current,snapshot=structuredClone(draft);let result;this.preparingTimber=true;
    try{result=await runWorldSaveTask('prepare-beam-unpack',{ledger:base,partId,id,draft:snapshot,expectedRevision});}finally{this.preparingTimber=false;}
    if(this.ledger!==base||this.generation!==generation||this.raw.current!==raw)throw Error('現場が変わったよ。もう一度、角材をえらぼう。');
    if(result.unchanged)return this.readConstructionVehicleWork('timber');
    await this.enqueueDraft(draft,s=>{if(s!==base)throw Error('別のセーブが進んだよ。もう一度ためそう。');const soil=base.world.constructionTransport?.work?.frame.soil;preparedTransportSaves.set(result.ledger,{...result,base,generation,raw,exactSoil:result.exactSoil===true&&isCapturedConstructionJson(soil),confirmedSoil:soil});return result.ledger;});
    return this.readConstructionVehicleWork('timber');
  }
  async saveConstructionTimber(work,draft,expectedRevision,groundPass=null){
    if(this.mode==='readonly')throw Error('貸出・表示確認の木材を本体へ保存できません。');
    if(!this.ready||this.blocked||this.busy)throw Error('保存処理を確認してから木材作業を保存してください。');
    if(draft?.map!=='construction')throw Error('工事現場の作業として保存してください。');
    const next=structuredClone(work),base=this.ledger,via=groundPass===null?null:structuredClone(groundPass);
    if(this.transportWork&&(this.#backgroundSave()||worldSaveCandidateNeedsWorker(base,this.backgroundSaveMinimumChars))){
      const generation=this.generation,raw=this.raw.current;
      const soil=base.world.constructionTransport?.work?.frame.soil;
      const checkHead=()=>{
        if(this.ledger!==base||this.generation!==generation||this.raw.current!==raw)
          throw Error('クレーンの保存を準備中に現場が変わりました。現在の位置から保存し直してください。');
      };
      const prepare=async snapshot=>{
        const result=await runWorldSaveTask('prepare-timber',{ledger:base,work:next,draft:snapshot,expectedRevision,groundPass:via});
        checkHead();
        preparedTransportSaves.set(result.ledger,{...result,base,generation,raw,
          exactSoil:result.exactSoil===true&&isCapturedConstructionJson(soil),confirmedSoil:soil});
        return result.ledger;
      };
      let captured;
      this.preparingTimber=true;
      try{
        captured=this.draftGuard?await this.draftGuard.consumeAsync(draft,prepare):
          {token:null,prepared:await prepare(structuredClone(draft))};
      }finally{this.preparingTimber=false;}
      await this.enqueue(s=>{
        checkHead();
        return captured.prepared;
      },{draftToken:captured.token});
      return this.readConstructionVehicleWork('timber');
    }
    await this.enqueueDraft(draft,(s,_snapshot,prepared)=>{
      if(s!==base)throw Error('クレーンの保存が更新されました。');
      return prepared;
    },{prepare:snapshot=>L.saveConstructionTimberDraft(base,next,snapshot,expectedRevision,via)});
    return this.readConstructionVehicleWork('timber');
  }
  async receiveConstruction(offer,quantity,id,context,draft){
    if(this.mode==='readonly')throw Error('この確認画面では受取保存を行いません。');
    if(!this.ready||this.blocked||this.busy)throw Error('保存処理が終わってから受け取ってください。');
    const place=structuredClone(context),snapshot=structuredClone(draft);
    if(snapshot.map!==place?.map||snapshot.position?.x!==place?.position?.x||snapshot.position?.z!==place?.position?.z)throw Error('現在地が一致しません。');
    // Expected refusals (empty stock / wrong location) do not block all world saves.
    const checked=L.receiveConstructionMaterial(this.ledger,offer,quantity,id,place);
    if(checked===this.ledger)return this.constructionStock;
    L.saveLinkedWorldDraft(checked,snapshot);
    await this.enqueueDraft(draft,(s,current)=>L.saveLinkedWorldDraft(L.receiveConstructionMaterial(s,offer,quantity,id,place),current));
    return this.constructionStock;
  }
  async receiveConstructionPackTrial(packet,context){
    if(!this.canReceiveConstructionPackTrial())throw Error('通常の工事現場保存でだけ建築ポイントを受け取れます。');
    if(!this.ready||this.blocked)throw Error('保存を確認するまで受取できません。');
    const payload=structuredClone(packet),place=structuredClone(context);
    // Reject invalid files and wrong-place attempts before they can enter the
    // shared persistence queue and block unrelated world saves.
    const checked=L.receiveConstructionPackTrial(this.ledger,payload,place);
    if(checked===this.ledger)return this.constructionPackTrialStock;
    return this.enqueue(s=>L.receiveConstructionPackTrial(s,payload,place));
  }
  prepareConcreteTravelSave(action,expectedRevision,draft,workPlatform){
    if(action?.type!=='FREE_MOVE'||!this.transportWork||!this.ready||this.blocked||this.busy)return null;
    const base=this.ledger,generation=this.generation,raw=this.raw.current;
    const payload=structuredClone(action),scene=structuredClone(draft),platform=structuredClone(workPlatform);
    const compactSoil=isCapturedConstructionJson(base.world.constructionTransport?.work?.frame.soil);
    const token={};
    const task=runWorldSaveTask('prepare-concrete-travel',{raw,action:payload,expectedRevision,draft:scene,platform,compactSoil}).catch(()=>null);
    concreteTravelPreviews.set(token,{base,generation,raw,action:payload,expectedRevision,scene,platform,task});
    return token;
  }
  async saveConstructionConcreteProject(action,expectedRevision,draft,toolReceipt=null,workPlatform=undefined,travelPreparation=null){
    if(!this.canWriteConstructionProfileProject())throw Error('通常プロフィールまたは隔離施工プロフィールでだけ施工状態を保存できます。');
    if(!this.ready||this.blocked||this.busy)throw Error('保存や作業を確認してから施工状態を更新してください。');
    const payload=structuredClone(action),snapshot=structuredClone(draft),platform=workPlatform===undefined?undefined:structuredClone(workPlatform);
    if(snapshot?.map!=='construction')throw Error('工事現場でだけ施工状態を保存できます。');
    // Borrowed preview tools stay in their explicit preview. Normal play needs
    // received tools before animation receipts can authorize a hand operation.
    if(!this.constructionProjectPreview&&requiredStarterTool(payload))assertStarterTool(this.constructionToolkit,payload);
    if(['PLACE_FORMWORK','LOAD_BUCKET','POUR','FINISH_SURFACE'].includes(payload.type))assertConstructionToolReceipt(payload.type,toolReceipt);
    else if(payload.type===SUPPORTED_WORK_MOVE)assertSupportedWorkMoveReceipt(this.constructionConcreteProject,payload,expectedRevision,toolReceipt);
    else if(FOUNDATION_ACTIONS.has(payload.type))assertFoundationReceipt(this.constructionConcreteProject,payload,expectedRevision,toolReceipt,true);
    else if(FREE_CONTACT_ACTIONS.has(payload.type))assertFreeReceipt(payload,this.constructionConcreteProject,expectedRevision,toolReceipt);
    else if(FREE_VEHICLE_ACTIONS.has(payload.type))assertVehicleReceipt(payload,this.constructionConcreteProject,expectedRevision,toolReceipt);
    else if(PIPE_ACTIONS.has(payload.type))assertPipeReceipt(payload,this.constructionConcreteProject,expectedRevision,toolReceipt);
    else if(toolReceipt!==null)throw Error('施工操作に不要な道具接触記録を受け取りました。');
    if(payload.type==='FREE_MOVE'&&this.transportWork){
      // Keep the same receipt and atomic write. Check and encode the exact
      // transaction off the rendering thread before entering the queue.
      const base=this.ledger,generation=this.generation,raw=this.raw.current;
      const soil=base.world.constructionTransport?.work?.frame.soil;
      const compactSoil=isCapturedConstructionJson(soil);
      const preview=concreteTravelPreviews.get(travelPreparation);
      concreteTravelPreviews.delete(travelPreparation);
      const prepare=async current=>{
        let result=null;
        if(preview?.base===base&&preview.generation===generation&&preview.raw===raw&&preview.expectedRevision===expectedRevision&&
          sameConstructionRecordValue(preview.action,payload)&&sameConstructionRecordValue(preview.platform,platform)&&
          sameConstructionRecordValue(preview.scene,{...current,updatedAt:preview.scene.updatedAt})){
          // The save was prepared during animation. Only adopt it for the
          // same scene after its live contact receipt and current draft pass.
          result=await preview.task;
        }
        result??=await runWorldSaveTask('prepare-concrete-travel',{raw,action:payload,expectedRevision,draft:current,platform,compactSoil});
        if(this.ledger!==base||this.generation!==generation||this.raw.current!==raw)throw Error('走行中に別のセーブが進みました。古い位置で上書きしません。');
        if(result.unchanged)return base;
        preparedTransportSaves.set(result.ledger,{...result,base,generation,raw,exactSoil:result.exactSoil===true&&compactSoil,confirmedSoil:soil});
        return result.ledger;
      };
      let captured;
      this.preparingConcreteTravel=true;
      try{captured=this.draftGuard?await this.draftGuard.consumeAsync(draft,prepare):{token:null,prepared:await prepare(snapshot)};}
      finally{this.preparingConcreteTravel=false;}
      await this.enqueue(s=>{if(s!==base)throw Error('受理後に走行した車のセーブが変わりました。');return captured.prepared;},{draftToken:captured.token});
      return this.constructionConcreteProject;
    }
    L.applyConstructionProfileProject(this.ledger,payload,expectedRevision,snapshot,platform);
    await this.enqueueDraft(draft,(s,current)=>L.applyConstructionProfileProject(s,payload,expectedRevision,current,platform));
    return this.constructionConcreteProject;
  }
  async saveConstructionWorkPlatform(record,expectedRevision,draft){
    if(!this.canWriteConstructionProfileProject())throw Error('この画面では作業台を保存できません。');
    if(!this.ready||this.blocked||this.busy)throw Error('保存を確認してから作業台を更新してください。');
    if(draft?.map!=='construction')throw Error('工事現場でだけ作業台を保存できます。');
    const platform=structuredClone(record),snapshot=structuredClone(draft);
    L.saveConstructionWorkPlatform(this.ledger,platform,snapshot,expectedRevision);
    await this.enqueueDraft(draft,(s,current)=>L.saveConstructionWorkPlatform(s,platform,current,expectedRevision));
    return this.constructionWorkPlatform;
  }
  settle(id,{cancel=false}={}){return this.enqueue(s=>L.settleLinkedOrder(s,id,{cancel}));}
  export(){return L.packWorldPurchaseLedger(this.ledger);}
  exportRecovery(){return JSON.stringify({scope:'world-save-recovery-readonly',committed:this.raw,pending:this.jobs.map(j=>({expected:j.expected,packet:j.packet})),legacy:this.mode==='live'?this.readLegacy():null,mapResetPoints:structuredClone(this.mapResetPoints)},null,2);}
}

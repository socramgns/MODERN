'use strict';
/* Real coordinator, catalogue validator, WebCrypto and update-store transactions.
 * Two VM tabs share an explicit IndexedDB double. Format operations are outside
 * these fixtures; native browser persistence has separate delivered-HTML tests. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const {harness,fakeIndexedDB,payloadFor}=require('./catalog_runtime_updates.cjs');
const ROOT=path.resolve(__dirname,'..'),copy=structuredClone;
const read=name=>fs.readFileSync(path.join(ROOT,name),'utf8');
const SOURCE=read('src/app/updates.js');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const records=db=>copy([...db.records()]);
const ids=h=>Array.from(h.C.rawRows(),row=>row[0]);

async function coordinator(h){
 h.W.YGO_UPDATE_POLICY={automatic:false};
 h.W.YGOFormats={ready:Promise.resolve(),policies:{tcg:{},ocg:{},goat:{}},
  restore:async()=>({pass:true}),freshness:()=>({status:'FORMAT_NOT_REQUESTED_BY_THIS_FIXTURE'}),keyOf:value=>value};
 vm.runInContext(SOURCE,h.ctx,{filename:'updates.js'});
 assert.equal(await h.W.YGOUpdates.ready,true);
 return h.W.YGOUpdates;
}
function backup(h,catalogue=payloadFor(h.C.rawRows(),h.manifest),baseCatalogueHash=h.W.YGO_BUILD_MANIFEST.catalogSha256){
 const body={schema:'ygo-analyzer-update-backup/v1',exportedAt:'2026-12-02T00:00:00Z',
  application:{buildId:'EXPLICIT_SYNTHETIC_TRANSPORT_FIXTURE',revision:'R27'},baseCatalogueHash,
  catalogue:copy(catalogue),formats:[],settings:{automatic:false},officialSourceCertified:false};
 return {...body,integrity:{algorithm:'SHA-256',encoding:'JSON.stringify/UTF-8',sha256:hash(body)}};
}
function extended(h,id=20){
 const next=copy(h.C.rawRows());
 next.push([id,'Synthetic other-tab identity '+id,'Synthetic exact-ID technical row',17,16,1,'cards.cdb',1,500,500,1,'0',3,0,0]);
 return payloadFor(next,h.manifest);
}
function conflict(result){
 assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RECOVERY_CONFLICT');
 assert.equal(result.recoveryConflict,true);assert.equal(result.previousPreserved,true);
 assert.equal(result.recoveredCurrent,true);assert.equal(result.operationError,'UPDATE_STORAGE_STALE_CONTEXT');
}

(async()=>{
 const tests=[];
 async function test(name,fn){try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}}
 await test('A stale tab cannot replace another tab catalogue or settings, and reloads the preserved newer identity',async()=>{
  const db=fakeIndexedDB(),a=await harness({indexedDB:db}),b=await harness({indexedDB:db}),u=await coordinator(a),old=backup(a);
  assert.equal((await b.C.installRuntimeSnapshot(extended(b))).pass,true);
  await b.S.commit('settings',{automatic:true});const before=records(db);
  assert(!ids(a).includes(20));assert.equal((await u.validateBackup(old)).pass,true);
  conflict(await u.importBackup(old));assert.deepEqual(records(db),before);
  assert(ids(a).includes(20));assert.equal(u.status().automatic,true);assert.equal(u.isPublishing,false);
 });
 await test('The prevalidation hash rejects a same-tab install that synchronizes memory and durable state during validation',async()=>{
  const a=await harness(),u=await coordinator(a),old=backup(a),actual=a.C;let once=true,before;
  a.W.YGODataCatalog={...actual,validateRuntimeSnapshot:async(...args)=>{
   const checked=await actual.validateRuntimeSnapshot(...args);
   if(once){once=false;assert.equal(checked.pass,true);assert.equal((await actual.installRuntimeSnapshot(extended(a))).pass,true);before=records(a.indexedDB);}
   return checked;
  }};
  conflict(await u.importBackup(old));assert.equal(once,false);assert.deepEqual(records(a.indexedDB),before);assert(ids(a).includes(20));
 });
 await test('The existing CAS rejects another tab write after the captured catalogue load without compensating over it',async()=>{
  const db=fakeIndexedDB(),a=await harness({indexedDB:db}),b=await harness({indexedDB:db}),u=await coordinator(a),old=backup(a),store=a.S;
  let once=true,before;
  a.W.YGOUpdateStore={...store,load:async channel=>{
   const saved=await store.load(channel);
   if(once&&channel==='catalogue'){once=false;assert.equal((await b.C.installRuntimeSnapshot(extended(b))).pass,true);before=records(db);}
   return saved;
  }};
  conflict(await u.importBackup(old));assert.equal(once,false);assert.deepEqual(records(db),before);assert(ids(a).includes(20));
 });
 await test('A synchronized runtime import and a deliberate null-base reset remain available',async()=>{
  const a=await harness(),u=await coordinator(a);
  assert.equal((await a.C.installRuntimeSnapshot(extended(a))).pass,true);
  const old=backup(a);assert.equal((await u.importBackup(old)).pass,true);assert(ids(a).includes(20));
  const reset=backup(a,null);assert.equal((await u.importBackup(reset)).pass,true);
  assert.equal(a.C.runtimeSnapshot(),null);assert(!ids(a).includes(20));assert.equal((await a.S.load('catalogue')).current,null);
 });
 await test('A synchronized current-build base reference is normalized before importing a runtime snapshot',async()=>{
  const a=await harness(),u=await coordinator(a),marker={schema:'ygo-embedded-catalogue-reference/v1',cardsSha256:a.manifest.cardsSha256};
  await a.S.commit('catalogue',marker);const result=await u.importBackup(backup(a));
  assert.equal(result.pass,true);assert.equal(result.status,'BACKUP_RESTORED');assert.equal(a.C.status().runtimeActive,true);
 });
 await test('Unknown or unbound legacy base references are rejected before writes rather than treated as the active base',async()=>{
  for(const digest of ['f'.repeat(64),'cc265022039bba09fc31e8e3a48afb0030e5a81cab0c30c386843fcd75e1cba6']){
   const a=await harness(),u=await coordinator(a);await a.S.commit('catalogue',{schema:'ygo-embedded-catalogue-reference/v1',cardsSha256:digest});
   const before=records(a.indexedDB);conflict(await u.importBackup(backup(a)));assert.deepEqual(records(a.indexedDB),before);
  }
 });
 await test('A verified previous snapshot can be used after a corrupt current envelope without losing its durable history',async()=>{
  const a=await harness(),first=payloadFor(a.rows,a.manifest);
  assert.equal((await a.C.installRuntimeSnapshot(first)).pass,true);
  const next=copy(a.rows);next[0][8]=1100;assert.equal((await a.C.installRuntimeSnapshot(payloadFor(next,a.manifest))).pass,true);
  a.indexedDB.records().get('catalogue').current.sha256='0'.repeat(64);
  assert.equal((await a.C.restoreRuntimeSnapshot()).pass,true);assert.equal(a.C.rawRows()[0][8],1000);
  const before=await a.S.load('catalogue');assert(before.issues.some(issue=>issue.slot==='current'));
  const u=await coordinator(a);assert.equal((await u.importBackup(backup(a,first))).pass,true);
  const saved=await a.S.load('catalogue');assert.equal(saved.issues.length,0);assert.equal(saved.revision,before.revision+1);
  assert.equal(saved.current.manifest.cardsSha256,first.manifest.cardsSha256);assert.equal(saved.previous.manifest.cardsSha256,first.manifest.cardsSha256);
 });
 const rows=JSON.parse(read('src/data/cards.json')),manifest=JSON.parse(read('src/data/catalog-manifest.json'));
 await test('Only the bound R27 review can normalize its exact R26 embedded-base reference',async()=>{
  const a=await harness({rows,manifest}),u=await coordinator(a),history=a.C.historicalStatisticsStatus();
  assert.equal(history.status,'BUILD_BOUND_EXACT_ID_TYPE_STATISTICS_REVIEW');assert.equal(history.recordCount,48);
  await a.S.commit('catalogue',{schema:'ygo-embedded-catalogue-reference/v1',cardsSha256:history.baselineCatalogueSha256});
  const originalBase=backup(a,null,history.baselineCatalogueSha256);
  assert.equal((await u.importBackup(originalBase)).pass,true);assert.equal(a.C.runtimeSnapshot(),null);
  assert.equal(a.C.status().unknownMonsterStats,3);assert.equal(a.C.historicalStatisticsStatus().currentlyApplied,48);
 });
 await test('A synchronized R26 full runtime backup still preserves its original NULL statistics until a later reviewed install',async()=>{
  const a=await harness({rows,manifest}),u=await coordinator(a),history=a.C.historicalStatisticsStatus(),original=a.C.historicalBaselineSnapshot().rows;
  const old=payloadFor(original,manifest);delete old.manifest.historicalStatistics;
  const value=backup(a,old,history.baselineCatalogueSha256);
  assert.equal((await u.importBackup(value)).pass,true);assert.equal(a.C.status().unknownMonsterStats,51);
  assert.equal(a.C.historicalStatisticsStatus().currentlyApplied,0);
  assert.equal((await a.C.installRuntimeSnapshot(payloadFor(rows,manifest))).pass,true);
  assert.equal(a.C.status().unknownMonsterStats,3);assert.equal(a.C.historicalStatisticsStatus().currentlyApplied,48);
 });
 const report={schema:'ygo-backup-stale-tabs-tests/v1',pass:tests.every(row=>row.pass),groups:tests.length,
  sourceSha256:createHash('sha256').update(SOURCE).digest('hex'),scope:'REAL_COORDINATOR_CATALOGUE_STORE_AND_WEBCRYPTO_WITH_SHARED_INDEXEDDB_DOUBLE_FORMATS_NOT_REQUESTED',tests};
 fs.writeFileSync(path.join(ROOT,'tests/backup-stale-tabs-results.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

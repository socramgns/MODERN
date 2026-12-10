/* Actual coordinator, catalogue, formats and durable store modules. Synthetic
 * restriction declarations and the shared serialized IndexedDB double provide
 * Node fault injection coverage; these checks do not claim browser coverage. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createHash}=require('node:crypto');
const {harness:catalogueHarness,fakeIndexedDB}=require('./catalog_runtime_updates.cjs');
const {harness:formatHarness,fixture,seal,channels,NOW,TestDate,gate}=require('./traditional_updates_r29.cjs');
const ROOT=path.resolve(__dirname,'..'),copy=structuredClone,plain=value=>JSON.parse(JSON.stringify(value));
const read=file=>fs.readFileSync(path.join(ROOT,file),'utf8'),hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sources=Object.fromEntries(['update-store','formats','updates','catalog'].map(name=>[name,read('src/app/'+name+'.js')]));
const records=h=>copy([...h.indexedDB.records()]);
async function harness(options={}){
 const h=await catalogueHarness(options);h.ctx.Date=TestDate;
 h.W.BANLIST_PROFILES=copy(options.profiles||{tcg:fixture(),tcgTraditional:fixture('A',{format:'tcgTraditional'})});
 h.W.navigator={onLine:true};h.ctx.CustomEvent=class{constructor(type,options={}){this.type=type;this.detail=options.detail;}};h.W.CustomEvent=h.ctx.CustomEvent;h.W.YGO_UPDATE_POLICY={automatic:false};
 vm.runInContext(sources.formats,h.ctx,{filename:'formats.js'});await h.W.YGOFormats.ready;
 vm.runInContext(sources.updates,h.ctx,{filename:'updates.js'});assert.equal(await h.W.YGOUpdates.ready,true);
 h.F=h.W.YGOFormats;h.U=h.W.YGOUpdates;h.events.length=0;return h;
}
async function pair(version='B'){
 const h=await formatHarness();const installed=await h.F.installSnapshot('tcg',fixture(version),{managed:true,now:NOW,persist:false});assert.equal(installed.pass,true,installed.error);
 return channels.map(channel=>({format:channel.slice(8),snapshot:h.F.getSnapshot(channel.slice(8)),metadata:{checkedAt:new Date(NOW).toISOString(),lastStatus:'SUCCESS'}}));
}
function resign(value){const body=copy(value);delete body.integrity;return{...body,integrity:{algorithm:'SHA-256',encoding:'JSON.stringify/UTF-8',sha256:hash(body)}};}
function backup(h,formats=[]){return resign({schema:'ygo-analyzer-update-backup/v1',exportedAt:new Date(NOW).toISOString(),application:{buildId:'SYNTHETIC_R29_BACKUP_TRANSPORT',revision:'R29'},baseCatalogueHash:h.W.YGO_BUILD_MANIFEST.catalogSha256,catalogue:null,formats:copy(formats),settings:{automatic:false},officialSourceCertified:false});}
function coherent(h,version){const parent=h.F.getSnapshot('tcg'),child=h.F.getSnapshot('tcgTraditional');assert.equal(h.F.validateTraditionalDerivation(child,parent).pass,true);if(version)assert.equal(parent.version,version);assert.equal(child.derivation.identity,parent.identity);assert.equal(child.data[0].max,1);assert.equal(child.data[0].status,'Limited');assert.equal(child.data[1].max,1);assert.equal(child.data[2].max,2);return[parent,child];}
async function install(h,version='B'){const result=await h.F.installSnapshot('tcg',fixture(version),{managed:true,now:NOW});assert.equal(result.pass,true,result.error);return result;}
function reject(result,error){assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_REJECTED');assert.equal(result.error,error);assert.equal(result.previousPreserved,true);}
function conflict(result){assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RECOVERY_CONFLICT');assert.equal(result.operationError,'UPDATE_STORAGE_STALE_CONTEXT');assert.equal(result.previousPreserved,true);assert.equal(result.recoveryConflict,true);assert.equal(result.recoveredCurrent,true);}

async function run(){const tests=[];async function test(name,fn){try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}}
 await test('A legacy TCG-only backup atomically imports catalogue, settings and the complete derived pair before format events',async()=>{
  let importing=false,observations=0;const h=await harness({onEvent(event,W){if(!importing||event.type!=='ygo-format-snapshot-updated')return;const parent=W.YGOFormats.getSnapshot('tcg'),child=W.YGOFormats.getSnapshot('tcgTraditional');assert.equal(W.YGOFormats.validateTraditionalDerivation(child,parent).pass,true);assert.equal(parent.version,'B');assert.equal(W.YGOUpdateStore.status().durable,true);for(const value of [parent,child]){assert.equal(h.indexedDB.records().get('formats:'+value.format).current.payload.identity,value.identity);assert.equal(W.BANLIST_PROFILES[value.format].version,'B');}assert.equal(W.YGOFormats.freshness('tcgTraditional',{now:NOW}).stale,true);observations++;}});
  const baseline=coherent(h,'A'),candidate=seal(h.F,fixture('B')),value=backup(h,[{format:'tcg',snapshot:candidate}]);assert.equal((await h.U.validateBackup(value)).pass,true);
  importing=true;const result=await h.U.importBackup(value);importing=false;assert.equal(result.pass,true,JSON.stringify(result));assert.equal(result.status,'BACKUP_RESTORED');assert.equal(observations,2);const installed=coherent(h,'B');
  assert.deepEqual([...h.indexedDB.records().keys()].sort(),['catalogue','settings',...channels].sort());assert.equal((await h.S.load('catalogue')).current,null);assert.equal((await h.S.load('settings')).current.automatic,false);
  for(let i=0;i<2;i++){const stored=await h.S.load(channels[i]),record=h.indexedDB.records().get(channels[i]);assert.equal(stored.current.identity,installed[i].identity);assert.equal(stored.previous.identity,baseline[i].identity);assert.equal(record.previous.sha256,hash(baseline[i]));}
 });
 await test('First backup install retains complete embedded parent and child history for coordinated rollback and reload',async()=>{
  const h=await harness(),baseline=coherent(h,'A');assert.equal((await h.U.importBackup(backup(h,[{format:'tcg',snapshot:seal(h.F,fixture('B'))}]))).pass,true);
  const rolled=await h.U.rollbackFormat('tcg');assert.equal(rolled.pass,true,rolled.error);assert.deepEqual(plain(rolled.relatedFormats),['tcg','tcgTraditional']);assert.deepEqual(coherent(h,'A'),baseline);
  const reloaded=await harness({indexedDB:h.indexedDB});assert.deepEqual(coherent(reloaded,'A'),baseline);
 });
 await test('An explicitly imported standalone Traditional declaration remains independent during a later TCG-only import',async()=>{
  const h=await harness(),parent=seal(h.F,fixture('B')),standalone=seal(h.F,fixture('B',{format:'tcgTraditional'}));assert.equal('derivation'in standalone,false);
  assert.equal((await h.U.importBackup(backup(h,[{format:'tcg',snapshot:parent},{format:'tcgTraditional',snapshot:standalone}]))).pass,true);
  const childBefore=copy(h.indexedDB.records().get(channels[1]));assert.equal('derivation'in h.F.getSnapshot('tcgTraditional'),false);
  assert.equal((await h.U.importBackup(backup(h,[{format:'tcg',snapshot:seal(h.F,fixture('C'))}]))).pass,true);assert.equal(h.F.getSnapshot('tcg').version,'C');assert.deepEqual(h.indexedDB.records().get(channels[1]),childBefore);assert.equal(h.F.getSnapshot('tcgTraditional').identity,standalone.identity);
  const exported=await h.U.exportBackup();assert.equal((await h.U.validateBackup(exported)).pass,true);assert.equal('derivation'in exported.formats.find(row=>row.format==='tcgTraditional').snapshot,false);const reloaded=await harness({indexedDB:h.indexedDB});assert.equal(reloaded.F.getSnapshot('tcg').version,'C');assert.equal(reloaded.F.getSnapshot('tcgTraditional').identity,standalone.identity);assert.deepEqual(reloaded.indexedDB.records().get(channels[1]),childBefore);
 });
 await test('A resigned marked child without its parent is rejected by pure validation and import before any write',async()=>{
  const h=await harness(),rows=await pair(),value=backup(h,[rows[1]]),before=records(h),snapshots=coherent(h,'A');
  reject(await h.U.validateBackup(value),'DERIVATION_PARENT_REQUIRED');reject(await h.U.importBackup(value),'DERIVATION_PARENT_REQUIRED');assert.deepEqual(records(h),before);assert.deepEqual(coherent(h),snapshots);assert.equal(h.events.length,0);
 });
 await test('Individually valid and resigned snapshots from different parent generations cannot form a pair',async()=>{
  const h=await harness(),b=await pair('B'),c=await pair('C'),value=backup(h,[c[0],b[1]]),before=records(h);
  for(const row of value.formats)assert.equal(h.F.validateSnapshot(row.format,row.snapshot,{requireIdentity:true}).pass,true);
  reject(await h.U.validateBackup(value),'DERIVATION_PARENT_MISMATCH');reject(await h.U.importBackup(value),'DERIVATION_PARENT_MISMATCH');assert.deepEqual(records(h),before);coherent(h,'A');
 });
 await test('A matching derivation marker cannot hide resigned row, source, date or version transformations',async()=>{
  const h=await harness(),original=await pair('B'),before=records(h),attacks=[
   child=>{child.data[0].max=2;child.data[0].status='Semi-Limited';},child=>{child.data.pop();},child=>{child.source='https://example.org/forged-source';},child=>{child.effectiveDate='2026-10-18';},child=>{child.version='forged-version';}
  ];
  for(const attack of attacks){const rows=copy(original);attack(rows[1].snapshot);rows[1].snapshot=seal(h.F,rows[1].snapshot,'tcgTraditional');assert.equal(rows[1].snapshot.derivation.identity,rows[0].snapshot.identity);assert.equal(h.F.validateSnapshot('tcgTraditional',rows[1].snapshot,{requireIdentity:true}).pass,true);const value=backup(h,rows);reject(await h.U.validateBackup(value),'DERIVATION_PARENT_MISMATCH');reject(await h.U.importBackup(value),'DERIVATION_PARENT_MISMATCH');assert.deepEqual(records(h),before);}
  coherent(h,'A');assert.equal(h.events.length,0);
 });
 await test('An unresigned backup-body mutation is rejected without changing either format or any durable channel',async()=>{
  const h=await harness(),value=backup(h,await pair('B')),before=records(h);value.settings.automatic=true;reject(await h.U.importBackup(value),'BACKUP_DIGEST_MISMATCH');assert.deepEqual(records(h),before);coherent(h,'A');
 });
 await test('A valid complete pair imports and exports while resetting both inherited freshness receipts across reload',async()=>{
  const h=await harness();await install(h,'B');assert.equal(h.F.freshness('tcgTraditional',{now:NOW}).stale,false);
  const value=backup(h,await pair('C'));assert.equal((await h.U.validateBackup(value)).pass,true);const result=await h.U.importBackup(JSON.stringify(value));assert.equal(result.pass,true,JSON.stringify(result));coherent(h,'C');
  for(const format of ['tcg','tcgTraditional']){const state=h.F.freshness(format,{now:NOW});assert.equal(state.checkedAt,null);assert.equal(state.stale,true);assert.equal((await h.S.load('formats:'+format)).meta.lastStatus,'BACKUP_IMPORTED_RECHECK_REQUIRED');}
  const exported=await h.U.exportBackup();assert.equal((await h.U.validateBackup(exported)).pass,true);assert.equal(exported.formats.length,2);assert.equal(exported.formats.find(row=>row.format==='tcgTraditional').snapshot.derivation.identity,exported.formats.find(row=>row.format==='tcg').snapshot.identity);
  const reloaded=await harness({indexedDB:h.indexedDB});coherent(reloaded,'C');for(const format of ['tcg','tcgTraditional'])assert.equal(reloaded.F.freshness(format,{now:NOW}).stale,true);
 });
 await test('Replaying an imported pair through rollback cannot turn its untrusted checkedAt into a successful recheck',async()=>{
  const h=await harness();assert.equal((await h.U.importBackup(backup(h,await pair('B')))).pass,true);assert.equal(h.F.freshness('tcgTraditional',{now:NOW}).stale,true);
  assert.equal((await h.U.rollbackFormat('tcg')).pass,true);coherent(h,'A');assert.equal((await h.U.rollbackFormat('tcg')).pass,true);coherent(h,'B');
  for(const format of ['tcg','tcgTraditional']){const state=h.F.freshness(format,{now:NOW});assert.equal(state.checkedAt,null);assert.equal(state.stale,true);}
 });
 await test('An ambiguous corrupt child prevents a parent-only backup from overwriting any prior slot',async()=>{
  const h=await harness();await install(h,'B');h.indexedDB.records().get(channels[1]).current.sha256='0'.repeat(64);const before=records(h),snapshots=coherent(h,'B'),value=backup(h,[{format:'tcg',snapshot:seal(h.F,fixture('C'))}]);const result=await h.U.importBackup(value);assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RESTORE_FAILED');assert.match(result.error,/INVALID_DURABLE_SNAPSHOT/);assert.equal(result.previousPreserved,true);assert.deepEqual(records(h),before);assert.deepEqual(coherent(h),snapshots);
 });
 await test('A fully validated incoming pair repairs corrupt current slots while retaining verified history under revision CAS',async()=>{
  for(const channel of channels){const h=await harness();await install(h,'B');const before=await Promise.all(channels.map(key=>h.S.load(key)));h.indexedDB.records().get(channel).current.sha256='0'.repeat(64);const value=backup(h,await pair('C'));assert.equal((await h.U.validateBackup(value)).pass,true);const result=await h.U.importBackup(value);assert.equal(result.pass,true,JSON.stringify(result));coherent(h,'C');
   for(let i=0;i<channels.length;i++){const saved=await h.S.load(channels[i]);assert.equal(saved.revision,before[i].revision+1);assert.equal(saved.issues.length,0);assert.equal(saved.previous.identity,channels[i]===channel?before[i].previous.identity:before[i].current.identity);assert.equal(h.indexedDB.records().get(channels[i]).previous.sha256,hash(saved.previous));}
   assert.equal((await h.S.load('settings')).current.automatic,false);assert.equal((await h.S.load('catalogue')).current,null);
  }
 });
 await test('First-import publication failure restores absent durable currents and the original live embedded pair',async()=>{
  const h=await harness(),baseline=coherent(h,'A'),formats=h.F;let injected=false;
  h.W.YGOFormats={...formats,restore:async(...args)=>{const result=await formats.restore(...args);if(!injected){injected=true;return{...result,pass:false,status:'INJECTED_PUBLICATION_FAILURE'};}return result;}};
  const result=await h.U.importBackup(backup(h,[{format:'tcg',snapshot:seal(h.F,fixture('B'))}]));assert.equal(injected,true);assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RESTORE_FAILED');assert.equal(result.previousPreserved,true);assert.deepEqual(coherent(h,'A'),baseline);
  for(let i=0;i<channels.length;i++){const saved=await h.S.load(channels[i]);assert.equal(saved.current,null);assert.equal(saved.previous,null);assert.equal(h.indexedDB.records().get(channels[i]).previous,null);assert.deepEqual(saved.meta,{});assert.equal(h.W.BANLIST_PROFILES[channels[i].slice(8)].version,'A');}const reloaded=await harness({indexedDB:h.indexedDB});assert.deepEqual(coherent(reloaded,'A'),baseline);
 });
 await test('Failed publication preserves an intentionally unpersisted standalone Traditional and its exact volatile context',async()=>{
  const h=await harness(),standalone=fixture('VOLATILE',{format:'tcgTraditional',effectiveDate:'2005-04-01'});assert.equal((await h.F.installSnapshot('tcgTraditional',standalone,{persist:false,now:NOW})).pass,true);
  const before={parent:h.F.getSnapshot('tcg'),child:h.F.getSnapshot('tcgTraditional'),profiles:copy(h.W.BANLIST_PROFILES),freshness:h.F.freshness('tcgTraditional',{now:NOW})},formats=h.F;assert.equal('derivation'in before.child,false);assert.equal(h.indexedDB.records().size,0);let injected=false;
  h.W.YGOFormats={...formats,restore:async(...args)=>{const result=await formats.restore(...args);if(!injected){injected=true;return{...result,pass:false,status:'INJECTED_PUBLICATION_FAILURE'};}return result;}};
  const result=await h.U.importBackup(backup(h,[{format:'tcg',snapshot:seal(h.F,fixture('B'))}]));assert.equal(injected,true);assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RESTORE_FAILED');assert.equal(result.previousPreserved,true);
  assert.deepEqual(h.F.getSnapshot('tcg'),before.parent);assert.deepEqual(h.F.getSnapshot('tcgTraditional'),before.child);assert.deepEqual(h.W.BANLIST_PROFILES,before.profiles);assert.deepEqual(plain(h.F.freshness('tcgTraditional',{now:NOW})),plain(before.freshness));
  for(const channel of channels)assert.equal((await h.S.load(channel)).current,null);const reloaded=await harness({indexedDB:h.indexedDB});coherent(reloaded,'A');
 });
 await test('Failed publication restores the exact verified Z history, A current and prior metadata across reload',async()=>{
  const h=await harness();await install(h,'Z');await install(h,'A');const originals=await Promise.all(channels.map(channel=>h.S.load(channel))),priorMetadata={priorOnly:'A',nested:{retained:true}};
  await h.S.commitBatch(channels.map((channel,i)=>({channel,payload:originals[i].current,initialPrevious:originals[i].previous,restorePrevious:true,metadata:priorMetadata,replaceMetadata:true})),{expectedRevisions:Object.fromEntries(channels.map((channel,i)=>[channel,originals[i].revision]))});assert.equal((await h.F.restore()).pass,true);
  const before=await Promise.all(channels.map(channel=>h.S.load(channel))),formats=h.F;for(const saved of before){assert.equal(saved.current.version,'A');assert.equal(saved.previous.version,'Z');assert.equal(Object.hasOwn(saved.meta,'lastStatus'),false);}let injected=false,observedImportedOnlyKey=false;
  h.W.YGOFormats={...formats,restore:async(...args)=>{const result=await formats.restore(...args);if(!injected){injected=true;observedImportedOnlyKey=Object.hasOwn((await h.S.load(channels[0])).meta,'lastStatus');return{...result,pass:false,status:'INJECTED_PUBLICATION_FAILURE'};}return result;}};
  const result=await h.U.importBackup(backup(h,[{format:'tcg',snapshot:seal(h.F,fixture('B'))}]));assert.equal(observedImportedOnlyKey,true);assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RESTORE_FAILED');assert.equal(result.previousPreserved,true);coherent(h,'A');
  for(let i=0;i<channels.length;i++){const saved=await h.S.load(channels[i]);assert.deepEqual(saved.current,before[i].current);assert.deepEqual(saved.previous,before[i].previous);assert.deepEqual(saved.meta,before[i].meta);assert.equal(Object.hasOwn(saved.meta,'lastStatus'),false);assert.equal(saved.revision,before[i].revision+2);assert.equal(saved.issues.length,0);assert.equal(h.indexedDB.records().get(channels[i]).previous.sha256,hash(before[i].previous));}
  const reloaded=await harness({indexedDB:h.indexedDB});coherent(reloaded,'A');for(let i=0;i<channels.length;i++){const saved=await reloaded.S.load(channels[i]);assert.deepEqual(saved.current,before[i].current);assert.deepEqual(saved.previous,before[i].previous);assert.deepEqual(saved.meta,before[i].meta);}
 });
 await test('Failure at any later batch put leaves catalogue, parent, child, settings and live snapshots unchanged',async()=>{
  for(const failAtPut of [2,3,4]){const h=await harness();await install(h,'B');await h.S.commit('settings',{automatic:false},{prior:true});await h.S.commit('catalogue',null,{prior:true});const before=records(h),snapshots=coherent(h,'B');h.events.length=0;h.indexedDB.control.failAtPut=failAtPut;
   const result=await h.U.importBackup(backup(h,[{format:'tcg',snapshot:seal(h.F,fixture('C'))}]));assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RESTORE_FAILED');assert.equal(result.previousPreserved,true);assert.deepEqual(records(h),before);assert.deepEqual(coherent(h),snapshots);assert.equal(h.U.status().automatic,false);assert.equal(h.events.filter(event=>event.type==='ygo-format-snapshot-updated').length,0);
  }
 });
 await test('An already stale tab cannot import over another tab pair or settings and reloads the preserved current pair',async()=>{
  const indexedDB=fakeIndexedDB(),a=await harness({indexedDB}),b=await harness({indexedDB}),value=backup(a,[{format:'tcg',snapshot:seal(a.F,fixture('C'))}]);await install(b,'B');await b.S.commit('settings',{automatic:true},{otherTab:true});const before=records(b);
  conflict(await a.U.importBackup(value));assert.deepEqual(records(a),before);coherent(a,'B');assert.equal(a.U.status().automatic,true);
 });
 await test('A competing tab after preparation triggers fixed revision CAS without partial writes or compensation over newer state',async()=>{
  const indexedDB=fakeIndexedDB(),a=await harness({indexedDB}),b=await harness({indexedDB}),value=backup(a,[{format:'tcg',snapshot:seal(a.F,fixture('C'))}]),store=a.S;let before,calls=0;
  a.W.YGOUpdateStore={...store,commitBatch:async(...args)=>{calls++;assert.equal(calls,1);await install(b,'B');await b.S.commit('settings',{automatic:true},{otherTab:true});before=records(b);return store.commitBatch(...args);}};
  conflict(await a.U.importBackup(value));assert.equal(calls,1);assert.deepEqual(records(a),before);coherent(a,'B');assert.equal(a.U.status().automatic,true);
 });
 await test('A newer durable pair wins over compensation and captured volatile fallback after publication failure',async()=>{
  const indexedDB=fakeIndexedDB(),a=await harness({indexedDB}),b=await harness({indexedDB}),formats=a.F,value=backup(a,[{format:'tcg',snapshot:seal(a.F,fixture('C'))}]);let injected=false,before;
  a.W.YGOFormats={...formats,restore:async(...args)=>{const result=await formats.restore(...args);if(!injected){injected=true;assert.equal((await b.F.restore()).pass,true);await install(b,'D');await b.S.commit('settings',{automatic:true},{newer:true});before=records(b);return{...result,pass:false,status:'INJECTED_PUBLICATION_FAILURE'};}return result;}};
  const result=await a.U.importBackup(value);assert.equal(injected,true);assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RECOVERY_CONFLICT');assert.equal(result.recoveryConflict,true);assert.equal(result.recoveredCurrent,true);assert.equal(result.previousPreserved,false);assert.equal(result.recoveryError,'UPDATE_STORAGE_STALE_CONTEXT');assert.deepEqual(records(a),before);coherent(a,'D');assert.equal(a.U.status().automatic,true);
 });
 await test('Repairing a corrupt child still rejects a competing fully valid pair written after its revision capture',async()=>{
  const indexedDB=fakeIndexedDB(),a=await harness({indexedDB});await install(a,'B');const b=await harness({indexedDB}),incoming=backup(a,await pair('C')),competing=backup(b,await pair('D')),store=a.S;indexedDB.records().get(channels[1]).current.sha256='0'.repeat(64);let before,calls=0;
  a.W.YGOUpdateStore={...store,commitBatch:async(...args)=>{calls++;assert.equal(calls,1);const result=await b.U.importBackup(competing);assert.equal(result.pass,true,JSON.stringify(result));before=records(b);return store.commitBatch(...args);}};
  conflict(await a.U.importBackup(incoming));assert.equal(calls,1);assert.deepEqual(records(a),before);coherent(a,'D');
 });
 await test('Coordinator cancellation requests preserve the existing atomic backup completion behavior',async()=>{
  const h=await harness(),store=h.S,g=gate(),value=backup(h,[{format:'tcg',snapshot:seal(h.F,fixture('B'))}]);let invoked=0;
  h.W.YGOUpdateStore={...store,commitBatch:async(...args)=>{invoked++;g.enter();await g.promise;return store.commitBatch(...args);}};
  const pending=h.U.importBackup(value);await g.started;assert.equal(h.U.isPublishing,true);assert.equal(h.U.cancel().status,'CANCELLATION_REQUESTED');assert.equal(h.indexedDB.records().size,0);g.release();const result=await pending;assert.equal(result.pass,true,JSON.stringify(result));assert.equal(invoked,1);coherent(h,'B');assert.equal(h.indexedDB.records().size,4);assert.equal(h.U.isPublishing,false);
 });
 const report={schema:'ygo-traditional-backups-r29-tests/v1',pass:tests.every(row=>row.pass),groups:tests.length,scope:'ACTUAL_COORDINATOR_CATALOGUE_FORMATS_STORE_SYNTHETIC_RESTRICTIONS_SHARED_SERIALIZED_NODE_INDEXEDDB_DOUBLE_NOT_BROWSER',sourceSha256:Object.fromEntries(Object.entries(sources).map(([name,source])=>[name,createHash('sha256').update(source).digest('hex')])),tests};
 const output=process.env.YGO_R29_BACKUP_RESULTS||path.join(ROOT,'tests/traditional-backups-r29-results.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:report.pass,groups:report.groups,output}));for(const row of tests.filter(row=>!row.pass))console.error(row.name+'\n'+row.error);if(!report.pass)process.exitCode=1;return report;
}
module.exports={run,harness,backup,pair,resign};
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1;});

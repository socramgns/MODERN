/* Real format/store/coordinator modules with an explicit IndexedDB double.
 * These synthetic declarations prove identity and recovery contracts, never
 * official list publication or native-browser/device availability. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const {harness,fakeIndexedDB}=require('./catalog_runtime_updates.cjs');
const ROOT=path.resolve(__dirname,'..'),copy=structuredClone,plain=value=>JSON.parse(JSON.stringify(value));
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const source=name=>fs.readFileSync(path.join(ROOT,'src/app',name),'utf8');
const NOW=Date.parse('2026-12-04T00:00:00Z'),tests=[];
class TestDate extends Date{constructor(...args){super(...(args.length?args:[NOW]));}static now(){return NOW;}}
const fixture=(flag=false,extra={})=>({format:'speedDuel',version:'SYNTHETIC_SAME_VERSION',effectiveDate:'2026-01-01',source:'https://example.org/synthetic-r28-identity',complete:true,data:[],noGeneralList:flag,...extra});
const legacyIdentity=(F,input,format=input.format)=>{
 const value=F.normalizeSnapshot(input,format);
 return JSON.stringify({format,version:value.version,date:value.effectiveDate,month:value.effectiveMonth,precision:value.datePrecision,mode:value.mode,source:value.source,rows:value.data.map(row=>[row.id,String(row.name).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,''),row.max,row.sharedGroup]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))});
};
const rawRecords=db=>copy([...db.records()]);
const deckIdentity=deck=>Object.fromEntries(Object.entries(deck).map(([zone,cards])=>[zone,cards.map(card=>({id:card.id,qty:card.qty}))]));

async function environment(options={}){
 const h=await harness({indexedDB:options.indexedDB||fakeIndexedDB()});
 h.W.BANLIST_PROFILES=copy(options.profiles||{speedDuel:fixture(false,{version:'SYNTHETIC_EMBEDDED_BASE'})});
 h.W.navigator={onLine:false};h.ctx.URL=URL;h.ctx.Date=TestDate;
 h.W.CustomEvent=class{constructor(type,options={}){this.type=type;this.detail=options.detail;}};
 h.W.deckState={main:[{id:1,qty:2}],extra:[],side:[],skills:[]};
 const formatsPath=process.env.YGO_R28_IDENTITY_FORMATS_SOURCE;
 vm.runInContext(formatsPath?fs.readFileSync(formatsPath,'utf8'):source('formats.js'),h.ctx,{filename:'formats.js'});
 h.F=h.W.YGOFormats;h.formatReady=await h.F.ready;
 h.W.YGO_UPDATE_POLICY={automatic:false};h.W.YGOComboWorkbench={isBusy:false};h.W.YGOAdvancedWorkbench={isBusy:false};
 const updatesPath=process.env.YGO_R28_IDENTITY_UPDATES_SOURCE;
 vm.runInContext(updatesPath?fs.readFileSync(updatesPath,'utf8'):source('updates.js'),h.ctx,{filename:'updates.js'});
 h.U=h.W.YGOUpdates;assert.equal(await h.U.ready,true);
 return h;
}

function legacySnapshot(h,input=fixture(true)){
 const value=h.F.normalizeSnapshot(input,'speedDuel');assert.equal(value.complete,true);
 return{...plain(value),checkedAt:'2026-12-03T23:59:00.000Z',identity:legacyIdentity(h.F,value)};
}
function sealedSnapshot(h,input){const normalized=h.F.normalizeSnapshot(input,input.format);assert.equal(normalized.complete,true);return{...plain(normalized),identity:h.F.snapshotIdentity(input,input.format)};}
function backup(h,snapshot,settings={automatic:false}){
 const body={schema:'ygo-analyzer-update-backup/v1',exportedAt:'2026-12-04T00:00:00Z',application:{buildId:h.W.YGO_BUILD_MANIFEST.buildId,revision:'SYNTHETIC_R27_R28'},baseCatalogueHash:h.W.YGO_BUILD_MANIFEST.catalogSha256,catalogue:null,formats:[{format:'speedDuel',snapshot:copy(snapshot),metadata:{checkedAt:snapshot.checkedAt,lastStatus:'SYNTHETIC_BACKUP'}}],settings,officialSourceCertified:false};
 return{...body,integrity:{algorithm:'SHA-256',encoding:'JSON.stringify/UTF-8',sha256:sha(body)}};
}
async function install(h,input){const result=await h.F.installSnapshot(input.format,input,{now:NOW});assert.equal(result.pass,true,result.error||result.issues?.join(', '));return result;}
function noCertification(value){assert.equal(value.officiallyCertified,false);assert.equal(value.currentListProven,false);}
async function test(name,fn){try{await fn();tests.push({name,pass:true});console.log('PASS '+name);}catch(error){tests.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}}

(async()=>{
 await test('Ordinary identities retain the exact R27 serialization for all ten modeled formats',async()=>{
  const h=await environment();
  for(const format of Object.keys(h.F.policies)){
   const input=fixture(false,{format}),normalized=h.F.normalizeSnapshot(input,format);assert.equal(normalized.complete,true,format);
   const expected=JSON.stringify({format,version:'SYNTHETIC_SAME_VERSION',date:'2026-01-01',month:'2026-01',precision:'DAY',mode:'BLACKLIST',source:input.source,rows:[]});
   assert.equal(h.F.snapshotIdentity(input,format),expected,format);
   const omitted=copy(input);delete omitted.noGeneralList;assert.equal(h.F.snapshotIdentity(omitted,format),expected,format);
  }
 });
 await test('True no-list semantics produce a distinct explicit identity and remain declared rather than certified',async()=>{
  const h=await environment(),yes=fixture(true),no=fixture(false),identity=h.F.snapshotIdentity(yes,'speedDuel');
  assert.notEqual(identity,h.F.snapshotIdentity(no,'speedDuel'));assert.equal(JSON.parse(identity).noGeneralList,true);
  noCertification(h.F.validateSnapshot('speedDuel',{...yes,identity},{requireIdentity:true,now:NOW}));
 });
 for(const initial of [false,true])await test('Durable '+initial+' -> '+!initial+' installs semantic change and publishes the same flag',async()=>{
  const h=await environment();await install(h,fixture(initial));const before=await h.S.load('formats:speedDuel');h.events.length=0;
  const next=await install(h,fixture(!initial)),saved=await h.S.load('formats:speedDuel');
  assert.equal(next.status,'SNAPSHOT_INSTALLED');assert.equal(saved.revision,before.revision+1);
  assert.equal(saved.current.noGeneralList,!initial);assert.equal(saved.previous.noGeneralList,initial);
  assert.notEqual(saved.current.identity,saved.previous.identity);assert.equal(h.F.getSnapshot('speedDuel').noGeneralList,!initial);
  assert.equal(h.W.BANLIST_PROFILES.speedDuel.noGeneralList,!initial);
  assert.equal(h.events.filter(event=>event.type==='ygo-format-snapshot-updated').length,1);
  assert.equal((await h.F.rollbackSnapshot('speedDuel')).pass,true);assert.equal(h.F.getSnapshot('speedDuel').noGeneralList,initial);assert.equal(h.W.BANLIST_PROFILES.speedDuel.noGeneralList,initial);
 });
 await test('An actual unchanged declaration retains its durable history and publishes no replacement event',async()=>{
  const h=await environment();await install(h,fixture(false));await install(h,fixture(true));const before=await h.S.load('formats:speedDuel');h.events.length=0;
  const result=await install(h,fixture(true)),after=await h.S.load('formats:speedDuel');assert.equal(result.status,'SNAPSHOT_UNCHANGED');
  assert.deepEqual(after.current,before.current);assert.deepEqual(after.previous,before.previous);assert.equal(h.events.filter(event=>event.type==='ygo-format-snapshot-updated').length,0);
 });
 await test('Strict identity validation rejects a changed flag, including the formerly colliding legacy true flag',async()=>{
  const h=await environment(),old=legacySnapshot(h),current=sealedSnapshot(h,fixture(true));
  assert.equal(h.F.validateSnapshot('speedDuel',old,{requireIdentity:true,now:NOW}).pass,false);
  assert.equal(h.F.validateSnapshot('speedDuel',{...current,noGeneralList:false},{requireIdentity:true,allowLegacyNoGeneralListIdentity:true,now:NOW}).pass,false);
  const declaration=await h.F.installSnapshot('speedDuel',old,{requireIdentity:true,allowLegacyNoGeneralListIdentity:true,now:NOW});
  assert.equal(declaration.pass,false,'Fresh installation must not opt into protected recovery compatibility');
 });
 await test('Compatibility is exact, strict-boolean Speed only and never treats malformed identity as a migration',async()=>{
  const h=await environment(),old=legacySnapshot(h),settings={requireIdentity:true,allowLegacyNoGeneralListIdentity:true,now:NOW};
  const accepted=h.F.validateSnapshot('speedDuel',old,settings);assert.equal(accepted.pass,true);assert.equal(accepted.legacyIdentityRebound,true);assert.equal(accepted.legacyIdentity,old.identity);assert.equal(accepted.snapshot.checkedAt,null);noCertification(accepted);
  for(const change of [{identity:old.identity+'x'},{version:'ALTERED'},{noGeneralList:'true'},{complete:false},{format:'tcg'},{data:[{id:1,max:0}]}])assert.equal(h.F.validateSnapshot('speedDuel',{...old,...change},settings).pass,false,JSON.stringify(change));
  const ordinary=sealedSnapshot(h,fixture(false)),valid=h.F.validateSnapshot('speedDuel',ordinary,settings);assert.equal(valid.pass,true);assert.equal(valid.legacyIdentityRebound,false);
 });
 await test('Hash-verified legacy current and previous slots rebind without rewriting slots, revisions or history',async()=>{
  const db=fakeIndexedDB(),a=await environment({indexedDB:db}),previous=legacySnapshot(a,fixture(true,{version:'SYNTHETIC_OLD'})),current=legacySnapshot(a,fixture(true));
  await a.S.commit('formats:speedDuel',previous,{checkedAt:previous.checkedAt,snapshotIdentity:previous.identity});await a.S.commit('formats:speedDuel',current,{checkedAt:current.checkedAt,snapshotIdentity:current.identity});const before=rawRecords(db);
  const b=await environment({indexedDB:db});assert.equal(b.formatReady.pass,true);assert.equal(b.formatReady.legacyIdentityRebounds.length,1);assert.equal(b.formatReady.legacyIdentityRebounds[0].scope,'HASH_VERIFIED_DURABLE_CURRENT_SLOT');
  assert.deepEqual(rawRecords(db),before);assert.equal(b.F.getSnapshot('speedDuel').identity,b.F.snapshotIdentity(current,'speedDuel'));assert.equal(b.F.getSnapshot('speedDuel').checkedAt,null);assert.equal(b.F.freshness('speedDuel',{now:NOW,online:true}).checkedAt,null);assert.equal(b.F.freshness('speedDuel',{now:NOW,online:true}).stale,true);
  const rawBefore=copy(db.records().get('formats:speedDuel')),rolled=await b.F.rollbackSnapshot('speedDuel'),rawAfter=db.records().get('formats:speedDuel');
  assert.equal(rolled.pass,true);assert.equal(rolled.legacyIdentityRebounds[0].scope,'HASH_VERIFIED_DURABLE_PREVIOUS_SLOT');assert.equal(rawAfter.revision,rawBefore.revision+1);assert.deepEqual(rawAfter.current,rawBefore.previous);assert.deepEqual(rawAfter.previous,rawBefore.current);
  assert.equal(b.F.getSnapshot('speedDuel').version,'SYNTHETIC_OLD');assert.equal(b.F.getSnapshot('speedDuel').checkedAt,null);
 });
 await test('The undated legacy Speed default remains recoverable without inventing an effective day',async()=>{
  const db=fakeIndexedDB(),a=await environment({indexedDB:db}),input={format:'speedDuel',data:[],source:'https://example.org/synthetic-event-scope',date:'NO_GENERAL_FNL',officialEffective:'EVENT_SPECIFIC_ONLY',noGeneralList:true};
  const old=legacySnapshot(a,input);assert.equal(old.effectiveDate,null);assert.equal(old.version,'NO_GENERAL_LIST');
  await a.S.commit('formats:speedDuel',old,{checkedAt:old.checkedAt,snapshotIdentity:old.identity});const before=rawRecords(db),b=await environment({indexedDB:db});
  assert.equal(b.formatReady.pass,true);assert.equal(b.F.getSnapshot('speedDuel').noGeneralList,true);assert.equal(b.F.getSnapshot('speedDuel').effectiveDate,null);assert.deepEqual(rawRecords(db),before);
 });
 await test('Synchronous restore and rollback listeners never observe recycled freshness during a rebind',async()=>{
  const h=await environment(),stamp='2026-12-03T23:59:00.000Z',current=sealedSnapshot(h,fixture(true,{checkedAt:stamp})),old=legacySnapshot(h);
  await h.F.installSnapshot('speedDuel',{...current,checkedAt:stamp},{managed:true,now:NOW});
  const record=h.indexedDB.records().get('formats:speedDuel');record.current.payload=copy(old);record.current.sha256=sha(old);
  const before=rawRecords(h.indexedDB),seen=[],dispatch=h.W.dispatchEvent;
  h.W.dispatchEvent=event=>{if(event.type==='ygo-format-snapshot-updated')seen.push(h.F.freshness('speedDuel',{now:NOW,online:true}).checkedAt);dispatch(event);};
  assert.equal((await h.F.restore()).pass,true);assert.deepEqual(rawRecords(h.indexedDB),before);assert.deepEqual(seen,[null]);
  await h.S.commit('formats:speedDuel',old,{checkedAt:stamp,snapshotIdentity:current.identity});
  await h.S.commit('formats:speedDuel',{...current,checkedAt:stamp},{checkedAt:stamp,snapshotIdentity:current.identity});
  await h.F.restore();assert.equal(h.F.freshness('speedDuel',{now:NOW,online:true}).checkedAt,stamp);seen.length=0;
  const result=await h.F.rollbackSnapshot('speedDuel');assert.equal(result.pass,true);assert.deepEqual(seen,[null]);
 });
 await test('A corrupt full-payload store hash is rejected before legacy compatibility can publish',async()=>{
  const db=fakeIndexedDB(),a=await environment({indexedDB:db}),old=legacySnapshot(a);await a.S.commit('formats:speedDuel',old);
  db.records().get('formats:speedDuel').current.payload.noGeneralList=false;const before=rawRecords(db),b=await environment({indexedDB:db});
  assert.equal(b.formatReady.pass,false);assert.equal(b.formatReady.legacyIdentityRebounds,undefined);assert.equal(b.F.getSnapshot('speedDuel').version,'SYNTHETIC_EMBEDDED_BASE');assert.deepEqual(rawRecords(db),before);
 });
 await test('A changed flag under a new identity is rejected even when its enclosing store hash is valid',async()=>{
  const db=fakeIndexedDB(),a=await environment({indexedDB:db}),changed={...sealedSnapshot(a,fixture(true)),noGeneralList:false};await a.S.commit('formats:speedDuel',changed);const before=rawRecords(db),b=await environment({indexedDB:db});
  assert.equal(b.formatReady.pass,false);assert.equal(b.F.getSnapshot('speedDuel').version,'SYNTHETIC_EMBEDDED_BASE');assert.deepEqual(rawRecords(db),before);
 });
 await test('A valid legacy backup rebinds after its body hash, installs atomically and preserves deck identities',async()=>{
  const h=await environment(),old=legacySnapshot(h),input=backup(h,old),original=JSON.stringify(input),deck=deckIdentity(h.W.deckState),rows=copy(h.C.rawRows());
  const checked=await h.U.validateBackup(input);assert.equal(checked.pass,true,checked.error);assert.equal(checked.legacyIdentityRebounds[0].scope,'HASH_VERIFIED_BACKUP_BODY');assert.equal(checked.backup.formats[0].snapshot.checkedAt,null);assert.equal(checked.backup.formats[0].metadata.checkedAt,null);assert.equal(JSON.stringify(input),original);
  const installed=await h.U.importBackup(input);assert.equal(installed.pass,true,installed.error);assert.equal(installed.legacyIdentityRebounds[0].legacyIdentity,old.identity);assert.equal(h.U.status().last.legacyIdentityRebounds.length,1);
  assert.equal(h.F.getSnapshot('speedDuel').noGeneralList,true);assert.equal(h.W.BANLIST_PROFILES.speedDuel.noGeneralList,true);assert.equal(h.F.freshness('speedDuel',{now:NOW,online:true}).checkedAt,null);assert.deepEqual(deckIdentity(h.W.deckState),deck);assert.deepEqual(h.C.rawRows(),rows);
  const exported=await h.U.exportBackup();assert.equal((await h.U.validateBackup(exported)).pass,true);
 });
 await test('Changing the flag without the global backup hash never invokes the compatibility validator',async()=>{
  const h=await environment(),input=backup(h,legacySnapshot(h));input.formats[0].snapshot.noGeneralList=false;const before=rawRecords(h.indexedDB),actual=h.F;let calls=0;
  h.W.YGOFormats={...actual,validateSnapshot(...args){calls++;return actual.validateSnapshot(...args);}};
  const result=await h.U.importBackup(input);assert.equal(result.pass,false);assert.equal(result.error,'BACKUP_DIGEST_MISMATCH');assert.equal(calls,0);assert.deepEqual(rawRecords(h.indexedDB),before);
 });
 await test('A recomputed backup body hash cannot disguise an inconsistent new snapshot identity',async()=>{
  const h=await environment(),input=backup(h,{...sealedSnapshot(h,fixture(true)),noGeneralList:false}),before=rawRecords(h.indexedDB);
  const result=await h.U.importBackup(input);assert.equal(result.pass,false);assert.equal(result.error,'INVALID_SNAPSHOT');assert.deepEqual(rawRecords(h.indexedDB),before);
 });
 await test('A rollback CAS conflict preserves the other tab write and the current live declaration',async()=>{
  const db=fakeIndexedDB(),a=await environment({indexedDB:db}),b=await environment({indexedDB:db});await install(a,fixture(false));await install(a,fixture(true));
  const actual=a.S,beforeLive=a.F.getSnapshot('speedDuel');let injected=false,afterOther;
  a.W.YGOUpdateStore={...actual,async rollback(channel,options){if(!injected){injected=true;await b.S.commit(channel,sealedSnapshot(b,fixture(false,{version:'SYNTHETIC_OTHER_TAB'})));afterOther=rawRecords(db);}return actual.rollback(channel,options);}};
  const result=await a.F.rollbackSnapshot('speedDuel');assert.equal(result.pass,false);assert.equal(result.previousPreserved,true);assert.deepEqual(rawRecords(db),afterOther);assert.deepEqual(a.F.getSnapshot('speedDuel'),beforeLive);
 });
 await test('A backup import CAS conflict preserves the newer format slot and reloads its declaration',async()=>{
  const h=await environment(),input=backup(h,legacySnapshot(h),{automatic:true}),actual=h.S;let injected=false,afterOther;
  h.W.YGOUpdateStore={...actual,async commitBatch(entries,options){if(!injected){injected=true;await actual.commit('formats:speedDuel',sealedSnapshot(h,fixture(false,{version:'SYNTHETIC_OTHER_TAB'})));afterOther=rawRecords(h.indexedDB);}return actual.commitBatch(entries,options);}};
  const result=await h.U.importBackup(input);assert.equal(result.pass,false);assert.equal(result.recoveryConflict,true);assert.equal(result.recoveredCurrent,true);assert.deepEqual(rawRecords(h.indexedDB),afterOther);assert.equal(h.F.getSnapshot('speedDuel').version,'SYNTHETIC_OTHER_TAB');assert.equal(h.U.status().automatic,false);
 });
 await test('A storage failure does not publish the backup rebind or replace either durable slot',async()=>{
  const h=await environment();await install(h,fixture(false));const before=rawRecords(h.indexedDB),live=h.F.getSnapshot('speedDuel'),input=backup(h,legacySnapshot(h));h.indexedDB.control.failNextWrite=true;
  const result=await h.U.importBackup(input);assert.equal(result.pass,false);assert.equal(result.previousPreserved,true);assert.equal(result.legacyIdentityRebounds,undefined);assert.deepEqual(rawRecords(h.indexedDB),before);assert.deepEqual(h.F.getSnapshot('speedDuel'),live);
 });
 const report={schema:'ygo-r28-snapshot-identity-tests/v1',pass:tests.every(row=>row.pass),groups:tests.length,tests,scope:'REAL_STORE_FORMATS_CATALOGUE_AND_COORDINATOR_WITH_INDEXEDDB_DOUBLE_NOT_OFFICIAL_OR_BROWSER_DEVICE_CERTIFICATION'};
 const output=process.env.YGO_R28_IDENTITY_RESULTS||path.join(ROOT,'tests/snapshot-identity-r28-results.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({pass:report.pass,groups:report.groups,output}));if(!report.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
/* Actual update-store code with an explicit IndexedDB fault model. Browser
 * persistence and simultaneous old/new HTML clients are checked separately. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const {fakeIndexedDB}=require('./catalog_runtime_updates.cjs');
const sourcePath=path.resolve(process.argv[2]||path.join(__dirname,'../src/app/update-store.js'));
const source=fs.readFileSync(sourcePath,'utf8'),copy=structuredClone,A='a'.repeat(64),B='b'.repeat(64);
const key=(channel,family)=>family&&['native-rules','catalogue'].includes(channel)?channel+'@native:'+family:channel;
async function client(db,family){
 const W={indexedDB:db,crypto:webcrypto,...(family===undefined?{}:{YGO_BUILD_MANIFEST:{nativeCompatibilityFamily:family}})};
 vm.runInNewContext(source,{window:W,structuredClone,TextEncoder,Uint8Array,Date,Promise,setTimeout,clearTimeout},{filename:sourcePath});
 await W.YGOUpdateStore.ready;return W.YGOUpdateStore;
}
const snapshot=db=>copy([...db.records()]);
const checks=[];
async function test(name,work){await work();checks.push({name,pass:true});console.log('PASS '+name);}
(async()=>{
 await test('Legacy and two core families retain independent native rules, catalogues and sequence floors',async()=>{
  const db=fakeIndexedDB(),old=await client(db),a=await client(db,A),b=await client(db,B);
  await old.commit('native-rules',{core:'legacy'},{highWaterSequence:1009});await old.commit('catalogue',{core:'legacy'});
  assert.equal((await a.load('native-rules')).current,null);assert.equal((await b.load('catalogue')).current,null);
  await a.commitBatch([{channel:'native-rules',payload:{core:'A'},metadata:{highWaterSequence:1}},{channel:'catalogue',payload:{core:'A'}}],{expectedRevisions:{'native-rules':0,catalogue:0}});
  await b.commitBatch([{channel:'native-rules',payload:{core:'B'},metadata:{highWaterSequence:2}},{channel:'catalogue',payload:{core:'B'}}]);
  for(const [store,family,core,floor] of [[old,null,'legacy',1009],[a,A,'A',1],[b,B,'B',2]]){
   assert.equal((await store.load('native-rules')).current.core,core);assert.equal((await store.load('native-rules')).meta.highWaterSequence,floor);
   assert.equal((await store.load('catalogue')).current.core,core);assert(db.records().has(key('native-rules',family)));assert(db.records().has(key('catalogue',family)));
  }
  assert.equal(db.records().size,6);
 });
 await test('Preferences, formats and declared pools remain shared instead of silently resetting on a core upgrade',async()=>{
  const db=fakeIndexedDB(),old=await client(db),a=await client(db,A),b=await client(db,B);
  const records={settings:{automatic:false},'formats:tcg':{list:'declared'},'pools:speedDuel':{event:'declared-event'},application:{version:'old'}};
  for(const [channel,value] of Object.entries(records))await old.commit(channel,value);
  for(const [channel,value] of Object.entries(records))for(const s of [a,b])assert.deepEqual((await s.load(channel)).current,value);
  await a.setMeta('settings',{changedBy:'A'},{expectedRevision:1});assert.equal((await old.load('settings')).meta.changedBy,'A');
  await assert.rejects(b.setMeta('settings',{stale:true},{expectedRevision:1}),e=>e.code==='UPDATE_STORAGE_STALE_CONTEXT');
 });
 await test('Native/catalogue batch remains atomic and returns logical channel names with physical family keys',async()=>{
  const db=fakeIndexedDB(),a=await client(db,A),b=await client(db,B);
  await b.commit('native-rules',{protected:true});let before=snapshot(db);db.control.failAtPut=2;
  await assert.rejects(a.commitBatch([{channel:'native-rules',payload:{version:1}},{channel:'catalogue',payload:{version:1}}]),/TRANSACTION/);
  assert.deepEqual(snapshot(db),before);db.control.failAtPut=0;
  const result=await a.commitBatch([{channel:'native-rules',payload:{version:1}},{channel:'catalogue',payload:{version:1}}],{expectedRevisions:{'native-rules':0,catalogue:0}});
  assert.deepEqual(result.channels.map(r=>r.channel),['native-rules','catalogue']);
  assert.equal(db.records().get(key('catalogue',A)).channel,key('catalogue',A));assert.deepEqual((await b.load('native-rules')).current,{protected:true});
 });
 await test('Same-family tabs enforce CAS while other families cannot create a false revision conflict',async()=>{
  const db=fakeIndexedDB(),a=await client(db,A),otherTab=await client(db,A),b=await client(db,B),old=await client(db);
  await a.commit('native-rules',{version:1});await b.commit('native-rules',{version:10});await old.commit('native-rules',{version:100});
  await a.commit('native-rules',{version:2},{},{expectedRevision:1});const before=snapshot(db);
  await assert.rejects(otherTab.commit('native-rules',{version:3},{},{expectedRevision:1}),e=>e.code==='UPDATE_STORAGE_STALE_CONTEXT');
  assert.deepEqual(snapshot(db),before);assert.equal((await b.load('native-rules')).revision,1);
 });
 await test('Shared-record conflicts abort the entire mixed batch without damaging the family pair',async()=>{
  const db=fakeIndexedDB(),a=await client(db,A),old=await client(db);
  await old.commit('settings',{automatic:false});await a.commitBatch([{channel:'native-rules',payload:{version:1}},{channel:'catalogue',payload:{version:1}}]);
  await old.setMeta('settings',{writer:'legacy'});const before=snapshot(db);
  await assert.rejects(a.commitBatch([{channel:'native-rules',payload:{version:2}},{channel:'catalogue',payload:{version:2}},{channel:'settings',payload:{automatic:true}}],{expectedRevisions:{'native-rules':1,catalogue:1,settings:1}}),e=>e.code==='UPDATE_STORAGE_STALE_CONTEXT');
  assert.deepEqual(snapshot(db),before);
 });
 await test('Rollback and corrupt-slot detection remain scoped to the selected family',async()=>{
  const db=fakeIndexedDB(),old=await client(db),a=await client(db,A),b=await client(db,B);
  for(const s of [old,a,b]){await s.commit('native-rules',{version:1});await s.commit('native-rules',{version:2},{highWaterSequence:2});}
  await a.rollback('native-rules',{expectedRevision:2,metadata:{lastStatus:'ROLLED_BACK'}});
  assert.equal((await a.load('native-rules')).current.version,1);assert.equal((await a.load('native-rules')).meta.highWaterSequence,2);
  for(const s of [old,b])assert.equal((await s.load('native-rules')).current.version,2);
  db.records().get(key('native-rules',A)).current.sha256='corrupt';
  const bad=await a.load('native-rules');assert.equal(bad.current,null);assert.equal(bad.issues[0].slot,'current');
  assert.equal((await old.load('native-rules')).issues.length,0);assert.equal((await b.load('native-rules')).issues.length,0);
 });
 await test('Invalid family identifiers fail explicitly and physical keys are not public channels',async()=>{
  for(const family of ['',A.toUpperCase(),'../legacy','a'.repeat(63),{},7])await assert.rejects(client(fakeIndexedDB(),family),e=>e.code==='INVALID_NATIVE_COMPATIBILITY_FAMILY');
  const a=await client(fakeIndexedDB(),A);
  await assert.rejects(a.load(key('native-rules',B)),e=>e.code==='INVALID_UPDATE_CHANNEL');
  assert.equal(a.status().nativeCompatibilityFamily,A);assert.equal(a.status().durable,true);
 });
 await test('Only the legacy automatic preference can be read for first-use inheritance, without importing its payload or floor',async()=>{
  const db=fakeIndexedDB(),old=await client(db),a=await client(db,A);
  await old.commit('native-rules',{core:'legacy',sequence:1009},{automatic:false,highWaterSequence:1009});
  const before=snapshot(db);assert.equal(await a.legacyNativeAutomaticPreference(),false);assert.equal(await old.legacyNativeAutomaticPreference(),null);
  assert.deepEqual(snapshot(db),before);const fresh=await a.load('native-rules');assert.equal(fresh.current,null);assert.equal(fresh.meta.highWaterSequence,undefined);
  await a.setMeta('native-rules',{automatic:false},{expectedRevision:0});assert.equal((await a.load('native-rules')).meta.automatic,false);
  assert.equal((await a.load('native-rules')).meta.highWaterSequence,undefined);assert.equal((await old.load('native-rules')).meta.highWaterSequence,1009);
 });
 console.log(JSON.stringify({pass:true,checks,sourcePath,nativeEngineExecuted:false,browserIndexedDBExecuted:false,storageMode:'EXPLICIT_INDEXEDDB_FAULT_MODEL',universalCertified:false}));
})().catch(e=>{console.error(e);console.log(JSON.stringify({pass:false,checks,error:e.code||e.message,sourcePath,nativeEngineExecuted:false,browserIndexedDBExecuted:false}));process.exitCode=1;});

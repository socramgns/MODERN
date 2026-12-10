/* Focused tests of the actual update-store module with the serialized atomic
 * IndexedDB double from catalog_runtime_updates.cjs. This is Node fault
 * injection coverage; it does not claim browser IndexedDB coverage. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const {fakeIndexedDB,hash}=require('./catalog_runtime_updates.cjs');
const source=fs.readFileSync(path.join(__dirname,'../src/app/update-store.js'),'utf8'),copy=structuredClone;
const channels=['formats:tcg','formats:tcgTraditional'];
const envelope=payload=>({payload:copy(payload),sha256:hash(payload)});
const snapshot=(kind,version)=>({schema:'pair-fixture/v1',kind,version,rows:{1:version,2:version+1},evidence:{complete:true,source:'fixture-'+kind}});
async function harness(indexedDB=fakeIndexedDB()){
 const W={indexedDB,crypto:webcrypto},context=vm.createContext({window:W,structuredClone,TextEncoder,Uint8Array,Date,Promise,setTimeout,clearTimeout});
 vm.runInContext(source,context,{filename:'src/app/update-store.js'});await W.YGOUpdateStore.ready;
 return{W,S:W.YGOUpdateStore,indexedDB};
}
function holdDigest(h,predicate=()=>true){
 let enter,release,held=false;const started=new Promise(resolve=>enter=resolve),gate=new Promise(resolve=>release=resolve);
 h.W.crypto={subtle:{digest:async(algorithm,bytes)=>{if(!held&&predicate(Buffer.from(bytes).toString('utf8'))){held=true;enter();await gate;}return webcrypto.subtle.digest(algorithm,bytes);}}};
 return{started,release};
}
const raw=h=>copy([...h.indexedDB.records()]);

async function run(){let passed=0;const test=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
 await test('Pair first install hashes the whole baseline and makes each baseline available for rollback',async()=>{
  const h=await harness(),baselines=channels.map((channel,i)=>snapshot(channel,i)),updates=channels.map((channel,i)=>snapshot(channel,i+10));
  const result=await h.S.commitBatch(channels.map((channel,i)=>({channel,payload:updates[i],initialPrevious:baselines[i],metadata:{installed:true}})),{expectedRevisions:Object.fromEntries(channels.map(channel=>[channel,0]))});
  assert.equal(result.pass,true);assert.equal(result.durable,true);
  for(let i=0;i<channels.length;i++){
   const record=h.indexedDB.records().get(channels[i]);assert.ok(record.previous,'first install must retain its baseline history');assert.equal(record.previous.sha256,hash(baselines[i]));assert.notEqual(record.previous.sha256,hash(baselines[i].rows));
   assert.deepEqual((await h.S.load(channels[i])).previous,baselines[i]);
   const rolled=await h.S.rollback(channels[i],{expectedRevision:1});assert.deepEqual(rolled.current,baselines[i]);assert.deepEqual(rolled.previous,updates[i]);assert.equal(rolled.revision,2);
  }
 });
 await test('Normal batches and explicit preservePrevious false keep rotating the verified current',async()=>{
  const h=await harness(),entries=(version,extra={})=>channels.map(channel=>({channel,payload:snapshot(channel,version),initialPrevious:snapshot(channel,-1),...extra}));
  await h.S.commitBatch(entries(1));await h.S.commitBatch(entries(2));await h.S.commitBatch(entries(3,{preservePrevious:false}));
  for(const channel of channels){const saved=await h.S.load(channel);assert.equal(saved.current.version,3);assert.equal(saved.previous.version,2);assert.equal(saved.revision,3);}
 });
 await test('Batch initial history matches single commit for missing, verified and corrupt slots',async()=>{
  const initial={source:'initial',nested:{full:true}},current={source:'current'},previous={source:'previous'};
  const cases=[
   {name:'verified current',current:envelope(current),previous:envelope(previous),want:current},
   {name:'missing current selects supplied initial',current:null,previous:envelope(previous),want:initial},
   {name:'corrupt current keeps verified previous',current:{payload:current,sha256:'bad'},previous:envelope(previous),want:previous},
   {name:'two corrupt slots select initial',current:{payload:current,sha256:'bad'},previous:{payload:previous,sha256:'bad'},want:initial},
   {name:'corrupt current without previous selects initial',current:{payload:current,sha256:'bad'},previous:null,want:initial},
   {name:'missing initial keeps verified previous',current:null,previous:envelope(previous),omit:true,want:previous},
   {name:'corrupt history without initial is discarded',current:{payload:current,sha256:'bad'},previous:{payload:previous,sha256:'bad'},omit:true,want:null}
  ];
  for(const item of cases){
   const h=await harness();for(const channel of ['settings','application'])h.indexedDB.records().set(channel,{channel,revision:4,current:copy(item.current),previous:copy(item.previous),meta:{retained:true}});
   const initialOptions=item.omit?{}:{initialPrevious:initial};
   const single=await h.S.commit('settings',{next:true},{},initialOptions),batch=await h.S.commitBatch([{channel:'application',payload:{next:true},...initialOptions}]);
   assert.deepEqual(batch.channels[0].previous,item.want,item.name);assert.deepEqual(batch.channels[0].previous,single.previous,item.name);assert.equal(batch.channels[0].issues.length,0,item.name);
  }
 });
 await test('Preserving an unchanged parent retains its verified history while the child rotates normally',async()=>{
  const h=await harness(),base=channels.map(channel=>snapshot(channel,0)),first=channels.map(channel=>snapshot(channel,1));
  await h.S.commitBatch(channels.map((channel,i)=>({channel,payload:first[i],initialPrevious:base[i]})));
  const parentHistory=copy(h.indexedDB.records().get(channels[0]).previous);
  await h.S.commitBatch([{channel:channels[0],payload:first[0],initialPrevious:snapshot('unused',-1),preservePrevious:true},{channel:channels[1],payload:snapshot(channels[1],2)}]);
  assert.deepEqual(h.indexedDB.records().get(channels[0]).previous,parentHistory);assert.deepEqual((await h.S.load(channels[1])).previous,first[1]);
  assert.deepEqual((await h.S.rollback(channels[0])).current,base[0]);
 });
 await test('PreservePrevious uses verified previous or supplied initial and never retains corrupt history',async()=>{
  const initial={source:'initial'},current={source:'current'},previous={source:'previous'};
  const cases=[
   {current:envelope(current),previous:envelope(previous),want:previous},
   {current:{payload:current,sha256:'bad'},previous:envelope(previous),want:previous},
   {current:envelope(current),previous:{payload:previous,sha256:'bad'},want:initial},
   {current:envelope(current),previous:null,want:initial},
   {current:envelope(current),previous:{payload:previous,sha256:'bad'},omit:true,want:null},
   {current:{payload:current,sha256:'bad'},previous:{payload:previous,sha256:'bad'},omit:true,want:null}
  ];
  for(const item of cases){
   const h=await harness();h.indexedDB.records().set('settings',{channel:'settings',revision:2,current:item.current,previous:item.previous,meta:{}});
   const result=await h.S.commitBatch([{channel:'settings',payload:current,preservePrevious:true,...(item.omit?{}:{initialPrevious:initial})}]);
   assert.deepEqual(result.channels[0].previous,item.want);assert.equal(result.channels[0].issues.length,0);
  }
 });
 await test('Wrong preservePrevious types reject the entire batch before hashing or writing',async()=>{
  for(const value of ['true',1,0,null,{},[],NaN]){
   const h=await harness();let digests=0;h.W.crypto={subtle:{digest:async(...args)=>{digests++;return webcrypto.subtle.digest(...args);}}};
   await assert.rejects(h.S.commitBatch([{channel:'settings',payload:{first:true}},{channel:'application',payload:{second:true},preservePrevious:value}]),error=>error.code==='INVALID_UPDATE_PRESERVE_PREVIOUS');
   assert.equal(digests,0);assert.equal(h.indexedDB.records().size,0);
  }
 });
 await test('All batch entries and caller expected revisions are captured before the first digest yields',async()=>{
  const h=await harness(),entries=channels.map((channel,i)=>({channel,payload:snapshot(channel,i+10),initialPrevious:snapshot(channel,i),metadata:{nested:{value:i}}}));
  const original=copy(entries),expectedRevisions=Object.fromEntries(channels.map(channel=>[channel,0])),options={expectedRevisions},gate=holdDigest(h);
  const job=h.S.commitBatch(entries,options);await gate.started;
  for(const entry of entries){entry.channel='invalid';entry.payload.rows[1]=999;entry.initialPrevious.evidence.complete=false;entry.metadata.nested.value=999;entry.preservePrevious=true;}
  entries.reverse();expectedRevisions[channels[0]]=999;options.expectedRevisions={};gate.release();
  const result=await job;assert.equal(result.pass,true);
  for(const item of original){const saved=await h.S.load(item.channel),record=h.indexedDB.records().get(item.channel);assert.deepEqual(saved.current,item.payload);assert.deepEqual(saved.previous,item.initialPrevious);assert.deepEqual(saved.meta,item.metadata);assert.equal(record.current.sha256,hash(item.payload));assert.equal(record.previous.sha256,hash(item.initialPrevious));assert.equal(saved.revision,1);}
 });
 await test('A stale copied batch expectation aborts both channels after a competing digest-time write',async()=>{
  const indexedDB=fakeIndexedDB(),a=await harness(indexedDB),b=await harness(indexedDB);await a.S.commitBatch(channels.map(channel=>({channel,payload:{writer:'base'}})));
  const options={expectedRevisions:Object.fromEntries(channels.map(channel=>[channel,1]))};let raced=false,before;
  a.W.crypto={subtle:{digest:async(algorithm,bytes)=>{if(!raced&&Buffer.from(bytes).toString('utf8')==='{"writer":"base"}'){raced=true;await b.S.commit(channels[0],{writer:'other-tab'});options.expectedRevisions[channels[0]]=2;before=raw(a);}return webcrypto.subtle.digest(algorithm,bytes);}}};
  await assert.rejects(a.S.commitBatch(channels.map(channel=>({channel,payload:{writer:'stale'}})),options),error=>error.code==='UPDATE_STORAGE_STALE_CONTEXT');
  assert.equal(raced,true);assert.deepEqual(raw(a),before);
 });
 await test('SetMeta accepts a fresh revision and rejects a stale revision without altering either snapshot',async()=>{
  const h=await harness();await h.S.commit('settings',{version:1},{old:true});await h.S.commit('settings',{version:2});
  const before=raw(h);await assert.rejects(h.S.setMeta('settings',{stale:true},{expectedRevision:1}),error=>error.code==='UPDATE_STORAGE_STALE_CONTEXT');assert.deepEqual(raw(h),before);
  const updated=await h.S.setMeta('settings',{fresh:true},{expectedRevision:2});assert.equal(updated.revision,3);assert.equal(updated.meta.old,true);assert.equal(updated.meta.fresh,true);assert.equal(updated.current.version,2);assert.equal(updated.previous.version,1);
  assert.equal((await h.S.setMeta('settings',{legacy:true})).revision,4);
 });
 await test('SetMeta captures its metadata and expected revision while verification awaits a digest',async()=>{
  const h=await harness();await h.S.commit('settings',{writer:'base'});const metadata={nested:{value:'captured'}},options={expectedRevision:1},gate=holdDigest(h);
  const job=h.S.setMeta('settings',metadata,options);await gate.started;metadata.nested.value='mutated';options.expectedRevision=999;gate.release();
  const result=await job;assert.equal(result.revision,2);assert.equal(result.meta.nested.value,'captured');
 });
 await test('SetMeta keeps the original expectation through a competing write and internal retry',async()=>{
  const indexedDB=fakeIndexedDB(),a=await harness(indexedDB),b=await harness(indexedDB);await a.S.commit('settings',{writer:'base'},{base:true});
  const options={expectedRevision:1};let raced=false,before;
  a.W.crypto={subtle:{digest:async(algorithm,bytes)=>{if(!raced&&Buffer.from(bytes).toString('utf8')==='{"writer":"base"}'){raced=true;await b.S.commit('settings',{writer:'other-tab'},{newer:true});options.expectedRevision=2;before=raw(a);}return webcrypto.subtle.digest(algorithm,bytes);}}};
  await assert.rejects(a.S.setMeta('settings',{stale:true},options),error=>error.code==='UPDATE_STORAGE_STALE_CONTEXT');assert.equal(raced,true);assert.deepEqual(raw(a),before);
 });
 await test('Single commit captures payload, metadata, initial baseline and expected revision before hashing',async()=>{
  const h=await harness(),payload={nested:{value:'current'}},meta={nested:{value:'meta'}},options={expectedRevision:0,initialPrevious:{nested:{value:'baseline'}}},gate=holdDigest(h);
  const job=h.S.commit('settings',payload,meta,options);await gate.started;payload.nested.value='mutated';meta.nested.value='mutated';options.initialPrevious.nested.value='mutated';options.expectedRevision=99;gate.release();
  const result=await job;assert.equal(result.current.nested.value,'current');assert.equal(result.previous.nested.value,'baseline');assert.equal(result.meta.nested.value,'meta');assert.equal(result.revision,1);
 });
 await test('Rollback captures its expected revision before verification yields',async()=>{
  const h=await harness();await h.S.commit('settings',{version:1});await h.S.commit('settings',{version:2});const options={expectedRevision:2},gate=holdDigest(h);
  const job=h.S.rollback('settings',options);await gate.started;options.expectedRevision=99;gate.release();const result=await job;assert.equal(result.current.version,1);assert.equal(result.revision,3);
 });
 await test('Second-put failure aborts the first paired write including supplied history and metadata',async()=>{
  const h=await harness();await h.S.commitBatch(channels.map(channel=>({channel,payload:snapshot(channel,1),initialPrevious:snapshot(channel,0),metadata:{before:true}})));const before=raw(h);
  h.indexedDB.control.failAtPut=2;
  await assert.rejects(h.S.commitBatch(channels.map(channel=>({channel,payload:snapshot(channel,2),initialPrevious:snapshot(channel,-1),metadata:{partial:true},preservePrevious:true}))),/TRANSACTION/);
  assert.deepEqual(raw(h),before);
 });
 await test('Exact history restoration restores the whole verified previous payload instead of rotating the failed import',async()=>{
  const h=await harness(),original=channels.map(channel=>snapshot(channel,1)),history=channels.map(channel=>snapshot(channel,0)),metadata={prior:true,nested:{value:'original'}};
  await h.S.commitBatch(channels.map((channel,i)=>({channel,payload:original[i],initialPrevious:history[i],metadata})));await h.S.commitBatch(channels.map(channel=>({channel,payload:snapshot(channel,2),metadata:{importedOnly:true}})));
  const result=await h.S.commitBatch(channels.map((channel,i)=>({channel,payload:original[i],initialPrevious:history[i],restorePrevious:true,metadata,replaceMetadata:true})),{expectedRevisions:Object.fromEntries(channels.map(channel=>[channel,2]))});
  for(let i=0;i<channels.length;i++){assert.deepEqual(result.channels[i].current,original[i]);assert.deepEqual(result.channels[i].previous,history[i]);assert.deepEqual(result.channels[i].meta,metadata);assert.equal(result.channels[i].meta.importedOnly,undefined);assert.equal(result.channels[i].revision,3);assert.equal(h.indexedDB.records().get(channels[i]).previous.sha256,hash(history[i]));}
 });
 await test('Exact null history removes the raw previous slot while false keeps normal initial null semantics',async()=>{
  const h=await harness();await h.S.commitBatch([{channel:'settings',payload:{version:1}},{channel:'application',payload:{version:1}}]);
  await h.S.commitBatch([{channel:'settings',payload:{version:2},initialPrevious:null,restorePrevious:true,preservePrevious:false},{channel:'application',payload:{version:2},initialPrevious:null,restorePrevious:false}]);
  assert.equal(h.indexedDB.records().get('settings').previous,null);assert.equal((await h.S.load('settings')).previous,null);assert.equal((await h.S.load('application')).previous.version,1);
  const empty=await harness();await empty.S.commitBatch([{channel:'settings',payload:{version:1},initialPrevious:null,restorePrevious:false}]);assert.equal(empty.indexedDB.records().get('settings').previous.payload,null);assert.equal(empty.indexedDB.records().get('settings').previous.sha256,hash(null));
 });
 await test('Exact history restoration validates flag, required history and conflicting options before hashing',async()=>{
  const invalid=[...['true',1,0,null,{},[],NaN].map(restorePrevious=>({restorePrevious,initialPrevious:null,code:'INVALID_UPDATE_RESTORE_PREVIOUS'})),{restorePrevious:true,code:'INVALID_UPDATE_RESTORE_PREVIOUS_HISTORY'},{restorePrevious:true,initialPrevious:null,preservePrevious:true,code:'CONFLICTING_UPDATE_HISTORY_OPTIONS'}];
  for(const {code,...options} of invalid){const h=await harness();let digests=0;h.W.crypto={subtle:{digest:async(...args)=>{digests++;return webcrypto.subtle.digest(...args);}}};await assert.rejects(h.S.commitBatch([{channel:'settings',payload:{first:true}},{channel:'application',payload:{second:true},...options}]),error=>error.code===code);assert.equal(digests,0);assert.equal(h.indexedDB.records().size,0);}
 });
 await test('Exact history payload and restore flag are captured before a pending digest',async()=>{
  const h=await harness();await h.S.commit('settings',{version:1},{removeMe:true});const history={version:0,nested:{value:'captured'}},entry={channel:'settings',payload:{version:2},initialPrevious:history,restorePrevious:true,metadata:{nested:{value:'captured'}},replaceMetadata:true},gate=holdDigest(h);
  const pending=h.S.commitBatch([entry]);await gate.started;history.nested.value='mutated';entry.restorePrevious=false;entry.preservePrevious=true;entry.initialPrevious=null;entry.replaceMetadata=false;entry.metadata.nested.value='mutated';gate.release();const result=await pending;assert.deepEqual(result.channels[0].previous,{version:0,nested:{value:'captured'}});assert.deepEqual(result.channels[0].meta,{nested:{value:'captured'}});assert.equal(h.indexedDB.records().get('settings').previous.sha256,hash(result.channels[0].previous));
 });
 await test('Metadata replacement is a strict boolean and default or false retain normal merge behavior',async()=>{
  for(const replaceMetadata of ['true',1,0,null,{},[],NaN]){const h=await harness();let digests=0;h.W.crypto={subtle:{digest:async(...args)=>{digests++;return webcrypto.subtle.digest(...args);}}};await assert.rejects(h.S.commitBatch([{channel:'settings',payload:{},replaceMetadata}]),error=>error.code==='INVALID_UPDATE_REPLACE_METADATA');assert.equal(digests,0);assert.equal(h.indexedDB.records().size,0);}
  const h=await harness();await h.S.commit('settings',{version:1},{old:true});await h.S.commitBatch([{channel:'settings',payload:{version:2},metadata:{next:true}}]);assert.deepEqual((await h.S.load('settings')).meta,{old:true,next:true});await h.S.commitBatch([{channel:'settings',payload:{version:3},metadata:{later:true},replaceMetadata:false}]);assert.deepEqual((await h.S.load('settings')).meta,{old:true,next:true,later:true});await h.S.commitBatch([{channel:'settings',payload:{version:4},replaceMetadata:true}]);assert.deepEqual((await h.S.load('settings')).meta,{});
 });
 await test('Exact history restoration rejects a newer tab and a second-put failure without changing any slot',async()=>{
  const indexedDB=fakeIndexedDB(),a=await harness(indexedDB),b=await harness(indexedDB),entries=version=>channels.map(channel=>({channel,payload:snapshot(channel,version),initialPrevious:snapshot(channel,0),restorePrevious:true}));
  await a.S.commitBatch(entries(1));await a.S.commitBatch(entries(2));const stale=Object.fromEntries(channels.map(channel=>[channel,2]));await b.S.commit(channels[0],snapshot(channels[0],3));let before=raw(a);await assert.rejects(a.S.commitBatch(entries(1),{expectedRevisions:stale}),error=>error.code==='UPDATE_STORAGE_STALE_CONTEXT');assert.deepEqual(raw(a),before);
  before=raw(a);indexedDB.control.failAtPut=2;await assert.rejects(a.S.commitBatch(entries(1)),/TRANSACTION/);assert.deepEqual(raw(a),before);
 });
 await test('Rollback metadata merges atomically with the raw slot swap and one revision increment',async()=>{
  const h=await harness();await h.S.commit('settings',{version:1},{retained:true,checkedAt:'old'});await h.S.commit('settings',{version:2});const record=copy(h.indexedDB.records().get('settings'));
  const result=await h.S.rollback('settings',{expectedRevision:2,metadata:{checkedAt:null,lastStatus:'ROLLED_BACK_RECHECK_REQUIRED'}});assert.equal(result.revision,3);assert.equal(result.meta.retained,true);assert.equal(result.meta.checkedAt,null);assert.equal(result.meta.lastStatus,'ROLLED_BACK_RECHECK_REQUIRED');assert.deepEqual(h.indexedDB.records().get('settings').current,record.previous);assert.deepEqual(h.indexedDB.records().get('settings').previous,record.current);
  const before=raw(h);h.indexedDB.control.failNextWrite=true;await assert.rejects(h.S.rollback('settings',{expectedRevision:3,metadata:{failed:true}}),/TRANSACTION/);assert.deepEqual(raw(h),before);await assert.rejects(h.S.rollback('settings',{expectedRevision:2,metadata:{stale:true}}),error=>error.code==='UPDATE_STORAGE_STALE_CONTEXT');assert.deepEqual(raw(h),before);
 });
 await test('Rollback metadata rejects invalid values and captures the patch before verification yields',async()=>{
  for(const metadata of [null,false,1,'invalid',[]]){const h=await harness();await h.S.commit('settings',{version:1},{},{initialPrevious:{version:0}});const before=raw(h);await assert.rejects(h.S.rollback('settings',{metadata}),error=>error.code==='INVALID_UPDATE_METADATA');assert.deepEqual(raw(h),before);}
  const h=await harness();await h.S.commit('settings',{version:1},{},{initialPrevious:{version:0}});const patch={nested:{value:'captured'},checkedAt:null},options={expectedRevision:1,metadata:patch},gate=holdDigest(h),pending=h.S.rollback('settings',options);await gate.started;patch.nested.value='mutated';options.metadata={replaced:true};options.expectedRevision=99;gate.release();const result=await pending;assert.equal(result.revision,2);assert.equal(result.meta.nested.value,'captured');assert.equal(result.meta.checkedAt,null);assert.equal(result.meta.replaced,undefined);
 });
 await test('Rollback metadata cannot overwrite a competing writer during history verification',async()=>{
  const indexedDB=fakeIndexedDB(),a=await harness(indexedDB),b=await harness(indexedDB);await a.S.commit('settings',{writer:'base'},{},{initialPrevious:{writer:'previous'}});const options={expectedRevision:1,metadata:{stale:true}};let raced=false,before;
  a.W.crypto={subtle:{digest:async(algorithm,bytes)=>{if(!raced&&Buffer.from(bytes).toString('utf8')==='{"writer":"base"}'){raced=true;await b.S.commit('settings',{writer:'newer'},{newer:true});options.expectedRevision=2;options.metadata.stale=false;before=raw(a);}return webcrypto.subtle.digest(algorithm,bytes);}}};await assert.rejects(a.S.rollback('settings',options),error=>error.code==='UPDATE_STORAGE_STALE_CONTEXT');assert.equal(raced,true);assert.deepEqual(raw(a),before);
 });
 await test('Batch size, valid channel and duplicate guards still reject without storage writes',async()=>{
  const h=await harness();await assert.rejects(h.S.commitBatch(Array.from({length:33},()=>({channel:'settings',payload:{}}))),error=>error.code==='INVALID_UPDATE_BATCH');
  await assert.rejects(h.S.commitBatch([{channel:'formats:invalid',payload:{}}]),error=>error.code==='INVALID_UPDATE_CHANNEL');
  await assert.rejects(h.S.commitBatch([{channel:'settings',payload:{}},{channel:'settings',payload:{}}]),error=>error.code==='DUPLICATE_UPDATE_CHANNEL');assert.equal(h.indexedDB.records().size,0);
 });
 console.log(JSON.stringify({pass:true,groups:passed,scope:'Actual update-store module; Node IndexedDB fault injection only, no browser claim.'}));
}
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={run};

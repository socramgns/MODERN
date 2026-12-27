'use strict';
/* The actual updater factory is exercised with explicitly modelled two-channel
 * CAS storage and a model backend. These tests do not execute a native engine,
 * contact the provider, or establish browser IndexedDB durability. */
const assert=require('node:assert/strict');
const Factory=require('../src/app/universal-rules-updater.js');
const clone=structuredClone,error=code=>Object.assign(new Error(code),{code});
const embedded={schema:'ygo-native-rules-embedded/v1'};
const binding=sequence=>({coreHash:'core-fixture',sdkHash:'sdk-fixture',scriptsCommit:'scripts-fixture-'+sequence,
 scriptsManifestHash:'index-fixture-'+sequence,cardDataHash:'data-fixture-'+sequence,protocolVersion:'MODEL_ONLY'});
const packet=sequence=>({schema:'ygo-native-rules-stored/v1',release:{sequence,binding:binding(sequence)},
 files:{fixtureOnly:true},source:{kind:'EXPLICIT_MODEL'}});
const catalogue=sequence=>({schema:'model-catalogue/v1',manifest:{cardsSha256:'catalogue-'+sequence},
 nativeRulesBinding:binding(sequence),sourceCommit:'source-fixture-'+sequence,checkedAt:'fixture-install-'+sequence});
const record=(current=null,previous=null,meta={},revision=0)=>({revision,current:clone(current),previous:clone(previous),meta:clone(meta),issues:[]});
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return{promise,resolve};};
const content=row=>({current:row.current,previous:row.previous,meta:row.meta});

function environment(options={}){
 const records=new Map([
  ['native-rules',clone(options.native||record())],
  ['catalogue',clone(options.catalogue||record())]
 ]);
 const state={records,events:[],batches:[],singleCommits:0,prepares:[],activations:[],discards:[],tokens:new WeakMap(),nextToken:0,
  generation:0,active:{sequence:0,binding:binding(0)},catalogueView:clone(records.get('catalogue').current||{schema:'model-base-catalogue/v1'}),
  failQuota:false,failActivate:false,staleCatalogue:false,busyAnalysis:false,syncNeeded:false,
  beforeBatch:null,afterBatch:null,onPrepared:null,blockNextPreparation:null,transportChecks:0,transportDownloads:0};
 const snapshot=()=>Object.fromEntries([...records].map(([channel,value])=>[channel,clone(value)]));
 const assertChannels=keys=>assert(keys.every(key=>['native-rules','catalogue'].includes(key)));
 function externalWrite(channel,payload,metadata={}){
  const prior=records.get(channel);records.set(channel,record(payload,prior.current,{...prior.meta,...metadata},prior.revision+1));
 }
 function next(entry,prior){
  const previous=entry.restorePrevious?clone(entry.initialPrevious):entry.preservePrevious?
   clone(prior.previous!==null?prior.previous:entry.initialPrevious??null):clone(prior.current!==null?prior.current:entry.initialPrevious??null);
  return record(entry.payload,previous,entry.replaceMetadata?entry.metadata||{}:{...prior.meta,...clone(entry.metadata||{})},prior.revision+1);
 }
 const store={ready:Promise.resolve(),
  async load(channel){assertChannels([channel]);return clone(records.get(channel));},
  async commit(channel,payload,metadata,opts={}){
   assertChannels([channel]);state.events.push('commit:'+channel);state.singleCommits++;
   if(state.failQuota)throw error('QUOTA_EXCEEDED');
   if(opts.expectedRevision!==records.get(channel).revision)throw error('UPDATE_STORAGE_STALE_CONTEXT');
   const entry={channel,payload:clone(payload),metadata:clone(metadata),initialPrevious:clone(opts.initialPrevious)};
   records.set(channel,next(entry,records.get(channel)));return clone(records.get(channel));
  },
  async commitBatch(entries,opts={}){
   const captured=clone(entries),expectations=clone(opts.expectedRevisions),keys=captured.map(entry=>entry.channel);
   assertChannels(keys);assert.equal(new Set(keys).size,keys.length);assert.deepEqual(Object.keys(expectations).sort(),keys.slice().sort());
   const compensating=captured.some(entry=>entry.restorePrevious===true),phase=compensating?'compensate':'publish';
   state.events.push('batch:'+phase);state.batches.push({entries:clone(captured),expectedRevisions:clone(expectations),phase});
   await state.beforeBatch?.({entries:captured,phase});
   if(state.failQuota&&!compensating)throw error('QUOTA_EXCEEDED');
   if(keys.some(key=>records.get(key).revision!==expectations[key]))throw error('UPDATE_STORAGE_STALE_CONTEXT');
   // The storage model makes the same all-or-nothing promise as commitBatch;
   // real IndexedDB abort behaviour is covered by its separate browser tests.
   const updates=captured.map(entry=>[entry.channel,next(entry,records.get(entry.channel))]);
   for(const [channel,value]of updates)records.set(channel,value);
   await state.afterBatch?.({entries:captured,phase});
   return{pass:true,durable:true,channels:updates.map(([channel,value])=>({channel,...clone(value)}))};
  },
  async setMeta(channel,metadata,opts={}){
   assert.equal(opts.expectedRevision,records.get(channel).revision);
   const prior=records.get(channel),saved=record(prior.current,prior.previous,{...prior.meta,...clone(metadata)},prior.revision+1);
   records.set(channel,saved);return clone(saved);
  }};
 async function prepare(value){
  const sequence=value?.release?.sequence||0,payload=clone(value),control=state.blockNextPreparation;
  state.blockNextPreparation=null;
  const catalogueRecord=clone(records.get('catalogue')),target=catalogue(sequence),view=JSON.stringify(state.catalogueView),generation=state.generation;
  const durableMatches=JSON.stringify(catalogueRecord.current)===JSON.stringify(target);
  const candidate={payload,probe:{pass:true,modelOnly:true},cataloguePublication:{channel:'catalogue',durableMatches,
   entry:{channel:'catalogue',payload:target,metadata:{source:'EXPLICIT_MODEL',nativeSequence:sequence},initialPrevious:{schema:'model-base-catalogue/v1'}},
   record:catalogueRecord}};
  state.tokens.set(candidate,{id:++state.nextToken,sequence,generation,view,target});
  state.prepares.push(sequence);state.events.push('prepare:'+sequence);
  await state.onPrepared?.(candidate);
  if(control){control.started.resolve(candidate);await control.release.promise;}
  return candidate;
 }
 function assertPrepared(candidate){
  const token=state.tokens.get(candidate);if(!token)throw error('RULES_NOT_PREPARED');
  if(token.generation!==state.generation)throw error('RULES_CONTEXT_CHANGED');
  if(state.staleCatalogue||token.view!==JSON.stringify(state.catalogueView))throw error('CATALOGUE_PUBLICATION_STALE');
 }
 const backend={
  activeRules:()=>clone(state.active),
  prepareRules:prepare,
  assertPreparedRules:assertPrepared,
  activateRules(candidate){
   assertPrepared(candidate);const token=state.tokens.get(candidate);state.events.push('activate:'+token.sequence);
   if(state.failActivate)throw error('RULES_CONTEXT_CHANGED');
   state.tokens.delete(candidate);state.generation++;state.active={sequence:token.sequence,binding:binding(token.sequence)};
   state.catalogueView=clone(token.target);state.activations.push(token.sequence);state.syncNeeded=false;
  },
  discardRules(candidate){const token=state.tokens.get(candidate);if(token){state.tokens.delete(candidate);state.discards.push(token.sequence);state.events.push('discard:'+token.sequence);}},
  activateEmbedded(){throw Error('The paired model must use prepareEmbeddedRules for embedded activation');},
  catalogueNeedsSynchronization:()=>state.syncNeeded
 };
 if(options.embedded)backend.prepareEmbeddedRules=()=>prepare(embedded);
 const transport={
  async check(){state.transportChecks++;return{pass:true,available:false,status:'RULES_UNCHANGED'};},
  async download(){state.transportDownloads++;throw Error('Unexpected model download');}
 };
 let updater;
 return{state,store,backend,snapshot,externalWrite,
  create(){updater=Factory.create({store,backend,transport,busyAnalysis:()=>state.busyAnalysis});return updater;},
  cancel:()=>updater.cancel(),resetLogs(){state.events=[];state.batches=[];state.singleCommits=0;state.prepares=[];state.activations=[];state.discards=[];}};
}
async function started(options={}){const e=environment(options),u=e.create();await u.ready;return{...e,u};}
function storedOptions(){return{
 native:record(packet(5),packet(3),{highWaterSequence:6,automatic:false,retainedNativeMeta:'retain'},8),
 catalogue:record(catalogue(5),catalogue(3),{retainedCatalogueMeta:'retain'},11)
};}

(async()=>{
 const checks=[];
 const test=async(name,work)=>{await work();checks.push({name,pass:true});console.log('PASS '+name);};
 await test('Pair installation commits both channels by their captured CAS revisions before activation',async()=>{
  const e=await started();e.resetLogs();let durableBeforeActivation=false;
  e.state.afterBatch=({phase})=>{if(phase!=='publish')return;durableBeforeActivation=e.state.records.get('native-rules').current.release.sequence===1&&
   e.state.records.get('catalogue').current.nativeRulesBinding.scriptsCommit===binding(1).scriptsCommit&&e.state.active.sequence===0;};
  const result=await e.u.apply({packet:packet(1)});
  assert.equal(result.pass,true);assert.equal(result.status,'RULES_INSTALLED');assert.equal(durableBeforeActivation,true);
  assert.deepEqual(e.state.events,['prepare:1','batch:publish','activate:1']);
  assert.deepEqual(e.state.batches[0].expectedRevisions,{'native-rules':0,catalogue:0});
  assert.equal(e.state.active.sequence,1);assert.deepEqual(e.state.catalogueView,catalogue(1));
  assert.deepEqual(e.state.records.get('native-rules').previous,embedded);assert.equal(e.state.singleCommits,0);e.u.close();
 });
 await test('A quota failure before paired commit preserves both durable histories and both active views',async()=>{
  const e=await started();e.resetLogs();const before=e.snapshot(),view=clone(e.state.catalogueView);e.state.failQuota=true;
  const result=await e.u.apply({packet:packet(1)});
  assert.equal(result.pass,false);assert.equal(result.status,'QUOTA_EXCEEDED');assert.deepEqual(e.snapshot(),before);
  assert.equal(e.state.active.sequence,0);assert.deepEqual(e.state.catalogueView,view);assert.deepEqual(e.state.discards,[1]);e.u.close();
 });
 await test('A stale catalogue CAS aborts the entire pair without reverting another writer',async()=>{
  const e=await started();e.resetLogs();let other;
  e.state.beforeBatch=({phase})=>{if(phase==='publish'){e.externalWrite('catalogue',{writer:'other catalogue'},{writer:'other'});other=e.snapshot();}};
  const result=await e.u.apply({packet:packet(1)});
  assert.equal(result.status,'UPDATE_STORAGE_STALE_CONTEXT');assert.deepEqual(e.snapshot(),other);
  assert.equal(e.state.records.get('native-rules').current,null);assert.equal(e.state.active.sequence,0);assert.deepEqual(e.state.discards,[1]);e.u.close();
 });
 await test('A stale native CAS also preserves catalogue history without a partial write',async()=>{
  const e=await started();e.resetLogs();let other;
  e.state.beforeBatch=({phase})=>{if(phase==='publish'){e.externalWrite('native-rules',packet(9),{writer:'other native'});other=e.snapshot();}};
  const result=await e.u.apply({packet:packet(1)});
  assert.equal(result.status,'UPDATE_STORAGE_STALE_CONTEXT');assert.deepEqual(e.snapshot(),other);
  assert.equal(e.state.records.get('catalogue').current,null);assert.equal(e.state.active.sequence,0);e.u.close();
 });
 await test('Failed activation compensates both channels with their exact prior slots and metadata',async()=>{
  const e=await started(storedOptions());assert.equal(e.u.status().status,'RULES_RESTORED');e.resetLogs();const before=e.snapshot();
  e.state.failActivate=true;const result=await e.u.apply({packet:packet(7)});
  assert.equal(result.pass,false);assert.equal(result.status,'RULES_CONTEXT_CHANGED');
  for(const channel of ['native-rules','catalogue']){
   assert.deepEqual(content(e.state.records.get(channel)),content(before[channel]));
   assert.equal(e.state.records.get(channel).revision,before[channel].revision+2);
  }
  assert.equal(e.state.active.sequence,5);assert.deepEqual(e.state.catalogueView,catalogue(5));
  assert.deepEqual(e.state.batches.map(row=>row.phase),['publish','compensate']);
  assert(e.state.batches[1].entries.every(entry=>entry.restorePrevious&&entry.replaceMetadata));
  assert.equal(e.u.status().highWaterSequence,6);e.u.close();
 });
 await test('A writer after publication blocks all compensation and keeps the unaffected new slot intact',async()=>{
  const e=await started();e.resetLogs();let raced;
  e.state.failActivate=true;e.state.beforeBatch=({phase})=>{if(phase==='compensate'){
   e.externalWrite('catalogue',{writer:'newer catalogue after publication'},{writer:'newer'});raced=e.snapshot();
  }};
  const result=await e.u.apply({packet:packet(1)});
  assert.equal(result.status,'RULES_RECOVERY_CONFLICT');assert.equal(result.storageRestored,false);assert.equal(result.reloadRequired,true);
  assert.deepEqual(e.snapshot(),raced);assert.equal(e.state.records.get('native-rules').current.release.sequence,1);
  assert.equal(e.state.records.get('catalogue').current.writer,'newer catalogue after publication');assert.equal(e.state.active.sequence,0);e.u.close();
 });
 await test('Reload repairs a mismatched catalogue atomically without rotating the saved native previous slot',async()=>{
  const options=storedOptions();options.catalogue=record(catalogue(2),catalogue(1),{oldCatalogueMeta:'retain'},4);
  const e=await started(options),saved=e.state.records.get('native-rules');
  assert.equal(e.u.status().status,'RULES_RESTORED');assert.equal(e.state.active.sequence,5);assert.deepEqual(e.state.catalogueView,catalogue(5));
  assert.deepEqual(saved.current,options.native.current);assert.deepEqual(saved.previous,options.native.previous);
  assert.equal(saved.meta.retainedNativeMeta,'retain');assert.equal(saved.meta.highWaterSequence,6);assert.equal(saved.meta.automatic,false);
  assert.equal(saved.revision,options.native.revision+1);assert.equal(e.state.batches[0].entries[0].preservePrevious,true);
  assert.deepEqual(e.state.records.get('catalogue').previous,catalogue(2));e.u.close();
 });
 await test('Embedded boot prepares both components and commits the pair before activating sequence zero',async()=>{
  const e=await started({embedded:true});
  assert.equal(e.u.status().status,'EMBEDDED_RULES');assert.deepEqual(e.state.prepares,[0]);assert.deepEqual(e.state.activations,[0]);
  assert.deepEqual(e.state.events,['prepare:0','batch:publish','activate:0']);
  assert.deepEqual(e.state.records.get('native-rules').current,embedded);assert.deepEqual(e.state.catalogueView,catalogue(0));
  assert.equal(e.state.batches[0].entries[0].preservePrevious,true);e.u.close();
 });
 await test('Embedded rollback synchronizes catalogue and retains the attained sequence floor',async()=>{
  const e=await started({embedded:true});assert.equal((await e.u.apply({packet:packet(1)})).pass,true);e.resetLogs();
  const result=await e.u.rollback();assert.equal(result.status,'RULES_ROLLED_BACK');assert.equal(result.sequence,0);
  assert.deepEqual(e.state.records.get('native-rules').current,embedded);assert.deepEqual(e.state.records.get('native-rules').previous,packet(1));
  assert.deepEqual(e.state.records.get('catalogue').current,catalogue(0));assert.deepEqual(e.state.catalogueView,catalogue(0));
  assert.equal(e.u.status().highWaterSequence,1);assert.equal(e.state.records.get('native-rules').meta.highWaterSequence,1);
  assert.equal((await e.u.apply({packet:packet(1)})).status,'RULES_SEQUENCE_DOWNGRADE_OR_REUSE');e.u.close();
 });
 await test('Explicit catalogue synchronization retains the native current and previous histories',async()=>{
  const e=await started(storedOptions());e.resetLogs();const prior=clone(e.state.records.get('native-rules'));
  e.externalWrite('catalogue',{schema:'model-catalogue/v1',writer:'independent update'},{writer:'independent'});
  e.state.catalogueView=clone(e.state.records.get('catalogue').current);e.state.syncNeeded=true;
  const result=await e.u.synchronizeCatalogue();assert.equal(result.status,'RULES_CATALOGUE_SYNCHRONIZED');
  const saved=e.state.records.get('native-rules');assert.deepEqual(saved.current,prior.current);assert.deepEqual(saved.previous,prior.previous);
  assert.equal(saved.meta.highWaterSequence,6);assert.equal(saved.meta.automatic,false);assert.equal(e.state.active.sequence,5);
  assert.deepEqual(e.state.catalogueView,catalogue(5));assert.equal(e.state.batches[0].entries[0].preservePrevious,true);e.u.close();
 });
 await test('Unchanged feed checks repair a stale catalogue through the same preserve-history path',async()=>{
  const e=await started(storedOptions());e.resetLogs();const previous=clone(e.state.records.get('native-rules').previous);
  e.externalWrite('catalogue',{writer:'catalogue-only change'});e.state.catalogueView=clone(e.state.records.get('catalogue').current);e.state.syncNeeded=true;
  const result=await e.u.check({install:true});assert.equal(result.status,'RULES_CATALOGUE_SYNCHRONIZED');
  assert.equal(e.state.transportChecks,1);assert.equal(e.state.transportDownloads,0);assert.deepEqual(e.state.records.get('native-rules').previous,previous);e.u.close();
 });
 await test('Stale catalogue assertions reject a candidate before either channel is written',async()=>{
  const e=await started();e.resetLogs();const before=e.snapshot();e.state.onPrepared=()=>{e.state.staleCatalogue=true;};
  const result=await e.u.apply({packet:packet(1)});assert.equal(result.status,'CATALOGUE_PUBLICATION_STALE');
  assert.deepEqual(e.snapshot(),before);assert.equal(e.state.batches.length,0);assert.equal(e.state.singleCommits,0);assert.deepEqual(e.state.discards,[1]);e.u.close();
 });
 await test('Restore discards an awaited stale candidate and retries only the current native revision',async()=>{
  const options=storedOptions();options.catalogue=record(catalogue(2),catalogue(1),{},4);
  const e=environment(options),gate={started:deferred(),release:deferred()};e.state.blockNextPreparation=gate;
  const u=e.create();await gate.started.promise;e.externalWrite('native-rules',packet(7),{highWaterSequence:7});gate.release.resolve();await u.ready;
  assert.equal(u.status().status,'RULES_RESTORED');assert.deepEqual(e.state.prepares,[5,7]);assert.deepEqual(e.state.discards,[5]);
  assert.deepEqual(e.state.activations,[7]);assert.equal(e.state.active.sequence,7);assert.deepEqual(e.state.catalogueView,catalogue(7));
  assert(e.state.batches.every(batch=>batch.entries.find(row=>row.channel==='native-rules').payload.release.sequence===7));
  assert.deepEqual(e.state.records.get('native-rules').previous,packet(5));u.close();
 });
 await test('Cancellation after the durable pair write compensates both original null slots',async()=>{
  const e=await started();e.resetLogs();const before=e.snapshot();
  e.state.afterBatch=({phase})=>{if(phase==='publish')e.cancel();};
  const result=await e.u.apply({packet:packet(1)});assert.equal(result.status,'CANCELLED');
  for(const channel of ['native-rules','catalogue'])assert.deepEqual(content(e.state.records.get(channel)),content(before[channel]));
  assert.equal(e.state.active.sequence,0);assert.deepEqual(e.state.activations,[]);assert.deepEqual(e.state.discards,[1]);e.u.close();
 });
 await test('An already matching durable catalogue is not rewritten or rotated during native installation',async()=>{
  const cat=record(catalogue(1),{old:'catalogue history'},{catalogueMeta:'preserve'},4),e=await started({catalogue:cat});e.resetLogs();
  const before=clone(e.state.records.get('catalogue')),result=await e.u.apply({packet:packet(1)});
  assert.equal(result.pass,true);assert.deepEqual(e.state.records.get('catalogue'),before);assert.equal(e.state.singleCommits,1);
  assert.equal(e.state.batches.length,0);assert.equal(e.state.active.sequence,1);assert.deepEqual(e.state.catalogueView,catalogue(1));e.u.close();
 });
 await test('Embedded bootstrap quota failure discards preparation and preserves every saved slot',async()=>{
  const e=environment({embedded:true});e.state.failQuota=true;const before=e.snapshot(),u=e.create();await u.ready;
  assert.equal(u.status().status,'RULES_RESTORE_FAILED_EMBEDDED_PRESERVED');assert.deepEqual(e.snapshot(),before);
  assert.deepEqual(e.state.discards,[0]);assert.deepEqual(e.state.activations,[]);assert.equal(e.state.active.sequence,0);u.close();
 });
 console.log(JSON.stringify({schema:'ygo-native-catalogue-transaction-tests/v1',pass:true,checks,
  storageMode:'EXPLICIT_TWO_CHANNEL_CAS_MODEL',backendMode:'EXPLICIT_MODEL',nativeEngineExecuted:false,liveNetworkUsed:false}));
})().catch(cause=>{console.error(cause);process.exitCode=1;});

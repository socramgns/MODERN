'use strict';
// Coordinator tests use explicit synthetic child APIs and an atomic in-memory
// store. Real SQLite, provider transport, IDB transactions and browser DOM are
// covered by their own suites; these fixtures test orchestration invariants.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../src/app/updates.js'),'utf8');
const NOW=Date.parse('2026-11-25T12:00:00Z'),COMMIT='b'.repeat(40);
const copy=structuredClone,hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const tests=[];
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const waitFor=async(predicate,label='expected asynchronous step')=>{const deadline=Date.now()+3000;while(Date.now()<deadline){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,1));}throw Error('Timed out waiting for '+label)};

async function environment(options={}){
 const clock={now:NOW},log=[],channels=new Map(),control={catalogueAvailable:false,applicationAvailable:true,failChannels:new Set(),batchFailures:[],formatRestoreFailures:0,...options.control};
 class TestDate extends Date{constructor(...args){super(...(args.length?args:[clock.now]))}static now(){return clock.now}}
 const row=[1,'Retained card','Base printed text',33,16,1,'cards.cdb',1,1000,1000,4,'0',3,0,0];
 const baseRows=[row],baseManifest={cardCount:1,cardsSha256:hash(baseRows),sourceCommit:'a'.repeat(40)};
 const rows=[copy(row),[10,'New exact primary','Technical data only',33,16,NOW,'cards.cdb',1,2000,1000,4,'0',3,0,0]];rows[0][8]=2400;
 const candidate={schema:'ygo-runtime-catalogue/v1',hashEncoding:'JSON.stringify/UTF-8',sourceCommit:COMMIT,sourceVersion:COMMIT,retrievalMode:'IMMUTABLE_COMMIT',checkedAt:new TestDate().toISOString(),rows,
  manifest:{sourceCommit:COMMIT,sourceVersion:COMMIT,cardCount:rows.length,cardsSha256:hash(rows),hashEncoding:'JSON.stringify/UTF-8'}};
 const snapshot=(format,version='embedded')=>({format,data:[{id:1,max:1}],effectiveDate:'2026-10-19',datePrecision:'DAY',version,source:'https://example.org/synthetic-reviewed/'+format,complete:true,checkedAt:new TestDate(clock.now-5000).toISOString(),identity:format+':'+version,officiallyCertified:false});
 const live={catalogue:null,rows:copy(baseRows),formats:Object.fromEntries(['tcg','ocg','goat'].map(key=>[key,snapshot(key)]))};
 for(const [channel,saved]of Object.entries(options.initial||{}))channels.set(channel,{current:null,previous:null,meta:{},revision:0,issues:[],...copy(saved)});
 function saved(channel){return copy(channels.get(channel)||{current:null,previous:null,meta:{},revision:0,issues:[]})}
 const store={ready:options.storeReady||Promise.resolve(),status:()=>({available:options.durable!==false,durable:options.durable!==false,status:options.durable===false?'UNAVAILABLE':'DURABLE'}),
  async load(channel){log.push({type:'load',channel});if(control.failLoadChannels?.has(channel))throw Error('SYNTHETIC_LOAD_FAILURE');return saved(channel)},
  async setMeta(channel,metadata){log.push({type:'metadata',channel,metadata:copy(metadata)});if(control.failMetadata)throw Error('SYNTHETIC_METADATA_FAILURE');const old=saved(channel);channels.set(channel,{...old,revision:old.revision+1,meta:{...old.meta,...copy(metadata)}});return{pass:true,durable:true}},
  async commit(channel,payload,metadata={},options={}){if(control.failChannels.has(channel))throw Error('SYNTHETIC_STORAGE_FAILURE');const result=await this.commitBatch([{channel,payload,metadata}],options.expectedRevision===undefined?{}:{expectedRevisions:{[channel]:options.expectedRevision}});return{pass:true,durable:true,...result.channels[0]}},
  async commitBatch(entries,options={}){
   const expected=copy(options.expectedRevisions),keys=entries.map(entry=>entry.channel);
   if(expected!==undefined&&(!expected||typeof expected!=='object'||Array.isArray(expected)||Object.keys(expected).length!==keys.length||keys.some(key=>!Object.hasOwn(expected,key)||!Number.isSafeInteger(expected[key])||expected[key]<0)))throw Object.assign(Error('INVALID_UPDATE_EXPECTED_REVISIONS'),{code:'INVALID_UPDATE_EXPECTED_REVISIONS'});
   log.push({type:'batch-attempt',entries:copy(entries),options:copy(options)});
   if(control.beforeBatch)await control.beforeBatch(entries,options);
   if(expected&&keys.some(key=>saved(key).revision!==expected[key])){log.push({type:'batch-conflict',channels:keys});throw Object.assign(Error('UPDATE_STORAGE_STALE_CONTEXT'),{code:'UPDATE_STORAGE_STALE_CONTEXT'})}
   if(control.batchFailures.shift()||entries.some(entry=>control.failChannels.has(entry.channel))){log.push({type:'batch-failed'});throw Error('SYNTHETIC_ATOMIC_BATCH_FAILURE')}
   // Prepare every record before replacing any channel. This is an atomic
   // storage fixture, not a substitute for the actual IndexedDB test suite.
   const next=new Map(channels);
   for(const entry of entries){const old=saved(entry.channel);next.set(entry.channel,{current:copy(entry.payload),previous:old.current,meta:{...old.meta,...copy(entry.metadata||{})},revision:old.revision+1,issues:[]})}
   channels.clear();for(const [key,value]of next)channels.set(key,value);
   log.push({type:'batch-committed',channels:keys});return{pass:true,durable:true,channels:keys.map(channel=>({channel,...saved(channel)}))};
  },
  async rollback(channel){const old=saved(channel);if(control.failChannels.has(channel))throw Error('SYNTHETIC_STORAGE_FAILURE');channels.set(channel,{...old,revision:old.revision+1,current:old.previous,previous:old.current});log.push({type:'store-rollback',channel});return{pass:true,durable:true}}
 };
 const W={navigator:{onLine:options.online!==false},crypto:crypto.webcrypto,YGOUpdateStore:store,
  YGO_UPDATE_POLICY:{automatic:true,catalogueTtlMs:1000,applicationTtlMs:1000,retryDelayMs:100,...options.policy},
  YGO_BUILD_MANIFEST:{buildId:'c'.repeat(64),revision:'2026.11-stable.25',catalogSha256:baseManifest.cardsSha256},YGO_CATALOG_MANIFEST:copy(baseManifest),
  YGOComboWorkbench:{isBusy:false},YGOAdvancedWorkbench:{isBusy:false},__REMOTE_EXECUTED:false,
  dispatchEvent:event=>{log.push({type:'event',name:event.type})},addEventListener:(name,fn)=>{log.push({type:'listener',name})},
  fetch:()=>{throw Error('Coordinator must delegate source networking')}
 };
 function publishCatalogue(payload){live.catalogue=copy(payload);live.rows=copy(payload?.rows||baseRows);W.YGO_CATALOG_MANIFEST=copy(payload?.manifest||baseManifest);log.push({type:'catalogue-published',hash:W.YGO_CATALOG_MANIFEST.cardsSha256})}
 const validateCatalogue=async payload=>{
  log.push({type:'catalogue-validate'});
  const valid=payload?.schema==='ygo-runtime-catalogue/v1'&&Array.isArray(payload.rows)&&payload.manifest?.cardsSha256===hash(payload.rows)&&payload.rows[0]?.[0]===1&&payload.rows[0]?.[1]===row[1]&&new Set(payload.rows.map(row=>row[0])).size===payload.rows.length;
  return valid?{pass:true,status:'RUNTIME_CATALOGUE_VALIDATED',payload:copy(payload)}:{pass:false,status:'INVALID_RUNTIME_CATALOGUE'};
 };
 W.YGODataCatalog={ready:options.catalogReady||Promise.resolve(),status:()=>({cardCount:live.rows.length,expectedCount:live.rows.length,sourceCommit:W.YGO_CATALOG_MANIFEST.sourceCommit}),baseSnapshot:()=>({rows:copy(baseRows),manifest:copy(baseManifest)}),rawRows:()=>copy(live.rows),runtimeSnapshot:()=>copy(live.catalogue),validateRuntimeSnapshot:validateCatalogue,
  async installRuntimeSnapshot(payload){log.push({type:'catalogue-install'});const validation=await validateCatalogue(payload);if(!validation.pass)return validation;try{await store.commit('catalogue',validation.payload);publishCatalogue(validation.payload);return{pass:true,status:'RUNTIME_CATALOGUE_INSTALLED'}}catch(error){return{pass:false,status:'CATALOGUE_PERSIST_FAILED',error:error.message,previousPreserved:true}}},
  async restoreRuntimeSnapshot(){log.push({type:'catalogue-restore'});const item=await store.load('catalogue');if(control.catalogueRestoreFailure)return{pass:false,status:'SYNTHETIC_CATALOGUE_RESTORE_FAILED'};if(item.current){const result=await validateCatalogue(item.current);if(!result.pass)return result;}publishCatalogue(item.current);return{pass:true,status:'CATALOGUE_RESTORED'}},
  async rollbackRuntimeSnapshot(){try{await store.rollback('catalogue');return await this.restoreRuntimeSnapshot()}catch(error){return{pass:false,status:'CATALOGUE_ROLLBACK_FAILED',error:error.message,previousPreserved:true}}}
 };
 W.YGOCatalogUpdater={
  async check(config){log.push({type:'catalogue-check',signal:config.signal});if(control.catalogueCheck)return control.catalogueCheck(config);return control.catalogueAvailable?{status:'available',available:true,sourceCommit:COMMIT,sourceVersion:COMMIT}:{status:'unchanged',available:false,sourceCommit:baseManifest.sourceCommit}},
  async download(config){log.push({type:'catalogue-download',sourceCommit:config.sourceCommit,sourceVersion:config.sourceVersion,signal:config.signal});if(control.catalogueDownload)return control.catalogueDownload(config);return{status:'candidate',payload:copy(candidate)}}
 };
 const keyOf=value=>['tcg','ocg','goat'].includes(value)?value:null;
 const validateFormat=(format,value)=>{log.push({type:'format-validate',format});const valid=keyOf(format)&&value?.format===format&&value.identity===format+':'+value.version&&value.complete===true&&Array.isArray(value.data)&&value.data.every(row=>Number.isSafeInteger(row.id)&&row.id>0&&Number.isInteger(row.max)&&row.max>=0&&row.max<=3);return valid?{pass:true,snapshot:copy(value)}:{pass:false,status:'INVALID_SNAPSHOT'}};
 W.YGOFormats={ready:options.formatsReady||Promise.resolve(),policies:{tcg:{},ocg:{},goat:{}},keyOf,validateSnapshot:validateFormat,
  freshness(format,{online=true}={}){const current=live.formats[format];return{format,status:online?'STALE_TECHNICAL_SNAPSHOT':'OFFLINE_CACHED',stale:true,offline:!online,version:current.version,checkedAt:current.checkedAt,officiallyCertified:false}},
  async refreshStaleSnapshots(config){log.push({type:'formats-refresh',config});if(control.formatsRefresh)return control.formatsRefresh(config);const results=[];for(const format of config.formats){const value=snapshot(format,'updated');value.checkedAt=new TestDate().toISOString();await store.commit('formats:'+format,value);live.formats[format]=copy(value);log.push({type:'format-published',format,version:value.version});results.push({format,pass:true,status:'SNAPSHOT_INSTALLED'})}return{pass:true,status:'FORMAT_REFRESH_COMPLETE',results}},
  async restore(){log.push({type:'formats-restore'});if(control.formatRestoreFailures>0){control.formatRestoreFailures--;return{pass:false,status:'SYNTHETIC_FORMAT_RESTORE_FAILED'}}for(const format of Object.keys(this.policies)){const value=(await store.load('formats:'+format)).current;if(value){const checked=validateFormat(format,value);if(!checked.pass)return checked;live.formats[format]=checked.snapshot}else live.formats[format]=snapshot(format);log.push({type:'format-published',format,version:live.formats[format].version})}return{pass:true,status:'FORMATS_RESTORED'}},
  async rollbackSnapshot(format){if(!keyOf(format))return{pass:false,status:'UNKNOWN_FORMAT'};try{await store.rollback('formats:'+format);return this.restore()}catch(error){return{pass:false,status:'FORMAT_ROLLBACK_FAILED',error:error.message}}}
 };
 const html='<!doctype html><html><script>window.__REMOTE_EXECUTED=true;throw Error("DOWNLOADED_CODE_EXECUTED");</script></html>',bytes=new TextEncoder().encode(html);
 const appCandidate={schema:'ygo-application-candidate/v1',pass:true,available:true,status:'UPDATE_AVAILABLE',checkedAt:new TestDate().toISOString(),
  manifest:{schema:'ygo-application-release/v1',revision:'2026.11-stable.26',buildId:'d'.repeat(64),htmlSha256:crypto.createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,htmlPath:'Analizador_YuGiOh.html'},source:{repository:'socramgns/MODERN',feedBranch:'actualizaciones/analizador-yugioh',immutable:true,commit:COMMIT}};
 W.YGOApplicationUpdater={
  async check(config={}){log.push({type:'application-check',signal:config.signal});if(control.applicationCheck)return control.applicationCheck(config);return control.applicationAvailable?copy(appCandidate):{pass:true,available:false,status:'UP_TO_DATE'}},
  async download(config){log.push({type:'application-download',candidate:copy(config.candidate)});if(control.applicationDownload)return control.applicationDownload(config);return{pass:true,verified:true,status:'VERIFIED_HTML_DOWNLOAD',bytes,filename:'Analizador_YuGiOh_2026.11-stable.26.html',sha256:appCandidate.manifest.htmlSha256,workingCopyPreserved:true,autoInstalled:false}}
 };
 const context=vm.createContext({window:W,structuredClone,TextEncoder,TextDecoder,Uint8Array,AbortController,Date:TestDate,console,Blob,URL,
  CustomEvent:class CustomEvent{constructor(type,options){this.type=type;this.detail=options?.detail}},setTimeout:()=>{throw Error('DOM-free coordinator must not schedule timers')},clearTimeout:()=>{}});
 vm.runInContext(source,context,{filename:'updates.js'});
 if(options.awaitReady!==false)assert.equal(await W.YGOUpdates.ready,true);
 return{W,U:W.YGOUpdates,store,channels,control,clock,log,live,candidate,appCandidate,snapshot,saved,
  calls:type=>log.filter(item=>item.type===type),state:()=>copy({catalogue:live.catalogue,rows:live.rows,formats:live.formats,settings:saved('settings').current}),
  async backup(){const body={schema:'ygo-analyzer-update-backup/v1',exportedAt:new TestDate().toISOString(),application:{buildId:W.YGO_BUILD_MANIFEST.buildId,revision:W.YGO_BUILD_MANIFEST.revision},baseCatalogueHash:baseManifest.cardsSha256,catalogue:copy(candidate),formats:[{format:'tcg',snapshot:snapshot('tcg','backup'),metadata:{lastStatus:'BACKUP_FIXTURE'}}],settings:{automatic:false},officialSourceCertified:false};return{...body,integrity:{algorithm:'SHA-256',encoding:'JSON.stringify/UTF-8',sha256:hash(body)}}}
 };
}
async function test(name,run){try{await run();tests.push({name,pass:true})}catch(error){tests.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack)}}
const noNetwork=h=>assert.equal(h.log.filter(row=>['catalogue-check','catalogue-download','formats-refresh','application-check','application-download'].includes(row.type)).length,0);
const component=(result,name)=>result.results.find(row=>row.component===name);
const resign=backup=>{const value=copy(backup);delete value.integrity;return{...value,integrity:{algorithm:'SHA-256',encoding:'JSON.stringify/UTF-8',sha256:hash(value)}}};

async function run(){
 await test('Ready waits for child initialization and restores preferences without DOM or source calls',async()=>{
  const gate=deferred(),h=await environment({awaitReady:false,catalogReady:gate.promise,initial:{settings:{current:{automatic:false}},catalogue:{meta:{lastSuccessAt:new Date(NOW-100).toISOString(),lastStatus:'UNCHANGED'}}}});
  assert.equal(h.U.status().ready,false);noNetwork(h);gate.resolve();assert.equal(await h.U.ready,true);assert.equal(h.U.status().automatic,false);assert.equal(h.U.status().catalogue.lastCheck.status,'UNCHANGED');noNetwork(h);
 });
 await test('Offline checks and unavailable durable storage retain all live data without network',async()=>{
  for(const options of [{online:false},{durable:false}]){const h=await environment(options),before=h.state();const result=await h.U.check({force:true});assert.equal(result.pass,false);assert.equal(result.status,options.online===false?'OFFLINE_USING_LAST_GOOD':'DURABLE_STORAGE_REQUIRED');noNetwork(h);assert.deepEqual(h.state(),before);assert.equal(h.U.isBusy,false)}
 });
 await test('Concurrent checks deduplicate one network job and clear busy state',async()=>{
  const gate=deferred(),h=await environment({control:{catalogueCheck:()=>gate.promise}}),first=h.U.check({force:true,formats:false,application:false});await waitFor(()=>h.calls('catalogue-check').length===1);
  const second=await h.U.check({force:true});assert.equal(second.status,'UPDATE_ALREADY_RUNNING');assert.equal(h.U.isBusy,true);gate.resolve({status:'unchanged'});assert.equal((await first).pass,true);assert.equal(h.calls('catalogue-check').length,1);assert.equal(h.U.isBusy,false);
 });
 await test('Active analysis blocks checks, pending installation and rollback publication',async()=>{
  const h=await environment({control:{catalogueAvailable:true}});await h.U.check({force:true,apply:false,formats:false,application:false});h.W.YGOComboWorkbench.isBusy=true;const before=h.state(),checks=h.calls('catalogue-check').length;
  assert.equal((await h.U.check({force:true})).status,'ANALYSIS_BUSY');assert.equal((await h.U.applyCatalogue()).status,'ANALYSIS_BUSY');assert.equal((await h.U.rollbackCatalogue()).status,'ANALYSIS_BUSY');assert.equal(h.calls('catalogue-check').length,checks);assert.deepEqual(h.state(),before);
 });
 await test('TTL skips fresh catalogue/application checks and retries after bounded failure backoff',async()=>{
  const recent={lastSuccessAt:new Date(NOW-10).toISOString()},h=await environment({initial:{catalogue:{meta:recent},application:{meta:recent}}});
  await h.U.check({formats:false});noNetwork(h);h.clock.now+=1100;await h.U.check({formats:false});assert.equal(h.calls('catalogue-check').length,1);assert.equal(h.calls('application-check').length,1);
  const failed=await environment({control:{catalogueCheck:async()=>({status:'error',error:{code:'NETWORK_FAILURE'}})}});assert.equal((await failed.U.check({formats:false,application:false})).pass,false);await failed.U.check({formats:false,application:false});assert.equal(failed.calls('catalogue-check').length,1);failed.clock.now+=101;await failed.U.check({formats:false,application:false});assert.equal(failed.calls('catalogue-check').length,2);
 });
 await test('Future stored clocks cannot suppress update checks indefinitely',async()=>{
  const future=new Date(NOW+86400000).toISOString(),h=await environment({initial:{catalogue:{meta:{lastAttemptAt:future,lastSuccessAt:future}},application:{meta:{lastAttemptAt:future,lastSuccessAt:future}}}});
  await h.U.check({formats:false});assert.equal(h.calls('catalogue-check').length,1);assert.equal(h.calls('application-check').length,1);
 });
 await test('Format failures back off independently and retry at the exact fifteen-minute boundary',async()=>{
  const retryDelayMs=15*60*1000,h=await environment({policy:{retryDelayMs,formatsTtlMs:123456}}),freshness=h.W.YGOFormats.freshness;
  const attempts={tcg:{lastFailure:'NETWORK_FAILURE',lastAttemptAt:new Date(NOW-retryDelayMs+1).toISOString()},ocg:{lastAttemptAt:new Date(NOW).toISOString()},goat:{lastFailure:'NETWORK_FAILURE',lastAttemptAt:new Date(NOW-retryDelayMs).toISOString()}};
  h.W.YGOFormats.freshness=(format,options)=>({...freshness(format,options),...attempts[format]});
  const first=await h.U.check({catalogue:false,application:false}),config=h.calls('formats-refresh')[0].config;
  assert.equal(first.pass,true);assert.deepEqual(Array.from(config.formats),['ocg','goat']);assert.equal(config.force,false);assert.equal(config.ttlMs,123456);assert.equal(config.online,true);assert.equal(config.signal.aborted,false);assert.equal(h.live.formats.tcg.version,'embedded');assert.equal(h.live.formats.ocg.version,'updated');assert.equal(h.live.formats.goat.version,'updated');
  h.clock.now++;await h.U.check({catalogue:false,application:false});assert.equal(h.calls('formats-refresh').length,2);assert.deepEqual(Array.from(h.calls('formats-refresh')[1].config.formats),['tcg','ocg','goat']);assert.equal(h.live.formats.tcg.version,'updated');
 });
 await test('Recent failures suppress all format source work until an explicit forced check',async()=>{
  const h=await environment({policy:{retryDelayMs:15*60*1000}}),freshness=h.W.YGOFormats.freshness,before=h.state();
  h.W.YGOFormats.freshness=(format,options)=>({...freshness(format,options),lastFailure:'NETWORK_FAILURE',lastAttemptAt:new Date(NOW).toISOString()});
  const skipped=await h.U.check({catalogue:false,application:false});assert.equal(skipped.pass,true);assert.equal(component(skipped,'formats'),undefined);noNetwork(h);assert.deepEqual(h.state(),before);assert.equal(h.U.isBusy,false);assert.equal(h.U.isPublishing,false);
  const forced=await h.U.check({force:true,catalogue:false,application:false});assert.equal(component(forced,'formats').pass,true);assert.equal(h.calls('formats-refresh').length,1);assert.deepEqual(Array.from(h.calls('formats-refresh')[0].config.formats),['tcg','ocg','goat']);assert.equal(h.calls('formats-refresh')[0].config.force,true);
 });
 await test('Future, malformed and absent format attempt clocks cannot suppress retries',async()=>{
  const h=await environment({policy:{retryDelayMs:15*60*1000}}),freshness=h.W.YGOFormats.freshness,attempts={tcg:new Date(NOW+86400000).toISOString(),ocg:'invalid-date'};
  h.W.YGOFormats.freshness=(format,options)=>({...freshness(format,options),lastFailure:'NETWORK_FAILURE',lastAttemptAt:attempts[format]});
  const result=await h.U.check({catalogue:false,application:false});assert.equal(result.pass,true);assert.equal(h.calls('formats-refresh').length,1);assert.deepEqual(Array.from(h.calls('formats-refresh')[0].config.formats),['tcg','ocg','goat']);assert(Object.values(h.live.formats).every(value=>value.version==='updated'));
 });
 await test('Available catalogue checks download the identified candidate, validate and persist before publication',async()=>{
  const h=await environment({control:{catalogueAvailable:true}}),before=h.W.YGO_CATALOG_MANIFEST.cardsSha256,result=await h.U.check({force:true,formats:false,application:false});
  assert.equal(result.pass,true);assert.equal(component(result,'catalogue').status,'RUNTIME_CATALOGUE_INSTALLED');assert.equal(h.calls('catalogue-download')[0].sourceCommit,COMMIT);assert.equal(h.calls('catalogue-download')[0].sourceVersion,COMMIT);assert.equal(h.calls('catalogue-download')[0].signal,h.calls('catalogue-check')[0].signal);assert(h.calls('catalogue-validate').length>0);
  const persisted=h.log.findIndex(row=>row.type==='batch-committed'&&row.channels.includes('catalogue')),published=h.log.findIndex(row=>row.type==='catalogue-published');assert(persisted>=0&&published>persisted);assert.notEqual(h.W.YGO_CATALOG_MANIFEST.cardsSha256,before);assert.deepEqual(h.saved('catalogue').current,h.live.catalogue);assert.equal(h.U.status().catalogue.pending,false);
 });
 await test('Manual candidate staging does not publish until explicitly applied',async()=>{
  const h=await environment({control:{catalogueAvailable:true}}),before=h.state();const staged=await h.U.check({force:true,apply:false,formats:false,application:false});assert.equal(component(staged,'catalogue').status,'CATALOGUE_READY_TO_APPLY');assert.equal(h.U.status().catalogue.pending,true);assert.deepEqual(h.state(),before);assert.equal(h.calls('catalogue-install').length,0);assert.equal((await h.U.applyCatalogue()).pass,true);assert.equal(h.live.rows.length,2);
 });
 await test('Storage failure or invalid downloaded catalogue retains the old catalogue and pending candidate',async()=>{
  for(const invalid of [false,true]){const h=await environment({control:{catalogueAvailable:true}}),before=h.state();if(invalid){const bad=copy(h.candidate);bad.rows[0][8]=9999;h.control.catalogueDownload=async()=>({status:'candidate',payload:bad})}else h.control.failChannels.add('catalogue');const result=await h.U.check({force:true,formats:false,application:false});assert.equal(result.pass,false);assert.deepEqual(h.state(),before);assert.equal(h.calls('catalogue-published').length,0);assert.equal(h.U.status().catalogue.pending,true);assert.equal(h.U.isBusy,false)}
 });
 await test('Catalogue transport failure still permits independent stale formats and available application',async()=>{
  const h=await environment({control:{catalogueCheck:async()=>({status:'error',error:{code:'HTTP_ERROR'}})}}),before=h.W.YGO_CATALOG_MANIFEST.cardsSha256,result=await h.U.check({force:true});assert.equal(result.pass,false);assert.equal(component(result,'catalogue').pass,false);assert.equal(component(result,'formats').pass,true);assert.equal(component(result,'application').pass,true);assert.equal(h.live.formats.tcg.version,'updated');assert.equal(h.U.status().application.available,true);assert.equal(h.W.YGO_CATALOG_MANIFEST.cardsSha256,before);assert.equal(h.U.status().competitiveCertified,false);assert.equal(h.U.status().automaticHtmlInstallation,false);
 });
 await test('Format provider failure does not hide an available HTML update',async()=>{
  const h=await environment({control:{formatsRefresh:async()=>({pass:false,status:'STALE_USING_LAST_GOOD',previousPreserved:true})}}),before=copy(h.live.formats),result=await h.U.check({force:true,catalogue:false});assert.equal(result.pass,false);assert.equal(component(result,'application').pass,true);assert.deepEqual(h.live.formats,before);assert.equal(h.U.status().application.available,true);
 });
 await test('Cancellation aborts source work, skips later channels and preserves live state',async()=>{
  const started=deferred(),h=await environment({control:{catalogueCheck:({signal})=>new Promise((resolve,reject)=>{started.resolve();signal.addEventListener('abort',()=>{const error=new Error('REQUEST_ABORTED');error.name='AbortError';reject(error)},{once:true})})}}),before=h.state(),job=h.U.check({force:true});await started.promise;assert.equal(h.U.cancel().pass,true);const result=await job;assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(result.pass,false);assert.deepEqual(h.state(),before);assert.equal(h.calls('formats-refresh').length,0);assert.equal(h.calls('application-check').length,0);assert.equal(h.U.isBusy,false);
 });
 await test('Settings publish only after durable save and invalid or failed settings keep previous preference',async()=>{
  const gate=deferred(),h=await environment();h.control.beforeBatch=async entries=>{if(entries[0].channel==='settings')await gate.promise};const pending=h.U.configure({automatic:false});await waitFor(()=>h.calls('batch-attempt').length===1);assert.equal(h.U.status().automatic,true);gate.resolve();assert.equal((await pending).pass,true);assert.equal(h.U.status().automatic,false);assert.deepEqual(h.saved('settings').current,{automatic:false});h.control.beforeBatch=null;h.control.failChannels.add('settings');assert.equal((await h.U.configure({automatic:true})).status,'SETTINGS_NOT_SAVED');assert.equal(h.U.status().automatic,false);assert.equal((await h.U.configure({automatic:true,source:'untrusted'})).status,'INVALID_UPDATE_SETTINGS');assert.deepEqual(h.saved('settings').current,{automatic:false});
 });
 await test('Exported backup digest covers complete data and tampering is rejected before writes',async()=>{
  const h=await environment();await h.store.commit('formats:tcg',h.snapshot('tcg','saved'),{checkedAt:'retained'});const backup=await h.U.exportBackup(),body=copy(backup);delete body.integrity;assert.equal(backup.integrity.sha256,hash(body));assert.equal(backup.formats.length,1);assert.equal(backup.formats[0].metadata.checkedAt,'retained');assert.equal(backup.baseCatalogueHash,h.W.YGO_CATALOG_MANIFEST.cardsSha256);assert.equal((await h.U.validateBackup(JSON.stringify(backup))).pass,true);
  const forged=copy(backup);forged.settings.automatic=false;const writes=h.calls('batch-attempt').length,result=await h.U.importBackup(forged);assert.equal(result.status,'BACKUP_REJECTED');assert.equal(result.error,'BACKUP_DIGEST_MISMATCH');assert.equal(h.calls('batch-attempt').length,writes);
 });
 await test('Even correctly rehashed backups must pass catalogue, identity, duplicate format and base validation',async()=>{
  const h=await environment(),valid=await h.backup();assert.equal((await h.U.validateBackup(valid)).pass,true);
  const cases=[];const badCatalogue=copy(valid);badCatalogue.catalogue.rows[0][8]=9999;cases.push(badCatalogue);const duplicate=copy(valid);duplicate.formats.push(copy(duplicate.formats[0]));cases.push(duplicate);const badIdentity=copy(valid);badIdentity.formats[0].snapshot.identity='forged';cases.push(badIdentity);const wrongBase=copy(valid);wrongBase.catalogue=null;wrongBase.baseCatalogueHash='0'.repeat(64);cases.push(wrongBase);const unknownSetting=copy(valid);unknownSetting.settings.fetch='https://evil.example';cases.push(unknownSetting);const certified=copy(valid);certified.officialSourceCertified=true;cases.push(certified);
  for(const value of cases){const result=await h.U.importBackup(resign(value));assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_REJECTED')}assert.equal(h.calls('batch-attempt').length,0);
 });
 await test('Backup size is bounded before parsing or child validation',async()=>{
  const h=await environment({policy:{maxBackupBytes:128}}),result=await h.U.validateBackup('x'.repeat(129));assert.equal(result.error,'BACKUP_SIZE_LIMIT');assert.equal(h.calls('catalogue-validate').length,0);assert.equal(h.calls('batch-attempt').length,0);
 });
 await test('Backup import commits all channels atomically before live publication',async()=>{
  const gate=deferred(),h=await environment(),backup=await h.backup(),before=h.state();h.control.beforeBatch=async()=>gate.promise;const job=h.U.importBackup(backup);await waitFor(()=>h.calls('batch-attempt').length===1);assert.deepEqual(h.state(),before);assert.equal(h.U.isPublishing,true);gate.resolve();const result=await job;assert.equal(result.pass,true);const committed=h.log.findIndex(row=>row.type==='batch-committed'),published=h.log.findIndex(row=>row.type==='catalogue-published');assert(published>committed);assert.equal(h.calls('batch-committed').length,1);assert.deepEqual(new Set(h.calls('batch-committed')[0].channels),new Set(['catalogue','formats:tcg','settings']));assert.equal(h.live.formats.tcg.version,'backup');assert.equal(h.U.status().automatic,false);assert.equal(h.U.isPublishing,false);
 });
 await test('Atomic batch failure never exposes any candidate catalogue or format',async()=>{
  const h=await environment(),before=h.state(),backup=await h.backup();h.control.batchFailures=[true,false];const result=await h.U.importBackup(backup);assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RESTORE_FAILED');assert.equal(result.previousPreserved,true);assert.deepEqual(h.state(),before);assert(h.calls('catalogue-published').every(row=>row.hash!==backup.catalogue.manifest.cardsSha256));assert(h.calls('format-published').every(row=>row.version!=='backup'));
 });
 await test('Failed live backup publication restores durable previous channels and old live data',async()=>{
  const h=await environment(),before=h.state(),backup=await h.backup();h.control.formatRestoreFailures=1;const result=await h.U.importBackup(backup);assert.equal(result.pass,false);assert.equal(result.error,'BACKUP_PUBLICATION_FAILED');assert.equal(result.previousPreserved,true);assert.deepEqual(h.state(),before);assert.equal(h.calls('batch-committed').length,2);assert.equal(h.calls('catalogue-published').at(-1).hash,h.W.YGO_CATALOG_MANIFEST.cardsSha256);assert.equal(h.U.status().automatic,true);
 });
 await test('An initial backup revision conflict writes no import channels and reloads the newer durable settings',async()=>{
  const h=await environment({initial:{catalogue:{revision:7},settings:{current:{automatic:true},revision:11}}}),backup=resign({...await h.backup(),settings:{automatic:true}});
  h.control.beforeBatch=async()=>{h.control.beforeBatch=null;await h.store.commit('settings',{automatic:false})};
  const result=await h.U.importBackup(backup);
  assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RECOVERY_CONFLICT');assert.equal(result.error,'BACKUP_RECOVERY_CONFLICT');assert.equal(result.operationError,'UPDATE_STORAGE_STALE_CONTEXT');assert.equal(result.recoveryConflict,true);assert.equal(result.previousPreserved,true);assert.equal(result.recoveredCurrent,true);
  assert.equal(h.calls('batch-committed').length,1);assert.equal(h.calls('batch-conflict').length,1);assert.equal(h.saved('catalogue').revision,7);assert.equal(h.saved('catalogue').current,null);assert.equal(h.saved('formats:tcg').revision,0);assert.equal(h.saved('formats:tcg').current,null);assert.deepEqual(h.saved('settings').current,{automatic:false});assert.equal(h.saved('settings').revision,12);assert.equal(h.U.status().automatic,false);
  assert.deepEqual(h.calls('batch-attempt')[0].options.expectedRevisions,{catalogue:7,'formats:tcg':0,settings:11});assert(h.calls('catalogue-published').every(row=>row.hash!==backup.catalogue.manifest.cardsSha256));assert(h.calls('format-published').every(row=>row.version!=='backup'));assert.equal(h.U.isBusy,false);assert.equal(h.U.isPublishing,false);
 });
 await test('Backup compensation preserves a later tab catalogue and all unchanged imported channels on conflict',async()=>{
  const h=await environment({initial:{catalogue:{revision:7},'formats:tcg':{revision:5},settings:{current:{automatic:true},revision:11}}}),backup=await h.backup(),restore=h.W.YGOFormats.restore,keys=['catalogue','formats:tcg','settings'];
  const other=copy(backup.catalogue);other.rows.push([20,'Other tab retained identity','Synthetic technical row',17,16,NOW,'cards.cdb',1,500,500,1,'0',3,0,0]);other.manifest.cardCount=other.rows.length;other.manifest.cardsSha256=hash(other.rows);let durable;
  h.W.YGOFormats.restore=async()=>{h.W.YGOFormats.restore=restore;await h.store.commit('catalogue',other);durable=Object.fromEntries(keys.map(key=>[key,h.saved(key)]));return{pass:false,status:'SYNTHETIC_PUBLICATION_FAILURE'}};
  const result=await h.U.importBackup(backup);
  assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RECOVERY_CONFLICT');assert.equal(result.error,'BACKUP_RECOVERY_CONFLICT');assert.equal(result.operationError,'BACKUP_PUBLICATION_FAILED');assert.equal(result.recoveryConflict,true);assert.equal(result.previousPreserved,false);assert.equal(result.recoveredCurrent,true);
  assert.equal(h.calls('batch-committed').length,2);assert.equal(h.calls('batch-conflict').length,1);assert.equal(h.calls('batch-attempt').length,3);assert.deepEqual(Object.fromEntries(keys.map(key=>[key,h.saved(key)])),durable);assert.deepEqual(h.live.catalogue,other);assert.equal(h.live.formats.tcg.version,'backup');assert.equal(h.U.status().automatic,false);
  assert.deepEqual(h.calls('batch-attempt')[0].options.expectedRevisions,{catalogue:7,'formats:tcg':5,settings:11});assert.deepEqual(h.calls('batch-attempt')[2].options.expectedRevisions,{catalogue:8,'formats:tcg':6,settings:12});assert.equal(h.U.isBusy,false);assert.equal(h.U.isPublishing,false);
  const next=copy(h.live.catalogue);next.rows[0][8]=2600;next.manifest.cardsSha256=hash(next.rows);assert.equal((await h.W.YGODataCatalog.installRuntimeSnapshot(next)).pass,true);assert(h.saved('catalogue').current.rows.some(row=>row[0]===20));assert(h.saved('catalogue').previous.rows.some(row=>row[0]===20));
 });
 await test('Backup conflict reports incomplete recovery when any current durable component cannot be reloaded',async()=>{
  for(const failure of ['catalogue','formats','settings']){
   const h=await environment({initial:{settings:{current:{automatic:true},revision:3}}}),backup=await h.backup();
   h.control.beforeBatch=async()=>{h.control.beforeBatch=null;await h.store.commit('settings',{automatic:false});if(failure==='catalogue')h.control.catalogueRestoreFailure=true;else if(failure==='formats')h.control.formatRestoreFailures=1;else h.control.failLoadChannels=new Set(['settings'])};
   const result=await h.U.importBackup(backup);assert.equal(result.pass,false);assert.equal(result.status,'BACKUP_RECOVERY_CONFLICT');assert.equal(result.recoveryConflict,true);assert.equal(result.previousPreserved,true);assert.equal(result.recoveredCurrent,false,failure);assert.equal(h.calls('batch-committed').length,1);assert.equal(h.calls('batch-conflict').length,1);assert.equal(h.saved('catalogue').current,null);assert.equal(h.saved('formats:tcg').current,null);assert.deepEqual(h.saved('settings').current,{automatic:false});assert.equal(h.saved('settings').revision,4);assert.equal(h.U.isBusy,false);assert.equal(h.U.isPublishing,false);
  }
 });
 await test('Overlapping backup imports cannot begin a second durable publication',async()=>{
  const gate=deferred(),h=await environment(),backup=await h.backup();let entered=0;h.control.beforeBatch=async()=>{entered++;await gate.promise};const first=h.U.importBackup(backup);await waitFor(()=>entered===1);assert.equal(h.U.isPublishing,true);assert.equal((await h.U.check({force:true})).status,'UPDATE_ALREADY_RUNNING');noNetwork(h);const secondJob=h.U.importBackup(backup);let second;secondJob.then(result=>{second=result});await waitFor(()=>second!==undefined||entered>1,'second import validation while first publication remains blocked');gate.resolve();await first;second=await secondJob;assert.equal(second.pass,false);assert.equal(entered,1);assert(['ANALYSIS_BUSY','UPDATE_ALREADY_RUNNING','PUBLICATION_ALREADY_RUNNING'].includes(second.status));
 });
 await test('Catalogue and format rollback use persisted previous snapshots and honor active checks',async()=>{
  const h=await environment({control:{catalogueAvailable:true}});await h.U.check({force:true,formats:false,application:false});assert.equal(h.live.rows.length,2);assert.equal((await h.U.rollbackCatalogue()).pass,true);assert.equal(h.live.catalogue,null);assert.equal(h.live.rows.length,1);await h.store.commit('formats:tcg',h.snapshot('tcg','first'));await h.store.commit('formats:tcg',h.snapshot('tcg','second'));await h.W.YGOFormats.restore();assert.equal((await h.U.rollbackFormat('tcg')).pass,true);assert.equal(h.live.formats.tcg.version,'first');
  const gate=deferred();h.control.catalogueCheck=()=>gate.promise;const job=h.U.check({force:true,formats:false,application:false});await waitFor(()=>h.U.isBusy);assert.equal((await h.U.rollbackCatalogue()).status,'UPDATE_ALREADY_RUNNING');gate.resolve({status:'unchanged'});await job;
 });
 await test('Application downloads return verified inert HTML and leave working state unchanged',async()=>{
  const h=await environment();await h.U.check({force:true,catalogue:false,formats:false});const before=h.state(),result=await h.U.downloadApplication();assert.equal(result.pass,true);assert.equal(result.verified,true);assert.equal(crypto.createHash('sha256').update(result.bytes).digest('hex'),result.sha256);assert.equal(h.calls('application-check').length,1);assert.equal(h.calls('application-download').length,1);assert.equal(h.W.__REMOTE_EXECUTED,false);assert.deepEqual(h.state(),before);assert.equal(h.U.isBusy,false);
  h.control.applicationDownload=async()=>({pass:false,status:'ERROR',code:'HASH_MISMATCH',workingCopyPreserved:true});const failed=await h.U.downloadApplication();assert.equal(failed.pass,false);assert.equal(failed.code,'HASH_MISMATCH');assert.deepEqual(h.state(),before);assert.equal(h.W.__REMOTE_EXECUTED,false);
 });
 await test('Cancelling a program download signals the transport and suppresses a late verified file',async()=>{
  const h=await environment();await h.U.check({force:true,catalogue:false,formats:false});const before=h.state(),started=deferred(),gate=deferred();let signal;
  h.control.applicationDownload=config=>{signal=config.signal;started.resolve();return gate.promise};
  const job=h.U.downloadApplication();await started.promise;h.U.cancel();
  gate.resolve({pass:true,verified:true,bytes:new Uint8Array([1,2,3]),filename:'late.html'});
  const result=await job;assert.equal(signal?.aborted,true);assert.equal(result.pass,false);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(result.verified,undefined);assert.equal(result.bytes,undefined);assert.equal(result.blob,undefined);assert.deepEqual(h.state(),before);assert.equal(h.U.isBusy,false);assert.equal(h.U.status().last.status,'UPDATE_CANCELLED');
  h.control.applicationDownload=undefined;const retried=await h.U.downloadApplication();assert.equal(retried.pass,true);assert.equal(retried.verified,true);assert.equal(h.U.status().last.status,'APPLICATION_DOWNLOAD_READY');assert.deepEqual(h.state(),before);
 });
 await test('Cancelling a required program check cannot start the subsequent HTML download',async()=>{
  const h=await environment(),started=deferred(),gate=deferred();let signal;
  h.control.applicationCheck=config=>{signal=config.signal;started.resolve();return gate.promise};
  const job=h.U.downloadApplication();await started.promise;h.U.cancel();gate.resolve(copy(h.appCandidate));const result=await job;
  assert.equal(signal?.aborted,true);assert.equal(result.pass,false);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(h.calls('application-download').length,0);assert.equal(h.U.status().application,null);assert.equal(h.U.isBusy,false);
 });
 await test('Cancellation discards late catalogue checks before downloading or publishing their candidate',async()=>{
  const started=deferred(),gate=deferred(),h=await environment({control:{catalogueCheck:()=>{started.resolve();return gate.promise}}}),before=h.state();
  const job=h.U.check({force:true});await started.promise;h.U.cancel();gate.resolve({status:'available',available:true,sourceCommit:COMMIT,sourceVersion:COMMIT});const result=await job;
  assert.equal(result.pass,false);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(h.calls('catalogue-download').length,0);assert.equal(h.calls('catalogue-install').length,0);assert.equal(h.calls('formats-refresh').length,0);assert.equal(h.calls('application-check').length,0);assert.deepEqual(h.state(),before);assert.equal(h.U.status().catalogue.pending,false);
 });
 await test('Cancellation discards a late catalogue body before it can become pending or active',async()=>{
  const started=deferred(),gate=deferred(),h=await environment({control:{catalogueAvailable:true,catalogueDownload:()=>{started.resolve();return gate.promise}}}),before=h.state();
  const job=h.U.check({force:true});await started.promise;h.U.cancel();gate.resolve({status:'candidate',payload:copy(h.candidate)});const result=await job;
  assert.equal(result.pass,false);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(h.calls('catalogue-install').length,0);assert.equal(h.calls('formats-refresh').length,0);assert.equal(h.calls('application-check').length,0);assert.deepEqual(h.state(),before);assert.equal(h.U.status().catalogue.pending,false);
 });
 await test('Cancelling before a new catalogue commit restores the earlier manually pending candidate',async()=>{
  const h=await environment({control:{catalogueAvailable:true}});await h.U.check({force:true,apply:false,formats:false,application:false});const before=h.state(),previousVersion=h.candidate.sourceVersion,next=copy(h.candidate),started=deferred(),gate=deferred();next.sourceVersion='LATER_SYNTHETIC_PENDING_CANDIDATE';
  h.control.catalogueDownload=async()=>({status:'candidate',payload:next});
  h.W.YGODataCatalog.installRuntimeSnapshot=async(payload,{signal}={})=>{started.resolve();await gate.promise;return{pass:false,status:signal?.aborted?'UPDATE_CANCELLED':'UNEXPECTED',previousPreserved:true}};
  const job=h.U.check({force:true,formats:false,application:false});await started.promise;h.U.cancel();gate.resolve();const result=await job;
  let appliedVersion;h.W.YGODataCatalog.installRuntimeSnapshot=async payload=>{appliedVersion=payload.sourceVersion;return{pass:false,status:'REVIEW_ONLY_NO_MUTATION',previousPreserved:true}};
  await h.U.applyCatalogue();assert.equal(appliedVersion,previousVersion);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(result.pass,false);assert.deepEqual(h.state(),before);
 });
 await test('Cancelled checks retain a committed application receipt flag instead of claiming the old candidate survived',async()=>{
  const h=await environment(),started=deferred(),gate=deferred();
  h.control.applicationCheck=async()=>{started.resolve();await gate.promise;return{pass:false,status:'ERROR',code:'REQUEST_ABORTED',cancellationRequestedAfterCommit:true,previousPreserved:false,storage:{status:'STORED'}}};
  const job=h.U.check({force:true,catalogue:false,formats:false});await started.promise;h.U.cancel();gate.resolve();const result=await job;
  assert.equal(result.pass,false);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(result.previousPreserved,undefined);assert.equal(component(result,'application').cancellationRequestedAfterCommit,true);assert.equal(h.U.status().application,null);
 });
 const report={schema:'ygo-updates-manager-tests/v1',pass:tests.every(row=>row.pass),total:tests.length,fixture:'Synthetic child APIs and atomic in-memory store; actual transport/SQLite/IDB tested elsewhere',tests};console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
}
module.exports={environment,deferred,waitFor,component,copy,NOW,hash};
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1});

'use strict';
/* Actual updates.js orchestration; child updater, catalogue, format APIs and
 * persistence are explicit models from the shared coordinator harness. No
 * native engine, real provider or browser storage is exercised by this suite. */
const assert=require('node:assert/strict');
const {environment,deferred,component,copy}=require('./updates_manager.cjs');

async function coordinated(options={}){
 const h=await environment(options),native={busy:false,publishing:false,sequence:12,checks:[],cancels:0,rollbacks:0,control:{}};
 h.W.YGOUniversalBackend={capabilities:()=>({coordinatedCatalogueRules:true})};
 h.W.YGOUniversalRulesUpdater={
  get isBusy(){return native.busy||native.publishing;},get isPublishing(){return native.publishing;},
  status:()=>({sequence:native.sequence}),
  async check(config){native.checks.push(copy(config));native.busy=true;try{
   return native.control.check?await native.control.check(config):{pass:true,status:'RULES_UNCHANGED',sequence:native.sequence};
  }finally{native.busy=false;}},
  cancel(){native.cancels++;native.control.cancel?.();return{pass:true,status:'CANCELLED'};},
  async rollback(){native.rollbacks++;return native.control.rollback?await native.control.rollback():{pass:true,status:'RULES_ROLLED_BACK',sequence:11};}
 };
 return{...h,native};
}
const onlyCatalogue={force:true,formats:false,application:false};
const noLegacyCatalogue=h=>{
 for(const type of ['catalogue-check','catalogue-download','catalogue-install'])assert.equal(h.calls(type).length,0,type);
};

(async()=>{
 const checks=[];const test=async(name,work)=>{await work();checks.push({name,pass:true});console.log('PASS '+name);};
 await test('Manual catalogue checks delegate to the native coordinator without an independent catalogue download',async()=>{
  const h=await coordinated(),before=h.state(),result=await h.U.check(onlyCatalogue);
  assert.equal(result.pass,true);assert.deepEqual(h.native.checks,[{install:true,automaticRun:false}]);noLegacyCatalogue(h);
  assert.equal(component(result,'catalogue-and-native-rules').status,'RULES_UNCHANGED');
  assert.equal(h.U.status().catalogue.lastCheck.coordinatedWithNativeRules,true);assert.equal(h.U.status().catalogue.lastCheck.sequence,12);
  assert.deepEqual(h.state(),before);assert.equal(h.U.status().catalogue.pending,false);assert.equal(h.U.isBusy,false);
 });
 await test('Preview checks remain previews and never stage a separate catalogue candidate',async()=>{
  const h=await coordinated(),before=h.state();h.native.control.check=async()=>({pass:true,status:'RULES_UPDATE_AVAILABLE',available:true});
  const result=await h.U.check({...onlyCatalogue,apply:false});
  assert.equal(result.pass,true);assert.deepEqual(h.native.checks,[{install:false,automaticRun:false}]);
  assert.equal(component(result,'catalogue-and-native-rules').available,true);assert.equal(h.U.status().catalogue.pending,false);
  assert.equal((await h.U.applyCatalogue()).status,'NO_PENDING_CATALOGUE');assert.equal(h.calls('batch-attempt').length,0);
  assert.deepEqual(h.state(),before);noLegacyCatalogue(h);
 });
 await test('The automatic-run flag is forwarded explicitly and does not turn a preview into installation',async()=>{
  const h=await coordinated();
  await h.U.check({...onlyCatalogue,automaticRun:true});
  await h.U.check({...onlyCatalogue,apply:false,automaticRun:true});
  await h.U.check({...onlyCatalogue,automaticRun:'true'});
  assert.deepEqual(h.native.checks,[{install:true,automaticRun:true},{install:false,automaticRun:true},{install:true,automaticRun:false}]);noLegacyCatalogue(h);
 });
 await test('Cancellation is relayed to the active native check and stops subsequent components',async()=>{
  const h=await coordinated(),entered=deferred(),finished=deferred(),before=h.state();
  h.native.control.check=async()=>{entered.resolve();return finished.promise;};
  h.native.control.cancel=()=>finished.resolve({pass:false,status:'CANCELLED',previousPreserved:true});
  const job=h.U.check({force:true});await entered.promise;assert.equal(h.U.isBusy,true);h.U.cancel();const result=await job;
  assert.equal(h.native.cancels,1);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(result.pass,false);
  assert.equal(h.calls('formats-refresh').length,0);assert.equal(h.calls('application-check').length,0);assert.deepEqual(h.state(),before);
  assert.equal(h.U.isBusy,false);assert.equal(h.U.status().lastError,null);noLegacyCatalogue(h);
 });
 await test('The native abort relay is removed before later application work is cancelled',async()=>{
  const h=await coordinated(),entered=deferred(),finished=deferred();let applicationSignal;
  h.control.applicationCheck=async config=>{applicationSignal=config.signal;entered.resolve();return finished.promise;};
  const job=h.U.check({force:true,formats:false});await entered.promise;h.U.cancel();finished.resolve({pass:false,status:'CANCELLED'});
  const result=await job;assert.equal(applicationSignal.aborted,true);assert.equal(result.status,'UPDATE_CANCELLED');
  assert.equal(h.native.checks.length,1);assert.equal(h.native.cancels,0);noLegacyCatalogue(h);
 });
 await test('Cancelling after a successful native operation does not claim the previous pair survived',async()=>{
  const h=await coordinated(),entered=deferred(),finished=deferred();
  h.native.control.check=async()=>{entered.resolve();return finished.promise;};
  const job=h.U.check(onlyCatalogue);await entered.promise;h.U.cancel();
  finished.resolve({pass:true,status:'RULES_INSTALLED',sequence:13,cancellationRequestedAfterCommit:true});const result=await job;
  assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(result.pass,false);assert.equal(result.previousPreserved,undefined);
  assert.equal(component(result,'catalogue-and-native-rules').cancellationRequestedAfterCommit,true);assert.equal(h.native.cancels,1);
 });
 await test('Catalogue rollback delegates to native paired rollback instead of the catalogue-only API',async()=>{
  const h=await coordinated();let legacyRollbacks=0;
  h.W.YGODataCatalog.rollbackRuntimeSnapshot=async()=>{legacyRollbacks++;throw Error('Independent rollback must not run');};
  const result=await h.U.rollbackCatalogue();assert.equal(result.pass,true);assert.equal(result.status,'RULES_ROLLED_BACK');
  assert.equal(h.native.rollbacks,1);assert.equal(legacyRollbacks,0);assert.equal(h.calls('store-rollback').length,0);
  assert.equal(h.U.status().last.status,'RULES_ROLLED_BACK');assert.equal(h.U.status().catalogue.lastCheck,null);
 });
 await test('Native publication is exposed and blocks normal backup and format publication',async()=>{
  const h=await coordinated(),backup=await h.backup(),before=h.state();assert.equal((await h.U.validateBackup(backup)).pass,true);
  h.native.publishing=true;assert.equal(h.U.isPublishing,true);
  const imported=await h.U.importBackup(backup),format=await h.U.rollbackFormat('tcg');
  assert.equal(imported.status,'PUBLICATION_ALREADY_RUNNING');assert.equal(format.status,'PUBLICATION_ALREADY_RUNNING');
  assert.equal(h.calls('batch-attempt').length,0);assert.equal(h.calls('store-rollback').length,0);assert.deepEqual(h.state(),before);
  h.native.publishing=false;assert.equal(h.U.isPublishing,false);
 });
 await test('A previously staged normal catalogue cannot publish over a native publication',async()=>{
  const h=await coordinated({control:{catalogueAvailable:true}});h.W.YGOUniversalBackend.capabilities=()=>({coordinatedCatalogueRules:false});
  assert.equal((await h.U.check({...onlyCatalogue,apply:false})).pass,true);assert.equal(h.U.status().catalogue.pending,true);
  const before=h.state(),writes=h.calls('batch-attempt').length;
  h.W.YGOUniversalBackend.capabilities=()=>({coordinatedCatalogueRules:true});h.native.publishing=true;
  const result=await h.U.applyCatalogue();assert.equal(result.status,'PUBLICATION_ALREADY_RUNNING');
  assert.equal(h.calls('catalogue-install').length,0);assert.equal(h.calls('batch-attempt').length,writes);assert.deepEqual(h.state(),before);
 });
 await test('An already busy native updater blocks new general checks before any component starts',async()=>{
  const h=await coordinated();h.native.busy=true;
  const result=await h.U.check({force:true});assert.equal(result.status,'UPDATE_ALREADY_RUNNING');assert.equal(h.native.checks.length,0);
  noLegacyCatalogue(h);assert.equal(h.calls('formats-refresh').length,0);assert.equal(h.calls('application-check').length,0);
 });
 await test('A disabled automatic native update is not recorded as a successful catalogue refresh',async()=>{
  const h=await coordinated();h.native.control.check=async()=>({pass:true,status:'RULES_AUTOMATIC_DISABLED',available:false});
  const result=await h.U.check({...onlyCatalogue,automaticRun:true});assert.equal(result.pass,true);
  assert.equal(component(result,'catalogue-and-native-rules').status,'RULES_AUTOMATIC_DISABLED');
  const metadata=h.saved('catalogue').meta;assert.equal(metadata.lastStatus,'RULES_AUTOMATIC_DISABLED');
  assert.equal(typeof metadata.lastAttemptAt,'string');assert.equal(metadata.lastSuccessAt,undefined);noLegacyCatalogue(h);
 });
 await test('Failure of the native pair remains visible while independent format and HTML checks continue',async()=>{
  const h=await coordinated();h.native.control.check=async()=>({pass:false,status:'RULES_NATIVE_PROBE_FAILED',previousPreserved:true});
  const result=await h.U.check({force:true});assert.equal(result.pass,false);assert.equal(result.status,'CHECK_COMPLETE_WITH_PENDING');
  assert.equal(component(result,'catalogue-and-native-rules').status,'RULES_NATIVE_PROBE_FAILED');
  assert.equal(component(result,'formats').pass,true);assert.equal(component(result,'application').pass,true);
  assert.equal(h.calls('formats-refresh').length,1);assert.equal(h.calls('application-check').length,1);noLegacyCatalogue(h);
 });
 await test('Without the coordinated capability the existing catalogue-only path remains available',async()=>{
  const h=await coordinated();h.W.YGOUniversalBackend.capabilities=()=>({coordinatedCatalogueRules:false});
  const result=await h.U.check(onlyCatalogue);assert.equal(result.pass,true);assert.equal(component(result,'catalogue').status,'CATALOGUE_UNCHANGED');
  assert.equal(h.native.checks.length,0);assert.equal(h.calls('catalogue-check').length,1);
 });
 console.log(JSON.stringify({schema:'ygo-coordinated-catalogue-update-tests/v1',pass:true,checks,
  fixture:'Shared synthetic coordinator child APIs and in-memory atomic store; native API explicitly modelled',nativeEngineExecuted:false,liveNetworkUsed:false}));
})().catch(cause=>{console.error(cause);process.exitCode=1;});

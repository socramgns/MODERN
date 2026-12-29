/* One coordinator for versioned data, last-good recovery and verified HTML
 * downloads. Remote card text and downloaded application code are never run. */
(()=>{'use strict';
const W=window,D=typeof document==='object'?document:null;
const clone=x=>structuredClone(x),arr=x=>Array.isArray(x)?x:[],plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const policy={automatic:true,initialDelayMs:15000,pollIntervalMs:60000,catalogueTtlMs:86400000,formatsTtlMs:21600000,applicationTtlMs:21600000,retryDelayMs:900000,maxBackupBytes:33554432,formats:['tcg','ocg','goat'],...(W.YGO_UPDATE_POLICY||{})};
const S={ready:false,busy:false,publishing:false,settings:{automatic:policy.automatic===true},last:null,lastError:null,catalogueCheck:null,applicationCheck:null,pendingCatalogue:null,controller:null,timer:null};
let resolveReady;const ready=new Promise(r=>resolveReady=r);
const online=()=>W.navigator?.onLine!==false;
const busyAnalysis=()=>W.YGOComboWorkbench?.isBusy===true||W.YGOAdvancedWorkbench?.isBusy===true||W.YGOUniversalWorkbench?.isBusy===true||W.YGOUniversalDeckEntry?.isBusy===true||W.YGOUniversalHistoryWorkbench?.isBusy===true||W.YGOUniversalSamplesWorkbench?.isBusy===true||W.YGOUniversalPolicyWorkbench?.isBusy===true;
const code=e=>String(e?.code||e?.message||e||'UPDATE_FAILED');
const requireActive=signal=>{if(signal?.aborted)throw Error('UPDATE_CANCELLED')};
const dataHash=()=>W.YGO_CATALOG_MANIFEST?.cardsSha256||W.YGO_BUILD_MANIFEST?.catalogSha256||null;
const baseHash=()=>W.YGO_BUILD_MANIFEST?.catalogSha256||W.YGODataCatalog?.baseSnapshot?.()?.manifest?.cardsSha256||null;
function persistedCatalogueHash(saved){
 // A revision read after validation is not evidence that this tab validated
 // against that durable catalogue. Normalize only references this build knows.
 const value=saved.current??(saved.issues?.some(issue=>issue.slot==='current')?saved.previous:null);
 if(value==null)return baseHash();
 if(!plain(value))throw Error('UPDATE_STORAGE_STALE_CONTEXT');
 if(value.schema==='ygo-embedded-catalogue-reference/v1'){
  const history=W.YGODataCatalog.historicalStatisticsStatus?.(),legacy=history?.status==='BUILD_BOUND_EXACT_ID_TYPE_STATISTICS_REVIEW'&&history.recordCount>0&&value.cardsSha256===history.baselineCatalogueSha256;
  if(value.cardsSha256===baseHash()||legacy)return baseHash();
  throw Error('UPDATE_STORAGE_STALE_CONTEXT');
 }
 if(value.schema==='ygo-runtime-catalogue/v1'&&/^[a-f0-9]{64}$/.test(value.manifest?.cardsSha256||''))return value.manifest.cardsSha256;
 throw Error('UPDATE_STORAGE_STALE_CONTEXT');
}
const notify=()=>{paint();W.dispatchEvent?.(new CustomEvent('ygo-updates-status',{detail:status()}));};
function status(){const c=W.YGODataCatalog?.status?.()||{};return{schema:'ygo-update-status/v1',ready:S.ready,busy:S.busy,publishing:S.publishing||W.YGOUniversalRulesUpdater?.isPublishing===true,online:online(),automatic:S.settings.automatic,storage:W.YGOUpdateStore?.status?.()||{durable:false},catalogue:{cardCount:c.cardCount,expectedCount:c.expectedCount,cardsSha256:dataHash(),sourceCommit:c.sourceCommit||null,sourceVersion:W.YGO_CATALOG_MANIFEST?.sourceVersion||null,dataCheckedAt:c.runtimeCheckedAt||null,mode:c.runtimeActive?'UPDATED_TECHNICAL_SNAPSHOT':'EMBEDDED_BASE',lastCheck:clone(S.catalogueCheck),pending:!!S.pendingCatalogue},formats:Object.fromEntries(policy.formats.map(f=>[f,W.YGOFormats?.freshness?.(f,{online:online()})||null])),application:S.applicationCheck?clone(S.applicationCheck):null,last:clone(S.last),lastError:S.lastError,competitiveCertified:false,officialSourceCertified:false,automaticHtmlInstallation:false};}
async function meta(channel,patch){try{return await W.YGOUpdateStore.setMeta(channel,patch)}catch(error){return{pass:false,error:code(error)}}}
async function due(channel,ttl,force){if(force)return true;try{const saved=await W.YGOUpdateStore.load(channel),m=saved.meta||{},now=Date.now(),attempt=Date.parse(m.lastAttemptAt),success=Date.parse(m.lastSuccessAt);if(Number.isFinite(attempt)&&attempt<=now&&now-attempt<policy.retryDelayMs)return false;return!Number.isFinite(success)||now-success>=ttl||success>now}catch(_){return false}}
async function publish(task){if(S.publishing||W.YGOUniversalRulesUpdater?.isPublishing)return{pass:false,status:'PUBLICATION_ALREADY_RUNNING',previousPreserved:true};if(busyAnalysis())return{pass:false,status:'ANALYSIS_BUSY',previousPreserved:true};S.publishing=true;notify();try{return await task()}finally{S.publishing=false;notify()}}
const coordinatedRules=()=>W.YGOUniversalBackend?.capabilities?.().coordinatedCatalogueRules===true&&!!W.YGOUniversalRulesUpdater;
async function applyCatalogue(options={}){await ready;if(options.signal?.aborted)return{pass:false,status:'UPDATE_CANCELLED',previousPreserved:true};if(S.publishing||busyAnalysis())return{pass:false,status:'ANALYSIS_BUSY',previousPreserved:true};if(!S.pendingCatalogue)return{pass:false,status:'NO_PENDING_CATALOGUE',previousPreserved:true};const payload=S.pendingCatalogue,result=await publish(()=>options.signal?.aborted?{pass:false,status:'UPDATE_CANCELLED',previousPreserved:true}:W.YGODataCatalog.installRuntimeSnapshot(payload,{signal:options.signal}));if(result.pass){S.pendingCatalogue=null;S.lastError=null;}else S.lastError=result.error||result.status;notify();return result;}
async function check(options={}){
 await ready;if(S.busy||S.publishing||W.YGOUniversalRulesUpdater?.isBusy)return{pass:false,status:'UPDATE_ALREADY_RUNNING',previousPreserved:true};if(busyAnalysis())return{pass:false,status:'ANALYSIS_BUSY',previousPreserved:true};
 if(!online()){S.lastError=null;S.last={pass:false,status:'OFFLINE_USING_LAST_GOOD',at:new Date().toISOString()};notify();return clone(S.last)}
 if(W.YGOUpdateStore?.status?.().durable!==true){S.lastError=null;S.last={pass:false,status:'DURABLE_STORAGE_REQUIRED',previousPreserved:true};notify();return clone(S.last)}
 S.busy=true;S.lastError=null;const controller=new AbortController();S.controller=controller;notify();const results=[],force=options.force===true,stamp=()=>new Date().toISOString();
 try{
  requireActive(controller.signal);
  if(options.catalogue!==false&&await due('catalogue',policy.catalogueTtlMs,force)){
   if(coordinatedRules()){
    const at=stamp();requireActive(controller.signal);await meta('catalogue',{lastAttemptAt:at});requireActive(controller.signal);
    const relay=()=>W.YGOUniversalRulesUpdater.cancel();controller.signal.addEventListener('abort',relay,{once:true});
    let result;try{result=await W.YGOUniversalRulesUpdater.check({install:options.apply!==false,automaticRun:options.automaticRun===true});}finally{controller.signal.removeEventListener('abort',relay);}
    S.catalogueCheck={status:result.status,checkedAt:at,coordinatedWithNativeRules:true,sequence:result.sequence??W.YGOUniversalRulesUpdater.status().sequence};S.pendingCatalogue=null;
    results.push({component:'catalogue-and-native-rules',...result});
    await meta('catalogue',{lastStatus:result.status,...(result.pass&&result.status!=='RULES_AUTOMATIC_DISABLED'?{lastSuccessAt:at}:{})});requireActive(controller.signal);
   }else{
   requireActive(controller.signal);const at=stamp();await meta('catalogue',{lastAttemptAt:at});requireActive(controller.signal);const found=await W.YGOCatalogUpdater.check({signal:controller.signal});requireActive(controller.signal);S.catalogueCheck={...found};delete S.catalogueCheck.payload;
   if(found.status==='available'||found.available===true){const downloaded=await W.YGOCatalogUpdater.download({sourceCommit:found.sourceCommit,sourceVersion:found.sourceVersion,signal:controller.signal});requireActive(controller.signal);if(downloaded.status==='candidate'&&downloaded.payload){const previousPending=S.pendingCatalogue;S.pendingCatalogue=downloaded.payload;const applied=options.apply===false?{pass:true,status:'CATALOGUE_READY_TO_APPLY'}:await applyCatalogue({signal:controller.signal});if(controller.signal.aborted&&applied.pass===false&&applied.previousPreserved===true&&S.pendingCatalogue===downloaded.payload)S.pendingCatalogue=previousPending;results.push({component:'catalogue',...applied});if(applied.pass)await meta('catalogue',{lastSuccessAt:at,lastStatus:applied.status});}else{results.push({component:'catalogue',pass:false,status:downloaded.status,error:downloaded.error});await meta('catalogue',{lastStatus:'FAILED',lastFailure:String(downloaded.error||downloaded.status)});}}
   else if(found.status==='unchanged'){results.push({component:'catalogue',pass:true,status:'CATALOGUE_UNCHANGED'});await meta('catalogue',{lastSuccessAt:at,lastStatus:'UNCHANGED'});}
   else{results.push({component:'catalogue',pass:false,status:found.status,error:found.error});await meta('catalogue',{lastStatus:'FAILED',lastFailure:String(found.error||found.status)});}
   }
  }
  if(options.formats!==false&&!controller.signal.aborted){const now=Date.now(),formats=policy.formats.filter(format=>{if(force)return true;const state=W.YGOFormats.freshness?.(format,{online:true,ttlMs:policy.formatsTtlMs}),attempt=Date.parse(state?.lastAttemptAt);return!state?.lastFailure||!Number.isFinite(attempt)||attempt>now||now-attempt>=policy.retryDelayMs;});if(formats.length){const r=await publish(()=>W.YGOFormats.refreshStaleSnapshots({formats,force,ttlMs:policy.formatsTtlMs,signal:controller.signal,online:true}));results.push({component:'formats',...r});}}
  if(options.application!==false&&!controller.signal.aborted&&await due('application',policy.applicationTtlMs,force)){
   requireActive(controller.signal);const at=stamp();await meta('application',{lastAttemptAt:at});requireActive(controller.signal);const r=await W.YGOApplicationUpdater.check({signal:controller.signal});results.push({component:'application',pass:r.pass===true,status:r.status,error:r.error,...(r.cancellationRequestedAfterCommit?{cancellationRequestedAfterCommit:true}:{})});requireActive(controller.signal);S.applicationCheck=r;await meta('application',r.pass?{lastSuccessAt:at,lastStatus:r.status}:{lastStatus:'FAILED',lastFailure:r.code||r.error||r.status});
  }
  const pass=!controller.signal.aborted&&results.every(r=>r.pass!==false);S.last={pass,status:controller.signal.aborted?'UPDATE_CANCELLED':pass?'CHECK_COMPLETE':'CHECK_COMPLETE_WITH_PENDING',at:stamp(),results};
 }catch(error){S.lastError=controller.signal.aborted?null:code(error);S.last={pass:false,status:controller.signal.aborted?'UPDATE_CANCELLED':'CHECK_FAILED_USING_LAST_GOOD',error:S.lastError,...(!results.some(r=>r.pass===true||r.cancellationRequestedAfterCommit===true)?{previousPreserved:true}:{}),results};}
 finally{S.busy=false;S.controller=null;notify()}
 return clone(S.last);
}
function cancel(){S.controller?.abort();return{pass:true,status:'CANCELLATION_REQUESTED'}}
async function rollbackCatalogue(){await ready;if(S.busy)return{pass:false,status:'UPDATE_ALREADY_RUNNING'};const result=coordinatedRules()?await W.YGOUniversalRulesUpdater.rollback():await publish(()=>W.YGODataCatalog.rollbackRuntimeSnapshot());S.last={...result,at:new Date().toISOString()};if(result.pass){S.lastError=null;S.catalogueCheck=null;}S.pendingCatalogue=null;notify();return result;}
async function rollbackFormat(format){await ready;if(S.busy)return{pass:false,status:'UPDATE_ALREADY_RUNNING'};const result=await publish(()=>W.YGOFormats.rollbackSnapshot(format));S.last={...result,at:new Date().toISOString()};if(result.pass)S.lastError=null;notify();return result;}
async function configure(value){await ready;if(!plain(value)||Object.keys(value).some(k=>k!=='automatic')||typeof value.automatic!=='boolean')return{pass:false,status:'INVALID_UPDATE_SETTINGS'};const next={automatic:value.automatic};try{await W.YGOUpdateStore.commit('settings',next);S.settings=next;S.lastError=null;notify();schedule(next.automatic?0:policy.pollIntervalMs);return{pass:true,settings:clone(next)}}catch(error){S.lastError=code(error);notify();return{pass:false,status:'SETTINGS_NOT_SAVED',previousPreserved:true,error:S.lastError}}}
async function sha(value){const bytes=new TextEncoder().encode(JSON.stringify(value)),buffer=await W.crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(buffer),x=>x.toString(16).padStart(2,'0')).join('')}
async function exportBackup(){await ready;if(S.busy||S.publishing)throw Error('UPDATE_ALREADY_RUNNING');const formats=[];for(const format of Object.keys(W.YGOFormats.policies)){try{const saved=await W.YGOUpdateStore.load('formats:'+format);if(saved.current)formats.push({format,snapshot:saved.current,metadata:saved.meta});}catch(_){}}
 const body={schema:'ygo-analyzer-update-backup/v1',exportedAt:new Date().toISOString(),application:{buildId:W.YGO_BUILD_MANIFEST?.buildId||null,revision:W.YGO_BUILD_MANIFEST?.revision||null},baseCatalogueHash:baseHash(),catalogue:W.YGODataCatalog.runtimeSnapshot(),formats,settings:clone(S.settings),officialSourceCertified:false};return{...body,integrity:{algorithm:'SHA-256',encoding:'JSON.stringify/UTF-8',sha256:await sha(body)}};
}
async function validateBackup(input){await ready;try{
 const text=typeof input==='string'?input:JSON.stringify(input);if(new TextEncoder().encode(text).length>policy.maxBackupBytes)throw Error('BACKUP_SIZE_LIMIT');const value=typeof input==='string'?JSON.parse(input):clone(input);
 if(!plain(value)||value.schema!=='ygo-analyzer-update-backup/v1'||value.officialSourceCertified!==false||!plain(value.integrity)||value.integrity.algorithm!=='SHA-256'||value.integrity.encoding!=='JSON.stringify/UTF-8')throw Error('INVALID_BACKUP_SCHEMA');
 const body=clone(value);delete body.integrity;if(await sha(body)!==value.integrity.sha256)throw Error('BACKUP_DIGEST_MISMATCH');
 if(!plain(value.application)||!Array.isArray(value.formats)||value.formats.length>Object.keys(W.YGOFormats.policies).length||!plain(value.settings)||typeof value.settings.automatic!=='boolean'||Object.keys(value.settings).some(k=>k!=='automatic'))throw Error('INVALID_BACKUP_CONTENT');
 const historical=W.YGODataCatalog.historicalStatisticsStatus?.(),previousEmbeddedBase=historical?.status==='BUILD_BOUND_EXACT_ID_TYPE_STATISTICS_REVIEW'&&historical.recordCount>0&&value.baseCatalogueHash===historical.baselineCatalogueSha256;
 let catalogue=value.catalogue;if(catalogue===null){if(value.baseCatalogueHash!==baseHash()&&!previousEmbeddedBase)throw Error('BACKUP_EMBEDDED_BASE_MISMATCH');}else{const validation=await W.YGODataCatalog.validateRuntimeSnapshot(catalogue,{allowOriginalHistoricalStatistics:previousEmbeddedBase===true});if(!validation.pass)throw Error(validation.status||'INVALID_BACKUP_CATALOGUE');catalogue=validation.payload||catalogue;}
 const seen=new Set(),formats=[],legacyIdentityRebounds=[];for(const row of value.formats){if(!plain(row)||seen.has(row.format)||W.YGOFormats.keyOf(row.format)!==row.format)throw Error('INVALID_BACKUP_FORMAT');seen.add(row.format);
  // The complete backup body hash above binds the original noGeneralList flag.
  const r=W.YGOFormats.validateSnapshot(row.format,row.snapshot,{requireIdentity:true,allowLegacyNoGeneralListIdentity:true});if(!r.pass)throw Error(r.status||'INVALID_BACKUP_FORMAT_SNAPSHOT');
  const metadata={checkedAt:null,lastStatus:'BACKUP_IMPORTED_RECHECK_REQUIRED',snapshotIdentity:r.identity,providerId:r.snapshot.providerId||null};
  if(r.legacyIdentityRebound){Object.assign(metadata,{legacyIdentityRebound:true,legacySnapshotIdentity:r.legacyIdentity});legacyIdentityRebounds.push({format:row.format,scope:'HASH_VERIFIED_BACKUP_BODY',legacyIdentity:r.legacyIdentity,identity:r.identity});}
  formats.push({format:row.format,snapshot:r.snapshot,metadata});
 }
 const linked=formats.find(row=>row.format==='tcgTraditional'&&row.snapshot.derivation);
 if(linked){
  const parent=formats.find(row=>row.format==='tcg');if(!parent)throw Error('DERIVATION_PARENT_REQUIRED');
  const relation=W.YGOFormats.validateTraditionalDerivation?.(linked.snapshot,parent.snapshot);
  if(!relation?.pass)throw Error('DERIVATION_PARENT_MISMATCH');
 }
 return{pass:true,status:'BACKUP_VALIDATED',backup:{...value,catalogue,formats},originalPreserved:true,...(legacyIdentityRebounds.length?{legacyIdentityRebounds}:{})};
 }catch(error){return{pass:false,status:'BACKUP_REJECTED',error:code(error),previousPreserved:true}}
}
async function importBackup(input){await ready;const activeCatalogueHash=dataHash(),checked=await validateBackup(input);if(!checked.pass)return checked;if(S.busy||busyAnalysis())return{pass:false,status:'ANALYSIS_BUSY',previousPreserved:true};
 return publish(async()=>{const backup=checked.backup;let entries=[{channel:'catalogue',payload:backup.catalogue,metadata:{lastStatus:'BACKUP_IMPORTED'}},...backup.formats.map(row=>({channel:'formats:'+row.format,payload:row.snapshot,metadata:row.metadata})),{channel:'settings',payload:backup.settings}];
  const previous=[],expectedRevisions={};let committed=false,writtenRevisions=null,catalogueSaved=null,priorFormatState=null;
  const restoreCurrent=async(options={})=>{const c=await W.YGODataCatalog.restoreRuntimeSnapshot(),f=await W.YGOFormats.restore(options),saved=await W.YGOUpdateStore.load('settings');S.settings=typeof saved.current?.automatic==='boolean'?{automatic:saved.current.automatic}:{automatic:policy.automatic===true};return c.pass===true&&f.pass===true;};
  try{
   priorFormatState=W.YGOFormats.captureLiveState?.()||null;
   const prepared=W.YGOFormats.prepareSnapshotBatch?await W.YGOFormats.prepareSnapshotBatch(entries):null;
   if(prepared)entries=prepared.entries;
   for(const entry of entries){const saved=prepared?.saved?.[entry.channel]||await W.YGOUpdateStore.load(entry.channel);if(entry.channel==='catalogue')catalogueSaved=saved;previous.push({channel:entry.channel,payload:saved.current,metadata:saved.meta,initialPrevious:saved.previous,restorePrevious:true,replaceMetadata:true});expectedRevisions[entry.channel]=saved.revision;}
   // Guard both an already stale tab and a catalogue installed while the
   // backup was being validated. CAS below protects changes after these reads.
   if(activeCatalogueHash!==dataHash()||persistedCatalogueHash(catalogueSaved)!==activeCatalogueHash)throw Error('UPDATE_STORAGE_STALE_CONTEXT');
   const batch=await W.YGOUpdateStore.commitBatch(entries,{expectedRevisions});committed=true;writtenRevisions=Object.fromEntries(batch.channels.map(row=>[row.channel,row.revision]));
   const c=await W.YGODataCatalog.restoreRuntimeSnapshot(),f=await W.YGOFormats.restore();if(!c.pass||!f.pass)throw Error('BACKUP_PUBLICATION_FAILED');S.settings=clone(backup.settings);S.pendingCatalogue=null;S.catalogueCheck=null;S.lastError=null;S.last={pass:true,status:'BACKUP_RESTORED',at:new Date().toISOString(),...(checked.legacyIdentityRebounds?.length?{legacyIdentityRebounds:clone(checked.legacyIdentityRebounds)}:{})};return clone(S.last);
  }catch(error){
   let previousPreserved=!committed,recoveryConflict=code(error)==='UPDATE_STORAGE_STALE_CONTEXT',recoveredCurrent=false,recoveryError=null;
   try{
    if(committed){
     try{if(!writtenRevisions)throw Error('BACKUP_COMMIT_REVISION_UNAVAILABLE');await W.YGOUpdateStore.commitBatch(previous,{expectedRevisions:writtenRevisions});previousPreserved=await restoreCurrent(priorFormatState?{fallbackState:priorFormatState}:{});}
     catch(failure){recoveryError=code(failure);if(recoveryError==='UPDATE_STORAGE_STALE_CONTEXT')recoveryConflict=true;recoveredCurrent=await restoreCurrent();}
    }else if(recoveryConflict)recoveredCurrent=await restoreCurrent();
   }catch(failure){recoveryError=code(failure);}
   if(committed||recoveryConflict){S.pendingCatalogue=null;S.catalogueCheck=null;}
   S.lastError=recoveryConflict?'BACKUP_RECOVERY_CONFLICT':code(error);const result={pass:false,status:recoveryConflict?'BACKUP_RECOVERY_CONFLICT':'BACKUP_RESTORE_FAILED',error:S.lastError,previousPreserved,recoveryConflict,recoveredCurrent};if(recoveryConflict)result.operationError=code(error);if(recoveryError)result.recoveryError=recoveryError;S.last={...result,at:new Date().toISOString()};return result;
  }
 });
}
async function downloadApplication(){
 await ready;if(S.busy)return{pass:false,status:'UPDATE_ALREADY_RUNNING'};
 const controller=new AbortController();S.controller=controller;S.busy=true;S.lastError=null;notify();
 try{
  requireActive(controller.signal);let candidate=S.applicationCheck;
  if(!candidate?.available)candidate=await W.YGOApplicationUpdater.check({signal:controller.signal});
  requireActive(controller.signal);S.applicationCheck=candidate;
  if(!candidate?.available){if(candidate?.pass)S.lastError=null;return candidate;}
  const result=await W.YGOApplicationUpdater.download({candidate,signal:controller.signal});
  // A source may finish after aborting or have already committed its receipt.
  // Return no verified bytes: the UI must not offer a cancelled HTML download.
  requireActive(controller.signal);if(result.pass){S.lastError=null;S.last={pass:true,status:'APPLICATION_DOWNLOAD_READY',at:new Date().toISOString()};}return result;
 }catch(error){if(!controller.signal.aborted)throw error;S.last={pass:false,status:'UPDATE_CANCELLED',workingCopyPreserved:true,autoInstalled:false,at:new Date().toISOString()};return clone(S.last)}
 finally{S.controller=null;S.busy=false;notify()}
}
function schedule(delay=policy.pollIntervalMs){if(S.timer)clearTimeout(S.timer);if(!D)return;S.timer=setTimeout(async()=>{S.timer=null;if(S.settings.automatic&&online()&&!busyAnalysis()&&!S.busy)await check({automaticRun:true});schedule();},Math.max(0,delay));}
function download(value,name,type='application/json'){const blob=value instanceof Blob?value:new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type}),url=URL.createObjectURL(blob),a=D.createElement('a');a.href=url;a.download=name;D.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
let host,focusReturnTo=null,focusHandOff=null;
// Move focus only when a focused control becomes unavailable. A user who tabs
// elsewhere while an operation runs keeps their chosen focus when it finishes.
function maintainFocus(previous){
 if(previous&&host.contains(previous)&&previous.disabled){
  if(!focusReturnTo&&previous.id!=='ygoUpdatesCancel')focusReturnTo=previous;
  const cancel=host.querySelector('#ygoUpdatesCancel'),target=S.busy&&!cancel.disabled?cancel:host.querySelector('#ygoUpdatesStatus');
  focusHandOff=target;target.focus({preventScroll:true});
 }
 if(!S.busy&&!S.publishing&&focusHandOff&&D.activeElement===focusHandOff){
  const target=focusReturnTo?.isConnected&&!focusReturnTo.disabled?focusReturnTo:host.querySelector('#ygoUpdatesCheck');
  target.focus({preventScroll:true});focusReturnTo=null;focusHandOff=null;
 }else if(!S.busy&&!S.publishing){focusReturnTo=null;focusHandOff=null;}
}
function errorLabel(value){return({
 BACKUP_DIGEST_MISMATCH:'La huella de la copia no coincide con su contenido. Se conservan los datos activos.',
 BACKUP_SIZE_LIMIT:'La copia supera el tamaño permitido. Se conservan los datos activos.',
 INVALID_BACKUP_SCHEMA:'El archivo no es una copia de actualizaciones admitida. Se conservan los datos activos.',
 INVALID_BACKUP_CONTENT:'La copia contiene datos no admitidos. Se conservan los datos activos.',
 DERIVATION_PARENT_REQUIRED:'La copia de Traditional vinculada necesita incluir también su lista TCG. Importa una copia completa.',
 DERIVATION_PARENT_MISMATCH:'Las listas TCG y Traditional de la copia no corresponden a la misma versión. Se conservan los datos activos.',
 BACKUP_EMBEDDED_BASE_MISMATCH:'La copia requiere otra base de catálogo. Se conservan los datos activos.',
 INVALID_RUNTIME_CATALOGUE:'El catálogo de la copia no supera la validación. Se conservan los datos activos.',
 UPDATE_ROLLBACK_UNAVAILABLE:'No hay una copia anterior disponible para restaurar.',
 NO_PREVIOUS_SNAPSHOT:'No hay una lista anterior disponible para restaurar.',
 NO_PENDING_CATALOGUE:'No hay un catálogo descargado pendiente de aplicar.',
 OFFLINE_USING_LAST_GOOD:'Sin conexión. Se conservan los últimos datos válidos.',
 DURABLE_STORAGE_REQUIRED:'El navegador no permite guardar las actualizaciones. Se conserva la base disponible.',
 UPDATE_CANCELLED:'Operación cancelada. Los cambios que ya estaban guardados se mantienen.'
}[value]||'La operación no se completó ('+String(value).slice(0,180)+'). Consulta el diagnóstico y las versiones activas.');}
const statusLabel=value=>({APPLICATION_DOWNLOAD_READY:'Nuevo HTML verificado y preparado para descargar.',CHECK_COMPLETE:'Comprobación completada.',CHECK_COMPLETE_WITH_PENDING:'Comprobación terminada con fuentes pendientes; consulta las versiones activas.',OFFLINE_USING_LAST_GOOD:'Sin conexión. Se conservan los últimos datos válidos.',DURABLE_STORAGE_REQUIRED:'El navegador no permite guardar las actualizaciones. Se conserva la base disponible.',CHECK_FAILED_USING_LAST_GOOD:'No se pudo completar la comprobación. Se conservan los datos válidos.',UPDATE_CANCELLED:'Operación cancelada. Los cambios que ya estaban guardados se mantienen.',BACKUP_RESTORED:'Copia de actualizaciones restaurada.',CATALOGUE_ROLLED_BACK:'Catálogo anterior restaurado.',SNAPSHOT_ROLLED_BACK:'Lista anterior restaurada.',CACHED_STALE:'copia pendiente de comprobar',CHECKED_TECHNICAL_SNAPSHOT:'fuente técnica comprobada',HISTORICAL_FIXED_SNAPSHOT:'lista histórica declarada',OFFLINE_CACHED_STALE:'sin conexión, copia pendiente de comprobar',OFFLINE_CACHED_RECENT_CHECK:'sin conexión, última comprobación conservada',CHECK_FAILED_USING_LAST_GOOD:'fuente no disponible, última copia válida',PENDING_EFFECTIVE_DATE:'fecha efectiva pendiente',PENDING_NO_VALID_SNAPSHOT:'sin lista válida'}[value]||'Consulta pendiente');
function paint(){if(!host)return;const previousFocus=D.activeElement,s=status(),store=s.storage.durable?'Guardado persistente disponible.':'No se pueden guardar actualizaciones en este navegador; se conserva la base incorporada.';
 const checkedAt=s.catalogue.dataCheckedAt;host.querySelector('#ygoUpdatesCatalogue').textContent=`HTML ${W.YGO_BUILD_MANIFEST?.revision||''}. Catálogo: ${s.catalogue.cardCount||0} cartas · ${s.catalogue.mode==='EMBEDDED_BASE'?'base incorporada':'datos técnicos actualizados'}. ${checkedAt?'Datos activos comprobados: '+new Date(checkedAt).toLocaleString()+'. ':''}${s.online?'Con conexión.':'Sin conexión: última copia válida.'} ${store}`;
 host.querySelector('#ygoUpdatesFormats').textContent='Listas: '+Object.entries(s.formats).map(([k,v])=>`${k.toUpperCase()}: ${statusLabel(v?.status)}${v?.effectiveDate?' · '+v.effectiveDate:v?.effectiveMonth?' · '+v.effectiveMonth+' (fecha mensual)':''}`).join(' · ')+'. Consultar una fuente no certifica la vigencia oficial ni la disponibilidad de todas las cartas.';
 const app=s.application;host.querySelector('#ygoUpdatesApplication').textContent=app?.available?`Nueva versión disponible: ${app.manifest?.revision||''}. Puedes descargar su HTML verificado.`:app?.pass?'La comprobación no encontró una versión posterior.':'La nueva versión del HTML se comprobará con conexión; el archivo actual sigue disponible.';
 host.querySelector('#ygoUpdatesStatus').textContent=S.busy?'Comprobando fuentes y versiones…':S.publishing?'Guardando y publicando los datos comprobados…':S.lastError==='BACKUP_RECOVERY_CONFLICT'?(S.last?.recoveredCurrent?'Otra pestaña guardó cambios. Se han recargado los datos guardados y se ha detenido esta restauración.':'Otra pestaña guardó cambios. Se conservan esos datos; vuelve a abrir el HTML para recargarlos.'):S.lastError?errorLabel(S.lastError):S.last?.status?statusLabel(S.last.status):'Actualizaciones preparadas. La puntuación competitiva sigue provisional.';
 host.querySelector('#ygoUpdatesAutomatic').checked=S.settings.automatic;
 for(const button of host.querySelectorAll('button'))button.disabled=S.busy||S.publishing;host.querySelector('#ygoUpdatesCancel').disabled=!S.busy;host.querySelector('#ygoUpdatesApplyCatalogue').disabled=S.busy||S.publishing||!S.pendingCatalogue;host.querySelector('#ygoUpdatesDownloadApplication').disabled=S.busy||S.publishing||!app?.available;
 host.querySelector('#ygoUpdatesAutomatic').disabled=S.busy||S.publishing;host.querySelector('#ygoUpdatesImport').disabled=S.busy||S.publishing;
 host.querySelector('#ygoUpdatesDetails').textContent=JSON.stringify(s,null,2);
 maintainFocus(previousFocus);
}
function mount(){if(!D||host)return;host=D.createElement('section');host.id='ygoUpdates';host.className='box';host.setAttribute('aria-label','Actualizaciones y recuperación');host.innerHTML='<h3>Actualizaciones y recuperación</h3><p id="ygoUpdatesCatalogue"></p><p id="ygoUpdatesFormats"></p><p id="ygoUpdatesApplication"></p><label class="ygo-update-automatic"><input type="checkbox" id="ygoUpdatesAutomatic"> Comprobar y aplicar automáticamente los datos cuando haya conexión</label><div class="ygo-update-actions"><button type="button" id="ygoUpdatesCheck">Buscar y aplicar datos</button><button type="button" id="ygoUpdatesCancel">Cancelar comprobación</button><button type="button" id="ygoUpdatesApplyCatalogue">Aplicar catálogo descargado</button><button type="button" id="ygoUpdatesRollbackCatalogue">Restaurar catálogo anterior</button><button type="button" id="ygoUpdatesDownloadApplication">Descargar nuevo HTML verificado</button><button type="button" id="ygoUpdatesExport">Exportar copia de los datos actualizados</button></div><p id="ygoUpdatesBackupScope">Esta copia contiene catálogo técnico, listas de restricciones y preferencias de actualización. Exporta las barajas desde el editor y los pools declarados desde su panel propio.</p><label>Restaurar copia de actualizaciones JSON <input type="file" id="ygoUpdatesImport" accept=".json,application/json" aria-describedby="ygoUpdatesBackupScope"></label><details><summary>Versiones, fechas y diagnóstico</summary><p>Se comprueban fuentes técnicas. Las identidades sin cotejo, los formatos sin proveedor revisado y los nuevos efectos de cartas conservan sus límites. El navegador descarga una nueva versión del HTML cuando lo eliges.</p><div id="ygoUpdatesRollbackFormats" class="ygo-update-actions"></div><pre id="ygoUpdatesDetails"></pre></details><p id="ygoUpdatesStatus" role="status" aria-live="polite" aria-atomic="true" tabindex="-1"></p>';
 const style=D.createElement('style');style.textContent='#ygoUpdates{padding:14px;margin:12px 0;font:13px/1.5 Arial;color:#eaf7ff}#ygoUpdates h3{color:#82e5ff}.ygo-update-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}#ygoUpdates button{min-height:44px;padding:6px 10px;color:#eaf7ff;background:#123a5c;border:1px solid #459aba;border-radius:6px;cursor:pointer}#ygoUpdates button:disabled{opacity:.55;cursor:default}#ygoUpdates{max-width:100%;min-width:0;box-sizing:border-box}#ygoUpdates :is(p,label,details,summary,pre,.ygo-update-actions){min-width:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}#ygoUpdates button{max-width:100%;white-space:normal;overflow-wrap:anywhere}#ygoUpdates summary{min-height:44px;padding:10px 0;cursor:pointer;box-sizing:border-box}#ygoUpdates label{display:block;margin:8px 0}#ygoUpdates .ygo-update-automatic{display:flex;align-items:center;gap:8px;min-height:44px}#ygoUpdates input[type=checkbox]{flex:0 0 24px;width:24px;min-width:24px;max-width:24px;height:24px;min-height:24px;padding:0;margin:0}#ygoUpdates input[type=file]{width:100%;min-width:0;box-sizing:border-box}#ygoUpdatesStatus:focus{outline:3px solid #ffe677;outline-offset:3px}#ygoUpdates input[type=file]{display:block;max-width:100%;margin-top:6px}#ygoUpdates pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:360px;overflow:auto}#ygoUpdates :focus-visible{outline:3px solid #ffe677;outline-offset:3px}';D.head.append(style);const anchor=D.getElementById('ygoStableRelease');if(anchor)anchor.after(host);else(D.querySelector('.app')||D.body).prepend(host);
 const run=fn=>async()=>{S.lastError=null;try{const r=await fn();if(r?.pass===false)S.lastError=r.error||r.code||r.status;}catch(error){S.lastError=code(error)}paint()};
 host.querySelector('#ygoUpdatesCheck').onclick=run(()=>check({force:true}));host.querySelector('#ygoUpdatesCancel').onclick=cancel;host.querySelector('#ygoUpdatesApplyCatalogue').onclick=run(applyCatalogue);host.querySelector('#ygoUpdatesRollbackCatalogue').onclick=run(rollbackCatalogue);
 host.querySelector('#ygoUpdatesAutomatic').onchange=run(()=>configure({automatic:host.querySelector('#ygoUpdatesAutomatic').checked}));
 host.querySelector('#ygoUpdatesDownloadApplication').onclick=run(async()=>{const r=await downloadApplication();if(r.pass&&r.verified)download(r.blob||new Blob([r.bytes],{type:'text/html;charset=utf-8'}),r.filename);return r});
 host.querySelector('#ygoUpdatesExport').onclick=run(async()=>download(await exportBackup(),'Copia_Actualizaciones_YuGiOh.json'));
 const input=host.querySelector('#ygoUpdatesImport');input.onchange=run(async()=>{try{const f=input.files?.[0];if(!f)return;if(f.size>policy.maxBackupBytes)throw Error('BACKUP_SIZE_LIMIT');return await importBackup(await f.text())}finally{input.value=''}});
 for(const format of policy.formats){const b=D.createElement('button');b.type='button';b.dataset.updateRollbackFormat=format;b.textContent='Restaurar lista anterior '+format.toUpperCase();b.onclick=run(()=>rollbackFormat(format));host.querySelector('#ygoUpdatesRollbackFormats').append(b);}
 const accessibility=W.YGOAccessibility;accessibility?.registerRegion?.('ygoUpdates');
 const reason=control=>S.busy||S.publishing?'Espera a que termine la comprobación o el guardado actual.':control.id==='ygoUpdatesCancel'?'No hay una comprobación en curso.':control.id==='ygoUpdatesApplyCatalogue'?'No hay un catálogo descargado pendiente de aplicar.':control.id==='ygoUpdatesDownloadApplication'?'No se ha encontrado una versión nueva del HTML para descargar.':'Este control no está disponible en el estado actual.';
 for(const control of host.querySelectorAll('button,input')){if(!control.id)control.id='ygoUpdatesRollback-'+control.dataset.updateRollbackFormat;accessibility?.registerDisabledReason?.(control.id,reason);}
 paint();
}
async function initialize(){try{await W.__YGO_ENGINE_READY;await W.YGOUpdateStore?.ready;await W.YGODataCatalog?.ready;await W.YGOFormats?.ready;await W.YGOUIState?.ready;try{const saved=await W.YGOUpdateStore.load('settings');if(typeof saved.current?.automatic==='boolean')S.settings={automatic:saved.current.automatic};const c=await W.YGOUpdateStore.load('catalogue');if(c.meta?.lastSuccessAt)S.catalogueCheck={status:c.meta.lastStatus,checkedAt:c.meta.lastSuccessAt};const a=await W.YGOUpdateStore.load('application');if(a.current?.schema==='ygo-application-candidate/v1')S.applicationCheck={pass:true,available:false,status:'CACHED_CHECK',manifest:a.current.manifest,source:a.current.source,checkedAt:a.current.checkedAt};}catch(error){S.lastError=code(error)}S.ready=true;mount();resolveReady(true);notify();schedule(policy.initialDelayMs);
  W.addEventListener?.('online',()=>{notify();if(S.settings.automatic)schedule(200)});W.addEventListener?.('offline',notify);W.addEventListener?.('ygo-catalog-updated',notify);W.addEventListener?.('ygo-format-snapshot-updated',notify);W.addEventListener?.('ygo-native-rules-status',notify);
 }catch(error){S.lastError=code(error);resolveReady(false);mount();paint()}}
W.YGOUpdates=Object.freeze({ready,status,check,configure,cancel,applyCatalogue,rollbackCatalogue,rollbackFormat,exportBackup,validateBackup,importBackup,downloadApplication,get isBusy(){return S.busy},get isPublishing(){return S.publishing||W.YGOUniversalRulesUpdater?.isPublishing===true}});
if(D?.readyState==='loading')D.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
})();

/* Durable same-core rule updates. Download/validate/probe precede a CAS write;
 * only then can one complete worker replace the active data-and-script pair. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root){root.YGOUniversalRulesUpdaterFactory=api;if(root.YGOUniversalBackend&&root.YGOUpdateStore)root.YGOUniversalRulesUpdater=api.create({store:root.YGOUpdateStore,backend:root.YGOUniversalBackend,transport:root.YGOUniversalRulesTransport,busyAnalysis:()=>root.YGOComboWorkbench?.isBusy||root.YGOUniversalWorkbench?.isBusy||root.YGOAdvancedWorkbench?.isBusy||root.YGOUniversalDeckEntry?.isBusy||root.YGOUniversalHistoryWorkbench?.isBusy||root.YGOUniversalSamplesWorkbench?.isBusy||root.YGOUniversalPolicyWorkbench?.isBusy||root.YGOUpdates?.isPublishing,notify:()=>root.dispatchEvent(new CustomEvent('ygo-native-rules-status')),automaticAllowed:async()=>{if(root.YGOUpdates?.status?.().automatic===false)return false;try{return(await root.YGOUpdateStore.load('settings')).current?.automatic!==false;}catch(_){return false;}},boot:()=>Promise.all([root.YGODataCatalog?.ready,root.YGOUIState?.ready]),timers:typeof document==='object',online:()=>typeof navigator!=='object'||navigator.onLine!==false});}
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const channel='native-rules',copy=x=>structuredClone(x),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const fault=code=>Object.assign(new Error(code),{code});
 function create(deps){
  const {store,backend,transport}=deps,S={busy:false,publishing:false,automatic:true,highWater:0,status:'RESTORING',lastError:null,candidate:null,controller:null,revision:0,failedRestoreRevision:null},embedded={schema:'ygo-native-rules-embedded/v1'};let timer=null,closed=false;
  const notify=()=>{try{deps.notify?.();}catch(_){}};
  const active=()=>backend.activeRules();
  const busy=()=>!!deps.busyAnalysis?.();
  const requireIdle=()=>{if(busy())throw fault('RULES_ANALYSIS_BUSY');};
  const requireSignal=signal=>{if(signal?.aborted)throw fault('CANCELLED');};
  function floor(record){const durable=record.meta?.highWaterSequence;S.highWater=Math.max(S.highWater,Number.isSafeInteger(durable)&&durable>=0?durable:0);if(typeof record.meta?.automatic==='boolean')S.automatic=record.meta.automatic;return S.highWater;}
  function status(){return{schema:'ygo-native-rules-status/v1',busy:S.busy,isPublishing:S.publishing,automatic:S.automatic,status:S.status,lastError:S.lastError,sequence:active().sequence,highWaterSequence:S.highWater,candidateSequence:S.candidate?.release?.sequence || null,revision:S.revision,coreUpdatesRequireNewHTML:true,officialPoolVerified:false};}
  function matchesCurrent(record){const value=record.current,a=active();return value?.schema==='ygo-native-rules-stored/v1'?a.sequence===value.release?.sequence&&same(a.binding,value.release?.binding):(!value||value.schema===embedded.schema)&&a.sequence===0;}
  async function operation(work){
   await ready;if(S.busy)return{pass:false,status:'RULES_ALREADY_RUNNING',previousPreserved:true};
   S.busy=true;S.lastError=null;const controller=new AbortController();S.controller=controller;notify();
   try{return await work(controller.signal);}catch(error){S.status=error.code || 'RULES_UPDATE_FAILED';S.lastError=error.message || String(error);return{pass:false,status:S.status,error:S.lastError,previousPreserved:true};}
   finally{S.busy=false;S.publishing=false;S.controller=null;notify();}
  }
  const needsCatalogue=candidate=>!!candidate?.cataloguePublication&&!candidate.cataloguePublication.durableMatches;
  async function persist(record,candidate,payload,metadata,preserveHistory=false){
   const catalogue=candidate?.cataloguePublication;
   if(needsCatalogue(candidate)){
    const result=await store.commitBatch([{channel,payload,metadata,initialPrevious:embedded,...(preserveHistory?{preservePrevious:true}:{})},catalogue.entry],{expectedRevisions:{[channel]:record.revision,catalogue:catalogue.record.revision}});
    return{native:result.channels.find(row=>row.channel===channel),channels:result.channels};
   }
   if(preserveHistory){
    const result=await store.commitBatch([{channel,payload,metadata,initialPrevious:embedded,preservePrevious:true}],{expectedRevisions:{[channel]:record.revision}});
    return{native:result.channels[0],channels:result.channels};
   }
   const result=await store.commit(channel,payload,metadata,{expectedRevision:record.revision,initialPrevious:embedded});
   return{native:result,channels:[{channel,...result}]};
  }
  async function compensate(record,candidate,written){
   const originals={[channel]:record};if(needsCatalogue(candidate))originals.catalogue=candidate.cataloguePublication.record;
   const entries=written.channels.map(row=>{const original=originals[row.channel];return{channel:row.channel,payload:original.current,metadata:original.meta,initialPrevious:original.previous,restorePrevious:true,replaceMetadata:true};});
   const result=await store.commitBatch(entries,{expectedRevisions:Object.fromEntries(written.channels.map(row=>[row.channel,row.revision]))});
   S.revision=(result.channels.find(row=>row.channel===channel)||(result.channels.length===1?result.channels[0]:null)).revision;
  }
  async function prepare(packet,signal){return packet?.schema===embedded.schema?(backend.prepareEmbeddedRules?backend.prepareEmbeddedRules({signal}):null):backend.prepareRules(packet,{signal});}
  async function publish(record,packet,signal,rollback=false,preserveHistory=false,synchronizing=false,automaticRun=false){
   let candidate=null,written=null;
   try{
    requireIdle();requireSignal(signal);candidate=await prepare(packet,signal);
    requireSignal(signal);requireIdle();if(automaticRun&&deps.automaticAllowed&&await deps.automaticAllowed()===false){requireSignal(signal);if(candidate)backend.discardRules(candidate);candidate=null;return{pass:true,status:'RULES_AUTOMATIC_DISABLED',available:false,previousPreserved:true};}requireSignal(signal);S.publishing=true;notify();
    const payload=candidate?candidate.payload:embedded,highWater=Math.max(floor(record),payload.release?.sequence || 0);
    if(candidate)backend.assertPreparedRules?.(candidate);
    written=await persist(record,candidate,payload,{automatic:S.automatic,highWaterSequence:highWater,lastStatus:rollback?'ROLLED_BACK':synchronizing?'CATALOGUE_SYNCHRONIZED':'INSTALLED'},preserveHistory);
    requireSignal(signal);if(candidate)backend.activateRules(candidate);else backend.activateEmbedded();
    S.revision=written.native.revision;S.failedRestoreRevision=null;S.highWater=highWater;S.candidate=null;S.status=rollback?'RULES_ROLLED_BACK':synchronizing?'RULES_CATALOGUE_SYNCHRONIZED':'RULES_INSTALLED';
    return{pass:true,status:S.status,sequence:active().sequence,probe:candidate?.probe || null,durable:true};
   }catch(error){
    if(candidate)backend.discardRules(candidate);
    if(written){
     try{await compensate(record,candidate,written);}
     catch(compensation){S.status='RULES_RECOVERY_CONFLICT';S.lastError=compensation.code || compensation.message;return{pass:false,status:S.status,operationError:error.code || error.message,previousPreserved:true,storageRestored:false,reloadRequired:true};}
    }
    throw error;
   }finally{S.publishing=false;}
  }
  async function check(options={}){return operation(async signal=>{
   requireIdle();const record=await store.load(channel);floor(record);if(!matchesCurrent(record))throw fault('RULES_STORAGE_STALE_CONTEXT');
   if(options.automaticRun===true&&(!S.automatic||deps.automaticAllowed&&await deps.automaticAllowed()===false)){requireSignal(signal);return{pass:true,status:'RULES_AUTOMATIC_DISABLED',available:false};}requireSignal(signal);
   const checked=await transport.check({...options,signal,currentBinding:active().binding,currentSequence:S.highWater});requireSignal(signal);
   S.candidate=checked.available?checked:null;S.status=checked.status;
   if(options.install===true&&checked.available){const packet=await transport.download(checked.candidate,{...options,signal,currentBinding:active().binding,currentSequence:S.highWater});return publish(record,packet,signal,false,false,false,options.automaticRun===true);}
   if(options.install===true&&!checked.available&&backend.catalogueNeedsSynchronization?.())return publish(record,record.current||embedded,signal,false,true,true,options.automaticRun===true);
   return checked;
  });}
  async function apply(options={}){return operation(async signal=>{
   requireIdle();const record=await store.load(channel);floor(record);if(!matchesCurrent(record))throw fault('RULES_STORAGE_STALE_CONTEXT');
   let packet=options.packet;
   if(!packet){const candidate=options.candidate || S.candidate?.candidate;if(!candidate)throw fault('RULES_CHECK_REQUIRED');packet=await transport.download(candidate,{...options,signal,currentBinding:active().binding,currentSequence:S.highWater});}
   const sequence=packet?.release?.sequence;if(!Number.isSafeInteger(sequence)||sequence<=S.highWater)throw fault('RULES_SEQUENCE_DOWNGRADE_OR_REUSE');
   return publish(record,packet,signal);
  });}
  async function rollback(){return operation(async signal=>{requireIdle();const record=await store.load(channel);floor(record);if(!matchesCurrent(record)&&!(active().sequence===0&&S.failedRestoreRevision===record.revision))throw fault('RULES_STORAGE_STALE_CONTEXT');if(!record.previous)throw fault('RULES_ROLLBACK_UNAVAILABLE');return publish(record,record.previous,signal,true);});}
  async function synchronizeCatalogue(){return operation(async signal=>{requireIdle();const record=await store.load(channel);floor(record);if(!matchesCurrent(record))throw fault('RULES_STORAGE_STALE_CONTEXT');return publish(record,record.current||embedded,signal,false,true,true);});}
  async function configure({automatic}){return operation(async()=>{if(typeof automatic!=='boolean')throw fault('RULES_INVALID_SETTING');const record=await store.load(channel);floor(record);const saved=await store.setMeta(channel,{automatic},{expectedRevision:record.revision});S.revision=saved.revision;S.automatic=automatic;schedule();return{pass:true,status:'RULES_SETTINGS_SAVED',automatic};});}
  function cancel(){S.controller?.abort();}
  function schedule(){if(timer!==null)clearTimeout(timer);if(!deps.timers||closed)return;timer=setTimeout(async()=>{timer=null;if(S.automatic&&!S.busy&&!busy()&&deps.online?.()!==false)await check({install:true,automaticRun:true});schedule();},6*60*60*1000);}
  const ready=(async()=>{
   try{
    await deps.boot?.();await store.ready;
    for(let attempt=0;attempt<3;attempt++){
     let record=await store.load(channel);S.revision=record.revision;floor(record);
     // Carry only the user's automatic-update preference into a new core
     // family. Incompatible payloads, catalogue records and sequence floors
     // always remain in their original physical namespace.
     if(record.meta?.automatic===undefined&&typeof store.legacyNativeAutomaticPreference==='function'){
      let preference;try{preference=await store.legacyNativeAutomaticPreference();}
      catch(error){S.automatic=false;throw error;}
      if(typeof preference==='boolean'){
       S.automatic=preference;
       try{await store.setMeta(channel,{automatic:preference},{expectedRevision:record.revision});}
       catch(error){if(error.code==='UPDATE_STORAGE_STALE_CONTEXT'&&attempt<2)continue;throw error;}
       record=await store.load(channel);S.revision=record.revision;floor(record);
      }
     }
     if(record.current?.schema==='ygo-native-rules-stored/v1'||((!record.current||record.current.schema===embedded.schema)&&backend.prepareEmbeddedRules)){
      const storedRules=record.current?.schema==='ygo-native-rules-stored/v1',candidate=await prepare(record.current||embedded);let written=null;
      try{
       const latest=await store.load(channel);floor(latest);
       if(latest.revision!==record.revision){if(attempt===2)throw fault('RULES_STORAGE_STALE_CONTEXT');continue;}
       backend.assertPreparedRules?.(candidate);
       if(needsCatalogue(candidate)){
        written=await persist(record,candidate,candidate.payload,{...record.meta,automatic:S.automatic,highWaterSequence:Math.max(S.highWater,candidate.payload.release?.sequence||0)},true);
        S.revision=written.native.revision;
       }
       backend.activateRules(candidate);
      }catch(error){if(written)await compensate(record,candidate,written);throw error;
      }finally{backend.discardRules(candidate);}
      S.highWater=Math.max(S.highWater,record.current?.release?.sequence||0);S.status=storedRules?'RULES_RESTORED':record.issues?.length?'RULES_STORED_CORRUPT_EMBEDDED_PRESERVED':'EMBEDDED_RULES';
     }else if(record.current&&record.current.schema!==embedded.schema)throw fault('RULES_STORED_SCHEMA');
     else S.status=record.issues?.length?'RULES_STORED_CORRUPT_EMBEDDED_PRESERVED':'EMBEDDED_RULES';
     break;
    }
   }catch(error){S.failedRestoreRevision=S.revision;S.status='RULES_RESTORE_FAILED_EMBEDDED_PRESERVED';S.lastError=error.code || error.message;}
   notify();schedule();return status();
  })();
  return Object.freeze({ready,status,check,apply,rollback,synchronizeCatalogue,configure,cancel,get isBusy(){return S.busy;},get isPublishing(){return S.publishing;},close(){closed=true;if(timer!==null)clearTimeout(timer);cancel();}});
 }
 return Object.freeze({create});
});

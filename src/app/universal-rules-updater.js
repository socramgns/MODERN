/* Durable same-core rule updates. Download/validate/probe precede a CAS write;
 * only then can one complete worker replace the active data-and-script pair. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root){root.YGOUniversalRulesUpdaterFactory=api;if(root.YGOUniversalBackend&&root.YGOUpdateStore)root.YGOUniversalRulesUpdater=api.create({store:root.YGOUpdateStore,backend:root.YGOUniversalBackend,transport:root.YGOUniversalRulesTransport,busyAnalysis:()=>root.YGOComboWorkbench?.isBusy||root.YGOUniversalWorkbench?.isBusy||root.YGOAdvancedWorkbench?.isBusy||root.YGOUpdates?.isPublishing,notify:()=>root.dispatchEvent(new CustomEvent('ygo-native-rules-status')),boot:()=>Promise.all([root.YGODataCatalog?.ready,root.YGOUIState?.ready]),timers:typeof document==='object',online:()=>typeof navigator!=='object'||navigator.onLine!==false});}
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
  async function publish(record,packet,signal,rollback=false){
   let candidate=null,written=null;
   try{
    requireIdle();requireSignal(signal);if(packet?.schema!==embedded.schema)candidate=await backend.prepareRules(packet,{signal});
    requireSignal(signal);requireIdle();S.publishing=true;notify();
    const payload=candidate?candidate.payload:embedded,highWater=Math.max(floor(record),payload.release?.sequence || 0);
    written=await store.commit(channel,payload,{automatic:S.automatic,highWaterSequence:highWater,lastStatus:rollback?'ROLLED_BACK':'INSTALLED'},{expectedRevision:record.revision,initialPrevious:embedded});
    requireSignal(signal);if(candidate)backend.activateRules(candidate);else backend.activateEmbedded();
    S.revision=written.revision;S.failedRestoreRevision=null;S.highWater=highWater;S.candidate=null;S.status=rollback?'RULES_ROLLED_BACK':'RULES_INSTALLED';
    return{pass:true,status:S.status,sequence:active().sequence,probe:candidate?.probe || null,durable:true};
   }catch(error){
    if(candidate)backend.discardRules(candidate);
    if(written){
     try{const restored=await store.commitBatch([{channel,payload:record.current,metadata:record.meta,initialPrevious:record.previous,restorePrevious:true,replaceMetadata:true}],{expectedRevisions:{[channel]:written.revision}});S.revision=restored.channels[0].revision;}
     catch(compensation){S.status='RULES_RECOVERY_CONFLICT';S.lastError=compensation.code || compensation.message;return{pass:false,status:S.status,operationError:error.code || error.message,previousPreserved:true,storageRestored:false,reloadRequired:true};}
    }
    throw error;
   }finally{S.publishing=false;}
  }
  async function check(options={}){return operation(async signal=>{
   requireIdle();const record=await store.load(channel);floor(record);if(!matchesCurrent(record))throw fault('RULES_STORAGE_STALE_CONTEXT');
   if(options.automaticRun===true&&!S.automatic)return{pass:true,status:'RULES_AUTOMATIC_DISABLED',available:false};
   const checked=await transport.check({...options,signal,currentBinding:active().binding,currentSequence:S.highWater});requireSignal(signal);
   S.candidate=checked.available?checked:null;S.status=checked.status;
   if(options.install===true&&checked.available){const packet=await transport.download(checked.candidate,{...options,signal,currentBinding:active().binding,currentSequence:S.highWater});return publish(record,packet,signal);}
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
  async function configure({automatic}){return operation(async()=>{if(typeof automatic!=='boolean')throw fault('RULES_INVALID_SETTING');const record=await store.load(channel);floor(record);const saved=await store.setMeta(channel,{automatic},{expectedRevision:record.revision});S.revision=saved.revision;S.automatic=automatic;schedule();return{pass:true,status:'RULES_SETTINGS_SAVED',automatic};});}
  function cancel(){S.controller?.abort();}
  function schedule(){if(timer!==null)clearTimeout(timer);if(!deps.timers||closed)return;timer=setTimeout(async()=>{timer=null;if(S.automatic&&!S.busy&&!busy()&&deps.online?.()!==false)await check({install:true,automaticRun:true});schedule();},6*60*60*1000);}
  const ready=(async()=>{
   try{
    await deps.boot?.();await store.ready;
    for(let attempt=0;attempt<3;attempt++){
     const record=await store.load(channel);S.revision=record.revision;floor(record);
     if(record.current?.schema==='ygo-native-rules-stored/v1'){
      const candidate=await backend.prepareRules(record.current);
      try{
       const latest=await store.load(channel);floor(latest);
       if(latest.revision!==record.revision){if(attempt===2)throw fault('RULES_STORAGE_STALE_CONTEXT');continue;}
       backend.activateRules(candidate);
      }finally{backend.discardRules(candidate);}
      S.highWater=Math.max(S.highWater,record.current.release.sequence);S.status='RULES_RESTORED';
     }else if(record.current&&record.current.schema!==embedded.schema)throw fault('RULES_STORED_SCHEMA');
     else S.status=record.issues?.length?'RULES_STORED_CORRUPT_EMBEDDED_PRESERVED':'EMBEDDED_RULES';
     break;
    }
   }catch(error){S.failedRestoreRevision=S.revision;S.status='RULES_RESTORE_FAILED_EMBEDDED_PRESERVED';S.lastError=error.code || error.message;}
   notify();schedule();return status();
  })();
  return Object.freeze({ready,status,check,apply,rollback,configure,cancel,get isBusy(){return S.busy;},get isPublishing(){return S.publishing;},close(){closed=true;if(timer!==null)clearTimeout(timer);cancel();}});
 }
 return Object.freeze({create});
});

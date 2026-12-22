/* Same-core updates prepare an independent worker before publication. The
 * current worker survives every failed download, validation or native probe. */
(() => {
 'use strict';
 const W=window,embedded=W.YGO_UNIVERSAL_ASSETS,prepared=new WeakMap();
 const fail=(code,message=code)=>Object.assign(new Error(message),{code});
 const supported=()=>!!embedded&&typeof Worker==='function'&&typeof WebAssembly==='object'&&typeof DecompressionStream==='function'&&!!W.crypto?.subtle;
 const stable=x=>JSON.stringify(x);
 function freeze(value){const stack=[value],seen=new Set();while(stack.length){const item=stack.pop();if(!item||typeof item!=='object'||seen.has(item))continue;seen.add(item);for(const child of Object.values(item))if(child&&typeof child==='object')stack.push(child);Object.freeze(item);}return value;}
 const session=(config,payload=null)=>({config,payload,worker:null,pending:new Map(),initialization:null,nextId:0});
 let active=session(embedded),generation=0;
 function binding(){
  if(!embedded)throw fail('NATIVE_ASSETS_UNAVAILABLE');
  return structuredClone({...active.config.binding,environment:{rulesGeneration:generation,rulesSequence:active.payload?.release.sequence || 0,catalogue:W.YGO_CATALOG_MANIFEST?.cardsSha256 || W.YGO_BUILD_MANIFEST?.catalogSha256 || null,baseCatalogue:W.YGO_BUILD_MANIFEST?.catalogSha256 || null,modelBuild:W.YGO_BUILD_MANIFEST?.buildId || null,contextVersion:W.YGOUIState?.contextVersion ?? null,restrictionSnapshot:JSON.stringify(W.BANLIST_PROFILES?.tcg || null),formatSnapshot:W.YGOUIState?.getFormatContext?.().snapshot?.identity || null}});
 }
 function capabilities(){return{available:supported(),general:true,formats:['tcg'],version:'native-declared-scenario-development/v3',perspectives:[0,1],opponentPolicies:['pass-optional','explore-declared'],universalCertified:false,adversarialRobustnessProven:false,automaticRuleUpdates:'COMPATIBLE_DATA_AND_LUA_PACKAGES',coreUpdatesRequireNewHTML:true};}
 function dispose(s,code='NATIVE_WORKER_REPLACED'){
  for(const item of s.pending.values()){item.cleanup();item.reject(fail(code));}s.pending.clear();s.worker?.terminate();s.worker=null;s.initialization=null;
 }
 function rpc(s,kind,payload,options={}){
  if(!supported())return Promise.reject(fail('NATIVE_BROWSER_CAPABILITY_UNAVAILABLE'));
  if(options.signal?.aborted||options.shouldCancel?.())return Promise.reject(fail('CANCELLED'));
  if(!s.worker){
   const url=URL.createObjectURL(new Blob([embedded.workerSource],{type:'application/javascript'}));
   try{s.worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
   s.worker.onmessage=event=>{const m=event.data,item=s.pending.get(m?.id);if(!item)return;if(m.kind==='progress'){try{item.progress?.(m.progress);}catch(_){}return;}s.pending.delete(m.id);item.cleanup();if(m.kind==='error')item.reject(fail(m.error.code,m.error.message));else item.resolve(m.result);};
   s.worker.onerror=()=>dispose(s,'NATIVE_WORKER_FAILURE');
  }
  const id=++s.nextId;
  return new Promise((resolve,reject)=>{
   const cancel=()=>s.worker?.postMessage({id,kind:'cancel'});
   const poll=options.shouldCancel?setInterval(()=>{if(options.shouldCancel())cancel();},50):null;
   const deadline=setTimeout(()=>dispose(s,'NATIVE_WORKER_TIMEOUT'),options.timeoutMs || 60000);
   const cleanup=()=>{options.signal?.removeEventListener('abort',cancel);if(poll!==null)clearInterval(poll);clearTimeout(deadline);};
   s.pending.set(id,{resolve,reject,cleanup,progress:options.onProgress});options.signal?.addEventListener('abort',cancel,{once:true});
   try{s.worker.postMessage({id,kind,payload});}catch(error){s.pending.delete(id);cleanup();reject(error);}
  });
 }
 function initialize(s=active,options={}){
  const a=s.config;
  if(!s.initialization)s.initialization=rpc(s,'init',{binding:a.binding,manifest:a.manifest,wasm:embedded.wasm,wasmBase64:embedded.wasmBase64,cardDataGzipBase64:a.cardDataGzipBase64,scriptsGzipBase64:a.scriptsGzipBase64,release:s.payload?.release,requiredBinding:embedded.binding,rulesFiles:s.payload?.files},options).catch(error=>{s.initialization=null;throw error;});
  return s.initialization;
 }
 function construction(spec){
  const audit=W.YGOFormats?.validateDeck?.(spec.deck,W.YGOUIState?.getFormatContext?.() || {format:'tcg'});
  if(audit&&audit.constructionValid!==true)throw fail('NATIVE_DECK_CONSTRUCTION_REJECTED',(audit.errors || []).slice(0,3).map(x=>x.reason).join(' · '));
  const opponent=spec.opponentDeck?W.YGOFormats?.validateDeck?.(spec.opponentDeck,W.YGOUIState?.getFormatContext?.() || {format:'tcg'}):null;
  if(opponent&&opponent.constructionValid!==true)throw fail('NATIVE_OPPONENT_CONSTRUCTION_REJECTED',(opponent.errors || []).slice(0,3).map(x=>x.reason).join(' · '));
  return audit?{constructionValid:audit.constructionValid,pending:audit.pending,scope:audit.scope,opponent:opponent?{constructionValid:opponent.constructionValid,pending:opponent.pending}:null,officialLegalityCertified:false}:{constructionValid:null,officialLegalityCertified:false};
 }
 const encode64=bytes=>{let text='';for(let at=0;at<bytes.length;at+=32768)text+=String.fromCharCode(...bytes.subarray(at,at+32768));return btoa(text);};
 function serialize(packet){return{schema:'ygo-native-rules-stored/v1',release:structuredClone(packet.release),source:structuredClone(packet.source || {kind:'EXPLICIT_LOCAL_IMPORT'}),files:Object.fromEntries(W.YGOUniversalRulesValidation.names.map(name=>[name,encode64(packet.files[name])]))};}
 async function prepareRules(input,options={}){
  const payload=input?.schema==='ygo-native-rules-stored/v1'?structuredClone(input):serialize(input),V=W.YGOUniversalRulesValidation;
  V.release(payload.release,embedded.binding);const base=stable({binding:active.config.binding,generation});
  for(const name of V.names)if(typeof payload.files?.[name]!=='string'||payload.files[name].length!==4*Math.ceil(payload.release.files[name].bytes/3))throw fail('RULES_STORED_SIZE');
  const config={...embedded,binding:payload.release.binding,manifest:payload.release.assets,cardDataGzipBase64:payload.files['card-data.json.gz'],scriptsGzipBase64:payload.files['scripts.json.gz'],scriptSources:{filename:'script-sources.json.gz',...payload.release.files['script-sources.json.gz'],base64:payload.files['script-sources.json.gz']}};
  const candidate=session(config,payload);
  try{
   await initialize(candidate,options);const proof=await rpc(candidate,'probe',{},options);if(!proof?.pass)throw fail('RULES_NATIVE_PROBE_FAILED');
   if(options.signal?.aborted)throw fail('CANCELLED');const result=Object.freeze({payload:freeze(payload),probe:freeze(proof)});prepared.set(result,{candidate,base});return result;
  }catch(error){dispose(candidate);throw error;}
 }
 function activateRules(value){
  const state=prepared.get(value);if(!state)throw fail('RULES_NOT_PREPARED');
  if(state.base!==stable({binding:active.config.binding,generation}))throw fail('RULES_CONTEXT_CHANGED');
  const previous=active;active=state.candidate;generation++;prepared.delete(value);dispose(previous);
  W.dispatchEvent(new CustomEvent('ygo-universal-binding-updated'));return{pass:true,binding:binding()};
 }
 function discardRules(value){const state=prepared.get(value);if(state){dispose(state.candidate);prepared.delete(value);}}
 function activateEmbedded(){const previous=active;active=session(embedded);generation++;dispose(previous);W.dispatchEvent(new CustomEvent('ygo-universal-binding-updated'));return{pass:true,binding:binding()};}
 const adapter={id:'ocgcore',capabilities,binding,
  async search(request){
   const bound=binding(),s=active,audit=construction(request.spec);await initialize(s);
   const result=await rpc(s,'search',{spec:request.spec,options:{goal:request.options?.goal || 'resources',limits:request.options?.limits}},request);
   return{...result,engineBinding:bound,lines:(result.lines || []).map(line=>({...line,engineBinding:bound})),construction:audit};
  },
  async replay(line,options={}){
   const bound=binding(),s=active;construction(line.sourceSpec);await initialize(s);
   const proof=await rpc(s,'replay',{line:{...line,engineBinding:s.config.binding},options:{deck:options.deck,context:options.context}},options);return{...proof,engineBinding:bound};
  },describeAction:a=>a?.label || 'Decisión ejecutada por el motor nativo'};
 if(W.YGOEngineRouter&&supported())W.YGOEngineRouter.register(adapter);
 W.YGOUniversalBackend=Object.freeze({get ready(){return Promise.resolve(W.YGOUniversalRulesUpdater?.ready).then(()=>supported());},capabilities,binding,prepareRules,activateRules,discardRules,activateEmbedded,
  nativeBinding:()=>structuredClone(active.config.binding),sourceAssets:()=>structuredClone({manifest:active.config.manifest,scriptsGzipBase64:active.config.scriptsGzipBase64,scriptSources:active.config.scriptSources,correspondingSource:embedded.correspondingSource}),
  activeRules:()=>({sequence:active.payload?.release.sequence || 0,binding:structuredClone(active.config.binding)}),
  initialize:async()=>{await W.YGOUniversalRulesUpdater?.ready;return initialize();},
  search:(spec,options={})=>W.YGOEngineRouter.search({backend:'ocgcore',general:true,spec,options,signal:options.signal,shouldCancel:options.shouldCancel,onProgress:options.onProgress}),
  replay:(line,options={})=>W.YGOEngineRouter.replay(line,options)});
})();

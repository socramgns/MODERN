/* Browser bridge. Native code executes in an isolated worker assembled from the
 * same standalone HTML. No implicit network loading or fallback rules engine. */
(() => {
 'use strict';
 const W=window, assets=W.YGO_UNIVERSAL_ASSETS;
 const fail=(code,message=code)=>Object.assign(new Error(message),{code});
 const pending=new Map();let worker=null,initialization=null,nextId=0;
 const supported=()=>!!assets && typeof Worker==='function' && typeof WebAssembly==='object' && typeof DecompressionStream==='function' && !!W.crypto?.subtle;
 function binding() {
  if (!assets) throw fail('NATIVE_ASSETS_UNAVAILABLE');
  return structuredClone({...assets.binding,environment:{catalogue:W.YGO_CATALOG_MANIFEST?.cardsSha256 || W.YGO_BUILD_MANIFEST?.catalogSha256 || null,baseCatalogue:W.YGO_BUILD_MANIFEST?.catalogSha256 || null,modelBuild:W.YGO_BUILD_MANIFEST?.buildId || null,contextVersion:W.YGOUIState?.contextVersion ?? null,restrictionSnapshot:JSON.stringify(W.BANLIST_PROFILES?.tcg || null),formatSnapshot:W.YGOUIState?.getFormatContext?.().snapshot?.identity || null}});
 }
 function capabilities() { return {available:supported(),general:true,formats:['tcg'],version:'native-first-turn-development/v1',universalCertified:false,automaticRuleUpdates:false}; }
 function rpc(kind,payload,options={}) {
  if (!supported()) return Promise.reject(fail('NATIVE_BROWSER_CAPABILITY_UNAVAILABLE'));
  if (options.signal?.aborted || options.shouldCancel?.()) return Promise.reject(fail('CANCELLED'));
  if (!worker) {
   const url=URL.createObjectURL(new Blob([assets.workerSource],{type:'application/javascript'}));
   try { worker=new Worker(url); } finally { URL.revokeObjectURL(url); }
   worker.onmessage=event=>{
    const message=event.data,item=pending.get(message?.id);if(!item)return;
    if(message.kind==='progress'){item.progress?.(message.progress);return;}
    pending.delete(message.id);item.cleanup();
    if(message.kind==='error')item.reject(fail(message.error.code,message.error.message));else item.resolve(message.result);
   };
   worker.onerror=event=>{const error=fail('NATIVE_WORKER_FAILURE',String(event.message||'Worker failed'));for(const item of pending.values()){item.cleanup();item.reject(error);}pending.clear();worker?.terminate();worker=null;initialization=null;};
  }
  const id=++nextId;
  return new Promise((resolve,reject)=>{
   const cancel=()=>worker?.postMessage({id,kind:'cancel'});
   const timer=options.shouldCancel?setInterval(()=>{if(options.shouldCancel())cancel();},50):null;
   const cleanup=()=>{options.signal?.removeEventListener('abort',cancel);if(timer!==null)clearInterval(timer);};
   pending.set(id,{resolve,reject,cleanup,progress:options.onProgress});options.signal?.addEventListener('abort',cancel,{once:true});
   try { worker.postMessage({id,kind,payload}); } catch(error) { pending.delete(id);cleanup();reject(error); }
  });
 }
 function initialize() {
  if (!initialization) initialization=rpc('init',{binding:assets.binding,manifest:assets.manifest,wasm:assets.wasm,wasmBase64:assets.wasmBase64,cardDataGzipBase64:assets.cardDataGzipBase64,scriptsGzipBase64:assets.scriptsGzipBase64}).catch(error=>{initialization=null;throw error;});
  return initialization;
 }
 function construction(spec) {
  const audit=W.YGOFormats?.validateDeck?.(spec.deck,W.YGOUIState?.getFormatContext?.() || {format:'tcg'});
  if(audit && audit.constructionValid!==true)throw fail('NATIVE_DECK_CONSTRUCTION_REJECTED',(audit.errors || []).slice(0,3).map(row=>String(row.reason)).join(' · ') || 'La baraja no cumple las restricciones declaradas.');
  return audit ? {constructionValid:audit.constructionValid,pending:audit.pending,scope:audit.scope,officialLegalityCertified:false} : {constructionValid:null,officialLegalityCertified:false};
 }
 const adapter={id:'ocgcore',capabilities,binding,
  async search(request) {
   const bound=binding(),audit=construction(request.spec);await initialize();
   const result=await rpc('search',{spec:request.spec,options:{goal:request.options?.goal || 'resources',limits:request.options?.limits}},request);
   return {...result,engineBinding:bound,lines:(result.lines || []).map(line=>({...line,engineBinding:bound})),construction:audit};
  },
  async replay(line,options={}) {
   const bound=binding();construction(line.sourceSpec);await initialize();
   const proof=await rpc('replay',{line:{...line,engineBinding:assets.binding},options:{deck:options.deck,context:options.context}},options);
   return {...proof,engineBinding:bound};
  },
  describeAction(action) { return action?.label || 'Decisión ejecutada por el motor nativo'; }
 };
 if(W.YGOEngineRouter && supported())W.YGOEngineRouter.register(adapter);
 W.YGOUniversalBackend=Object.freeze({ready:Promise.resolve(supported()),capabilities,binding,initialize,
  search:(spec,options={})=>W.YGOEngineRouter.search({backend:'ocgcore',general:true,spec,options,signal:options.signal,shouldCancel:options.shouldCancel,onProgress:options.onProgress}),
  replay:(line,options={})=>W.YGOEngineRouter.replay(line,options)
 });
})();

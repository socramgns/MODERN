/* Same-core updates prepare an independent worker before publication. The
 * current worker survives every failed download, validation or native probe. */
(() => {
 'use strict';
 const W=window,embedded=W.YGO_UNIVERSAL_ASSETS,prepared=new WeakMap();
 const fail=(code,message=code)=>Object.assign(new Error(message),{code});
 const supported=()=>!!embedded&&typeof Worker==='function'&&typeof WebAssembly==='object'&&typeof DecompressionStream==='function'&&!!W.crypto?.subtle;
 const stable=x=>JSON.stringify(x);
 const contextKey=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 const specialContext=fmt=>['speedDuel','rush'].includes(fmt);
 function freeze(value){const stack=[value],seen=new Set();while(stack.length){const item=stack.pop();if(!item||typeof item!=='object'||seen.has(item))continue;seen.add(item);for(const child of Object.values(item))if(child&&typeof child==='object')stack.push(child);Object.freeze(item);}return value;}
 const session=(config,payload=null)=>({config,payload,worker:null,pending:new Map(),initialization:null,nextId:0,catalogueSignature:null});
 let active=session(embedded),generation=0;
 function selectedFormat(){try{return String(W.YGOUIState?.getFormatContext?.().format||'tcg');}catch(_){return'tcg';}}
 function binding(){
  if(!embedded)throw fail('NATIVE_ASSETS_UNAVAILABLE');
  return structuredClone({...active.config.binding,environment:{rulesGeneration:generation,rulesSequence:active.payload?.release.sequence || 0,catalogue:W.YGO_CATALOG_MANIFEST?.cardsSha256 || W.YGO_BUILD_MANIFEST?.catalogSha256 || null,baseCatalogue:W.YGO_BUILD_MANIFEST?.catalogSha256 || null,modelBuild:W.YGO_BUILD_MANIFEST?.buildId || null,contextVersion:W.YGOUIState?.contextVersion ?? null,restrictionSnapshot:JSON.stringify(W.BANLIST_PROFILES?.[selectedFormat()] || W.BANLIST_PROFILES?.tcg || null),formatSnapshot:W.YGOUIState?.getFormatContext?.().snapshot?.identity || null,...(selectedFormat()==='tcgTraditional'?{traditionalRestrictions:JSON.stringify(W.YGOFormats?.getSnapshot?.('tcgTraditional')||null)}:{}),...(specialContext(selectedFormat())?{nativeFormatContext:contextKey(W.YGOUIState?.getFormatContext?.()||null)}:{})}});
 }
 function capabilities(){const formats=[...(W.YGOUniversalCoreScenario?.supportedFormats||['tcg','ocg','tcgTraditional'])];return{available:supported(),general:true,formats,formatPolicies:Object.fromEntries(formats.map(format=>[format,W.YGOUniversalCoreScenario?.policy?.(format)||{format,openingHandSize:5}])),version:'native-format-policies-development/v7',perspectives:[0,1],ownTurns:[1,2,3],opponentPolicies:['pass-optional','explore-declared'],verifiedNativeHistory:true,declaredAdversarialAnalysis:true,adversarialOwnTurns:[1],observablePolicyEvaluation:true,observablePolicyMaxWorlds:10,observablePolicyMaxCandidates:5,coordinatedCatalogueRules:true,universalCertified:false,adversarialRobustnessProven:false,automaticRuleUpdates:'COMPATIBLE_CATALOGUE_DATA_AND_LUA_PACKAGES',coreUpdatesRequireNewHTML:true};}
 const catalogueSignature=()=>stable([W.YGO_CATALOG_MANIFEST?.cardsSha256,W.YGO_CATALOG_MANIFEST?.sourceCommit,W.YGODataCatalog?.runtimeNativeBinding?.()]);
 const catalogueNeedsSynchronization=()=>active.catalogueSignature===null||active.catalogueSignature!==catalogueSignature();
 function requireCatalogue(){if(catalogueNeedsSynchronization())throw fail('NATIVE_CATALOGUE_SYNC_REQUIRED','Sincroniza el catálogo con las reglas activas desde Actualización de datos y efectos.');}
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
 function construction(spec,detached=false){
  const current=W.YGOUIState?.getFormatContext?.()||{format:'tcg'},rawFormat=String(spec.context?.format||'').trim().toLowerCase(),format=W.YGOFormats?.keyOf?.(spec.context?.format)||(rawFormat==='tcgtraditional'?'tcgTraditional':rawFormat);
  if(!detached&&current.format&&String(current.format).toLowerCase()!==format.toLowerCase())throw fail('NATIVE_ACTIVE_FORMAT_MISMATCH','El escenario debe usar el formato activo. Importa o selecciona primero ese formato.');
  let declared=spec.formatContext;
  if(declared!==undefined){
   const allowed=['format','snapshot','poolSnapshot','historicalDate','date','asOfDate','extraDeckLimit','skillConstructionVerified','skill','event','banlistVersion','snapshotVersion'];
   if(!declared||typeof declared!=='object'||Array.isArray(declared)||Object.keys(declared).some(k=>!allowed.includes(k))||(W.YGOFormats?.keyOf?.(declared.format)||declared.format)!==format)throw fail('NATIVE_FORMAT_CONTEXT_INVALID','El contexto debe corresponder al formato y contener sólo sus datos declarados.');
   declared={...declared,format};
  }
  if(!detached&&declared&&contextKey(declared)!==contextKey(current))throw fail('NATIVE_FORMAT_CONTEXT_MISMATCH','Restaura primero el mismo contexto de formato, listas y disponibilidad.');
  const context=detached&&declared?declared:detached&&String(current.format).toLowerCase()!==format.toLowerCase()?{format}:current;
  if(specialContext(format)&&((spec.deck?.skills?.length||0)>0||context.skill!=null))throw fail('NATIVE_SKILL_NOT_IMPLEMENTED','Esta ejecución nativa exige un escenario sin Skill; no se omite una Skill declarada.');
  const audit=W.YGOFormats?.validateDeck?.(spec.deck,context);
  if(format==='speedDuel'&&(!audit||audit.complete!==true))throw fail('NATIVE_SPEED_CONTEXT_REQUIRED','Speed necesita cartas permitidas, evento y restricciones completos: '+(audit?.pending||[]).slice(0,3).map(x=>x.reason).join(' · '));
  if(format==='tcgTraditional'&&(!audit||audit.snapshot?.complete!==true||audit.provenance?.issues?.some(reason=>/^SNAPSHOT_|^FORMAT_CONTEXT_DATE_INVALID/.test(reason))))throw fail('NATIVE_TRADITIONAL_RESTRICTIONS_REQUIRED','TCG Traditional necesita una lista de restricciones completa, aplicable al contexto y sus límites derivados.');
  if(audit&&audit.constructionValid!==true)throw fail('NATIVE_DECK_CONSTRUCTION_REJECTED',(audit.errors || []).slice(0,3).map(x=>x.reason).join(' · '));
  const opponent=spec.opponentDeck?W.YGOFormats?.validateDeck?.(spec.opponentDeck,context):null;
  if(opponent&&opponent.constructionValid!==true)throw fail('NATIVE_OPPONENT_CONSTRUCTION_REJECTED',(opponent.errors || []).slice(0,3).map(x=>x.reason).join(' · '));
  return audit?{constructionValid:audit.constructionValid,pending:audit.pending,scope:audit.scope,opponent:opponent?{constructionValid:opponent.constructionValid,pending:opponent.pending}:null,officialLegalityCertified:false}:{constructionValid:null,officialLegalityCertified:false};
 }
 function ownPolicyInput(spec){const format=W.YGOFormats?.keyOf?.(spec.context?.format)||spec.context?.format;return contextKey({deck:Object.fromEntries(['main','extra','side'].map(zone=>[zone,(spec.deck?.[zone]||[]).map(row=>[Number(row.id??row.cardId),Number(row.qty??1)]).sort((a,b)=>a[0]-b[0])])),openingIds:spec.openingIds,remainingDeckIds:spec.remainingDeckIds,format,goingSecond:spec.context?.goingSecond===true,seed:String(spec.context?.seed||'native-first-turn')});}
 async function compilePolicy(line,options={}){
  requireCatalogue();const bound=contextKey(binding()),s=active;
  const proof=await W.YGOEngineRouter.replay(line,{...options,deck:line.sourceSpec?.deck,context:line.context});if(proof?.pass!==true)throw fail('NATIVE_POLICY_FRESH_LINE_REQUIRED',proof?.status);
  const result=await rpc(s,'compile-policy',{line:{...line,engineBinding:s.config.binding},options:{}},options);
  if(options.signal?.aborted||contextKey(binding())!==bound)throw fail('CANCELLED_OR_STALE');
  if(result?.pass!==true||!result.policy)throw fail('NATIVE_POLICY_COMPILE_FAILED');return structuredClone(result.policy);
 }
 async function evaluatePolicies(request,options={}){
  requireCatalogue();if(!request||!Array.isArray(request.policies)||request.policies.length<1||request.policies.length>5||!Array.isArray(request.worlds)||request.worlds.length<1||request.worlds.length>10)throw fail('NATIVE_POLICY_REQUEST_INVALID');
  const visible=W.YGOUniversalWorkbench?.input?.();if(!visible||Number(visible.context?.nativeOwnTurns||1)!==1)throw fail('NATIVE_POLICY_ACTIVE_ONE_TURN_REQUIRED');
  const ownKey=ownPolicyInput(visible),ids=new Set(),worlds=request.worlds.map((world,index)=>{
   if(!world||!world.spec||!world.spec.opponentDeck||ownPolicyInput(world.spec)!==ownKey)throw fail('NATIVE_POLICY_OWN_SCENARIO_MISMATCH','Las alternativas deben conservar tu baraja, mano, orden, formato, turno y semilla visibles.');
   const id=String(world.id??'alternativa-'+(index+1));if(!id||id.length>100||ids.has(id))throw fail('NATIVE_POLICY_WORLD_ID_INVALID');ids.add(id);
   if(world.history&&world.spec.nativeHistory&&contextKey(world.history)!==contextKey(world.spec.nativeHistory))throw fail('NATIVE_POLICY_HISTORY_AMBIGUOUS');
   const spec=structuredClone(world.spec);spec.context={...visible.context,...spec.context,format:visible.context.format,goingSecond:visible.context.goingSecond===true,seed:visible.context.seed,modelBuild:visible.context.modelBuild,dataVersion:visible.context.dataVersion,baseCatalogSha256:visible.context.baseCatalogSha256,formatContextVersion:visible.context.formatContextVersion,nativeAdversarial:false,nativeOpponentPolicy:'explore-declared',nativeOwnTurns:1,nativeObservablePolicyEvaluation:true};
   if(specialContext(spec.context.format)&&!spec.formatContext)spec.formatContext=W.YGOUIState.getFormatContext();
   construction(spec);return{id,spec,history:world.history||spec.nativeHistory};
  });
  if(visible.nativeHistory&&!worlds.some(world=>world.history&&contextKey(world.history)===contextKey(visible.nativeHistory)))throw fail('NATIVE_POLICY_VISIBLE_HISTORY_REQUIRED','Incluye la historia visible entre las alternativas declaradas.');
  const s=active,bound=binding(),signature=contextKey(bound);await initialize(s);
  const ms=options.limits?.maxMs,timeoutMs=Number.isSafeInteger(ms)&&ms>0&&ms<=120000?Math.max(60000,ms+60000):60000;
  const result=await rpc(s,'policy-evaluate',{policies:structuredClone(request.policies),worlds,options:{goal:request.goal||'resources',limits:options.limits}},{...options,timeoutMs});
  const current=()=>{if(options.signal?.aborted||options.shouldCancel?.()||contextKey(binding())!==signature||ownPolicyInput(W.YGOUniversalWorkbench.input())!==ownKey)throw fail('CANCELLED_OR_STALE');};current();
  const lines=[];for(const raw of result.lines||[]){const line={...raw,backend:'ocgcore',engineBinding:bound},proof=await W.YGOEngineRouter.replay(line,{...options,deck:line.sourceSpec.deck,context:line.context});current();if(proof?.pass!==true)throw fail('NATIVE_POLICY_FRESH_LINE_REQUIRED',proof?.status);lines.push({...line,replay:proof});}
  return{...result,engineBinding:bound,lines};
 }
 const encode64=bytes=>{let text='';for(let at=0;at<bytes.length;at+=32768)text+=String.fromCharCode(...bytes.subarray(at,at+32768));return btoa(text);};
 function serialize(packet){return{schema:'ygo-native-rules-stored/v1',release:structuredClone(packet.release),source:structuredClone(packet.source || {kind:'EXPLICIT_LOCAL_IMPORT'}),files:Object.fromEntries(W.YGOUniversalRulesValidation.names.map(name=>[name,encode64(packet.files[name])]))};}
 async function prepareCandidate(config,payload,options){
  const base=stable({binding:active.config.binding,generation}),candidate=session(config,payload?.release?payload:null);let catalogue=null;
  try{
   await initialize(candidate,options);const proof=await rpc(candidate,'probe',{},options);if(!proof?.pass)throw fail('RULES_NATIVE_PROBE_FAILED');
   const source=await rpc(candidate,'catalogue',{},options);
   if(source.schema!=='ygo-native-catalogue-source/v1'||stable(source.binding)!==stable(config.binding))throw fail('NATIVE_CATALOGUE_SOURCE_MISMATCH');
   const C=W.YGODataCatalog;await C.ready;
   const projection=await W.YGONativeCatalogProjection.build({...source,current:{rows:C.rawRows(),manifest:structuredClone(C.manifest)},base:C.baseSnapshot(),checkedAt:new Date().toISOString()});
   catalogue=await C.prepareRuntimePublication(projection);
   if(options.signal?.aborted)throw fail('CANCELLED');
   const result=Object.freeze({payload:freeze(payload),probe:freeze(proof),cataloguePublication:catalogue.publication});
   prepared.set(result,{candidate,base,catalogue});return result;
  }catch(error){if(catalogue)W.YGODataCatalog.discardRuntimePublication(catalogue);dispose(candidate);throw error;}
 }
 async function prepareRules(input,options={}){
  const payload=input?.schema==='ygo-native-rules-stored/v1'?structuredClone(input):serialize(input),V=W.YGOUniversalRulesValidation;
  V.release(payload.release,embedded.binding);
  for(const name of V.names)if(typeof payload.files?.[name]!=='string'||payload.files[name].length!==4*Math.ceil(payload.release.files[name].bytes/3))throw fail('RULES_STORED_SIZE');
  const config={...embedded,binding:payload.release.binding,manifest:payload.release.assets,cardDataGzipBase64:payload.files['card-data.json.gz'],scriptsGzipBase64:payload.files['scripts.json.gz'],scriptSources:{filename:'script-sources.json.gz',...payload.release.files['script-sources.json.gz'],base64:payload.files['script-sources.json.gz']}};
  return prepareCandidate(config,payload,options);
 }
 function assertPreparedRules(value){
  const state=prepared.get(value);if(!state)throw fail('RULES_NOT_PREPARED');
  if(state.base!==stable({binding:active.config.binding,generation}))throw fail('RULES_CONTEXT_CHANGED');
  W.YGODataCatalog.assertRuntimePublication(state.catalogue);return state;
 }
 function activateRules(value){
  const state=assertPreparedRules(value),previous=active;
  active=state.candidate;generation++;
  try{W.YGODataCatalog.activateRuntimePublication(state.catalogue);active.catalogueSignature=catalogueSignature();}
  catch(error){active=previous;generation--;throw error;}
  prepared.delete(value);dispose(previous);
  W.dispatchEvent(new CustomEvent('ygo-universal-binding-updated'));return{pass:true,binding:binding()};
 }
 function discardRules(value){const state=prepared.get(value);if(state){W.YGODataCatalog.discardRuntimePublication(state.catalogue);dispose(state.candidate);prepared.delete(value);}}
 function activateEmbedded(){const previous=active;active=session(embedded);generation++;dispose(previous);W.dispatchEvent(new CustomEvent('ygo-universal-binding-updated'));return{pass:true,binding:binding()};}
 const adapter={id:'ocgcore',capabilities,binding,
  async search(request){
   requireCatalogue();const bound=binding(),s=active,audit=construction(request.spec);await initialize(s);
   const adversarial=request.options?.adversarial===true;
   if(adversarial&&request.spec.context?.nativeAdversarial!==true)throw fail('NATIVE_ANALYSIS_MODE_MISMATCH');
   // Exploration has its own budget; native preparation and fresh replays also
   // need time before this RPC returns. Keep the host deadline bounded.
   const ms=request.options?.limits?.maxMs,minimumTimeout=Number.isSafeInteger(ms)&&ms>0&&ms<=120000?ms+60000:60000;
   const overrides=[request.timeoutMs,request.options?.timeoutMs].filter(value=>Number.isSafeInteger(value)&&value>0);
   const timeoutMs=Math.min(180000,Math.max(minimumTimeout,...overrides));
   const result=await rpc(s,adversarial?'adversarial':'search',{spec:request.spec,options:{goal:request.options?.goal || 'resources',limits:request.options?.limits}},{...request,timeoutMs});
   return{...result,engineBinding:bound,lines:(result.lines || []).map(line=>({...line,engineBinding:bound})),construction:audit};
  },
  async replay(line,options={}){
   requireCatalogue();const bound=binding(),s=active;construction(line.sourceSpec);await initialize(s);
   const proof=await rpc(s,'replay',{line:{...line,engineBinding:s.config.binding},options:{deck:options.deck,context:options.context}},options);return{...proof,engineBinding:bound};
  },describeAction:a=>a?.label || 'Decisión ejecutada por el motor nativo'};
 if(W.YGOEngineRouter&&supported())W.YGOEngineRouter.register(adapter);
 W.YGOUniversalBackend=Object.freeze({get ready(){return Promise.resolve(W.YGOUniversalRulesUpdater?.ready).then(()=>{requireCatalogue();return supported();});},capabilities,binding,prepareRules,prepareEmbeddedRules:(options={})=>prepareCandidate(embedded,{schema:'ygo-native-rules-embedded/v1'},options),assertPreparedRules,activateRules,discardRules,activateEmbedded,catalogueNeedsSynchronization,
  nativeBinding:()=>structuredClone(active.config.binding),sourceAssets:()=>structuredClone({manifest:active.config.manifest,scriptsGzipBase64:active.config.scriptsGzipBase64,scriptSources:active.config.scriptSources,correspondingSource:embedded.correspondingSource}),
  nativeSourceReceipt:file=>{const manifest=active.config?.manifest,source=manifest?.sources?.databases?.find(row=>row.file===file);return source?structuredClone({binding:active.config.binding,cardDataCommit:manifest.cardDataCommit,source}):null;},
  compilePolicy,evaluatePolicies,
  activeRules:()=>({sequence:active.payload?.release.sequence || 0,binding:structuredClone(active.config.binding)}),
  initialize:async()=>{await W.YGOUniversalRulesUpdater?.ready;return initialize();},
  validateScenario:async(spec,options={})=>{requireCatalogue();const s=active;construction(spec,options.detached===true);await initialize(s);return rpc(s,'scenario',{spec},options);},
  inspectHistory:async(spec,history,options={})=>{requireCatalogue();const s=active,bound=binding();construction(spec,options.detached===true);await initialize(s);return{...await rpc(s,'history',{spec,history},options),engineBinding:bound};},
  prepareOpponentTurn:async(spec,options={})=>{requireCatalogue();const s=active,bound=binding();construction(spec);await initialize(s);return{...await rpc(s,'opponent-history',{spec,options:{goal:options.goal||'resources',limits:options.limits}},options),engineBinding:bound};},
  search:(spec,options={})=>W.YGOEngineRouter.search({backend:'ocgcore',general:true,spec,options,signal:options.signal,shouldCancel:options.shouldCancel,onProgress:options.onProgress}),
  replay:(line,options={})=>W.YGOEngineRouter.replay(line,options)});
})();

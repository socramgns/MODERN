/* Engine router API v1. Providers execute their own rules and fresh replays.
 * The registered TCG engine remains an independent, lazy default provider.
 * General searches require an available general provider for the format;
 * they never fall back to the smaller registered rules domain. */
(function(root,factory){
 'use strict';
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.YGOEngineRouter=api;
})(typeof window==='object'?window:globalThis,function(W){
 'use strict';
 const VERSION='ygo-engine-router/v1',LEGACY='registered-tcg',providers=new Map();
 const arr=value=>Array.isArray(value)?value:[];
 const clone=value=>typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value));
 const stable=value=>JSON.stringify(value,(_,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
 const format=value=>String(value||'tcg').trim().toLowerCase();
 function error(code,message=code){return Object.assign(new Error(message),{code});}
 function freeze(value){if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;}
 // Bindings have a deliberately strict JSON contract. Dropped undefined,
 // non-finite numbers, functions and cycles cannot conceal a version change.
 function jsonBinding(value,seen=new Set()){
  if(value===null||typeof value==='string'||typeof value==='boolean')return value;
  if(typeof value==='number'&&Number.isFinite(value))return value;
  if(!value||typeof value!=='object'||seen.has(value)||Object.getOwnPropertySymbols(value).length)throw error('ENGINE_BINDING_INVALID');
  if(!Array.isArray(value)&&Object.prototype.toString.call(value)!=='[object Object]')throw error('ENGINE_BINDING_INVALID');
  seen.add(value);
  const output=Array.isArray(value)?Array.from(value,item=>jsonBinding(item,seen)):Object.fromEntries(Object.keys(value).sort().map(key=>[key,jsonBinding(value[key],seen)]));
  seen.delete(value);return output;
 }
 function provider(id){const value=providers.get(id);if(!value)throw error('ENGINE_BACKEND_UNKNOWN',String(id));return value;}
 function providerCapabilities(adapter){
  const value=adapter.capabilities();
  if(!value||typeof value!=='object'||Array.isArray(value))throw error('ENGINE_CAPABILITIES_INVALID',adapter.id);
  return freeze(clone({...value,available:value.available===true,general:value.general===true,formats:arr(value.formats).map(format)}));
 }
 function providerBinding(adapter){const value=adapter.binding();if(!value||typeof value!=='object'||Array.isArray(value))throw error('ENGINE_BINDING_INVALID');return freeze(jsonBinding(value));}
 function register(adapter){
  if(!adapter||typeof adapter.id!=='string'||!adapter.id||adapter.id==='auto'||['capabilities','binding','search','replay'].some(key=>typeof adapter[key]!=='function'))throw error('ENGINE_ADAPTER_INVALID');
  if(providers.has(adapter.id))throw error('ENGINE_BACKEND_ALREADY_REGISTERED',adapter.id);
  // Capture the provider methods, without freezing or mutating its state.
  const registered={id:adapter.id};
  for(const key of ['capabilities','binding','search','replay','describeAction'])if(typeof adapter[key]==='function')registered[key]=adapter[key].bind(adapter);
  providers.set(adapter.id,Object.freeze(registered));return adapter.id;
 }
 function capabilities(){return freeze({version:VERSION,defaultBackend:LEGACY,asyncReplay:true,backends:[...providers.values()].map(adapter=>({...providerCapabilities(adapter),id:adapter.id}))});}
 function binding(id){
  if(id!==undefined)return providerBinding(provider(id));
  return freeze({schema:'ygo-engine-router-binding/v1',engines:[...providers.values()].map(adapter=>({id:adapter.id,binding:providerCapabilities(adapter).available?providerBinding(adapter):null}))});
 }
 function signature(value){return stable(value===undefined?binding():typeof value==='string'?binding(value):jsonBinding(value));}
 function choose(request={}){
  const requested=request.backend||'auto',wantedFormat=format(request.spec?.context?.format),general=request.general===true;
  let adapter;
  if(requested==='auto'&&general){
   adapter=[...providers.values()].find(value=>{const caps=providerCapabilities(value);return caps.available&&caps.general&&caps.formats.includes(wantedFormat);});
   if(!adapter)throw error('GENERAL_ENGINE_UNAVAILABLE',wantedFormat);
  }else adapter=provider(requested==='auto'?LEGACY:requested);
  const caps=providerCapabilities(adapter);
  if(!caps.available)throw error('ENGINE_PROVIDER_UNAVAILABLE',adapter.id);
  if(general&&!caps.general)throw error('GENERAL_ENGINE_REQUIRED',adapter.id);
  if(!caps.formats.includes(wantedFormat))throw error('ENGINE_FORMAT_UNSUPPORTED',wantedFormat);
  return{adapter,id:adapter.id,capabilities:caps,binding:providerBinding(adapter)};
 }
 function select(request={}){const chosen=choose(request);return freeze({id:chosen.id,capabilities:chosen.capabilities,binding:chosen.binding});}
 function deckKey(deck){return stable(Object.fromEntries(['main','extra','side'].map(zone=>[zone,arr(deck?.[zone]).map(row=>[Number(row.id??row.cardId),Number(row.qty??1)]).sort((a,b)=>a[0]-b[0])])));}
 function worldContext(spec){
  const profile=W.BANLIST_PROFILES?.[format(spec?.context?.format)];
  return stable({publishing:W.YGOUpdates?.isPublishing===true,publishingRules:W.YGOUniversalRulesUpdater?.isPublishing===true,modelBuild:W.YGO_BUILD_MANIFEST?.buildId??null,catalogue:W.YGO_CATALOG_MANIFEST?.cardsSha256??null,baseCatalogue:W.YGO_BUILD_MANIFEST?.catalogSha256??null,contextVersion:W.YGOUIState?.contextVersion??null,activeFormat:W.YGOAlpha973?.activeFormatKey?.()??W.__YGO_ACTIVE_BAN_KEY??null,banlist:profile?{date:profile.date??null,data:profile.data??[]}:null,deck:W.deckState?deckKey(W.deckState):null});
 }
 function capture(chosen,request,extraCurrent){
  const specKey=stable(request.spec),worldKey=worldContext(request.spec),bindingKey=signature(chosen.binding),capabilityKey=stable(chosen.capabilities);
  const check=()=>{
   if(request.signal?.aborted||request.options?.signal?.aborted||request.shouldCancel?.()||request.options?.shouldCancel?.())throw error('CANCELLED');
   if(W.YGOUpdates?.isPublishing===true||W.YGOUniversalRulesUpdater?.isPublishing===true||worldContext(request.spec)!==worldKey)throw error('ENGINE_CONTEXT_CHANGED');
   if(stable(request.spec)!==specKey)throw error('ENGINE_INPUT_CHANGED');
   if(signature(providerBinding(chosen.adapter))!==bindingKey||stable(providerCapabilities(chosen.adapter))!==capabilityKey)throw error('ENGINE_BINDING_CHANGED');
   if(extraCurrent&&!extraCurrent())throw error('ENGINE_INPUT_CHANGED');
  };
  check();return check;
 }
 function failure(status,issues=[],extra={}){return{...extra,pass:false,status,issues:arr(issues),lines:[],candidates:[],candidateCount:0};}
 function rejected(cause,extra){return failure(cause?.code||'ENGINE_ROUTER_FAILED',[String(cause?.message||cause)],extra);}
 function consistent(source,chosen,context){
  if(!source||typeof source!=='object'||Array.isArray(source))throw error('ENGINE_LINE_INVALID');
  if(!source.context||typeof source.context!=='object'||Array.isArray(source.context))throw error('ENGINE_LINE_CONTEXT_MISMATCH');
  if(source.backend!==undefined&&source.backend!==chosen.id)throw error('ENGINE_LINE_BACKEND_MISMATCH');
  if(source.engineBinding!==undefined&&signature(source.engineBinding)!==signature(chosen.binding))throw error('ENGINE_LINE_BINDING_MISMATCH');
  for(const [key,value]of Object.entries(context||{}))if(value!==undefined&&(key==='format'?typeof source.context.format!=='string'||format(source.context.format)!==format(value):stable(source.context[key])!==stable(value)))throw error('ENGINE_LINE_CONTEXT_MISMATCH',key);
 }
 function annotate(source,chosen){const line=clone(source);line.backend=chosen.id;line.engineBinding=chosen.binding;return line;}
 function checkedProof(proof,chosen){
  if(proof?.pass!==true)throw error('FINAL_REPLAY_REJECTED',proof?.status||'Provider rejected fresh replay.');
  if(proof.backend!==undefined&&proof.backend!==chosen.id)throw error('ENGINE_REPLAY_BACKEND_MISMATCH');
  if(proof.engineBinding!==undefined&&signature(proof.engineBinding)!==signature(chosen.binding))throw error('ENGINE_REPLAY_BINDING_MISMATCH');
  return{...clone(proof),backend:chosen.id,engineBinding:chosen.binding};
 }
 async function search(request={}){
  let chosen;
  try{
   if(!request.spec?.deck)throw error('ENGINE_SPEC_REQUIRED');
   chosen=choose(request);const check=capture(chosen,request),spec=freeze(clone(request.spec));
   const input={...request,backend:chosen.id,spec,options:{...request.options}};
   const result=await chosen.adapter.search(input);check();
   if(result?.pass!==true){const diagnostics={};for(const key of ['coverage','stats','scope','tree'])if(result?.[key]!==undefined)diagnostics[key]=jsonBinding(result[key]);return failure(result?.status||'ENGINE_SEARCH_REJECTED',result?.issues,{backend:chosen.id,engineBinding:chosen.binding,...diagnostics});}
   if(!Array.isArray(result.lines))throw error('ENGINE_SEARCH_RESULT_INVALID');
   if(result.backend!==undefined&&result.backend!==chosen.id)throw error('ENGINE_LINE_BACKEND_MISMATCH');
   if(result.engineBinding!==undefined&&signature(result.engineBinding)!==signature(chosen.binding))throw error('ENGINE_LINE_BINDING_MISMATCH');
   const verified=[];
   for(const source of result.lines){
    check();consistent(source,chosen,spec.context);const line=annotate(source,chosen);
    const proof=await chosen.adapter.replay(line,{deck:spec.deck,context:spec.context,engineBinding:chosen.binding,signal:request.signal||request.options?.signal,shouldCancel:request.shouldCancel||request.options?.shouldCancel});
    check();line.replay=checkedProof(proof,chosen);verified.push(line);
   }
   check();const lines=verified.slice(0,5);
   return{...clone(result),pass:true,backend:chosen.id,engineBinding:chosen.binding,lines,candidates:lines,candidateCount:lines.length};
  }catch(cause){return rejected(cause,chosen?{backend:chosen.id,engineBinding:chosen.binding}:{});}
 }
 async function replay(line,options={}){
  let chosen;
  try{
   if(!line||typeof line.backend!=='string')throw error('ENGINE_LINE_BACKEND_REQUIRED');
   if(options.backend!==undefined&&options.backend!==line.backend)throw error('ENGINE_LINE_BACKEND_MISMATCH');
   const spec={deck:options.deck||line.before?.provenance?.deck,context:line.context};
   chosen=choose({backend:line.backend,spec});
   if(line.engineBinding===undefined||signature(line.engineBinding)!==signature(chosen.binding))throw error('ENGINE_LINE_BINDING_MISMATCH');
   consistent(line,chosen,options.context);const originalKey=stable(line),request={spec,signal:options.signal,shouldCancel:options.shouldCancel};
   const check=capture(chosen,request,()=>stable(line)===originalKey);
   const proof=await chosen.adapter.replay(annotate(line,chosen),{...options,deck:spec.deck,engineBinding:chosen.binding});
   check();return checkedProof(proof,chosen);
  }catch(cause){return rejected(cause,chosen?{backend:chosen.id,engineBinding:chosen.binding}:{});}
 }
 function describeAction(action,line){
  const id=typeof line==='string'?line:line?.backend||action?.backend||LEGACY,adapter=providers.get(id);
  if(adapter?.describeAction){try{const label=adapter.describeAction(clone(action),line);if(typeof label==='string'&&label.trim())return label;}catch(_){} }
  const labels={NORMAL_SUMMON:'Invocación Normal',SET_MONSTER:'Colocar monstruo',SET_SPELL_TRAP:'Colocar Mágica o Trampa',DUEL_ADVANCE_PHASE:'Avanzar fase',DECLINE_OPTIONAL_TRIGGER:'Declinar efecto opcional'};
  return labels[action?.type]||'Acción del motor'+(typeof action?.type==='string'?' · '+action.type:'');
 }
 function legacyEngine(){const engine=W.YGOComboEngine;if(!engine||['createState','search','replay'].some(key=>typeof engine[key]!=='function'))throw error('ENGINE_PROVIDER_UNAVAILABLE',LEGACY);return engine;}
 register({id:LEGACY,
  capabilities(){const engine=W.YGOComboEngine;return{available:!!engine&&['createState','search','replay'].every(key=>typeof engine[key]==='function'),formats:['tcg'],general:false,version:engine?.version??null};},
  binding(){return{engineVersion:W.YGOComboEngine?.version??null,modelBuild:W.YGO_BUILD_MANIFEST?.buildId??null,catalogue:W.YGO_CATALOG_MANIFEST?.cardsSha256??W.YGO_BUILD_MANIFEST?.catalogSha256??null,baseCatalogue:W.YGO_BUILD_MANIFEST?.catalogSha256??null,banlistVersion:W.BANLIST_PROFILES?.tcg?.date??null,banlistIdentity:stable(W.BANLIST_PROFILES?.tcg?.data||[]),formatContextVersion:W.YGOUIState?.contextVersion??0};},
  search(request){const engine=legacyEngine(),initial=engine.createState(request.spec);return engine.search(initial,{...request.options,signal:request.signal||request.options?.signal,shouldCancel:request.shouldCancel||request.options?.shouldCancel,onProgress:request.onProgress||request.options?.onProgress});},
  replay(line,options){return legacyEngine().replay(line,options);}
 });
 return Object.freeze({version:VERSION,register,capabilities,binding,signature,select,search,replay,describeAction});
});

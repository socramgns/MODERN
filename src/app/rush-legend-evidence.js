/* Exact-ID Legend metadata from a pinned Rush technical source. Hashes bind
 * content, never official availability, date of effect or historical rules. */
(()=>{'use strict';
const W=typeof window==='object'?window:globalThis;
const VERSION='ygo-rush-legend-evidence/v1',ROLE='SECONDARY_TECHNICAL_RULE_AND_METADATA_SNAPSHOT';
const NATIVE_KEYS=['coreHash','sdkHash','scriptsCommit','scriptsManifestHash','cardDataHash','protocolVersion'];
const HASH=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const PIN={rush:'3aa1263985e5f3cee74e3439977eb330b65e55a9ab1c4746a163d85cb772ecc9',rows:'7703b41e1ab7cd454ffb29b4d81024e94d893b11f7c078e152c22c72a94779a2',commit:'ae5dedb957c2c48ab86554fee08a0fca73d8b1cf'};
const DOCUMENTS={
 'data-manager.h':['edo9300/edopro','e34c0b9566c7d2ce0c28ca59bb434bf99458746b','gframe/data_manager.h','72faca060ca701729afa5d3bccf71f65fbdf1fc8538016f259b351c9dd20cdb1',7632],
 'deck-manager.cpp':['edo9300/edopro','e34c0b9566c7d2ce0c28ca59bb434bf99458746b','gframe/deck_manager.cpp','80034e77b93ece12eeb59ae638abe39108e367c3162206c0fe81f2b64e0a308c',20293],
 'proc_rush.lua':['ProjectIgnis/CardScripts','915c6ff63518a04e18d16ee45962d75a8c8be264','proc_rush.lua','d2117b8745f9154f93bc45f59b620982081d428eaa5e430bc90f945fcf4a5e64',18369]
};
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x||{},k),clone=x=>structuredClone(x);
const flags=()=>({officialAvailabilityVerified:false,officialRuleCertified:false,historicalApplicabilityVerified:false,competitiveCertified:false,criteriaClosed:[]});
let asset=null,rows=new Map(),phase='OPENING',lastError=null,binding=null,verifiedSources=[],job=null,metadataMode='PINNED_BUILD';
function fail(code){throw Error(code);}
function plain(value,depth=0){
 if(depth>24)fail('LEGEND_ASSET_DEPTH_EXCEEDED');
 if(value===null||typeof value==='string'||typeof value==='boolean')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))fail('LEGEND_ASSET_NUMBER_INVALID');return value;}
 if(!value||typeof value!=='object')fail('LEGEND_ASSET_JSON_REQUIRED');
 const keys=Reflect.ownKeys(value);if(keys.some(k=>typeof k!=='string'))fail('LEGEND_ASSET_SYMBOL_KEY');
 if(Array.isArray(value)){
  if(value.length>10000||keys.length!==value.length+1)fail('LEGEND_ASSET_ARRAY_INVALID');
  const out=[];for(let n=0;n<value.length;n++){const d=Object.getOwnPropertyDescriptor(value,String(n));if(!d||!('value'in d))fail('LEGEND_ASSET_EXECUTABLE_PROPERTY');out.push(plain(d.value,depth+1));}return out;
 }
 const proto=Object.getPrototypeOf(value);if(proto!==null&&(Object.prototype.toString.call(value)!=='[object Object]'||Object.getPrototypeOf(proto)!==null))fail('LEGEND_ASSET_OBJECT_INVALID');
 const out={};for(const key of keys){if(['__proto__','prototype','constructor'].includes(key))fail('LEGEND_ASSET_RESERVED_KEY');const d=Object.getOwnPropertyDescriptor(value,key);if(!d||!('value'in d))fail('LEGEND_ASSET_EXECUTABLE_PROPERTY');out[key]=plain(d.value,depth+1);}return out;
}
const canonical=x=>JSON.stringify(x);
async function sha(value){if(!W.crypto?.subtle||typeof TextEncoder!=='function')fail('LEGEND_SHA256_UNAVAILABLE');const bytes=new TextEncoder().encode(typeof value==='string'?value:canonical(value));return Array.from(new Uint8Array(await W.crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');}
function date(input){const text=String(input||''),match=text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/),iso=match?`${match[3]}-${match[2]}-${match[1]}`:text;if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return null;const n=Date.parse(iso+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===iso?iso:null;}
const formatOf=value=>String(value||'rush').replace(/[\s_-]/g,'').toLowerCase();
function nativeBinding(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==NATIVE_KEYS.length||NATIVE_KEYS.some(key=>!own(value,key)||typeof value[key]!=='string'))fail('LEGEND_NATIVE_BINDING_INVALID');
 if(NATIVE_KEYS.some(key=>key==='protocolVersion'?value[key]!=='ocgcore-wasm/0.1.7-api11.0-local-patched':key==='scriptsCommit'?!COMMIT.test(value[key]):!HASH.test(value[key])))fail('LEGEND_NATIVE_BINDING_INVALID');
 return Object.fromEntries(NATIVE_KEYS.map(key=>[key,value[key]]));
}
function matchesPackageSource(native,record){
 if(!record||record.cardDataCommit!==native.sourceCommit||canonical(nativeBinding(record.binding))!==canonical(native.binding)||!record.source||Object.entries(native.source).some(([key,value])=>record.source[key]!==value))fail('LEGEND_NATIVE_PACKAGE_SOURCE_CONFLICT');
 return true;
}
function nativeContext(){
 const m=W.YGO_CATALOG_MANIFEST||{},C=W.YGODataCatalog,B=W.YGOUniversalBackend;
 let runtime=null,required=!!m.nativeRulesBinding;
 try{
  runtime=typeof C?.runtimeNativeBinding==='function'?C.runtimeNativeBinding():null;
  required=required||!!runtime||typeof B?.nativeBinding==='function'&&B?.capabilities?.().available!==false;
  if(!required)return{required:false,pass:false};
  if(typeof B?.nativeBinding!=='function'||typeof C?.runtimeNativeBinding!=='function'||!runtime)fail('LEGEND_NATIVE_CONTEXT_UNSYNCHRONIZED');
  const active=nativeBinding(B.nativeBinding()),catalogue=nativeBinding(m.nativeRulesBinding),retained=nativeBinding(runtime),cm=C.manifest;
  if(canonical(active)!==canonical(catalogue)||canonical(active)!==canonical(retained)||B.catalogueNeedsSynchronization?.()===true)fail('LEGEND_NATIVE_CONTEXT_UNSYNCHRONIZED');
  if(!cm||cm.cardsSha256!==m.cardsSha256||cm.sourceCommit!==m.sourceCommit||canonical(nativeBinding(cm.nativeRulesBinding))!==canonical(active))fail('LEGEND_NATIVE_CATALOGUE_MANIFEST_CONFLICT');
  if(!HASH.test(m.cardsSha256||'')||!COMMIT.test(m.sourceCommit||'')||m.hashEncoding!=='JSON.stringify/UTF-8')fail('LEGEND_NATIVE_CATALOGUE_MANIFEST_INVALID');
  const source=(m.sources||[]).find(row=>row.file==='cards-rush.cdb'),catalogueSource=(cm.sources||[]).find(row=>row.file==='cards-rush.cdb');
  if(!source||source.commit!==m.sourceCommit||!HASH.test(source.sha256||'')||!Number.isSafeInteger(source.bytes)||source.bytes<1||source.bytes>32*1024*1024||!Number.isSafeInteger(source.records)||source.records<1||source.url!==`https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/${m.sourceCommit}/cards-rush.cdb`)fail('LEGEND_NATIVE_RUSH_SOURCE_INVALID');
  const receipt={file:source.file,commit:source.commit,sha256:source.sha256,bytes:source.bytes,records:source.records,url:source.url};
  if(!catalogueSource||Object.entries(receipt).some(([key,value])=>catalogueSource[key]!==value))fail('LEGEND_NATIVE_RUSH_SOURCE_CONFLICT');
  const result={required:true,pass:true,binding:active,source:receipt,catalogueSha256:m.cardsSha256,sourceCommit:m.sourceCommit,signature:canonical([m.cardsSha256,m.sourceCommit,active,receipt]),activePackageSourceChecked:false};
  if(typeof B.nativeSourceReceipt==='function'){matchesPackageSource(result,B.nativeSourceReceipt('cards-rush.cdb'));result.activePackageSourceChecked=true;}
  return result;
 }catch(error){return{required:true,pass:false,status:String(error.message||error)};}
}
function contextStatus(context={}){
 if(!context||typeof context!=='object'||Array.isArray(context))return{usable:false,status:'LEGEND_CONTEXT_INVALID',...flags()};
 if(!['rush','rushduel'].includes(formatOf(context.format)))return{usable:false,status:'LEGEND_TECHNICAL_SOURCE_NOT_APPLICABLE_TO_FORMAT',...flags()};
 for(const key of ['historicalDate','date'])if(own(context,key))return{usable:false,status:date(context[key])?'HISTORICAL_LEGEND_RULES_REQUIRED':'FORMAT_CONTEXT_DATE_INVALID',field:key,...flags()};
 const today=new Date().toISOString().slice(0,10);
 if(own(context,'asOfDate')&&(!date(context.asOfDate)||date(context.asOfDate)!==today))return{usable:false,status:date(context.asOfDate)?'DATED_LEGEND_RULES_UNVERIFIED':'FORMAT_CONTEXT_DATE_INVALID',field:'asOfDate',...flags()};
 if(asset&&today<asset.reviewedAt)return{usable:false,status:'LEGEND_REVIEW_AFTER_CONTEXT_DATE',...flags()};
 return{usable:true,status:'CURRENT_DECLARED_TECHNICAL_RULE_SNAPSHOT',limits:{monster:1,spell:1,trap:1},effectiveDate:null,effectiveDateVerified:false,...flags()};
}
function current(){
 const m=W.YGO_CATALOG_MANIFEST||{};
 if(phase!=='READY')return false;
 if(!binding||m.cardsSha256!==binding.catalogueSha256)return false;
 if(metadataMode==='ACTIVE_NATIVE_PACKAGE'){const native=nativeContext();return native.pass===true&&native.signature===binding.nativeSignature;}
 if(nativeContext().required)return false;
 const source=(m.sources||[]).find(s=>s.file==='cards-rush.cdb');return source?.sha256===PIN.rush&&source?.bytes===1490944;
}
function status(){const valid=current(),native=metadataMode==='ACTIVE_NATIVE_PACKAGE';return{schema:'ygo-rush-legend-status/v1',status:valid?'VERIFIED_TECHNICAL_SNAPSHOT':phase==='READY'?'STALE_LEGEND_CATALOGUE_CONTEXT':phase,pass:valid,authority:ROLE,metadataMode,reviewedAt:asset?.reviewedAt||null,rowsReviewed:rows.size,legendCardsReviewed:native?[...rows.values()].filter(row=>row[2]&1024).length:asset?.legendIds?.length||0,sourceDocumentsHashesVerified:verifiedSources.length===3,catalogueSourceBytesRecheckedInBrowser:false,catalogueSourceBytesCheckedAtBuild:!native,activeNativePackageBindingChecked:native&&valid,catalogueRowsHashVerified:native&&valid,sourceReceipts:clone(verifiedSources),nativeRushSourceReceipt:native?clone(binding?.source||null):null,binding:clone(binding),lastError,...flags()};}
function forCard(input,context={}){
 const id=typeof input==='number'?input:input?.id??input?.cardId;
 const out={schema:'ygo-card-rush-legend-evidence/v1',id:Number.isSafeInteger(id)?id:null,legend:null,usable:false,authority:ROLE,scope:'CURRENT_BUILD_TECHNICAL_RUSH_FLAGS_AND_DECLARED_CONSTRUCTION_ONLY',...flags()};
 const rule=contextStatus(context);if(!rule.usable)return{...out,status:rule.status,ruleContext:rule};
 if(!current())return{...out,status:status().status};
 if(!Number.isSafeInteger(id)||id<1)return{...out,status:'LEGEND_EXACT_NUMERIC_PASSCODE_REQUIRED'};
 const row=rows.get(id);if(!row)return{...out,status:'LEGEND_CARD_OUTSIDE_REVIEWED_RUSH_SOURCE'};
 const retained=W.YGODataCatalog?.rulesCard?.(id)||W.YGODataCatalog?.lookup?.(id);
 if(!retained||retained.technicalSourceMatched!==true)return{...out,status:'LEGEND_CURRENT_TECHNICAL_SOURCE_REQUIRED'};
 if(retained.id!==id||retained.typeBits!==row[1]||retained.ot!==row[2]||retained.source!==row[3]||metadataMode==='ACTIVE_NATIVE_PACKAGE'&&retained.metadataSourceCommit!==binding.sourceCommit)return{...out,status:'LEGEND_CURRENT_CARD_SOURCE_CONFLICT'};
 if(input&&typeof input==='object'&&['typeBits','ot','source'].some((key,n)=>own(input,key)&&input[key]!==row[n+1]))return{...out,status:'LEGEND_SUPPLIED_CARD_SOURCE_CONFLICT'};
 const legend=!!(row[2]&1024),bits=row[1],category=bits&1?'monster':bits&2?'spell':bits&4?'trap':null;
 if(!category)return{...out,status:'LEGEND_SOURCE_CARD_TYPE_INVALID'};
 return{...out,usable:true,status:'VERIFIED_SECONDARY_TECHNICAL_LEGEND_FLAG',legend,category,metadataMode,source:clone(metadataMode==='ACTIVE_NATIVE_PACKAGE'?binding.source:asset.rushSource),...(metadataMode==='ACTIVE_NATIVE_PACKAGE'?{nativeRulesBinding:clone(binding.nativeRulesBinding)}:{}),scopeBits:{rush:512,legend:1024},ruleContext:rule};
}
async function validateAsset(input){
 const value=plain(input);if(!value||JSON.stringify(value).length>1024*1024||value.schema!==VERSION||value.authority!==ROLE||value.catalogueRushRowsSha256!==PIN.rows||value.supportedFormat!=='rush'||value.reviewedAt!=='2026-12-02'||value.effectiveDate!==null||value.effectiveDateVerified!==false||value.officialAvailabilityVerified!==false||value.officialRuleCertified!==false||value.historicalApplicabilityVerified!==false||value.competitiveCertified!==false||!Array.isArray(value.criteriaClosed)||value.criteriaClosed.length)fail('LEGEND_ASSET_AUTHORITY_INVALID');
 if(canonical(value.scopeBits)!==canonical({rush:512,legend:1024})||canonical(value.limits)!==canonical({monster:1,spell:1,trap:1}))fail('LEGEND_RULE_CONTRACT_INVALID');
 const source=value.rushSource;if(source?.file!=='cards-rush.cdb'||source.commit!==PIN.commit||source.sha256!==PIN.rush||source.bytes!==1490944||source.records!==3586||source.url!==`https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/${PIN.commit}/cards-rush.cdb`)fail('LEGEND_CDB_RECEIPT_INVALID');
 if(!Array.isArray(value.sources)||value.sources.length!==3)fail('LEGEND_SOURCE_SET_INVALID');
 const seen=new Set(),checked=[];for(const source of value.sources){const pin=DOCUMENTS[source?.sourceId];if(!pin||seen.has(source.sourceId))fail('LEGEND_SOURCE_SET_INVALID');seen.add(source.sourceId);const [repo,commit,path,hash,bytes]=pin;
  if(source.repository!==repo||source.commit!==commit||source.path!==path||source.sha256!==hash||source.bytes!==bytes||source.url!==`https://raw.githubusercontent.com/${repo}/${commit}/${path}`||typeof source.rawText!=='string'||new TextEncoder().encode(source.rawText).length!==bytes||await sha(source.rawText)!==hash)fail('LEGEND_SOURCE_BYTES_MISMATCH');
  checked.push({sourceId:source.sourceId,url:source.url,commit:source.commit,sha256:hash,bytes,hashVerified:true});
 }
 if(!Array.isArray(value.rows)||value.rows.length!==1200||await sha(value.rows)!==PIN.rows||value.rows.some((r,i)=>!Array.isArray(r)||r.length!==4||!r.slice(0,3).every(Number.isSafeInteger)||r[0]<1||r[1]<1||!(r[2]&512)||r[3]!=='cards-rush.cdb'||i&&value.rows[i-1][0]>=r[0]))fail('LEGEND_SOURCE_ROWS_INVALID');
 const lua=value.sources.find(s=>s.sourceId==='proc_rush.lua').rawText,match=lua.match(/local LEGEND_LIST=\{([^}]+)\}/),reference=match?.[1].replace(/\s/g,'').split(',').filter(Boolean).map(Number);
 if(!reference||reference.length!==137||new Set(reference).size!==137||!reference.every(id=>Number.isSafeInteger(id)&&id>0)||canonical(reference)!==canonical(value.referenceLegendIds))fail('LEGEND_LUA_REFERENCE_INVALID');
 const legends=value.rows.filter(r=>r[2]&1024).map(r=>r[0]);if(legends.length!==43||canonical(legends)!==canonical(value.legendIds)||legends.some(id=>!reference.includes(id)))fail('LEGEND_FLAG_REFERENCE_CONFLICT');
 return{asset:value,sources:checked};
}
async function validateCatalogue(){
 if(!asset)return false;
 phase='CHECKING_CATALOGUE';const m=clone(W.YGO_CATALOG_MANIFEST||{}),source=(m.sources||[]).find(s=>s.file==='cards-rush.cdb');
 try{
  const native=nativeContext();
  if(native.required){
   if(!native.pass)fail(native.status||'LEGEND_NATIVE_CONTEXT_UNSYNCHRONIZED');
   if(!native.activePackageSourceChecked){
    const active=W.YGOUniversalBackend?.sourceAssets?.()?.manifest;if(!active)fail('LEGEND_NATIVE_PACKAGE_SOURCE_REQUIRED');
    if(active.cardDataHash!==native.binding.cardDataHash)fail('LEGEND_NATIVE_PACKAGE_SOURCE_CONFLICT');
    matchesPackageSource(native,{binding:native.binding,cardDataCommit:active.cardDataCommit,source:active.sources?.databases?.find(row=>row.file==='cards-rush.cdb')});
   }
   const raw=W.YGODataCatalog?.rawRows?.();if(!Array.isArray(raw)||raw.length<1||raw.length>100000)fail('LEGEND_CURRENT_SOURCE_ROWS_UNAVAILABLE');
   if(await sha(raw)!==native.catalogueSha256)fail('LEGEND_NATIVE_CATALOGUE_HASH_MISMATCH');
   const next=new Map();
   for(const row of raw){
    if(!Array.isArray(row)||row[6]!=='cards-rush.cdb')continue;
    const retained=W.YGODataCatalog?.rulesCard?.(row[0]);
    if(retained?.technicalSourceMatched!==true)continue;
    if(!Number.isSafeInteger(row[0])||row[0]<1||!Number.isSafeInteger(row[3])||row[3]<1||!Number.isSafeInteger(row[12])||!(row[12]&512)||next.has(row[0])||retained.id!==row[0]||retained.typeBits!==row[3]||retained.ot!==row[12]||retained.source!==row[6]||retained.metadataSourceCommit!==native.sourceCommit)fail('LEGEND_NATIVE_RUSH_ROW_CONFLICT');
    next.set(row[0],[row[0],row[3],row[12],row[6]]);
   }
   if(!next.size||next.size>native.source.records)fail('LEGEND_NATIVE_RUSH_ROW_COUNT_INVALID');
   const rushRowsSha256=await sha([...next.values()].sort((a,b)=>a[0]-b[0]));
   const after=nativeContext();if(!after.pass||after.signature!==native.signature)fail('LEGEND_CATALOGUE_CHANGED_DURING_REVIEW');
   rows=next;metadataMode='ACTIVE_NATIVE_PACKAGE';binding={catalogueSha256:native.catalogueSha256,sourceSha256:native.source.sha256,sourceCommit:native.sourceCommit,nativeRulesBinding:clone(native.binding),nativeSignature:native.signature,source:clone(native.source),rushRowsSha256};phase='READY';lastError=null;return true;
  }
  if(!source||source.sha256!==PIN.rush||source.bytes!==1490944)fail('LEGEND_CURRENT_SOURCE_REVIEW_REQUIRED');
  const raw=W.YGODataCatalog?.rawRows?.();if(!Array.isArray(raw))fail('LEGEND_CURRENT_SOURCE_ROWS_UNAVAILABLE');
  const currentRows=raw.filter(row=>row[6]==='cards-rush.cdb').map(row=>[row[0],row[3],row[12],row[6]]).sort((a,b)=>a[0]-b[0]);
  if(await sha(currentRows)!==PIN.rows)fail('LEGEND_CURRENT_SOURCE_ROWS_CHANGED');
  if((W.YGO_CATALOG_MANIFEST||{}).cardsSha256!==m.cardsSha256)fail('LEGEND_CATALOGUE_CHANGED_DURING_REVIEW');
  rows=new Map(asset.rows.map(row=>[row[0],clone(row)]));metadataMode='PINNED_BUILD';binding={catalogueSha256:m.cardsSha256,sourceSha256:PIN.rush,rushRowsSha256:PIN.rows};phase='READY';lastError=null;return true;
 }catch(error){phase='STALE_LEGEND_CATALOGUE_CONTEXT';lastError=String(error.message||error);return false;}
}
function report(){return{...status(),legendIds:current()?(metadataMode==='ACTIVE_NATIVE_PACKAGE'?[...rows.values()].filter(row=>row[2]&1024).map(row=>row[0]).sort((a,b)=>a-b):clone(asset.legendIds)):[],limits:{monster:1,spell:1,trap:1},scopeBits:{rush:512,legend:1024},effectiveDate:null,effectiveDateVerified:false,limitations:['Technical source flags are not official availability or release certification.','The pinned construction code has no authenticated effective date; dated or historical contexts remain pending.','Native catalogue rows are checked against the current package binding; CDB source bytes are not independently fetched by this helper.','Duel Links Rush, Skills and event exceptions need their own evidence.']};}
async function refresh(){if(job)return job;job=validateCatalogue();try{const result=await job;try{W.YGOUIState?.sync?.();if(typeof W.dispatchEvent==='function'&&typeof W.CustomEvent==='function')W.dispatchEvent(new W.CustomEvent('ygo-rush-legend-evidence-updated',{detail:{status:status()}}));}catch(_){}return result;}finally{job=null;}}
const ready=(async()=>{try{const checked=await validateAsset(W.YGO_RUSH_LEGEND_EVIDENCE);asset=checked.asset;verifiedSources=checked.sources;await W.YGODataCatalog?.ready;return await refresh();}catch(error){phase='UNAVAILABLE';lastError=String(error.message||error);return false;}})();
W.addEventListener?.('ygo-catalog-updated',()=>{if(asset){phase='CHECKING_CATALOGUE';const prior=job;Promise.resolve(prior).catch(()=>{}).then(()=>refresh());}});
W.addEventListener?.('ygo-universal-binding-updated',()=>{if(asset){phase='CHECKING_CATALOGUE';const prior=job;Promise.resolve(prior).catch(()=>{}).then(()=>refresh());}});
W.YGORushLegendEvidence=Object.freeze({version:VERSION,ready,status,forCard,contextStatus,report,refresh});
})();

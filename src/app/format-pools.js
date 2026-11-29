/* Local, dated, exact-ID pool declarations. Hashes prove content integrity,
 * never official publication, availability, freshness or competitive legality. */
(()=>{'use strict';
const W=typeof window==='object'?window:globalThis,MAX_BYTES=4*1024*1024,SCHEMA='ygo-format-pool/v1',AUTHORITY='USER_DECLARED_DATED_POOL';
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k),clone=x=>structuredClone(x),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const pools=new Map(),revisions=new Map(),previousValid=new Map(),verified=new Map(),durableAnchors=new Map(),contextAnchors=new Map(),tokens=new Map(),jobs=new Map();
let issues=[],phase='OPENING',lastError=null,restoreJob=null;
const flags={officiallyCertified:false,officialAvailabilityVerified:false,currentListProven:false,competitiveCertified:false};
const structuralContext={asOfDate:'9999-12-31',historicalDate:'9999-12-31'};
const fail=(status,error,extra={})=>({pass:false,status,error:String(error?.message||error||status),previousPreserved:true,...flags,...extra});
const problem=(code,detail)=>Object.assign(new Error(code+(detail?': '+detail:'')),{code});
const certification=/^(?:official.*(?:certified|verified)|officiallyCertified|currentListProven|currentPoolProven|competitiveCertified|certified|certification)$/i;
function jsonData(value,depth=0){
 if(depth>30)throw problem('POOL_JSON_DEPTH_EXCEEDED');
 if(value===null||typeof value==='string'||typeof value==='boolean')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))throw problem('POOL_JSON_NONFINITE_NUMBER');return value;}
 if(!value||typeof value!=='object')throw problem('POOL_JSON_DATA_REQUIRED');
 const keys=Reflect.ownKeys(value);if(keys.some(k=>typeof k!=='string'))throw problem('POOL_JSON_SYMBOL_KEY');
 if(Array.isArray(value)){
  if(value.length>100000||keys.length!==value.length+1)throw problem('POOL_JSON_ARRAY_INVALID');
  const out=[];for(let n=0;n<value.length;n++){const p=Object.getOwnPropertyDescriptor(value,String(n));if(!p||!('value'in p))throw problem('POOL_JSON_EXECUTABLE_PROPERTY');out.push(jsonData(p.value,depth+1));}return out;
 }
 const proto=Object.getPrototypeOf(value);if(proto!==null&&(Object.prototype.toString.call(value)!=='[object Object]'||Object.getPrototypeOf(proto)!==null))throw problem('POOL_JSON_OBJECT_REQUIRED');
 const out={};for(const key of keys){if(['__proto__','prototype','constructor'].includes(key))throw problem('POOL_JSON_RESERVED_KEY');const p=Object.getOwnPropertyDescriptor(value,key);if(!p||!('value'in p))throw problem('POOL_JSON_EXECUTABLE_PROPERTY');if(certification.test(key)&&p.value!==false)throw problem('POOL_CERTIFICATION_NOT_ALLOWED');out[key]=jsonData(p.value,depth+1);}return out;
}
function encoded(value){if(typeof TextEncoder!=='function')throw problem('POOL_SHA256_UNAVAILABLE');return new TextEncoder().encode(value);}
function read(input){
 let parsed=input,raw=null;if(typeof input==='string'){raw=encoded(input);if(raw.length>MAX_BYTES)throw problem('POOL_JSON_TOO_LARGE');parsed=JSON.parse(input);}
 const value=jsonData(parsed);if(!value||Array.isArray(value)||typeof value!=='object')throw problem('POOL_OBJECT_REQUIRED');
 if(raw===null&&encoded(JSON.stringify(value)).length>MAX_BYTES)throw problem('POOL_JSON_TOO_LARGE');return{value,raw};
}
async function digest(bytes){const subtle=W.crypto?.subtle;if(!subtle)throw problem('POOL_SHA256_UNAVAILABLE');return Array.from(new Uint8Array(await subtle.digest('SHA-256',typeof bytes==='string'?encoded(bytes):bytes)),n=>n.toString(16).padStart(2,'0')).join('');}
function formatKey(value){const key=W.YGOFormats?.keyOf(value);if(!key)throw problem('POOL_UNKNOWN_FORMAT');return key;}
function base(input,format,context={}){
 const F=W.YGOFormats;if(!F)throw problem('POOL_FORMAT_ENGINE_UNAVAILABLE');
 if(!input||typeof input!=='object'||Array.isArray(input))throw problem('POOL_OBJECT_REQUIRED');
const allowed=['format','version','effectiveDate','date','source','complete','ids','contentSha256','rawByteSha256','authority','currentPoolProven',...Object.keys(flags)];
 for(const key of Object.keys(input))if(!allowed.includes(key))throw problem('POOL_FIELD_UNSUPPORTED',key);
 if(input.authority!==undefined&&input.authority!==AUTHORITY)throw problem('POOL_AUTHORITY_INVALID');
 const key=formatKey(format||input.format);if(typeof input.version!=='string'||typeof input.source!=='string')throw problem('POOL_VERSION_AND_SOURCE_STRINGS_REQUIRED');
 if(input.date!==undefined&&input.effectiveDate!==undefined&&F.normalizeDate(input.date)!==F.normalizeDate(input.effectiveDate))throw problem('POOL_DATE_MISMATCH');
 if(input.contentSha256!==undefined&&!hex(input.contentSha256))throw problem('POOL_CONTENT_SHA256_INVALID');
 if(input.rawByteSha256!==undefined&&input.rawByteSha256!==null&&!hex(input.rawByteSha256))throw problem('POOL_RAW_SHA256_INVALID');
 const checked=F.normalizePoolSnapshot({format:input.format,version:input.version,effectiveDate:input.effectiveDate||input.date,source:input.source,complete:input.complete,ids:input.ids},key,context);
 if(!checked.complete)throw problem('POOL_INVALID_SNAPSHOT',checked.issues.join(', '));
 return{format:key,version:checked.version,effectiveDate:checked.effectiveDate,source:checked.source,complete:true,ids:checked.ids.slice().sort((a,b)=>a-b)};
}
const canonical=pool=>JSON.stringify(pool);
// Durable slots and explicitly selected contexts have separate bounded anchors.
// A new preview must never evict evidence belonging to a selected/installed pool.
function remember(pool,hash){const identity=canonical(pool);verified.delete(identity);verified.set(identity,hash);while(verified.size>64)verified.delete(verified.keys().next().value);}
function anchor(pool){return pool?{identity:canonical({format:pool.format,version:pool.version,effectiveDate:pool.effectiveDate,source:pool.source,complete:true,ids:pool.ids}),hash:pool.contentSha256}:null;}
function known(identity,hash){
 if(verified.get(identity)===hash)return true;
 for(const slots of durableAnchors.values())for(const value of [slots.current,slots.previous])if(value?.identity===identity&&value.hash===hash)return true;
 for(const value of contextAnchors.values())if(value.identity===identity&&value.hash===hash)return true;
 for(const value of tokens.values())if(value.identity===identity&&value.snapshot.contentSha256===hash)return true;
 return false;
}
function retainContext(format,input){
 let key;try{key=formatKey(format);if(!input||!own(input,'contentSha256')){contextAnchors.delete(key);return{pass:true,status:'POOL_CONTEXT_UNSEALED',...flags};}
  const checked=checkIntegrity(input);if(!checked.pass||base(read(input).value,key,structuralContext).format!==key){contextAnchors.delete(key);return fail('POOL_CONTEXT_INTEGRITY_UNVERIFIED');}
  contextAnchors.set(key,{identity:checked.identity,hash:checked.contentSha256});return{pass:true,status:'VERIFIED_CONTEXT_RETAINED',...flags};
 }catch(error){if(key)contextAnchors.delete(key);return fail(error.code||'POOL_CONTEXT_INTEGRITY_UNVERIFIED',error);}
}
function emit(key,reason){try{if(typeof W.dispatchEvent==='function'&&typeof W.CustomEvent==='function')W.dispatchEvent(new W.CustomEvent('ygo-format-pool-updated',{detail:{format:key,reason,revision:revisions.get(key)||0,snapshot:get(key)}}));}catch(_){}}
function recordIssues(key,observed){issues=issues.filter(issue=>issue.format!==key).concat(observed.map(issue=>({format:key,...issue})));phase=issues.length?'READY_WITH_ISSUES':'READY';}
function checkIntegrity(input){
 try{const value=read(input).value,pool=base(value,value.format,structuralContext),identity=canonical(pool);
  if(!own(value,'contentSha256'))return{pass:true,status:'LEGACY_DECLARATION_UNSEALED',contentSha256:null,identity,...flags};
  const pass=known(identity,value.contentSha256);return{pass,status:pass?'VERIFIED_DECLARED_CONTENT':'POOL_INTEGRITY_UNVERIFIED',contentSha256:value.contentSha256,identity,...flags};
 }catch(error){return fail(error.code||'POOL_INTEGRITY_INVALID',error);}
}
async function validateStored(input,format){
 const value=read(input).value,pool=base(value,format,structuralContext),hash=await digest(canonical(pool));
 if(!hex(value.contentSha256)||value.contentSha256!==hash)throw problem('POOL_CONTENT_SHA256_MISMATCH');
 const snapshot={...pool,contentSha256:hash,rawByteSha256:value.rawByteSha256||null,authority:AUTHORITY,...flags};remember(pool,hash);return snapshot;
}
async function verifyContext(input,options={}){
 try{
  // Embedded session/deck contexts can be older than both durable slots.
  // Recheck their actual contents independently of IndexedDB, then allow the
  // caller's explicit context selection to retain the verified declaration.
  const value=read(input).value,settings=jsonData(options);if(!settings||Array.isArray(settings)||typeof settings!=='object'||Object.keys(settings).some(key=>!['format','context'].includes(key)))throw problem('POOL_CONTEXT_OPTIONS_INVALID');
  const pool=base(value,settings.format||value.format,settings.context||{});
  if(!own(value,'contentSha256'))return{pass:true,status:'LEGACY_DECLARATION_UNSEALED',snapshot:clone(value),...flags};
  const hash=await digest(canonical(pool));if(hash!==value.contentSha256)throw problem('POOL_CONTENT_SHA256_MISMATCH');
  remember(pool,hash);return{pass:true,status:'POOL_CONTEXT_VERIFIED',snapshot:{...pool,contentSha256:hash,rawByteSha256:value.rawByteSha256||null,authority:AUTHORITY,...flags},...flags};
 }catch(error){return fail(error.code||'POOL_CONTEXT_VERIFICATION_FAILED',error);}
}
function serial(key,task){const prior=jobs.get(key)||Promise.resolve(),job=prior.catch(()=>{}).then(task);jobs.set(key,job);return job.finally(()=>{if(jobs.get(key)===job)jobs.delete(key)});}
async function storage(){if(!W.crypto?.subtle||typeof TextEncoder!=='function')throw problem('POOL_SHA256_UNAVAILABLE');const store=W.YGOUpdateStore;if(!store)throw problem('POOL_DURABLE_STORAGE_UNAVAILABLE');await store.ready;if(store.status&&!store.status().available)throw problem('POOL_DURABLE_STORAGE_UNAVAILABLE');return store;}
function get(format){try{return clone(pools.get(formatKey(format))||null);}catch(_){return null;}}
function status(){const formats=[...new Set([...pools.keys(),...revisions.keys(),...previousValid.keys()])].filter(key=>pools.has(key)||(revisions.get(key)||0)>0||previousValid.get(key)===true).map(format=>{const pool=pools.get(format);return{format,revision:revisions.get(format)||0,version:pool?.version||null,effectiveDate:pool?.effectiveDate||null,cardCount:pool?.ids.length??null,contentSha256:pool?.contentSha256||null,canRollback:previousValid.get(format)===true};});return{schema:'ygo-format-pools-status/v1',status:phase,available:phase==='READY'||phase==='READY_WITH_ISSUES',durable:!!W.YGOUpdateStore?.status?.().available,lastError,formats,issues:clone(issues),...flags};}
async function preview(input,options={}){
 try{
  // Detach every caller-controlled object before the first await.
  const {value,raw}=read(input),settings=jsonData(options);if(!settings||Array.isArray(settings)||typeof settings!=='object'||Object.keys(settings).some(key=>!['format','context'].includes(key)))throw problem('POOL_PREVIEW_OPTIONS_INVALID');const context=settings.context||{};
  let payload=value,declared=null;if(own(value,'schema')){if(value.schema!==SCHEMA||!value.snapshot)throw problem('POOL_ENVELOPE_INVALID');const allowed=['schema','snapshot','contentSha256',...Object.keys(flags)];if(Object.keys(value).some(k=>!allowed.includes(k)))throw problem('POOL_ENVELOPE_FIELD_UNSUPPORTED');payload=value.snapshot;declared=value.contentSha256;if(!hex(declared))throw problem('POOL_CONTENT_SHA256_INVALID');}
  const pool=base(payload,settings.format||payload.format,context),claimed=payload.contentSha256;
  if(declared&&claimed&&declared!==claimed)throw problem('POOL_CONTENT_SHA256_MISMATCH');
  const store=await storage(),saved=await store.load('pools:'+pool.format),expectedRevision=Number(saved.revision)||0;
  const hash=await digest(canonical(pool));if((declared||claimed)&&(declared||claimed)!==hash)throw problem('POOL_CONTENT_SHA256_MISMATCH');
  // A raw digest always covers the actual imported UTF-8 string, never an
  // imported claim about another file or a reserialized JavaScript object.
  const rawByteSha256=raw?await digest(raw):null,snapshot={...pool,contentSha256:hash,rawByteSha256,authority:AUTHORITY,...flags};
  remember(pool,hash);const token=Object.freeze({});tokens.set(token,{snapshot,expectedRevision,identity:canonical(pool)});if(tokens.size>16)tokens.delete(tokens.keys().next().value);
  return{pass:true,status:'POOL_PREVIEW_READY',token,summary:{format:pool.format,version:pool.version,effectiveDate:pool.effectiveDate,source:pool.source,cardCount:pool.ids.length,contentSha256:hash,rawByteSha256,rawByteEncoding:raw?'TextEncoder(inputString)/UTF-8':null,expectedRevision,...flags},...flags};
 }catch(error){return fail(error.code||'POOL_PREVIEW_FAILED',error);}
}
async function install(token){
 const candidate=tokens.get(token);if(!candidate)return fail('POOL_PREVIEW_TOKEN_INVALID');tokens.delete(token);
 const {snapshot,expectedRevision}=candidate,key=snapshot.format;
 return serial(key,async()=>{let committed=false;try{const store=await storage(),checked=await validateStored(snapshot,key),before=await store.load('pools:'+key);
  if((Number(before.revision)||0)!==expectedRevision)throw problem('UPDATE_STORAGE_STALE_CONTEXT');
  // The storage layer authenticates its envelope, not pool semantics. Never
  // move a semantically corrupt current slot over the good previous slot.
  if(before.current)try{await validateStored(before.current,key);}catch(error){throw problem('POOL_CURRENT_INVALID_RECOVERY_REQUIRED',error.code||error.message);}
  const result=await store.commit('pools:'+key,checked,{authority:AUTHORITY,contentSha256:checked.contentSha256},{expectedRevision});committed=true;
  const saved=result.current!==undefined?result:await store.load('pools:'+key),current=await validateStored(saved.current,key),observed=clone(saved.issues||[]);let oldValid=false,previous=null;
  if(saved.previous)try{previous=await validateStored(saved.previous,key);oldValid=true;}catch(error){observed.push({slot:'previous',error:String(error.message)});}
  pools.set(key,current);durableAnchors.set(key,{current:anchor(current),previous:anchor(previous)});revisions.set(key,Number(saved.revision)||expectedRevision+1);previousValid.set(key,oldValid);recordIssues(key,observed);lastError=null;emit(key,'installed');return{pass:true,status:'POOL_SNAPSHOT_INSTALLED',snapshot:clone(current),revision:revisions.get(key),durable:true,...flags};
 }catch(error){lastError=String(error?.message||error);return fail(error.code||'POOL_INSTALL_FAILED',error,{previousPreserved:!committed,durableChanged:committed});}});
}
async function restore(){
 if(restoreJob)return restoreJob;
 restoreJob=(async()=>{const restored=[],observed=[];try{const store=await storage();
  for(const key of Object.keys(W.YGOFormats.policies))await serial(key,async()=>{try{const saved=await store.load('pools:'+key);for(const issue of saved.issues||[])observed.push({format:key,...issue});let current=null,oldValid=false,previous=null;
   if(saved.current)try{current=await validateStored(saved.current,key);}catch(error){observed.push({format:key,slot:'current',error:String(error.message)});}
   if(saved.previous)try{previous=await validateStored(saved.previous,key);oldValid=true;}catch(error){observed.push({format:key,slot:'previous',error:String(error.message)});}
   if(current){pools.set(key,current);restored.push(key);}else pools.delete(key);
   durableAnchors.set(key,{current:anchor(current),previous:anchor(previous)});revisions.set(key,Number(saved.revision)||0);previousValid.set(key,oldValid);if(current||oldValid||(saved.issues||[]).length)emit(key,'restored');
  }catch(error){observed.push({format:key,error:String(error.message)});}});
  phase=observed.length?'READY_WITH_ISSUES':'READY';issues=observed;lastError=null;return{pass:observed.length===0,status:phase,restored,issues:clone(observed),activeContextChanged:false,...flags};
 }catch(error){phase='UNAVAILABLE';lastError=String(error.message);return fail(error.code||'POOL_RESTORE_FAILED',error,{restored,issues:observed,activeContextChanged:false});}})();
 try{return await restoreJob;}finally{restoreJob=null;}
}
async function rollback(format,options={}){
 let key,expected;try{key=formatKey(format);const settings=jsonData(options);expected=settings.expectedRevision;if(expected!==undefined&&(!Number.isSafeInteger(expected)||expected<0))throw problem('POOL_REVISION_INVALID');}catch(error){return fail(error.code||'POOL_ROLLBACK_FAILED',error);}
 return serial(key,async()=>{let committed=false;try{const store=await storage(),saved=await store.load('pools:'+key),revision=Number(saved.revision)||0;if(expected!==undefined&&expected!==revision)throw problem('UPDATE_STORAGE_STALE_CONTEXT');
  if(!saved.previous)throw problem('POOL_ROLLBACK_UNAVAILABLE');await validateStored(saved.previous,key);
  const result=await store.rollback('pools:'+key,{expectedRevision:revision});committed=true;const returned=result.current!==undefined?result:await store.load('pools:'+key),current=await validateStored(returned.current,key),observed=clone(returned.issues||[]);let oldValid=false,previous=null;
  if(returned.previous)try{previous=await validateStored(returned.previous,key);oldValid=true;}catch(error){observed.push({slot:'previous',error:String(error.message)});}
  pools.set(key,current);durableAnchors.set(key,{current:anchor(current),previous:anchor(previous)});revisions.set(key,Number(returned.revision)||revision+1);previousValid.set(key,oldValid);recordIssues(key,observed);lastError=null;emit(key,'rolled-back');return{pass:true,status:'POOL_SNAPSHOT_ROLLED_BACK',snapshot:clone(current),revision:revisions.get(key),durable:true,...flags};
 }catch(error){lastError=String(error.message);return fail(error.code||'POOL_ROLLBACK_FAILED',error,{previousPreserved:!committed,durableChanged:committed});}});
}
function exportSnapshot(format){const snapshot=get(format);return snapshot?{schema:SCHEMA,snapshot,contentSha256:snapshot.contentSha256,...flags}:null;}
const ready=Promise.resolve(W.YGOFormats?.ready).then(()=>restore());
W.YGOFormatPools=Object.freeze({ready,preview,install,get,restore,rollback,exportSnapshot,status,checkIntegrity,retainContext,verifyContext,schema:SCHEMA,maxBytes:MAX_BYTES});
})();

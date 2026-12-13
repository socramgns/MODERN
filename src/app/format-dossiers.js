/* Versioned evidence dossiers are user declarations, separate from card pools.
 * Hashes check retained text and transport integrity, never publisher origin,
 * current availability, passcode authenticity, legality or competitive value. */
(()=>{'use strict';
const W=typeof window==='object'?window:globalThis;
const SCHEMA='ygo-format-dossier/v1',AUTHORITY='USER_DECLARED_EVIDENCE_DOSSIER',MAX_BYTES=4*1024*1024;
const FLAGS=Object.freeze({officiallyCertified:false,officialAvailabilityVerified:false,officialPasscodesVerified:false,currentListProven:false,competitiveCertified:false,completeLegalPool:false});
const KINDS=new Set(['ROSTER','CID_PASSCODE','PRINTING','REGION','PLATFORM','RELEASE_DATE','RULE','OTHER']);
const STATES=new Set(['UNREVIEWED','CANDIDATE_ONLY','EXPLICIT_SELECTION']);
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k),clone=x=>structuredClone(x),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const snapshots=new Map(),revisions=new Map(),previousValid=new Map(),tokens=new Map(),jobs=new Map();
let phase='OPENING',lastError=null,issues=[],restoreJob=null;
const problem=(code,detail)=>Object.assign(new Error(code+(detail?': '+detail:'')),{code});
const failure=(status,error,extra={})=>({pass:false,status,error:String(error?.message||error||status),previousPreserved:true,...FLAGS,...extra});
const certification=/^(?:official.*(?:certified|verified)|officiallyCertified|currentListProven|currentPoolProven|competitiveCertified|completeLegalPool|certified|certification)$/i;
function bytes(value){if(typeof TextEncoder!=='function')throw problem('DOSSIER_SHA256_UNAVAILABLE');return new TextEncoder().encode(value);}
function data(value,depth=0,budget={size:0,nodes:0}){
 if(depth>24)throw problem('DOSSIER_JSON_DEPTH_EXCEEDED');
 if(++budget.nodes>100000)throw problem('DOSSIER_JSON_NODE_LIMIT');
 if(typeof value==='string'){budget.size+=bytes(value).length+2;if(budget.size>MAX_BYTES)throw problem('DOSSIER_JSON_TOO_LARGE');return value;}
 if(value===null||typeof value==='boolean')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))throw problem('DOSSIER_JSON_NONFINITE_NUMBER');return value;}
 if(!value||typeof value!=='object')throw problem('DOSSIER_JSON_DATA_REQUIRED');
 const keys=Reflect.ownKeys(value);if(keys.some(k=>typeof k!=='string'))throw problem('DOSSIER_JSON_SYMBOL_KEY');
 if(Array.isArray(value)){
  if(value.length>10000||keys.length!==value.length+1)throw problem('DOSSIER_JSON_ARRAY_INVALID');
  const out=[];for(let n=0;n<value.length;n++){const p=Object.getOwnPropertyDescriptor(value,String(n));if(!p||!('value'in p))throw problem('DOSSIER_JSON_EXECUTABLE_PROPERTY');out.push(data(p.value,depth+1,budget));}return out;
 }
 const proto=Object.getPrototypeOf(value);if(proto!==null&&Object.getPrototypeOf(proto)!==null)throw problem('DOSSIER_JSON_OBJECT_REQUIRED');
 const out={};for(const key of keys){
  if(['__proto__','prototype','constructor'].includes(key))throw problem('DOSSIER_JSON_RESERVED_KEY');
  budget.size+=bytes(key).length+3;if(budget.size>MAX_BYTES)throw problem('DOSSIER_JSON_TOO_LARGE');
  const p=Object.getOwnPropertyDescriptor(value,key);if(!p||!('value'in p))throw problem('DOSSIER_JSON_EXECUTABLE_PROPERTY');
  if(certification.test(key)&&p.value!==false)throw problem('DOSSIER_CERTIFICATION_NOT_ALLOWED');
  if(key==='authority'&&p.value!==AUTHORITY)throw problem('DOSSIER_AUTHORITY_INVALID');
  out[key]=data(p.value,depth+1,budget);
 }return out;
}
function read(input){
 let value=input,raw=null;
 if(typeof input==='string'){raw=bytes(input);if(raw.length>MAX_BYTES)throw problem('DOSSIER_JSON_TOO_LARGE');value=JSON.parse(input);}
 value=data(value);if(!value||typeof value!=='object'||Array.isArray(value))throw problem('DOSSIER_OBJECT_REQUIRED');
 if(raw===null&&bytes(JSON.stringify(value)).length>MAX_BYTES)throw problem('DOSSIER_JSON_TOO_LARGE');return{value,raw};
}
async function digest(value){const subtle=W.crypto?.subtle;if(!subtle)throw problem('DOSSIER_SHA256_UNAVAILABLE');const hashed=await subtle.digest('SHA-256',typeof value==='string'?bytes(value):value);return Array.from(new Uint8Array(hashed),x=>x.toString(16).padStart(2,'0')).join('');}
function object(value,keys,label){if(!value||typeof value!=='object'||Array.isArray(value))throw problem('DOSSIER_OBJECT_REQUIRED',label);for(const key of Object.keys(value))if(!keys.includes(key))throw problem('DOSSIER_FIELD_UNSUPPORTED',label+'.'+key);return value;}
function text(value,max,label,{empty=false,nullable=false}={}){if(nullable&&(value===null||value===undefined))return null;if(typeof value!=='string'||value.length>max||!empty&&!value.trim())throw problem('DOSSIER_TEXT_INVALID',label);return value;}
function identity(value,label){if(typeof value!=='string'||!/^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/.test(value))throw problem('DOSSIER_IDENTIFIER_INVALID',label);return value;}
function date(value,label,nullable=false){if(nullable&&(value===null||value===undefined))return null;if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value+'T00:00:00Z'))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)throw problem('DOSSIER_DATE_INVALID',label);return value;}
function timestamp(value,label){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/.test(value)||!Number.isFinite(Date.parse(value)))throw problem('DOSSIER_TIMESTAMP_INVALID',label);date(value.slice(0,10),label);const actual=new Date(value).toISOString();if(actual.slice(0,19)!==value.slice(0,19))throw problem('DOSSIER_TIMESTAMP_INVALID',label);return value;}
function sourceURL(value){text(value,2048,'source.url');let parsed;try{parsed=new URL(value);}catch(_){throw problem('DOSSIER_SOURCE_URL_INVALID');}if(parsed.protocol!=='https:'||!parsed.hostname||parsed.username||parsed.password||/\s/.test(value))throw problem('DOSSIER_SOURCE_URL_INVALID');return value;}
function format(value){const key=W.YGOFormats?.keyOf(value);if(!key||!own(W.YGOFormats.policies,key))throw problem('DOSSIER_UNKNOWN_FORMAT');return key;}
function array(value,max,label){if(!Array.isArray(value)||value.length>max)throw problem('DOSSIER_ARRAY_INVALID',label);return value;}
function unique(rows,label){const set=new Set();for(const value of rows){if(set.has(value))throw problem('DOSSIER_DUPLICATE_REFERENCE',label);set.add(value);}return rows;}
function passcode(value,label){if(!Number.isSafeInteger(value)||value<1||value>0xffffffff)throw problem('DOSSIER_PASSCODE_INVALID',label);return value;}
function nullableText(value,max,label){return text(value,max,label,{nullable:true});}
async function normalize(input,expectedFormat){
 const value=object(input,['format','version','title','asOfDate','notes','sources','witnesses','entries','contentSha256','rawByteSha256','authority',...Object.keys(FLAGS)],'snapshot');
 const key=format(value.format);if(expectedFormat!==undefined&&format(expectedFormat)!==key)throw problem('DOSSIER_FORMAT_MISMATCH');
 if(own(value,'contentSha256')&&!hex(value.contentSha256))throw problem('DOSSIER_CONTENT_SHA256_INVALID');
 if(value.rawByteSha256!==undefined&&value.rawByteSha256!==null&&!hex(value.rawByteSha256))throw problem('DOSSIER_RAW_SHA256_INVALID');
 const version=text(value.version,120,'version'),title=text(value.title,240,'title'),asOfDate=date(value.asOfDate,'asOfDate'),notes=text(value.notes??'',8000,'notes',{empty:true});
 const sourceRows=array(value.sources,100,'sources'),witnessRows=array(value.witnesses,1000,'witnesses'),entryRows=array(value.entries,5000,'entries');
 const sources=[],sourceMap=new Map();
 for(const raw of sourceRows){
  const x=object(raw,['id','title','url','retrievedAt','publishedDate','contentSha256','contentText'],'source');
  const id=identity(x.id,'source.id');if(sourceMap.has(id))throw problem('DOSSIER_DUPLICATE_SOURCE',id);
  const retrievedAt=timestamp(x.retrievedAt,'source.retrievedAt'),publishedDate=date(x.publishedDate,'source.publishedDate',true);
  if(publishedDate&&publishedDate>retrievedAt.slice(0,10))throw problem('DOSSIER_SOURCE_DATE_ORDER_INVALID',id);
  const contentText=x.contentText===null||x.contentText===undefined?null:text(x.contentText,MAX_BYTES,'source.contentText',{empty:true});
  const contentSha256=x.contentSha256??null;if(contentSha256!==null&&!hex(contentSha256))throw problem('DOSSIER_SOURCE_SHA256_INVALID',id);
  if(contentText!==null&&(!contentSha256||await digest(contentText)!==contentSha256))throw problem('DOSSIER_SOURCE_SHA256_MISMATCH',id);
  const row={id,title:text(x.title,240,'source.title'),url:sourceURL(x.url),retrievedAt,publishedDate,contentSha256,contentText};sources.push(row);sourceMap.set(id,row);
 }
 const witnesses=[],witnessMap=new Map();
 for(const raw of witnessRows){
  const x=object(raw,['id','sourceId','kind','quote','locator','lineStart','lineEnd'],'witness');
  const id=identity(x.id,'witness.id');if(witnessMap.has(id))throw problem('DOSSIER_DUPLICATE_WITNESS',id);
  const sourceId=identity(x.sourceId,'witness.sourceId'),source=sourceMap.get(sourceId);if(!source)throw problem('DOSSIER_UNKNOWN_SOURCE_REFERENCE',sourceId);
  if(!KINDS.has(x.kind))throw problem('DOSSIER_WITNESS_KIND_INVALID',id);
  const quote=text(x.quote,8000,'witness.quote'),locator=text(x.locator??'',1000,'witness.locator',{empty:true}),lineStart=x.lineStart??null,lineEnd=x.lineEnd??null;
  if((lineStart===null)!==(lineEnd===null)||lineStart!==null&&(!Number.isSafeInteger(lineStart)||!Number.isSafeInteger(lineEnd)||lineStart<1||lineEnd<lineStart||lineEnd>10000000))throw problem('DOSSIER_WITNESS_LINE_RANGE_INVALID',id);
  if(source.contentText!==null){let body=source.contentText;if(lineStart!==null){const lines=body.split('\n');if(lineEnd>lines.length)throw problem('DOSSIER_WITNESS_LINE_RANGE_INVALID',id);body=lines.slice(lineStart-1,lineEnd).join('\n');}if(!body.includes(quote))throw problem('DOSSIER_WITNESS_QUOTE_NOT_RETAINED',id);}
  const row={id,sourceId,kind:x.kind,quote,locator,lineStart,lineEnd};witnesses.push(row);witnessMap.set(id,row);
 }
 const entries=[],entryIds=new Set();
 for(const raw of entryRows){
  const x=object(raw,['id','officialCid','name','candidatePasscodes','selectedPasscode','printingCode','region','platform','releaseDate','reviewState','selectionReason','witnessIds'],'entry');
  const id=identity(x.id,'entry.id');if(entryIds.has(id))throw problem('DOSSIER_DUPLICATE_ENTRY',id);entryIds.add(id);
  const officialCid=x.officialCid??null;if(officialCid!==null&&(typeof officialCid!=='string'||!(/^[1-9]\d{0,11}$/).test(officialCid)))throw problem('DOSSIER_CID_INVALID',id);
  const candidatePasscodes=unique(array(x.candidatePasscodes,1000,'entry.candidatePasscodes').map(n=>passcode(n,id)),'candidatePasscodes').sort((a,b)=>a-b);
  const selectedPasscode=x.selectedPasscode??null;if(selectedPasscode!==null)passcode(selectedPasscode,id);
  if(!STATES.has(x.reviewState))throw problem('DOSSIER_REVIEW_STATE_INVALID',id);
  const selectionReason=nullableText(x.selectionReason,4000,'entry.selectionReason'),witnessIds=unique(array(x.witnessIds,1000,'entry.witnessIds').map(n=>identity(n,'entry.witnessId')),'witnessIds').sort();
  if(witnessIds.some(ref=>!witnessMap.has(ref)))throw problem('DOSSIER_UNKNOWN_WITNESS_REFERENCE',id);
  if(x.reviewState==='EXPLICIT_SELECTION'){
   const printedPasscodes=[...new Set([String(selectedPasscode),String(selectedPasscode).padStart(8,'0')])];
   const retainedMapping=witnessIds.some(ref=>{const witness=witnessMap.get(ref);return witness.kind==='CID_PASSCODE'&&sourceMap.get(witness.sourceId).contentText!==null&&new RegExp('(^|\\D)'+officialCid+'(\\D|$)').test(witness.quote)&&printedPasscodes.some(value=>new RegExp('(^|\\D)'+value+'(\\D|$)').test(witness.quote));});
   if(officialCid===null||selectedPasscode===null||!candidatePasscodes.includes(selectedPasscode)||!selectionReason||!retainedMapping)throw problem('DOSSIER_EXPLICIT_SELECTION_EVIDENCE_REQUIRED',id);
  }else if(selectedPasscode!==null||selectionReason!==null)throw problem('DOSSIER_SELECTION_STATE_MISMATCH',id);
  if(x.reviewState==='CANDIDATE_ONLY'&&!candidatePasscodes.length)throw problem('DOSSIER_CANDIDATE_REQUIRED',id);
  entries.push({id,officialCid,name:text(x.name,240,'entry.name'),candidatePasscodes,selectedPasscode,printingCode:nullableText(x.printingCode,120,'entry.printingCode'),region:nullableText(x.region,120,'entry.region'),platform:nullableText(x.platform,120,'entry.platform'),releaseDate:date(x.releaseDate,'entry.releaseDate',true),reviewState:x.reviewState,selectionReason,witnessIds});
 }
 return{format:key,version,title,asOfDate,notes,sources,witnesses,entries};
}
const canonical=value=>JSON.stringify(value);
function summary(value){return{format:value.format,version:value.version,title:value.title,asOfDate:value.asOfDate,sourceCount:value.sources.length,witnessCount:value.witnesses.length,entryCount:value.entries.length,selectedPasscodeCount:value.entries.filter(x=>x.selectedPasscode!==null).length,retainedTextSourcesVerified:value.sources.filter(x=>x.contentText!==null).length,declaredSourceHashesWithoutBody:value.sources.filter(x=>x.contentSha256!==null&&x.contentText===null).length,...FLAGS};}
function serial(key,task){const old=jobs.get(key)||Promise.resolve(),job=old.catch(()=>{}).then(task);jobs.set(key,job);return job.finally(()=>{if(jobs.get(key)===job)jobs.delete(key);});}
async function storage(){if(!W.crypto?.subtle||typeof TextEncoder!=='function')throw problem('DOSSIER_SHA256_UNAVAILABLE');const store=W.YGOUpdateStore;if(!store)throw problem('DOSSIER_DURABLE_STORAGE_UNAVAILABLE');await store.ready;if(!store.status?.().available)throw problem('DOSSIER_DURABLE_STORAGE_UNAVAILABLE');return store;}
async function checked(input,key){const value=read(input).value,snapshot=await normalize(value,key),hash=await digest(canonical(snapshot));if(!hex(value.contentSha256)||hash!==value.contentSha256)throw problem('DOSSIER_CONTENT_SHA256_MISMATCH');if(value.authority!==AUTHORITY)throw problem('DOSSIER_AUTHORITY_INVALID');return{...snapshot,contentSha256:hash,rawByteSha256:value.rawByteSha256??null,authority:AUTHORITY,...FLAGS};}
function get(value){try{return clone(snapshots.get(format(value))||null);}catch(_){return null;}}
function emit(key,reason){try{if(typeof W.dispatchEvent==='function'&&typeof W.CustomEvent==='function')W.dispatchEvent(new W.CustomEvent('ygo-format-dossier-updated',{detail:{format:key,reason,revision:revisions.get(key)||0,snapshot:get(key)}}));}catch(_){}}
function recordIssues(key,observed){issues=issues.filter(x=>x.format!==key).concat(observed.map(x=>({format:key,...x})));phase=issues.length?'READY_WITH_ISSUES':'READY';}
function status(){return{schema:'ygo-format-dossiers-status/v1',status:phase,available:phase==='READY'||phase==='READY_WITH_ISSUES',durable:!!W.YGOUpdateStore?.status?.().available,lastError,formats:[...new Set([...snapshots.keys(),...revisions.keys()])].filter(key=>snapshots.has(key)||(revisions.get(key)||0)>0||previousValid.get(key)).map(key=>({format:key,revision:revisions.get(key)||0,version:snapshots.get(key)?.version||null,title:snapshots.get(key)?.title||null,asOfDate:snapshots.get(key)?.asOfDate||null,entryCount:snapshots.get(key)?.entries.length??null,contentSha256:snapshots.get(key)?.contentSha256||null,canRollback:previousValid.get(key)===true})),issues:clone(issues),installsLegalPool:false,changesActiveContext:false,...FLAGS};}
async function preview(input,options={}){
 try{
  // Copy all caller-owned values before the first await; tokens contain only
  // private, detached data and cannot be forged from their public summaries.
  const {value,raw}=read(input),settings=object(data(options),['format'],'options');let payload=value,declared=null;
  if(own(value,'schema')){object(value,['schema','snapshot','contentSha256',...Object.keys(FLAGS)],'envelope');if(value.schema!==SCHEMA||!value.snapshot)throw problem('DOSSIER_ENVELOPE_INVALID');if(!hex(value.contentSha256))throw problem('DOSSIER_CONTENT_SHA256_INVALID');payload=value.snapshot;declared=value.contentSha256;}
  const snapshot=await normalize(payload,settings.format),store=await storage(),saved=await store.load('dossiers:'+snapshot.format),hash=await digest(canonical(snapshot));
  if((declared&&declared!==hash)||(own(payload,'contentSha256')&&payload.contentSha256!==hash))throw problem('DOSSIER_CONTENT_SHA256_MISMATCH');
  const rawByteSha256=raw?await digest(raw):null,full={...snapshot,contentSha256:hash,rawByteSha256,authority:AUTHORITY,...FLAGS},token=Object.freeze({}),expectedRevision=Number(saved.revision)||0;
  // Defaults and transport metadata can make the sealed export larger than
  // its input. Reject it before offering a token that cannot be saved/imported.
  read({schema:SCHEMA,snapshot:full,contentSha256:hash,...FLAGS});
  tokens.set(token,{snapshot:full,expectedRevision});if(tokens.size>16)tokens.delete(tokens.keys().next().value);
  return{pass:true,status:'DOSSIER_PREVIEW_READY',token,snapshot:clone(full),summary:{...summary(snapshot),contentSha256:hash,rawByteSha256,rawByteEncoding:raw?'TextEncoder(inputString)/UTF-8':null,expectedRevision},...FLAGS};
 }catch(error){return failure(error.code||'DOSSIER_PREVIEW_FAILED',error);}
}
async function install(token){
 const candidate=tokens.get(token);if(!candidate)return failure('DOSSIER_PREVIEW_TOKEN_INVALID');tokens.delete(token);const key=candidate.snapshot.format;
 return serial(key,async()=>{let committed=false;try{
  const store=await storage(),snapshot=await checked(candidate.snapshot,key),before=await store.load('dossiers:'+key);
  if((Number(before.revision)||0)!==candidate.expectedRevision)throw problem('UPDATE_STORAGE_STALE_CONTEXT');
  if(before.issues?.some(x=>x.slot==='current'))throw problem('DOSSIER_CURRENT_INVALID_RECOVERY_REQUIRED');
  if(before.current)try{await checked(before.current,key);}catch(error){throw problem('DOSSIER_CURRENT_INVALID_RECOVERY_REQUIRED',error.code||error.message);}
  const result=await store.commit('dossiers:'+key,snapshot,{authority:AUTHORITY,contentSha256:snapshot.contentSha256},{expectedRevision:candidate.expectedRevision});committed=true;
  const saved=result.current!==undefined?result:await store.load('dossiers:'+key),current=await checked(saved.current,key),observed=clone(saved.issues||[]);let oldValid=false;
  if(saved.previous)try{await checked(saved.previous,key);oldValid=true;}catch(error){observed.push({slot:'previous',error:String(error.message)});}
  snapshots.set(key,current);revisions.set(key,Number(saved.revision)||candidate.expectedRevision+1);previousValid.set(key,oldValid);recordIssues(key,observed);lastError=null;emit(key,'installed');
  return{pass:true,status:'DOSSIER_SNAPSHOT_INSTALLED',snapshot:clone(current),revision:revisions.get(key),durable:true,activeContextChanged:false,legalPoolInstalled:false,...FLAGS};
 }catch(error){lastError=String(error?.message||error);return failure(error.code||'DOSSIER_INSTALL_FAILED',error,{previousPreserved:!committed,durableChanged:committed});}});
}
async function restore(){
 if(restoreJob)return restoreJob;
 restoreJob=(async()=>{const restored=[],observed=[];try{const store=await storage();
  for(const key of Object.keys(W.YGOFormats.policies))await serial(key,async()=>{try{
   const saved=await store.load('dossiers:'+key);for(const issue of saved.issues||[])observed.push({format:key,...issue});let current=null,oldValid=false;
   if(saved.current)try{current=await checked(saved.current,key);}catch(error){observed.push({format:key,slot:'current',error:String(error.message)});}
   if(saved.previous)try{await checked(saved.previous,key);oldValid=true;}catch(error){observed.push({format:key,slot:'previous',error:String(error.message)});}
   if(current){snapshots.set(key,current);restored.push(key);}else snapshots.delete(key);
   revisions.set(key,Number(saved.revision)||0);previousValid.set(key,oldValid);if(current||oldValid||(saved.issues||[]).length)emit(key,'restored');
  }catch(error){observed.push({format:key,error:String(error.message)});}});
  issues=observed;phase=observed.length?'READY_WITH_ISSUES':'READY';lastError=null;return{pass:observed.length===0,status:phase,restored,issues:clone(observed),activeContextChanged:false,legalPoolInstalled:false,...FLAGS};
 }catch(error){phase='UNAVAILABLE';lastError=String(error.message);return failure(error.code||'DOSSIER_RESTORE_FAILED',error,{restored,issues:observed,activeContextChanged:false});}})();
 try{return await restoreJob;}finally{restoreJob=null;}
}
async function rollback(value,options={}){
 let key,expected;try{key=format(value);const settings=object(data(options),['expectedRevision'],'options');expected=settings.expectedRevision;if(expected!==undefined&&(!Number.isSafeInteger(expected)||expected<0))throw problem('DOSSIER_REVISION_INVALID');}catch(error){return failure(error.code||'DOSSIER_ROLLBACK_FAILED',error);}
 return serial(key,async()=>{let committed=false;try{
  const store=await storage(),saved=await store.load('dossiers:'+key),revision=Number(saved.revision)||0;if(expected!==undefined&&expected!==revision)throw problem('UPDATE_STORAGE_STALE_CONTEXT');
  if(!saved.previous)throw problem('DOSSIER_ROLLBACK_UNAVAILABLE');await checked(saved.previous,key);
  const result=await store.rollback('dossiers:'+key,{expectedRevision:revision});committed=true;const returned=result.current!==undefined?result:await store.load('dossiers:'+key),current=await checked(returned.current,key),observed=clone(returned.issues||[]);let oldValid=false;
  if(returned.previous)try{await checked(returned.previous,key);oldValid=true;}catch(error){observed.push({slot:'previous',error:String(error.message)});}
  snapshots.set(key,current);revisions.set(key,Number(returned.revision)||revision+1);previousValid.set(key,oldValid);recordIssues(key,observed);lastError=null;emit(key,'rolled-back');
  return{pass:true,status:'DOSSIER_SNAPSHOT_ROLLED_BACK',snapshot:clone(current),revision:revisions.get(key),durable:true,activeContextChanged:false,legalPoolInstalled:false,...FLAGS};
 }catch(error){lastError=String(error.message);return failure(error.code||'DOSSIER_ROLLBACK_FAILED',error,{previousPreserved:!committed,durableChanged:committed});}});
}
function exportSnapshot(value){const snapshot=get(value);return snapshot?{schema:SCHEMA,snapshot,contentSha256:snapshot.contentSha256,...FLAGS}:null;}
function template(value){return{format:format(value),version:'borrador-1',title:'Fuentes y revisión por formato',asOfDate:new Date().toISOString().slice(0,10),notes:'Añade fuentes, fragmentos y decisiones explícitas. Este dossier no declara disponibilidad ni instala un pool de cartas.',sources:[],witnesses:[],entries:[]};}
const ready=Promise.resolve(W.YGOFormats?.ready).then(()=>restore());
W.YGOFormatDossiers=Object.freeze({ready,preview,install,get,exportSnapshot,status,restore,rollback,template,schema:SCHEMA,authority:AUTHORITY,maxBytes:MAX_BYTES});
})();

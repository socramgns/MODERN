/* Durable, transactional update snapshots. There is no memory-storage fallback. */
(()=>{'use strict';
const W=typeof window==='object'?window:globalThis;
const NAME='YGO_RUNTIME_UPDATES_V1',STORE='channels',VERSION=1;
const clone=value=>value===undefined?undefined:(typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value)));
let database=null,lastError=null,state='OPENING';
const error=(code,detail)=>Object.assign(new Error(code+(detail?': '+String(detail):'')),{code});
const FORMATS=new Set(['tcg','tcgTraditional','ocg','ocgAE','ocgCN','master','duelLinksSpeed','duelLinksRush','rush','genesys','genesysOCG','speedDuel','goat','timeWizard']);
const POOL_FORMATS=new Set(['tcg','tcgTraditional','ocg','master','duelLinksSpeed','duelLinksRush','rush','speedDuel','goat','timeWizard']);
const channelKey=channel=>{if(typeof channel!=='string'||!(['catalogue','formats','application','settings','native-rules'].includes(channel)||channel.startsWith('formats:')&&FORMATS.has(channel.slice(8))||channel.startsWith('pools:')&&POOL_FORMATS.has(channel.slice(6))||channel.startsWith('dossiers:')&&POOL_FORMATS.has(channel.slice(9))))throw error('INVALID_UPDATE_CHANNEL');return channel;};
// Only core-bound records get another physical key. Public channel names,
// preferences, format declarations and the shared atomic transaction stay the
// same. An older HTML continues to read its original unscoped records.
const family=W.YGO_BUILD_MANIFEST?.nativeCompatibilityFamily??null;
if(family!==null&&(typeof family!=='string'||!/^[a-f0-9]{64}$/.test(family)))throw error('INVALID_NATIVE_COMPATIBILITY_FAMILY');
const storageKey=channel=>family&&['catalogue','native-rules'].includes(channel)?channel+'@native:'+family:channel;
const logicalRecord=(value,channel)=>value?{...value,channel}:{channel,revision:0,current:null,previous:null,meta:{}};
const storedRecord=value=>({...value,channel:storageKey(value.channel)});
const metadata=value=>{if(!value||typeof value!=='object'||Array.isArray(value))throw error('INVALID_UPDATE_METADATA');return clone(value);};
function status(){return{schema:'ygo-update-store/v1',database:NAME,available:!!database,durable:!!database,status:state,lastError,...(family?{nativeCompatibilityFamily:family}:{})};}
const ready=new Promise(resolve=>{
 if(!W.indexedDB){state='UNAVAILABLE';lastError='INDEXEDDB_UNAVAILABLE';resolve(status());return;}
 let request,timer,settled=false;
 const finish=(db,reason)=>{if(settled){db?.close();return;}settled=true;if(timer)clearTimeout(timer);database=db||null;state=db?'READY':'UNAVAILABLE';lastError=reason||null;if(db)db.onversionchange=()=>{db.close();if(database===db){database=null;state='UNAVAILABLE';lastError='DATABASE_VERSION_CHANGED';}};resolve(status());};
 try{
  request=W.indexedDB.open(NAME,VERSION);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'channel'});};
  request.onsuccess=()=>finish(request.result,null);
  request.onerror=()=>finish(null,'INDEXEDDB_OPEN_FAILED: '+String(request.error?.message||request.error||''));
  request.onblocked=()=>finish(null,'INDEXEDDB_OPEN_BLOCKED');
  timer=setTimeout(()=>finish(null,'INDEXEDDB_OPEN_TIMEOUT'),6000);
 }catch(e){finish(null,'INDEXEDDB_OPEN_FAILED: '+String(e?.message||e));}
});
async function requireDB(){await ready;if(!database)throw error('UPDATE_STORAGE_UNAVAILABLE',lastError);return database;}
async function digest(payload){
 const subtle=W.crypto?.subtle||(typeof crypto==='object'?crypto.subtle:null);
 if(!subtle||typeof TextEncoder!=='function')throw error('UPDATE_HASH_UNAVAILABLE');
 const bytes=new TextEncoder().encode(JSON.stringify(payload));
 const hash=await subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
async function envelope(payload){if(payload===undefined)throw error('UPDATE_PAYLOAD_REQUIRED');const value=clone(payload);return{payload:value,sha256:await digest(value)};}
async function checked(value,label,issues){
 if(value==null)return null;
 try{if(typeof value.sha256!=='string'||await digest(value.payload)!==value.sha256)throw error('UPDATE_SNAPSHOT_CORRUPT');return clone(value.payload);}
 catch(e){issues.push({slot:label,code:e.code||'UPDATE_SNAPSHOT_CORRUPT'});return null;}
}
async function transaction(channel,mode,change,legacyPreferenceRead=false){
 const db=await requireDB();
 return new Promise((resolve,reject)=>{
  let tx,result,failed=false;
  const fail=e=>{if(failed)return;failed=true;lastError=String(e?.message||e||'UPDATE_TRANSACTION_FAILED');reject(e instanceof Error?e:error('UPDATE_TRANSACTION_FAILED',lastError));};
  try{
   tx=db.transaction(STORE,mode);const object=tx.objectStore(STORE),request=object.get(legacyPreferenceRead?channel:storageKey(channel));
   request.onsuccess=()=>{try{const old=logicalRecord(request.result,channel);result=change?change(old,{put:value=>object.put(storedRecord(value))}):old;}catch(e){try{tx.abort();}catch(_){}fail(e);}};
   request.onerror=()=>fail(error('UPDATE_READ_FAILED',request.error?.message));
   tx.oncomplete=()=>{if(!failed){lastError=null;resolve(clone(result));}};
   tx.onerror=()=>fail(error('UPDATE_TRANSACTION_FAILED',tx.error?.message));
   tx.onabort=()=>fail(error('UPDATE_TRANSACTION_ABORTED',tx.error?.message));
  }catch(e){fail(error('UPDATE_TRANSACTION_FAILED',e?.message||e));}
 });
}
async function unpack(record){const issues=[];const current=await checked(record.current,'current',issues),previous=await checked(record.previous,'previous',issues);return{current,previous,meta:clone(record.meta||{}),revision:Number(record.revision)||0,issues};}
async function load(channel){return unpack(await transaction(channelKey(channel),'readonly'));}
async function legacyNativeAutomaticPreference(){
 if(!family)return null;
 const record=await transaction('native-rules','readonly',undefined,true);
 return typeof record.meta?.automatic==='boolean'?record.meta.automatic:null;
}
// Compare-and-swap protects the verified history from writers in another tab.
async function mutate(channel,make){
 channelKey(channel);
 for(let attempt=0;attempt<8;attempt++){
  const record=await transaction(channel,'readonly'),verified=await unpack(record);
  const result=await transaction(channel,'readwrite',(current,object)=>{
   if((Number(current.revision)||0)!==(Number(record.revision)||0))return{retry:true};
   const next=make(current,verified);object.put(next);return next;
  });
  if(result.retry)continue;
  return{pass:true,durable:true,...await unpack(result)};
 }
 throw error('UPDATE_STORAGE_CONCURRENT_WRITE');
}
async function commit(channel,payload,meta={},options={}){
 const value=clone(payload),patch=metadata(meta),initialValue=clone(options.initialPrevious),expectedRevision=options.expectedRevision;
 const [saved,initial]=await Promise.all([envelope(value),initialValue===undefined?null:envelope(initialValue)]);
 return mutate(channel,(record,verified)=>{if(expectedRevision!==undefined&&expectedRevision!==verified.revision)throw error('UPDATE_STORAGE_STALE_CONTEXT');return({...record,revision:verified.revision+1,current:saved,
  previous:verified.current!==null?record.current:initial&&!verified.issues.some(issue=>issue.slot==='current')?initial:verified.previous!==null?record.previous:initial,
  meta:{...record.meta,...patch}});});
}
async function rollback(channel,options={}){
 const expectedRevision=options.expectedRevision,patch=options.metadata===undefined?{}:metadata(options.metadata);
 return mutate(channel,(record,verified)=>{
  if(expectedRevision!==undefined&&expectedRevision!==verified.revision)throw error('UPDATE_STORAGE_STALE_CONTEXT');
  if(verified.previous===null)throw error('UPDATE_ROLLBACK_UNAVAILABLE');
  return{...record,revision:verified.revision+1,current:record.previous,previous:verified.current!==null?record.current:null,
   meta:{...record.meta,...patch,rolledBackAt:new Date().toISOString()}};
 });
}
async function setMeta(channel,meta,options={}){
 const patch=metadata(meta),expectedRevision=options.expectedRevision;
 return mutate(channel,(record,verified)=>{if(expectedRevision!==undefined&&expectedRevision!==verified.revision)throw error('UPDATE_STORAGE_STALE_CONTEXT');return({...record,revision:verified.revision+1,meta:{...record.meta,...patch}});});
}
async function commitBatch(entries,options={}){
 if(!Array.isArray(entries)||!entries.length||entries.length>32)throw error('INVALID_UPDATE_BATCH');
 const keys=entries.map(entry=>channelKey(entry?.channel));if(new Set(keys).size!==keys.length)throw error('DUPLICATE_UPDATE_CHANNEL');
 // Caller expectations are a fixed precondition, separate from the internal
 // retry used to reverify history. Capture them before any asynchronous work.
 let expected=null;
 if(options&&'expectedRevisions' in Object(options)){
  if(!Object.prototype.hasOwnProperty.call(options,'expectedRevisions'))throw error('INVALID_UPDATE_EXPECTED_REVISIONS');
  const supplied=options.expectedRevisions,proto=supplied&&typeof supplied==='object'?Object.getPrototypeOf(supplied):undefined;
  if(!supplied||typeof supplied!=='object'||Array.isArray(supplied)||
     (proto!==null&&(Object.prototype.toString.call(supplied)!=='[object Object]'||Object.getPrototypeOf(proto)!==null))||
     Reflect.ownKeys(supplied).length!==keys.length||
     !keys.every(key=>{const descriptor=Object.getOwnPropertyDescriptor(supplied,key);return descriptor&&'value' in descriptor&&Number.isSafeInteger(descriptor.value)&&descriptor.value>=0;}))throw error('INVALID_UPDATE_EXPECTED_REVISIONS');
  expected=Object.fromEntries(keys.map(key=>[key,supplied[key]]));
 }
 // Snapshot every entry before hashing any of them: the caller may mutate
 // later entries, options or metadata while the first digest is pending.
 const captured=entries.map((entry,index)=>{
  const preservePrevious=entry.preservePrevious,restorePrevious=entry.restorePrevious,replaceMetadata=entry.replaceMetadata;
  if(preservePrevious!==undefined&&typeof preservePrevious!=='boolean')throw error('INVALID_UPDATE_PRESERVE_PREVIOUS');
  if(restorePrevious!==undefined&&typeof restorePrevious!=='boolean')throw error('INVALID_UPDATE_RESTORE_PREVIOUS');
  if(replaceMetadata!==undefined&&typeof replaceMetadata!=='boolean')throw error('INVALID_UPDATE_REPLACE_METADATA');
  if(restorePrevious===true&&preservePrevious===true)throw error('CONFLICTING_UPDATE_HISTORY_OPTIONS');
  const initialValue=clone(entry.initialPrevious);
  if(restorePrevious===true&&initialValue===undefined)throw error('INVALID_UPDATE_RESTORE_PREVIOUS_HISTORY');
  return{channel:keys[index],payload:clone(entry.payload),meta:metadata(entry.metadata||{}),initialValue,preservePrevious:preservePrevious===true,restorePrevious:restorePrevious===true,replaceMetadata:replaceMetadata===true};
 });
 const prepared=await Promise.all(captured.map(async entry=>({...entry,saved:await envelope(entry.payload),initial:entry.initialValue===undefined||entry.restorePrevious&&entry.initialValue===null?null:await envelope(entry.initialValue)})));
 for(let attempt=0;attempt<8;attempt++){
  const records=await Promise.all(keys.map(key=>transaction(key,'readonly'))),verified=await Promise.all(records.map(unpack)),db=await requireDB();
  const result=await new Promise((resolve,reject)=>{
   let tx,failed=false;const current=new Array(keys.length),next=new Array(keys.length);let remaining=keys.length,retry=false;
   const fail=e=>{if(failed)return;failed=true;lastError=String(e?.message||e);reject(e);};
   try{
    tx=db.transaction(STORE,'readwrite');const object=tx.objectStore(STORE);
    keys.forEach((key,index)=>{const request=object.get(storageKey(key));request.onerror=()=>fail(error('UPDATE_READ_FAILED',request.error?.message));request.onsuccess=()=>{
     current[index]=logicalRecord(request.result,key);
     if(--remaining)return;
     if(expected&&current.some((record,i)=>(Number(record.revision)||0)!==expected[keys[i]])){
      fail(error('UPDATE_STORAGE_STALE_CONTEXT'));try{tx.abort();}catch(_){}return;
     }
     if(current.some((record,i)=>(Number(record.revision)||0)!==verified[i].revision)){retry=true;return;}
     current.forEach((record,i)=>{
      const item=prepared[i],history=verified[i];
      // Compensation may restore the exact authenticated prior history. Its
      // explicit null means no slot; default commits retain their old rotation.
      const previous=item.restorePrevious?item.initial:item.preservePrevious?(history.previous!==null?record.previous:item.initial):
       history.current!==null?record.current:item.initial&&!history.issues.some(issue=>issue.slot==='current')?item.initial:history.previous!==null?record.previous:item.initial;
      next[i]={...record,revision:history.revision+1,current:item.saved,previous,meta:item.replaceMetadata?item.meta:{...record.meta,...item.meta}};object.put(storedRecord(next[i]));
     });
    };});
    tx.oncomplete=()=>{if(!failed){lastError=null;resolve(retry?null:next);}};
    tx.onerror=()=>fail(error('UPDATE_TRANSACTION_FAILED',tx.error?.message));
    tx.onabort=()=>fail(error('UPDATE_TRANSACTION_ABORTED',tx.error?.message));
   }catch(e){try{tx?.abort();}catch(_){}fail(error('UPDATE_TRANSACTION_FAILED',e?.message||e));}
  });
  if(!result)continue;
  return{pass:true,durable:true,channels:await Promise.all(result.map(async record=>({channel:record.channel,...await unpack(record)})))};
 }
 throw error('UPDATE_STORAGE_CONCURRENT_WRITE');
}
W.YGOUpdateStore=Object.freeze({ready,load,commit,commitBatch,rollback,setMeta,status,legacyNativeAutomaticPreference});
})();

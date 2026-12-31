/* Fixed repository transport. A candidate is bound to an immutable Git commit;
 * newer JavaScript or WASM can only arrive through a new reviewed HTML. */
(function(root,factory){'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.YGOUniversalRulesTransport=api;})(typeof globalThis==='object'?globalThis:this,function(W){
 'use strict';
 const LEGACY_BRANCH='actualizaciones/analizador-yugioh',CORE_BRANCH='actualizaciones/analizador-yugioh-core-87abe734-0d0851137cf2';
 const BRANCH=W.YGO_BUILD_MANIFEST?.nativeRulesUpdateBranch??LEGACY_BRANCH;
 if(![LEGACY_BRANCH,CORE_BRANCH].includes(BRANCH))throw Object.assign(new Error('RULES_UNSUPPORTED_CHANNEL'),{code:'RULES_UNSUPPORTED_CHANNEL'});
 const API='https://api.github.com/repos/socramgns/MODERN/git/ref/heads/'+BRANCH,PREFIX='https://raw.githubusercontent.com/socramgns/MODERN/';
 const fail=(code)=>{throw Object.assign(new Error(code),{code});};
 const V=()=>W.YGOUniversalRulesValidation || (typeof require==='function'?require('./universal-rules-validation.js'):null);
 const copy=x=>structuredClone(x);
 const url=(commit,name)=>PREFIX+commit+'/native-rules/'+name;
 async function read(address,maximum,options={}){
  if(options.signal?.aborted)fail('CANCELLED');const controller=new AbortController(),abort=()=>controller.abort();
  options.signal?.addEventListener('abort',abort,{once:true});const timeout=setTimeout(abort,options.timeoutMs || 30000);
  let reader;
  try{
   const response=await(options.fetch || W.fetch.bind(W))(address,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
   if(response.redirected || response.url&&response.url!==address)fail('RULES_REDIRECT');
   if(response.status===404)fail('RULES_FEED_NOT_PUBLISHED');if(response.ok!==true||response.status===206)fail('RULES_HTTP_ERROR');
   const chunks=[];let size=0;
   if(response.body?.getReader){reader=response.body.getReader();while(true){const part=await reader.read();if(part.done)break;if(!(part.value instanceof Uint8Array))fail('RULES_INVALID_CHUNK');size+=part.value.length;if(size>maximum)fail('RULES_RESPONSE_TOO_LARGE');chunks.push(part.value);}}
   else{const bytes=new Uint8Array(await response.arrayBuffer());size=bytes.length;if(size>maximum)fail('RULES_RESPONSE_TOO_LARGE');chunks.push(bytes);}
   if(!size)fail('RULES_EMPTY_RESPONSE');if(options.signal?.aborted||controller.signal.aborted)fail('CANCELLED');
   const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}return bytes;
  }catch(error){try{await reader?.cancel();}catch(_){}if(controller.signal.aborted)fail(options.signal?.aborted?'CANCELLED':'RULES_TIMEOUT');throw error;}
  finally{clearTimeout(timeout);options.signal?.removeEventListener('abort',abort);try{reader?.releaseLock();}catch(_){}}
 }
 function sequence(manifest,options){
  const current=options.currentSequence ?? 0;if(!Number.isSafeInteger(current)||current<0)fail('RULES_INVALID_CURRENT_SEQUENCE');
  if(manifest.sequence<current)fail('RULES_SEQUENCE_DOWNGRADE');
  if(manifest.sequence===current && ['scriptsCommit','scriptsManifestHash','cardDataHash'].some(k=>manifest.binding[k]!==options.currentBinding[k]))fail('RULES_SEQUENCE_CONFLICT');
 }
 async function check(options={}){
  const Vv=V();if(!Vv)fail('RULES_VALIDATOR_UNAVAILABLE');
  try{
   const ref=Vv.parse(await read(API,65536,options)),commit=ref.object?.sha;
   if(!/^[a-f0-9]{40}$/.test(commit)||ref.object?.type!=='commit')fail('RULES_INVALID_FEED_COMMIT');
   const bytes=await read(url(commit,'manifest.json'),256*1024,options),release=Vv.release(Vv.parse(bytes),options.currentBinding);sequence(release,options);
   const candidate={schema:'ygo-native-rules-candidate/v1',commit,manifestRaw:new TextDecoder('utf-8',{fatal:true}).decode(bytes),manifestSha256:await Vv.sha(bytes,options.crypto)};
   return{pass:true,status:release.sequence>(options.currentSequence ?? 0)?'UPDATE_AVAILABLE':'UP_TO_DATE',available:release.sequence>(options.currentSequence ?? 0),candidate,release};
  }catch(error){if(error.code==='RULES_FEED_NOT_PUBLISHED')return{pass:true,status:error.code,available:false};throw error;}
 }
 async function download(candidate,options={}){
  const Vv=V(),saved=copy(candidate);
  if(saved?.schema!=='ygo-native-rules-candidate/v1'||!/^[a-f0-9]{40}$/.test(saved.commit)||typeof saved.manifestRaw!=='string'||new TextEncoder().encode(saved.manifestRaw).length>256*1024)fail('RULES_INVALID_CANDIDATE');
  const original=new TextEncoder().encode(saved.manifestRaw);
  if(await Vv.sha(original,options.crypto)!==saved.manifestSha256)fail('RULES_CANDIDATE_HASH');
  const release=Vv.release(Vv.parse(original),options.currentBinding);sequence(release,options);
  const actual=await read(url(saved.commit,'manifest.json'),256*1024,options);
  if(await Vv.sha(actual,options.crypto)!==saved.manifestSha256)fail('RULES_IMMUTABLE_MANIFEST_CHANGED');
  const files={};for(const name of Vv.names){const row=release.files[name],bytes=await read(url(saved.commit,name),row.bytes,options);if(bytes.length!==row.bytes||await Vv.sha(bytes,options.crypto)!==row.sha256)fail('RULES_DOWNLOAD_HASH');files[name]=bytes;}
  if(options.signal?.aborted)fail('CANCELLED');
  return{schema:'ygo-native-rules-packet/v1',release,files,source:{repository:'socramgns/MODERN',commit:saved.commit,immutable:true},autoInstalled:false};
 }
 return Object.freeze({check,download,api:API,branch:BRANCH});
});

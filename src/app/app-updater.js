/* Application releases are data until the user saves and opens a verified HTML.
 * The repository, feed and filenames are deliberately not user-configurable. */
(()=>{'use strict';
const W=typeof window==='object'?window:globalThis;
const REPOSITORY='socramgns/MODERN',FEED_BRANCH='actualizaciones/analizador-yugioh';
const MANIFEST_PATH='app-version.json',HTML_PATH='Analizador_YuGiOh.html';
const SCHEMA='ygo-application-release/v1',CANDIDATE_SCHEMA='ygo-application-candidate/v1';
const MAX_HTML_BYTES=64*1024*1024,MAX_MANIFEST_BYTES=16384,MAX_API_BYTES=65536;
const SHA256=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x||{},k);
const copy=x=>JSON.parse(JSON.stringify(x));
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const failure=code=>{const error=new Error(code);error.code=code;return error};
const requireThat=(value,code)=>{if(!value)throw failure(code)};
const cryptoAPI=()=>W.crypto||globalThis.crypto;
const fetchAPI=options=>options.fetch||(W.fetch&&W.fetch.bind(W));
const rawURL=(ref,path)=>`https://raw.githubusercontent.com/${REPOSITORY}/${ref}/${path}`;
const API_URL=`https://api.github.com/repos/${REPOSITORY}/git/ref/heads/${FEED_BRANCH}`;
let retained=null,busy=false;

function revision(value){
 requireThat(typeof value==='string'&&value.length<=100,'INVALID_REVISION');
 const match=/^(\d{4})\.(0[1-9]|1[0-2])-stable\.([1-9]\d*)(\.\d+)*$/.exec(value);
 requireThat(match,'INVALID_REVISION');
 const parts=[Number(match[1]),Number(match[2]),...value.split('-stable.')[1].split('.').map(Number)];
 requireThat(parts.every(Number.isSafeInteger),'INVALID_REVISION');return parts;
}
function compareRevision(left,right){const a=revision(left),b=revision(right);for(let i=0;i<Math.max(a.length,b.length);i++){if((a[i]||0)!==(b[i]||0))return(a[i]||0)>(b[i]||0)?1:-1}return 0}
function currentBuild(){
 const current=W.YGO_BUILD_MANIFEST;
 requireThat(object(current)&&SHA256.test(current.buildId),'INVALID_CURRENT_BUILD');revision(current.revision);
 return{revision:current.revision,buildId:current.buildId,canonicalId:current.canonicalId||'ygo-alpha-1263-canonical-release'};
}
function checkedAt(options){const value=typeof options.now==='function'?options.now():options.now??Date.now(),date=new Date(value);requireThat(Number.isFinite(date.getTime()),'INVALID_CHECK_TIME');return date.toISOString()}
function validateOptions(options){
 requireThat(object(options),'INVALID_OPTIONS');
 for(const key of ['repository','repo'])if(own(options,key))requireThat(options[key]===REPOSITORY,'WRONG_REPOSITORY');
 for(const key of ['branch','feedBranch'])if(own(options,key))requireThat(options[key]===FEED_BRANCH,'WRONG_FEED_BRANCH');
 if(own(options,'manifestPath'))requireThat(options.manifestPath===MANIFEST_PATH,'UNSAFE_MANIFEST_PATH');
 if(own(options,'htmlPath'))requireThat(options.htmlPath===HTML_PATH,'UNSAFE_HTML_PATH');
 for(const key of ['url','manifestUrl'])if(own(options,key))requireThat(options[key]===rawURL(FEED_BRANCH,MANIFEST_PATH),'UNSAFE_URL');
 if(own(options,'htmlUrl'))requireThat(options.htmlUrl===rawURL(FEED_BRANCH,HTML_PATH),'UNSAFE_URL');
 requireThat(typeof fetchAPI(options)==='function','FETCH_UNAVAILABLE');
 requireThat(cryptoAPI()?.subtle&&typeof TextDecoder==='function','VERIFICATION_UNAVAILABLE');
}
function exactURL(value,expected){
 requireThat(typeof value==='string'&&value===expected,'UNSAFE_URL');
 const parsed=new URL(value);requireThat(parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&!parsed.port&&!parsed.hash&&!parsed.search,'UNSAFE_URL');
}
async function sha256(bytes){const hash=await cryptoAPI().subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')}
async function readBounded(response,maximum,expected){
 const length=response.headers?.get?.('content-length'),encoding=response.headers?.get?.('content-encoding');
 // A compressed Content-Length describes transport bytes, not decoded HTML.
 // CORS exposes Content-Length but can hide Content-Encoding. In that case
 // only the counted decoded bytes and the manifest establish the file size.
 const lengthIsDecoded=encoding==='identity'||(!encoding&&response.type!=='cors');
 if(length!==undefined&&length!==null&&length!==''&&lengthIsDecoded){
  requireThat(/^\d+$/.test(String(length)),'INVALID_CONTENT_LENGTH');
  const declared=Number(length);requireThat(Number.isSafeInteger(declared)&&declared<=maximum,'RESPONSE_TOO_LARGE');
  if(expected!==undefined)requireThat(declared===expected,'SIZE_MISMATCH');
 }
 const chunks=[];let total=0,reader;
 try{
  if(response.body?.getReader){reader=response.body.getReader();while(true){const item=await reader.read();if(item.done)break;requireThat(item.value instanceof Uint8Array,'INVALID_RESPONSE_CHUNK');total+=item.value.byteLength;requireThat(total<=maximum&&(expected===undefined||total<=expected),'RESPONSE_TOO_LARGE');chunks.push(item.value)}}
  else{requireThat(typeof response.arrayBuffer==='function','INCOMPLETE_RESPONSE');const bytes=new Uint8Array(await response.arrayBuffer());total=bytes.byteLength;requireThat(total<=maximum&&(expected===undefined||total<=expected),'RESPONSE_TOO_LARGE');chunks.push(bytes)}
 }catch(error){try{await reader?.cancel()}catch(_){}throw error}
 finally{try{reader?.releaseLock()}catch(_){}}
 if(expected!==undefined)requireThat(total===expected,'SIZE_MISMATCH');
 requireThat(total>0,'EMPTY_RESPONSE');const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}return bytes;
}
async function request(url,options,maximum,expected,api=false){
 exactURL(url,api?API_URL:url);
 if(!api)requireThat(url===rawURL(FEED_BRANCH,MANIFEST_PATH)||url===rawURL(FEED_BRANCH,HTML_PATH)||new RegExp('^https://raw\\.githubusercontent\\.com/socramgns/MODERN/[a-f0-9]{40}/(?:app-version\\.json|Analizador_YuGiOh\\.html)$').test(url),'UNSAFE_URL');
 const Controller=W.AbortController||globalThis.AbortController,controller=Controller?new Controller():null;
 const timeout=options.timeoutMs??20000;requireThat(Number.isInteger(timeout)&&timeout>=1000&&timeout<=60000,'INVALID_TIMEOUT');
 const abort=()=>controller?.abort(),signal=options.signal;
 if(signal?.aborted)throw failure('REQUEST_ABORTED');signal?.addEventListener?.('abort',abort,{once:true});
 const timer=controller&&typeof setTimeout==='function'?setTimeout(abort,timeout):null;
 try{
  const response=await fetchAPI(options)(url,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:api?'application/vnd.github+json':'*/*'},signal:controller?.signal||signal});
  requireThat(response&&!response.redirected,'UNSAFE_REDIRECT');if(response.url)exactURL(response.url,url);
  requireThat(response.status!==206,'INCOMPLETE_RESPONSE');
  if(response.ok!==true){const error=failure('HTTP_ERROR');error.httpStatus=response.status;throw error}
  return await readBounded(response,maximum,expected);
 }finally{if(timer!==null)clearTimeout(timer);signal?.removeEventListener?.('abort',abort)}
}
function decode(bytes){try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch(_){throw failure('INVALID_UTF8')}}
function parseJSON(bytes,code){try{return JSON.parse(decode(bytes))}catch(error){if(error.code)throw error;throw failure(code)}}
function normalizeManifest(input,ref){
 requireThat(object(input)&&input.schema===SCHEMA,'INVALID_MANIFEST_SCHEMA');
 revision(input.revision);requireThat(SHA256.test(input.buildId),'INVALID_BUILD_ID');
 requireThat(SHA256.test(input.htmlSha256),'INVALID_HTML_DIGEST');
 requireThat(Number.isSafeInteger(input.bytes)&&input.bytes>0&&input.bytes<=MAX_HTML_BYTES,'INVALID_HTML_SIZE');
 requireThat(input.htmlPath===HTML_PATH,'UNSAFE_HTML_PATH');
 requireThat(COMMIT.test(input.sourceCommit),'INVALID_SOURCE_COMMIT');
 const source=/^entrega\/analizador-yugioh-estable([1-9]\d*)(?:[._-][A-Za-z0-9._-]+)?$/.exec(input.sourceBranch);
 requireThat(typeof input.sourceBranch==='string'&&input.sourceBranch.length<=200&&source,'INVALID_SOURCE_BRANCH');
 requireThat(Number(source[1])===revision(input.revision)[2],'SOURCE_REVISION_MISMATCH');
 for(const key of ['repository','repo','sourceRepository'])if(own(input,key))requireThat(input[key]===REPOSITORY,'WRONG_REPOSITORY');
 if(own(input,'feedBranch'))requireThat(input.feedBranch===FEED_BRANCH,'WRONG_FEED_BRANCH');
 if(own(input,'manifestPath'))requireThat(input.manifestPath===MANIFEST_PATH,'UNSAFE_MANIFEST_PATH');
 for(const key of ['url','downloadUrl','htmlUrl'])if(own(input,key))exactURL(input[key],rawURL(ref,HTML_PATH));
 if(own(input,'manifestUrl'))exactURL(input.manifestUrl,rawURL(ref,MANIFEST_PATH));
 for(const key of ['officiallyCertified','officialSourceCertified','autoInstalled'])requireThat(input[key]!==true,'INVALID_CERTIFICATION_CLAIM');
 const manifest={schema:SCHEMA,revision:input.revision,buildId:input.buildId,htmlSha256:input.htmlSha256,bytes:input.bytes,htmlPath:HTML_PATH,sourceCommit:input.sourceCommit,sourceBranch:input.sourceBranch};
 if(own(input,'version')){requireThat(typeof input.version==='string'&&input.version.length>0&&input.version.length<=120,'INVALID_VERSION');manifest.version=input.version}
 return manifest;
}
function relativeStatus(manifest,current){
 const comparison=compareRevision(manifest.revision,current.revision);
 requireThat(comparison>=0,'OLDER_RELEASE');
 requireThat(comparison!==0||manifest.buildId===current.buildId,'BUILD_CONFLICT');
 requireThat(comparison===0||manifest.buildId!==current.buildId,'BUILD_REVISION_MISMATCH');
 return comparison>0?'UPDATE_AVAILABLE':'UP_TO_DATE';
}
function normalizeSource(source,manifest){
 requireThat(object(source)&&source.repository===REPOSITORY,'WRONG_REPOSITORY');
 requireThat(source.feedBranch===FEED_BRANCH,'WRONG_FEED_BRANCH');
 requireThat(source.immutable===true?COMMIT.test(source.commit):source.immutable===false&&source.commit===null,'INVALID_FEED_COMMIT');
 requireThat(SHA256.test(source.manifestSha256),'INVALID_MANIFEST_DIGEST');
 const ref=source.immutable?source.commit:FEED_BRANCH;
 exactURL(source.manifestUrl,rawURL(ref,MANIFEST_PATH));exactURL(source.htmlUrl,rawURL(ref,HTML_PATH));
 requireThat(source.sourceCommit===manifest.sourceCommit&&source.sourceBranch===manifest.sourceBranch,'SOURCE_METADATA_MISMATCH');
 return{repository:REPOSITORY,feedBranch:FEED_BRANCH,commit:source.commit,immutable:source.immutable,manifestUrl:source.manifestUrl,htmlUrl:source.htmlUrl,manifestSha256:source.manifestSha256,sourceCommit:manifest.sourceCommit,sourceBranch:manifest.sourceBranch};
}
function normalizeCandidate(input){
 requireThat(object(input),'CHECK_REQUIRED');
 const source=input.source,ref=source?.immutable?source.commit:FEED_BRANCH;
 const manifest=normalizeManifest(input.manifest,ref),normalized=normalizeSource(source,manifest);
 requireThat(typeof input.checkedAt==='string'&&Number.isFinite(Date.parse(input.checkedAt)),'INVALID_CHECK_TIME');
 relativeStatus(manifest,currentBuild());return{schema:CANDIDATE_SCHEMA,manifest,source:normalized,checkedAt:input.checkedAt};
}
async function resolveFeed(options){
 let bytes;
 try{bytes=await request(API_URL,options,MAX_API_BYTES,undefined,true)}catch(error){
  // A denied/offline API can fall back to raw bytes. Malformed or redirected
  // successful API responses never downgrade the source validation policy.
  if(['UNSAFE_URL','UNSAFE_REDIRECT','RESPONSE_TOO_LARGE','INCOMPLETE_RESPONSE','INVALID_CONTENT_LENGTH','REQUEST_ABORTED','INVALID_TIMEOUT'].includes(error.code)||options.signal?.aborted)throw error;
  return{commit:null,immutable:false};
 }
 const result=parseJSON(bytes,'INVALID_FEED_RESPONSE');
 requireThat(object(result)&&result.ref===`refs/heads/${FEED_BRANCH}`&&object(result.object)&&result.object.type==='commit'&&COMMIT.test(result.object.sha),'INVALID_FEED_COMMIT');
 if(own(result,'url'))exactURL(result.url,`https://api.github.com/repos/${REPOSITORY}/git/refs/heads/${FEED_BRANCH}`);
 if(own(result.object,'url'))exactURL(result.object.url,`https://api.github.com/repos/${REPOSITORY}/git/commits/${result.object.sha}`);
 return{commit:result.object.sha,immutable:true};
}
async function probe(options){
 const current=currentBuild(),feed=await resolveFeed(options),ref=feed.immutable?feed.commit:FEED_BRANCH;
 const manifestUrl=rawURL(ref,MANIFEST_PATH),htmlUrl=rawURL(ref,HTML_PATH),bytes=await request(manifestUrl,options,MAX_MANIFEST_BYTES);
 const manifest=normalizeManifest(parseJSON(bytes,'INVALID_MANIFEST_JSON'),ref),status=relativeStatus(manifest,current);
 const source={repository:REPOSITORY,feedBranch:FEED_BRANCH,...feed,manifestUrl,htmlUrl,manifestSha256:await sha256(bytes),sourceCommit:manifest.sourceCommit,sourceBranch:manifest.sourceBranch};
 return{schema:CANDIDATE_SCHEMA,manifest,source,checkedAt:checkedAt(options),status,current};
}
async function persist(candidate,metadata={},options={}){
 requireThat(!options.signal?.aborted,'REQUEST_ABORTED');
 const store=W.YGOUpdateStore;if(!store?.commit)return{durable:false,status:'UNAVAILABLE'};
 await store.ready;
 requireThat(!options.signal?.aborted,'REQUEST_ABORTED');
 const state=store.status?.();if(state?.available===false)return{durable:false,status:state.status||'UNAVAILABLE'};
 const payload={schema:CANDIDATE_SCHEMA,manifest:copy(candidate.manifest),source:copy(candidate.source),checkedAt:candidate.checkedAt};
 // The commit invocation is the boundary: cancellation cannot undo a durable
 // receipt or another tab's later work once that transaction has begun.
 requireThat(!options.signal?.aborted,'REQUEST_ABORTED');
 const result=await store.commit('application',payload,{lastCheck:candidate.checkedAt,...metadata});
 requireThat(result?.pass!==false,'PERSISTENCE_FAILED');return{durable:result?.durable===true,status:'STORED'};
}
function errorResult(error){return{pass:false,status:'ERROR',code:error.code||'FETCH_FAILED',issues:[error.code||'FETCH_FAILED'],message:String(error.message||error).slice(0,240),previousPreserved:true,workingCopyPreserved:true,autoInstalled:false,officialSourceCertified:false}}
function cancelledAfterStorage(storage){const committed=storage.status==='STORED';return{...errorResult(failure('REQUEST_ABORTED')),previousPreserved:!committed,storage,cancellationRequestedAfterCommit:committed};}
async function check(options={}){
 if(busy)return errorResult(failure('BUSY'));busy=true;
 try{validateOptions(options);const candidate=await probe(options),storage=await persist(candidate,{},options);if(options.signal?.aborted)return cancelledAfterStorage(storage);retained=copy(candidate);return{pass:true,status:candidate.status,available:candidate.status==='UPDATE_AVAILABLE',...copy(candidate),storage,officialSourceCertified:false,autoInstalled:false,workingCopyPreserved:true}}
 catch(error){return errorResult(error)}finally{busy=false}
}
// Extract one JSON object from the fixed inline header. JSON.parse is the only
// parser: no DOM insertion, script evaluation, Function or executable imports.
function htmlBuild(bytes){
 const html=decode(bytes);
 requireThat(/^\s*<!doctype html>/i.test(html)&&/<html(?:\s|>)/i.test(html)&&/<head(?:\s|>)/i.test(html)&&/<body(?:\s|>)/i.test(html)&&/<\/body>\s*<\/html>\s*$/i.test(html),'INVALID_HTML_SHAPE');
 const pattern=/<script\b[^>]*>\s*window\.YGO_BUILD_MANIFEST\s*=\s*/gi,match=pattern.exec(html);
 requireThat(match,'MISSING_HTML_BUILD');requireThat(!pattern.exec(html),'AMBIGUOUS_HTML_BUILD');
 const start=match.index+match[0].length;requireThat(html[start]==='{','INVALID_HTML_BUILD');
 let depth=0,quoted=false,escaped=false,end=-1;
 for(let i=start;i<html.length&&i-start<131072;i++){
  const char=html[i];if(quoted){if(escaped)escaped=false;else if(char==='\\')escaped=true;else if(char==='"')quoted=false;continue}
  if(char==='"')quoted=true;else if(char==='{')depth++;else if(char==='}'&&--depth===0){end=i+1;break}
 }
 requireThat(end>start&&/^\s*;/.test(html.slice(end,end+80)),'INVALID_HTML_BUILD');
 let build;try{build=JSON.parse(html.slice(start,end))}catch(_){throw failure('INVALID_HTML_BUILD')}
 requireThat(object(build)&&SHA256.test(build.buildId),'INVALID_HTML_BUILD');revision(build.revision);
 requireThat(build.canonicalId===currentBuild().canonicalId,'WRONG_HTML_APPLICATION');return build;
}
async function candidateForDownload(options){
 if(options.candidate)return normalizeCandidate(options.candidate);
 if(retained)return normalizeCandidate(retained);
 const store=W.YGOUpdateStore;if(store?.load){await store.ready;const saved=await store.load('application');if(saved?.issues?.length)throw failure('CORRUPT_STORED_CHECK');if(saved?.current)return normalizeCandidate(saved.current)}
 return await probe(options);
}
async function download(options={}){
 if(busy)return errorResult(failure('BUSY'));busy=true;
 try{
  validateOptions(options);const candidate=await candidateForDownload(options);
  requireThat(relativeStatus(candidate.manifest,currentBuild())==='UPDATE_AVAILABLE','NO_NEW_RELEASE');
  const manifestBytes=await request(candidate.source.manifestUrl,options,MAX_MANIFEST_BYTES);
  requireThat(await sha256(manifestBytes)===candidate.source.manifestSha256,'FEED_CHANGED');
  const observed=normalizeManifest(parseJSON(manifestBytes,'INVALID_MANIFEST_JSON'),candidate.source.immutable?candidate.source.commit:FEED_BRANCH);
  requireThat(JSON.stringify(observed)===JSON.stringify(candidate.manifest),'MANIFEST_CHANGED');
  const bytes=await request(candidate.source.htmlUrl,options,MAX_HTML_BYTES,candidate.manifest.bytes);
  const digest=await sha256(bytes);requireThat(digest===candidate.manifest.htmlSha256,'HTML_DIGEST_MISMATCH');
  const build=htmlBuild(bytes);requireThat(build.buildId===candidate.manifest.buildId&&build.revision===candidate.manifest.revision,'HTML_BUILD_MISMATCH');
  if(!candidate.source.immutable){const after=await request(candidate.source.manifestUrl,options,MAX_MANIFEST_BYTES);requireThat(await sha256(after)===candidate.source.manifestSha256,'FEED_CHANGED')}
  const verifiedAt=checkedAt(options),storage=await persist(candidate,{lastDownload:{verifiedAt,revision:candidate.manifest.revision,buildId:candidate.manifest.buildId,htmlSha256:digest,bytes:bytes.byteLength}},options);
  if(options.signal?.aborted)return cancelledAfterStorage(storage);
  const BlobType=W.Blob||globalThis.Blob,blob=typeof BlobType==='function'?new BlobType([bytes],{type:'text/html;charset=utf-8'}):null;
  retained=copy(candidate);
  return{pass:true,status:'DOWNLOAD_VERIFIED',verified:true,manifest:copy(candidate.manifest),source:copy(candidate.source),checkedAt:candidate.checkedAt,verifiedAt,filename:HTML_PATH,sha256:digest,bytes,blob,storage,autoInstalled:false,workingCopyPreserved:true,officialSourceCertified:false,verificationScope:'KNOWN_REPOSITORY_MANIFEST_SHA256_SIZE_AND_EMBEDDED_BUILD'};
 }catch(error){return errorResult(error)}finally{busy=false}
}
function capabilities(){return{check:typeof(W.fetch)==='function'&&!!cryptoAPI()?.subtle,download:typeof(W.fetch)==='function'&&!!cryptoAPI()?.subtle&&typeof TextDecoder==='function',verifiedDownload:true,automaticInstallation:false,executesDownloadedCode:false,repository:REPOSITORY,feedBranch:FEED_BRANCH,manifestPath:MANIFEST_PATH,htmlPath:HTML_PATH,maxHtmlBytes:MAX_HTML_BYTES,requiresNetwork:true,officialSourceCertified:false}}
W.YGOApplicationUpdater=Object.freeze({check,download,capabilities});
})();

/* Reviewed technical LFLists transport. A recent retrieval is not an official
 * legality certificate. Monthly source headers retain their actual precision. */
(()=>{'use strict';
const W=typeof window==='object'?window:globalThis;
const REPO='ProjectIgnis/LFLists',BRANCH='master',API='https://api.github.com/repos/'+REPO+'/commits/'+BRANCH;
const FILES=Object.freeze({tcg:{file:'0TCG.lflist.conf',label:'TCG'},ocg:{file:'OCG.lflist.conf',label:'OCG'},goat:{file:'GOAT.lflist.conf',label:'GOAT',historical:true,whitelist:true}});
const MAX_BYTES=2*1024*1024,DEFAULT_TIMEOUT_MS=15000;
const clone=x=>typeof structuredClone==='function'?structuredClone(x):JSON.parse(JSON.stringify(x));
function canonical(format){return W.YGOFormats?.keyOf?.(format)||({tcg:'tcg',ocg:'ocg',goat:'goat'})[String(format)]||null;}
function fail(status,error,extra={}){return{pass:false,status,error:String(error?.message||error||status),previousPreserved:true,officiallyCertified:false,currentListProven:false,...extra};}
function parse(text,format,options={}){
 const key=canonical(format),spec=FILES[key];if(!spec)throw Error('UNSUPPORTED_TECHNICAL_FORMAT');
 if(typeof text!=='string'||text.length>MAX_BYTES||text.includes('\0')||/<(?:!doctype|html|script)\b/i.test(text))throw Error('INVALID_LFLIST_BYTES');
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/),headers=lines.filter(l=>/^!/.test(l.trim()));
 if(headers.length!==1)throw Error('EXACTLY_ONE_LFLIST_HEADER_REQUIRED');
 const header=headers[0].trim(),match=header.match(/^!(\d{4})[.-](\d{1,2})(?:[.-](\d{1,2}))? (TCG|OCG|GOAT)$/);
 if(!match||match[4]!==spec.label)throw Error('LFLIST_HEADER_FORMAT_MISMATCH');
 const year=Number(match[1]),month=Number(match[2]),day=match[3]?Number(match[3]):null;
 if(year<1999||year>9999||month<1||month>12)throw Error('INVALID_LFLIST_HEADER_DATE');
 const effectiveMonth=match[1]+'-'+String(month).padStart(2,'0'),effectiveDate=day?effectiveMonth+'-'+String(day).padStart(2,'0'):null;
 if(day&&(!W.YGOFormats?.normalizeDate?.(effectiveDate)||day<1))throw Error('INVALID_LFLIST_HEADER_DATE');
 const now=options.now===undefined?Date.now():Number(new Date(options.now));if(!Number.isFinite(now))throw Error('INVALID_UPDATE_CLOCK');
 const today=new Date(now).toISOString().slice(0,10);if(effectiveMonth>today.slice(0,7)||effectiveDate&&effectiveDate>today)throw Error('LFLIST_NOT_YET_EFFECTIVE');
 if(spec.historical&&(effectiveMonth!=='2005-04'||day!==null))throw Error('UNREVIEWED_GOAT_PERIOD');
 const data=[],seen=new Map();let whitelist=false;
 for(const original of lines){const line=original.trim();if(!line||line.startsWith('#')||line.startsWith('!'))continue;
  if(line==='$whitelist'){if(whitelist||!spec.whitelist)throw Error('UNEXPECTED_WHITELIST_DIRECTIVE');whitelist=true;continue;}
  if(line.startsWith('$'))throw Error('UNSUPPORTED_LFLIST_DIRECTIVE');
  const row=line.match(/^([1-9]\d{0,8})\s+([0-3])(?:\s+--(.*))?$/);if(!row)throw Error('INVALID_LFLIST_ROW');
  const id=Number(row[1]),max=Number(row[2]);if(!Number.isSafeInteger(id)||id<1||id>999999999)throw Error('INVALID_LFLIST_PASSCODE');
  if(seen.has(id)){if(seen.get(id)!==max)throw Error('CONFLICTING_LFLIST_PASSCODE');continue;}
  if(!spec.whitelist&&max===3)throw Error('UNEXPECTED_UNLIMITED_BLACKLIST_ROW');
  seen.set(id,max);data.push({id,max,status:['Forbidden','Limited','Semi-Limited','Legal'][max],name:(row[3]||'').trim()});
 }
 if(!data.length||whitelist!==!!spec.whitelist)throw Error('INCOMPLETE_LFLIST_SNAPSHOT');
 return{format:key,header:header.slice(1),effectiveDate,effectiveMonth,datePrecision:day?'DAY':'MONTH',data,mode:whitelist?'WHITELIST':'BLACKLIST',complete:true,technicalSourceOnly:true,officiallyCertified:false,currentListProven:false};
}
function createClient(dependencies={}){
 const fetcher=dependencies.fetch||((...args)=>W.fetch(...args)),clock=dependencies.now||(()=>Date.now()),crypto=dependencies.crypto||W.crypto||globalThis.crypto;
 const jobs=new Map();
 async function digest(value){if(!crypto?.subtle||typeof TextEncoder!=='function')throw Error('SHA256_UNAVAILABLE');const bytes=typeof value==='string'?new TextEncoder().encode(value):value;return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');}
 async function request(url,options={}){
  const controller=typeof AbortController==='function'?new AbortController():null,timeout=typeof setTimeout==='function'&&controller?setTimeout(()=>controller.abort(),DEFAULT_TIMEOUT_MS):null;
  try{const response=await fetcher(url,{cache:'no-store',credentials:'omit',redirect:'error',headers:{Accept:options.json?'application/vnd.github+json':'text/plain'},...(controller?{signal:controller.signal}:{})});
   if(!response?.ok)throw Error('HTTP_'+(response?.status||'UNAVAILABLE'));
   if(response.redirected||response.status===206)throw Error('UNEXPECTED_PARTIAL_OR_REDIRECTED_SOURCE');
   if(response.url&&response.url!==url)throw Error('UNEXPECTED_SOURCE_REDIRECT');
   const length=Number(response.headers?.get?.('content-length'));if(Number.isFinite(length)&&length>MAX_BYTES)throw Error('SOURCE_EXCEEDS_SIZE_LIMIT');
   let bytes;
   if(response.body?.getReader){const reader=response.body.getReader(),chunks=[];let size=0;try{while(true){const item=await reader.read();if(item.done)break;size+=item.value.byteLength;if(size>MAX_BYTES)throw Error('SOURCE_EXCEEDS_SIZE_LIMIT');chunks.push(item.value);}}catch(error){try{await reader.cancel()}catch(_){}throw error;}finally{try{reader.releaseLock()}catch(_){}}bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}}
   else if(typeof response.arrayBuffer==='function')bytes=new Uint8Array(await response.arrayBuffer());
   else bytes=new TextEncoder().encode(await response.text());
   if(bytes.byteLength>MAX_BYTES)throw Error('SOURCE_EXCEEDS_SIZE_LIMIT');
   let text;if(typeof TextDecoder!=='function')throw Error('UTF8_DECODER_UNAVAILABLE');try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch(_){throw Error('INVALID_SOURCE_UTF8');}
   return{text,bytes};
  }finally{if(timeout!==null)clearTimeout(timeout);}
 }
 async function resolve(){let response,value;try{response=await request(API,{json:true});}catch(error){if(/^(?:UNEXPECTED_|SOURCE_EXCEEDS_|INVALID_)/.test(String(error?.message||error)))throw error;return{commit:null,apiError:String(error?.message||error)}}
  try{value=JSON.parse(response.text);}catch(_){throw Error('INVALID_SOURCE_API_JSON');}
  if(!value||!/^[a-f0-9]{40}$/.test(String(value.sha||'')))throw Error('INVALID_SOURCE_COMMIT');return{commit:value.sha,apiError:null};
 }
 async function checkMany(formats,options={}){
  const keys=[...new Set(formats.map(canonical))];if(keys.some(key=>!FILES[key]))return fail('PENDING_UNSUPPORTED_PROVIDER','No reviewed LFLists provider for this format.');
  const now=options.now===undefined?clock():Number(new Date(options.now)),checkedAt=Number.isFinite(now)?new Date(now).toISOString():null;
  if(!checkedAt)return fail('INVALID_UPDATE_CLOCK');if(options.online===false||W.navigator?.onLine===false)return fail('OFFLINE_USING_LAST_GOOD');
  try{
   const source=await resolve(),ref=source.commit||BRANCH,urls=Object.fromEntries(keys.map(key=>[key,'https://raw.githubusercontent.com/'+REPO+'/'+ref+'/'+FILES[key].file]));
   const first={};for(const key of keys)first[key]=await request(urls[key]);
   // Span the whole candidate set: a moving branch must be stable across both
   // reads before any format is offered for installation.
   if(!source.commit)for(const key of keys){const second=await request(urls[key]);if(await digest(first[key].bytes)!==await digest(second.bytes))throw Error('SOURCE_CHANGED_DURING_DOUBLE_READ');}
   const results=[];
   for(const key of keys){const parsed=parse(first[key].text,key,{now}),contentSha256=await digest(first[key].bytes),current=options.current?.[key]||W.YGOFormats?.getSnapshot?.(key),currentPeriod=current?.effectiveMonth||current?.effectiveDate?.slice(0,7);
    if(currentPeriod&&parsed.effectiveMonth<currentPeriod)throw Error('SOURCE_LIST_OLDER_THAN_ACTIVE_SNAPSHOT');
    const providerVersion=(source.commit?'git:'+source.commit:'sha256:'+contentSha256),snapshot={...parsed,version:'LFLists:'+parsed.header+':'+(source.commit||contentSha256),providerVersion,providerId:'ProjectIgnis/LFLists',source:urls[key],sourceCommit:source.commit,contentSha256,checkedAt,retrievalMode:source.commit?'IMMUTABLE_GIT_COMMIT':'RAW_BRANCH_DOUBLE_READ'};
    const unchanged=current?.contentSha256===contentSha256;
    results.push({pass:true,status:unchanged?'SOURCE_UNCHANGED':'CANDIDATE_VALIDATED',format:key,snapshot,unchanged,checkedAt,sourceApiError:source.apiError,officiallyCertified:false,currentListProven:false,limitations:['Technical LFLists snapshot; not official format availability.','Monthly headers do not establish an exact effective day.','A catalogue or list update does not implement new card effects.']});
   }
   return{pass:true,status:'CANDIDATES_VALIDATED',results,checkedAt,sourceCommit:source.commit,retrievalMode:source.commit?'IMMUTABLE_GIT_COMMIT':'RAW_BRANCH_DOUBLE_READ',officiallyCertified:false,currentListProven:false};
  }catch(error){return fail('BANLIST_CHECK_FAILED',error,{checkedAt});}
 }
 function check(format,options={}){const key=canonical(format);if(!FILES[key])return Promise.resolve(fail('PENDING_UNSUPPORTED_PROVIDER','No reviewed LFLists provider for '+format));if(jobs.has(key))return jobs.get(key);const job=checkMany([key],options).then(result=>result.pass?result.results[0]:result);jobs.set(key,job);return job.finally(()=>{if(jobs.get(key)===job)jobs.delete(key)});}
 return Object.freeze({check,checkAll:options=>checkMany(Object.keys(FILES),options||{})});
}
const client=createClient();
function capabilities(){return{schema:'ygo-banlist-update-capabilities/v1',providerId:'ProjectIgnis/LFLists',repository:REPO,branch:BRANCH,formats:clone(FILES),transport:'COMMIT_API_IMMUTABLE_RAW_OR_DOUBLE_READ_RAW_BRANCH',officiallyCertified:false,currentListProven:false,unsupportedFormats:['tcgTraditional','master','duelLinksSpeed','duelLinksRush','rush','speedDuel','timeWizard'],limitations:['Known technical files only.','No digital availability, Skills, Legend or event-pool certification.']};}
async function refresh(options={}){return W.YGOFormats?.refreshStaleSnapshots?.(options)||fail('FORMAT_ENGINE_UNAVAILABLE');}
function register(){const formats=W.YGOFormats;if(!formats)return false;for(const key of Object.keys(FILES))formats.registerProvider(key,async(_stage,options)=>{const result=await client.check(key,options);if(!result.pass)throw Error(result.error||result.status);return result.snapshot;});return true;}
W.YGOBanlistUpdater=Object.freeze({check:client.check,checkAll:client.checkAll,refresh,capabilities,parse,createClient,register});register();
})();

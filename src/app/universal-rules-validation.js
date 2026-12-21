/* Validate complete, same-core rule releases. Hashes establish consistency of
 * retrieved bytes; the fixed publisher or explicit file import supplies trust.
 * Card text never supplies executable effect rules. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.YGOUniversalRulesValidation=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const names=['card-data.json.gz','scripts.json.gz','script-sources.json.gz'];
 const limits=[32*1024*1024,96*1024*1024,12*1024*1024];
 const keys=['coreHash','sdkHash','scriptsCommit','scriptsManifestHash','cardDataHash','protocolVersion'];
 const hex=/^[a-f0-9]{64}$/,commit=/^[a-f0-9]{40}$/;
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const fail=(code,detail)=>{throw Object.assign(new Error(code+(detail?': '+detail:'')),{code});};
 function requireThat(ok,code,detail){if(!ok)fail(code,detail);}
 const integer=(n,min=0,max=0xffffffff)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const safePath=name=>typeof name==='string'&&name.length<200&&!name.includes('\\')&&!name.startsWith('/')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!['__proto__','constructor','prototype'].includes(x));
 function parse(bytes){
  let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch(_){fail('RULES_INVALID_JSON');}
  const visit=[value];while(visit.length){const item=visit.pop();if(item&&typeof item==='object')for(const key of Object.keys(item)){requireThat(!['__proto__','constructor','prototype'].includes(key),'RULES_UNSAFE_KEY');if(typeof item[key]==='object')visit.push(item[key]);}}
  return value;
 }
 async function sha(bytes,cryptoAPI=globalThis.crypto){requireThat(cryptoAPI?.subtle,'RULES_HASH_UNAVAILABLE');return Array.from(new Uint8Array(await cryptoAPI.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');}
 function release(value,current){
  requireThat(object(value)&&value.schema==='ygo-native-rules-release/v1','RULES_RELEASE_SCHEMA');
  requireThat(integer(value.sequence,1,Number.MAX_SAFE_INTEGER)&&JSON.stringify(value.nativeApi)==='[11,0]','RULES_API_OR_SEQUENCE');
  requireThat(object(value.binding)&&keys.every(key=>typeof value.binding[key]==='string')&&keys.slice(0,5).every(key=>key==='scriptsCommit'?commit.test(value.binding[key]):hex.test(value.binding[key])),'RULES_BINDING');
  requireThat(commit.test(value.cardDataCommit)&&object(value.assets)&&object(value.files),'RULES_SOURCE_MANIFEST');
  if(current)for(const key of ['coreHash','sdkHash','protocolVersion'])requireThat(value.binding[key]===current[key],'RULES_NEW_HTML_REQUIRED',key);
  requireThat(value.scope?.officialPoolVerified===false&&value.scope?.competitiveProvisional===true,'RULES_SCOPE');
  const m=value.assets,b=value.binding;
  requireThat(m.cardDataHash===b.cardDataHash&&m.scriptsCommit===b.scriptsCommit&&m.scriptsManifestHash===b.scriptsManifestHash&&m.cardDataCommit===value.cardDataCommit,'RULES_ASSET_BINDING');
  requireThat(m.applicationLicenseChanged===false&&object(m.files)&&object(m.counts),'RULES_ASSET_MANIFEST');
  requireThat(Object.keys(value.files).sort().join('|')===names.slice().sort().join('|'),'RULES_RESOURCE_SET');
  let compressed=0;
  names.forEach((name,i)=>{const row=value.files[name];requireThat(object(row)&&integer(row.bytes,1,32*1024*1024)&&integer(row.rawBytes,1,limits[i])&&hex.test(row.sha256)&&hex.test(row.rawSha256),'RULES_RESOURCE_DESCRIPTOR',name);compressed+=row.bytes;
   const rawName=name.slice(0,-3),original=m.files[rawName];requireThat(original?.bytes===row.rawBytes&&original?.sha256===row.rawSha256,'RULES_RAW_SOURCE_DESCRIPTOR',name);
   if(i<2)requireThat(m.files[name]?.bytes===row.bytes&&m.files[name]?.sha256===row.sha256,'RULES_PACKED_SOURCE_DESCRIPTOR',name);
  });
  requireThat(compressed<=48*1024*1024,'RULES_TOTAL_SIZE');
  requireThat(object(value.notices)&&typeof value.notices.COPYING==='string'&&typeof value.notices.README==='string','RULES_SOURCE_NOTICES');
  return value;
 }
 function card(value,code){
  requireThat(object(value)&&value.code===Number(code)&&integer(value.code,1),'RULES_CARD_CODE',code);
  for(const field of ['alias','type','level','attribute','lscale','rscale','link_marker'])requireThat(integer(value[field]),'RULES_CARD_FIELD',field);
  requireThat(value.type>0,'RULES_CARD_TYPE');
  for(const field of ['attack','defense'])requireThat(integer(value[field],-0x80000000,0x7fffffff),'RULES_CARD_FIELD',field);
  requireThat(typeof value.race==='string'&&/^(0|[1-9][0-9]*)$/.test(value.race)&&BigInt(value.race)<=(1n<<64n)-1n,'RULES_CARD_RACE');
  requireThat(Array.isArray(value.setcodes)&&value.setcodes.length<=4&&value.setcodes.every(n=>integer(n,1,65535)),'RULES_CARD_SETCODES');
 }
 async function validate(input,options={}){
  const r=release(input.release,options.currentBinding),raws=[input.cardDataBytes,input.scriptsBytes,input.scriptSourcesBytes];
  for(let i=0;i<names.length;i++){const bytes=raws[i],row=r.files[names[i]];requireThat(bytes instanceof Uint8Array&&bytes.length===row.rawBytes,'RULES_RAW_SIZE',names[i]);requireThat(await sha(bytes,options.crypto)===row.rawSha256,'RULES_RAW_HASH',names[i]);}
  const [data,scripts,index]=raws.map(parse),m=r.assets;
  requireThat(data.schema==='ygo-universal-card-data/v1'&&data.sourceCommit===r.cardDataCommit&&object(data.cardDataMap)&&object(data.recordsBySource)&&object(data.selectedSource),'RULES_CARD_PACK');
  requireThat(scripts.schema==='ygo-universal-script-data/v1'&&scripts.sourceCommit===r.binding.scriptsCommit&&object(scripts.scriptsMap)&&object(scripts.aliases),'RULES_SCRIPT_PACK');
  requireThat(index.schema==='ygo-universal-script-sources/v1'&&index.commit===r.binding.scriptsCommit&&Array.isArray(index.files),'RULES_SCRIPT_INDEX');
  const map=data.cardDataMap,records=data.recordsBySource;let all=0;
  requireThat(object(records['cards.cdb']),'RULES_PRIMARY_SOURCE');
  for(const [source,entries]of Object.entries(records)){
   requireThat(/^cards(?:-rush|-skills|-unofficial|-skills-unofficial)?\.cdb$/.test(source)&&object(entries),'RULES_CARD_SOURCE');
   for(const [code,record]of Object.entries(entries)){
    requireThat(/^[1-9][0-9]*$/.test(code)&&object(record)&&object(record.data)&&record.data.code===Number(code)&&object(record.sourceTags)&&integer(record.sourceTags.ot),'RULES_CARD_RECORD');
    if(record.data.type>0)card(record.data,code);else requireThat(record.data.type===0,'RULES_EXCLUDED_CARD_TYPE');
    all++;
   }
  }
  for(const [code,value]of Object.entries(map)){card(value,code);const record=records[data.selectedSource[code]]?.[code];requireThat(record&&JSON.stringify(value)===JSON.stringify(record.data),'RULES_SELECTED_CARD_MISMATCH',code);}
  requireThat(all===m.counts.cardRecords&&Object.keys(map).length===m.counts.runtimeDataEntries,'RULES_CARD_COUNTS');
  requireThat(Array.isArray(data.runtimeExclusions)&&data.runtimeExclusions.length===m.counts.runtimeExclusions&&Object.keys(data.selectedSource).length===m.counts.uniquePasscodes,'RULES_EXCLUSION_COUNTS');
  for(const row of data.runtimeExclusions)requireThat(row.reason==='ZERO_CARD_TYPE'&&row.runtimeUsable===false&&records[row.source]?.[row.code]?.data?.type===0&&!own(map,String(row.code)),'RULES_INVALID_EXCLUSION');
  const scriptMap=scripts.scriptsMap,sourceFiles=new Map(),encoder=new TextEncoder();let bytes=0,lua=0;
  for(const row of index.files){requireThat(object(row)&&safePath(row.path)&&!sourceFiles.has(row.path)&&integer(row.bytes,1,8*1024*1024)&&hex.test(row.sha256),'RULES_SCRIPT_SOURCE_DESCRIPTOR');sourceFiles.set(row.path,row);}
  for(const [path,text]of Object.entries(scriptMap)){
   requireThat(safePath(path)&&path.endsWith('.lua')&&typeof text==='string','RULES_SCRIPT_PATH');
   const record=sourceFiles.get(path),raw=encoder.encode(text);requireThat(record&&record.bytes===raw.length&&record.sha256===await sha(raw,options.crypto),'RULES_SCRIPT_SOURCE_HASH',path);bytes+=raw.length;lua++;
  }
  requireThat(lua===m.counts.luaFiles&&lua===index.luaFiles&&bytes===m.counts.luaBytes&&bytes===index.luaBytes,'RULES_SCRIPT_COUNTS');
  requireThat(index.files.filter(row=>row.path.endsWith('.lua')).length===lua,'RULES_SCRIPT_SOURCE_SET');
  for(const [name,path]of Object.entries(scripts.aliases))requireThat(safePath(name)&&!name.includes('/')&&name.endsWith('.lua')&&own(scriptMap,path)&&(!own(scriptMap,name)||scriptMap[name]===scriptMap[path]),'RULES_SCRIPT_ALIAS',name);
  requireThat(Object.keys(scripts.aliases).length===index.lookupAliasCount&&index.lookupAliasCount===m.counts.scriptAliases,'RULES_ALIAS_COUNTS');
  for(const name of ['constant.lua','utility.lua'])requireThat(typeof scriptMap[name]==='string'&&scriptMap[name].length>0,'RULES_COMMON_SCRIPT',name);
  for(const [name,text]of Object.entries(r.notices)){const path=name==='COPYING'?'COPYING':'README.md',record=sourceFiles.get(path),raw=encoder.encode(text);requireThat(record&&raw.length===record.bytes&&await sha(raw,options.crypto)===record.sha256,'RULES_NOTICE_HASH',name);}
  return {pass:true,binding:r.binding,cardDataPack:data,scriptsPack:scripts,scriptSourcesPack:index,counts:m.counts};
 }
 async function inflate(bytes,expected){
  requireThat(typeof DecompressionStream==='function','RULES_DECOMPRESSION_UNAVAILABLE');
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),chunks=[];let length=0;
  try{while(true){const part=await reader.read();if(part.done)break;length+=part.value.length;requireThat(length<=expected,'RULES_DECOMPRESSED_SIZE');chunks.push(part.value);}}catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
  requireThat(length===expected,'RULES_DECOMPRESSED_SIZE');const out=new Uint8Array(length);let at=0;for(const part of chunks){out.set(part,at);at+=part.length;}return out;
 }
 async function unpack(packet,options={}){
  const r=release(packet.release,options.currentBinding),raw=[];
  for(const name of names){const bytes=packet.files[name],row=r.files[name];requireThat(bytes instanceof Uint8Array&&bytes.length===row.bytes&&await sha(bytes,options.crypto)===row.sha256,'RULES_COMPRESSED_HASH',name);raw.push(await inflate(bytes,row.rawBytes));}
  return validate({release:r,cardDataBytes:raw[0],scriptsBytes:raw[1],scriptSourcesBytes:raw[2]},options);
 }
 return Object.freeze({release,validate,unpack,parse,sha,names:Object.freeze(names)});
});

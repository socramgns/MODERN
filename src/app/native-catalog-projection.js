/* Project UI metadata from an already integrity-checked native source pack.
 * Exact passcodes supply identity; names never select or replace a passcode.
 * The native core continues to use its original exact-width data map. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.YGONativeCatalogProjection=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const FILES=['cards.cdb','cards-rush.cdb','cards-skills.cdb','cards-unofficial.cdb','cards-skills-unofficial.cdb'];
 const ROW=['id','name','desc','typeBits','attribute','sourceUpdatedAt','source','race','atk','def','packedLevel','setcode','ot','alias','category'];
 const BINDING=['coreHash','sdkHash','scriptsCommit','scriptsManifestHash','cardDataHash','protocolVersion'];
 const HASH=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/,U64=(1n<<64n)-1n;
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
 const clone=x=>structuredClone(x),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const fail=(code,detail)=>{throw Object.assign(new Error(code+(detail?': '+detail:'')),{code});};
 const requireThat=(value,code,detail)=>{if(!value)fail(code,detail);};
 const integer=(n,min=0,max=0xffffffff)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 function safe(value){const todo=[value];while(todo.length){const x=todo.pop();if(x&&typeof x==='object')for(const k of Object.keys(x)){requireThat(!['__proto__','prototype','constructor'].includes(k),'NATIVE_CATALOGUE_UNSAFE_KEY');if(x[k]&&typeof x[k]==='object')todo.push(x[k]);}}}
 function word(value,label){
  requireThat(typeof value==='string'&&/^-?(0|[1-9][0-9]*)$/.test(value),'NATIVE_CATALOGUE_WORD',label);
  const n=BigInt(value);requireThat(n>=-(1n<<63n)&&n<=U64,'NATIVE_CATALOGUE_WORD',label);return n&U64;
 }
 function exactNumber(value,label){
  const n=Number(value);requireThat(Number.isInteger(n)&&BigInt(n)===value,'NATIVE_CATALOGUE_INEXACT_INTEGER',label);return n;
 }
 function validateBinding(binding,manifest,pack){
  requireThat(object(binding)&&BINDING.every(k=>typeof binding[k]==='string'),'NATIVE_CATALOGUE_BINDING');
  requireThat(BINDING.slice(0,5).every(k=>k==='scriptsCommit'?COMMIT.test(binding[k]):HASH.test(binding[k])),'NATIVE_CATALOGUE_BINDING');
  requireThat(binding.protocolVersion==='ocgcore-wasm/0.1.7-api11.0-local-patched','NATIVE_CATALOGUE_PROTOCOL');
  requireThat(object(manifest)&&manifest.schema==='ygo-universal-assets/v1'&&manifest.cardDataHash===binding.cardDataHash&&manifest.scriptsCommit===binding.scriptsCommit&&manifest.scriptsManifestHash===binding.scriptsManifestHash,'NATIVE_CATALOGUE_ASSET_BINDING');
  requireThat(object(pack)&&pack.schema==='ygo-universal-card-data/v1'&&COMMIT.test(pack.sourceCommit||'')&&pack.sourceCommit===manifest.cardDataCommit,'NATIVE_CATALOGUE_SOURCE_COMMIT');
 }
 function validateRows(snapshot,label){
  requireThat(object(snapshot)&&Array.isArray(snapshot.rows)&&snapshot.rows.length>0&&snapshot.rows.length<=100000&&object(snapshot.manifest),'NATIVE_CATALOGUE_SNAPSHOT',label);
  const map=new Map();for(const row of snapshot.rows){requireThat(Array.isArray(row)&&row.length===15&&integer(row[0],1)&&!map.has(row[0])&&typeof row[1]==='string'&&row[1].trim(),'NATIVE_CATALOGUE_RETAINED_ROW',label);map.set(row[0],row);}return map;
 }
 function physical(record,name,source){
  const data=record.data,tags=record.sourceTags,raw=record.raw;
  requireThat(object(data)&&object(tags)&&object(raw)&&integer(data.code,1)&&typeof record.name==='string'&&typeof record.description==='string'&&record.description.length<=262144,'NATIVE_CATALOGUE_RECORD');
  for(const field of ['alias','type','attribute','level','lscale','rscale','link_marker'])requireThat(integer(data[field]),'NATIVE_CATALOGUE_DATA_FIELD',field);
  requireThat(integer(data.attack,-0x80000000,0x7fffffff)&&integer(data.defense,-0x80000000,0x7fffffff)&&integer(raw.defense,-0x80000000,0x7fffffff)&&integer(raw.level),'NATIVE_CATALOGUE_STATISTICS');
  const race=word(raw.race,'race'),setcode=word(raw.setcode,'setcode'),category=word(tags.category,'category');
  requireThat(typeof data.race==='string'&&String(race)===data.race,'NATIVE_CATALOGUE_RACE_MISMATCH');
  const setcodes=[];for(let i=0n;i<64n;i+=16n){const code=Number((setcode>>i)&65535n);if(code)setcodes.push(code);}
  requireThat(same(setcodes,data.setcodes),'NATIVE_CATALOGUE_SETCODE_MISMATCH');
  requireThat(data.level===(raw.level&255)&&data.lscale===(raw.level>>>24)&&data.rscale===((raw.level>>>16)&255),'NATIVE_CATALOGUE_LEVEL_MISMATCH');
  const link=!!(data.type&0x4000000);
  requireThat(data.defense===(link?0:raw.defense)&&data.link_marker===(link?raw.defense:0),'NATIVE_CATALOGUE_DEFENSE_MISMATCH');
  requireThat(integer(tags.ot)&&data.alias!==data.code,'NATIVE_CATALOGUE_IDENTITY');
  // The compact UI row requires numbers here. Reject unrepresentable words
  // instead of rounding them; core data itself never passes through this row.
  // CDB categories are SQLite signed storage words (often sign-extended
  // 32-bit masks). Recover that exact signed value from the pack's u64 word.
  const signedCategory=category>=(1n<<63n)?category-(1n<<64n):category;
  return[data.code,name,record.description,data.type,data.attribute,0,source,exactNumber(race,'race'),data.attack,raw.defense,raw.level,String(setcode),tags.ot,data.alias,exactNumber(signedCategory,'category')];
 }
 async function build(input,options={}){
  requireThat(object(input),'NATIVE_CATALOGUE_INPUT');safe(input);
  const {cardDataPack:pack,assetsManifest:assets,binding,current,base,checkedAt}=input;
  validateBinding(binding,assets,pack);
  requireThat(typeof checkedAt==='string'&&Number.isFinite(Date.parse(checkedAt)),'NATIVE_CATALOGUE_CHECKED_AT');
  const old=validateRows(current,'current'),original=validateRows(base,'base');
  for(const id of original.keys())requireThat(old.has(id),'NATIVE_CATALOGUE_BASE_ID_MISSING',String(id));
  requireThat(object(pack.recordsBySource)&&object(pack.cardDataMap)&&object(pack.selectedSource)&&same(pack.selectionPolicy,FILES),'NATIVE_CATALOGUE_SOURCE_INVENTORY');
  requireThat(same(Object.keys(pack.recordsBySource).sort(),FILES.slice().sort()),'NATIVE_CATALOGUE_SOURCE_INVENTORY');
  const sources=assets.sources?.databases;
  requireThat(Array.isArray(sources)&&sources.length===FILES.length,'NATIVE_CATALOGUE_SOURCE_RECEIPTS');
  const sourceByFile=new Map();
  for(const source of sources){
   requireThat(object(source)&&FILES.includes(source.file)&&!sourceByFile.has(source.file)&&source.commit===pack.sourceCommit&&source.url==='https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/'+pack.sourceCommit+'/'+source.file&&integer(source.bytes,1,32*1024*1024)&&integer(source.records)&&HASH.test(source.sha256||''),'NATIVE_CATALOGUE_SOURCE_RECEIPT');
   sourceByFile.set(source.file,{...clone(source),authority:'SECONDARY_TECHNICAL_PROJECT_IGNIS'});
  }
  const records=new Map(),primary=new Map(),rush=new Map();let total=0;
  for(const file of FILES){
   const entries=pack.recordsBySource[file];requireThat(object(entries)&&Object.keys(entries).length===sourceByFile.get(file).records,'NATIVE_CATALOGUE_SOURCE_COUNT',file);
   for(const [key,record]of Object.entries(entries)){
    requireThat(/^[1-9][0-9]*$/.test(key)&&object(record)&&record.data?.code===Number(key),'NATIVE_CATALOGUE_PASSCODE');
    const row=physical(record,record.name,file);total++;
    if(file==='cards.cdb')primary.set(row[0],{record,row});
    if(file==='cards-rush.cdb')rush.set(row[0],{record,row});
    if(!records.has(row[0]))records.set(row[0],{record,row,file});
   }
  }
  requireThat(total===assets.counts?.cardRecords&&records.size===assets.counts?.uniquePasscodes,'NATIVE_CATALOGUE_RECORD_COUNTS');
  for(const [id,found]of records){
   requireThat(pack.selectedSource[id]===found.file,'NATIVE_CATALOGUE_SELECTION_MISMATCH',String(id));
   if(found.record.data.type>0)requireThat(own(pack.cardDataMap,String(id))&&same(pack.cardDataMap[id],found.record.data),'NATIVE_CATALOGUE_RUNTIME_DATA_MISMATCH',String(id));
   else requireThat(!own(pack.cardDataMap,String(id)),'NATIVE_CATALOGUE_ZERO_TYPE_DATA');
  }
  requireThat(Object.keys(pack.cardDataMap).length===assets.counts.runtimeDataEntries,'NATIVE_CATALOGUE_RUNTIME_COUNT');
  const output=[],missing=[],renamed={},retained=new Set();
  for(const row of current.rows){
   const found=records.get(row[0]);retained.add(row[0]);
   if(found){
    const next=found.row.slice();next[1]=row[1];output.push(next);
    if(found.record.name!==row[1])renamed[row[0]]={canonicalName:found.record.name,legacyNames:[...new Set([row[1],...(current.manifest.canonicalNames?.[row[0]]?.legacyNames||[])])],source:found.file,passcodeMatched:true};
   }else{output.push(clone(row));missing.push({id:row[0],name:row[1],source:row[6],reason:'PASSCODE_NOT_IN_PINNED_BABELCDB_SNAPSHOT'});}
  }
  const additions=new Map((current.manifest.addedPrimarySourceMatches||[]).map(item=>[item.id,clone(item)]));
  for(const id of [...primary.keys()].sort((a,b)=>a-b)){
   if(retained.has(id))continue;
   const found=primary.get(id);requireThat(found.record.data.type>0,'NATIVE_CATALOGUE_NEW_ZERO_TYPE_ID',String(id));
   output.push(found.row.slice());retained.add(id);
   additions.set(id,{id,name:found.record.name,source:'cards.cdb',firstSourceCommit:pack.sourceCommit,firstSourceVersion:pack.sourceCommit,reason:'EXACT_PASSCODE_FROM_PINNED_PRIMARY_TECHNICAL_SOURCE'});
  }
  const rushAdditions=new Map((current.manifest.addedRushSourceMatches||[]).map(item=>[item.id,clone(item)])),rushExclusions=[];
  let usableRush=0;
  for(const id of [...rush.keys()].sort((a,b)=>a-b)){
   const found=rush.get(id),reason=found.record.data.type===0?'NO_USABLE_NATIVE_TYPE':!(found.record.sourceTags.ot&512)?'NO_RUSH_SCOPE_FLAG':pack.selectedSource[id]!=='cards-rush.cdb'?'SHADOWED_BY_PRIORITY_SOURCE':null;
   if(reason){rushExclusions.push({id,reason});continue;}
   usableRush++;
   if(retained.has(id))continue;
   output.push(found.row.slice());retained.add(id);
   rushAdditions.set(id,{id,name:found.record.name,source:'cards-rush.cdb',firstSourceCommit:pack.sourceCommit,firstSourceVersion:pack.sourceCommit,reason:'EXACT_PASSCODE_FROM_PINNED_RUSH_TECHNICAL_SOURCE'});
  }
  const aliases={},sourceFamilies={};
  for(const row of output){if(row[13]>0)aliases[row[0]]=row[13];sourceFamilies[row[6]]=(sourceFamilies[row[6]]||0)+1;}
  for(const [key,target]of Object.entries(aliases)){
   const seen=new Set([Number(key)]);let cursor=target;
   while(own(aliases,String(cursor))){requireThat(!seen.has(cursor),'NATIVE_CATALOGUE_ALIAS_CYCLE',key);seen.add(cursor);cursor=aliases[cursor];}
   requireThat(retained.has(target)||original.get(Number(key))?.[13]===target,'NATIVE_CATALOGUE_NEW_DANGLING_ALIAS',key);
  }
  const unknownMonsterIds=output.filter(row=>(row[3]&1)&&(!Number.isFinite(row[8])||!Number.isFinite(row[9]))).map(row=>row[0]);
  const cryptoAPI=options.crypto||globalThis.crypto;requireThat(cryptoAPI?.subtle,'NATIVE_CATALOGUE_HASH_UNAVAILABLE');
  const digest=await cryptoAPI.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(output)));
  const cardsSha256=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  const manifest={...clone(current.manifest),schemaVersion:2,rowSchema:ROW.slice(),sourceRepository:'https://github.com/ProjectIgnis/BabelCDB.git',sourceCommit:pack.sourceCommit,sourceVersion:pack.sourceCommit,
   retrievedAt:checkedAt,hashEncoding:'JSON.stringify/UTF-8',retrievalMode:'IMMUTABLE_COMMIT',cataloguePolicy:'RETAIN_ORIGINAL_PASSCODES_AND_INCLUDE_PINNED_PRIMARY_AND_RUSH_TECHNICAL_SOURCES',
   cardCount:output.length,matchedSourceCount:output.length-missing.length,unknownSourceCount:missing.length,unknownMonsterCount:unknownMonsterIds.length,unknownMonsterIds,
   metadataAuthority:'SECONDARY_TECHNICAL_PROJECT_IGNIS_NOT_OFFICIAL_RULING_CERTIFICATION',cardsSha256,sources:FILES.map(file=>sourceByFile.get(file)),sourceFamilies,canonicalNames:renamed,aliases,unmatchedLegacyRows:missing,
   addedPrimarySourceMatches:[...additions.values()].sort((a,b)=>a.id-b.id),nativeRulesBinding:clone(binding),
   addedRushSourceMatches:[...rushAdditions.values()].sort((a,b)=>a.id-b.id),
   sourceTimestamps:{available:false,missingValue:0,meaning:'SOURCE_UPDATE_TIME_NOT_INCLUDED_IN_NATIVE_PACK'},
   primarySourceCoverage:{source:'cards.cdb',sourceCommit:pack.sourceCommit,recordCount:primary.size,representedPasscodes:primary.size,missingPasscodes:[],completeTechnicalSnapshot:true,officialAvailabilityVerified:false,scope:'PINNED_SECONDARY_TECHNICAL_PASSCODES_INCLUDING_ALTERNATIVE_IDENTITIES'},
   rushSourceCoverage:{source:'cards-rush.cdb',sourceCommit:pack.sourceCommit,recordCount:rush.size,usableRecordCount:usableRush,representedPasscodes:usableRush,excludedPasscodes:rushExclusions,missingPasscodes:[],completeTechnicalSnapshot:true,officialAvailabilityVerified:false,tcgEligibilityInferred:false,scope:'PINNED_SELECTED_RUSH_PASSCODES_WITH_USABLE_NATIVE_TYPE_AND_RUSH_SCOPE_FLAG'}};
  if(base.manifest.historicalStatistics!==undefined)manifest.historicalStatistics=clone(base.manifest.historicalStatistics);else delete manifest.historicalStatistics;
  return{schema:'ygo-runtime-catalogue/v1',hashEncoding:'JSON.stringify/UTF-8',sourceCommit:pack.sourceCommit,sourceVersion:pack.sourceCommit,retrievalMode:manifest.retrievalMode,
   verification:{kind:'PREVALIDATED_NATIVE_DATA_PACKAGE',sourceBytesRecheckedInBrowser:false,officialIdentityCertified:false},checkedAt,rows:output,manifest,nativeRulesBinding:clone(binding)};
 }
 return Object.freeze({build});
});

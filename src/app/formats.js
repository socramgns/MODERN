/* Construction rules and versioned restriction snapshots. This is not a duel
 * simulator or a claim that a declared list is independently official. */
(()=>{'use strict';
const W=typeof window==='object'?window:globalThis;
const arr=x=>Array.isArray(x)?x:[],own=(x,k)=>Object.prototype.hasOwnProperty.call(x||{},k);
const clone=x=>typeof structuredClone==='function'?structuredClone(x):JSON.parse(JSON.stringify(x));
const freeze=x=>{if(x&&typeof x==='object'){Object.freeze(x);for(const y of Object.values(x))if(y&&typeof y==='object'&&!Object.isFrozen(y))freeze(y)}return x};
const normalize=x=>String(x??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const sourceURL=x=>/^https:\/\/[^\s/?#]+(?:[/?#][^\s]*)?$/.test(String(x||''))&&String(x).length<=2048;
const aliases={tcg:'tcg',tcgadvanced:'tcg',tcgtraditional:'tcgTraditional',ocg:'ocg',master:'master',masterduel:'master',duellinks:'duelLinksSpeed',duellinksspeed:'duelLinksSpeed',duellinksrush:'duelLinksRush',rush:'rush',rushduel:'rush',speedduel:'speedDuel',goat:'goat',goatformat:'goat',timewizard:'timeWizard'};
const keyOf=x=>aliases[normalize(x)]||null;
const policies=freeze({
 tcg:{mainMin:40,mainMax:60,extraMax:15,sideMax:15,skills:0,restrictionMode:'PER_IDENTITY',pool:'TCG'},
 tcgTraditional:{mainMin:40,mainMax:60,extraMax:15,sideMax:15,skills:0,restrictionMode:'PER_IDENTITY',pool:'TCG',forbiddenMaximum:1},
 ocg:{mainMin:40,mainMax:60,extraMax:15,sideMax:15,skills:0,restrictionMode:'PER_IDENTITY',pool:'OCG'},
 master:{mainMin:40,mainMax:60,extraMax:15,sideMax:0,skills:0,restrictionMode:'PER_IDENTITY',pool:'DIGITAL_VERSIONED'},
 duelLinksSpeed:{mainMin:20,mainMax:30,extraMax:null,extraSafetyMax:15,sideMax:0,skills:1,restrictionMode:'SHARED_LIMIT_GROUPS',pool:'DIGITAL_VERSIONED',extraLimitRequiresContext:true,skillMayChangeConstruction:true},
 duelLinksRush:{mainMin:30,mainMax:40,extraMax:null,extraSafetyMax:15,sideMax:0,skills:1,restrictionMode:'SHARED_LIMIT_GROUPS',pool:'DIGITAL_VERSIONED',extraLimitRequiresContext:true,skillMayChangeConstruction:true,legend:true},
 rush:{mainMin:40,mainMax:60,extraMax:15,sideMax:15,skills:0,restrictionMode:'PER_IDENTITY',pool:'RUSH',legend:true,extraRitual:true},
 speedDuel:{mainMin:20,mainMax:30,extraMax:6,sideMax:6,skills:1,restrictionMode:'SHARED_LIMIT_GROUPS',pool:'SPEED_PRINT_AND_EVENT',sideSkills:true,eventContext:true},
 goat:{mainMin:40,mainMax:60,extraMax:null,extraUnlimited:true,sideMax:15,skills:0,restrictionMode:'PER_IDENTITY',pool:'HISTORICAL_VERSIONED',defaultHistoricalDate:'2005-04-01',fusionOnly:true},
 timeWizard:{mainMin:40,mainMax:60,extraMax:null,sideMax:15,skills:0,restrictionMode:'PER_IDENTITY',pool:'HISTORICAL_VERSIONED',historicalRulesRequireContext:true}
});
const references=freeze({
 standard:'https://www.yugioh-card.com/en/rulebook/',
 speed:'https://www.yugioh-card.com/en/speedduel/',
 digital:'https://www.konami.com/yugioh/duel_links/en/',
 historical:'https://www.yugioh-card.com/en/play/alternate_format_tournaments/time-wizard/',
 rush:'https://www.konami.com/yugioh/rushduel/howto/'
});
function date(value){
 const s=String(value||'').trim(),m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/),iso=m?`${m[3]}-${m[2]}-${m[1]}`:s;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return null;
 const n=Date.parse(iso+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===iso?iso:null;
}
function timestampValue(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(value))return null;const n=Date.parse(value);return Number.isFinite(n)?new Date(n).toISOString():null;}
function monthValue(value){const m=String(value||'').match(/^(\d{4})-(\d{2})$/);return m&&Number(m[2])>=1&&Number(m[2])<=12?m[0]:null;}
function group(rule){const explicit=rule?.sharedGroup??rule?.limitGroup;if(Number.isInteger(explicit)&&explicit>=1&&explicit<=3)return explicit;const m=String(rule?.status||rule?.limitGroup||'').match(/^(?:limited|limit)\s*([123])$/i);return m?Number(m[1]):null;}
function ruleMaximum(rule){if(/^(forbidden|prohibida)$/i.test(String(rule?.status)))return 0;if(group(rule))return group(rule);if(rule?.max!==null&&rule?.max!==''&&Number.isInteger(Number(rule?.max))&&Number(rule.max)>=0&&Number(rule.max)<=3)return Number(rule.max);return({limited:1,'semi-limited':2,legal:3})[String(rule?.status||'').toLowerCase()]??null;}
function normalizeSnapshot(input,format){
 const source=Array.isArray(input)?{data:input}:input||{},rows=arr(source.data??source.rows??source.regulation),issues=[],out=[];
 let derivation=null;
 if(own(source,'derivation')){
  const value=source.derivation;
  if(format!=='tcgTraditional'||!value||typeof value!=='object'||Array.isArray(value)||value.schema!=='ygo-format-derivation/v1'||value.format!=='tcg'||value.rule!=='FORBIDDEN_TO_LIMITED'||typeof value.identity!=='string'||!value.identity.length||value.identity.length>20000000||Object.keys(value).some(key=>!['schema','format','rule','identity'].includes(key)))issues.push('RESTRICTION_DERIVATION_INVALID');
  else derivation={schema:value.schema,format:value.format,rule:value.rule,identity:value.identity};
 }
 if(!Array.isArray(source.data??source.rows??source.regulation))issues.push('RESTRICTION_ROWS_REQUIRED');
 for(const field of ['complete','noGeneralList'])if(own(source,field)&&typeof source[field]!=='boolean')issues.push('RESTRICTION_BOOLEAN_REQUIRED:'+field);
 const noGeneralList=source.noGeneralList===true&&policies[format]?.eventContext===true;
 if(source.noGeneralList===true&&!noGeneralList)issues.push('NO_GENERAL_LIST_UNSUPPORTED_FORMAT');
 const effectiveMonth=monthValue(source.effectiveMonth),dayAliases=[];
 // These two retained Speed Duel sentinels describe event scope, not days.
 // Admit only the exact pair and declaration used by the embedded profile.
 const legacyEventMarkers=format==='speedDuel'&&noGeneralList&&source.date==='NO_GENERAL_FNL'&&source.officialEffective==='EVENT_SPECIFIC_ONLY';
 for(const field of ['effectiveDate','officialEffective','date'])if(source[field]!=null&&String(source[field]).trim()!==''){
  if(legacyEventMarkers&&(field==='date'||field==='officialEffective'))continue;
  const value=date(source[field]);if(!value)issues.push('RESTRICTION_DATE_INVALID:'+field);else dayAliases.push(value);
 }
 if(new Set(dayAliases).size>1)issues.push('RESTRICTION_DATE_ALIAS_MISMATCH');
 // Explicit null plus a month retains the provider's month-only precision.
 // Invalid supplied days are still rejected instead of becoming month-only.
 const effective=own(source,'effectiveDate')&&source.effectiveDate===null&&effectiveMonth?null:dayAliases[0]||null,version=String(source.version||source.revision||effective||effectiveMonth||'').trim();
 if(!effective&&!effectiveMonth&&!noGeneralList)issues.push('RESTRICTION_DATE_REQUIRED');
 if((!version||version.length>240)&&!noGeneralList)issues.push('RESTRICTION_VERSION_REQUIRED');
 if(source.effectiveMonth!=null&&!effectiveMonth)issues.push('RESTRICTION_MONTH_INVALID');
 if(effectiveMonth&&dayAliases.some(value=>value.slice(0,7)!==effectiveMonth))issues.push('RESTRICTION_DATE_MONTH_MISMATCH');
 if(source.mode!==undefined&&!['BLACKLIST','WHITELIST'].includes(source.mode))issues.push('RESTRICTION_MODE_INVALID');
 if(rows.length>100000)issues.push('RESTRICTION_ROWS_EXCESSIVE');
 if(!sourceURL(source.source||source.authoritySource||source.url))issues.push('RESTRICTION_SOURCE_REQUIRED');
 if(source.complete===false)issues.push('RESTRICTION_DECLARED_INCOMPLETE');
 if(source.noGeneralList===true&&rows.length)issues.push('NO_GENERAL_LIST_WITH_RESTRICTION_ROWS');
 const seen=new Map();
 for(const row of rows){
  if(row?.id!==undefined&&row.id!==null&&(!Number.isSafeInteger(row.id)||row.id<1)){issues.push('INVALID_RESTRICTION_PASSCODE');continue}
  const id=Number(row?.id),name=String(row?.name||'').trim(),sourceMaximum=ruleMaximum(row),max=format==='tcgTraditional'&&sourceMaximum===0?1:sourceMaximum,identity=Number.isSafeInteger(id)&&id>0?'id:'+id:name?'name:'+normalize(name):null;
  if(!identity||max===null){issues.push('INVALID_RESTRICTION_ROW');continue}
  const statusMaximum=group(row)??({forbidden:0,limited:1,'semi-limited':2,legal:3})[String(row.status||'').toLowerCase()];
  if(statusMaximum!==undefined&&row.max!==undefined&&Number(row.max)!==statusMaximum){issues.push('RESTRICTION_STATUS_MAXIMUM_MISMATCH');continue}
  const normalized={id:Number.isSafeInteger(id)&&id>0?id:null,name,max,status:format==='tcgTraditional'&&sourceMaximum===0?'Limited':String(row.status||''),sharedGroup:group(row)};
  if(seen.has(identity)){const previous=seen.get(identity);if(previous.max!==max||previous.sharedGroup!==normalized.sharedGroup)issues.push('CONFLICTING_RESTRICTION_ROWS');continue}
  seen.set(identity,normalized);out.push(normalized);
 }
 if(!rows.length&&source.complete!==true&&!noGeneralList)issues.push('EMPTY_LIST_NOT_DECLARED_COMPLETE');
 if(source.format&&keyOf(source.format)!==format)issues.push('RESTRICTION_FORMAT_MISMATCH');
 return{format,version:version||(noGeneralList?'NO_GENERAL_LIST':null),effectiveDate:effective,effectiveMonth:effectiveMonth||effective?.slice(0,7)||null,datePrecision:effective?'DAY':effectiveMonth?'MONTH':null,mode:source.mode||'BLACKLIST',checkedAt:timestampValue(source.checkedAt),providerVersion:String(source.providerVersion||''),sourceCommit:/^[a-f0-9]{40}$/.test(String(source.sourceCommit||''))?source.sourceCommit:null,contentSha256:/^[a-f0-9]{64}$/.test(String(source.contentSha256||''))?source.contentSha256:null,retrievalMode:String(source.retrievalMode||''),providerId:String(source.providerId||''),source:String(source.source||source.authoritySource||source.url||''),data:out,noGeneralList,...(derivation?{derivation}:{}),complete:source.complete!==false&&issues.length===0,issues};
}
function snapshotIdentity(snapshot,format){
 const key=keyOf(format||snapshot?.format),normalized=normalizeSnapshot(snapshot,key);
 const rows=normalized.data.map(r=>[r.id,normalize(r.name),r.max,r.sharedGroup]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 // A canonical serialization avoids treating a short, mutable hash as proof.
 return JSON.stringify({format:key,version:normalized.version,date:normalized.effectiveDate,month:normalized.effectiveMonth,precision:normalized.datePrecision,mode:normalized.mode,source:normalized.source,rows,...(key==='speedDuel'&&normalized.noGeneralList===true?{noGeneralList:true}:{}),...(normalized.derivation?{derivation:normalized.derivation}:{})});
}
const snapshots=new Map(),refreshes=new Map(),providers=new Map(),updateMeta=new Map(),generations=new Map(),mutations=new Map(),liveStates=new WeakMap();
const DEFAULT_TTL_MS=24*60*60*1000;
const timestamp=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(x))return null;const n=Date.parse(x);return Number.isFinite(n)?new Date(n).toISOString():null};
function changed(key){generations.set(key,(generations.get(key)||0)+1);}
function emit(key,reason){try{if(typeof W.dispatchEvent==='function'&&typeof W.CustomEvent==='function')W.dispatchEvent(new W.CustomEvent('ygo-format-snapshot-updated',{detail:{format:key,reason,snapshot:getSnapshot(key)}}))}catch(_){}}
function getSnapshot(format){seedSnapshots();const value=snapshots.get(keyOf(format));return value?clone(value):null;}

function derivedTraditional(parent){const value=normalizeSnapshot({...parent,format:'tcgTraditional',derivation:{schema:'ygo-format-derivation/v1',format:'tcg',rule:'FORBIDDEN_TO_LIMITED',identity:snapshotIdentity(parent,'tcg')}},'tcgTraditional');return{...value,identity:snapshotIdentity(value,'tcgTraditional')};}
function matchesParent(child,parent){return!!parent?.complete&&child?.identity===derivedTraditional(parent).identity;}
function validateTraditionalDerivation(child,parent){const p=validateSnapshot('tcg',parent,{requireIdentity:true}),c=validateSnapshot('tcgTraditional',child,{requireIdentity:true});const pass=p.pass&&c.pass&&!!c.snapshot.derivation&&matchesParent(c.snapshot,p.snapshot);return{pass,status:pass?'VALID_TRADITIONAL_DERIVATION':'DERIVATION_PARENT_MISMATCH',issues:pass?[]:['DERIVATION_PARENT_MISMATCH']};}
// Embedded rule identities must not depend on legacy display-cache hydration.
// Resolve only the recognized embedded tables against immutable build rows;
// imported/durable snapshots retain their explicitly declared identities.
let embeddedNameIndex=null,embeddedBootReady=typeof W.YGODataCatalog?.baseSnapshot!=='function';
function embeddedProfile(key,profile){
 if(key==='ocg')return profile?.alpha1047Embedded===true&&date(profile.date)==='2026-10-01';
 const parent=W.BANLIST_PROFILES?.tcg;
 const tcg=parent?.officialNameSnapshotComplete11263===true&&date(parent.date)==='2026-10-19';
 if(key==='tcg')return tcg&&profile===parent;
 return key==='tcgTraditional'&&tcg&&date(profile?.date)==='2026-10-19'&&profile?.source===parent.source&&arr(profile.data).length===arr(parent.data).length&&arr(profile.data).every(row=>typeof row.officialName==='string');
}
function embeddedIndex(){
 if(embeddedNameIndex)return embeddedNameIndex;
 const base=W.YGODataCatalog?.baseSnapshot?.();
 if(!Array.isArray(base?.rows)||!base.rows.length||base.rows.length!==base.manifest?.cardCount)return null;
 const index=new Map();
 for(const row of base.rows){
  const id=row?.[0];if(!Number.isSafeInteger(id)||id<1)continue;
  const renamed=base.manifest.canonicalNames?.[id];
  for(const name of [row[1],renamed?.canonicalName,...arr(renamed?.legacyNames)]){
   const key=normalize(name);if(!key)continue;
   if(!index.has(key))index.set(key,new Set());index.get(key).add(id);
  }
 }
 embeddedNameIndex=index;return index;
}
function seedInput(key,profile){
 if(!embeddedProfile(key,profile))return profile;
 const index=embeddedIndex();if(!index)return null;
 return{...profile,data:profile.data.map(row=>{
  const name=String(row.officialName||row.name||'').trim(),ids=index.get(normalize(name));
  return{...row,name,id:ids?.size===1?[...ids][0]:null};
 })};
}
function seedSnapshots(){
 if(!embeddedBootReady)return;
 for(const [key,profile] of Object.entries(W.BANLIST_PROFILES||{})){const format=keyOf(key);if(!format||snapshots.has(format)||!Array.isArray(profile?.data))continue;const input=seedInput(format,profile);if(!input)continue;const value=normalizeSnapshot({...input,format},format);if(value.complete)snapshots.set(format,{...value,identity:snapshotIdentity(value,format)});}
 const parent=snapshots.get('tcg'),child=snapshots.get('tcgTraditional');
 if(parent&&!child)snapshots.set('tcgTraditional',derivedTraditional(parent));
 else if(parent&&child&&!child.derivation&&!updateMeta.has('tcgTraditional')){
  // The embedded default is the transformed embedded TCG. A separately dated
  // or sourced declaration is intentional historical context, never rebound.
  const expected=derivedTraditional(parent),ordinary={...expected};delete ordinary.derivation;
  if(child.identity===snapshotIdentity(ordinary,'tcgTraditional'))snapshots.set('tcgTraditional',expected);
 }
}
const mutationKey=key=>key==='tcg'||key==='tcgTraditional'?'tcg-dependency':key;
function recordSnapshot(format,input){const key=keyOf(format);if(!key)return{pass:false,status:'UNKNOWN_FORMAT'};if(mutations.has(mutationKey(key)))return{pass:false,status:'SNAPSHOT_UPDATE_IN_PROGRESS',previousPreserved:true};seedSnapshots();const candidate=normalizeSnapshot(input,key);if(!candidate.complete)return{pass:false,status:'INVALID_SNAPSHOT',issues:candidate.issues,previousPreserved:true};const value={...candidate,identity:snapshotIdentity(candidate,key)};if(value.derivation&&!matchesParent(value,snapshots.get('tcg')))return{pass:false,status:'DERIVATION_PARENT_MISMATCH',previousPreserved:true};snapshots.set(key,value);changed(key);if(key==='tcg'&&(!snapshots.get('tcgTraditional')||snapshots.get('tcgTraditional').derivation)){snapshots.set('tcgTraditional',derivedTraditional(value));changed('tcgTraditional');}if(key==='tcgTraditional')updateMeta.set(key,{lastStatus:'DECLARED',snapshotIdentity:value.identity});return{pass:true,status:'SNAPSHOT_STORED',snapshot:clone(value),officialSourceCertified:false};}
function selectedSnapshot(key,context){
 if(own(context,'snapshot'))return normalizeSnapshot(context.snapshot,key);
 seedSnapshots();const retained=snapshots.get(key);if(retained)return clone(retained);
 const profile=W.BANLIST_PROFILES?.[key],input=embeddedBootReady&&profile?seedInput(key,profile):null;return normalizeSnapshot(input?{...input,format:key}:null,key);
}
function identity(card){
 const data=W.YGODataCatalog?.canonicalIdentity?.(card);if(data?.canonicalId!=null)return String(data.canonicalId);
 let id=Number(card?.id??card?.cardId),alias=Number(card?.alias);if(Number.isSafeInteger(alias)&&alias>0)id=alias;
 return Number.isSafeInteger(id)&&id>0?String(id):null;
}
function normalizePoolSnapshot(input,format,context={}){
 const key=keyOf(format),pool=input&&typeof input==='object'&&!Array.isArray(input)?input:{},issues=[],ids=[];
 const effectiveDate=date(pool.effectiveDate||pool.date),selectedDate=date(context.historicalDate||context.date||policies[key]?.defaultHistoricalDate),asOfDate=date(context.asOfDate)||new Date().toISOString().slice(0,10),source=String(pool.source||''),version=String(pool.version||'').trim();
 if(!key||keyOf(pool.format)!==key)issues.push('POOL_FORMAT_MISMATCH');
 for(const field of ['asOfDate','historicalDate','date'])if(context[field]!==undefined&&!date(context[field]))issues.push('FORMAT_CONTEXT_DATE_INVALID:'+field);
 if(!effectiveDate)issues.push('POOL_DATE_REQUIRED');if(!version||version.length>240)issues.push('POOL_VERSION_REQUIRED');
 if(!/^https:\/\/[^\s/?#]+(?:[/?#][^\s]*)?$/.test(source)||source.length>2048)issues.push('POOL_SOURCE_REQUIRED');
  if(pool.complete!==true)issues.push('POOL_COMPLETENESS_DECLARATION_REQUIRED');
 if(!Array.isArray(pool.ids)||pool.ids.length>100000)issues.push('POOL_IDS_REQUIRED');
 else{const seen=new Set();for(const id of pool.ids){if(!Number.isSafeInteger(id)||id<1){issues.push('POOL_INVALID_PASSCODE');continue;}if(seen.has(id)){issues.push('POOL_DUPLICATE_PASSCODE');continue;}seen.add(id);ids.push(id);}}
 if(effectiveDate&&selectedDate&&effectiveDate>selectedDate)issues.push('POOL_SNAPSHOT_AFTER_SELECTED_DATE');
 else if(effectiveDate&&!selectedDate&&effectiveDate>asOfDate)issues.push('POOL_SNAPSHOT_NOT_YET_EFFECTIVE');
 for(const flag of ['officiallyCertified','officialAvailabilityVerified','officialLegalityCertified','currentListProven','currentPoolProven','competitiveCertified','certified'])if(own(pool,flag)&&pool[flag]!==false)issues.push('POOL_CERTIFICATION_NOT_ALLOWED');
 let integrity={status:'LEGACY_DECLARATION_UNSEALED',verified:false,contentSha256:null};
 if(own(pool,'contentSha256')){
  const validHash=typeof pool.contentSha256==='string'&&/^[a-f0-9]{64}$/.test(pool.contentSha256),checked=validHash?W.YGOFormatPools?.checkIntegrity?.(pool):null;
  integrity={status:validHash?(checked?.pass?'VERIFIED_DECLARED_CONTENT':'POOL_INTEGRITY_UNVERIFIED'):'POOL_CONTENT_SHA256_INVALID',verified:validHash&&checked?.pass===true,contentSha256:pool.contentSha256};
  if(!integrity.verified)issues.push(integrity.status);
 }
 if(own(pool,'rawByteSha256')&&pool.rawByteSha256!==null&&(typeof pool.rawByteSha256!=='string'||!/^[a-f0-9]{64}$/.test(pool.rawByteSha256)))issues.push('POOL_RAW_SHA256_INVALID');
 return{format:key,version:version||null,effectiveDate,source,ids,complete:issues.length===0,issues:[...new Set(issues)],selectedDate,asOfDate,...(own(pool,'contentSha256')?{contentSha256:pool.contentSha256}:{}),...(own(pool,'rawByteSha256')?{rawByteSha256:pool.rawByteSha256}:{}),integrity,scope:'DECLARED_VERSIONED_POOL_NOT_AUTHENTICATED_OFFICIAL_AVAILABILITY',officiallyCertified:false,currentPoolProven:false};
}
function eventEvidence(context={}){
 const format=keyOf(context.format||'tcg'),policy=policies[format],provided=own(context,'event'),issues=[];
 const value=context.event,object=value&&typeof value==='object'&&!Array.isArray(value),event=object?value:{};
 const text=(name,code,maximum=240)=>{const value=event[name];if(typeof value!=='string'||!value.trim()||value.trim().length>maximum){issues.push(code);return null;}return value.trim();};
 if(!format)issues.push('UNKNOWN_FORMAT');
 if(!provided){if(policy?.eventContext)issues.push('EVENT_CONTEXT_REQUIRED');}
 else if(!object)issues.push('EVENT_CONTEXT_OBJECT_REQUIRED');
 let id=null,version=null,source=null,effectiveDate=null,jurisdiction=null,requiresBanlist=true,sideMax=null;
 if(object){
  id=text('id','EVENT_ID_REQUIRED');version=text('version','EVENT_VERSION_REQUIRED');jurisdiction=text('jurisdiction','EVENT_JURISDICTION_REQUIRED');
  source=typeof event.source==='string'&&sourceURL(event.source)?event.source:null;
  if(source)try{const url=new URL(source);if(url.protocol!=='https:'||!url.hostname||url.username||url.password)source=null;}catch(_){source=null;}
  if(!source)issues.push('EVENT_SOURCE_REQUIRED');
  if(typeof event.format!=='string'||keyOf(event.format)!==format)issues.push('EVENT_FORMAT_MISMATCH');
  const declaredDay=event.effectiveDate||event.date;effectiveDate=typeof declaredDay==='string'?date(declaredDay):null;if(!effectiveDate)issues.push('EVENT_DATE_REQUIRED');
  for(const name of ['effectiveDate','date'])if(own(event,name)&&(typeof event[name]!=='string'||!date(event[name])))issues.push('EVENT_DATE_INVALID:'+name);
  if(own(event,'effectiveDate')&&own(event,'date')&&date(event.effectiveDate)!==date(event.date))issues.push('EVENT_DATE_ALIAS_MISMATCH');
  if(typeof event.requiresBanlist!=='boolean')issues.push('EVENT_REQUIRES_BANLIST_BOOLEAN_REQUIRED');else requiresBanlist=event.requiresBanlist;
  if(requiresBanlist===false&&!policy?.eventContext)issues.push('EVENT_NO_GENERAL_LIST_UNSUPPORTED_FORMAT');
  if(own(event,'sideMax')){if(Number.isSafeInteger(event.sideMax)&&event.sideMax>=0&&event.sideMax<=policy?.sideMax)sideMax=event.sideMax;else issues.push('EVENT_SIDE_LIMIT_INVALID');}
  for(const name of ['officiallyCertified','officialAvailabilityVerified','officialLegalityCertified','currentListProven','currentPoolProven','competitiveCertified','certified'])if(own(event,name)&&event[name]!==false)issues.push('EVENT_CERTIFICATION_NOT_ALLOWED');
  const selectedDate=date(context.historicalDate||context.date||policy?.defaultHistoricalDate),asOfDate=date(context.asOfDate)||new Date().toISOString().slice(0,10);
  for(const name of ['asOfDate','historicalDate','date'])if(own(context,name)&&!date(context[name]))issues.push('FORMAT_CONTEXT_DATE_INVALID:'+name);
  if(effectiveDate&&effectiveDate>(selectedDate||asOfDate))issues.push(selectedDate?'EVENT_AFTER_SELECTED_DATE':'EVENT_NOT_YET_EFFECTIVE');
 }
 return{format,provided,complete:issues.length===0,issues:[...new Set(issues)],id,version,source,effectiveDate,jurisdiction,requiresBanlist,sideMax,scope:'DECLARED_DATED_EVENT_CONTEXT',officiallyCertified:false,officialAvailabilityVerified:false,currentListProven:false,competitiveCertified:false};
}
function contextEvidence(context={}){
 const format=keyOf(context.format||'tcg');if(!format)return{schema:'ygo-format-context-evidence/v1',format:null,declaredInputsValid:false,issues:['UNKNOWN_FORMAT'],officiallyCertified:false,currentListProven:false};
 const snapshot=selectedSnapshot(format,context),event=eventEvidence({...context,format}),issues=[...snapshot.issues,...event.issues],pool=context.poolSnapshot?normalizePoolSnapshot(context.poolSnapshot,format,context):null,asOfDate=date(context.asOfDate)||new Date().toISOString().slice(0,10),selectedDate=date(context.historicalDate||context.date||policies[format].defaultHistoricalDate);
 for(const field of ['asOfDate','historicalDate','date'])if(context[field]!==undefined&&!date(context[field]))issues.push('FORMAT_CONTEXT_DATE_INVALID:'+field);
 issues.push(...timingIssues(snapshot,selectedDate||asOfDate,!!selectedDate));
 if(snapshot.noGeneralList&&(!event.provided||!event.complete||event.requiresBanlist!==false))issues.push('EVENT_RESTRICTION_SNAPSHOT_REQUIRED');
 const requestedVersion=context.banlistVersion||context.snapshotVersion;if(requestedVersion&&String(requestedVersion)!==snapshot.version)issues.push('SNAPSHOT_VERSION_MISMATCH');
 if(pool)issues.push(...pool.issues);else if(policies[format].pool==='DIGITAL_VERSIONED')issues.push('DIGITAL_POOL_SNAPSHOT_REQUIRED');else if(policies[format].pool==='HISTORICAL_VERSIONED')issues.push('HISTORICAL_POOL_SNAPSHOT_REQUIRED');
 return{schema:'ygo-format-context-evidence/v1',format,asOfDate,selectedDate,declaredInputsValid:issues.length===0,issues:[...new Set(issues)],eventEvidence:event,restrictionSnapshot:{complete:snapshot.complete,version:snapshot.version,effectiveDate:snapshot.effectiveDate,effectiveMonth:snapshot.effectiveMonth,datePrecision:snapshot.datePrecision,source:snapshot.source,identity:snapshotIdentity(snapshot,format),authority:'DECLARED_RESTRICTION_SNAPSHOT'},poolSnapshot:pool?{provided:true,complete:pool.complete,version:pool.version,effectiveDate:pool.effectiveDate,source:pool.source,cardCount:pool.ids.length,issues:pool.issues,integrity:clone(pool.integrity),...(own(pool,'rawByteSha256')?{rawByteSha256:pool.rawByteSha256,rawByteScope:'RETAINED_IMPORT_RECEIPT_NOT_RECHECKED_HERE'}:{})}:{provided:false,status:'NO_AUTHENTICATED_FORMAT_POOL_SUPPLIED'},scope:'DATED_INPUT_AND_PROVENANCE_REVIEW_NOT_OFFICIAL_LEGALITY',officiallyCertified:false,officialAvailabilityVerified:false,currentListProven:false,competitiveCertified:false,freshness:freshness(format,{context})};
}
function restrictionEvidence(card,context={}){
 const format=keyOf(context.format||'tcg');if(!format)return{status:'UNKNOWN_FORMAT',maximum:null,officiallyCertified:false};const snapshot=selectedSnapshot(format,context),evidence=contextEvidence(context);
 if(!snapshot.complete||evidence.issues.some(x=>/^SNAPSHOT_|FORMAT_CONTEXT_DATE_INVALID/.test(x)))return{status:'RESTRICTION_UNDETERMINED',maximum:null,source:snapshot.source,effectiveDate:snapshot.effectiveDate,officiallyCertified:false};
 if(snapshot.noGeneralList)return{status:'NO_GENERAL_LIST_DECLARED_REQUIRES_EVENT_CONTEXT',maximum:null,source:snapshot.source,effectiveDate:snapshot.effectiveDate,officiallyCertified:false,currentListProven:false};
 const family=identity(card),names=[card?.name,card?.canonicalName,...arr(card?.legacyNames)].filter(Boolean).map(normalize),matched=snapshot.data.filter(row=>row.id?identity({id:row.id,alias:W.YGODataCatalog?.lookup?.(row.id)?.alias})===family:row.name&&names.includes(normalize(row.name)));
 const maximum=matched.length?Math.min(...matched.map(row=>row.max)):snapshot.mode==='WHITELIST'?0:3;
 return{status:maximum===0?'FORBIDDEN_IN_PROVIDED_RESTRICTIONS':matched.length?'LIMIT_IN_PROVIDED_RESTRICTIONS':'NO_RESTRICTION_ROW_IN_PROVIDED_SNAPSHOT',maximum,matchedRows:clone(matched),source:snapshot.source,effectiveDate:snapshot.effectiveDate,version:snapshot.version,officiallyCertified:false,currentListProven:false};
}
function availabilityEvidence(card,context={}){const pool=availability(card,context),restriction=restrictionEvidence(card,context);return{schema:'ygo-card-format-evidence/v1',cardId:Number(card?.id??card?.cardId),format:keyOf(context.format||'tcg'),pool,restriction,poolDecision:pool.eligible===null||pool.eligible===undefined?'UNKNOWN_AVAILABILITY':pool.eligible?'MATCHES_DECLARED_OR_TECHNICAL_POOL':'OUTSIDE_DECLARED_OR_TECHNICAL_POOL',restrictionDecision:restriction.status,officialLegalityCertified:false,competitiveCertified:false};}
function availability(card,context={}){
 const format=keyOf(context.format||'tcg'),policy=policies[format];if(!policy)return{eligible:null,status:'UNKNOWN_FORMAT'};
 const id=Number(card?.id??card?.cardId),when=date(context.historicalDate||context.date||policy.defaultHistoricalDate);
 const pool=context.poolSnapshot;
 if(pool){
  const checked=normalizePoolSnapshot(pool,format,context),timing=checked.issues.find(x=>x==='POOL_SNAPSHOT_AFTER_SELECTED_DATE'||x==='POOL_SNAPSHOT_NOT_YET_EFFECTIVE');
  if(timing)return{eligible:null,status:timing,snapshotDate:checked.effectiveDate,source:checked.source,officiallyCertified:false};
  if(checked.complete){const present=checked.ids.includes(id);return{eligible:present,status:present?'PROVIDED_POOL_MATCH':'OUTSIDE_PROVIDED_POOL',snapshotDate:checked.effectiveDate,source:checked.source,officiallyCertified:false};}
  return{eligible:null,status:'POOL_SNAPSHOT_INCOMPLETE',issues:checked.issues};
 }
 if(policy.pool==='DIGITAL_VERSIONED')return{eligible:null,status:'DIGITAL_POOL_SNAPSHOT_REQUIRED'};
 if(policy.pool==='HISTORICAL_VERSIONED'){
  const released=date(card?.releaseDates?.tcg||card?.tcgReleaseDate);
  if(when&&released&&released>when)return{eligible:false,status:'CARD_RELEASED_AFTER_HISTORICAL_DATE',released,selectedDate:when};
  return{eligible:null,status:'HISTORICAL_POOL_SNAPSHOT_REQUIRED',selectedDate:when};
 }
 if(policy.pool==='SPEED_PRINT_AND_EVENT'){
  if(card?.speedDuelPrintVerified===false)return{eligible:false,status:'SPEED_DUEL_PRINT_INELIGIBLE'};
  return card?.speedDuelPrintVerified===true?{eligible:true,status:'DECLARED_SPEED_PRINT_VERIFICATION',officiallyCertified:false}:{eligible:null,status:'SPEED_DUEL_PRINT_VERIFICATION_REQUIRED'};
 }
 if(typeof W.YGODataCatalog?.poolEvidence==='function')return W.YGODataCatalog.poolEvidence(card,format,when);
 const ot=Number(card?.ot),source=String(card?.source||'');
 if(/unofficial|skills|deckmaster/i.test(source)||(ot&(4|8|16|32)))return{eligible:false,status:'UNOFFICIAL_OR_NONSTANDARD_POOL'};
 if(!Number.isSafeInteger(ot))return{eligible:null,status:'TECHNICAL_POOL_METADATA_REQUIRED'};
 const rush=/rush/i.test(source)||!!(ot&512);
 if(format==='rush')return{eligible:rush,status:rush?'TECHNICAL_POOL_MATCH':'NOT_A_RUSH_CARD',officiallyCertified:false};
 if(rush)return{eligible:false,status:'RUSH_CARD_IN_STANDARD_FORMAT'};
 if(ot&256)return{eligible:null,status:'PRERELEASE_AVAILABILITY_NOT_CONFIRMED'};
 const bit=format==='ocg'?1:2;return{eligible:!!(ot&bit),status:(ot&bit)?'TECHNICAL_POOL_MATCH':'NO_REGIONAL_SCOPE_FLAG',officiallyCertified:false};
}
function validateDeck(deck,context={}){
 const format=keyOf(context.format||W.__YGO_ACTIVE_BAN_KEY||'tcg'),policy=policies[format];
 if(!policy)return{schema:'ygo-format-validation/v1',format,pass:false,constructionValid:false,errors:[{reason:'UNKNOWN_FORMAT'}],pending:[],certified:false};
 const errors=[],pending=[],warnings=[],counts={main:0,extra:0,side:0,skills:0},families=new Map(),restrictionFamilies=new Map(),entries=[],restrictionEntries=[];
 const addPending=(reason,detail={})=>{if(!pending.some(x=>x.reason===reason))pending.push({reason,...detail})};
 let legendEvidence=null;
 const historicalDate=date(context.historicalDate||context.date||policy.defaultHistoricalDate);
 // Do not inject a null date into a nonhistorical pool declaration. Preserve
 // explicit caller dates, including invalid values, for the evidence validator.
 const availabilityContext={...context,format};
 if(historicalDate&&!own(context,'historicalDate'))availabilityContext.historicalDate=historicalDate;
 if(policy.historicalRulesRequireContext&&!historicalDate)addPending('HISTORICAL_DATE_REQUIRED');
 if(policy.historicalRulesRequireContext&&!Number.isSafeInteger(context.extraDeckLimit))addPending('HISTORICAL_EXTRA_RULE_REQUIRED');
 let extraMax=policy.extraMax;
 const dynamicExtra=policy.extraLimitRequiresContext||policy.historicalRulesRequireContext;
 const extraContextValid=Number.isSafeInteger(context.extraDeckLimit)&&context.extraDeckLimit>=0&&context.extraDeckLimit<=(policy.extraSafetyMax||1000);
 if(context.extraDeckLimit!==undefined&&!extraContextValid)addPending('EXTRA_LIMIT_CONTEXT_INVALID');
 if(dynamicExtra&&extraContextValid)extraMax=context.extraDeckLimit;
 else if(policy.extraLimitRequiresContext)extraMax=policy.extraSafetyMax;
 if(!dynamicExtra&&context.extraDeckLimit!==undefined&&context.extraDeckLimit!==policy.extraMax)addPending('FIXED_EXTRA_LIMIT_OVERRIDE_UNSUPPORTED');
 let sideMax=policy.sideMax;
 if(context.event?.sideMax!==undefined){if(Number.isSafeInteger(context.event.sideMax)&&context.event.sideMax>=0&&context.event.sideMax<=policy.sideMax)sideMax=context.event.sideMax;else addPending('EVENT_SIDE_LIMIT_INVALID');}
 let activeSkills=0,sideSkills=0;
 for(const zone of ['main','extra','side','skills']){
  const cards=deck?.[zone];if(zone==='skills'&&cards===undefined)continue;
  if(!Array.isArray(cards)){errors.push({zone,reason:'ZONE_NOT_ARRAY'});continue}
  for(const supplied of cards){
   const passcode=supplied?.id??supplied?.cardId,q=supplied?.qty??1;
   if(!Number.isSafeInteger(passcode)||passcode<1){errors.push({zone,reason:'UNKNOWN_IDENTITY',id:passcode});continue}
   const original=typeof W.YGODataCatalog?.rulesCard==='function'?W.YGODataCatalog.rulesCard(passcode):typeof W.YGODataCatalog?.lookup==='function'?W.YGODataCatalog.lookup(passcode):supplied;
   if(!original){errors.push({zone,reason:'UNKNOWN_IDENTITY',id:passcode});continue}
   // Identity, type and technical pool metadata come from the retained source.
   // Only explicitly declared construction evidence can supplement that row.
   const card={...original,qty:q};for(const field of ['legend','isLegend','legendMetadataVerified','speedDuelPrintVerified','releaseDates','tcgReleaseDate','constructionEvidence'])if(own(supplied,field))card[field]=clone(supplied[field]);
   const id=identity(card),bits=Number(card?.typeBits),skill=!!(bits&0x8000000)||/skill/i.test(String(card?.type||''));
   if(!Number.isSafeInteger(q)||q<1||q>60){errors.push({zone,reason:'INVALID_QUANTITY',id:card?.id});continue}
   counts[zone]+=q;
   if(skill){
    const pool=availability(card,availabilityContext);if(pool.eligible===false)errors.push({id,zone,reason:pool.status});else if(pool.eligible!==true)addPending(pool.status,{id});
    if(id!==null){restrictionFamilies.set(id,(restrictionFamilies.get(id)||0)+q);restrictionEntries.push({card,q,zone,id});}
    if(zone==='skills'){activeSkills+=q;if(!policy.skills)errors.push({zone,reason:'SKILLS_NOT_ALLOWED'})}
    else if(zone==='side'&&policy.sideSkills)sideSkills+=q;
    else errors.push({zone,reason:'SKILL_IN_CARD_DECK'});
    continue;
   }
   if(zone==='skills'){errors.push({zone,reason:'NON_SKILL_IN_SKILL_ZONE'});continue}
   if(id===null){errors.push({zone,reason:'UNKNOWN_IDENTITY',id:card?.id});continue}
   families.set(id,(families.get(id)||0)+q);restrictionFamilies.set(id,(restrictionFamilies.get(id)||0)+q);const entry={card,q,zone,id};entries.push(entry);restrictionEntries.push(entry);
   if(bits&0x4000)errors.push({id,zone,reason:'TOKEN_NOT_IN_DECK'});
   const knownType=Number.isSafeInteger(bits)&&bits>0,extraOnly=!!(bits&(0x40|0x2000|0x800000|0x4000000))||!!(policy.extraRitual&&(bits&1)&&(bits&0x80));
   if(!knownType)addPending('CARD_TYPE_METADATA_REQUIRED',{id});
   if(knownType&&(zone==='main'&&extraOnly||zone==='extra'&&!extraOnly))errors.push({id,zone,reason:'WRONG_DECK_ZONE'});
   if(knownType&&policy.fusionOnly&&zone==='extra'&&!(bits&0x40))errors.push({id,zone,reason:'HISTORICAL_FUSION_DECK_ONLY'});
   const pool=availability(card,availabilityContext);
   if(pool.eligible===false)errors.push({id,zone,reason:pool.status});
   else if(pool.eligible!==true)addPending(pool.status,{id});
  }
 }
 if(policy.extraLimitRequiresContext&&counts.extra>0&&!Number.isSafeInteger(context.extraDeckLimit))addPending('EXTRA_UNLOCK_OR_SKILL_LIMIT_REQUIRED');
 if(activeSkills>policy.skills)errors.push({reason:'TOO_MANY_ACTIVE_SKILLS',maximum:policy.skills,actual:activeSkills});
 if(counts.main<policy.mainMin||counts.main>policy.mainMax)errors.push({reason:'MAIN_SIZE',minimum:policy.mainMin,maximum:policy.mainMax,actual:counts.main});
 if(extraMax!==null&&counts.extra>extraMax)errors.push({reason:'EXTRA_SIZE',maximum:extraMax,actual:counts.extra});
 if(counts.side>sideMax)errors.push({reason:'SIDE_SIZE',maximum:sideMax,actual:counts.side});
 for(const [id,q] of families)if(q>3)errors.push({reason:'ALIAS_FAMILY_OVER_THREE',id,actual:q});
 if(policy.skillMayChangeConstruction&&(activeSkills>0||context.skill!=null)&&context.skillConstructionVerified!==true)addPending('SKILL_CONSTRUCTION_EFFECTS_REQUIRE_CONTEXT');
 const event=eventEvidence({...context,format});for(const reason of event.issues)addPending(reason);
 if(policy.legend){
  const legends={monster:0,spell:0,trap:0},technical=format==='rush'&&typeof W.YGORushLegendEvidence?.forCard==='function'?W.YGORushLegendEvidence:null;
  const ruleContext=technical?.contextStatus?.({...context,format})||null;let unknown=0,technicalCards=0,declaredCards=0;
  if(ruleContext&&!ruleContext.usable)addPending(ruleContext.status,{scope:'LEGEND_RULE_CONTEXT'});
  for(const {card,q,zone} of entries){
   if(zone==='side')continue;
   let value=null,category=null;
   if(technical){
    const evidence=technical.forCard(card,{...context,format});
    if(!evidence?.usable){unknown++;continue;}
    value=evidence.legend;category=evidence.category;technicalCards++;
    // A declared boolean cannot override the reviewed exact-ID source flag.
    for(const field of ['legend','isLegend'])if(own(card,field)&&(typeof card[field]!=='boolean'||card[field]!==value))addPending('LEGEND_DECLARATION_SOURCE_CONFLICT',{id:card.id,field,declared:card[field],sourceLegend:value});
   }else{
    value=typeof card.legend==='boolean'?card.legend:typeof card.isLegend==='boolean'?card.isLegend:null;
    if(value===null||card.legendMetadataVerified!==true){unknown++;continue;}
    const bits=Number(card.typeBits);category=bits&1?'monster':bits&2?'spell':bits&4?'trap':null;declaredCards++;
   }
   if(!value)continue;
   if(!category)errors.push({reason:'LEGEND_TYPE_UNKNOWN',id:card.id});
   else if(category==='monster'||zone==='main')legends[category]+=q;
  }
  if(unknown)addPending('LEGEND_METADATA_REQUIRED',{unknownCards:unknown});
  for(const [category,n] of Object.entries(legends))if(n>1)errors.push({reason:'LEGEND_CATEGORY_LIMIT',category,maximum:1,actual:n});
  // The retained technical code has no authenticated effective date. Do not
  // invent a day at which its current construction rule became applicable.
  if(historicalDate)addPending('HISTORICAL_LEGEND_RULES_REQUIRED');
  legendEvidence={counts:legends,unknownCards:unknown,technicalCards,declaredCards,ruleContext,technicalSnapshot:technical?.status?.()||null,officialRuleCertified:false,officialAvailabilityVerified:false,historicalApplicabilityVerified:false};
 }
 const snapshot=selectedSnapshot(format,context),snapshotId=snapshotIdentity(snapshot,format);
 if(!snapshot.complete)for(const reason of snapshot.issues)addPending(reason);
 const requestedVersion=context.banlistVersion||context.snapshotVersion;
 if(requestedVersion&&String(requestedVersion)!==snapshot.version)addPending('SNAPSHOT_VERSION_MISMATCH');
 if(historicalDate&&snapshot.effectiveDate&&snapshot.effectiveDate>historicalDate)addPending('SNAPSHOT_AFTER_SELECTED_DATE');
 for(const field of ['asOfDate','historicalDate','date'])if(context[field]!==undefined&&!date(context[field]))addPending('FORMAT_CONTEXT_DATE_INVALID',{field});
 const asOf=date(context.asOfDate)||new Date().toISOString().slice(0,10);
 if(!historicalDate&&snapshot.effectiveDate&&snapshot.effectiveDate>asOf)addPending('SNAPSHOT_NOT_YET_EFFECTIVE',{effectiveDate:snapshot.effectiveDate,asOfDate:asOf});
 const shared=new Map([[1,{copies:0,ids:new Set()}],[2,{copies:0,ids:new Set()}],[3,{copies:0,ids:new Set()}]]);
 const matched=new Set(),restrictionContext=contextEvidence({...context,format});
 for(const reason of timingIssues(snapshot,historicalDate||asOf,!!historicalDate))addPending(reason);
 if(!own(context,'snapshot')&&!historicalDate){const f=freshness(format,{context});if(f.stale)addPending(f.checkedAt?'SNAPSHOT_CACHED_STALE':'SNAPSHOT_FRESHNESS_UNVERIFIED',{freshness:f.status});}
 const restrictionUsable=snapshot.complete&&!restrictionContext.issues.some(reason=>/^SNAPSHOT_|^FORMAT_CONTEXT_DATE_INVALID/.test(reason));
 if(restrictionUsable)for(const restriction of snapshot.data){
  const ids=new Set();if(restriction.id){const id=identity({id:restriction.id,alias:W.YGODataCatalog?.lookup?.(restriction.id)?.alias});if(id)ids.add(id)}
  if(!restriction.id&&restriction.name){for(const entry of restrictionEntries){const names=[entry.card.name,entry.card.canonicalName,...arr(entry.card.legacyNames)];if(names.some(n=>normalize(n)===normalize(restriction.name)))ids.add(entry.id)}
   const resolved=W.YGODataCatalog?.resolveName?.(restriction.name,{format});for(const id of resolved?.canonicalIds||[])if(id!=null)ids.add(String(id));}
  const copies=[...ids].reduce((n,id)=>n+(restrictionFamilies.get(id)||0),0);
  if(policy.restrictionMode==='SHARED_LIMIT_GROUPS'&&restriction.sharedGroup){const target=shared.get(restriction.sharedGroup);for(const id of ids){if(!target.ids.has(id)){target.ids.add(id);target.copies+=restrictionFamilies.get(id)||0}}}
  else if(copies>restriction.max)errors.push({reason:'BANLIST_MAXIMUM',name:restriction.name,id:restriction.id,maximum:restriction.max,actual:copies});
  if(copies)for(const id of ids)matched.add(id);
 }
 if(restrictionUsable&&snapshot.mode==='WHITELIST')for(const [id,copies]of restrictionFamilies)if(!matched.has(id))errors.push({reason:'BANLIST_WHITELIST_ABSENT',id,maximum:0,actual:copies});
 for(const [limit,entry] of shared)if(entry.copies>limit)errors.push({reason:'SHARED_LIMIT_BUDGET_EXCEEDED',group:limit,maximum:limit,actual:entry.copies});
 if(snapshot.noGeneralList&&(!event.provided||!event.complete||event.requiresBanlist!==false))addPending('EVENT_RESTRICTION_SNAPSHOT_REQUIRED');
 warnings.push({reason:'PROVIDED_SNAPSHOT_AND_TECHNICAL_POOL_ARE_NOT_OFFICIAL_CERTIFICATION'});
 return{schema:'ygo-format-validation/v1',format,policy,counts,activeSkills,sideSkills,extraLimit:extraMax,sideLimit:sideMax,errors,pending,warnings,
  pass:errors.length===0&&pending.length===0,constructionValid:errors.length===0,complete:pending.length===0,legality:errors.length?false:null,
  snapshot:{version:snapshot.version,effectiveDate:snapshot.effectiveDate,effectiveMonth:snapshot.effectiveMonth,datePrecision:snapshot.datePrecision,mode:snapshot.mode,source:snapshot.source,identity:snapshotId,complete:snapshot.complete},
  legendEvidence,sharedBudgets:Object.fromEntries([...shared].map(([n,v])=>[n,{maximum:n,copies:v.copies}])),historicalDate,scope:'MODELED_CONSTRUCTION_AND_PROVIDED_RESTRICTIONS',provenance:contextEvidence({...context,format}),certified:false,officialLegalityCertified:false};
}
function timingIssues(snapshot,when,historical=false){
 const issues=[];
 if(snapshot.effectiveDate&&when<snapshot.effectiveDate)issues.push(historical?'SNAPSHOT_AFTER_SELECTED_DATE':'SNAPSHOT_NOT_YET_EFFECTIVE');
 else if(!snapshot.effectiveDate&&snapshot.effectiveMonth){if(when.slice(0,7)<snapshot.effectiveMonth)issues.push(historical?'SNAPSHOT_AFTER_SELECTED_DATE':'SNAPSHOT_NOT_YET_EFFECTIVE');else if(when.slice(0,7)===snapshot.effectiveMonth)issues.push('SNAPSHOT_MONTH_EFFECTIVE_DAY_UNVERIFIED');}
 return issues;
}
function freshness(format,options={}){
 const key=keyOf(format),context=options.context||{},now=options.now===undefined?Date.now():Number(new Date(options.now)),validNow=Number.isFinite(now),today=validNow?new Date(now).toISOString().slice(0,10):null;
 const snapshot=key?(own(context,'snapshot')?normalizeSnapshot(context.snapshot,key):getSnapshot(key)):null,meta=updateMeta.get(key)||{};
 const fixedDate=date(context.historicalDate||context.date||policies[key]?.defaultHistoricalDate),historical=options.historical!==false&&!!fixedDate;
 const parent=snapshot?.derivation&&snapshots.get('tcg'),parentMeta=parent&&matchesParent({...snapshot,identity:snapshotIdentity(snapshot,key)},parent)?updateMeta.get('tcg'):null;
 const checkedMeta=parentMeta||meta,checkedIdentity=parentMeta?parent.identity:snapshot?.identity;
 const checkedAt=timestamp(checkedMeta.snapshotIdentity===checkedIdentity?checkedMeta.checkedAt:null),checked=checkedAt?Date.parse(checkedAt):NaN,ttlMs=Number.isFinite(options.ttlMs)&&options.ttlMs>=0?options.ttlMs:DEFAULT_TTL_MS;
 const checkedFresh=validNow&&Number.isFinite(checked)&&checked<=now&&now-checked<ttlMs,usable=!!snapshot?.complete&&!timingIssues(snapshot,fixedDate||today||'',historical).length;
 const online=options.online!==undefined?options.online:W.navigator?.onLine!==false,stale=!historical&&!checkedFresh;
 let status=!snapshot?.complete?'PENDING_NO_VALID_SNAPSHOT':!usable?'PENDING_EFFECTIVE_DATE':historical?'HISTORICAL_FIXED_SNAPSHOT':stale?'CACHED_STALE':'CHECKED_TECHNICAL_SNAPSHOT';
 if(!online&&!historical)status=snapshot?.complete?(stale?'OFFLINE_CACHED_STALE':'OFFLINE_CACHED_RECENT_CHECK'):'OFFLINE_NO_SNAPSHOT';
 else if(checkedMeta.lastStatus==='FAILED'&&!historical)status=snapshot?.complete?'CHECK_FAILED_USING_LAST_GOOD':'CHECK_FAILED_NO_SNAPSHOT';
 return{format:key,status,usable,stale,offline:!online,checkedAt,lastAttemptAt:checkedMeta.lastAttemptAt||null,lastFailure:checkedMeta.lastFailure||null,providerId:checkedMeta.providerId||snapshot?.providerId||null,providerAvailable:providers.has(parentMeta?'tcg':key),version:snapshot?.version||null,providerVersion:snapshot?.providerVersion||null,effectiveDate:snapshot?.effectiveDate||null,effectiveMonth:snapshot?.effectiveMonth||null,datePrecision:snapshot?.datePrecision||null,historical,selectedDate:fixedDate,asOfDate:today,ttlMs,ageMs:validNow&&Number.isFinite(checked)?Math.max(0,now-checked):null,clockValid:validNow&&(!checkedAt||checked<=now),currentListProven:false,officiallyCertified:false,...(parentMeta?{derivedFrom:'tcg',parentIdentity:parent.identity}:{})};
}
function registerProvider(format,provider){const key=keyOf(format);if(!key||typeof provider!=='function')throw Error('INVALID_SNAPSHOT_PROVIDER');providers.set(key,provider);return{pass:true,format:key};}
function publishMany(entries){
 // Populate every dependent snapshot/profile before notifying synchronous
 // listeners. No event may observe the new parent with the old derived child.
 for(const {key,value,meta,deleteMeta,profileState} of entries){
  if(value)snapshots.set(key,clone(value));else snapshots.delete(key);changed(key);if(deleteMeta)updateMeta.delete(key);else if(meta)updateMeta.set(key,clone(meta));
  if(profileState){if(W.BANLIST_PROFILES){if(profileState.present){const profile=W.BANLIST_PROFILES[key],value=profileState.value;if(profile&&value&&typeof profile==='object'&&typeof value==='object'&&!Array.isArray(profile)&&!Array.isArray(value)){for(const field of Object.keys(profile))delete profile[field];Object.assign(profile,clone(value));}else W.BANLIST_PROFILES[key]=clone(value);}else delete W.BANLIST_PROFILES[key];}}
  else{const profile=W.BANLIST_PROFILES?.[key];if(profile&&value){profile.data=clone(value.data);for(const field of ['effectiveDate','effectiveMonth','datePrecision','mode','source','version','checkedAt','providerVersion','providerId','sourceCommit','contentSha256','retrievalMode','noGeneralList'])profile[field]=value[field];if(value.derivation)profile.derivation=clone(value.derivation);else delete profile.derivation;profile.date=value.effectiveDate;profile.officialEffective=value.effectiveDate;}}
 }
 for(const {key,notify} of entries)if(notify!==false)emit(key,'snapshot-installed');
}
function captureLiveState(){
 seedSnapshots();const state=new Map();for(const key of Object.keys(policies))state.set(key,{key,value:clone(snapshots.get(key)||null),meta:updateMeta.has(key)?clone(updateMeta.get(key)):null,deleteMeta:!updateMeta.has(key),profileState:own(W.BANLIST_PROFILES,key)?{present:true,value:clone(W.BANLIST_PROFILES[key])}:{present:false}});
 const token=Object.freeze({schema:'ygo-format-live-state/v1'});liveStates.set(token,state);return token;
}
async function metadata(key,patch,expectedGeneration){return serialized(key,async()=>{if(expectedGeneration!==undefined&&(generations.get(key)||0)!==expectedGeneration)return updateMeta.get(key)||{};const previous=updateMeta.get(key)||{},next={...previous,...patch};try{if(W.YGOUpdateStore){await W.YGOUpdateStore.ready;const saved=await W.YGOUpdateStore.load('formats:'+key);assertLiveContext(key,saved);await W.YGOUpdateStore.setMeta('formats:'+key,next,{expectedRevision:saved.revision||0});}}catch(error){next.metadataPersistenceError=String(error?.message||error);if(String(error?.message||error)==='UPDATE_STORAGE_STALE_CONTEXT')return next;}updateMeta.set(key,next);return next;});}
function serialized(key,task){key=mutationKey(key);const previous=mutations.get(key)||Promise.resolve(),job=previous.catch(()=>{}).then(task);mutations.set(key,job);return job.finally(()=>{if(mutations.get(key)===job)mutations.delete(key)});}
function checkedSaved(key,saved){if(saved.current===null){if(saved.issues?.some(issue=>issue.slot==='current'))throw Error('INVALID_DURABLE_SNAPSHOT:'+key);return null;}const validation=validateSnapshot(key,saved.current,{requireIdentity:true,allowLegacyNoGeneralListIdentity:true});if(!validation.pass)throw Error('INVALID_DURABLE_SNAPSHOT:'+key);return validation.snapshot;}
function assertLiveContext(key,saved){const current=checkedSaved(key,saved),live=snapshots.get(key);if(current&&current.identity!==live?.identity)throw Error('UPDATE_STORAGE_STALE_CONTEXT');return current;}
async function loadDependency(store){
 // load() authenticates each complete slot. Recheck revisions so a batch from
 // another tab between the two reads cannot be mistaken for one generation.
 for(let attempt=0;attempt<4;attempt++){
  const [parent,child]=await Promise.all([store.load('formats:tcg'),store.load('formats:tcgTraditional')]);
  const [againParent,againChild]=await Promise.all([store.load('formats:tcg'),store.load('formats:tcgTraditional')]);
  if((parent.revision||0)===(againParent.revision||0)&&(child.revision||0)===(againChild.revision||0))return{'formats:tcg':parent,'formats:tcgTraditional':child};
 }
 throw Error('UPDATE_STORAGE_STALE_CONTEXT');
}
async function prepareSnapshotBatch(input){
 const entries=input.map(entry=>clone(entry)),saved={},byChannel=new Map(entries.map(entry=>[entry.channel,entry])),parentEntry=byChannel.get('formats:tcg'),childEntry=byChannel.get('formats:tcgTraditional');
 if(!parentEntry&&!childEntry)return{entries,saved};
 seedSnapshots();const store=W.YGOUpdateStore;if(!store)throw Error('DURABLE_UPDATE_STORE_UNAVAILABLE');await store.ready;Object.assign(saved,await loadDependency(store));
 let parent;if(parentEntry){const checked=validateSnapshot('tcg',parentEntry.payload,{requireIdentity:true});if(!checked.pass)throw Error('INVALID_SNAPSHOT');parent=checked.snapshot;}
 if(childEntry){const checked=validateSnapshot('tcgTraditional',childEntry.payload,{requireIdentity:true});if(!checked.pass)throw Error('INVALID_SNAPSHOT');if(checked.snapshot.derivation){if(!parentEntry)throw Error('DERIVATION_PARENT_REQUIRED');if(!matchesParent(checked.snapshot,parent))throw Error('DERIVATION_PARENT_MISMATCH');}}
 // A complete validated replacement can recover its corrupt current slot.
 // Valid durable state from another tab still requires the same live context.
 for(const entry of [parentEntry,childEntry].filter(Boolean)){const key=entry.channel.slice(8),record=saved[entry.channel];let current;try{current=checkedSaved(key,record);}catch(_){continue;}if(current&&current.identity!==snapshots.get(key)?.identity)throw Error('UPDATE_STORAGE_STALE_CONTEXT');}
 const retainedChild=!childEntry?(assertLiveContext('tcgTraditional',saved['formats:tcgTraditional'])||snapshots.get('tcgTraditional')):null;
 if(parentEntry&&!childEntry&&(!retainedChild||retainedChild.derivation)){
  const value=derivedTraditional(parent);entries.push({channel:'formats:tcgTraditional',payload:value,metadata:{...(parentEntry.metadata||{}),snapshotIdentity:value.identity},initialPrevious:retainedChild||undefined});
 }
 // Explicit Traditional declarations carry their own date/source. Importing
 // one deliberately detaches it from the live default; do not infer a binding.
 for(const entry of entries)if(entry.channel==='formats:tcg'||entry.channel==='formats:tcgTraditional')entry.initialPrevious=snapshots.get(entry.channel.slice(8))||undefined;
 return{entries,saved};
}
function validateSnapshot(format,input,options={}){
 const key=keyOf(format),issues=[];if(!key)return{pass:false,status:'UNKNOWN_FORMAT',issues:['UNKNOWN_FORMAT']};
 const snapshot=normalizeSnapshot(input,key),now=options.now===undefined?Date.now():Number(new Date(options.now)),today=Number.isFinite(now)?new Date(now).toISOString().slice(0,10):null;
 issues.push(...snapshot.issues);if(!today)issues.push('INVALID_UPDATE_CLOCK');else if(timingIssues(snapshot,today).includes('SNAPSHOT_NOT_YET_EFFECTIVE'))issues.push('SNAPSHOT_NOT_YET_EFFECTIVE');
 if(input?.checkedAt!=null&&(!timestamp(input.checkedAt)||Date.parse(input.checkedAt)>now))issues.push('INVALID_CHECKED_AT');
 if(input?.sourceCommit!=null&&!/^[a-f0-9]{40}$/.test(String(input.sourceCommit)))issues.push('INVALID_SOURCE_COMMIT');
 if(input?.contentSha256!=null&&!/^[a-f0-9]{64}$/.test(String(input.contentSha256)))issues.push('INVALID_CONTENT_SHA256');
 const identity=snapshotIdentity(snapshot,key);let legacyIdentityRebound=false;
 if(options.requireIdentity&&input?.identity!==identity){
  // This opt-in is compatibility, never authentication. State-changing callers
  // enable it only after the store envelope or complete backup body hash has
  // covered the original strict boolean. The undated legacy true declaration
  // is valid even though its false counterpart would need a restriction date.
  legacyIdentityRebound=options.allowLegacyNoGeneralListIdentity===true&&key==='speedDuel'&&input?.noGeneralList===true&&snapshot.noGeneralList===true&&snapshot.complete&&issues.length===0&&input.identity===snapshotIdentity({...snapshot,noGeneralList:false},key);
  if(!legacyIdentityRebound)issues.push('SNAPSHOT_IDENTITY_MISMATCH');
 }
 return{pass:snapshot.complete&&issues.length===0,status:issues.length?'INVALID_SNAPSHOT':'VALID_SNAPSHOT',issues:[...new Set(issues)],snapshot:{...snapshot,...(legacyIdentityRebound?{checkedAt:null}:{}),identity},identity,legacyIdentityRebound,...(legacyIdentityRebound?{legacyIdentity:input.identity}:{}),officiallyCertified:false,currentListProven:false};
}
function nextMetadata(key,value,input,options={}){
 const checkedAt=timestamp(input.checkedAt),meta={...(updateMeta.get(key)||{}),checkedAt:options.managed?checkedAt:null,lastAttemptAt:options.managed?checkedAt:null,lastStatus:options.managed?'SUCCESS':'DECLARED',lastFailure:null,providerId:value.providerId||null,snapshotIdentity:value.identity};
 if(meta.legacyIdentityRebound===true){meta.legacyIdentityRebound=false;meta.legacySnapshotIdentity=null;}return meta;
}
const expectedFor=(entries,saved)=>Object.fromEntries(entries.map(entry=>[entry.channel,saved[entry.channel]?.revision||0]));
async function persistEntries(store,entries,saved){
 if(entries.length>1){if(typeof store.commitBatch!=='function')throw Error('ATOMIC_FORMAT_STORE_REQUIRED');return store.commitBatch(entries,{expectedRevisions:expectedFor(entries,saved)});}
 const entry=entries[0];return store.commit(entry.channel,entry.payload,entry.metadata,{expectedRevision:saved[entry.channel]?.revision||0,initialPrevious:entry.initialPrevious});
}
async function installSnapshot(format,input,options={}){
 const key=keyOf(format);if(!key)return{pass:false,status:'UNKNOWN_FORMAT'};
 return serialized(key,async()=>{
  seedSnapshots();const previous=getSnapshot(key),generation=generations.get(key)||0;
  const cancelled=()=>({pass:false,status:'SNAPSHOT_REFRESH_CANCELLED',error:'REQUEST_ABORTED',snapshot:previous,previousPreserved:true});
  if(options.signal?.aborted)return cancelled();
  const validation=validateSnapshot(key,input,{...options,allowLegacyNoGeneralListIdentity:false});if(!validation.pass)return{pass:false,status:'INVALID_SNAPSHOT',issues:validation.issues,previousPreserved:true};
  if(options.expectedGeneration!==undefined&&options.expectedGeneration!==generation)return{pass:false,status:'SNAPSHOT_CHANGED_DURING_REFRESH',previousPreserved:true};
  let value=validation.snapshot;const meta=nextMetadata(key,value,input,options),unchanged=previous?.identity===value.identity||options.managed&&previous?.contentSha256&&previous.contentSha256===value.contentSha256&&snapshotIdentity({...previous,version:value.version,source:value.source},key)===value.identity;
  if(unchanged){value=previous;meta.snapshotIdentity=value.identity;meta.lastProviderVersion=validation.snapshot.providerVersion;}
  const family=key==='tcg'||key==='tcgTraditional',saved={},entries=[],publication=[];
  try{
   const store=W.YGOUpdateStore;if(options.persist!==false){if(!store)throw Error('DURABLE_UPDATE_STORE_UNAVAILABLE');await store.ready;if(options.signal?.aborted)return cancelled();
    if(family)Object.assign(saved,await loadDependency(store));else saved['formats:'+key]=await store.load('formats:'+key);
    for(const channel of Object.keys(saved))assertLiveContext(channel.slice(8),saved[channel]);
   }
   const add=(entryKey,payload,metadata,preservePrevious=false)=>{const channel='formats:'+entryKey;entries.push({channel,payload,metadata,initialPrevious:snapshots.get(entryKey)||undefined,...(preservePrevious?{preservePrevious:true}:{})});publication.push({key:entryKey,value:payload,meta:metadata});};
   if(key==='tcgTraditional'&&value.derivation){
    const parent=snapshots.get('tcg');if(!matchesParent(value,parent))return{pass:false,status:'DERIVATION_PARENT_MISMATCH',previousPreserved:true};
    add('tcg',parent,updateMeta.get('tcg')||{snapshotIdentity:parent.identity},true);
   }
   add(key,value,meta,!!unchanged);
   if(key==='tcg'&&(!snapshots.get('tcgTraditional')||snapshots.get('tcgTraditional').derivation)){
    const child=derivedTraditional(value),childMeta={...meta,snapshotIdentity:child.identity};add('tcgTraditional',child,childMeta,snapshots.get('tcgTraditional')?.identity===child.identity);
   }
   if(options.signal?.aborted)return cancelled();
   const metadataOnly=unchanged&&(key==='tcg'||entries.length===1)&&entries.every(entry=>saved[entry.channel]?.current?.identity===entry.payload.identity);
   if(options.persist!==false){
    // Invocation is the cancellation boundary: the transaction may commit
    // before its Promise settles. Always publish its successful result.
    if(metadataOnly){await store.setMeta('formats:'+key,meta,{expectedRevision:saved['formats:'+key].revision||0});updateMeta.set(key,clone(meta));return{pass:true,status:'SNAPSHOT_UNCHANGED',snapshot:clone(value),durable:true,previousPreserved:true,relatedFormats:entries.map(entry=>entry.channel.slice(8)),officialSourceCertified:false,...(options.signal?.aborted?{cancellationRequestedAfterCommit:true}:{})};}
    await persistEntries(store,entries,saved);
   }
   publishMany(publication);return{pass:true,status:unchanged?'SNAPSHOT_UNCHANGED':'SNAPSHOT_INSTALLED',snapshot:clone(value),durable:options.persist!==false,previousPreserved:!!unchanged,previous:previous?{version:previous.version,identity:previous.identity}:null,relatedFormats:publication.map(entry=>entry.key),officialSourceCertified:false,...(options.signal?.aborted?{cancellationRequestedAfterCommit:true}:{})};
  }catch(error){return{pass:false,status:'SNAPSHOT_PERSISTENCE_FAILED',error:String(error?.message||error),snapshot:previous,previousPreserved:true};}
 });
}
async function followTraditional(options={}){
 // installSnapshot rechecks the captured parent and generation in the family
 // queue, so a queued request cannot follow a replaced parent generation.
 seedSnapshots();const parent=getSnapshot('tcg');if(!parent)return{pass:false,status:'DERIVATION_PARENT_REQUIRED',previousPreserved:true};
 return installSnapshot('tcgTraditional',derivedTraditional(parent),{...options,expectedGeneration:generations.get('tcgTraditional')||0});
}
function restoredValue(key,saved,legacyIdentityRebounds){
 if(saved.current===null)return null;
 const validation=validateSnapshot(key,saved.current,{requireIdentity:true,allowLegacyNoGeneralListIdentity:true});if(!validation.pass)throw Error(validation.issues.join(', '));
 const meta=clone(saved.meta||{});
 if(validation.legacyIdentityRebound){Object.assign(meta,{checkedAt:null,lastAttemptAt:null,lastStatus:'LEGACY_IDENTITY_REBOUND_RECHECK_REQUIRED',snapshotIdentity:validation.identity,legacyIdentityRebound:true,legacySnapshotIdentity:validation.legacyIdentity});legacyIdentityRebounds.push({format:key,scope:'HASH_VERIFIED_DURABLE_CURRENT_SLOT',legacyIdentity:validation.legacyIdentity,identity:validation.identity});}
 return{key,value:validation.snapshot,meta};
}
async function restore(options={}){
 const store=W.YGOUpdateStore;if(!store)return{pass:true,status:'NO_UPDATE_STORE',restored:[],issues:[]};await store.ready;seedSnapshots();
 const fallback=own(options,'fallbackState')?liveStates.get(options.fallbackState):null;
 if(own(options,'fallbackState')&&!fallback)return{pass:false,status:'RESTORE_FALLBACK_INVALID',restored:[],issues:[{error:'INVALID_LIVE_STATE_TOKEN'}]};
 // Only an authenticated clean absence permits the captured volatile state.
 // A later valid durable current always wins; corruption remains an issue.
 const absentFallback=(key,saved)=>{if(!fallback||saved.current!==null||saved.issues?.some(issue=>issue.slot==='current'))return null;const entry=clone(fallback.get(key));entry.notify=!!entry.value||snapshots.has(key)||own(W.BANLIST_PROFILES,key);return entry;};
 const restored=[],issues=[],legacyIdentityRebounds=[],derivationRepairs=[];
 await serialized('tcg',async()=>{try{
  const saved=await loadDependency(store),parentSaved=saved['formats:tcg'],childSaved=saved['formats:tcgTraditional'];
  for(const key of ['tcg','tcgTraditional'])if(saved['formats:'+key].issues?.length)issues.push({format:key,issues:saved['formats:'+key].issues});
  const parent=restoredValue('tcg',parentSaved,legacyIdentityRebounds)||absentFallback('tcg',parentSaved),parentValue=parent?parent.value:snapshots.get('tcg');
  if(!parent&&parentSaved.issues?.some(issue=>issue.slot==='current'))throw Error('INVALID_DURABLE_SNAPSHOT:tcg');
  if(childSaved.current===null&&childSaved.issues?.some(issue=>issue.slot==='current'))throw Error('INVALID_DURABLE_SNAPSHOT:tcgTraditional');
  let child;
  try{child=restoredValue('tcgTraditional',childSaved,legacyIdentityRebounds)||absentFallback('tcgTraditional',childSaved);}catch(error){if(!childSaved.current?.derivation)throw error;}
  const selectedChild=child?child.value:snapshots.get('tcgTraditional');
  const shouldDerive=parentValue&&((childSaved.current?.derivation&&(!child||!matchesParent(child.value,parentValue)))||(childSaved.current===null&&!childSaved.issues?.some(issue=>issue.slot==='current')&&(!selectedChild||selectedChild.derivation)&&(!child||!matchesParent(child.value,parentValue))));
  if(shouldDerive){
   const value=derivedTraditional(parentValue);child={key:'tcgTraditional',value,meta:{...(parent?.meta||updateMeta.get('tcg')||{}),snapshotIdentity:value.identity}};
   if(childSaved.current!==null){
    // Repair only an explicitly marked durable child, under the same parent
    // revision guard. Unmarked historical declarations are never rebound.
    const entries=[{channel:'formats:tcg',payload:parentValue,metadata:parent?.meta||{},preservePrevious:true},{channel:'formats:tcgTraditional',payload:value,metadata:child.meta,preservePrevious:true}];
    await store.commitBatch(entries,{expectedRevisions:expectedFor(entries,saved)});derivationRepairs.push('tcgTraditional');
   }
  }
  if(child?.value?.derivation&&!matchesParent(child.value,parentValue))throw Error('DERIVATION_PARENT_MISMATCH');
  const publication=[parent,child].filter(Boolean);for(const key of ['tcg','tcgTraditional'])if(!publication.some(entry=>entry.key===key))updateMeta.set(key,clone(saved['formats:'+key].meta||{}));
  publishMany(publication);restored.push(...publication.map(entry=>entry.key));
 }catch(error){issues.push({format:'tcg',relatedFormats:['tcg','tcgTraditional'],error:String(error?.message||error)});}});
 for(const key of Object.keys(policies).filter(key=>key!=='tcg'&&key!=='tcgTraditional')){try{
  const saved=await store.load('formats:'+key);if(saved.issues?.length)issues.push({format:key,issues:saved.issues});const entry=restoredValue(key,saved,legacyIdentityRebounds)||absentFallback(key,saved);
  if(entry){publishMany([entry]);restored.push(key);}else updateMeta.set(key,clone(saved.meta||{}));
 }catch(error){issues.push({format:key,error:String(error?.message||error)});}}
 return{pass:issues.length===0,status:issues.length?'RESTORED_WITH_PENDING_ISSUES':'RESTORED',restored,issues,...(legacyIdentityRebounds.length?{legacyIdentityRebounds}:{}),...(derivationRepairs.length?{derivationRepairs}:{})};
}
async function rollbackSnapshot(format,options={}){
 const key=keyOf(format);if(!key)return{pass:false,status:'UNKNOWN_FORMAT'};
 return serialized(key,async()=>{try{
  const store=W.YGOUpdateStore;if(!store)throw Error('DURABLE_UPDATE_STORE_UNAVAILABLE');await store.ready;seedSnapshots();
  const family=key==='tcg'||key==='tcgTraditional',saved=family?await loadDependency(store):{['formats:'+key]:await store.load('formats:'+key)};
  for(const channel of Object.keys(saved))assertLiveContext(channel.slice(8),saved[channel]);
  const old=saved['formats:'+key],validation=validateSnapshot(key,old.previous,{requireIdentity:true,allowLegacyNoGeneralListIdentity:true});if(!old.previous||!validation.pass)throw Error('NO_VALID_PREVIOUS_SNAPSHOT');
  // Selecting history is not a provider check. Payload timestamps alone must
  // not revive freshness, including after replaying an imported snapshot.
  const value=validation.snapshot,meta={...(old.meta||{}),checkedAt:null,lastAttemptAt:null,lastFailure:null,snapshotIdentity:value.identity,lastStatus:'ROLLED_BACK_RECHECK_REQUIRED'},entries=[],publication=[];
  if(validation.legacyIdentityRebound)Object.assign(meta,{checkedAt:null,lastAttemptAt:null,lastStatus:'LEGACY_IDENTITY_REBOUND_RECHECK_REQUIRED',legacyIdentityRebound:true,legacySnapshotIdentity:validation.legacyIdentity});
  else if(meta.legacyIdentityRebound===true){meta.legacyIdentityRebound=false;meta.legacySnapshotIdentity=null;}
  const add=(entryKey,payload,metadata,preservePrevious=false)=>{entries.push({channel:'formats:'+entryKey,payload,metadata,...(preservePrevious?{preservePrevious:true}:{})});publication.push({key:entryKey,value:payload,meta:metadata});};
  if(key==='tcgTraditional'&&value.derivation){const parent=snapshots.get('tcg');if(!matchesParent(value,parent))throw Error('DERIVATION_PARENT_MISMATCH');add('tcg',parent,updateMeta.get('tcg')||{},true);}
  add(key,value,meta);
  if(key==='tcg'&&(!snapshots.get('tcgTraditional')||snapshots.get('tcgTraditional').derivation)){
   // The authenticated previous parent is the rollback authority. A child
   // from a different history cannot supply a different parent generation.
   const child=derivedTraditional(value);add('tcgTraditional',child,{...meta,snapshotIdentity:child.identity});
  }
  if(options.signal?.aborted)return{pass:false,status:'SNAPSHOT_REFRESH_CANCELLED',previousPreserved:true};
  if(family)await persistEntries(store,entries,saved);
  else await store.rollback('formats:'+key,{expectedRevision:old.revision||0,metadata:meta});
  publishMany(publication);
  return{pass:true,status:'SNAPSHOT_ROLLED_BACK',snapshot:getSnapshot(key),relatedFormats:publication.map(entry=>entry.key),...(options.signal?.aborted?{cancellationRequestedAfterCommit:true}:{}),...(validation.legacyIdentityRebound?{legacyIdentityRebounds:[{format:key,scope:'HASH_VERIFIED_DURABLE_PREVIOUS_SLOT',legacyIdentity:validation.legacyIdentity,identity:validation.identity}]}:{})};
 }catch(error){return{pass:false,status:'SNAPSHOT_ROLLBACK_FAILED',error:String(error?.message||error),previousPreserved:true};}});
}
async function refreshSnapshot(format,loader,options={}){
 const key=keyOf(format);if(!key)return{pass:false,status:'UNKNOWN_FORMAT'};
 if(refreshes.has(key)){
  const job=refreshes.get(key),signal=options.signal;if(!signal)return job;
  const cancelled=()=>({pass:false,status:'SNAPSHOT_REFRESH_CANCELLED',error:'REQUEST_ABORTED',sharedRefreshContinues:true,ownedByOtherCaller:true});
  if(signal.aborted)return cancelled();
  return new Promise((resolve,reject)=>{let settled=false;const cleanup=()=>signal.removeEventListener?.('abort',onAbort),finish=value=>{if(settled)return;settled=true;cleanup();resolve(value)},onAbort=()=>finish(cancelled());signal.addEventListener?.('abort',onAbort,{once:true});job.then(value=>finish(signal.aborted?cancelled():value),error=>{if(settled)return;settled=true;cleanup();reject(error)});if(signal.aborted)onAbort();});
 }
 if(options.signal?.aborted)return{pass:false,status:'SNAPSHOT_REFRESH_CANCELLED',error:'REQUEST_ABORTED',previousPreserved:true,snapshot:getSnapshot(key)};
 seedSnapshots();const previous=getSnapshot(key),generation=generations.get(key)||0,profile=W.BANLIST_PROFILES?.[key],rawProfile=profile?clone(profile):null,rawData=profile?.data;
 const job=(async()=>{const attempted=new Date(options.now===undefined?Date.now():Number(new Date(options.now))).toISOString();try{
  if(!loader&&(options.online===false||W.navigator?.onLine===false)){await metadata(key,{lastAttemptAt:attempted,lastStatus:'OFFLINE'},generation);return{pass:false,status:'OFFLINE_USING_LAST_GOOD',previousPreserved:!!previous,snapshot:previous};}
  const staged=clone(profile||{format:key});delete staged.data;
  const load=loader||providers.get(key);if(typeof load!=='function')throw Error('MANAGED_SNAPSHOT_PROVIDER_UNAVAILABLE');
  const loaded=await load(staged,options);if(options.signal?.aborted)throw Error('REQUEST_ABORTED');if(loaded?.pass===false)throw Error(loaded.error||loaded.status||'PROVIDER_FAILED');
  // An explicit loader's date declaration replaces the entire old date group.
  // Mixing its new day/month with old aliases would manufacture a conflict or
  // silently retain an exact day for a source that now establishes only a month.
  const payload=loaded?.snapshot||loaded,dateFields=['effectiveDate','officialEffective','date','effectiveMonth','datePrecision'];
  if(loader&&!Array.isArray(loaded)&&payload&&typeof payload==='object'&&dateFields.some(field=>own(payload,field)))for(const field of dateFields)delete staged[field];
  const candidate=Array.isArray(loaded)?{...staged,data:loaded,format:key}:loader?{...staged,...(loaded?.snapshot||loaded),format:key}:{...(loaded?.snapshot||loaded),format:key};
  if((generations.get(key)||0)!==generation)throw Error('SNAPSHOT_CHANGED_DURING_REFRESH');
  const stored=await installSnapshot(key,candidate,{...options,managed:!loader,persist:options.persist??!loader,expectedGeneration:generation});if(!stored.pass)throw Error(stored.error||stored.issues?.join(', ')||stored.status);
  return{...stored,status:'SNAPSHOT_REFRESHED'};
 }catch(error){
  const retained=getSnapshot(key);
  const sameProfile=profile&&W.BANLIST_PROFILES?.[key]===profile&&(generations.get(key)||0)===generation;
  const recoverMissing=sameProfile&&!Array.isArray(rawProfile.data)&&!Array.isArray(profile.data)&&retained;
  if(sameProfile&&(loader&&Array.isArray(rawProfile.data)||recoverMissing)){
   // Managed providers only receive a staged copy. Preserve the live profile,
   // including legitimate passcode hydration while a request was pending.
   // Explicit legacy loaders may mutate globals and need their raw rollback.
   const restore=clone(loader?rawProfile:profile);
   if(recoverMissing){
    restore.data=clone(retained.data);
    if(!date(restore.date))restore.date=retained.effectiveDate;
    for(const field of ['officialEffective','source','version','effectiveDate','effectiveMonth','datePrecision','mode'])if(!own(restore,field))restore[field]=field==='officialEffective'?retained.effectiveDate:retained[field];
   }
   if(JSON.stringify(profile)!==JSON.stringify(restore)){
    if(Array.isArray(rawData)&&JSON.stringify(rawData)===JSON.stringify(rawProfile.data))restore.data=rawData;
    for(const field of Object.keys(profile))delete profile[field];
    Object.assign(profile,restore);
   }
  }
  const cancelled=options.signal?.aborted===true;
  if((generations.get(key)||0)===generation)await metadata(key,{lastAttemptAt:attempted,lastStatus:cancelled?'CANCELLED':'FAILED',lastFailure:cancelled?null:String(error?.message||error)},generation);
  return{pass:false,status:cancelled?'SNAPSHOT_REFRESH_CANCELLED':previous?'REFRESH_FAILED_USING_PREVIOUS_SNAPSHOT':'REFRESH_FAILED_NO_USABLE_SNAPSHOT',error:String(error?.message||error),previousPreserved:!!previous,snapshot:retained};
 }finally{refreshes.delete(key)}})();refreshes.set(key,job);return job;
}
async function refreshStaleSnapshots(options={}){await ready;const keys=options.formats||[...providers.keys()],results=[];for(const format of keys){const key=keyOf(format);if(options.signal?.aborted){results.push({format:key||format,pass:false,status:'SNAPSHOT_REFRESH_CANCELLED',error:'REQUEST_ABORTED',previousPreserved:true});break}const state=freshness(key,{...options,historical:false});if(!key||!providers.has(key)){results.push({format:key||format,pass:false,status:'PENDING_UNSUPPORTED_PROVIDER'});continue}if(!options.force&&!state.stale){results.push({format:key,pass:true,status:'CHECK_NOT_DUE',freshness:state});continue}results.push({format:key,...await refreshSnapshot(key,null,options)});}return{pass:results.every(x=>x.pass),results};}
function installSnapshotGuard(){
 seedSnapshots();const base=W.fetchBanData;if(typeof base!=='function'||base.__ygoFormatsGuard)return false;
 W.__YGO_FORMAT_BASE_FETCH=base;
 const guard=async function(profile){const pair=Object.entries(W.BANLIST_PROFILES||{}).find(([,value])=>value===profile),key=keyOf(pair?.[0]||profile?.format);if(!key)throw Error('UNMANAGED_BANLIST_PROFILE_PENDING');await ready;const cached=getSnapshot(key);if(cached?.complete){profile.data=clone(cached.data);return clone(cached.data);}const error=Error('NO_VALID_MANAGED_BANLIST_SNAPSHOT');error.previousSnapshotPreserved=false;throw error;};
 guard.__ygoFormatsGuard=true;W.fetchBanData=guard;return true;
}
const ready=Promise.resolve(W.__YGO_ENGINE_READY).then(async()=>{await W.YGODataCatalog?.ready;embeddedBootReady=true;seedSnapshots();const result=await restore();installSnapshotGuard();if(typeof W.dispatchEvent==='function'&&typeof W.CustomEvent==='function')W.dispatchEvent(new W.CustomEvent('ygo-formats-ready'));return result;});
W.YGOFormats=Object.freeze({version:'construction-formats-v2',ready,policies,references,keyOf,normalizeDate:date,normalizeSnapshot,validateSnapshot,validateTraditionalDerivation,prepareSnapshotBatch,followTraditional,validateDeck,snapshotIdentity,recordSnapshot,refreshSnapshot,installSnapshot,rollbackSnapshot,restore,captureLiveState,registerProvider,freshness,refreshStaleSnapshots,availability,normalizePoolSnapshot,eventEvidence,contextEvidence,restrictionEvidence,availabilityEvidence,installSnapshotGuard,getSnapshot,defaultTtlMs:DEFAULT_TTL_MS});
ready.catch(()=>{});
})();

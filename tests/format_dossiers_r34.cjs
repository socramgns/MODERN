/* Dossier declarations are transport data, not certified legal pools.
 * Real application modules run against a serial IndexedDB double in Node.
 * Browser persistence and the exact standalone HTML have a separate suite. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'..'),copy=structuredClone;
const sha=data=>createHash('sha256').update(data).digest('hex');
const runtimeFiles={},testSources={},startHashes={},loadedFiles=new Set();
function source(name,table){const bytes=fs.readFileSync(path.join(ROOT,name));const hash=sha(bytes);if(startHashes[name])assert.equal(hash,startHashes[name],name+' changed between harness loads');else startHashes[name]=hash;table[name]=hash;loadedFiles.add(name);return bytes.toString('utf8');}
function fixture(name='synthetic-declaration.json'){return JSON.parse(source('tests/fixtures/dossiers-r34/'+name,testSources));}
const FLAG_NAMES=['officiallyCertified','officialAvailabilityVerified','officialPasscodesVerified','currentListProven','competitiveCertified','completeLegalPool'];
const flags=value=>FLAG_NAMES.forEach(key=>assert.equal(value[key],false,key));
function fakeIndexedDB(){
 const databases=new Map(),control={failNextWrite:false};
 class Database{
  constructor(){this.stores=new Map();this.tail=Promise.resolve();this.objectStoreNames={contains:name=>this.stores.has(name)};}
  createObjectStore(name){this.stores.set(name,new Map());return{};}close(){}
  transaction(name,mode){
   const db=this,queue=[];let aborted=false,finished=false,release,working;
   const finish=()=>{if(finished)return;finished=true;release?.();};
   const tx={error:null,abort(){if(aborted||finished)return;aborted=true;tx.error=Error('Synthetic abort');setImmediate(()=>{tx.onabort?.();finish();});},objectStore(store){
    if(store!==name)throw Error('Unknown object store');return{get(key){const request={};queue.push(()=>{request.result=copy(working.get(key));request.onsuccess?.();});return request;},put(value){
     if(mode!=='readwrite')throw Error('Read-only transaction');const request={};queue.push(()=>{if(control.failNextWrite){control.failNextWrite=false;tx.error=Error('Synthetic quota failure');request.error=tx.error;request.onerror?.();aborted=true;tx.onerror?.();tx.onabort?.();finish();return;}working.set(value.channel,copy(value));request.onsuccess?.();});return request;
    }};
   }};
   const step=()=>{if(aborted||finished)return;const op=queue.shift();if(op){try{op();}catch(error){tx.error=error;aborted=true;tx.onerror?.();tx.onabort?.();finish();return;}setImmediate(step);}else{if(mode==='readwrite')db.stores.set(name,working);tx.oncomplete?.();finish();}};
   const prior=db.tail;db.tail=new Promise(resolve=>release=resolve);prior.then(()=>{working=new Map([...db.stores.get(name)].map(([key,value])=>[key,copy(value)]));setImmediate(step);});return tx;
  }
 }
 return{control,open(name){const request={};setImmediate(()=>{let db=databases.get(name);if(!db){db=new Database();databases.set(name,db);request.result=db;request.onupgradeneeded?.();}request.result=db;request.onsuccess?.();});return request;},records(){return databases.get('YGO_RUNTIME_UPDATES_V1')?.stores.get('channels');}};
}

async function harness(options={}){
 const indexedDB=options.indexedDB||fakeIndexedDB(),events=[];
 const deck={main:[{id:46986414,qty:3}],extra:[],side:[],skills:[]},context={format:'tcg',asOfDate:'2026-01-02'};
 const W={crypto:options.crypto===false?undefined:webcrypto,indexedDB:options.storage===false?undefined:indexedDB,
  BANLIST_PROFILES:{},deckState:deck,YGOUIState:{getFormatContext:()=>copy(context)},__YGO_ENGINE_READY:Promise.resolve(),
  CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail;}},dispatchEvent:e=>events.push(copy(e))};
 const sandbox=vm.createContext({window:W,structuredClone,TextEncoder,Uint8Array,URL,console,Date,Promise,setTimeout,clearTimeout});
 for(const name of ['update-store','formats','format-pools','format-dossiers']){
  const file='src/app/'+name+'.js';vm.runInContext(source(file,runtimeFiles),sandbox,{filename:file});
 }
 await W.YGOFormatDossiers.ready;
 return{W,D:W.YGOFormatDossiers,F:W.YGOFormats,P:W.YGOFormatPools,S:W.YGOUpdateStore,indexedDB,events,deck,context};
}
const snapshotKey=Object.freeze(['format','version','title','asOfDate','notes','sources','witnesses','entries']);
function canonical(snapshot){return JSON.stringify(Object.fromEntries(snapshotKey.map(key=>[key,snapshot[key]])));}
function protectedState(h){return JSON.stringify([h.deck,h.context,h.P.status(),h.P.get('tcg')]);}
async function install(h,value=fixture()){
 const p=await h.D.preview(value,{format:value.format});assert.equal(p.pass,true,p.error);
 const r=await h.D.install(p.token);assert.equal(r.pass,true,r.error);return r;
}
function rewriteEnvelope(record,slot,change){change(record[slot].payload);record[slot].sha256=sha(JSON.stringify(record[slot].payload));}
const tests=[],test=async(name,fn)=>{try{await fn();tests.push({name,pass:true});console.log('PASS '+name);}catch(error){tests.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
(async()=>{
 testSources['tests/format_dossiers_r34.cjs']=sha(fs.readFileSync(__filename));startHashes['tests/format_dossiers_r34.cjs']=testSources['tests/format_dossiers_r34.cjs'];loadedFiles.add('tests/format_dossiers_r34.cjs');
 await test('Preview hashes the exact imported UTF-8 text and never installs or changes deck, context or pool',async()=>{
  const h=await harness(),raw=JSON.stringify(fixture(),null,2),before=protectedState(h),p=await h.D.preview(raw,{format:'tcg'});
  assert.equal(p.pass,true,p.error);assert.equal(p.summary.rawByteSha256,sha(raw));assert.equal(p.summary.rawByteEncoding,'TextEncoder(inputString)/UTF-8');
  assert.equal(p.summary.expectedRevision,0);assert.equal(p.summary.sourceCount,1);assert.equal(p.summary.witnessCount,3);assert.equal(p.summary.entryCount,2);assert.equal(p.summary.selectedPasscodeCount,0);assert.equal(p.summary.retainedTextSourcesVerified,1);assert.equal(p.summary.declaredSourceHashesWithoutBody,0);
  assert.equal(h.D.get('tcg'),null);assert.equal(h.indexedDB.records().size,0);assert.equal(protectedState(h),before);flags(p);flags(p.summary);
 });
 await test('Installation persists a detached, integrity-bound dossier while candidates and unknowns stay unknown',async()=>{
  const h=await harness(),before=protectedState(h),r=await install(h),live=h.D.get('tcg'),saved=await h.S.load('dossiers:tcg');
  assert.equal(r.durable,true);assert.equal(saved.current.contentSha256,live.contentSha256);assert.equal(sha(canonical(live)),live.contentSha256);
  assert.equal(live.authority,'USER_DECLARED_EVIDENCE_DOSSIER');assert.deepEqual(live.entries[0].candidatePasscodes,[999,94119974]);assert.equal(live.entries[0].selectedPasscode,null);assert.equal(live.entries[1].officialCid,null);assert.equal(live.entries[1].region,null);assert.equal(live.entries[1].platform,null);
  r.snapshot.entries[0].candidatePasscodes.push(1);live.entries[0].name='mutated caller copy';assert.equal(h.D.get('tcg').entries[0].name,'SYNTHETIC identity A');assert.equal(protectedState(h),before);flags(r);flags(h.D.get('tcg'));
 });
 await test('Opaque preview tokens capture detached contents, cannot be forged and are consumed once',async()=>{
  const h=await harness(),value=fixture(),p=await h.D.preview(value);assert.equal(p.pass,true,p.error);value.entries[0].name='changed later';p.summary.title='changed summary';p.snapshot.entries[0].name='changed preview snapshot';
  assert.equal((await h.D.install({})).pass,false);const out=await Promise.all([h.D.install(p.token),h.D.install(p.token)]);assert.equal(out.filter(x=>x.pass).length,1);assert.equal(h.D.get('tcg').entries[0].name,'SYNTHETIC identity A');assert.equal(h.D.get('tcg').title,fixture().title);
 });
 await test('A declaration with a body keeps a checked hash but creates no official identity or legal pool',async()=>{
  const h=await harness();await install(h);const value=h.D.get('tcg');assert.equal(value.sources[0].contentSha256,sha(value.sources[0].contentText));flags(value);assert.equal(h.P.get('tcg'),null);assert.equal(h.F.availability({id:94119974},{format:'tcg'}).eligible,null);
 });
 await test('Export round trips under a fresh service and tampering with contents or either content digest is rejected',async()=>{
  const a=await harness();await install(a);const exported=a.D.exportSnapshot('tcg');assert.equal(exported.schema,'ygo-format-dossier/v1');assert.equal(exported.contentSha256,a.D.get('tcg').contentSha256);flags(exported);
  const b=await harness(),p=await b.D.preview(JSON.stringify(exported));assert.equal(p.pass,true,p.error);await b.D.install(p.token);assert.equal(b.D.get('tcg').contentSha256,a.D.get('tcg').contentSha256);
  for(const alter of [x=>x.snapshot.entries[0].name='tampered',x=>x.contentSha256='0'.repeat(64),x=>x.snapshot.contentSha256='1'.repeat(64)]){const bad=copy(exported);alter(bad);assert.equal((await b.D.preview(bad)).pass,false);}
 });
 await test('Canonical candidate and witness-reference order is stable, while dossier row order remains meaningful',async()=>{
  const a=await harness();await install(a);const one=a.D.get('tcg'),value=fixture();value.entries[0].candidatePasscodes.reverse();value.entries[0].witnessIds.reverse();const p=await a.D.preview(value);assert.equal(p.pass,true,p.error);assert.equal(p.summary.contentSha256,one.contentSha256);
  value.entries.reverse();const changed=await a.D.preview(value);assert.equal(changed.pass,true,changed.error);assert.notEqual(changed.summary.contentSha256,one.contentSha256);
 });
 await test('Explicit passcode choice requires a supplied hashed mapping witness and remains only user declared',async()=>{
  const h=await harness(),value=fixture();value.entries[0].selectedPasscode=94119974;value.entries[0].reviewState='EXPLICIT_SELECTION';value.entries[0].selectionReason='Synthetic explicit selection from supplied declaration, not authentication.';
  await install(h,value);const result=h.D.get('tcg');assert.equal(result.entries[0].selectedPasscode,94119974);flags(result);assert.equal(result.authority,'USER_DECLARED_EVIDENCE_DOSSIER');assert.equal(h.P.get('tcg'),null);
 });
 await test('A numeric passcode accepts its exact unpadded or eight-digit printed spelling without matching longer numbers or another CID',async()=>{
  const h=await harness();
  function mapping(printed,cid='4038'){
   const value=fixture(),quote='CID '+cid+' → passcode '+printed+' (synthetic declared mapping)';
   value.sources[0].contentText=value.sources[0].contentText.replace(value.witnesses[0].quote,quote);
   value.sources[0].contentSha256=sha(value.sources[0].contentText);value.witnesses[0].quote=quote;
   Object.assign(value.entries[0],{candidatePasscodes:[559600],selectedPasscode:559600,reviewState:'EXPLICIT_SELECTION',selectionReason:'Synthetic explicit selection; printed leading zeroes do not change the numeric identity.'});
   return value;
  }
  for(const printed of ['559600','00559600']){
   const result=await install(h,mapping(printed));assert.equal(result.snapshot.entries[0].selectedPasscode,559600);flags(result.snapshot);assert.equal(h.P.get('tcg'),null);
  }
  for(const value of [mapping('000559600'),mapping('100559600'),mapping('00559600','5559'),mapping('00559600','14038')])assert.equal((await h.D.preview(value)).pass,false);
 });
 await test('A selected passcode cannot be inferred from a name, sole candidate, absent CID, missing reason or unrelated witness',async()=>{
  const h=await harness();for(const alter of [x=>x.entries[0].selectedPasscode=94119974,x=>{x.entries[0].selectedPasscode=123;x.entries[0].reviewState='EXPLICIT_SELECTION';x.entries[0].selectionReason='not a candidate';},x=>{Object.assign(x.entries[0],{selectedPasscode:94119974,reviewState:'EXPLICIT_SELECTION',selectionReason:'reason',officialCid:null});},x=>{Object.assign(x.entries[0],{selectedPasscode:94119974,reviewState:'EXPLICIT_SELECTION',selectionReason:null});},x=>{Object.assign(x.entries[0],{selectedPasscode:94119974,reviewState:'EXPLICIT_SELECTION',selectionReason:'reason',witnessIds:['printingA']});},x=>{Object.assign(x.entries[0],{selectedPasscode:94119974,reviewState:'EXPLICIT_SELECTION',selectionReason:'reason'});x.sources[0].contentText=null;},x=>{Object.assign(x.entries[0],{selectedPasscode:94119974,reviewState:'EXPLICIT_SELECTION',selectionReason:'reason',officialCid:'5559'});},x=>{Object.assign(x.entries[0],{selectedPasscode:999,reviewState:'EXPLICIT_SELECTION',selectionReason:'reason'});}]){const value=fixture();alter(value);assert.equal((await h.D.preview(value)).pass,false,JSON.stringify(value.entries[0]));}
  const one=fixture();one.entries[0].candidatePasscodes=[94119974];await install(h,one);assert.equal(h.D.get('tcg').entries[0].selectedPasscode,null);
 });
 await test('Five retained publisher printing observations preserve candidate-only passcodes and unknown jurisdiction',async()=>{
  const h=await harness(),real=fixture('retained-five-cid-unresolved.json');await install(h,real);const d=h.D.get('speedDuel');for(const row of real.entries){const src=real.sources.find(x=>x.id==='detail'+row.officialCid),raw=source('evidence/revision34/research/speed-five-card-followup/sources/'+row.officialCid+'.html',testSources);assert.equal(sha(raw),src.contentSha256);assert(raw.includes(row.printingCode));}assert.equal(d.entries.length,5);assert.deepEqual(d.entries.map(x=>x.printingCode),['SBTK-ENSP1','SBTK-ENSP2','SBTK-ENSP3','SBTK-ENSP4','SBTK-ENSP5']);
  assert(d.entries.every(x=>x.selectedPasscode===null&&x.region===null&&x.platform===null&&x.reviewState==='CANDIDATE_ONLY'));assert(d.sources.every(x=>x.contentText===null&&/^[a-f0-9]{64}$/.test(x.contentSha256)));flags(d);assert.equal(h.P.get('speedDuel'),null);
 });
 await test('A retained real publisher source body can be rehashed without promoting a passcode or jurisdiction',async()=>{
  const h=await harness(),value=fixture('retained-five-cid-unresolved.json');value.sources[0].contentText=source('evidence/revision34/research/speed-five-card-followup/sources/4038.html',testSources);const p=await h.D.preview(value);assert.equal(p.pass,true,p.error);assert.equal(p.summary.retainedTextSourcesVerified,1);assert.equal(p.summary.declaredSourceHashesWithoutBody,4);await h.D.install(p.token);const saved=h.D.get('speedDuel');assert.equal(sha(saved.sources[0].contentText),value.sources[0].contentSha256);assert.equal(saved.entries[0].selectedPasscode,null);assert.equal(saved.entries[0].region,null);flags(saved);
 });
 await test('A declared source digest without its body is preserved without invented verification or fetched content',async()=>{
  const h=await harness(),value=fixture();value.sources[0].contentText=null;await install(h,value);const source=h.D.get('tcg').sources[0];assert.equal(source.contentText,null);assert.equal(source.contentSha256,value.sources[0].contentSha256);flags(h.D.get('tcg'));
 });
 await test('Supplied source bodies, witness quotes and declared line ranges must agree exactly',async()=>{
  const h=await harness();for(const alter of [x=>x.sources[0].contentText+='changed',x=>x.sources[0].contentSha256='0'.repeat(64),x=>x.sources[0].contentSha256=null,x=>x.witnesses[0].quote='not in source',x=>x.witnesses[0].lineStart=3,x=>x.witnesses[0].lineEnd=1,x=>x.witnesses[0].lineStart=0]){const value=fixture();alter(value);assert.equal((await h.D.preview(value)).pass,false);}
 });
 await test('Malformed dates and publication after capture are rejected, but historical or future observations are not availability decisions',async()=>{
  const h=await harness();for(const alter of [x=>x.asOfDate='2026-02-30',x=>x.sources[0].retrievedAt='yesterday',x=>x.sources[0].retrievedAt='2026-02-30T00:00:00.123456Z',x=>x.sources[0].retrievedAt='2026-01-03T24:00:00Z',x=>x.sources[0].publishedDate='2026-01-04',x=>x.entries[0].releaseDate='2026-02-30']){const value=fixture();alter(value);assert.equal((await h.D.preview(value)).pass,false);}
  const future=fixture();future.entries[0].releaseDate='2027-01-01';future.asOfDate='2005-01-01';const p=await h.D.preview(future);assert.equal(p.pass,true,p.error);assert.equal(p.summary.selectedPasscodeCount,0);
 });
 await test('Duplicate IDs, invalid exact CIDs, candidate IDs and dangling witness references cannot reach storage',async()=>{
  const h=await harness();for(const alter of [x=>x.sources.push(copy(x.sources[0])),x=>x.witnesses.push(copy(x.witnesses[0])),x=>x.entries.push(copy(x.entries[0])),x=>x.entries[0].officialCid='04038',x=>x.entries[0].officialCid=4038,x=>x.entries[0].candidatePasscodes=[1,1],x=>x.entries[0].candidatePasscodes=[true],x=>x.entries[0].candidatePasscodes=[0],x=>x.entries[0].candidatePasscodes=[4294967296],x=>x.entries[0].witnessIds=['missing'],x=>x.witnesses[0].sourceId='missing',x=>x.witnesses[0].kind='UNKNOWN']){const value=fixture();alter(value);assert.equal((await h.D.preview(value)).pass,false);}
  assert.equal(h.indexedDB.records().size,0);
 });
 await test('Executable properties, reserved keys, unknown fields and excessive depth/size are rejected without execution',async()=>{
  const h=await harness();let getterCalls=0;const getter=fixture();Object.defineProperty(getter,'title',{enumerable:true,get(){getterCalls++;return 'getter executed';}});let nested={};for(let n=0;n<28;n++)nested={nested};
  for(const input of [getter,JSON.stringify(fixture()).replace('{','{"__proto__":{},'),{...fixture(),unknown:true},{...fixture(),notes:nested},JSON.stringify({...fixture(),notes:'x'.repeat(4*1024*1024)})])assert.equal((await h.D.preview(input)).pass,false);assert.equal(getterCalls,0);assert.equal(h.indexedDB.records().size,0);
 });
 await test('A near-limit raw input cannot promise an oversized normalized export, while an accepted large dossier installs and reimports',async()=>{
  const h=await harness();await install(h);const live=h.D.get('tcg'),durable=await h.S.load('dossiers:tcg'),before=protectedState(h),cap=h.D.maxBytes;
  function large(margin){
   const value={format:'tcg',version:'SYNTHETIC_LARGE_BOUNDARY',title:'Synthetic normalized transport boundary',asOfDate:'2026-01-02',sources:[{id:'largeSource',title:'Synthetic retained text',url:'https://example.org/synthetic-large-dossier-no-fetch',retrievedAt:'2026-01-03T12:00:00Z',contentSha256:'0'.repeat(64),contentText:''}],witnesses:[],entries:[]};
   const base=Buffer.byteLength(JSON.stringify(value));value.sources[0].contentText='x'.repeat(cap-base-margin);value.sources[0].contentSha256=sha(value.sources[0].contentText);return JSON.stringify(value);
  }
  const oversizedNormalized=large(20);assert(Buffer.byteLength(oversizedNormalized)<cap);
  const rejected=await h.D.preview(oversizedNormalized);assert.equal(rejected.pass,false);assert.match(rejected.status,/TOO_LARGE/);assert.equal(rejected.token,undefined);assert.deepEqual(h.D.get('tcg'),live);assert.deepEqual(await h.S.load('dossiers:tcg'),durable);assert.equal(protectedState(h),before);
  const accepted=await h.D.preview(large(16*1024));assert.equal(accepted.pass,true,accepted.error);const installed=await h.D.install(accepted.token);assert.equal(installed.pass,true,installed.error);
  const exported=JSON.stringify(h.D.exportSnapshot('tcg'));assert(Buffer.byteLength(exported)<=cap);const fresh=await harness(),p=await fresh.D.preview(exported);assert.equal(p.pass,true,p.error);const restored=await fresh.D.install(p.token);assert.equal(restored.pass,true,restored.error);assert.equal(fresh.D.get('tcg').contentSha256,h.D.get('tcg').contentSha256);flags(restored.snapshot);assert.equal(fresh.P.get('tcg'),null);assert.equal(protectedState(h),before);
 });
 await test('Imported authority, official, current, completeness and competitive certification claims never become trusted',async()=>{
  const h=await harness();for(const key of [...FLAG_NAMES,'officialIdentityCertified','officialLegalityCertified','currentPoolProven','certified','certification']){assert.equal((await h.D.preview({...fixture(),[key]:true})).pass,false,key);const value=fixture();value.sources[0][key]=true;assert.equal((await h.D.preview(value)).pass,false,key);}
  for(const authority of ['OFFICIAL','AUTHENTICATED_PUBLISHER','USER_DECLARED_DATED_POOL'])assert.equal((await h.D.preview({...fixture(),authority})).pass,false);
 });
 await test('Unknown envelope versions, cross-format options and malformed URLs are rejected before any install',async()=>{
  const h=await harness();await install(h);const valid=h.D.exportSnapshot('tcg'),before=h.D.get('tcg');assert.equal((await h.D.preview({...valid,schema:'ygo-format-dossier/v999'})).pass,false);assert.equal((await h.D.preview(fixture(),{format:'master'})).pass,false);assert.equal((await h.D.preview(fixture(),{unrecognized:true})).pass,false);
  for(const url of ['javascript:alert(1)','data:text/html,hello','not a URL']){const value=fixture();value.sources[0].url=url;assert.equal((await h.D.preview(value)).pass,false);}assert.deepEqual(h.D.get('tcg'),before);
 });
 await test('Concurrent captured previews and independent tabs cannot overwrite a newer durable revision',async()=>{
  const db=fakeIndexedDB(),a=await harness({indexedDB:db}),b=await harness({indexedDB:db}),p=await a.D.preview(fixture());await install(b,{...fixture(),version:'SYNTHETIC_NEWER_TAB'});const old=await a.S.load('dossiers:tcg'),r=await a.D.install(p.token);assert.equal(r.pass,false);assert.match(r.status,/STALE/);assert.equal(r.previousPreserved,true);assert.deepEqual(await a.S.load('dossiers:tcg'),old);
 });
 await test('Quota-aborted commit preserves live dossier, both durable slots and active deck/context/pools',async()=>{
  const h=await harness();await install(h);await install(h,{...fixture(),version:'SYNTHETIC_B'});const live=h.D.get('tcg'),before=await h.S.load('dossiers:tcg'),protectedBefore=protectedState(h),p=await h.D.preview({...fixture(),version:'SYNTHETIC_C'});h.indexedDB.control.failNextWrite=true;const r=await h.D.install(p.token);assert.equal(r.pass,false);assert.equal(r.previousPreserved,true);assert.equal(r.durableChanged,false);assert.deepEqual(h.D.get('tcg'),live);assert.deepEqual(await h.S.load('dossiers:tcg'),before);assert.equal(protectedState(h),protectedBefore);
 });
 await test('Fresh service restores format-separated durable dossiers and rollback only exchanges that dossier history',async()=>{
  const db=fakeIndexedDB(),a=await harness({indexedDB:db});await install(a);await install(a,{...fixture(),version:'SYNTHETIC_B'});await install(a,{...fixture(),format:'master',version:'SYNTHETIC_MASTER'});const b=await harness({indexedDB:db}),before=protectedState(b);assert.equal(b.D.get('tcg').version,'SYNTHETIC_B');assert.equal(b.D.get('master').version,'SYNTHETIC_MASTER');assert.equal(b.D.get('ocg'),null);const r=await b.D.rollback('tcg');assert.equal(r.pass,true,r.error);assert.equal(b.D.get('tcg').version,fixture().version);assert.equal(b.D.get('master').version,'SYNTHETIC_MASTER');assert.equal(protectedState(b),before);
 });
 await test('A corrupt outer current is not promoted, while verified previous is explicitly recoverable',async()=>{
  const h=await harness();await install(h);await install(h,{...fixture(),version:'SYNTHETIC_B'});h.indexedDB.records().get('dossiers:tcg').current.sha256='0'.repeat(64);assert.equal((await h.D.restore()).pass,false);assert.equal(h.D.get('tcg'),null);const r=await h.D.rollback('tcg');assert.equal(r.pass,true,r.error);assert.equal(h.D.get('tcg').version,fixture().version);
 });
 await test('A semantically corrupt current with a rebound outer digest cannot overwrite the good previous',async()=>{
  const h=await harness();await install(h);await install(h,{...fixture(),version:'SYNTHETIC_B'});const record=h.indexedDB.records().get('dossiers:tcg');rewriteEnvelope(record,'current',x=>x.entries[0].name='corrupt inner contents');assert.equal((await h.D.restore()).pass,false);const before=copy(h.indexedDB.records().get('dossiers:tcg')),p=await h.D.preview({...fixture(),version:'SYNTHETIC_C'}),r=await h.D.install(p.token);assert.equal(r.pass,false);assert.equal(r.previousPreserved,true);assert.deepEqual(h.indexedDB.records().get('dossiers:tcg'),before);assert.equal((await h.D.rollback('tcg')).pass,true);assert.equal(h.D.get('tcg').version,fixture().version);
 });
 await test('A semantically invalid previous remains unavailable even if the storage envelope hash is rebound',async()=>{
  for(const alter of [x=>x.contentSha256='f'.repeat(64),x=>x.format='master',x=>x.entries[0].witnessIds=['unknown']]){const h=await harness();await install(h);await install(h,{...fixture(),version:'SYNTHETIC_B'});rewriteEnvelope(h.indexedDB.records().get('dossiers:tcg'),'previous',alter);await h.D.restore();const before=copy(h.indexedDB.records().get('dossiers:tcg')),r=await h.D.rollback('tcg');assert.equal(r.pass,false);assert.equal(r.previousPreserved,true);assert.deepEqual(h.indexedDB.records().get('dossiers:tcg'),before);assert.equal(h.D.get('tcg').version,'SYNTHETIC_B');}
 });
 await test('Stale rollback precondition cannot replace the newer current and a fresh revision succeeds',async()=>{
  const h=await harness();await install(h);const revision=(await h.S.load('dossiers:tcg')).revision;await install(h,{...fixture(),version:'SYNTHETIC_B'});const before=await h.S.load('dossiers:tcg'),bad=await h.D.rollback('tcg',{expectedRevision:revision});assert.equal(bad.pass,false);assert.match(bad.status,/STALE/);assert.deepEqual(await h.S.load('dossiers:tcg'),before);assert.equal((await h.D.rollback('tcg',{expectedRevision:before.revision})).pass,true);
 });
 await test('A competing tab during async rollback verification is rejected at the captured durable revision',async()=>{
  const h=await harness();await install(h);const previous=h.D.get('tcg');await install(h,{...fixture(),version:'SYNTHETIC_B'});const concurrent=copy(h.D.get('tcg'));concurrent.version='CONCURRENT_DURABLE';concurrent.contentSha256=sha(canonical(concurrent));let injected=false;
  h.W.crypto={subtle:{async digest(algorithm,bytes){const text=new TextDecoder().decode(bytes);if(!injected&&text===canonical(previous)){injected=true;await h.S.commit('dossiers:tcg',concurrent);}return webcrypto.subtle.digest(algorithm,bytes);}}};
  const r=await h.D.rollback('tcg');assert.equal(injected,true);assert.equal(r.pass,false);assert.match(r.status,/STALE/);assert.equal((await h.S.load('dossiers:tcg')).current.version,'CONCURRENT_DURABLE');assert.equal(h.D.get('tcg').version,'SYNTHETIC_B');
 });
 await test('Missing durable storage or SHA capability cannot claim a successful temporary installation',async()=>{
  for(const options of [{storage:false},{crypto:false}]){const h=await harness(options);assert.equal((await h.D.preview(fixture())).pass,false);assert.equal(h.D.get('tcg'),null);assert.equal(h.D.status().available,false);}
 });
 await test('Dossier channel whitelist cannot touch restriction/pool channels or admit arbitrary channel suffixes',async()=>{
  const h=await harness();for(const key of ['dossiers:unknown','dossiers:tcg:extra','dossiers:ocgAE','dossiers:','dossier:tcg'])await assert.rejects(h.S.load(key),/INVALID_UPDATE_CHANNEL/);
  await h.S.commit('formats:tcg',{syntheticRestriction:'unchanged'});await h.S.commit('pools:tcg',{syntheticPoolSentinel:true});const before=await Promise.all([h.S.load('formats:tcg'),h.S.load('pools:tcg')]);await install(h);await install(h,{...fixture(),version:'SYNTHETIC_B'});await h.D.rollback('tcg');assert.deepEqual(await Promise.all([h.S.load('formats:tcg'),h.S.load('pools:tcg')]),before);
 });
 const runtimeStable=[...loadedFiles].every(name=>sha(fs.readFileSync(path.join(ROOT,name)))===startHashes[name]);
 const report={schema:'ygo-format-dossiers-r34/v1',pass:tests.every(x=>x.pass)&&runtimeStable,total:tests.length,tests,witnesses:[],scope:{dossierTransportOnly:true,syntheticFixturesClearlySeparated:true,retainedFiveCidFixtureDoesNotReauthenticateSources:true,indexedDbDouble:true,nativeBrowserTest:false,htmlBuildBinding:null,officialRulesCertified:false,competitiveCertified:false,physicalDevicesTested:false,assistiveTechnologyTested:false}};
 const output=process.env.YGO_R34_DOSSIER_NODE_RESULTS||path.join(ROOT,'tests/format-dossiers-r34-results.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 const binding={schema:'ygo-r34-dossier-node-source-binding/v1',pass:report.pass,reportSha256:sha(fs.readFileSync(output)),cases:tests.length,freshReplayWitnesses:0,runtimeFiles,testSources,htmlBuildBinding:null,runtimeHashesUnchangedAtRunBoundaries:runtimeStable,runtimeStableDuringRunIndependentlyProven:false};
 const bindingOut=process.env.YGO_R34_DOSSIER_NODE_BINDING||path.join(ROOT,'tests/format-dossiers-r34-binding-results.json');fs.mkdirSync(path.dirname(bindingOut),{recursive:true});fs.writeFileSync(bindingOut,JSON.stringify(binding,null,2)+'\n');
 console.log(JSON.stringify({pass:report.pass,cases:tests.length,output,binding:bindingOut}));if(!report.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

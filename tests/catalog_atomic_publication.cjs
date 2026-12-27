'use strict';
/* Exercise the actual catalogue in a VM. Only durable storage is a labelled
 * model here: browser IndexedDB and native execution are tested elsewhere. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHash,webcrypto}=require('node:crypto');
const copy=structuredClone,root=path.resolve(__dirname,'..');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const files=['cards.cdb','cards-rush.cdb','cards-skills.cdb','cards-unofficial.cdb','cards-skills-unofficial.cdb'];
const rowsOf=()=>[
 [1,'First Normal','Original text',17,16,1,'cards.cdb',1,1000,1000,4,'0',3,0,0],
 [2,'First Alternate','Alternate artwork',17,16,1,'cards.cdb',1,1000,1000,4,'0',3,1,0],
 [3,'Unresolved Legacy','No technical identity',1,0,1,'legacy.cdb',null,null,null,null,null,null,null,null]
];
const bindingOf=(scripts='b')=>({coreHash:'1'.repeat(64),sdkHash:'2'.repeat(64),scriptsCommit:scripts.repeat(40),
 scriptsManifestHash:'3'.repeat(64),cardDataHash:'4'.repeat(64),protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'});
function manifestOf(rows,commit='a'.repeat(40)){
 const aliases={},sourceFamilies={};
 for(const row of rows){if(row[13]>0)aliases[row[0]]=row[13];sourceFamilies[row[6]]=(sourceFamilies[row[6]]||0)+1;}
 const unmatchedLegacyRows=rows.filter(row=>!files.includes(row[6])).map(row=>({id:row[0],name:row[1],source:row[6]}));
 const unknownMonsterIds=rows.filter(row=>Number(row[3])&1).filter(row=>!Number.isFinite(row[8])||!Number.isFinite(row[9])).map(row=>row[0]);
 return{schemaVersion:2,cardCount:rows.length,sourceCommit:commit,sourceVersion:commit,retrievalMode:'IMMUTABLE_COMMIT',
  hashEncoding:'JSON.stringify/UTF-8',cardsSha256:hash(rows),aliases,sourceFamilies,canonicalNames:{},
  unmatchedLegacyRows,unknownSourceCount:unmatchedLegacyRows.length,matchedSourceCount:rows.length-unmatchedLegacyRows.length,
  unknownMonsterIds,unknownMonsterCount:unknownMonsterIds.length,
  sources:files.map(file=>({file,commit,url:'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/'+commit+'/'+file,
   sha256:'f'.repeat(64),bytes:1024,records:1}))};
}
function payloadOf(rows,commit='b'.repeat(40),binding=bindingOf()){
 const manifest=manifestOf(rows,commit);manifest.nativeRulesBinding=copy(binding);
 return{schema:'ygo-runtime-catalogue/v1',hashEncoding:'JSON.stringify/UTF-8',sourceCommit:commit,sourceVersion:commit,
  retrievalMode:'IMMUTABLE_COMMIT',checkedAt:'2026-12-22T01:00:00.000Z',nativeRulesBinding:copy(binding),rows:copy(rows),manifest};
}
async function harness(){
 const rows=rowsOf(),manifest=manifestOf(rows),events=[];
 const model={record:{revision:0,current:null,previous:null,meta:{},issues:[]},writes:0,loads:0,onLoad:null};
 const store={ready:Promise.resolve(),status:()=>({durable:true,modelOnly:true}),
  async load(channel){assert.equal(channel,'catalogue');model.loads++;await model.onLoad?.();return copy(model.record);},
  async commit(channel,payload,metadata={},options={}){
   assert.equal(channel,'catalogue');
   if(options.expectedRevision!==undefined)assert.equal(options.expectedRevision,model.record.revision,'model CAS expectation');
   model.record={revision:model.record.revision+1,current:copy(payload),previous:copy(model.record.current||options.initialPrevious||null),
    meta:{...copy(model.record.meta),...copy(metadata)},issues:[]};model.writes++;return copy(model.record);
  }};
 const W={YGO_CATALOG_MANIFEST:manifest,YGO_BUILD_MANIFEST:{buildId:'fixture-html',catalogSha256:manifest.cardsSha256,catalogCardCount:rows.length},
  CARD_CATALOG:rows.map(row=>({id:row[0],name:row[1],desc:row[2],source:row[6]})),YGOUpdateStore:store,crypto:webcrypto,
  getEmbeddedDB:async()=>copy(rows),__YGO_ENGINE_READY:Promise.resolve(),dispatchEvent:event=>events.push(event),
  decodeCDBType:bits=>bits&1?'Effect Monster':bits&2?'Spell Card':'Trap Card'};
 const context=vm.createContext({window:W,structuredClone,TextEncoder,Uint8Array,console,Date,Promise,
  CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail;}}});
 vm.runInContext(fs.readFileSync(path.join(root,'src/app/catalog.js'),'utf8'),context,{filename:'catalog.js'});
 await W.YGODataCatalog.ready;
 return{W,C:W.YGODataCatalog,store,model,events,rows,manifest};
}
function candidateFor(h){
 const rows=copy(h.rows);rows[0][8]=1800;
 rows.push([10,'New Alternate','Exact technical variant',17,16,0,'cards.cdb',1,1000,1000,4,'0',3,1,0]);
 return payloadOf(rows);
}
async function commitAndActivate(h,token){
 await h.store.commit('catalogue',token.publication.entry.payload,token.publication.entry.metadata,
  {expectedRevision:token.publication.record.revision,initialPrevious:token.publication.entry.initialPrevious});
 return h.C.activateRuntimePublication(token);
}

(async()=>{
 let checks=0;
 const test=async(name,work)=>{await work();checks++;console.log('PASS '+name);};
 await test('Preparation is immutable and does not change the active view, metadata or durable record',async()=>{
  const h=await harness(),input=candidateFor(h),before=h.W.CARD_CATALOG,stored=copy(h.model.record),events=h.events.length;
  const token=await h.C.prepareRuntimePublication(input);
  assert.equal(h.W.CARD_CATALOG,before);assert.equal(h.C.lookup(10),null);assert.deepEqual(h.model.record,stored);assert.equal(h.model.writes,0);
  assert.equal(h.events.length,events);assert.equal(token.publication.channel,'catalogue');assert.equal(token.publication.durableMatches,false);
  assert.equal(token.payload,token.publication.entry.payload);assert.equal(token.publication.record.revision,0);
  assert.equal(token.publication.entry.initialPrevious.schema,'ygo-embedded-catalogue-reference/v1');
  assert(Object.isFrozen(token)&&Object.isFrozen(token.payload.rows[0])&&Object.isFrozen(token.publication.record.meta));
  input.rows[0][8]=9999;input.nativeRulesBinding.coreHash='f'.repeat(64);
  assert.equal(token.payload.rows[0][8],1800);assert.equal(token.payload.nativeRulesBinding.coreHash,'1'.repeat(64));
  assert.throws(()=>{token.publication.entry.metadata.sourceCommit='x';},TypeError);
 });
 await test('Caller CAS precedes promotion and physical alias identity and deck objects survive',async()=>{
  const h=await harness(),card={id:1,qty:2,ownerPlayer:1,custom:{retained:true}};
  h.W.deckState={main:[card],extra:[],side:[]};
  const token=await h.C.prepareRuntimePublication(candidateFor(h));
  const result=await commitAndActivate(h,token);
  assert.equal(result.loaded,true);assert.equal(result.cardsSha256,token.payload.manifest.cardsSha256);
  assert.equal(h.model.writes,1);assert.equal(h.C.lookup(10).id,10);assert.equal(h.C.canonicalIdentity(10).canonicalId,1);
  assert.equal(h.C.lookup(10).name,'New Alternate');assert.equal(h.C.rulesCard(1).atk,1800);
  assert.equal(h.W.deckState.main[0],card);assert.equal(card.qty,2);assert.equal(card.ownerPlayer,1);assert.equal(card.custom.retained,true);
  assert.equal(h.events.at(-1).detail.reason,'NATIVE_RULES_COORDINATED');
  assert.equal(h.C.runtimeNativeBinding().scriptsCommit,'b'.repeat(40));
  const binding=h.C.runtimeNativeBinding();binding.coreHash='f'.repeat(64);
  assert.equal(h.C.runtimeNativeBinding().coreHash,'1'.repeat(64));
  assert.throws(()=>h.C.activateRuntimePublication(token),error=>error.code==='CATALOGUE_PUBLICATION_NOT_PREPARED');
 });
 await test('Matching durable payload is fully validated and retains its original checkedAt and history',async()=>{
  const h=await harness();await commitAndActivate(h,await h.C.prepareRuntimePublication(candidateFor(h)));
  const old=copy(h.model.record),payload=h.C.runtimeSnapshot();payload.checkedAt='2026-12-23T01:00:00.000Z';
  const token=await h.C.prepareRuntimePublication(payload);
  assert.equal(token.publication.durableMatches,true);assert.equal(token.payload.checkedAt,old.current.checkedAt);
  assert.deepEqual(token.publication.record,({revision:old.revision,current:old.current,previous:old.previous,meta:old.meta}));
  assert.equal(h.model.writes,1);h.C.activateRuntimePublication(token);
  assert.equal(h.model.writes,1);assert.deepEqual(h.model.record,old);
 });
 await test('Matching hash and binding cannot bless corrupt stored alias metadata',async()=>{
  const h=await harness();await commitAndActivate(h,await h.C.prepareRuntimePublication(candidateFor(h)));
  const candidate=h.C.runtimeSnapshot(),before=h.C.rawRows();h.model.record.current.manifest.aliases['10']=2;
  const stored=copy(h.model.record),writes=h.model.writes;
  await assert.rejects(h.C.prepareRuntimePublication(candidate),error=>error.code==='INVALID_STORED_RUNTIME_CATALOGUE');
  assert.deepEqual(h.C.rawRows(),before);assert.deepEqual(h.model.record,stored);assert.equal(h.model.writes,writes);
 });
 await test('Source changes invalidate a prepared view even when the row fingerprint is unchanged',async()=>{
  const h=await harness(),token=await h.C.prepareRuntimePublication(candidateFor(h));
  const other=payloadOf(h.rows,'c'.repeat(40));assert.equal((await h.C.installRuntimeSnapshot(other)).pass,true);
  assert.equal(h.C.status().cardsSha256,h.manifest.cardsSha256);
  assert.throws(()=>h.C.assertRuntimePublication(token),error=>error.code==='CATALOGUE_PUBLICATION_STALE');
  assert.throws(()=>h.C.activateRuntimePublication(token),error=>error.code==='CATALOGUE_PUBLICATION_NOT_PREPARED');
  assert.equal(h.C.lookup(10),null);assert.equal(h.C.status().sourceCommit,'c'.repeat(40));
 });
 await test('Native-binding-only changes invalidate a prepared view without relying on row hashes',async()=>{
  const h=await harness(),first=payloadOf(h.rows);assert.equal((await h.C.installRuntimeSnapshot(first)).pass,true);
  const token=await h.C.prepareRuntimePublication(candidateFor(h));
  const other=payloadOf(h.rows,first.sourceCommit,bindingOf('d'));
  assert.equal((await h.C.installRuntimeSnapshot(other)).pass,true);
  assert.equal(h.C.status().cardsSha256,first.manifest.cardsSha256);
  assert.throws(()=>h.C.activateRuntimePublication(token),error=>error.code==='CATALOGUE_PUBLICATION_STALE');
  assert.equal(h.C.runtimeNativeBinding().scriptsCommit,'d'.repeat(40));
 });
 await test('A racing live publication during storage reads aborts preparation without overwriting it',async()=>{
  const h=await harness(),other=payloadOf(h.rows,'c'.repeat(40));let raced=false;
  h.model.onLoad=async()=>{if(raced)return;raced=true;h.model.onLoad=null;assert.equal((await h.C.installRuntimeSnapshot(other)).pass,true);};
  await assert.rejects(h.C.prepareRuntimePublication(candidateFor(h)),error=>error.code==='CATALOGUE_PUBLICATION_STALE');
  assert.equal(h.C.status().sourceCommit,other.sourceCommit);assert.equal(h.C.lookup(10),null);assert.equal(h.model.writes,1);
 });
 await test('A view changed during the validation digest cannot produce a current preparation',async()=>{
  const h=await harness(),other=payloadOf(h.rows,'c'.repeat(40));
  let first=true,enter,release;
  const entered=new Promise(resolve=>{enter=resolve;}),gate=new Promise(resolve=>{release=resolve;});
  h.W.crypto={subtle:{async digest(algorithm,bytes){if(first){first=false;enter();await gate;}return webcrypto.subtle.digest(algorithm,bytes);}}};
  const preparing=h.C.prepareRuntimePublication(candidateFor(h));await entered;
  assert.equal((await h.C.installRuntimeSnapshot(other)).pass,true);release();
  await assert.rejects(preparing,error=>error.code==='CATALOGUE_PUBLICATION_STALE');
  assert.equal(h.C.status().sourceCommit,other.sourceCommit);assert.equal(h.C.lookup(10),null);assert.equal(h.model.writes,1);
 });
 await test('A stale tab cannot prepare over a newer persisted catalogue',async()=>{
  const h=await harness(),other=candidateFor(h);h.model.record={revision:5,current:other,previous:null,meta:{writer:'another tab'},issues:[]};
  const before=copy(h.model.record);
  await assert.rejects(h.C.prepareRuntimePublication(candidateFor(h)),error=>error.code==='STALE_PERSISTED_CATALOGUE_RELOAD_REQUIRED');
  assert.equal(h.C.lookup(10),null);assert.deepEqual(h.model.record,before);assert.equal(h.model.writes,0);
 });
 await test('Invalid candidates fail before publication or storage writes',async()=>{
  const h=await harness(),bad=candidateFor(h),before=h.W.CARD_CATALOG;bad.rows[0][8]=9999;
  await assert.rejects(h.C.prepareRuntimePublication(bad),error=>error.code==='INVALID_RUNTIME_CATALOGUE');
  assert.equal(h.W.CARD_CATALOG,before);assert.equal(h.model.record.current,null);assert.equal(h.model.writes,0);
 });
 await test('Discarded, copied and cross-catalogue handles never activate',async()=>{
  const h=await harness(),other=await harness(),token=await h.C.prepareRuntimePublication(candidateFor(h));
  assert.throws(()=>h.C.activateRuntimePublication(copy(token)),error=>error.code==='CATALOGUE_PUBLICATION_NOT_PREPARED');
  assert.throws(()=>other.C.activateRuntimePublication(token),error=>error.code==='CATALOGUE_PUBLICATION_NOT_PREPARED');
  h.C.discardRuntimePublication(token);h.C.discardRuntimePublication(token);h.C.discardRuntimePublication(null);
  assert.throws(()=>h.C.assertRuntimePublication(token),error=>error.code==='CATALOGUE_PUBLICATION_NOT_PREPARED');
  assert.equal(h.C.lookup(10),null);assert.equal(h.model.writes,0);
 });
 await test('Reentrant activation is rejected while the first publication succeeds',async()=>{
  const h=await harness(),token=await h.C.prepareRuntimePublication(candidateFor(h));let rejected=false;
  h.W.dispatchEvent=event=>{h.events.push(event);if(event.detail.reason==='NATIVE_RULES_COORDINATED'){
   assert.throws(()=>h.C.activateRuntimePublication(token),error=>error.code==='CATALOGUE_PUBLICATION_NOT_PREPARED');rejected=true;
  }};
  h.C.activateRuntimePublication(token);assert.equal(rejected,true);assert.equal(h.C.lookup(10).id,10);assert.equal(h.model.writes,0);
 });
 await test('A transient publication failure restores the prior staged view and consumes the handle',async()=>{
  const h=await harness(),token=await h.C.prepareRuntimePublication(candidateFor(h)),before=h.C.rawRows();
  let current=h.W.YGO_CATALOG_MANIFEST,armed=true;
  Object.defineProperty(h.W,'YGO_CATALOG_MANIFEST',{configurable:true,get:()=>current,set:value=>{
   if(armed){armed=false;throw Error('Injected view publication failure');}current=value;
  }});
  assert.throws(()=>h.C.activateRuntimePublication(token),/Injected view publication failure/);
  assert.deepEqual(h.C.rawRows(),before);assert.equal(h.C.lookup(10),null);assert.equal(h.C.runtimeNativeBinding(),null);
  assert.equal(h.C.status().cardsSha256,h.manifest.cardsSha256);assert.equal(h.model.writes,0);
  assert.equal(h.events.at(-1).detail.reason,'NATIVE_PUBLICATION_RECOVERED');
  assert.throws(()=>h.C.assertRuntimePublication(token),error=>error.code==='CATALOGUE_PUBLICATION_NOT_PREPARED');
 });
 console.log(JSON.stringify({pass:true,checks,storageMode:'EXPLICIT_MODEL',nativeEngineExecuted:false}));
})().catch(error=>{console.error(error);process.exitCode=1;});

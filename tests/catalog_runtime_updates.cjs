/* Fault-injection tests for the durable update protocol and actual catalogue
 * module. The IndexedDB double implements serialized, atomic transactions;
 * it does not replace browser IndexedDB coverage of the shipped HTML. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8'),copy=structuredClone;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const files=['cards.cdb','cards-rush.cdb','cards-skills.cdb','cards-unofficial.cdb','cards-skills-unofficial.cdb'];
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function fakeIndexedDB(){
 const databases=new Map(),control={failNextWrite:false,failAtPut:0};
 class Database{
  constructor(){this.stores=new Map();this.tail=Promise.resolve();this.objectStoreNames={contains:name=>this.stores.has(name)};}
  createObjectStore(name){this.stores.set(name,new Map());return{};}
  close(){}
  transaction(name,mode){
   const db=this,queue=[];let aborted=false,finished=false,release,working,puts=0;
   const tx={error:null,abort(){if(aborted||finished)return;aborted=true;tx.error=Error('Injected transaction abort');setImmediate(()=>{tx.onabort?.();finish();});},objectStore(store){
    if(store!==name)throw Error('Unknown object store');
    return{get(key){const request={};queue.push(()=>{request.result=copy(working.get(key));request.onsuccess?.();});return request;},put(value){
     if(mode!=='readwrite')throw Error('Read-only transaction');const request={};
     queue.push(()=>{puts++;if(control.failNextWrite||(control.failAtPut&&puts===control.failAtPut)){control.failNextWrite=false;control.failAtPut=0;tx.error=Error('Injected quota failure');request.error=tx.error;request.onerror?.();aborted=true;tx.onerror?.();tx.onabort?.();finish();return;}working.set(value.channel,copy(value));request.onsuccess?.();});return request;
    }};
   }};
   const finish=()=>{if(finished)return;finished=true;release?.();};
   const step=()=>{if(aborted||finished)return;const operation=queue.shift();if(operation){try{operation();}catch(error){tx.error=error;aborted=true;tx.onerror?.();tx.onabort?.();finish();return;}setImmediate(step);}else{if(mode==='readwrite')db.stores.set(name,working);tx.oncomplete?.();finish();}};
   const prior=db.tail;db.tail=new Promise(resolve=>release=resolve);prior.then(()=>{working=new Map([...db.stores.get(name)].map(([key,value])=>[key,copy(value)]));setImmediate(step);});return tx;
  }
 }
 return{control,databases,open(name){const request={};setImmediate(()=>{let db=databases.get(name);if(!db){db=new Database();databases.set(name,db);request.result=db;request.onupgradeneeded?.();}request.result=db;request.onsuccess?.();});return request;},records(){return databases.get('YGO_RUNTIME_UPDATES_V1')?.stores.get('channels');}};
}
function baseRows(){return[
 [1,'First Normal','Original normal text',17,16,1,'cards.cdb',1,1000,1000,4,'0',3,0,0],
 [2,'Reviewed Effect','Original reviewed text',33,32,1,'cards.cdb',2,2000,1000,4,'0',3,0,0],
 [3,'Unresolved Legacy','No exact technical identity',1,0,1,'legacy.cdb',null,null,null,null,null,null,null,null],
 [4,'First Alternate','Original normal text',17,16,1,'cards.cdb',1,1000,1000,4,'0',3,1,0]
 ];}
function derive(rows,old={},commit='a'.repeat(40)){
 const aliases={},sourceFamilies={};for(const row of rows){if(row[13]>0)aliases[row[0]]=row[13];sourceFamilies[row[6]]=(sourceFamilies[row[6]]||0)+1;}
 const unmatchedLegacyRows=rows.filter(row=>!files.includes(row[6])).map(row=>({id:row[0],name:row[1],source:row[6],reason:'PASSCODE_NOT_IN_PINNED_BABELCDB_SNAPSHOT'}));
 const unknownMonsterIds=rows.filter(row=>(Number(row[3])&1)&&!(Number.isFinite(row[8])&&Number.isFinite(row[9]))).map(row=>row[0]);
 return{...copy(old),schemaVersion:2,cardCount:rows.length,sourceCommit:commit,sourceVersion:commit,retrievalMode:'IMMUTABLE_COMMIT',hashEncoding:'JSON.stringify/UTF-8',cardsSha256:hash(rows),
  sources:files.map(file=>({file,commit,url:'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/'+commit+'/'+file,sha256:'f'.repeat(64),bytes:1024,records:1})),
  aliases,sourceFamilies,unmatchedLegacyRows,matchedSourceCount:rows.length-unmatchedLegacyRows.length,unknownSourceCount:unmatchedLegacyRows.length,unknownMonsterIds,unknownMonsterCount:unknownMonsterIds.length,canonicalNames:copy(old.canonicalNames||{}),restrictedNamesNotInRetainedCatalogue:[]};
}
function payloadFor(rows,old={},commit='b'.repeat(40)){
 return{schema:'ygo-runtime-catalogue/v1',hashEncoding:'JSON.stringify/UTF-8',sourceCommit:commit,sourceVersion:commit,retrievalMode:'IMMUTABLE_COMMIT',verification:{rounds:1},checkedAt:'2026-11-22T12:00:00.000Z',rows:copy(rows),manifest:derive(rows,old,commit)};
}
async function harness(options={}){
 const rows=copy(options.rows||baseRows()),manifest=copy(options.manifest||derive(rows));
 const indexedDB=options.indexedDB||fakeIndexedDB(),events=[];
 const W={YGO_CATALOG_MANIFEST:manifest,YGO_BUILD_MANIFEST:{buildId:'html-build-unchanged',catalogSha256:manifest.cardsSha256,catalogCardCount:rows.length},
  CARD_CATALOG:rows.map(row=>({id:row[0],name:row[1],desc:row[2],source:row[6]})),getEmbeddedDB:async()=>copy(rows),crypto:webcrypto,
  indexedDB:options.unavailable?undefined:indexedDB,dispatchEvent:event=>{events.push(event);options.onEvent?.(event,W);},__YGO_ENGINE_READY:Promise.resolve(),
  decodeCDBType:bits=>(bits&1)?'Effect Monster':(bits&2)?'Spell Card':'Trap Card'};
 const ctx=vm.createContext({window:W,structuredClone,TextEncoder,Uint8Array,console,Date,Promise,setTimeout,clearTimeout,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}});
 if(options.store!==false)vm.runInContext(read('src/app/update-store.js'),ctx,{filename:'update-store.js'});
 vm.runInContext(read('src/app/catalog.js'),ctx,{filename:'catalog.js'});await W.YGODataCatalog.ready;
 return{W,ctx,indexedDB,events,rows,manifest,C:W.YGODataCatalog,S:W.YGOUpdateStore};
}

async function run(){let passed=0;const test=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
 await test('Store reports unavailable IndexedDB and never claims memory durability',async()=>{
  const h=await harness({unavailable:true});assert.equal(h.S.status().durable,false);await assert.rejects(h.S.commit('settings',{enabled:true}),/STORAGE_UNAVAILABLE/);
  const candidate=payloadFor(h.rows,h.manifest);const result=await h.C.installRuntimeSnapshot(candidate);assert.equal(result.pass,false);assert.equal(h.C.runtimeSnapshot(),null);assert.equal(h.C.status().loaded,true);
 });
 await test('Unknown storage channels are rejected, including malformed format suffixes',async()=>{
  const h=await harness();await assert.rejects(h.S.load('arbitrary'),/INVALID_UPDATE_CHANNEL/);await assert.rejects(h.S.load('formats:tcg:extra'),/INVALID_UPDATE_CHANNEL/);
  assert.equal((await h.S.commit('formats:tcgTraditional',{date:'fixed'})).durable,true);
 });
 await test('Concurrent store instances preserve serial revisions, last good data and metadata',async()=>{
  const db=fakeIndexedDB(),a=await harness({indexedDB:db}),b=await harness({indexedDB:db});
  await Promise.all([a.S.commit('settings',{value:1},{a:1}),b.S.commit('settings',{value:2},{b:2})]);
  const stored=await a.S.load('settings');assert.equal(stored.revision,2);assert.deepEqual([stored.current.value,stored.previous.value].sort(),[1,2]);assert.equal(stored.meta.a,1);assert.equal(stored.meta.b,2);
  await assert.rejects(a.S.commit('settings',{value:3},{},{expectedRevision:0}),/STALE_CONTEXT/);assert.equal((await a.S.load('settings')).revision,2);
 });
 await test('Commit promise waits for durable transaction completion and failed writes preserve both slots',async()=>{
  const h=await harness();await h.S.commit('settings',{old:true});const previous=await h.S.load('settings');h.indexedDB.control.failNextWrite=true;
  await assert.rejects(h.S.commit('settings',{new:true}),/TRANSACTION/);assert.deepEqual(await h.S.load('settings'),previous);
  const result=await h.S.commit('settings',{new:true});assert.equal(result.durable,true);assert.equal(h.indexedDB.records().get('settings').current.payload.new,true);
 });
 await test('Atomic backup transaction aborts all channels if its second write fails',async()=>{
  const h=await harness();await h.S.commitBatch([{channel:'settings',payload:{v:1}},{channel:'formats:tcg',payload:{v:1}}]);
  const settings=await h.S.load('settings'),formats=await h.S.load('formats:tcg');h.indexedDB.control.failAtPut=2;
  await assert.rejects(h.S.commitBatch([{channel:'settings',payload:{v:2}},{channel:'formats:tcg',payload:{v:2}}]),/TRANSACTION/);
  assert.deepEqual(await h.S.load('settings'),settings);assert.deepEqual(await h.S.load('formats:tcg'),formats);
  await assert.rejects(h.S.commitBatch([{channel:'settings',payload:1},{channel:'settings',payload:2}]),/DUPLICATE_UPDATE_CHANNEL/);
 });
 await test('Batch caller revisions require the exact channel map and nonnegative safe integers before any write',async()=>{
  const h=await harness(),entries=[{channel:'settings',payload:{value:'new'}},{channel:'formats:tcg',payload:{value:'new'}}];
  const maps=[null,[],new Date(),{}, {'settings':0}, {'settings':0,'formats:tcg':0,'formats:ocg':0},
   {'settings':-1,'formats:tcg':0}, {'settings':0.5,'formats:tcg':0}, {'settings':'0','formats:tcg':0},
   {'settings':NaN,'formats:tcg':0}, {'settings':Infinity,'formats:tcg':0},
   {'settings':Number.MAX_SAFE_INTEGER+1,'formats:tcg':0},undefined];
  for(const expectedRevisions of maps)await assert.rejects(h.S.commitBatch(entries,{expectedRevisions}),error=>error.code==='INVALID_UPDATE_EXPECTED_REVISIONS');
  const getter={'formats:tcg':0};Object.defineProperty(getter,'settings',{enumerable:true,get(){throw Error('Revision getter must not execute');}});
  await assert.rejects(h.S.commitBatch(entries,{expectedRevisions:getter}),error=>error.code==='INVALID_UPDATE_EXPECTED_REVISIONS');
  await assert.rejects(h.S.commitBatch(entries,Object.create({expectedRevisions:{settings:0,'formats:tcg':0}})),error=>error.code==='INVALID_UPDATE_EXPECTED_REVISIONS');
  assert.equal(h.indexedDB.records().size,0);
 });
 await test('Fresh batch expectations commit both channels and return their actual written revisions',async()=>{
  const h=await harness(),entries=value=>[{channel:'settings',payload:{value},metadata:{['attempt'+value]:true}},{channel:'formats:tcg',payload:{value},metadata:{['attempt'+value]:true}}];
  const first=await h.S.commitBatch(entries(1),{expectedRevisions:{settings:0,'formats:tcg':0}});
  assert.deepEqual(Object.fromEntries(first.channels.map(row=>[row.channel,row.revision])),{settings:1,'formats:tcg':1});
  const expectedRevisions=Object.fromEntries(first.channels.map(row=>[row.channel,row.revision]));
  const second=await h.S.commitBatch(entries(2),{expectedRevisions});assert.equal(second.pass,true);assert.equal(second.durable,true);
  assert.deepEqual(Object.fromEntries(second.channels.map(row=>[row.channel,row.revision])),{settings:2,'formats:tcg':2});
  for(const row of second.channels){assert.equal(row.current.value,2);assert.equal(row.previous.value,1);assert.equal(row.meta.attempt1,true);assert.equal(row.meta.attempt2,true);assert.equal((await h.S.load(row.channel)).revision,row.revision);}
 });
 await test('One stale channel aborts the entire batch without changing current, previous, metadata or revision',async()=>{
  const h=await harness(),entries=value=>[{channel:'formats:tcg',payload:{value},metadata:{value}},{channel:'settings',payload:{value},metadata:{value}}];
  await h.S.commitBatch(entries(1));await h.S.commitBatch(entries(2));
  const before=copy([...h.indexedDB.records()]);
  await assert.rejects(h.S.commitBatch(entries(3),{expectedRevisions:{'formats:tcg':2,settings:1}}),error=>error.code==='UPDATE_STORAGE_STALE_CONTEXT');
  assert.deepEqual(copy([...h.indexedDB.records()]),before);
 });
 await test('A competing commit after history preparation is rejected against the original copied caller map',async()=>{
  const db=fakeIndexedDB(),a=await harness({indexedDB:db}),b=await harness({indexedDB:db});
  await a.S.commitBatch([{channel:'settings',payload:{writer:'base-settings'}},{channel:'formats:tcg',payload:{writer:'base-format'}}]);
  const expectedRevisions={settings:1,'formats:tcg':1};let raced=false,before;
  a.W.crypto={subtle:{digest:async(algorithm,bytes)=>{
   if(!raced&&Buffer.from(bytes).toString('utf8')==='{"writer":"base-settings"}'){
    // This digest is unpack() verifying an already completed readonly read.
    // The second instance writes before A opens its atomic readwrite check.
    raced=true;await b.S.commit('settings',{writer:'B after A prepared history'},{writer:'B'});
    expectedRevisions.settings=2;before=copy([...db.records()]);
   }
   return webcrypto.subtle.digest(algorithm,bytes);
  }}};
  await assert.rejects(a.S.commitBatch([{channel:'settings',payload:{writer:'A'}},{channel:'formats:tcg',payload:{writer:'A'}}],{expectedRevisions}),error=>error.code==='UPDATE_STORAGE_STALE_CONTEXT');
  assert.equal(raced,true);assert.equal(expectedRevisions.settings,2);assert.deepEqual(copy([...db.records()]),before);
 });
 await test('Stale compensation cannot overwrite another tab or partially roll back the unaffected channel',async()=>{
  const db=fakeIndexedDB(),a=await harness({indexedDB:db}),b=await harness({indexedDB:db});
  const channels=['catalogue','settings'];await a.S.commitBatch(channels.map(channel=>({channel,payload:{writer:'original'},metadata:{original:true}})));
  const prior=await Promise.all(channels.map(async channel=>({channel,...await a.S.load(channel)})));
  const imported=await a.S.commitBatch(channels.map(channel=>({channel,payload:{writer:'A backup'},metadata:{imported:true}})),{expectedRevisions:Object.fromEntries(prior.map(row=>[row.channel,row.revision]))});
  await b.S.commit('settings',{writer:'B new settings'},{newer:true});const before=copy([...db.records()]);
  const compensation=prior.map(row=>({channel:row.channel,payload:row.current,metadata:row.meta}));
  await assert.rejects(a.S.commitBatch(compensation,{expectedRevisions:Object.fromEntries(imported.channels.map(row=>[row.channel,row.revision]))}),error=>error.code==='UPDATE_STORAGE_STALE_CONTEXT');
  assert.deepEqual(copy([...db.records()]),before);assert.equal((await a.S.load('settings')).current.writer,'B new settings');assert.equal((await a.S.load('catalogue')).current.writer,'A backup');
 });
 await test('Batches without caller expectations retain serial retry and last good history across instances',async()=>{
  const db=fakeIndexedDB(),a=await harness({indexedDB:db}),b=await harness({indexedDB:db});
  const entries=writer=>[{channel:'settings',payload:{writer},metadata:{[writer]:true}},{channel:'formats:tcg',payload:{writer},metadata:{[writer]:true}}];
  const results=await Promise.all([a.S.commitBatch(entries('A')),b.S.commitBatch(entries('B'))]);assert(results.every(result=>result.pass&&result.durable));
  for(const channel of ['settings','formats:tcg']){const stored=await a.S.load(channel);assert.equal(stored.revision,2);assert.deepEqual([stored.current.writer,stored.previous.writer].sort(),['A','B']);assert.equal(stored.meta.A,true);assert.equal(stored.meta.B,true);}
 });
 await test('Base snapshot hash retains original byte semantics and exposed rows cannot mutate live state',async()=>{
  const rows=JSON.parse(read('src/data/cards.json')),manifest=JSON.parse(read('src/data/catalog-manifest.json')),h=await harness({rows,manifest,store:false});
  assert.equal(h.C.baseSnapshot().manifest.cardsSha256,manifest.cardsSha256);assert.notEqual(hash(rows),manifest.cardsSha256);
  const snapshot=h.C.baseSnapshot();snapshot.rows[0][2]='mutated';assert.notEqual(h.C.rawRows()[0][2],'mutated');assert.equal(h.C.status().cardCount,rows.length);
 });
 await test('New cards, aliases, metadata and indexes appear only after durable catalogue promotion',async()=>{
  const db=fakeIndexedDB();let durableAtEvent=false;const h=await harness({indexedDB:db,onEvent(event,W){if(event.detail.reason==='RUNTIME_INSTALLED')durableAtEvent=db.records().get('catalogue')?.current?.payload?.manifest?.cardsSha256===W.YGO_CATALOG_MANIFEST.cardsSha256;}});
  const deckCard={id:2,qty:'2',ownerPlayer:1,custom:{retain:true}},deck={main:[deckCard],extra:[],side:[]};h.W.deckState=deck;
  const rows=copy(h.rows);rows.find(row=>row[0]===2)[8]=2400;rows.push([10,'New Primary','New text',17,16,2,'cards.cdb',1,0,0,1,'0',3,1,0]);
  const candidate=payloadFor(rows,h.manifest),result=await h.C.installRuntimeSnapshot(candidate);assert.equal(result.pass,true,JSON.stringify(result));
  assert.equal(durableAtEvent,true);assert.equal((await h.S.load('catalogue')).current.manifest.cardsSha256,h.C.status().cardsSha256);
  assert.equal(h.C.lookup(10).name,'New Primary');assert.equal(h.C.resolveName('New Primary').pass,true);assert.equal(h.C.canonicalIdentity(10).canonicalId,1);assert.equal(h.C.rulesCard(10).atk,0);
  assert.equal(h.C.rulesCard(3).statsKnown,false);assert.equal(h.C.rulesCard(3).atk,null);assert.equal(h.C.rawRows().length,5);
  assert.equal(h.C.profileCompatible(1),true);assert.equal(h.C.profileCompatible(2),false);assert.equal(h.C.profileCompatible(10),false);
  assert.equal(h.W.deckState,deck);assert.equal(h.W.deckState.main[0],deckCard);assert.equal(deckCard.qty,'2');assert.equal(deckCard.ownerPlayer,1);assert.equal(deckCard.atk,2400);
  assert.equal(h.W.YGO_BUILD_MANIFEST.buildId,'html-build-unchanged');assert.equal(h.W.YGO_BUILD_MANIFEST.catalogSha256,h.manifest.cardsSha256);assert.equal(h.W.YGO_CATALOG_MANIFEST.cardsSha256,candidate.manifest.cardsSha256);
 });
 await test('Hash tampering, identity removal, unresolved stats substitution and alias cycles never install',async()=>{
  const h=await harness();const attacks=[];
  let p=payloadFor(h.rows,h.manifest);p.rows[0][8]=9999;attacks.push(p);
  p=payloadFor(h.rows.slice(1),h.manifest);attacks.push(p);
  const rename=copy(h.rows);rename[0][1]='Different identity name';attacks.push(payloadFor(rename,h.manifest));
  const fakeStats=copy(h.rows);fakeStats[2][8]=3000;attacks.push(payloadFor(fakeStats,h.manifest));
  const aliases=copy(h.rows);aliases[0][13]=4;attacks.push(payloadFor(aliases,h.manifest));
  const unofficial=copy(h.rows);unofficial.push([10,'Unreviewed addition','text',17,16,1,'cards-rush.cdb',1,100,100,1,'0',512,0,0]);attacks.push(payloadFor(unofficial,h.manifest));
  for(const attack of attacks){assert.equal((await h.C.installRuntimeSnapshot(attack)).pass,false);assert.equal(h.C.runtimeSnapshot(),null);}
  assert.equal((await h.S.load('catalogue')).current,null);
 });
 await test('Failed catalogue transaction leaves live arrays, deck metadata and persisted data untouched',async()=>{
  const h=await harness();const rows=copy(h.rows);rows[1][8]=2500;const before=h.W.CARD_CATALOG,raw=h.C.rawRows(),saved=await h.S.load('catalogue');h.indexedDB.control.failNextWrite=true;
  const result=await h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest));assert.equal(result.pass,false);assert.equal(h.W.CARD_CATALOG,before);assert.deepEqual(h.C.rawRows(),raw);assert.deepEqual(await h.S.load('catalogue'),saved);
 });
 await test('A fresh page restores durable runtime data before catalogue ready resolves',async()=>{
  const db=fakeIndexedDB(),first=await harness({indexedDB:db}),rows=copy(first.rows);rows[1][2]='Updated printed effect';
  const payload=payloadFor(rows,first.manifest);assert.equal((await first.C.installRuntimeSnapshot(payload)).pass,true);
  const next=await harness({indexedDB:db});assert.equal(next.C.status().restore.status,'RUNTIME_RESTORED');assert.equal(next.C.rulesCard(2).desc,'Updated printed effect');assert.equal(next.C.profileCompatible(2),false);
  assert.equal(next.C.runtimeSnapshot().manifest.cardsSha256,payload.manifest.cardsSha256);
 });
 await test('Corrupt current envelopes recover last good data, while two damaged versions select embedded base',async()=>{
  const db=fakeIndexedDB(),h=await harness({indexedDB:db}),rows=copy(h.rows);rows[1][8]=2100;await h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest));
  rows[1][8]=2200;await h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest,'c'.repeat(40)));
  db.records().get('catalogue').current.payload.rows[1][8]=9999;
  const recovered=await harness({indexedDB:db});assert.equal(recovered.C.rulesCard(2).atk,2100);assert.equal(recovered.C.status().restore.status,'LAST_GOOD_RUNTIME_RESTORED');assert.equal(recovered.C.status().restore.issues[0].slot,'current');
  db.records().get('catalogue').previous.payload.rows[1][8]=8888;
  const base=await harness({indexedDB:db});assert.equal(base.C.runtimeSnapshot(),null);assert.equal(base.C.rulesCard(2).atk,2000);assert.equal(base.C.status().restore.status,'INVALID_RUNTIME_USING_EMBEDDED_BASE');
 });
 await test('Valid store envelope with invalid catalogue hash is rejected during startup restoration',async()=>{
  const db=fakeIndexedDB(),h=await harness({indexedDB:db}),payload=payloadFor(h.rows,h.manifest);payload.rows[0][8]=7777;
  await h.S.commit('catalogue',payload);const restored=await harness({indexedDB:db});assert.equal(restored.C.runtimeSnapshot(),null);assert.equal(restored.C.rulesCard(1).atk,1000);assert(restored.C.status().restore.issues.length);
 });
 await test('A runtime-added identity later absent upstream survives reopen as unresolved without gaining a profile',async()=>{
  const db=fakeIndexedDB(),h=await harness({indexedDB:db}),rows=copy(h.rows);rows.push([10,'Later absent primary','Last known technical text',17,16,2,'cards.cdb',1,500,500,1,'0',3,0,0]);
  const first=payloadFor(rows,h.manifest);first.manifest.addedPrimarySourceMatches=[{id:10,name:'Later absent primary',source:'cards.cdb',firstSourceCommit:first.sourceCommit}];
  assert.equal((await h.C.installRuntimeSnapshot(first)).pass,true);
  const second=payloadFor(rows,first.manifest,'c'.repeat(40));second.manifest.unmatchedLegacyRows.push({id:10,name:rows.at(-1)[1],source:'cards.cdb',reason:'PASSCODE_NOT_IN_PINNED_BABELCDB_SNAPSHOT'});second.manifest.unknownSourceCount++;second.manifest.matchedSourceCount--;
  assert.equal((await h.C.installRuntimeSnapshot(second)).pass,true);
  const next=await harness({indexedDB:db});assert.equal(next.C.status().sourceCommit,second.sourceCommit);assert.equal(next.C.lookup(10).technicalSourceMatched,false);assert.equal(next.C.profileCompatible(10),false);assert.equal(next.C.poolEvidence(10).eligible,null);
 });
 await test('First runtime rollback returns to base, persists across reopen and can select the prior runtime again',async()=>{
  const db=fakeIndexedDB(),h=await harness({indexedDB:db}),rows=copy(h.rows);rows[1][8]=2300;await h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest));
  assert.equal((await h.C.rollbackRuntimeSnapshot()).pass,true);assert.equal(h.C.runtimeSnapshot(),null);assert.equal(h.C.rulesCard(2).atk,2000);
  const next=await harness({indexedDB:db});assert.equal(next.C.runtimeSnapshot(),null);assert.equal((await next.C.rollbackRuntimeSnapshot()).pass,true);assert.equal(next.C.rulesCard(2).atk,2300);
 });
 await test('Concurrent catalogue installs serialize validation and preserve the immediately previous version',async()=>{
  const h=await harness(),rows=copy(h.rows),other=copy(h.rows);rows[1][8]=2400;other[1][8]=2500;
  const results=await Promise.all([h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest)),h.C.installRuntimeSnapshot(payloadFor(other,h.manifest,'c'.repeat(40)))]);assert(results.every(result=>result.pass));
  assert.equal(h.C.rulesCard(2).atk,2500);assert.equal((await h.C.rollbackRuntimeSnapshot()).pass,true);assert.equal(h.C.rulesCard(2).atk,2400);
 });
 await test('A stale second tab cannot overwrite newly added physical identities',async()=>{
  const db=fakeIndexedDB(),first=await harness({indexedDB:db}),second=await harness({indexedDB:db}),rows=copy(first.rows);rows.push([10,'New retained ID','text',17,16,2,'cards.cdb',1,500,500,1,'0',3,0,0]);
  assert.equal((await first.C.installRuntimeSnapshot(payloadFor(rows,first.manifest))).pass,true);
  const result=await second.C.installRuntimeSnapshot(payloadFor(second.rows,second.manifest,'c'.repeat(40)));assert.equal(result.pass,false);assert.equal(result.status,'STALE_PERSISTED_CATALOGUE_RELOAD_REQUIRED');assert.equal((await second.S.load('catalogue')).current.rows.length,5);
  assert.equal((await second.C.restoreRuntimeSnapshot()).pass,true);assert.equal(second.C.lookup(10).id,10);
 });
 await test('Content-versioned raw fallback requires all double-read receipts and never claims a Git commit',async()=>{
  const h=await harness(),p=payloadFor(h.rows,h.manifest);p.sourceCommit=null;p.manifest.sourceCommit=null;p.retrievalMode=p.manifest.retrievalMode='RAW_BRANCH_DOUBLE_READ';
  p.manifest.sources=p.manifest.sources.map(source=>({...source,commit:null,url:'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/master/'+source.file}));
  const hashes=p.manifest.sources.map(source=>[source.file,source.sha256]).sort(([a],[b])=>a.localeCompare(b));p.sourceVersion=p.manifest.sourceVersion='sha256:'+hash(hashes);
  assert.equal((await h.C.validateRuntimeSnapshot(p)).pass,false);p.verification={rounds:2,firstHashes:hashes,secondHashes:copy(hashes)};
  assert.equal((await h.C.installRuntimeSnapshot(p)).pass,true);assert.equal(h.C.status().sourceCommit,null);assert.equal(h.C.status().sourceVersion,p.sourceVersion);assert.equal(h.C.rulesCard(1).metadataEvidenceStatus,'CONTENT_VERSIONED_TECHNICAL_SOURCE_ONLY');
 });
 await test('Atomic null-current base import selects the embedded base rather than resurrecting old history',async()=>{
  const h=await harness(),rows=copy(h.rows);rows[1][8]=2700;await h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest));
  await h.S.commitBatch([{channel:'catalogue',payload:null},{channel:'settings',payload:{auto:false}}]);
  assert.equal((await h.C.restoreRuntimeSnapshot()).pass,true);assert.equal(h.C.runtimeSnapshot(),null);assert.equal(h.C.rulesCard(2).atk,2000);
 });
 await test('A pre-aborted catalogue install leaves both durable slots and active data untouched',async()=>{
  const h=await harness(),controller=new AbortController(),rows=copy(h.rows);rows[1][8]=2800;
  const saved=await h.S.load('catalogue'),before=h.W.CARD_CATALOG;controller.abort();
  const result=await h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest),{signal:controller.signal});
  assert.equal(result.pass,false);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(result.previousPreserved,true);assert.equal(h.W.CARD_CATALOG,before);assert.deepEqual(await h.S.load('catalogue'),saved);
 });
 await test('Cancellation during catalogue validation digest prevents a later durable commit',async()=>{
  const h=await harness(),controller=new AbortController(),rows=copy(h.rows);rows[1][8]=2800;
  const saved=await h.S.load('catalogue'),before=h.W.CARD_CATALOG;let release,entered;
  const gate=new Promise(resolve=>release=resolve),started=new Promise(resolve=>entered=resolve);let first=true;
  h.W.crypto={subtle:{digest:async(...args)=>{if(first){first=false;entered();await gate;}return webcrypto.subtle.digest(...args);}}};
  const job=h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest),{signal:controller.signal});await started;controller.abort();release();const result=await job;
  assert.equal(result.pass,false);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(result.previousPreserved,true);assert.equal(h.W.CARD_CATALOG,before);assert.deepEqual(await h.S.load('catalogue'),saved);
 });
 await test('Cancellation after catalogue durable context read prevents its commit without changing history',async()=>{
  const h=await harness(),controller=new AbortController(),rows=copy(h.rows);rows[1][8]=2800;
  const saved=await h.S.load('catalogue'),before=h.W.CARD_CATALOG;let release,entered;
  const gate=new Promise(resolve=>release=resolve),started=new Promise(resolve=>entered=resolve);
  h.W.YGOUpdateStore={...h.S,async load(...args){const result=await h.S.load(...args);entered();await gate;return result;}};
  const job=h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest),{signal:controller.signal});await started;controller.abort();release();const result=await job;
  assert.equal(result.pass,false);assert.equal(result.status,'UPDATE_CANCELLED');assert.equal(result.previousPreserved,true);assert.equal(h.W.CARD_CATALOG,before);assert.deepEqual(await h.S.load('catalogue'),saved);
 });
 await test('Cancellation after an invoked durable catalogue commit completes publication without an invented rollback',async()=>{
  const h=await harness(),controller=new AbortController(),rows=copy(h.rows);rows[1][8]=2800;let release,entered,rollbacks=0;
  const gate=new Promise(resolve=>release=resolve),started=new Promise(resolve=>entered=resolve);
  h.W.YGOUpdateStore={...h.S,async commit(...args){const result=await h.S.commit(...args);entered();await gate;return result;},async rollback(...args){rollbacks++;return h.S.rollback(...args);}};
  const job=h.C.installRuntimeSnapshot(payloadFor(rows,h.manifest),{signal:controller.signal});await started;
  assert.equal((await h.S.load('catalogue')).current.rows[1][8],2800);assert.equal(h.C.rulesCard(2).atk,2000);controller.abort();release();const result=await job;
  assert.equal(result.pass,true);assert.equal(result.cancellationRequestedAfterCommit,true);assert.equal(result.previousPreserved,undefined);assert.equal(h.C.rulesCard(2).atk,2800);assert.equal((await h.S.load('catalogue')).current.rows[1][8],2800);assert.equal(rollbacks,0);
 });
 console.log(JSON.stringify({pass:true,groups:passed,scope:'Durable protocol fault injection and actual catalogue module; fixture source hashes are synthetic receipts.'}));
}
module.exports={harness,fakeIndexedDB,payloadFor,derive,hash};
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1;});

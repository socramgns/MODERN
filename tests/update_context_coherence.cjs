'use strict';
/* Synthetic runtime candidates exercise real catalogue publication and consumer
 * modules. Their changed card values are test fixtures, never external evidence. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {webcrypto,createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(ROOT,name),'utf8'),json=name=>JSON.parse(read(name));
const clone=structuredClone,plain=value=>JSON.parse(JSON.stringify(value)),sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ZONES=['main','extra','side','skills'],tests=[];
async function test(name,fn){try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}}
class Event{constructor(type,init={}){this.type=type;this.detail=init.detail;}}
function memoryStore(){
 const channels=new Map();return{ready:Promise.resolve(),status:()=>({available:true,durable:true,status:'TEST_TRANSACTION_STORE'}),
  async load(channel){return clone(channels.get(channel)||{current:null,previous:null,meta:{},revision:0});},
  async commit(channel,payload,meta={},options={}){const old=await this.load(channel),value={current:clone(payload),previous:old.current??clone(options.initialPrevious??null),meta:{...old.meta,...meta},revision:old.revision+1};channels.set(channel,value);return clone(value);},
  async rollback(channel){const old=await this.load(channel),value={...old,current:old.previous,previous:old.current,revision:old.revision+1};channels.set(channel,value);return clone(value);}};
}
function documentFixture(){
 const elements=new Map(),listeners=new Map();
 const make=(tag='div',text='')=>({tagName:tag.toUpperCase(),textContent:text,value:'',style:{},dataset:{},children:[],classList:{contains:()=>true},setAttribute(){},append(...rows){this.children.push(...rows);},insertAdjacentElement(){},closest(){return null;}});
 const active={...make('button'),dataset:{f:'TCG'}};
 for(const id of ['score','total','miniScore'])elements.set(id,make('span','60 / 100'));
 for(let i=0;i<10;i++){elements.set('sv'+i,make('span','6 / 10'));elements.set('rv'+i,make('span','6 / 10'));elements.set('br'+i,make());}
 for(const id of ['sum','tier','miniTier','tierDesc','miniDesc','mainYdkStatus','starterRate','interactionRate','playableRate','deadRate'])elements.set(id,make());
 for(const id of ['name','arch','date'])elements.set(id,{...make('input'),value:id==='name'?'Runtime context fixture':''});
 return{readyState:'loading',visibilityState:'visible',documentElement:{dataset:{}},head:make('head'),body:make('body'),
  querySelector:selector=>selector==='.fmt.active'?active:null,querySelectorAll:selector=>selector==='.fmt'?[active]:[],getElementById:id=>elements.get(id)||null,createElement:make,
  addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);},
  start(){for(const fn of listeners.get('DOMContentLoaded')||[])fn();},elements};
}
async function harness(){
 const rows=json('src/data/cards.json'),baseManifest=json('src/data/catalog-manifest.json'),listeners=new Map(),events=[],memory=new Map();
 const localStorage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,String(value)),removeItem:key=>memory.delete(key)};
 const W={crypto:webcrypto,YGO_CATALOG_MANIFEST:clone(baseManifest),YGO_BUILD_MANIFEST:{buildId:'context-coherence-test',revision:25,catalogSha256:baseManifest.cardsSha256},
  CARD_CATALOG:rows.map(row=>({id:row[0],name:row[1],desc:row[2],source:row[6]})),getEmbeddedDB:async()=>rows,
  YGOUpdateStore:memoryStore(),__YGO_ENGINE_READY:Promise.resolve(),__YGO_ENGINE_BOOT:{status:'READY'},__YGO_ACTIVE_BAN_KEY:'tcg',
  addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);},
  dispatchEvent(event){events.push(event);for(const fn of [...(listeners.get(event.type)||[])])fn(event);return true;}};
 const context=vm.createContext({window:W,structuredClone,console,Date,Promise,setTimeout,clearTimeout,performance,TextEncoder,URL,crypto:webcrypto,localStorage,CustomEvent:Event});
 const load=name=>vm.runInContext(read('src/app/'+name),context,{filename:name});
 load('catalog.js');await W.YGODataCatalog.ready;load('combo-engine.js');load('formats.js');await W.YGOFormats.ready;
 load('data-quality.js');assert.equal(await W.YGODataQuality.ready,true);load('provenance.js');load('coverage.js');await W.YGOCardCoverage.ready;
 load('deck-identity-review.js');assert.equal(await W.YGODeckIdentityReview.ready,true);
 async function startUI(){
  const document=documentFixture();vm.runInNewContext(read('src/app/ui-state.js'),{window:W,document,structuredClone,console,Date,Promise,localStorage,CustomEvent:Event,
   requestAnimationFrame:fn=>fn(),MutationObserver:class{observe(){}},setTimeout,clearTimeout},{filename:'ui-state.js'});
  document.start();await W.YGOUIState.ready;return document;
 }
 function payload(input){
  const changed=clone(input),manifest=clone(baseManifest),families={},aliases={};
  for(const row of changed){families[row[6]]=(families[row[6]]||0)+1;if(row[13]>0)aliases[row[0]]=row[13];}
  const unknown=changed.filter(row=>(row[3]&1)&&(!Number.isFinite(row[8])||!Number.isFinite(row[9]))).map(row=>row[0]);
  Object.assign(manifest,{hashEncoding:'JSON.stringify/UTF-8',cardsSha256:sha(changed),cardCount:changed.length,sourceFamilies:families,aliases,
   unknownSourceCount:manifest.unmatchedLegacyRows.length,matchedSourceCount:changed.length-manifest.unmatchedLegacyRows.length,unknownMonsterIds:unknown,unknownMonsterCount:unknown.length});
  return{schema:'ygo-runtime-catalogue/v1',hashEncoding:'JSON.stringify/UTF-8',sourceCommit:manifest.sourceCommit,checkedAt:new Date().toISOString(),rows:changed,manifest};
 }
 return{W,rows,baseManifest,memory,events,startUI,payload};
}
async function documentEvidence(W){
 const card=W.YGODataCatalog.rulesCard(89631139),content=card.name+'. ATK '+card.atk+'. DEF '+card.def+'.';
 return{schema:'ygo-provenance-evidence/v1',catalogueHash:W.YGO_CATALOG_MANIFEST.cardsSha256,cardId:card.id,
  authorityUrl:'https://www.db.yugioh-card.com/yugiohdb/card_search.action?cid=4007',document:{content,sha256:await W.YGOProvenance.sha256(content),contentType:'text/plain'},
  reviewedAt:new Date(Date.now()-1000).toISOString(),reviewer:{name:'Runtime fixture reviewer',method:'OFFICIAL_DOCUMENT_FIELD_REVIEW'},
  fields:{name:{value:card.name,witness:card.name},atk:{value:card.atk,witness:'ATK '+card.atk}}};
}
(async()=>{
 const H=await harness(),{W,rows,baseManifest,memory,events}=H,Q=W.YGODataQuality,R=W.YGODeckIdentityReview,P=W.YGOProvenance,C=W.YGOCardCoverage;
 const unresolved=Q.report().unresolvedIdentities[0].id,newId=900000001;
 assert(!W.YGODataCatalog.lookup(newId));
 W.deckState={main:[{...W.YGODataCatalog.rulesCard(89631139),cardId:'89631139',qty:'2',ownership:{owned:1,notes:'preserved'}},{...W.YGODataCatalog.rulesCard(74063034),qty:1}],extra:[],side:[{id:unresolved,qty:1}],skills:[]};
 const state=W.deckState,main=state.main,physical=main[0],ownership=physical.ownership;
 const oldSource=R.captureSource(),oldCopy=R.buildCopy(oldSource,[]),oldRequest=Q.dataEvidenceRequest();
 Q.recordReviewDecision('UNRESOLVED_IDENTITY:'+unresolved,{status:'PRESERVE_UNRESOLVED',reviewer:'Fixture reviewer',note:'Keep the exact unresolved passcode pending source evidence.',reviewedAt:new Date().toISOString()});
 const oldLedger=Q.reviewLedger(),evidence=await documentEvidence(W);assert.equal((await P.import(evidence)).pass,true);
 const savedEvidence=memory.get(P.storageKey),document=await H.startUI(),contextVersion=W.YGOUIState.contextVersion;
 const initialCoverage=C.report({main:[{id:74063034,qty:1},{id:86120751,qty:1}],extra:[],side:[]});
 await test('Reviewed baseline retains98 unresolved identities,3 unknown-stat monsters and32 proposals',()=>{
  assert.deepEqual([Q.report().counts.unresolvedIdentities,Q.report().counts.unknownMonsterStats,Q.report().counts.migrationProposals],[98,3,32]);
  assert.deepEqual(Array.from(Q.report().unknownMonsterStats,x=>x.id).sort((a,b)=>a-b),[100000620,101111010,101111011]);assert.equal(W.YGODataCatalog.historicalStatisticsStatus().currentlyApplied,48);assert.equal(baseManifest.historicalStatistics.patchedFieldCount,144);assert.equal(W.YGODataCatalog.historicalBaselineSnapshot().rows.filter(x=>(x[3]&1)&&[x[8],x[9],x[10]].some(v=>!Number.isFinite(v))).length,51);assert.equal(Q.report().officialIdentityCertified,false);assert.equal(P.status().officialIdentityCertified,false);assert(W.YGOUIState.getEvaluation());
  assert(initialCoverage.entries[0].actions.length>0);assert(initialCoverage.entries[1].actions.some(action=>action.id==='ALEISTER_SEARCH'));
 });
 const changed=clone(rows);changed.find(row=>row[0]===89631139)[8]=3100;changed.find(row=>row[0]===74063034)[2]+='\nSynthetic context regression fixture.';
 const added=clone(changed.find(row=>row[0]===86120751));added[0]=newId;added[1]='Synthetic runtime identity fixture';added[13]=86120751;changed.push(added);
 const candidate=H.payload(changed);
 await test('A validated runtime installation changes the active catalogue while keeping the HTML build fingerprint',async()=>{
  assert.equal((await W.YGODataCatalog.validateRuntimeSnapshot(candidate)).pass,true);
  const result=await W.YGODataCatalog.installRuntimeSnapshot(candidate);assert.equal(result.pass,true,JSON.stringify(result));
  assert.equal(W.YGO_CATALOG_MANIFEST.cardsSha256,candidate.manifest.cardsSha256);assert.equal(W.YGO_BUILD_MANIFEST.catalogSha256,baseManifest.cardsSha256);
  assert.equal(W.YGODataCatalog.rulesCard(89631139).atk,3100);assert.equal(W.YGODataCatalog.canonicalIdentity(newId).canonicalId,86120751);
  assert.equal(Q.report().pass,true);assert.equal(Q.report().counts.catalogueRecords,rows.length+1);
  assert.equal(Q.report().sourceSnapshot.mode,'IMMUTABLE_MINIMUM_COPY_OF_ACTIVE_RUNTIME_ROWS');
 });
 await test('Active deck metadata is refreshed in place without changing passcodes, quantities, ownership or zones',()=>{
  assert.equal(W.deckState,state);assert.equal(W.deckState.main,main);assert.equal(main[0],physical);assert.equal(physical.ownership,ownership);
  assert.equal(physical.id,89631139);assert.equal(physical.cardId,'89631139');assert.equal(physical.qty,'2');assert.equal(physical.atk,3100);
  assert.equal(state.side[0].id,unresolved);assert.equal(state.side[0].qty,1);assert.equal(W.YGOUIState.getEvaluation(),null);
  assert.equal(W.YGOUIState.contextVersion,contextVersion+1);assert.equal(W.YGOUIState.last.catalogSha256,candidate.manifest.cardsSha256);
  assert.equal(document.elements.get('score').textContent,'— / 100');
  assert(events.some(event=>event.type==='ygo-ui-state-updated'&&event.detail.catalogSha256===candidate.manifest.cardsSha256&&event.detail.evaluation===null));
 });
 await test('New rows and changed statistics do not resolve legacy uncertainties or silently migrate review decisions',()=>{
  const report=Q.report();assert.deepEqual([report.counts.unresolvedIdentities,report.counts.unknownMonsterStats,report.counts.migrationProposals],[98,3,32]);
  assert(report.unresolvedIdentities.every(row=>row.source.matchedToPinnedTechnicalSource===false&&row.source.pinned===null&&row.source.officialIdentityCertified===false));
  assert.equal(Q.reviewLedger().counts.decisionsRecorded,0);assert.equal(Q.reviewHistory().length,1);assert.equal(Q.reviewHistory()[0].status,'STALE_CATALOGUE_CONTEXT');
  assert.deepEqual(plain(Q.reviewHistory()[0].ledger),plain(oldLedger));assert.equal(Q.verifyReviewLedger(oldLedger).pass,false);assert.equal(Q.verifyDataEvidenceRequest(oldRequest).pass,false);
 });
 await test('Identity review accepts the new exact passcode and aliases while rejecting sources captured under the old hash',()=>{
  assert.equal(R.verify(oldCopy,{source:oldSource}).pass,false);assert.throws(()=>R.buildCopy(oldSource,[]));
  state.main.push({id:newId,qty:2,owned:true});const source=R.captureSource(),copy=R.buildCopy(source,[]);
  assert.equal(source.binding.catalogSha256,candidate.manifest.cardsSha256);assert.equal(copy.deckState.main.at(-1).id,newId);assert.equal(copy.deckState.main.at(-1).qty,2);
  assert.deepEqual(plain(copy.identityReview.beforeCounts),plain(copy.identityReview.afterCounts));assert.equal(oldSource.binding.catalogSha256,baseManifest.cardsSha256);
 });
 await test('Coverage uses the active fingerprint and actual compatible handlers, including the physical alias ID',()=>{
  const report=C.report({main:[{id:74063034,qty:1},{id:86120751,qty:1},{id:newId,qty:2}],extra:[],side:[]});
  assert.equal(report.catalogSha256,candidate.manifest.cardsSha256);assert.equal(report.entries[0].actions.length,0);
  assert(report.entries[1].actions.some(action=>action.id==='ALEISTER_SEARCH'));assert.equal(report.entries[2].canonicalId,86120751);assert.equal(report.entries[2].actions.length,0);
  assert.equal(report.completeCardRules,false);assert.equal(report.competitiveCertified,false);assert.equal(W.YGODataCatalog.profileCompatible(newId),false);
 });
 await test('Provenance preserves old source hashes and document records without relabeling them as current or certified',async()=>{
  const exported=P.export();assert.equal(exported.catalogueHash,baseManifest.cardsSha256);assert.equal(exported.activeCatalogueHash,candidate.manifest.cardsSha256);assert.equal(exported.status,'STALE_CATALOGUE_CONTEXT');
  assert.equal(exported.artifacts[0].catalogueHash,baseManifest.cardsSha256);assert.equal(exported.reviews[0].catalogueHash,baseManifest.cardsSha256);
  assert.equal(exported.officialIdentityCertified,false);assert.equal(exported.reviews[0].officialIdentityCertified,false);assert.equal(exported.reviews[0].independentlyVerified,false);
  assert.equal(P.status().reviewedArtifacts,0);assert.equal((await P.auditStored()).pass,false);assert.equal((await P.import(await documentEvidence(W))).pass,false);assert.equal(memory.get(P.storageKey),savedEvidence);
 });
 await test('Only the active format snapshot invalidates the shared UI context',()=>{
  const version=W.YGOUIState.contextVersion;W.dispatchEvent(new Event('ygo-format-snapshot-updated',{detail:{format:'ocg',reason:'TEST'}}));assert.equal(W.YGOUIState.contextVersion,version);
  W.dispatchEvent(new Event('ygo-format-snapshot-updated',{detail:{format:'tcg',reason:'TEST'}}));assert.equal(W.YGOUIState.contextVersion,version+1);assert.equal(W.YGOUIState.last.evaluation,null);
 });
 await test('An in-flight document review rejects a catalogue change during digest verification',async()=>{
  const current=await documentEvidence(W);let release,started;const waiting=new Promise(resolve=>release=resolve),began=new Promise(resolve=>started=resolve);let first=true;
  W.crypto={subtle:{digest:async(...args)=>{if(first){first=false;started();await waiting;}return webcrypto.subtle.digest(...args);}}};
  try{const pending=P.review(current);await began;const next=clone(changed);next.find(row=>row[0]===74063034)[2]+=' Another synthetic fixture.';const result=await W.YGODataCatalog.installRuntimeSnapshot(H.payload(next));assert.equal(result.pass,true);release();const review=await pending;assert.equal(review.pass,false);assert(review.issues.includes('CATALOGUE_CHANGED_DURING_REVIEW'));}
  finally{release();W.crypto=webcrypto;}
  assert.equal(memory.get(P.storageKey),savedEvidence);
 });
 await test('Rollback rebinds diagnostics and preserves removed runtime IDs as unknown deck entries',async()=>{
  assert.equal((await W.YGODataCatalog.rollbackRuntimeSnapshot()).pass,true);assert.equal(W.YGO_CATALOG_MANIFEST.cardsSha256,candidate.manifest.cardsSha256);
  // The previous slot now contains the second runtime snapshot, so explicitly
  // reinstall the base marker history via the store fixture for this case.
  await W.YGOUpdateStore.commit('catalogue',{schema:'ygo-embedded-catalogue-reference/v1',cardsSha256:baseManifest.cardsSha256});
  await W.YGOUpdateStore.rollback('catalogue');
  assert.equal((await W.YGODataCatalog.rollbackRuntimeSnapshot()).pass,true);
  assert.equal(Q.report().catalogSha256,baseManifest.cardsSha256);assert.equal(Q.report().pass,true);assert.equal(physical.atk,3000);assert.equal(physical.qty,'2');
  const removed=state.main.find(row=>row.id===newId);assert.equal(removed.qty,2);assert.equal(removed.owned,true);assert.equal(removed.technicalSourceMatched,false);assert.equal(removed.statsKnown,false);assert.equal(removed.atk,null);
  assert.equal(W.YGODataCatalog.lookup(newId),null);assert.equal(C.report(state).entries.find(row=>row.id===newId).knownIdentity,false);
 });
 await test('A content-verified raw snapshot keeps its source version without inventing a Git commit or official evidence',async()=>{
  const raw=H.payload(changed);raw.sourceCommit=null;raw.retrievalMode='RAW_BRANCH_DOUBLE_READ';raw.manifest.sourceCommit=null;raw.manifest.retrievalMode=raw.retrievalMode;
  for(const source of raw.manifest.sources){source.commit=null;source.url='https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/master/'+source.file;}
  const hashes=raw.manifest.sources.map(source=>[source.file,source.sha256]).sort(([a],[b])=>a.localeCompare(b));
  raw.sourceVersion=raw.manifest.sourceVersion='sha256:'+sha(hashes);raw.verification={rounds:2,firstHashes:clone(hashes),secondHashes:clone(hashes)};
  const result=await W.YGODataCatalog.installRuntimeSnapshot(raw);assert.equal(result.pass,true,JSON.stringify(result));
  const report=Q.report(),request=Q.dataEvidenceRequest(),source=R.captureSource();assert.equal(report.sourceCommit,null);assert.equal(report.sourceVersion,raw.sourceVersion);
  assert.equal(request.binding.sourceCommit,null);assert.equal(request.binding.sourceVersion,raw.sourceVersion);assert.equal(source.binding.sourceVersion,raw.sourceVersion);
  const technicalCandidate=report.migrationProposals[0].candidates[0];assert.equal(technicalCandidate.sourceCommit,null);assert.equal(technicalCandidate.sourceVersion,raw.sourceVersion);
  assert(report.sourceSnapshot.sources.every(receipt=>receipt.commit===null&&/^[a-f0-9]{64}$/.test(receipt.sha256)));
  assert.equal(report.officialIdentityCertified,false);assert.equal(report.officialAvailabilityVerified,false);assert.equal(P.export().reviews[0].officialIdentityCertified,false);
 });
 const result={schema:'ygo-update-context-coherence-tests/v1',pass:tests.every(row=>row.pass),total:tests.length,tests,externalEvidence:false};
 fs.writeFileSync(path.join(ROOT,'tests/update-context-coherence-results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

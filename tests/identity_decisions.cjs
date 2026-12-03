'use strict';
/* Original exact-ID baseline and fixed mapping bytes are independent oracles.
 * No assertion promotes a technical review to official identity or a migration. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto,createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(ROOT,p),'utf8'),json=p=>JSON.parse(read(p)),clone=structuredClone,plain=x=>JSON.parse(JSON.stringify(x)),hash=x=>createHash('sha256').update(x).digest('hex');
const asset=json('src/data/review/revision27/identity-decisions.json'),source=read('src/app/legacy-identity-decisions.js'),baseline=JSON.parse(asset.rawBaseline),mappingAsset=json('src/data/review/revision26/legacy-mapping-evidence.json');
async function environment(edit=()=>{},options={}){
 const rows=json('src/data/cards.json'),manifest=json('src/data/catalog-manifest.json'),listeners=new Map();
 const W={crypto:webcrypto,YGO_CATALOG_MANIFEST:clone(manifest),YGO_BUILD_MANIFEST:{buildId:'identity-review-node-test',catalogSha256:manifest.cardsSha256},CARD_CATALOG:rows.map(r=>({id:r[0],name:r[1],source:r[6]})),getEmbeddedDB:async()=>clone(rows),deckState:{main:[{id:89631139,qty:3}],extra:[],side:[],skills:[]},addEventListener(name,fn){if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn);},dispatchEvent(e){for(const fn of listeners.get(e.type)||[])fn(e);}};
 const context=vm.createContext({window:W,structuredClone,console,Date,Promise,TextEncoder,Uint8Array,setTimeout,clearTimeout,CustomEvent:class{constructor(type,o){this.type=type;this.detail=o?.detail;}}});
 const load=p=>vm.runInContext(read(p),context,{filename:p});
 load('src/app/catalog.js');await W.YGODataCatalog.ready;load('src/app/data-quality.js');await W.YGODataQuality.ready;W.YGO_LEGACY_MAPPING_EVIDENCE=clone(mappingAsset);load('src/app/legacy-mapping-evidence.js');await W.YGOLegacyMappingEvidence.ready;
 assert.equal(W.YGOLegacyMappingEvidence.report().pass,true,'The independent mapping module must be verified first');
 const incident=W.YGODataQuality.reviewLedger().records.find(r=>r.kind==='UNRESOLVED_IDENTITY');
 W.YGODataQuality.recordReviewDecision(incident.key,{status:'PRESERVE_UNRESOLVED',reviewer:'Synthetic user-note fixture',note:'This note must survive the separate automated identity review.',reviewedAt:'2026-12-02T00:00:00.000Z'});
 const before={rows:JSON.stringify(W.YGODataCatalog.rawRows()),catalogue:JSON.stringify(W.CARD_CATALOG),deck:JSON.stringify(W.deckState),ledger:JSON.stringify(W.YGODataQuality.reviewLedger()),diagnostic:JSON.stringify(W.YGODataQuality.report())};
 W.YGO_LEGACY_IDENTITY_DECISIONS=clone(asset);edit(W.YGO_LEGACY_IDENTITY_DECISIONS,W);
 if(options.noCrypto)W.crypto=null;
 vm.runInContext(source,context,{filename:'legacy-identity-decisions.js'});await W.YGOLegacyIdentityDecisions.ready;
 return{W,R:W.YGOLegacyIdentityDecisions,before};
}
(async()=>{
 const tests=[];async function test(name,fn){try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}}
 const h=await environment(),{W,R}=h,report=R.report();
 await test('The packaged original baseline agrees with its exact original file bytes and known hash',()=>{assert.equal(hash(asset.rawBaseline),asset.baselineSha256);assert.equal(asset.rawBaseline,read('src/data/review/legacy-review-baseline-r23.json'));assert.equal(baseline.records.length,181);assert.equal(baseline.counts.humanDecisionsRecorded,0);});
 await test('Source byte and browser canonical digests remain distinct explicit anchors',()=>{
  const original=W.YGODataCatalog.historicalBaselineSnapshot?.()?.rows||json('src/data/cards.json');
  assert.equal(report.baselineCatalogueSha256,'cc265022039bba09fc31e8e3a48afb0030e5a81cab0c30c386843fcd75e1cba6');
  assert.equal(report.baselineRuntimeSha256,'34374aa25cc8be0ac7d4027d7182704b0b5439db721621d74fb83cb60811f15f');
  assert.equal(report.runtimeHashEncoding,'JSON.stringify/UTF-8');
  assert.equal(hash(JSON.stringify(original)),report.baselineRuntimeSha256);
  assert.notEqual(report.baselineCatalogueSha256,report.baselineRuntimeSha256);
  assert.equal(report.binding.baselineRuntimeSha256,report.baselineRuntimeSha256);
 });
 await test('All98 original identities and32 proposals are technically reviewed without claiming resolved identities',()=>{
  assert.equal(report.pass,true,JSON.stringify(report));assert.equal(report.reviewComplete,true);assert.equal(report.counts.identityDecisionsRecorded,98);assert.equal(report.counts.proposalDecisionsRecorded,32);assert.equal(report.identities.length,98);assert.equal(report.proposals.length,32);assert.equal(report.counts.sourceIdentitiesResolved,0);assert.equal(report.counts.migrationSelections,0);assert.equal(report.counts.humanDecisionsRecorded,0);
  assert.deepEqual(plain(report.classifications),{EXCLUDED_UNOFFICIAL_LEGACY:37,OBSOLETE_PRERELEASE_PASSCODE_REVIEW:40,NON_DECK_TOKEN_OR_PLACEHOLDER:21});
 });
 await test('Every identity preserves original ID, source, type and evidence ordinal while recording a class-specific disposition',()=>{
  const originalRows=W.YGODataCatalog.historicalBaselineSnapshot?.()?.rows||JSON.parse(read('src/data/cards.json')),byId=new Map(originalRows.map((r,i)=>[r[0],{row:r,ordinal:i}]));
  const old=new Map(baseline.records.filter(r=>r.kind==='UNRESOLVED_IDENTITY').map(r=>[r.id,r]));
  for(const row of report.identities){const reference=old.get(row.id),card=byId.get(row.id);assert(reference&&card);assert.equal(row.name,reference.name);assert.equal(row.typeBits,card.row[3]);assert.equal(row.declaredLegacySource,card.row[6]);assert.equal(row.evidence.originalCatalogue.rowOrdinalZeroBased,card.ordinal);assert.equal(baseline.records[Number(row.evidence.baseline.jsonPointer.split('/').at(-1))].key,row.key);assert.equal(row.originalIdPreserved,true);assert.equal(row.reviewed,true);assert.equal(row.migrationApplied,false);}
 });
 await test('Proposals preserve all33 candidate occurrences and distinguish20 numeric pairs from12 name-only proposals',()=>{
  const old=new Map(baseline.records.filter(r=>r.kind==='MIGRATION_PROPOSAL').map(r=>[r.id,r]));assert.equal(report.counts.candidateOccurrences,33);assert.equal(report.counts.technicalSupportedProposals,20);assert.equal(report.counts.nameOnlyProposals,12);
  for(const row of report.proposals){assert.deepEqual(plain(row.candidateIdsPreserved),old.get(row.id).candidateIds);assert.equal(row.migrationSelection,null);for(const candidate of row.candidates){assert.equal(candidate.normalizedNameEqual,true);assert.equal(candidate.exactTechnicalPairFound,candidate.technicalEvidence.length>0);for(const pair of candidate.technicalEvidence){assert.equal(pair.oldId,row.id);assert.equal(pair.newId,candidate.id);}}}
 });
 await test('Full-type differences and ambiguous token candidates remain explicit and unselected',()=>{
  const differences=report.proposals.filter(r=>r.fullTypeDifferenceCandidateIds.length);assert.deepEqual(differences.map(x=>x.id),[101111010,101111011]);assert.equal(report.counts.fullTypeDifferenceProposals,2);assert.equal(report.counts.ambiguousProposals,1);
  const token=R.forId(511009215).proposal;assert.equal(token.ambiguous,true);assert.deepEqual(plain(token.candidateIdsPreserved),[21770261,79387393]);assert.equal(token.migrationSelection,null);assert.equal(token.technicalSupport,'NORMALIZED_NAME_ONLY_NO_REVIEWED_MAP_PAIR');
 });
 await test('The author is automated and no human approval, official certification or closed criterion is manufactured',()=>{
  assert.equal(report.author.kind,'AUTOMATED_TECHNICAL_REVIEW');assert.equal(report.author.humanReviewer,false);for(const key of ['humanApprovalClaimed','sourceIdentityResolved','officialIdentityCertified','officialAvailabilityVerified','competitiveCertified','migrationApplied','statisticsTransferred','userReviewNotesChanged'])assert.equal(report[key],false,key);assert.equal(report.scoreRemainsProvisional,true);assert.deepEqual(plain(report.criteriaClosed),[]);
 });
 await test('Original rows, active cards, all deck quantities and an existing user review note remain byte-for-byte unchanged',()=>{
  assert.equal(JSON.stringify(W.YGODataCatalog.rawRows()),h.before.rows);assert.equal(JSON.stringify(W.CARD_CATALOG),h.before.catalogue);assert.equal(JSON.stringify(W.deckState),h.before.deck);assert.equal(JSON.stringify(W.YGODataQuality.reviewLedger()),h.before.ledger);assert.equal(JSON.stringify(W.YGODataQuality.report()),h.before.diagnostic);assert.equal(W.YGODataQuality.report().counts.unresolvedIdentities,98);assert.equal(W.YGODataQuality.report().counts.migrationProposals,32);
 });
 await test('Returned decisions and later global asset edits cannot mutate the verified private record',()=>{
  const old=R.forId(101111010);const changed=R.forId(101111010);changed.identity.id=1;changed.proposal.candidateIdsPreserved=[1];const all=R.exportReport();all.identities=[];W.YGO_LEGACY_IDENTITY_DECISIONS.review.identities=[];W.YGO_LEGACY_IDENTITY_DECISIONS.rawBaseline='{}';assert.deepEqual(plain(R.forId(101111010)),plain(old));assert.equal(R.report().reviewComplete,true);
 });
 await test('Deleted, duplicated, reordered, altered and invented decisions fail complete recomputation',async()=>{
  for(const edit of [a=>a.review.identities.pop(),a=>a.review.identities[0]=clone(a.review.identities[1]),a=>a.review.identities.reverse(),a=>a.review.identities[0].reason='invented evidence',a=>a.review.identities[0].id=1,a=>a.review.proposals[0].candidateIdsPreserved=[1],a=>a.review.proposals[0].migrationSelection=57157964,a=>a.review.counts.identityDecisionsRecorded=99,a=>a.review.identities[0].evidence.originalCatalogue.rowOrdinalZeroBased=0]){
   const e=await environment(edit);assert.equal(e.R.report().pass,false);assert.equal(e.R.report().reviewComplete,false);assert.equal(e.R.report().status,'IDENTITY_REVIEW_DECISION_CONTENT_MISMATCH');assert.deepEqual(plain(e.R.report().identities),[]);assert.equal(e.R.forId(101111010),null);
  }
 });
 await test('True official flags, fabricated human approval and criteria closure are rejected',async()=>{
  for(const edit of [a=>a.review.officialIdentityCertified=true,a=>a.review.author.humanReviewer=true,a=>a.review.author.kind='HUMAN_REVIEW',a=>a.review.criteriaClosed=['C27'],a=>a.review.statisticsTransferred=true,a=>a.review.proposals[0].candidates[0].exactTechnicalPairFound=true]){
   const e=await environment(edit);assert.equal(e.R.report().pass,false);assert.equal(e.R.report().status,'IDENTITY_REVIEW_DECISION_CONTENT_MISMATCH');
  }
 });
 await test('Changing baseline bytes or replacing their declared digest cannot authenticate a new baseline',async()=>{
  for(const edit of [a=>a.rawBaseline=a.rawBaseline.replace('Fossil Machine','Fossil Macbine'),a=>a.baselineSha256='0'.repeat(64),a=>{a.rawBaseline='{}';a.baselineSha256=hash(a.rawBaseline)}]){
   const e=await environment(edit);assert.equal(e.R.report().pass,false);assert.equal(e.R.report().reviewComplete,false);
  }
 });
 await test('A claimed original-catalogue digest does not hide changed reconstructed source rows',async()=>{
  const e=await environment((a,w)=>{const original=w.YGODataCatalog.historicalBaselineSnapshot?.()?.rows||w.YGODataCatalog.rawRows();const changed=clone(original);changed[0][1]+='forged';w.YGODataCatalog={...w.YGODataCatalog,historicalBaselineSnapshot:()=>({rows:changed,catalogueSha256:baseline.catalogueSha256})};});
  assert.equal(e.R.report().pass,false);assert.equal(e.R.report().status,'IDENTITY_REVIEW_ORIGINAL_CATALOGUE_HASH_MISMATCH');
 });
 await test('Correct browser rows cannot authenticate a substituted raw anchor, canonical digest or hash encoding',async()=>{
  for(const changes of [{catalogueSha256:'0'.repeat(64)},{baselineRuntimeSha256:'0'.repeat(64)},{runtimeHashEncoding:'RAW_FILE/UTF-8'}]){
   const e=await environment((a,w)=>{const original=w.YGODataCatalog.historicalBaselineSnapshot?.()||{rows:w.YGODataCatalog.rawRows(),catalogueSha256:baseline.catalogueSha256,baselineRuntimeSha256:'34374aa25cc8be0ac7d4027d7182704b0b5439db721621d74fb83cb60811f15f',runtimeHashEncoding:'JSON.stringify/UTF-8'};w.YGODataCatalog={...w.YGODataCatalog,historicalBaselineSnapshot:()=>({...original,...changes})};});
   assert.equal(e.R.report().pass,false);assert.equal(e.R.report().status,'IDENTITY_REVIEW_ORIGINAL_CATALOGUE_ANCHOR_MISMATCH');
  }
 });
 await test('A verified mapping module and matching active identity/candidate inventory are required',async()=>{
  for(const change of [(a,w)=>{w.YGOLegacyMappingEvidence={ready:Promise.resolve(),report:()=>({pass:false})}},(a,w)=>{const old=w.YGODataQuality;w.YGODataQuality={...old,report:()=>{const q=old.report();q.unresolvedIdentities=q.unresolvedIdentities.slice(1);return q;}}},(a,w)=>{const old=w.YGODataQuality;w.YGODataQuality={...old,report:()=>{const q=old.report();q.migrationProposals[0].candidates=[];return q;}}}]){
   const e=await environment(change);assert.equal(e.R.report().pass,false);assert.equal(e.R.report().reviewComplete,false);
  }
 });
 await test('Unavailable SHA-256 is a visible failure rather than an unverified completed review',async()=>{const e=await environment(()=>{},{noCrypto:true});assert.equal(e.R.report().pass,false);assert.equal(e.R.report().status,'IDENTITY_REVIEW_HASH_UNAVAILABLE');assert.equal(e.R.report().historicalReviewComplete,false);});
 await test('Object and array getters, reserved keys and excessive payloads are rejected without executing properties',async()=>{
  let touched=0;
  for(const edit of [a=>Object.defineProperty(a.review,'rogue',{enumerable:true,get(){touched++;return true}}),a=>Object.defineProperty(a.review.identities,'0',{enumerable:true,get(){touched++;return {}}}),a=>Object.defineProperty(a.review,'__proto__',{value:{},enumerable:true}),a=>a.padding='x'.repeat(2*1024*1024)]){
   const e=await environment(edit);assert.equal(e.R.report().pass,false);
  }assert.equal(touched,0);
 });
 await test('Build/catalogue changes mark the review stale and never rebind its decisions to the new context',()=>{
  const old=W.YGO_BUILD_MANIFEST.buildId;W.YGO_BUILD_MANIFEST.buildId='another-build';assert.equal(R.report().pass,false);assert.equal(R.report().status,'STALE_IDENTITY_REVIEW_CONTEXT');assert.equal(R.report().reviewComplete,false);assert.equal(R.report().historicalReviewComplete,true);assert.deepEqual(plain(R.report().proposals),[]);assert.equal(R.forId(101111010),null);W.YGO_BUILD_MANIFEST.buildId=old;
  const hash=W.YGO_CATALOG_MANIFEST.cardsSha256;W.YGO_CATALOG_MANIFEST.cardsSha256='0'.repeat(64);assert.equal(R.report().status,'STALE_IDENTITY_REVIEW_CONTEXT');W.YGO_CATALOG_MANIFEST.cardsSha256=hash;assert.equal(R.report().pass,true);
 });
 await test('Numeric identity lookup rejects coercion and reports a missing entry without inventing a proposal',()=>{assert.equal(R.forId('101111010'),null);assert.equal(R.forId(1.5),null);assert.equal(R.forId(0),null);assert.deepEqual(plain(R.forId(89631139)),{identity:null,proposal:null});assert.equal(R.report().identities.length,98);});
 const result={schema:'ygo-identity-decisions-tests/v1',pass:tests.every(x=>x.pass),groups:tests.length,tests,scope:'REAL_BASELINE_AND_PINNED_TECHNICAL_MAPS_READ_ONLY_MODULE_WITH_SYNTHETIC_TAMPERING_CASES_NOT_OFFICIAL_IDENTITY_CERTIFICATION'};
 fs.writeFileSync(path.join(ROOT,'tests/identity-decisions-results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1});

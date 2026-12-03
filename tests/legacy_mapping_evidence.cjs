'use strict';
/* Exact pinned mapping bytes are the oracle. Nothing here migrates an ID or
 * treats a technical script rename as official identity or recovered stats. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto,createHash}=require('node:crypto');
const {harness,ROOT}=require('./combo_engine.cjs');
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8'),json=p=>JSON.parse(read(p)),copy=structuredClone,plain=x=>JSON.parse(JSON.stringify(x));
const source=read('src/app/legacy-mapping-evidence.js'),asset=json('src/data/review/revision26/legacy-mapping-evidence.json'),prefix='src/data/review/revision26/';
async function environment(edit=()=>{},options={}){
 const {W}=await harness();W.crypto=options.noCrypto?null:webcrypto;W.YGO_LEGACY_MAPPING_EVIDENCE=copy(asset);W.deckState=copy(json('examples/Arquetipo_Invoked.json').deck);
 vm.runInNewContext(read('src/app/data-quality.js'),{window:W,structuredClone,console},{filename:'data-quality.js'});await W.YGODataQuality.ready;
 edit(W.YGO_LEGACY_MAPPING_EVIDENCE,W);const before={deck:JSON.stringify(W.deckState),rows:JSON.stringify(await W.getEmbeddedDB()),catalog:JSON.stringify(W.CARD_CATALOG),diagnostic:JSON.stringify(W.YGODataQuality.report())};
 vm.runInNewContext(source,{window:W,structuredClone,console,TextEncoder,setTimeout},{filename:'legacy-mapping-evidence.js'});await W.YGOLegacyMappingEvidence.ready;
 return{W,M:W.YGOLegacyMappingEvidence,before};
}
(async()=>{
 const tests=[];async function test(name,fn){try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}}
 const base=await environment();const {W,M}=base;let report=M.report();
 await test('Both exact raw UTF-8 mapping files agree with package bytes and pinned receipt hashes',()=>{
  for(const [name,text]of [['DeltaPuppetOfStrings',asset.rawMappings],['DeltaBagooska',asset.otherRawSources[0].rawMappings]]){const bytes=fs.readFileSync(path.join(ROOT,prefix+name+'-mappings.json')),receipt=asset.receipt.sources.find(s=>s.repository==='ProjectIgnis/'+name);assert.deepEqual(Buffer.from(text),bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),receipt.sha256);assert.equal(bytes.length,receipt.bytes);assert.equal(JSON.parse(text).mappings.length,receipt.mappings);}
 });
 await test('The original receipt retains40 renames and51 historical statistic incidents while the current queue has3',()=>{
  assert.equal(report.pass,true,JSON.stringify(report));assert.equal(report.rawSourceHashesVerified,true);assert.equal(report.sources.length,2);assert(report.sources.every(s=>s.hashVerified===true));assert.equal(report.records.length,98);assert.equal(report.counts.technicalScriptRenames,40);assert.equal(report.counts.existingProposalsWithExplicitTechnicalRename,20);assert.equal(report.counts.unknownStatsIncidentsWithTechnicalRenameOnly,21);assert.equal(report.counts.withoutTechnicalRename,58);assert.equal(report.counts.unknownStatsIncidents,51);assert.equal(report.counts.migrationProposals,32);assert.equal(report.countsScope,'ORIGINAL_RECEIPT_BASELINE');assert.equal(report.historicalCounts.unknownStatsIncidents,51);assert.equal(report.historicalCounts.unknownStatsIncidentsWithTechnicalRenameOnly,21);assert.equal(report.currentCounts.unknownStatsIncidents,3);assert.equal(report.currentCounts.mappedUnknownStatsIncidents,2);assert.deepEqual(report.records.filter(x=>x.currentUnknownStats).map(x=>x.id).sort((a,b)=>a-b),[100000620,101111010,101111011]);assert.equal(W.YGODataCatalog.historicalStatisticsStatus().currentlyApplied,48);assert.equal(W.YGO_CATALOG_MANIFEST.historicalStatistics.patchedFieldCount,144);
 });
 await test('Every selected exact pair and row ordinal is recomputed from real pinned bytes',()=>{
  const maps=new Map(asset.receipt.sources.map(s=>[s.repository,JSON.parse(s.repository.endsWith('DeltaPuppetOfStrings')?asset.rawMappings:asset.otherRawSources[0].rawMappings).mappings]));
  for(const row of report.records){for(const e of row.technicalEvidence){assert.deepEqual(maps.get(e.sourceRepository)[e.mapRowZeroBased],[row.id,e.newId]);assert.equal(e.oldId,row.id);}assert(row.targetDiagnostics.every(t=>t.inCatalogue&&t.broadTypeMatches===true));assert.equal(row.rawSourceBytesVerified,true);}
 });
 await test('Non-matching IDs remain a bounded negative finding and numeric API never coerces strings',()=>{
  const negative=report.records.find(r=>!r.technicalEvidence.length);assert(negative);assert.equal(M.forId(negative.id).reviewDisposition,'NO_EXACT_SCRIPT_RENAME_IN_REVIEWED_MAPS');assert.equal(M.forId(String(negative.id)),null);assert.equal(M.forId(1.5),null);assert.equal(M.forId(999999999999),null);
 });
 await test('Unknown stats, catalogue rows, active deck and existing32 name proposals are byte-for-byte unchanged',async()=>{
  assert.equal(JSON.stringify(W.deckState),base.before.deck);assert.equal(JSON.stringify(await W.getEmbeddedDB()),base.before.rows);assert.equal(JSON.stringify(W.CARD_CATALOG),base.before.catalog);assert.equal(JSON.stringify(W.YGODataQuality.report()),base.before.diagnostic);assert.equal(W.YGODataQuality.report().counts.unknownMonsterStats,3);assert.deepEqual(Array.from(W.YGODataQuality.report().unknownMonsterStats,x=>x.id).sort((a,b)=>a-b),[100000620,101111010,101111011]);assert.equal(W.YGODataQuality.report().migrationProposals.length,32);
 });
 await test('The report carries no applied decisions, certifications, statistics transfer or closed criteria',()=>{
  for(const field of ['changesApplied','activeDeckChanged','statisticsTransferred','officialIdentityCertified','officialAvailabilityVerified','competitiveCertified'])assert.equal(report[field],false);assert.equal(report.scoreRemainsProvisional,true);assert.deepEqual(plain(report.criteriaClosed),[]);assert(report.records.every(r=>r.catalogueMutationAuthorizedByThisReport===false&&r.statisticsTransferAuthorizedByThisReport===false&&r.officialIdentityCertified===false));
 });
 await test('Returned evidence and global asset mutations cannot rewrite the verified private snapshot',()=>{
  const id=report.records.find(r=>r.technicalEvidence.length).id,old=M.forId(id);const result=M.forId(id);result.technicalScriptRenameTargets[0]=1;result.technicalEvidence[0].newId=1;const r=M.exportReport();r.sources[0].sha256='0'.repeat(64);W.YGO_LEGACY_MAPPING_EVIDENCE.receipt.records=[];W.YGO_LEGACY_MAPPING_EVIDENCE.rawMappings='{}';assert.deepEqual(plain(M.forId(id)),plain(old));assert.equal(M.report().records.length,98);assert.equal(M.report().pass,true);
 });
 await test('A same-size changed raw byte is rejected despite the original declared SHA-256',async()=>{
  const e=await environment(a=>{a.rawMappings=a.rawMappings.replace('1683982','1683983');});assert.equal(e.M.report().pass,false);assert.equal(e.M.report().status,'MAPPING_EVIDENCE_SOURCE_HASH_MISMATCH');assert.deepEqual(plain(e.M.report().records),[]);assert.equal(e.M.forId(101111001),null);
 });
 await test('Negative-source bytes are also hashed rather than trusting a no-hit assertion',async()=>{
  const e=await environment(a=>{a.otherRawSources[0].rawMappings=a.otherRawSources[0].rawMappings.replace(/\d/,n=>n==='9'?'8':'9');});assert.equal(e.M.report().pass,false);assert.equal(e.M.report().status,'MAPPING_EVIDENCE_SOURCE_HASH_MISMATCH');
 });
 await test('Changed source commit, URL, declared hash or source set cannot authenticate a replacement source',async()=>{
  for(const change of [a=>a.receipt.sources[0].revision='0'.repeat(40),a=>a.receipt.sources[0].url='https://example.org/mappings.json',a=>a.rawMappingsSha256='0'.repeat(64),a=>a.otherRawSources=[]]){const e=await environment(change);assert.equal(e.M.report().pass,false);assert.equal(e.M.report().rawSourceHashesVerified,false);}
 });
 await test('Mapping row, target, original ID/name, existing proposal and summary tampering is rejected before publication',async()=>{
  const changes=[a=>a.receipt.records.find(r=>r.technicalEvidence.length).technicalEvidence[0].newId=1,a=>a.receipt.records.find(r=>r.technicalEvidence.length).technicalScriptRenameTargets=[1],a=>a.receipt.records[0].id=1,a=>a.receipt.records[0].originalName='forged',a=>a.receipt.records.find(r=>r.supportsExistingProposal).existingCandidateIds=[],a=>a.receipt.counts.technicalScriptRenames=98];
  for(const change of changes){const e=await environment(change);assert.equal(e.M.report().pass,false);assert.deepEqual(plain(e.M.report().records),[]);assert.equal(JSON.stringify(e.W.deckState),e.before.deck);}
 });
 await test('Official claims, transferred-stat declarations and closed-criterion assertions are rejected',async()=>{
  for(const change of [a=>a.receipt.officialIdentityCertified=true,a=>a.receipt.changesApplied=true,a=>a.receipt.statisticsTransferredByName=true,a=>a.receipt.criteriaClosed=['C27'],a=>a.receipt.records[0].statisticsTransferAuthorizedByThisReport=true]){const e=await environment(change);assert.equal(e.M.report().pass,false);assert.deepEqual(plain(e.M.report().criteriaClosed),[]);}
 });
 await test('Unavailable WebCrypto fails visibly without publishing unhashed relations',async()=>{
  const e=await environment(()=>{},{noCrypto:true});assert.equal(e.M.report().status,'MAPPING_EVIDENCE_HASH_UNAVAILABLE');assert.equal(e.M.report().pass,false);assert.equal(await e.M.ready,false);assert.deepEqual(plain(e.M.report().records),[]);
 });
 await test('A package with another catalogue hash, duplicate record or reserved key fails closed',async()=>{
  for(const change of [a=>a.receipt.binding.catalogueSha256='0'.repeat(64),a=>a.receipt.records[1]=copy(a.receipt.records[0]),a=>Object.defineProperty(a.receipt,'__proto__',{value:{polluted:true},enumerable:true})]){const e=await environment(change);assert.equal(e.M.report().pass,false);}
 });
 await test('Accessors are rejected without evaluating an executable evidence property',async()=>{
  for(const array of [false,true]){let calls=0;const e=await environment(a=>Object.defineProperty(array?a.receipt.records:a.receipt,array?'0':'unexpected',{get(){calls++;return 1;},enumerable:true}));assert.equal(calls,0);assert.equal(e.M.report().status,'MAPPING_EVIDENCE_EXECUTABLE_PROPERTY');}
 });
 await test('A changed build, catalogue hash or active inventory makes the fixed evidence stale and hides actionable records',()=>{
  const id=report.records.find(r=>r.technicalEvidence.length).id,build=W.YGO_BUILD_MANIFEST.buildId,hash=W.YGO_CATALOG_MANIFEST.cardsSha256;
  W.YGO_BUILD_MANIFEST.buildId='another-build';assert.equal(M.report().status,'STALE_MAPPING_CATALOGUE_CONTEXT');assert.equal(M.forId(id),null);W.YGO_BUILD_MANIFEST.buildId=build;
  W.YGO_CATALOG_MANIFEST.cardsSha256='0'.repeat(64);assert.equal(M.report().pass,false);W.YGO_CATALOG_MANIFEST.cardsSha256=hash;
  const removed=W.CARD_CATALOG.pop();assert.equal(M.report().pass,false);assert.deepEqual(plain(M.report().records),[]);W.CARD_CATALOG.push(removed);assert.equal(M.report().pass,true);
 });
 const result={schema:'ygo-legacy-mapping-evidence-test/v1',pass:tests.every(t=>t.pass),groups:tests.length,tests,sourceRole:'SECONDARY_TECHNICAL_SCRIPT_RENAME_MAPPING',officialIdentityCertified:false,statisticsRecovered:0,criteriaClosed:[]};console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

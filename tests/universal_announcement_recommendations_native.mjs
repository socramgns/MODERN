/* Actual native recommendation/declaration regressions over authentic histories.
 * The second case overrides only the declaration traversal hints for two
 * off-deck names. It tests search presentation, not normal UI name selection.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';

const require=createRequire(import.meta.url);
const R=require('../src/app/universal-core-runtime.js');
const D=require('../src/app/universal-core-decisions.js');
const S=require('../src/app/universal-core-search.js');
const H=require('../src/app/universal-core-history.js');
const C=require('../src/app/universal-core-scenario.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const packs=path.join(root,'.cache/universal');
const vendor=path.join(root,'src/vendor/ocgcore');
const output=path.join(packs,'379/announcement-recommendations');
fs.mkdirSync(output,{recursive:true});
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const read=(base,name)=>fs.readFileSync(path.join(base,name));
const manifest=JSON.parse(read(packs,'manifest.json'));
const cardsBytes=read(packs,'card-data.json'),scriptsBytes=read(packs,'scripts.json');
assert.equal(hash(cardsBytes),manifest.cardDataHash);
assert.equal(hash(scriptsBytes),manifest.files['scripts.json'].sha256);
const cards=JSON.parse(cardsBytes),scripts=JSON.parse(scriptsBytes),scriptsMap={...scripts.scriptsMap};
for(const[alias,target]of Object.entries(scripts.aliases))scriptsMap[alias]=scriptsMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs')));
const wasmBinary=read(vendor,'core.sync.wasm');
const binding={coreHash:hash(wasmBinary),sdkHash:hash(read(vendor,'sdk.node.mjs')),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const inputPath='.cache/universal/analysis-edopro378/announce-native/validated/announce-card-native-report.json';
const inputBytes=read(root,inputPath),fixture=JSON.parse(inputBytes);
assert.equal(fixture.schema,'ygo-native-announce-card-regressions/v1');
assert.equal(fixture.pass,true);assert.deepEqual(fixture.binding,binding);
assert.equal(fixture.nativeEngineMocked,false);assert.equal(fixture.announcementEnumerationTested,true);
const producerSources=['src/app/universal-core-runtime.js','src/app/universal-core-decisions.js','src/app/universal-core-history.js','src/app/universal-core-scenario.js','tests/universal_announce_card_native.mjs'];
assert.deepEqual(fixture.sourceHashes,Object.fromEntries(producerSources.map(name=>[name,hash(read(root,name))])),'The native producer must use the current bound implementation and generator');
assert.equal(fixture.browserFixtures.prohibition.prefixCapturedFromActualPausedNativeInstance,true);
const original=fixture.browserFixtures.prohibition;
const source=original.scenario,history=original.beforeDeclarationHistory;
const primary=cards.recordsBySource['cards.cdb'];
const resources={cardDataMap:cards.cardDataMap,primaryCards:primary,recordsBySource:cards.recordsBySource,sdk};
const nativeSpec=C.create(source,resources).runtimeSpec;
assert.equal(nativeSpec.players[0].initialHand.length+nativeSpec.players[0].remainingDeck.length,40);
assert.equal(nativeSpec.players[1].initialHand.length+nativeSpec.players[1].remainingDeck.length,40);
const sourceFiles=['src/app/universal-core-runtime.js','src/app/universal-core-decisions.js','src/app/universal-core-history.js','src/app/universal-core-search.js','src/app/universal-core-scenario.js','tests/universal_announcement_recommendations_native.mjs'];
const sourceHashes=Object.fromEntries(sourceFiles.map(name=>[name,hash(read(root,name))]));
let freshFactories=0;
const factory=options=>{freshFactories++;return sdk.default({...options,wasmBinary});};
const runtimeOptions={coreFactory:factory,sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap,spec:nativeSpec};
const nativeDeps={runtime:R,decisions:D,search:S,history:H,yieldControl:async()=>{}};
const request={runtimeOptions,history,context:source.context,perspective:0,ownTurns:1,goal:'resources',opponentPolicy:'explore-declared',limits:{maxNodes:300,maxResponses:32,maxMs:30000,maxChoices:1,maxWork:100000,maxQueue:1800,maxLines:5}};
function write(name,value){fs.writeFileSync(path.join(output,name),JSON.stringify(R.encode(value),null,2)+'\n');}
function declaration(line){return line.decisions.find((d,index)=>index>=line.historyResponseCount&&d.promptType===142);}
function realPlayAfterPrefix(line){return line.decisions.some((d,index)=>index>=line.historyResponseCount&&d.player===0&&(d.promptType===11&&d.response.action>=0&&d.response.action<=5||d.promptType===10&&(d.response.action===0||d.response.action===1)||d.promptType===16&&d.response.index!==null));}
function terminalQuery(line){return R.stableStringify(line.snapshots.at(-1));}
function assertHonestSearch(result){
  assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));
  assert.equal(result.stats.rejectedNativeResponses,0);
  assert.equal(result.stats.replayRejectedLines,0);
  assert.equal(result.coverage.gapCount,0);
  assert.equal(result.coverage.candidateEnumerationComplete,false);
  assert.equal(result.coverage.globalOptimalityProven,false);
  assert.equal(result.coverage.universalCoverageProven,false);
  assert.equal(result.coverage.exhaustiveNativeCertificate,false);
  assert(result.coverage.stopReasons.includes('enumeration:max-choices'));
  assert(result.lines.every(line=>line.replay.pass&&line.replay.matches&&realPlayAfterPrefix(line)));
}
const checks=[],observations={};
async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}
const started=performance.now();
let report;
try{
  const prepared=await H.prepare(history,{runtimeOptions},nativeDeps);
  assert.equal(prepared.snapshot.pendingPrompt.type,142);
  const prefixDecisionCount=prepared.responseCount;
  assert(prefixDecisionCount>0);
  observations.authenticPrefix={descriptor:prepared.descriptor,capturedBeforeNativeDeclaration:true,createdBySlicing:false,fixturePath:inputPath,fixtureSha256:hash(inputBytes)};

  await check('Actual search prioritizes declared identities before unrelated low codes while preserving a bounded result',async()=>{
    const expected=[...nativeSpec.players[1].initialHand].sort((a,b)=>a-b)[0];
    const defaultFirst=D.enumerate(R.decode(prepared.snapshot.pendingPrompt),{...D.prepareAnnouncementOptions(cards.cardDataMap,sdk),maxChoices:1,maxWork:100000}).choices[0].response.card;
    assert.notEqual(defaultFirst,expected,'This pinned fixture must exercise the prior low-code ordering problem');
    const result=await S.search(request,nativeDeps);assertHonestSearch(result);
    assert(result.lines.every(line=>declaration(line).response.card===expected));
    assert(result.lines.every(line=>line.historyResponseCount===prefixDecisionCount));
    assert.equal(result.scope.announcementCandidatePriorityBasis,'DECLARED_PHYSICAL_CARD_CODES_WITHIN_NATIVE_UNIVERSE');
    assert.equal(result.scope.announcementRankingIsConditionalHeuristic,true);
    assert.equal(result.scope.bestDeclarationProven,false);
    const proof=await S.replay(result.lines[0],{runtimeOptions,history,context:source.context},nativeDeps);
    assert(proof.pass&&proof.matches);
    write('declared-priority-search.json',result);
    observations.declaredPriority={expectedDeclaredCode:expected,unprioritizedFirstCode:defaultFirst,count:result.lines.length,stats:result.stats,coverage:result.coverage,normalSearchOrdering:true,hintsOverriddenByHarness:false,separateFreshReplay:true};
  });

  await check('Distinct real Prohibition names with identical terminal queries survive display grouping and fresh replay',async()=>{
    const selectedNames=[89631139,84013237];
    for(const code of selectedNames)assert(!nativeSpec.players.some(player=>['initialHand','remainingDeck','extraDeck'].some(zone=>player[zone].includes(code))),'Off-deck names avoid changing any declared card query through EFFECT_FORBIDDEN');
    let hintApplications=0;
    const orderedDecisions={...D,enumerate(prompt,options){
      if(prompt.type!==142)return D.enumerate(prompt,options);
      hintApplications++;return D.enumerate(prompt,{...options,announcementPreferredCodes:selectedNames});
    }};
    const deps={...nativeDeps,decisions:orderedDecisions};
    const result=await S.search({...request,limits:{...request.limits,maxChoices:2}},deps);assertHonestSearch(result);
    assert(hintApplications>0);
    const byQuery=new Map();
    for(const line of result.lines){
      const declared=declaration(line).response.card;assert(selectedNames.includes(declared));
      const key=terminalQuery(line),prior=byQuery.get(key)||[];prior.push(line);byQuery.set(key,prior);
    }
    const pair=[...byQuery.values()].find(lines=>new Set(lines.map(line=>declaration(line).response.card)).size===2);
    assert(pair,'Two actual native declarations must survive despite exactly equal queried terminal snapshots');
    assert.equal(result.coverage.presentationDeclarationIdentity,'ORDERED_NATIVE_DECLARATIONS_WITH_PUBLIC_EFFECT_SOURCE');
    const checked=[];
    for(const line of pair){
      const code=declaration(line).response.card;
      const message=R.decode(line.transcript).messages.find(m=>m.type===160&&m.card_hint===2&&String(m.description)===String(code));
      assert(message,'The actual native CARD_HINT must record the declared name');
      const tightened=structuredClone(line);tightened.searchLimits.maxChoices=1;
      const currentFirst=D.enumerate(R.decode(declaration(line).prompt),{...D.prepareAnnouncementOptions(cards.cardDataMap,sdk),maxChoices:1,maxWork:100000}).choices[0].response.card;
      assert.notEqual(currentFirst,code);
      const proof=await S.replay(tightened,{runtimeOptions,history,context:source.context},nativeDeps);
      assert(proof.pass&&proof.matches,'Exact native-name membership must remain replayable outside the first current candidate');
      const reconstructed=await H.prepare(H.fromTranscript(line.transcript),{runtimeOptions},nativeDeps);
      assert.equal(reconstructed.responseCount,line.transcript.responses.length);
      assert.equal(reconstructed.snapshot.turn.number,2);
      const forged=structuredClone(tightened),index=forged.decisions.findIndex((d,i)=>i>=forged.historyResponseCount&&d.promptType===142);
      forged.decisions[index].response.card=0xffffffff;forged.transcript.responses[index].card=0xffffffff;forged.actions=forged.decisions;
      await assert.rejects(()=>S.replay(forged,{runtimeOptions,history,context:source.context},nativeDeps),e=>e.code==='SEARCH_DECISIONS_MISMATCH');
      checked.push({declaredCode:code,cardHint:R.encode(message),separateFreshReplay:true,historyReconstructed:reconstructed.descriptor,enumerationLimitForReplay:1,searchBudgetMetadataTightenedForReplay:true,unknownNativeCodeRejected:true});
    }
    write('distinct-declaration-search.json',result);
    observations.distinctNames={names:selectedNames,pairCount:pair.length,terminalQueriesExactlyEqual:true,checked,stats:result.stats,coverage:result.coverage,hintsOverriddenByHarness:true,hintScope:'ONLY_ANNOUNCEMENT_TRAVERSAL_ORDER_WITH_REAL_ENUMERATOR',normalUISelectionClaimed:false};
  });
  const endHashes=Object.fromEntries(sourceFiles.map(name=>[name,hash(read(root,name))]));
  assert.deepEqual(endHashes,sourceHashes,'Executed product/test sources must remain fixed during this run');
  report={schema:'ygo-native-announcement-recommendations/v1',pass:true,checks,observations,binding,sourceHashes,sourceHashesAtEnd:endHashes,freshFactories,elapsedMs:Math.round(performance.now()-started),nativeEngineMocked:false,sdkMocked:false,nativeResponseEnumeratorMocked:false,announcementTraversalHintsOverriddenInSecondCase:true,packagedHtmlTested:false,officialDatedNamePoolCertified:false,bestDeclarationProven:false,globalOptimalityProven:false,universalCertified:false};
}catch(error){
  report={schema:'ygo-native-announcement-recommendations/v1',pass:false,checks,observations,binding,sourceHashes,freshFactories,error:String(error.stack||error),elapsedMs:Math.round(performance.now()-started),nativeEngineMocked:false,packagedHtmlTested:false,universalCertified:false};
  process.exitCode=1;
}finally{
  write('announcement-recommendations-native-report.json',report);
}
if(report.pass)console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:path.join(output,'announcement-recommendations-native-report.json'),nativeEngineMocked:false,packagedHtmlTested:false,universalCertified:false}));
else console.error(report.error);

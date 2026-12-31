/* Explicit fixed card declarations on alternative real native histories.
 * This tests policy execution, not synthesis, best-name quality or populations. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),S=require('../src/app/universal-core-search.js'),H=require('../src/app/universal-core-history.js'),C=require('../src/app/universal-core-scenario.js'),P=require('../src/app/universal-observable-policy.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),pack=path.join(root,'.cache/universal'),vendor=path.join(root,'src/vendor/ocgcore'),out=path.join(pack,'379/policy-announce-native');fs.mkdirSync(out,{recursive:true});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),raw=name=>fs.readFileSync(path.join(pack,name));
const manifest=JSON.parse(raw('manifest.json')),cards=JSON.parse(raw('card-data.json')),scripts=JSON.parse(raw('scripts.json'));
assert.equal(sha(raw('card-data.json')),manifest.cardDataHash);assert.equal(sha(raw('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptsMap={...scripts.scriptsMap};for(const[alias,target]of Object.entries(scripts.aliases))scriptsMap[alias]=scriptsMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const sourceFiles=['src/app/universal-observable-policy.js','src/app/universal-core-runtime.js','src/app/universal-core-decisions.js','src/app/universal-core-search.js','src/app/universal-core-history.js','src/app/universal-core-scenario.js','tests/universal_observable_announce_native.mjs'];
const sourceHashes=Object.fromEntries(sourceFiles.map(name=>[name,sha(fs.readFileSync(path.join(root,name)))]));
let freshFactories=0;const factory=init=>{freshFactories++;return sdk.default({...init,wasmBinary});};
const deps={runtime:R,decisions:D,search:S,history:H,yieldControl:async()=>{}},resources={cardDataMap:cards.cardDataMap,primaryCards:cards.recordsBySource['cards.cdb'],recordsBySource:cards.recordsBySource,sdk};
const PROHIBITION=43711255,UPSTART=70368879,ASH=14558127,continuous=[94163677,30606547,44656491,3136426];
const zone=(snapshot,player,location)=>snapshot.zones.find(z=>z.controller===player&&z.location===location)?.cards.filter(Boolean)||[];
const physical=deck=>deck.main.flatMap(row=>Array(row.qty).fill(row.id));
function options(source){return{coreFactory:factory,sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap,spec:C.create(source,resources).runtimeSpec};}
function enumerate(snapshot,limits={}){return D.enumerate(snapshot.pendingPrompt,{maxChoices:256,maxWork:10000,...D.prepareAnnouncementOptions(cards.cardDataMap,sdk),...limits});}
function choices(snapshot,limits){const e=enumerate(snapshot,limits);assert(e.complete,JSON.stringify(e.stopReasons));return e.choices;}
function passive(snapshot,list){const p=snapshot.pendingPrompt;if(p.type===16&&!p.forced)return list.find(c=>c.response.index===null);if(p.type===12||p.type===13)return list.find(c=>c.response.yes===false);if(p.type===18||p.type===19||p.type===16&&p.forced)return list[0];return null;}
function alternative(source,code){const changed=structuredClone(source),hand=changed.opponentOpeningIds.indexOf(code),at=changed.opponentRemainingDeckIds.findIndex(id=>id!==code);assert(hand>=0&&at>=0);[changed.opponentOpeningIds[hand],changed.opponentRemainingDeckIds[at]]=[changed.opponentRemainingDeckIds[at],changed.opponentOpeningIds[hand]];assert.deepEqual(physical(changed.opponentDeck).sort((a,b)=>a-b),physical(source.opponentDeck).sort((a,b)=>a-b));return changed;}
async function prefix(source,order){
 const runtimeOptions=options(source),duel=await R.create(runtimeOptions);let snapshot,activated=0;
 try{
  snapshot=await duel.start();
  for(let at=0;at<100&&snapshot.pendingPrompt?.type!==142;at++){
   const list=choices(snapshot);let choice;
   if(snapshot.pendingPrompt.type===11){choice=list.find(c=>c.response.action===5&&c.selectionRefs.some(ref=>ref.code===order[activated]));assert(choice,'Missing declared prefix activation '+order[activated]);activated++;}
   else choice=passive(snapshot,list);
   assert(choice,'Unsupported scripted prefix prompt '+snapshot.pendingPrompt.type);snapshot=await duel.respond(choice.response);
  }
  assert.equal(snapshot.pendingPrompt.type,142);assert.equal(activated,order.length);
  const history=H.fromTranscript(duel.getTranscript()),token=await H.prepare(history,{runtimeOptions},deps);
  assert.equal(token.snapshot.pendingPrompt.type,142);
  return{source,runtimeOptions,history,token,snapshot};
 }finally{await duel.destroy();}
}
async function trajectory(world,normal){
 const duel=await R.create(world.runtimeOptions);let snapshot,summoned=false;
 try{
  snapshot=await duel.start();snapshot=await H.apply(world.token,duel,{snapshot});assert.equal(snapshot.pendingPrompt.type,142);
  const matched=D.matchAnnouncement(snapshot.pendingPrompt,{type:18,card:UPSTART},D.prepareAnnouncementOptions(cards.cardDataMap,sdk));assert(matched.pass,JSON.stringify(matched));snapshot=await duel.respond(matched.choice.response);
  for(let at=0;at<60&&snapshot.turn.number===1;at++){
   const list=choices(snapshot),p=snapshot.pendingPrompt;let choice;
   if(p.type===11){if(normal&&!summoned){choice=list.find(c=>c.response.action===0);assert(choice);summoned=true;}else choice=list.find(c=>c.response.action===7);}
   else choice=passive(snapshot,list);
   assert(choice,'Unsupported scripted continuation prompt '+p.type);snapshot=await duel.respond(choice.response);
  }
  assert.equal(snapshot.turn.number,2);assert.equal(summoned,normal);
  const transcript=duel.getTranscript();assert((await R.replay(world.runtimeOptions,transcript)).matches);
  assert(R.decode(transcript).messages.some(message=>message.type===160&&message.card_hint===2&&String(message.description)===String(UPSTART)),'The actual native hint must retain the fixed declared name');
  assert(zone(snapshot,0,8).some(card=>card.code===PROHIBITION));if(normal)assert(zone(snapshot,0,4).length>0);
  return{transcript,snapshot,policy:P.compile({id:normal?'declare-and-summon':'declare-only',transcript,perspective:0,startResponse:world.token.responseCount,runtimeOptions:world.runtimeOptions},deps)};
 }finally{await duel.destroy();}
}
const fixturePaths=['.cache/universal/adversarial-native-report.json','.cache/universal/analysis-edopro378/announce-native/validated/announce-card-native-report.json'];
const fixtureHashes=Object.fromEntries(fixturePaths.map(name=>[name,sha(fs.readFileSync(path.join(root,name)))]));
const first=JSON.parse(fs.readFileSync(path.join(root,fixturePaths[0]))).browserFixtures.ashScenario;
const empty=structuredClone(first);empty.deck.main.find(row=>row.id===UPSTART).id=PROHIBITION;empty.openingIds[empty.openingIds.indexOf(UPSTART)]=PROHIBITION;delete empty.context.nativeAdversarial;empty.context.seed='fixed-prohibition-empty-hand-379';
const nonempty=JSON.parse(fs.readFileSync(path.join(root,fixturePaths[1]))).browserFixtures.prohibition.scenario;delete nonempty.context.nativeAdversarial;nonempty.context.seed='fixed-prohibition-normal-hand-379';
const checks=[],observations={},browserFixtures={};async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}
function request(worlds,policy,maxChoices){return{policies:[policy],worlds:worlds.map((world,index)=>({id:'alternative-'+index,runtimeOptions:world.runtimeOptions,history:world.history,context:world.source.context})),perspective:0,ownTurns:1,goal:'resources',limits:{maxNodes:300,maxResponses:16,maxMs:120000,maxChoices,maxWork:10000,maxQueue:500,maxLines:5}};}
function validatePhysical(worlds){for(const world of worlds){assert.equal(physical(world.source.deck).length,40);assert.equal(physical(world.source.opponentDeck).length,40);assert.equal(world.source.openingIds.length,5);assert.equal(world.source.opponentOpeningIds.length,5);assert.equal(world.source.remainingDeckIds.length,35);assert.equal(world.source.opponentRemainingDeckIds.length,35);assert.equal(world.snapshot.pendingPrompt.type,142);}assert.deepEqual(P.observation(worlds[0].snapshot,0),P.observation(worlds[1].snapshot,0));}
let emptyWorlds,normalWorlds,emptyTrajectory,normalTrajectory,emptyResult,normalResult;
await check('Fresh physical histories reach the real declaration pause with equal own observations across hidden alternatives',async()=>{
 emptyWorlds=await Promise.all([prefix(empty,[...continuous,PROHIBITION]),prefix(alternative(empty,ASH),[...continuous,PROHIBITION])]);validatePhysical(emptyWorlds);
 assert(emptyWorlds.every(world=>zone(world.snapshot,0,2).length===0));assert.notDeepEqual(emptyWorlds[0].history,emptyWorlds[1].history);
 const truncated=enumerate(emptyWorlds[0].snapshot,{maxChoices:1,maxWork:10000});assert.equal(truncated.complete,false);assert.equal(truncated.choices.length,1);assert.notEqual(truncated.choices[0].response.card,UPSTART);
 observations.initial={histories:emptyWorlds.map(world=>({responses:world.token.responseCount,descriptor:world.token.descriptor,ownHand:zone(world.snapshot,0,2).length})),selectedCardOutsideFirstEnumeratedPage:true};
});
await check('A fixed declaration compiles and completes with maxChoices1 without a fabricated declaration-only combo',async()=>{
 emptyTrajectory=await trajectory(emptyWorlds[0],false);assert(emptyTrajectory.policy.entries.some(entry=>entry.action.card===UPSTART));assert(!JSON.stringify(emptyTrajectory.policy).includes(String(ASH)));
 emptyResult=await P.evaluate(request(emptyWorlds,emptyTrajectory.policy,1),deps);assert(emptyResult.pass,JSON.stringify({status:emptyResult.status,coverage:emptyResult.coverage}));assert(emptyResult.coverage.allDeclaredPolicyEvaluationsComplete);assert(emptyResult.coverage.bestAmongDeclaredPoliciesProven);assert.equal(emptyResult.stats.freshReplays,2);assert.equal(emptyResult.lines.length,0);
 assert(emptyResult.policies[0].observationConsistency.some(entry=>entry.worldIds.length===2&&entry.action.card===UPSTART));assert.equal(emptyResult.scope.policySynthesisPerformed,false);assert.equal(emptyResult.scope.hiddenPopulationCoverageProven,false);
 observations.fixedOnly={stats:emptyResult.stats,coverage:emptyResult.coverage,noArtificialVideo:true};
});
await check('High-passcode fixed declarations with a new normal summon receive fresh search replays in both native worlds',async()=>{
 normalWorlds=await Promise.all([prefix(nonempty,[PROHIBITION]),prefix(alternative(nonempty,UPSTART),[PROHIBITION])]);validatePhysical(normalWorlds);
 normalTrajectory=await trajectory(normalWorlds[0],true);normalResult=await P.evaluate(request(normalWorlds,normalTrajectory.policy,256),deps);
 assert(normalResult.pass,JSON.stringify({status:normalResult.status,coverage:normalResult.coverage}));assert(normalResult.coverage.allDeclaredPolicyEvaluationsComplete);assert.equal(normalResult.stats.freshReplays,2);assert.equal(normalResult.lines.length,1);
 const line=normalResult.lines[0];assert(line.replay.pass);assert(line.decisions.slice(line.historyResponseCount).some(d=>d.promptType===142&&d.response.card===UPSTART));assert(line.decisions.slice(line.historyResponseCount).some(d=>d.promptType===11&&d.response.action===0));
 const before=freshFactories,world=normalWorlds[Number(line.worldId.split('-').at(-1))];assert((await S.replay(line,{runtimeOptions:world.runtimeOptions,context:world.source.context,history:world.history},deps)).pass);assert(freshFactories>before);
 assert(normalResult.policies[0].observationConsistency.some(entry=>entry.worldIds.length===2&&entry.action.card===UPSTART));
 observations.withSummon={stats:normalResult.stats,coverage:normalResult.coverage,lineDeclaredCard:UPSTART,newNormalSummon:true,freshSearchReplay:true};
});
await check('Unsupported names, other incomplete action enumerations and cancellation retain unknown fixed-policy results',async()=>{
 const bad=structuredClone(emptyTrajectory.policy);bad.entries.find(entry=>entry.action.promptType===142).action.card=0xffffffff;
 const unavailable=await P.evaluate(request(emptyWorlds,bad,1),deps);assert(!unavailable.pass);assert.equal(unavailable.lines.length,0);assert(unavailable.coverage.gaps.some(gap=>gap.code==='POLICY_ACTION_UNAVAILABLE'));
 const limited=await P.evaluate({...request(normalWorlds,normalTrajectory.policy,1)},deps);assert(!limited.pass);assert.equal(limited.lines.length,0);assert(limited.coverage.gaps.some(gap=>gap.code==='POLICY_ACTION_ENUMERATION_INCOMPLETE'));
 const controller=new AbortController(),cancelled=await P.evaluate({...request(emptyWorlds,emptyTrajectory.policy,1),signal:controller.signal,onProgress(){controller.abort();}},deps);assert.equal(cancelled.status,'CANCELLED');assert.equal(cancelled.lines.length,0);assert(!cancelled.coverage.bestAmongDeclaredPoliciesProven);
 observations.unknown={unavailable:unavailable.coverage,limited:limited.coverage,cancelled:cancelled.status};
});
for(const[name,hash]of Object.entries(sourceHashes))assert.equal(sha(fs.readFileSync(path.join(root,name))),hash,'Source changed during native verification: '+name);
for(const[name,hash]of Object.entries(fixtureHashes))assert.equal(sha(fs.readFileSync(path.join(root,name))),hash,'Input fixture changed during native verification: '+name);
browserFixtures.empty={worlds:emptyWorlds.map((world,index)=>({id:'alternative-'+index,spec:world.source,history:world.history})),policies:[emptyTrajectory.policy],trajectory:emptyTrajectory.transcript};
browserFixtures.withSummon={worlds:normalWorlds.map((world,index)=>({id:'alternative-'+index,spec:world.source,history:world.history})),policies:[normalTrajectory.policy],trajectory:normalTrajectory.transcript};
const report={schema:'ygo-observable-card-declaration-native/v1',pass:true,checks,sourceHashes,fixtureHashes,binding,freshFactories,observations,browserFixtures,originalNativeBinding:binding,browserHeaderAdaptationRequiresFreshNativeHistoryValidation:true,nativeEngineMocked:false,arbitrarySetupUsed:false,networkUsed:false,ownActionSynthesisPerformed:false,bestDeclarationProven:false,hiddenPopulationCoverageProven:false,universalCertified:false,scope:'EXPLICIT_FIXED_CARD_DECLARATIONS_ON_TWO_FINITE_NATIVE_ALTERNATIVES_NOT_NAME_QUALITY_OR_ALL_SCALAR_PROMPTS'};
const reportPath=path.join(out,'policy-announce-native-report.json');fs.writeFileSync(reportPath,JSON.stringify(R.encode(report),null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:reportPath}));

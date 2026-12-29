/* Fixed observable policies on explicitly declared native alternatives.
 * Each history is executed from its own original forty-card physical decks;
 * no saved snapshot, private rival choice, or synthetic field is reused. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),S=require('../src/app/universal-core-search.js'),H=require('../src/app/universal-core-history.js'),C=require('../src/app/universal-core-scenario.js'),P=require('../src/app/universal-observable-policy.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),pack=path.join(root,'.cache/universal'),vendor=path.join(root,'src/vendor/ocgcore');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),raw=name=>fs.readFileSync(path.join(pack,name));
const manifest=JSON.parse(raw('manifest.json')),cards=JSON.parse(raw('card-data.json')),scripts=JSON.parse(raw('scripts.json'));
assert.equal(sha(raw('card-data.json')),manifest.cardDataHash);assert.equal(sha(raw('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptMap={...scripts.scriptsMap};for(const[alias,target]of Object.entries(scripts.aliases))scriptMap[alias]=scriptMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const sourceFiles=['src/app/universal-observable-policy.js','src/app/universal-core-runtime.js','src/app/universal-core-decisions.js','src/app/universal-core-search.js','src/app/universal-core-history.js','src/app/universal-core-scenario.js','tests/universal_observable_policy_native.mjs'];
const sourceHashes=Object.fromEntries(sourceFiles.map(name=>[name,sha(fs.readFileSync(path.join(root,name)))]));
let freshFactories=0;const factory=init=>{freshFactories++;return sdk.default({...init,wasmBinary});};
const deps={runtime:R,decisions:D,search:S,history:H,yieldControl:async()=>{}};
const UPSTART=70368879,ASH=14558127,continuous=[94163677,30606547,44656491,3136426];
const zone=(s,p,l)=>s.zones.find(z=>z.controller===p&&z.location===l)?.cards.filter(Boolean)||[];
const flatten=deck=>deck.main.flatMap(row=>Array(row.qty).fill(row.id));
const input=JSON.parse(raw('adversarial-native-report.json')).browserFixtures.ashScenario;
assert.equal(input.openingIds.at(-1),UPSTART);
function options(spec){const scenario=C.create(spec,{cardDataMap:cards.cardDataMap,primaryCards:cards.recordsBySource['cards.cdb'],sdk});return{coreFactory:factory,sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap:scriptMap,spec:scenario.runtimeSpec};}
function choices(snapshot){const e=D.enumerate(snapshot.pendingPrompt,{maxChoices:256,maxWork:10000});assert(e.complete,JSON.stringify(e.stopReasons));return e.choices;}
function declineOrPlace(snapshot){const p=snapshot.pendingPrompt,e=choices(snapshot);if(p.type===16&&!p.forced)return e.find(c=>c.response.index===null);if(p.type===12||p.type===13)return e.find(c=>c.response.yes===false);if(p.type===18||p.type===19)return e[0];return null;}
async function historyFromOriginal(spec){
 const runtimeOptions=options(spec),duel=await R.create(runtimeOptions);let snapshot,activated=0;
 try{
  snapshot=await duel.start();
  for(let i=0;i<80;i++){
   if(activated===continuous.length&&snapshot.pendingPrompt.type===11&&zone(snapshot,0,2).length===1)break;
   let choice;if(snapshot.pendingPrompt.type===11){assert(activated<continuous.length);choice=choices(snapshot).find(c=>c.response.action===5&&c.selectionRefs.some(r=>r.code===continuous[activated]));assert(choice);activated++;}else choice=declineOrPlace(snapshot);
   assert(choice,'Unsupported scripted prefix prompt '+snapshot.pendingPrompt.type);snapshot=await duel.respond(choice.response);
  }
  assert.equal(activated,4);assert.equal(snapshot.pendingPrompt.type,11);assert.equal(zone(snapshot,0,8).length,4);assert.deepEqual(zone(snapshot,0,2).map(c=>c.code),[UPSTART]);
  const history=H.fromTranscript(duel.getTranscript());assert((await R.replay(runtimeOptions,history.transcript)).matches);
  const token=await H.prepare(history,{runtimeOptions},deps);return{spec,runtimeOptions,history,token,snapshot};
 }finally{await duel.destroy();}
}
async function trajectory(world,activate){
 const duel=await R.create(world.runtimeOptions);let snapshot,activated=false;
 try{
  snapshot=await duel.start();snapshot=await H.apply(world.token,duel,{snapshot});
  for(let i=0;i<40;i++){
   if(snapshot.turn.number>1)break;
   let choice;if(snapshot.pendingPrompt.type===11){choice=choices(snapshot).find(c=>activate&&!activated?c.response.action===5&&c.selectionRefs.some(r=>r.code===UPSTART):c.response.action===7);if(activate&&!activated)activated=true;}else choice=declineOrPlace(snapshot);
   assert(choice,'Unsupported scripted continuation prompt '+snapshot.pendingPrompt.type);snapshot=await duel.respond(choice.response);
  }
  assert.equal(snapshot.turn.number,2);assert.equal(activated,activate);const transcript=duel.getTranscript();assert((await R.replay(world.runtimeOptions,transcript)).matches);
  return{transcript,snapshot};
 }finally{await duel.destroy();}
}
const limits={maxNodes:1200,maxResponses:32,maxMs:60000,maxChoices:256,maxWork:10000,maxQueue:1500,maxLines:5};
const checks=[],observations={};async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}
let ashInHand,ashInDeck,activation,passing,result,declineTrajectory;
await check('Two complete physical histories execute independently with identical own and observable public state',async()=>{
 const hand=structuredClone(input),deck=structuredClone(input),at=deck.opponentRemainingDeckIds.findIndex(code=>code!==ASH);assert(at>=0);const replacement=deck.opponentRemainingDeckIds[at];deck.opponentOpeningIds[deck.opponentOpeningIds.indexOf(ASH)]=replacement;deck.opponentRemainingDeckIds[at]=ASH;
 assert.deepEqual(flatten(hand.opponentDeck).sort((a,b)=>a-b),flatten(deck.opponentDeck).sort((a,b)=>a-b));assert(hand.opponentOpeningIds.includes(ASH));assert(!deck.opponentOpeningIds.includes(ASH));assert(deck.opponentRemainingDeckIds.includes(ASH));
 ashInHand=await historyFromOriginal(hand);ashInDeck=await historyFromOriginal(deck);
 for(const world of[ashInHand,ashInDeck]){assert.equal(flatten(world.spec.deck).length,40);assert.equal(flatten(world.spec.opponentDeck).length,40);assert.equal(world.spec.openingIds.length,5);assert.equal(world.spec.opponentOpeningIds.length,5);assert.equal(world.spec.remainingDeckIds.length,35);assert.equal(world.spec.opponentRemainingDeckIds.length,35);assert(!world.runtimeOptions.spec.setupPlacements?.length);}
 assert.deepEqual(ashInHand.runtimeOptions.spec.players[0],ashInDeck.runtimeOptions.spec.players[0]);assert.deepEqual(P.observation(ashInHand.snapshot,0),P.observation(ashInDeck.snapshot,0));
 assert.notDeepEqual(ashInHand.history.transcript,ashInDeck.history.transcript);
 observations.worlds=[ashInHand,ashInDeck].map((w,i)=>({id:i?'ash-in-deck':'ash-in-hand',historyResponses:w.token.responseCount,historyMessages:w.token.descriptor.messageCount,ownHand:zone(w.snapshot,0,2).map(c=>c.code),opponentHandCount:zone(w.snapshot,1,2).length,opponentContainsAshInHand:zone(w.snapshot,1,2).some(c=>c.code===ASH)}));
});
await check('The fixed activation and pass policies are compiled from separately replayed native trajectories',async()=>{
 declineTrajectory=await trajectory(ashInHand,true);const passTrajectory=await trajectory(ashInHand,false);
 assert.equal(zone(declineTrajectory.snapshot,0,2).length,1);assert.equal(declineTrajectory.snapshot.field.players[1].lp,9000);assert(!zone(declineTrajectory.snapshot,1,16).some(c=>c.code===ASH));
 activation=P.compile({id:'activate-upstart',transcript:declineTrajectory.transcript,perspective:0,startResponse:ashInHand.token.responseCount},deps);
 passing=P.compile({id:'pass',transcript:passTrajectory.transcript,perspective:0,startResponse:ashInHand.token.responseCount},deps);
 assert(activation.entries.some(e=>e.action.action===5&&e.action.refs.some(r=>r.code===UPSTART)));assert(passing.entries.every(e=>e.action.action!==5));
 assert.equal(activation.provenance.nativeValidationClaimed,false);assert.equal(activation.provenance.compiledFrom,'UNTRUSTED_TRAJECTORY_REQUIRES_FRESH_NATIVE_EVALUATION');
 observations.compiled={activationEntries:activation.entries.length,passEntries:passing.entries.length,declineTrajectoryResponses:declineTrajectory.transcript.responses.length};
});
const request=extra=>({policies:[activation,passing],worlds:[{id:'ash-in-hand',runtimeOptions:ashInHand.runtimeOptions,context:ashInHand.spec.context,history:ashInHand.history},{id:'ash-in-deck',runtimeOptions:ashInDeck.runtimeOptions,context:ashInDeck.spec.context,history:ashInDeck.history}],perspective:0,goal:'resources',ownTurns:1,limits,...extra});
await check('One fixed action is used for the same observation while every native rival response is minimized in both worlds',async()=>{
 result=await P.evaluate(request(),deps);assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));assert.equal(result.status,'VERIFIED_FIXED_POLICIES_ON_DECLARED_WORLDS');assert(result.coverage.allDeclaredPolicyEvaluationsComplete);assert(result.coverage.bestAmongDeclaredPoliciesProven);assert.equal(result.policies.length,2);assert.equal(result.worldResults.length,4);assert.equal(result.stats.freshReplays,4);
 const act=result.policies.find(p=>p.id==='activate-upstart'),pass=result.policies.find(p=>p.id==='pass');
 assert(act.complete&&pass.complete);assert(act.policyWorstCaseOnDeclaredWorldsProven&&pass.policyWorstCaseOnDeclaredWorldsProven);assert.equal(act.worstWorldId,'ash-in-hand');
 const hand=act.worlds.find(w=>w.id==='ash-in-hand'),deck=act.worlds.find(w=>w.id==='ash-in-deck');assert(hand.tree.nodes.some(n=>n.role==='MIN'&&n.candidateCount===2));assert(hand.tree.nodes.some(n=>n.status==='TERMINAL'&&n.metrics.handCards===0));assert(hand.tree.nodes.some(n=>n.status==='TERMINAL'&&n.metrics.handCards===1));assert.equal(hand.value[3],0);assert.equal(deck.value[3],1);assert.equal(pass.worstValue[3],1);assert.equal(pass.worstValue[1],5);assert.equal(act.worstValue[1],4);
 assert(act.observationConsistency.some(v=>v.worldIds.length===2&&v.action.action===5&&v.action.refs.some(r=>r.code===UPSTART)));assert.equal(result.lines.length,1);assert.equal(result.lines[0].policyId,'activate-upstart');assert.equal(result.lines[0].worldId,'ash-in-hand');assert.equal(result.lines[0].replay.pass,true);assert(result.lines[0].observablePolicyEvaluation.policyWorstCaseOnDeclaredWorldsProven);
 for(const p of result.policies)for(const w of p.worlds){assert(w.complete&&w.valueIsProofBound&&w.tree.complete&&w.tree.valueIsProofBound);assert.equal(w.freshReplay.status,'FRESH_FIXED_POLICY_NATIVE_REPLAY');}
 assert.equal(result.scope.policySynthesisPerformed,false);assert.equal(result.scope.opponentPopulationCoverageProven,false);assert.equal(result.scope.globalAdversarialRobustnessProven,false);assert.equal(result.scope.winRateMeasured,false);assert.equal(result.scope.probabilityModel,null);
 observations.matrix={status:result.status,stats:result.stats,coverage:result.coverage,policyResults:result.policies.map(p=>({id:p.id,worstValue:p.worstValue,worstWorldId:p.worstWorldId,complete:p.complete,worlds:p.worlds.map(w=>({id:w.id,value:w.value,complete:w.complete,nodes:w.tree.nodes.length,terminalNodes:w.tree.nodes.filter(n=>n.status==='TERMINAL').length}))}))};
});
await check('The worst-world principal line is freshly replayable and rejects altered metrics and physical origin',async()=>{
 const line=result.lines[0],count=freshFactories;assert((await S.replay(line,{runtimeOptions:ashInHand.runtimeOptions,context:ashInHand.spec.context,history:ashInHand.history},deps)).pass);assert(freshFactories>count);
 const altered=structuredClone(line);altered.metrics.handCards++;await assert.rejects(()=>S.replay(altered,{runtimeOptions:ashInHand.runtimeOptions,context:ashInHand.spec.context,history:ashInHand.history},deps),e=>e.code==='SEARCH_OUTCOME_MISMATCH');
 await assert.rejects(()=>S.replay(line,{runtimeOptions:ashInDeck.runtimeOptions,context:ashInDeck.spec.context,history:ashInHand.history},deps),e=>e.code==='HISTORY_INITIAL_SPEC_MISMATCH');
});
await check('Native limits and cancellation preserve unknown work and never publish a complete matrix proof',async()=>{
 const limited=await P.evaluate(request({limits:{...limits,maxNodes:1}}),deps);assert(!limited.pass);assert(!limited.coverage.allDeclaredPolicyEvaluationsComplete);assert(limited.coverage.stopReasons.includes('max-nodes'));assert.equal(limited.lines.length,0);
 const controller=new AbortController(),cancelled=await P.evaluate(request({signal:controller.signal,onProgress(){controller.abort();}}),deps);assert.equal(cancelled.status,'CANCELLED');assert(!cancelled.pass);assert.equal(cancelled.lines.length,0);assert(!cancelled.coverage.bestAmongDeclaredPoliciesProven);
 const bad=structuredClone(ashInHand.history);bad.transcript.snapshots.at(-1).field.players[0].lp++;
 const tampered=await P.evaluate(request({worlds:[{id:'tampered',runtimeOptions:ashInHand.runtimeOptions,context:ashInHand.spec.context,history:bad}]}),deps);assert(!tampered.pass);assert.equal(tampered.lines.length,0);assert(tampered.coverage.gaps.some(g=>g.code==='HISTORY_REPLAY_MISMATCH'));
 observations.limited={status:limited.status,coverage:limited.coverage};
});
for(const[name,hash]of Object.entries(sourceHashes))assert.equal(sha(fs.readFileSync(path.join(root,name))),hash,'A tested source changed during execution: '+name);
const browserFixtures={worlds:[{id:'ash-in-hand',spec:ashInHand.spec,history:ashInHand.history},{id:'ash-in-deck',spec:ashInDeck.spec,history:ashInDeck.history}],policies:[activation,passing],activationTrajectory:declineTrajectory.transcript,originalNativeBinding:binding,browserHeaderAdaptationRequiresFreshNativeHistoryValidation:true};
const report={schema:'ygo-observable-policy-native-regressions/v1',pass:true,checks,sourceHashes,binding,bindingScope:'NODE_SDK_NATIVE_EXECUTION_BROWSER_REQUIRES_FRESH_REPLAY_WITH_BROWSER_BINDING',assetManifestSha256:sha(raw('manifest.json')),cardDataCommit:manifest.cardDataCommit,freshFactories,nativeEngineMocked:false,networkUsed:false,scenariosAreTournamentDecks:false,arbitrarySetupUsed:false,scope:'TWO_FIXED_POLICIES_TWO_EXPLICIT_FINITE_ALTERNATIVE_PHYSICAL_HISTORIES_NO_POPULATION_OR_GENERAL_ROBUSTNESS_CLAIM',policySynthesisPerformed:false,hiddenPopulationCoverageProven:false,globalAdversarialRobustnessProven:false,winRateMeasured:false,observations,browserFixtures,universalCertified:false};
fs.writeFileSync(path.join(pack,'observable-policy-native-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:'.cache/universal/observable-policy-native-report.json'}));

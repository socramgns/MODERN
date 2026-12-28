/* Fully declared 40-card native AND/OR regressions. Prefixes are executed from
 * initial decks; no field placements or card effects are mocked. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),S=require('../src/app/universal-core-search.js'),H=require('../src/app/universal-core-history.js'),C=require('../src/app/universal-core-scenario.js'),A=require('../src/app/universal-core-adversarial.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),pack=path.join(root,'.cache/universal'),vendor=path.join(root,'src/vendor/ocgcore');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),raw=name=>fs.readFileSync(path.join(pack,name));
const manifest=JSON.parse(raw('manifest.json')),cards=JSON.parse(raw('card-data.json')),scripts=JSON.parse(raw('scripts.json'));
assert.equal(sha(raw('card-data.json')),manifest.cardDataHash);assert.equal(sha(raw('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptMap={...scripts.scriptsMap};for(const[alias,target]of Object.entries(scripts.aliases))scriptMap[alias]=scriptMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
let freshFactories=0;const factory=init=>{freshFactories++;return sdk.default({...init,wasmBinary});};
const zone=(s,p,l)=>s.zones.find(z=>z.controller===p&&z.location===l)?.cards.filter(Boolean)||[];
const known=new Set(JSON.parse(fs.readFileSync(path.join(root,'src/data/cards.json'),'utf8')).map(row=>row[0]));
const normals=Object.entries(cards.recordsBySource['cards.cdb']).filter(([code,row])=>row.data.type===17&&row.data.level>=7&&row.data.alias===0&&(row.sourceTags.ot&2)&&known.has(Number(code))).map(([code])=>Number(code)).slice(0,13);
assert.equal(normals.length,13);
const SPARK=76103675,UPSTART=70368879,ASH=14558127,continuous=[94163677,30606547,44656491,3136426];
const flatten=deck=>deck.main.flatMap(row=>Array(row.qty).fill(row.id));
function input(last){
 const deck={main:[...continuous,last].map(id=>({id,qty:1})).concat(normals.slice(0,12).map((id,i)=>({id,qty:i===11?2:3}))),extra:[],side:[]};
 const opponentDeck={main:[{id:ASH,qty:1},...normals.map(id=>({id,qty:3}))],extra:[],side:[]};
 const openingIds=[...continuous,last],opponentOpeningIds=[ASH,...normals.slice(0,4)],remainingDeckIds=flatten(deck),opponentRemainingDeckIds=flatten(opponentDeck);
 for(const id of openingIds)remainingDeckIds.splice(remainingDeckIds.indexOf(id),1);
 for(const id of opponentOpeningIds)opponentRemainingDeckIds.splice(opponentRemainingDeckIds.indexOf(id),1);
 return{deck,openingIds,remainingDeckIds,opponentDeck,opponentOpeningIds,opponentRemainingDeckIds,context:{format:'tcg',goingSecond:false,opponentPolicy:'PASS',nativeOpponentPolicy:'explore-declared',nativeOwnTurns:1,nativeAdversarial:true,seed:'native-adversarial-376-'+last}};
}
function options(spec){const scenario=C.create(spec,{cardDataMap:cards.cardDataMap,primaryCards:cards.recordsBySource['cards.cdb'],sdk});return{coreFactory:factory,sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap:scriptMap,spec:scenario.runtimeSpec};}
const deps={runtime:R,decisions:D,search:S,history:H,yieldControl:async()=>{}};
const enumerate=s=>{const e=D.enumerate(s.pendingPrompt,{maxChoices:256,maxWork:10000});assert(e.complete,JSON.stringify(e.stopReasons));return e.choices;};
async function prefix(spec){
 const runtimeOptions=options(spec),duel=await R.create(runtimeOptions);let snapshot;
 try{
  snapshot=await duel.start();let activated=0;
  for(let i=0;i<80;i++){
   if(activated===continuous.length&&snapshot.pendingPrompt.type===11&&zone(snapshot,0,2).length===1)break;
   const choices=enumerate(snapshot),prompt=snapshot.pendingPrompt;let choice;
   if(prompt.type===11){assert(activated<continuous.length,'Unexpected idle before the sole remaining card');choice=choices.find(c=>c.response.action===5&&c.selectionRefs.some(r=>r.code===continuous[activated]));assert(choice,'Native continuous spell activation missing');activated++;}
   else if(prompt.type===16&&!prompt.forced)choice=choices.find(c=>c.response.index===null);
   else if(prompt.type===12)choice=choices.find(c=>c.response.yes===false);
   else choice=choices[0];
   assert(choice);snapshot=await duel.respond(choice.response);
  }
  assert.equal(activated,4);assert.equal(snapshot.pendingPrompt.type,11);assert.equal(zone(snapshot,0,2).length,1);assert.equal(zone(snapshot,0,2)[0].code,spec.openingIds[4]);assert.equal(snapshot.pendingPrompt.shuffle,false);
  const history=H.fromTranscript(duel.getTranscript());assert((await R.replay(runtimeOptions,history.transcript)).matches);const token=await H.prepare(history,{runtimeOptions},deps);assert.equal(token.responseCount,history.transcript.responses.length);
  return{spec,history,runtimeOptions,snapshot,token};
 }finally{await duel.destroy();}
}
const limits={maxNodes:1200,maxResponses:32,maxMs:30000,maxChoices:256,maxWork:10000,maxQueue:1500,maxLines:1};
async function find(f,goal='damage',extra={}){return A.search({runtimeOptions:f.runtimeOptions,history:f.history,context:f.spec.context,perspective:0,ownTurns:1,goal,opponentPolicy:'explore-declared',opponentDeclared:true,limits,...extra},deps);}
const checks=[],observations={};let spark,ash,sparkResult,ashResult;
async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}
await check('Both physical forty-card scenarios reach a legal one-card native history without setup',async()=>{
 spark=await prefix(input(SPARK));ash=await prefix(input(UPSTART));
 for(const f of[spark,ash]){assert.equal(flatten(f.spec.deck).length,40);assert.equal(flatten(f.spec.opponentDeck).length,40);assert.equal(f.spec.openingIds.length,5);assert.equal(f.spec.remainingDeckIds.length,35);assert.equal(zone(f.snapshot,0,8).length,4);assert.equal(f.snapshot.turn.number,1);}
 observations.histories=[spark,ash].map(f=>({responseCount:f.token.responseCount,messageCount:f.token.descriptor.messageCount,ownLP:f.snapshot.field.players[0].lp,opponentLP:f.snapshot.field.players[1].lp,remainingOwnHand:zone(f.snapshot,0,2).map(c=>c.code)}));
});
await check('A complete native tree selects fresh Sparks damage after the verified prefix',async()=>{
 sparkResult=await find(spark);fs.writeFileSync(path.join(pack,'adversarial-spark-diagnostic.json'),JSON.stringify(sparkResult));assert(sparkResult.pass,JSON.stringify({status:sparkResult.status,coverage:sparkResult.coverage,stats:sparkResult.stats}));assert.equal(sparkResult.status,'VERIFIED_DECLARED_MINIMAX');assert(sparkResult.tree.complete&&sparkResult.scope.scopedMinimaxProven);assert.equal(sparkResult.lines.length,1);const line=sparkResult.lines[0];assert.equal(line.metrics.damageToOpponent,200);assert.equal(line.metrics.opponentLPReduction,200);assert(line.decisions.slice(line.historyResponseCount).some(d=>d.promptType===11&&d.response.action===5&&d.selectionRefs.some(r=>r.code===SPARK)));assert.equal(line.replay.pass,true);assert.equal(sparkResult.scope.adversarialRobustnessProven,false);assert.equal(sparkResult.scope.hiddenInformationPolicySupported,false);assert.equal(sparkResult.coverage.globalOptimalityProven,false);
 observations.sparks={status:sparkResult.status,nodes:sparkResult.stats.nodes,terminalNodes:sparkResult.stats.terminalNodes,value:sparkResult.tree.value,complete:sparkResult.tree.complete,coverage:sparkResult.coverage};
});
await check('The selected native principal line receives another replay and rejects altered observed metrics',async()=>{
 const line=sparkResult.lines[0],before=freshFactories;assert((await S.replay(line,{runtimeOptions:spark.runtimeOptions,history:spark.history,context:spark.spec.context},deps)).pass);assert(freshFactories>before);const forged=structuredClone(line);forged.metrics.damageToOpponent+=200;await assert.rejects(()=>S.replay(forged,{runtimeOptions:spark.runtimeOptions,history:spark.history,context:spark.spec.context},deps),e=>e.code==='SEARCH_OUTCOME_MISMATCH');
});
await check('The real declared Ash response pays its discard and negates the sole Upstart draw',async()=>{
 const duel=await R.create(ash.runtimeOptions);try{
  let snapshot=await duel.start();snapshot=await H.apply(ash.token,duel,{snapshot});let activated=false,negated=false,ashPrompt=null;
  for(let i=0;i<32;i++){
   const prompt=snapshot.pendingPrompt,choices=enumerate(snapshot);let choice;
   if(!activated&&prompt.type===11){choice=choices.find(c=>c.response.action===5&&c.selectionRefs.some(r=>r.code===UPSTART));activated=true;}
   else if(prompt.type===16&&prompt.player===1&&prompt.selects.some(c=>c.code===ASH)){choice=choices.find(c=>c.selectionRefs.some(r=>r.code===ASH)&&Number.isInteger(c.response.index));assert(choice);negated=true;ashPrompt=R.encode(prompt);}
   else if(prompt.type===16&&!prompt.forced)choice=choices.find(c=>c.response.index===null);
   else if(prompt.type===12)choice=choices.find(c=>c.response.yes===false);
   else choice=choices[0];
   assert(choice);snapshot=await duel.respond(choice.response);
   if(negated&&snapshot.pendingPrompt.type===11)break;
  }
  assert(activated&&negated);assert.equal(zone(snapshot,0,2).length,0);assert(zone(snapshot,1,16).some(c=>c.code===ASH));assert(zone(snapshot,0,16).some(c=>c.code===UPSTART));assert.equal(snapshot.field.players[1].lp,ash.snapshot.field.players[1].lp);assert((await R.replay(ash.runtimeOptions,duel.getTranscript())).matches);observations.actualAsh={prompt:ashPrompt,ownHandAfterNegation:0,ashPaidAsDiscard:true,opponentLP:snapshot.field.players[1].lp};
 }finally{await duel.destroy();}
});
await check('The full native rival tree prefers the pass-only resource policy instead of assuming Ash passes',async()=>{
 ashResult=await find(ash,'resources');assert(ashResult.pass,JSON.stringify({status:ashResult.status,coverage:ashResult.coverage,stats:ashResult.stats}));assert(ashResult.tree.complete&&ashResult.scope.scopedMinimaxProven);assert.equal(ashResult.status,'ADVERSARIAL_PASS_ONLY_VALUE');assert.equal(ashResult.lines.length,0);assert(ashResult.tree.nodes.some(n=>n.role==='MIN'&&n.promptType===16&&n.candidateCount===2));assert(ashResult.tree.nodes.some(n=>n.status==='TERMINAL'&&n.metrics.handCards===0));assert(ashResult.tree.nodes.some(n=>n.status==='TERMINAL'&&n.metrics.handCards===1));assert.equal(ashResult.stats.freshPrincipalReplays,1);observations.ash={status:ashResult.status,nodes:ashResult.stats.nodes,terminalNodes:ashResult.stats.terminalNodes,value:ashResult.tree.value,complete:ashResult.tree.complete,coverage:ashResult.coverage};
});
await check('A native node budget preserves unknown branches without a minimax proof',async()=>{
 const limited=await find(spark,'damage',{limits:{...limits,maxNodes:1}});assert.equal(limited.scope.scopedMinimaxProven,false);assert.equal(limited.tree.complete,false);assert.equal(limited.tree.valueIsProofBound,false);assert(limited.coverage.stopReasons.includes('max-nodes'));observations.limited={status:limited.status,coverage:limited.coverage};
});
await check('A changed prior native history and cancellation cannot publish principal lines',async()=>{
 const tampered=structuredClone(spark.history);tampered.transcript.snapshots.at(-1).field.players[0].lp+=100;
 const rejected=await find({...spark,history:tampered});assert.equal(rejected.pass,false);assert.equal(rejected.lines.length,0);assert.equal(rejected.scope.scopedMinimaxProven,false);
 const controller=new AbortController();const cancelled=await find(spark,'damage',{signal:controller.signal,onProgress(){controller.abort();}});assert.equal(cancelled.status,'CANCELLED');assert.equal(cancelled.lines.length,0);assert.equal(cancelled.scope.scopedMinimaxProven,false);
});
const sourceFiles=['src/app/universal-core-runtime.js','src/app/universal-core-decisions.js','src/app/universal-core-search.js','src/app/universal-core-history.js','src/app/universal-core-scenario.js','src/app/universal-core-adversarial.js','tests/universal_core_adversarial_native.mjs'];
const report={schema:'ygo-native-adversarial-regressions/v1',pass:true,checks,freshFactories,binding,cardDataCommit:manifest.cardDataCommit,sourceHashes:Object.fromEntries(sourceFiles.map(name=>[name,sha(fs.readFileSync(path.join(root,name)))])),nativeEngineMocked:false,networkUsed:false,scenariosAreTournamentDecks:false,arbitrarySetupUsed:false,scope:'TWO_DECLARED_FINITE_FIRST_OWN_TURN_HISTORIES_NOT_HIDDEN_INFORMATION_OR_GENERAL_STRATEGY',observations,browserFixtures:{scenario:spark.spec,history:spark.history,ashScenario:ash.spec,ashHistory:ash.history,originalNativeBinding:binding,browserHeaderAdaptationRequiresFreshNativeHistoryValidation:true},universalCertified:false};
fs.writeFileSync(path.join(pack,'adversarial-native-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:'.cache/universal/adversarial-native-report.json'}));

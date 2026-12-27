/* Actual native history continuations. These are explicit protocol fixtures,
 * not tournament decks or a certificate for every card interaction. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),H=require('../src/app/universal-core-history.js'),S=require('../src/app/universal-core-search.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),packs=path.join(root,'.cache/universal'),vendor=path.join(root,'src/vendor/ocgcore');
const sha=body=>crypto.createHash('sha256').update(body).digest('hex'),raw=name=>fs.readFileSync(path.join(packs,name));
const moduleSources=Object.fromEntries(['universal-core-history.js','universal-core-search.js','universal-core-runtime.js'].map(name=>[name,sha(fs.readFileSync(path.join(root,'src/app',name)))])),testSourceSha256=sha(fs.readFileSync(fileURLToPath(import.meta.url)));
const manifest=JSON.parse(raw('manifest.json')),cards=JSON.parse(raw('card-data.json')),scripts=JSON.parse(raw('scripts.json'));
assert.equal(sha(raw('card-data.json')),manifest.cardDataHash);assert.equal(sha(raw('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptsMap={...scripts.scriptsMap};for(const [alias,target]of Object.entries(scripts.aliases))scriptsMap[alias]=scriptsMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm')),readyCore=await sdk.default({sync:true,wasmBinary});
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
let freshFactories=0;const factory=init=>{freshFactories++;return sdk.default({...init,wasmBinary});};
const empty={initialHand:[],remainingDeck:[],extraDeck:[]},team=drawCountPerTurn=>({startingLP:8000,startingDrawCount:0,drawCountPerTurn});
const spec=(players,draws=[0,0])=>({seed:['1','2','3','4'],flags:String(sdk.OcgDuelMode.MODE_MR5|sdk.OcgDuelMode.TCG_SEGOC_NONPUBLIC|sdk.OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER),team1:team(draws[0]),team2:team(draws[1]),players});
const options=value=>({coreFactory:factory,sdk,wasmBinary,readyCore,binding,cardDataMap:cards.cardDataMap,scriptsMap,spec:value});
const zone=(snapshot,player,location)=>snapshot.zones.find(z=>z.controller===player&&z.location===location).cards.filter(Boolean);
const enumeration=snapshot=>D.enumerate(snapshot.pendingPrompt,{cardPool:Object.keys(cards.cardDataMap).map(Number),cardPoolComplete:true,maxChoices:256,maxWork:20000});
function pass(snapshot,e){
 const p=snapshot.pendingPrompt;
 if(p.type===11)return e.choices.find(c=>c.response.action===7);
 if(p.type===10)return e.choices.find(c=>c.response.action===3);
 if(p.type===16)return e.choices.find(c=>c.response.index===null);
 if(p.type===12||p.type===13)return e.choices.find(c=>c.response.yes===false);
 return e.choices[0];
}
async function record(runtimeOptions,choose,done){
 const initial={...runtimeOptions};delete initial.readyCore;
 const instance=await R.create(initial);
 try{let snapshot=await instance.start();for(let step=0;step<128&&!done(snapshot,instance.getTranscript());step++){
  const e=enumeration(snapshot);assert(!e.unsupportedPrompt&&e.choices.length,'A fixture prompt must be representable');const choice=choose(snapshot,e,instance.getTranscript());assert(choice,'Missing declared fixture response for prompt '+snapshot.pendingPrompt.type);snapshot=await instance.respond(choice.response);
 }assert(done(snapshot,instance.getTranscript()),'The exact native prefix must reach its declared pause');return{packet:H.fromTranscript(instance.getTranscript()),snapshot};}finally{await instance.destroy();}
}
async function find(runtimeOptions,packet,perspective,turns=1){
 const context={format:'tcg',nativeOwnTurns:turns,fixture:'VERIFIED_NATIVE_HISTORY_CONTINUATION'};
 const result=await S.search({runtimeOptions,history:packet,perspective,ownTurns:turns,context,goal:'resources',opponentPolicy:'pass-optional',limits:{maxNodes:280,maxResponses:40*turns,maxMs:10000*turns,maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5}},{runtime:R,decisions:D,history:H,yieldControl:async()=>{}});
 return{result,context};
}
const deps={runtime:R,decisions:D,history:H},checks=[],observations={},filter=process.env.YGO_HISTORY_NATIVE_FILTER||'';
async function check(name,work){if(filter&&!name.includes(filter))return;await work();checks.push(name);console.log('PASS '+name);}

const rivalOptions=options(spec([{initialHand:[69140098],remainingDeck:[],extraDeck:[]},{initialHand:[69140098,69140098],remainingDeck:[89631139,89631139,89631139],extraDeck:[]}],[0,1]));
let summoned=false;
const rival=await record(rivalOptions,(s,e)=>{if(!summoned&&s.pendingPrompt.type===11&&s.pendingPrompt.player===0){summoned=true;return e.choices.find(c=>c.response.action===0&&c.selectionRefs.some(ref=>ref.code===69140098));}return pass(s,e);},s=>s.turn.number===2&&s.pendingPrompt.type===11&&s.pendingPrompt.player===1);
let rivalLine,rivalContext;
await check('A verified native rival normal summon remains on the field when the second player starts searching',async()=>{
 assert(zone(rival.snapshot,0,4).some(card=>card.code===69140098));const before=freshFactories,token=await H.prepare(rival.packet,{runtimeOptions:rivalOptions},deps);assert.equal(freshFactories,before+1);assert.equal(token.snapshot.turn.number,2);
 const{result,context}=await find(rivalOptions,rival.packet,1);assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));rivalContext=context;rivalLine=result.lines.find(line=>line.decisions.slice(line.historyResponseCount).some(d=>d.player===1&&d.promptType===11&&d.response.action===0));assert(rivalLine);
 assert.equal(rivalLine.firstOwnTurn,2);assert.equal(rivalLine.lastOwnTurnNumber,2);assert.equal(rivalLine.snapshots.at(-1).turn.number,3);assert.equal(rivalLine.historyResponseCount,rival.packet.transcript.responses.length);
 const start=R.decode(rivalLine.snapshots[rivalLine.historyResponseCount+1]);assert(zone(start,0,4).some(card=>card.code===69140098));assert(rivalLine.decisions.slice(0,rivalLine.historyResponseCount).every(d=>d.historyApplied===true));assert(rivalLine.decisions.slice(rivalLine.historyResponseCount).every(d=>!d.warmupPolicyApplied));
 const count=freshFactories;assert((await S.replay(rivalLine,{runtimeOptions:rivalOptions,history:rival.packet,context},deps)).pass);assert.equal(freshFactories,count+2);
 observations.rivalTurn={nativeSummonVerified:true,resumeTurn:2,opponentMonster:69140098,lines:result.lines.length,historyResponses:rivalLine.historyResponseCount,nodes:result.stats.nodes,stopReasons:result.coverage.stopReasons};
});
await check('Later verified histories continue from the next real own turn and preserve both native fields',async()=>{
 if(!rivalLine){const found=await find(rivalOptions,rival.packet,1);rivalLine=found.result.lines.find(line=>line.decisions.slice(line.historyResponseCount).some(d=>d.player===1&&d.promptType===11&&d.response.action===0));assert(rivalLine);}
 const history=H.fromTranscript(rivalLine.transcript),{result,context}=await find(rivalOptions,history,1);assert(result.pass,JSON.stringify({status:result.status,stats:result.stats,coverage:result.coverage}));const line=result.lines[0];assert.equal(line.firstOwnTurn,4);assert.equal(line.lastOwnTurnNumber,4);assert.equal(line.snapshots.at(-1).turn.number,5);
 const before=R.decode(line.snapshots[line.historyResponseCount+1]);assert(zone(before,0,4).some(c=>c.code===69140098));assert(zone(before,1,4).some(c=>c.code===69140098));assert((await S.replay(line,{runtimeOptions:rivalOptions,history,context},deps)).pass);
 observations.laterHistory={resumeTurn:3,firstOwnTurn:4,lastOwnTurn:4,terminalTurn:5};
});
await check('Two own turns from a verified prior field follow native turns two and four',async()=>{
 const{result,context}=await find(rivalOptions,rival.packet,1,2);assert(result.pass,JSON.stringify({status:result.status,stats:result.stats,coverage:result.coverage}));const line=result.lines[0];assert.equal(line.firstOwnTurn,2);assert.equal(line.lastOwnTurnNumber,4);assert.equal(line.snapshots.at(-1).turn.number,5);assert.equal(line.ownTurns,2);assert((await S.replay(line,{runtimeOptions:rivalOptions,history:rival.packet,context},deps)).pass);
});
const spentOptions=options(spec([{initialHand:[69140098,69140098],remainingDeck:[],extraDeck:[]},empty]));let normalUsed=false;
const spent=await record(spentOptions,(s,e)=>{if(!normalUsed&&s.pendingPrompt.type===11){normalUsed=true;return e.choices.find(c=>c.response.action===0);}return pass(s,e);},s=>normalUsed&&s.pendingPrompt.type===11&&zone(s,0,4).length===1);
await check('A normal summon spent in the recorded own turn cannot be used again after resuming',async()=>{
 assert.equal(spent.snapshot.pendingPrompt.summons.length,0);assert.equal(spent.snapshot.pendingPrompt.monster_sets.length,0);const{result}=await find(spentOptions,spent.packet,0);assert.equal(result.pass,false);assert.equal(result.lines.length,0);assert(result.stats.skippedNoPlayOutcomes>0);observations.spentNormalSummon={nativeNormalSummonAlreadyUsed:true,remainingPhysicalMonster:69140098,recommendedLines:0,skippedTerminalOutcomes:result.stats.skippedNoPlayOutcomes};
});
const secretsOptions=options(spec([{initialHand:[89739383,89739383],remainingDeck:[25123082,25123082],extraDeck:[]},empty]));let secretsActivated=false;
const secrets=await record(secretsOptions,(s,e)=>{
 if(!secretsActivated&&s.pendingPrompt.type===11){secretsActivated=true;return e.choices.find(c=>c.response.action===5&&c.selectionRefs.some(ref=>ref.code===89739383));}
 if(s.pendingPrompt.type===15)return e.choices.find(c=>c.selectionRefs.some(ref=>ref.code===25123082));
 return pass(s,e);
},s=>secretsActivated&&s.pendingPrompt.type===11&&zone(s,0,16).some(c=>c.code===89739383)&&zone(s,0,2).some(c=>c.code===25123082));
await check('An activated once-per-turn Spellbook restriction survives full native history reconstruction',async()=>{
 assert(!secrets.snapshot.pendingPrompt.activates.some(c=>c.code===89739383));const token=await H.prepare(secrets.packet,{runtimeOptions:secretsOptions},deps);assert(!token.snapshot.pendingPrompt.activates.some(c=>c.code===89739383));
 const{result,context}=await find(secretsOptions,secrets.packet,0);assert(result.pass,JSON.stringify({status:result.status,stats:result.stats}));for(const line of result.lines)assert(!line.decisions.slice(line.historyResponseCount).some(d=>d.promptType===11&&d.response.action===5&&d.selectionRefs.some(ref=>ref.code===89739383)));assert((await S.replay(result.lines[0],{runtimeOptions:secretsOptions,history:secrets.packet,context},deps)).pass);
 observations.oncePerTurnEffect={card:89739383,activationInHistory:true,secondCopyInHand:true,reofferedInSameNativeTurn:false};
});
const messengerOptions=options(spec([{initialHand:[44656491],remainingDeck:[89631139,89631139,89631139],extraDeck:[]},empty],[1,0]));let messengerActivated=false;
const messenger=await record(messengerOptions,(s,e)=>{if(!messengerActivated&&s.pendingPrompt.type===11){messengerActivated=true;return e.choices.find(c=>c.response.action===5&&c.selectionRefs.some(ref=>ref.code===44656491));}return pass(s,e);},s=>s.turn.number===3&&s.pendingPrompt.type===13&&s.pendingPrompt.player===0);
await check('A resumed native YESNO response type three pays Messenger upkeep and is a genuine continuation',async()=>{
 const offered=enumeration(messenger.snapshot);assert(offered.choices.some(c=>c.response.type===3&&c.response.yes===true));const{result,context}=await find(messengerOptions,messenger.packet,0);assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));const line=result.lines.find(l=>l.decisions.slice(l.historyResponseCount).some(d=>d.promptType===13&&d.response.type===3&&d.response.yes===true));assert(line);assert.equal(line.firstOwnTurn,3);assert.equal(line.lastOwnTurnNumber,3);assert.equal(line.snapshots.at(-1).turn.number,4);assert.equal(line.metrics.ownLP,7900);assert(zone(R.decode(line.snapshots.at(-1)),0,8).some(c=>c.code===44656491));assert((await S.replay(line,{runtimeOptions:messengerOptions,history:messenger.packet,context},deps)).pass);
 observations.messengerUpkeep={nativePrompt:13,responseType:3,historyLP:8000,continuationLP:7900,continuousEffectStillPresent:true};
});
const sparksOptions=options(spec([{initialHand:[76103675,76103675],remainingDeck:[],extraDeck:[]},empty]));let sparksActivated=false;
const sparks=await record(sparksOptions,(s,e)=>{if(!sparksActivated&&s.pendingPrompt.type===11){sparksActivated=true;return e.choices.find(c=>c.response.action===5&&c.selectionRefs.some(ref=>ref.code===76103675));}return pass(s,e);},s=>sparksActivated&&s.pendingPrompt.type===11&&s.field.players[1].lp===7800&&zone(s,0,16).some(c=>c.code===76103675));
await check('Continuation damage and LP reduction exclude the damage already present in verified history',async()=>{
 const{result,context}=await find(sparksOptions,sparks.packet,0);assert(result.pass,JSON.stringify({status:result.status,stats:result.stats}));const line=result.lines.find(l=>l.decisions.slice(l.historyResponseCount).some(d=>d.promptType===11&&d.response.action===5&&d.selectionRefs.some(ref=>ref.code===76103675)));assert(line);assert.equal(sparks.snapshot.field.players[1].lp,7800);assert.equal(line.metrics.opponentLP,7600);assert.equal(line.metrics.damageToOpponent,200);assert.equal(line.metrics.opponentLPReduction,200);assert.equal(line.transcript.messages.filter(m=>m.type===91&&m.player===1).reduce((n,m)=>n+m.amount,0),400);assert.equal(result.scope.damageIncludesPriorHistory,false);assert((await S.replay(line,{runtimeOptions:sparksOptions,history:sparks.packet,context},deps)).pass);
 observations.damageBaseline={historyOpponentLP:7800,finalOpponentLP:7600,totalNativeDamage:400,recommendedContinuationDamage:200,recommendedContinuationLPReduction:200};
});
await check('Changed native costs, prior fields, resource bindings and initial physical cards are rejected',async()=>{
 const field=structuredClone(rival.packet);field.transcript.snapshots.at(-1).zones.find(z=>z.controller===0&&z.location===4).cards[0].attack=9000;await assert.rejects(()=>H.prepare(field,{runtimeOptions:rivalOptions},deps),e=>e.code==='HISTORY_REPLAY_MISMATCH');
 const cost=structuredClone(messenger.packet);cost.transcript.snapshots.at(-1).field.players[0].lp=1;await assert.rejects(()=>H.prepare(cost,{runtimeOptions:messengerOptions},deps),e=>e.code==='HISTORY_REPLAY_MISMATCH');
 await assert.rejects(()=>H.prepare(rival.packet,{runtimeOptions:{...rivalOptions,binding:{...binding,scriptsCommit:'0'.repeat(40)}}},deps),e=>e.code==='HISTORY_BINDING_MISMATCH');
 const initial=structuredClone(rivalOptions.spec);initial.players[1].initialHand[0]=89631139;await assert.rejects(()=>H.prepare(rival.packet,{runtimeOptions:{...rivalOptions,spec:initial}},deps),e=>e.code==='HISTORY_INITIAL_SPEC_MISMATCH');
});
await check('A changed recorded response or transcript descriptor cannot masquerade as a verified continuation',async()=>{
 const found=rivalLine?{result:{lines:[rivalLine]},context:rivalContext}:await find(rivalOptions,rival.packet,1),line=found.result.lines[0];const changed=structuredClone(line);changed.verifiedHistory.responseCount++;
 await assert.rejects(()=>S.replay(changed,{runtimeOptions:rivalOptions,history:rival.packet,context:line.context},deps),e=>e.code==='SEARCH_HISTORY_MISMATCH');
 const old=structuredClone(rival.packet);old.transcript.responses.find(r=>r.type===1&&r.action===0).action=4;await assert.rejects(()=>H.prepare(old,{runtimeOptions:rivalOptions},deps));
});
for(const[name,hash]of Object.entries(moduleSources))assert.equal(sha(fs.readFileSync(path.join(root,'src/app',name))),hash,'A tested module changed during native history execution');assert.equal(sha(fs.readFileSync(fileURLToPath(import.meta.url))),testSourceSha256,'The test changed during execution');
const report={schema:'ygo-native-history-native-tests/v1',pass:true,checks,observations,binding,assetManifestSha256:sha(raw('manifest.json')),moduleSources,testSourceSha256,freshFactories,nativeEngineMocked:false,fixturesAreTournamentDecks:false,universalCertified:false,globalOptimalityProven:false,scenarioFilter:filter||null};
const reportPath=path.join(root,'.cache/universal/history-native'+(filter?'-filtered':'')+'-report.json');fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:reportPath}));

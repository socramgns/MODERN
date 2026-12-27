/* Actual multi-turn core regressions. These small protocol fixtures are not
 * tournament deck lists; physical construction is validated separately. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),S=require('../src/app/universal-core-search.js'),C=require('../src/app/universal-core-scenario.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),pack=path.resolve(process.env.YGO_UNIVERSAL_PACK_DIR||path.join(root,'.cache/universal')),vendor=path.join(root,'src/vendor/ocgcore');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),raw=name=>fs.readFileSync(path.join(pack,name));
const manifest=JSON.parse(raw('manifest.json')),cards=JSON.parse(raw('card-data.json')),scripts=JSON.parse(raw('scripts.json'));
assert.equal(sha(raw('card-data.json')),manifest.cardDataHash);assert.equal(sha(raw('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptMap={...scripts.scriptsMap};for(const [alias,target]of Object.entries(scripts.aliases))scriptMap[alias]=scriptMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const team=drawCountPerTurn=>({startingLP:8000,startingDrawCount:0,drawCountPerTurn}),empty={initialHand:[],remainingDeck:[],extraDeck:[]};
const spec=(players,draws=[1,0])=>({seed:['1','2','3','4'],flags:String(sdk.OcgDuelMode.MODE_MR5|sdk.OcgDuelMode.TCG_SEGOC_NONPUBLIC|sdk.OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER),team1:team(draws[0]),team2:team(draws[1]),players,setupPlacements:[]});
let freshFactories=0;const factory=init=>{freshFactories++;return sdk.default({...init,wasmBinary});};
const options=value=>({coreFactory:factory,sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap:scriptMap,spec:value});
const zone=(s,p,l)=>s.zones.find(z=>z.controller===p&&z.location===l).cards.filter(Boolean);
const checks=[],observations={},testFilter=process.env.YGO_HORIZON_TEST_FILTER||'';
async function check(name,work){if(testFilter&&!name.includes(testFilter))return;await work();checks.push(name);console.log('PASS '+name);}
async function find(request){const readyCore=await sdk.default({sync:true,wasmBinary});return S.search({...request,runtimeOptions:{...request.runtimeOptions,readyCore},limits:{maxNodes:600,maxResponses:64,maxMs:18000,maxChoices:128,maxWork:10000,maxQueue:2000,maxLines:5}},{runtime:R,decisions:D,yieldControl:async()=>{}});}
const known=new Set(JSON.parse(fs.readFileSync(path.join(root,'src/data/cards.json'),'utf8')).map(row=>row[0]));
const declaredNormals=Object.entries(cards.recordsBySource['cards.cdb']).filter(([code,row])=>row.data.type===17&&row.data.level>=7&&row.data.alias===0&&(row.sourceTags.ot&2)&&known.has(Number(code))).map(([code])=>Number(code));
function declaredDeck(special){
 const normals=declaredNormals.slice(0,12),deck={main:[{id:special,qty:1},{id:69140098,qty:3},...normals.map(id=>({id,qty:3}))],extra:[],side:[]},openingIds=[special,...normals.slice(0,4)],remainingDeckIds=deck.main.flatMap(row=>Array(row.qty).fill(row.id));
 for(const id of openingIds)remainingDeckIds.splice(remainingDeckIds.indexOf(id),1);
 remainingDeckIds.splice(remainingDeckIds.indexOf(69140098),1);remainingDeckIds.unshift(69140098);
 return{deck,openingIds,remainingDeckIds,context:{format:'tcg',opponentPolicy:'PASS'}};
}
async function findDeclared(input){
 const mapped=C.create(input,{cardDataMap:cards.cardDataMap,primaryCards:cards.recordsBySource['cards.cdb'],sdk}),runtimeOptions=options(mapped.runtimeSpec),readyCore=await sdk.default({sync:true,wasmBinary});
 const result=await S.search({runtimeOptions:{...runtimeOptions,readyCore},context:input.context,perspective:mapped.perspective,ownTurns:mapped.ownTurns,opponentPolicy:mapped.opponentPolicy,goal:'resources',limits:{maxNodes:500,maxResponses:80,maxMs:18000,maxChoices:256,maxWork:20000,maxQueue:2500,maxLines:5}},{runtime:R,decisions:D,yieldControl:async()=>{}});
 return{result,runtimeOptions};
}
let paidLine,paidOptions,paidContext;
await check('Two own turns preserve a continuous effect, draw the actual next card and pay its native upkeep',async()=>{
 paidOptions=options(spec([{initialHand:[44656491],remainingDeck:[69140098,89631139,89631139,89631139],extraDeck:[]},empty]));paidContext={format:'tcg',nativeOwnTurns:2,fixture:'NATIVE_MESSENGER_UPKEEP'};
 const result=await find({runtimeOptions:paidOptions,context:paidContext,perspective:0,ownTurns:2,goal:'resources',opponentPolicy:'pass-optional'});
 assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));assert.equal(result.scope.ownTurns,2);assert.equal(result.scope.lastOwnTurnNumber,3);assert.equal(result.scope.firstOwnTurnOnly,false);
 paidLine=result.lines.find(line=>R.decode(line.snapshots.at(-1)).turn.number===4);assert(paidLine);
 assert(paidLine.transcript.messages.some(m=>m.type===90&&m.player===0&&m.drawn.some(c=>c.code===69140098)));
 assert(paidLine.decisions.some(d=>d.player===1&&d.opponentTurnPassApplied===true));
 assert.equal(paidLine.transcript.spec.searchDeclaration.ownTurns,2);
 let before=freshFactories;assert((await S.replay(paidLine,{runtimeOptions:paidOptions,context:paidContext},{runtime:R,decisions:D})).pass);assert.equal(freshFactories,before+1);
 // The resource rank may prefer setting Messenger over paying upkeep. Test
 // upkeep through a separately declared native path rather than assuming that
 // a lower-LP preservation branch must survive the five-result presentation.
 const duel=await R.create(paidOptions);
 try{
  let snapshot=await duel.start(),activated=false;
  for(let i=0;i<48&&snapshot.turn.number<4;i++){
   const enumeration=D.enumerate(snapshot.pendingPrompt);assert(enumeration.complete);let choice;
   if(!activated&&snapshot.pendingPrompt.type===11){choice=enumeration.choices.find(c=>c.response.action===5&&c.selectionRefs.some(r=>r.code===44656491));assert(choice);activated=true;}
   else if(snapshot.pendingPrompt.type===11)choice=enumeration.choices.find(c=>c.response.action===7);
   else if(snapshot.pendingPrompt.type===10)choice=enumeration.choices.find(c=>c.response.action===3);
   else if(snapshot.pendingPrompt.type===16)choice=enumeration.choices.find(c=>c.response.index===null);
   else if(snapshot.pendingPrompt.type===13)choice=enumeration.choices.find(c=>c.response.yes===true);
   else if(snapshot.pendingPrompt.type===12)choice=enumeration.choices.find(c=>c.response.yes===false);
   else choice=enumeration.choices[0];
   assert(choice);snapshot=await duel.respond(choice.response);
  }
  assert.equal(snapshot.turn.number,4);assert.equal(snapshot.field.players[0].lp,7900);assert(zone(snapshot,0,8).some(c=>c.code===44656491&&(c.position&5)));
  const recorded=duel.getTranscript();assert(recorded.messages.some(m=>m.type===100&&m.player===0&&m.amount===100));
  before=freshFactories;assert((await R.replay(paidOptions,recorded)).matches);assert.equal(freshFactories,before+1);
 }finally{await duel.destroy();}
});
await check('Changing the bound multi-turn horizon or an intermediate opponent policy marker is rejected',async()=>{
 const changed=structuredClone(paidLine);changed.ownTurns=3;
 await assert.rejects(()=>S.replay(changed,{runtimeOptions:paidOptions,context:paidContext},{runtime:R,decisions:D}),e=>['SEARCH_HORIZON_CONTEXT_MISMATCH','SEARCH_DECLARATION_MISMATCH'].includes(e.code));
 const reinterpreted=structuredClone(paidLine);reinterpreted.ownTurns=3;reinterpreted.context.nativeOwnTurns=3;
 await assert.rejects(()=>S.replay(reinterpreted,{runtimeOptions:paidOptions,context:reinterpreted.context},{runtime:R,decisions:D}),e=>e.code==='SEARCH_DECLARATION_MISMATCH');
 const wrongBoundary=structuredClone(paidLine);wrongBoundary.lastOwnTurnNumber=99;
 await assert.rejects(()=>S.replay(wrongBoundary,{runtimeOptions:paidOptions,context:paidContext},{runtime:R,decisions:D}),e=>e.code==='SEARCH_OUTCOME_MISMATCH');
 const marker=structuredClone(paidLine);delete marker.decisions.find(d=>d.opponentTurnPassApplied).opponentTurnPassApplied;
 await assert.rejects(()=>S.replay(marker,{runtimeOptions:paidOptions,context:paidContext},{runtime:R,decisions:D}),e=>e.code==='SEARCH_DECISIONS_MISMATCH');
});
await check('Starting second spans native turns two and four with two actual owner draws',async()=>{
 const runtimeOptions=options(spec([empty,{initialHand:[69140098],remainingDeck:[69140098,69140098,89631139],extraDeck:[]}],[0,1])),context={format:'tcg',nativeOwnTurns:2,fixture:'NATIVE_SECOND_PLAYER_TWO_TURNS'};
 const result=await find({runtimeOptions,context,perspective:1,ownTurns:2,goal:'resources',opponentPolicy:'pass-optional'});
 assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));
 const line=result.lines.find(l=>R.decode(l.snapshots.at(-1)).turn.number===5);assert(line);
 assert.equal(line.lastOwnTurnNumber,4);assert.equal(line.transcript.messages.filter(m=>m.type===90&&m.player===1).length,2);
 assert(line.decisions.some(d=>d.warmupPolicyApplied));assert(line.decisions.some(d=>d.opponentTurnPassApplied));
 assert((await S.replay(line,{runtimeOptions,context},{runtime:R,decisions:D})).pass);
 // Native normal-summon usage must reset on the owner's next turn. Follow
 // the two visible summon choices, rather than forging a prior-field state.
 const duel=await R.create(runtimeOptions);
 try{
  let snapshot=await duel.start(),summons=0;
  for(let i=0;i<64&&snapshot.turn.number<5;i++){
   const e=D.enumerate(snapshot.pendingPrompt);assert(e.complete);let choice;
   if(snapshot.pendingPrompt.type===11){
    const expected=snapshot.turn.number===2?1:snapshot.turn.number===4?2:0;
    if(snapshot.pendingPrompt.player===1&&summons<expected){choice=e.choices.find(c=>c.response.action===0&&c.selectionRefs.some(r=>r.code===69140098));assert(choice,'The next native turn must offer another normal summon');summons++;}
    else choice=e.choices.find(c=>c.response.action===7);
   }else if(snapshot.pendingPrompt.type===10)choice=e.choices.find(c=>c.response.action===3);
   else if(snapshot.pendingPrompt.type===16)choice=e.choices.find(c=>c.response.index===null);
   else if(snapshot.pendingPrompt.type===12||snapshot.pendingPrompt.type===13)choice=e.choices.find(c=>c.response.yes===false);
   else choice=e.choices[0];
   assert(choice);snapshot=await duel.respond(choice.response);
  }
  assert.equal(snapshot.turn.number,5);assert.equal(summons,2);assert.equal(zone(snapshot,1,4).filter(c=>c.code===69140098).length,2);
  assert((await R.replay(runtimeOptions,duel.getTranscript())).matches);
 }finally{await duel.destroy();}
});
await check('Three own turns execute Gold Sarcophagus recovery on the second later native Standby Phase',async()=>{
 const runtimeOptions=options(spec([{initialHand:[75500286],remainingDeck:[69140098,89631139,89631139,89631139],extraDeck:[]},empty])),context={format:'tcg',nativeOwnTurns:3,fixture:'NATIVE_DELAYED_SECOND_STANDBY'};
 const result=await find({runtimeOptions,context,perspective:0,ownTurns:3,goal:'resources',opponentPolicy:'pass-optional'});
 assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));
 const line=result.lines.find(l=>l.lastOwnTurnNumber===5&&R.decode(l.snapshots.at(-1)).turn.number===6);assert(line);
 const discoveredRecovery=result.lines.some(l=>l.snapshots.some(encoded=>{const s=R.decode(encoded);return s.turn?.number===1&&zone(s,0,32).some(c=>c.code===69140098);})&&zone(R.decode(l.snapshots.at(-1)),0,2).some(c=>c.code===69140098));
 assert.equal(result.scope.ownTurns,3);assert.equal(result.scope.lastOwnTurnNumber,5);assert.equal(result.scope.adversarialRobustnessProven,false);
 assert((await S.replay(line,{runtimeOptions,context},{runtime:R,decisions:D})).pass);
 // A bounded frontier need not discover the delayed line among its five
 // presented results. Independently verify that exact declared card path from
 // the same starting duel, without replacing native transitions or history.
 const duel=await R.create(runtimeOptions);
 try{
  let snapshot=await duel.start(),activated=false;
  for(let i=0;i<80&&snapshot.turn.number<6;i++){
   const e=D.enumerate(snapshot.pendingPrompt);assert(e.complete);let choice;
   if(!activated&&snapshot.pendingPrompt.type===11){choice=e.choices.find(c=>c.response.action===5&&c.selectionRefs.some(r=>r.code===75500286));assert(choice);activated=true;}
   else if(snapshot.pendingPrompt.type===15)choice=e.choices.find(c=>c.selectionRefs.some(r=>r.code===69140098));
   else if(snapshot.pendingPrompt.type===11)choice=e.choices.find(c=>c.response.action===7);
   else if(snapshot.pendingPrompt.type===10)choice=e.choices.find(c=>c.response.action===3);
   else if(snapshot.pendingPrompt.type===16)choice=e.choices.find(c=>c.response.index===null);
   else if(snapshot.pendingPrompt.type===12||snapshot.pendingPrompt.type===13)choice=e.choices.find(c=>c.response.yes===false);
   else choice=e.choices[0];
   assert(choice);snapshot=await duel.respond(choice.response);
  }
  assert.equal(snapshot.turn.number,6);assert(zone(snapshot,0,2).some(c=>c.code===69140098));
  const recorded=duel.getTranscript(),frames=recorded.snapshots.map(R.decode);
  assert(frames.some(s=>s.turn?.number===1&&zone(s,0,32).some(c=>c.code===69140098)));
  assert(frames.some(s=>s.turn?.number===3&&zone(s,0,32).some(c=>c.code===69140098)));
  assert(frames.some(s=>s.turn?.number===5&&zone(s,0,2).some(c=>c.code===69140098)));
  assert((await R.replay(runtimeOptions,recorded)).matches);
  observations.delayedRecovery={boundedSearchReturnedRecoveryLine:discoveredRecovery,searchStopReasons:result.coverage.stopReasons,searchNodes:result.stats.nodes,explicitNativePathVerified:true};
 }finally{await duel.destroy();}
});
await check('Declared rival normal summons are real branches during the intermediate opponent turn',async()=>{
 const runtimeOptions=options(spec([{initialHand:[70368879],remainingDeck:[89631139,89631139,89631139],extraDeck:[]},{initialHand:[69140098],remainingDeck:[],extraDeck:[]}],[1,0])),context={format:'tcg',nativeOwnTurns:2,fixture:'NATIVE_INTERMEDIATE_DECLARED_OPPONENT'};
 const result=await find({runtimeOptions,context,perspective:0,ownTurns:2,goal:'resources',opponentPolicy:'explore-declared'});
 assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));
 const line=result.lines.find(l=>l.decisions.some(d=>d.player===1&&d.promptType===11&&d.response.action===0&&d.selectionRefs.some(r=>r.code===69140098)));
 assert(line,'Expected an actual intermediate normal summon from the declared opponent');assert.equal(result.scope.conditionalOnOpponentChoices,true);assert.equal(result.scope.adversarialRobustnessProven,false);
 assert((await S.replay(line,{runtimeOptions,context},{runtime:R,decisions:D})).pass);
});
await check('Native draws and a mandatory hand-limit discard alone are not recommended as a play',async()=>{
 const opening=[89631139,74677422,39111158,38999506,95788410];
 for(const code of opening)assert(cards.cardDataMap[code]&&cards.cardDataMap[code].type===17&&cards.cardDataMap[code].level>=7);
 const runtimeOptions=options(spec([empty,{initialHand:opening,remainingDeck:[89631139,89631139,89631139],extraDeck:[]}],[0,1])),context={format:'tcg',nativeOwnTurns:2,fixture:'NATIVE_FORCED_DISCARD_WITHOUT_GAMEPLAY'};
 const result=await find({runtimeOptions,context,perspective:1,ownTurns:2,goal:'resources',opponentPolicy:'pass-optional'});
 assert.equal(result.pass,false,JSON.stringify({status:result.status,stats:result.stats}));assert.equal(result.status,'NO_VERIFIED_TERMINAL_LINES');assert.equal(result.lines.length,0);assert(result.stats.skippedNoPlayOutcomes>0,'The native search must reach and reject terminal pass/draw/discard outcomes');
 const duel=await R.create(runtimeOptions);
 try{
  let snapshot=await duel.start(),discardPrompts=0;
  for(let i=0;i<64&&snapshot.turn.number<5;i++){
   const e=D.enumerate(snapshot.pendingPrompt);assert(e.complete);let choice;
   if(snapshot.pendingPrompt.type===11)choice=e.choices.find(c=>c.response.action===7);
   else if(snapshot.pendingPrompt.type===10)choice=e.choices.find(c=>c.response.action===3);
   else if(snapshot.pendingPrompt.type===16)choice=e.choices.find(c=>c.response.index===null);
   else if(snapshot.pendingPrompt.type===12||snapshot.pendingPrompt.type===13)choice=e.choices.find(c=>c.response.yes===false);
   else if(snapshot.pendingPrompt.type===15){assert.equal(snapshot.pendingPrompt.player,1);assert.equal(snapshot.turn.number,4);discardPrompts++;choice=e.choices[0];}
   else assert.fail('Unexpected prompt in a no-gameplay phase/draw/discard fixture: '+snapshot.pendingPrompt.type);
   assert(choice);snapshot=await duel.respond(choice.response);
  }
  assert.equal(snapshot.turn.number,5);assert.equal(discardPrompts,1);assert.equal(zone(snapshot,1,2).length,6);assert.equal(zone(snapshot,1,16).length,1);
  const transcript=duel.getTranscript();assert.equal(transcript.messages.filter(m=>m.type===90&&m.player===1).length,2);assert((await R.replay(runtimeOptions,transcript)).matches);
  observations.mandatoryDiscardWithoutGameplay={nativeDraws:2,nativeDiscardPrompts:discardPrompts,handAfterDiscard:6,graveyardAfterDiscard:1,searchSkippedOutcomes:result.stats.skippedNoPlayOutcomes,recommendedLines:result.lines.length,explicitNativePathVerified:true};
 }finally{await duel.destroy();}
});
await check('Two declared forty-card decks retain useful plays across native turns two and four',async()=>{
 const input=declaredDeck(70368879),opponent=declaredDeck(14558127);
 input.context={...input.context,goingSecond:true,nativeOwnTurns:2,nativeOpponentPolicy:'pass-optional'};
 Object.assign(input,{opponentDeck:opponent.deck,opponentOpeningIds:opponent.openingIds,opponentRemainingDeckIds:opponent.remainingDeckIds});
 const{result,runtimeOptions}=await findDeclared(input);assert(result.pass,JSON.stringify({stats:result.stats,coverage:result.coverage}));
 for(const line of result.lines){assert.equal(line.firstOwnTurn,2);assert.equal(line.lastOwnTurnNumber,4);assert.equal(line.snapshots.at(-1).turn.number,5);assert(line.decisions.some(d=>d.player===1&&(d.response.type===1&&d.response.action<6||d.response.type===2&&d.response.yes||d.response.type===8&&d.response.index!==null)));}
 assert((await S.replay(result.lines[0],{runtimeOptions,context:input.context},{runtime:R,decisions:D})).pass);
 observations.declaredFortyCardHorizon={physicalDeckSizes:[40,40],openingSizes:[5,5],remainingSizes:[35,35],lines:result.lines.length,nodes:result.stats.nodes,stopReasons:result.coverage.stopReasons,firstOwnTurn:2,lastOwnTurn:4};
});
await check('A declared forty-card alias deck explores both Melody targets without starving sibling selections',async()=>{
 const normals=declaredNormals.filter(id=>id!==89631139).slice(0,11),deck={main:[{id:48800176,qty:1},{id:89631139,qty:3},{id:38517737,qty:2},...normals.map(id=>({id,qty:3})),{id:69140098,qty:1}],extra:[],side:[]},openingIds=[48800176,89631139,89631139,89631139,normals[0]],remainingDeckIds=deck.main.flatMap(row=>Array(row.qty).fill(row.id));
 for(const id of openingIds)remainingDeckIds.splice(remainingDeckIds.indexOf(id),1);
 const input={deck,openingIds,remainingDeckIds,context:{format:'tcg',opponentPolicy:'PASS'}},{result,runtimeOptions}=await findDeclared(input);
 assert(result.pass,JSON.stringify({stats:result.stats,coverage:result.coverage}));
 const line=result.lines.find(l=>l.transcript.messages.some(m=>m.type===50&&m.from?.location===2&&m.to?.location===16&&(m.reason&128))&&l.transcript.messages.filter(m=>m.type===50&&m.card===38517737&&m.from?.location===1&&m.to?.location===2).length===2);
 assert(line,JSON.stringify({stats:result.stats,outcomes:result.lines.map(l=>l.metrics)}));assert(line.decisions.some(d=>d.response.type===1&&d.response.action===5&&d.selectionRefs.some(ref=>ref.code===48800176)));
 assert((await S.replay(line,{runtimeOptions,context:input.context},{runtime:R,decisions:D})).pass);
 observations.declaredMelodyTargets={physicalOpeningId:48800176,discardCostVerified:true,searchedPhysicalAlternativeCopies:2,lines:result.lines.length,nodes:result.stats.nodes,stopReasons:result.coverage.stopReasons};
});
const report={schema:'ygo-native-horizon-tests/v1',pass:true,checks,binding,assetManifestSha256:sha(raw('manifest.json')),cardDataCommit:manifest.cardDataCommit,searchSourceSha256:sha(fs.readFileSync(path.join(root,'src/app/universal-core-search.js'))),testSourceSha256:sha(fs.readFileSync(fileURLToPath(import.meta.url))),freshFactories,nativeEngineMocked:false,protocolFixturesAreTournamentDecks:false,observations,scenarioFilter:testFilter||null};
const reportPath=path.join(root,'.cache/universal/horizon-native'+(testFilter?'-filtered':'')+'-report.json');fs.mkdirSync(path.dirname(reportPath),{recursive:true});fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:reportPath}));

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),OUT=path.join(ROOT,'.cache/universal/379/selected-core-cost-materials');
fs.mkdirSync(OUT,{recursive:true});
const require=createRequire(import.meta.url),R=require(path.join(ROOT,'src/app/universal-core-runtime.js')),D=require(path.join(ROOT,'src/app/universal-core-decisions.js')),H=require(path.join(ROOT,'src/app/universal-core-history.js')),Scenario=require(path.join(ROOT,'src/app/universal-core-scenario.js'));
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex'),read=name=>fs.readFileSync(path.join(ROOT,'.cache/universal',name));
const manifest=JSON.parse(read('manifest.json')),cardsBytes=read('card-data.json'),scriptsBytes=read('scripts.json'),cards=JSON.parse(cardsBytes),scripts=JSON.parse(scriptsBytes);
assert.equal(sha(cardsBytes),manifest.cardDataHash);assert.equal(sha(scriptsBytes),manifest.files['scripts.json'].sha256);
const scriptsMap={...scripts.scriptsMap};for(const [alias,target]of Object.entries(scripts.aliases||{}))scriptsMap[alias]=scriptsMap[target];
const cardDataMap=cards.cardDataMap;
const normals=Object.entries(cards.recordsBySource['cards.cdb']).filter(([code,row])=>row.data.type===17&&row.data.alias===0&&row.data.level>=7&&(row.sourceTags.ot&2)!==0).map(([code])=>Number(code)).sort((a,b)=>a-b).slice(0,16);
assert(normals.length>=14);
const C={SHIFTER:91800273,TROOPER:85087012,MIND:37520316,GEMINI:69140098,ALEX:43096270,UTOPIA:84013237};
for(const code of Object.values(C))assert(cardDataMap[String(code)],'Missing real card '+code);
function fullPlayer(specials,hand,extra=[]){
 const main=specials.slice();for(const code of normals){for(let i=0;i<3&&main.length<40;i++)main.push(code);if(main.length===40)break;}
 assert.equal(main.length,40);const remaining=main.slice();for(const code of hand){const at=remaining.indexOf(code);assert(at>=0,'Initial physical copy missing');remaining.splice(at,1);}
 assert.equal(hand.length,5);assert.equal(remaining.length,35);
 return{initialHand:hand.slice(),remainingDeck:remaining,extraDeck:extra.slice()};
}
const MR5=0x800n|0x2000n|0x4000n|0x8000n|0x20000n;
function spec(own,rival){return{seed:['1','2','3','4'],flags:String(MR5|0x10n),team1:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:1},team2:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:1},players:[own,rival],setupPlacements:[]};}
const costSpec=spec(fullPlayer([C.SHIFTER,C.TROOPER],[C.SHIFTER,C.TROOPER,...normals.slice(0,3)]),fullPlayer([],normals.slice(0,5)));
function physicalDeck(player){
 const counts=new Map();for(const code of [...player.initialHand,...player.remainingDeck])counts.set(code,(counts.get(code)||0)+1);
 return{main:[...counts].map(([id,qty])=>({id,qty})),extra:player.extraDeck.map(id=>({id,qty:1})),side:[]};
}
const xyzPlayers=[fullPlayer([C.MIND,C.GEMINI],[C.MIND,C.GEMINI,...normals.slice(0,3)],[C.UTOPIA]),fullPlayer([C.ALEX],[C.ALEX,...normals.slice(0,4)])];
const xyzSourceSpec={deck:physicalDeck(xyzPlayers[0]),openingIds:xyzPlayers[0].initialHand.slice(),remainingDeckIds:xyzPlayers[0].remainingDeck.slice(),opponentDeck:physicalDeck(xyzPlayers[1]),opponentOpeningIds:xyzPlayers[1].initialHand.slice(),opponentRemainingDeckIds:xyzPlayers[1].remainingDeck.slice(),context:{format:'tcg',date:'2026-12-30',seed:'native-core-material-owners',goingSecond:false,nativeOpponentPolicy:'explore-declared',nativeOwnTurns:1}};
let xyzSpec;
const teamZone=(snapshot,controller,location)=>snapshot.zones.find(z=>z.controller===controller&&z.location===location).cards.filter(Boolean);
const variants=[];let factories=0;
const sourceNames=['src/app/universal-core-runtime.js','src/app/universal-core-decisions.js','src/app/universal-core-history.js','src/app/universal-core-scenario.js','src/vendor/ocgcore/core.sync.wasm','src/vendor/ocgcore/source-receipt.json','src/vendor/ocgcore/core-profile.json','src/vendor/ocgcore/sdk.node.mjs','tests/universal_core_cost_materials_native.mjs'];
const sourceHashes=()=>Object.fromEntries(sourceNames.map(name=>[name,sha(fs.readFileSync(path.join(ROOT,name)))]));
const sourceHashesAtStart=sourceHashes();
{
 const name='e7-xyz-query-fix',sdkdir=path.join(ROOT,'src/vendor/ocgcore'),sdkReceiptBytes=fs.readFileSync(path.join(sdkdir,'source-receipt.json')),sdkReceipt=JSON.parse(sdkReceiptBytes),profile=JSON.parse(fs.readFileSync(path.join(sdkdir,'core-profile.json'))),sdkBytes=fs.readFileSync(path.join(sdkdir,'sdk.node.mjs')),wasm=fs.readFileSync(path.join(sdkdir,'core.sync.wasm'));
 assert.equal(sha(sdkBytes),sdkReceipt.sdkArtifacts['sdk.node.mjs'].sha256);assert.equal(sha(wasm),sdkReceipt.wasmSha256);assert.equal(sha(wasm),profile.binding.coreHash);assert.equal(profile.binding.sdkHash,sdkReceipt.sdkArtifacts['sdk.browser.js'].sha256);
 assert.equal(sdkReceipt.coreSourceCommit,'e7f3e9b461c09c1aca63a291883bb33ac21d6f58');assert(sdkReceipt.nativeCorePatches.some(p=>p.target==='ocgapi.cpp'));
 const sdk=await import(pathToFileURL(path.join(sdkdir,'sdk.node.mjs')).href);
 xyzSpec=Scenario.create(xyzSourceSpec,{sdk,cardDataMap,primaryCards:cards.recordsBySource['cards.cdb'],recordsBySource:cards.recordsBySource}).runtimeSpec;
 const binding={coreHash:sha(wasm),sdkHash:sha(sdkBytes),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:profile.binding.protocolVersion};
 const options=initial=>({coreFactory:init=>{factories++;return sdk.default({...init,wasmBinary:wasm});},sdk,wasmBinary:wasm,cardDataMap,scriptsMap,binding,spec:initial});
 variants.push({name,sdkdir,sdk,binding,options,receiptSha256:sha(sdkReceiptBytes)});
}
function enumerate(snapshot,variant){assert.equal(snapshot.status,'WAITING');const e=D.enumerate(snapshot.pendingPrompt,{...D.prepareAnnouncementOptions(cardDataMap,variant.sdk),maxChoices:4096,maxWork:100000});assert(!e.unsupportedPrompt,JSON.stringify(e.unsupportedPrompt));assert(e.complete&&e.choices.length);return e.choices;}
const offered=(choices,code,action)=>choices.find(c=>(action===undefined||c.response.action===action)&&(c.selectionRefs||[]).some(ref=>ref.code===code));
function passive(snapshot,choices){
 const p=snapshot.pendingPrompt;
 if(p.type===11)return choices.find(c=>c.response.action===7);
 if(p.type===10)return choices.find(c=>c.response.action===3);
 if(p.type===12||p.type===13)return choices.find(c=>c.response.yes===false);
 if(p.type===16)return choices.find(c=>c.response.index===null)||choices[0];
 if(p.type===26)return choices.find(c=>c.finish)||choices.find(c=>c.selectionRefs.some(ref=>ref.source==='select_cards'))||choices[0];
 if(p.type===19)return choices.find(c=>c.response.position===1)||choices[0];
 return choices.find(c=>!c.cancellation)||choices[0];
}
const report={schema:'ygo-selected-core-cost-material-native-regressions/v1',pass:false,createdAtUTC:new Date().toISOString(),checks:[],variants:variants.map(({name,binding,receiptSha256})=>({name,binding,sdkReceiptSha256:receiptSha256})),observations:{},browserFixtures:{},nativeEngineMocked:false,browserExecuted:false,selectedProductionCoreTested:true,packagedHtmlTested:false,feedChanged:false,universalCertified:false,setupPlacementsUsed:false,physicalDeckCopiesPerPlayer:40,sourceHashesAtStart};
function save(){report.freshFactories=factories;report.sourceHashesAtEnd=sourceHashes();fs.writeFileSync(path.join(OUT,'selected-core-cost-materials-native-report.json'),JSON.stringify(R.encode(report),null,2)+'\n');}
async function check(name,work){const before=factories;try{await work();report.checks.push({name,pass:true,freshFactories:factories-before});console.log('PASS '+name);}catch(error){report.checks.push({name,pass:false,error:String(error),code:error.code,stack:error.stack?.split('\n').slice(0,6)});save();throw error;}save();}
async function freshEvidence(variant,initial,transcript,name,query){
 const opts=variant.options(initial),replay=await R.replay(opts,transcript);assert.equal(replay.matches,true);
 const token=await H.prepare(H.fromTranscript(transcript),{runtimeOptions:opts},{runtime:R});assert.equal(token.responseCount,transcript.responses.length);
 const duel=await R.create(opts);try{let snapshot=await duel.start();for(const response of transcript.responses)snapshot=await duel.respond(R.decode(response));assert.equal(R.stableStringify(duel.getTranscript()),R.stableStringify(transcript));const queried=query?await query(duel,snapshot):null;return{nativeReplayMatched:true,history:token.descriptor,reconstructedQuery:queried};}finally{await duel.destroy();}
}
async function recordCost(variant,redirect){
 const initial=structuredClone(costSpec),duel=await R.create(variant.options(initial)),steps=[];let shifter=false,trooper=false,mill=false,offeredTrooper=null,snapshot;
 try{
  snapshot=await duel.start();
  for(let step=0;step<80;step++){
   const p=snapshot.pendingPrompt,e=enumerate(snapshot,variant);let choice;
   if(p.type===11&&p.player===0){
    if(redirect&&!shifter){choice=offered(e,C.SHIFTER,5);assert(choice,'Native Shifter activation absent');shifter=true;}
    else if(!trooper){choice=offered(e,C.TROOPER,0);assert(choice,'Native Trooper normal summon absent');trooper=true;}
    else if(offeredTrooper===null){
     offeredTrooper=!!offered(e,C.TROOPER,5);
     if(offeredTrooper){choice=offered(e,C.TROOPER,5);mill=true;}else break;
    } else if(mill)break;
   }
   if(!choice&&p.type===143&&mill){choice=e.find(c=>p.options[c.response.value]===3n);assert(choice,'Native three-card cost absent');}
   if(!choice)choice=passive(snapshot,e);assert(choice,'No explicit native response');
   steps.push({turn:snapshot.turn,player:p.player,promptType:p.type,prompt:R.encode(p),response:R.encode(choice.response),label:choice.label});snapshot=await duel.respond(choice.response);
  }
  assert.notEqual(offeredTrooper,null,'Trooper was not observed at native idle');assert(teamZone(snapshot,0,4).some(c=>c.code===C.TROOPER));
  const expectedOffered=!redirect||variant.name==='baseline-1e3';assert.equal(offeredTrooper,expectedOffered);
  const grave=teamZone(snapshot,0,16),banished=teamZone(snapshot,0,32),trooperCard=teamZone(snapshot,0,4).find(c=>c.code===C.TROOPER);
  if(redirect){assert(grave.some(c=>c.code===C.SHIFTER));assert.equal(banished.length,offeredTrooper?3:0);}else{assert.equal(grave.length,3);assert.equal(banished.length,0);}
  if(offeredTrooper)assert.equal(trooperCard.attack,1900);else assert.equal(trooperCard.attack,400);
  const transcript=duel.getTranscript(),name=variant.name+'-cost-'+(redirect?'redirected':'control');fs.writeFileSync(path.join(OUT,name+'.transcript.json'),JSON.stringify(transcript,null,2)+'\n');fs.writeFileSync(path.join(OUT,name+'.decisions.json'),JSON.stringify(steps,null,2)+'\n');
  const proof=await freshEvidence(variant,initial,transcript,name);
  return{offeredTrooper,redirect,shifterResolved:shifter,graveCodes:grave.map(c=>c.code),banishedCodes:banished.map(c=>c.code),trooperAttack:trooperCard.attack,responseCount:steps.length,transcriptSha256:sha(fs.readFileSync(path.join(OUT,name+'.transcript.json'))),...proof};
 }catch(error){fs.writeFileSync(path.join(OUT,variant.name+'-cost-failure.json'),JSON.stringify(R.encode({error:String(error),steps,snapshot}),null,2)+'\n');throw error;}finally{await duel.destroy();}
}
async function materialQueries(duel,snapshot){
 const hostZone=snapshot.zones.find(z=>z.controller===0&&z.location===4),sequence=hostZone.cards.findIndex(c=>c?.code===C.UTOPIA);assert(sequence>=0);
 const host=hostZone.cards[sequence],queries=[];
 for(let index=0;index<host.overlayCards.length+1;index++){
  const query={flags:0x3ffffff,controller:0,location:4|128,sequence,overlaySequence:index};
  const card=await duel._core.duelQuery(duel._handle,query);queries.push({query,card:R.encode(card)});
 }
 return{hostSequence:sequence,hostCodes:host.overlayCards,queries};
}
function materialFixture(variant,duel,snapshot,observed){
 assert.equal(snapshot.status,'WAITING');assert([10,11].includes(snapshot.pendingPrompt.type));
 const history=H.fromTranscript(duel.getTranscript());
 return{sourceSpec:structuredClone(xyzSourceSpec),perspective:0,history,binding:structuredClone(variant.binding),capturedFromActualPausedNativeInstance:true,browserHeaderAdaptationRequiresFreshNativeHistoryValidation:true,expected:{hostController:0,hostLocation:4,hostSequence:observed.hostSequence,materials:observed.hostCodes.map((code,overlaySequence)=>({code,owner:code===C.ALEX?1:0,overlaySequence})),materialDetailsAvailable:true,completeInternalState:false}};
}
async function recordXyz(variant){
 const initial=structuredClone(xyzSpec),duel=await R.create(variant.options(initial)),steps=[];let rival=false,own=false,control=false,xyz=false,battle=false,attack=false,utopia=false,detach=false,before,after,snapshot;
 try{
  snapshot=await duel.start();
  for(let step=0;step<140;step++){
   const p=snapshot.pendingPrompt,e=enumerate(snapshot,variant);let choice;
   assert(snapshot.turn.number<=3,'The native detach path must finish during its declared turn');
   if(p.type===11&&p.player===1&&snapshot.turn.number===2&&!rival){choice=offered(e,C.ALEX,0);assert(choice,'Rival normal summon absent');rival=true;}
   if(p.type===11&&p.player===0&&snapshot.turn.number===3){
    if(!own){choice=offered(e,C.GEMINI,0);assert(choice,'Own normal summon absent');own=true;}
    else if(!control){choice=offered(e,C.MIND,5);assert(choice,'Mind Control activation absent');control=true;}
    else if(!xyz){assert(teamZone(snapshot,0,4).some(c=>c.code===C.ALEX&&c.owner===1));choice=offered(e,C.UTOPIA,1);assert(choice,'Native Xyz summon absent');xyz=true;}
    else if(!battle){before=await materialQueries(duel,snapshot);assert.equal(before.hostCodes.length,2);report.browserFixtures.materialsBeforeDetach=materialFixture(variant,duel,snapshot,before);choice=e.find(c=>c.response.action===6);assert(choice,'Battle phase absent');battle=true;}
   }
   if(control&&!xyz&&p.type===15&&p.player===0&&p.selects.some(c=>c.code===C.ALEX))choice=offered(e,C.ALEX);
   if(xyz&&p.type===26&&p.player===0){choice=e.find(c=>c.finish)||e.find(c=>c.selectionRefs.some(r=>r.source==='select_cards'&&(r.code===C.GEMINI||r.code===C.ALEX)));}
   if(p.type===10&&p.player===0&&battle){
    if(!attack){choice=offered(e,C.UTOPIA,1);assert(choice,'Native Utopia attack absent');attack=true;}
    else if(detach){after=await materialQueries(duel,snapshot);report.browserFixtures.materialsAfterDetach=materialFixture(variant,duel,snapshot,after);break;}
   }
   if(attack&&!utopia&&p.type===12&&p.player===0&&p.code===C.UTOPIA){choice=e.find(c=>c.response.yes===true);utopia=true;}
   if(attack&&!utopia&&p.type===16&&p.player===0&&p.selects.some(c=>c.code===C.UTOPIA)){choice=offered(e,C.UTOPIA);utopia=true;}
   if(utopia&&!detach&&p.type===15&&p.player===0&&p.selects.some(c=>c.code===C.GEMINI)){choice=offered(e,C.GEMINI);assert(choice);detach=true;}
   if(!choice)choice=passive(snapshot,e);assert(choice,'No explicit Xyz native response');
   steps.push({turn:snapshot.turn,player:p.player,promptType:p.type,prompt:R.encode(p),response:R.encode(choice.response),label:choice.label});snapshot=await duel.respond(choice.response);
  }
  assert(before&&after&&utopia&&detach,'Native detach path not completed');assert.deepEqual(after.hostCodes,[C.ALEX]);assert(teamZone(snapshot,0,16).some(c=>c.code===C.GEMINI));
  const fixed=variant.name==='e7-xyz-query-fix';
  for(const result of [before,after]){
   assert.equal(result.queries.at(-1).card,null,'An absent overlay index must remain absent');
   if(fixed){
    for(let i=0;i<result.hostCodes.length;i++){const card=R.decode(result.queries[i].card);assert(card);assert.equal(card.code,result.hostCodes[i]);assert.equal(card.owner,card.code===C.ALEX?1:0);assert.equal(typeof card.status,'number');assert.equal(typeof card.attack,'number');}
   }else assert(result.queries.every(q=>q.card===null),'Unpatched core unexpectedly reports overlay card details');
  }
  assert.equal(snapshot.queryCoverage.materialDetailsAvailable,true);
  assert.equal(snapshot.queryCoverage.overlay,'NATIVE_MATERIAL_DETAILS');
  assert.equal(snapshot.queryCoverage.completeInternalState,false);
  const runtimeMaterials=snapshot.materials.filter(m=>m.controller===0&&m.hostSequence===after.hostSequence);
  assert.equal(runtimeMaterials.length,1);assert.equal(runtimeMaterials[0].code,C.ALEX);assert.equal(runtimeMaterials[0].owner,1);assert.equal(runtimeMaterials[0].nativeDetailsAvailable,true);
  assert.equal(R.stableStringify(runtimeMaterials[0].card),R.stableStringify(after.queries[0].card));
  assert.equal(JSON.stringify(R.encode(runtimeMaterials)).includes('uid'),false);
  const transcript=duel.getTranscript(),name=variant.name+'-xyz';fs.writeFileSync(path.join(OUT,name+'.transcript.json'),JSON.stringify(transcript,null,2)+'\n');fs.writeFileSync(path.join(OUT,name+'.decisions.json'),JSON.stringify(steps,null,2)+'\n');
  const proof=await freshEvidence(variant,initial,transcript,name,materialQueries);assert.equal(R.stableStringify(proof.reconstructedQuery),R.stableStringify(after));
  const beforeToken=await H.prepare(report.browserFixtures.materialsBeforeDetach.history,{runtimeOptions:variant.options(initial)},{runtime:R});
  report.browserFixtures.materialsBeforeDetach.nativeNodeHistoryDescriptor=beforeToken.descriptor;
  report.browserFixtures.materialsAfterDetach.nativeNodeHistoryDescriptor=proof.history;
  assert.equal(R.stableStringify(report.browserFixtures.materialsAfterDetach.history),R.stableStringify(H.fromTranscript(transcript)));
  assert(beforeToken.responseCount<transcript.responses.length);
  return{before,after,ownerPreservedForControlledRivalMaterial:fixed,rawNativeQueryDetailsAvailable:fixed,runtimeMaterialDetailsQueried:true,runtimeMaterialOwnerPreserved:true,responseCount:steps.length,transcriptSha256:sha(fs.readFileSync(path.join(OUT,name+'.transcript.json'))),...proof};
 }catch(error){fs.writeFileSync(path.join(OUT,variant.name+'-xyz-failure.json'),JSON.stringify(R.encode({error:String(error),steps,snapshot}),null,2)+'\n');throw error;}finally{await duel.destroy();}
}
try{
 for(const variant of variants){
  await check(variant.name+': native cost control without redirection',async()=>{report.observations[variant.name+'-cost-control']=await recordCost(variant,false);});
  await check(variant.name+': native discard-deck cost under Shifter',async()=>{report.observations[variant.name+'-cost-redirected']=await recordCost(variant,true);});
  await check(variant.name+': native Xyz query, foreign owner, missing index and detach',async()=>{report.observations[variant.name+'-xyz']=await recordXyz(variant);});
 }
 report.pass=report.checks.length===3&&report.checks.every(c=>c.pass);report.finishedAtUTC=new Date().toISOString();assert.deepEqual(sourceHashes(),sourceHashesAtStart);save();console.log(JSON.stringify({pass:report.pass,checks:report.checks.length,freshFactories:factories,report:path.join(OUT,'selected-core-cost-materials-native-report.json')}));
}catch(error){report.pass=false;report.finishedAtUTC=new Date().toISOString();save();console.error(error.stack||String(error));process.exitCode=1;}

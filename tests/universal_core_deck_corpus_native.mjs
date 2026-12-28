/* Full physical-deck protocol regressions. These are declared legal native
 * action paths, not tournament lists or claims that bounded search finds them. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),H=require('../src/app/universal-core-history.js'),C=require('../src/app/universal-core-scenario.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),packs=path.join(root,'.cache/universal'),vendor=path.join(root,'src/vendor/ocgcore'),output=path.join(packs,'deck-corpus');
fs.mkdirSync(output,{recursive:true});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),raw=name=>fs.readFileSync(path.join(packs,name)),manifest=JSON.parse(raw('manifest.json')),cards=JSON.parse(raw('card-data.json')),scripts=JSON.parse(raw('scripts.json'));
assert.equal(sha(raw('card-data.json')),manifest.cardDataHash);assert.equal(sha(raw('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptsMap={...scripts.scriptsMap};for(const[alias,target]of Object.entries(scripts.aliases))scriptsMap[alias]=scriptsMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
let freshFactories=0;const factory=init=>{freshFactories++;return sdk.default({...init,wasmBinary});};
const resources={cardDataMap:cards.cardDataMap,primaryCards:cards.recordsBySource['cards.cdb'],sdk};
const deps={runtime:R,decisions:D,history:H};
const fixturePath=path.join(root,'tests/fixtures/universal-corpus/declared-decks.json'),fixtureBytes=fs.readFileSync(fixturePath),fixtures=JSON.parse(fixtureBytes);
const moduleSources=Object.fromEntries(['universal-core-runtime.js','universal-core-decisions.js','universal-core-history.js','universal-core-scenario.js'].map(name=>[name,sha(fs.readFileSync(path.join(root,'src/app',name)))])),testSourceSha256=sha(fs.readFileSync(fileURLToPath(import.meta.url)));
assert.equal(fixtures.schema,'ygo-declared-full-deck-corpus-fixtures/v1');
for(const source of Object.values(fixtures.scenarios)){
 assert.equal(source.deck.main.reduce((n,row)=>n+row.qty,0),40);assert.equal(source.opponentDeck.main.reduce((n,row)=>n+row.qty,0),40);
 assert.equal(source.openingIds.length,5);assert.equal(source.opponentOpeningIds.length,5);assert.equal(source.remainingDeckIds.length,35);assert.equal(source.opponentRemainingDeckIds.length,35);assert(!source.setup&&!source.nativeHistory&&!source.context.duelMode);
}
function options(source){const mapped=C.create(source,resources);return{coreFactory:factory,sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap,spec:mapped.runtimeSpec};}
const zone=(s,p,l)=>s.zones.find(z=>z.controller===p&&z.location===l).cards.filter(Boolean),has=(e,code,action)=>e.choices.find(c=>(action===undefined||c.response.action===action)&&c.selectionRefs?.some(ref=>ref.code===code));
function pass(s,e){const p=s.pendingPrompt;if(p.type===11)return e.choices.find(c=>c.response.action===7);if(p.type===10)return e.choices.find(c=>c.response.action===3);if(p.type===16)return e.choices.find(c=>c.response.index===null)||e.choices[0];if(p.type===12||p.type===13)return e.choices.find(c=>c.response.yes===false);if(p.type===26)return e.choices.find(c=>c.finish)||e.choices.find(c=>c.selectionRefs.some(ref=>ref.source==='select_cards'))||e.choices[0];return e.choices[0];}
async function record(name,source,choose,done){
 const runtimeOptions=options(source),duel=await R.create(runtimeOptions),steps=[];
 try{let s=await duel.start();for(let step=0;step<160&&!done(s,steps);step++){
  assert.equal(s.status,'WAITING');const e=D.enumerate(s.pendingPrompt,{cardPool:Object.keys(cards.cardDataMap).map(Number),cardPoolComplete:true,maxChoices:1024,maxWork:100000});assert(!e.unsupportedPrompt&&e.choices.length,JSON.stringify(e.unsupportedPrompt));
  const choice=choose(s,e,steps);assert(choice,'Missing native response '+JSON.stringify(R.encode({prompt:s.pendingPrompt,steps:steps.slice(-4)})));
  steps.push({turn:s.turn.number,player:s.pendingPrompt.player,promptType:s.pendingPrompt.type,prompt:R.encode(s.pendingPrompt),response:R.encode(choice.response),refs:R.encode(choice.selectionRefs),label:choice.label});
  s=await duel.respond(choice.response);
 }
 assert(done(s,steps),'The exact native path did not reach its declared boundary');const transcript=duel.getTranscript();fs.writeFileSync(path.join(output,name+'.transcript.json'),JSON.stringify(transcript,null,2)+'\n');fs.writeFileSync(path.join(output,name+'.decisions.json'),JSON.stringify(steps,null,2)+'\n');fs.writeFileSync(path.join(output,name+'.source.json'),JSON.stringify(source,null,2)+'\n');
 const replay=await R.replay(runtimeOptions,transcript);assert(replay.matches,'A new native instance must reproduce the full initial-deck history');const token=await H.prepare(H.fromTranscript(transcript),{runtimeOptions},deps);assert.equal(token.responseCount,transcript.responses.length);
 return{snapshot:s,steps,transcript,runtimeOptions,source,history:token.descriptor,transcriptSha256:sha(fs.readFileSync(path.join(output,name+'.transcript.json')))};
 }catch(error){fs.writeFileSync(path.join(output,name+'.failure.json'),JSON.stringify({error:String(error),steps},null,2)+'\n');throw error;}finally{await duel.destroy();}
}
const checks=[],observations={},filter=process.env.YGO_CORPUS_FILTER||'';
async function check(name,work){if(filter&&!name.includes(filter))return;await work();checks.push(name);console.log('PASS '+name);}
const normals=fixtures.inertNormalPasscodes;

await check('Spark protection from a legal full-deck Synchro prevents the first Dark Hole and is consumed for the second',async()=>{
 const source=fixtures.scenarios['spark-double-destruction'];
 let rivalSummoned=false,cyber=false,ash=false,synchro=false,protection=false,holes=0,firstProtected=false,secondOffered=false;
 const result=await record('spark-double-destruction',source,(s,e)=>{
  const p=s.pendingPrompt;
  if(p.type===11&&p.player===0&&s.turn.number===1&&!rivalSummoned){rivalSummoned=true;return has(e,69140098,0);}
  if(p.player===1&&p.type===11&&s.turn.number===2){
   if(!cyber){cyber=true;return has(e,70095154,1);}
   if(!ash){ash=true;return has(e,14558127,0);}
   if(!synchro){synchro=true;return has(e,83994433,1);}
   if(!protection){protection=true;return has(e,83994433,5);}
   if(holes===1){assert(zone(s,1,4).some(c=>c.code===83994433));assert(!zone(s,0,4).some(c=>c.code===69140098));assert(!has(e,83994433,5));firstProtected=true;}
   if(holes<2){holes++;return has(e,53129443,5);}
  }
  if(protection&&p.type===15&&p.player===1&&p.selects.some(c=>c.code===83994433))return has(e,83994433);
  if(holes===2&&p.type===16&&p.player===1&&p.selects.some(c=>c.code===83994433))secondOffered=true;
  return pass(s,e);
 },s=>holes===2&&s.pendingPrompt?.type===11&&zone(s,1,16).some(c=>c.code===83994433));
 assert(firstProtected);assert.equal(secondOffered,false);assert.equal(result.snapshot.field.players[1].lp,8000);assert(zone(result.snapshot,1,16).some(c=>c.code===70095154));assert(zone(result.snapshot,1,16).some(c=>c.code===14558127));assert.equal(zone(result.snapshot,1,16).filter(c=>c.code===53129443).length,2);
 observations.spark={physicalCards:40,declaredRivalCards:40,synchroMaterials:[70095154,14558127],nativeSparkSummon:true,shieldActivatedOnce:true,firstDestructionPrevented:true,secondDestructionApplied:true,secondShieldOffered:false,lpCost:0,responseCount:result.steps.length,history:result.history,transcriptSha256:result.transcriptSha256};
});

await check('Spark battle protection and effect protection consume the same native destruction shield',async()=>{
 const source=fixtures.scenarios['spark-battle-then-effect'];
 let rivalSummoned=false,equip=false,cyber=false,ash=false,synchro=false,protection=false,battle=false,attack=false,main2=false,hole=false,battleSurvived=false;
 const result=await record('spark-battle-then-effect',source,(s,e)=>{
  const p=s.pendingPrompt;
  if(p.type===11&&p.player===0&&s.turn.number===1){
   if(!rivalSummoned){rivalSummoned=true;return has(e,69140098,0);}
   if(!equip){equip=true;return has(e,40619825,5);}
  }
  if(equip&&p.type===15&&p.player===0&&p.selects.some(c=>c.code===69140098))return has(e,69140098);
  if(p.player===1&&p.type===11&&s.turn.number===2){
   if(!cyber){cyber=true;return has(e,70095154,1);}
   if(!ash){ash=true;return has(e,14558127,0);}
   if(!synchro){synchro=true;return has(e,83994433,1);}
   if(!protection){protection=true;return has(e,83994433,5);}
   if(!battle){battle=true;assert.equal(zone(s,0,4).find(c=>c.code===69140098).attack,2900);return e.choices.find(c=>c.response.action===6);}
   if(main2&&!hole){hole=true;assert(battleSurvived);assert(!has(e,83994433,5));return has(e,53129443,5);}
  }
  if(protection&&p.type===15&&p.player===1&&p.selects.some(c=>c.code===83994433))return has(e,83994433);
  if(p.type===10&&p.player===1){
   if(!attack){attack=true;return has(e,83994433,1);}
   assert(zone(s,1,4).some(c=>c.code===83994433));assert.equal(s.field.players[1].lp,7600);battleSurvived=true;main2=true;return e.choices.find(c=>c.response.action===2);
  }
  if(attack&&p.type===15&&p.player===1&&p.selects.some(c=>c.code===69140098))return has(e,69140098);
  return pass(s,e);
 },s=>hole&&s.pendingPrompt?.type===11&&zone(s,1,16).some(c=>c.code===83994433));
 assert(battleSurvived);assert.equal(result.snapshot.field.players[1].lp,7600);assert.equal(result.snapshot.field.players[0].lp,8000);
 observations.sparkSharedShield={physicalCards:40,declaredRivalCards:40,opponentAttackAfterNativeEquip:2900,ownSparkAttack:2500,battleDamageTaken:400,firstBattleDestructionPrevented:true,laterDarkHoleDestroysSpark:true,shieldIsSharedBetweenBattleAndEffect:true,responseCount:result.steps.length,history:result.history,transcriptSha256:result.transcriptSha256};
});

await check('Spirit Dragon negates a real Graveyard activation without tributing and cannot negate the second activation in that turn',async()=>{
 const source=fixtures.scenarios['spirit-graveyard-negation'];
 let dictator=false,revive=false,stone=false,synchro=false,negate=false,foolish=false,secondSpiritNegate=false;
 const result=await record('spirit-graveyard-negation',source,(s,e,steps)=>{
  const p=s.pendingPrompt;
  if(p.player===0&&p.type===11&&s.turn.number===1){
   if(!dictator){dictator=true;return has(e,66961194,5);}
   if(!revive){revive=true;return has(e,66961194,5);}
   if(!stone){stone=true;return has(e,79814787,0);}
   if(!synchro){synchro=true;return has(e,59822133,1);}
   assert(negate,'Spirit must negate the first GY trigger before idle');assert(zone(s,0,4).some(c=>c.code===59822133));assert.equal(zone(s,0,2).filter(c=>c.code===89631139).length,0);
   if(!foolish){foolish=true;return has(e,81439173,5);}
  }
  if(p.type===15&&p.player===0){
   if(!synchro)return e.choices.find(c=>c.selectionRefs.some(ref=>ref.code===89631139&&(!revive||ref.location===16)))||has(e,89631139)||pass(s,e);
   if(foolish)return has(e,79814787)||pass(s,e);
  }
  if(p.type===16&&p.player===0){
   const offered=e.choices.filter(c=>c.selectionRefs.some(ref=>ref.code===59822133));
   if(synchro&&!negate&&offered.length){negate=true;return offered[0];}
   if(foolish&&offered.length)secondSpiritNegate=true;
  }
  return pass(s,e);
 },s=>foolish&&s.pendingPrompt?.type===11&&zone(s,0,16).filter(c=>c.code===79814787).length===2&&zone(s,0,2).some(c=>c.code===89631139));
 assert(negate);assert.equal(secondSpiritNegate,false);assert(zone(result.snapshot,0,4).some(c=>c.code===59822133));assert(zone(result.snapshot,0,4).some(c=>c.code===66961194));
 const nativeNegations=result.transcript.messages.filter(m=>m.type===75);assert.equal(nativeNegations.length,1);assert.equal(result.snapshot.field.players[0].lp,8000);
 const moves=result.transcript.messages.filter(m=>m.type===50);assert(moves.some(m=>m.card===89631139&&m.from.location===1&&m.to.location===16&&(m.reason&128)));assert(moves.some(m=>m.card===89631139&&m.from.location===2&&m.to.location===16&&(m.reason&128)&&(m.reason&16384)));
 assert.equal(result.transcript.messages.filter(m=>m.type===70&&m.code===79814787&&m.location===16).length,2);assert.equal(result.transcript.messages.filter(m=>m.type===70&&m.code===59822133).length,1);assert(!moves.some(m=>m.card===59822133&&m.from.location===4&&m.to.location===16));
 observations.spirit={physicalCards:40,declaredRivalCards:40,nativeSynchroMaterials:[89631139,79814787],dictatorSendAndDiscardCostsPreserved:true,graveyardActivator:79814787,nativeActivationNegations:nativeNegations.length,spiritRemainsOnField:true,tributePaidForNegation:false,secondNegateOffered:false,secondGraveyardTriggerResolves:true,lpCost:0,responseCount:result.steps.length,history:result.history,transcriptSha256:result.transcriptSha256};
});

await check('An alternate-print Melody pays its discard, searches physical copies and preserves Alternative once-per-turn summoning',async()=>{
 const source=fixtures.scenarios['melody-alternative-costs'];
 let melody=false,searched=false,alternative=false;
 const result=await record('melody-alternative-costs',source,(s,e)=>{
  const p=s.pendingPrompt;
  if(p.type===11&&p.player===0&&s.turn.number===1){
   if(!melody){melody=true;return has(e,48800176,5);}
   if(!alternative){searched=true;assert(zone(s,0,16).some(c=>c.code===normals[0]));assert.equal(zone(s,0,2).filter(c=>c.code===38517738).length,2);assert(zone(s,0,2).some(c=>c.code===89631139));alternative=true;return has(e,38517738,1);}
  }
  if(p.type===15&&p.player===0){
   if(!searched){
    const targets=e.choices.find(c=>c.selectionRefs.length===2&&c.selectionRefs.some(ref=>ref.code===38517738&&ref.location===1)&&c.selectionRefs.some(ref=>ref.code===89631139&&ref.location===1));
    return targets||has(e,normals[0])||pass(s,e);
   }
   return has(e,89631139)||pass(s,e);
  }
  return pass(s,e);
 },s=>alternative&&s.pendingPrompt?.type===11&&zone(s,0,4).some(c=>c.code===38517738));
 assert(searched);assert.equal(zone(result.snapshot,0,2).filter(c=>c.code===38517738).length,1);assert(zone(result.snapshot,0,2).some(c=>c.code===89631139));assert(!result.snapshot.pendingPrompt.special_summons.some(c=>c.code===38517738));
 const discard=result.transcript.messages.find(m=>m.type===50&&m.card===normals[0]&&m.from.location===2&&m.to.location===16);assert(discard&&(discard.reason&128)&&(discard.reason&16384));
 assert(result.transcript.messages.some(m=>m.type===70&&m.code===48800176));assert.equal(result.snapshot.field.players[0].lp,8000);
 observations.melody={physicalCards:40,declaredRivalCards:40,melodyPhysicalPasscode:48800176,alternativePhysicalPasscode:38517738,discardPaid:true,searchedFromNativeDeck:[38517738,89631139],blueEyesRevealedAndRetained:true,oneNativeAlternativeSummon:true,secondPhysicalAlternativeInHand:true,secondAlternativeSpecialSummonOffered:false,responseCount:result.steps.length,history:result.history,transcriptSha256:result.transcriptSha256};
});

for(const[name,hash]of Object.entries(moduleSources))assert.equal(sha(fs.readFileSync(path.join(root,'src/app',name))),hash,'A tested module changed during corpus execution');assert.equal(sha(fs.readFileSync(fileURLToPath(import.meta.url))),testSourceSha256);assert.equal(sha(fs.readFileSync(fixturePath)),sha(fixtureBytes));
const report={schema:'ygo-full-deck-native-corpus/v1',pass:true,checks,observations,binding,assetManifestSha256:sha(raw('manifest.json')),fixtureFile:'tests/fixtures/universal-corpus/declared-decks.json',fixtureSha256:sha(fixtureBytes),testSourceSha256,moduleSources,freshFactories,nativeEngineMocked:false,fixturesAreTournamentDecks:false,officialDatedLegalityCertified:false,searchDiscoveryTested:false,executionScope:'DECLARED_NATIVE_PROTOCOL_PATHS_FROM_FULL_PHYSICAL_DECKS',universalCertified:false,filter:filter||null};
const reportPath=path.join(packs,'deck-corpus-native'+(filter?'-filtered':'')+'-report.json');fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:reportPath}));

/* Pinned native Speed/Rush mechanics from complete physical declarations.
 * Speed print/event eligibility remains a host construction requirement.
 * These protocol fixtures are not tournament lists or dated official pools. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),C=require('../src/app/universal-core-scenario.js'),S=require('../src/app/universal-core-search.js'),H=require('../src/app/universal-core-history.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),pack=path.resolve(process.env.YGO_UNIVERSAL_PACK_DIR||path.join(root,'.cache/universal')),vendor=path.join(root,'src/vendor/ocgcore');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex'),read=name=>fs.readFileSync(path.join(pack,name));
const manifest=JSON.parse(read('manifest.json')),cards=JSON.parse(read('card-data.json')),scripts=JSON.parse(read('scripts.json'));
assert.equal(sha(read('card-data.json')),manifest.cardDataHash);assert.equal(sha(read('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptsMap={...scripts.scriptsMap};for(const[alias,target]of Object.entries(scripts.aliases))scriptsMap[alias]=scriptsMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const primary=cards.recordsBySource['cards.cdb'],rush=cards.recordsBySource['cards-rush.cdb'];
const resources={cardDataMap:cards.cardDataMap,primaryCards:primary,recordsBySource:cards.recordsBySource,sdk};
const known=new Set(JSON.parse(fs.readFileSync(path.join(root,'src/data/cards.json'),'utf8')).map(row=>row[0]));
const normals=(source,mask)=>Object.entries(source).filter(([id,row])=>known.has(Number(id))&&row.data.type===17&&row.data.level<=4&&row.data.alias===0&&(row.sourceTags.ot&mask)&&!(row.sourceTags.ot&1024)).map(([id])=>Number(id));
const speedNormals=normals(primary,2),rushNormals=normals(rush,512);assert(speedNormals.length>=8&&rushNormals.length>=14);
function declaration(format,second=false){
 const pool=format==='rush'?rushNormals:speedNormals,p=C.policy(format),size=p.mainMin,main=[];
 let total=0;for(const id of pool){const qty=Math.min(3,size-total);main.push({id,qty});total+=qty;if(total===size)break;}
 const order=main.flatMap(row=>Array(row.qty).fill(row.id)),openingIds=[pool[0],pool[1],pool[2],pool[3]];
 for(const id of openingIds)order.splice(order.indexOf(id),1);
 return{deck:{main,extra:[],side:[]},openingIds,remainingDeckIds:order,context:{format,goingSecond:second,opponentPolicy:'PASS',nativeOpponentPolicy:'pass-optional',nativeOwnTurns:1,seed:'native-speed-rush-physical-fixture'}};
}
const speedFirst=declaration('speedDuel'),speedSecond=declaration('speedDuel',true),rushFirst=declaration('rush'),rushSecond=declaration('rush',true);
const browserFixtures={speedFirst,speedSecond,rushFirst,rushSecond};
function withRival(spec){return{...structuredClone(spec),opponentDeck:structuredClone(spec.deck),opponentOpeningIds:spec.openingIds.slice(),opponentRemainingDeckIds:spec.remainingDeckIds.slice()};}
let freshFactories=0;
const options=spec=>({coreFactory:init=>{freshFactories++;return sdk.default({...init,wasmBinary});},sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap,spec});
const zone=(snapshot,p,l)=>snapshot.zones.find(row=>row.controller===p&&row.location===l).cards.filter(Boolean);
const placed=(snapshot,p,l)=>snapshot.zones.find(row=>row.controller===p&&row.location===l).cards.flatMap((card,sequence)=>card?[{...card,sequence}]:[]);
function choices(snapshot){const out=D.enumerate(snapshot.pendingPrompt,{maxChoices:256,maxWork:10000});assert(!out.unsupportedPrompt,JSON.stringify(R.encode(out)));assert(out.complete,JSON.stringify(out.stopReasons));return out.choices;}
function passive(snapshot){
 const out=choices(snapshot),p=snapshot.pendingPrompt;
 if(p.type===11)return out.find(c=>c.response.action===7);
 if(p.type===10)return out.find(c=>c.response.action===3);
 if(p.type===12||p.type===13)return out.find(c=>c.response.yes===false);
 if(p.type===16)return out.find(c=>c.response.index===null)||out[0];
 return out.find(c=>!c.cancellation)||out[0];
}
async function advance(duel,snapshot,done,select=passive){
 for(let i=0;i<100;i++){if(done(snapshot))return snapshot;assert.notEqual(snapshot.status,'ENDED');const c=select(snapshot);assert(c,JSON.stringify(R.encode(snapshot.pendingPrompt)));snapshot=await duel.respond(c.response);}
 assert.fail('Declared native Speed/Rush trajectory did not reach its observation');
}
async function summon(duel,snapshot,p){
 const previous=zone(snapshot,p,4).length,c=choices(snapshot).find(c=>c.response.type===1&&c.response.action===0);assert(c,'Normal summon must actually be offered');
 snapshot=await duel.respond(c.response);
 return advance(duel,snapshot,s=>s.pendingPrompt?.type===11&&s.pendingPrompt.player===p&&zone(s,p,4).length===previous+1);
}
const checks=[],observations={};
async function check(name,run){await run();checks.push(name);console.log('PASS '+name);}
await check('Pinned modes retain distinct LP, draw, source and three-zone declarations without inventing Speed print flags',()=>{
 const speed=C.create(speedFirst,resources),rushMapped=C.create(rushFirst,resources);
 assert.equal(BigInt(speed.runtimeSpec.flags),sdk.OcgDuelMode.MODE_SPEED|sdk.OcgDuelMode.TRAP_MONSTERS_NOT_USE_ZONE|sdk.OcgDuelMode.TCG_SEGOC_NONPUBLIC|sdk.OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER);
 assert.equal(BigInt(rushMapped.runtimeSpec.flags),sdk.OcgDuelMode.MODE_RUSH|sdk.OcgDuelMode.TRAP_MONSTERS_NOT_USE_ZONE|0x800000000n);
 assert.equal(speed.runtimeSpec.team1.startingLP,4000);assert.equal(rushMapped.runtimeSpec.team1.startingLP,8000);
 assert.equal(speed.scope.openingHandSize,4);assert.equal(rushMapped.scope.openingHandSize,4);
 assert.equal(Object.values(primary).filter(row=>row.sourceTags.ot&64).length,0);
 assert.equal(speed.scope.speedPrintAndEventValidatedByHostRequired,true);assert.equal(speed.scope.technicalPoolMask,2);
 assert.equal(rushMapped.scope.technicalPoolMask,512);assert.equal(speed.scope.officialPoolVerified,false);assert.equal(rushMapped.scope.officialPoolVerified,false);
 observations.modes={speed:speed.runtimeSpec.flags,rush:rushMapped.runtimeSpec.flags,speedLP:4000,rushLP:8000,initialHandSize:4,speedNormalOt64Count:0,speedPrintEventHostValidationRequired:true};
});
for(const format of ['speedDuel','rush'])for(const second of [false,true])await check((second?'Second':'First')+' '+format+' player starts with four physical cards and the native mode performs the correct draw and summon limit',async()=>{
 const fixture=withRival(declaration(format,second)),mapped=C.create(fixture,resources),runtimeOptions=options(mapped.runtimeSpec),duel=await R.create(runtimeOptions),p=mapped.perspective;
 try{
  // READY is the physical declaration; start() may already perform native DP.
  assert.equal(zone(R.decode(duel.getTranscript().snapshots[0]),p,2).length,4);
  let snapshot=await duel.start();snapshot=await advance(duel,snapshot,s=>s.pendingPrompt?.type===11&&s.pendingPrompt.player===p&&s.turn.player===p);
  const before=zone(snapshot,p,2).length,expected=format==='rush'||second?5:4;assert.equal(before,expected);
  assert.equal(snapshot.field.players[0].lp,format==='rush'?8000:4000);assert.equal(snapshot.field.players[1].lp,format==='rush'?8000:4000);
  const ownDraws=duel.getTranscript().messages.filter(m=>m.type===90&&m.player===p);assert.equal(ownDraws.length,expected===5?1:0);
  if(ownDraws.length)assert.equal(ownDraws[0].drawn.length,1);
  snapshot=await summon(duel,snapshot,p);const afterOne=choices(snapshot).filter(c=>c.response.type===1&&c.response.action===0);
  if(format==='rush'){assert(afterOne.length>0);snapshot=await summon(duel,snapshot,p);assert.equal(zone(snapshot,p,4).length,2);}
  else{assert.equal(afterOne.length,0);assert.equal(zone(snapshot,p,4).length,1);}
  assert(placed(snapshot,p,4).every(card=>[1,2,3].includes(card.sequence)));
  let battleObserved=false;
  if(second){const battle=choices(snapshot).find(c=>c.response.type===1&&c.response.action===6);assert(battle);snapshot=await duel.respond(battle.response);snapshot=await advance(duel,snapshot,s=>s.pendingPrompt?.type===10&&s.pendingPrompt.player===p);assert.equal(snapshot.pendingPrompt.to_m2,false);battleObserved=true;}
  const transcript=duel.getTranscript(),beforeFresh=freshFactories,proof=await R.replay(runtimeOptions,transcript);assert(proof.matches);assert.equal(freshFactories,beforeFresh+1);
  observations[format+(second?'Second':'First')]={physicalMainSize:fixture.deck.main.reduce((sum,row)=>sum+row.qty,0),physicalOpening:fixture.openingIds,remainingCount:fixture.remainingDeckIds.length,initialNativeHand:before,nativeDrawCount:ownDraws.length,monsters:placed(snapshot,p,4).map(card=>({code:card.code,sequence:card.sequence})),noMainPhase2Observed:battleObserved,freshReplayVerified:true};
 }finally{await duel.destroy();}
});
await check('Rush natively refills a three-card hand to five on its next own turn and skips Standby',async()=>{
 const fixture=withRival(rushFirst),mapped=C.create(fixture,resources),runtimeOptions=options(mapped.runtimeSpec),duel=await R.create(runtimeOptions);
 try{
  let snapshot=await duel.start();snapshot=await advance(duel,snapshot,s=>s.pendingPrompt?.type===11&&s.pendingPrompt.player===0);
  snapshot=await summon(duel,snapshot,0);snapshot=await summon(duel,snapshot,0);assert.equal(zone(snapshot,0,2).length,3);
  snapshot=await advance(duel,snapshot,s=>s.turn.number===3&&s.pendingPrompt?.type===11&&s.pendingPrompt.player===0);
  assert.equal(zone(snapshot,0,2).length,5);const draws=duel.getTranscript().messages.filter(m=>m.type===90&&m.player===0);assert.equal(draws.length,2);assert.equal(draws[1].drawn.length,2);
  assert(!duel.getTranscript().messages.some(m=>m.type===41&&m.phase===2));
  const proof=await R.replay(runtimeOptions,duel.getTranscript());assert(proof.matches);
  observations.rushRefill={beforeHand:3,afterHand:5,secondOwnTurnNumber:3,drawnCards:draws[1].drawn.map(card=>card.code),standbyPhaseObserved:false,freshReplayVerified:true};
  browserFixtures.rushRefillScenario=structuredClone(fixture);
  browserFixtures.rushRefillHistory=H.fromTranscript(duel.getTranscript());
 }finally{await duel.destroy();}
});
await check('Rush Legend limits come from the exact active source and remain independent from declared row booleans',()=>{
 const legends=Object.entries(rush).filter(([,row])=>(row.sourceTags.ot&1024)&&row.data.type&1&&known.has(row.data.code));assert(legends.length>0);const id=Number(legends[0][0]);
 const bad=structuredClone(rushFirst),row=bad.deck.main.at(-1);assert(row.qty>=1);bad.deck.main[0].qty-=2;bad.deck.main.push({id,qty:2,legend:false,isLegend:false,legendMetadataVerified:true});
 bad.deck.main=bad.deck.main.filter(row=>row.qty>0);const order=bad.deck.main.flatMap(row=>Array(row.qty).fill(row.id));bad.openingIds=order.slice(0,4);bad.remainingDeckIds=order.slice(4);
 assert.throws(()=>C.create(bad,resources),e=>e.code==='NATIVE_LEGEND_CATEGORY_LIMIT');
 const wrong=structuredClone(rushFirst);wrong.deck.side=[{id:speedNormals[0],qty:1}];assert.throws(()=>C.create(wrong,resources),e=>e.code==='NATIVE_NOT_IN_PINNED_RUSH_TECHNICAL_SOURCE');
 observations.rushLegend={exactSourceLegendId:id,sourceOt:rush[id].sourceTags.ot,copies:2,declaredFalseIgnored:true,rejectedBeforeExecution:true};
});
for(const format of ['speedDuel','rush'])await check('Bounded '+format+' recommendations execute their four-card scenario and receive new native replays',async()=>{
 const fixture=declaration(format),mapped=C.create(fixture,resources),runtimeOptions=options(mapped.runtimeSpec),readyCore=await sdk.default({sync:true,wasmBinary});
 const result=await S.search({runtimeOptions:{...runtimeOptions,readyCore},context:fixture.context,perspective:mapped.perspective,ownTurns:1,opponentPolicy:mapped.opponentPolicy,goal:'resources',limits:{maxNodes:220,maxResponses:36,maxMs:10000,maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5}},{runtime:R,decisions:D,yieldControl:async()=>{}});
 assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));assert(result.lines.length>=1&&result.lines.length<=5);
 for(const line of result.lines){assert.equal(line.transcript.spec.players[0].initialHand.length,4);assert.equal(line.transcript.spec.flags,mapped.runtimeSpec.flags);assert(line.replay.pass);const proof=await S.replay(line,{runtimeOptions,context:fixture.context},{runtime:R,decisions:D});assert(proof.pass);assert(placed(R.decode(proof.snapshot),0,4).every(card=>[1,2,3].includes(card.sequence)));}
 observations[format+'Recommendations']={status:result.status,lineCount:result.lines.length,freshSearchReplays:result.lines.every(line=>line.replay.pass),separateFreshReplays:true,coverage:result.coverage};
});
const sourceFiles=['src/app/universal-core-scenario.js','src/app/universal-core-runtime.js','src/app/universal-core-decisions.js','src/app/universal-core-search.js','src/app/universal-core-history.js','tests/universal_core_speed_rush_native.mjs'];
const report={schema:'ygo-native-speed-rush-regressions/v1',pass:true,checks,freshFactories,binding,sourceHashes:Object.fromEntries(sourceFiles.map(file=>[file,sha(fs.readFileSync(path.join(root,file)))])),nativeEngineMocked:false,networkUsed:false,arbitrarySetupUsed:false,fixturesAreTournamentDecks:false,speedPrintedPoolVerified:false,officialDatedLegalityCertified:false,skillsExecuted:false,scope:'NATIVE_TECHNICAL_SPEED_NO_SKILL_AND_RUSH_PHYSICAL_SCENARIOS_NOT_PLATFORM_OR_OFFICIAL_POOL_CERTIFICATION',observations,browserFixtures,universalCertified:false};
const reportPath=path.join(pack,'speed-rush-native-report.json');fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:reportPath}));

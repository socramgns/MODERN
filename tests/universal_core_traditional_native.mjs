/* TCG Traditional shares modern native TCG mechanics. Restriction handling is
 * checked through the existing construction layer using an explicitly synthetic
 * dated list; these fixtures are neither tournament lists nor official pools. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),C=require('../src/app/universal-core-scenario.js'),S=require('../src/app/universal-core-search.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),pack=path.resolve(process.env.YGO_UNIVERSAL_PACK_DIR||path.join(root,'.cache/universal')),vendor=path.join(root,'src/vendor/ocgcore');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex'),read=name=>fs.readFileSync(path.join(pack,name));
const manifest=JSON.parse(read('manifest.json')),cards=JSON.parse(read('card-data.json')),scripts=JSON.parse(read('scripts.json'));
assert.equal(hash(read('card-data.json')),manifest.cardDataHash);assert.equal(hash(read('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptsMap={...scripts.scriptsMap};for(const[alias,target]of Object.entries(scripts.aliases))scriptsMap[alias]=scriptsMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:hash(wasmBinary),sdkHash:hash(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const primary=cards.recordsBySource['cards.cdb'],resources={cardDataMap:cards.cardDataMap,primaryCards:primary,sdk};
const known=new Set(JSON.parse(fs.readFileSync(path.join(root,'src/data/cards.json'),'utf8')).map(row=>row[0]));
const normals=Object.entries(primary).filter(([id,row])=>known.has(Number(id))&&row.data.type===17&&row.data.level>=7&&row.data.alias===0&&(row.sourceTags.ot&2)).map(([id])=>Number(id));
assert(normals.length>=14);
const POT=55144522,GEMINI=69140098,GEARFRIED=423705,GEARFRIED_ALT=423706;
assert.equal(primary[POT].data.type,2);assert(primary[POT].sourceTags.ot&2);assert(known.has(POT));
assert.equal(primary[GEARFRIED_ALT].data.alias,GEARFRIED);
function declaration(stock,opening,goingSecond=false){
 const main=stock.map(row=>({...row})),seen=new Set(main.map(row=>row.id));let total=main.reduce((sum,row)=>sum+row.qty,0);
 for(const id of normals){if(total===40)break;if(seen.has(id))continue;const qty=Math.min(3,40-total);main.push({id,qty});seen.add(id);total+=qty;}
 assert.equal(total,40);const remaining=main.flatMap(row=>Array(row.qty).fill(row.id));
 for(const id of opening){const at=remaining.indexOf(id);assert(at>=0);remaining.splice(at,1);}
 for(let n=remaining.length-1;n>=0;n--)if(remaining[n]===GEMINI){remaining.splice(n,1);remaining.unshift(GEMINI);}
 return{deck:{main,extra:[],side:[]},openingIds:opening.slice(),remainingDeckIds:remaining,context:{format:'tcgTraditional',goingSecond,opponentPolicy:'PASS',nativeOpponentPolicy:'pass-optional',nativeOwnTurns:1,seed:'native-traditional-physical-fixture'}};
}
const basic=second=>declaration([{id:POT,qty:1},{id:GEMINI,qty:3}],[POT,...normals.slice(0,4)],second);
const firstFixture=basic(false),secondFixture=basic(true);
// Use retained native primary metadata rather than trusting deck-row type,
// alias or pool assertions. Only the banlist below is a synthetic fixture.
const metadata=id=>{const row=primary[Number(id)];return row?{id:Number(id),name:row.name,typeBits:row.data.type,alias:row.data.alias,ot:row.sourceTags.ot,source:'cards.cdb'}:null;};
const W={BANLIST_PROFILES:{},YGODataCatalog:{lookup:metadata,rulesCard:metadata,canonicalIdentity:value=>{const id=Number(value?.id??value?.cardId??value),row=metadata(id);return row?{canonicalId:row.alias||id}:null;}}};
const sandbox=vm.createContext({window:W,structuredClone,console,URL,Promise});
vm.runInContext(fs.readFileSync(path.join(root,'src/app/formats.js'),'utf8'),sandbox,{filename:'formats.js'});
const F=W.YGOFormats;await F.ready;
const declaredTCG={format:'tcg',date:'2026-10-19',version:'SYNTHETIC_TRADITIONAL_NATIVE_FIXTURE_376',source:'https://example.org/fixture-restrictions',complete:true,data:[{id:POT,name:primary[POT].name,status:'Forbidden',max:0},{id:GEARFRIED,name:primary[GEARFRIED].name,status:'Forbidden',max:0}]};
assert(F.recordSnapshot('tcg',declaredTCG).pass);
const formatContext=format=>({format,snapshot:F.getSnapshot(format),asOfDate:'2026-12-27'});
const construction=(deck,format='tcgTraditional')=>F.validateDeck(deck,formatContext(format));
let freshFactories=0;
const options=spec=>({coreFactory:init=>{freshFactories++;return sdk.default({...init,wasmBinary});},sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap,spec});
const zone=(snapshot,player,location)=>snapshot.zones.find(row=>row.controller===player&&row.location===location).cards.filter(Boolean);
function choices(snapshot){const out=D.enumerate(snapshot.pendingPrompt,{maxChoices:256,maxWork:10000});assert(!out.unsupportedPrompt,JSON.stringify(R.encode(out)));assert(out.complete,JSON.stringify(out.stopReasons));return out.choices;}
function passive(snapshot){
 const out=choices(snapshot),prompt=snapshot.pendingPrompt;
 if(prompt.type===11)return out.find(c=>c.response.action===7);
 if(prompt.type===10)return out.find(c=>c.response.action===3);
 if(prompt.type===12||prompt.type===13)return out.find(c=>c.response.yes===false);
 if(prompt.type===16)return out.find(c=>c.response.index===null)||out[0];
 return out.find(c=>!c.cancellation)||out[0];
}
async function advance(duel,snapshot,done){
 for(let n=0;n<80;n++){if(done(snapshot))return snapshot;assert.notEqual(snapshot.status,'ENDED');const choice=passive(snapshot);assert(choice,JSON.stringify(R.encode(snapshot.pendingPrompt)));snapshot=await duel.respond(choice.response);}
 assert.fail('Native Traditional fixture did not reach its expected observation');
}
const checks=[],observations={};
async function check(name,run){await run();checks.push(name);console.log('PASS '+name);}
await check('Traditional maps to the canonical format with the same modern TCG native flags and technical pool',()=>{
 const mapped=C.create(firstFixture,resources),advanced=C.create({...firstFixture,context:{...firstFixture.context,format:'tcg'}},resources);
 assert.equal(mapped.format,'tcgTraditional');assert.equal(mapped.scope.format,'tcgTraditional');assert.deepEqual(mapped.runtimeSpec,advanced.runtimeSpec);
 assert.equal(BigInt(mapped.runtimeSpec.flags),sdk.OcgDuelMode.MODE_MR5|sdk.OcgDuelMode.TCG_SEGOC_NONPUBLIC|sdk.OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER);
 assert.equal(mapped.scope.technicalPoolMask,2);assert.equal(mapped.scope.nativeDuelRulesSharedWith,'tcg');
 assert.equal(mapped.scope.officialPoolVerified,false);assert.equal(mapped.scope.officialLegalityCertified,false);
 observations.flags={traditional:mapped.runtimeSpec.flags,advanced:advanced.runtimeSpec.flags,flagNames:mapped.scope.nativeRuleFlags};
});
await check('The existing construction layer derives forbidden-to-limited and admits one declared Pot only in Traditional',()=>{
 const parent=F.getSnapshot('tcg'),child=F.getSnapshot('tcgTraditional');
 assert(F.validateTraditionalDerivation(child,parent).pass);assert.equal(parent.data.find(row=>row.id===POT).max,0);assert.equal(child.data.find(row=>row.id===POT).max,1);
 const traditional=construction(firstFixture.deck),advanced=construction(firstFixture.deck,'tcg');
 assert(traditional.constructionValid,JSON.stringify(traditional.errors));assert(traditional.snapshot.complete);
 assert(!advanced.constructionValid);assert(advanced.errors.some(row=>row.reason==='BANLIST_MAXIMUM'&&row.id===POT&&row.maximum===0&&row.actual===1));
 assert.equal(traditional.officialLegalityCertified,false);
 observations.restrictions={syntheticFixture:true,source:declaredTCG.source,version:declaredTCG.version,traditionalPotMaximum:1,advancedPotMaximum:0,derivationVerified:true};
});
await check('Two physical copies across Main and Side exceed the Traditional maximum while preserving the source deck',()=>{
 const deck=structuredClone(firstFixture.deck);deck.side=[{id:POT,qty:1}];const saved=JSON.stringify(deck),audit=construction(deck);
 assert(!audit.constructionValid);assert(audit.errors.some(row=>row.reason==='BANLIST_MAXIMUM'&&row.id===POT&&row.maximum===1&&row.actual===2));
 assert.equal(JSON.stringify(deck),saved);assert.equal(construction(firstFixture.deck).constructionValid,true);
 observations.crossZoneLimits={mainCopies:1,sideCopies:1,maximum:1,rejectedBeforeNativeExecution:true};
});
await check('Real primary alternate prints share the derived restriction family across Main and Side',()=>{
 const fixture=declaration([{id:GEARFRIED,qty:1}],[GEARFRIED,...normals.slice(0,4)]),valid=construction(fixture.deck);
 assert(valid.constructionValid,JSON.stringify(valid.errors));fixture.deck.side=[{id:GEARFRIED_ALT,qty:1}];
 const audit=construction(fixture.deck);assert(!audit.constructionValid);assert(audit.errors.some(row=>row.reason==='BANLIST_MAXIMUM'&&row.id===GEARFRIED&&row.maximum===1&&row.actual===2));
 observations.aliasLimits={canonical:GEARFRIED,alternate:GEARFRIED_ALT,nativeAlias:primary[GEARFRIED_ALT].data.alias,maximum:1,actual:2,copyFamilySource:'PINNED_PRIMARY_CARD_DATA'};
});
for(const second of [false,true])await check((second?'Second':'First')+' Traditional player executes actual Pot of Greed from forty physical cards and receives a new native replay',async()=>{
 const fixture=basic(second);assert(construction(fixture.deck).constructionValid);
 const mapped=C.create(fixture,resources),runtimeOptions=options(mapped.runtimeSpec),duel=await R.create(runtimeOptions),owner=mapped.perspective;
 try{
  let snapshot=await duel.start();assert.equal(zone(snapshot,owner,2).length,5);
  snapshot=await advance(duel,snapshot,s=>s.turn.player===owner&&s.pendingPrompt?.type===11);
  const beforeHand=zone(snapshot,owner,2).length;assert.equal(beforeHand,second?6:5);
  if(second)assert(duel.getTranscript().messages.some(message=>message.type===90&&message.player===1&&message.drawn.some(card=>card.code===GEMINI)));
  else assert.equal(duel.getTranscript().messages.filter(message=>message.type===90&&message.player===0).length,0);
  const activate=choices(snapshot).find(choice=>choice.response.type===1&&choice.response.action===5&&choice.selectionRefs.some(ref=>ref.code===POT));assert(activate);
  snapshot=await duel.respond(activate.response);snapshot=await advance(duel,snapshot,s=>s.pendingPrompt?.type===11&&zone(s,owner,16).some(card=>card.code===POT));
  assert.equal(zone(snapshot,owner,2).length,beforeHand+1);assert.equal(snapshot.field.players[0].lp,8000);assert.equal(snapshot.field.players[1].lp,8000);
  const transcript=duel.getTranscript(),draws=transcript.messages.filter(message=>message.type===90&&message.player===owner);
  const potDraw=draws.find(message=>message.drawn.length===2);assert(potDraw);assert(potDraw.drawn.every(card=>card.code===GEMINI));
  const before=freshFactories,proof=await R.replay(runtimeOptions,transcript);assert(proof.matches);assert.equal(freshFactories,before+1);
  observations[second?'second':'first']={owner,turn:snapshot.turn.number,physicalOpening:fixture.openingIds,remainingCount:fixture.remainingDeckIds.length,beforeHand,afterHand:zone(snapshot,owner,2).length,potDrawnCards:potDraw.drawn.map(card=>card.code),freshReplayVerified:true};
 }finally{await duel.destroy();}
});
await check('Bounded Traditional recommendations retain their context, execute the legal effect and receive independent native replay',async()=>{
 assert(construction(firstFixture.deck).constructionValid);
 const mapped=C.create(firstFixture,resources),runtimeOptions=options(mapped.runtimeSpec),readyCore=await sdk.default({sync:true,wasmBinary});
 const result=await S.search({runtimeOptions:{...runtimeOptions,readyCore},context:firstFixture.context,perspective:mapped.perspective,ownTurns:1,opponentPolicy:mapped.opponentPolicy,goal:'resources',limits:{maxNodes:240,maxResponses:40,maxMs:14000,maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5}},{runtime:R,decisions:D,yieldControl:async()=>{}});
 assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));assert(result.lines.length>=1&&result.lines.length<=5);
 assert(result.lines.some(line=>line.transcript.messages.some(message=>message.type===90&&message.player===0&&message.drawn.length===2)));
 for(const line of result.lines){assert.equal(line.context.format,'tcgTraditional');assert.equal(line.transcript.spec.flags,mapped.runtimeSpec.flags);assert(line.replay.pass);assert((await S.replay(line,{runtimeOptions,context:firstFixture.context},{runtime:R,decisions:D})).pass);}
 await assert.rejects(()=>S.replay(result.lines[0],{runtimeOptions,context:{...firstFixture.context,format:'tcg'}},{runtime:R,decisions:D}),error=>error.code==='SEARCH_CONTEXT_MISMATCH');
 const forged=structuredClone(result.lines[0]);forged.metrics.handCards++;
 await assert.rejects(()=>S.replay(forged,{runtimeOptions,context:firstFixture.context},{runtime:R,decisions:D}),error=>error.code==='SEARCH_OUTCOME_MISMATCH');
 observations.recommendations={lines:result.lines.length,nodes:result.stats.nodes,stopReasons:result.coverage.stopReasons,effectDrawFound:true,freshReplayForEveryLine:true,wrongFormatContextRejected:true,forgedMetricsRejected:true};
});
const sourceFiles=['src/app/universal-core-scenario.js','src/app/formats.js','src/app/universal-core-search.js','tests/universal_core_traditional_native.mjs'];
const report={schema:'ygo-native-traditional-tests/v1',pass:true,checks,binding,assetManifestSha256:hash(read('manifest.json')),sourceHashes:Object.fromEntries(sourceFiles.map(name=>[name,hash(fs.readFileSync(path.join(root,name)))])),freshFactories,nativeEngineMocked:false,networkUsed:false,restrictionSnapshotIsSynthetic:true,officialPoolVerified:false,officialLegalityCertified:false,universalCertified:false,scope:'PINNED_MODERN_TCG_SHARED_RULESET_AND_DECLARED_TRADITIONAL_CONSTRUCTION_FIXTURES_ONLY',observations,browserFixtures:{first:firstFixture,second:secondFixture}};
const output=path.join(root,'.cache/universal/traditional-native-report.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:output}));

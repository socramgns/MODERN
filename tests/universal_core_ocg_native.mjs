/* Real OCG-modern mapping and native execution against the pinned core.
 * These complete physical declarations are test fixtures, not tournament lists.
 * Technical source tags do not certify official availability on a given date.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),C=require('../src/app/universal-core-scenario.js'),S=require('../src/app/universal-core-search.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),pack=path.resolve(process.env.YGO_UNIVERSAL_PACK_DIR||path.join(root,'.cache/universal')),vendor=path.join(root,'src/vendor/ocgcore');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex'),read=name=>fs.readFileSync(path.join(pack,name));
const manifest=JSON.parse(read('manifest.json')),cards=JSON.parse(read('card-data.json')),scripts=JSON.parse(read('scripts.json'));
assert.equal(hash(read('card-data.json')),manifest.cardDataHash);assert.equal(hash(read('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptMap={...scripts.scriptsMap};for(const[alias,target]of Object.entries(scripts.aliases))scriptMap[alias]=scriptMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:hash(wasmBinary),sdkHash:hash(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const primary=cards.recordsBySource['cards.cdb'],resources={cardDataMap:cards.cardDataMap,primaryCards:primary,sdk};
const known=new Set(JSON.parse(fs.readFileSync(path.join(root,'src/data/cards.json'),'utf8')).map(row=>row[0]));
const normals=Object.entries(primary).filter(([id,row])=>known.has(Number(id))&&row.data.type===17&&row.data.level>=7&&row.data.alias===0&&(row.sourceTags.ot&3)===3).map(([id])=>Number(id));
assert(normals.length>=14);
function declaration(stock,opening,format='ocg',goingSecond=false){
 const main=stock.map(row=>({...row})),seen=new Set(main.map(row=>row.id));let total=main.reduce((sum,row)=>sum+row.qty,0);
 for(const id of normals){if(total===40)break;if(seen.has(id))continue;const qty=Math.min(3,40-total);main.push({id,qty});seen.add(id);total+=qty;}
 assert.equal(total,40);const remaining=main.flatMap(row=>Array(row.qty).fill(row.id));
 for(const id of opening){const at=remaining.indexOf(id);assert(at>=0);remaining.splice(at,1);}
 for(let n=remaining.length-1;n>=0;n--)if(remaining[n]===69140098){remaining.splice(n,1);remaining.unshift(69140098);}
 return{deck:{main,extra:[],side:[]},openingIds:opening.slice(),remainingDeckIds:remaining,context:{format,goingSecond,opponentPolicy:'PASS',nativeOpponentPolicy:'pass-optional',nativeOwnTurns:1,seed:'native-ocg-physical-fixture'}};
}
const basic=second=>declaration([{id:70368879,qty:1},{id:69140098,qty:3}],[70368879,...normals.slice(0,4)],'ocg',second);
const firstFixture=basic(false),secondFixture=basic(true);
const exclusive=10476868;
assert.equal(primary[exclusive].sourceTags.ot,1);assert.equal(primary[exclusive].data.type,17);assert.equal(primary[exclusive].data.level,4);
const exclusiveFixture=declaration([{id:exclusive,qty:1}],[exclusive,...normals.slice(0,4)]);
let freshFactories=0;
const options=spec=>({coreFactory:init=>{freshFactories++;return sdk.default({...init,wasmBinary});},sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap:scriptMap,spec});
const zone=(snapshot,player,location)=>snapshot.zones.find(row=>row.controller===player&&row.location===location).cards.filter(Boolean);
function choices(snapshot){const result=D.enumerate(snapshot.pendingPrompt,{maxChoices:256,maxWork:10000});assert(!result.unsupportedPrompt,JSON.stringify(R.encode(result)));assert(result.complete,JSON.stringify(result.stopReasons));return result.choices;}
function passive(snapshot){
 const all=choices(snapshot),p=snapshot.pendingPrompt;
 if(p.type===11)return all.find(c=>c.response.action===7);
 if(p.type===10)return all.find(c=>c.response.action===3);
 if(p.type===12||p.type===13)return all.find(c=>c.response.yes===false);
 if(p.type===16)return all.find(c=>c.response.index===null)||all[0];
 return all.find(c=>!c.cancellation)||all[0];
}
async function advance(duel,snapshot,done){
 for(let i=0;i<80;i++){if(done(snapshot))return snapshot;assert.notEqual(snapshot.status,'ENDED');const choice=passive(snapshot);assert(choice,JSON.stringify(R.encode(snapshot.pendingPrompt)));snapshot=await duel.respond(choice.response);}
 assert.fail('Native OCG fixture did not reach its expected observation');
}
const checks=[],observations={};
async function check(name,run){await run();checks.push(name);console.log('PASS '+name);}
await check('Pinned SDK maps modern OCG and TCG to distinct native flags with dated availability left uncertified',()=>{
 const ocg=C.create(firstFixture,resources),tcg=C.create({...firstFixture,context:{...firstFixture.context,format:'tcg'}},resources);
 assert.equal(ocg.runtimeSpec.flags,String(sdk.OcgDuelMode.MODE_MR5));
 const tcgOnly=sdk.OcgDuelMode.TCG_SEGOC_NONPUBLIC|sdk.OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER;
 assert.equal(BigInt(ocg.runtimeSpec.flags)&tcgOnly,0n);assert.equal(BigInt(tcg.runtimeSpec.flags),sdk.OcgDuelMode.MODE_MR5|tcgOnly);
 assert.equal(BigInt(ocg.runtimeSpec.flags)&sdk.OcgDuelMode.FIRST_TURN_DRAW,0n);
 assert.equal(ocg.scope.technicalPoolMask,1);assert.equal(tcg.scope.technicalPoolMask,2);assert.equal(ocg.scope.officialPoolVerified,false);assert.equal(ocg.scope.officialLegalityCertified,false);
 observations.flags={ocg:ocg.runtimeSpec.flags,tcg:tcg.runtimeSpec.flags,ocgFlagNames:ocg.scope.nativeRuleFlags,tcgFlagNames:tcg.scope.nativeRuleFlags};
});
for(const second of [false,true])await check((second?'Second':'First')+' OCG player uses a complete forty-card declaration, native draws and a fresh effect replay',async()=>{
 const fixture=basic(second),mapped=C.create(fixture,resources),runtimeOptions=options(mapped.runtimeSpec),duel=await R.create(runtimeOptions),owner=mapped.perspective;
 try{
  let snapshot=await duel.start();assert.equal(zone(snapshot,owner,2).length,5);
  snapshot=await advance(duel,snapshot,s=>s.turn.player===owner&&s.pendingPrompt?.type===11);
  const handBefore=zone(snapshot,owner,2).length;assert.equal(handBefore,second?6:5);
  if(second)assert(duel.getTranscript().messages.some(m=>m.type===90&&m.player===1&&m.drawn.some(c=>c.code===69140098)));
  else assert.equal(duel.getTranscript().messages.filter(m=>m.type===90&&m.player===0).length,0);
  const activate=choices(snapshot).find(c=>c.response.type===1&&c.response.action===5&&c.selectionRefs.some(ref=>ref.code===70368879));assert(activate);
  snapshot=await duel.respond(activate.response);
  snapshot=await advance(duel,snapshot,s=>s.pendingPrompt?.type===11&&zone(s,owner,16).some(card=>card.code===70368879));
  assert.equal(snapshot.field.players[1-owner].lp,9000);assert.equal(zone(snapshot,owner,2).length,handBefore);
  const transcript=duel.getTranscript(),draws=transcript.messages.filter(m=>m.type===90&&m.player===owner);
  assert.equal(draws.length,second?2:1);assert(draws.every(m=>m.drawn.some(card=>card.code===69140098)));
  const before=freshFactories,proof=await R.replay(runtimeOptions,transcript);assert(proof.matches);assert.equal(freshFactories,before+1);
  observations[second?'second':'first']={owner,turn:snapshot.turn.number,physicalOpening:fixture.openingIds,remainingCount:fixture.remainingDeckIds.length,handBefore,nativeDraws:draws.length,opponentLP:snapshot.field.players[1-owner].lp,freshReplayVerified:true};
 }finally{await duel.destroy();}
});
await check('An exact OCG-only primary passcode is natively summoned and rejected from TCG technical construction',async()=>{
 assert.throws(()=>C.create({...exclusiveFixture,context:{...exclusiveFixture.context,format:'tcg'}},resources),e=>e.code==='NATIVE_NOT_IN_PINNED_TCG_TECHNICAL_SOURCE');
 const mapped=C.create(exclusiveFixture,resources),runtimeOptions=options(mapped.runtimeSpec),duel=await R.create(runtimeOptions);
 try{
  let snapshot=await duel.start();const summon=choices(snapshot).find(c=>c.response.type===1&&c.response.action===0&&c.selectionRefs.some(ref=>ref.code===exclusive));assert(summon);
  snapshot=await duel.respond(summon.response);snapshot=await advance(duel,snapshot,s=>s.pendingPrompt?.type===11&&zone(s,0,4).some(card=>card.code===exclusive));
  assert(zone(snapshot,0,4).some(card=>card.code===exclusive));assert((await R.replay(runtimeOptions,duel.getTranscript())).matches);
  observations.ocgOnlyPasscode={id:exclusive,name:primary[exclusive].name,technicalTag:primary[exclusive].sourceTags.ot,nativeSummonVerified:true,tcgTechnicalSourceRejected:true,officialDateCertified:false};
 }finally{await duel.destroy();}
});
await check('Bounded OCG recommendations use their declared flags and each receives a fresh native replay',async()=>{
 const mapped=C.create(firstFixture,resources),runtimeOptions=options(mapped.runtimeSpec),readyCore=await sdk.default({sync:true,wasmBinary});
 const result=await S.search({runtimeOptions:{...runtimeOptions,readyCore},context:firstFixture.context,perspective:mapped.perspective,ownTurns:1,opponentPolicy:mapped.opponentPolicy,goal:'resources',limits:{maxNodes:240,maxResponses:40,maxMs:14000,maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5}},{runtime:R,decisions:D,yieldControl:async()=>{}});
 assert(result.pass,JSON.stringify({status:result.status,stats:result.stats,coverage:result.coverage}));assert(result.lines.length>=1&&result.lines.length<=5);
 for(const line of result.lines){assert.equal(line.context.format,'ocg');assert.equal(line.transcript.spec.flags,String(sdk.OcgDuelMode.MODE_MR5));assert(line.replay.pass);assert((await S.replay(line,{runtimeOptions,context:firstFixture.context},{runtime:R,decisions:D})).pass);}
 const tcg=C.create({...firstFixture,context:{...firstFixture.context,format:'tcg'}},resources);
 await assert.rejects(()=>S.replay(result.lines[0],{runtimeOptions:options(tcg.runtimeSpec),context:firstFixture.context},{runtime:R,decisions:D}),e=>e.code==='SPEC_MISMATCH');
 const altered=structuredClone(result.lines[0]);altered.metrics.handCards+=1;
 await assert.rejects(()=>S.replay(altered,{runtimeOptions,context:firstFixture.context},{runtime:R,decisions:D}),e=>e.code==='SEARCH_OUTCOME_MISMATCH');
 observations.recommendations={lines:result.lines.length,nodes:result.stats.nodes,stopReasons:result.coverage.stopReasons,freshReplayForEveryLine:true,tcgFlagsRejected:true,metricTamperingRejected:true};
});
await check('Tin Goldfish and Kagetokage expose different actual public/private trigger prompts under OCG and TCG',async()=>{
 const probes={};
 for(const format of ['ocg','tcg']){
  const fixture=declaration([{id:18063928,qty:1},{id:94656263,qty:1},{id:69140098,qty:1}],[18063928,94656263,69140098,...normals.slice(0,2)],format),mapped=C.create(fixture,resources),runtimeOptions=options(mapped.runtimeSpec),duel=await R.create(runtimeOptions);
  try{
   let snapshot=await duel.start();const summon=choices(snapshot).find(c=>c.response.type===1&&c.response.action===0&&c.selectionRefs.some(ref=>ref.code===18063928));assert(summon);
   snapshot=await duel.respond(summon.response);
   snapshot=await advance(duel,snapshot,s=>(s.pendingPrompt?.type===12||s.pendingPrompt?.type===16)&&(s.pendingPrompt.code===18063928||s.pendingPrompt.selects?.some(card=>card.code===18063928||card.code===94656263)));
   const prompt=R.encode(snapshot.pendingPrompt);probes[format]={flags:mapped.runtimeSpec.flags,firstTriggerPrompt:prompt,freshReplayVerified:(await R.replay(runtimeOptions,duel.getTranscript())).matches};
   assert(probes[format].freshReplayVerified);
  }finally{await duel.destroy();}
 }
 observations.segoc=probes;
 console.log('Native SEGOC observations '+JSON.stringify(probes));
 assert.equal(probes.ocg.firstTriggerPrompt.type,12);assert.equal(probes.ocg.firstTriggerPrompt.code,18063928);
 assert.equal(probes.tcg.firstTriggerPrompt.type,16);assert.deepEqual(probes.tcg.firstTriggerPrompt.selects.map(card=>card.code).sort((a,b)=>a-b),[18063928,94656263]);
});
const report={schema:'ygo-native-ocg-tests/v1',pass:true,checks,binding,assetManifestSha256:hash(read('manifest.json')),scenarioSourceSha256:hash(fs.readFileSync(path.join(root,'src/app/universal-core-scenario.js'))),searchSourceSha256:hash(fs.readFileSync(path.join(root,'src/app/universal-core-search.js'))),testSourceSha256:hash(fs.readFileSync(fileURLToPath(import.meta.url))),freshFactories,nativeEngineMocked:false,networkUsed:false,officialPoolVerified:false,officialLegalityCertified:false,universalCertified:false,scope:'PINNED_MODERN_OCG_RULESET_AND_DECLARED_NATIVE_REGRESSION_FIXTURES_ONLY',observations,browserFixtures:{first:firstFixture,second:secondFixture,ocgOnly:exclusiveFixture}};
const output=path.join(root,'.cache/universal/ocg-native-report.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:output}));

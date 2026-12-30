/* Real native ANNOUNCE_CARD trajectories over the pinned data/script/core tuple.
 * These protocol fixtures verify declaration, filtering, cost and consequences;
 * they do not assert search discovery, strategic quality or an official name pool.
 * --protocol-discovery is a cache-only diagnostic: it bypasses declaration
 * enumeration and writes a distinct non-acceptance report with pass:false.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';

const require=createRequire(import.meta.url);
const R=require('../src/app/universal-core-runtime.js');
const D=require('../src/app/universal-core-decisions.js');
const H=require('../src/app/universal-core-history.js');
const C=require('../src/app/universal-core-scenario.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const packs=path.join(root,'.cache/universal');
const vendor=path.join(root,'src/vendor/ocgcore');
const discovery=process.argv.includes('--protocol-discovery');
const output=path.join(packs,'analysis-edopro378/announce-native',discovery?'protocol-discovery':'validated');
fs.mkdirSync(output,{recursive:true});
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const read=name=>fs.readFileSync(path.join(packs,name));
const manifest=JSON.parse(read('manifest.json'));
const cards=JSON.parse(read('card-data.json'));
const scripts=JSON.parse(read('scripts.json'));
assert.equal(sha(read('card-data.json')),manifest.cardDataHash);
assert.equal(sha(read('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptsMap={...scripts.scriptsMap};
for(const[alias,target]of Object.entries(scripts.aliases))scriptsMap[alias]=scriptsMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs')));
const wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const sourceFiles=['src/app/universal-core-runtime.js','src/app/universal-core-decisions.js','src/app/universal-core-history.js','src/app/universal-core-scenario.js','tests/universal_announce_card_native.mjs'];
const sourceHashes=Object.fromEntries(sourceFiles.map(name=>[name,sha(fs.readFileSync(path.join(root,name)))]));
const primary=cards.recordsBySource['cards.cdb'];
const resources={cardDataMap:cards.cardDataMap,primaryCards:primary,recordsBySource:cards.recordsBySource,sdk};
const normals=Object.entries(primary).filter(([,r])=>r.data.type===17&&r.data.level<=4&&r.data.alias===0&&(r.sourceTags.ot&2)).map(([code])=>Number(code)).slice(0,15);
assert(normals.length>=15);
const PROHIBITION=43711255,LULLABY=39238953,UPSTART=70368879,BLUE_EYES=89631139,UTOPIA=84013237;
let freshFactories=0;
const factory=init=>{freshFactories++;return sdk.default({...init,wasmBinary});};
const runtimeOptions=source=>({coreFactory:factory,sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap,spec:C.create(source,resources).runtimeSpec});
const zone=(s,p,l)=>s.zones.find(row=>row.controller===p&&row.location===l).cards.filter(Boolean);
const physical=deck=>deck.main.flatMap(row=>Array(row.qty).fill(row.id));
function deck(required,extra=[]){
 const rows=required.map(row=>({...row}));let size=rows.reduce((n,row)=>n+row.qty,0);
 for(const id of normals){if(rows.some(row=>row.id===id))continue;const qty=Math.min(3,40-size);if(qty)rows.push({id,qty});size+=qty;if(size===40)break;}
 assert.equal(size,40);return{main:rows,extra:extra.map(id=>({id,qty:1})),side:[]};
}
function remaining(deck,opening){const all=physical(deck);for(const id of opening){const at=all.indexOf(id);assert(at>=0);all.splice(at,1);}assert.equal(all.length,35);return all;}
function scenario(name,own,rival,opening,rivalOpening){return{name,deck:own,openingIds:opening,remainingDeckIds:remaining(own,opening),opponentDeck:rival,opponentOpeningIds:rivalOpening,opponentRemainingDeckIds:remaining(rival,rivalOpening),context:{format:'tcg',goingSecond:false,opponentPolicy:'PASS',nativeOpponentPolicy:'explore-declared',nativeOwnTurns:1,seed:'native-announce-'+name}};}
const fixtures={
 prohibition:scenario('prohibition',deck([{id:PROHIBITION,qty:1}]),deck([{id:UPSTART,qty:1}]),[PROHIBITION,...normals.slice(0,4)],[UPSTART,...normals.slice(0,4)]),
 lullaby:scenario('lullaby',deck([{id:LULLABY,qty:1}],[UTOPIA]),deck([{id:BLUE_EYES,qty:3}],[UTOPIA]),[LULLABY,...normals.slice(0,4)],normals.slice(0,5))
};
for(const f of Object.values(fixtures)){
 assert.equal(physical(f.deck).length,40);assert.equal(physical(f.opponentDeck).length,40);
 assert.deepEqual([...f.openingIds,...f.remainingDeckIds].sort((a,b)=>a-b),physical(f.deck).sort((a,b)=>a-b));
 assert.deepEqual([...f.opponentOpeningIds,...f.opponentRemainingDeckIds].sort((a,b)=>a-b),physical(f.opponentDeck).sort((a,b)=>a-b));
}
function enumeration(snapshot,limits={}){
 const options={maxChoices:4096,maxWork:100000,...limits};
 if(snapshot.pendingPrompt.type===142){
  assert.equal(typeof D.prepareAnnouncementOptions,'function','The ANNOUNCE_CARD bridge must expose the validated lazy context API');
  Object.assign(options,D.prepareAnnouncementOptions(cards.cardDataMap,sdk));
 }
 const value=D.enumerate(snapshot.pendingPrompt,options);
 assert.equal(value.unsupportedPrompt,false,JSON.stringify(R.encode(value)));
 return value;
}
function passive(snapshot,choices){
 const p=snapshot.pendingPrompt;
 if(p.type===11)return choices.find(c=>c.response.action===7);
 if(p.type===10)return choices.find(c=>c.response.action===3);
 if(p.type===16)return choices.find(c=>c.response.index===null)||choices[0];
 if(p.type===12||p.type===13)return choices.find(c=>c.response.yes===false);
 if(p.type===14)return choices.find(c=>c.response.index===0)||choices[0];
 return choices.find(c=>!c.cancellation)||choices[0];
}
const has=(choices,code,action)=>choices.find(c=>(action===undefined||c.response.action===action)&&c.selectionRefs?.some(ref=>ref.code===code));
function write(name,value){fs.writeFileSync(path.join(output,name),JSON.stringify(R.encode(value),null,2)+'\n');}
async function trajectory(name,source,choose,done){
 const options=runtimeOptions(source),duel=await R.create(options),steps=[],announcements=[],beforeDeclarationHistories=[];
 try{
  let snapshot=await duel.start();
  for(let index=0;index<140&&!done(snapshot,steps);index++){
   assert.equal(snapshot.status,'WAITING');const prompt=snapshot.pendingPrompt;let list,enumerationProof=null;
   if(prompt.type===142)beforeDeclarationHistories.push(H.fromTranscript(duel.getTranscript()));
   if(prompt.type===142&&discovery){list=[];enumerationProof={mode:'DIRECT_PROTOCOL_DISCOVERY_NOT_ENUMERATION_ACCEPTANCE'};}
   else{
    const e=enumeration(snapshot,prompt.type===142?{maxChoices:50000,maxWork:100000}:{});
    assert(e.choices.length,JSON.stringify(R.encode(e)));list=e.choices;
    if(prompt.type===142){
     assert.equal(e.complete,true,JSON.stringify(e.stopReasons));
     const limited=enumeration(snapshot,{maxChoices:1,maxWork:100000});
     assert.equal(limited.complete,false);assert(limited.stopReasons.length>0);
     const tinyWork=enumeration(snapshot,{maxChoices:50000,maxWork:1});
     assert.equal(tinyWork.complete,false);assert(tinyWork.stopReasons.length>0);
     enumerationProof={mode:'ACTUAL_FULL_TECHNICAL_CATALOGUE_AND_SDK_PREDICATE',candidateCount:list.length,complete:e.complete,stopReasons:e.stopReasons,limitedChoiceCount:limited.choices.length,limitedStopReasons:limited.stopReasons,limitedWorkStopReasons:tinyWork.stopReasons,selectedHighPasscodeRepresentable:list.some(c=>c.response.card===BLUE_EYES),spellsExcluded:!list.some(c=>c.response.card===PROHIBITION),extraExcluded:!list.some(c=>c.response.card===UTOPIA)};
    }
   }
   const choice=choose(snapshot,list,steps,enumerationProof);
   assert(choice,'Missing native choice '+JSON.stringify(R.encode({prompt,steps:steps.slice(-3)})));
   if(prompt.type===142)announcements.push({prompt:R.encode(prompt),response:R.encode(choice.response),enumeration:enumerationProof});
   steps.push({turn:snapshot.turn.number,player:prompt.player,promptType:prompt.type,prompt:R.encode(prompt),response:R.encode(choice.response),refs:R.encode(choice.selectionRefs||[]),label:choice.label||null});
   snapshot=await duel.respond(choice.response);
  }
  assert(done(snapshot,steps),'Native trajectory did not reach the declared observation');
  const transcript=duel.getTranscript();write(name+'.source.json',source);write(name+'.transcript.json',transcript);write(name+'.decisions.json',steps);
  const replay=await R.replay(options,transcript);assert(replay.matches,'A newly created native instance must reproduce every message and query');
  const token=await H.prepare(H.fromTranscript(transcript),{runtimeOptions:options},{runtime:R,decisions:D,history:H});
  assert.equal(token.responseCount,transcript.responses.length);
  return{source,snapshot,steps,announcements,beforeDeclarationHistories,transcript,history:token.descriptor,replayMatches:true,transcriptSha256:sha(fs.readFileSync(path.join(output,name+'.transcript.json')))};
 }catch(error){write(name+'.failure.json',{error:String(error),steps,announcements});throw error;}
 finally{await duel.destroy();}
}
const checks=[],observations={},browserFixtures={};
async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}

await check('The identical rival hand can activate Upstart when the first player does not resolve Prohibition',async()=>{
 const result=await trajectory('prohibition-control',fixtures.prohibition,(s,list)=>passive(s,list),s=>{
  if(s.turn.number!==2||s.pendingPrompt?.type!==11||s.pendingPrompt.player!==1)return false;
  assert(zone(s,0,2).some(c=>c.code===PROHIBITION));
  assert(!zone(s,0,8).some(c=>c.code===PROHIBITION));
  assert(zone(s,1,2).some(c=>c.code===UPSTART));
  assert(s.pendingPrompt.activates.some(c=>c.code===UPSTART),'The same rival native activation must be offered without the named-card restriction');
  return true;
 });
 assert.equal(result.announcements.length,0);
 observations.prohibitionControl={samePhysicalScenarioAndSeed:true,rivalUpstartActuallyOffered:true,prohibitionStillInOwnHand:true,history:result.history,freshReplay:true,transcriptSha256:result.transcriptSha256};
 browserFixtures.prohibitionControl={scenario:result.source,history:H.fromTranscript(result.transcript)};
});

await check('Prohibition declares a real card and its resolved name prevents that rival hand card from activating',async()=>{
 let activated=false,declared=false,resolved=false,checkedRival=false,announcementProof=null;
 const result=await trajectory('prohibition',fixtures.prohibition,(s,list,steps,proof)=>{
  const p=s.pendingPrompt;
  if(p.type===142){assert.equal(p.player,0);declared=true;announcementProof=proof;return discovery?{response:{type:18,card:UPSTART},label:'Direct diagnostic declaration'}:list.find(c=>c.response.card===UPSTART);}
  if(p.type===11&&p.player===0&&s.turn.number===1){
   if(!activated){activated=true;return has(list,PROHIBITION,5);}
   if(declared){resolved=true;assert(zone(s,0,8).some(c=>c.code===PROHIBITION));}
  }
  return passive(s,list);
 },s=>{
  if(s.turn.number!==2||s.pendingPrompt?.type!==11||s.pendingPrompt.player!==1)return false;
  assert(resolved);assert(zone(s,1,2).some(c=>c.code===UPSTART));
  assert(!s.pendingPrompt.activates.some(c=>c.code===UPSTART),'The prohibited native activation must not be offered');checkedRival=true;return true;
 });
 assert(declared&&resolved&&checkedRival);assert.equal(result.snapshot.field.players[0].lp,8000);
 const hint=R.decode(result.transcript).messages.find(m=>m.type===160&&m.card_hint===2&&String(m.description)===String(UPSTART));
 assert(hint,'The native CARD_HINT must retain the actual declared name');
 assert.equal(result.history.initialSpecSha256,observations.prohibitionControl.history.initialSpecSha256,'Control and restricted runs must start from the identical native physical specification');
 observations.prohibition={declaredCardId:UPSTART,actualCardHint:R.encode(hint),nativeBlockedRivalActivation:true,originalRivalHandCardRetained:true,lpCost:0,announcementProof,history:result.history,freshReplay:true,transcriptSha256:result.transcriptSha256};
 assert.equal(result.beforeDeclarationHistories.length,1);
 browserFixtures.prohibition={scenario:result.source,history:H.fromTranscript(result.transcript),beforeDeclarationHistory:result.beforeDeclarationHistories[0],prefixCapturedFromActualPausedNativeInstance:true,announcedCardId:UPSTART};
});

await check('Lullaby declares a permitted high-passcode main-deck monster, pays its actual 2000LP and transfers the rival card',async()=>{
 let activated=false,declared=false,transferred=false,announcementProof=null;
 const result=await trajectory('lullaby',fixtures.lullaby,(s,list,steps,proof)=>{
  const p=s.pendingPrompt;
  if(p.type===142){
   assert.equal(s.field.players[0].lp,6000,'The LP cost must already be paid before naming a card');
   declared=true;announcementProof=proof;
   if(!discovery){assert(proof.selectedHighPasscodeRepresentable);assert(proof.spellsExcluded);assert(proof.extraExcluded);}
   return discovery?{response:{type:18,card:BLUE_EYES},label:'Direct diagnostic declaration'}:list.find(c=>c.response.card===BLUE_EYES);
  }
  if(p.type===11&&p.player===0&&s.turn.number===1&&!activated){activated=true;return has(list,LULLABY,5);}
  if(p.type===15&&p.player===1)return has(list,BLUE_EYES)||passive(s,list);
  if(p.type===14&&p.player===1)return list.find(c=>c.response.index===0)||list[0];
  if(declared&&p.type===11&&p.player===0&&zone(s,0,2).some(c=>c.code===BLUE_EYES))transferred=true;
  return passive(s,list);
 },s=>declared&&s.pendingPrompt?.type===11&&s.pendingPrompt.player===0&&zone(s,0,2).some(c=>c.code===BLUE_EYES));
 transferred=zone(result.snapshot,0,2).some(c=>c.code===BLUE_EYES);assert(transferred);
 assert.equal(result.snapshot.field.players[0].lp,6000);assert.equal(result.snapshot.field.players[1].lp,8000);
 assert.equal(zone(result.snapshot,0,16).filter(c=>c.code===LULLABY).length,1);
 const move=R.decode(result.transcript).messages.find(m=>m.type===50&&m.card===BLUE_EYES&&m.from.location===1&&m.to.location===2&&m.from.controller===1&&m.to.controller===0);
 assert(move,'The actual native MOVE must identify the rival Deck to own Hand transfer');
 observations.lullaby={declaredCardId:BLUE_EYES,lpCost:2000,rivalMainDeckCardTransferred:true,nativeMove:R.encode(move),spellInOwnGraveyard:true,announcementProof,history:result.history,freshReplay:true,transcriptSha256:result.transcriptSha256};
 assert.equal(result.beforeDeclarationHistories.length,1);
 browserFixtures.lullaby={scenario:result.source,history:H.fromTranscript(result.transcript),beforeDeclarationHistory:result.beforeDeclarationHistories[0],prefixCapturedFromActualPausedNativeInstance:true,announcedCardId:BLUE_EYES};
});

for(const[name,hash]of Object.entries(sourceHashes))assert.equal(sha(fs.readFileSync(path.join(root,name))),hash,'Source changed during native verification: '+name);
const report={schema:'ygo-native-announce-card-regressions/v1',pass:!discovery,protocolDiscoveryCompleted:discovery,checks,observations,binding,freshFactories,sourceHashes,nativeEngineMocked:false,announcementEnumerationTested:!discovery,officialDatedNamePoolCertified:false,searchDiscoveryTested:false,bestDeclarationProven:false,presentationEquivalenceProven:false,universalCertified:false,scope:discovery?'DIRECT_NATIVE_PROTOCOL_DISCOVERY_ONLY_NOT_ADAPTER_ACCEPTANCE':'FULL_ACTIVE_TECHNICAL_UNIVERSE_DECLARATION_FILTER_COST_AND_CONSEQUENCES_NOT_OFFICIAL_POOL_OR_BEST_PLAY',browserFixtures:{...browserFixtures,originalNativeBinding:binding,browserHeaderAdaptationRequiresFreshNativeHistoryValidation:true}};
const reportPath=path.join(output,discovery?'protocol-discovery-report.json':'announce-card-native-report.json');fs.writeFileSync(reportPath,JSON.stringify(R.encode(report),null,2)+'\n');console.log(JSON.stringify({pass:report.pass,protocolDiscoveryCompleted:discovery,checks:checks.length,freshFactories,report:reportPath}));

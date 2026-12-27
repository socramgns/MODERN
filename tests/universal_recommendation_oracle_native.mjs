/* Exhaustive small, declared protocol oracle, not a tournament-deck fixture.
 * Every response prefix starts a separate native duel. Only final outcomes are
 * grouped, and only for comparison/presentation; internal states never merge.
 * Repeatable hand shuffles are outside this finite no-effect/draw-zero domain.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';

const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),S=require('../src/app/universal-core-search.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let packs=path.join(root,'.cache/universal'),reportFile=path.join(root,'.cache/universal/recommendation-oracle-native-report.json');
const args=process.argv.slice(2),seen=new Set();
for(let i=0;i<args.length;i++){
 if(args[i]==='--help'){console.log('Usage: node tests/universal_recommendation_oracle_native.mjs [--packs ASSETS_DIRECTORY] [--report REPORT_JSON]');process.exit(0);}
 assert(['--packs','--report'].includes(args[i])&&!seen.has(args[i])&&args[i+1]&&!args[i+1].startsWith('--'),'Invalid or duplicate argument');
 const key=args[i];seen.add(key);if(key==='--packs')packs=path.resolve(args[++i]);else reportFile=path.resolve(args[++i]);
}
assert(!['manifest.json','card-data.json','scripts.json','script-sources.json'].some(name=>reportFile===path.join(packs,name)),'Report must not overwrite source assets');
const read=name=>JSON.parse(fs.readFileSync(path.join(packs,name),'utf8')),hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const manifest=read('manifest.json'),cards=read('card-data.json'),scripts=read('scripts.json');
assert.equal(hash(fs.readFileSync(path.join(packs,'card-data.json'))),manifest.cardDataHash);
assert.equal(hash(fs.readFileSync(path.join(packs,'scripts.json'))),manifest.files['scripts.json'].sha256);
const vendor=path.join(root,'src/vendor/ocgcore'),sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs')).href),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:hash(wasmBinary),sdkHash:hash(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const scriptMap={...scripts.scriptsMap};for(const [alias,target]of Object.entries(scripts.aliases))scriptMap[alias]=scriptMap[target];
const stderr=[],readyCore=await sdk.default({sync:true,wasmBinary,print(){},printErr(text){stderr.push(String(text));}});
let freshFactories=0;
const coreFactory=init=>{freshFactories++;return sdk.default({...init,wasmBinary});};
const team=()=>({startingLP:8000,startingDrawCount:0,drawCountPerTurn:0});
const makeSpec=hand=>({seed:['17','23','31','47'],flags:String(sdk.OcgDuelMode.MODE_MR5|sdk.OcgDuelMode.TCG_SEGOC_NONPUBLIC|sdk.OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER),team1:team(),team2:team(),players:[{initialHand:hand,remainingDeck:[89631139],extraDeck:[]},{initialHand:[],remainingDeck:[],extraDeck:[]}],setupPlacements:[]});
const runtimeOptions=spec=>({readyCore,coreFactory,sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap:scriptMap,spec});
const own=(snapshot,location)=>(snapshot.zones||[]).filter(zone=>zone.controller===0&&zone.location===location).flatMap(zone=>zone.cards.filter(Boolean));
const sorted=values=>values.slice().sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
function observed(snapshot,responses){
 const hand=own(snapshot,2),monsters=own(snapshot,4),spells=own(snapshot,8),faceup=monsters.filter(card=>(card.position&5)!==0);
 return{handAndField:hand.length+monsters.length+spells.length,hand:hand.length,attack:faceup.reduce((n,card)=>n+Math.max(0,card.attack),0),LP:snapshot.field.players[0].lp,responses};
}
const rank=metrics=>[metrics.handAndField,metrics.hand,metrics.attack,metrics.LP,-metrics.responses];
function compare(a,b){const x=rank(a.metrics),y=rank(b.metrics);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return y[i]-x[i];return a.key.localeCompare(b.key,'en');}
function outcomeKey(snapshot){
 const codes=location=>own(snapshot,location).map(card=>card.code).sort((a,b)=>a-b);
 const visible=location=>sorted(own(snapshot,location).map(card=>({code:card.code,position:card.position,attack:card.attack,defense:card.defense})));
 return JSON.stringify({ownLP:snapshot.field.players[0].lp,opponentLP:snapshot.field.players[1].lp,hand:codes(2),monsters:visible(4),spells:visible(8),deck:codes(1),grave:codes(16),banished:codes(32),extra:codes(64)});
}
function domainChoices(snapshot,stats){
 const prompt=snapshot.pendingPrompt;
 assert(prompt,'A non-terminal state must have a real native prompt');
 const enumeration=D.enumerate(prompt,{maxChoices:256,maxWork:10000});
 assert(!enumeration.unsupportedPrompt&&enumeration.complete,'Oracle cannot infer unsupported/incomplete native choices');
 if(prompt.player===1){
  assert(prompt.type===16&&prompt.forced===false||prompt.type===12,'No undeclared opponent decisions in this oracle');
  return enumeration.choices.filter(choice=>choice.response.index===null||choice.response.yes===false);
 }
 if(prompt.type===11){
  assert(enumeration.choices.every(choice=>[0,3,7,8].includes(choice.response.action)),'Normal-monster protocol gained an undeclared gameplay action');
  const result=enumeration.choices.filter(choice=>choice.response.action!==8);
  stats.excludedRepeatableShuffles+=enumeration.choices.length-result.length;
  return result;
 }
 assert([16,18,19].includes(prompt.type),'Unexpected decision in normal-monster protocol');
 return enumeration.choices;
}
async function oracle(spec){
 const frontier=[[]],outcomes=new Map(),stats={nodes:0,terminals:0,noGameplayTerminals:0,excludedRepeatableShuffles:0,maximumDepth:0};
 while(frontier.length){
  assert(stats.nodes<5000,'Oracle node bound reached: no exhaustive claim is allowed');
  const prefix=frontier.shift();assert(prefix.length<=20,'Oracle response bound reached: no exhaustive claim is allowed');stats.nodes++;stats.maximumDepth=Math.max(stats.maximumDepth,prefix.length);
  const duel=await R.create(runtimeOptions(spec));
  try{
   let snapshot=await duel.start();for(const step of prefix)snapshot=await duel.respond(R.decode(step.response));
   assert.equal(snapshot.status,'WAITING','Unexpected duel termination in declared normal-monster protocol');
   if(snapshot.turn?.number>=2){
    stats.terminals++;if(!prefix.some(step=>step.player===0&&step.promptType===11&&[0,3].includes(step.response.action))){stats.noGameplayTerminals++;continue;}
    const key=outcomeKey(snapshot),candidate={key,metrics:observed(snapshot,prefix.length),transcript:duel.getTranscript()};
    if(!outcomes.has(key)||compare(candidate,outcomes.get(key))<0)outcomes.set(key,candidate);
   }else{
    assert(prefix.length<20,'Oracle depth bound reached with an unexplored continuation');
    const choices=domainChoices(snapshot,stats);assert(choices.length>0,'Native prompt has no declared oracle choice');
    for(const choice of choices)frontier.push(prefix.concat({player:snapshot.pendingPrompt.player,promptType:snapshot.pendingPrompt.type,response:R.encode(choice.response)}));
   }
  }finally{await duel.destroy();}
 }
 const results=[...outcomes.values()].sort(compare);
 let freshReplays=0;
 for(const result of results){const options={...runtimeOptions(spec)};delete options.readyCore;const before=freshFactories,proof=await R.replay(options,result.transcript);assert(proof.matches,'Oracle representative must reproduce in a new native factory');assert.equal(freshFactories,before+1);freshReplays++;}
 return{results,stats,exhausted:true,freshReplays};
}
const report={schema:'ygo-native-small-recommendation-oracle/v1',pass:false,scope:'SMALL_DECLARED_PROTOCOL_ONLY',universalCertified:false,globalOptimalityProven:false,tournamentDeckFixtures:false,nativeEngineMocked:false,networkUsed:false,binding,oracleDomain:{owner:'Normal Summon or Monster Set or End Phase',opponent:'Declared empty player passes optional responses',drawPerTurn:[0,0],handShuffle:'Excluded repeatable action: changes no resource/available effect in this draw-zero normal-monster protocol',stateMerging:'NONE',coordinateGrouping:'TERMINAL_COMPARISON_ONLY',maxNodes:5000,maxResponses:20},checks:[],cases:[]};
function check(name,value,detail){report.checks.push({name,pass:!!value,...(detail===undefined?{}:{detail})});console.log((value?'PASS ':'FAIL ')+name);}
try{
 assert.equal(cards.recordsBySource['cards.cdb']['69140098'].name,'Gemini Elf');assert.equal(cards.recordsBySource['cards.cdb']['97590747'].name,'La Jinn the Mystical Genie of the Lamp');assert.equal(cards.cardDataMap['69140098'].type,17);assert.equal(cards.cardDataMap['97590747'].type,17);
 for(const [name,hand,expected]of [['two-normal-cards',[69140098,97590747],4],['no-play',[],0],['one-normal-card',[69140098],2]]){
  const spec=makeSpec(hand),reference=await oracle(spec);
  check(name+': oracle exhausts every admitted native response history',reference.exhausted&&reference.results.length===expected,{stats:reference.stats,expectedOutcomes:expected,outcomes:reference.results.length});
  const result=await S.search({runtimeOptions:runtimeOptions(spec),context:{format:'tcg',fixture:'SMALL_DECLARED_PROTOCOL_ONLY'},perspective:0,goal:'resources',opponentPolicy:'pass-optional',limits:{maxNodes:1500,maxResponses:20,maxMs:15000,maxChoices:256,maxWork:10000,maxQueue:5000,maxLines:5}},{runtime:R,decisions:D,yieldControl:async()=>{}});
  const actual=(result.lines||[]).map(line=>{const snapshot=R.decode(line.snapshots.at(-1));return{key:outcomeKey(snapshot),metrics:observed(snapshot,line.decisions.length),replayPass:line.replay?.pass===true};});
  const unique=new Set(actual.map(line=>line.key)),expectedKeys=new Set(reference.results.map(line=>line.key));
  check(name+': displayed recommendations contain distinct useful outcomes',actual.length===unique.size,{lines:actual.length,distinctOutcomes:unique.size});
  check(name+': no fabricated fifth recommendation when fewer outcomes exist',actual.length===expected,{lines:actual.length,expected});
  check(name+': displayed outcomes agree with the independently enumerated strategies',unique.size===expectedKeys.size&&[...unique].every(key=>expectedKeys.has(key)));
  if(expected){
   check(name+': best observed resource score agrees with the independent oracle',actual.length>0&&JSON.stringify(rank(actual[0].metrics))===JSON.stringify(rank(reference.results[0].metrics)),{actual:actual[0]&&rank(actual[0].metrics),oracle:rank(reference.results[0].metrics)});
   check(name+': all displayed recommendations have new native replay proofs',actual.every(row=>row.replayPass));
  }else check(name+': an empty hand produces no invented gameplay line',actual.length===0&&result.stats.skippedNoPlayOutcomes>0);
  report.cases.push({name,initialHand:hand,expectedOutcomes:expected,oracle:{exhausted:reference.exhausted,stats:reference.stats,freshReplays:reference.freshReplays,outcomes:reference.results.map(row=>({key:JSON.parse(row.key),metrics:row.metrics}))},search:{pass:result.pass,status:result.status,stats:result.stats,coverage:result.coverage,lineCount:actual.length,distinctOutcomes:unique.size,outcomes:actual.map(row=>({key:JSON.parse(row.key),metrics:row.metrics,replayPass:row.replayPass}))}});
 }
 check('Shared exploration core emitted no stderr errors',stderr.length===0,stderr);
 report.pass=report.checks.every(row=>row.pass);
}catch(error){report.error={name:error.name,message:error.message,code:error.code||null};check('Oracle execution completed without hidden gaps',false,report.error);}
finally{
 report.freshNativeFactories=freshFactories;fs.mkdirSync(path.dirname(reportFile),{recursive:true});fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify({pass:report.pass,checks:report.checks.length,freshNativeFactories:freshFactories,report:reportFile}));
if(!report.pass)process.exitCode=1;

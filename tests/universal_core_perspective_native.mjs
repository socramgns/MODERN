/* Real native two-player regression scenarios. The small protocol fixtures
 * intentionally are not tournament deck lists; full construction is checked
 * separately by universal_core_scenario and the packaged-browser tests. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),S=require('../src/app/universal-core-search.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),vendor=path.join(root,'src/vendor/ocgcore');
const cli={};
for(let i=2;i<process.argv.length;i++){
 const flag=process.argv[i];
 if(flag==='--help'||flag==='-h'){console.log('Usage: node tests/universal_core_perspective_native.mjs [--packs ASSET_DIRECTORY] [--report REPORT_JSON]');process.exit(0);}
 assert(['--packs','--report'].includes(flag),'Unknown argument: '+flag);
 const key=flag.slice(2),value=process.argv[++i];
 assert(!Object.hasOwn(cli,key)&&value&&!value.startsWith('--'),'Expected one path for '+flag);
 cli[key]=path.resolve(value);
}
const pack=cli.packs||path.join(root,'.cache/universal'),reportPath=cli.report||path.join(pack,'perspective-native-report.json');
assert(fs.statSync(pack).isDirectory(),'Asset directory required');
assert(!['manifest.json','manifest.sha256','card-data.json','scripts.json','script-sources.json','card-data.json.gz','scripts.json.gz','script-sources.json.gz'].some(name=>reportPath===path.join(pack,name))&&!reportPath.startsWith(vendor+path.sep),'Report must not overwrite engine inputs');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const json=name=>JSON.parse(fs.readFileSync(path.join(pack,name)));
const manifestBytes=fs.readFileSync(path.join(pack,'manifest.json')),manifest=JSON.parse(manifestBytes),cards=json('card-data.json'),scripts=json('scripts.json');
assert.equal(sha(fs.readFileSync(path.join(pack,'card-data.json'))),manifest.cardDataHash);
assert.equal(sha(fs.readFileSync(path.join(pack,'scripts.json'))),manifest.files['scripts.json'].sha256);
const scriptMap={...scripts.scriptsMap};for(const [alias,target]of Object.entries(scripts.aliases))scriptMap[alias]=scriptMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const team=drawCountPerTurn=>({startingLP:8000,startingDrawCount:0,drawCountPerTurn}),empty={initialHand:[],remainingDeck:[],extraDeck:[]};
const specification=(players,draws=[0,0],setupPlacements=[])=>({seed:['1','2','3','4'],flags:String(sdk.OcgDuelMode.MODE_MR5|sdk.OcgDuelMode.TCG_SEGOC_NONPUBLIC|sdk.OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER),team1:team(draws[0]),team2:team(draws[1]),players,setupPlacements});
let freshFactories=0;const factory=init=>{freshFactories++;return sdk.default({...init,wasmBinary});};
const options=spec=>({coreFactory:factory,sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap:scriptMap,spec});
const zone=(s,player,location)=>s.zones.find(z=>z.controller===player&&z.location===location).cards.filter(Boolean);
const checks=[];
function choices(s){const e=D.enumerate(s.pendingPrompt);assert(!e.unsupportedPrompt);assert(e.complete);return e.choices;}
function passive(s){
 const p=s.pendingPrompt,all=choices(s);
 if(p.type===11)return all.find(c=>c.response.action===7);
 if(p.type===10)return all.find(c=>c.response.action===3);
 if(p.type===16)return all.find(c=>c.response.index===null);
 if(p.type===12||p.type===13)return all.find(c=>c.response.yes===false);
 return all.find(c=>!c.cancellation)||all[0];
}
async function until(duel,s,condition){for(let i=0;i<64;i++){if(condition(s))return s;assert.equal(s.status,'WAITING');const c=passive(s);assert(c,'No undeclared fixture decision');s=await duel.respond(c.response);}throw Error('Fixture response budget');}
async function chosen(duel,s,predicate){const c=choices(s).find(predicate);assert(c,R.stableStringify(s.pendingPrompt));return duel.respond(c.response);}
async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}
let secondTranscript;
const secondSpec=specification([empty,{initialHand:[70368879,89631139,89631139,89631139,15025844],remainingDeck:[69140098,43096270],extraDeck:[]}],[0,1]);
await check('Native turn one precedes player one; the actual sixth card comes from the declared deck',async()=>{
 const duel=await R.create(options(secondSpec));
 try{
  let s=await until(duel,await duel.start(),s=>s.turn?.number===2&&s.pendingPrompt?.type===11);
  assert.deepEqual(duel.getTranscript().messages.filter(m=>m.type===40).map(m=>m.player),[0,1]);
  assert.deepEqual(zone(s,1,2).map(c=>c.code).sort((a,b)=>a-b),[70368879,89631139,89631139,89631139,15025844,69140098].sort((a,b)=>a-b));
  assert.equal(zone(s,1,1).length,1);assert.equal(zone(s,0,2).length,0);
  assert(duel.getTranscript().messages.some(m=>m.type===90&&m.player===1));
  s=await chosen(duel,s,c=>c.response.type===1&&c.response.action===5&&c.selectionRefs.some(r=>r.code===70368879));
  s=await until(duel,s,s=>s.pendingPrompt?.type===11);
  assert.equal(zone(s,1,2).length,6);assert(zone(s,1,2).some(c=>c.code===43096270));assert.equal(s.field.players[0].lp,9000);
  s=await chosen(duel,s,c=>c.response.type===1&&c.response.action===0&&c.selectionRefs.some(r=>r.code===69140098));
  s=await until(duel,s,s=>s.pendingPrompt?.type===11);
  s=await chosen(duel,s,c=>c.response.type===1&&c.response.action===6);
  s=await until(duel,s,s=>s.pendingPrompt?.type===10);
  s=await chosen(duel,s,c=>c.response.type===0&&c.response.action===1&&c.selectionRefs.some(r=>r.code===69140098));
  s=await until(duel,s,s=>s.pendingPrompt?.type===10);
  assert.equal(s.field.players[0].lp,7100);assert.equal(s.field.players[1].lp,8000);
  const metrics=S.observedMetrics(s,R.decode(duel.getTranscript()),1);
  assert.equal(metrics.damageToOpponent,1900);assert.equal(metrics.visibleAttack,1900);assert.equal(metrics.handCards,5);assert.equal(metrics.ownLP,8000);
  s=await until(duel,s,s=>s.turn?.number===3);
  assert.equal(s.turn.player,0);secondTranscript=duel.getTranscript();
  const before=freshFactories,proof=await R.replay(options(secondSpec),secondTranscript);assert(proof.matches);assert.equal(freshFactories,before+1);
 }finally{await duel.destroy();}
});
await check('A forged second-player draw is rejected by a new native replay',async()=>{
 const bad=structuredClone(secondTranscript),draw=bad.messages.find(m=>m.type===90&&m.player===1);draw.player=0;
 await assert.rejects(()=>R.replay(options(secondSpec),bad),e=>e.code==='REPLAY_MISMATCH');
});
await check('Bounded search records and replays the full first-turn warmup for perspective one',async()=>{
 const spec=specification([empty,{initialHand:[70368879],remainingDeck:[89631139,69140098],extraDeck:[]}],[0,1]);
 const stderr=[],readyCore=await sdk.default({sync:true,wasmBinary,print(){},printErr(s){stderr.push(s);}});
 const runtimeOptions={...options(spec),readyCore},context={format:'tcg',goingSecond:true,fixture:'NATIVE_TWO_PLAYER_PROTOCOL_ONLY'};
 const result=await S.search({runtimeOptions,context,perspective:1,opponentPolicy:'pass-optional',goal:'resources',limits:{maxNodes:350,maxResponses:24,maxMs:12000,maxQueue:1800,maxChoices:128,maxWork:10000,maxLines:5}},{runtime:R,decisions:D,yieldControl:async()=>{}});
 assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));
 const line=result.lines[0];assert.equal(line.perspective,1);assert.equal(line.firstOwnTurn,2);
 assert(line.decisions.some(d=>d.warmupPolicyApplied));assert(line.transcript.messages.some(m=>m.type===90&&m.player===1));assert.equal(line.snapshots.at(-1).turn.number,3);
 assert((await S.replay(line,{runtimeOptions,context},{runtime:R,decisions:D})).pass);
 const forged=structuredClone(line);forged.perspective=0;await assert.rejects(()=>S.replay(forged,{runtimeOptions,context},{runtime:R,decisions:D}),e=>e.code==='SEARCH_DECLARATION_MISMATCH');
 assert.deepEqual(stderr,[]);
});
await check('Real Ash Blossom choices pay their cost and branch into conditional outcomes',async()=>{
 const spec=specification([{initialHand:[],remainingDeck:[89631139],extraDeck:[]},{initialHand:[14558127],remainingDeck:[89631139],extraDeck:[]}],[0,0],[{team:0,code:70368879,location:8,sequence:0,position:8}]);
 const readyCore=await sdk.default({sync:true,wasmBinary}),runtimeOptions={...options(spec),readyCore},context={format:'tcg',fixture:'DECLARED_UPSTART_AND_ASH_NATIVE_RESPONSES'};
 const request={runtimeOptions,context,perspective:0,opponentPolicy:'explore-declared',goal:'resources',limits:{maxNodes:300,maxResponses:20,maxMs:12000,maxQueue:1000,maxChoices:128,maxWork:10000,maxLines:5}};
 const result=await S.search(request,{runtime:R,decisions:D,yieldControl:async()=>{}});
 assert(result.pass,JSON.stringify({status:result.status,coverage:result.coverage}));assert.equal(result.scope.conditionalOnOpponentChoices,true);assert.equal(result.scope.adversarialRobustnessProven,false);
 const responded=result.lines.find(line=>line.decisions.some(d=>d.player===1&&d.response.type===8&&d.response.index!==null));
 const passed=result.lines.find(line=>line.transcript.messages.some(m=>m.type===92&&m.player===1&&m.amount===1000));
 assert(responded,'The actual Ash response must be explored');assert(passed,'Passing the response must remain a separate native branch');
 const denied=R.decode(responded.snapshots.at(-1));assert(zone(denied,1,16).some(c=>c.code===14558127));assert.equal(zone(denied,1,2).length,0);assert.equal(zone(denied,0,2).length,0);assert.equal(denied.field.players[1].lp,8000);
 assert(responded.decisions.some(d=>d.opponentExplorationApplied));assert((await S.replay(responded,{runtimeOptions,context},{runtime:R,decisions:D})).pass);
 const optional=await S.search({...request,opponentPolicy:'pass-optional'},{runtime:R,decisions:D,yieldControl:async()=>{}});
 assert(optional.pass);assert(optional.lines.every(line=>!line.decisions.some(d=>d.player===1&&d.response.type===8&&d.response.index!==null)));
});
const report={schema:'ygo-native-perspective-tests/v1',pass:true,checks,binding,assetManifestSha256:sha(manifestBytes),cardDataCommit:manifest.cardDataCommit,freshFactories,nativeEngineMocked:false,protocolFixturesAreTournamentDecks:false};
fs.mkdirSync(path.dirname(reportPath),{recursive:true});fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:reportPath}));

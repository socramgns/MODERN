/* Actual pinned core/script search and fresh replay integration.
 * Requires tools/build_universal_assets.py output; never substitutes mocks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require=createRequire(import.meta.url);
const runtime=require('../src/app/universal-core-runtime.js');
const decisions=require('../src/app/universal-core-decisions.js');
const search=require('../src/app/universal-core-search.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const packDir=process.env.YGO_UNIVERSAL_PACK_DIR||path.join(root,'.cache/universal');
const vendor=path.join(root,'src/vendor/ocgcore');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function readPack(name){
  const base=path.join(packDir,name+'.json'), filename=fs.existsSync(base+'.gz')?base+'.gz':base;
  const bytes=fs.readFileSync(filename), raw=filename.endsWith('.gz')?zlib.gunzipSync(bytes):bytes;
  return {value:JSON.parse(raw),hash:hash(raw)};
}
const manifest=readPack('manifest').value, cardPack=readPack('card-data'), scriptPack=readPack('scripts');
assert.equal(cardPack.hash,manifest.cardDataHash);
assert.equal(scriptPack.hash,manifest.files['scripts.json'].sha256);
assert.equal(hash(fs.readFileSync(path.join(packDir,'script-sources.json'))),manifest.scriptsManifestHash);
const cardDataMap=cardPack.value.cards||cardPack.value.cardDataMap||cardPack.value;
const scriptsMap={...(scriptPack.value.scripts||scriptPack.value.scriptsMap||scriptPack.value)};
for(const [alias,source]of Object.entries(scriptPack.value.aliases||{})){
  assert.equal(typeof scriptsMap[source],'string');scriptsMap[alias]=scriptsMap[source];
}
const sdkFile=path.join(vendor,'sdk.node.mjs'), sdk=await import(pathToFileURL(sdkFile).href);
const wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:hash(wasmBinary),sdkHash:hash(fs.readFileSync(sdkFile)),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:cardPack.hash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const MR5=0x800n|0x2000n|0x4000n|0x8000n|0x20000n;
const team=()=>({startingLP:8000,startingDrawCount:0,drawCountPerTurn:0});
const spec={seed:['1','2','3','4'],flags:String(MR5|0x10n),team1:team(),team2:team(),players:[{initialHand:[70368879],remainingDeck:[89631139,89631139],extraDeck:[]},{initialHand:[],remainingDeck:[],extraDeck:[]}],setupPlacements:[]};
let freshFactories=0;
const stderr=[];
const readyCore=await sdk.default({sync:true,wasmBinary,print(){},printErr(text){stderr.push(String(text));}});
const runtimeOptions={readyCore,coreFactory:init=>{freshFactories++;return sdk.default({...init,wasmBinary});},wasmBinary,binding,spec,cardDataMap,scriptsMap};
const context={format:'tcg',going:'first',opponent:'declared-empty-deck-with-zero-draw',competitive:'provisional'};
const request={runtimeOptions,context,perspective:0,goal:'resources',opponentPolicy:'pass-optional',limits:{maxNodes:300,maxResponses:14,maxMs:8000,maxChoices:128,maxWork:10000,maxQueue:1500,maxLines:5}};
const deps={runtime,decisions,yieldControl:async()=>{}};
const started=performance.now();
const result=await search.search(request,deps);
assert.equal(result.pass,true,JSON.stringify({status:result.status,coverage:result.coverage,stats:result.stats}));
assert(result.lines.length>0&&result.lines.length<=5);
assert(result.lines.every(line=>line.replay.pass&&line.replay.matches));
assert(result.stats.skippedNoPlayOutcomes>0,'Pure pass/shuffle terminals must be counted without padding the displayed plays');
assert(result.lines.every(line=>line.decisions.some(decision=>decision.player===0&&decision.promptType===11&&decision.response.action>=0&&decision.response.action<=5)),'Each displayed fixture line must contain an actual native card action');
assert.equal(result.coverage.globalOptimalityProven,false);
assert.equal(result.coverage.exhaustiveNativeCertificate,false);
assert.equal(result.coverage.universalCoverageProven,false);
assert.equal(result.coverage.stateDeduplication,'NONE_PREFIX_HISTORY_PRESERVED');
assert.equal(result.coverage.presentationDeduplication,'OBSERVED_TERMINAL_DISPLAY_ONLY_NOT_INTERNAL_STATE_EQUIVALENCE');
const drawn=result.lines.find(line=>line.transcript.messages.some(message=>message.type===92&&message.player===1&&message.amount===1000));
assert(drawn,'Bounded native search must discover a real resolved Upstart path, not only pass/set variants');
const final=runtime.decode(drawn.snapshots.at(-1));
assert.equal(final.field.players[1].lp,9000);
assert(final.zones.find(z=>z.controller===0&&z.location===16).cards.some(card=>card?.code===70368879));
assert.equal(drawn.metrics.damageToOpponent,0,'Opponent recovery must not be described as damage');
assert(drawn.decisions.some(decision=>decision.selectionRefs.some(ref=>ref.code===70368879)&&decision.response.action===5));
assert(freshFactories>=result.lines.length,'Each published candidate must use a fresh factory, separate from shared search core');
const before=freshFactories;
assert.equal((await search.replay(drawn,{runtimeOptions,context},deps)).pass,true);
assert.equal(freshFactories,before+1);
async function rejected(mutator,code){
  const changed=structuredClone(drawn);mutator(changed);
  await assert.rejects(()=>search.replay(changed,{runtimeOptions,context},deps),cause=>cause.code===code);
}
await rejected(line=>{line.decisions[0].label='invented';},'SEARCH_DECISIONS_MISMATCH');
await rejected(line=>{line.actions=structuredClone(line.actions);line.actions[0].label='invented';},'SEARCH_ACTIONS_MISMATCH');
await rejected(line=>{line.metrics.handCards+=100;},'SEARCH_OUTCOME_MISMATCH');
const abort=new AbortController();
const cancelled=await search.search({...request,signal:abort.signal,onProgress(){abort.abort();}},deps);
assert.equal(cancelled.status,'CANCELLED');assert.equal(cancelled.lines.length,0);
assert.deepEqual(stderr,[]);
const report={pass:true,milliseconds:Math.round(performance.now()-started),freshFactories,binding,lines:result.lines.length,stats:result.stats,coverage:result.coverage,observedUpstart:{metrics:drawn.metrics,decisions:drawn.decisions.length,opponentLP:final.field.players[1].lp},checks:['native bounded search discovers real draw/recovery','fresh replay for every published line','metadata/action/metric tampering rejected','cancelled search publishes no line','terminal presentation grouping never prunes prefix histories']};
console.log(JSON.stringify(report,null,2));

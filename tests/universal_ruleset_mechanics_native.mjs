/* Actual current-core controls for corrected Speed/Rush mode flags.
 * The control uses the same WASM/data/scripts with the old wrapper masks;
 * it is not a different binary or a claim of official card availability. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),C=require('../src/app/universal-core-scenario.js'),H=require('../src/app/universal-core-history.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2),cli={packs:path.join(root,'.cache/universal'),report:path.join(root,'.cache/universal/ruleset-mechanics-native-report.json')};
for(let i=0;i<args.length;i+=2){assert(['--packs','--report'].includes(args[i])&&args[i+1]);cli[args[i].slice(2)]=path.resolve(args[i+1]);}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),read=n=>fs.readFileSync(path.join(cli.packs,n));
const manifest=JSON.parse(read('manifest.json')),cards=JSON.parse(read('card-data.json')),scripts=JSON.parse(read('scripts.json'));
assert.equal(sha(read('card-data.json')),manifest.cardDataHash);assert.equal(sha(read('scripts.json')),manifest.files['scripts.json'].sha256);
const scriptsMap={...scripts.scriptsMap};for(const[alias,target]of Object.entries(scripts.aliases))scriptsMap[alias]=scriptsMap[target];
const vendor=path.join(root,'src/vendor/ocgcore'),sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:sha(wasmBinary),sdkHash:sha(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
assert.equal(binding.coreHash,JSON.parse(fs.readFileSync(path.join(vendor,'source-receipt.json'))).wasmSha256);
const resources={cardDataMap:cards.cardDataMap,primaryCards:cards.recordsBySource['cards.cdb'],recordsBySource:cards.recordsBySource,sdk};
const TRAP=28649820,SPELL=53129443;
const normals=(source,mask)=>Object.entries(source).filter(([,r])=>r.data.type===17&&r.data.level<=4&&r.data.alias===0&&(r.sourceTags.ot&mask)&&!(r.sourceTags.ot&1024)).map(([id])=>Number(id));
const speedNormals=normals(resources.primaryCards,2),rushNormals=normals(cards.recordsBySource['cards-rush.cdb'],512);
function declaration(format,extras=[],special=[]){
 const ids=format==='rush'?rushNormals:speedNormals,size=C.policy(format).mainMin;
 const main=special.map(id=>({id,qty:1}));let count=main.length;
 for(const id of ids){const qty=Math.min(3,size-count);if(!qty)break;main.push({id,qty});count+=qty;}
 const order=main.flatMap(r=>Array(r.qty).fill(r.id)),openingIds=special.concat(ids.slice(0,4-special.length));
 for(const id of openingIds){const at=order.indexOf(id);assert(at>=0);order.splice(at,1);}
 const rival=declarationWithoutRival(format,ids,size);
 return{deck:{main,extra:extras.map(id=>({id,qty:1})),side:[]},openingIds,remainingDeckIds:order,...rival,context:{format,goingSecond:false,opponentPolicy:'PASS',nativeOpponentPolicy:'pass-optional',seed:'actual-native-ruleset-controls'}};
}
function declarationWithoutRival(_format,ids,size){
 const main=[];let count=0;for(const id of ids){const qty=Math.min(3,size-count);if(!qty)break;main.push({id,qty});count+=qty;}
 const order=main.flatMap(r=>Array(r.qty).fill(r.id)),hand=ids.slice(0,4);for(const id of hand)order.splice(order.indexOf(id),1);
 return{opponentDeck:{main,extra:[],side:[]},opponentOpeningIds:hand,opponentRemainingDeckIds:order};
}
let freshFactories=0;
const options=spec=>({coreFactory:init=>{freshFactories++;return sdk.default({...init,wasmBinary});},sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap,spec});
const zone=(snapshot,p,l)=>snapshot.zones.find(z=>z.controller===p&&z.location===l).cards.filter(Boolean);
function choices(s){const e=D.enumerate(s.pendingPrompt,{maxChoices:256,maxWork:10000});assert(e.complete&&!e.unsupportedPrompt,JSON.stringify(R.encode(e)));return e.choices;}
function passive(s){const list=choices(s),p=s.pendingPrompt;
 if(p.type===11)return list.find(c=>c.response.action===7);
 if(p.type===10)return list.find(c=>c.response.action===3);
 if(p.type===12||p.type===13)return list.find(c=>c.response.yes===false);
 if(p.type===16)return list.find(c=>c.response.index===null)||list[0];
 return list.find(c=>!c.cancellation)||list[0];
}
async function advance(duel,snapshot,done){for(let i=0;i<160;i++){if(done(snapshot))return snapshot;assert.notEqual(snapshot.status,'ENDED');const next=passive(snapshot);assert(next);snapshot=await duel.respond(next.response);}assert.fail('Native control did not reach the required pause');}
const ownIdle=s=>s.pendingPrompt?.type===11&&s.pendingPrompt.player===0&&s.turn.player===0;
async function setFromHand(duel,snapshot,code){const set=choices(snapshot).find(c=>c.response.type===1&&c.response.action===4&&c.selectionRefs.some(r=>r.code===code));assert(set,'Native set option must be offered');return duel.respond(set.response);}
async function verifyHistory(runtimeOptions,duel){const transcript=duel.getTranscript(),before=freshFactories;const replay=await R.replay(runtimeOptions,transcript);assert(replay.matches);assert.equal(freshFactories,before+1);const history=H.fromTranscript(transcript),prepared=await H.prepare(history,{runtimeOptions},{runtime:R});assert.equal(prepared.responseCount,transcript.responses.length);return{responses:transcript.responses.length,freshReplayVerified:true,historyValidated:true};}
const checks=[],observations={};async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}
await check('A real Speed Trap Monster frees its former spell/trap zone, unlike the unchanged-core old-mask control',async()=>{
 const source=declaration('speedDuel',[],[TRAP,SPELL]),mapped=C.create(source,resources),runs={};
 for(const current of[false,true]){
  const spec=structuredClone(mapped.runtimeSpec);if(!current)spec.flags=String(sdk.OcgDuelMode.MODE_SPEED|sdk.OcgDuelMode.TCG_SEGOC_NONPUBLIC|sdk.OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER);
  const runtimeOptions=options(spec),duel=await R.create(runtimeOptions);
  try{
   let s=await duel.start();assert(ownIdle(s));s=await setFromHand(duel,s,TRAP);
   s=await advance(duel,s,s=>ownIdle(s)&&zone(s,0,8).some(c=>c.code===TRAP));
   const former=s.zones.find(z=>z.controller===0&&z.location===8).cards.findIndex(c=>c?.code===TRAP);assert(former>=0);
   s=await duel.respond(choices(s).find(c=>c.response.action===7).response);
   s=await advance(duel,s,s=>ownIdle(s)&&s.turn.number===3);
   const activate=choices(s).find(c=>c.response.type===1&&c.response.action===5&&c.selectionRefs.some(r=>r.code===TRAP));assert(activate,'The set Trap must become activatable on the next own turn');s=await duel.respond(activate.response);
   s=await advance(duel,s,s=>ownIdle(s)&&zone(s,0,4).some(c=>c.code===TRAP));
   s=await setFromHand(duel,s,SPELL);assert.equal(s.pendingPrompt.type,18);
   const places=choices(s).flatMap(c=>c.response.places||[]).filter(p=>p.player===0&&p.location===8).map(p=>p.sequence),unique=[...new Set(places)].sort();
   assert.equal(unique.length,current?3:2);assert.equal(unique.includes(former),current);
   const chosen=choices(s).find(c=>c.response.places?.some(p=>p.player===0&&p.location===8&&p.sequence===(current?former:unique[0])));assert(chosen);s=await duel.respond(chosen.response);
   s=await advance(duel,s,s=>ownIdle(s)&&zone(s,0,8).some(c=>c.code===SPELL));assert(zone(s,0,4).some(c=>c.code===TRAP));
   const replay=await verifyHistory(runtimeOptions,duel);
   runs[current?'corrected':'oldMaskControl']={flags:spec.flags,formerSpellTrapSequence:former,nativeOfferedSpellTrapSequences:unique,...replay};
  }finally{await duel.destroy();}
 }
 observations.speedTrapMonster=runs;
});
await check('A real Rush Ritual Monster remains in Extra instead of being silently moved into Main by the old-mask control',async()=>{
 const rituals=Object.entries(cards.recordsBySource['cards-rush.cdb']).filter(([,r])=>(r.data.type&1)&&(r.data.type&0x80)&&!(r.sourceTags.ot&1024));assert(rituals.length);const ritual=Number(rituals[0][0]);
 const source=declaration('rush',[ritual]),mapped=C.create(source,resources),runs={};
 for(const current of[false,true]){
  const spec=structuredClone(mapped.runtimeSpec);if(!current)spec.flags=String(sdk.OcgDuelMode.MODE_RUSH);
  const runtimeOptions=options(spec),duel=await R.create(runtimeOptions);
  try{let s=await duel.start();s=await advance(duel,s,ownIdle);assert(ownIdle(s));const extra=zone(s,0,64).map(c=>c.code),allMain=[...zone(s,0,1),...zone(s,0,2)].map(c=>c.code);assert.equal(extra.includes(ritual),current);assert.equal(allMain.includes(ritual),!current);assert.equal(allMain.length,current?40:41);const replay=await verifyHistory(runtimeOptions,duel);runs[current?'corrected':'oldMaskControl']={flags:spec.flags,ritualCode:ritual,nativeExtraCodes:extra,nativeMainAndHandCount:allMain.length,...replay};}finally{await duel.destroy();}
 }
 observations.rushRitual=runs;
});
const files=['src/app/universal-core-runtime.js','src/app/universal-core-decisions.js','src/app/universal-core-scenario.js','src/app/universal-core-history.js','tests/universal_ruleset_mechanics_native.mjs'];
const report={schema:'ygo-native-ruleset-mechanics-regressions/v1',pass:true,checks,freshFactories,binding,sourceHashes:Object.fromEntries(files.map(n=>[n,sha(fs.readFileSync(path.join(root,n)))])),observations,nativeEngineMocked:false,networkUsed:false,controlUsesSameCurrentCoreWithLegacyWrapperFlags:true,officialPoolVerified:false,fullRitualEffectCoverageProven:false,universalCertified:false};
fs.mkdirSync(path.dirname(cli.report),{recursive:true});fs.writeFileSync(cli.report,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories,report:cli.report}));

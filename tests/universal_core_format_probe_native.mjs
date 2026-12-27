/* Actual candidate-format gate, including a real Lua fault outside the three
 * original generic fixtures. No script pack on disk or upstream is modified. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),R=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),P=require('../src/app/universal-core-probe.js'),F=require('../src/app/universal-core-format-probe.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),pack=path.resolve(process.env.YGO_UNIVERSAL_PACK_DIR||path.join(root,'.cache/universal')),vendor=path.join(root,'src/vendor/ocgcore');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex'),read=name=>fs.readFileSync(path.join(pack,name));
const manifest=JSON.parse(read('manifest.json')),cards=JSON.parse(read('card-data.json')),scripts=JSON.parse(read('scripts.json')),sourceIndex=JSON.parse(read('script-sources.json'));
assert.equal(hash(read('card-data.json')),manifest.cardDataHash);assert.equal(hash(read('scripts.json')),manifest.files['scripts.json'].sha256);assert.equal(hash(read('script-sources.json')),manifest.scriptsManifestHash);
const scriptMap={...scripts.scriptsMap};for(const[alias,target]of Object.entries(scripts.aliases))scriptMap[alias]=scriptMap[target];
const sdk=await import(pathToFileURL(path.join(vendor,'sdk.node.mjs'))),wasmBinary=fs.readFileSync(path.join(vendor,'core.sync.wasm'));
const binding={coreHash:hash(wasmBinary),sdkHash:hash(fs.readFileSync(path.join(vendor,'sdk.node.mjs'))),scriptsCommit:manifest.scriptsCommit,scriptsManifestHash:manifest.scriptsManifestHash,cardDataHash:manifest.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
let factories=0;
const base={sdk,wasmBinary,binding,cardDataMap:cards.cardDataMap,scriptsMap:scriptMap,coreFactory:init=>{factories++;return sdk.default({...init,wasmBinary});}};
const deps={runtime:R,decisions:D},checks=[],observations={};
async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}
await check('The additional format gate executes two fixed actual OCG scenarios and two fresh native replays',async()=>{
 const before=factories,proof=await F.run(base,deps);assert(proof.pass);assert.equal(proof.format,'ocg');assert.equal(proof.flags,String(sdk.OcgDuelMode.MODE_MR5));
 assert.deepEqual(proof.checks,['OCG_DRAW_AND_RECOVERY','OCG_PUBLIC_TRIGGER_BEFORE_PRIVATE_HAND_TRIGGER']);assert.equal(proof.freshReplays,2);assert.equal(factories-before,4);
 assert.equal(proof.scope,'FIXED_OCG_REGRESSION_SCENARIOS_ONLY');assert.equal(proof.officialLegalityCertified,false);assert.equal(proof.universalCertified,false);assert.equal(Object.hasOwn(base,'spec'),false);
 observations.baseline={...proof,freshFactories:factories-before};
});
const tinPath=scripts.aliases['c18063928.lua']||'c18063928.lua',originalTin=scriptMap[tinPath];assert.equal(typeof originalTin,'string');
const needle='e1:SetCode(EVENT_SUMMON_SUCCESS)';assert.equal(originalTin.split(needle).length-1,1);
const alteredTin=originalTin.replace(needle,'e1:SetCode(EVENT_SPSUMMON_SUCCESS)')+'\n-- Explicit local native-format gate fault; not an upstream release.\n';
const changedMap={...scriptMap,[tinPath]:alteredTin};for(const[alias,target]of Object.entries(scripts.aliases))if(target===tinPath)changedMap[alias]=alteredTin;
const changedIndex=structuredClone(sourceIndex),row=changedIndex.files.find(item=>item.path===tinPath);assert(row);
const bytes=Buffer.from(alteredTin),delta=bytes.length-Buffer.byteLength(originalTin),blob=crypto.createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
Object.assign(row,{bytes:bytes.length,sha256:hash(bytes),gitBlob:blob});changedIndex.luaBytes+=delta;
changedIndex.commit=crypto.createHash('sha1').update('EXPLICIT_LOCAL_OCG_FORMAT_PROBE_FAULT:'+hash(bytes)).digest('hex');
const indexBytes=Buffer.from(JSON.stringify(changedIndex)+'\n'),changedBinding={...binding,scriptsCommit:changedIndex.commit,scriptsManifestHash:hash(indexBytes)},variant={...base,binding:changedBinding,scriptsMap:changedMap};
await check('The local Lua fault has matching source-index bytes and leaves original resources unchanged',()=>{
 assert.equal(row.sha256,hash(Buffer.from(changedMap['c18063928.lua'])));assert.equal(row.bytes,Buffer.byteLength(changedMap[tinPath]));assert.equal(changedBinding.scriptsManifestHash,hash(indexBytes));
 assert.equal(scriptMap[tinPath],originalTin);assert.equal(scriptMap['c18063928.lua'],originalTin);assert.equal(hash(read('scripts.json')),manifest.files['scripts.json'].sha256);assert.equal(hash(read('script-sources.json')),manifest.scriptsManifestHash);
 observations.localFault={kind:'EXPLICIT_LOCAL_LUA_AND_SOURCE_INDEX_FIXTURE',published:false,upstreamAuthenticityClaimed:false,path:tinPath,originalSha256:hash(Buffer.from(originalTin)),changedSha256:hash(bytes),changedSourceIndexSha256:hash(indexBytes),binding:changedBinding,change:'Tin Goldfish trigger event changed from normal summon to special summon'};
});
await check('The original three generic native fixtures still pass a fault in a card they never execute',async()=>{
 const before=factories,proof=await P.run(variant,deps);assert(proof.pass);assert.deepEqual(proof.checks,['DRAW_AND_RECOVERY','EMPTY_DECK_RESTRICTION','XYZ_MATERIALS']);assert.equal(proof.freshReplays,3);assert.equal(factories-before,6);
 observations.originalGenericGate={...proof,freshFactories:factories-before,flags:String(sdk.OcgDuelMode.MODE_MR5|0x10n),tcgSegocFlagsIncluded:false};
});
await check('The added OCG gate rejects the same real Lua fault before a candidate can be activated',async()=>{
 const before=factories;let rejected;
 try{await F.run(variant,deps);}catch(error){rejected={code:error.code,message:error.message};}
 assert(rejected);assert.equal(rejected.code,'RULES_NATIVE_PROBE_FAILED');assert.match(rejected.message,/public Tin Goldfish trigger/);
 assert.equal(factories-before,3,'One successful draw fixture and fresh replay precede the rejected trigger fixture');
 observations.rejectedCandidate={...rejected,freshFactories:factories-before,scope:'ADDITIONAL_OCG_FIXTURE_GATE_NOT_A_PUBLICATION_OR_DURABLE_STORE_TEST'};
});
const report={schema:'ygo-native-format-probe-tests/v1',pass:true,checks,binding,assetManifestSha256:hash(read('manifest.json')),probeSourceSha256:hash(fs.readFileSync(path.join(root,'src/app/universal-core-format-probe.js'))),testSourceSha256:hash(fs.readFileSync(fileURLToPath(import.meta.url))),nativeEngineMocked:false,networkUsed:false,upstreamSourcesModified:false,freshFactories:factories,scope:'FIXED_ADDITIONAL_OCG_REGRESSION_GATE_ONLY',officialLegalityCertified:false,universalCertified:false,observations};
const output=path.join(root,'.cache/universal/format-probe-native-report.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,freshFactories:factories,report:output}));

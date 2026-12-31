'use strict';
/* Routing and validation with explicit HTTP fixtures; no real provider or
 * native engine is executed by this model suite. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto'),V=require('../src/app/universal-rules-validation.js');
const source=fs.readFileSync(path.join(__dirname,'../src/app/universal-rules-transport.js'),'utf8');
const legacy='actualizaciones/analizador-yugioh',modern='actualizaciones/analizador-yugioh-core-87abe734-0d0851137cf2';
const commit='a'.repeat(40),encode=x=>new TextEncoder().encode(JSON.stringify(x));
const legacyRelease=JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/universal-validation/378/live-manifest.json'),'utf8'));
const modernRelease=structuredClone(legacyRelease);modernRelease.sequence=1;
modernRelease.binding.coreHash='87abe7340065425a394dbc0c9548a7b1fd6ecec1c1d9cc3824620ed84d64333a';
function transport(branch){
 const c={YGOUniversalRulesValidation:V,module:{exports:{}},structuredClone,TextEncoder,TextDecoder,Uint8Array,AbortController,setTimeout,clearTimeout};
 if(branch!==undefined)c.YGO_BUILD_MANIFEST={nativeRulesUpdateBranch:branch};
 vm.runInNewContext(source,c,{filename:'src/app/universal-rules-transport.js'});return c.module.exports;
}
function remote(t,manifest){
 const calls=[];
 return{calls,fetch:async(address,options)=>{
  calls.push(address);assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
  if(address===t.api)return new Response(encode({object:{type:'commit',sha:commit}}));
  assert.equal(address,'https://raw.githubusercontent.com/socramgns/MODERN/'+commit+'/native-rules/manifest.json');
  return new Response(encode(manifest));
 }};
}
const checks=[];async function test(name,work){await work();checks.push({name,pass:true});console.log('PASS '+name);}
(async()=>{
 await test('An older HTML without an explicit branch continues to query the unchanged legacy ref',async()=>{
  const t=transport(),r=remote(t,legacyRelease);assert.equal(t.branch,legacy);
  const result=await t.check({fetch:r.fetch,crypto:webcrypto,currentBinding:legacyRelease.binding,currentSequence:0});
  assert.equal(result.available,true);assert.equal(result.release.sequence,1009);assert.equal(r.calls[0],'https://api.github.com/repos/socramgns/MODERN/git/ref/heads/'+legacy);
 });
 await test('The new HTML resolves only its allowlisted core-family ref and immutable packet',async()=>{
  const t=transport(modern),r=remote(t,modernRelease);
  const result=await t.check({fetch:r.fetch,crypto:webcrypto,currentBinding:modernRelease.binding,currentSequence:0});
  assert.equal(t.branch,modern);assert.equal(result.available,true);assert.equal(result.release.sequence,1);
  assert.equal(result.candidate.commit,commit);assert.equal(r.calls[0],'https://api.github.com/repos/socramgns/MODERN/git/ref/heads/'+modern);
  assert.equal(r.calls.length,2);
 });
 await test('An old-core packet is rejected by a new-core client before resources can be fetched',async()=>{
  const t=transport(modern),r=remote(t,legacyRelease);
  await assert.rejects(t.check({fetch:r.fetch,crypto:webcrypto,currentBinding:modernRelease.binding,currentSequence:0}),e=>e.code==='RULES_NEW_HTML_REQUIRED');assert.equal(r.calls.length,2);
 });
 await test('Channel selection does not weaken sequence-floor protection',async()=>{
  const t=transport(modern),r=remote(t,modernRelease);
  await assert.rejects(t.check({fetch:r.fetch,crypto:webcrypto,currentBinding:modernRelease.binding,currentSequence:2}),e=>e.code==='RULES_SEQUENCE_DOWNGRADE');
 });
 await test('User-supplied URLs, foreign refs and unknown family branches cannot select a provider',async()=>{
  for(const branch of ['',null,17,'https://evil.example/rules','actualizaciones/other','actualizaciones/analizador-yugioh-core-ffffffff','../'+legacy]){
   if(branch===null)continue; // null has the documented default semantics.
   assert.throws(()=>transport(branch),e=>e.code==='RULES_UNSUPPORTED_CHANNEL');
  }
 });
 console.log(JSON.stringify({pass:true,checks,providerResponsesMocked:true,nativeEngineExecuted:false,universalCertified:false}));
})().catch(error=>{console.error(error);console.log(JSON.stringify({pass:false,checks,error:error.code||error.message}));process.exitCode=1;});

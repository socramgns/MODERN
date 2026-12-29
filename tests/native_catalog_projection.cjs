'use strict';
/* Metadata projection tests. Native source bytes are tested separately by the
 * rule validator/core; the catalogue VM below runs the actual consumer module. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto').webcrypto;
const P=require('../src/app/native-catalog-projection.js');
const root=path.resolve(__dirname,'..'),FILES=['cards.cdb','cards-rush.cdb','cards-skills.cdb','cards-unofficial.cdb','cards-skills-unofficial.cdb'];
const clone=x=>structuredClone(x),checks=[];
async function test(name,work){await work();checks.push(name);console.log('PASS '+name);}
const rejects=(work,code)=>assert.rejects(work,error=>{assert.equal(error.code,code,error.message);return true;});
function record(id,values={}){
 const data={code:id,alias:0,type:17,attack:1000,defense:500,level:4,race:'1',attribute:16,lscale:0,rscale:0,link_marker:0,setcodes:[],...values.data};
 return{data,name:values.name||'Source '+id,description:values.description||'Exact source text',raw:{race:data.race,setcode:'0',level:data.level,defense:data.defense,...values.raw},sourceTags:{ot:3,category:'0',...values.tags}};
}
function fixture(){
 const commit='a'.repeat(40),binding={coreHash:'1'.repeat(64),sdkHash:'2'.repeat(64),scriptsCommit:'b'.repeat(40),scriptsManifestHash:'3'.repeat(64),cardDataHash:'4'.repeat(64),protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
 const first=record(100),second=record(101,{data:{alias:100}}),rush=record(200,{name:'Rush source',tags:{ot:512}});
 const recordsBySource=Object.fromEntries(FILES.map(name=>[name,{}]));recordsBySource['cards.cdb']={100:first,101:second};recordsBySource['cards-rush.cdb']={200:rush};
 const pack={schema:'ygo-universal-card-data/v1',sourceCommit:commit,selectionPolicy:FILES.slice(),recordsBySource,cardDataMap:{100:clone(first.data),101:clone(second.data),200:clone(rush.data)},selectedSource:{100:'cards.cdb',101:'cards.cdb',200:'cards-rush.cdb'}};
 const assets={schema:'ygo-universal-assets/v1',cardDataCommit:commit,cardDataHash:binding.cardDataHash,scriptsCommit:binding.scriptsCommit,scriptsManifestHash:binding.scriptsManifestHash,counts:{cardRecords:3,uniquePasscodes:3,runtimeDataEntries:3},sources:{databases:FILES.map(file=>({file,bytes:512,sha256:'5'.repeat(64),records:Object.keys(recordsBySource[file]).length,commit,url:'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/'+commit+'/'+file}))}};
 const rows=[[100,'Nombre conservado','Old text',17,16,123,'cards.cdb',1,1000,500,4,'0',3,0,0],[900,'Identidad heredada','Unresolved legacy',33,16,234,'legacy-data',1,null,null,null,'0',0,0,0]];
 const manifest={cardCount:2,cardsSha256:'9'.repeat(64),sourceCommit:'c'.repeat(40),canonicalNames:{},aliases:{},unmatchedLegacyRows:[{id:900,name:rows[1][1],source:rows[1][6]}],addedPrimarySourceMatches:[]};
 return{cardDataPack:pack,assetsManifest:assets,binding,current:{rows:clone(rows),manifest:clone(manifest)},base:{rows:clone(rows),manifest:clone(manifest)},checkedAt:'2026-12-22T12:00:00.000Z'};
}
const build=input=>P.build(input,{crypto});
function updateRecord(input,source,id,change){const record=input.cardDataPack.recordsBySource[source][id];change(record);if(record.data.type>0)input.cardDataPack.cardDataMap[id]=clone(record.data);}

(async()=>{
 await test('Exact passcodes retain names and add distinct primary and Rush source identities',async()=>{
  const input=fixture(),before=JSON.stringify(input),x=await build(input);
  assert.deepEqual(x.rows.map(row=>row[0]),[100,900,101,200]);assert.equal(x.rows[0][1],'Nombre conservado');assert.equal(x.rows[0][2],'Exact source text');assert.equal(x.rows[3][6],'cards-rush.cdb');assert.equal(x.rows[3][12],512);
  assert.deepEqual(x.manifest.canonicalNames[100],{canonicalName:'Source 100',legacyNames:['Nombre conservado'],source:'cards.cdb',passcodeMatched:true});
  assert.equal(x.rows[2][13],100);assert.equal(x.manifest.aliases[101],100);assert.deepEqual(x.rows[1],input.current.rows[1]);assert.equal(JSON.stringify(input),before);
  assert.deepEqual(x.manifest.addedPrimarySourceMatches.map(row=>row.id),[101]);assert.deepEqual(x.manifest.addedRushSourceMatches.map(row=>row.id),[200]);assert.equal(x.manifest.primarySourceCoverage.recordCount,2);assert.equal(x.manifest.rushSourceCoverage.usableRecordCount,1);assert.equal(x.manifest.rushSourceCoverage.tcgEligibilityInferred,false);
 });
 await test('Missing identities remain unresolved and keep historical statistics unchanged',async()=>{
  const input=fixture();input.base.manifest.historicalStatistics={schema:'fixture-historical-review',recordCount:1,statisticsOnly:true};
  const x=await build(input);assert.deepEqual(x.manifest.historicalStatistics,input.base.manifest.historicalStatistics);
  assert.equal(x.manifest.unmatchedLegacyRows[0].id,900);assert.equal(x.manifest.unknownMonsterCount,1);assert.equal(x.manifest.unknownSourceCount,1);assert.equal(x.manifest.matchedSourceCount,3);
  assert.equal(x.verification.officialIdentityCertified,false);assert.equal(x.verification.sourceBytesRecheckedInBrowser,false);
 });
 await test('Unknown source timestamps use zero while checkedAt records the actual check',async()=>{
  const input=fixture(),x=await build(input);assert.equal(x.checkedAt,input.checkedAt);assert.equal(x.manifest.retrievedAt,input.checkedAt);
  assert.equal(x.rows[0][5],0);assert.equal(x.rows[2][5],0);assert.equal(x.rows[1][5],234);assert.equal(x.manifest.sourceTimestamps.available,false);
  assert(x.manifest.sources.every(source=>source.commit===input.cardDataPack.sourceCommit));
 });
 await test('Projection content hash is deterministic and bindings are detached copies',async()=>{
  const input=fixture(),x=await build(input),y=await build(input);
  const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(x.rows)))).toString('hex');
  assert.equal(x.manifest.cardsSha256,digest);assert.deepEqual(x,y);assert.deepEqual(x.nativeRulesBinding,input.binding);assert.deepEqual(x.manifest.nativeRulesBinding,input.binding);
  x.nativeRulesBinding.cardDataHash='f'.repeat(64);assert.notEqual(x.nativeRulesBinding.cardDataHash,input.binding.cardDataHash);assert.equal(x.manifest.nativeRulesBinding.cardDataHash,input.binding.cardDataHash);
 });
 await test('Unsigned setcode words and signed category storage retain exact integer bits',async()=>{
  const input=fixture(),setcode=(65535n<<48n)|(1234n<<32n)|42n;
  updateRecord(input,'cards.cdb',100,r=>{r.raw.setcode=String(setcode-(1n<<64n));r.data.setcodes=[42,1234,65535];r.sourceTags.category=String((1n<<64n)-2147483648n);r.raw.race=String(1n<<62n);r.data.race=String(1n<<62n);});
  const x=await build(input);assert.equal(x.rows[0][11],String(setcode));assert.equal(x.rows[0][14],-2147483648);assert.equal(BigInt(x.rows[0][7]),1n<<62n);
 });
 await test('Inexact race or category projections fail rather than round u64 metadata',async()=>{
  const a=fixture();updateRecord(a,'cards.cdb',100,r=>{r.raw.race=String((1n<<62n)+1n);r.data.race=r.raw.race;});await rejects(()=>build(a),'NATIVE_CATALOGUE_INEXACT_INTEGER');
  const b=fixture();updateRecord(b,'cards.cdb',100,r=>{r.sourceTags.category=String((1n<<62n)+1n);});await rejects(()=>build(b),'NATIVE_CATALOGUE_INEXACT_INTEGER');
 });
 await test('A mismatched native map or selected source cannot supply UI metadata',async()=>{
  const a=fixture();a.cardDataPack.cardDataMap[100].attack++;await rejects(()=>build(a),'NATIVE_CATALOGUE_RUNTIME_DATA_MISMATCH');
  const b=fixture();b.cardDataPack.selectedSource[100]='cards-rush.cdb';await rejects(()=>build(b),'NATIVE_CATALOGUE_SELECTION_MISMATCH');
 });
 await test('Cross-commit source receipts and different native binding are rejected',async()=>{
  const a=fixture();a.assetsManifest.sources.databases[0].commit='d'.repeat(40);await rejects(()=>build(a),'NATIVE_CATALOGUE_SOURCE_RECEIPT');
  const b=fixture();b.binding.cardDataHash='6'.repeat(64);await rejects(()=>build(b),'NATIVE_CATALOGUE_ASSET_BINDING');
  const c=fixture();c.assetsManifest.sources.databases[0].url='https://untrusted.invalid/cards.cdb';await rejects(()=>build(c),'NATIVE_CATALOGUE_SOURCE_RECEIPT');
 });
 await test('Aliases reject new dangling references and cycles, preserving exact base exceptions',async()=>{
  const dangling=fixture();updateRecord(dangling,'cards.cdb',101,r=>{r.data.alias=777;});await rejects(()=>build(dangling),'NATIVE_CATALOGUE_NEW_DANGLING_ALIAS');
  const cycle=fixture();updateRecord(cycle,'cards.cdb',100,r=>{r.data.alias=101;});await rejects(()=>build(cycle),'NATIVE_CATALOGUE_ALIAS_CYCLE');
  const original=fixture();original.base.rows[0][13]=777;original.current.rows[0][13]=777;updateRecord(original,'cards.cdb',100,r=>{r.data.alias=777;});const x=await build(original);assert.equal(x.manifest.aliases[100],777);
 });
 await test('Rush aliases keep exact source and copy family without creating TCG eligibility',async()=>{
  const input=fixture();updateRecord(input,'cards-rush.cdb',200,r=>{r.data.alias=100;});const x=await build(input),rush=x.rows.find(row=>row[0]===200);
  assert.equal(rush[13],100);assert.equal(rush[6],'cards-rush.cdb');assert.equal(rush[12],512);assert.equal(x.manifest.aliases[200],100);assert.equal(x.manifest.rushSourceCoverage.officialAvailabilityVerified,false);
  const bad=fixture();updateRecord(bad,'cards-rush.cdb',200,r=>{r.data.alias=777;});await rejects(()=>build(bad),'NATIVE_CATALOGUE_NEW_DANGLING_ALIAS');
 });
 await test('New Rush rows without native type or Rush scope stay explicitly excluded',async()=>{
  const noType=fixture();updateRecord(noType,'cards-rush.cdb',200,r=>{r.data.type=0;});delete noType.cardDataPack.cardDataMap[200];noType.assetsManifest.counts.runtimeDataEntries--;
  const a=await build(noType);assert(!a.rows.some(row=>row[0]===200));assert.deepEqual(a.manifest.rushSourceCoverage.excludedPasscodes,[{id:200,reason:'NO_USABLE_NATIVE_TYPE'}]);assert.equal(a.manifest.rushSourceCoverage.usableRecordCount,0);
  const noScope=fixture();updateRecord(noScope,'cards-rush.cdb',200,r=>{r.sourceTags.ot=2;});const b=await build(noScope);assert(!b.rows.some(row=>row[0]===200));assert.deepEqual(b.manifest.rushSourceCoverage.excludedPasscodes,[{id:200,reason:'NO_RUSH_SCOPE_FLAG'}]);
 });
 await test('A later missing Rush passcode keeps its physical identity and first provenance unresolved',async()=>{
  const input=fixture(),first=await build(input),later=fixture();later.current={rows:first.rows,manifest:first.manifest};
  delete later.cardDataPack.recordsBySource['cards-rush.cdb'][200];delete later.cardDataPack.selectedSource[200];delete later.cardDataPack.cardDataMap[200];
  for(const key of ['cardRecords','uniquePasscodes','runtimeDataEntries'])later.assetsManifest.counts[key]--;later.assetsManifest.sources.databases.find(s=>s.file==='cards-rush.cdb').records=0;
  const x=await build(later);assert.deepEqual(x.rows.find(row=>row[0]===200),first.rows.find(row=>row[0]===200));assert(x.manifest.unmatchedLegacyRows.some(row=>row.id===200));assert.deepEqual(x.manifest.addedRushSourceMatches,first.manifest.addedRushSourceMatches);assert.equal(x.manifest.rushSourceCoverage.recordCount,0);
 });
 await test('Source changes do not remove base or current physical identities',async()=>{
  const input=fixture();input.current.rows=input.current.rows.slice(0,1);await rejects(()=>build(input),'NATIVE_CATALOGUE_BASE_ID_MISSING');
 });
 await test('Packed scales, race and setcodes must match normalized native data',async()=>{
  for(const [field,change,code]of [
   ['level',r=>{r.raw.level=5;},'NATIVE_CATALOGUE_LEVEL_MISMATCH'],
   ['race',r=>{r.raw.race='2';},'NATIVE_CATALOGUE_RACE_MISMATCH'],
   ['setcode',r=>{r.raw.setcode='1';},'NATIVE_CATALOGUE_SETCODE_MISMATCH']]){
   const input=fixture();updateRecord(input,'cards.cdb',100,change);await rejects(()=>build(input),code);
  }
 });
 await test('Unsafe object keys and malformed check times fail before output',async()=>{
  const a=fixture();a.untrusted=JSON.parse('{"__proto__":{"polluted":true}}');await rejects(()=>build(a),'NATIVE_CATALOGUE_UNSAFE_KEY');assert.equal({}.polluted,undefined);
  const b=fixture();b.checkedAt='not a date';await rejects(()=>build(b),'NATIVE_CATALOGUE_CHECKED_AT');
 });
 await test('Actual 1001 adds primary and Rush identities with independent technical pools',async()=>{
  const j=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
  const rows=j('src/data/cards.json'),manifest=j('src/data/catalog-manifest.json'),release=j('.cache/universal/automation-candidate/release/manifest.json');
  const input={cardDataPack:j('.cache/universal/automation-candidate/assets/card-data.json'),assetsManifest:release.assets,binding:release.binding,current:{rows,manifest},base:{rows,manifest},checkedAt:'2026-12-22T12:00:00.000Z'};
  const x=await build(input),oldIDs=new Set(rows.map(row=>row[0]));
  const expectedRush=Object.values(input.cardDataPack.recordsBySource['cards-rush.cdb']).filter(r=>r.data.type>0&&(r.sourceTags.ot&512)&&input.cardDataPack.selectedSource[r.data.code]==='cards-rush.cdb'&&!oldIDs.has(r.data.code));
  assert.equal(x.rows.length-rows.length,39+expectedRush.length);assert(x.rows.some(row=>row[0]===48800176&&row[13]===48800175));assert(x.rows.some(row=>row[0]===160462005&&row[6]==='cards-rush.cdb'&&(row[12]&512)));assert(rows.every(row=>x.rows.some(item=>item[0]===row[0]&&item[1]===row[1])));
  assert.equal(x.rows.filter(row=>!oldIDs.has(row[0])&&row[6]==='cards.cdb').length,39);assert.equal(x.rows.filter(row=>!oldIDs.has(row[0])&&row[6]==='cards-rush.cdb').length,expectedRush.length);assert.equal(x.manifest.primarySourceCoverage.recordCount,14798);
  assert(!x.manifest.addedPrimarySourceMatches.some(row=>row.id===160462005));assert(x.manifest.addedRushSourceMatches.some(row=>row.id===160462005));
  const W={YGO_CATALOG_MANIFEST:clone(manifest),YGO_BUILD_MANIFEST:{catalogSha256:manifest.cardsSha256},CARD_CATALOG:rows.map(row=>({id:row[0],name:row[1],qty:1})),getEmbeddedDB:async()=>clone(rows),crypto,dispatchEvent:()=>{},YGOUpdateStore:{load:async()=>({revision:0,current:null,previous:null,meta:{},issues:[]})}};
  const context=vm.createContext({window:W,structuredClone,TextEncoder,crypto,console,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}}});
  vm.runInContext(fs.readFileSync(path.join(root,'src/app/catalog.js'),'utf8'),context);await W.YGODataCatalog.ready;
  const C=W.YGODataCatalog,checked=await C.validateRuntimeSnapshot(x);assert.equal(checked.pass,true,JSON.stringify(checked.errors));
  const token=await C.prepareRuntimePublication(x);C.activateRuntimePublication(token);
  const newRush=C.lookup(160462005);assert.equal(newRush.source,'cards-rush.cdb');assert.equal(newRush.technicalSourceMatched,true);assert.equal(C.poolEvidence(newRush,'rush').eligible,true);assert.equal(C.poolEvidence(newRush,'tcg').eligible,false);assert.equal(C.poolEvidence(newRush,'ocg').eligible,false);
  const missingProof=clone(x);missingProof.manifest.addedRushSourceMatches=[];
  // Restore mode starts from the original base, so these are genuinely new
  // rows and must retain exact Rush-source addition evidence.
  const denied=await C.validateRuntimeSnapshot(missingProof,{restoring:true});assert.equal(denied.pass,false);assert(denied.errors.some(e=>e.code==='NEW_ID_NOT_PRIMARY_TECHNICAL_SOURCE'));
  const forgedPool=clone(x);forgedPool.rows.find(row=>row[0]===160462005)[12]=2;forgedPool.manifest.cardsSha256=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(forgedPool.rows)))).toString('hex');
  const forged=await C.validateRuntimeSnapshot(forgedPool,{restoring:true});assert.equal(forged.pass,false);assert(forged.errors.some(e=>e.code==='NEW_ID_NOT_PRIMARY_TECHNICAL_SOURCE'&&e.id===160462005));
 });
 console.log(JSON.stringify({pass:true,checks:checks.length,scope:'METADATA_PROJECTION_AND_REAL_CATALOGUE_CONSUMER',nativeExecutionClaimed:false}));
})().catch(error=>{console.error(error);process.exitCode=1;});

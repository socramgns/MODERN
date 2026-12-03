/* R27 transport compatibility: real reviewed catalogue, real WebCrypto and
 * SQL.js/WASM. Upstream HTTP and durable IndexedDB use explicit test doubles;
 * no network source, official identity, or browser persistence is certified. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {harness,fakeIndexedDB,payloadFor}=require('./catalog_runtime_updates.cjs');
const ROOT=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(ROOT,file)),copy=structuredClone;
// VM arrays/objects have different prototypes. Normalize only at assertion
// boundaries; all field values, order, NULLs and metadata remain exact.
const plain=value=>JSON.parse(JSON.stringify(value));
const sha=value=>createHash('sha256').update(value).digest('hex');
const commit='d'.repeat(40),now=1800000000000,FILES=['cards.cdb','cards-rush.cdb','cards-skills.cdb','cards-unofficial.cdb','cards-skills-unofficial.cdb'];
const RAW='https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/';
const initSqlJs=require('../src/vendor/sqlite/sql-wasm.js'),wasm=read('src/vendor/sqlite/sql-wasm.wasm');
const fixture=spawnSync('python3',['-c',String.raw`import importlib.util,json,pathlib
r=pathlib.Path.cwd();s=importlib.util.spec_from_file_location('h',r/'tools/review_historical_stats.py');h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
rows=json.loads((r/'src/data/cards.json').read_bytes());manifest=json.loads((r/'src/data/catalog-manifest.json').read_bytes());original=h.reconstruct_baseline(rows);reviewed,metadata=h.apply_review(rows,manifest)
manifest.update(historicalStatistics=metadata,cardsSha256=metadata['reviewedCatalogueSha256'],unknownMonsterIds=[x[0] for x in reviewed if x[3]&1 and (x[8] is None or x[9] is None)],unknownMonsterCount=3)
print(json.dumps(dict(rows=reviewed,original=original,manifest=manifest),ensure_ascii=False,separators=(',',':')))`],{cwd:ROOT,encoding:'utf8',maxBuffer:48*1024*1024});
assert.equal(fixture.status,0,fixture.stderr);
const fixed=JSON.parse(fixture.stdout),metadata=fixed.manifest.historicalStatistics,reviewedIds=new Set(metadata.records.map(r=>r.id));
let SQL,upstream;

function cdb(row){
 const db=new SQL.Database();
 db.run('CREATE TABLE datas (id INTEGER,ot INTEGER,alias INTEGER,setcode INTEGER,type INTEGER,atk INTEGER,def INTEGER,level INTEGER,race INTEGER,attribute INTEGER,category INTEGER); CREATE TABLE texts (id INTEGER,name TEXT,desc TEXT);');
 db.run('INSERT INTO datas VALUES (?,?,?,CAST(? AS INTEGER),?,?,?,?,?,?,?)',[row[0],row[12],row[13],row[11],row[3],row[8],row[9],row[10],row[7],row[4],row[14]]);
 db.run('INSERT INTO texts VALUES (?,?,?)',[row[0],row[1],row[2]]);
 const bytes=Buffer.from(db.export());db.close();return bytes;
}
function fetcher(){
 const calls=[];const fetch=async(url,options)=>{
  assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
  const file=FILES.find(name=>url===RAW+commit+'/'+name);assert(file,'Unexpected source URL: '+url);calls.push(file);
  return new Response(upstream[file],{headers:{'content-length':String(upstream[file].length)}});
 };fetch.calls=calls;return fetch;
}
async function environment({old=true,added=false}={}){
 const db=fakeIndexedDB(),first=await harness({rows:fixed.rows,manifest:fixed.manifest,indexedDB:db});
 if(old){
  const rows=copy(fixed.original);
  if(added){const row=copy(rows.find(r=>r[6]==='cards.cdb'&&(r[3]&17)===17));row[0]=99999991;row[1]='SYNTHETIC HISTORICAL UPDATER RETAINED NORMAL';row[13]=0;rows.push(row);}
  const prior=payloadFor(rows,fixed.manifest);delete prior.manifest.historicalStatistics;
  await first.S.commit('catalogue',prior);
 }
 const h=await harness({rows:fixed.rows,manifest:fixed.manifest,indexedDB:db});
 Object.assign(h.ctx,{TextDecoder,DataView,AbortController});
 Object.assign(h.W,{YGO_UPDATE_TEST_MODE:true,fetch:async()=>{throw Error('Unexpected live network');},atob:global.atob,initSqlJs,
  YGO_UPDATE_SQLITE_ASSET:{version:'1.14.2',wasmBase64:wasm.toString('base64'),sha256:sha(wasm)}});
 vm.runInContext(read('src/app/catalog-updater.js').toString(),h.ctx,{filename:'catalog-updater.js'});
 return h;
}
async function download(h){const fetch=fetcher(),result=await h.W.YGOCatalogUpdater.download({sourceCommit:commit,test:{fetch,now:()=>now}});assert.deepEqual(fetch.calls,FILES);return result;}
function assertIdentityKept(before,after){
 const byId=new Map(after.map(row=>[row[0],row]));
 for(const row of before.filter(row=>reviewedIds.has(row[0]))){const next=byId.get(row[0]);for(let i=0;i<15;i++)if(![8,9,10].includes(i))assert.equal(next[i],row[i],`Identity field ${row[0]}:${i}`);}
}

(async()=>{
 SQL=await initSqlJs({wasmBinary:wasm});
 // Deliberately tiny upstream snapshots omit the legacy IDs, forcing the
 // retention branch. Every response is a real, integrity-checked SQLite CDB.
 const primary=fixed.rows.find(row=>row[6]==='cards.cdb'&&row[13]===0&&row[7]<Number.MAX_SAFE_INTEGER);
 upstream=Object.fromEntries(FILES.map(file=>[file,cdb(primary)]));
 const tests=[];async function test(name,fn){try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}}
 await test('An actual old durable runtime receives only the48 reviewed statistical overlays during a new candidate download',async()=>{
  const h=await environment(),old=h.C.rawRows(),stored=await h.S.load('catalogue');
  assert.equal(h.C.status().runtimeActive,true);assert.equal(h.C.status().unknownMonsterStats,51);assert.equal(h.C.historicalStatisticsStatus().currentlyApplied,0);
  const result=await download(h);assert.equal(result.status,'candidate',JSON.stringify(result));
  const payload=result.payload;assertIdentityKept(old,payload.rows);
  for(const record of metadata.records)assert.deepEqual(plain(payload.rows.find(row=>row[0]===record.id)),fixed.rows.find(row=>row[0]===record.id));
  assert.equal(payload.manifest.unknownMonsterCount,3);assert.deepEqual(plain(payload.manifest.historicalStatistics),metadata);
  assert.equal(payload.manifest.historicalStatistics.sourceMatchingPromoted,false);assert.equal(payload.manifest.historicalStatistics.officialIdentityCertified,false);
  for(const id of reviewedIds)assert(payload.manifest.unmatchedLegacyRows.some(row=>row.id===id));
  assert.equal(h.C.status().unknownMonsterStats,51);assert.deepEqual(await h.S.load('catalogue'),stored,'Download must not publish or persist');
  assert.equal((await h.C.installRuntimeSnapshot(payload)).pass,true);
  assert.equal(h.C.status().unknownMonsterStats,3);assert.equal(h.C.historicalStatisticsStatus().currentlyApplied,48);
  for(const id of reviewedIds){assert.equal(h.C.rulesCard(id).technicalSourceMatched,false);assert.equal(h.C.rulesCard(id).metadataVerified,false);assert.equal(h.C.profileCompatible(id),false);}
 });
 await test('The transport retains newer active IDs and never reapplies statistics through a different identity',async()=>{
  const h=await environment({added:true}),result=await download(h);assert.equal(result.status,'candidate',JSON.stringify(result));
  const retained=h.C.rawRows().find(row=>row[0]===99999991);
  assert.deepEqual(plain(result.payload.rows.find(row=>row[0]===99999991)),plain(retained));
  assert(result.payload.manifest.unmatchedLegacyRows.some(row=>row.id===99999991));
  assert.equal((await h.C.installRuntimeSnapshot(result.payload)).pass,true);assert(h.C.lookup(99999991));
 });
 await test('The reviewed manifest comes from the frozen base rather than a runtime metadata claim',async()=>{
  const h=await environment(),actual=h.C,forged=actual.runtimeSnapshot();forged.manifest.historicalStatistics={schema:metadata.schema,recordCount:999,officialIdentityCertified:true};
  h.W.YGODataCatalog={...actual,runtimeSnapshot:()=>copy(forged)};
  const result=await download(h);assert.equal(result.status,'candidate',JSON.stringify(result));assert.deepEqual(plain(result.payload.manifest.historicalStatistics),metadata);
 });
 await test('Conflicting known values and changed name, type, source or other identity fields remain untouched and are rejected',async()=>{
  const changes=[row=>row[8]=9999,row=>row[1]+=' forged',row=>row[3]^=16,row=>row[6]='cards.cdb',row=>row[7]=1,row=>row[13]=1];
  for(const change of changes){
   const h=await environment(),actual=h.C,rows=actual.rawRows(),target=rows.find(row=>row[0]===metadata.records[0].id);change(target);let captured;
   h.W.YGODataCatalog={...actual,rawRows:()=>copy(rows),validateRuntimeSnapshot:async payload=>{captured=copy(payload);return actual.validateRuntimeSnapshot(payload);}};
   const result=await download(h);assert.equal(result.status,'error',JSON.stringify(result));assert.equal(result.error.code,'CANDIDATE_VALIDATION_FAILED');
   assert.deepEqual(captured.rows.find(row=>row[0]===target[0]),target,'A conflict must not be silently repaired');
   assert.equal(h.C.status().unknownMonsterStats,51);
  }
 });
 await test('A partially present exact approved statistic is preserved while only the remainingNULL fields are filled',async()=>{
  const h=await environment(),actual=h.C,rows=actual.rawRows(),record=metadata.records[0],target=rows.find(row=>row[0]===record.id);
  target[8]=record.statistics.atk;
  h.W.YGODataCatalog={...actual,rawRows:()=>copy(rows)};
  const result=await download(h);assert.equal(result.status,'candidate',JSON.stringify(result));
  assert.equal(target[8],record.statistics.atk);assert.equal(target[9],null);assert.equal(target[10],null);
  assert.deepEqual(result.payload.rows.find(row=>row[0]===record.id),fixed.rows.find(row=>row[0]===record.id));
  assert.equal(h.C.status().unknownMonsterStats,51);
 });
 await test('Already reviewed values are stable and each remaining conflicting or type-mismatched ID stays unknown',async()=>{
  const h=await environment({old:false}),before=h.C.rawRows(),result=await download(h);assert.equal(result.status,'candidate',JSON.stringify(result));
  for(const row of before.filter(row=>reviewedIds.has(row[0])||[100000620,101111010,101111011].includes(row[0])))assert.deepEqual(plain(result.payload.rows.find(next=>next[0]===row[0])),plain(row));
  assert.deepEqual([...result.payload.manifest.unknownMonsterIds].sort((a,b)=>a-b),[100000620,101111010,101111011]);
 });
 const report={schema:'ygo-historical-updater-tests/v1',pass:tests.every(row=>row.pass),groups:tests.length,tests,scope:'REAL_REVIEWED_CATALOGUE_REAL_SQLJS_WASM_HTTP_AND_INDEXEDDB_DOUBLES_NO_OFFICIAL_CERTIFICATION'};
 console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

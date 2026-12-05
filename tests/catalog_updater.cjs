/* Real SQL.js/WASM transport tests. Synthetic fixtures below are SQLite
 * databases made by the vendored parser, never JSON masquerading as CDB. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash,webcrypto} = require('node:crypto');
const root = path.resolve(__dirname,'..');
const initSqlJs = require('../src/vendor/sqlite/sql-wasm.js');
const wasm = fs.readFileSync(path.join(root,'src/vendor/sqlite/sql-wasm.wasm'));
const receipt = JSON.parse(fs.readFileSync(path.join(root,'src/vendor/sqlite/source-receipt.json'),'utf8'));
const source = fs.readFileSync(path.join(root,'src/app/catalog-updater.js'),'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const commit = 'b'.repeat(40), oldCommit = 'a'.repeat(40), now = 1800000000000;
const files = ['cards.cdb','cards-rush.cdb','cards-skills.cdb','cards-unofficial.cdb','cards-skills-unofficial.cdb'];
const API = 'https://api.github.com/repos/ProjectIgnis/BabelCDB/commits/master';
const RAW = 'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/';
let SQL, passed = 0;

function cdb(rows,options = {}) {
  const db = new SQL.Database();
  db.run('CREATE TABLE datas (id INTEGER,ot INTEGER,alias INTEGER,setcode INTEGER,type INTEGER,atk INTEGER,def INTEGER,level INTEGER,race INTEGER,attribute INTEGER,category INTEGER); CREATE TABLE texts (id INTEGER,name TEXT,desc TEXT);');
  for (const item of rows) {
    const row = {id:1,name:'Technical name',desc:'Original text',type:33,attribute:16,race:1,atk:1000,def:1000,level:4,setcode:'0',ot:3,alias:0,category:0,...item};
    db.run('INSERT INTO datas VALUES (?,?,?,CAST(? AS INTEGER),?,?,?,?,?,?,?)',[row.id,row.ot,row.alias,row.setcode,row.type,row.atk,row.def,row.level,row.race,row.attribute,row.category]);
    db.run('INSERT INTO texts VALUES (?,?,?)',[row.id,row.name,row.desc]);
  }
  if (options.sql) db.run(options.sql);
  const bytes = Buffer.from(db.export()); db.close(); return bytes;
}

function fixtures() {
  return {
    'cards.cdb':cdb([{id:1,name:'Canonical new name',atk:2400,def:1200,setcode:'114050176489951396'},{id:10,name:'New primary',type:67108897,def:5,level:2,alias:1}]),
    'cards-rush.cdb':cdb([{id:1,name:'Lower priority',atk:9999},{id:20,name:'New Rush',ot:512}]),
    'cards-skills.cdb':cdb([{id:30,name:'New Skill',type:134217728}]),
    'cards-unofficial.cdb':cdb([{id:40,name:'New unofficial',race:4611686018427387904},{id:1,name:'Lowest priority'}]),
    'cards-skills-unofficial.cdb':cdb([{id:50,name:'New unofficial skill',type:134217728}])
  };
}

function fakeFetch(data,options = {}) {
  const calls = [];
  const fetch = async (url,init) => {
    calls.push(url);
    assert.equal(init.credentials,'omit'); assert.equal(init.redirect,'error');
    if (url === API) return new Response(JSON.stringify({sha:options.commit || commit,url:'https://api.github.com/repos/ProjectIgnis/BabelCDB/commits/' + (options.commit || commit)}),{status:options.apiStatus || 200});
    const file = url.slice(url.lastIndexOf('/')+1);
    assert(files.includes(file));
    assert(url === RAW + (options.raw ? 'master' : options.commit || commit) + '/' + file);
    if (file === options.failFile) return new Response('unavailable',{status:503});
    const bytes = options.changeSecond && calls.filter(call => call.endsWith('/'+file)).length > 1 ? options.changeSecond : data[file];
    return new Response(bytes,{headers:{'content-length':String(bytes.length + (options.partialFile === file ? 1 : 0))}});
  };
  fetch.calls = calls; return fetch;
}

function harness(options = {}) {
  const rows = options.rows || [[1,'Retained name','old text',33,16,1,'cards.cdb',1,1000,1000,4,'0',3,0,0],
    [2,'Unknown legacy','unknown',1,0,1,'missing.cdb',null,null,null,null,null,null,null,null]];
  const manifest = options.manifest || {sourceCommit:oldCommit,cardCount:rows.length,cardsSha256:sha(JSON.stringify(rows)),sources:[],
    aliases:{},canonicalNames:{},unmatchedLegacyRows:[{id:2,name:'Unknown legacy',source:'missing.cdb',reason:'PASSCODE_NOT_IN_PINNED_BABELCDB_SNAPSHOT'}],
    addedPrimarySourceMatches:[],addedRestrictedSourceMatches:[],restrictedNamesNotInRetainedCatalogue:[],
    retainedBeforePrimaryExpansion:{cardCount:rows.length,orderedPasscodesSha256:sha(JSON.stringify(rows.map(row=>row[0])))}};
  let validated = 0, installations = 0;
  const window = {YGO_UPDATE_TEST_MODE:options.testMode !== false,fetch:options.fetch || (async()=>{throw new Error('Unexpected network');}),
    crypto:webcrypto,atob:global.atob,initSqlJs,
    YGO_UPDATE_SQLITE_ASSET:{version:'1.14.2',wasmBase64:wasm.toString('base64'),sha256:options.badAsset ? '0'.repeat(64) : sha(wasm)},
    YGODataCatalog:{ready:Promise.resolve(),rawRows:()=>clone(rows),baseSnapshot:()=>({rows:clone(rows),manifest:clone(manifest)}),
      runtimeSnapshot:()=>null,status:()=>({sourceCommit:manifest.sourceCommit,cardsSha256:manifest.cardsSha256}),
      installRuntimeSnapshot:()=>{installations++;throw new Error('Transport must not install');},
      validateRuntimeSnapshot:async payload=>{
        validated++;
        assert.equal(payload.manifest.cardsSha256,sha(JSON.stringify(payload.rows)));
        assert.equal(payload.hashEncoding,'JSON.stringify/UTF-8'); assert.equal(payload.manifest.hashEncoding,payload.hashEncoding);
        assert.equal(payload.manifest.cardCount,payload.rows.length);
        assert.equal(payload.manifest.sources.length,5);
        for (const entry of payload.manifest.sources) {
          assert.equal(entry.commit,payload.sourceCommit);
          assert.equal(entry.url,RAW + (payload.sourceCommit || 'master') + '/' + entry.file);
          assert.match(entry.sha256,/^[a-f0-9]{64}$/); assert(entry.bytes>=512); assert(entry.records>0);
        }
        return options.rejectValidation ? {pass:false,errors:['fixture rejection']} : {pass:true};
      }}};
  const parserRequests=[];
  const context=vm.createContext({window,TextEncoder,TextDecoder,Uint8Array,DataView,AbortController,setTimeout,clearTimeout,console,
    ...(options.freshVendor?{crypto:webcrypto,performance:global.performance,URL,
      fetch:url=>{parserRequests.push(String(url));throw Error('Unexpected external SQLite parser request')},
      XMLHttpRequest:class XMLHttpRequest{constructor(){parserRequests.push('XMLHttpRequest');throw Error('Unexpected external SQLite parser request')}}}:{}),
    CustomEvent:class CustomEvent{constructor(type,options){this.type=type;this.detail=options?.detail;}}});
  if(options.freshVendor){
    // The fixture factory above is already initialized to construct SQLite
    // test DBs. Evaluate the actual vendor again in browser mode so its first
    // initSqlJs call must run locateFile, as it does in a standalone HTML.
    vm.runInContext(fs.readFileSync(path.join(root,'src/vendor/sqlite/sql-wasm.js'),'utf8'),context,{filename:'sql-wasm.js'});
    window.initSqlJs=vm.runInContext('initSqlJs',context);
    assert.equal(vm.runInContext('typeof process',context),'undefined');
    assert.notEqual(window.initSqlJs,initSqlJs);
  }
  if(options.realCatalog){
    window.YGO_CATALOG_MANIFEST=clone(manifest);window.CARD_CATALOG=rows.map(row=>({id:row[0],name:row[1]}));
    window.getEmbeddedDB=async()=>clone(rows);window.dispatchEvent=()=>{};
    vm.runInContext(fs.readFileSync(path.join(root,'src/app/catalog.js'),'utf8'),context,{filename:'catalog.js'});
  }
  vm.runInContext(source,context,{filename:'catalog-updater.js'});
  return {updater:window.YGOCatalogUpdater,window,rows,manifest,parserRequests,validated:()=>validated,installations:()=>installations};
}

async function group(name,run) { await run(); passed++; console.log('PASS '+name); }
async function expectError(h,data,code,options = {}) {
  const result = await h.updater.download({sourceCommit:commit,test:{fetch:fakeFetch(data),now:()=>now},...options});
  assert.equal(result.status,'error',JSON.stringify(result)); assert.equal(result.error.code,code,JSON.stringify(result));
  assert.equal(h.installations(),0); return result;
}

(async () => {
  SQL = await initSqlJs({wasmBinary:wasm});
  const data = fixtures();
  await group('vendored package provenance and exact embedded WASM',async()=>{
    assert.equal(receipt.version,'1.14.2');
    for (const [file,entry] of Object.entries(receipt.files)) {
      const bytes=fs.readFileSync(path.join(root,'src/vendor/sqlite',file));assert.equal(bytes.length,entry.bytes);assert.equal(sha(bytes),entry.sha256);
    }
    const h=harness();assert.equal(h.updater.capabilities().embeddedWasm,true);assert.equal(h.updater.capabilities().canInstall,false);
  });
  await group('immutable GitHub discovery and unchanged commit',async()=>{
    const h=harness(), fetch=fakeFetch(data), result=await h.updater.check({test:{fetch,now:()=>now}});
    assert.equal(result.status,'available');assert.equal(result.sourceCommit,commit);assert.equal(fetch.calls.length,1);
    const unchanged=await h.updater.check({test:{fetch:fakeFetch(data,{commit:oldCommit}),now:()=>now}});
    assert.equal(unchanged.status,'unchanged');assert.equal(h.validated(),0);
  });
  await group('real SQLite addition, exact setcode, precedence, names and unknowns',async()=>{
    const h=harness(), before=JSON.stringify(h.rows), fetch=fakeFetch(data), result=await h.updater.download({sourceCommit:commit,test:{fetch,now:()=>now}});
    assert.equal(result.status,'candidate',JSON.stringify(result));assert.equal(fetch.calls.length,5);assert.equal(h.validated(),1);assert.equal(h.installations(),0);
    const p=result.payload;assert.equal(JSON.stringify(p.rows.map(row=>row[0])),JSON.stringify([1,2,10]));
    assert.equal(p.rows[0][1],'Retained name');assert.equal(p.rows[0][8],2400);assert.equal(p.rows[0][11],'114050176489951396');
    assert.equal(JSON.stringify(p.rows[1]),JSON.stringify(h.rows[1]));assert.equal(p.rows[2][6],'cards.cdb');assert.equal(p.rows[2][9],5);
    assert.equal(p.manifest.canonicalNames[1].canonicalName,'Canonical new name');assert.equal(p.manifest.aliases[10],1);
    assert.equal(p.manifest.primarySourceCoverage.recordCount,2);assert.equal(p.manifest.unknownMonsterCount,1);
    assert.equal(before,JSON.stringify(h.rows));
  });
  await group('HTTP403 raw fallback requires both full matching reads',async()=>{
    const h=harness(), fetch=fakeFetch(data,{apiStatus:403,raw:true});
    const result=await h.updater.check({test:{fetch,now:()=>now}});
    assert.equal(result.status,'available',JSON.stringify(result));assert.equal(result.sourceCommit,null);assert.equal(result.retrievalMode,'RAW_BRANCH_DOUBLE_READ');
    assert.equal(fetch.calls.length,11);assert.match(result.sourceVersion,/^sha256:[a-f0-9]{64}$/);
    const candidate=await h.updater.download({sourceCommit:null,sourceVersion:result.sourceVersion,test:{fetch,now:()=>now}});
    assert.equal(candidate.status,'candidate');assert.equal(fetch.calls.length,11);assert.equal(candidate.payload.verification.rounds,2);
    assert.equal(JSON.stringify(candidate.payload.verification.firstHashes),JSON.stringify(candidate.payload.verification.secondHashes));
    const expected=sha(JSON.stringify(files.map(file=>[file,sha(data[file])]).sort((a,b)=>a[0].localeCompare(b[0],'en'))));
    assert.equal(candidate.payload.sourceVersion,'sha256:'+expected);assert.equal(candidate.payload.manifest.sourceCommit,null);
  });
  await group('raw branch race aborts before candidate publication',async()=>{
    const h=harness();await expectError(h,data,'SOURCE_CHANGED_DURING_DOWNLOAD',{sourceCommit:null,test:{fetch:fakeFetch(data,{raw:true,changeSecond:cdb([{id:999}])}),now:()=>now}});
    assert.equal(h.validated(),0);
  });
  await group('raw fallback unchanged inventory preserves pinned active data',async()=>{
    const h=harness({manifest:{sourceCommit:oldCommit,cardsSha256:'base',sources:files.map(file=>({file,sha256:sha(data[file])}))}});
    const result=await h.updater.download({sourceCommit:null,test:{fetch:fakeFetch(data,{raw:true}),now:()=>now}});
    assert.equal(result.status,'unchanged');assert.equal(h.validated(),0);
  });
  await group('failed transport, partial body and fixed source guards',async()=>{
    const h=harness();
    await expectError(h,data,'HTTP_ERROR',{test:{fetch:fakeFetch(data,{failFile:files[2]}),now:()=>now}});
    await expectError(h,data,'INCOMPLETE_DOWNLOAD',{test:{fetch:fakeFetch(data,{partialFile:files[0]}),now:()=>now}});
    await expectError(h,data,'UNSAFE_SOURCE_OVERRIDE',{url:'https://evil.example/cards.cdb'});
    await expectError(h,data,'INVALID_SOURCE_COMMIT',{sourceCommit:'master'});
    const prod=harness({testMode:false});const disabled=await prod.updater.check({test:{fetch:fakeFetch(data)}});assert.equal(disabled.error.code,'TEST_HOOK_DISABLED');
  });
  await group('bad SQLite header, truncated pages and corrupt SQLite integrity',async()=>{
    await expectError(harness(),{...data,'cards.cdb':Buffer.alloc(1024)},'INVALID_SQLITE_HEADER');
    await expectError(harness(),{...data,'cards.cdb':data['cards.cdb'].subarray(0,-1)},'INCOMPLETE_SQLITE');
    const corrupt=Buffer.from(data['cards.cdb']);corrupt[100]=255;
    const result=await harness().updater.download({sourceCommit:commit,test:{fetch:fakeFetch({...data,'cards.cdb':corrupt}),now:()=>now}});
    assert.equal(result.status,'error');assert(['SQLITE_INTEGRITY_FAILED','INVALID_CDB_SQLITE'].includes(result.error.code),JSON.stringify(result));
  });
  await group('duplicate IDs, missing text and technical column validation',async()=>{
    await expectError(harness(),{...data,'cards.cdb':cdb([{id:1},{id:1}])},'DUPLICATE_CDB_ID');
    await expectError(harness(),{...data,'cards.cdb':cdb([{id:1}],{sql:'UPDATE texts SET id=999'})},'CDB_IDENTITY_JOIN_MISMATCH');
    await expectError(harness(),{...data,'cards.cdb':cdb([{id:1,atk:1.5}])},'INVALID_CDB_COLUMN_TYPE');
    await expectError(harness(),{...data,'cards.cdb':cdb([{id:1,type:0}])},'INVALID_TECHNICAL_ROW');
    await expectError(harness(),{...data,'cards.cdb':cdb([{id:0}])},'INVALID_CARD_IDENTITY');
  });
  await group('alias self loops and cross-card cycles rejected',async()=>{
    await expectError(harness(),{...data,'cards.cdb':cdb([{id:1,alias:1}])},'ALIAS_CYCLE');
    await expectError(harness(),{...data,'cards.cdb':cdb([{id:1,alias:10},{id:10,alias:1}])},'ALIAS_CYCLE');
  });
  await group('immutable source receipts, parser digest and validator rejection',async()=>{
    const manifest={sourceCommit:commit,cardsSha256:'base',sources:files.map(file=>({file,sha256:sha(data[file]),bytes:data[file].length}))};
    manifest.sources[0].sha256='0'.repeat(64);
    await expectError(harness({manifest}),data,'SOURCE_RECEIPT_MISMATCH',{force:true});
    await expectError(harness({badAsset:true}),data,'SQLITE_ASSET_HASH_MISMATCH');
    await expectError(harness({rejectValidation:true}),data,'CANDIDATE_VALIDATION_FAILED');
  });
  await group('real cached five-CDB snapshot parsed from original bytes',async()=>{
    const manifest=JSON.parse(fs.readFileSync(path.join(root,'src/data/catalog-manifest.json'),'utf8'));
    const rows=JSON.parse(fs.readFileSync(path.join(root,'src/data/cards.json'),'utf8'));
    const cached={};for(const file of files)cached[file]=fs.readFileSync(path.join(root,'.cache/catalog',manifest.sourceCommit+'-'+file));
    const h=harness({rows,manifest,realCatalog:true}), result=await h.updater.download({sourceCommit:manifest.sourceCommit,force:true,test:{fetch:fakeFetch(cached,{commit:manifest.sourceCommit}),now:()=>now}});
    assert.equal(result.status,'candidate',JSON.stringify(result));assert.equal(result.payload.rows.length,rows.length);
    assert.equal(result.payload.manifest.primarySourceCoverage.recordCount,14759);
    assert.equal(result.payload.manifest.unmatchedLegacyRows.length,manifest.unmatchedLegacyRows.length);
    assert.equal(result.payload.manifest.sources[0].sha256,manifest.sources[0].sha256);
    assert.equal(result.payload.manifest.cardsSha256,sha(JSON.stringify(result.payload.rows)));
    assert.equal(h.installations(),0);
    assert.equal(h.window.YGODataCatalog.runtimeSnapshot(),null);
  });
  await group('fresh browser vendor initializes embedded WASM through production catalogue path',async()=>{
    const manifest=JSON.parse(fs.readFileSync(path.join(root,'src/data/catalog-manifest.json'),'utf8'));
    const rows=JSON.parse(fs.readFileSync(path.join(root,'src/data/cards.json'),'utf8'));
    const cached={};for(const file of files)cached[file]=fs.readFileSync(path.join(root,'.cache/catalog',manifest.sourceCommit+'-'+file));
    const fetch=fakeFetch(cached,{commit:manifest.sourceCommit});
    const h=harness({rows,manifest,realCatalog:true,freshVendor:true,testMode:false,fetch});
    assert.equal(h.updater.capabilities().testHooks,false);
    // No options.test hooks: only fixed CDB network responses are mocked.
    // The fresh vendor, asset hash/decode, WASM initialization and SQLite
    // integrity checks all use the production transport path.
    const result=await h.updater.download({sourceCommit:manifest.sourceCommit,force:true});
    assert.equal(result.status,'candidate',JSON.stringify(result));
    assert.equal(fetch.calls.length,5);
    assert.equal(result.payload.rows.length,rows.length);
    assert.equal(result.payload.manifest.primarySourceCoverage.recordCount,14759);
    assert.equal(result.payload.manifest.sources[0].sha256,manifest.sources[0].sha256);
    assert.equal(h.parserRequests.length,0,'Bundled WASM must not require fetch or XMLHttpRequest');
    assert.equal(h.window.YGODataCatalog.runtimeSnapshot(),null);
    assert.equal(h.installations(),0);
  });
  await group('production API transport rejection falls back to two raw reads with fresh embedded parser',async()=>{
    for(const mode of ['TypeError',429,503]){
      let apiCalls=0;const raw=fakeFetch(data,{raw:true});
      const fetch=async(url,init)=>{if(url===API){apiCalls++;if(mode==='TypeError')throw new TypeError('Failed to fetch');return new Response('Service unavailable',{status:mode})}return raw(url,init)};
      const h=harness({testMode:false,freshVendor:mode==='TypeError',fetch});
      const result=await h.updater.download();
      assert.equal(result.status,'candidate',JSON.stringify(result));assert.equal(result.sourceCommit,null);assert.equal(result.retrievalMode,'RAW_BRANCH_DOUBLE_READ');
      assert.equal(apiCalls,1);assert.equal(raw.calls.length,10);assert.equal(result.payload.verification.rounds,2);assert.equal(h.parserRequests.length,0);assert.equal(h.installations(),0);
    }
  });
  await group('malformed or unsafe successful API responses never downgrade to raw branch reads',async()=>{
    const valid=JSON.stringify({sha:commit,url:'https://api.github.com/repos/ProjectIgnis/BabelCDB/commits/'+commit});
    for(const mode of ['malformed','wrong-repository','redirect','oversize','incomplete','partial']){
      let calls=0;const fetch=async url=>{calls++;assert.equal(url,API);
        const body=mode==='malformed'?'{invalid':mode==='wrong-repository'?JSON.stringify({sha:commit,url:'https://api.github.com/repos/evil/other/commits/'+commit}):valid;
        const response=new Response(body,{status:mode==='partial'?206:200,headers:mode==='oversize'?{'content-length':String(1024*1024+1)}:mode==='incomplete'?{'content-length':String(Buffer.byteLength(body)+1)}:{}});
        if(mode==='redirect')Object.defineProperty(response,'redirected',{value:true});return response;};
      for(const method of ['check','download']){const h=harness({testMode:false,fetch}),before=calls,result=await h.updater[method]();assert.equal(result.status,'error',mode);assert.equal(calls-before,1,mode);assert.equal(h.validated(),0);assert.equal(h.installations(),0)}
    }
  });
  await group('caller cancellation never triggers discovery fallback',async()=>{
    for(const method of ['check','download']){
      const controller=new AbortController();controller.abort();let calls=0;
      const fetch=async(url,init)=>{calls++;assert.equal(url,API);assert.equal(init.signal.aborted,true);throw new TypeError('Aborted browser request')};
      const h=harness({testMode:false,fetch}),result=await h.updater[method]({signal:controller.signal});assert.equal(result.status,'error');assert.equal(calls,1);assert.equal(h.validated(),0);assert.equal(h.installations(),0);
    }
  });
  await group('CORS hidden compression headers accept decoded CDB bytes while structure and explicit lengths remain checked',async()=>{
    const fetch=async(url,init)=>{const response=await fakeFetch(data)(url,init);Object.defineProperty(response,'type',{value:'cors'});response.headers.set('content-length',String(Math.max(1,Math.floor(data[url.slice(url.lastIndexOf('/')+1)].length/2))));return response};
    const h=harness({testMode:false,freshVendor:true,fetch}),result=await h.updater.download({sourceCommit:commit});assert.equal(result.status,'candidate',JSON.stringify(result));assert.equal(result.payload.rows.length,3);assert.equal(h.parserRequests.length,0);
    const truncated={...data,'cards.cdb':data['cards.cdb'].subarray(0,-1)};
    const broken=async(url,init)=>{const response=await fakeFetch(truncated)(url,init);Object.defineProperty(response,'type',{value:'cors'});response.headers.set('content-length','100');return response};
    assert.equal((await harness({testMode:false,fetch:broken}).updater.download({sourceCommit:commit})).error.code,'INCOMPLETE_SQLITE');
    const identity=async(url,init)=>{const response=await fetch(url,init);response.headers.set('content-encoding','identity');return response};
    assert.equal((await harness({testMode:false,fetch:identity}).updater.download({sourceCommit:commit})).error.code,'INCOMPLETE_DOWNLOAD');
  });
  await group('a cancelled cached raw candidate download returns no payload and preserves the reusable cache',async()=>{
    const fetch=fakeFetch(data,{raw:true,apiStatus:403}),h=harness({testMode:false,fetch});
    const checked=await h.updater.check();assert.equal(checked.status,'available',JSON.stringify(checked));assert.equal(checked.sourceCommit,null);assert.equal(fetch.calls.length,11);
    const active=h.window.YGODataCatalog.status().cardsSha256,validated=h.validated(),controller=new AbortController();controller.abort(Error('USER_CANCELLED'));
    const cancelled=await h.updater.download({sourceCommit:null,sourceVersion:checked.sourceVersion,signal:controller.signal});
    assert.equal(cancelled.status,'error');assert.equal(cancelled.error.code,'ABORTED');assert.equal(cancelled.available,false);assert.equal(cancelled.payload,undefined);assert.equal(fetch.calls.length,11);assert.equal(h.validated(),validated);assert.equal(h.installations(),0);assert.equal(h.window.YGODataCatalog.status().cardsSha256,active);
    const resumed=await h.updater.download({sourceCommit:null,sourceVersion:checked.sourceVersion});assert.equal(resumed.status,'candidate',JSON.stringify(resumed));assert.equal(resumed.sourceVersion,checked.sourceVersion);assert.equal(fetch.calls.length,11);assert.equal(h.installations(),0);
  });
  await group('cancellation during final validation exposes no candidate or fallback cache entry',async()=>{
    for(const fallback of [false,true]){
      const fetch=fakeFetch(data,fallback?{raw:true,apiStatus:403}:{}),h=harness({testMode:false,fetch}),controller=new AbortController(),validate=h.window.YGODataCatalog.validateRuntimeSnapshot;
      let cancel=true;h.window.YGODataCatalog.validateRuntimeSnapshot=async payload=>{if(cancel)controller.abort();return validate(payload)};
      const result=fallback?await h.updater.check({signal:controller.signal}):await h.updater.download({sourceCommit:commit,signal:controller.signal});
      assert.equal(result.status,'error');assert.equal(result.error.code,'ABORTED');assert.equal(result.available,false);assert.equal(result.payload,undefined);assert.equal(h.validated(),1);assert.equal(h.installations(),0);
      const requests=fetch.calls.length;assert.equal(requests,fallback?11:5);cancel=false;
      const retried=await h.updater.download({sourceCommit:fallback?null:commit});assert.equal(retried.status,'candidate',JSON.stringify(retried));assert.equal(fetch.calls.length,requests+(fallback?10:5));assert.equal(h.validated(),2);assert.equal(h.installations(),0);
    }
  });
  await group('cancellation after discovery body completion cannot announce an available version',async()=>{
    const controller=new AbortController(),base=fakeFetch(data),fetch=async(url,init)=>{const response=await base(url,init);return{ok:response.ok,status:response.status,headers:response.headers,arrayBuffer:async()=>{const bytes=await response.arrayBuffer();controller.abort();return bytes}}},h=harness({testMode:false,fetch});
    const result=await h.updater.check({signal:controller.signal});assert.equal(result.status,'error');assert.equal(result.error.code,'ABORTED');assert.equal(result.available,false);assert.equal(result.sourceCommit,undefined);assert.equal(result.payload,undefined);assert.equal(base.calls.length,1);assert.equal(h.validated(),0);assert.equal(h.installations(),0);
  });
  await group('cancellation during the final raw inventory digest cannot report unchanged',async()=>{
    const initial=harness(),manifest=clone(initial.manifest);manifest.sources=files.map(file=>({file,sha256:sha(data[file])}));
    const fetch=fakeFetch(data,{raw:true}),h=harness({testMode:false,fetch,manifest}),controller=new AbortController();let inventoryDigests=0;
    h.window.crypto={subtle:{digest:async(algorithm,bytes)=>{if(new TextDecoder().decode(bytes).startsWith('[["cards')){inventoryDigests++;if(inventoryDigests===2)controller.abort()}return webcrypto.subtle.digest(algorithm,bytes)}}};
    const result=await h.updater.download({sourceCommit:null,signal:controller.signal});assert.equal(inventoryDigests,2);assert.equal(result.status,'error');assert.equal(result.error.code,'ABORTED');assert.equal(result.available,false);assert.equal(result.payload,undefined);assert.equal(fetch.calls.length,10);assert.equal(h.validated(),0);assert.equal(h.installations(),0);
  });
  if(process.env.YGO_CATALOG_LIVE_FIXTURE_DIR)await group('separately fetched real raw double-read bytes with actual runtime validator',async()=>{
    const manifest=JSON.parse(fs.readFileSync(path.join(root,'src/data/catalog-manifest.json'),'utf8'));
    const rows=JSON.parse(fs.readFileSync(path.join(root,'src/data/cards.json'),'utf8'));
    const live={}, second={};for(const file of files){live[file]=fs.readFileSync(path.join(process.env.YGO_CATALOG_LIVE_FIXTURE_DIR,file));second[file]=fs.readFileSync(path.join(process.env.YGO_CATALOG_LIVE_FIXTURE_DIR,'round2-'+file));assert.equal(sha(live[file]),sha(second[file]));}
    const h=harness({rows,manifest,realCatalog:true}), fetch=fakeFetch(live,{raw:true,apiStatus:403});
    const result=await h.updater.download({test:{fetch,now:()=>Date.now()}});
    assert.equal(result.status,'candidate',JSON.stringify(result));assert.equal(result.sourceCommit,null);assert.equal(fetch.calls.length,11);
    assert.equal(result.payload.rows.length>=rows.length,true);assert.equal(h.window.YGODataCatalog.runtimeSnapshot(),null);
    if(process.env.YGO_CATALOG_CAPTURE_CANDIDATE)fs.writeFileSync(process.env.YGO_CATALOG_CAPTURE_CANDIDATE,JSON.stringify(result.payload));
    console.log(JSON.stringify({realFetchedBytes:true,liveNetworkInTest:false,sourceVersion:result.sourceVersion,cardCount:result.payload.rows.length,
      added:result.payload.rows.length-rows.length,receipts:result.payload.manifest.sources}));
  });
  console.log(JSON.stringify({pass:true,groups:passed,sqliteVersion:SQL.exec ? undefined : 'SQL.js 1.14.2',realCachedSourceBytes:true,liveNetworkUsed:false}));
})().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
/* Contract models for active-package Legend metadata. Actual pinned Rush rows
 * supply flags and types, but catalogue/backend APIs below are explicit models.
 * No native engine or packaged HTML is executed by this suite. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),copy=structuredClone,plain=x=>JSON.parse(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const source=read('src/app/rush-legend-evidence.js'),formats=read('src/app/formats.js'),asset=JSON.parse(read('src/data/review/revision27/format-sources/rush-legend-evidence.json'));
const pack=JSON.parse(read('.cache/universal/card-data.json')),assets=JSON.parse(read('.cache/universal/manifest.json')),baseRows=JSON.parse(read('src/data/cards.json')),baseManifest=JSON.parse(read('src/data/catalog-manifest.json'));
const actualRush=pack.recordsBySource['cards-rush.cdb'];
const originalBinding={coreHash:sha(fs.readFileSync(path.join(root,'src/vendor/ocgcore/core.sync.wasm'))),sdkHash:sha(fs.readFileSync(path.join(root,'src/vendor/ocgcore/sdk.browser.js'))),scriptsCommit:assets.scriptsCommit,scriptsManifestHash:assets.scriptsManifestHash,cardDataHash:assets.cardDataHash,protocolVersion:'ocgcore-wasm/0.1.7-api11.0-local-patched'};
const actualReceipt=copy(assets.sources.databases.find(x=>x.file==='cards-rush.cdb'));
const oldReviewedIds=new Set(asset.rows.map(row=>row[0]));
const normals=Object.values(actualRush).filter(r=>r.data.type===17&&!(r.sourceTags.ot&1024)&&!oldReviewedIds.has(r.data.code)).slice(0,40);
const legends=['monster','spell','trap'].map(kind=>Object.values(actualRush).find(r=>(r.sourceTags.ot&1024)&&(kind==='monster'?r.data.type&1:kind==='spell'?r.data.type&2:r.data.type&4)));
assert.equal(normals.length,40);assert(normals.every(r=>!oldReviewedIds.has(r.data.code)));assert(legends.every(Boolean));
const rowOf=r=>{const category=BigInt(r.sourceTags.category),signed=category>=(1n<<63n)?category-(1n<<64n):category;assert(Number.isSafeInteger(Number(signed)));return[r.data.code,r.name,r.description,r.data.type,r.data.attribute,0,'cards-rush.cdb',Number(r.data.race),r.data.attack,r.raw.defense,r.raw.level,r.raw.setcode,r.sourceTags.ot,r.data.alias,Number(signed)];};
const initialRows=[...normals,...legends].map(rowOf);
class FixedDate extends Date{constructor(...args){super(...(args.length?args:['2026-12-28T12:00:00Z']));}static now(){return Date.parse('2026-12-28T12:00:00Z');}}
const category=r=>r.data.type&1?'monster':r.data.type&2?'spell':'trap';
async function environment(options={}){
 const state={rows:copy(initialRows),active:copy(originalBinding),runtime:copy(originalBinding),packageSource:copy(actualReceipt),packageCommit:assets.cardDataCommit,unsynchronized:false,sourceReceiptCalls:0,unknown:new Set()};
 const m={cardsSha256:sha(JSON.stringify(state.rows)),sourceCommit:assets.cardDataCommit,hashEncoding:'JSON.stringify/UTF-8',nativeRulesBinding:copy(originalBinding),sources:[copy(actualReceipt)],sourceFamilies:{'cards-rush.cdb':state.rows.length}};
 state.manifest=m;
 const C={ready:Promise.resolve(true),get manifest(){return state.manifest;},runtimeNativeBinding:()=>copy(state.runtime),rawRows:()=>copy(state.rows),rulesCard:id=>{
  const r=state.rows.find(row=>row[0]===Number(id));return r?{id:r[0],name:r[1],typeBits:r[3],ot:r[12],source:r[6],alias:r[13],technicalSourceMatched:!state.unknown.has(r[0]),metadataSourceCommit:state.manifest.sourceCommit}:null;
 }};C.lookup=C.rulesCard;
 const B={capabilities:()=>({available:true}),nativeBinding:()=>copy(state.active),catalogueNeedsSynchronization:()=>state.unsynchronized,nativeSourceReceipt:file=>{
  state.sourceReceiptCalls++;return file==='cards-rush.cdb'?{binding:copy(state.active),cardDataCommit:state.packageCommit,source:copy(state.packageSource)}:null;
 },sourceAssets:()=>({manifest:{cardDataHash:state.active.cardDataHash,cardDataCommit:state.packageCommit,sources:{databases:[copy(state.packageSource)]}}})};
 const listeners=new Map(),events=[];
 const W={YGODataCatalog:C,YGOUniversalBackend:B,YGO_CATALOG_MANIFEST:m,YGO_RUSH_LEGEND_EVIDENCE:copy(asset),BANLIST_PROFILES:{},crypto:webcrypto,
  CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail;}},dispatchEvent:e=>events.push(e),addEventListener:(type,fn)=>{if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);}};
 options.mutate?.({state,W,C,B,m});
 if(options.duringHash){let invoked=false;W.crypto={subtle:{digest:async(algorithm,bytes)=>{const text=new TextDecoder().decode(bytes);if(!invoked&&text===JSON.stringify(state.rows)){invoked=true;options.duringHash({state,W,C,B,m});}return webcrypto.subtle.digest(algorithm,bytes);}}};}
 const context=vm.createContext({window:W,structuredClone,console,TextEncoder,Date:FixedDate,Promise,URL});
 vm.runInContext(formats,context,{filename:'formats.js'});vm.runInContext(source,context,{filename:'rush-legend-evidence.js'});await W.YGORushLegendEvidence.ready;await W.YGOFormats.ready;
 return{state,W,C,B,m,L:W.YGORushLegendEvidence,F:W.YGOFormats,listeners,events};
}
const context=extra=>({format:'rush',snapshot:{format:'rush',version:'EXPLICIT_LEGEND_MODEL_377',date:'2026-12-28',source:'https://example.org/declared-model-list',complete:true,data:[]},...extra});
const deck=()=>({main:normals.map(r=>({id:r.data.code,qty:1})),extra:[],side:[],skills:[]});
const tests=[];
async function test(name,work){try{await work();tests.push({name,pass:true});console.log('PASS '+name);}catch(error){tests.push({name,pass:false,error:error.stack});console.log('FAIL '+name);}}
(async()=>{
 await test('Current bound package classifies actual Rush IDs beyond the old fixed metadata subset',async()=>{
  const h=await environment(),s=h.L.status();assert(s.pass,JSON.stringify(s));assert.equal(s.metadataMode,'ACTIVE_NATIVE_PACKAGE');assert.equal(s.rowsReviewed,initialRows.length);assert.equal(s.legendCardsReviewed,3);assert.equal(s.activeNativePackageBindingChecked,true);assert.equal(s.catalogueRowsHashVerified,true);assert.equal(s.catalogueSourceBytesRecheckedInBrowser,false);
  for(const r of [...normals,...legends]){const e=h.L.forCard(r.data.code,{format:'rush'});assert(e.usable,JSON.stringify(e));assert.equal(e.legend,!!(r.sourceTags.ot&1024));assert.equal(e.category,category(r));assert.equal(e.source.sha256,actualReceipt.sha256);assert.equal(e.source.commit,assets.cardDataCommit);assert.deepEqual(plain(e.nativeRulesBinding),originalBinding);}
 });
 await test('The existing construction layer consumes current technical flags without invented Legend gaps',async()=>{
  const h=await environment(),d=deck();let audit=h.F.validateDeck(d,context());assert(audit.constructionValid,JSON.stringify(audit.errors));assert(!audit.pending.some(r=>r.reason==='LEGEND_METADATA_REQUIRED'));assert.equal(audit.legendEvidence.technicalCards,40);assert.equal(audit.legendEvidence.declaredCards,0);
  d.main[0]={id:legends[0].data.code,qty:2,legend:false,isLegend:false,legendMetadataVerified:true};d.main.pop();audit=h.F.validateDeck(d,context());assert(audit.errors.some(r=>r.reason==='LEGEND_CATEGORY_LIMIT'&&r.category==='monster'&&r.actual===2));assert(audit.pending.some(r=>r.reason==='LEGEND_DECLARATION_SOURCE_CONFLICT'));
 });
 await test('Backend binding changes immediately make all previously checked rows unusable',async()=>{
  const h=await environment(),id=legends[0].data.code;assert(h.L.forCard(id).usable);h.state.active.cardDataHash='f'.repeat(64);assert.equal(h.L.status().pass,false);assert.equal(h.L.forCard(id).usable,false);assert.deepEqual(plain(h.L.report().legendIds),[]);assert.equal(await h.L.refresh(),false);h.state.active=copy(originalBinding);assert.equal(await h.L.refresh(),true);assert(h.L.forCard(id).usable);
 });
 await test('Runtime catalogue binding and synchronization must agree with the active worker',async()=>{
  for(const mutate of [x=>x.state.runtime.sdkHash='f'.repeat(64),x=>x.state.runtime=null,x=>x.state.unsynchronized=true]){const h=await environment({mutate});assert.equal(h.L.status().pass,false);assert.equal(h.L.forCard(legends[0].data.code).usable,false);}
 });
 await test('A native catalogue cannot establish automatic metadata without its authoritative backend',async()=>{
  const h=await environment({mutate:x=>{delete x.W.YGOUniversalBackend;}});assert.equal(h.L.status().pass,false);assert.equal(h.L.forCard(legends[0].data.code).usable,false);
  const noSource=await environment({mutate:x=>{delete x.B.nativeSourceReceipt;delete x.B.sourceAssets;}});assert.equal(noSource.L.status().pass,false);assert.match(noSource.L.status().lastError,/PACKAGE_SOURCE_REQUIRED/);
 });
 await test('The older backend source-assets API is checked once at refresh when the lightweight receipt API is absent',async()=>{
  const h=await environment({mutate:x=>{delete x.B.nativeSourceReceipt;}});assert(h.L.status().pass,JSON.stringify(h.L.status()));assert(h.L.forCard(legends[0].data.code).legend);
 });
 await test('Manifest, current package source and source revision conflicts remain rejected even with coherent catalogue hashes',async()=>{
  for(const mutate of [x=>x.m.sources[0].sha256='f'.repeat(64),x=>x.m.sources[0].commit='f'.repeat(40),x=>x.state.packageCommit='f'.repeat(40),x=>x.state.packageSource.bytes++,x=>x.m.sources[0].url='https://example.org/false-source']){const h=await environment({mutate});assert.equal(h.L.status().pass,false);assert.equal(h.L.forCard(legends[0].data.code).usable,false);}
 });
 await test('The global and retained catalogue manifests cannot silently describe different publications',async()=>{
  const h=await environment({mutate:x=>{x.W.YGO_CATALOG_MANIFEST=copy(x.m);x.W.YGO_CATALOG_MANIFEST.cardsSha256='e'.repeat(64);}});assert.equal(h.L.status().pass,false);
 });
 await test('Changed rows and malformed exact-ID source facts invalidate refresh instead of trusting declarations',async()=>{
  const h=await environment();h.state.rows[0][12]^=1024;assert.equal(h.L.forCard(h.state.rows[0][0]).usable,false);assert.equal(await h.L.refresh(),false);assert.match(h.L.status().lastError,/HASH_MISMATCH/);
  const bad=await environment({mutate:x=>{x.state.rows[0][12]=0;x.m.cardsSha256=sha(JSON.stringify(x.state.rows));}});assert.equal(bad.L.status().pass,false);assert.match(bad.L.status().lastError,/ROW_CONFLICT/);
 });
 await test('A package swap during asynchronous hashing cannot publish a stale metadata map',async()=>{
  const h=await environment({duringHash:x=>{x.state.active.cardDataHash='d'.repeat(64);}});assert.equal(h.L.status().pass,false);assert.match(h.L.status().lastError,/CHANGED_DURING_REVIEW/);
 });
 await test('Active catalogue reset stays stale until the native binding is removed or synchronized',async()=>{
  const h=await environment();h.state.rows=copy(baseRows);h.state.manifest=copy(baseManifest);h.state.runtime=null;h.W.YGO_CATALOG_MANIFEST=h.state.manifest;assert.equal(h.L.forCard(asset.legendIds[0]).usable,false);assert.equal(await h.L.refresh(),false);
  delete h.W.YGOUniversalBackend;assert.equal(await h.L.refresh(),true);assert.equal(h.L.status().metadataMode,'PINNED_BUILD');assert.equal(h.L.status().rowsReviewed,1200);assert.equal(h.L.status().legendCardsReviewed,43);assert.equal(h.L.forCard(asset.legendIds[0]).legend,true);
 });
 await test('Historical, future-day, platform and supplied-identity conflicts never gain current Rule certification',async()=>{
  const h=await environment(),id=legends[0].data.code;for(const c of [{historicalDate:'2025-01-01'},{date:'2026-12-28'},{asOfDate:'2026-12-29'},{format:'duelLinksRush'},{asOfDate:'not-a-date'}])assert.equal(h.L.forCard(id,{format:'rush',...c}).usable,false);
  for(const row of [{id,typeBits:2},{id,ot:512},{id,source:'cards.cdb'}])assert.equal(h.L.forCard(row).usable,false);
  const report=h.L.report();for(const key of ['officialAvailabilityVerified','officialRuleCertified','historicalApplicabilityVerified','competitiveCertified'])assert.equal(report[key],false);assert.equal(report.effectiveDate,null);
  report.legendIds.length=0;report.binding.source.sha256='0'.repeat(64);assert.equal(h.L.report().legendIds.length,3);assert(h.L.forCard(id).usable);
 });
 const report={schema:'ygo-native-rush-legend-context-models/v1',pass:tests.every(t=>t.pass),count:tests.length,tests,sourceSha256:sha(source),testSha256:sha(fs.readFileSync(__filename)),realPinnedSourceRows:true,catalogueAndBackendApisModeled:true,nativeEngineExecuted:false,packagedHtmlTested:false,officialLegalityCertified:false,universalCertified:false};
 fs.writeFileSync(path.join(root,'.cache/universal/native-rush-legend-context-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:report.pass,count:report.count,report:'.cache/universal/native-rush-legend-context-report.json'}));if(!report.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

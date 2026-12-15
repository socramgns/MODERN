'use strict';
// Synthetic lifecycle regressions; these fixtures assert identity stability,
// not official availability, passcodes or restrictions.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),code=fs.readFileSync(path.join(root,'src/app/formats.js'),'utf8');
const rows=[[11,'First'],[22,'Second'],[31,'Duplicate'],[32,'Duplicate']];
const profile=(data,extra={})=>({date:'19/10/2026',source:'https://example.org/embedded',data,complete:true,...extra});
function fixture(hydrated=false,delayed=false){
 const data=[{name:hydrated?'Display-only title':'First',officialName:'First',id:hydrated?999:null,max:0,status:'Forbidden'},
  {name:'Second',officialName:'Second',id:hydrated?22:null,max:1,status:'Limited'},
  {name:'Duplicate',officialName:'Duplicate',id:hydrated?31:null,max:2,status:'Semi-Limited'}];
 const tcg=profile(data,{officialNameSnapshotComplete11263:true});
 const traditional=profile(data.map(row=>({...row,max:Math.max(1,row.max),status:row.max===0?'Limited':row.status})));
 const ocg=profile(data.map(({officialName,...row})=>({...row,name:officialName})),{date:'01/10/2026',alpha1047Embedded:true});
 let complete=!delayed,resolve;
 const ready=delayed?new Promise(r=>resolve=r):Promise.resolve();
 const base={rows:structuredClone(rows),manifest:{cardCount:rows.length,canonicalNames:{}},schema:'ygo-embedded-catalogue/v1'};
 const W={BANLIST_PROFILES:{tcg,tcgTraditional:traditional,ocg},YGODataCatalog:{ready,baseSnapshot:()=>complete?structuredClone(base):{rows:[],manifest:base.manifest}}};
 const ctx=vm.createContext({window:W,structuredClone,console,URL,Promise});vm.runInContext(code,ctx);
 return{W,F:W.YGOFormats,base,release:()=>{complete=true;resolve?.();}};
}
const tests=[];
async function test(name,fn){try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}}
(async()=>{
 await test('embedded identities do not depend on legacy IDs or display names',async()=>{
  const a=fixture(false),b=fixture(true);await Promise.all([a.F.ready,b.F.ready]);
  for(const key of ['tcg','tcgTraditional','ocg'])assert.equal(a.F.getSnapshot(key).identity,b.F.getSnapshot(key).identity);
 });
 await test('early reads defer embedded seeding until the immutable base exists',async()=>{
  const a=fixture(false,true);assert.equal(a.F.getSnapshot('tcg'),null);assert.equal(a.F.getSnapshot('ocg'),null);
  assert.equal(a.F.contextEvidence({format:'tcg'}).restrictionSnapshot.complete,false);
  a.release();await a.F.ready;assert.equal(a.F.getSnapshot('tcg').complete,true);
  assert.deepEqual(Array.from(a.F.getSnapshot('tcg').data,row=>row.id),[11,22,null]);
 });
 await test('an early unmarked legacy profile cannot become the permanent embedded seed',async()=>{
  let release;const engine=new Promise(resolve=>release=resolve),base={rows:structuredClone(rows),manifest:{cardCount:rows.length}};
  const W={__YGO_ENGINE_READY:engine,BANLIST_PROFILES:{tcg:profile([{id:999,name:'Old pre-bootstrap cache',max:1}])},YGODataCatalog:{ready:Promise.resolve(),baseSnapshot:()=>base}};
  vm.runInContext(code,vm.createContext({window:W,structuredClone,console,URL,Promise}));
  assert.equal(W.YGOFormats.getSnapshot('tcg'),null);
  W.BANLIST_PROFILES.tcg=profile([{id:null,name:'First',officialName:'First',max:0}],{officialNameSnapshotComplete11263:true});
  release();await W.YGOFormats.ready;
  assert.equal(W.YGOFormats.getSnapshot('tcg').data[0].id,11);
 });
 await test('ambiguous technical names retain null rather than an arbitrary hydrated ID',async()=>{
  const a=fixture(true);await a.F.ready;
  for(const key of ['tcg','tcgTraditional','ocg'])assert.equal(a.F.getSnapshot(key).data.find(row=>row.name==='Duplicate').id,null);
 });
 await test('Traditional binds to the canonical embedded parent identity',async()=>{
  const a=fixture(true);await a.F.ready;const parent=a.F.getSnapshot('tcg'),child=a.F.getSnapshot('tcgTraditional');
  assert.equal(child.derivation.identity,parent.identity);assert.equal(child.data[0].max,1);
  assert.equal(a.F.validateTraditionalDerivation(child,parent).pass,true);
 });
 await test('later legacy rebuilds cannot change seeded identities or immutable catalogue rows',async()=>{
  const a=fixture(true);await a.F.ready;const before=a.F.getSnapshot('tcg').identity,base=JSON.stringify(a.base);
  a.W.BANLIST_PROFILES.tcg.data=[{name:'Other',id:999,max:3}];
  assert.equal(a.F.getSnapshot('tcg').identity,before);assert.equal(JSON.stringify(a.base),base);
 });
 await test('an explicitly installed snapshot retains its declared IDs',async()=>{
  const a=fixture(true);await a.F.ready;
  const result=await a.F.installSnapshot('tcg',profile([{name:'First',id:777,max:1}],{version:'declared-v2'}),{persist:false});
  assert.equal(result.pass,true);assert.equal(a.F.getSnapshot('tcg').data[0].id,777);
  assert.equal(a.F.getSnapshot('tcgTraditional').derivation.identity,a.F.getSnapshot('tcg').identity);
 });
 await test('an independent Traditional declaration survives subsequent parent replacement',async()=>{
  const a=fixture(true);await a.F.ready;
  assert.equal(a.F.recordSnapshot('tcgTraditional',profile([{id:888,name:'Declared',max:2}],{version:'independent'})).pass,true);
  const before=a.F.getSnapshot('tcgTraditional').identity;
  assert.equal(a.F.recordSnapshot('tcg',profile([{id:777,name:'First',max:1}],{version:'new-parent'})).pass,true);
  assert.equal(a.F.getSnapshot('tcgTraditional').identity,before);
 });
 await test('unrecognized and synthetic profiles are not silently rebound',async()=>{
  const a=fixture();a.W.BANLIST_PROFILES.master=profile([{id:999,name:'First',max:2}]);await a.F.ready;
  assert.equal(a.F.getSnapshot('master').data[0].id,999);
 });
 const report={schema:'ygo-embedded-snapshot-r36/v1',pass:tests.every(x=>x.pass),tests};
 console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
})();

/* Synthetic declared restriction snapshots exercise the actual normalizer and
 * its public consumers. These fixtures do not certify official rules or lists. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ROOT=path.resolve(__dirname,'..'),NOW=Date.parse('2026-12-03T12:00:00Z'),tests=[];
class TestDate extends Date{constructor(value){super(value===undefined?NOW:value)}static now(){return NOW}}
const plain=value=>JSON.parse(JSON.stringify(value));
const fixture=(change={})=>({format:'tcg',version:'SYNTHETIC_R28',effectiveDate:'2026-10-19',source:'https://example.org/synthetic-r28',complete:true,data:[{id:1,max:0}],...change});
const deck=()=>({main:Array.from({length:40},(_,i)=>({id:i+1,qty:1,name:'Card '+(i+1),typeBits:17,ot:3,source:'cards.cdb'})),extra:[],side:[]});
function store(){
 const channels=new Map(),empty=()=>({current:null,previous:null,meta:{},revision:0,issues:[]});
 return{ready:Promise.resolve({available:true,durable:true}),fail:false,commits:0,channels,
  async load(key){return structuredClone(channels.get(key)||empty());},
  async commit(key,payload,meta,options={}){if(this.fail)throw Error('SYNTHETIC_QUOTA_ERROR');const old=await this.load(key);if(options.expectedRevision!==undefined&&options.expectedRevision!==old.revision)throw Error('UPDATE_STORAGE_STALE_CONTEXT');channels.set(key,{current:structuredClone(payload),previous:old.current||options.initialPrevious||old.previous||null,meta:{...old.meta,...structuredClone(meta)},revision:old.revision+1,issues:[]});this.commits++;return{pass:true,durable:true};},
  async commitBatch(entries,options={}){if(this.fail)throw Error('SYNTHETIC_TRANSACTION_ERROR');const prepared=entries.map(entry=>{const old=structuredClone(channels.get(entry.channel)||empty());if(options.expectedRevisions&&options.expectedRevisions[entry.channel]!==old.revision)throw Error('UPDATE_STORAGE_STALE_CONTEXT');return{channel:entry.channel,current:structuredClone(entry.payload),previous:entry.preservePrevious?old.previous||entry.initialPrevious||null:old.current||entry.initialPrevious||old.previous||null,meta:{...old.meta,...structuredClone(entry.metadata||{})},revision:old.revision+1,issues:[]};});for(const row of prepared){const{channel,...saved}=row;channels.set(channel,saved);}this.commits++;return{pass:true,durable:true,channels:structuredClone(prepared)};},
  async setMeta(key,meta,options={}){if(this.fail)throw Error('SYNTHETIC_METADATA_ERROR');const old=await this.load(key);if(options.expectedRevision!==undefined&&options.expectedRevision!==old.revision)throw Error('UPDATE_STORAGE_STALE_CONTEXT');channels.set(key,{...old,meta:{...old.meta,...structuredClone(meta)},revision:old.revision+1});return{pass:true,durable:true};},
  async rollback(key,options={}){if(this.fail)throw Error('SYNTHETIC_TRANSACTION_ERROR');const old=await this.load(key);if(options.expectedRevision!==undefined&&options.expectedRevision!==old.revision)throw Error('UPDATE_STORAGE_STALE_CONTEXT');if(!old.previous)throw Error('NO_PREVIOUS');channels.set(key,{...old,current:old.previous,previous:old.current,revision:old.revision+1});return{pass:true,durable:true};}
 };
}
async function environment(options={}){
 const W={BANLIST_PROFILES:{},...options},sandbox=vm.createContext({window:W,structuredClone,console,Date:TestDate,Promise});
 vm.runInContext(fs.readFileSync(path.join(ROOT,'src/app/formats.js'),'utf8'),sandbox,{filename:'formats.js'});
 await W.YGOFormats.ready;return{W,F:W.YGOFormats,sandbox};
}
function invalidAgain(F,input,format='tcg'){
 const normalized=F.normalizeSnapshot(input,format);assert.equal(normalized.complete,false);
 assert.equal(F.normalizeSnapshot(plain(normalized),format).complete,false,'Normalizing an invalid result must not make it valid');return normalized;
}
async function test(name,fn){try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}}
(async()=>{
 const {F}=await environment();
 await test('Valid day snapshots remain stable across JSON normalization and retain exact dates',()=>{
  const normalized=F.normalizeSnapshot(fixture(),'tcg');assert.equal(normalized.complete,true);assert.equal(normalized.effectiveDate,'2026-10-19');assert.equal(normalized.datePrecision,'DAY');
  assert.deepEqual(plain(F.normalizeSnapshot(plain(normalized),'tcg')),plain(normalized));assert.equal(F.snapshotIdentity(fixture(),'tcg'),F.snapshotIdentity(normalized,'tcg'));
 });
 await test('Equivalent effectiveDate, officialEffective and legacy DD/MM/YYYY aliases agree',()=>{
  const input=fixture({officialEffective:'19/10/2026',date:'2026-10-19'}),normalized=F.normalizeSnapshot(input,'tcg');assert.equal(normalized.complete,true);assert.equal(normalized.effectiveDate,'2026-10-19');assert.deepEqual(plain(normalized.issues),[]);
 });
 await test('Empty or null date aliases do not invalidate an otherwise dated legacy list',()=>{
  for(const empty of [null,'','   ',undefined]){
   const normalized=F.normalizeSnapshot(fixture({effectiveDate:empty,officialEffective:empty,date:'19/10/2026'}),'tcg');assert.equal(normalized.complete,true);assert.equal(normalized.effectiveDate,'2026-10-19');
   assert.equal(F.normalizeSnapshot(fixture({officialEffective:empty,date:empty}),'tcg').complete,true);
  }
 });
 await test('Month-only provider snapshots retain null day precision through JSON round trips',()=>{
  for(const format of ['tcg','ocg','goat']){
   const input=fixture({format,effectiveDate:null,effectiveMonth:'2026-10',datePrecision:'MONTH',officialEffective:null,date:null}),normalized=F.normalizeSnapshot(input,format);
   assert.equal(normalized.complete,true);assert.equal(normalized.effectiveDate,null);assert.equal(normalized.effectiveMonth,'2026-10');assert.equal(normalized.datePrecision,'MONTH');
   assert.deepEqual(plain(F.normalizeSnapshot(plain(normalized),format)),plain(normalized));
  }
 });
 await test('A supplied month never invents its effective day or resolves uncertainty within that month',()=>{
  const snapshot=fixture({effectiveDate:null,effectiveMonth:'2026-10'});
  const current=F.contextEvidence({format:'tcg',snapshot,asOfDate:'2026-10-20'});assert(current.issues.includes('SNAPSHOT_MONTH_EFFECTIVE_DAY_UNVERIFIED'));assert.equal(current.restrictionSnapshot.effectiveDate,null);
  const later=F.contextEvidence({format:'tcg',snapshot,asOfDate:'2026-11-01'});assert(!later.issues.includes('SNAPSHOT_MONTH_EFFECTIVE_DAY_UNVERIFIED'));
  const withLegacyAlias=F.normalizeSnapshot({...snapshot,date:'2026-10-19'},'tcg');assert.equal(withLegacyAlias.complete,true);assert.equal(withLegacyAlias.effectiveDate,null);assert.equal(withLegacyAlias.datePrecision,'MONTH');
 });
 await test('Boolean noGeneralList is usable only in event-context Speed Duel without inventing a date',()=>{
  const input={format:'speedDuel',data:[],noGeneralList:true,source:'https://example.org/synthetic-event'},normalized=F.normalizeSnapshot(input,'speedDuel');assert.equal(normalized.complete,true);assert.equal(normalized.noGeneralList,true);assert.equal(normalized.version,'NO_GENERAL_LIST');assert.equal(normalized.effectiveDate,null);assert.equal(normalized.effectiveMonth,null);
  assert.deepEqual(plain(F.normalizeSnapshot(plain(normalized),'speedDuel')),plain(normalized));
 });
 await test('Only the exact retained Speed Duel event sentinel pair is accepted without inventing dates',()=>{
  const legacy={format:'speedDuel',source:'https://example.org/synthetic-event',data:[],complete:true,noGeneralList:true,date:'NO_GENERAL_FNL',officialEffective:'EVENT_SPECIFIC_ONLY'};
  const normalized=F.normalizeSnapshot(legacy,'speedDuel');assert.equal(normalized.complete,true);assert.equal(normalized.noGeneralList,true);assert.equal(normalized.effectiveDate,null);assert.equal(normalized.effectiveMonth,null);assert.equal(normalized.datePrecision,null);
  assert.deepEqual(plain(F.normalizeSnapshot(plain(normalized),'speedDuel')),plain(normalized));
  for(const change of [{date:'NO_GENERAL_FNL_OTHER'},{officialEffective:'EVENT_SPECIFIC_ONLY_OTHER'},{date:null},{officialEffective:null},{noGeneralList:false},{noGeneralList:'true'},{effectiveDate:'NO_GENERAL_FNL'}])invalidAgain(F,{...legacy,...change},'speedDuel');
  for(const format of Object.keys(F.policies).filter(key=>key!=='speedDuel'))invalidAgain(F,{...legacy,format},format);
 });
 await test('No-general-list truthy and null impostors cannot remove date and version requirements',()=>{
  for(const value of ['false','true',0,1,null,undefined,{},[]]){
   const input={format:'tcg',source:'https://example.org/synthetic-r28',data:[{id:1,max:0}],noGeneralList:value};
   const normalized=invalidAgain(F,input);assert(normalized.issues.includes('RESTRICTION_BOOLEAN_REQUIRED:noGeneralList'));assert(normalized.issues.includes('RESTRICTION_DATE_REQUIRED'));assert(normalized.issues.includes('RESTRICTION_VERSION_REQUIRED'));assert.equal(normalized.noGeneralList,false);
  }
 });
 await test('Explicit complete declarations reject all non-boolean values even on dated nonempty lists',()=>{
  for(const value of ['false','true',0,1,null,undefined,{},[]]){const normalized=invalidAgain(F,fixture({complete:value}));assert(normalized.issues.includes('RESTRICTION_BOOLEAN_REQUIRED:complete'));}
  assert.equal(F.normalizeSnapshot(fixture({complete:true}),'tcg').complete,true);assert(invalidAgain(F,fixture({complete:false})).issues.includes('RESTRICTION_DECLARED_INCOMPLETE'));
  const absent=fixture();delete absent.complete;assert.equal(F.normalizeSnapshot(absent,'tcg').complete,true,'Legacy nonempty lists can omit the declaration');
 });
 await test('Explicit false noGeneralList never exempts date/version or completeness',()=>{
  const input={format:'speedDuel',source:'https://example.org/synthetic-event',data:[],noGeneralList:false};
  const normalized=invalidAgain(F,input,'speedDuel');for(const reason of ['RESTRICTION_DATE_REQUIRED','RESTRICTION_VERSION_REQUIRED','EMPTY_LIST_NOT_DECLARED_COMPLETE'])assert(normalized.issues.includes(reason));
  assert.equal(F.normalizeSnapshot(fixture({noGeneralList:false}),'tcg').complete,true);
 });
 await test('Every non-event construction format rejects noGeneralList even with dates and no rows',()=>{
  for(const [format,policy] of Object.entries(F.policies))if(!policy.eventContext){
   for(const data of [[],[{id:1,max:0}]]){const normalized=invalidAgain(F,fixture({format,data,noGeneralList:true}),format);assert(normalized.issues.includes('NO_GENERAL_LIST_UNSUPPORTED_FORMAT'),format);}
  }
 });
 await test('A true Speed Duel no-general-list declaration cannot carry restriction rows or incomplete data',()=>{
  const withRows=invalidAgain(F,fixture({format:'speedDuel',noGeneralList:true}),'speedDuel');assert(withRows.issues.includes('NO_GENERAL_LIST_WITH_RESTRICTION_ROWS'));
  const incomplete=invalidAgain(F,{format:'speedDuel',data:[],noGeneralList:true,complete:false,source:'https://example.org/synthetic-event'},'speedDuel');assert(incomplete.issues.includes('RESTRICTION_DECLARED_INCOMPLETE'));
 });
 await test('Invalid declared day aliases cannot silently downgrade to a supplied valid month',()=>{
  for(const field of ['effectiveDate','officialEffective','date'])for(const value of ['invalid','2026-10-99','2026-02-29',false,0]){
   const input=fixture({effectiveDate:null,effectiveMonth:'2026-10',[field]:value}),normalized=invalidAgain(F,input);assert(normalized.issues.includes('RESTRICTION_DATE_INVALID:'+field),field+':'+value);
  }
 });
 await test('An invalid secondary day rejects a list even when the preferred alias is a valid day',()=>{
  for(const field of ['officialEffective','date']){const normalized=invalidAgain(F,fixture({[field]:'2026-99-99'}));assert(normalized.issues.includes('RESTRICTION_DATE_INVALID:'+field));}
 });
 await test('Contradictory valid date aliases reject every pair and preserve rejection after normalization',()=>{
  const fields=['effectiveDate','officialEffective','date'];for(let first=0;first<fields.length;first++)for(let second=first+1;second<fields.length;second++){
   const input=fixture({effectiveDate:null,[fields[first]]:'2026-10-19',[fields[second]]:'20/10/2026'}),normalized=invalidAgain(F,input);assert(normalized.issues.includes('RESTRICTION_DATE_ALIAS_MISMATCH'));
  }
 });
 await test('A valid day alias incompatible with effectiveMonth is rejected even with explicit null primary day',()=>{
  for(const input of [fixture({effectiveMonth:'2026-11'}),fixture({effectiveDate:null,effectiveMonth:'2026-11',date:'2026-10-19'})])assert(invalidAgain(F,input).issues.includes('RESTRICTION_DATE_MONTH_MISMATCH'));
 });
 const badInputs=[
  {format:'tcg',source:'https://example.org/synthetic-r28',data:[{id:1,max:0}],noGeneralList:'false'},
  fixture({noGeneralList:true,data:[]}),fixture({complete:'false'}),fixture({effectiveDate:'2026-10-99',effectiveMonth:'2026-10'}),fixture({officialEffective:'2026-10-20'})
 ];
 await test('Invalid declarations remain pending and cannot apply provided prohibitions in deck evaluation',()=>{
  for(const snapshot of badInputs){
   const context={format:'tcg',snapshot,asOfDate:'2026-12-03'},result=F.validateDeck(deck(),context),restriction=F.restrictionEvidence({id:1,name:'Card 1'},context);
   assert.equal(result.complete,false);assert(result.pending.length>0);assert(!result.errors.some(row=>row.reason==='BANLIST_MAXIMUM'));assert.equal(restriction.status,'RESTRICTION_UNDETERMINED');assert.equal(restriction.maximum,null);
  }
 });
 await test('recordSnapshot rejects malformed declarations without replacing the previous list',async()=>{
  const {F:engine}=await environment();assert.equal(engine.recordSnapshot('tcg',fixture()).pass,true);const before=plain(engine.getSnapshot('tcg'));
  for(const input of badInputs){const result=engine.recordSnapshot('tcg',input);assert.equal(result.pass,false);assert.equal(result.previousPreserved,true);assert.deepEqual(plain(engine.getSnapshot('tcg')),before);}
 });
 await test('Invalid installation preserves both durable snapshots and live prior context',async()=>{
  const S=store(),{F:engine}=await environment({YGOUpdateStore:S});
  assert.equal((await engine.installSnapshot('tcg',fixture(),{now:NOW})).pass,true);
  assert.equal((await engine.installSnapshot('tcg',fixture({version:'SYNTHETIC_NEXT',data:[{id:2,max:1}]}),{now:NOW})).pass,true);
  const saved=plain(await S.load('formats:tcg')),before=plain(engine.getSnapshot('tcg')),commits=S.commits;
  for(const input of badInputs){const result=await engine.installSnapshot('tcg',input,{now:NOW});assert.equal(result.pass,false);assert.equal(result.previousPreserved,true);assert.deepEqual(plain(await S.load('formats:tcg')),saved);assert.deepEqual(plain(engine.getSnapshot('tcg')),before);assert.equal(S.commits,commits);}
 });
 await test('Explicit loaders replace every old date alias when returning a new effective day',async()=>{
  for(const dayField of ['date','officialEffective','effectiveDate']){
   const profile=fixture({date:'19/10/2026',officialEffective:'2026-10-19',effectiveMonth:'2026-10',datePrecision:'DAY'}),{F:engine}=await environment({BANLIST_PROFILES:{tcg:profile}});
   const result=await engine.refreshSnapshot('tcg',async()=>({[dayField]:'2026-11-01',version:'SYNTHETIC_NEW_DAY',data:[{id:2,max:1}]}),{now:NOW});
   assert.equal(result.pass,true,result.error);const retained=engine.getSnapshot('tcg');assert.equal(retained.effectiveDate,'2026-11-01');assert.equal(retained.effectiveMonth,'2026-11');assert.equal(retained.datePrecision,'DAY');assert.equal(retained.version,'SYNTHETIC_NEW_DAY');assert.equal(profile.officialEffective,'2026-11-01');assert.equal(profile.date,'2026-11-01');
  }
 });
 await test('Explicit month-only loader declarations remove an old day rather than inheriting it',async()=>{
  for(const wrapped of [false,true]){
   const profile=fixture({date:'19/10/2026',officialEffective:'2026-10-19',effectiveMonth:'2026-10',datePrecision:'DAY'}),{F:engine}=await environment({BANLIST_PROFILES:{tcg:profile}});
   const payload={effectiveMonth:'2026-11',datePrecision:'MONTH',version:'SYNTHETIC_MONTH_ONLY',data:[{id:2,max:1}]};
   const result=await engine.refreshSnapshot('tcg',async()=>wrapped?{snapshot:payload}:payload,{now:NOW});assert.equal(result.pass,true,result.error);
   const retained=engine.getSnapshot('tcg');assert.equal(retained.effectiveDate,null);assert.equal(retained.effectiveMonth,'2026-11');assert.equal(retained.datePrecision,'MONTH');assert.equal(profile.officialEffective,null);assert.equal(profile.date,null);
  }
 });
 await test('An explicit contradictory loader payload is rejected while preserving the live and durable list',async()=>{
  const profile=fixture({date:'19/10/2026',officialEffective:'2026-10-19'}),S=store(),{F:engine}=await environment({BANLIST_PROFILES:{tcg:profile},YGOUpdateStore:S});
  assert.equal((await engine.installSnapshot('tcg',fixture({version:'SYNTHETIC_DURABLE'}),{now:NOW})).pass,true);
  const before=plain(engine.getSnapshot('tcg')),raw=plain(profile),saved=plain(await S.load('formats:tcg')),commits=S.commits;
  for(const payload of [{date:'2026-11-01',effectiveDate:'2026-11-02'},{effectiveDate:'2026-11-01',officialEffective:'2026-11-02'},{effectiveMonth:'2026-11',date:'2026-10-19'},{datePrecision:'DAY'}]){
   const result=await engine.refreshSnapshot('tcg',async()=>({...payload,version:'SYNTHETIC_BAD_DATES',data:[{id:2,max:0}]}),{now:NOW,persist:true});assert.equal(result.pass,false);assert.equal(result.previousPreserved,true);assert.deepEqual(plain(engine.getSnapshot('tcg')),before);assert.deepEqual(plain(profile),raw);const after=plain(await S.load('formats:tcg'));assert.deepEqual(after.current,saved.current);assert.deepEqual(after.previous,saved.previous);assert.equal(S.commits,commits);
  }
 });
 await test('An explicit array loader replacing rows retains its prior coherent date context',async()=>{
  const profile=fixture({date:'19/10/2026',officialEffective:'2026-10-19',effectiveMonth:'2026-10',datePrecision:'DAY'}),{F:engine}=await environment({BANLIST_PROFILES:{tcg:profile}});
  const result=await engine.refreshSnapshot('tcg',async()=>[{id:2,max:1}],{now:NOW});assert.equal(result.pass,true,result.error);
  const retained=engine.getSnapshot('tcg');assert.equal(retained.effectiveDate,'2026-10-19');assert.equal(retained.effectiveMonth,'2026-10');assert.equal(retained.datePrecision,'DAY');assert.equal(retained.version,'SYNTHETIC_R28');assert.deepEqual(plain(retained.data).map(row=>row.id),[2]);
 });
 const report={schema:'ygo-format-snapshot-r28-tests/v1',pass:tests.every(row=>row.pass),groups:tests.length,tests,scope:'SYNTHETIC_DECLARED_INPUTS_REAL_NORMALIZER_AND_CONSUMERS_NOT_OFFICIAL_AVAILABILITY_OR_LIVE_TRANSPORT'};
 const output=process.env.YGO_R28_FORMAT_SNAPSHOT_RESULTS||path.join(ROOT,'tests/format-snapshot-r28-results.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:report.pass,groups:report.groups,output}));
 if(!report.pass){for(const row of tests.filter(row=>!row.pass))console.error(row.name+'\n'+row.error);process.exitCode=1;}
})().catch(error=>{console.error(error);process.exitCode=1});

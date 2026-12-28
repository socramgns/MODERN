'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),crypto=require('node:crypto');
const A=require('../src/app/universal-core-adversarial.js'),R0=require('../src/app/universal-core-runtime.js'),D=require('../src/app/universal-core-decisions.js'),S=require('../src/app/universal-core-search.js');
const clone=structuredClone,hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const binding=Object.fromEntries(['coreHash','sdkHash','scriptsCommit','scriptsManifestHash','cardDataHash','protocolVersion'].map(k=>[k,k+'-model']));
const spec={seed:['1','2','3','4'],flags:'0',team1:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:0},team2:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:0},players:[{initialHand:[11,12],remainingDeck:[],extraDeck:[]},{initialHand:[13],remainingDeck:[],extraDeck:[]}]};
const context={format:'tcg',nativeOwnTurns:1,nativeOpponentPolicy:'explore-declared',nativeAdversarial:true,fixture:'DECLARED_ADVERSARIAL_MODEL_NOT_NATIVE_RULES'};
const chain=(player,count,forced)=>({type:16,player,forced,selects:Array.from({length:count},(_,sequence)=>({code:11+sequence,controller:player,location:4,sequence}))});
const idle=()=>({type:11,player:0,summons:[],special_summons:[],pos_changes:[],monster_sets:[],spell_sets:[],activates:[],to_bp:false,to_ep:true,shuffle:false});
function fixture(mode){
 const stats={created:0,destroyed:0,replayed:0,active:0,maxActive:0,visited:[]},R={...R0};
 R.create=async options=>{
  assert.equal(options.readyCore,undefined);stats.created++;stats.active++;stats.maxActive=Math.max(stats.maxActive,stats.active);
  let stage=0,own=0,counter=false,dead=false;
  const transcript={schema:R.schema,binding:options.binding,spec:R.encode(options.spec),responses:[],messages:[{type:40,player:0}],snapshots:[],lastStatus:'READY',coreVersion:[11,0],scriptRequests:[],cardRequests:[],logs:[]};
  function snapshot(status,prompt){
   const damage=stage>=2?(own===0?counter?0:1000:counter?300:400):0;
   const snap={status,step:stage,turn:{number:stage>=2?2:1,player:stage>=2?1:0},phase:4,pendingPrompt:prompt,field:{players:[{lp:8000},{lp:8000-damage}]},zones:[{controller:0,location:2,cards:[{code:11,position:8}]},{controller:0,location:4,cards:[]},{controller:0,location:8,cards:[]}]};
   transcript.snapshots.push(R.encode(snap));transcript.lastStatus=status;return snap;
  }
  snapshot('READY',null);
  return{
   async start(){return snapshot('WAITING',mode==='unsupported'?{type:255,player:0}:mode==='pass-only'||mode==='partial-pass-only'?idle():chain(0,2,true));},
   async respond(response){
    transcript.responses.push(R.encode(response));
    if(stage===0){
     if(mode==='pass-only'||mode==='partial-pass-only'){stage=2;transcript.messages.push({type:40,player:1});return snapshot('WAITING',chain(1,0,false));}
     own=response.index;stats.visited.push(own);
     if(mode==='retry'&&own===0)throw Object.assign(new Error('invalid protocol candidate'),{code:'MSG_RETRY'});
     if(mode==='missing-script'&&own===0)throw Object.assign(new Error('fixture.lua'),{code:'MISSING_SCRIPT'});
     stage=1;return snapshot('WAITING',chain(1,1,false));
    }
    counter=response.index===0;stage=2;transcript.messages.push({type:40,player:1});
    const damage=own===0?counter?0:1000:counter?300:400;if(damage)transcript.messages.push({type:91,player:1,amount:damage});
    if(mode==='losing-high-damage'&&own===0)transcript.messages.push({type:5,player:1,reason:0});
    return snapshot(mode==='losing-high-damage'&&own===0?'ENDED':'WAITING',chain(1,0,false));
   },getTranscript(){return clone(transcript);},async destroy(){if(!dead){stats.destroyed++;stats.active--;dead=true;}}
  };
 };
 R.replay=async(options,saved)=>{
  assert.equal(options.readyCore,undefined);stats.replayed++;
  if(mode==='bad-replay')throw Object.assign(new Error('changed fresh evidence'),{code:'REPLAY_MISMATCH'});
  const duel=await R.create(options);try{let snapshot=await duel.start();for(const response of saved.responses)snapshot=await duel.respond(R.decode(response));assert.deepEqual(duel.getTranscript(),saved);return{matches:true,transcript:saved,snapshot};}finally{await duel.destroy();}
 };
 const decisions=mode==='partial-pass-only'?{enumerate(...args){const e=D.enumerate(...args);return{...e,complete:false,stopReasons:['fixture-hidden-choices']};}}:D;
 return{R,stats,decisions};
}
const request=extra=>({runtimeOptions:{binding,spec,cardDataMap:{},readyCore:{mustNotBeUsed:true}},context,perspective:0,ownTurns:1,goal:'damage',opponentPolicy:'explore-declared',opponentDeclared:true,limits:{maxNodes:100,maxResponses:8,maxMs:10000,maxQueue:100,maxChoices:128,maxWork:1000},...extra});
const deps=(f,extra)=>({runtime:f.R,decisions:f.decisions,search:S,yieldControl:async()=>{},...extra});
const checks=[];
async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}
(async()=>{
 let complete;
 await check('The complete declared tree maximizes own actions against minimizing rival responses',async()=>{
  const f=fixture(),r=await A.search(request(),deps(f));complete={f,r};assert(r.pass);assert.equal(r.status,'VERIFIED_DECLARED_MINIMAX');assert.equal(r.lines.length,1);assert.equal(r.lines[0].decisions[0].response.index,1,'Do not choose optimistic 1000 damage over guaranteed 300 in this finite model');assert.equal(r.lines[0].decisions[1].response.index,0);assert.equal(r.lines[0].metrics.damageToOpponent,300);assert.equal(r.tree.value[1],300);assert(r.tree.complete&&r.coverage.scopedMinimaxProven&&r.scope.scopedMinimaxProven);assert(r.tree.nodes.every(n=>n.complete));assert.equal(r.tree.nodes.filter(n=>n.role==='MIN').length,2);assert.equal(r.tree.nodes.filter(n=>n.status==='TERMINAL').length,4);assert.equal(r.scope.adversarialRobustnessProven,false);assert.equal(r.scope.hiddenInformationPolicySupported,false);assert.equal(r.coverage.globalOptimalityProven,false);assert.equal(r.coverage.exhaustiveNativeCertificate,false);assert.equal(f.stats.created,f.stats.destroyed);assert.equal(f.stats.maxActive,1);assert.equal(f.stats.replayed,1);
 });
 await check('A principal line is independently replayed and altered metrics or captions are rejected',async()=>{
  const{f,r}=complete;assert((await S.replay(r.lines[0],{runtimeOptions:request().runtimeOptions,context},deps(f))).pass);const wrong=clone(r.lines[0]);wrong.metrics.damageToOpponent=1000;await assert.rejects(()=>S.replay(wrong,{runtimeOptions:request().runtimeOptions,context},deps(f)),e=>e.code==='SEARCH_OUTCOME_MISMATCH');const caption=clone(r.lines[0]);caption.decisions[1].label='rival invented';await assert.rejects(()=>S.replay(caption,{runtimeOptions:request().runtimeOptions,context},deps(f)),e=>e.code==='SEARCH_DECISIONS_MISMATCH');assert.equal(f.stats.created,f.stats.destroyed);
 });
 await check('Identical native-shaped queries do not merge distinct hidden response histories',async()=>{
  const{r}=complete;const mids=r.tree.nodes.filter(n=>n.role==='MIN');assert.equal(mids.length,2);assert.notEqual(mids[0].id,mids[1].id);assert.deepEqual(mids.map(n=>n.value[1]).sort((a,b)=>a-b),[0,300]);assert.equal(r.coverage.stateDeduplication,'NONE_PREFIX_HISTORY_PRESERVED');
 });
 await check('Node and response limits leave unknown children and never assert a minimax value bound',async()=>{
  for(const limits of [{maxNodes:1},{maxNodes:4},{maxResponses:1}]){const f=fixture(),r=await A.search(request({limits}),deps(f));assert.equal(r.tree.complete,false);assert.equal(r.coverage.scopedMinimaxProven,false);assert.equal(r.tree.valueIsProofBound,false);assert(r.coverage.stopReasons.length);assert.equal(f.stats.created,f.stats.destroyed);}
 });
 await check('Incomplete enumerations and pending-frontier limits cannot become exhaustive trees',async()=>{
  for(const limits of [{maxChoices:1},{maxQueue:1},{maxWork:1}]){const f=fixture(),r=await A.search(request({limits}),deps(f));assert.equal(r.tree.complete,false);assert.equal(r.coverage.scopedMinimaxProven,false);assert(r.coverage.stopReasons.length);assert.equal(f.stats.created,f.stats.destroyed);}
 });
 await check('Native rejection of one exact response excludes only that illegal branch',async()=>{
  const f=fixture('retry'),r=await A.search(request(),deps(f));assert(r.pass);assert(r.tree.complete);assert.equal(r.stats.rejectedNativeResponses,1);assert.equal(r.lines[0].decisions[0].response.index,1);assert(r.tree.nodes.some(n=>n.status==='NATIVE_REJECTED_RESPONSE'));assert.equal(r.coverage.gapCount,0);assert.equal(f.stats.created,f.stats.destroyed);
 });
 await check('Script failures are unknown outcomes, not favorable rival omissions',async()=>{
  const f=fixture('missing-script'),r=await A.search(request(),deps(f));assert(r.pass);assert.equal(r.tree.complete,false);assert.equal(r.coverage.scopedMinimaxProven,false);assert(r.coverage.gaps.some(g=>g.code==='MISSING_SCRIPT'));assert.equal(f.stats.created,f.stats.destroyed);
 });
 await check('Unsupported prompts return an explicit gap without fabricated principal lines',async()=>{
  const f=fixture('unsupported'),r=await A.search(request(),deps(f));assert(!r.pass);assert.equal(r.lines.length,0);assert.equal(r.tree.complete,false);assert(r.coverage.gaps.some(g=>g.code==='UNSUPPORTED_PROMPT'));assert.equal(f.stats.created,f.stats.destroyed);
 });
 await check('Every result requires a fully declared rival and one-own-turn horizon',async()=>{
  const f=fixture();for(const extra of [{opponentDeclared:false},{opponentPolicy:'pass-optional'},{runtimeOptions:{...request().runtimeOptions,spec:{...spec,players:[spec.players[0],{initialHand:[],remainingDeck:[],extraDeck:[]}]}}}])assert.equal((await A.search(request(extra),deps(f))).status,'ADVERSARIAL_DECLARED_OPPONENT_REQUIRED');assert.equal((await A.search(request({ownTurns:2}),deps(f))).status,'ADVERSARIAL_ONE_OWN_TURN_REQUIRED');assert.equal(f.stats.created,0);
 });
 await check('Early rejected requests retain JSON-safe scope and their original status',async()=>{
  const f=fixture(),r=await A.search(request({ownTurns:2}),deps(f));assert.equal(r.status,'ADVERSARIAL_ONE_OWN_TURN_REQUIRED');assert.equal(r.scope.perspective,null);assert.equal(r.scope.goal,null);
  const walk=value=>{assert.notEqual(value,undefined);if(value&&typeof value==='object')for(const item of Object.values(value))walk(item);};walk(r);assert.equal(JSON.parse(JSON.stringify(r)).status,r.status);
 });
 await check('A pass-only optimum is freshly verified without inventing a displayed combo',async()=>{
  const f=fixture('pass-only'),r=await A.search(request(),deps(f));assert(r.pass);assert.equal(r.status,'ADVERSARIAL_PASS_ONLY_VALUE');assert.equal(r.lines.length,0);assert(r.tree.complete);assert(r.coverage.scopedMinimaxProven);assert.equal(r.stats.freshPrincipalReplays,1);assert.equal(f.stats.replayed,1);assert.equal(f.stats.created,f.stats.destroyed);
 });
 await check('An incomplete pass-only observation cannot be labelled a completed optimum',async()=>{
  const f=fixture('partial-pass-only'),r=await A.search(request(),deps(f));assert(r.pass);assert.equal(r.status,'ADVERSARIAL_PARTIAL_PASS_ONLY_VALUE');assert.equal(r.lines.length,0);assert.equal(r.tree.complete,false);assert.equal(r.coverage.scopedMinimaxProven,false);assert.equal(r.tree.valueIsProofBound,false);
 });
 await check('Native loss is ranked below a surviving branch even when its observed damage is larger',async()=>{
  const f=fixture('losing-high-damage'),r=await A.search(request(),deps(f));assert(r.pass);assert(r.tree.complete);assert.equal(r.lines[0].decisions[0].response.index,1);assert.equal(r.tree.nodes.filter(n=>n.status==='TERMINAL'&&n.value[0]===-1).length,2);
 });
 await check('Cancelling after native exploration discards all principal lines',async()=>{
  const f=fixture(),controller=new AbortController(),r=await A.search(request({signal:controller.signal,onProgress(){controller.abort();}}),deps(f));assert.equal(r.status,'CANCELLED');assert.equal(r.lines.length,0);assert.equal(r.coverage.scopedMinimaxProven,false);assert.equal(r.tree.valueIsProofBound,false);assert.equal(f.stats.created,f.stats.destroyed);
 });
 await check('A clock budget stops exploration with no guarantee',async()=>{
  const f=fixture();let n=0;const r=await A.search(request({limits:{maxMs:1}}),deps(f,{now:()=>n++}));assert.equal(r.coverage.scopedMinimaxProven,false);assert(r.coverage.stopReasons.includes('max-ms-search'));assert.equal(r.lines.length,0);
 });
 await check('Fresh principal replay failure prevents publication and retains its explicit error',async()=>{
  const f=fixture('bad-replay'),r=await A.search(request(),deps(f));assert(!r.pass);assert.equal(r.lines.length,0);assert.equal(r.coverage.scopedMinimaxProven,false);assert.equal(r.tree.valueIsProofBound,false);assert(r.coverage.gaps.some(g=>g.code==='REPLAY_MISMATCH'));assert.equal(f.stats.created,f.stats.destroyed);
 });
 const report={schema:'ygo-adversarial-model-tests/v1',pass:true,checks,modelRuntimeInjected:true,nativeRulesTested:false,packagedHtmlTested:false,moduleSha256:hash(fs.readFileSync(require.resolve('../src/app/universal-core-adversarial.js'))),testSha256:hash(fs.readFileSync(__filename)),universalCertified:false};
 fs.mkdirSync('.cache/universal',{recursive:true});fs.writeFileSync('.cache/universal/adversarial-unit-report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,report:'.cache/universal/adversarial-unit-report.json'}));
})().catch(e=>{console.error(e);process.exitCode=1;});

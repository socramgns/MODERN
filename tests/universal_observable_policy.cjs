'use strict';
/* Injected protocol-shaped models test policy isolation and lifecycle only.
 * They do not simulate card effects or certify native rules. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const P=require('../src/app/universal-observable-policy.js'),D=require('../src/app/universal-core-decisions.js'),S=require('../src/app/universal-core-search.js');
const copy=structuredClone,UPSTART=70368879,ASH=14558127,NORMAL=89631139,OTHER=555,DECK_SECRET=98765431,SET_SECRET=98765432,EXTRA_SECRET=98765433;
const sort=x=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):Array.isArray(x)?x.map(sort):x;
const stable=x=>JSON.stringify(sort(x)),binding={coreHash:'a'.repeat(64),sdkHash:'b'.repeat(64),scriptsCommit:'c'.repeat(40),scriptsManifestHash:'d'.repeat(64),cardDataHash:'e'.repeat(64),protocolVersion:'MODEL'};
const context={format:'tcg',nativeOwnTurns:1,nativeOpponentPolicy:'explore-declared',seed:'policy-model'};
function spec(enemy){return{seed:['1','2','3','4'],flags:'0',team1:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:1},team2:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:1},players:[{initialHand:[UPSTART],remainingDeck:[NORMAL],extraDeck:[]},{initialHand:[enemy],remainingDeck:[DECK_SECRET],extraDeck:[EXTRA_SECRET]}]};}
function idle(player,canActivate){return{type:11,player,summons:[],special_summons:[],pos_changes:[],monster_sets:[],spell_sets:[],activates:canActivate?[{code:UPSTART,controller:0,location:2,sequence:0}]:[],to_bp:false,to_ep:true,shuffle:false};}
function environment(settings={}){
 let factories=0,replays=0;
 function create(options){
  factories++;let state='ROOT',step=0;const enemy=options.spec.players[1].initialHand[0],hasAsh=enemy===ASH;
  const transcript={schema:'ygo-universal-core-transcript/v1',binding:copy(options.binding),spec:copy(options.spec),coreVersion:'MODEL',responses:[],messages:[],snapshots:[],lastStatus:'READY',scriptRequests:[],cardRequests:[],logs:[{type:1,text:'PRIVATE_LOG_'+enemy}]};
  function snapshot(status,messages=[]){
   const ownHand=state==='ROOT'?[UPSTART]:state==='POST_DRAW'?[NORMAL]:state==='DONE'&&transcript.responses.length===1?[UPSTART]:state==='DONE'&&transcript.responses.some(r=>r.type===8&&r.index===null)?[NORMAL]:[];
   const blocked=state==='POST_BLOCK'||state==='DONE'&&transcript.responses.some(r=>r.type===8&&r.index===0),enemyHand=blocked?[]:[enemy];
   const card=(code,sequence,position=8)=>({code,sequence,position,attack:0,defense:0,level:0,alias:0,privateReasonCard:SET_SECRET});
   const zones=[];for(const controller of [0,1])for(const location of [1,2,4,8,16,32,64]){
    let cards=[];
    if(location===1)cards=[card(controller?DECK_SECRET:NORMAL,0)];
    if(location===2)cards=(controller?enemyHand:ownHand).map((id,i)=>card(id,i));
    if(location===4)cards=controller?[card(SET_SECRET,0,8)]:[];
    if(location===16)cards=controller?(blocked?[card(ASH,0,1)]:[]):state==='ROOT'||state==='DONE'&&transcript.responses.length===1?[]:[card(UPSTART,0,1)];
    if(location===64&&controller===1)cards=[card(EXTRA_SECRET,0,8)];
    zones.push({controller,location,cards});
   }
   let pendingPrompt=state==='RIVAL'?{type:16,player:1,forced:false,selects:hasAsh?[{code:ASH,controller:1,location:2,sequence:0}]:[]}:idle(state==='DONE'?1:0,state==='ROOT');
   if(settings.unsupportedOwn&&state==='ROOT')pendingPrompt={type:15,player:0,min:1,max:1,can_cancel:false,selects:[{code:UPSTART,controller:0,location:2,sequence:0}]};
   return{status,step,field:{players:[{lp:8000,secretDeck:[DECK_SECRET]},{lp:state==='POST_DRAW'||state==='DONE'&&!blocked&&transcript.responses.length>1?9000:8000,secretHand:[enemy]}]},zones,materials:[],queryCoverage:{completeInternalState:false},messages:copy(messages),pendingPrompt,turn:{number:state==='DONE'?2:1,player:state==='DONE'?1:0},phase:4};
  }
  transcript.snapshots.push(snapshot('READY'));
  return Promise.resolve({
   async start(){if(settings.failCreate)throw Object.assign(Error('broken'),{code:'CORE_ERROR'});const messages=[{type:40,player:0},{type:41,phase:4},{type:6,hiddenCard:enemy,privateSeed:'PRIVATE_SEED'}];transcript.messages.push(...messages);const s=snapshot('WAITING',messages);transcript.snapshots.push(s);transcript.lastStatus='WAITING';return copy(s);},
   async respond(response){
    step++;if(settings.failActivation&&state==='ROOT'&&response.action===5)throw Object.assign(Error('script failure'),{code:'CORE_ERROR'});
    transcript.responses.push(copy(response));let messages=[];
    if(state==='ROOT'&&response.type===1&&response.action===5)state='RIVAL';
    else if(state==='ROOT'&&response.type===1&&response.action===7){state='DONE';messages=[{type:40,player:1}];}
    else if(state==='RIVAL'&&response.type===8&&response.index===0&&hasAsh)state='POST_BLOCK';
    else if(state==='RIVAL'&&response.type===8&&response.index===null){state='POST_DRAW';messages=[{type:90,player:0,drawn:[{code:NORMAL}]}];}
    else if(['POST_DRAW','POST_BLOCK'].includes(state)&&response.type===1&&response.action===7){state='DONE';messages=[{type:40,player:1}];}
    else throw Object.assign(Error('illegal model response'),{code:'MSG_RETRY'});
    transcript.messages.push(...messages);const s=snapshot('WAITING',messages);transcript.snapshots.push(s);transcript.lastStatus='WAITING';return copy(s);
   },getTranscript(){return copy(transcript);},async snapshot(){return copy(transcript.snapshots.at(-1));},async destroy(){}
  });
 }
 const R={encode:copy,decode:copy,stableStringify:stable,create,async replay(options,saved){replays++;const runtime=await create({...options,spec:copy(saved.spec)});await runtime.start();for(const response of saved.responses)await runtime.respond(response);const actual=runtime.getTranscript();assert.equal(stable(actual),stable(saved));if(settings.cancelOnReplay)settings.cancelOnReplay();return{matches:true,transcript:actual,snapshot:await runtime.snapshot()};}};
 const opts=enemy=>({binding:copy(binding),spec:spec(enemy),cardDataMap:{[UPSTART]:{},[ASH]:{},[NORMAL]:{}},scriptsMap:{}});
 const worlds=[{id:'ash-present',runtimeOptions:opts(ASH),context:copy(context)},{id:'ash-absent',runtimeOptions:opts(OTHER),context:copy(context)}];
 return{R,worlds,deps:{runtime:R,decisions:D,search:S,yieldControl:async()=>{}},get factories(){return factories;},get replays(){return replays;}};
}
async function activationPolicy(env){const runtime=await env.R.create(env.worlds[0].runtimeOptions);await runtime.start();await runtime.respond({type:1,action:5,index:0});await runtime.respond({type:8,index:null});await runtime.respond({type:1,action:7,index:null});const transcript=runtime.getTranscript();return P.compile({transcript,perspective:0,id:'activate-upstart'},env.deps);}
const passPolicy=()=>({schema:P.schema,observationVersion:P.observationVersion,perspective:0,id:'pass',entries:[],fallback:'DECLINE_AND_END_TURN'});
const request=(env,policies,extra={})=>({policies,worlds:env.worlds,perspective:0,goal:'resources',ownTurns:1,limits:{maxNodes:200,maxResponses:10,maxMs:100000,maxChoices:128,maxWork:10000,maxQueue:500,maxLines:5},...extra});
const checks=[];async function check(name,fn){await fn();checks.push(name);console.log('PASS '+name);}
(async()=>{
 await check('Observable projection excludes private hands, decks, set identities, messages, logs and seeds',async()=>{
  const e=environment(),d=await e.R.create(e.worlds[0].runtimeOptions),s=await d.start(),o=P.observation(s,0),text=stable(o);
  assert(text.includes(String(UPSTART)));for(const id of [ASH,DECK_SECRET,SET_SECRET,EXTRA_SECRET])assert(!text.includes(String(id)));assert(!text.includes('PRIVATE_'));assert(!text.includes('privateReasonCard'));assert(!text.includes('secretDeck'));
 });
 await check('Compiled tables contain public observations and semantic actions without private rival metadata',async()=>{
  const e=environment(),p=await activationPolicy(e);assert(p.entries.length>=2);assert(!stable(p).includes(String(ASH)));assert(!stable(p).includes('PRIVATE_'));assert.equal(p.provenance.nativeValidationClaimed,false);
 });
 await check('Native place responses use the SDK player field in their semantic public action',async()=>{
  const e=environment(),d=await e.R.create(e.worlds[0].runtimeOptions),s=await d.start();s.pendingPrompt={type:18,player:0};
  assert.deepEqual(P.action({response:{type:9,places:[{player:0,location:8,sequence:4}]}},s,0),{promptType:18,type:9,places:[{controller:0,location:8,sequence:4}]});
 });
 await check('One unchanged policy selects the same own action across Ash-present and Ash-absent worlds',async()=>{
  const e=environment(),p=await activationPolicy(e),r=await P.evaluate(request(e,[p]),e.deps);assert(r.pass,stable(r));assert(r.policies[0].complete);assert(r.policies[0].observationConsistency.some(row=>row.worldIds.length===2&&row.action.action===5));assert(r.policies[0].worlds.every(w=>w.complete&&w.freshReplay.pass));assert.equal(e.replays,2);
 });
 await check('Fixed-policy worst cases enumerate actual rival choices and never claim synthesis or population coverage',async()=>{
  const e=environment(),p=await activationPolicy(e),r=await P.evaluate(request(e,[p]),e.deps),row=r.policies[0];assert(row.worlds[0].tree.nodes.some(n=>n.role==='MIN'&&n.candidateCount===2));assert.equal(row.worstWorldId,'ash-present');assert.equal(row.worstValue[1],0);assert.equal(r.scope.policySynthesisPerformed,false);assert.equal(r.scope.opponentPopulationCoverageProven,false);assert.equal(r.scope.winRateMeasured,false);assert.equal(r.scope.probabilityModel,null);
 });
 await check('Complete declared-policy comparison ranks passing above the Upstart policy without inventing a passing combo',async()=>{
  const e=environment(),p=await activationPolicy(e),r=await P.evaluate(request(e,[p,passPolicy()]),e.deps);assert(r.pass);assert(r.coverage.bestAmongDeclaredPoliciesProven);const best=r.policies.find(x=>x.id==='pass');assert(best.complete);assert(best.worstValue[1]>r.policies.find(x=>x.id===p.id).worstValue[1]);assert.equal(r.lines.length,1);assert.equal(r.lines[0].observablePolicyEvaluation.policyId,p.id);assert(r.lines[0].replay.pass);
 });
 await check('Alternative worlds cannot change the own deck, hand, order, seed, flags, context or binding',async()=>{
  for(const mutate of [w=>w.runtimeOptions.spec.players[0].initialHand[0]=OTHER,w=>w.runtimeOptions.spec.players[0].remainingDeck.reverse().push(OTHER),w=>w.runtimeOptions.spec.seed[0]='9',w=>w.runtimeOptions.spec.flags='1',w=>w.context.seed='hidden-world',w=>w.runtimeOptions.binding.coreHash='f'.repeat(64)]){const e=environment();mutate(e.worlds[1]);const r=await P.evaluate(request(e,[passPolicy()]),e.deps);assert.equal(r.status,'POLICY_OWN_WORLD_MISMATCH');assert.equal(r.pass,false);assert.equal(r.lines.length,0);}
 });
 await check('Conflicting own actions for one public observation are rejected rather than conditioned on a world ID',async()=>{
  const e=environment(),p=await activationPolicy(e);p.entries.push({...copy(p.entries[0]),action:{promptType:11,type:1,action:7,refs:[]}});const r=await P.evaluate(request(e,[p]),e.deps);assert.equal(r.status,'POLICY_OBSERVATION_CONFLICT');assert.equal(r.pass,false);
 });
 await check('Executable callbacks, unsafe keys and unsupported policy fields cannot become policy input',async()=>{
  for(const change of [p=>p.fallback=()=>true,p=>p.worldId='ash-present',p=>p.entries.push(JSON.parse('{"observation":{"__proto__":{}},"action":{}}'))]){const e=environment(),p=passPolicy();change(p);const r=await P.evaluate(request(e,[p]),e.deps);assert.equal(r.pass,false);assert.equal(r.lines.length,0);}
 });
 await check('An unseen observation with no declared fallback remains unknown',async()=>{
  const e=environment(),p=passPolicy();p.fallback='NONE';const r=await P.evaluate(request(e,[p]),e.deps);assert.equal(r.pass,false);assert(r.coverage.gaps.some(g=>g.code==='POLICY_OBSERVATION_UNCOVERED'));assert(r.policies.every(p=>!p.complete));
 });
 await check('Unsupported private-target or cost prompts remain gaps instead of exposing hidden card IDs',async()=>{
  const e=environment({unsupportedOwn:true}),r=await P.evaluate(request(e,[passPolicy()]),e.deps);assert.equal(r.pass,false);assert(r.coverage.gaps.some(g=>g.code==='POLICY_PROMPT_UNSUPPORTED'));assert.equal(r.lines.length,0);
 });
 await check('An incomplete action enumeration cannot certify a fixed-policy result',async()=>{
  const e=environment(),r=await P.evaluate(request(e,[passPolicy()],{limits:{maxNodes:100,maxResponses:8,maxMs:10000,maxChoices:1,maxWork:10000,maxQueue:100,maxLines:5}}),e.deps);assert.equal(r.pass,false);assert(r.coverage.gaps.some(g=>g.code==='POLICY_ACTION_ENUMERATION_INCOMPLETE'));assert(r.policies.every(p=>!p.complete));
 });
 await check('A global node budget leaves unvisited worlds unknown and publishes no guarantee',async()=>{
  const e=environment(),r=await P.evaluate(request(e,[passPolicy()],{limits:{maxNodes:1,maxResponses:8,maxMs:10000,maxChoices:128,maxWork:10000,maxQueue:100,maxLines:5}}),e.deps);assert.equal(r.pass,false);assert(r.coverage.stopReasons.includes('max-nodes'));assert.equal(r.coverage.allDeclaredPolicyEvaluationsComplete,false);
 });
 await check('Script failures are unknown branches, not favorable omissions from the rival worst case',async()=>{
  const e=environment(),p=await activationPolicy(e),broken=environment({failActivation:true}),r=await P.evaluate(request(broken,[p,passPolicy()]),broken.deps);assert.equal(r.policies.find(x=>x.id===p.id).complete,false);assert.equal(r.policies.find(x=>x.id==='pass').complete,true);assert.equal(r.coverage.bestAmongDeclaredPoliciesProven,false);assert(r.coverage.gaps.some(g=>g.code==='CORE_ERROR'));
 });
 await check('Cancellation after a fresh replay discards every publishable policy line',async()=>{
  let aborted=false;const e=environment({cancelOnReplay:()=>{aborted=true;}}),p=await activationPolicy(e),r=await P.evaluate(request(e,[p],{shouldCancel:()=>aborted}),e.deps);assert.equal(r.status,'CANCELLED');assert.equal(r.pass,false);assert.equal(r.lines.length,0);assert.equal(r.coverage.bestAmongDeclaredPoliciesProven,false);
 });
 await check('The same global clock budget covers world preparation and all candidate evaluations',async()=>{
  let clock=0;const e=environment(),r=await P.evaluate(request(e,[passPolicy()],{limits:{maxNodes:100,maxResponses:8,maxMs:10,maxChoices:128,maxWork:10000,maxQueue:100,maxLines:5}}),{...e.deps,now:()=>clock+=3});assert.equal(r.status,'POLICY_BUDGET_EXHAUSTED');assert.equal(r.pass,false);assert.equal(r.lines.length,0);
 });
 await check('A global budget exhausted after the last fresh replay still withdraws complete matrix proofs',async()=>{
  const e=environment();let afterReplay=0;const r=await P.evaluate(request(e,[passPolicy()],{limits:{maxNodes:100,maxResponses:8,maxMs:10,maxChoices:128,maxWork:10000,maxQueue:100,maxLines:5}}),{...e.deps,now:()=>e.replays>=2&&++afterReplay>=2?20:0});
  assert.equal(r.status,'POLICY_BUDGET_EXHAUSTED');assert.equal(r.pass,false);assert.equal(r.lines.length,0);assert.equal(r.coverage.allDeclaredPolicyEvaluationsComplete,false);assert.equal(r.coverage.bestAmongDeclaredPoliciesProven,false);assert(r.policies.every(p=>!p.complete&&!p.policyWorstCaseOnDeclaredWorldsProven));
 });
 await check('Reversing the explicit world order changes neither the fixed actions nor the proved policy values',async()=>{
  const a=environment(),p=await activationPolicy(a),x=await P.evaluate(request(a,[p,passPolicy()]),a.deps),b=environment();b.worlds.reverse();const y=await P.evaluate(request(b,[p,passPolicy()]),b.deps);assert.deepEqual(x.policies.map(p=>p.worstValue),y.policies.map(p=>p.worstValue));assert(x.policies[0].observationConsistency.some(v=>v.worldIds.length===2));assert(y.policies[0].observationConsistency.some(v=>v.worldIds.length===2));
 });
 await check('Matrix size and duplicate identifiers are explicitly bounded',async()=>{
  const e=environment();for(const extra of [{policies:Array(6).fill(passPolicy())},{worlds:Array(11).fill(e.worlds[0])},{worlds:[e.worlds[0],e.worlds[0]]},{policies:[passPolicy(),passPolicy()]}]){const r=await P.evaluate(request(e,[passPolicy()],extra),e.deps);assert.equal(r.pass,false);assert.equal(r.lines.length,0);}
 });
 const modulePath=path.join(__dirname,'../src/app/universal-observable-policy.js'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
 const report={schema:'ygo-observable-policy-model-tests/v1',pass:true,checks,modelRuntimeInjected:true,nativeRulesTested:false,packagedHtmlTested:false,moduleSha256:sha(fs.readFileSync(modulePath)),testSha256:sha(fs.readFileSync(__filename)),universalCertified:false};
 const target=path.join(__dirname,'../.cache/universal/observable-policy-unit-report.json');fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:checks.length,report:target}));
})().catch(error=>{console.error(error);process.exitCode=1;});

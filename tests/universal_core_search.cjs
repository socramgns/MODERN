'use strict';
const assert = require('node:assert/strict');
const search = require('../src/app/universal-core-search.js');
const runtimeTools = require('../src/app/universal-core-runtime.js');
const decisions = require('../src/app/universal-core-decisions.js');
const binding = Object.fromEntries(['coreHash','sdkHash','scriptsCommit','scriptsManifestHash','cardDataHash','protocolVersion'].map(key => [key, key + '-fixture']));
const initialSpec = { seed:['1','2','3','4'],flags:'0',team1:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:0},team2:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:0},players:[{initialHand:[],remainingDeck:[],extraDeck:[]},{initialHand:[],remainingDeck:[],extraDeck:[]}] };
const context = { format:'tcg',going:'first',banlist:'dated-fixture' };
const idle = () => ({type:11,player:0,summons:[],special_summons:[],pos_changes:[],monster_sets:[],spell_sets:[],activates:[],to_bp:false,to_ep:true,shuffle:false});
const activate = (player,count=2) => ({type:16,player,forced:true,selects:Array.from({length:count},(_,sequence)=>({code:10+sequence,controller:player,location:4,sequence}))});

// This contract fixture deliberately exposes identical queries after two
// different choices. Its unobservable branch flag changes the later result.
// A query-keyed search would lose the resource-winning second path.
function fixture(mode) {
  const stats = { created:0,destroyed:0,replayed:0,active:0,maxActive:0,visited:[] };
  const R = {...runtimeTools};
  R.create = async options => {
    stats.created++;stats.active++;stats.maxActive=Math.max(stats.maxActive,stats.active);
    let stage=0,hidden=0,dead=false;
    const transcript = {schema:runtimeTools.schema,binding:options.binding,spec:runtimeTools.encode(options.spec),responses:[],messages:[],snapshots:[],lastStatus:'READY',coreVersion:[11,0],scriptRequests:[],cardRequests:[],logs:[]};
    function snap(status,prompt,hand=0) {
      const value={status,step:stage,turn:{player:stage>=2?1:0,number:stage>=2?2:1},phase:stage>=2?1:4,pendingPrompt:prompt,field:{players:[{lp:8000},{lp:stage>=2&&hidden===1&&mode!=='same-terminal'?7500:8000}]},zones:[{controller:0,location:2,cards:Array.from({length:hand},()=>({code:1,position:8}))},{controller:0,location:4,cards:stage>=2?[{code:2,position:1,attack:1500}]:[]},{controller:0,location:8,cards:[]}]};
      transcript.snapshots.push(runtimeTools.encode(value));transcript.lastStatus=status;
      return value;
    }
    snap('READY',null);
    return {
      async start(){return snap('WAITING',mode==='unsupported-root'?{type:255,player:0}:mode==='no-play'?{...idle(),shuffle:true}:mode==='option-only'?{type:14,player:0,options:[10,20]}:activate(0,mode==='retry'?3:2));},
      async respond(response){
        transcript.responses.push(runtimeTools.encode(response));stage++;
        if(stage===1){
          if(mode==='no-play'&&response.action===7){stage=2;transcript.messages.push({type:40,player:1});return snap('WAITING',{type:16,player:1,forced:false,selects:[]});}
          if(mode==='no-play')return snap('WAITING',idle());
          hidden=response.index;
          stats.visited.push(hidden);
          if(mode==='retry'&&hidden===2)throw Object.assign(new Error('native invalid candidate'),{code:'MSG_RETRY'});
          if(mode==='missing-script'&&hidden===0)throw Object.assign(new Error('required.lua'),{code:'MISSING_SCRIPT'});
          if(mode==='opponent-chain')return snap('WAITING',{type:16,player:1,forced:false,selects:[]});
          if(mode==='opponent-forced')return snap('WAITING',{type:16,player:1,forced:true,selects:[{code:9,controller:1,location:4,sequence:0}]});
          if(mode==='loop'){stage=0;return snap('WAITING',activate(0));}
          return snap('WAITING',idle());
        }
        if(mode==='opponent-chain')assert.deepEqual(response,{type:8,index:null});
        transcript.messages.push({type:40,player:1});
        if(hidden===1&&mode!=='same-terminal')transcript.messages.push({type:91,player:1,amount:500});
        return snap('WAITING',{type:16,player:1,forced:false,selects:[]},hidden===1&&mode!=='same-terminal'?3:2);
      },
      getTranscript(){return JSON.parse(JSON.stringify(transcript));},
      async destroy(){if(!dead){stats.destroyed++;stats.active--;dead=true;}}
    };
  };
  R.replay=async(options,saved)=>{
    stats.replayed++;
    assert.equal(options.readyCore,undefined,'Fresh replay must not receive shared readyCore from the injected runtime replay wrapper');
    if(mode==='bad-replay')throw Object.assign(new Error('mismatch'),{code:'REPLAY_MISMATCH'});
    const duel=await R.create(options);
    try{
      await duel.start();
      let final;
      for(const response of saved.responses)final=await duel.respond(runtimeTools.decode(response));
      assert.deepEqual(duel.getTranscript(),saved);
      return {matches:true,transcript:saved,snapshot:final};
    }finally{await duel.destroy();}
  };
  return {R,stats};
}
function request(more={}) { return {runtimeOptions:{binding,spec:initialSpec,cardDataMap:{}},context,perspective:0,goal:'resources',opponentPolicy:'pass-optional',limits:{maxNodes:50,maxMs:10000,maxResponses:8,maxQueue:50},...more}; }
function deps(f,extra={}) { return {runtime:f.R,decisions,yieldControl:async()=>{},...extra}; }

// Native-shaped turn progression: initial player0 passes, player1 draws from
// the declared deck, acts on turn2, and ends at an observed turn3 player0 pause.
function secondFixture(mode) {
  const stats={created:0,destroyed:0,replayed:0,visited:[]};
  const R={...runtimeTools};
  R.create=async options=>{
    stats.created++;let stage=0,option=0,dead=false;
    const transcript={schema:runtimeTools.schema,binding:options.binding,spec:runtimeTools.encode(options.spec),responses:[],messages:[],snapshots:[],lastStatus:'READY',coreVersion:[11,0],scriptRequests:[],cardRequests:[],logs:[]};
    function snap(status,pendingPrompt){
      const turn=stage===0?{player:0,number:1}:stage<3?{player:1,number:2}:{player:0,number:3};
      const value={status,turn,step:stage,phase:4,pendingPrompt,field:{players:[{lp:option===1?7900:8300},{lp:7300}]},zones:[
        {controller:0,location:2,cards:[{code:1,position:8},{code:1,position:8}]},
        {controller:1,location:2,cards:Array.from({length:stage>=1?6:5},()=>({code:1,position:8}))},
        {controller:0,location:4,cards:[{code:3,position:1,attack:5500}]},
        {controller:1,location:4,cards:stage>=2?[{code:2,position:1,attack:2000}]:[]}
      ]};
      transcript.snapshots.push(runtimeTools.encode(value));transcript.lastStatus=status;return value;
    }
    snap('READY',null);
    return {
      async start(){return snap('WAITING',mode==='forced-warmup'?{type:14,player:0,options:[10,20]}:idle());},
      async respond(response){
        transcript.responses.push(runtimeTools.encode(response));
        if(stage===0){assert.deepEqual(response,{type:1,action:7,index:null});stage=1;transcript.messages.push({type:40,player:1},{type:90,player:1,drawn:[{code:1,position:8}]});return snap('WAITING',activate(1));}
        if(stage===1){option=response.index;stats.visited.push(option);stage=2;if(option===1)transcript.messages.push({type:91,player:0,amount:400});return snap('WAITING',{...idle(),player:1});}
        assert.deepEqual(response,{type:1,action:7,index:null});stage=3;transcript.messages.push({type:40,player:0});return snap('WAITING',idle());
      },
      getTranscript(){return structuredClone(transcript);},async destroy(){if(!dead){stats.destroyed++;dead=true;}}
    };
  };
  R.replay=async(options,saved)=>{
    stats.replayed++;assert.equal(options.readyCore,undefined);const duel=await R.create(options);try{let snapshot=await duel.start();for(const response of saved.responses)snapshot=await duel.respond(R.decode(response));assert.deepEqual(duel.getTranscript(),saved);return{matches:true,transcript:saved,snapshot};}finally{await duel.destroy();}
  };
  return{R,stats};
}

// A fixed node budget exposes scheduling starvation without relying on host
// speed. A rival pass and a summon share the first own action, but one leads
// to many procedural siblings. Both real commands must receive work before
// that wider branch is exhausted. This is a scheduler model, not native play.
function rivalTurnFixture({beforeOwnPlay=false,perspective=0}={}) {
  const stats={created:0,destroyed:0,replayed:0,warmupResponses:[]},R={...runtimeTools};
  const rival=1-perspective,firstOwnTurn=perspective+1;
  const rivalIdle=()=>({...idle(),player:rival,summons:[{code:69140098,controller:rival,location:2,sequence:0}]});
  R.create=async options=>{
    stats.created++;let stage=perspective===1?'warmup':'first-own',summoned=false,dead=false;
    const transcript={schema:runtimeTools.schema,binding:options.binding,spec:R.encode(options.spec),responses:[],messages:[{type:40,player:0}],snapshots:[],lastStatus:'READY',coreVersion:[11,0],scriptRequests:[],cardRequests:[],logs:[]};
    function ownAction(){return activate(perspective,1);}
    function prompt(){
      if(stage==='warmup')return{...rivalIdle(),player:0,summons:[{code:69140098,controller:0,location:2,sequence:0}]};
      if(stage==='first-own')return beforeOwnPlay?{...idle(),player:perspective}:ownAction();
      if(stage==='rival')return rivalIdle();
      if(stage==='wide')return{type:14,player:perspective,options:Array.from({length:64},(_,index)=>100+index)};
      if(stage==='own-action')return ownAction();
      if(stage==='own-end')return{...idle(),player:perspective};
      return{type:16,player:rival,forced:false,selects:[]};
    }
    function snap(status,pendingPrompt){
      const turn=stage==='warmup'?{player:0,number:1}:stage==='first-own'?{player:perspective,number:firstOwnTurn}:stage==='rival'?{player:rival,number:firstOwnTurn+1}:stage==='terminal'?{player:rival,number:firstOwnTurn+3}:{player:perspective,number:firstOwnTurn+2};
      const value={status,step:transcript.responses.length,turn,phase:4,pendingPrompt,field:{players:[{lp:8000},{lp:8000}]},zones:[
        {controller:perspective,location:2,cards:[]},{controller:perspective,location:4,cards:[{code:10,position:1,attack:100}]},{controller:perspective,location:8,cards:[]},
        {controller:rival,location:2,cards:summoned?[]:[{code:69140098,position:8}]},{controller:rival,location:4,cards:summoned?[{code:69140098,position:1,attack:1000}]:[]},{controller:rival,location:8,cards:[]}
      ]};
      transcript.snapshots.push(R.encode(value));transcript.lastStatus=status;return value;
    }
    snap('READY',null);
    return{
      async start(){return snap('WAITING',prompt());},
      async respond(response){
        transcript.responses.push(R.encode(response));
        if(stage==='warmup'){
          stats.warmupResponses.push(response);assert.deepEqual(response,{type:1,action:7,index:null});
          stage='first-own';transcript.messages.push({type:40,player:perspective});
        }else if(stage==='first-own'){
          assert.deepEqual(response,beforeOwnPlay?{type:1,action:7,index:null}:{type:8,index:0});
          stage='rival';transcript.messages.push({type:40,player:rival});
        }else if(stage==='rival'){
          assert([0,7].includes(response.action));summoned=response.action===0;
          // Before any own play, reverse the wide branch: the summon has
          // priority1 while the pass has priority0 under the old scheduler.
          stage=(beforeOwnPlay?summoned:!summoned)?'wide':beforeOwnPlay?'own-action':'own-end';
          transcript.messages.push({type:40,player:perspective});
        }else if(stage==='wide')stage=beforeOwnPlay?'own-action':'own-end';
        else if(stage==='own-action'){assert.deepEqual(response,{type:8,index:0});stage='own-end';}
        else if(stage==='own-end'){
          assert.deepEqual(response,{type:1,action:7,index:null});stage='terminal';transcript.messages.push({type:40,player:rival});
        }else assert.fail('No response is allowed after the terminal observation');
        return snap('WAITING',prompt());
      },
      getTranscript(){return structuredClone(transcript);},
      async destroy(){if(!dead){dead=true;stats.destroyed++;}}
    };
  };
  R.replay=async(options,saved)=>{
    stats.replayed++;const instance=await R.create(options);
    try{let snapshot=await instance.start();for(const response of saved.responses)snapshot=await instance.respond(R.decode(response));assert.deepEqual(instance.getTranscript(),saved);return{matches:true,snapshot,transcript:saved};}
    finally{await instance.destroy();}
  };
  return{R,stats};
}

// Presentation contract only: the model deliberately leaves the same queried
// terminal field after different explicit native declarations. The core, not
// this model, determines their eventual effects in a real duel.
function declarationFixture(sdk,mode='cards') {
  const stats={created:0,destroyed:0,replayed:0};
  const R={...runtimeTools};
  R.create=async options=>{
    stats.created++;let stage='activate',branch=0,firstName=null,dead=false;
    const transcript={schema:runtimeTools.schema,binding:options.binding,spec:R.encode(options.spec),responses:[],messages:[],snapshots:[],lastStatus:'READY',coreVersion:[11,0],scriptRequests:[],cardRequests:[],logs:[]};
    function prompt(){
      if(stage==='activate')return activate(0,['placement','source','actor','number-value'].includes(mode)?2:1);
      if(stage==='end')return idle();
      if(stage==='terminal')return{type:16,player:1,forced:false,selects:[]};
      const player=mode==='actor'?branch:0;
      if(mode==='race')return{type:140,player,count:1,available:3n};
      if(mode==='attribute')return{type:141,player,count:1,available:3};
      if(mode==='number')return{type:143,player,options:[1n,2n]};
      if(mode==='number-value')return{type:143,player,options:[branch===0?1n:2n]};
      if(mode==='repeated-name')return{type:142,player,opcodes:[10n,sdk.OcgOpCode.ISCODE]};
      if(stage==='declare-second')return{type:142,player,opcodes:[BigInt(firstName===10?20:10),sdk.OcgOpCode.ISCODE]};
      return{type:142,player,opcodes:['placement','source','actor'].includes(mode)?[10n,sdk.OcgOpCode.ISCODE]:[1n,sdk.OcgOpCode.ISTYPE]};
    }
    function snap(status,pending){
      const terminal=stage==='terminal',declaring=['declare','declare-second'].includes(stage);
      const spell={code:43711255,position:1,sequence:mode==='placement'?branch:0};
      const value={status,step:transcript.responses.length,turn:{player:terminal?1:0,number:terminal?2:1},phase:4,pendingPrompt:pending,
        field:{players:[{lp:8000},{lp:8000}],chain:declaring?[{code:mode==='source'?43711255+branch:43711255,controller:0,description:0n,sequence:branch}]:[]},
        zones:[{controller:0,location:2,cards:[]},{controller:0,location:4,cards:[]},{controller:0,location:8,cards:terminal?[spell]:[]}]};
      transcript.snapshots.push(R.encode(value));transcript.lastStatus=status;return value;
    }
    snap('READY',null);
    return{
      async start(){return snap('WAITING',prompt());},
      async respond(response){
        transcript.responses.push(R.encode(response));
        if(stage==='activate'){branch=response.index;stage='declare';}
        else if(stage==='declare'){firstName=response.card;stage=['order','repeated-name'].includes(mode)?'declare-second':'end';}
        else if(stage==='declare-second')stage='end';
        else if(stage==='end'){assert.deepEqual(response,{type:1,action:7,index:null});stage='terminal';transcript.messages.push({type:40,player:1});}
        else assert.fail('No response is allowed after the terminal observation');
        return snap('WAITING',prompt());
      },
      getTranscript(){return structuredClone(transcript);},
      async destroy(){if(!dead){dead=true;stats.destroyed++;}}
    };
  };
  R.replay=async(options,saved)=>{
    stats.replayed++;const instance=await R.create(options);
    try{let snapshot=await instance.start();for(const response of saved.responses)snapshot=await instance.respond(R.decode(response));assert.deepEqual(instance.getTranscript(),saved);return{matches:true,snapshot,transcript:saved};}
    finally{await instance.destroy();}
  };
  const cardDataMap=Object.fromEntries([10,20].map(code=>[code,{code,alias:0,type:1,attribute:1,race:'1',setcodes:[]}]));
  return{R,stats,runtimeOptions:{binding,spec:initialSpec,cardDataMap,sdk}};
}

(async()=>{
  const f=fixture();
  const result=await search.search(request(),deps(f));
  assert.equal(result.pass,true);
  assert.equal(result.lines.length,2,'Do not fabricate five candidates');
  assert.equal(result.lines[0].metrics.handCards,3,'Both query-identical prefixes must remain searchable');
  assert.equal(result.lines[0].metrics.damageToOpponent,500);
  assert.equal(result.lines[0].metrics.visibleAttack,1500);
  assert.equal(result.lines[0].metrics.interruptionsEstimated,false);
  assert.equal(result.coverage.stateDeduplication,'NONE_PREFIX_HISTORY_PRESERVED');
  assert.equal(result.coverage.globalOptimalityProven,false);
  assert.equal(result.coverage.universalCoverageProven,false);
  assert.equal(result.coverage.exhaustiveNativeCertificate,false);
  assert.equal(result.coverage.exploredFrontierExhausted,true);
  assert.equal(result.stats.terminalCandidates,2);
  assert.equal(f.stats.replayed,2);
  assert.equal(f.stats.created,f.stats.destroyed);
  assert.equal(f.stats.maxActive,1);
  assert.equal(result.lines[0].replay.pass,true);
  assert.deepEqual(result.lines[0].actions,result.lines[0].decisions);
  assert.equal(result.scope.competitiveProvisional,true);
  const sameTerminal=fixture('same-terminal');
  const grouped=await search.search(request(),deps(sameTerminal));
  assert.equal(grouped.lines.length,1,'Only terminal display variants may be grouped');
  assert.equal(grouped.stats.terminalCandidates,2,'Both hidden histories must still be explored');
  assert.equal(grouped.stats.presentationDuplicates,1);
  assert.equal(grouped.coverage.presentationDeduplication,'OBSERVED_TERMINAL_DISPLAY_ONLY_NOT_INTERNAL_STATE_EQUIVALENCE');
  const sdk=await import('../src/vendor/ocgcore/sdk.node.mjs');
  async function declarationResult(mode){
    const model=declarationFixture(sdk,mode),result=await search.search(request({runtimeOptions:model.runtimeOptions,opponentPolicy:mode==='actor'?'explore-declared':'pass-optional',limits:{maxNodes:100,maxMs:10000,maxResponses:8,maxQueue:100,maxLines:5}}),deps(model));
    assert.equal(result.pass,true,JSON.stringify(result));
    assert.equal(result.stats.replayRejectedLines,0);
    assert.equal(model.stats.created,model.stats.destroyed);
    assert.equal(model.stats.replayed,result.lines.length);
    assert(result.lines.every(line=>line.replay.pass));
    assert.equal(result.coverage.stateDeduplication,'NONE_PREFIX_HISTORY_PRESERVED');
    assert.equal(result.coverage.globalOptimalityProven,false);
    return{model,result};
  }
  const declaredCards=await declarationResult('cards');
  assert.equal(declaredCards.result.lines.length,2,'Distinct declared names must survive identical queried terminal fields');
  assert.deepEqual(declaredCards.result.lines.map(line=>line.decisions.find(d=>d.promptType===142).response.card).sort((a,b)=>a-b),[10,20]);
  assert.deepEqual(declaredCards.result.lines[0].snapshots.at(-1),declaredCards.result.lines[1].snapshots.at(-1));
  assert.equal(declaredCards.result.stats.presentationDuplicates,0);
  const forgedName=structuredClone(declaredCards.result.lines[0]);
  const nameDecision=forgedName.decisions.find(d=>d.promptType===142);nameDecision.response.card=nameDecision.response.card===10?20:10;forgedName.actions=forgedName.decisions;
  await assert.rejects(()=>search.replay(forgedName,{runtimeOptions:declaredCards.model.runtimeOptions},deps(declaredCards.model)),e=>e.code==='SEARCH_DECISIONS_MISMATCH');
  const placedName=await declarationResult('placement');
  assert.equal(placedName.result.stats.terminalCandidates,2);
  assert.equal(placedName.result.lines.length,1,'The same declaration with placement-only variants remains grouped for display');
  assert.equal(placedName.result.stats.presentationDuplicates,1);
  const sourceName=await declarationResult('source');
  assert.equal(sourceName.result.lines.length,2,'Declarations from different public effect sources remain distinguishable');
  const actorName=await declarationResult('actor');
  assert.equal(actorName.result.lines.length,2,'Identical declared names by different native players remain distinguishable');
  const orderedNames=await declarationResult('order');
  assert.equal(orderedNames.result.lines.length,2,'The ordered declaration history is retained rather than an unordered set of names');
  assert.deepEqual(orderedNames.result.lines.map(line=>line.decisions.filter(d=>d.promptType===142).map(d=>d.response.card)).sort(),[[10,20],[20,10]]);
  for(const mode of ['race','attribute','number']){
    const declared=await declarationResult(mode);
    assert.equal(declared.result.lines.length,2,'Different '+mode+' declarations are not silently collapsed by a queried field');
  }
  const numberValues=await declarationResult('number-value');
  assert.equal(numberValues.result.lines.length,2,'The same ANNOUNCE_NUMBER option index with different actual values remains distinguishable');
  assert(numberValues.result.lines.every(line=>line.decisions.find(d=>d.promptType===143).response.value===0));
  const highName=structuredClone(declaredCards.result.lines.find(line=>line.decisions.some(d=>d.promptType===142&&d.response.card===20)));
  highName.searchLimits.maxChoices=1;
  assert.equal(decisions.enumerate(runtimeTools.decode(highName.decisions.find(d=>d.promptType===142).prompt),{...decisions.prepareAnnouncementOptions(declaredCards.model.runtimeOptions.cardDataMap,sdk),maxChoices:1}).choices[0].response.card,10);
  assert.equal((await search.replay(highName,{runtimeOptions:declaredCards.model.runtimeOptions},deps(declaredCards.model))).pass,true,'Replay validates an actual name independently of a current enumeration cap');
  const outsideFilter=structuredClone(placedName.result.lines[0]),outsideIndex=outsideFilter.decisions.findIndex(d=>d.promptType===142);
  outsideFilter.decisions[outsideIndex].response.card=20;outsideFilter.transcript.responses[outsideIndex].card=20;outsideFilter.actions=outsideFilter.decisions;
  await assert.rejects(()=>search.replay(outsideFilter,{runtimeOptions:placedName.model.runtimeOptions},deps(placedName.model)),e=>e.code==='SEARCH_DECISIONS_MISMATCH','Exact-name membership cannot bypass the native opcode filter');
  const repeatedName=await declarationResult('repeated-name');
  let memberships=0;
  const rejectsSecond={...decisions,matchAnnouncement(...args){memberships++;return memberships===2?{pass:false,status:'ANNOUNCEMENT_CANDIDATE_REJECTED'}:decisions.matchAnnouncement(...args);}};
  await assert.rejects(()=>search.replay(repeatedName.result.lines[0],{runtimeOptions:repeatedName.model.runtimeOptions},deps(repeatedName.model,{decisions:rejectsSecond})),e=>e.code==='SEARCH_DECISIONS_MISMATCH','A rejected declaration must not reuse the previous successful choice');
  assert.equal(memberships,2);
  const observedPriorities=[];
  const priorityModel=declarationFixture(sdk),prioritySpec=structuredClone(initialSpec);
  prioritySpec.players=[{initialHand:[20,10,20],remainingDeck:[40,30],extraDeck:[60,50]},{initialHand:[70,80,70],remainingDeck:[30,90,80],extraDeck:[100,50]}];
  priorityModel.runtimeOptions={...priorityModel.runtimeOptions,spec:prioritySpec,cardDataMap:Object.fromEntries(Array.from({length:10},(_,i)=>{const code=(i+1)*10;return[code,{code,alias:0,type:1,attribute:1,race:'1',setcodes:[]}];}))};
  const spyDecisions={...decisions,enumerate(prompt,options){if(prompt.type===142)observedPriorities.push(options.announcementPreferredCodes);return decisions.enumerate(prompt,options);}};
  const priorityResult=await search.search(request({runtimeOptions:priorityModel.runtimeOptions,limits:{maxNodes:100,maxMs:10000,maxResponses:8,maxQueue:100,maxChoices:1,maxLines:5}}),deps(priorityModel,{decisions:spyDecisions}));
  assert(priorityResult.pass,JSON.stringify(priorityResult));
  assert.deepEqual(observedPriorities,[[70,80,10,20,30,90,40,50,100,60]],'Declared groups are deduplicated and internally sorted without using private Deck order');
  assert.equal(priorityResult.lines[0].decisions.find(d=>d.promptType===142).response.card,70,'Declared identities precede unrelated lower native codes');
  assert.equal(priorityResult.coverage.candidateEnumerationComplete,false,'A priority hint never converts truncation into completeness');
  assert.equal(priorityResult.scope.announcementCandidatePriorityBasis,'DECLARED_PHYSICAL_CARD_CODES_WITHIN_NATIVE_UNIVERSE');
  assert.equal(priorityResult.scope.announcementRankingIsConditionalHeuristic,true);
  assert.equal(priorityResult.scope.bestDeclarationProven,false);
  const noPlay=fixture('no-play');
  const emptyPlays=await search.search(request(),deps(noPlay));
  assert.equal(emptyPlays.pass,false);
  assert.equal(emptyPlays.lines.length,0,'Passing or shuffling must not pad the five displayed plays');
  assert.equal(emptyPlays.stats.terminalCandidates,2);
  assert.equal(emptyPlays.stats.skippedNoPlayOutcomes,2);
  assert.equal(emptyPlays.scope.meaningfulPlayRequired,true);
  assert.equal(noPlay.stats.replayed,0,'A pass-only outcome must never be published as a verified play');
  const optionOnly=fixture('option-only');
  const procedure=await search.search(request(),deps(optionOnly));
  assert.equal(procedure.pass,false,'An isolated procedural option is not an initiated play');
  assert.equal(procedure.lines.length,0);
  assert.equal(procedure.stats.terminalCandidates,2);
  assert.equal(procedure.stats.skippedNoPlayOutcomes,2);
  assert.equal(optionOnly.stats.replayed,0);
  const line=JSON.parse(JSON.stringify(result.lines[0]));
  const verified=await search.replay(line,{runtimeOptions:request().runtimeOptions,context},deps(f));
  assert.equal(verified.pass,true);
  const tampered=JSON.parse(JSON.stringify(line));tampered.decisions[0].label='invented caption';
  await assert.rejects(()=>search.replay(tampered,{runtimeOptions:request().runtimeOptions},deps(f)),e=>e.code==='SEARCH_DECISIONS_MISMATCH');
  const wrongMetric=JSON.parse(JSON.stringify(line));wrongMetric.metrics.handCards=99;
  await assert.rejects(()=>search.replay(wrongMetric,{runtimeOptions:request().runtimeOptions},deps(f)),e=>e.code==='SEARCH_OUTCOME_MISMATCH');
  await assert.rejects(()=>search.replay(line,{runtimeOptions:request().runtimeOptions,context:{...context,format:'ocg'}},deps(f)),e=>e.code==='SEARCH_CONTEXT_MISMATCH');

  const retry=fixture('retry');
  const rejected=await search.search(request(),deps(retry));
  assert.equal(rejected.pass,true);assert.equal(rejected.stats.rejectedNativeResponses,1);
  assert.equal(rejected.coverage.gapCount,0,'Native RETRY is an invalid branch, not fabricated support');
  assert.equal(retry.stats.created,retry.stats.destroyed);
  const missing=fixture('missing-script');
  const partial=await search.search(request(),deps(missing));
  assert.equal(partial.pass,true);assert.equal(partial.lines.length,1);
  assert.equal(partial.status,'VERIFIED_LIMITED_LINES');
  assert(partial.coverage.gaps.some(g=>g.code==='MISSING_SCRIPT'));
  assert.equal(partial.coverage.candidateEnumerationComplete,false);
  const unknown=fixture('unsupported-root');
  const unsupported=await search.search(request(),deps(unknown));
  assert.equal(unsupported.pass,false);assert.equal(unsupported.lines.length,0);
  assert(unsupported.coverage.gaps.some(g=>g.code==='UNSUPPORTED_PROMPT'));

  const optional=fixture('opponent-chain');
  const policy=await search.search(request(),deps(optional));
  assert.equal(policy.pass,true);
  assert.equal(policy.lines[0].decisions[1].opponentPolicyApplied,true);
  const forced=fixture('opponent-forced');
  const unresolved=await search.search(request(),deps(forced));
  assert.equal(unresolved.pass,false);
  assert(unresolved.coverage.gaps.some(g=>g.code==='OPPONENT_DECISION_REQUIRED'));
  const undeclared=await search.search(request({opponentPolicy:undefined}),deps(f));
  assert.equal(undeclared.status,'OPPONENT_POLICY_REQUIRED');
  const invalidPerspective=await search.search(request({perspective:2}),deps(f));
  assert.equal(invalidPerspective.status,'SEARCH_PERSPECTIVE_UNSUPPORTED');
  const second=secondFixture();
  const secondResult=await search.search(request({perspective:1,goal:'damage'}),deps(second));
  assert.equal(secondResult.pass,true);
  assert.equal(secondResult.lines.length,2);
  assert.equal(secondResult.lines[0].perspective,1);
  assert.equal(secondResult.lines[0].firstOwnTurn,2);
  assert.equal(secondResult.lines[0].decisions[0].warmupPolicyApplied,true);
  assert.deepEqual(secondResult.lines[0].decisions[0].response,{type:1,action:7,index:null});
  assert.equal(secondResult.lines[0].metrics.handCards,6,'The selected player is player1, including the real-shaped initial draw');
  assert.equal(secondResult.lines[0].metrics.ownLP,7300);
  assert.equal(secondResult.lines[0].metrics.visibleAttack,2000,'Never rank the rival 5500 ATK as the selected player field');
  assert.equal(secondResult.lines[0].metrics.damageToOpponent,400,'Player1 damage must target native player0');
  assert.equal(secondResult.lines[0].snapshots.at(-1).turn.number,3);
  assert.equal(secondResult.scope.adversarialRobustnessProven,false);
  assert.equal(second.stats.created,second.stats.destroyed);
  const changedWarmup=structuredClone(secondResult.lines[0]);delete changedWarmup.decisions[0].warmupPolicyApplied;
  await assert.rejects(()=>search.replay(changedWarmup,{runtimeOptions:request().runtimeOptions},deps(second)),e=>e.code==='SEARCH_DECISIONS_MISMATCH');
  const changedPerspective=structuredClone(secondResult.lines[0]);changedPerspective.perspective=0;
  await assert.rejects(()=>search.replay(changedPerspective,{runtimeOptions:request().runtimeOptions},deps(second)),e=>e.code==='SEARCH_DECLARATION_MISMATCH');
  const forcedWarmup=await search.search(request({perspective:1}),deps(secondFixture('forced-warmup')));
  assert.equal(forcedWarmup.pass,false);
  assert(forcedWarmup.coverage.gaps.some(g=>g.code==='WARMUP_DECISION_REQUIRED'),'Never guess a forced warmup decision');
  const explored=await search.search(request({opponentPolicy:'explore-declared'}),deps(fixture('opponent-forced')));
  assert.equal(explored.pass,true,'Declared exploration can follow a forced native rival choice');
  assert.equal(explored.lines[0].decisions[1].opponentExplorationApplied,true);
  assert.equal(explored.lines[0].decisions[1].response.index,0);
  assert.equal(explored.scope.conditionalOnOpponentChoices,true);
  assert.equal(explored.scope.adversarialRobustnessProven,false,'Enumerating scenarios is not minimax');

  for(const mode of [{},{beforeOwnPlay:true},{perspective:1}]){
    const model=rivalTurnFixture(mode),perspective=mode.perspective||0,rival=1-perspective;
    const fair=await search.search(request({perspective,ownTurns:2,context:{...context,nativeOwnTurns:2},opponentPolicy:'explore-declared',limits:{maxNodes:24,maxMs:10000,maxResponses:8,maxQueue:200,maxChoices:128,maxWork:10000,maxLines:5}}),deps(model));
    assert.equal(fair.pass,true,JSON.stringify(fair));
    const rivalActions=fair.lines.map(line=>line.decisions.find(d=>d.player===rival&&d.promptType===11&&!d.warmupPolicyApplied)?.response.action).sort((a,b)=>a-b);
    assert.deepEqual(rivalActions,[0,7],'A wide rival continuation must not starve the other real command within the same fixed node budget');
    assert(fair.coverage.stopReasons.includes('max-nodes'));
    assert.equal(fair.coverage.candidateEnumerationComplete,false);
    assert.equal(fair.scope.conditionalOnOpponentChoices,true);
    assert.equal(fair.scope.adversarialRobustnessProven,false);
    assert.equal(fair.stats.replayRejectedLines,0);
    assert(fair.lines.every(line=>line.replay.pass));
    assert.equal(model.stats.created,model.stats.destroyed);
    assert.equal(model.stats.replayed,fair.lines.length);
    if(mode.beforeOwnPlay){
      const summoned=fair.lines.find(line=>line.decisions.some(d=>d.player===rival&&d.promptType===11&&d.response.action===0));
      assert(summoned.decisions.findIndex(d=>d.player===rival&&d.response.action===0)<summoned.decisions.findIndex(d=>d.player===perspective&&d.promptType===16&&d.response.index===0),'Rival command buckets also apply before the first meaningful own play');
    }
    if(perspective===1){
      assert(model.stats.warmupResponses.length>0);
      assert(model.stats.warmupResponses.every(response=>response.action===7));
      assert(fair.lines.every(line=>line.decisions[0].warmupPolicyApplied===true&&line.decisions[0].response.action===7),'The first-turn warmup remains a declared pass, not a rival command branch');
    }
  }

  const limited=await search.search(request({limits:{maxNodes:1,maxMs:1000}}),deps(f));
  assert.equal(limited.pass,false);assert(limited.coverage.stopReasons.includes('max-nodes'));
  assert.equal(limited.coverage.candidateEnumerationComplete,false);
  const maxDepth=await search.search(request({limits:{maxResponses:1,maxMs:1000}}),deps(f));
  assert.equal(maxDepth.pass,false);assert(maxDepth.coverage.stopReasons.includes('max-responses'));
  const maxQueue=await search.search(request({limits:{maxQueue:1,maxMs:1000}}),deps(f));
  assert.equal(maxQueue.lines.length,1);assert(maxQueue.coverage.stopReasons.includes('max-queue'));
  const maxChoices=await search.search(request({limits:{maxChoices:1,maxMs:1000}}),deps(f));
  assert.equal(maxChoices.lines.length,1);assert(maxChoices.coverage.stopReasons.includes('enumeration:max-choices'));
  let clock=0;
  const timed=await search.search(request({limits:{maxMs:1}}),deps(f,{now:()=>clock++}));
  assert.equal(timed.pass,false);assert(timed.coverage.stopReasons.includes('max-ms-search'));
  const controller=new AbortController();
  const cancelled=await search.search(request({signal:controller.signal,onProgress(){controller.abort();}}),deps(f));
  assert.equal(cancelled.status,'CANCELLED');assert.equal(cancelled.lines.length,0);
  const badReplay=fixture('bad-replay');
  const unverified=await search.search(request(),deps(badReplay));
  assert.equal(unverified.pass,false);assert.equal(unverified.lines.length,0);assert.equal(unverified.stats.replayRejectedLines,2);
  assert(unverified.coverage.gaps.some(g=>g.code==='REPLAY_MISMATCH'));
  console.log('universal_core_search: prefix-history exploration, fresh replay, explicit gaps/policy/limits and cleanup passed');
})().catch(cause=>{console.error(cause);process.exitCode=1;});

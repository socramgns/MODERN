/* Finite, fully declared native AND/OR exploration. Every node recreates its
 * complete physical duel and response history; observed queries are never
 * transposition keys. Incomplete children are unknown, not proof bounds. */
(function(root,factory){
 'use strict';var api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.YGOUniversalCoreAdversarial=api;
})(typeof window!=='undefined'?window:typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 var VERSION='ygo-native-adversarial/v1',SEARCH='ygo-universal-core-search/v1';
 var FIRST='FIRST_OWN_TURN_BOUNDARY_OBSERVATION',HISTORY='OWN_TURNS_AFTER_VERIFIED_HISTORY';
 var DEFAULTS={maxNodes:160,maxResponses:32,maxMs:6000,maxChoices:256,maxWork:10000,maxQueue:1000,maxLines:1};
 function fault(code,message){return Object.assign(new Error(message||code),{code:code});}
 function object(value){return value&&typeof value==='object'&&!Array.isArray(value);}
 function limitsOf(value){
  value=value||{};var out={};
  for(var key of Object.keys(DEFAULTS)){
   var n=value[key]===undefined?DEFAULTS[key]:value[key],max=key==='maxMs'?120000:key==='maxResponses'?256:key==='maxLines'?5:key==='maxNodes'||key==='maxQueue'?10000:100000;
   if(!Number.isSafeInteger(n)||n<1||n>max)throw fault('INVALID_SEARCH_LIMIT',key);out[key]=n;
  }return out;
 }
 function historyApi(deps){
  var H=deps.history||(typeof globalThis!=='undefined'&&globalThis.YGOUniversalCoreHistory);
  if(!H&&typeof require==='function')H=require('./universal-core-history.js');
  if(!H||['prepare','apply','decisions'].some(function(k){return typeof H[k]!=='function';}))throw fault('SEARCH_HISTORY_DEPENDENCY_REQUIRED');return H;
 }
 function meaningful(d,p){
  if(d.player!==p||d.historyApplied||d.warmupPolicyApplied)return false;var r=d.response||{};
  return d.promptType===11&&r.type===1&&Number.isInteger(r.action)&&r.action>=0&&r.action<=5||d.promptType===10&&r.type===0&&(r.action===0||r.action===1)||d.promptType===12&&r.type===2&&r.yes===true||d.promptType===13&&r.type===3&&r.yes===true||d.promptType===16&&r.type===8&&Number.isInteger(r.index)&&r.index>=0;
 }
 function optional(prompt){
  if(prompt.type===16&&prompt.forced===false)return{response:{type:8,index:null},label:'Opponent does not chain (declared policy)',selectionRefs:[],player:prompt.player,opponentPolicyApplied:true};
  if(prompt.type===12)return{response:{type:2,yes:false},label:'Opponent declines optional effect (declared policy)',selectionRefs:[],player:prompt.player,opponentPolicyApplied:true};
  throw fault('WARMUP_DECISION_REQUIRED');
 }
 function warmup(snapshot){
  var p=snapshot.pendingPrompt,c;
  if(p.type===11&&p.player===0&&snapshot.turn.player===0&&p.to_ep===true)c={response:{type:1,action:7,index:null},label:'Opponent passes the first turn (declared warmup)',selectionRefs:[],player:0,opponentPolicyApplied:true};
  else if(p.type===10&&p.player===0&&snapshot.turn.player===0&&p.to_ep===true)c={response:{type:0,action:3,index:null},label:'Opponent ends the battle phase (declared warmup)',selectionRefs:[],player:0,opponentPolicyApplied:true};
  else c=optional(p);
  if(p.type===12||p.type===16)c=Object.assign({},c,{label:'Optional response declined during the recorded first-turn warmup',opponentPolicyApplied:p.player===0});
  return Object.assign({},c,{warmupPolicyApplied:true});
 }
 function decision(prompt,choice,index,R){
  var d={type:'NATIVE_RESPONSE',index:index,player:prompt.player,promptType:prompt.type,prompt:prompt,response:choice.response,label:choice.label,selectionRefs:choice.selectionRefs||[],opponentPolicyApplied:choice.opponentPolicyApplied===true};
  if(choice.warmupPolicyApplied===true)d.warmupPolicyApplied=true;
  if(choice.opponentExplorationApplied===true)d.opponentExplorationApplied=true;
  return R.encode(d);
 }
 function clock(snapshot,transcript,perspective,history){
  if(!history)return null;
  var entries=transcript.messages.filter(function(m){return m.type===40;});
  if(!entries.length||entries.some(function(m){return m.player!==0&&m.player!==1;})||snapshot.turn?.number!==entries.length||snapshot.turn?.player!==entries[entries.length-1].player)throw fault('SEARCH_TURN_CLOCK_MISSING');
  var own=[];entries.forEach(function(m,i){if(m.player===perspective&&i+1>=history.descriptor.resumeTurnNumber)own.push(i+1);});
  return{firstOwnTurnNumber:own[0]||null,lastOwnTurnNumber:own[0]||null,observedOwnTurnsStarted:own.length,boundaryReached:own.length>0&&entries.length>own[0]};
 }
 function terminal(snapshot,perspective,history,nativeClock){
  if(snapshot.status==='ENDED')return'DUEL_ENDED';
  if(history)return nativeClock.boundaryReached?HISTORY:null;
  return snapshot.turn&&snapshot.turn.number>perspective+1?FIRST:null;
 }
 function outcome(transcript,perspective,history){
  var wins=(transcript.messages||[]).slice(history?.descriptor.messageCount||0).filter(function(m){return m.type===5;});
  if(wins.some(function(m){return m.player===perspective;}))return 1;
  if(wins.some(function(m){return m.player===1-perspective;}))return-1;
  return 0;
 }
 function utility(metrics,goal,nativeOutcome){
  return goal==='damage'?[nativeOutcome,metrics.damageToOpponent,metrics.opponentLPReduction||0,metrics.visibleAttack,metrics.handAndFieldCards,metrics.ownLP||0,-metrics.responses]:[nativeOutcome,metrics.handAndFieldCards,metrics.visibleAttack,metrics.handCards,metrics.ownLP||0,-metrics.responses];
 }
 function compare(a,b){for(var i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]>b[i]?1:-1;return 0;}
 async function search(request,deps){
  request=request||{};var now=deps?.now||Date.now,started=now(),exploreStarted=started,R,S,H,history=null,historyDecisions=[],limits,declared,configured;
  var stats={nodes:0,terminalNodes:0,rejectedNativeResponses:0,unknownNodes:0,verifiedLines:0,freshPrincipalReplays:0,elapsedMs:0,verificationMs:0};
  var coverage={candidateEnumerationComplete:true,exploredFrontierExhausted:false,completeDeclaredTree:false,scopedMinimaxProven:false,globalOptimalityProven:false,universalCoverageProven:false,exhaustiveNativeCertificate:false,stopReasons:[],gaps:[],gapCount:0,stateDeduplication:'NONE_PREFIX_HISTORY_PRESERVED',internalStateFullyObservable:false};
  var tree={schema:VERSION,rootId:null,nodes:[],complete:false,principalVariationNodeIds:[],value:null,valueIsProofBound:false},pending=0;
  function cancel(){if(request.signal?.aborted||request.shouldCancel?.())throw fault('CANCELLED');}
  function stop(reason){coverage.candidateEnumerationComplete=false;if(!coverage.stopReasons.includes(reason))coverage.stopReasons.push(reason);}
  function gap(code,detail){coverage.candidateEnumerationComplete=false;coverage.gapCount++;if(coverage.gaps.length<64)coverage.gaps.push({code:code,detail:String(detail||code)});}
  function budget(){if(stats.nodes>=limits.maxNodes)return'max-nodes';if(now()-exploreStarted>=limits.maxMs)return'max-ms-search';return null;}
  function scope(){return{schema:VERSION,analysisMode:'DECLARED_FINITE_MINIMAX',perspective:declared?.perspective??null,goal:declared?.goal??null,ownTurns:1,horizon:history?HISTORY:FIRST,opponentPolicy:'explore-declared',evaluation:'PERFECT_INFORMATION_NATIVE_MINIMAX',utility:declared?.goal==='damage'?['nativeOutcomeScore','damageToOpponent','opponentLPReduction','visibleAttack','handAndFieldCards','ownLP','negativeResponses']:['nativeOutcomeScore','handAndFieldCards','visibleAttack','handCards','ownLP','negativeResponses'],nativeOutcomeScore:{ownWin:1,rivalWin:-1,otherwise:0},utilityComparedLexicographically:true,declaredTreeComplete:tree.complete,scopedMinimaxProven:coverage.scopedMinimaxProven,conditionalOnOpponentChoices:!coverage.scopedMinimaxProven,adversarialRobustnessProven:false,hiddenInformationPolicySupported:false,globalOptimalityProven:false,competitiveProvisional:true,maxResults:1,opponentFullyDeclared:!!declared,startsFromVerifiedNativeHistory:!!history,historyResponseCount:history?.responseCount||0,historyPreservesNativeUsageAndPendingEffects:!!history,damageIncludesPriorHistory:false,assumptions:['Both physical decks, initial hands, remaining orders and seed are explicitly declared.','Own responses maximize and rival responses minimize the declared observed utility.','Every enumerated response is tried through a fresh native response-prefix replay; no queried state is merged.','Incomplete trees yield observed principal variations, never a worst-case guarantee or proof bound.','The horizon ends at the first native pause after one own turn; automatic native actions may already have occurred.','The native first turn is passed under the existing declared warmup policy when starting second without a verified history.','A pass-only optimum is retained in the analysis tree and is never displayed as an invented combo.'],timing:'maxMs bounds tree exploration; prior-history validation and fresh principal replay are additional.'};}
  function failed(cause){stats.elapsedMs=Math.max(0,now()-started);return{pass:false,status:cause.code||'ADVERSARIAL_SEARCH_FAILED',issues:[String(cause.message||cause)],lines:[],stats:stats,coverage:coverage,tree:tree,scope:scope()};}
  try{
   if(!deps||!deps.runtime||!deps.decisions||!deps.search||typeof deps.decisions.enumerate!=='function'||typeof deps.search.replay!=='function'||typeof deps.search.observedMetrics!=='function')throw fault('ADVERSARIAL_DEPENDENCIES_REQUIRED');
   R=deps.runtime;S=deps.search;
   if(['create','replay','encode','decode','stableStringify'].some(function(k){return typeof R[k]!=='function';}))throw fault('ADVERSARIAL_DEPENDENCIES_REQUIRED');
   cancel();limits=limitsOf(request.limits);
   if(request.ownTurns!==undefined&&request.ownTurns!==1||request.context?.nativeOwnTurns!==undefined&&request.context.nativeOwnTurns!==1)throw fault('ADVERSARIAL_ONE_OWN_TURN_REQUIRED');
   if(request.perspective!==0&&request.perspective!==1)throw fault('SEARCH_PERSPECTIVE_UNSUPPORTED');
   if(request.goal!=='resources'&&request.goal!=='damage')throw fault('SEARCH_GOAL_UNSUPPORTED');
   if(request.opponentPolicy!=='explore-declared'||request.opponentDeclared!==true)throw fault('ADVERSARIAL_DECLARED_OPPONENT_REQUIRED');
   if(!object(request.context)||!object(request.runtimeOptions)||!object(request.runtimeOptions.spec)||!object(request.runtimeOptions.binding))throw fault('SEARCH_RUNTIME_OPTIONS_REQUIRED');
   var initial=request.runtimeOptions.spec,opponent=initial.players?.[1-request.perspective];
   if(!opponent||!Array.isArray(opponent.initialHand)||!Array.isArray(opponent.remainingDeck)||!Array.isArray(opponent.extraDeck)||opponent.initialHand.length+opponent.remainingDeck.length===0)throw fault('ADVERSARIAL_DECLARED_OPPONENT_REQUIRED');
   if(Array.isArray(initial.setupPlacements)&&initial.setupPlacements.length)throw fault('ADVERSARIAL_UNVERIFIED_SETUP_REJECTED');
   if(request.history!==undefined&&request.history!==null){H=historyApi(deps);history=await H.prepare(request.history,{runtimeOptions:request.runtimeOptions,signal:request.signal,shouldCancel:request.shouldCancel},deps);historyDecisions=H.decisions(history);stats.historyResponseCount=history.responseCount;}
   declared=R.decode(R.encode({schema:SEARCH,perspective:request.perspective,horizon:history?HISTORY:FIRST,goal:request.goal,opponentPolicy:'explore-declared',context:request.context}));
   if(history)Object.assign(declared,{ownTurns:1,turnCounting:'NATIVE_NEW_TURN_MESSAGES_PER_PLAYER',verifiedHistory:history.descriptor});
   configured=Object.assign({},request.runtimeOptions,{spec:Object.assign({},initial,{searchDeclaration:declared})});delete configured.readyCore;delete configured.transcript;
   var announcements=typeof deps.decisions.prepareAnnouncementOptions==='function'?deps.decisions.prepareAnnouncementOptions(configured.cardDataMap,configured.sdk):{announcementContext:{cardDataMap:configured.cardDataMap,sdk:configured.sdk},cardPoolComplete:true};
   var enumOptions=Object.assign({maxChoices:limits.maxChoices,maxWork:limits.maxWork},announcements),yieldControl=deps.yieldControl||function(){return new Promise(function(resolve){setTimeout(resolve,0);});};
   function enumeration(snapshot){
    if(!snapshot.pendingPrompt)throw fault('UNSUPPORTED_PROMPT');
    if(!history&&declared.perspective===1&&snapshot.turn?.number<2)return{choices:[warmup(snapshot)],complete:true,warmup:true};
    var e=deps.decisions.enumerate(snapshot.pendingPrompt,enumOptions);
    if(e.unsupportedPrompt)throw fault('UNSUPPORTED_PROMPT',JSON.stringify(e.unsupportedPrompt));
    if(!Array.isArray(e.choices)||!e.choices.length)throw fault('NO_PROTOCOL_CANDIDATES');
    if(snapshot.pendingPrompt.player!==declared.perspective)e=Object.assign({},e,{choices:e.choices.map(function(c){return Object.assign({},c,{opponentExplorationApplied:true});})});return e;
   }
   function lineOf(snapshot,transcript,prefix,nativeClock,reason){
    var all=historyDecisions.concat(prefix),metrics=S.observedMetrics(snapshot,R.decode(transcript),declared.perspective,history),line={schema:SEARCH,binding:R.encode(configured.binding),context:declared.context,perspective:declared.perspective,firstOwnTurn:declared.perspective+1,goal:declared.goal,opponentPolicy:'explore-declared',horizon:declared.horizon,searchLimits:limits,terminalReason:reason,transcript:transcript,snapshots:transcript.snapshots,decisions:all,actions:all,metrics:metrics,discoveryIndex:stats.terminalNodes};
    if(history)Object.assign(line,{ownTurns:1,turnCounting:declared.turnCounting,firstOwnTurn:nativeClock.firstOwnTurnNumber,lastOwnTurnNumber:nativeClock.lastOwnTurnNumber,observedOwnTurnsStarted:nativeClock.observedOwnTurnsStarted,verifiedHistory:history.descriptor,historyResponseCount:history.responseCount});return line;
   }
   async function visit(prefix,parentId,response,expectedParent){
    cancel();var reason=budget();if(reason){stop(reason);return{id:null,complete:false,best:null};}
    var node={id:tree.nodes.length,parentId:parentId,depth:prefix.length,response:response||null,status:'UNKNOWN',complete:false,children:[],selectedChild:null,value:null,candidateCount:0,visitedChoices:0,unexploredChoices:0,enumerationComplete:false};
    tree.nodes.push(node);stats.nodes++;var instance,snapshot,transcript,e,nativeClock,replayIndex=-1;
    try{
     instance=await R.create(configured);cancel();snapshot=await instance.start();
     if(snapshot.turn?.player!==0||snapshot.turn?.number!==1)throw fault('FIRST_PLAYER_TURN_REQUIRED');
     if(history)snapshot=await H.apply(history,instance,{snapshot:snapshot,signal:request.signal,shouldCancel:request.shouldCancel});
     for(var i=0;i<prefix.length;i++){
      cancel();if(i===prefix.length-1&&expectedParent!==undefined&&R.stableStringify(instance.getTranscript())!==expectedParent)throw fault('ADVERSARIAL_PREFIX_EVIDENCE_MISMATCH');
      if(R.stableStringify(R.encode(snapshot.pendingPrompt))!==R.stableStringify(prefix[i].prompt))throw fault('PREFIX_REPLAY_MISMATCH');
      replayIndex=i;snapshot=await instance.respond(R.decode(prefix[i].response));
     }
     cancel();transcript=instance.getTranscript();nativeClock=clock(snapshot,transcript,declared.perspective,history);reason=terminal(snapshot,declared.perspective,history,nativeClock);
     node.turn=R.encode(snapshot.turn??null);node.phase=R.encode(snapshot.phase??null);node.actor=snapshot.pendingPrompt?.player??null;node.promptType=snapshot.pendingPrompt?.type??null;
     if(reason){
      stats.terminalNodes++;var line=lineOf(snapshot,transcript,prefix,nativeClock,reason),value=utility(line.metrics,declared.goal,outcome(R.decode(transcript),declared.perspective,history));
      Object.assign(node,{status:'TERMINAL',complete:true,enumerationComplete:true,terminalReason:reason,metrics:line.metrics,value:value,meaningfulOwnPlay:prefix.some(function(d){return meaningful(d,declared.perspective);})});
      return{id:node.id,complete:true,best:{line:line,value:value,nodeId:node.id,meaningful:node.meaningfulOwnPlay}};
     }
     if(prefix.length>=limits.maxResponses){stop('max-responses');node.reason='max-responses';stats.unknownNodes++;return{id:node.id,complete:false,best:null};}
     e=enumeration(snapshot);node.enumerationComplete=e.complete===true;node.candidateCount=e.choices.length;node.role=e.warmup?'DECLARED_WARMUP':snapshot.pendingPrompt.player===declared.perspective?'MAX':'MIN';
     if(!node.enumerationComplete){stop('incomplete-enumeration');for(var why of e.stopReasons||[])stop('enumeration:'+why);}
    }catch(cause){
     if(cause.code==='CANCELLED')throw cause;
     if(cause.code==='MSG_RETRY'&&prefix.length>0&&replayIndex===prefix.length-1){stats.rejectedNativeResponses++;Object.assign(node,{status:'NATIVE_REJECTED_RESPONSE',complete:true,enumerationComplete:true});return{id:node.id,complete:true,best:null,rejected:true};}
     gap(cause.code||'CORE_FAILURE',String(cause.message||cause));node.reason=cause.code||'CORE_FAILURE';stats.unknownNodes++;return{id:node.id,complete:false,best:null};
    }finally{if(instance)await instance.destroy();}
    var best=null,complete=node.enumerationComplete,allowed=Math.min(e.choices.length,Math.max(0,limits.maxQueue-pending)),choices=e.choices.slice(0,allowed);
    if(allowed<e.choices.length){stop('max-queue');complete=false;}pending+=choices.length;
    var parentEvidence=R.stableStringify(transcript),visited=0;
    try{
     for(var c of choices){
      cancel();reason=budget();if(reason){stop(reason);complete=false;break;}
      pending--;visited++;var d=decision(snapshot.pendingPrompt,c,prefix.length+historyDecisions.length,R),child=await visit(prefix.concat([d]),node.id,R.encode(c.response),parentEvidence);
      if(child.id!==null)node.children.push(child.id);node.visitedChoices++;
      if(!child.complete)complete=false;
      if(child.best&&(!best||compare(child.best.value,best.value)*(node.role==='MIN'?-1:1)>0)){best=child.best;node.selectedChild=child.id;}
      if(typeof request.onProgress==='function')request.onProgress({nodes:stats.nodes,terminalNodes:stats.terminalNodes,unknownNodes:stats.unknownNodes,pending:pending});await yieldControl();
     }
    }finally{pending-=choices.length-visited;}
    node.unexploredChoices=node.candidateCount-node.visitedChoices;
    if(node.unexploredChoices)complete=false;
    if(!best){complete=false;gap('NO_NATIVE_TERMINAL_CONTINUATION','No terminal value was observed below node '+node.id);}
    Object.assign(node,{complete:complete,status:complete?'EVALUATED':'PARTIAL',value:best?best.value:null});
    return{id:node.id,complete:complete,best:best};
   }
   exploreStarted=now();var result=await visit([],null,null),root=result.id===null?null:tree.nodes[result.id];tree.rootId=result.id;tree.complete=result.complete&&!!result.best;tree.value=result.best?.value||null;
   coverage.completeDeclaredTree=tree.complete;coverage.exploredFrontierExhausted=tree.complete;cancel();
   var lines=[],proof=null,verificationStart=now();
   if(result.best){
    var principal=result.best.line;
    if(result.best.meaningful){proof=await S.replay(principal,{runtimeOptions:request.runtimeOptions,context:declared.context,history:request.history,signal:request.signal,shouldCancel:request.shouldCancel},deps);cancel();principal.replay=proof;lines=[principal];stats.verifiedLines=1;}
    else{
     var replayOptions=Object.assign({},configured);delete replayOptions.readyCore;
     proof=await R.replay(replayOptions,principal.transcript);cancel();
     if(proof.matches!==true||R.stableStringify(S.observedMetrics(proof.snapshot,R.decode(proof.transcript),declared.perspective,history))!==R.stableStringify(principal.metrics))throw fault('ADVERSARIAL_PRINCIPAL_REPLAY_MISMATCH');
    }
    if(proof.pass===false||proof.matches!==true)throw fault('ADVERSARIAL_PRINCIPAL_REPLAY_MISMATCH');stats.freshPrincipalReplays=1;
    var at=root;while(at){tree.principalVariationNodeIds.push(at.id);if(at.selectedChild===null)break;at=tree.nodes[at.selectedChild];}
   }
   stats.verificationMs=Math.max(0,now()-verificationStart);stats.elapsedMs=Math.max(0,now()-started);coverage.scopedMinimaxProven=tree.complete&&stats.freshPrincipalReplays===1;tree.valueIsProofBound=coverage.scopedMinimaxProven;
   if(lines.length)lines[0].adversarialEvaluation={schema:VERSION,treeRootId:tree.rootId,principalTerminalNodeId:result.best.nodeId,completeDeclaredTree:tree.complete,scopedMinimaxProven:coverage.scopedMinimaxProven,value:tree.value,valueIsProofBound:tree.valueIsProofBound,hiddenInformationPolicySupported:false};
   return{pass:!!result.best&&stats.freshPrincipalReplays===1,status:!result.best?'ADVERSARIAL_NO_TERMINAL_VALUE':!lines.length?tree.complete?'ADVERSARIAL_PASS_ONLY_VALUE':'ADVERSARIAL_PARTIAL_PASS_ONLY_VALUE':tree.complete?'VERIFIED_DECLARED_MINIMAX':'VERIFIED_PARTIAL_ADVERSARIAL_LINE',issues:coverage.gaps.map(function(g){return g.code+': '+g.detail;}),lines:lines,candidateCount:lines.length,stats:stats,coverage:coverage,tree:tree,scope:scope()};
  }catch(cause){if(cause.code==='CANCELLED'){coverage.scopedMinimaxProven=false;tree.valueIsProofBound=false;}else gap(cause.code||'ADVERSARIAL_SEARCH_FAILED',cause.message);return failed(cause);}
 }
 return Object.freeze({version:VERSION,search:search});
});

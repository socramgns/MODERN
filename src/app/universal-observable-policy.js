/* Evaluate fixed observable policies on explicit alternative native worlds.
 * Private rival state is used by the core, never by the own-action resolver.
 * This does not synthesize a policy or infer an opponent population. */
(function(root,factory){'use strict';var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.YGOUniversalObservablePolicy=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 var POLICY='ygo-native-observable-policy/v1',VERSION='ygo-native-observable-policy-evaluation/v1',OBS='ygo-native-public-observation/v1',SEARCH='ygo-universal-core-search/v1';
 var FIRST='FIRST_OWN_TURN_BOUNDARY_OBSERVATION',HISTORY='OWN_TURNS_AFTER_VERIFIED_HISTORY';
 var ALLOWED=new Set([10,11,12,13,14,16,18,19,24,132,140,141,142,143]);
 var DEFAULTS={maxNodes:320,maxResponses:48,maxMs:30000,maxChoices:256,maxWork:10000,maxQueue:2000,maxLines:5};
 var copy=x=>structuredClone(x),object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 function fault(code,detail){return Object.assign(new Error(detail||code),{code});}
 function requireThat(value,code,detail){if(!value)throw fault(code,detail);}
 function stable(value){
  var seen=new Set(),nodes=0;
  function visit(x,depth=0){
   requireThat(++nodes<=1000000&&depth<=64,'POLICY_JSON_SIZE_LIMIT');
   if(x===null||typeof x==='boolean'||typeof x==='string')return x;
   if(typeof x==='number'&&Number.isFinite(x))return x;
   requireThat(x&&typeof x==='object'&&!seen.has(x),'POLICY_JSON_INVALID');seen.add(x);
   requireThat(Array.isArray(x)||Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null,'POLICY_JSON_INVALID');
   var out=Array.isArray(x)?x.map(v=>visit(v,depth+1)):Object.fromEntries(Object.keys(x).sort().map(k=>{requireThat(!['__proto__','constructor','prototype'].includes(k),'POLICY_UNSAFE_KEY');return[k,visit(x[k],depth+1)];}));seen.delete(x);return out;
  }return JSON.stringify(visit(value));
 }
 function number(x){return typeof x==='number'&&Number.isFinite(x)?x:null;}
 function visible(card,controller,location,perspective){return controller===perspective||location===16||[4,8,32].includes(location)&&typeof card?.position==='number'&&(card.position&5)!==0;}
 function cardView(card,controller,location,perspective,index){
  if(!card)return null;
  if([1,2,64].includes(location)&&controller!==perspective||location===1)return{hidden:true};
  var out={controller,location,sequence:number(card.sequence??index),position:number(card.position)};
  if(visible(card,controller,location,perspective)){
   for(var key of ['code','attack','defense','level','rank','lscale','rscale','link_marker'])if(Number.isFinite(card[key]))out[key]=card[key];
   if(Array.isArray(card.overlayCards))out.materialCount=card.overlayCards.length;
  }else out.hidden=true;
  return out;
 }
 function observation(snapshot,perspective,includePrompt=true){
  requireThat(object(snapshot)&&[0,1].includes(perspective)&&Array.isArray(snapshot.zones),'POLICY_OBSERVATION_INVALID');
  var zones=snapshot.zones.map(z=>{
   requireThat([0,1].includes(z.controller)&&Number.isSafeInteger(z.location)&&Array.isArray(z.cards),'POLICY_OBSERVATION_INVALID');
   var cards=z.cards.filter(Boolean),hidden=z.location===1||z.controller!==perspective&&[2,64].includes(z.location);
   if(hidden)return{controller:z.controller,location:z.location,count:cards.length};
   return{controller:z.controller,location:z.location,cards:z.cards.map((card,index)=>cardView(card,z.controller,z.location,perspective,index))};
  }).sort((a,b)=>a.controller-b.controller||a.location-b.location);
  var result={schema:OBS,perspective,turn:{number:number(snapshot.turn?.number),player:number(snapshot.turn?.player)},phase:number(snapshot.phase),lp:[number(snapshot.field?.players?.[0]?.lp),number(snapshot.field?.players?.[1]?.lp)],zones};
  if(includePrompt){var prompt=snapshot.pendingPrompt;result.prompt=prompt?{type:number(prompt.type),player:number(prompt.player)}:null;}
  return result;
 }
 function reference(ref,snapshot,perspective){
  var out={source:typeof ref.source==='string'?ref.source:null,controller:number(ref.controller),location:number(ref.location)};
  var own=ref.controller===perspective,field=ref.location===4||ref.location===8;
  if(own||field)out.sequence=number(ref.sequence);
  var zone=snapshot.zones.find(z=>z.controller===ref.controller&&z.location===ref.location),card=zone?.cards?.[ref.sequence];
  if(own||card&&visible(card,ref.controller,ref.location,perspective))out.code=number(ref.code);
  else out.hidden=true;
  return out;
 }
 function word(value,max=0xffffffffffffffffn){
  if(typeof value==='number'&&Number.isSafeInteger(value)&&value>=0)value=BigInt(value);
  requireThat(typeof value==='bigint'&&value>=0n&&value<=max,'POLICY_PROMPT_UNSUPPORTED');
  return value;
 }
 function announcedFlags(prompt,response,key,max){
  var values=response[key];requireThat(Array.isArray(values)&&integer(prompt.count,0,64)&&values.length===prompt.count,'POLICY_PROMPT_UNSUPPORTED');
  var available=word(prompt.available,max),flags=values.map(value=>word(value,max));
  requireThat(flags.every(value=>value>0n&&(value&(value-1n))===0n&&(value&available)===value)&&new Set(flags).size===flags.length,'POLICY_PROMPT_UNSUPPORTED');
  return flags.sort((a,b)=>a<b?-1:a>b?1:0).map(String);
 }
 function announcementOptions(D,runtimeOptions){
  runtimeOptions=runtimeOptions||{};
  return typeof D.prepareAnnouncementOptions==='function'?D.prepareAnnouncementOptions(runtimeOptions.cardDataMap,runtimeOptions.sdk):{announcementContext:{cardDataMap:runtimeOptions.cardDataMap,sdk:runtimeOptions.sdk},cardPoolComplete:true};
 }
 function fixedAnnouncement(prompt,response,D,options){
  requireThat(typeof D?.matchAnnouncement==='function','POLICY_ANNOUNCEMENT_DEPENDENCIES_REQUIRED');
  var matched=D.matchAnnouncement(prompt,response,options);
  requireThat(!matched?.unsupportedPrompt,'POLICY_PROMPT_UNSUPPORTED',matched?.unsupportedPrompt?.detail||matched?.status);
  requireThat(matched?.pass===true&&object(matched.choice),'POLICY_ACTION_UNAVAILABLE',matched?.status);
  return matched.choice;
 }
 function action(choice,snapshot,perspective){
  var p=snapshot.pendingPrompt,r=choice?.response;requireThat(p&&ALLOWED.has(p.type)&&object(r),'POLICY_PROMPT_UNSUPPORTED');
  var out={promptType:p.type,type:r.type};
  if(p.type===10||p.type===11){out.action=r.action;out.refs=(choice.selectionRefs||[]).map(ref=>reference(ref,snapshot,perspective));}
  else if(p.type===12||p.type===13)out.yes=r.yes;
  else if(p.type===16){out.decline=r.index===null;out.refs=out.decline?[]:(choice.selectionRefs||[]).map(ref=>reference(ref,snapshot,perspective));}
  else if(p.type===14||p.type===143){var optionIndex=p.type===14?r.index:r.value;requireThat(r.type===(p.type===14?4:19)&&Array.isArray(p.options)&&integer(optionIndex,0,p.options.length-1),'POLICY_PROMPT_UNSUPPORTED');out[p.type===14?'optionDescription':'number']=String(word(p.options[optionIndex]));}
  else if(p.type===18||p.type===24){requireThat((p.type!==24||r.type===9)&&Array.isArray(r.places),'POLICY_PROMPT_UNSUPPORTED');out.places=r.places.map(place=>{requireThat([0,1].includes(place.player)&&integer(place.location,1,512)&&integer(place.sequence,0,31),'POLICY_PROMPT_UNSUPPORTED');return{controller:place.player,location:place.location,sequence:place.sequence};});}
  else if(p.type===19)out.position=r.position;
  else if(p.type===132){requireThat(r.type===20&&integer(r.value,1,3),'POLICY_PROMPT_UNSUPPORTED');out.value=r.value;}
  else if(p.type===140||p.type===141){var race=p.type===140;requireThat(r.type===(race?16:17),'POLICY_PROMPT_UNSUPPORTED');out[race?'races':'attributes']=announcedFlags(p,r,race?'races':'attributes',race?0xffffffffffffffffn:0xffffffffn);}
  else if(p.type===142){requireThat(r.type===18&&integer(r.card,1,0xffffffff),'POLICY_PROMPT_UNSUPPORTED');out.card=r.card;}
  stable(out);return out;
 }
 function policyOf(value,index){
  var raw=stable(value);requireThat(new TextEncoder().encode(raw).byteLength<=2*1024*1024,'POLICY_SIZE_LIMIT');
  requireThat(object(value)&&value.schema===POLICY&&value.observationVersion===OBS&&[0,1].includes(value.perspective)&&Array.isArray(value.entries)&&value.entries.length<=512,'POLICY_SCHEMA_UNSUPPORTED');
  requireThat(Object.keys(value).every(k=>['schema','observationVersion','perspective','id','entries','fallback','provenance'].includes(k)),'POLICY_SCHEMA_UNSUPPORTED');
  var fallback=value.fallback??'NONE';requireThat(['NONE','DECLINE_AND_END_TURN'].includes(fallback),'POLICY_FALLBACK_UNSUPPORTED');
  var id=value.id??'policy-'+(index+1);requireThat(typeof id==='string'&&id.length>0&&id.length<=100,'POLICY_ID_INVALID');
  var table=new Map();
  for(var entry of value.entries){requireThat(object(entry)&&Object.keys(entry).length===2&&object(entry.observation)&&entry.observation.schema===OBS&&entry.observation.perspective===value.perspective&&object(entry.action),'POLICY_ENTRY_INVALID');var key=stable(entry.observation),selected=stable(entry.action);requireThat(!table.has(key)||table.get(key)===selected,'POLICY_OBSERVATION_CONFLICT');table.set(key,selected);}
  return{raw:copy(value),id,perspective:value.perspective,fallback,table};
 }
 function fallback(choices,snapshot,perspective,kind){
  if(kind!=='DECLINE_AND_END_TURN')return null;var p=snapshot.pendingPrompt;
  var selected=choices.filter(c=>p.type===11&&c.response.type===1&&c.response.action===7||p.type===10&&c.response.type===0&&c.response.action===3||[12,13].includes(p.type)&&c.response.yes===false||p.type===16&&c.response.index===null||[18,19].includes(p.type));
  if(!selected.length)return null;
  selected.sort((a,b)=>stable(action(a,snapshot,perspective)).localeCompare(stable(action(b,snapshot,perspective))));return stable(action(selected[0],snapshot,perspective));
 }
 function resolve(policy,snapshot,enumeration,cache,worldId,D,enumOptions){
  requireThat(ALLOWED.has(snapshot.pendingPrompt?.type),'POLICY_PROMPT_UNSUPPORTED');
  var declaring=snapshot.pendingPrompt.type===142;
  if(!declaring)requireThat(enumeration.complete===true,'POLICY_ACTION_ENUMERATION_INCOMPLETE');
  var observed=observation(snapshot,policy.perspective),key=stable(observed),selected=policy.table.get(key)??(declaring?null:fallback(enumeration.choices,snapshot,policy.perspective,policy.fallback));
  requireThat(selected!==null&&selected!==undefined,'POLICY_OBSERVATION_UNCOVERED');
  var choices;
  if(declaring){var requested=JSON.parse(selected);requireThat(requested.promptType===142&&requested.type===18&&integer(requested.card,1,0xffffffff),'POLICY_ACTION_UNAVAILABLE');choices=[fixedAnnouncement(snapshot.pendingPrompt,{type:18,card:requested.card},D,enumOptions)];}
  else choices=enumeration.choices;
  var matching=choices.filter(c=>stable(action(c,snapshot,policy.perspective))===selected);
  requireThat(matching.length===1,matching.length?'POLICY_ACTION_AMBIGUOUS':'POLICY_ACTION_UNAVAILABLE');
  var prior=cache.get(key);requireThat(!prior||prior.action===selected,'POLICY_OBSERVATION_CONFLICT');
  if(prior)prior.worldIds.add(worldId);else cache.set(key,{observation:observed,action:selected,worldIds:new Set([worldId])});
  return matching[0];
 }
 function compile(input,deps){
  var transcript=input?.transcript,perspective=input?.perspective,start=input?.startResponse??0,D=deps?.decisions,R=deps?.runtime;
  requireThat(object(transcript)&&[0,1].includes(perspective)&&Array.isArray(transcript.responses)&&Array.isArray(transcript.snapshots)&&transcript.snapshots.length===transcript.responses.length+2&&integer(start,0,transcript.responses.length),'POLICY_TRANSCRIPT_INVALID');
  requireThat(D?.enumerate&&R?.decode&&R?.encode&&R?.stableStringify,'POLICY_DEPENDENCIES_REQUIRED');
  var entries=[],seen=new Map(),enumOptions=announcementOptions(D,input.runtimeOptions);
  for(var i=start;i<transcript.responses.length;i++){
   var snapshot=R.decode(transcript.snapshots[i+1]),p=snapshot.pendingPrompt;if(p?.player!==perspective||perspective===1&&snapshot.turn?.number<2&&start===0)continue;
   requireThat(ALLOWED.has(p.type),'POLICY_PROMPT_UNSUPPORTED');var e,selected;
   if(p.type===142){selected=fixedAnnouncement(p,R.decode(transcript.responses[i]),D,enumOptions);e={choices:[selected],complete:true};}
   else{e=D.enumerate(p,{maxChoices:4096,maxWork:100000});requireThat(e.complete===true,'POLICY_ACTION_ENUMERATION_INCOMPLETE');selected=e.choices.find(c=>R.stableStringify(R.encode(c.response))===R.stableStringify(transcript.responses[i]));}
   requireThat(selected&&R.stableStringify(R.encode(selected.response))===R.stableStringify(transcript.responses[i]),'POLICY_RESPONSE_NOT_ENUMERATED');
   var observed=observation(snapshot,perspective),selectedAction=action(selected,snapshot,perspective),key=stable(observed),selectedKey=stable(selectedAction);
   requireThat(e.choices.filter(c=>stable(action(c,snapshot,perspective))===selectedKey).length===1,'POLICY_ACTION_AMBIGUOUS');
   requireThat(!seen.has(key)||seen.get(key)===selectedKey,'POLICY_OBSERVATION_CONFLICT');if(!seen.has(key)){seen.set(key,selectedKey);entries.push({observation:observed,action:selectedAction});}
  }
  var result={schema:POLICY,observationVersion:OBS,perspective,id:input.id||'observable-policy',entries,fallback:input.fallback??'DECLINE_AND_END_TURN',provenance:{compiledFrom:'UNTRUSTED_TRAJECTORY_REQUIRES_FRESH_NATIVE_EVALUATION',nativeValidationClaimed:false}};
  policyOf(result,0);return result;
 }
 function limitsOf(value){var out={};value=value||{};for(var key of Object.keys(DEFAULTS)){var n=value[key]??DEFAULTS[key],max=key==='maxMs'?120000:key==='maxResponses'?256:key==='maxLines'?5:key==='maxNodes'||key==='maxQueue'?10000:100000;requireThat(integer(n,1,max),'POLICY_LIMIT_INVALID',key);out[key]=n;}return out;}
 function meaningful(d,p){var r=d.response||{};return d.player===p&&!d.historyApplied&&!d.warmupPolicyApplied&&(d.promptType===11&&r.type===1&&r.action>=0&&r.action<=5||d.promptType===10&&r.type===0&&(r.action===0||r.action===1)||d.promptType===12&&r.type===2&&r.yes===true||d.promptType===13&&r.type===3&&r.yes===true||d.promptType===16&&r.type===8&&Number.isInteger(r.index)&&r.index>=0);}
 function decision(prompt,choice,index,R){var d={type:'NATIVE_RESPONSE',index,player:prompt.player,promptType:prompt.type,prompt,response:choice.response,label:choice.label,selectionRefs:choice.selectionRefs||[],opponentPolicyApplied:choice.opponentPolicyApplied===true};if(choice.warmupPolicyApplied)d.warmupPolicyApplied=true;if(choice.opponentExplorationApplied)d.opponentExplorationApplied=true;return R.encode(d);}
 function warmup(snapshot){var p=snapshot.pendingPrompt,c;if(p.type===11&&p.player===0&&snapshot.turn.player===0&&p.to_ep)c={response:{type:1,action:7,index:null},label:'Opponent passes the first turn (declared warmup)',selectionRefs:[],player:0,opponentPolicyApplied:true};else if(p.type===10&&p.player===0&&snapshot.turn.player===0&&p.to_ep)c={response:{type:0,action:3,index:null},label:'Opponent ends the battle phase (declared warmup)',selectionRefs:[],player:0,opponentPolicyApplied:true};else if(p.type===16&&!p.forced)c={response:{type:8,index:null},label:'Opponent does not chain (declared policy)',selectionRefs:[],player:p.player,opponentPolicyApplied:true};else if(p.type===12)c={response:{type:2,yes:false},label:'Opponent declines optional effect (declared policy)',selectionRefs:[],player:p.player,opponentPolicyApplied:true};else throw fault('WARMUP_DECISION_REQUIRED');if(p.type===12||p.type===16)c=Object.assign({},c,{label:'Optional response declined during the recorded first-turn warmup',opponentPolicyApplied:p.player===0});return Object.assign({},c,{warmupPolicyApplied:true});}
 function turnClock(snapshot,transcript,perspective,history){if(!history)return null;var turns=transcript.messages.filter(m=>m.type===40);requireThat(turns.length>0&&snapshot.turn?.number===turns.length&&snapshot.turn?.player===turns.at(-1).player,'SEARCH_TURN_CLOCK_MISSING');var own=[];turns.forEach((m,i)=>{requireThat([0,1].includes(m.player),'SEARCH_TURN_CLOCK_MISSING');if(m.player===perspective&&i+1>=history.descriptor.resumeTurnNumber)own.push(i+1);});return{firstOwnTurnNumber:own[0]||null,lastOwnTurnNumber:own[0]||null,observedOwnTurnsStarted:own.length,boundaryReached:own.length>0&&turns.length>own[0]};}
 function terminal(snapshot,perspective,history,clock){return snapshot.status==='ENDED'?'DUEL_ENDED':history?clock.boundaryReached?HISTORY:null:snapshot.turn?.number>perspective+1?FIRST:null;}
 function utility(metrics,transcript,perspective,goal,history){var wins=transcript.messages.slice(history?.descriptor.messageCount||0).filter(m=>m.type===5),outcome=wins.some(m=>m.player===perspective)?1:wins.some(m=>m.player===1-perspective)?-1:0,responses=metrics.responses-(history?.responseCount||0);return goal==='damage'?[outcome,metrics.damageToOpponent,metrics.opponentLPReduction||0,metrics.visibleAttack,metrics.handAndFieldCards,metrics.ownLP||0,-responses]:[outcome,metrics.handAndFieldCards,metrics.visibleAttack,metrics.handCards,metrics.ownLP||0,-responses];}
 function compare(a,b){for(var i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]>b[i]?1:-1;return 0;}
 async function evaluate(request,deps){
  request=request||{};var R=deps?.runtime,D=deps?.decisions,S=deps?.search,H=deps?.history,now=deps?.now||Date.now,started=now(),limits,perspective=request.perspective,goal=request.goal||'resources',prepared=[],results=[],stopReasons=[],gaps=[],stats={nodes:0,preparedWorlds:0,terminalNodes:0,rejectedNativeResponses:0,freshReplays:0,elapsedMs:0},cancelled=false;
  function check(){if(request.signal?.aborted||request.shouldCancel?.()){cancelled=true;throw fault('CANCELLED');}if(limits&&now()-started>=limits.maxMs)throw fault('POLICY_BUDGET_EXHAUSTED');}
  function stop(code,detail){if(!stopReasons.includes(code))stopReasons.push(code);if(gaps.length<64)gaps.push({code,detail:String(detail||code)});}
  function scope(){return{schema:VERSION,analysisMode:'FIXED_OBSERVABLE_POLICY_DECLARED_WORLDS',policyInputContract:OBS,policyType:'FIXED_MEMORYLESS_OBSERVABLE_TABLE',policySynthesisPerformed:false,fixedPoliciesNotSynthesized:true,observablePolicyFixedAcrossWorlds:true,supportedOwnPromptTypes:[...ALLOWED],ownCardDeclarations:'EXPLICIT_FIXED_ACTION_OPCODE_MEMBERSHIP_NOT_UNIVERSE_ENUMERATION',opponentWorldBasis:'EXPLICIT_FINITE_ALTERNATIVE_DECLARATIONS',opponentPopulationCoverageProven:false,hiddenPopulationCoverageProven:false,hiddenInformationInferred:false,globalAdversarialRobustnessProven:false,globalOptimalityProven:false,winRateMeasured:false,probabilityModel:null,ownTurns:1,competitiveScore:'PROVISIONAL',utilityComparedLexicographically:true,utility:goal==='damage'?['nativeOutcomeScore','damageToOpponent','opponentLPReduction','visibleAttack','handAndFieldCards','ownLP','negativeContinuationResponses']:['nativeOutcomeScore','handAndFieldCards','visibleAttack','handCards','ownLP','negativeContinuationResponses'],nativeOutcomeScore:{ownWin:1,rivalWin:-1,otherwise:0},timing:'One global maxMs budget covers preparation, all policies/worlds, exploration and fresh replays; an overrun remains incomplete.',unsupportedPromptsRemainUnknown:true};}
  function output(status){var complete=results.length>0&&results.length===(request.policies?.length||0)&&results.every(p=>p.complete),ranked=results.filter(p=>p.complete).sort((a,b)=>-compare(a.worstValue,b.worstValue)||a.index-b.index),lines=ranked.map(p=>p._worstLine).filter(Boolean).slice(0,limits?.maxLines||5),policyResults=results.map(({_worstLine,...p})=>p);stats.elapsedMs=Math.max(0,now()-started);return{pass:!cancelled&&ranked.length>0,status,policies:policyResults,policyResults,worldResults:policyResults.flatMap(p=>p.worlds.map(w=>({...w,policyId:p.id,worldId:w.id}))),lines:cancelled?[]:lines,candidateCount:cancelled?0:lines.length,coverage:{allDeclaredPolicyEvaluationsComplete:complete&&!cancelled,bestAmongDeclaredPoliciesProven:complete&&!cancelled,completePolicyCount:ranked.length,totalDeclaredPolicies:request.policies?.length||0,totalDeclaredWorlds:request.worlds?.length||0,stopReasons,gaps,globalOptimalityProven:false,universalCoverageProven:false},stats,scope:scope()};}
  try{
   requireThat(R&&D?.enumerate&&S?.observedMetrics&&S?.replay&&['create','replay','encode','decode','stableStringify'].every(k=>typeof R[k]==='function'),'POLICY_DEPENDENCIES_REQUIRED');
   requireThat([0,1].includes(perspective)&&['resources','damage'].includes(goal)&&request.ownTurns!==undefined&&request.ownTurns===1,'POLICY_CONTEXT_UNSUPPORTED');
   requireThat(Array.isArray(request.policies)&&integer(request.policies.length,1,5)&&Array.isArray(request.worlds)&&integer(request.worlds.length,1,10),'POLICY_MATRIX_SIZE_UNSUPPORTED');limits=limitsOf(request.limits);check();
   var policies=request.policies.map(policyOf);requireThat(policies.every(p=>p.perspective===perspective)&&new Set(policies.map(p=>p.id)).size===policies.length,'POLICY_ID_OR_PERSPECTIVE_MISMATCH');
   var signature=null,initialPublic=null,totalHistoryBytes=0,ids=new Set();
   for(var [index,world] of request.worlds.entries()){
    check();requireThat(object(world)&&typeof world.id==='string'&&world.id.length>0&&world.id.length<=100&&!ids.has(world.id)&&object(world.runtimeOptions)&&object(world.runtimeOptions.spec)&&object(world.runtimeOptions.binding)&&object(world.context),'POLICY_WORLD_INVALID');ids.add(world.id);
    var initial=world.runtimeOptions.spec;requireThat(Array.isArray(initial.players)&&initial.players.length===2&&object(initial.players[perspective])&&object(initial.players[1-perspective])&&Array.isArray(initial.players[1-perspective].initialHand)&&Array.isArray(initial.players[1-perspective].remainingDeck)&&initial.players[1-perspective].initialHand.length+initial.players[1-perspective].remainingDeck.length>0,'POLICY_DECLARED_OPPONENT_REQUIRED');
    requireThat(!initial.setupPlacements||Array.isArray(initial.setupPlacements)&&initial.setupPlacements.length===0,'POLICY_UNVERIFIED_SETUP_REJECTED');requireThat(world.context.nativeOwnTurns===undefined||world.context.nativeOwnTurns===1,'POLICY_CONTEXT_UNSUPPORTED');
    var ownKey=R.stableStringify({own:initial.players[perspective],flags:initial.flags,seed:initial.seed,team1:initial.team1,team2:initial.team2,binding:world.runtimeOptions.binding,context:world.context});if(signature===null)signature=ownKey;else requireThat(signature===ownKey,'POLICY_OWN_WORLD_MISMATCH');
    var history=null,historyDecisions=[];
    if(world.history!=null){requireThat(H?.prepare&&H?.apply&&H?.decisions,'POLICY_HISTORY_DEPENDENCY_REQUIRED');totalHistoryBytes+=new TextEncoder().encode(JSON.stringify(world.history)).byteLength;requireThat(totalHistoryBytes<=16*1024*1024,'POLICY_TOTAL_HISTORY_SIZE');history=await H.prepare(world.history,{runtimeOptions:world.runtimeOptions,signal:request.signal,shouldCancel:request.shouldCancel},deps);historyDecisions=H.decisions(history);check();}
    var declaration={schema:SEARCH,perspective,horizon:history?HISTORY:FIRST,goal,opponentPolicy:'explore-declared',context:copy(world.context)};if(history)Object.assign(declaration,{ownTurns:1,turnCounting:'NATIVE_NEW_TURN_MESSAGES_PER_PLAYER',verifiedHistory:history.descriptor});
    var configured=Object.assign({},world.runtimeOptions,{spec:Object.assign({},initial,{searchDeclaration:declaration})});delete configured.readyCore;delete configured.transcript;
    var initialSnapshot,instance;
    if(history)initialSnapshot=R.decode(history.snapshot);else{try{instance=await R.create(configured);check();initialSnapshot=await instance.start();check();}finally{if(instance)await instance.destroy();}}
    var publicKey=stable(observation(initialSnapshot,perspective,false));if(initialPublic===null)initialPublic=publicKey;else requireThat(initialPublic===publicKey,'POLICY_WORLD_PUBLIC_STATE_MISMATCH');
    var announcements=announcementOptions(D,configured);
    var enumOptions=Object.assign({maxChoices:limits.maxChoices,maxWork:limits.maxWork},announcements);
    prepared.push({world,index,history,historyDecisions,declaration,configured,enumOptions});stats.preparedWorlds++;
   }
   var yieldControl=deps.yieldControl||(()=>new Promise(resolve=>setTimeout(resolve,0)));
   for(var [policyIndex,policy] of policies.entries()){
    check();var cache=new Map(),row={id:policy.id,index:policyIndex,complete:true,policyWorstCaseOnDeclaredWorldsProven:false,worlds:[],worstValue:null,worstWorldId:null,observationConsistency:[],_worstLine:null};
    for(var preparedWorld of prepared){
     check();var world=preparedWorld.world,history=preparedWorld.history,historyDecisions=preparedWorld.historyDecisions,declaration=preparedWorld.declaration,configured=preparedWorld.configured,enumOptions=preparedWorld.enumOptions,tree={rootId:null,nodes:[],complete:false,value:null,valueIsProofBound:false},pending=0;
     function lineOf(snapshot,transcript,prefix,clock,reason){var all=historyDecisions.concat(prefix),metrics=S.observedMetrics(snapshot,R.decode(transcript),perspective,history),line={schema:SEARCH,binding:R.encode(configured.binding),context:declaration.context,perspective,firstOwnTurn:perspective+1,goal,opponentPolicy:'explore-declared',horizon:declaration.horizon,searchLimits:limits,terminalReason:reason,transcript,snapshots:transcript.snapshots,decisions:all,actions:all,metrics,discoveryIndex:stats.terminalNodes};if(history)Object.assign(line,{ownTurns:1,turnCounting:declaration.turnCounting,firstOwnTurn:clock.firstOwnTurnNumber,lastOwnTurnNumber:clock.lastOwnTurnNumber,observedOwnTurnsStarted:clock.observedOwnTurnsStarted,verifiedHistory:history.descriptor,historyResponseCount:history.responseCount});return line;}
     function enumerate(snapshot){var p=snapshot.pendingPrompt;requireThat(p,'UNSUPPORTED_PROMPT');if(!history&&perspective===1&&snapshot.turn?.number<2)return{choices:[warmup(snapshot)],complete:true,warmup:true};if(p.player===perspective&&p.type===142)return{choices:[resolve(policy,snapshot,null,cache,world.id,D,enumOptions)],complete:true,policy:true};var e=D.enumerate(p,enumOptions);requireThat(!e.unsupportedPrompt,'UNSUPPORTED_PROMPT');requireThat(Array.isArray(e.choices)&&e.choices.length,'NO_PROTOCOL_CANDIDATES');if(p.player===perspective)return{choices:[resolve(policy,snapshot,e,cache,world.id,D,enumOptions)],complete:true,policy:true};return Object.assign({},e,{choices:e.choices.map(c=>Object.assign({},c,{opponentExplorationApplied:true}))});}
     async function visit(prefix,parentId,response,parentEvidence){
      check();if(stats.nodes>=limits.maxNodes){stop('max-nodes');return{id:null,complete:false,best:null};}
      var node={id:tree.nodes.length,parentId,depth:prefix.length,response:response||null,status:'UNKNOWN',complete:false,children:[],selectedChild:null,value:null,candidateCount:0,visitedChoices:0,unexploredChoices:0};tree.nodes.push(node);stats.nodes++;var duel,snapshot,transcript,clock,e,replayIndex=-1;
      try{
       duel=await R.create(configured);check();snapshot=await duel.start();requireThat(snapshot.turn?.number===1&&snapshot.turn?.player===0,'FIRST_PLAYER_TURN_REQUIRED');if(history)snapshot=await H.apply(history,duel,{snapshot,signal:request.signal,shouldCancel:request.shouldCancel});
       for(var i=0;i<prefix.length;i++){check();if(i===prefix.length-1&&parentEvidence!==undefined)requireThat(R.stableStringify(duel.getTranscript())===parentEvidence,'POLICY_PREFIX_EVIDENCE_MISMATCH');requireThat(R.stableStringify(R.encode(snapshot.pendingPrompt))===R.stableStringify(prefix[i].prompt),'PREFIX_REPLAY_MISMATCH');replayIndex=i;snapshot=await duel.respond(R.decode(prefix[i].response));}
       check();transcript=duel.getTranscript();clock=turnClock(snapshot,transcript,perspective,history);var reason=terminal(snapshot,perspective,history,clock);
       if(reason){stats.terminalNodes++;var line=lineOf(snapshot,transcript,prefix,clock,reason),value=utility(line.metrics,R.decode(transcript),perspective,goal,history);Object.assign(node,{status:'TERMINAL',complete:true,value,metrics:line.metrics,terminalReason:reason});return{id:node.id,complete:true,best:{line,value,meaningful:prefix.some(d=>meaningful(d,perspective))}};}
       if(prefix.length>=limits.maxResponses){stop('max-responses');node.reason='max-responses';return{id:node.id,complete:false,best:null};}
       e=enumerate(snapshot);node.role=e.warmup?'DECLARED_WARMUP':e.policy?'FIXED_OBSERVABLE_POLICY':'MIN';node.candidateCount=e.choices.length;node.enumerationComplete=e.complete===true;
       if(e.complete!==true){stop('incomplete-enumeration');for(var why of e.stopReasons||[])stop('enumeration:'+why);}
      }catch(cause){if(cause.code==='CANCELLED'||cause.code==='POLICY_BUDGET_EXHAUSTED')throw cause;if(cause.code==='MSG_RETRY'&&prefix.length&&replayIndex===prefix.length-1){stats.rejectedNativeResponses++;Object.assign(node,{status:'NATIVE_REJECTED_RESPONSE',complete:true});return{id:node.id,complete:true,best:null};}stop(cause.code||'CORE_FAILURE',cause.message);node.reason=cause.code||'CORE_FAILURE';return{id:node.id,complete:false,best:null};}
      finally{if(duel)await duel.destroy();}
      var best=null,complete=e.complete===true,allowed=Math.min(e.choices.length,Math.max(0,limits.maxQueue-pending)),choices=e.choices.slice(0,allowed),visited=0;if(allowed<e.choices.length){stop('max-queue');complete=false;}pending+=choices.length;
      try{for(var choice of choices){check();if(stats.nodes>=limits.maxNodes){stop('max-nodes');complete=false;break;}pending--;visited++;var d=decision(snapshot.pendingPrompt,choice,prefix.length+historyDecisions.length,R),child=await visit(prefix.concat([d]),node.id,R.encode(choice.response),R.stableStringify(transcript));if(child.id!==null)node.children.push(child.id);node.visitedChoices++;if(!child.complete)complete=false;if(child.best&&(!best||compare(child.best.value,best.value)<0)){best=child.best;node.selectedChild=child.id;}if(typeof request.onProgress==='function')request.onProgress({policy:policyIndex,world:preparedWorld.index,nodes:stats.nodes,terminalNodes:stats.terminalNodes});await yieldControl();}}
      finally{pending-=choices.length-visited;}
      node.unexploredChoices=node.candidateCount-node.visitedChoices;if(node.unexploredChoices||!best)complete=false;Object.assign(node,{complete,status:complete?'EVALUATED':'PARTIAL',value:best?.value||null});return{id:node.id,complete,best};
     }
     var found=await visit([],null,null);tree.rootId=found.id;tree.complete=found.complete&&!!found.best;tree.value=found.best?.value||null;var proof=null,line=null;
     if(found.best){
      check();var principal=found.best.line;
      if(found.best.meaningful){proof=await S.replay(principal,{runtimeOptions:world.runtimeOptions,context:world.context,history:world.history,signal:request.signal,shouldCancel:request.shouldCancel},deps);requireThat(proof.pass===true&&proof.matches===true,'POLICY_FRESH_REPLAY_REJECTED');line=principal;line.replay=proof;}
      else{proof=await R.replay(configured,principal.transcript);requireThat(proof.matches===true,'POLICY_FRESH_REPLAY_REJECTED');}
      check();requireThat(R.stableStringify(S.observedMetrics(proof.snapshot,R.decode(proof.transcript),perspective,history))===R.stableStringify(principal.metrics),'POLICY_FRESH_REPLAY_MISMATCH');
      for(var i=history?.responseCount||0;i<proof.transcript.responses.length;i++){var s=R.decode(proof.transcript.snapshots[i+1]);if(s.pendingPrompt?.player!==perspective||!history&&perspective===1&&s.turn?.number<2)continue;var selected=resolve(policy,s,s.pendingPrompt.type===142?null:D.enumerate(s.pendingPrompt,enumOptions),cache,world.id,D,enumOptions);requireThat(R.stableStringify(R.encode(selected.response))===R.stableStringify(proof.transcript.responses[i]),'POLICY_FRESH_REPLAY_MISMATCH');}stats.freshReplays++;
     }
     tree.valueIsProofBound=tree.complete&&proof?.matches===true;var worldComplete=tree.valueIsProofBound;row.complete=row.complete&&worldComplete;
     row.worlds.push({id:world.id,complete:worldComplete,tree,value:tree.value,valueIsProofBound:worldComplete,freshReplay:proof?{pass:true,status:'FRESH_FIXED_POLICY_NATIVE_REPLAY',binding:world.runtimeOptions.binding,metrics:found.best.line.metrics}:null});
     if(found.best&&(row.worstValue===null||compare(found.best.value,row.worstValue)<0)){row.worstValue=found.best.value;row.worstWorldId=world.id;row._worstLine=line;if(line){line.worldId=world.id;line.policyWorldId=world.id;line.policyId=policy.id;line.observablePolicyEvaluation={schema:VERSION,policyId:policy.id,worldId:world.id,fixedPolicy:true,policyWorstCaseOnDeclaredWorldsProven:false,globalOptimalityProven:false};}}
    }
    row.policyWorstCaseOnDeclaredWorldsProven=row.complete;row.observationConsistency=[...cache.values()].map(v=>({observation:v.observation,action:JSON.parse(v.action),worldIds:[...v.worldIds].sort()}));if(row._worstLine)row._worstLine.observablePolicyEvaluation.policyWorstCaseOnDeclaredWorldsProven=row.complete;results.push(row);
   }
   check();return output(results.every(p=>p.complete)?'VERIFIED_FIXED_POLICIES_ON_DECLARED_WORLDS':'PARTIAL_FIXED_POLICY_EVALUATIONS');
  }catch(cause){stop(cause.code||'POLICY_EVALUATION_FAILED',cause.message);if(cause.code==='CANCELLED'||cause.code==='POLICY_BUDGET_EXHAUSTED')for(var row of results){row.complete=false;row.policyWorstCaseOnDeclaredWorldsProven=false;row._worstLine=null;}return output(cause.code||'POLICY_EVALUATION_FAILED');}
 }
 return Object.freeze({schema:POLICY,version:VERSION,observationVersion:OBS,observation,action,compile,evaluate});
});

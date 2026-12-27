/* A native history is evidence to replay from the original physical decks.
 * It is never a saved-field placement or a substitute for native execution. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.YGOUniversalCoreHistory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var SCHEMA = 'ygo-native-history/v1', TRANSCRIPT = 'ygo-universal-core-transcript/v1';
  var BINDING = ['coreHash','sdkHash','scriptsCommit','scriptsManifestHash','cardDataHash','protocolVersion'];
  var FIELDS = ['schema','binding','spec','coreVersion','responses','messages','snapshots','lastStatus','scriptRequests','cardRequests','logs'];
  var prepared = new WeakMap();
  function fail(code, detail) { throw Object.assign(new Error(detail || code), { code: code }); }
  function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
  function clone(value) { return structuredClone(value); }
  function freeze(value) {
    var pending=[value];
    while(pending.length){var next=pending.pop();if(!next||typeof next!=='object'||Object.isFrozen(next))continue;Object.values(next).forEach(function(child){if(child&&typeof child==='object')pending.push(child);});Object.freeze(next);}
    return value;
  }
  function jsonSafe(value) {
    var pending=[{value:value,depth:0}],seen=new Set(),nodes=0;
    while(pending.length){
      var item=pending.pop(),next=item.value;
      if(++nodes>1000000||item.depth>64)fail('HISTORY_SIZE_LIMIT');
      if(next===null||typeof next==='boolean'||typeof next==='string')continue;
      if(typeof next==='number'){if(!Number.isFinite(next))fail('HISTORY_UNSERIALIZABLE');continue;}
      if(!next||typeof next!=='object'||seen.has(next))fail('HISTORY_UNSERIALIZABLE');
      if(!Array.isArray(next)&&![Object.prototype,null].includes(Object.getPrototypeOf(next)))fail('HISTORY_UNSERIALIZABLE');
      seen.add(next);
      Object.keys(next).forEach(function(key){if(['__proto__','constructor','prototype'].includes(key))fail('HISTORY_UNSAFE_KEY');pending.push({value:next[key],depth:item.depth+1});});
    }
    var text=JSON.stringify(value);
    if(new TextEncoder().encode(text).byteLength>8*1024*1024)fail('HISTORY_SIZE_LIMIT');
  }
  function binding(value) {
    if(!object(value)||Object.keys(value).length!==BINDING.length)fail('HISTORY_BINDING_INVALID');
    var result={};
    BINDING.forEach(function(key){
      var item=value[key];
      if(typeof item!=='string'||!item||item.length>256)fail('HISTORY_BINDING_INVALID');
      if(key!=='protocolVersion'&&!(key==='scriptsCommit'?/^[a-f0-9]{40}$/:/^[a-f0-9]{64}$/).test(item))fail('HISTORY_BINDING_INVALID');
      result[key]=item;
    });
    return result;
  }
  function shape(packet) {
    jsonSafe(packet);
    if(!object(packet)||packet.schema!==SCHEMA||!object(packet.transcript))fail('HISTORY_SCHEMA_UNSUPPORTED');
    var saved=packet.transcript;
    binding(packet.binding);binding(saved.binding);
    if(saved.schema!==TRANSCRIPT||!object(saved.spec)||!Array.isArray(saved.responses)||saved.responses.length>256||!Array.isArray(saved.snapshots)||saved.snapshots.length!==saved.responses.length+2||!Array.isArray(saved.messages)||saved.messages.length>100000)fail('HISTORY_TRANSCRIPT_INVALID');
    for(var key of ['scriptRequests','cardRequests','logs'])if(!Array.isArray(saved[key]))fail('HISTORY_TRANSCRIPT_INVALID');
    if(saved.lastStatus==='ENDED')fail('HISTORY_DUEL_ENDED');
    if(saved.lastStatus!=='WAITING'||saved.snapshots[0]?.status!=='READY'||saved.snapshots.at(-1)?.status!=='WAITING'||!object(saved.snapshots.at(-1)?.pendingPrompt))fail('HISTORY_PAUSE_REQUIRED');
    if(saved.spec.setupPlacements!==undefined&&(!Array.isArray(saved.spec.setupPlacements)||saved.spec.setupPlacements.length))fail('HISTORY_INITIAL_PLACEMENTS_FORBIDDEN');
    var turns=saved.messages.filter(function(message){return message.type===40;}),last=saved.snapshots.at(-1);
    if(!turns.length||turns.some(function(message){return message.player!==0&&message.player!==1;})||!Number.isSafeInteger(last.turn?.number)||last.turn.number!==turns.length||last.turn.player!==turns.at(-1).player)fail('HISTORY_TURN_CLOCK_INVALID');
    return saved;
  }
  function same(a,b,R) { return R.stableStringify(a)===R.stableStringify(b); }
  function initialSpec(value,R) {
    if(!object(value)||!Array.isArray(value.seed)||value.seed.length!==4)fail('HISTORY_INITIAL_SPEC_INVALID');
    var result=R.decode(R.encode(value));
    delete result.searchDeclaration;
    function word(number){
      if(typeof number!=='bigint'&&!(typeof number==='string'&&/^(?:0|[1-9][0-9]*|0x[0-9a-f]+)$/i.test(number)))fail('HISTORY_INITIAL_SPEC_INVALID');
      var exact;try{exact=BigInt(number);}catch(_){fail('HISTORY_INITIAL_SPEC_INVALID');}
      if(exact<0n||exact>((1n<<64n)-1n))fail('HISTORY_INITIAL_SPEC_INVALID');
      return exact.toString();
    }
    result.seed=result.seed.map(word);result.flags=word(result.flags);
    if(result.setupPlacements===undefined)result.setupPlacements=[];
    return result;
  }
  function checkCancel(options) { if(options.signal?.aborted||options.shouldCancel?.())fail('CANCELLED'); }
  function equalEvidence(actual,saved,R,ignoreDeclaration) {
    for(var field of FIELDS){
      var left=field==='spec'&&ignoreDeclaration?initialSpec(actual.spec,R):actual[field];
      var right=field==='spec'&&ignoreDeclaration?initialSpec(saved.spec,R):saved[field];
      if(!same(left,right,R))fail('HISTORY_REPLAY_MISMATCH','Native history differs at '+field);
    }
  }
  async function play(saved,instance,snapshot,options,R,ignoreDeclaration) {
    checkCancel(options);
    if(!same(R.encode(snapshot),saved.snapshots[1],R))fail('HISTORY_REPLAY_MISMATCH','Native history differs at its initial pause');
    for(var i=0;i<saved.responses.length;i++){
      checkCancel(options);
      if(!same(R.encode(snapshot.pendingPrompt),saved.snapshots[i+1].pendingPrompt,R))fail('HISTORY_REPLAY_MISMATCH','Native history prompt differs');
      snapshot=await instance.respond(R.decode(saved.responses[i]));
      if(!same(R.encode(snapshot),saved.snapshots[i+2],R))fail('HISTORY_REPLAY_MISMATCH','Native history snapshot differs');
    }
    checkCancel(options);equalEvidence(instance.getTranscript(),saved,R,ignoreDeclaration);
    return snapshot;
  }
  async function digest(value,R,options) {
    var cryptoAPI=options.crypto||globalThis.crypto;
    if(!cryptoAPI?.subtle)fail('HISTORY_HASH_UNAVAILABLE');
    var bytes=new TextEncoder().encode(R.stableStringify(value)),hash=await cryptoAPI.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),function(value){return value.toString(16).padStart(2,'0');}).join('');
  }
  function fromTranscript(transcript) {
    var packet={schema:SCHEMA,binding:clone(transcript?.binding),transcript:clone(transcript)};
    shape(packet);return packet;
  }
  async function prepare(packet,options,deps) {
    options=options||{};var R=deps?.runtime;
    if(!R||typeof R.create!=='function'||typeof R.stableStringify!=='function')fail('HISTORY_DEPENDENCIES_REQUIRED');
    var saved=clone(shape(packet)),runtimeOptions=options.runtimeOptions;
    if(!object(runtimeOptions)||!object(runtimeOptions.spec))fail('HISTORY_RUNTIME_OPTIONS_REQUIRED');
    if(!same(binding(packet.binding),binding(saved.binding),R)||!same(binding(packet.binding),binding(runtimeOptions.binding),R))fail('HISTORY_BINDING_MISMATCH');
    if(!same(initialSpec(runtimeOptions.spec,R),initialSpec(saved.spec,R),R))fail('HISTORY_INITIAL_SPEC_MISMATCH');
    var replayOptions=Object.assign({},runtimeOptions,{spec:R.decode(saved.spec)}),instance,snapshot;
    delete replayOptions.readyCore;delete replayOptions.transcript;
    try{
      checkCancel(options);instance=await R.create(replayOptions);snapshot=await instance.start();
      snapshot=await play(saved,instance,snapshot,options,R,false);
    }finally{if(instance)await instance.destroy();}
    var descriptor={schema:'ygo-native-history-descriptor/v1',transcriptSha256:await digest(saved,R,options),initialSpecSha256:await digest(initialSpec(saved.spec,R),R,options),responseCount:saved.responses.length,messageCount:saved.messages.length,resumeTurnNumber:snapshot.turn.number,resumeTurnPlayer:snapshot.turn.player};
    var decisions=saved.responses.map(function(response,index){var prompt=saved.snapshots[index+1].pendingPrompt;return R.encode({type:'NATIVE_RESPONSE',index:index,player:prompt.player,promptType:prompt.type,prompt:prompt,response:response,label:'Recorded native response (verified history)',selectionRefs:[],opponentPolicyApplied:false,historyApplied:true});});
    var token=Object.freeze({descriptor:freeze(clone(descriptor)),snapshot:freeze(R.encode(snapshot)),responseCount:saved.responses.length});
    prepared.set(token,{saved:saved,decisions:decisions,runtime:R});checkCancel(options);return token;
  }
  function stateOf(token) { var state=prepared.get(token);if(!state)fail('HISTORY_NOT_PREPARED');return state; }
  async function apply(token,instance,options) {
    var state=stateOf(token);options=options||{};
    if(!options.snapshot)fail('HISTORY_INITIAL_PAUSE_REQUIRED');
    return play(state.saved,instance,options.snapshot,options,state.runtime,true);
  }
  function decisions(token) { return clone(stateOf(token).decisions); }
  return Object.freeze({schema:SCHEMA,fromTranscript:fromTranscript,prepare:prepare,apply:apply,decisions:decisions});
});

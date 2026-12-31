/* Worker entry for the local native-core integration. No network or effect-text
 * interpreter is used. The host supplies a single, integrity-bound asset set. */
(() => {
 'use strict';
 const cancelled = new Set();
 let assets = null, queue = Promise.resolve();
 const dependencies={runtime:YGOUniversalCoreRuntime,decisions:YGOUniversalCoreDecisions,history:YGOUniversalCoreHistory,search:YGOUniversalCoreSearch};
 const fail = (code, detail) => { throw Object.assign(new Error(detail || code), {code}); };
 const same = (a,b) => YGOUniversalCoreRuntime.stableStringify(a) === YGOUniversalCoreRuntime.stableStringify(b);
 const decode64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
 async function sha(bytes) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)), x=>x.toString(16).padStart(2,'0')).join(''); }
 async function checked(bytes, expected, name) {
  if (!expected || bytes.byteLength !== expected.bytes || await sha(bytes) !== expected.sha256) fail('NATIVE_ASSET_INTEGRITY',name);
  return bytes;
 }
 async function unpack(base64, filename, manifest) {
  const files=manifest.files || manifest.artifacts;
  const compressed = await checked(decode64(base64), files[filename+'.gz'],filename+'.gz');
  const raw = new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  await checked(raw,files[filename],filename);
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 }
 async function initialize(input) {
  if (assets) return {binding:assets.binding, cardCount:Object.keys(assets.cards).length};
  const wasm = await checked(decode64(input.wasmBase64),input.wasm,'core.sync.wasm');
  if (input.binding.coreHash !== input.wasm.sha256 || input.binding.cardDataHash !== input.manifest.cardDataHash || input.binding.scriptsCommit !== input.manifest.scriptsCommit || input.binding.scriptsManifestHash !== input.manifest.scriptsManifestHash) fail('NATIVE_BINDING_MISMATCH');
  let cards,scripts;
  if(input.release){
   const packet={release:input.release,files:Object.fromEntries(YGOUniversalRulesValidation.names.map(name=>[name,decode64(input.rulesFiles[name])]))};
   const validated=await YGOUniversalRulesValidation.unpack(packet,{currentBinding:input.requiredBinding});
   cards=validated.cardDataPack;scripts=validated.scriptsPack;
  }else [cards,scripts] = await Promise.all([unpack(input.cardDataGzipBase64,'card-data.json',input.manifest),unpack(input.scriptsGzipBase64,'scripts.json',input.manifest)]);
  for (const [alias,path] of Object.entries(scripts.aliases)) {
   if (typeof scripts.scriptsMap[path] !== 'string' || (Object.hasOwn(scripts.scriptsMap,alias) && scripts.scriptsMap[alias] !== scripts.scriptsMap[path])) fail('NATIVE_SCRIPT_ALIAS_COLLISION',alias);
   scripts.scriptsMap[alias] = scripts.scriptsMap[path];
  }
  assets = {binding:input.binding, manifest:input.manifest, cardDataPack:cards, wasmBinary:wasm.buffer, cards:cards.cardDataMap, scripts:scripts.scriptsMap, primaryCards:cards.recordsBySource['cards.cdb'],updated:!!input.release};
  return {binding:assets.binding,cardCount:Object.keys(assets.cards).length,scriptCount:Object.keys(assets.scripts).length,networkUsed:false};
 }
 function scenarioFor(spec){return YGOUniversalCoreScenario.create(spec,{cardDataMap:assets.cards,primaryCards:assets.primaryCards,recordsBySource:assets.cardDataPack.recordsBySource,sdk:YGOOCGCoreSDK});}
 function optionsFor(spec,scenario=scenarioFor(spec)) { return {sdk:YGOOCGCoreSDK,wasmBinary:assets.wasmBinary,cardDataMap:assets.cards,scriptsMap:assets.scripts,binding:assets.binding,spec:scenario.runtimeSpec}; }
 async function execute(message) {
  const {id,kind,payload} = message;
  if (kind === 'init') return initialize(payload);
  if (!assets) fail('NATIVE_WORKER_NOT_INITIALIZED');
  if (cancelled.has(id)) fail('CANCELLED');
  if(kind==='catalogue')return{schema:'ygo-native-catalogue-source/v1',binding:assets.binding,assetsManifest:assets.manifest,cardDataPack:assets.cardDataPack};
  if(kind==='probe'){
   const base={sdk:YGOOCGCoreSDK,wasmBinary:assets.wasmBinary,cardDataMap:assets.cards,scriptsMap:assets.scripts,binding:assets.binding};
   const primary=await YGOUniversalCoreProbe.run(base,dependencies),ocg=await YGOUniversalCoreFormatProbe.run(base,dependencies);
   return{...primary,pass:primary.pass===true&&ocg.pass===true,additionalFormats:{ocg},totalChecks:primary.checks.length+ocg.checks.length,totalFreshReplays:primary.freshReplays+ocg.freshReplays};
  }
  if(kind==='scenario'){const scenario=scenarioFor(payload.spec);return{pass:true,scope:scenario.scope,physicalPlayers:scenario.runtimeSpec.players.map(player=>({hand:player.initialHand.length,remaining:player.remainingDeck.length,extra:player.extraDeck.length}))};}
  if(kind==='history'){
   const token=await YGOUniversalCoreHistory.prepare(payload.history,{runtimeOptions:optionsFor(payload.spec),shouldCancel:()=>cancelled.has(id)},dependencies);
   if(cancelled.has(id))fail('CANCELLED');
   return{pass:true,descriptor:token.descriptor,snapshot:YGOUniversalCoreRuntime.encode(token.snapshot)};
  }
  if(kind==='opponent-history'){
   const spec=payload.spec,scenario=scenarioFor(spec);
   if(scenario.perspective!==1||!spec.opponentDeck||spec.nativeHistory)fail('NATIVE_OPPONENT_HISTORY_INPUT_REQUIRED','Empieza segundo y declara ambas barajas, manos y órdenes antes de preparar el turno rival.');
   const context={...spec.context,nativeOwnTurns:1,nativeHistoryPreparation:'DECLARED_OPPONENT_FIRST_TURN'};
   const result=await YGOUniversalCoreSearch.search({runtimeOptions:optionsFor(spec,scenario),context,perspective:0,ownTurns:1,goal:payload.options.goal||'resources',opponentPolicy:'pass-optional',limits:payload.options.limits,shouldCancel:()=>cancelled.has(id),onProgress:progress=>self.postMessage({id,kind:'progress',progress})},dependencies);
   const histories=[];let endedOutcomes=0;
   for(const line of result.lines||[]){
    if(cancelled.has(id))fail('CANCELLED');
    if(line.replay?.pass!==true)continue;
    if((line.replay.transcript||line.transcript)?.lastStatus==='ENDED'){endedOutcomes++;continue;}
    const history=YGOUniversalCoreHistory.fromTranscript(line.replay.transcript||line.transcript);
    const token=await YGOUniversalCoreHistory.prepare(history,{runtimeOptions:optionsFor(spec,scenario),shouldCancel:()=>cancelled.has(id)},dependencies);
    histories.push({history,descriptor:token.descriptor,snapshot:YGOUniversalCoreRuntime.encode(token.snapshot),opponentMetrics:line.metrics});
   }
   return{pass:histories.length>0,status:histories.length?'VERIFIED_OPPONENT_FIRST_TURN_HISTORIES':endedOutcomes?'OPPONENT_DUEL_ENDED':result.status,histories,endedOutcomes,coverage:result.coverage,stats:result.stats,scope:{format:scenario.scope.format,opponentInformation:'BOTH_INITIAL_DECKS_HANDS_AND_ORDERS_DECLARED',ownResponsesDuringOpponentTurn:'DECLINE_OPTIONAL_RESPONSES',optimalOpponentTurnProven:false,adversarialRobustnessProven:false}};
  }
  if(kind==='policy-evaluate'){
   const worlds=payload.worlds.map(world=>{const scenario=scenarioFor(world.spec);if(!world.spec.opponentDeck||scenario.ownTurns!==1)fail('NATIVE_POLICY_DECLARED_WORLDS_REQUIRED');return{id:world.id,runtimeOptions:optionsFor(world.spec,scenario),context:world.spec.context,history:world.history,perspective:scenario.perspective};});
   const result=await YGOUniversalObservablePolicy.evaluate({policies:payload.policies,worlds,perspective:worlds[0].perspective,goal:payload.options.goal||'resources',ownTurns:1,limits:payload.options.limits,shouldCancel:()=>cancelled.has(id),onProgress:progress=>self.postMessage({id,kind:'progress',progress})},dependencies);
   for(const line of result.lines||[]){const source=payload.worlds.find(world=>world.id===line.worldId);if(!source)fail('NATIVE_POLICY_WORLD_PROVENANCE_REQUIRED');line.sourceSpec={...source.spec,...(source.history?{nativeHistory:source.history}:{})};line.backend='ocgcore';line.engineBinding=assets.binding;}
   return{...result,backend:'ocgcore',engineBinding:assets.binding,scope:{...result.scope,format:payload.worlds[0].spec.context.format,officialPoolVerified:false,competitiveScore:'PROVISIONAL',automaticallyUpdatedRules:!!assets.updated,adversarialRobustnessProven:false}};
  }
  if (kind === 'search'||kind==='adversarial') {
   const scenario=scenarioFor(payload.spec);
   if(kind==='adversarial'&&payload.spec.context?.nativeAdversarial!==true)fail('NATIVE_ANALYSIS_MODE_MISMATCH');
   const engine=kind==='adversarial'?YGOUniversalCoreAdversarial:YGOUniversalCoreSearch;
   const result = await engine.search({runtimeOptions:optionsFor(payload.spec,scenario),history:payload.spec.nativeHistory,context:payload.spec.context,perspective:scenario.perspective,ownTurns:scenario.ownTurns,goal:payload.options.goal || 'resources',opponentPolicy:scenario.opponentPolicy,opponentDeclared:!!payload.spec.opponentDeck,limits:payload.options.limits,shouldCancel:()=>cancelled.has(id),onProgress:progress=>self.postMessage({id,kind:'progress',progress})},dependencies);
   for (const line of result.lines || []) { line.sourceSpec = payload.spec; line.backend='ocgcore';line.engineBinding=assets.binding; }
   return {...result,backend:'ocgcore',engineBinding:assets.binding,scope:{...scenario.scope,...result.scope,format:scenario.scope.format,firstOwnTurnOnly:(scenario.ownTurns||1)===1&&!payload.spec.nativeHistory,perspective:scenario.perspective,openingOrder:'EXPLICIT_REPRODUCIBLE_SAMPLE_OR_IMPORT',officialPoolVerified:false,competitiveScore:'PROVISIONAL',automaticallyUpdatedRules:!!assets.updated,adversarialRobustnessProven:false}};
  }
  if (kind === 'replay'||kind==='compile-policy') {
   const line=payload.line;
   if (!line?.sourceSpec || !same(line.engineBinding,assets.binding) || (payload.options.deck && !same(line.sourceSpec.deck,payload.options.deck)) || (payload.options.context && !same(line.context,payload.options.context)) || !same(line.context,line.sourceSpec.context)) fail('NATIVE_REPLAY_INPUT_MISMATCH');
   const scenario=scenarioFor(line.sourceSpec);
   if(line.perspective!==scenario.perspective||line.opponentPolicy!==scenario.opponentPolicy||(line.ownTurns||1)!==(scenario.ownTurns||1))fail('NATIVE_REPLAY_PERSPECTIVE_OR_POLICY_MISMATCH');
   const proof=await YGOUniversalCoreSearch.replay(line,{runtimeOptions:optionsFor(line.sourceSpec,scenario),history:line.sourceSpec.nativeHistory,context:line.context,shouldCancel:()=>cancelled.has(id)},dependencies);
   if (cancelled.has(id)) fail('CANCELLED');
   if(kind==='compile-policy')return{pass:true,policy:YGOUniversalObservablePolicy.compile({transcript:proof.transcript,perspective:line.perspective,startResponse:line.historyResponseCount||0,runtimeOptions:optionsFor(line.sourceSpec,scenario)},dependencies)};
   return {pass:proof.matches===true,status:'FRESH_NATIVE_REPLAY',backend:'ocgcore',engineBinding:assets.binding,transcript:proof.transcript,snapshot:YGOUniversalCoreRuntime.encode(proof.snapshot)};
  }
  fail('NATIVE_WORKER_UNKNOWN_OPERATION');
 }
 self.onmessage = event => {
  const message=event.data;
  if (message?.kind==='cancel') { cancelled.add(message.id);return; }
  if (!message || !Number.isSafeInteger(message.id)) return;
  queue=queue.then(async()=>{
   try { self.postMessage({id:message.id,kind:'result',result:await execute(message)}); }
   catch (error) { self.postMessage({id:message.id,kind:'error',error:{code:error.code || 'NATIVE_WORKER_FAILURE',message:String(error.message || error),context:error.context || null}}); }
   finally { cancelled.delete(message.id); }
  });
 };
})();

'use strict';
/* Router lifecycle/dispatch tests only. Providers are stubs for asynchronous
 * boundaries, never substitutes for card effects or core integration tests. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../src/app/engine-router.js'),'utf8'),tests=[];
const copy=structuredClone;
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return{promise,resolve};}
function request(extra={}){return{spec:{deck:{main:[{id:1,qty:1}],extra:[],side:[]},openingIds:[1],context:{format:'tcg',opponentPolicy:'PASS'}},options:{maxDepth:4},...extra};}
function line(spec,index=1){return{context:copy(spec.context),before:{provenance:{deck:copy(spec.deck)}},actions:[{type:'TEST_DECISION',index}],after:{index},state:{index},replay:{pass:true,untrustedStoredProof:true}};}
function environment({legacy=true}={}){
 const W={YGO_BUILD_MANIFEST:{buildId:'build-1',catalogSha256:'base-1'},YGO_CATALOG_MANIFEST:{cardsSha256:'catalogue-1'},YGOUIState:{contextVersion:0},BANLIST_PROFILES:{tcg:{date:'same-date',data:[{id:1,max:3}]}}};
 const calls={create:[],search:[],replay:[]};
 const engine={version:'registered-test-v1',createState(spec){calls.create.push(spec);return{spec};},async search(initial,options){calls.search.push({initial,options});return{pass:true,status:'LEGACY_SEARCH',lines:[line(initial.spec,1),line(initial.spec,2)]};},replay(trace,options){calls.replay.push({trace,options});return{pass:true,status:'FRESH_LEGACY_REPLAY',call:calls.replay.length};}};
 if(legacy)W.YGOComboEngine=engine;
 const context=vm.createContext({window:W,module:{exports:{}},structuredClone,console,AbortController});
 vm.runInContext(source,context,{filename:'engine-router.js'});
 return{W,R:W.YGOEngineRouter,engine,calls,context};
}
function general(R,extra={}){
 const state={binding:{coreHash:'core-1',scripts:{commit:'scripts-1'}},caps:{available:true,general:true,formats:['TCG']},searchCalls:[],replayCalls:[],...extra};
 const adapter={id:state.id||'ocgcore',capabilities(){return state.caps;},binding(){return state.binding;},async search(input){state.searchCalls.push(input);return state.search?state.search(input):{pass:true,status:'GENERAL_SEARCH',lines:[line(input.spec,1),line(input.spec,2)]};},async replay(trace,options){state.replayCalls.push({trace,options});return state.replay?state.replay(trace,options):{pass:true,status:'FRESH_GENERAL_REPLAY',call:state.replayCalls.length};},describeAction(action){return state.describeAction?state.describeAction(action):'Core choice '+action.index;}};
 R.register(adapter);return state;
}
async function test(name,run){try{await run();tests.push({name,pass:true});}catch(cause){tests.push({name,pass:false,error:cause.stack});}}
function emptyFailure(result,status){assert.equal(result.pass,false);assert.equal(result.status,status);assert.equal(result.lines.length,0);assert.equal(result.candidates.length,0);assert.equal(result.candidateCount,0);}
(async()=>{
 await test('UMD exports the same API, lazily finds legacy, and forwards search controls',async()=>{
  const {R,W,engine,calls,context}=environment({legacy:false});assert.equal(context.module.exports,R);assert.throws(()=>R.select(request()),/registered-tcg/);W.YGOComboEngine=engine;
  const signal=new AbortController().signal,onProgress=()=>{},shouldCancel=()=>false,input=request({signal,onProgress,shouldCancel}),result=await R.search(input);
  assert.equal(result.pass,true);assert.equal(result.backend,'registered-tcg');assert.equal(result.lines.length,2);assert.equal(calls.create.length,1);assert.equal(calls.search[0].options.maxDepth,4);assert.equal(calls.search[0].options.signal,signal);assert.equal(calls.search[0].options.onProgress,onProgress);assert.equal(calls.search[0].options.shouldCancel,shouldCancel);
  assert.equal(calls.replay.length,2);assert.equal(result.lines[0].replay.untrustedStoredProof,undefined);assert.equal((await R.replay(result.lines[0],{deck:input.spec.deck})).call,3);assert.equal(calls.replay.length,3);
 });
 await test('General auto and an explicit unavailable core never invoke the registered fallback',async()=>{
  const {R,calls}=environment();emptyFailure(await R.search(request({general:true})),'GENERAL_ENGINE_UNAVAILABLE');const state=general(R);state.caps.available=false;emptyFailure(await R.search(request({backend:'ocgcore'})),'ENGINE_PROVIDER_UNAVAILABLE');assert.equal(calls.search.length,0);
 });
 await test('Auto default stays registered; general auto selects only an available format-compatible provider',async()=>{
  const {R,calls}=environment(),state=general(R);const regular=await R.search(request());assert.equal(regular.backend,'registered-tcg');assert.equal(state.searchCalls.length,0);
  const routed=await R.search(request({general:true}));assert.equal(routed.backend,'ocgcore');assert.equal(state.searchCalls.length,1);assert.equal(state.replayCalls.length,2);assert.equal(calls.search.length,1);
  emptyFailure(await R.search(request({backend:'registered-tcg',general:true})),'GENERAL_ENGINE_REQUIRED');
  const other=request({general:true});other.spec.context.format='ocg';emptyFailure(await R.search(other),'GENERAL_ENGINE_UNAVAILABLE');other.backend='ocgcore';emptyFailure(await R.search(other),'ENGINE_FORMAT_UNSUPPORTED');
 });
 await test('Unknown providers and duplicate or incomplete registrations are rejected',async()=>{
  const {R}=environment();assert.throws(()=>R.register({id:'broken'}),/ENGINE_ADAPTER_INVALID/);general(R);assert.throws(()=>general(R),/ocgcore/);emptyFailure(await R.search(request({backend:'unknown'})),'ENGINE_BACKEND_UNKNOWN');
 });
 await test('Returned bindings are detached deeply frozen JSON snapshots',async()=>{
  const {R}=environment(),state=general(R),result=await R.search(request({general:true}));assert.equal(result.pass,true);const snapshot=result.lines[0].engineBinding;assert(Object.isFrozen(snapshot));assert(Object.isFrozen(snapshot.scripts));assert.throws(()=>{snapshot.scripts.commit='tampered';},TypeError);state.binding.scripts.commit='scripts-2';assert.equal(snapshot.scripts.commit,'scripts-1');assert.notEqual(R.signature('ocgcore'),R.signature(snapshot));
 });
 await test('Binding changes while provider search awaits discard every candidate before replay',async()=>{
  const {R}=environment(),gate=deferred(),state=general(R,{search:async input=>{await gate.promise;return{pass:true,lines:[line(input.spec)]};}}),pending=R.search(request({general:true}));state.binding.scripts.commit='scripts-2';gate.resolve();emptyFailure(await pending,'ENGINE_BINDING_CHANGED');assert.equal(state.replayCalls.length,0);
 });
 await test('A binding change during the last replay prevents publishing earlier verified lines',async()=>{
  const {R}=environment(),gate=deferred(),entered=deferred(),state=general(R,{replay:async()=>{if(state.replayCalls.length===2){entered.resolve();await gate.promise;}return{pass:true};}}),pending=R.search(request({general:true}));await entered.promise;state.binding.coreHash='core-2';gate.resolve();emptyFailure(await pending,'ENGINE_BINDING_CHANGED');assert.equal(state.replayCalls.length,2);
 });
 await test('Same-date banlist content and runtime context mutations invalidate asynchronous search',async()=>{
  for(const mutate of [W=>W.BANLIST_PROFILES.tcg.data.push({id:2,max:0}),W=>W.YGOUIState.contextVersion++,W=>W.YGO_CATALOG_MANIFEST.cardsSha256='catalogue-2']){
   const {R,W}=environment(),gate=deferred();general(R,{search:async input=>{await gate.promise;return{pass:true,lines:[line(input.spec)]};}});const pending=R.search(request({general:true}));mutate(W);gate.resolve();emptyFailure(await pending,'ENGINE_CONTEXT_CHANGED');
  }
 });
 await test('Mutating caller input while awaiting cannot publish a line for its previous opening',async()=>{
  const {R}=environment(),gate=deferred(),state=general(R,{search:async input=>{assert(Object.isFrozen(input.spec));assert(Object.isFrozen(input.spec.openingIds));await gate.promise;return{pass:true,lines:[line(input.spec)]};}}),input=request({general:true}),pending=R.search(input);input.spec.openingIds[0]=2;gate.resolve();emptyFailure(await pending,'ENGINE_INPUT_CHANGED');assert.equal(state.replayCalls.length,0);
 });
 await test('An already aborted request does not invoke search; abort during replay discards all lines',async()=>{
  const first=environment(),controller=new AbortController();general(first.R);controller.abort();emptyFailure(await first.R.search(request({general:true,signal:controller.signal})),'CANCELLED');
  const {R}=environment(),gate=deferred(),entered=deferred(),active=new AbortController(),state=general(R,{replay:async()=>{entered.resolve();await gate.promise;return{pass:true};}}),pending=R.search(request({general:true,signal:active.signal}));await entered.promise;active.abort();gate.resolve();emptyFailure(await pending,'CANCELLED');assert.equal(state.replayCalls.length,1);
 });
 await test('Caller cancellation and publication transitions are checked after provider awaits',async()=>{
  for(const mode of ['cancel','publish']){const {R,W}=environment(),gate=deferred();let cancelled=false;general(R,{search:async input=>{await gate.promise;return{pass:true,lines:[line(input.spec)]};}});const pending=R.search(request({general:true,shouldCancel:()=>cancelled}));if(mode==='cancel')cancelled=true;else W.YGOUpdates={isPublishing:true};gate.resolve();emptyFailure(await pending,mode==='cancel'?'CANCELLED':'ENGINE_CONTEXT_CHANGED');}
 });
 await test('One failed fresh replay rejects the complete search despite successful stored proofs',async()=>{
  const {R}=environment(),state=general(R,{replay:()=>({pass:state.replayCalls.length!==2,status:'REJECTED_TEST_TRANSCRIPT'})});emptyFailure(await R.search(request({general:true})),'FINAL_REPLAY_REJECTED');assert.equal(state.replayCalls.length,2);
 });
 await test('Search verifies all source lines and publishes at most five verified results',async()=>{
  const {R}=environment(),state=general(R,{search:input=>({pass:true,lines:Array.from({length:7},(_,index)=>line(input.spec,index))})}),result=await R.search(request({general:true}));assert.equal(result.pass,true);assert.equal(state.replayCalls.length,7);assert.equal(result.lines.length,5);assert.equal(result.candidates.length,5);assert.equal(result.candidateCount,5);assert(result.lines.every(trace=>trace.replay.pass&&trace.backend==='ocgcore'));
 });
 await test('Source backend, binding and supplied context must agree with the selected provider',async()=>{
  for(const mutate of [trace=>{trace.backend='registered-tcg';},trace=>{trace.engineBinding={coreHash:'other'};},trace=>{trace.context.opponentPolicy='UNKNOWN';},trace=>{delete trace.context;}]){
   const {R}=environment(),state=general(R,{search:input=>{const trace=line(input.spec);mutate(trace);return{pass:true,lines:[trace]};}}),result=await R.search(request({general:true}));assert.equal(result.pass,false);assert.equal(result.lines.length,0);assert.equal(state.replayCalls.length,0);
  }
 });
 await test('Public replay rejects unknown or tampered provenance without invoking any verifier',async()=>{
  const {R}=environment(),state=general(R),result=await R.search(request({general:true})),trace=result.lines[0],calls=state.replayCalls.length;
  const unknown=copy(trace);unknown.backend='unknown';emptyFailure(await R.replay(unknown),'ENGINE_BACKEND_UNKNOWN');const tampered=copy(trace);tampered.engineBinding.scripts.commit='other';emptyFailure(await R.replay(tampered),'ENGINE_LINE_BINDING_MISMATCH');const missing=copy(trace);delete missing.engineBinding;emptyFailure(await R.replay(missing),'ENGINE_LINE_BINDING_MISMATCH');assert.equal(state.replayCalls.length,calls);
 });
 await test('Every public replay calls the current legacy verifier and observes a new rejection',async()=>{
  const {R,W,calls}=environment(),result=await R.search(request()),trace=result.lines[0];assert.equal((await R.replay(trace)).pass,true);assert.equal(calls.replay.length,3);let changedCalls=0;W.YGOComboEngine.replay=()=>{changedCalls++;return{pass:false,status:'NEW_REPLAY_REJECTS'};};emptyFailure(await R.replay(trace),'FINAL_REPLAY_REJECTED');assert.equal(changedCalls,1);assert.equal(trace.replay.pass,true);
 });
 await test('Provider replay receipts cannot claim another backend or binding',async()=>{
  for(const proof of [{pass:true,backend:'other'},{pass:true,engineBinding:{coreHash:'other'}}]){const {R}=environment();general(R,{replay:()=>proof});const result=await R.search(request({general:true}));assert.equal(result.pass,false);assert.equal(result.lines.length,0);}
 });
 await test('Mutating a line during public replay invalidates the returned receipt',async()=>{
  const {R}=environment(),state=general(R),result=await R.search(request({general:true})),gate=deferred(),entered=deferred();state.replay=async()=>{entered.resolve();await gate.promise;return{pass:true};};const trace=result.lines[0],pending=R.replay(trace);await entered.promise;trace.actions[0].index=999;gate.resolve();emptyFailure(await pending,'ENGINE_INPUT_CHANGED');
 });
 await test('Stable signatures ignore key insertion order but strict bindings reject undefined and NaN',()=>{
  const {R}=environment();assert.equal(R.signature({z:1,a:{y:2,b:3}}),R.signature({a:{b:3,y:2},z:1}));for(const invalid of [{core:undefined},{core:NaN},{core:()=>true}])assert.throws(()=>R.signature(invalid),/ENGINE_BINDING_INVALID/);const cyclic={};cyclic.self=cyclic;assert.throws(()=>R.signature(cyclic),/ENGINE_BINDING_INVALID/);
 });
 await test('Action descriptions delegate safely and return plain labels without evaluating text',()=>{
  const {R}=environment(),state=general(R);assert.equal(R.describeAction({index:3},{backend:'ocgcore'}),'Core choice 3');state.describeAction=()=>{throw Error('No description');};assert.equal(R.describeAction({type:'NORMAL_SUMMON'},{backend:'ocgcore'}),'Invocación Normal');assert.equal(R.describeAction({type:'UNKNOWN'}),'Acción del motor · UNKNOWN');
 });
 await test('Rejected provider results retain bounded diagnostics without leaking candidates',async()=>{
  const diagnostics={coverage:{stopReasons:['max-ms-search']},stats:{nodes:2},scope:{bounded:true},tree:{complete:false,valueIsProofBound:false,nodes:[{id:0,status:'UNKNOWN'}]}};
  const {R}=environment(),state=general(R,{search:input=>({pass:false,status:'CORE_NOT_READY',lines:[line(input.spec)],candidates:[line(input.spec)],candidateCount:1,...diagnostics})}),result=await R.search(request({general:true}));emptyFailure(result,'CORE_NOT_READY');assert.equal(state.replayCalls.length,0);assert.equal(result.stats.nodes,2);assert.equal(result.coverage.stopReasons[0],'max-ms-search');assert.equal(result.tree.complete,false);assert.equal(result.tree.valueIsProofBound,false);assert.equal(result.tree.nodes[0].status,'UNKNOWN');diagnostics.stats.nodes=99;diagnostics.tree.nodes[0].status='ALTERED';assert.equal(result.stats.nodes,2);assert.equal(result.tree.nodes[0].status,'UNKNOWN');
 });
 const report={schema:'ygo-engine-router-tests/v1',pass:tests.every(value=>value.pass),total:tests.length,tests};console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
})().catch(cause=>{console.error(cause);process.exitCode=1;});

'use strict';
/* Actual click-capture adapter in a small DOM model. The sampler, scorer and
 * native workbench are explicit models; real packaged HTML has its own test. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('../src/app/universal-core-scenario.js');
const source=fs.readFileSync(path.join(__dirname,'../src/app/universal-deck-entry.js'),'utf8'),copy=structuredClone;
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return{promise,resolve};};
async function waitFor(test){const deadline=Date.now()+2000;while(Date.now()<deadline){if(test())return;await new Promise(resolve=>setImmediate(resolve));}throw Error('Model step timed out');}
const physical=deck=>deck.main.flatMap(row=>Array(row.qty).fill(row.id));
function declared(){
 const deck={main:Array.from({length:13},(_,i)=>({id:100+i,qty:3,name:'Fixture normal '+i})).concat([{id:113,qty:1}]),extra:[],side:[]};
 const openingIds=[100,101,102,103,104],remainingDeckIds=physical(deck);
 for(const id of openingIds)remainingDeckIds.splice(remainingDeckIds.indexOf(id),1);
 return{deck,openingIds,remainingDeckIds,context:{format:'tcg',opponentPolicy:'PASS',seed:'fixture-seed'}};
}
function formatDeclared(format){
 const size=C.policy(format).mainMin,main=[];
 for(let at=0,left=size;left;at++){const qty=Math.min(3,left);main.push({id:100+at,qty,name:'Format fixture '+at});left-=qty;}
 const deck={main,extra:[],side:[]},cards=physical(deck),handSize=C.policy(format).openingHandSize;
 return{deck,openingIds:cards.slice(0,handSize),remainingDeckIds:cards.slice(handSize),context:{format,opponentPolicy:'PASS',seed:'fixture-seed'}};
}
const supportedFormats=['tcg','traditional','ocg','speedDuel','rush'];
async function environment(options={}){
 const spec=copy(options.spec||declared());
 const state={spec,format:options.format||spec.context.format||'tcg',available:options.available!==false,
  binding:{coreHash:'model-core',cardDataHash:'model-data',scriptsCommit:'model-scripts'},samples:0,scores:0,runs:[],cancels:0,legacy:0,
  score:null,run:null,cancel:null};
 if(options.opening!==undefined)state.spec.openingIds=copy(options.opening);
 if(options.remaining!==undefined)state.spec.remainingDeckIds=copy(options.remaining);
 const listeners=new Map(),documentListeners=new Map(),elements=new Map();
 function element(value=''){
  const attributes=new Map();return{value,textContent:'',className:'',disabled:false,dataset:{},
   getAttribute:name=>attributes.has(name)?attributes.get(name):null,setAttribute:(name,val)=>attributes.set(name,String(val)),removeAttribute:name=>attributes.delete(name),
   closest:()=>null};
 }
 for(const [id,value]of Object.entries({mainYdkStatus:'',name:'Nombre original',date:'2026-12-26',arch:'Etiqueta original',
  ygoCausalSeed:'fixture-seed',ygoUniversalOrder:'first',ygoUniversalOpponentPolicy:'pass-optional',ygoUniversalHorizon:'1',ygoUniversalBudget:'14000',ygoUniversalGoal:'resources'}))elements.set(id,element(value));
 const button=element();button.textContent='CALCULAR ▶';button.closest=query=>query==='.main-calc-pad button.calc'?button:null;button.onclick=()=>state.legacy++;
 const hand=element();hand.querySelectorAll=()=>state.spec.openingIds.map(id=>({value:id?String(id):''}));elements.set('ygoCausalHand',hand);
 const W={deckState:state.spec.deck,CustomEvent:class{constructor(type){this.type=type;}},
  addEventListener:(type,fn)=>{if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);},
  dispatchEvent:event=>{for(const fn of listeners.get(event.type)||[])fn(event);},
  YGOUIState:{ready:Promise.resolve(),getFormatContext:()=>({format:state.format})},
  YGOFormats:{keyOf:value=>value},YGODataCatalog:{ready:options.ready||Promise.resolve()},YGOUniversalCoreScenario:C,
  YGOUpdates:{isPublishing:false},YGOUniversalRulesUpdater:{ready:Promise.resolve(),isBusy:false},
  YGOUniversalBackend:{capabilities:()=>({available:state.available,formats:options.formats||['tcg']}),binding:()=>copy(state.binding)}};
 function input(){return{...copy(state.spec),context:{...copy(state.spec.context),format:state.format,seed:elements.get('ygoCausalSeed').value||null,
  goingSecond:elements.get('ygoUniversalOrder').value==='second',nativeOpponentPolicy:elements.get('ygoUniversalOpponentPolicy').value,
  nativeOwnTurns:Number(elements.get('ygoUniversalHorizon').value)}};}
 const sampler=element();sampler.click=()=>{
  state.samples++;const cards=physical(W.deckState),size=C.policy(state.format).openingHandSize;state.spec.openingIds=cards.slice(0,size);state.spec.remainingDeckIds=cards.slice(size);
  state.spec.context.initialOrderSource='EXPLICIT_SEEDED_OR_IMPORTED';W.dispatchEvent(new W.CustomEvent('ygo-combo-results-invalidated'));
 };elements.set('ygoCausalSample',sampler);
 W.YGOComboWorkbench={ready:Promise.resolve(),isBusy:false,input};
 W.YGOAlpha537={fastCalculate:()=>{state.scores++;return state.score?state.score():{total:42,modelOnly:true};}};
 W.calculate=()=>{throw Error('The adapter must never call calculate');};
 W.YGOUniversalWorkbench={ready:Promise.resolve(),isBusy:false,input,
  async run(config){state.runs.push({config:copy(config),input:input()});return state.run?state.run(config):{
   pass:true,status:'VERIFIED_LIMITED_LINES',backend:'ocgcore',scope:{modelOnly:true},
   lines:[0,1].map(()=>({backend:'ocgcore',sourceSpec:input(),replay:{pass:true,status:'FRESH_NATIVE_REPLAY',modelOnly:true}}))};},
  cancel:()=>{state.cancels++;state.cancel?.();}};
 const D={readyState:'complete',getElementById:id=>elements.get(id)||null,querySelector:()=>button,
  addEventListener:(type,fn,capture)=>{if(!documentListeners.has(type))documentListeners.set(type,[]);documentListeners.get(type).push({fn,capture});}};
 function click(){
  const event={target:button,prevented:false,stopped:false,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;}};
  for(const listener of documentListeners.get('click')||[]){listener.fn(event);if(event.stopped)break;}
  if(!event.stopped)button.onclick();return event;
 }
 const context=vm.createContext({window:W,document:D,structuredClone,console,Date,Promise,Set,Number});
 vm.runInContext(source,context,{filename:'universal-deck-entry.js'});
 const entry=W.YGOUniversalDeckEntry;if(options.awaitReady!==false)assert.equal(await entry.ready,true);
 return{W,D,entry,state,elements,button,click,emit:type=>W.dispatchEvent(new W.CustomEvent(type))};
}
(async()=>{
 const checks=[];const test=async(name,work)=>{await work();checks.push({name,pass:true});console.log('PASS '+name);};
 await test('Main TCG click uses native workbench, preserves a declared opening and never invokes the original handler',async()=>{
  const h=await environment(),before=copy(h.state.spec),deck=h.W.deckState,row=deck.main[0];
  const event=h.click();await waitFor(()=>!h.entry.isBusy&&h.entry.report().last!==null);
  assert.equal(event.prevented,true);assert.equal(event.stopped,true);assert.equal(h.state.legacy,0);assert.equal(h.state.samples,0);
  assert.equal(h.state.scores,1);assert.equal(h.state.runs.length,1);assert.equal(h.W.deckState,deck);assert.equal(h.W.deckState.main[0],row);
  assert.deepEqual(h.state.spec,before);assert.equal(h.state.runs[0].config.spec,undefined);assert.equal(h.state.runs[0].config.limits.maxLines,5);
  assert.equal(h.entry.report().last.selection.mode,'DECLARED_OPENING_AND_ORDER');assert.equal(h.entry.report().last.freshReplayCount,2);
  assert.equal(h.elements.get('name').value,'Nombre original');assert.equal(h.elements.get('date').value,'2026-12-26');assert.equal(h.elements.get('arch').value,'Etiqueta original');
  assert(h.elements.get('mainYdkStatus').textContent.includes('Práctica: rival sin mano, campo ni mazo'));
 });
 await test('An empty opening uses the actual sampler control once and records its seed without reimporting the deck',async()=>{
  const h=await environment({opening:[]}),beforeDeck=h.W.deckState;
  const result=await h.entry.run();assert.equal(result.pass,true);assert.equal(h.state.samples,1);assert.equal(h.W.deckState,beforeDeck);
  assert.equal(h.entry.report().last.selection.mode,'SEEDED_SINGLE_OPENING');assert.equal(h.entry.report().last.selection.seed,'fixture-seed');
  assert.equal(h.entry.report().last.selection.openingIds.length,5);assert.equal(h.entry.report().last.selection.remainingCount,35);
  assert(h.elements.get('mainYdkStatus').textContent.includes('Semilla «fixture-seed»'));
 });
 await test('Declared Speed and Rush openings retain all four physical cards and their known remaining orders',async()=>{
  for(const format of ['speedDuel','rush']){
   const h=await environment({spec:formatDeclared(format),formats:supportedFormats}),before=JSON.stringify(h.state.spec),deck=h.W.deckState;
   const result=await h.entry.run();assert.equal(result.pass,true);assert.equal(h.state.samples,0);assert.equal(h.state.runs.length,1);
   assert.equal(h.W.deckState,deck);assert.equal(JSON.stringify(h.state.spec),before);
   const call=h.state.runs[0].input;assert.equal(call.openingIds.length,4);assert.equal(call.remainingDeckIds.length,format==='speedDuel'?16:36);
   assert.deepEqual([...call.openingIds,...call.remainingDeckIds].sort((a,b)=>a-b),physical(call.deck).sort((a,b)=>a-b));
   assert.equal(h.entry.report().last.selection.mode,'DECLARED_OPENING_AND_ORDER');
  }
 });
 await test('Five declared Speed cards are rejected intact rather than replaced by a four-card sample',async()=>{
  const spec=formatDeclared('speedDuel');spec.openingIds.push(spec.remainingDeckIds.shift());
  const h=await environment({spec,formats:supportedFormats}),before=JSON.stringify(h.state.spec),result=await h.entry.run();
  assert.equal(result.status,'NATIVE_DECK_ENTRY_HAND_REQUIRED');assert.equal(h.state.samples,0);assert.equal(h.state.runs.length,0);
  assert.equal(JSON.stringify(h.state.spec),before);
 });
 await test('An empty Speed opening samples four physical cards once and retains the sixteen-card known order',async()=>{
  const requests=[];
  for(let at=0;at<2;at++){
   const h=await environment({spec:formatDeclared('speedDuel'),opening:[],formats:supportedFormats}),before=JSON.stringify(h.W.deckState),deck=h.W.deckState;
   const result=await h.entry.run();assert.equal(result.pass,true);assert.equal(h.state.samples,1);assert.equal(h.state.runs.length,1);
   assert.equal(h.W.deckState,deck);assert.equal(JSON.stringify(h.W.deckState),before);
   assert.equal(h.entry.report().last.selection.mode,'SEEDED_SINGLE_OPENING');
   assert.equal(h.entry.report().last.selection.openingIds.length,4);assert.equal(h.entry.report().last.selection.remainingCount,16);
   const call=h.state.runs[0].input;assert.deepEqual([...call.openingIds,...call.remainingDeckIds].sort((a,b)=>a-b),physical(call.deck).sort((a,b)=>a-b));
   requests.push(JSON.stringify(call));
  }
  assert.equal(requests[0],requests[1]);
 });
 await test('Five explicit zeros are empty while a partial hand is never replaced by a new sample',async()=>{
  const empty=await environment({opening:[0,0,0,0,0]});assert.equal((await empty.entry.run()).pass,true);assert.equal(empty.state.samples,1);
  const partial=await environment({opening:[100,0,0,0,0]}),before=copy(partial.state.spec);
  const result=await partial.entry.run();assert.equal(result.status,'NATIVE_DECK_ENTRY_HAND_REQUIRED');assert.equal(partial.state.samples,0);
  assert.equal(partial.state.runs.length,0);assert.deepEqual(partial.state.spec,before);assert.equal(partial.state.scores,1);
 });
 await test('Four visible empty Speed or Rush selects sample the format-specific physical opening once',async()=>{
  for(const format of ['speedDuel','rush']){
   const h=await environment({spec:formatDeclared(format),opening:[0,0,0,0],formats:supportedFormats}),before=JSON.stringify(h.W.deckState);
   const result=await h.entry.run();assert.equal(result.pass,true);assert.equal(h.state.samples,1);assert.equal(h.state.runs.length,1);
   assert.equal(JSON.stringify(h.W.deckState),before);assert.equal(h.entry.report().last.selection.mode,'SEEDED_SINGLE_OPENING');
   const call=h.state.runs[0].input;assert.equal(call.openingIds.length,4);assert.equal(call.remainingDeckIds.length,format==='speedDuel'?16:36);
   assert.deepEqual([...call.openingIds,...call.remainingDeckIds].sort((a,b)=>a-b),physical(call.deck).sort((a,b)=>a-b));
  }
 });
 await test('A partial four-card Speed or Rush opening remains intact and is never resampled',async()=>{
  for(const format of ['speedDuel','rush']){
   const h=await environment({spec:formatDeclared(format),opening:[100,0,0,0],formats:supportedFormats}),before=copy(h.state.spec);
   const result=await h.entry.run();assert.equal(result.status,'NATIVE_DECK_ENTRY_HAND_REQUIRED');assert.equal(h.state.samples,0);
   assert.equal(h.state.runs.length,0);assert.deepEqual(h.state.spec,before);
  }
 });
 await test('Empty selections with the wrong format hand size are rejected without resampling',async()=>{
  for(const [format,opening]of [['speedDuel',[0,0,0,0,0]],['rush',[0,0,0,0,0]],['tcg',[0,0,0,0]]]){
   const h=await environment({spec:formatDeclared(format),opening,formats:supportedFormats}),before=copy(h.state.spec);
   const result=await h.entry.run();assert.equal(result.status,'NATIVE_DECK_ENTRY_HAND_REQUIRED');assert.equal(h.state.samples,0);
   assert.equal(h.state.runs.length,0);assert.deepEqual(h.state.spec,before);
  }
 });
 await test('The main single-hand operation forwards the selected General search budget when its API exists',async()=>{
  const h=await environment(),selected={maxMs:60000,maxNodes:800,maxResponses:72,maxQueue:2560,maxChoices:256,maxWork:10000,maxLines:5};
  h.elements.get('ygoUniversalBudget').value='60000';h.W.YGOUniversalWorkbench.searchLimits=()=>copy(selected);
  const before=copy(h.state.spec),result=await h.entry.run();assert.equal(result.pass,true);assert.deepEqual(h.state.runs[0].config.limits,selected);
  assert.deepEqual(h.state.spec,before);assert.equal(h.entry.report().last.limits.maxMs,60000);
  const fallback=await environment();assert.equal((await fallback.entry.run()).pass,true);assert.equal(fallback.state.runs[0].config.limits.maxMs,14000);
 });
 await test('Changing the selected budget during asynchronous scoring cancels before any child search',async()=>{
  const h=await environment(),entered=deferred(),finished=deferred();h.elements.get('ygoUniversalBudget').value='60000';
  h.W.YGOUniversalWorkbench.searchLimits=()=>({maxMs:Number(h.elements.get('ygoUniversalBudget').value),maxLines:5});
  h.state.score=async()=>{entered.resolve();return finished.promise;};const job=h.entry.run();await entered.promise;
  h.elements.get('ygoUniversalBudget').value='120000';h.emit('ygo-ui-state-updated');finished.resolve({total:42});
  const result=await job;assert.equal(result.status,'NATIVE_DECK_ENTRY_CONTEXT_CHANGED');assert.equal(h.state.samples,0);assert.equal(h.state.runs.length,0);
 });
 await test('Multiple-hand batches retain their separate per-sample budget when the General preset changes',async()=>{
  const h=await environment();h.elements.get('ygoUniversalBudget').value='60000';h.W.YGOUniversalWorkbench.searchLimits=()=>({maxMs:60000,maxLines:5});
  let captured=null;h.W.YGOUniversalSamplesWorkbench={enabled:()=>true,config:()=>({count:2,seed:'model-batch'}),
   run:async options=>{captured=copy(options);return{pass:true,status:'VERIFIED_MODEL_BATCH',completedSamples:2,lines:[{backend:'ocgcore',replay:{pass:true,status:'FRESH_NATIVE_REPLAY',modelOnly:true}}]};}};
  assert.equal((await h.entry.run()).pass,true);assert.equal(captured.fromMain,true);assert.equal(captured.limits.maxMs,6000);
  assert.equal(captured.limits.maxNodes,160);assert.equal(h.state.runs.length,0);
 });
 await test('A chosen hand with unknown or incomplete remaining order is retained and never fabricates draws',async()=>{
  for(const remaining of [null,[],[100]]){
   const h=await environment({remaining}),before=copy(h.state.spec),result=await h.entry.run();
   assert.equal(result.pass,false);assert.equal(h.state.samples,0);assert.equal(h.state.runs.length,0);assert.deepEqual(h.state.spec,before);
   assert(['NATIVE_DECK_ENTRY_ORDER_REQUIRED','NATIVE_DECK_ENTRY_ORDER_INCOMPLETE'].includes(result.status));
  }
 });
 await test('Mismatched physical copies are rejected without resampling the declared scenario',async()=>{
  const h=await environment();h.state.spec.openingIds=[999,101,102,103,104];
  const result=await h.entry.run();assert.equal(result.status,'NATIVE_DECK_ENTRY_PHYSICAL_COPIES');assert.equal(h.state.samples,0);assert.equal(h.state.runs.length,0);
 });
 await test('Other formats and unavailable native browsers keep the original handler and legacy APIs intact',async()=>{
  for(const options of [{format:'ocg'},{available:false}]){
   const h=await environment(options),calculate=h.W.calculate,event=h.click();
   assert.equal(event.stopped,false);assert.equal(event.prevented,false);assert.equal(h.state.legacy,1);assert.equal(h.state.runs.length,0);
   assert.equal(h.W.calculate,calculate);assert.equal((await h.entry.run()).status,'NATIVE_DECK_ENTRY_NOT_APPLICABLE');
  }
 });
 await test('Double clicks cannot start a second search and the existing button label and state are restored',async()=>{
  const h=await environment(),entered=deferred(),finished=deferred(),label=h.button.textContent;
  h.state.run=async()=>{entered.resolve();return finished.promise;};h.click();await entered.promise;
  assert.equal(h.button.disabled,true);assert.equal(h.button.getAttribute('aria-busy'),'true');assert.equal(h.button.textContent,label);
  assert.equal(h.click().stopped,true);assert.equal((await h.entry.run()).status,'NATIVE_DECK_ENTRY_ALREADY_RUNNING');assert.equal(h.state.runs.length,1);
  finished.resolve({pass:false,status:'NO_VERIFIED_TERMINAL_LINES',lines:[]});await waitFor(()=>!h.entry.isBusy);
  assert.equal(h.button.disabled,false);assert.equal(h.button.getAttribute('aria-busy'),null);assert.equal(h.button.textContent,label);
 });
 await test('Changing deck or format while readiness is pending cannot start a different scenario',async()=>{
  for(const change of [h=>{h.W.deckState.main[0].id=999;},h=>{h.state.format='ocg';}]){
   const gate=deferred(),h=await environment({ready:gate.promise,awaitReady:false});h.click();change(h);h.emit('ygo-ui-state-updated');gate.resolve();
   await waitFor(()=>!h.entry.isBusy&&h.entry.report().last!==null);
   assert.equal(h.entry.report().last.status,'NATIVE_DECK_ENTRY_CONTEXT_CHANGED');assert.equal(h.state.scores,0);assert.equal(h.state.runs.length,0);
  }
 });
 await test('Changes during asynchronous fast scoring abort before sampling or native execution',async()=>{
  const h=await environment({opening:[]}),entered=deferred(),finished=deferred();h.state.score=async()=>{entered.resolve();return finished.promise;};
  const job=h.entry.run();await entered.promise;h.W.deckState.main[0].id=999;h.emit('ygo-ui-state-updated');finished.resolve({total:42});
  const result=await job;assert.equal(result.status,'NATIVE_DECK_ENTRY_CONTEXT_CHANGED');assert.equal(h.state.samples,0);assert.equal(h.state.runs.length,0);
 });
 await test('Explicit cancellation reaches only the main operation native search and rejects its late result',async()=>{
  const h=await environment(),entered=deferred(),finished=deferred();h.state.run=async()=>{entered.resolve();return finished.promise;};
  h.state.cancel=()=>finished.resolve({pass:false,status:'CANCELLED_OR_STALE',lines:[]});
  const job=h.entry.run();await entered.promise;h.entry.cancel();const result=await job;
  assert.equal(h.state.cancels,1);assert.equal(result.status,'NATIVE_DECK_ENTRY_CANCELLED');assert.equal(result.lines.length,0);assert.equal(h.button.disabled,false);
 });
 await test('Context changes during search cancel it and hide the obsolete completion',async()=>{
  const h=await environment(),entered=deferred(),finished=deferred();h.state.run=async()=>{entered.resolve();return finished.promise;};
  h.state.cancel=()=>finished.resolve({pass:false,status:'CANCELLED_OR_STALE',lines:[]});
  const job=h.entry.run();await entered.promise;h.elements.get('ygoUniversalHorizon').value='2';h.emit('ygo-combo-scenario-updated');
  const result=await job;assert.equal(result.status,'NATIVE_DECK_ENTRY_CONTEXT_CHANGED');assert.equal(h.state.cancels,1);assert.equal(h.entry.report().last.freshReplayCount,0);
 });
 await test('Visible second-player, rival-policy and horizon choices reach the workbench unchanged',async()=>{
  const h=await environment();h.elements.get('ygoUniversalOrder').value='second';h.elements.get('ygoUniversalHorizon').value='3';
  h.elements.get('ygoUniversalOpponentPolicy').value='explore-declared';h.state.spec.opponentDeck=copy(h.state.spec.deck);
  h.state.spec.opponentOpeningIds=copy(h.state.spec.openingIds);h.state.spec.opponentRemainingDeckIds=copy(h.state.spec.remainingDeckIds);
  assert.equal((await h.entry.run()).pass,true);const call=h.state.runs[0];
  assert.equal(call.input.context.goingSecond,true);assert.equal(call.input.context.nativeOwnTurns,3);
  assert.equal(call.input.context.nativeOpponentPolicy,'explore-declared');assert.deepEqual(call.input.opponentDeck,h.state.spec.opponentDeck);
  assert.equal(call.config.limits.maxResponses,96);assert.equal(h.entry.report().last.opponent.mode,'DECLARED_SCENARIO');
  assert(h.elements.get('mainYdkStatus').textContent.includes('Rival declarado; resultado condicionado'));
 });
 await test('The adapter rejects unverified results and never claims a win rate or global best-five guarantee',async()=>{
  const h=await environment();h.state.run=async()=>({pass:true,status:'MODEL_UNVERIFIED',lines:[{backend:'ocgcore',replay:{pass:false}}]});
  const result=await h.entry.run();assert.equal(result.status,'NATIVE_DECK_ENTRY_REPLAY_REQUIRED');assert.equal(result.pass,false);
  assert.equal(h.entry.report().globalOptimalityProven,false);assert.equal(h.entry.report().winRateMeasured,false);
 });
 await test('Completed main results are marked stale when the visible hand subsequently changes',async()=>{
  const h=await environment();assert.equal((await h.entry.run()).pass,true);
  h.state.spec.openingIds=[101,101,102,103,104];h.emit('ygo-combo-results-invalidated');
  assert.equal(h.entry.report().last,null);assert.equal(h.entry.report().status,'NATIVE_DECK_ENTRY_RESULTS_STALE');
 });
 await test('A missing fast scorer does not recurse through calculate and a failed scorer does not invent a score',async()=>{
  const missing=await environment();delete missing.W.YGOAlpha537;assert.equal((await missing.entry.run()).pass,true);
  assert.equal(missing.entry.report().last.scoreAvailable,false);
  const failed=await environment();failed.state.score=()=>{throw Error('Explicit fixture score failure');};
  assert.equal((await failed.entry.run()).pass,true);assert.equal(failed.entry.report().last.scoreAvailable,false);
  assert.equal(failed.entry.report().last.scoreError,'Explicit fixture score failure');
 });
 console.log(JSON.stringify({schema:'ygo-universal-deck-entry-model-tests/v1',pass:true,checks,
  fixture:'Small DOM and child API models; no native engine or browser execution',nativeEngineExecuted:false}));
})().catch(error=>{console.error(error);process.exitCode=1;});

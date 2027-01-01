'use strict';
/* Execute the real Combo UI/event code with explicit DOM, engine and backend
 * models. This does not execute a native engine or a packaged HTML. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),sourcePath='src/app/combo-workbench.js',source=fs.readFileSync(path.join(root,sourcePath),'utf8'),copy=structuredClone;
const physical=deck=>deck.main.flatMap(row=>Array(row.qty??1).fill(Number(row.id??row.cardId)));
const fingerprint=deck=>JSON.stringify(['main','extra','side'].map(zone=>(deck[zone]||[]).map(row=>[Number(row.id??row.cardId),Number(row.qty??1)]).sort((a,b)=>a[0]-b[0])));
function declared(format='tcg'){
 const size=format==='speedDuel'?20:40,main=[];
 for(let at=0,left=size;left;at++){const qty=Math.min(3,left);main.push({id:100+at,qty,name:'Physical card '+at,metadataSourceCommit:'old-data',catalogueFingerprint:'old-catalogue'});left-=qty;}
 const deck={main,extra:[{id:200,qty:1}],side:[{id:201,qty:1}]},ids=physical(deck),handSize=['speedDuel','rush'].includes(format)?4:5;
 return{deck,openingIds:ids.slice(0,handSize),remainingDeckIds:ids.slice(handSize),opponentDeck:copy(deck),opponentOpeningIds:ids.slice(-handSize),opponentRemainingDeckIds:ids.slice(0,-handSize),
  context:{format,duelMode:false,goingSecond:false,opponentPolicy:'PASS',seed:'physical-seed'}};
}
async function environment(format='tcg'){
 const elements=new Map(),listeners=new Map(),events=[],model={format,contextRevision:1,catalogueBumpsContext:true,formatContext:{format,event:{id:'declared-event'}},binding:'original-binding',search:null,validation:null,playback:null};
 function element(tag='div'){
  return{tagName:tag.toUpperCase(),children:[],style:{},dataset:{},value:'',disabled:false,textContent:'',options:[],classList:{contains:()=>true},
   append(...nodes){this.children.push(...nodes);if(tag==='select')this.options.push(...nodes);},prepend(...nodes){this.children.unshift(...nodes);},replaceChildren(...nodes){this.children=nodes;},
   addEventListener(type,fn){this['on'+type]=fn;},setAttribute(){},remove(){},scrollIntoView(){},
   querySelector(selector){return selector==='option[value="RESPONSES_EXPLICIT"]'?explicitOption:null;},
   querySelectorAll(selector){if(selector==='select')return this.children.flatMap(node=>node.tagName==='SELECT'?[node]:node.querySelectorAll?.(selector)||[]);return[];}};
 }
 const explicitOption=element('option');
 for(const match of source.matchAll(/id="([^"]+)"/g))elements.set(match[1],element());
 elements.set('comboWorkbench',element());elements.get('comboWorkbench').querySelector=()=>null;
 for(const[id,value]of Object.entries({ygoCausalGoal:'mechaba',ygoCausalPolicy:'PASS',ygoCausalSeed:'physical-seed',ygoUniversalOrder:'first',ygoUniversalOpponentPolicy:'pass-optional',ygoUniversalHorizon:'1'})){
  if(!elements.has(id))elements.set(id,element());elements.get(id).value=value;
 }
 const emit=(type,detail)=>{const event={type,detail};events.push(type);const handlers=listeners.get(type)||[];for(const capture of [true,false])for(const row of handlers.slice())if(row.capture===capture)row.fn(event);};
 const W={deckState:declared(format).deck,__YGO_ENGINE_READY:Promise.resolve(),
  CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail;}},
  addEventListener(type,fn,capture=false){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push({fn,capture:capture===true});},
  dispatchEvent:event=>emit(event.type,event.detail),YGOUpdates:{isPublishing:false},
  YGOAlpha973:{activeFormatKey:()=>model.format},YGO_BUILD_MANIFEST:{buildId:'same-model-build',catalogSha256:'embedded-catalogue'},YGO_CATALOG_MANIFEST:{cardsSha256:'original-catalogue'},
  BANLIST_PROFILES:{tcg:{date:'2026-12-31',data:[[100,3]]}},
  YGOUIState:{ready:Promise.resolve(),get contextVersion(){return model.contextRevision;},getFormatContext:()=>copy(model.formatContext),sync:()=>emit('ygo-ui-state-updated')},
  YGOFormats:{keyOf:value=>({speedduel:'speedDuel',tcgtraditional:'tcgTraditional'})[String(value).toLowerCase()]||String(value).toLowerCase(),snapshotIdentity:value=>JSON.stringify(value)},
  YGODataCatalog:{ready:Promise.resolve(),lookup:id=>({id,name:'Current '+id}),rulesCard:id=>({id,name:'Current '+id})},
  YGOUniversalCoreScenario:{policy:value=>({openingHandSize:['speedDuel','rush'].includes(value)?4:5})},
  YGORecommendations:{validateGoal:copy,goalMatches:()=>false,goalProgress:()=>({achieved:false})},
  YGOStrategy:{exactHandEvent:()=>({probability:0.25}),evaluateLines:()=>({lines:[],modelOnly:true})},
  YGOComboEngine:{version:'explicit-model-engine',deckFingerprint:fingerprint,capabilities:()=>({responseProviders:['VEILER','IMPERM'],opponentPolicies:['ASH_EXPLICIT']}),
   createState:spec=>({context:copy(spec.context),provenance:{...copy(spec),setup:copy(spec.setup||null)},modelOnly:true}),
   search:async(initial,options)=>model.search?model.search(initial,options):({pass:true,status:'MODEL_ONLY',lines:[],candidateCount:0})},
  YGOUniversalBackend:{ready:Promise.resolve(),capabilities:()=>({available:true,formats:['tcg','speedDuel','rush']}),nativeBinding:()=>({binding:model.binding}),
   async validateScenario(spec){assert.deepEqual([...spec.openingIds,...spec.remainingDeckIds].sort((a,b)=>a-b),physical(spec.deck).sort((a,b)=>a-b));if(model.validation)await model.validation();}},
  YGOApp:{ydk:{async importText(text){const deck={main:[],extra:[],side:[]};let zone='main';for(const line of text.split('\n')){if(line==='#extra')zone='extra';else if(line==='!side')zone='side';else if(/^\d+$/.test(line)){const id=Number(line),row=deck[zone].find(row=>row.id===id);if(row)row.qty++;else deck[zone].push({id,qty:1,name:'Imported '+id,metadataSourceCommit:'old-data',catalogueFingerprint:'old-catalogue'});}}W.deckState=deck;emit('ygo-ui-state-updated');return{pass:true};}}}};
 const D={readyState:'complete',head:element('head'),getElementById:id=>elements.get(id)||null,createElement:element,querySelector:selector=>selector.startsWith('.fmt[')?{classList:{contains:()=>true},click(){}}:null};
 // Match the actual ordering: UIState is ready before Combo installs and emits
 // its nested UI notification synchronously from its catalogue listener.
 W.addEventListener('ygo-catalog-updated',()=>{if(model.catalogueBumpsContext)model.contextRevision++;emit('ygo-ui-state-updated');});
 W.addEventListener('ygo-combo-results-invalidated',()=>{model.playback=null;});
 const scope=vm.createContext({window:W,document:D,CustomEvent:W.CustomEvent,structuredClone,AbortController,console,Promise,URL,Blob,setTimeout,clearTimeout});
 vm.runInContext(source,scope,{filename:sourcePath});assert.equal(await W.YGOComboWorkbench.ready,true);
 async function load(spec=declared(format),native=true){if(native)await W.YGOComboWorkbench.loadNativeScenario(spec);else await W.YGOComboWorkbench.loadScenario(spec);return copy(W.YGOComboWorkbench.nativeInput());}
 function catalogue(reason='NATIVE_RULES_COORDINATED',{hash='new-catalogue',binding='new-binding',publishing=false,change}={}){
  W.YGO_CATALOG_MANIFEST.cardsSha256=hash;model.binding=binding;
  for(const zone of ['main','extra','side'])for(const row of W.deckState[zone])Object.assign(row,{metadataSourceCommit:'new-data',catalogueFingerprint:hash,technicalSourceMatched:true,metadataVerified:true});
  change?.();W.YGOUpdates.isPublishing=publishing;emit('ygo-catalog-updated',{reason});W.YGOUpdates.isPublishing=false;
 }
 return{W,model,elements,events,emit,load,catalogue,combo:W.YGOComboWorkbench};
}
function semanticInput(input){const value=copy(input);for(const key of ['dataVersion','formatContextVersion'])delete value.context[key];for(const zone of ['main','extra','side'])for(const row of value.deck[zone])for(const key of ['metadataSourceCommit','catalogueFingerprint','technicalSourceMatched','metadataVerified'])delete row[key];return value;}
const checks=[];async function test(name,work){await work();checks.push(name);console.log('PASS '+name);}
(async()=>{
 await test('Automatic catalogue installation retains five plus thirty-five, false context flags, seed and rival while rebinding input',async()=>{
  const h=await environment(),before=await h.load();await h.combo.run();assert(h.combo.report().search);h.model.playback='old-binding-video';
  h.catalogue();const after=h.combo.nativeInput();
  assert.deepEqual(semanticInput(after),semanticInput(before));assert.equal(after.openingIds.length,5);assert.equal(after.remainingDeckIds.length,35);
  assert.equal(after.context.duelMode,false);assert.equal(after.context.goingSecond,false);assert.equal(after.context.dataVersion,'new-catalogue');assert.equal(after.context.formatContextVersion,2);
  assert.equal(h.combo.report().search,null);assert.equal(h.combo.report().strategy,null);assert.equal(h.combo.report().simulation,null);assert.equal(h.model.playback,null);
  assert.equal(h.elements.get('ygoCausalResults').children.length,0);assert.equal(h.combo.report().status,'CURRENT_CONTEXT');
 });
 await test('Catalogue repair, compensation and rollback preserve declaration and selected imported response policy',async()=>{
  for(const reason of ['NATIVE_RULES_REPAIRED','NATIVE_PUBLICATION_RECOVERED','EMBEDDED_BASE_SELECTED']){
   const h=await environment(),spec=declared();spec.context={...spec.context,goingSecond:true,duelMode:true,opponentPolicy:'RESPONSES_EXPLICIT',responseTypes:['VEILER','IMPERM'],responsePolicy:'CHOICE_BRANCHES',priorityMode:true,triggerOrderMode:true};spec.setup={placements:[{player:1,zone:'monster',id:200}]};
   const before=await h.load(spec,false);h.catalogue(reason,{publishing:true});
   assert.deepEqual(semanticInput(h.combo.nativeInput()),semanticInput(before));assert.equal(h.elements.get('ygoCausalPolicy').value,'RESPONSES_EXPLICIT');
  }
 });
 await test('Speed and Rush retain four-card hands, complete orders and their declared format evidence',async()=>{
  for(const format of ['speedDuel','rush']){const h=await environment(format),before=await h.load();h.catalogue();const after=h.combo.nativeInput();assert.deepEqual(semanticInput(after),semanticInput(before));assert.equal(after.openingIds.length,4);assert.deepEqual(after.formatContext,h.model.formatContext);}
 });
 await test('Binding-only catalogue events invalidate results even with unchanged hash and context revision',async()=>{
  const h=await environment(),before=await h.load();await h.combo.run();h.model.playback='old-binding-video';
  h.model.catalogueBumpsContext=false;
  h.catalogue('NATIVE_RULES_COORDINATED',{hash:before.context.dataVersion});
  assert.deepEqual(semanticInput(h.combo.nativeInput()),semanticInput(before));assert.equal(h.combo.lastSearch,null);assert.equal(h.model.playback,null);
 });
 await test('Pending analysis is cancelled and its late completion cannot restore old results after catalogue replacement',async()=>{
  const h=await environment();await h.load();let entered,finish;const started=new Promise(resolve=>{entered=resolve;}),gate=new Promise(resolve=>{finish=resolve;});let signal;
  h.model.search=async(initial,options)=>{signal=options.signal;entered();await gate;return{pass:true,lines:[],candidateCount:0};};
  const pending=h.combo.run();await started;const before=h.combo.nativeInput();h.catalogue();assert.equal(signal.aborted,true);finish();const result=await pending;
  assert.equal(result.status,'CANCELLED_OR_STALE');assert.equal(h.combo.lastSearch,null);assert.deepEqual(semanticInput(h.combo.nativeInput()),semanticInput(before));
 });
 await test('Physical passcode, quantity and zone changes still clear the own declaration during catalogue events',async()=>{
  for(const change of [h=>{h.W.deckState.main[0].id=999;},h=>{h.W.deckState.main[0].qty=2;},h=>{h.W.deckState.side.push(h.W.deckState.extra.pop());}]){
   const h=await environment();await h.load();h.catalogue('NATIVE_RULES_COORDINATED',{change:()=>change(h)});const input=h.combo.nativeInput();assert.deepEqual(input.openingIds,[]);assert.equal(input.remainingDeckIds,undefined);assert.equal(input.context.duelMode,undefined);
  }
 });
 await test('Real format, format evidence, banlist and build changes still reset declaration within catalogue events',async()=>{
  for(const change of [h=>{h.model.format='rush';},h=>{h.model.formatContext.event.id='different-event';},h=>{h.W.BANLIST_PROFILES.tcg.data=[[100,1]];},h=>{h.W.YGO_BUILD_MANIFEST.buildId='other-build';}]){
   const h=await environment();await h.load();h.catalogue('NATIVE_RULES_COORDINATED',{change:()=>change(h)});assert.deepEqual(h.combo.nativeInput().openingIds,[]);
  }
 });
 await test('A user context revision immediately after a catalogue event is not treated as automatic',async()=>{
  const h=await environment();await h.load();h.catalogue();assert.equal(h.combo.nativeInput().openingIds.length,5);
  h.model.contextRevision++;h.emit('ygo-ui-state-updated');assert.deepEqual(h.combo.nativeInput().openingIds,[]);assert.deepEqual(h.combo.report().scenarioContext,{});
 });
 await test('Ordinary user deck, format and context changes retain the existing reset behavior',async()=>{
  for(const change of [h=>{h.W.deckState.main[0].id=999;},h=>{h.model.format='rush';},h=>{h.model.contextRevision++;h.model.formatContext.event.id='user-event';}]){
   const h=await environment();await h.load();change(h);h.emit('ygo-ui-state-updated');assert.deepEqual(h.combo.nativeInput().openingIds,[]);
  }
 });
 await test('A silent catalogue change remains stale and publishing still blocks scenario access',async()=>{
  const h=await environment();await h.load();h.W.YGO_CATALOG_MANIFEST.cardsSha256='silent-change';assert.throws(()=>h.combo.nativeInput(),/STALE_SCENARIO_CONTEXT/);
  h.W.YGOUpdates.isPublishing=true;assert.throws(()=>h.combo.nativeInput(),/CATALOGUE_UPDATE_IN_PROGRESS/);
 });
 await test('Scenario imports still reject a binding changed while validation is pending',async()=>{
  const h=await environment();await h.load();let entered,finish;const started=new Promise(resolve=>{entered=resolve;}),gate=new Promise(resolve=>{finish=resolve;});h.model.validation=async()=>{entered();await gate;};
  const pending=h.combo.loadNativeScenario(declared());await started;h.model.binding='racing-binding';finish();await assert.rejects(pending,/STALE_SCENARIO_CONTEXT/);
 });
 console.log(JSON.stringify({schema:'ygo-combo-catalogue-preservation-model/v1',pass:true,checks,sourceHashes:Object.fromEntries([sourcePath,'tests/combo_catalogue_preservation.cjs'].map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')])),nativeEngineExecuted:false,packagedHtmlExecuted:false}));
})().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
/* Changed values and new IDs below are synthetic runtime fixtures. They check
 * context/rule boundaries against real modules, not external source evidence. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {webcrypto,createHash}=require('node:crypto'),ROOT=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(ROOT,name),'utf8'),json=name=>JSON.parse(read(name)),clone=structuredClone,plain=value=>JSON.parse(JSON.stringify(value));
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex'),tests=[];
async function test(name,fn){try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}}
class Event{constructor(type,init={}){this.type=type;this.detail=init.detail;}}
function storeFixture(){let value={current:null,previous:null,meta:{},revision:0};return{ready:Promise.resolve(),status:()=>({available:true,durable:true,status:'TEST_TRANSACTION_STORE'}),load:async()=>clone(value),commit:async(channel,payload,meta={},options={})=>(value={current:clone(payload),previous:value.current??clone(options.initialPrevious??null),meta:clone(meta),revision:value.revision+1},clone(value)),rollback:async()=>(value={...value,current:value.previous,previous:value.current,revision:value.revision+1},clone(value))};}
async function harness(){
 const rows=json('src/data/cards.json'),manifest=json('src/data/catalog-manifest.json'),fixture=json('examples/Arquetipo_Invoked.json'),listeners=new Map();
 const policy=read('src/modules/085-ygo-alpha-1216-canonical-release.js').match(/const KONAMI_TCG1125=Object\.freeze\((\{[^\n]+\})\);/),restrictions=Object.entries(JSON.parse(policy[1])).flatMap(([max,names])=>names.map(name=>({name,max:Number(max)})));
 const W={crypto:webcrypto,YGO_CATALOG_MANIFEST:clone(manifest),YGO_BUILD_MANIFEST:{buildId:'runtime-rule-context-test',catalogSha256:manifest.cardsSha256},YGOUpdates:{isPublishing:false},YGOUpdateStore:storeFixture(),
  CARD_CATALOG:rows.map(row=>({id:row[0],name:row[1],desc:row[2],source:row[6]})),getEmbeddedDB:async()=>rows,BANLIST_PROFILES:{tcg:{date:'19/10/2026',data:restrictions}},
  addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);},dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event);return true;}};
 const ctx=vm.createContext({window:W,structuredClone,console,Date,Promise,setTimeout,clearTimeout,performance,TextEncoder,CustomEvent:Event,crypto:webcrypto});
 const load=name=>vm.runInContext(read('src/app/'+name+'.js'),ctx,{filename:name+'.js'});
 load('catalog');await W.YGODataCatalog.ready;
 for(const name of ['combo-engine','archetypes','duel-phases','responses','archetypes-expanded','blue-eyes-duel','monster-reborn','priority-chain','strategy','recommendations','draw-uncertainty','draw-continuation','draw-sequences'])load(name);
 await Promise.resolve();
 const E=W.YGOComboEngine,H=E.helpers;
 const fillers=[...new Set(fixture.deck.main.filter(row=>![86120751,74063034].includes(row.id)).map(row=>row.id).concat([27125110,46986414,32012841,48305365,32452818]))];
 function deck(wanted=[],extra=[]){const main=new Map(),extras=new Map();for(const id of wanted)main.set(id,(main.get(id)||0)+1);let count=wanted.length;
  for(const id of fillers){if(count>=40)break;if(main.has(id))continue;const qty=Math.min(3,40-count);main.set(id,qty);count+=qty;}
  assert.equal(count,40);for(const id of extra)extras.set(id,(extras.get(id)||0)+1);return{main:[...main].map(([id,qty])=>({id,qty})),extra:[...extras].map(([id,qty])=>({id,qty})),side:[]};}
 function opening(deck,wanted=[],reserved=[]){const avail=new Map(deck.main.map(row=>[row.id,row.qty])),hand=[...wanted];for(const id of [...wanted,...reserved]){assert((avail.get(id)||0)>0,'Missing '+id);avail.set(id,avail.get(id)-1);}
  for(const [id,count]of avail)for(let n=0;n<count&&hand.length<5;n++)hand.push(id);assert.equal(hand.length,5);return hand;}
 function remaining(deck,hand){const out=deck.main.flatMap(row=>Array(row.qty).fill(row.id));for(const id of hand)out.splice(out.indexOf(id),1);return out;}
 function make(options={}){const placements=options.placements||[],hands=options.hands||[[],[]],decks=[0,1].map(player=>deck([...(options.cards?.[player]||[]),...hands[player],...placements.filter(row=>row.player===player&&row.from!=='extra').map(row=>row.cardId)],[...(options.extras?.[player]||[]),...placements.filter(row=>row.player===player&&row.from==='extra').map(row=>row.cardId)]));
  const opened=decks.map((d,p)=>opening(d,hands[p],placements.filter(row=>row.player===p&&row.from!=='extra').map(row=>row.cardId))),orders=decks.map((d,p)=>remaining(d,opened[p]));
  const spec={deck:decks[0],openingIds:opened[0],remainingDeckIds:orders[0],opponentDeck:decks[1],opponentOpeningIds:opened[1],opponentRemainingDeckIds:orders[1],setup:{turn:options.turn??2,phase:options.phase||'MAIN 1',activePlayer:options.activePlayer??0,placements:clone(placements)},context:{format:'tcg',duelMode:true,opponentPolicy:'RESPONSES_EXPLICIT',responseTypes:['MECHABA','ASH'],...options.context}};
  const state=E.createState(spec);return{spec,deck:decks[0],state};}
 function payload(nextRows){const data=clone(nextRows),m=clone(manifest),families={},aliases={};for(const row of data){families[row[6]]=(families[row[6]]||0)+1;if(row[13])aliases[row[0]]=row[13];}
  const unknown=data.filter(row=>(row[3]&1)&&(!Number.isFinite(row[8])||!Number.isFinite(row[9]))).map(row=>row[0]);Object.assign(m,{hashEncoding:'JSON.stringify/UTF-8',cardsSha256:sha(data),cardCount:data.length,sourceFamilies:families,aliases,unknownSourceCount:m.unmatchedLegacyRows.length,matchedSourceCount:data.length-m.unmatchedLegacyRows.length,unknownMonsterIds:unknown,unknownMonsterCount:unknown.length});
  return{schema:'ygo-runtime-catalogue/v1',hashEncoding:'JSON.stringify/UTF-8',sourceCommit:m.sourceCommit,checkedAt:new Date().toISOString(),rows:data,manifest:m};}
 const uid=(state,player,zone,id)=>state.zones[player][zone].find(item=>Number(H.card(item).id)===id)?.uid;
 function line(before,actions){const after=actions.at(-1).after;return{before:clone(before),after:clone(after),state:clone(after),actions:clone(actions),context:clone(before.context),deckFingerprint:before.deckFingerprint,scope:E.version,certified:false,globalOptimalityProven:false};}
 return{W,E,H,rows,manifest,fixture,deck,make,payload,uid,line};
}
async function verifyWorkbenchContexts(){
 const {harness:baselineHarness}=require('./combo_engine.cjs'),{W,E,fixture}=await baselineHarness(true),nodes=new Map();
 const node=(tag='div')=>({tagName:tag.toUpperCase(),value:'',children:[],style:{},dataset:{},disabled:false,textContent:'',classList:{contains:()=>true},setAttribute(){},removeAttribute(){},addEventListener(){},querySelector(){return null;},querySelectorAll(){return[];},append(...rows){this.children.push(...rows);},replaceChildren(...rows){this.children=rows;},get options(){return this.children;},get firstChild(){return this.children[0];},focus(){},click(){},remove(){}});
 const document={readyState:'loading',getElementById(id){if(!nodes.has(id))nodes.set(id,{...node(),id});return nodes.get(id);},createElement:node,addEventListener(){},querySelector:selector=>selector.includes('.fmt')?{dataset:{f:'TCG'},classList:{contains:()=>true}}:null,querySelectorAll:()=>[],head:node(),body:node()};
 const listeners=new Map();W.addEventListener=(type,fn)=>{if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);};W.dispatchEvent=event=>{for(const fn of listeners.get(event.type)||[])fn(event);};
 W.YGOUIState={ready:Promise.resolve(true),contextVersion:0,getFormatContext:()=>({format:'tcg'}),sync(){}};W.YGOFormats={snapshotIdentity:()=>'',keyOf:value=>value};
 // Defer DOM mounting, then resolve only each wrapper's readiness adapter.
 // Public run/report/import code stays unchanged; paused promises expose the
 // publication race deterministically without replacing its safety checks.
 const load=(name,adapt=value=>value)=>vm.runInNewContext(adapt(read('src/app/'+name+'.js')),{window:W,document,structuredClone,console,Date,Promise,setTimeout,clearTimeout,performance,AbortController,CustomEvent:Event,URL,Blob});
 for(const name of ['duel-phases','responses','flip-effects','archetypes-expanded','blue-eyes-duel','strategy','recommendations','scenario-examples'])load(name);
 const spec=fixture('Invoked');W.deckState=clone(spec.deck);let finish;W.YGOComboEngine={...E,search:()=>new Promise(resolve=>finish=resolve)};
 load('combo-workbench',source=>source.replace('W.YGOComboWorkbench=Object.freeze','resolveReady(true);W.__runtimeTestState=state;W.YGOComboWorkbench=Object.freeze'));
 W.__runtimeTestState.opening=clone(spec.openingIds);W.__runtimeTestState.remaining=clone(spec.remainingDeckIds);document.getElementById('ygoCausalPolicy').value='PASS';
 const C=W.YGOComboWorkbench;let pending=C.run({goal:spec.goal});await new Promise(setImmediate);W.YGOUpdates={isPublishing:true};finish({pass:true,lines:[],candidateCount:0});assert.equal((await pending).status,'CANCELLED_OR_STALE');assert.equal(C.lastSearch,null);await assert.rejects(C.run(),/UPDATE_IN_PROGRESS/);
 W.YGOUpdates.isPublishing=false;pending=C.run({goal:spec.goal});await new Promise(setImmediate);finish({pass:true,lines:[],candidateCount:0});await pending;
 const oldHash=W.YGO_CATALOG_MANIFEST.cardsSha256;assert.equal(C.report().context.dataVersion,oldHash);W.YGO_CATALOG_MANIFEST={...W.YGO_CATALOG_MANIFEST,cardsSha256:'a'.repeat(64)};
 assert.equal(C.lastSearch,null);assert.equal(C.report().search,null);assert.equal(C.report().context.dataVersion,oldHash);assert.equal(C.report().status,'STALE_CONTEXT');W.YGO_CATALOG_MANIFEST={...W.YGO_CATALOG_MANIFEST,cardsSha256:oldHash};W.YGOComboEngine=E;
 load('advanced-workbench',source=>source.replace('W.YGOAdvancedWorkbench=Object.freeze','resolveReady(true);W.YGOAdvancedWorkbench=Object.freeze'));
 const A=W.YGOAdvancedWorkbench;await A.initialize({spec,goal:spec.goal});const advanced=A.report();assert(advanced.current);assert.equal(advanced.context.catalogSha256,oldHash);assert.equal(advanced.context.baseCatalogSha256,W.YGO_BUILD_MANIFEST.catalogSha256);
 W.YGO_CATALOG_MANIFEST={...W.YGO_CATALOG_MANIFEST,cardsSha256:'b'.repeat(64)};const stale=A.report();assert.equal(stale.context.catalogSha256,oldHash);assert.equal(stale.activeContext.catalogSha256,'b'.repeat(64));assert.equal(stale.current,null);assert.equal(stale.scenario,null);assert.equal(A.snapshot().current,null);assert.equal(A.actions().length,0);await assert.rejects(A.loadReport(advanced),/CONTEXT_MISMATCH/);
 W.YGOUpdates.isPublishing=true;await assert.rejects(A.initialize({spec}),/UPDATE_IN_PROGRESS/);W.YGOUpdates.isPublishing=false;W.YGO_CATALOG_MANIFEST={...W.YGO_CATALOG_MANIFEST,cardsSha256:oldHash};
 W.YGOAdvancedWorkbench={ready:Promise.resolve(true),isBusy:false,report:()=>clone(advanced)};let complete;W.YGODrawContinuation={validateSource:value=>value,analyze:()=>new Promise(resolve=>complete=resolve),verify:report=>({pass:true,report})};
 load('draw-continuation-workbench',source=>source.replace('W.YGODrawContinuationWorkbench=Object.freeze','resolveReady(true);W.YGODrawContinuationWorkbench=Object.freeze'));
 const X=W.YGODrawContinuationWorkbench,analysis=X.analyze();await new Promise(setImmediate);W.YGOUpdates.isPublishing=true;complete({pass:true});assert.equal((await analysis).status,'STALE_SOURCE_CANCELLED');assert.equal(X.report(),null);await assert.rejects(X.analyze(),/UPDATE_IN_PROGRESS/);W.YGOUpdates.isPublishing=false;
 let imported=false,initialized=false,release;W.YGOComboWorkbench={ready:Promise.resolve(true),isBusy:false,loadScenario:()=>new Promise(resolve=>{imported=true;release=resolve;})};W.YGOAdvancedWorkbench={ready:Promise.resolve(true),isBusy:false,initialize:async()=>{initialized=true;},report:()=>({})};
 const loading=W.YGOScenarioExamples.load('spark');for(let n=0;n<6;n++)await Promise.resolve();assert(imported);W.YGO_CATALOG_MANIFEST={...W.YGO_CATALOG_MANIFEST,cardsSha256:'c'.repeat(64)};release({pass:true});await assert.rejects(loading,/STALE_CONTEXT/);assert.equal(initialized,false);W.YGOUpdates.isPublishing=true;await assert.rejects(W.YGOScenarioExamples.load('spark'),/UPDATE_IN_PROGRESS/);
}
(async()=>{
 const {W,E,H,rows,manifest,fixture,make,payload,uid,line}=await harness(),C=W.YGODataCatalog;
 const baseSpec={deck:clone(fixture.deck),openingIds:fixture.openingIds,remainingDeckIds:fixture.remainingDeckIds,context:{...fixture.context,opponentPolicy:'PASS'}};
 const base=E.createState(baseSpec),normal=E.enumerate(base).find(action=>action.type==='NORMAL_SUMMON'&&H.baseId(H.locate(base,action.sourceUid).item)===86120751);
 assert(normal);const normalResult=E.execute(base,normal);assert.equal(normalResult.pass,true);const searchAction=E.enumerate(normalResult.after).find(action=>action.type==='ALEISTER_SEARCH'&&!action.response&&!action.responseUid);assert(searchAction);
 const searched=E.execute(normalResult.after,searchAction);assert.equal(searched.pass,true);const oldLine=line(base,[normalResult.action,searched.action]);
 const spellcaster=rows.find(row=>row[6]==='cards.cdb'&&row[3]===17&&row[7]===2&&Number.isFinite(row[8])&&row[8]>=0&&Number.isFinite(row[9])&&row[9]>=0&&(row[10]&255)<=4&&row[13]===0&&(row[12]&2));assert(spellcaster);
 const newNormal=900000002,newAlias=900000003;assert(!C.lookup(newNormal)&&!C.lookup(newAlias));
 const changed=clone(rows);changed.find(row=>row[0]===86120751)[8]+=100;changed.find(row=>row[0]===74063034)[2]+='\nSynthetic runtime source/target fixture.';changed.find(row=>row[0]===96633955)[2]+='\nSynthetic changed continuous-profile fixture.';changed.find(row=>row[0]===14558127)[2]+='\nSynthetic response-source fixture.';
 changed.find(row=>row[0]===spellcaster[0])[8]+=100;
 const normalRow=clone(spellcaster);normalRow[0]=newNormal;normalRow[1]='Synthetic new Main Normal fixture';changed.push(normalRow);
 const aliasRow=clone(rows.find(row=>row[0]===86120751));aliasRow[0]=newAlias;aliasRow[1]='Synthetic new alias Effect fixture';aliasRow[13]=86120751;changed.push(aliasRow);
 const candidate=payload(changed);
 await test('Baseline real registered transitions replay with separate active and immutable build fingerprints',()=>{
  assert.equal(E.replay(oldLine,{deck:fixture.deck}).pass,true);assert.equal(base.context.dataVersion,manifest.cardsSha256);assert.equal(base.context.baseCatalogSha256,manifest.cardsSha256);
 });
 await test('Publication blocks new states, validation, actions and searches without manufacturing results',async()=>{
  W.YGOUpdates.isPublishing=true;try{assert.throws(()=>E.createState(baseSpec),/UPDATE_PUBLICATION_IN_PROGRESS/);assert.throws(()=>E.validateState(base),/UPDATE_PUBLICATION_IN_PROGRESS/);assert.equal(E.execute(base,normal).pass,false);assert.equal(E.enumerate(base).length,0);assert.equal((await E.search(base,{checkCurrentDeck:false})).pass,false);assert.throws(()=>W.YGODrawUncertainty.report(base),/DATA_UPDATE_IN_PROGRESS/);}finally{W.YGOUpdates.isPublishing=false;}
  assert.equal(E.replay(oldLine,{deck:fixture.deck}).pass,true);
 });
 await test('A runtime install rejects old states and replays while the HTML build fingerprint stays immutable',async()=>{
  const result=await C.installRuntimeSnapshot(candidate);assert.equal(result.pass,true,JSON.stringify(result));assert.equal(W.YGO_BUILD_MANIFEST.catalogSha256,manifest.cardsSha256);assert.equal(W.YGO_CATALOG_MANIFEST.cardsSha256,candidate.manifest.cardsSha256);
  assert.throws(()=>E.validateState(base),/STALE_CATALOGUE_CONTEXT/);assert.throws(()=>E.createState({...baseSpec,context:base.context}),/STALE_CATALOGUE_CONTEXT/);assert.equal(E.replay(oldLine,{deck:fixture.deck}).pass,false);assert.equal((await E.search(base,{checkCurrentDeck:false})).pass,false);assert.throws(()=>W.YGODrawUncertainty.report(base),/STALE_CATALOGUE_CONTEXT/);
  const fresh=E.createState(baseSpec);assert.equal(fresh.context.dataVersion,candidate.manifest.cardsSha256);assert.equal(fresh.context.baseCatalogSha256,manifest.cardsSha256);
 });
 await test('Changed source profiles and new aliases cannot inherit registered Effect actions',()=>{
  const state=make({hands:[[86120751,newAlias],[]]}).state,actions=E.enumerate(state);
  assert.equal(C.profileCompatible(86120751),false);assert.equal(C.canonicalIdentity(newAlias).canonicalId,86120751);assert.equal(C.profileCompatible(newAlias),false);
  for(const id of [86120751,newAlias])assert(!actions.some(action=>action.sourceUid===uid(state,0,'hand',id)&&action.type==='NORMAL_SUMMON'));
  const requested={type:'NORMAL_SUMMON',sourceUid:uid(state,0,'hand',newAlias)};assert.equal(E.execute(state,requested).pass,false);
 });
 await test('Changed target data blocks the affected effect while newly added safe Normals remain legal targets',()=>{
  const target={player:0,from:'deck',zone:'gy'},t=make({hands:[[83764718],[]],placements:[{...target,cardId:spellcaster[0]},{...target,cardId:newNormal}]});
  const actions=E.enumerate(t.state).filter(action=>action.type==='ACTIVATE_MONSTER_REBORN');assert(!actions.some(action=>action.targetUid===uid(t.state,0,'gy',spellcaster[0])));
  const allowed=actions.find(action=>action.targetUid===uid(t.state,0,'gy',newNormal)&&!action.response&&!action.responseUid);assert(allowed);assert.equal(E.execute(t.state,allowed).pass,true);
 });
 await test('Registered material recipes exclude changed known profiles and admit new generic Normal materials safely',()=>{
  const t=make({extras:[[34755994],[]],placements:[{player:0,from:'deck',zone:'monster',cardId:spellcaster[0],faceUp:true,zoneIndex:0},{player:0,from:'deck',zone:'monster',cardId:newNormal,faceUp:true,zoneIndex:1}]});
  const actions=E.enumerate(t.state).filter(action=>action.type==='LINK_ARTEMIS');assert(!actions.some(action=>action.materialUids.includes(uid(t.state,0,'monster',spellcaster[0]))));
  const allowed=actions.find(action=>action.materialUids.includes(uid(t.state,0,'monster',newNormal)));assert(allowed);assert.equal(E.execute(t.state,allowed).pass,true);
 });
 await test('Fresh states reject changed known continuous Extra profiles instead of presenting their old rule claims',()=>{
  assert.throws(()=>make({placements:[{player:0,from:'extra',zone:'monster',cardId:96633955,faceUp:true,zoneIndex:0}]}),/UNSUPPORTED_ACTIVE_RULE_PROFILE/);
 });
 await test('New safe Main Normals keep basic summons, draws and phase changes without acquiring card effects',()=>{
  const t=make({hands:[[newNormal],[]]}),summon=E.enumerate(t.state).find(action=>action.type==='NORMAL_SUMMON'&&action.sourceUid===uid(t.state,0,'hand',newNormal));assert(summon);const played=E.execute(t.state,summon);assert.equal(played.pass,true);assert.equal(played.after.pendingTriggers.length,0);
  const options=E.enumerate(played.after);assert(options.some(action=>action.type==='DUEL_ADVANCE_PHASE'));assert(!options.some(action=>action.sourceUid===summon.sourceUid&&action.type==='ALEISTER_SEARCH'));
  const drawn=make({cards:[[newAlias],[]],phase:'DRAW'});const next=uid(drawn.state,0,'deck',newAlias),index=drawn.state.zones[0].deck.findIndex(item=>item.uid===next);const first=drawn.state.zones[0].deck.splice(index,1)[0];drawn.state.zones[0].deck.unshift(first);
  // A declared known order is rebuilt through createState so this is an
  // observed draw fixture, not a forged post-creation history.
  drawn.spec.remainingDeckIds=drawn.state.zones[0].deck.map(item=>H.card(item).id);const rebuilt=E.createState(drawn.spec),draw=E.enumerate(rebuilt).find(action=>action.type==='DUEL_DRAW_FOR_TURN');assert(draw);const result=E.execute(rebuilt,draw);assert.equal(result.pass,true);assert(result.after.zones[0].hand.some(item=>H.card(item).id===newAlias));
 });
 await test('Changed response sources and nested physical response costs are excluded from actual choices',()=>{
  const t=make({hands:[[83764718],[spellcaster[0],14558127]],placements:[{player:0,from:'deck',zone:'gy',cardId:newNormal},{player:1,from:'extra',zone:'monster',cardId:75286621,faceUp:true,zoneIndex:0}]});
  const actions=E.enumerate(t.state).filter(action=>action.type==='ACTIVATE_MONSTER_REBORN'),badCost=uid(t.state,1,'hand',spellcaster[0]),ash=uid(t.state,1,'hand',14558127);
  assert(actions.length);assert(!actions.some(action=>action.responseUid===ash));assert(!actions.some(action=>action.response?.costUid===badCost));
  const priority=make({hands:[[83764718],[spellcaster[0]]],placements:[{player:0,from:'deck',zone:'gy',cardId:newNormal},{player:1,from:'extra',zone:'monster',cardId:75286621,faceUp:true,zoneIndex:0}],context:{priorityMode:true}});
  const activate=E.enumerate(priority.state).find(action=>action.type==='PRIORITY_ACTIVATE'&&action.effectId==='ACTIVATE_MONSTER_REBORN');assert(activate);const started=E.execute(priority.state,activate);assert.equal(started.pass,true);
  const cost=uid(started.after,1,'hand',spellcaster[0]);assert(!E.enumerate(started.after).some(action=>action.type==='PRIORITY_ACTIVATE'&&action.effectId==='MECHABA_NEGATE'&&action.costUid===cost));
 });
 await test('Rollback invalidates runtime-bound states and restores the original registered profiles',async()=>{
  const fresh=E.createState(baseSpec),result=await C.rollbackRuntimeSnapshot();assert.equal(result.pass,true,JSON.stringify(result));assert.equal(W.YGO_CATALOG_MANIFEST.cardsSha256,manifest.cardsSha256);
  assert.throws(()=>E.validateState(fresh),/STALE_CATALOGUE_CONTEXT/);assert.equal(C.profileCompatible(86120751),true);assert.equal(C.lookup(newNormal),null);assert.equal(E.replay(oldLine,{deck:fixture.deck}).pass,true);
 });
 await test('Real workbench APIs discard in-flight results, preserve old bindings and reject stale imports',verifyWorkbenchContexts);
 const result={schema:'ygo-runtime-rule-context-tests/v1',pass:tests.every(row=>row.pass),total:tests.length,tests,externalEvidence:false};fs.writeFileSync(path.join(ROOT,'tests/runtime-rule-context-results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

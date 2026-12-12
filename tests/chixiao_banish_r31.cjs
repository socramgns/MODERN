'use strict';
/* Source-model regressions over actual physical cards. Setup placements are
 * declared assumptions; only executed actions and fresh replays are witnesses.
 * QA lock/flag probes below are explicitly excluded from those witnesses. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {setup,ROOT,N}=require('./trigger_order.cjs'),copy=structuredClone;
const I={MOYE:20001443,LONGYUAN:93490856,CHIXIAO:69248256,CHENGYING:96633955,ALEISTER:86120751,INVOCATION:74063034,REBORN:83764718,DROLL:94145021,ASH:14558127,MECHABA:75286621,COMPULSORY:94192409,EMERGENCE:56465981,BLACKOUT:14821890,BEWD:89631139};
(async()=>{
 const h=await setup(),{W,E,make,uid,loc,step,passes,finishChain,replay,monster,gy}=h,H=E.helpers,tests=[],witnesses=[];
 for(const name of ['priority-fusions','priority-responses-expanded','card-profiles-expanded'])vm.runInNewContext(fs.readFileSync(path.join(ROOT,'src/app/'+name+'.js'),'utf8'),{window:W,structuredClone,console,Date,Promise,setTimeout,clearTimeout,performance},{filename:name+'.js'});
 await Promise.resolve();
 const test=async(name,fn)=>{try{await fn();tests.push({name,pass:true});}catch(e){tests.push({name,pass:false,error:e.stack});}};
 const options=(t,type)=>E.enumerate(t.state).filter(a=>a.type===type),witness=t=>{const line=replay(t);witnesses.push({types:t.actions.map(a=>a.type),replayPass:true});return line;};
 const reject=(t,action)=>{const before=JSON.stringify(t.state),r=E.execute(t.state,action);assert.equal(r.pass,false,JSON.stringify(r));assert.equal(JSON.stringify(t.state),before);return r;};
 function sword(o={}){return make({...o,main:o.main||[I.MOYE,I.LONGYUAN,I.LONGYUAN,I.EMERGENCE,I.BLACKOUT],extra:[I.CHIXIAO,...(o.extra||[])],hand:o.hand||[I.MOYE,I.LONGYUAN,...N.slice(0,3)]});}
 function atomic(o={}){return sword({...o,context:{priorityMode:false,triggerOrderMode:false,...(o.context||{})}});}
 function atomicSynchro(t){step(t,'NORMAL_SUMMON',a=>a.sourceUid===uid(t,0,'hand',I.MOYE));step(t,'MOYE_TOKEN');step(t,'SYNCHRO_CHIXIAO');return t;}
 function solo(t){step(t,'DECLINE_OPTIONAL_TRIGGER',a=>a.triggerKind==='MOYE_DRAW');return t;}
 function prioritySynchro(t){return h.synchro(t);}
 function activateChixiao(t){step(t,'TRIGGER_ORDER_DECLINE',a=>a.effectId==='TRIGGER_MOYE_DRAW');return step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_CHIXIAO_SEARCH');}
 function resolveBanish(t,target){return step(t,'PRIORITY_RESOLVE',a=>a.resolutionChoice?.selectionUid===target&&a.resolutionChoice.banish===true);}
 function finish(t){let guard=0;while((W.YGOTriggerOrder.isOpen(t.state)||W.YGOPriorityChain.isOpen(t.state))&&guard++<60){if(W.YGOTriggerOrder.isOpen(t.state))step(t,'TRIGGER_ORDER_DECLINE');else if(W.YGOPriorityChain.resolvePending(t.state))step(t,'PRIORITY_RESOLVE');else step(t,'PRIORITY_PASS');}assert(guard<60);}

 await test('Printed Chixiao reference has two destinations sharing one use, with only two reviewed new banish identities',()=>{
  assert.match(H.lookup(I.CHIXIAO).desc,/add to your hand or banish/);
  const lua=fs.readFileSync(path.join(ROOT,'evidence/flip-references/c69248256.lua'),'utf8');assert.match(lua,/aux\.ToHandOrElse/);assert.match(lua,/Duel\.Remove\(sc,POS_FACEUP,REASON_EFFECT\)/);assert.equal((lua.match(/SetCountLimit\(1,id\)/g)||[]).length,2);
  assert.deepEqual([...E.capabilities().chixiaoOnSynchro.banishTargetIds],[I.MOYE,I.LONGYUAN]);assert.equal(E.capabilities().chixiaoOnSynchro.unregisteredBanishTriggersImplemented,false);
 });
 await test('Atomic old hand payload remains first and unchanged; new branch selects the same physical UID',()=>{
  const t=solo(atomicSynchro(atomic())),target=uid(t,0,'deck',I.LONGYUAN),source=uid(t,0,'monster',I.CHIXIAO),a=options(t,'CHIXIAO_SEARCH').filter(a=>a.selectionUid===target);
  assert.equal(JSON.stringify(a[0]),JSON.stringify({type:'CHIXIAO_SEARCH',sourceUid:source,selectionUid:target}));assert.equal(a[1].banish,true);
  const r=step(t,'CHIXIAO_SEARCH',a=>a.selectionUid===target&&!a.banish);assert.equal(loc(t,target).zone,'hand');assert(r.action.events.some(e=>e.type==='SEARCH'&&e.uid===target));witness(t);
 });
 await test('Atomic banish is face-up by effect, preserves UID/owner/inventory, shuffles and opens no Droll window',()=>{
  const t=solo(atomicSynchro(atomic())),target=uid(t,0,'deck',I.LONGYUAN),inventory=H.inventory(t.state),beforeHand=t.state.zones[0].hand.length,r=step(t,'CHIXIAO_SEARCH',a=>a.selectionUid===target&&a.banish===true);
  assert.equal(loc(t,target).zone,'banished');assert.equal(loc(t,target).item.faceDown,false);assert.equal(loc(t,target).item.ownerPlayer,0);assert.equal(H.inventory(t.state),inventory);assert.equal(t.state.zones[0].hand.length,beforeHand);assert.equal(t.state.deckOrderKnown[0],false);assert.equal(t.state.used.CHIXIAO_EFFECT,true);assert.equal(t.state.drollWindows.length,0);assert(!r.action.events.some(e=>e.type==='SEARCH'||e.type==='TARGET'));assert(r.action.events.some(e=>e.type==='CHIXIAO_BANISH_FROM_DECK'&&e.uid===target&&e.byEffect===true&&e.faceUp===true));witness(t);
 });
 for(const explicit of [false,true])await test((explicit?'Explicit priority':'Atomic')+' banishes a second physical Mo Ye while its Synchro-material copy remains in GY',()=>{
  const t=(explicit?sword:atomic)({main:[I.MOYE,I.MOYE,I.LONGYUAN,I.LONGYUAN,I.EMERGENCE,I.BLACKOUT]}),material=uid(t,0,'hand',I.MOYE),target=uid(t,0,'deck',I.MOYE),inventory=H.inventory(t.state);assert(target&&target!==material);
  if(explicit){prioritySynchro(t);activateChixiao(t);passes(t);resolveBanish(t,target);finish(t);}else{solo(atomicSynchro(t));step(t,'CHIXIAO_SEARCH',a=>a.selectionUid===target&&a.banish===true);}
  assert.equal(loc(t,target).zone,'banished');assert.equal(loc(t,target).item.faceDown,false);assert.equal(loc(t,material).zone,'gy');assert.equal(H.inventory(t.state),inventory);assert.equal(t.state.used.CHIXIAO_EFFECT,true);witness(t);
 });
 await test('Spells with unregistered banish triggers retain hand choices but are excluded from the new banish subset',()=>{
  const t=solo(atomicSynchro(atomic()));for(const n of [I.EMERGENCE,I.BLACKOUT]){const target=uid(t,0,'deck',n),a=options(t,'CHIXIAO_SEARCH').filter(a=>a.selectionUid===target);assert(a.some(a=>!a.banish));assert(!a.some(a=>a.banish));}
 });
 await test('Atomic forged booleans, early unrelated fields and absent UIDs fail without mutation',()=>{
  const t=solo(atomicSynchro(atomic())),a=options(t,'CHIXIAO_SEARCH').find(a=>a.banish===true);assert(a);
  for(const mutate of [x=>x.banish='true',x=>x.banish=false,x=>x.selectionUid='invented',x=>x.targetUid=x.selectionUid,x=>x.destination='banished']){const bad=copy(a);mutate(bad);reject(t,bad);}
 });
 await test('Banish use cannot also become Chixiao negation; fresh replay rejects changed destination or final zone',()=>{
  const scenario={opponentMain:[I.ALEISTER],placements:[monster(1,I.ALEISTER,0)]},t=solo(atomicSynchro(atomic(scenario))),cost=uid(t,0,'gy',I.MOYE),target=uid(t,1,'monster',I.ALEISTER);assert(cost&&target);step(t,'CHIXIAO_SEARCH',a=>a.banish===true);assert.equal(loc(t,cost).zone,'gy');assert.equal(loc(t,target).zone,'monster');assert(!options(t,'CHIXIAO_NEGATE').length);const line=witness(t);
  for(const mutate of [l=>delete l.actions.find(a=>a.type==='CHIXIAO_SEARCH').banish,l=>{l.after.zones[0].hand.push(l.after.zones[0].banished.pop());l.state=copy(l.after);}]){const bad=copy(line);mutate(bad);assert.equal(E.replay(bad,{deck:t.deck}).pass,false);}
  const control=solo(atomicSynchro(atomic(scenario)));step(control,'DECLINE_OPTIONAL_TRIGGER',a=>a.triggerKind==='CHIXIAO_SEARCH');const controlCost=uid(control,0,'gy',I.MOYE),controlTarget=uid(control,1,'monster',I.ALEISTER);assert(options(control,'CHIXIAO_NEGATE').some(a=>a.costUid===controlCost&&a.targetUid===controlTarget));step(control,'CHIXIAO_NEGATE',a=>a.costUid===controlCost&&a.targetUid===controlTarget);assert.equal(loc(control,controlCost).zone,'banished');assert.equal(loc(control,controlTarget).item.effectsNegated,true);witness(control);
 });
 await test('Joint packet draws Mo Ye before banishing Chixiao selection and Droll sees the actual draw only',()=>{
  const t=atomicSynchro(atomic({opponentMain:[I.DROLL],opponentHand:[I.DROLL,...N.slice(0,4)]})),top=t.state.zones[0].deck[0].uid,target=uid(t,0,'deck',I.LONGYUAN),before=t.state.zones[0].hand.length;
  assert.notEqual(top,target);const r=step(t,'CHIXIAO_CL1_MOYE_CL2',a=>a.selectionUid===target&&a.banish===true&&!a.responseUid);
  assert.equal(loc(t,top).zone,'hand');assert.equal(loc(t,target).zone,'banished');assert.equal(t.state.zones[0].hand.length,before+1);assert.equal(t.state.used.MOYE_DRAW,true);assert.equal(t.state.used.CHIXIAO_EFFECT,true);assert(r.action.events.some(e=>e.type==='RESOLVE_CHAIN_LINK'&&e.chainLink===1&&e.banishedUid===target));assert(!r.action.events.some(e=>e.type==='SEARCH'));assert(options(t,'DROLL_LOCK').length);witness(t);
 });
 await test('Ash at joint CL3 negates Mo Ye draw, leaves Chixiao banish, and opens no false Droll window',()=>{
  const t=atomicSynchro(atomic({opponentMain:[I.ASH,I.DROLL],opponentHand:[I.ASH,I.DROLL,...N.slice(0,3)],context:{opponentPolicy:'RESPONSES_EXPLICIT',responseTypes:['ASH'],ashPolicy:'CHOICE_BRANCHES'}})),target=uid(t,0,'deck',I.LONGYUAN),before=t.state.zones[0].hand.length;
  const r=step(t,'CHIXIAO_CL1_MOYE_CL2',a=>a.selectionUid===target&&a.banish===true&&!!a.responseUid);assert.equal(loc(t,target).zone,'banished');assert.equal(t.state.zones[0].hand.length,before);assert.equal(t.state.drollWindows.length,0);assert(r.action.events.some(e=>e.type==='RESOLVE_CHAIN_LINK'&&e.chainLink===2&&e.negated));witness(t);
 });
 await test('The joint packet never silently banishes a physical card already drawn by Mo Ye',()=>{
  const t=atomicSynchro(atomic());const target=uid(t,0,'deck',I.LONGYUAN);const at=t.state.zones[0].deck.findIndex(x=>x.uid===target);t.state.zones[0].deck.unshift(t.state.zones[0].deck.splice(at,1)[0]);
  // QA ordering probe only: altering this Deck order is not a replay witness.
  const a=options(t,'CHIXIAO_CL1_MOYE_CL2').filter(a=>a.selectionUid===target&&a.banish===true);assert.equal(a.length,0);reject(t,{type:'CHIXIAO_CL1_MOYE_CL2',sourceUid:uid(t,0,'monster',I.CHIXIAO),moyeUid:uid(t,0,'gy',I.MOYE),selectionUid:target,banish:true});
 });
 await test('Physical Droll before the real Chixiao summon blocks only hand and Mo Ye joint draw, not banish',()=>{
  const t=atomic({main:[I.ALEISTER,I.INVOCATION,I.REBORN,I.MOYE,I.LONGYUAN,I.LONGYUAN],hand:[I.ALEISTER,I.LONGYUAN,I.REBORN,...N.slice(0,2)],placements:[gy(0,I.MOYE)],opponentMain:[I.DROLL],opponentHand:[I.DROLL,...N.slice(0,4)]});
  step(t,'NORMAL_SUMMON',a=>a.sourceUid===uid(t,0,'hand',I.ALEISTER));step(t,'ALEISTER_SEARCH');step(t,'DROLL_LOCK');step(t,'ACTIVATE_MONSTER_REBORN',a=>a.targetUid===uid(t,0,'gy',I.MOYE));step(t,'MOYE_TOKEN');step(t,'SYNCHRO_CHIXIAO');assert(!options(t,'CHIXIAO_CL1_MOYE_CL2').length);solo(t);const choices=options(t,'CHIXIAO_SEARCH');assert(choices.length&&choices.every(a=>a.banish===true));step(t,'CHIXIAO_SEARCH',a=>a.banish===true);assert(t.state.locks.some(l=>l.kind==='NO_DECK_TO_HAND'));witness(t);
 });
 await test('Explicit SEGOC activation fixes no card or destination; resolution preserves old hand choice first',()=>{
  const t=prioritySynchro(sword()),target=uid(t,0,'deck',I.LONGYUAN),r=activateChixiao(t);assert(!('selectionUid' in r.action)&&!('banish'in r.action));assert.equal(r.action.paid.length,0);assert.equal(t.state.used.CHIXIAO_EFFECT,true);passes(t);
  const choices=options(t,'PRIORITY_RESOLVE').filter(a=>a.resolutionChoice?.selectionUid===target);assert.equal(JSON.stringify(choices[0].resolutionChoice),JSON.stringify({selectionUid:target}));assert.equal(choices[1].resolutionChoice.banish,true);resolveBanish(t,target);finish(t);assert.equal(loc(t,target).zone,'banished');witness(t);
 });
 await test('Priority rejects early card/destination choices and forged resolution fields without mutating its real history',()=>{
  const t=prioritySynchro(sword()),target=uid(t,0,'deck',I.LONGYUAN);step(t,'TRIGGER_ORDER_DECLINE',a=>a.effectId==='TRIGGER_MOYE_DRAW');const activation=options(t,'TRIGGER_ORDER_ACTIVATE').find(a=>a.effectId==='TRIGGER_CHIXIAO_SEARCH');assert(activation);
  for(const mutate of [a=>a.banish=true,a=>a.selectionUid=target,a=>a.destination='banished',a=>a.resolutionChoice={selectionUid:target,banish:true}]){const bad=copy(activation);mutate(bad);reject(t,bad);}step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_CHIXIAO_SEARCH');passes(t);
  const resolution=options(t,'PRIORITY_RESOLVE').find(a=>a.resolutionChoice?.selectionUid===target&&a.resolutionChoice.banish===true);assert(resolution);
  for(const mutate of [a=>a.resolutionChoice.banish='true',a=>a.resolutionChoice.banish=false,a=>a.resolutionChoice.banish=1,a=>a.resolutionChoice.selectionUid='invented',a=>a.resolutionChoice.destination='banished',a=>a.banish=true]){const bad=copy(resolution);mutate(bad);reject(t,bad);}resolveBanish(t,target);finish(t);const line=witness(t);
  const bad=copy(line);delete bad.actions.find(a=>a.type==='PRIORITY_RESOLVE'&&a.resolutionChoice?.banish===true).resolutionChoice.banish;assert.equal(E.replay(bad,{deck:t.deck}).pass,false);
 });
 await test('Priority banish spends the shared negation budget despite an available Wyrm GY cost and another Effect Monster',()=>{
  const scenario={opponentMain:[I.ALEISTER],placements:[monster(1,I.ALEISTER,0)]},t=prioritySynchro(sword(scenario)),cost=uid(t,0,'gy',I.MOYE),target=uid(t,1,'monster',I.ALEISTER);assert(cost&&target);activateChixiao(t);passes(t);step(t,'PRIORITY_RESOLVE',a=>a.resolutionChoice?.banish===true);finish(t);assert.equal(loc(t,cost).zone,'gy');assert.equal(loc(t,target).zone,'monster');assert(!options(t,'PRIORITY_ACTIVATE').some(a=>a.effectId==='CHIXIAO_NEGATE'));witness(t);
  const control=prioritySynchro(sword(scenario));step(control,'TRIGGER_ORDER_DECLINE',a=>a.effectId==='TRIGGER_MOYE_DRAW');step(control,'TRIGGER_ORDER_DECLINE',a=>a.effectId==='TRIGGER_CHIXIAO_SEARCH');finish(control);const controlCost=uid(control,0,'gy',I.MOYE),controlTarget=uid(control,1,'monster',I.ALEISTER);assert(options(control,'PRIORITY_ACTIVATE').some(a=>a.effectId==='CHIXIAO_NEGATE'&&a.costUid===controlCost&&a.targetUid===controlTarget));step(control,'PRIORITY_ACTIVATE',a=>a.effectId==='CHIXIAO_NEGATE'&&a.costUid===controlCost&&a.targetUid===controlTarget);finish(control);assert.equal(loc(control,controlCost).zone,'banished');assert.equal(loc(control,controlTarget).item.effectsNegated,true);witness(control);
 });
 await test('Explicit Ash remains eligible to negate the optional-destination effect without refunding its shared use',()=>{
  const t=prioritySynchro(sword({opponentMain:[I.ASH],opponentHand:[I.ASH,...N.slice(0,4)]})),target=uid(t,0,'deck',I.LONGYUAN);activateChixiao(t);assert.deepEqual([...W.YGOPriorityChain.effectMetadata('TRIGGER_CHIXIAO_SEARCH').ashCategories],['deck-to-hand']);step(t,'PRIORITY_ACTIVATE',a=>a.effectId==='ASH_BLOSSOM');finish(t);assert.equal(loc(t,target).zone,'deck');assert.equal(t.state.used.CHIXIAO_EFFECT,true);assert(t.state.zones[1].gy.some(x=>H.baseId(x)===I.ASH));witness(t);
 });
 await test('Mechaba activation negation preserves its physical hand cost and Chixiao name use without selecting a destination',()=>{
  const t=prioritySynchro(sword({opponentExtra:[I.MECHABA],placements:[monster(1,I.MECHABA,5,true)]})),target=uid(t,0,'deck',I.LONGYUAN),source=uid(t,0,'monster',I.CHIXIAO),cost=uid(t,1,'hand',N[0]);assert(source&&target&&cost);activateChixiao(t);const r=step(t,'PRIORITY_ACTIVATE',a=>a.effectId==='MECHABA_NEGATE'&&a.costUid===cost);assert(r.action.paid.some(x=>x.kind==='SEND_GY'&&x.uid===cost));assert.equal(loc(t,cost).zone,'gy');finish(t);
  assert.equal(loc(t,source).zone,'banished');assert.equal(loc(t,target).zone,'deck');assert.equal(loc(t,cost).zone,'gy');assert.equal(t.state.used.CHIXIAO_EFFECT,true);assert(t.actions.some(a=>a.events.some(e=>e.type==='PRIORITY_LINK_EFFECT_NOT_RESOLVED'&&e.effectId==='TRIGGER_CHIXIAO_SEARCH'&&e.activationNegated===true)));assert(!t.actions.some(a=>a.resolutionChoice?.banish===true));witness(t);
 });
 await test('An opposing declared Chixiao pays its own physical cost and spends its independent player budget against the real on-Synchro link',()=>{
  const t=prioritySynchro(sword({opponentMain:[I.MOYE],opponentHand:[I.MOYE,...N.slice(0,4)],opponentExtra:[I.CHIXIAO],placements:[monster(1,I.CHIXIAO,5,true)]})),source=uid(t,1,'monster',I.CHIXIAO),cost=uid(t,1,'hand',I.MOYE),target=uid(t,0,'monster',I.CHIXIAO),selection=uid(t,0,'deck',I.LONGYUAN);assert(source&&cost&&target&&selection);activateChixiao(t);assert.equal(t.state.used.CHIXIAO_EFFECT,true);assert.equal(t.state.used['CHIXIAO_EFFECT:1'],undefined);const r=step(t,'PRIORITY_ACTIVATE',a=>a.effectId==='CHIXIAO_NEGATE'&&a.sourceUid===source&&a.costUid===cost&&a.targetUid===target);assert(r.action.paid.some(x=>x.kind==='BANISH'&&x.uid===cost&&x.player===1));assert.equal(loc(t,cost).zone,'banished');assert.equal(t.state.used['CHIXIAO_EFFECT:1'],true);finish(t);assert.equal(loc(t,selection).zone,'deck');assert.equal(loc(t,target).item.effectsNegated,true);assert.equal(t.state.used.CHIXIAO_EFFECT,true);witness(t);
 });
 await test('A QA Droll boundary introduced before priority resolution leaves only banish; no fake replay is claimed',()=>{
  const t=prioritySynchro(sword());activateChixiao(t);passes(t);t.state.locks.push({kind:'NO_DECK_TO_HAND',wholeTurn:true,untilTurn:t.state.turn,appliesToPlayers:[0,1]});const choices=options(t,'PRIORITY_RESOLVE');assert(choices.length&&choices.every(a=>a.resolutionChoice?.banish===true));resolveBanish(t,choices[0].resolutionChoice.selectionUid);assert(t.state.zones[0].banished.length);
 });
 await test('A resolved higher Compulsory cannot hide banish while its physical trap awaits chain cleanup',()=>{
  const t=prioritySynchro(sword({opponentMain:[I.COMPULSORY],placements:[monster(0,I.BEWD,4),{player:1,cardId:I.COMPULSORY,from:'deck',zone:'spelltrap',zoneIndex:0,faceUp:false,setTurn:1}]})),target=uid(t,0,'deck',I.LONGYUAN),bewd=uid(t,0,'monster',I.BEWD);activateChixiao(t);step(t,'PRIORITY_ACTIVATE',a=>a.effectId==='ACTIVATE_COMPULSORY_EVACUATION_DEVICE'&&a.targetUid===bewd);passes(t);step(t,'PRIORITY_RESOLVE');assert.equal(loc(t,bewd).zone,'hand');assert.equal(W.YGODuelPhases.fieldCoverage(t.state).pass,false);resolveBanish(t,target);finish(t);assert.equal(loc(t,target).zone,'banished');witness(t);
 });
 await test('Removing Chixiao with Compulsory does not cancel its already activated effect',()=>{
  const t=prioritySynchro(sword({opponentMain:[I.COMPULSORY],placements:[{player:1,cardId:I.COMPULSORY,from:'deck',zone:'spelltrap',zoneIndex:0,faceUp:false,setTurn:1}]})),target=uid(t,0,'deck',I.LONGYUAN),source=uid(t,0,'monster',I.CHIXIAO);activateChixiao(t);step(t,'PRIORITY_ACTIVATE',a=>a.effectId==='ACTIVATE_COMPULSORY_EVACUATION_DEVICE'&&a.targetUid===source);passes(t);step(t,'PRIORITY_RESOLVE');assert.equal(loc(t,source).zone,'extra');resolveBanish(t,target);finish(t);assert.equal(loc(t,target).zone,'banished');assert.equal(t.state.used.CHIXIAO_EFFECT,true);witness(t);
 });
 await test('Banish resolution activates the existing Chengying observation after chain settlement, not a fake search',()=>{
  const t=prioritySynchro(sword({extra:[I.CHENGYING],placements:[monster(0,I.CHENGYING,5,true),monster(1,N[0],0),gy(1,N[1])],opponentMain:[N[0],N[0],N[0],N[1],N[1],N[1]],opponentExtra:[],opponentHand:N.slice(3,8),context:{initialBoard:'DECLARED_PHYSICAL_SCENARIO'}})),target=uid(t,0,'deck',I.LONGYUAN);activateChixiao(t);passes(t);const r=resolveBanish(t,target);assert(r.action.events.some(e=>e.type==='CHENGYING_BANISH_TRIGGER_PENDING'&&e.banishedUid===target));assert(!r.action.events.some(e=>e.type==='SEARCH'));finish(t);witness(t);
 });
 await test('Bounded search reaches the real banished UID and every returned new route replays from its source',async()=>{
  const t=atomic(),target=uid(t,0,'deck',I.LONGYUAN),before=JSON.stringify(t.state),result=await E.search(t.initial,{goal:s=>H.locate(s,target)?.zone==='banished',maxDepth:6,maxStates:500,maxMs:10000,checkCurrentDeck:false});assert.equal(result.pass,true,JSON.stringify(result));assert(result.lines.length);assert(result.lines.every(l=>E.replay(l,{deck:t.deck}).pass));assert(result.lines.some(l=>l.actions.some(a=>a.banish===true)));assert.equal(result.globalOptimalityProven,false);assert.equal(JSON.stringify(t.state),before);
 });
 const report={schema:'ygo-chixiao-banish-r31/v1',pass:tests.every(x=>x.pass),total:tests.length,tests,witnesses,scope:{banishTargetIds:[I.MOYE,I.LONGYUAN],handActionsPreserved:true,choiceAtResolutionInPriority:true,officialRulesCertified:false,unregisteredBanishTriggersImplemented:false,qaLocksAndDeckReorderExcludedFromWitnesses:true}};
 fs.writeFileSync(path.join(ROOT,'tests/chixiao-banish-r31-results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});

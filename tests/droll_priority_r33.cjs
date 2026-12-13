'use strict';
/* Declared openings/fields are assumptions. Only later physical transitions
 * and a fresh replay enter witnesses. QA-labelled mutations are excluded. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {setup,ROOT,N}=require('./trigger_order.cjs'),copy=structuredClone;
const I={ALEISTER:86120751,INVOCATION:74063034,ARTEMIS:34755994,REBORN:83764718,
 DROLL:94145021,CROW:24508238,ASH:14558127,VEILER:97268402,MECHABA:75286621,
 SPIRIT:59822133,FAITH:31560081,COMPULSORY:94192409,BEWD:89631139,
 MOYE:20001443,LONGYUAN:93490856,CHIXIAO:69248256,BLACKOUT:14821890,TOKEN:20001444,
 LIBRARIAN:90953320,ASHUNA:87052196,ADHARA:98159737,MONK:32519092,VESSEL:65124425};
const EFFECT='DROLL_LOCK';

(async()=>{
 const h=await setup(),{W,E,uid,loc,step,passes,replay,monster,gy}=h,H=E.helpers,tests=[],witnesses=[];
 for(const name of ['priority-fusions','priority-responses-expanded','card-profiles-expanded','swordsoul-banish','droll-priority']){
  vm.runInNewContext(fs.readFileSync(path.join(ROOT,'src/app/'+name+'.js'),'utf8'),{window:W,structuredClone,console,Date,Promise,setTimeout,clearTimeout,performance},{filename:name+'.js'});
 }
 await Promise.resolve();
 const P=W.YGOPriorityChain,T=W.YGOTriggerOrder;
 const filler=[46986414,46986414,46986414,63749102,63749102,63749102,74367458,74367458,74367458,27125110,27125110,27125110];
 const options=(t,type)=>E.enumerate(t.state).filter(a=>a.type===type);
 const drolls=t=>options(t,'PRIORITY_ACTIVATE').filter(a=>a.effectId===EFFECT);
 const locks=t=>t.state.locks.filter(l=>l.kind==='NO_DECK_TO_HAND'&&Number(l.untilTurn)>=t.state.turn);
 const test=async(name,fn)=>{try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}};
 function make(o={}){
  const placements=copy(o.placements||[]),hands=o.hands||[[I.ALEISTER,...N.slice(0,4)],[I.DROLL,...N.slice(0,4)]],cards=o.cards||[[I.INVOCATION,I.INVOCATION],[]],extras=o.extra||[[],[]];
  const seeds=[0,1].map(p=>[...hands[p],...cards[p],...placements.filter(x=>x.player===p&&x.from==='deck').map(x=>x.cardId),...filler]);
  // The shared fixture builder already provides one physical Blue-Eyes.
  for(const p of [0,1]){const at=seeds[p].indexOf(I.BEWD);if(at>=0)seeds[p].splice(at,1);}
  const allExtra=[0,1].map(p=>[...extras[p],...placements.filter(x=>x.player===p&&x.from==='extra').map(x=>x.cardId)]);
  return h.make({main:seeds[0],opponentMain:seeds[1],extra:allExtra[0],opponentExtra:allExtra[1],hand:hands[0],opponentHand:hands[1],placements,phase:o.phase||'MAIN 1',activePlayer:o.activePlayer??0,context:{manualBothPlayers:true,...(o.context||{})}});
 }
 function orderFirst(t,p,cardId){
  assert.equal(t.actions.length,0);const spec=copy(t.spec),key=p===0?'remainingDeckIds':'opponentRemainingDeckIds',list=spec[key],at=list.indexOf(cardId);assert(at>=0);list.splice(at,1);list.unshift(cardId);const initial=E.createState(spec);return{...t,spec,initial,state:copy(initial),actions:[]};
 }
 const activate=(t,effect,pred=()=>true)=>step(t,'PRIORITY_ACTIVATE',a=>a.effectId===effect&&pred(a));
 function reject(t,a){const before=JSON.stringify(t.state),result=E.execute(t.state,a);assert.equal(result.pass,false,JSON.stringify(result));assert.equal(JSON.stringify(t.state),before);return result;}
 function witness(t){const line=replay(t);witnesses.push({actionTypes:t.actions.map(a=>a.type),replayPass:true});return line;}
 function finish(t,choose=()=>true){
  let guard=0;while((P.isOpen(t.state)||T.isOpen(t.state))&&guard++<80){
   if(T.isOpen(t.state)){const mandatory=options(t,'TRIGGER_ORDER_ACTIVATE').find(a=>a.mandatory===true);if(mandatory)step(t,'TRIGGER_ORDER_ACTIVATE',a=>a===mandatory||a.triggerId===mandatory.triggerId);else step(t,'TRIGGER_ORDER_DECLINE');}
   else step(t,P.resolvePending(t.state)?'PRIORITY_RESOLVE':'PRIORITY_PASS',P.resolvePending(t.state)?choose:()=>true);
  }assert(guard<80);
 }
 function sealAndResolve(t,choose=()=>true){passes(t);let guard=0;while(P.resolvePending(t.state)){assert(++guard<40);step(t,'PRIORITY_RESOLVE',choose);}return t;}
 function search(t){
  step(t,'NORMAL_SUMMON',a=>a.sourceUid===uid(t,0,'hand',I.ALEISTER));
  step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_ALEISTER_SEARCH');passes(t);
  const target=uid(t,0,'deck',I.INVOCATION);step(t,'PRIORITY_RESOLVE',a=>a.resolutionChoice?.selectionUid===target);return t;
 }
 function expose(t,p=1){let guard=0;while(P.decisionPlayer(t.state)!==p&&guard++<3)step(t,'PRIORITY_PASS');assert.equal(P.decisionPlayer(t.state),p);return drolls(t);}
 function lockAfterSearch(o={}){const t=search(make(o));expose(t,1);activate(t,EFFECT);sealAndResolve(t);finish(t);return t;}
 function sword(o={}){
  return make({hands:[[I.MOYE,I.LONGYUAN,...N.slice(0,3)],[I.DROLL,...N.slice(0,4)]],cards:[[I.LONGYUAN,I.BLACKOUT],[]],extra:[[I.CHIXIAO],[]],...o});
 }
 function synchro(t){h.synchro(t);return t;}
 function chixiaoOnly(t,banish){
  synchro(t);step(t,'TRIGGER_ORDER_DECLINE',a=>a.effectId==='TRIGGER_MOYE_DRAW');
  step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_CHIXIAO_SEARCH');passes(t);
  const selected=uid(t,0,'deck',I.LONGYUAN);step(t,'PRIORITY_RESOLVE',a=>a.resolutionChoice?.selectionUid===selected&&(a.resolutionChoice.banish===true)===banish);return{t,selected};
 }
 function advance(t,toPhase){let guard=0;while(!options(t,'DUEL_ADVANCE_PHASE').some(a=>a.toPhase===toPhase)&&guard++<8){assert(!T.isOpen(t.state));step(t,'PRIORITY_PASS');}assert(guard<8);step(t,'DUEL_ADVANCE_PHASE',a=>a.toPhase===toPhase);}

 await test('Droll priority is a hand-origin Monster Quick Effect without Ash categories or an invented initial opportunity',()=>{
  const meta=P.effectMetadata(EFFECT);assert(meta);assert.equal(meta.kind,'MONSTER_EFFECT');assert.equal(meta.spellSpeed,2);assert.deepEqual([...meta.activationZones],['hand']);assert.deepEqual([...meta.ashCategories],[]);
  const t=make();step(t,'PRIORITY_PASS');assert(uid(t,1,'hand',I.DROLL));assert.equal(drolls(t).length,0);reject(t,{type:'PRIORITY_ACTIVATE',effectId:EFFECT,player:1,sourceUid:uid(t,1,'hand',I.DROLL),windowId:'invented',afterPlayer:0});step(t,'PRIORITY_PASS');witness(t);
 });
 await test('A real Aleister search opens Droll only after the old chain completes and the first priority pass preserves it',()=>{
  const t=make(),inventory=H.inventory(t.state),droll=uid(t,1,'hand',I.DROLL);
  step(t,'NORMAL_SUMMON',a=>a.sourceUid===uid(t,0,'hand',I.ALEISTER));step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_ALEISTER_SEARCH');
  assert.equal(drolls(t).length,0);passes(t);assert(options(t,'PRIORITY_RESOLVE').length);assert.equal(options(t,'PRIORITY_ACTIVATE').length,0);
  const invocation=uid(t,0,'deck',I.INVOCATION);step(t,'PRIORITY_RESOLVE',a=>a.resolutionChoice?.selectionUid===invocation);assert.equal(loc(t,invocation).zone,'hand');
  const priorChain=t.actions.at(-1).events.find(e=>e.type==='PRIORITY_CHAIN_COMPLETED');assert(priorChain);step(t,'PRIORITY_PASS');assert(drolls(t).length);const result=activate(t,EFFECT);
  assert.equal(loc(t,droll).zone,'gy');assert.equal(result.action.paid.length,1);assert.deepEqual({...result.action.paid[0]},{kind:'SEND_GY',uid:droll,player:1,from:'hand',to:'gy'});
  const link=t.state.duel.priorityChain.links.at(-1);assert.equal(link.activationOrigin.zone,'hand');assert.equal(link.sourceUid,droll);assert.equal(link.player,1);assert.equal(H.inventory(t.state),inventory);assert.equal(locks(t).length,0);
  sealAndResolve(t);assert(locks(t).some(l=>l.appliesToPlayers.includes(0)&&l.appliesToPlayers.includes(1)&&l.untilTurn===t.state.turn));assert.equal(loc(t,droll).zone,'gy');assert(!Object.keys(t.state.used).some(k=>/^DROLL/.test(k)));finish(t);witness(t);
 });
 await test('Forged source, player, window and target fields cannot spend a physical Droll or change the valid search state',()=>{
  const t=search(make());expose(t);const a=drolls(t)[0];assert(a);
  for(const mutate of [x=>x.sourceUid='invented',x=>x.player=0,x=>x.windowId+='forged',x=>x.afterPlayer=1,x=>x.targetUid=x.sourceUid]){const bad=copy(a);mutate(bad);reject(t,bad);}
  activate(t,EFFECT);sealAndResolve(t);finish(t);witness(t);
 });
 await test('Two genuine passes decline the post-search opportunity rather than carrying it into a later phase',()=>{
  const t=search(make());step(t,'PRIORITY_PASS');assert(drolls(t).length);step(t,'PRIORITY_PASS');assert.equal(drolls(t).length,0);assert.equal(loc(t,uid(t,1,'hand',I.DROLL)).zone,'hand');advance(t,'BATTLE');assert.equal(drolls(t).length,0);finish(t);witness(t);
 });
 await test('An unrelated following chain preserves the opportunity while building and expires it on sealing',()=>{
  const t=search(make({placements:[{player:0,from:'deck',cardId:I.COMPULSORY,zone:'spelltrap',zoneIndex:0,faceUp:false,setTurn:1}]})),oldWindow=W.YGODrollPriority.status(t.state).windowId,aleister=uid(t,0,'monster',I.ALEISTER);assert(oldWindow);
  activate(t,'ACTIVATE_COMPULSORY_EVACUATION_DEVICE',a=>a.targetUid===aleister);assert.equal(W.YGODrollPriority.status(t.state).windowId,oldWindow);assert(drolls(t).some(a=>a.player===1));passes(t);assert.equal(t.state.duel.priorityChain.stage,'RESOLVE');assert.equal(W.YGODrollPriority.status(t.state).open,false);assert.equal(drolls(t).length,0);
  step(t,'PRIORITY_RESOLVE');assert.equal(loc(t,aleister).zone,'hand');assert.equal(W.YGODrollPriority.status(t.state).open,false);step(t,'PRIORITY_PASS');assert.equal(drolls(t).length,0);finish(t);witness(t);
 });
 await test('Mechaba negates the hand activation while both real discard costs remain in GY and no Droll lock is applied',()=>{
  const t=search(make({hands:[[I.ALEISTER,I.CROW,...N.slice(0,3)],[I.DROLL,...N.slice(0,4)]],placements:[monster(0,I.MECHABA,0,true)]})),droll=uid(t,1,'hand',I.DROLL),cost=uid(t,0,'hand',I.CROW),inventory=H.inventory(t.state);
  expose(t);activate(t,EFFECT);assert.equal(t.state.duel.priorityChain.links.at(-1).activationOrigin.zone,'hand');activate(t,'MECHABA_NEGATE',a=>a.costUid===cost);sealAndResolve(t);assert.equal(loc(t,droll).zone,'gy');assert.equal(loc(t,cost).zone,'gy');assert.equal(locks(t).length,0);assert.equal(H.inventory(t.state),inventory);assert(t.actions.some(a=>a.events.some(e=>e.type==='PRIORITY_ACTIVATION_NEGATED')));finish(t);witness(t);
 });
 await test('Spirit and Ash cannot reinterpret a hand-cost Droll as a GY activation or a Deck-add effect',()=>{
  const t=search(make({hands:[[I.ALEISTER,I.ASH,...N.slice(0,3)],[I.DROLL,...N.slice(0,4)]],placements:[monster(0,I.SPIRIT,0,true)]}));expose(t);activate(t,EFFECT);
  const available=options(t,'PRIORITY_ACTIVATE');assert(!available.some(a=>a.effectId==='SPIRIT_GY_NEGATE'));assert(!available.some(a=>a.effectId==='ASH_BLOSSOM'));assert.equal(t.state.duel.priorityChain.links.at(-1).activationOrigin.zone,'hand');sealAndResolve(t);assert(locks(t).length);finish(t);witness(t);
  const control=make({hands:[N.slice(0,5),N.slice(0,5)],cards:[[],[I.ADHARA]],extra:[[],[I.MONK]],placements:[monster(0,I.SPIRIT,0,true),monster(1,I.MONK,5,true),gy(1,I.ASHUNA)],activePlayer:1});activate(control,'TENYI_ASHUNA_DECK');assert(options(control,'PRIORITY_ACTIVATE').some(a=>a.effectId==='SPIRIT_GY_NEGATE'));activate(control,'SPIRIT_GY_NEGATE');sealAndResolve(control);finish(control);witness(control);
 });
 await test('A real Flip recovery from GY never creates a Main Deck addition opportunity',()=>{
  const t=make({hands:[N.slice(0,5),[I.DROLL,...N.slice(0,4)]],placements:[monster(0,I.FAITH,0,false,{faceUp:false,position:'SET'}),gy(0,I.INVOCATION)]}),target=uid(t,0,'gy',I.INVOCATION);step(t,'DUEL_FLIP_SUMMON');step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.targetUid===target);sealAndResolve(t);assert.equal(loc(t,target).zone,'hand');expose(t);assert.equal(drolls(t).length,0);finish(t);witness(t);
 });
 await test('A real Compulsory return to hand and an Extra Deck return are not Main Deck searches',()=>{
  for(const extra of [false,true]){
   const targetId=extra?I.ARTEMIS:I.BEWD,t=make({hands:[[I.DROLL,...N.slice(0,4)],[I.DROLL,...N.slice(0,4)]],placements:[{player:0,from:'deck',cardId:I.COMPULSORY,zone:'spelltrap',zoneIndex:0,faceUp:false,setTurn:1},monster(1,targetId,0,extra)]}),target=uid(t,1,'monster',targetId);activate(t,'ACTIVATE_COMPULSORY_EVACUATION_DEVICE',a=>a.targetUid===target);sealAndResolve(t);assert.equal(loc(t,target).zone,extra?'extra':'hand');assert.equal(drolls(t).length,0);step(t,'PRIORITY_PASS');assert.equal(drolls(t).length,0);finish(t);witness(t);
  }
 });
 await test('Draw Phase cards do not grant an opportunity later in Standby',()=>{
  const t=make({hands:[N.slice(0,5),[I.DROLL,...N.slice(0,4)]],phase:'DRAW'}),before=t.state.zones[0].hand.length;step(t,'DUEL_DRAW_FOR_TURN');assert.equal(t.state.zones[0].hand.length,before+1);assert.equal(drolls(t).length,0);advance(t,'STANDBY');assert.equal(drolls(t).length,0);step(t,'PRIORITY_PASS');assert.equal(drolls(t).length,0);finish(t);witness(t);
 });
 await test('Chixiao face-up banishment after declining Mo Ye creates no false Droll window',()=>{
  const {t,selected}=chixiaoOnly(sword(),true);assert.equal(loc(t,selected).zone,'banished');assert.equal(loc(t,selected).item.faceDown,false);expose(t);assert.equal(drolls(t).length,0);finish(t);witness(t);
 });
 await test('The old Chixiao hand route creates a real post-chain Droll opportunity',()=>{
  const {t,selected}=chixiaoOnly(sword(),false);assert.equal(loc(t,selected).zone,'hand');expose(t);assert(drolls(t).length);activate(t,EFFECT);sealAndResolve(t);assert(locks(t).length);assert.equal(t.state.used.CHIXIAO_EFFECT,true);finish(t);witness(t);
 });
 await test('A Mo Ye draw in CL2 waits through Chixiao CL1 banishment before Droll can activate',()=>{
  const t=synchro(sword());step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_CHIXIAO_SEARCH');step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_MOYE_DRAW');passes(t);step(t,'PRIORITY_RESOLVE');assert.equal(options(t,'PRIORITY_ACTIVATE').length,0);assert.equal(drolls(t).length,0);const selected=uid(t,0,'deck',I.LONGYUAN);step(t,'PRIORITY_RESOLVE',a=>a.resolutionChoice?.selectionUid===selected&&a.resolutionChoice.banish===true);assert.equal(loc(t,selected).zone,'banished');expose(t);assert(drolls(t).length);activate(t,EFFECT);sealAndResolve(t);finish(t);witness(t);
 });
 await test('New Blackout SEGOC is ordered before Droll joins the following chain, and the Token can still resolve',()=>{
  const t=synchro(sword());step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_CHIXIAO_SEARCH');step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_MOYE_DRAW');passes(t);step(t,'PRIORITY_RESOLVE');const blackout=uid(t,0,'deck',I.BLACKOUT);step(t,'PRIORITY_RESOLVE',a=>a.resolutionChoice?.selectionUid===blackout&&a.resolutionChoice.banish===true);assert(T.isOpen(t.state));assert.equal(options(t,'PRIORITY_ACTIVATE').length,0);step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_BLACKOUT_TOKEN');assert(drolls(t).length);activate(t,EFFECT);sealAndResolve(t);assert(locks(t).length);assert(t.state.zones[0].monster.some(x=>x.token&&x.generatedBy===blackout));finish(t);witness(t);
 });
 await test('The addition condition survives a following-chain cost that banishes the newly drawn card',()=>{
  let t=make({hands:[[I.MOYE,I.LONGYUAN,I.DROLL,...N.slice(0,2)],N.slice(0,5)],cards:[[],[I.MOYE]],extra:[[I.CHIXIAO],[]],placements:[monster(1,I.LIBRARIAN,5,true),monster(1,I.CHIXIAO,0,true)]});t=orderFirst(t,1,I.MOYE);synchro(t);step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_TG_HYPER_LIBRARIAN_DRAW');while(T.isOpen(t.state))step(t,'TRIGGER_ORDER_DECLINE');sealAndResolve(t);const added=uid(t,1,'hand',I.MOYE);assert(added);step(t,'PRIORITY_PASS');activate(t,'CHIXIAO_NEGATE',a=>a.costUid===added&&a.targetUid===uid(t,0,'monster',I.CHIXIAO));assert.equal(loc(t,added).zone,'banished');assert(drolls(t).some(a=>a.player===0));activate(t,EFFECT,a=>a.player===0);sealAndResolve(t);assert(locks(t).length);finish(t);witness(t);
 });
 await test('Both players can pay their one legal physical Droll in a chain before either lock resolves',()=>{
  const t=synchro(make({hands:[[I.MOYE,I.LONGYUAN,I.DROLL,...N.slice(0,2)],[I.DROLL,...N.slice(0,4)]],extra:[[I.CHIXIAO],[]],placements:[monster(0,I.LIBRARIAN,5,true),monster(1,I.LIBRARIAN,5,true)]}));
  step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_TG_HYPER_LIBRARIAN_DRAW'&&a.player===0);step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_TG_HYPER_LIBRARIAN_DRAW'&&a.player===1);while(T.isOpen(t.state))step(t,'TRIGGER_ORDER_DECLINE');sealAndResolve(t);
  const copies=[uid(t,0,'hand',I.DROLL),uid(t,1,'hand',I.DROLL)];assert(copies.every(Boolean));assert(drolls(t).some(a=>a.player===0));activate(t,EFFECT,a=>a.sourceUid===copies[0]);assert.equal(locks(t).length,0);assert(drolls(t).some(a=>a.sourceUid===copies[1]));activate(t,EFFECT,a=>a.sourceUid===copies[1]);sealAndResolve(t);assert(copies.every(u=>loc(t,u).zone==='gy'));assert(locks(t).length);const uses=t.actions.filter(a=>a.type==='PRIORITY_ACTIVATE'&&a.effectId===EFFECT);assert.equal(uses.length,2);for(const p of [0,1]){assert(uses.some(a=>a.player===p&&a.paid.some(x=>x.kind==='SEND_GY'&&x.uid===copies[p]&&x.player===p&&x.from==='hand'&&x.to==='gy')));assert(t.actions.some(a=>a.events.some(e=>e.type==='TG_HYPER_LIBRARIAN_DRAW'&&e.player===p)));}assert(!Object.keys(t.state.used).some(k=>/^DROLL/.test(k)));finish(t);witness(t);
 });
 await test('The lock prevents genuine effect draws for both players while allowing a real Reborn and Token summon',()=>{
  const t=lockAfterSearch({hands:[[I.ALEISTER,I.REBORN,I.LONGYUAN,...N.slice(0,2)],[I.DROLL,...N.slice(0,4)]],cards:[[I.INVOCATION,I.INVOCATION],[]],extra:[[I.CHIXIAO],[]],placements:[gy(0,I.MOYE),monster(0,I.LIBRARIAN,5,true),monster(1,I.LIBRARIAN,5,true)]});
  activate(t,'ACTIVATE_MONSTER_REBORN',a=>a.targetUid===uid(t,0,'gy',I.MOYE));sealAndResolve(t);step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_MOYE_TOKEN');sealAndResolve(t);finish(t);assert(t.state.zones[0].monster.some(x=>x.token));const hands=t.state.zones.map(z=>z.hand.length);step(t,'SYNCHRO_CHIXIAO');
  step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_TG_HYPER_LIBRARIAN_DRAW'&&a.player===0);step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_TG_HYPER_LIBRARIAN_DRAW'&&a.player===1);while(T.isOpen(t.state))step(t,'TRIGGER_ORDER_DECLINE');sealAndResolve(t);assert.deepEqual(t.state.zones.map(z=>z.hand.length),hands);const prevented=t.actions.flatMap(a=>a.events).filter(e=>e.type==='TRIGGER_DRAW_PREVENTED');assert(prevented.some(e=>e.player===0)&&prevented.some(e=>e.player===1));finish(t);witness(t);
 });
 await test('The same legal Droll can activate again after negation, real Reborn and Compulsory recovery, then a fresh Vessel addition',()=>{
  const t=search(make({hands:[[I.ALEISTER,I.CROW,I.REBORN,I.VESSEL,N[0]],[I.DROLL,...N.slice(0,4)]],cards:[[I.INVOCATION,I.INVOCATION,I.ASHUNA,I.ADHARA],[]],placements:[monster(0,I.MECHABA,0,true),monster(0,I.MONK,5,true),{player:0,from:'deck',cardId:I.COMPULSORY,zone:'spelltrap',zoneIndex:0,faceUp:false,setTurn:1}]})),droll=uid(t,1,'hand',I.DROLL),crow=uid(t,0,'hand',I.CROW),inventory=H.inventory(t.state),oldWindow=W.YGODrollPriority.status(t.state).windowId;assert(oldWindow);
  expose(t);activate(t,EFFECT,a=>a.sourceUid===droll);activate(t,'MECHABA_NEGATE',a=>a.costUid===crow);sealAndResolve(t);finish(t);assert.equal(loc(t,droll).zone,'gy');assert.equal(locks(t).length,0);assert.equal(W.YGODrollPriority.status(t.state).open,false);
  activate(t,'ACTIVATE_MONSTER_REBORN',a=>a.targetUid===droll);sealAndResolve(t);finish(t);assert.equal(loc(t,droll).zone,'monster');assert.equal(loc(t,droll).player,0);assert.equal(loc(t,droll).item.ownerPlayer,1);
  activate(t,'ACTIVATE_COMPULSORY_EVACUATION_DEVICE',a=>a.targetUid===droll);sealAndResolve(t);finish(t);assert.equal(loc(t,droll).zone,'hand');assert.equal(loc(t,droll).player,1);assert.equal(W.YGODrollPriority.status(t.state).open,false);
  activate(t,'TENYI_VESSEL');passes(t);const send=uid(t,0,'deck',I.ASHUNA),added=uid(t,0,'deck',I.ADHARA);step(t,'PRIORITY_RESOLVE',a=>a.resolutionChoice?.selectionUid===send&&a.resolutionChoice?.addUid===added);assert.equal(loc(t,send).zone,'gy');assert.equal(loc(t,added).zone,'hand');const fresh=W.YGODrollPriority.status(t.state).windowId;assert(fresh&&fresh!==oldWindow);
  expose(t);assert(drolls(t).some(a=>a.sourceUid===droll));activate(t,EFFECT,a=>a.sourceUid===droll);sealAndResolve(t);finish(t);assert(locks(t).length);const uses=t.actions.filter(a=>a.type==='PRIORITY_ACTIVATE'&&a.effectId===EFFECT);assert.equal(uses.length,2);assert(uses.every(a=>a.sourceUid===droll&&a.paid.some(p=>p.kind==='SEND_GY'&&p.uid===droll&&p.player===1&&p.from==='hand'&&p.to==='gy')));assert(!Object.keys(t.state.used).some(k=>/^DROLL/.test(k)));assert.equal(H.inventory(t.state),inventory);witness(t);
 });
 await test('A real Reborn of Aleister does not inherit Mo Ye Special Summon trigger provenance',()=>{
  const t=make({hands:[[I.REBORN,...N.slice(0,4)],[I.DROLL,...N.slice(0,4)]],placements:[gy(0,I.ALEISTER)]}),aleister=uid(t,0,'gy',I.ALEISTER);activate(t,'ACTIVATE_MONSTER_REBORN',a=>a.targetUid===aleister);sealAndResolve(t);assert.equal(loc(t,aleister).zone,'monster');assert.equal(loc(t,aleister).item.summonType,'SPECIAL');assert(!options(t,'TRIGGER_ORDER_ACTIVATE').some(a=>a.effectId==='TRIGGER_ALEISTER_SEARCH'));assert(!t.state.pendingTriggers.some(a=>a.kind==='ALEISTER_SEARCH'));finish(t);witness(t);
 });
 await test('QA: Mo Ye enqueue requires its real Normal or current Reborn stay, not a declared field, Flip marker or forged revival ledger',()=>{
  const declared=make({hands:[[I.LONGYUAN,...N.slice(0,4)],[I.DROLL,...N.slice(0,4)]],placements:[monster(0,I.MOYE,0)]});assert(!options(declared,'TRIGGER_ORDER_ACTIVATE').some(a=>a.effectId==='TRIGGER_MOYE_TOKEN'));assert(!declared.state.pendingTriggers.some(a=>a.kind==='MOYE_TOKEN'));
  // Probe provenance at its actual enqueue boundary. Editing an already-open
  // batch in memory is not a played arrival and is not a fresh replay witness.
  function arrivalProbe(state,mutate,allowed=false){const s=copy(state),pending=s.duel.triggerOrder.entries.map(t=>({kind:t.kind,sourceUid:t.sourceUid,player:t.player}));delete s.duel.triggerOrder;mutate(s);const before=JSON.stringify(s);if(allowed){assert.equal(T.enqueueBatch(s,pending),true);assert(E.enumerate(s).some(a=>a.type==='TRIGGER_ORDER_ACTIVATE'&&a.effectId==='TRIGGER_MOYE_TOKEN'));}else{assert.throws(()=>T.enqueueBatch(s,pending),/TRIGGER_PROFILE_OR_PROVENANCE_UNREVIEWED/);assert.equal(JSON.stringify(s),before);}}
  const normal=sword();step(normal,'NORMAL_SUMMON',a=>a.sourceUid===uid(normal,0,'hand',I.MOYE));const choice=options(normal,'TRIGGER_ORDER_ACTIVATE').find(a=>a.effectId==='TRIGGER_MOYE_TOKEN');assert(choice);arrivalProbe(normal.state,()=>{},true);arrivalProbe(normal.state,s=>{H.locate(s,choice.sourceUid).item.summonType='FLIP';for(const e of s.events)if(e.type==='NORMAL_SUMMON'&&e.uid===choice.sourceUid)e.type='FLIP_SUMMON';});
  const revived=make({hands:[[I.REBORN,I.LONGYUAN,...N.slice(0,3)],[I.DROLL,...N.slice(0,4)]],placements:[gy(0,I.MOYE)]}),target=uid(revived,0,'gy',I.MOYE);activate(revived,'ACTIVATE_MONSTER_REBORN',a=>a.targetUid===target);sealAndResolve(revived);const action=options(revived,'TRIGGER_ORDER_ACTIVATE').find(a=>a.effectId==='TRIGGER_MOYE_TOKEN');assert(action);const original=JSON.stringify(revived.state);
  arrivalProbe(revived.state,()=>{},true);for(const mutate of [s=>{s.events=s.events.filter(e=>!(e.type==='SPECIAL_SUMMON_FROM_GY'&&e.uid===target));},s=>{s.events=s.events.filter(e=>!(e.type==='PRIORITY_LINK_RESOLVED'&&e.effectId==='ACTIVATE_MONSTER_REBORN'));},s=>{H.locate(s,target).item.summonOriginZone='hand';},s=>{H.locate(s,target).item.zoneStay++;}])arrivalProbe(revived.state,mutate);
  assert.equal(JSON.stringify(revived.state),original);
 });
 await test('The rest-of-turn lock expires through a real End Phase and next-turn transition',()=>{
  const t=lockAfterSearch();const turn=t.state.turn;assert(locks(t).length);advance(t,'END');finish(t);let guard=0;while(!options(t,'DUEL_NEXT_TURN').length&&guard++<8)step(t,'PRIORITY_PASS');assert(guard<8);step(t,'DUEL_NEXT_TURN');assert.equal(t.state.turn,turn+1);assert.equal(t.state.activePlayer,1);assert.equal(locks(t).length,0);assert.equal(drolls(t).length,0);witness(t);
 });
 await test('Fresh replay rejects a changed Droll cost, its activation origin and the resulting lock scope',()=>{
  const t=lockAfterSearch(),line=witness(t);for(const mutate of [x=>x.actions.find(a=>a.type==='PRIORITY_ACTIVATE'&&a.effectId===EFFECT).paid[0].uid='invented',x=>{const a=x.actions.find(a=>a.type==='PRIORITY_ACTIVATE'&&a.effectId===EFFECT);a.windowId+='forged';},x=>{const a=x.actions.find(a=>a.type==='PRIORITY_ACTIVATE'&&a.effectId===EFFECT);const link=a.after.duel.priorityChain.links.find(l=>l.effectId===EFFECT);assert(link);link.activationOrigin.zone='gy';},x=>{x.after.locks.find(l=>l.kind==='NO_DECK_TO_HAND').appliesToPlayers=[0];x.state=copy(x.after);}]){const bad=copy(line);mutate(bad);assert.equal(E.replay(bad,{deck:t.deck}).pass,false);}
 });
 await test('QA: incompatible or unpayable hand costs reject before any Droll moves or lock is applied',()=>{
  const t=search(make());expose(t);const a=copy(drolls(t)[0]),source=loc(t,a.sourceUid).item,original=JSON.stringify(t.state),inventory=H.inventory(t.state);
  for(const key of ['cannotBeSentToGY','cannotBeSentToGy','cannotBeSentToGraveyard','cannotSendToGy','sendToGyPrevented','sendToGyRedirect','banishInsteadOfGy','leaveFieldRedirect']){source[key]=true;assert.equal(drolls(t).length,0);reject(t,a);assert.equal(loc(t,a.sourceUid).zone,'hand');assert.equal(locks(t).length,0);delete source[key];assert(drolls(t).some(x=>x.sourceUid===a.sourceUid));}
  const catalogue=W.YGODataCatalog;try{W.YGODataCatalog={...catalogue,profileCompatible:n=>Number(n)===I.DROLL?false:typeof catalogue.profileCompatible==='function'?catalogue.profileCompatible(n):true};assert.equal(drolls(t).length,0);reject(t,a);assert.equal(loc(t,a.sourceUid).zone,'hand');assert.equal(H.inventory(t.state),inventory);}finally{W.YGODataCatalog=catalogue;}
  assert.equal(JSON.stringify(t.state),original);assert(drolls(t).length);
 });
 await test('QA: a forged cached opportunity or physical observation cannot make an initial Droll legal',()=>{
  const t=make(),before=JSON.stringify(t.state);const bad=copy(t.state);bad.duel.drollPriorityWindow={id:'invented',sourceChainId:'invented',recipientPlayers:[0],turn:bad.turn,phase:bad.phase,originObservationIds:['invented'],followingChainId:null};assert.equal(E.enumerate(bad).length,0);assert.equal(E.execute(bad,{type:'PRIORITY_ACTIVATE',effectId:EFFECT,player:1,sourceUid:uid(t,1,'hand',I.DROLL),windowId:'invented',afterPlayer:0}).pass,false);
  const observed=copy(t.state);observed.events.push({type:'DROLL_PRIORITY_DECK_TO_HAND_OBSERVED',observationId:'invented',uid:'invented',player:0,turn:observed.turn,phase:observed.phase,from:'deck',to:'hand',sourceChainId:'invented',sourceLinkId:'invented'});assert.equal(E.enumerate(observed).length,0);assert.equal(JSON.stringify(t.state),before);
 });
 await test('QA: Draw Phase and Damage Step helper additions are excluded with a positive ordinary observer control',()=>{
  const base=make();step(base,'NORMAL_SUMMON',a=>a.sourceUid===uid(base,0,'hand',I.ALEISTER));step(base,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='TRIGGER_ALEISTER_SEARCH');passes(base);const target=uid(base,0,'deck',I.INVOCATION),source=JSON.stringify(base.state),count=s=>s.events.filter(e=>e.type==='DROLL_PRIORITY_DECK_TO_HAND_OBSERVED').length;
  const control=copy(base.state),before=count(control);H.move(control,target,'hand');assert.equal(count(control),before+1);
  for(const mode of ['DRAW','DAMAGE']){const state=copy(base.state),prior=count(state);if(mode==='DRAW')state.phase='DRAW';else state.duel.damageStep={stage:'DAMAGE_CALCULATION'};H.move(state,target,'hand');assert.equal(count(state),prior);assert.equal(W.YGODrollPriority.status(state).open,false);}
  assert.equal(JSON.stringify(base.state),source);
 });
 await test('The existing atomic packet retains its payload, physical cost and old window when priority is disabled',()=>{
  const t=make({context:{priorityMode:false,triggerOrderMode:false}}),droll=uid(t,1,'hand',I.DROLL);step(t,'NORMAL_SUMMON',a=>a.sourceUid===uid(t,0,'hand',I.ALEISTER));const invocation=uid(t,0,'deck',I.INVOCATION);step(t,'ALEISTER_SEARCH',a=>a.selectionUid===invocation);const eventIndex=t.state.events.findLastIndex(e=>e.type==='SEARCH'&&e.uid===invocation),a=options(t,EFFECT)[0];assert.equal(JSON.stringify(a),JSON.stringify({type:EFFECT,player:1,sourceUid:droll,afterPlayer:0,eventIndex}));const result=step(t,EFFECT);assert.equal(result.action.paid[0].kind,'SEND_GY');assert.equal(loc(t,droll).zone,'gy');assert(locks(t).length);assert.equal(options(t,'PRIORITY_ACTIVATE').length,0);witness(t);
 });
 await test('Bounded priority search returns a real Droll-lock history and every returned line replays freshly',async()=>{
  const t=make(),before=JSON.stringify(t.initial),result=await E.search(t.initial,{goal:s=>s.locks.some(l=>l.kind==='NO_DECK_TO_HAND'&&l.untilTurn>=s.turn),maxDepth:14,maxStates:2500,maxMs:20000,checkCurrentDeck:false});assert.equal(result.pass,true,JSON.stringify(result));assert(result.lines.length,JSON.stringify({status:result.status,expanded:result.expanded,stopReasons:result.stopReasons}));for(const line of result.lines){assert(line.actions.some(a=>a.type==='PRIORITY_ACTIVATE'&&a.effectId===EFFECT));assert.equal(E.replay(line,{deck:t.deck}).pass,true);witnesses.push({actionTypes:line.actions.map(a=>a.type),replayPass:true,origin:'BOUNDED_SEARCH'});}assert.equal(result.globalOptimalityProven,false);assert.equal(result.globalEnumerationComplete,false);assert.equal(JSON.stringify(t.initial),before);
 });
 const report={schema:'ygo-droll-priority-r33/v1',pass:tests.every(x=>x.pass),total:tests.length,tests,witnesses,scope:{effectId:EFFECT,priorityHandActivation:true,physicalCostAtActivation:true,wholePriorChainRequired:true,normalDrawPhaseExcluded:true,noInventedHardOncePerTurn:true,registeredTcgProfilesOnly:true,initialPlacementsDeclared:true,qaProbesExcludedFromWitnesses:true,testOnlyCatalogueOverrideExcludedFromWitnesses:true,sameFollowingChainFreshAdditionCausalWitness:false,officialRulesCertified:false,competitiveCertified:false}};
 const flag=process.argv.indexOf('--output'),output=flag>=0?path.resolve(process.argv[flag+1]):path.join(ROOT,'tests/droll-priority-r33-results.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:report.pass,total:report.total,witnesses:report.witnesses.length,failed:tests.filter(x=>!x.pass),output},null,2));if(!report.pass)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});

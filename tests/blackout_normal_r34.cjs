'use strict';
/* Only executed physical transitions and fresh replay enter witnesses.
 * Declared openings/previous fields are assumptions. QA states are excluded. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..'),copy=structuredClone,readOriginal=fs.readFileSync;
const loaded=new Map(),sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
loaded.set('tests/blackout_normal_r34.cjs',sha(readOriginal(__filename)));
fs.readFileSync=function(file,...args){const value=readOriginal.call(fs,file,...args);if(typeof file==='string'){
 const relative=path.relative(ROOT,path.resolve(file));if(!relative.startsWith('..')&&/^(src|examples|tests)\//.test(relative)&&!loaded.has(relative))loaded.set(relative,sha(Buffer.isBuffer(value)?value:Buffer.from(value,'utf8')));
}return value;};
const {setup,N}=require('./trigger_order.cjs');
const I={BLACKOUT:14821890,MOYE:20001443,TOKEN:20001444,CHIXIAO:69248256,CHENGYING:96633955,ALEISTER:86120751,BEWD:89631139,COMPULSORY:94192409,REBORN:83764718,
 SPARK:83994433,MECHABA:75286621,ROAR:51339637,WOLF:87871125,BALELYNX:14812471,GAZELLE:26889158,CROW:24508238,MIRRORJADE:44146295,ASH:14558127,SPIRIT:59822133,BRANDED:44362883,ALBAZ:68468459,LUBELLION:70534340,DARK:46986414,SHELL:18108166};
const EFFECT='ACTIVATE_SWORDSOUL_BLACKOUT',REPLACE='PRIORITY_BLACKOUT_REPLACEMENT',MIRRORJADE='PRIORITY_BLACKOUT_DECLINE_MIRRORJADE';

(async()=>{
 const h=await setup(),{W,E,uid,loc,step,passes,replay,monster,gy}=h,H=E.helpers,tests=[],witnesses=[];
 for(const name of ['priority-fusions','priority-responses-expanded','card-profiles-expanded','swordsoul-banish','swordsoul-blackout'])vm.runInNewContext(fs.readFileSync(path.join(ROOT,'src/app/'+name+'.js'),'utf8'),{window:W,structuredClone,console,Date,Promise,setTimeout,clearTimeout,performance},{filename:name+'.js'});
 await Promise.resolve();const P=W.YGOPriorityChain,T=W.YGOTriggerOrder;
 const filler=[46986414,46986414,46986414,63749102,63749102,63749102,74367458,74367458,74367458,27125110,27125110,27125110];
 const options=(t,type)=>E.enumerate(t.state).filter(a=>!type||a.type===type),acts=t=>options(t,'PRIORITY_ACTIVATE').filter(a=>a.effectId===EFFECT);
 const trap=(p,n=I.BLACKOUT,column=0,setTurn=1)=>({player:p,cardId:n,from:'deck',zone:'spelltrap',zoneIndex:column,faceUp:false,setTurn});
 function make(o={}){
  const placements=copy(o.placements||[trap(0),monster(0,I.MOYE,0),monster(1,I.ALEISTER,0),monster(1,I.BEWD,1)]),hands=o.hands||[N.slice(0,5),N.slice(0,5)],cards=o.cards||[[],[]],extras=o.extra||[[],[]];
  const seeds=[0,1].map(p=>{const base=[...hands[p],...cards[p],...placements.filter(x=>x.player===p&&x.from==='deck').map(x=>x.cardId)];return[...base,...filler.filter(n=>!base.includes(n))];});
  for(const p of [0,1]){const at=seeds[p].indexOf(I.BEWD);if(at>=0)seeds[p].splice(at,1);}
  const ed=[0,1].map(p=>[...extras[p],...placements.filter(x=>x.player===p&&x.from==='extra').map(x=>x.cardId)]);
  return h.make({main:seeds[0],opponentMain:seeds[1],extra:ed[0],opponentExtra:ed[1],hand:hands[0],opponentHand:hands[1],placements,phase:o.phase||'MAIN 1',activePlayer:o.activePlayer??0,context:{manualBothPlayers:true,...(o.context||{})}});
 }
 const test=async(name,fn)=>{try{await fn();tests.push({name,pass:true});}catch(error){tests.push({name,pass:false,error:error.stack});}};
 const activate=(t,pred=()=>true)=>step(t,'PRIORITY_ACTIVATE',a=>a.effectId===EFFECT&&pred(a));
 const effect=(t,id,pred=()=>true)=>step(t,'PRIORITY_ACTIVATE',a=>a.effectId===id&&pred(a));
 function reject(t,a){const before=JSON.stringify(t.state),r=E.execute(t.state,a);assert.equal(r.pass,false,JSON.stringify(r));assert.equal(JSON.stringify(t.state),before);return r;}
 function witness(t,origin='EXECUTED_HISTORY'){const line=replay(t);witnesses.push({actionTypes:t.actions.map(a=>a.type),replayPass:true,origin});return line;}
 function perform(t,a){return step(t,a.type,x=>JSON.stringify(x)===JSON.stringify(a));}
 function resolve(t,{replacement=()=>false}={}){
  if(!P.resolvePending(t.state))passes(t);let guard=0;
  while(P.resolvePending(t.state)&&guard++<50){const list=options(t);let a=list.find(a=>a.type===REPLACE&&a.selection&&replacement(a));
   if(!a)a=list.find(a=>a.type===REPLACE&&a.decline===true)||list.find(a=>a.type===MIRRORJADE)||list.find(a=>a.type==='PRIORITY_RESOLVE');
   assert(a,'No allowed resolution/explicit replacement choice: '+JSON.stringify(list));perform(t,a);
  }assert(guard<50);return t;
 }
 function finish(t){let guard=0;while((P.isOpen(t.state)||T.isOpen(t.state))&&guard++<80){
  if(T.isOpen(t.state)){const mandatory=options(t,'TRIGGER_ORDER_ACTIVATE').find(a=>a.mandatory===true);if(mandatory)perform(t,mandatory);else step(t,'TRIGGER_ORDER_DECLINE');}
  else if(P.resolvePending(t.state))resolve(t);else step(t,'PRIORITY_PASS');
 }assert(guard<80);return t;}
 function targetUids(a){return[a.ownTargetUid,...a.opponentTargetUids];}
 function destroyed(t){return t.actions.flatMap(a=>a.events).filter(e=>e.type==='DESTROYED_BY_EFFECT'&&e.actionType===EFFECT);}
 function advance(t,toPhase){let guard=0;while(!options(t,'DUEL_ADVANCE_PHASE').some(a=>a.toPhase===toPhase)&&guard++<8)step(t,'PRIORITY_PASS');assert(guard<8);step(t,'DUEL_ADVANCE_PHASE',a=>a.toPhase===toPhase);}

 await test('Blackout normal is a Speed2 field Trap activation with no printed cost and independent Token use budget',()=>{
  const card=H.lookup(I.BLACKOUT);assert.match(card.desc,/Target 1 Wyrm/);assert.match(card.desc,/use each effect/);
  const meta=P.effectMetadata(EFFECT);assert(meta);assert.equal(meta.kind,'TRAP_CARD_ACTIVATION');assert.equal(meta.spellSpeed,2);assert.deepEqual([...meta.activationZones],['spelltrap']);assert.deepEqual([...meta.ashCategories],[]);
  const caps=W.YGOSwordsoulBlackout.capabilities();assert.equal(caps.normalTrapDestructionImplemented,true);assert.equal(caps.priorityOnly,true);
  const t=make(),a=acts(t)[0];assert(a);assert.equal(targetUids(a).length,3);assert.equal(new Set(targetUids(a)).size,3);assert.equal(loc(t,a.ownTargetUid).player,0);assert.equal(Number(H.card(loc(t,a.ownTargetUid).item).race),0x800000);assert(a.opponentTargetUids.every(u=>loc(t,u).player===1));assert.deepEqual([...a.opponentTargetUids].sort(),[...a.opponentTargetUids]);
  assert.equal(t.state.used.BLACKOUT_DESTROY,undefined);assert.equal(t.state.used.BLACKOUT_TOKEN,undefined);
 });
 await test('A real activation fixes three physical targets and consumes use before destroying any target',()=>{
  const t=make(),inventory=H.inventory(t.state),a=copy(acts(t)[0]),targets=targetUids(a),r=activate(t);assert.equal(r.action.paid.length,0);assert.equal(loc(t,a.sourceUid).zone,'spelltrap');assert.equal(loc(t,a.sourceUid).item.faceUp,true);assert(targets.every(u=>loc(t,u).zone==='monster'));
  assert.equal(t.state.used.BLACKOUT_DESTROY,true);assert.equal(t.state.used.BLACKOUT_TOKEN,undefined);const link=t.state.duel.priorityChain.links.at(-1);assert.equal(link.kind,'TRAP_CARD_ACTIVATION');assert.equal(link.activationOrigin.zone,'spelltrap');assert.equal(H.inventory(t.state),inventory);
  resolve(t);finish(t);assert(targets.every(u=>loc(t,u).zone==='gy'));assert.equal(loc(t,a.sourceUid).zone,'gy');assert.equal(destroyed(t).length,3);assert.equal(H.inventory(t.state),inventory);assert.equal(acts(t).length,0);assert(!t.state.pendingTriggers.some(x=>x.kind==='BLACKOUT_TOKEN'));assert(!t.state.zones[0].monster.some(x=>x.token));witness(t);
 });
 await test('All three destruction events are emitted by one resolving link with no intervening chain window',()=>{
  const t=make();activate(t);resolve(t);finish(t);const rows=t.actions.filter(a=>a.events.some(e=>e.type==='DESTROYED_BY_EFFECT'&&e.actionType===EFFECT));assert.equal(rows.length,1);assert.equal(rows[0].type,'PRIORITY_RESOLVE');assert.equal(rows[0].events.filter(e=>e.type==='DESTROYED_BY_EFFECT').length,3);assert(rows[0].events.filter(e=>e.type==='DESTROYED_BY_EFFECT').every(e=>e.sourceUid===uid(t,0,'gy',I.BLACKOUT)));witness(t);
 });
 for(const p of [0,1])await test('Controller '+p+' can activate its own previous-turn Set Blackout with its independent name budget',()=>{
  const t=make({activePlayer:p,placements:[trap(p),monster(p,I.MOYE,0),monster(1-p,I.ALEISTER,0),monster(1-p,I.BEWD,1)]}),source=uid(t,p,'spelltrap',I.BLACKOUT);activate(t,a=>a.player===p);resolve(t);finish(t);assert.equal(loc(t,source).zone,'gy');assert.equal(t.state.used[p?'BLACKOUT_DESTROY:1':'BLACKOUT_DESTROY'],true);assert.equal(t.state.used[p?'BLACKOUT_DESTROY':'BLACKOUT_DESTROY:1'],undefined);assert.equal(destroyed(t).length,3);witness(t);
 });
 await test('A previous-turn Set opposing Spell/Trap is a legal second opponent target and moves as destruction',()=>{
  const t=make({placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.ALEISTER,0),trap(1,I.COMPULSORY,2)]}),other=uid(t,1,'spelltrap',I.COMPULSORY);activate(t,a=>a.opponentTargetUids.includes(other));resolve(t);finish(t);assert.equal(loc(t,other).zone,'gy');assert(destroyed(t).some(e=>e.uid===other&&e.from==='spelltrap'));witness(t);
 });
 await test('Missing Wyrm, face-down Wyrm or fewer than two opposing field cards cannot form an activation',()=>{
  const scenarios=[[],[trap(0),monster(0,I.ALEISTER,0),monster(1,I.ALEISTER,0),monster(1,I.BEWD,1)], [trap(0),monster(0,I.MOYE,0,false,{faceUp:false,position:'SET'}),monster(1,I.ALEISTER,0),monster(1,I.BEWD,1)], [trap(0),monster(0,I.MOYE,0),monster(1,I.ALEISTER,0)]];
  for(const placements of scenarios){const t=make({placements});assert.equal(acts(t).length,0);assert.equal(t.state.used.BLACKOUT_DESTROY,undefined);}
 });
 await test('Hand activation, same-turn Set and already face-up sources are excluded without spending a use',()=>{
  for(const placements of [[monster(0,I.MOYE,0),monster(1,I.ALEISTER,0),monster(1,I.BEWD,1)],[trap(0,I.BLACKOUT,0,2),monster(0,I.MOYE,0),monster(1,I.ALEISTER,0),monster(1,I.BEWD,1)],[{...trap(0),faceUp:true},monster(0,I.MOYE,0),monster(1,I.ALEISTER,0),monster(1,I.BEWD,1)]]){
   const handSource=placements.every(x=>x.cardId!==I.BLACKOUT),t=make({placements,hands:handSource?[[I.BLACKOUT,...N.slice(0,4)],N.slice(0,5)]:undefined});assert.equal(acts(t).length,0);assert.equal(t.state.used.BLACKOUT_DESTROY,undefined);
  }
 });
 await test('Forged source, controller, duplicate targets, wrong sides and extra cost fields are rejected atomically',()=>{
  const t=make(),a=copy(acts(t)[0]);for(const mutate of [x=>x.sourceUid='invented',x=>x.player=1,x=>x.ownTargetUid=x.opponentTargetUids[0],x=>x.opponentTargetUids=[x.opponentTargetUids[0],x.opponentTargetUids[0]],x=>x.opponentTargetUids=[x.ownTargetUid,x.opponentTargetUids[0]],x=>x.opponentTargetUids.reverse(),x=>x.costUid=x.ownTargetUid,x=>x.targetUid=x.ownTargetUid]){const bad=copy(a);mutate(bad);reject(t,bad);}assert.equal(t.state.used.BLACKOUT_DESTROY,undefined);
 });
 await test('Mechaba really discards a Trap, negates Blackout activation and banishes that same field source',()=>{
  const t=make({hands:[N.slice(0,5),[I.COMPULSORY,...N.slice(0,4)]],placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.MECHABA,0,true),monster(1,I.BEWD,1)]}),a=copy(acts(t)[0]),targets=targetUids(a),cost=uid(t,1,'hand',I.COMPULSORY);activate(t);const r=effect(t,'MECHABA_NEGATE',x=>x.costUid===cost);assert(r.action.paid.some(p=>p.uid===cost&&p.kind==='SEND_GY'));assert.equal(loc(t,cost).zone,'gy');resolve(t);finish(t);assert.equal(loc(t,a.sourceUid).zone,'banished');assert(targets.every(u=>loc(t,u).zone==='monster'));assert.equal(destroyed(t).length,0);assert.equal(t.state.used.BLACKOUT_DESTROY,true);assert.equal(t.state.used.BLACKOUT_TOKEN,undefined);witness(t);
 });
 await test('Roar can negate the Trap activation without a discard and Blackout use remains spent',()=>{
  const t=make({placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.WOLF,5,true),monster(1,I.BEWD,1),trap(1,I.ROAR,0)]}),a=copy(acts(t).find(x=>!x.opponentTargetUids.includes(uid(t,1,'spelltrap',I.ROAR)))||acts(t)[0]);activate(t,x=>JSON.stringify(x)===JSON.stringify(a));const r=effect(t,'SALAMANGREAT_ROAR');assert.equal(r.action.paid.length,0);resolve(t);finish(t);assert.equal(loc(t,a.sourceUid).zone,'gy');assert.equal(destroyed(t).length,0);assert.equal(t.state.used.BLACKOUT_DESTROY,true);assert(uid(t,1,'gy',I.ROAR));witness(t);
 });
 await test('Own Roar counters Mechaba while its paid Trap remains in GY and Blackout destroys surviving targets',()=>{
  const t=make({hands:[N.slice(0,5),[I.COMPULSORY,...N.slice(0,4)]],placements:[trap(0),trap(0,I.ROAR,1),monster(0,I.MOYE,0),monster(0,I.WOLF,5,true),monster(1,I.MECHABA,0,true),monster(1,I.BEWD,1)]}),mechaba=uid(t,1,'monster',I.MECHABA),cost=uid(t,1,'hand',I.COMPULSORY),a=copy(acts(t)[0]);activate(t);effect(t,'MECHABA_NEGATE',x=>x.costUid===cost);effect(t,'SALAMANGREAT_ROAR');resolve(t);finish(t);assert.equal(loc(t,mechaba).zone,'gy');assert.equal(loc(t,cost).zone,'gy');assert.equal(loc(t,a.sourceUid).zone,'gy');assert.equal(destroyed(t).length,2);assert(targetUids(a).every(u=>loc(t,u).zone==='gy'));witness(t);
 });
 await test('Ash and Spirit never receive a false search or Graveyard activation response to Blackout',()=>{
  const t=make({hands:[N.slice(0,5),[I.ASH,...N.slice(0,4)]],placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.SPIRIT,0,true),monster(1,I.BEWD,1)]});activate(t);const list=options(t,'PRIORITY_ACTIVATE');assert(!list.some(a=>['ASH_BLOSSOM','SPIRIT_GY_NEGATE'].includes(a.effectId)));resolve(t);finish(t);witness(t);
 });
 await test('A chained Spark shield prevents only its protected target and is spent by this destruction event',()=>{
  const t=make({placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.SPARK,0,true),monster(1,I.BEWD,1)]}),spark=uid(t,1,'monster',I.SPARK),a=copy(acts(t)[0]);activate(t);effect(t,'STARDUST_SPARK_PROTECTION',x=>x.targetUid===spark);resolve(t);finish(t);assert.equal(loc(t,spark).zone,'monster');assert.equal(loc(t,spark).item.sparkProtection.remaining,0);assert.equal(destroyed(t).length,2);assert(targetUids(a).filter(u=>u!==spark).every(u=>loc(t,u).zone==='gy'));assert(t.actions.some(a=>a.events.some(e=>/SPARK/.test(e.type)&&/PREVENT/.test(e.type))));witness(t);
 });
 await test('Compulsory can remove one target in a real higher link; the other two are still destroyed',()=>{
  const t=make({placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.ALEISTER,0),monster(1,I.BEWD,1),trap(1,I.COMPULSORY,0)]}),aleister=uid(t,1,'monster',I.ALEISTER),bewd=uid(t,1,'monster',I.BEWD),source=uid(t,1,'spelltrap',I.COMPULSORY);
  activate(t,a=>a.opponentTargetUids.includes(aleister)&&a.opponentTargetUids.includes(bewd));effect(t,'ACTIVATE_COMPULSORY_EVACUATION_DEVICE',a=>a.sourceUid===source&&a.targetUid===aleister);resolve(t);finish(t);assert.equal(loc(t,aleister).zone,'hand');assert.equal(loc(t,bewd).zone,'gy');assert.equal(uid(t,0,'monster',I.MOYE),undefined);assert.equal(destroyed(t).length,2);assert(!destroyed(t).some(e=>e.uid===aleister));witness(t);
 });
 await test('Balelynx replacement is an explicit opposing-player choice that protects both simultaneous Salamangreat victims',()=>{
  const t=make({placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.WOLF,5,true),monster(1,I.GAZELLE,0),{player:1,from:'extra',cardId:I.BALELYNX,zone:'gy'}]}),balelynx=uid(t,1,'gy',I.BALELYNX),a=copy(acts(t)[0]);activate(t);passes(t);assert.equal(options(t,'PRIORITY_RESOLVE').length,0);const candidates=options(t,REPLACE);assert(candidates.some(x=>x.player===1&&x.selection?.providerId==='SALAMANGREAT_BALELYNX'));resolve(t,{replacement:x=>x.selection?.providerId==='SALAMANGREAT_BALELYNX'});finish(t);
  assert.equal(loc(t,balelynx).zone,'banished');assert(a.opponentTargetUids.every(u=>loc(t,u).zone==='monster'));assert.equal(loc(t,a.ownTargetUid).zone,'gy');assert.equal(destroyed(t).length,1);const paid=t.actions.filter(a=>a.type===REPLACE).flatMap(a=>a.paid);assert.equal(paid.filter(p=>p.uid===balelynx&&p.kind==='REPLACEMENT_BANISH').length,1);assert.equal(t.state.used['SALAMANGREAT_BALELYNX_PROTECT:1'],true);witness(t);
 });
 await test('Declining Balelynx is recorded and destroys both Salamangreat targets without consuming its GY copy',()=>{
  const t=make({placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.WOLF,5,true),monster(1,I.GAZELLE,0),{player:1,from:'extra',cardId:I.BALELYNX,zone:'gy'}]}),b=uid(t,1,'gy',I.BALELYNX);activate(t);resolve(t);finish(t);assert.equal(loc(t,b).zone,'gy');assert.equal(destroyed(t).length,3);assert(t.actions.some(a=>a.type===REPLACE&&a.decline===true&&a.player===1));assert.equal(t.state.used['SALAMANGREAT_BALELYNX_PROTECT:1'],undefined);witness(t);
 });
 await test('Both players can replace their own Chengying destruction before one final simultaneous destruction action',()=>{
  const t=make({placements:[trap(0),monster(0,I.CHENGYING,0,true),monster(1,I.CHENGYING,0,true),monster(1,I.ALEISTER,1),gy(0,N[5]),gy(1,N[5])]}),c0=uid(t,0,'monster',I.CHENGYING),c1=uid(t,1,'monster',I.CHENGYING),costs=[uid(t,0,'gy',N[5]),uid(t,1,'gy',N[5])];activate(t);resolve(t,{replacement:a=>a.selection?.providerId==='CHENGYING_EFFECT_DESTRUCTION_REPLACEMENT'});
  assert(costs.every(u=>loc(t,u).zone==='banished'));assert.equal(loc(t,c0).zone,'monster');assert.equal(loc(t,c1).zone,'monster');assert.equal(destroyed(t).length,1);assert.equal(t.actions.filter(a=>a.type===REPLACE&&a.selection).length,2);assert(!t.actions.filter(a=>a.type===REPLACE).some(a=>a.events.some(e=>e.type==='PRIORITY_LINK_ADDED')));finish(t);witness(t);
 });
 await test('Mirrorjade proper Fusion departure is explicitly declined at resolution, never invented as an automatic new effect',()=>{
  const t=make({activePlayer:1,hands:[N.slice(0,5),[I.BRANDED,...N.slice(0,4)]],cards:[[],[I.ALBAZ,I.DARK]],extra:[[],[I.LUBELLION,I.MIRRORJADE]],placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.BEWD,1)]});
  effect(t,'BRANDED_FUSION_LUBELLION');resolve(t);step(t,'TRIGGER_ORDER_ACTIVATE',a=>a.effectId==='PRIORITY_LUBELLION_FUSION_MIRRORJADE');resolve(t);const target=uid(t,1,'monster',I.MIRRORJADE);assert(target);assert.equal(loc(t,target).item.summonType,'FUSION');step(t,'PRIORITY_PASS');activate(t);passes(t);const status=E.enumerationStatus(t.state);assert.equal(status.complete,false);assert(JSON.stringify(status).includes('BLACKOUT_MIRRORJADE_DEPARTURE_ACTIVATION_NOT_IMPLEMENTED'));step(t,MIRRORJADE);resolve(t);finish(t);assert.equal(loc(t,target).zone,'gy');assert(t.actions.some(a=>a.type===MIRRORJADE&&a.sourceUid===target&&a.player===1));assert.equal(t.actions.filter(a=>a.type==='PRIORITY_ACTIVATE'&&/MIRRORJADE.*END/.test(a.effectId)).length,0);witness(t);
 });
 await test('A declared starting Mirrorjade has no fabricated witnessed Fusion departure opportunity',()=>{
  const t=make({placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.MIRRORJADE,0,true,{properlySummoned:true,declaredSummonType:'FUSION'}),monster(1,I.BEWD,1)]}),target=uid(t,1,'monster',I.MIRRORJADE);assert.equal(loc(t,target).item.summonType,'DECLARED_STARTING_FIELD');activate(t);resolve(t);finish(t);assert.equal(loc(t,target).zone,'gy');assert(!t.actions.some(a=>a.type===MIRRORJADE));witness(t);
 });
 await test('A name use prevents a second physical Blackout this turn without consuming its separate Token effect',()=>{
  const t=make({placements:[trap(0,I.BLACKOUT,0),trap(0,I.BLACKOUT,1),monster(0,I.CHENGYING,0,true),monster(1,I.ALEISTER,0),monster(1,I.BEWD,1),gy(0,N[5])]}),second=t.state.zones[0].spelltrap[1].uid;activate(t,a=>a.sourceUid!==second);resolve(t,{replacement:a=>a.selection?.providerId==='CHENGYING_EFFECT_DESTRUCTION_REPLACEMENT'});finish(t);assert.equal(loc(t,second).zone,'spelltrap');assert.equal(acts(t).length,0);assert.equal(t.state.used.BLACKOUT_DESTROY,true);assert.equal(t.state.used.BLACKOUT_TOKEN,undefined);witness(t);
 });
 await test('A genuinely banished negated Blackout can still use its separate Token effect in the next SEGOC chain',()=>{
  const t=make({hands:[N.slice(0,5),[I.COMPULSORY,...N.slice(0,4)]],placements:[trap(0),monster(0,I.MOYE,0),monster(1,I.MECHABA,0,true),monster(1,I.BEWD,1)]}),blackout=uid(t,0,'spelltrap',I.BLACKOUT);activate(t);effect(t,'MECHABA_NEGATE',a=>a.costUid===uid(t,1,'hand',I.COMPULSORY));resolve(t);const optional=options(t,'TRIGGER_ORDER_ACTIVATE').find(a=>a.effectId==='TRIGGER_BLACKOUT_TOKEN');assert(optional);perform(t,optional);resolve(t);finish(t);assert.equal(t.state.used.BLACKOUT_DESTROY,true);assert.equal(t.state.used.BLACKOUT_TOKEN,true);assert(t.state.zones[0].monster.some(x=>x.token&&x.generatedBy===blackout));assert.equal(loc(t,blackout).zone,'banished');witness(t);
 });
 await test('Fresh replay rejects target, paid-cost, use-budget and final-zone tampering',()=>{
  const t=make();activate(t);resolve(t);finish(t);const line=witness(t);for(const mutate of [x=>x.actions.find(a=>a.effectId===EFFECT).ownTargetUid='invented',x=>x.actions.find(a=>a.effectId===EFFECT).opponentTargetUids.reverse(),x=>x.actions.find(a=>a.effectId===EFFECT).paid.push({kind:'SEND_GY',uid:'invented'}),x=>x.after.used.BLACKOUT_DESTROY=false,x=>{const a=x.after.zones[0].gy.find(v=>H.baseId(v)===I.MOYE);a.zoneStay++;x.state=copy(x.after);}]){const forged=copy(line);mutate(forged);assert.equal(E.replay(forged,{deck:t.deck}).pass,false);}
 });
 await test('QA: changing controller or face-up status in the same field stay does not erase selected targets',()=>{
  const base=make({placements:[trap(0),monster(0,I.SHELL,0),monster(1,I.ALEISTER,0),monster(1,I.BEWD,1)]});activate(base);passes(base);const target=uid(base,1,'monster',I.ALEISTER),own=uid(base,0,'monster',I.SHELL);
  for(const change of [s=>{H.locate(s,own).item.faceUp=false;H.locate(s,own).item.position='SET';},s=>{const before=H.locate(s,target).item.monsterStay;H.move(s,target,'monster',{player:0});H.locate(s,target).item.zoneIndex=2;assert.equal(H.locate(s,target).item.monsterStay,before);}]){
   const t={...base,state:copy(base.state),actions:[]};change(t.state);resolve(t);assert.equal(loc(t,target).zone,'gy');assert.equal(loc(t,own).zone,'gy');
  }
 });
 await test('QA: target relation itself does not recheck an original race value; unsupported race-changing play is not invented',()=>{
  const t=make(),own=uid(t,0,'monster',I.MOYE),at=W.YGOSwordsoulBlackout.targetRelation(t.state,own),original=JSON.stringify(t.state);const altered=copy(t.state);H.locate(altered,own).item.card.race=2;assert.equal(W.YGOSwordsoulBlackout.sameTargetRelation(altered,at),true);assert.equal(JSON.stringify(t.state),original);
 });
 await test('QA: a target leaving and returning in a new field stay is not destroyed through the old target relation',()=>{
  const base=make();const a=copy(acts(base)[0]);activate(base);passes(base);const target=a.opponentTargetUids[0],before=copy(base.state),old=loc(base,target).item.monsterStay;H.move(base.state,target,'gy');H.move(base.state,target,'monster',{player:1});const fresh=loc(base,target).item;fresh.zoneIndex=3;fresh.faceUp=true;fresh.position='ATTACK';assert.notEqual(fresh.monsterStay,old);resolve(base);assert.equal(loc(base,target).zone,'monster');assert(targetUids(a).filter(u=>u!==target).every(u=>loc(base,u).zone==='gy'));assert.notEqual(JSON.stringify(base.state),JSON.stringify(before));
 });
 await test('QA: unknown departure/attachment profiles, forbidden targeting and Damage Step fail before activation',()=>{
  const t=make(),a=copy(acts(t)[0]),before=JSON.stringify(t.state);
  for(const [uid,key,value] of [[a.ownTargetUid,'overlayUids',['invented']],[a.opponentTargetUids[0],'leaveFieldRedirect','UNKNOWN'],[a.opponentTargetUids[0],'cannotBeTargeted',true]]){
   const state=copy(t.state),x=H.locate(state,uid).item;x[key]=value;assert(!E.enumerate(state).some(c=>c.type==='PRIORITY_ACTIVATE'&&c.effectId===EFFECT));assert.equal(E.execute(state,a).pass,false);assert.equal(state.used.BLACKOUT_DESTROY,undefined);
  }
  const damage=copy(t.state);damage.duel.damageStep={stage:'DAMAGE_CALCULATION'};assert(!E.enumerate(damage).some(c=>c.effectId===EFFECT));assert.equal(JSON.stringify(t.state),before);
 });
 await test('Priority-disabled legacy states do not silently acquire an atomic Blackout packet',()=>{
  const t=make({context:{priorityMode:false,triggerOrderMode:false}});assert.equal(acts(t).length,0);assert(!options(t).some(a=>a.type===EFFECT));reject(t,{type:EFFECT,player:0,sourceUid:uid(t,0,'spelltrap',I.BLACKOUT),ownTargetUid:uid(t,0,'monster',I.MOYE),opponentTargetUids:[uid(t,1,'monster',I.ALEISTER),uid(t,1,'monster',I.BEWD)].sort()});
 });
 await test('Bounded search returns a real Blackout destruction history and every result replays from the unchanged origin',async()=>{
  const t=make(),before=JSON.stringify(t.initial),r=await E.search(t.initial,{goal:s=>s.zones[0].gy.some(x=>H.baseId(x)===I.BLACKOUT)&&s.zones[0].gy.some(x=>H.baseId(x)===I.MOYE)&&s.zones[1].gy.some(x=>H.baseId(x)===I.ALEISTER),maxDepth:8,maxStates:500,maxMs:12000,checkCurrentDeck:false});assert.equal(r.pass,true);assert(r.lines.length,JSON.stringify({status:r.status,expanded:r.expanded,stopReasons:r.stopReasons}));for(const line of r.lines){assert(line.actions.some(a=>a.type==='PRIORITY_ACTIVATE'&&a.effectId===EFFECT));assert.equal(E.replay(line,{deck:t.deck}).pass,true);witnesses.push({actionTypes:line.actions.map(a=>a.type),replayPass:true,origin:'BOUNDED_SEARCH'});}assert.equal(r.globalOptimalityProven,false);assert.equal(r.globalEnumerationComplete,false);assert.equal(JSON.stringify(t.initial),before);
 });

 fs.readFileSync=readOriginal;
 const report={schema:'ygo-blackout-normal-r34/v1',pass:tests.every(x=>x.pass),total:tests.length,tests,witnesses,scope:{effectId:EFFECT,priorityOnly:true,physicalTargetsAtActivation:true,printedCostNone:true,separatePerNamePlayerTurnBudget:true,initialPlacementsDeclared:true,qaProbesExcludedFromWitnesses:true,allReplacementChoicesExplicit:true,mirrorjadeEndEffectActivationImplemented:false,officialRulesCertified:false,competitiveCertified:false}};
 const flag=process.argv.indexOf('--output'),output=flag>=0?path.resolve(process.argv[flag+1]):path.join(ROOT,'tests/blackout-normal-r34-results.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 const runtimeFiles={},testSources={},endFiles={};for(const [relative,first]of [...loaded].sort(([a],[b])=>a.localeCompare(b))){endFiles[relative]=sha(readOriginal(path.join(ROOT,relative)));(relative.startsWith('tests/')?testSources:runtimeFiles)[relative]=first;}
 const unchanged=[...loaded].every(([relative,first])=>endFiles[relative]===first),binding={schema:'ygo-r34-node-source-binding/v1',pass:report.pass&&unchanged,reportPath:output,reportSha256:sha(readOriginal(output)),cases:report.total,freshReplayWitnesses:witnesses.length,runtimeFiles,testSources,runtimeHashesUnchangedAtRunBoundaries:unchanged,runtimeStableDuringRunIndependentlyProven:false,htmlBuildBinding:null,limitations:['Only actual loaded source/data inputs are bound; no HTML execution is claimed.','Run-boundary hashes do not independently prove continuous stability; QA mutations are excluded from replay witnesses.']};
 const bindingPath=output.replace(/\.json$/, '')+'-source-binding.json';fs.writeFileSync(bindingPath,JSON.stringify(binding,null,2)+'\n');console.log(JSON.stringify({pass:report.pass&&unchanged,total:tests.length,witnesses:witnesses.length,failed:tests.filter(x=>!x.pass),output,bindingPath},null,2));if(!report.pass||!unchanged)process.exitCode=1;
})().catch(error=>{fs.readFileSync=readOriginal;console.error(error);process.exitCode=1;});

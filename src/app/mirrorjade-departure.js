/* Mirrorjade's optional leave-field trigger. The archived simulator script is
 * secondary technical evidence; registered transitions, never text, run rules. */
(()=>{const install=()=>{ 'use strict';
const W=window,E=W.YGOComboEngine,H=E?.helpers,P=W.YGOPriorityChain,T=W.YGOTriggerOrder;
if(!E?.registerLifecycle||!P?.registerEffect||!T?.registerEventCollector)throw Error('MIRRORJADE_DEPARTURE_REQUIRES_SEGOC');
const CARD=44146295,KIND='MIRRORJADE_DEPARTURE',EFFECT='TRIGGER_MIRRORJADE_DEPARTURE';
const arr=x=>Array.isArray(x)?x:[],copy=x=>structuredClone(x),id=x=>H.baseId(x);
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),same=(a,b)=>stable(a)===stable(b);
const observes=s=>s?.context?.duelMode===true&&(s.context.priorityMode!==true||s.context.triggerOrderMode===true);
const priority=s=>observes(s)&&s.context.priorityMode===true;
const meaningful=x=>x!==undefined&&x!==null&&x!==false&&(!Array.isArray(x)||x.length>0);
const unsupported=['overlay','overlays','overlayUids','xyzMaterials','materials','materialUids','attachments','attachedUids','equips','equipUids','equippedCards','equippedTo','equipTargetUid','leaveFieldRedirect','cannotBeSentToGY','sendToGyRedirect','banishInsteadOfGy'];
function physical(x){const c=H.card(x),base=H.lookup(CARD);return id(x)===CARD&&c.technicalSourceMatched===true&&base?.technicalSourceMatched===true&&['typeBits','race','level','atk','def'].every(k=>Number(c[k])===Number(base[k]))&&String(c.attribute)===String(base.attribute)&&!x.token&&!unsupported.some(k=>meaningful(x[k]));}
function observation(s,t){return s.events.find(e=>e.type==='MIRRORJADE_DEPARTURE_OBSERVED'&&e.departureId===t.departureId&&e.sourceUid===t.sourceUid&&e.player===t.player);}
function eligible(s,t){const e=observation(s,t);return!!e&&P.sameStay(s,e.activationStay)&&H.locate(s,t.sourceUid)?.item.faceDown!==true;}
function cause(e,uid,oldPlayer){
 if(e.type==='DESTROYED_BY_EFFECT'&&e.uid===uid&&e.from==='monster'&&[0,1].includes(e.causedByPlayer))return e.causedByPlayer;
 if(e.type==='DESTROYED_BY_BATTLE'&&e.uid===uid&&e.from==='monster')return 1-oldPlayer;
 if(e.type==='MIRRORJADE_BANISH'&&e.banishUid===uid&&e.banished===true)return e.player;
 if(e.type==='SENT_TO_GY_AS_FUSION_MATERIAL'&&e.uid===uid&&e.from==='monster'&&e.effect==='ALBAZ_FUSION')return 0;
 return null;
}
function collect(before,after){
 if(!observes(after)||after.duelEnded)return[];const out=[],fresh=after.events.slice(before.events.length);
 for(let p=0;p<2;p++)for(const old of arr(before.zones[p]?.monster)){
  if(!physical(old)||old.ownerPlayer!==p||old.summonType!=='FUSION')continue;
  const live=H.locate(after,old.uid);if(!live||!['gy','banished'].includes(live.zone)||live.player!==p||live.item.faceDown===true||!physical(live.item))continue;
  const event=fresh.find(e=>cause(e,old.uid,p)===1-p);if(!event||(live.item.zoneStay??0)!==(old.zoneStay??0)+1||event.destination&&event.destination!==live.zone)continue;
  // The previously accepted atomic banish packet already resolved this
  // optional effect. It retains its legacy scheduling contract exactly once.
  if(fresh.some(e=>e.type==='MIRRORJADE_LEAVING_TRIGGER_ACTIVATED'&&e.uid===old.uid))continue;
  const activationStay=P.sourceStay(after,old.uid),departureId=after.turn+':MIRRORJADE:'+old.uid+':'+activationStay.zoneStay;
  if(after.events.some(e=>e.type==='MIRRORJADE_DEPARTURE_OBSERVED'&&e.departureId===departureId))continue;
  const observed={type:'MIRRORJADE_DEPARTURE_OBSERVED',departureId,sourceUid:old.uid,player:p,turn:after.turn,from:'monster',previousController:p,ownerPlayer:old.ownerPlayer,summonType:old.summonType,declaredProperSummon:old.properlySummoned===true,causedByPlayer:1-p,departureEventIndex:before.events.length+fresh.indexOf(event),departureEventType:event.type,activationStay};
  after.events.push(observed);out.push({kind:KIND,sourceUid:old.uid,player:p,departureId,mandatory:false});
 }return out;
}
function schedule(s,player,sourceUid,departureId,linkId=null){
 if(arr(s.delayedEffects).some(e=>e.departureId===departureId))throw Error('MIRRORJADE_DEPARTURE_ALREADY_SCHEDULED');
 const effect={kind:'MIRRORJADE_END_PHASE_DESTROY',player,sourceUid,scheduledTurn:s.turn,departureId,linkId};s.delayedEffects=arr(s.delayedEffects);s.delayedEffects.push(effect);
 return{events:[{type:'MIRRORJADE_DEPARTURE_DELAYED_SCHEDULED',...copy(effect),targetsAt:'END_PHASE_RESOLUTION',startsChainAtEndPhase:false}],paid:[]};
}
T.registerTriggerProfile({kind:KIND,effectId:EFFECT,cardId:CARD,mandatory:false,activationZones:['gy','banished'],discardIfIneligible:true,provenance:eligible,enumerate:(s,t)=>eligible(s,t)?[{}]:[]});
T.registerEventCollector('mirrorjade-physical-departure-v1',(before,after)=>priority(after)?collect(before,after):[]);
P.registerEffect({id:EFFECT,cardId:CARD,kind:'MONSTER_EFFECT',spellSpeed:1,activationZones:['gy','banished'],triggerOnly:true,sourceDepartureSafe:true,damageStepCategories:['TRIGGER'],enumerate:()=>[],prepare(s,a){
 const entry=s.duel?.triggerOrder?.entries.find(t=>t.triggerId===a.triggerId&&t.kind===KIND);if(!entry||!eligible(s,entry))throw Error('MIRRORJADE_WITNESSED_DEPARTURE_REQUIRED');
 return{packet:{departureId:entry.departureId},paid:[],events:[{type:'MIRRORJADE_DEPARTURE_ACTIVATED',sourceUid:a.sourceUid,player:a.player,departureId:entry.departureId,activationZone:H.locate(s,a.sourceUid).zone,printedUseLimit:null}]};
 },resolve:(s,l)=>schedule(s,l.player,l.sourceUid,l.prepared.departureId,l.linkId)});
E.registerHandler({type:KIND,scope:'DUEL',monsterEffect:true,activationZones:['gy','banished'],gyActivationNegatable:true,activationPacket:'SINGLE',activationRestriction:'NONE',spellSpeed:1,nonTargeting:true,enumerate(s){return observes(s)&&!priority(s)&&s.pendingTriggers.length===1?s.pendingTriggers.filter(t=>t.kind===KIND&&eligible(s,t)).map(t=>({type:KIND,sourceUid:t.sourceUid,player:t.player,departureId:t.departureId})):[];},apply(s,a){
 const t=s.pendingTriggers.find(t=>t.kind===KIND&&t.sourceUid===a.sourceUid&&t.player===a.player&&t.departureId===a.departureId);if(!t||!eligible(s,t))throw Error('MIRRORJADE_WITNESSED_DEPARTURE_REQUIRED');H.popTrigger(s,KIND,a.sourceUid);
 const activationEvents=[{type:'MIRRORJADE_DEPARTURE_ACTIVATED',sourceUid:a.sourceUid,player:a.player,departureId:a.departureId,activationZone:H.locate(s,a.sourceUid).zone,printedUseLimit:null}];
 if(a.activationNegated||a.effectNegated)return{activationEvents,events:[{type:'MIRRORJADE_DEPARTURE_NEGATED',sourceUid:a.sourceUid,player:a.player,departureId:a.departureId}],paid:[]};return{activationEvents,...schedule(s,a.player,a.sourceUid,a.departureId)};
}});
function validate(s){
 for(const e of s.events.filter(e=>e.type==='MIRRORJADE_DEPARTURE_OBSERVED')){const dep=s.events[e.departureEventIndex];if(!observes(s)||e.from!=='monster'||e.previousController!==e.player||e.ownerPlayer!==e.player||e.summonType!=='FUSION'||e.causedByPlayer!==1-e.player||cause(dep||{},e.sourceUid,e.previousController)!==e.causedByPlayer||dep.type!==e.departureEventType||e.activationStay?.uid!==e.sourceUid||e.activationStay?.player!==e.player||!['gy','banished'].includes(e.activationStay?.zone)||e.departureId!==e.turn+':MIRRORJADE:'+e.sourceUid+':'+e.activationStay.zoneStay)throw Error('MIRRORJADE_DEPARTURE_PROVENANCE_INVALID');}
 for(const t of [...arr(s.pendingTriggers),...arr(s.duel?.priorityChain?.deferredTriggers),...arr(s.duel?.triggerOrder?.entries)].filter(t=>t.kind===KIND)){if(!observation(s,t))throw Error('MIRRORJADE_TRIGGER_PROVENANCE_INVALID');}
 const legacyUse=new Map();for(const effect of arr(s.delayedEffects).filter(e=>e.kind==='MIRRORJADE_END_PHASE_DESTROY'&&e.departureId===undefined)){const matches=s.events.filter(e=>e.type==='MIRRORJADE_LEAVING_TRIGGER_ACTIVATED'&&e.uid===effect.sourceUid&&e.player===effect.player&&e.scheduledTurn===effect.scheduledTurn),key=effect.sourceUid+':'+effect.player+':'+effect.scheduledTurn,n=(legacyUse.get(key)||0)+1;legacyUse.set(key,n);if(n>matches.length)throw Error('MIRRORJADE_LEGACY_DELAYED_PROVENANCE_INVALID');}
 const seen=new Set();for(const effect of arr(s.delayedEffects).filter(e=>e.kind==='MIRRORJADE_END_PHASE_DESTROY'&&e.departureId!==undefined)){
  const o=observation(s,{...effect,sourceUid:effect.sourceUid}),event=s.events.find(e=>e.type==='MIRRORJADE_DEPARTURE_DELAYED_SCHEDULED'&&e.departureId===effect.departureId),activation=s.events.find(e=>e.type==='MIRRORJADE_DEPARTURE_ACTIVATED'&&e.departureId===effect.departureId);
  if(!o||!event||!activation||seen.has(effect.departureId)||event.player!==effect.player||event.sourceUid!==effect.sourceUid||event.scheduledTurn!==effect.scheduledTurn||event.linkId!==effect.linkId||effect.scheduledTurn!==o.turn||effect.resolved!==undefined&&typeof effect.resolved!=='boolean')throw Error('MIRRORJADE_DELAYED_PROVENANCE_INVALID');
  if(effect.linkId&&!s.events.some(e=>e.type==='PRIORITY_LINK_RESOLVED'&&e.linkId===effect.linkId&&e.effectId===EFFECT&&e.activationNegated===false&&e.effectNegated===false))throw Error('MIRRORJADE_DELAYED_UNRESOLVED_LINK');
  if((effect.resolved===true)!==s.events.some(e=>['RESOLVE_DELAYED_END_EFFECT','MIRRORJADE_DELAYED_EXPIRED'].includes(e.type)&&e.departureId===effect.departureId)||effect.expired===true&&!s.events.some(e=>e.type==='MIRRORJADE_DELAYED_EXPIRED'&&e.departureId===effect.departureId))throw Error('MIRRORJADE_DELAYED_RESOLUTION_FORGED');seen.add(effect.departureId);
 }
}
E.registerLifecycle({id:'mirrorjade-physical-departure-v1',validate,validateTransition(before,after){if(observes(after)&&!priority(after))after.pendingTriggers.push(...collect(before,after));},witnesses(s){return{mirrorjadeDeparture:{observed:s.events.filter(e=>e.type==='MIRRORJADE_DEPARTURE_OBSERVED').map(copy),scheduled:arr(s.delayedEffects).filter(e=>e.departureId).map(copy),printedDepartureUseLimit:null,certified:false}};}});
P.registerProcedure('DUEL_RESOLVE_MIRRORJADE_END_DESTRUCTION');
const capabilities=()=>({version:'mirrorjade-departure-v1',cardId:CARD,triggerKind:KIND,effectId:EFFECT,optional:true,bothPlayers:true,activationZones:['gy','banished'],requiresOwnerControlBeforeDeparture:true,requiresFusionSummoned:true,printedDepartureUseLimit:null,deduplication:'PHYSICAL_DEPARTURE_EVENT_AND_ZONE_STAY',priorityTiming:'SEGOC_AFTER_CURRENT_CHAIN_COMPLETES',atomicAction:KIND,legacyAtomicBanishSchedulingPreserved:true,registeredDepartureEvents:['DESTROYED_BY_EFFECT','DESTROYED_BY_BATTLE','MIRRORJADE_BANISH','SENT_TO_GY_AS_FUSION_MATERIAL:ALBAZ_FUSION'],endPhase:'CURRENT_TURN_NON_ACTIVATING_DELAYED_DESTRUCTION_OF_CURRENT_OPPOSING_MONSTERS',certified:false,limitations:['Only registered physical destruction, Mirrorjade banish and Albaz Fusion material departures into public GY or face-up banishment are observed. Hidden returns, face-down banishment, attachments and unreviewed redirects are outside scope.','Opening declarations do not establish FusionSummoned: the engine labels them DECLARED_STARTING_FIELD. Registered Fusion Summons establish it; Reborn is SPECIAL and does not qualify merely because properlySummoned persists.','Legacy atomic Mirrorjade banish retains its prior automatic accepted optional effect; other registered departures offer explicit activation or decline. Atomic compound optional opportunities require explicit declines until a single packet remains.','No general TCG completeness or official ruling certification is claimed.']});
W.YGOMirrorjadeDeparture=Object.freeze({cardId:CARD,kind:KIND,effectId:EFFECT,observes,capabilities});
};if(window.YGOComboEngine?.helpers?.lookup(44146295))install();else Promise.resolve(window.YGODataCatalog?.ready).then(install).catch(error=>console.error('MIRRORJADE_DEPARTURE_STARTUP',error));})();

/* Droll's optional, explicit-priority hand Quick Effect. Only physical Main
 * Deck additions during registered priority-chain resolution are observed.
 * Stored technical reference (not official TCG ruling certification):
 * evidence/revision23/references/r23-priority-references/reviewed-script/official/c94145021.lua.
 * The independent atomic DROLL_LOCK packet remains unchanged. */
(()=>{const install=()=>{'use strict';
const W=window,E=W.YGOComboEngine,H=E?.helpers,P=W.YGOPriorityChain,D=W.YGODuelPhases;
if(!H?.move||!P?.registerEffect||!D?.fieldCoverage)throw Error('DROLL_PRIORITY_REQUIRES_REGISTERED_PRIORITY');
const CARD=94145021,EFFECT='DROLL_LOCK',OBSERVED='DROLL_PRIORITY_DECK_TO_HAND_OBSERVED';
const arr=x=>Array.isArray(x)?x:[],copy=x=>structuredClone(x),id=x=>H.baseId(x),C=x=>H.card(x);
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const enabled=s=>s?.context?.duelMode===true&&s.context.priorityMode===true;
const inDamage=s=>!!s.duel?.damageStep&&s.duel.damageStep.stage!=='ATTACK_DECLARATION';
const scope=s=>enabled(s)&&!s.duelEnded&&s.phase!=='DRAW'&&!inDamage(s)&&!s.duel?.battlePacket;
const handLocked=s=>arr(s.locks).some(l=>l.kind==='NO_DECK_TO_HAND'&&Number(l.untilTurn)>=s.turn);
function fieldCovered(s){const view=copy(s);for(const z of view.zones)for(const x of arr(z.spelltrap))if(x.priorityActivationPending)x.faceUp=false;return D.fieldCoverage(view).pass;}
const forbidden=['leaveFieldRedirect','overlay','overlays','overlayUids','xyzMaterials','materials','materialUids','attachments','attachedUids','equips','equipUids','equippedCards','equippedTo','equipTargetUid','cannotBeSentToGY','cannotBeSentToGy','cannotBeSentToGraveyard','cannotSendToGy','sendToGyPrevented','sendToGyRedirect','banishInsteadOfGy'];
const present=v=>v!==undefined&&v!==null&&v!==false&&(!Array.isArray(v)||v.length>0);
function costEligible(s,p,x){return!!x&&id(x)===CARD&&!x.token&&x.ownerPlayer===p&&C(x).technicalSourceMatched===true&&(Number(C(x).typeBits)&0x21)===0x21&&!forbidden.some(key=>present(x[key]))&&(typeof W.YGODataCatalog?.profileCompatible!=='function'||W.YGODataCatalog.profileCompatible(CARD)===true)&&fieldCovered(s);}
function eventMaps(s){const opened=new Map(),added=new Map(),resolved=new Map();for(const e of arr(s.events)){if(e.type==='PRIORITY_WINDOW_OPENED')opened.set(e.chainId,e);if(e.type==='PRIORITY_LINK_ADDED')added.set(e.linkId,e);if(e.type==='PRIORITY_LINK_RESOLVED')resolved.set(e.linkId,e);}return{opened,added,resolved};}
function observationValid(e,m){const opened=m.opened.get(e.sourceChainId),added=m.added.get(e.sourceLinkId),resolved=m.resolved.get(e.sourceLinkId);return typeof e.observationId==='string'&&typeof e.uid==='string'&&[0,1].includes(e.player)&&Number.isInteger(e.turn)&&e.turn>0&&e.phase!=='DRAW'&&e.from==='deck'&&e.to==='hand'&&!!opened&&opened.turn===e.turn&&opened.phase===e.phase&&!!added&&added.chainId===e.sourceChainId&&!!resolved&&resolved.chainId===e.sourceChainId&&resolved.activationNegated===false&&resolved.effectNegated===false;}
// Reconstruct the opportunity from physical observations and the real chain
// ledger. A new search in the following chain becomes a fresh opportunity;
// expiry of the previous opportunity never discards those pending additions.
function derive(s){
 if(!enabled(s))return null;const m=eventMaps(s),pending=new Map();let active=null;
 for(const e of arr(s.events)){
  if(e.type===OBSERVED&&observationValid(e,m)){const rows=pending.get(e.sourceChainId)||[];rows.push(e);pending.set(e.sourceChainId,rows);}
  else if(e.type==='PRIORITY_CHAIN_COMPLETED'){
   if(active?.followingChainId===e.chainId)active=null;
   const rows=pending.get(e.chainId)||[];pending.delete(e.chainId);
   if(rows.length){const first=rows[0];active={id:'DROLL_POST_CHAIN:'+e.chainId,sourceChainId:e.chainId,turn:first.turn,phase:first.phase,recipientPlayers:[...new Set(rows.map(x=>x.player))].sort(),originObservationIds:rows.map(x=>x.observationId),followingChainId:null};}
  }else if(e.type==='PRIORITY_WINDOW_OPENED'&&active&&active.followingChainId===null&&e.turn===active.turn&&e.phase===active.phase)active.followingChainId=e.chainId;
  else if(['PRIORITY_CHAIN_SEALED','PRIORITY_EMPTY_WINDOW_CLOSED','PRIORITY_CHAIN_ABORTED_DUEL_ENDED'].includes(e.type)&&active?.followingChainId===e.chainId)active=null;
 }
 return active&&active.turn===s.turn&&active.phase===s.phase&&scope(s)?active:null;
}
function eligibleWindow(s,p){const window=derive(s);return scope(s)&&!handLocked(s)&&window?.recipientPlayers.includes(1-p)?window:null;}
function status(s){const window=derive(s);return{enabled:enabled(s),open:!!window,windowId:window?.id||null,window:copy(window),eligiblePlayers:window&&!handLocked(s)?window.recipientPlayers.map(p=>1-p).sort():[],observesOnlyRegisteredPriorityResolution:true};}
E.registerLifecycle({id:'droll-real-priority-window-v1',initialize(s){if(enabled(s)){if(!s.duel)s.duel={};s.duel.drollPriorityWindow=null;}},afterMove(s,r){
 if(!scope(s)||r.from!=='deck'||r.to!=='hand'||s.provenance?.setup&&!s.context.initialBoard)return;
 const ch=s.duel?.priorityChain,l=ch?.stage==='RESOLVE'?ch.links[ch.resolveCursor]:null,hit=H.locate(s,r.uid);
 if(!l||l.resolved||hit?.zone!=='hand'||![0,1].includes(hit.player))return;
 const observationId='DROLL_ADD:'+s.turn+':'+s.events.length+':'+r.uid;
 s.events.push({type:OBSERVED,observationId,uid:r.uid,player:hit.player,from:'deck',fromPlayer:r.fromPlayer,to:'hand',turn:s.turn,phase:s.phase,sourceChainId:ch.id,sourceLinkId:l.linkId,startsChain:false});
},validateTransition(before,after){
 if(!enabled(after))return;const old=before.duel?.drollPriorityWindow||null,next=derive(after);after.duel.drollPriorityWindow=copy(next);
 if(old?.id!==next?.id){if(old)after.events.push({type:'DROLL_PRIORITY_WINDOW_CLOSED',windowId:old.id,turn:after.turn,phase:after.phase});if(next)after.events.push({type:'DROLL_PRIORITY_WINDOW_OPENED',windowId:next.id,sourceChainId:next.sourceChainId,recipientPlayers:[...next.recipientPlayers],originObservationIds:[...next.originObservationIds],followingChainId:next.followingChainId,turn:next.turn,phase:next.phase});}
},validate(s){
 if(!enabled(s)){if(s.duel?.drollPriorityWindow)throw Error('DROLL_PRIORITY_WINDOW_REQUIRES_PRIORITY');return;}
 const m=eventMaps(s),ids=new Set();for(const e of arr(s.events).filter(x=>x.type===OBSERVED)){if(ids.has(e.observationId)||!observationValid(e,m))throw Error('DROLL_PRIORITY_OBSERVATION_INVALID');ids.add(e.observationId);}
 if(stable(s.duel?.drollPriorityWindow||null)!==stable(derive(s)))throw Error('DROLL_PRIORITY_WINDOW_PROVENANCE_INVALID');
}});
P.registerEffect({id:EFFECT,label:'Droll: impedir añadir del Deck a la mano',cardId:CARD,kind:'MONSTER_EFFECT',spellSpeed:2,activationZones:['hand'],damageStepCategories:[],ashCategories:[],enumerate(s,{priorityPlayer:p}){
 const window=eligibleWindow(s,p);if(!window)return[];return arr(s.zones[p]?.hand).filter(x=>costEligible(s,p,x)).map(x=>({player:p,sourceUid:x.uid,windowId:window.id,afterPlayer:1-p}));
},prepare(s,a){
 const window=eligibleWindow(s,a.player),hit=H.locate(s,a.sourceUid);if(!window||a.windowId!==window.id||a.afterPlayer!==1-a.player||hit?.player!==a.player||hit.zone!=='hand'||!costEligible(s,a.player,hit.item))throw Error('DROLL_PRIORITY_PHYSICAL_COST_OR_WINDOW_REQUIRED');
 H.move(s,a.sourceUid,'gy');const paid=H.locate(s,a.sourceUid);if(paid?.player!==a.player||paid.zone!=='gy')throw Error('DROLL_PRIORITY_SEND_GY_COST_NOT_PAID');
 return{packet:{windowId:window.id,sourceChainId:window.sourceChainId,afterPlayer:a.afterPlayer,originObservationIds:[...window.originObservationIds]},paid:[{kind:'SEND_GY',uid:a.sourceUid,player:a.player,from:'hand',to:'gy'}],events:[{type:'DROLL_PRIORITY_ACTIVATED',uid:a.sourceUid,sourceUid:a.sourceUid,player:a.player,windowId:window.id,sourceChainId:window.sourceChainId,afterPlayer:a.afterPlayer,activationZone:'hand',costZone:'gy',perTurnUseLimit:null,targeting:false}]};
},resolve(s,l){
 s.locks.push({kind:'NO_DECK_TO_HAND',wholeTurn:true,untilTurn:s.turn,appliesToPlayers:[0,1],sourceUid:l.sourceUid,description:'Ningún jugador puede añadir cartas del Main Deck a la mano durante el resto del turno.'});
 return{events:[{type:'DROLL_LOCK_APPLIED',player:l.player,uid:l.sourceUid,sourceUid:l.sourceUid,affectedPlayers:[0,1],untilTurn:s.turn,mode:'EXPLICIT_PRIORITY'}]};
}});
function capabilities(){return{version:'droll-explicit-priority-v1',cardId:CARD,effectId:EFFECT,kind:'MONSTER_EFFECT',spellSpeed:2,activationZone:'hand',cost:{kind:'SEND_GY',from:'hand',to:'gy',paidAt:'ACTIVATION'},perTurnUseLimit:null,observation:'PHYSICAL_MAIN_DECK_TO_HAND_DURING_REGISTERED_PRIORITY_CHAIN_RESOLUTION',addedCardMustRemainInHand:false,drawPhaseExcluded:true,damageStepExcluded:true,availability:'AFTER_SOURCE_CHAIN_COMPLETES_WITH_SEGOC_ORDER_RESPECTED',opportunityExpires:'FOLLOWING_CHAIN_SEALED_OR_EMPTY_DOUBLE_PASS',onePassOrOtherActivationDoesNotExpire:true,lockPlayers:[0,1],lockUntil:'END_OF_CURRENT_TURN',negatedActivationPreservesCost:true,atomicPacketUnchanged:true,nonChainAdditionsImplemented:false,generalCardRulesComplete:false,officialTcgRulingCertified:false,certified:false};}
W.YGODrollPriority=Object.freeze({status,capabilities});
};if(window.YGOComboEngine?.helpers?.lookup(94145021))install();else Promise.resolve(window.YGODataCatalog?.ready).then(install).catch(error=>console.error('DROLL_PRIORITY_STARTUP',error));})();

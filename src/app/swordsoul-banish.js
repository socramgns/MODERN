/* Reviewed partial Swordsoul Blackout profile: its face-up banishment trigger
 * only. The normal Trap Card activation/destruction effect is not implemented.
 * Technical references (not official TCG ruling certification):
 * evidence/revision32/references/reference-review.json. */
(()=>{const install=()=>{'use strict';
const W=window,E=W.YGOComboEngine,H=E?.helpers,P=W.YGOPriorityChain,T=W.YGOTriggerOrder,D=W.YGODuelPhases;
if(!H?.registerSummonProcedure||!P?.registerEffect||!T?.registerEventCollector)throw Error('BLACKOUT_REQUIRES_PRIORITY_AND_TRIGGER_ORDER');
const CARD=14821890,TOKEN=20001444,TRIGGER='BLACKOUT_TOKEN',EFFECT='TRIGGER_BLACKOUT_TOKEN';
const arr=x=>Array.isArray(x)?x:[],C=x=>H.card(x),id=x=>H.baseId(x),copy=x=>structuredClone(x);
const key=p=>p===0?TRIGGER:TRIGGER+':'+p,rows=(s,p,z)=>arr(s.zones[p]?.[z]);
const priority=s=>s.context?.duelMode===true&&s.context.priorityMode===true&&s.context.triggerOrderMode===true;
// Damage Step composition is deliberately deferred by this provider. The
// technical reference does NOT establish a printed prohibition for Blackout.
const boundary=s=>!s.duelEnded&&(!s.duel?.damageStep||s.duel.damageStep.stage==='ATTACK_DECLARATION')&&!s.duel?.battlePacket;
const observing=s=>boundary(s)&&(!s.context?.priorityMode||priority(s));
const forbiddenKeys=['leaveFieldRedirect','overlay','overlays','overlayUids','xyzMaterials','materials','materialUids','attachments','attachedUids','equips','equipUids','equippedCards','equippedTo','equipTargetUid'];
const present=v=>v!==undefined&&v!==null&&v!==false&&(!Array.isArray(v)||v.length>0);
function departureSafe(x){return!!x&&!x.token&&id(x)===CARD&&C(x).technicalSourceMatched===true&&Number(C(x).typeBits)===4&&!x.cannotBeBanished&&!x.banishImmune&&!forbiddenKeys.some(k=>present(x[k]));}
function fieldCovered(s){if(s.context?.duelMode!==true)return true;const view=copy(s);for(const z of view.zones)for(const x of arr(z.spelltrap))if(x.priorityActivationPending)x.faceUp=false;return D.fieldCoverage(view).pass;}
function tokenProfile(){const x=H.lookup(TOKEN);return x?.technicalSourceMatched===true&&x.statsKnown===true&&Number(x.level)===4&&Number(x.race)===0x800000&&Number(x.atk)===0&&Number(x.def)===0&&(!(typeof W.YGODataCatalog?.profileCompatible==='function')||W.YGODataCatalog.profileCompatible(TOKEN)===true)?x:null;}
// A currently unknown Token profile is a coverage boundary, unlike a full
// field where this optional effect is simply ineligible. Every newly admitted
// Blackout banishment must retain the same reviewed consequence contract.
function banishSupported(s,x){return observing(s)&&departureSafe(x)&&!!tokenProfile();}
function destinations(s,p){const token=tokenProfile();if(!boundary(s)||!token||!fieldCovered(s)||!H.spiritSpecialAllowed(s,p,token)||!H.wolfNameAllowed(s,p,token))return[];const occupied=new Set(rows(s,p,'monster').map(x=>x.zoneIndex));return[0,1,2,3,4].filter(n=>!occupied.has(n)&&W.YGOExpandedArchetypes?.wolfSummonDestinationSupported?.(s,p,n)!==false);}
function observation(s,t){return s.events.find(e=>e.type==='BLACKOUT_BANISH_OBSERVED'&&e.observationId===t.observationId&&e.sourceUid===t.sourceUid&&e.player===t.player&&e.turn===s.turn&&e.zoneStay===t.zoneStay&&e.faceDown!==true);}
function triggerSource(s,t){const hit=H.locate(s,t.sourceUid);return hit?.zone==='banished'&&hit.player===t.player&&hit.item.ownerPlayer===t.player&&id(hit.item)===CARD&&hit.item.faceDown!==true&&(hit.item.zoneStay??0)===t.zoneStay&&observation(s,t)?hit:null;}
function eligible(s,t){return observing(s)&&!!triggerSource(s,t)&&!H.isUsed(s,key(t.player))&&destinations(s,t.player).length>0;}
function collect(before,after){if(!observing(after))return[];const out=[];for(const e of after.events.slice(before.events.length)){if(e.type!=='BLACKOUT_BANISH_OBSERVED')continue;const t={kind:TRIGGER,sourceUid:e.sourceUid,player:e.player,observationId:e.observationId,zoneStay:e.zoneStay,mandatory:false};if(triggerSource(after,t)&&!H.isUsed(after,key(t.player))&&!out.some(x=>x.sourceUid===t.sourceUid&&x.zoneStay===t.zoneStay))out.push(t);}return out;}
function summon(s,p,sourceUid,destination,position){if(!destinations(s,p).includes(destination)||!['ATTACK','DEFENSE'].includes(position))return{events:[{type:'BLACKOUT_TOKEN_SUMMON_NOT_POSSIBLE',sourceUid,player:p}]};const token=H.addToken(s,p,tokenProfile(),{sourceUid});token.zoneIndex=destination;token.position=position;token.summonType='EFFECT_SPECIAL';s.locks.push({kind:'SYNCHRO_ONLY',sourceUid:token.uid,appliesToPlayer:p,description:'El jugador que Invocó esta Ficha sólo puede Invocar monstruos de Sincronía desde el Extra mientras esa Ficha siga en una Zona de Monstruos.'});return{events:[{type:'TOKEN_SUMMON',uid:token.uid,sourceUid,player:p,effect:TRIGGER,zoneIndex:destination,position,tokenCardId:TOKEN},{type:'RESTRICTION_APPLIED',kind:'SYNCHRO_ONLY',sourceUid:token.uid,player:p,until:'TOKEN_LEAVES_MONSTER_ZONE'}]};}

E.registerLifecycle({id:'blackout-witnessed-banish-v1',validateChoice(s,a){
 const uids=[];if(a.type==='CHIXIAO_NEGATE'||a.type==='PRIORITY_ACTIVATE'&&a.effectId==='CHIXIAO_NEGATE')uids.push(a.costUid);if(a.type==='DD_CROW_BANISH'||a.type==='PRIORITY_ACTIVATE'&&a.effectId==='DD_CROW_BANISH')uids.push(a.targetUid);if(a.response?.type==='CHIXIAO')uids.push(a.response.costUid);
 for(const uid of uids){const x=H.locate(s,uid)?.item;if(id(x)===CARD&&!banishSupported(s,x))throw Error('BLACKOUT_BANISH_TRIGGER_SCOPE_UNSUPPORTED');}
},beforeMove(s,r){const hit=H.locate(s,r.uid);if(r.toZone==='banished'&&r.fromZone!=='banished'&&id(hit?.item)===CARD){if(!departureSafe(hit.item))throw Error('BLACKOUT_UNREVIEWED_BANISH_DEPARTURE');if(!banishSupported(s,hit.item)&&!(s.provenance?.setup&&!s.context.initialBoard))throw Error('BLACKOUT_BANISH_TRIGGER_SCOPE_UNSUPPORTED');}},afterMove(s,r){
 if(r.to!=='banished'||r.from==='banished'||r.cardId!==CARD||!observing(s)||s.provenance?.setup&&!s.context.initialBoard)return;
 const hit=H.locate(s,r.uid);if(hit?.zone!=='banished')return;const zoneStay=hit.item.zoneStay??0,observationId='BLACKOUT:'+s.turn+':'+s.events.length+':'+r.uid+':'+zoneStay;
 s.events.push({type:'BLACKOUT_BANISH_OBSERVED',observationId,sourceUid:r.uid,player:hit.player,ownerPlayer:hit.item.ownerPlayer,from:r.from,fromPlayer:r.fromPlayer,to:'banished',zoneStay,turn:s.turn,faceDown:hit.item.faceDown===true,startsChain:false});
},validateTransition(before,after){if(priority(after)||after.context?.priorityMode)return;for(const t of collect(before,after))if(!after.pendingTriggers.some(x=>x.kind===TRIGGER&&x.sourceUid===t.sourceUid&&x.zoneStay===t.zoneStay))after.pendingTriggers.push(t);}});

E.registerHandler({type:TRIGGER,window:{phases:['DRAW','STANDBY','MAIN 1','BATTLE','MAIN 2','END'],actor:'ANY'},nonTargeting:true,activationZones:['banished'],activationPacket:'SINGLE',activationRestriction:'USE',enumerate(s){if(s.context?.priorityMode)return[];return arr(s.pendingTriggers).filter(t=>t.kind===TRIGGER&&eligible(s,t)).flatMap(t=>destinations(s,t.player).flatMap(destination=>['ATTACK','DEFENSE'].map(position=>({type:TRIGGER,player:t.player,sourceUid:t.sourceUid,observationId:t.observationId,destination,position}))));},apply(s,a){
 H.popTrigger(s,TRIGGER,a.sourceUid);H.markUsed(s,key(a.player));s.pendingTriggers=s.pendingTriggers.filter(t=>t.kind!==TRIGGER||t.player!==a.player);
 if(a.effectNegated||a.activationNegated||a.ashNegated)return{events:[{type:'BLACKOUT_TOKEN_EFFECT_NEGATED',sourceUid:a.sourceUid,player:a.player,activationNegated:!!a.activationNegated,nameUseConsumed:true}]};return summon(s,a.player,a.sourceUid,a.destination,a.position);
}});
H.registerSummonProcedure(TRIGGER,{kind:'SPECIAL',arrivals:(s,a)=>[{uid:null,player:a.player,card:tokenProfile(),zoneIndex:a.destination,origin:'TOKEN',departingUids:[],isSet:false}]});

T.registerTriggerProfile({kind:TRIGGER,effectId:EFFECT,cardId:CARD,mandatory:false,activationZones:['banished'],provenance:(s,t)=>!!observation(s,t),enumerate:(s,t)=>eligible(s,t)?[{}]:[]});
T.registerEventCollector('blackout-physical-banish-v1',(before,after)=>priority(after)?collect(before,after):[]);
P.registerEffect({id:EFFECT,cardId:CARD,kind:'TRAP_EFFECT',spellSpeed:1,activationZones:['banished'],triggerOnly:true,damageStepCategories:[],enumerate:()=>[],prepare(s,a){H.markUsed(s,key(a.player));return{packet:{},paid:[],events:[{type:'BLACKOUT_TOKEN_EFFECT_ACTIVATED',sourceUid:a.sourceUid,player:a.player,targeting:false,nameUseConsumed:true,choicesAt:'RESOLUTION'}]};},enumerateResolution(s,l){const out=destinations(s,l.player).flatMap(destination=>['ATTACK','DEFENSE'].map(position=>({destination,position})));return out.length?out:[{}];},resolve(s,l,ctx){return summon(s,l.player,l.sourceUid,ctx.resolutionChoice?.destination,ctx.resolutionChoice?.position);}});
P.registerDepartureProfile(CARD,{returnToOwner:true,banish:true,cost:true,note:'Blackout physical departures are reviewed; a real face-up banishment is collected as its optional, separate per-name/player Token trigger. Normal Trap destruction activation remains unsupported.'});

function capabilities(){return{version:'swordsoul-blackout-banish-v1',cardId:CARD,atomicAction:TRIGGER,triggerKind:TRIGGER,effectId:EFFECT,priorityKind:'TRAP_EFFECT',spellSpeed:1,tokenCardId:TOKEN,banishVisibility:'FACE_UP_ONLY',physicalBanishObservationRequired:true,sameBanishedStayRequiredAtActivation:true,sourceStayRequiredAtResolution:false,useLimit:{key:TRIGGER,per:'CARD_NAME_PLAYER_TURN',separateFromNormalTrapEffect:true,consumedAt:'ACTIVATION'},tokenDestinations:[0,1,2,3,4],tokenPositions:['ATTACK','DEFENSE'],bothPlayers:true,extraDeckRestriction:'SYNCHRO_ONLY_WHILE_PHYSICAL_TOKEN_IN_MONSTER_ZONE_FOR_ITS_SUMMONING_PLAYER',damageStepImplemented:false,damageStepExclusionIsModelScope:true,normalTrapDestructionImplemented:false,certified:false,limitations:['Only the banished optional Token trigger is implemented; the normal Trap Card activation/destruction effect is not.','Damage Step and battle-packet composition is deferred as implementation scope, not claimed as a printed prohibition.','Physical departures with attachments, redirects or unreviewed banishment restrictions are excluded.','No automatic execution of card text, general-game completeness or official TCG ruling certification.']};}
W.YGOSwordsoulBanish=Object.freeze({cardId:CARD,tokenCardId:TOKEN,departureSafe,canObserveBanish:banishSupported,capabilities});
};if(window.YGOComboEngine?.helpers?.lookup(14821890))install();else Promise.resolve(window.YGODataCatalog?.ready).then(install).catch(error=>console.error('BLACKOUT_PROFILE_STARTUP',error));})();

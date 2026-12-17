/* Replayable, declared-scope TCG archetype engine.
 * A state is physical cards in zones[2] (deck/hand/monster/spelltrap/gy/
 * banished/extra); every physical card keeps its UID and owner. Generated
 * Tokens are recorded separately and cease to exist on leaving the field.
 * User-supplied opening and remaining deck order are validated permutations.
 * Search/draw are not treated as interchangeable, and shuffling invalidates
 * known draw order. Registered handlers are source code, never card-text eval.
 */
(()=>{'use strict';
const W=window,VERSION='tcg-causal-archetypes-v2',ZONES=['deck','hand','monster','spelltrap','gy','banished','extra','overlay'];
const IDS={ALEISTER:86120751,ARTEMIS:34755994,INVOCATION:74063034,MECHABA:75286621,ASH:14558127,MOYE:20001443,TOKEN:20001444,CHIXIAO:69248256,LONGYUAN:93490856,CHENGYING:96633955};
const FIELD_SPELL_PACKETS=new Map([['ACTIVATE_MAUSOLEUM_OF_WHITE',24382602],['SALAMANGREAT_ACTIVATE_SANCTUARY',1295111]]),FIELD_SPELL_IDS=new Set(FIELD_SPELL_PACKETS.values());
const NORMAL_TRAP_PACKETS=new Map([['ACTIVATE_INFINITE_IMPERMANENCE',10045474],['ACTIVATE_COMPULSORY_EVACUATION_DEVICE',94192409]]),NORMAL_TRAP_IDS=new Set(NORMAL_TRAP_PACKETS.values());
const handlers=new Map(),responses=new Map(),lifecycles=new Map(),arr=x=>Array.isArray(x)?x:[],clone=x=>structuredClone(x),card=x=>x?.card||x;
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const same=(a,b)=>stable(a)===stable(b);
const catalogFingerprint=()=>W.YGO_CATALOG_MANIFEST?.cardsSha256||W.YGO_BUILD_MANIFEST?.catalogSha256||null;
function validateContext(context){
 if(W.YGOUpdates?.isPublishing===true)throw Error('UPDATE_PUBLICATION_IN_PROGRESS');
 if(!context||typeof context!=='object')throw Error('RULE_CONTEXT_REQUIRED');
 if(catalogFingerprint()&&context.dataVersion!==catalogFingerprint())throw Error('STALE_CATALOGUE_CONTEXT');
 if(W.YGO_BUILD_MANIFEST?.catalogSha256&&context.baseCatalogSha256!==W.YGO_BUILD_MANIFEST.catalogSha256)throw Error('STALE_CATALOGUE_CONTEXT');
 if(W.YGO_BUILD_MANIFEST?.buildId&&context.modelBuild!==W.YGO_BUILD_MANIFEST.buildId)throw Error('STALE_MODEL_CONTEXT');
 if(context.banlistIdentity!==stable(W.BANLIST_PROFILES?.tcg?.data||[]))throw Error('STALE_BANLIST_CONTENT');
 if(context.formatContextVersion!==(W.YGOUIState?.contextVersion??0))throw Error('STALE_FORMAT_RULE_CONTEXT');
 if((W.BANLIST_PROFILES?.tcg?.date||null)&&context.banlistVersion!==W.BANLIST_PROFILES.tcg.date)throw Error('STALE_BANLIST_CONTEXT');
}
const baseId=x=>Number(card(x)?.alias)||Number(card(x)?.id);
const lookup=id=>W.YGODataCatalog?.rulesCard?.(Number(id))||W.YGODataCatalog?.lookup?.(Number(id))||arr(W.CARD_CATALOG).find(c=>Number(c.id)===Number(id));
const compact=c=>Object.fromEntries(['id','name','desc','typeBits','attribute','race','atk','def','level','rank','linkval','linkMarkers','alias','source','ot','setcode','statsKnown','archetypes','technicalSourceMatched','scaleL','scaleR','lscale','rscale','pendulumScale'].filter(k=>c[k]!==undefined).map(k=>[k,clone(c[k])]));
function deckFingerprint(deck){return stable(Object.fromEntries(['main','extra','side'].map(z=>[z,arr(deck?.[z]).map(c=>[Number(c.id??c.cardId),Number(c.qty??1)]).sort((a,b)=>a[0]-b[0])])));}
function locate(st,uid){for(let player=0;player<2;player++)for(const zone of ZONES){const index=st.zones[player][zone].findIndex(x=>x.uid===uid);if(index>=0)return{player,zone,index,item:st.zones[player][zone][index]}}return null;}
const used=(st,key)=>st.used[key]===true;
function markUsed(st,key){if(used(st,key))throw Error('ONCE_PER_TURN_ALREADY_USED:'+key);st.used[key]=true;}
const mainRoom=(st,player=0)=>arr(st.zones[player].monster).filter(x=>x.zoneIndex!==5).length<5;
// Spirit's printed continuous restriction follows the current controller and
// face-up field instance. It is not an effect that installs a turn-long lock.
function spiritDragonOnly(st,player=0){return arr(st.zones[player]?.monster).some(x=>baseId(x)===42097666&&x.faceUp===true&&x.effectsNegated!==true);}
function spiritSpecialAllowed(st,player,targetCard){return !spiritDragonOnly(st,player)||Number(card(targetCard)?.race)===8192;}
// The standalone board fixes the left EMZ separately for each controller.
// Link arrows are geometry, so effect negation never removes them.
function wolfPointsTo(st,controller,wolf,arrivalPlayer,zone){
 if(![0,1].includes(controller)||![0,1].includes(arrivalPlayer)||baseId(wolf)!==87871125||wolf.faceUp!==true)return false;
 return wolf.zoneIndex===5?(arrivalPlayer===controller&&zone===1||arrivalPlayer===1-controller&&zone===3):wolf.zoneIndex===1?arrivalPlayer===controller&&zone===5:wolf.zoneIndex===3?arrivalPlayer===1-controller&&zone===5:false;
}
function wolfNameAllowed(st,player,targetCard){return !st.locks.some(lock=>lock.kind==='SALAMANGREAT_WOLF_NAME_LOCK'&&(lock.appliesToPlayer??lock.player??locate(st,lock.sourceUid)?.player??0)===player&&(lock.untilTurn===undefined||Number(lock.untilTurn)>=st.turn)&&Number(lock.cardId)===baseId(targetCard));}
const extraAllowed=(st,kind,targetCard=null)=>spiritSpecialAllowed(st,0,targetCard)&&!st.locks.some(lock=>{const source=locate(st,lock.sourceUid),player=lock.appliesToPlayer??lock.player??source?.player??0;return player===0&&((lock.kind==='FUSION_ONLY'&&kind!=='FUSION')||(lock.kind==='SYNCHRO_ONLY'&&kind!=='SYNCHRO'&&source?.zone==='monster'));});
function nextMain(st,player=0){const occupied=new Set(st.zones[player].monster.filter(x=>x.zoneIndex!==5).map(x=>x.zoneIndex));for(let i=0;i<5;i++)if(!occupied.has(i))return i;throw Error('NO_MAIN_MONSTER_ZONE');}
function move(st,uid,toZone,options={}){let hit=locate(st,uid);if(!hit)throw Error('SOURCE_UID_NOT_FOUND');if(!ZONES.includes(toZone))throw Error('INVALID_ZONE');
 let request={uid,fromPlayer:hit.player,fromZone:hit.zone,toZone,options:clone(options)};for(const extension of lifecycles.values()){const redirected=extension.redirectMove?.(st,clone(request),api);if(redirected?.pass===false)throw Error(redirected.status||'MOVE_REDIRECT_REJECTED');if(redirected){request={...request,toZone:redirected.toZone??request.toZone,options:{...request.options,...(redirected.options||{})}};if(!ZONES.includes(request.toZone))throw Error('MOVE_REDIRECT_ZONE_INVALID');}}toZone=request.toZone;options=request.options;hook('beforeMove',st,clone(request));hit=locate(st,uid);if(!hit||hit.player!==request.fromPlayer||hit.zone!==request.fromZone)throw Error('MOVE_SOURCE_CHANGED_DURING_PREFLIGHT');
 // A resolved Spark shield belongs to this face-up field instance, not to the
 // physical card after it changes field zones, leaves the field or is set.
 if(['monster','spelltrap'].includes(hit.zone)&&(toZone!==hit.zone||options.faceUp===false))delete hit.item.sparkProtection;
 // A controller can differ from the owner on the field. Off-field zones
 // always receive the card under its owner, including battle and materials.
 const item=hit.item;if(toZone==='overlay'){if(item.token||typeof options.overlayHostUid!=='string')throw Error('OVERLAY_HOST_REQUIRED');item.overlayHostUid=options.overlayHostUid;}else delete item.overlayHostUid;if(toZone==='extra'&&options.extraFaceUp===true)item.extraFaceUp=true;else if(['hand','deck','extra'].includes(toZone))delete item.extraFaceUp;if(['monster','spelltrap'].includes(hit.zone)&&!['monster','spelltrap'].includes(toZone)&&item.leaveFieldRedirect){toZone=item.leaveFieldRedirect;delete item.leaveFieldRedirect;}if(hit.zone==='monster'&&toZone!=='monster'){for(const k of ['summonOriginZone','currentAtk','currentDef','temporaryModifiers','effectsNegated','negatedUntilTurn','effectsNegatedUntilTurn','negationUntilTurn','cannotAttackTurn','lastPositionChangeTurn','summonTurn','destroyAtEndPhaseTurn','continuousStatsApplied','mirrorjadeUnavailableTurn','reincarnated','effectTargetImmuneUntilTurn','effectDestructionImmuneUntilTurn'])delete item[k];}hit.item.previousZone=hit.zone;st.zones[hit.player][hit.zone].splice(hit.index,1);const player=['monster','spelltrap'].includes(toZone)?(options.player??hit.player):item.ownerPlayer;if(hit.zone!==toZone||player!==hit.player)item.zoneStay=(Number.isSafeInteger(item.zoneStay)?item.zoneStay:0)+1;
 if(['monster','spelltrap'].includes(hit.zone)&&(toZone!==hit.zone||options.faceUp===false))for(const k of Object.keys(st.used))if(k.endsWith(':'+uid))delete st.used[k];
 if(hit.zone==='monster'&&toZone!=='monster'&&st.duel){delete st.duel.attacked?.[uid];delete st.duel.attackDeclarations?.[uid];delete st.duel.positionChanged?.[uid];}
 if(item.token&&toZone!=='monster'){st.tokenLedger[item.uid].destroyed=true;return item;}
 // Returning to a hidden zone resets this physical card's summon qualification.
 // Only registered successful Extra Deck summons create properSummonType;
 // initial scenario declarations never supply this witnessed qualification.
 if(['hand','deck','extra'].includes(toZone))for(const k of ['properlySummoned','properSummonType','summonType','declaredSummonType','destroyEffectOwner','destroyEffectSource'])delete item[k];
 if(toZone==='gy'&&hit.zone!=='gy')item.sentToGyTurn=st.turn;
 if(toZone==='monster'){if(hit.zone!=='monster'){item.summonTurn=st.turn;item.summonOriginZone=hit.zone;item.monsterStay=(Number.isSafeInteger(item.monsterStay)?item.monsterStay:0)+1;}item.zoneIndex=options.zoneIndex??nextMain(st,player);item.faceUp=options.faceUp!==false;item.position=options.position||'ATTACK';}
 else{delete item.zoneIndex;if(toZone==='spelltrap'){if(hit.zone!=='spelltrap')item.spellTrapStay=(Number.isSafeInteger(item.spellTrapStay)?item.spellTrapStay:0)+1;item.faceUp=options.faceUp===true;item.position=item.faceUp?'FACE_UP':'SET';item.setTurn=st.turn;item.fieldSpell=!!(Number(card(item).typeBits)&0x80000);if(!item.fieldSpell){const occupied=new Set(st.zones[player].spelltrap.filter(x=>!x.fieldSpell).map(x=>x.zoneIndex));const slot=options.zoneIndex??[0,1,2,3,4].find(i=>!occupied.has(i));if(slot===undefined)throw Error('NO_SPELL_TRAP_ZONE');item.zoneIndex=slot;}}else{delete item.faceUp;delete item.position;delete item.fieldSpell;}}
 // Off-field banishment is face-up by default. Record its actual visibility
 // before observers run; callers may explicitly request face-down banishment.
 if(toZone==='banished')item.faceDown=options.faceDown===true;
 st.zones[player][toZone].push(item);hook('afterMove',st,{...clone(request),player,cardId:baseId(item),from:request.fromZone,to:toZone,options:clone(options)});return item;
}
function shuffle(st,player=0){st.deckOrderKnown[player]=false;st.events.push({type:'SHUFFLE',player,orderKnown:false});}
function draw(st,player=0,n=1){if(!st.deckOrderKnown[player])throw Error('DRAW_ORDER_UNKNOWN_AFTER_SHUFFLE');if(st.zones[player].deck.length<n)throw Error('DECK_OUT');const drawn=[];for(let i=0;i<n;i++){const uid=st.zones[player].deck[0].uid;const c=move(st,uid,'hand',{player});drawn.push(c);st.events.push({type:'DRAW',player,uid});}return drawn;}
function addToken(st,player,tokenCard,{sourceUid}={}){if(!mainRoom(st,player))throw Error('NO_TOKEN_ZONE');const serial=++st.tokenSerial,uid='TOKEN:'+String(sourceUid||'effect')+':'+serial;
 const c={...compact(tokenCard),typeBits:Number(tokenCard.typeBits)|0x4000};const item={uid,ownerPlayer:player,card:c,token:true,generatedBy:sourceUid,summonTurn:st.turn,faceUp:true,position:'DEFENSE',zoneIndex:nextMain(st,player)};
 st.tokenLedger[uid]={uid,sourceUid,cardId:Number(c.id),destroyed:false};st.zones[player].monster.push(item);return item;}
function queueTrigger(st,kind,sourceUid,extra={}){st.pendingTriggers.push({kind,sourceUid,...extra});}
function popTrigger(st,kind,sourceUid){const i=st.pendingTriggers.findIndex(t=>t.kind===kind&&t.sourceUid===sourceUid);if(i<0)throw Error('TRIGGER_NOT_PENDING');return st.pendingTriggers.splice(i,1)[0];}
function inventory(st){const rows=[],seen=new Set();for(let p=0;p<2;p++)for(const z of ZONES){if(!Array.isArray(st.zones[p]?.[z]))throw Error('ZONE_NOT_ARRAY');for(const x of st.zones[p][z]){if(!x?.uid||seen.has(x.uid))throw Error('DUPLICATE_UID');seen.add(x.uid);if(!Number.isSafeInteger(Number(card(x).id)))throw Error('INVALID_CARD_ID');if(x.token){if(z!=='monster'||!st.tokenLedger[x.uid]||st.tokenLedger[x.uid].destroyed)throw Error('TOKEN_LEDGER_INVALID');}else rows.push([x.uid,Number(card(x).id),x.ownerPlayer]);}}
 for(let p=0;p<2;p++)for(const x of arr(st.zones[p].overlay)){const host=locate(st,x.overlayHostUid);if(x.token||host?.zone!=='monster'||host.item.token||!(Number(card(host.item).typeBits)&0x800000)||x.ownerPlayer!==p)throw Error('OVERLAY_ATTACHMENT_INVALID');}
 for(const [uid,t] of Object.entries(st.tokenLedger))if(!t.destroyed&&!seen.has(uid))throw Error('TOKEN_LOST');return stable(rows.sort((a,b)=>a[0].localeCompare(b[0])));}
function hook(name,...args){for(const extension of lifecycles.values()){const result=extension[name]?.(...args,api);if(result?.pass===false)throw Error(result.status||'LIFECYCLE_'+name+'_REJECTED');}}
function hasInteractivePending(st){return!!(st?.duel?.priorityChain||st?.duel?.triggerOrder||st?.duel?.damageStep);}
function isSettled(st){if(!st||arr(st.pendingTriggers).length||arr(st.chain).length||st.duel?.battlePacket||st.duel?.priorityChain||st.duel?.triggerOrder||st.duel?.damageStep)return false;for(const extension of lifecycles.values())if(extension.isUnsettled?.(st,api)===true)return false;return true;}
function validateState(st){
 validateContext(st?.context);
 if(!Number.isInteger(st.turn)||st.turn<1||![0,1].includes(st.activePlayer)||arr(st.chain).length)throw Error('STATE_PHASE_OR_CHAIN_UNSUPPORTED');
 const phases=['DRAW','STANDBY','MAIN 1','BATTLE','MAIN 2','END'];
 if(!phases.includes(st.phase)||(!st.context.duelMode&&(st.activePlayer!==0||st.phase!=='MAIN 1'||st.turn!==1)))throw Error('STATE_PHASE_OR_CHAIN_UNSUPPORTED');
 if(!['PASS','ASH_EXPLICIT','RESPONSES_EXPLICIT'].includes(st.context.opponentPolicy))throw Error('OPPONENT_POLICY_REQUIRED');
 for(let player=0;player<2;player++){const z=st.zones[player];if(z.monster.filter(x=>x.faceUp&&baseId(x)===44146295).length>1)throw Error('MIRRORJADE_CONTROL_LIMIT');if(z.monster.filter(x=>x.zoneIndex!==5).length>5||z.monster.filter(x=>x.zoneIndex===5).length>1||z.spelltrap.filter(x=>!x.fieldSpell).length>5||z.spelltrap.filter(x=>x.fieldSpell).length>1)throw Error('ZONE_CAPACITY');const zones=z.monster.map(x=>x.zoneIndex);if(new Set(zones).size!==zones.length||zones.some(i=>!Number.isInteger(i)||i<0||i>5))throw Error('MONSTER_ZONE_IDENTITY_INVALID');const columns=z.spelltrap.filter(x=>!x.fieldSpell).map(x=>x.zoneIndex);if(new Set(columns).size!==columns.length||columns.some(i=>!Number.isInteger(i)||i<0||i>4)||z.spelltrap.some(x=>x.fieldSpell&&x.zoneIndex!==undefined))throw Error('SPELL_TRAP_COLUMN_IDENTITY_INVALID');}
 for(const zones of st.zones)for(const zone of ['monster','spelltrap'])for(const item of zones[zone])if(item.faceUp===true&&!safeMainNormal(item)&&!profileSupported(item)&&(changedProfile(item)||profileIds(item).some(id=>W.YGODataCatalog?.profileCompatibility?.(id)?.status==='HTML_PROFILE_DATA_UNCHANGED')))throw Error('UNSUPPORTED_ACTIVE_RULE_PROFILE:'+Number(card(item).id));
 inventory(st);hook('validate',st);
}
function buildPlayer(deck,player,openingIds,remainingIds,handSize=5){const bins={deck:[],hand:[],monster:[],spelltrap:[],gy:[],banished:[],extra:[],overlay:[]},counts=new Map();
 for(const zone of ['main','extra','side']){if(!Array.isArray(deck?.[zone]))throw Error('DECK_ZONE_MISSING:'+zone);let total=0;for(const entry of deck[zone]){const id=Number(entry.id??entry.cardId),qty=Number(entry.qty??1),c=lookup(id);if(!c||!Number.isSafeInteger(qty)||qty<1||qty>3||Number(c.typeBits)&0x4000)throw Error('DECK_ID_QUANTITY_OR_TOKEN_INVALID');if(/unofficial|skills|deckmaster|rush/i.test(String(c.source||'')))throw Error('DECK_SOURCE_OUTSIDE_TCG_SCOPE');const family=baseId(c);counts.set(family,(counts.get(family)||0)+qty);total+=qty;
  const extra=!!(Number(c.typeBits)&(0x40|0x2000|0x800000|0x4000000));if(zone==='main'&&extra||zone==='extra'&&!extra)throw Error('WRONG_DECK_ZONE');if(zone==='side')continue;for(let i=0;i<qty;i++)bins[zone==='main'?'deck':'extra'].push({uid:`P${player}:${zone}:${id}:${i+1}`,ownerPlayer:player,card:compact(c)});}
  if(zone==='main'&&(total<40||total>60)||zone!=='main'&&total>15)throw Error('DECK_SIZE_INVALID');}
 if([...counts.values()].some(n=>n>3))throw Error('ALIAS_FAMILY_OVER_THREE');if(!Array.isArray(openingIds)||openingIds.length!==handSize)throw Error('EXPLICIT_FIVE_CARD_OPENING_REQUIRED');
 for(const id of openingIds){const x=bins.deck.find(c=>Number(card(c).id)===Number(id));if(!x)throw Error('OPENING_NOT_FROM_IMPORTED_DECK');bins.deck.splice(bins.deck.indexOf(x),1);bins.hand.push(x);}
 if(remainingIds!==undefined){if(!Array.isArray(remainingIds)||remainingIds.length!==bins.deck.length)throw Error('REMAINING_DECK_ORDER_INVALID');const ordered=[];for(const id of remainingIds){const i=bins.deck.findIndex(c=>Number(card(c).id)===Number(id));if(i<0)throw Error('REMAINING_ORDER_NOT_A_PERMUTATION');ordered.push(bins.deck.splice(i,1)[0]);}bins.deck=ordered;}
 return bins;
}
function createState(input,options={}){const spec=input?.deck?input:{...options,deck:input};const currentBanlist=W.BANLIST_PROFILES?.tcg?.date||null;const context={format:'tcg',banlistVersion:currentBanlist,modelBuild:W.YGO_BUILD_MANIFEST?.buildId||VERSION,dataVersion:catalogFingerprint(),baseCatalogSha256:W.YGO_BUILD_MANIFEST?.catalogSha256||null,banlistIdentity:stable(W.BANLIST_PROFILES?.tcg?.data||[]),formatContextVersion:W.YGOUIState?.contextVersion??0,...spec.context};validateContext(context);if(String(context.format).toLowerCase()!=='tcg')throw Error('FORMAT_NOT_SUPPORTED');if(!['PASS','ASH_EXPLICIT','RESPONSES_EXPLICIT'].includes(context.opponentPolicy))throw Error('EXPLICIT_OPPONENT_POLICY_REQUIRED');
 if(W.YGODataCatalog?.auditDeck){const a=W.YGODataCatalog.auditDeck(spec.deck,{format:'tcg',banlist:W.BANLIST_PROFILES?.tcg?.data,banlistDate:context.banlistVersion});if(!a.pass)throw Error('DECK_CONSTRUCTION_REJECTED:'+stable(a.errors));}
 if(spec.opponentDeck&&W.YGODataCatalog?.auditDeck){const a=W.YGODataCatalog.auditDeck(spec.opponentDeck,{format:'tcg',banlist:W.BANLIST_PROFILES?.tcg?.data,banlistDate:context.banlistVersion});if(!a.pass)throw Error('OPPONENT_DECK_CONSTRUCTION_REJECTED:'+stable(a.errors));}
 const handSize=spec.context?.duelMode&&((spec.setup?.turn||1)>=2||spec.context?.goingSecond===true)&&spec.openingIds?.length===6?6:5;const own=buildPlayer(spec.deck,0,spec.openingIds,spec.remainingDeckIds,handSize),opp=spec.opponentDeck?buildPlayer(spec.opponentDeck,1,spec.opponentOpeningIds,spec.opponentRemainingDeckIds,spec.opponentOpeningIds?.length===6&&spec.context?.duelMode?6:5):Object.fromEntries(ZONES.map(z=>[z,[]]));
 if(['ASH_EXPLICIT','RESPONSES_EXPLICIT'].includes(context.opponentPolicy)&&!spec.opponentDeck)throw Error('PHYSICAL_OPPONENT_DECK_REQUIRED');
 const st={schema:'ygo-causal-state/v1',engineVersion:VERSION,context,turn:1,activePlayer:0,phase:'MAIN 1',lp:[8000,8000],zones:[own,opp],normalSummonAvailable:[true,true],used:{},locks:[],extraHistory:[],pendingTriggers:[],chain:[],events:[],tokenLedger:{},tokenSerial:0,deckOrderKnown:[spec.remainingDeckIds!==undefined,spec.opponentRemainingDeckIds!==undefined],deckFingerprint:deckFingerprint(spec.deck),opponentFingerprint:spec.opponentDeck?deckFingerprint(spec.opponentDeck):null,
  provenance:{openingIds:spec.openingIds.map(Number),remainingDeckIds:spec.remainingDeckIds?.map(Number),opponentOpeningIds:spec.opponentOpeningIds?.map(Number),opponentRemainingDeckIds:spec.opponentRemainingDeckIds?.map(Number),deck:clone(spec.deck),opponentDeck:spec.opponentDeck?clone(spec.opponentDeck):null,setup:spec.setup?clone(spec.setup):null}};
 if(spec.setup)applySetup(st,spec.setup);hook('initialize',st,spec);refreshContinuous(st);hook('refresh',st);validateState(st);return st;}
function applySetup(st,setup){
 if(st.context.duelMode!==true)throw Error('DECLARED_SETUP_REQUIRES_DUEL_MODE');
 const turn=Number(setup.turn??1),active=Number(setup.activePlayer??0),phase=String(setup.phase||'MAIN 1');
 if(!Number.isInteger(turn)||turn<1||turn>100||![0,1].includes(active)||!['DRAW','STANDBY','MAIN 1','BATTLE','MAIN 2','END'].includes(phase))throw Error('DECLARED_SETUP_CONTEXT_INVALID');
 st.turn=turn;st.activePlayer=active;st.phase=phase;
 if(setup.lp!==undefined){if(!Array.isArray(setup.lp)||setup.lp.length!==2||setup.lp.some(x=>!Number.isInteger(x)||x<1||x>100000))throw Error('DECLARED_LP_INVALID');st.lp=clone(setup.lp);}
 if(setup.placements!==undefined&&!Array.isArray(setup.placements)||arr(setup.placements).length>60)throw Error('DECLARED_SETUP_PLACEMENTS_INVALID');
 for(const placement of arr(setup.placements)){
  const player=Number(placement.player),from=String(placement.from||'deck'),zone=String(placement.zone||'monster');
  if(![0,1].includes(player)||!['deck','extra','hand'].includes(from)||!['monster','spelltrap','gy','banished'].includes(zone))throw Error('DECLARED_SETUP_ZONE_INVALID');
  const x=st.zones[player][from].find(x=>placement.uid?x.uid===placement.uid:baseId(x)===Number(placement.cardId)||Number(card(x).id)===Number(placement.cardId));if(!x)throw Error('DECLARED_BOARD_CARD_NOT_IN_PHYSICAL_DECK');
  const bits=Number(card(x).typeBits);if(zone==='monster'&&!(bits&1)||zone==='spelltrap'&&!(bits&6))throw Error('DECLARED_BOARD_WRONG_ZONE');
  if(placement.zoneIndex!==undefined&&(!Number.isInteger(placement.zoneIndex)||placement.zoneIndex<0||placement.zoneIndex>(zone==='spelltrap'?4:5)||(zone==='spelltrap'&&!!(bits&0x80000))))throw Error('DECLARED_BOARD_SLOT_INVALID');
  const placed=move(st,x.uid,zone,{player,faceUp:placement.faceUp!==false,position:placement.position||(zone==='monster'?'ATTACK':'SET'),zoneIndex:placement.zoneIndex});
  if(zone==='monster'){placed.summonType='DECLARED_STARTING_FIELD';placed.summonOriginZone='DECLARED_UNKNOWN';placed.declaredSummonType=String(placement.declaredSummonType||'UNKNOWN');placed.properlySummoned=placement.properlySummoned===true;placed.summonTurn=placement.summonTurn===undefined?turn:Number(placement.summonTurn);if(!Number.isInteger(placed.summonTurn)||placed.summonTurn<0||placed.summonTurn>turn)throw Error('DECLARED_SUMMON_TURN_INVALID');}
  if(zone==='spelltrap'){placed.faceUp=placement.faceUp===true;placed.setTurn=Number(placement.setTurn??turn);if(placed.setTurn>turn||!Number.isInteger(placed.setTurn)||placed.setTurn<0)throw Error('DECLARED_SET_TURN_INVALID');placed.fieldSpell=!!(bits&0x80000);}
  if(placement.sentToGyTurn!==undefined){if(!Number.isInteger(placement.sentToGyTurn)||placement.sentToGyTurn<0||placement.sentToGyTurn>turn)throw Error('DECLARED_GY_TURN_INVALID');placed.sentToGyTurn=placement.sentToGyTurn;}
 }
 st.context.initialBoard='DECLARED_PHYSICAL_SCENARIO';st.context.initialHistoryCertified=false;
 st.events.push({type:'DECLARED_STARTING_SCENARIO',turn,activePlayer:active,phase,placements:arr(setup.placements).length,historyCertified:false});
}
function refreshContinuous(st){
 const banished=st.zones.reduce((n,z)=>n+z.banished.length,0),counts=st.zones.map(z=>z.monster.filter(x=>baseId(x)===IDS.CHENGYING&&x.faceUp&&!x.effectsNegated).length);
 for(let player=0;player<2;player++)for(const x of st.zones[player].monster){
  const temporary=arr(x.temporaryModifiers).filter(m=>m.kind==='ATK_DEF_GAIN'&&(m.untilTurn===undefined||Number(m.untilTurn)>=st.turn)).reduce((n,m)=>n+Number(m.amount||0),0),atkOnly=arr(x.temporaryModifiers).filter(m=>m.kind==='ATK_GAIN'&&(m.untilTurn===undefined||Number(m.untilTurn)>=st.turn)).reduce((n,m)=>n+Number(m.amount||0),0),gain=baseId(x)===IDS.CHENGYING&&x.faceUp&&!x.effectsNegated?100*banished:0,debuff=x.faceUp?100*banished*counts[1-player]:0;
  if(baseId(x)===IDS.CHENGYING||temporary||atkOnly||debuff||x.continuousStatsApplied){x.currentAtk=Math.max(0,Number(card(x).atk)+temporary+atkOnly+gain-debuff);if(Number.isFinite(card(x).def))x.currentDef=Math.max(0,Number(card(x).def)+temporary+gain-debuff);x.continuousStatsApplied=true;}
 }
}
const api={isSettled,hasInteractivePending,registerSummonProcedure,card,baseId,locate,move,draw,shuffle,markUsed,isUsed:used,mainRoom,extraAllowed,spiritDragonOnly,spiritSpecialAllowed,wolfPointsTo,wolfNameAllowed,registeredSummonArrivals,addToken,queueTrigger,popTrigger,nextMain,lookup,clone,inventory,refreshContinuous,fieldSpellActivationEligible,normalTrapActivationEligible};
function registerHandler(handler){if(!handler||typeof handler.type!=='string'||typeof handler.enumerate!=='function'||typeof handler.apply!=='function')throw Error('INVALID_HANDLER');if(handlers.has(handler.type))throw Error('DUPLICATE_HANDLER:'+handler.type);handlers.set(handler.type,handler);return true;}
function registerResponse(provider){if(!provider||typeof provider.id!=='string'||typeof provider.enumerate!=='function'||typeof provider.apply!=='function'||responses.has(provider.id))throw Error('INVALID_RESPONSE_PROVIDER');responses.set(provider.id,provider);return true;}
function registerLifecycle(extension){if(!extension||typeof extension.id!=='string'||lifecycles.has(extension.id))throw Error('INVALID_LIFECYCLE_EXTENSION');lifecycles.set(extension.id,extension);return true;}
const controls=a=>Object.fromEntries(Object.entries(a).filter(([key])=>!['before','after','paid','events','proof','witnesses','ashNegated','effectNegated','activationNegated'].includes(key)));
const actorOf=(st,action)=>Number(action.player??locate(st,action.sourceUid)?.player??0);
// This closed registry describes the summon targets of the reviewed handlers.
// Check BEFORE costs/materials: using Spirit itself as material cannot bypass
// its restriction. A separate registry covers Normal Summons/Sets for Wolf;
// searches and responses do not summon through this procedure registry.
const SPECIAL_SUMMON_TARGETS=new Map([
 ['LINK_ARTEMIS','sourceUid'],['INVOCATION_MECHABA','fusionUid'],['MOYE_TOKEN','TOKEN'],
 ['SYNCHRO_CHIXIAO','sourceUid'],['LONGYUAN_SPECIAL','sourceUid'],['SYNCHRO_CHENGYING','sourceUid'],
 ['BRANDED_FUSION_LUBELLION','fusionUid'],['LUBELLION_FUSION_MIRRORJADE','fusionUid'],['ALBAZ_FUSION','fusionUid'],
 ['LINK_SPIRIT_WITH_EYES_OF_BLUE','sourceUid'],['SPIRIT_TRIBUTE_BLUE_EYES','summonUid'],['SYNCHRO_BLUE_EYES_SPIRIT_DRAGON','sourceUid'],
 ['TENYI_HAND_SPECIAL','sourceUid'],['TENYI_LINK_MONK','sourceUid'],['TENYI_ASHUNA_DECK','selectionUid'],
 ['TENYI_LINK_SHAMAN','sourceUid'],['TENYI_SHAMAN_REVIVE','targetUid'],['TENYI_LINK_BERSERKER','sourceUid'],
 ['SALAMANGREAT_LINK_BALELYNX','sourceUid'],['SALAMANGREAT_SPINNY_REVIVE','sourceUid'],['SALAMANGREAT_LINK_WOLF','sourceUid'],
 ['SALAMANGREAT_REINCARNATE_WOLF','sourceUid'],['SALAMANGREAT_GAZELLE_HAND','sourceUid'],['TENYI_SHTHANA_REVIVE','targetUid'],
 ['SPIRIT_DRAGON_TRIBUTE_SYNCHRO','summonUid'],['AZURE_EYES_STANDBY_REVIVE','targetUid'],['DUEL_ANCIENTS_END_SUMMON','summonUid'],
 ['SYNCHRO_STARDUST_SPARK_DRAGON','sourceUid'],['SYNCHRO_AZURE_EYES_SILVER_DRAGON','sourceUid'],['ACTIVATE_MONSTER_REBORN','targetUid']
]);
const NORMAL_SUMMON_TARGETS=new Map([['NORMAL_SUMMON','sourceUid'],['TENYI_NORMAL_SUMMON','sourceUid'],['SALAMANGREAT_NORMAL_SUMMON','sourceUid'],['BRANDED_NORMAL_SUMMON_ALBAZ','sourceUid'],['BLUE_EYES_NORMAL_SUMMON_SAGE','sourceUid'],['MAUSOLEUM_ADDITIONAL_NORMAL_SUMMON','summonUid'],['DUEL_NORMAL_SUMMON_OR_SET','sourceUid']]);
const summonProcedures=new Map();
function registerSummonProcedure(type,definition){if(typeof type!=='string'||!['SPECIAL','NORMAL'].includes(definition?.kind)||typeof definition.arrivals!=='function'||summonProcedures.has(type)||SPECIAL_SUMMON_TARGETS.has(type)||NORMAL_SUMMON_TARGETS.has(type))throw Error('INVALID_DYNAMIC_SUMMON_PROCEDURE');summonProcedures.set(type,definition);return true;}
// Closed procedure registry, shared by summon locks and arrival preflight.
// The authoritative trigger observation still compares the actual transition.
function registeredSummonArrivals(st,action){
 if(summonProcedures.has(action.type))return arr(summonProcedures.get(action.type).arrivals(st,action)).map(x=>clone(x));
 const key=SPECIAL_SUMMON_TARGETS.get(action.type)||NORMAL_SUMMON_TARGETS.get(action.type);if(!key)return[];
 const player=actorOf(st,action),departingUids=[...arr(action.materialUids),...arr(action.tributeUids),...(action.discardUid?[action.discardUid]:[]),...(['SPIRIT_TRIBUTE_BLUE_EYES','SPIRIT_DRAGON_TRIBUTE_SYNCHRO'].includes(action.type)?[action.sourceUid]:[])],occupied=new Set(st.zones[player].monster.filter(x=>!departingUids.includes(x.uid)).map(x=>x.zoneIndex)),firstMain=()=>[0,1,2,3,4].find(i=>!occupied.has(i)),target=key==='TOKEN'?{card:lookup(IDS.TOKEN)}:locate(st,action[key])?.item;
 if(!target)return[];const destination=action.destination??(['LINK_ARTEMIS','LINK_SPIRIT_WITH_EYES_OF_BLUE'].includes(action.type)?5:firstMain()),origin=key==='TOKEN'?'TOKEN':locate(st,action[key])?.zone,out=[{player,zoneIndex:destination,uid:target.uid??null,card:card(target),origin,departingUids,isSet:action.type==='DUEL_NORMAL_SUMMON_OR_SET'&&action.position==='SET'}];
 if(action.type==='LONGYUAN_SPECIAL'&&action.makeToken){occupied.add(destination);out.push({player,zoneIndex:firstMain(),uid:null,card:lookup(IDS.TOKEN),origin:'TOKEN',departingUids,isSet:false});}return out;
}
function wolfSummonChoiceAllowed(st,action){if(summonProcedures.has(action.type))return registeredSummonArrivals(st,action).every(x=>wolfNameAllowed(st,x.player,x.card));const key=SPECIAL_SUMMON_TARGETS.get(action.type)||NORMAL_SUMMON_TARGETS.get(action.type);if(!key)return true;const target=key==='TOKEN'?lookup(IDS.TOKEN):locate(st,action[key])?.item,player=actorOf(st,action);return wolfNameAllowed(st,player,target)&&(action.type!=='LONGYUAN_SPECIAL'||!action.makeToken||wolfNameAllowed(st,player,lookup(IDS.TOKEN)));}
function spiritChoiceAllowed(st,action){
 if(summonProcedures.has(action.type))return summonProcedures.get(action.type).kind!=='SPECIAL'||registeredSummonArrivals(st,action).every(x=>spiritSpecialAllowed(st,x.player,x.card));
 const key=SPECIAL_SUMMON_TARGETS.get(action.type);if(!key)return true;
 const player=actorOf(st,action);if(!spiritDragonOnly(st,player))return true;
 const target=key==='TOKEN'?lookup(IDS.TOKEN):locate(st,action[key])?.item;
 if(!spiritSpecialAllowed(st,player,target))return false;
 return action.type!=='LONGYUAN_SPECIAL'||!action.makeToken||spiritSpecialAllowed(st,player,lookup(IDS.TOKEN));
}
function safeMainNormal(item){
 const c=card(item),bits=Number(c?.typeBits),normalBits=17|0x1000,canonical=Number(c?.alias)?lookup(Number(c.alias)):c;
 return c?.technicalSourceMatched===true&&c.statsKnown===true&&(bits&17)===17&&(bits&~normalBits)===0&&(!canonical||(Number(canonical.typeBits)&17)===17)&&Number.isInteger(c.level)&&c.level>=1&&c.level<=12&&Number.isFinite(c.atk)&&c.atk>=0&&Number.isFinite(c.def)&&c.def>=0;
}
function profileIds(item){const c=card(item),id=Number(c?.id);return[...new Set([id,Number(W.YGODataCatalog?.canonicalIdentity?.(id)?.canonicalId)||Number(c?.alias)||id])].filter(id=>Number.isSafeInteger(id)&&id>0);}
function changedProfile(item){return typeof W.YGODataCatalog?.profileCompatibility==='function'&&profileIds(item).some(id=>W.YGODataCatalog.profileCompatibility(id)?.status==='PRINTED_RULE_DATA_CHANGED');}
function profileSupported(item,{basic=false,passive=false}={}){
 if(typeof W.YGODataCatalog?.profileCompatible!=='function')return true;
 const ids=profileIds(item);if(ids.length&&ids.every(id=>W.YGODataCatalog.profileCompatible(id)===true))return true;
 // A printed Main Deck Normal uses the generic rules. A newly added Normal
 // can also be a passive material/target without inheriting a card effect.
 if(!safeMainNormal(item))return false;
 if(basic)return true;
 return passive&&typeof W.YGODataCatalog?.profileCompatibility==='function'&&W.YGODataCatalog.profileCompatibility(Number(card(item).id))?.status==='PROFILE_NOT_IN_HTML_BUILD'&&!changedProfile(item);
}
function referencedItems(st,value,out=new Map(),depth=0){
 if(depth>16)throw Error('ACTION_REFERENCE_DEPTH');
 if(typeof value==='string'){const hit=locate(st,value);if(hit)out.set(value,hit.item);}
 else if(Array.isArray(value))for(const entry of value)referencedItems(st,entry,out,depth+1);
 else if(value&&typeof value==='object')for(const entry of Object.values(value))referencedItems(st,entry,out,depth+1);
 return out;
}
const BASIC_ACTIONS=new Set(['NORMAL_SUMMON','DUEL_NORMAL_SUMMON_OR_SET','DUEL_FLIP_SUMMON','DUEL_CHANGE_POSITION','DUEL_ATTACK','DUEL_DECLARE_ATTACK','DUEL_ATTACK_REPLAY','DUEL_ADVANCE_DAMAGE_STEP','DUEL_END_DISCARD_TO_SIX']);
const RULE_ONLY_ACTIONS=new Set(['DUEL_DRAW_FOR_TURN','DUEL_ADVANCE_PHASE','DUEL_NEXT_TURN','PRIORITY_PASS','DECLINE_OPTIONAL_TRIGGER','TRIGGER_ORDER_DECLINE','DUEL_DECLINE_END_OPTIONAL']);
function profilesAllowChoice(st,action){
 if(typeof W.YGODataCatalog?.profileCompatible!=='function'||RULE_ONLY_ACTIONS.has(action.type))return true;
 const refs=referencedItems(st,action),basic=BASIC_ACTIONS.has(action.type);
 if((SPECIAL_SUMMON_TARGETS.get(action.type)==='TOKEN'||action.type==='LONGYUAN_SPECIAL'&&action.makeToken)&&!profileSupported(lookup(IDS.TOKEN)))return false;
 if(action.type==='PRIORITY_RESOLVE'){const link=st.duel?.priorityChain?.links?.find(link=>link.linkId===action.linkId);if(link)referencedItems(st,link,refs);}
 if(['DUEL_ATTACK_REPLAY','DUEL_ADVANCE_DAMAGE_STEP'].includes(action.type)&&st.duel?.damageStep)referencedItems(st,st.duel.damageStep,refs);
 if(['DUEL_ATTACK_REPLAY','DUEL_ADVANCE_DAMAGE_STEP'].includes(action.type)&&st.duel?.battlePacket)referencedItems(st,st.duel.battlePacket,refs);
 for(const [uid,item] of refs)if(!profileSupported(item,{basic,passive:uid!==action.sourceUid&&uid!==action.responseUid}))return false;
 return true;
}
function choiceAllowed(st,action){try{if(!profilesAllowChoice(st,action)||!spiritChoiceAllowed(st,action)||!wolfSummonChoiceAllowed(st,action))return false;hook('validateChoice',st,action);return true;}catch(_){return false;}}
function responseOptions(st,handler,action){
 if(st.context?.priorityMode===true)return[action];
 const eligible=typeof handler.ashable==='function'?handler.ashable(st,action):handler.ashable,actor=actorOf(st,action),responder=1-actor,ashEnabled=st.context.opponentPolicy==='ASH_EXPLICIT'||st.context.opponentPolicy==='RESPONSES_EXPLICIT'&&arr(st.context.responseTypes).includes('ASH');
 const native=eligible&&ashEnabled&&!used(st,'ASH:'+responder)?st.zones[responder].hand.filter(x=>baseId(x)===IDS.ASH).map(x=>({...action,responseUid:x.uid})):[];
 const custom=[];if(st.context.opponentPolicy==='RESPONSES_EXPLICIT'&&!action.requiresAsh)for(const provider of responses.values())for(const variant of arr(provider.enumerate(st,handler,action,api)))if(variant?.response&&variant.type===action.type)custom.push(variant);
 if(action.requiresAsh)return native.filter(variant=>choiceAllowed(st,variant));
 const options=[...native,...custom].flatMap(variant=>counterResponseVariants(st,handler,variant)).filter(variant=>choiceAllowed(st,variant)),mode=st.context.responsePolicy||st.context.ashPolicy;
 if(mode==='FIRST_ELIGIBLE'&&options.length){const order=arr(st.context.responseTypes);if(order.length)options.sort((a,b)=>{const kind=x=>x.responseUid?'ASH':x.response.type;return order.indexOf(kind(a))-order.indexOf(kind(b));});const first=options[0].responseUid?'ASH':options[0].response.type;return options.filter(a=>(a.responseUid?'ASH':a.response.type)===first);}
 return[action,...options].filter(variant=>choiceAllowed(st,variant));
}
// Nested responses are opt-in reviewed packets. Existing providers without a
// chainPacket/prepareCounter contract remain single-response transitions.
// This enumerates alternating immediate responses, not arbitrary priority.
const MAX_REGISTERED_COUNTER_RESPONSES=3,MAX_REGISTERED_COUNTER_VARIANTS=64;
function checkedChainPacket(st,packet,chainLink,previous=null,providerId=null){
 if(!packet||providerId!==null&&packet.providerId!==providerId||!['MONSTER_EFFECT','SPELL_CARD_ACTIVATION','TRAP_CARD_ACTIVATION'].includes(packet.kind)||!['MONSTER','SPELL','TRAP'].includes(packet.cardType)||![2,3].includes(packet.spellSpeed)||![0,1].includes(packet.player)||packet.activationNegatable!==true)throw Error('REGISTERED_CHAIN_PACKET_REQUIRED');
 const source=locate(st,packet.sourceUid);if(!source||source.player!==packet.player||baseId(source.item)!==Number(packet.sourceCardId)||source.zone!==packet.activationZone)throw Error('CHAIN_PACKET_PHYSICAL_SOURCE_REQUIRED');
 if(previous&&(packet.player===previous.player||packet.spellSpeed<previous.spellSpeed))throw Error('CHAIN_RESPONSE_PLAYER_OR_SPEED_INVALID');
 return{...clone(packet),chainLink};
}
function firstChainPreview(st,handler,action){
 const provider=responses.get(action.response?.type);if(!provider?.chainPacket||!action.response||action.responseUid)return null;
 const packet=checkedChainPacket(st,provider.chainPacket(st,action,handler,api),2,null,provider.id),preview=clone(st),window=spellWindow(st,action);if(!window.allowed)return null;
 const normalSpellActivation=prepareNormalSpell(preview,handler,action,window.column),fieldSpellActivation=prepareFieldSpell(preview,handler,action),normalTrapActivation=prepareNormalTrap(preview,handler,action,window.column),origin=locate(st,action.sourceUid),executionContext={activationOrigin:origin?{sourceUid:action.sourceUid,player:origin.player,zone:origin.zone,handler:handler.type,registeredForGyNegation:handler.gyActivationNegatable===true,restriction:handler.activationRestriction||null,packet:handler.activationPacket||null,cardActivation:handler.cardActivation||null}:null,normalSpellActivation,fieldSpellActivation,normalTrapActivation};
 const prepared=provider.apply(preview,action,handler,api,executionContext)||{};if(prepared.pass===false)throw Error('CHAIN_FIRST_RESPONSE_PREPARATION_REJECTED');
 return{preview,packet,executionContext};
}
function counterResponseVariants(st,handler,action){
 const out=[action];if(!action.response||action.responseUid)return out;
 try{const first=firstChainPreview(st,handler,action);if(!first)return out;
  function visit(state,packets,counters){if(counters.length>=MAX_REGISTERED_COUNTER_RESPONSES||out.length>=MAX_REGISTERED_COUNTER_VARIANTS)return;
   const previous=packets[packets.length-1],context={rootAction:action,rootHandler:handler,chainPackets:clone(packets),executionContext:first.executionContext};
   for(const provider of responses.values()){
    if(typeof provider.enumerateCounter!=='function'||typeof provider.prepareCounter!=='function'||typeof provider.resolveCounter!=='function')continue;
    for(const raw of arr(provider.enumerateCounter(state,previous,context,api))){
     if(out.length>=MAX_REGISTERED_COUNTER_VARIANTS)break;if(!raw||raw.type!==provider.id)continue;
     try{const counter=clone(raw),next=clone(state),prepared=provider.prepareCounter(next,counter,previous,context,api)||{};if(prepared.pass===false)continue;
      const packet=checkedChainPacket(next,prepared.packet,previous.chainLink+1,previous,provider.id),chain=[...counters,counter];
      out.push({...action,counterResponses:chain});visit(next,[...packets,packet],chain);
     }catch(_){}
    }
   }
  }
  visit(first.preview,[first.packet],[]);
 }catch(_){}
 return out;
}
function resolveCounterResponses(st,handler,action,firstPacket,executionContext){
 const controls=arr(action.counterResponses);if(!controls.length)return null;if(controls.length>MAX_REGISTERED_COUNTER_RESPONSES)throw Error('REGISTERED_CHAIN_DEPTH_EXCEEDED');
 const packets=[checkedChainPacket(st,firstPacket,2,null,action.response.type)],prepared=[],events=[],paid=[];
 for(const counter of controls){const provider=responses.get(counter.type),previous=packets[packets.length-1],context={rootAction:action,rootHandler:handler,chainPackets:clone(packets),executionContext};
  if(!provider?.prepareCounter||!provider?.resolveCounter||!provider?.enumerateCounter||!arr(provider.enumerateCounter(st,previous,context,api)).some(x=>same(x,counter)))throw Error('COUNTER_RESPONSE_PRECONDITION_FAILED');
  const activation=provider.prepareCounter(st,counter,previous,context,api)||{};if(activation.pass===false)throw Error(activation.status||'COUNTER_RESPONSE_PREPARATION_REJECTED');
  const packet=checkedChainPacket(st,activation.packet,previous.chainLink+1,previous,provider.id);packets.push(packet);prepared.push({provider,counter,previous,context,packet});paid.push(...arr(activation.paid));events.push(...arr(activation.events));
 }
 const negated=new Set(),resolutions=[];
 for(let at=prepared.length-1;at>=0;at--){const link=prepared[at];if(negated.has(link.packet.chainLink)){resolutions.push({type:'REGISTERED_CHAIN_LINK_RESOLVED',chainLink:link.packet.chainLink,providerId:link.provider.id,activationNegated:true});continue;}
  const result=link.provider.resolveCounter(st,link.counter,link.previous,link.context,api)||{};if(result.pass===false)throw Error(result.status||'COUNTER_RESPONSE_RESOLUTION_REJECTED');
  if(result.negateActivation===true)negated.add(link.previous.chainLink);resolutions.push({type:'REGISTERED_CHAIN_LINK_RESOLVED',chainLink:link.packet.chainLink,providerId:link.provider.id,activationNegated:false,negatesChainLink:result.negateActivation===true?link.previous.chainLink:null},...arr(result.events));paid.push(...arr(result.paid));
 }
 resolutions.push({type:'REGISTERED_CHAIN_LINK_RESOLVED',chainLink:2,providerId:packets[0].providerId,activationNegated:negated.has(2)});
 return{firstResponseNegated:negated.has(2),packets,paid,activationEvents:events,resolutionEvents:resolutions,cleanup(){const resultEvents=[],resultPaid=[];for(const link of prepared){const value=link.provider.cleanupCounter?.(st,link.counter,link.previous,link.context,api)||{};if(value.pass===false)throw Error(value.status||'COUNTER_RESPONSE_CLEANUP_REJECTED');resultEvents.push(...arr(value.events));resultPaid.push(...arr(value.paid));}return{events:resultEvents,paid:resultPaid};}};
}
function spellWindow(st,action){
 if(action.type==='DUEL_SET_SPELL_TRAP')return{allowed:true,column:null,negated:false};
 const handler=handlers.get(action.type);
 if(handler?.cardActivation==='FIELD_SPELL')return{allowed:FIELD_SPELL_PACKETS.get(handler.type)===Number(handler.activationCardId)&&handler.activationPacket==='SINGLE'&&handler.activationRestriction==='NONE'&&fieldSpellActivationEligible(st,action.sourceUid,handler.activationCardId),column:null,negated:false};
 if(handler?.cardActivation==='NORMAL_TRAP'){
  const source=locate(st,action.sourceUid),column=action.column,allowed=NORMAL_TRAP_PACKETS.get(handler.type)===Number(handler.activationCardId)&&handler.activationPacket==='SINGLE'&&handler.activationRestriction==='NONE'&&handler.spellSpeed===2&&normalTrapActivationEligible(st,action.sourceUid,handler.activationCardId,column);
  const negated=allowed&&st.locks.some(lock=>lock.kind==='IMPERM_COLUMN_NEGATED'&&Number(lock.untilTurn)>=st.turn&&Number(lock.column)===(source.player===0?column:4-column));
  return{allowed,column:Number.isInteger(column)?column:null,negated};
 }
 const source=locate(st,action.sourceUid);if(source?.zone!=='hand'||!(Number(card(source.item).typeBits)&2)||(Number(card(source.item).typeBits)&0x80000))return{allowed:true,column:null,negated:false};const occupied=new Set(st.zones[source.player].spelltrap.filter(x=>!x.fieldSpell).map(x=>x.zoneIndex)),free=[0,1,2,3,4].filter(i=>!occupied.has(i));if(!free.length)return{allowed:false};const locks=st.locks.filter(l=>l.kind==='IMPERM_COLUMN_NEGATED'&&Number(l.untilTurn)>=st.turn),negated=i=>locks.some(l=>Number(l.column)===(source.player===0?i:4-i));const column=free.find(i=>!negated(i))??free[0];return{allowed:true,column,negated:negated(column)};
}
function prepareNormalSpell(st,handler,action,column){
 if(handler.cardActivation!=='NORMAL_SPELL')return null;const source=locate(st,action.sourceUid);
 if(handler.activationPacket!=='SINGLE'||source?.zone!=='hand'||baseId(source.item)!==handler.activationCardId||Number(card(source.item).typeBits)!==2||!Number.isInteger(column))throw Error('REGISTERED_NORMAL_SPELL_ACTIVATION_REQUIRED');
 const packet={kind:'NORMAL_SPELL_CARD_ACTIVATION',sourceUid:action.sourceUid,cardId:baseId(source.item),player:source.player,originZone:'hand',activationZone:'spelltrap',column};move(st,action.sourceUid,'spelltrap',{player:source.player,faceUp:true,zoneIndex:column});return packet;
}
// Only the two registered Normal Trap cards use this transport. Set cards
// keep their physical column. Impermanence alone has the hand exception,
// requiring an empty controlled field and an explicitly chosen free column.
function normalTrapActivationEligible(st,sourceUid,expectedCardId,column){
 const source=locate(st,sourceUid),expected=Number(expectedCardId);
 if(!source||![0,1].includes(source.player)||!NORMAL_TRAP_IDS.has(expected)||baseId(source.item)!==expected||Number(card(source.item).typeBits)!==4||source.item.leaveFieldRedirect||!Number.isInteger(column)||column<0||column>4)return false;
 if(source.zone==='hand')return expected===10045474&&st.zones[source.player].monster.length===0&&st.zones[source.player].spelltrap.length===0;
 return source.zone==='spelltrap'&&source.item.faceUp===false&&source.item.fieldSpell!==true&&source.item.zoneIndex===column&&Number.isInteger(source.item.setTurn)&&source.item.setTurn>=0&&source.item.setTurn<st.turn;
}
function prepareNormalTrap(st,handler,action,column){
 if(handler.cardActivation!=='NORMAL_TRAP')return null;
 const expected=NORMAL_TRAP_PACKETS.get(handler.type);
 if(expected!==Number(handler.activationCardId)||handler.activationPacket!=='SINGLE'||handler.activationRestriction!=='NONE'||handler.spellSpeed!==2||!normalTrapActivationEligible(st,action.sourceUid,expected,column))throw Error('REGISTERED_NORMAL_TRAP_ACTIVATION_REQUIRED');
 const source=locate(st,action.sourceUid),target=locate(st,action.targetUid),fromSet=source.zone==='spelltrap',packet={kind:'NORMAL_TRAP_CARD_ACTIVATION',sourceUid:action.sourceUid,cardId:expected,player:source.player,originZone:source.zone,activationZone:'spelltrap',column,fromSet,setTurn:fromSet?source.item.setTurn:null,spellSpeed:2,targetUid:action.targetUid||null,targetPlayer:target?.player??null};
 if(fromSet){source.item.faceUp=true;source.item.position='FACE_UP';delete source.item.sparkProtection;}
 else move(st,action.sourceUid,'spelltrap',{player:source.player,faceUp:true,zoneIndex:column});
 return packet;
}
// Only these two reviewed card activations use the Field Zone contract. A
// previous Field Spell is sent by the placement rule before responses, even
// when the new activation is later negated; this is neither a cost nor a
// destruction and never uses field destruction protection/replacement.
function fieldSpellActivationEligible(st,sourceUid,expectedCardId){
 const source=locate(st,sourceUid),expected=Number(expectedCardId);
 if(source?.player!==0||source.zone!=='hand'||!FIELD_SPELL_IDS.has(expected)||baseId(source.item)!==expected||Number(card(source.item).typeBits)!==0x80002)return false;
 const previous=st.zones[source.player].spelltrap.filter(x=>x.fieldSpell===true);
 return previous.length<=1&&previous.every(x=>FIELD_SPELL_IDS.has(baseId(x))&&Number(card(x).typeBits)===0x80002&&typeof x.faceUp==='boolean'&&!x.leaveFieldRedirect);
}
function prepareFieldSpell(st,handler,action){
 if(handler.cardActivation!=='FIELD_SPELL')return null;
 const expected=FIELD_SPELL_PACKETS.get(handler.type);
 if(expected!==Number(handler.activationCardId)||handler.activationPacket!=='SINGLE'||handler.activationRestriction!=='NONE'||!fieldSpellActivationEligible(st,action.sourceUid,expected))throw Error('REGISTERED_FIELD_SPELL_ACTIVATION_REQUIRED');
 const source=locate(st,action.sourceUid),player=source.player,replaced=[];
 for(const old of [...st.zones[player].spelltrap.filter(x=>x.fieldSpell===true)]){
  const record={uid:old.uid,cardId:baseId(old),from:'spelltrap',to:'gy',faceUp:old.faceUp};
  move(st,old.uid,'gy');if(locate(st,old.uid)?.zone!=='gy')throw Error('FIELD_SPELL_RULE_REPLACEMENT_DESTINATION_INVALID');replaced.push(record);
 }
 move(st,action.sourceUid,'spelltrap',{player,faceUp:true});
 return{kind:'FIELD_SPELL_CARD_ACTIVATION',sourceUid:action.sourceUid,cardId:expected,player,originZone:'hand',activationZone:'spelltrap',fieldSpell:true,column:null,replaced};
}
// Family handlers currently own player-zero inventories explicitly. Their
// ordinary Main Phase actions work in both Main Phases; DUEL handlers declare
// their own actors and timing instead of mirroring a hard-coded inventory.
function handlerEnabled(st,handler){if(handler.scope==='DUEL')return st.context.duelMode===true;if(handler.type==='DECLINE_OPTIONAL_TRIGGER')return ['DRAW','STANDBY','MAIN 1','BATTLE','MAIN 2','END'].includes(st.phase)&&arr(st.pendingTriggers).some(t=>!t.mandatory);const phases=Array.isArray(handler.window?.phases)?handler.window.phases:['MAIN 1','MAIN 2'],actor=handler.window?.actor||'SELF';return phases.includes(st.phase)&&(actor==='ANY'||actor==='SELF'&&st.activePlayer===0);}
function enumerationStatus(st){const reports=[];try{validateState(st);for(const handler of handlers.values()){if(!handlerEnabled(st,handler)||typeof handler.enumerationStatus!=='function')continue;const report=handler.enumerationStatus(st,api)||{};reports.push({...clone(report),handler:handler.type});}return{complete:reports.every(x=>x.complete!==false),reports};}catch(error){return{complete:false,reports,issues:[String(error.message||error)]};}}
function enumerate(st){try{validateState(st);if(st.duelEnded)return[];const out=[];for(const handler of handlers.values()){if(!handlerEnabled(st,handler))continue;for(const action of arr(handler.enumerate(st,api))){if(action?.type!==handler.type)throw Error('HANDLER_ACTION_TYPE_MISMATCH');if(!spellWindow(st,action).allowed)continue;const target=action.targetUid?locate(st,action.targetUid):null;if(target?.zone==='monster'&&target.item.faceUp&&Number(target.item.effectTargetImmuneUntilTurn)>=st.turn&&handler.type!=='DUEL_ATTACK'&&handler.nonTargeting!==true)continue;if(!choiceAllowed(st,action))continue;for(const variant of responseOptions(st,handler,action))if(choiceAllowed(st,variant))out.push(variant);}}return out;}catch(_){return[];}}
const fieldEffects=new Set(['ALEISTER_SEARCH','MOYE_TOKEN','CHIXIAO_SEARCH','LUBELLION_FUSION_MIRRORJADE','SAGE_SEARCH_LIGHT_TUNER','SPIRIT_SEARCH_MAUSOLEUM','SPIRIT_TRIBUTE_BLUE_EYES']);
function execute(before,requested){try{
 validateState(before);const action=controls(requested);if(['SALAMANGREAT_WOLF_RECOVER_FIRE','SALAMANGREAT_WOLF_RECOVER_ST'].includes(action.type)&&action.targetUid!==undefined){if(action.selectionUid!==undefined&&action.selectionUid!==action.targetUid)return{pass:false,status:'ACTION_PRECONDITION_FAILED'};action.selectionUid=action.targetUid;}if(['SALAMANGREAT_WOLF_RECOVER_FIRE','SALAMANGREAT_WOLF_RECOVER_ST'].includes(action.type)&&action.selectionUid!==undefined&&action.targetUid===undefined)action.targetUid=action.selectionUid;if(['SALAMANGREAT_WOLF_RECOVER_FIRE','SALAMANGREAT_WOLF_RECOVER_ST'].includes(action.type)){if(action.nonTargeting!==undefined&&action.nonTargeting!==true||action.selectionAtResolution!==undefined&&action.selectionAtResolution!==true)return{pass:false,status:'ACTION_PRECONDITION_FAILED'};action.nonTargeting=true;action.selectionAtResolution=true;}const handler=handlers.get(action.type);if(!handler||!handlerEnabled(before,handler))return{pass:false,status:'ACTION_NOT_SUPPORTED'};const direct=typeof handler.acceptsRequestedAction==='function'&&!action.response&&!action.responseUid&&!action.counterResponses;if(direct){if(handler.acceptsRequestedAction(before,clone(action),api)!==true||!spellWindow(before,action).allowed||!choiceAllowed(before,action))return{pass:false,status:'ACTION_PRECONDITION_FAILED'};const target=action.targetUid?locate(before,action.targetUid):null;if(target?.zone==='monster'&&target.item.faceUp&&Number(target.item.effectTargetImmuneUntilTurn)>=before.turn&&handler.type!=='DUEL_ATTACK'&&handler.nonTargeting!==true)return{pass:false,status:'ACTION_PRECONDITION_FAILED'};}else if(!enumerate(before).some(a=>same(a,action)))return{pass:false,status:'ACTION_PRECONDITION_FAILED'};
 const original=inventory(before),after=clone(before),start=after.events.length,activationSource=locate(before,action.sourceUid),activationOrigin=activationSource?{sourceUid:action.sourceUid,player:activationSource.player,zone:activationSource.zone,handler:handler.type,registeredForGyNegation:handler.gyActivationNegatable===true,restriction:handler.activationRestriction||null,packet:handler.activationPacket||null,cardActivation:handler.cardActivation||null}:null;let response=null,customResponse=null;
 const spell=spellWindow(before,action);if(!spell.allowed)throw Error('NO_SPELL_TRAP_ACTIVATION_ZONE');const normalSpellActivation=prepareNormalSpell(after,handler,action,spell.column),fieldSpellActivation=prepareFieldSpell(after,handler,action),normalTrapActivation=prepareNormalTrap(after,handler,action,spell.column),executionContext={activationOrigin,normalSpellActivation,fieldSpellActivation,normalTrapActivation};
 if(action.responseUid){const responder=1-actorOf(after,action);if(!(typeof handler.ashable==='function'?handler.ashable(before,action):handler.ashable)||used(after,'ASH:'+responder))throw Error('ASH_WINDOW_INVALID');const hit=locate(after,action.responseUid);if(hit?.player!==responder||hit.zone!=='hand'||baseId(hit.item)!==IDS.ASH)throw Error('ASH_PHYSICAL_COST_INVALID');move(after,action.responseUid,'gy',{player:responder});markUsed(after,'ASH:'+responder);response={type:'ASH_NEGATE_EFFECT',uid:action.responseUid,player:responder,cost:{kind:'DISCARD',uid:action.responseUid,to:'gy',player:responder},chainLink:Number(handler.ashChainLink)||2};}
 if(action.response){if(response)throw Error('MULTIPLE_RESPONSE_CHANNELS_UNSUPPORTED');const provider=responses.get(action.response.type);if(!provider)throw Error('RESPONSE_PROVIDER_UNKNOWN');customResponse=provider.apply(after,action,handler,api,executionContext)||{};if(customResponse.pass===false)throw Error(customResponse.status||'RESPONSE_REJECTED');}
 let registeredChain=null;if(action.counterResponses){const provider=responses.get(action.response?.type);if(!provider?.chainPacket)throw Error('NESTED_RESPONSE_PACKET_UNSUPPORTED');registeredChain=resolveCounterResponses(after,handler,action,provider.chainPacket(before,action,handler,api),executionContext);}
 const responseActivationNegation=registeredChain?.firstResponseNegated?responses.get(action.response.type)?.onActivationNegated?.(after,action,handler,api,executionContext)||null:null;
 const effectiveCustomResponse=registeredChain?.firstResponseNegated?null:customResponse;
 const source=locate(before,action.sourceUid),inherentNegation=(handler.monsterEffect===true||handler.fieldMonsterEffect===true||fieldEffects.has(handler.type))&&source?.zone==='monster'&&source.item.effectsNegated===true;
 const effectNegated=!!response||effectiveCustomResponse?.negateEffect===true||inherentNegation||spell.negated,activationNegated=effectiveCustomResponse?.negateActivation===true;
 const outcome=handler.apply(after,{...action,ashNegated:!!response,effectNegated,activationNegated,...(normalTrapActivation?{normalTrapActivation:clone(normalTrapActivation)}:{})},api)||{};if(outcome.pass===false)return{pass:false,status:outcome.status||'TRANSITION_REJECTED',issues:outcome.issues||[]};
 let postResponse=null;if(action.response&&!registeredChain?.firstResponseNegated)postResponse=responses.get(action.response.type)?.postApply?.(after,action,handler,api,executionContext)||null;const negatedResponseCleanup=registeredChain?.firstResponseNegated?responses.get(action.response.type)?.cleanupNegated?.(after,action,handler,api,executionContext)||null:null,counterCleanup=registeredChain?.cleanup()||null;
 const spellCleanup=[];if(normalSpellActivation){const live=locate(after,action.sourceUid);if(live?.zone==='spelltrap'&&live.player===normalSpellActivation.player){move(after,action.sourceUid,'gy');spellCleanup.push({type:'NORMAL_SPELL_RESOLUTION_CLEANUP',uid:action.sourceUid,player:normalSpellActivation.player,from:'spelltrap',to:'gy'});}else if(live?.zone!=='banished'&&!(live?.zone==='gy'&&effectiveCustomResponse?.negateActivation===true&&arr(postResponse?.events).some(event=>event.type==='DESTROYED_BY_EFFECT'&&event.uid===action.sourceUid&&event.from==='spelltrap')))throw Error('NORMAL_SPELL_PACKET_CLEANUP_LOCATION_INVALID');}
 if(normalTrapActivation){const live=locate(after,action.sourceUid),trap=normalTrapActivation;
  if(live?.zone==='spelltrap'&&live.player===trap.player&&baseId(live.item)===trap.cardId&&live.item.faceUp===true&&live.item.fieldSpell!==true&&live.item.zoneIndex===trap.column){move(after,action.sourceUid,'gy');if(locate(after,action.sourceUid)?.zone!=='gy')throw Error('NORMAL_TRAP_CLEANUP_DESTINATION_INVALID');spellCleanup.push({type:'NORMAL_TRAP_RESOLUTION_CLEANUP',uid:action.sourceUid,player:trap.player,from:'spelltrap',to:'gy'});}
  else if(live?.player!==trap.player||baseId(live.item)!==trap.cardId||!activationNegated||live.zone!=='banished'&&!(live.zone==='gy'&&arr(postResponse?.events).some(event=>event.type==='DESTROYED_BY_EFFECT'&&event.uid===action.sourceUid&&event.from==='spelltrap')))throw Error('NORMAL_TRAP_PACKET_CLEANUP_LOCATION_INVALID');
 }
 if(fieldSpellActivation){const live=locate(after,action.sourceUid),field=fieldSpellActivation;
  if(activationNegated){if(!['gy','banished'].includes(live?.zone)||live?.player!==field.player)throw Error('NEGATED_FIELD_SPELL_PACKET_CLEANUP_LOCATION_INVALID');}
  else if(live?.player!==field.player||live.zone!=='spelltrap'||live.item.faceUp!==true||live.item.fieldSpell!==true||live.item.zoneIndex!==undefined||baseId(live.item)!==field.cardId)throw Error('FIELD_SPELL_PACKET_RESOLUTION_LOCATION_INVALID');
 }
 const helperEvents=after.events.splice(start);after.events.push(...(normalSpellActivation?[{type:'NORMAL_SPELL_CARD_ACTIVATION',...normalSpellActivation}]:[]),...(fieldSpellActivation?[...fieldSpellActivation.replaced.map(old=>({type:'REPLACE_FIELD_SPELL',...old,player:fieldSpellActivation.player,replacedByUid:fieldSpellActivation.sourceUid,reason:'FIELD_ZONE_RULE_NOT_DESTRUCTION',destroyed:false,cost:false})),{type:'FIELD_SPELL_CARD_ACTIVATION',...fieldSpellActivation}]:[]),...(normalTrapActivation?[{type:'NORMAL_TRAP_CARD_ACTIVATION',...normalTrapActivation}]:[]),...(outcome.activationEvents||[{type:'ACTIVATE_ACTION',actionType:action.type,sourceUid:action.sourceUid}]),...(registeredChain?[{type:'REGISTERED_RESPONSE_CHAIN_CREATED',scope:'ALTERNATING_REGISTERED_IMMEDIATE_RESPONSE_PACKETS',rootActionType:action.type,packets:clone(registeredChain.packets)},{type:'REGISTERED_CHAIN_LINK_ACTIVATED',...registeredChain.packets[0]},...registeredChain.activationEvents,...registeredChain.resolutionEvents]:[]),...arr(responseActivationNegation?.events),...(response?[response]:[]),...arr(effectiveCustomResponse?.events),...helperEvents,...arr(outcome.events),...arr(postResponse?.events),...arr(negatedResponseCleanup?.events),...arr(counterCleanup?.events),...spellCleanup);
 // A bounded packet may defer its physical departures until responses and
 // their cleanup have completed. Capture helper events separately: appending
 // them to the earlier helper batch would put departures before the effect.
 const resolutionStart=after.events.length,postResolution=handler.afterResolution?.(after,{...action,effectNegated,activationNegated},api,executionContext)||null;if(postResolution?.pass===false)throw Error(postResolution.status||'AFTER_RESOLUTION_REJECTED');const resolutionHelpers=after.events.splice(resolutionStart);after.events.push(...resolutionHelpers,...arr(postResolution?.events));
 refreshContinuous(after);hook('refresh',after);hook('validateTransition',before,after,action);validateState(after);if(inventory(after)!==original)throw Error('PHYSICAL_COPY_CONSERVATION_FAILED');
 const paid=[...arr(outcome.paid),...(response?[response.cost]:[]),...arr(customResponse?.paid),...arr(registeredChain?.paid),...arr(responseActivationNegation?.paid),...arr(postResponse?.paid),...arr(negatedResponseCleanup?.paid),...arr(counterCleanup?.paid),...arr(postResolution?.paid)],events=after.events.slice(start),record={...action,before:clone(before),after:clone(after),paid,events,proof:{scope:VERSION,copiesConserved:true,opponentPolicy:after.context.opponentPolicy,negatedByAsh:!!response,effectNegated,activationNegated,activationOrigin,normalSpellActivation,fieldSpellActivation,normalTrapActivation,activationColumn:spell.column,responseType:action.response?.type||(response?'ASH':null),handler:handler.type,...(registeredChain?{registeredResponseChain:{scope:'ALTERNATING_REGISTERED_IMMEDIATE_RESPONSE_PACKETS',packets:clone(registeredChain.packets),resolutions:clone(registeredChain.resolutionEvents),firstResponseNegated:registeredChain.firstResponseNegated,maximumCounterResponses:MAX_REGISTERED_COUNTER_RESPONSES,generalPriorityVerified:false}}:{})}};
 return{pass:true,status:response?'EFFECT_NEGATED_BY_EXPLICIT_ASH':customResponse?'RESPONSE_RESOLVED':'SUPPORTED_TRANSITION_VERIFIED',after,action:record};
 }catch(e){return{pass:false,status:'TRANSITION_INVALID',issues:[String(e?.message||e)]};}}
function witnesses(st){validateState(st);const interruptions=[];for(const x of st.zones[0].monster){if(!x.faceUp||x.effectsNegated||!profileSupported(x))continue;
 if(baseId(x)===IDS.MECHABA&&!used(st,'MECHABA_NEGATE:'+x.uid)){const groups={MONSTER:[],SPELL:[],TRAP:[]},provider=responses.get('MECHABA'),modeledTypes=provider?.modeledCardTypes||['MONSTER'];for(const h of st.zones[0].hand.filter(item=>profileSupported(item,{passive:true}))){const b=Number(card(h).typeBits),type=b&1?'MONSTER':b&2?'SPELL':'TRAP';if(modeledTypes.includes(type)&&(!provider?.costEligible||provider.costEligible(h)))groups[type].push(h.uid);}const types=Object.keys(groups).filter(k=>groups[k].length);interruptions.push({uid:x.uid,kind:'ACTIVATION_NEGATE_AND_BANISH',effectId:'MECHABA_NEGATE',available:types.length>0,requirementsMet:types.length>0,sourceZone:'monster',window:'CONDITIONAL_OPPONENT_ACTIVATION',capacityOnly:true,conditions:['Requires a registered future opponent activation and a matching admitted physical hand cost; capacity is not an executed response.'],maximumUses:1,sharedBudgetKey:'MECHABA_NEGATE:'+x.uid,availableTypes:types,modeledCardTypes:modeledTypes,costWitnesses:groups,condition:'Registered field/hand/GY monster-effect packet or an admitted Normal/Field Spell or one of the two registered Normal Trap card activations; not an already executed interruption.'});}
 if(baseId(x)===IDS.CHIXIAO&&!used(st,'CHIXIAO_EFFECT')){const costs=[...st.zones[0].hand,...st.zones[0].gy].filter(c=>profileSupported(c,{passive:true})&&(isSwordsoul(c)||Number(card(c).race)===0x800000));interruptions.push({uid:x.uid,kind:'EFFECT_NEGATE',effectId:'CHIXIAO_NEGATE',available:costs.length>0,requirementsMet:costs.length>0,sourceZone:'monster',window:'CONDITIONAL_OPPONENT_ACTIVATION',capacityOnly:true,conditions:['Requires a registered future opponent activation and a matching admitted physical hand cost; capacity is not an executed response.'],maximumUses:1,sharedBudgetKey:'CHIXIAO_EFFECT',costWitnesses:costs.map(c=>c.uid),condition:'Requires another Effect Monster as target; Swordsoul search and negate cannot both be used in the same turn.'});}}
 const extensions=[...lifecycles.values()].map(e=>e.witnesses?.(st,api)).filter(Boolean);for(const e of extensions)interruptions.push(...arr(e.interruptions).filter(witness=>[...referencedItems(st,witness)].every(([uid,item])=>profileSupported(item,{passive:uid!==(witness.sourceUid||witness.uid)}))));
 const spiritLocks=st.zones.flatMap((z,player)=>arr(z.monster).filter(x=>baseId(x)===42097666).map(x=>({kind:'DRAGON_ONLY',sourceUid:x.uid,sourceCardId:42097666,appliesToPlayer:player,ownerPlayer:x.ownerPlayer,active:x.faceUp===true&&x.effectsNegated!==true,continuous:true,until:'WHILE_SOURCE_FACE_UP_AND_EFFECTS_ACTIVE',description:'Solo Invocaciones Especiales de Dragón mientras controlas a Spirit boca arriba con sus efectos activos.'})));
 return{interruptions,extensionEvidence:extensions,interruptionCoverageComplete:false,recoveryCoverageComplete:false,lockCoverageComplete:true,payments:[],locks:st.locks.filter(l=>l.kind!=='DRAGON_ONLY').map(l=>({...clone(l),active:!!(l.wholeTurn||l.kind==='FUSION_ONLY'||locate(st,l.sourceUid)?.zone==='monster'),appliesToPlayer:l.appliesToPlayer??l.player??locate(st,l.sourceUid)?.player??0,until:l.wholeTurn||l.kind==='FUSION_ONLY'?'END_OF_THIS_TURN':'WHILE_SOURCE_FACE_UP',description:l.description||(l.kind==='SALAMANGREAT_WOLF_NAME_LOCK'?'No puedes Invocar de Modo Normal o Especial ni Colocar monstruos del nombre recuperado durante este turno.':l.kind==='FUSION_ONLY'?'Solo Invocaciones de Fusión desde el Extra durante el plazo del efecto.':l.kind==='SYNCHRO_ONLY'?'Solo Synchro desde el Extra mientras controlas este Token.':'Solo Invocaciones Especiales de Dragón mientras Spirit permanece boca arriba.')})).concat(spiritLocks),recovery:st.zones[0].hand.filter(x=>baseId(x)===IDS.ALEISTER&&profileSupported(x)).map(x=>({uid:x.uid,kind:'RETURNED_OR_AVAILABLE_ALEISTER',sourceZone:'hand'}))};}
function replay(line,options={}){try{const deck=options.deck||W.deckState||line.before?.provenance?.deck;if(!deck||deckFingerprint(deck)!==line.deckFingerprint)return{pass:false,status:'DECK_FINGERPRINT_MISMATCH'};const p=line.before?.provenance;if(!p)return{pass:false,status:'OPENING_PROVENANCE_REQUIRED'};const initial=createState({deck,openingIds:p.openingIds,remainingDeckIds:p.remainingDeckIds,opponentDeck:p.opponentDeck,opponentOpeningIds:p.opponentOpeningIds,opponentRemainingDeckIds:p.opponentRemainingDeckIds,setup:p.setup||undefined,context:line.context||line.before.context});if(!same(initial,line.before))return{pass:false,status:'OPENING_STATE_MISMATCH'};
 let state=initial;const payments=[];for(let i=0;i<arr(line.actions).length;i++){const a=line.actions[i];if(!same(a.before,state))return{pass:false,status:'BEFORE_STATE_MISMATCH',step:i};const result=execute(state,a);if(!result.pass||!same(result.after,a.after)||!same(result.action.paid,a.paid)||!same(result.action.events,a.events)||!same(result.action.proof,a.proof))return{pass:false,status:'TRANSITION_REPLAY_FAILED',step:i};payments.push(...result.action.paid);state=result.after;}
 if(!line.actions?.length||!same(state,line.after||line.state)||(line.after&&line.state&&!same(line.after,line.state)))return{pass:false,status:'FINAL_STATE_MISMATCH'};return{pass:true,status:'SUPPORTED_ARCHETYPE_REPLAY_VALID',steps:line.actions.length,deckFingerprint:line.deckFingerprint,witnesses:{...witnesses(state),payments},scope:VERSION,certified:false,globalOptimalityProven:false};
 }catch(e){return{pass:false,status:'REPLAY_INVALID',issues:[String(e?.message||e)]};}}
function key(st){const state={...st};delete state.events;delete state.provenance;delete state.context;state.zones=st.zones.map(player=>Object.fromEntries(ZONES.map(z=>[z,player[z].map(x=>({...x,card:{id:Number(card(x).id),alias:Number(card(x).alias)||0}}))])));return stable(state);}

function outcomeKey(st){
 const view=(x,z,p)=>{const soft=Object.keys(st.used).filter(k=>st.used[k]&&k.endsWith(':'+x.uid)).map(k=>k.slice(0,-x.uid.length)).sort();return{cardId:baseId(x),ownerPlayer:x.ownerPlayer,overlayHostUid:x.overlayHostUid??null,extraFaceUp:x.extraFaceUp===true,pendulumZone:x.pendulumZone===true,pendulumScale:x.pendulumScale??null,faceUp:x.faceUp??null,position:x.position??null,zoneIndex:['monster','spelltrap'].includes(z)?x.zoneIndex:null,fieldSpell:!!x.fieldSpell,setTurn:x.setTurn??null,effectsNegated:!!x.effectsNegated,currentAtk:x.currentAtk??null,currentDef:x.currentDef??null,temporaryModifiers:x.temporaryModifiers||[],summonTurn:x.summonTurn??null,sentToGyTurn:x.sentToGyTurn??null,leaveFieldRedirect:x.leaveFieldRedirect||null,summonType:x.summonType??null,summonOriginZone:x.summonOriginZone??null,properlySummoned:x.properlySummoned??null,properSummonType:x.properSummonType??null,declaredSummonType:x.declaredSummonType??null,reincarnated:!!x.reincarnated,destroyAtEndPhaseTurn:x.destroyAtEndPhaseTurn??null,destroyEffectOwner:x.destroyEffectOwner??null,effectTargetImmuneUntilTurn:x.effectTargetImmuneUntilTurn??null,effectDestructionImmuneUntilTurn:x.effectDestructionImmuneUntilTurn??null,sparkProtection:x.sparkProtection?{kind:x.sparkProtection.kind,turn:x.sparkProtection.turn,remaining:x.sparkProtection.remaining}:null,mirrorjadeUnavailableTurn:x.mirrorjadeUnavailableTurn??null,cannotAttackTurn:x.cannotAttackTurn??null,lastPositionChangeTurn:x.lastPositionChangeTurn??null,negationUntilTurn:x.negationUntilTurn??x.negatedUntilTurn??x.effectsNegatedUntilTurn??null,token:!!x.token,softUsed:soft};};
 return stable({turn:st.turn,activePlayer:st.activePlayer,phase:st.phase,duel:st.duel||null,delayedEffects:st.delayedEffects||null,responseWindows:st.responseWindows||null,drollWindows:st.drollWindows||null,drollWindow:st.drollWindow||null,zones:st.zones.map((player,p)=>Object.fromEntries(ZONES.map(z=>{const cards=player[z].map(x=>view(x,z,p));if(z!=='deck'||!st.deckOrderKnown[p])cards.sort((a,b)=>stable(a).localeCompare(stable(b)));return[z,cards]}))),normal:st.normalSummonAvailable,used:Object.keys(st.used).filter(k=>st.used[k]&&!k.includes('P0:')&&!k.includes('P1:')&&!k.includes('TOKEN:')).sort(),locks:st.locks.filter(l=>l.wholeTurn||l.kind==='FUSION_ONLY'||!l.sourceUid||locate(st,l.sourceUid)?.zone==='monster').map(l=>({...l,sourceUid:undefined,sourceCardId:l.sourceUid&&locate(st,l.sourceUid)?baseId(locate(st,l.sourceUid).item):null})).sort((a,b)=>stable(a).localeCompare(stable(b))),extraHistory:st.extraHistory,deckOrderKnown:st.deckOrderKnown,lp:st.lp});
}
function objective(st){const w=witnesses(st),available=w.interruptions.filter(x=>(x.player===undefined||x.player===0)&&x.available&&x.requirementsMet);return{availableInterruptions:available.reduce((n,x)=>n+(x.maximumUses||1),0),handResources:st.zones[0].hand.length,knownFieldAtk:st.zones[0].monster.reduce((n,x)=>n+(x.faceUp?Math.max(0,Number(x.currentAtk??card(x).atk)||0):0),0),fieldMonsters:st.zones[0].monster.length,pendingTriggers:st.pendingTriggers.length};}
async function search(initial,options={}){
 let replayPrefix=null;const prefixInvalid=()=>({pass:false,status:'SEARCH_REPLAY_PREFIX_INVALID',lines:[],candidates:[],candidateCount:0,certified:false,globalOptimalityProven:false});
 if(options.replayPrefix!==undefined){try{replayPrefix=clone(options.replayPrefix);}catch(_){return prefixInvalid();}if(!replayPrefix||typeof replayPrefix!=='object'||Array.isArray(replayPrefix)||!Array.isArray(replayPrefix.actions)||!replayPrefix.actions.length||replayPrefix.deckFingerprint!==initial.deckFingerprint||!same(replayPrefix.context,initial.context)||!same(replayPrefix.after||replayPrefix.state,initial)||!replay(replayPrefix,{deck:initial.provenance?.deck}).pass)return prefixInvalid();}
 const started=Date.now(),maxTurns=Math.max(1,Math.min(5,Number(options.maxTurns)||1)),maxDepth=Math.max(1,Math.min(40,Number(options.maxDepth)||8)),maxStates=Math.max(20,Math.min(5000,Number(options.maxStates)||800)),maxMs=Math.max(50,Math.min(30000,Number(options.maxMs)||3500));
 let expanded=0,truncated=false,depthLimitReached=false,turnLimitReached=false,depthCutoffStates=0,turnCutoffTransitions=0,queue=[{state:clone(initial),actions:[]}],seen=new Set([key(initial)]),finals=new Map();const activeFingerprint=initial.deckFingerprint,budgetReasons=[];
 const limits={maxDepth,maxStates,maxMs,maxTurns},coverage=()=>({depthLimitReached,turnLimitReached,depthCutoffStates,turnCutoffTransitions,budgetReasons:[...budgetReasons],horizonComplete:!truncated,enumerationComplete:!truncated&&!depthLimitReached&&!turnLimitReached,globalEnumerationComplete:false,completenessScope:'REGISTERED_TRANSITIONS_WITHIN_DECLARED_HORIZON',limits});
 const staleContext=()=>{try{validateContext(initial?.context);return null;}catch(error){return{pass:false,status:'STALE_DECK_CANCELLED',issues:[String(error?.message||error)],lines:[],candidates:[],candidateCount:0,...coverage(),horizonComplete:false,enumerationComplete:false};}};
 while(queue.length){
  const stale=staleContext();if(stale)return stale;
  if(options.signal?.aborted||options.shouldCancel?.())return{pass:false,status:'CANCELLED',lines:[],candidates:[],candidateCount:0,...coverage(),horizonComplete:false,enumerationComplete:false};
  if(options.checkCurrentDeck!==false&&W.deckState&&(deckFingerprint(W.deckState)!==activeFingerprint||W.YGOAlpha973?.activeFormatKey?.()&&String(W.YGOAlpha973.activeFormatKey()).toLowerCase()!=='tcg'||initial.context.banlistVersion!==(W.BANLIST_PROFILES?.tcg?.date||null)||initial.context.formatContextVersion!==(W.YGOUIState?.contextVersion??0)||initial.context.banlistIdentity!==stable(W.BANLIST_PROFILES?.tcg?.data||[])))return{pass:false,status:'STALE_DECK_CANCELLED',lines:[],candidates:[],candidateCount:0,...coverage(),horizonComplete:false,enumerationComplete:false};
  if(expanded>=maxStates||Date.now()-started>=maxMs){truncated=true;if(expanded>=maxStates)budgetReasons.push('STATE_BUDGET');if(Date.now()-started>=maxMs)budgetReasons.push('TIME_BUDGET');break;}
  const node=queue.shift();expanded++;
  if(node.actions.length&&isSettled(node.state)&&(!options.goal||options.goal(node.state)===true)){const finalKey=outcomeKey(node.state),prior=finals.get(finalKey);if(!prior||node.actions.length<prior.actions.length)finals.set(finalKey,node);}
  const actions=enumerate(node.state),enumeration=enumerationStatus(node.state);if(!enumeration.complete){truncated=true;for(const report of enumeration.reports.filter(x=>x.complete===false)){const reason=String(report.reason||'REGISTERED_ACTION_ENUMERATION_LIMIT')+':'+report.handler;if(!budgetReasons.includes(reason))budgetReasons.push(reason);}if(!enumeration.reports.length&&!budgetReasons.includes('ACTION_ENUMERATION_VALIDATION_FAILED'))budgetReasons.push('ACTION_ENUMERATION_VALIDATION_FAILED');}
  if(node.actions.length>=maxDepth){if(actions.length){depthLimitReached=true;depthCutoffStates++;}continue;}
  for(const a of actions){const result=execute(node.state,a);if(!result.pass)continue;if(result.after.turn>=initial.turn+maxTurns){turnLimitReached=true;turnCutoffTransitions++;continue;}const k=key(result.after);if(seen.has(k))continue;seen.add(k);queue.push({state:result.after,actions:[...node.actions,result.action]});}
  if(expanded%8===0){options.onProgress?.({expanded,queued:queue.length,depthLimitReached,turnLimitReached});await new Promise(r=>setTimeout(r,0));}
 }
 const stale=staleContext();if(stale)return stale;
 const ranked=[...finals.values()].sort((a,b)=>{const x=objective(a.state),y=objective(b.state);return y.availableInterruptions-x.availableInterruptions||y.knownFieldAtk-x.knownFieldAtk||y.handResources-x.handResources||a.actions.length-b.actions.length;});
 const lines=ranked.slice(0,5).map((x,i)=>{const line={index:i+1,before:clone(replayPrefix?.before||initial),after:x.state,state:x.state,actions:[...clone(replayPrefix?.actions||[]),...x.actions],deckFingerprint:initial.deckFingerprint,context:initial.context,objective:objective(x.state),scope:VERSION,certified:false,globalOptimalityProven:false};line.replay=replay(line,{deck:initial.provenance.deck});return line;});
 if(lines.some(x=>!x.replay.pass))return{pass:false,status:'FINAL_REPLAY_REJECTED',lines:[],candidates:[],candidateCount:0,...coverage()};
 const stopReasons=[...budgetReasons,...(depthLimitReached?['DEPTH_HORIZON']:[]),...(turnLimitReached?['TURN_HORIZON']:[])];
 return{pass:true,status:lines.length?'SUPPORTED_ARCHETYPE_LINES':'NO_SUPPORTED_COMPLETE_LINES',lines,candidates:lines,candidateCount:lines.length,expanded,truncated,...coverage(),stopReasons,elapsedMs:Date.now()-started,remainingFrontier:queue.length,distinctOutcomeIdentity:'PRINTED_ALIAS_FAMILY_ZONE_RESOURCES_USAGE_AND_LIVE_LOCKS',goalApplied:typeof options.goal==='function',scope:VERSION,certified:false,globalOptimalityProven:false};
}
function playable(st){return !st.pendingTriggers.length;}
function own(st,zone,predicate=()=>true){return st.zones[0][zone].filter(predicate);}
function inMain(st,uid){const h=locate(st,uid);return h?.player===0&&h.zone==='monster'&&h.item.faceUp;}
function safeFusionMaterial(x){const bits=Number(card(x).typeBits);return ((bits&17)===17&&!(bits&0x1000000))||[IDS.ALEISTER,IDS.ARTEMIS,IDS.MOYE,IDS.CHIXIAO,IDS.LONGYUAN,8240199,97268402,68468459,71039903,42097666].includes(baseId(x));}
function isSwordsoul(x){return /swordsoul/i.test(String(card(x).name))||Number(card(x).setcode)===365;}
registerHandler({type:'DECLINE_OPTIONAL_TRIGGER',enumerate:st=>st.pendingTriggers.filter(t=>!t.mandatory).map(t=>({type:'DECLINE_OPTIONAL_TRIGGER',sourceUid:t.sourceUid,triggerKind:t.kind})),apply:(st,a)=>{popTrigger(st,a.triggerKind,a.sourceUid);return{events:[{type:'DECLINE_OPTIONAL_TRIGGER',kind:a.triggerKind,uid:a.sourceUid}]}}});
registerHandler({type:'NORMAL_SUMMON',enumerate:st=>!st.pendingTriggers.length&&st.normalSummonAvailable[0]&&mainRoom(st)?own(st,'hand',x=>{const c=card(x);return Number(c.level)>=1&&Number(c.level)<=4&&(((Number(c.typeBits)&17)===17&&!(Number(c.typeBits)&0x1000000))||[IDS.ALEISTER,IDS.MOYE].includes(baseId(x)));}).map(x=>({type:'NORMAL_SUMMON',sourceUid:x.uid})):[],apply:(st,a)=>{const x=move(st,a.sourceUid,'monster');x.summonType='NORMAL';st.normalSummonAvailable[0]=false;const events=[{type:'NORMAL_SUMMON',uid:x.uid,player:0}];if(baseId(x)===IDS.ALEISTER)queueTrigger(st,'ALEISTER_SEARCH',x.uid);if(baseId(x)===IDS.MOYE)queueTrigger(st,'MOYE_TOKEN',x.uid);return{events};}});
registerHandler({type:'ALEISTER_SEARCH',ashable:true,enumerate:st=>st.pendingTriggers.filter(t=>t.kind==='ALEISTER_SEARCH').flatMap(t=>own(st,'deck',x=>baseId(x)===IDS.INVOCATION).map(x=>({type:'ALEISTER_SEARCH',sourceUid:t.sourceUid,selectionUid:x.uid}))),apply:(st,a)=>{popTrigger(st,'ALEISTER_SEARCH',a.sourceUid);if(a.ashNegated||a.effectNegated||a.activationNegated)return{events:[{type:'ALEISTER_SEARCH_NEGATED',uid:a.sourceUid}]};move(st,a.selectionUid,'hand');shuffle(st);return{events:[{type:'SEARCH',uid:a.selectionUid,sourceUid:a.sourceUid,from:'deck',to:'hand'}]};}});
registerHandler({type:'LINK_ARTEMIS',enumerate:st=>!st.pendingTriggers.length&&!used(st,'ARTEMIS_SPECIAL_SUMMON')&&extraAllowed(st,'LINK',lookup(IDS.ARTEMIS))&&!own(st,'monster',x=>x.zoneIndex===5).length?own(st,'extra',x=>baseId(x)===IDS.ARTEMIS).flatMap(target=>own(st,'monster',x=>x.faceUp&&Number(card(x).race)===2&&Number(card(x).level)>=1&&Number(card(x).level)<=4).map(x=>({type:'LINK_ARTEMIS',sourceUid:target.uid,materialUids:[x.uid]}))):[],apply:(st,a)=>{for(const uid of a.materialUids)move(st,uid,'gy');const x=move(st,a.sourceUid,'monster',{zoneIndex:5});x.summonType='LINK';x.properlySummoned=true;x.properSummonType='LINK';markUsed(st,'ARTEMIS_SPECIAL_SUMMON');st.extraHistory.push('LINK');return{paid:a.materialUids.map(uid=>({kind:'LINK_MATERIAL',uid,to:'gy'})),events:[{type:'LINK_SUMMON',uid:x.uid,materials:a.materialUids}]};}});
registerHandler({type:'INVOCATION_MECHABA',cardActivation:'NORMAL_SPELL',activationCardId:IDS.INVOCATION,activationPacket:'SINGLE',activationRestriction:'NONE',enumerate:st=>{if(st.pendingTriggers.length||!mainRoom(st)||!extraAllowed(st,'FUSION',lookup(IDS.MECHABA)))return[];const result=[];for(const invocation of own(st,'hand',x=>baseId(x)===IDS.INVOCATION))for(const target of own(st,'extra',x=>baseId(x)===IDS.MECHABA)){const pool=['hand','monster','gy'].flatMap(z=>own(st,z,safeFusionMaterial).map(x=>({x,z})));for(const a of pool.filter(p=>baseId(p.x)===IDS.ALEISTER))for(const light of pool.filter(p=>Number(card(p.x).attribute)===16||String(card(p.x).attribute).toUpperCase()==='LUZ'||String(card(p.x).attribute).toUpperCase()==='LIGHT'))if(a.x.uid!==light.x.uid)result.push({type:'INVOCATION_MECHABA',sourceUid:invocation.uid,fusionUid:target.uid,materialUids:[a.x.uid,light.x.uid]});}return result;},apply:(st,a)=>{if(a.effectNegated||a.activationNegated){return{events:[{type:'INVOCATION_EFFECT_NEGATED',uid:a.sourceUid}]};}const paid=[];for(const uid of a.materialUids){const hit=locate(st,uid),to=hit.zone==='hand'?'gy':'banished';move(st,uid,to);paid.push({kind:'FUSION_MATERIAL',uid,from:hit.zone,to});}const fusion=move(st,a.fusionUid,'monster');fusion.summonType='FUSION';fusion.properlySummoned=true;fusion.properSummonType='FUSION';st.extraHistory.push('FUSION');return{paid,events:[{type:'FUSION_SUMMON',uid:fusion.uid,materials:a.materialUids,spellUid:a.sourceUid}]};}});
registerHandler({type:'INVOCATION_RECYCLE',gyActivationNegatable:true,activationPacket:'SINGLE',activationRestriction:'USE',enumerate:st=>!st.pendingTriggers.length&&!used(st,'INVOCATION_RECYCLE')?own(st,'gy',x=>baseId(x)===IDS.INVOCATION).flatMap(x=>own(st,'banished',y=>baseId(y)===IDS.ALEISTER&&!y.faceDown).map(y=>({type:'INVOCATION_RECYCLE',sourceUid:x.uid,targetUid:y.uid}))):[],apply:(st,a)=>{markUsed(st,'INVOCATION_RECYCLE');if(a.effectNegated||a.activationNegated)return{events:[{type:'INVOCATION_RECYCLE_NEGATED',sourceUid:a.sourceUid,targetUid:a.targetUid}]};move(st,a.sourceUid,'deck');shuffle(st);move(st,a.targetUid,'hand');return{events:[{type:'RECOVER',uid:a.targetUid,from:'banished',to:'hand',sourceUid:a.sourceUid}]};}});
registerHandler({type:'MOYE_TOKEN',enumerate:st=>st.pendingTriggers.filter(t=>t.kind==='MOYE_TOKEN'&&inMain(st,t.sourceUid)&&!used(st,'MOYE_TOKEN')&&mainRoom(st)).flatMap(t=>own(st,'hand',x=>isSwordsoul(x)||Number(card(x).race)===0x800000).map(x=>({type:'MOYE_TOKEN',sourceUid:t.sourceUid,revealUid:x.uid}))),apply:(st,a)=>{popTrigger(st,'MOYE_TOKEN',a.sourceUid);markUsed(st,'MOYE_TOKEN');if(a.effectNegated||a.activationNegated)return{paid:[{kind:'REVEAL',uid:a.revealUid,consumed:false}],events:[{type:'MOYE_TOKEN_EFFECT_NEGATED',uid:a.sourceUid}]};const token=addToken(st,0,lookup(IDS.TOKEN),{sourceUid:a.sourceUid});st.locks.push({kind:'SYNCHRO_ONLY',sourceUid:token.uid});return{paid:[{kind:'REVEAL',uid:a.revealUid,consumed:false}],events:[{type:'TOKEN_SUMMON',uid:token.uid,sourceUid:a.sourceUid,revealedUid:a.revealUid}]};}});
registerHandler({type:'SYNCHRO_CHIXIAO',enumerate:st=>!st.pendingTriggers.length&&extraAllowed(st,'SYNCHRO',lookup(IDS.CHIXIAO))?own(st,'extra',x=>baseId(x)===IDS.CHIXIAO).flatMap(target=>own(st,'monster',x=>x.faceUp&&baseId(x)===IDS.MOYE&&Number(card(x).level)===4).flatMap(m=>own(st,'monster',x=>x.faceUp&&x.token&&Number(card(x).level)===4&&Number(card(x).typeBits)&0x1000).map(t=>({type:'SYNCHRO_CHIXIAO',sourceUid:target.uid,materialUids:[m.uid,t.uid]})))):[],apply:(st,a)=>{const moye=a.materialUids.find(uid=>baseId(locate(st,uid).item)===IDS.MOYE);for(const uid of a.materialUids)move(st,uid,'gy');const x=move(st,a.sourceUid,'monster');x.summonType='SYNCHRO';x.properlySummoned=true;x.properSummonType='SYNCHRO';st.extraHistory.push('SYNCHRO');queueTrigger(st,'MOYE_DRAW',moye);queueTrigger(st,'CHIXIAO_SEARCH',x.uid);return{paid:a.materialUids.map(uid=>({kind:'SYNCHRO_MATERIAL',uid,to:st.tokenLedger[uid]?'CEASES_TO_EXIST':'gy'})),events:[{type:'SYNCHRO_SUMMON',uid:x.uid,materials:a.materialUids},{type:'SIMULTANEOUS_OPTIONAL_TRIGGERS',policy:'Supports explicit CL1 Chixiao / CL2 Mo Ye with known draw order, or explicitly declining an optional trigger. Arbitrary SEGOC and unknown post-shuffle order are outside this engine.'}]};}});
registerHandler({type:'MOYE_DRAW',monsterEffect:true,activationZones:['gy'],ashable:true,gyActivationNegatable:true,activationPacket:'SINGLE',activationRestriction:'USE',enumerate:st=>st.pendingTriggers.length===1&&st.pendingTriggers[0].kind==='MOYE_DRAW'&&!used(st,'MOYE_DRAW')&&(st.deckOrderKnown[0]||st.context.opponentPolicy==='ASH_EXPLICIT')?[{type:'MOYE_DRAW',sourceUid:st.pendingTriggers[0].sourceUid}]:[],apply:(st,a)=>{popTrigger(st,'MOYE_DRAW',a.sourceUid);markUsed(st,'MOYE_DRAW');if(a.ashNegated||a.effectNegated||a.activationNegated)return{events:[{type:'DRAW_NEGATED',sourceUid:a.sourceUid}]};const x=draw(st,0,1)[0];return{events:[{type:'MOYE_DRAW',uid:x.uid,sourceUid:a.sourceUid}]};}});
// Chixiao's printed on-Synchro effect chooses add OR face-up banish at
// resolution. Atomic packets retain the old hand payload, with an explicit
// banish witness only for the added branch. The full priority adapter chooses
// its destination later, without exposing an activation target.
const chixiaoHandLocked=(st,player=0)=>st.locks.some(l=>l.kind==='NO_DECK_TO_HAND'&&Number(l.untilTurn)>=st.turn&&(!l.appliesToPlayers||l.appliesToPlayers.includes(player)));
const chixiaoCanBanish=(st,x)=>([IDS.MOYE,IDS.LONGYUAN].includes(baseId(x))||W.YGOSwordsoulBanish?.canObserveBanish?.(st,x)===true)&&!x.token&&!x.cannotBeBanished&&!x.banishImmune&&(st.context.duelMode!==true||W.YGODuelPhases?.fieldCoverage?.(st)?.pass===true);
function chixiaoChoices(st,base,target){return[...(!chixiaoHandLocked(st)?[base]:[]),...(chixiaoCanBanish(st,target)?[{...base,banish:true}]:[])];}
registerHandler({type:'CHIXIAO_SEARCH',ashable:true,enumerate:st=>st.pendingTriggers.length===1&&st.pendingTriggers[0].kind==='CHIXIAO_SEARCH'&&!used(st,'CHIXIAO_EFFECT')?own(st,'deck',isSwordsoul).flatMap(x=>chixiaoChoices(st,{type:'CHIXIAO_SEARCH',sourceUid:st.pendingTriggers[0].sourceUid,selectionUid:x.uid},x)):[],apply:(st,a)=>{popTrigger(st,'CHIXIAO_SEARCH',a.sourceUid);markUsed(st,'CHIXIAO_EFFECT');if(a.ashNegated||a.effectNegated||a.activationNegated)return{events:[{type:'CHIXIAO_SEARCH_NEGATED',uid:a.sourceUid}]};if(a.banish===true){move(st,a.selectionUid,'banished').faceDown=false;shuffle(st);return{events:[{type:'CHIXIAO_BANISH_FROM_DECK',uid:a.selectionUid,sourceUid:a.sourceUid,from:'deck',to:'banished',faceUp:true,byEffect:true,targeting:false}]};}move(st,a.selectionUid,'hand');shuffle(st);return{events:[{type:'SEARCH',uid:a.selectionUid,sourceUid:a.sourceUid,from:'deck',to:'hand'}]};}});

registerHandler({type:'CHIXIAO_CL1_MOYE_CL2',ashable:true,ashChainLink:3,enumerate:st=>{
 if(st.pendingTriggers.length!==2||used(st,'MOYE_DRAW')||used(st,'CHIXIAO_EFFECT')||chixiaoHandLocked(st))return[];
 const m=st.pendingTriggers.find(t=>t.kind==='MOYE_DRAW'),c=st.pendingTriggers.find(t=>t.kind==='CHIXIAO_SEARCH');if(!m||!c)return[];
 return own(st,'deck',isSwordsoul).flatMap(target=>{
  if(!st.deckOrderKnown[0])return chixiaoChoices(st,{type:'CHIXIAO_CL1_MOYE_CL2',sourceUid:c.sourceUid,moyeUid:m.sourceUid,selectionUid:target.uid,requiresAsh:true},target);
  const selectedDrawn=st.zones[0].deck[0]?.uid===target.uid;
  return chixiaoChoices(st,{type:'CHIXIAO_CL1_MOYE_CL2',sourceUid:c.sourceUid,moyeUid:m.sourceUid,selectionUid:target.uid,...(selectedDrawn?{requiresAsh:true}:{})},target);
 });
},apply:(st,a)=>{
 popTrigger(st,'CHIXIAO_SEARCH',a.sourceUid);popTrigger(st,'MOYE_DRAW',a.moyeUid);markUsed(st,'CHIXIAO_EFFECT');markUsed(st,'MOYE_DRAW');
 const activationEvents=[{type:'TRIGGER_CHAIN_CREATED',links:[{chainLink:1,effect:'CHIXIAO_SEARCH',sourceUid:a.sourceUid},{chainLink:2,effect:'MOYE_DRAW',sourceUid:a.moyeUid}],selectedOrder:'CHIXIAO_CL1_MOYE_CL2'}];
 const events=[];
 if(a.ashNegated)events.push({type:'RESOLVE_CHAIN_LINK',chainLink:2,effect:'MOYE_DRAW',negated:true});
 else{const drawn=draw(st,0,1)[0];events.push({type:'RESOLVE_CHAIN_LINK',chainLink:2,effect:'MOYE_DRAW',drawnUid:drawn.uid});}
 if(locate(st,a.sourceUid)?.item.effectsNegated){events.push({type:'RESOLVE_CHAIN_LINK',chainLink:1,effect:'CHIXIAO_SEARCH',negated:true});return{activationEvents,events};}
 const selected=locate(st,a.selectionUid);if(selected?.zone!=='deck'||selected.player!==0)throw Error('SEARCH_SELECTION_NO_LONGER_IN_DECK');
 if(a.banish===true){move(st,a.selectionUid,'banished').faceDown=false;shuffle(st);events.push({type:'RESOLVE_CHAIN_LINK',chainLink:1,effect:'CHIXIAO_SEARCH',banishedUid:a.selectionUid},{type:'CHIXIAO_BANISH_FROM_DECK',uid:a.selectionUid,sourceUid:a.sourceUid,from:'deck',to:'banished',faceUp:true,byEffect:true,targeting:false});}
 else{move(st,a.selectionUid,'hand');shuffle(st);events.push({type:'RESOLVE_CHAIN_LINK',chainLink:1,effect:'CHIXIAO_SEARCH',addedUid:a.selectionUid},{type:'SEARCH',uid:a.selectionUid,sourceUid:a.sourceUid,from:'deck',to:'hand'});}
 return{activationEvents,events};
}});

registerHandler({type:'LONGYUAN_SPECIAL',monsterEffect:true,activationZones:['hand'],activationPacket:'SINGLE',activationRestriction:'USE',enumerate:st=>{
 if(st.pendingTriggers.length||used(st,'LONGYUAN_SPECIAL')||!mainRoom(st))return[];
 const free=5-st.zones[0].monster.filter(x=>x.zoneIndex!==5).length;
 return own(st,'hand',x=>baseId(x)===IDS.LONGYUAN).flatMap(source=>own(st,'hand',x=>x.uid!==source.uid&&(isSwordsoul(x)||Number(card(x).race)===0x800000)).flatMap(discard=>[false,...(free>=2?[true]:[])].map(makeToken=>({type:'LONGYUAN_SPECIAL',sourceUid:source.uid,discardUid:discard.uid,makeToken}))));
},apply:(st,a)=>{
 markUsed(st,'LONGYUAN_SPECIAL');move(st,a.discardUid,'gy');const paid=[{kind:'DISCARD',uid:a.discardUid,from:'hand',to:'gy'}];if(a.ashNegated||a.effectNegated||a.activationNegated)return{paid,events:[{type:'LONGYUAN_SPECIAL_NEGATED',uid:a.sourceUid,activationNegated:!!a.activationNegated}]};const source=move(st,a.sourceUid,'monster');source.summonType='SPECIAL';const events=[{type:'SPECIAL_SUMMON',uid:source.uid,from:'hand'}];
 if(a.makeToken){const token=addToken(st,0,lookup(IDS.TOKEN),{sourceUid:source.uid});st.locks.push({kind:'SYNCHRO_ONLY',sourceUid:token.uid});events.push({type:'TOKEN_SUMMON',uid:token.uid,sourceUid:source.uid});}
 return{paid,events};
}});
registerHandler({type:'SYNCHRO_CHENGYING',enumerate:st=>!st.pendingTriggers.length&&extraAllowed(st,'SYNCHRO',lookup(IDS.CHENGYING))?own(st,'extra',x=>baseId(x)===IDS.CHENGYING).flatMap(target=>own(st,'monster',x=>x.faceUp&&baseId(x)===IDS.LONGYUAN&&Number(card(x).level)===6).flatMap(m=>own(st,'monster',x=>x.faceUp&&x.token&&Number(card(x).level)===4&&(Number(card(x).typeBits)&0x1000)).map(t=>({type:'SYNCHRO_CHENGYING',sourceUid:target.uid,materialUids:[m.uid,t.uid]})))):[],apply:(st,a)=>{
 const source=a.materialUids.find(uid=>baseId(locate(st,uid).item)===IDS.LONGYUAN);for(const uid of a.materialUids)move(st,uid,'gy');const x=move(st,a.sourceUid,'monster');x.summonType='SYNCHRO';x.properlySummoned=true;x.properSummonType='SYNCHRO';st.extraHistory.push('SYNCHRO');queueTrigger(st,'LONGYUAN_BURN',source);
 return{paid:a.materialUids.map(uid=>({kind:'SYNCHRO_MATERIAL',uid,to:st.tokenLedger[uid]?'CEASES_TO_EXIST':'gy'})),events:[{type:'SYNCHRO_SUMMON',uid:x.uid,materials:a.materialUids}]};
}});
registerHandler({type:'LONGYUAN_BURN',monsterEffect:true,activationZones:['gy'],gyActivationNegatable:true,activationPacket:'SINGLE',activationRestriction:'USE',enumerate:st=>!used(st,'LONGYUAN_BURN')?st.pendingTriggers.filter(t=>t.kind==='LONGYUAN_BURN').map(t=>({type:'LONGYUAN_BURN',sourceUid:t.sourceUid})):[],apply:(st,a)=>{
 popTrigger(st,'LONGYUAN_BURN',a.sourceUid);markUsed(st,'LONGYUAN_BURN');if(a.ashNegated||a.effectNegated||a.activationNegated)return{events:[{type:'LONGYUAN_BURN_NEGATED',sourceUid:a.sourceUid,activationNegated:!!a.activationNegated}]};const prior=st.lp[1];st.lp[1]=Math.max(0,prior-1200);st.duelEnded=st.lp[1]===0;return{events:[{type:'EFFECT_DAMAGE',sourceUid:a.sourceUid,player:1,amount:Math.min(1200,prior),beforeLP:prior,afterLP:st.lp[1]}]};
}});
function capabilities(){return{version:VERSION,chixiaoOnSynchro:{handChoice:'EXISTING_REVIEWED_SEARCH_SCOPE',banishTargetIds:[IDS.MOYE,IDS.LONGYUAN,...(W.YGOSwordsoulBanish?.cardId===14821890?[14821890]:[])],banishFaceUp:true,banishChoicesAt:'RESOLUTION_IN_EXPLICIT_PRIORITY_ATOMIC_WITNESS_IN_LEGACY',sharedUseKey:'CHIXIAO_EFFECT',unregisteredBanishTriggersImplemented:false},sunlightWolf:W.YGOExpandedArchetypes?.wolfCapabilities?.()||null,swordsoulBanish:W.YGOSwordsoulBanish?.capabilities?.()||null,wolfSummonNameRestrictions:{checkedBeforeCostsAndMaterials:true,normalSummonAndSetHandlers:[...NORMAL_SUMMON_TARGETS.keys()].filter(type=>handlers.has(type)),registeredSpecialSummonHandlers:[...SPECIAL_SUMMON_TARGETS.keys()].filter(type=>handlers.has(type)),nameIdentity:'PRINTED_ALIAS_FAMILY_PER_PLAYER',expires:'END_PHASE'},spiritContinuousRestriction:{cardId:42097666,scope:'CURRENT_CONTROLLER_FACEUP_NONNEGATED',summonRace:8192,checkedBeforeCostsAndMaterials:true,registeredSpecialSummonTargets:[...SPECIAL_SUMMON_TARGETS].filter(([type])=>handlers.has(type)).map(([type,target])=>({type,target,...(type==='LONGYUAN_SPECIAL'?{optionalTokenCardId:IDS.TOKEN}:{})})),generalSummonRestrictionEngine:false},formats:['TCG'],handlers:[...handlers.keys()],archetypes:['Invoked','Swordsoul (Mo Ye/Chixiao/Longyuan/Chengying'+(W.YGOSwordsoulBanish?'/Blackout Token trigger':'')+')',...arr(W.YGOArchetypeRules?.archetypes)],opponentPolicies:['PASS','ASH_EXPLICIT','RESPONSES_EXPLICIT'],duelPhases:W.YGODuelPhases?.capabilities?.()||null,flip:W.YGOFlipEffects?.capabilities?.()||null,responseProviders:[...responses.keys()],registeredResponseChains:{scope:'ALTERNATING_REGISTERED_IMMEDIATE_RESPONSE_PACKETS',maximumCounterResponses:MAX_REGISTERED_COUNTER_RESPONSES,packetProviders:[...responses.values()].filter(p=>typeof p.chainPacket==='function').map(p=>p.id),counterProviders:[...responses.values()].filter(p=>typeof p.enumerateCounter==='function'&&typeof p.prepareCounter==='function'&&typeof p.resolveCounter==='function').map(p=>p.id),generalPriorityVerified:false},priority:W.YGOPriorityChain?.capabilities?.()||null,normalSpellActivations:[...handlers.values()].filter(h=>h.cardActivation==='NORMAL_SPELL'&&h.activationPacket==='SINGLE').map(h=>({type:h.type,cardId:h.activationCardId,restriction:h.activationRestriction,activationZone:'spelltrap'})),fieldSpellActivations:[...FIELD_SPELL_PACKETS].filter(([type,cardId])=>{const handler=handlers.get(type);return handler?.cardActivation==='FIELD_SPELL'&&handler.activationPacket==='SINGLE'&&handler.activationRestriction==='NONE'&&handler.activationCardId===cardId;}).map(([type,cardId])=>({type,cardId,restriction:'NONE',activationZone:'spelltrap',fieldSpell:true,column:null})),normalTrapActivations:[...NORMAL_TRAP_PACKETS].filter(([type,cardId])=>{const handler=handlers.get(type);return handler?.cardActivation==='NORMAL_TRAP'&&handler.activationPacket==='SINGLE'&&handler.activationRestriction==='NONE'&&handler.activationCardId===cardId&&handler.spellSpeed===2;}).map(([type,cardId])=>({type,cardId,restriction:'NONE',packet:'SINGLE',activationZones:cardId===10045474?['hand','spelltrap']:['spelltrap'],activationZone:'spelltrap',spellSpeed:2})),graveyardActivationHandlers:[...handlers.values()].filter(h=>h.gyActivationNegatable===true&&h.activationPacket==='SINGLE').map(h=>({type:h.type,restriction:h.activationRestriction,packet:h.activationPacket})),supportedCards:{...IDS,...(W.YGOArchetypeRules?.cards||{})},simultaneousTriggers:{legacyPacketMode:'CHIXIAO_CL1_MOYE_CL2_WITH_KNOWN_DRAW_ORDER_OR_EXPLICIT_OPTIONAL_DECLINE',explicitMode:W.YGOTriggerOrder?.capabilities?.()||null},drawOrder:{observedState:'EXPLICIT_INITIAL_ORDER_ONLY; UNKNOWN_AFTER_SHUFFLE',hypotheticalSequences:W.YGODrawSequences?.capabilities?.()||null},certified:false,globalOptimalityProven:false};}
W.YGOComboEngine=Object.freeze({version:VERSION,createState,validateState,enumerate,enumerationStatus,execute,search,replay,capabilities,isSettled,registerHandler,registerResponse,registerLifecycle,deckFingerprint,witnesses,objective,outcomeKey,helpers:Object.freeze(api)});
})();

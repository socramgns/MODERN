/* Pure mapping from declared physical decks to the pinned native core's two
 * players. Starting second changes the player's index, never native turn state.
 * No effect, draw, prior summon or hidden opponent card is inferred here. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.YGOUniversalCoreScenario=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const EXTRA_TYPES=0x40|0x2000|0x800000|0x4000000;
 // The SDK's compound Speed/Rush modes predate these flags in the pinned
 // core header. Keep the missing Rush constant local to this ruleset mapping.
 const RULESET_CORE_SOURCE='e7f3e9b461c09c1aca63a291883bb33ac21d6f58';
 const EXTRA_DECK_RITUAL=0x800000000n;
 const POLICIES=new Set(['pass-optional','explore-declared']);
 const RULESETS={
  tcg:{poolMask:2,name:'MODERN_MR5_TCG_SEGOC',flags:['MODE_MR5','TCG_SEGOC_NONPUBLIC','TCG_SEGOC_FIRSTTRIGGER']},
  ocg:{poolMask:1,name:'MODERN_MR5_OCG_SEGOC',flags:['MODE_MR5']},
  tcgtraditional:{format:'tcgTraditional',poolMask:2,name:'MODERN_MR5_TCG_SEGOC',flags:['MODE_MR5','TCG_SEGOC_NONPUBLIC','TCG_SEGOC_FIRSTTRIGGER']},
  speedduel:{format:'speedDuel',poolMask:2,name:'SPEED_TCG_NO_SKILL',flags:['MODE_SPEED','TRAP_MONSTERS_NOT_USE_ZONE','TCG_SEGOC_NONPUBLIC','TCG_SEGOC_FIRSTTRIGGER'],openingHandSize:4,mainMin:20,mainMax:30,extraMax:6,sideMax:6,startingLP:4000,noSkills:true},
  rush:{poolMask:512,source:'cards-rush.cdb',name:'RUSH_NATIVE_NO_SKILL',flags:['MODE_RUSH','TRAP_MONSTERS_NOT_USE_ZONE','EXTRA_DECK_RITUAL'],openingHandSize:4,startingLP:8000,noSkills:true,legend:true,firstTurnDraw:true,extraDeckRitual:true}
 };
 const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const integer=(value,min=0,max=0xffffffff)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
 function fail(code,detail,context){throw Object.assign(new Error(code+(detail?': '+detail:'')),{code,context:context||{}});}
 function lookup(map,key){return map instanceof Map?(map.has(key)?map.get(key):map.get(String(key))):map&&own(map,String(key))?map[String(key)]:undefined;}
 function policy(value){
  const key=String(value||'').trim().toLowerCase();if(!own(RULESETS,key))return null;
  const rules=RULESETS[key];return{format:rules.format||key,openingHandSize:rules.openingHandSize||5,mainMin:rules.mainMin||40,mainMax:rules.mainMax||60,extraMax:rules.extraMax??15,sideMax:rules.sideMax??15,startingLP:rules.startingLP||8000,technicalPoolMask:rules.poolMask,source:rules.source||'cards.cdb',nativeRuleset:rules.name,nativeRuleFlags:rules.flags.slice(),firstTurnDraw:rules.firstTurnDraw===true,skillsSupported:false};
 }
 function sourceFor(resources,rules){
  const source=rules.source||'cards.cdb';
  const map=source==='cards.cdb'?resources.primaryCards:lookup(resources.recordsBySource,source);
  if(!(map instanceof Map||object(map)))fail('NATIVE_FORMAT_SOURCE_REQUIRED',source);
  return map;
 }
 function cardId(value,player){
  if(typeof value!=='number'&&!(typeof value==='string'&&/^\d+$/.test(value.trim())))fail('NATIVE_INVALID_DECK_COPY','Invalid passcode',{player});
  const code=Number(value);
  if(!integer(code,1))fail('NATIVE_INVALID_DECK_COPY','Invalid passcode',{player});
  return code;
 }
 function physical(deck,zone,player,resources,rules,format){
  if(!object(deck)||!Array.isArray(deck[zone]))fail('NATIVE_DECK_REQUIRED',zone,{player,zone});
  const result=[];
  for(const row of deck[zone]){
   if(!object(row))fail('NATIVE_INVALID_DECK_COPY','Deck entry must be an object',{player,zone});
   const id=cardId(row.id??row.cardId,player),qty=row.qty??1;
   if(!integer(qty,1,60))fail('NATIVE_INVALID_DECK_COPY','Invalid quantity',{player,zone,id});
   const data=lookup(resources.cardDataMap,id),source=lookup(sourceFor(resources,rules),id);
   if(!object(data)||data.code!==id||!integer(data.type,1)||!integer(data.alias))fail('NATIVE_CARD_DATA_MISSING',String(id),{player,zone,id});
   if(!object(source)||!integer(source.sourceTags?.ot)||!(source.sourceTags.ot&rules.poolMask))fail('NATIVE_NOT_IN_PINNED_'+format.toUpperCase()+'_TECHNICAL_SOURCE',String(id),{player,zone,id,format});
   if(rules.source&&(!object(source.data)||Object.keys(source.data).length!==Object.keys(data).length||Object.keys(source.data).some(key=>JSON.stringify(source.data[key])!==JSON.stringify(data[key]))))fail('NATIVE_FORMAT_CARD_DATA_CONFLICT',String(id),{player,zone,id,format});
   if(rules.noSkills&&(data.type&0x8000000))fail('NATIVE_SKILL_NOT_IMPLEMENTED',String(id),{player,zone,id,format});
   const extraType=Boolean(data.type&EXTRA_TYPES)||Boolean(rules.extraDeckRitual&&(data.type&1)&&(data.type&0x80));
   if((data.type&0x4000)||(data.type&0x8000000)||(zone==='main'&&extraType)||(zone==='extra'&&!extraType))fail('NATIVE_CARD_IN_WRONG_DECK_ZONE',String(id),{player,zone,id});
   for(let i=0;i<qty;i++)result.push(id);
  }
  return result;
 }
 function removeCopies(available,selected,player,zone){
  if(!Array.isArray(selected))fail('NATIVE_EXPLICIT_ORDER_REQUIRED',zone,{player,zone});
  for(const id of selected){
   if(!integer(id,1))fail('NATIVE_PHYSICAL_COPY_MISMATCH',String(id),{player,zone,id});
   const at=available.indexOf(id);
   if(at<0)fail('NATIVE_PHYSICAL_COPY_MISMATCH',String(id),{player,zone,id});
   available.splice(at,1);
  }
 }
 function playerSpec(deck,opening,remaining,player,resources,rules,format){
  if(rules.noSkills&&deck?.skills!==undefined&&(!Array.isArray(deck.skills)||deck.skills.length))fail('NATIVE_SKILL_NOT_IMPLEMENTED','Skill execution is not implemented',{player,format});
  const main=physical(deck,'main',player,resources,rules,format),extra=physical(deck,'extra',player,resources,rules,format),side=physical(deck,'side',player,resources,rules,format);
  const p=policy(format);
  if(main.length<p.mainMin||main.length>p.mainMax||extra.length>p.extraMax||side.length>p.sideMax)fail('NATIVE_DECK_SIZE','Main '+p.mainMin+'–'+p.mainMax+'; Extra at most '+p.extraMax+'; Side at most '+p.sideMax,{player});
  const counts=new Map();
  for(const id of [...main,...extra,...side]){
   const family=lookup(resources.cardDataMap,id).alias||id,count=(counts.get(family)||0)+1;
   if(count>3)fail('NATIVE_COPY_LIMIT',String(family),{player,family});
   counts.set(family,count);
  }
  if(rules.legend){
   const legendCounts={monster:0,spell:0,trap:0},source=sourceFor(resources,rules);
   for(const id of [...main,...extra])if(lookup(source,id).sourceTags.ot&1024){
    const type=lookup(resources.cardDataMap,id).type,category=type&1?'monster':type&2?'spell':type&4?'trap':null;
    if(!category)fail('NATIVE_LEGEND_TYPE_UNKNOWN',String(id),{player,id});
    if(++legendCounts[category]>1)fail('NATIVE_LEGEND_CATEGORY_LIMIT',category,{player,category,maximum:1,actual:legendCounts[category]});
   }
  }
  if(!Array.isArray(opening)||opening.length!==p.openingHandSize)fail(p.openingHandSize===5?'NATIVE_FIVE_PHYSICAL_OPENING_CARDS_REQUIRED':'NATIVE_FOUR_PHYSICAL_OPENING_CARDS_REQUIRED',player,{player});
  removeCopies(main,opening,player,'initialHand');removeCopies(main,remaining,player,'remainingDeck');
  if(main.length)fail('NATIVE_EXPLICIT_ORDER_INCOMPLETE',String(main.length)+' undeclared copies',{player});
  return{initialHand:opening.slice(),remainingDeck:remaining.slice(),extraDeck:extra};
 }
 function seedOf(value){
  if(value!==undefined&&value!==null&&typeof value!=='string'&&!(typeof value==='number'&&Number.isFinite(value)))fail('NATIVE_INVALID_SEED');
  let n=2166136261;for(const c of String(value||'native-first-turn')){n^=c.charCodeAt(0);n=Math.imul(n,16777619);}
  return Array.from({length:4},()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return String(n);});
 }
 function create(spec,resources){
  if(!object(spec)||!object(spec.context))fail('NATIVE_SCENARIO_REQUIRED');
  if(!object(resources)||!(resources.cardDataMap instanceof Map||object(resources.cardDataMap))||!(resources.primaryCards instanceof Map||object(resources.primaryCards)))fail('NATIVE_SCENARIO_RESOURCES_REQUIRED');
  const context=spec.context;
  const ownTurns=context.nativeOwnTurns===undefined?1:context.nativeOwnTurns;
  if(!integer(ownTurns,1,3))fail('NATIVE_OWN_TURNS_UNSUPPORTED','Declare one to three own turns');
  const formatKey=String(context.format).trim().toLowerCase();
  if(!own(RULESETS,formatKey))fail('NATIVE_FORMAT_NOT_IMPLEMENTED');
  const rules=RULESETS[formatKey],format=rules.format||formatKey;
  if(rules.noSkills&&context.skill!==undefined&&context.skill!==null)fail('NATIVE_SKILL_NOT_IMPLEMENTED','Skill execution is not implemented',{format});
  for(const key of ['goingSecond','duelMode'])if(context[key]!==undefined&&typeof context[key]!=='boolean')fail('NATIVE_INVALID_SCENARIO_FLAG',key);
  if(spec.setup||context.duelMode)fail('NATIVE_INITIAL_SCENARIO_NOT_IMPLEMENTED','Previous fields and summon history require a separate verified scenario');
  const explicitPolicy=context.nativeOpponentPolicy!==undefined;
  if(!explicitPolicy&&context.opponentPolicy!=='PASS')fail('NATIVE_OPPONENT_POLICY_REQUIRED','Legacy response presets are not native policies');
  const opponentPolicy=explicitPolicy?context.nativeOpponentPolicy:'pass-optional';
  if(!POLICIES.has(opponentPolicy))fail('NATIVE_OPPONENT_POLICY_UNSUPPORTED',String(opponentPolicy));
  const hasOpponent=['opponentDeck','opponentOpeningIds','opponentRemainingDeckIds'].some(key=>own(spec,key)&&spec[key]!==undefined);
  if(opponentPolicy==='explore-declared'&&!hasOpponent)fail('NATIVE_DECLARED_OPPONENT_REQUIRED');
  const ownPlayer=playerSpec(spec.deck,spec.openingIds,spec.remainingDeckIds,'own',resources,rules,format);
  const opponent=hasOpponent?playerSpec(spec.opponentDeck,spec.opponentOpeningIds,spec.opponentRemainingDeckIds,'opponent',resources,rules,format):{initialHand:[],remainingDeck:[],extraDeck:[]};
  const perspective=context.goingSecond===true?1:0,players=perspective===0?[ownPlayer,opponent]:[opponent,ownPlayer];
  // The pinned core's MR5 mode is the April-2020 ruleset. OCG retains its
  // default simultaneous/private-trigger handling; the two explicit SEGOC
  // switches belong only to TCG (processor.cpp and field.cpp in core sources).
  const mode=resources.sdk?.OcgDuelMode,flagNames=rules.flags,sdkMissingFlags=[];
  if(!object(mode))fail('NATIVE_CORE_RULESET_UNAVAILABLE');
  const flags=flagNames.reduce((value,key)=>{
   let bit=mode[key];
   if(key==='EXTRA_DECK_RITUAL'){
    if(own(mode,key)&&bit!==EXTRA_DECK_RITUAL)fail('NATIVE_CORE_RULESET_UNAVAILABLE',key);
    if(!own(mode,key)){bit=EXTRA_DECK_RITUAL;sdkMissingFlags.push(key);}
   }
   if(typeof bit!=='bigint'||bit<0n)fail('NATIVE_CORE_RULESET_UNAVAILABLE',key);
   return value|bit;
  },0n);
  const teams=players.map((_,index)=>({startingLP:rules.startingLP||8000,startingDrawCount:0,drawCountPerTurn:index===perspective||hasOpponent?1:0}));
  const runtimeSpec={seed:seedOf(context.seed),flags:String(flags),team1:teams[0],team2:teams[1],players};
  const scope={schema:'ygo-native-scenario/v1',format,nativeRuleset:rules.name,nativeRuleFlags:flagNames.slice(),technicalPoolMask:rules.poolMask,
   technicalPoolSource:'PINNED_BABELCDB_PRIMARY_SOURCE_TAG_NOT_OFFICIAL_DATED_AVAILABILITY',
   perspective,goingSecond:perspective===1,ownTurns,...(ownTurns===1?{lastOwnTurnNumber:perspective+1}:{nominalLastOwnTurnNumber:perspective+1+2*(ownTurns-1)}),firstOwnTurnOnly:ownTurns===1,firstOwnTurnNumber:perspective+1,
   opponent:hasOpponent?'DECLARED_DECK_HAND_AND_ORDER':'EMPTY_HAND_FIELD_AND_DECK',opponentPolicy,
   opponentInformation:hasOpponent?'EXPLICIT_DECLARED_SCENARIO_NOT_INFERRED_HIDDEN_INFORMATION':'EXPLICIT_EMPTY_PRACTICE_OPPONENT',
   opponentDrawPerTurn:hasOpponent?1:0,opponentDrawSuppression:hasOpponent?null:'EMPTY_PRACTICE_OPPONENT_ONLY',
   openingHandSize:rules.openingHandSize||5,ownFirstTurnDrawExpected:rules.firstTurnDraw||perspective===1?1:0,openingOrder:'EXPLICIT_REPRODUCIBLE_SAMPLE_OR_IMPORT',
   warmupPolicy:perspective===1?'PASS_FIRST_OPPONENT_TURN_THROUGH_NATIVE_TRANSITIONS':'NOT_REQUIRED',
   opponentChoicesConditionResults:opponentPolicy==='explore-declared',adversarialRobustnessProven:false,
   legacyOpponentPolicy:typeof context.opponentPolicy==='string'?context.opponentPolicy:null,
   explicitNativePolicyOverridesLegacy:explicitPolicy&&context.opponentPolicy!==undefined&&context.opponentPolicy!=='PASS',
   officialPoolVerified:false,officialLegalityCertified:false,competitiveScore:'PROVISIONAL'};
  if(format==='tcgTraditional')Object.assign(scope,{nativeDuelRulesSharedWith:'tcg',constructionRestrictionModel:'TCG_TRADITIONAL_FORBIDDEN_TO_LIMITED_FROM_SELECTED_SNAPSHOT',restrictionValidation:'ACTIVE_FORMAT_LAYER_REQUIRED'});
  if(format==='speedDuel'||format==='rush')scope.nativeRuleFlagSourcePin={coreSourceCommit:RULESET_CORE_SOURCE,header:'ocgapi_constants.h',coreMode:format==='rush'?'DUEL_MODE_RUSH':'DUEL_MODE_SPEED',sdkMissingFlags:sdkMissingFlags.slice()};
  if(format==='speedDuel')Object.assign(scope,{startingLP:4000,activeFieldSequences:[1,2,3],skillsExecuted:false,speedPrintAndEventValidatedByHostRequired:true,technicalPoolSource:'PINNED_PRIMARY_TCG_STRUCTURAL_SOURCE_NOT_SPEED_PRINT_ELIGIBILITY',restrictionValidation:'ACTIVE_SPEED_PRINT_EVENT_AND_RESTRICTION_LAYER_REQUIRED'});
  if(format==='rush')Object.assign(scope,{startingLP:8000,activeFieldSequences:[1,2,3],skillsExecuted:false,drawRule:'NATIVE_DRAW_TO_FIVE_WITH_AT_LEAST_ONE_CARD',normalSummonRule:'NATIVE_UNLIMITED_SUMMONS_WITH_LEGAL_TRIBUTES_AND_ZONES',legendRule:'ONE_ACTIVE_MONSTER_SPELL_AND_TRAP_FROM_PINNED_OT_1024_FLAGS',legendSideDeckCounted:false,technicalPoolSource:'PINNED_RUSH_CDB_SOURCE_TAG_NOT_OFFICIAL_DATED_AVAILABILITY'});
  return{runtimeSpec,perspective,opponentPolicy,ownTurns,format,scope};
 }
 return Object.freeze({create,policy,supportedFormats:Object.freeze(['tcg','ocg','tcgTraditional','speedDuel','rush']),version:'ygo-native-scenario/v1'});
});

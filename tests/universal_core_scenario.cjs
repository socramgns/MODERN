'use strict';
const assert=require('node:assert/strict');
const S=require('../src/app/universal-core-scenario.js');
const cardDataMap={},primaryCards={};
for(let id=1000;id<1040;id++){cardDataMap[id]={code:id,type:17,alias:0};primaryCards[id]={sourceTags:{ot:3}};}
for(const [id,type,alias,ot]of [[2000,0x40|1,0,3],[2001,0x4000|1,0,3],[2002,0x8000000,0,3],[2003,17,0,1],[2004,17,1000,3],[2005,17,0,2]]){cardDataMap[id]={code:id,type,alias};primaryCards[id]={sourceTags:{ot}};}
const resources={cardDataMap,primaryCards,sdk:{OcgDuelMode:{MODE_MR5:1n,MODE_SPEED:4n,MODE_RUSH:8n,TCG_SEGOC_NONPUBLIC:1n<<32n,TCG_SEGOC_FIRSTTRIGGER:1n<<33n}}};
const clone=value=>structuredClone(value);
function deck(){return{main:Array.from({length:14},(_,i)=>({id:1000+i,qty:i===13?1:3})),extra:[{id:2000,qty:1}],side:[]};}
function physical(d){return d.main.flatMap(row=>Array(row.qty??1).fill(Number(row.id??row.cardId)));}
function specification(){const d=deck(),all=physical(d);return{deck:d,openingIds:all.slice(0,5),remainingDeckIds:all.slice(5),context:{format:'tcg',opponentPolicy:'PASS',seed:'ygo-2026-1'}};}
function opponent(spec){const d=deck(),all=physical(d);return Object.assign(spec,{opponentDeck:d,opponentOpeningIds:all.slice(0,5),opponentRemainingDeckIds:all.slice(5)});}
function rejects(code,change,source=specification(),deps=resources){change(source);assert.throws(()=>S.create(source,deps),error=>error.code===code,errorLabel(code));}
function errorLabel(code){return'Expected '+code;}
const checks=[];
function test(name,work){work();checks.push(name);console.log('PASS '+name);}

test('Default first-player mapping preserves explicit copies, old flags and deterministic seed',()=>{
 const spec=specification(),saved=JSON.stringify(spec),actual=S.create(spec,resources);
 assert.equal(actual.perspective,0);assert.equal(actual.opponentPolicy,'pass-optional');
 assert.deepEqual(actual.runtimeSpec.players[0],{initialHand:spec.openingIds,remainingDeck:spec.remainingDeckIds,extraDeck:[2000]});
 assert.deepEqual(actual.runtimeSpec.players[1],{initialHand:[],remainingDeck:[],extraDeck:[]});
 assert.equal(actual.runtimeSpec.flags,'12884901889');
 let n=2166136261;for(const c of spec.context.seed){n^=c.charCodeAt(0);n=Math.imul(n,16777619);}const expected=Array.from({length:4},()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return String(n);});
 assert.deepEqual(actual.runtimeSpec.seed,expected);assert.equal(JSON.stringify(spec),saved);
 assert.notEqual(actual.runtimeSpec.players[0].initialHand,spec.openingIds);
 actual.runtimeSpec.players[0].initialHand.pop();assert.equal(spec.openingIds.length,5);
});
test('Starting second maps the owner to native player one and leaves native turn state absent',()=>{
 const spec=specification();spec.context.goingSecond=true;const actual=S.create(spec,resources);
 assert.equal(actual.perspective,1);assert.deepEqual(actual.runtimeSpec.players[1].initialHand,spec.openingIds);
 assert.equal(actual.runtimeSpec.players[1].initialHand.length,5);assert.equal(actual.runtimeSpec.players[1].remainingDeck.length,35);
 assert.equal(actual.runtimeSpec.team1.drawCountPerTurn,0);assert.equal(actual.runtimeSpec.team2.drawCountPerTurn,1);
 assert.equal(actual.runtimeSpec.team1.startingDrawCount,0);assert.equal(actual.runtimeSpec.team2.startingDrawCount,0);
 assert.equal(actual.scope.ownFirstTurnDrawExpected,1);assert.equal(actual.scope.firstOwnTurnNumber,2);
 assert.equal('turn' in actual.runtimeSpec,false);assert.equal('activePlayer' in actual.runtimeSpec,false);assert.equal('phase' in actual.runtimeSpec,false);
});
test('The empty practice opponent has explicit draw suppression and no claimed hidden information',()=>{
 const actual=S.create(specification(),resources);assert.equal(actual.runtimeSpec.team2.drawCountPerTurn,0);
 assert.equal(actual.scope.opponent,'EMPTY_HAND_FIELD_AND_DECK');assert.equal(actual.scope.opponentDrawSuppression,'EMPTY_PRACTICE_OPPONENT_ONLY');
 assert.equal(actual.scope.officialPoolVerified,false);assert.equal(actual.scope.adversarialRobustnessProven,false);
});
test('Both fully declared physical decks remain separate even with identical passcodes and hands',()=>{
 for(const second of [false,true]){const spec=opponent(specification());spec.context.goingSecond=second;const actual=S.create(spec,resources),owner=second?1:0;
  assert.deepEqual(actual.runtimeSpec.players[owner].initialHand,spec.openingIds);assert.deepEqual(actual.runtimeSpec.players[1-owner].initialHand,spec.opponentOpeningIds);
  assert.notEqual(actual.runtimeSpec.players[0],actual.runtimeSpec.players[1]);assert.equal(actual.runtimeSpec.team1.drawCountPerTurn,1);assert.equal(actual.runtimeSpec.team2.drawCountPerTurn,1);
  assert.equal(actual.scope.opponent,'DECLARED_DECK_HAND_AND_ORDER');assert.equal(actual.scope.opponentDrawSuppression,null);
 }
});
test('Exploration of rival choices requires a complete declared opponent',()=>{
 rejects('NATIVE_DECLARED_OPPONENT_REQUIRED',s=>{s.context.nativeOpponentPolicy='explore-declared';});
 const spec=opponent(specification());spec.context.nativeOpponentPolicy='explore-declared';const actual=S.create(spec,resources);
 assert.equal(actual.opponentPolicy,'explore-declared');assert.equal(actual.scope.opponentChoicesConditionResults,true);assert.equal(actual.scope.adversarialRobustnessProven,false);
});
test('Legacy response presets never silently become a native policy',()=>{
 rejects('NATIVE_OPPONENT_POLICY_REQUIRED',s=>{s.context.opponentPolicy='ASH_EXPLICIT';});
 rejects('NATIVE_OPPONENT_POLICY_UNSUPPORTED',s=>{s.context.nativeOpponentPolicy='ASH_EXPLICIT';});
 const spec=opponent(specification());spec.context.opponentPolicy='ASH_EXPLICIT';spec.context.nativeOpponentPolicy='explore-declared';const result=S.create(spec,resources);
 assert.equal(result.scope.legacyOpponentPolicy,'ASH_EXPLICIT');assert.equal(result.scope.explicitNativePolicyOverridesLegacy,true);
 spec.context.nativeOpponentPolicy='pass-optional';assert.equal(S.create(spec,resources).opponentPolicy,'pass-optional');
});
test('A partial opponent declaration is rejected instead of becoming an invented empty deck',()=>{
 rejects('NATIVE_DECK_REQUIRED',s=>{s.opponentOpeningIds=[];});
 rejects('NATIVE_DECK_REQUIRED',s=>{s.opponentDeck=null;});
 rejects('NATIVE_FIVE_PHYSICAL_OPENING_CARDS_REQUIRED',s=>{s.opponentDeck=deck();s.opponentRemainingDeckIds=[];});
 rejects('NATIVE_EXPLICIT_ORDER_REQUIRED',s=>{s.opponentDeck=deck();s.opponentOpeningIds=[1000,1000,1000,1001,1001];});
});
test('Physical opening and deck order cannot reuse or invent copies',()=>{
 rejects('NATIVE_PHYSICAL_COPY_MISMATCH',s=>{s.openingIds=[1000,1000,1000,1000,1000];});
 rejects('NATIVE_PHYSICAL_COPY_MISMATCH',s=>{s.remainingDeckIds.push(1039);});
 rejects('NATIVE_PHYSICAL_COPY_MISMATCH',s=>{s.remainingDeckIds[0]='1001';});
 rejects('NATIVE_EXPLICIT_ORDER_INCOMPLETE',s=>{s.remainingDeckIds.pop();});
 rejects('NATIVE_EXPLICIT_ORDER_REQUIRED',s=>{delete s.remainingDeckIds;});
 rejects('NATIVE_FIVE_PHYSICAL_OPENING_CARDS_REQUIRED',s=>{s.context.goingSecond=true;s.openingIds.push(s.remainingDeckIds.shift());});
});
test('Rival opening or order errors are attributed to the rival',()=>{
 const spec=opponent(specification());spec.opponentOpeningIds=[1000,1000,1000,1000,1000];
 assert.throws(()=>S.create(spec,resources),error=>error.code==='NATIVE_PHYSICAL_COPY_MISMATCH'&&error.context.player==='opponent');
});
test('Normal construction counts apply to each declared deck',()=>{
 rejects('NATIVE_DECK_SIZE',s=>{s.deck.main.pop();});
 rejects('NATIVE_DECK_SIZE',s=>{s.deck.extra=[{id:2000,qty:16}];});
 rejects('NATIVE_DECK_SIZE',s=>{s.deck.side=[{id:1020,qty:16}];});
 rejects('NATIVE_DECK_SIZE',s=>{s.opponentDeck={main:[],extra:[],side:[]};s.opponentOpeningIds=[];s.opponentRemainingDeckIds=[];});
});
test('Copy limits include aliases and all three zones without sharing limits across players',()=>{
 rejects('NATIVE_COPY_LIMIT',s=>{s.deck.side=[{id:1000,qty:1}];});
 rejects('NATIVE_COPY_LIMIT',s=>{s.deck.side=[{id:2004,qty:1}];});
 assert.equal(S.create(opponent(specification()),resources).runtimeSpec.players.length,2);
});
test('Tokens, Skills, Extra-deck types and technical-source restrictions are enforced',()=>{
 for(const id of [2000,2001,2002])rejects('NATIVE_CARD_IN_WRONG_DECK_ZONE',s=>{s.deck.main[0].id=id;});
 rejects('NATIVE_CARD_IN_WRONG_DECK_ZONE',s=>{s.deck.extra[0].id=1000;});
 rejects('NATIVE_NOT_IN_PINNED_TCG_TECHNICAL_SOURCE',s=>{s.deck.main[0].id=2003;});
 rejects('NATIVE_CARD_DATA_MISSING',s=>{s.deck.main[0].id=999999;});
 const dep=clone(resources);delete dep.primaryCards[1000];rejects('NATIVE_NOT_IN_PINNED_TCG_TECHNICAL_SOURCE',()=>{},specification(),dep);
});
test('Previous fields or history and malformed flags are rejected clearly',()=>{
 rejects('NATIVE_INITIAL_SCENARIO_NOT_IMPLEMENTED',s=>{s.setup={placements:[]};});
 rejects('NATIVE_INITIAL_SCENARIO_NOT_IMPLEMENTED',s=>{s.context.duelMode=true;});
 rejects('NATIVE_INVALID_SCENARIO_FLAG',s=>{s.context.goingSecond='false';});
 rejects('NATIVE_INVALID_SCENARIO_FLAG',s=>{s.context.duelMode=0;});
 rejects('NATIVE_FORMAT_NOT_IMPLEMENTED',s=>{s.context.format='goat';});
});
test('Malformed dependency bindings and nonnumeric quantities fail without invoking any core',()=>{
 rejects('NATIVE_INVALID_DECK_COPY',s=>{s.deck.main[0].qty='3';});
 rejects('NATIVE_INVALID_DECK_COPY',s=>{s.deck.main[0].id={valueOf(){throw Error('must not execute');}};});
 rejects('NATIVE_CORE_RULESET_UNAVAILABLE',()=>{},specification(),{...resources,sdk:{OcgDuelMode:{MODE_MR5:1,TCG_SEGOC_NONPUBLIC:2,TCG_SEGOC_FIRSTTRIGGER:3}}});
 rejects('NATIVE_INVALID_SEED',s=>{s.context.seed={toString(){throw Error('must not execute');}};});
 assert.throws(()=>S.create(specification(),{}),e=>e.code==='NATIVE_SCENARIO_RESOURCES_REQUIRED');
});
test('String deck passcodes, cardId and Map resources keep the same physical mapping',()=>{
 const original=specification(),spec=clone(original);spec.deck.main=spec.deck.main.map(row=>({cardId:String(row.id),qty:row.qty}));
 const mapResources={...resources,cardDataMap:new Map(Object.entries(cardDataMap).map(([id,data])=>[Number(id),data])),primaryCards:new Map(Object.entries(primaryCards))};
 assert.deepEqual(S.create(spec,mapResources).runtimeSpec,S.create(original,resources).runtimeSpec);
});
test('OCG modern uses MR5 without either TCG SEGOC switch and declares only technical availability',()=>{
 const spec=specification();spec.context.format='ocg';const result=S.create(spec,resources);
 assert.equal(result.format,'ocg');assert.equal(result.scope.format,'ocg');assert.equal(result.runtimeSpec.flags,'1');
 assert.equal(result.scope.nativeRuleset,'MODERN_MR5_OCG_SEGOC');assert.deepEqual(result.scope.nativeRuleFlags,['MODE_MR5']);
 assert.equal(result.scope.technicalPoolMask,1);assert.equal(result.scope.officialPoolVerified,false);assert.equal(result.scope.officialLegalityCertified,false);
 const tcg=S.create(specification(),resources);assert.equal(tcg.scope.nativeRuleset,'MODERN_MR5_TCG_SEGOC');assert.equal(tcg.scope.technicalPoolMask,2);assert.equal(tcg.runtimeSpec.flags,'12884901889');
 assert.deepEqual(S.supportedFormats,['tcg','ocg','tcgTraditional','speedDuel','rush']);
});
test('OCG and TCG require their own primary technical source tag for both players and all zones',()=>{
 const ocg=specification();ocg.context.format='ocg';
 ocg.deck.main[0].id=2003;ocg.openingIds=ocg.openingIds.map(id=>id===1000?2003:id);ocg.remainingDeckIds=ocg.remainingDeckIds.map(id=>id===1000?2003:id);
 assert.equal(S.create(ocg,resources).runtimeSpec.players[0].initialHand[0],2003);
 rejects('NATIVE_NOT_IN_PINNED_OCG_TECHNICAL_SOURCE',s=>{s.context.format='ocg';s.deck.side.push({id:2005,qty:1});});
 rejects('NATIVE_NOT_IN_PINNED_TCG_TECHNICAL_SOURCE',s=>{s.deck.side.push({id:2003,qty:1});});
 const both=opponent(specification());both.context.format='ocg';both.opponentDeck.side.push({id:2005,qty:1});
 assert.throws(()=>S.create(both,resources),e=>e.code==='NATIVE_NOT_IN_PINNED_OCG_TECHNICAL_SOURCE'&&e.context.player==='opponent'&&e.context.format==='ocg');
});
test('OCG keeps physical five-card hands, perspectives, explicit orders and bounded horizons',()=>{
 for(const second of [false,true])for(const turns of [1,2,3]){
  const spec=opponent(specification());spec.context={...spec.context,format:' OCG ',goingSecond:second,nativeOwnTurns:turns};
  const result=S.create(spec,resources),owner=second?1:0;
  assert.equal(result.perspective,owner);assert.equal(result.ownTurns,turns);assert.equal(result.runtimeSpec.flags,'1');
  assert.deepEqual(result.runtimeSpec.players[owner].initialHand,spec.openingIds);assert.deepEqual(result.runtimeSpec.players[owner].remainingDeck,spec.remainingDeckIds);
  assert.equal(result.runtimeSpec.players[owner].initialHand.length,5);assert.equal(result.runtimeSpec.players[owner].remainingDeck.length,35);assert.equal(result.scope.firstOwnTurnOnly,turns===1);
  assert.equal('turn' in result.runtimeSpec,false);assert.equal(result.runtimeSpec.team1.drawCountPerTurn,1);assert.equal(result.runtimeSpec.team2.drawCountPerTurn,1);
 }
});
test('OCG requires only its supported flags and cannot enable unrelated formats',()=>{
 const ocg=specification();ocg.context.format='ocg';
 const mr5Only={...resources,sdk:{OcgDuelMode:{MODE_MR5:1n}}};assert.equal(S.create(ocg,mr5Only).runtimeSpec.flags,'1');
 rejects('NATIVE_CORE_RULESET_UNAVAILABLE',()=>{},specification(),mr5Only);
 rejects('NATIVE_CORE_RULESET_UNAVAILABLE',()=>{},ocg,{...resources,sdk:{OcgDuelMode:{MODE_MR5:1}}});
 for(const format of ['master_duel','goat','tcg_traditional','duel_links','__proto__','constructor'])rejects('NATIVE_FORMAT_NOT_IMPLEMENTED',s=>{s.context.format=format;});
});
test('TCG Traditional shares modern native TCG flags while declaring its separate construction restriction model',()=>{
 for(const format of ['tcgTraditional',' TCGTraditional ']){
  const spec=specification();spec.context.format=format;const result=S.create(spec,resources),advanced=S.create(specification(),resources);
  assert.equal(result.format,'tcgTraditional');assert.equal(result.scope.format,'tcgTraditional');
  assert.deepEqual(result.runtimeSpec,advanced.runtimeSpec);assert.equal(result.runtimeSpec.flags,'12884901889');
  assert.deepEqual(result.scope.nativeRuleFlags,['MODE_MR5','TCG_SEGOC_NONPUBLIC','TCG_SEGOC_FIRSTTRIGGER']);
  assert.equal(result.scope.technicalPoolMask,2);assert.equal(result.scope.nativeDuelRulesSharedWith,'tcg');
  assert.equal(result.scope.constructionRestrictionModel,'TCG_TRADITIONAL_FORBIDDEN_TO_LIMITED_FROM_SELECTED_SNAPSHOT');
  assert.equal(result.scope.restrictionValidation,'ACTIVE_FORMAT_LAYER_REQUIRED');
  assert.equal(result.scope.officialPoolVerified,false);assert.equal(result.scope.officialLegalityCertified,false);
 }
});
test('Traditional preserves physical declarations for both players and uses the primary TCG technical source',()=>{
 for(const second of [false,true]){
  const spec=opponent(specification());spec.context={...spec.context,format:'tcgTraditional',goingSecond:second,nativeOwnTurns:3};
  const result=S.create(spec,resources),owner=second?1:0;
  assert.equal(result.perspective,owner);assert.equal(result.ownTurns,3);
  assert.deepEqual(result.runtimeSpec.players[owner].initialHand,spec.openingIds);
  assert.deepEqual(result.runtimeSpec.players[1-owner].remainingDeck,spec.opponentRemainingDeckIds);
  assert.equal(result.runtimeSpec.team1.drawCountPerTurn,1);assert.equal(result.runtimeSpec.team2.drawCountPerTurn,1);
 }
 rejects('NATIVE_NOT_IN_PINNED_TCGTRADITIONAL_TECHNICAL_SOURCE',s=>{s.context.format='tcgTraditional';s.deck.side.push({id:2003,qty:1});});
 rejects('NATIVE_COPY_LIMIT',s=>{s.context.format='tcgTraditional';s.deck.side.push({id:2004,qty:1});});
});
function specialized(format){
 const r=clone(resources),d={main:[],extra:[],side:[]};
 if(format==='speedDuel')d.main=Array.from({length:7},(_,i)=>({id:1000+i,qty:i===6?2:3}));
 else{
  const rush={};for(let i=0;i<14;i++){const id=3000+i,data={code:id,type:17,alias:0};r.cardDataMap[id]=data;rush[id]={data:clone(data),sourceTags:{ot:512}};d.main.push({id,qty:i===13?1:3});}
  r.recordsBySource={'cards-rush.cdb':rush};
 }
 const ids=physical(d);return{spec:{deck:d,openingIds:ids.slice(0,4),remainingDeckIds:ids.slice(4),context:{format,opponentPolicy:'PASS'}},r};
}
test('Format policies declare native four-card construction without mutating any caller',()=>{
 const speed=S.policy(' speedDuel '),rush=S.policy('RUSH');assert.equal(speed.format,'speedDuel');assert.equal(speed.openingHandSize,4);assert.equal(speed.mainMin,20);assert.equal(speed.mainMax,30);assert.equal(speed.extraMax,6);assert.equal(speed.sideMax,6);assert.equal(speed.startingLP,4000);assert.equal(speed.technicalPoolMask,2);assert.equal(speed.skillsSupported,false);
 assert.equal(rush.format,'rush');assert.equal(rush.openingHandSize,4);assert.equal(rush.mainMin,40);assert.equal(rush.source,'cards-rush.cdb');assert.equal(rush.technicalPoolMask,512);assert.equal(rush.firstTurnDraw,true);
 speed.nativeRuleFlags.push('forged');assert(!S.policy('speedDuel').nativeRuleFlags.includes('forged'));assert.equal(S.policy('unsupported'),null);assert.equal(S.policy('tcg').openingHandSize,5);
});
test('Speed maps twenty physical cards, four-card hands and 4000 LP with native TCG Speed flags',()=>{
 for(const second of [false,true]){const {spec,r}=specialized('speedDuel');spec.context.goingSecond=second;const result=S.create(spec,r),p=second?1:0;
  assert.equal(result.format,'speedDuel');assert.equal(result.runtimeSpec.flags,'12884901892');assert.equal(result.runtimeSpec.team1.startingLP,4000);assert.equal(result.runtimeSpec.team2.startingLP,4000);assert.equal(result.runtimeSpec.players[p].initialHand.length,4);assert.equal(result.runtimeSpec.players[p].remainingDeck.length,16);assert.deepEqual(result.scope.activeFieldSequences,[1,2,3]);assert.equal(result.scope.speedPrintAndEventValidatedByHostRequired,true);assert.equal(result.scope.ownFirstTurnDrawExpected,second?1:0);
 }
});
test('Speed limits and four-card copy conservation apply to each player and all zones',()=>{
 let {spec,r}=specialized('speedDuel');spec.deck.extra=Array(7).fill({id:2000,qty:1});assert.throws(()=>S.create(spec,r),e=>e.code==='NATIVE_DECK_SIZE');
 ({spec,r}=specialized('speedDuel'));spec.deck.side=Array(7).fill({id:1020,qty:1});assert.throws(()=>S.create(spec,r),e=>e.code==='NATIVE_DECK_SIZE');
 ({spec,r}=specialized('speedDuel'));spec.openingIds.push(spec.remainingDeckIds.shift());assert.throws(()=>S.create(spec,r),e=>e.code==='NATIVE_FOUR_PHYSICAL_OPENING_CARDS_REQUIRED');
 ({spec,r}=specialized('speedDuel'));spec.opponentDeck=clone(spec.deck);spec.opponentOpeningIds=spec.openingIds.slice(0,3);spec.opponentRemainingDeckIds=clone(spec.remainingDeckIds);assert.throws(()=>S.create(spec,r),e=>e.code==='NATIVE_FOUR_PHYSICAL_OPENING_CARDS_REQUIRED'&&e.context.player==='opponent');
});
test('Rush uses its separate exact-ID source, MODE_RUSH, four-card hands and first-turn refill',()=>{
 const {spec,r}=specialized('rush'),result=S.create(spec,r);assert.equal(result.runtimeSpec.flags,'8');assert.equal(result.runtimeSpec.team1.startingLP,8000);assert.equal(result.runtimeSpec.players[0].initialHand.length,4);assert.equal(result.runtimeSpec.players[0].remainingDeck.length,36);assert.equal(result.scope.ownFirstTurnDrawExpected,1);assert.equal(result.scope.drawRule,'NATIVE_DRAW_TO_FIVE_WITH_AT_LEAST_ONE_CARD');assert.equal(result.scope.skillsExecuted,false);assert.equal(result.scope.officialPoolVerified,false);
 assert.throws(()=>S.create(spec,{...r,recordsBySource:undefined}),e=>e.code==='NATIVE_FORMAT_SOURCE_REQUIRED');
 r.recordsBySource['cards-rush.cdb'][3000].data.type=33;assert.throws(()=>S.create(spec,r),e=>e.code==='NATIVE_FORMAT_CARD_DATA_CONFLICT');
});
test('Rush rejects standard cards and shared Legend category excesses without inventing source facts',()=>{
 let {spec,r}=specialized('rush');spec.deck.side=[{id:1000,qty:1}];assert.throws(()=>S.create(spec,r),e=>e.code==='NATIVE_NOT_IN_PINNED_RUSH_TECHNICAL_SOURCE');
 ({spec,r}=specialized('rush'));r.recordsBySource['cards-rush.cdb'][3000].sourceTags.ot=1536;assert.throws(()=>S.create(spec,r),e=>e.code==='NATIVE_LEGEND_CATEGORY_LIMIT'&&e.context.category==='monster');
 ({spec,r}=specialized('rush'));spec.deck.main[0].qty=1;spec.deck.main.push({id:3014,qty:2});r.cardDataMap[3014]={code:3014,type:17,alias:0};r.recordsBySource['cards-rush.cdb'][3014]={data:clone(r.cardDataMap[3014]),sourceTags:{ot:512}};r.recordsBySource['cards-rush.cdb'][3000].sourceTags.ot=1536;spec.deck.side=[{id:3000,qty:1}];const all=physical(spec.deck);spec.openingIds=all.slice(0,4);spec.remainingDeckIds=all.slice(4);assert.equal(S.create(spec,r).scope.legendSideDeckCounted,false);
});
test('Specialized native formats reject active Skills and malformed Skill zones explicitly',()=>{
 for(const format of ['speedDuel','rush']){
  let {spec,r}=specialized(format);spec.context.skill={id:300101001};assert.throws(()=>S.create(spec,r),e=>e.code==='NATIVE_SKILL_NOT_IMPLEMENTED');
  ({spec,r}=specialized(format));spec.deck.skills=[{id:300101001,qty:1}];assert.throws(()=>S.create(spec,r),e=>e.code==='NATIVE_SKILL_NOT_IMPLEMENTED');
  ({spec,r}=specialized(format));spec.deck.skills=[];assert.equal(S.create(spec,r).scope.skillsExecuted,false);
 }
});
console.log(JSON.stringify({schema:'ygo-native-scenario-tests/v1',pass:true,count:checks.length,checks,nativeExecutionPerformed:false}));

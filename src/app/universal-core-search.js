/* Bounded declared-own-turn exploration of the injected native runtime.
 * Every branch replays its complete response prefix from a new duel. Native
 * snapshots do not expose all usage/history/hidden state, so they are never
 * used as a transposition key. Published lines receive a fresh native replay.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.YGOUniversalCoreSearch = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var VERSION = 'ygo-universal-core-search/v1';
  var HORIZON = 'FIRST_OWN_TURN_BOUNDARY_OBSERVATION';
  var MULTI_HORIZON = 'OWN_TURNS_BOUNDARY_OBSERVATION';
  var HISTORY_HORIZON = 'OWN_TURNS_AFTER_VERIFIED_HISTORY';
  var DEFAULTS = { maxNodes: 160, maxResponses: 32, maxMs: 4000, maxChoices: 256, maxWork: 10000, maxQueue: 512, maxLines: 5 };
  function error(code, message) { return Object.assign(new Error(message || code), { code: code }); }
  function object(value) { return value && typeof value === 'object' && !Array.isArray(value); }
  function dependencies(value) {
    if (!value || !value.runtime || ['create','replay','encode','decode','stableStringify'].some(function (key) { return typeof value.runtime[key] !== 'function'; }) || typeof value.decisions?.enumerate !== 'function') throw error('SEARCH_DEPENDENCIES_REQUIRED');
    return value;
  }
  function historyApi(deps) {
    var api=deps.history || (typeof globalThis!=='undefined'&&globalThis.YGOUniversalCoreHistory);
    if(!api&&typeof require==='function')api=require('./universal-core-history.js');
    if(!api||['prepare','apply','decisions'].some(function(key){return typeof api[key]!=='function';}))throw error('SEARCH_HISTORY_DEPENDENCY_REQUIRED');
    return api;
  }
  function limitsOf(value, ownTurns) {
    value = value || {};
    ownTurns = ownTurns || 1;
    var out = {};
    Object.keys(DEFAULTS).forEach(function (key) {
      var number = value[key] === undefined ? DEFAULTS[key] * (['maxNodes','maxResponses','maxMs','maxQueue'].includes(key) ? ownTurns : 1) : value[key];
      if (!Number.isSafeInteger(number) || number < 1 || number > (key === 'maxMs' ? 120000 : key === 'maxNodes' || key === 'maxQueue' ? 10000 : key === 'maxResponses' ? 256 : key === 'maxLines' ? 5 : 100000)) throw error('INVALID_SEARCH_LIMIT', key);
      out[key] = number;
    });
    return out;
  }
  function declarationOf(request, history) {
    var perspective = request.perspective === undefined ? 0 : request.perspective;
    if (perspective !== 0 && perspective !== 1) throw error('SEARCH_PERSPECTIVE_UNSUPPORTED', 'Declare native player zero or one explicitly.');
    var goal = request.goal === undefined ? 'resources' : request.goal;
    if (goal !== 'resources' && goal !== 'damage') throw error('SEARCH_GOAL_UNSUPPORTED');
    if (!['pass-optional','explore-declared'].includes(request.opponentPolicy)) throw error('OPPONENT_POLICY_REQUIRED', 'Declare optional passes or exploration of the declared opponent explicitly.');
    if (!object(request.context)) throw error('SEARCH_CONTEXT_REQUIRED');
    var ownTurns = request.ownTurns === undefined ? 1 : request.ownTurns;
    if (!Number.isSafeInteger(ownTurns) || ownTurns < 1 || ownTurns > 3) throw error('SEARCH_OWN_TURNS_UNSUPPORTED');
    if (request.context.nativeOwnTurns !== undefined && request.context.nativeOwnTurns !== ownTurns) throw error('SEARCH_HORIZON_CONTEXT_MISMATCH');
    // Keep the exact v1 declaration for the default first-own-turn horizon so
    // previously recorded traces remain replayable with the same declaration.
    var declaration = { schema: VERSION, perspective: perspective, horizon: HORIZON, goal: goal, opponentPolicy: request.opponentPolicy, context: request.context };
    if (ownTurns > 1) Object.assign(declaration, { horizon: MULTI_HORIZON, ownTurns: ownTurns, turnCounting: 'NATIVE_NEW_TURN_MESSAGES_PER_PLAYER' });
    if(history)Object.assign(declaration,{horizon:HISTORY_HORIZON,ownTurns:ownTurns,turnCounting:'NATIVE_NEW_TURN_MESSAGES_PER_PLAYER',verifiedHistory:history});
    return declaration;
  }
  function optionsFor(runtimeOptions, declaration, runtime) {
    if (!object(runtimeOptions) || !object(runtimeOptions.spec) || !object(runtimeOptions.binding)) throw error('SEARCH_RUNTIME_OPTIONS_REQUIRED');
    return Object.assign({}, runtimeOptions, { spec: Object.assign({}, runtimeOptions.spec, { searchDeclaration: runtime.decode(runtime.encode(declaration)) }) });
  }
  function opponentChoice(prompt) {
    if (prompt.type === 16 && prompt.forced === false) return { response: { type: 8, index: null }, label: 'Opponent does not chain (declared policy)', selectionRefs: [], player: prompt.player, opponentPolicyApplied: true };
    if (prompt.type === 12) return { response: { type: 2, yes: false }, label: 'Opponent declines optional effect (declared policy)', selectionRefs: [], player: prompt.player, opponentPolicyApplied: true };
    throw error('OPPONENT_DECISION_REQUIRED', 'The opponent must make a decision outside the declared optional-pass policy.');
  }
  function opponentTurnChoice(snapshot, declaration) {
    var prompt = snapshot.pendingPrompt;
    if (snapshot.turn && snapshot.turn.player !== declaration.perspective && prompt.player === snapshot.turn.player && prompt.to_ep === true) {
      if (prompt.type === 11) return { response: { type: 1, action: 7, index: null }, label: 'Opponent passes the turn (declared intermediate-turn policy)', selectionRefs: [], player: prompt.player, opponentPolicyApplied: true, opponentTurnPassApplied: true };
      if (prompt.type === 10) return { response: { type: 0, action: 3, index: null }, label: 'Opponent ends the battle phase (declared intermediate-turn policy)', selectionRefs: [], player: prompt.player, opponentPolicyApplied: true, opponentTurnPassApplied: true };
    }
    return opponentChoice(prompt);
  }
  function isWarmup(snapshot, declaration) {
    return !declaration.verifiedHistory && declaration.perspective === 1 && snapshot.turn && snapshot.turn.number < 2;
  }
  function warmupChoice(snapshot) {
    var prompt = snapshot.pendingPrompt, choice;
    if (prompt.type === 11 && prompt.player === 0 && snapshot.turn.player === 0 && prompt.to_ep === true) choice = { response: { type: 1, action: 7, index: null }, label: 'Opponent passes the first turn (declared warmup)', selectionRefs: [], player: 0, opponentPolicyApplied: true };
    else if (prompt.type === 10 && prompt.player === 0 && snapshot.turn.player === 0 && prompt.to_ep === true) choice = { response: { type: 0, action: 3, index: null }, label: 'Opponent ends the battle phase (declared warmup)', selectionRefs: [], player: 0, opponentPolicyApplied: true };
    else {
      try { choice = opponentChoice(prompt); }
      catch (_) { throw error('WARMUP_DECISION_REQUIRED', 'Before the second player’s turn, only phase passes and optional declines are declared.'); }
    }
    if (prompt.type === 12 || prompt.type === 16) choice = Object.assign({}, choice, { label: 'Optional response declined during the recorded first-turn warmup', opponentPolicyApplied: prompt.player === 0 });
    return Object.assign({}, choice, { warmupPolicyApplied: true });
  }
  function enumerationOptions(limits, runtimeOptions, decisions, perspective) {
    var announcements = typeof decisions.prepareAnnouncementOptions === 'function'
      ? decisions.prepareAnnouncementOptions(runtimeOptions.cardDataMap, runtimeOptions.sdk)
      : { announcementContext: { cardDataMap: runtimeOptions.cardDataMap, sdk: runtimeOptions.sdk }, cardPoolComplete: true };
    var players = runtimeOptions.spec.players || [], own = players[perspective] || {}, rival = players[1-perspective] || {}, seen = new Set(), preferred = [];
    // Every identity comes from an explicit physical declaration. Sort each
    // group so a private Deck's order does not act as a traversal tiebreaker.
    // Observable policies do not call this search-specific ordering helper.
    [rival.initialHand, own.initialHand, rival.remainingDeck, own.remainingDeck, rival.extraDeck, own.extraDeck].forEach(function (codes) {
      if (!Array.isArray(codes)) return;
      codes.slice().sort(function (a,b) { return a-b; }).forEach(function (code) {
        if (!seen.has(code)) { seen.add(code); preferred.push(code); }
      });
    });
    return Object.assign({ maxChoices: limits.maxChoices, maxWork: limits.maxWork, announcementPreferredCodes: preferred }, announcements);
  }
  function decisionOf(prompt, choice, index, runtime) {
    var decision = { type: 'NATIVE_RESPONSE', index: index, player: prompt.player, promptType: prompt.type, prompt: prompt, response: choice.response, label: choice.label, selectionRefs: choice.selectionRefs || [], opponentPolicyApplied: choice.opponentPolicyApplied === true };
    if (choice.warmupPolicyApplied === true) decision.warmupPolicyApplied = true;
    if (choice.opponentExplorationApplied === true) decision.opponentExplorationApplied = true;
    if (choice.opponentTurnPassApplied === true) decision.opponentTurnPassApplied = true;
    return runtime.encode(decision);
  }
  function turnClock(snapshot, declaration, transcript) {
    if (!declaration.ownTurns) return null;
    if (!object(transcript) || !Array.isArray(transcript.messages)) throw error('SEARCH_TURN_CLOCK_MISSING');
    var entries = transcript.messages.filter(function (message) { return message.type === 40; });
    if (!entries.length || entries.some(function (message) { return message.player !== 0 && message.player !== 1; }) || !snapshot.turn || snapshot.turn.number !== entries.length || snapshot.turn.player !== entries[entries.length - 1].player) throw error('SEARCH_TURN_CLOCK_MISSING', 'Native NEW_TURN messages must agree with the observed turn.');
    var ownEntries = [];
    entries.forEach(function (entry, index) { if (entry.player === declaration.perspective && (!declaration.verifiedHistory || index+1>=declaration.verifiedHistory.resumeTurnNumber)) ownEntries.push(index + 1); });
    var nth = ownEntries[declaration.ownTurns - 1];
    return { firstOwnTurnNumber: ownEntries[0] || null, lastOwnTurnNumber: nth || ownEntries[ownEntries.length - 1] || null, observedOwnTurnsStarted: ownEntries.length, boundaryReached: nth !== undefined && entries.length > nth };
  }
  function terminalOf(snapshot, declaration, clock) {
    if (snapshot.status === 'ENDED') return 'DUEL_ENDED';
    if (declaration.ownTurns) return clock?.boundaryReached ? declaration.horizon : null;
    if (snapshot.turn && snapshot.turn.number > declaration.perspective + 1) return declaration.horizon;
    return null;
  }
  function meaningfulDecision(decision, perspective) {
    if (decision.player !== perspective || decision.warmupPolicyApplied === true || decision.historyApplied === true) return false;
    var response = decision.response || {};
    if (decision.promptType === 11) return response.type === 1 && Number.isInteger(response.action) && response.action >= 0 && response.action <= 5;
    if (decision.promptType === 10) return response.type === 0 && Number.isInteger(response.action) && response.action >= 0 && response.action <= 1;
    if (decision.promptType === 12) return response.type === 2 && response.yes === true;
    if (decision.promptType === 13) return response.type === 3 && response.yes === true;
    if (decision.promptType === 16) return response.type === 8 && Number.isInteger(response.index) && response.index >= 0;
    // Only an explicit gameplay action or accepted effect initiates a shown
    // play. Costs, targets, placements, sorting and mandatory end-turn discards
    // can complete one, but never turn passing and drawing alone into a combo.
    return false;
  }
  function continuationPriority(snapshot, choice, prefix, parent, declaration) {
    var prompt=snapshot.pendingPrompt,response=choice.response,own=prompt.player===declaration.perspective;
    var played=prefix.some(function(decision){return meaningfulDecision(decision,declaration.perspective);});
    if(!own&&played&&snapshot.turn?.player===prompt.player&&((prompt.type===11&&response.action===7)||(prompt.type===10&&response.action===3)))return 2;
    if(!own&&(prompt.type===11||prompt.type===10))return prompt.type===11&&response.action>=0&&response.action<=5||prompt.type===10&&(response.action===0||response.action===1)?1:0;
    if(own&&prompt.type===11){
      if(response.action===7&&played)return Math.max(1,Math.min(parent.priority,2));
      if(response.action===6&&declaration.goal==='damage'&&snapshot.zones.some(function(zone){return zone.controller===declaration.perspective&&zone.location===4&&zone.cards.some(function(card){return card&&(card.position&1);});}))return 2;
      if(response.action>=0&&response.action<=5)return 1;
      return 0;
    }
    if(own&&prompt.type===10){
      if(response.action===1&&declaration.goal==='damage')return 3;
      if(response.action===3&&played)return Math.max(1,Math.min(parent.priority,2));
      if(response.action===0)return 1;
      return 0;
    }
    // Resolve a selected native procedure (costs, targets and chains) before
    // scheduling further idle/battle actions. This is traversal priority only;
    // ranking still compares the observed resources or damage.
    return parent.priority>0?2:0;
  }
  function choicesFor(snapshot, declaration, enumerateOptions, deps) {
    var prompt = snapshot.pendingPrompt;
    if (!prompt) throw error('UNSUPPORTED_PROMPT');
    if (isWarmup(snapshot, declaration)) return { choices: [warmupChoice(snapshot)], complete: true };
    if (prompt.player !== declaration.perspective && declaration.opponentPolicy === 'pass-optional') return { choices: [opponentTurnChoice(snapshot, declaration)], complete: true };
    var enumeration = deps.decisions.enumerate(prompt, enumerateOptions);
    if (enumeration.unsupportedPrompt) throw error('UNSUPPORTED_PROMPT', JSON.stringify(enumeration.unsupportedPrompt));
    if (!enumeration.choices.length) throw error('NO_PROTOCOL_CANDIDATES');
    if (prompt.player !== declaration.perspective) enumeration = Object.assign({}, enumeration, { choices: enumeration.choices.map(function (choice) { return Object.assign({}, choice, { opponentExplorationApplied: true }); }) });
    return enumeration;
  }
  function observedMetrics(snapshot, transcript, perspective, history) {
    perspective = perspective === undefined ? 0 : perspective;
    var zones = snapshot.zones || [], own = function (location) { return zones.filter(function (zone) { return zone.controller === perspective && zone.location === location; }).flatMap(function (zone) { return (zone.cards || []).filter(Boolean); }); };
    var monsters = own(4), spells = own(8), hand = own(2);
    var faceup = monsters.filter(function (card) { return typeof card.position === 'number' && (card.position & 5) !== 0; });
    var players = snapshot.field?.players || [], initial = transcript.spec || {}, ownLP = players[perspective]?.lp, opponentLP = players[1-perspective]?.lp;
    var observedMessages=(transcript.messages || []).slice(history?.descriptor.messageCount||0);
    var win = observedMessages.some(function (message) { return message.type === 5 && message.player === perspective; });
    var damage = observedMessages.filter(function (message) { return message.type === 91 && message.player === 1-perspective && Number.isFinite(message.amount); }).reduce(function (sum, message) { return sum + message.amount; }, 0);
    var opponentLPBaseline=history?history.snapshot.field?.players?.[1-perspective]?.lp:initial[perspective===0?'team2':'team1']?.startingLP;
    return { won: win, handCards: hand.length, fieldCards: monsters.length + spells.length, handAndFieldCards: hand.length + monsters.length + spells.length, faceupMonsters: faceup.length, visibleAttack: faceup.reduce(function (sum, card) { return sum + (Number.isFinite(card.attack) ? Math.max(0, card.attack) : 0); }, 0), damageToOpponent: damage, ownLP: Number.isFinite(ownLP) ? ownLP : null, opponentLP: Number.isFinite(opponentLP) ? opponentLP : null, opponentLPReduction: Number.isFinite(opponentLP) && Number.isFinite(opponentLPBaseline) ? Math.max(0, opponentLPBaseline - opponentLP) : null, responses: (transcript.responses || []).length, basis: 'OBSERVED_NATIVE_QUERY_AND_MESSAGES', interruptionsEstimated: false, winRateEstimated: false };
  }
  function rank(line, goal) {
    var m = line.metrics;
    return goal === 'damage' ? [Number(m.won), m.damageToOpponent, m.opponentLPReduction || 0, m.visibleAttack, m.handAndFieldCards, m.ownLP || 0, -m.responses] : [Number(m.won), m.handAndFieldCards, m.handCards, m.visibleAttack, m.ownLP || 0, -m.responses];
  }
  function compare(a, b, goal) {
    var x = rank(a, goal), y = rank(b, goal);
    for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i];
    return a.discoveryIndex - b.discoveryIndex;
  }
  function declarationSignature(decisions, transcript) {
    var responseTypes = { 140: 16, 141: 17, 142: 18, 143: 19 };
    return decisions.filter(function (decision) {
      return responseTypes[decision.promptType] !== undefined && decision.response?.type === responseTypes[decision.promptType];
    }).map(function (decision) {
      // The native declaration is retained even when it has not changed a
      // queried field yet. This is display identity, never a state-search key
      // or an input to an observable policy's action selection.
      var before = transcript.snapshots[decision.index + 1], chain = before?.field?.chain || [];
      var source = chain.map(function (entry) {
        var value = {};
        ['code','controller','location','triggering_controller','triggering_location','description'].forEach(function (key) {
          if (entry[key] !== undefined) value[key] = entry[key];
        });
        return value;
      });
      var value = { player: decision.player, promptType: decision.promptType, response: decision.response, source: source };
      // The native ANNOUNCE_NUMBER response stores the index, not the number.
      if (decision.promptType === 143) value.declaredValue = decision.prompt.options[decision.response.value];
      return value;
    });
  }
  function presentationKey(snapshot, metrics, runtime, decisions, transcript) {
    // This is only a final-result presentation grouping, never a search key.
    // Keep queried cards/resources and remaining deck multisets. Hand/deck
    // order and field placement variants are grouped only at presentation;
    // their columns and later interactions are not certified equivalent.
    var zones = snapshot.zones.map(function (zone) {
      var cards = zone.cards;
      if (zone.location === 4 || zone.location === 8) cards = cards.filter(Boolean).map(function(card){var view=Object.assign({},card);delete view.sequence;return view;});
      if (zone.location === 1 || zone.location === 2 || zone.location === 4 || zone.location === 8) cards = cards.slice().sort(function (a,b) {
        var x = runtime.stableStringify(a), y = runtime.stableStringify(b);
        return x < y ? -1 : x > y ? 1 : 0;
      });
      return Object.assign({}, zone, { cards: cards });
    });
    var field=Object.assign({},snapshot.field,{players:(snapshot.field.players||[]).map(function(player){var view=Object.assign({},player);for(var key of ['monsters','spells'])if(Array.isArray(view[key]))view[key]=view[key].filter(Boolean).slice().sort(function(a,b){return runtime.stableStringify(a).localeCompare(runtime.stableStringify(b));});return view;})});
    return runtime.stableStringify({ field: field, zones: zones, materials: snapshot.materials || [], pendingPrompt: snapshot.pendingPrompt, turn: snapshot.turn, phase: snapshot.phase, damageToOpponent: metrics.damageToOpponent, declarations: declarationSignature(decisions, transcript) });
  }
  async function replay(line, options, deps) {
    deps = dependencies(deps);
    options = options || {};
    var R = deps.runtime;
    if (!object(line) || line.schema !== VERSION || !Array.isArray(line.decisions) || !object(line.transcript)) throw error('INVALID_SEARCH_LINE');
    var H,history=null;
    if(options.history!==undefined&&options.history!==null){H=historyApi(deps);history=await H.prepare(options.history,{runtimeOptions:options.runtimeOptions,signal:options.signal,shouldCancel:options.shouldCancel},deps);}
    if(Boolean(line.verifiedHistory)!==Boolean(history))throw error('SEARCH_HISTORY_REQUIRED');
    if(!history&&line.historyResponseCount!==undefined)throw error('SEARCH_HISTORY_MISMATCH');
    if(history&&(!R.stableStringify(line.verifiedHistory)||R.stableStringify(line.verifiedHistory)!==R.stableStringify(history.descriptor)||line.historyResponseCount!==history.responseCount))throw error('SEARCH_HISTORY_MISMATCH');
    var declaration = declarationOf({ perspective: line.perspective, goal: line.goal, opponentPolicy: line.opponentPolicy, context: line.context, ownTurns: line.ownTurns },history?.descriptor);
    var config = limitsOf(line.searchLimits), configured = optionsFor(options.runtimeOptions, declaration, R);
    if (options.context !== undefined && R.stableStringify(options.context) !== R.stableStringify(line.context)) throw error('SEARCH_CONTEXT_MISMATCH');
    if (R.stableStringify(line.binding) !== R.stableStringify(configured.binding) || R.stableStringify(line.transcript.spec.searchDeclaration) !== R.stableStringify(R.encode(declaration))) throw error('SEARCH_DECLARATION_MISMATCH');
    if (line.decisions.length !== line.transcript.responses.length || line.transcript.snapshots.length !== line.decisions.length + 2) throw error('SEARCH_DECISIONS_MISMATCH');
    if (!line.decisions.some(function (decision) { return meaningfulDecision(decision, declaration.perspective); })) throw error('NO_GAMEPLAY_IN_LINE', 'Phase advances, shuffles and declines alone are not displayed plays.');
    var enumerateOptions = enumerationOptions(config, configured, deps.decisions, declaration.perspective),historyCount=history?.responseCount||0;
    if(history){var recorded=H.decisions(history);for(var at=0;at<historyCount;at++)if(R.stableStringify(recorded[at])!==R.stableStringify(line.decisions[at])||R.stableStringify(recorded[at].response)!==R.stableStringify(line.transcript.responses[at]))throw error('SEARCH_HISTORY_MISMATCH');}
    for (var i = historyCount; i < line.decisions.length; i++) {
      var before = R.decode(line.transcript.snapshots[i + 1]), prompt = before.pendingPrompt, response = line.transcript.responses[i], choice = null;
      if (!prompt) throw error('SEARCH_DECISIONS_MISMATCH');
      if (prompt.type === 142 && typeof deps.decisions.matchAnnouncement === 'function' && !isWarmup(before, declaration) && (prompt.player === declaration.perspective || declaration.opponentPolicy === 'explore-declared')) {
        // A saved native name need not occur before today's search truncation
        // point. Validate that exact name against the full data/opcode contract
        // and still require the complete fresh native replay below.
        var matched;
        try { matched = deps.decisions.matchAnnouncement(prompt, R.decode(response), enumerateOptions); }
        catch (_) { matched = null; }
        if (matched?.pass === true && matched.status === 'ANNOUNCEMENT_CANDIDATE_MATCHED') {
          choice = matched.choice;
          if (choice && prompt.player !== declaration.perspective) choice = Object.assign({}, choice, { opponentExplorationApplied: true });
        }
      } else {
        var enumeration = choicesFor(before, declaration, enumerateOptions, deps);
        choice = enumeration.choices.find(function (candidate) { return R.stableStringify(R.encode(candidate.response)) === R.stableStringify(response); });
      }
      if (!choice || R.stableStringify(decisionOf(prompt, choice, i, R)) !== R.stableStringify(line.decisions[i]) || R.stableStringify(R.encode(choice.response)) !== R.stableStringify(response)) throw error('SEARCH_DECISIONS_MISMATCH');
    }
    if (R.stableStringify(line.actions) !== R.stableStringify(line.decisions)) throw error('SEARCH_ACTIONS_MISMATCH');
    var replayOptions = Object.assign({}, configured);
    delete replayOptions.readyCore;
    var proof = await R.replay(replayOptions, line.transcript);
    if (proof.matches !== true) throw error('FINAL_REPLAY_REJECTED');
    var snapshot = proof.snapshot, clock = turnClock(snapshot, declaration, proof.transcript), terminal = terminalOf(snapshot, declaration, clock), metrics = observedMetrics(snapshot, R.decode(proof.transcript), declaration.perspective,history);
    if (!terminal || terminal !== line.terminalReason || line.horizon !== declaration.horizon || line.perspective !== declaration.perspective || line.firstOwnTurn !== undefined && line.firstOwnTurn !== (clock ? clock.firstOwnTurnNumber : declaration.perspective + 1) || declaration.ownTurns && (line.turnCounting !== declaration.turnCounting || line.lastOwnTurnNumber !== clock.lastOwnTurnNumber || line.observedOwnTurnsStarted !== clock.observedOwnTurnsStarted) || R.stableStringify(metrics) !== R.stableStringify(line.metrics) || R.stableStringify(line.snapshots) !== R.stableStringify(proof.transcript.snapshots)) throw error('SEARCH_OUTCOME_MISMATCH');
    return { pass: true, status: 'NATIVE_REPLAY_MATCHED', matches: true, binding: configured.binding, terminalReason: terminal, metrics: metrics, snapshot: R.encode(snapshot), snapshots: proof.transcript.snapshots, transcript: proof.transcript };
  }
  async function search(request, deps) {
    request = request || {};
    var stats = { nodes: 0, enqueued: 1, rejectedNativeResponses: 0, terminalCandidates: 0, skippedNoPlayOutcomes: 0, presentationDuplicates: 0, verifiedLines: 0, replayRejectedLines: 0, elapsedMs: 0, verificationMs: 0 };
    var coverage = { globalOptimalityProven: false, universalCoverageProven: false, exhaustiveNativeCertificate: false, candidateEnumerationComplete: true, exploredFrontierExhausted: false, stopReasons: [], gaps: [], gapCount: 0, stateDeduplication: 'NONE_PREFIX_HISTORY_PRESERVED', presentationRequires: 'AT_LEAST_ONE_MEANINGFUL_OWN_NATIVE_DECISION', presentationDeduplication: 'OBSERVED_TERMINAL_DISPLAY_ONLY_NOT_INTERNAL_STATE_EQUIVALENCE', presentationDeclarationIdentity: 'ORDERED_NATIVE_DECLARATIONS_WITH_PUBLIC_EFFECT_SOURCE', presentationGroupingExclusions: ['Hand/deck order; remaining card multisets are retained.', 'Field placement variants are grouped only for display; column interactions and later continuations may differ.', 'Hidden usage/history may differ; final display grouping does not certify internal-state equivalence.'], internalStateFullyObservable: false };
    var R,H,history=null,historyDecisions=[], now = deps?.now || Date.now, started = now(),explorationStarted=started, declaration, limits, configured;
    function stop(reason) { coverage.candidateEnumerationComplete = false; if (!coverage.stopReasons.includes(reason)) coverage.stopReasons.push(reason); }
    function gap(code, detail) { coverage.gapCount++; coverage.candidateEnumerationComplete = false; if (coverage.gaps.length < 64) coverage.gaps.push({ code: code, detail: detail }); }
    function cancelled() { if (request.signal?.aborted || request.shouldCancel?.()) throw error('CANCELLED'); }
    function failure(cause) { stats.elapsedMs = Math.max(0, now() - started); return { pass: false, status: cause.code || 'NATIVE_SEARCH_FAILED', issues: [String(cause.message || cause)], lines: [], stats: stats, coverage: coverage }; }
    try {
      deps = dependencies(deps); R = deps.runtime;
      if(request.history!==undefined&&request.history!==null){H=historyApi(deps);history=await H.prepare(request.history,{runtimeOptions:request.runtimeOptions,signal:request.signal,shouldCancel:request.shouldCancel},deps);historyDecisions=H.decisions(history);stats.historyPreparationMs=Math.max(0,now()-started);stats.historyResponseCount=history.responseCount;}
      declaration = R.decode(R.encode(declarationOf(request,history?.descriptor)));
      limits = limitsOf(request.limits, declaration.ownTurns || 1);
      configured = optionsFor(request.runtimeOptions, declaration, R);
      explorationStarted=now();
      var openingBucket=JSON.stringify(['opening',[]]);
      var queue = [{decisions:[],priority:0,strategyGroup:'opening',opponentCommandPath:[],strategyBucket:openingBucket}], groupOrder=[openingBucket],groupCursor=0,candidates = [], presentationKeys = new WeakMap(), enumerateOptions = enumerationOptions(limits, configured, deps.decisions, declaration.perspective);
      function takeNode(){
        // Share work across initiating own actions and the first declared
        // command of each rival turn. Native procedure priority stays within
        // each bucket so a phase pass cannot monopolize rival alternatives.
        // Every history remains separate: these buckets only schedule work.
        for(var attempt=0;attempt<groupOrder.length;attempt++){
          var group=groupOrder[groupCursor++%groupOrder.length],selected=-1;
          for(var at=0;at<queue.length;at++)if(queue[at].strategyBucket===group&&(selected<0||queue[at].priority>queue[selected].priority||queue[at].priority===queue[selected].priority&&queue[at].decisions.length>queue[selected].decisions.length))selected=at;
          if(selected>=0)return queue.splice(selected,1)[0];
        }
        return queue.shift();
      }
      function strategyGroup(node,decision){
        if(node.strategyGroup!=='opening'||!meaningfulDecision(decision,declaration.perspective))return node.strategyGroup;
        var response=decision.response||{},codes=(decision.selectionRefs||[]).map(function(ref){return ref.code;}).filter(Number.isInteger).sort(function(a,b){return a-b;});
        return String(decision.promptType)+':'+String(response.action??response.type)+':'+codes.join(',');
      }
      function childNode(snapshot,choice,prefix,node,decision){
        var group=strategyGroup(node,decision),path=node.opponentCommandPath,prompt=snapshot.pendingPrompt,turn=snapshot.turn;
        if(declaration.opponentPolicy==='explore-declared'&&!isWarmup(snapshot,declaration)&&turn&&turn.player!==declaration.perspective&&prompt.player===turn.player&&(prompt.type===10||prompt.type===11)&&!path.some(function(command){return command[0]===turn.number;})){
          var codes=(decision.selectionRefs||[]).map(function(ref){return ref.code;}).filter(Number.isInteger).sort(function(a,b){return a-b;});
          path=path.concat([[turn.number,prompt.type,decision.response.action,codes]]);
        }
        return{decisions:prefix.concat([decision]),priority:continuationPriority(snapshot,choice,prefix,node,declaration),strategyGroup:group,opponentCommandPath:path,strategyBucket:JSON.stringify([group,path])};
      }
      var yieldControl = deps.yieldControl || function () { return new Promise(function (resolve) { setTimeout(resolve, 0); }); };
      while (queue.length) {
        cancelled();
        if (stats.nodes >= limits.maxNodes) { stop('max-nodes'); break; }
        if (now() - explorationStarted >= limits.maxMs) { stop('max-ms-search'); break; }
        var node=takeNode(),prefix=node.decisions, instance, snapshot;
        stats.nodes++;
        try {
          instance = await R.create(configured);
          cancelled(); snapshot = await instance.start();
          if (snapshot.turn?.player !== 0 || snapshot.turn?.number !== 1) throw error('FIRST_PLAYER_TURN_REQUIRED');
          if(history)snapshot=await H.apply(history,instance,{snapshot:snapshot,signal:request.signal,shouldCancel:request.shouldCancel});
          for (var decision of prefix) {
            cancelled();
            if (R.stableStringify(R.encode(snapshot.pendingPrompt)) !== R.stableStringify(decision.prompt)) throw error('PREFIX_REPLAY_MISMATCH');
            snapshot = await instance.respond(R.decode(decision.response));
          }
          cancelled();
          var transcript = declaration.ownTurns ? instance.getTranscript() : null;
          var clock = turnClock(snapshot, declaration, transcript);
          var terminal = terminalOf(snapshot, declaration, clock);
          if (terminal) {
            if (!transcript) transcript = instance.getTranscript();
            var discoveryIndex = stats.terminalCandidates++;
            if (!prefix.some(function (decision) { return meaningfulDecision(decision, declaration.perspective); })) stats.skippedNoPlayOutcomes++;
            else {
              var line = { schema: VERSION, binding: R.encode(configured.binding), context: declaration.context, perspective: declaration.perspective, firstOwnTurn: declaration.perspective + 1, goal: declaration.goal, opponentPolicy: declaration.opponentPolicy, horizon: declaration.horizon, searchLimits: limits, terminalReason: terminal, transcript: transcript, snapshots: transcript.snapshots, decisions: historyDecisions.concat(prefix), actions: historyDecisions.concat(prefix), metrics: observedMetrics(snapshot, R.decode(transcript), declaration.perspective,history), discoveryIndex: discoveryIndex };
              if(history)Object.assign(line,{verifiedHistory:history.descriptor,historyResponseCount:history.responseCount});
              if (declaration.ownTurns) Object.assign(line, { ownTurns: declaration.ownTurns, turnCounting: declaration.turnCounting, firstOwnTurn: clock.firstOwnTurnNumber, lastOwnTurnNumber: clock.lastOwnTurnNumber, observedOwnTurnsStarted: clock.observedOwnTurnsStarted });
              var key = presentationKey(snapshot, line.metrics, R, line.decisions, transcript), equivalent = candidates.findIndex(function (candidate) { return presentationKeys.get(candidate) === key; });
              if (equivalent >= 0) {
                stats.presentationDuplicates++;
                if (compare(line, candidates[equivalent], declaration.goal) < 0) { candidates[equivalent] = line; presentationKeys.set(line, key); }
              } else { candidates.push(line); presentationKeys.set(line, key); }
              candidates.sort(function (a,b) { return compare(a,b,declaration.goal); });
              if (candidates.length > limits.maxLines) candidates.length = limits.maxLines;
            }
          } else if (prefix.length >= limits.maxResponses) stop('max-responses');
          else {
            var prompt = snapshot.pendingPrompt, enumeration = choicesFor(snapshot, declaration, enumerateOptions, deps), choices = enumeration.choices;
            if (!enumeration.complete) {
              coverage.candidateEnumerationComplete = false;
              (enumeration.stopReasons || []).forEach(function (reason) { stop('enumeration:' + reason); });
            }
            var children=choices.map(function(choice){var decision=decisionOf(prompt,choice,prefix.length+historyDecisions.length,R);return childNode(snapshot,choice,prefix,node,decision);});
            children.sort(function(a,b){return b.priority-a.priority;});
            var prioritized=[];
            for (var child of children) {
              if (queue.length+prioritized.length >= limits.maxQueue) { stop('max-queue'); break; }
              if(!groupOrder.includes(child.strategyBucket))groupOrder.push(child.strategyBucket);
              if(child.priority>0)prioritized.push(child);else queue.push(child);
              stats.enqueued++;
            }
            queue=queue.concat(prioritized);
          }
        } catch (cause) {
          if (cause.code === 'CANCELLED') throw cause;
          if (cause.code === 'MSG_RETRY') stats.rejectedNativeResponses++;
          else gap(cause.code || 'CORE_FAILURE', String(cause.message || cause));
        } finally { if (instance) await instance.destroy(); }
        if (typeof request.onProgress === 'function') request.onProgress({ nodes: stats.nodes, frontier: queue.length, terminalCandidates: stats.terminalCandidates, gapCount: coverage.gapCount });
        await yieldControl();
      }
      coverage.exploredFrontierExhausted = queue.length === 0;
      cancelled();
      var verificationStart = now(), lines = [];
      for (var candidate of candidates) {
        cancelled();
        try {
          var verified = await replay(candidate, { runtimeOptions: request.runtimeOptions, context: declaration.context,history:request.history }, deps);
          cancelled(); candidate.replay = verified; lines.push(candidate); stats.verifiedLines++;
        } catch (cause) {
          if (cause.code === 'CANCELLED') throw cause;
          stats.replayRejectedLines++; gap(cause.code || 'FINAL_REPLAY_REJECTED', String(cause.message || cause));
        }
        await yieldControl();
      }
      cancelled();
      stats.verificationMs = Math.max(0, now() - verificationStart); stats.elapsedMs = Math.max(0, now() - started);
      var assumptions = [declaration.opponentPolicy === 'pass-optional' ? 'Opponent declines optional chains/effects and passes phases during declared intermediate opponent turns; mandatory choices remain gaps.' : 'Each line is conditional on the shown decisions of the declared opponent; exploration is not adversarial minimax.', 'A turn boundary is observed at the first native pause after the selected player’s declared final turn ends; automatic native actions may already have occurred.', 'Ranking compares observed resources or damage among discovered verified lines only.', 'Phase advances, draws, mandatory end-turn discards, shuffles and optional declines alone are excluded from displayed plays.'];
      assumptions.push('Announcement traversal prioritizes identities already present in the explicit physical scenario; no undeclared hidden cards or best declaration are inferred.');
      if(history)assumptions.push('The complete prior native response history is replayed from the original physical decks before each continuation; new policy and metrics apply only after its final pause.');
      if (declaration.perspective === 1&&!history) assumptions.push('The native first player passes phases and both players decline optional effects during the recorded first-turn warmup; forced choices remain unsupported. The second-player draw is performed by the native core.');
      var scope = { schema: VERSION, perspective: declaration.perspective, firstOwnTurn: declaration.perspective + 1, ownTurns: declaration.ownTurns || 1, lastOwnTurnNumber: declaration.perspective + 1, firstOwnTurnOnly: !declaration.ownTurns, horizon: declaration.horizon, goal: declaration.goal, opponentPolicy: declaration.opponentPolicy, traversal:'BOUNDED_HISTORY_ACTION_ROUND_ROBIN_WITH_NATIVE_PROCEDURE_COMPLETION',conditionalOnOpponentChoices: declaration.opponentPolicy === 'explore-declared', adversarialRobustnessProven: false, assumptions: assumptions, meaningfulPlayRequired: true, maxResults: limits.maxLines, competitiveProvisional: true, timing: 'maxMs bounds exploration; fresh replay of up to five selected lines is additional.' };
      Object.assign(scope, { announcementCandidatePriorityBasis: 'DECLARED_PHYSICAL_CARD_CODES_WITHIN_NATIVE_UNIVERSE', announcementRankingIsConditionalHeuristic: true, bestDeclarationProven: false });
      if(history)Object.assign(scope,{verifiedHistory:history.descriptor,historyResponseCount:history.responseCount,startsFromVerifiedNativeHistory:true,firstOwnTurnOnly:false,historyPreservesNativeUsageAndPendingEffects:true,damageIncludesPriorHistory:false,timing:'maxMs bounds continuation exploration; prior native-history validation and fresh replays are additional.'});
      if (declaration.ownTurns) {
        var firstTurns = Array.from(new Set(lines.map(function(line){return line.firstOwnTurn;}).filter(Number.isInteger))).sort(function(a,b){return a-b;}), lastTurns = Array.from(new Set(lines.map(function(line){return line.lastOwnTurnNumber;}).filter(Number.isInteger))).sort(function(a,b){return a-b;});
        Object.assign(scope,{turnCounting:declaration.turnCounting,firstOwnTurn:firstTurns.length===1?firstTurns[0]:null,lastOwnTurnNumber:lastTurns.length===1?lastTurns[0]:null,observedLastOwnTurnNumbers:lastTurns,nominalLastOwnTurnNumber:(history?history.descriptor.resumeTurnNumber+(history.descriptor.resumeTurnPlayer===declaration.perspective?0:1):declaration.perspective+1)+2*(declaration.ownTurns-1)});
      }
      if(history)Object.assign(scope,{firstOwnTurnNumber:scope.firstOwnTurn,initialFirstOwnTurnNumber:declaration.perspective+1});
      return { pass: lines.length > 0, status: lines.length ? coverage.stopReasons.length || coverage.gapCount ? 'VERIFIED_LIMITED_LINES' : 'VERIFIED_SCOPED_LINES' : 'NO_VERIFIED_TERMINAL_LINES', issues: coverage.gaps.map(function (item) { return item.code + ': ' + item.detail; }), lines: lines, candidateCount: lines.length, stats: stats, coverage: coverage, scope: scope };
    } catch (cause) { return failure(cause); }
  }
  return Object.freeze({ version: VERSION, search: search, replay: replay, observedMetrics: observedMetrics });
});

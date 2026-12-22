/* Bounded first-own-turn exploration of the injected native runtime.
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
  var DEFAULTS = { maxNodes: 160, maxResponses: 32, maxMs: 4000, maxChoices: 256, maxWork: 10000, maxQueue: 512, maxLines: 5 };
  function error(code, message) { return Object.assign(new Error(message || code), { code: code }); }
  function object(value) { return value && typeof value === 'object' && !Array.isArray(value); }
  function dependencies(value) {
    if (!value || !value.runtime || ['create','replay','encode','decode','stableStringify'].some(function (key) { return typeof value.runtime[key] !== 'function'; }) || typeof value.decisions?.enumerate !== 'function') throw error('SEARCH_DEPENDENCIES_REQUIRED');
    return value;
  }
  function limitsOf(value) {
    value = value || {};
    var out = {};
    Object.keys(DEFAULTS).forEach(function (key) {
      var number = value[key] === undefined ? DEFAULTS[key] : value[key];
      if (!Number.isSafeInteger(number) || number < 1 || number > (key === 'maxMs' ? 120000 : key === 'maxNodes' || key === 'maxQueue' ? 10000 : key === 'maxResponses' ? 256 : key === 'maxLines' ? 5 : 100000)) throw error('INVALID_SEARCH_LIMIT', key);
      out[key] = number;
    });
    return out;
  }
  function declarationOf(request) {
    var perspective = request.perspective === undefined ? 0 : request.perspective;
    if (perspective !== 0 && perspective !== 1) throw error('SEARCH_PERSPECTIVE_UNSUPPORTED', 'Declare native player zero or one explicitly.');
    var goal = request.goal === undefined ? 'resources' : request.goal;
    if (goal !== 'resources' && goal !== 'damage') throw error('SEARCH_GOAL_UNSUPPORTED');
    if (!['pass-optional','explore-declared'].includes(request.opponentPolicy)) throw error('OPPONENT_POLICY_REQUIRED', 'Declare optional passes or exploration of the declared opponent explicitly.');
    if (!object(request.context)) throw error('SEARCH_CONTEXT_REQUIRED');
    return { schema: VERSION, perspective: perspective, horizon: HORIZON, goal: goal, opponentPolicy: request.opponentPolicy, context: request.context };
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
  function isWarmup(snapshot, declaration) {
    return declaration.perspective === 1 && snapshot.turn && snapshot.turn.number < 2;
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
  function enumerationOptions(limits, runtimeOptions) {
    var map = runtimeOptions.cardDataMap;
    var pool = map instanceof Map ? Array.from(map.keys()) : Object.keys(map || {});
    return { maxChoices: limits.maxChoices, maxWork: limits.maxWork, cardPool: pool.map(Number).sort(function (a,b) { return a-b; }), cardPoolComplete: true };
  }
  function decisionOf(prompt, choice, index, runtime) {
    var decision = { type: 'NATIVE_RESPONSE', index: index, player: prompt.player, promptType: prompt.type, prompt: prompt, response: choice.response, label: choice.label, selectionRefs: choice.selectionRefs || [], opponentPolicyApplied: choice.opponentPolicyApplied === true };
    if (choice.warmupPolicyApplied === true) decision.warmupPolicyApplied = true;
    if (choice.opponentExplorationApplied === true) decision.opponentExplorationApplied = true;
    return runtime.encode(decision);
  }
  function terminalOf(snapshot, declaration) {
    if (snapshot.status === 'ENDED') return 'DUEL_ENDED';
    if (snapshot.turn && snapshot.turn.number > declaration.perspective + 1) return HORIZON;
    return null;
  }
  function meaningfulDecision(decision, perspective) {
    if (decision.player !== perspective || decision.warmupPolicyApplied === true) return false;
    var response = decision.response || {};
    if (decision.promptType === 11) return response.type === 1 && Number.isInteger(response.action) && response.action >= 0 && response.action <= 5;
    if (decision.promptType === 10) return response.type === 0 && Number.isInteger(response.action) && response.action >= 0 && response.action <= 1;
    // Placement/position choices alone do not initiate a play. Neither do
    // optional declines, cancellations or keeping an existing sort order.
    if (decision.promptType === 18 || decision.promptType === 19 || decision.promptType === 24) return false;
    if (response.yes === false || response.index === null || response.indicies === null || response.codes === null || response.order === null) return false;
    return true;
  }
  function continuationPriority(snapshot, choice, prefix, parent, declaration) {
    var prompt=snapshot.pendingPrompt,response=choice.response,own=prompt.player===declaration.perspective;
    var played=prefix.some(function(decision){return meaningfulDecision(decision,declaration.perspective);});
    if(own&&prompt.type===11){
      if(response.action===7&&played)return 1;
      if(response.action===6&&declaration.goal==='damage'&&snapshot.zones.some(function(zone){return zone.controller===declaration.perspective&&zone.location===4&&zone.cards.some(function(card){return card&&(card.position&1);});}))return 2;
      return 0;
    }
    if(own&&prompt.type===10){
      if(response.action===1&&declaration.goal==='damage')return 3;
      if(response.action===3&&played)return 1;
      return 0;
    }
    return parent.priority>0?1:0;
  }
  function choicesFor(snapshot, declaration, enumerateOptions, deps) {
    var prompt = snapshot.pendingPrompt;
    if (!prompt) throw error('UNSUPPORTED_PROMPT');
    if (isWarmup(snapshot, declaration)) return { choices: [warmupChoice(snapshot)], complete: true };
    if (prompt.player !== declaration.perspective && declaration.opponentPolicy === 'pass-optional') return { choices: [opponentChoice(prompt)], complete: true };
    var enumeration = deps.decisions.enumerate(prompt, enumerateOptions);
    if (enumeration.unsupportedPrompt) throw error('UNSUPPORTED_PROMPT', JSON.stringify(enumeration.unsupportedPrompt));
    if (!enumeration.choices.length) throw error('NO_PROTOCOL_CANDIDATES');
    if (prompt.player !== declaration.perspective) enumeration = Object.assign({}, enumeration, { choices: enumeration.choices.map(function (choice) { return Object.assign({}, choice, { opponentExplorationApplied: true }); }) });
    return enumeration;
  }
  function observedMetrics(snapshot, transcript, perspective) {
    perspective = perspective === undefined ? 0 : perspective;
    var zones = snapshot.zones || [], own = function (location) { return zones.filter(function (zone) { return zone.controller === perspective && zone.location === location; }).flatMap(function (zone) { return (zone.cards || []).filter(Boolean); }); };
    var monsters = own(4), spells = own(8), hand = own(2);
    var faceup = monsters.filter(function (card) { return typeof card.position === 'number' && (card.position & 5) !== 0; });
    var players = snapshot.field?.players || [], initial = transcript.spec || {}, ownLP = players[perspective]?.lp, opponentLP = players[1-perspective]?.lp;
    var win = (transcript.messages || []).some(function (message) { return message.type === 5 && message.player === perspective; });
    var damage = (transcript.messages || []).filter(function (message) { return message.type === 91 && message.player === 1-perspective && Number.isFinite(message.amount); }).reduce(function (sum, message) { return sum + message.amount; }, 0);
    return { won: win, handCards: hand.length, fieldCards: monsters.length + spells.length, handAndFieldCards: hand.length + monsters.length + spells.length, faceupMonsters: faceup.length, visibleAttack: faceup.reduce(function (sum, card) { return sum + (Number.isFinite(card.attack) ? Math.max(0, card.attack) : 0); }, 0), damageToOpponent: damage, ownLP: Number.isFinite(ownLP) ? ownLP : null, opponentLP: Number.isFinite(opponentLP) ? opponentLP : null, opponentLPReduction: Number.isFinite(opponentLP) && Number.isFinite(initial[perspective === 0 ? 'team2' : 'team1']?.startingLP) ? Math.max(0, initial[perspective === 0 ? 'team2' : 'team1'].startingLP - opponentLP) : null, responses: (transcript.responses || []).length, basis: 'OBSERVED_NATIVE_QUERY_AND_MESSAGES', interruptionsEstimated: false, winRateEstimated: false };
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
  function presentationKey(snapshot, metrics, runtime) {
    // This is only a final-result presentation grouping, never a search key.
    // Keep the exact queried cards/resources, including the remaining deck
    // multiset. Hand/deck ordering is omitted solely to avoid display variants.
    var zones = snapshot.zones.map(function (zone) {
      var cards = zone.cards;
      if (zone.location === 1 || zone.location === 2) cards = cards.slice().sort(function (a,b) {
        var x = runtime.stableStringify(a), y = runtime.stableStringify(b);
        return x < y ? -1 : x > y ? 1 : 0;
      });
      return Object.assign({}, zone, { cards: cards });
    });
    return runtime.stableStringify({ field: snapshot.field, zones: zones, materials: snapshot.materials || [], pendingPrompt: snapshot.pendingPrompt, turn: snapshot.turn, phase: snapshot.phase, damageToOpponent: metrics.damageToOpponent });
  }
  async function replay(line, options, deps) {
    deps = dependencies(deps);
    options = options || {};
    var R = deps.runtime;
    if (!object(line) || line.schema !== VERSION || !Array.isArray(line.decisions) || !object(line.transcript)) throw error('INVALID_SEARCH_LINE');
    var declaration = declarationOf({ perspective: line.perspective, goal: line.goal, opponentPolicy: line.opponentPolicy, context: line.context });
    var config = limitsOf(line.searchLimits), configured = optionsFor(options.runtimeOptions, declaration, R);
    if (options.context !== undefined && R.stableStringify(options.context) !== R.stableStringify(line.context)) throw error('SEARCH_CONTEXT_MISMATCH');
    if (R.stableStringify(line.binding) !== R.stableStringify(configured.binding) || R.stableStringify(line.transcript.spec.searchDeclaration) !== R.stableStringify(R.encode(declaration))) throw error('SEARCH_DECLARATION_MISMATCH');
    if (line.decisions.length !== line.transcript.responses.length || line.transcript.snapshots.length !== line.decisions.length + 2) throw error('SEARCH_DECISIONS_MISMATCH');
    if (!line.decisions.some(function (decision) { return meaningfulDecision(decision, declaration.perspective); })) throw error('NO_GAMEPLAY_IN_LINE', 'Phase advances, shuffles and declines alone are not displayed plays.');
    var enumerateOptions = enumerationOptions(config, configured);
    for (var i = 0; i < line.decisions.length; i++) {
      var before = R.decode(line.transcript.snapshots[i + 1]), prompt = before.pendingPrompt, response = line.transcript.responses[i], choice;
      if (!prompt) throw error('SEARCH_DECISIONS_MISMATCH');
      var enumeration = choicesFor(before, declaration, enumerateOptions, deps);
      choice = enumeration.choices.find(function (candidate) { return R.stableStringify(R.encode(candidate.response)) === R.stableStringify(response); });
      if (!choice || R.stableStringify(decisionOf(prompt, choice, i, R)) !== R.stableStringify(line.decisions[i]) || R.stableStringify(R.encode(choice.response)) !== R.stableStringify(response)) throw error('SEARCH_DECISIONS_MISMATCH');
    }
    if (R.stableStringify(line.actions) !== R.stableStringify(line.decisions)) throw error('SEARCH_ACTIONS_MISMATCH');
    var replayOptions = Object.assign({}, configured);
    delete replayOptions.readyCore;
    var proof = await R.replay(replayOptions, line.transcript);
    if (proof.matches !== true) throw error('FINAL_REPLAY_REJECTED');
    var snapshot = proof.snapshot, terminal = terminalOf(snapshot, declaration), metrics = observedMetrics(snapshot, R.decode(proof.transcript), declaration.perspective);
    if (!terminal || terminal !== line.terminalReason || line.horizon !== HORIZON || line.perspective !== declaration.perspective || line.firstOwnTurn !== undefined && line.firstOwnTurn !== declaration.perspective + 1 || R.stableStringify(metrics) !== R.stableStringify(line.metrics) || R.stableStringify(line.snapshots) !== R.stableStringify(proof.transcript.snapshots)) throw error('SEARCH_OUTCOME_MISMATCH');
    return { pass: true, status: 'NATIVE_REPLAY_MATCHED', matches: true, binding: configured.binding, terminalReason: terminal, metrics: metrics, snapshot: R.encode(snapshot), snapshots: proof.transcript.snapshots, transcript: proof.transcript };
  }
  async function search(request, deps) {
    request = request || {};
    var stats = { nodes: 0, enqueued: 1, rejectedNativeResponses: 0, terminalCandidates: 0, skippedNoPlayOutcomes: 0, presentationDuplicates: 0, verifiedLines: 0, replayRejectedLines: 0, elapsedMs: 0, verificationMs: 0 };
    var coverage = { globalOptimalityProven: false, universalCoverageProven: false, exhaustiveNativeCertificate: false, candidateEnumerationComplete: true, exploredFrontierExhausted: false, stopReasons: [], gaps: [], gapCount: 0, stateDeduplication: 'NONE_PREFIX_HISTORY_PRESERVED', presentationRequires: 'AT_LEAST_ONE_MEANINGFUL_OWN_NATIVE_DECISION', presentationDeduplication: 'OBSERVED_TERMINAL_DISPLAY_ONLY_NOT_INTERNAL_STATE_EQUIVALENCE', presentationGroupingExclusions: ['Hand/deck order; remaining card multisets are retained.', 'Hidden usage/history may differ; final display grouping does not certify internal-state equivalence.'], internalStateFullyObservable: false };
    var R, now = deps?.now || Date.now, started = now(), declaration, limits, configured;
    function stop(reason) { coverage.candidateEnumerationComplete = false; if (!coverage.stopReasons.includes(reason)) coverage.stopReasons.push(reason); }
    function gap(code, detail) { coverage.gapCount++; coverage.candidateEnumerationComplete = false; if (coverage.gaps.length < 64) coverage.gaps.push({ code: code, detail: detail }); }
    function cancelled() { if (request.signal?.aborted || request.shouldCancel?.()) throw error('CANCELLED'); }
    function failure(cause) { stats.elapsedMs = Math.max(0, now() - started); return { pass: false, status: cause.code || 'NATIVE_SEARCH_FAILED', issues: [String(cause.message || cause)], lines: [], stats: stats, coverage: coverage }; }
    try {
      deps = dependencies(deps); R = deps.runtime;
      declaration = R.decode(R.encode(declarationOf(request)));
      limits = limitsOf(request.limits);
      configured = optionsFor(request.runtimeOptions, declaration, R);
      var queue = [{decisions:[],priority:0}], candidates = [], presentationKeys = new WeakMap(), enumerateOptions = enumerationOptions(limits, configured);
      var yieldControl = deps.yieldControl || function () { return new Promise(function (resolve) { setTimeout(resolve, 0); }); };
      while (queue.length) {
        cancelled();
        if (stats.nodes >= limits.maxNodes) { stop('max-nodes'); break; }
        if (now() - started >= limits.maxMs) { stop('max-ms-search'); break; }
        var node=queue.shift(),prefix=node.decisions, instance, snapshot;
        stats.nodes++;
        try {
          instance = await R.create(configured);
          cancelled(); snapshot = await instance.start();
          if (snapshot.turn?.player !== 0 || snapshot.turn?.number !== 1) throw error('FIRST_PLAYER_TURN_REQUIRED');
          for (var decision of prefix) {
            cancelled();
            if (R.stableStringify(R.encode(snapshot.pendingPrompt)) !== R.stableStringify(decision.prompt)) throw error('PREFIX_REPLAY_MISMATCH');
            snapshot = await instance.respond(R.decode(decision.response));
          }
          cancelled();
          var terminal = terminalOf(snapshot, declaration);
          if (terminal) {
            var transcript = instance.getTranscript();
            var discoveryIndex = stats.terminalCandidates++;
            if (!prefix.some(function (decision) { return meaningfulDecision(decision, declaration.perspective); })) stats.skippedNoPlayOutcomes++;
            else {
              var line = { schema: VERSION, binding: R.encode(configured.binding), context: declaration.context, perspective: declaration.perspective, firstOwnTurn: declaration.perspective + 1, goal: declaration.goal, opponentPolicy: declaration.opponentPolicy, horizon: HORIZON, searchLimits: limits, terminalReason: terminal, transcript: transcript, snapshots: transcript.snapshots, decisions: prefix, actions: prefix, metrics: observedMetrics(snapshot, R.decode(transcript), declaration.perspective), discoveryIndex: discoveryIndex };
              var key = presentationKey(snapshot, line.metrics, R), equivalent = candidates.findIndex(function (candidate) { return presentationKeys.get(candidate) === key; });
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
            var children=choices.map(function(choice){return{decisions:prefix.concat([decisionOf(prompt,choice,prefix.length,R)]),priority:continuationPriority(snapshot,choice,prefix,node,declaration)};});
            children.sort(function(a,b){return b.priority-a.priority;});
            var prioritized=[];
            for (var child of children) {
              if (queue.length+prioritized.length >= limits.maxQueue) { stop('max-queue'); break; }
              if(child.priority>0)prioritized.push(child);else queue.push(child);
              stats.enqueued++;
            }
            queue=prioritized.concat(queue);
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
          var verified = await replay(candidate, { runtimeOptions: request.runtimeOptions, context: declaration.context }, deps);
          cancelled(); candidate.replay = verified; lines.push(candidate); stats.verifiedLines++;
        } catch (cause) {
          if (cause.code === 'CANCELLED') throw cause;
          stats.replayRejectedLines++; gap(cause.code || 'FINAL_REPLAY_REJECTED', String(cause.message || cause));
        }
        await yieldControl();
      }
      cancelled();
      stats.verificationMs = Math.max(0, now() - verificationStart); stats.elapsedMs = Math.max(0, now() - started);
      var assumptions = [declaration.opponentPolicy === 'pass-optional' ? 'Opponent declines only optional chains/effects while the selected player acts.' : 'Each line is conditional on the shown decisions of the declared opponent; exploration is not adversarial minimax.', 'A turn boundary is observed at the first native pause after the selected player’s first turn ends; automatic native actions may already have occurred.', 'Ranking compares observed resources or damage among discovered verified lines only.', 'Phase advances, shuffles and optional declines alone are excluded from displayed plays.'];
      if (declaration.perspective === 1) assumptions.push('The native first player passes phases and both players decline optional effects during the recorded first-turn warmup; forced choices remain unsupported. The second-player draw is performed by the native core.');
      var scope = { schema: VERSION, perspective: declaration.perspective, firstOwnTurn: declaration.perspective + 1, horizon: HORIZON, goal: declaration.goal, opponentPolicy: declaration.opponentPolicy, traversal:'BREADTH_FIRST_WITH_NATIVE_COMPLETION_AND_DAMAGE_CONTINUATION_PRIORITY',conditionalOnOpponentChoices: declaration.opponentPolicy === 'explore-declared', adversarialRobustnessProven: false, assumptions: assumptions, meaningfulPlayRequired: true, maxResults: limits.maxLines, competitiveProvisional: true, timing: 'maxMs bounds exploration; fresh replay of up to five selected lines is additional.' };
      return { pass: lines.length > 0, status: lines.length ? coverage.stopReasons.length || coverage.gapCount ? 'VERIFIED_LIMITED_LINES' : 'VERIFIED_SCOPED_LINES' : 'NO_VERIFIED_TERMINAL_LINES', issues: coverage.gaps.map(function (item) { return item.code + ': ' + item.detail; }), lines: lines, candidateCount: lines.length, stats: stats, coverage: coverage, scope: scope };
    } catch (cause) { return failure(cause); }
  }
  return Object.freeze({ version: VERSION, search: search, replay: replay, observedMetrics: observedMetrics });
});

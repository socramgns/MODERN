/* Reproducible physical opening samples. A small set of declared orders is not
 * an estimate of win rate, the full hand distribution or global optimality. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.YGOUniversalDeckSamples = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const SCHEMA = 'ygo-native-deck-samples/v1';
  const ANALYSIS = 'ygo-native-deck-samples-analysis/v1';
  const ALGORITHM = 'xoshiro128ss/fisher-yates-rejection/v1';
  const COPY = value => structuredClone(value);
  const OBJECT = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const OWN = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const fault = (code, detail) => Object.assign(new Error(detail || code), { code });
  const requireThat = (condition, code, detail) => { if (!condition) throw fault(code, detail); };
  const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
  function policy(spec) {
    let api = typeof globalThis === 'object' ? globalThis.YGOUniversalCoreScenario : null;
    if (!api && typeof require === 'function') api = require('./universal-core-scenario.js');
    return api?.policy?.(spec.context?.format) || { openingHandSize: 5, mainMin: 40, mainMax: 60, extraMax: 15, sideMax: 15 };
  }

  function stable(value) {
    const ancestors = new Set();
    function visit(item) {
      if (typeof item === 'bigint') return { $bigint: String(item) };
      requireThat(!['function', 'symbol'].includes(typeof item) && (typeof item !== 'number' || Number.isFinite(item)), 'DECK_SAMPLES_UNSERIALIZABLE_INPUT');
      if (!item || typeof item !== 'object') return item;
      requireThat(!ancestors.has(item), 'DECK_SAMPLES_CYCLIC_INPUT');
      requireThat(Array.isArray(item) || Object.prototype.toString.call(item) === '[object Object]', 'DECK_SAMPLES_UNSERIALIZABLE_INPUT');
      requireThat(Object.getOwnPropertySymbols(item).length === 0, 'DECK_SAMPLES_UNSERIALIZABLE_INPUT');
      ancestors.add(item);
      let result;
      if (Array.isArray(item)) result = item.map(visit);
      else {
        result = {};
        for (const key of Object.keys(item).sort()) {
          requireThat(!['__proto__', 'prototype', 'constructor'].includes(key), 'DECK_SAMPLES_UNSAFE_KEY');
          result[key] = visit(item[key]);
        }
      }
      ancestors.delete(item);
      return result;
    }
    return JSON.stringify(visit(value));
  }

  function passcode(value) {
    requireThat(typeof value === 'number' || typeof value === 'string' && /^\d+$/.test(value.trim()), 'DECK_SAMPLES_INVALID_PASSCODE');
    const id = Number(value);
    requireThat(integer(id, 1, 0xffffffff), 'DECK_SAMPLES_INVALID_PASSCODE');
    return id;
  }

  function seedOf(value) {
    if (value === undefined) return 'ygo-deck-samples-1';
    requireThat(typeof value === 'string' || typeof value === 'number' && Number.isFinite(value), 'DECK_SAMPLES_INVALID_SEED');
    const text = String(value);
    requireThat(text.length > 0 && text.length <= 1024, 'DECK_SAMPLES_INVALID_SEED');
    return text;
  }

  function randomWords(seed) {
    let hash = 2166136261;
    for (let at = 0; at < seed.length; at++) hash = Math.imul(hash ^ seed.charCodeAt(at), 16777619) >>> 0;
    function expand() {
      hash = (hash + 0x9e3779b9) >>> 0;
      let word = hash;
      word = Math.imul(word ^ word >>> 16, 0x21f0aaad);
      word = Math.imul(word ^ word >>> 15, 0x735a2d97);
      return (word ^ word >>> 15) >>> 0;
    }
    const state = [expand(), expand(), expand(), expand()];
    if (state.every(word => word === 0)) state[0] = 1;
    const rotate = (word, count) => (word << count | word >>> (32 - count)) >>> 0;
    function next() {
      const value = Math.imul(rotate(Math.imul(state[1], 5), 7), 9) >>> 0;
      const temporary = state[1] << 9;
      state[2] ^= state[0]; state[3] ^= state[1]; state[1] ^= state[2]; state[0] ^= state[3];
      state[2] ^= temporary; state[3] = rotate(state[3], 11);
      return value;
    }
    return bound => {
      const limit = 0x100000000 - 0x100000000 % bound;
      let word;
      do { word = next(); } while (word >= limit);
      return word % bound;
    };
  }

  function physical(spec, options) {
    requireThat(OBJECT(spec) && OBJECT(spec.deck) && OBJECT(spec.context), 'DECK_SAMPLES_SCENARIO_REQUIRED');
    const historyKeys = ['nativeHistory', 'history', 'resume'];
    requireThat(!historyKeys.some(key => spec[key] != null || spec.context[key] != null), 'HISTORY_INCOMPATIBLE_WITH_NEW_OPENINGS');
    requireThat(spec.setup == null && spec.context.duelMode !== true, 'DECK_SAMPLES_INITIAL_STATE_REQUIRED');
    stable(spec);
    const counts = new Map(), families = new Map(), main = [];
    const rules = policy(spec);
    requireThat(!spec.deck.skills?.length && spec.context.skill == null && spec.formatContext?.skill == null, 'DECK_SAMPLES_SKILL_NOT_SUPPORTED');
    requireThat(options.identityOf === undefined || typeof options.identityOf === 'function', 'DECK_SAMPLES_INVALID_IDENTITY_RESOLVER');
    for (const zone of ['main', 'extra', 'side']) {
      requireThat(Array.isArray(spec.deck[zone]), 'DECK_SAMPLES_ZONE_REQUIRED', zone);
      let total = 0;
      for (const row of spec.deck[zone]) {
        requireThat(OBJECT(row), 'DECK_SAMPLES_INVALID_COPY');
        const id = passcode(row.id ?? row.cardId), qty = row.qty ?? 1;
        requireThat(integer(qty, 1, 3), 'DECK_SAMPLES_INVALID_QUANTITY');
        const count = (counts.get(id) || 0) + qty;
        requireThat(count <= 3, 'DECK_SAMPLES_COPY_LIMIT'); counts.set(id, count);
        const family = options.identityOf ? passcode(options.identityOf(id)) : id;
        const familyCount = (families.get(family) || 0) + qty;
        requireThat(familyCount <= 3, 'DECK_SAMPLES_FAMILY_COPY_LIMIT'); families.set(family, familyCount);
        if (zone === 'main') for (let at = 0; at < qty; at++) main.push(id);
        total += qty;
      }
      requireThat(zone === 'main' ? total >= rules.mainMin && total <= rules.mainMax : total <= (zone === 'extra' ? rules.extraMax : rules.sideMax), 'DECK_SAMPLES_DECK_SIZE', zone);
    }
    return main;
  }

  function coverage() {
    return {
      sampleBasis: 'EXPLICIT_SEEDED_PHYSICAL_PERMUTATIONS',
      uniqueness: 'FULL_PHYSICAL_PASSCODE_ORDER',
      randomSource: 'DETERMINISTIC_NON_CRYPTOGRAPHIC_PRNG',
      representativeSampleProven: false,
      openingDistributionEnumerated: false,
      probabilityEstimate: null,
      winRateMeasured: false,
      globalOptimalityProven: false,
      universalCoverageProven: false,
      adversarialRobustnessProven: false,
      identityBasis: 'EXACT_PASSCODE_WITH_OPTIONAL_EXPLICIT_FAMILY_RESOLVER'
    };
  }

  function sample(spec, options = {}) {
    requireThat(OBJECT(options), 'DECK_SAMPLES_OPTIONS_REQUIRED');
    const count = options.count === undefined ? 5 : options.count;
    requireThat(integer(count, 1, 10), 'DECK_SAMPLES_COUNT_UNSUPPORTED');
    const main = physical(spec, options), seed = seedOf(options.seed === undefined ? spec.context.seed ?? undefined : options.seed), draw = randomWords(seed);
    const samples = [], seen = new Set(), hands = new Set(), maxAttempts = count * 64;
    let attempts = 0;
    while (samples.length < count && attempts < maxAttempts) {
      attempts++;
      const order = main.slice();
      for (let at = order.length - 1; at > 0; at--) {
        const selected = draw(at + 1), previous = order[at]; order[at] = order[selected]; order[selected] = previous;
      }
      const key = JSON.stringify(order);
      if (seen.has(key)) continue;
      seen.add(key);
      const size = policy(spec).openingHandSize, openingIds = order.slice(0, size), remainingDeckIds = order.slice(size), index = samples.length;
      const declared = COPY(spec); declared.openingIds = openingIds.slice(); declared.remainingDeckIds = remainingDeckIds.slice();
      hands.add(JSON.stringify(openingIds.slice().sort((a, b) => a - b)));
      samples.push({ sampleId: 'opening-' + (index + 1), index, spec: declared, openingIds, remainingDeckIds, seed, algorithm: ALGORITHM });
    }
    return {
      schema: SCHEMA, pass: true, seed, algorithm: ALGORITHM, requestedCount: count,
      count: samples.length, distinctOpeningHands: hands.size, attempts, samples,
      duplicateScenarioCount: attempts - samples.length, physicalMainSize: main.length, openingHandSize: policy(spec).openingHandSize,
      coverage: coverage(), sourceSpecUnchanged: true
    };
  }

  function ranking(line, goal) {
    const m = line.metrics;
    return goal === 'damage'
      ? [Number(m.won), m.damageToOpponent, m.opponentLPReduction || 0, m.visibleAttack, m.handAndFieldCards, m.ownLP || 0]
      : [Number(m.won), m.handAndFieldCards, m.handCards, m.visibleAttack, m.ownLP || 0];
  }

  function metricsValid(metrics) {
    if (!OBJECT(metrics) || typeof metrics.won !== 'boolean' || metrics.basis !== 'OBSERVED_NATIVE_QUERY_AND_MESSAGES' || metrics.winRateEstimated === true || metrics.interruptionsEstimated === true) return false;
    for (const key of ['handCards', 'handAndFieldCards', 'visibleAttack', 'damageToOpponent']) if (!integer(metrics[key], 0, Number.MAX_SAFE_INTEGER)) return false;
    if (metrics.ownLP !== null && !Number.isSafeInteger(metrics.ownLP)) return false;
    return metrics.opponentLPReduction === null || integer(metrics.opponentLPReduction, 0, Number.MAX_SAFE_INTEGER);
  }

  const fresh = proof => OBJECT(proof) && proof.pass === true && ['FRESH_NATIVE_REPLAY', 'NATIVE_REPLAY_MATCHED'].includes(proof.status);

  async function analyze(spec, options = {}) {
    requireThat(OBJECT(options) && typeof options.search === 'function', 'DECK_SAMPLES_SEARCH_REQUIRED');
    requireThat(options.replay === undefined || typeof options.replay === 'function', 'DECK_SAMPLES_INVALID_REPLAYER');
    requireThat(options.shouldContinue === undefined || typeof options.shouldContinue === 'function', 'DECK_SAMPLES_INVALID_CONTEXT_GUARD');
    requireThat(options.shouldCancel === undefined || typeof options.shouldCancel === 'function', 'DECK_SAMPLES_INVALID_CANCEL_GUARD');
    const goal = options.goal === undefined ? 'resources' : options.goal, maxLines = options.maxLines === undefined ? 5 : options.maxLines;
    requireThat(['resources', 'damage'].includes(goal), 'DECK_SAMPLES_GOAL_UNSUPPORTED');
    requireThat(integer(maxLines, 1, 5), 'DECK_SAMPLES_LINE_LIMIT_UNSUPPORTED');
    const originalKey = stable(spec), batch = sample(spec, options), rows = [], candidates = [], exactTraces = new Set();
    let sourceBinding = null, bindingValue = null, status = null, progressErrors = 0, rejectedLines = 0, duplicateLines = 0;
    const scope = {
      schema: ANALYSIS, sampledOpenings: true, goal, format: spec.context.format,
      ownTurns: spec.context.nativeOwnTurns || 1, maxResults: maxLines,
      ranking: 'OBSERVED_NATIVE_RESOURCES_OR_DAMAGE_ACROSS_DISCOVERED_LINES',
      eachLineHasOwnSourceScenario: true, declaredHandPreserved: true,
      representativeSampleProven: false, globalOptimalityProven: false,
      adversarialRobustnessProven: false, competitiveProvisional: true,
      finalReplayByAggregator: typeof options.replay === 'function'
    };
    function current() {
      if (options.signal?.aborted || options.shouldCancel?.() === true) throw fault('DECK_SAMPLES_CANCELLED');
      if (stable(spec) !== originalKey) throw fault('DECK_SAMPLES_STALE_CONTEXT');
      if (options.shouldContinue && options.shouldContinue() !== true) throw fault('DECK_SAMPLES_STALE_CONTEXT');
    }
    function fatal(error) {
      if (error.code === 'CANCELLED') throw fault('DECK_SAMPLES_CANCELLED');
      if (['ENGINE_CONTEXT_CHANGED', 'ENGINE_INPUT_CHANGED', 'ENGINE_BINDING_CHANGED', 'ENGINE_LINE_BINDING_MISMATCH', 'ENGINE_REPLAY_BINDING_MISMATCH', 'NATIVE_CATALOGUE_SYNC_REQUIRED', 'NATIVE_WORKER_REPLACED', 'RULES_CONTEXT_CHANGED'].includes(error.code)) throw fault('DECK_SAMPLES_STALE_CONTEXT');
      if (['DECK_SAMPLES_CANCELLED', 'DECK_SAMPLES_STALE_CONTEXT'].includes(error.code)) throw error;
    }
    function notify(value) {
      try { options.onProgress?.(value); } catch (_) { progressErrors++; }
      current();
    }
    async function awaited(work) {
      current();
      if (!options.signal) return work();
      let abort;
      const stopped = new Promise((_, reject) => {
        abort = () => reject(fault('DECK_SAMPLES_CANCELLED'));
        options.signal.addEventListener('abort', abort, { once: true });
      });
      try { return await Promise.race([Promise.resolve().then(work), stopped]); }
      finally { options.signal.removeEventListener('abort', abort); }
    }
    function bind(value) {
      if (value === undefined || value === null) return;
      requireThat(OBJECT(value), 'DECK_SAMPLES_INVALID_BINDING');
      const key = stable(value);
      if (sourceBinding === null) { sourceBinding = key; bindingValue = COPY(value); }
      else if (sourceBinding !== key) throw fault('DECK_SAMPLES_STALE_CONTEXT');
    }
    function accept(line, entry, result) {
      if (!OBJECT(line) || line.schema !== 'ygo-universal-core-search/v1' || (line.backend ?? result.backend) !== 'ocgcore' || !fresh(line.replay) || !metricsValid(line.metrics)) return 'UNVERIFIED_NATIVE_LINE';
      if (!OBJECT(line.sourceSpec) || stable(line.sourceSpec) !== stable(entry.spec) || stable(line.context) !== stable(entry.spec.context)) return 'SAMPLE_LINE_SOURCE_MISMATCH';
      if (line.goal !== undefined && line.goal !== goal) return 'SAMPLE_LINE_GOAL_MISMATCH';
      if (!OBJECT(line.transcript) || !Array.isArray(line.transcript.responses) || !Array.isArray(line.transcript.snapshots) || !Array.isArray(line.decisions)) return 'SAMPLE_LINE_TRACE_REQUIRED';
      if (line.replay.metrics !== undefined && stable(line.replay.metrics) !== stable(line.metrics)) return 'SAMPLE_LINE_METRIC_MISMATCH';
      const lineBinding = line.engineBinding ?? line.binding;
      if (!OBJECT(lineBinding)) return 'SAMPLE_LINE_BINDING_REQUIRED';
      bind(lineBinding);
      if (line.replay.engineBinding !== undefined) bind(line.replay.engineBinding);
      const key = stable({ sourceSpec: line.sourceSpec, transcript: line.transcript });
      if (exactTraces.has(key)) { duplicateLines++; return 'DUPLICATE_EXACT_TRACE'; }
      exactTraces.add(key);
      const saved = COPY(line);
      saved.sampleId = entry.sampleId; saved.sampleIndex = entry.index;
      saved.sampleLineIndex = candidates.filter(candidate => candidate.sampleId === entry.sampleId).length;
      saved.samplingSeed = entry.seed; saved.samplingAlgorithm = entry.algorithm;
      candidates.push(saved);
      return null;
    }
    function result(lines, reason) {
      const cancelled = reason === 'DECK_SAMPLES_CANCELLED', stale = reason === 'DECK_SAMPLES_STALE_CONTEXT';
      const interrupted = reason && !['VERIFIED_SAMPLED_OPENINGS', 'NO_VERIFIED_SAMPLED_LINES'].includes(reason);
      return {
        schema: ANALYSIS, pass: !interrupted && lines.length > 0,
        status: reason || (lines.length ? 'VERIFIED_SAMPLED_OPENINGS' : 'NO_VERIFIED_SAMPLED_LINES'),
        backend: 'ocgcore', goal, seed: batch.seed, algorithm: batch.algorithm,
        requestedSamples: batch.requestedCount, generatedSamples: batch.count,
        completedSamples: rows.length, distinctOpeningHands: batch.distinctOpeningHands,
        samples: rows.map(row => {
          const available = interrupted ? [] : options.replay ? lines.filter(line => line.sampleId === row.sampleId) : row.lines;
          return { ...COPY(row), searchPass: row.pass, searchVerifiedLineCount: row.lines.length,
            pass: !interrupted && row.pass, publishable: available.length > 0, lines: COPY(available) };
        }),
        lines: interrupted ? [] : lines, engineBinding: COPY(bindingValue),
        cancelled, stale, stats: { rejectedLines, duplicateLines, progressErrors },
        scope, coverage: { ...batch.coverage, allRequestedSamplesGenerated: batch.count === batch.requestedCount,
          allGeneratedSamplesAnalyzed: !interrupted && rows.length === batch.count,
          completedSamples: rows.length, totalSamples: batch.count, finalReplayByAggregator: scope.finalReplayByAggregator,
          selection: 'TOP_DISCOVERED_VERIFIED_LINES_ONLY_NOT_THE_BEST_FIVE_OF_THE_WHOLE_DECK' }
      };
    }
    try {
      current();
      for (const entry of batch.samples) {
        current(); notify({ phase: 'SAMPLE_START', sampleId: entry.sampleId, index: entry.index, total: batch.count, completed: rows.length });
        const requested = COPY(entry.spec), row = { sampleId: entry.sampleId, index: entry.index, spec: COPY(entry.spec), pass: false, publishable: false, status: null, lines: [], rejected: [] };
        try {
          const found = await awaited(() => options.search(requested, {
            goal, limits: options.limits === undefined ? undefined : COPY(options.limits), signal: options.signal,
            shouldCancel: () => options.signal?.aborted || options.shouldCancel?.() === true || !!options.shouldContinue && options.shouldContinue() !== true,
            onProgress: progress => notify({ phase: 'SAMPLE_PROGRESS', sampleId: entry.sampleId, index: entry.index, total: batch.count, progress })
          }));
          current();
          requireThat(stable(requested) === stable(entry.spec), 'DECK_SAMPLES_SOURCE_MUTATED');
          requireThat(OBJECT(found), 'DECK_SAMPLES_INVALID_SEARCH_RESULT');
          bind(found.engineBinding ?? found.binding);
          row.status = String(found.status || 'SAMPLE_SEARCH_COMPLETED');
          row.coverage = COPY(found.coverage ?? null); row.scope = COPY(found.scope ?? null); row.stats = COPY(found.stats ?? null);
          if (found.pass === true) {
            requireThat(Array.isArray(found.lines) && found.lines.length <= 5, 'DECK_SAMPLES_INVALID_SEARCH_RESULT');
            for (const line of found.lines) {
              try {
                const before = candidates.length, rejected = accept(line, entry, found);
                if (rejected) { row.rejected.push(rejected); if (rejected !== 'DUPLICATE_EXACT_TRACE') rejectedLines++; }
                else if (candidates.length > before) row.lines.push(COPY(candidates.at(-1)));
              } catch (error) {
                fatal(error); row.rejected.push(String(error.code || 'SAMPLE_LINE_INVALID')); rejectedLines++;
              }
            }
          }
          row.pass = row.lines.length > 0; row.publishable = row.pass;
        } catch (error) {
          current();
          fatal(error);
          row.status = String(error.code || 'SAMPLE_SEARCH_FAILED'); row.issues = [String(error.message || error)];
        }
        current(); rows.push(row);
        notify({ phase: 'SAMPLE_COMPLETE', sampleId: entry.sampleId, index: entry.index, total: batch.count, completed: rows.length, verifiedLines: row.lines.length, status: row.status });
      }
      candidates.sort((a, b) => {
        const x = ranking(a, goal), y = ranking(b, goal);
        for (let at = 0; at < x.length; at++) if (x[at] !== y[at]) return y[at] - x[at];
        return a.sampleIndex - b.sampleIndex || a.sampleLineIndex - b.sampleLineIndex;
      });
      const selected = [];
      for (const line of candidates) {
        current(); if (selected.length === maxLines) break;
        if (options.replay) {
          notify({ phase: 'FINAL_REPLAY', sampleId: line.sampleId, selected: selected.length, maxLines });
          try {
            const proof = await awaited(() => options.replay(COPY(line), { signal: options.signal, deck: COPY(line.sourceSpec.deck), context: COPY(line.context) }));
            current();
            if (!fresh(proof)) { rejectedLines++; continue; }
            if (proof.engineBinding !== undefined) bind(proof.engineBinding);
            if (proof.metrics !== undefined && stable(proof.metrics) !== stable(line.metrics)) { rejectedLines++; continue; }
            line.replay = COPY(proof);
          } catch (error) {
            current();
            fatal(error);
            rejectedLines++; continue;
          }
        }
        selected.push(COPY(line));
      }
      current(); status = selected.length ? 'VERIFIED_SAMPLED_OPENINGS' : 'NO_VERIFIED_SAMPLED_LINES';
      return result(selected, status);
    } catch (error) {
      status = String(error.code || 'DECK_SAMPLES_FAILED');
      const failed = result([], status); failed.pass = false; failed.issues = [String(error.message || error)];
      return failed;
    }
  }

  return Object.freeze({ sample, analyze, schema: SCHEMA, analysisSchema: ANALYSIS, algorithm: ALGORITHM });
});

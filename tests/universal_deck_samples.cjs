'use strict';
/* The provider below is an explicit model. Actual sampled native duels are
 * exercised separately by universal_deck_samples_native.mjs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const M = require('../src/app/universal-deck-samples.js');
const sourceHashes = Object.fromEntries(['src/app/universal-deck-samples.js', 'src/app/universal-core-scenario.js', 'tests/universal_deck_samples.cjs'].map(name => [name, crypto.createHash('sha256').update(fs.readFileSync(path.resolve(__dirname, '..', name))).digest('hex')]));
const copy = structuredClone;
const binding = { coreHash: 'explicit-model-core', sdkHash: 'explicit-model-sdk', cardDataHash: 'explicit-model-data', scriptsCommit: 'explicit-model-script', scriptsManifestHash: 'explicit-model-index', protocolVersion: 'explicit-model-protocol' };
const expand = deck => deck.main.flatMap(row => Array(row.qty ?? 1).fill(Number(row.id ?? row.cardId)));
const sorted = values => values.slice().sort((a, b) => a - b);
function declared(size = 40) {
  const main = [];
  for (let at = 0, left = size; left; at++) { const qty = Math.min(3, left); main.push({ id: 100 + at, qty, name: 'Model ' + at }); left -= qty; }
  const deck = { main, extra: [{ id: 1000, qty: 1 }], side: [{ id: 1001, qty: 2 }] }, physical = expand(deck);
  return { deck, openingIds: physical.slice(0, 5), remainingDeckIds: physical.slice(5),
    opponentDeck: copy(deck), opponentOpeningIds: physical.slice(5, 10), opponentRemainingDeckIds: physical.slice(0, 5).concat(physical.slice(10)),
    context: { format: 'tcg', opponentPolicy: 'PASS', nativeOpponentPolicy: 'pass-optional', nativeOwnTurns: 1, seed: 'core-seed-preserved', goingSecond: false, nested: { value: 'preserved' } } };
}
function formatDeclared(format, size) {
  const spec = declared(size), cards = expand(spec.deck); spec.context.format = format;
  spec.openingIds = cards.slice(0, 4); spec.remainingDeckIds = cards.slice(4);
  spec.opponentOpeningIds = cards.slice(4, 8); spec.opponentRemainingDeckIds = cards.slice(0, 4).concat(cards.slice(8));
  return spec;
}
function metrics(more = {}) {
  return { won: false, handCards: 4, handAndFieldCards: 5, fieldCards: 1, visibleAttack: 1500, damageToOpponent: 0, opponentLPReduction: 0,
    ownLP: 8000, responses: 8, basis: 'OBSERVED_NATIVE_QUERY_AND_MESSAGES', interruptionsEstimated: false, winRateEstimated: false, ...more };
}
function line(spec, index = 0, more = {}) {
  const m = metrics(more.metrics);
  return { schema: 'ygo-universal-core-search/v1', backend: 'ocgcore', goal: more.goal || 'resources', context: copy(spec.context), sourceSpec: copy(spec), engineBinding: copy(binding),
    metrics: m, decisions: [{ player: 0, modelOnly: true, index }], transcript: { spec: { modelOnly: true }, responses: [{ type: 1, action: 0, index }], snapshots: [{ modelOnly: true, index }] },
    replay: { pass: true, status: 'FRESH_NATIVE_REPLAY', engineBinding: copy(binding), metrics: copy(m), modelOnly: true }, ...more, metrics: m };
}
function found(spec, lines = [line(spec)]) { return { pass: true, status: 'MODEL_FRESH_SEARCH', backend: 'ocgcore', engineBinding: copy(binding), lines, coverage: { modelOnly: true }, scope: { modelOnly: true } }; }
const checks = [];
async function test(name, work) { await work(); checks.push(name); console.log('PASS ' + name); }
function throws(code, work) { assert.throws(work, error => error.code === code); }
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }

(async () => {
  await test('Sampling preserves every physical copy and creates five plus remaining orders', () => {
    for (const size of [40, 41, 60]) {
      const spec = declared(size), before = copy(spec), batch = M.sample(spec, { count: 10, seed: 'physical-' + size });
      assert.equal(batch.count, 10); assert.equal(batch.physicalMainSize, size);
      assert.equal(new Set(batch.samples.map(s => JSON.stringify([...s.openingIds, ...s.remainingDeckIds]))).size, 10);
      for (const sample of batch.samples) {
        assert.equal(sample.openingIds.length, 5); assert.equal(sample.remainingDeckIds.length, size - 5);
        assert.deepEqual(sorted([...sample.openingIds, ...sample.remainingDeckIds]), sorted(expand(spec.deck)));
        assert.deepEqual(sample.spec.deck, spec.deck); assert.deepEqual(sample.spec.context, spec.context);
      }
      assert.deepEqual(spec, before);
    }
  });
  await test('Seeds reproduce samples and changing the seed changes the declared orders', () => {
    const spec = declared(), a = M.sample(spec, { seed: 'á/🐉/zero', count: 4 }), b = M.sample(spec, { seed: 'á/🐉/zero', count: 4 });
    assert.deepEqual(a, b); assert.notDeepEqual(a.samples, M.sample(spec, { seed: 'second', count: 4 }).samples);
    assert.deepEqual(M.sample(spec), M.sample(spec, { seed: spec.context.seed }));
    assert.equal(M.sample(spec, { seed: 0 }).seed, '0');
  });
  await test('Speed and Rush samples use four physical cards and preserve each declared source byte', () => {
    for (const [format, sizes] of [['speedDuel', [20, 30]], ['rush', [40, 60]]]) for (const size of sizes) {
      const spec = formatDeclared(format, size), before = JSON.stringify(spec), options = { count: 4, seed: format + '-four-cards-' + size };
      const batch = M.sample(spec, options);
      assert.equal(batch.physicalMainSize, size); assert.equal(batch.openingHandSize, 4); assert.equal(batch.count, 4);
      assert.equal(batch.distinctOpeningHands, 4);
      assert.equal(new Set(batch.samples.map(row => JSON.stringify([...row.openingIds, ...row.remainingDeckIds]))).size, 4);
      assert.equal(JSON.stringify(M.sample(spec, options)), JSON.stringify(batch));
      for (const sample of batch.samples) {
        assert.equal(sample.openingIds.length, 4); assert.equal(sample.remainingDeckIds.length, size - 4);
        assert.deepEqual(sorted([...sample.openingIds, ...sample.remainingDeckIds]), sorted(expand(spec.deck)));
        assert.equal(JSON.stringify(sample.spec.deck), JSON.stringify(spec.deck));
        assert.deepEqual(sample.spec.opponentOpeningIds, spec.opponentOpeningIds);
        assert.deepEqual(sample.spec.opponentRemainingDeckIds, spec.opponentRemainingDeckIds);
      }
      assert.equal(JSON.stringify(spec), before);
    }
  });
  await test('Speed and Rush use their own physical zone limits and retain exact copy limits', () => {
    for (const [format, sizes, zoneLimit] of [['speedDuel', [19, 31], 6], ['rush', [39, 61], 15]]) {
      for (const size of sizes) throws('DECK_SAMPLES_DECK_SIZE', () => M.sample(formatDeclared(format, size)));
      for (const zone of ['extra', 'side']) {
        const spec = formatDeclared(format, format === 'speedDuel' ? 20 : 40);
        spec.deck[zone] = Array.from({ length: zoneLimit + 1 }, (_, at) => ({ id: 2000 + at, qty: 1 }));
        throws('DECK_SAMPLES_DECK_SIZE', () => M.sample(spec));
      }
      const repeated = formatDeclared(format, format === 'speedDuel' ? 20 : 40);
      repeated.deck.side = [{ id: repeated.deck.main[0].id, qty: 1 }];
      throws('DECK_SAMPLES_COPY_LIMIT', () => M.sample(repeated));
      const skill = formatDeclared(format, format === 'speedDuel' ? 20 : 40); skill.deck.skills = [{ id: 3000, qty: 1 }];
      throws('DECK_SAMPLES_SKILL_NOT_SUPPORTED', () => M.sample(skill));
    }
  });
  await test('Sampling never edits the declared hand, header metadata or the fully declared rival', () => {
    const spec = declared(), before = copy(spec); spec.label = 'Original header';
    const batch = M.sample(spec, { count: 2 });
    for (const sample of batch.samples) {
      assert.equal(sample.spec.label, spec.label); assert.deepEqual(sample.spec.opponentDeck, spec.opponentDeck);
      assert.deepEqual(sample.spec.opponentOpeningIds, spec.opponentOpeningIds); assert.deepEqual(sample.spec.opponentRemainingDeckIds, spec.opponentRemainingDeckIds);
      assert.equal(sample.spec.context.seed, 'core-seed-preserved');
    }
    batch.samples[0].spec.deck.main[0].id = 9999; batch.samples[0].spec.context.nested.value = 'changed';
    assert.deepEqual(spec.deck, before.deck); assert.deepEqual(spec.openingIds, before.openingIds); assert.deepEqual(spec.remainingDeckIds, before.remainingDeckIds);
    assert.equal(batch.samples[1].spec.context.nested.value, 'preserved'); assert.equal(spec.context.nested.value, 'preserved');
  });
  await test('Duplicate rows are combined by exact passcode before checking the three-copy limit', () => {
    const spec = declared(), original = spec.deck.main.shift(); spec.deck.main.unshift({ id: original.id, qty: 1 }, { id: original.id, qty: 2 });
    assert.equal(M.sample(spec, { count: 1 }).physicalMainSize, 40);
    spec.deck.main[0].qty = 2; throws('DECK_SAMPLES_COPY_LIMIT', () => M.sample(spec));
  });
  await test('Quantities, sizes, zones and passcodes fail before generating a new hand', () => {
    for (const qty of [0, -1, 4, 1.5, '3', true]) { const spec = declared(); spec.deck.main[0].qty = qty; throws('DECK_SAMPLES_INVALID_QUANTITY', () => M.sample(spec)); }
    for (const id of [0, -1, 0x100000000, 'card by name', null, true]) { const spec = declared(); spec.deck.main[0].id = id; throws('DECK_SAMPLES_INVALID_PASSCODE', () => M.sample(spec)); }
    for (const size of [39, 61]) throws('DECK_SAMPLES_DECK_SIZE', () => M.sample(declared(size)));
    const missing = declared(); delete missing.deck.side; throws('DECK_SAMPLES_ZONE_REQUIRED', () => M.sample(missing));
    const large = declared(); large.deck.extra = Array.from({ length: 16 }, (_, i) => ({ id: 2000 + i, qty: 1 })); throws('DECK_SAMPLES_DECK_SIZE', () => M.sample(large));
  });
  await test('Copy families span Main Extra and Side and can use an explicit alias resolver', () => {
    const spec = declared(); spec.deck.side = [{ id: 100, qty: 1 }]; throws('DECK_SAMPLES_COPY_LIMIT', () => M.sample(spec));
    const aliases = declared(); throws('DECK_SAMPLES_FAMILY_COPY_LIMIT', () => M.sample(aliases, { identityOf: id => id === 101 ? 100 : id }));
    throws('DECK_SAMPLES_INVALID_PASSCODE', () => M.sample(aliases, { identityOf: () => undefined }));
    assert.equal(M.sample(aliases).count, 5, 'Absent CDB data never maps by name or guesses alias identity');
  });
  await test('Numeric passcode strings remain unchanged in the deck while drawn copies have numeric identity', () => {
    const spec = declared(); spec.deck.main[0].id = '00100'; const sample = M.sample(spec, { count: 1 }).samples[0];
    assert.equal(sample.spec.deck.main[0].id, '00100'); assert.equal([...sample.openingIds, ...sample.remainingDeckIds].filter(id => id === 100).length, 3);
  });
  await test('Sample counts and explicit seeds are bounded and do not silently change type', () => {
    for (const count of [0, 11, 1.5, '2', NaN, true, null]) throws('DECK_SAMPLES_COUNT_UNSUPPORTED', () => M.sample(declared(), { count }));
    for (const seed of [null, false, {}, [], NaN, Infinity, '', 'a'.repeat(1025)]) throws('DECK_SAMPLES_INVALID_SEED', () => M.sample(declared(), { seed }));
    const spec = declared(); spec.context.seed = null; assert.equal(M.sample(spec).seed, 'ygo-deck-samples-1');
  });
  await test('New opening samples reject previous fields or verified native histories', () => {
    for (const key of ['nativeHistory', 'history', 'resume']) for (const where of ['spec', 'context']) {
      const spec = declared(); (where === 'spec' ? spec : spec.context)[key] = { saved: true }; throws('HISTORY_INCOMPATIBLE_WITH_NEW_OPENINGS', () => M.sample(spec));
    }
    const setup = declared(); setup.setup = []; throws('DECK_SAMPLES_INITIAL_STATE_REQUIRED', () => M.sample(setup));
    const mode = declared(); mode.context.duelMode = true; throws('DECK_SAMPLES_INITIAL_STATE_REQUIRED', () => M.sample(mode));
  });
  await test('Unsafe keys, cycles and unserializable context cannot collapse source equality', () => {
    const unsafe = declared(); unsafe.context.extra = JSON.parse('{"__proto__":{"injected":true}}'); throws('DECK_SAMPLES_UNSAFE_KEY', () => M.sample(unsafe));
    const cycle = declared(); cycle.context.cycle = cycle; throws('DECK_SAMPLES_CYCLIC_INPUT', () => M.sample(cycle));
    for (const value of [new Date(), () => 1, Symbol('source'), NaN]) { const spec = declared(); spec.context.extra = value; throws('DECK_SAMPLES_UNSERIALIZABLE_INPUT', () => M.sample(spec)); }
  });
  await test('Coverage explicitly leaves probability, representativeness and universal ranking unproved', () => {
    const batch = M.sample(declared()); assert.equal(batch.coverage.winRateMeasured, false); assert.equal(batch.coverage.probabilityEstimate, null);
    assert.equal(batch.coverage.representativeSampleProven, false); assert.equal(batch.coverage.openingDistributionEnumerated, false);
    assert.equal(batch.coverage.globalOptimalityProven, false); assert.equal(batch.coverage.adversarialRobustnessProven, false);
    assert.equal(batch.coverage.randomSource, 'DETERMINISTIC_NON_CRYPTOGRAPHIC_PRNG'); assert(batch.distinctOpeningHands >= 1 && batch.distinctOpeningHands <= batch.count);
  });
  await test('Searches run sequentially and retain the complete source scenario of each verified line', async () => {
    let active = 0, maximum = 0, searches = 0; const events = [], original = declared(), before = copy(original);
    const result = await M.analyze(original, { count: 5, seed: 'analyze', search: async (spec, options) => {
      active++; maximum = Math.max(maximum, active); searches++; await new Promise(resolve => setImmediate(resolve)); options.onProgress({ nodes: 1 }); active--;
      return found(spec, [line(spec, 0), line(spec, 1)]);
    }, onProgress: event => events.push(event.phase) });
    assert.equal(maximum, 1); assert.equal(searches, 5); assert.equal(result.lines.length, 5); assert.equal(result.completedSamples, 5);
    assert.equal(result.scope.finalReplayByAggregator, false); assert.equal(result.coverage.allGeneratedSamplesAnalyzed, true); assert.deepEqual(original, before);
    for (const saved of result.lines) { const sample = result.samples.find(row => row.sampleId === saved.sampleId); assert.deepEqual(saved.sourceSpec, sample.spec); assert.deepEqual(saved.context, sample.spec.context); }
    assert.equal(events.filter(phase => phase === 'SAMPLE_COMPLETE').length, 5); assert.equal(events.filter(phase => phase === 'SAMPLE_PROGRESS').length, 5);
  });
  await test('Resource ranking uses observed resources and ignores response-count shortcuts', async () => {
    const result = await M.analyze(declared(), { count: 1, search: async spec => found(spec, [
      line(spec, 0, { metrics: { handAndFieldCards: 8, handCards: 6, visibleAttack: 100, damageToOpponent: 0, responses: 100 } }),
      line(spec, 1, { metrics: { handAndFieldCards: 3, handCards: 1, visibleAttack: 3000, damageToOpponent: 6000, responses: 1 } })
    ]) });
    assert.equal(result.lines[0].metrics.handAndFieldCards, 8); assert.equal(result.goal, 'resources');
  });
  await test('Damage ranking prioritizes actual wins and damage rather than resource totals', async () => {
    const result = await M.analyze(declared(), { count: 1, goal: 'damage', search: async spec => found(spec, [
      line(spec, 0, { goal: 'damage', metrics: { handAndFieldCards: 8, damageToOpponent: 100 } }),
      line(spec, 1, { goal: 'damage', metrics: { handAndFieldCards: 3, damageToOpponent: 4000 } }),
      line(spec, 2, { goal: 'damage', metrics: { won: true, handAndFieldCards: 1, damageToOpponent: 1000 } })
    ]) });
    assert.equal(result.lines[0].metrics.won, true); assert.equal(result.lines[1].metrics.damageToOpponent, 4000);
  });
  await test('A line from another sampled hand or goal is rejected instead of being relabelled', async () => {
    let first, calls = 0;
    const result = await M.analyze(declared(), { count: 2, search: async spec => { calls++; first ||= copy(spec); return found(spec, [line(calls === 1 ? spec : first)]); } });
    assert.equal(result.lines.length, 1); assert.equal(result.lines[0].sampleId, 'opening-1'); assert.equal(result.stats.rejectedLines, 1);
    const wrong = await M.analyze(declared(), { count: 1, search: async spec => found(spec, [line(spec, 0, { goal: 'damage' })]) }); assert.equal(wrong.lines.length, 0);
  });
  await test('Failed proofs, wrong engines and forged metrics never pad five recommendations', async () => {
    const result = await M.analyze(declared(), { count: 1, search: async spec => {
      const unverified = line(spec, 0); unverified.replay.pass = false;
      const wrongEngine = line(spec, 1); wrongEngine.backend = 'legacy';
      const altered = line(spec, 2); altered.metrics.handCards++;
      const predicted = line(spec, 3); predicted.metrics.winRateEstimated = true;
      return found(spec, [unverified, wrongEngine, altered, predicted]);
    } });
    assert.equal(result.pass, false); assert.equal(result.lines.length, 0); assert.equal(result.stats.rejectedLines, 4); assert.equal(result.samples[0].publishable, false);
  });
  await test('Exact trace duplicates are removed without merging different internal histories', async () => {
    const result = await M.analyze(declared(), { count: 1, search: async spec => { const a = line(spec); return found(spec, [a, copy(a), { ...copy(a), discoveryIndex: 99 }, line(spec, 1)]); } });
    assert.equal(result.lines.length, 2); assert.equal(result.stats.duplicateLines, 2); assert.equal(result.stats.rejectedLines, 0);
  });
  await test('A failed or empty opening does not stop the remaining declared samples', async () => {
    let calls = 0;
    const result = await M.analyze(declared(), { count: 3, search: async spec => {
      if (++calls === 1) throw Object.assign(new Error('explicit model source failure'), { code: 'MISSING_SCRIPT' });
      if (calls === 2) return { ...found(spec), pass: false, status: 'NO_VERIFIED_TERMINAL_LINES' };
      return found(spec);
    } });
    assert.equal(calls, 3); assert.equal(result.completedSamples, 3); assert.equal(result.lines.length, 1); assert.equal(result.samples[0].status, 'MISSING_SCRIPT'); assert.equal(result.samples[1].lines.length, 0);
  });
  await test('Cancelling before analysis starts never calls the native provider', async () => {
    const controller = new AbortController(); controller.abort(); let calls = 0;
    const result = await M.analyze(declared(), { signal: controller.signal, search: async () => { calls++; } });
    assert.equal(calls, 0); assert.equal(result.cancelled, true); assert.equal(result.lines.length, 0); assert.equal(result.completedSamples, 0);
  });
  await test('Cancelling between samples clears publishable prior results and skips later hands', async () => {
    const controller = new AbortController(); let calls = 0;
    const result = await M.analyze(declared(), { count: 3, signal: controller.signal, search: async spec => { calls++; return found(spec); },
      onProgress: event => { if (event.phase === 'SAMPLE_COMPLETE') controller.abort(); } });
    assert.equal(calls, 1); assert.equal(result.cancelled, true); assert.equal(result.lines.length, 0); assert.equal(result.samples[0].publishable, false); assert.equal(result.samples[0].lines.length, 0);
  });
  await test('Abort returns without waiting for a provider that ignores the signal', async () => {
    const controller = new AbortController(), entered = deferred(), late = deferred();
    const pending = M.analyze(declared(), { signal: controller.signal, search: async spec => { entered.resolve(); await late.promise; return found(spec); } });
    await entered.promise; controller.abort();
    const result = await pending; assert.equal(result.cancelled, true); assert.equal(result.lines.length, 0); late.resolve();
  });
  await test('An explicit stale-context guard clears all samples instead of combining old and new source', async () => {
    let current = true, calls = 0;
    const result = await M.analyze(declared(), { count: 3, shouldContinue: () => current, search: async spec => { if (++calls === 2) current = false; return found(spec); } });
    assert.equal(calls, 2); assert.equal(result.stale, true); assert.equal(result.lines.length, 0); assert.equal(result.samples[0].publishable, false); assert.equal(result.samples[0].lines.length, 0);
  });
  await test('Changed result bindings and router context errors invalidate the whole analysis', async () => {
    for (const mode of ['binding', 'router']) {
      let calls = 0;
      const result = await M.analyze(declared(), { count: 3, search: async spec => {
        const value = found(spec); if (++calls === 2) {
          if (mode === 'router') throw Object.assign(new Error('source changed'), { code: 'ENGINE_CONTEXT_CHANGED' });
          value.engineBinding.cardDataHash = 'changed-model-data';
        }
        return value;
      } });
      assert.equal(result.stale, true); assert.equal(result.lines.length, 0); assert.equal(result.samples[0].publishable, false);
    }
  });
  await test('Mutating the original request during search invalidates every sampled result', async () => {
    const spec = declared(); let calls = 0;
    const result = await M.analyze(spec, { count: 3, search: async requested => { if (++calls === 2) spec.context.nested.value = 'new source'; return found(requested); } });
    assert.equal(result.stale, true); assert.equal(result.lines.length, 0); assert.equal(result.samples[0].publishable, false);
  });
  await test('A provider cannot rewrite the sampled scenario or mutate the caller deck', async () => {
    const spec = declared(), before = copy(spec), result = await M.analyze(spec, { count: 1, search: async requested => { requested.deck.main[0].id = 999; return found(requested); } });
    assert.equal(result.lines.length, 0); assert.equal(result.samples[0].status, 'DECK_SAMPLES_SOURCE_MUTATED'); assert.deepEqual(spec, before);
  });
  await test('An optional final replay rechecks ranked lines independently and skips rejected proofs', async () => {
    const calls = [];
    const result = await M.analyze(declared(), { count: 2, maxLines: 2, search: async spec => found(spec, [line(spec, 0), line(spec, 1)]),
      replay: async (saved, options) => { calls.push({ id: saved.sampleId, index: saved.transcript.responses[0].index }); assert.deepEqual(options.deck, saved.sourceSpec.deck); assert.deepEqual(options.context, saved.context);
        return calls.length === 1 ? { pass: false, status: 'REPLAY_MISMATCH' } : { ...copy(saved.replay), freshInvocation: calls.length }; } });
    assert.equal(calls.length, 3); assert.equal(result.lines.length, 2); assert.equal(result.scope.finalReplayByAggregator, true); assert.equal(result.stats.rejectedLines, 1);
    assert(result.lines.every(saved => saved.replay.freshInvocation >= 2));
    assert.equal(result.samples.reduce((n, row) => n + row.lines.length, 0), 2);
  });
  await test('Cancelling a final replay never returns a line accepted before cancellation', async () => {
    const controller = new AbortController(), entered = deferred(), late = deferred();
    const pending = M.analyze(declared(), { count: 1, signal: controller.signal, search: async spec => found(spec), replay: async saved => { entered.resolve(); await late.promise; return saved.replay; } });
    await entered.promise; controller.abort(); const result = await pending;
    assert.equal(result.cancelled, true); assert.equal(result.lines.length, 0); assert(result.samples.every(row => row.publishable === false && row.lines.length === 0)); late.resolve();
  });
  await test('Progress display exceptions do not change native outcomes', async () => {
    const result = await M.analyze(declared(), { count: 1, search: async spec => found(spec), onProgress: () => { throw Error('explicit model UI callback error'); } });
    assert.equal(result.pass, true); assert.equal(result.stats.progressErrors, 2);
  });
  await test('Result copies cannot be changed through a retained provider object', async () => {
    let original;
    const result = await M.analyze(declared(), { count: 1, search: async spec => { original = found(spec); return original; } });
    original.lines[0].sourceSpec.deck.main[0].id = 9999; original.lines[0].metrics.handCards = 999;
    assert.notEqual(result.lines[0].sourceSpec.deck.main[0].id, 9999); assert.equal(result.lines[0].metrics.handCards, 4);
  });
  await test('Invalid analysis goals, providers and result limits are rejected before search', async () => {
    await assert.rejects(() => M.analyze(declared(), {}), error => error.code === 'DECK_SAMPLES_SEARCH_REQUIRED');
    await assert.rejects(() => M.analyze(declared(), { goal: 'win-rate', search: async () => {} }), error => error.code === 'DECK_SAMPLES_GOAL_UNSUPPORTED');
    for (const maxLines of [0, 6, true, 1.5]) await assert.rejects(() => M.analyze(declared(), { maxLines, search: async () => {} }), error => error.code === 'DECK_SAMPLES_LINE_LIMIT_UNSUPPORTED');
  });
  const output = path.resolve(__dirname, '../.cache/universal/deck-samples-unit-report.json'); fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify({ schema: 'ygo-deck-samples-unit-tests/v1', pass: true, modelProvider: true, nativeExecutionPerformed: false, checks, sources: sourceHashes, universalCertified: false }, null, 2) + '\n');
  console.log(JSON.stringify({ pass: true, checks: checks.length, report: output }));
})().catch(error => { console.error(error); process.exitCode = 1; });

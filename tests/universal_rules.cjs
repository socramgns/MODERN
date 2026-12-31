'use strict';

/* Complete source packs are checked here without executing Lua. Persistence
 * failure cases use explicit model stores/backends; native/browser probes are
 * covered separately, rather than being inferred from these mocks. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
const V = require('../src/app/universal-rules-validation.js');
const T = require('../src/app/universal-rules-transport.js');
const Factory = require('../src/app/universal-rules-updater.js');
const root = path.resolve(__dirname, '..');
const directory = path.join(root, '.cache/universal/feed/native-rules');
const manifestBytes = new Uint8Array(fs.readFileSync(path.join(directory, 'manifest.json')));
const release = JSON.parse(new TextDecoder().decode(manifestBytes));
const files = Object.fromEntries(V.names.map(name => [name, new Uint8Array(fs.readFileSync(path.join(directory, name)))]));
const packet = { schema: 'ygo-native-rules-packet/v1', release, files, source: { kind: 'LOCAL_TEST_FIXTURE' } };
const clone = value => structuredClone(value);
const encode = value => new TextEncoder().encode(JSON.stringify(value));
const error = code => Object.assign(new Error(code), { code });
const checks = [];

async function test(name, work) {
  const started = performance.now();
  try {
    await work();
    checks.push({ name, pass: true, milliseconds: Math.round(performance.now() - started) });
    console.log('PASS ' + name);
  } catch (cause) {
    checks.push({ name, pass: false, code: cause.code, message: cause.message });
    throw cause;
  }
}
async function rejects(work, code) {
  await assert.rejects(work, cause => { assert.equal(cause.code, code, cause.message); return true; });
}
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function remote(options = {}) {
  const commit = 'a'.repeat(40), calls = [];
  const state = { changeManifest: false };
  async function fetch(address, request) {
    calls.push({ address, request });
    assert.equal(request.redirect, 'error');
    assert.equal(request.credentials, 'omit');
    if (options.abort) options.abort.abort();
    if (options.missing) return new Response('', { status: 404 });
    if (address === T.api) return new Response(JSON.stringify({ object: { sha: commit, type: 'commit' } }));
    assert(address.startsWith('https://raw.githubusercontent.com/socramgns/MODERN/' + commit + '/native-rules/'), address);
    const name = address.split('/').at(-1);
    let bytes = name === 'manifest.json' ? manifestBytes : files[name];
    assert(bytes, 'No extra or executable resource may be requested: ' + name);
    if (state.changeManifest && name === 'manifest.json') bytes = encode({ ...release, sequence: release.sequence + 1 });
    if (options.truncate === name) bytes = bytes.subarray(0, bytes.length - 1);
    if (options.oversize === name) bytes = new Uint8Array(bytes.length + 1);
    const response = new Response(bytes);
    if (options.redirect) Object.defineProperty(response, 'url', { value: 'https://untrusted.example/rules.json' });
    return response;
  }
  return { fetch, calls, state };
}
const transportOptions = fetch => ({ fetch, crypto, currentBinding: release.binding, currentSequence: 0 });

function environment(initial = {}) {
  const embedded = { schema: 'ygo-native-rules-embedded/v1' };
  const record = { revision: 0, current: null, previous: null, meta: {}, issues: [], ...clone(initial) };
  const events = [];
  let active = { sequence: 0, binding: clone(release.binding) }, generation = 0;
  const state = { events, record, prepares: 0, discards: 0, activations: 0,
    failProbe: false, failActivate: false, failQuota: false, compete: false,
    failCompensation: false, analysisBusy: false, prepareGate: null, preparationStarted: null,
    loads: 0, beforeLoad: null, onPrepared: null, preparedSequences: [], activatedSequences: [] };
  function assertChannel(channel) { assert.equal(channel, 'native-rules'); }
  function competingWrite() {
    record.revision++;
    record.current = { schema: 'another-writer/v1', value: 'do not overwrite' };
    record.meta = { writer: 'another tab' };
  }
  const store = {
    ready: Promise.resolve(),
    async load(channel) { assertChannel(channel); state.loads++; await state.beforeLoad?.(state.loads); return clone(record); },
    async commit(channel, value, metadata, options) {
      assertChannel(channel); events.push('commit');
      if (state.failQuota) throw error('QUOTA_EXCEEDED');
      if (state.compete) competingWrite();
      if (options.expectedRevision !== record.revision) throw error('UPDATE_STORAGE_STALE_CONTEXT');
      record.previous = clone(record.current || options.initialPrevious);
      record.current = clone(value); record.meta = { ...record.meta, ...clone(metadata) }; record.revision++;
      return clone(record);
    },
    async commitBatch(entries, options) {
      events.push('compensate');
      if (state.failCompensation) competingWrite();
      if (options.expectedRevisions['native-rules'] !== record.revision) throw error('UPDATE_STORAGE_STALE_CONTEXT');
      assert.equal(entries.length, 1);
      const entry = entries[0]; assertChannel(entry.channel);
      assert.equal(entry.restorePrevious, true); assert.equal(entry.replaceMetadata, true);
      record.current = clone(entry.payload); record.previous = clone(entry.initialPrevious);
      record.meta = clone(entry.metadata); record.revision++;
      return { pass: true, channels: [clone(record)] };
    },
    async setMeta(channel, metadata, options) {
      assertChannel(channel);
      if (options.expectedRevision !== record.revision) throw error('UPDATE_STORAGE_STALE_CONTEXT');
      record.meta = { ...record.meta, ...clone(metadata) }; record.revision++;
      return clone(record);
    }
  };
  const tokens = new WeakMap();
  const backend = {
    activeRules: () => clone(active),
    async prepareRules(value) {
      events.push('prepare-start'); state.prepares++; state.preparationStarted?.resolve();
      state.preparedSequences.push(value.release?.sequence);
      if (state.prepareGate) await state.prepareGate.promise;
      if (state.failProbe) throw error('RULES_NATIVE_PROBE_FAILED');
      const payload = { schema: 'ygo-native-rules-stored/v1', release: clone(value.release), files: { fixture: true }, source: { kind: 'MODEL_ONLY' } };
      const token = { payload, probe: { pass: true, modelOnly: true } };
      tokens.set(token, generation); events.push('prepare-complete'); await state.onPrepared?.(token); return token;
    },
    activateRules(token) {
      events.push('activate'); if (state.failActivate) throw error('RULES_CONTEXT_CHANGED');
      assert.equal(tokens.get(token), generation); tokens.delete(token); generation++; state.activations++;
      state.activatedSequences.push(token.payload.release.sequence);
      active = { sequence: token.payload.release.sequence, binding: clone(token.payload.release.binding) };
    },
    discardRules(token) {
      // Activation consumes the prepared handle. Finally cleanup of that
      // handle must not dispose the now-active worker, matching the backend.
      if (!tokens.has(token)) return;
      tokens.delete(token); state.discards++; events.push('discard');
    },
    activateEmbedded() { generation++; active = { sequence: 0, binding: clone(release.binding) }; events.push('activate-embedded'); }
  };
  return { state, backend, store, embedded,
    create: () => Factory.create({ store, backend, transport: T, busyAnalysis: () => state.analysisBusy }) };
}

(async () => {
  await test('Real complete data, Lua and source-index pack validates', async () => {
    const checked = await V.unpack(packet, { currentBinding: release.binding, crypto });
    assert.equal(checked.pass, true); assert.equal(checked.counts.runtimeDataEntries, 24563);
    assert.equal(checked.counts.luaFiles, 23060);
  });
  await test('Core and SDK changes require a new HTML', async () => {
    for (const key of ['coreHash', 'sdkHash', 'protocolVersion']) {
      const incompatible = clone(release); incompatible.binding[key] = key === 'protocolVersion' ? 'other-protocol' : 'f'.repeat(64);
      assert.throws(() => V.release(incompatible, release.binding), e => e.code === 'RULES_NEW_HTML_REQUIRED');
    }
  });
  await test('Corrupt compressed data is rejected before Lua parsing', async () => {
    const damaged = { ...packet, files: { ...files, 'card-data.json.gz': files['card-data.json.gz'].slice() } };
    damaged.files['card-data.json.gz'][0] ^= 1;
    await rejects(() => V.unpack(damaged, { currentBinding: release.binding, crypto }), 'RULES_COMPRESSED_HASH');
  });
  await test('Unsafe JSON keys and invalid UTF-8 fail closed', async () => {
    for (const text of ['{"__proto__":{"polluted":true}}', '{"data":{"constructor":{}}}'])
      assert.throws(() => V.parse(new TextEncoder().encode(text)), e => e.code === 'RULES_UNSAFE_KEY');
    assert.throws(() => V.parse(Uint8Array.of(255)), e => e.code === 'RULES_INVALID_JSON');
    assert.equal({}.polluted, undefined);
  });
  await test('Fixed provider pins all three resources to one immutable commit', async () => {
    const source = remote(), options = transportOptions(source.fetch), found = await T.check(options);
    assert.equal(found.available, true); const downloaded = await T.download(found.candidate, options);
    assert.equal(downloaded.release.sequence, release.sequence); assert.equal(source.calls.length, 6);
    assert.deepEqual(Object.keys(downloaded.files).sort(), V.names.slice().sort());
    assert(source.calls.slice(1).every(call => !call.address.endsWith('.wasm') && !call.address.endsWith('.js')));
  });
  await test('Partial and oversized downloads cannot be installed', async () => {
    for (const [setting, code] of [['truncate', 'RULES_DOWNLOAD_HASH'], ['oversize', 'RULES_RESPONSE_TOO_LARGE']]) {
      const source = remote({ [setting]: 'scripts.json.gz' }), options = transportOptions(source.fetch);
      const found = await T.check(options); await rejects(() => T.download(found.candidate, options), code);
    }
  });
  await test('Candidate tampering and immutable manifest drift are rejected', async () => {
    const source = remote(), options = transportOptions(source.fetch), found = await T.check(options);
    const damaged = clone(found.candidate); damaged.manifestRaw += ' ';
    const before = source.calls.length;
    await rejects(() => T.download(damaged, options), 'RULES_CANDIDATE_HASH'); assert.equal(source.calls.length, before);
    source.state.changeManifest = true;
    await rejects(() => T.download(found.candidate, options), 'RULES_IMMUTABLE_MANIFEST_CHANGED');
  });
  await test('Release downgrade and same-sequence binding conflict are rejected', async () => {
    const source = remote();
    await rejects(() => T.check({ ...transportOptions(source.fetch), currentSequence: release.sequence + 1 }), 'RULES_SEQUENCE_DOWNGRADE');
    await rejects(() => T.check({ ...transportOptions(source.fetch), currentSequence: release.sequence,
      currentBinding: { ...release.binding, scriptsCommit: 'f'.repeat(40) } }), 'RULES_SEQUENCE_CONFLICT');
  });
  await test('Redirects are never accepted as package provenance', async () => {
    await rejects(() => T.check(transportOptions(remote({ redirect: true }).fetch)), 'RULES_REDIRECT');
  });
  await test('Unpublished feed returns no available update', async () => {
    const result = await T.check(transportOptions(remote({ missing: true }).fetch));
    assert.equal(result.pass, true); assert.equal(result.status, 'RULES_FEED_NOT_PUBLISHED'); assert.equal(result.available, false);
  });
  await test('Cancellation returns no candidate or downloaded files', async () => {
    const controller = new AbortController(), source = remote({ abort: controller });
    await rejects(() => T.check({ ...transportOptions(source.fetch), signal: controller.signal }), 'CANCELLED');
  });
  await test('Preparation and probe complete before durable write and activation', async () => {
    const env = environment(), updater = env.create(); await updater.ready;
    assert.equal((await updater.apply({ packet })).pass, true);
    assert.deepEqual(env.state.events, ['prepare-start', 'prepare-complete', 'commit', 'activate']);
    assert.equal(env.state.record.current.release.sequence, release.sequence);
    assert.deepEqual(env.state.record.previous, env.embedded); assert.equal(updater.isPublishing, false); updater.close();
  });
  await test('Native-probe failure leaves memory and persistence unchanged', async () => {
    const env = environment(); env.state.failProbe = true; const updater = env.create(); await updater.ready;
    const before = clone(env.state.record); const result = await updater.apply({ packet });
    assert.equal(result.pass, false); assert.equal(result.status, 'RULES_NATIVE_PROBE_FAILED');
    assert.deepEqual(env.state.record, before); assert.equal(env.backend.activeRules().sequence, 0); updater.close();
  });
  await test('Quota failure never activates a prepared worker', async () => {
    const env = environment(); env.state.failQuota = true; const updater = env.create(); await updater.ready;
    const before = clone(env.state.record); assert.equal((await updater.apply({ packet })).status, 'QUOTA_EXCEEDED');
    assert.deepEqual(env.state.record, before); assert.equal(env.state.activations, 0); assert.equal(env.state.discards, 1); updater.close();
  });
  await test('Competing tab write is retained and candidate is discarded', async () => {
    const env = environment(); env.state.compete = true; const updater = env.create(); await updater.ready;
    assert.equal((await updater.apply({ packet })).status, 'UPDATE_STORAGE_STALE_CONTEXT');
    assert.equal(env.state.record.current.schema, 'another-writer/v1'); assert.equal(env.state.activations, 0);
    assert.equal(env.state.discards, 1); updater.close();
  });
  await test('Activation failure restores exact prior payload, history and metadata', async () => {
    const previousRelease = { ...clone(release), sequence: 1 };
    const env = environment({ revision: 5,
      current: { schema: 'ygo-native-rules-stored/v1', release: previousRelease, files: {} },
      previous: { schema: 'ygo-native-rules-embedded/v1' }, meta: { highWaterSequence: 1, automatic: false, custom: 'preserve' } });
    const updater = env.create(); await updater.ready; const before = clone(env.state.record), active = env.backend.activeRules();
    env.state.failActivate = true; assert.equal((await updater.apply({ packet })).status, 'RULES_CONTEXT_CHANGED');
    for (const key of ['current', 'previous', 'meta']) assert.deepEqual(env.state.record[key], before[key]);
    assert(env.state.record.revision > before.revision); assert.deepEqual(env.backend.activeRules(), active); updater.close();
  });
  await test('Failed compensation does not overwrite a later writer', async () => {
    const env = environment(), updater = env.create(); await updater.ready;
    env.state.failActivate = true; env.state.failCompensation = true;
    const result = await updater.apply({ packet });
    assert.equal(result.status, 'RULES_RECOVERY_CONFLICT'); assert.equal(result.storageRestored, false);
    assert.equal(env.state.record.current.schema, 'another-writer/v1'); assert.equal(env.backend.activeRules().sequence, 0); updater.close();
  });
  await test('Rollback retains sequence floor and prevents silent reinstallation', async () => {
    const env = environment(), updater = env.create(); await updater.ready;
    assert((await updater.apply({ packet })).pass); assert((await updater.rollback()).pass);
    assert.equal(env.backend.activeRules().sequence, 0); assert.equal(updater.status().highWaterSequence, release.sequence);
    assert.equal((await updater.apply({ packet })).status, 'RULES_SEQUENCE_DOWNGRADE_OR_REUSE'); updater.close();
  });
  await test('Another tab rollback cannot lower the durable sequence floor', async () => {
    const env = environment(), updater = env.create(); await updater.ready;
    assert.equal(updater.status().highWaterSequence, 0);
    // A second tab installed sequence 10 and rolled back to the same embedded
    // version this tab still uses. Matching active bindings alone is insufficient.
    env.state.record.revision = 7;
    env.state.record.current = clone(env.embedded);
    env.state.record.previous = { schema: 'ygo-native-rules-stored/v1', release: { ...clone(release), sequence: 10 }, files: {} };
    env.state.record.meta = { highWaterSequence: 10, automatic: true };
    const before = clone(env.state.record);
    const result = await updater.apply({ packet });
    assert.equal(result.status, 'RULES_SEQUENCE_DOWNGRADE_OR_REUSE');
    assert.equal(env.state.prepares, 0); assert.equal(env.state.activations, 0);
    assert.deepEqual(env.state.record, before); assert.equal(updater.status().highWaterSequence, 10);
    assert((await updater.configure({ automatic: false })).pass);
    assert.equal(env.state.record.meta.highWaterSequence, 10); updater.close();
  });
  await test('Reload repeats preparation instead of trusting a stored pass flag', async () => {
    const env = environment(), first = env.create(); await first.ready; assert((await first.apply({ packet })).pass); first.close();
    const preparations = env.state.prepares, second = env.create(); await second.ready;
    assert.equal(second.status().status, 'RULES_RESTORED'); assert.equal(env.state.prepares, preparations + 1); second.close();
  });
  await test('Restoration discards an old candidate when another tab replaces its record', async () => {
    const older = { schema: 'ygo-native-rules-stored/v1', release: { ...clone(release), sequence: 1 }, files: {} };
    const env = environment({ revision: 1, current: older, meta: { automatic: true, highWaterSequence: 1 } });
    env.state.onPrepared = token => {
      if (token.payload.release.sequence !== 1) return;
      env.state.record.current = { schema: 'ygo-native-rules-stored/v1', release: clone(release), files: {} };
      env.state.record.meta.highWaterSequence = release.sequence;
      env.state.record.revision++;
    };
    const updater = env.create(); await updater.ready;
    assert.equal(updater.status().status, 'RULES_RESTORED');
    assert.deepEqual(env.state.preparedSequences, [1, release.sequence]);
    assert.deepEqual(env.state.activatedSequences, [release.sequence]);
    assert.equal(env.state.discards, 1); assert.equal(env.backend.activeRules().sequence, release.sequence); updater.close();
  });
  await test('A failed post-preparation storage read disposes the candidate worker', async () => {
    const older = { schema: 'ygo-native-rules-stored/v1', release: { ...clone(release), sequence: 1 }, files: {} };
    const env = environment({ revision: 4, current: older, meta: { highWaterSequence: 1 } });
    env.state.beforeLoad = count => { if (count === 2) throw error('MODEL_STORAGE_READ_FAILED'); };
    const before = clone(env.state.record), updater = env.create(); await updater.ready;
    assert.equal(updater.status().status, 'RULES_RESTORE_FAILED_EMBEDDED_PRESERVED');
    assert.equal(env.state.prepares, 1); assert.equal(env.state.discards, 1); assert.equal(env.state.activations, 0);
    assert.equal(env.backend.activeRules().sequence, 0); assert.deepEqual(env.state.record, before); updater.close();
  });
  await test('A stale tab cannot roll back a newly installed durable version', async () => {
    const env = environment(), updater = env.create(); await updater.ready;
    env.state.record.revision = 3;
    env.state.record.current = { schema: 'ygo-native-rules-stored/v1', release: clone(release), files: {} };
    env.state.record.previous = clone(env.embedded); env.state.record.meta.highWaterSequence = release.sequence;
    const before = clone(env.state.record), result = await updater.rollback();
    assert.equal(result.status, 'RULES_STORAGE_STALE_CONTEXT');
    assert.equal(env.state.prepares, 0); assert.equal(env.state.activations, 0);
    assert.deepEqual(env.state.record, before); updater.close();
  });
  await test('Settings persist without rotating rule history', async () => {
    const env = environment(), first = env.create(); await first.ready;
    assert((await first.configure({ automatic: false })).pass); assert.equal(env.state.record.current, null); assert.equal(env.state.record.previous, null);
    first.close(); const second = env.create(); await second.ready; assert.equal(second.status().automatic, false); second.close();
  });
  await test('A fresh core family inherits only automatic=false and never a legacy payload or sequence floor', async () => {
    const env=environment();let reads=0;env.store.legacyNativeAutomaticPreference=async()=>{reads++;return false;};
    const updater=env.create();await updater.ready;
    assert.equal(reads,1);assert.equal(updater.status().automatic,false);assert.equal(updater.status().highWaterSequence,0);
    assert.equal(env.state.record.current,null);assert.equal(env.state.record.previous,null);assert.deepEqual(env.state.record.meta,{automatic:false});
    let requests=0;const result=await updater.check({automaticRun:true,install:true,fetch:async()=>{requests++;throw Error('Disabled inherited preference fetched');}});
    assert.equal(result.status,'RULES_AUTOMATIC_DISABLED');assert.equal(requests,0);updater.close();
  });
  await test('A concurrent or explicit new-family preference wins over legacy inheritance', async () => {
    const explicit=environment({meta:{automatic:true,highWaterSequence:2}});explicit.store.legacyNativeAutomaticPreference=async()=>{throw Error('Explicit preference must not be replaced');};
    const first=explicit.create();await first.ready;assert.equal(first.status().automatic,true);assert.equal(first.status().highWaterSequence,2);first.close();
    const raced=environment();let reads=0;raced.store.legacyNativeAutomaticPreference=async()=>{reads++;raced.state.record.revision++;raced.state.record.meta.automatic=true;return false;};
    const second=raced.create();await second.ready;assert.equal(reads,1);assert.equal(second.status().automatic,true);assert.equal(raced.state.record.meta.automatic,true);assert.equal(raced.state.record.current,null);second.close();
  });
  await test('Unreadable inherited preference keeps automatic updates disabled and preserves the embedded pair', async () => {
    const env=environment();env.store.legacyNativeAutomaticPreference=async()=>{throw error('UPDATE_READ_FAILED');};
    const updater=env.create();await updater.ready;assert.equal(updater.status().status,'RULES_RESTORE_FAILED_EMBEDDED_PRESERVED');assert.equal(updater.status().automatic,false);
    let requests=0;const result=await updater.check({automaticRun:true,fetch:async()=>{requests++;throw Error('Unresolved preference fetched');}});
    assert.equal(result.status,'RULES_AUTOMATIC_DISABLED');assert.equal(requests,0);assert.equal(env.state.record.current,null);assert.equal(env.state.record.previous,null);updater.close();
  });
  await test('An install preserves another tab latest automatic=false setting', async () => {
    const env = environment(), updater = env.create(); await updater.ready;
    assert.equal(updater.status().automatic, true);
    env.state.record.revision++; env.state.record.meta.automatic = false;
    assert((await updater.apply({ packet })).pass);
    assert.equal(env.state.record.meta.automatic, false); assert.equal(updater.status().automatic, false); updater.close();
  });
  await test('An automatic run reads current durable settings before any network request', async () => {
    const env = environment(), updater = env.create(); await updater.ready;
    assert.equal(updater.status().automatic, true);
    env.state.record.revision++; env.state.record.meta.automatic = false;
    let requests = 0;
    const result = await updater.check({ automaticRun: true, install: true,
      fetch: async () => { requests++; throw new Error('Disabled automatic updates must not fetch'); } });
    assert.equal(result.pass, true); assert.equal(result.status, 'RULES_AUTOMATIC_DISABLED');
    assert.equal(requests, 0); assert.equal(env.state.prepares, 0); assert.equal(updater.status().automatic, false); updater.close();
  });
  await test('Busy operation and cancellation cannot commit a prepared candidate', async () => {
    const env = environment(), updater = env.create(); await updater.ready;
    env.state.prepareGate = deferred(); env.state.preparationStarted = deferred();
    const pending = updater.apply({ packet }); await env.state.preparationStarted.promise;
    assert.equal((await updater.configure({ automatic: false })).status, 'RULES_ALREADY_RUNNING');
    updater.cancel(); env.state.prepareGate.resolve(); const result = await pending;
    assert.equal(result.status, 'CANCELLED'); assert.equal(env.state.record.revision, 0);
    assert.equal(env.state.activations, 0); assert.equal(env.state.discards, 1); updater.close();
  });
  await test('A new analysis started during preparation postpones publication', async () => {
    const env = environment(), updater = env.create(); await updater.ready;
    env.state.prepareGate = deferred(); env.state.preparationStarted = deferred();
    const pending = updater.apply({ packet }); await env.state.preparationStarted.promise;
    env.state.analysisBusy = true; env.state.prepareGate.resolve();
    assert.equal((await pending).status, 'RULES_ANALYSIS_BUSY'); assert.equal(env.state.record.revision, 0);
    assert.equal(env.state.discards, 1); updater.close();
  });
  await test('Six-hour scheduler respects connectivity, idle state, settings and closure', async () => {
    const jobs = new Map(); let nextId = 0;
    const clock = {
      setTimeout(callback, milliseconds) {
        assert.equal(milliseconds, 6 * 60 * 60 * 1000);
        const id = ++nextId; jobs.set(id, callback); return id;
      },
      clearTimeout(id) { jobs.delete(id); },
      take() {
        assert.equal(jobs.size, 1);
        const [id, callback] = jobs.entries().next().value; jobs.delete(id); return callback;
      }
    };
    const sandbox = { module: { exports: {} }, structuredClone, AbortController,
      setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'src/app/universal-rules-updater.js'), 'utf8'), sandbox);
    const ClockFactory = sandbox.module.exports, env = environment(), calls = []; let online = false;
    const updater = ClockFactory.create({ store: env.store, backend: env.backend, timers: true,
      busyAnalysis: () => env.state.analysisBusy, online: () => online,
      transport: {
        async check(options) { calls.push({ kind: 'check', options }); return { pass: true, available: true, candidate: { fixture: true }, release }; },
        async download() { calls.push({ kind: 'download' }); return packet; }
      } });
    await updater.ready; assert.equal(jobs.size, 1);
    await clock.take()(); assert.equal(calls.length, 0, 'Offline polling cannot fetch');
    online = true; env.state.analysisBusy = true;
    await clock.take()(); assert.equal(calls.length, 0, 'Active analysis postpones polling');
    env.state.analysisBusy = false; await clock.take()();
    assert.equal(calls.length, 2); assert.equal(calls[0].kind, 'check');
    assert.equal(calls[0].options.install, true); assert.equal(calls[0].options.automaticRun, true);
    assert.equal(calls[1].kind, 'download'); assert.equal(env.state.activations, 1);
    // Configure cancels the prior timer. The next invocation of the polling
    // callback must consult the new automatic flag and make no request.
    assert((await updater.configure({ automatic: false })).pass);
    await clock.take()(); assert.equal(calls.length, 2, 'Disabling automatic polling stops the next fetch');
    updater.close(); assert.equal(jobs.size, 0);

    // Closing during an awaited check must not resurrect the six-hour timer.
    const closing = environment(), entered = deferred(), gate = deferred();
    const second = ClockFactory.create({ store: closing.store, backend: closing.backend, timers: true,
      online: () => true, busyAnalysis: () => false,
      transport: { async check() { entered.resolve(); await gate.promise; return { pass: true, available: false }; } } });
    await second.ready; const running = clock.take()(); await entered.promise;
    second.close(); assert.equal(jobs.size, 0); gate.resolve(); await running;
    assert.equal(jobs.size, 0, 'An in-flight callback cannot reschedule after close');
    assert.equal(closing.state.prepares, 0); assert.equal(closing.state.record.current, null);
  });
})().catch(cause => { console.error(cause); process.exitCode = 1; }).finally(() => {
  const report = { schema: 'ygo-native-rules-unit-tests/v1', pass: checks.length > 0 && checks.every(check => check.pass),
    count: checks.length, checks, realNativeExecution: false, realSourcePacksValidated: true,
    persistenceCasesUseModelStoreAndBackend: true, externalNetworkRequests: false };
  fs.mkdirSync(path.join(root, '.cache/universal'), { recursive: true });
  fs.writeFileSync(path.join(root, '.cache/universal/rules-unit-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ pass: report.pass, count: report.count, report: '.cache/universal/rules-unit-report.json' }));
});

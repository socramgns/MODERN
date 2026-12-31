/* Real pinned WASM + CardScripts integration. No card-specific legacy engine,
 * mocked native query, effect-text interpreter or stored pass flag is used.
 * Generate .cache/universal resources before running this test.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const runtime = require('../src/app/universal-core-runtime.js');
const decisions = require('../src/app/universal-core-decisions.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packDir = process.env.YGO_UNIVERSAL_PACK_DIR || path.join(root, '.cache/universal');
const vendor = path.join(root, 'src/vendor/ocgcore');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const tests = [];
let factories = 0;

function readPack(name) {
  const base = path.join(packDir, name + '.json');
  const filename = fs.existsSync(base + '.gz') ? base + '.gz' : base;
  const packed = fs.readFileSync(filename);
  const bytes = filename.endsWith('.gz') ? zlib.gunzipSync(packed) : packed;
  return { filename, value: JSON.parse(bytes), hash: hash(bytes) };
}

const dataPack = readPack('card-data');
const scriptPack = readPack('scripts');
const manifest = readPack('manifest').value;
assert.equal(dataPack.hash, manifest.cardDataHash, 'Card data must match the generated asset manifest');
assert.equal(scriptPack.hash, manifest.files['scripts.json'].sha256, 'Lua pack must match the generated asset manifest');
assert.equal(hash(fs.readFileSync(path.join(packDir, 'script-sources.json'))), manifest.scriptsManifestHash,
  'Lua source manifest must match its bound hash');
const cardDataMap = dataPack.value.cards || dataPack.value.cardDataMap || dataPack.value;
const scriptsMap = { ...(scriptPack.value.scripts || scriptPack.value.scriptsMap || scriptPack.value) };
for (const [alias, sourcePath] of Object.entries(scriptPack.value.aliases || {})) {
  assert.equal(typeof scriptsMap[sourcePath], 'string', `Script alias ${alias} must resolve to actual Lua source`);
  scriptsMap[alias] = scriptsMap[sourcePath];
}
const sdkBytes = fs.readFileSync(path.join(vendor, 'sdk.node.mjs'));
const wasmBinary = fs.readFileSync(path.join(vendor, 'core.sync.wasm'));
const sdk = await import(pathToFileURL(path.join(vendor, 'sdk.node.mjs')).href);
const binding = {
  coreHash: hash(wasmBinary), sdkHash: hash(sdkBytes),
  scriptsCommit: manifest.scriptsCommit,
  scriptsManifestHash: manifest.scriptsManifestHash, cardDataHash: dataPack.hash,
  protocolVersion: 'ocgcore-wasm/0.1.7-api11.0-local-patched'
};
const MR5 = 0x800n | 0x2000n | 0x4000n | 0x8000n | 0x20000n;
const team = () => ({ startingLP: 8000, startingDrawCount: 0, drawCountPerTurn: 0 });
const player = (initialHand = [], remainingDeck = [], extraDeck = []) => ({ initialHand, remainingDeck, extraDeck });
function spec(own, setupPlacements = []) {
  return { seed: ['1', '2', '3', '4'], flags: String(MR5 | 0x10n),
    team1: team(), team2: team(), players: [own, player()], setupPlacements };
}
function options(initialSpec, extra = {}) {
  return { coreFactory: init => { factories++; return sdk.default({ ...init, wasmBinary }); },
    wasmBinary, cardDataMap, scriptsMap, binding, spec: initialSpec, ...extra };
}
function zone(snapshot, controller, location) {
  return snapshot.zones.find(z => z.controller === controller && z.location === location).cards.filter(Boolean);
}
function enumerate(snapshot) {
  assert.equal(snapshot.status, 'WAITING', 'Native duel must be waiting for a response');
  const result = decisions.enumerate(snapshot.pendingPrompt);
  assert.equal(result.unsupportedPrompt, false, JSON.stringify(result.unsupportedPrompt));
  assert.equal(result.complete, true, 'Small native fixture prompt must enumerate without truncation');
  assert(result.choices.length, 'Native prompt must offer a response');
  return result.choices;
}
function passiveChoice(snapshot) {
  const choices = enumerate(snapshot), prompt = snapshot.pendingPrompt;
  if (prompt.type === 16) return choices.find(c => c.response.index === null) || choices[0];
  if (prompt.type === 12 || prompt.type === 13) return choices.find(c => c.response.yes === false);
  if (prompt.type === 26) return choices.find(c => c.finish) || choices.find(c => c.selectionRefs.some(r => r.source === 'select_cards')) || choices[0];
  if (prompt.type === 19) return choices.find(c => c.response.position === 1) || choices[0];
  assert.notEqual(prompt.type, 11, 'Do not implicitly choose an idle command');
  assert.notEqual(prompt.type, 10, 'Do not implicitly choose a battle command');
  return choices.find(c => !c.cancellation) || choices[0];
}
async function drive(duel, snapshot, done, max = 50) {
  for (let step = 0; step < max; step++) {
    if (done(snapshot)) return snapshot;
    assert.notEqual(snapshot.status, 'ENDED', 'Fixture duel ended before the target observation');
    snapshot = await duel.respond(passiveChoice(snapshot).response);
  }
  throw new Error('Fixture response limit exceeded');
}
async function activate(duel, code) {
  let snapshot = await duel.start();
  snapshot = await drive(duel, snapshot, s => s.pendingPrompt?.type === 11);
  const choice = enumerate(snapshot).find(c => c.response.type === 1 && c.response.action === 5 && c.selectionRefs.some(r => r.code === code));
  assert(choice, `Native idle command must offer activation of ${code}`);
  return duel.respond(choice.response);
}
async function expectCode(work, code) {
  await assert.rejects(work, error => { assert.equal(error.code, code, error.message); return true; });
}
async function test(name, work) {
  const started = performance.now();
  try { await work(); tests.push({ name, pass: true, milliseconds: Math.round(performance.now() - started) }); }
  catch (error) {
    tests.push({ name, pass: false, error: error.message, code: error.code,
      context: error.context, stack: error.stack?.split('\n').slice(0, 5) });
  }
}

let upstartTranscript;
const upstartSpec = spec(player([70368879], [89631139]));

await test('Native Upstart Goblin draws the real next card and grants the opponent exactly 1000 LP', async () => {
  const duel = await runtime.create(options(upstartSpec));
  try {
    assert.deepEqual(duel.getTranscript().coreVersion, [11, 0]);
    let snapshot = await activate(duel, 70368879);
    snapshot = await drive(duel, snapshot, s => s.pendingPrompt?.type === 11);
    assert.deepEqual(zone(snapshot, 0, 2).map(c => c.code), [89631139]);
    assert.deepEqual(zone(snapshot, 0, 16).map(c => c.code), [70368879]);
    assert.equal(zone(snapshot, 0, 1).length, 0);
    assert.equal(snapshot.field.players[0].lp, 8000);
    assert.equal(snapshot.field.players[1].lp, 9000);
    const transcript = duel.getTranscript();
    assert(transcript.messages.some(m => m.type === 90 && m.player === 0));
    assert(transcript.messages.some(m => m.type === 92 && m.player === 1 && m.amount === 1000));
    assert(transcript.scriptRequests.some(r => r.name === 'c70368879.lua' && !r.missing));
    upstartTranscript = JSON.parse(JSON.stringify(transcript));
  } finally { await duel.destroy(); }
});

await test('Native replay creates a fresh engine and matches complete recorded messages and queries', async () => {
  assert(upstartTranscript, 'Successful native Upstart fixture is required');
  const before = factories;
  const replayed = await runtime.replay(options(upstartSpec), upstartTranscript);
  assert.equal(factories, before + 1);
  assert.equal(replayed.matches, true);
  assert.deepEqual(replayed.transcript, upstartTranscript);
});

await test('Replay rejects altered resource bindings before creating an engine', async () => {
  assert(upstartTranscript);
  const before = factories;
  await expectCode(() => runtime.replay(options(upstartSpec, { binding: { ...binding, coreHash: 'changed' } }), upstartTranscript), 'BINDING_MISMATCH');
  assert.equal(factories, before);
});

await test('Fresh native replay rejects a forged recorded query despite a stored pass flag', async () => {
  assert(upstartTranscript);
  const forged = structuredClone(upstartTranscript);
  forged.pass = true;
  forged.snapshots.at(-1).field.players[1].lp = 999999;
  await expectCode(() => runtime.replay(options(upstartSpec), forged), 'REPLAY_MISMATCH');
});

await test('Native Upstart activation is unavailable when the declared deck is empty', async () => {
  const duel = await runtime.create(options(spec(player([70368879]))));
  try {
    let snapshot = await duel.start();
    snapshot = await drive(duel, snapshot, s => s.pendingPrompt?.type === 11);
    assert(!snapshot.pendingPrompt.activates.some(card => card.code === 70368879));
    assert(!enumerate(snapshot).some(c => c.response.action === 5 && c.selectionRefs.some(r => r.code === 70368879)));
    assert.equal(snapshot.field.players[1].lp, 8000);
  } finally { await duel.destroy(); }
});

await test('A missing real effect script fails closed instead of treating the card as a vanilla', async () => {
  const missing = { ...scriptsMap };
  delete missing['c70368879.lua'];
  await expectCode(() => runtime.create(options(upstartSpec, { scriptsMap: missing })), 'MISSING_SCRIPT');
});

await test('Native Utopia Xyz Summon consumes two level-four monsters and records ordered host material codes', async () => {
  const initial = spec(player([], [], [84013237]), [
    { team: 0, code: 69140098, location: 4, sequence: 0, position: 1 },
    { team: 0, code: 15025844, location: 4, sequence: 1, position: 1 }
  ]);
  const duel = await runtime.create(options(initial));
  try {
    let snapshot = await duel.start();
    snapshot = await drive(duel, snapshot, s => s.pendingPrompt?.type === 11);
    const summon = enumerate(snapshot).find(c => c.response.action === 1 && c.selectionRefs.some(r => r.code === 84013237));
    assert(summon, 'Native core must offer the actual Utopia summoning procedure');
    snapshot = await duel.respond(summon.response);
    snapshot = await drive(duel, snapshot, s => s.pendingPrompt?.type === 11);
    const monsters = zone(snapshot, 0, 4);
    assert.deepEqual(monsters.map(c => c.code), [84013237]);
    assert.deepEqual([...monsters[0].overlayCards].sort((a, b) => a - b), [15025844, 69140098]);
    assert.equal(snapshot.materials.length, 2);
    assert.deepEqual(snapshot.materials.map(m => m.code), monsters[0].overlayCards);
    assert(snapshot.materials.every(m => m.nativeDetailsAvailable === true && m.owner === 0 && m.card.code === m.code));
    assert.equal(snapshot.queryCoverage.overlay, 'NATIVE_MATERIAL_DETAILS');
    assert.equal(snapshot.queryCoverage.materialDetailsAvailable, true);
    assert.equal(snapshot.queryCoverage.completeInternalState, false);
    assert.equal(zone(snapshot, 0, 64).length, 0);
    const replayed = await runtime.replay(options(initial), duel.getTranscript());
    assert.equal(replayed.matches, true);
  } finally { await duel.destroy(); }
});

await test('Native deck sorting accepts all six rank permutations and the one-byte keep-default response', async () => {
  const initial = spec(player([], [89631139, 69140098, 15025844]), [
    { team: 0, code: 49998907, location: 8, sequence: 0, position: 8 }
  ]);
  let accepted = 0;
  for (let choiceIndex = 0; choiceIndex < 7; choiceIndex++) {
    const duel = await runtime.create(options(initial));
    try {
      let snapshot = await activate(duel, 49998907);
      snapshot = await drive(duel, snapshot, s => s.pendingPrompt?.type === 25);
      const nativeInput = snapshot.pendingPrompt.cards.map(c => c.code);
      assert.equal(nativeInput.length, 3);
      const choices = enumerate(snapshot);
      assert.equal(choices.length, 7);
      const chosen = choices[choiceIndex];
      snapshot = await duel.respond(chosen.response);
      snapshot = await drive(duel, snapshot, s => s.pendingPrompt?.type === 11);
      // Native query order is bottom-to-top; SortDecktop prompt is top-to-bottom.
      const expectedTop = nativeInput.slice();
      if (chosen.response.order) chosen.response.order.forEach((rank, inputIndex) => { expectedTop[rank] = nativeInput[inputIndex]; });
      assert.deepEqual(zone(snapshot, 0, 1).map(c => c.code).reverse(), expectedTop);
      assert.deepEqual(zone(snapshot, 0, 16).map(c => c.code), [49998907]);
      assert(!duel.getTranscript().messages.some(m => m.type === 1));
      if (choiceIndex === 3) assert.equal((await runtime.replay(options(initial), duel.getTranscript())).matches, true);
      accepted++;
    } finally { await duel.destroy(); }
  }
  assert.equal(accepted, 7);
});

const report = { pass: tests.every(t => t.pass), total: tests.length, factories, binding,
  resources: { cardData: dataPack.filename, scripts: scriptPack.filename }, tests };
console.log(JSON.stringify(report, null, 2));
if (!report.pass) process.exitCode = 1;

/* Real native searches of two distinct forty-card physical opening samples.
 * These constructed protocol fixtures are not tournament deck references. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const M = require('../src/app/universal-deck-samples.js');
const C = require('../src/app/universal-core-scenario.js');
const R = require('../src/app/universal-core-runtime.js');
const S = require('../src/app/universal-core-search.js');
const D = require('../src/app/universal-core-decisions.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packs = path.join(root, '.cache/universal'), vendor = path.join(root, 'src/vendor/ocgcore');
const sha = body => crypto.createHash('sha256').update(body).digest('hex');
const bytes = name => fs.readFileSync(path.join(packs, name));
const sources = Object.fromEntries(['src/app/universal-deck-samples.js', 'src/app/universal-core-scenario.js', 'src/app/universal-core-search.js', 'tests/universal_deck_samples_native.mjs'].map(name => [name, sha(fs.readFileSync(path.join(root, name)))]));
const manifest = JSON.parse(bytes('manifest.json')), cards = JSON.parse(bytes('card-data.json')), scripts = JSON.parse(bytes('scripts.json'));
assert.equal(sha(bytes('card-data.json')), manifest.cardDataHash);
assert.equal(sha(bytes('scripts.json')), manifest.files['scripts.json'].sha256);
const scriptMap = { ...scripts.scriptsMap };
for (const [alias, target] of Object.entries(scripts.aliases)) scriptMap[alias] = scriptMap[target];
const sdk = await import(pathToFileURL(path.join(vendor, 'sdk.node.mjs')));
const wasmBinary = fs.readFileSync(path.join(vendor, 'core.sync.wasm'));
const binding = { coreHash: sha(wasmBinary), sdkHash: sha(fs.readFileSync(path.join(vendor, 'sdk.node.mjs'))),
  scriptsCommit: manifest.scriptsCommit, scriptsManifestHash: manifest.scriptsManifestHash,
  cardDataHash: manifest.cardDataHash, protocolVersion: 'ocgcore-wasm/0.1.7-api11.0-local-patched' };
const known = new Set(JSON.parse(fs.readFileSync(path.join(root, 'src/data/cards.json'))).map(row => row[0]));
const normals = Object.entries(cards.recordsBySource['cards.cdb'])
  .filter(([code, row]) => row.data.type === 17 && row.data.alias === 0 && row.data.level >= 1 && row.data.level <= 4 && (row.sourceTags.ot & 2) && known.has(Number(code)))
  .slice(0, 14).map(([code]) => Number(code));
assert.equal(normals.length, 14);
const deck = { main: normals.map((id, index) => ({ id, qty: index === 13 ? 1 : 3 })), extra: [], side: [] };
const physical = deck.main.flatMap(row => Array(row.qty).fill(row.id));
const spec = { deck, openingIds: physical.slice(0, 5), remainingDeckIds: physical.slice(5),
  context: { format: 'tcg', opponentPolicy: 'PASS', nativeOwnTurns: 1, seed: 'native-core-seed-preserved' } };
const before = structuredClone(spec), deps = { runtime: R, decisions: D, yieldControl: async () => {} };
let freshFactories = 0, searched = 0, replayed = 0;
const factory = init => { freshFactories++; return sdk.default({ ...init, wasmBinary }); };
const runtimeOptions = requested => ({ sdk, coreFactory: factory, wasmBinary, binding, cardDataMap: cards.cardDataMap, scriptsMap: scriptMap,
  spec: C.create(requested, { sdk, cardDataMap: cards.cardDataMap, primaryCards: cards.recordsBySource['cards.cdb'] }).runtimeSpec });
const checks = [];
function check(name, condition, detail) { assert(condition, detail ? JSON.stringify(detail) : name); checks.push(name); console.log('PASS ' + name); }

const result = await M.analyze(spec, {
  count: 2, seed: 'native-sampled-two-hands', maxLines: 3, goal: 'resources',
  limits: { maxNodes: 120, maxResponses: 20, maxMs: 8000, maxChoices: 64, maxWork: 10000, maxQueue: 1024, maxLines: 2 },
  search: async (requested, options) => {
    searched++;
    const mapped = C.create(requested, { sdk, cardDataMap: cards.cardDataMap, primaryCards: cards.recordsBySource['cards.cdb'] });
    const readyCore = await sdk.default({ sync: true, wasmBinary });
    const found = await S.search({ runtimeOptions: { ...runtimeOptions(requested), readyCore }, context: requested.context,
      perspective: mapped.perspective, ownTurns: mapped.ownTurns, opponentPolicy: mapped.opponentPolicy,
      goal: options.goal, limits: options.limits, signal: options.signal, onProgress: options.onProgress }, deps);
    return { ...found, backend: 'ocgcore', engineBinding: binding,
      lines: found.lines.map(line => ({ ...line, backend: 'ocgcore', engineBinding: binding, sourceSpec: structuredClone(requested) })) };
  },
  replay: async line => {
    replayed++;
    return S.replay(line, { runtimeOptions: runtimeOptions(line.sourceSpec), context: line.context }, deps);
  }
});
check('Two physically complete sampled openings run through the actual native core', searched === 2 && result.completedSamples === 2 && result.samples.every(row => row.searchPass), result.samples.map(row => ({ status: row.status, count: row.searchVerifiedLineCount })));
check('The aggregate selects at most five discovered lines and performs separate final native replays', result.pass && result.lines.length > 0 && result.lines.length <= 3 && replayed === result.lines.length && result.scope.finalReplayByAggregator, { lines: result.lines.length, replayed });
check('Each displayed line keeps its own initial physical hand and complete remaining deck', result.lines.every(line => {
  const player = line.transcript.spec.players[line.perspective];
  return JSON.stringify(player.initialHand) === JSON.stringify(line.sourceSpec.openingIds) && JSON.stringify(player.remainingDeck) === JSON.stringify(line.sourceSpec.remainingDeckIds)
    && player.initialHand.length === 5 && player.remainingDeck.length === 35 && result.samples.some(row => row.sampleId === line.sampleId && JSON.stringify(row.spec) === JSON.stringify(line.sourceSpec));
}));
check('The caller deck, declared hand, order and core RNG seed remain unchanged', JSON.stringify(before) === JSON.stringify(spec));
check('Fresh native proofs use the expected source binding without cached cross-hand substitutions', freshFactories >= replayed + result.samples.reduce((sum, row) => sum + row.searchVerifiedLineCount, 0) && result.lines.every(line => line.replay.pass === true && line.replay.status === 'NATIVE_REPLAY_MATCHED' && JSON.stringify(line.replay.binding) === JSON.stringify(binding)), { freshFactories, replayed });
check('Small sampled results do not advertise representativeness, probability or global best plays', result.coverage.representativeSampleProven === false && result.coverage.probabilityEstimate === null && result.coverage.globalOptimalityProven === false && result.coverage.winRateMeasured === false);

const report = { schema: 'ygo-deck-samples-native-tests/v1', pass: true, checks, binding, searchedSamples: searched, finalNativeReplays: replayed,
  freshFactories, selectedLines: result.lines.length, generatedSamples: result.generatedSamples, distinctOpeningHands: result.distinctOpeningHands,
  sources,
  nativeEngineMocked: false, networkUsed: false, tournamentDeckFixtures: false, representativeSampleProven: false, globalOptimalityProven: false, universalCertified: false };
const output = path.join(packs, 'deck-samples-native-report.json'); fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ pass: true, checks: checks.length, selectedLines: result.lines.length, freshFactories, report: output }));

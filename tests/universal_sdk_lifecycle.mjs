import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';
import createCore, { OcgCoreInternal } from '../src/vendor/ocgcore/sdk.node.mjs';

const root = new URL('../src/vendor/ocgcore/', import.meta.url);
const binary = new Uint8Array(await readFile(new URL('core.sync.wasm', root)));
const options = () => ({
  seed: [1n, 2n, 3n, 4n], flags: 0n,
  team1: { startingLP: 8000, startingDrawCount: 0, drawCountPerTurn: 0 },
  team2: { startingLP: 8000, startingDrawCount: 0, drawCountPerTurn: 0 },
  cardReader: () => null, scriptReader: () => null,
});
const card = code => ({ code, alias: 0, setcodes: [1, 2, 0x1234, 0xfedc],
  type: 17, level: 4, attribute: 1, race: 1n, attack: 1200, defense: 800,
  lscale: 0, rscale: 0, link_marker: 0 });
const newCard = code => ({ code, team: 0, duelist: 0, controller: 0,
  location: 2, sequence: 0, position: 8 });

const core = await createCore({ sync: true, wasmBinary: binary });
assert.deepEqual(core.getVersion(), [11, 0]);
const { module: native, callbacks } = core[OcgCoreInternal];
const initialStack = native.stackSave();
assert.equal(callbacks.size, 0);

// This is a real native creation error, not a mocked return code.
for (let i = 0; i < 100; i++) {
  assert.equal(core.createDuel({ ...options(), seed: [0n, 0n, 0n, 0n] }), null);
  assert.equal(native.stackSave(), initialStack, 'failed native creation leaked the stack');
  assert.equal(callbacks.size, 0, 'failed native creation retained callbacks');
}
assert.throws(() => core.createDuel({ ...options(), flags: 1 }), TypeError);
assert.equal(native.stackSave(), initialStack, 'serialization error leaked the stack');
assert.equal(callbacks.size, 0, 'serialization error retained callbacks');

const originalCreate = native._ocgapiCreateDuel;
native._ocgapiCreateDuel = () => { throw new Error('creation bridge failure'); };
try { assert.throws(() => core.createDuel(options()), /creation bridge failure/); }
finally { native._ocgapiCreateDuel = originalCreate; }
assert.equal(native.stackSave(), initialStack);
assert.equal(callbacks.size, 0);

const duel = core.createDuel(options());
assert.ok(duel);
assert.equal(callbacks.size, 1);
const originalNewCard = native._ocgapiDuelNewCard;
native._ocgapiDuelNewCard = () => { throw new Error('card bridge failure'); };
try { assert.throws(() => core.duelNewCard(duel, newCard(1)), /card bridge failure/); }
finally { native._ocgapiDuelNewCard = originalNewCard; }
assert.equal(native.stackSave(), initialStack, 'failed new-card bridge leaked the stack');
const originalWriteString = native.stringToUTF8;
const originalFree = native._free;
let scriptFrees = 0;
native._free = pointer => { scriptFrees++; return originalFree(pointer); };
native.stringToUTF8 = () => { throw new Error('script encoding failure'); };
try { assert.throws(() => core.loadScript(duel, 'test.lua', 'return true'), /script encoding failure/); }
finally { native.stringToUTF8 = originalWriteString; native._free = originalFree; }
assert.equal(scriptFrees, 1, 'failed script encoding leaked its allocation');
assert.equal(native.stackSave(), initialStack, 'failed script encoding leaked the stack');
core.destroyDuel(duel);
assert.equal(callbacks.size, 0);

const replacement = core.createDuel(options());
assert.ok(replacement);
core.destroyDuel(duel); // An old handle must never destroy a replacement duel.
assert.equal(callbacks.size, 1);
assert.equal(core.duelQueryCount(replacement, 0, 2), 0);
core.destroyDuel(replacement);
core.destroyDuel(replacement);
assert.equal(callbacks.size, 0);

// Read setcodes repeatedly through the real native bridge. Its reader-done
// callback owns/frees these pointers; caching them in JS would double-free.
const originalMalloc = native._malloc;
const allocations = [];
native._malloc = size => { const pointer = originalMalloc(size); allocations.push(pointer); return pointer; };
try {
  for (let i = 0; i < 160; i++) {
    const current = core.createDuel({ ...options(), cardReader: code => code ? card(code) : null });
    assert.ok(current);
    for (let code = 1; code <= 12; code++) core.duelNewCard(current, newCard(code));
    assert.equal(core.duelQueryCount(current, 0, 2), 12);
    core.destroyDuel(current);
    assert.equal(callbacks.size, 0);
    assert.equal(native.stackSave(), initialStack);
  }
} finally { native._malloc = originalMalloc; }
assert.equal(allocations.length, 160 * 12);
assert.ok(new Set(allocations).size < allocations.length / 2,
  'setcode pointers should be recycled by the native owner during repeated duels');

// Exercise the exact browser IIFE artifact in an isolated JS realm. A real
// browser test is separate; this regression catches the import.meta URL path
// and proves initialization needs no fetch/JSPI even without a script URL.
let fetchCalls = 0;
const browser = vm.createContext({ console, WebAssembly, TextDecoder, TextEncoder,
  URL, crypto: webcrypto, setTimeout, clearTimeout,
  fetch: () => { fetchCalls++; throw new Error('external fetch is forbidden'); } });
vm.runInContext(await readFile(new URL('sdk.browser.js', root), 'utf8'), browser);
browser.binary = binary;
const browserCore = await vm.runInContext(
  'YGOOCGCoreSDK.createCore({sync:true, wasmBinary:binary})', browser);
assert.deepEqual(Array.from(browserCore.getVersion()), [11, 0]);
const browserDuel = browserCore.createDuel(options());
assert.ok(browserDuel);
browserCore.destroyDuel(browserDuel);
assert.equal(fetchCalls, 0);

console.log(JSON.stringify({ test: 'universal_sdk_lifecycle', result: 'PASS',
  nativeApi: core.getVersion(), failedNativeCreations: 100,
  repeatedDuels: 160, setcodeAllocations: allocations.length,
  distinctSetcodePointers: new Set(allocations).size,
  browserIifeVm: 'PASS', fetchCalls }));

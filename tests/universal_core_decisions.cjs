'use strict';

// Small, hand-counted native protocol cases. These tests do not use the old
// card-specific engine or an effect-text model as a correctness oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const filename = process.env.YGO_DECISIONS_SOURCE ? path.resolve(process.env.YGO_DECISIONS_SOURCE) : path.resolve(__dirname, '../src/app/universal-core-decisions.js');
const decisions = require(filename);
let patchedSDK;
async function announcementSDK() {
  if (!patchedSDK) patchedSDK = await import(pathToFileURL(path.resolve(__dirname, '../src/vendor/ocgcore/sdk.node.mjs')).href);
  return patchedSDK;
}
const nativeCard = (code, extra = {}) => ({ code, alias: 0, type: 17, race: '1', attribute: 1, setcodes: [], ...extra });
const announcementOptions = (records, sdk) => decisions.prepareAnnouncementOptions(Object.fromEntries(records.map(row => [String(row.code), row])), sdk);
const tests = [];
const card = (code, sequence, extra = {}) => ({ code, controller: 0, location: 2, sequence, position: 1, ...extra });
const prompt = (type, fields = {}) => ({ type, player: 0, ...fields });
const responses = result => result.choices.map(choice => choice.response);
const indices = result => responses(result).map(response => response.indicies);
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}
async function test(name, run) {
  try { await run(); tests.push({ name, pass: true }); }
  catch (error) { tests.push({ name, pass: false, error: error.stack }); }
}

(async () => {
  await test('Pinned protocol constants match the actual ocgcore-wasm 0.1.7 SDK', async () => {
    const sdkPath = path.resolve(__dirname, '../../universal-research/ocgcore-wasm-npm-0.1.7/dist/index.js');
    const sdk = await import(pathToFileURL(sdkPath).href);
    for (const [group, constants] of Object.entries(decisions.constants)) {
      for (const [name, value] of Object.entries(constants)) assert.equal(sdk[group][name], value, `${group}.${name}`);
    }
  });

  await test('Browser UMD export works without Node and enumeration does not mutate the native snapshot', () => {
    const context = { window: {} };
    vm.runInNewContext(fs.readFileSync(filename, 'utf8'), context, { filename });
    assert.equal(typeof context.window.YGOUniversalCoreDecisions.enumerate, 'function');
    const snapshot = freeze(prompt(15, { can_cancel: false, min: 1, max: 1, selects: [card(100, 0), card(100, 1)] }));
    const before = structuredClone(snapshot);
    const result = decisions.enumerate(snapshot);
    assert.deepEqual(snapshot, before);
    assert.deepEqual(indices(result), [[0], [1]]);
    assert.deepEqual(result.choices.map(choice => choice.selectionRefs[0].sequence), [0, 1]);
  });

  await test('Three physical cards produce all six one-or-two-card selections and an allowed cancellation', () => {
    const result = decisions.enumerate(prompt(15, { can_cancel: true, min: 1, max: 2, selects: [card(101, 0), card(102, 1), card(103, 2)] }));
    assert.deepEqual(indices(result), [[0], [1], [2], [0, 1], [0, 2], [1, 2], null]);
    assert.equal(result.complete, true);
    assert.equal(result.unsupportedPrompt, false);
    assert.equal(result.choices.at(-1).cancellation, true);
  });

  await test('Zero minimum is an empty selection, distinct from cancellation; max may exceed pool size', () => {
    const zero = decisions.enumerate(prompt(15, { can_cancel: false, min: 0, max: 1, selects: [card(1, 0), card(2, 1)] }));
    assert.deepEqual(indices(zero), [[], [0], [1]]);
    const bounded = decisions.enumerate(prompt(15, { can_cancel: false, min: 2, max: 4, selects: [card(1, 0), card(2, 1), card(3, 2)] }));
    assert.deepEqual(indices(bounded), [[0, 1], [0, 2], [1, 2], [0, 1, 2]]);
    assert.equal(bounded.complete, true);
  });

  await test('A forced chain never receives a pass response and an optional chain does', () => {
    const fields = { forced: true, selects: [card(1, 0, { description: 123n }), card(2, 1)] };
    assert.deepEqual(responses(decisions.enumerate(prompt(16, fields))), [{ type: 8, index: 0 }, { type: 8, index: 1 }]);
    assert.deepEqual(responses(decisions.enumerate(prompt(16, { ...fields, forced: false }))), [{ type: 8, index: 0 }, { type: 8, index: 1 }, { type: 8, index: null }]);
    assert.deepEqual(responses(decisions.enumerate(prompt(16, { forced: true, selects: [] }))), []);
  });

  await test('Idle and battle command indices refer to their own source lists and phase flags', () => {
    const idle = decisions.enumerate(prompt(11, { summons: [card(1, 0)], special_summons: [card(2, 1), card(3, 2)], pos_changes: [], monster_sets: [], spell_sets: [], activates: [card(4, 3, { description: 99n })], to_bp: true, to_ep: false, shuffle: true }));
    assert.deepEqual(responses(idle), [
      { type: 1, action: 0, index: 0 }, { type: 1, action: 1, index: 0 }, { type: 1, action: 1, index: 1 },
      { type: 1, action: 5, index: 0 }, { type: 1, action: 6, index: null }, { type: 1, action: 8, index: null }
    ]);
    assert.equal(idle.choices[3].selectionRefs[0].description, 99n);
    const battle = decisions.enumerate(prompt(10, { chains: [card(5, 0)], attacks: [card(6, 1, { can_direct: true })], to_m2: false, to_ep: true }));
    assert.deepEqual(responses(battle), [{ type: 0, action: 0, index: 0 }, { type: 0, action: 1, index: 0 }, { type: 0, action: 3, index: null }]);
  });

  await test('Yes/no, effect yes/no, options and announced numbers use the SDK response shape', () => {
    assert.deepEqual(responses(decisions.enumerate(prompt(13, { description: 55n }))), [{ type: 3, yes: false }, { type: 3, yes: true }]);
    assert.deepEqual(responses(decisions.enumerate(prompt(12, { ...card(5, 0), description: 66n }))), [{ type: 2, yes: false }, { type: 2, yes: true }]);
    assert.deepEqual(responses(decisions.enumerate(prompt(14, { options: [7n, 100n] }))), [{ type: 4, index: 0 }, { type: 4, index: 1 }]);
    const number = decisions.enumerate(prompt(143, { options: [500n, 1000n] }));
    assert.deepEqual(responses(number), [{ type: 19, value: 0 }, { type: 19, value: 1 }]);
    assert.equal(number.choices[1].selectionRefs[0].value, 1000n);
  });

  await test('Position masks yield only the individual offered position bits', () => {
    const result = decisions.enumerate(prompt(19, { code: 7, positions: 11 }));
    assert.deepEqual(responses(result), [{ type: 11, position: 1 }, { type: 11, position: 2 }, { type: 11, position: 8 }]);
    assert.equal(result.complete, true);
    assert.equal(decisions.enumerate(prompt(19, { code: 7, positions: 17 })).unsupportedPrompt.reason, 'invalid-prompt-or-options');
  });

  await test('Place masks are relative to the prompting player, handle bit 31 and ignore reserved monster bits', () => {
    // Five offered places: own M0/M6/S5 and opponent M2/S7.
    const openBits = (1 << 0) | (1 << 6) | (1 << 13) | (1 << 18) | (1 << 31);
    const fields = { count: 2, field_mask: (~openBits) >>> 0 };
    const result = decisions.enumerate({ type: 18, player: 1, ...fields });
    assert.equal(result.choices.length, 10); // Five choose two.
    assert.deepEqual(result.choices[0].response, { type: 10, places: [{ player: 1, location: 4, sequence: 0 }, { player: 1, location: 4, sequence: 6 }] });
    assert.deepEqual(result.choices.at(-1).response, { type: 10, places: [{ player: 0, location: 4, sequence: 2 }, { player: 0, location: 8, sequence: 7 }] });
    const disabled = decisions.enumerate({ type: 24, player: 1, ...fields });
    assert.equal(disabled.choices[0].response.type, 9);
    const reserved = decisions.enumerate(prompt(18, { count: 1, field_mask: (~((1 << 7) | (1 << 23))) >>> 0 }));
    assert.deepEqual(reserved.choices, []);
    assert.equal(reserved.complete, true);
  });

  await test('Weighted tribute values allow one double tribute and do not mistake min for card count', () => {
    const result = decisions.enumerate(prompt(20, { min: 2, max: 2, can_cancel: false, selects: [card(1, 0, { release_param: 2 }), card(2, 1, { release_param: 1 }), card(3, 2, { release_param: 1 })] }));
    assert.deepEqual(indices(result), [[0], [0, 1], [0, 2], [1, 2]]);
    assert.equal(result.legalValidated, false);
    assert(result.choices.every(choice => choice.candidateOnly));
    const single = decisions.enumerate(prompt(20, { min: 2, max: 1, can_cancel: true, selects: [card(1, 0, { release_param: 2 }), card(2, 1, { release_param: 1 })] }));
    assert.deepEqual(indices(single), [[0], null]);
  });

  await test('Sum candidates retain mandatory cards without shifting optional response indices', () => {
    const result = decisions.enumerate(prompt(23, { select_max: 0, amount: 4, min: 1, max: 2,
      selects_must: [card(99, 5, { amount: 1 })], selects: [card(1, 0, { amount: 1 }), card(2, 1, { amount: 2 }), card(3, 2, { amount: 3 })] }));
    assert.deepEqual(indices(result), [[0], [1], [2], [0, 1], [0, 2], [1, 2]]);
    // Hand-computed exact target 4 has optional subset [2] or [0,1]. Both
    // survive candidate generation; native acceptance remains a separate step.
    assert(result.choices.some(choice => JSON.stringify(choice.response.indicies) === '[2]'));
    assert(result.choices.some(choice => JSON.stringify(choice.response.indicies) === '[0,1]'));
    assert(result.choices.every(choice => choice.selectionRefs[0].source === 'selects_must' && choice.selectionRefs[0].code === 99));
    assert.equal(result.candidateComplete, true);
    assert.equal(result.legalValidated, false);
    const greater = decisions.enumerate(prompt(23, { select_max: 1, amount: 4, min: 0, max: 0, selects_must: [], selects: [card(1, 0, { amount: 1 }), card(2, 1, { amount: 4 })] }));
    assert.deepEqual(indices(greater), [[], [0], [1], [0, 1]]);
  });

  await test('Select/unselect uses concatenated indices and null only when finish or cancel is allowed', () => {
    const fields = { min: 1, max: 2, select_cards: [card(1, 0), card(2, 1)], unselect_cards: [card(3, 2)], can_finish: false, can_cancel: false };
    assert.deepEqual(responses(decisions.enumerate(prompt(26, fields))), [{ type: 7, index: 0 }, { type: 7, index: 1 }, { type: 7, index: 2 }]);
    const finish = decisions.enumerate(prompt(26, { ...fields, can_finish: true }));
    assert.deepEqual(finish.choices.at(-1).response, { type: 7, index: null });
    assert.equal(finish.choices.at(-1).finish, true);
    assert.equal(finish.choices[2].selectionRefs[0].source, 'unselect_cards');
    assert.equal(finish.choices[2].selectionRefs[0].index, 0);
  });

  await test('Counter removal enumerates all three bounded distributions for removing two from two cards', () => {
    const result = decisions.enumerate(prompt(22, { counter_type: 0x10, count: 2, cards: [card(1, 0, { count: 2 }), card(2, 1, { count: 2 })] }));
    assert.deepEqual(responses(result), [{ type: 13, counters: [0, 2] }, { type: 13, counters: [1, 1] }, { type: 13, counters: [2, 0] }]);
    assert.deepEqual(responses(decisions.enumerate(prompt(22, { count: 0, cards: [card(1, 0, { count: 0 })] }))), [{ type: 13, counters: [0] }]);
  });

  await test('Race and attribute selections preserve high bigint bits and exact announced cardinality', () => {
    const high = 1n << 40n;
    assert.deepEqual(responses(decisions.enumerate(prompt(140, { count: 2, available: 1n | 4n | high }))), [
      { type: 16, races: [1n, 4n] }, { type: 16, races: [1n, high] }, { type: 16, races: [4n, high] }
    ]);
    assert.deepEqual(responses(decisions.enumerate(prompt(141, { count: 1, available: 34 }))), [{ type: 17, attributes: [2] }, { type: 17, attributes: [32] }]);
  });

  await test('Prepared announcement context is lazy and does not change ordinary protocol enumeration', () => {
    const options = decisions.prepareAnnouncementOptions(undefined, undefined);
    assert.equal(options.cardPoolComplete, true);
    assert.deepEqual(responses(decisions.enumerate(prompt(13), options)), [{ type: 3, yes: false }, { type: 3, yes: true }]);
    assert.equal(decisions.enumerate(prompt(142, { opcodes: [] }), options).unsupportedPrompt.reason, 'announce-card-needs-catalogue');
  });

  await test('Card announcement filters full native metadata using the actual patched SDK attribute predicate', async () => {
    const sdk = await announcementSDK(), records = freeze([nativeCard(30, { attribute: 4 }), nativeCard(10, { attribute: 1 }), nativeCard(20, { attribute: 4 })]);
    const input = freeze(prompt(142, { opcodes: [4n, sdk.OcgOpCode.ISATTRIBUTE] })), before = structuredClone({ input, records });
    const result = decisions.enumerate(input, announcementOptions(records, sdk));
    assert.deepEqual(responses(result), [{ type: 18, card: 20 }, { type: 18, card: 30 }]);
    assert.equal(result.complete, true);assert.equal(result.legalValidated, false);assert.equal(result.requiresNativeValidation, true);
    assert(result.choices.every(choice => choice.candidateOnly && choice.legalValidated === false));
    assert.deepEqual({ input, records }, before);
  });

  await test('Native card declaration keeps uint64 race and setcode-subtype filters exact', async () => {
    const sdk = await announcementSDK(), high = 1n << 40n;
    const records = [nativeCard(10, { race: String(high), setcodes: [0x3042] }), nativeCard(20, { race: 2n, setcodes: [0x2042] }), nativeCard(30, { race: high, setcodes: [0x1043] })];
    const options = announcementOptions(records, sdk);
    assert.deepEqual(responses(decisions.enumerate(prompt(142, { opcodes: [high, sdk.OcgOpCode.ISRACE] }), options)), [{ type: 18, card: 10 }, { type: 18, card: 30 }]);
    assert.deepEqual(responses(decisions.enumerate(prompt(142, { opcodes: [0x1042n, sdk.OcgOpCode.ISSETCARD] }), options)), [{ type: 18, card: 10 }]);
    assert.deepEqual(responses(decisions.enumerate(prompt(142, { opcodes: [20n, sdk.OcgOpCode.ISCODE] }), options)), [{ type: 18, card: 20 }]);
  });

  await test('Actual Prohibition and Lullaby opcode patterns retain only legal card categories', async () => {
    const sdk = await announcementSDK(), O = sdk.OcgOpCode, extra = 75505728n;
    const records = [nativeCard(10), nativeCard(20, { type: 65 }), nativeCard(30, { type: 2 }), nativeCard(40, { type: 4 }), nativeCard(50, { type: 8193 }), nativeCard(60, { type: 8388609 }), nativeCard(70, { type: 67108865 })];
    const options = announcementOptions(records, sdk);
    const prohibition = decisions.enumerate(prompt(142, { opcodes: [7n, O.ISTYPE] }), options);
    assert.deepEqual(responses(prohibition).map(row => row.card), [10, 20, 30, 40, 50, 60, 70]);
    const lullaby = decisions.enumerate(prompt(142, { opcodes: [1n, O.ISTYPE, extra, O.ISTYPE, O.NOT, O.AND] }), options);
    assert.deepEqual(responses(lullaby), [{ type: 18, card: 10 }]);assert.equal(lullaby.complete, true);
  });

  await test('Alias and token permission flags plus the native Marine Dolphin exception use SDK semantics', async () => {
    const sdk = await announcementSDK(), O = sdk.OcgOpCode;
    const records = [nativeCard(10), nativeCard(20, { alias: 10 }), nativeCard(30, { type: 0x4001 }), nativeCard(78734254, { alias: 10 })];
    const options = announcementOptions(records, sdk), selected = flags => responses(decisions.enumerate(prompt(142, { opcodes: [1n, O.ISTYPE, ...flags] }), options)).map(row => row.card);
    assert.deepEqual(selected([]), [10, 78734254]);
    assert.deepEqual(selected([O.ALLOW_ALIASES]), [10, 20, 78734254]);
    assert.deepEqual(selected([O.ALLOW_TOKENS]), [10, 30, 78734254]);
    assert.deepEqual(selected([O.ALLOW_ALIASES, O.ALLOW_TOKENS]), [10, 20, 30, 78734254]);
  });

  await test('Announcement filtering happens before the emitted-choice cap and scans rejected rows honestly', async () => {
    const sdk = await announcementSDK(), records = Array.from({ length: 300 }, (_, i) => nativeCard(i + 1, { type: 2 }));records.push(nativeCard(90000000));
    const input = prompt(142, { opcodes: [1n, sdk.OcgOpCode.ISTYPE] }), options = announcementOptions(records, sdk);
    const complete = decisions.enumerate(input, { ...options, maxChoices: 1, maxWork: 301 });
    assert.deepEqual(responses(complete), [{ type: 18, card: 90000000 }]);assert.equal(complete.complete, true);assert.equal(complete.work, 301);
    const limited = decisions.enumerate(input, { ...options, maxChoices: 1, maxWork: 300 });
    assert.deepEqual(limited.choices, []);assert.equal(limited.work, 300);assert.equal(limited.complete, false);assert(limited.stopReasons.includes('max-work'));
    const choices = decisions.enumerate(input, { ...announcementOptions([nativeCard(10), nativeCard(20)], sdk), maxChoices: 1 });
    assert.deepEqual(responses(choices), [{ type: 18, card: 10 }]);assert.equal(choices.complete, false);assert(choices.stopReasons.includes('max-choices'));
  });

  await test('Announcements require a declared complete pool and never invent an allow-all empty predicate', async () => {
    const sdk = await announcementSDK(), options = announcementOptions([nativeCard(10)], sdk), input = prompt(142, { opcodes: [7n, sdk.OcgOpCode.ISTYPE] });
    const incomplete = decisions.enumerate(input, { ...options, cardPoolComplete: false });
    assert.deepEqual(responses(incomplete), [{ type: 18, card: 10 }]);assert.equal(incomplete.complete, false);assert(incomplete.stopReasons.includes('card-pool-incomplete'));
    for (const opcodes of [[], [sdk.OcgOpCode.ALLOW_ALIASES], [0n]]) {
      const result = decisions.enumerate(prompt(142, { opcodes }), options);assert.deepEqual(result.choices, []);assert.equal(result.complete, true);
    }
    assert.equal(decisions.enumerate(input).unsupportedPrompt.reason, 'announce-card-needs-catalogue');
    assert.equal(decisions.enumerate(input, { cardPool: [nativeCard(10)], cardPoolComplete: true }).unsupportedPrompt.reason, 'announce-card-predicate-required');
    assert.equal(decisions.enumerate(input, { cardPool: [10], cardPoolComplete: true, sdk }).unsupportedPrompt.reason, 'announce-card-invalid-metadata');
  });

  await test('Full legacy card records deduplicate identical metadata but conflicting records fail closed', async () => {
    const sdk = await announcementSDK(), input = prompt(142, { opcodes: [1n, sdk.OcgOpCode.ISTYPE] });
    const legacy = { cardPool: [nativeCard(10, { setcodes: [2, 1] }), nativeCard(10, { setcodes: [1, 2, 1] })], cardPoolComplete: true, sdk };
    assert.deepEqual(responses(decisions.enumerate(input, legacy)), [{ type: 18, card: 10 }]);
    const conflicting = decisions.enumerate(input, { ...legacy, cardPool: [nativeCard(10), nativeCard(10, { alias: 20 })] });
    assert.equal(conflicting.unsupportedPrompt.reason, 'announce-card-conflicting-metadata');assert.deepEqual(conflicting.choices, []);assert.equal(conflicting.complete, false);
    const wrongKey = decisions.enumerate(input, decisions.prepareAnnouncementOptions({ 20: nativeCard(10) }, sdk));
    assert.equal(wrongKey.unsupportedPrompt.reason, 'announce-card-invalid-metadata');assert.deepEqual(wrongKey.choices, []);
  });

  await test('Malformed full metadata clears every previously generated announcement candidate', async () => {
    const sdk = await announcementSDK(), input = prompt(142, { opcodes: [1n, sdk.OcgOpCode.ISTYPE] });
    for (const extra of [{ race: -1n }, { race: 1n << 64n }, { race: Number.MAX_SAFE_INTEGER + 1 }, { type: 0 }, { alias: undefined }, { attribute: 0x100000000 }, { setcodes: [65536] }, { setcodes: [0,66] }]) {
      const result = decisions.enumerate(input, { cardPool: [nativeCard(10), nativeCard(20, extra)], cardPoolComplete: true, sdk });
      assert.equal(result.unsupportedPrompt.reason, 'announce-card-invalid-metadata');assert.deepEqual(result.choices, []);assert.equal(result.complete, false);
    }
  });

  await test('Unrecognised, malformed and parity-unproven opcode programs remain UNKNOWN', async () => {
    const sdk = await announcementSDK(), O = sdk.OcgOpCode, options = announcementOptions([nativeCard(10)], sdk);
    for (const opcodes of [[0x400001ff00000000n], [1n, 2n], [O.AND], [1], [1n, O.ADD], [O.GETSETCARD], [1n, 1n, O.ADD], [1n, O.NEG], [1n, 2n, O.LSHIFT], [O.GETRACE, O.ISCODE], [0x10000000an, O.ISCODE], [0x100000042n, O.ISSETCARD], Array(256).fill(O.ALLOW_ALIASES)]) {
      const result = decisions.enumerate(prompt(142, { opcodes }), options);
      assert(result.unsupportedPrompt, String(opcodes));assert.deepEqual(result.choices, []);assert.equal(result.complete, false);assert.equal(result.candidateComplete, false);
    }
    const exactCode = decisions.enumerate(prompt(142, { opcodes: [O.GETCODE, O.ISCODE] }), options);
    assert.deepEqual(responses(exactCode), [{ type: 18, card: 10 }]);
  });

  await test('SDK mismatch, predicate exceptions and nonboolean results cannot publish partial candidates', async () => {
    const sdk = await announcementSDK(), input = prompt(142, { opcodes: [1n, sdk.OcgOpCode.ISTYPE] }), records = [nativeCard(10), nativeCard(20)];
    const wrong = { ...sdk, OcgOpCode: { ...sdk.OcgOpCode, ISTYPE: 0n } };
    assert.equal(decisions.enumerate(input, announcementOptions(records, wrong)).unsupportedPrompt.reason, 'announce-card-sdk-opcode-mismatch');
    for (const replacement of [() => { throw Error('predicate failure'); }, () => 1]) {
      let calls = 0;const failing = { ...sdk, cardMatchesOpcode(card, opcodes) { calls++;return calls === 1 ? sdk.cardMatchesOpcode(card, opcodes) : replacement(); } };
      const result = decisions.enumerate(input, announcementOptions(records, failing));assert.equal(calls, 2);assert(result.unsupportedPrompt);assert.deepEqual(result.choices, []);assert.equal(result.complete, false);
    }
  });

  await test('Fixed announcement membership validates a high code without claiming full enumeration', async () => {
    const sdk = await announcementSDK(), input = prompt(142, { opcodes: [7n,sdk.OcgOpCode.ISTYPE] });
    const records = Array.from({ length:300 }, (_,i)=>nativeCard(i+1));records.push(nativeCard(90000000));
    const options = { ...announcementOptions(records,sdk),maxChoices:1,maxWork:1 };
    assert.equal(decisions.enumerate(input,options).complete,false);
    const member=decisions.matchAnnouncement(input,{type:18,card:90000000},options);
    assert.equal(member.pass,true);assert.equal(member.status,'ANNOUNCEMENT_CANDIDATE_MATCHED');
    assert.deepEqual(member.choice.response,{type:18,card:90000000});
    assert.equal(member.legalValidated,false);assert.equal(member.requiresNativeValidation,true);
    assert.equal(Object.hasOwn(member,'complete'),false);assert.equal(Object.hasOwn(member,'candidateComplete'),false);
    assert.deepEqual(member.choice.selectionRefs,[{source:'cardPool',code:90000000}]);
  });

  await test('Fixed membership rejects absent names, forbidden filters and malformed responses', async () => {
    const sdk=await announcementSDK(), input=prompt(142,{opcodes:[1n,sdk.OcgOpCode.ISTYPE]});
    const options=announcementOptions([nativeCard(10),nativeCard(20,{type:2})],sdk);
    for(const response of [{type:18,card:999},{type:18,card:20},{type:18,card:0},{type:18,card:'10'},{type:19,card:10},{type:18,card:10,extra:true}]){
      const result=decisions.matchAnnouncement(input,response,options);assert.equal(result.pass,false);assert.equal(result.choice,undefined);
    }
    assert.equal(decisions.matchAnnouncement(input,{type:18,card:10},{...options,maxWork:0}).pass,false);
    assert.equal(decisions.matchAnnouncement(prompt(143,{options:[1n]}),{type:18,card:10},options).pass,false);
  });

  await test('Fixed membership shares metadata and opcode parity guards with enumeration', async () => {
    const sdk=await announcementSDK(), input=prompt(142,{opcodes:[1n,sdk.OcgOpCode.ISTYPE]});
    for(const change of [{setcodes:[0,66]},{race:1n<<64n},{type:0},{alias:undefined}]){
      const result=decisions.matchAnnouncement(input,{type:18,card:10},announcementOptions([nativeCard(10,change)],sdk));
      assert.equal(result.pass,false);assert.equal(result.unsupportedPrompt.reason,'announce-card-invalid-metadata');
    }
    const options=announcementOptions([nativeCard(10)],sdk);
    const unknown=decisions.matchAnnouncement(prompt(142,{opcodes:[1n,1n,sdk.OcgOpCode.ADD]}),{type:18,card:10},options);
    assert.equal(unknown.pass,false);assert.equal(unknown.unsupportedPrompt.reason,'announce-card-opcode-parity-unproven');
    const conflicting={cardPool:[nativeCard(10),nativeCard(10,{alias:20})],sdk};
    assert.equal(decisions.matchAnnouncement(input,{type:18,card:10},conflicting).unsupportedPrompt.reason,'announce-card-conflicting-metadata');
    assert.equal(decisions.matchAnnouncement(input,{type:18,card:10},{...options,cardPoolComplete:false}).pass,true);
  });

  await test('Explicit announcement priorities retain all candidates and honest truncation', async () => {
    const sdk=await announcementSDK(), input=prompt(142,{opcodes:[1n,sdk.OcgOpCode.ISTYPE]});
    const options=announcementOptions([nativeCard(10),nativeCard(20,{type:2}),nativeCard(30),nativeCard(90000000)],sdk);
    const preferred={...options,announcementPreferredCodes:[20,90000000,90000000,999,30]};
    assert.deepEqual(responses(decisions.enumerate(input,preferred)).map(r=>r.card),[90000000,30,10]);
    const bounded=decisions.enumerate(input,{...preferred,maxChoices:1});
    assert.deepEqual(responses(bounded),[{type:18,card:90000000}]);assert.equal(bounded.complete,false);assert(bounded.stopReasons.includes('max-choices'));
    assert.equal(decisions.enumerate(input,{...preferred,maxWork:1}).work,1);
    assert.equal(decisions.enumerate(input,{...preferred,maxWork:1}).complete,false);
    for(const value of ['10',[0],[1.5],['10']])assert.equal(decisions.enumerate(input,{...options,announcementPreferredCodes:value}).unsupportedPrompt.reason,'announce-card-invalid-priority');
  });

  await test('Rock paper scissors enumerates three decisions without choosing a random result', () => {
    assert.deepEqual(responses(decisions.enumerate(prompt(132))), [{ type: 20, value: 1 }, { type: 20, value: 2 }, { type: 20, value: 3 }]);
  });

  await test('Choice, selection and work budgets report incomplete coverage; an exact cap remains complete', () => {
    const fields = { can_cancel: false, min: 1, max: 2, selects: [card(1, 0), card(2, 1), card(3, 2)] };
    const cut = decisions.enumerate(prompt(15, fields), { maxChoices: 4 });
    assert.deepEqual(indices(cut), [[0], [1], [2], [0, 1]]);
    assert.equal(cut.complete, false);
    assert.deepEqual(cut.stopReasons, ['max-choices']);
    assert.equal(decisions.enumerate(prompt(15, fields), { maxChoices: 6 }).complete, true);
    const singles = decisions.enumerate(prompt(15, fields), { maxSelections: 1 });
    assert.deepEqual(indices(singles), [[0], [1], [2]]);
    assert.equal(singles.complete, false);
    assert(singles.stopReasons.includes('max-selections'));
    const work = decisions.enumerate(prompt(15, fields), { maxWork: 2 });
    assert.deepEqual(indices(work), [[0], [1]]);
    assert.equal(work.complete, false);
    assert.deepEqual(work.stopReasons, ['max-work']);
    assert.equal(decisions.enumerate(prompt(132), { maxChoices: 0 }).complete, false);
  });

  await test('Card and chain sorting enumerate all six rank assignments plus the native keep-default response', () => {
    const input = freeze(prompt(25, { cards: [card(101, 0), card(102, 1), card(103, 2)] }));
    const before = structuredClone(input);
    const result = decisions.enumerate(input);
    assert.deepEqual(responses(result), [
      { type: 15, order: [0, 1, 2] }, { type: 15, order: [0, 2, 1] },
      { type: 15, order: [1, 0, 2] }, { type: 15, order: [1, 2, 0] },
      { type: 15, order: [2, 0, 1] }, { type: 15, order: [2, 1, 0] },
      { type: 15, order: null }
    ]);
    // Native consumer tc[rank[i]] = input[i]: rank [1,2,0] therefore
    // produces [103,101,102], not the index-list interpretation [102,103,101].
    const ranked = result.choices[3];
    assert.deepEqual(ranked.selectionRefs.map(ref => [ref.code, ref.destinationRank]), [[101, 1], [102, 2], [103, 0]]);
    assert.equal(ranked.orderMeaning, 'destination-rank-per-input-card');
    const destination = [];
    ranked.selectionRefs.forEach(ref => { destination[ref.destinationRank] = ref.code; });
    assert.deepEqual(destination, [103, 101, 102]);
    assert.equal(result.choices.at(-1).keepDefaultOrder, true);
    assert.equal(result.choices.at(-1).cancellation, true);
    assert.equal(result.complete, true);
    assert.equal(result.legalValidated, false);
    assert.deepEqual(responses(decisions.enumerate({ ...input, type: 21 })), responses(result));
    assert.deepEqual(input, before);
    assert.deepEqual(responses(decisions.enumerate(prompt(21, { cards: [card(1, 0)] }))),
      [{ type: 15, order: [0] }, { type: 15, order: null }]);
  });

  await test('Sorting bounds expose truncation and preserve a legal default when the selection cap excludes permutations', () => {
    const input = prompt(25, { cards: [card(1, 0), card(2, 1), card(3, 2)] });
    const choices = decisions.enumerate(input, { maxChoices: 3 });
    assert.deepEqual(responses(choices).map(response => response.order), [[0, 1, 2], [0, 2, 1], [1, 0, 2]]);
    assert.deepEqual(choices.stopReasons, ['max-choices']);
    assert.equal(choices.complete, false);
    assert.equal(decisions.enumerate(input, { maxChoices: 7 }).complete, true);
    assert.equal(decisions.enumerate(input, { maxChoices: 6 }).complete, false); // Default is a seventh protocol candidate.
    const work = decisions.enumerate(input, { maxWork: 2 });
    assert.equal(work.choices.length, 2);
    assert.deepEqual(work.stopReasons, ['max-work']);
    const selections = decisions.enumerate(input, { maxSelections: 2 });
    assert.deepEqual(responses(selections), [{ type: 15, order: null }]);
    assert.deepEqual(selections.stopReasons, ['max-selections']);
    assert.equal(selections.complete, false);
    // 128-card signed-byte limit is accepted without factorial allocation;
    // one unit of work produces the identity and explicitly stops exploration.
    const large = decisions.enumerate(prompt(25, { cards: Array.from({ length: 128 }, (_, i) => card(i + 1, i)) }), { maxWork: 1 });
    assert.equal(large.choices.length, 1);
    assert.equal(large.choices[0].response.order.at(-1), 127);
    assert.deepEqual(large.stopReasons, ['max-work']);
  });

  await test('Unsupported and malformed prompts fail closed without a fallback', () => {
    for (const input of [prompt(999), prompt(21, { cards: [] }), prompt(25, { cards: [card(1, 0), undefined] }),
      prompt(25, { cards: [card(1, 0, { controller: 2 })] }),
      prompt(25, { cards: [card(1, -1)] }),
      prompt(21, { cards: Array.from({ length: 129 }, (_, i) => card(i + 1, i)) }),
      prompt(15, { min: 2, max: 1, can_cancel: true, selects: [] }), { type: 'SELECT_CARD', player: 0 }]) {
      const result = decisions.enumerate(input);
      assert.deepEqual(result.choices, []);
      assert(result.unsupportedPrompt);
      assert.equal(result.complete, false);
      assert.equal(result.candidateComplete, false);
      assert(result.stopReasons.includes('unsupported-prompt'));
    }
    // Even after encountering one valid-looking input item, malformed later
    // input cannot leak a partial set claimed as a supported prompt.
    const corrupt = decisions.enumerate(prompt(16, { forced: false, selects: [card(1, 0), undefined] }));
    assert.deepEqual(corrupt.choices, []);
    assert(corrupt.unsupportedPrompt);
  });

  const report = { pass: tests.every(result => result.pass), total: tests.length, tests };
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });

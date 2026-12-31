'use strict';

const assert = require('node:assert/strict');
const runtime = require('../src/app/universal-core-runtime.js');

const binding = Object.fromEntries(['coreHash','sdkHash','scriptsCommit','scriptsManifestHash','cardDataHash','protocolVersion'].map(key => [key, key + '-fixture']));
const card = { code: 1, alias: 0, setcodes: [], type: 17, level: 4, attribute: 1, race: 1n, attack: 1000, defense: 1000, lscale: 0, rscale: 0, link_marker: 0 };
const spec = {
  seed: ['1','2','3','4'], flags: '0',
  team1: { startingLP: 8000, startingDrawCount: 0, drawCountPerTurn: 1 },
  team2: { startingLP: 8000, startingDrawCount: 0, drawCountPerTurn: 1 },
  players: [
    { initialHand: [1,1], remainingDeck: [1,1,1], extraDeck: [] },
    { initialHand: [], remainingDeck: [1,1,1], extraDeck: [] }
  ]
};

function fixture(mode) {
  const created = [], destroyed = [], queries = [], added = [];
  let factories = 0;
  function coreFactory(options) {
    factories++;
    assert.equal(options.sync, true);
    let config, stage = 0, response, lastMessages = [];
    const handle = {};
    return {
      getVersion() { return [1, 0]; },
      createDuel(value) {
        config = value; created.push(handle);
        assert.deepEqual(value.seed, [1n,2n,3n,4n]);
        assert.equal(value.flags, 0n);
        if (mode === 'creation-error') value.errorHandler(0, 'creation error');
        return handle;
      },
      destroyDuel(value) { assert.equal(value, handle); destroyed.push(value); },
      loadScript(value, name) { return name !== 'bad.lua'; },
      duelNewCard(value, entry) {
        added.push(entry);
        assert.equal(config.cardReader(entry.code).code, entry.code);
        assert.equal(config.scriptReader('c1.lua'), null);
        if (mode === 'missing-script') config.scriptReader('required.lua');
      },
      startDuel() {},
      duelProcess() {
        if (mode === 'loop') { lastMessages = []; return 2; }
        if (stage++ === 0) {
          lastMessages = [{ type: 40, player: 0 }, { type: 41, phase: 4 }, { type: 13, player: 0, description: 123456789012345678n }];
          if (mode === 'unknown') lastMessages.push({ type: 255 });
          return 1;
        }
        if (mode === 'error') config.errorHandler(0, 'effect script error');
        if (mode === 'retry') { lastMessages = [{ type: 1 }]; return 1; }
        assert.deepEqual(response, { type: 3, yes: false });
        lastMessages = [{ type: 5, player: 0, reason: 0 }];
        return 0;
      },
      duelGetMessage() { return lastMessages; },
      duelSetResponse(value, reply) { response = reply; },
      duelQueryField() { return { flags: 0n, players: [], chain: [] }; },
      duelQueryLocation(value, query) {
        assert([1, 2, 4, 8, 16, 32, 64].includes(query.location), 'Only native list-query storage locations may be requested');
        queries.push(query);
        if (String(mode).startsWith('materials') && query.location === 4 && query.controller === 0) return [null, { code: 99, overlayCards: mode === 'materials-empty' ? [] : [1,1] }];
        return query.location === 2 && query.controller === 0 ? [{ code: 1, race: 1n, owner: 0, position: { controller: 0, location: 2, sequence: 0, position: 8 } }, { code: 1, race: 1n, owner: 0, position: { controller: 0, location: 2, sequence: 1, position: 8 } }] : [];
      },
      ...(String(mode).startsWith('materials-') ? {
        duelQuery(value, query) {
          assert.equal(value, handle);assert.equal(query.location,4|128);assert.equal(query.controller,0);assert.equal(query.sequence,1);assert.equal(query.flags,0x3ffffff);
          queries.push({individual:true,...query});
          if (mode === 'materials-throw') throw new Error('native individual query failure');
          if (mode === 'materials-null' || mode === 'materials-partial' && query.overlaySequence === 1) return null;
          return {code:mode === 'materials-bad-code'?2:1,owner:mode === 'materials-bad-owner'?2:query.overlaySequence,attack:1000+query.overlaySequence,status:7};
        }
      } : {})
    };
  }
  return { coreFactory, created, destroyed, queries, added, get factories() { return factories; } };
}

function options(f, more) {
  return Object.assign({ coreFactory: f.coreFactory, cardDataMap: new Map([[1,card]]), scriptsMap: { 'constant.lua': '-- fixture constant', 'utility.lua': '-- fixture utility' }, binding, spec }, more);
}

async function rejectsCode(work, code) {
  await assert.rejects(work, error => { assert.equal(error.code, code); return true; });
}

(async () => {
  const f = fixture();
  const duel = await runtime.create(options(f));
  assert.equal((await duel.snapshot()).status, 'READY');
  assert.equal(f.added.length, 8);
  assert.deepEqual(f.added.filter(c => c.location === 1).map(c => c.sequence), [1,1,1,1,1,1]);
  const opening = await duel.start();
  assert.equal(opening.status, 'WAITING');
  assert.equal(opening.pendingPrompt.description, 123456789012345678n);
  assert.deepEqual(opening.turn, { number: 1, player: 0 });
  assert.equal(opening.phase, 4);
  assert.equal(opening.zones.length, 14);
  assert.equal(opening.queryCoverage.fieldAndPendulum, 'SZONE_SLOTS');
  assert.deepEqual(opening.materials, []);
  assert.equal(opening.queryCoverage.completeInternalState, false);
  assert.equal(opening.zones.find(z => z.controller === 0 && z.location === 2).cards.length, 2);
  assert.equal(JSON.stringify(opening.zones, (_,v) => typeof v === 'bigint' ? String(v) : v).includes('uid'), false);
  assert.deepEqual(await duel.advance(), opening);
  opening.field.flags = 99n;
  assert.equal((await duel.snapshot()).field.flags, 0n);
  const ended = await duel.respond({ type: 3, yes: false });
  assert.equal(ended.status, 'ENDED');
  const saved = JSON.parse(JSON.stringify(duel.getTranscript()));
  assert.deepEqual(saved.responses, [{ type: 3, yes: false }]);
  assert.deepEqual(saved.snapshots[1].pendingPrompt.description, { $bigint: '123456789012345678' });
  await duel.destroy(); await duel.destroy();
  assert.equal(f.destroyed.length, 1);
  const replayed = await runtime.replay(options(f), Object.assign({ pass: true }, saved));
  assert.equal(replayed.matches, true);
  assert.equal(f.factories, 2);
  assert.equal(f.destroyed.length, 2);
  const tampered = JSON.parse(JSON.stringify(saved));
  tampered.messages[0].player = 1;
  await rejectsCode(() => runtime.replay(options(f), tampered), 'REPLAY_MISMATCH');
  assert.equal(f.destroyed.length, 3);
  await rejectsCode(() => runtime.replay(options(f, { binding: Object.assign({},binding,{ coreHash:'changed' }) }), saved), 'BINDING_MISMATCH');
  assert.equal(f.factories, 3);
  await rejectsCode(() => runtime.create(options(f, { spec: Object.assign({},spec,{ seed:['0','0','0','0'] }) })), 'INVALID_SPEC');
  await rejectsCode(() => runtime.create(options(f, { cardDataMap: new Map() })), 'MISSING_CARD_DATA');
  await rejectsCode(() => runtime.create(options(f, { scriptsMap: {} })), 'MISSING_SCRIPT');
  assert.equal(f.factories, 3);

  for (const [mode, code] of [['creation-error','CORE_ERROR'],['missing-script','MISSING_SCRIPT'],['unknown','UNKNOWN_MESSAGE'],['loop','PROCESS_LIMIT'],['retry','MSG_RETRY'],['error','CORE_ERROR']]) {
    const negative = fixture(mode);
    let instance;
    await rejectsCode(async () => {
      instance = await runtime.create(options(negative, { maxSteps: 3 }));
      await instance.start();
      await instance.respond({ type: 3, yes: false });
    }, code);
    assert.equal(negative.destroyed.length, 1, mode + ' must release its created duel');
    if (instance) {
      assert.equal(instance.getTranscript().lastStatus, 'FAILED');
      await rejectsCode(() => instance.snapshot(), code);
      await instance.destroy();
      assert.equal(negative.destroyed.length, 1);
    }
  }
  const invalid = fixture();
  const badReply = await runtime.create(options(invalid));
  await badReply.start();
  await rejectsCode(() => badReply.respond({ type: 3, yes: false, pass: true }), 'INVALID_RESPONSE');
  assert.equal(invalid.destroyed.length, 1);
  const withMaterials = fixture('materials');
  const materialDuel = await runtime.create(options(withMaterials));
  const materialSnapshot = await materialDuel.snapshot();
  assert.deepEqual(materialSnapshot.materials, [
    { controller:0, hostSequence:1, overlaySequence:0, code:1, nativeDetailsAvailable:false },
    { controller:0, hostSequence:1, overlaySequence:1, code:1, nativeDetailsAvailable:false }
  ]);
  assert.equal(materialSnapshot.queryCoverage.overlay, 'ORDERED_HOST_CODES_ONLY');
  assert.equal('owner' in materialSnapshot.materials[0], false);
  await materialDuel.destroy();
  for (const mode of ['materials-full','materials-null','materials-partial','materials-empty']) {
    const core=fixture(mode),duel=await runtime.create(options(core)),snapshot=await duel.snapshot();
    assert.equal(snapshot.queryCoverage.completeInternalState,false);
    assert.equal(JSON.stringify(runtime.encode(snapshot.materials)).includes('uid'),false);
    if (mode === 'materials-full') {
      assert(snapshot.materials.every(material=>material.nativeDetailsAvailable===true));
      assert.deepEqual(snapshot.materials.map(material=>material.owner),[0,1]);
      assert.deepEqual(snapshot.materials.map(material=>material.card.code),[1,1]);
      assert.equal(snapshot.queryCoverage.overlay,'NATIVE_MATERIAL_DETAILS');
      assert.equal(snapshot.queryCoverage.materialDetailsAvailable,true);
      snapshot.materials[0].card.owner=1;
      assert.equal((await duel.snapshot()).materials[0].card.owner,0);
      assert.deepEqual(core.queries.filter(query=>query.individual).map(query=>query.overlaySequence),[0,1]);
    } else if (mode === 'materials-partial') {
      assert.equal(snapshot.materials[0].nativeDetailsAvailable,true);assert.equal(snapshot.materials[1].nativeDetailsAvailable,false);
      assert.equal('owner' in snapshot.materials[1],false);
      assert.equal(snapshot.queryCoverage.overlay,'PARTIAL_NATIVE_MATERIAL_DETAILS');
      assert.equal(snapshot.queryCoverage.materialDetailsAvailable,false);
    } else {
      assert(snapshot.materials.every(material=>material.nativeDetailsAvailable===false&&!('owner' in material)));
      assert.equal(snapshot.queryCoverage.overlay,'ORDERED_HOST_CODES_ONLY');
      assert.equal(snapshot.queryCoverage.materialDetailsAvailable,false);
    }
    await duel.destroy();assert.equal(core.destroyed.length,1);
  }
  for (const [mode,code] of [['materials-bad-code','QUERY_FAILURE'],['materials-bad-owner','QUERY_FAILURE'],['materials-throw','CORE_FAILURE']]) {
    const core=fixture(mode);await rejectsCode(()=>runtime.create(options(core)),code);assert.equal(core.destroyed.length,1);
  }
  assert.deepEqual(runtime.decode(runtime.encode({ race: 1n, text: 'plain', values:[2n] })), { race: 1n, text:'plain', values:[2n] });
  console.log('universal_core_runtime: deterministic replay, raw queries, failures and cleanup passed');
})().catch(error => { console.error(error); process.exitCode = 1; });

import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temp = await mkdtemp(join(tmpdir(), 'ygo-sdk-query-'));
try {
  const entry = join(temp, 'entry.js'), output = join(temp, 'query.mjs');
  await writeFile(entry, `export { readQuery, readQueryLocation } from ${JSON.stringify(join(root, 'src/vendor/ocgcore/sdk/src/queries.ts'))};\nexport { BufferReader } from ${JSON.stringify(join(root, 'src/vendor/ocgcore/sdk/src/internal/buffer.ts'))};\n`);
  execFileSync(process.env.YGO_ESBUILD || '/workspace/universal-build-tools/node_modules/.bin/esbuild', [entry, '--bundle', '--platform=node', '--format=esm', `--outfile=${output}`, '--log-level=error']);
  const { readQuery, readQueryLocation, BufferReader } = await import(pathToFileURL(output));
  const u8 = n => Buffer.from([n]);
  function u16(n) { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; }
  function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; }
  function u64(n) { const b = Buffer.alloc(8); b.writeBigUInt64LE(n); return b; }
  const cat = (...values) => Buffer.concat(values);
  const record = (flag, ...payload) => { const p = cat(...payload); return cat(u16(4+p.length), u32(flag), p); };
  const end = () => record(0x80000000);
  const reader = data => new BufferReader(new DataView(data.buffer, data.byteOffset, data.byteLength));
  const cardRef = (controller, location, sequence, position) => cat(u8(controller),u8(location),u32(sequence),u32(position));
  const direct = data => { const r = reader(data); const v = readQuery(r); assert.equal(r.avail, 0); return v; };

  // One native-layout record for every defined flag. TYPE appears before LEVEL:
  // omitting it used to desynchronise all following values in full queries.
  const bytes = cat(record(1,u32(89631139)), record(2,u32(8)), record(4,u32(0)),
    record(8,u32(0x11)), record(16,u32(8)), record(32,u32(0)),
    record(64,u32(16)), record(128,u64(1n << 40n)),
    record(256,u32(-2)), record(512,u32(-1)), record(1024,u32(3000)), record(2048,u32(2500)),
    record(4096,u32(0x80000001)), record(8192,cardRef(1,132,2,3)),
    record(16384,cardRef(0,0,0,0)),
    record(32768,u32(2),cardRef(0,4,1,1),cardRef(1,8,5,4)),
    record(65536,u32(2),u32(1),u32(1)),
    record(131072,u32(2),u16(0x1234),u16(7),u16(0x99),u16(0xffff)),
    record(262144,u8(1)),record(524288,u32(0x80000000)),record(1048576,u8(1)),
    record(2097152,u32(2)),record(4194304,u32(11)),
    record(8388608,u32(3),u32(0x141)),record(16777216,u8(0)),
    record(33554432,u32(123)),end());
  assert.deepEqual(direct(bytes), {
    code:89631139,position:8,alias:0,type:17,level:8,rank:0,attribute:16,race:1n<<40n,
    attack:-2,defense:-1,baseAttack:3000,baseDefense:2500,reason:0x80000001,
    reasonCard:{controller:1,location:4,sequence:2,position:1,overlay_sequence:3},equipCard:null,
    targetCards:[{controller:0,location:4,sequence:1,position:1},{controller:1,location:8,sequence:5,position:4}],
    overlayCards:[1,1],counters:{[0x1234]:7,[0x99]:0xffff},owner:1,status:0x80000000,
    isPublic:true,leftScale:2,rightScale:11,link:{rating:3,marker:0x141},isHidden:false,cover:123
  });
  assert.equal(direct(Buffer.alloc(0)),null);
  assert.equal(direct(u16(0)),null);
  const locations = cat(u16(0),bytes,u16(0),record(1,u32(2)),end());
  assert.deepEqual(readQueryLocation(reader(cat(u32(locations.length),locations))), [null,direct(bytes),null,{code:2}]);
  assert.deepEqual(readQueryLocation(reader(u32(0))), []);

  const rejects = (data, pattern) => assert.throws(() => readQuery(reader(data)),pattern);
  rejects(cat(u16(3),Buffer.alloc(3)),/INVALID_RECORD_SIZE/);
  rejects(cat(u16(8),u32(1),u16(0)),/eof/);
  rejects(cat(record(1,u32(1)),u16(0)),/EMPTY_AFTER_FIELDS/);
  rejects(cat(record(1,u32(1)),record(1,u32(2)),end()),/DUPLICATE_FLAG/);
  rejects(cat(record(0x40000000,u32(17)),end()),/UNKNOWN_FLAG/);
  rejects(cat(record(8,u16(17)),end()),/INVALID_PAYLOAD_SIZE/);
  rejects(record(1,u32(1)),/MISSING_END/);
  rejects(record(0x80000000,u32(0)),/INVALID_END_SIZE/);
  rejects(cat(record(65536,u32(2),u32(1)),end()),/INVALID_ARRAY_SIZE/);
  rejects(cat(record(32768,u32(1),cardRef(0,0,0,0)),end()),/EMPTY_TARGET/);
  rejects(cat(record(131072,u32(2),u16(1),u16(2),u16(1),u16(3)),end()),/DUPLICATE_COUNTER/);
  rejects(cat(record(1048576,u8(2)),end()),/INVALID_BOOLEAN/);
  rejects(cat(record(262144,u8(2)),end()),/INVALID_OWNER/);
  assert.throws(() => readQueryLocation(reader(cat(u32(locations.length-1),locations))),/LOCATION_SIZE_MISMATCH/);
  assert.throws(() => readQueryLocation(reader(cat(u32(locations.length+1),locations))),/LOCATION_SIZE_MISMATCH/);
  assert.throws(() => readQueryLocation(reader(cat(u32(1),u8(0)))),/eof/);

  // Real compiled core, not a fake query provider. It asks for the full flag mask
  // and checks null storage slots plus all seven native list-query locations.
  const sdk = await import(pathToFileURL(join(root,'src/vendor/ocgcore/sdk.node.mjs')));
  const wasm = await readFile(join(root,'src/vendor/ocgcore/core.sync.wasm'));
  const core = await sdk.default({sync:true,wasmBinary:wasm});
  const errors = [];
  const card = {code:89631139,alias:0,type:17,level:8,attribute:16,race:8192n,attack:3000,defense:2500,setcodes:[],lscale:0,rscale:0,link_marker:0};
  const duel = core.createDuel({seed:[1n,2n,3n,4n],flags:sdk.OcgDuelMode.MODE_MR5,
    team1:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:1},team2:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:1},
    cardReader(code){assert.equal(code,card.code);return card;},scriptReader(){return null;},errorHandler(type,message){if(type===0)errors.push(message);}});
  assert(duel);
  try {
    core.duelNewCard(duel,{team:0,duelist:0,code:card.code,controller:0,location:2,sequence:0,position:8});
    const hand = core.duelQueryLocation(duel,{controller:0,location:2,flags:0x3ffffff});
    assert.equal(hand.length,1); assert.equal(hand[0].code,card.code);assert.equal(hand[0].type,17);
    assert.equal(hand[0].baseAttack,3000);assert.equal(hand[0].baseDefense,2500);assert.equal(hand[0].owner,0);
    assert.deepEqual(hand[0].overlayCards,[]);assert.deepEqual(hand[0].counters,{});
    const monsterSlots = core.duelQueryLocation(duel,{controller:0,location:4,flags:0x3ffffff});
    assert.deepEqual(monsterSlots,Array(7).fill(null));
    for (const controller of [0,1]) for (const location of [1,2,4,8,16,32,64])
      assert(Array.isArray(core.duelQueryLocation(duel,{controller,location,flags:0x3ffffff})));
    assert.equal(core.duelQuery(duel,{controller:0,location:4,sequence:0,flags:0x3ffffff}),null);
    assert.deepEqual(errors,[]);
  } finally { core.destroyDuel(duel); }
  console.log('universal_sdk_queries: full native query mask, type/counters/signed values, strict malformed buffers and real core passed');
} finally { await rm(temp,{recursive:true,force:true}); }

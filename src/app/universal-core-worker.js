/* Worker entry for the local native-core integration. No network or effect-text
 * interpreter is used. The host supplies a single, integrity-bound asset set. */
(() => {
 'use strict';
 const cancelled = new Set();
 let assets = null, queue = Promise.resolve();
 const dependencies={runtime:YGOUniversalCoreRuntime,decisions:YGOUniversalCoreDecisions};
 const fail = (code, detail) => { throw Object.assign(new Error(detail || code), {code}); };
 const same = (a,b) => YGOUniversalCoreRuntime.stableStringify(a) === YGOUniversalCoreRuntime.stableStringify(b);
 const decode64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
 async function sha(bytes) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)), x=>x.toString(16).padStart(2,'0')).join(''); }
 async function checked(bytes, expected, name) {
  if (!expected || bytes.byteLength !== expected.bytes || await sha(bytes) !== expected.sha256) fail('NATIVE_ASSET_INTEGRITY',name);
  return bytes;
 }
 async function unpack(base64, filename, manifest) {
  const files=manifest.files || manifest.artifacts;
  const compressed = await checked(decode64(base64), files[filename+'.gz'],filename+'.gz');
  const raw = new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  await checked(raw,files[filename],filename);
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 }
 async function initialize(input) {
  if (assets) return {binding:assets.binding, cardCount:Object.keys(assets.cards).length};
  const wasm = await checked(decode64(input.wasmBase64),input.wasm,'core.sync.wasm');
  if (input.binding.coreHash !== input.wasm.sha256 || input.binding.cardDataHash !== input.manifest.cardDataHash || input.binding.scriptsCommit !== input.manifest.scriptsCommit || input.binding.scriptsManifestHash !== input.manifest.scriptsManifestHash) fail('NATIVE_BINDING_MISMATCH');
  let cards,scripts;
  if(input.release){
   const packet={release:input.release,files:Object.fromEntries(YGOUniversalRulesValidation.names.map(name=>[name,decode64(input.rulesFiles[name])]))};
   const validated=await YGOUniversalRulesValidation.unpack(packet,{currentBinding:input.requiredBinding});
   cards=validated.cardDataPack;scripts=validated.scriptsPack;
  }else [cards,scripts] = await Promise.all([unpack(input.cardDataGzipBase64,'card-data.json',input.manifest),unpack(input.scriptsGzipBase64,'scripts.json',input.manifest)]);
  for (const [alias,path] of Object.entries(scripts.aliases)) {
   if (typeof scripts.scriptsMap[path] !== 'string' || (Object.hasOwn(scripts.scriptsMap,alias) && scripts.scriptsMap[alias] !== scripts.scriptsMap[path])) fail('NATIVE_SCRIPT_ALIAS_COLLISION',alias);
   scripts.scriptsMap[alias] = scripts.scriptsMap[path];
  }
  assets = {binding:input.binding, wasmBinary:wasm.buffer, cards:cards.cardDataMap, scripts:scripts.scriptsMap, primaryCards:cards.recordsBySource['cards.cdb'],updated:!!input.release};
  return {binding:assets.binding,cardCount:Object.keys(assets.cards).length,scriptCount:Object.keys(assets.scripts).length,networkUsed:false};
 }
 function physical(deck,zone) {
  if (!deck || !Array.isArray(deck[zone])) fail('NATIVE_DECK_REQUIRED',zone);
  return deck[zone].flatMap(row => {
   const id = Number(row.id ?? row.cardId),qty = row.qty ?? 1;
   if (!Number.isInteger(id) || id<1 || id>0xffffffff || !Number.isInteger(qty) || qty<1 || qty>60) fail('NATIVE_INVALID_DECK_COPY');
   if (!Object.hasOwn(assets.cards,String(id))) fail('NATIVE_CARD_DATA_MISSING',String(id));
   const source=assets.primaryCards[String(id)],type=assets.cards[String(id)].type;
   if (!source || !(source.sourceTags.ot & 2)) fail('NATIVE_NOT_IN_PINNED_TCG_TECHNICAL_SOURCE',String(id));
   if (type & 0x4000 || (zone==='main' && type & (0x40|0x2000|0x800000|0x4000000)) || (zone==='extra' && !(type & (0x40|0x2000|0x800000|0x4000000)))) fail('NATIVE_CARD_IN_WRONG_DECK_ZONE',String(id));
   return Array(qty).fill(id);
  });
 }
 function removeCopies(available,selected) {
  if (!Array.isArray(selected)) fail('NATIVE_EXPLICIT_ORDER_REQUIRED');
  for (const id of selected) {
   const at=available.indexOf(id);
   if (at<0) fail('NATIVE_PHYSICAL_COPY_MISMATCH',String(id));
   available.splice(at,1);
  }
 }
 function nativeSpec(spec) {
  if (String(spec?.context?.format).toLowerCase() !== 'tcg') fail('NATIVE_FORMAT_NOT_IMPLEMENTED');
  if (spec.setup || spec.context.goingSecond || spec.context.duelMode) fail('NATIVE_INITIAL_SCENARIO_NOT_IMPLEMENTED');
  if (spec.context.opponentPolicy !== 'PASS' || spec.opponentDeck) fail('NATIVE_ONLY_EMPTY_PASS_OPPONENT_SUPPORTED');
  const main = physical(spec.deck,'main'),extra = physical(spec.deck,'extra');
  const side=physical(spec.deck,'side');
  if (main.length<40 || main.length>60 || extra.length>15 || side.length>15) fail('NATIVE_DECK_SIZE');
  const counts=new Map();for(const id of [...main,...extra,...side]){const family=assets.cards[String(id)].alias || id;counts.set(family,(counts.get(family)||0)+1);if(counts.get(family)>3)fail('NATIVE_COPY_LIMIT',String(family));}
  if (!Array.isArray(spec.openingIds) || spec.openingIds.length !== 5) fail('NATIVE_FIVE_PHYSICAL_OPENING_CARDS_REQUIRED');
  removeCopies(main,spec.openingIds);removeCopies(main,spec.remainingDeckIds);
  if (main.length) fail('NATIVE_EXPLICIT_ORDER_INCOMPLETE');
  // A reproducible four-word seed. This is sampling, not a cryptographic RNG.
  let n=2166136261; for (const c of String(spec.context.seed || 'native-first-turn')) { n^=c.charCodeAt(0);n=Math.imul(n,16777619); }
  const seed=Array.from({length:4},()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return String(n);});
  const mode=YGOOCGCoreSDK.OcgDuelMode;
  const flags=mode.MODE_MR5 | mode.TCG_SEGOC_NONPUBLIC | mode.TCG_SEGOC_FIRSTTRIGGER;
  return {seed,flags:String(flags),team1:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:1},team2:{startingLP:8000,startingDrawCount:0,drawCountPerTurn:0},players:[{initialHand:spec.openingIds,remainingDeck:spec.remainingDeckIds,extraDeck:extra},{initialHand:[],remainingDeck:[],extraDeck:[]}]};
 }
 function optionsFor(spec) { return {sdk:YGOOCGCoreSDK,wasmBinary:assets.wasmBinary,cardDataMap:assets.cards,scriptsMap:assets.scripts,binding:assets.binding,spec:nativeSpec(spec)}; }
 async function execute(message) {
  const {id,kind,payload} = message;
  if (kind === 'init') return initialize(payload);
  if (!assets) fail('NATIVE_WORKER_NOT_INITIALIZED');
  if (cancelled.has(id)) fail('CANCELLED');
  if(kind==='probe')return YGOUniversalCoreProbe.run({sdk:YGOOCGCoreSDK,wasmBinary:assets.wasmBinary,cardDataMap:assets.cards,scriptsMap:assets.scripts,binding:assets.binding},dependencies);
  if (kind === 'search') {
   const result = await YGOUniversalCoreSearch.search({runtimeOptions:optionsFor(payload.spec),context:payload.spec.context,perspective:0,goal:payload.options.goal || 'resources',opponentPolicy:'pass-optional',limits:payload.options.limits,shouldCancel:()=>cancelled.has(id),onProgress:progress=>self.postMessage({id,kind:'progress',progress})},dependencies);
   for (const line of result.lines || []) { line.sourceSpec = payload.spec; line.backend='ocgcore';line.engineBinding=assets.binding; }
   return {...result,backend:'ocgcore',engineBinding:assets.binding,scope:{...result.scope,format:'tcg',firstTurnOnly:true,opponent:'EMPTY_HAND_FIELD_AND_DECK_PASS_OPTIONAL',opponentDrawPerTurn:0,opponentDrawSuppression:'No opponent turn is part of the claimed first-turn scope',openingOrder:'EXPLICIT_REPRODUCIBLE_SAMPLE_OR_IMPORT',officialPoolVerified:false,competitiveScore:'PROVISIONAL',automaticallyUpdatedRules:!!assets.updated}};
  }
  if (kind === 'replay') {
   const line=payload.line;
   if (!line?.sourceSpec || !same(line.engineBinding,assets.binding) || (payload.options.deck && !same(line.sourceSpec.deck,payload.options.deck)) || (payload.options.context && !same(line.context,payload.options.context)) || !same(line.context,line.sourceSpec.context)) fail('NATIVE_REPLAY_INPUT_MISMATCH');
   const proof=await YGOUniversalCoreSearch.replay(line,{runtimeOptions:optionsFor(line.sourceSpec),context:line.context},dependencies);
   if (cancelled.has(id)) fail('CANCELLED');
   return {pass:proof.matches===true,status:'FRESH_NATIVE_REPLAY',backend:'ocgcore',engineBinding:assets.binding,transcript:proof.transcript,snapshot:YGOUniversalCoreRuntime.encode(proof.snapshot)};
  }
  fail('NATIVE_WORKER_UNKNOWN_OPERATION');
 }
 self.onmessage = event => {
  const message=event.data;
  if (message?.kind==='cancel') { cancelled.add(message.id);return; }
  if (!message || !Number.isSafeInteger(message.id)) return;
  queue=queue.then(async()=>{
   try { self.postMessage({id:message.id,kind:'result',result:await execute(message)}); }
   catch (error) { self.postMessage({id:message.id,kind:'error',error:{code:error.code || 'NATIVE_WORKER_FAILURE',message:String(error.message || error),context:error.context || null}}); }
   finally { cancelled.delete(message.id); }
  });
 };
})();

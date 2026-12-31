/* Private prototype adapter. The injected OCG core and scripts retain their own licences. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.YGOUniversalCoreRuntime = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SCHEMA = 'ygo-universal-core-transcript/v1';
  var BINDING_KEYS = ['coreHash', 'sdkHash', 'scriptsCommit', 'scriptsManifestHash', 'cardDataHash', 'protocolVersion'];
  // The native location-list API accepts these seven storage locations.
  // Field/Pendulum use SZONE slots. The pinned native API has a broken
  // per-material lookup; retain the host's ordered material codes without
  // inventing the material's owner, status or summon history.
  var ZONES = [['DECK', 1], ['HAND', 2], ['MZONE', 4], ['SZONE', 8], ['GRAVE', 16], ['REMOVED', 32], ['EXTRA', 64]];
  var PROMPTS = { 10: [0], 11: [1], 12: [2], 13: [3], 14: [4], 15: [5, 6], 16: [8], 18: [10], 19: [11], 20: [12], 21: [15], 22: [13], 23: [14], 24: [9], 25: [15], 26: [7], 132: [20], 140: [16], 141: [17], 142: [18], 143: [19] };
  var KNOWN_MESSAGES = new Set([1,2,3,4,5,6,7,8,10,11,12,13,14,15,16,18,19,20,21,22,23,24,25,26,30,31,32,33,34,35,36,37,38,39,40,41,42,50,53,54,55,56,60,61,62,63,64,65,70,71,72,73,74,75,76,80,81,83,90,91,92,93,94,96,97,100,101,102,110,111,112,113,114,120,121,122,123,130,131,132,133,140,141,142,143,160,161,162,163,164,165,170,180,190]);
  var U64_MAX = (1n << 64n) - 1n;

  function RuntimeError(code, message, context) {
    this.name = 'UniversalCoreRuntimeError';
    this.code = code;
    this.message = message;
    this.context = context || {};
    if (Error.captureStackTrace) Error.captureStackTrace(this, RuntimeError);
  }
  RuntimeError.prototype = Object.create(Error.prototype);
  RuntimeError.prototype.constructor = RuntimeError;
  function fail(code, message, context) { throw new RuntimeError(code, message, context); }
  function own(value, key) { return Object.prototype.hasOwnProperty.call(value, key); }
  function object(value, name) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail('INVALID_INPUT', name + ' must be an object');
    return value;
  }
  function integer(value, name, min, max) {
    if (!Number.isSafeInteger(value) || value < min || value > max) fail('INVALID_INPUT', name + ' is outside its integer range', { value: value });
    return value;
  }
  function uint64(value, name) {
    if (typeof value !== 'bigint' && !(typeof value === 'string' && /^(?:0|[1-9][0-9]*|0x[0-9a-f]+)$/i.test(value))) fail('INVALID_INPUT', name + ' must be an exact bigint or integer string');
    var result = BigInt(value);
    if (result < 0n || result > U64_MAX) fail('INVALID_INPUT', name + ' must fit uint64');
    return result;
  }
  // JSON-safe typed representation; raw snapshots continue to expose native BigInt values.
  function encode(value) {
    if (typeof value === 'bigint') return { $bigint: value.toString() };
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) fail('UNSERIALIZABLE', 'Non-finite number in engine data');
      return value;
    }
    if (Array.isArray(value)) return value.map(encode);
    if (value && typeof value === 'object') {
      if (ArrayBuffer.isView(value)) return { $bytes: Array.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)) };
      if (value instanceof ArrayBuffer) return { $bytes: Array.from(new Uint8Array(value)) };
      var out = {};
      Object.keys(value).sort().forEach(function (key) {
        if (value[key] !== undefined) Object.defineProperty(out, key, { value: encode(value[key]), enumerable: true, configurable: true, writable: true });
      });
      return out;
    }
    fail('UNSERIALIZABLE', 'Unsupported engine data type', { type: typeof value });
  }
  function decode(value) {
    if (Array.isArray(value)) return value.map(decode);
    if (value && typeof value === 'object') {
      var keys = Object.keys(value);
      if (keys.length === 1 && keys[0] === '$bigint') {
        if (typeof value.$bigint !== 'string' || !/^-?(0|[1-9][0-9]*)$/.test(value.$bigint)) fail('INVALID_TRANSCRIPT', 'Malformed BigInt tag');
        return BigInt(value.$bigint);
      }
      if (keys.length === 1 && keys[0] === '$bytes') {
        if (!Array.isArray(value.$bytes)) fail('INVALID_TRANSCRIPT', 'Malformed bytes tag');
        return new Uint8Array(value.$bytes.map(function (n) { return integer(n, 'byte', 0, 255); }));
      }
      var out = {};
      keys.forEach(function (key) { Object.defineProperty(out, key, { value: decode(value[key]), enumerable: true, configurable: true, writable: true }); });
      return out;
    }
    return value;
  }
  function clone(value) { return decode(encode(value)); }
  function stableStringify(value) { return JSON.stringify(encode(value)); }
  function bindingOf(value) {
    object(value, 'binding');
    var out = {};
    BINDING_KEYS.forEach(function (key) {
      if (typeof value[key] !== 'string' || !value[key].trim()) fail('INVALID_BINDING', 'Missing engine binding: ' + key);
      out[key] = value[key];
    });
    return out;
  }
  function mapOf(value, name) {
    if (value instanceof Map) return new Map(value);
    object(value, name);
    return new Map(Object.keys(value).map(function (key) { return [key, value[key]]; }));
  }
  function lookup(map, key) { return map.has(key) ? map.get(key) : map.get(String(key)); }
  function cardCode(value, name) { return integer(value, name || 'card code', 1, 0xffffffff); }
  function normalizeCard(value, code) {
    object(value, 'card data ' + code);
    if (value.code !== code) fail('CARD_DATA_MISMATCH', 'Card data does not match requested passcode', { requested: code, actual: value.code });
    var out = { code: code };
    ['alias', 'type', 'level', 'attribute', 'lscale', 'rscale', 'link_marker'].forEach(function (key) { out[key] = integer(value[key], 'card.' + key, 0, 0xffffffff); });
    ['attack', 'defense'].forEach(function (key) { out[key] = integer(value[key], 'card.' + key, -0x80000000, 0x7fffffff); });
    out.race = uint64(value.race, 'card.race');
    if (!Array.isArray(value.setcodes)) fail('INVALID_CARD_DATA', 'card.setcodes must be an array', { code: code });
    out.setcodes = value.setcodes.map(function (n) { return integer(n, 'card.setcode', 0, 0xffff); });
    if (!out.type) fail('INVALID_CARD_DATA', 'Card type is required', { code: code });
    return out;
  }
  function normalizeSpec(value) {
    object(value, 'spec');
    if (!Array.isArray(value.seed) || value.seed.length !== 4) fail('INVALID_SPEC', 'spec.seed must contain four exact uint64 values');
    var seed = value.seed.map(function (n) { return uint64(n, 'spec.seed'); });
    if (seed.every(function (n) { return n === 0n; })) fail('INVALID_SPEC', 'The all-zero RNG seed is forbidden');
    if (!Array.isArray(value.players) || value.players.length !== 2) fail('INVALID_SPEC', 'Declare both players, including the opponent');
    var out = clone(value);
    out.seed = seed.map(String);
    out.flags = uint64(value.flags, 'spec.flags').toString();
    ['team1', 'team2'].forEach(function (key) {
      var team = object(value[key], key);
      if (team.startingDrawCount !== 0) fail('INVALID_SPEC', 'Explicit initial hands require startingDrawCount: 0', { team: key });
      out[key] = { startingLP: integer(team.startingLP, key + '.startingLP', 1, 0xffffffff), startingDrawCount: 0, drawCountPerTurn: integer(team.drawCountPerTurn, key + '.drawCountPerTurn', 0, 0xffffffff) };
    });
    out.players = value.players.map(function (player, team) {
      object(player, 'player ' + team);
      var normalized = {};
      ['initialHand', 'remainingDeck', 'extraDeck'].forEach(function (key) {
        if (!Array.isArray(player[key])) fail('INVALID_SPEC', 'Declare player ' + team + ' ' + key + ' explicitly');
        normalized[key] = player[key].map(function (code) { return cardCode(code, 'player ' + team + ' ' + key); });
      });
      return normalized;
    });
    if (value.setupPlacements !== undefined && !Array.isArray(value.setupPlacements)) fail('INVALID_SPEC', 'setupPlacements must be an array');
    out.setupPlacements = (value.setupPlacements || []).map(function (placement) {
      object(placement, 'setup placement');
      var team = integer(placement.team, 'placement.team', 0, 1);
      var location = integer(placement.location, 'placement.location', 1, 512);
      if (![4, 8, 16, 32, 256, 512].includes(location)) fail('INVALID_SPEC', 'Unsupported setup location', { location: location });
      var position = integer(placement.position, 'placement.position', 1, 8);
      if (![1, 2, 4, 8].includes(position)) fail('INVALID_SPEC', 'A setup position must be a single concrete position');
      return { team: team, duelist: 0, code: cardCode(placement.code), controller: integer(placement.controller === undefined ? team : placement.controller, 'placement.controller', 0, 1), location: location, sequence: integer(placement.sequence, 'placement.sequence', 0, 0xffffffff), position: position };
    });
    return out;
  }

  function validateResponse(value, prompt) {
    object(value, 'response');
    var type = integer(value.type, 'response.type', 0, 20);
    if (!PROMPTS[prompt.type] || !PROMPTS[prompt.type].includes(type)) fail('RESPONSE_TYPE_MISMATCH', 'The response does not answer the pending prompt', { prompt: prompt.type, response: type });
    var expected = { 0:['action','index'], 1:['action','index'], 2:['yes'], 3:['yes'], 4:['index'], 5:['indicies'], 6:['codes'], 7:['index'], 8:['index'], 9:['places'], 10:['places'], 11:['position'], 12:['indicies'], 13:['counters'], 14:['indicies'], 15:['order'], 16:['races'], 17:['attributes'], 18:['card'], 19:['value'], 20:['value'] }[type];
    expected.forEach(function (key) { if (!own(value, key)) fail('INVALID_RESPONSE', 'Missing response field: ' + key); });
    Object.keys(value).forEach(function (key) { if (key !== 'type' && !expected.includes(key)) fail('INVALID_RESPONSE', 'Unexpected response field: ' + key); });
    var response = clone(value);
    function index(n) { return integer(n, 'response index', 0, 0x7fffffff); }
    function list(key, nullable) {
      if (nullable && response[key] === null) return;
      if (!Array.isArray(response[key])) fail('INVALID_RESPONSE', key + ' must be an explicit array');
      response[key].forEach(index);
    }
    if (type === 0 || type === 1) {
      integer(response.action, 'response.action', 0, type === 0 ? 3 : 8);
      if (response.index !== null) index(response.index);
      var groups = type === 0 ? ['chains','attacks'] : ['summons','special_summons','pos_changes','monster_sets','spell_sets','activates'];
      if (response.action < groups.length) {
        if (response.index === null || !Array.isArray(prompt[groups[response.action]]) || response.index >= prompt[groups[response.action]].length) fail('INVALID_RESPONSE', 'Action index is not offered by the core');
      } else {
        var flags = type === 0 ? ['to_m2','to_ep'] : ['to_bp','to_ep','shuffle'];
        if (response.index !== null || prompt[flags[response.action - groups.length]] !== true) fail('INVALID_RESPONSE', 'Phase action is not offered by the core');
      }
    } else if (type === 2 || type === 3) {
      if (typeof response.yes !== 'boolean') fail('INVALID_RESPONSE', 'response.yes must be boolean');
    } else if ([4,7,8].includes(type)) {
      if (response.index !== null || type === 4) index(response.index);
      if (type === 4 && (!Array.isArray(prompt.options) || response.index >= prompt.options.length)) fail('INVALID_RESPONSE', 'Option index is not offered');
      if (type === 8 && (response.index === null ? prompt.forced === true : !Array.isArray(prompt.selects) || response.index >= prompt.selects.length)) fail('INVALID_RESPONSE', 'Chain choice is not offered');
      if (type === 7 && (response.index === null ? !(prompt.can_cancel || prompt.can_finish) : response.index >= prompt.select_cards.length + prompt.unselect_cards.length)) fail('INVALID_RESPONSE', 'Selection is not offered');
    } else if ([5,12,14].includes(type)) {
      list('indicies', type !== 14);
      if (response.indicies === null) {
        if (prompt.can_cancel !== true) fail('INVALID_RESPONSE', 'Cancellation is not offered');
      } else {
        if (new Set(response.indicies).size !== response.indicies.length) fail('INVALID_RESPONSE', 'Duplicate selected indices');
        // Sum and tribute values are validated by the core; their numeric values are not cardinalities.
        if (type === 5 && (response.indicies.length < prompt.min || response.indicies.length > prompt.max)) fail('INVALID_RESPONSE', 'Selection count is not offered');
        var count = prompt.selects.length;
        if (response.indicies.some(function (n) { return n >= count; })) fail('INVALID_RESPONSE', 'Selected index is not offered');
      }
    } else if (type === 6) {
      list('codes', true);
      if (response.codes === null ? prompt.can_cancel !== true : response.codes.some(function (code) { return !prompt.selects.some(function (card) { return card.code === code; }); })) fail('INVALID_RESPONSE', 'Selected card code is not offered');
    } else if (type === 9 || type === 10) {
      if (!Array.isArray(response.places)) fail('INVALID_RESPONSE', 'response.places must be an array');
      if (response.places.length !== prompt.count) fail('INVALID_RESPONSE', 'Field selection count is not offered');
      var places = new Set();
      response.places.forEach(function (place) {
        object(place, 'place'); integer(place.player, 'place.player', 0, 1); integer(place.sequence, 'place.sequence', 0, 7);
        if (![4,8].includes(place.location)) fail('INVALID_RESPONSE', 'Field choice must identify MZONE or SZONE');
        var key = place.player + '/' + place.location + '/' + place.sequence;
        if (places.has(key)) fail('INVALID_RESPONSE', 'Duplicate field choice');
        places.add(key);
        var bit = place.sequence + (place.location === 8 ? 8 : 0) + (place.player === prompt.player ? 0 : 16);
        if (((prompt.field_mask >>> bit) & 1) !== 0) fail('INVALID_RESPONSE', 'Field choice is masked by the core');
      });
    } else if (type === 11) {
      if (![1,2,4,8].includes(response.position) || !(prompt.positions & response.position)) fail('INVALID_RESPONSE', 'Position is not offered');
    } else if (type === 13) {
      list('counters', false);
      if (response.counters.length !== prompt.cards.length || response.counters.reduce(function (n, v) { return n + v; }, 0) !== prompt.count || response.counters.some(function (n, i) { return n > prompt.cards[i].count; })) fail('INVALID_RESPONSE', 'Counter allocation is not offered');
    } else if (type === 15) {
      list('order', true);
      if (response.order !== null && (response.order.length !== prompt.cards.length || new Set(response.order).size !== response.order.length || response.order.some(function (n) { return n >= prompt.cards.length; }))) fail('INVALID_RESPONSE', 'Sort order is not a permutation');
    } else if (type === 16 || type === 17) {
      var key = type === 16 ? 'races' : 'attributes';
      if (!Array.isArray(response[key])) fail('INVALID_RESPONSE', key + ' must be an array');
      response[key] = response[key].map(function (n) { return type === 16 ? uint64(n, 'race') : integer(n, 'attribute', 1, 0xffffffff); });
      if (new Set(response[key]).size !== response[key].length || response[key].length !== prompt.count) fail('INVALID_RESPONSE', 'Announcement count is not offered');
      var mask = BigInt(prompt.available);
      response[key].forEach(function (n) { var bit = BigInt(n); if (!bit || (bit & (bit - 1n)) !== 0n || !(mask & bit)) fail('INVALID_RESPONSE', 'Announcement is not offered'); });
    } else if (type === 18) cardCode(response.card, 'announced card');
    else if (type === 19) {
      index(response.value);
      // The SDK serializes the selected option index for ANNOUNCE_NUMBER.
      if (response.value >= prompt.options.length) fail('INVALID_RESPONSE', 'Number option is not offered');
    } else if (type === 20) integer(response.value, 'RPS value', 1, 3);
    return response;
  }

  function Runtime(options) {
    this._options = options;
    this.binding = bindingOf(options.binding);
    this.spec = normalizeSpec(options.spec);
    this._cards = mapOf(options.cardDataMap, 'cardDataMap');
    this._scripts = mapOf(options.scriptsMap, 'scriptsMap');
    this._normalizedCards = new Map();
    this._core = null; this._handle = null; this._busy = false; this._destroyed = false; this._started = false;
    this._fault = null; this._error = null; this._pending = null; this._last = null; this._step = 0;
    this._turn = null; this._phase = null; this._turnCount = 0;
    this._maxSteps = options.maxSteps === undefined ? 10000 : integer(options.maxSteps, 'maxSteps', 1, 1000000);
    this._maxResponses = options.maxResponses === undefined ? 10000 : integer(options.maxResponses, 'maxResponses', 1, 1000000);
    this._maxMessages = options.maxMessages === undefined ? 100000 : integer(options.maxMessages, 'maxMessages', 1, 1000000);
    this._transcript = { schema: SCHEMA, binding: clone(this.binding), spec: clone(this.spec), responses: [], messages: [], snapshots: [], lastStatus: 'READY', coreVersion: null, scriptRequests: [], cardRequests: [], logs: [] };
  }
  Runtime.prototype._rememberFault = function (code, message, context) { if (!this._fault) this._fault = new RuntimeError(code, message, context); };
  Runtime.prototype._check = function () { if (this._fault) throw this._fault; };
  Runtime.prototype._call = async function (name) {
    this._check();
    var args = Array.prototype.slice.call(arguments, 1);
    var result = await this._core[name].apply(this._core, args);
    this._check();
    return result;
  };
  Runtime.prototype._card = function (code) {
    if (!this._normalizedCards.has(code)) {
      var value = lookup(this._cards, code);
      if (!value) fail('MISSING_CARD_DATA', 'Missing injected card data', { code: code });
      this._normalizedCards.set(code, normalizeCard(value, code));
    }
    return clone(this._normalizedCards.get(code));
  };
  Runtime.prototype._script = function (name) {
    var value = lookup(this._scripts, name);
    if (typeof value === 'string' && value.length) return value;
    // duel::duel creates temp_card = new_card(0), which skips cardReader and probes c0.lua.
    // This internal sentinel is not a playable card and has no script in CardScripts.
    if (name === 'c0.lua') return null;
    // Only a plain Normal Monster has no effect or summoning procedure to substitute.
    var match = /^c([1-9][0-9]*)\.lua$/.exec(name);
    if (match) {
      var card = this._card(Number(match[1]));
      if (card.type === 17 && card.alias === 0) return null;
    }
    fail('MISSING_SCRIPT', 'Missing injected Lua dependency: ' + name, { script: name });
  };
  Runtime.prototype._dispose = async function () {
    var handle = this._handle;
    this._handle = null; this._destroyed = true;
    if (handle !== null && this._core) await this._core.destroyDuel(handle);
  };
  Runtime.prototype._run = async function (stage, work) {
    if (this._error) throw this._error;
    if (this._destroyed) fail('DESTROYED', 'The duel has been destroyed');
    if (this._busy) fail('CONCURRENT_OPERATION', 'Wait for the current engine operation');
    this._busy = true;
    try { return await work(); }
    catch (cause) {
      var error = cause instanceof RuntimeError ? cause : new RuntimeError('CORE_FAILURE', String(cause && cause.message || cause));
      error.context = Object.assign({}, error.context, { stage: stage, step: this._step, lastStatus: this._transcript.lastStatus, pendingPrompt: clone(this._pending) });
      this._transcript.lastStatus = 'FAILED';
      this._transcript.error = { code: error.code, message: error.message, context: clone(error.context) };
      this._error = error;
      try { await this._dispose(); } catch (cleanup) { error.context.cleanupError = String(cleanup && cleanup.message || cleanup); }
      error.transcript = this.getTranscript();
      throw error;
    } finally { this._busy = false; }
  };
  Runtime.prototype._initialize = async function () {
    var self = this, options = this._options;
    ['constant.lua', 'utility.lua'].forEach(function (name) {
      if (typeof lookup(self._scripts, name) !== 'string' || !lookup(self._scripts, name).length) fail('MISSING_SCRIPT', 'Missing injected common script: ' + name, { script: name });
    });
    this.spec.players.forEach(function (player) { ['initialHand','remainingDeck','extraDeck'].forEach(function (zone) { player[zone].forEach(function (code) { self._card(code); }); }); });
    this.spec.setupPlacements.forEach(function (placement) { self._card(placement.code); });
    if (options.readyCore) this._core = await options.readyCore;
    else {
      var sdk = options.sdk || {};
      var factory = options.coreFactory || sdk.coreFactory || sdk.default;
      if (typeof factory !== 'function') fail('CORE_UNAVAILABLE', 'Inject an SDK core factory or readyCore');
      if (!options.coreFactory && !sdk.coreFactory && !options.wasmBinary) fail('WASM_REQUIRED', 'Inject wasmBinary; implicit engine network loading is disabled');
      var initializer = { sync: true };
      if (options.wasmBinary) initializer.wasmBinary = options.wasmBinary;
      initializer.print = function (text) { self._transcript.logs.push({ type: 'stdout', text: String(text) }); };
      initializer.printErr = function (text) { self._transcript.logs.push({ type: 'stderr', text: String(text) }); self._rememberFault('CORE_STDERR', String(text)); };
      this._core = await factory(initializer);
    }
    ['createDuel','destroyDuel','duelNewCard','startDuel','duelProcess','duelGetMessage','duelSetResponse','loadScript','duelQueryField','duelQueryLocation','getVersion'].forEach(function (name) { if (!self._core || typeof self._core[name] !== 'function') fail('CORE_UNAVAILABLE', 'Missing SDK method: ' + name); });
    this._transcript.coreVersion = clone(await this._call('getVersion'));
    // Retain the returned handle before checking callback faults so every created duel is freed.
    this._handle = await this._core.createDuel({
      flags: BigInt(this.spec.flags), seed: this.spec.seed.map(BigInt), team1: clone(this.spec.team1), team2: clone(this.spec.team2),
      cardReader: function (code) {
        self._transcript.cardRequests.push(code);
        try { return self._card(code); } catch (error) { self._rememberFault(error.code || 'CARD_READER_FAILURE', error.message, error.context); return null; }
      },
      scriptReader: function (name) {
        try {
          var script = self._script(name), request = { name: name };
          if (script === null) request[name === 'c0.lua' ? 'absentCoreSentinel' : 'absentPlainNormal'] = true;
          self._transcript.scriptRequests.push(request);
          return script;
        }
        catch (error) { self._transcript.scriptRequests.push({ name: name, missing: true }); self._rememberFault(error.code || 'SCRIPT_READER_FAILURE', error.message, error.context); return null; }
      },
      errorHandler: function (type, text) {
        self._transcript.logs.push({ type: type, text: String(text) });
        if (type === 0 || type === 'ERROR') self._rememberFault('CORE_ERROR', String(text), { logType: type });
      }
    });
    this._check();
    if (this._handle === null || this._handle === undefined) fail('CREATE_DUEL_FAILED', 'The core did not create a duel');
    for (var name of ['constant.lua', 'utility.lua']) {
      if (await this._call('loadScript', this._handle, name, lookup(this._scripts, name)) !== true) fail('SCRIPT_LOAD_FAILED', 'Could not load ' + name, { script: name });
    }
    for (var team = 0; team < 2; team++) {
      var player = this.spec.players[team];
      // sequence 1 appends to the bottom, preserving the declared top-to-bottom deck order.
      for (var zone of [['remainingDeck',1,1,8], ['extraDeck',64,0,8], ['initialHand',2,0,8]]) {
        for (var code of player[zone[0]]) await this._call('duelNewCard', this._handle, { team: team, duelist: 0, code: code, controller: team, location: zone[1], sequence: zone[2], position: zone[3] });
      }
    }
    for (var placement of this.spec.setupPlacements) await this._call('duelNewCard', this._handle, clone(placement));
    await this._capture('READY', []);
    return this;
  };
  Runtime.prototype._capture = async function (status, messages) {
    var field = await this._call('duelQueryField', this._handle), zones = [], materials = [];
    for (var controller = 0; controller < 2; controller++) {
      for (var zone of ZONES) {
        var query = { flags: 0x3ffffff, controller: controller, location: zone[1] };
        var cards = await this._call('duelQueryLocation', this._handle, query);
        if (!Array.isArray(cards)) fail('QUERY_FAILURE', 'The core returned an invalid location query', { query: query });
        zones.push({ controller: controller, name: zone[0], location: zone[1], cards: clone(cards) });
        if (zone[1] === 4) {
          for (var sequence = 0; sequence < cards.length; sequence++) {
            var host = cards[sequence];
            if (!host || !Array.isArray(host.overlayCards)) continue;
            for (var overlaySequence = 0; overlaySequence < host.overlayCards.length; overlaySequence++) {
              var expectedCode = host.overlayCards[overlaySequence];
              var entry = { controller: controller, hostSequence: sequence, overlaySequence: overlaySequence, code: expectedCode, nativeDetailsAvailable: false };
              // Older compatible adapters may expose only ordered host codes.
              // Never infer the material's owner from its current controller.
              if (typeof this._core.duelQuery === 'function') {
                var detail = await this._call('duelQuery', this._handle, { flags: 0x3ffffff, controller: controller, location: 4 | 128, sequence: sequence, overlaySequence: overlaySequence });
                if (detail !== null && detail !== undefined) {
                  if (!detail || typeof detail !== 'object' || Array.isArray(detail) || detail.code !== expectedCode || (detail.owner !== 0 && detail.owner !== 1)) fail('QUERY_FAILURE', 'Native material details disagree with the ordered host or omit its owner', { controller: controller, hostSequence: sequence, overlaySequence: overlaySequence, expectedCode: expectedCode });
                  entry.nativeDetailsAvailable = true;
                  entry.owner = detail.owner;
                  entry.card = clone(detail);
                }
              }
              materials.push(entry);
            }
          }
        }
      }
    }
    var detailedCount = materials.filter(function (material) { return material.nativeDetailsAvailable; }).length;
    var completeMaterials = materials.length > 0 && detailedCount === materials.length;
    var snapshot = { status: status, step: this._step, field: clone(field), zones: zones, materials: materials, queryCoverage: { storageLocations: 7, fieldAndPendulum: 'SZONE_SLOTS', overlay: completeMaterials ? 'NATIVE_MATERIAL_DETAILS' : detailedCount ? 'PARTIAL_NATIVE_MATERIAL_DETAILS' : 'ORDERED_HOST_CODES_ONLY', materialDetailsAvailable: completeMaterials, completeInternalState: false }, messages: clone(messages), pendingPrompt: clone(this._pending), turn: clone(this._turn), phase: this._phase };
    this._last = snapshot;
    this._transcript.lastStatus = status;
    this._transcript.snapshots.push(clone(snapshot));
    return clone(snapshot);
  };
  Runtime.prototype._advance = async function () {
    var messages = [], prompts = [];
    for (var count = 0; count < this._maxSteps; count++) {
      if (this._step >= this._maxSteps) fail('PROCESS_LIMIT', 'The deterministic process limit was reached', { maxSteps: this._maxSteps });
      var status = await this._call('duelProcess', this._handle);
      this._step++;
      var batch = await this._call('duelGetMessage', this._handle);
      if (!Array.isArray(batch)) fail('MESSAGE_FAILURE', 'The SDK did not return a message array');
      for (var message of batch) {
        if (!message || !KNOWN_MESSAGES.has(message.type)) fail('UNKNOWN_MESSAGE', 'Unsupported core protocol message', { message: clone(message) });
        this._transcript.messages.push(clone(message)); messages.push(clone(message));
        if (this._transcript.messages.length > this._maxMessages) fail('MESSAGE_LIMIT', 'The message limit was reached');
        if (message.type === 1) fail('MSG_RETRY', 'The core rejected the response', { response: clone(this._transcript.responses[this._transcript.responses.length - 1] || null) });
        if (message.type === 8) fail('UNSUPPORTED_PROMPT', 'The core requested an undeclared deck');
        if (PROMPTS[message.type]) prompts.push(clone(message));
        if (message.type === 40) { this._turnCount++; this._turn = { player: message.player, number: this._turnCount }; }
        if (message.type === 41) this._phase = message.phase;
      }
      if (status === 2) {
        if (prompts.length) fail('PROTOCOL_MISMATCH', 'A core prompt did not enter WAITING');
        continue;
      }
      if (status !== 0 && status !== 1) fail('UNKNOWN_PROCESS_STATUS', 'Unrecognized core process status', { status: status });
      if (status === 1 && prompts.length !== 1) fail('UNSUPPORTED_PROMPT', 'WAITING must contain exactly one recognized prompt', { prompts: prompts, messages: messages });
      if (status === 0 && prompts.length) fail('PROTOCOL_MISMATCH', 'The ended duel contains an unanswered prompt');
      this._pending = status === 1 ? prompts[0] : null;
      return this._capture(status === 1 ? 'WAITING' : 'ENDED', messages);
    }
    fail('PROCESS_LIMIT', 'The deterministic process limit was reached');
  };
  Runtime.prototype.start = function () {
    var self = this;
    return this._run('start', async function () {
      if (self._started) fail('ALREADY_STARTED', 'The duel has already started');
      self._started = true;
      await self._call('startDuel', self._handle);
      return self._advance();
    });
  };
  Runtime.prototype.advance = function () {
    var self = this;
    return this._run('advance', async function () {
      if (!self._started) fail('NOT_STARTED', 'Start the duel before processing');
      if (self._pending || self._transcript.lastStatus === 'ENDED') return clone(self._last);
      return self._advance();
    });
  };
  Runtime.prototype.respond = function (response) {
    var self = this;
    return this._run('respond', async function () {
      if (!self._started || !self._pending || self._transcript.lastStatus !== 'WAITING') fail('NOT_WAITING', 'The core has no pending response');
      if (self._transcript.responses.length >= self._maxResponses) fail('RESPONSE_LIMIT', 'The response limit was reached');
      var validated = validateResponse(response, self._pending);
      self._transcript.responses.push(clone(validated));
      await self._call('duelSetResponse', self._handle, validated);
      self._pending = null;
      return self._advance();
    });
  };
  Runtime.prototype.snapshot = function () {
    if (this._error) return Promise.reject(this._error);
    if (this._destroyed) return Promise.reject(new RuntimeError('DESTROYED', 'The duel has been destroyed'));
    if (this._busy) return Promise.reject(new RuntimeError('CONCURRENT_OPERATION', 'Wait for the current engine operation'));
    return Promise.resolve(clone(this._last));
  };
  Runtime.prototype.getTranscript = function () { return encode(this._transcript); };
  Runtime.prototype.destroy = async function () {
    if (this._busy) fail('CONCURRENT_OPERATION', 'Wait for the current engine operation before destroying it');
    await this._dispose();
  };

  async function create(options) {
    object(options, 'runtime options');
    var runtime = new Runtime(options);
    return runtime._run('initialize', function () { return runtime._initialize(); });
  }
  async function replay(options, saved) {
    object(options, 'replay options');
    if (saved === undefined) saved = options.transcript;
    object(saved, 'transcript');
    if (saved.schema !== SCHEMA) fail('INVALID_TRANSCRIPT', 'Unrecognized transcript schema');
    if (stableStringify(bindingOf(options.binding)) !== stableStringify(bindingOf(saved.binding))) fail('BINDING_MISMATCH', 'Replay engine resources differ from the recorded binding');
    if (!Array.isArray(saved.responses) || !Array.isArray(saved.snapshots) || !Array.isArray(saved.messages)) fail('INVALID_TRANSCRIPT', 'Incomplete transcript');
    if (options.spec && stableStringify(normalizeSpec(options.spec)) !== stableStringify(normalizeSpec(saved.spec))) fail('SPEC_MISMATCH', 'Replay initial spec differs from the recorded spec');
    var fresh = Object.assign({}, options, { spec: decode(saved.spec) });
    delete fresh.readyCore; delete fresh.transcript;
    var runtime;
    try {
      runtime = await create(fresh);
      if (saved.lastStatus !== 'READY') await runtime.start();
      for (var response of saved.responses) await runtime.respond(decode(response));
      var actual = runtime.getTranscript();
      // Stored pass/success booleans are never consulted. Compare recomputed engine evidence.
      var fields = ['schema','binding','spec','coreVersion','responses','messages','snapshots','lastStatus','scriptRequests','cardRequests','logs'];
      for (var key of fields) {
        if (stableStringify(actual[key]) !== stableStringify(saved[key])) fail('REPLAY_MISMATCH', 'Recomputed transcript differs at ' + key, { field: key, actual: actual[key], recorded: saved[key] });
      }
      return { matches: true, transcript: actual, snapshot: await runtime.snapshot() };
    } finally { if (runtime) await runtime.destroy(); }
  }
  return Object.freeze({ create: create, replay: replay, RuntimeError: RuntimeError, encode: encode, decode: decode, stableStringify: stableStringify, schema: SCHEMA });
});

/* Native ocgcore prompt enumeration. Original implementation; protocol names and
 * numeric constants are pinned to ocgcore-wasm 0.1.7 (MIT, n1xx1), whose
 * dist/index.d.ts and response serializer define the SDK contract.
 *
 * `complete` / `candidateComplete` describe coverage of protocol candidates,
 * never a certificate that the native core accepted each response. In particular
 * weighted TRIBUTE, SUM and ANNOUNCE_CARD candidates require native validation.
 * A consumer must discard
 * RETRY responses and may only certify a line after native replay.
 * No effect text, card-specific rules, RNG, or universal default response lives
 * here. An unknown or malformed prompt fails closed.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.YGOUniversalCoreDecisions = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var M = Object.freeze({ SELECT_BATTLECMD: 10, SELECT_IDLECMD: 11,
    SELECT_EFFECTYN: 12, SELECT_YESNO: 13, SELECT_OPTION: 14, SELECT_CARD: 15,
    SELECT_CHAIN: 16, SELECT_PLACE: 18, SELECT_POSITION: 19, SELECT_TRIBUTE: 20,
    SORT_CHAIN: 21, SELECT_COUNTER: 22, SELECT_SUM: 23, SELECT_DISFIELD: 24,
    SORT_CARD: 25, SELECT_UNSELECT_CARD: 26, ROCK_PAPER_SCISSORS: 132,
    ANNOUNCE_RACE: 140, ANNOUNCE_ATTRIB: 141, ANNOUNCE_CARD: 142, ANNOUNCE_NUMBER: 143 });
  var R = Object.freeze({ SELECT_BATTLECMD: 0, SELECT_IDLECMD: 1,
    SELECT_EFFECTYN: 2, SELECT_YESNO: 3, SELECT_OPTION: 4, SELECT_CARD: 5,
    SELECT_CARD_CODES: 6, SELECT_UNSELECT_CARD: 7, SELECT_CHAIN: 8,
    SELECT_DISFIELD: 9, SELECT_PLACE: 10, SELECT_POSITION: 11, SELECT_TRIBUTE: 12,
    SELECT_COUNTER: 13, SELECT_SUM: 14, SORT_CARD: 15, ANNOUNCE_RACE: 16,
    ANNOUNCE_ATTRIB: 17, ANNOUNCE_CARD: 18, ANNOUNCE_NUMBER: 19, ROCK_PAPER_SCISSORS: 20 });
  var I = Object.freeze({ SELECT_SUMMON: 0, SELECT_SPECIAL_SUMMON: 1,
    SELECT_POS_CHANGE: 2, SELECT_MONSTER_SET: 3, SELECT_SPELL_SET: 4,
    SELECT_ACTIVATE: 5, TO_BP: 6, TO_EP: 7, SHUFFLE: 8 });
  var B = Object.freeze({ SELECT_CHAIN: 0, SELECT_BATTLE: 1, TO_M2: 2, TO_EP: 3 });
  var P = Object.freeze({ FACEUP_ATTACK: 1, FACEDOWN_ATTACK: 2,
    FACEUP_DEFENSE: 4, FACEDOWN_DEFENSE: 8 });
  var L = Object.freeze({ MZONE: 4, SZONE: 8 });
  var constants = Object.freeze({ OcgMessageType: M, OcgResponseType: R,
    SelectIdleCMDAction: I, SelectBattleCMDAction: B, OcgPosition: P, OcgLocation: L });

  function integer(value) { return Number.isSafeInteger(value) && value >= 0; }
  function requireThat(test, detail) { if (!test) throw new Error(detail); }
  function array(prompt, key) {
    requireThat(Array.isArray(prompt[key]), key + ' must be an array');
    return prompt[key];
  }
  function natural(prompt, key) {
    requireThat(integer(prompt[key]), key + ' must be a nonnegative safe integer');
    return prompt[key];
  }
  function boolean(prompt, key) {
    requireThat(typeof prompt[key] === 'boolean', key + ' must be a boolean');
    return prompt[key];
  }
  function ref(source, index, card) { return Object.assign({ source: source, index: index }, card); }
  function cardLabel(card) {
    return 'card ' + String(card.code) + ' [P' + String(card.controller) +
      ', location ' + String(card.location) + ', sequence ' + String(card.sequence) + ']';
  }
  function refs(cards, source, indices) { return indices.map(function (i) { return ref(source, i, cards[i]); }); }
  function listLabel(prefix, selected) {
    return prefix + (selected.length ? selected.map(cardLabel).join('; ') : 'none');
  }
  function limitOption(options, name, fallback) {
    var value = options[name];
    if (value === undefined) return fallback;
    requireThat(value === Infinity || integer(value), name + ' must be a nonnegative integer or Infinity');
    return value;
  }

  // This context is deliberately lazy: ordinary native prompts do not need a
  // catalogue or an opcode evaluator, including small protocol-only models.
  function prepareAnnouncementOptions(cardDataMap, sdk) {
    return { announcementContext: { cardDataMap: cardDataMap, sdk: sdk }, cardPoolComplete: true };
  }
  var ANNOUNCE_OPS = Object.freeze({
    ADD: 0x4000000000000000n, SUB: 0x4000000100000000n,
    MUL: 0x4000000200000000n, DIV: 0x4000000300000000n,
    AND: 0x4000000400000000n, OR: 0x4000000500000000n,
    NEG: 0x4000000600000000n, NOT: 0x4000000700000000n,
    BAND: 0x4000000800000000n, BOR: 0x4000000900000000n,
    BNOT: 0x4000001000000000n, BXOR: 0x4000001100000000n,
    LSHIFT: 0x4000001200000000n, RSHIFT: 0x4000001300000000n,
    ALLOW_ALIASES: 0x4000001400000000n, ALLOW_TOKENS: 0x4000001500000000n,
    ISCODE: 0x4000010000000000n, ISSETCARD: 0x4000010100000000n,
    ISTYPE: 0x4000010200000000n, ISRACE: 0x4000010300000000n,
    ISATTRIBUTE: 0x4000010400000000n, GETCODE: 0x4000010500000000n,
    GETSETCARD: 0x4000010600000000n, GETTYPE: 0x4000010700000000n,
    GETRACE: 0x4000010800000000n, GETATTRIBUTE: 0x4000010900000000n
  });
  var ANNOUNCE_NAMES = new Map(Object.keys(ANNOUNCE_OPS).map(function (key) { return [ANNOUNCE_OPS[key], key]; }));
  function announcementFailure(code, detail) { throw Object.assign(new Error(detail || code), { announcementCode: code }); }
  function announcementUint32(value, field, positive) {
    if (!Number.isSafeInteger(value) || value < (positive ? 1 : 0) || value > 0xffffffff)
      announcementFailure('announce-card-invalid-metadata', field + ' must be an exact uint32');
    return value;
  }
  function announcementCard(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) announcementFailure('announce-card-invalid-metadata', 'Full native card metadata is required');
    var card = {};
    ['code','alias','type','attribute'].forEach(function (key) { card[key] = announcementUint32(value[key], 'card.' + key, key === 'code' || key === 'type'); });
    var race = value.race;
    if (typeof race === 'string' && /^(?:0|[1-9][0-9]*|0x[0-9a-f]+)$/i.test(race)) race = BigInt(race);
    else if (typeof race === 'number' && Number.isSafeInteger(race) && race >= 0) race = BigInt(race);
    if (typeof race !== 'bigint' || race < 0n || race > 0xffffffffffffffffn) announcementFailure('announce-card-invalid-metadata', 'card.race must be an exact uint64');
    card.race = race;
    if (!Array.isArray(value.setcodes)) announcementFailure('announce-card-invalid-metadata', 'card.setcodes must be an array');
    card.setcodes = Array.from(new Set(value.setcodes.map(function (value) {
      if (!Number.isSafeInteger(value) || value < 1 || value > 0xffff) announcementFailure('announce-card-invalid-metadata', 'card.setcodes must contain nonzero uint16 values');
      return value;
    }))).sort(function (a,b) { return a-b; });
    Object.freeze(card.setcodes);return Object.freeze(card);
  }
  function announcementProgram(opcodes, sdk) {
    if (!sdk || typeof sdk.cardMatchesOpcode !== 'function' || !sdk.OcgOpCode) announcementFailure('announce-card-predicate-required', 'Use the pinned, patched SDK with its opcode constants');
    if (opcodes.length > 255) announcementFailure('announce-card-invalid-opcode-program', 'Native announcement programs contain at most 255 words');
    var stack = [], onlyFlags = true;
    for (var opcode of opcodes) {
      if (typeof opcode !== 'bigint' || opcode < 0n || opcode > 0xffffffffffffffffn) announcementFailure('announce-card-invalid-opcode-program', 'Opcode words must be exact native uint64 values');
      var name = ANNOUNCE_NAMES.get(opcode);
      if (!name) {
        // Fail closed on an unrecognised word in the operator namespace. Large
        // literals in this range are conservatively outside this adapter.
        if (opcode >= 0x4000000000000000n && opcode < 0x8000000000000000n) announcementFailure('announce-card-unknown-opcode', String(opcode));
        stack.push(opcode <= 0xffffffffn ? 'uint32' : 'uint64');onlyFlags = false;continue;
      }
      if (sdk.OcgOpCode[name] !== opcode) announcementFailure('announce-card-sdk-opcode-mismatch', name);
      if (name === 'ALLOW_ALIASES' || name === 'ALLOW_TOKENS') continue;
      onlyFlags = false;
      if (name === 'GETCODE' || name === 'GETTYPE' || name === 'GETATTRIBUTE') { stack.push('uint32');continue; }
      if (name === 'GETRACE') { stack.push('uint64');continue; }
      if (name === 'AND' || name === 'OR') {
        if (stack.length < 2) announcementFailure('announce-card-invalid-opcode-program', 'Stack underflow at ' + name);
        stack.pop();stack.pop();stack.push('uint32');continue;
      }
      if (['NOT','ISCODE','ISSETCARD','ISTYPE','ISRACE','ISATTRIBUTE'].includes(name)) {
        if (!stack.length) announcementFailure('announce-card-invalid-opcode-program', 'Stack underflow at ' + name);
        var operand = stack.pop();
        // The native ISCODE casts to uint32, whereas the SDK compares bigint;
        // ISSETCARD converts to int32, whereas the SDK first converts to Number.
        // Restrict those operands to a proven exact uint32 until wider parity
        // is demonstrated. No unsafe predicate may silently prune a card.
        if ((name === 'ISCODE' || name === 'ISSETCARD') && operand !== 'uint32') announcementFailure('announce-card-opcode-parity-unproven', name + ' requires a provably uint32 operand');
        stack.push(name === 'ISRACE' ? 'uint64' : 'uint32');continue;
      }
      // Arithmetic and bitwise transforms can expose signed-64 overflow,
      // shifts or division differences. GETSETCARD is inactive in the pinned
      // native evaluator. Keep these programs UNKNOWN, not falsely complete.
      announcementFailure('announce-card-opcode-parity-unproven', name);
    }
    if (!onlyFlags && stack.length !== 1) announcementFailure('announce-card-invalid-opcode-program', 'The opcode program must finish with one stack value');
    return { empty: onlyFlags };
  }
  function announcementRows(options) {
    var context = options.announcementContext, rows, sdk;
    if (context !== undefined) {
      if (!context || typeof context !== 'object' || Array.isArray(context)) announcementFailure('announce-card-needs-catalogue', 'Invalid announcement context');
      var map = context.cardDataMap;sdk = context.sdk;
      if (map instanceof Map) rows = Array.from(map, function (entry) { return { key: entry[0], card: entry[1] }; });
      else if (map && typeof map === 'object' && !Array.isArray(map)) rows = Object.keys(map).map(function (key) { return { key: key, card: map[key] }; });
      else announcementFailure('announce-card-needs-catalogue', 'A complete native card-data map is required');
    } else {
      if (!Array.isArray(options.cardPool)) announcementFailure('announce-card-needs-catalogue', 'Full native card records are required');
      rows = options.cardPool.map(function (card) { return { key: null, card: card }; });sdk = options.sdk;
    }
    // Identifier sorting does not evaluate the predicates. Each inspected row
    // below is charged to maxWork, including rows rejected by the filter.
    var priorities = new Map(), preferred = options.announcementPreferredCodes;
    if (preferred !== undefined) {
      if (!Array.isArray(preferred) || preferred.length > 100000) announcementFailure('announce-card-invalid-priority', 'Priorities must be an explicit bounded array of native codes');
      preferred.forEach(function (code) {
        if (!Number.isSafeInteger(code) || code < 1 || code > 0xffffffff) announcementFailure('announce-card-invalid-priority', 'Priority codes must be exact positive uint32 values');
        if (!priorities.has(code)) priorities.set(code, priorities.size);
      });
    }
    rows.sort(function (a,b) {
      var x=Number(a.card&&a.card.code),y=Number(b.card&&b.card.code);
      var xp=priorities.has(x)?priorities.get(x):Infinity,yp=priorities.has(y)?priorities.get(y):Infinity;
      return xp===yp?x-y:xp-yp;
    });
    return { rows: rows, sdk: sdk };
  }

  function announcementMetadataKey(card) {
    return JSON.stringify([card.code,card.alias,card.type,card.attribute,String(card.race),card.setcodes]);
  }
  function announcementChoice(prompt, code) {
    return { response:{type:R.ANNOUNCE_CARD,card:code},label:'Announce card '+code,
      player:prompt.player,selectionRefs:[{source:'cardPool',code:code}],legalValidated:false,candidateOnly:true };
  }
  /** Check one fixed declaration. This does not enumerate, rank, or certify
   * completeness of the name universe. The caller still needs native acceptance
   * and a fresh replay. Choice caps do not invalidate a fixed recorded response. */
  function matchAnnouncement(prompt, response, options) {
    options=options||{};
    var base={pass:false,legalValidated:false,requiresNativeValidation:true};
    try {
      if (!prompt || prompt.type!==M.ANNOUNCE_CARD || ![0,1].includes(prompt.player) || !Array.isArray(prompt.opcodes)) announcementFailure('announce-card-invalid-prompt','An actual native card-declaration prompt is required');
      if (!response || typeof response!=='object' || Array.isArray(response) || Object.keys(response).sort().join(',')!=='card,type' || response.type!==R.ANNOUNCE_CARD || !Number.isSafeInteger(response.card) || response.card<1 || response.card>0xffffffff) announcementFailure('announce-card-invalid-response','A fixed exact card response is required');
      if (limitOption(options,'maxWork',100000)<1) return Object.assign(base,{status:'ANNOUNCEMENT_MEMBERSHIP_BUDGET_EXHAUSTED'});
      var code=response.card,context=options.announcementContext,records=[],sdk;
      if(context!==undefined) {
        if(!context||typeof context!=='object'||Array.isArray(context)) announcementFailure('announce-card-needs-catalogue','Invalid announcement context');
        var map=context.cardDataMap;sdk=context.sdk;
        if(map instanceof Map) {
          if(map.has(code))records.push({key:code,card:map.get(code)});
          if(map.has(String(code)))records.push({key:String(code),card:map.get(String(code))});
        } else if(map&&typeof map==='object'&&!Array.isArray(map)) {
          if(Object.prototype.hasOwnProperty.call(map,String(code)))records.push({key:String(code),card:map[String(code)]});
        } else announcementFailure('announce-card-needs-catalogue','A native card-data map is required');
      } else {
        if(!Array.isArray(options.cardPool))announcementFailure('announce-card-needs-catalogue','Full native card records are required');
        records=options.cardPool.filter(function(card){return Number(card&&card.code)===code;}).map(function(card){return{key:null,card:card};});sdk=options.sdk;
      }
      var program=announcementProgram(prompt.opcodes,sdk);
      if(!records.length)return Object.assign(base,{status:'ANNOUNCEMENT_NOT_IN_CATALOGUE'});
      var declared,signature;
      records.forEach(function(row){
        var card=announcementCard(row.card),key=announcementMetadataKey(card);
        if(card.code!==code||row.key!==null&&Number(row.key)!==card.code)announcementFailure('announce-card-invalid-metadata','Card-map key must match its exact native code');
        if(signature!==undefined&&signature!==key)announcementFailure('announce-card-conflicting-metadata',String(code));
        declared=card;signature=key;
      });
      var matches=program.empty?false:sdk.cardMatchesOpcode(declared,prompt.opcodes);
      if(typeof matches!=='boolean')announcementFailure('announce-card-predicate-result-invalid','The SDK predicate must return boolean');
      if(!matches)return Object.assign(base,{status:'ANNOUNCEMENT_CANDIDATE_REJECTED'});
      return Object.assign(base,{pass:true,status:'ANNOUNCEMENT_CANDIDATE_MATCHED',choice:announcementChoice(prompt,code)});
    } catch(error) {
      return Object.assign(base,{status:'ANNOUNCEMENT_MEMBERSHIP_UNSUPPORTED',unsupportedPrompt:{type:prompt&&prompt.type,reason:error.announcementCode||'announce-card-predicate-failed',detail:String(error.message||error)}});
    }
  }

  /**
   * Enumerate deterministic SDK response objects. maxChoices caps emitted
   * responses; maxSelections caps cards/places/bits selected in one response;
   * maxWork caps combinatorial visits. Every truncation is explicit.
   * ANNOUNCE_CARD additionally needs a prepared native data-map/SDK context (or
   * full cardPool records with sdk); cardPoolComplete:true declares the universe.
   * Card announcements use full native data and a conservative opcode subset
   * with the patched SDK predicate. Every emitted response still requires
   * native acceptance and a complete line requires a fresh native replay.
   */
  function enumerate(prompt, options) {
    options = options || {};
    var result = { choices: [], complete: true, candidateComplete: true,
      completenessDomain: 'protocol-candidates', legalValidated: false,
      requiresNativeValidation: true, stopReasons: [], unsupportedPrompt: false,
      protocol: 'ocgcore-wasm/0.1.7', work: 0 };
    var halted = false, maxChoices, maxSelections, maxWork;
    function stop(reason) {
      if (result.stopReasons.indexOf(reason) < 0) result.stopReasons.push(reason);
      result.complete = result.candidateComplete = false;
    }
    function tick() {
      if (halted) return false;
      if (result.work >= maxWork) { stop('max-work'); halted = true; return false; }
      result.work++;
      return true;
    }
    function add(response, label, selections, extra) {
      if (halted) return false;
      selections = selections || [];
      if (selections.length > maxSelections) { stop('max-selections'); return true; }
      if (result.choices.length >= maxChoices) { stop('max-choices'); halted = true; return false; }
      result.choices.push(Object.assign({ id: String(prompt.type) + ':' + result.choices.length,
        response: response, label: label, player: prompt.player, selectionRefs: selections,
        legalValidated: false }, extra));
      return true;
    }
    // Lexicographic combinations by cardinality. No bitwise subset masks (which
    // silently lose candidates above 31 cards), recursion, or random ordering.
    function combinations(n, min, max, visit, mandatoryCount) {
      mandatoryCount = mandatoryCount || 0;
      max = Math.min(max, n);
      var capped = Math.min(max, Math.max(-1, maxSelections - mandatoryCount));
      if (capped < max && max >= min && n >= min) stop('max-selections');
      for (var count = min; count <= capped && !halted; count++) {
        var indices = Array.from({ length: count }, function (_, i) { return i; });
        while (!halted) {
          if (!tick() || visit(indices.slice()) === false) return;
          var pivot = count - 1;
          while (pivot >= 0 && indices[pivot] === n - count + pivot) pivot--;
          if (pivot < 0) break;
          indices[pivot]++;
          for (var j = pivot + 1; j < count; j++) indices[j] = indices[j - 1] + 1;
        }
      }
    }
    function cardsAction(source, action, responseType, verb) {
      var cards = array(prompt, source);
      for (var index = 0; index < cards.length && !halted; index++) {
        if (!tick()) break;
        add({ type: responseType, action: action, index: index },
          verb + ' ' + cardLabel(cards[index]), [ref(source, index, cards[index])]);
      }
    }
    function phase(allowed, action, responseType, label) {
      if (allowed && tick()) add({ type: responseType, action: action, index: null }, label);
    }
    function unsupported(reason, detail) {
      result.choices = [];
      result.unsupportedPrompt = { type: prompt && prompt.type, reason: reason, detail: detail };
      stop('unsupported-prompt');
      return result;
    }
    try {
      maxChoices = limitOption(options, 'maxChoices', 4096);
      maxSelections = limitOption(options, 'maxSelections', Infinity);
      maxWork = limitOption(options, 'maxWork', 100000);
      requireThat(prompt && typeof prompt === 'object' && integer(prompt.type), 'prompt.type must be a native numeric message type');
      requireThat(prompt.player === 0 || prompt.player === 1, 'prompt.player must be 0 or 1');
      var cards, min, max, i;
      switch (prompt.type) {
        case M.SELECT_IDLECMD:
          // Validate the complete shape before emitting any partial output.
          ['summons', 'special_summons', 'pos_changes', 'monster_sets', 'spell_sets', 'activates'].forEach(function (key) { array(prompt, key); });
          ['to_bp', 'to_ep', 'shuffle'].forEach(function (key) { boolean(prompt, key); });
          cardsAction('summons', I.SELECT_SUMMON, R.SELECT_IDLECMD, 'Normal Summon');
          cardsAction('special_summons', I.SELECT_SPECIAL_SUMMON, R.SELECT_IDLECMD, 'Special Summon');
          cardsAction('pos_changes', I.SELECT_POS_CHANGE, R.SELECT_IDLECMD, 'Change position of');
          cardsAction('monster_sets', I.SELECT_MONSTER_SET, R.SELECT_IDLECMD, 'Set monster');
          cardsAction('spell_sets', I.SELECT_SPELL_SET, R.SELECT_IDLECMD, 'Set spell/trap');
          cardsAction('activates', I.SELECT_ACTIVATE, R.SELECT_IDLECMD, 'Activate');
          phase(prompt.to_bp, I.TO_BP, R.SELECT_IDLECMD, 'Enter Battle Phase');
          phase(prompt.to_ep, I.TO_EP, R.SELECT_IDLECMD, 'Enter End Phase');
          phase(prompt.shuffle, I.SHUFFLE, R.SELECT_IDLECMD, 'Shuffle hand');
          break;
        case M.SELECT_BATTLECMD:
          array(prompt, 'chains'); array(prompt, 'attacks'); boolean(prompt, 'to_m2'); boolean(prompt, 'to_ep');
          cardsAction('chains', B.SELECT_CHAIN, R.SELECT_BATTLECMD, 'Activate');
          cardsAction('attacks', B.SELECT_BATTLE, R.SELECT_BATTLECMD, 'Attack with');
          phase(prompt.to_m2, B.TO_M2, R.SELECT_BATTLECMD, 'Enter Main Phase 2');
          phase(prompt.to_ep, B.TO_EP, R.SELECT_BATTLECMD, 'Enter End Phase');
          break;
        case M.SELECT_YESNO:
        case M.SELECT_EFFECTYN:
          [false, true].forEach(function (yes) {
            if (tick()) add({ type: prompt.type === M.SELECT_YESNO ? R.SELECT_YESNO : R.SELECT_EFFECTYN, yes: yes },
              yes ? 'Yes' : 'No', prompt.type === M.SELECT_EFFECTYN ? [ref('effect', 0, prompt)] : [], { description: prompt.description });
          });
          break;
        case M.SELECT_OPTION:
        case M.ANNOUNCE_NUMBER:
          cards = array(prompt, 'options');
          for (i = 0; i < cards.length && tick(); i++) {
            // ANNOUNCE_NUMBER, like OPTION, returns the option index, even
            // though its SDK response property is named `value`.
            var numberPrompt = prompt.type === M.ANNOUNCE_NUMBER;
            var optionResponse = { type: numberPrompt ? R.ANNOUNCE_NUMBER : R.SELECT_OPTION };
            optionResponse[numberPrompt ? 'value' : 'index'] = i;
            add(optionResponse, (numberPrompt ? 'Announce number ' : 'Choose option ') + String(cards[i]),
              [{ source: 'options', index: i, value: cards[i] }]);
          }
          break;
        case M.SELECT_CARD:
          cards = array(prompt, 'selects'); min = natural(prompt, 'min'); max = natural(prompt, 'max');
          requireThat(min <= max, 'min exceeds max'); boolean(prompt, 'can_cancel');
          combinations(cards.length, min, max, function (indices) {
            var selected = refs(cards, 'selects', indices);
            return add({ type: R.SELECT_CARD, indicies: indices }, listLabel('Select ', selected), selected);
          });
          if (prompt.can_cancel && tick()) add({ type: R.SELECT_CARD, indicies: null }, 'Cancel selection', [], { cancellation: true });
          break;
        case M.SELECT_CHAIN:
          cards = array(prompt, 'selects'); boolean(prompt, 'forced');
          for (i = 0; i < cards.length && tick(); i++) add({ type: R.SELECT_CHAIN, index: i },
            'Chain ' + cardLabel(cards[i]), [ref('selects', i, cards[i])]);
          if (!prompt.forced && tick()) add({ type: R.SELECT_CHAIN, index: null }, 'Do not chain', [], { cancellation: true });
          break;
        case M.SELECT_POSITION:
          natural(prompt, 'positions');
          requireThat(prompt.positions <= 15, 'unknown position-mask bits');
          Object.keys(P).forEach(function (key) {
            if ((prompt.positions & P[key]) !== 0 && tick()) add({ type: R.SELECT_POSITION, position: P[key] },
              'Choose ' + key.toLowerCase().replace(/_/g, ' '), [{ source: 'positions', position: P[key], code: prompt.code }]);
          });
          break;
        case M.SELECT_PLACE:
        case M.SELECT_DISFIELD:
          min = natural(prompt, 'count'); natural(prompt, 'field_mask');
          requireThat(prompt.field_mask <= 0xffffffff, 'field_mask exceeds uint32');
          cards = [];
          // Zero bits are selectable; the low half is relative to prompt.player.
          // Bit 7 in each half is reserved. SZONE sequences 5/6/7 encode the
          // field zone and old separate Pendulum zones in this protocol.
          for (var relative = 0; relative < 2; relative++) {
            [L.MZONE, L.SZONE].forEach(function (location) {
              var length = location === L.MZONE ? 7 : 8;
              for (var sequence = 0; sequence < length; sequence++) {
                var bit = relative * 16 + (location === L.MZONE ? 0 : 8) + sequence;
                if (((prompt.field_mask >>> bit) & 1) === 0) cards.push({ player: prompt.player ^ relative, location: location, sequence: sequence, maskBit: bit });
              }
            });
          }
          combinations(cards.length, min, min, function (indices) {
            var places = indices.map(function (index) { var c = cards[index]; return { player: c.player, location: c.location, sequence: c.sequence }; });
            return add({ type: prompt.type === M.SELECT_PLACE ? R.SELECT_PLACE : R.SELECT_DISFIELD, places: places },
              'Select places ' + places.map(function (c) { return 'P' + c.player + ' location ' + c.location + ' sequence ' + c.sequence; }).join('; '),
              refs(cards, 'places', indices));
          });
          break;
        case M.SELECT_TRIBUTE:
          cards = array(prompt, 'selects'); min = natural(prompt, 'min'); max = natural(prompt, 'max'); boolean(prompt, 'can_cancel');
          cards.forEach(function (card) { natural(card, 'release_param'); });
          // `min` counts tribute value, not necessarily physical cards. The
          // protocol's additive release value can prune insufficient subsets;
          // remaining release restrictions remain native decisions.
          result.validationNote = 'Weighted tribute candidates require native acceptance; min is not a minimum number of physical cards.';
          combinations(cards.length, 0, max, function (indices) {
            if (indices.reduce(function (total, index) { return total + cards[index].release_param; }, 0) < min) return true;
            var selected = refs(cards, 'selects', indices);
            return add({ type: R.SELECT_TRIBUTE, indicies: indices }, listLabel('Tribute ', selected), selected, { candidateOnly: true });
          });
          if (prompt.can_cancel && tick()) add({ type: R.SELECT_TRIBUTE, indicies: null }, 'Cancel tribute selection', [], { cancellation: true });
          break;
        case M.SELECT_SUM:
          cards = array(prompt, 'selects'); var must = array(prompt, 'selects_must');
          min = natural(prompt, 'min'); max = natural(prompt, 'max'); natural(prompt, 'amount');
          requireThat(prompt.select_max === 0 || prompt.select_max === 1, 'unknown sum selection mode');
          cards.concat(must).forEach(function (card) { natural(card, 'amount'); requireThat(card.amount <= 0xffffffff, 'sum card amount exceeds uint32'); });
          requireThat(prompt.select_max === 1 || min <= max, 'sum min exceeds max');
          result.validationNote = 'Packed sum amounts and native sum conditions require native validation. Mandatory cards are implicit; indicies addresses only selects.';
          // The exact-sum mode has optional-card cardinality bounds. Greater-sum
          // mode may send max=0 while requiring nonempty subsets, so it must
          // enumerate all optional cardinalities. The packed alternate amounts
          // and minimal-overage rule stay in the native core.
          var mandatory = refs(must, 'selects_must', Array.from({ length: must.length }, function (_, index) { return index; }));
          combinations(cards.length, prompt.select_max === 0 ? min : 0,
            prompt.select_max === 0 ? max : cards.length, function (indices) {
              var selected = mandatory.concat(refs(cards, 'selects', indices));
              return add({ type: R.SELECT_SUM, indicies: indices }, listLabel('Sum with ', selected), selected,
                { candidateOnly: true, mandatoryCount: mandatory.length });
            }, mandatory.length);
          break;
        case M.SELECT_UNSELECT_CARD:
          cards = array(prompt, 'select_cards'); var unselect = array(prompt, 'unselect_cards');
          boolean(prompt, 'can_finish'); boolean(prompt, 'can_cancel'); natural(prompt, 'min'); natural(prompt, 'max');
          for (i = 0; i < cards.length + unselect.length && tick(); i++) {
            var selecting = i < cards.length, index = selecting ? i : i - cards.length;
            var card = selecting ? cards[index] : unselect[index];
            add({ type: R.SELECT_UNSELECT_CARD, index: i }, (selecting ? 'Select ' : 'Unselect ') + cardLabel(card),
              [ref(selecting ? 'select_cards' : 'unselect_cards', index, card)]);
          }
          if ((prompt.can_finish || prompt.can_cancel) && tick()) add({ type: R.SELECT_UNSELECT_CARD, index: null },
            prompt.can_finish ? 'Finish selection' : 'Cancel selection', [],
            { cancellation: !prompt.can_finish, finish: prompt.can_finish, canCancel: prompt.can_cancel });
          break;
        case M.SORT_CARD:
        case M.SORT_CHAIN:
          cards = array(prompt, 'cards');
          // Pinned core playerop.cpp SortCard reads one signed byte per input
          // card, containing that card's destination rank (not a list of card
          // indices in destination order). Both messages share this response.
          // The vendored SDK serializer has its upstream count-prefix defect
          // patched. The native -1 response keeps the supplied default order;
          // it is accepted for both sort messages without a can_cancel flag.
          requireThat(cards.length > 0 && cards.length <= 128, 'sort requires 1..128 cards for signed-byte ranks');
          cards.forEach(function (card) {
            requireThat(card && typeof card === 'object', 'sort card must be an object');
            natural(card, 'code'); natural(card, 'location'); natural(card, 'sequence');
            requireThat(card.code <= 0xffffffff && card.location <= 0xffffffff && card.sequence <= 0xffffffff,
              'sort card fields must fit uint32');
            requireThat(card.controller === 0 || card.controller === 1, 'sort controller must be 0 or 1');
          });
          if (cards.length > maxSelections) stop('max-selections');
          else {
            var ranks = Array.from({ length: cards.length }, function (_, index) { return index; });
            while (!halted) {
              if (!tick()) break;
              var ranked = refs(cards, 'cards', ranks.map(function (_, index) { return index; }));
              ranked.forEach(function (card, index) { card.destinationRank = ranks[index]; });
              if (!add({ type: R.SORT_CARD, order: ranks.slice() },
                'Assign destination ranks [' + ranks.join(', ') + '] to the input cards', ranked,
                { orderMeaning: 'destination-rank-per-input-card' })) break;
              // Iterative lexicographic next permutation avoids recursion and
              // factorial allocation. Choice/work budgets bound exploration.
              var pivot = ranks.length - 2;
              while (pivot >= 0 && ranks[pivot] >= ranks[pivot + 1]) pivot--;
              if (pivot < 0) break;
              var successor = ranks.length - 1;
              while (ranks[successor] <= ranks[pivot]) successor--;
              var swap = ranks[pivot]; ranks[pivot] = ranks[successor]; ranks[successor] = swap;
              for (var left = pivot + 1, right = ranks.length - 1; left < right; left++, right--) {
                swap = ranks[left]; ranks[left] = ranks[right]; ranks[right] = swap;
              }
            }
          }
          if (tick()) add({ type: R.SORT_CARD, order: null }, 'Keep the default order', [],
            { cancellation: true, keepDefaultOrder: true });
          break;
        case M.SELECT_COUNTER:
          cards = array(prompt, 'cards'); min = natural(prompt, 'count');
          cards.forEach(function (card) { natural(card, 'count'); requireThat(card.count <= 65535, 'counter count exceeds uint16'); });
          requireThat(min <= 65535, 'required counter count exceeds uint16');
          var suffix = new Array(cards.length + 1); suffix[cards.length] = 0;
          for (i = cards.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + cards[i].count;
          var counters = new Array(cards.length).fill(0);
          // Explicit stack bounds traversal without recursive call-stack limits.
          var stack = [{ index: 0, remaining: min, next: 0 }];
          while (stack.length && !halted) {
            var frame = stack[stack.length - 1];
            if (!tick()) break;
            if (frame.index === cards.length) {
              if (frame.remaining === 0) {
                var selected = [];
                counters.forEach(function (count, index) { if (count) selected.push(Object.assign(ref('cards', index, cards[index]), { selectedCounters: count })); });
                add({ type: R.SELECT_COUNTER, counters: counters.slice() }, 'Remove counters [' + counters.join(', ') + ']', selected);
              }
              stack.pop(); continue;
            }
            var take = frame.next++;
            if (take > Math.min(frame.remaining, cards[frame.index].count)) { stack.pop(); continue; }
            if (frame.remaining - take > suffix[frame.index + 1]) continue;
            counters[frame.index] = take;
            stack.push({ index: frame.index + 1, remaining: frame.remaining - take, next: 0 });
          }
          break;
        case M.ANNOUNCE_RACE:
        case M.ANNOUNCE_ATTRIB:
          min = natural(prompt, 'count');
          var race = prompt.type === M.ANNOUNCE_RACE;
          requireThat(race ? typeof prompt.available === 'bigint' && prompt.available >= 0n && prompt.available <= 0xffffffffffffffffn : integer(prompt.available) && prompt.available <= 0xffffffff,
            'available must be a native race bigint or attribute uint32');
          var available = race ? prompt.available : BigInt(prompt.available);
          cards = [];
          for (var bitIndex = 0; bitIndex < (race ? 64 : 32); bitIndex++) {
            var flag = 1n << BigInt(bitIndex);
            if ((available & flag) !== 0n) cards.push(race ? flag : Number(flag));
          }
          combinations(cards.length, min, min, function (indices) {
            var values = indices.map(function (index) { return cards[index]; });
            var response = { type: race ? R.ANNOUNCE_RACE : R.ANNOUNCE_ATTRIB };
            response[race ? 'races' : 'attributes'] = values;
            return add(response, 'Announce ' + (race ? 'races ' : 'attributes ') + values.map(String).join(', '),
              values.map(function (value) { return { source: 'available', value: value }; }));
          });
          break;
        case M.ANNOUNCE_CARD:
          array(prompt, 'opcodes');
          try {
            var announcement = announcementRows(options), program = announcementProgram(prompt.opcodes, announcement.sdk), seenCodes = new Map();
            if (options.cardPoolComplete !== true) stop('card-pool-incomplete');
            result.validationNote = 'Patched SDK opcode-filtered candidates over complete native records; the native core remains the acceptance authority.';
            result.announcementFilter = 'PINNED_SDK_WITH_CONSERVATIVE_OPCODE_PARITY_GUARDS';
            for (i = 0; i < announcement.rows.length && tick(); i++) {
              var row = announcement.rows[i], declared = announcementCard(row.card);
              if (row.key !== null && (!(typeof row.key === 'number' || typeof row.key === 'string' && /^\d+$/.test(row.key)) || Number(row.key) !== declared.code)) announcementFailure('announce-card-invalid-metadata', 'Card-map key must match its exact native code');
              var metadataKey = announcementMetadataKey(declared);
              if (seenCodes.has(declared.code)) {
                if (seenCodes.get(declared.code) !== metadataKey) announcementFailure('announce-card-conflicting-metadata', String(declared.code));
                continue;
              }
              seenCodes.set(declared.code,metadataKey);
              var matches = program.empty ? false : announcement.sdk.cardMatchesOpcode(declared,prompt.opcodes);
              if (typeof matches !== 'boolean') announcementFailure('announce-card-predicate-result-invalid', 'The SDK predicate must return boolean');
              if (matches) add({ type: R.ANNOUNCE_CARD, card: declared.code },
                'Announce card ' + declared.code, [{ source: 'cardPool', code: declared.code }], { candidateOnly: true });
            }
          } catch (error) { return unsupported(error.announcementCode || 'announce-card-predicate-failed', String(error.message || error)); }
          break;
        case M.ROCK_PAPER_SCISSORS:
          ['Scissors', 'Rock', 'Paper'].forEach(function (label, index) {
            if (tick()) add({ type: R.ROCK_PAPER_SCISSORS, value: index + 1 }, label);
          });
          break;
        default:
          return unsupported('unknown-prompt-type', 'No response generator is registered for this native message.');
      }
      return result;
    } catch (error) {
      return unsupported('invalid-prompt-or-options', String(error && error.message || error));
    }
  }

  return Object.freeze({ enumerate: enumerate, matchAnnouncement: matchAnnouncement, prepareAnnouncementOptions: prepareAnnouncementOptions, constants: constants,
    protocol: 'ocgcore-wasm/0.1.7', version: '1.2.0' });
});

/* Versioned technical catalogue, alias identities and explicit format pools.
 * This layer does not certify official card text, rulings or digital releases. */
(() => {
  'use strict';
  const W = window;
  const clone = value => value === undefined ? undefined : (typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value)));
  const freeze = value => {if(value && typeof value === 'object' && !Object.isFrozen(value)){Object.freeze(value);for(const child of Object.values(value))freeze(child);}return value;};
  const baseManifest = freeze(clone(W.YGO_CATALOG_MANIFEST || {}));
  const baseFingerprint = String(baseManifest.cardsSha256 || '');
  let manifest = W.YGO_CATALOG_MANIFEST || {};
  let expectedCount = Number(manifest.cardCount || W.YGO_BUILD_MANIFEST?.catalogCardCount || 0);
  let fingerprint = String(manifest.cardsSha256 || '');
  let matchedSources = new Set(), sourceByFile = new Map(), unknownSourceIds = new Set();
  function indexManifest(){matchedSources=new Set((manifest.sources||[]).map(source=>source.file));sourceByFile=new Map((manifest.sources||[]).map(source=>[source.file,source]));unknownSourceIds=new Set((manifest.unmatchedLegacyRows||[]).map(row=>Number(row.id)));}
  indexManifest();
  const attributeNames = {1:'TIERRA',2:'AGUA',4:'FUEGO',8:'VIENTO',16:'LUZ',32:'OSCURIDAD',64:'DIVINO'};
  const normalize = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  let rawById = new Map(), byId = new Map(), byName = new Map(), appliedArray = null;
  let baseRows = [], baseById = new Map(), runtime = null, operations = Promise.resolve();
  const preparedPublications = new WeakMap();
  let historicalRecords = new Map(), historicalBaselineRows = null;
  let historicalReview = {status:'NO_REVIEWED_HISTORICAL_STATISTICS',recordCount:0,patchedFieldCount:0};
  let restoreStatus = {status:'NOT_CHECKED',issues:[]};
  let applying = false, readyResolve, readyReject, lastError = null;
  const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
  // The caller can inspect status even if an older catalogue cannot hydrate.
  ready.catch(() => {});

  function canonicalIdentity(input) {
    const id = Number(typeof input === 'object' ? input?.id ?? input?.cardId : input);
    if (!Number.isSafeInteger(id) || id <= 0) return {id:null, canonicalId:null, known:false, status:'INVALID_PASSCODE'};
    const seen = new Set(), chain = [], aliases = manifest.aliases || {};
    let current = id;
    while (Number.isSafeInteger(Number(aliases[current])) && Number(aliases[current]) > 0) {
      if (seen.has(current) || chain.length > 16) return {id, canonicalId:null, known:false, status:'ALIAS_CYCLE', chain};
      seen.add(current); chain.push(current); current = Number(aliases[current]);
    }
    return {id, canonicalId:current, chain, known:byId.has(id),
      status:byId.has(id) ? (current === id ? 'PASSCODE_SOURCE_MATCHED' : 'CDB_ALIAS_FAMILY') : 'UNKNOWN_PASSCODE',
      authority:'PROJECT_IGNIS_TECHNICAL_IDENTITY', officialIdentityCertified:false};
  }

  function indexNames() {
    byName = new Map();
    for (const card of byId.values()) {
      for (const name of [card.name, card.canonicalName, ...(card.legacyNames || [])]) {
        const key = normalize(name);
        if (!key) continue;
        if (!byName.has(key)) byName.set(key, new Set());
        byName.get(key).add(Number(card.id));
      }
    }
  }

  function resolveName(name, options = {}) {
    const ids = [...(byName.get(normalize(name)) || [])].filter(id =>
      !options.format || poolEvidence(byId.get(id), options.format).eligible === true);
    const families = [...new Set(ids.map(id => canonicalIdentity(id).canonicalId))];
    return {name:String(name || ''), ids, canonicalIds:families,
      status:ids.length === 0 ? 'UNKNOWN_NAME' : families.length === 1 ? 'RESOLVED_IDENTITY_FAMILY' : 'AMBIGUOUS_NAME',
      pass:ids.length > 0 && families.length === 1, officialIdentityCertified:false};
  }

  // The build checks the original SQLite and compact Python JSON bytes. Large
  // integers can have a different, equivalent decimal spelling in ECMAScript
  // (for example 2**62), so runtime JSON.stringify hashes are separate anchors.
  // This immutable review pins both encodings and every unchanged original row;
  // it never promotes a legacy identity to the current technical source.
  const HISTORICAL_CATALOGUE_HASHES=Object.freeze({
    baselineCatalogueSha256:'cc265022039bba09fc31e8e3a48afb0030e5a81cab0c30c386843fcd75e1cba6',
    reviewedCatalogueSha256:'0c7f05ccd033ab94186b62f909605a66bed0209ebffcef33da51b161a434f78f',
    baselineRuntimeSha256:'34374aa25cc8be0ac7d4027d7182704b0b5439db721621d74fb83cb60811f15f',
    reviewedRuntimeSha256:'4a7d53760217f22f47eb2dfcb0a1cb4c9087572f1b1214c16667cf368c5ab323'
  });
  async function bindHistoricalStatistics(rows){
    const review=baseManifest.historicalStatistics;
    if(review===undefined)return;
    const reject=code=>{throw Error('HISTORICAL_STATISTICS_'+code);};
    if(!review||review.schema!=='ygo-reviewed-historical-statistics/v1'||review.authority!=='SECONDARY_HISTORICAL_TECHNICAL_DATABASE'||review.officialIdentityCertified!==false||review.officialAvailabilityVerified!==false||review.automaticRuleImplementation!==false||review.sourceMatchingPromoted!==false||review.statisticsOnly!==true)reject('AUTHORITY_INVALID');
    if(Object.entries(HISTORICAL_CATALOGUE_HASHES).some(([key,value])=>review[key]!==value)||review.catalogueHashEncoding!=='PYTHON_JSON_COMPACT/UTF-8'||review.runtimeHashEncoding!=='JSON.stringify/UTF-8'||!/^[a-f0-9]{64}$/.test(review.reviewSha256||'')||review.reviewedCatalogueSha256!==baseFingerprint||await sha256(rows)!==review.reviewedRuntimeSha256)reject('CATALOGUE_BINDING_INVALID');
    if(!Array.isArray(review.records)||!review.records.length||review.records.length>10000||review.recordCount!==review.records.length||!Array.isArray(review.sources)||!review.sources.length||review.sources.length>100)reject('REVIEW_SHAPE_INVALID');
    const sources=new Map();for(const source of review.sources){
      if(!source||typeof source.sourceId!=='string'||!source.sourceId||sources.has(source.sourceId)||!/^[a-f0-9]{40}$/.test(source.commit||'')||!/^[a-f0-9]{64}$/.test(source.sha256||'')||!/^[a-f0-9]{40}$/.test(source.gitBlob||'')||!Number.isSafeInteger(source.bytes)||source.bytes<16||source.bytes>32*1024*1024||typeof source.path!=='string'||!source.path.endsWith('.cdb')||source.path.split('/').some(part=>!part||part==='.'||part==='..')||source.url!=='https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/'+source.commit+'/'+source.path)reject('SOURCE_RECEIPT_INVALID');
      sources.set(source.sourceId,source);
    }
    const original=clone(rows),index=new Map(original.map(row=>[row[0],row])),records=new Map(),fields=new Map([[8,'atk'],[9,'defOrLinkMarkers'],[10,'packedLevel']]);let patched=0;
    for(const record of review.records){
      const row=index.get(record?.id);if(!row||records.has(record.id)||!unknownSourceIds.has(record.id)||record.typeBits!==row[3]||!(row[3]&1)||record.name!==row[1]||!Array.isArray(record.patchedFields)||!record.patchedFields.length||record.patchedFields.length>3||!Array.isArray(record.sourceIds)||!record.sourceIds.length||new Set(record.sourceIds).size!==record.sourceIds.length||record.sourceIds.some(id=>!sources.has(id)))reject('RECORD_INVALID');
      const seen=new Set();for(const patch of record.patchedFields){
        if(!fields.has(patch?.index)||seen.has(patch.index)||patch.field!==fields.get(patch.index)||patch.from!==null||!Number.isSafeInteger(patch.to)||patch.to<(patch.index===10||patch.index===9&&(row[3]&0x4000000)?0:-2)||patch.to>(patch.index===10?4294967295:2147483647)||row[patch.index]!==patch.to)reject('PATCH_INVALID');
        seen.add(patch.index);row[patch.index]=patch.from;patched++;
      }
      for(const [i,name]of fields){if(record.originalStatistics?.[name]!==row[i]||record.statistics?.[name]!==rows.find(value=>value[0]===record.id)[i])reject('STATISTIC_BINDING_INVALID');}
      if(await sha256(row)!==record.originalRowSha256)reject('ORIGINAL_ROW_HASH_MISMATCH');
      records.set(record.id,freeze(clone(record)));
    }
    if(review.patchedFieldCount!==patched||await sha256(original)!==review.baselineRuntimeSha256)reject('ORIGINAL_CATALOGUE_HASH_MISMATCH');
    historicalRecords=records;historicalBaselineRows=freeze(original);historicalReview=freeze({...clone(review),status:'BUILD_BOUND_EXACT_ID_TYPE_STATISTICS_REVIEW',sourceBytesRecheckedInBrowser:false});
  }
  function historicalBaselineSnapshot(){
    return historicalBaselineRows?{schema:'ygo-historical-catalogue-baseline/v1',rows:clone(historicalBaselineRows),catalogueSha256:historicalReview.baselineCatalogueSha256,cardsSha256:historicalReview.baselineCatalogueSha256,hashEncoding:'ORIGINAL_BUILD_BYTES',catalogueHashEncoding:historicalReview.catalogueHashEncoding,baselineRuntimeSha256:historicalReview.baselineRuntimeSha256,reviewedRuntimeSha256:historicalReview.reviewedRuntimeSha256,runtimeHashEncoding:historicalReview.runtimeHashEncoding,reviewSha256:historicalReview.reviewSha256,reviewedCatalogueSha256:historicalReview.reviewedCatalogueSha256,authority:'SECONDARY_HISTORICAL_TECHNICAL_DATABASE',officialIdentityCertified:false}:null;
  }
  function reviewedHistoricalRow(id){return historicalRecords.has(Number(id))?clone(baseById.get(Number(id))||null):null;}
  function historicalVariant(row,retained,options={}){
    const record=historicalRecords.get(row?.[0]),reviewed=record&&baseById.get(record.id);
    if(!record||!reviewed||!retained)return false;
    const original=clone(reviewed);for(const patch of record.patchedFields)original[patch.index]=patch.from;
    // These are two complete, build-bound row variants. No partially restored
    // fields, changed identity or conflicting known value can enter the branch.
    return same(row,reviewed)&&same(retained,original)||
      (options.restoring===true||options.allowOriginalHistoricalStatistics===true)&&same(row,original)&&same(retained,reviewed);
  }
  function historicalStatisticsEvidence(id){
    const record=historicalRecords.get(Number(id)),row=rawById.get(Number(id));if(!record)return null;
    const applied=!!row&&unknownSourceIds.has(record.id)&&row[1]===record.name&&row[3]===record.typeBits&&record.patchedFields.every(patch=>row[patch.index]===patch.to);
    return{schema:'ygo-card-historical-statistics-evidence/v1',id:record.id,typeBits:record.typeBits,applied,status:applied?'REVIEWED_SECONDARY_HISTORICAL_STATISTICS':'REVIEW_AVAILABLE_NOT_APPLIED_TO_ACTIVE_ROW',reviewSha256:historicalReview.reviewSha256,baselineCatalogueSha256:historicalReview.baselineCatalogueSha256,reviewedCatalogueSha256:historicalReview.reviewedCatalogueSha256,catalogueHashEncoding:historicalReview.catalogueHashEncoding,baselineRuntimeSha256:historicalReview.baselineRuntimeSha256,reviewedRuntimeSha256:historicalReview.reviewedRuntimeSha256,runtimeHashEncoding:historicalReview.runtimeHashEncoding,patchedFields:clone(record.patchedFields),sources:clone(historicalReview.sources.filter(source=>record.sourceIds.includes(source.sourceId))),sourceBytesRecheckedInBrowser:false,officialIdentityCertified:false,sourceMatchingPromoted:false,automaticRuleImplementation:false};
  }
  function historicalStatisticsStatus(){
    return{schema:'ygo-historical-statistics-status/v1',status:historicalReview.status,recordCount:historicalRecords.size,currentlyApplied:[...historicalRecords.keys()].filter(id=>historicalStatisticsEvidence(id)?.applied).length,patchedFieldCount:historicalReview.patchedFieldCount||0,reviewSha256:historicalReview.reviewSha256||null,baselineCatalogueSha256:historicalReview.baselineCatalogueSha256||null,reviewedCatalogueSha256:historicalReview.reviewedCatalogueSha256||null,catalogueHashEncoding:historicalReview.catalogueHashEncoding||null,baselineRuntimeSha256:historicalReview.baselineRuntimeSha256||null,reviewedRuntimeSha256:historicalReview.reviewedRuntimeSha256||null,runtimeHashEncoding:historicalReview.runtimeHashEncoding||null,authority:'SECONDARY_HISTORICAL_TECHNICAL_DATABASE',officialIdentityCertified:false,sourceMatchingPromoted:false};
  }

  function enrich(card) {
    if (!card || typeof card !== 'object') return card;
    const id = Number(card.id ?? card.cardId), raw = rawById.get(id);
    const rename = manifest.canonicalNames?.[id];
    if (rename) {
      card.canonicalName = rename.canonicalName;
      card.legacyNames = [...new Set([...(card.legacyNames || []), ...rename.legacyNames, card.name].filter(Boolean))];
    } else card.canonicalName = card.canonicalName || card.name;
    const matched = !!raw && matchedSources.has(raw[6]) && !unknownSourceIds.has(id);
    card.technicalSourceMatched = matched;
    // Old booleans and URLs are retained as claims, never as certification.
    if(card.metadataVerified===true)card.legacyMetadataVerifiedClaim=true;
    card.metadataVerified=false;
    card.metadataEvidenceStatus=matched?(manifest.sourceCommit?'PINNED_TECHNICAL_SOURCE_ONLY':'CONTENT_VERSIONED_TECHNICAL_SOURCE_ONLY'):'LEGACY_SOURCE_UNRESOLVED';
    if (!matched) {
      card.catalogueSupport = 'LEGACY_SOURCE_UNRESOLVED';
      card.poolEvidenceStatus = 'UNKNOWN_SOURCE';
      card.catalogueFingerprint = fingerprint;
      card.metadataSourceCommit = null;
      card.metadataSourceVersion = null;
      const evidence=historicalStatisticsEvidence(id),bits=Number(raw?.[3]),packed=raw?.[10],known=!!(bits&1)&&[raw?.[8],raw?.[9],packed].every(Number.isFinite);
      card.typeBits=bits;card.statsApplicable=!!(bits&1);card.statsKnown=bits&1?known:null;
      card.atk=known?raw[8]:null;card.defApplicable=!(bits&0x4000000);card.def=known&&card.defApplicable?raw[9]:null;
      card.questionAtk=known&&raw[8]===-2;card.questionDef=known&&raw[9]===-2;card.printedAtk=card.questionAtk?'?':card.atk;card.printedDef=card.defApplicable?(card.questionDef?'?':card.def):null;
      card.linkMarkers=known&&bits&0x4000000?raw[9]:0;card.level=known?(bits&(0x800000|0x4000000)?0:packed&255):null;card.rank=known&&bits&0x800000?packed&255:known?0:null;card.linkval=known&&bits&0x4000000?packed&255:known?0:null;card.scaleL=known?(packed>>>24)&255:null;card.scaleR=known?(packed>>>16)&255:null;
      card.statsStatus=!(bits&1)?'NO_APLICA':evidence?.applied?'ESTADISTICAS_HISTORICAS_SECUNDARIAS_REVISADAS':known?'ESTADISTICAS_HEREDADAS_SIN_COTEJO':'DATOS_DESCONOCIDOS';
      if(evidence)card.historicalStatisticsEvidence=evidence;else delete card.historicalStatisticsEvidence;
      return card;
    }
    delete card.historicalStatisticsEvidence;
    const typeBits = Number(raw[3]), packed = Number(raw[10]);
    card.typeBits = typeBits;
    if (typeof W.decodeCDBType === 'function') card.type = W.decodeCDBType(typeBits);
    card.frameType = String(card.type || '').toLowerCase().replace(/\s+/g, '-');
    card.desc = raw[2];
    card.attribute = attributeNames[Number(raw[4])] || '—';
    card.race = Number(raw[7]);
    card.setcode = String(raw[11] ?? '');
    card.ot = Number(raw[12]);
    card.alias = Number(raw[13]);
    card.category = Number(raw[14]);
    card.source = raw[6];
    card.sourceUpdatedAt = Number(raw[5]);
    card.catalogueFingerprint = fingerprint;
    card.catalogueSupport = /unofficial|skills/.test(card.source) ? 'SEPARATE_FORMAT_ASSET' : 'TECHNICAL_SOURCE_MATCHED';
    card.poolEvidenceStatus = 'CDB_SCOPE_FLAGS_ONLY';
    card.metadataSource = sourceByFile.get(card.source)?.url || card.source;
    card.metadataSourceCommit = manifest.sourceCommit;
    if(manifest.sourceVersion)card.metadataSourceVersion=manifest.sourceVersion;
    else delete card.metadataSourceVersion;
    card.statsApplicable = !!(typeBits & 1);
    if (typeBits & 1) {
      const hasStats = Number.isFinite(raw[8]) && Number.isFinite(raw[9]) && Number.isFinite(packed);
      card.statsKnown = hasStats;
      card.atk = hasStats ? Number(raw[8]) : null;
      card.def = hasStats && !(typeBits & 0x4000000) ? Number(raw[9]) : null;
      card.defApplicable = !(typeBits & 0x4000000);
      card.questionAtk = hasStats && Number(raw[8]) === -2;
      card.questionDef = hasStats && Number(raw[9]) === -2;
      card.printedAtk = card.questionAtk ? '?' : card.atk;
      card.printedDef = card.defApplicable ? (card.questionDef ? '?' : card.def) : null;
      card.linkMarkers = typeBits & 0x4000000 ? Number(raw[9]) : 0;
      card.level = hasStats ? ((typeBits & (0x800000 | 0x4000000)) ? 0 : packed & 0xff) : null;
      card.rank = hasStats ? ((typeBits & 0x800000) ? packed & 0xff : 0) : null;
      card.linkval = hasStats ? ((typeBits & 0x4000000) ? packed & 0xff : 0) : null;
      card.scaleL = hasStats ? (packed >>> 24) & 0xff : null;
      card.scaleR = hasStats ? (packed >>> 16) & 0xff : null;
      card.statsStatus = hasStats ? (manifest.sourceCommit?'CDB_PINNED_TECHNICAL_SOURCE':'CDB_CONTENT_VERSIONED_TECHNICAL_SOURCE') : 'DATOS_DESCONOCIDOS';
    } else card.statsKnown = null;
    return card;
  }

  function poolEvidence(cardOrId, format = 'tcg', date = null) {
    const card = typeof cardOrId === 'object' ? cardOrId : byId.get(Number(cardOrId));
    const key = String(format).toLowerCase().replace(/[ _-]/g, '');
    if (!card) return {status:'UNKNOWN_CARD', eligible:null, reasons:['PASSCODE_NOT_IN_CATALOGUE'], date, certified:false};
    const source = String(card.source || ''), bits = Number(card.typeBits), ot = Number(card.ot);
    const reasons = [];
    if (!card.technicalSourceMatched) return {status:'UNKNOWN_SOURCE', eligible:null, reasons:['LEGACY_SOURCE_UNRESOLVED'], date, certified:false};
    if (/unofficial/.test(source) || (ot & (4|8|16|32))) reasons.push('UNOFFICIAL_OR_NONSTANDARD_POOL');
    if (/skills/.test(source) || bits === 0x8000000) reasons.push('SKILL_REQUIRES_SEPARATE_ENGINE');
    if (/^(tcg|tcgtraditional|ocg|goat|timewizard)$/.test(key)) {
      if (/rush/.test(source) || (ot & 512)) reasons.push('RUSH_CARD_IN_STANDARD_FORMAT');
      if (ot & 256) reasons.push('PRERELEASE_AVAILABILITY_NOT_CONFIRMED');
      const flag = key === 'ocg' ? 1 : 2;
      if (!(ot & flag)) reasons.push('NO_' + (flag === 1 ? 'OCG' : 'TCG') + '_SCOPE_FLAG');
      if (key === 'goat' || key === 'timewizard') return {status:'HISTORICAL_RELEASE_DATE_REQUIRED', eligible:reasons.length ? false : null, reasons:[...reasons,'HISTORICAL_POOL_NOT_PROVEN'], date, certified:false};
    } else if (key === 'rush' || key === 'rushduel') {
      if (!(ot & 512)) reasons.push('NO_RUSH_SCOPE_FLAG');
    } else if (key === 'speedduel') return {status:'EVENT_AND_PRINT_VERIFICATION_REQUIRED', eligible:reasons.length ? false : null, reasons:[...reasons,'SPEED_LOGO_AND_EVENT_LIST_REQUIRED'], date, certified:false};
    else return {status:'DIGITAL_POOL_NOT_VERIFIED', eligible:reasons.length ? false : null, reasons:[...reasons,'DIGITAL_AVAILABILITY_AND_SKILL_RULES_REQUIRED'], date, certified:false};
    return {status:reasons.length ? 'OUTSIDE_TECHNICAL_POOL' : 'TECHNICAL_POOL_MATCH', eligible:reasons.length === 0,
      reasons, date, releaseDateVerified:false, authority:'PROJECT_IGNIS_SCOPE_FLAGS', certified:false};
  }

  function auditDeck(deck, options = {}) {
    const errors = [], warnings = [], families = new Map(), counts = {main:0,extra:0,side:0};
    const format = options.format || 'tcg';
    for (const zone of Object.keys(counts)) {
      if (!Array.isArray(deck?.[zone])) { errors.push({zone,reason:'ZONE_NOT_ARRAY'}); continue; }
      for (const item of deck[zone]) {
        const id = Number(item?.id ?? item?.cardId), quantity = Number(item?.qty ?? 1);
        if (!Number.isSafeInteger(quantity) || quantity < 1) { errors.push({id,zone,reason:'INVALID_QUANTITY'}); continue; }
        counts[zone] += quantity;
        const identity = canonicalIdentity(id), card = byId.get(id);
        if (!card || identity.canonicalId == null) { errors.push({id,zone,reason:'UNKNOWN_IDENTITY'}); continue; }
        const key = identity.canonicalId;
        families.set(key, (families.get(key) || 0) + quantity);
        const extraOnly = !!(Number(card.typeBits) & (0x40|0x2000|0x800000|0x4000000));
        if ((zone === 'main' && extraOnly) || (zone === 'extra' && !extraOnly)) errors.push({id,zone,reason:'WRONG_DECK_ZONE'});
        const pool = poolEvidence(card, format, options.date || null);
        if (pool.eligible === false) errors.push({id,zone,reason:pool.status,details:pool.reasons});
        else if (pool.eligible == null) warnings.push({id,zone,reason:pool.status,details:pool.reasons});
      }
    }
    const digitalSmall = /duellinks|speedduel/i.test(String(format).replace(/[ _-]/g,''));
    const min = digitalSmall ? 20 : 40, max = digitalSmall ? 30 : 60;
    if (counts.main < min || counts.main > max) errors.push({zone:'main',reason:'MAIN_SIZE',min,max,actual:counts.main});
    if (counts.extra > (options.extraMax ?? (digitalSmall ? 8 : 15))) errors.push({zone:'extra',reason:'EXTRA_SIZE'});
    if (counts.side > 15) errors.push({zone:'side',reason:'SIDE_SIZE'});
    for (const [id, quantity] of families) if (quantity > 3) errors.push({id,quantity,reason:'ALIAS_FAMILY_OVER_THREE'});
    const regulation = Array.isArray(options.banlist) ? options.banlist : null;
    if (regulation) {
      for (const rule of regulation) {
        const maxCopies = Number(rule.max);
        if (!Number.isInteger(maxCopies) || maxCopies < 0 || maxCopies > 2) continue;
        const resolved = rule.id ? canonicalIdentity(rule.id) : null;
        const named = resolveName(rule.name, {format});
        const restrictedIds = new Set([...(resolved?.known ? [resolved.canonicalId] : []), ...named.canonicalIds]);
        if (!restrictedIds.size) { warnings.push({name:rule.name,reason:'RESTRICTED_IDENTITY_UNRESOLVED'}); continue; }
        const copies = [...restrictedIds].reduce((n,id) => n + (families.get(id) || 0), 0);
        if (copies > maxCopies) errors.push({name:rule.name,reason:'BANLIST_MAXIMUM',copies,maximum:maxCopies});
      }
    } else warnings.push({reason:'BANLIST_SNAPSHOT_NOT_SUPPLIED'});
    return {schemaVersion:1,counts,errors,warnings,physicalValid:!errors.some(e => /QUANTITY|SIZE|ZONE|OVER_THREE|IDENTITY/.test(e.reason)),
      pass:errors.length === 0,format,banlistDate:options.banlistDate || null,catalogueFingerprint:fingerprint,
      officialLegalityCertified:false,certified:false,scope:'CONSTRUCTION_TECHNICAL_POOL_AND_PROVIDED_SNAPSHOT_ONLY'};
  }

  const RUNTIME_SCHEMA='ygo-runtime-catalogue/v1',HASH_ENCODING='JSON.stringify/UTF-8';
  const SOURCE_FILES=['cards.cdb','cards-rush.cdb','cards-skills.cdb','cards-unofficial.cdb','cards-skills-unofficial.cdb'];
  const ruleFields=[2,3,4,7,8,9,10,11,12,13,14];
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const sortedObject=value=>Object.fromEntries(Object.entries(value||{}).sort(([a],[b])=>a.localeCompare(b)));
  function rawRows(){return clone([...rawById.values()]);}
  function baseSnapshot(){return{schema:'ygo-embedded-catalogue/v1',sourceCommit:baseManifest.sourceCommit||null,rows:clone(baseRows),manifest:clone(baseManifest),buildId:W.YGO_BUILD_MANIFEST?.buildId||null,hashEncoding:'ORIGINAL_BUILD_BYTES'};}
  function runtimeSnapshot(){return runtime?clone(runtime):null;}
  function runtimeNativeBinding(){return clone(runtime?.nativeRulesBinding||null);}
  function profileCompatibility(id){
    const key=Number(id),base=baseById.get(key),current=rawById.get(key);
    const changedFields=base&&current?ruleFields.filter(index=>!same(base[index],current[index])):[];
    return{id:key,compatible:!!base&&!!current&&!changedFields.length&&!unknownSourceIds.has(key),
      status:!base?'PROFILE_NOT_IN_HTML_BUILD':!current?'CARD_NOT_IN_ACTIVE_CATALOGUE':unknownSourceIds.has(key)?'TECHNICAL_SOURCE_UNRESOLVED':changedFields.length?'PRINTED_RULE_DATA_CHANGED':'HTML_PROFILE_DATA_UNCHANGED',
      changedFields,baseCatalogueFingerprint:baseFingerprint,activeCatalogueFingerprint:fingerprint,automaticRuleImplementation:false};
  }
  function profileCompatible(id){return profileCompatibility(id).compatible;}
  async function sha256(value){
    const subtle=W.crypto?.subtle||(typeof crypto==='object'?crypto.subtle:null);
    if(!subtle||typeof TextEncoder!=='function')throw Error('CATALOGUE_HASH_UNAVAILABLE');
    const hash=await subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
    return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  }
  async function validateRuntimeSnapshot(input,options={}){
    const errors=[],bad=(code,id)=>errors.push(id===undefined?{code}:{code,id});
    try{
      if(!input||typeof input!=='object'||Array.isArray(input))return{pass:false,status:'INVALID_RUNTIME_CATALOGUE',errors:[{code:'PAYLOAD_REQUIRED'}]};
      const payload=clone(input),m=payload.manifest,rows=payload.rows;
      if(payload.schema!==RUNTIME_SCHEMA)bad('RUNTIME_SCHEMA');
      if(payload.hashEncoding!==HASH_ENCODING||m?.hashEncoding!==HASH_ENCODING)bad('HASH_ENCODING');
      if(typeof payload.checkedAt!=='string'||!Number.isFinite(Date.parse(payload.checkedAt)))bad('CHECKED_AT');
      if(!m||typeof m!=='object'||Array.isArray(m))bad('MANIFEST_REQUIRED');
      const commit=payload.sourceCommit,immutable=typeof commit==='string'&&/^[a-f0-9]{40}$/.test(commit);
      const rawBranch=commit===null&&payload.retrievalMode==='RAW_BRANCH_DOUBLE_READ';
      if(!immutable&&!rawBranch)bad('SOURCE_COMMIT_OR_VERIFIED_CONTENT_VERSION_REQUIRED');
      if(m?.sourceCommit!==commit)bad('SOURCE_COMMIT_MISMATCH');
      if(!Array.isArray(rows)||rows.length<baseRows.length||rows.length>100000)bad('CATALOGUE_ROWS');
      if(errors.length)return{pass:false,status:'INVALID_RUNTIME_CATALOGUE',errors};
      const sources=Array.isArray(m.sources)?m.sources:[],files=sources.map(source=>source?.file);
      if(files.length!==SOURCE_FILES.length||new Set(files).size!==files.length||!SOURCE_FILES.every(file=>files.includes(file)))bad('SOURCE_INVENTORY');
      for(const source of sources){
        const ref=immutable?commit:'master',expected='https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/'+ref+'/'+source.file;
        if(source.url!==expected||source.commit!==commit||!/^[a-f0-9]{64}$/.test(source.sha256||'')||!Number.isSafeInteger(source.bytes)||source.bytes<16||!Number.isSafeInteger(source.records)||source.records<0)bad('INVALID_SOURCE_RECEIPT');
      }
      if(rawBranch){
        const hashes=sources.map(source=>[source.file,source.sha256]).sort(([a],[b])=>a.localeCompare(b));
        const version='sha256:'+await sha256(hashes);
        if(payload.sourceVersion!==version||m.sourceVersion!==version||m.retrievalMode!=='RAW_BRANCH_DOUBLE_READ')bad('CONTENT_VERSION_MISMATCH');
        const proof=payload.verification;
        if(!proof||proof.rounds!==2||!same(proof.firstHashes,hashes)||!same(proof.secondHashes,hashes))bad('DOUBLE_READ_PROOF_REQUIRED');
      }
      if(!/^[a-f0-9]{64}$/.test(m.cardsSha256||'')||await sha256(rows)!==m.cardsSha256)bad('CATALOGUE_HASH_MISMATCH');
      if(m.cardCount!==rows.length)bad('CATALOGUE_COUNT_MISMATCH');
      if(m.historicalStatistics!==undefined&&(!historicalRecords.size||!same(m.historicalStatistics,baseManifest.historicalStatistics)))bad('HISTORICAL_STATISTICS_METADATA_MISMATCH');
      const index=new Map(),aliases={},sourceFamilies={},unknown=new Map();
      if(!Array.isArray(m.unmatchedLegacyRows))bad('UNMATCHED_ROWS_REQUIRED');
      for(const entry of m.unmatchedLegacyRows||[]){if(!Number.isSafeInteger(entry?.id)||unknown.has(entry.id))bad('INVALID_UNMATCHED_ROW');else unknown.set(entry.id,entry);}
      for(const row of rows){
        if(!Array.isArray(row)||row.length!==15){bad('ROW_SCHEMA');continue;}
        const id=row[0],source=row[6],retained=(options.restoring?baseById:rawById).get(id)||baseById.get(id);
        if(!Number.isSafeInteger(id)||id<1||id>4294967295||index.has(id)){bad('PASSCODE_INVALID_OR_DUPLICATED',id);continue;}
        index.set(id,row);sourceFamilies[source]=(sourceFamilies[source]||0)+1;
        if(typeof row[1]!=='string'||!row[1].trim()||typeof row[2]!=='string'||row[2].length>262144||typeof source!=='string')bad('ROW_TEXT_OR_SOURCE',id);
        if(retained&&row[1]!==retained[1])bad('RETAINED_NAME_CHANGED',id);
        const rushAddition=source==='cards-rush.cdb'&&Number.isInteger(row[3])&&row[3]>0&&Number.isInteger(row[12])&&(row[12]&512)!==0&&(m.addedRushSourceMatches||[]).some(entry=>entry.id===id&&entry.name===row[1]&&entry.source==='cards-rush.cdb'&&entry.reason==='EXACT_PASSCODE_FROM_PINNED_RUSH_TECHNICAL_SOURCE'&&typeof entry.firstSourceCommit==='string'&&/^[a-f0-9]{40}$/.test(entry.firstSourceCommit));
        if(!retained&&source!=='cards.cdb'&&!rushAddition)bad('NEW_ID_NOT_PRIMARY_TECHNICAL_SOURCE',id);
        const unresolved=unknown.has(id);
        if(!SOURCE_FILES.includes(source)&&!unresolved)bad('UNDECLARED_SOURCE',id);
        if(unresolved){
          // A previously added primary ID can subsequently disappear upstream.
          // Reopening its integrity-checked stored snapshot retains that physical
          // identity as unresolved; it does not turn it into a new usable profile.
          const historical=options.restoring&&(rushAddition||source==='cards.cdb'&&(m.addedPrimarySourceMatches||[]).some(entry=>entry.id===id&&entry.name===row[1]&&entry.source==='cards.cdb'&&(typeof entry.firstSourceCommit==='string'&&/^[a-f0-9]{40}$/.test(entry.firstSourceCommit)||entry.firstSourceCommit===null&&/^sha256:[a-f0-9]{64}$/.test(entry.firstSourceVersion||''))));
          if(retained?!same(row,retained)&&!historicalVariant(row,retained,options):!historical)bad('UNRESOLVED_IDENTITY_OR_STATS_REWRITTEN',id);
          const entry=unknown.get(id);if(entry.name!==row[1]||entry.source!==source)bad('UNMATCHED_IDENTITY_MISMATCH',id);
        }else{
          for(const field of [3,4,7,8,9,10,12,13,14])if(!Number.isInteger(row[field])||!Number.isFinite(row[field]))bad('TECHNICAL_NUMBER_REQUIRED',id);
          if(row[3]<0||row[3]>4294967295||row[4]<0||row[7]<0||row[8]<-2||row[9]<-2||row[10]<0||row[10]>4294967295||row[12]<0||row[13]<0||row[13]>4294967295||typeof row[11]!=='string'||!/^\d+$/.test(row[11]))bad('TECHNICAL_VALUE_RANGE',id);
        }
        if(!Number.isSafeInteger(row[5])||row[5]<0)bad('SOURCE_TIMESTAMP',id);
        if(Number.isInteger(row[13])&&row[13]>0)aliases[id]=row[13];
      }
      if(historicalRecords.size){
        const hasReviewed=rows.some(row=>historicalRecords.has(row?.[0])&&unknown.has(row[0])&&same(row,baseById.get(row[0])));
        if(hasReviewed&&!same(m.historicalStatistics,baseManifest.historicalStatistics))bad('HISTORICAL_STATISTICS_METADATA_REQUIRED');
      }
      const required=options.restoring?baseById:rawById;
      for(const [id] of required)if(!index.has(id))bad('RETAINED_ID_REMOVED',id);
      for(const [id] of baseById)if(!index.has(id))bad('BASE_ID_REMOVED',id);
      for(const id of unknown.keys())if(!index.has(id))bad('UNMATCHED_ID_NOT_IN_CATALOGUE',id);
      for(const [id,target] of Object.entries(aliases)){
        const seen=new Set([Number(id)]);let cursor=target;
        while(aliases[cursor]){if(seen.has(cursor)){bad('ALIAS_CYCLE',Number(id));break;}seen.add(cursor);cursor=aliases[cursor];}
        if(!index.has(target)&&baseById.get(Number(id))?.[13]!==target)bad('NEW_DANGLING_ALIAS',Number(id));
      }
      if(!same(sortedObject(aliases),sortedObject(m.aliases)))bad('ALIASES_NOT_DERIVED_FROM_ROWS');
      if(!same(sortedObject(sourceFamilies),sortedObject(m.sourceFamilies)))bad('SOURCE_FAMILIES_MISMATCH');
      const unknownMonsters=rows.filter(row=>Number(row[3])&1).filter(row=>!Number.isFinite(row[8])||!Number.isFinite(row[9])).map(row=>row[0]);
      if(m.unknownSourceCount!==unknown.size||m.matchedSourceCount!==rows.length-unknown.size||m.unknownMonsterCount!==unknownMonsters.length||!same(m.unknownMonsterIds,unknownMonsters))bad('DERIVED_COUNTS_MISMATCH');
      for(const [id,rename] of Object.entries(m.canonicalNames||{}))if(!index.has(Number(id))||typeof rename?.canonicalName!=='string'||!Array.isArray(rename.legacyNames)||!rename.legacyNames.includes(index.get(Number(id))[1]))bad('INVALID_CANONICAL_NAME',Number(id));
      return{pass:!errors.length,status:errors.length?'INVALID_RUNTIME_CATALOGUE':'RUNTIME_CATALOGUE_VALIDATED',errors,payload:errors.length?undefined:payload,officialMetadataCertified:false};
    }catch(error){return{pass:false,status:'INVALID_RUNTIME_CATALOGUE',errors:[...errors,{code:String(error?.message||error)}]};}
  }
  function stagePublication(payload){
    const nextRows=payload?payload.rows:baseRows,nextManifest=payload?payload.manifest:clone(baseManifest);
    const saved={manifest,expectedCount,fingerprint,rawById,matchedSources,sourceByFile,unknownSourceIds};
    try{
      manifest=nextManifest;expectedCount=nextRows.length;fingerprint=String(manifest.cardsSha256||'');rawById=new Map(nextRows.map(row=>[row[0],row]));indexManifest();
      const cards=nextRows.map(row=>enrich({...clone(byId.get(row[0])||{}),id:row[0],name:row[1],desc:row[2],typeBits:row[3],source:row[6],qty:1}));
      return{manifest:nextManifest,rows:nextRows,cards,payload};
    }finally{({manifest,expectedCount,fingerprint,rawById,matchedSources,sourceByFile,unknownSourceIds}=saved);}
  }
  function publish(staged,reason){
    // Preparation (including cloning) completed before the durable transaction.
    W.CARD_CATALOG=staged.cards;
    manifest=staged.manifest;expectedCount=staged.rows.length;fingerprint=String(manifest.cardsSha256||'');
    rawById=new Map(staged.rows.map(row=>[row[0],row]));indexManifest();
    byId=new Map(staged.cards.map(card=>[Number(card.id),card]));indexNames();appliedArray=staged.cards;
    runtime=staged.payload;
    W.YGO_CATALOG_MANIFEST=manifest;
    for(const zone of ['main','extra','side'])for(const card of W.deckState?.[zone]||[])enrich(card);
    try{W.dispatchEvent?.(new CustomEvent('ygo-catalog-updated',{detail:{...status(),reason}}));}catch(error){lastError='CATALOGUE_EVENT_FAILED: '+String(error?.message||error);}
    return status();
  }
  const baseMarker=()=>({schema:'ygo-embedded-catalogue-reference/v1',cardsSha256:baseFingerprint});
  const isLegacyBaseMarker=value=>!!historicalBaselineRows&&value?.schema==='ygo-embedded-catalogue-reference/v1'&&value.cardsSha256===historicalReview.baselineCatalogueSha256&&value.cardsSha256!==baseFingerprint;
  const isBaseMarker=value=>value?.schema==='ygo-embedded-catalogue-reference/v1'&&(value.cardsSha256===baseFingerprint||isLegacyBaseMarker(value));
  const baseReference=value=>isLegacyBaseMarker(value)?{code:'BASE_REFERENCE_RESOLVED_TO_CURRENT_BUILD',fromCatalogueSha256:value.cardsSha256,toCatalogueSha256:baseFingerprint,informational:true}:null;
  const serial=task=>{const job=operations.then(task,task);operations=job.catch(()=>{});return job;};
  const publicationSignature=()=>JSON.stringify([fingerprint,manifest.sourceCommit||null,runtime?.nativeRulesBinding||null]);
  function publicationFault(code,detail){return Object.assign(new Error(detail||code),{code});}
  async function prepareRuntimePublication(payload,options={}){
    await ready;
    const signature=publicationSignature(),reason=options.reason||'NATIVE_RULES_COORDINATED';
    const checked=await validateRuntimeSnapshot(payload);
    if(!checked.pass)throw Object.assign(publicationFault('INVALID_RUNTIME_CATALOGUE'),{errors:clone(checked.errors)});
    if(signature!==publicationSignature())throw publicationFault('CATALOGUE_PUBLICATION_STALE');
    const store=W.YGOUpdateStore;
    if(!store)throw publicationFault('UPDATE_STORAGE_UNAVAILABLE');
    let candidate=freeze(checked.payload);
    // Preparation constructs both views before the caller submits its atomic
    // catalogue/native-rules transaction. It never writes or publishes a view.
    let staged=stagePublication(candidate);
    const previousStage=stagePublication(runtime),loaded=await store.load('catalogue');
    const record=freeze(clone({revision:loaded.revision,current:loaded.current,previous:loaded.previous,meta:loaded.meta}));
    if(!Number.isSafeInteger(record.revision)||record.revision<0)throw publicationFault('CATALOGUE_STORAGE_INVALID_REVISION');
    if(signature!==publicationSignature())throw publicationFault('CATALOGUE_PUBLICATION_STALE');
    const persisted=record.current||(loaded.issues?.some(issue=>issue.slot==='current')?record.previous:null);
    const persistedHash=persisted?.manifest?.cardsSha256||(isBaseMarker(persisted)?baseFingerprint:null);
    if(persistedHash&&persistedHash!==fingerprint)throw publicationFault('STALE_PERSISTED_CATALOGUE_RELOAD_REQUIRED');
    let durableMatches=!!record.current&&record.current.manifest?.cardsSha256===candidate.manifest.cardsSha256&&
      record.current.sourceCommit===candidate.sourceCommit&&same(record.current.nativeRulesBinding||null,candidate.nativeRulesBinding||null);
    if(durableMatches){
      // Matching labels alone do not validate a stored payload. In particular,
      // aliases and source receipts are outside the row hash and must also pass.
      const stored=await validateRuntimeSnapshot(record.current);
      if(!stored.pass)throw Object.assign(publicationFault('INVALID_STORED_RUNTIME_CATALOGUE'),{errors:clone(stored.errors)});
      if(signature!==publicationSignature())throw publicationFault('CATALOGUE_PUBLICATION_STALE');
      candidate=freeze(stored.payload);staged=stagePublication(candidate);
    }
    const publication=freeze({channel:'catalogue',entry:{channel:'catalogue',payload:candidate,
      metadata:{checkedAt:candidate.checkedAt,sourceCommit:candidate.sourceCommit,sourceVersion:candidate.sourceVersion||null,
        nativeRulesBinding:clone(candidate.nativeRulesBinding||null),installedAt:new Date().toISOString()},initialPrevious:baseMarker()},
      record,durableMatches});
    const token=Object.freeze({payload:candidate,publication});
    preparedPublications.set(token,{signature,staged,previousStage,reason});
    return token;
  }
  function assertRuntimePublication(token){
    const prepared=token&&typeof token==='object'?preparedPublications.get(token):null;
    if(!prepared)throw publicationFault('CATALOGUE_PUBLICATION_NOT_PREPARED');
    if(prepared.signature!==publicationSignature()){
      preparedPublications.delete(token);throw publicationFault('CATALOGUE_PUBLICATION_STALE');
    }
    return true;
  }
  function activateRuntimePublication(token){
    assertRuntimePublication(token);
    const prepared=preparedPublications.get(token);
    // Consume before firing catalogue events, so a reentrant listener cannot
    // activate this handle twice. The enclosing coordinator owns durable CAS.
    preparedPublications.delete(token);
    try{return publish(prepared.staged,prepared.reason);}
    catch(error){
      try{publish(prepared.previousStage,'NATIVE_PUBLICATION_RECOVERED');}
      catch(recovery){error.recoveryError=String(recovery?.message||recovery);lastError='CATALOGUE_PUBLICATION_RECOVERY_FAILED';}
      throw error;
    }
  }
  function discardRuntimePublication(token){if(token&&typeof token==='object')preparedPublications.delete(token);}
  async function installRuntimeSnapshot(payload,options={}){
    const cancelled=()=>({pass:false,status:'UPDATE_CANCELLED',previousPreserved:true});
    if(options.signal?.aborted)return cancelled();
    await ready;
    if(options.signal?.aborted)return cancelled();
    return serial(async()=>{
      if(options.signal?.aborted)return cancelled();
      const checked=await validateRuntimeSnapshot(payload);if(options.signal?.aborted)return cancelled();if(!checked.pass)return checked;
      const store=W.YGOUpdateStore;if(!store)return{pass:false,status:'UPDATE_STORAGE_UNAVAILABLE',previousPreserved:true};
      let committed=null,previousStage=null;
      try{
        const candidate=freeze(checked.payload),staged=stagePublication(candidate),saved=await store.load('catalogue');
        if(options.signal?.aborted)return cancelled();
        const persisted=saved.current||(saved.issues?.some(issue=>issue.slot==='current')?saved.previous:null);
        const persistedHash=persisted?.manifest?.cardsSha256||(isBaseMarker(persisted)?baseFingerprint:null);
        if(persistedHash&&persistedHash!==fingerprint)return{pass:false,status:'STALE_PERSISTED_CATALOGUE_RELOAD_REQUIRED',previousPreserved:true};
        previousStage=stagePublication(runtime);
        if(options.signal?.aborted)return cancelled();
        // Cancellation can prevent submission. Once commit is invoked, finish
        // publishing its durable result; cancellation does not undo history.
        committed=await store.commit('catalogue',candidate,{checkedAt:candidate.checkedAt,sourceCommit:candidate.sourceCommit,sourceVersion:candidate.sourceVersion||null,installedAt:new Date().toISOString()},{expectedRevision:saved.revision,initialPrevious:baseMarker()});
        const active=publish(staged,options.reason||'RUNTIME_INSTALLED');
        return{pass:true,status:'RUNTIME_CATALOGUE_INSTALLED',durable:true,active,officialMetadataCertified:false,...(options.signal?.aborted?{cancellationRequestedAfterCommit:true}:{})};
      }catch(error){
        const detail=String(error?.message||error);let previousPreserved=!committed;
        if(committed){try{await store.rollback('catalogue',{expectedRevision:committed.revision});publish(previousStage,'INSTALL_PUBLICATION_RECOVERED');previousPreserved=true;}catch(_){} }
        lastError=detail;return{pass:false,status:'CATALOGUE_INSTALL_FAILED',error:detail,previousPreserved};
      }
    });
  }
  async function rollbackRuntimeSnapshot(){
    await ready;
    return serial(async()=>{
      const store=W.YGOUpdateStore;if(!store)return{pass:false,status:'UPDATE_STORAGE_UNAVAILABLE',previousPreserved:true};
      try{
        const saved=await store.load('catalogue'),target=saved.previous;
        if(!target)return{pass:false,status:'CATALOGUE_ROLLBACK_UNAVAILABLE',previousPreserved:true};
        if(!isBaseMarker(target)){const checked=await validateRuntimeSnapshot(target,{restoring:true});if(!checked.pass)return{...checked,previousPreserved:true};}
        const staged=stagePublication(isBaseMarker(target)?null:freeze(target));
        const result=await store.rollback('catalogue',{expectedRevision:saved.revision});
        if(!same(result.current,target))throw Error('CATALOGUE_ROLLBACK_RACE');
        const resolved=baseReference(target);if(resolved)restoreStatus={status:resolved.code,issues:[resolved],baseReference:resolved};
        return{pass:true,status:'CATALOGUE_ROLLED_BACK',durable:true,...(resolved?{baseReference:resolved}:{}),active:publish(staged,'RUNTIME_ROLLBACK')};
      }catch(error){lastError=String(error?.message||error);return{pass:false,status:'CATALOGUE_ROLLBACK_FAILED',error:lastError,previousPreserved:true};}
    });
  }
  async function restoreRuntime(options={}){
    const store=W.YGOUpdateStore;
    if(!store){restoreStatus={status:'UPDATE_STORAGE_UNAVAILABLE',issues:[]};return{pass:false,...restoreStatus};}
    try{
      await store.ready;const saved=await store.load('catalogue'),issues=clone(saved.issues||[]);
      if(saved.current===null&&!issues.some(issue=>issue.slot==='current')){
        restoreStatus={status:'NO_RUNTIME_SNAPSHOT',issues};
        if(options.publishBase)publish(stagePublication(null),'EMBEDDED_BASE_RESTORED');
        return{pass:true,...restoreStatus,active:status()};
      }
      for(const [slot,value] of [['current',saved.current],['previous',saved.previous]]){
        if(!value)continue;
        if(isBaseMarker(value)){const resolved=baseReference(value);restoreStatus={status:resolved?'BASE_REFERENCE_RESOLVED_TO_CURRENT_BUILD':slot==='current'?'EMBEDDED_BASE_RESTORED':'CORRUPT_RUNTIME_USING_EMBEDDED_BASE',issues:resolved?[...issues,{slot,...resolved}]:issues,...(resolved?{baseReference:resolved}:{})};if(options.publishBase)publish(stagePublication(null),restoreStatus.status);return{pass:true,...restoreStatus,active:status()};}
        const checked=await validateRuntimeSnapshot(value,{restoring:true});
        if(checked.pass){restoreStatus={status:slot==='current'?'RUNTIME_RESTORED':'LAST_GOOD_RUNTIME_RESTORED',issues};publish(stagePublication(freeze(checked.payload)),restoreStatus.status);return{pass:true,...restoreStatus,active:status()};}
        issues.push({slot,code:'INVALID_RUNTIME_CATALOGUE',errors:checked.errors});
      }
      restoreStatus={status:issues.length?'INVALID_RUNTIME_USING_EMBEDDED_BASE':'NO_RUNTIME_SNAPSHOT',issues};
      if(options.publishBase)publish(stagePublication(null),restoreStatus.status);
      return{pass:true,...restoreStatus,active:status()};
    }catch(error){restoreStatus={status:'RUNTIME_RESTORE_UNAVAILABLE',issues:[{code:String(error?.message||error)}]};return{pass:false,...restoreStatus,previousPreserved:true};}
  }
  async function restoreRuntimeSnapshot(){await ready;return serial(()=>restoreRuntime({publishBase:true}));}
  async function resetRuntimeSnapshot(){await ready;return serial(async()=>{try{if(!W.YGOUpdateStore)throw Error('UPDATE_STORAGE_UNAVAILABLE');const staged=stagePublication(null);await W.YGOUpdateStore.commit('catalogue',baseMarker());return{pass:true,status:'EMBEDDED_CATALOGUE_SELECTED',durable:true,active:publish(staged,'EMBEDDED_BASE_SELECTED')};}catch(error){return{pass:false,status:'CATALOGUE_RESET_FAILED',error:String(error?.message||error),previousPreserved:true};}});}
  function status() {
    const cards = [...byId.values()], monsters = cards.filter(card => Number(card.typeBits) & 1);
    return {schemaVersion:manifest.schemaVersion || null,sourceCommit:manifest.sourceCommit || null,
      cardsSha256:fingerprint,cardCount:cards.length,expectedCount,
      loaded:expectedCount > 0 && cards.length === expectedCount,
      sourceMatched:cards.filter(card => card.technicalSourceMatched).length,
      monsterCount:monsters.length,knownMonsterStats:monsters.filter(card => card.statsKnown === true).length,
      unknownMonsterStats:monsters.filter(card => card.statsKnown !== true).length,historicalStatistics:historicalStatisticsStatus(),
      unresolvedLegacyRows:manifest.unmatchedLegacyRows || [],
      restrictedNamesNotInCatalogue:manifest.restrictedNamesNotInRetainedCatalogue || [],
      aliases:Object.keys(manifest.aliases || {}).length,error:lastError,officialMetadataCertified:false,
      sourceVersion:manifest.sourceVersion||null,retrievalMode:manifest.retrievalMode||'EMBEDDED_BUILD',
      activeCatalogueFingerprint:fingerprint,baseCatalogueFingerprint:baseFingerprint,runtimeActive:!!runtime,
      runtimeCheckedAt:runtime?.checkedAt||null,restore:clone(restoreStatus),storage:W.YGOUpdateStore?.status?.()||{available:false,durable:false,status:'UNAVAILABLE'}};
  }

  function apply() {
    if (applying) return status();
    const catalog = Array.isArray(W.CARD_CATALOG) ? W.CARD_CATALOG : [];
    if (!rawById.size || catalog.length !== expectedCount || catalog.some(card=>!rawById.has(Number(card.id)))) return status();
    applying = true;
    const changed = appliedArray !== catalog;
    try {
      for (const card of catalog) enrich(card);
      byId = new Map(catalog.map(card => [Number(card.id),card]));
      indexNames();
      for (const zone of ['main','extra','side']) for (const card of W.deckState?.[zone] || []) enrich(card);
      appliedArray = catalog;
    } finally { applying = false; }
    if (changed) W.dispatchEvent(new CustomEvent('ygo-catalog-updated',{detail:status()}));
    return status();
  }

  let migration;
  async function migrateCache() {
    if (migration) return migration;
    migration = (async () => {
      if (!baseFingerprint || typeof W.openYGOCardDB !== 'function') return;
      const db = await W.openYGOCardDB();
      const previous = await new Promise((resolve,reject) => {
        const tx = db.transaction('meta','readonly'), request = tx.objectStore('meta').get('catalogue-build-hash');
        request.onsuccess = () => resolve(request.result?.value || null); request.onerror = () => reject(request.error);
      });
      if (previous !== baseFingerprint) await new Promise((resolve,reject) => {
        const tx = db.transaction(['cards','meta'],'readwrite');
        tx.objectStore('cards').clear();
        tx.objectStore('meta').put({key:'catalogue-build-hash',value:baseFingerprint,sourceCommit:baseManifest.sourceCommit});
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      });
      // The saved-deck and evaluation stores are intentionally untouched.
      db.close();
    })();
    return migration;
  }

  const baseLoad = W.loadOfflineDB;
  if (typeof baseLoad === 'function') W.loadOfflineDB = async function(...args) {
    if(runtime)return W.CARD_CATALOG;
    await migrateCache();
    const result = await baseLoad.apply(this,args);
    apply();
    return result;
  };
  W.YGODataCatalog = Object.freeze({ready,get manifest(){return manifest;},status,apply,canonicalIdentity,resolveName,poolEvidence,auditDeck,
    rawRows,baseSnapshot,runtimeSnapshot,runtimeNativeBinding,historicalBaselineSnapshot,reviewedHistoricalRow,historicalStatisticsEvidence,historicalStatisticsStatus,validateRuntimeSnapshot,
    prepareRuntimePublication,assertRuntimePublication,activateRuntimePublication,discardRuntimePublication,
    installRuntimeSnapshot,rollbackRuntimeSnapshot,restoreRuntimeSnapshot,resetRuntimeSnapshot,profileCompatible,profileCompatibility,
    lookup:id => byId.get(Number(id)) || null,
    // Legacy renderers mutate shared objects (for example race becomes a label).
    // Rules consumers receive a fresh copy restored from the pinned raw row.
    rulesCard:id => {const c=byId.get(Number(id));return c?enrich(clone(c)):null;},
    normalizeName:normalize});

  async function initialize() {
    try {
      await migrateCache();
      const rows = await W.getEmbeddedDB?.();
      if (!Array.isArray(rows) || rows.length !== expectedCount) throw new Error('CATALOGUE_MANIFEST_COUNT_MISMATCH');
      baseRows=freeze(clone(rows));baseById=new Map(baseRows.map(row=>[row[0],row]));
      await bindHistoricalStatistics(baseRows);
      rawById = new Map(baseRows.map(row => [Number(row[0]),row]));
      if (W.__YGO_ENGINE_READY) await W.__YGO_ENGINE_READY;
      if (W.CARD_CATALOG?.length !== expectedCount) await (W.YGOAlpha984?.ensureCatalog984?.() || W.loadOfflineDB?.());
      const report = apply();
      if (!report.loaded) throw new Error('CATALOGUE_HYDRATION_INCOMPLETE');
      await restoreRuntime();
      readyResolve(status());
    } catch (error) { lastError=String(error?.message || error); readyReject(error); }
  }
  initialize();
})();

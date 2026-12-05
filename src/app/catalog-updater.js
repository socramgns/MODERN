/* Immutable Project Ignis CDB transport. Remote card text is data, never code.
 * SQL.js and its WASM are bundled locally; no parser CDN is contacted. */
(() => {
  'use strict';
  const W = window;
  const REPOSITORY = 'https://github.com/ProjectIgnis/BabelCDB.git';
  const API = 'https://api.github.com/repos/ProjectIgnis/BabelCDB/commits/master';
  const RAW = 'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/';
  // First source wins, exactly as tools/update_catalog.py's source priorities.
  const FILES = Object.freeze(['cards.cdb','cards-rush.cdb','cards-skills.cdb','cards-unofficial.cdb','cards-skills-unofficial.cdb']);
  const HASH_ENCODING = 'JSON.stringify/UTF-8';
  const AUTHORITY = 'SECONDARY_TECHNICAL_PROJECT_IGNIS';
  const COMMIT = /^[a-f0-9]{40}$/;
  const HASH = /^[a-f0-9]{64}$/;
  const MAX_SOURCE = 32 * 1024 * 1024, MAX_TOTAL = 64 * 1024 * 1024, MAX_RECORDS = 150000;
  const ROW_SCHEMA = ['id','name','desc','typeBits','attribute','sourceUpdatedAt','source','race','atk','def','packedLevel','setcode','ot','alias','category'];
  const QUERY = `SELECT d.id,t.name,t.desc,d.type,d.attribute,d.race,d.atk,d.def,
    d.level,CAST(d.setcode AS TEXT),d.ot,d.alias,d.category,CAST(d.race AS TEXT)
    FROM datas d JOIN texts t ON t.id=d.id ORDER BY d.id`;
  const INTEGER_COLUMNS = ['id','type','attribute','race','atk','def','level','setcode','ot','alias','category'];
  let sqlPromise = null, pendingCandidate = null;

  const clone = value => JSON.parse(JSON.stringify(value));
  function fail(code, message, status) { const error = new Error(message || code); error.code = code; if (status) error.status = status; throw error; }
  function requireActive(config) { if (config.signal?.aborted) fail('ABORTED','Catalogue update was cancelled'); }
  function integer(value, min, max) { return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max; }
  function sourceURL(commit, file) { return RAW + commit + '/' + file; }
  function errorResult(error, checkedAt) {
    return {status:'error',available:false,checkedAt,sourceRepository:REPOSITORY,
      error:{code:error?.code || (error?.name === 'AbortError' ? 'ABORTED' : 'TRANSPORT_ERROR'),message:String(error?.message || error)}};
  }
  function discoveryFallbackAllowed(error,config) {
    if (config.signal?.aborted) return false;
    if (error?.name === 'TypeError' && !error?.code) return true;
    return error?.code === 'HTTP_ERROR' &&
      (error.status === 403 || error.status === 429 || error.status >= 500 && error.status <= 599);
  }
  function controls(options) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) fail('INVALID_OPTIONS');
    // Injection is deliberately unavailable to imported backups or production
    // options. The test flag must exist before this module is evaluated.
    if (options.test !== undefined && !TEST_MODE) fail('TEST_HOOK_DISABLED');
    const test = options.test || {};
    if (Object.keys(test).some(key => !['fetch','now'].includes(key)) ||
        (test.fetch !== undefined && typeof test.fetch !== 'function') ||
        (test.now !== undefined && typeof test.now !== 'function')) fail('INVALID_TEST_HOOK');
    if (options.fetch !== undefined || options.url !== undefined || options.repository !== undefined || options.sqlFactory !== undefined) fail('UNSAFE_SOURCE_OVERRIDE');
    const fetcher = test.fetch || W.fetch?.bind(W);
    if (typeof fetcher !== 'function') fail('FETCH_UNAVAILABLE');
    const time = test.now ? test.now() : Date.now();
    if (!Number.isFinite(time) || time < 0) fail('INVALID_CHECK_TIME');
    return {fetcher,checkedAt:new Date(time).toISOString(),signal:options.signal,testFetcher:TEST_MODE ? test.fetch : null};
  }
  const TEST_MODE = W.YGO_UPDATE_TEST_MODE === true;

  async function sha256(bytes) {
    if (!W.crypto?.subtle || typeof TextEncoder !== 'function') fail('CRYPTO_UNAVAILABLE');
    return [...new Uint8Array(await W.crypto.subtle.digest('SHA-256',bytes))].map(value => value.toString(16).padStart(2,'0')).join('');
  }

  async function boundedFetch(url, limit, config, json = false) {
    const abort = new AbortController();
    const relay = () => abort.abort(config.signal?.reason);
    if (config.signal?.aborted) relay();
    config.signal?.addEventListener('abort',relay,{once:true});
    const timer = setTimeout(() => abort.abort(),45000);
    try {
      const response = await config.fetcher(url,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
        referrerPolicy:'no-referrer',signal:abort.signal,headers:{Accept:json ? 'application/vnd.github+json' : 'application/octet-stream'}});
      if (!response || !response.ok) fail('HTTP_ERROR','Source request failed (HTTP ' + (response?.status ?? 'unknown') + ')',response?.status);
      if (response.status === 206) fail('INCOMPLETE_DOWNLOAD');
      if ((response.url && response.url !== url) || response.redirected) fail('SOURCE_REDIRECT','Unexpected source redirect');
      const header = response.headers?.get('content-length');
      const declared = header == null ? null : Number(header);
      if (declared !== null && (!Number.isSafeInteger(declared) || declared < 0 || declared > limit)) fail('SOURCE_SIZE_LIMIT');
      let bytes;
      if (response.body?.getReader) {
        const reader = response.body.getReader(), chunks = [];
        let size = 0;
        try {
          while (true) {
            const part = await reader.read();
            if (part.done) break;
            size += part.value.byteLength;
            if (size > limit) { await reader.cancel(); fail('SOURCE_SIZE_LIMIT'); }
            chunks.push(part.value);
          }
        } finally { reader.releaseLock(); }
        bytes = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
      } else {
        bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength > limit) fail('SOURCE_SIZE_LIMIT');
      }
      const encoding = response.headers?.get('content-encoding');
      // CORS exposes Content-Length by default but can hide Content-Encoding;
      // that length may describe compressed bytes rather than this decoded body.
      const identityLength = encoding === 'identity' || (!encoding && response.type !== 'cors');
      if (declared !== null && identityLength && bytes.byteLength !== declared) fail('INCOMPLETE_DOWNLOAD');
      if (!bytes.byteLength) fail('EMPTY_DOWNLOAD');
      requireActive(config);
      return bytes;
    } finally {
      clearTimeout(timer);
      config.signal?.removeEventListener('abort',relay);
    }
  }

  async function catalog() {
    if (!W.YGODataCatalog) fail('CATALOGUE_UNAVAILABLE');
    await W.YGODataCatalog.ready;
    return W.YGODataCatalog;
  }

  async function discover(config) {
    const bytes = await boundedFetch(API,1024 * 1024,config,true);
    let data;
    try { data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
    catch (_) { fail('INVALID_COMMIT_RESPONSE'); }
    if (!data || !COMMIT.test(data.sha || '')) fail('INVALID_SOURCE_COMMIT');
    if (data.url && data.url !== 'https://api.github.com/repos/ProjectIgnis/BabelCDB/commits/' + data.sha) fail('WRONG_SOURCE_REPOSITORY');
    return data.sha;
  }

  async function check(options = {}) {
    let config;
    try {
      config = controls(options);
      const current = await catalog();
      let sourceCommit;
      try { sourceCommit = await discover(config); requireActive(config); }
      catch (error) {
        if (!discoveryFallbackAllowed(error,config)) throw error;
        const result = await prepareDownload(current,null,config,options);
        requireActive(config);
        if (result.status === 'candidate') {
          pendingCandidate = {payload:result.payload,activeHash:current.status().cardsSha256,testFetcher:config.testFetcher};
          return {...result,status:'available',payload:undefined,sourceAPIFailure:{status:error.status||null,code:error.code||error.name},sourceAPI:API};
        }
        return {...result,sourceAPIFailure:{status:error.status||null,code:error.code||error.name},sourceAPI:API};
      }
      const activeCommit = current.status().sourceCommit;
      return {status:sourceCommit === activeCommit ? 'unchanged' : 'available',available:sourceCommit !== activeCommit,
        sourceCommit,sourceVersion:sourceCommit,retrievalMode:'IMMUTABLE_COMMIT',checkedAt:config.checkedAt,sourceRepository:REPOSITORY,sourceAPI:API,
        files:FILES.map(file => ({file,url:sourceURL(sourceCommit,file)}))};
    } catch (error) { return errorResult(error,config?.checkedAt || new Date().toISOString()); }
  }

  async function sqlite() {
    if (sqlPromise) return sqlPromise;
    sqlPromise = (async () => {
      const asset = W.YGO_UPDATE_SQLITE_ASSET;
      if (typeof W.initSqlJs !== 'function' || !asset || asset.version !== '1.14.2' ||
          !HASH.test(asset.sha256 || '') || typeof asset.wasmBase64 !== 'string' ||
          asset.wasmBase64.length > 4 * 1024 * 1024) fail('SQLITE_ASSET_UNAVAILABLE');
      let bytes;
      try { bytes = Uint8Array.from(W.atob(asset.wasmBase64),character => character.charCodeAt(0)); }
      catch (_) { fail('SQLITE_ASSET_INVALID'); }
      if (await sha256(bytes) !== asset.sha256) fail('SQLITE_ASSET_HASH_MISMATCH');
      // SQL.js resolves its filename even when wasmBinary is supplied. Keep
      // that lookup local; a data URL also prevents a network fallback.
      return W.initSqlJs({wasmBinary:bytes,locateFile:filename => {
        if (filename !== 'sql-wasm.wasm') fail('EXTERNAL_PARSER_DISABLED');
        return 'data:application/wasm;base64,' + asset.wasmBase64;
      }});
    })();
    try { return await sqlPromise; }
    catch (error) { sqlPromise = null; throw error; }
  }

  function sqliteHeader(bytes) {
    if (bytes.byteLength < 512 || String.fromCharCode(...bytes.subarray(0,16)) !== 'SQLite format 3\0') fail('INVALID_SQLITE_HEADER');
    const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const encodedPageSize = view.getUint16(16), pageSize = encodedPageSize === 1 ? 65536 : encodedPageSize;
    if (pageSize < 512 || pageSize > 65536 || (pageSize & (pageSize - 1)) || bytes.byteLength % pageSize) fail('INCOMPLETE_SQLITE');
    const pageCount = view.getUint32(28);
    if (!pageCount || pageCount * pageSize !== bytes.byteLength) fail('INCOMPLETE_SQLITE');
  }

  function scalar(db,query) { return db.exec(query)[0]?.values[0]?.[0]; }
  function technicalRecord(row,primary) {
    const [id,name,desc,type,attribute,race,atk,def,level,setcode,ot,alias,category,raceText] = row;
    if (!integer(id,1,0xffffffff) || typeof name !== 'string' || !name.trim() || name.length > 4096 ||
        typeof desc !== 'string' || desc.length > 262144) fail('INVALID_CARD_IDENTITY');
    if (!integer(type,0,0xffffffff) || (primary && !(type & (7 | 0x4000))) || !integer(attribute,0,0xff) ||
        !integer(race,0,Number(0x7fffffffffffffffn)) || !integer(atk,-2,0x7fffffff) || !integer(def,-2,0x7fffffff) ||
        !integer(level,0,0xffffffff) || !integer(ot,0,0xffff) || !integer(alias,0,0xffffffff) ||
        !integer(category,-0x80000000,Number.MAX_SAFE_INTEGER) || !/^(0|[1-9][0-9]{0,18})$/.test(setcode)) fail('INVALID_TECHNICAL_ROW');
    // setcode must not pass through a floating point number. Large race masks
    // are accepted only when the original SQLite integer is exactly retained.
    if (BigInt(setcode) > 0x7fffffffffffffffn || BigInt(race) !== BigInt(raceText)) fail('INEXACT_TECHNICAL_INTEGER');
    if (alias === id) fail('ALIAS_CYCLE');
    return row.slice(0,13);
  }

  function parseSource(SQL,bytes,file) {
    sqliteHeader(bytes);
    let db;
    try {
      db = new SQL.Database(bytes);
      db.run('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;');
      const integrity = db.exec('PRAGMA integrity_check(1)')[0]?.values;
      if (!integrity || integrity.length !== 1 || integrity[0][0] !== 'ok') fail('SQLITE_INTEGRITY_FAILED');
      const tables = db.exec("SELECT name,type FROM sqlite_master WHERE name IN ('datas','texts')")[0]?.values || [];
      if (tables.length !== 2 || tables.some(row => row[1] !== 'table')) fail('INVALID_CDB_SCHEMA');
      const count = scalar(db,'SELECT COUNT(*) FROM datas'), textCount = scalar(db,'SELECT COUNT(*) FROM texts');
      if (!integer(count,1,MAX_RECORDS) || textCount !== count) fail('INVALID_CDB_RECORD_COUNT');
      if (scalar(db,'SELECT COUNT(DISTINCT id) FROM datas') !== count || scalar(db,'SELECT COUNT(DISTINCT id) FROM texts') !== count) fail('DUPLICATE_CDB_ID');
      const invalid = INTEGER_COLUMNS.map(column => 'typeof(' + column + ") <> 'integer'").join(' OR ');
      if (scalar(db,'SELECT COUNT(*) FROM datas WHERE ' + invalid) !== 0 ||
          scalar(db,"SELECT COUNT(*) FROM texts WHERE typeof(id) <> 'integer' OR typeof(name) <> 'text' OR typeof(desc) <> 'text'") !== 0) fail('INVALID_CDB_COLUMN_TYPE');
      const rows = db.exec(QUERY)[0]?.values || [];
      if (rows.length !== count) fail('CDB_IDENTITY_JOIN_MISMATCH');
      const seen = new Set();
      return rows.map(row => {
        const record = technicalRecord(row,file === 'cards.cdb');
        if (seen.has(record[0])) fail('DUPLICATE_CDB_ID');
        seen.add(record[0]);
        return record;
      });
    } catch (error) {
      if (error?.code) throw error;
      fail('INVALID_CDB_SQLITE',String(error?.message || error));
    } finally { db?.close(); }
  }

  function checkAliases(rows) {
    const aliases = Object.fromEntries(rows.filter(row => integer(row[13],1,0xffffffff)).map(row => [String(row[0]),row[13]]));
    for (const key of Object.keys(aliases)) {
      let cursor = Number(key);
      const seen = new Set();
      while (aliases[cursor]) {
        if (seen.has(cursor) || seen.size > 64) fail('ALIAS_CYCLE');
        seen.add(cursor); cursor = aliases[cursor];
      }
    }
    return aliases;
  }

  async function candidate(current,commit,config,downloads,SQL,verification,sourceVersion) {
    const base = current.baseSnapshot(), oldRows = current.rawRows(), previous = current.runtimeSnapshot()?.manifest || base.manifest;
    if (!Array.isArray(oldRows) || !oldRows.length) fail('EMPTY_ACTIVE_CATALOGUE');
    // A restored older runtime can still contain the original NULL statistics.
    // The catalogue has already bound this narrow overlay to its embedded build;
    // neither incoming CDBs nor a runtime manifest can create that authority.
    const historicalStatus = current.historicalStatisticsStatus?.();
    const historicalReview = historicalStatus?.status === 'BUILD_BOUND_EXACT_ID_TYPE_STATISTICS_REVIEW' &&
      historicalStatus.recordCount > 0 ? base.manifest.historicalStatistics : null;
    const retainedHistoricalRow = old => {
      const reviewed = historicalReview && current.reviewedHistoricalRow?.(old[0]);
      if (!Array.isArray(reviewed) || reviewed.length !== 15 || old.length !== 15) return [...old,...Array(15).fill(null)].slice(0,15);
      const fields = new Set([8,9,10]);
      // Keep every known value and the complete original identity. A conflict
      // remains unchanged and is subject to the normal candidate validation.
      if (!old.every((value,index) => fields.has(index) ? value === null || value === reviewed[index] : value === reviewed[index])) return old.slice();
      return reviewed;
    };
    const records = new Map(), sources = [], primary = new Map();
    for (const {file,bytes,sha} of downloads) {
      const parsed = parseSource(SQL,bytes,file);
      sources.push({file,url:sourceURL(commit || 'master',file),sha256:sha,bytes:bytes.byteLength,records:parsed.length,commit,authority:AUTHORITY});
      for (const row of parsed) {
        if (file === 'cards.cdb') primary.set(row[0],row);
        if (!records.has(row[0])) records.set(row[0],{row,file});
      }
    }
    const missing = [], renamed = {}, output = [], retained = new Set();
    const time = Date.parse(config.checkedAt);
    const physical = (row,name,file) => [row[0],name,row[2],row[3],row[4],time,file,row[5],row[6],row[7],row[8],row[9],row[10],row[11],row[12]];
    for (const old of oldRows) {
      if (!Array.isArray(old) || !integer(old[0],1,0xffffffff) || retained.has(old[0])) fail('INVALID_ACTIVE_CATALOGUE');
      retained.add(old[0]);
      const found = records.get(old[0]);
      if (found) {
        output.push(physical(found.row,old[1],found.file));
        if (found.row[1] !== old[1]) renamed[old[0]] = {canonicalName:found.row[1],legacyNames:[old[1]],source:found.file,passcodeMatched:true};
      } else {
        output.push(retainedHistoricalRow(old));
        missing.push({id:old[0],name:old[1],source:old[6],reason:'PASSCODE_NOT_IN_PINNED_BABELCDB_SNAPSHOT'});
      }
    }
    const additions = new Map((previous.addedPrimarySourceMatches || []).map(entry => [Number(entry.id),clone(entry)]));
    for (const id of [...primary.keys()].sort((a,b) => a-b)) {
      if (retained.has(id)) continue;
      const row = primary.get(id);
      output.push(physical(row,row[1],'cards.cdb')); retained.add(id);
      additions.set(id,{id,name:row[1],source:'cards.cdb',firstSourceCommit:commit,firstSourceVersion:sourceVersion,reason:'EXACT_PASSCODE_FROM_PINNED_PRIMARY_TECHNICAL_SOURCE'});
    }
    const aliases = checkAliases(output), sourceFamilies = {};
    for (const row of output) sourceFamilies[row[6]] = (sourceFamilies[row[6]] || 0) + 1;
    const unknownMonsterIds = output.filter(row => (Number(row[3]) & 1) && !(Number.isFinite(row[8]) && Number.isFinite(row[9]))).map(row => row[0]);
    const manifest = {...clone(previous),schemaVersion:2,rowSchema:ROW_SCHEMA.slice(),sourceRepository:REPOSITORY,sourceCommit:commit,
      retrievedAt:config.checkedAt,hashEncoding:HASH_ENCODING,retrievalMode:commit ? 'IMMUTABLE_COMMIT' : 'RAW_BRANCH_DOUBLE_READ',sourceVersion,
      cataloguePolicy:'RETAIN_ORIGINAL_PASSCODES_AND_INCLUDE_PINNED_PRIMARY_TECHNICAL_SOURCE',
      cardCount:output.length,matchedSourceCount:output.length-missing.length,unknownSourceCount:missing.length,
      unknownMonsterCount:unknownMonsterIds.length,unknownMonsterIds,metadataAuthority:'SECONDARY_TECHNICAL_PROJECT_IGNIS_NOT_OFFICIAL_RULING_CERTIFICATION',
      cardsSha256:await sha256(new TextEncoder().encode(JSON.stringify(output))),sources,sourceFamilies,canonicalNames:renamed,aliases,
      unmatchedLegacyRows:missing,addedPrimarySourceMatches:[...additions.values()].sort((a,b) => a.id-b.id),
      primarySourceCoverage:{source:'cards.cdb',sourceCommit:commit,recordCount:primary.size,representedPasscodes:primary.size,
        missingPasscodes:[],completeTechnicalSnapshot:true,officialAvailabilityVerified:false,
        scope:'PINNED_SECONDARY_TECHNICAL_PASSCODES_INCLUDING_ALTERNATIVE_IDENTITIES'}};
    if (historicalReview) manifest.historicalStatistics = clone(historicalReview);
    else delete manifest.historicalStatistics;
    // Historical restricted-name diagnostics are not a source of runtime card
    // identity. Keep the reviewed baseline notes; additions above are ID based.
    const payload = {schema:'ygo-runtime-catalogue/v1',hashEncoding:HASH_ENCODING,sourceCommit:commit,sourceVersion,
      retrievalMode:manifest.retrievalMode,verification,checkedAt:config.checkedAt,rows:output,manifest};
    const validated = await current.validateRuntimeSnapshot(payload);
    if (!validated?.pass) fail('CANDIDATE_VALIDATION_FAILED',JSON.stringify(validated?.errors || validated?.status || 'Invalid candidate'));
    return payload;
  }

  const inventory = sources => sources.map(source => [source.file,source.sha256]).sort((a,b) => a[0].localeCompare(b[0],'en'));
  async function prepareDownload(current,commit,config,options) {
      if (commit !== null && (typeof commit !== 'string' || !COMMIT.test(commit))) fail('INVALID_SOURCE_COMMIT');
      if (commit !== null && commit === current.status().sourceCommit && options.force !== true) return {status:'unchanged',available:false,
        sourceCommit:commit,sourceVersion:commit,retrievalMode:'IMMUTABLE_COMMIT',checkedAt:config.checkedAt,sourceRepository:REPOSITORY};
      const prior = current.runtimeSnapshot()?.manifest || current.baseSnapshot().manifest;
      const expected = new Map((commit !== null && prior.sourceCommit === commit ? prior.sources || [] : []).map(source => [source.file,source]));
      const downloads = [];
      let total = 0;
      // Serial downloads bound memory and permit immediate cancellation; no
      // publication or persistent write occurs until the caller installs.
      for (const file of FILES) {
        const bytes = await boundedFetch(sourceURL(commit || 'master',file),MAX_SOURCE,config);
        total += bytes.byteLength;
        if (total > MAX_TOTAL) fail('TOTAL_SOURCE_SIZE_LIMIT');
        sqliteHeader(bytes);
        const sha = await sha256(bytes); requireActive(config);
        const receipt = expected.get(file);
        if (receipt && (receipt.sha256 !== sha || receipt.bytes !== bytes.byteLength)) fail('SOURCE_RECEIPT_MISMATCH',file + ' does not match the saved immutable source receipt');
        downloads.push({file,bytes,sha});
      }
      const firstHashes = inventory(downloads.map(source => ({file:source.file,sha256:source.sha})));
      let verification = {rounds:1}, sourceVersion = commit;
      if (commit === null) {
        const second = [];
        for (const file of FILES) {
          const bytes = await boundedFetch(sourceURL('master',file),MAX_SOURCE,config);
          sqliteHeader(bytes);
          second.push({file,sha256:await sha256(bytes)});
          requireActive(config);
        }
        const secondHashes = inventory(second);
        if (JSON.stringify(firstHashes) !== JSON.stringify(secondHashes)) fail('SOURCE_CHANGED_DURING_DOWNLOAD','The raw branch changed between complete reads');
        verification = {rounds:2,firstHashes,secondHashes};
        sourceVersion = 'sha256:' + await sha256(new TextEncoder().encode(JSON.stringify(firstHashes)));
        requireActive(config);
        if (options.sourceVersion && options.sourceVersion !== sourceVersion) fail('SOURCE_CHANGED_SINCE_CHECK','The source inventory differs from the checked candidate');
        const priorVersion = prior.sources?.length === FILES.length ? 'sha256:' + await sha256(new TextEncoder().encode(JSON.stringify(inventory(prior.sources)))) : null;
        requireActive(config);
        if (sourceVersion === priorVersion && options.force !== true) return {status:'unchanged',available:false,sourceCommit:null,
          sourceVersion,retrievalMode:'RAW_BRANCH_DOUBLE_READ',verification,checkedAt:config.checkedAt,sourceRepository:REPOSITORY};
      }
      const SQL = await sqlite();
      requireActive(config);
      const payload = await candidate(current,commit,config,downloads,SQL,verification,sourceVersion);
      requireActive(config);
      return {status:'candidate',available:true,payload,sourceCommit:commit,sourceVersion,retrievalMode:payload.retrievalMode,
        checkedAt:config.checkedAt,sourceRepository:REPOSITORY};
  }

  async function download(options = {}) {
    let config;
    try {
      config = controls(options);
      const current = await catalog();
      let commit = options.sourceCommit;
      if (commit === undefined) {
        try { commit = await discover(config); }
        catch (error) { if (!discoveryFallbackAllowed(error,config)) throw error; commit = null; }
      }
      // A cached candidate is still a download result. Cancellation must be
      // checked before returning its payload, including after catalog.ready.
      requireActive(config);
      if (commit === null && options.force !== true && pendingCandidate && pendingCandidate.activeHash === current.status().cardsSha256 &&
          pendingCandidate.testFetcher === config.testFetcher && Date.parse(config.checkedAt) >= Date.parse(pendingCandidate.payload.checkedAt) &&
          Date.parse(config.checkedAt)-Date.parse(pendingCandidate.payload.checkedAt) < 300000 &&
          (!options.sourceVersion || options.sourceVersion === pendingCandidate.payload.sourceVersion)) {
        const payload = clone(pendingCandidate.payload);
        return {status:'candidate',available:true,payload,sourceCommit:null,sourceVersion:payload.sourceVersion,
          retrievalMode:payload.retrievalMode,checkedAt:payload.checkedAt,sourceRepository:REPOSITORY};
      }
      const result = await prepareDownload(current,commit,config,options);
      requireActive(config);
      return result;
    } catch (error) { return errorResult(error,config?.checkedAt || new Date().toISOString()); }
  }

  function capabilities() {
    const asset = W.YGO_UPDATE_SQLITE_ASSET;
    const parser = typeof W.initSqlJs === 'function' && asset?.version === '1.14.2' && HASH.test(asset?.sha256 || '') && !!asset?.wasmBase64;
    const crypto = !!W.crypto?.subtle;
    return {available:parser && crypto && typeof W.fetch === 'function',parser:parser ? 'SQL.js 1.14.2 / embedded WASM' : 'unavailable',
      embeddedWasm:parser,crypto,sourceRepository:REPOSITORY,sourceAPI:API,files:FILES.slice(),
      sourceAuthority:AUTHORITY,canInstall:false,hashEncoding:HASH_ENCODING,testHooks:TEST_MODE};
  }
  W.YGOCatalogUpdater = Object.freeze({check,download,capabilities});
})();

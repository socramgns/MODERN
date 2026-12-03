"""Recheck saved secondary Rush flag/rule sources without executing source code.

Returns the embedding asset. No network, repository writes or rule-date claims.
The browser independently checks document hashes and current catalogue tuples.
"""
from pathlib import Path
import hashlib
import json
import re
import sqlite3

ROLE = 'SECONDARY_TECHNICAL_RULE_AND_METADATA_SNAPSHOT'
PINS = {
    'data-manager.h': ('edo9300/edopro', 'e34c0b9566c7d2ce0c28ca59bb434bf99458746b', 'gframe/data_manager.h', '72faca060ca701729afa5d3bccf71f65fbdf1fc8538016f259b351c9dd20cdb1', 7632),
    'deck-manager.cpp': ('edo9300/edopro', 'e34c0b9566c7d2ce0c28ca59bb434bf99458746b', 'gframe/deck_manager.cpp', '80034e77b93ece12eeb59ae638abe39108e367c3162206c0fe81f2b64e0a308c', 20293),
    'proc_rush.lua': ('ProjectIgnis/CardScripts', '915c6ff63518a04e18d16ee45962d75a8c8be264', 'proc_rush.lua', 'd2117b8745f9154f93bc45f59b620982081d428eaa5e430bc90f945fcf4a5e64', 18369),
}
RUSH_SHA = '3aa1263985e5f3cee74e3439977eb330b65e55a9ab1c4746a163d85cb772ecc9'
ROWS_SHA = '7703b41e1ab7cd454ffb29b4d81024e94d893b11f7c078e152c22c72a94779a2'
RUSH_COMMIT = 'ae5dedb957c2c48ab86554fee08a0fca73d8b1cf'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def unique_object(pairs):
    out = {}
    for key, value in pairs:
        if key in out or key in {'__proto__', 'constructor', 'prototype'}:
            raise ValueError('LEGEND_DUPLICATE_OR_RESERVED_JSON_KEY')
        out[key] = value
    return out


def require(condition, code):
    if not condition:
        raise ValueError(code)


def canonical(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()


def load_evidence(root=None):
    root = Path(root) if root is not None else Path(__file__).resolve().parents[5]
    directory = root / 'src/data/review/revision27/format-sources'
    raw = (directory / 'rush-legend-evidence.json').read_bytes()
    require(len(raw) <= 1024 * 1024, 'LEGEND_ASSET_SIZE')
    asset = json.loads(raw, object_pairs_hook=unique_object)
    require(asset['schema'] == 'ygo-rush-legend-evidence/v1' and asset['authority'] == ROLE, 'LEGEND_ASSET_SCHEMA')
    require(asset['reviewedAt'] == '2026-12-02' and asset['supportedFormat'] == 'rush', 'LEGEND_ASSET_SCOPE')
    for flag in ['effectiveDateVerified', 'officialAvailabilityVerified', 'officialRuleCertified', 'historicalApplicabilityVerified', 'competitiveCertified']:
        require(asset[flag] is False, 'LEGEND_CERTIFICATION_INVALID')
    require(asset['effectiveDate'] is None and asset['criteriaClosed'] == [], 'LEGEND_DATE_OR_CRITERIA_CLAIM')
    require(asset['scopeBits'] == {'rush': 512, 'legend': 1024} and asset['limits'] == {'monster': 1, 'spell': 1, 'trap': 1}, 'LEGEND_RULE_CONTRACT')
    require(len(asset['sources']) == 3 and len({s['sourceId'] for s in asset['sources']}) == 3, 'LEGEND_SOURCE_SET')
    for source in asset['sources']:
        require(source['sourceId'] in PINS, 'LEGEND_SOURCE_UNKNOWN')
        repository, commit, path, expected_hash, size = PINS[source['sourceId']]
        saved = (directory / source['sourceId']).read_bytes()
        require(source['repository'] == repository and source['commit'] == commit and source['path'] == path, 'LEGEND_DOCUMENT_PROVENANCE')
        require(source['url'] == f'https://raw.githubusercontent.com/{repository}/{commit}/{path}', 'LEGEND_DOCUMENT_URL')
        require(source['sha256'] == expected_hash == digest(saved) and source['bytes'] == size == len(saved), 'LEGEND_DOCUMENT_HASH')
        require(source['rawText'].encode() == saved, 'LEGEND_DOCUMENT_EMBEDDING')
    source = asset['rushSource']
    require(source['file'] == 'cards-rush.cdb' and source['commit'] == RUSH_COMMIT and source['sha256'] == RUSH_SHA, 'LEGEND_CDB_PROVENANCE')
    require(source['url'] == f'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/{RUSH_COMMIT}/cards-rush.cdb', 'LEGEND_CDB_URL')
    cdb = (directory / 'source-cards-rush.cdb').read_bytes()
    require(cdb.startswith(b'SQLite format 3\0') and digest(cdb) == RUSH_SHA and len(cdb) == source['bytes'] == 1490944, 'LEGEND_CDB_HASH')
    with sqlite3.connect(':memory:') as database:
        database.deserialize(cdb)
        database.execute('PRAGMA query_only=ON')
        database.execute('PRAGMA trusted_schema=OFF')
        require(database.execute('PRAGMA quick_check').fetchall() == [('ok',)], 'LEGEND_CDB_QUICK_CHECK')
        data = database.execute('SELECT id,type,ot FROM datas').fetchall()
    require(len(data) == source['records'] == 3586 and len({r[0] for r in data}) == len(data), 'LEGEND_CDB_RECORDS')
    rows = asset['rows']
    require(len(rows) == 1200 and digest(canonical(rows)) == asset['catalogueRushRowsSha256'] == ROWS_SHA, 'LEGEND_RETAINED_ROWS_HASH')
    indexed = {r[0]: r for r in data}
    require(all(len(r) == 4 and type(r[0]) is int and type(r[1]) is int and type(r[2]) is int and r[0] > 0 and r[1] > 0 and r[2] & 512 and r[3] == 'cards-rush.cdb' and indexed.get(r[0]) == tuple(r[:3]) for r in rows), 'LEGEND_RETAINED_ROWS_CDB_MATCH')
    require(rows == sorted(rows, key=lambda r: r[0]) and len({r[0] for r in rows}) == len(rows), 'LEGEND_RETAINED_ROWS_ORDER')
    lua = next(s['rawText'] for s in asset['sources'] if s['sourceId'] == 'proc_rush.lua')
    matched = re.search(r'local LEGEND_LIST=\{([^}]+)\}', lua)
    require(matched is not None, 'LEGEND_LUA_LIST_MISSING')
    ids = [int(value) for value in matched[1].replace('\n', '').split(',') if value.strip()]
    require(len(ids) == len(set(ids)) == 137 and ids == asset['referenceLegendIds'], 'LEGEND_LUA_REFERENCE')
    legends = [r[0] for r in rows if r[2] & 1024]
    require(len(legends) == 43 and legends == asset['legendIds'] and set(legends) <= set(ids), 'LEGEND_FLAG_REFERENCE')
    return asset


if __name__ == '__main__':
    value = load_evidence()
    print(json.dumps({'pass': True, 'rows': len(value['rows']), 'legendCards': len(value['legendIds']), 'authority': value['authority'], 'officiallyCertified': False}))

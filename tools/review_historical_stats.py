#!/usr/bin/env python3
"""Validate a frozen exact-ID historical statistics review and apply it in memory.

This tool performs no network access, passcode/name migration, availability or
rules promotion. Original SQLite bytes are rehashed and queried as data only.
The CLI validates; callers decide where a reviewed catalogue copy is written.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import math
from pathlib import Path
import re
import sqlite3
import subprocess

ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = Path('src/data/review/revision27')
BASELINE_SHA256 = 'cc265022039bba09fc31e8e3a48afb0030e5a81cab0c30c386843fcd75e1cba6'
TARGETS_SHA256 = '691a20555278b90d9b6a316d210fdd8b8e8abe51993ec696d3587598ef2755d8'
REVIEWED_CATALOGUE_SHA256 = '0c7f05ccd033ab94186b62f909605a66bed0209ebffcef33da51b161a434f78f'
BASELINE_RUNTIME_SHA256 = '34374aa25cc8be0ac7d4027d7182704b0b5439db721621d74fb83cb60811f15f'
REVIEWED_RUNTIME_SHA256 = '4a7d53760217f22f47eb2dfcb0a1cb4c9087572f1b1214c16667cf368c5ab323'
CATALOGUE_HASH_ENCODING = 'PYTHON_JSON_COMPACT/UTF-8'
RUNTIME_HASH_ENCODING = 'JSON.stringify/UTF-8'
REVIEW_SHA256 = 'f7fa0c55f72bccb808bb4439d5b4416da31a74574996b28a6e917b0e36bbbe9b'
SCHEMA = 'ygo-reviewed-historical-statistics/v1'
REVIEW_SCHEMA = 'ygo-exact-id-historical-statistics-decision/v1'
AUTHORITY = 'SECONDARY_HISTORICAL_TECHNICAL_DATABASE'
FIELDS = ((8, 'atk'), (9, 'defOrLinkMarkers'), (10, 'packedLevel'))
MAX_SOURCE_BYTES = 32 * 1024 * 1024
# Code pins are independent of imported receipt and review claims.
SOURCE_PINS = (
 ('historical-cdb-00','c7ed7e2925e16fed63278367e6f9a60d984443e8','prerelease-phhy.cdb','b0adc63ad21556b16fb903288e9da7908e3f7fc0bece35b4f05bd54653b9876b','af3cdf8cacd98e1b0898bf05d30f1b0da8346312',69632,'source/00-c7ed7e2925e16fed63278367e6f9a60d984443e8-prerelease-phhy.cdb'),
 ('historical-cdb-01','c773a78ec6882c6c3671bccd8426292c652834ad','cards-unofficial.cdb','fdab28207baf364223b66b96e0609aaacba0363f467c65340a9091b34a357b31','d115c17f86bd7cd4e46cc3516e3940d6ebb2736a',2093056,'source/01-c773a78ec6882c6c3671bccd8426292c652834ad-cards-unofficial.cdb'),
 ('historical-cdb-02','2c3b5efcac848d6fa066ed39198c1faebf7fa059','cards-unofficial.cdb','75d84e3a8fa2af69144e7132294c4a597a109cf46284b56480dad293c1f6d6d8','bb5ac8c4072fbd1937b7c421b856345d98fc8d96',2027520,'source/02-2c3b5efcac848d6fa066ed39198c1faebf7fa059-cards-unofficial.cdb'),
 ('historical-cdb-03','86b6b8c8709654df615d6cbf4303909f2068e763','expansions/cards-anime-vg-manga.cdb','5257d21a026e48595f4b37b1563817373d30a1cc2b81d7925e758f3c14ec5bea','0099de2c35de4560d45497f188f2b8215fe64878',2200576,'source/03-86b6b8c8709654df615d6cbf4303909f2068e763-cards-anime-vg-manga.cdb'),
 ('historical-cdb-04','86b6b8c8709654df615d6cbf4303909f2068e763','expansions/unreleased.cdb','ba892d028a3927f15bad58c1602ad8a1ecee2e2f1d80aa7f8a709ea4bda2aed1','6d131113822bc517893c74089d13f3fa50c9888f',8192,'source/04-86b6b8c8709654df615d6cbf4303909f2068e763-unreleased.cdb'),
 ('historical-cdb-05','86b6b8c8709654df615d6cbf4303909f2068e763','expansions/prerelease.cdb','3dac2e8ae568897435bb2735db8c7fa75929613f11ef746fa93d08a4b9bd19e7','041c487a414b813aab74c2b10938c7277012c915',69632,'source/05-86b6b8c8709654df615d6cbf4303909f2068e763-prerelease.cdb'),
 ('historical-cdb-06','3867a6dc5547651e3838b1cabbeda471a3ed46f7','expansions/cards-anime-vg-manga.cdb','5257d21a026e48595f4b37b1563817373d30a1cc2b81d7925e758f3c14ec5bea','0099de2c35de4560d45497f188f2b8215fe64878',2200576,'source/06-3867a6dc5547651e3838b1cabbeda471a3ed46f7-cards-anime-vg-manga.cdb'),
)


def require(condition, code):
    if not condition:
        raise ValueError(code)


def encode(value):
    """Original compact Python JSON bytes, preserving integer decimal spelling.

    This is the shipped source encoding, not JavaScript JSON.stringify. Large
    exact binary integers can have a different shortest decimal spelling in JS.
    """
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode('utf-8')


def digest(value):
    return hashlib.sha256(value).hexdigest()


def runtime_digest(value):
    """Hash the actual browser representation using Node's JSON.stringify.

    Only this fixed program is executed. Catalogue data travels through stdin
    and JSON.parse, never through JavaScript source interpolation or eval.
    """
    script = ("const fs=require('node:fs'),crypto=require('node:crypto');"
              "const value=JSON.parse(fs.readFileSync(0,'utf8'));"
              "process.stdout.write(crypto.createHash('sha256')"
              ".update(JSON.stringify(value),'utf8').digest('hex'));")
    try:
        result = subprocess.run(['node', '-e', script], input=encode(value),
                                capture_output=True, check=True, timeout=30)
    except (OSError, subprocess.SubprocessError) as exc:
        raise ValueError('HISTORICAL_RUNTIME_ENCODING_VERIFICATION_FAILED') from exc
    require(re.fullmatch(rb'[0-9a-f]{64}', result.stdout) is not None,
            'HISTORICAL_RUNTIME_HASH_INVALID')
    return result.stdout.decode('ascii')


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result and key not in {'__proto__','prototype','constructor'}, 'DUPLICATE_OR_RESERVED_JSON_KEY')
        result[key] = value
    return result


def read_json(path):
    raw = Path(path).read_bytes()
    require(len(raw) <= MAX_SOURCE_BYTES, 'REVIEW_JSON_SIZE_LIMIT')
    return json.loads(raw, object_pairs_hook=unique_object,
                      parse_constant=lambda _: (_ for _ in ()).throw(ValueError('NONFINITE_JSON')))


def integer(value):
    return type(value) is int


def finite(value):
    return type(value) in (int, float) and math.isfinite(value)


def valid_stat(value, index, type_bits):
    maximum = 0xffffffff if index == 10 else 0x7fffffff
    minimum = 0 if index == 10 or index == 9 and type_bits & 0x4000000 else -2
    return integer(value) and minimum <= value <= maximum


def _targets(root):
    path = Path(root) / DIRECTORY / 'historical-statistics-original-targets.json'
    raw = path.read_bytes()
    require(digest(raw) == TARGETS_SHA256, 'ORIGINAL_TARGET_BYTES_MISMATCH')
    rows = read_json(path)
    require(isinstance(rows,list) and len(rows)==51, 'ORIGINAL_TARGET_COUNT_MISMATCH')
    ids = []
    for row in rows:
        require(isinstance(row,list) and len(row)==15 and integer(row[0]) and row[0]>0, 'ORIGINAL_TARGET_ROW_INVALID')
        require(integer(row[3]) and row[3] & 1 and isinstance(row[1],str) and row[1], 'ORIGINAL_TARGET_IDENTITY_INVALID')
        require(all(row[index] is None for index,_ in FIELDS), 'ORIGINAL_TARGET_EXPECTED_NULL_STATS')
        ids.append(row[0])
    require(ids==sorted(ids) and len(set(ids))==len(ids), 'ORIGINAL_TARGET_ORDER_OR_DUPLICATES')
    return rows


def _source_metadata(pin):
    source_id,commit,path,sha,blob,size,_ = pin
    return {'sourceId':source_id,'commit':commit,'path':path,
            'url':f'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/{commit}/{path}',
            'sha256':sha,'gitBlob':blob,'bytes':size}


def _read_sources(root,targets):
    directory = Path(root) / DIRECTORY
    receipt = read_json(directory/'historical-statistics-source-receipts.json')
    require(receipt.get('schema')=='ygo-historical-statistics-original-source-receipts/v1'
            and receipt.get('sourceRole')==AUTHORITY and receipt.get('storedReceiptDoesNotReauthenticateOrigin') is True,
            'HISTORICAL_SOURCE_RECEIPT_INVALID')
    supplied = receipt.get('sources')
    require(isinstance(supplied,list) and len(supplied)==len(SOURCE_PINS), 'HISTORICAL_SOURCE_COUNT_MISMATCH')
    target_map = {row[0]:row for row in targets}
    matches = {card_id:[] for card_id in target_map}
    audit = []
    ordered_ids = list(target_map)
    placeholders=','.join('?' for _ in ordered_ids)
    for pin,source in zip(SOURCE_PINS,supplied):
        metadata = _source_metadata(pin)
        require(isinstance(source,dict) and all(source.get(k)==v for k,v in metadata.items())
                and source.get('storedFile')==pin[6] and source.get('httpStatus')==200
                and source.get('tlsValidationDisabled') is False, 'HISTORICAL_SOURCE_PIN_MISMATCH')
        path = directory/pin[6]
        require(path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(directory.resolve()), 'HISTORICAL_SOURCE_PATH_INVALID')
        raw = path.read_bytes()
        require(len(raw)==metadata['bytes'] and len(raw)<=MAX_SOURCE_BYTES
                and digest(raw)==metadata['sha256'], 'HISTORICAL_SOURCE_BYTES_MISMATCH')
        require(hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==metadata['gitBlob'], 'HISTORICAL_GIT_BLOB_MISMATCH')
        require(raw.startswith(b'SQLite format 3\0'), 'HISTORICAL_SQLITE_REQUIRED')
        with sqlite3.connect(':memory:') as db:
            db.deserialize(raw)
            db.execute('PRAGMA query_only=ON')
            db.execute('PRAGMA trusted_schema=OFF')
            require(db.execute('PRAGMA quick_check').fetchall()==[('ok',)], 'HISTORICAL_SQLITE_INTEGRITY')
            tables=dict(db.execute("SELECT name,type FROM sqlite_schema WHERE name IN ('datas','texts')"))
            require(tables=={'datas':'table','texts':'table'}, 'HISTORICAL_TABLES_REQUIRED')
            records=db.execute('SELECT d.id,d.type,d.atk,d.def,d.level,t.name FROM datas d LEFT JOIN texts t ON t.id=d.id WHERE d.id IN ('+placeholders+') ORDER BY d.id',ordered_ids).fetchall()
            invalid_outside=db.execute('SELECT d.id,d.type,t.name FROM datas d LEFT JOIN texts t ON t.id=d.id WHERE d.id NOT IN ('+placeholders+") AND (d.id<=0 OR d.type<=0 OR t.name IS NULL OR trim(t.name)='') ORDER BY d.id",ordered_ids).fetchall()
            source_count=db.execute('SELECT count(*) FROM datas').fetchone()[0]
        seen=set()
        for card_id,bits,atk,defense,packed,name in records:
            require(integer(card_id) and card_id in target_map and card_id not in seen, 'HISTORICAL_TARGET_ID_DUPLICATE_OR_INVALID')
            require(integer(bits) and bits>0 and isinstance(name,str) and bool(name.strip()), 'HISTORICAL_TARGET_TYPE_OR_NAME_INVALID')
            seen.add(card_id)
            original=target_map[card_id]
            values={'atk':atk,'defOrLinkMarkers':defense,'packedLevel':packed}
            type_match=bits==original[3]
            conflicts=[field for index,field in FIELDS if finite(original[index]) and values[field] is not None and values[field]!=original[index]]
            supported=type_match and not conflicts and all(valid_stat(values[field],index,bits) for index,field in FIELDS)
            matches[card_id].append({'sourceId':metadata['sourceId'],'typeBits':bits,'historicalName':name,'statistics':values,
                                     'typeMatchesExactly':type_match,'knownFieldConflicts':conflicts,'supportedMissingStatistics':supported})
        audit.append({'sourceId':metadata['sourceId'],'recordsInDatabase':source_count,'targetRows':len(records),
                      'outsideScopeInvalidRows':len(invalid_outside),'outsideScopeInvalidRowDeclarations':[list(row) for row in invalid_outside],
                      'sqliteQuickCheck':'ok','sha256Verified':True,'gitBlobVerified':True,'fixedQueryScope':'ONLY_51_ORIGINAL_PASSCODES_NO_NAME_JOIN'})
    return [_source_metadata(pin) for pin in SOURCE_PINS],matches,audit


def _recompute_review(root=ROOT):
    targets=_targets(root)
    sources,matches,audit=_read_sources(root,targets)
    records=[];excluded=[]
    for original in targets:
        card_id=original[0];found=matches[card_id]
        supported=[m for m in found if m['supportedMissingStatistics']]
        variants={tuple(m['statistics'][field] for _,field in FIELDS) for m in supported}
        if len(variants)!=1:
            excluded.append({'id':card_id,'name':original[1],'typeBits':original[3],
                             'disposition':'CONFLICTING_HISTORICAL_VALUES_PRESERVE_UNKNOWN' if len(variants)>1 else 'EXACT_TYPE_EVIDENCE_UNAVAILABLE_PRESERVE_UNKNOWN',
                             'originalStatistics':{field:original[index] for index,field in FIELDS},'sourceMatches':found,
                             'changesApplied':False,'officialIdentityCertified':False})
            continue
        values=dict(zip((field for _,field in FIELDS),next(iter(variants))))
        patches=[{'index':index,'field':field,'from':original[index],'to':values[field]} for index,field in FIELDS if not finite(original[index])]
        records.append({'id':card_id,'name':original[1],'typeBits':original[3],
                        'originalRowSha256':digest(encode(original)),
                        'originalStatistics':{field:original[index] for index,field in FIELDS},'statistics':values,
                        'patchedFields':patches,'sourceIds':[m['sourceId'] for m in supported]})
    require(len(records)==48 and sum(len(r['patchedFields']) for r in records)==144
            and [r['id'] for r in excluded]==[100000620,101111010,101111011], 'HISTORICAL_RECOMPUTED_REVIEW_COUNT_MISMATCH')
    foreign=[tuple(x) for entry in audit for x in entry['outsideScopeInvalidRowDeclarations']]
    require(len(foreign)==20 and len(set(foreign))==11,'HISTORICAL_FOREIGN_SCOPE_AUDIT_MISMATCH')
    body={'schema':REVIEW_SCHEMA,'catalogueHashEncoding':CATALOGUE_HASH_ENCODING,
          'baselineCatalogueSha256':BASELINE_SHA256,'reviewedCatalogueSha256':REVIEWED_CATALOGUE_SHA256,
          'runtimeHashEncoding':RUNTIME_HASH_ENCODING,'baselineRuntimeSha256':BASELINE_RUNTIME_SHA256,
          'reviewedRuntimeSha256':REVIEWED_RUNTIME_SHA256,'originalTargetsSha256':TARGETS_SHA256,
          'authority':AUTHORITY,'reviewer':{'kind':'AUTOMATED_EXACT_ID_SOURCE_REVIEW','name':'Codex technical evidence review',
                                        'humanReviewClaimed':False,'decision':'APPLY_ONLY_UNAMBIGUOUS_MISSING_STATISTICS_WITH_EXACT_FULL_TYPE'},
          'sources':sources,'records':records,'excludedRecords':excluded,'sourceAudits':audit,
          'recordCount':48,'patchedFieldCount':144,'examinedOriginalIds':51,
          'scope':'ORIGINAL_PASSCODE_AND_FULL_TYPE_MISSING_STATS_ONLY_NOT_SOURCE_MATCH_IDENTITY_OR_RULES',
          'statisticsOnly':True,'officialIdentityCertified':False,'officialAvailabilityVerified':False,
          'sourceMatchingPromoted':False,'automaticRuleImplementation':False,'criteriaClosed':[],
          'limitations':['Historical technical values are not official current card identity, availability or effects.',
                         'Twenty invalid row observations outside the 51 queried IDs are not imported; all scoped target records are validated.',
                         'One conflicting statistic history and two full-type mismatches preserve all original unknown fields.',
                         'Source-byte hashes retain Python integer decimal spelling; runtime hashes use actual JSON.stringify and do not certify source identity.',
                         'A review author is explicitly automated; no human review or certification is claimed.']}
    return body


def load_review(root=ROOT):
    """Recheck immutable original bytes and every decision before returning it."""
    saved=read_json(Path(root)/DIRECTORY/'historical-statistics-review.json')
    require(isinstance(saved,dict) and saved.get('reviewSha256')==REVIEW_SHA256,'HISTORICAL_REVIEW_PIN_MISMATCH')
    body={k:v for k,v in saved.items() if k!='reviewSha256'}
    require(digest(encode(body))==REVIEW_SHA256,'HISTORICAL_REVIEW_CONTENT_MISMATCH')
    require(body==_recompute_review(root),'HISTORICAL_REVIEW_RECOMPUTATION_MISMATCH')
    return copy.deepcopy(saved)


def _checked_review(review,root=ROOT):
    actual=load_review(root)
    require(review is None or review==actual,'HISTORICAL_REVIEW_CALLER_MISMATCH')
    return actual


def _validated_rows(rows):
    require(isinstance(rows,list) and len(rows)<=100000,'HISTORICAL_CATALOGUE_ROWS_INVALID')
    require(all(isinstance(row,list) and len(row)==15 and integer(row[0]) and row[0]>0 for row in rows),'HISTORICAL_CATALOGUE_ROW_INVALID')
    index={row[0]:i for i,row in enumerate(rows)}
    require(len(index)==len(rows),'HISTORICAL_CATALOGUE_DUPLICATE_ID')
    encode(rows)
    return index


def _reconstruct(rows,review,strict_baseline,root=ROOT):
    original=copy.deepcopy(rows);index=_validated_rows(original)
    for record in review['records']:
        require(record['id'] in index,'HISTORICAL_TARGET_MISSING')
        row=original[index[record['id']]]
        require(row[1]==record['name'] and row[3]==record['typeBits'],'HISTORICAL_TARGET_IDENTITY_OR_TYPE_CHANGED')
        for patch in record['patchedFields']:
            require(type(row[patch['index']]) is type(patch['from']) and row[patch['index']]==patch['from'] or
                    type(row[patch['index']]) is type(patch['to']) and row[patch['index']]==patch['to'],
                    'HISTORICAL_EXISTING_VALUE_CONFLICT')
            row[patch['index']]=patch['from']
        require(digest(encode(row))==record['originalRowSha256'],'HISTORICAL_ORIGINAL_ROW_CHANGED')
    # Excluded records are never patched, coerced or resolved implicitly.
    targets={row[0]:row for row in _targets(root)}
    for record in review['excludedRecords']:
        require(record['id'] in index and original[index[record['id']]]==targets[record['id']], 'HISTORICAL_EXCLUDED_ROW_CHANGED')
    if strict_baseline:
        require(digest(encode(original))==review['baselineCatalogueSha256'],'HISTORICAL_BASELINE_CATALOGUE_MISMATCH')
        require(runtime_digest(original)==review['baselineRuntimeSha256'],'HISTORICAL_BASELINE_RUNTIME_HASH_MISMATCH')
    return original


def reconstruct_baseline(rows,review=None,*,root=ROOT,require_hash=True):
    checked=_checked_review(review,root)
    return _reconstruct(rows,checked,require_hash,root)


def apply_review(rows,manifest,review=None,strict_baseline=True,*,root=ROOT):
    """Return a detached catalogue and provenance; never write application files.

    strict_baseline=False permits unrelated current-source changes in a runtime
    candidate. Metadata remains anchored to the frozen reviewed R27 base; a new
    shipped source baseline requires a separately reviewed build binding.
    """
    checked=_checked_review(review,root)
    require(isinstance(manifest,dict) and isinstance(manifest.get('unmatchedLegacyRows'),list),'HISTORICAL_CATALOGUE_MANIFEST_INVALID')
    unresolved=[r.get('id') for r in manifest['unmatchedLegacyRows']]
    require(len(unresolved)==len(set(unresolved)) and all(integer(i) for i in unresolved),'HISTORICAL_UNRESOLVED_IDS_INVALID')
    require(all(record['id'] in unresolved for record in checked['records']),'HISTORICAL_SOURCE_MATCH_PROMOTION_FORBIDDEN')
    original=_reconstruct(rows,checked,strict_baseline,root)
    output=copy.deepcopy(original);index={row[0]:i for i,row in enumerate(output)}
    for record in checked['records']:
        for patch in record['patchedFields']:output[index[record['id']]][patch['index']]=patch['to']
    if strict_baseline:
        require(digest(encode(output))==checked['reviewedCatalogueSha256'],'HISTORICAL_REVIEWED_CATALOGUE_HASH_MISMATCH')
        require(runtime_digest(output)==checked['reviewedRuntimeSha256'],'HISTORICAL_REVIEWED_RUNTIME_HASH_MISMATCH')
    metadata={'schema':SCHEMA,'authority':AUTHORITY,'catalogueHashEncoding':checked['catalogueHashEncoding'],
              'baselineCatalogueSha256':checked['baselineCatalogueSha256'],'reviewedCatalogueSha256':checked['reviewedCatalogueSha256'],
              'runtimeHashEncoding':checked['runtimeHashEncoding'],'baselineRuntimeSha256':checked['baselineRuntimeSha256'],
              'reviewedRuntimeSha256':checked['reviewedRuntimeSha256'],'reviewSha256':checked['reviewSha256'],
              'recordCount':checked['recordCount'],'patchedFieldCount':checked['patchedFieldCount'],
              'sources':copy.deepcopy(checked['sources']),'records':copy.deepcopy(checked['records']),
              'statisticsOnly':True,'officialIdentityCertified':False,'officialAvailabilityVerified':False,
              'sourceMatchingPromoted':False,'automaticRuleImplementation':False}
    return output,metadata


def get_baseline_rows(rows=None,*,root=ROOT,require_hash=True):
    if rows is None:rows=read_json(Path(root)/'src/data/cards.json')
    return reconstruct_baseline(rows,root=root,require_hash=require_hash)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root',type=Path,default=ROOT)
    args=parser.parse_args()
    review=load_review(args.root)
    rows=read_json(args.root/'src/data/cards.json');manifest=read_json(args.root/'src/data/catalog-manifest.json')
    output,metadata=apply_review(rows,manifest,review,root=args.root)
    print(json.dumps({'pass':True,'schema':REVIEW_SCHEMA,'recordCount':metadata['recordCount'],'patchedFieldCount':metadata['patchedFieldCount'],
                      'baselineCatalogueSha256':metadata['baselineCatalogueSha256'],'reviewedCatalogueSha256':digest(encode(output)),
                      'catalogueHashEncoding':metadata['catalogueHashEncoding'],'runtimeHashEncoding':metadata['runtimeHashEncoding'],
                      'baselineRuntimeSha256':metadata['baselineRuntimeSha256'],'reviewedRuntimeSha256':metadata['reviewedRuntimeSha256'],
                      'reviewSha256':metadata['reviewSha256'],'filesWritten':False,'officialIdentityCertified':False}))
    return 0


if __name__=='__main__':
    raise SystemExit(main())

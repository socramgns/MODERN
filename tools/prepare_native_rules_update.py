#!/usr/bin/env python3
"""Prepare a reproducible same-core feed candidate, without publishing it."""
from __future__ import annotations

import argparse
import contextlib
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

import build_universal_assets as assets
import build_universal_rules_release as releases
import fetch_universal_sources as sources
import native_core_profile as profiles

ROOT = Path(__file__).resolve().parents[1]
MAX_SEQUENCE = 9007199254740991


def read_base(path):
    raw = Path(path).read_bytes()
    if len(raw) > 2 * 1024 * 1024:
        raise ValueError('BASE_MANIFEST_TOO_LARGE')
    base = json.loads(raw)
    if (not isinstance(base, dict) or base.get('schema') != 'ygo-native-rules-release/v1'
            or type(base.get('sequence')) is not int or not 1 <= base['sequence'] < MAX_SEQUENCE):
        raise ValueError('INVALID_BASE_MANIFEST')
    binding = base.get('binding')
    if not isinstance(binding, dict) or any(not isinstance(binding.get(key), str)
            or not re.fullmatch('[0-9a-f]{64}', binding[key])
            for key in ['coreHash', 'sdkHash', 'scriptsManifestHash', 'cardDataHash']):
        raise ValueError('INVALID_BASE_BINDING')
    if binding.get('protocolVersion') != 'ocgcore-wasm/0.1.7-api11.0-local-patched':
        raise ValueError('NEW_HTML_REQUIRED')
    return base, hashlib.sha256(raw).hexdigest()


def same_release(left, right):
    return {key: value for key, value in left.items() if key != 'sequence'} == {
        key: value for key, value in right.items() if key != 'sequence'}


def lock_from_release(base, policy):
    """Use current feed pins, so a locked run cannot silently revert to seed data."""
    lock = assets.validate_source_lock(policy)
    asset_manifest = base.get('assets')
    if not isinstance(asset_manifest, dict) or not isinstance(asset_manifest.get('sources'), dict):
        raise ValueError('INVALID_BASE_SOURCE_LOCK')
    rows = asset_manifest['sources'].get('databases')
    if not isinstance(rows, list) or len(rows) != len(lock['databases']['files']):
        raise ValueError('INVALID_BASE_SOURCE_LOCK')
    files = {}
    for row in rows:
        if (not isinstance(row, dict) or not isinstance(row.get('file'), str)
                or row['file'] not in lock['databases']['files'] or row['file'] in files):
            raise ValueError('INVALID_BASE_SOURCE_LOCK')
        files[row.get('file')] = {'bytes': row.get('bytes'), 'sha256': row.get('sha256')}
    lock['databases']['files'] = files
    lock['databases']['commit'] = base.get('cardDataCommit')
    lock['scripts']['commit'] = base.get('binding', {}).get('scriptsCommit')
    return assets.validate_source_lock(lock)


def prepare(work, lock, base_path, refresh=False, databases=None, scripts=None, *, core_profile=None, bootstrap=False):
    base, base_hash = read_base(base_path)
    lock = assets.validate_source_lock(lock)
    if (databases is None) != (scripts is None) or (refresh and databases is not None):
        raise ValueError('INVALID_LOCAL_SOURCES')
    work = Path(work).resolve()
    if work.exists():
        raise ValueError('UPDATE_OUTPUT_ALREADY_EXISTS')
    selection = profiles.load(ROOT, core_profile)
    if bootstrap:
        if not selection['explicitProfile']:
            raise ValueError('BOOTSTRAP_REQUIRES_CORE_PROFILE')
        # Migration uses only the old packet's immutable source pins. Its core,
        # SDK, sequence and resource bytes never become the candidate's binding.
        if profiles.binding3(base['binding']) != profiles.LEGACY_BINDING:
            raise ValueError('BOOTSTRAP_REQUIRES_LEGACY_BASE')
    else:
        profiles.require_release_family(base, selection)
    work.mkdir(parents=True)
    if databases is None:
        fetched = sources.prepare(lock, work / 'sources', refresh)
        lock, databases, scripts = fetched['lock'], fetched['databases'], fetched['scripts']
    (work / 'source-lock.json').write_bytes(assets.json_bytes(lock))
    packs = work / 'assets'
    assets.build(Path(databases), Path(scripts), packs, source_lock=lock)
    directory = work / 'release'
    # The builder prints a concise standalone receipt; the plan is the CLI's
    # single JSON result. Both build calls stay local and deterministic.
    with contextlib.redirect_stdout(sys.stderr):
        release = releases.build(packs, directory, 1 if bootstrap else base['sequence'] + 1)
        unchanged = not bootstrap and same_release(release, base)
        if unchanged:
            release = releases.build(packs, directory, base['sequence'])
    profiles.require_release_family(release, selection)
    raw = (directory / 'manifest.json').read_bytes()
    plan = {'schema': 'ygo-native-rules-update-plan/v1', 'pass': True,
            'status': 'UP_TO_DATE' if unchanged else 'CANDIDATE_PREPARED',
            'previousSequence': base['sequence'], 'sequence': release['sequence'],
            'bootstrap': bool(bootstrap), 'branch': selection['branch'],
            'nativeCompatibilityFamily': selection['nativeCompatibilityFamily'],
            'baseManifestSha256': base_hash, 'manifestSha256': hashlib.sha256(raw).hexdigest(),
            'binding': release['binding'], 'cardDataCommit': release['cardDataCommit'],
            'scriptsCommit': release['binding']['scriptsCommit'],
            'sourceLockSha256': hashlib.sha256((work / 'source-lock.json').read_bytes()).hexdigest(),
            'sourceMode': 'VERIFIED_LOCAL_COMMITS' if databases is not None and not (work / 'sources').exists()
                          else 'DISCOVERED_IMMUTABLE_HEADS' if refresh else 'LOCKED_IMMUTABLE_COMMITS',
            'nativeVerificationRequired': True, 'published': False}
    (work / 'plan.json').write_bytes(assets.json_bytes(plan))
    return plan


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work-dir', type=Path, required=True)
    parser.add_argument('--base-manifest', type=Path, required=True)
    parser.add_argument('--source-lock', type=Path, help='Explicit lock; otherwise reproduce the current feed pins.')
    parser.add_argument('--refresh', action='store_true')
    parser.add_argument('--local-databases', type=Path)
    parser.add_argument('--local-scripts', type=Path)
    parser.add_argument('--core-profile', type=Path, help='Canonical vendor profile selecting a separate core family.')
    parser.add_argument('--bootstrap', action='store_true', help='Use legacy source pins to prepare sequence one for the selected profile.')
    args = parser.parse_args()
    try:
        policy = assets.load_source_lock(ROOT / 'config/native-rules-sources.json')
        lock = assets.load_source_lock(args.source_lock) if args.source_lock else lock_from_release(read_base(args.base_manifest)[0], policy)
        plan = prepare(args.work_dir, lock, args.base_manifest,
                       args.refresh, args.local_databases, args.local_scripts,
                       core_profile=args.core_profile, bootstrap=args.bootstrap)
        print(json.dumps(plan, ensure_ascii=False, separators=(',', ':')))
    except (ValueError, OSError, subprocess.TimeoutExpired) as cause:
        code = str(cause) if isinstance(cause, ValueError) and re.fullmatch('[A-Z_]+', str(cause)) else 'PREPARATION_FAILED'
        print(json.dumps({'pass': False, 'code': code, 'published': False}))
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

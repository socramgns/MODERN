#!/usr/bin/env python3
"""Fetch immutable native data/Lua sources from the two fixed upstream projects.

Locked mode reproduces the checked-in snapshot. --refresh discovers each HEAD
once, pins it, and records the bytes actually fetched. It never changes the
checked-in lock or publishes a package. Unknown alias collisions fail closed.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import urllib.request

import build_universal_assets as assets

ROOT = Path(__file__).resolve().parents[1]
SHA = re.compile(r"[0-9a-f]{40}\Z")
MAX_CDB = 32 * 1024 * 1024


class SourceError(ValueError):
    pass


def git(*arguments, cwd=None):
    environment = dict(os.environ)
    environment['GIT_TERMINAL_PROMPT'] = '0'
    environment['GIT_OPTIONAL_LOCKS'] = '0'
    for key in ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES']:
        environment.pop(key, None)
    result = subprocess.run(['git', '-c', 'core.hooksPath=/dev/null', *arguments],
                            cwd=cwd, env=environment, capture_output=True, timeout=120)
    if result.returncode:
        # Git stderr may contain private credential configuration. Keep it out
        # of reports; the public operation and stable failure code suffice.
        raise SourceError('UPSTREAM_GIT_FAILED')
    return result.stdout


def discover_head(repository, runner=git):
    rows = runner('ls-remote', repository + '.git', 'HEAD').decode('ascii').splitlines()
    if len(rows) != 1:
        raise SourceError('UPSTREAM_HEAD_AMBIGUOUS')
    pieces = rows[0].split('\t')
    if len(pieces) != 2 or pieces[1] != 'HEAD' or not SHA.fullmatch(pieces[0]):
        raise SourceError('UPSTREAM_HEAD_INVALID')
    return pieces[0]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        raise SourceError('UPSTREAM_REDIRECT_REJECTED')


def download(address):
    if not re.fullmatch(r'https://raw\.githubusercontent\.com/ProjectIgnis/BabelCDB/[0-9a-f]{40}/cards(?:-rush|-skills|-unofficial|-skills-unofficial)?\.cdb', address):
        raise SourceError('UNEXPECTED_SOURCE_URL')
    opener = urllib.request.build_opener(NoRedirect())
    request = urllib.request.Request(address, headers={'User-Agent': 'MODERN-native-rules-builder', 'Accept-Encoding': 'identity'})
    with opener.open(request, timeout=60) as response:
        if response.status != 200 or response.geturl() != address:
            raise SourceError('UPSTREAM_RESPONSE_INVALID')
        data = response.read(MAX_CDB + 1)
    if not data or len(data) > MAX_CDB:
        raise SourceError('UPSTREAM_DATABASE_SIZE')
    return data


def prepare(lock, output, refresh=False, *, runner=git, downloader=download):
    """Return verified source paths. Private adapters permit offline tests."""
    lock = assets.validate_source_lock(copy.deepcopy(lock))
    output = Path(output).resolve()
    if output.exists():
        raise SourceError('SOURCE_OUTPUT_ALREADY_EXISTS')
    output.parent.mkdir(parents=True, exist_ok=True)
    selected = copy.deepcopy(lock)
    if refresh:
        for key in ['databases', 'scripts']:
            selected[key]['commit'] = discover_head(selected[key]['repository'], runner)
    with tempfile.TemporaryDirectory(prefix='.native-sources-', dir=output.parent) as temporary:
        stage = Path(temporary) / 'sources'
        databases = stage / 'databases'
        scripts = stage / 'CardScripts'
        databases.mkdir(parents=True)
        scripts.mkdir()
        for name, expected in lock['databases']['files'].items():
            address = ('https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/'
                       + selected['databases']['commit'] + '/' + name)
            data = downloader(address)
            if not isinstance(data, bytes) or not 0 < len(data) <= MAX_CDB:
                raise SourceError('UPSTREAM_DATABASE_SIZE')
            descriptor = {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
            if not refresh and descriptor != expected:
                raise SourceError('LOCKED_DATABASE_MISMATCH')
            selected['databases']['files'][name] = descriptor
            (databases / name).write_bytes(data)
        runner('init', '--quiet', str(scripts))
        runner('remote', 'add', 'origin', selected['scripts']['repository'] + '.git', cwd=scripts)
        runner('fetch', '--quiet', '--no-tags', '--depth=1', 'origin', selected['scripts']['commit'], cwd=scripts)
        runner('checkout', '--quiet', '--detach', selected['scripts']['commit'], cwd=scripts)
        selected = assets.validate_source_lock(selected)
        # Includes Git blob identity, the exact Lua tree, DB integrity, row
        # pairing, integer conversion and reviewed duplicate-name policy.
        cards, _sources = assets.read_databases(databases, source_lock=selected)
        _scripts, index = assets.read_scripts(scripts, source_lock=selected)
        (stage / 'source-lock.json').write_bytes(assets.json_bytes(selected))
        (stage / 'source-acquisition.json').write_bytes(assets.json_bytes({
            'schema': 'ygo-native-source-acquisition/v1', 'pass': True,
            'mode': 'DISCOVERED_IMMUTABLE_HEADS' if refresh else 'LOCKED_IMMUTABLE_COMMITS',
            'cardDataCommit': selected['databases']['commit'],
            'scriptsCommit': selected['scripts']['commit'],
            'cardEntries': len(cards['cardDataMap']), 'luaFiles': index['luaFiles'],
            'sourcesChanged': selected != lock, 'published': False,
        }))
        stage.rename(output)
    return {'lock': selected, 'databases': output / 'databases',
            'scripts': output / 'CardScripts', 'changed': selected != lock}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-lock', type=Path, default=ROOT / 'config/native-rules-sources.json')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--refresh', action='store_true')
    args = parser.parse_args()
    try:
        value = prepare(assets.load_source_lock(args.source_lock), args.output, args.refresh)
        print(json.dumps({'pass': True, 'output': str(args.output), 'sourcesChanged': value['changed'],
                          'cardDataCommit': value['lock']['databases']['commit'],
                          'scriptsCommit': value['lock']['scripts']['commit'], 'published': False}))
    except (SourceError, ValueError, OSError, subprocess.TimeoutExpired) as cause:
        print(json.dumps({'pass': False, 'code': str(cause) if isinstance(cause, SourceError) else 'SOURCE_ACQUISITION_FAILED', 'published': False}))
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

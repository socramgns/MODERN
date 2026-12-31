"""Validate the one reviewed native compatibility profile and its Git channel.

No repository URL or free-form ref is accepted from a packet/profile. Legacy
calls retain the old channel; selecting a different core requires an explicit
profile whose binding matches the checked local artifacts.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import re

LEGACY_BRANCH = 'actualizaciones/analizador-yugioh'
CORE_BRANCH_PREFIX = LEGACY_BRANCH + '-core-'
PROTOCOL = 'ocgcore-wasm/0.1.7-api11.0-local-patched'
LEGACY_BINDING = {
    'coreHash': 'bb866e4a06c5607f0bb297df66c1500783e0e1469e8834d97f58e7a2505eda6c',
    'sdkHash': '52c89621000d8ec06f56a17f0c083cf1cba29b52d5edf22a47642bf5fe5f9b6a',
    'protocolVersion': PROTOCOL,
}
SHA = re.compile(r'[0-9a-f]{64}\Z')
MAX_JSON = 2 * 1024 * 1024


def require(condition, code):
    if not condition:
        raise ValueError(code)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def parse(path):
    path = Path(path)
    require(path.is_file() and not path.is_symlink(), 'UNSAFE_CORE_PROFILE_FILE')
    raw = path.read_bytes()
    require(0 < len(raw) <= MAX_JSON, 'CORE_PROFILE_SIZE')
    def unique(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result and key not in {'__proto__', 'constructor', 'prototype'}, 'UNSAFE_CORE_PROFILE_KEY')
            result[key] = value
        return result
    def invalid(_value):
        raise ValueError('INVALID_CORE_PROFILE_NUMBER')
    try:
        value = json.loads(raw.decode('utf-8'), object_pairs_hook=unique, parse_constant=invalid)
    except (UnicodeError, json.JSONDecodeError) as cause:
        raise ValueError('INVALID_CORE_PROFILE_JSON') from cause
    require(isinstance(value, dict), 'INVALID_CORE_PROFILE_OBJECT')
    return value, raw


def binding3(value):
    require(isinstance(value, dict), 'INVALID_CORE_PROFILE_BINDING')
    result = {key: value.get(key) for key in ['coreHash', 'sdkHash', 'protocolVersion']}
    require(all(isinstance(result[key], str) and SHA.fullmatch(result[key])
                for key in ['coreHash', 'sdkHash']), 'INVALID_CORE_PROFILE_BINDING')
    require(result['protocolVersion'] == PROTOCOL, 'NEW_HTML_REQUIRED')
    return result


def family(binding):
    value = binding3(binding)
    return digest(json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False).encode())


def vendor_binding(root):
    vendor = Path(root).resolve() / 'src/vendor/ocgcore'
    require(vendor.resolve() == vendor, 'UNSAFE_CORE_PROFILE_FILE')
    receipt, _raw = parse(vendor / 'source-receipt.json')
    wasm = vendor / 'core.sync.wasm'
    require(wasm.is_file() and not wasm.is_symlink(), 'CORE_BINDING_MISMATCH')
    require(digest(wasm.read_bytes()) == receipt.get('wasmSha256'), 'CORE_BINDING_MISMATCH')
    artifacts = receipt.get('sdkArtifacts')
    require(isinstance(artifacts, dict), 'SDK_BINDING_MISMATCH')
    for name in ['sdk.browser.js', 'sdk.node.mjs']:
        path = vendor / name
        descriptor = artifacts.get(name, {})
        require(isinstance(descriptor, dict), 'SDK_BINDING_MISMATCH')
        require(path.is_file() and not path.is_symlink(), 'SDK_BINDING_MISMATCH')
        raw = path.read_bytes()
        require(len(raw) == descriptor.get('bytes') and digest(raw) == descriptor.get('sha256'), 'SDK_BINDING_MISMATCH')
    binding = binding3({'coreHash': receipt['wasmSha256'],
                        'sdkHash': receipt['sdkArtifacts']['sdk.browser.js']['sha256'],
                        'protocolVersion': PROTOCOL})
    return binding, receipt


def load(root, profile_path=None, *, _allow_synthetic_legacy=False):
    root = Path(root).resolve()
    actual, receipt = vendor_binding(root)
    if profile_path is None:
        # The private publisher transport is used by disposable offline tests.
        # CLI callers cannot enable this exception, even by modifying a receipt.
        fixture = _allow_synthetic_legacy and receipt.get('fixtureOnly') is True
        require(actual == LEGACY_BINDING or fixture, 'NEW_HTML_REQUIRED')
        return {'schema': 'ygo-native-channel-selection/v1', 'branch': LEGACY_BRANCH,
                'binding': actual, 'nativeCompatibilityFamily': family(actual),
                'explicitProfile': False, 'profilePath': None, 'profileSha256': None,
                'syntheticFixtureOnly': bool(fixture)}
    supplied = Path(profile_path)
    require(not supplied.is_symlink(), 'UNSAFE_CORE_PROFILE_FILE')
    expected = root / 'src/vendor/ocgcore/core-profile.json'
    require(supplied.absolute() == expected and supplied.resolve() == expected, 'UNEXPECTED_CORE_PROFILE_PATH')
    profile, raw = parse(supplied)
    require(profile.get('schema') == 'ygo-native-core-profile/v1'
            and profile.get('nativeApi') == [11, 0], 'INVALID_CORE_PROFILE_SCHEMA')
    binding = profile.get('binding')
    require(isinstance(binding, dict) and set(binding) == set(LEGACY_BINDING)
            and binding3(binding) == actual, 'CORE_PROFILE_BINDING_MISMATCH')
    derived = family(binding)
    require(profile.get('nativeCompatibilityFamily') == derived, 'CORE_PROFILE_FAMILY_MISMATCH')
    branch = CORE_BRANCH_PREFIX + binding['coreHash'][:8] + '-' + derived[:12]
    require(profile.get('updateBranch') == branch, 'INVALID_CORE_PROFILE_BRANCH')
    require(branch != LEGACY_BRANCH, 'INVALID_CORE_PROFILE_BRANCH')
    if receipt.get('nativeCompatibilityFamily') is not None:
        require(receipt['nativeCompatibilityFamily'] == derived, 'CORE_PROFILE_FAMILY_MISMATCH')
    return {'schema': 'ygo-native-channel-selection/v1', 'branch': branch,
            'binding': binding, 'nativeCompatibilityFamily': derived,
            'explicitProfile': True, 'profilePath': str(expected),
            'profileSha256': digest(raw), 'syntheticFixtureOnly': False}


def require_release_family(release, selection):
    require(binding3(release.get('binding')) == selection['binding'], 'NEW_HTML_REQUIRED')
    if release.get('nativeCompatibilityFamily') is not None:
        require(release['nativeCompatibilityFamily'] == selection['nativeCompatibilityFamily'], 'CORE_PROFILE_FAMILY_MISMATCH')
    if release.get('nativeRulesUpdateBranch') is not None:
        require(release['nativeRulesUpdateBranch'] == selection['branch'], 'INVALID_CORE_PROFILE_BRANCH')

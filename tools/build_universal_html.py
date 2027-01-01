#!/usr/bin/env python3
"""Build a local development HTML without modifying the accepted stable release.

The full native rule/data set stays inside this one file. Inputs are pinned,
checked and named in a separate development receipt. Nothing is published.
"""
from pathlib import Path
import argparse
import base64
import gzip
import hashlib
import importlib.util
import json
import re

ROOT = Path(__file__).resolve().parents[1]
BASE_SHA = '48c30c04ab56b5eca49085dfec63da93857e4246b505fb91023f3c4d163b3d53'
WORKER_SOURCES = [
    'src/vendor/ocgcore/sdk.browser.js', 'src/app/universal-core-runtime.js',
    'src/app/universal-core-decisions.js', 'src/app/universal-core-history.js', 'src/app/universal-core-search.js', 'src/app/universal-core-adversarial.js', 'src/app/universal-observable-policy.js',
    'src/app/universal-rules-validation.js', 'src/app/universal-core-probe.js', 'src/app/universal-core-format-probe.js',
    'src/app/universal-core-scenario.js', 'src/app/universal-core-worker.js',
]
EXTENSIONS = ['src/app/engine-router.js', 'src/app/universal-core-scenario.js', 'src/app/universal-core-history.js', 'src/app/universal-rules-validation.js',
              'src/app/universal-rules-transport.js', 'src/app/native-catalog-projection.js', 'src/app/universal-backend.js',
              'src/app/universal-rules-updater.js',
              'src/app/universal-workbench.js', 'src/app/universal-history-workbench.js',
              'src/app/universal-deck-samples.js', 'src/app/universal-samples-workbench.js', 'src/app/universal-policy-workbench.js',
              'src/app/reference-view.js', 'src/app/universal-deck-entry.js']
REPLACEMENTS = ['src/app/update-store.js', 'src/app/advanced-workbench.js', 'src/app/catalog.js', 'src/app/updates.js', 'src/app/combo-workbench.js', 'src/app/rush-legend-evidence.js', 'src/app/formats.js']


def digest(data):
    return hashlib.sha256(data).hexdigest()


def js_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False).replace('</', '<\\/')


def build(base, packs, output, source_archive=None, feed_reference=None):
    base_bytes = base.read_bytes()
    if digest(base_bytes) != BASE_SHA:
        raise ValueError('The accepted R37 base bytes changed; review a new base explicitly')
    if output.resolve() == base.resolve():
        raise ValueError('The accepted stable base must be preserved')
    manifest_bytes = (packs / 'manifest.json').read_bytes()
    manifest = json.loads(manifest_bytes)
    for name, record in manifest['files'].items():
        if Path(name).name != name:
            raise ValueError('Unsafe asset path')
        raw = (packs / name).read_bytes()
        if len(raw) != record['bytes'] or digest(raw) != record['sha256']:
            raise ValueError('Asset mismatch: ' + name)
    receipt_bytes = (ROOT / 'src/vendor/ocgcore/source-receipt.json').read_bytes()
    receipt = json.loads(receipt_bytes)
    wasm = (ROOT / 'src/vendor/ocgcore/core.sync.wasm').read_bytes()
    if digest(wasm) != receipt['wasmSha256']:
        raise ValueError('Native core binary changed without review')
    sources = {name: (ROOT / name).read_bytes() for name in WORKER_SOURCES + EXTENSIONS + REPLACEMENTS}
    source_hashes = {name: digest(data) for name, data in sources.items()}
    sdk_record = receipt.get('sdkArtifacts', {}).get('sdk.browser.js')
    if not sdk_record or sdk_record['sha256'] != source_hashes[WORKER_SOURCES[0]]:
        raise ValueError('Patched SDK receipt mismatch')
    binding = {'coreHash': digest(wasm), 'sdkHash': source_hashes[WORKER_SOURCES[0]],
               'scriptsCommit': manifest['scriptsCommit'],
               'scriptsManifestHash': manifest['scriptsManifestHash'],
               'cardDataHash': manifest['cardDataHash'],
               'protocolVersion': 'ocgcore-wasm/0.1.7-api11.0-local-patched'}
    profile_spec = importlib.util.spec_from_file_location('ygo_native_core_profile', ROOT / 'tools/native_core_profile.py')
    profile_api = importlib.util.module_from_spec(profile_spec)
    profile_spec.loader.exec_module(profile_api)
    profile_path = ROOT / 'src/vendor/ocgcore/core-profile.json'
    selection = profile_api.load(ROOT, profile_path if profile_path.is_file() else None)
    if selection['binding'] != {key: binding[key] for key in ['coreHash', 'sdkHash', 'protocolVersion']}:
        raise ValueError('Core profile and packaged binding differ')
    if selection['explicitProfile'] and receipt.get('coreProfileSha256') != selection['profileSha256']:
        raise ValueError('Core profile changed without updating its source receipt')
    archive = source_archive.read_bytes() if source_archive else None
    if archive:
        source_receipt = json.loads((source_archive.parent / 'corresponding-source-manifest.json').read_bytes())
        if len(archive) != source_receipt['archive']['bytes'] or digest(archive) != source_receipt['archive']['sha256']:
            raise ValueError('Corresponding source archive receipt mismatch')
        specification = importlib.util.spec_from_file_location('ygo_universal_sources', ROOT / 'tools/build_universal_sources.py')
        verifier = importlib.util.module_from_spec(specification)
        specification.loader.exec_module(verifier)
        verifier.verify_archive(archive, source_receipt['manifest'])
        source_entries = {entry['path']: entry for entry in source_receipt['manifest']['files']}
        for name in EXTENSIONS + REPLACEMENTS + WORKER_SOURCES[1:] + ['tools/build_universal_html.py']:
            entry = source_entries.get('integration/' + name)
            if not entry or entry['sha256'] != digest((ROOT / name).read_bytes()):
                raise ValueError('Corresponding integration source is stale: ' + name)
        metadata = {'patched-sdk/source-receipt.json': digest(receipt_bytes),
                    'integration/tools/native_core_profile.py': digest((ROOT / 'tools/native_core_profile.py').read_bytes())}
        if selection['explicitProfile']:
            metadata['native-profile/core-profile.json'] = selection['profileSha256']
        for name, expected_hash in metadata.items():
            if source_entries.get(name, {}).get('sha256') != expected_hash:
                raise ValueError('Corresponding metadata source is stale: ' + name)
        if source_receipt['manifest'].get('nativeBinary', {}).get('sha256') != binding['coreHash']:
            raise ValueError('Corresponding native binary identity is stale')
    feed_path = feed_reference.resolve() if feed_reference else ROOT / 'docs/universal-validation/native-feed-build-reference-379.json'
    if feed_reference and (not feed_path.is_relative_to(ROOT) or feed_reference.is_symlink() or not feed_path.is_file()):
        raise ValueError('Feed reference must be an explicit regular repository evidence file')
    if not feed_path.is_file():
        feed_path = ROOT / 'docs/universal-validation/native-feed-current-publication.json'
    if not feed_path.is_file():
        feed_path = ROOT / 'docs/universal-validation/native-feed-1001-publication.json'
    feed = json.loads(feed_path.read_bytes()) if feed_path.is_file() else None
    feed_verified = bool(feed and feed.get('pass') is True and feed.get('published') is True
                         and feed.get('applicationFilesPreserved') is True
                         and re.fullmatch(r'[a-f0-9]{40}', feed.get('commit', ''))
                         and feed.get('binding', {}).get('coreHash') == binding['coreHash']
                         and feed.get('binding', {}).get('sdkHash') == binding['sdkHash']
                         and feed.get('binding', {}).get('protocolVersion') == binding['protocolVersion']
                         and (not selection['explicitProfile'] or
                              (feed.get('branch') == selection['branch'] and
                               feed.get('nativeCompatibilityFamily') == selection['nativeCompatibilityFamily'])))
    identity = {'baseHtmlSha256': BASE_SHA, 'sources': source_hashes,
                'assetsManifestSha256': digest(manifest_bytes), 'binding': binding,
                'coreProfileSha256': selection['profileSha256'],
                'nativeSourceReceiptSha256': digest(receipt_bytes),
                'nativeFeedEvidenceSha256': digest(feed_path.read_bytes()) if feed else None,
                'builderSha256': digest(Path(__file__).read_bytes()),
                'correspondingSourceSha256': digest(archive) if archive else None}
    build_id = digest(json.dumps(identity, sort_keys=True, separators=(',', ':')).encode())
    assets = {'binding': binding, 'manifest': manifest,
              'workerSource': '\n;\n'.join(sources[name].decode() for name in WORKER_SOURCES),
              'wasm': {'bytes': len(wasm), 'sha256': digest(wasm)},
              'wasmBase64': base64.b64encode(wasm).decode(),
              'cardDataGzipBase64': base64.b64encode((packs / 'card-data.json.gz').read_bytes()).decode(),
              'scriptsGzipBase64': base64.b64encode((packs / 'scripts.json.gz').read_bytes()).decode()}
    index = (packs / 'script-sources.json').read_bytes()
    compressed_index = gzip.compress(index, compresslevel=9, mtime=0)
    assets['scriptSources'] = {'filename': 'script-sources.json.gz', 'bytes': len(compressed_index),
                               'sha256': digest(compressed_index), 'base64': base64.b64encode(compressed_index).decode()}
    if archive:
        assets['correspondingSource'] = {'filename': source_archive.name, 'bytes': len(archive),
                                         'sha256': digest(archive), 'base64': base64.b64encode(archive).decode()}
    notices = {name: (ROOT / 'src/vendor/ocgcore' / name).read_text()
               for name in ['LICENSE.wrapper.MIT.md', 'COPYING.core.AGPL-3.0', 'COPYING.scripts.AGPL-3.0']}
    development = {'schema': 'ygo-native-development-html/v1', 'buildId': build_id,
                   'status': 'LOCAL_DEVELOPMENT_NOT_A_STABLE_OR_UNIVERSAL_RELEASE',
                   'applicationLicenseChanged': False, 'published': False,
                   'baseRevision': '2026.12-stable.37', 'competitiveScore': 'PROVISIONAL',
                   'automaticRuleUpdates': 'COORDINATED_CATALOGUE_DATA_AND_LUA_FROM_FIXED_FEED',
                   'nativeRulesFeedPublished': feed_verified,
                   'nativeRulesFeedCommitAtBuild': feed['commit'] if feed_verified else None,
                   'nativeRulesFeedSequenceAtBuild': feed.get('sequence') if feed_verified else None,
                   'nativeRulesFeedEvidenceAtBuild': str(feed_path.relative_to(ROOT)) if feed else None,
                   'nativeRulesScheduledRunVerified': bool(feed_verified and feed.get('githubScheduledRunVerified') is True and any(row.get('event') == 'schedule' and row.get('conclusion') == 'success' for row in feed.get('runs', []))), 'officialPoolVerified': False,
                   'notices': notices, 'correspondingSourceIncluded': archive is not None}
    if selection['explicitProfile']:
        development.update({'nativeCompatibilityFamily': selection['nativeCompatibilityFamily'],
                            'nativeRulesUpdateBranch': selection['branch'],
                            'nativeCoreProfile': str(profile_path.relative_to(ROOT))})
    html = base_bytes.decode()
    pattern = r'window\.YGO_BUILD_MANIFEST=(.*?);\nwindow\.YGO_CATALOG_MANIFEST='
    match = re.search(pattern, html)
    if not match:
        raise ValueError('Stable manifest marker not found')
    active_manifest = json.loads(match.group(1))
    active_manifest.update({'revision': '2026.12-stable.37.9', 'buildId': build_id,
                            'development': True, 'baseRevision': '2026.12-stable.37',
                            'version': 'Alpha 1263 · motor general en desarrollo'})
    if selection['explicitProfile']:
        active_manifest.update({'nativeCompatibilityFamily': selection['nativeCompatibilityFamily'],
                                'nativeRulesUpdateBranch': selection['branch']})
    active_manifest['scope'].update({'search': 'NATIVE_OBSERVABLE_DECLARATIONS_AND_DECLARATION_DIVERSITY_DEVELOPMENT', 'universalCertified': False})
    html = html[:match.start(1)] + js_json(active_manifest) + html[match.end(1):]
    for name in REPLACEMENTS:
        replacement_pattern = r'<script data-ygo-stable-module="' + re.escape(Path(name).stem) + r'">\n.*?\n</script>'
        if len(re.findall(replacement_pattern, html, flags=re.S)) != 1:
            raise ValueError('Expected exactly one replaced extension: ' + name)
        source = sources[name].decode()
        if re.search(r'</script\s*>', source, re.I):
            raise ValueError('Unsafe inline source: ' + name)
        html = re.sub(replacement_pattern, lambda _: '<script data-ygo-stable-module="' + Path(name).stem + '">\n' + source + '\n</script>', html, flags=re.S)
    extension_pattern = r'<script data-ygo-stable-module="reference-view">\n.*?\n</script>'
    if len(re.findall(extension_pattern, html, flags=re.S)) != 1:
        raise ValueError('Expected exactly one reference-view extension')
    extensions = ['<script data-ygo-development-assets>\nwindow.YGO_UNIVERSAL_BUILD=' + js_json(development) + ';\nwindow.YGO_UNIVERSAL_ASSETS=' + js_json(assets) + ';\n</script>']
    for name in EXTENSIONS:
        source = sources[name].decode()
        if re.search(r'</script\s*>', source, re.I):
            raise ValueError('Unsafe inline source: ' + name)
        extensions.append('<script data-ygo-stable-module="' + Path(name).stem + '">\n' + source + '\n</script>')
    html = re.sub(extension_pattern, lambda _: '\n'.join(extensions), html, flags=re.S)
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.html.tmp')
    temporary.write_text(html)
    temporary.chmod(0o644)
    temporary.replace(output)
    report = {**development, 'notices': list(notices), **identity,
              'htmlSha256': digest(output.read_bytes()), 'bytes': output.stat().st_size,
              'output': str(output)}
    output.with_suffix('.receipt.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({key: report[key] for key in ['status', 'buildId', 'htmlSha256', 'bytes', 'output']}))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', type=Path, required=True)
    parser.add_argument('--packs', type=Path, default=ROOT / '.cache/universal')
    parser.add_argument('--output', type=Path, default=ROOT / 'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--source-archive', type=Path)
    parser.add_argument('--feed-reference', type=Path)
    args = parser.parse_args()
    build(args.base, args.packs, args.output, args.source_archive, args.feed_reference)

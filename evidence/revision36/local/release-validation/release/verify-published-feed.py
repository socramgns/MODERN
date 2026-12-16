"""Read the immutable published manifest and HTML after bound CI acceptance."""
from pathlib import Path
from datetime import datetime, timezone
import hashlib, json, re, subprocess, urllib.request, urllib.error

ROOT = Path('/workspace/MODERN-r36')
BASE = Path('/workspace/r36-release-validation')
EXPECTED = json.loads((BASE / 'source.json').read_text())
SOURCE = EXPECTED['sourceCommit']
BRANCH = 'entrega/analizador-yugioh-estable36'
DEST = BASE / 'release/published-feed'


def read(url, maximum, filename):
    request = urllib.request.Request(url, headers={'Accept-Encoding': 'identity', 'User-Agent': 'MODERN-release-verification'})
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            assert response.status == 200 and response.geturl() == url
            assert response.headers.get('Content-Encoding', 'identity') == 'identity'
            value = response.read(maximum + 1)
            assert len(value) <= maximum
            length = response.headers.get('Content-Length')
            if length is not None:
                assert int(length) == len(value)
            metadata = {'url': url, 'resolvedUrl': response.geturl(), 'httpStatus': response.status,
                        'bytes': len(value), 'sha256': hashlib.sha256(value).hexdigest(),
                        'contentEncoding': response.headers.get('Content-Encoding', 'identity')}
    except urllib.error.HTTPError as error:
        raise RuntimeError('PUBLISHED_FILE_HTTP_' + str(error.code)) from None
    except urllib.error.URLError:
        raise RuntimeError('PUBLISHED_FILE_NETWORK_UNAVAILABLE') from None
    (DEST / filename).write_bytes(value)
    metadata['path'] = str(DEST / filename)
    return value, metadata


accepted = json.loads((BASE / 'ci/acceptance.json').read_text())
assert EXPECTED.get('bindingState') == 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN' and re.fullmatch('[a-f0-9]{40}', str(SOURCE))
assert EXPECTED['revision'] == '2026.12-stable.36'
assert accepted['pass'] is True and accepted['sourceCommit'] == SOURCE and str(accepted['run']) == str(EXPECTED['runId'])
assert accepted['buildId'] == EXPECTED['buildId'] and accepted['htmlSha256'] == EXPECTED['htmlSha256']
assert all(accepted['checks'].values()) and accepted['compactCiResult']['groups'] == EXPECTED['requiredGroups'] and accepted['compactCiResult']['expectedGroups'] == EXPECTED['requiredGroups']
assert all(accepted['checks'].get(key) is True for key in ['three_real_browser_startups','seven_native_offline_controls','native_git_control']), 'REMOTE_NATIVE_CONTROLS_REQUIRED'
result = subprocess.run(['git', 'ls-remote', 'origin', 'refs/heads/actualizaciones/analizador-yugioh'],
                        cwd=ROOT, capture_output=True, text=True, check=False, timeout=45)
assert result.returncode == 0, 'FEED_REFERENCE_UNAVAILABLE'
parts = result.stdout.split()
assert len(parts) == 2 and re.fullmatch('[a-f0-9]{40}', parts[0])
assert parts[1] == 'refs/heads/actualizaciones/analizador-yugioh'
commit = parts[0]
DEST.mkdir(parents=True, exist_ok=True)
url = 'https://raw.githubusercontent.com/socramgns/MODERN/' + commit + '/'
manifest_bytes, manifest_meta = read(url + 'app-version.json', 16384, 'app-version.json')
manifest = json.loads(manifest_bytes)
original = subprocess.check_output(['git', 'show', SOURCE + ':updates/app-version.json'], cwd=ROOT)
expected_manifest = {**json.loads(original), 'sourceCommit': SOURCE, 'sourceBranch': BRANCH}
assert manifest == expected_manifest
assert manifest_bytes == (json.dumps(expected_manifest, ensure_ascii=False, indent=2) + '\n').encode()
html, html_meta = read(url + 'Analizador_YuGiOh.html', EXPECTED['bytes'], 'Analizador_YuGiOh.html')
assert len(html) == EXPECTED['bytes'] and hashlib.sha256(html).hexdigest() == EXPECTED['htmlSha256']
committed = subprocess.check_output(['git', 'show', SOURCE + ':Analizador_YuGiOh.html'], cwd=ROOT)
assert html == committed == (ROOT / 'Analizador_YuGiOh.html').read_bytes()
assert html == (ROOT / 'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html').read_bytes()
receipt = {'schema': 'ygo-application-feed-verification/v1', 'pass': True,
           'checkedAt': datetime.now(timezone.utc).isoformat(), 'repository': 'socramgns/MODERN',
           'feedBranch': 'actualizaciones/analizador-yugioh', 'feedCommit': commit,
           'sourceCommit': SOURCE, 'sourceBranch': BRANCH, 'revision': manifest['revision'],
           'buildId': EXPECTED['buildId'], 'htmlSha256': EXPECTED['htmlSha256'], 'bytes': len(html),
           'tlsValidationDisabled': False, 'exactCommittedBytes': True, 'manifest': manifest_meta,
           'html': html_meta, 'checks': ['EXACT_IMMUTABLE_FEED_MANIFEST_SOURCE_BINDING',
                                      'MANIFEST_EXACT_SERIALIZATION', 'HTML_MATCHES_SOURCE_AND_LOCAL_DIST']}
(DEST / 'receipt.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'pass': True, 'feedCommit': commit, 'sourceCommit': SOURCE,
                  'htmlSha256': receipt['htmlSha256'], 'bytes': len(html)}))

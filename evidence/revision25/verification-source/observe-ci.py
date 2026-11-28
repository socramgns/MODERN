#!/usr/bin/env python3
"""Observe exact-commit R25.2 CI using verified-TLS public GitHub HTML only.

Source-only/working-tree checks cannot accept a release. Remote acceptance needs
one reviewed source commit, its actual 104-group summary, and separate successful
verify and publish jobs. Feed-byte retrieval remains a separate receipt.
"""
from pathlib import Path
from datetime import datetime, timezone
from html.parser import HTMLParser
from io import BytesIO
import argparse, ast, hashlib, html, json, os, re, subprocess, tarfile, time
import urllib.request
import yaml

REPO = Path('/workspace/MODERN')
DEFAULT_OUT = Path('/workspace/r25-validation/patch252/remote-ci')
REVISION = '2026.11-stable.25.2'
BASELINE_COMMIT = '9977424e6bacee97dc607fa94cd894c46d3db557'
BASELINE_RUNNER_SHA256 = '10fe49a6b3fbc1816947a0b7514c9fb4e70fe702c89966e4fd33a137baa3ee48'
ADAPTED_R24_OBSERVER_SHA256 = '4ab64debb33cb21a2ae2546932c90f8bed0e86a903f9907de88189dbadc41fde'
REVIEWED_PUBLISHER_SHA256 = 'adfc950c24e5ac33f8a1c93d4b246f92ac898ffbd7b3502aee474abc881020b8'
REVIEWED_PUBLISHER_TEST_SHA256 = '8a167ee3bcf8ef2670f4a8de2eece4525f0feff903dcfd033ad730730446fc54'
NATIVE_OFFLINE_HELPER_SHA256 = 'd8505a6c1ddfb170acc7a6b7c4641723a6681e816d0ea0b283b2d166b59da2f3'
PREBUILT_IMAGE = 'mcr.microsoft.com/playwright/python@sha256:aa81288e738725378becba5b3e06cb0f3a7f012a610e87e8d767a090ea3f740d'
REQUIRED = ['Instalar dependencias Python de comprobación', 'Verificar dependencias del sistema para los tres motores',
            'Preparar Chromium', 'Preparar Firefox', 'Preparar WebKit', 'Registrar la ruta de Chromium para las pruebas existentes',
            'Recuperar la fuente técnica fijada y comprobar idempotencia', 'Compilar y comparar el HTML publicado',
            'Ejecutar pruebas del entregable', 'Exigir comprobación entre motores']
PUBLISH_STEP = 'Publicar el HTML verificado en el canal dedicado'
NEW_GROUPS = ['catalog_runtime_updates', 'catalog_update_transport', 'banlist_updates', 'application_updates',
              'update_context_coherence', 'runtime_rule_context', 'updates_manager', 'update_feed_publisher', 'release25_in_browser']
CRITICAL = ['manifest.json', 'requirements-dev.txt', 'Analizador_YuGiOh.html', 'updates/app-version.json', 'src', 'tools', 'tests', '.github']
SHA256 = re.compile(r'[a-f0-9]{64}\Z')
COMMIT = re.compile(r'[a-f0-9]{40}\Z')

class Steps(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []

    def handle_starttag(self, tag, attrs):
        if tag == 'check-step':
            self.rows.append(dict(attrs))

class Annotations(HTMLParser):
    """Read annotation titles and rendered bodies, without scraping unrelated JSON."""
    VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
            'link', 'meta', 'param', 'source', 'track', 'wbr'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.rows = [], []
        self.current = None
        self.title_depth = self.body_depth = None

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag not in self.VOID:
            self.stack.append(tag)
        if tag == 'annotation-message':
            self.current = {'title': [], 'body': [], 'href': None}
            self.title_depth = self.body_depth = None
        if self.current is None:
            return
        if tag == 'a' and self.current['href'] is None:
            self.current['href'] = values.get('href')
        if tag == 'strong' and self.body_depth is None:
            self.title_depth = len(self.stack)
        if 'annotation-message.annotationContainer' in values.get('data-target', '').split():
            self.body_depth = len(self.stack)
        if tag == 'br' and self.body_depth is not None:
            self.current['body'].append('\n')

    def handle_endtag(self, tag):
        depth = len(self.stack)
        if self.current is not None:
            if self.title_depth == depth and tag == 'strong':
                self.title_depth = None
            if self.body_depth == depth:
                self.body_depth = None
            if tag == 'annotation-message':
                self.rows.append({'title': ''.join(self.current['title']).strip(),
                                  'body': ''.join(self.current['body']).strip(),
                                  'href': self.current['href']})
                self.current = None
                self.title_depth = self.body_depth = None
        if tag in self.stack:
            index = len(self.stack) - 1 - self.stack[::-1].index(tag)
            del self.stack[index:]

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in self.VOID:
            self.handle_endtag(tag)

    def handle_data(self, data):
        if self.current is not None:
            if self.title_depth is not None:
                self.current['title'].append(data)
            if self.body_depth is not None:
                self.current['body'].append(data)


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def git(*args):
    allowed = {'show', 'ls-tree', 'archive', 'diff', 'ls-files', 'rev-parse'}
    require(args and args[0] in allowed, 'Observer Git command is not read-only')
    result = subprocess.run(['git', *args], cwd=REPO, capture_output=True,
                            env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'})
    require(result.returncode == 0, 'Read-only Git operation failed: ' + args[0])
    return result.stdout


def command_nodes(runner):
    parsed = ast.parse(runner)
    values = [node.value for node in ast.walk(parsed) if isinstance(node, ast.Assign)
              and any(isinstance(target, ast.Name) and target.id == 'commands' for target in node.targets)]
    require(len(values) == 1 and isinstance(values[0], ast.List), 'Expected exactly one explicit commands list')
    nodes = values[0].elts
    require(all(isinstance(node, ast.Tuple) and len(node.elts) == 2 for node in nodes), 'Malformed command entries')
    names = [ast.literal_eval(node.elts[0]) for node in nodes]
    require(len(names) == len(set(names)) and all(isinstance(name, str) for name in names), 'Duplicate or invalid command names')
    return names, [ast.dump(node, include_attributes=False) for node in nodes]


def runner_proof(runner, reviewed_sha=None):
    require(digest(Path('/workspace/r24-validation/observe-ci.py').read_bytes()) == ADAPTED_R24_OBSERVER_SHA256,
            'Accepted R24 observer reference pin failed')
    actual = digest(runner)
    if reviewed_sha is not None:
        require(SHA256.fullmatch(reviewed_sha), 'Reviewed runner hash must be an explicit SHA256')
        require(actual == reviewed_sha, 'Runner differs from explicitly reviewed complete source')
    old = git('show', BASELINE_COMMIT + ':tests/run_all.py')
    require(digest(old) == BASELINE_RUNNER_SHA256, 'R24 baseline runner pin failed')
    old_names, old_nodes = command_nodes(old)
    names, nodes = command_nodes(runner)
    require(len(old_names) == 93 and len(names) == 102, 'Expected 93 retained and 102 current command groups')
    retained = [(name, node) for name, node in zip(names, nodes) if name in old_names]
    require(retained == list(zip(old_names, old_nodes)), 'An old command, argv, or relative order changed')
    require(names == NEW_GROUPS + old_names, 'Unexpected new command groups or command order')
    for token in [b"rows.append({'name':'source_syntax','pass':True", b"'pass':all(row['pass'] for row in rows)",
                  b"rows.append({'name':'artifact_unchanged_during_tests','pass':actual==build['htmlSha256']})",
                  b"return 0 if report['pass'] else 1", b"(ROOT/'src/vendor').rglob('*.js')"]:
        require(token in runner, 'Runner lost an aggregate, artifact, or vendor syntax check')
    return {'runnerSha256': actual, 'reviewedRunnerSha256': reviewed_sha,
            'runnerExactReviewedSourceVerified': reviewed_sha is not None,
            'baselineRunnerCommit': BASELINE_COMMIT, 'baselineRunnerSha256': BASELINE_RUNNER_SHA256,
            'adaptedFromAcceptedR24ObserverSha256': ADAPTED_R24_OBSERVER_SHA256,
            'previousCommandsPreserved': True, 'previousCommandArgvAndOrderPreserved': True,
            'commandGroups': len(names), 'commandNames': names, 'totalGroups': len(names) + 2,
            'additionalMandatoryGroups': ['source_syntax', 'artifact_unchanged_during_tests'],
            'allGroupsMustPassForRunnerExitZero': True}


def workflow_proof(raw, expected_path, publisher, publisher_tests):
    expected = Path(expected_path).read_bytes()
    require(raw == expected, 'Workflow differs from supplied frozen reviewed YAML')
    current = yaml.safe_load(raw)
    old = yaml.safe_load(git('show', BASELINE_COMMIT + ':.github/workflows/verify-html.yml'))
    require(current['permissions'] == {'contents': 'read'}, 'Default workflow permission must be read-only')
    require(set(current['jobs']) == {'verify', 'publish'}, 'Expected separate verify and publish jobs')
    verify, previous = current['jobs']['verify'], old['jobs']['verify']
    require(verify.get('permissions', current['permissions']) == {'contents': 'read'}, 'Verify received write permission')
    require(verify['runs-on'] == 'ubuntu-24.04' and verify['timeout-minutes'] == 100, 'Verify runtime budget changed')
    require(verify['container'] == {'image': PREBUILT_IMAGE, 'options': '--shm-size=1g'}, 'Pinned three-browser image changed')
    require(verify['defaults'] == {'run': {'shell': 'bash'}} and verify['env'] == previous['env'], 'Verify runtime environment changed')
    require(len(verify['steps']) == len(previous['steps']) == 15 and verify['steps'][:3] == previous['steps'][:3], 'Verify setup steps changed')
    named = {step['name']: step for step in verify['steps'] if 'name' in step}
    old_named = {step['name']: step for step in previous['steps'] if 'name' in step}
    require(set(named) == set(REQUIRED) | {'Publicar el resultado vinculado de CI', 'Guardar los informes'}, 'Mandatory gate set changed')
    for name in REQUIRED:
        require(set(named[name]) == {'name', 'timeout-minutes', 'run'}, 'Mandatory gate has unexpected condition/options: ' + name)
        expected_step = json.loads(json.dumps(old_named[name]).replace('R24', 'R25'))
        require(named[name] == expected_step, 'Mandatory gate command or budget changed: ' + name)
    require(named['Ejecutar pruebas del entregable']['timeout-minutes'] == 70, 'Full runner budget changed')
    require(named['Guardar los informes'] == old_named['Guardar los informes'], 'Evidence upload changed')
    registration = named['Registrar la ruta de Chromium para las pruebas existentes']['run']
    require('python tests/browser_offline.py --probe --output tests/native-offline-preflight-results.json' in registration, 'Native offline preflight missing')
    require("['git', 'config', '--global', '--add', 'safe.directory', str(workspace_directory)]" in registration, 'Exact-workspace Git trust guard missing')
    summary = named['Publicar el resultado vinculado de CI']
    require(summary.get('if') == 'always()' and summary['timeout-minutes'] == 1, 'Compact summary conditions changed')
    for token in ['R25_CI_RESULT', 'expected_groups = len(command_lists[0].elts) + 2',
                  'len(rows) == expected_groups', "assert result['pass'] is True", "'expectedGroups': expected_groups",
                  "hashlib.sha256(raw).hexdigest()", "os.environ.get('GITHUB_SHA')", "os.environ.get('GITHUB_RUN_ID')"]:
        require(token in summary['run'], 'Compact summary lost a required binding/count gate')
    publish = current['jobs']['publish']
    require(publish['needs'] == 'verify' and publish['permissions'] == {'contents': 'write'}, 'Publishing must depend on read-only verification')
    condition = ' '.join(publish['if'].split())
    require(condition == "github.event_name == 'push' && github.repository == 'socramgns/MODERN' && startsWith(github.ref, 'refs/heads/entrega/analizador-yugioh-estable')", 'Publish event/repository/branch guard changed')
    require(publish['concurrency'] == {'group': 'ygo-application-update-feed', 'cancel-in-progress': False}, 'Feed concurrency guard changed')
    require(publish['runs-on'] == 'ubuntu-24.04' and publish['timeout-minutes'] == 10, 'Publisher environment changed')
    require(len(publish['steps']) == 3, 'Unexpected publishing operations')
    require(publish['steps'][0] == {'uses': 'actions/checkout@v4', 'with': {'ref': '${{ github.sha }}', 'fetch-depth': 1, 'persist-credentials': True}}, 'Publisher source checkout is not exact')
    require(publish['steps'][1] == {'uses': 'actions/setup-python@v5', 'with': {'python-version': '3.12'}}, 'Publisher interpreter changed')
    step = publish['steps'][2]
    require(step['name'] == PUBLISH_STEP and step['env'] == {'YGO_SOURCE_COMMIT': '${{ github.sha }}', 'YGO_SOURCE_BRANCH': '${{ github.ref_name }}'}, 'Publisher source environment changed')
    require(' '.join(step['run'].split()) == 'python tools/publish_update_feed.py --source-commit "$YGO_SOURCE_COMMIT" --source-branch "$YGO_SOURCE_BRANCH"', 'Unexpected publishing command')
    require(digest(publisher) == REVIEWED_PUBLISHER_SHA256, 'Publisher differs from reviewed fixed-branch source')
    require(digest(publisher_tests) == REVIEWED_PUBLISHER_TEST_SHA256, 'Publisher tests differ from reviewed source')
    for step in verify['steps']:
        run = step.get('run', '')
        if run.startswith("python - <<'PY'\n"):
            ast.parse(run.split('\n', 1)[1].rsplit('\nPY', 1)[0])
    receipt_path = Path('/workspace/r23-validation/playwright-image-receipt.json')
    manifest_path = Path('/workspace/r23-validation/playwright-image-manifest.json')
    receipt, registry_manifest = json.loads(receipt_path.read_bytes()), manifest_path.read_bytes()
    require(receipt['pinnedImage'] == PREBUILT_IMAGE and receipt['contentDigestVerified'] is True
            and receipt['tlsVerificationDisabled'] is False and receipt['manifestSha256'] == digest(registry_manifest) == PREBUILT_IMAGE.rsplit(':', 1)[1], 'Stored official-image receipt pin failed')
    return {'workflowSha256': digest(raw), 'expectedWorkflowPath': str(Path(expected_path).resolve()),
            'workflowByteExactExpectedTemplate': True, 'mandatoryGateCommandsUnchanged': True,
            'requiredStepNames': REQUIRED, 'setupStrategy': 'PINNED_OFFICIAL_PLAYWRIGHT_IMAGE',
            'runtimeDeclaredPinnedImage': PREBUILT_IMAGE, 'officialImageVerified': True,
            'officialImageVerificationScope': 'RECHECKED_STORED_REGISTRY_MANIFEST_NOT_NEW_REGISTRY_RETRIEVAL',
            'officialImageSmokeRequiredInCi': True, 'nativeOfflinePreflightRequiredInCi': True,
            'verifyReadOnly': True, 'publishWriteOnlyInSeparateJob': True,
            'publisherSha256': digest(publisher), 'publisherTestsSha256': digest(publisher_tests),
            'publisherFixedFeedNormalNonForcePushReviewedSourceVerified': True,
            'feedBytesRetrievedByThisObserver': False}


def committed_files(commit):
    archive = git('archive', '--format=tar', commit, 'manifest.json', 'tools', 'src')
    with tarfile.open(fileobj=BytesIO(archive), mode='r:') as bundle:
        require(all(not entry.issym() and not entry.islnk() for entry in bundle), 'Build inputs contain a symbolic link')
        return {entry.name: bundle.extractfile(entry).read() for entry in bundle
                if entry.isfile() and '__pycache__' not in Path(entry.name).parts}


def source_proof(commit, expected_workflow, reviewed_runner_sha=None, working=False):
    read = (lambda path: (REPO / path).read_bytes()) if working else (lambda path: git('show', commit + ':' + path))
    runner = runner_proof(read('tests/run_all.py'), reviewed_runner_sha)
    workflow = workflow_proof(read('.github/workflows/verify-html.yml'), expected_workflow,
                              read('tools/publish_update_feed.py'), read('tests/publish_update_feed.py'))
    require(digest(read('tests/browser_offline.py')) == NATIVE_OFFLINE_HELPER_SHA256, 'Native offline helper exact pin failed')
    if working:
        files = {str(path.relative_to(REPO)): path.read_bytes()
                 for path in [REPO / 'manifest.json'] + list((REPO / 'tools').rglob('*')) + list((REPO / 'src').rglob('*'))
                 if path.is_file() and '__pycache__' not in path.parts}
        paths = list(files)
    else:
        files = committed_files(commit)
        paths = git('ls-tree', '-r', '--name-only', commit).decode().splitlines()
    javascript = [path for path in paths if path.endswith('.js') and path.startswith(('src/scripts/', 'src/modules/', 'src/app/', 'src/vendor/'))]
    vendor = [path for path in javascript if path.startswith('src/vendor/')]
    require(len(javascript) == 141 and len(vendor) == 1, 'Expected 140 application/module/script files plus one vendored JS parser')
    order = ['manifest.json'] + sorted((path for path in files if path.startswith('tools/')), key=Path) + sorted((path for path in files if path.startswith('src/')), key=Path)
    fingerprint = hashlib.sha256()
    for path in order:
        fingerprint.update(path.encode() + b'\0' + files[path] + b'\0')
    require(files['src/vendor/sqlite/sql-wasm.wasm'].startswith(b'\0asm'), 'Binary SQLite WASM build input missing')
    manifest = json.loads(files['manifest.json'])
    require(manifest['revision'] == REVISION, 'Unexpected revision')
    extensions = manifest['extensions']
    require(extensions.index('src/app/update-store.js') < extensions.index('src/app/catalog.js'), 'Store must load before catalogue')
    update_modules = ['src/app/catalog-updater.js', 'src/app/banlist-updater.js', 'src/app/app-updater.js', 'src/app/updates.js']
    require([extensions.index(path) for path in update_modules] == sorted(extensions.index(path) for path in update_modules), 'Updater module order changed')
    require(extensions.index('src/vendor/sqlite/sql-wasm.js') < extensions.index(update_modules[0]), 'Vendored parser must precede updater')
    artifact = read('Analizador_YuGiOh.html')
    match = re.search(rb'window\.YGO_BUILD_MANIFEST=(\{[^\n]+\});\nwindow\.YGO_CATALOG_MANIFEST=', artifact)
    require(match, 'No recognized embedded build manifest in HTML')
    embedded = json.loads(match[1])
    require(embedded['buildId'] == fingerprint.hexdigest() and embedded['revision'] == manifest['revision'], 'HTML does not match complete build inputs including binary vendor bytes')
    require(embedded['scope']['ranking'] == 'STRUCTURAL_PROVISIONAL' and embedded['scope']['universalCertified'] is False, 'Provisional scope changed')
    release = json.loads(read('updates/app-version.json'))
    require(release == {'schema': 'ygo-application-release/v1', 'revision': manifest['revision'], 'buildId': embedded['buildId'],
                        'htmlSha256': digest(artifact), 'bytes': len(artifact), 'htmlPath': 'Analizador_YuGiOh.html'}, 'Committed application feed manifest and HTML are incoherent')
    if working:
        changed, untracked = [], []
    else:
        changed = git('diff', '--name-only', commit, '--', *CRITICAL).decode().splitlines()
        untracked = git('ls-files', '--others', '--exclude-standard', '--', *CRITICAL).decode().splitlines()
    return {**runner, **workflow, 'candidateCommit': commit if not working else None,
            'sourceMode': 'WORKING_TREE_PREPARATION_ONLY' if working else 'COMMITTED_BYTES',
            'acceptanceEligible': not working and reviewed_runner_sha is not None,
            'nativeOfflineHelperSha256': NATIVE_OFFLINE_HELPER_SHA256, 'nativeOfflineHelperExactSourceVerified': True,
            'sourceJavaScriptFiles': len(javascript), 'applicationJavaScriptFiles': len(javascript) - len(vendor),
            'vendorJavaScriptFiles': vendor, 'binaryVendorIncludedInFingerprint': True,
            'revision': manifest['revision'], 'buildId': embedded['buildId'], 'htmlSha256': digest(artifact), 'bytes': len(artifact),
            'embeddedBuildManifest': embedded, 'applicationReleaseManifest': release,
            'committedBuildInputsFingerprintVerified': not working,
            'currentCodeTestsWorkflowUnchanged': not working and not changed and not untracked,
            'currentCriticalDifferences': changed, 'currentUntrackedCriticalFiles': untracked}


class Jobs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.current, self.rows = None, []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'streaming-graph-job':
            self.current = {'name': attrs.get('data-job-id'), 'concluded': attrs.get('data-concluded') == 'true',
                            'path': None, 'successSignature': False}
        if self.current is not None:
            if tag == 'a' and 'WorkflowJob-title' in attrs.get('class', '').split():
                self.current['path'] = attrs.get('href')
            if tag == 'svg' and attrs.get('aria-label', '').strip().startswith('completed successfully:'):
                self.current['successSignature'] = True

    def handle_endtag(self, tag):
        if tag == 'streaming-graph-job' and self.current is not None:
            self.rows.append(self.current)
            self.current = None


def compact_ci_result(page, proof, commit, run_id, verify_job_path):
    parser = Annotations()
    parser.feed(page)
    rows = [row for row in parser.rows if row['title'] == 'R25_CI_RESULT']
    result = {'requiredForAcceptance': True, 'observed': bool(rows), 'pass': False, 'bindingVerified': False,
              'scope': 'ACTUAL_COMPACT_ANNOTATION_NOT_INDIVIDUAL_RAW_TEST_ROWS', 'issues': [],
              'fullRawReportDownloaded': False, 'upstreamRawReportHashRecomputed': False}
    if len(rows) != 1:
        result['issues'] = ['CI_RESULT_MISSING' if not rows else 'CI_RESULT_DUPLICATED']
        return result
    row, body = rows[0], rows[0]['body']
    result.update({'annotationHref': row['href'], 'bodyCharacters': len(body)})
    if len(body) > 4096:
        result['issues'] = ['CI_RESULT_EXCEEDS_ANNOTATION_LIMIT']
        return result
    result.update({'compactPayloadText': body, 'compactPayloadSha256': digest(body.encode())})
    try:
        payload = json.loads(body)
    except (TypeError, ValueError):
        result['issues'] = ['CI_RESULT_INVALID_OR_TRUNCATED_JSON']
        return result
    if not isinstance(payload, dict):
        result['issues'] = ['CI_RESULT_OBJECT_REQUIRED']
        return result
    checks = [('CI_RESULT_SCHEMA_MISMATCH', payload.get('schema') == 'ygo-ci-result-summary/v1'),
              ('CI_RESULT_SOURCE_COMMIT_MISMATCH', payload.get('sourceCommit') == commit),
              ('CI_RESULT_SOURCE_RUN_MISMATCH', payload.get('sourceRun') == run_id),
              ('CI_RESULT_BUILD_MISMATCH', payload.get('buildId') == proof['buildId']),
              ('CI_RESULT_HTML_HASH_MISMATCH', payload.get('htmlSha256') == proof['htmlSha256']),
              ('CI_RESULT_GROUP_COUNT_MISMATCH', type(payload.get('groups')) is int and payload['groups'] == proof['totalGroups'] == 104),
              ('CI_RESULT_EXPECTED_GROUP_COUNT_MISMATCH', type(payload.get('expectedGroups')) is int and payload['expectedGroups'] == 104),
              ('CI_RESULT_BUILD_BINDING_NOT_CONFIRMED', payload.get('buildBindingMatches') is True),
              ('CI_RESULT_RAW_REPORT_HASH_INVALID', isinstance(payload.get('rawReportSha256'), str) and bool(SHA256.fullmatch(payload['rawReportSha256']))),
              ('CI_RESULT_PASS_TYPE_INVALID', type(payload.get('pass')) is bool),
              ('CI_RESULT_FAILED_GROUPS_INVALID', isinstance(payload.get('failed'), list) and all(isinstance(name, str) for name in payload.get('failed', []))),
              ('CI_RESULT_ANNOTATION_VERIFY_JOB_LINK_MISMATCH', bool(verify_job_path) and bool(re.fullmatch(re.escape(verify_job_path) + r'#step:\d+:\d+', row['href'] or '')))]
    result['payload'] = payload
    result['issues'] = [name for name, passed in checks if not passed]
    result['bindingVerified'] = not result['issues']
    result['reportedPass'] = payload.get('pass') is True
    result['upstreamRawReportSha256'] = payload.get('rawReportSha256')
    if payload.get('pass') is not True:
        result['issues'].append('CI_RESULT_VALIDATION_REPORT_DID_NOT_PASS')
    if payload.get('failed') != []:
        result['issues'].append('CI_RESULT_HAS_FAILED_GROUPS')
    result['pass'] = not result['issues']
    return result


def safe_public_url(url):
    require(isinstance(url, str) and re.fullmatch(r'https://github\.com/socramgns/MODERN/actions/runs/\d+(?:/job/\d+)?', url),
            'Only exact public HTTPS run/job HTML URLs are allowed')
    return url


class ScopedRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        safe_public_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, path):
    safe_public_url(url)
    request = urllib.request.Request(url, headers={'User-Agent': 'MODERN-R25-public-CI-readonly-observer/1'})
    opener = urllib.request.build_opener(ScopedRedirects())
    # The default HTTPS handler validates certificates; TLS is never bypassed.
    with opener.open(request, timeout=40) as response:
        data, status, resolved = response.read(4 * 1024 * 1024 + 1), response.status, response.geturl()
        require(status == 200 and len(data) <= 4 * 1024 * 1024, 'Invalid or oversized public HTML response')
        require(resolved == url, 'Run/job URL redirected to another resource')
        content_type = response.headers.get_content_type()
        require(content_type in {'text/html', 'application/xhtml+xml'}, 'Public response is not HTML')
    path.write_bytes(data)
    return {'url': url, 'resolvedUrl': resolved, 'httpStatus': status, 'contentType': content_type,
            'path': str(path), 'sha256': digest(data), 'bytes': len(data), 'tlsVerificationDisabled': False}, data.decode('utf-8')


def step_verified(row, commit):
    if row.get('data-conclusion') != 'success' or 'data-job-completed' not in row:
        return False
    if not re.fullmatch(r'/socramgns/MODERN/commit/' + re.escape(commit) + r'/checks/\d+/logs/\d+', row.get('data-log-url', '')):
        return False
    try:
        start = datetime.fromisoformat(row['data-started-at'].replace('Z', '+00:00'))
        end = datetime.fromisoformat(row['data-completed-at'].replace('Z', '+00:00'))
        return start.tzinfo is not None and end.tzinfo is not None and start <= end <= datetime.now(timezone.utc)
    except (KeyError, TypeError, ValueError):
        return False


def job_proof(document, graph_row, commit, required):
    parser = Steps()
    parser.feed(document)
    selected = [row for row in parser.rows if row.get('data-name') in required]
    complete = [row for row in parser.rows if row.get('data-name') == 'Complete job']
    valid = (graph_row['concluded'] and graph_row['successSignature'] and len(selected) == len(required)
             and len({row.get('data-name') for row in selected}) == len(required)
             and all(step_verified(row, commit) for row in selected)
             and len(complete) == 1 and step_verified(complete[0], commit)
             and not any(row.get('data-conclusion') in {'failure', 'cancelled', 'timed_out', 'action_required'} for row in parser.rows))
    return {'name': graph_row['name'], 'jobPath': graph_row['path'], 'requiredStepsVerified': bool(valid),
            'graphConcluded': graph_row['concluded'], 'graphSuccessSignature': graph_row['successSignature'],
            'requiredSteps': selected,
            'allStepStates': [{'name': row.get('data-name'), 'conclusion': row.get('data-conclusion'),
                               'startedAt': row.get('data-started-at'), 'completedAt': row.get('data-completed-at')} for row in parser.rows]}


class ObservationPending(Exception):
    pass


def observe(commit, run_url, out, expected_workflow, runner_sha):
    out.mkdir(parents=True, exist_ok=True)
    run_id = run_url.rsplit('/', 1)[1]
    report = {'schema': 'ygo-r25-public-ci-observation/v1', 'observedAt': datetime.now(timezone.utc).isoformat(),
              'candidateCommit': commit, 'runUrl': run_url, 'transport': 'PUBLIC_GITHUB_HTML', 'apiUsed': False,
              'individualRemoteReportsDownloaded': False, 'fullRawReportDownloaded': False,
              'feedBytesRetrievedByThisObserver': False, 'feedPublicationBytesVerified': False,
              'pass': False, 'conclusion': 'unknown', 'sourceRunnerGroupCountVerified': False}
    try:
        proof = source_proof(commit, expected_workflow, runner_sha)
        report['sourceProof'] = proof
        report['sourceRunnerGroupCountVerified'] = True
        run_receipt, page = fetch(run_url, out / (commit + '-run-' + run_id + '.html'))
        report['run'] = run_receipt
        report['commitFoundInRun'] = bool(re.search(r'href=[\"\'][^\"\']*/socramgns/MODERN/commit/' + re.escape(commit) + r'[\"\']', page))
        labels = [html.unescape(value).strip() for value in re.findall(r'<span class="h4 color-fg-default">([^<]+)</span>', page)]
        report['visibleStatus'] = labels
        for label, state in [('Failure', 'failure'), ('Cancelled', 'cancelled'), ('Success', 'success'), ('Queued', 'queued'), ('In progress', 'in_progress')]:
            if label in labels:
                report['conclusion'] = state
                break
        graph = Jobs()
        graph.feed(page)
        selected = [row for row in graph.rows if row['name'] in {'verify', 'publish'}]
        if len(selected) < 2 and report['conclusion'] in {'queued', 'in_progress'}:
            raise ObservationPending('Both graph jobs have not been allocated yet')
        require(len(selected) == 2 and {row['name'] for row in selected} == {'verify', 'publish'}, 'Distinct verify and publish graph jobs are required')
        report['jobs'] = []
        for row in selected:
            if not row['path'] and report['conclusion'] in {'queued', 'in_progress'}:
                raise ObservationPending('A pending graph job has no public job page yet')
            require(re.fullmatch(r'/socramgns/MODERN/actions/runs/' + re.escape(run_id) + r'/job/\d+', row['path'] or ''), 'Job link does not match source run')
            job_id = row['path'].rsplit('/', 1)[1]
            receipt, document = fetch('https://github.com' + row['path'], out / (commit + '-job-' + job_id + '.html'))
            required = REQUIRED + ['Publicar el resultado vinculado de CI'] if row['name'] == 'verify' else [PUBLISH_STEP]
            report['jobs'].append({**receipt, **job_proof(document, row, commit, required)})
        verify = next(row for row in report['jobs'] if row['name'] == 'verify')
        publish = next(row for row in report['jobs'] if row['name'] == 'publish')
        compact = compact_ci_result(page, proof, commit, run_id, verify['jobPath'])
        report['compactCiResult'] = compact
        if compact.get('compactPayloadText') is not None:
            target = out / (commit + '-run-' + run_id + '-ci-result-summary.json')
            target.write_text(compact['compactPayloadText'])
            compact['compactSummaryPath'], compact['compactSummaryFileSha256'] = str(target), digest(target.read_bytes())
        report['compactCiResultVerified'] = compact['pass']
        report['verifyJobSucceeded'] = verify['requiredStepsVerified']
        report['publishJobSucceeded'] = publish['requiredStepsVerified']
        report['officialImageSmokeVerifiedInCi'] = verify['requiredStepsVerified']
        report['nativeOfflinePreflightVerifiedInCi'] = verify['requiredStepsVerified']
        report['workspaceGitRuntimeVerifiedInCi'] = verify['requiredStepsVerified']
        report['pass'] = bool(report['commitFoundInRun'] and report['conclusion'] == 'success'
                              and proof['acceptanceEligible'] and proof['currentCodeTestsWorkflowUnchanged']
                              and compact['pass'] and verify['requiredStepsVerified'] and publish['requiredStepsVerified'])
    except ObservationPending as error:
        report['pendingReason'] = str(error)
    except Exception as error:
        report['errorType'], report['error'] = type(error).__name__, str(error)
    encoded = json.dumps(report, ensure_ascii=False, indent=2) + '\n'
    (out / 'remote-acceptance-observation.json').write_text(encoded)
    (out / (commit + '-run-' + run_id + '-observation.json')).write_text(encoded)
    with (out / 'observations.jsonl').open('a') as history:
        history.write(json.dumps(report, ensure_ascii=False) + '\n')
    print(json.dumps({key: report.get(key) for key in ['observedAt', 'pass', 'candidateCommit', 'runUrl', 'conclusion',
                                                     'verifyJobSucceeded', 'publishJobSucceeded', 'compactCiResultVerified', 'errorType', 'error']}, ensure_ascii=False), flush=True)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--commit', help='Exact full lowercase source commit SHA; required for acceptance')
    parser.add_argument('--run', help='Public HTTPS Actions run URL; not an API URL')
    parser.add_argument('--expected-workflow', type=Path, required=True, help='External frozen reviewed YAML copy')
    parser.add_argument('--reviewed-runner-sha256', help='Explicit hash of the reviewed complete R25 runner')
    parser.add_argument('--expected-source', type=Path, help='Explicit trusted expected JSON containing runnerSha256 and optionally workflowSha256')
    parser.add_argument('--output-dir', type=Path, default=DEFAULT_OUT)
    parser.add_argument('--source-only', action='store_true', help='Read-only source validation; does not accept remote CI')
    parser.add_argument('--working-tree', action='store_true', help='Precommit preparation only, always acceptanceEligible:false')
    parser.add_argument('--loop', action='store_true', help='Repeat pending HTML observations every 50 seconds')
    args = parser.parse_args()
    expected = json.loads(args.expected_source.read_text()) if args.expected_source else {}
    if args.reviewed_runner_sha256 and expected.get('runnerSha256'):
        require(args.reviewed_runner_sha256 == expected['runnerSha256'], 'Explicit runner pin conflicts with trusted source JSON')
    runner_sha = args.reviewed_runner_sha256 or expected.get('runnerSha256')
    if expected.get('workflowSha256'):
        require(digest(args.expected_workflow.read_bytes()) == expected['workflowSha256'], 'Expected workflow does not match trusted source JSON')
    if not args.working_tree and not (args.commit and COMMIT.fullmatch(args.commit) and runner_sha and SHA256.fullmatch(runner_sha)):
        parser.error('Acceptance/committed source mode needs --commit and an explicit reviewed runner SHA256')
    if args.working_tree and not args.source_only:
        parser.error('--working-tree requires --source-only; it can never observe or accept a release')
    if args.source_only:
        args.output_dir.mkdir(parents=True, exist_ok=True)
        result = {'schema': 'ygo-r25-source-preparation/v1', 'observedAt': datetime.now(timezone.utc).isoformat(),
                  'pass': False, 'remoteCiAccepted': False, 'apiUsed': False}
        try:
            result['sourceProof'] = source_proof(args.commit, args.expected_workflow, runner_sha, args.working_tree)
            result['sourceChecksPass'] = True
        except Exception as error:
            result.update({'sourceChecksPass': False, 'errorType': type(error).__name__, 'error': str(error)})
        (args.output_dir / 'candidate-source-proof.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
        print(json.dumps({key: result.get(key) for key in ['observedAt', 'pass', 'sourceChecksPass', 'remoteCiAccepted', 'errorType', 'error']}))
        return 0 if result['sourceChecksPass'] else 1
    if not args.run:
        parser.error('Remote mode requires --run')
    safe_public_url(args.run)
    require('/job/' not in args.run, '--run must be a run URL')
    while True:
        result = observe(args.commit, args.run, args.output_dir, args.expected_workflow, runner_sha)
        if not args.loop or result['pass'] or result.get('conclusion') in {'success', 'failure', 'cancelled'} or result.get('error'):
            return 0 if result['pass'] else 1
        time.sleep(50)


if __name__ == '__main__':
    raise SystemExit(main())


"""Prepare accepted R36 documentation only after exact immutable gates pass.

This one-shot writer is kept outside the repository. Importing this module does
not execute it. All configuration, gate and preservation checks precede writes.
It does not mutate application sources, HTML, Git state, global HTML or backups.
"""
from pathlib import Path
import csv
import datetime
import hashlib
import io
import json
import os
import re
import subprocess

ROOT = Path('/workspace/MODERN-r36')
BASE = Path('/workspace/r36-release-validation')
HISTORY = Path('/workspace/r36-validation')
HISTORY2 = Path('/workspace/r36-final-validation')
CANCELLED_SOURCE = 'be2d3ccb83a429572d43552c55982cf6043bbd7a'
CANCELLED_RUN = '49689629995'
FIXES = Path('/workspace/r36-fix-validation')
PREVIOUS_DOCS = '6422a94d89cdd7d6f16b46368779e699fefe0686'
FAILED_SOURCE = 'f6c2c3b57a10399915cd59fda11e665c8edf1423'
FAILED_RUN = '49635216018'
REFERENCE_SHA = 'aa53a50c382c8fbdebc5645160b819c1470a89c52fa249fa234b8c198c95be16'
POLICY_KEYS = {'tcg', 'tcgTraditional', 'ocg', 'master', 'duelLinksSpeed',
               'duelLinksRush', 'rush', 'speedDuel', 'goat', 'timeWizard'}
REQUIRED_BASELINE_LISTS = {'tcg', 'tcgTraditional', 'ocg'}
GATES = ('ci/acceptance.json', 'diagnostic/acceptance.json', 'live-technical-data.json',
         'frozen-source-review.json', 'reproducible-build.json',
         'release/published-feed/receipt.json', 'release/live-program-download/receipt.json')
CURRENT_DOCS = {'README.md', 'docs/ESTADO_PROYECTO.md', 'docs/DESARROLLO.md',
                'evidence/README.md', 'evidence/project-criteria.json',
                'evidence/release-acceptance.json', 'evidence/remote-acceptance.json'}
ALLOWED_DOCS = CURRENT_DOCS | {'CAMBIOS.md', 'docs/CAMBIOS_REVISION36.md'}
SKIP_DIRS = {'reproducible-source', '__pycache__', '.git', '.cache', 'cache',
             'caches', 'node_modules', '.npm', 'browser-profile', 'user-data-dir'}
EXTENSIONS = {'.json', '.log', '.py', '.png', '.txt', '.md', '.csv'}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def plain(path):
    path = Path(path)
    require(path.is_file() and not path.is_symlink(), 'Expected regular file: ' + str(path))
    return path.read_bytes()


def read(path):
    return json.loads(plain(path))


def jb(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode()


def git(*args):
    return subprocess.check_output(['git', '-c', 'core.fsmonitor=false',
                                   '-c', 'core.hooksPath=/dev/null', *args], cwd=ROOT)


def rel(name):
    value = Path(name)
    require(name and not value.is_absolute() and '..' not in value.parts, 'Unsafe relative path')
    return value


def names():
    return [os.fsdecode(p) for p in git('ls-files', '-z').split(b'\0') if p]


def fingerprint(path):
    if path.is_symlink():
        return sha(os.fsencode(os.readlink(path)))
    return sha(plain(path))


def tree_files(directory):
    result = []
    for path in sorted(directory.rglob('*')):
        relative = path.relative_to(directory)
        if any(part in SKIP_DIRS for part in relative.parts):
            continue
        require(not path.is_symlink(), 'Validation symlink refused: ' + str(path))
        if path.is_file() and (path.suffix.lower() in EXTENSIONS
                               or path.name.endswith('.before-policy-absence-amendment')):
            result.append((path, relative))
    return result


def all_checks(report, expected=None):
    rows = report.get('checks', [])
    require(report.get('pass') is True and (expected is None or len(rows) == expected),
            'Required report/count did not pass')
    require(rows and all(row.get('pass') is True for row in rows), 'Required report has failed checks')




def check_current_gate_scope(reports, cfg):
    for name, report in reports.items():
        for key in ('revision', 'sourceBranch', 'bytes'):
            if key in report:
                require(report[key] == cfg[key], 'Wrong gate identity: ' + name + ':' + key)
    ci = reports['ci/acceptance.json']
    require(all(ci.get('checks', {}).get(key) is True for key in
                ('three_real_browser_startups', 'seven_native_offline_controls', 'native_git_control')),
            'Native main CI controls are required')
    diag_cfg = read(BASE / 'diagnostic-source.json')
    for key in ('revision', 'sourceBranch', 'sourceCommit', 'buildId', 'htmlSha256',
                'bytes', 'requiredGroups', 'expectedGroups', 'bindingState'):
        require(diag_cfg.get(key) == cfg[key], 'Wrong diagnostic configuration: ' + key)
    require(diag_cfg.get('mainRunId') == cfg['runId']
            and type(diag_cfg.get('runId')) is int and diag_cfg['runId'] > 0,
            'Exact diagnostic and main runs must be bound')
    diag = reports['diagnostic/acceptance.json']
    require(str(diag.get('runId')) == str(diag_cfg['runId'])
            and diag.get('checks')
            and all(value is True for value in diag['checks'].values())
            and diag['checks'].get('fourteen_checks_per_engine') is True
            and diag['checks'].get('all_three_native_file_boots') is True,
            'Native diagnostic controls are incomplete')
    detail = diag.get('diagnostic', {})
    for key in ('sourceCommit', 'buildId', 'htmlSha256'):
        require(detail.get(key) == cfg[key], 'Wrong diagnostic detail identity: ' + key)
    require(str(detail.get('sourceRun')) == str(diag_cfg['runId']), 'Wrong diagnostic detail run')
    browsers = detail.get('browsers', [])
    require(sorted(row.get('engine') for row in browsers) == ['chromium', 'firefox', 'webkit']
            and all(row.get('pass') is True and row.get('tests') == row.get('passedTests') == 14
                    and row.get('fileNavigation', {}).get('verified') is True
                    and row.get('pageErrors') == [] for row in browsers),
            'Fourteen checks and native file boot in every engine required')
    live = reports['live-technical-data.json']
    require(all(live.get(key) is True for key in ('liveCheckSucceeded',
                'liveDataAndDeckRecoverAfterReload', 'allRequestedDataProvidersPassed', 'deckPreserved'))
            and live.get('pageErrors') == [] and live.get('tlsValidationDisabled') is False
            and live.get('applicationApisReplaced') is False, 'Real live provider/reload scope differs')
    download = reports['release/live-program-download/receipt.json']
    require(len(download.get('checks', [])) == 8
            and all(row.get('pass') is True for row in download['checks'])
            and download.get('sourceApplicationRevision') == '2026.12-stable.35'
            and download.get('sourceApplicationHtmlSha256') == '284dbe376e6997a5bd780b73af5e08775a19db78b0ad626bd6586c4852d1ab5b'
            and download.get('workingCopyAutomaticallyInstalled') is False
            and download.get('download', {}).get('openedOrExecuted') is False,
            'Eight actual R35 to R36 saved-download controls required')
    fixture = download.get('restrictionPersistenceFixture', {})
    require(fixture.get('workingStateUnchangedByPreparation') is True
            and fixture.get('officiallyCertified') is False, 'Baseline fixture scope differs')
    comparison = download.get('reloadComparison', {})
    baseline = comparison.get('before', {})
    identities = baseline.get('snapshots', {})
    policy_keys = {'tcg', 'tcgTraditional', 'ocg', 'master', 'duelLinksSpeed',
                   'duelLinksRush', 'rush', 'speedDuel', 'goat', 'timeWizard'}
    required_lists = {'tcg', 'tcgTraditional', 'ocg'}
    require(isinstance(identities, dict) and set(identities) == policy_keys
            and all(isinstance(identities[key], str) and identities[key] for key in required_lists)
            and all(value is None or isinstance(value, str) and bool(value) for value in identities.values())
            and comparison.get('sameBaselineState') is True and comparison.get('after') == baseline,
            'All ten policy states, including absent lists, must survive the reload')


def validate_candidate_binding(cfg):
    require(re.fullmatch('[a-f0-9]{40}', str(cfg.get('sourceCommit', ''))) is not None
            and cfg['sourceCommit'] not in {
                'f6c2c3b57a10399915cd59fda11e665c8edf1423',
                'be2d3ccb83a429572d43552c55982cf6043bbd7a'},
            'Fresh immutable source commit required; historical candidates are not accepted')
    require(type(cfg.get('runId')) is int and cfg['runId'] > 0
            and cfg['runId'] not in {49635216018, 49689629995}, 'Fresh exact main CI run required')
    require(cfg.get('bindingState') == 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN',
            'Source/run binding is still pending')
    for key in ('buildId', 'htmlSha256'):
        require(re.fullmatch('[a-f0-9]{64}', str(cfg.get(key, ''))) is not None,
                'Missing or malformed candidate identity: ' + key)
    require(type(cfg.get('bytes')) is int and cfg['bytes'] > 0, 'Exact positive HTML size required')
    require(cfg.get('runUrl') == 'https://github.com/socramgns/MODERN/actions/runs/' + str(cfg['runId']),
            'Exact source CI URL required')


def check_candidate_artifacts(cfg):
    html = plain(ROOT / 'Analizador_YuGiOh.html')
    require(len(html) == cfg['bytes'] and sha(html) == cfg['htmlSha256'], 'Candidate HTML differs from cfg')
    require(git('show', cfg['sourceCommit'] + ':Analizador_YuGiOh.html') == html,
            'Candidate HTML differs from immutable source')
    manifest = read(ROOT / 'manifest.json')
    require(manifest.get('revision') == cfg['revision'], 'Source manifest revision differs')
    generated = read(ROOT / 'dist/build-manifest.json')
    for key in ('revision', 'buildId', 'htmlSha256', 'bytes'):
        require(generated.get(key) == cfg[key], 'Generated manifest differs: ' + key)
    require(generated.get('output') == manifest.get('output')
            and plain(ROOT / rel(generated['output'])) == html,
            'Generated manifest output differs from exact HTML')
    proof_name = 'evidence/revision36/verification-source/candidate-source-proof.json'
    proof_raw = plain(ROOT / proof_name)
    require(proof_raw == git('show', cfg['sourceCommit'] + ':' + proof_name),
            'Candidate source proof differs from immutable source')
    proof = json.loads(proof_raw)
    for key in ('revision', 'sourceBranch', 'buildId', 'htmlSha256', 'bytes', 'expectedGroups'):
        require(proof.get(key) == cfg[key], 'Candidate source proof differs: ' + key)
    rows = proof.get('files', [])
    require(rows and len(rows) == len({row['path'] for row in rows}), 'Empty or duplicate source proof')
    for row in rows:
        data = plain(ROOT / rel(row['path']))
        require(len(data) == row['bytes'] and sha(data) == row['sha256']
                and data == git('show', cfg['sourceCommit'] + ':' + row['path']),
                'Candidate source proof file differs: ' + row['path'])
    return html


def main():
    cfg_raw = plain(BASE / 'source.json')
    cfg = json.loads(cfg_raw)
    require(cfg.get('revision') == '2026.12-stable.36'
            and cfg.get('sourceBranch') == 'entrega/analizador-yugioh-estable36', 'Wrong R36 identity')
    validate_candidate_binding(cfg)
    BUILD, HTML_SHA = cfg['buildId'], cfg['htmlSha256']
    preparation = read(BASE / 'finalizer-preparation-review.json')
    require(preparation.get('reviewChecksPass') is True
            and preparation.get('helper', {}).get('sha256') == sha(plain(Path(__file__)))
            and preparation.get('execution', {}).get('finalizerExecuted') is False,
            'Exact finalizer preexecution review required')
    for key in ('revision', 'buildId', 'htmlSha256', 'bytes'):
        require(preparation.get('expectedCandidateArtifact', {}).get(key) == cfg[key],
                'Reviewed candidate artifact differs: ' + key)
    require(cfg.get('bindingState') == 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN', 'Source binding pending')
    require(cfg.get('requiredGroups') == cfg.get('expectedGroups') == 138, '138 groups required')
    require(git('rev-parse', 'HEAD').decode().strip() == cfg['sourceCommit'], 'Source HEAD differs')
    require(git('branch', '--show-current').decode().strip() == cfg['sourceBranch'], 'Wrong source branch')
    require(not git('status', '--porcelain=v1', '--untracked-files=all'), 'Source must be clean')
    require(not os.path.lexists(BASE / 'documentation-finalized.json'), 'Do not finalize twice')
    require(not os.path.lexists(ROOT / 'docs/CAMBIOS_REVISION36.md'), 'R36 docs already exist')
    require(not os.path.lexists(ROOT / 'evidence/revision36/index.json'), 'R36 index already exists')

    reports, gate_hashes = {}, {}
    for name in GATES:
        raw = plain(BASE / name)
        report = json.loads(raw)
        require(report.get('pass') is True, 'Rejected gate: ' + name)
        for key in ('sourceCommit', 'buildId', 'htmlSha256'):
            require(report.get(key) == cfg[key], 'Unbound gate: ' + name + ':' + key)
        reports[name], gate_hashes[name] = report, sha(raw)
    check_current_gate_scope(reports, cfg)
    ci, diag, live, frozen, repro, feed, download = [reports[name] for name in GATES]
    compact = ci.get('compactCiResult', {})
    require(str(ci.get('run')) == str(cfg['runId']) and all(ci.get('checks', {}).values()), 'Wrong main CI')
    require(compact.get('pass') is True and compact.get('groups') == compact.get('expectedGroups') == 138
            and compact.get('failed') == [] and compact.get('buildBindingMatches') is True,
            'CI groups incomplete')
    for key in ('sourceCommit', 'buildId', 'htmlSha256'):
        require(compact.get(key) == cfg[key], 'Unbound compact CI')
    require(str(compact.get('sourceRun')) == str(cfg['runId']), 'Wrong compact run')
    require(all(ci['checks'].get(key) is True for key in
                ('three_real_browser_startups', 'seven_native_offline_controls', 'native_git_control')),
            'Native CI controls missing')
    diagnostic_cfg = read(BASE / 'diagnostic-source.json')
    require(str(diag.get('runId')) == str(diagnostic_cfg.get('runId'))
            and diagnostic_cfg.get('sourceCommit') == cfg['sourceCommit'], 'Diagnostic source/run mismatch')
    require(all(diag.get('checks', {}).values()) and diag.get('checks', {}).get('all_three_native_file_boots') is True,
            'Three native file boots required')
    browser_rows = diag.get('diagnostic', {}).get('browsers', [])
    require(sorted(row.get('engine') for row in browser_rows) == ['chromium', 'firefox', 'webkit']
            and all(row.get('pass') is True and row.get('tests') == row.get('passedTests') == 14
                    and row.get('fileNavigation', {}).get('verified') is True for row in browser_rows),
            '14 controls in all three engines required')
    require(all(live.get(key) is True for key in ('liveCheckSucceeded', 'liveDataAndDeckRecoverAfterReload',
                                               'allRequestedDataProvidersPassed')), 'Live data/reload failed')
    require(live.get('pageErrors') == [] and live.get('tlsValidationDisabled') is False
            and live.get('applicationApisReplaced') is False, 'Live validation scope differs')
    require(feed.get('bytes') == cfg['bytes'] and feed.get('exactCommittedBytes') is True, 'Published bytes differ')
    all_checks(download, 8)
    require(download.get('sourceApplicationRevision') == '2026.12-stable.35'
            and download.get('sourceApplicationHtmlSha256') == '284dbe376e6997a5bd780b73af5e08775a19db78b0ad626bd6586c4852d1ab5b'
            and download.get('download', {}).get('openedOrExecuted') is False, 'Wrong download baseline/scope')
    persistence = download.get('restrictionPersistenceFixture', {})
    require(persistence.get('workingStateUnchangedByPreparation') is True
            and persistence.get('officiallyCertified') is False, 'Baseline fixture scope differs')
    baseline = download.get('reloadComparison', {}).get('before', {})
    identities = baseline.get('snapshots', {})
    # A policy can intentionally lack a list. Preserve that absence rather than
    # inventing snapshots or dropping null entries from the equality comparison.
    require(isinstance(identities, dict) and set(identities) == POLICY_KEYS
            and all(isinstance(identities[key], str) and identities[key]
                    for key in REQUIRED_BASELINE_LISTS)
            and all(value is None or isinstance(value, str) and bool(value)
                    for value in identities.values())
            and download.get('reloadComparison', {}).get('sameBaselineState') is True
            and download.get('reloadComparison', {}).get('after') == baseline,
            'All ten policy states, including absent lists, must be preserved')
    require(frozen.get('checks') and all(frozen['checks'].values()), 'Frozen review incomplete')
    require(repro.get('checks') and all(repro['checks'].values()), 'Isolated build incomplete')

    visual = read(BASE / 'reference-view.json')
    all_checks(visual)
    require(len(visual['checks']) >= 59 and visual.get('buildId') == BUILD
            and visual.get('htmlSha256') == HTML_SHA and visual.get('referenceSha256') == REFERENCE_SHA
            and visual.get('pageErrors') == [], 'Current exact-HTML visual proof required')
    model = read(BASE / 'embedded-snapshot.log')
    require(model.get('pass') is True and len(model.get('tests', [])) == 9
            and all(row.get('pass') is True for row in model['tests']), 'Nine seed models required')
    old_ci = read(HISTORY / 'ci/acceptance.json')
    require(old_ci.get('pass') is False and old_ci.get('sourceCommit') == FAILED_SOURCE
            and str(old_ci.get('run')) == FAILED_RUN
            and len(old_ci.get('compactCiResult', {}).get('failed', [])) == 6,
            'Original failed CI receipt must remain truthful')
    cancelled_cfg = read(HISTORY2 / 'source.json')
    cancelled_ci = read(HISTORY2 / 'ci/acceptance.json')
    cancelled_run = read(HISTORY2 / 'ci/run.json')
    cancelled_jobs = read(HISTORY2 / 'ci/jobs.json')
    require(cancelled_cfg.get('sourceCommit') == CANCELLED_SOURCE
            and str(cancelled_cfg.get('runId')) == CANCELLED_RUN
            and cancelled_ci.get('pass') is False
            and cancelled_ci.get('sourceCommit') == CANCELLED_SOURCE
            and str(cancelled_ci.get('run')) == CANCELLED_RUN
            and str(cancelled_run.get('id')) == CANCELLED_RUN
            and cancelled_run.get('head_sha') == CANCELLED_SOURCE
            and cancelled_run.get('conclusion') == 'cancelled',
            'Cancelled second CI attempt must retain its original identity and outcome')
    publishers = [row for row in cancelled_jobs.get('jobs', []) if row.get('name') == 'publish']
    require(len(publishers) == 1 and publishers[0].get('conclusion') == 'cancelled'
            and publishers[0].get('steps') == [], 'Historical publisher must remain unexecuted')
    failed_diag = read(HISTORY2 / 'diagnostic-attempt1-failed/diagnostic/acceptance.json')
    retry_diag = read(HISTORY2 / 'diagnostic/acceptance.json')
    require(failed_diag.get('pass') is False and str(failed_diag.get('runId')) == '49689673408'
            and retry_diag.get('pass') is True and str(retry_diag.get('runId')) == '49690924957',
            'Both original diagnostic outcomes must be preserved')
    for report in (failed_diag, retry_diag):
        for key in ('sourceCommit', 'buildId', 'htmlSha256'):
            require(report.get(key) == cancelled_cfg[key], 'Historical diagnostic identity changed: ' + key)
    failed_browsers = failed_diag.get('diagnostic', {}).get('browsers', [])
    retry_browsers = retry_diag.get('diagnostic', {}).get('browsers', [])
    require(sorted(row.get('engine') for row in failed_browsers) == ['chromium', 'firefox', 'webkit']
            and any(row.get('engine') == 'webkit' and row.get('pass') is False for row in failed_browsers)
            and sorted(row.get('engine') for row in retry_browsers) == ['chromium', 'firefox', 'webkit']
            and all(row.get('pass') is True and row.get('tests') == row.get('passedTests') == 14
                    and row.get('fileNavigation', {}).get('verified') is True for row in retry_browsers),
            'Historical failed WebKit and later passing exact-byte diagnostic are required')
    archive = read(ROOT / 'evidence/history/revision35-accepted/archive-manifest.json')
    require(archive.get('sourceDocumentationCommit') == PREVIOUS_DOCS and len(archive.get('files', [])) == 7,
            'Seven accepted R35 documents required')
    for row in archive['files']:
        data = plain(ROOT / rel(row['archivePath']))
        require(sha(data) == row['sha256'] and len(data) == row['bytes']
                and data == git('show', PREVIOUS_DOCS + ':' + row['sourcePath']), 'R35 archive differs')
    criteria = read(ROOT / 'evidence/project-criteria.json')
    require(criteria.get('verifiedCriteria') == 29 and criteria.get('totalCriteria') == 32
            and [row['id'] for row in criteria['criteria'] if row['status'] == 'PENDIENTE']
            == ['C29', 'C30', 'C31'], 'Project criteria scope changed')
    html = check_candidate_artifacts(cfg)
    require(len(html) == cfg['bytes'] and sha(html) == HTML_SHA
            and html == git('show', cfg['sourceCommit'] + ':Analizador_YuGiOh.html'), 'Source HTML differs')
    proof_path = ROOT / 'evidence/revision36/verification-source/candidate-source-proof.json'
    proof_raw = plain(proof_path)
    proof = json.loads(proof_raw)
    require(proof.get('htmlSha256') == HTML_SHA and proof.get('buildId') == BUILD, 'Source proof differs')
    for row in proof['files']:
        require(sha(plain(ROOT / rel(row['path']))) == row['sha256'], 'Source proof file differs')
    tracked = names()
    protected = {name: fingerprint(ROOT / name) for name in tracked
                 if name not in ALLOWED_DOCS and not name.startswith('evidence/revision36/')}

    # Compose every planned output in memory and reject collisions before writes.
    outputs = {}
    def plan(name, data):
        name = str(rel(name))
        require(name not in outputs, 'Duplicate output: ' + name)
        target = ROOT / name
        require(not target.is_symlink(), 'Documentation symlink refused: ' + name)
        for parent in target.parents:
            if parent == ROOT:
                break
            require(not parent.is_symlink(), 'Documentation parent symlink refused')
            require(not parent.exists() or parent.is_dir(), 'Documentation parent is not a directory')
        if name not in ALLOWED_DOCS:
            require(name.startswith('evidence/revision36/'), 'Unexpected documentation target')
            require(not os.path.lexists(ROOT / name), 'Refusing evidence overwrite: ' + name)
        outputs[name] = data
    historical_inputs = []
    for directory, destination in ((HISTORY, 'history/attempt1'), (HISTORY2, 'history/attempt2'),
                                   (FIXES, 'local/workflow-fixes'), (BASE, 'local/release-validation')):
        require(directory.is_dir(), 'Missing validation directory')
        for source, relative in tree_files(directory):
            raw = plain(source)
            plan('evidence/revision36/' + destination + '/' + str(relative), raw)
            historical_inputs.append((source, sha(raw)))
    aliases = {'ci/acceptance.json':'remote-ci/acceptance.json',
               'diagnostic/acceptance.json':'remote-ci/compatibility-diagnostic.json',
               'live-technical-data.json':'local/live-technical-data.json',
               'frozen-source-review.json':'local/frozen-source-review.json',
               'reproducible-build.json':'local/reproducible-build.json',
               'release/published-feed/receipt.json':'published-feed/receipt.json',
               'release/published-feed/app-version.json':'published-feed/app-version.json',
               'release/live-program-download/receipt.json':'local/live-program-download.json',
               'reference-view.json':'visual-review/reference-view.json',
               'embedded-snapshot.log':'local/embedded-snapshot.log'}
    for source, destination in aliases.items():
        plan('evidence/revision36/' + destination, plain(BASE / source))
    previous_manual = ROOT / 'evidence/revision35/manual'
    manual = read(previous_manual / 'C30-C31-NOT_RUN.json')
    require(manual.get('performedByReporter') is False and manual.get('testedAt') is None
            and len(manual.get('flows', [])) == 3, 'Manual template is no longer unexecuted')
    require(manual['environment']['physicalDeviceConfirmed'] is False
            and manual['environment']['assistiveTechnology']['actualUse'] is False
            and all(flow['result'] == 'NOT_RUN' and not flow['observed'] for flow in manual['flows'])
            and sum(len(flow['tasks']) for flow in manual['flows']) == 16, 'Manual claims real use')
    for flow in manual['flows']:
        flow['tasks'][0] = 'Abrir las herramientas con ⚙ cuando el control esté en las opciones de análisis. ' + flow['tasks'][0]
    manual.update(buildId=BUILD, htmlSha256=HTML_SHA, overviewTaskCount=16, registeredTaskCount=27)
    plan('evidence/revision36/manual/C30-C31-NOT_RUN.json', jb(manual))
    reader = csv.DictReader(io.StringIO(plain(previous_manual / 'registro-anuncios-NOT_RUN.csv').decode()))
    headers, rows = reader.fieldnames, list(reader)
    require(len(rows) == 27 and all(row['resultado'] == 'NOT_RUN'
            and row['anuncio_real_lector'] == 'NOT_RUN' and not row['resultado_observado'] for row in rows),
            'Manual CSV no longer unexecuted')
    for row in rows:
        row['accion_exacta'] = 'Si el control está en herramientas, abrir primero ⚙. ' + row['accion_exacta']
    buffer = io.StringIO(); writer = csv.DictWriter(buffer, fieldnames=headers, lineterminator='\n')
    writer.writeheader(); writer.writerows(rows)
    plan('evidence/revision36/manual/registro-anuncios-NOT_RUN.csv', buffer.getvalue().encode())
    plan('evidence/revision36/manual/C30-C31-protocolo-operador.md', (
        '# C30 y C31 · plantilla R36 sin ejecutar\n\nTres flujos, 27 tareas CSV y 16 indicaciones JSON siguen NOT_RUN. '
        'Abrir ⚙ para acceder a las herramientas adicionales; Escape vuelve al punto anterior. '
        'Registrar foco y anuncios reales, importación, jugada, costes, guardado y recuperación. '
        'El video sólo debe representar una línea verificada y debe borrarse al cambiar el escenario. '
        'Conservar la disposición original Alpha1285: la automatización no certifica su comodidad en un equipo físico. '
        'Identificar equipo, sistema, navegador y lector, fecha, hash del HTML y evidencia. '
        'No sustituir NOT_RUN sin una ejecución real; los navegadores virtuales no acreditan C30 ni C31.\n'
    ).encode())

    criteria.update(revision=cfg['revision'], buildId=BUILD, htmlSha256=HTML_SHA,
                    acceptedCandidateCommit=cfg['sourceCommit'])
    criteria['globalEngineeringEstimate']['remeasuredInRevision36'] = False
    criteria['reviewedR36Scope'] = {
        'newlyClosedCriteria': [], 'referenceLayoutRestored':'Alpha1285',
        'toolsAvailableOnDemand':True, 'verifiedPhysicalReplaysOnly':True,
        'embeddedRestrictionIdentitySeedingFixed':True,
        'failedPublicationPreservesCurrentHandAndScenario':True,
        'failedPublicationInvalidatesResultsAndReplays':True,
        'actualDatasetChangeClearsScenarioAndResults':True,
        'restoredVisualChecks':len(visual['checks']), 'embeddedSeedModelChecks':9,
        'catalogueAndEffectRegistryExpanded':False, 'mirrorjadeDepartureActivationImplemented':False,
        'actualAssistiveOrPhysicalEvidenceAdded':False, 'researchClosesC29':False}
    plan('evidence/project-criteria.json', jb(criteria))
    plan('evidence/remote-acceptance.json', plain(BASE / 'ci/acceptance.json'))
    acceptance = {
        'schema':'ygo-release-acceptance/v1', 'pass':True, 'revision':cfg['revision'],
        'candidateCommit':cfg['sourceCommit'], 'sourceBranch':cfg['sourceBranch'],
        'buildId':BUILD, 'htmlSha256':HTML_SHA, 'bytes':cfg['bytes'],
        'acceptedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'validatedRemoteGroups':138, 'runnerCommandGroups':136, 'retainedR35CommandGroups':134,
        'newCommandGroups':2, 'remoteRunUrl':cfg['runUrl'],
        'fullRawRemoteReportDownloaded':False, 'upstreamRawReportHashRecomputed':False,
        'remoteRawReportSha256Announced':compact['rawReportSha256'],
        'nativeThreeEngineStartupsVerified':True, 'directFileAllThreeVerifiedInThisRevision':True,
        'compatibilityDiagnosticRun':diag['runId'], 'feedPublicationVerified':True,
        'feedCommit':feed['feedCommit'], 'liveProgramDownloadRequiredAndVerified':True,
        'liveProgramDownloadChecks':8, 'programDownloadBaselineRevision':'2026.12-stable.35',
        'programDownloadReloadScope':'THREE_EXISTING_LISTS_PERSISTED_ALL_TEN_POLICY_STATES_COMPARED_INCLUDING_ABSENT_LISTS',
        'programDownloadPolicyStatesCompared':10,
        'requiredBaselineRestrictionLists':sorted(REQUIRED_BASELINE_LISTS),
        'absentBaselineRestrictionListsPreserved':True,
        'targetDownloadedButNotExecutedInBaseline':True, 'targetColdReloadVerifiedSeparately':True,
        'embeddedRestrictionIdentitySeedingFixed':True, 'visualReference':'Alpha1285',
        'visualReferenceSha256':REFERENCE_SHA, 'visualChecks':len(visual['checks']), 'embeddedSeedModelChecks':9,
        'toolsAvailableOnDemand':True, 'verifiedPhysicalReplaysOnly':True,
        'failedInitialR36CiPreserved':True, 'failedInitialR36CiRun':FAILED_RUN,
        'failedInitialR36CiSource':FAILED_SOURCE, 'failedInitialR36CiGroups':old_ci['compactCiResult']['failed'],
        'cancelledSecondR36CiPreserved':True, 'cancelledSecondR36CiSource':CANCELLED_SOURCE,
        'cancelledSecondR36CiRun':CANCELLED_RUN, 'cancelledSecondR36PublisherExecuted':False,
        'secondAttemptFailedDiagnosticRun':'49689673408', 'secondAttemptPassingDiagnosticRun':'49690924957',
        'secondAttemptDiagnosticsUsedIdenticalHtml':True, 'exactRemoteFailureCauseEstablished':False,
        'failedPublicationPreservesCurrentHandAndScenario':True,
        'failedPublicationInvalidatesResultsAndReplays':True,
        'actualDatasetChangeClearsScenarioAndResults':True,
        'liveTechnicalDataProvidersChecked':True, 'liveTechnicalDataAndDeckReloadVerified':True,
        'liveObservedCatalogueCardCount':live['statusAfter']['catalogue']['cardCount'],
        'registeredIds':57, 'cardActionAssociations':126, 'priorityAdapters':53, 'includedExamples':35,
        'provisionalCompetitiveScore':True, 'verifiedCriteria':29, 'totalCriteria':32,
        'pendingCriteria':['C29','C30','C31'], 'newlyClosedCriteria':[], 'unweightedClosedRatio':0.90625,
        'wholeGameCoveragePercent':None, 'remainingEffortPercent':None,
        'manualActualUsePerformed':False, 'physicalDevicesTested':False, 'assistiveTechnologyTested':False,
        'manualCsvTasks':27, 'manualOverviewTasks':16, 'mirrorjadeDepartureActivationImplemented':False,
        'fullTestStepBudgetMinutes':85, 'perTestBudgetsAssertionsAndNativeGatesRetained':True,
        'previousAcceptedRelease':'history/revision35-accepted/evidence/release-acceptance.json'}
    plan('evidence/release-acceptance.json', jb(acceptance))
    plan('evidence/revision36/release-status.json', jb(acceptance))
    html_url = 'https://github.com/socramgns/MODERN/raw/' + cfg['sourceCommit'] + '/Analizador_YuGiOh.html?download=1'
    body = f'''Entrega **{cfg['revision']}**: [HTML único sin comprimir]({html_url}). Fuente `{cfg['sourceCommit']}`; build `{BUILD}`; SHA-256 `{HTML_SHA}`; {cfg['bytes']:,} bytes.

La distribución visual vuelve a la referencia Alpha1285: se conservan sus posiciones y nueve botones principales de formato. Las herramientas añadidas y TCG Traditional se abren desde ⚙; Escape cierra las opciones y devuelve el foco y la posición. La escala T0–T3.5 mantiene una indicación visible de puntuación provisional. Las pruebas conservan también las limitaciones de la disposición original en pantallas estrechas.

Las reproducciones muestran sólo jugadas actuales verificadas por el motor, con pasos, pausa, campos finales, cartas físicas, Campo y zonas Extra. Los costes y la traza completa siguen disponibles. Cambiar mano, objetivo, política, semilla, muestra, formato o contexto elimina los videos anteriores. Las listas embebidas TCG/Traditional/OCG se siembran desde el catálogo inmutable al terminar el arranque; sus identidades no dependen del orden de hidratación de la interfaz. Las listas declaradas y guardadas conservan sus IDs. Una publicación fallida con la misma firma de datos conserva la mano y el escenario actuales e invalida los resultados y videos; un cambio real de datos borra el escenario y los resultados.

El [CI del commit exacto]({cfg['runUrl']}) supera **138/138 grupos**: conserva los 134 comandos de R35, añade dos y mantiene sintaxis e integridad y los presupuestos anteriores. El [diagnóstico]({diag['runUrl']}) supera 14 controles en cada uno de Chromium, Firefox y WebKit, incluida la apertura del HTML local. La restauración visual y las interacciones tienen {len(visual['checks'])} comprobaciones del HTML y la siembra tiene nueve casos de modelo. Se verifican una compilación aislada, los bytes publicados y la descarga real R35→R36 con ocho controles. El informe remoto completo no se descargó.

La primera CI R36, fuente `{FAILED_SOURCE}` y ejecución `{FAILED_RUN}`, falló en seis grupos y se conserva como evidencia fallida. Cuatro fallos se reprodujeron por selección de paneles anidados o herramientas cerradas; el flujo de archivo local también necesitaba abrir las opciones. La comparación visual usa ahora el original en el mismo navegador y viewport, conservando la tolerancia de un píxel. El fallo visual remoto inicial no tuvo diagnóstico específico: no se atribuye una causa de fuentes demostrada. Las comprobaciones anteriores y sus reintentos mantienen sus identidades originales.

La segunda CI R36, fuente `{CANCELLED_SOURCE}` y ejecución `{CANCELLED_RUN}`, fue cancelada antes de que el publicador ejecutara pasos, tras reproducirse localmente la pérdida de mano y escenario en una publicación fallida con la misma firma de datos. Su diagnóstico `49689673408` falló en WebKit; el seguimiento `49690924957` pasó 14 controles en cada motor con el mismo HTML histórico. Estos resultados permanecen separados y no establecen por sí solos la causa remota exacta. La nueva fuente corrige el estado de la publicación fallida y añade comprobaciones aditivas de conservación e invalidación, manteniendo las anteriores.

La descarga se comprueba desde el HTML R35 con sus listas existentes TCG, Traditional y OCG guardadas por su API pública: se conserva el estado de las diez políticas, incluidas las listas ausentes, además de la baraja y el catálogo tras descargar y recargar. La comparación mantiene los valores nulos sin filtrarlos ni fabricar listas. El R36 descargado se guarda y comprueba, sin ejecutarse dentro del R35. El arranque R36 sin listas preinstaladas y su recarga se prueban por separado. El defecto histórico de R33/R35 y sus intentos fallidos no se borran ni se atribuyen retroactivamente a esta corrección.

Siguen verificados **29 de 32 criterios** de un alcance registrado. Este cociente no mide porcentaje global, tiempo, esfuerzo ni cobertura de todas las cartas. C29 requiere inventarios oficiales fechados, mapas CID/passcode/impresión y región/plataforma, Skills, desbloqueos, Legend y contextos históricos. C30 necesita uso real de tecnología de asistencia y C31 equipos físicos identificados; sus tres flujos, 27 tareas CSV y 16 indicaciones siguen NOT_RUN. La puntuación competitiva sigue **provisional**, según la decisión del usuario, con importador de resultados reales preparado.

El HTML incorpora 21.986 registros técnicos; la comprobación con proveedores reales observó {live['statusAfter']['catalogue']['cardCount']:,} y refrescó catálogo, TCG, OCG y GOAT, conservando datos y baraja tras recargar. Traditional se deriva de TCG. La cobertura causal continúa en seis familias TCG parciales, 57 IDs explícitos, 126 asociaciones carta/acción, 53 adaptadores de prioridad y 35 ejemplos. Spark, Spirit, Blackout, Droll, sus costes, límites, búsqueda y replay se conservan. El disparo de salida de Mirrorjade admite declinación explícita; su activación posterior sigue pendiente. Los dossiers guardan evidencia declarada y dudas, sin autenticar fuentes ni instalar un pool oficial.

Persisten 98 identidades heredadas inciertas y tres registros con estadísticas desconocidas, con posible solapamiento. La búsqueda acotada no demuestra enumeración ni optimalidad global; actualizar textos no implementa efectos. Las actualizaciones requieren el HTML abierto, red y almacenamiento. Una actualización del programa descarga otro HTML verificado que el usuario guarda y abre; no instala silenciosamente el programa. La comprobación HTTP no certifica todos los orígenes file, equipos físicos ni lectores.
'''
    for name, title, links in [
        ('README.md','Analizador de barajas Yu-Gi-Oh','[Estado](docs/ESTADO_PROYECTO.md) · [Cambios](docs/CAMBIOS_REVISION36.md) · [Desarrollo](docs/DESARROLLO.md) · [Evidencia](evidence/README.md)'),
        ('docs/ESTADO_PROYECTO.md','Estado del proyecto','[Índice R36](../evidence/revision36/index.json) · [Cambios](CAMBIOS_REVISION36.md)'),
        ('docs/DESARROLLO.md','Desarrollo y validación','Compilar: `python3 tools/build.py`. Verificar: `python3 tests/run_all.py --no-build`. Son 136 comandos más sintaxis e integridad. El HTML final no requiere módulos auxiliares.'),
        ('evidence/README.md','Evidencia de la entrega','[Índice R36](revision36/index.json) · [Aceptación](release-acceptance.json) · [Criterios](project-criteria.json). Los siete documentos R35 están archivados byte por byte en `history/revision35-accepted`.')]:
        plan(name, ('# ' + title + '\n\n' + body + '\n' + links + '\n').encode())
    plan('CAMBIOS.md', ('# Cambios · revisión 36\n\n' + body + '\n---\n\n## Historial conservado\n\n').encode() + plain(ROOT / 'CAMBIOS.md'))
    plan('docs/CAMBIOS_REVISION36.md', ('# Interfaz Alpha1285, videos verificados y estado conservado al fallar una publicación · R36\n\n' + body).encode())

    # Recheck immutable inputs and every collision before the first write.
    require(plain(BASE / 'source.json') == cfg_raw, 'Configuration changed during planning')
    for name, digest in gate_hashes.items():
        require(sha(plain(BASE / name)) == digest, 'Gate changed during planning')
    require(not git('status', '--porcelain=v1', '--untracked-files=all'), 'Worktree changed during planning')
    for source, digest in historical_inputs:
        require(sha(plain(source)) == digest, 'Validation history changed during planning: ' + str(source))
    for name, data in outputs.items():
        target = ROOT / name
        target.parent.mkdir(parents=True, exist_ok=True)
        if name in ALLOWED_DOCS:
            require(not target.is_symlink(), 'Documentation symlink refused')
            target.write_bytes(data)
        else:
            with target.open('xb') as handle:
                handle.write(data)
    require(all(fingerprint(ROOT / name) == digest for name, digest in protected.items()),
            'Protected tracked source changed')
    require(plain(proof_path) == proof_raw, 'Candidate source proof changed')
    require(plain(ROOT / 'Analizador_YuGiOh.html') == html, 'HTML changed')
    entries = []
    evidence = ROOT / 'evidence/revision36'
    for path in sorted(evidence.rglob('*')):
        if path.is_file() and path != evidence / 'index.json':
            require(not path.is_symlink(), 'Evidence symlink refused')
            data = plain(path)
            entries.append({'path':str(path.relative_to(ROOT)), 'bytes':len(data), 'sha256':sha(data)})
    index = {'schema':'ygo-release-evidence-index/v1', 'revision':cfg['revision'],
             'sourceCommit':cfg['sourceCommit'], 'buildId':BUILD, 'htmlSha256':HTML_SHA,
             'files':entries, 'manualActualUsePerformed':False, 'criteriaClosed':[]}
    index_raw = jb(index)
    with (evidence / 'index.json').open('xb') as handle:
        handle.write(index_raw)
    written = sorted(outputs) + ['evidence/revision36/index.json']
    receipt = {'schema':'ygo-r36-documentation-finalized/v1', 'pass':True,
               'sourceCommit':cfg['sourceCommit'], 'buildId':BUILD, 'htmlSha256':HTML_SHA,
               'revision':cfg['revision'], 'bytes':cfg['bytes'], 'indexFiles':len(entries),
               'indexSha256':sha(index_raw), 'gateHashes':gate_hashes,
               'helperSha256':sha(plain(Path(__file__))), 'sourceProtectedUnchanged':True,
               'verifiedCriteria':29, 'totalCriteria':32, 'pendingCriteria':['C29','C30','C31'],
               'manualCsvTasks':27, 'manualOverviewTasks':16, 'manualActualUsePerformed':False,
               'writtenFiles':written, 'physicalDevicesTested':False, 'assistiveTechnologyTested':False}
    with (BASE / 'documentation-finalized.json').open('xb') as handle:
        handle.write(jb(receipt))
    print(json.dumps({'pass':True, 'sourceCommit':cfg['sourceCommit'], 'indexFiles':len(entries)}), flush=True)


if __name__ == '__main__':
    main()

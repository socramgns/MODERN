"""Shared R37 release guards. Importing this file performs no writes or Git calls."""
from pathlib import Path
import ctypes
import datetime
import hashlib
import json
import os
import re
import stat
import subprocess

ROOT = Path('/workspace/MODERN-r37')
MAIN = Path('/workspace/MODERN')
BASE = Path('/workspace/r37-recovery-validation')
BACKUPS = Path('/workspace/yugioh-respaldos')
PRIMARY = Path('/workspace/Analizador_YuGiOh.html')
ALIAS = Path('/workspace/Analizador_YuGiOh_R37.html')
PREVIOUS_HEAD = '2df355b73aa90ac80121186572a569d02d1d5339'
PREVIOUS_SOURCE = '76b0a196f0463a87bf9f248947db6df8aadf5268'
PREVIOUS_BRANCH = 'entrega/analizador-yugioh-estable36'
PREVIOUS_SHA = 'c6abfc04c2467d2e2dab8332d44a77977e022d8cdf0fbbf18fed531992cf281e'
PREVIOUS_BYTES = 9474232
WITHDRAWN_SOURCE = 'ff9fc41d86040b7f59f3bb166f42c1a92d184eea'
WITHDRAWN_SHA = '400a28ff7ac20941391b8d85f541ab8de1b8d0b16c60517daa7bc4d3cff69dc7'
WITHDRAWN_EXPORT_SHA = '6c29c5e12001fd192622cf8c6a94b2ce3604a63ab12ef9f5fb29febba7f4937a'
WITHDRAWN_INVENTORY_SOURCE = '380b73eb9b1557324e0f86cbc1de28f12837fb4a'
WITHDRAWN_INVENTORY_SHA = 'f00dbd8c48dab046fac56938391f182e009033e0e13936621a756b35e3b855f7'
WITHDRAWN_INVENTORY_RUN = 50552371417
WITHDRAWN_INVENTORY_FAILED_GROUPS = ['flip_effects','mechaba_monster_zones','mechaba_quick_hand','field_spell_activations','normal_trap_activations','expanded_examples_in_browser','release12_in_browser']
EXPECTED = {'revision': '2026.12-stable.37',
            'sourceBranch': 'entrega/analizador-yugioh-estable37',
            'requiredGroups': 141, 'expectedGroups': 141,
            'bindingState': 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN'}
GATES = ('ci/acceptance.json', 'diagnostic/acceptance.json',
         'live-technical-data.json', 'frozen-source-review.json',
         'reproducible-build.json', 'release/published-feed/receipt.json',
         'release/live-program-download/receipt.json')
DOC_PATHS = {'README.md', 'CAMBIOS.md', 'docs/ESTADO_PROYECTO.md',
             'docs/DESARROLLO.md', 'docs/CAMBIOS_REVISION37.md', 'docs/ALCANCE_COMBOS.md',
             'evidence/README.md', 'evidence/project-criteria.json',
             'evidence/release-acceptance.json', 'evidence/remote-acceptance.json'}
ENV = dict(os.environ, GIT_TERMINAL_PROMPT='0', GIT_NO_REPLACE_OBJECTS='1',
           GIT_OPTIONAL_LOCKS='0', PYTHONDONTWRITEBYTECODE='1')


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def plain(path):
    path = Path(path)
    require(path.is_file() and not path.is_symlink(), 'Expected regular file: ' + str(path))
    return path.read_bytes()


def read(path):
    return json.loads(plain(path))


def absent(path):
    require(not os.path.lexists(path), 'Refusing existing output: ' + str(path))


def relative(name):
    require(isinstance(name, str) and name and '\\' not in name, 'Unsafe path')
    path = Path(name)
    require(not path.is_absolute() and '..' not in path.parts and '.' not in path.parts,
            'Unsafe relative path: ' + name)
    require(str(path) == name, 'Noncanonical relative path: ' + name)
    return path


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode('utf-8')


def new_file(path, data, mode=0o644):
    path = Path(path)
    with path.open('xb') as handle:
        handle.write(data)
        handle.flush()
        os.fsync(handle.fileno())
    path.chmod(mode)


def new_json(path, value):
    new_file(path, json_bytes(value))


def replace_config(expected_raw, cfg):
    path = BASE / 'source.json'
    temp = path.with_name('source.json.r37-recovery-tmp')
    absent(temp)
    require(plain(path) == expected_raw, 'Source configuration changed')
    new_json(temp, cfg)
    require(plain(path) == expected_raw, 'Source configuration changed before replacement')
    temp.replace(path)


def git(*args, cwd=ROOT, local_only=False):
    command = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false']
    if local_only:
        command += ['-c', 'protocol.allow=never', '-c', 'protocol.file.allow=always']
    return subprocess.check_output(command + list(args), cwd=cwd, env=ENV)


def git_text(*args, cwd=ROOT, local_only=False):
    return git(*args, cwd=cwd, local_only=local_only).decode().strip()


def allowed(name):
    relative(name)
    return name in DOC_PATHS or name.startswith('evidence/revision37/')


def validate_cfg(cfg, documentation=False):
    for key, expected in EXPECTED.items():
        require(cfg.get(key) == expected, 'Wrong R37 identity: ' + key)
    require(re.fullmatch('[a-f0-9]{40}', str(cfg.get('sourceCommit', ''))) is not None
            and cfg['sourceCommit'] not in {PREVIOUS_HEAD, PREVIOUS_SOURCE, WITHDRAWN_SOURCE, WITHDRAWN_INVENTORY_SOURCE},
            'Fresh immutable source commit required')
    require(type(cfg.get('runId')) is int and cfg['runId'] > 0, 'Exact main CI run required')
    require(cfg.get('runUrl') == 'https://github.com/socramgns/MODERN/actions/runs/' + str(cfg['runId']),
            'Wrong exact main CI URL')
    for key in ('buildId', 'htmlSha256'):
        require(re.fullmatch('[a-f0-9]{64}', str(cfg.get(key, ''))) is not None,
                'Malformed identity: ' + key)
    require(cfg['htmlSha256'] not in {PREVIOUS_SHA, WITHDRAWN_SHA, WITHDRAWN_EXPORT_SHA, WITHDRAWN_INVENTORY_SHA} and type(cfg.get('bytes')) is int
            and cfg['bytes'] > 0, 'Fresh positive candidate HTML required')
    if documentation:
        require(cfg.get('documentationPushed') is True
                and re.fullmatch('[a-f0-9]{40}', str(cfg.get('documentationCommit', ''))) is not None
                and cfg['documentationCommit'] != cfg['sourceCommit'],
                'Final pushed documentation required')
    else:
        require('documentationCommit' not in cfg and cfg.get('documentationPushed') is not True,
                'One-shot finish already started; inspect partial state')


def identity(report, cfg, label):
    require(report.get('pass') is True, 'Gate failed: ' + label)
    for key in ('sourceCommit', 'buildId', 'htmlSha256'):
        require(report.get(key) == cfg[key], 'Unbound gate: ' + label + ':' + key)
    for key in ('revision', 'sourceBranch', 'bytes', 'expectedGroups'):
        if key in report:
            require(report[key] == cfg[key], 'Wrong gate scope: ' + label + ':' + key)
    if 'documentationCommit' in report:
        require(report['documentationCommit'] == cfg.get('documentationCommit'),
                'Wrong gate documentation commit: ' + label)


def all_checks(report, label):
    checks = report.get('checks')
    require(isinstance(checks, dict) and checks and all(v is True for v in checks.values()),
            'Detailed gate checks incomplete: ' + label)


def check_gates(cfg):
    raw = {name: plain(BASE / name) for name in GATES}
    reports = {name: json.loads(data) for name, data in raw.items()}
    for name, report in reports.items():
        identity(report, cfg, name)
    ci = reports[GATES[0]]
    all_checks(ci, GATES[0])
    require(str(ci.get('run')) == str(cfg['runId']) and ci.get('expectedGroups') == 141,
            'Wrong bound main CI run/group count')
    require(all(ci['checks'].get(k) is True for k in ('three_real_browser_startups',
            'seven_native_offline_controls', 'native_git_control')), 'Native CI controls required')
    compact = ci.get('compactCiResult', {})
    identity(compact, cfg, 'compact main CI')
    require(compact.get('groups') == compact.get('expectedGroups') == 141
            and compact.get('failed') == [] and compact.get('buildBindingMatches') is True
            and str(compact.get('sourceRun')) == str(cfg['runId']), 'Main CI 141 groups incomplete')
    diag_raw = plain(BASE / 'diagnostic-source.json')
    diag_cfg = json.loads(diag_raw)
    for key in tuple(EXPECTED) + ('sourceCommit', 'buildId', 'htmlSha256', 'bytes'):
        require(diag_cfg.get(key) == cfg[key], 'Wrong diagnostic configuration: ' + key)
    require(diag_cfg.get('mainRunId') == cfg['runId'] and type(diag_cfg.get('runId')) is int
            and diag_cfg['runId'] > 0 and diag_cfg['runId'] != cfg['runId'], 'Bound diagnostic run required')
    diag = reports[GATES[1]]
    all_checks(diag, GATES[1])
    require(str(diag.get('runId')) == str(diag_cfg['runId']) and all(diag['checks'].get(k) is True
            for k in ('fourteen_checks_per_engine', 'all_three_native_file_boots')),
            'Diagnostic control scope differs')
    detail = diag.get('diagnostic', {})
    identity(detail, cfg, 'diagnostic detail')
    require(str(detail.get('sourceRun')) == str(diag_cfg['runId']), 'Wrong diagnostic detail run')
    browsers = detail.get('browsers', [])
    require(len(browsers) == 3 and sorted(row.get('engine') for row in browsers)
            == ['chromium', 'firefox', 'webkit'] and all(row.get('pass') is True
            and row.get('tests') == row.get('passedTests') == 14 and row.get('failedTests') == []
            and row.get('pageErrors') == [] and row.get('fileNavigation', {}).get('verified') is True
            for row in browsers), 'Fourteen checks per engine and three native file boots required')
    live = reports[GATES[2]]
    require(all(live.get(key) is True for key in ('liveCheckSucceeded',
            'liveDataAndDeckRecoverAfterReload', 'allRequestedDataProvidersPassed', 'deckPreserved',
            'sameRunningHtml')) and live.get('pageErrors') == []
            and live.get('tlsValidationDisabled') is False and live.get('applicationApisReplaced') is False,
            'Real live provider/reload controls incomplete')
    for name in GATES[3:5]:
        all_checks(reports[name], name)
    frozen = reports[GATES[3]]
    require(frozen.get('oldCommandsPreserved') == 136 and frozen.get('newCommands') == 3
            and frozen.get('expectedGroups') == 141
            and frozen.get('previousAcceptedDocumentationCommit') == PREVIOUS_HEAD,
            'Frozen review must retain 136 commands plus three new and two integrity groups')
    require(frozen.get('legacyResponseContractsPreserved') == 15
            and frozen.get('newInstalledMirrorjadeResponsePackets') == 1
            and frozen.get('failedInventoryCandidatePreserved') is True,
            'Optional response inventory recovery was not reviewed')
    inventory_edits = frozen.get('reviewedLegacyInventoryAssertionChanges', {})
    require(set(inventory_edits) == {'tests/expanded_examples_browser.py','tests/release12_browser.py'},
            'Only the two reviewed legacy browser inventory assertions may change')
    for name, item in inventory_edits.items():
        require(item.get('preservedLegacyPackets') == 15 and item.get('newOptionalMirrorjadePackets') == 1
                and item.get('legacyActivationZones') == ['hand','gy']
                and item.get('mirrorjadeCardId') == 44146295
                and item.get('mirrorjadeActivationZones') == ['gy','banished']
                and item.get('mirrorjadeRestriction') == 'NONE'
                and item.get('candidateSha256') == sha(plain(ROOT/name)),
                'Reviewed browser inventory assertion bytes or scope differ: '+name)
    registry = frozen.get('registryWorkflowReview', {})
    for key, value in {'priorCommands': 136, 'newCommands': 3, 'totalCommands': 139,
                       'artifactGroups': 2, 'expectedGroups': 141}.items():
        require(registry.get(key) == value, 'Frozen command registry differs: ' + key)
    require(all(registry.get(key) is True for key in ('priorCommandOrderAndArgumentsPreserved',
            'perCommandBudgetsPreserved', 'workflowChecksAndNativeGatesPreserved')),
            'Frozen prior command order, arguments, group budgets and native workflow gates must be preserved')
    for key, value in {'newBrowserBudgetSeconds':1200, 'newAlbazBrowserBudgetSeconds':900,
                       'fullTestStepBudgetMinutes':105,
                       'verifyJobBudgetMinutes':120}.items():
        require(registry.get(key) == value, 'Reviewed R37 test time window differs: '+key)
    if 'runId' in frozen:
        require(frozen['runId'] == cfg['runId'], 'Wrong frozen review main run')
    rebuild = reports[GATES[4]]
    require(rebuild.get('isolatedCommittedTree') is True
            and rebuild.get('archiveSourceCommit') == cfg['sourceCommit']
            and rebuild.get('buildInvocations') == 1, 'One isolated source-commit rebuild required')
    feed = reports[GATES[5]]
    require(feed.get('exactCommittedBytes') is True and feed.get('bytes') == cfg['bytes']
            and feed.get('tlsValidationDisabled') is False
            and re.fullmatch('[a-f0-9]{40}', str(feed.get('feedCommit', ''))) is not None,
            'Exact published HTML required')
    for name, expected_path in (('html', 'release/published-feed/Analizador_YuGiOh.html'),
                                ('manifest', 'release/published-feed/app-version.json')):
        meta = feed.get(name, {})
        require(meta.get('path') == str(BASE / expected_path), 'Unexpected published artifact path')
        data = plain(BASE / expected_path)
        require(meta.get('bytes') == len(data) and meta.get('sha256') == sha(data),
                'Retained publication artifact changed: ' + name)
    require(len(plain(BASE / 'release/published-feed/Analizador_YuGiOh.html')) == cfg['bytes']
            and sha(plain(BASE / 'release/published-feed/Analizador_YuGiOh.html')) == cfg['htmlSha256'],
            'Published retained HTML differs from candidate')
    published_manifest = read(BASE / 'release/published-feed/app-version.json')
    for key in ('sourceCommit', 'sourceBranch', 'revision', 'buildId', 'htmlSha256', 'bytes'):
        require(published_manifest.get(key) == cfg[key], 'Published manifest binding differs: ' + key)
    download = reports[GATES[6]]
    checks = download.get('checks', [])
    require(len(checks) == 8 and all(row.get('pass') is True for row in checks)
            and len({row.get('name') for row in checks}) == 8
            and download.get('sourceApplicationRevision') == '2026.12-stable.36'
            and download.get('sourceApplicationHtmlSha256') == PREVIOUS_SHA
            and download.get('workingCopyAutomaticallyInstalled') is False
            and download.get('download', {}).get('openedOrExecuted') is False,
            'Eight actual R36 to R37 saved-download controls required')
    fixture = download.get('restrictionPersistenceFixture', {})
    require(fixture.get('workingStateUnchangedByPreparation') is True
            and fixture.get('officiallyCertified') is False, 'Download fixture scope differs')
    comparison = download.get('reloadComparison', {})
    baseline = comparison.get('before', {})
    snapshots = baseline.get('snapshots', {})
    keys = {'tcg', 'tcgTraditional', 'ocg', 'master', 'duelLinksSpeed', 'duelLinksRush',
            'rush', 'speedDuel', 'goat', 'timeWizard'}
    require(isinstance(snapshots, dict) and set(snapshots) == keys
            and all(isinstance(snapshots[k], str) and snapshots[k] for k in ('tcg', 'tcgTraditional', 'ocg'))
            and all(v is None or isinstance(v, str) and bool(v) for v in snapshots.values())
            and comparison.get('sameBaselineState') is True and comparison.get('after') == baseline,
            'All ten snapshot states must survive reload, including absent lists')
    return reports, raw, diag_raw


def check_local_preparation(cfg):
    """Verify local preexecution evidence without adding a remote release gate."""
    raw = plain(BASE / 'local-preparation.json')
    report = json.loads(raw)
    identity(report, cfg, 'local preparation')
    require(report.get('bytes') == cfg['bytes'], 'Local preparation HTML size differs')
    checks = {'mirrorjade29sourcePass', 'mirrorjadeCompiledPass', 'albazCompiledPass',
              'referencePass', 'metricsBound'}
    all_checks(report, 'local preparation')
    require(set(report['checks']) == checks, 'Local preparation checks differ')
    required = {'metrics.json', 'mirrorjade-source-results.json',
                'mirrorjade-browser-results.json', 'albaz-browser-results.json', 'reference-view.json'}
    rows = report.get('files', [])
    require(len(rows) == len(required) and {row.get('path') for row in rows} == required,
            'Five exact local preparation files required')
    records = {'local-preparation.json': raw}
    for row in rows:
        name = str(relative(row['path']))
        data = plain(BASE / name)
        require(len(data) == row.get('bytes') and sha(data) == row.get('sha256'),
                'Local preparation file changed: ' + name)
        records[name] = data
        result = json.loads(data)
        if name != 'mirrorjade-source-results.json':
            for key in ('buildId', 'htmlSha256'):
                require(result.get(key) == cfg[key], 'Local artifact binding differs: ' + name + ':' + key)
        if name == 'metrics.json':
            continue
        require(result.get('pass') is True, 'Local preparation test failed: ' + name)
        cases = result.get('checks', result.get('tests', []))
        require(isinstance(cases, list) and cases and all(row.get('pass') is True for row in cases),
                'Local preparation cases incomplete: ' + name)
        if name == 'mirrorjade-source-results.json':
            require(len(cases) == 29, 'Twenty-nine Mirrorjade source cases required')
        if name == 'albaz-browser-results.json':
            native = result.get('nativeExport', {})
            require(native.get('sameDownloadedBytesImported') is True
                    and type(native.get('bytes')) is int and 0 < native['bytes'] <= 12*1024*1024
                    and native.get('importLimitBytes') == 12*1024*1024,
                    'Exact original report download must reimport within the unchanged byte limit')
    return records


def read_waiting_json(name, partial_hashes):
    """Allow one polling interval for a producer to finish a newly created JSON."""
    data = plain(BASE / relative(name))
    try:
        report = json.loads(data)
    except (json.JSONDecodeError, UnicodeDecodeError):
        digest = sha(data)
        require(partial_hashes.get(name) != digest,
                'Incomplete JSON persisted; inspect its producer without retrying it: ' + name)
        partial_hashes[name] = digest
        return None
    require(isinstance(report, dict), 'Expected JSON report object: ' + name)
    partial_hashes.pop(name, None)
    return report, data


def check_process_review(cfg, frozen_raw=None):
    """Bind both waiters to one static root review and immutable source identity."""
    raw = plain(BASE / 'root-release-process-review.json')
    require(frozen_raw is None or raw == frozen_raw, 'Root process review changed during waiting')
    review = json.loads(raw)
    require(review.get('reviewChecksPass') is True, 'Root static process review required')
    expected = review.get('expected', {})
    required_identity = {'revision', 'sourceCommit', 'sourceBranch', 'runId',
                         'buildId', 'htmlSha256', 'bytes'}
    require(isinstance(expected, dict) and required_identity <= set(expected),
            'Exact root-reviewed source and main run required')
    require(all(cfg.get(key) == value for key, value in expected.items()),
            'Root-reviewed candidate binding changed')
    digests = review.get('reviewedFilesSha256', {})
    required_files = {'release_common.py', 'finish-release.py', 'backup-project.py',
                      'await-finish.py', 'await-final-audit.py', 'finalize-docs.py',
                      'final-audit.py', 'finalizer-preparation-review.json',
                      'finish-backup-preparation-review.json'}
    require(isinstance(digests, dict) and required_files <= set(digests),
            'Complete static root process hashes required')
    for name, digest in digests.items():
        require(sha(plain(BASE / relative(name))) == digest, 'Root-reviewed process changed: ' + name)
    return raw, review


def check_reviews(cfg):
    raw = plain(BASE / 'finish-backup-preparation-review.json')
    review = json.loads(raw)
    require(review.get('reviewChecksPass') is True
            and review.get('execution', {}).get('helpersExecuted') is False,
            'Static finish/backup preexecution review required')
    for key in ('revision', 'buildId', 'htmlSha256', 'bytes'):
        require(review.get('expectedCandidateArtifact', {}).get(key) == cfg[key],
                'Reviewed candidate artifact differs: ' + key)
    helpers_raw = {}
    for name, file in (('finish', 'finish-release.py'), ('backup', 'backup-project.py'),
                       ('common', 'release_common.py')):
        helpers_raw[file] = plain(BASE / file)
        require(review.get('helpers', {}).get(name, {}).get('sha256') == sha(helpers_raw[file]),
                'Known reviewed helper changed: ' + name)
    final_raw = plain(BASE / 'finalizer-preparation-review.json')
    final = json.loads(final_raw)
    require(final.get('reviewChecksPass') is True
            and final.get('execution', {}).get('finalizerExecuted') is False
            and final.get('helper', {}).get('sha256') == sha(plain(BASE / 'finalize-docs.py')),
            'Exact finalizer preexecution review required')
    for key in ('revision', 'buildId', 'htmlSha256', 'bytes'):
        require(final.get('expectedCandidateArtifact', {}).get(key) == cfg[key],
                'Reviewed finalizer candidate artifact differs: ' + key)
    helpers_raw['finalize-docs.py'] = plain(BASE / 'finalize-docs.py')
    return review, {'finish-backup-preparation-review.json': raw,
                    'finalizer-preparation-review.json': final_raw, **helpers_raw}


def check_guards(review):
    raw = plain(BASE / 'prior-backup-guards.json')
    require(sha(raw) == review.get('priorBackupGuardsSha256'), 'Prior-backup guard record changed')
    guards = json.loads(raw)
    rows = guards.get('files', [])
    names = {'/workspace/yugioh-respaldos/estable29-receipt.json'}
    for revision in (30, 31, 32, 33, 35, 36):
        names.update({f'/workspace/yugioh-respaldos/estable{revision}-receipt.json',
                      f'/workspace/yugioh-respaldos/estable{revision}/manifest.json',
                      f'/workspace/yugioh-respaldos/estable{revision}/Analizador_YuGiOh.html'})
    require(guards.get('pass') is True and len(rows) == 19 and {row['path'] for row in rows} == names,
            'Exactly nineteen accepted prior backup guards required')
    for row in rows:
        data = plain(row['path'])
        require(len(data) == row['bytes'] and sha(data) == row['sha256'],
                'Prior accepted backup changed: ' + row['path'])
    previous = read(BACKUPS / 'estable36-receipt.json')
    require(previous.get('pass') is True and previous.get('head') == PREVIOUS_HEAD
            and previous.get('sourceCommit') == PREVIOUS_SOURCE
            and previous.get('htmlSha256') == PREVIOUS_SHA and previous.get('bytes') == PREVIOUS_BYTES
            and previous.get('revision') == '2026.12-stable.36'
            and previous.get('manifestSha256') == sha(plain(BACKUPS / 'estable36/manifest.json')),
            'Accepted R36 predecessor backup differs')
    return raw


def check_unchanged(records):
    for name, data in records.items():
        require(plain(BASE / relative(name)) == data, 'Release input changed: ' + name)


def check_candidate(cfg):
    html = plain(ROOT / 'Analizador_YuGiOh.html')
    require(len(html) == cfg['bytes'] and sha(html) == cfg['htmlSha256']
            and git('show', cfg['sourceCommit'] + ':Analizador_YuGiOh.html') == html,
            'Candidate HTML differs from immutable source')
    require(stat.S_IMODE((ROOT / 'Analizador_YuGiOh.html').stat().st_mode) == 0o644,
            'Source HTML must already have mode 0644')
    manifest = read(ROOT / 'manifest.json')
    generated = read(ROOT / 'dist/build-manifest.json')
    require(manifest.get('revision') == cfg['revision'], 'Source manifest revision differs')
    require(plain(ROOT / 'manifest.json') == git('show', cfg['sourceCommit'] + ':manifest.json'),
            'Source manifest differs from frozen commit')
    for key in ('revision', 'buildId', 'htmlSha256', 'bytes'):
        require(generated.get(key) == cfg[key], 'Generated manifest differs: ' + key)
    require(generated.get('output') == manifest.get('output')
            and plain(ROOT / relative(generated['output'])) == html, 'Generated output differs')
    proof_name = 'evidence/revision37/verification-source/candidate-source-proof.json'
    proof_raw = plain(ROOT / proof_name)
    require(proof_raw == git('show', cfg['sourceCommit'] + ':' + proof_name),
            'Frozen candidate source proof changed')
    proof = json.loads(proof_raw)
    for key in ('revision', 'sourceBranch', 'buildId', 'htmlSha256', 'bytes', 'expectedGroups'):
        require(proof.get(key) == cfg[key], 'Frozen source proof identity differs: ' + key)
    require(proof.get('priorCommands') == 136 and proof.get('newCommands') == 3,
            'Frozen source proof command scope differs')
    return html


def check_source(cfg, head, branch=True):
    require(git_text('rev-parse', 'HEAD') == head, 'Release HEAD changed')
    require(git_text('branch', '--show-current') == (cfg['sourceBranch'] if branch else ''),
            'Release branch state differs')
    require(not git('status', '--porcelain=v1', '--untracked-files=all'), 'Release worktree dirty')
    check_candidate(cfg)


def check_doc_diff(cfg, head):
    git('merge-base', '--is-ancestor', cfg['sourceCommit'], head)
    names = [os.fsdecode(name) for name in git('diff', '--name-only', '-z',
             cfg['sourceCommit'], head).split(b'\0') if name]
    require(names and all(allowed(name) for name in names), 'Commit changed protected source paths')
    return names


def verify_index(cfg, root=ROOT):
    index = read(root / 'evidence/revision37/index.json')
    for key in ('revision', 'sourceCommit', 'buildId', 'htmlSha256'):
        require(index.get(key) == cfg[key], 'Evidence index binding differs: ' + key)
    rows = index.get('files', [])
    names = {row['path'] for row in rows}
    require(rows and len(names) == len(rows), 'Evidence index empty or duplicate')
    for row in rows:
        name = str(relative(row['path']))
        require(name.startswith('evidence/revision37/') and name != 'evidence/revision37/index.json',
                'Evidence index outside release or circular')
        data = plain(root / name)
        require(len(data) == row['bytes'] and sha(data) == row['sha256'], 'Indexed evidence changed: ' + name)
    actual = set()
    for path in (root / 'evidence/revision37').rglob('*'):
        require(not path.is_symlink(), 'Evidence symlink refused')
        if path.is_file():
            actual.add(str(path.relative_to(root)))
    require(actual == names | {'evidence/revision37/index.json'}, 'Evidence index incomplete')
    return index


def check_documentation(cfg, gate_raw):
    raw = plain(BASE / 'documentation-finalized.json')
    report = json.loads(raw)
    identity(report, cfg, 'documentation-finalized')
    require(report.get('sourceProtectedUnchanged') is True
            and report.get('verifiedCriteria') == 29 and report.get('totalCriteria') == 32
            and report.get('pendingCriteria') == ['C29', 'C30', 'C31'], 'Final documentation scope differs')
    require(report.get('gateHashes') == {name: sha(data) for name, data in gate_raw.items()},
            'Final documentation is not bound to exact seven gates')
    require(report.get('indexSha256') == sha(plain(ROOT / 'evidence/revision37/index.json')),
            'Final documentation index changed')
    verify_index(cfg)
    return raw


def fingerprint(path):
    info = path.lstat()
    if stat.S_ISLNK(info.st_mode):
        data = os.fsencode(os.readlink(path))
        return {'type': 'symlink', 'bytes': len(data), 'sha256': sha(data)}
    require(stat.S_ISREG(info.st_mode), 'Unsupported working file: ' + str(path))
    data = path.read_bytes()
    return {'type': 'file', 'bytes': len(data), 'sha256': sha(data),
            'mode': stat.S_IMODE(info.st_mode)}


def worktrees():
    result = {}
    for block in git_text('worktree', 'list', '--porcelain').split('\n\n'):
        entries = dict(line.split(' ', 1) for line in block.splitlines() if ' ' in line)
        path = Path(entries['worktree'])
        if path in (ROOT, MAIN):
            continue
        names = set(n for n in git('ls-files', '-z', cwd=path).split(b'\0') if n)
        names.update(n for n in git('ls-files', '--others', '--exclude-standard', '-z', cwd=path).split(b'\0') if n)
        digest = hashlib.sha256()
        for name in sorted(names):
            file = path / relative(os.fsdecode(name))
            digest.update(name + b'\0')
            digest.update(json_bytes(fingerprint(file)) if os.path.lexists(file) else b'missing\0')
        result[str(path)] = {'head': entries.get('HEAD'), 'branch': entries.get('branch'),
            'status': git_text('status', '--porcelain=v1', '--untracked-files=all', cwd=path),
            'indexSha256': sha(git('ls-files', '--stage', '-z', cwd=path)),
            'workingFilesSha256': digest.hexdigest()}
    return result


def check_canonical_predecessor():
    require(git_text('branch', '--show-current', cwd=MAIN) == PREVIOUS_BRANCH
            and git_text('rev-parse', 'HEAD', cwd=MAIN) == PREVIOUS_HEAD
            and not git('status', '--porcelain=v1', '--untracked-files=all', cwd=MAIN),
            'Canonical worktree no longer clean accepted R36')
    for path in (MAIN / 'Analizador_YuGiOh.html', PRIMARY):
        data = plain(path)
        require(len(data) == PREVIOUS_BYTES and sha(data) == PREVIOUS_SHA
                and stat.S_IMODE(path.stat().st_mode) == 0o644, 'Accepted predecessor HTML differs')


def rename_no_replace(source, target):
    absent(target)
    libc = ctypes.CDLL(None, use_errno=True)
    renameat2 = getattr(libc, 'renameat2', None)
    require(renameat2 is not None, 'Atomic no-overwrite rename unavailable')
    renameat2.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint]
    renameat2.restype = ctypes.c_int
    if renameat2(-100, os.fsencode(source), -100, os.fsencode(target), 1) != 0:
        error = ctypes.get_errno()
        raise OSError(error, os.strerror(error), str(target))

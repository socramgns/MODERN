"""Finish the R36 candidate after all seven immutable acceptance gates pass.

Prepared externally; not an acceptance receipt. One shot only. A partial failure
leaves its artifacts for inspection and must not be bypassed by deleting them.
No rebuild, force push, old-backup rewrite or source/app modification is used.
"""
from pathlib import Path
import datetime
import hashlib
import json
import os
import re
import stat
import subprocess


ROOT = Path('/workspace/MODERN-r36')
MAIN = Path('/workspace/MODERN')
BASE = Path('/workspace/r36-release-validation')
PREVIOUS_HEAD = '6422a94d89cdd7d6f16b46368779e699fefe0686'
PREVIOUS_BRANCH = 'entrega/analizador-yugioh-estable35'
PREVIOUS_SHA = '284dbe376e6997a5bd780b73af5e08775a19db78b0ad626bd6586c4852d1ab5b'
GUARDS_SHA = '9a82ea5ed2ba738033826a978c744b70ef9fbfc9f4894befa8a3dbab070aba8b'
EXPECTED = {
    'revision': '2026.12-stable.36',
    'sourceBranch': 'entrega/analizador-yugioh-estable36',
    'requiredGroups': 138,
    'expectedGroups': 138,
    'bindingState': 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN',
}
GATES = (
    'ci/acceptance.json', 'diagnostic/acceptance.json', 'live-technical-data.json',
    'frozen-source-review.json', 'reproducible-build.json',
    'release/published-feed/receipt.json', 'release/live-program-download/receipt.json',
)
DOC_PATHS = {
    'README.md', 'CAMBIOS.md', 'docs/ESTADO_PROYECTO.md', 'docs/DESARROLLO.md',
    'docs/CAMBIOS_REVISION36.md', 'evidence/README.md',
    'evidence/project-criteria.json', 'evidence/release-acceptance.json',
    'evidence/remote-acceptance.json',
}
ENV = dict(os.environ, GIT_TERMINAL_PROMPT='0', GIT_NO_REPLACE_OBJECTS='1')


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(value):
    return hashlib.sha256(value).hexdigest()


def plain(path):
    path = Path(path)
    require(path.is_file() and not path.is_symlink(), 'Expected regular file: ' + str(path))
    return path.read_bytes()


def read(path):
    return json.loads(plain(path))


def absent(path):
    require(not os.path.lexists(path), 'Refusing existing path: ' + str(path))


def serialized(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode('utf-8')


def new_json(path, value):
    path = Path(path)
    with path.open('xb') as output:
        output.write(serialized(value))
    path.chmod(0o644)


def replace_json(path, value):
    path = Path(path)
    temporary = path.with_name(path.name + '.r36-final-tmp')
    absent(temporary)
    new_json(temporary, value)
    temporary.replace(path)


def git(*args, cwd=ROOT):
    return subprocess.check_output(
        ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', *args],
        cwd=cwd, env=ENV)


def text_git(*args, cwd=ROOT):
    return git(*args, cwd=cwd).decode().strip()


def run_git(*args, cwd=ROOT):
    subprocess.run(['git', '-c', 'core.hooksPath=/dev/null',
                    '-c', 'core.fsmonitor=false', *args], cwd=cwd, env=ENV, check=True)


def relative(value):
    path = Path(value)
    require(not path.is_absolute() and '..' not in path.parts and value,
            'Unsafe evidence path')
    return path


def allowed(path):
    return path in DOC_PATHS or path.startswith('evidence/revision36/')


def check_identity(report, cfg, label):
    require(report.get('pass') is True, 'Rejected gate: ' + label)
    for key in ('sourceCommit', 'buildId', 'htmlSha256'):
        require(report.get(key) == cfg[key], 'Unbound gate: ' + label + ':' + key)


def check_gates(cfg):
    raw = {path: plain(BASE / path) for path in GATES}
    reports = {path: json.loads(value) for path, value in raw.items()}
    for path, report in reports.items():
        check_identity(report, cfg, path)
    check_current_gate_scope(reports, cfg)
    ci = reports['ci/acceptance.json']
    require(str(ci.get('run')) == str(cfg['runId'])
            and ci.get('expectedGroups') == 138, 'Wrong bound main CI run')
    require(ci.get('checks') and all(value is True for value in ci['checks'].values()),
            'Main CI native controls incomplete')
    compact = ci.get('compactCiResult', {})
    require(compact.get('pass') is True and compact.get('groups') == 138
            and compact.get('expectedGroups') == 138 and compact.get('failed') == []
            and compact.get('buildBindingMatches') is True, 'Main CI groups incomplete')
    for key in ('sourceCommit', 'buildId', 'htmlSha256'):
        require(compact.get(key) == cfg[key], 'Wrong compact main CI identity')
    require(str(compact.get('sourceRun')) == str(cfg['runId']), 'Wrong compact main CI run')
    diag_cfg = read(BASE / 'diagnostic-source.json')
    for key in EXPECTED.keys() | {'sourceCommit'}:
        require(diag_cfg.get(key) == cfg[key], 'Wrong diagnostic configuration: ' + key)
    require(diag_cfg.get('mainRunId') == cfg['runId'], 'Diagnostic belongs to another main CI')
    require(type(diag_cfg.get('runId')) is int and diag_cfg['runId'] > 0,
            'Exact diagnostic run must be bound')
    diag = reports['diagnostic/acceptance.json']
    require(str(diag.get('runId')) == str(diag_cfg['runId']), 'Wrong diagnostic run')
    require(diag.get('checks') and all(value is True for value in diag['checks'].values())
            and diag['checks'].get('fourteen_checks_per_engine') is True
            and diag['checks'].get('all_three_native_file_boots') is True,
            'Fourteen controls per engine and native files required')
    live = reports['live-technical-data.json']
    for key in ('liveCheckSucceeded', 'liveDataAndDeckRecoverAfterReload',
                'allRequestedDataProvidersPassed', 'deckPreserved'):
        require(live.get(key) is True, 'Live data/reload gate incomplete: ' + key)
    for path in ('frozen-source-review.json', 'reproducible-build.json'):
        report = reports[path]
        require(report.get('checks') and all(value is True for value in report['checks'].values()),
                'Detailed frozen/rebuild checks incomplete: ' + path)
    feed = reports['release/published-feed/receipt.json']
    require(feed.get('exactCommittedBytes') is True and feed.get('bytes') == cfg['bytes'],
            'Exact published HTML bytes required')
    download = reports['release/live-program-download/receipt.json']
    require(len(download.get('checks', [])) == 8
            and all(row.get('pass') is True for row in download['checks']),
            'Eight actual native download controls required')
    require(download.get('sourceApplicationRevision') == '2026.12-stable.35'
            and download.get('sourceApplicationHtmlSha256') == PREVIOUS_SHA
            and download.get('workingCopyAutomaticallyInstalled') is False,
            'Expected R35 to R36 saved-download scope')
    return reports, raw


def check_guards():
    raw = plain(BASE / 'prior-backup-guards.json')
    require(sha(raw) == GUARDS_SHA, 'Prior backup guard receipt changed')
    guards = json.loads(raw)
    require(guards.get('pass') is True and len(guards.get('files', [])) == 16,
            'Sixteen prior accepted backup files required')
    for row in guards['files']:
        data = plain(row['path'])
        require(len(data) == row['bytes'] and sha(data) == row['sha256'],
                'Prior accepted backup changed: ' + row['path'])
    return raw


def verify_index(cfg, root=ROOT):
    path = root / 'evidence/revision36/index.json'
    index = read(path)
    for key in ('revision', 'sourceCommit', 'buildId', 'htmlSha256'):
        require(index.get(key) == cfg[key], 'Unbound evidence index: ' + key)
    rows = index.get('files', [])
    require(rows and len(rows) == len({row['path'] for row in rows}), 'Empty/duplicate evidence index')
    for row in rows:
        name = str(relative(row['path']))
        require(name.startswith('evidence/revision36/') and name != 'evidence/revision36/index.json',
                'Evidence index outside release or circular')
        data = plain(root / name)
        require(len(data) == row['bytes'] and sha(data) == row['sha256'],
                'Indexed evidence changed: ' + name)
    actual = set()
    for file in (root / 'evidence/revision36').rglob('*'):
        require(not file.is_symlink(), 'Evidence symlink refused')
        if file.is_file():
            actual.add(str(file.relative_to(root)))
    require(actual == {row['path'] for row in rows} | {'evidence/revision36/index.json'},
            'Evidence index is incomplete or has extra paths')
    return index


def worktree_files_digest(path):
    # Include dirty and untracked bytes as well as the Git index. A pre-existing
    # M/?? status alone cannot establish that a historical working file survived.
    names = set(name for name in git('ls-files', '-z', cwd=path).split(b'\0') if name)
    names.update(name for name in git('ls-files', '--others', '--exclude-standard',
                                    '-z', cwd=path).split(b'\0') if name)
    digest = hashlib.sha256()
    for name in sorted(names):
        file = path / relative(os.fsdecode(name))
        digest.update(name + b'\0')
        try:
            metadata = file.lstat()
        except FileNotFoundError:
            digest.update(b'missing\0')
            continue
        digest.update(str(stat.S_IMODE(metadata.st_mode)).encode() + b'\0')
        if stat.S_ISLNK(metadata.st_mode):
            digest.update(b'symlink\0' + os.fsencode(os.readlink(file)) + b'\0')
        else:
            require(stat.S_ISREG(metadata.st_mode), 'Unsupported historical working file')
            digest.update(b'file\0' + plain(file) + b'\0')
    return digest.hexdigest()


def worktrees():
    result = {}
    for block in text_git('worktree', 'list', '--porcelain').split('\n\n'):
        entries = dict(line.split(' ', 1) for line in block.splitlines() if ' ' in line)
        path = Path(entries['worktree'])
        if path in (MAIN, ROOT):
            continue
        result[str(path)] = {'head': entries.get('HEAD'), 'branch': entries.get('branch'),
                             'status': text_git('status', '--porcelain=v1', '--untracked-files=all', cwd=path),
                             'indexSha256': sha(git('ls-files', '--stage', '-z', cwd=path)),
                             'trackedAndUntrackedFilesSha256': worktree_files_digest(path)}
    return result


def check_source(cfg, html, head):
    require(text_git('rev-parse', 'HEAD') == head, 'Source HEAD changed')
    require(not git('status', '--porcelain=v1', '--untracked-files=all'), 'Source worktree dirty')
    require(plain(ROOT / 'Analizador_YuGiOh.html') == html, 'Source HTML changed')
    require(git('show', cfg['sourceCommit'] + ':Analizador_YuGiOh.html') == html,
            'Source HTML differs from frozen commit')


def prepare_global(target, html, previous):
    require(not target.is_symlink(), 'Global HTML symlink refused')
    if previous:
        require(sha(plain(target)) == PREVIOUS_SHA, 'Primary HTML no longer accepted R35')
    else:
        absent(target)
    temporary = target.with_name(target.name + '.r36-final-tmp')
    absent(temporary)
    with temporary.open('xb') as output:
        output.write(html)
        output.flush()
        os.fsync(output.fileno())
    temporary.chmod(0o644)
    if previous:
        require(sha(plain(target)) == PREVIOUS_SHA, 'Primary changed before atomic replacement')
        temporary.replace(target)
    else:
        # Hard-link publication refuses a racing existing path, unlike replace.
        os.link(temporary, target)
        temporary.unlink()
    require(plain(target) == html and stat.S_IMODE(target.stat().st_mode) == 0o644,
            'Published HTML differs or is not readable')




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
            and plain(ROOT / relative(generated['output'])) == html,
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
        data = plain(ROOT / relative(row['path']))
        require(len(data) == row['bytes'] and sha(data) == row['sha256']
                and data == git('show', cfg['sourceCommit'] + ':' + row['path']),
                'Candidate source proof file differs: ' + row['path'])
    return html


def main():
    cfg_raw = plain(BASE / 'source.json')
    cfg = json.loads(cfg_raw)
    validate_candidate_binding(cfg)
    for key, value in EXPECTED.items():
        require(cfg.get(key) == value, 'Wrong frozen candidate identity: ' + key)
    require(re.fullmatch('[a-f0-9]{40}', str(cfg.get('sourceCommit', ''))) is not None
            and type(cfg.get('runId')) is int and cfg['runId'] > 0,
            'Frozen source commit and exact main run must be bound')
    require('documentationCommit' not in cfg and cfg.get('documentationPushed') is not True,
            'One-shot finish already started; inspect existing state')
    for path in ('documentation-finalized.json', 'delivery-receipt.json', 'canonical-promotion.json'):
        absent(BASE / path)
    for name in ('estable36', 'estable36-preparando', 'estable36-receipt.json'):
        absent(Path('/workspace/yugioh-respaldos') / name)
    require(text_git('branch', '--show-current') == cfg['sourceBranch'], 'Wrong release branch')
    html = check_candidate_artifacts(cfg)
    require(len(html) == cfg['bytes'] and sha(html) == cfg['htmlSha256'], 'Frozen HTML differs')
    check_source(cfg, html, cfg['sourceCommit'])
    require(text_git('branch', '--show-current', cwd=MAIN) == PREVIOUS_BRANCH
            and text_git('rev-parse', 'HEAD', cwd=MAIN) == PREVIOUS_HEAD
            and not git('status', '--porcelain=v1', '--untracked-files=all', cwd=MAIN),
            'Canonical worktree is no longer clean accepted R35')
    require(sha(plain(MAIN / 'Analizador_YuGiOh.html')) == PREVIOUS_SHA,
            'Canonical predecessor HTML changed')
    primary = Path('/workspace/Analizador_YuGiOh.html')
    alias = Path('/workspace/Analizador_YuGiOh_R36.html')
    require(sha(plain(primary)) == PREVIOUS_SHA, 'Global predecessor HTML changed')
    for path in (ROOT / 'Analizador_YuGiOh.html', MAIN / 'Analizador_YuGiOh.html', primary):
        require(stat.S_IMODE(path.stat().st_mode) == 0o644,
                'Source and accepted predecessor HTML must already be mode 0644')
    absent(alias)
    for path in (primary, alias):
        absent(path.with_name(path.name + '.r36-final-tmp'))
    old_worktrees = worktrees()
    guard_bytes = check_guards()
    reports, gate_bytes = check_gates(cfg)

    # Static review proves the exact programs being invoked, not release success.
    finalizer = BASE / 'finalize-docs.py'
    final_review = read(BASE / 'finalizer-preparation-review.json')
    require(final_review.get('reviewChecksPass') is True
            and final_review.get('helper', {}).get('sha256') == sha(plain(finalizer))
            and final_review.get('execution', {}).get('finalizerExecuted') is False,
            'Finalizer must have a matching preexecution review')
    helper_review = read(BASE / 'finish-backup-preparation-review.json')
    require(helper_review.get('reviewChecksPass') is True, 'Finish/backup review required')
    for review in (final_review, helper_review):
        for key in ('revision', 'buildId', 'htmlSha256', 'bytes'):
            require(review.get('expectedCandidateArtifact', {}).get(key) == cfg[key],
                    'Reviewed candidate artifact differs: ' + key)
    for name, path in (('finish', Path(__file__)), ('backup', BASE / 'backup-project.py')):
        require(helper_review.get('helpers', {}).get(name, {}).get('sha256') == sha(plain(path)),
                'Reviewed helper changed: ' + name)
    require(plain(BASE / 'source.json') == cfg_raw, 'Configuration changed during preflight')

    # First mutation occurs only after every gate and preservation preflight.
    subprocess.run(['python3', str(finalizer)], cwd=ROOT, env=ENV, check=True)
    documentation_report = read(BASE / 'documentation-finalized.json')
    check_identity(documentation_report, cfg, 'documentation-finalized')
    require(documentation_report.get('sourceProtectedUnchanged') is True
            and documentation_report.get('verifiedCriteria') == 29
            and documentation_report.get('totalCriteria') == 32
            and documentation_report.get('pendingCriteria') == ['C29', 'C30', 'C31'],
            'Final documentation scope is inconsistent')
    require(documentation_report.get('gateHashes') == {path: sha(raw) for path, raw in gate_bytes.items()},
            'Documentation did not bind the exact accepted gate receipts')
    index = verify_index(cfg)
    require(documentation_report.get('indexSha256') == sha(plain(ROOT / 'evidence/revision36/index.json')),
            'Final documentation index changed')
    changed = []
    for entry in git('status', '--porcelain=v1', '-z', '--untracked-files=all').split(b'\0'):
        if not entry:
            continue
        require(entry[2:3] == b' ' and b'R' not in entry[:2] and b'C' not in entry[:2],
                'Unexpected rename/copy status')
        name = os.fsdecode(entry[3:])
        require(allowed(name), 'Non-documentation mutation: ' + name)
        changed.append(name)
    require(changed, 'Finalizer produced no reviewable documentation')
    for path, raw in gate_bytes.items():
        require(plain(BASE / path) == raw, 'Gate changed during finalization: ' + path)
    require(plain(BASE / 'source.json') == cfg_raw and check_guards() == guard_bytes,
            'Configuration or protected backups changed')
    run_git('diff', '--check')
    run_git('add', '--', *sorted(DOC_PATHS), 'evidence/revision36')
    staged = [os.fsdecode(name) for name in git('diff', '--cached', '--name-only', '-z').split(b'\0') if name]
    require(staged and all(allowed(name) for name in staged), 'Staged changes exceed docs/evidence')
    run_git('commit', '-m', 'Documenta R36: Alpha1285 y estado tras publicación fallida [skip ci]')
    documentation = text_git('rev-parse', 'HEAD')
    committed = [os.fsdecode(name) for name in git('diff', '--name-only', '-z', cfg['sourceCommit'], documentation).split(b'\0') if name]
    require(committed and all(allowed(name) for name in committed), 'Documentation commit changed protected source')
    check_source(cfg, html, documentation)
    run_git('push', 'origin', cfg['sourceBranch'])
    ref = 'refs/heads/' + cfg['sourceBranch']
    remote = text_git('ls-remote', 'origin', ref).split()
    require(remote == [documentation, ref], 'Remote branch is not the exact documentation commit')
    run_git('fetch', 'origin', ref + ':refs/remotes/origin/' + cfg['sourceBranch'])
    require(text_git('rev-parse', 'origin/' + cfg['sourceBranch']) == documentation,
            'Recorded pushed documentation differs')
    cfg.update(documentationCommit=documentation, documentationPushed=True)
    replace_json(BASE / 'source.json', cfg)
    check_source(cfg, html, documentation)
    prepare_global(primary, html, previous=True)
    prepare_global(alias, html, previous=False)
    subprocess.run(['python3', str(BASE / 'backup-project.py')], cwd=ROOT, env=ENV, check=True)
    backup_path = Path('/workspace/yugioh-respaldos/estable36-receipt.json')
    backup = read(backup_path)
    check_identity(backup, cfg, 'new-recovery-backup')
    require(backup.get('head') == documentation and backup.get('priorBackupFilesVerified') == 16,
            'Backup did not recover exact docs or guard all prior files')
    for key in ('bundleRecoveryVerified', 'bundleFsckVerified', 'perTrackedFileHashesVerified',
                'allPriorProtectedBackupFilesUnchanged'):
        require(backup.get(key) is True, 'Backup restoration incomplete: ' + key)
    require(check_guards() == guard_bytes and worktrees() == old_worktrees,
            'Prior backups or historical worktrees changed before promotion')
    require(text_git('branch', '--show-current', cwd=MAIN) == PREVIOUS_BRANCH
            and text_git('rev-parse', 'HEAD', cwd=MAIN) == PREVIOUS_HEAD
            and not git('status', '--porcelain=v1', '--untracked-files=all', cwd=MAIN),
            'Canonical predecessor changed before promotion')
    check_source(cfg, html, documentation)
    # The accepted branch can be checked out in only one worktree at a time.
    run_git('switch', '--detach', documentation)
    run_git('switch', cfg['sourceBranch'], cwd=MAIN)
    require(text_git('rev-parse', 'HEAD', cwd=MAIN) == documentation
            and text_git('branch', '--show-current', cwd=MAIN) == cfg['sourceBranch']
            and text_git('branch', '--show-current') == '', 'Canonical promotion did not bind exact docs')
    paths = [MAIN / 'Analizador_YuGiOh.html', ROOT / 'Analizador_YuGiOh.html', primary, alias]
    for path in paths:
        require(plain(path) == html, 'Promoted HTML differs: ' + str(path))
        path.chmod(0o644)
        require(stat.S_IMODE(path.stat().st_mode) == 0o644, 'Promoted HTML is not readable')
    verify_index(cfg, MAIN)
    require(not git('status', '--porcelain=v1', '--untracked-files=all', cwd=MAIN)
            and not git('status', '--porcelain=v1', '--untracked-files=all'), 'Promoted worktree dirty')
    require(check_guards() == guard_bytes and worktrees() == old_worktrees,
            'Prior accepted backups or historical worktrees changed during promotion')
    require(sha(plain(Path('/workspace/yugioh-respaldos/estable36/manifest.json')))
            == backup['manifestSha256'], 'Published recovery backup changed')
    receipt = {
        'schema': 'ygo-r36-delivery-receipt/v1', 'pass': True,
        'sourceCommit': cfg['sourceCommit'], 'documentationCommit': documentation,
        'sourceBranch': cfg['sourceBranch'], 'revision': cfg['revision'],
        'buildId': cfg['buildId'], 'htmlSha256': cfg['htmlSha256'], 'bytes': cfg['bytes'],
        'checkedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'htmlPath': str(primary), 'aliasPath': str(alias), 'canonicalWorktree': str(MAIN),
        'releaseWorktree': str(ROOT), 'releaseWorktreeDetached': True,
        'identicalReadableHtmlPaths': [str(path) for path in paths],
        'ciGroups': 138, 'indexedFilesVerified': len(index['files']),
        'backupReceiptSha256': sha(plain(backup_path)),
        'bundleRecoveryVerified': True, 'allPriorProtectedBackupFilesUnchanged': True,
        'historicalWorktreesUnchanged': True, 'documentationPushed': True, 'cleanGit': True,
        'historicalWorktreePreservationScope': 'HEAD_BRANCH_STATUS_INDEX_TRACKED_AND_UNTRACKED_FILES_EXCLUDING_IGNORED',
        'verifiedCriteria': 29, 'totalCriteria': 32, 'pendingCriteria': ['C29', 'C30', 'C31'],
        'competitiveScore': 'STRUCTURAL_PROVISIONAL',
        'physicalDevicesTested': False, 'assistiveTechnologyTested': False,
    }
    promotion = {**receipt, 'schema': 'ygo-r36-canonical-promotion/v1', 'backupsModifiedByPromotion': False}
    new_json(BASE / 'canonical-promotion.json', promotion)
    new_json(BASE / 'delivery-receipt.json', receipt)
    print(json.dumps({'pass': True, 'delivery': receipt}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()

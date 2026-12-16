"""Create and verify a new R36 recovery backup only after every acceptance gate.

Preparation alone is not acceptance evidence. Run only after the final documentation
commit is pushed and source.json records it. Existing backups and the source worktree
are read only. Failure leaves the new staging artifacts for inspection, without an
accepted receipt. No network requests or source-worktree Git mutations are performed.
"""
from pathlib import Path
import ctypes
import fnmatch
import hashlib
import json
import os
import re
import stat
import subprocess
import tempfile


ROOT = Path('/workspace/MODERN-r36')
BASE = Path('/workspace/r36-final-validation')
GLOBAL_HTML = Path('/workspace/Analizador_YuGiOh.html')
DEST = Path('/workspace/yugioh-respaldos/estable36')
STAGING = DEST.with_name('estable36-preparando')
RECEIPT = DEST.with_name('estable36-receipt.json')
EXPECTED = {
    'revision': '2026.12-stable.36',
    'sourceBranch': 'entrega/analizador-yugioh-estable36',
    'buildId': 'b7dfeefeb9ed12310d7a4ad7bcce8e1bb39ce408ef2b67dee0daad78cf8ba233',
    'htmlSha256': '23d7d497140e311a6fb121a78a871732429a75283d553220b70e6856c122fb51',
    'bytes': 9474064,
    'requiredGroups': 138,
    'expectedGroups': 138,
    'bindingState': 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN',
}
PRIOR_GUARDS_SHA256 = '9a82ea5ed2ba738033826a978c744b70ef9fbfc9f4894befa8a3dbab070aba8b'
PRIOR_R35_HEAD = '6422a94d89cdd7d6f16b46368779e699fefe0686'
GATES = (
    'ci/acceptance.json',
    'diagnostic/acceptance.json',
    'live-technical-data.json',
    'frozen-source-review.json',
    'reproducible-build.json',
    'release/published-feed/receipt.json',
    'release/live-program-download/receipt.json',
    'documentation-finalized.json',
)
VALIDATION_EXCLUSIONS = (
    'reproducible-source', '.git', '.cache', 'cache', 'caches', '.pytest_cache',
    '.mypy_cache', '.ruff_cache', '.npm', '.yarn', 'node_modules',
    '__pycache__', '*.pyc', '*.pyo', '*.html', '*.tmp', '*.temp',
    'tmp', 'temp', 'temporary', 'tmp-*', 'temp-*', '*-tmp', '*-temp',
    '*-preparando', 'ygo-*-recovery-*', 'source-research', 'cookies',
    '*.cookies', '*.har', 'saved-draft', 'saved-draft-latest',
    'browser-profile', 'user-data-dir',
)
GIT_ENV = dict(os.environ, GIT_OPTIONAL_LOCKS='0', GIT_TERMINAL_PROMPT='0',
               GIT_NO_REPLACE_OBJECTS='1')


def require(condition, message):
    # These gates must also remain active under python -O.
    if not condition:
        raise RuntimeError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def plain_file(path):
    require(not path.is_symlink() and path.is_file(), 'Expected regular file: ' + str(path))
    return path.read_bytes()


def read(path):
    return json.loads(plain_file(Path(path)))


def git(*args, cwd=ROOT):
    return subprocess.check_output(
        ['git', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
         '-c', 'protocol.allow=never', '-c', 'protocol.file.allow=always', *args],
        cwd=cwd, env=GIT_ENV, stderr=subprocess.PIPE)


def new_file(path, data, mode=0o644):
    # Exclusive creation also refuses dangling symlinks and existing files.
    with path.open('xb') as handle:
        handle.write(data)
    path.chmod(mode)


def json_bytes(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode('utf-8')


def absent(path):
    require(not os.path.lexists(path), 'Refusing to overwrite: ' + str(path))


def safe_relative(name):
    relative = Path(name)
    require(not relative.is_absolute() and '..' not in relative.parts and name != '',
            'Unsafe relative path')
    return relative


def tracked_names(cwd):
    return [os.fsdecode(name) for name in git('ls-files', '-z', cwd=cwd).split(b'\0') if name]


def tracked_fingerprint(path):
    info = path.lstat()
    if stat.S_ISLNK(info.st_mode):
        data = os.fsencode(os.readlink(path))
        return {'type': 'symlink', 'bytes': len(data), 'sha256': sha(data)}
    require(stat.S_ISREG(info.st_mode), 'Unsupported tracked file: ' + str(path))
    data = path.read_bytes()
    return {'type': 'file', 'bytes': len(data), 'sha256': sha(data),
            'executable': bool(info.st_mode & 0o111)}


def check_source(cfg, cfg_raw, html):
    require(plain_file(BASE / 'source.json') == cfg_raw, 'Source configuration changed')
    require(git('branch', '--show-current').decode().strip() == cfg['sourceBranch'],
            'Wrong source branch')
    require(git('rev-parse', 'HEAD').decode().strip() == cfg['documentationCommit'],
            'Documentation HEAD differs from source.json')
    require(git('rev-parse', 'origin/' + cfg['sourceBranch']).decode().strip()
            == cfg['documentationCommit'], 'Documentation HEAD is not the recorded pushed branch')
    require(not git('status', '--porcelain=v1', '--untracked-files=all'), 'Source worktree is dirty')
    require(plain_file(GLOBAL_HTML) == html, 'Global HTML changed')
    require(plain_file(ROOT / 'Analizador_YuGiOh.html') == html, 'Source HTML differs')
    require(stat.S_IMODE(GLOBAL_HTML.stat().st_mode) == 0o644, 'Global HTML must have mode 0644')
    require(stat.S_IMODE((ROOT / 'Analizador_YuGiOh.html').stat().st_mode) == 0o644,
            'Source HTML must have mode 0644')


def verify_old_backups(old_paths):
    for name, row in old_paths.items():
        data = plain_file(Path(name))
        require(len(data) == row['bytes'] and sha(data) == row['sha256'],
                'Protected prior backup changed: ' + name)


def copy_validation(source, target):
    target.mkdir(mode=0o700)
    for entry in sorted(source.iterdir()):
        if any(fnmatch.fnmatch(entry.name.lower(), pattern) for pattern in VALIDATION_EXCLUSIONS):
            continue
        require(not entry.is_symlink(), 'Validation symlink refused: ' + str(entry))
        output = target / entry.name
        if entry.is_dir():
            copy_validation(entry, output)
        else:
            new_file(output, plain_file(entry))


def verify_manifest(directory, files):
    actual = set()
    for path in directory.rglob('*'):
        require(not path.is_symlink(), 'Backup must not contain symlinks')
        if path.is_file():
            actual.add(str(path.relative_to(directory)))
    expected = {row['path'] for row in files} | {'manifest.json'}
    require(actual == expected, 'Backup file list differs from manifest')
    for row in files:
        data = plain_file(directory / safe_relative(row['path']))
        require(len(data) == row['bytes'] and sha(data) == row['sha256'],
                'Backup hash mismatch: ' + row['path'])


def publish_without_overwrite():
    # Linux renameat2 atomically refuses even an existing empty destination directory.
    absent(DEST)
    absent(RECEIPT)
    libc = ctypes.CDLL(None, use_errno=True)
    renameat2 = getattr(libc, 'renameat2', None)
    require(renameat2 is not None, 'Atomic no-overwrite publication is unavailable')
    renameat2.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p,
                         ctypes.c_uint]
    renameat2.restype = ctypes.c_int
    if renameat2(-100, os.fsencode(STAGING), -100, os.fsencode(DEST), 1) != 0:
        error = ctypes.get_errno()
        raise OSError(error, os.strerror(error), str(DEST))


def main():
    for directory in (ROOT, BASE, DEST.parent):
        require(directory.is_dir() and not directory.is_symlink(),
                'Expected non-symlink directory: ' + str(directory))
    cfg_raw = plain_file(BASE / 'source.json')
    cfg = json.loads(cfg_raw)
    for key, value in EXPECTED.items():
        require(cfg.get(key) == value, 'Wrong immutable R36 identity: ' + key)
    require(re.fullmatch('[a-f0-9]{40}', str(cfg.get('sourceCommit', ''))) is not None,
            'The frozen source commit is not bound')
    require(type(cfg.get('runId')) is int and cfg['runId'] > 0,
            'The exact main CI run is not bound')
    require(re.fullmatch('[a-f0-9]{64}', cfg['htmlSha256']) is not None, 'Invalid HTML SHA-256')
    require(cfg.get('documentationPushed') is True, 'Documentation is not finalized and pushed')
    require(re.fullmatch('[a-f0-9]{40}', str(cfg.get('documentationCommit', ''))) is not None,
            'Documentation commit is missing')
    require(cfg['documentationCommit'] != cfg['sourceCommit'], 'Final documentation commit required')

    # All acceptance evidence must already exist, pass and bind the same frozen bytes.
    reports = {}
    gate_bytes = {}
    for relative in GATES:
        raw = plain_file(BASE / relative)
        report = json.loads(raw)
        require(report.get('pass') is True, 'Acceptance gate did not pass: ' + relative)
        for key in ('sourceCommit', 'buildId', 'htmlSha256'):
            require(report.get(key) == cfg[key], 'Unbound gate: ' + relative + ':' + key)
        for key in ('revision', 'bytes', 'sourceBranch'):
            if key in report:
                require(report[key] == EXPECTED[key], 'Wrong gate identity: ' + relative + ':' + key)
        if 'documentationCommit' in report:
            require(report['documentationCommit'] == cfg['documentationCommit'], 'Wrong documentation gate HEAD')
        reports[relative] = report
        gate_bytes[relative] = raw
    ci = reports['ci/acceptance.json']
    require(str(ci.get('run')) == str(cfg['runId'])
            and ci.get('expectedGroups') == EXPECTED['expectedGroups'], 'Wrong main CI run or group count')
    compact = ci.get('compactCiResult', {})
    require(compact.get('pass') is True and compact.get('groups') == 138
            and compact.get('expectedGroups') == 138 and compact.get('failed') == []
            and compact.get('buildBindingMatches') is True, 'Main CI groups are incomplete')
    for key in ('sourceCommit', 'buildId', 'htmlSha256'):
        require(compact.get(key) == cfg[key], 'Unbound main CI compact result: ' + key)
    require(str(compact.get('sourceRun')) == str(cfg['runId']), 'Wrong compact CI run')
    require(ci.get('checks') and all(value is True for value in ci['checks'].values()),
            'Native main CI controls are incomplete')

    diagnostic_cfg_raw = plain_file(BASE / 'diagnostic-source.json')
    diagnostic_cfg = json.loads(diagnostic_cfg_raw)
    for key in ('revision', 'sourceBranch', 'sourceCommit', 'buildId', 'htmlSha256',
                'bytes', 'requiredGroups', 'expectedGroups', 'bindingState'):
        require(diagnostic_cfg.get(key) == cfg[key], 'Wrong diagnostic identity: ' + key)
    require(diagnostic_cfg.get('mainRunId') == cfg['runId'], 'Wrong diagnostic main run')
    require(type(diagnostic_cfg.get('runId')) is int and diagnostic_cfg['runId'] > 0,
            'Exact diagnostic run must be bound')
    require(str(reports['diagnostic/acceptance.json'].get('runId'))
            == str(diagnostic_cfg['runId']), 'Wrong diagnostic acceptance run')
    diag = reports['diagnostic/acceptance.json']
    require(diag.get('checks') and all(value is True for value in diag['checks'].values())
            and diag['checks'].get('fourteen_checks_per_engine') is True
            and diag['checks'].get('all_three_native_file_boots') is True,
            'Diagnostic engines or native file controls are incomplete')
    live = reports['live-technical-data.json']
    for key in ('liveCheckSucceeded', 'liveDataAndDeckRecoverAfterReload',
                'allRequestedDataProvidersPassed', 'deckPreserved'):
        require(live.get(key) is True, 'Live technical-data gate incomplete: ' + key)
    for relative in ('frozen-source-review.json', 'reproducible-build.json'):
        report = reports[relative]
        require(report.get('checks') and all(value is True for value in report['checks'].values()),
                'Detailed acceptance checks incomplete: ' + relative)
    feed = reports['release/published-feed/receipt.json']
    require(feed.get('exactCommittedBytes') is True and feed.get('bytes') == cfg['bytes'],
            'Published feed bytes are not exact')
    download = reports['release/live-program-download/receipt.json']
    require(len(download.get('checks', [])) == 8
            and all(row.get('pass') is True for row in download['checks']),
            'Eight live native download controls required')
    require(download.get('sourceApplicationRevision') == '2026.12-stable.35'
            and download.get('workingCopyAutomaticallyInstalled') is False,
            'Expected actual R35 to R36 download scope')
    documentation = reports['documentation-finalized.json']
    require(documentation.get('sourceProtectedUnchanged') is True
            and documentation.get('verifiedCriteria') == 29
            and documentation.get('totalCriteria') == 32
            and documentation.get('pendingCriteria') == ['C29', 'C30', 'C31'],
            'Final documentation scope or protected source differs')
    require(documentation.get('gateHashes') == {
        path: sha(raw) for path, raw in gate_bytes.items()
        if path != 'documentation-finalized.json'
    }, 'Documentation is not bound to the seven exact gate receipts')
    require(documentation.get('indexSha256')
            == sha(plain_file(ROOT / 'evidence/revision36/index.json')),
            'Final documentation index changed')

    for path in (DEST, STAGING, RECEIPT):
        absent(path)
    html = plain_file(GLOBAL_HTML)
    require(len(html) == EXPECTED['bytes'] and sha(html) == EXPECTED['htmlSha256'],
            'Global HTML is not the exact R36 candidate')
    check_source(cfg, cfg_raw, html)
    # Ancestry is a read-only query; no checkout or other mutation occurs in ROOT.
    git('merge-base', '--is-ancestor', cfg['sourceCommit'], cfg['documentationCommit'])
    changed_paths = [os.fsdecode(name) for name in git(
        'diff', '--name-only', '-z', cfg['sourceCommit'], cfg['documentationCommit']
    ).split(b'\0') if name]
    allowed_docs = {
        'README.md', 'CAMBIOS.md', 'docs/ESTADO_PROYECTO.md', 'docs/DESARROLLO.md',
        'docs/CAMBIOS_REVISION36.md', 'evidence/README.md',
        'evidence/project-criteria.json', 'evidence/release-acceptance.json',
        'evidence/remote-acceptance.json',
    }
    require(changed_paths and all(name in allowed_docs
            or name.startswith('evidence/revision36/') for name in changed_paths),
            'Documentation commit changed protected source')

    guards_raw = plain_file(BASE / 'prior-backup-guards.json')
    require(sha(guards_raw) == PRIOR_GUARDS_SHA256, 'Prior backup guard receipt changed')
    guards = json.loads(guards_raw)
    require(guards.get('pass') is True and len(guards.get('files', [])) == 16,
            'Sixteen accepted prior backup guards are required')
    old_paths = {row['path']: row for row in guards['files']}
    expected_paths = {'/workspace/yugioh-respaldos/estable29-receipt.json'}
    for revision in (30, 31, 32, 33, 35):
        expected_paths.update({f'/workspace/yugioh-respaldos/estable{revision}-receipt.json',
                               f'/workspace/yugioh-respaldos/estable{revision}/manifest.json',
                               f'/workspace/yugioh-respaldos/estable{revision}/Analizador_YuGiOh.html'})
    require(len(old_paths) == 16 and set(old_paths) == expected_paths,
            'Prior backup paths must be exact, unique, and exclude withdrawn R34')
    verify_old_backups(old_paths)
    previous = read('/workspace/yugioh-respaldos/estable35-receipt.json')
    require(previous.get('pass') is True and previous.get('revision') == '2026.12-stable.35'
            and previous.get('head') == PRIOR_R35_HEAD, 'R35 accepted predecessor differs')
    require(previous.get('manifestSha256')
            == old_paths['/workspace/yugioh-respaldos/estable35/manifest.json']['sha256'],
            'R35 manifest binding differs')

    names = tracked_names(ROOT)
    require(names and len(names) == len(set(names)), 'Empty or duplicate tracked file list')
    original_hashes = {name: tracked_fingerprint(ROOT / safe_relative(name)) for name in names}
    original_index = git('ls-files', '--stage', '-z')

    # This is the first write: the complete gate and preservation preflight passed.
    STAGING.mkdir(mode=0o700)
    git('bundle', 'create', str(STAGING / 'project.bundle'), '--all')
    new_file(STAGING / 'Analizador_YuGiOh.html', html, 0o644)
    new_file(STAGING / 'source.json', cfg_raw)
    new_file(STAGING / 'README.md', (
        '# Recuperación R36\n\nEl HTML se abre sin instalar dependencias. '
        'Para recuperar código, documentación e historial: `git clone project.bundle MODERN`, '
        'después `git -C MODERN checkout --detach ' + cfg['documentationCommit'] + '`. '
        'validation conserva los informes vinculados a los bytes aceptados y documentation '
        'una copia de la documentación rastreada. C29/C30/C31 siguen pendientes y la '
        'puntuación competitiva es provisional. Se conservan los respaldos aceptados '
        'R29/R30/R31/R32/R33/R35; R34 permanece retirado.\n').encode('utf-8'))
    copy_validation(BASE, STAGING / 'validation')
    docs = [name for name in names if name in ('README.md', 'CAMBIOS.md') or name.startswith('docs/')]
    require(docs, 'No tracked documentation found')
    for name in docs:
        relative = safe_relative(name)
        data = plain_file(ROOT / relative)
        require(sha(data) == original_hashes[name]['sha256'], 'Documentation changed: ' + name)
        output = STAGING / 'documentation' / relative
        output.parent.mkdir(parents=True, exist_ok=True)
        new_file(output, data)
    new_file(STAGING / 'tracked-file-hashes.json', json_bytes({
        'schema': 'ygo-r36-tracked-file-hashes/v1',
        'documentationCommit': cfg['documentationCommit'], 'files': original_hashes}))

    files = []
    for path in sorted(STAGING.rglob('*')):
        require(not path.is_symlink(), 'Backup must not contain symlinks')
        if path.is_file():
            data = plain_file(path)
            files.append({'path': str(path.relative_to(STAGING)), 'bytes': len(data), 'sha256': sha(data)})
    manifest = {'schema': 'ygo-r36-recovery-files/v1',
                'sourceCommit': cfg['sourceCommit'], 'documentationCommit': cfg['documentationCommit'],
                'revision': cfg['revision'], 'buildId': cfg['buildId'],
                'htmlSha256': cfg['htmlSha256'], 'bytes': cfg['bytes'],
                'files': files}
    manifest_raw = json_bytes(manifest)
    new_file(STAGING / 'manifest.json', manifest_raw)
    verify_manifest(STAGING, files)
    require(stat.S_IMODE((STAGING / 'Analizador_YuGiOh.html').stat().st_mode) == 0o644,
            'Backup HTML mode is not 0644')
    git('bundle', 'verify', str(STAGING / 'project.bundle'))

    with tempfile.TemporaryDirectory(prefix='ygo-r36-recovery-', dir='/tmp') as temp:
        restored = Path(temp) / 'MODERN'
        git('clone', '--quiet', '--no-checkout', str(STAGING / 'project.bundle'), str(restored),
            cwd=Path(temp))
        git('checkout', '--quiet', '--detach', cfg['documentationCommit'], cwd=restored)
        require(git('rev-parse', 'HEAD', cwd=restored).decode().strip() == cfg['documentationCommit'],
                'Recovered documentation HEAD differs')
        git('fsck', '--full', cwd=restored)
        recovered_names = tracked_names(restored)
        require(recovered_names == names, 'Recovered tracked file list differs')
        require(git('ls-files', '--stage', '-z', cwd=restored) == original_index,
                'Recovered tracked file modes or object IDs differ')
        for name in names:
            require(tracked_fingerprint(restored / safe_relative(name)) == original_hashes[name],
                    'Recovered tracked file hash differs: ' + name)
        require(not git('status', '--porcelain=v1', '--untracked-files=all', cwd=restored),
                'Recovered worktree is dirty')

    # Verify both source and evidence again before promoting the new backup.
    check_source(cfg, cfg_raw, html)
    require(tracked_names(ROOT) == names and git('ls-files', '--stage', '-z') == original_index,
            'Source tracked files changed during backup')
    for name in names:
        require(tracked_fingerprint(ROOT / safe_relative(name)) == original_hashes[name],
                'Source tracked file changed during backup: ' + name)
    for relative, raw in gate_bytes.items():
        require(plain_file(BASE / relative) == raw, 'Acceptance evidence changed: ' + relative)
        require(plain_file(STAGING / 'validation' / relative) == raw,
                'Copied acceptance evidence differs: ' + relative)
    require(plain_file(STAGING / 'source.json') == cfg_raw
            and plain_file(STAGING / 'validation/source.json') == cfg_raw,
            'Copied source configuration differs')
    require(plain_file(BASE / 'diagnostic-source.json') == diagnostic_cfg_raw
            and plain_file(STAGING / 'validation/diagnostic-source.json') == diagnostic_cfg_raw,
            'Diagnostic configuration changed or copied incorrectly')
    require(plain_file(BASE / 'prior-backup-guards.json') == guards_raw, 'Prior guards changed')
    verify_old_backups(old_paths)
    verify_manifest(STAGING, files)
    require(plain_file(STAGING / 'manifest.json') == manifest_raw, 'Manifest changed')
    publish_without_overwrite()
    verify_manifest(DEST, files)
    require(plain_file(DEST / 'manifest.json') == manifest_raw, 'Published manifest changed')
    verify_old_backups(old_paths)
    check_source(cfg, cfg_raw, html)
    receipt = {
        'schema': 'ygo-r36-project-recovery-receipt/v1', 'pass': True,
        'sourceCommit': cfg['sourceCommit'], 'head': cfg['documentationCommit'],
        'revision': cfg['revision'], 'buildId': cfg['buildId'],
        'htmlSha256': cfg['htmlSha256'], 'bytes': cfg['bytes'],
        'destination': str(DEST), 'manifestSha256': sha(manifest_raw),
        'backupFilesVerified': len(files), 'recoveredTrackedFilesVerified': len(recovered_names),
        'bundleRecoveryVerified': True, 'bundleFsckVerified': True,
        'perTrackedFileHashesVerified': True, 'priorBackupFilesVerified': len(old_paths),
        'allPriorProtectedBackupFilesUnchanged': True,
    }
    new_file(RECEIPT, json_bytes(receipt))
    print(json.dumps(receipt, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()

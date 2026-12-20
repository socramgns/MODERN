#!/usr/bin/env python3
"""One-shot R37 recovery backup. Run through finish-release.py after acceptance.

All gates and reviewed helper hashes must pass before the first output is created.
Existing backups are read only. A failed staging tree or recovery checkout is kept
for inspection; this program never deletes partial output or retries itself.
"""
import fnmatch
import json
import os
from pathlib import Path
import stat
import sys
sys.dont_write_bytecode = True
from release_common import (ROOT, BASE, BACKUPS, PRIMARY, ALIAS, ENV, GATES,
    require, sha, now, plain, read, absent, relative, json_bytes, new_file, new_json,
    git, git_text, validate_cfg, check_gates, check_reviews, check_guards,
    check_unchanged, check_candidate, check_source, check_doc_diff, check_local_preparation,
    check_documentation, fingerprint, rename_no_replace)

DEST = BACKUPS / 'estable37'
STAGING = BACKUPS / 'estable37-preparando'
RECEIPT = BACKUPS / 'estable37-receipt.json'
RECOVERY = BASE / 'backup-recovery-check'
EXCLUSIONS = ('reproducible-source', 'backup-recovery-check', '.git', '.cache', 'cache',
    'caches', '.pytest_cache', '.mypy_cache', '.ruff_cache', '.npm', '.yarn', 'node_modules',
    '__pycache__', '*.pyc', '*.pyo', '*.html', '*.tmp', '*.temp', 'tmp', 'temp', 'temporary',
    'tmp-*', 'temp-*', '*-tmp', '*-temp', '*-preparando', '*profile*', 'user-data-dir',
    'cookies', '*.cookies', '*.har', 'source-research', 'saved-draft', 'saved-draft-latest')


def tracked_names(root):
    return [os.fsdecode(name) for name in git('ls-files', '-z', cwd=root).split(b'\0') if name]


def tracked_fingerprint(path):
    value = fingerprint(path)
    if value['type'] == 'file':
        value['executable'] = bool(value.pop('mode') & 0o111)
    return value


def copy_validation(source, target):
    target.mkdir(mode=0o700)
    for path in sorted(source.iterdir()):
        if any(fnmatch.fnmatch(path.name.lower(), pattern) for pattern in EXCLUSIONS):
            continue
        require(not path.is_symlink(), 'Validation symlink refused: ' + str(path))
        output = target / path.name
        if path.is_dir():
            copy_validation(path, output)
        else:
            new_file(output, plain(path))


def verify_manifest(directory, files):
    expected = {row['path'] for row in files} | {'manifest.json'}
    require(len(expected) == len(files) + 1, 'Duplicate or circular recovery manifest')
    actual = set()
    for path in directory.rglob('*'):
        require(not path.is_symlink(), 'Recovery payload symlink refused')
        if path.is_file():
            actual.add(str(path.relative_to(directory)))
    require(actual == expected, 'Recovery manifest file set differs')
    for row in files:
        data = plain(directory / relative(row['path']))
        require(len(data) == row['bytes'] and sha(data) == row['sha256'],
                'Recovery file hash differs: ' + row['path'])


def main():
    for path in (ROOT, BASE, BACKUPS):
        require(path.is_dir() and not path.is_symlink(), 'Non-symlink directory required: ' + str(path))
    cfg_raw = plain(BASE / 'source.json')
    cfg = json.loads(cfg_raw)
    validate_cfg(cfg, documentation=True)
    review, review_raw = check_reviews(cfg)
    guards_raw = check_guards(review)
    reports, gates_raw, diag_raw = check_gates(cfg)
    local_raw = check_local_preparation(cfg)
    documentation_raw = check_documentation(cfg, gates_raw)
    source_html = check_candidate(cfg)
    check_source(cfg, cfg['documentationCommit'])
    check_doc_diff(cfg, cfg['documentationCommit'])
    require(git_text('rev-parse', 'origin/' + cfg['sourceBranch']) == cfg['documentationCommit'],
            'Pushed tracking branch differs from documentation commit')
    for path in (PRIMARY, ALIAS):
        require(plain(path) == source_html and stat.S_IMODE(path.stat().st_mode) == 0o644,
                'Published readable R37 HTML differs: ' + str(path))
    inputs = {**gates_raw, **review_raw, **local_raw, 'source.json': cfg_raw,
              'diagnostic-source.json': diag_raw, 'prior-backup-guards.json': guards_raw,
              'documentation-finalized.json': documentation_raw}
    for path in (DEST, STAGING, RECEIPT, RECOVERY, BASE / 'backup-preflight.json',
                 BASE / 'backup-recovery.json'):
        absent(path)
    names = tracked_names(ROOT)
    require(names and len(names) == len(set(names)), 'Empty or duplicate tracked file list')
    source_hashes = {name: tracked_fingerprint(ROOT / relative(name)) for name in names}
    source_index = git('ls-files', '--stage', '-z')
    check_unchanged(inputs)
    # Exclusive preflight is the first mutation and prevents an automatic second attempt.
    new_json(BASE / 'backup-preflight.json', {
        'schema': 'ygo-r37-backup-preflight/v1', 'checkedAt': now(),
        'sourceCommit': cfg['sourceCommit'], 'documentationCommit': cfg['documentationCommit'],
        'inputHashes': {name: sha(data) for name, data in inputs.items()},
        'priorBackupFiles': 19, 'trackedFiles': len(names),
        'backupAccepted': False, 'recoveryAttemptStarted': True})
    STAGING.mkdir(mode=0o700)
    git('bundle', 'create', str(STAGING / 'project.bundle'), '--all', local_only=True)
    git('bundle', 'verify', str(STAGING / 'project.bundle'), local_only=True)
    new_file(STAGING / 'Analizador_YuGiOh.html', source_html)
    new_file(STAGING / 'source.json', cfg_raw)
    new_file(STAGING / 'README.md', (
        '# Recuperación R37\n\nEl HTML se abre sin instalar dependencias. '
        'Para recuperar el proyecto y su historial: `git clone project.bundle MODERN`, '
        'después `git -C MODERN checkout --detach ' + cfg['documentationCommit'] + '`.\n\n'
        'validation conserva informes y recibos disponibles antes del respaldo; excluye '
        'cachés, perfiles, dependencias y duplicados HTML. documentation conserva los '
        'documentos rastreados. C29/C30/C31 siguen pendientes, sin pruebas físicas ni de '
        'tecnología de asistencia; la puntuación competitiva sigue siendo provisional. '
        'R29/R30/R31/R32/R33/R35/R36 permanecen protegidos; R34 está retirado.\n'
    ).encode('utf-8'))
    copy_validation(BASE, STAGING / 'validation')
    for name in names:
        if name not in ('README.md', 'CAMBIOS.md') and not name.startswith('docs/'):
            continue
        data = plain(ROOT / relative(name))
        require(sha(data) == source_hashes[name]['sha256'], 'Documentation changed during backup')
        target = STAGING / 'documentation' / relative(name)
        target.parent.mkdir(parents=True, exist_ok=True)
        new_file(target, data)
    new_json(STAGING / 'tracked-file-hashes.json', {
        'schema': 'ygo-r37-tracked-file-hashes/v1',
        'documentationCommit': cfg['documentationCommit'], 'files': source_hashes})
    # Deliberately keep the recovery checkout on both success and failure. It is
    # outside the payload and excluded from copied validation data.
    RECOVERY.mkdir(mode=0o700)
    restored = RECOVERY / 'MODERN'
    git('clone', '--quiet', '--no-checkout', str(STAGING / 'project.bundle'), str(restored),
        cwd=RECOVERY, local_only=True)
    git('checkout', '--quiet', '--detach', cfg['documentationCommit'], cwd=restored, local_only=True)
    require(git_text('rev-parse', 'HEAD', cwd=restored) == cfg['documentationCommit'],
            'Recovered HEAD differs')
    git('fsck', '--full', cwd=restored, local_only=True)
    recovered_names = tracked_names(restored)
    require(recovered_names == names and git('ls-files', '--stage', '-z', cwd=restored) == source_index,
            'Recovered tracked file set, objects or executable modes differ')
    for name in names:
        require(tracked_fingerprint(restored / relative(name)) == source_hashes[name],
                'Recovered tracked file differs: ' + name)
    require(not git('status', '--porcelain=v1', '--untracked-files=all', cwd=restored),
            'Recovered checkout dirty')
    recovery = {'schema': 'ygo-r37-bundle-recovery-check/v1', 'pass': True,
        'checkedAt': now(), 'sourceCommit': cfg['sourceCommit'],
        'documentationCommit': cfg['documentationCommit'], 'buildId': cfg['buildId'],
        'htmlSha256': cfg['htmlSha256'], 'bytes': cfg['bytes'],
        'bundleSha256': sha(plain(STAGING / 'project.bundle')),
        'recoveredTrackedFilesVerified': len(names), 'bundleRecoveryVerified': True,
        'bundleFsckVerified': True, 'perTrackedFileHashesVerified': True}
    new_json(STAGING / 'bundle-recovery-receipt.json', recovery)
    new_json(BASE / 'backup-recovery.json', recovery)
    new_json(STAGING / 'validation/backup-recovery.json', recovery)
    files = []
    for path in sorted(STAGING.rglob('*')):
        require(not path.is_symlink(), 'Recovery payload symlink refused')
        if path.is_file():
            data = plain(path)
            files.append({'path': str(path.relative_to(STAGING)), 'bytes': len(data), 'sha256': sha(data)})
    manifest = {'schema': 'ygo-r37-recovery-files/v1', 'revision': cfg['revision'],
        'sourceCommit': cfg['sourceCommit'], 'documentationCommit': cfg['documentationCommit'],
        'buildId': cfg['buildId'], 'htmlSha256': cfg['htmlSha256'], 'bytes': cfg['bytes'], 'files': files}
    manifest_raw = json_bytes(manifest)
    new_file(STAGING / 'manifest.json', manifest_raw)
    verify_manifest(STAGING, files)
    check_unchanged(inputs)
    for name, data in inputs.items():
        require(plain(STAGING / 'validation' / relative(name)) == data,
                'Copied acceptance input differs: ' + name)
    require(plain(STAGING / 'source.json') == cfg_raw, 'Copied source configuration differs')
    check_source(cfg, cfg['documentationCommit'])
    require(tracked_names(ROOT) == names and git('ls-files', '--stage', '-z') == source_index,
            'Source tracked file set/index changed')
    for name in names:
        require(tracked_fingerprint(ROOT / relative(name)) == source_hashes[name],
                'Source tracked file changed: ' + name)
    require(check_guards(review) == guards_raw, 'Prior backup guard receipt changed')
    for path in (PRIMARY, ALIAS):
        require(plain(path) == source_html and stat.S_IMODE(path.stat().st_mode) == 0o644,
                'Published HTML changed during backup')
    rename_no_replace(STAGING, DEST)
    verify_manifest(DEST, files)
    require(plain(DEST / 'manifest.json') == manifest_raw, 'Published recovery manifest differs')
    check_unchanged(inputs)
    check_source(cfg, cfg['documentationCommit'])
    require(check_guards(review) == guards_raw, 'Prior backups changed after publication')
    receipt = {'schema': 'ygo-r37-project-recovery-receipt/v1', 'pass': True,
        'checkedAt': now(), 'sourceCommit': cfg['sourceCommit'], 'head': cfg['documentationCommit'],
        'revision': cfg['revision'], 'buildId': cfg['buildId'], 'htmlSha256': cfg['htmlSha256'],
        'bytes': cfg['bytes'], 'destination': str(DEST), 'manifestSha256': sha(manifest_raw),
        'backupFilesVerified': len(files), 'recoveredTrackedFilesVerified': len(names),
        'bundleRecoveryVerified': True, 'bundleFsckVerified': True,
        'perTrackedFileHashesVerified': True, 'priorBackupFilesVerified': 19,
        'allPriorProtectedBackupFilesUnchanged': True}
    new_json(RECEIPT, receipt)
    print(json.dumps(receipt, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()

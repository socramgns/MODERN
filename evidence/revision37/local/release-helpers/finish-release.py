#!/usr/bin/env python3
"""Finish accepted R37 exactly once; preparation of this helper is not acceptance.

Requires seven bound gates, static helper reviews and nineteen predecessor guards.
Only final docs/evidence are committed. Global HTML, a new recovery backup and the
canonical checkout are promoted in that order, after exact byte and branch checks.
Partial failures preserve their outputs and are never automatically retried.
"""
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
sys.dont_write_bytecode = True
from release_common import (ROOT, MAIN, BASE, BACKUPS, PRIMARY, ALIAS, PREVIOUS_HEAD,
    PREVIOUS_SHA, PREVIOUS_BYTES, ENV, require, sha, now, plain, read, absent,
    new_file, new_json, replace_config, git, git_text, allowed, validate_cfg, identity,
    check_gates, check_reviews, check_guards, check_unchanged, check_candidate,
    check_local_preparation,
    check_source, check_doc_diff, verify_index, check_documentation,
    worktrees, check_canonical_predecessor)


def publish_html(target, html, predecessor):
    temporary = target.with_name(target.name + '.r37-final-tmp')
    absent(temporary)
    if predecessor:
        data = plain(target)
        require(len(data) == PREVIOUS_BYTES and sha(data) == PREVIOUS_SHA,
                'Primary predecessor changed before publication')
    else:
        absent(target)
    new_file(temporary, html)
    if predecessor:
        data = plain(target)
        require(len(data) == PREVIOUS_BYTES and sha(data) == PREVIOUS_SHA,
                'Primary predecessor changed before atomic replacement')
        temporary.replace(target)
    else:
        os.link(temporary, target)
        temporary.unlink()
    require(plain(target) == html and stat.S_IMODE(target.stat().st_mode) == 0o644,
            'Published HTML differs or is not mode 0644')


def status_changes():
    names = []
    for entry in git('status', '--porcelain=v1', '-z', '--untracked-files=all').split(b'\0'):
        if not entry:
            continue
        require(entry[2:3] == b' ' and b'R' not in entry[:2] and b'C' not in entry[:2],
                'Unexpected rename or copy during finalization')
        name = os.fsdecode(entry[3:])
        require(allowed(name), 'Finalizer changed protected path: ' + name)
        names.append(name)
    require(names, 'Finalizer produced no documentation changes')
    return names


def exact_remote(cfg, head):
    ref = 'refs/heads/' + cfg['sourceBranch']
    require(git_text('ls-remote', '--exit-code', 'origin', ref).split() == [head, ref],
            'Remote branch is not the exact expected release commit')


def main():
    for path in (ROOT, MAIN, BASE, BACKUPS):
        require(path.is_dir() and not path.is_symlink(), 'Non-symlink directory required: ' + str(path))
    cfg_raw = plain(BASE / 'source.json')
    cfg = json.loads(cfg_raw)
    validate_cfg(cfg)
    for name in ('finish-preflight.json', 'documentation-finalized.json', 'delivery-receipt.json',
                 'canonical-promotion.json', 'backup-preflight.json', 'backup-recovery.json',
                 'backup-recovery-check', 'source.json.r37-final-tmp'):
        absent(BASE / name)
    for name in ('estable37', 'estable37-preparando', 'estable37-receipt.json'):
        absent(BACKUPS / name)
    absent(ALIAS)
    for path in (PRIMARY, ALIAS):
        absent(path.with_name(path.name + '.r37-final-tmp'))
    check_source(cfg, cfg['sourceCommit'])
    html = check_candidate(cfg)
    git('merge-base', '--is-ancestor', PREVIOUS_HEAD, cfg['sourceCommit'])
    check_canonical_predecessor()
    old_worktrees = worktrees()
    reports, gates_raw, diag_raw = check_gates(cfg)
    local_raw = check_local_preparation(cfg)
    review, review_raw = check_reviews(cfg)
    guards_raw = check_guards(review)
    inputs = {**gates_raw, **review_raw, **local_raw, 'source.json': cfg_raw,
              'diagnostic-source.json': diag_raw, 'prior-backup-guards.json': guards_raw}
    check_unchanged(inputs)
    exact_remote(cfg, cfg['sourceCommit'])
    check_canonical_predecessor()
    require(worktrees() == old_worktrees, 'Historical worktrees changed during preflight')
    # First mutation is an exclusive marker. Its existence blocks any second run,
    # including a run after a finalizer which failed before producing its receipt.
    new_json(BASE / 'finish-preflight.json', {
        'schema': 'ygo-r37-finish-preflight/v1', 'checkedAt': now(),
        'sourceCommit': cfg['sourceCommit'], 'buildId': cfg['buildId'],
        'htmlSha256': cfg['htmlSha256'], 'bytes': cfg['bytes'],
        'inputHashes': {name: sha(data) for name, data in inputs.items()},
        'historicalWorktrees': old_worktrees, 'priorBackupFiles': 19,
        'finalizerAttemptStarted': True, 'releaseAccepted': False})
    subprocess.run([sys.executable, str(BASE / 'finalize-docs.py')],
                   cwd=ROOT, env=ENV, check=True)
    documentation_raw = check_documentation(cfg, gates_raw)
    require(git_text('rev-parse', 'HEAD') == cfg['sourceCommit']
            and git_text('branch', '--show-current') == cfg['sourceBranch'],
            'Finalizer changed release HEAD or branch')
    changed = status_changes()
    check_unchanged(inputs)
    require(check_guards(review) == guards_raw and worktrees() == old_worktrees,
            'Historical preservation changed during finalization')
    git('diff', '--check')
    git('add', '--', *sorted(changed))
    staged = [os.fsdecode(name) for name in git('diff', '--cached', '--name-only', '-z').split(b'\0') if name]
    require(staged and all(allowed(name) for name in staged), 'Staging exceeded docs/evidence scope')
    git('diff', '--cached', '--check')
    git('commit', '-m', 'Documenta R37: Mirrorjade, Albaz y validación aceptada [skip ci]')
    documentation = git_text('rev-parse', 'HEAD')
    require(git_text('rev-list', '--parents', '-n', '1', documentation).split()
            == [documentation, cfg['sourceCommit']], 'Documentation must be one direct source-child commit')
    check_doc_diff(cfg, documentation)
    check_source(cfg, documentation)
    check_unchanged(inputs)
    require(plain(BASE / 'documentation-finalized.json') == documentation_raw,
            'Finalizer receipt changed before push')
    exact_remote(cfg, cfg['sourceCommit'])
    ref = 'refs/heads/' + cfg['sourceBranch']
    git('push', 'origin', 'HEAD:' + ref)
    exact_remote(cfg, documentation)
    git('fetch', 'origin', ref + ':refs/remotes/origin/' + cfg['sourceBranch'])
    require(git_text('rev-parse', 'origin/' + cfg['sourceBranch']) == documentation,
            'Recorded pushed release branch differs')
    cfg.update(documentationCommit=documentation, documentationPushed=True)
    replace_config(cfg_raw, cfg)
    cfg_raw = plain(BASE / 'source.json')
    inputs['source.json'] = cfg_raw
    check_source(cfg, documentation)
    check_unchanged(inputs)
    require(check_guards(review) == guards_raw and worktrees() == old_worktrees,
            'Prior backups or worktrees changed before publication')
    check_canonical_predecessor()
    publish_html(PRIMARY, html, predecessor=True)
    publish_html(ALIAS, html, predecessor=False)
    subprocess.run([sys.executable, str(BASE / 'backup-project.py')],
                   cwd=ROOT, env=ENV, check=True)
    backup_path = BACKUPS / 'estable37-receipt.json'
    backup = read(backup_path)
    identity(backup, cfg, 'new recovery backup')
    require(backup.get('head') == documentation and backup.get('priorBackupFilesVerified') == 19,
            'Backup did not recover exact documentation or preserve nineteen prior files')
    for key in ('bundleRecoveryVerified', 'bundleFsckVerified', 'perTrackedFileHashesVerified',
                'allPriorProtectedBackupFilesUnchanged'):
        require(backup.get(key) is True, 'Recovery proof incomplete: ' + key)
    require(sha(plain(BACKUPS / 'estable37/manifest.json')) == backup.get('manifestSha256'),
            'Accepted backup manifest changed before promotion')
    require(check_guards(review) == guards_raw and worktrees() == old_worktrees,
            'Prior backups or historical worktrees changed before promotion')
    check_unchanged(inputs)
    require(plain(BASE / 'documentation-finalized.json') == documentation_raw,
            'Finalizer receipt changed during backup')
    check_source(cfg, documentation)
    # MAIN's HTML is still the predecessor, but the global HTML is now R37.
    require(git_text('branch', '--show-current', cwd=MAIN) == 'entrega/analizador-yugioh-estable36'
            and git_text('rev-parse', 'HEAD', cwd=MAIN) == PREVIOUS_HEAD
            and not git('status', '--porcelain=v1', '--untracked-files=all', cwd=MAIN),
            'Canonical predecessor changed before promotion')
    require(sha(plain(MAIN / 'Analizador_YuGiOh.html')) == PREVIOUS_SHA,
            'Canonical predecessor HTML changed before promotion')
    exact_remote(cfg, documentation)
    # Free the branch without removing either worktree or changing any old branch.
    git('switch', '--detach', documentation)
    git('switch', cfg['sourceBranch'], cwd=MAIN)
    require(git_text('rev-parse', 'HEAD', cwd=MAIN) == documentation
            and git_text('branch', '--show-current', cwd=MAIN) == cfg['sourceBranch'],
            'Canonical promotion differs from exact documentation commit')
    check_source(cfg, documentation, branch=False)
    require(plain(MAIN / 'Analizador_YuGiOh.html') == html,
            'Canonical HTML bytes differ after switch')
    (MAIN / 'Analizador_YuGiOh.html').chmod(0o644)
    require(not git('status', '--porcelain=v1', '--untracked-files=all', cwd=MAIN),
            'Promoted canonical worktree dirty')
    paths = (MAIN / 'Analizador_YuGiOh.html', ROOT / 'Analizador_YuGiOh.html', PRIMARY, ALIAS)
    for path in paths:
        require(plain(path) == html and stat.S_IMODE(path.stat().st_mode) == 0o644,
                'Promoted readable HTML differs: ' + str(path))
    index = verify_index(cfg, MAIN)
    require(check_guards(review) == guards_raw and worktrees() == old_worktrees,
            'Historical backups or worktrees changed during promotion')
    require(sha(plain(BACKUPS / 'estable37/manifest.json')) == backup['manifestSha256'],
            'New backup manifest changed during promotion')
    check_unchanged(inputs)
    exact_remote(cfg, documentation)
    receipt = {'schema': 'ygo-r37-delivery-receipt/v1', 'pass': True, 'checkedAt': now(),
        'sourceCommit': cfg['sourceCommit'], 'documentationCommit': documentation,
        'sourceBranch': cfg['sourceBranch'], 'revision': cfg['revision'],
        'buildId': cfg['buildId'], 'htmlSha256': cfg['htmlSha256'], 'bytes': cfg['bytes'],
        'htmlPath': str(PRIMARY), 'aliasPath': str(ALIAS), 'canonicalWorktree': str(MAIN),
        'releaseWorktree': str(ROOT), 'releaseWorktreeDetached': True,
        'identicalReadableHtmlPaths': [str(path) for path in paths], 'ciGroups': 141, 'runnerCommandGroups': 139, 'newCommandGroups': 3,
        'indexedFilesVerified': len(index['files']), 'priorBackupFilesVerified': 19,
        'backupReceiptSha256': sha(plain(backup_path)), 'bundleRecoveryVerified': True,
        'allPriorProtectedBackupFilesUnchanged': True, 'historicalWorktreesUnchanged': True,
        'documentationPushed': True, 'cleanGit': True,
        'historicalWorktreePreservationScope': 'HEAD_BRANCH_STATUS_INDEX_TRACKED_AND_UNTRACKED_FILES_EXCLUDING_IGNORED',
        'verifiedCriteria': 29, 'totalCriteria': 32, 'pendingCriteria': ['C29', 'C30', 'C31'],
        'competitiveScore': 'STRUCTURAL_PROVISIONAL', 'physicalDevicesTested': False,
        'assistiveTechnologyTested': False}
    new_json(BASE / 'canonical-promotion.json', {**receipt,
        'schema': 'ygo-r37-canonical-promotion/v1', 'backupsModifiedByPromotion': False})
    new_json(BASE / 'delivery-receipt.json', receipt)
    print(json.dumps(receipt, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()

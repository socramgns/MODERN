"""Read-only R36 delivery audit. Prepare now; run only after delivery.pass.

Importing this file does nothing. Execution writes only final-audit.json, with
exclusive creation; it never launches tests, browsers, network, clone or fsck.
All Git commands are read-only and optional Git locks are disabled.
"""
from pathlib import Path
import csv
import datetime
import hashlib
import io
import json
import os
import re
import stat
import subprocess
import traceback

BASE = Path('/workspace/r36-release-validation')
MAIN = Path('/workspace/MODERN')
RELEASE = Path('/workspace/MODERN-r36')
BACKUP = Path('/workspace/yugioh-respaldos/estable36')
OUTPUT = BASE / 'final-audit.json'
EXPECTED = {
    'revision': '2026.12-stable.36',
    'sourceBranch': 'entrega/analizador-yugioh-estable36',
    'sourceCommit': '76b0a196f0463a87bf9f248947db6df8aadf5268',
    'buildId': 'e130e64ca108f2389099cd67c25806439bc3111f79bdd663b10b1d2e2692e3ad',
    'htmlSha256': 'c6abfc04c2467d2e2dab8332d44a77977e022d8cdf0fbbf18fed531992cf281e',
    'bytes': 9474232, 'runId': 49732282826,
    'requiredGroups': 138, 'expectedGroups': 138,
    'bindingState': 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN',
}
DIAGNOSTIC_RUN = 49732318199
PRIOR_DOCS = '6422a94d89cdd7d6f16b46368779e699fefe0686'
GUARDS_SHA = '9a82ea5ed2ba738033826a978c744b70ef9fbfc9f4894befa8a3dbab070aba8b'
GATES = (
    'ci/acceptance.json', 'diagnostic/acceptance.json', 'live-technical-data.json',
    'frozen-source-review.json', 'reproducible-build.json',
    'release/published-feed/receipt.json', 'release/live-program-download/receipt.json',
)
DOCS = {
    'README.md', 'CAMBIOS.md', 'docs/ESTADO_PROYECTO.md', 'docs/DESARROLLO.md',
    'docs/CAMBIOS_REVISION36.md', 'evidence/README.md',
    'evidence/project-criteria.json', 'evidence/release-acceptance.json',
    'evidence/remote-acceptance.json',
}
ENV = dict(os.environ, GIT_OPTIONAL_LOCKS='0', GIT_TERMINAL_PROMPT='0',
           GIT_NO_REPLACE_OBJECTS='1')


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


def relative(name):
    require(isinstance(name, str) and name and '\\' not in name, 'Invalid relative path')
    path = Path(name)
    require(not path.is_absolute() and '..' not in path.parts and str(path) == name,
            'Unsafe relative path: ' + name)
    return path


def git(*args, cwd=MAIN):
    require(args and args[0] in {'rev-parse', 'branch', 'status', 'diff', 'ls-tree', 'show', 'merge-base'},
            'Audit refuses a non-read-only Git command')
    return subprocess.check_output(
        ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false',
         '-c', 'protocol.allow=never', *args], cwd=cwd, env=ENV, stderr=subprocess.PIPE)


def text_git(*args, cwd=MAIN):
    return git(*args, cwd=cwd).decode().strip()


def tree(commit):
    result = {}
    for entry in git('ls-tree', '-r', '-z', commit).split(b'\0'):
        if entry:
            metadata, name = entry.split(b'\t', 1)
            mode, kind, oid = metadata.decode().split()
            require(kind == 'blob', 'Unsupported tracked object')
            result[os.fsdecode(name)] = {'mode': mode, 'oid': oid}
    return result


def committed(data, name, objects):
    require(name in objects, 'File missing from immutable tree: ' + name)
    oid = hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
    require(oid == objects[name]['oid'], 'File differs from immutable Git blob: ' + name)


def bound(value, cfg, label, documentation=False):
    require(value.get('pass') is True, 'Rejected receipt: ' + label)
    for key in ('sourceCommit', 'buildId', 'htmlSha256'):
        require(value.get(key) == cfg[key], 'Wrong receipt identity: ' + label + ':' + key)
    for key in ('revision', 'sourceBranch', 'bytes'):
        if key in value:
            require(value[key] == cfg[key], 'Wrong optional receipt identity: ' + label + ':' + key)
    if documentation:
        require(value.get('documentationCommit', value.get('head')) == cfg['documentationCommit'],
                'Wrong documentation commit: ' + label)


def inventory(directory):
    result = set()
    for path in directory.rglob('*'):
        require(not path.is_symlink(), 'Symlink refused: ' + str(path))
        if path.is_file():
            result.add(str(path.relative_to(directory)))
        else:
            require(path.is_dir(), 'Unsupported inventory entry: ' + str(path))
    return result


def verify_rows(directory, rows, extra=()):
    require(isinstance(rows, list) and rows, 'Empty file manifest')
    names = [str(relative(row['path'])) for row in rows]
    require(len(names) == len(set(names)), 'Duplicate file manifest path')
    require(inventory(directory) == set(names) | set(extra), 'Manifest inventory differs')
    for row in rows:
        data = plain(directory / relative(row['path']))
        require(len(data) == row['bytes'] and sha(data) == row['sha256'],
                'Manifest payload changed: ' + str(directory / row['path']))


def fingerprint(path):
    info = path.lstat()
    if stat.S_ISLNK(info.st_mode):
        data = os.fsencode(os.readlink(path))
        return {'type': 'symlink', 'bytes': len(data), 'sha256': sha(data)}
    require(stat.S_ISREG(info.st_mode), 'Unsupported tracked file: ' + str(path))
    data = path.read_bytes()
    return {'type': 'file', 'bytes': len(data), 'sha256': sha(data),
            'executable': bool(info.st_mode & 0o111)}


def audit(report):
    # Mandatory first gate: no inspection may be mistaken for a completed delivery.
    delivery_raw = plain(BASE / 'delivery-receipt.json')
    delivery = json.loads(delivery_raw)
    require(delivery.get('pass') is True, 'Delivery receipt is not accepted')
    cfg_raw = plain(BASE / 'source.json')
    cfg = json.loads(cfg_raw)
    require(all(cfg.get(key) == value for key, value in EXPECTED.items()), 'Wrong frozen candidate configuration')
    documentation = cfg.get('documentationCommit', '')
    require(re.fullmatch('[a-f0-9]{40}', documentation) is not None
            and documentation != cfg['sourceCommit'] and cfg.get('documentationPushed') is True,
            'Pushed documentation commit is still pending')
    require(cfg.get('runUrl') == f"https://github.com/socramgns/MODERN/actions/runs/{cfg['runId']}",
            'Wrong main run URL')
    bound(delivery, cfg, 'delivery', documentation=True)
    promotion = read(BASE / 'canonical-promotion.json')
    bound(promotion, cfg, 'canonical-promotion', documentation=True)
    require(promotion.get('backupsModifiedByPromotion') is False, 'Promotion changed backups')
    require({key: value for key, value in promotion.items() if key not in {'schema', 'backupsModifiedByPromotion'}}
            == {key: value for key, value in delivery.items() if key != 'schema'}, 'Promotion differs from delivery')
    for key in ('releaseWorktreeDetached', 'bundleRecoveryVerified', 'allPriorProtectedBackupFilesUnchanged',
                'historicalWorktreesUnchanged', 'documentationPushed', 'cleanGit'):
        require(delivery.get(key) is True, 'Incomplete delivery: ' + key)
    require(delivery.get('canonicalWorktree') == str(MAIN) and delivery.get('releaseWorktree') == str(RELEASE),
            'Unexpected delivered worktrees')
    report.update({key: cfg[key] for key in EXPECTED})
    report['documentationCommit'] = documentation
    report['checks'].append('accepted_delivery_and_canonical_receipts_bound')

    for directory, branch in ((MAIN, cfg['sourceBranch']), (RELEASE, '')):
        require(text_git('rev-parse', 'HEAD', cwd=directory) == documentation, 'Wrong final HEAD')
        require(text_git('branch', '--show-current', cwd=directory) == branch, 'Wrong final branch/detached state')
        require(not git('status', '--porcelain=v1', '--untracked-files=all', cwd=directory), 'Dirty final worktree')
    require(text_git('rev-parse', 'origin/' + cfg['sourceBranch']) == documentation, 'Recorded remote branch differs')
    git('merge-base', '--is-ancestor', cfg['sourceCommit'], documentation)
    changed = [os.fsdecode(name) for name in git('diff', '--name-only', '-z', cfg['sourceCommit'], documentation).split(b'\0') if name]
    require(changed and all(name in DOCS or name.startswith('evidence/revision36/') for name in changed),
            'Final commit changed protected application/source files')
    objects, source_objects = tree(documentation), tree(cfg['sourceCommit'])
    report['documentationOnlyPaths'] = changed
    report['checks'].append('two_clean_worktrees_exact_documentation_head_and_docs_only_diff')

    html = git('show', cfg['sourceCommit'] + ':Analizador_YuGiOh.html')
    require(len(html) == cfg['bytes'] and sha(html) == cfg['htmlSha256'], 'Immutable HTML differs')
    html_paths = [MAIN / 'Analizador_YuGiOh.html', RELEASE / 'Analizador_YuGiOh.html',
                  Path('/workspace/Analizador_YuGiOh.html'), Path('/workspace/Analizador_YuGiOh_R36.html')]
    require(delivery.get('identicalReadableHtmlPaths') == [str(path) for path in html_paths], 'Wrong four delivered HTML paths')
    for path in html_paths:
        require(plain(path) == html and stat.S_IMODE(path.stat().st_mode) == 0o644, 'Delivered HTML bytes/mode differ')
    require(objects['Analizador_YuGiOh.html']['mode'] == '100644', 'Wrong committed HTML mode')
    generated = read(RELEASE / 'dist/build-manifest.json')
    require(all(generated.get(key) == cfg[key] for key in ('revision', 'buildId', 'htmlSha256', 'bytes')),
            'Generated build manifest differs')
    require(plain(RELEASE / relative(generated['output'])) == html, 'Generated HTML differs')
    proof_name = 'evidence/revision36/verification-source/candidate-source-proof.json'
    proof_raw = plain(MAIN / proof_name)
    committed(proof_raw, proof_name, source_objects)
    proof = json.loads(proof_raw)
    require(all(proof.get(key) == cfg[key] for key in ('revision', 'sourceBranch', 'buildId', 'htmlSha256', 'bytes', 'expectedGroups')),
            'Source proof identity differs')
    proof_names = [str(relative(row['path'])) for row in proof['files']]
    require(proof_names and len(proof_names) == len(set(proof_names)), 'Empty/duplicate source proof')
    for row in proof['files']:
        data = plain(MAIN / relative(row['path']))
        require(len(data) == row['bytes'] and sha(data) == row['sha256'], 'Source proof bytes differ')
        committed(data, row['path'], source_objects)
    report['htmlPaths'] = [str(path) for path in html_paths]
    report['checks'].append('four_mode644_html_files_exact_frozen_git_bytes_and_source_proof')

    gate_bytes = {name: plain(BASE / name) for name in GATES}
    gates = {name: json.loads(data) for name, data in gate_bytes.items()}
    for name, value in gates.items():
        bound(value, cfg, name)
    ci = gates['ci/acceptance.json']
    compact = ci.get('compactCiResult', {})
    require(str(ci.get('run')) == str(cfg['runId']) and ci.get('expectedGroups') == 138
            and ci.get('checks') and all(value is True for value in ci['checks'].values()), 'Incomplete main CI')
    require(compact.get('pass') is True and compact.get('groups') == compact.get('expectedGroups') == 138
            and compact.get('failed') == [] and compact.get('buildBindingMatches') is True
            and str(compact.get('sourceRun')) == str(cfg['runId']), 'Wrong 138-group compact CI result')
    for key in ('sourceCommit', 'buildId', 'htmlSha256'):
        require(compact.get(key) == cfg[key], 'Unbound compact result')
    require(all(ci['checks'].get(key) is True for key in
                ('three_real_browser_startups', 'seven_native_offline_controls', 'native_git_control')),
            'Native main CI controls absent')
    require(ci.get('fullRawRemoteReportDownloaded') is False and ci.get('rawReportDigestRecomputed') is False,
            'Remote raw-report limitation differs from recorded evidence')
    diag_cfg = read(BASE / 'diagnostic-source.json')
    require(all(diag_cfg.get(key) == cfg[key] for key in EXPECTED if key != 'runId')
            and diag_cfg.get('runId') == DIAGNOSTIC_RUN and diag_cfg.get('mainRunId') == cfg['runId'],
            'Diagnostic configuration belongs to another candidate/run')
    diag = gates['diagnostic/acceptance.json']
    detail = diag.get('diagnostic', {})
    require(str(diag.get('runId')) == str(DIAGNOSTIC_RUN) and diag.get('checks')
            and all(value is True for value in diag['checks'].values())
            and diag['checks'].get('fourteen_checks_per_engine') is True
            and diag['checks'].get('all_three_native_file_boots') is True, 'Incomplete native diagnostic')
    require(str(detail.get('sourceRun')) == str(DIAGNOSTIC_RUN)
            and all(detail.get(key) == cfg[key] for key in ('sourceCommit', 'buildId', 'htmlSha256')),
            'Unbound native diagnostic detail')
    browsers = detail.get('browsers', [])
    require(sorted(row.get('engine') for row in browsers) == ['chromium', 'firefox', 'webkit']
            and all(row.get('pass') is True and row.get('tests') == row.get('passedTests') == 14
                    and row.get('fileNavigation', {}).get('verified') is True and row.get('pageErrors') == []
                    for row in browsers), 'Expected fourteen native-file controls in all three browsers')
    live = gates['live-technical-data.json']
    require(all(live.get(key) is True for key in ('liveCheckSucceeded', 'liveDataAndDeckRecoverAfterReload',
                'allRequestedDataProvidersPassed', 'deckPreserved'))
            and live.get('pageErrors') == [] and live.get('tlsValidationDisabled') is False
            and live.get('applicationApisReplaced') is False, 'Live provider/reload scope differs')
    for name in ('frozen-source-review.json', 'reproducible-build.json'):
        require(gates[name].get('checks') and all(value is True for value in gates[name]['checks'].values()),
                'Incomplete detailed gate: ' + name)
    feed = gates['release/published-feed/receipt.json']
    require(feed.get('exactCommittedBytes') is True and feed.get('bytes') == cfg['bytes'], 'Feed bytes differ')
    download = gates['release/live-program-download/receipt.json']
    require(len(download.get('checks', [])) == 8 and all(row.get('pass') is True for row in download['checks'])
            and download.get('sourceApplicationRevision') == '2026.12-stable.35'
            and download.get('workingCopyAutomaticallyInstalled') is False
            and download.get('download', {}).get('openedOrExecuted') is False, 'Native saved-download scope differs')
    comparison = download.get('reloadComparison', {})
    baseline = comparison.get('before', {})
    identities = baseline.get('snapshots', {})
    require(set(identities) == {'tcg', 'tcgTraditional', 'ocg', 'master', 'duelLinksSpeed', 'duelLinksRush',
                              'rush', 'speedDuel', 'goat', 'timeWizard'}
            and all(isinstance(identities[key], str) and identities[key] for key in ('tcg', 'tcgTraditional', 'ocg'))
            and all(value is None or isinstance(value, str) and value for value in identities.values())
            and comparison.get('sameBaselineState') is True and comparison.get('after') == baseline,
            'Ten-policy reload states differ or absent lists were filtered')
    report['gateHashes'] = {name: sha(data) for name, data in gate_bytes.items()}
    report['checks'].append('seven_fresh_exact_candidate_gates_138_groups_and_14x3_native_controls')

    documentation_report = read(BASE / 'documentation-finalized.json')
    bound(documentation_report, cfg, 'documentation-finalized')
    require(documentation_report.get('sourceProtectedUnchanged') is True
            and documentation_report.get('gateHashes') == report['gateHashes'], 'Documentation gate hashes differ')
    index_name = 'evidence/revision36/index.json'
    index_raw = plain(MAIN / index_name)
    require(documentation_report.get('indexSha256') == sha(index_raw), 'Documentation index digest differs')
    index = json.loads(index_raw)
    require(all(index.get(key) == cfg[key] for key in ('revision', 'sourceCommit', 'buildId', 'htmlSha256')),
            'Evidence index identity differs')
    rows = index.get('files', [])
    names = [str(relative(row['path'])) for row in rows]
    require(names and len(names) == len(set(names))
            and all(name.startswith('evidence/revision36/') and name != index_name for name in names), 'Unsafe evidence index')
    for directory in (MAIN, RELEASE):
        actual = {'evidence/revision36/' + name for name in inventory(directory / 'evidence/revision36')}
        require(actual == set(names) | {index_name}, 'Evidence index omits or invents payload files')
        require(plain(directory / index_name) == index_raw, 'Worktree evidence index differs')
        for row in rows:
            data = plain(directory / relative(row['path']))
            require(len(data) == row['bytes'] and sha(data) == row['sha256'], 'Indexed evidence bytes differ')
            committed(data, row['path'], objects)
    committed(index_raw, index_name, objects)
    require(documentation_report.get('indexFiles') == delivery.get('indexedFilesVerified') == len(rows),
            'Indexed file count receipts differ')
    require(set(changed) <= set(documentation_report.get('writtenFiles', [])), 'Unreported documentation change')
    aliases = {
        'ci/acceptance.json': 'remote-ci/acceptance.json',
        'diagnostic/acceptance.json': 'remote-ci/compatibility-diagnostic.json',
        'live-technical-data.json': 'local/live-technical-data.json',
        'frozen-source-review.json': 'local/frozen-source-review.json',
        'reproducible-build.json': 'local/reproducible-build.json',
        'release/published-feed/receipt.json': 'published-feed/receipt.json',
        'release/live-program-download/receipt.json': 'local/live-program-download.json',
    }
    for name, alias in aliases.items():
        require(plain(MAIN / 'evidence/revision36' / relative(alias)) == gate_bytes[name],
                'Indexed gate copy differs from accepted external receipt')
    require(plain(MAIN / 'evidence/remote-acceptance.json') == gate_bytes['ci/acceptance.json'],
            'Final remote-acceptance document differs from bound CI')
    report.update(indexSha256=sha(index_raw), indexedPayloadFiles=rows)
    report['checks'].append('documentation_gate_hashes_and_every_dynamic_index_payload_bound_to_final_commit')

    backup_receipt_path = BACKUP.with_name('estable36-receipt.json')
    backup_raw = plain(backup_receipt_path)
    backup = json.loads(backup_raw)
    bound(backup, cfg, 'backup', documentation=True)
    require(delivery.get('backupReceiptSha256') == sha(backup_raw) and backup.get('destination') == str(BACKUP),
            'Delivery backup receipt binding differs')
    for key in ('bundleRecoveryVerified', 'bundleFsckVerified', 'perTrackedFileHashesVerified',
                'allPriorProtectedBackupFilesUnchanged'):
        require(backup.get(key) is True, 'Backup verification missing: ' + key)
    manifest_raw = plain(BACKUP / 'manifest.json')
    require(sha(manifest_raw) == backup.get('manifestSha256'), 'Backup manifest differs from recovery receipt')
    manifest = json.loads(manifest_raw)
    require(manifest.get('schema') == 'ygo-r36-recovery-files/v1'
            and all(manifest.get(key) == cfg[key] for key in
                    ('sourceCommit', 'documentationCommit', 'revision', 'buildId', 'htmlSha256', 'bytes')),
            'Recovery manifest identity differs')
    verify_rows(BACKUP, manifest.get('files', []), extra=('manifest.json',))
    require(backup.get('backupFilesVerified') == len(manifest['files']), 'Backup manifest count differs')
    require(plain(BACKUP / 'Analizador_YuGiOh.html') == html
            and stat.S_IMODE((BACKUP / 'Analizador_YuGiOh.html').stat().st_mode) == 0o644,
            'Recovery HTML differs')
    require(plain(BACKUP / 'source.json') == cfg_raw, 'Recovery configuration differs')
    for name, raw in gate_bytes.items():
        require(plain(BACKUP / 'validation' / relative(name)) == raw, 'Backup gate copy differs')
    for name in ('source.json', 'diagnostic-source.json', 'prior-backup-guards.json', 'documentation-finalized.json'):
        require(plain(BACKUP / 'validation' / name) == plain(BASE / name), 'Backup validation receipt differs')
    tracked = read(BACKUP / 'tracked-file-hashes.json')
    require(tracked.get('schema') == 'ygo-r36-tracked-file-hashes/v1'
            and tracked.get('documentationCommit') == documentation
            and set(tracked.get('files', {})) == set(objects), 'Recovery tracked file inventory differs')
    for name, expected in tracked['files'].items():
        require(fingerprint(MAIN / relative(name)) == expected, 'Recovery tracked fingerprint differs: ' + name)
    require(backup.get('recoveredTrackedFilesVerified') == len(objects), 'Recovery tracked count differs')
    report.update(backupReceiptSha256=sha(backup_raw), backupManifestSha256=sha(manifest_raw),
                  backupFilesVerified=len(manifest['files']), trackedFilesVerified=len(objects))
    report['checks'].append('current_backup_manifest_all_hashes_and_existing_bundle_full_restore_receipts_verified')

    guard_raw = plain(BASE / 'prior-backup-guards.json')
    require(sha(guard_raw) == GUARDS_SHA, 'Prior backup guard changed')
    guards = json.loads(guard_raw)
    expected_paths = {'/workspace/yugioh-respaldos/estable29-receipt.json'}
    for revision in (30, 31, 32, 33, 35):
        expected_paths.update({f'/workspace/yugioh-respaldos/estable{revision}-receipt.json',
                               f'/workspace/yugioh-respaldos/estable{revision}/manifest.json',
                               f'/workspace/yugioh-respaldos/estable{revision}/Analizador_YuGiOh.html'})
    require(guards.get('pass') is True and len(guards.get('files', [])) == 16
            and {row['path'] for row in guards['files']} == expected_paths
            and backup.get('priorBackupFilesVerified') == 16, 'Wrong prior sixteen protected files')
    for row in guards['files']:
        data = plain(row['path'])
        require(len(data) == row['bytes'] and sha(data) == row['sha256'], 'Prior accepted backup changed')
    report['checks'].append('sixteen_prior_accepted_backup_files_unchanged_without_mutation')

    archive = read(MAIN / 'evidence/history/revision35-accepted/archive-manifest.json')
    require(archive.get('sourceDocumentationCommit') == PRIOR_DOCS and len(archive.get('files', [])) == 7,
            'Wrong seven-document R35 archive')
    for row in archive['files']:
        data = plain(MAIN / relative(row['archivePath']))
        require(len(data) == row['bytes'] and sha(data) == row['sha256']
                and data == git('show', PRIOR_DOCS + ':' + str(relative(row['sourcePath']))), 'R35 document archive changed')
    history = MAIN / 'evidence/revision36/history'
    failed = read(history / 'source-attempt1/ci-acceptance.json')
    cancelled = read(history / 'source-attempt2/ci-cancelled.json')
    require(failed.get('pass') is False and failed.get('sourceCommit') == 'f6c2c3b57a10399915cd59fda11e665c8edf1423'
            and str(failed.get('run')) == '49635216018' and len(failed.get('compactCiResult', {}).get('failed', [])) == 6,
            'Historical F6 failure was relabeled')
    cancelled_source = 'be2d3ccb83a429572d43552c55982cf6043bbd7a'
    require(cancelled.get('pass') is False and cancelled.get('sourceCommit') == cancelled_source
            and str(cancelled.get('run')) == '49689629995', 'Historical BE2 cancellation was relabeled')
    raw_run = read(history / 'attempt2/ci/run.json')
    raw_jobs = read(history / 'attempt2/ci/jobs.json')
    require(raw_run.get('conclusion') == 'cancelled' and raw_run.get('head_sha') == cancelled_source
            and str(raw_run.get('id')) == '49689629995', 'Historical cancelled run metadata differs')
    for name in ('verify', 'publish'):
        jobs = [row for row in raw_jobs.get('jobs', []) if row.get('name') == name]
        require(len(jobs) == 1 and jobs[0].get('conclusion') == 'cancelled', 'Historical job cancellation differs')
        if name == 'publish':
            require(jobs[0].get('steps') == [], 'Historical publisher unexpectedly executed')
    for name, outcome, run in (('diagnostic-first-failed.json', False, '49689673408'),
                               ('diagnostic-followup-passed.json', True, '49690924957')):
        historical = read(history / 'source-attempt2' / name)
        require(historical.get('pass') is outcome and str(historical.get('runId')) == run
                and all(historical.get(key) == cancelled[key] for key in ('sourceCommit', 'buildId', 'htmlSha256')),
                'Historical diagnostic identity/outcome changed')
    for name in source_objects:
        if name.startswith(('evidence/revision36/history/source-attempt1/', 'evidence/revision36/history/source-attempt2/')):
            committed(plain(MAIN / relative(name)), name, source_objects)
    report['checks'].append('seven_r35_archived_documents_and_failed_cancelled_r36_history_remain_original')

    criteria = read(MAIN / 'evidence/project-criteria.json')
    acceptance = read(MAIN / 'evidence/release-acceptance.json')
    require(all(criteria.get(key) == cfg[key] for key in ('revision', 'buildId', 'htmlSha256'))
            and criteria.get('acceptedCandidateCommit') == cfg['sourceCommit'], 'Final project criteria identity differs')
    require(criteria.get('verifiedCriteria') == 29 and criteria.get('totalCriteria') == 32
            and len(criteria.get('criteria', [])) == 32
            and sum(row['status'].startswith('VERIFICADO') for row in criteria['criteria']) == 29
            and [row['id'] for row in criteria['criteria'] if row['status'] == 'PENDIENTE'] == ['C29', 'C30', 'C31'],
            'Registered project criterion scope changed')
    require(acceptance.get('pass') is True and acceptance.get('candidateCommit') == cfg['sourceCommit']
            and all(acceptance.get(key) == cfg[key] for key in ('revision', 'sourceBranch', 'buildId', 'htmlSha256', 'bytes')),
            'Release acceptance identity differs')
    for value in (delivery, documentation_report, acceptance):
        require(value.get('verifiedCriteria') == 29 and value.get('totalCriteria') == 32
                and value.get('pendingCriteria') == ['C29', 'C30', 'C31']
                and value.get('physicalDevicesTested') is False and value.get('assistiveTechnologyTested') is False,
                'Final receipt changes pending/manual scope')
    require(acceptance.get('provisionalCompetitiveScore') is True
            and delivery.get('competitiveScore') == 'STRUCTURAL_PROVISIONAL'
            and acceptance.get('manualActualUsePerformed') is False
            and acceptance.get('newlyClosedCriteria') == []
            and acceptance.get('wholeGameCoveragePercent') is None and acceptance.get('remainingEffortPercent') is None
            and criteria.get('wholeGameCoveragePercent') is None and criteria.get('remainingEffortPercent') is None,
            'Provisional score or unknown global coverage claims changed')
    manual = read(MAIN / 'evidence/revision36/manual/C30-C31-NOT_RUN.json')
    require(manual.get('buildId') == cfg['buildId'] and manual.get('htmlSha256') == cfg['htmlSha256']
            and manual.get('performedByReporter') is False and manual.get('testedAt') is None
            and manual.get('overviewTaskCount') == 16 and manual.get('registeredTaskCount') == 27
            and len(manual.get('flows', [])) == 3
            and all(flow['result'] == 'NOT_RUN' and not flow['observed'] for flow in manual['flows'])
            and sum(len(flow['tasks']) for flow in manual['flows']) == 16
            and manual['environment']['physicalDeviceConfirmed'] is False
            and manual['environment']['assistiveTechnology']['actualUse'] is False, 'Manual overview claims execution')
    tasks = list(csv.DictReader(io.StringIO(plain(MAIN / 'evidence/revision36/manual/registro-anuncios-NOT_RUN.csv').decode())))
    require(len(tasks) == 27 and all(row['resultado'] == row['anuncio_real_lector'] == 'NOT_RUN'
                                   and not row['resultado_observado'] for row in tasks), 'Manual CSV claims actual execution')
    visual = read(BASE / 'reference-view.json')
    require(visual.get('pass') is True and len(visual.get('checks', [])) == 67
            and all(row.get('pass') is True for row in visual['checks'])
            and all(visual.get(key) == cfg[key] for key in ('buildId', 'htmlSha256'))
            and visual.get('geometryToleranceCssPixels') == 1 and visual.get('pageErrors') == []
            and all(visual.get('publicationRegression', {}).get(key) is True for key in
                    ('nativePublicationObserved', 'sameFullBinding', 'sameScenario', 'sameInput')),
            'Fresh 67-check visual/publication proof differs')
    model = read(BASE / 'embedded-snapshot.log')
    require(model.get('pass') is True and len(model.get('tests', [])) == 9
            and all(row.get('pass') is True for row in model['tests']), 'Nine embedded snapshot models absent')
    report['checks'].append('29_of_32_registered_criteria_27_csv_16_overview_tasks_not_run_and_provisional_score')

    require(plain(BASE / 'source.json') == cfg_raw and plain(BASE / 'delivery-receipt.json') == delivery_raw,
            'Configuration/delivery changed during audit')
    for name, raw in gate_bytes.items():
        require(plain(BASE / name) == raw, 'Acceptance gate changed during audit')
    report.update(pass_=True, documentationReceiptSha256=sha(plain(BASE / 'documentation-finalized.json')),
                  deliveryReceiptSha256=sha(delivery_raw), sourceConfigSha256=sha(cfg_raw),
                  verifiedCriteria=29, totalCriteria=32, pendingCriteria=['C29', 'C30', 'C31'],
                  competitiveScore='STRUCTURAL_PROVISIONAL', physicalDevicesTested=False,
                  assistiveTechnologyTested=False, manualActualUsePerformed=False,
                  wholeGameCoveragePercent=None, remainingEffortPercent=None)
    report['pass'] = report.pop('pass_')


def main():
    require(not os.path.lexists(OUTPUT), 'Refusing to overwrite an earlier final audit')
    report = {'schema': 'ygo-r36-final-readonly-audit/v1', 'pass': False,
              'checkedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'checks': [],
              'executionScope': 'READ_ONLY_RECEIPTS_FILES_HASHES_AND_GIT_QUERIES',
              'testsBrowsersNetworkCloneFsckOrRebuildExecuted': False,
              'repositoryGlobalHtmlAndBackupWritesPerformed': False,
              'limitations': ['C29 official dated availability/pools remain pending.',
                              'C30 actual assistive technology use remains NOT_RUN.',
                              'C31 identified physical devices remain NOT_RUN.',
                              'Competitive score remains structural and provisional.',
                              '29/32 is a registered-criteria count, not overall game coverage or effort.',
                              'The complete remote raw CI report was not downloaded or rehashed.',
                              'Bundle restoration is evidenced by the accepted hashed backup receipt; it is not rerun.']}
    try:
        audit(report)
    except Exception:
        report['error'] = traceback.format_exc()
    with OUTPUT.open('x') as handle:
        handle.write(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(report['checks']), 'output': str(OUTPUT)}), flush=True)
    return 0 if report['pass'] else 1


if __name__ == '__main__':
    raise SystemExit(main())

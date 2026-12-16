#!/usr/bin/env python3
"""Audit one new committed R36 candidate and build its isolated Git archive once.

Preparation is not execution evidence. Only main() may create fresh receipts and
one new isolation directory. It never builds or edits ROOT, invokes a suite or
browser, accesses a remote service, or changes Git state. Historical receipts and
previous isolation directories are never opened for writing or reused.
"""
from pathlib import Path
from datetime import datetime, timezone
import ast
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import time

ROOT = Path('/workspace/MODERN-r36')
BASE = Path('/workspace/r36-release-validation')
ISOLATED = BASE / 'reproducible-source'
PRIOR = 'be2d3ccb83a429572d43552c55982cf6043bbd7a'
REJECTED_SOURCES = {PRIOR, 'f6c2c3b57a10399915cd59fda11e665c8edf1423'}
REJECTED_RUNS = {49689629995, 49635216018}
R35_DOCS = '6422a94d89cdd7d6f16b46368779e699fefe0686'
BRANCH = 'entrega/analizador-yugioh-estable36'
REFERENCE_SHA = 'aa53a50c382c8fbdebc5645160b819c1470a89c52fa249fa234b8c198c95be16'
PROOF_PATH = 'evidence/revision36/verification-source/candidate-source-proof.json'
APP_PATH = 'src/app/combo-workbench.js'
TEST_PATH = 'tests/reference_view_r36.py'
HISTORY_PREFIX = 'evidence/revision36/history/source-attempt2/'
# These are the already preserved raw B7 receipts, not new execution evidence.
HISTORY_SHA = {
    'source.json': '3f2653eaabfc475d7c6fce044223c4796f1c7ba63559c3a69f71f54f1eadd4c5',
    'ci-cancelled.json': 'c6a23ffc74788d440d2535bc8488b87d9e65be041792eaca4bf39cc5ce298fce',
    'diagnostic-first-failed.json': '4a751af8ee510dd471a1e8067b068ee2f67f2d01b1b5da8c9b5d8d4481124cdd',
    'diagnostic-followup-passed.json': '84c0b3e56249ac3d6a07d76640a50db12ba3fd66ea66402c0d8583e760318911',
    'candidate-source-proof.json': '18c2547b76f093915365c6a815ad31eb7ae72159312f3c751fae77733342952f',
    'publication-counterexample-review.json': '31a7c7d194099acb97faa1abff327a29d7fc8a672adac4c9ee586d10b553a13a',
    'publication-counterexample.py': '8dcdd52fd51737ec6f9c4564cd5399e9b3161e1d861aa431eda04abba4fb03ad',
    'publication-counterexample.json': '49dbac71f9671a32a82cf571fe5d29344a4c90e110c51a0897f1f97f57bf9a8d',
    'index.json': '4fb7ba4d5f6df04b4f6a04c60513043b3ea5d91c8791cbd6466f56e9908e386d',
}
CHANGED_EXISTING = {APP_PATH, TEST_PATH, PROOF_PATH,
                    'Analizador_YuGiOh.html', 'updates/app-version.json'}
HISTORY_PATHS = {HISTORY_PREFIX + name for name in HISTORY_SHA}
ALLOWED_CHANGES = CHANGED_EXISTING | HISTORY_PATHS
GIT_ENV = dict(os.environ, GIT_OPTIONAL_LOCKS='0', GIT_TERMINAL_PROMPT='0',
               GIT_NO_REPLACE_OBJECTS='1')


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(value):
    return hashlib.sha256(value).hexdigest()


def read(path):
    require(path.is_file() and not path.is_symlink(), 'Regular file required: ' + str(path))
    return path.read_bytes()


def git(*args):
    return subprocess.check_output(
        ['git', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
         '-c', 'protocol.allow=never', *args], cwd=ROOT, env=GIT_ENV,
        stderr=subprocess.PIPE)


def relative(name):
    require(isinstance(name, str) and bool(name) and '\\' not in name and '\0' not in name,
            'Unsafe repository path')
    value = Path(name)
    require(not value.is_absolute() and '..' not in value.parts
            and value.as_posix() == name and name != '.', 'Unsafe repository path')
    return value


def fresh_json(path, value):
    with path.open('xb') as handle:
        handle.write((json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode())
    path.chmod(0o644)


def tracked(commit):
    return [os.fsdecode(value) for value in git('ls-tree', '-r', '--name-only', '-z', commit).split(b'\0') if value]


def build_paths(names):
    # tools/build.py sorts pathlib.Path objects, not strings. In particular,
    # component ordering must be identical in this audit and the actual build.
    return (['manifest.json']
            + sorted((name for name in names if name.startswith('tools/') and '__pycache__' not in Path(name).parts), key=Path)
            + sorted((name for name in names if name.startswith('src/') and '__pycache__' not in Path(name).parts), key=Path))


def fingerprint(names, get):
    value = hashlib.sha256()
    for name in names:
        value.update(name.encode() + b'\0' + get(name) + b'\0')
    return value.hexdigest()


def registry(text):
    tree = ast.parse(text)
    assignments = [node.value for node in ast.walk(tree) if isinstance(node, ast.Assign)
                   and any(isinstance(target, ast.Name) and target.id == 'commands' for target in node.targets)]
    require(len(assignments) == 1 and isinstance(assignments[0], ast.List), 'One literal command registry required')
    return assignments[0], tree


def additive_ast(old, new, field=None):
    """Preserve every prior AST field; permit extra statements in code bodies.

    This preserves all old geometry assertions, check calls, browser context,
    oracle bytes and 1px tolerance. It does not execute or accept those checks.
    """
    if isinstance(old, ast.AST):
        return (type(old) is type(new)
                and all(additive_ast(value, getattr(new, key), key)
                        for key, value in ast.iter_fields(old)))
    if isinstance(old, list):
        if not isinstance(new, list):
            return False
        if field in {'body', 'orelse', 'finalbody'} and all(isinstance(n, ast.stmt) for n in old + new):
            position = 0
            for prior in old:
                while position < len(new) and not additive_ast(prior, new[position]):
                    position += 1
                if position == len(new):
                    return False
                position += 1
            return True
        return len(old) == len(new) and all(additive_ast(a, b) for a, b in zip(old, new))
    return old == new


def main():
    started_at = datetime.now(timezone.utc).isoformat()
    started = time.monotonic()
    cfg_raw = read(BASE / 'source.json')
    cfg = json.loads(cfg_raw)
    source = cfg.get('sourceCommit', '')
    require(isinstance(source, str) and re.fullmatch('[a-f0-9]{40}', source)
            and source not in REJECTED_SOURCES, 'A fresh committed source.json is required')
    for key, expected in {'revision': '2026.12-stable.36', 'sourceBranch': BRANCH,
                          'expectedGroups': 138, 'requiredGroups': 138,
                          'bindingState': 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN'}.items():
        require(cfg.get(key) == expected, 'Unexpected source binding: ' + key)
    for key in ['buildId', 'htmlSha256']:
        require(isinstance(cfg.get(key), str) and re.fullmatch('[a-f0-9]{64}', cfg[key]),
                'Expected new SHA-256 binding: ' + key)
    require(type(cfg.get('bytes')) is int and cfg['bytes'] > 0, 'Expected positive artifact byte count')
    require(type(cfg.get('runId')) is int and cfg['runId'] > 0 and cfg['runId'] not in REJECTED_RUNS,
            'The fresh main run must be recorded')
    require(cfg.get('runUrl') == 'https://github.com/socramgns/MODERN/actions/runs/' + str(cfg['runId']),
            'Main run URL does not bind the configured run')
    build_id, html_sha, html_bytes = cfg['buildId'], cfg['htmlSha256'], cfg['bytes']
    prior_release = json.loads(git('show', PRIOR + ':updates/app-version.json'))
    require(build_id != prior_release['buildId'] and html_sha != prior_release['htmlSha256'],
            'Application fix requires a fresh build and HTML identity')
    for path in [ISOLATED, BASE/'frozen-source-review.json', BASE/'reproducible-build.json', BASE/'reproducible-build.log']:
        require(not os.path.lexists(path), 'Refusing to replace an existing result: ' + str(path))
    require(git('rev-parse', 'HEAD').decode().strip() == source, 'HEAD does not match source.json')
    require(git('branch', '--show-current').decode().strip() == BRANCH, 'Wrong release branch')
    require(not git('status', '--porcelain=v1', '--untracked-files=all'), 'Source worktree must be clean')
    git('merge-base', '--is-ancestor', PRIOR, source)
    names, prior_names = tracked(source), tracked(PRIOR)
    require(set(names) == set(prior_names) | HISTORY_PATHS, 'Only the nine named historical receipts may be added')
    changed = [os.fsdecode(value) for value in git('diff', '--no-renames', '--name-only', '-z', PRIOR, source).split(b'\0') if value]
    require(set(changed) == ALLOWED_CHANGES, 'Candidate changes differ from the explicit application/test/proof/history/HTML/update allowlist')
    protected = [name for name in prior_names if name == 'manifest.json'
                 or name.startswith(('src/', 'tools/', '.github/'))]
    for name in protected:
        data = read(ROOT/relative(name))
        require(data == git('show', source+':'+name), 'Application/workflow differs from committed bytes: ' + name)
        if name != APP_PATH:
            require(data == git('show', PRIOR+':'+name), 'Unapproved application, manifest or workflow change: ' + name)
    history_checks = []
    for tail, expected in sorted(HISTORY_SHA.items()):
        name = HISTORY_PREFIX + tail
        data = read(ROOT/relative(name))
        require(sha(data) == expected and data == git('show', source+':'+name), 'Historical receipt changed: ' + name)
        history_checks.append({'path': name, 'sha256': expected, 'bytes': len(data), 'byteExactWithCommit': True})

    proof_raw = read(ROOT/PROOF_PATH)
    require(proof_raw == git('show', source+':'+PROOF_PATH), 'Proof differs from committed bytes')
    proof = json.loads(proof_raw)
    prior_proof = json.loads(git('show', PRIOR+':'+PROOF_PATH))
    rows = proof['files']
    require(isinstance(rows, list) and len(rows) == 373
            and len({row['path'] for row in rows}) == 373, 'Expected 373 unique proof files')
    proof_names = {row['path'] for row in rows}
    require(proof_names == {row['path'] for row in prior_proof['files']}, 'All 373 original proof paths must be retained exactly')
    for key in ['revision', 'sourceBranch', 'buildId', 'htmlSha256', 'bytes', 'expectedGroups']:
        require(proof.get(key) == cfg[key], 'Wrong proof binding: ' + key)
    require(proof.get('sourceCommitBinding') == 'BOUND_EXTERNALLY_AFTER_COMMIT'
            and proof.get('priorCommands') == 134 and proof.get('newCommands') == 2,
            'Unexpected proof source/registry binding')
    require(proof.get('referenceHtmlSha256') == REFERENCE_SHA, 'Wrong Alpha1285 reference binding')
    require(proof.get('competitiveScore') == 'STRUCTURAL_PROVISIONAL'
            and proof.get('physicalDevicesTested') is False and proof.get('assistiveTechnologyTested') is False,
            'Proof must preserve stated scope limits')
    file_checks = []
    for row in rows:
        name = row['path']
        data = read(ROOT/relative(name))
        require(type(row['bytes']) is int and row['bytes'] >= 0
                and isinstance(row['sha256'], str) and re.fullmatch('[a-f0-9]{64}', row['sha256'])
                and name in names and len(data) == row['bytes'] and sha(data) == row['sha256']
                and data == git('show', source+':'+name), 'Proof file mismatch: ' + name)
        file_checks.append({'path': name, 'bytes': len(data), 'sha256': sha(data), 'byteExactWithCommit': True})
    inputs, prior_inputs = build_paths(names), build_paths(prior_names)
    workflows = [name for name in names if name.startswith('.github/workflows/')]
    require(len(inputs) == 230 and inputs == prior_inputs and set(inputs) <= proof_names,
            'All 230 unchanged build-input paths must be in proof')
    require(len(workflows) == 2 and set(workflows) <= proof_names, 'Both workflows must be in proof')
    # Also enumerate the actual worktree like tools/build.py: ignored additions
    # under src/tools must not enter the isolated or delivered build silently.
    disk_inputs = [ROOT/'manifest.json'] + sorted((ROOT/'tools').rglob('*')) + sorted((ROOT/'src').rglob('*'))
    disk_inputs = [str(path.relative_to(ROOT)) for path in disk_inputs if path.is_file() and '__pycache__' not in path.parts]
    require(disk_inputs == inputs, 'Actual worktree build-input inventory differs from the Git tree')
    require(fingerprint(inputs, lambda name: read(ROOT/name)) == build_id
            and fingerprint(inputs, lambda name: git('show', source+':'+name)) == build_id,
            'Committed or worktree build fingerprint mismatch')

    reference = read(ROOT/'tests/fixtures/alpha1285-reference.html')
    require(sha(reference) == REFERENCE_SHA, 'Original Alpha1285 bytes do not match upload')
    uploaded = Path('/workspace/attachments/2eb33f28-7d61-4b7f-84d6-21d085b0353d/Calculadora_de_Barajas_YuGiOh_Alpha_1285.html')
    require(read(uploaded) == reference, 'Committed oracle differs from uploaded reference')
    css = re.search(rb'<style\b[^>]*>([\s\S]*?)</style>', reference, re.I)
    template_css = re.search(rb'<style\b[^>]*>([\s\S]*?)</style>', read(ROOT/'src/template.html'), re.I)
    require(css is not None and template_css is not None and template_css[1].startswith(css[1]),
            'Original Alpha1285 CSS prefix changed')
    prior_test_tree = ast.parse(git('show', PRIOR+':'+TEST_PATH).decode())
    test_tree = ast.parse(read(ROOT/TEST_PATH).decode())
    require(additive_ast(prior_test_tree, test_tree), 'Reference test must add cases without changing existing checks/oracle/tolerance')

    prior_commands, _ = registry(git('show', R35_DOCS+':tests/run_all.py').decode())
    commands, tree = registry(read(ROOT/'tests/run_all.py').decode())
    require(len(prior_commands.elts) == 134 and len(commands.elts) == 136,
            'Expected 134 prior and 136 current command entries')
    require([ast.dump(n, include_attributes=False) for n in commands.elts[:134]]
            == [ast.dump(n, include_attributes=False) for n in prior_commands.elts],
            'Prior command order or arguments changed')
    require([ast.literal_eval(n.elts[0]) for n in commands.elts[-2:]]
            == ['embedded_snapshot_r36', 'reference_view_r36'], 'Unexpected added command entries')
    artifact_names = [node.value for node in ast.walk(tree) if isinstance(node, ast.Constant)
                      and node.value in ['source_syntax', 'artifact_unchanged_during_tests']]
    require(set(artifact_names) == {'source_syntax', 'artifact_unchanged_during_tests'},
            'Both artifact groups must remain registered')
    workflow = read(ROOT/'.github/workflows/verify-html.yml').decode()
    require(re.search(r'\n  verify:\n(?:.*\n)*?    timeout-minutes: 100\n', workflow) is not None,
            'Verify job timeout must remain 100 minutes')
    require('      - name: Ejecutar pruebas del entregable\n        timeout-minutes: 85\n        run: python tests/run_all.py --no-build' in workflow,
            'Full suite timeout or invocation changed')
    budget_assignments = [node.value for node in ast.walk(tree) if isinstance(node, ast.Assign)
                          and any(isinstance(target, ast.Name) and target.id == 'budget' for target in node.targets)]
    expected_budget = ast.parse("600 if name in ['release23_in_browser','release24_in_browser','release25_in_browser','release27_in_browser'] else 300", mode='eval').body
    require(len(budget_assignments) == 1 and ast.dump(budget_assignments[0], include_attributes=False)
            == ast.dump(expected_budget, include_attributes=False), 'Per-command 300/600 second budgets changed')
    html = read(ROOT/'Analizador_YuGiOh.html')
    require(html == git('show', source+':Analizador_YuGiOh.html')
            and sha(html) == html_sha and len(html) == html_bytes, 'Committed HTML binding mismatch')
    manifest_raw = read(ROOT/'dist/build-manifest.json')
    manifest = json.loads(manifest_raw)
    require(manifest['buildId'] == build_id and manifest['htmlSha256'] == html_sha
            and manifest['bytes'] == html_bytes and manifest['revision'] == cfg['revision'],
            'Current generated build manifest differs from source binding')
    output = str(relative(manifest['output']))
    require(output == 'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
            and read(ROOT/output) == html, 'Delivered dist and committed root HTML differ')
    update_raw = read(ROOT/'updates/app-version.json')
    update = json.loads(update_raw)
    require(update_raw == git('show', source+':updates/app-version.json')
            and update == {'schema': 'ygo-application-release/v1', 'revision': cfg['revision'],
                           'buildId': build_id, 'htmlSha256': html_sha, 'bytes': html_bytes,
                           'htmlPath': 'Analizador_YuGiOh.html'}, 'Committed application update manifest differs')

    # First write: all immutable source guards passed. The local Git archive
    # contains only ordinary files/directories and is extracted exactly once.
    archive = git('archive', '--format=tar', source)
    with tarfile.open(fileobj=io.BytesIO(archive), mode='r:') as package:
        members = package.getmembers()
        archive_files = []
        for member in members:
            relative(member.name)
            require(member.isfile() or member.isdir(), 'Archive link or special file refused')
            if member.isfile():
                archive_files.append(member.name)
        require(len(archive_files) == len(set(archive_files)) and set(archive_files) == set(names),
                'Archive file inventory differs from committed tree')
        ISOLATED.mkdir(mode=0o700)
        package.extractall(ISOLATED, members=members, filter='data')
    require(not (ISOLATED/'.git').exists(), 'Isolated build contains Git metadata')
    require(fingerprint(inputs, lambda name: read(ISOLATED/name)) == build_id, 'Archived input fingerprint differs')
    binding = {key: cfg[key] for key in ['revision', 'sourceCommit', 'sourceBranch', 'buildId', 'htmlSha256', 'bytes']}
    repro = {'schema': 'ygo-r36-reproducible-build/v1', **binding,
             'startedAt': started_at, 'pass': False, 'isolatedCommittedTree': True,
             'archiveSourceCommit': source, 'archiveSha256': sha(archive),
             'isolationDirectory': str(ISOLATED), 'gitMetadataPresent': False,
             'buildCommand': [sys.executable, 'tools/build.py'], 'buildWorkingDirectory': str(ISOLATED),
             'buildInvocations': 1, 'buildLog': str(BASE/'reproducible-build.log'),
             'comparedFiles': [], 'checks': {}, 'ciAccepted': False, 'finalAcceptance': False,
             'notExecuted': {'fullSuite': True, 'browser': True, 'network': True, 'newCI': True,
                             'gitCommitPushOrBranchMutation': True, 'sourceWorktreeBuildOrEdits': True,
                             'physicalDeviceTesting': True, 'assistiveTechnologyTesting': True}}
    try:
        result = subprocess.run([sys.executable, 'tools/build.py'], cwd=ISOLATED,
                                capture_output=True, text=True, timeout=180)
        log = result.stdout + '\n' + result.stderr
        with (BASE/'reproducible-build.log').open('x') as handle:
            handle.write(log)
        repro.update(buildReturnCode=result.returncode, buildLogSha256=sha(log.encode()))
        require(result.returncode == 0, 'Isolated build failed')
        compared = []
        for name in [output, 'dist/build-manifest.json', 'updates/app-version.json']:
            current, rebuilt = read(ROOT/name), read(ISOLATED/name)
            require(current == rebuilt, 'Rebuilt bytes differ: ' + name)
            commit_name = ('Analizador_YuGiOh.html' if name == output else name)
            commit_bound = name != 'dist/build-manifest.json'
            if commit_bound:
                require(current == git('show', source+':'+commit_name), 'Rebuilt file differs from committed bytes: ' + name)
            compared.append({'path': name, 'originalBytes': len(current), 'rebuiltBytes': len(rebuilt),
                             'originalSha256': sha(current), 'rebuiltSha256': sha(rebuilt), 'byteExact': True,
                             'committedPath': commit_name if commit_bound else None,
                             'byteExactWithCommit': True if commit_bound else None})
        require(read(ISOLATED/output) == read(ROOT/'Analizador_YuGiOh.html')
                == git('show', source+':Analizador_YuGiOh.html'), 'Root HTML differs from rebuilt artifact')
        rebuilt_manifest = json.loads(read(ISOLATED/'dist/build-manifest.json'))
        require(rebuilt_manifest['buildId'] == build_id and rebuilt_manifest['htmlSha256'] == html_sha
                and rebuilt_manifest['bytes'] == html_bytes, 'Isolated build identity mismatch')
        require(read(BASE/'source.json') == cfg_raw, 'Source binding changed during audit')
        require(git('rev-parse', 'HEAD').decode().strip() == source
                and git('branch', '--show-current').decode().strip() == BRANCH
                and not git('status', '--porcelain=v1', '--untracked-files=all'), 'Source changed during audit')
        for row in file_checks + history_checks:
            data = read(ROOT/row['path'])
            require(sha(data) == row['sha256'] and len(data) == row['bytes'], 'Reviewed file changed during isolated build: ' + row['path'])
        require(read(ROOT/PROOF_PATH) == proof_raw and read(ROOT/'Analizador_YuGiOh.html') == html
                and read(ROOT/'dist/build-manifest.json') == manifest_raw and read(ROOT/output) == html
                and read(ROOT/'updates/app-version.json') == update_raw, 'Proof or delivered bytes changed during audit')
        repro['comparedFiles'] = compared
        repro['checks'] = dict(build_returned_zero=True, isolated_without_git_metadata=True,
                               build_id_matches_config=True, html_hash_matches_config=True,
                               html_bytes_matches_config=True, all_compared_files_byte_exact=True,
                               root_html_matches_rebuilt_dist_and_commit=True,
                               source_and_binding_unchanged_at_end=True)
        repro['pass'] = True
    except Exception as error:
        repro['error'] = {'type': type(error).__name__, 'message': str(error)}
        repro['createdAt'] = datetime.now(timezone.utc).isoformat()
        fresh_json(BASE/'reproducible-build.json', repro)
        raise
    repro['createdAt'] = datetime.now(timezone.utc).isoformat()
    fresh_json(BASE/'reproducible-build.json', repro)
    review = {'schema': 'ygo-r36-frozen-candidate-review/v1', **binding,
              'createdAt': datetime.now(timezone.utc).isoformat(), 'pass': True,
              'runId': cfg['runId'], 'expectedGroups': 138, 'sourceProofPath': PROOF_PATH,
              'sourceProofSha256': sha(proof_raw), 'sourceConfigSha256': sha(cfg_raw),
              'helperSha256': sha(read(Path(__file__))),
              'fileChecks': file_checks, 'proofFiles': 373, 'buildInputs': 230,
              'sourceFingerprint': {'worktree': build_id, 'committed': build_id, 'isolated': build_id},
              'previousCandidateSource': PRIOR, 'changedFilesAfterPreviousCandidate': changed,
              'allowedChangedFiles': sorted(ALLOWED_CHANGES), 'preservedHistory': history_checks,
              'applicationScope': {'changedFile': APP_PATH, 'allOtherSourceToolsManifestWorkflowsByteExactWithPrevious': True,
                                   'generatedRootHtmlAndUpdateManifestChanged': True},
              'referenceReview': {'sha256': REFERENCE_SHA, 'uploadedBytesMatch': True, 'cssPrefixExact': True,
                                  'priorTestAstPreservedWithAdditionsOnly': True,
                                  'geometryOracle': 'EXACT_ALPHA1285_SAME_BROWSER_CONTEXT_VIEWPORT_RUNTIME_MEASUREMENT',
                                  'geometryToleranceCssPixels': 1, 'browserExecutedByThisHelper': False},
              'registryWorkflowReview': {'priorCommands': 134, 'newCommands': 2, 'totalCommands': 136,
                                         'artifactGroups': 2, 'expectedGroups': 138,
                                         'priorCommandOrderAndArgumentsRetained': True,
                                         'fullSuiteTimeoutMinutes': 85, 'verifyJobTimeoutMinutes': 100,
                                         'defaultCommandBudgetSeconds': 300, 'extendedCommandBudgetSeconds': 600},
              'reproducibleBuild': {'path': str(BASE/'reproducible-build.json'),
                                    'sha256': sha(read(BASE/'reproducible-build.json'))},
              'checks': dict(source_head_branch_clean=True, proof_373_files_exact=True,
                             every_build_input_and_workflow_in_proof=True, build_fingerprints_exact=True,
                             only_explicit_candidate_paths_changed=True, old_history_bytes_preserved=True,
                             all_other_application_tools_manifest_workflow_bytes_unchanged=True,
                             original_alpha1285_reference_and_css_exact=True,
                             prior_reference_test_preserved_with_additions=True,
                             prior_134_commands_plus_2_preserved_138_groups=True,
                             workflow_limits_85_100_and_command_limits_300_600_unchanged=True,
                             one_fresh_isolated_build_exact=True, source_and_binding_unchanged_at_end=True),
              'competitiveScore': 'STRUCTURAL_PROVISIONAL', 'competitiveCertified': False,
              'physicalDevicesTested': False, 'assistiveTechnologyTested': False,
              'ciAccepted': False, 'finalAcceptance': False,
              'notExecuted': {'suite': True, 'browser': True, 'network': True, 'newCI': True},
              'separateEvidenceRequired': ['nine_model_checks', 'at_least_59_browser_visual_checks', 'main_CI_acceptance'],
              'elapsedSeconds': round(time.monotonic()-started, 3)}
    fresh_json(BASE/'frozen-source-review.json', review)
    print(json.dumps({'pass': True, **binding, 'proofFiles': 373, 'buildInputs': 230,
                      'isolatedBuilds': 1, 'ciAccepted': False, 'finalAcceptance': False}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()

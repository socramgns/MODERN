#!/usr/bin/env python3
"""Audit the new committed R36 candidate and build exactly one isolated archive.

Preparation is not execution evidence. This helper never builds or edits ROOT,
starts a browser/suite, uses a remote service, or changes Git state. It refuses
the historical failed source and any existing output or isolation directory.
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
BASE = Path('/workspace/r36-final-validation')
ISOLATED = BASE / 'reproducible-source'
PRIOR = 'f6c2c3b57a10399915cd59fda11e665c8edf1423'
R35_DOCS = '6422a94d89cdd7d6f16b46368779e699fefe0686'
BRANCH = 'entrega/analizador-yugioh-estable36'
BUILD = 'b7dfeefeb9ed12310d7a4ad7bcce8e1bb39ce408ef2b67dee0daad78cf8ba233'
HTML_SHA = '23d7d497140e311a6fb121a78a871732429a75283d553220b70e6856c122fb51'
REFERENCE_SHA = 'aa53a50c382c8fbdebc5645160b819c1470a89c52fa249fa234b8c198c95be16'
HTML_BYTES = 9474064
PROOF_PATH = 'evidence/revision36/verification-source/candidate-source-proof.json'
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
    value = Path(name)
    require(not value.is_absolute() and '..' not in value.parts and bool(name),
            'Unsafe repository path')
    return value


def fresh_json(path, value):
    with path.open('xb') as handle:
        handle.write((json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode())
    path.chmod(0o644)


def tracked(commit):
    return [os.fsdecode(value) for value in git('ls-tree', '-r', '--name-only', '-z', commit).split(b'\0') if value]


def build_paths(names):
    return ['manifest.json'] + sorted((name for name in names if name.startswith('tools/') and '__pycache__' not in Path(name).parts), key=Path) + sorted((name for name in names if name.startswith('src/') and '__pycache__' not in Path(name).parts), key=Path)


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


def main():
    started_at = datetime.now(timezone.utc).isoformat()
    started = time.monotonic()
    cfg_raw = read(BASE / 'source.json')
    cfg = json.loads(cfg_raw)
    source = cfg.get('sourceCommit', '')
    require(re.fullmatch('[a-f0-9]{40}', str(source)) is not None and source != PRIOR,
            'A fresh committed source.json is required, not the failed source')
    identity = {'revision': '2026.12-stable.36', 'sourceBranch': BRANCH,
                'buildId': BUILD, 'htmlSha256': HTML_SHA, 'bytes': HTML_BYTES,
                'expectedGroups': 138, 'requiredGroups': 138,
                'bindingState': 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN'}
    for key, value in identity.items():
        require(cfg.get(key) == value, 'Unexpected source binding: ' + key)
    require(isinstance(cfg.get('runId'), int) and cfg['runId'] > 0, 'The fresh main run must be recorded')
    for path in [ISOLATED, BASE/'frozen-source-review.json', BASE/'reproducible-build.json', BASE/'reproducible-build.log']:
        require(not os.path.lexists(path), 'Refusing to replace an existing result: ' + str(path))
    require(git('rev-parse', 'HEAD').decode().strip() == source, 'HEAD does not match source.json')
    require(git('branch', '--show-current').decode().strip() == BRANCH, 'Wrong release branch')
    require(not git('status', '--porcelain=v1', '--untracked-files=all'), 'Source worktree must be clean')
    git('merge-base', '--is-ancestor', PRIOR, source)
    names = tracked(source)
    require(names == tracked(PRIOR) or set(names) >= set(tracked(PRIOR)), 'Tracked historical files were removed')
    protected = [name for name in names if name == 'manifest.json' or name == 'Analizador_YuGiOh.html'
                 or name.startswith(('src/', 'tools/', '.github/')) or name == 'updates/app-version.json']
    for name in protected:
        require(read(ROOT/relative(name)) == git('show', source+':'+name) == git('show', PRIOR+':'+name),
                'Application or workflow bytes changed after failed candidate: ' + name)
    changed = [os.fsdecode(value) for value in git('diff', '--name-only', '-z', PRIOR, source).split(b'\0') if value]
    require(changed and all(name.startswith(('tests/', 'evidence/')) for name in changed),
            'Only test workflows/reference oracle and evidence may change')

    proof_raw = read(ROOT/PROOF_PATH)
    require(proof_raw == git('show', source+':'+PROOF_PATH), 'Proof differs from committed bytes')
    proof = json.loads(proof_raw)
    rows = proof['files']
    require(len(rows) == 373 and len({row['path'] for row in rows}) == 373, 'Expected 373 unique proof files')
    for key in ['revision', 'sourceBranch', 'buildId', 'htmlSha256', 'bytes', 'expectedGroups']:
        require(proof.get(key) == cfg[key], 'Wrong proof binding: ' + key)
    require(proof.get('referenceHtmlSha256') == REFERENCE_SHA, 'Wrong Alpha1285 reference binding')
    file_checks = []
    for row in rows:
        name = row['path']
        data = read(ROOT/relative(name))
        require(name in names and len(data) == row['bytes'] and sha(data) == row['sha256']
                and data == git('show', source+':'+name), 'Proof file mismatch: ' + name)
        file_checks.append({'path': name, 'bytes': len(data), 'sha256': sha(data), 'byteExactWithCommit': True})
    inputs = build_paths(names)
    proof_names = {row['path'] for row in rows}
    workflows = [name for name in names if name.startswith('.github/workflows/')]
    require(len(inputs) == 230 and set(inputs) <= proof_names, 'All 230 build inputs must be in proof')
    require(len(workflows) == 2 and set(workflows) <= proof_names, 'Both workflows must be in proof')
    require(fingerprint(inputs, lambda name: read(ROOT/name)) == BUILD
            and fingerprint(inputs, lambda name: git('show', source+':'+name)) == BUILD,
            'Committed or worktree build fingerprint mismatch')

    reference = read(ROOT/'tests/fixtures/alpha1285-reference.html')
    require(sha(reference) == REFERENCE_SHA, 'Original Alpha1285 bytes do not match upload')
    uploaded = Path('/workspace/attachments/2eb33f28-7d61-4b7f-84d6-21d085b0353d/Calculadora_de_Barajas_YuGiOh_Alpha_1285.html')
    require(read(uploaded) == reference, 'Committed oracle differs from uploaded reference')
    css = re.search(rb'<style\b[^>]*>([\s\S]*?)</style>', reference, re.I)
    template_css = re.search(rb'<style\b[^>]*>([\s\S]*?)</style>', read(ROOT/'src/template.html'), re.I)
    require(css is not None and template_css is not None and template_css[1].startswith(css[1]),
            'Original Alpha1285 CSS prefix changed')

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
    # Since the workflow and full command AST also match f6/R35, all prior
    # budgets are unchanged; no test command is executed by this helper.
    require(read(ROOT/'Analizador_YuGiOh.html') == git('show', source+':Analizador_YuGiOh.html')
            and sha(read(ROOT/'Analizador_YuGiOh.html')) == HTML_SHA
            and len(read(ROOT/'Analizador_YuGiOh.html')) == HTML_BYTES,
            'Committed HTML binding mismatch')
    manifest = json.loads(read(ROOT/'dist/build-manifest.json'))
    require(manifest['buildId'] == BUILD and manifest['htmlSha256'] == HTML_SHA
            and manifest['bytes'] == HTML_BYTES, 'Current generated manifest differs')

    # First write: all immutable source guards passed. Archive is read from
    # local Git only. Restrict extracted members to ordinary files/directories.
    archive = git('archive', '--format=tar', source)
    with tarfile.open(fileobj=io.BytesIO(archive), mode='r:') as package:
        members = package.getmembers()
        for member in members:
            relative(member.name)
            require(member.isfile() or member.isdir(), 'Archive link or special file refused')
        ISOLATED.mkdir(mode=0o700)
        package.extractall(ISOLATED, members=members, filter='data')
    require(not (ISOLATED/'.git').exists(), 'Isolated build contains Git metadata')
    require(fingerprint(inputs, lambda name: read(ISOLATED/name)) == BUILD, 'Archived input fingerprint differs')
    result = subprocess.run([sys.executable, 'tools/build.py'], cwd=ISOLATED,
                            capture_output=True, text=True, timeout=180)
    log = result.stdout + '\n' + result.stderr
    with (BASE/'reproducible-build.log').open('x') as handle:
        handle.write(log)
    binding = {key: cfg[key] for key in ['revision', 'sourceCommit', 'sourceBranch', 'buildId', 'htmlSha256', 'bytes']}
    repro = {'schema': 'ygo-r36-reproducible-build/v1', **binding,
             'startedAt': started_at, 'createdAt': datetime.now(timezone.utc).isoformat(),
             'pass': False, 'isolatedCommittedTree': True, 'isolationDirectory': str(ISOLATED),
             'gitMetadataPresent': False, 'buildReturnCode': result.returncode,
             'buildCommand': [sys.executable, 'tools/build.py'], 'buildWorkingDirectory': str(ISOLATED),
             'buildLog': str(BASE/'reproducible-build.log'), 'buildLogSha256': sha(log.encode()),
             'comparedFiles': [], 'checks': {},
             'notExecuted': {'fullSuite': True, 'browser': True, 'network': True, 'newCI': True,
                             'gitCommitPushOrBranchMutation': True, 'sourceWorktreeBuildOrEdits': True,
                             'physicalDeviceTesting': True, 'assistiveTechnologyTesting': True}}
    try:
        require(result.returncode == 0, 'Isolated build failed')
        compared = []
        for name in [manifest['output'], 'dist/build-manifest.json', 'updates/app-version.json']:
            current, rebuilt = read(ROOT/name), read(ISOLATED/name)
            require(current == rebuilt, 'Rebuilt bytes differ: ' + name)
            if name == 'updates/app-version.json':
                require(current == git('show', source+':'+name), 'Update manifest differs from commit')
            compared.append({'path': name, 'originalBytes': len(current), 'rebuiltBytes': len(rebuilt),
                             'originalSha256': sha(current), 'rebuiltSha256': sha(rebuilt), 'byteExact': True})
        require(read(ISOLATED/manifest['output']) == read(ROOT/'Analizador_YuGiOh.html')
                == git('show', source+':Analizador_YuGiOh.html'), 'Root HTML differs from rebuilt artifact')
        rebuilt_manifest = json.loads(read(ISOLATED/'dist/build-manifest.json'))
        require(rebuilt_manifest['buildId'] == BUILD and rebuilt_manifest['htmlSha256'] == HTML_SHA
                and rebuilt_manifest['bytes'] == HTML_BYTES, 'Isolated build identity mismatch')
        repro['comparedFiles'] = compared
        repro['checks'] = dict(build_returned_zero=True, isolated_without_git_metadata=True,
                               build_id_matches_config=True, html_hash_matches_config=True,
                               html_bytes_matches_config=True, all_compared_files_byte_exact=True,
                               root_html_matches_rebuilt_dist=True)
        repro['pass'] = True
    except Exception as error:
        repro['error'] = {'type': type(error).__name__, 'message': str(error)}
        fresh_json(BASE/'reproducible-build.json', repro)
        raise
    require(read(BASE/'source.json') == cfg_raw, 'Source binding changed during audit')
    require(git('rev-parse', 'HEAD').decode().strip() == source
            and git('branch', '--show-current').decode().strip() == BRANCH
            and not git('status', '--porcelain=v1', '--untracked-files=all'), 'Source changed during audit')
    for row in file_checks:
        require(sha(read(ROOT/row['path'])) == row['sha256'], 'Proof file changed during isolated build')
    require(read(ROOT/PROOF_PATH) == proof_raw, 'Proof changed during audit')
    fresh_json(BASE/'reproducible-build.json', repro)
    review = {'schema': 'ygo-r36-frozen-candidate-review/v1', **binding,
              'createdAt': datetime.now(timezone.utc).isoformat(), 'pass': True,
              'runId': cfg['runId'], 'expectedGroups': 138, 'sourceProofPath': PROOF_PATH,
              'sourceProofSha256': sha(proof_raw), 'sourceConfigSha256': sha(cfg_raw),
              'fileChecks': file_checks, 'proofFiles': 373, 'buildInputs': 230,
              'sourceFingerprint': {'worktree': BUILD, 'committed': BUILD, 'isolated': BUILD},
              'applicationAndHtmlUnchangedFromFailedCandidate': True,
              'failedCandidateSource': PRIOR, 'changedFilesAfterFailedCandidate': changed,
              'referenceReview': {'sha256': REFERENCE_SHA, 'uploadedBytesMatch': True, 'cssPrefixExact': True},
              'registryWorkflowReview': {'priorCommands': 134, 'newCommands': 2, 'totalCommands': 136,
                                         'expectedGroups': 138, 'priorCommandOrderAndArgumentsRetained': True,
                                         'fullSuiteTimeoutMinutes': 85, 'verifyJobTimeoutMinutes': 100},
              'reproducibleBuild': {'path': str(BASE/'reproducible-build.json'),
                                    'sha256': sha(read(BASE/'reproducible-build.json'))},
              'checks': dict(source_head_branch_clean=True, proof_373_files_exact=True,
                             every_build_input_and_workflow_in_proof=True, build_fingerprints_exact=True,
                             application_html_workflows_unchanged=True, only_tests_evidence_changed=True,
                             original_alpha1285_reference_and_css_exact=True,
                             prior_134_commands_plus_2_preserved_138_groups=True,
                             workflow_limits_85_100_unchanged=True, isolated_build_exact=True,
                             source_and_binding_unchanged_at_end=True),
              'competitiveScore': 'STRUCTURAL_PROVISIONAL', 'competitiveCertified': False,
              'physicalDevicesTested': False, 'assistiveTechnologyTested': False,
              'ciAccepted': False, 'finalAcceptance': False,
              'notExecuted': {'suite': True, 'browser': True, 'network': True, 'newCI': True},
              'elapsedSeconds': round(time.monotonic()-started, 3)}
    fresh_json(BASE/'frozen-source-review.json', review)
    print(json.dumps({'pass': True, 'sourceCommit': source, 'buildId': BUILD, 'htmlSha256': HTML_SHA,
                      'proofFiles': 373, 'buildInputs': 230, 'isolatedBuilds': 1}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()

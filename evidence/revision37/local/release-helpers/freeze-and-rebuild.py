#!/usr/bin/env python3
"""Audit the immutable R37 source and rebuild its Git archive once, offline."""
from pathlib import Path
from datetime import datetime, timezone
import ast
import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile

ROOT = Path('/workspace/MODERN-r37')
BASE = Path('/workspace/r37-recovery-validation')
PREVIOUS = '2df355b73aa90ac80121186572a569d02d1d5339'
PROOF = 'evidence/revision37/verification-source/candidate-source-proof.json'
REFERENCE = 'aa53a50c382c8fbdebc5645160b819c1470a89c52fa249fa234b8c198c95be16'
CHANGES = {
    'manifest.json', 'Analizador_YuGiOh.html', 'updates/app-version.json', '.gitattributes',
    '.github/workflows/verify-html.yml',
    'src/app/advanced-workbench.js', 'src/app/combo-workbench.js',
    'src/app/coverage.js', 'src/app/albaz-fusion.js', 'src/app/duel-phases.js',
    'src/app/combo-engine.js',
    'src/app/responses.js', 'src/app/swordsoul-blackout.js',
    'src/app/trigger-order.js', 'src/app/mirrorjade-departure.js',
    'tests/run_all.py', 'tests/mirrorjade_departure_r37.cjs',
    'tests/mirrorjade_departure_r37_browser.py', 'tests/albaz_priority_r37_browser.py',
    'docs/ALCANCE_COMBOS.md', 'docs/REVISION_DATOS_FORMATOS_R37.md',
    'docs/CORRECCION_INVENTARIO_R37.md',
    'tests/expanded_examples_browser.py', 'tests/release12_browser.py',
}

# Only these two exact reviewed inventory assertions may evolve: all fifteen
# legacy contracts remain strict, and one actually installed Mirrorjade packet
# is checked separately with its exact identity, zones and restriction.
REVIEWED_LEGACY_INVENTORY_TESTS = {'tests/expanded_examples_browser.py': {'candidateSha256': '49f9b0877f9fde13f3235c15a3a653b3d3a5f315a78e86f98aed5f681ee5a732',
                                        'legacyActivationZones': ['hand', 'gy'],
                                        'mirrorjadeActivationZones': ['gy', 'banished'],
                                        'mirrorjadeCardId': 44146295,
                                        'mirrorjadeRestriction': 'NONE',
                                        'newOptionalMirrorjadePackets': 1,
                                        'preservedLegacyPackets': 15,
                                        'previousSha256': '2f73563e6d9d1cfda9188d6038c360c1f8bfc78fbd26f34a207e5dca8071bdf9'},
 'tests/release12_browser.py': {'candidateSha256': 'bec722a057133002efdf65948d28e3d2259336009d65812b9e9c99b8ee5cb707',
                                'legacyActivationZones': ['hand', 'gy'],
                                'mirrorjadeActivationZones': ['gy', 'banished'],
                                'mirrorjadeCardId': 44146295,
                                'mirrorjadeRestriction': 'NONE',
                                'newOptionalMirrorjadePackets': 1,
                                'preservedLegacyPackets': 15,
                                'previousSha256': '87a7d917079b34d0c513598b4c292a4f9634101156f05a0e4384a2e32aa5e697'}}
WITHDRAWN_INVENTORY_SOURCE = '380b73eb9b1557324e0f86cbc1de28f12837fb4a'
WITHDRAWN_INVENTORY_SHA = 'f00dbd8c48dab046fac56938391f182e009033e0e13936621a756b35e3b855f7'
WITHDRAWN_INVENTORY_RUN = 50552371417
INVENTORY_FAILED_GROUPS = ['flip_effects','mechaba_monster_zones','mechaba_quick_hand','field_spell_activations','normal_trap_activations','expanded_examples_in_browser','release12_in_browser']

def need(value, why):
    if not value:
        raise RuntimeError(why)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def raw(path):
    need(path.is_file() and not path.is_symlink(), 'Regular file required: ' + str(path))
    return path.read_bytes()

def git(*args):
    return subprocess.check_output(['git', '-c', 'core.fsmonitor=false', '-c',
        'core.hooksPath=/dev/null', '-c', 'protocol.allow=never', *args], cwd=ROOT,
        env=dict(os.environ, GIT_OPTIONAL_LOCKS='0', GIT_TERMINAL_PROMPT='0'))

def fresh(path, value):
    with path.open('xb') as handle:
        handle.write((json.dumps(value, ensure_ascii=False, indent=2)+'\n').encode())
    path.chmod(0o644)

def rel(name):
    p = Path(name)
    need(isinstance(name, str) and p.as_posix() == name and not p.is_absolute()
         and '..' not in p.parts and name != '.', 'Unsafe path')
    return p

def registry(text):
    tree = ast.parse(text)
    values = [n.value for n in ast.walk(tree) if isinstance(n, ast.Assign)
        and any(isinstance(t, ast.Name) and t.id == 'commands' for t in n.targets)]
    need(len(values) == 1 and isinstance(values[0], ast.List), 'Literal registry required')
    return tree, values[0].elts

def main():
    cfg = json.loads(raw(BASE/'source.json'))
    for k, v in {'revision':'2026.12-stable.37',
                 'sourceBranch':'entrega/analizador-yugioh-estable37',
                 'expectedGroups':141, 'requiredGroups':141,
                 'bindingState':'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN'}.items():
        need(cfg.get(k) == v, 'Configuration mismatch: '+k)
    source = cfg['sourceCommit']
    need(source not in {'ff9fc41d86040b7f59f3bb166f42c1a92d184eea',WITHDRAWN_INVENTORY_SOURCE} and cfg['htmlSha256'] not in {'400a28ff7ac20941391b8d85f541ab8de1b8d0b16c60517daa7bc4d3cff69dc7','6c29c5e12001fd192622cf8c6a94b2ce3604a63ab12ef9f5fb29febba7f4937a',WITHDRAWN_INVENTORY_SHA}, 'Withdrawn cold-start, export or inventory candidates cannot be accepted')
    need(git('rev-parse','HEAD').decode().strip() == source, 'HEAD mismatch')
    need(git('branch','--show-current').decode().strip() == cfg['sourceBranch'], 'Branch mismatch')
    need(not git('status','--porcelain=v1','--untracked-files=all'), 'Clean source required')
    git('merge-base','--is-ancestor',PREVIOUS,source)
    names = [os.fsdecode(n) for n in git('ls-tree','-r','--name-only','-z',source).split(b'\0') if n]
    changed = [os.fsdecode(n) for n in git('diff','--name-only','-z',PREVIOUS,source).split(b'\0') if n]
    need(all(n in CHANGES or n.startswith(('evidence/revision37/','evidence/history/revision36-accepted/')) for n in changed), 'Unexpected source change')
    need({'manifest.json','src/app/mirrorjade-departure.js','tests/run_all.py',
          'tests/mirrorjade_departure_r37.cjs','tests/mirrorjade_departure_r37_browser.py'} <= set(changed),
         'Missing implementation or regression test')
    proof = json.loads(raw(ROOT/PROOF))
    for k in ['revision','sourceBranch','buildId','htmlSha256','bytes','expectedGroups']:
        need(proof.get(k) == cfg[k], 'Proof binding mismatch: '+k)
    need(proof.get('sourceCommitBinding') == 'BOUND_EXTERNALLY_AFTER_COMMIT'
         and proof.get('priorCommands') == 136 and proof.get('newCommands') == 3
         and proof.get('competitiveScore') == 'STRUCTURAL_PROVISIONAL'
         and proof.get('physicalDevicesTested') is False
         and proof.get('assistiveTechnologyTested') is False, 'Proof scope mismatch')
    need(proof.get('withdrawnInventoryCandidateSourceCommit') == WITHDRAWN_INVENTORY_SOURCE
         and proof.get('withdrawnInventoryCandidateRunId') == WITHDRAWN_INVENTORY_RUN
         and proof.get('withdrawnInventoryCandidateAccepted') is False
         and proof.get('withdrawnInventoryPublisherSteps') == 0
         and proof.get('withdrawnInventoryCandidateGroups') == 141
         and proof.get('withdrawnInventoryCandidatePassedGroups') == 134
         and proof.get('withdrawnInventoryCandidateFailedGroups') == INVENTORY_FAILED_GROUPS
         and proof.get('responseInventoryRegistrationGuardImplemented') is True
         and proof.get('legacyResponsePacketContractsPreserved') == 15
         and proof.get('installedMirrorjadeResponsePackets') == 1
         and proof.get('reviewedLegacyBrowserInventoryAssertionsUpdated') == list(REVIEWED_LEGACY_INVENTORY_TESTS),
         'Optional response inventory recovery scope differs')
    failed_root = ROOT/'evidence/revision37/history/source-attempt2'
    failed = json.loads(raw(failed_root/'index.json'))
    need(failed.get('sourceCommit') == WITHDRAWN_INVENTORY_SOURCE
         and failed.get('mainRunId') == WITHDRAWN_INVENTORY_RUN
         and failed.get('accepted') is False and failed.get('ciPass') is False
         and failed.get('groups') == 141 and failed.get('passedGroups') == 134
         and failed.get('failedGroups') == INVENTORY_FAILED_GROUPS
         and failed.get('publisherConclusion') == 'skipped' and failed.get('publisherSteps') == 0
         and failed.get('finishStarted') is False and failed.get('documentationFinalized') is False
         and failed.get('deliveryPromoted') is False and failed.get('fullRawRemoteReportDownloaded') is False,
         'Failed inventory candidate history is incomplete or misrepresented')
    for row in failed['files']:
        rel(row['path']); data = raw(failed_root/row['path'])
        need(len(data) == row['bytes'] and sha(data) == row['sha256'],
             'Failed candidate receipt bytes changed: '+row['path'])
    need(raw(failed_root/'candidate-source-proof.json') == git('show',WITHDRAWN_INVENTORY_SOURCE+':'+PROOF),
         'Failed inventory source proof no longer matches its immutable commit')
    rows = proof['files']; seen = set()
    previous_proof = json.loads(git('show',PREVIOUS+':evidence/revision36/verification-source/candidate-source-proof.json'))
    for row in rows:
        n = row['path']; rel(n); need(n not in seen and n in names, 'Duplicate or untracked proof file')
        seen.add(n); data = raw(ROOT/n)
        need(len(data) == row['bytes'] and sha(data) == row['sha256']
             and data == git('show',source+':'+n), 'Proof bytes mismatch: '+n)
    need({r['path'] for r in previous_proof['files']} <= seen, 'Prior proof paths removed')
    inputs = ['manifest.json'] + sorted((n for n in names if n.startswith('tools/')
        and '__pycache__' not in Path(n).parts),key=Path) + sorted((n for n in names
        if n.startswith('src/') and '__pycache__' not in Path(n).parts),key=Path)
    disk = [ROOT/'manifest.json'] + sorted((ROOT/'tools').rglob('*')) + sorted((ROOT/'src').rglob('*'))
    disk = [str(p.relative_to(ROOT)) for p in disk if p.is_file() and '__pycache__' not in p.parts]
    need(inputs == disk and set(inputs) <= seen, 'Build inventory mismatch')
    fingerprint = hashlib.sha256()
    for n in inputs:
        fingerprint.update(n.encode()+b'\0'+raw(ROOT/n)+b'\0')
    need(fingerprint.hexdigest() == cfg['buildId'], 'Build fingerprint mismatch')
    for n in names:
        if n.startswith(('.github/','tests/')) and n not in CHANGES:
            need(raw(ROOT/n) == git('show',PREVIOUS+':'+n), 'Protected workflow or old test modified: '+n)
    for n, reviewed in REVIEWED_LEGACY_INVENTORY_TESTS.items():
        need(sha(git('show',PREVIOUS+':'+n)) == reviewed['previousSha256']
             and sha(raw(ROOT/n)) == reviewed['candidateSha256'],
             'Unreviewed legacy browser inventory assertion change: '+n)
    expected_attributes = git('show',PREVIOUS+':.gitattributes') + b'\n# R37 captured primary and retained evidence must preserve exact response bytes.\nevidence/revision37/**/*.html -text -eol whitespace=-blank-at-eol,-blank-at-eof,-space-before-tab\n'
    expected_attributes += b'\n# Saved unified diffs retain their original context whitespace as evidence.\nevidence/revision37/references/mirrorjade/independent-review/startup-fix/*.diff -text -eol whitespace=-blank-at-eol,-blank-at-eof,-space-before-tab\n'
    need(raw(ROOT/'.gitattributes') == expected_attributes, 'Only the R37 raw-evidence byte preservation policies may be added')
    for n in names:
        if n.startswith('evidence/revision37/') or n.startswith('evidence/history/revision36-accepted/'):
            need(raw(ROOT/n) == git('show',source+':'+n), 'Documentary evidence normalized or altered by Git: '+n)
    prior_workflow = git('show', PREVIOUS+':.github/workflows/verify-html.yml')
    expected_workflow = prior_workflow.replace(b'    timeout-minutes: 100\n',b'    timeout-minutes: 120\n').replace(b'        timeout-minutes: 85\n',b'        timeout-minutes: 105\n')
    need(raw(ROOT/'.github/workflows/verify-html.yml') == expected_workflow,
         'Only increased overall workflow time budgets are permitted; all native gates and steps must be exact')
    need(sha(raw(ROOT/'tests/fixtures/alpha1285-reference.html')) == REFERENCE
         and proof.get('referenceHtmlSha256') == REFERENCE, 'Original visual oracle mismatch')
    for n in ['src/template.html','src/app/reference-view.js']:
        need(raw(ROOT/n) == git('show',PREVIOUS+':'+n), 'Visual source changed: '+n)
    tree, commands = registry(raw(ROOT/'tests/run_all.py').decode())
    old_tree, old_commands = registry(git('show',PREVIOUS+':tests/run_all.py').decode())
    dump = lambda n: ast.dump(n,include_attributes=False)
    need(len(old_commands) == 136 and len(commands) == 139
         and [dump(n) for n in commands[:136]] == [dump(n) for n in old_commands],
         'Existing command order or arguments changed')
    need([ast.literal_eval(n.elts[0]) for n in commands[-3:]] ==
         ['mirrorjade_departure_r37','mirrorjade_departure_r37_in_browser','albaz_priority_r37_in_browser'], 'Unexpected new commands')
    def budgets(t):
        return [dump(n.value) for n in ast.walk(t) if isinstance(n,ast.Assign)
            and any(isinstance(a,ast.Name) and a.id == 'budget' for a in n.targets)]
    old_budget = ast.parse("600 if name in ['release23_in_browser','release24_in_browser','release25_in_browser','release27_in_browser'] else 300",mode='eval').body
    new_budget = ast.parse("1200 if name=='mirrorjade_departure_r37_in_browser' else 900 if name=='albaz_priority_r37_in_browser' else 600 if name in ['release23_in_browser','release24_in_browser','release25_in_browser','release27_in_browser'] else 300",mode='eval').body
    need(budgets(old_tree) == [dump(old_budget)] and budgets(tree) == [dump(new_budget)],
         'Existing 136 per-command budgets must remain unchanged; only the two new browser groups receive 1200/900 seconds')
    artifact = raw(ROOT/'Analizador_YuGiOh.html')
    manifest = json.loads(raw(ROOT/'dist/build-manifest.json'))
    need(sha(artifact) == cfg['htmlSha256'] and len(artifact) == cfg['bytes']
         and artifact == git('show',source+':Analizador_YuGiOh.html')
         and artifact == raw(ROOT/manifest['output']), 'HTML binding mismatch')
    for k in ['revision','buildId','htmlSha256','bytes']:
        need(manifest[k] == cfg[k], 'Manifest mismatch: '+k)
    update = json.loads(raw(ROOT/'updates/app-version.json'))
    need(update == {'schema':'ygo-application-release/v1', 'revision':cfg['revision'],
        'buildId':cfg['buildId'],'htmlSha256':cfg['htmlSha256'],'bytes':cfg['bytes'],
        'htmlPath':'Analizador_YuGiOh.html'}, 'Updater manifest mismatch')
    outputs = ['frozen-source-review.json','reproducible-build.json','reproducible-build.log','reproducible-source']
    need(all(not os.path.lexists(BASE/n) for n in outputs), 'Audit output already exists')
    archive = git('archive','--format=tar',source)
    isolated = BASE/'reproducible-source'
    with tarfile.open(fileobj=io.BytesIO(archive),mode='r:') as package:
        members = package.getmembers()
        for m in members:
            rel(m.name); need(m.isfile() or m.isdir(), 'Special archive member')
        need({m.name for m in members if m.isfile()} == set(names), 'Archive inventory mismatch')
        isolated.mkdir(mode=0o700); package.extractall(isolated,members=members,filter='data')
    result = subprocess.run([sys.executable,'tools/build.py'],cwd=isolated,
        capture_output=True,text=True,timeout=180)
    with (BASE/'reproducible-build.log').open('x') as f:
        f.write(result.stdout+'\n'+result.stderr)
    checks = []
    for n in [manifest['output'],'dist/build-manifest.json','updates/app-version.json']:
        data = raw(isolated/n)
        checks.append({'path':n,'pass':data == raw(ROOT/n),'sha256':sha(data),'bytes':len(data)})
    binding = {k:cfg[k] for k in ['revision','sourceCommit','sourceBranch','buildId','htmlSha256','bytes']}
    repro = {'schema':'ygo-r37-reproducible-build/v1',**binding,
        'pass':result.returncode == 0 and all(r['pass'] for r in checks),
        'archiveSourceCommit':source,'archiveSha256':sha(archive),'buildInvocations':1,
        'isolatedCommittedTree':True,'gitMetadataPresent':False,'buildReturnCode':result.returncode,
        'comparedFiles':checks,'checks':{'isolated_build_completed':result.returncode == 0,
            'isolated_output_bytes_match':all(r['pass'] for r in checks)},
        'physicalDevicesTested':False,'assistiveTechnologyTested':False}
    fresh(BASE/'reproducible-build.json',repro)
    need(repro['pass'], 'Isolated build failed or differs')
    audit = {'schema':'ygo-r37-frozen-source-review/v1',**binding,'pass':True,
        'reviewedAt':datetime.now(timezone.utc).isoformat(),'previousAcceptedDocumentationCommit':PREVIOUS,
        'proofFiles':len(rows),'buildInputFiles':len(inputs),'changedPaths':changed,
        'oldCommandsPreserved':136,'newCommands':3,'expectedGroups':141,
        'registryWorkflowReview':{'priorCommands':136,'newCommands':3,'totalCommands':139,
            'artifactGroups':2,'expectedGroups':141,'priorCommandOrderAndArgumentsPreserved':True,
            'perCommandBudgetsPreserved':True,'workflowChecksAndNativeGatesPreserved':True,
            'newBrowserBudgetSeconds':1200,'newAlbazBrowserBudgetSeconds':900,'fullTestStepBudgetMinutes':105,'verifyJobBudgetMinutes':120},
        'visualSourceAndOriginalOraclePreserved':True,'priorChecksAndGroupBudgetsPreserved':True,
        'reviewedLegacyInventoryAssertionChanges':REVIEWED_LEGACY_INVENTORY_TESTS,
        'legacyResponseContractsPreserved':15,'newInstalledMirrorjadeResponsePackets':1,
        'failedInventoryCandidatePreserved':True,
        'withdrawnInventoryCandidate':{'sourceCommit':WITHDRAWN_INVENTORY_SOURCE,
            'runId':WITHDRAWN_INVENTORY_RUN,'accepted':False,'groups':141,'passedGroups':134,
            'failedGroups':INVENTORY_FAILED_GROUPS,'publisherSteps':0},
        'checks':{'bound_clean_source':True,'file_proof_matches_commit':True,
            'all_build_inputs_proved':True,'previous_commands_and_budgets_preserved':True,'only_overall_workflow_budgets_extended':True,
            'visual_source_and_oracle_preserved':True,'isolated_build_passed':True,
            'exact_reviewed_legacy_inventory_assertions_preserved':True,'failed_candidate_raw_history_preserved':True},
        'competitiveScore':'STRUCTURAL_PROVISIONAL','physicalDevicesTested':False,
        'assistiveTechnologyTested':False}
    fresh(BASE/'frozen-source-review.json',audit)
    print(json.dumps({'pass':True,'sourceCommit':source,'proofFiles':len(rows),'buildInputs':len(inputs)}))

if __name__ == '__main__':
    main()

"""Static review only: no helper import, browser, app, network or CI execution."""
from pathlib import Path
from datetime import datetime, timezone
import ast
import copy
import hashlib
import json
import re
import subprocess

BASE = Path('/workspace/r36-final-validation')
ROOT = Path('/workspace/MODERN-r36')
current = BASE/'release/verify-live-program-download.py'
history = BASE/'helper-history/download-nonempty-guard'
old = history/'verify-live-program-download.py'
prior_review = history/'release-helpers-review.json'
historical_receipt = ROOT/'evidence/revision35/local/live-program-download.json'
baseline_html = Path('/workspace/yugioh-respaldos/estable35/Analizador_YuGiOh.html')
cfg = json.loads((BASE/'source.json').read_text())

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def assignment(tree, name):
    return next(node for node in ast.walk(tree) if isinstance(node, ast.Assign)
        and any(isinstance(target, ast.Name) and target.id==name for target in node.targets))

def check_calls(tree):
    return [ast.dump(node,include_attributes=False) for node in ast.walk(tree)
        if isinstance(node,ast.Call) and isinstance(node.func,ast.Name) and node.func.id=='check']

old_tree = ast.parse(old.read_text())
new_tree = ast.parse(current.read_text())
old_without_guard, new_without_guard = copy.deepcopy(old_tree), copy.deepcopy(new_tree)
for tree in [old_without_guard,new_without_guard]:
    assignment(tree,'fixture_persisted').value = ast.Constant(value=None)
guard = assignment(new_tree,'fixture_persisted').value
exact_key_test = next(node for node in ast.walk(guard) if isinstance(node,ast.Compare)
    and isinstance(node.left,ast.Call) and isinstance(node.left.func,ast.Name)
    and node.left.func.id=='set' and len(node.comparators)==1 and isinstance(node.comparators[0],ast.Set))
keys = ast.literal_eval(exact_key_test.comparators[0])
required = {'tcg','tcgTraditional','ocg'}
historical = json.loads(historical_receipt.read_text())
before = historical['reloadComparison']['before']
after = historical['reloadComparison']['after']
snapshots = before['snapshots']

# Read-only structural compatibility check against the retained JSON. This
# does not run/import the browser helper or claim a new application execution.
known_shape_accepted = (set(snapshots)==keys
    and all(isinstance(snapshots[key],str) and bool(snapshots[key]) for key in required)
    and all(value is None or isinstance(value,str) and bool(value) for value in snapshots.values()))
old_nonempty_guard_rejects_known_shape = not (len(snapshots)==10
    and all(isinstance(value,str) and bool(value) for value in snapshots.values()))

baseline_source = '993cc2bfb1d0cbf98589ddb6cc7575ff8e7a3de8'
formats = subprocess.check_output(['git','show',baseline_source+':src/app/formats.js'],cwd=ROOT).decode()
policies = formats.split('const policies=freeze({',1)[1].split('\n});',1)[0]
baseline_policy_keys = set(re.findall(r'^\s*(\w+):\{',policies,re.M))
baseline_raw = baseline_html.read_bytes()
manifest_start = re.search(r'<script\b[^>]*>\s*window\.YGO_BUILD_MANIFEST\s*=\s*',baseline_raw.decode(),re.I)
manifest, _end = json.JSONDecoder().raw_decode(baseline_raw.decode()[manifest_start.end():])
current_text = current.read_text()
prior = json.loads(prior_review.read_text())
recorded_old = next(row for row in prior['helpers'] if row['path']=='release/verify-live-program-download.py')
checks = {
    'syntax_parsed_without_import_or_execution':True,
    'only_fixture_guard_ast_changed':ast.dump(old_without_guard,include_attributes=False)==ast.dump(new_without_guard,include_attributes=False),
    'all_eight_named_check_calls_and_conditions_retained':len(check_calls(new_tree))==8 and check_calls(old_tree)==check_calls(new_tree),
    'exact_ten_policy_keys_pinned_and_match_accepted_r35_source':len(keys)==10 and keys==baseline_policy_keys,
    'accepted_r35_get_snapshot_explicitly_returns_null_for_uninstalled_policy':'function getSnapshot(format){seedSnapshots();const value=snapshots.get(keyOf(format));return value?clone(value):null;}' in formats and 'if(value.complete)snapshots.set(format' in formats,
    'retained_json_has_four_nonempty_states_and_six_absent_states':sum(isinstance(value,str) and bool(value) for value in snapshots.values())==4 and sum(value is None for value in snapshots.values())==6,
    'required_three_populated_snapshots_and_other_null_or_nonempty_states_admitted':known_shape_accepted,
    'old_all_nonempty_condition_rejects_known_valid_policy_state_shape':old_nonempty_guard_rejects_known_shape,
    'full_historical_before_after_equality_includes_all_ten_states':before==after and historical['reloadComparison']['sameBaselineState'] is True,
    'preparation_full_state_equality_retained':isinstance(guard,ast.BoolOp) and ast.unparse(guard.values[0])=='before_persistence == baseline',
    'download_and_reload_full_state_comparisons_retained':'after == baseline and after[\'buildId\'] == BASELINE_BUILD' in current_text and 'and restored == baseline and' in current_text,
    'same_eight_check_success_aggregation_retained':"len(report['checks']) == 8 and all(row['pass'] for row in report['checks'])" in current_text,
    'comment_describes_ten_policy_states_including_absent_snapshots':'ALL ten policy states below, including absent snapshots' in current_text and 'ALL ten snapshot identities below' not in current_text,
    'baseline_backup_matches_pinned_r35_bytes_build_and_revision':len(baseline_raw)==9455797 and sha(baseline_html)=='284dbe376e6997a5bd780b73af5e08775a19db78b0ad626bd6586c4852d1ab5b' and manifest['buildId']=='90c69597d320c28436434d8d8d58385c2eb28fd05cecc13b87dd80a95ef49961' and manifest['revision']=='2026.12-stable.35',
    'archived_helper_matches_retained_review_hash':sha(old)==recorded_old['sha256'],
    'historical_receipt_scope_is_explicit_r33_to_r35':historical['sourceApplicationRevision']=='2026.12-stable.33' and historical['durableApplicationRecord']['lastDownload']['revision']=='2026.12-stable.35',
    'main_ci_feed_and_browser_preflight_gates_unchanged':ast.dump(assignment(old_tree,'EXPECTED_BINDING'),include_attributes=False)==ast.dump(assignment(new_tree,'EXPECTED_BINDING'),include_attributes=False) and ast.dump(next(node for node in old_tree.body if isinstance(node,ast.FunctionDef) and node.name=='preflight'),include_attributes=False)==ast.dump(next(node for node in new_tree.body if isinstance(node,ast.FunctionDef) and node.name=='preflight'),include_attributes=False),
}
assert all(checks.values()),[name for name,passed in checks.items() if not passed]
report = {
    'schema':'ygo-r36-download-policy-state-amendment-static-review/v1',
    'pass':True,'reviewChecksPass':True,'checkedAtUtc':datetime.now(timezone.utc).isoformat(),
    **{key:cfg[key] for key in ['sourceCommit','sourceBranch','buildId','htmlSha256','revision','runId']},
    'scope':'STATIC_HELPER_AMENDMENT_AND_RETAINED_JSON_COMPATIBILITY_ONLY',
    'blockingFindings':[],'checks':checks,
    'amendedHelper':{'path':str(current),'sha256':sha(current),'bytes':current.stat().st_size},
    'retainedPriorHelper':{'path':str(old),'sha256':sha(old)},
    'retainedPriorReview':{'path':str(prior_review),'sha256':sha(prior_review)},
    'historicalEvidence':{
        'path':str(historical_receipt),'sha256':sha(historical_receipt),
        'sourceApplicationRevision':historical['sourceApplicationRevision'],
        'downloadedTargetRevision':historical['durableApplicationRecord']['lastDownload']['revision'],
        'policyStateShape':{key:'ABSENT' if value is None else 'NONEMPTY_IDENTITY_STRING' for key,value in snapshots.items()},
        'newR35BrowserExecutionClaimed':False,
        'limitation':'The retained R35 release receipt observed R33 -> R35. Its policy shape is historical compatibility evidence, not an execution of the current R35 baseline. R35 code policy keys and pinned R35 backup bytes were independently read and checked.'},
    'resolution':'Require the exact ten policy keys, require complete nonempty TCG/Traditional/OCG identities, allow other states to remain absent or carry a nonempty identity, and retain full before/after equality without dropping any policy state or fabricating snapshots.',
    'supersededClaim':'The earlier static review endorsed ten nonempty snapshot identities. That requirement was incorrect: policy registration does not imply an installed restriction snapshot. Its archived helper and review remain unchanged.',
    'execution':{'helperImported':False,'helperExecuted':False,'browserExecuted':False,'applicationExecuted':False,'networkUsed':False,'ciExecuted':False,'repositoryFilesModified':False,'acceptanceClaimed':False},
    'competitiveScore':'STRUCTURAL_PROVISIONAL','physicalDevicesTested':False,'assistiveTechnologyTested':False,
}
output = BASE/'download-policy-state-amendment-review.json'
output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'pass':True,'checks':len(checks),'helperSha256':sha(current),'output':str(output)}))

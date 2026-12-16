from pathlib import Path
from datetime import datetime, timezone
import ast
import hashlib
import json
import subprocess

ROOT = Path('/workspace/MODERN-r36')
OUT = Path('/workspace/r36-fix-validation/reference')
SOURCE = 'f6c2c3b57a10399915cd59fda11e665c8edf1423'
target = ROOT/'tests/reference_view_r36.py'
fixture = ROOT/'tests/fixtures/alpha1285-reference.html'
old_bytes = subprocess.check_output(['git','show',SOURCE+':tests/reference_view_r36.py'],cwd=ROOT)
old, new = ast.parse(old_bytes.decode()), ast.parse(target.read_text())
def calls(tree):
    return [ast.dump(node,include_attributes=False) for node in ast.walk(tree)
        if isinstance(node,ast.Call) and isinstance(node.func,ast.Name) and node.func.id=='check']
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
original = json.loads((OUT/'attempt2.json').read_text())
runtime = json.loads((OUT/'runtime-oracle.json').read_text())
binding = json.loads((ROOT/'dist/build-manifest.json').read_text())
maximum_delta = max(abs(values['candidate'][key][axis]-expected[axis])
    for values in runtime['geometryMeasurements'].values()
    for key,expected in values['reference'].items() if expected is not None
    for axis in ['x','y','w','h'])
checks = {
    'original_frozen_test_focused_rerun_passed_locally':original['pass'] is True and len(original['checks'])==59,
    'runtime_reference_oracle_focused_rerun_passed':runtime['pass'] is True and len(runtime['checks'])==59,
    'all_original_check_call_asts_preserved':calls(old)==calls(new),
    'same_number_check_call_sites':len(calls(old))==len(calls(new))==15,
    'reference_fixture_is_exact_uploaded_alpha1285':sha(fixture)=='aa53a50c382c8fbdebc5645160b819c1470a89c52fa249fa234b8c198c95be16',
    'reference_candidate_measured_in_same_browser_context_and_viewport':runtime['geometryOracle']=='EXACT_ALPHA1285_SAME_BROWSER_CONTEXT_VIEWPORT_RUNTIME_MEASUREMENT',
    'one_css_pixel_tolerance_retained':runtime['geometryToleranceCssPixels']==1,
    'two_viewports_with_eighteen_anchor_or_absence_checks_each':set(runtime['geometryMeasurements'])=={'1440','390'} and all(len(v['reference'])==18 for v in runtime['geometryMeasurements'].values()),
    'reference_and_candidate_real_private_http':runtime['transport']=='NATIVE_PRIVATE_HTTP_FOREIGN_REQUESTS_ABORTED' and runtime['referenceTransport']=='NATIVE_PRIVATE_HTTP_FOREIGN_REQUESTS_ABORTED',
    'zero_original_or_candidate_javascript_errors':not runtime['pageErrors'] and not runtime['referencePageErrors'],
    'exact_frozen_html_bytes_retained':sha(ROOT/'Analizador_YuGiOh.html')==runtime['htmlSha256']==original['htmlSha256']==binding['htmlSha256']=='23d7d497140e311a6fb121a78a871732429a75283d553220b70e6856c122fb51',
    'fixture_and_test_final_hashes_match_root_handoff':sha(target)=='29080516ad632a4c1c6deaa36cd1e5595980729170383c7aefcac394d2d03c71',
}
assert all(checks.values())
report = {
    'schema':'ygo-r36-reference-oracle-fix-review/v1',
    'pass':True,'reviewedAtUtc':datetime.now(timezone.utc).isoformat(),
    'sourceCommitOfFailedCi':SOURCE,'failedCiRun':49635216018,
    'buildId':binding['buildId'],'htmlSha256':runtime['htmlSha256'],
    'ciFailureReproducedLocally':False,'ciFailureCauseConfirmed':False,
    'scope':'TEST_ONLY_REFERENCE_ORACLE_PORTABILITY_AND_FOCUSED_LOCAL_EXECUTION',
    'reason':'The original geometry fixture was measured with a different browser/OS image than CI. The exact Alpha1285 is now the runtime oracle in the same context and viewport. This removes cross-image metric assumptions without relaxing the required match; the previous CI failure is not attributed without its detailed report.',
    'changedFiles':[{'path':str(p.relative_to(ROOT)),'bytes':p.stat().st_size,'sha256':sha(p)} for p in [target,fixture]],
    'checks':checks,'localEngineVersion':runtime['engineVersion'],
    'runtimeChecks':len(runtime['checks']),'runtimeSeconds':runtime['elapsedSeconds'],
    'maximumObservedGeometryDeltaCssPixels':maximum_delta,
    'retainedAttempts':[
        {'path':str(OUT/'attempt1.json'),'pass':False,'checks':0,'cause':'Filesystem sandbox denied creation of private HTTP socket; no browser check executed.'},
        {'path':str(OUT/'attempt2.json'),'pass':original['pass'],'checks':len(original['checks']),'scope':'UNCHANGED_FROZEN_F6_TEST_SYSTEM_CHROMIUM'},
        {'path':str(OUT/'runtime-oracle.json'),'pass':runtime['pass'],'checks':len(runtime['checks']),'scope':'RUNTIME_REFERENCE_ORACLE_SYSTEM_CHROMIUM'},
    ],
    'applicationSourceModifiedByThisAgent':False,'htmlModifiedByThisAgent':False,
    'assertionsWeakened':False,'ciOrRemoteNetworkExecutedByThisAgent':False,
    'newCiAcceptanceClaimed':False,'physicalDevicesTested':False,'assistiveTechnologyTested':False,
    'competitiveScore':'STRUCTURAL_PROVISIONAL','furtherSourceEditsPlanned':False,
}
(OUT/'review.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'pass':True,'checks':len(checks),'maximumObservedGeometryDeltaCssPixels':maximum_delta}))

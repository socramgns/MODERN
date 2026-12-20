"""Check native file-opening evidence from the separate immutable diagnostic run."""
from pathlib import Path
import json
import re
import subprocess
import time

BASE = Path('/workspace/r37-recovery-validation')
cfg = json.loads((BASE / 'diagnostic-source.json').read_text())
assert cfg['revision'] == '2026.12-stable.37' and cfg['sourceBranch'] == 'entrega/analizador-yugioh-estable37'
assert cfg['expectedGroups'] == cfg['requiredGroups'] == 141
OUT = BASE / 'diagnostic'
OUT.mkdir(exist_ok=True)
REPO = 'socramgns/MODERN'
run_id = str(cfg['runId'])


def api(path):
    return json.loads(subprocess.check_output(['gh', 'api', path], text=True, timeout=45))


def save(name, value):
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n')


last = None
while True:
    run = api(f'repos/{REPO}/actions/runs/{run_id}')
    assert run['head_sha'] == cfg['sourceCommit'] and run['head_branch'] == cfg['sourceBranch']
    assert run['repository']['full_name'] == REPO and str(run['id']) == run_id
    assert run['path'] == '.github/workflows/diagnose-compatibility.yml' and run['event'] == 'workflow_dispatch'
    jobs = api(f'repos/{REPO}/actions/runs/{run_id}/jobs?per_page=100')
    save('run.json', run)
    save('jobs.json', jobs)
    state = (run['status'], run['conclusion'])
    if state != last:
        print(json.dumps({'diagnostic': run_id, 'state': state}), flush=True)
        last = state
    if run['status'] != 'completed':
        time.sleep(25)
        continue
    assert jobs['total_count'] == len(jobs['jobs']) == 1
    job = jobs['jobs'][0]
    prefix = f'https://api.github.com/repos/{REPO}/check-runs/'
    assert job['name'] == 'diagnose' and job['check_run_url'].startswith(prefix)
    check_id = job['check_run_url'][len(prefix):]
    assert re.fullmatch(r'\d+', check_id)
    check = api(f'repos/{REPO}/check-runs/{check_id}')
    assert check['head_sha'] == cfg['sourceCommit']
    annotations = api(f'repos/{REPO}/check-runs/{check_id}/annotations?per_page=100')
    save('annotations.json', annotations)
    matches = [json.loads(x['message']) for x in annotations if x.get('title') == 'YGO_COMPATIBILITY_DIAGNOSTIC']
    if run['conclusion'] == 'success' and len(matches) != 1:
        time.sleep(25)
        continue
    data = matches[0] if len(matches) == 1 else {}
    browsers = data.get('browsers', [])
    checks = {
        'run_source_repository_workflow_branch_event': True,
        'successful_run_job_and_check': run['conclusion'] == job['conclusion'] == check['conclusion'] == 'success',
        'one_diagnostic_annotation': len(matches) == 1,
        'source_build_html_and_run': data.get('sourceCommit') == cfg['sourceCommit'] and str(data.get('sourceRun')) == run_id and data.get('buildId') == cfg['buildId'] and data.get('htmlSha256') == cfg['htmlSha256'],
        'diagnostic_flags_pass': all(data.get(key) is True for key in ['pass', 'compatibilityPass', 'buildBindingMatches', 'identifiersValid', 'allThreeRuntimeChecksPassed', 'allThreeCompatibilityEnginesPassed']),
        'all_three_engines': data.get('pendingEngines') == [] and sorted(data.get('executedEngines', [])) == ['chromium', 'firefox', 'webkit'] and len(browsers) == 3,
        'fourteen_checks_per_engine': len(browsers) == 3 and all(x.get('pass') is True and x.get('tests') == x.get('passedTests') == 14 and x.get('failedTests') == [] and x.get('pageErrors') == [] for x in browsers),
        'all_three_native_file_boots': len(browsers) == 3 and all(x.get('fileNavigation', {}).get('verified') is True for x in browsers),
    }
    report = {'schema': 'ygo-r37-bound-compatibility-diagnostic/v1', 'pass': all(checks.values()),
              'sourceCommit': cfg['sourceCommit'], 'runId': cfg['runId'], 'runUrl': cfg['runUrl'],
              'buildId': cfg['buildId'], 'htmlSha256': cfg['htmlSha256'], 'checks': checks,
              'diagnostic': data, 'fullRawRemoteReportDownloaded': False,
              'assistiveTechnologyTested': False, 'physicalDevicesTested': False}
    save('acceptance.json', report)
    print(json.dumps({'pass': report['pass'], 'failedChecks': [k for k, v in checks.items() if not v]}), flush=True)
    raise SystemExit(0 if report['pass'] else 1)

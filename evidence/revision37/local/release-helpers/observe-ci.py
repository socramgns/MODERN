"""Read-only verification of one immutable run and its bound annotations."""
from pathlib import Path
import datetime
import json
import re
import subprocess
import time

BASE = Path('/workspace/r37-recovery-validation')
OUT = BASE / 'ci'
OUT.mkdir(exist_ok=True)
expected = json.loads((BASE / 'source.json').read_text())
assert expected['revision'] == '2026.12-stable.37' and expected['sourceBranch'] == 'entrega/analizador-yugioh-estable37'
assert expected['expectedGroups'] == expected['requiredGroups'] == 141
assert expected['bindingState'] == 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN'
REPO = 'socramgns/MODERN'
RUN = str(expected['runId'])


def api(path):
    for attempt in range(3):
        try:
            p = subprocess.run(['gh', 'api', path], capture_output=True, text=True, timeout=45)
        except subprocess.TimeoutExpired:
            if attempt == 2:
                raise RuntimeError('GitHub metadata timed out; same immutable run remains pending.')
            time.sleep(5)
            continue
        if not p.returncode:
            return json.loads(p.stdout)
        error = p.stderr.lower()
        transient = bool(re.search(r'http (?:429|500|502|503|504)|connection (?:reset|refused)|unexpected eof|handshake timeout|temporary failure|i/o timeout', error))
        denied = 'forbidden' in error or 'denied' in error or 'http 403' in error
        if denied or not transient or attempt == 2:
            safe = re.sub(r'https?://\S+', '[URL]', p.stderr)[:500]
            raise RuntimeError('GitHub metadata unavailable: ' + safe)
        print('Transient GitHub metadata error; retrying the same permitted API read.', flush=True)
        time.sleep(5)


def save(name, data):
    tmp = OUT / (name + '.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    tmp.replace(OUT / name)


last = None
while True:
    run = api(f'repos/{REPO}/actions/runs/{RUN}')
    assert str(run['id']) == RUN and run['repository']['full_name'] == REPO
    assert run['head_sha'] == expected['sourceCommit']
    assert run['head_branch'] == expected['sourceBranch']
    assert run['path'] == '.github/workflows/verify-html.yml' and run['event'] == 'push'
    jobs = api(f'repos/{REPO}/actions/runs/{RUN}/jobs?per_page=100')
    assert jobs['total_count'] == len(jobs['jobs']) <= 2
    verify = next((row for row in jobs['jobs'] if row['name'] == 'verify'), None)
    publish = next((row for row in jobs['jobs'] if row['name'] == 'publish'), None)
    save('run.json', run)
    save('jobs.json', jobs)
    state = (run['status'], run['conclusion'], tuple((x['name'], x['status'], x['conclusion']) for x in jobs['jobs']))
    if state != last:
        print(json.dumps({'run': RUN, 'state': state}), flush=True)
        last = state
    if run['status'] != 'completed':
        time.sleep(25)
        continue
    assert verify is not None
    prefix = f'https://api.github.com/repos/{REPO}/check-runs/'
    assert verify['check_run_url'].startswith(prefix)
    check_id = verify['check_run_url'][len(prefix):]
    assert re.fullmatch(r'\d+', check_id)
    check = api(f'repos/{REPO}/check-runs/{check_id}')
    assert check['head_sha'] == expected['sourceCommit']
    annotations = api(f'repos/{REPO}/check-runs/{check_id}/annotations?per_page=100')
    save('check.json', check)
    save('annotations.json', annotations)
    def values(title):
        return [json.loads(row['message']) for row in annotations if row.get('title') == title]
    compact = values('R25_CI_RESULT')
    engines = values('R25_RUNTIME_CHECK')
    offline = values('R23_OFFLINE_CONTROL')
    git = values('R25_GIT_RUNTIME')
    if run['conclusion'] == 'success' and (len(compact) != 1 or len(engines) != 3 or len(offline) != 1 or len(git) != 1):
        time.sleep(25)
        continue
    summary = compact[0] if len(compact) == 1 else {}
    native = offline[0] if len(offline) == 1 else {}
    workspace = git[0] if len(git) == 1 else {}
    checks = {
        'immutable_run_repository_branch_workflow_source': True,
        'run_success': run['conclusion'] == 'success',
        'verify_job_success': verify['conclusion'] == 'success',
        'verify_check_success': check['conclusion'] == 'success',
        'publisher_job_success': publish is not None and publish['conclusion'] == 'success',
        'one_compact_summary': len(compact) == 1,
        'compact_schema_and_pass': summary.get('schema') == 'ygo-ci-result-summary/v1' and summary.get('pass') is True,
        'summary_source_and_run': summary.get('sourceCommit') == expected['sourceCommit'] and str(summary.get('sourceRun')) == RUN,
        'summary_build_and_html': summary.get('buildId') == expected['buildId'] and summary.get('htmlSha256') == expected['htmlSha256'],
        'all_expected_groups_pass': summary.get('groups') == expected['expectedGroups'] and summary.get('expectedGroups') == expected['expectedGroups'] and summary.get('failed') == [] and summary.get('buildBindingMatches') is True,
        'raw_report_digest_announced': bool(re.fullmatch('[a-f0-9]{64}', str(summary.get('rawReportSha256', '')))),
        'three_real_browser_startups': len(engines) == 3 and sorted(x.get('engine') for x in engines) == ['chromium', 'firefox', 'webkit'] and all(x.get('pass') is True and bool(x.get('version')) for x in engines),
        'seven_native_offline_controls': native.get('schema') == 'ygo-browser-offline-control/v1' and native.get('pass') is True and len(native.get('checks', [])) == 7 and all(x.get('pass') is True for x in native['checks']) and native.get('navigatorBeforeOfflineRequest') is False and native.get('serverRequestCount') == 2,
        'native_git_control': workspace.get('gitMetadataPresent') is True and workspace.get('version', {}).get('returncode') == 0 and workspace.get('rootAfter', {}).get('returncode') == 0,
    }
    report = {'schema': 'ygo-r37-bound-remote-ci/v1', 'pass': all(checks.values()),
              'sourceCommit': expected['sourceCommit'], 'sourceBranch': expected['sourceBranch'],
              'run': RUN, 'runUrl': run['html_url'], 'buildId': expected['buildId'],
              'htmlSha256': expected['htmlSha256'], 'expectedGroups': expected['expectedGroups'],
              'observedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
              'checks': checks, 'compactCiResult': summary, 'engineStartups': engines,
              'fullRawRemoteReportDownloaded': False, 'rawReportDigestRecomputed': False,
              'physicalDevicesTested': False, 'assistiveTechnologyTested': False,
              'publishedFeedBytesVerified': False}
    save('acceptance.json', report)
    print(json.dumps({'pass': report['pass'], 'groups': summary.get('groups'), 'failedChecks': [k for k, v in checks.items() if not v]}), flush=True)
    raise SystemExit(0 if report['pass'] else 1)

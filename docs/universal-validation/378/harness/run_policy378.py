from pathlib import Path
import hashlib
import json
import subprocess

ROOT = Path('/workspace/MODERN-universal')
OUT = ROOT / '.cache/universal/378'
HTML = ROOT / 'dist/Analizador_YuGiOh_Desarrollo_378_candidate.html'
EXPECTED = 'f8dfa216032be47b42cc38423d74eebadf10fabf15816926d42929fd84cfec57'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def execute(command, log_path):
    with log_path.open('w') as log:
        process = subprocess.Popen(command, cwd=ROOT, stdout=subprocess.PIPE,
                                   stderr=subprocess.STDOUT, text=True)
        for line in process.stdout:
            log.write(line)
            log.flush()
            print(line, end='', flush=True)
        code = process.wait()
    if code:
        raise SystemExit(code)


OUT.mkdir(exist_ok=True)
for suite, report_name in [
    ('universal_observable_policy_browser.py', 'observable-policy-browser-report.json'),
    ('universal_adversarial_browser.py', 'adversarial-browser-report.json'),
    ('universal_catalogue_browser.py', 'catalogue-browser-report.json'),
]:
    assert sha(HTML) == EXPECTED, 'HTML changed before suite'
    print('START ' + suite, flush=True)
    report_path = OUT / report_name
    execute(['python', '-u', 'tests/' + suite, '--html', str(HTML),
             '--report', str(report_path)], OUT / (suite + '.log'))
    report = json.loads(report_path.read_text())
    assert sha(HTML) == EXPECTED == report['htmlSha256']
    assert report['pass'] and all(row['pass'] for row in report['checks'])
    assert report['nativeEngineMocked'] is False and not report['pageErrors']

print('START controlled UI source fixtures', flush=True)
paths = ['src/app/universal-workbench.js', 'src/app/reference-view.js',
         'tests/universal_ui.py']
source_hashes = {name: sha(ROOT / name) for name in paths}
result = subprocess.run(['python', 'tests/universal_ui.py'], cwd=ROOT,
                        capture_output=True, text=True)
(OUT / 'universal_ui.py.stderr.log').write_text(result.stderr)
(OUT / 'ui-fixtures378-report.json').write_text(result.stdout)
assert result.returncode == 0, result.stderr
report = json.loads(result.stdout)
assert report['pass'] and len(report['checks']) == 15
assert report['nativeRulesTested'] is False and report['packagedBuildTested'] is False
end_hashes = {name: sha(ROOT / name) for name in paths}
assert source_hashes == end_hashes
(OUT / 'controlled-ui-release-source-binding.json').write_text(json.dumps({
    'schema': 'ygo-controlled-ui-source-binding/v1',
    'pass': True,
    'checks': len(report['checks']),
    'sourceHashesAtStart': source_hashes,
    'sourceHashesAtEnd': end_hashes,
    'fixtureReportSha256': sha(OUT / 'ui-fixtures378-report.json'),
    'sourceInjection': True,
    'nativeRulesTested': False,
    'packagedBuildTested': False,
    'universalCertified': False,
}, indent=2) + '\n')
print('POLICY_RELEASE_THREE_HTML_SUITES_AND_CONTROLLED_UI_PASSED', flush=True)

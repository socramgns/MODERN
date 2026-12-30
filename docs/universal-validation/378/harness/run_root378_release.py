from pathlib import Path
import subprocess, hashlib, json

ROOT = Path('/workspace/MODERN-universal')
OUT = ROOT / '.cache/universal/378'
HTML = ROOT / 'dist/Analizador_YuGiOh_Desarrollo_378_candidate.html'
EXPECTED = 'f8dfa216032be47b42cc38423d74eebadf10fabf15816926d42929fd84cfec57'
feed = json.loads((OUT / 'live-feed-observed.json').read_text())
suites = [
    ('universal_html_browser.py', 'html-browser-report.json', []),
    ('universal_deck_entry_browser.py', 'main-entry-browser-report.json', []),
    ('universal_turn_browser.py', 'turn-browser-report.json', []),
    ('universal_rules_browser.py', 'rules-browser-report.json', []),
    ('universal_rules_live.py', 'rules-live-report.json', ['--commit', feed['commit'], '--sequence', str(feed['sequence'])]),
]
for suite, report, extra in suites:
    assert hashlib.sha256(HTML.read_bytes()).hexdigest() == EXPECTED
    command = ['python3', '-u', str(ROOT / 'tests' / suite), '--html', str(HTML), '--report', str(OUT / report)] + extra
    print('START ' + suite, flush=True)
    with (OUT / (suite + '.log')).open('w') as log:
        process = subprocess.Popen(command, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        for line in process.stdout:
            log.write(line)
            log.flush()
            print(line, end='', flush=True)
        code = process.wait()
    if code:
        raise SystemExit(code)
    data = json.loads((OUT / report).read_text())
    assert data['pass'] and data['htmlSha256'] == EXPECTED and all(row['pass'] for row in data['checks'])
    assert hashlib.sha256(HTML.read_bytes()).hexdigest() == EXPECTED
print('ROOT378_FIVE_HTML_SUITES_PASSED', flush=True)

"""Supplemental live technical-data check in a disposable native browser context."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import functools
import hashlib
import json
import os
import shutil
import sys
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = Path('/workspace/MODERN-r37')
BASE = Path('/workspace/r37-recovery-validation')
cfg = json.loads((BASE / 'source.json').read_text())
artifact = ROOT / 'Analizador_YuGiOh.html'
assert hashlib.sha256(artifact.read_bytes()).hexdigest() == cfg['htmlSha256']
sys.path.insert(0, str(ROOT / 'tests'))
from format_interface import fixtures


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


started = time.monotonic()
server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/Analizador_YuGiOh.html'
errors, requests, responses = [], [], []
report = {'schema': 'ygo-r37-live-technical-data/v1', 'pass': False,
          'sourceCommit': cfg['sourceCommit'], 'buildId': cfg['buildId'],
          'htmlSha256': cfg['htmlSha256'], 'sourceInjection': False,
          'remoteRequestsIntercepted': False, 'applicationApisReplaced': False,
          'tlsValidationDisabled': False, 'physicalDevicesTested': False,
          'assistiveTechnologyTested': False, 'officialAvailabilityCertified': False,
          'criteriaClosed': [], 'dataProviderResults': None}


def public(url):
    u = urlsplit(url)
    return u.scheme + '://' + u.netloc + u.path


try:
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(
            executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'),
            headless=True, args=['--no-sandbox'])
        try:
            context = browser.new_context(accept_downloads=True)
            page = context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('request', lambda r: requests.append(public(r.url)) if r.resource_type in ['fetch', 'xhr'] else None)
            page.on('response', lambda r: responses.append({'url': public(r.url), 'status': r.status}) if r.request.resource_type in ['fetch', 'xhr'] else None)
            response = page.goto(url, wait_until='domcontentloaded')
            assert response.status == 200 and hashlib.sha256(response.body()).hexdigest() == cfg['htmlSha256']
            page.wait_for_function('window.YGOUpdates?.status().ready&&window.YGOFormatEditor', timeout=90000)
            page.evaluate('async()=>{await YGOUpdates.ready;await YGOFormatEditor.ready;await YGOUIState.ready;const r=await YGOUpdates.configure({automatic:false});if(!r.pass)throw Error(r.status)}')
            previous, _dl, _skill = fixtures()
            deck = {'name': 'SYNTHETIC R37 live-provider preservation', 'fmt': 'TCG',
                    'formatContext': {'format': 'tcg'}, 'deckState': {
                        'main': previous['deckState']['main'], 'extra': [], 'side': [], 'skills': []}}
            page.evaluate('async deck=>await YGOFormatEditor.import(deck)', deck)
            before = page.evaluate('()=>JSON.stringify({deck:YGOFormatEditor.export().deckState,name:document.getElementById("name").value,fmt:YGOFormatEditor.export().fmt})')
            result = page.evaluate('async()=>await YGOUpdates.check({force:true,application:false})')
            after = page.evaluate('()=>JSON.stringify({deck:YGOFormatEditor.export().deckState,name:document.getElementById("name").value,fmt:YGOFormatEditor.export().fmt})')
            report['dataProviderResults'] = result
            report['statusAfter'] = page.evaluate('()=>YGOUpdates.status()')
            report['deckPreserved'] = before == after
            report['liveCheckSucceeded'] = result.get('pass') is True
            report['sameRunningHtml'] = page.evaluate('()=>YGO_BUILD_MANIFEST.buildId') == cfg['buildId']
            saved = page.evaluate('()=>YGOUIState.saveSession()')
            expected_catalogue = report['statusAfter']['catalogue']['cardsSha256']
            reload_response = page.reload(wait_until='domcontentloaded')
            page.wait_for_function('window.YGOUpdates?.status().ready&&window.YGOFormatEditor', timeout=90000)
            page.evaluate('async()=>{await YGOUpdates.ready;await YGOUIState.ready;await YGOFormatEditor.ready;}')
            restored = page.evaluate('()=>({catalogue:YGOUpdates.status().catalogue,automatic:YGOUpdates.status().automatic,deck:JSON.stringify({deck:YGOFormatEditor.export().deckState,name:document.getElementById("name").value,fmt:YGOFormatEditor.export().fmt})})')
            report['liveDataAndDeckRecoverAfterReload'] = (saved['saved'] and reload_response.status == 200
                and hashlib.sha256(reload_response.body()).hexdigest() == cfg['htmlSha256']
                and restored['catalogue']['cardsSha256'] == expected_catalogue and restored['deck'] == before
                and restored['automatic'] is False)
            report['restoredCatalogue'] = restored['catalogue']
            print(json.dumps({'liveDataAndDeckRecoverAfterReload': report['liveDataAndDeckRecoverAfterReload']}), flush=True)
            report['engineVersion'] = browser.version
            providers = result.get('results', [])
            format_component = next((x for x in providers if x.get('component') == 'formats'), {})
            format_rows = format_component.get('results', [])
            report['allRequestedDataProvidersPassed'] = (len(providers) == 2 and {x.get('component') for x in providers} == {'catalogue', 'formats'} and all(x.get('pass') is True for x in providers) and len(format_rows) == 3 and {x.get('format') for x in format_rows} == {'tcg', 'ocg', 'goat'} and all(x.get('pass') is True for x in format_rows))
            report['pass'] = all(report.get(k) is True for k in ['deckPreserved', 'sameRunningHtml', 'liveCheckSucceeded', 'liveDataAndDeckRecoverAfterReload', 'allRequestedDataProvidersPassed']) and not errors
            print(json.dumps({'liveCheckSucceeded': report['liveCheckSucceeded'],
                              'components': [(x.get('component'), x.get('status'), x.get('pass')) for x in result.get('results', [])],
                              'deckPreserved': report['deckPreserved'], 'pageErrors': errors}), flush=True)
            context.close()
        finally:
            browser.close()
except Exception as error:
    report['error'] = {'type': type(error).__name__, 'message': str(error)[:1500]}
    print(json.dumps(report['error']), flush=True)
finally:
    server.shutdown()
    server.server_close()
    report.update(seconds=round(time.monotonic()-started, 2), pageErrors=errors,
                  actualDataRequests=requests, actualDataResponses=responses)
    (BASE / 'live-technical-data.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
print(json.dumps({'pass': report['pass'], 'report': str(BASE / 'live-technical-data.json')}), flush=True)
raise SystemExit(0 if report['pass'] else 1)

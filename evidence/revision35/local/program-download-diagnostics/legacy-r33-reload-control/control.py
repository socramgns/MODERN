#!/usr/bin/env python3
"""Isolate accepted R33 embedded-snapshot reload without checking/downloading a program.

External diagnostic only. The exact R33 artifact runs unmodified. Initial main
document delivery is the same offline route as the program-download helper;
after that route is removed the reload is a real private HTTP server GET.
No update API, fetch implementation, remote route or TLS policy is replaced.
"""
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import hashlib
import json
import os
import re
import shutil
import sys
import threading
import time

BASE = Path('/workspace/r35-validation/release/legacy-r33-reload-control')
ROOT = Path('/workspace/MODERN-r35')
HTML = Path('/workspace/yugioh-respaldos/estable33/Analizador_YuGiOh.html')
SHA = 'e6424e57c80d5bbc707ccfd73d44ad444017b88451a39f4ea42a41bbbf52f553'
BUILD = 'ee9bba8b4fed1bf0eb788f2250d0683b7be018645a1ffba8e33922e32704a1b5'
SIZE = 9391285


def sha(data):
    return hashlib.sha256(data).hexdigest()


def public_url(value):
    p = urlsplit(str(value))
    host = p.hostname or ''
    port = ':' + str(p.port) if p.port else ''
    return p.scheme + '://' + host + port + p.path[:500]


def safe_text(value):
    return re.sub(r'https?://[^\s<>\"\']+', lambda m: public_url(m.group()), str(value))[:400]


def snapshot_difference(before, after):
    changes = {}
    for key in sorted(set(before) | set(after)):
        if before.get(key) == after.get(key):
            continue
        left = json.loads(before[key]) if before.get(key) else None
        right = json.loads(after[key]) if after.get(key) else None
        if not isinstance(left, dict) or not isinstance(right, dict):
            changes[key] = {'missingSnapshot': True}
            continue
        left_rows, right_rows = left.get('rows', []), right.get('rows', [])
        a, b = {row[1]: row for row in left_rows}, {row[1]: row for row in right_rows}
        duplicate_names = len(a) != len(left_rows) or len(b) != len(right_rows)
        names_equal = set(a) == set(b)
        restrictions_equal = names_equal and all(a[name][1:] == b[name][1:] for name in a)
        header_keys = (set(left) | set(right)) - {'rows', 'derivation'}
        header_equal = all(left.get(k) == right.get(k) for k in header_keys)
        ld, rd = left.get('derivation'), right.get('derivation')
        derivation_other_equal = ld == rd
        derivation_parent_only = False
        if isinstance(ld, dict) and isinstance(rd, dict):
            dkeys = (set(ld) | set(rd)) - {'identity'}
            derivation_other_equal = all(ld.get(k) == rd.get(k) for k in dkeys)
            derivation_parent_only = derivation_other_equal and ld.get('identity') != rd.get('identity')
        id_changes = [{'name': name, 'beforeId': a[name][0], 'afterId': b[name][0]}
                      for name in sorted(set(a) & set(b)) if a[name][0] != b[name][0]]
        changes[key] = {'beforeRows': len(left_rows), 'afterRows': len(right_rows),
                        'duplicateNames': duplicate_names, 'sameNames': names_equal,
                        'sameLimitsAndGroups': restrictions_equal,
                        'sameHeaders': header_equal,
                        'sameDerivationOtherThanParentIdentity': derivation_other_equal,
                        'derivationParentIdentityChangedOnly': derivation_parent_only,
                        'beforeNullIds': sum(row[0] is None for row in left_rows),
                        'afterNullIds': sum(row[0] is None for row in right_rows),
                        'idChanges': id_changes,
                        'idDirectionCounts': {
                            'numericToNull': sum(isinstance(row['beforeId'], int) and row['afterId'] is None for row in id_changes),
                            'nullToNumeric': sum(row['beforeId'] is None and isinstance(row['afterId'], int) for row in id_changes),
                            'numericToDifferentNumeric': sum(isinstance(row['beforeId'], int) and isinstance(row['afterId'], int) for row in id_changes),
                        },
                        'allChangedIdsNumericToNull': bool(id_changes) and all(
                            isinstance(row['beforeId'], int) and not isinstance(row['beforeId'], bool)
                            and row['afterId'] is None for row in id_changes)}
    return changes


def run():
    started = time.monotonic()
    report = {'schema': 'ygo-r33-legacy-reload-without-program-download-control/v1',
              'pass': False, 'executedAtUtc': datetime.now(timezone.utc).isoformat(),
              'baselinePath': str(HTML), 'baselineHtmlSha256': SHA,
              'baselineBuildId': BUILD, 'baselineBytes': SIZE,
              'scope': 'UNMODIFIED_ACCEPTED_R33_EMBEDDED_UNPERSISTED_SNAPSHOT_RELOAD_CONTROL',
              'programCheckCalled': False, 'programDownloadCalled': False,
              'programCheckExecuted': False, 'programDownloadExecuted': False,
              'reproductionConfirmed': False,
              'passMeaning': 'EXPECTED_LEGACY_DEFECT_REPRODUCED_WITHOUT_PROGRAM_OPERATIONS; NOT_ACCEPTANCE_OF_EMBEDDED_SNAPSHOT_SEEDING',
              'applicationApisReplaced': False, 'remoteSourceRequestsIntercepted': False,
              'tlsValidationDisabled': False, 'credentialsInspected': False,
              'snapshotInstallCalled': False,
              'initialDocumentDelivery': 'EXACT_R33_BYTES_FULFILLED_WHILE_NATIVELY_OFFLINE',
              'reloadDocumentDelivery': 'REAL_PRIVATE_HTTP_SERVER_GET', 'checks': []}
    main_requests, remote_requests, page_errors = [], [], []
    phase = {'value': 'STARTUP_NATIVE_OFFLINE'}
    server = None

    def check(name, condition):
        report['checks'].append({'name': name, 'pass': bool(condition)})
        print(name, 'PASS' if condition else 'FAIL', flush=True)
        if not condition:
            raise RuntimeError(name.upper())

    try:
        original = HTML.read_bytes()
        check('exact_accepted_r33_artifact_before_execution', len(original) == SIZE and sha(original) == SHA)

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                main_requests.append(self.path)
                if self.path != '/Analizador_YuGiOh_BASELINE.html':
                    self.send_response(404)
                    self.end_headers()
                    return
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(original)))
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                self.wfile.write(original)

            def log_message(self, *_args):
                pass

        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/Analizador_YuGiOh_BASELINE.html'
        sys.path.insert(0, str(ROOT / 'tests'))
        from browser_offline import new_offline_page, _override_chromium_network_state
        from playwright.sync_api import sync_playwright
        with sync_playwright() as runtime:
            executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
            browser = runtime.chromium.launch(headless=True, executable_path=executable, args=['--no-sandbox'])
            report['engineVersion'] = browser.version
            context = browser.new_context(accept_downloads=True)
            try:
                def deliver_initial(route):
                    route.fulfill(status=200, content_type='text/html; charset=utf-8', body=original)

                context.route(url, deliver_initial)
                page = new_offline_page(context)
                page.set_default_timeout(90000)
                page.on('pageerror', lambda error: page_errors.append(safe_text(error)))

                def requested(request):
                    host = urlsplit(request.url).hostname
                    if host not in (None, '127.0.0.1', 'localhost') and request.url.startswith(('http://', 'https://')):
                        remote_requests.append({'phase': phase['value'], 'method': request.method,
                                                'resourceType': request.resource_type,
                                                'url': public_url(request.url)})

                page.on('request', requested)
                page.goto(url, wait_until='domcontentloaded')
                page.wait_for_function('window.YGOUpdates && window.YGOUIState && window.YGOFormatEditor')
                configured = page.evaluate('''async()=>{
                    await YGOUpdates.ready;
                    const configured=await YGOUpdates.configure({automatic:false});
                    await YGOUIState.ready;await YGOFormatEditor.ready;await YGODataCatalog.ready;
                    return{configured,automatic:YGOUpdates.status().automatic,online:navigator.onLine,
                           buildId:YGO_BUILD_MANIFEST.buildId,revision:YGO_BUILD_MANIFEST.revision};
                }''')
                fixture = json.loads((ROOT / 'examples/Arquetipo_BlueEyes.json').read_text())
                candidate = {'schema': 'ygo-format-deck/v1', 'fmt': 'TCG',
                             'name': 'BASELINE retained deck during real TARGET program download',
                             'formatContext': {'format': 'tcg', 'asOfDate': '2026-12-03'},
                             'deckState': {**fixture['deck'], 'skills': []}}
                loaded = page.evaluate('async value=>await YGOFormatEditor.import(value)', candidate)

                def working_state():
                    return page.evaluate('''()=>({buildId:YGO_BUILD_MANIFEST.buildId,revision:YGO_BUILD_MANIFEST.revision,
                        deck:YGOFormatEditor.export(),catalogue:YGOUpdates.status().catalogue,
                        snapshots:Object.fromEntries(Object.keys(YGOFormats.policies).map(key=>[key,YGOFormats.getSnapshot(key)?.identity||null])),
                        automatic:YGOUpdates.status().automatic})''')

                before = working_state()
                saved = page.evaluate('()=>YGOUIState.saveSession()')
                report['before'] = before
                report['configured'] = configured
                check('same_native_offline_baseline_fixture_and_saved_40_card_deck',
                      configured['configured']['pass'] and configured['automatic'] is False
                      and configured['online'] is False and configured['buildId'] == BUILD
                      and configured['revision'] == '2026.12-stable.33'
                      and loaded['pass'] and loaded['counts']['main'] == 40 and saved['saved'])
                context.unroute(url, deliver_initial)
                report['activeRoutesAfterStartup'] = 0
                phase['value'] = 'ONLINE_RELOAD_WITHOUT_PROGRAM_OPERATIONS'
                context.set_offline(False)
                page._ygo_offline_requested_state = False
                _override_chromium_network_state(page, False)
                response = page.reload(wait_until='domcontentloaded')
                page.wait_for_function('window.YGOUpdates && window.YGOFormatEditor')
                page.evaluate('''async()=>{await YGOUpdates.ready;await YGOUIState.ready;await YGOFormatEditor.ready;}''')
                after = working_state()
                report['after'] = after
                report['httpReload'] = {'status': response.status if response else None,
                                        'htmlSha256': sha(response.body()) if response else None,
                                        'realMainServerGetObserved': '/Analizador_YuGiOh_BASELINE.html' in main_requests}
                report['sameFullState'] = before == after
                report['changedTopLevelKeys'] = [key for key in before if before[key] != after.get(key)]
                differences = snapshot_difference(before['snapshots'], after['snapshots'])
                report['snapshotDifferences'] = differences
                check('reload_is_real_http_of_exact_r33_bytes',
                      response is not None and response.status == 200 and sha(response.body()) == SHA
                      and '/Analizador_YuGiOh_BASELINE.html' in main_requests)
                check('deck_catalogue_build_revision_automatic_unchanged_without_program_operations',
                      all(before[key] == after[key] for key in before if key != 'snapshots'))
                reproduction_confirmed = (set(differences) == {'tcg', 'tcgTraditional', 'ocg'}
                      and all(value['sameNames'] and value['sameLimitsAndGroups'] and value['sameHeaders']
                              and not value['duplicateNames'] and value['sameDerivationOtherThanParentIdentity']
                              and value['beforeRows'] == value['afterRows']
                              and bool(value['idChanges']) for value in differences.values()))
                report['reproductionConfirmed'] = reproduction_confirmed
                check('same_three_unpersisted_snapshot_id_variations_reproduced_without_download', reproduction_confirmed)
                online_fetches = [row for row in remote_requests if row['phase'] != 'STARTUP_NATIVE_OFFLINE'
                                  and row['resourceType'] in ('fetch', 'xhr')]
                check('no_program_or_data_fetch_xhr_and_no_page_errors', not online_fetches and not page_errors)
                report['conclusion'] = 'Unpersisted embedded snapshot ID binding changes also occur in accepted R33 without checking or downloading any update; this control does not fix or certify that legacy startup behavior.'
                report['pass'] = all(row['pass'] for row in report['checks'])
            finally:
                context.close()
                browser.close()
    except Exception as error:
        report['error'] = {'type': type(error).__name__, 'message': safe_text(error)}
        print(json.dumps(report['error'], ensure_ascii=False), flush=True)
    finally:
        if server:
            server.shutdown()
            server.server_close()
        report['elapsedSeconds'] = round(time.monotonic() - started, 2)
        report['network'] = {'realMainServerRequests': main_requests, 'remoteRequests': remote_requests,
                             'pageErrors': page_errors, 'noRemoteRequestMocking': True}
        report['controlScriptSha256'] = sha(Path(__file__).read_bytes())
        (BASE / 'receipt.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    return report


if __name__ == '__main__':
    result = run()
    print(json.dumps({'pass': result['pass'], 'checks': len(result['checks']),
                      'elapsedSeconds': result['elapsedSeconds'], 'receipt': str(BASE / 'receipt.json')}, ensure_ascii=False), flush=True)
    raise SystemExit(0 if result['pass'] else 1)

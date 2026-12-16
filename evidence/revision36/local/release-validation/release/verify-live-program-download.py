#!/usr/bin/env python3
"""Verify the real BASELINE -> published TARGET program-download flow after acceptance.

This external release receipt is deliberately not part of the app or CI runner.
It requires bound successful CI and a byte-verified publication receipt before
starting a disposable browser. Only the initial, unmodified BASELINE document is
fulfilled locally during native offline startup; all GitHub application-source
requests use the real browser transport, with no routes, API replacements,
credential inspection or TLS exceptions.
"""
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import threading
import time

ROOT = Path('/workspace/MODERN-r36')
BASE = Path('/workspace/r36-release-validation')
BASELINE_SHA = '284dbe376e6997a5bd780b73af5e08775a19db78b0ad626bd6586c4852d1ab5b'
BASELINE_BUILD = '90c69597d320c28436434d8d8d58385c2eb28fd05cecc13b87dd80a95ef49961'
BASELINE_BYTES = 9455797
EXPECTED_BINDING = json.loads((BASE / 'source.json').read_text())
TARGET_SOURCE = EXPECTED_BINDING['sourceCommit']
TARGET_BUILD = EXPECTED_BINDING['buildId']
TARGET_SHA = EXPECTED_BINDING['htmlSha256']
TARGET_BYTES = EXPECTED_BINDING['bytes']


def sha(data):
    return hashlib.sha256(data).hexdigest()


def public_url(value):
    """Retain only public origin/path, never query strings or fragments."""
    parsed = urlsplit(str(value))
    if parsed.scheme not in ('http', 'https'):
        return {'scheme': parsed.scheme or 'unknown'}
    host = parsed.hostname or ''
    port = ':' + str(parsed.port) if parsed.port else ''
    return {'url': parsed.scheme + '://' + host + port + parsed.path[:500],
            'queryRedacted': bool(parsed.query), 'fragmentRedacted': bool(parsed.fragment)}


def safe_text(value):
    return re.sub(r'https?://[^\s<>\"\']+', lambda match: public_url(match.group())['url'], str(value))[:400]


def inline_build(data):
    text = data.decode('utf-8')
    matches = list(re.finditer(r'<script\b[^>]*>\s*window\.YGO_BUILD_MANIFEST\s*=\s*', text, re.I))
    if len(matches) != 1:
        raise RuntimeError('AMBIGUOUS_LOCAL_HTML_BUILD')
    value, _end = json.JSONDecoder().raw_decode(text[matches[0].end():])
    return value


def preflight(args):
    expected = json.loads(args.expected_source.read_text())
    if expected != EXPECTED_BINDING:
        raise RuntimeError('ALTERNATE_EXPECTED_BINDING_REJECTED')
    if (expected.get('bindingState') != 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN' or expected.get('requiredGroups') != EXPECTED_BINDING['requiredGroups'] or not re.fullmatch('[a-f0-9]{40}', str(TARGET_SOURCE))):
        raise RuntimeError('CANDIDATE_COMMIT_AND_RUN_BINDING_PENDING')
    feed = json.loads(args.feed_receipt.read_text())
    ci = json.loads(args.ci_acceptance.read_text())
    bindings = {'sourceCommit': TARGET_SOURCE, 'buildId': TARGET_BUILD, 'htmlSha256': TARGET_SHA, 'bytes': TARGET_BYTES}
    if any(expected.get(key) != value for key, value in bindings.items()):
        raise RuntimeError('EXPECTED_TARGET_BINDING_MISMATCH')
    if (ci.get('pass') is not True or ci.get('sourceCommit') != TARGET_SOURCE or str(ci.get('run')) != str(expected['runId'])
            or ci.get('buildId') != TARGET_BUILD or ci.get('htmlSha256') != TARGET_SHA
            or not ci.get('checks') or not all(ci['checks'].values())
            or not all(ci['checks'].get(key) is True for key in ['three_real_browser_startups','seven_native_offline_controls','native_git_control'])
            or ci.get('compactCiResult', {}).get('groups') != expected['requiredGroups']):
        raise RuntimeError('BOUND_TARGET_CI_ACCEPTANCE_REQUIRED')
    if (feed.get('pass') is not True or feed.get('exactCommittedBytes') is not True
            or any(feed.get(key) != value for key, value in bindings.items())
            or feed.get('revision') != '2026.12-stable.36'
            or not re.fullmatch('[a-f0-9]{40}', str(feed.get('feedCommit', '')))):
        raise RuntimeError('EXACT_PUBLISHED_TARGET_FEED_RECEIPT_REQUIRED')
    saved_manifest = json.loads(Path(feed['manifest']['path']).read_text())
    manifest_bytes = Path(feed['manifest']['path']).read_bytes()
    if (sha(manifest_bytes) != feed['manifest']['sha256']
            or any(saved_manifest.get(key) != value for key, value in bindings.items())
            or saved_manifest['revision'] != feed['revision']):
        raise RuntimeError('SAVED_PUBLISHED_MANIFEST_BINDING_MISMATCH')
    retained = Path(feed['html']['path']).read_bytes()
    if len(retained) != TARGET_BYTES or sha(retained) != TARGET_SHA:
        raise RuntimeError('SAVED_PUBLISHED_HTML_BINDING_MISMATCH')
    original = args.baseline_html.read_bytes()
    original_build = inline_build(original)
    if (len(original) != BASELINE_BYTES or sha(original) != BASELINE_SHA
            or original_build.get('buildId') != BASELINE_BUILD
            or original_build.get('revision') != '2026.12-stable.35'):
        raise RuntimeError('ACCEPTED_BASELINE_HTML_BYTES_REQUIRED')
    return expected, feed, original, original_build


def run(args):
    started = time.monotonic()
    report = {'schema': 'ygo-target-live-program-download/v1', 'pass': False,
              'executedAtUtc': datetime.now(timezone.utc).isoformat(), 'checks': [],
              'sourceApplicationRevision': '2026.12-stable.35',
              'sourceApplicationBuildId': BASELINE_BUILD, 'sourceApplicationHtmlSha256': BASELINE_SHA,
              'sourceCommit': TARGET_SOURCE, 'buildId': TARGET_BUILD, 'htmlSha256': TARGET_SHA,
              'bytes': TARGET_BYTES, 'previousBuildId': BASELINE_BUILD,
              'targetSourceCommit': TARGET_SOURCE, 'targetBuildId': TARGET_BUILD,
              'targetHtmlSha256': TARGET_SHA, 'targetBytes': TARGET_BYTES,
              'tlsValidationDisabled': False, 'credentialsInspected': False,
              'applicationApisReplaced': False, 'remoteSourceRequestsIntercepted': False,
              'initialDocumentDelivery': 'EXACT_APPROVED_BASELINE_BYTES_FULFILLED_ON_PRIVATE_HTTP_ORIGIN_WHILE_NATIVE_OFFLINE',
              'workingCopyAutomaticallyInstalled': False,
              'scope': 'LIVE_APPLICATION_FEED_AND_VERIFIED_HTML_DOWNLOAD_FROM_HTTP_ORIGIN',
              'limitations': [
                  'Initial main document is fulfilled locally while natively offline; it is not claimed as a real server GET.',
                  'After initial startup there are no routes; application manifest and HTML requests use actual HTTPS transport.',
                  'This does not establish file-origin CORS, physical-device or assistive-technology acceptance.',
                  'Catalogue and restriction providers are deliberately excluded; this is not an all-updates success claim.',
                  'Downloaded TARGET is saved and checked, not executed or installed in the running BASELINE document.',
                  'R36 unpersisted startup is tested separately in the exact target HTML regression; the downloaded target is not executed by this accepted R35 baseline.',
                  'The accepted R35 baseline uses existing snapshots persisted through its public API for this reload check; this does not validate its unmanaged embedded startup.',
              ]}
    phase = {'value': 'PREFLIGHT'}
    remote_requests, remote_responses, remote_failures, page_errors, main_requests = [], [], [], [], []
    server = None

    def check(name, passed, detail=None):
        item = {'name': name, 'pass': bool(passed)}
        if detail is not None:
            item['detail'] = detail
        report['checks'].append(item)
        print(name, 'PASS' if passed else 'FAIL', flush=True)
        if not passed:
            raise RuntimeError(name.upper())

    try:
        expected, feed, original, original_build = preflight(args)
        report['feedReceipt'] = {'path': str(args.feed_receipt), 'sha256': sha(args.feed_receipt.read_bytes()),
                                 'feedCommit': feed['feedCommit'], 'manifestSha256': feed['manifest']['sha256']}
        report['ciAcceptance'] = {'path': str(args.ci_acceptance), 'runUrl': expected['runUrl'],
                                  'groups': expected['requiredGroups'], 'boundPass': True}
        check('bound_ci_and_exact_published_target_receipt_required_before_browser', True)

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                main_requests.append(self.path)
                if self.path != '/Analizador_YuGiOh_BASELINE.html':
                    self.send_response(404); self.end_headers(); return
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(original)))
                self.send_header('Cache-Control', 'no-store')
                self.end_headers(); self.wfile.write(original)

            def log_message(self, *_args):
                pass

        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/Analizador_YuGiOh_BASELINE.html'
        sys.path.insert(0, str(ROOT / 'tests'))
        from browser_offline import new_offline_page, _override_chromium_network_state
        from playwright.sync_api import sync_playwright

        allowed_api = 'https://api.github.com/repos/socramgns/MODERN/git/ref/heads/actualizaciones/analizador-yugioh'
        allowed_raw = re.compile(r'^https://raw\.githubusercontent\.com/socramgns/MODERN/(?:[a-f0-9]{40}|actualizaciones/analizador-yugioh)/(?:app-version\.json|Analizador_YuGiOh\.html)$')

        def remote(value):
            host = urlsplit(value).hostname
            return host not in (None, '127.0.0.1', 'localhost') and value.startswith(('http://', 'https://'))

        with sync_playwright() as runtime:
            executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
            browser = runtime.chromium.launch(headless=True, executable_path=executable, args=['--no-sandbox'])
            report['engineVersion'] = browser.version
            context = browser.new_context(accept_downloads=True)
            try:
                phase['value'] = 'STARTUP_NATIVE_OFFLINE'

                def deliver_initial(route):
                    route.fulfill(status=200, content_type='text/html; charset=utf-8', body=original)

                context.route(url, deliver_initial)
                page = new_offline_page(context)
                page.set_default_timeout(90000)
                page.on('pageerror', lambda error: page_errors.append(safe_text(error)))

                def requested(request):
                    if remote(request.url):
                        remote_requests.append({'phase': phase['value'], 'method': request.method,
                                                'resourceType': request.resource_type, **public_url(request.url)})

                def responded(response):
                    if remote(response.url):
                        remote_responses.append({'phase': phase['value'], 'status': response.status,
                                                 'resourceType': response.request.resource_type,
                                                 **public_url(response.url)})

                def failed(request):
                    if remote(request.url):
                        remote_failures.append({'phase': phase['value'], 'error': safe_text(request.failure or 'REQUEST_FAILED'),
                                                'resourceType': request.resource_type, **public_url(request.url)})

                page.on('request', requested); page.on('response', responded); page.on('requestfailed', failed)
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

                # Keep the actual complete restrictions that this BASELINE is
                # already using. Unmanaged embedded snapshots are seeded anew
                # on each document and can race legacy catalogue-ID hydration.
                # Persist them via the unchanged public application API, then
                # retain exact equality of ALL ten policy states below, including absent snapshots.
                # No fixture card, limit, name, identity or provider is replaced.
                before_persistence = working_state()
                persistence = page.evaluate('''async()=>{
                    const results=[];
                    for(const key of ['tcg','ocg']){
                        const input=YGOFormats.getSnapshot(key);
                        const result=await YGOFormats.installSnapshot(key,input);
                        results.push({format:key,pass:result.pass,status:result.status,
                            durable:result.durable,relatedFormats:result.relatedFormats,
                            sameIdentity:result.snapshot?.identity===input?.identity});
                    }
                    const channels=[];
                    for(const key of ['tcg','tcgTraditional','ocg']){
                        const saved=await YGOUpdateStore.load('formats:'+key);
                        const live=YGOFormats.getSnapshot(key);
                        channels.push({format:key,revision:saved.revision,
                            issues:saved.issues,currentIdentity:saved.current?.identity,
                            liveIdentity:live?.identity,
                            exactCurrentIdentity:saved.current?.identity===live?.identity});
                    }
                    return{results,channels};
                }''')
                baseline = working_state()
                persistence['workingStateUnchangedByPreparation'] = before_persistence == baseline
                persistence['scope'] = 'EXISTING_COMPLETE_BASELINE_SNAPSHOTS_PERSISTED_AS_USER_DECLARATIONS'
                persistence['officiallyCertified'] = False
                report['restrictionPersistenceFixture'] = persistence
                fixture_persisted = (before_persistence == baseline
                    and set(baseline['snapshots']) == {'tcg','tcgTraditional','ocg','master',
                        'duelLinksSpeed','duelLinksRush','rush','speedDuel','goat','timeWizard'}
                    and all(isinstance(baseline['snapshots'][key], str)
                            and bool(baseline['snapshots'][key]) for key in ['tcg','tcgTraditional','ocg'])
                    and all(identity is None or isinstance(identity, str) and bool(identity)
                            for identity in baseline['snapshots'].values())
                    and len(persistence['results']) == 2
                    and all(row.get('pass') is True and row.get('durable') is True
                            and row.get('sameIdentity') is True for row in persistence['results'])
                    and len(persistence['channels']) == 3
                    and all(row.get('exactCurrentIdentity') is True and not row.get('issues')
                            and row.get('revision', 0) > 0 for row in persistence['channels']))
                saved = page.evaluate('()=>YGOUIState.saveSession()')
                check('accepted_baseline_starts_offline_with_automatic_checks_disabled_and_retained_deck',
                      configured['configured']['pass'] and configured['automatic'] is False
                      and configured['online'] is False and configured['buildId'] == BASELINE_BUILD
                      and loaded['pass'] and loaded['counts']['main'] == 40 and saved['saved']
                      and fixture_persisted)

                context.unroute(url, deliver_initial)
                report['activeRoutesDuringRemoteChecks'] = 0
                phase['value'] = 'LIVE_PROGRAM_CHECK'
                context.set_offline(False)
                page._ygo_offline_requested_state = False
                _override_chromium_network_state(page, False)
                check_result = page.evaluate('''async()=>{
                    const result=await YGOUpdates.check({force:true,catalogue:false,formats:false});
                    return{result,application:YGOUpdates.status().application,online:navigator.onLine,
                           automatic:YGOUpdates.status().automatic};
                }''')
                application = check_result.get('application') or {}
                report['applicationCheck'] = application
                report['coordinatorCheck'] = check_result['result']
                manifest, source = application.get('manifest') or {}, application.get('source') or {}
                manifest_matches = all(manifest.get(key) == value for key, value in {
                    'sourceCommit': TARGET_SOURCE, 'buildId': TARGET_BUILD, 'htmlSha256': TARGET_SHA,
                    'bytes': TARGET_BYTES, 'revision': '2026.12-stable.36'}.items())
                source_matches = (source.get('manifestSha256') == feed['manifest']['sha256']
                                  and (source.get('commit') == feed['feedCommit'] if source.get('immutable') is True
                                       else source.get('immutable') is False and source.get('commit') is None))
                check('real_program_only_check_discovers_exact_accepted_target_from_baseline',
                      check_result['result']['pass'] is True and application.get('status') == 'UPDATE_AVAILABLE'
                      and application.get('available') is True and manifest_matches and source_matches
                      and check_result['online'] is True and check_result['automatic'] is False
                      and [row['component'] for row in check_result['result']['results']] == ['application'])

                phase['value'] = 'LIVE_PROGRAM_DOWNLOAD'
                with page.expect_download(timeout=90000) as pending:
                    page.locator('#ygoUpdatesDownloadApplication').click()
                downloaded = pending.value
                args.output.parent.mkdir(parents=True, exist_ok=True)
                destination = args.output.parent / 'Analizador_YuGiOh_TARGET_descargado_desde_BASELINE.html'
                downloaded.save_as(str(destination))
                downloaded_bytes = destination.read_bytes()
                check('native_user_click_downloads_exact_target_html_bytes',
                      downloaded.failure() is None and downloaded.suggested_filename == 'Analizador_YuGiOh.html'
                      and len(downloaded_bytes) == TARGET_BYTES and sha(downloaded_bytes) == TARGET_SHA
                      and inline_build(downloaded_bytes)['buildId'] == TARGET_BUILD)
                report['download'] = {'path': str(destination), 'suggestedFilename': downloaded.suggested_filename,
                                      'bytes': len(downloaded_bytes), 'sha256': sha(downloaded_bytes),
                                      'openedOrExecuted': False}
                page.wait_for_function('!YGOUpdates.isBusy')
                stored = page.evaluate('''async()=>{
                    const saved=await YGOUpdateStore.load('application');
                    return{manifest:saved.current?.manifest,lastDownload:saved.meta?.lastDownload,
                           issues:saved.issues,automatic:YGOUpdates.status().automatic};
                }''')
                report['durableApplicationRecord'] = stored
                last_download = stored.get('lastDownload') or {}
                check('application_itself_verifies_and_persists_download_binding',
                      not stored.get('issues') and last_download.get('buildId') == TARGET_BUILD
                      and last_download.get('htmlSha256') == TARGET_SHA and last_download.get('bytes') == TARGET_BYTES
                      and last_download.get('revision') == '2026.12-stable.36'
                      and stored['manifest']['sourceCommit'] == TARGET_SOURCE and stored['automatic'] is False)
                after = working_state()
                check('download_does_not_install_target_or_change_deck_catalogue_or_restrictions',
                      after == baseline and after['buildId'] == BASELINE_BUILD)

                phase['value'] = 'BASELINE_SESSION_RELOAD'
                page.evaluate('()=>YGOUIState.saveSession()')
                response = page.reload(wait_until='domcontentloaded')
                page.wait_for_function('window.YGOUpdates && window.YGOFormatEditor')
                page.evaluate('''async()=>{await YGOUpdates.ready;await YGOUIState.ready;await YGOFormatEditor.ready;}''')
                restored = working_state()
                report['reloadComparison'] = {
                    'httpResponsePresent': response is not None,
                    'httpStatus': response.status if response is not None else None,
                    'htmlSha256': sha(response.body()) if response is not None else None,
                    'sameBaselineState': restored == baseline,
                    'baselineGetObserved': '/Analizador_YuGiOh_BASELINE.html' in main_requests,
                    'before': baseline, 'after': restored,
                }
                check('real_http_reload_keeps_baseline_and_recovers_the_saved_deck',
                      response is not None and response.status == 200 and sha(response.body()) == BASELINE_SHA
                      and restored == baseline and '/Analizador_YuGiOh_BASELINE.html' in main_requests)

                forbidden_source_requests = [row for row in remote_requests
                    if row.get('resourceType') in ('fetch', 'xhr')
                    and row['phase'] != 'STARTUP_NATIVE_OFFLINE'
                    and row.get('url') != allowed_api and not allowed_raw.fullmatch(row.get('url', ''))]
                program_html_responses = [row for row in remote_responses
                    if allowed_raw.fullmatch(row.get('url', ''))
                    and row['url'].endswith('/Analizador_YuGiOh.html') and row['status'] == 200]
                check('manual_program_requests_are_real_and_isolated_without_javascript_errors',
                      not forbidden_source_requests and bool(program_html_responses) and not page_errors,
                      {'unexpectedDataSourceRequests': forbidden_source_requests, 'pageErrors': page_errors,
                       'successfulRemoteHtmlResponses': len(program_html_responses)})
                report['workingCopyPreserved'] = True
                report['nativeSessionPreserved'] = True
            finally:
                context.close(); browser.close()
        report['pass'] = len(report['checks']) == 8 and all(row['pass'] for row in report['checks'])
    except Exception as error:
        report['pass'] = False
        report['error'] = {'type': type(error).__name__, 'message': safe_text(error)}
        print(json.dumps(report['error'], ensure_ascii=False), flush=True)
    finally:
        if server:
            server.shutdown(); server.server_close()
        report['elapsedSeconds'] = round(time.monotonic() - started, 2)
        report['network'] = {'requests': remote_requests, 'responses': remote_responses,
                             'failures': remote_failures, 'realMainServerRequests': main_requests,
                             'noRemoteRequestMocking': True, 'allHttpResponsesWere200': bool(remote_responses)
                             and all(row['status'] == 200 for row in remote_responses),
                             'pageErrors': page_errors}
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--expected-source', type=Path, default=BASE / 'source.json')
    parser.add_argument('--ci-acceptance', type=Path, default=BASE / 'ci/acceptance.json')
    parser.add_argument('--feed-receipt', type=Path, default=BASE / 'release/published-feed/receipt.json')
    parser.add_argument('--baseline-html', type=Path, default=Path('/workspace/yugioh-respaldos/estable35/Analizador_YuGiOh.html'))
    parser.add_argument('--output', type=Path, default=BASE / 'release/live-program-download/receipt.json')
    args = parser.parse_args()
    report = run(args)
    print(json.dumps({'pass': report['pass'], 'checks': len(report['checks']),
                      'failed': [row['name'] for row in report['checks'] if not row['pass']],
                      'seconds': report['elapsedSeconds'], 'receipt': str(args.output)}, ensure_ascii=False))
    return 0 if report['pass'] else 1


if __name__ == '__main__':
    raise SystemExit(main())

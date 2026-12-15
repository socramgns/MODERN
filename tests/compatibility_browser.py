#!/usr/bin/env python3
"""Smoke-test delivered bytes in installed browser engines without policy changes.

Unavailable engines remain explicit pending coverage. Use --require-cross-browser
in an environment that is expected to provide a second engine. The HTTP flow
uses real local HTTP navigation and incorporated-data decoding, then native
disconnection while exercising the snapshot. Update transports and installation
have their own suites.
Direct file navigation remains normal.
"""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import argparse
import datetime as dt
import functools
import hashlib
import json
import os
import shutil
import threading
import time

from playwright.sync_api import sync_playwright
from browser_offline import _override_chromium_network_state
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]
FILENAME = 'Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
PREPARATION_BLOCK = {
    'recordedDate': '2026-10-22',
    'command': 'PLAYWRIGHT_BROWSERS_PATH=/tmp/ygo-browsers python -m playwright install firefox',
    'result': 'DOWNLOAD_BLOCKED',
    'httpStatus': 403,
    'message': "Domain forbidden",
    'hosts': ['cdn.playwright.dev', 'playwright.download.prss.microsoft.com'],
    'scope': 'Observed workspace preparation attempt; this runner does not retry or bypass it.',
}


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def wait_ready(page, require_boot=False):
    condition = 'window.YGODataCatalog?.status().loaded && window.YGOUIState?.last && window.YGOComboWorkbench'
    if require_boot:
        condition += ' && window.__YGO_BOOT_HEALTH_1263?.().ready === true'
    page.wait_for_function(
        condition,
        timeout=60000,
    )
    page.evaluate('async()=>{await YGODataCatalog.ready;await YGOUIState.ready;await YGOComboWorkbench.ready;}')



def failure_record(engine, error, trace):
    """Read bounded boot state while the failing page is still available."""
    state = {'probe': 'UNAVAILABLE'}
    page = trace.get('page')
    if page is not None and not page.is_closed():
        try:
            handle = page.wait_for_function("""()=>{
                const W=window,safe=fn=>{try{return fn()}catch(e){return {error:String(e).slice(0,180)}}};
                const c=safe(()=>W.YGODataCatalog?.status?.()),b=safe(()=>W.__YGO_BOOT_HEALTH_1263?.());
                return {documentState:document.readyState,online:navigator.onLine,
                    catalogue:{present:!!W.YGODataCatalog,loaded:c?.loaded??null,count:c?.cardCount??c?.count??null,error:String(c?.error||c?.lastError||'').slice(0,180)},
                    ui:{present:!!W.YGOUIState,last:!!W.YGOUIState?.last,main:W.YGOUIState?.last?.counts?.main??null},
                    workbench:{present:!!W.YGOComboWorkbench,readyPromisePresent:!!W.YGOComboWorkbench?.ready,busy:W.YGOComboWorkbench?.isBusy??null,opening:safe(()=>W.YGOComboWorkbench?.report?.().openingIds?.slice(0,5))},
                    importMessages:{causal:document.getElementById('ygoCausalStatus')?.textContent?.slice(0,500)||'',format:document.getElementById('ygoFormatEditorStatus')?.textContent?.slice(0,200)||'',session:document.getElementById('ygoSessionStatus')?.textContent?.slice(0,200)||''},
                    fileInput:safe(()=>{const i=document.getElementById('ygoCausalFile'),f=i?.files?.[0];return{present:!!i,disabled:!!i?.disabled,handler:typeof i?.onchange,files:i?.files?.length??null,name:f?.name||null,size:f?.size??null,type:f?.type||null,textMethod:typeof f?.text}}),
                    boot:{present:typeof W.__YGO_BOOT_HEALTH_1263==='function',ready:b?.ready??null,done:b?.done??null,total:b?.total??null,error:String(b?.error||b?.lastError||'').slice(0,180),errors:(Array.isArray(b?.errors)?b.errors:[]).slice(0,3).map(e=>String(e).slice(0,180))},
                    visibleText:(document.body?.innerText||'').slice(0,300)};
            }""", timeout=2000)
            try:
                state = handle.json_value()
            finally:
                handle.dispose()
        except Exception as probe_error:
            state = {'probe': 'FAILED', 'error': str(probe_error)[:180]}
    if trace.get('phase') == 'FIXTURE_WAIT' and page is not None and not page.is_closed():
        try:
            state['fileReadProbe'] = page.evaluate('''async()=>{const f=document.getElementById('ygoCausalFile')?.files?.[0];if(!f||typeof f.text!=='function')return{status:'UNAVAILABLE'};return await Promise.race([f.text().then(t=>({status:'READ',characters:t.length,jsonObject:t.trim().startsWith('{')}),e=>({status:'ERROR',error:String(e).slice(0,160)})),new Promise(resolve=>setTimeout(()=>resolve({status:'PENDING_AFTER_250_MS'}),250))]);}''')
        except Exception as probe_error:
            state['fileReadProbe'] = {'status': 'PROBE_FAILED', 'error': str(probe_error)[:160]}
    schemes = {}
    for value in trace.get('blocked', []):
        scheme = str(value).partition(':')[0][:20]
        schemes[scheme] = schemes.get(scheme, 0) + 1
    diagnostic = {'phase': trace.get('phase', 'UNKNOWN'), 'state': state,
                  'partialChecks': len(trace.get('tests', [])),
                  'pageErrors': [str(value)[:200] for value in trace.get('errors', [])[:3]],
                  'blockedRequestSchemes': schemes, 'requestFailures': trace.get('requestFailures', [])[-4:]}
    message = 'COMPATIBILITY_DIAGNOSTIC ' + json.dumps(diagnostic, ensure_ascii=True, separators=(',', ':'))
    message += ' ORIGINAL_ERROR ' + str(error)[:700]
    return {'engine': engine, 'status': 'FAILED', 'pass': False,
            'tests': list(trace.get('tests', [])), 'details': dict(trace.get('details', {})),
            'error': message[:3000], 'failurePhase': diagnostic['phase'],
            'pageErrors': list(trace.get('errors', []))}


def browser_run(browser, engine, url, build, fixture, trace=None):
    tests = []
    details = {}
    errors = []
    blocked_requests = []
    trace = {} if trace is None else trace
    trace.update(phase='HTTP_SETUP', tests=tests, details=details, errors=errors, blocked=blocked_requests, requestFailures=[])

    def check(name, passed, detail=None):
        tests.append({'name': name, 'pass': bool(passed)})
        if detail is not None:
            details[name] = detail

    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
    def deliver(route):
        if route.request.url == url:
            route.continue_()
        else:
            blocked_requests.append(route.request.url)
            route.abort()
    context.route('**/*', deliver)
    page = context.new_page()
    trace['page'] = page
    page.on('requestfailed', lambda request: trace['requestFailures'].append({'scheme': request.url.partition(':')[0][:20], 'type': request.resource_type, 'error': str(request.failure)[:120]}))

    def set_offline(offline):
        context.set_offline(offline)
        if engine == 'chromium':
            # Chromium 151 resets renderer state at navigation commit. Apply
            # the supported native state after each real HTTP navigation.
            _override_chromium_network_state(page, offline)
    page.on('pageerror', lambda error: errors.append(str(error)))
    trace['phase'] = 'HTTP_NAVIGATE'
    response = page.goto(url, wait_until='domcontentloaded')
    open_analysis_tools(page)
    served_hash = hashlib.sha256(response.body()).hexdigest() if response else None
    check('delivered_document_bytes_match_manifest', served_hash == build['htmlSha256'], served_hash)
    trace['phase'] = 'BOOT_WAIT'
    # Keep emulated disconnection out of asynchronous embedded Blob decoding.
    # Finish local decoding and boot with every foreign route still blocked.
    wait_ready(page, require_boot=True)
    set_offline(True)
    check('incorporated_snapshot_uses_native_offline_browser', page.evaluate('()=>navigator.onLine') is False)
    boot = page.evaluate('()=>({boot:__YGO_BOOT_HEALTH_1263(),catalog:YGODataCatalog.status(),build:YGO_BUILD_MANIFEST.buildId})')
    check('catalogue_and_engine_boot', boot['boot'].get('ready') is True and boot['catalog']['loaded'] is True
          and boot['build'] == build['buildId'], boot)

    # WebKit's emulated offline mode rejects its local uploaded File I/O.
    # Keep all external routes blocked while the real file input is read.
    set_offline(False)
    trace['phase'] = 'FIXTURE_IMPORT'
    # Use the repository's actual JSON file, as in a user's file selection.
    page.locator('#ygoCausalFile').set_input_files(str(ROOT / 'examples/Arquetipo_Invoked.json'))
    trace['phase'] = 'FIXTURE_WAIT'
    page.wait_for_function('YGOUIState.last?.counts.main===40 && YGOComboWorkbench.report().openingIds[0]===86120751', timeout=60000)
    set_offline(True)
    check('physical_file_import_restores_native_offline_browser', page.evaluate('()=>navigator.onLine') is False)
    imported = page.evaluate('()=>({counts:YGOUIState.last.counts,opening:YGOComboWorkbench.report().openingIds,name:document.getElementById("name").value})')
    check('physical_fixture_file_import', imported['counts']['main'] == 40 and imported['opening'] == fixture['openingIds'], imported)

    trace['phase'] = 'SEARCH'
    result = page.evaluate('async()=>{const r=await YGOComboWorkbench.run({maxDepth:14,maxStates:5000,maxMs:10000});return{pass:r.pass,count:r.lines?.length||0,goals:(r.lines||[]).map(l=>YGOComboWorkbench.goalMatches(l.state,r.goal)),replays:(r.lines||[]).map(l=>YGOComboEngine.replay(l,{deck:deckState}).pass),report:YGOComboWorkbench.report().competitiveScore};}')
    check('invoked_goal_with_fresh_replay', result['pass'] is True and result['count'] > 0
          and all(result['goals']) and all(result['replays']) and result['report'] is None, result)
    check('replay_results_rendered', page.locator('#ygoCausalResults article').count() > 0)

    trace['phase'] = 'TRANSPORT'
    transport = page.evaluate('async()=>{const before=YGOComboEngine.deckFingerprint(deckState),payload=YGOExports.compact();YGOUIState.validateSession(payload);const result=await YGOExports.importShared(payload);return{same:before===YGOComboEngine.deckFingerprint(deckState),error:result?.error||null,counts:YGOUIState.last.counts,format:document.querySelector(".fmt.active").dataset.f};}')
    check('json_shared_transport_roundtrip', transport['same'] is True and transport['error'] is None
          and transport['counts']['main'] == 40 and transport['format'] == 'TCG', transport)

    trace['phase'] = 'SESSION_WRITE'
    session = page.evaluate('()=>({saved:YGOUIState.saveSession(),fingerprint:YGOComboEngine.deckFingerprint(deckState),name:document.getElementById("name").value,context:YGOUIState.getFormatContext()})')
    check('session_write_confirmed', session['saved'].get('saved') is True, session['saved'])
    # Firefox and WebKit reject disconnected navigation before interception.
    # Permit only the exact local document and its incorporated-data decoding,
    # then restore native disconnection before asserting the saved session.
    trace['phase'] = 'SESSION_RELOAD'
    set_offline(False)
    page.reload(wait_until='domcontentloaded')
    open_analysis_tools(page)
    trace['phase'] = 'RELOAD_WAIT'
    wait_ready(page, require_boot=True)
    set_offline(True)
    check('session_reload_uses_native_offline_browser', page.evaluate('()=>navigator.onLine') is False)
    trace['phase'] = 'SESSION_RESTORE_WAIT'
    page.wait_for_function('YGOUIState.last?.counts.main===40', timeout=60000)
    restored = page.evaluate('()=>({fingerprint:YGOComboEngine.deckFingerprint(deckState),name:document.getElementById("name").value,context:YGOUIState.getFormatContext()})')
    check('session_reload_preserves_identity_and_context', restored == {key: session[key] for key in ['fingerprint', 'name', 'context']}, restored)

    trace['phase'] = 'MOBILE'
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(100)
    mobile = page.evaluate('()=>({viewport:innerWidth,width:document.documentElement.scrollWidth})')
    check('mobile_layout_no_document_overflow', mobile['width'] <= mobile['viewport'] + 1, mobile)
    check('no_page_errors', not errors, errors)
    details['httpExternalRequestsBlocked'] = len(blocked_requests)
    context.close()

    trace['phase'] = 'FILE_FLOW'
    # Normal navigation only. A browser-policy rejection is reported as a
    # limitation; no flag, policy or alternate protocol is used to evade it.
    local = browser.new_context()
    filepage = local.new_page()
    file_result = {'status': 'NOT_EXECUTED', 'verified': False}
    try:
        filepage.goto((ROOT / build['output']).as_uri(), wait_until='domcontentloaded', timeout=30000)
        open_analysis_tools(filepage)
        wait_ready(filepage)
        file_boot = filepage.evaluate('()=>({ready:__YGO_BOOT_HEALTH_1263().ready,catalog:YGODataCatalog.status().loaded})')
        file_result = {'status': 'VERIFIED' if file_boot['ready'] and file_boot['catalog'] else 'FAILED',
                       'verified': bool(file_boot['ready'] and file_boot['catalog']), 'detail': file_boot}
        check('direct_file_boot', file_result['verified'], file_boot)
    except Exception as error:
        message = str(error)
        blocked = 'ERR_BLOCKED_BY_ADMINISTRATOR' in message or 'NS_ERROR_DOM_BAD_URI' in message
        file_result = {'status': 'BLOCKED_BY_BROWSER_POLICY' if blocked else 'NOT_VERIFIED',
                       'verified': False, 'error': message[:2500]}
        if not blocked:
            check('direct_file_boot', False, file_result)
    finally:
        local.close()

    return {'engine': engine, 'status': 'PASSED' if all(t['pass'] for t in tests) else 'FAILED',
            'pass': all(t['pass'] for t in tests), 'tests': tests, 'details': details,
            'httpTransport': 'REAL_LOCAL_HTTP_PREPARATION_NATIVE_OFFLINE_ANALYSIS_AND_SESSION_CHECKS',
            'fileNavigation': file_result, 'pageErrors': errors}


def run(url, require_cross_browser=False):
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    artifact = ROOT / build['output']
    actual = hashlib.sha256(artifact.read_bytes()).hexdigest()
    if actual != build['htmlSha256']:
        raise RuntimeError('The delivered HTML differs from the build manifest')
    fixture = json.loads((ROOT / 'examples/Arquetipo_Invoked.json').read_text())
    records = []
    with sync_playwright() as playwright:
        for engine in ['chromium', 'firefox', 'webkit']:
            browser_type = getattr(playwright, engine)
            executable = shutil.which('chromium') if engine == 'chromium' else browser_type.executable_path
            if not executable or not Path(executable).is_file():
                reason = 'No installed executable was found. No installation was attempted by this run.'
                record = {'engine': engine, 'status': 'UNAVAILABLE', 'pass': None, 'tests': [], 'reason': reason}
                if engine == 'firefox':
                    record['workspacePreparation'] = PREPARATION_BLOCK
                records.append(record)
                continue
            try:
                args = ['--no-sandbox'] if engine == 'chromium' else []
                browser = browser_type.launch(executable_path=executable, headless=True, args=args)
                trace = {}
                try:
                    try:
                        records.append(browser_run(browser, engine, url, build, fixture, trace))
                    except Exception as error:
                        records.append(failure_record(engine, error, trace))
                finally:
                    browser.close()
            except Exception as error:
                records.append({'engine': engine, 'status': 'FAILED', 'pass': False, 'tests': [], 'error': str(error)[:5000]})

    executed = [r for r in records if r['pass'] is not None]
    cross = len(executed) >= 2 and all(r['pass'] for r in executed)
    missing = [r['engine'] for r in records if r['status'] == 'UNAVAILABLE']
    passed = bool(executed) and all(r['pass'] for r in executed) and (cross or not require_cross_browser)
    return {'schema': 'ygo-browser-compatibility/v1', 'buildId': build['buildId'],
            'htmlSha256': actual, 'artifactMode': 'DELIVERED_BYTES',
            'executedAt': dt.datetime.now(dt.timezone.utc).isoformat(),
            'pass': passed, 'complete': not missing and all(r['pass'] for r in executed),
            'crossBrowserVerified': cross, 'executedEngines': [r['engine'] for r in executed],
            'pendingEngines': missing, 'browsers': records,
            'limitations': ['Passing installed engines does not close unavailable-engine coverage.',
                            'Browser-policy restrictions are reported and are not disabled.',
                            'The HTTP regression uses the incorporated snapshot with native offline request blocking; dedicated update suites cover live transport and installation.',
                            'Local HTTP boot, embedded-data decoding and selected-file reading complete before native disconnection; this flow does not establish offline navigation or offline Blob/File I/O.',
                            'This is a smoke regression, not complete compatibility coverage.']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--require-cross-browser', action='store_true')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/compatibility-results.json')
    options = parser.parse_args()
    server = None
    try:
        url = options.url
        if not url:
            server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT / 'dist')))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/{FILENAME}'
        started = time.monotonic()
        report = run(url, options.require_cross_browser)
        report['elapsedSeconds'] = round(time.monotonic() - started, 2)
        options.output.write_text(json.dumps(report, ensure_ascii=False, indent=2))
        print(json.dumps({key: report[key] for key in ['pass', 'complete', 'crossBrowserVerified', 'executedEngines', 'pendingEngines', 'elapsedSeconds']}, ensure_ascii=False))
        raise SystemExit(0 if report['pass'] else 1)
    finally:
        if server:
            server.shutdown()
            server.server_close()

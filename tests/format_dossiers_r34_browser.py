#!/usr/bin/env python3
"""Native dossier GUI, durable storage and declaration-scope checks.

Synthetic declarations and a separately retained five-CID fixture are distinct.
This suite neither authenticates a publisher nor activates a legal card pool.
"""
import argparse
import copy
import functools
import hashlib
import json
import os
from pathlib import Path
import shutil
import threading
import time
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / 'tests/fixtures/dossiers-r34'
FLAGS = ['officiallyCertified', 'officialAvailabilityVerified', 'officialPasscodesVerified',
         'currentListProven', 'competitiveCertified', 'completeLegalPool']


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def fixture(name='synthetic-declaration.json'):
    return json.loads((FIXTURES / name).read_text())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def ready(page):
    page.wait_for_function('window.YGOFormatDossiers && window.YGOFormatEditor && window.YGOUpdates && document.getElementById("ygoFormatDossiers")', timeout=90000)
    result = page.evaluate('''async()=>{
      await YGOFormatDossiers.ready; await YGOFormatDossiersUI.ready; await YGOFormatEditor.ready; await YGOUIState.ready;
      await YGOUpdates.ready;
      const configured=await YGOUpdates.configure({automatic:false});
      return {configured,status:YGOFormatDossiers.status(),build:YGO_BUILD_MANIFEST.buildId};
    }''')
    assert result['configured']['pass'] and result['status']['available'], result
    page.wait_for_function('!YGOUpdates.isBusy', timeout=60000)
    return result


def protected_state(page):
    return page.evaluate('''async()=>({deck:YGOFormatEditor.export(),
      name:document.getElementById('name').value,
      fmt:document.querySelector('.fmt.active')?.dataset.f||null,
      context:YGOUIState.getFormatContext(),
      pool:YGOFormatPools.get('tcg'),
      nativePool:await YGOUpdateStore.load('pools:tcg'),
      restrictions:await YGOUpdateStore.load('formats:tcg')})''')


def dossier(page, fmt='tcg'):
    return page.evaluate('(format)=>YGOFormatDossiers.get(format)', fmt)


def open_panel(page):
    panel = page.locator('#ygoFormatDossiers')
    if not panel.evaluate('(el)=>el.open'):
        panel.locator('summary').first.click()
    return panel


def upload(page, value, expect_pass=True):
    if isinstance(value, bytes):
        raw = value
    else:
        raw = json.dumps(value, ensure_ascii=False, indent=2).encode()
    page.locator('#ygoFormatDossierFile').set_input_files({
        'name': 'dossier-r34-fixture.json', 'mimeType': 'application/json', 'buffer': raw})
    page.wait_for_function('''()=>document.getElementById('ygoFormatDossierFile').value==='' &&
      YGOFormatDossiersUI.status().busy===false ''', timeout=60000)
    if expect_pass:
        page.locator('#ygoFormatDossierInstall').wait_for(state='visible')
        page.wait_for_function('!document.getElementById("ygoFormatDossierInstall").disabled', timeout=30000)
    else:
        assert page.locator('#ygoFormatDossierInstall').is_disabled()
    return raw


def install(page, fmt, version):
    page.locator('#ygoFormatDossierInstall').focus()
    page.keyboard.press('Enter')
    page.wait_for_function('''([format,version])=>YGOFormatDossiers.get(format)?.version===version &&
      YGOFormatDossiersUI.status().busy===false ''', arg=[fmt, version], timeout=30000)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/format-dossiers-r34-browser-results.json')
    args = parser.parse_args()
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    artifact = ROOT / build['output']
    original = artifact.read_bytes()
    digest = sha(original)
    assert digest == build['htmlSha256']
    report = {'schema': 'ygo-format-dossiers-r34-browser/v1', 'pass': False,
              'buildId': build['buildId'], 'htmlSha256': digest, 'checks': [],
              'sourceInjection': False, 'applicationApisReplaced': False,
              'transport': 'NATIVE_PRIVATE_HTTP_FOREIGN_REQUESTS_BLOCKED',
              'physicalDevicesTested': False, 'assistiveTechnologyTested': False,
              'competitiveCertified': False, 'officialAvailabilityCertified': False,
              'legalPoolInstalled': False, 'criteriaClosed': [], 'pageErrors': [],
              'nativeStorageCorruptionIsQaProbe': True, 'qaProbeCountsAsCausalReplay': False}
    server = None
    browser = None
    started = time.monotonic()
    foreign = []

    def check(name, condition, detail=None):
        row = {'name': name, 'pass': bool(condition)}
        if detail is not None:
            row['detail'] = detail
        report['checks'].append(row)
        print(name, 'PASS' if condition else 'FAIL', flush=True)
        assert condition, name

    try:
        if args.url:
            url = args.url
        else:
            server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT)))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/{build["output"]}'
        origin = urlsplit(url).netloc
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'),
                                              headless=True, args=['--no-sandbox'])
            report['engineVersion'] = browser.version
            context = browser.new_context(accept_downloads=True, viewport={'width': 1440, 'height': 1000})

            def route_request(route):
                if urlsplit(route.request.url).netloc == origin:
                    route.continue_()
                else:
                    parsed = urlsplit(route.request.url)
                    foreign.append(parsed.scheme + '://' + parsed.netloc + parsed.path)
                    route.abort()

            context.route('**/*', route_request)
            page = context.new_page()
            page.on('pageerror', lambda error: report['pageErrors'].append(str(error)))
            response = page.goto(url, wait_until='domcontentloaded')
            open_analysis_tools(page)
            initial = ready(page)
            check('exact_standalone_html_ready_with_native_storage_and_dossier_controls',
                  response.status == 200 and sha(response.body()) == digest and initial['build'] == build['buildId'])
            panel = open_panel(page)
            before = protected_state(page)
            check('visible_panel_explains_declarations_are_separate_from_legal_pools',
                  'fuentes fechadas' in panel.inner_text().lower()
                  and 'no instala un pool de cartas ni certifica legalidad' in panel.inner_text().lower())
            with page.expect_download() as pending:
                page.locator('#ygoFormatDossierTemplate').click()
            template = json.loads(Path(pending.value.path()).read_text())
            check('native_template_export_is_an_empty_draft_without_certification',
                  template['format'] == 'tcg' and template['sources'] == template['witnesses'] == template['entries'] == []
                  and all(template.get(key, False) is False for key in FLAGS))
            first = fixture()
            raw = upload(page, first)
            preview = page.locator('#ygoFormatDossierPreview').inner_text()
            check('preview_displays_version_source_counts_and_exact_imported_utf8_digest',
                  first['version'] in preview and first['title'] in preview and sha(raw) in preview)
            check('preview_shows_candidates_printing_and_unknowns_without_installing',
                  '94119974' in preview and 'TEST-EN001' in preview and dossier(page) is None
                  and protected_state(page) == before)
            install(page, 'tcg', first['version'])
            saved = dossier(page)
            native = page.evaluate('async()=>await YGOUpdateStore.load("dossiers:tcg")')
            check('keyboard_install_writes_native_dossier_channel_and_moves_focus_to_status',
                  native['current'] == saved and native['revision'] == 1
                  and page.evaluate('document.activeElement.id') == 'ygoFormatDossierStatus')
            check('installed_candidates_stay_unselected_with_no_official_or_legal_pool_claim',
                  saved['authority'] == 'USER_DECLARED_EVIDENCE_DOSSIER'
                  and all(saved[key] is False for key in FLAGS)
                  and all(row['selectedPasscode'] is None and row['region'] is None for row in saved['entries']))
            check('dossier_install_preserves_active_deck_context_pool_and_restrictions', protected_state(page) == before)
            with page.expect_download() as pending:
                page.locator('#ygoFormatDossierExport').click()
            exported = json.loads(Path(pending.value.path()).read_text())
            check('native_export_preserves_complete_declaration_and_content_digest',
                  exported['schema'] == 'ygo-format-dossier/v1' and exported['snapshot'] == saved
                  and exported['contentSha256'] == saved['contentSha256']
                  and all(exported[key] is False for key in FLAGS))
            second = {**copy.deepcopy(first), 'version': 'SYNTHETIC_DOSSIER_B'}
            upload(page, second)
            install(page, 'tcg', second['version'])
            native_second = page.evaluate('async()=>await YGOUpdateStore.load("dossiers:tcg")')
            check('second_install_keeps_previous_dossier_without_touching_active_editor',
                  native_second['previous']['version'] == first['version'] and protected_state(page) == before)
            page.locator('#ygoFormatDossierRollback').click()
            page.wait_for_function('YGOFormatDossiers.get("tcg")?.version==="SYNTHETIC_DOSSIER_A"')
            check('visible_rollback_recovers_previous_dossier_only',
                  dossier(page) == saved and protected_state(page) == before)
            session = page.evaluate('()=>YGOUIState.saveSession()')
            assert session['saved']
            response = page.reload(wait_until='domcontentloaded')
            open_analysis_tools(page)
            ready(page)
            panel = open_panel(page)
            check('real_http_reload_recovers_same_dossier_and_preserves_active_work',
                  sha(response.body()) == digest and dossier(page) == saved and protected_state(page) == before)
            bad = copy.deepcopy(exported)
            bad['snapshot']['entries'][0]['name'] = 'changed under old digest'
            upload(page, bad, expect_pass=False)
            check('corrupt_import_is_rejected_without_losing_native_dossier_or_deck',
                  dossier(page) == saved and protected_state(page) == before)
            upload(page, {**first, 'officiallyCertified': True}, expect_pass=False)
            check('imported_certification_claim_cannot_be_installed', dossier(page) == saved and protected_state(page) == before)
            upload(page, b' ' * (4 * 1024 * 1024 + 1), expect_pass=False)
            check('oversized_input_is_rejected_without_replacing_valid_dossier',
                  dossier(page) == saved and protected_state(page) == before and '4' in page.locator('#ygoFormatDossierStatus').inner_text())
            hostile = copy.deepcopy(first)
            hostile['title'] = '<img src="https://example.org/dossier-xss-probe" onerror="window.__dossierXssProbe=true">'
            hostile['entries'][0]['name'] = '<svg onload="window.__dossierXssProbe=true">'
            upload(page, hostile)
            check('preview_renders_imported_markup_as_plain_text_without_creating_nodes',
                  hostile['title'] in page.locator('#ygoFormatDossierPreview').inner_text()
                  and panel.locator('img,svg,script,iframe').count() == 0
                  and page.evaluate('()=>window.__dossierXssProbe===undefined'))
            page.locator('#ygoFormatDossierFormat').select_option('speedDuel')
            check('independent_dossier_format_selection_does_not_change_deck_or_pool_context',
                  page.locator('#ygoFormatDossierInstall').is_disabled() and protected_state(page) == before)
            real = fixture('retained-five-cid-unresolved.json')
            upload(page, real)
            preview = page.locator('#ygoFormatDossierPreview').inner_text()
            check('retained_five_cid_fixture_shows_publisher_print_codes_with_unresolved_passcodes',
                  all(code in preview for code in ['SBTK-ENSP1', 'SBTK-ENSP2', 'SBTK-ENSP3', 'SBTK-ENSP4', 'SBTK-ENSP5'])
                  and all(row['selectedPasscode'] is None for row in real['entries']))
            install(page, 'speedDuel', real['version'])
            real_saved = dossier(page, 'speedDuel')
            check('stored_real_observations_preserve_original_capture_timestamps_and_unknown_jurisdiction',
                  [source['retrievedAt'] for source in real_saved['sources']] == [source['retrievedAt'] for source in real['sources']]
                  and all(row['selectedPasscode'] is None and row['region'] is None and row['platform'] is None for row in real_saved['entries'])
                  and all(real_saved[key] is False for key in FLAGS) and protected_state(page) == before)
            page.set_viewport_size({'width': 320, 'height': 760})
            reflow = panel.evaluate('''el=>({client:el.clientWidth,scroll:el.scrollWidth,right:el.getBoundingClientRect().right,
              viewport:innerWidth,docScroll:document.documentElement.scrollWidth,docClient:document.documentElement.clientWidth})''')
            check('dossier_panel_reflows_at_320_css_pixels',
                  reflow['scroll'] <= reflow['client'] + 1 and reflow['right'] <= reflow['viewport'] + 1, reflow)
            check('source_urls_are_not_fetched_and_plain_text_payload_never_executes',
                  not any('example.org/dossier-xss-probe' in url for url in foreign)
                  and not any('www.db.yugioh-card.com' in url for url in foreign)
                  and page.evaluate('()=>window.__dossierXssProbe===undefined'))
            page.set_viewport_size({'width': 1440, 'height': 1000})
            page.locator('#ygoFormatDossierFormat').select_option('tcg')
            upload(page, exported)
            install(page, 'tcg', first['version'])
            check('exported_dossier_reimports_by_native_controls_without_changing_other_dossier_or_editor',
                  dossier(page)['contentSha256'] == saved['contentSha256']
                  and dossier(page, 'speedDuel') == real_saved and protected_state(page) == before)
            # Deliberate storage corruption is a QA probe, not a supported user
            # action or a causal duel witness. Native IndexedDB itself is used.
            damaged = page.evaluate('''async()=>await new Promise((resolve,reject)=>{
              const opening=indexedDB.open(YGOUpdateStore.status().database,1);
              opening.onerror=()=>reject(opening.error);
              opening.onsuccess=()=>{const db=opening.result,tx=db.transaction('channels','readwrite'),store=tx.objectStore('channels'),request=store.get('dossiers:tcg');
                request.onsuccess=()=>{const record=request.result;if(!record?.current)throw Error('No current native dossier');record.current.sha256='0'.repeat(64);store.put(record);};
                tx.oncomplete=()=>{db.close();resolve(true);};tx.onerror=()=>{db.close();reject(tx.error);};tx.onabort=()=>{db.close();reject(tx.error||Error('aborted'));};
              };
            })''')
            restore = page.evaluate('async()=>await YGOFormatDossiers.restore()')
            check('native_corrupt_current_is_rejected_without_losing_previous_or_other_work',
                  damaged and restore['pass'] is False and dossier(page) is None
                  and dossier(page, 'speedDuel') == real_saved and protected_state(page) == before)
            page.wait_for_function('!document.getElementById("ygoFormatDossierRollback").disabled')
            page.locator('#ygoFormatDossierRollback').click()
            page.wait_for_function('YGOFormatDossiers.get("tcg")?.version==="SYNTHETIC_DOSSIER_A"')
            check('visible_recovery_after_native_corruption_restores_only_verified_previous',
                  dossier(page) == saved and dossier(page, 'speedDuel') == real_saved
                  and protected_state(page) == before)
            # A separate native context keeps the preceding recovery history
            # intact while checking the user-visible large-file round trip.
            boundary_context = browser.new_context(accept_downloads=True)
            boundary_context.route('**/*', route_request)
            boundary_page = boundary_context.new_page()
            boundary_page.on('pageerror', lambda error: report['pageErrors'].append(str(error)))
            boundary_response = boundary_page.goto(url, wait_until='domcontentloaded')
            open_analysis_tools(boundary_page)
            boundary_ready = ready(boundary_page)
            open_panel(boundary_page)
            boundary_before = protected_state(boundary_page)
            limit = boundary_page.evaluate('()=>YGOFormatDossiers.maxBytes')
            large = {'format': 'tcg', 'version': 'SYNTHETIC_LARGE_GUI_BOUNDARY',
                     'title': 'Synthetic native large-file round trip', 'asOfDate': '2026-01-02',
                     'sources': [{'id': 'largeSource', 'title': 'Synthetic retained text',
                                  'url': 'https://example.org/synthetic-large-gui-no-fetch',
                                  'retrievedAt': '2026-01-03T12:00:00Z',
                                  'contentSha256': '0' * 64, 'contentText': ''}],
                     'witnesses': [], 'entries': []}
            compact = lambda value: json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()
            large['sources'][0]['contentText'] = 'x' * (limit - len(compact(large)) - 1024)
            large['sources'][0]['contentSha256'] = sha(large['sources'][0]['contentText'].encode())
            large_raw = compact(large)
            upload(boundary_page, large_raw)
            install(boundary_page, 'tcg', large['version'])
            large_saved = dossier(boundary_page)
            check('native_near_limit_file_installs_without_modifying_deck_or_pool',
                  boundary_response.status == 200 and sha(boundary_response.body()) == digest
                  and boundary_ready['build'] == build['buildId'] and len(large_raw) < limit
                  and large_saved['version'] == large['version'] and protected_state(boundary_page) == boundary_before)
            with boundary_page.expect_download() as pending:
                boundary_page.locator('#ygoFormatDossierExport').click()
            large_export = Path(pending.value.path()).read_bytes()
            large_envelope = json.loads(large_export)
            check('native_near_limit_export_is_compact_and_within_the_import_byte_limit',
                  len(large_export) <= limit and b'\n' not in large_export
                  and large_envelope['snapshot']['contentSha256'] == large_saved['contentSha256'])
            upload(boundary_page, large_export)
            install(boundary_page, 'tcg', large['version'])
            check('native_near_limit_download_reimports_without_losing_content_or_changing_editor',
                  dossier(boundary_page)['contentSha256'] == large_saved['contentSha256']
                  and protected_state(boundary_page) == boundary_before)
            boundary_context.close()
            check('native_checks_have_no_page_errors_and_artifact_bytes_remain_exact',
                  report['pageErrors'] == [] and sha(artifact.read_bytes()) == digest)
            context.close()
            browser.close()
            browser = None
        report['pass'] = all(row['pass'] for row in report['checks'])
    except Exception as error:
        report['error'] = {'type': type(error).__name__, 'message': str(error), 'traceback': traceback.format_exc()}
    finally:
        if browser:
            try:
                browser.close()
            except Exception:
                pass
        if server:
            server.shutdown()
            server.server_close()
        report['elapsedSeconds'] = round(time.monotonic() - started, 2)
        report['blockedForeignRequests'] = foreign
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(report['checks']), 'output': str(args.output)}), flush=True)
    return 0 if report['pass'] else 1


if __name__ == '__main__':
    raise SystemExit(main())

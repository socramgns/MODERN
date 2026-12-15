#!/usr/bin/env python3
"""R25 delivered-byte GUI witnesses with real SQLite/WASM and IndexedDB.

Only rendered controls mutate the application. HTTPS routes are controlled
transport fixtures, not evidence of live GitHub CORS or official source currency.
The primary CDB is copied from the pinned cache and deliberately changed; its
new passcode, renamed Normal monster and newer HTML are synthetic fixtures.
"""
import argparse
import copy
import gzip
import hashlib
import json
import os
import re
from pathlib import Path
import shutil
import sqlite3
import tempfile
import time
import traceback
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright
from browser_offline import new_offline_page, _override_chromium_network_state
from release5_browser import load_example, ready
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]
PINNED = 'ae5dedb957c2c48ab86554fee08a0fca73d8b1cf'
CATALOGUE_COMMIT = '2525252525252525252525252525252525252525'
BROKEN_COMMIT = 'badbadbadbadbadbadbadbadbadbadbadbadbadb'
LIST_COMMIT = '336ec7e282c3a6e8c0b621108a050fdeb98ababc'
FEED_COMMIT = '2626262626262626262626262626262626262626'
R24_OFFLINE_HELPER_SHA256 = 'd8505a6c1ddfb170acc7a6b7c4641723a6681e816d0ea0b283b2d166b59da2f3'
OPTIONAL_ARCHETYPE_MAP = 'https://raw.githubusercontent.com/ProjectIgnis/CardScripts/master/archetype_setcode_constants.lua'
FILES = ['cards.cdb', 'cards-rush.cdb', 'cards-skills.cdb', 'cards-unofficial.cdb', 'cards-skills-unofficial.cdb']
LIST_FILES = {'tcg': '0TCG.lflist.conf', 'ocg': 'OCG.lflist.conf', 'goat': 'GOAT.lflist.conf'}
NORMAL_ID, NEW_ID = 89631139, 99999991
NEW_NAME = 'R25 SYNTHETIC GUI Normal Monster'
CANONICAL_NAME = 'R25 SYNTHETIC Technical Blue-Eyes'


def sha(value):
    return hashlib.sha256(value).hexdigest()


def encoded(value):
    # All fixture numbers are exact integers; this is JSON.stringify/UTF-8.
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()


def fixtures(directory, catalog_directory, build):
    """Retain every source ID; alter only a disposable primary SQLite copy."""
    base_rows = json.loads((ROOT / 'src/data/cards.json').read_text())
    base_manifest = json.loads((ROOT / 'src/data/catalog-manifest.json').read_text())
    source_receipts = {row['file']: row for row in base_manifest['sources']}
    assert NEW_ID not in {row[0] for row in base_rows}, 'Synthetic fixture passcode is already used'
    sources = {}
    for name in FILES:
        path = catalog_directory / (PINNED + '-' + name)
        assert path.is_file(), 'Missing pinned SQLite fixture: ' + str(path)
        sources[name] = path.read_bytes()
        assert sha(sources[name]) == source_receipts[name]['sha256'], 'Pinned cache receipt mismatch: ' + name
        with sqlite3.connect('file:' + str(path) + '?mode=ro', uri=True) as database:
            assert database.execute('SELECT count(*) FROM datas WHERE id=?', (NEW_ID,)).fetchone()[0] == 0
    with tempfile.TemporaryDirectory(prefix='r25-gui-sqlite-') as temporary:
        primary = Path(temporary) / 'cards.cdb'
        primary.write_bytes(sources['cards.cdb'])
        with sqlite3.connect(primary) as database:
            original = database.execute('SELECT * FROM datas WHERE id=?', (NORMAL_ID,)).fetchone()
            columns = [row[1] for row in database.execute('PRAGMA table_info(datas)')]
            assert original and original[columns.index('type')] == 17
            database.execute('UPDATE datas SET atk=3100 WHERE id=?', (NORMAL_ID,))
            database.execute('UPDATE texts SET name=? WHERE id=?', (CANONICAL_NAME, NORMAL_ID))
            new_row = list(original)
            new_row[columns.index('id')] = NEW_ID
            new_row[columns.index('alias')] = 0
            new_row[columns.index('atk')] = 1600
            database.execute('INSERT INTO datas VALUES (' + ','.join('?' for _ in new_row) + ')', new_row)
            text_columns = [row[1] for row in database.execute('PRAGMA table_info(texts)')]
            text_row = [NEW_ID, NEW_NAME, 'Synthetic transport fixture. No official identity or effect is claimed.'] + [''] * (len(text_columns) - 3)
            database.execute('INSERT INTO texts VALUES (' + ','.join('?' for _ in text_row) + ')', text_row)
            assert database.execute('PRAGMA integrity_check').fetchone() == ('ok',)
        sources['cards.cdb'] = primary.read_bytes()
    lists = {}
    for format_key, name in LIST_FILES.items():
        path = directory / name
        assert path.is_file(), 'Missing observed LFLists fixture: ' + str(path)
        lists[name] = path.read_bytes()
    receipt_path = directory / 'source-receipt.json'
    receipt = json.loads(receipt_path.read_text()) if receipt_path.exists() else None
    if receipt:
        assert receipt['sourceCommit'] == LIST_COMMIT
        for row in receipt['files']:
            content = lists[LIST_FILES[row['format']]]
            assert sha(content) == row['sha256'] and len(content) == row['bytes']
    revision = re.fullmatch(r'(\d{4}\.\d{2})-stable\.(\d+)(?:\.\d+)?', build['revision'])
    assert revision, 'The delivered build must declare a supported release revision'
    next_major = int(revision[2]) + 1
    next_build = {'revision': f'{revision[1]}-stable.{next_major}', 'buildId': sha(b'r25-synthetic-gui-next-html'),
                  'canonicalId': build['canonicalId']}
    next_html = ('<!doctype html><html><head><meta charset="utf-8"><title>Synthetic newer GUI fixture</title>'
                 '<script>window.YGO_BUILD_MANIFEST=' + encoded(next_build).decode() + ';</script>'
                 '</head><body><p>Synthetic verified download fixture; not a released application.</p>'
                 '<script>window.__R25_DOWNLOADED_CODE_EXECUTED__=true;</script></body></html>').encode()
    feed = {'schema': 'ygo-application-release/v1', **next_build, 'htmlSha256': sha(next_html),
            'bytes': len(next_html), 'htmlPath': 'Analizador_YuGiOh.html',
            'sourceCommit': FEED_COMMIT, 'sourceBranch': f'entrega/analizador-yugioh-estable{next_major}',
            'officialSourceCertified': False}
    return sources, lists, receipt, next_html, feed


def new_online_page(context):
    """Start online natively; the offline factory is reserved for restore tests."""
    context.set_offline(False)
    return context.new_page()


def run(url=None, evidence_dir=None, fixtures_dir=None, catalog_dir=None):
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    expected_revision = json.loads((ROOT / 'manifest.json').read_text())['revision']
    assert build['revision'] == expected_revision, 'Build the current artifact before this GUI regression test'
    artifact = ROOT / build['output']
    document = artifact.read_bytes()
    digest = sha(document)
    assert digest == build['htmlSha256']
    helper_digest = sha((ROOT / 'tests/browser_offline.py').read_bytes())
    assert helper_digest == R24_OFFLINE_HELPER_SHA256, 'The accepted R24 native offline helper must remain unchanged'
    fixture_directory = fixtures_dir or Path(os.environ.get('YGO_R25_LFLISTS_DIR', ROOT / 'tests/fixtures/revision25'))
    catalog_directory = catalog_dir or Path(os.environ.get('YGO_R25_CATALOG_DIR', ROOT / '.cache/catalog'))
    source_bytes, list_bytes, list_receipt, next_html, feed = fixtures(fixture_directory, catalog_directory, build)
    evidence_dir = evidence_dir or ROOT / 'tests'
    evidence_dir.mkdir(parents=True, exist_ok=True)
    target = url or 'https://ygo-offline-delivery.test/Analizador_YuGiOh.html'
    assert urlparse(target).scheme in ('http', 'https'), 'Use a secure route-fulfilled document origin'
    checks, details, errors, blocked, requests, responses, exports = [], {}, [], [], [], [], []
    transport = {'catalogue': 'valid', 'lists': 'valid', 'application': 'valid'}
    held_application_routes = []

    def check(name, passed, detail=None):
        checks.append({'name': name, 'pass': bool(passed)})
        if detail is not None:
            details[name] = detail
        print(name, 'PASS' if passed else 'FAIL', flush=True)
        assert passed, name

    def read(page):
        return page.evaluate('''()=>({updates:YGOUpdates.status(),catalogue:YGODataCatalog.status(),
          normal:YGODataCatalog.lookup(89631139),added:YGODataCatalog.lookup(99999991),
          deck:structuredClone(deckState),ui:YGOUIState.last,
          advanced:YGOAdvancedWorkbench.report(),combo:YGOComboWorkbench.report(),
          formats:Object.fromEntries(['tcg','ocg','goat'].map(f=>[f,YGOFormats.getSnapshot(f)])),
          executed:window.__R25_DOWNLOADED_CODE_EXECUTED__===true,build:YGO_BUILD_MANIFEST.buildId})''')

    def identities(deck):
        return {zone: [[row.get('id'), row.get('qty', 1), row.get('name')] for row in rows]
                for zone, rows in deck.items() if isinstance(rows, list)}

    def native_storage_digest(page):
        # Read native IndexedDB envelopes, revisions and metadata in one readonly transaction.
        return page.evaluate('''async()=>{
          const state=YGOUpdateStore.status();
          const records=await new Promise((resolve,reject)=>{const r=indexedDB.open(state.database);
            r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('channels','readonly'),q=tx.objectStore('channels').getAll();
              let rows;q.onsuccess=()=>{rows=q.result};tx.oncomplete=()=>{db.close();resolve(rows)};tx.onerror=()=>{db.close();reject(tx.error)}}});
          records.sort((a,b)=>a.channel.localeCompare(b.channel));
          const value=new TextEncoder().encode(JSON.stringify(records)),hash=await crypto.subtle.digest('SHA-256',value);
          return{sha256:[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join(''),
            channels:records.map(r=>r.channel),database:state.database,durable:state.durable};}''')

    def settled(page):
        page.wait_for_function('()=>window.YGOUpdates&&!YGOUpdates.isBusy&&!YGOUpdates.isPublishing', timeout=90000)
        page.wait_for_function('()=>!document.getElementById("ygoUpdatesCheck").disabled', timeout=10000)

    def boot(page):
        ready(page)
        page.wait_for_function('()=>window.YGOUpdates&&YGOUpdates.status().ready&&document.getElementById("ygoUpdatesCheck")', timeout=60000)
        page.evaluate('async()=>{await YGOUpdates.ready;}')

    def search_updates(page):
        page.locator('#ygoUpdatesCheck').click()
        settled(page)
        return read(page)

    def import_backup(page, value):
        page.locator('#ygoUpdatesImport').set_input_files({'name': 'r25-updates.json', 'mimeType': 'application/json', 'buffer': encoded(value)})
        page.wait_for_function('()=>document.getElementById("ygoUpdatesImport").value===""', timeout=60000)
        settled(page)

    with sync_playwright() as runtime:
        executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        browser = runtime.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'])
        version = browser.version
        context = browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
        context.set_default_timeout(15000)

        def fulfill(route, body, content_type, status=200, length=None, compressed=False):
            transport_bytes = len(gzip.compress(body, mtime=0)) if compressed else len(body)
            headers = {'access-control-allow-origin': '*',
                       'content-length': str(transport_bytes if length is None else length), 'cache-control': 'no-store'}
            if compressed:
                # Playwright fulfills at the decoded interception stage. Supplying gzipped
                # bytes here would expose compressed bytes directly to arrayBuffer(), so
                # model the already-decoded body and its original gzip transport headers.
                headers['content-encoding'] = 'gzip'
            else:
                headers['access-control-expose-headers'] = 'Content-Length'
            requests.append({'url': route.request.url, 'method': route.request.method, 'bytes': len(body),
                             'sha256': sha(body), 'status': status, 'declaredLength': headers['content-length'],
                             'transportBytes': transport_bytes, 'interceptionStage': 'DECODED_GZIP' if compressed else 'IDENTITY'})
            route.fulfill(status=status, content_type=content_type, headers=headers, body=body)

        def deliver(route):
            requested = route.request.url
            if requested == target:
                fulfill(route, document, 'text/html; charset=utf-8')
            elif requested == 'https://api.github.com/repos/ProjectIgnis/BabelCDB/commits/master':
                commit = CATALOGUE_COMMIT if transport['catalogue'] == 'valid' else BROKEN_COMMIT
                fulfill(route, encoded({'sha': commit, 'url': 'https://api.github.com/repos/ProjectIgnis/BabelCDB/commits/' + commit}), 'application/json')
            elif requested == 'https://api.github.com/repos/ProjectIgnis/LFLists/commits/master':
                fulfill(route, encoded({'sha': LIST_COMMIT}), 'application/json')
            elif requested == 'https://api.github.com/repos/socramgns/MODERN/git/ref/heads/actualizaciones/analizador-yugioh':
                fulfill(route, encoded({'ref': 'refs/heads/actualizaciones/analizador-yugioh', 'object': {'type': 'commit', 'sha': FEED_COMMIT}}), 'application/json')
            elif requested.startswith('https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/'):
                prefix = 'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/'
                ref, _, filename = requested[len(prefix):].partition('/')
                if ref not in (CATALOGUE_COMMIT, BROKEN_COMMIT) or filename not in source_bytes:
                    blocked.append(requested)
                    route.abort()
                    return
                body = source_bytes[filename]
                if transport['catalogue'] != 'valid' and filename == 'cards.cdb':
                    body = body[:100]  # Real SQLite prefix, deliberately incomplete.
                fulfill(route, body, 'application/octet-stream', compressed=filename == 'cards-rush.cdb')
            elif requested.startswith('https://raw.githubusercontent.com/ProjectIgnis/LFLists/' + LIST_COMMIT + '/'):
                filename = requested.rsplit('/', 1)[-1]
                if filename not in list_bytes:
                    blocked.append(requested)
                    route.abort()
                    return
                body = list_bytes[filename]
                if transport['lists'] == 'future' and filename == LIST_FILES['tcg']:
                    body = body.replace(b'!2026.10 TCG', b'!2099.10 TCG')
                fulfill(route, body, 'text/plain; charset=utf-8')
            elif requested == 'https://raw.githubusercontent.com/socramgns/MODERN/' + FEED_COMMIT + '/app-version.json':
                fulfill(route, encoded(feed), 'application/json')
            elif requested == 'https://raw.githubusercontent.com/socramgns/MODERN/' + FEED_COMMIT + '/Analizador_YuGiOh.html':
                if transport['application'] == 'cancel-pending':
                    held_application_routes.append(route)
                    return
                body = next_html
                if transport['application'] == 'hash':
                    body = body.replace(b'Synthetic verified', b'SYNTHETIC verified')
                elif transport['application'] == 'short':
                    body = body[:-16]
                compressed = transport['application'] == 'compressed'
                fulfill(route, body, 'text/html; charset=utf-8', compressed=compressed)
            else:
                blocked.append(requested)
                route.abort()

        def record_response(response):
            if response.url.startswith(('https://api.github.com/', 'https://raw.githubusercontent.com/')):
                headers = response.headers
                responses.append({'url': response.url, 'status': response.status,
                                  'length': headers.get('content-length'), 'cors': headers.get('access-control-allow-origin'),
                                  'encoding': headers.get('content-encoding'),
                                  'exposedHeaders': headers.get('access-control-expose-headers')})

        context.route('**/*', deliver)
        page = new_online_page(context)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', record_response)
        try:
            response = page.goto(target, wait_until='domcontentloaded')
            open_analysis_tools(page)
            boot(page)
            page.locator('#ygoUpdatesAutomatic').uncheck()
            page.wait_for_function('()=>YGOUpdates.status().automatic===false')
            base = read(page)
            check('r25_boots_exact_compiled_bytes_online_with_native_indexeddb_and_no_injection',
                  response is not None and sha(response.body()) == digest and base['build'] == build['buildId']
                  and page.evaluate('()=>navigator.onLine') is True and base['updates']['storage']['durable'] is True
                  and page.evaluate('()=>window.YGO_UPDATE_TEST_MODE!==true')
                  and base['updates']['automatic'] is False and base['catalogue']['runtimeActive'] is False)

            initial = load_example(page, 'spark')
            page.locator('#ygoDuelActionFilter').fill('DUEL_ATTACK')
            options = page.locator('#ygoDuelActions option')
            assert options.count() > 0, 'The rendered Spark example must expose an attack'
            page.locator('#ygoDuelActions').select_option(options.first.get_attribute('value'))
            page.locator('#ygoDuelStep').click()
            page.wait_for_function('()=>YGOAdvancedWorkbench.report().scenario?.actions.length===1')
            before = read(page)
            preserved_deck = identities(before['deck'])
            check('gui_prepares_a_physical_deck_and_verified_action_before_data_change',
                  before['advanced']['scenario']['replay']['pass'] is True and preserved_deck['main']
                  and initial['current']['context']['initialHistoryCertified'] is False)

            updated = search_updates(page)
            check('buscar_y_aplicar_parses_five_real_sqlite_sources_and_adds_one_synthetic_passcode',
                  updated['catalogue']['runtimeActive'] is True
                  and updated['catalogue']['cardCount'] == base['catalogue']['cardCount'] + 1
                  and updated['catalogue']['sourceCommit'] == CATALOGUE_COMMIT
                  and updated['added']['id'] == NEW_ID and updated['added']['name'] == NEW_NAME
                  and updated['added']['typeBits'] == 17 and updated['normal']['atk'] == 3100,
                  {'status': updated['updates']['last'], 'catalogue': updated['catalogue']})
            metadata = page.evaluate('''()=>({rows:YGODataCatalog.rawRows().map(r=>r[0]),
              normal:YGODataCatalog.profileCompatibility(89631139),newCard:YGODataCatalog.profileCompatibility(99999991),
              name:YGODataCatalog.resolveName('R25 SYNTHETIC Technical Blue-Eyes'),
              oldName:YGODataCatalog.resolveName('Blue-Eyes White Dragon'),
              base:YGODataCatalog.baseSnapshot().manifest.cardsSha256,
              active:YGO_CATALOG_MANIFEST.cardsSha256,sources:YGO_CATALOG_MANIFEST.sources,
              aliases:YGO_CATALOG_MANIFEST.aliases})''')
            original_ids = [row[0] for row in json.loads((ROOT / 'src/data/cards.json').read_text())]
            check('update_preserves_all_physical_ids_names_quantities_and_invalidates_old_analysis',
                  metadata['rows'] == original_ids + [NEW_ID] and identities(updated['deck']) == preserved_deck
                  and updated['advanced']['current'] is None and updated['advanced']['scenario'] is None
                  and updated['combo']['search'] is None and updated['ui']['evaluation'] is None
                  and metadata['normal']['status'] == 'PRINTED_RULE_DATA_CHANGED'
                  and metadata['newCard']['automaticRuleImplementation'] is False
                  and NORMAL_ID in metadata['name']['ids'] and NORMAL_ID in metadata['oldName']['ids']
                  and metadata['base'] == build['catalogSha256'] and metadata['active'] != metadata['base'])
            normal_in_deck = next(row for row in updated['deck']['main'] if row['id'] == NORMAL_ID)
            check('source_provenance_updates_by_exact_passcode_while_legacy_unknowns_remain_qualified',
                  normal_in_deck['metadataSourceCommit'] == CATALOGUE_COMMIT
                  and normal_in_deck['metadataEvidenceStatus'] == 'PINNED_TECHNICAL_SOURCE_ONLY'
                  and normal_in_deck['metadataVerified'] is False
                  and updated['added']['source'] == 'cards.cdb' and updated['added']['metadataVerified'] is False
                  and updated['catalogue']['unknownMonsterStats'] == base['catalogue']['unknownMonsterStats']
                  and updated['catalogue']['unresolvedLegacyRows'] == base['catalogue']['unresolvedLegacyRows'])
            check('immutable_source_receipts_match_the_exact_controlled_sqlite_bytes',
                  len(metadata['sources']) == 5 and all(row['sha256'] == sha(source_bytes[row['file']])
                  and row['bytes'] == len(source_bytes[row['file']]) and row['commit'] == CATALOGUE_COMMIT
                  for row in metadata['sources'])
                  and any(row['url'].endswith('/cards-rush.cdb') and row['interceptionStage'] == 'DECODED_GZIP'
                          and row['transportBytes'] < row['bytes'] for row in requests))
            check('actual_observed_lflists_keep_month_precision_and_technical_limits', all(
                  updated['formats'][format_key]['contentSha256'] == sha(list_bytes[name])
                  and updated['formats'][format_key]['sourceCommit'] == LIST_COMMIT
                  and updated['formats'][format_key]['datePrecision'] == 'MONTH'
                  and updated['formats'][format_key]['effectiveDate'] is None
                  and updated['formats'][format_key]['effectiveMonth'] == ('2005-04' if format_key == 'goat' else '2026-10')
                  and updated['updates']['formats'][format_key]['officiallyCertified'] is False
                  and updated['updates']['formats'][format_key]['currentListProven'] is False
                  for format_key, name in LIST_FILES.items()), updated['updates']['formats'])

            # Add the new ID through the same visible catalogue control a user uses.
            page.locator('#cardSearch').fill(NEW_NAME)
            page.locator('#cardSearch').locator('xpath=..').get_by_role('button', name='BUSCAR', exact=True).click()
            page.locator('.deck-tab[data-zone="main"]').click()
            page.locator('#catalog .catalog-draggable').filter(has_text=NEW_NAME).locator('.ygo-catalog-add').click()
            page.wait_for_function('()=>deckState.main.some(c=>c.id===99999991)')
            # Hold a real browser request, cancel through the rendered button,
            # then offer the matching body late. It must never become a download.
            before_cancel = read(page)
            stored_before_cancel = native_storage_digest(page)
            cancelled_downloads = []
            cancellation_listener = lambda download: cancelled_downloads.append(download.suggested_filename)
            page.on('download', cancellation_listener)
            transport['application'] = 'cancel-pending'
            page.locator('#ygoUpdatesDownloadApplication').click()
            deadline = time.monotonic() + 15
            while not held_application_routes and time.monotonic() < deadline:
                page.wait_for_timeout(25)
            assert held_application_routes, 'The actual program request must start before cancellation'
            page.locator('#ygoUpdatesCancel').click()
            late_response_rejected = False
            for held in held_application_routes:
                try:
                    fulfill(held, next_html, 'text/html; charset=utf-8')
                except Exception:
                    # An aborted native request may already have lost its route.
                    late_response_rejected = True
            held_application_routes.clear()
            settled(page)
            page.wait_for_timeout(100)
            page.remove_listener('download', cancellation_listener)
            cancelled = read(page)
            check('gui_cancelled_html_request_never_downloads_late_verified_bytes_or_changes_storage',
                  not cancelled_downloads and cancelled['updates']['last']['status'] == 'UPDATE_CANCELLED'
                  and cancelled['updates']['busy'] is False
                  and page.locator('#ygoUpdatesCancel').is_disabled()
                  and not page.locator('#ygoUpdatesDownloadApplication').is_disabled()
                  and 'cancelada' in page.locator('#ygoUpdatesStatus').inner_text().lower()
                  and cancelled['deck'] == before_cancel['deck']
                  and cancelled['catalogue'] == before_cancel['catalogue']
                  and native_storage_digest(page) == stored_before_cancel
                  and cancelled['build'] == build['buildId'] and cancelled['executed'] is False,
                  {'downloads': cancelled_downloads, 'lateResponseRouteUnavailable': late_response_rejected})
            transport['application'] = 'compressed'
            html_url = 'https://raw.githubusercontent.com/socramgns/MODERN/' + FEED_COMMIT + '/Analizador_YuGiOh.html'
            # This is an ordinary read-only fetch, using the browser's actual CORS header filtering.
            compressed_response = page.evaluate('''async url=>{const r=await fetch(url,{cache:'no-store',credentials:'omit'});
              return{type:r.type,encoding:r.headers.get('content-encoding'),length:r.headers.get('content-length'),
                bytes:(await r.arrayBuffer()).byteLength};}''', html_url)
            check('native_browser_filters_gzip_headers_for_a_decoded_cors_response',
                  compressed_response == {'type': 'cors', 'encoding': None,
                                          'length': str(len(gzip.compress(next_html, mtime=0))), 'bytes': len(next_html)}, compressed_response)
            with page.expect_download() as pending:
                page.locator('#ygoUpdatesDownloadApplication').click()
            saved_html = Path(pending.value.path()).read_bytes()
            settled(page)
            html_export = evidence_dir / 'export-release25-synthetic-verified-download.html'
            html_export.write_bytes(saved_html)
            exports.append(str(html_export))
            check('gui_downloads_matching_newer_html_bytes_without_executing_them',
                  saved_html == next_html and sha(saved_html) == feed['htmlSha256']
                  and pending.value.suggested_filename == 'Analizador_YuGiOh.html'
                  and read(page)['executed'] is False and read(page)['build'] == build['buildId'])
            transport['application'] = 'valid'

            with page.expect_download() as pending:
                page.locator('#ygoUpdatesExport').click()
            backup = json.loads(Path(pending.value.path()).read_text())
            backup_path = evidence_dir / 'release25-updates-export.json'
            backup_path.write_bytes(encoded(backup) + b'\n')
            exports.append(str(backup_path))
            exported_formats = {row['format']: row['snapshot'] for row in backup['formats']}
            derived = page.evaluate('''formats=>YGOFormats.validateTraditionalDerivation(
                formats.tcgTraditional,formats.tcg)''', exported_formats)
            check('gui_exports_catalogue_lists_and_settings_with_integrity',
                  backup['schema'] == 'ygo-analyzer-update-backup/v1' and backup['catalogue']['sourceCommit'] == CATALOGUE_COMMIT
                  and len(backup['formats']) == 4 and set(exported_formats) == {'tcg', 'tcgTraditional', 'ocg', 'goat'}
                  and derived['pass'] is True
                  and exported_formats['tcgTraditional']['derivation']['identity'] == exported_formats['tcg']['identity']
                  and backup['settings'] == {'automatic': False}
                  and backup['officialSourceCertified'] is False)
            latest = read(page)
            latest_deck = identities(latest['deck'])
            latest_hash = latest['catalogue']['cardsSha256']
            persisted = native_storage_digest(page)
            check('real_indexeddb_contains_catalogue_four_formats_application_and_settings',
                  persisted['durable'] is True and persisted['database'] == 'YGO_RUNTIME_UPDATES_V1'
                  and {'catalogue', 'formats:tcg', 'formats:tcgTraditional', 'formats:ocg', 'formats:goat', 'application', 'settings'}.issubset(persisted['channels']))

            page.close()
            # A fresh Page has no application globals; only the origin's native storage survives.
            page = new_offline_page(context)
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('response', record_response)
            request_count = len(requests)
            response = page.goto(target, wait_until='domcontentloaded')
            open_analysis_tools(page)
            boot(page)
            restored = read(page)
            check('fresh_native_offline_page_restores_catalogue_before_ui_and_session_hydration',
                  sha(response.body()) == digest and page.evaluate('()=>navigator.onLine') is False
                  and restored['catalogue']['restore']['status'] == 'RUNTIME_RESTORED'
                  and restored['catalogue']['cardsSha256'] == latest_hash
                  and restored['normal']['atk'] == 3100 and restored['added']['id'] == NEW_ID
                  and identities(restored['deck']) == latest_deck and restored['updates']['automatic'] is False
                  and restored['ui']['catalogSha256'] == latest_hash
                  and len(requests) == request_count + 1,
                  {'catalogue': restored['catalogue'], 'panel': page.locator('#ygoUpdatesCatalogue').inner_text()})
            check('offline_panel_displays_last_good_sources_and_preserved_months',
                  'Sin conexión' in page.locator('#ygoUpdatesCatalogue').inner_text()
                  and CATALOGUE_COMMIT in page.locator('#ygoUpdatesDetails').text_content()
                  and latest_hash in page.locator('#ygoUpdatesDetails').text_content()
                  and all(restored['formats'][f]['contentSha256'] == latest['formats'][f]['contentSha256'] for f in LIST_FILES))
            offline = search_updates(page)
            check('offline_search_keeps_last_good_without_making_source_requests',
                  offline['updates']['last']['status'] == 'OFFLINE_USING_LAST_GOOD'
                  and offline['catalogue']['cardsSha256'] == latest_hash and len(requests) == request_count + 1)

            # Open the visible diagnostic disclosure before checking rejection reasons.
            disclosure = page.locator('#ygoUpdates > details')
            if not disclosure.evaluate('(element)=>element.open'):
                disclosure.locator(':scope > summary').click()

            context.set_offline(False)
            _override_chromium_network_state(page, False)
            page.wait_for_function('()=>navigator.onLine===true')
            transport.update(catalogue='broken', lists='future')
            failed = search_updates(page)
            check('incomplete_sqlite_and_future_list_keep_last_good_live_and_persisted_data',
                  failed['updates']['last']['pass'] is False and failed['catalogue']['cardsSha256'] == latest_hash
                  and identities(failed['deck']) == latest_deck
                  and all(failed['formats'][f]['contentSha256'] == latest['formats'][f]['contentSha256'] for f in LIST_FILES)
                  and failed['updates']['formats']['tcg']['lastFailure'] == 'LFLIST_NOT_YET_EFFECTIVE', failed['updates']['last'])
            storage_catalogue_hash = page.evaluate('''async()=>{const r=await YGOUpdateStore.load('catalogue');return r.current.manifest.cardsSha256}''')
            check('failed_catalogue_transport_does_not_replace_the_persisted_snapshot', storage_catalogue_hash == latest_hash)

            for mode, expected in [('hash', 'HTML_DIGEST_MISMATCH'), ('short', 'SIZE_MISMATCH')]:
                transport['application'] = mode
                downloads = []
                listener = lambda download: downloads.append(download.suggested_filename)
                page.on('download', listener)
                page.locator('#ygoUpdatesDownloadApplication').click()
                settled(page)
                page.remove_listener('download', listener)
                state = read(page)
                check('gui_rejects_' + mode + '_html_download_and_preserves_working_copy',
                      not downloads and state['updates']['lastError'] == expected
                      and expected in page.locator('#ygoUpdatesDetails').inner_text()
                      and state['catalogue']['cardsSha256'] == latest_hash and state['build'] == build['buildId']
                      and identities(state['deck']) == latest_deck and state['executed'] is False)

            page.locator('#ygoUpdatesRollbackCatalogue').click()
            settled(page)
            rolled = read(page)
            removed = next(row for row in rolled['deck']['main'] if row['id'] == NEW_ID)
            check('visible_rollback_restores_embedded_catalogue_and_marks_removed_deck_id_unknown',
                  rolled['catalogue']['runtimeActive'] is False and rolled['catalogue']['cardsSha256'] == build['catalogSha256']
                  and rolled['catalogue']['cardCount'] == base['catalogue']['cardCount']
                  and rolled['normal']['atk'] == 3000 and rolled['added'] is None
                  and identities(rolled['deck']) == latest_deck and removed['statsKnown'] is False
                  and removed['metadataEvidenceStatus'] == 'CARD_NOT_IN_ACTIVE_CATALOGUE' and removed['atk'] is None)
            check('successful_catalogue_rollback_clears_the_previous_download_error_in_visible_feedback',
                  rolled['updates']['lastError'] is None
                  and 'restaurad' in page.locator('#ygoUpdatesStatus').inner_text().lower())

            import_backup(page, backup)
            imported = read(page)
            check('gui_restores_valid_backup_and_rehydrates_existing_physical_deck_ids',
                  imported['updates']['last']['status'] == 'BACKUP_RESTORED'
                  and imported['catalogue']['cardsSha256'] == latest_hash and imported['normal']['atk'] == 3100
                  and imported['added']['id'] == NEW_ID and identities(imported['deck']) == latest_deck
                  and next(row for row in imported['deck']['main'] if row['id'] == NEW_ID)['statsKnown'] is True)
            check('successful_backup_restore_has_clear_visible_success_feedback',
                  imported['updates']['lastError'] is None
                  and 'Copia de actualizaciones restaurada' in page.locator('#ygoUpdatesStatus').inner_text())
            before_forgery = native_storage_digest(page)
            forged = copy.deepcopy(backup)
            forged['settings']['automatic'] = True
            import_backup(page, forged)
            check('forged_backup_integrity_rejection_is_atomic_in_native_indexeddb_and_live_state',
                  read(page)['updates']['lastError'] == 'BACKUP_DIGEST_MISMATCH'
                  and 'BACKUP_DIGEST_MISMATCH' in page.locator('#ygoUpdatesDetails').inner_text()
                  and native_storage_digest(page) == before_forgery
                  and read(page)['catalogue']['cardsSha256'] == latest_hash and identities(read(page)['deck']) == latest_deck)
            forged = copy.deepcopy(backup)
            forged['catalogue']['rows'][0][1] = 'FORGED unsigned inner catalogue'
            body = {key: value for key, value in forged.items() if key != 'integrity'}
            forged['integrity']['sha256'] = sha(encoded(body))
            import_backup(page, forged)
            check('resigned_outer_backup_cannot_bypass_inner_catalogue_validation_or_write_partial_channels',
                  native_storage_digest(page) == before_forgery and read(page)['catalogue']['cardsSha256'] == latest_hash
                  and read(page)['updates']['automatic'] is False
                  and read(page)['updates']['lastError'] == 'INVALID_RUNTIME_CATALOGUE')

            check('controlled_fetches_use_exact_immutable_paths_with_cors_and_length_receipts',
                  all(row['method'] == 'GET' and row['transportBytes'] == int(row['declaredLength']) for row in requests)
                  and all(row['status'] == 200 and row['cors'] == '*' and row['length'] is not None for row in responses)
                  and any(row['encoding'] == 'gzip' and row['exposedHeaders'] is None for row in responses)
                  and all(any(row['url'].endswith('/' + CATALOGUE_COMMIT + '/' + file) for row in requests) for file in FILES)
                  and not any('sql-wasm' in value or value.endswith('.wasm') for value in blocked)
                  and not any(('raw.githubusercontent.com' in value or 'api.github.com' in value)
                              and value != OPTIONAL_ARCHETYPE_MAP for value in blocked),
                  {'blockedUrls': blocked, 'badRequests': [row for row in requests if row['method'] != 'GET' or row['transportBytes'] != int(row['declaredLength'])],
                   'badResponseHeaders': [row for row in responses if row['status'] != 200 or row['cors'] != '*' or row['length'] is None]})
            check('r25_gui_has_no_javascript_page_errors_and_never_executes_downloaded_html', not errors and read(page)['executed'] is False, errors)
        except Exception as error:
            details['failure'] = {'type': type(error).__name__, 'message': str(error),
                                  'traceback': traceback.format_exc(), 'pageErrors': errors,
                                  'causalStatus': page.locator('#ygoCausalStatus').text_content() if page.locator('#ygoCausalStatus').count() else None,
                                  'advancedStatus': page.locator('#ygoAdvancedStatus').text_content() if page.locator('#ygoAdvancedStatus').count() else None,
                                  'panel': page.locator('#ygoUpdatesStatus').text_content() if page.locator('#ygoUpdatesStatus').count() else None}
            if not checks or checks[-1]['pass']:
                checks.append({'name': 'r25_gui_flow_completes', 'pass': False})
            print('release25_gui_flow', type(error).__name__ + ':', str(error), flush=True)
            try:
                failure = evidence_dir / ('export-release25-gui-failure-' + build['buildId'][:12] + '-' + str(time.monotonic_ns()) + '.png')
                page.screenshot(path=str(failure), full_page=False)
                exports.append(str(failure))
            except Exception:
                pass
        finally:
            context.close()
            browser.close()

    unchanged = sha(artifact.read_bytes()) == digest and sha((ROOT / 'tests/browser_offline.py').read_bytes()) == helper_digest
    checks.append({'name': 'delivered_html_and_r24_native_offline_helper_remain_unchanged', 'pass': unchanged})
    return {'schema': 'ygo-release25-browser/v1', 'pass': all(row['pass'] for row in checks),
            'buildId': build['buildId'], 'htmlSha256': digest, 'artifactMode': 'DELIVERED_BYTES',
            'sourceInjection': False, 'servedBytesSha256': digest,
            'browser': {'engine': 'chromium', 'engineVersion': version},
            'nativeOfflineHelperSha256': helper_digest, 'checks': checks, 'details': details,
            'controlledTransport': True, 'sourceRequests': requests, 'responseHeaders': responses,
            'externalRequestsBlocked': len(blocked), 'externalRequestsBlockedUrls': blocked, 'exports': exports,
            'fixtures': {'syntheticSourceCommit': CATALOGUE_COMMIT, 'pinnedOriginalCommit': PINNED,
                         'sqliteMutation': {'changedNormalId': NORMAL_ID, 'atk': 3100, 'newPasscode': NEW_ID},
                         'lflistsReceipt': list_receipt, 'syntheticApplicationRevision': feed['revision'],
                         'compressedResponseScope': 'NATIVE_CORS_FILTERED_DECODED_RESPONSE_FIXTURE'},
            'limitations': ['Transport routes are controlled fixtures, not live public CORS or current-source evidence.',
                'The gzip fixture models the decoded interception stage and real CORS header filtering; it does not prove gzip wire decompression.',
                'The copied primary CDB, fixture commit and newer HTML are explicitly synthetic.',
                'LFLists bytes were observed on 2026-11-22; monthly headers establish no exact effective day.',
                'Native browser storage and offline controls do not prove physical-device or file-navigation use.',
                'Technical data updates do not implement new effects or certify official identity, legality or competitive scores.']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/release25-browser-results.json')
    parser.add_argument('--evidence-dir', type=Path)
    parser.add_argument('--fixtures-dir', type=Path)
    parser.add_argument('--catalog-dir', type=Path)
    args = parser.parse_args()
    started = time.monotonic()
    result = run(args.url, args.evidence_dir, args.fixtures_dir, args.catalog_dir)
    result['elapsedSeconds'] = round(time.monotonic() - started, 2)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': result['pass'], 'checks': len(result['checks']),
                      'failed': [row['name'] for row in result['checks'] if not row['pass']],
                      'artifactMode': result['artifactMode']}, ensure_ascii=False))
    raise SystemExit(0 if result['pass'] else 1)

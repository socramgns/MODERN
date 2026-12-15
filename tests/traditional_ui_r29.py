#!/usr/bin/env python3
"""Exercise the Traditional opt-in against the unmodified delivered HTML.

The snapshots, pool and deck in this test are synthetic transport fixtures.
Real browser IndexedDB and two shared-origin tabs exercise the stale-context
failure and subsequent keyboard opt-in. No application or browser API is
replaced. HTTP boot finishes before native disconnection; this is not a local
file, physical-device, live-provider or assistive-technology acceptance test.
"""
import argparse
import functools
import hashlib
import json
import os
import shutil
import threading
import time
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_offline import _override_chromium_network_state
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def fixture():
    rows = json.loads((ROOT / 'src/data/cards.json').read_text())
    normals, fusions, seen = [], [], set()
    for row in rows:
        bits, family = int(row[3]), int(row[13] or row[0])
        if row[6] != 'cards.cdb' or not int(row[12]) & 2 or family in seen:
            continue
        if bits & 17 == 17 and not bits & (0x4000 | 0x1000000 | 0x40 | 0x2000 | 0x800000 | 0x4000000) and len(normals) < 15:
            normals.append(row[0]); seen.add(family)
        elif bits & 0x40 and len(fusions) < 2:
            fusions.append(row[0]); seen.add(family)
    assert len(normals) == 15 and len(fusions) == 2
    return {
        'schema': 'ygo-format-deck/v1', 'name': 'SYNTHETIC R29 Traditional context preservation',
        'fmt': 'TCG Traditional', 'date': '2026-12-01',
        'formatContext': {'format': 'tcgTraditional', 'asOfDate': '2026-12-01'},
        'deckState': {
            'main': [{'id': card, 'qty': 3 if index < 13 else 1} for index, card in enumerate(normals[:14])],
            'extra': [{'id': card, 'qty': 1} for card in fusions],
            'side': [{'id': normals[14], 'qty': 2}], 'skills': [],
        },
    }


def ready(page):
    page.wait_for_function('''window.YGOUIState?.last && window.YGOFormats &&
        document.getElementById('ygoFormatTraditionalFollow')''', timeout=60000)
    return page.evaluate('''async()=>{
        await YGOUIState.ready; await YGOFormatEditor.ready; await YGOFormats.ready;
        await YGOFormatPools.ready; await YGOUpdates.ready;
        const configured=await YGOUpdates.configure({automatic:false});
        if(!configured.pass)throw Error(configured.status);
        return YGO_BUILD_MANIFEST;
    }''')


def run_engine(browser, engine, url, build):
    checks, details, errors, blocked = [], {}, [], []
    record = {'engine': engine, 'engineVersion': browser.version, 'checks': checks, 'details': details,
              'status': 'FAILED', 'pass': False}

    def check(name, passed, detail=None):
        checks.append({'name': name, 'pass': bool(passed)})
        if detail is not None:
            details[name] = detail
        print(engine, name, 'PASS' if passed else 'FAIL', flush=True)
        assert passed, name

    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
    pages = []

    def routes(route):
        if route.request.url == url:
            route.continue_()
        else:
            blocked.append(route.request.url)
            route.abort()

    context.route('**/*', routes)

    def native_offline(value):
        context.set_offline(value)
        if engine == 'chromium':
            for entry in pages:
                if not entry.is_closed():
                    _override_chromium_network_state(entry, value)

    def load(page, reload=False):
        # Allow this exact local HTTP document while every foreign route is
        # blocked. Native offline Blob/File decoding is a separate limitation.
        native_offline(False)
        response = page.reload(wait_until='domcontentloaded') if reload else page.goto(url, wait_until='domcontentloaded')
        assert response and hashlib.sha256(response.body()).hexdigest() == build['htmlSha256']
        delivered = ready(page)
        open_analysis_tools(page)
        assert delivered['buildId'] == build['buildId']
        native_offline(True)
        assert page.evaluate('()=>navigator.onLine') is False

    def state(page):
        return page.evaluate('''async()=>({deck:YGOFormatEditor.export(),
            parent:YGOFormats.getSnapshot('tcg'),child:YGOFormats.getSnapshot('tcgTraditional'),
            parentSlot:await YGOUpdateStore.load('formats:tcg'),
            childSlot:await YGOUpdateStore.load('formats:tcgTraditional')})''')

    page = context.new_page(); pages.append(page)
    page.on('pageerror', lambda error: errors.append(str(error)))
    try:
        load(page)
        check('delivered_bytes_boot_then_native_disconnection', page.evaluate('()=>navigator.onLine') is False)
        check('traditional_panel_hidden_in_tcg', page.locator('#ygoFormatTraditional').is_hidden())
        button_label = page.locator('.fmt').evaluate_all('''nodes=>nodes.find(n=>YGOFormats.keyOf(n.dataset.f)==='tcgTraditional')?.dataset.f''')
        assert button_label, 'Traditional format selector missing'
        page.locator('.fmt').filter(has_text=button_label).first.click()
        page.wait_for_function('!document.getElementById("ygoFormatTraditional").hidden')
        check('default_derived_traditional_already_linked_and_explained',
              page.locator('#ygoFormatTraditionalFollow').is_disabled()
              and 'sigue la versión TCG activa' in page.locator('#ygoFormatTraditionalStatus').inner_text()
              and 'ya está activa' in page.locator('#ygoFormatTraditionalHelp').inner_text())
        panel = page.locator('#ygoFormatTraditional').evaluate(r'''element=>({role:element.getAttribute('role'),
            label:element.getAttribute('aria-label'),live:document.getElementById('ygoFormatTraditionalStatus').getAttribute('aria-live'),
            describedBy:document.getElementById('ygoFormatTraditionalFollow').getAttribute('aria-describedby'),
            descriptions:[...document.getElementById('ygoFormatTraditionalFollow').getAttribute('aria-describedby').split(/\s+/)]
                .map(id=>document.getElementById(id)?.textContent?.trim()||'')})''')
        check('panel_has_group_live_status_and_disabled_explanation', panel['role'] == 'group'
              and bool(panel['label']) and panel['live'] == 'polite'
              and 'ygoFormatTraditionalHelp' in panel['describedBy'].split()
              and all(panel['descriptions']), panel)

        installed = page.evaluate('''async()=>{
            const value=YGOFormats.getSnapshot('tcgTraditional');
            delete value.derivation;delete value.identity;delete value.checkedAt;
            value.version='SYNTHETIC-R29-standalone';value.effectiveDate='2026-01-01';
            value.effectiveMonth='2026-01';value.datePrecision='DAY';
            value.source='https://example.org/synthetic-r29-standalone';
            return await YGOFormats.installSnapshot('tcgTraditional',value);
        }''')
        check('explicit_standalone_enables_opt_in_without_auto_follow', installed['pass']
              and page.locator('#ygoFormatTraditionalFollow').is_enabled()
              and 'independiente' in page.locator('#ygoFormatTraditionalStatus').inner_text(), installed)

        deck = page.evaluate('''async value=>{
            const snapshot=YGOFormats.getSnapshot('tcgTraditional');
            snapshot.version='SYNTHETIC-R29-explicit-baraja';delete snapshot.identity;
            const checked=YGOFormats.validateSnapshot('tcgTraditional',snapshot);
            if(!checked.pass)throw Error(JSON.stringify(checked.issues));
            value.formatContext.snapshot=checked.snapshot;
            const pool={format:'tcgTraditional',version:'SYNTHETIC-R29-pool',effectiveDate:'2026-01-01',
                source:'https://example.org/synthetic-r29-pool',complete:true,
                ids:[...new Set(Object.values(value.deckState).flat().map(row=>row.id))]};
            const preview=await YGOFormatPools.preview(pool,{format:'tcgTraditional',context:value.formatContext});
            if(!preview.pass)throw Error(preview.status);
            value.formatContext.poolSnapshot={...pool,contentSha256:preview.summary.contentSha256};
            return value;
        }''', fixture())
        # Selected-file reading completes online with foreign requests blocked;
        # the follow operation itself is exercised natively disconnected.
        native_offline(False)
        page.locator('#ygoFormatFile').set_input_files({'name': 'synthetic-r29-deck.json',
            'mimeType': 'application/json', 'buffer': json.dumps(deck, ensure_ascii=False).encode()})
        page.wait_for_function('name=>YGOFormatEditor.export().name===name', arg=deck['name'])
        native_offline(True)
        original = state(page)
        check('ui_import_preserves_explicit_snapshot_pool_date_and_all_zones',
              original['deck']['deckState'] == deck['deckState']
              and original['deck']['formatContext'] == deck['formatContext']
              and original['deck']['date'] == deck['date'])
        saved = page.evaluate('()=>YGOUIState.saveSession()')
        check('context_and_deck_saved_before_stale_tab_test', saved['saved'])

        sibling = context.new_page(); pages.append(sibling)
        sibling.on('pageerror', lambda error: errors.append(str(error)))
        load(sibling)
        competing = sibling.evaluate('''async()=>{
            const value=YGOFormats.getSnapshot('tcg');delete value.identity;delete value.checkedAt;
            value.version='SYNTHETIC-R29-competing-parent';value.effectiveDate='2026-01-02';
            value.effectiveMonth='2026-01';value.datePrecision='DAY';
            value.source='https://example.org/synthetic-r29-competing-parent';
            return await YGOFormats.installSnapshot('tcg',value);
        }''')
        check('real_second_tab_installs_new_parent_without_rebinding_standalone', competing['pass']
              and sibling.evaluate('()=>YGOFormats.getSnapshot("tcgTraditional").version') == 'SYNTHETIC-R29-standalone')
        page.locator('#ygoFormatTraditionalFollow').click()
        page.wait_for_function('document.getElementById("ygoFormatEditorStatus").textContent.startsWith("No completado:")')
        failed = state(page)
        check('stale_tab_follow_failure_preserves_newer_durable_state_and_exact_deck',
              failed['deck'] == original['deck'] and failed['parent'] == original['parent']
              and failed['child'] == original['child']
              and failed['parentSlot']['current']['version'] == 'SYNTHETIC-R29-competing-parent'
              and failed['childSlot']['current'] == original['childSlot']['current']
              and page.locator('#ygoFormatTraditionalFollow').is_enabled(),
              page.locator('#ygoFormatEditorStatus').inner_text())
        sibling.close()

        load(page, reload=True)
        before_follow = state(page)
        check('reload_uses_new_parent_but_retains_standalone_and_declared_deck_context',
              before_follow['parent']['version'] == 'SYNTHETIC-R29-competing-parent'
              and before_follow['child']['version'] == 'SYNTHETIC-R29-standalone'
              and before_follow['deck'] == original['deck']
              and page.locator('#ygoFormatTraditionalFollow').is_enabled())
        page.evaluate('''()=>{
            window.__R29_EVENT_CHECKS=[];window.__R29_BUSY_STATES=[];
            const control=document.getElementById('ygoFormatTraditionalFollow');
            window.__R29_OBSERVER=new MutationObserver(()=>__R29_BUSY_STATES.push({
                disabled:control.disabled,help:document.getElementById('ygoFormatTraditionalHelp').textContent}));
            __R29_OBSERVER.observe(control,{attributes:true,attributeFilter:['disabled']});
            window.addEventListener('ygo-format-snapshot-updated',event=>{
                const parent=YGOFormats.getSnapshot('tcg'),child=YGOFormats.getSnapshot('tcgTraditional');
                const live=YGOFormats.validateTraditionalDerivation(child,parent).pass;
                __R29_EVENT_CHECKS.push(Promise.all([YGOUpdateStore.load('formats:tcg'),YGOUpdateStore.load('formats:tcgTraditional')])
                    .then(([p,c])=>({format:event.detail?.format,live,
                        durable:p.current?.identity===parent.identity&&c.current?.identity===child.identity})));
            });
        }''')
        page.locator('#ygoFormatTraditionalFollow').focus()
        page.keyboard.press('Enter')
        page.wait_for_function('document.getElementById("ygoFormatEditorStatus").textContent.startsWith("La lista guardada de Traditional quedó vinculada")')
        followed = state(page)
        events = page.evaluate('async()=>await Promise.all(__R29_EVENT_CHECKS)')
        busy = page.evaluate('()=>{__R29_OBSERVER.disconnect();return __R29_BUSY_STATES;}')
        check('keyboard_opt_in_publishes_coherent_pair_before_each_event', len(events) == 2
              and all(row['live'] and row['durable'] for row in events), events)
        check('follow_does_not_replace_explicit_deck_snapshot_pool_dates_or_cards',
              followed['deck'] == before_follow['deck'] and followed['child']['derivation']['identity'] == followed['parent']['identity']
              and followed['child']['identity'] != followed['deck']['formatContext']['snapshot']['identity'])
        check('follow_preserves_parent_history_and_retains_standalone_child_for_rollback',
              followed['parentSlot']['previous'] == before_follow['parentSlot']['previous']
              and followed['childSlot']['previous'] == before_follow['child'])
        check('busy_control_disabled_with_reason_then_linked_control_disabled',
              any(row['disabled'] and 'termine la operación' in row['help'] for row in busy)
              and page.locator('#ygoFormatTraditionalFollow').is_disabled(), busy)
        check('visible_success_explains_preserved_declared_context',
              'lista declarada de esta baraja conserva su selección' in page.locator('#ygoFormatEditorStatus').inner_text()
              and 'selección se conserva' in page.locator('#ygoFormatTraditionalStatus').inner_text())
        page.evaluate('()=>YGOUIState.saveSession()')
        load(page, reload=True)
        reloaded = state(page)
        check('native_reload_retains_linked_durable_pair_and_exact_declared_deck',
              reloaded['deck'] == original['deck'] and reloaded['parent']['identity'] == followed['parent']['identity']
              and reloaded['child']['identity'] == followed['child']['identity']
              and page.locator('#ygoFormatTraditionalFollow').is_disabled())
        page.set_viewport_size({'width': 320, 'height': 760})
        reflow = page.locator('#ygoFormatTraditional').evaluate('''element=>({client:element.clientWidth,
            scroll:element.scrollWidth,right:element.getBoundingClientRect().right,viewport:innerWidth})''')
        check('traditional_panel_reflows_at_320_css_pixels', reflow['scroll'] <= reflow['client'] + 1
              and reflow['right'] <= reflow['viewport'] + 1, reflow)
        check('no_uncaught_page_errors', not errors, errors)
        record.update({'status': 'VERIFIED', 'pass': True})
    except Exception:
        record['error'] = traceback.format_exc()
        record['pageErrors'] = errors
    finally:
        record['externalRequestsBlocked'] = len(blocked)
        context.close()
    return record


def run(url, engines, require_all):
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    artifact = (ROOT / build['output']).read_bytes()
    assert hashlib.sha256(artifact).hexdigest() == build['htmlSha256']
    records = []
    with sync_playwright() as runtime:
        for engine in engines:
            launcher = getattr(runtime, engine)
            executable = ((os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome'))
                          if engine == 'chromium' else launcher.executable_path)
            if not executable or not Path(executable).exists():
                records.append({'engine': engine, 'status': 'UNAVAILABLE', 'pass': None, 'checks': []})
                continue
            browser = None
            try:
                options = {'headless': True, 'executable_path': executable}
                if engine == 'chromium':
                    options['args'] = ['--no-sandbox']
                browser = launcher.launch(**options)
                records.append(run_engine(browser, engine, url, build))
            except Exception:
                records.append({'engine': engine, 'status': 'FAILED', 'pass': False, 'checks': [], 'error': traceback.format_exc()})
            finally:
                if browser:
                    browser.close()
    executed = [row for row in records if row['pass'] is not None]
    unavailable = [row['engine'] for row in records if row['pass'] is None]
    return {'schema': 'ygo-traditional-ui-r29/v1', 'buildId': build['buildId'],
            'htmlSha256': build['htmlSha256'], 'htmlBytes': len(artifact), 'artifactMode': 'DELIVERED_BYTES',
            'scope': 'SYNTHETIC_FORMATS_REAL_NATIVE_INDEXEDDB_TWO_TABS_KEYBOARD_OPT_IN',
            'transport': 'LOCAL_HTTP_BOOT_THEN_NATIVE_OFFLINE_FOREIGN_ROUTES_BLOCKED',
            'pass': bool(executed) and all(row['pass'] for row in executed) and (not require_all or not unavailable),
            'complete': bool(executed) and not unavailable and all(row['pass'] for row in executed),
            'executedEngines': [row['engine'] for row in executed], 'pendingEngines': unavailable, 'browsers': records,
            'limitations': ['No official pool, regulation or current-list authentication.',
                            'No application or browser APIs replaced; snapshots are explicit synthetic declarations.',
                            'HTTP boot and selected-file reading finish before native disconnection; no file-origin/offline-Blob acceptance.',
                            'Keyboard automation and ARIA assertions do not prove real assistive-technology or physical-device use.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url')
    parser.add_argument('--engines', nargs='+', choices=['chromium', 'firefox', 'webkit'], default=['chromium'])
    parser.add_argument('--require-all', action='store_true')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/traditional-ui-r29-results.json')
    args = parser.parse_args(); server = None
    try:
        url = args.url
        if not url:
            server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT / 'dist')))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
            url = f'http://127.0.0.1:{server.server_port}/{Path(build["output"]).name}'
        started = time.monotonic(); report = run(url, args.engines, args.require_all)
        report['elapsedSeconds'] = round(time.monotonic() - started, 2)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        print(json.dumps({'pass': report['pass'], 'complete': report['complete'],
                          'executedEngines': report['executedEngines'], 'pendingEngines': report['pendingEngines'],
                          'checks': sum(len(row['checks']) for row in report['browsers']),
                          'seconds': report['elapsedSeconds'], 'output': str(args.output)}, ensure_ascii=False), flush=True)
        return 0 if report['pass'] else 1
    finally:
        if server:
            server.shutdown(); server.server_close()


if __name__ == '__main__':
    raise SystemExit(main())

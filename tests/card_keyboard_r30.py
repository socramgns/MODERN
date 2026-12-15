#!/usr/bin/env python3
"""Native HTTP checks for the legacy catalogue and visual deck keyboard flow.

Only click observations are added; no application source, click handler or
engine result is replaced. This is automated desktop keyboard evidence, not a
screen-reader or physical-device evaluation.
"""
import argparse
import functools
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import threading
import time

from playwright.sync_api import sync_playwright

from format_pools_browser import fixtures
from traditional_ui_r29 import ready
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def run(url):
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    artifact = ROOT / build['output']
    digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
    assert digest == build['htmlSha256']
    checks, errors, blocked = [], [], []

    def check(name, passed):
        checks.append({'name': name, 'pass': bool(passed)})
        print(name, 'PASS' if passed else 'FAIL', flush=True)
        if not passed:
            print(json.dumps({'pageErrors': errors}, ensure_ascii=False), flush=True)
        assert passed, name

    with sync_playwright() as runtime:
        executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        browser = runtime.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'])
        try:
            context = browser.new_context(viewport={'width': 1440, 'height': 1000})
            context.route('**/*', lambda route: route.continue_() if route.request.url == url else (blocked.append(route.request.url), route.abort())[-1])
            page = context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            response = page.goto(url, wait_until='domcontentloaded')
            current = ready(page)
            open_analysis_tools(page)
            check('real_http_document_matches_delivered_hash_and_build', response is not None
                  and response.status == 200 and hashlib.sha256(response.body()).hexdigest() == digest
                  and current['buildId'] == build['buildId'])
            deck = fixtures()[0]
            deck['name'] = 'SYNTHETIC R30 card keyboard flow'
            page.locator('#ygoFormatFile').set_input_files({'name': 'synthetic-keyboard-deck.json',
                'mimeType': 'application/json', 'buffer': json.dumps(deck).encode()})
            page.wait_for_function('name=>YGOFormatEditor.export().name===name', arg=deck['name'])
            page.wait_for_function('document.querySelector("#deckList .visual-card-wrap[role=button]")')
            page.locator('#cardSearch').fill('Aleister the Invoker')
            page.locator('#cardSearch').locator('..').get_by_role('button', name='BUSCAR', exact=True).click()
            detail = page.locator('#catalog .card-info').first
            name = detail.locator('.card-name').inner_text()
            page.wait_for_function('name=>document.querySelector("#catalog .card-info")?.getAttribute("aria-label")==="Ver detalles de "+name', arg=name)
            add = page.locator('#catalog .ygo-catalog-add').first
            check('catalogue_details_and_add_buttons_have_distinct_card_names',
                  name == 'Aleister the Invoker'
                  and detail.get_attribute('role') == 'button'
                  and detail.get_attribute('tabindex') == '0'
                  and detail.get_attribute('aria-controls') == 'selectedCardDetail'
                  and add.get_attribute('aria-label') == 'Añadir '+name+' a la zona activa')
            baseline = page.evaluate('()=>JSON.stringify(YGOFormatEditor.export())')
            page.evaluate('''()=>{
              window.__r30CardClicks=[];
              document.addEventListener('click',event=>{
                const card=event.target.closest?.('#catalog .card-info,#catalog .ygo-catalog-add,#deckList .visual-card-wrap,#dbResults .db-card,#comboDeckCards .combo-card');
                if(card)__r30CardClicks.push({kind:card.className,label:card.getAttribute('aria-label')});
              },true);
            }''')

            def activate_once(locator, key):
                locator.focus()
                page.wait_for_timeout(100)
                before = page.evaluate('()=>({clicks:__r30CardClicks.length,y:scrollY})')
                page.keyboard.press(key)
                page.wait_for_timeout(120)
                after = page.evaluate('()=>({clicks:__r30CardClicks.length,y:scrollY})')
                assert after['clicks'] == before['clicks']+1, (key, before, after)
                if key == 'Space':
                    assert abs(after['y']-before['y']) <= 1, (before, after)

            activate_once(detail, 'Enter')
            check('catalogue_details_open_with_enter_without_changing_deck', name in page.locator('#selectedCardDetail').inner_text()
                  and page.evaluate('()=>JSON.stringify(YGOFormatEditor.export())') == baseline)
            activate_once(detail, 'Space')
            check('catalogue_space_activates_once_without_page_scroll', page.evaluate('()=>JSON.stringify(YGOFormatEditor.export())') == baseline)

            visual = page.locator('#deckList .visual-card-wrap').first
            visual_name = visual.get_attribute('aria-label').removeprefix('Ver detalles de ')
            check('visual_deck_card_exposes_named_keyboard_control', visual.get_attribute('role') == 'button'
                  and visual.get_attribute('tabindex') == '0'
                  and visual.get_attribute('aria-controls') == 'selectedCardDetail' and bool(visual_name))
            activate_once(visual, 'Enter')
            check('visual_deck_enter_opens_details_without_mutating_deck', visual_name in page.locator('#selectedCardDetail').inner_text()
                  and page.evaluate('()=>JSON.stringify(YGOFormatEditor.export())') == baseline)
            activate_once(visual, 'Space')
            check('visual_deck_space_activates_once_without_page_scroll', page.evaluate('()=>JSON.stringify(YGOFormatEditor.export())') == baseline)

            # A held key must not repeat the custom role-button activation.
            visual.focus()
            before = page.evaluate('()=>__r30CardClicks.length')
            page.keyboard.down('Space'); page.keyboard.down('Space'); page.keyboard.up('Space')
            page.wait_for_timeout(120)
            check('held_space_does_not_repeat_custom_card_activation', page.evaluate('()=>__r30CardClicks.length') == before+1)

            page.locator('#dbSearch').fill('Blue-Eyes White Dragon')
            page.wait_for_function('()=>[...document.querySelectorAll("#dbResults .db-card")].length>0&&[...document.querySelectorAll("#dbResults .db-card")].every(el=>el.textContent.toLowerCase().includes("blue-eyes white dragon"))')
            check('database_search_input_filters_without_javascript_errors', not errors)
            db = page.locator('#dbResults .db-card').first
            db_name = db.locator('.db-card-name').inner_text()
            activate_once(db, 'Space')
            check('database_space_uses_existing_click_once_without_scroll', db_name in page.locator('#selectedCardDetail').inner_text()
                  and page.evaluate('()=>JSON.stringify(YGOFormatEditor.export())') == baseline)

            # Native button activation still adds exactly one copy. Re-rendered
            # controls receive their names again through the normal observer.
            count = page.evaluate('()=>YGOFormatEditor.export().deckState.main.reduce((n,c)=>n+c.qty,0)')
            add.focus(); page.keyboard.press('Enter')
            page.wait_for_function('count=>YGOFormatEditor.export().deckState.main.reduce((n,c)=>n+c.qty,0)===count+1', arg=count)
            page.wait_for_function('document.querySelector("#catalog .ygo-catalog-add")?.getAttribute("aria-label")?.startsWith("Añadir ")')
            check('native_catalogue_add_enter_adds_exactly_one_copy_after_rerender',
                  page.evaluate('()=>YGOFormatEditor.export().deckState.main.reduce((n,c)=>n+c.qty,0)') == count+1
                  and page.locator('#catalog .ygo-catalog-add').first.get_attribute('aria-label') == 'Añadir '+name+' a la zona activa')
            check('catalogue_add_restores_focus_to_the_same_named_control',
                  page.locator('#catalog .ygo-catalog-add').first.evaluate('(el)=>document.activeElement===el'))
            page.keyboard.press('Enter')
            page.wait_for_function('count=>YGOFormatEditor.export().deckState.main.reduce((n,c)=>n+c.qty,0)===count+2', arg=count)
            check('repeated_enter_adds_one_more_copy_and_retains_focus',
                  page.locator('#catalog .ygo-catalog-add').first.evaluate('(el)=>document.activeElement===el'))
            page.evaluate('''()=>document.addEventListener('click',event=>{
              if(event.target.closest?.('#catalog .ygo-catalog-add'))document.getElementById('name').focus();
            },{capture:true,once:true})''')
            page.keyboard.press('Enter')
            page.wait_for_function('count=>YGOFormatEditor.export().deckState.main.reduce((n,c)=>n+c.qty,0)===count+3', arg=count)
            check('catalogue_completion_keeps_focus_deliberately_moved_elsewhere', page.evaluate('()=>document.activeElement.id==="name"'))
            check('keyboard_flow_has_no_javascript_page_errors', not errors)
            engine_version = browser.version
            context.close()
        finally:
            browser.close()
    check('delivered_artifact_unchanged_by_keyboard_checks', hashlib.sha256(artifact.read_bytes()).hexdigest() == digest)
    return {'schema': 'ygo-card-keyboard-r30/v1', 'pass': all(row['pass'] for row in checks),
            'buildId': build['buildId'], 'htmlSha256': digest, 'checks': checks,
            'engine': 'chromium', 'engineVersion': engine_version, 'artifactMode': 'NATIVE_HTTP_DELIVERED_BYTES',
            'sourceInjection': False, 'clickObservationOnly': True, 'externalRequestsBlocked': blocked,
            'pageErrors': errors, 'assistiveTechnologyTested': False, 'physicalDevicesTested': False,
            'scope': 'AUTOMATED_DESKTOP_KEYBOARD_CATALOGUE_AND_VISUAL_DECK_CONTROLS',
            'limitations': ['No real screen reader or physical device was used; C30/C31 remain pending.']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/card-keyboard-r30-results.json')
    args = parser.parse_args()
    server = None
    if not args.url:
        server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT / 'dist')))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
        args.url = f'http://127.0.0.1:{server.server_port}/{Path(build["output"]).name}'
    try:
        report = run(args.url)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
        print(json.dumps({'pass': report['pass'], 'checks': len(report['checks']), 'output': str(args.output)}))
        raise SystemExit(0 if report['pass'] else 1)
    finally:
        if server:
            server.shutdown(); server.server_close()

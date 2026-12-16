#!/usr/bin/env python3
"""Delivered-byte keyboard/DOM checks for the updates panel over private HTTP.

Remote requests are controlled transport failures. Native offline state is set
through Chromium CDP. This is no screen-reader or physical-device witness.
"""
import argparse
import asyncio
import functools
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import threading
import time
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


async def run(url=None):
    started = time.monotonic()
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    document = (ROOT / build['output']).read_bytes()
    digest = hashlib.sha256(document).hexdigest()
    assert digest == build['htmlSha256']
    server = None
    if url is None:
        server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(
            QuietHandler, directory=str((ROOT / build['output']).parent)))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/{Path(build["output"]).name}'
    origin = urlsplit(url).netloc
    checks, details, errors, remote_requests = [], {}, [], []
    report = {'schema': 'ygo-updates-accessibility-r26/v1', 'buildId': build['buildId'],
              'htmlSha256': digest, 'sourceInjection': False, 'transport': 'PRIVATE_HTTP',
              'deviceKind': 'REMOTE_VIRTUAL', 'physicalDevicesTested': False,
              'assistiveTechnologyTested': False, 'completeAccessibilityCertified': False,
              'checks': checks, 'details': details, 'pageErrors': errors}

    def check(name, passed, detail=None):
        checks.append({'name': name, 'pass': bool(passed)})
        if detail is not None:
            details[name] = detail
        print(name, 'PASS' if passed else 'FAIL', flush=True)
        assert passed, name

    try:
        async with async_playwright() as runtime:
            browser = await runtime.chromium.launch(
                executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'),
                headless=True, args=['--no-sandbox'])
            report['browserVersion'] = browser.version
            context = await browser.new_context(viewport={'width': 1440, 'height': 1000},
                                                accept_downloads=True)
            release_remote, remote_started = asyncio.Event(), asyncio.Event()
            delayed = False

            async def route_request(route):
                if urlsplit(route.request.url).netloc == origin:
                    await route.continue_()
                    return
                remote_requests.append(route.request.url)
                if delayed:
                    remote_started.set()
                    await release_remote.wait()
                await route.abort('failed')

            await context.route('**/*', route_request)
            page = await context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            response = await page.goto(url, wait_until='domcontentloaded')
            await page.wait_for_function('()=>window.YGOUpdates?.status().ready&&window.YGOAccessibility&&document.getElementById("ygoUpdates")', timeout=60000)
            configured = await page.evaluate('()=>YGOUpdates.configure({automatic:false})')
            check('exact_delivered_html_ready_with_automatic_fixture_checks_disabled',
                  response.status == 200 and hashlib.sha256(await response.body()).hexdigest() == digest
                  and configured['pass'] is True
                  and await page.evaluate('()=>YGO_BUILD_MANIFEST.buildId') == build['buildId'])
            # Additional controls are exposed through the actual options button.
            # Disabled-reason text is intentionally visible only in open tools.
            tools_button = page.locator('#ygoToolsToggle')
            if await tools_button.count() and await tools_button.get_attribute('aria-expanded') != 'true':
                await tools_button.click()
            await page.wait_for_function('()=>document.getElementById("ygoUpdates").dataset.ygoAccessibleRegion==="true"&&document.getElementById("ygoUpdatesCancel").getAttribute("aria-describedby")')
            initial = await page.evaluate('''()=>{
              const host=document.getElementById('ygoUpdates');
              return {audit:YGOAccessibility.audit(),status:Object.fromEntries(['role','aria-live','aria-atomic'].map(k=>[k,document.getElementById('ygoUpdatesStatus').getAttribute(k)])),
                disabled:[...host.querySelectorAll('button:disabled')].map(el=>({id:el.id,described:(el.getAttribute('aria-describedby')||'').split(/\\s+/).filter(Boolean).map(id=>({id,text:document.getElementById(id)?.textContent,visible:!!document.getElementById(id)?.getClientRects().length}))}))};}''')
            check('updates_controls_are_registered_named_and_have_valid_references',
                  initial['audit']['pass'] and initial['audit']['controlsChecked'] >= 20, initial['audit'])
            check('disabled_controls_explain_unavailability_visibly',
                  len(initial['disabled']) >= 3 and all(any(row['text'] and row['visible'] for row in control['described']) for control in initial['disabled']), initial['disabled'])
            check('updates_announcements_are_atomic_polite_status',
                  initial['status'] == {'role': 'status', 'aria-live': 'polite', 'aria-atomic': 'true'})
            check('backup_scope_identifies_separate_deck_and_pool_exports',
                  'pools' in await page.locator('#ygoUpdatesBackupScope').inner_text()
                  and 'ygoUpdatesBackupScope' in (await page.locator('#ygoUpdatesImport').get_attribute('aria-describedby')).split())
            delayed = True
            await page.locator('#ygoUpdatesCheck').focus()
            await page.keyboard.press('Enter')
            await asyncio.wait_for(remote_started.wait(), timeout=15)
            await page.wait_for_function('()=>YGOUpdates.isBusy&&document.activeElement.id==="ygoUpdatesCancel"')
            check('starting_a_check_moves_focus_to_enabled_cancel',
                  not await page.locator('#ygoUpdatesCancel').is_disabled()
                  and await page.locator('#ygoUpdatesCheck').is_disabled())
            await page.keyboard.press('Enter')
            release_remote.set()
            await page.wait_for_function('()=>!YGOUpdates.isBusy&&document.activeElement.id==="ygoUpdatesCheck"', timeout=30000)
            check('cancel_completion_restores_focus_and_announces_cancellation',
                  await page.locator('#ygoUpdatesCancel').is_disabled()
                  and 'cancelada' in (await page.locator('#ygoUpdatesStatus').inner_text()).lower())
            # Background completion must not pull focus back after the user
            # deliberately leaves the operation controls.
            release_remote.clear()
            remote_started.clear()
            await page.locator('#ygoUpdatesCheck').focus()
            await page.keyboard.press('Enter')
            await asyncio.wait_for(remote_started.wait(), timeout=15)
            await page.locator('#name').focus()
            await page.evaluate('()=>YGOUpdates.cancel()')
            release_remote.set()
            await page.wait_for_function('()=>!YGOUpdates.isBusy', timeout=30000)
            check('completion_preserves_focus_chosen_outside_the_updates_panel',
                  await page.evaluate('()=>document.activeElement.id') == 'name')
            delayed = False
            before = await page.evaluate('()=>JSON.stringify({deck:deckState,context:YGOUIState.getFormatContext(),catalogue:YGO_CATALOG_MANIFEST.cardsSha256})')
            backup = await page.evaluate('()=>YGOUpdates.exportBackup()')
            backup['exportedAt'] = 'SYNTHETIC TAMPERED BACKUP'
            await page.locator('#ygoUpdatesImport').set_input_files({
                'name': 'synthetic-tampered-backup.json', 'mimeType': 'application/json',
                'buffer': json.dumps(backup).encode()})
            await page.wait_for_function('()=>document.getElementById("ygoUpdatesStatus").textContent.includes("huella")')
            check('invalid_backup_announces_the_actual_digest_error_without_changes',
                  before == await page.evaluate('()=>JSON.stringify({deck:deckState,context:YGOUIState.getFormatContext(),catalogue:YGO_CATALOG_MANIFEST.cardsSha256})')
                  and await page.evaluate('()=>YGOUpdates.status().lastError') == 'BACKUP_DIGEST_MISMATCH')
            cdp = await context.new_cdp_session(page)
            await cdp.send('Network.enable')
            await context.set_offline(True)
            await cdp.send('Network.overrideNetworkState', {'offline': True, 'latency': 0,
                'downloadThroughput': -1, 'uploadThroughput': -1, 'connectionType': 'none'})
            await page.wait_for_function('()=>navigator.onLine===false')
            await page.locator('#ygoUpdatesCheck').click()
            await page.wait_for_function('()=>document.getElementById("ygoUpdatesStatus").textContent.includes("Sin conexión")')
            check('a_new_offline_result_replaces_the_previous_import_error',
                  'huella' not in await page.locator('#ygoUpdatesStatus').inner_text()
                  and await page.evaluate('()=>YGOUpdates.status().last.status') == 'OFFLINE_USING_LAST_GOOD')
            await page.locator('#ygoUpdatesAutomatic').focus()
            await page.keyboard.press('Space')
            await page.wait_for_function('()=>YGOUpdates.status().automatic===true')
            await page.keyboard.press('Space')
            await page.wait_for_function('()=>YGOUpdates.status().automatic===false')
            check('automatic_preference_remains_keyboard_operable_and_named',
                  await page.get_by_role('checkbox', name='Comprobar y aplicar automáticamente los datos cuando haya conexión').count() == 1
                  and not await page.locator('#ygoUpdatesAutomatic').is_checked())
            await page.evaluate('()=>YGOAccessibility.applyPreferences({highContrast:true,reducedMotion:true})')
            await page.locator('#ygoUpdates details > summary').click()
            await page.wait_for_timeout(50)
            paints = await page.evaluate('''()=>{
              const parse=s=>s.match(/[\\d.]+/g)?.map(Number),lum=rgb=>rgb.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
              return [...document.querySelectorAll('#ygoUpdates button')].map(el=>{const s=getComputedStyle(el),a=lum(parse(s.color)),b=lum(parse(s.backgroundColor));return{id:el.id,opacity:Number(s.opacity),backgroundImage:s.backgroundImage,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),height:el.getBoundingClientRect().height};});}''')
            check('high_contrast_covers_enabled_and_disabled_update_buttons',
                  len(paints) >= 8 and all(row['opacity'] == 1 and row['backgroundImage'] == 'none' and row['ratio'] >= 4.5 and row['height'] >= 44 for row in paints), paints)
            await page.locator('#ygoUpdatesAutomatic').focus()
            await page.keyboard.press('Tab')
            focus = await page.locator('#ygoUpdatesCheck').evaluate('(el)=>({style:getComputedStyle(el).outlineStyle,width:parseFloat(getComputedStyle(el).outlineWidth)})')
            check('update_keyboard_focus_has_a_visible_high_contrast_outline',
                  focus['style'] == 'solid' and focus['width'] >= 3, focus)
            reflow = []
            for width in [320, 390, 768, 1440]:
                await page.set_viewport_size({'width': width, 'height': 1000})
                sample = await page.evaluate('''()=>{
                  const host=document.getElementById('ygoUpdates'),checkbox=document.getElementById('ygoUpdatesAutomatic'),r=checkbox.getBoundingClientRect(),h=host.getBoundingClientRect();
                  const overflow=[...host.querySelectorAll('*')].filter(el=>el.getClientRects().length&&!el.closest('details:not([open])')).filter(el=>{const a=el.getBoundingClientRect();return a.x<-.5||a.right>innerWidth+.5||el.scrollWidth>el.clientWidth+1;}).map(el=>el.id||el.tagName);
                  return{viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,hostWidth:h.width,checkboxWidth:r.width,checkboxHeight:r.height,overflow};}''')
                reflow.append(sample)
            check('update_controls_reflow_at_mobile_and_desktop_widths',
                  all(row['documentWidth'] <= row['viewport'] and row['checkboxWidth'] == 24 and row['checkboxHeight'] == 24 and not row['overflow'] for row in reflow), reflow)
            final = await page.evaluate('()=>YGOAccessibility.audit()')
            check('final_structure_audit_and_engine_state_remain_valid',
                  final['pass'] and not errors
                  and before == await page.evaluate('()=>JSON.stringify({deck:deckState,context:YGOUIState.getFormatContext(),catalogue:YGO_CATALOG_MANIFEST.cardsSha256})'), final)
            release_remote.set()
            await context.close()
            await browser.close()
        report['pass'] = all(row['pass'] for row in checks)
    except Exception as error:
        report['pass'] = False
        report['error'] = str(error)
        raise
    finally:
        if server is not None:
            server.shutdown()
            server.server_close()
        report['elapsedSeconds'] = round(time.monotonic() - started, 3)
        report['remoteRequests'] = remote_requests
        (ROOT / 'tests/accessibility-updates-r26-results.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url')
    args = parser.parse_args()
    result = asyncio.run(run(args.url))
    print(json.dumps(result, ensure_ascii=False, indent=2))

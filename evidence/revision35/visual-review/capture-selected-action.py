"""Capture the repaired three-target choice on an exact R35 mobile viewport."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import urlparse
import datetime
import functools
import hashlib
import json
import os
import shutil
import sys
import threading
from playwright.sync_api import sync_playwright

ROOT = Path('/workspace/MODERN-r35')
BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'tests'))
from chixiao_r31_browser import QuietHandler, ready, report, choices, import_fixture
from blackout_r34_browser import fixture, EFFECT

artifact = ROOT / 'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
manifest = json.loads((ROOT / 'dist/build-manifest.json').read_text())
expected = hashlib.sha256(artifact.read_bytes()).hexdigest()
assert manifest['buildId'] == '90c69597d320c28436434d8d8d58385c2eb28fd05cecc13b87dd80a95ef49961'
assert expected == manifest['htmlSha256'] == '284dbe376e6997a5bd780b73af5e08775a19db78b0ad626bd6586c4852d1ab5b'
assert artifact.stat().st_size == 9455797
server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT / 'dist')))
assert server.server_port not in {22, 8000, 8001, 8080, 8081, 8082, 8083, 8085, 9222, 31460, 50002}
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = '127.0.0.1:' + str(server.server_port)
errors = []
try:
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'), headless=True, args=['--no-sandbox'])
        context = browser.new_context(viewport={'width': 320, 'height': 1000})
        context.route('**/*', lambda route: route.continue_() if urlparse(route.request.url).netloc == origin else route.abort())
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        response = page.goto('http://' + origin + '/' + artifact.name, wait_until='domcontentloaded')
        assert response.status == 200 and hashlib.sha256(response.body()).hexdigest() == expected
        ready(page)
        initial = import_fixture(page, fixture(page, 'three-targets'))
        assert initial['scenario'] is None
        page.locator('#ygoDuelActionFilter').fill('Blackout')
        target_choices = choices(page, 'PRIORITY_ACTIVATE', effectId=EFFECT)
        assert len(target_choices) == page.locator('#ygoDuelActions option').count() == 3
        page.locator('#ygoDuelActions').select_option(str(target_choices[-1]['index']))
        page.locator('#ygoDuelActionDescription').scroll_into_view_if_needed()
        details = page.evaluate('''()=>{
            const select=document.getElementById('ygoDuelActions'),description=document.getElementById('ygoDuelActionDescription');
            return {optionTexts:[...select.options].map(x=>x.textContent),selectedText:select.selectedOptions[0].textContent,
                description:description.textContent,descriptionWidth:description.clientWidth,descriptionScrollWidth:description.scrollWidth,
                descriptionHeight:description.clientHeight,lineHeight:parseFloat(getComputedStyle(description).lineHeight),
                documentWidth:document.documentElement.clientWidth,documentScrollWidth:document.documentElement.scrollWidth,
                describedBy:select.getAttribute('aria-describedby')};
        }''')
        assert details['description'] == details['selectedText']
        assert all(name in details['description'] for name in ['Mo Ye', 'Aleister', 'Blue-Eyes'])
        assert details['descriptionScrollWidth'] <= details['descriptionWidth'] + 1
        assert details['documentScrollWidth'] <= details['documentWidth'] + 1
        assert details['descriptionHeight'] > details['lineHeight'] * 2
        assert not errors
        image_path = BASE / 'mobile-virtual-three-target-selected-action.png'
        page.screenshot(path=str(image_path))
        receipt = {'schema': 'ygo-r35-selected-action-visual-capture/v1', 'capturePass': True, 'pass': False,
                   'buildId': manifest['buildId'], 'htmlSha256': expected, 'bytes': artifact.stat().st_size,
                   'capturedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                   'viewport': {'width': 320, 'height': 1000, 'virtualOnly': True},
                   'selectedPair': target_choices[-1]['action']['opponentTargetUids'], 'details': details,
                   'imagePath': str(image_path), 'imageSha256': hashlib.sha256(image_path.read_bytes()).hexdigest(),
                   'engineVersion': browser.version, 'pageErrors': errors,
                   'sourceInjection': False, 'applicationApisReplaced': False,
                   'transport': 'NATIVE_PRIVATE_HTTP_FOREIGN_REQUESTS_BLOCKED',
                   'fixtureIsPlayedHistory': False, 'causalActionsPlayed': False,
                   'inspectedWithViewImage': False, 'humanVisualInspectionPerformed': False,
                   'physicalDevicesTested': False, 'assistiveTechnologyTested': False, 'criteriaClosed': []}
        (BASE / 'selected-action-visual-receipt.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n')
        print(json.dumps({'capturePass': True, 'imagePath': str(image_path), 'selectedText': details['selectedText']}), flush=True)
        context.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()

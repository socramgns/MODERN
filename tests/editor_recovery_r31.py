#!/usr/bin/env python3
"""Repair an imported invalid Skill-zone entry through the exact delivered HTML.

Synthetic construction metadata exercises transport and editing. It is not
official availability evidence, a screen-reader session or a physical device.
"""
import argparse
import functools
import hashlib
import json
import os
from pathlib import Path
import shutil
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from side_skills_editor_r30 import fixtures
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def ready(page):
    page.wait_for_function('window.YGOUpdates?.status().ready&&window.YGOFormatEditor', timeout=60000)
    page.evaluate('''async()=>{
      await YGOFormatEditor.ready; await YGOUIState.ready; await YGODataCatalog.ready;
      const result=await YGOUpdates.configure({automatic:false});
      if(!result.pass)throw Error(result.status);
    }''')


def run(url):
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    artifact = ROOT / build['output']
    digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
    assert digest == build['htmlSha256']
    deck, normals, skills = fixtures()
    deck['name'] = 'SYNTHETIC R31 repair Normal imported into Skills'
    deck['deckState']['side'] = [{'id': normals[7], 'qty': 1,
        'speedDuelPrintVerified': True, 'constructionEvidence': {'synthetic': True, 'zone': 'side'}}]
    # This identity is also in Main: deleting the invalid Skill-zone occurrence
    # must preserve that Main identity and all its declared print/date fields.
    deck['deckState']['skills'] = [{'id': normals[0], 'qty': 1}]
    checks, errors, blocked = [], [], []

    def check(name, passed):
        checks.append({'name': name, 'pass': bool(passed)})
        print(name, 'PASS' if passed else 'FAIL', flush=True)
        assert passed, name

    def exported(page):
        return page.evaluate('()=>YGOFormatEditor.export()')

    def open_editor(page):
        panel = page.locator('#ygoFormatZone').locator('xpath=ancestor::details[1]')
        if not panel.get_attribute('open') == '':
            panel.locator('summary').click()

    origin = urlsplit(url).netloc
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(
            executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'),
            headless=True, args=['--no-sandbox'])
        try:
            context = browser.new_context(accept_downloads=True, viewport={'width': 1280, 'height': 900})
            context.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin
                          else (blocked.append(route.request.url), route.abort())[-1])
            page = context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            response = page.goto(url, wait_until='domcontentloaded')
            open_analysis_tools(page)
            ready(page)
            check('real_http_response_matches_delivered_build_and_hash', response is not None and response.status == 200
                  and hashlib.sha256(response.body()).hexdigest() == digest
                  and page.evaluate('()=>YGO_BUILD_MANIFEST.buildId') == build['buildId'])
            page.locator('#ygoFormatFile').set_input_files({'name': 'synthetic-invalid-skill-zone.json',
                'mimeType': 'application/json', 'buffer': json.dumps(deck).encode()})
            page.wait_for_function('name=>YGOFormatEditor.export().name===name&&YGOUIState.last.counts.skills===1', arg=deck['name'])
            before = exported(page)
            check('invalid_construction_import_remains_visible_for_repair',
                  page.evaluate('()=>YGOUIState.last.formatsAudit.errors.some(row=>row.reason==="NON_SKILL_IN_SKILL_ZONE")'))
            rejected = page.evaluate('''async ids=>{
              const before=JSON.stringify(YGOFormatEditor.export()),version=YGOUIState.contextVersion,results=[];
              for(const [id,qty] of [[ids[0],2],[ids[1],1]]){
                let error=null;try{await YGOFormatEditor.setEntry('skills',id,qty)}catch(e){error=e.message}
                results.push({error,preserved:before===JSON.stringify(YGOFormatEditor.export()),versionPreserved:YGOUIState.contextVersion===version});
              }return results;
            }''', normals[:2])
            check('positive_non_skill_updates_and_additions_remain_rejected_without_mutation',
                  all(row['error'] == 'Esta identidad no es una Skill.' and row['preserved']
                      and row['versionPreserved'] for row in rejected))
            open_editor(page)
            page.locator('#ygoFormatZone').select_option('skills')
            field = page.locator(f'#ygoFormatRows input[data-passcode="{normals[0]}"]')
            field.focus()
            field.fill('0')
            field.dispatch_event('change')
            page.wait_for_function('YGOUIState.last.counts.skills===0&&deckState.skills.length===0')
            repaired = exported(page)
            expected = json.loads(json.dumps(before))
            expected['deckState']['skills'] = []
            check('visible_zero_quantity_removes_only_the_invalid_skill_zone_entry', repaired == expected)
            check('repair_clears_the_non_skill_audit_error',
                  page.evaluate('()=>!YGOUIState.last.formatsAudit.errors.some(row=>row.reason==="NON_SKILL_IN_SKILL_ZONE")'))
            check('removing_the_last_entry_keeps_a_logical_keyboard_focus_target',
                  page.evaluate('()=>document.activeElement.id==="ygoFormatZone"'))
            rejected_empty = page.evaluate('''async id=>{
              const before=JSON.stringify(YGOFormatEditor.export());let error=null;
              try{await YGOFormatEditor.setEntry('skills',id,1)}catch(e){error=e.message}
              return{error,preserved:before===JSON.stringify(YGOFormatEditor.export())};
            }''', normals[1])
            check('an_empty_skill_zone_still_rejects_positive_non_skill_assignment',
                  rejected_empty['error'] == 'Esta identidad no es una Skill.' and rejected_empty['preserved'])
            with page.expect_download() as pending:
                page.locator('#ygoFormatExportJson').click()
            downloaded = json.loads(Path(pending.value.path()).read_text())
            check('json_export_preserves_repaired_zones_and_identity_evidence', downloaded == repaired)
            saved = page.evaluate('()=>YGOUIState.saveSession()')
            check('repaired_session_is_saved', saved['saved'])
            response = page.reload(wait_until='domcontentloaded')
            open_analysis_tools(page)
            ready(page)
            check('reload_preserves_the_repair_metadata_and_context', response.status == 200
                  and hashlib.sha256(response.body()).hexdigest() == digest and exported(page) == repaired)
            page.evaluate('async id=>await YGOFormatEditor.addSkill(id)', skills[1])
            valid = exported(page)
            expected_valid = json.loads(json.dumps(repaired))
            expected_valid['deckState']['skills'] = [{'id': skills[1], 'qty': 1}]
            check('valid_skill_assignment_remains_allowed_and_preserves_other_zones', valid == expected_valid)
            page.evaluate('async id=>await YGOFormatEditor.setEntry("skills",id,0)', skills[1])
            check('valid_skill_removal_remains_supported', exported(page) == repaired)
            check('recovery_flow_has_no_unhandled_page_errors', not errors)
            engine_version = browser.version
            context.close()
        finally:
            browser.close()
    check('delivered_artifact_unchanged_by_test', hashlib.sha256(artifact.read_bytes()).hexdigest() == digest)
    return {'schema': 'ygo-editor-recovery-r31/v1', 'pass': all(row['pass'] for row in checks),
            'buildId': build['buildId'], 'htmlSha256': digest, 'checks': checks,
            'artifactMode': 'NATIVE_HTTP_DELIVERED_BYTES', 'sourceInjection': False,
            'engine': 'chromium', 'engineVersion': engine_version, 'pageErrors': errors,
            'externalRequestsBlocked': blocked, 'syntheticConstructionData': True,
            'assistiveTechnologyTested': False, 'physicalDevicesTested': False, 'criteriaClosed': []}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/editor-recovery-r31-results.json')
    args = parser.parse_args()
    server = None
    if not args.url:
        build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
        server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT / 'dist')))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        args.url = f'http://127.0.0.1:{server.server_port}/{Path(build["output"]).name}'
    try:
        result = run(args.url)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
        print(json.dumps({'pass': result['pass'], 'checks': len(result['checks']), 'output': str(args.output)}))
        raise SystemExit(0 if result['pass'] else 1)
    finally:
        if server:
            server.shutdown()
            server.server_close()

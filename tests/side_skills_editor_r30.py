#!/usr/bin/env python3
"""Real HTML editor regressions for Side Skills, retained evidence and focus.

All declared print/event evidence is synthetic test data. These checks exercise
the existing construction policy; they do not authenticate official availability
or stand in for human screen-reader or physical-device evaluation.
"""
import argparse
import functools
import hashlib
import json
import os
import re
import shutil
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def fixtures():
    rows = json.loads((ROOT / 'src/data/cards.json').read_text())
    normal = []
    families = set()
    for row in rows:
        bits = int(row[3])
        family = int(row[13] or row[0])
        if (row[6] == 'cards.cdb' and int(row[12]) & 2 and
                bits & 17 == 17 and not bits & (0x4000 | 0x1000000 | 0x40 | 0x2000 | 0x800000 | 0x4000000) and
                family not in families):
            normal.append(int(row[0]))
            families.add(family)
        if len(normal) == 14:
            break
    skills = [int(row[0]) for row in rows if row[6] == 'cards-skills.cdb' and int(row[3]) & 0x8000000][:3]
    assert len(normal) == 14 and len(skills) == 3
    main = [{'id': card, 'qty': 3 if i < 6 else 2} for i, card in enumerate(normal[:7])]
    main[0].update(speedDuelPrintVerified=True, legend=False, isLegend=False,
                   legendMetadataVerified=False, releaseDates={'tcg': '2000-01-01'},
                   tcgReleaseDate='2000-01-01', constructionEvidence={'synthetic': True, 'note': 'preserve exact identity evidence'})
    speed = {
        'schema': 'ygo-format-deck/v1', 'name': 'R30 synthetic Side Skill editor fixture',
        'fmt': 'Speed Duel', 'arch': '', 'date': '2026-12-10',
        'formatContext': {
            'format': 'speedDuel', 'asOfDate': '2026-12-10',
            'event': {'format': 'speedDuel', 'id': 'SYNTHETIC_R30_EDITOR', 'version': 'test-v1',
                      'effectiveDate': '2026-12-01', 'source': 'https://example.invalid/synthetic-r30',
                      'jurisdiction': 'SYNTHETIC_TEST_ONLY', 'requiresBanlist': False},
            'skill': {'id': skills[1], 'note': 'synthetic declared context'},
            'skillConstructionVerified': False,
        },
        'deckState': {'main': main, 'extra': [], 'side': [], 'skills': []},
    }
    return speed, normal, skills


def ready(page):
    page.wait_for_function('window.YGOUIState?.last && window.YGOFormatEditor && document.getElementById("ygoFormatEditor")', timeout=60000)
    page.evaluate('async()=>{await YGOFormatEditor.ready;await YGOUIState.ready;await YGODataCatalog.ready;}')


def run(url, source_inject=False):
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    original = (ROOT / build['output']).read_bytes()
    html = None
    if source_inject:
        html, count = re.subn(r'<script data-ygo-stable-module="format-editor">[\s\S]*?</script>',
                              lambda _: '<script data-ygo-stable-module="format-editor">\n' +
                              (ROOT / 'src/app/format-editor.js').read_text() + '\n</script>', original.decode())
        assert count == 1
    speed, normal, skills = fixtures()
    checks, errors = [], []

    def check(name, passed):
        checks.append({'name': name, 'pass': bool(passed)})
        print(name, 'PASS' if passed else 'FAIL', flush=True)

    def exported(page):
        return page.evaluate('()=>YGOFormatEditor.export()')

    def change_quantity(page, passcode, value):
        field = page.locator(f'#ygoFormatRows input[data-passcode="{passcode}"]')
        field.focus()
        field.fill(str(value))
        field.dispatch_event('change')

    with sync_playwright() as pw:
        executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        browser = pw.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'])
        context = browser.new_context(accept_downloads=True, viewport={'width': 1280, 'height': 900})
        origin = urlsplit(url).netloc
        context.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin else route.abort())
        if html is not None:
            context.route(url, lambda route: route.fulfill(status=200, content_type='text/html', body=html))
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        try:
            response = page.goto(url, wait_until='domcontentloaded')
            open_analysis_tools(page)
            ready(page)
            check('bound_delivered_build_and_catalogue', response is not None and response.status == 200
                  and (source_inject or hashlib.sha256(response.body()).hexdigest() == build['htmlSha256'])
                  and page.evaluate('()=>YGO_BUILD_MANIFEST.buildId') == build['buildId'])
            page.locator('#ygoFormatFile').set_input_files({'name': 'synthetic-speed.json', 'mimeType': 'application/json', 'buffer': json.dumps(speed).encode()})
            page.wait_for_function('YGOUIState.last.format==="Speed Duel" && YGOUIState.last.counts.main===20')
            before = exported(page)
            editor_details = page.locator('#ygoFormatZone').locator('xpath=ancestor::details[1]')
            editor_details.locator('summary').click()
            page.locator('#ygoFormatZone').select_option('side')
            page.locator('#ygoFormatPasscode').fill(str(skills[0]))
            page.locator('#ygoFormatQty').fill('1')
            page.locator('#ygoFormatSetEntry').click()
            page.wait_for_function('YGOUIState.last.counts.side===1')
            added = exported(page)
            check('visible_editor_adds_speed_side_skill', added['deckState']['side'] == [{'id': skills[0], 'qty': 1}])
            check('side_skill_keeps_main_active_skill_and_context', added['deckState']['main'] == before['deckState']['main'] and added['deckState']['skills'] == [] and added['formatContext'] == before['formatContext'])
            audit = page.evaluate('()=>YGOUIState.last.formatsAudit')
            check('existing_policy_counts_side_skill_without_card_deck_error', audit['sideSkills'] == 1 and not any(x['reason'] == 'SKILL_IN_CARD_DECK' for x in audit['errors']))
            page.locator('#ygoFormatSkill').select_option(str(skills[1]))
            page.locator('#ygoFormatAddSkill').click()
            page.wait_for_function('YGOUIState.last.counts.skills===1')
            check('active_skill_and_side_skill_are_independent', exported(page)['deckState']['skills'] == [{'id': skills[1], 'qty': 1}] and page.evaluate('()=>YGOUIState.last.counts.side') == 1)
            declared = exported(page)
            declared['deckState']['side'] = [
                {'id': skills[0], 'qty': 1, 'speedDuelPrintVerified': True, 'constructionEvidence': {'synthetic': True, 'zone': 'side'}},
                {'id': normal[0], 'qty': 1, 'speedDuelPrintVerified': True},
                {'id': skills[2], 'qty': 1, 'speedDuelPrintVerified': True},
            ]
            page.evaluate('async value=>await YGOFormatEditor.import(value)', declared)
            baseline = exported(page)
            change_quantity(page, skills[0], 2)
            page.wait_for_function('(id)=>deckState.side.find(c=>c.id===id)?.qty===2', arg=skills[0])
            updated = exported(page)
            expected = json.loads(json.dumps(baseline))
            expected['deckState']['side'][0]['qty'] = 2
            check('side_quantity_preserves_order_evidence_other_zones_and_context', updated == expected)
            check('quantity_repaint_retains_same_card_focus', page.evaluate('(id)=>document.activeElement?.dataset.passcode===String(id)', skills[0]))
            change_quantity(page, skills[0], 0)
            page.wait_for_function('(id)=>!deckState.side.some(c=>c.id===id)', arg=skills[0])
            check('deleting_first_row_moves_focus_to_next_card', page.evaluate('(id)=>document.activeElement?.dataset.passcode===String(id)', normal[0]))
            change_quantity(page, skills[2], 0)
            page.wait_for_function('(id)=>!deckState.side.some(c=>c.id===id)', arg=skills[2])
            check('deleting_last_row_moves_focus_to_previous_card', page.evaluate('(id)=>document.activeElement?.dataset.passcode===String(id)', normal[0]))
            change_quantity(page, normal[0], 0)
            page.wait_for_function('deckState.side.length===0')
            check('deleting_only_row_moves_focus_to_zone_selector', page.evaluate('()=>document.activeElement?.id==="ygoFormatZone"'))
            check('side_deletions_keep_active_skill_and_context', exported(page)['deckState']['skills'] == baseline['deckState']['skills'] and exported(page)['formatContext'] == baseline['formatContext'])
            page.evaluate('async id=>await YGOFormatEditor.setEntry("side",id,1)', skills[0])
            page.locator(f'#ygoFormatRows input[data-passcode="{skills[0]}"]').focus()
            page.evaluate('''id=>{window.__r30OriginalReady=window.__YGO_ENGINE_READY;window.__YGO_ENGINE_READY=new Promise(resolve=>window.__r30Resume=resolve);window.__r30Pending=YGOFormatEditor.setEntry('side',id,2);}''', skills[0])
            page.locator('#name').focus()
            page.evaluate('async()=>{window.__r30Resume();await window.__r30Pending;window.__YGO_ENGINE_READY=window.__r30OriginalReady;delete window.__r30OriginalReady;delete window.__r30Resume;delete window.__r30Pending;}')
            check('async_update_does_not_steal_focus_moved_elsewhere', page.evaluate('()=>document.activeElement?.id==="name"'))
            unchanged = exported(page)
            draft_field = page.locator(f'#ygoFormatRows input[data-passcode="{skills[0]}"]')
            draft_field.focus()
            draft_field.fill('4')
            page.evaluate('()=>YGOUIState.sync()')
            draft_details = page.evaluate('id=>({value:document.querySelector(`#ygoFormatRows input[data-passcode="${id}"]`)?.value,focus:document.activeElement?.dataset.passcode,model:deckState.side.find(c=>c.id===id)?.qty})', skills[0])
            draft_unchanged = exported(page) == unchanged
            if not (draft_unchanged and draft_details['value'] == '4' and draft_details.get('focus') == str(skills[0])):
                print(json.dumps({'draftDiagnostic': draft_details, 'deckUnchanged': draft_unchanged}), flush=True)
            check('uncommitted_quantity_draft_and_focus_survive_unrelated_refresh', draft_unchanged and draft_details['value'] == '4'
                  and draft_details.get('focus') == str(skills[0]))
            change_quantity(page, skills[0], 7)
            try:
                page.wait_for_function('(id)=>document.querySelector(`#ygoFormatRows input[data-passcode="${id}"]`)?.value==="2" && document.getElementById("ygoFormatEditorStatus").textContent.startsWith("No completado:")', arg=skills[0])
            except Exception:
                print(json.dumps(page.evaluate('id=>({deck:YGOFormatEditor.export(),status:document.getElementById("ygoFormatEditorStatus").textContent,value:document.querySelector(`#ygoFormatRows input[data-passcode="${id}"]`)?.value,focus:document.activeElement.id})', skills[0]), ensure_ascii=False), flush=True)
                raise
            check('capacity_failure_preserves_deck_and_repairs_displayed_quantity', exported(page) == unchanged and page.locator(f'#ygoFormatRows input[data-passcode="{skills[0]}"]').input_value() == '2')
            check('capacity_failure_keeps_quantity_focus', page.evaluate('(id)=>document.activeElement?.dataset.passcode===String(id)', skills[0]))
            first_main = exported(page)['deckState']['main'][0]
            page.evaluate('async id=>await YGOFormatEditor.setEntry("main",id,2)', normal[0])
            changed_main = exported(page)['deckState']['main'][0]
            check('ordinary_quantity_edit_preserves_all_identity_evidence_and_position', changed_main == {**first_main, 'qty': 2})
            page.evaluate('async id=>await YGOFormatEditor.setEntry("main",id,3)', normal[0])
            saved = exported(page)
            with page.expect_download() as pending:
                page.locator('#ygoFormatExportJson').click()
            downloaded = json.loads(Path(pending.value.path()).read_text())
            check('json_download_preserves_side_skills_and_declared_evidence', downloaded == saved)
            session = page.evaluate('()=>YGOUIState.saveSession()')
            check('session_saves_side_and_active_skills', session['saved'])
            page.reload(wait_until='domcontentloaded')
            open_analysis_tools(page)
            ready(page)
            check('session_reload_keeps_side_skills_active_skill_evidence_and_context', exported(page) == saved)
            speed_denied = page.evaluate('''async id=>{const before=JSON.stringify(YGOFormatEditor.export()),results=[];for(const zone of ['main','extra']){let error=null;try{await YGOFormatEditor.setEntry(zone,id,1)}catch(e){error=e.message}results.push(!!error&&before===JSON.stringify(YGOFormatEditor.export()));}return results;}''', skills[0])
            check('speed_skill_main_and_extra_rejections_do_not_mutate', all(speed_denied))
            for label, key, count in [('TCG', 'tcg', 40), ('Duel Links', 'duelLinksSpeed', 20)]:
                ordinary = {'name': 'Synthetic rejection fixture', 'fmt': label, 'formatContext': {'format': key}, 'deckState': {'main': [{'id': card, 'qty': 3 if i < 13 else 1} for i, card in enumerate(normal)] if count == 40 else speed['deckState']['main'], 'extra': [], 'side': [], 'skills': []}}
                page.evaluate('async value=>await YGOFormatEditor.import(value)', ordinary)
                denied = page.evaluate('''async id=>{const before=JSON.stringify(YGOFormatEditor.export());let error=null;try{await YGOFormatEditor.setEntry('side',id,1)}catch(e){error=e.message}return!!error&&before===JSON.stringify(YGOFormatEditor.export());}''', skills[0])
                check(key + '_side_skill_rejection_preserves_entire_deck', denied)
                if key == 'tcg':
                    invalid = exported(page)
                    invalid['deckState']['side'] = [{'id': skills[0], 'qty': 1}]
                    page.evaluate('async value=>await YGOFormatEditor.import(value)', invalid)
                    before_removal = exported(page)
                    page.evaluate('async id=>await YGOFormatEditor.setEntry("side",id,0)', skills[0])
                    after_removal = exported(page)
                    expected_removal = json.loads(json.dumps(before_removal))
                    expected_removal['deckState']['side'] = []
                    check(key + '_invalid_imported_side_skill_can_be_removed_safely', after_removal == expected_removal)
            check('no_unhandled_page_errors', not errors)
        finally:
            browser.close()
    return {'schema': 'ygo-r30-side-skills-editor-validation/v1', 'pass': all(x['pass'] for x in checks),
            'buildId': build['buildId'], 'htmlSha256': hashlib.sha256(original).hexdigest(),
            'artifactMode': 'SOURCE_INJECTED_DEVELOPMENT' if source_inject else 'DELIVERED_BYTES',
            'checks': checks, 'pageErrors': errors, 'sourceInjection': source_inject,
            'controlledReadyPromiseScheduling': True, 'assistiveTechnologyTested': False, 'physicalDevicesTested': False,
            'limitations': ['Synthetic declared event and print evidence; no official availability or new format certification.',
                            'Automated keyboard focus and native browser checks; no actual screen-reader operator or physical-device assessment.']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--source-inject', action='store_true')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/side-skills-editor-r30-results.json')
    args = parser.parse_args()
    server = None
    try:
        url = args.url
        if not url:
            server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT / 'dist')))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            output = json.loads((ROOT / 'dist/build-manifest.json').read_text())['output']
            url = f'http://127.0.0.1:{server.server_port}/{Path(output).name}'
        result = run(url, args.source_inject)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2))
        print(json.dumps({'pass': result['pass'], 'checks': len(result['checks']), 'failed': [x['name'] for x in result['checks'] if not x['pass']], 'artifactMode': result['artifactMode']}))
        raise SystemExit(0 if result['pass'] else 1)
    finally:
        if server:
            server.shutdown()
            server.server_close()

#!/usr/bin/env python3
"""Physical Blackout banish-trigger flows through the delivered HTML controls.

Only the optional Token effect is covered. The ordinary Trap Card activation,
its destruction targets and arbitrary response chains remain outside this test.
The fixture declares an opening, then every action uses rendered controls.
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
from http.server import ThreadingHTTPServer
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright
from chixiao_r31_browser import (QuietHandler, deck, copies, ready, import_fixture,
                                 report, locate, card, choices, visible_choice,
                                 step, undo, MOYE, LONGYUAN, CHIXIAO, DROLL, NORMALS)
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]
BLACKOUT, TOKEN = 14821890, 20001444

def fixture(page, explicit=False):
    own, rival = deck([MOYE, LONGYUAN, BLACKOUT], [CHIXIAO]), deck([DROLL])
    hands = [[MOYE, LONGYUAN, NORMALS[0], NORMALS[0], NORMALS[0]],
             [DROLL, NORMALS[0], NORMALS[0], NORMALS[0], NORMALS[1]]]
    remaining = []
    for value, hand in zip([own, rival], hands):
        rows = copies(value)
        for card_id in hand:
            rows.remove(card_id)
        rows.sort(key=lambda card_id: card_id == BLACKOUT)
        remaining.append(rows)
    context = page.evaluate('()=>YGOScenarioExamples.get("invoked").context')
    context.update(duelMode=True, opponentPolicy='PASS', responseTypes=[],
                   manualBothPlayers=True, priorityMode=explicit,
                   triggerOrderMode=explicit, damageStepMode=False)
    return {'schema': 'ygo-archetype-fixture/v1', 'name': 'R32 declared Blackout Token opening',
            'description': 'Opening and turn are declarations; later actions use physical copies.',
            'deck': own, 'opponentDeck': rival, 'openingIds': hands[0],
            'opponentOpeningIds': hands[1], 'remainingDeckIds': remaining[0],
            'opponentRemainingDeckIds': remaining[1], 'context': context,
            'setup': {'turn': 2, 'activePlayer': 0, 'phase': 'MAIN 1', 'placements': []},
            'goal': {'requiredFieldIds': [CHIXIAO, TOKEN]}}

def pass_pair(page):
    step(page, 'PRIORITY_PASS')
    return step(page, 'PRIORITY_PASS')[0]

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT/'tests/blackout-r32-browser-results.json')
    args = parser.parse_args()
    build = json.loads((ROOT/'dist/build-manifest.json').read_text())
    artifact = ROOT/'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
    expected = hashlib.sha256(artifact.read_bytes()).hexdigest()
    assert expected == build['htmlSha256']
    result = {'schema': 'ygo-blackout-r32-browser/v1', 'pass': False,
              'buildId': build['buildId'], 'htmlSha256': expected, 'checks': [],
              'transport': 'NATIVE_HTTP_FOREIGN_REQUESTS_BLOCKED', 'sourceInjection': False,
              'applicationApisReplaced': False, 'normalTrapDestructionEffectVerified': False,
              'assistiveTechnologyTested': False, 'physicalDevicesTested': False,
              'competitiveCertified': False, 'pageErrors': []}
    started, server, browser = time.monotonic(), None, None
    def check(name, condition):
        result['checks'].append({'name': name, 'pass': bool(condition)})
        print(name, 'PASS' if condition else 'FAIL', flush=True)
        assert condition, name
    try:
        if args.url:
            url = args.url
        else:
            server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT/'dist')))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/{artifact.name}'
        origin = urlparse(url).netloc
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'),
                                              headless=True, args=['--no-sandbox'])
            context = browser.new_context(accept_downloads=True)
            context.route('**/*', lambda route: route.continue_() if urlparse(route.request.url).netloc == origin else route.abort())
            page = context.new_page()
            page.on('pageerror', lambda error: result['pageErrors'].append(str(error)))
            response = page.goto(url, wait_until='domcontentloaded')
            open_analysis_tools(page)
            actual_build = ready(page)
            check('native_http_exact_delivered_bytes', response.status == 200 and hashlib.sha256(response.body()).hexdigest() == expected and actual_build['buildId'] == build['buildId'])
            initial = import_fixture(page, fixture(page))
            check('declared_opening_creates_no_blackout_trigger', not any(t.get('kind') == 'BLACKOUT_TOKEN' for t in initial['current']['pendingTriggers']))
            step(page, 'NORMAL_SUMMON', sourceUid=card(report(page), 0, 'hand', MOYE)['uid'], noResponse=True)
            step(page, 'MOYE_TOKEN')
            step(page, 'SYNCHRO_CHIXIAO')
            step(page, 'DECLINE_OPTIONAL_TRIGGER', triggerKind='MOYE_DRAW')
            current = report(page)
            target = card(current, 0, 'deck', BLACKOUT)['uid']
            current, _ = step(page, 'CHIXIAO_SEARCH', selectionUid=target, banish=True)
            hit = locate(current, target)
            check('real_chixiao_banish_preserves_copy_and_queues_optional_blackout', hit[0:2] == (0, 'banished') and hit[2].get('faceDown') is False and any(t.get('kind') == 'BLACKOUT_TOKEN' and t.get('sourceUid') == target for t in current['current']['pendingTriggers']))
            selected, label = visible_choice(page, 'BLACKOUT_TOKEN')
            check('visible_blackout_label_identifies_token_effect', 'Blackout' in label and 'Ficha' in label)
            atomic_rows = choices(page, 'BLACKOUT_TOKEN')
            atomic_labels = [page.locator('#ygoDuelActions option[value="'+str(row['index'])+'"]').inner_text() for row in atomic_rows]
            check('atomic_selector_distinguishes_token_zone_and_position', len(atomic_rows)>1 and len(set(atomic_labels))==len(atomic_rows) and any('Ataque' in text for text in atomic_labels) and any('Defensa' in text for text in atomic_labels))
            current, _ = step(page, 'BLACKOUT_TOKEN')
            token = card(current, 0, 'monster', TOKEN)
            check('visible_effect_creates_physical_token_and_replays', token.get('token') is True and current['scenario']['replay']['pass'] is True and locate(current, target)[1] == 'banished')
            check('blackout_banish_and_token_create_no_false_droll_window', not choices(page, 'DROLL_LOCK'))
            after = copy.deepcopy(current)
            undo(page)
            restored = report(page)
            check('undo_restores_optional_trigger_without_token', not any(x.get('token') for x in restored['current']['zones'][0]['monster']) and any(t.get('kind') == 'BLACKOUT_TOKEN' for t in restored['current']['pendingTriggers']))
            current, _ = step(page, 'BLACKOUT_TOKEN')
            check('reexecution_reconstructs_same_physical_token', current['current'] == after['current'] and current['scenario'] == after['scenario'])
            with page.expect_download() as download_info:
                page.locator('#ygoAdvancedExport').click()
            saved = json.loads(Path(download_info.value.path()).read_text())
            check('visible_export_contains_replayed_blackout_action', saved['scenario']['actions'][-1]['type'] == 'BLACKOUT_TOKEN' and saved['scenario']['replay']['pass'] is True)
            page.locator('#ygoAdvancedImport').set_input_files({'name': 'blackout-r32-trace.json', 'mimeType': 'application/json', 'buffer': json.dumps(saved).encode()})
            page.wait_for_function("()=>document.getElementById('ygoAdvancedImport').value===''&&document.getElementById('ygoAdvancedStatus').textContent.includes('Informe reanudado')")
            check('visible_reimport_replays_same_state', report(page)['current'] == after['current'])

            example_menu = page.locator('#ygoExampleSelect').locator('xpath=ancestor::details[1]')
            if not example_menu.evaluate('(element)=>element.open'):
                example_menu.locator('summary').first.click()
            page.locator('#ygoExampleSelect').select_option('blackout-banish')
            page.locator('#ygoExampleLoad').click()
            try:
                page.wait_for_function("()=>YGOAdvancedWorkbench.report().scenario===null&&YGOAdvancedWorkbench.report().current?.context.priorityMode===true&&document.querySelectorAll('#ygoExampleInstructions li').length===9", timeout=30000)
            except Exception:
                result['exampleLoadDiagnostic'] = page.evaluate("()=>({causalStatus:document.getElementById('ygoCausalStatus').textContent,advancedStatus:document.getElementById('ygoAdvancedStatus').textContent,instructionCount:document.querySelectorAll('#ygoExampleInstructions li').length,report:YGOAdvancedWorkbench.report()})")
                raise
            initial = report(page)
            check('embedded_blackout_example_loads_from_visible_controls_without_autoplay', initial['current']['turn']==2 and initial['scenario'] is None and any(x['card']['id']==BLACKOUT for x in initial['current']['zones'][0]['deck']) and len(initial['current']['zones'][0]['monster'])==0)

            step(page, 'NORMAL_SUMMON', sourceUid=card(report(page), 0, 'hand', MOYE)['uid'], noResponse=True)
            step(page, 'TRIGGER_ORDER_ACTIVATE', effectId='TRIGGER_MOYE_TOKEN')
            pass_pair(page)
            step(page, 'PRIORITY_RESOLVE')
            pass_pair(page)
            step(page, 'SYNCHRO_CHIXIAO')
            step(page, 'TRIGGER_ORDER_DECLINE', effectId='TRIGGER_MOYE_DRAW')
            step(page, 'TRIGGER_ORDER_ACTIVATE', effectId='TRIGGER_CHIXIAO_SEARCH')
            pass_pair(page)
            target = card(report(page), 0, 'deck', BLACKOUT)['uid']
            source_chain = report(page)['current']['duel']['priorityChain']['id']
            current, _ = step(page, 'PRIORITY_RESOLVE', resolutionUid=target, resolutionBanish=True)
            check('blackout_trigger_is_offered_after_source_chain_completes', any(e.get('type') == 'PRIORITY_CHAIN_COMPLETED' and e.get('chainId') == source_chain for e in current['scenario']['actions'][-1]['events']) and bool(choices(page, 'TRIGGER_ORDER_ACTIVATE', effectId='TRIGGER_BLACKOUT_TOKEN')))
            selected, label = visible_choice(page, 'TRIGGER_ORDER_ACTIVATE', effectId='TRIGGER_BLACKOUT_TOKEN')
            check('explicit_blackout_activation_label_is_distinct', 'Blackout' in label and 'destierro' in label and 'Ficha' in label)
            current, _ = step(page, 'TRIGGER_ORDER_ACTIVATE', effectId='TRIGGER_BLACKOUT_TOKEN')
            links = current['current'].get('duel', {}).get('priorityChain', {}).get('links', [])
            check('explicit_activation_uses_trap_effect_without_card_activation', bool(links) and links[-1].get('effectId') == 'TRIGGER_BLACKOUT_TOKEN' and links[-1].get('kind') == 'TRAP_EFFECT')
            pass_pair(page)
            visible_choice(page, 'PRIORITY_RESOLVE')
            resolution_rows = choices(page, 'PRIORITY_RESOLVE')
            resolution_labels = [page.locator('#ygoDuelActions option[value="'+str(row['index'])+'"]').inner_text() for row in resolution_rows]
            check('explicit_resolution_selector_distinguishes_zone_and_position', len(resolution_rows)>1 and len(set(resolution_labels))==len(resolution_rows) and any('Ataque' in text for text in resolution_labels) and any('Defensa' in text for text in resolution_labels))
            current, label = step(page, 'PRIORITY_RESOLVE')
            check('explicit_resolution_creates_token_and_identifies_effect', card(current, 0, 'monster', TOKEN).get('token') is True and 'Blackout' in label)
            current = pass_pair(page)
            check('explicit_trace_replays_and_stays_provisional', current['scenario']['replay']['pass'] is True and current['competitiveScore'] is None and current['certified'] is False)
            check('no_uncaught_page_errors_and_artifact_unchanged', not result['pageErrors'] and hashlib.sha256(artifact.read_bytes()).hexdigest() == expected)
            context.close()
            browser.close()
            browser = None
        result['pass'] = all(row['pass'] for row in result['checks'])
    except Exception as error:
        result['error'] = {'type': type(error).__name__, 'message': str(error), 'traceback': traceback.format_exc()}
    finally:
        if browser:
            try:
                browser.close()
            except Exception:
                pass
        if server:
            server.shutdown()
            server.server_close()
        result['elapsedSeconds'] = round(time.monotonic() - started, 2)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': result['pass'], 'checks': len(result['checks']), 'output': str(args.output)}), flush=True)
    return 0 if result['pass'] else 1

if __name__ == '__main__':
    raise SystemExit(main())

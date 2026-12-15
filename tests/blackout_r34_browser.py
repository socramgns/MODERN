#!/usr/bin/env python3
"""Native HTTP/Chromium interaction with exact standalone Blackout R34 bytes."""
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
from chixiao_r31_browser import QuietHandler, ready, report, card, locate, choices, visible_choice, step, undo, import_fixture, deck
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]
BLACKOUT, MOYE, ALEISTER, BEWD = 14821890, 20001443, 86120751, 89631139
EFFECT, REPLACE = 'ACTIVATE_SWORDSOUL_BLACKOUT', 'PRIORITY_BLACKOUT_REPLACEMENT'
SPARK, WOLF, GAZELLE, BALELYNX = 83994433, 87871125, 26889158, 14812471
FISH = 23771716


def passes(page):
    step(page, 'PRIORITY_PASS')
    return step(page, 'PRIORITY_PASS')[0]


def load_example(page):
    menu = page.locator('#ygoExampleSelect').locator('xpath=ancestor::details[1]')
    if not menu.evaluate('(el)=>el.open'):
        menu.locator('summary').first.click()
    page.locator('#ygoExampleSelect').select_option('blackout-normal')
    page.locator('#ygoExampleLoad').click()
    page.wait_for_function("()=>YGOAdvancedWorkbench.report().scenario===null&&YGOAdvancedWorkbench.report().current?.context.priorityMode===true&&document.querySelectorAll('#ygoExampleInstructions li').length===7")
    return report(page)


def fixture(page, mode):
    value = page.evaluate('()=>YGOScenarioExamples.get("blackout-normal")')
    if mode == 'spark':
        value['opponentDeck']['extra'] = [{'id': SPARK, 'qty': 1}]
        value['setup']['placements'] = [p for p in value['setup']['placements'] if p['cardId'] != ALEISTER]
        value['setup']['placements'].append({'player': 1, 'from': 'extra', 'cardId': SPARK,
            'zone': 'monster', 'zoneIndex': 0, 'faceUp': True, 'position': 'ATTACK', 'summonTurn': 1})
    elif mode == 'balelynx':
        rival = deck([GAZELLE], [WOLF, BALELYNX])
        opening = value['opponentOpeningIds']
        remaining = [row['id'] for row in rival['main'] for _ in range(row['qty'])]
        for card_id in opening:
            remaining.remove(card_id)
        value.update(opponentDeck=rival, opponentRemainingDeckIds=remaining)
        value['setup']['placements'] = [p for p in value['setup']['placements'] if p['player'] == 0] + [
            {'player': 1, 'from': 'extra', 'cardId': WOLF, 'zone': 'monster', 'zoneIndex': 5,
                'faceUp': True, 'position': 'ATTACK', 'summonTurn': 1},
            {'player': 1, 'from': 'deck', 'cardId': GAZELLE, 'zone': 'monster', 'zoneIndex': 0,
                'faceUp': True, 'position': 'ATTACK', 'summonTurn': 1},
            {'player': 1, 'from': 'extra', 'cardId': BALELYNX, 'zone': 'gy'}]
    elif mode == 'three-targets':
        assert FISH in value['opponentRemainingDeckIds']
        value['setup']['placements'].append({'player': 1, 'from': 'deck', 'cardId': FISH,
            'zone': 'monster', 'zoneIndex': 2, 'faceUp': True, 'position': 'ATTACK', 'summonTurn': 1})
    return value


def action_description(page):
    return page.locator('#ygoDuelActionDescription').evaluate('''description=>{
        const select=document.getElementById('ygoDuelActions'),option=select.selectedOptions[0];
        return {text:description.textContent,selectedText:option?.textContent??null,
            width:description.clientWidth,scrollWidth:description.scrollWidth,
            height:description.clientHeight,lineHeight:parseFloat(getComputedStyle(description).lineHeight),
            describedBy:select.getAttribute('aria-describedby')?.split(/\\s+/)||[],
            documentWidth:document.documentElement.clientWidth,documentScrollWidth:document.documentElement.scrollWidth};
    }''')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT/'tests/blackout-r34-browser-results.json')
    args = parser.parse_args()
    artifact = ROOT/'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
    build = json.loads((ROOT/'dist/build-manifest.json').read_text())
    expected = hashlib.sha256(artifact.read_bytes()).hexdigest()
    assert expected == build['htmlSha256']
    result = {'schema': 'ygo-blackout-r34-browser/v1', 'pass': False, 'buildId': build['buildId'],
        'htmlSha256': expected, 'checks': [], 'pageErrors': [], 'sourceInjection': False,
        'applicationApisReplaced': False, 'transport': 'NATIVE_HTTP_FOREIGN_REQUESTS_BLOCKED',
        'physicalDevicesTested': False, 'assistiveTechnologyTested': False, 'competitiveCertified': False}
    server, browser, started = None, None, time.monotonic()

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
            browser = runtime.chromium.launch(executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'), headless=True, args=['--no-sandbox'])
            context = browser.new_context(accept_downloads=True)
            context.route('**/*', lambda route: route.continue_() if urlparse(route.request.url).netloc == origin else route.abort())
            page = context.new_page()
            page.on('pageerror', lambda error: result['pageErrors'].append(str(error)))
            response = page.goto(url, wait_until='domcontentloaded')
            open_analysis_tools(page)
            manifest = ready(page)
            check('native_http_runs_exact_artifact_and_blackout_adapter', response.status == 200 and hashlib.sha256(response.body()).hexdigest() == expected and manifest['buildId'] == build['buildId'] and page.evaluate('()=>!!YGOSwordsoulBlackout.capabilities().normalTrapDestructionImplemented'))
            check('all_previous_example_ids_and_new_thirty_fifth_are_preserved', page.locator('#ygoExampleSelect option').count() == 35 and page.evaluate('()=>YGOScenarioExamples.list().slice(-3).map(x=>x.id)') == ['blackout-banish', 'droll-priority', 'blackout-normal'])
            initial = load_example(page)
            source = card(initial, 0, 'spelltrap', BLACKOUT)['uid']
            own = card(initial, 0, 'monster', MOYE)['uid']
            rivals = [card(initial, 1, 'monster', n)['uid'] for n in [ALEISTER, BEWD]]
            check('embedded_example_loads_declared_previous_turn_set_without_autoplay', initial['scenario'] is None and initial['current']['turn'] == 2 and locate(initial, source)[2]['setTurn'] == 1 and locate(initial, source)[2]['faceUp'] is False)
            choice, label = visible_choice(page, 'PRIORITY_ACTIVATE', effectId=EFFECT)
            check('activation_label_explains_no_cost_and_all_three_targets', all(text in label for text in ['Blackout', 'sin coste', 'Wyrm propio', 'dos objetivos rivales', 'Mo Ye', 'Aleister', 'Blue-Eyes']) and choice['action']['ownTargetUid'] == own and set(choice['action']['opponentTargetUids']) == set(rivals))
            current, _ = step(page, 'PRIORITY_ACTIVATE', effectId=EFFECT)
            activation = current['scenario']['actions'][-1]
            check('field_card_activation_spends_name_use_without_paying_or_destroying_targets', activation['paid'] == [] and current['current']['used']['BLACKOUT_DESTROY'] is True and locate(current, source)[1] == 'spelltrap' and locate(current, source)[2]['faceUp'] is True and all(locate(current, u)[1] == 'monster' for u in [own] + rivals))
            check('activation_origin_remains_spelltrap_and_uses_trap_card_speed_two', current['current']['duel']['priorityChain']['links'][-1]['kind'] == 'TRAP_CARD_ACTIVATION' and current['current']['duel']['priorityChain']['links'][-1]['activationOrigin']['zone'] == 'spelltrap' and current['current']['duel']['priorityChain']['links'][-1]['spellSpeed'] == 2)
            passes(page)
            _, label = visible_choice(page, 'PRIORITY_RESOLVE')
            check('resolution_label_distinguishes_destruction_from_banished_token_effect', 'Blackout' in label and 'destruir' in label and 'Ficha' not in label)
            current, _ = step(page, 'PRIORITY_RESOLVE')
            destruction = [e for e in current['scenario']['actions'][-1]['events'] if e['type'] == 'DESTROYED_BY_EFFECT']
            check('one_resolution_destroys_three_same_physical_targets_and_cleans_up_trap', {e['uid'] for e in destruction} == set([own] + rivals) and all(locate(current, u)[1] == 'gy' for u in [source, own] + rivals))
            check('destruction_preserves_owners_and_does_not_trigger_banished_token_effect', locate(current, own)[0] == 0 and all(locate(current, u)[0] == 1 for u in rivals) and not current['current']['used'].get('BLACKOUT_TOKEN') and not any(x.get('token') for z in current['current']['zones'] for x in z['monster']))
            completed = passes(page)
            check('completed_trace_replays_and_keeps_competitive_score_provisional', completed['scenario']['replay']['pass'] is True and completed['competitiveScore'] is None and completed['certified'] is False)
            with page.expect_download() as exported:
                page.locator('#ygoAdvancedExport').click()
            value = json.loads(Path(exported.value.path()).read_text())
            check('visible_export_contains_fixed_targets_zero_cost_and_destruction_trace', value == completed and any(a.get('effectId') == EFFECT and a.get('ownTargetUid') == own and a['paid'] == [] for a in value['scenario']['actions']))
            for _ in range(len(completed['scenario']['actions'])):
                undo(page)
            restored = report(page)
            check('undo_restores_same_targets_set_source_and_unused_name_budget', restored['current'] == initial['current'] and locate(restored, source)[2]['faceUp'] is False and not restored['current']['used'].get('BLACKOUT_DESTROY') and bool(choices(page, 'PRIORITY_ACTIVATE', effectId=EFFECT)))
            page.locator('#ygoAdvancedImport').set_input_files({'name': 'blackout-r34-trace.json', 'mimeType': 'application/json', 'buffer': json.dumps(value).encode()})
            page.wait_for_function("()=>document.getElementById('ygoAdvancedImport').value===''&&document.getElementById('ygoAdvancedStatus').textContent.startsWith('Informe reanudado:')")
            check('visible_reimport_reexecutes_identical_physical_destruction_history', report(page)['current'] == completed['current'] and report(page)['scenario'] == completed['scenario'])
            resumed_description = action_description(page)
            check('reimport_refreshes_complete_description_for_the_current_selected_action', resumed_description['selectedText'] is not None and resumed_description['text'] == resumed_description['selectedText'])
            forged = copy.deepcopy(value)
            next(a for a in forged['scenario']['actions'] if a.get('effectId') == EFFECT)['opponentTargetUids'][0] = own
            page.locator('#ygoAdvancedImport').set_input_files({'name': 'blackout-r34-forged.json', 'mimeType': 'application/json', 'buffer': json.dumps(forged).encode()})
            page.wait_for_function("()=>document.getElementById('ygoAdvancedImport').value===''&&document.getElementById('ygoAdvancedStatus').textContent.startsWith('No completado:')")
            check('forged_target_side_is_rejected_without_replacing_the_lab', report(page)['current'] == completed['current'] and report(page)['scenario'] == completed['scenario'])
            spark_initial = import_fixture(page, fixture(page, 'spark'))
            spark = card(spark_initial, 1, 'monster', SPARK)['uid']
            step(page, 'PRIORITY_ACTIVATE', effectId=EFFECT)
            step(page, 'PRIORITY_ACTIVATE', effectId='STARDUST_SPARK_PROTECTION', targetUid=spark)
            passes(page)
            step(page, 'PRIORITY_RESOLVE')
            protected, _ = step(page, 'PRIORITY_RESOLVE')
            check('visible_spark_response_prevents_one_target_destruction_without_cancelling_other_two', locate(protected, spark)[1] == 'monster' and locate(protected, spark)[2]['sparkProtection']['remaining'] == 0 and len([e for e in protected['scenario']['actions'][-1]['events'] if e['type'] == 'DESTROYED_BY_EFFECT']) == 2)
            passes(page)
            bale_initial = import_fixture(page, fixture(page, 'balelynx'))
            bale = card(bale_initial, 1, 'gy', BALELYNX)['uid']
            wolf = card(bale_initial, 1, 'monster', WOLF)['uid']
            gazelle = card(bale_initial, 1, 'monster', GAZELLE)['uid']
            step(page, 'PRIORITY_ACTIVATE', effectId=EFFECT)
            passes(page)
            check('replacement_decision_blocks_final_resolution_until_opponent_chooses', not choices(page, 'PRIORITY_RESOLVE') and bool(choices(page, REPLACE, player=1)))
            candidates = choices(page, REPLACE, player=1)
            selection = next(x['action']['selection'] for x in candidates if x['action'].get('selection', {}).get('providerId') == 'SALAMANGREAT_BALELYNX')
            _, label = visible_choice(page, REPLACE, player=1, selection=selection)
            check('replacement_label_explains_graveyard_banish_without_starting_another_chain', all(text in label for text in ['Balelynx', 'desterrar', 'Cementerio', 'sin iniciar otra cadena']))
            paid, _ = step(page, REPLACE, player=1, selection=selection)
            check('visible_replacement_moves_real_balelynx_and_records_one_physical_payment', locate(paid, bale)[1] == 'banished' and any(p.get('uid') == bale and p.get('kind') == 'REPLACEMENT_BANISH' for p in paid['scenario']['actions'][-1]['paid']))
            preserved, _ = step(page, 'PRIORITY_RESOLVE')
            check('single_balelynx_protects_both_simultaneous_salamangreat_targets', locate(preserved, wolf)[1] == locate(preserved, gazelle)[1] == 'monster' and len([e for e in preserved['scenario']['actions'][-1]['events'] if e['type'] == 'DESTROYED_BY_EFFECT']) == 1)
            final = passes(page)
            check('replacement_trace_replays_from_imported_declaration_and_preserves_provisional_scope', final['scenario']['replay']['pass'] is True and final['competitiveScore'] is None and final['certified'] is False)
            original_viewport = page.viewport_size
            page.set_viewport_size({'width': 320, 'height': 1000})
            import_fixture(page, fixture(page, 'three-targets'))
            page.locator('#ygoDuelActionFilter').fill('Blackout')
            target_choices = choices(page, 'PRIORITY_ACTIVATE', effectId=EFFECT)
            check('mobile_declared_fixture_exposes_three_distinct_legal_target_pairs', len(target_choices) == 3 and page.locator('#ygoDuelActions option').count() == 3 and len({tuple(x['action']['opponentTargetUids']) for x in target_choices}) == 3)
            descriptions = []
            selected_pair = None
            for choice in target_choices:
                page.locator('#ygoDuelActions').select_option(str(choice['index']))
                page.locator('#ygoDuelActionDescription').scroll_into_view_if_needed()
                detail = action_description(page)
                descriptions.append(detail)
                selected_pair = choice['action']['opponentTargetUids']
            result['mobileTargetDescriptions'] = descriptions
            check('mobile_selected_action_description_reveals_every_complete_target_pair', len({d['text'] for d in descriptions}) == 3 and all(d['text'] == d['selectedText'] and all(text in d['text'] for text in ['Blackout', 'sin coste', 'Wyrm propio', 'dos objetivos rivales', 'Mo Ye']) and d['width'] > 0 and d['scrollWidth'] <= d['width'] + 1 and d['height'] > d['lineHeight'] * 2 and d['documentScrollWidth'] <= d['documentWidth'] + 1 for d in descriptions) and page.locator('#ygoDuelActionDescription').is_visible() and all(set(['ygoDuelActionCount', 'ygoDuelActionDescription']).issubset(d['describedBy']) for d in descriptions))
            page.locator('#ygoDuelStep').click()
            page.wait_for_function('()=>YGOAdvancedWorkbench.report().scenario?.actions.length===1')
            chosen = report(page)['scenario']['actions'][-1]
            after_choice = action_description(page)
            check('executing_the_visible_mobile_pair_uses_it_and_clears_unavailable_blackout_choices', chosen['effectId'] == EFFECT and chosen['opponentTargetUids'] == selected_pair and page.locator('#ygoDuelActions option').count() == 0 and after_choice['selectedText'] is None and after_choice['text'].startswith('Sin acción seleccionada.') and all(name not in after_choice['text'] for name in ['Fish', 'Aleister', 'Blue-Eyes']))
            undo(page)
            after_undo = action_description(page)
            check('undo_rebuilds_the_complete_selected_action_description', page.locator('#ygoDuelActions option').count() == 3 and after_undo['selectedText'] is not None and after_undo['text'] == after_undo['selectedText'] and 'dos objetivos rivales' in after_undo['text'])
            previous_text = after_undo['text']
            page.locator('#ygoDuelActionFilter').fill('NO_ACTION_MATCHES_THIS_FILTER')
            empty = action_description(page)
            page.locator('#ygoDuelActionFilter').fill('Blackout')
            restored_description = action_description(page)
            check('filtering_clears_stale_action_text_and_restores_the_current_choice', empty['selectedText'] is None and empty['text'].startswith('Sin acción seleccionada.') and empty['text'] != previous_text and restored_description['selectedText'] is not None and restored_description['text'] == restored_description['selectedText'])
            page.set_viewport_size(original_viewport)
            check('no_page_errors_and_delivered_html_bytes_unchanged', not result['pageErrors'] and hashlib.sha256(artifact.read_bytes()).hexdigest() == expected)
            context.close()
            browser.close()
            browser = None
        result['pass'] = all(x['pass'] for x in result['checks'])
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

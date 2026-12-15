#!/usr/bin/env python3
"""Native HTTP Chromium witnesses for Chixiao's R31 add/banish choice.

The manifest-bound standalone document runs without source injection or API
replacement. A selected JSON file declares the decks, opening hands and turn;
rendered action controls perform every later summon, decline and resolution.
Only Mo Ye/Longyuan's reviewed face-up banish branch is exercised here.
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
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]
MOYE, LONGYUAN, CHIXIAO, DROLL = 20001443, 93490856, 69248256, 94145021
NORMALS = [23771716, 47372349, 97127906, 70924884, 64428736, 99785935,
           17968114, 42431843, 43230671, 89904598, 85639257, 75889523,
           48202661, 15025844]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def deck(main=(), extra=()):
    counts = {}
    for card_id in main:
        counts[card_id] = counts.get(card_id, 0) + 1
    left = 40 - sum(counts.values())
    for card_id in NORMALS:
        if not left:
            break
        if card_id not in counts:
            counts[card_id] = min(3, left)
            left -= counts[card_id]
    assert left == 0 and all(1 <= qty <= 3 for qty in counts.values())
    return {'main': [{'id': card_id, 'qty': qty} for card_id, qty in counts.items()],
            'extra': [{'id': card_id, 'qty': 1} for card_id in extra], 'side': []}


def copies(value):
    return [row['id'] for row in value['main'] for _ in range(row['qty'])]


def fixture(page, explicit=False):
    own, rival = deck([MOYE, LONGYUAN, LONGYUAN], [CHIXIAO]), deck([DROLL])
    hands = [[MOYE, LONGYUAN, NORMALS[0], NORMALS[0], NORMALS[0]],
             [DROLL, NORMALS[0], NORMALS[0], NORMALS[0], NORMALS[1]]]
    remaining = []
    for value, hand in zip([own, rival], hands):
        rows = copies(value)
        for card_id in hand:
            rows.remove(card_id)
        # Keep Longyuan out of the first draw for the joint-chain label witness.
        rows.sort(key=lambda card_id: card_id == LONGYUAN)
        remaining.append(rows)
    context = page.evaluate('()=>YGOScenarioExamples.get("invoked").context')
    context.update(duelMode=True, opponentPolicy='PASS', responseTypes=[], manualBothPlayers=True,
                   priorityMode=explicit, triggerOrderMode=explicit, damageStepMode=False)
    return {'schema': 'ygo-archetype-fixture/v1', 'name': 'R31 declared Chixiao browser fixture',
            'description': 'Opening hands and turn are assumptions; subsequent actions are replayed.',
            'deck': own, 'opponentDeck': rival, 'openingIds': hands[0],
            'opponentOpeningIds': hands[1], 'remainingDeckIds': remaining[0],
            'opponentRemainingDeckIds': remaining[1], 'context': context,
            'setup': {'turn': 2, 'activePlayer': 0, 'phase': 'MAIN 1', 'placements': []},
            'goal': {'requiredFieldIds': [CHIXIAO]}}


def report(page):
    return page.evaluate('()=>YGOAdvancedWorkbench.report()')


def locate(value, uid):
    for player, zones in enumerate(value['current']['zones']):
        for zone, rows in zones.items():
            for item in rows:
                if item['uid'] == uid:
                    return player, zone, item
    return None


def card(value, player, zone, card_id):
    return next(row for row in value['current']['zones'][player][zone]
                if int(row['card'].get('alias') or row['card']['id']) == card_id)


def ready(page):
    page.wait_for_function('''()=>window.YGOAdvancedWorkbench && window.YGOStableRelease
        && window.YGOScenarioExamples && document.getElementById('ygoDuelStep')''', timeout=60000)
    manifest = page.evaluate('''async()=>{
        await YGODataCatalog.ready; await YGOUIState.ready; await YGOComboWorkbench.ready;
        await YGOAdvancedWorkbench.ready; await YGOUpdates.ready;
        const result=await YGOUpdates.configure({automatic:false});
        if(!result.pass)throw Error(result.status);
        return YGO_BUILD_MANIFEST;
    }''')
    if page.locator('#ygoToolsToggle').count() and not page.locator('#ygoToolsPanel').evaluate('(el)=>el.open'):
        page.locator('#ygoToolsToggle').click()
    return manifest


def import_fixture(page, value):
    page.locator('#ygoCausalFile').set_input_files({'name': 'chixiao-r31-fixture.json',
        'mimeType': 'application/json', 'buffer': json.dumps(value).encode()})
    page.wait_for_function('''expected=>{
        const value=YGOComboWorkbench.report();
        return document.getElementById('ygoCausalFile').value===''
          && JSON.stringify(value.openingIds)===JSON.stringify(expected.openingIds)
          && JSON.stringify(value.setup)===JSON.stringify(expected.setup)
          && (value.scenarioContext.priorityMode===true)===expected.context.priorityMode;
    }''', arg=value, timeout=30000)
    page.locator('#ygoDuelInitialize').click()
    page.wait_for_function('''explicit=>{
        const value=YGOAdvancedWorkbench.report();
        return value.current?.turn===2 && value.scenario===null
          && (value.current.context.priorityMode===true)===explicit;
    }''', arg=value['context']['priorityMode'])
    return report(page)


def choices(page, kind, **criteria):
    return page.evaluate('''({kind,criteria})=>YGOAdvancedWorkbench.actions()
      .map((action,index)=>({action,index})).filter(({action:a})=>a.type===kind
        &&Object.entries(criteria).every(([key,value])=>{
          if(key==='banish')return (a.banish===true)===value;
          if(key==='resolutionBanish')return (a.resolutionChoice?.banish===true)===value;
          if(key==='resolutionUid')return a.resolutionChoice?.selectionUid===value;
          if(key==='noResponse')return !a.response&&!a.responseUid&&!(a.counterResponses||[]).length;
          return JSON.stringify(a[key])===JSON.stringify(value);
        }))''', {'kind': kind, 'criteria': criteria})


def visible_choice(page, kind, **criteria):
    page.locator('#ygoDuelActionFilter').fill(kind)
    found = choices(page, kind, **criteria)
    assert found, 'Missing legal action: ' + kind + ' ' + json.dumps(criteria)
    choice = found[0]
    option = page.locator('#ygoDuelActions option[value="' + str(choice['index']) + '"]')
    assert option.count() == 1, 'Legal action absent from the rendered selector'
    return choice, option.inner_text()


def step(page, kind, **criteria):
    selected, label = visible_choice(page, kind, **criteria)
    previous = len((report(page).get('scenario') or {}).get('actions', []))
    page.locator('#ygoDuelActions').select_option(str(selected['index']))
    page.locator('#ygoDuelStep').click()
    page.wait_for_function('''n=>(YGOAdvancedWorkbench.report().scenario?.actions.length||0)===n+1
      ||document.getElementById('ygoAdvancedStatus').textContent.startsWith('Transición rechazada:')''', arg=previous)
    value = report(page)
    assert value.get('scenario') and len(value['scenario']['actions']) == previous + 1, page.locator('#ygoAdvancedStatus').inner_text()
    assert value['scenario']['replay']['pass'] is True
    assert value['competitiveScore'] is None and value['certified'] is False
    assert value['scenario']['certified'] is False and value['scenario']['globalOptimalityProven'] is False
    return value, label


def undo(page):
    previous = len(report(page)['scenario']['actions'])
    page.locator('#ygoDuelUndo').click()
    page.wait_for_function('n=>(YGOAdvancedWorkbench.report().scenario?.actions.length||0)===n-1', arg=previous)
    return report(page)


def settle(page):
    for _ in range(16):
        value = report(page)
        assert not value['current'].get('duel', {}).get('triggerOrder'), 'Choose optional triggers explicitly'
        chain = value['current'].get('duel', {}).get('priorityChain')
        if not chain:
            return value
        step(page, 'PRIORITY_RESOLVE' if chain['stage'] == 'RESOLVE' else 'PRIORITY_PASS')
    raise AssertionError('Priority chain exceeded its bounded witness')


def physical_synchro(page, explicit=False):
    initial = import_fixture(page, fixture(page, explicit))
    moye = card(initial, 0, 'hand', MOYE)['uid']
    reveal = card(initial, 0, 'hand', LONGYUAN)['uid']
    target = card(initial, 0, 'deck', LONGYUAN)['uid']
    chixiao = card(initial, 0, 'extra', CHIXIAO)['uid']
    assert not initial['current']['used']
    assert all(event['type'] == 'DECLARED_STARTING_SCENARIO' for event in initial['current']['events'])
    step(page, 'NORMAL_SUMMON', sourceUid=moye, noResponse=True)
    if explicit:
        step(page, 'TRIGGER_ORDER_ACTIVATE', effectId='TRIGGER_MOYE_TOKEN', revealUid=reveal)
        token_state = settle(page)
    else:
        token_state, _ = step(page, 'MOYE_TOKEN', revealUid=reveal, noResponse=True)
    token = next(row['uid'] for row in token_state['current']['zones'][0]['monster'] if row.get('token'))
    summoned, _ = step(page, 'SYNCHRO_CHIXIAO', sourceUid=chixiao)
    assert locate(summoned, moye)[1] == 'gy' and locate(summoned, token) is None
    assert locate(summoned, chixiao)[1] == 'monster'
    assert locate(summoned, chixiao)[2]['properSummonType'] == 'SYNCHRO'
    last = summoned['scenario']['actions'][-1]
    assert {cost['uid'] for cost in last['paid']} == {moye, token}
    assert any(event['type'] == 'SYNCHRO_SUMMON' and event['uid'] == chixiao for event in last['events'])
    return summoned, target, chixiao


def run(url):
    assert urlparse(url).scheme in ('http', 'https'), 'Use a native HTTP(S) document; file origins are excluded'
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    artifact = (ROOT / build['output']).read_bytes()
    assert hashlib.sha256(artifact).hexdigest() == build['htmlSha256']
    checks, details, errors, blocked = [], {}, [], []
    result = {'schema': 'ygo-chixiao-r31-browser/v1', 'pass': False, 'buildId': build['buildId'],
              'htmlSha256': build['htmlSha256'], 'htmlBytes': len(artifact), 'checks': checks,
              'details': details, 'transport': 'NATIVE_HTTP_FOREIGN_ROUTES_BLOCKED',
              'scope': 'DECLARED_OPENINGS_VISIBLE_PHYSICAL_ACTIONS_NO_API_REPLACEMENT',
              'limitations': ['The decks, hands, initial turn and known remaining order are explicit declarations.',
                              'Only reviewed Mo Ye/Longyuan face-up banishment is witnessed; no general card-text engine or competitive certification.']}

    def check(name, passed, detail=None):
        checks.append({'name': name, 'pass': bool(passed)})
        if detail is not None:
            details[name] = detail
        print(name, 'PASS' if passed else 'FAIL', flush=True)
        assert passed, name

    with sync_playwright() as runtime:
        executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        browser = runtime.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'])
        result['browser'] = {'engine': 'chromium', 'version': browser.version}
        context = browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)

        def routes(route):
            if route.request.url == url:
                route.continue_()
            else:
                blocked.append(route.request.url)
                route.abort()

        context.route('**/*', routes)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        try:
            response = page.goto(url, wait_until='domcontentloaded')
            open_analysis_tools(page)
            delivered = ready(page)
            check('native_http_boots_exact_manifest_bound_delivered_bytes', response is not None
                  and hashlib.sha256(response.body()).hexdigest() == build['htmlSha256']
                  and delivered['buildId'] == build['buildId'])
            check('automatic_live_updates_are_disabled_through_the_real_api',
                  page.evaluate('()=>YGOUpdates.status().automatic') is False)

            pending, target, chixiao = physical_synchro(page)
            joint_hand, joint_hand_label = visible_choice(page, 'CHIXIAO_CL1_MOYE_CL2',
                                                          selectionUid=target, banish=False, noResponse=True)
            joint_banish, joint_banish_label = visible_choice(page, 'CHIXIAO_CL1_MOYE_CL2',
                                                              selectionUid=target, banish=True, noResponse=True)
            check('joint_chain_selector_distinguishes_hand_and_face_up_banish',
                  joint_hand['action'].get('banish') is not True
                  and joint_banish['action']['banish'] is True
                  and 'añadir a la mano' in joint_hand_label and 'desterrar boca arriba' in joint_banish_label
                  and joint_hand_label != joint_banish_label, [joint_hand_label, joint_banish_label])
            declined, _ = step(page, 'DECLINE_OPTIONAL_TRIGGER', triggerKind='MOYE_DRAW')
            assert any(event['type'] == 'DECLINE_OPTIONAL_TRIGGER' and event['kind'] == 'MOYE_DRAW'
                       for event in declined['scenario']['actions'][-1]['events'])
            _, hand_label = visible_choice(page, 'CHIXIAO_SEARCH', selectionUid=target, banish=False, noResponse=True)
            _, banish_label = visible_choice(page, 'CHIXIAO_SEARCH', selectionUid=target, banish=True, noResponse=True)
            check('single_trigger_selector_distinguishes_hand_and_face_up_banish',
                  'añadir del Deck a la mano' in hand_label and 'desterrar boca arriba desde el Deck' in banish_label
                  and hand_label != banish_label, [hand_label, banish_label])
            banished, _ = step(page, 'CHIXIAO_SEARCH', selectionUid=target, banish=True, noResponse=True)
            final_action = banished['scenario']['actions'][-1]
            hit = locate(banished, target)
            check('real_synchro_decline_then_banish_preserves_uid_and_opens_no_false_droll_window',
                  hit[0:2] == (0, 'banished') and hit[2]['faceDown'] is False
                  and len(banished['current']['zones'][0]['hand']) == 4
                  and not any(event['type'] == 'SEARCH' for event in final_action['events'])
                  and any(event['type'] == 'CHIXIAO_BANISH_FROM_DECK' and event['uid'] == target
                          and event['sourceUid'] == chixiao and event['faceUp'] is True
                          for event in final_action['events'])
                  and banished['current']['drollWindows'] == [] and not choices(page, 'DROLL_LOCK')
                  and card(banished, 1, 'hand', DROLL)['uid'], {'targetUid': target, 'sourceUid': chixiao})
            check('banish_consumes_shared_chixiao_budget_and_invalidates_known_deck_order',
                  banished['current']['used']['CHIXIAO_EFFECT'] is True
                  and 'MOYE_DRAW' not in banished['current']['used']
                  and banished['current']['deckOrderKnown'][0] is False
                  and not choices(page, 'CHIXIAO_NEGATE') and not choices(page, 'CHIXIAO_SEARCH'))

            with page.expect_download() as pending_download:
                page.locator('#ygoAdvancedExport').click()
            saved = json.loads(Path(pending_download.value.path()).read_text())
            check('visible_export_contains_reexecuted_banish_trace', saved == banished
                  and saved['scenario']['replay']['pass'] is True)
            restored = undo(page)
            check('undo_restores_same_deck_copy_trigger_and_unused_budget',
                  restored['current'] == declined['current'] and locate(restored, target)[1] == 'deck'
                  and not restored['current']['used'].get('CHIXIAO_EFFECT'))
            added, _ = step(page, 'CHIXIAO_SEARCH', selectionUid=target, banish=False, noResponse=True)
            check('old_hand_branch_still_moves_the_same_uid_and_opens_real_droll_window',
                  locate(added, target)[1] == 'hand'
                  and any(event['type'] == 'SEARCH' and event['uid'] == target for event in added['scenario']['actions'][-1]['events'])
                  and bool(added['current']['drollWindows']) and bool(choices(page, 'DROLL_LOCK')))
            undo(page)
            repeated, _ = step(page, 'CHIXIAO_SEARCH', selectionUid=target, banish=True, noResponse=True)
            check('visible_reexecution_reconstructs_identical_banish_state_and_trace', repeated == banished)

            def import_report(value, accepted, name):
                page.locator('#ygoAdvancedImport').set_input_files({'name': name + '.json',
                    'mimeType': 'application/json', 'buffer': json.dumps(value).encode()})
                prefix = 'Informe reanudado:' if accepted else 'No completado:'
                page.wait_for_function('''prefix=>document.getElementById('ygoAdvancedImport').value===''
                  &&document.getElementById('ygoAdvancedStatus').textContent.startsWith(prefix)''', arg=prefix)
                return report(page)

            undo(page)
            resumed = import_report(saved, True, 'chixiao-r31-export')
            check('visible_reimport_reexecutes_same_physical_banish_trace', resumed == saved)
            forged = copy.deepcopy(saved)
            forged['scenario']['actions'][-1]['banish'] = False
            preserved = import_report(forged, False, 'chixiao-r31-forged-mode')
            check('tampered_mode_is_rejected_without_replacing_lab', preserved == resumed)

            _, target, chixiao = physical_synchro(page, explicit=True)
            step(page, 'TRIGGER_ORDER_DECLINE', effectId='TRIGGER_MOYE_DRAW')
            activation, activation_label = step(page, 'TRIGGER_ORDER_ACTIVATE', effectId='TRIGGER_CHIXIAO_SEARCH')
            activation_action = activation['scenario']['actions'][-1]
            check('segoc_activation_defers_mode_and_card_until_resolution',
                  'al resolver' in activation_label and 'selectionUid' not in activation_action
                  and 'banish' not in activation_action and 'resolutionChoice' not in activation_action
                  and locate(activation, target)[1] == 'deck'
                  and activation['current']['used']['CHIXIAO_EFFECT'] is True, activation_label)
            step(page, 'PRIORITY_PASS')
            step(page, 'PRIORITY_PASS')
            _, resolve_hand_label = visible_choice(page, 'PRIORITY_RESOLVE', resolutionUid=target, resolutionBanish=False)
            _, resolve_banish_label = visible_choice(page, 'PRIORITY_RESOLVE', resolutionUid=target, resolutionBanish=True)
            check('segoc_resolution_selector_names_card_and_distinct_destinations',
                  'añadir del Deck a la mano' in resolve_hand_label
                  and 'desterrar boca arriba desde el Deck' in resolve_banish_label
                  and 'Longyuan' in resolve_hand_label and 'Longyuan' in resolve_banish_label
                  and resolve_hand_label != resolve_banish_label, [resolve_hand_label, resolve_banish_label])
            resolved, _ = step(page, 'PRIORITY_RESOLVE', resolutionUid=target, resolutionBanish=True)
            resolved = settle(page)
            check('segoc_resolution_physically_banishes_the_selected_copy_and_replays',
                  locate(resolved, target)[1] == 'banished' and locate(resolved, target)[2]['faceDown'] is False
                  and resolved['scenario']['replay']['pass'] is True
                  and any(event['type'] == 'CHIXIAO_BANISH_FROM_DECK' and event['uid'] == target
                          and event['faceUp'] is True for action in resolved['scenario']['actions'] for event in action['events'])
                  and not any(event['type'] == 'SEARCH' for action in resolved['scenario']['actions'] for event in action['events']))
            qualification = page.evaluate('''()=>({stable:YGOStableRelease.status().score,
                notes:YGOStableRelease.status().limitations,causal:YGOComboWorkbench.report(),
                text:document.getElementById('ygoCausalWorkbench').textContent})''')
            check('competitive_score_remains_provisional_and_uncertified',
                  qualification['stable']['certified'] is False and qualification['stable']['competitiveCertified'] is False
                  and qualification['causal']['competitiveScore'] is None and qualification['causal']['certified'] is False
                  and any('provisional' in note for note in qualification['notes'])
                  and 'puntuación competitiva sigue provisional' in qualification['text'])
            check('no_uncaught_page_errors', not errors, errors)
            result['pass'] = True
        except Exception:
            result['error'] = traceback.format_exc()
            result['pageErrors'] = errors
        finally:
            result['foreignRequestsBlocked'] = len(blocked)
            result['foreignRequests'] = blocked
            context.close()
            browser.close()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', help='Serve the exact delivered HTML over native HTTP(S).')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/chixiao-r31-browser-results.json')
    args = parser.parse_args()
    server = None
    try:
        url = args.url
        if not url:
            build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
            artifact = ROOT / build['output']
            server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(artifact.parent)))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/{artifact.name}'
        started = time.monotonic()
        result = run(url)
        result['elapsedSeconds'] = round(time.monotonic() - started, 2)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
        print(json.dumps({'pass': result['pass'], 'checks': len(result['checks']),
                          'seconds': result['elapsedSeconds'], 'output': str(args.output)}, ensure_ascii=False), flush=True)
        if result.get('error'):
            print(result['error'], flush=True)
        return 0 if result['pass'] else 1
    finally:
        if server:
            server.shutdown()
            server.server_close()


if __name__ == '__main__':
    raise SystemExit(main())

#!/usr/bin/env python3
"""Actual compiled-HTML Albaz adapter, physical Fusion history and SEGOC.

The Branded and turn-change prefix is prepared on detached states exclusively
through the document's registered execute/replay APIs, then imported through
the visible report input. Albaz and both departure decisions use DOM controls.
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
from chixiao_r31_browser import (
    QuietHandler, NORMALS, ready, report, card, locate, choices, visible_choice,
    step, import_fixture, deck,
)
from mirrorjade_departure_r37_browser import (
    ROOT, MIRRORJADE, LUBELLION, BRANDED, ALBAZ, DARK, EFFECT,
    delayed, finish_chain, albaz_registration,
)

ASH, ALBAZ_EFFECT = 14558127, 'PRIORITY_ALBAZ_FUSION'


def fixture(page):
    decks = [deck([ALBAZ, ASH], [MIRRORJADE]),
             deck([BRANDED, ASH, ALBAZ, DARK], [LUBELLION, MIRRORJADE])]
    hands = [[ALBAZ, ASH, *NORMALS[:3]], [BRANDED, ASH, *NORMALS[:3]]]
    remaining = []
    for value, hand in zip(decks, hands):
        physical = [row['id'] for row in value['main'] for _ in range(row['qty'])]
        for card_id in hand:
            physical.remove(card_id)
        remaining.append(physical)
    context = page.evaluate('()=>YGOScenarioExamples.get("invoked").context')
    context.update(duelMode=True, manualBothPlayers=True, opponentPolicy='PASS',
        responseTypes=[], priorityMode=True, triggerOrderMode=True, damageStepMode=False)
    return {'schema': 'ygo-archetype-fixture/v1',
        'name': 'R37 compiled Albaz priority and opposing real Fusion departure',
        'description': 'Declared decks/hands; Branded, turn change and all later actions freshly replay.',
        'deck': decks[0], 'opponentDeck': decks[1],
        'openingIds': hands[0], 'opponentOpeningIds': hands[1],
        'remainingDeckIds': remaining[0], 'opponentRemainingDeckIds': remaining[1],
        'context': context, 'setup': {'turn': 2, 'activePlayer': 1,
            'phase': 'MAIN 1', 'placements': []},
        'goal': {'requiredFieldIds': [MIRRORJADE]}}


PREPARE_PREFIX = '''()=>{
    const baseline=YGOAdvancedWorkbench.report(), E=YGOComboEngine, H=E.helpers;
    const original=JSON.stringify(baseline), initial=structuredClone(baseline.initial);
    let state=structuredClone(initial);const actions=[];
    const uid=(p,z,n)=>state.zones[p][z].find(x=>H.baseId(x)===n)?.uid;
    const run=(type,predicate=()=>true)=>{
        const action=E.enumerate(state).find(a=>a.type===type&&predicate(a));
        if(!action)throw Error('Missing physical prefix action '+type);
        const unchanged=JSON.stringify(state), result=E.execute(state,action);
        if(!result.pass)throw Error('Prefix transition rejected '+result.status);
        if(JSON.stringify(state)!==unchanged)throw Error('Execute mutated its prefix input');
        state=result.after;actions.push(result.action);return result;
    };
    const close=()=>{
        for(let guard=0;guard<24;guard++){
            if(state.duel?.triggerOrder)throw Error('Unchosen prefix optional trigger');
            const chain=state.duel?.priorityChain;if(!chain)return;
            run(chain.stage==='RESOLVE'?'PRIORITY_RESOLVE':'PRIORITY_PASS');
        }throw Error('Prefix closing bound');
    };
    const resolve=(predicate=()=>true)=>{
        if(state.duel?.priorityChain?.stage!=='RESOLVE'){
            run('PRIORITY_PASS');run('PRIORITY_PASS');
        }
        for(let guard=0;guard<12;guard++){
            if(state.duel?.priorityChain?.stage!=='RESOLVE')return;
            run('PRIORITY_RESOLVE',predicate);
        }throw Error('Prefix resolution bound');
    };
    const advance=(type,predicate=()=>true)=>{
        for(let guard=0;guard<10;guard++){
            if(E.enumerate(state).some(a=>a.type===type&&predicate(a)))return run(type,predicate);
            run('PRIORITY_PASS');
        }throw Error('Prefix phase bound '+type);
    };
    const rivalMirror=uid(1,'extra',44146295), ownMirror=uid(0,'extra',44146295);
    run('PRIORITY_ACTIVATE',a=>a.player===1&&a.effectId==='BRANDED_FUSION_LUBELLION');
    resolve();
    const lubellion=uid(1,'monster',70534340), discard=uid(1,'hand',14558127);
    run('TRIGGER_ORDER_ACTIVATE',a=>a.player===1&&
        a.effectId==='PRIORITY_LUBELLION_FUSION_MIRRORJADE'&&a.discardUid===discard);
    resolve(a=>a.resolutionChoice.materialUids.includes(lubellion));close();
    advance('DUEL_ADVANCE_PHASE',a=>a.toPhase==='END');close();
    advance('DUEL_NEXT_TURN');run('DUEL_DRAW_FOR_TURN');
    advance('DUEL_ADVANCE_PHASE',a=>a.toPhase==='STANDBY');
    advance('DUEL_ADVANCE_PHASE',a=>a.toPhase==='MAIN 1');close();
    const line={index:1,before:initial,after:state,state,actions,
        context:initial.context,deckFingerprint:initial.deckFingerprint,scope:E.version,
        certified:false,globalOptimalityProven:false};
    line.replay=E.replay(line,{deck:initial.provenance.deck});
    if(!line.replay.pass)throw Error('Prepared physical prefix replay rejected '+line.replay.status);
    if(JSON.stringify(YGOAdvancedWorkbench.report())!==original)throw Error('Prefix changed live lab');
    const prepared={...baseline,current:state,scenario:line,
        goalProgress:YGOComboWorkbench.goalProgress(state,baseline.goal)};
    // Match the workbench's exported JSON before crossing Playwright's
    // object bridge, which represents JavaScript undefined as Python None.
    const serialized=JSON.parse(JSON.stringify({report:prepared,summary:{
        steps:actions.length,replayPass:line.replay.pass,
        detachedExecuteInputsUnchanged:true,liveLabUnchanged:true,
        turn:state.turn,phase:state.phase,activePlayer:state.activePlayer,
        rivalMirror,ownMirror,albaz:uid(0,'hand',68468459),cost:uid(0,'hand',14558127),
        rivalFusionWitness:actions.some(a=>a.events.some(e=>e.type==='FUSION_SUMMON'&&e.uid===rivalMirror)),
        types:actions.map(a=>a.type)}}));
    const serializedReplay=E.replay(serialized.report.scenario,{deck:initial.provenance.deck});
    if(!serializedReplay.pass)throw Error('Serialized physical prefix replay rejected '+serializedReplay.status);
    serialized.summary.serializedReplayPass=serializedReplay.pass;
    return serialized;
}'''


def import_report(page, value, name, original_bytes=None):
    page.locator('#ygoAdvancedImport').set_input_files({'name': name,
        'mimeType': 'application/json', 'buffer': original_bytes if original_bytes is not None else json.dumps(value).encode()})
    page.wait_for_function("()=>document.getElementById('ygoAdvancedImport').value===''&&/^(Informe reanudado:|No completado:)/.test(document.getElementById('ygoAdvancedStatus').textContent)")
    status = page.locator('#ygoAdvancedStatus').inner_text()
    assert status.startswith('Informe reanudado:'), status
    return report(page)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT/'tests/albaz-priority-r37-browser-results.json')
    args = parser.parse_args()
    artifact = ROOT/'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
    build = json.loads((ROOT/'dist/build-manifest.json').read_text())
    expected = hashlib.sha256(artifact.read_bytes()).hexdigest()
    assert expected == build['htmlSha256']
    result = {'schema': 'ygo-albaz-priority-r37-browser/v1', 'pass': False,
        'buildId': build['buildId'], 'htmlSha256': expected, 'checks': [], 'pageErrors': [],
        'sourceInjection': False, 'applicationApisReplaced': False, 'liveStateDirectlyMutated': False,
        'preparation': 'DETACHED_STATES_REGISTERED_EXECUTE_AND_FRESH_OPENING_REPLAY',
        'transport': 'NATIVE_HTTP_FOREIGN_REQUESTS_BLOCKED',
        'limitations': ['Decks and hands are declared assumptions; subsequent transitions freshly replay.',
            'The detached Branded/turn prefix uses the compiled document APIs; Albaz and optional departure choices use visible controls.',
            'Only the registered player-zero Albaz recipe and Chromium are exercised; no general rules or competitive certification.']}
    server, browser, page, started = None, None, None, time.monotonic()

    def check(name, condition):
        result['checks'].append({'name': name, 'pass': bool(condition)})
        print(name, 'PASS' if condition else 'FAIL', flush=True)
        assert condition, name

    try:
        if args.url:
            url = args.url
        else:
            server = ThreadingHTTPServer(('127.0.0.1', 0),
                functools.partial(QuietHandler, directory=str(ROOT/'dist')))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/{artifact.name}'
        origin = urlparse(url).netloc
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(
                executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'),
                headless=True, args=['--no-sandbox'])
            context = browser.new_context(accept_downloads=True)
            context.route('**/*', lambda route: route.continue_()
                if urlparse(route.request.url).netloc == origin else route.abort())
            page = context.new_page()
            page.on('pageerror', lambda error: result['pageErrors'].append(str(error)))
            response = page.goto(url, wait_until='domcontentloaded')
            manifest = ready(page)
            installed = albaz_registration(page)
            result['installedAlbazAdapter'] = installed
            check('exact_standalone_installs_real_albaz_priority_effect_and_segoc_profile',
                response.status == 200 and hashlib.sha256(response.body()).hexdigest() == expected
                and manifest['buildId'] == build['buildId']
                and installed['effect'] is not None and installed['trigger'] is not None
                and installed['effect']['cardId'] == installed['trigger']['cardId'] == ALBAZ
                and installed['effect']['kind'] == 'MONSTER_EFFECT'
                and installed['effect']['spellSpeed'] == 1
                and installed['trigger']['mandatory'] is False
                and installed['trigger']['activationZones'] == ['monster'])
            initial = import_fixture(page, fixture(page))
            prepared = page.evaluate(PREPARE_PREFIX)
            result['physicalPrefix'] = prepared['summary']
            ids = prepared['summary']
            check('compiled_execute_prepares_real_opposing_fusion_and_turn_three_without_changing_live_lab',
                ids['replayPass'] is True and ids['serializedReplayPass'] is True
                and ids['rivalFusionWitness'] is True
                and ids['detachedExecuteInputsUnchanged'] is True and ids['liveLabUnchanged'] is True
                and ids['steps'] > 0 and ids['turn'] == 3 and ids['activePlayer'] == 0
                and ids['phase'] == 'MAIN 1' and report(page) == initial)
            current = import_report(page, prepared['report'], 'albaz-r37-prepared-physical-prefix.json')
            check('visible_import_freshly_replays_physical_prefix_and_preserves_opposing_fusion_qualification',
                current['current'] == prepared['report']['current']
                and current['scenario']['actions'] == prepared['report']['scenario']['actions']
                and current['initial'] == initial['initial']
                and current['scenario']['replay']['pass'] is True
                and locate(current, ids['rivalMirror'])[0:2] == (1, 'monster')
                and locate(current, ids['rivalMirror'])[2]['summonType'] == 'FUSION'
                and locate(current, ids['rivalMirror'])[2]['properlySummoned'] is True
                and locate(current, ids['ownMirror'])[1] == 'extra')
            summoned, _ = step(page, 'BRANDED_NORMAL_SUMMON_ALBAZ', sourceUid=ids['albaz'])
            choice, label = visible_choice(page, 'TRIGGER_ORDER_ACTIVATE',
                effectId=ALBAZ_EFFECT, discardUid=ids['cost'])
            check('real_visible_normal_summon_opens_optional_albaz_trigger_with_real_discard',
                locate(summoned, ids['albaz'])[0:2] == (0, 'monster')
                and choice['action']['sourceUid'] == ids['albaz'] and choice['action']['player'] == 0
                and 'Albaz' in label and 'descartar' in label
                and bool(choices(page, 'TRIGGER_ORDER_DECLINE', effectId=ALBAZ_EFFECT))
                and not choices(page, 'TRIGGER_ORDER_ACTIVATE', effectId=EFFECT))
            activated, _ = step(page, 'TRIGGER_ORDER_ACTIVATE',
                effectId=ALBAZ_EFFECT, discardUid=ids['cost'])
            link = activated['current']['duel']['priorityChain']['links'][-1]
            check('albaz_activation_pays_one_physical_discard_and_name_use_without_moving_materials',
                locate(activated, ids['cost'])[0:2] == (0, 'gy')
                and activated['current']['used']['ALBAZ_FUSION'] is True
                and activated['scenario']['actions'][-1]['paid'] == [{
                    'kind': 'DISCARD', 'uid': ids['cost'], 'player': 0, 'from': 'hand', 'to': 'gy'}]
                and locate(activated, ids['albaz'])[1] == locate(activated, ids['rivalMirror'])[1] == 'monster'
                and locate(activated, ids['ownMirror'])[1] == 'extra'
                and link['kind'] == 'MONSTER_EFFECT' and link['spellSpeed'] == 1
                and link['activationOrigin']['zone'] == 'monster'
                and not {'materialUids', 'fusionUid', 'targetUid', 'targetUids'} & set(link['choice']))
            step(page, 'PRIORITY_PASS')
            step(page, 'PRIORITY_PASS')
            resolutions = choices(page, 'PRIORITY_RESOLVE')
            check('albaz_selects_its_exact_source_and_opposing_fusion_at_resolution_before_departure_offer',
                len(resolutions) > 0 and all(c['action']['resolutionChoice']['materialUids']
                    == [ids['albaz'], ids['rivalMirror']] for c in resolutions)
                and not choices(page, 'TRIGGER_ORDER_ACTIVATE', effectId=EFFECT)
                and not choices(page, 'TRIGGER_ORDER_DECLINE', effectId=EFFECT)
                and locate(report(page), ids['rivalMirror'])[1] == 'monster')
            offered, _ = step(page, 'PRIORITY_RESOLVE')
            departure, _ = visible_choice(page, 'TRIGGER_ORDER_ACTIVATE', player=1, effectId=EFFECT)
            material_events = [e for e in offered['scenario']['actions'][-1]['events']
                if e['type'] == 'SENT_TO_GY_AS_FUSION_MATERIAL']
            check('one_albaz_resolution_preserves_owners_and_offers_rival_departure_after_chain',
                locate(offered, ids['albaz'])[0:2] == (0, 'gy')
                and locate(offered, ids['rivalMirror'])[0:2] == (1, 'gy')
                and locate(offered, ids['ownMirror'])[0:2] == (0, 'monster')
                and locate(offered, ids['ownMirror'])[2]['summonType'] == 'FUSION'
                and {e['uid'] for e in material_events} == {ids['albaz'], ids['rivalMirror']}
                and all(e['effect'] == 'ALBAZ_FUSION' for e in material_events)
                and departure['action']['sourceUid'] == ids['rivalMirror']
                and bool(choices(page, 'TRIGGER_ORDER_DECLINE', player=1, effectId=EFFECT))
                and len(delayed(offered)) == 0 and offered['scenario']['replay']['pass'] is True)
            pending_offer = copy.deepcopy(offered)
            accepted, _ = step(page, 'TRIGGER_ORDER_ACTIVATE', player=1, effectId=EFFECT)
            check('opposing_departure_activation_waits_for_its_own_chain_resolution',
                len(delayed(accepted)) == 0
                and accepted['current']['duel']['priorityChain']['links'][-1]['activationOrigin']['zone'] == 'gy')
            completed = finish_chain(page)
            check('opposing_departure_schedules_current_turn_once_and_keeps_albaz_discard_and_use',
                len(delayed(completed)) == 1 and delayed(completed)[0]['player'] == 1
                and delayed(completed)[0]['sourceUid'] == ids['rivalMirror']
                and delayed(completed)[0]['scheduledTurn'] == 3
                and locate(completed, ids['cost'])[1] == 'gy'
                and completed['current']['used']['ALBAZ_FUSION'] is True
                and completed['scenario']['replay']['pass'] is True
                and completed['competitiveScore'] is None and completed['certified'] is False)
            with page.expect_download() as exported:
                page.locator('#ygoAdvancedExport').click()
            exported_bytes = Path(exported.value.path()).read_bytes()
            exported_value = json.loads(exported_bytes)
            result['nativeExport'] = {'bytes': len(exported_bytes),
                'sha256': hashlib.sha256(exported_bytes).hexdigest(),
                'sameDownloadedBytesImported': True, 'importLimitBytes': 12*1024*1024}
            check('visible_export_contains_exact_fusion_materials_cost_and_valid_opening_replay',
                exported_value == completed and len(exported_bytes) <= 12*1024*1024
                and exported_value['scenario']['replay']['pass'] is True)
            restored = import_report(page, exported_value, 'albaz-r37-valid-complete.json',
                                     original_bytes=exported_bytes)
            check('visible_reimport_reexecutes_the_complete_albaz_and_departure_history', restored == completed)
            forged = copy.deepcopy(exported_value)
            resolution = next(a for a in forged['scenario']['actions'] if a['type'] == 'PRIORITY_RESOLVE'
                and any(e['type'] == 'FUSION_SUMMON' and e.get('effect') == 'ALBAZ_FUSION'
                    for e in a['events']))
            resolution['resolutionChoice']['materialUids'][1] = ids['albaz']
            page.locator('#ygoAdvancedImport').set_input_files({'name': 'albaz-r37-forged-material.json',
                'mimeType': 'application/json', 'buffer': json.dumps(forged).encode()})
            page.wait_for_function("()=>document.getElementById('ygoAdvancedImport').value===''&&document.getElementById('ygoAdvancedStatus').textContent.startsWith('No completado:')")
            check('visible_import_rejects_forged_opposing_material_without_changing_the_lab', report(page) == completed)
            restored_offer = import_report(page, pending_offer, 'albaz-r37-replay-before-departure-choice.json')
            assert restored_offer == pending_offer
            declined, _ = step(page, 'TRIGGER_ORDER_DECLINE', player=1, effectId=EFFECT)
            declined = finish_chain(page)
            check('same_physical_departure_may_be_explicitly_declined_without_automatic_schedule',
                len(delayed(declined)) == 0 and locate(declined, ids['rivalMirror'])[0:2] == (1, 'gy')
                and locate(declined, ids['ownMirror'])[0:2] == (0, 'monster')
                and locate(declined, ids['cost'])[1] == 'gy'
                and declined['current']['used']['ALBAZ_FUSION'] is True
                and any(e['type'] == 'TRIGGER_ORDER_DECLINED' and e.get('effectId') == EFFECT
                    for a in declined['scenario']['actions'] for e in a['events'])
                and declined['scenario']['replay']['pass'] is True)
            check('no_page_errors_and_compiled_artifact_bytes_unchanged',
                not result['pageErrors'] and hashlib.sha256(artifact.read_bytes()).hexdigest() == expected)
            context.close()
            browser.close()
            browser = None
        result['pass'] = all(row['pass'] for row in result['checks'])
    except Exception as error:
        result['error'] = {'type': type(error).__name__, 'message': str(error), 'traceback': traceback.format_exc()}
        if page is not None and not page.is_closed():
            try:
                result['advancedStatus'] = page.locator('#ygoAdvancedStatus').inner_text()
            except Exception:
                pass
        if not any(not row['pass'] for row in result['checks']):
            result['checks'].append({'name': 'browser_workflow_completes', 'pass': False})
            print('browser_workflow_completes FAIL', flush=True)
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
        result['passed'] = sum(row['pass'] for row in result['checks'])
        result['failed'] = sum(not row['pass'] for row in result['checks'])
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': result['pass'], 'checks': len(result['checks']),
        'passed': result['passed'], 'failed': result['failed'], 'output': str(args.output)}), flush=True)
    return 0 if result['pass'] else 1


if __name__ == '__main__':
    raise SystemExit(main())

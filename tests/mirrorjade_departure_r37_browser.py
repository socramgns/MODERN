#!/usr/bin/env python3
"""Manifest-bound Chromium witnesses for Mirrorjade's optional departure.

An imported fixture declares decks, hands and unrelated previous field cards.
Rendered controls execute Branded -> Lubellion -> Mirrorjade, the opposing
Blackout, the optional SEGOC decision, responses and the delayed End Phase step.
No application source, API or live duel state is replaced by this suite.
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
    QuietHandler, NORMALS, ready, report, card, locate, choices,
    visible_choice, step, undo, import_fixture, deck,
)

ROOT = Path(__file__).resolve().parents[1]
MIRRORJADE, LUBELLION, BRANDED = 44146295, 70534340, 44362883
ALBAZ, DARK, BLACKOUT, MOYE = 68468459, 46986414, 14821890, 20001443
BEWD, SPIRIT, MECHABA = 89631139, 59822133, 75286621
EFFECT, DESTRUCTION = 'TRIGGER_MIRRORJADE_DEPARTURE', 'ACTIVATE_SWORDSOUL_BLACKOUT'
END = 'DUEL_RESOLVE_MIRRORJADE_END_DESTRUCTION'


def fixture(page, player=1, responder=None, declared_mirror=False):
    other = 1 - player
    hands = [NORMALS[:5], NORMALS[:5]]
    hands[player] = [BRANDED, *NORMALS[:4]]
    placements = [
        {'player': other, 'cardId': BLACKOUT, 'from': 'deck',
         'zone': 'spelltrap', 'zoneIndex': 0, 'faceUp': False, 'setTurn': 1},
        {'player': other, 'cardId': MOYE, 'from': 'deck', 'zone': 'monster',
         'zoneIndex': 0, 'faceUp': True, 'position': 'ATTACK', 'summonTurn': 1},
        {'player': other, 'cardId': NORMALS[5], 'from': 'deck', 'zone': 'monster',
         'zoneIndex': 1, 'faceUp': True, 'position': 'ATTACK', 'summonTurn': 1},
        {'player': player, 'cardId': BEWD, 'from': 'deck', 'zone': 'monster',
         'zoneIndex': 1, 'faceUp': True, 'position': 'ATTACK', 'summonTurn': 1},
    ]
    if responder:
        placements.append({'player': other, 'cardId': responder, 'from': 'extra',
            'zone': 'monster', 'zoneIndex': 2, 'faceUp': True,
            'position': 'ATTACK', 'summonTurn': 1})
    if declared_mirror:
        placements.append({'player': player, 'cardId': MIRRORJADE, 'from': 'extra',
            'zone': 'monster', 'zoneIndex': 0, 'faceUp': True,
            'position': 'ATTACK', 'summonTurn': 1, 'properlySummoned': True,
            'declaredSummonType': 'FUSION'})
    decks, remaining = [], []
    for p in [0, 1]:
        # The shared helper supplies filler Normals at up to three copies;
        # reserving one of each in main would underfill this 40-card deck.
        main = [*[n for n in hands[p] if n not in NORMALS],
                *[row['cardId'] for row in placements
                  if row['player'] == p and row['from'] == 'deck']]
        if p == player:
            main += [ALBAZ, DARK]
        extra = ([LUBELLION, MIRRORJADE] if p == player else [])
        if p == other and responder:
            extra.append(responder)
        value = deck(main, extra)
        physical = [row['id'] for row in value['main'] for _ in range(row['qty'])]
        for card_id in hands[p]:
            physical.remove(card_id)
        decks.append(value)
        remaining.append(physical)
    context = page.evaluate('()=>YGOScenarioExamples.get("invoked").context')
    context.update(duelMode=True, manualBothPlayers=True,
        opponentPolicy='RESPONSES_EXPLICIT', responseTypes=['SPIRIT', 'MECHABA'],
        priorityMode=True, triggerOrderMode=True, damageStepMode=False)
    return {'schema': 'ygo-archetype-fixture/v1',
        'name': 'R37 real Fusion and optional Mirrorjade departure browser fixture',
        'description': 'Decks, hands and initial fields are declared; subsequent transitions replay.',
        'deck': decks[0], 'opponentDeck': decks[1],
        'openingIds': hands[0], 'opponentOpeningIds': hands[1],
        'remainingDeckIds': remaining[0], 'opponentRemainingDeckIds': remaining[1],
        'context': context,
        'setup': {'turn': 2, 'activePlayer': player, 'phase': 'MAIN 1', 'placements': placements},
        'goal': {'requiredFieldIds': [NORMALS[5]]}}


def finish_chain(page, stop_for_trigger=False):
    for _ in range(24):
        value = report(page)
        if value['current'].get('duel', {}).get('triggerOrder'):
            assert stop_for_trigger, 'Optional trigger must be selected explicitly'
            return value
        chain = value['current'].get('duel', {}).get('priorityChain')
        if not chain:
            return value
        step(page, 'PRIORITY_RESOLVE' if chain['stage'] == 'RESOLVE' else 'PRIORITY_PASS')
    raise AssertionError('Priority chain exceeded the bounded browser witness')


def fusion(page, player=1, responder=None):
    initial = import_fixture(page, fixture(page, player, responder))
    mirror = card(initial, player, 'extra', MIRRORJADE)['uid']
    step(page, 'PRIORITY_ACTIVATE', player=player, effectId='BRANDED_FUSION_LUBELLION')
    finish_chain(page, stop_for_trigger=True)
    step(page, 'TRIGGER_ORDER_ACTIVATE', player=player,
         effectId='PRIORITY_LUBELLION_FUSION_MIRRORJADE')
    fused = finish_chain(page)
    physical = locate(fused, mirror)
    assert physical[0] == player and physical[1] == 'monster'
    assert physical[2]['summonType'] == physical[2]['properSummonType'] == 'FUSION'
    assert physical[2]['properlySummoned'] is True
    assert any(e['type'] == 'FUSION_SUMMON' and e.get('uid') == mirror
               for a in fused['scenario']['actions'] for e in a['events'])
    return initial, fused, mirror


def blackout(page, mirror, player=1):
    other = 1 - player
    # A new idle window belongs to the active player; hand it to Blackout's owner.
    if not choices(page, 'PRIORITY_ACTIVATE', player=other, effectId=DESTRUCTION):
        step(page, 'PRIORITY_PASS', player=player)
    selected = choices(page, 'PRIORITY_ACTIVATE', player=other, effectId=DESTRUCTION)
    assert any(mirror in c['action']['opponentTargetUids'] for c in selected)
    own = card(report(page), other, 'monster', MOYE)['uid']
    step(page, 'PRIORITY_ACTIVATE', player=other, effectId=DESTRUCTION, ownTargetUid=own)
    assert not choices(page, 'TRIGGER_ORDER_ACTIVATE', effectId=EFFECT)
    assert not choices(page, 'TRIGGER_ORDER_DECLINE', effectId=EFFECT)
    assert locate(report(page), mirror)[1] == 'monster'
    step(page, 'PRIORITY_PASS')
    step(page, 'PRIORITY_PASS')
    assert not choices(page, 'TRIGGER_ORDER_ACTIVATE', effectId=EFFECT)
    destroyed, _ = step(page, 'PRIORITY_RESOLVE')
    assert locate(destroyed, mirror)[1] == 'gy'
    assert locate(destroyed, own)[1] == 'gy'
    assert any(e['type'] == 'DESTROYED_BY_EFFECT' and e.get('uid') == mirror
               for e in destroyed['scenario']['actions'][-1]['events'])
    return destroyed


def enter_end(page):
    finish_chain(page)
    for _ in range(5):
        if choices(page, 'DUEL_ADVANCE_PHASE', toPhase='END'):
            break
        step(page, 'PRIORITY_PASS')
    step(page, 'DUEL_ADVANCE_PHASE', toPhase='END')
    return finish_chain(page)


def delayed(value):
    return [effect for effect in value['current'].get('delayedEffects', [])
            if effect['kind'] == 'MIRRORJADE_END_PHASE_DESTROY']


def albaz_registration(page):
    """Read installed registries, independently of the advertised capability."""
    return page.evaluate('''()=>({
        effect:YGOPriorityChain.effectMetadata('PRIORITY_ALBAZ_FUSION')||null,
        trigger:YGOTriggerOrder.capabilities().profiles.find(
            p=>p.kind==='ALBAZ_FUSION'&&p.effectId==='PRIORITY_ALBAZ_FUSION')||null
    })''')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT/'tests/mirrorjade-departure-r37-browser-results.json')
    args = parser.parse_args()
    artifact = ROOT/'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
    build = json.loads((ROOT/'dist/build-manifest.json').read_text())
    expected = hashlib.sha256(artifact.read_bytes()).hexdigest()
    assert expected == build['htmlSha256']
    result = {'schema': 'ygo-mirrorjade-departure-r37-browser/v1', 'pass': False,
        'buildId': build['buildId'], 'htmlSha256': expected, 'checks': [], 'pageErrors': [],
        'sourceInjection': False, 'applicationApisReplaced': False, 'liveStateMutated': False,
        'transport': 'NATIVE_HTTP_FOREIGN_REQUESTS_BLOCKED',
        'scope': 'Registered public departure after witnessed Fusion and opposing Blackout; explicit SEGOC and current-turn delayed destruction.',
        'limitations': ['Decks, hands and unrelated starting field cards are declared assumptions.',
            'Only Chromium and registered transitions are exercised; no general TCG completeness is claimed.',
            'Physical devices, assistive technology and competitive certification are outside this test.']}
    server, browser, started = None, None, time.monotonic()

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
            capabilities = page.evaluate('()=>YGOMirrorjadeDeparture.capabilities()')
            result['admittedScope'] = capabilities
            result['runtimeInventory'] = page.evaluate('''async()=>{
                await YGOCardCoverage.ready;
                const registry=YGOCardCoverage.registry(), priority=YGOPriorityChain.capabilities(),
                    examples=YGOScenarioExamples.list(), core=YGOComboEngine.capabilities();
                const pairs=registry.flatMap(row=>(row.actions||[]).map(action=>[row.id,action.id]));
                return {coverageRegistryLength:registry.length,
                    coverageActionAssociations:pairs.length,
                    uniqueCardActionPairs:new Set(pairs.map(pair=>JSON.stringify(pair))).size,
                    priorityEffectsLength:priority.effects.length,
                    scenarioExamplesLength:examples.length,
                    coreArchetypes:core.archetypes||[],
                    coreArchetypesLength:(core.archetypes||[]).length,
                    apis:{coverage:'YGOCardCoverage.registry()',
                        priority:'YGOPriorityChain.capabilities().effects',
                        examples:'YGOScenarioExamples.list()',
                        coreArchetypes:'YGOComboEngine.capabilities().archetypes'}};
            }''')
            check('exact_manifest_bound_standalone_runs_real_optional_departure_adapter',
                response.status == 200 and hashlib.sha256(response.body()).hexdigest() == expected
                and manifest['buildId'] == build['buildId'] and capabilities['optional'] is True
                and capabilities['effectId'] == EFFECT and capabilities['requiresFusionSummoned'] is True
                and capabilities['printedDepartureUseLimit'] is None)
            installed_albaz = albaz_registration(page)
            result['installedAlbazAdapter'] = installed_albaz
            check('compiled_html_installs_actual_albaz_priority_effect_and_segoc_profile_after_ready',
                installed_albaz['effect'] is not None and installed_albaz['trigger'] is not None
                and installed_albaz['effect']['cardId'] == ALBAZ
                and installed_albaz['effect']['kind'] == 'MONSTER_EFFECT'
                and installed_albaz['effect']['spellSpeed'] == 1
                and installed_albaz['trigger']['cardId'] == ALBAZ
                and installed_albaz['trigger']['mandatory'] is False
                and installed_albaz['trigger']['activationZones'] == ['monster'])

            initial, fused, mirror = fusion(page)
            survivor = card(fused, 0, 'monster', NORMALS[5])['uid']
            check('visible_branded_and_lubellion_steps_physically_fusion_summon_same_extra_copy',
                locate(initial, mirror)[1] == 'extra' and locate(fused, mirror)[1] == 'monster'
                and fused['scenario']['replay']['pass'] is True)
            offered = blackout(page, mirror)
            act, activate_label = visible_choice(page, 'TRIGGER_ORDER_ACTIVATE', effectId=EFFECT)
            decline, decline_label = visible_choice(page, 'TRIGGER_ORDER_DECLINE', effectId=EFFECT)
            check('blackout_completes_before_optional_activate_or_decline_is_offered_in_public_selector',
                act['action']['sourceUid'] == decline['action']['sourceUid'] == mirror
                and act['action']['player'] == decline['action']['player'] == 1
                and 'Mirrorjade' in activate_label and 'Mirrorjade' in decline_label
                and len(delayed(offered)) == 0
                and not any(link['effectId'] == DESTRUCTION and not link['resolved']
                    for link in offered['current'].get('duel', {}).get('priorityChain', {}).get('links', [])))

            before_search = report(page)
            search = page.evaluate('''async()=>{
                const baseline=YGOAdvancedWorkbench.report(), origin=baseline.current;
                const found=await YGOComboEngine.search(origin,{maxDepth:8,maxStates:800,
                    maxMs:12000,checkCurrentDeck:false,replayPrefix:baseline.scenario,
                    goal:s=>(s.delayedEffects||[]).some(e=>e.kind==='MIRRORJADE_END_PHASE_DESTROY')});
                return {pass:found.pass,status:found.status,
                    globalOptimalityProven:found.globalOptimalityProven,
                    globalEnumerationComplete:found.globalEnumerationComplete,
                    lines:(found.lines||[]).map(line=>{
                        const prefix=baseline.scenario.actions;
                        const proof=YGOComboEngine.replay(line,{deck:origin.provenance.deck});
                        return {replay:{pass:proof.pass,status:proof.status},
                            openingMatches:JSON.stringify(line.before)===JSON.stringify(baseline.initial),
                            prefixMatches:JSON.stringify(line.actions.slice(0,prefix.length))===JSON.stringify(prefix),
                            originalPrefixSteps:prefix.length,combinedSteps:line.actions.length,
                            actions:line.actions.slice(prefix.length).map(a=>({type:a.type,effectId:a.effectId})),
                            hasDelayed:(line.after.delayedEffects||[]).some(e=>e.kind==='MIRRORJADE_END_PHASE_DESTROY')};
                    })};
            }''')
            result['boundedSearch'] = search
            check('bounded_search_finds_explicit_activation_and_fresh_replay_without_changing_the_lab',
                search['pass'] is True and len(search['lines']) > 0
                and search['globalOptimalityProven'] is False
                and search['globalEnumerationComplete'] is False
                and all(line['replay']['pass'] is True and line['hasDelayed']
                    and line['openingMatches'] is True and line['prefixMatches'] is True
                    and line['combinedSteps'] == line['originalPrefixSteps'] + len(line['actions'])
                    and any(a['type'] == 'TRIGGER_ORDER_ACTIVATE' and a.get('effectId') == EFFECT
                        for a in line['actions']) for line in search['lines'])
                and report(page) == before_search)
            forged_search = page.evaluate('''async()=>{
                const value=YGOAdvancedWorkbench.report(), prefix=structuredClone(value.scenario);
                prefix.after.turn+=1;
                const result=await YGOComboEngine.search(value.current,{maxDepth:8,maxStates:800,
                    maxMs:12000,checkCurrentDeck:false,replayPrefix:prefix,
                    goal:s=>(s.delayedEffects||[]).some(e=>e.kind==='MIRRORJADE_END_PHASE_DESTROY')});
                return {pass:result.pass,status:result.status,lineCount:(result.lines||[]).length};
            }''')
            result['forgedSearchPrefix'] = forged_search
            check('search_rejects_forged_prefix_final_state_without_changing_the_lab',
                forged_search['pass'] is False and forged_search['lineCount'] == 0
                and forged_search['status'] == 'SEARCH_REPLAY_PREFIX_INVALID'
                and report(page) == before_search)

            activated, _ = step(page, 'TRIGGER_ORDER_ACTIVATE', effectId=EFFECT)
            check('optional_activation_starts_a_gy_monster_effect_and_schedules_nothing_until_resolution',
                len(delayed(activated)) == 0
                and activated['current']['duel']['priorityChain']['links'][-1]['activationOrigin']['zone'] == 'gy'
                and activated['current']['duel']['priorityChain']['links'][-1]['spellSpeed'] == 1)
            scheduled = finish_chain(page)
            check('resolved_departure_schedules_once_for_current_turn_without_target_or_name_budget',
                len(delayed(scheduled)) == 1 and delayed(scheduled)[0]['player'] == 1
                and delayed(scheduled)[0]['sourceUid'] == mirror
                and delayed(scheduled)[0]['scheduledTurn'] == scheduled['current']['turn'] == 2
                and not {'targetUid', 'targetUids'} & set(delayed(scheduled)[0])
                and not any('DEPARTURE' in key for key in scheduled['current']['used'])
                and locate(scheduled, survivor)[1] == 'monster' and not choices(page, END))
            end_ready = enter_end(page)
            _, end_label = visible_choice(page, END, player=1, sourceUid=mirror)
            check('end_phase_exposes_separate_delayed_resolution_and_blocks_turn_end',
                end_ready['current']['phase'] == 'END' and 'Mirrorjade' in end_label
                and not choices(page, 'DUEL_NEXT_TURN')
                and not choices(page, 'PRIORITY_ACTIVATE', effectId=EFFECT))
            completed, _ = step(page, END, player=1, sourceUid=mirror)
            final_events = completed['scenario']['actions'][-1]['events']
            check('delayed_end_resolution_destroys_current_opposing_monster_without_new_activation_link',
                locate(completed, survivor)[1] == 'gy' and locate(completed, mirror)[1] == 'gy'
                and delayed(completed)[0]['resolved'] is True and not choices(page, END)
                and any(e['type'] == 'DESTROYED_BY_EFFECT' and e.get('uid') == survivor for e in final_events)
                and not any(e['type'] == 'PRIORITY_LINK_ADDED' for e in final_events)
                and completed['scenario']['replay']['pass'] is True
                and completed['competitiveScore'] is None and completed['certified'] is False)
            restored = undo(page)
            check('undo_restores_pending_delayed_effect_and_same_physical_survivor',
                locate(restored, survivor)[1] == 'monster'
                and delayed(restored)[0].get('resolved') is not True and bool(choices(page, END)))
            completed, _ = step(page, END, player=1, sourceUid=mirror)
            with page.expect_download() as exported:
                page.locator('#ygoAdvancedExport').click()
            exported_value = json.loads(Path(exported.value.path()).read_text())
            check('visible_export_contains_the_exact_replayed_physical_departure_and_delayed_history',
                exported_value == completed and any(a.get('effectId') == EFFECT
                    for a in exported_value['scenario']['actions'])
                and exported_value['scenario']['actions'][-1]['type'] == END)
            page.locator('#ygoAdvancedImport').set_input_files({'name': 'mirrorjade-r37-valid.json',
                'mimeType': 'application/json', 'buffer': json.dumps(exported_value).encode()})
            page.wait_for_function("()=>document.getElementById('ygoAdvancedImport').value===''&&document.getElementById('ygoAdvancedStatus').textContent.startsWith('Informe reanudado:')")
            check('visible_reimport_reexecutes_and_restores_the_complete_history', report(page) == completed)
            for mode in ['source', 'trigger', 'end-owner', 'delayed-record']:
                forged = copy.deepcopy(exported_value)
                activation = next(a for a in forged['scenario']['actions']
                    if a['type'] == 'TRIGGER_ORDER_ACTIVATE' and a.get('effectId') == EFFECT)
                if mode == 'source':
                    activation['sourceUid'] = survivor
                elif mode == 'trigger':
                    activation['triggerId'] += ':forged'
                elif mode == 'end-owner':
                    forged['scenario']['actions'][-1]['player'] = 0
                else:
                    forged['scenario']['after']['delayedEffects'][0]['scheduledTurn'] += 1
                    forged['scenario']['state']['delayedEffects'][0]['scheduledTurn'] += 1
                    forged['current']['delayedEffects'][0]['scheduledTurn'] += 1
                page.locator('#ygoAdvancedImport').set_input_files({'name': f'mirrorjade-r37-forged-{mode}.json',
                    'mimeType': 'application/json', 'buffer': json.dumps(forged).encode()})
                page.wait_for_function("()=>document.getElementById('ygoAdvancedImport').value===''&&document.getElementById('ygoAdvancedStatus').textContent.startsWith('No completado:')")
                check(f'visible_import_rejects_forged_{mode}_without_replacing_the_lab', report(page) == completed)

            for p in [0, 1]:
                _, _, declined_mirror = fusion(page, player=p)
                blackout(page, declined_mirror, player=p)
                declined, _ = step(page, 'TRIGGER_ORDER_DECLINE', player=p, effectId=EFFECT)
                declined = finish_chain(page)
                declined_end = enter_end(page)
                check(f'owner_{p}_may_explicitly_decline_without_scheduling_or_automatic_end_destruction',
                    len(delayed(declined_end)) == 0 and not choices(page, END)
                    and locate(declined_end, declined_mirror)[1] == 'gy'
                    and any(e['type'] == 'TRIGGER_ORDER_DECLINED' and e.get('effectId') == EFFECT
                        for a in declined['scenario']['actions'] for e in a['events'])
                    and declined_end['scenario']['replay']['pass'] is True)

            for responder, effect in [(SPIRIT, 'SPIRIT_GY_NEGATE'), (MECHABA, 'MECHABA_NEGATE')]:
                _, _, negated_mirror = fusion(page, responder=responder)
                blackout(page, negated_mirror)
                step(page, 'TRIGGER_ORDER_ACTIVATE', effectId=EFFECT)
                cost = card(report(page), 0, 'hand', NORMALS[0])['uid'] if responder == MECHABA else None
                criteria = {'effectId': effect, **({'costUid': cost} if cost else {})}
                response_value, _ = step(page, 'PRIORITY_ACTIVATE', **criteria)
                if cost:
                    check('mechaba_response_pays_a_real_matching_monster_before_resolution',
                        locate(response_value, cost)[1] == 'gy'
                        and any(p.get('uid') == cost and p.get('kind') == 'SEND_GY'
                            for p in response_value['scenario']['actions'][-1]['paid']))
                negated = finish_chain(page)
                negation_event = 'SPIRIT_NEGATE_GY_ACTIVATION' if responder == SPIRIT else 'MECHABA_NEGATE_ACTIVATION'
                check(f'{effect.lower()}_legally_negates_the_departure_without_scheduling',
                    len(delayed(negated)) == 0
                    and locate(negated, negated_mirror)[1] == ('gy' if responder == SPIRIT else 'banished')
                    and any(e['type'] == negation_event
                        for a in negated['scenario']['actions'] for e in a['events'])
                    and negated['scenario']['replay']['pass'] is True)

            declared = import_fixture(page, fixture(page, declared_mirror=True))
            declared_uid = card(declared, 1, 'monster', MIRRORJADE)['uid']
            assert locate(declared, declared_uid)[2]['summonType'] == 'DECLARED_STARTING_FIELD'
            blackout(page, declared_uid)
            declared_final = finish_chain(page)
            check('declared_prior_fusion_does_not_fabricate_witnessed_departure_qualification',
                locate(declared_final, declared_uid)[1] == 'gy'
                and not choices(page, 'TRIGGER_ORDER_ACTIVATE', effectId=EFFECT)
                and not choices(page, 'TRIGGER_ORDER_DECLINE', effectId=EFFECT)
                and len(delayed(declared_final)) == 0
                and declared_final['scenario']['replay']['pass'] is True)
            check('no_page_errors_and_delivered_html_bytes_unchanged', not result['pageErrors']
                and hashlib.sha256(artifact.read_bytes()).hexdigest() == expected)
            context.close()
            browser.close()
            browser = None
        result['pass'] = all(row['pass'] for row in result['checks'])
    except Exception as error:
        result['error'] = {'type': type(error).__name__, 'message': str(error), 'traceback': traceback.format_exc()}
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

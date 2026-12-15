#!/usr/bin/env python3
"""Droll's real post-chain hand activation through standalone HTML controls."""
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
from chixiao_r31_browser import QuietHandler, ready, report, card, locate, choices, visible_choice, step, undo
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]
ALEISTER, INVOCATION, DROLL = 86120751, 74063034, 94145021

def passes(page):
    step(page, 'PRIORITY_PASS')
    return step(page, 'PRIORITY_PASS')[0]

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT/'tests/droll-r33-browser-results.json')
    args=parser.parse_args()
    build=json.loads((ROOT/'dist/build-manifest.json').read_text())
    artifact=ROOT/'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
    expected=hashlib.sha256(artifact.read_bytes()).hexdigest()
    assert expected==build['htmlSha256']
    result={'schema':'ygo-droll-r33-browser/v1','pass':False,'buildId':build['buildId'],
            'htmlSha256':expected,'checks':[],'sourceInjection':False,'applicationApisReplaced':False,
            'transport':'NATIVE_HTTP_FOREIGN_REQUESTS_BLOCKED','physicalDevicesTested':False,
            'assistiveTechnologyTested':False,'competitiveCertified':False,'pageErrors':[]}
    server=None;browser=None;started=time.monotonic()
    def check(name,condition):
        result['checks'].append({'name':name,'pass':bool(condition)})
        print(name,'PASS' if condition else 'FAIL',flush=True)
        assert condition,name
    try:
        if args.url:url=args.url
        else:
            server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(QuietHandler,directory=str(ROOT/'dist')))
            threading.Thread(target=server.serve_forever,daemon=True).start()
            url=f'http://127.0.0.1:{server.server_port}/{artifact.name}'
        origin=urlparse(url).netloc
        with sync_playwright() as runtime:
            browser=runtime.chromium.launch(executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
            context=browser.new_context(accept_downloads=True)
            context.route('**/*',lambda route:route.continue_() if urlparse(route.request.url).netloc==origin else route.abort())
            page=context.new_page();page.on('pageerror',lambda error:result['pageErrors'].append(str(error)))
            response=page.goto(url,wait_until='domcontentloaded');actual=ready(page)
            open_analysis_tools(page)
            check('native_http_exact_html_and_droll_module',response.status==200 and hashlib.sha256(response.body()).hexdigest()==expected and actual['buildId']==build['buildId'] and page.evaluate('()=>!!window.YGODrollPriority'))
            menu=page.locator('#ygoExampleSelect').locator('xpath=ancestor::details[1]')
            if not menu.evaluate('(el)=>el.open'):menu.locator('summary').first.click()
            page.locator('#ygoExampleSelect').select_option('droll-priority');page.locator('#ygoExampleLoad').click()
            page.wait_for_function("()=>YGOAdvancedWorkbench.report().scenario===null&&YGOAdvancedWorkbench.report().current?.context.priorityMode===true&&document.querySelectorAll('#ygoExampleInstructions li').length===7",timeout=30000)
            initial=report(page)
            check('embedded_droll_example_loads_without_autoplay',initial['current']['turn']==2 and initial['scenario'] is None and not initial['current']['zones'][0]['monster'] and not initial['current']['zones'][1]['monster'])
            source=card(initial,1,'hand',DROLL)['uid']
            step(page,'NORMAL_SUMMON',sourceUid=card(initial,0,'hand',ALEISTER)['uid'],noResponse=True)
            step(page,'TRIGGER_ORDER_ACTIVATE',effectId='TRIGGER_ALEISTER_SEARCH')
            check('no_droll_before_source_chain_addition',not choices(page,'PRIORITY_ACTIVATE',effectId='DROLL_LOCK'))
            passes(page)
            check('no_droll_during_source_chain_resolution',not choices(page,'PRIORITY_ACTIVATE',effectId='DROLL_LOCK'))
            selected=card(report(page),0,'deck',INVOCATION)['uid']
            current,_=step(page,'PRIORITY_RESOLVE',resolutionUid=selected)
            check('real_search_adds_same_physical_card_before_droll',locate(current,selected)[0:2]==(0,'hand') and locate(current,source)[0:2]==(1,'hand'))
            before_pass=page.evaluate('()=>YGODrollPriority.status(YGOAdvancedWorkbench.report().current)')
            step(page,'PRIORITY_PASS')
            after_pass=page.evaluate('()=>YGODrollPriority.status(YGOAdvancedWorkbench.report().current)')
            check('one_real_priority_pass_preserves_post_chain_opportunity',before_pass['open'] is True and after_pass['open'] is True and before_pass['windowId']==after_pass['windowId'])
            before_activation=report(page)
            _,label=visible_choice(page,'PRIORITY_ACTIVATE',effectId='DROLL_LOCK',player=1)
            check('visible_activation_explains_real_hand_to_gy_cost','Droll' in label and 'mano' in label and 'Cementerio' in label)
            current,_=step(page,'PRIORITY_ACTIVATE',effectId='DROLL_LOCK',player=1)
            link=current['current']['duel']['priorityChain']['links'][-1]
            check('physical_cost_paid_at_hand_origin_activation',locate(current,source)[0:2]==(1,'gy') and link['kind']=='MONSTER_EFFECT' and link['activationOrigin']['zone']=='hand' and any(p.get('kind')=='SEND_GY' and p.get('uid')==source for p in current['scenario']['actions'][-1]['paid']))
            check('lock_not_applied_before_effect_resolves',not any(x.get('kind')=='NO_DECK_TO_HAND' for x in current['current']['locks']))
            passes(page)
            check('sealed_following_chain_consumes_old_opportunity',page.evaluate('()=>YGODrollPriority.status(YGOAdvancedWorkbench.report().current).open') is False)
            current,label=step(page,'PRIORITY_RESOLVE')
            check('visible_resolution_applies_both_player_rest_turn_lock','Droll' in label and any(x.get('kind')=='NO_DECK_TO_HAND' and x.get('appliesToPlayers')==[0,1] and x.get('untilTurn')==2 for x in current['current']['locks']))
            check('earlier_search_card_and_paid_droll_copy_preserved',locate(current,selected)[0:2]==(0,'hand') and locate(current,source)[0:2]==(1,'gy'))
            completed=passes(page)
            check('settled_droll_trace_replays_without_competitive_claim',completed['scenario']['replay']['pass'] is True and completed['competitiveScore'] is None and completed['certified'] is False)
            saved=copy.deepcopy(completed)
            with page.expect_download() as exported:page.locator('#ygoAdvancedExport').click()
            value=json.loads(Path(exported.value.path()).read_text())
            check('visible_export_contains_paid_hand_origin_trace',value['current']==completed['current'] and any(a.get('type')=='PRIORITY_ACTIVATE' and a.get('effectId')=='DROLL_LOCK' for a in value['scenario']['actions']))
            count=len(completed['scenario']['actions'])-len(before_activation['scenario']['actions'])
            for _ in range(count):undo(page)
            restored=report(page)
            check('undo_restores_same_hand_copy_and_legal_window',restored['current']==before_activation['current'] and locate(restored,source)[0:2]==(1,'hand') and bool(choices(page,'PRIORITY_ACTIVATE',effectId='DROLL_LOCK',player=1)))
            page.locator('#ygoAdvancedImport').set_input_files({'name':'droll-r33-trace.json','mimeType':'application/json','buffer':json.dumps(value).encode()})
            page.wait_for_function("()=>document.getElementById('ygoAdvancedImport').value===''&&document.getElementById('ygoAdvancedStatus').textContent.startsWith('Informe reanudado:')")
            check('visible_reimport_reexecutes_identical_physical_trace',report(page)['current']==saved['current'] and report(page)['scenario']==saved['scenario'])
            forged=copy.deepcopy(value)
            next(a for a in forged['scenario']['actions'] if a.get('type')=='PRIORITY_ACTIVATE' and a.get('effectId')=='DROLL_LOCK')['player']=0
            page.locator('#ygoAdvancedImport').set_input_files({'name':'droll-r33-forged.json','mimeType':'application/json','buffer':json.dumps(forged).encode()})
            page.wait_for_function("()=>document.getElementById('ygoAdvancedImport').value===''&&document.getElementById('ygoAdvancedStatus').textContent.startsWith('No completado:')")
            check('forged_player_is_rejected_without_replacing_lab',report(page)['current']==saved['current'] and report(page)['scenario']==saved['scenario'])
            check('no_page_errors_and_exact_artifact_unchanged',not result['pageErrors'] and hashlib.sha256(artifact.read_bytes()).hexdigest()==expected)
            context.close();browser.close();browser=None
        result['pass']=all(x['pass'] for x in result['checks'])
    except Exception as error:result['error']={'type':type(error).__name__,'message':str(error),'traceback':traceback.format_exc()}
    finally:
        if browser:
            try:browser.close()
            except Exception:pass
        if server:server.shutdown();server.server_close()
        result['elapsedSeconds']=round(time.monotonic()-started,2)
        args.output.parent.mkdir(parents=True,exist_ok=True)
        args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'pass':result['pass'],'checks':len(result['checks']),'output':str(args.output)}),flush=True)
    return 0 if result['pass'] else 1

if __name__=='__main__':raise SystemExit(main())

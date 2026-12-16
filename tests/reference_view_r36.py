#!/usr/bin/env python3
"""Check reference geometry, native options, verified replays and cold reload."""
import argparse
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
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def ready(page):
    page.wait_for_function('window.YGOUpdates && window.YGOAdvancedWorkbench && window.YGOReferenceView', timeout=90000)
    page.evaluate('''async()=>{
        await YGOUpdates.ready;await YGOAdvancedWorkbench.ready;
        const result=await YGOUpdates.configure({automatic:false});
        if(!result.pass)throw Error(result.status);
        YGOReferenceView.refresh();
    }''')
    page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')


def snapshots(page):
    return page.evaluate('''()=>Object.fromEntries(Object.keys(YGOFormats.policies)
        .map(key=>[key,YGOFormats.getSnapshot(key)?.identity||null]))''')


def geometry(page, selectors):
    return page.evaluate('''keys=>Object.fromEntries(keys.map(key=>{
        const b=document.querySelector(key)?.getBoundingClientRect();
        return[key,b?{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}:null];
    }))''', selectors)


def search_example(page, example_id='invoked', goal=None):
    if not page.locator('#ygoToolsPanel').evaluate('(el)=>el.open'):
        page.locator('#ygoToolsToggle').click()
    if goal is None:
        example = page.locator('#ygoExampleSelect').locator('xpath=ancestor::details[1]')
        if not example.evaluate('(el)=>el.open'):
            example.locator('summary').first.click()
        page.locator('#ygoExampleSelect').select_option(example_id)
        page.locator('#ygoExampleLoad').click()
        page.wait_for_function('!document.getElementById("ygoExampleLoad").disabled&&YGOAdvancedWorkbench.report().current!==null')
    else:
        fixture = page.evaluate('id=>YGOScenarioExamples.get(id)',example_id)
        fixture['goal'] = goal
        page.locator('#ygoCausalFile').set_input_files({'name':'visual-'+example_id+'.json',
            'mimeType':'application/json','buffer':json.dumps(fixture).encode()})
        page.wait_for_function('''id=>document.getElementById('ygoCausalFile').value===''
            &&YGOComboWorkbench.report().goal.requiredFieldIds?.includes(id)''',arg=goal['requiredFieldIds'][0])
    page.locator('#ygoCausalStart').click()
    page.wait_for_function('!YGOComboWorkbench.isBusy&&YGOComboWorkbench.lastSearch!==null',timeout=90000)
    return page.evaluate('()=>YGOComboWorkbench.lastSearch')


def failed_publication_refresh(page):
    """Exercise the installed publisher and UI refresh without replacing APIs."""
    return page.evaluate('''async()=>{
        const capture=()=>{
            const r=YGOComboWorkbench.report();
            return{binding:{deck:YGOComboEngine.deckFingerprint(deckState),
                    format:YGOAlpha973.activeFormatKey(),contextVersion:YGOUIState.contextVersion,
                    formatContext:YGOUIState.getFormatContext(),modelBuild:YGO_BUILD_MANIFEST.buildId,
                    catalogue:YGO_CATALOG_MANIFEST.cardsSha256,
                    baseCatalogue:YGO_BUILD_MANIFEST.catalogSha256,
                    banDate:BANLIST_PROFILES.tcg.date,rawBanlist:JSON.stringify(BANLIST_PROFILES.tcg.data),
                    managedIdentities:Object.fromEntries(Object.keys(YGOFormats.policies)
                        .map(key=>[key,YGOFormats.getSnapshot(key)?.identity||null]))},
                scenario:{openingIds:r.openingIds,remainingDeckIds:r.remainingDeckIds,
                    setup:r.setup,scenarioContext:r.scenarioContext,opponent:r.opponent,goal:r.goal,
                    policy:document.getElementById('ygoCausalPolicy').value},
                hand:[...document.querySelectorAll('#ygoCausalHand select')].map(el=>Number(el.value)),
                publishing:YGOUpdates.isPublishing,status:r.status,
                resultsCleared:r.search===null&&r.strategy===null&&r.simulation===null,
                videos:document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length,
                finalBoards:document.querySelectorAll('#comboEndBoard .ygo-reference-replay').length};
        };
        const before=capture(),input=YGOComboWorkbench.input();
        let whilePublishing=null,afterPublishingRefresh=null,update;
        const listener=()=>{
            if(!YGOUpdates.isPublishing||whilePublishing)return;
            removeEventListener('ygo-updates-status',listener);
            whilePublishing=capture();
            YGOUIState.sync();
            afterPublishingRefresh=capture();
        };
        addEventListener('ygo-updates-status',listener);
        try{
            update=await YGOUpdates.check({force:true,catalogue:false,formats:true,application:false});
        }finally{
            removeEventListener('ygo-updates-status',listener);
        }
        const after=capture();
        YGOUIState.sync();YGOReferenceView.refresh();
        const afterFinalRefresh=capture(),finalInput=YGOComboWorkbench.input();
        const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
        return{before,whilePublishing,afterPublishingRefresh,after,afterFinalRefresh,input,
            nativePublicationObserved:whilePublishing?.publishing===true&&afterPublishingRefresh?.publishing===true,
            sameFullBinding:[whilePublishing,afterPublishingRefresh,after,afterFinalRefresh]
                .every(value=>value&&same(before.binding,value.binding)),
            sameScenario:same(before.scenario,after.scenario)&&same(before.scenario,afterFinalRefresh.scenario),
            sameInput:same(input,finalInput),
            update:{pass:update.pass,status:update.status,results:(update.results||[]).map(component=>({
                component:component.component,pass:component.pass,status:component.status,
                results:(component.results||[]).map(({format,pass,status,error,previousPreserved})=>
                    ({format,pass,status,error,previousPreserved}))}))}};
    }''')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT/'tests/reference-view-r36-results.json')
    args = parser.parse_args()
    artifact = ROOT/'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
    build = json.loads((ROOT/'dist/build-manifest.json').read_text())
    expected = hashlib.sha256(artifact.read_bytes()).hexdigest()
    assert expected == build['htmlSha256']
    reference = json.loads((ROOT/'tests/fixtures/alpha1285-layout.json').read_text())
    reference_artifact = ROOT/'tests/fixtures/alpha1285-reference.html'
    reference_bytes = reference_artifact.read_bytes()
    assert hashlib.sha256(reference_bytes).hexdigest() == reference['referenceSha256']
    report = {'schema':'ygo-reference-view-r36/v1','pass':False,'buildId':build['buildId'],
              'htmlSha256':expected,'referenceSha256':reference['referenceSha256'],
              'checks':[],'pageErrors':[],'sourceInjection':False,'applicationApisReplaced':False,
              'transport':'NATIVE_PRIVATE_HTTP_FOREIGN_REQUESTS_ABORTED',
              'physicalDevicesTested':False,'assistiveTechnologyTested':False,'competitiveCertified':False,
              'geometryOracle':'EXACT_ALPHA1285_SAME_BROWSER_CONTEXT_VIEWPORT_RUNTIME_MEASUREMENT',
              'referenceTransport':'NATIVE_PRIVATE_HTTP_FOREIGN_REQUESTS_ABORTED',
              'geometryToleranceCssPixels':1,'geometryMeasurements':{},'referencePageErrors':[]}
    server = reference_server = None
    started = time.monotonic()

    def check(name, condition):
        report['checks'].append({'name':name,'pass':bool(condition)})
        print(name, 'PASS' if condition else 'FAIL', flush=True)
        assert condition, name

    try:
        if args.url:
            url = args.url
        else:
            server = ThreadingHTTPServer(('127.0.0.1',0), functools.partial(Handler,directory=str(ROOT/'dist')))
            threading.Thread(target=server.serve_forever,daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/{artifact.name}'
        reference_server = ThreadingHTTPServer(('127.0.0.1',0),
            functools.partial(Handler,directory=str(reference_artifact.parent)))
        threading.Thread(target=reference_server.serve_forever,daemon=True).start()
        reference_url = f'http://127.0.0.1:{reference_server.server_port}/{reference_artifact.name}'
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(headless=True,
                executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'), args=['--no-sandbox'])
            report['engineVersion'] = browser.version
            try:
                for width,height in [(1440,1000),(390,844)]:
                    context = browser.new_context(viewport={'width':width,'height':height},accept_downloads=True)
                    try:
                        local_origins = {urlsplit(url).netloc,urlsplit(reference_url).netloc}
                        context.route('**/*',lambda route:route.continue_() if urlsplit(route.request.url).netloc in local_origins else route.abort())
                        # Native controls and installed font metrics can differ
                        # across browser images. Compare against the exact user
                        # reference in this same context, keeping the 1px limit.
                        # The recorded JSON remains the selector/absence inventory
                        # and historical measurement; it is not a different-OS oracle.
                        selectors = reference['viewports'][str(width)]['anchors']
                        reference_page = context.new_page()
                        try:
                            reference_page.on('pageerror',lambda error:report['referencePageErrors'].append(str(error)))
                            reference_response = reference_page.goto(reference_url,wait_until='domcontentloaded',timeout=90000)
                            assert reference_response.status==200
                            assert hashlib.sha256(reference_response.body()).hexdigest()==reference['referenceSha256']
                            reference_page.wait_for_function('window.__YGO_ENGINE_READY',timeout=90000)
                            reference_page.evaluate('async()=>{await window.__YGO_ENGINE_READY;await document.fonts.ready;}')
                            reference_page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
                            anchors = geometry(reference_page,list(selectors))
                            assert all((anchors[key] is None)==(value is None) for key,value in selectors.items())
                        finally:
                            reference_page.close()
                        page = context.new_page()
                        page.on('pageerror',lambda error:report['pageErrors'].append(str(error)))
                        response = page.goto(url,wait_until='domcontentloaded',timeout=90000)
                        ready(page)
                        check(f'{width}_exact_artifact_and_options_initially_closed',
                              response.status==200 and hashlib.sha256(response.body()).hexdigest()==expected
                              and not page.locator('#ygoToolsPanel').is_visible()
                              and page.locator('#ygoToolsToggle').get_attribute('aria-expanded')=='false')
                        page.evaluate('async()=>{await document.fonts.ready;}')
                        measured = geometry(page,list(anchors))
                        report['geometryMeasurements'][str(width)] = {
                            'reference':anchors,'candidate':measured,
                            'historicalFixture':selectors,
                            'referenceHtmlSha256':reference['referenceSha256']}
                        for key,original in anchors.items():
                            actual=measured.get(key)
                            condition = actual is None if original is None else (actual is not None
                                and all(abs(actual[k]-original[k])<=1 for k in ['x','y','w','h']))
                            check(f'{width}_reference_geometry_or_absence_{key}',condition)
                        check(f'{width}_main_has_nine_original_formats_and_no_unverified_videos',
                              page.locator('.formats > .fmt').count()==9
                              and page.locator('#comboVisualTop5 .ygo-reference-replay').count()==0
                              and page.evaluate('document.documentElement.scrollWidth<=innerWidth'))
                        original_scroll = page.evaluate('scrollY')
                        page.locator('#ygoToolsToggle').click()
                        check(f'{width}_native_toggle_exposes_retained_tools_and_additional_format',
                              page.locator('#ygoAdvancedWorkbench').is_visible()
                              and page.locator('#ygoFormatEditor').is_visible()
                              and page.locator('#ygoAdditionalFormats .fmt[data-f="TCG Traditional"]').is_visible())
                        page.keyboard.press('Escape')
                        check(f'{width}_escape_closes_options_and_restores_scroll_and_focus',
                              not page.locator('#ygoToolsPanel').is_visible()
                              and abs(page.evaluate('scrollY')-original_scroll)<=1
                              and page.locator('#ygoToolsToggle').evaluate('(el)=>el===document.activeElement'))
                        if width != 1440:
                            continue
                        before = snapshots(page)
                        slots = page.evaluate('''async()=>{
                            const out=[];for(const key of ['tcg','tcgTraditional','ocg']){
                                const saved=await YGOUpdateStore.load('formats:'+key);
                                out.push({key,empty:saved.current===null,issues:saved.issues});
                            }return out;
                        }''')
                        check('cold_start_test_has_no_preinstalled_restriction_fixture',
                              len(before)==10 and all(row['empty'] and not row['issues'] for row in slots))
                        page.reload(wait_until='domcontentloaded',timeout=90000)
                        ready(page)
                        check('cold_reload_preserves_all_ten_complete_snapshot_identities_without_installation',snapshots(page)==before)
                        search = search_example(page)
                        videos = page.locator('#comboVisualTop5 .ygo-reference-replay')
                        check('only_current_engine_verified_lines_create_visual_replays',
                              search['pass'] and 0<len(search['lines'])<=5
                              and videos.count()==len(search['lines'])
                              and all(line['replay']['pass'] for line in search['lines']))
                        page.locator('#ygoToolsToggle').click()
                        first = videos.first
                        first.get_by_role('button',name='Siguiente',exact=True).click()
                        check('visual_next_uses_the_recorded_first_transition',
                              'Paso 1/' in first.locator('p').last.text_content())
                        first.get_by_role('button',name='Reproducir',exact=True).click()
                        page.wait_for_function('''()=>document.querySelector('#comboVisualTop5 .ygo-reference-replay').textContent.includes('Paso 2/')''',timeout=10000)
                        pause = first.get_by_role('button',name='Pausar',exact=True)
                        if pause.count():
                            pause.click()
                        first.get_by_role('button',name='Ver costes y traza',exact=True).click()
                        check('replay_details_open_the_existing_full_cost_and_history_tools',
                              page.locator('#ygoToolsPanel').evaluate('(el)=>el.open')
                              and page.locator('#ygoCausalResults article').count()==len(search['lines']))
                        check('legacy_empty_state_guard_recognizes_verified_replays',
                              page.locator('#comboVisualTop5 .ygo-evidence-empty').count()==0
                              and page.locator('#comboEndBoard .ygo-evidence-empty').count()==0)
                        invalidations = [
                            ('goal',lambda:page.locator('#ygoCausalGoal').select_option('blueeyes')),
                            ('opening_hand',lambda:page.locator('#ygoCausalHand select').first.select_option('')),
                            ('opponent_policy',lambda:page.locator('#ygoCausalPolicy').select_option('ASH_EXPLICIT')),
                            ('seed',lambda:(page.locator('#ygoCausalSeed').fill('changed-visual-seed'),page.locator('#ygoCausalSeed').press('Tab'))),
                            ('new_opening_sample',lambda:page.locator('#ygoCausalSample').click()),
                        ]
                        for name,change in invalidations:
                            current = search_example(page)
                            assert current['lines'] and videos.count()>0
                            change()
                            page.wait_for_function('YGOComboWorkbench.lastSearch===null')
                            check(name+'_edit_removes_old_videos_and_final_boards',videos.count()==0
                                  and page.locator('#comboEndBoard .ygo-reference-replay').count()==0)
                        for example_id in ['field','roar']:
                            current = search_example(page,example_id,{'requiredFieldIds':[87871125]})
                            assert current['lines'],example_id
                            state = current['lines'][0]['before']
                            expected_uids = [item['uid'] for zones in state['zones']
                                for zone in ['monster','spelltrap'] for item in zones[zone]]
                            rendered = videos.first.locator('[data-uid]').evaluate_all('(nodes)=>nodes.map(el=>el.dataset.uid)')
                            check(example_id+'_replay_preserves_every_physical_field_card_including_extra_and_field_spell',
                                  len(rendered)==len(set(rendered)) and set(rendered)==set(expected_uids))
                        # Roar includes physical fields, explicit response rules
                        # and a declared deck order, so preserving an empty setup
                        # or only the selected format cannot satisfy this case.
                        publication = failed_publication_refresh(page)
                        report['publicationRegression'] = publication
                        provider_results = next((component['results'] for component in publication['update']['results']
                            if component['component']=='formats'),[])
                        check('native_failed_provider_publication_and_ui_refresh_are_observed',
                              publication['nativePublicationObserved'] and not publication['update']['pass']
                              and all(any(row['format']==key and row['pass'] is False
                                  and row['status']=='REFRESH_FAILED_USING_PREVIOUS_SNAPSHOT'
                                  and row['previousPreserved'] is True for row in provider_results)
                                  for key in ['tcg','ocg']))
                        check('failed_publication_keeps_complete_runtime_binding_identical',publication['sameFullBinding'])
                        during = publication['afterPublishingRefresh']
                        check('publication_refresh_invalidates_results_and_hides_replays_without_clearing_hand_controls',
                              during['status']=='CATALOGUE_UPDATE_IN_PROGRESS' and during['resultsCleared']
                              and during['videos']==0 and during['finalBoards']==0
                              and during['hand']==publication['before']['hand']
                              and during['scenario']['scenarioContext']==publication['before']['scenario']['scenarioContext'])
                        initial_scenario = publication['before']['scenario']
                        check('failed_publication_and_following_refresh_preserve_complete_physical_scenario',
                              len(initial_scenario['openingIds'])==5 and initial_scenario['remainingDeckIds']
                              and initial_scenario['setup']['placements']
                              and initial_scenario['scenarioContext']['responseTypes']==['ROAR']
                              and publication['sameScenario'] and publication['sameInput']
                              and publication['afterFinalRefresh']['hand']==publication['before']['hand'])
                        check('failed_publication_leaves_old_results_invalidated_after_publishing_ends',
                              all(not publication[key]['publishing']
                                  and publication[key]['status']=='CURRENT_CONTEXT'
                                  and publication[key]['resultsCleared']
                                  and publication[key]['videos']==0 and publication[key]['finalBoards']==0
                                  for key in ['after','afterFinalRefresh']))
                        page.locator('#ygoCausalStart').click()
                        page.wait_for_function('!YGOComboWorkbench.isBusy&&YGOComboWorkbench.lastSearch!==null',timeout=90000)
                        repeated = page.evaluate('()=>YGOComboWorkbench.lastSearch')
                        check('same_preserved_scenario_can_search_again_without_reimport_after_provider_failure',
                              repeated['pass'] and repeated['lines'] and videos.count()>0
                              and all(line['replay']['pass'] for line in repeated['lines'])
                              and page.evaluate('()=>YGOComboWorkbench.input()')==publication['input'])
                        videos.first.get_by_role('button',name='Siguiente',exact=True).click()
                        replay_index = next(i for i,line in enumerate(repeated['lines']) if line['actions'])
                        page.locator('#ygoCausalResults article').nth(replay_index).get_by_role(
                            'button',name='Comprobar replay de nuevo',exact=True).click()
                        check('repeated_search_has_a_current_native_visual_transition_and_engine_replay',
                              'Paso 1/' in videos.first.locator('p').last.text_content()
                              and page.locator('#ygoCausalStatus').text_content().startswith('Replay válido:')
                              and page.evaluate('()=>YGOComboWorkbench.report().status')=='CURRENT_CONTEXT')
                        page.locator('#ygoToolsToggle').click()
                        page.locator('.formats .fmt[data-f="OCG"]').click()
                        page.wait_for_function('''YGOComboWorkbench.lastSearch===null
                            &&YGOComboWorkbench.report().status==='CURRENT_CONTEXT'
                            &&YGOComboWorkbench.report().context.format==='ocg' ''')
                        changed = page.evaluate('()=>YGOComboWorkbench.report()')
                        check('true_format_change_still_clears_preserved_hand_setup_context_and_replays',
                              changed['context']['format']=='ocg' and changed['openingIds']==[]
                              and changed['remainingDeckIds'] is None and changed['setup'] is None
                              and changed['scenarioContext']=={} and videos.count()==0
                              and page.locator('#comboEndBoard .ygo-reference-replay').count()==0
                              and page.locator('#ygoCausalHand select').evaluate_all('(nodes)=>nodes.every(el=>el.value==="")'))
                        search_example(page)
                        page.locator('#ygoToolsToggle').click()
                        page.locator('.formats .fmt[data-f="OCG"]').click()
                        page.wait_for_function('YGOComboWorkbench.lastSearch===null')
                        check('format_change_removes_stale_videos_and_final_boards',
                              videos.count()==0 and page.locator('#comboEndBoard .ygo-reference-replay').count()==0)
                    finally:
                        context.close()
                check('no_page_errors_and_exact_tested_html_preserved',not report['pageErrors']
                      and hashlib.sha256(artifact.read_bytes()).hexdigest()==expected)
                report['pass'] = all(row['pass'] for row in report['checks'])
            finally:
                browser.close()
    except Exception:
        report['error'] = traceback.format_exc()
        print(report['error'],flush=True)
    finally:
        if server:
            server.shutdown();server.server_close()
        if reference_server:
            reference_server.shutdown();reference_server.server_close()
        report['elapsedSeconds'] = round(time.monotonic()-started,2)
        args.output.parent.mkdir(parents=True,exist_ok=True)
        args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'pass':report['pass'],'checks':len(report['checks']),'output':str(args.output)}),flush=True)
    return 0 if report['pass'] else 1


if __name__=='__main__':
    raise SystemExit(main())

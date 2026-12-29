#!/usr/bin/env python3
"""Real fixed-policy evaluation and replay in one identified packaged HTML.

Node fixture bindings are explicitly adapted to the active browser SDK, then
every native history response is reconstructed before the file is imported.
No native runtime, policy resolver, search, replay, or update API is replaced.
The two declared alternatives are not a population or a probability model.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ANCHORS = ['.header', '#name', '.formats', '#date', '#arch', '.main-calc-pad button.calc']


def main(html, fixture_path, report_path):
    body, fixture_bytes = html.read_bytes(), fixture_path.read_bytes()
    fixtures = json.loads(fixture_bytes)
    assert fixtures['pass'] is True
    checks, errors, observations, completed = [], [], {}, False

    def check(name, passed, detail=None):
        row = {'name': name, 'pass': bool(passed)}
        if detail is not None:
            row['detail'] = detail
        checks.append(row)
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)
        assert passed, (name, detail)

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != '/analyzer.html':
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_args):
            pass

    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = 'http://127.0.0.1:' + str(server.server_port)
    limits = {'maxNodes': 1200, 'maxResponses': 32, 'maxMs': 60000,
              'maxChoices': 256, 'maxWork': 10000, 'maxQueue': 1500, 'maxLines': 5}
    try:
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(executable_path=shutil.which('chromium'),
                                             headless=True, args=['--no-sandbox'])
            try:
                context = browser.new_context(viewport={'width': 1366, 'height': 900},
                                              accept_downloads=True)
                context.route('**/*', lambda route: route.continue_()
                              if route.request.url.startswith(origin + '/') else route.abort())
                page = context.new_page()
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.set_default_timeout(180000)
                page.goto(origin + '/analyzer.html', wait_until='load')
                page.wait_for_function('window.YGOUniversalPolicyWorkbench && window.YGOUniversalDeckEntry')
                ready = page.evaluate('''async()=>{await YGOUpdates.ready;await YGOFormats.ready;
                  await YGOUniversalRulesUpdater.ready;await YGOUniversalDeckEntry.ready;
                  await YGOUpdates.configure({automatic:false});await YGOUniversalRulesUpdater.configure({automatic:false});
                  return await YGOUniversalPolicyWorkbench.ready;}''')
                check('The packaged fixed-policy tools initialize inside the existing closed tools',
                      ready is not False and page.evaluate('''()=>{const p=document.getElementById('ygoObservablePolicies');
                        return !!p&&!p.open&&p.closest('#ygoToolsPanel')!==null&&!p.closest('#ygoToolsPanel').open;}'''))
                loaded = page.evaluate('spec=>YGOComboWorkbench.loadNativeScenario(spec)',
                                       fixtures['browserFixtures']['worlds'][0]['spec'])
                check('The visible own declaration is loaded through the real native scenario importer',
                      loaded.get('pass') is True, loaded)
                adaptation = page.evaluate('''async fixture=>{
                  const worlds=structuredClone(fixture.worlds),originalBinding=structuredClone(fixture.originalNativeBinding),
                    binding=YGOUniversalBackend.nativeBinding(),proofs=[];
                  for(const w of worlds){w.history.binding=structuredClone(binding);w.history.transcript.binding=structuredClone(binding);
                    const proof=await YGOUniversalBackend.inspectHistory(w.spec,w.history,{detached:true});
                    proofs.push({id:w.id,pass:proof.pass,status:proof.status,descriptor:proof.descriptor,
                      responseCount:w.history.transcript.responses.length,activeBinding:proof.engineBinding});}
                  window.policyBrowserWorlds=worlds;window.policyPortablePolicies=structuredClone(fixture.policies);
                  window.policyBrowserFile={schema:'ygo-native-policy-worlds-file/v1',policies:policyPortablePolicies,worlds};
                  return{originalBinding,binding,proofs,selectedHistory:YGOUniversalHistoryWorkbench.currentHistory()};
                }''', fixtures['browserFixtures'])
                observations['fixtureHeaderAdaptation'] = adaptation
                check('Both adapted histories are freshly reconstructed from their own physical origins',
                      len(adaptation['proofs']) == 2 and all(p['pass'] is True and p['responseCount'] > 0
                                                          for p in adaptation['proofs'])
                      and adaptation['selectedHistory'] is None, adaptation['proofs'])
                check('Browser header adaptation is explicit and retains the original Node SDK evidence',
                      adaptation['originalBinding'] == fixtures['binding']
                      and adaptation['binding']['coreHash'] == fixtures['binding']['coreHash']
                      and adaptation['binding']['sdkHash'] != fixtures['binding']['sdkHash'])
                initial = page.evaluate('''selectors=>{window.policyOriginalNodes=selectors.map(s=>document.querySelector(s));
                  window.policyOriginalInput=JSON.stringify(YGOComboWorkbench.nativeInput());
                  return{headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value])),
                    physical:JSON.stringify(deckState),opening:YGOUniversalWorkbench.input().openingIds,
                    remaining:YGOUniversalWorkbench.input().remainingDeckIds,
                    geometry:Object.fromEntries(selectors.map(s=>{const b=document.querySelector(s).getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];}))};}''', ANCHORS)
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                page.locator('#ygoObservablePolicies').evaluate('(e)=>{e.open=true;}')
                file_bytes = page.evaluate('JSON.stringify(policyBrowserFile)').encode()
                page.locator('#ygoObservablePolicyFile').set_input_files(
                    {'name': 'Alternativas_observables.json', 'mimeType': 'application/json', 'buffer': file_bytes})
                page.wait_for_function('YGOUniversalPolicyWorkbench.report().loaded===true')
                imported = page.evaluate('YGOUniversalPolicyWorkbench.report()')
                check('The actual file input imports two raw fixed policies and two rival alternatives',
                      imported['policies'] == 2 and imported['worlds'] == 2
                      and page.locator('#ygoObservablePolicyFile').input_value() == '', imported)
                page.locator('#ygoUniversalBudget').select_option('60000')
                chosen_budget = page.evaluate('YGOUniversalWorkbench.searchLimits()')
                observations['selectedBudget'] = chosen_budget
                check('The actual closed budget selector declares a sixty-second policy evaluation allowance',
                      chosen_budget['maxMs'] == 60000 and chosen_budget['maxNodes'] == 800
                      and chosen_budget['maxResponses'] == 72 and chosen_budget['maxQueue'] == 2560,
                      chosen_budget)
                rejected = page.evaluate('''async()=>{const before=JSON.stringify(YGOComboWorkbench.nativeInput()),loaded=JSON.stringify(YGOUniversalPolicyWorkbench.report()),out=[];
                  for(const alter of [w=>w.spec.openingIds.reverse(),w=>w.spec.context.format='ocg',w=>w.spec.context.seed='different-own-seed']){
                    const bad=structuredClone(policyBrowserFile);alter(bad.worlds[0]);try{await YGOUniversalPolicyWorkbench.importWorlds(bad);out.push(null);}catch(e){out.push(e.code);}}
                  return{codes:out,inputSame:before===JSON.stringify(YGOComboWorkbench.nativeInput()),loadedSame:loaded===JSON.stringify(YGOUniversalPolicyWorkbench.report())};}''')
                check('Wrong own hand, current format or seed is rejected before any visible or loaded-state mutation',
                      rejected['inputSame'] and rejected['loadedSame']
                      and rejected['codes'] == ['OBSERVABLE_POLICY_OWN_SCENARIO_MISMATCH'] * 3, rejected)
                result = page.evaluate('''async()=>{const r=await YGOUniversalPolicyWorkbench.run();window.policyVerifiedResult=structuredClone(r);
                  window.policyVerifiedLine=structuredClone(r.lines?.[0]);
                  return{pass:r.pass,status:r.status,scope:r.scope,coverage:r.coverage,stats:r.stats,
                    policies:r.policyResults,worlds:r.worldResults,lineCount:r.lines.length,
                    lines:r.lines.map(l=>({policyId:l.policyId,worldId:l.worldId,metrics:l.metrics,searchLimits:l.searchLimits,
                      fresh:l.replay?.pass===true&&l.replay?.status==='FRESH_NATIVE_REPLAY',
                      worstCase:l.observablePolicyEvaluation?.policyWorstCaseOnDeclaredWorldsProven,
                      physicalOrigin:JSON.stringify(l.sourceSpec.opponentOpeningIds)===JSON.stringify(policyBrowserWorlds.find(w=>w.id===l.worldId).spec.opponentOpeningIds),
                      ownOrigin:JSON.stringify(l.sourceSpec.openingIds)===JSON.stringify(YGOUniversalWorkbench.input().openingIds),
                      historyOrigin:JSON.stringify(l.sourceSpec.nativeHistory)===JSON.stringify(policyBrowserWorlds.find(w=>w.id===l.worldId).history)}))};}''')
                observations['completeMatrix'] = result
                check('The actual browser core completes both policies across both declared worlds',
                      result['pass'] is True and result['status'] == 'VERIFIED_FIXED_POLICIES_ON_DECLARED_WORLDS'
                      and result['coverage']['allDeclaredPolicyEvaluationsComplete']
                      and result['coverage']['bestAmongDeclaredPoliciesProven']
                      and len(result['policies']) == 2 and len(result['worlds']) == 4
                      and result['stats']['freshReplays'] == 4, result['coverage'])
                activation = next(p for p in result['policies'] if p['id'] == 'activate-upstart')
                passing = next(p for p in result['policies'] if p['id'] == 'pass')
                check('Every rival MIN branch and declared world is complete before its worst value is proved',
                      all(p['complete'] and p['policyWorstCaseOnDeclaredWorldsProven'] for p in result['policies'])
                      and all(w['complete'] and w['tree']['complete'] and w['valueIsProofBound']
                              and w['tree']['valueIsProofBound'] for w in result['worlds'])
                      and any(n.get('role') == 'MIN' and n['candidateCount'] == 2
                              for w in activation['worlds'] for n in w['tree']['nodes']))
                consistent = [r for r in activation['observationConsistency']
                              if len(r['worldIds']) == 2 and r['action'].get('action') == 5]
                check('Identical own observations select the same activation without private rival inputs',
                      len(consistent) >= 1 and all('14558127' not in json.dumps(r['observation'])
                                                 and not any(k in r['observation'] for k in ['seed', 'worldId', 'logs', 'messages'])
                                                 for r in consistent), consistent)
                check('Passing wins the declared resource comparison and creates no artificial combo',
                      passing['worstValue'][1] > activation['worstValue'][1]
                      and activation['worstWorldId'] == 'ash-in-hand'
                      and result['lineCount'] == 1 and result['lines'][0]['policyId'] == 'activate-upstart')
                check('Each displayed principal variation retains its exact worst-world physical source and fresh proof',
                      0 < result['lineCount'] <= 5 and all(l['fresh'] and l['worstCase'] and l['physicalOrigin']
                                                         and l['ownOrigin'] and l['historyOrigin'] for l in result['lines']), result['lines'])
                check('The native policy line retains the actual selected budget without a programmatic limits override',
                      bool(result['lines']) and all(l['searchLimits'] == chosen_budget for l in result['lines']),
                      [l['searchLimits'] for l in result['lines']])
                check('Finite policy evaluation makes no synthesis, population, probability or win-rate claim',
                      result['scope']['policySynthesisPerformed'] is False
                      and result['scope']['opponentPopulationCoverageProven'] is False
                      and result['scope']['globalAdversarialRobustnessProven'] is False
                      and result['scope']['winRateMeasured'] is False
                      and result['scope']['probabilityModel'] is None, result['scope'])
                page.wait_for_function('document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===1')
                article = page.locator('#comboVisualTop5 .ygo-reference-replay').first
                video = article.evaluate('''a=>({policyId:a.dataset.policyId,worldId:a.dataset.worldId,
                  heading:a.querySelector('h4')?.textContent,history:Number(a.dataset.historyResponses),
                  frame:a.querySelector('[data-role="replay-caption"]')?.textContent})''')
                observations['video'] = video
                check('The original video container identifies the fixed policy and worst declared alternative',
                      video.get('policyId') == 'activate-upstart' and video.get('worldId') == 'ash-in-hand'
                      and video['history'] > 0, video)
                before_caption = article.locator('[data-role="replay-caption"]').text_content()
                article.get_by_role('button', name='Siguiente', exact=True).click()
                after_caption = article.locator('[data-role="replay-caption"]').text_content()
                check('A real replay step advances the native continuation', before_caption != after_caption,
                      {'before': before_caption, 'after': after_caption})
                text = page.locator('#ygoObservablePolicyResults').inner_text()
                check('Visible scope states completion of a finite set and its policy limitations',
                      'Se completaron las alternativas' in text and 'conjunto finito' in text
                      and 'No se sintetiza' in text and 'tasas de victoria' in text)
                article.get_by_role('button', name='Ver costes y traza', exact=True).click()
                page.locator('#ygoObservablePolicyResults summary').filter(
                    has_text='Política activate-upstart · alternativa ash-in-hand').evaluate('(e)=>{e.parentElement.open=true;}')
                with page.expect_download(timeout=180000) as download_event:
                    page.locator('#ygoObservablePolicyResults').get_by_role(
                        'button', name='Guardar política observable', exact=True).click()
                download = download_event.value
                exported = json.loads(Path(download.path()).read_text())
                observations['manualPolicyExport'] = {'filename': download.suggested_filename,
                                                       'schema': exported.get('schema'), 'entries': len(exported.get('entries', []))}
                page.wait_for_function('!YGOUniversalPolicyWorkbench.isBusy')
                check('The existing video trace control opens a closed export action that freshly replays and downloads raw JSON',
                      download.suggested_filename == 'Politica_observable_YuGiOh.json'
                      and exported['schema'] == 'ygo-native-observable-policy/v1'
                      and exported['observationVersion'] == 'ygo-native-public-observation/v1'
                      and len(exported['entries']) > 0 and 'worlds' not in exported
                      and exported['provenance']['nativeValidationClaimed'] is False,
                      observations['manualPolicyExport'])
                preserved = page.evaluate('''selectors=>({inputSame:JSON.stringify(YGOComboWorkbench.nativeInput())===policyOriginalInput,
                  headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value])),physical:JSON.stringify(deckState),
                  nodesSame:selectors.every((s,i)=>document.querySelector(s)===policyOriginalNodes[i]),
                  geometry:Object.fromEntries(selectors.map(s=>{const b=document.querySelector(s).getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];}))})''', ANCHORS)
                deltas = {s: {k: round(preserved['geometry'][s][k] - initial['geometry'][s][k], 3)
                              for k in ['x', 'y', 'w', 'h']} for s in ANCHORS}
                check('File import, evaluation and export preserve the visible own cards, headers and Alpha1285 anchors',
                      preserved['inputSame'] and preserved['headers'] == initial['headers']
                      and preserved['physical'] == initial['physical'] and preserved['nodesSame']
                      and all(abs(v) <= 1 for row in deltas.values() for v in row.values()), deltas)
                switched = page.evaluate('''async()=>{const before=YGOUniversalPolicyWorkbench.lastSearch!==null;
                  const r=await YGOUniversalWorkbench.run({limits:{maxNodes:1,maxResponses:4,maxMs:1000,maxChoices:8,maxWork:100,maxQueue:20,maxLines:1}});
                  return{before,policyCurrent:YGOUniversalPolicyWorkbench.lastSearch!==null,status:r.status};}''')
                page.wait_for_function('document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0')
                check('Selecting the normal General analysis withdraws the policy result and its video',
                      switched['before'] and not switched['policyCurrent'], switched)
                partial = page.evaluate('''async limits=>{const r=await YGOUniversalPolicyWorkbench.run({limits:{...limits,maxNodes:1}});
                  return{pass:r.pass,status:r.status,coverage:r.coverage,lines:r.lines.length,policies:r.policyResults};}''', limits)
                observations['limitedMatrix'] = partial
                check('A truncated matrix keeps unvisited alternatives unknown without a worst-case proof or video',
                      not partial['pass'] and not partial['coverage']['allDeclaredPolicyEvaluationsComplete']
                      and not partial['coverage']['bestAmongDeclaredPoliciesProven']
                      and 'max-nodes' in partial['coverage']['stopReasons'] and partial['lines'] == 0
                      and all(not p['complete'] and not p['policyWorstCaseOnDeclaredWorldsProven'] for p in partial['policies'])
                      and page.locator('#comboVisualTop5 .ygo-reference-replay').count() == 0)
                check('The UI explicitly retains unknown branches after truncation',
                      'desconocidas' in page.locator('#ygoObservablePolicyResults').inner_text())
                page.evaluate('''limits=>{window.generalBusyTask=YGOUniversalWorkbench.run({limits}).then(r=>r.status).catch(e=>e.code||e.message);}''', limits)
                page.wait_for_function('YGOUniversalWorkbench.isBusy')
                reverse_guard = page.evaluate('''async()=>{let rejected;try{await YGOUniversalPolicyWorkbench.run();rejected=null;}catch(e){rejected=e.code||e.message;}
                  YGOUniversalWorkbench.cancel();return{rejected,status:await generalBusyTask};}''')
                check('A policy batch cannot start while the normal General analysis owns the native workbench',
                      reverse_guard['rejected'] == 'OBSERVABLE_POLICY_BUSY', reverse_guard)
                page.locator('#ygoObservablePolicyStart').click()
                page.wait_for_function('YGOUniversalPolicyWorkbench.isBusy')
                guards = page.evaluate('''async()=>{const capture=async fn=>{try{const r=await fn();return r?.status||null;}catch(e){return e.code||e.message;}},binding=JSON.stringify(YGOUniversalBackend.binding());
                  return{general:await capture(()=>YGOUniversalWorkbench.run()),samples:await capture(()=>YGOUniversalSamplesWorkbench.run()),
                    legacy:await capture(()=>YGOComboWorkbench.run({maxMs:1,maxStates:1})),
                    catalogue:await YGOUpdates.applyCatalogue(),rules:await YGOUniversalRulesUpdater.synchronizeCatalogue(),
                    bindingSame:binding===JSON.stringify(YGOUniversalBackend.binding())};}''')
                observations['busyGuards'] = guards
                check('Concurrent General, sampled and legacy analyses are rejected during fixed-policy work',
                      all(isinstance(guards[k], str) and ('BUSY' in guards[k] or 'cancela' in guards[k] or 'Espera' in guards[k])
                          for k in ['general', 'samples', 'legacy']), guards)
                check('Catalogue and native rule publishers preserve the active binding during policy work',
                      guards['catalogue']['status'] == 'ANALYSIS_BUSY'
                      and guards['rules']['status'] == 'RULES_ANALYSIS_BUSY' and guards['bindingSame'], guards)
                page.locator('#ygoObservablePolicyStop').click()
                page.wait_for_function('!YGOUniversalPolicyWorkbench.isBusy')
                check('The actual Stop control removes pending policy results and videos',
                      page.evaluate('YGOUniversalPolicyWorkbench.lastSearch===null&&document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'))
                barrier = page.evaluate('''async()=>{const l=policyVerifiedLine,p=await YGOUniversalBackend.replay(l,{deck:l.sourceSpec.deck,context:l.context});
                  return{pass:p.pass,status:p.status,current:YGOUniversalPolicyWorkbench.lastSearch!==null,videos:document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length};}''')
                check('Fresh native work queued after cancellation cannot restore a late result',
                      barrier['pass'] and not barrier['current'] and barrier['videos'] == 0, barrier)
                page.evaluate('''limits=>{window.changedPolicyTask=YGOUniversalPolicyWorkbench.run({limits}).then(r=>({status:r.status,pass:r.pass})).catch(e=>({status:e.code||e.message,pass:false}));}''', limits)
                page.wait_for_function('YGOUniversalPolicyWorkbench.isBusy')
                page.evaluate('''()=>{const g=document.getElementById('ygoUniversalGoal');g.value='damage';g.dispatchEvent(new Event('change',{bubbles:true}));}''')
                changed = page.evaluate('async()=>await changedPolicyTask')
                page.wait_for_function('!YGOUniversalPolicyWorkbench.isBusy')
                check('A changed visible goal cancels the active evaluation and withdraws every stale result',
                      not changed['pass'] and page.evaluate('YGOUniversalPolicyWorkbench.lastSearch===null&&document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'), changed)
                page.evaluate('''()=>{window.changedPolicyBudgetTask=YGOUniversalPolicyWorkbench.run().then(r=>({status:r.status,pass:r.pass})).catch(e=>({status:e.code||e.message,pass:false}));}''')
                page.wait_for_function('YGOUniversalPolicyWorkbench.isBusy')
                page.evaluate('''()=>{document.getElementById('ygoUniversalBudget').value='30000';}''')
                changed_budget = page.evaluate('async()=>await changedPolicyBudgetTask')
                page.wait_for_function('!YGOUniversalPolicyWorkbench.isBusy')
                check('A programmatic budget change without an event cancels the active policy evaluation without a stale result',
                      not changed_budget['pass'] and page.evaluate('YGOUniversalPolicyWorkbench.lastSearch===null&&document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'), changed_budget)
                check('No uncaught browser errors occurred', not errors, errors)
                completed = True
                context.close()
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        report = {'schema': 'ygo-observable-policy-browser/v1',
                  'pass': completed and all(r['pass'] for r in checks), 'checks': checks,
                  'html': str(html), 'htmlSha256': hashlib.sha256(body).hexdigest(),
                  'fixtureSha256': hashlib.sha256(fixture_bytes).hexdigest(),
                  'testSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                  'pageErrors': errors, 'nativeEngineMocked': False, 'policyResolverMocked': False,
                  'replayMocked': False, 'mainButtonMocked': False,
                  'historyFixtureHeaderAdaptation': 'NODE_RECORDED_TRAJECTORIES_REVALIDATED_WITH_BROWSER_BINDING',
                  'historyFixtureTrajectoriesVerifiedFreshInBrowser': len(observations.get('fixtureHeaderAdaptation', {}).get('proofs', [])) == 2,
                  'externalNetworkAllowed': False, 'fileModeVerified': False,
                  'physicalDeviceTest': False, 'screenReaderTest': False,
                  'deliveryMode': 'LOCALHOST_HTTP', 'observations': observations,
                  'policySynthesisPerformed': False, 'opponentPopulationCoverageProven': False,
                  'globalAdversarialRobustnessProven': False, 'winRateMeasured': False,
                  'universalCertified': False}
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(report_path)}), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html', type=Path, required=True)
    parser.add_argument('--fixtures', type=Path, default=ROOT / '.cache/universal/observable-policy-native-report.json')
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/377/observable-policy-browser-report.json')
    args = parser.parse_args()
    main(args.html, args.fixtures, args.report)

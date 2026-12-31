#!/usr/bin/env python3
"""Fixed ANNOUNCE_CARD policies in the real packaged browser worker.

Only Node/browser binding headers are adapted; each history is independently
reconstructed before import. Engine, policy, membership and replay are real.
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
UPSTART = 70368879


def main(html, fixture_path, report_path):
    body, fixture_bytes = html.read_bytes(), fixture_path.read_bytes()
    test_hash = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    fixture = json.loads(fixture_bytes)
    assert fixture['pass'] is True and fixture['nativeEngineMocked'] is False
    assert fixture['bestDeclarationProven'] is False and fixture['universalCertified'] is False
    fixture_hash = hashlib.sha256(fixture_bytes).hexdigest()
    snapshot = report_path.parent / 'fixtures' / ('observable-announce-native-' + fixture_hash + '.json')
    snapshot.parent.mkdir(parents=True, exist_ok=True)
    if snapshot.exists():
        assert snapshot.read_bytes() == fixture_bytes
    else:
        snapshot.write_bytes(fixture_bytes)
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
    limits = {'maxNodes': 300, 'maxResponses': 16, 'maxMs': 120000,
              'maxChoices': 256, 'maxWork': 10000, 'maxQueue': 500, 'maxLines': 5}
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
                page.set_default_timeout(240000)
                page.goto(origin + '/analyzer.html', wait_until='load')
                page.wait_for_function('window.YGOUniversalPolicyWorkbench && window.YGOUniversalDeckEntry')
                ready = page.evaluate('''async()=>{
                  await YGODataCatalog.ready;await YGOFormats.ready;await YGOUIState.ready;
                  await YGOUpdates.ready;await YGOComboWorkbench.ready;
                  await YGOUniversalWorkbench.ready;await YGOUniversalHistoryWorkbench.ready;
                  await YGOUniversalSamplesWorkbench.ready;await YGOUniversalDeckEntry.ready;
                  await YGOUniversalPolicyWorkbench.ready;
                  await YGOUpdates.configure({automatic:false});
                  await YGOUniversalRulesUpdater.configure({automatic:false});
                  return{caps:YGOUniversalBackend.capabilities(),binding:YGOUniversalBackend.nativeBinding(),
                    closed:!document.getElementById('ygoObservablePolicies').open
                      &&!document.getElementById('ygoToolsPanel').open};
                }''')
                check('The packaged policy worker initializes with the original tools closed',
                      ready['caps']['available'] is True and ready['closed'])
                check('Only the Node/browser SDK binding differs from the native fixture',
                      ready['binding']['sdkHash'] != fixture['binding']['sdkHash']
                      and all(ready['binding'][key] == fixture['binding'][key]
                              for key in ['coreHash', 'cardDataHash', 'scriptsCommit',
                                          'scriptsManifestHash', 'protocolVersion']))
                for key in ['empty', 'withSummon']:
                    group = fixture['browserFixtures'][key]
                    loaded = page.evaluate('spec=>YGOComboWorkbench.loadNativeScenario(spec)',
                                           group['worlds'][0]['spec'])
                    check(key + ': the real importer loads the original forty-card declaration',
                          loaded.get('pass') is True, loaded)
                    adaptation = page.evaluate('''async data=>{
                      const worlds=structuredClone(data.group.worlds),binding=YGOUniversalBackend.nativeBinding(),proofs=[];
                      for(const world of worlds){
                        const original=structuredClone(world.history.binding);
                        const changedKeys=Object.keys(original).filter(key=>original[key]!==binding[key]);
                        world.history.binding=structuredClone(binding);world.history.transcript.binding=structuredClone(binding);
                        const inspected=await YGOUniversalBackend.inspectHistory(world.spec,world.history,{detached:true});
                        proofs.push({id:world.id,pass:inspected.pass,descriptor:inspected.descriptor,
                          pendingType:inspected.snapshot.pendingPrompt.type,player:inspected.snapshot.pendingPrompt.player,
                          originalBinding:original,changedKeys,engineBinding:inspected.engineBinding});
                      }
                      window.scalarPolicyFile={schema:'ygo-native-policy-worlds-file/v1',
                        policies:structuredClone(data.group.policies),worlds};
                      return{proofs,binding,selectedHistory:YGOUniversalHistoryWorkbench.currentHistory()};
                    }''', {'group': group})
                    observations[key + 'Adaptation'] = adaptation
                    check(key + ': both adapted histories are freshly reconstructed at their actual declaration pause',
                          len(adaptation['proofs']) == 2
                          and all(row['pass'] is True and row['pendingType'] == 142 and row['player'] == 0
                                  and row['descriptor']['responseCount'] > 0 for row in adaptation['proofs'])
                          and adaptation['selectedHistory'] is None, adaptation['proofs'])
                    check(key + ': adapted SDK headers never replace a native history proof',
                          all(row['changedKeys'] == ['sdkHash'] and row['originalBinding'] == fixture['binding']
                              for row in adaptation['proofs']))
                    initial = page.evaluate('''selectors=>{
                      window.scalarPolicyNodes=selectors.map(selector=>document.querySelector(selector));
                      window.scalarPolicyInput=JSON.stringify(YGOComboWorkbench.nativeInput());
                      return{headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value])),
                        physical:JSON.stringify(deckState),input:YGOUniversalWorkbench.input(),
                        geometry:Object.fromEntries(selectors.map(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return[selector,{x:r.x,y:r.y+scrollY,w:r.width,h:r.height}];}))};
                    }''', ANCHORS)
                    check(key + ': both physical decks and the visible original hand remain complete',
                          all(sum(row['qty'] for row in initial['input'][zone]['main']) == 40
                              for zone in ['deck', 'opponentDeck'])
                          and len(initial['input']['openingIds']) == 5
                          and len(initial['input']['remainingDeckIds']) == 35)
                    page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                    page.locator('#ygoObservablePolicies').evaluate('(e)=>{e.open=true;}')
                    file_bytes = page.evaluate('JSON.stringify(scalarPolicyFile)').encode()
                    page.locator('#ygoObservablePolicyFile').set_input_files(
                        {'name': 'Declaraciones_observables_' + key + '.json',
                         'mimeType': 'application/json', 'buffer': file_bytes})
                    page.wait_for_function('YGOUniversalPolicyWorkbench.report().loaded===true')
                    imported = page.evaluate('YGOUniversalPolicyWorkbench.report()')
                    check(key + ': the actual JSON input imports one fixed policy and two declared alternatives',
                          imported['policies'] == 1 and imported['worlds'] == 2
                          and page.locator('#ygoObservablePolicyFile').input_value() == '', imported)
                    selected_limits = {**limits, 'maxChoices': 1 if key == 'empty' else 256}
                    result = page.evaluate('''async limits=>{
                      const result=await YGOUniversalPolicyWorkbench.run({limits});
                      window.scalarPolicyResult=result;window.scalarPolicyLine=result.lines[0]||null;
                      return{pass:result.pass,status:result.status,coverage:result.coverage,scope:result.scope,stats:result.stats,
                        policies:result.policyResults,worlds:result.worldResults,lineCount:result.lines.length,
                        lines:result.lines.map(line=>({policyId:line.policyId,worldId:line.worldId,
                          fresh:line.replay?.pass===true&&line.replay?.status==='FRESH_NATIVE_REPLAY',
                          declarations:line.decisions.slice(line.historyResponseCount).filter(d=>d.promptType===142).map(d=>d.response.card),
                          normal:line.decisions.slice(line.historyResponseCount).some(d=>d.promptType===11&&d.response.action===0),
                          ownOrigin:JSON.stringify(line.sourceSpec.openingIds)===JSON.stringify(YGOUniversalWorkbench.input().openingIds),
                          historyOrigin:JSON.stringify(line.sourceSpec.nativeHistory)===JSON.stringify(scalarPolicyFile.worlds.find(w=>w.id===line.worldId).history),
                          worldOrigin:JSON.stringify(line.sourceSpec.opponentOpeningIds)===JSON.stringify(scalarPolicyFile.worlds.find(w=>w.id===line.worldId).spec.opponentOpeningIds),
                          limits:line.searchLimits}))};
                    }''', selected_limits)
                    observations[key + 'Evaluation'] = result
                    check(key + ': the real worker completes the explicit policy across both native worlds',
                          result['pass'] is True
                          and result['status'] == 'VERIFIED_FIXED_POLICIES_ON_DECLARED_WORLDS'
                          and result['coverage']['allDeclaredPolicyEvaluationsComplete'] is True
                          and len(result['worlds']) == 2 and result['stats']['freshReplays'] == 2,
                          {'coverage': result['coverage'], 'stats': result['stats']})
                    consistent = [row for row in result['policies'][0]['observationConsistency']
                                  if len(row['worldIds']) == 2 and row['action'].get('card') == UPSTART]
                    check(key + ': the same observable state selects the same fixed name without rival private identities',
                          bool(consistent) and all(
                              all('cards' not in zone and 'count' in zone
                                  for zone in row['observation']['zones']
                                  if zone['controller'] == 1 and zone['location'] in [1, 2, 64])
                              and all(field not in row['observation']
                                      for field in ['seed', 'worldId', 'messages', 'logs'])
                              for row in consistent), consistent)
                    check(key + ': fixed membership makes no universe, synthesis, population or best-name claim',
                          result['scope']['ownCardDeclarations'] == 'EXPLICIT_FIXED_ACTION_OPCODE_MEMBERSHIP_NOT_UNIVERSE_ENUMERATION'
                          and result['scope']['policySynthesisPerformed'] is False
                          and result['scope']['hiddenPopulationCoverageProven'] is False
                          and result['scope']['globalOptimalityProven'] is False,
                          result['scope'])
                    page.wait_for_function('count=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===count',
                                           arg=result['lineCount'])
                    if key == 'empty':
                        check('A fixed declaration under maxChoices1 completes without an artificial declaration-only video',
                              selected_limits['maxChoices'] == 1 and result['lineCount'] == 0
                              and page.locator('#comboVisualTop5 .ygo-reference-replay').count() == 0)
                    else:
                        check('The high-code declaration plus new normal summon retains its exact native source and fresh proof',
                              result['lineCount'] == 1
                              and all(line['fresh'] and line['declarations'] == [UPSTART]
                                      and line['normal'] and line['ownOrigin'] and line['historyOrigin']
                                      and line['worldOrigin'] and line['limits'] == selected_limits
                                      for line in result['lines']), result['lines'])
                        fresh = page.evaluate('''async()=>{
                          const line=scalarPolicyLine,proof=await YGOUniversalBackend.replay(line,{deck:line.sourceSpec.deck,context:line.context});
                          return{pass:proof.pass,status:proof.status,binding:proof.engineBinding,
                            currentBinding:YGOUniversalBackend.binding(),nativeBinding:YGOUniversalBackend.nativeBinding(),
                            declaredHint:proof.transcript.messages.some(m=>m.type===160&&m.card_hint===2
                              &&String(m.description&&typeof m.description==='object'&&'$bigint' in m.description
                                ?m.description.$bigint:m.description)==='70368879')};
                        }''')
                        observations['independentBrowserReplay'] = fresh
                        check('A separate real browser replay verifies the fixed name native hint',
                              fresh['pass'] is True and fresh['status'] == 'FRESH_NATIVE_REPLAY'
                              and fresh['binding'] == fresh['currentBinding']
                              and fresh['nativeBinding'] == ready['binding'] and fresh['declaredHint'], fresh)
                        article = page.locator('#comboVisualTop5 .ygo-reference-replay').first
                        before_caption = article.locator('[data-role="replay-caption"]').text_content()
                        article.get_by_role('button', name='Siguiente', exact=True).click()
                        after_caption = article.locator('[data-role="replay-caption"]').text_content()
                        check('The actual original video displays the newly declared card name',
                              before_caption != after_caption and 'Declarar carta' in after_caption
                              and 'Upstart Goblin' in after_caption,
                              {'before': before_caption, 'after': after_caption})
                        article.get_by_role('button', name='Ver costes y traza', exact=True).click()
                        policy_id, world_id = result['lines'][0]['policyId'], result['lines'][0]['worldId']
                        page.locator('#ygoObservablePolicyResults summary').filter(
                            has_text='Política ' + policy_id + ' · alternativa ' + world_id).evaluate(
                                '(e)=>{e.parentElement.open=true;}')
                        with page.expect_download(timeout=240000) as download_event:
                            page.locator('#ygoObservablePolicyResults').get_by_role(
                                'button', name='Guardar política observable', exact=True).click()
                        download = download_event.value
                        exported = json.loads(Path(download.path()).read_text())
                        page.wait_for_function('!YGOUniversalPolicyWorkbench.isBusy')
                        observations['browserCompiledPolicy'] = exported
                        declared_actions = [entry['action'] for entry in exported['entries']
                                            if entry['action'].get('promptType') == 142]
                        check('The existing export control compiles142 in the real worker after another fresh native replay',
                              download.suggested_filename == 'Politica_observable_YuGiOh.json'
                              and exported['schema'] == 'ygo-native-observable-policy/v1'
                              and exported['observationVersion'] == 'ygo-native-public-observation/v1'
                              and declared_actions == [{'promptType': 142, 'type': 18, 'card': UPSTART}]
                              and exported['provenance']['nativeValidationClaimed'] is False,
                              {'filename': download.suggested_filename, 'declarations': declared_actions})
                    preserved = page.evaluate('''selectors=>({
                      inputSame:JSON.stringify(YGOComboWorkbench.nativeInput())===scalarPolicyInput,
                      headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value])),
                      physical:JSON.stringify(deckState),nodesSame:selectors.every((selector,index)=>document.querySelector(selector)===scalarPolicyNodes[index]),
                      geometry:Object.fromEntries(selectors.map(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return[selector,{x:r.x,y:r.y+scrollY,w:r.width,h:r.height}];}))})''', ANCHORS)
                    deltas = {selector: {field: round(preserved['geometry'][selector][field]
                                                     - initial['geometry'][selector][field], 3)
                                         for field in ['x', 'y', 'w', 'h']} for selector in ANCHORS}
                    check(key + ': JSON import, native evaluation and export preserve cards, headers and original visual anchors',
                          preserved['inputSame'] and preserved['physical'] == initial['physical']
                          and preserved['headers'] == initial['headers'] and preserved['nodesSame']
                          and all(abs(value) <= 1 for row in deltas.values() for value in row.values()), deltas)
                page.locator('#ygoUniversalGoal').select_option('damage')
                page.wait_for_function('document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0')
                check('Changing the declared objective invalidates the fixed-policy result and its native video',
                      page.evaluate('()=>YGOUniversalPolicyWorkbench.lastSearch===null'))
                limited = page.evaluate('''async limits=>{const result=await YGOUniversalPolicyWorkbench.run({limits:{...limits,maxNodes:1}});
                  return{pass:result.pass,coverage:result.coverage,count:result.lines.length};}''', limits)
                observations['limitedEvaluation'] = limited
                check('A bounded incomplete policy matrix retains unknown work and no fabricated video',
                      limited['pass'] is False and limited['count'] == 0
                      and limited['coverage']['allDeclaredPolicyEvaluationsComplete'] is False
                      and limited['coverage']['bestAmongDeclaredPoliciesProven'] is False
                      and 'max-nodes' in limited['coverage']['stopReasons']
                      and page.locator('#comboVisualTop5 .ygo-reference-replay').count() == 0,
                      limited['coverage'])
                check('No uncaught browser errors occurred', not errors, errors)
                completed = True
            finally:
                browser.close()
    finally:
        server.shutdown()
        report = {'schema': 'ygo-observable-card-declaration-browser/v1',
                  'pass': completed and all(row['pass'] for row in checks),
                  'checks': checks, 'observations': observations, 'pageErrors': errors,
                  'html': str(html), 'htmlSha256': hashlib.sha256(body).hexdigest(),
                  'fixture': str(fixture_path), 'fixtureSha256': fixture_hash,
                  'fixtureSnapshot': str(snapshot), 'testSourceSha256': test_hash,
                  'testSourceUnchangedDuringExecution': test_hash == hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                  'originalNodeBinding': fixture['binding'],
                  'browserHeaderAdaptationRequiresFreshHistoryValidation': True,
                  'nativeEngineMocked': False, 'policyResolverMocked': False,
                  'searchMocked': False, 'replayMocked': False, 'historyImporterMocked': False,
                  'externalNetworkAllowed': False, 'fileModeVerified': False,
                  'physicalDeviceTest': False, 'screenReaderTest': False,
                  'bestDeclarationProven': False, 'globalOptimalityProven': False,
                  'universalCertified': False, 'deliveryMode': 'HTTP_LOCAL_MANAGED_CHROMIUM'}
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(report_path)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html', type=Path, default=ROOT / 'dist/Analizador_YuGiOh_Desarrollo_379_candidate.html')
    parser.add_argument('--fixtures', type=Path, default=ROOT / '.cache/universal/379/policy-announce-native/policy-announce-native-report.json')
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/379/observable-announce-browser-report.json')
    args = parser.parse_args()
    main(args.html, args.fixtures, args.report)

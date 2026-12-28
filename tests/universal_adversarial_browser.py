#!/usr/bin/env python3
"""Packaged native AND/OR analysis, current results and independently replayed videos.

Node-recorded, untrusted history fixture headers are explicitly adapted to the
browser SDK binding. The real history importer reconstructs and checks their
entire trajectories before use. No core, search, replay or provider is replaced.
This tests declared scenarios, not hidden information or general optimality.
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


def main(html, fixture_path, report_path):
    body = html.read_bytes()
    fixture_bytes = fixture_path.read_bytes()
    fixtures = json.loads(fixture_bytes)
    assert fixtures['pass'] is True
    checks, errors, observations = [], [], {}
    done = False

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
    try:
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(executable_path=shutil.which('chromium'),
                                             headless=True, args=['--no-sandbox'])
            try:
                context = browser.new_context(viewport={'width': 1366, 'height': 900})
                context.route('**/*', lambda route: route.continue_()
                              if route.request.url.startswith(origin + '/') else route.abort())
                page = context.new_page()
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.set_default_timeout(120000)
                page.goto(origin + '/analyzer.html', wait_until='load')
                page.wait_for_function('window.YGOUniversalHistoryWorkbench && window.YGOUniversalSamplesWorkbench && window.YGOUniversalDeckEntry')
                page.evaluate('''async()=>{await YGOUpdates.ready;await YGOFormats.ready;
                  await YGOUniversalHistoryWorkbench.ready;await YGOUniversalSamplesWorkbench.ready;
                  await YGOUniversalDeckEntry.ready;await YGOUpdates.configure({automatic:false});
                  await YGOUniversalRulesUpdater.configure({automatic:false});}''')
                check('Native capabilities offer a scoped declared adversarial mode',
                      page.evaluate('YGOUniversalBackend.capabilities().declaredAdversarialAnalysis===true && JSON.stringify(YGOUniversalBackend.capabilities().adversarialOwnTurns)==="[1]"'))
                check('The additional comparison controls start closed inside the original tools',
                      page.evaluate('!document.getElementById("ygoNativeAdversarial").open && document.getElementById("ygoCausalWorkbench").contains(document.getElementById("ygoNativeAdversarialEnabled")) && !document.getElementById("ygoNativeAdversarialEnabled").checked'))

                def import_fixture(scenario_key, history_key):
                    return page.evaluate('''async data=>{
                      const scenario=structuredClone(data.scenario),history=structuredClone(data.history);
                      scenario.context.nativeAdversarial=true;scenario.context.nativeOpponentPolicy='explore-declared';scenario.context.nativeOwnTurns=1;
                      const originalBinding=structuredClone(history.binding),binding=YGOUniversalBackend.nativeBinding();
                      history.binding=structuredClone(binding);history.transcript.binding=structuredClone(binding);
                      const wrapper={schema:'ygo-native-history-file/v1',initialScenario:scenario,history};
                      const result=await YGOUniversalHistoryWorkbench.importHistory(wrapper);
                      return{result,input:YGOUniversalWorkbench.input(),descriptor:YGOUniversalHistoryWorkbench.report().descriptor,
                        originalBinding,activeBinding:binding,uiChecked:document.getElementById('ygoNativeAdversarialEnabled').checked};
                    }''', {'scenario': fixtures['browserFixtures'][scenario_key],
                           'history': fixtures['browserFixtures'][history_key]})

                imported = import_fixture('scenario', 'history')
                observations['fixtureImport'] = imported
                check('The real importer reconstructs the adapted native fixture from both forty-card decks',
                      imported['result']['pass'] is True and imported['descriptor']['responseCount'] > 0
                      and all(sum(row['qty'] for row in imported['input'][key]['main']) == 40
                              for key in ['deck', 'opponentDeck']) and imported['uiChecked'], imported['descriptor'])
                page.evaluate('''()=>{window.adversarialOriginalNodes=Object.fromEntries(['name','date','arch','comboVisualTop5','comboEndBoard'].map(id=>[id,document.getElementById(id)]));
                  window.adversarialOriginalInput=JSON.stringify(YGOComboWorkbench.nativeInput());
                  window.adversarialOriginalHeaders=Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value]));}''')
                limits = {'maxNodes': 3000, 'maxResponses': 48, 'maxMs': 40000,
                          'maxChoices': 256, 'maxWork': 10000, 'maxQueue': 5000, 'maxLines': 1}
                result = page.evaluate('''async limits=>{const r=await YGOUniversalWorkbench.run({goal:'damage',limits});
                  window.actualAdversarialResult=r;return{pass:r.pass,status:r.status,scope:r.scope,coverage:r.coverage,
                    stats:r.stats,tree:r.tree,count:r.lines?.length,damage:r.lines?.[0]?.metrics.damageToOpponent,
                    fresh:r.lines?.every(line=>line.replay?.pass&&line.replay?.status==='FRESH_NATIVE_REPLAY')};}''', limits)
                observations['completeAnalysis'] = result
                check('The actual browser core completes the declared native decision tree',
                      result['pass'] is True and result['tree']['complete'] is True
                      and result['scope']['scopedMinimaxProven'] is True
                      and result['coverage']['completeDeclaredTree'] is True, result)
                check('A meaningful damage principal variation has an independent fresh native proof',
                      result['count'] == 1 and result['damage'] >= 200 and result['fresh'])
                check('Tree evidence retains explicit own choices and a bound only for a completed scope',
                      result['tree']['valueIsProofBound'] is True
                      and any(n.get('role') == 'MAX' and n['candidateCount'] > 1 for n in result['tree']['nodes'])
                      and not result['scope']['adversarialRobustnessProven']
                      and not result['scope']['hiddenInformationPolicySupported'])
                page.wait_for_function('document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===1')
                check('The freshly replayed continuation stays in the original video container',
                      page.evaluate('''()=>{const article=document.querySelector('#comboVisualTop5 .ygo-reference-replay');
                        return !!article && Number(article.dataset.historyResponses)>0 && !document.getElementById('ygoNativeAdversarial').open;}'''))
                check('Analysis preserves the visible physical hand, order, headers and original nodes',
                      page.evaluate('''()=>JSON.stringify(YGOComboWorkbench.nativeInput())===adversarialOriginalInput
                        && Object.entries(adversarialOriginalNodes).every(([id,node])=>document.getElementById(id)===node)
                        && Object.entries(adversarialOriginalHeaders).every(([id,v])=>document.getElementById(id).value===v)'''))
                text = page.locator('#ygoUniversalResults').inner_text()
                check('The UI explains scoped completion and explicitly declared information',
                      'Se completó el árbol' in text and 'información oculta' in text)

                page.evaluate('''()=>{const goal=document.getElementById('ygoUniversalGoal');goal.value='damage';goal.dispatchEvent(new Event('change',{bubbles:true}));}''')
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('!YGOUniversalDeckEntry.isBusy && YGOUniversalDeckEntry.report().last!==null')
                main_entry = page.evaluate('YGOUniversalDeckEntry.report().last')
                observations['actualCalculateEntry'] = main_entry
                check('The original CALCULAR button routes its declared adversarial mode with an explicit budget',
                      main_entry['scope']['analysisMode'] == 'DECLARED_FINITE_MINIMAX'
                      and main_entry['selection']['mode'] == 'DECLARED_OPENING_AND_ORDER'
                      and main_entry['limits']['maxMs'] == 14000 and main_entry['lineCount'] <= 1, main_entry)
                check('CALCULAR preserves the original hand and physical order in adversarial mode',
                      page.evaluate('JSON.stringify(YGOComboWorkbench.nativeInput())===adversarialOriginalInput'))

                partial_limits = dict(limits, maxNodes=1)
                partial = page.evaluate('async limits=>YGOUniversalWorkbench.run({goal:"damage",limits})', partial_limits)
                observations['truncatedAnalysis'] = partial
                check('Node exhaustion remains unknown and retains its incomplete tree through the router',
                      partial['tree']['complete'] is False and partial['tree']['valueIsProofBound'] is False
                      and partial['scope']['scopedMinimaxProven'] is False
                      and 'max-nodes' in partial['coverage']['stopReasons'], partial)
                check('An incomplete replacement clears the previous completed result and video',
                      page.evaluate('YGOUniversalWorkbench.lastSearch===null && document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0')
                      and 'El árbol quedó incompleto' in page.locator('#ygoUniversalResults').inner_text())
                page.evaluate('''()=>{document.getElementById('ygoUniversalHorizon').value='2';}''')
                rejected = page.evaluate('async()=>{try{await YGOUniversalWorkbench.run();return null;}catch(e){return e.message;}}')
                check('An unsupported multi-turn adversarial request is rejected explicitly',
                      isinstance(rejected, str) and 'un turno propio' in rejected)
                page.evaluate('''()=>{document.getElementById('ygoUniversalHorizon').value='1';}''')
                incompatible = page.evaluate('''async()=>{try{await YGOUniversalSamplesWorkbench.run();return null;}catch(e){return e.code;}}''')
                check('Multiple new openings cannot be silently combined with a verified prior history',
                      incompatible == 'HISTORY_INCOMPATIBLE_WITH_NEW_OPENINGS')

                ash_imported = import_fixture('ashScenario', 'ashHistory')
                check('A second real reconstructed fixture includes the explicitly declared Ash response',
                      ash_imported['result']['pass'] is True and 14558127 in ash_imported['input']['opponentOpeningIds'])
                ash = page.evaluate('async limits=>YGOUniversalWorkbench.run({goal:"resources",limits})', limits)
                observations['ashAnalysis'] = ash
                check('Actual rival responses minimize the explicit utility in a fully explored tree',
                      ash['pass'] is True and ash['tree']['complete'] is True
                      and any(n.get('role') == 'MIN' and n['candidateCount'] > 1 for n in ash['tree']['nodes'])
                      and ash['scope']['scopedMinimaxProven'] is True, ash)
                check('A pass-only optimum retains its value and creates no artificial combo',
                      ash['status'] == 'ADVERSARIAL_PASS_ONLY_VALUE' and ash['lines'] == []
                      and ash['stats']['freshPrincipalReplays'] == 1
                      and page.locator('#comboVisualTop5 .ygo-reference-replay').count() == 0)
                check('Pass-only status and diagnostics agree with the zero-video result',
                      'sin una nueva acción propia' in page.locator('#ygoUniversalResults').inner_text()
                      and 'Árbol completado' in page.locator('#ygoUniversalStatus').inner_text())
                check('No uncaught browser errors', not errors, errors)
                done = True
                context.close()
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        report = {'schema': 'ygo-native-adversarial-browser/v1',
                  'pass': done and all(row['pass'] for row in checks), 'checks': checks,
                  'htmlSha256': hashlib.sha256(body).hexdigest(), 'fixtureSha256': hashlib.sha256(fixture_bytes).hexdigest(),
                  'pageErrors': errors, 'nativeEngineMocked': False, 'replayMocked': False,
                  'historyFixtureHeaderAdaptation': 'NODE_RECORDED_TRAJECTORY_REVALIDATED_WITH_BROWSER_BINDING',
                  'historyFixtureTrajectoriesVerifiedFreshInBrowser': True,
                  'externalNetworkAllowed': False, 'fileModeVerified': False,
                  'physicalDeviceTest': False, 'screenReaderTest': False,
                  'deliveryMode': 'LOCALHOST_HTTP', 'observations': observations,
                  'universalCertified': False}
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(report_path)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--html', type=Path, required=True)
    parser.add_argument('--fixtures', type=Path, default=ROOT / '.cache/universal/adversarial-native-report.json')
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/adversarial-browser-report.json')
    args = parser.parse_args()
    main(args.html, args.fixtures, args.report)

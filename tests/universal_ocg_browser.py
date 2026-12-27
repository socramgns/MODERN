#!/usr/bin/env python3
"""Real packaged HTML: OCG import, native execution, replay and CALCULAR.

No engine, scorer, importer, workbench or event handler is replaced. Only the
local server is reachable. These fixtures and checks do not certify dated pools,
official legality, physical devices, screen readers or direct file:// access.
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


def main(html, fixtures_path, report_path):
    html_bytes = html.read_bytes()
    html_sha256 = hashlib.sha256(html_bytes).hexdigest()
    fixture_bytes = fixtures_path.read_bytes()
    fixture_report = json.loads(fixture_bytes)
    assert fixture_report['pass'] is True and fixture_report['nativeEngineMocked'] is False
    fixtures = fixture_report['browserFixtures']
    first, second, exclusive = [fixtures[key] for key in ['first', 'second', 'ocgOnly']]
    assert all(sum(row['qty'] for row in spec['deck']['main']) == 40
               and len(spec['openingIds']) == 5 and len(spec['remainingDeckIds']) == 35
               and spec['context']['format'] == 'ocg' for spec in [first, second, exclusive])
    checks, errors, observations = [], [], {}
    completed = False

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
            self.send_header('Content-Length', str(len(html_bytes)))
            self.end_headers()
            self.wfile.write(html_bytes)

        def log_message(self, *_args):
            pass

    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = 'http://127.0.0.1:' + str(server.server_port)
    try:
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(executable_path=shutil.which('chromium'), headless=True,
                                             args=['--no-sandbox'])
            try:
                context = browser.new_context(viewport={'width': 1366, 'height': 900})
                context.route('**/*', lambda route: route.continue_()
                              if route.request.url.startswith(origin + '/') else route.abort())
                page = context.new_page()
                page.set_default_timeout(120000)
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(origin + '/analyzer.html', wait_until='load')
                page.wait_for_function('window.YGOUniversalWorkbench && window.YGOUniversalDeckEntry')
                ready = page.evaluate('''async()=>{
                  await YGODataCatalog.ready;await YGOUIState.ready;await YGOComboWorkbench.ready;
                  await YGOUniversalWorkbench.ready;await YGOUniversalRulesUpdater.ready;await YGOUpdates.ready;
                  await YGOUpdates.configure({automatic:false});await YGOUniversalRulesUpdater.configure({automatic:false});
                  return{capabilities:YGOUniversalBackend.capabilities(),entry:await YGOUniversalDeckEntry.ready,
                    loader:typeof YGOComboWorkbench.loadNativeScenario,input:typeof YGOComboWorkbench.nativeInput};
                }''')
                check('The actual packaged backend and main adapter expose native OCG',
                      ready['entry'] and ready['capabilities'].get('available')
                      and 'ocg' in ready['capabilities'].get('formats', [])
                      and ready['loader'] == ready['input'] == 'function', ready)
                check('General controls remain inside the initially closed tools panel',
                      page.locator('#ygoUniversalWorkbench').evaluate(
                          '(e)=>e.closest("#ygoToolsPanel")!==null&&!e.closest("#ygoToolsPanel").open'))
                loaded = page.evaluate('spec=>YGOComboWorkbench.loadNativeScenario(spec)', first)
                check('The real native scenario loader accepts a complete OCG declaration', loaded.get('pass') is True, loaded)
                current = page.evaluate('''()=>({input:YGOUniversalWorkbench.input(),
                  active:YGOUIState.getFormatContext().format,
                  button:document.querySelector('.fmt[data-f="OCG"]').classList.contains('active')})''')
                check('Loading OCG selects its real format button and retains the exact hand and deck order',
                      current['active'] == 'ocg' and current['button']
                      and current['input']['context']['format'] == 'ocg'
                      and current['input']['openingIds'] == first['openingIds']
                      and current['input']['remainingDeckIds'] == first['remainingDeckIds'], current)
                check('OCG native input uses an explicit native policy without inventing a rival',
                      current['input']['context'].get('nativeOpponentPolicy') == 'pass-optional'
                      and not current['input'].get('opponentDeck'))
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                searched = page.evaluate('''async()=>{
                  const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:240,maxResponses:40,
                    maxMs:14000,maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5}});window.ocgFirstResult=r;
                  return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope,
                    construction:r.construction,stats:r.stats,
                    flags:r.lines?.map(line=>line.transcript.spec.flags),
                    fresh:r.lines?.every(line=>line.replay?.pass&&line.replay?.status==='FRESH_NATIVE_REPLAY')};
                }''')
                check('A forty-card OCG deck generates one to five actual freshly replayed native plays',
                      searched.get('pass') is True and 1 <= searched.get('count', 0) <= 5 and searched['fresh'], searched)
                check('OCG proof metadata declares its actual MR5 flags and leaves official legality uncertified',
                      searched['scope'].get('format') == 'ocg'
                      and searched['scope'].get('nativeRuleset') == 'MODERN_MR5_OCG_SEGOC'
                      and searched['scope'].get('nativeRuleFlags') == ['MODE_MR5']
                      and searched['scope'].get('technicalPoolMask') == 1
                      and searched['scope'].get('officialPoolVerified') is False
                      and searched['scope'].get('officialLegalityCertified') is False
                      and all(value == fixture_report['observations']['flags']['ocg'] for value in searched['flags']),
                      searched['scope'])
                fresh = page.evaluate('''async()=>{
                  const line=ocgFirstResult.lines[0],p=await YGOUniversalBackend.replay(line,
                    {deck:line.sourceSpec.deck,context:line.context});
                  return{pass:p.pass,status:p.status,flags:p.transcript?.spec?.flags};
                }''')
                check('Another independent OCG replay executes the declared native ruleset',
                      fresh.get('pass') is True and fresh.get('status') == 'FRESH_NATIVE_REPLAY'
                      and fresh['flags'] == fixture_report['observations']['flags']['ocg'], fresh)
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',
                                       arg=searched['count'])
                check('Verified OCG videos render in the original Alpha1285 container',
                      page.locator('#comboVisualTop5 .ygo-reference-replay').count() == searched['count'])
                page.locator('#ygoUniversalOrder').select_option('second')
                check('Choosing second clears first-turn videos while preserving five declared cards',
                      page.evaluate('''()=>YGOUniversalWorkbench.lastSearch===null&&
                        document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length===0&&
                        YGOUniversalWorkbench.input().openingIds.length===5&&
                        YGOUniversalWorkbench.input().remainingDeckIds.length===35&&
                        YGOUniversalWorkbench.input().context.goingSecond===true'''))
                second_result = page.evaluate('''async()=>{
                  const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:240,maxResponses:40,
                    maxMs:14000,maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5}});window.ocgSecondResult=r;
                  return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope,stats:r.stats};
                }''')
                check('Starting second in OCG returns current freshly verified native plays',
                      second_result.get('pass') is True and 1 <= second_result.get('count', 0) <= 5
                      and second_result['scope'].get('format') == 'ocg'
                      and second_result['scope'].get('perspective') == 1, second_result)
                draw = page.evaluate('''()=>{
                  const line=ocgSecondResult.lines[0],frames=line.transcript.snapshots.filter(s=>s.status!=='READY');
                  return{perspective:line.perspective,firstOwnTurn:line.firstOwnTurn,
                    frame:frames.findIndex(s=>s.turn?.number===2&&s.zones.find(z=>z.controller===1&&z.location===2)?.cards.filter(Boolean).length===6),
                    actualDraw:line.transcript.messages.some(m=>m.type===90&&m.player===1&&m.drawn.some(c=>c.code===69140098)),
                    lastTurn:frames.at(-1).turn.number,
                    fresh:line.replay?.pass===true&&line.replay?.status==='FRESH_NATIVE_REPLAY'};
                }''')
                check('The OCG native core draws physical Gemini Elf after the recorded first rival turn',
                      draw['perspective'] == 1 and draw['firstOwnTurn'] == 2 and draw['frame'] >= 1
                      and draw['actualDraw'] and draw['lastTurn'] == 3 and draw['fresh'], draw)
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',
                                       arg=second_result['count'])
                replay = page.locator('#comboVisualTop5 .ygo-reference-replay').first
                for _ in range(draw['frame']):
                    replay.get_by_role('button', name='Siguiente', exact=True).click()
                rendered = replay.evaluate('''e=>({perspective:e.querySelector('.ygo449-field').dataset.perspective,
                  own:e.querySelector('[data-role="own-resources"]').textContent,
                  controller:e.querySelector('[data-role="own-resources"]').dataset.controller,
                  caption:e.querySelector('[data-role="replay-caption"]').textContent,fakeUid:!!e.querySelector('[data-uid]')})''')
                check('The real OCG video shows six own cards and describes the actual draw from the correct perspective',
                      rendered['perspective'] == rendered['controller'] == '1'
                      and 'Mano: 6' in rendered['own'] and 'Robo:' in rendered['caption']
                      and 'Gemini' in rendered['caption'] and not rendered['fakeUid'], rendered)
                page.locator('#ygoUniversalOrder').select_option('first')
                page.evaluate('spec=>YGOComboWorkbench.loadNativeScenario(spec)', exclusive)
                page.evaluate('''()=>{document.getElementById('ygoToolsPanel').open=false;}''')
                before_main = page.evaluate('''()=>{
                  const selectors=['.header','#name','.formats','#date','#arch','.main-calc-pad button.calc'];
                  window.ocgOriginalNodes=selectors.map(s=>document.querySelector(s));
                  return{input:YGOUniversalWorkbench.input(),
                    deck:JSON.stringify(Object.fromEntries(['main','extra','side'].map(z=>[z,deckState[z].map(r=>[r.id,r.qty])]))),
                    headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null])),
                    geometry:Object.fromEntries(selectors.map((s,i)=>{const b=ocgOriginalNodes[i].getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];}))};
                }''')
                check('An OCG-only physical passcode is present in the actual five-card input',
                      before_main['input']['context']['format'] == 'ocg'
                      and before_main['input']['openingIds'] == exclusive['openingIds']
                      and before_main['input']['remainingDeckIds'] == exclusive['remainingDeckIds']
                      and 10476868 in before_main['input']['openingIds'])
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('!YGOUniversalDeckEntry.isBusy&&YGOUniversalDeckEntry.report().last!==null')
                main_result = page.evaluate('''()=>{
                  const selectors=['.header','#name','.formats','#date','#arch','.main-calc-pad button.calc'],r=YGOUniversalWorkbench.lastSearch;
                  return{entry:YGOUniversalDeckEntry.report(),input:YGOUniversalWorkbench.input(),
                    native:r?{backend:r.backend,count:r.lines.length,scope:r.scope,
                      fresh:r.lines.every(line=>line.replay?.pass&&line.replay?.status==='FRESH_NATIVE_REPLAY'),
                      barrel:r.lines.some(line=>line.transcript.snapshots.some(s=>s.zones.some(z=>z.controller===0&&z.location===4&&z.cards.some(c=>c?.code===10476868))))}:null,
                    deck:JSON.stringify(Object.fromEntries(['main','extra','side'].map(z=>[z,deckState[z].map(r=>[r.id,r.qty])]))),
                    headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null])),
                    sameNodes:selectors.every((s,i)=>document.querySelector(s)===ocgOriginalNodes[i]),
                    geometry:Object.fromEntries(selectors.map(s=>{const b=document.querySelector(s).getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];})),
                    mainStatus:document.getElementById('mainYdkStatus').textContent};
                }''')
                check('The real CALCULAR button uses OCG and executes its exact-ID normal monster natively',
                      main_result['entry']['last'].get('pass') is True and main_result['native']
                      and main_result['native']['backend'] == 'ocgcore'
                      and main_result['native']['scope'].get('format') == 'ocg'
                      and 1 <= main_result['native']['count'] <= 5
                      and main_result['native']['fresh'] and main_result['native']['barrel'], main_result['entry'])
                check('OCG CALCULAR preserves the declared physical hand and order without resampling',
                      main_result['entry']['last']['selection']['mode'] == 'DECLARED_OPENING_AND_ORDER'
                      and main_result['input']['openingIds'] == before_main['input']['openingIds']
                      and main_result['input']['remainingDeckIds'] == before_main['input']['remainingDeckIds'])
                check('OCG CALCULAR preserves every deck copy and all original header values',
                      main_result['deck'] == before_main['deck'] and main_result['headers'] == before_main['headers'])
                deltas = {selector: {key: round(main_result['geometry'][selector][key] - initial[key], 4)
                                     for key in ['x', 'y', 'w', 'h']}
                          for selector, initial in before_main['geometry'].items()}
                check('OCG CALCULAR keeps the original nodes and outside-panel layout positions',
                      main_result['sameNodes'] and all(abs(value) < .1 for diff in deltas.values() for value in diff.values()), deltas)
                check('The OCG main status and metadata retain provisional scoring',
                      'provisional' in main_result['mainStatus'].lower()
                      and main_result['native']['scope'].get('competitiveScore') == 'PROVISIONAL'
                      and main_result['native']['scope'].get('officialPoolVerified') is False)
                before_reject = page.evaluate('''()=>({format:YGOUIState.getFormatContext().format,
                  deck:JSON.stringify(deckState),input:YGOUniversalWorkbench.input(),
                  headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null]))})''')
                invalid_tcg = json.loads(json.dumps(exclusive))
                invalid_tcg['context']['format'] = 'tcg'
                rejection = page.evaluate('''async spec=>{
                  try{const r=await YGOComboWorkbench.loadNativeScenario(spec);return{rejected:r?.pass===false,result:r};}
                  catch(error){return{rejected:true,code:error.code||null,error:String(error.message||error),issues:error.issues||null};}
                }''', invalid_tcg)
                after_reject = page.evaluate('''()=>({format:YGOUIState.getFormatContext().format,
                  deck:JSON.stringify(deckState),input:YGOUniversalWorkbench.input(),
                  headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null]))})''')
                explicit_pool_rejection = ('NATIVE_NOT_IN_PINNED_TCG_TECHNICAL_SOURCE' in json.dumps(rejection)
                                           or rejection.get('code') == 'NATIVE_DECK_CONSTRUCTION_REJECTED'
                                           and any(reason in rejection.get('error', '') for reason in
                                                   ['OUTSIDE_TECHNICAL_POOL', 'CARD_OUTSIDE_FORMAT_POOL']))
                check('A TCG import rejects an OCG-only passcode before replacing the active deck or format',
                      rejection.get('rejected') is True and explicit_pool_rejection
                      and after_reject == before_reject,
                      {'rejection': rejection, 'statePreserved': after_reject == before_reject})
                legacy = page.evaluate('''async()=>{
                  try{const r=await YGOComboWorkbench.run();return{rejected:false,status:r?.status};}
                  catch(error){return{rejected:true,error:String(error.message||error)};}
                }''')
                check('The finite TCG laboratory cannot silently execute its presets as OCG',
                      legacy.get('rejected') is True and 'TCG' in legacy.get('error', '')
                      and page.evaluate('()=>YGOUIState.getFormatContext().format') == 'ocg', legacy)
                page.evaluate('''async()=>{
                  if(!YGOUniversalWorkbench.lastSearch?.lines?.length){
                    const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:160,maxResponses:32,maxMs:12000,maxQueue:1200,maxChoices:128,maxWork:10000,maxLines:5}});
                    if(!r.pass)throw Error('A current OCG result is required before checking format invalidation');
                  }
                }''')
                page.wait_for_function('''()=>YGOUniversalWorkbench.lastSearch?.lines?.length>0&&
                  document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length===YGOUniversalWorkbench.lastSearch.lines.length''')
                page.locator('.fmt[data-f="TCG"]').click()
                page.wait_for_function('''()=>YGOUIState.getFormatContext().format==='tcg'&&
                  YGOUniversalWorkbench.lastSearch===null&&document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length===0''')
                check('Changing the actual format button invalidates all OCG-native results and videos',
                      page.evaluate('()=>YGOUIState.getFormatContext().format===\'tcg\'&&YGOUniversalWorkbench.lastSearch===null'))
                check('No uncaught browser errors occurred', not errors, errors)
                observations = {'first': searched, 'second': second_result, 'secondDraw': draw,
                                'secondRendered': rendered, 'mainEntry': main_result['entry'],
                                'layoutDeltas': deltas, 'rejectedCrossFormat': rejection, 'legacyGuard': legacy}
                context.close()
                completed = True
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        report = {'schema': 'ygo-native-ocg-browser/v1', 'pass': completed and all(row['pass'] for row in checks),
                  'checks': checks, 'pageErrors': errors, 'html': str(html), 'htmlSha256': html_sha256,
                  'fixturesSha256': hashlib.sha256(fixture_bytes).hexdigest(), 'observations': observations,
                  'nativeEngineMocked': False, 'mainAdapterMocked': False, 'externalNetworkAllowed': False,
                  'officialPoolVerified': False, 'officialLegalityCertified': False,
                  'universalCertified': False, 'fileModeVerified': False, 'deliveryMode': 'LOCALHOST_HTTP',
                  'physicalDeviceTest': False, 'screenReaderTest': False}
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(report_path)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html', type=Path, default=ROOT / 'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--fixtures', type=Path, default=ROOT / '.cache/universal/ocg-native-report.json')
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/ocg-browser-report.json')
    args = parser.parse_args()
    main(args.html, args.fixtures, args.report)

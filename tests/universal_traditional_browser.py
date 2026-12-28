#!/usr/bin/env python3
"""Real packaged HTML: Traditional construction, native play and CALCULAR.

The actual retained TCG/Traditional restriction profiles are used for successful
execution and copy-limit checks. No engine, importer, scorer, workbench or replay
provider is replaced. Fault checks explicitly remove the format dependency or
declare incomplete/inapplicable contexts and verify rejection before import.
Only the localhost HTML is reachable; no official pool certification is inferred.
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
POT = 55144522


def main(html, fixtures_path, report_path):
    html_bytes = html.read_bytes()
    fixture_bytes = fixtures_path.read_bytes()
    fixtures_report = json.loads(fixture_bytes)
    assert fixtures_report['pass'] is True and fixtures_report['nativeEngineMocked'] is False
    first = fixtures_report['browserFixtures']['first']
    assert first['context']['format'] == 'tcgTraditional'
    assert sum(row['qty'] for row in first['deck']['main']) == 40
    assert len(first['openingIds']) == 5 and len(first['remainingDeckIds']) == 35 and POT in first['openingIds']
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
                  await YGOUniversalHistoryWorkbench.ready;await YGOUniversalSamplesWorkbench.ready;
                  await YGOUpdates.configure({automatic:false});await YGOUniversalRulesUpdater.configure({automatic:false});
                  const parent=YGOFormats.getSnapshot('tcg'),child=YGOFormats.getSnapshot('tcgTraditional'),card=YGODataCatalog.rulesCard(55144522);
                  return{capabilities:YGOUniversalBackend.capabilities(),entry:await YGOUniversalDeckEntry.ready,
                    restrictions:{parent:{complete:parent?.complete,date:parent?.effectiveDate,version:parent?.version},
                      child:{complete:child?.complete,date:child?.effectiveDate,version:child?.version},
                      derivation:YGOFormats.validateTraditionalDerivation(child,parent),
                      advanced:YGOFormats.restrictionEvidence(card,{format:'tcg'}),
                      traditional:YGOFormats.restrictionEvidence(card,{format:'tcgTraditional'})}};
                }''')
                check('The real packaged backend and CALCULAR adapter expose canonical TCG Traditional',
                      ready['entry'] and ready['capabilities'].get('available')
                      and 'tcgTraditional' in ready['capabilities'].get('formats', []), ready)
                restrictions = ready['restrictions']
                check('The actual retained Traditional list derives from TCG and permits one Pot while Advanced permits zero',
                      restrictions['parent']['complete'] and restrictions['child']['complete']
                      and restrictions['derivation'].get('pass') is True
                      and restrictions['advanced'].get('maximum') == 0
                      and restrictions['traditional'].get('maximum') == 1, restrictions)
                check('General controls remain inside the initially closed tools panel',
                      page.locator('#ygoUniversalWorkbench').evaluate(
                          '(e)=>e.closest("#ygoToolsPanel")!==null&&!e.closest("#ygoToolsPanel").open'))
                loaded = page.evaluate('spec=>YGOComboWorkbench.loadNativeScenario(spec)', first)
                check('The actual scenario importer admits the complete Traditional forty-card declaration',
                      loaded.get('pass') is True and loaded.get('format') == 'tcgTraditional', loaded)
                current = page.evaluate('''()=>({input:YGOUniversalWorkbench.input(),
                  active:YGOUIState.getFormatContext().format,
                  button:document.querySelector('.fmt[data-f="TCG Traditional"]').classList.contains('active')})''')
                check('The real Traditional selector and native input retain their canonical format, hand and order',
                      current['active'] == current['input']['context']['format'] == 'tcgTraditional'
                      and current['button'] and current['input']['openingIds'] == first['openingIds']
                      and current['input']['remainingDeckIds'] == first['remainingDeckIds'], current)

                def physical_state():
                    return page.evaluate('''()=>({format:YGOUIState.getFormatContext(),deck:JSON.stringify(deckState),
                      input:YGOUniversalWorkbench.input(),headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null]))})''')

                page.evaluate('()=>{document.getElementById("ygoToolsPanel").open=false;}')
                before_main = page.evaluate('''()=>{
                  const selectors=['.header','#name','.formats','#date','#arch','.main-calc-pad button.calc'];
                  window.traditionalOriginalNodes=selectors.map(s=>document.querySelector(s));
                  return{input:YGOUniversalWorkbench.input(),
                    deck:JSON.stringify(Object.fromEntries(['main','extra','side'].map(z=>[z,deckState[z].map(r=>[r.id,r.qty])]))),
                    headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null])),
                    geometry:Object.fromEntries(selectors.map((s,i)=>{const b=traditionalOriginalNodes[i].getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];}))};
                }''')
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('!YGOUniversalDeckEntry.isBusy&&YGOUniversalDeckEntry.report().last!==null')
                main_result = page.evaluate('''()=>{
                  const selectors=['.header','#name','.formats','#date','#arch','.main-calc-pad button.calc'],r=YGOUniversalWorkbench.lastSearch;
                  window.traditionalFirstResult=r;
                  return{entry:YGOUniversalDeckEntry.report(),input:YGOUniversalWorkbench.input(),
                    native:r?{backend:r.backend,count:r.lines.length,scope:r.scope,construction:r.construction,
                      flags:r.lines.map(line=>line.transcript.spec.flags),
                      fresh:r.lines.every(line=>line.replay?.pass&&line.replay?.status==='FRESH_NATIVE_REPLAY'),
                      drawTwo:r.lines.some(line=>line.transcript.messages.some(m=>m.type===90&&m.player===0&&m.drawn.length===2))}:null,
                    deck:JSON.stringify(Object.fromEntries(['main','extra','side'].map(z=>[z,deckState[z].map(r=>[r.id,r.qty])]))),
                    headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null])),
                    sameNodes:selectors.every((s,i)=>document.querySelector(s)===traditionalOriginalNodes[i]),
                    geometry:Object.fromEntries(selectors.map(s=>{const b=document.querySelector(s).getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];})),
                    mainStatus:document.getElementById('mainYdkStatus').textContent};
                }''')
                native = main_result.get('native')
                check('Actual CALCULAR uses Traditional restrictions and finds freshly replayed native Pot of Greed plays',
                      main_result['entry']['last'].get('pass') is True and native
                      and native['backend'] == 'ocgcore' and 1 <= native['count'] <= 5
                      and native['fresh'] and native['drawTwo']
                      and native['construction'].get('constructionValid') is True, main_result['entry'])
                check('Traditional native metadata shares TCG flags and leaves official availability and scoring uncertified',
                      native['scope'].get('format') == 'tcgTraditional'
                      and native['scope'].get('nativeDuelRulesSharedWith') == 'tcg'
                      and native['scope'].get('nativeRuleFlags') == ['MODE_MR5', 'TCG_SEGOC_NONPUBLIC', 'TCG_SEGOC_FIRSTTRIGGER']
                      and native['scope'].get('technicalPoolMask') == 2
                      and all(value == fixtures_report['observations']['flags']['traditional'] for value in native['flags'])
                      and native['scope'].get('officialPoolVerified') is False
                      and native['scope'].get('officialLegalityCertified') is False
                      and native['scope'].get('competitiveScore') == 'PROVISIONAL'
                      and 'provisional' in main_result['mainStatus'].lower(), native['scope'])
                check('Traditional CALCULAR preserves the declared hand, order, physical copies and original headers',
                      main_result['entry']['last']['selection']['mode'] == 'DECLARED_OPENING_AND_ORDER'
                      and main_result['input']['openingIds'] == before_main['input']['openingIds']
                      and main_result['input']['remainingDeckIds'] == before_main['input']['remainingDeckIds']
                      and main_result['deck'] == before_main['deck']
                      and main_result['headers'] == before_main['headers'])
                deltas = {selector: {key: round(main_result['geometry'][selector][key] - initial[key], 4)
                                     for key in ['x', 'y', 'w', 'h']}
                          for selector, initial in before_main['geometry'].items()}
                check('Traditional CALCULAR keeps original nodes and the outside-panel Alpha1285 positions',
                      main_result['sameNodes'] and all(abs(value) < .1 for diff in deltas.values() for value in diff.values()), deltas)
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n', arg=native['count'])
                check('Traditional freshly verified plays render in the original video container',
                      page.locator('#comboVisualTop5 .ygo-reference-replay').count() == native['count'])
                fresh = page.evaluate('''async()=>{
                  const line=traditionalFirstResult.lines.find(line=>line.transcript.messages.some(m=>m.type===90&&m.player===0&&m.drawn.length===2));
                  const p=await YGOUniversalBackend.replay(line,{deck:line.sourceSpec.deck,context:line.context});
                  return{pass:p.pass,status:p.status,flags:p.transcript?.spec?.flags,
                    drawn:p.transcript.messages.filter(m=>m.type===90&&m.player===0).flatMap(m=>m.drawn.map(c=>c.code))};
                }''')
                check('A separate actual native replay repeats the Traditional two-card effect with the same flags',
                      fresh.get('pass') is True and fresh.get('status') == 'FRESH_NATIVE_REPLAY'
                      and fresh['flags'] == fixtures_report['observations']['flags']['traditional']
                      and len(fresh['drawn']) >= 2, fresh)
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                page.locator('#ygoUniversalOrder').select_option('second')
                check('Choosing second retires old Traditional videos without adding the sixth card to the declaration',
                      page.evaluate('''()=>YGOUniversalWorkbench.lastSearch===null&&
                        document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length===0&&
                        YGOUniversalWorkbench.input().openingIds.length===5&&YGOUniversalWorkbench.input().remainingDeckIds.length===35&&
                        YGOUniversalWorkbench.input().context.format==='tcgTraditional'&&YGOUniversalWorkbench.input().context.goingSecond===true'''))
                second_result = page.evaluate('''async()=>{
                  const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:240,maxResponses:40,maxMs:14000,
                    maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5}});window.traditionalSecondResult=r;
                  return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope};
                }''')
                check('Traditional starting second produces one to five freshly verified native plays',
                      second_result.get('pass') is True and 1 <= second_result.get('count', 0) <= 5
                      and second_result['scope'].get('format') == 'tcgTraditional'
                      and second_result['scope'].get('perspective') == 1, second_result)
                draw = page.evaluate('''()=>{
                  const lineIndex=traditionalSecondResult.lines.findIndex(line=>line.transcript.messages.some(m=>m.type===90&&m.player===1&&m.drawn.length===2));
                  const line=traditionalSecondResult.lines[lineIndex],frames=line.transcript.snapshots.filter(s=>s.status!=='READY');
                  return{lineIndex,perspective:line.perspective,firstOwnTurn:line.firstOwnTurn,
                    sixthFrame:frames.findIndex(s=>s.turn?.number===2&&s.zones.find(z=>z.controller===1&&z.location===2)?.cards.filter(Boolean).length===6),
                    effectFrame:frames.findIndex(s=>s.turn?.number===2&&s.zones.find(z=>z.controller===1&&z.location===2)?.cards.filter(Boolean).length===7&&s.zones.find(z=>z.controller===1&&z.location===16)?.cards.some(c=>c?.code===55144522)),
                    naturalDraw:line.transcript.messages.some(m=>m.type===90&&m.player===1&&m.drawn.length===1&&m.drawn[0].code===69140098),
                    effectDraw:line.transcript.messages.some(m=>m.type===90&&m.player===1&&m.drawn.length===2),
                    lastTurn:frames.at(-1).turn.number,fresh:line.replay?.pass&&line.replay?.status==='FRESH_NATIVE_REPLAY'};
                }''')
                check('Traditional native play records both the real sixth-card draw and the separate two-card Pot effect',
                      draw['lineIndex'] >= 0 and draw['perspective'] == 1 and draw['firstOwnTurn'] == 2
                      and draw['sixthFrame'] >= 1 and draw['effectFrame'] > draw['sixthFrame']
                      and draw['naturalDraw'] and draw['effectDraw'] and draw['lastTurn'] == 3 and draw['fresh'], draw)
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n', arg=second_result['count'])
                replay = page.locator('#comboVisualTop5 .ygo-reference-replay').nth(draw['lineIndex'])
                for _ in range(draw['effectFrame']):
                    replay.get_by_role('button', name='Siguiente', exact=True).click()
                rendered = replay.evaluate('''e=>({perspective:e.querySelector('.ygo449-field').dataset.perspective,
                  own:e.querySelector('[data-role="own-resources"]').textContent,
                  controller:e.querySelector('[data-role="own-resources"]').dataset.controller,
                  caption:e.querySelector('[data-role="replay-caption"]').textContent,fakeUid:!!e.querySelector('[data-uid]')})''')
                check('The actual Traditional video shows seven own cards and the native effect draw from player-one perspective',
                      rendered['perspective'] == rendered['controller'] == '1'
                      and 'Mano: 7' in rendered['own'] and 'Robo:' in rendered['caption']
                      and 'Gemini' in rendered['caption'] and not rendered['fakeUid'], rendered)

                def reject_import(spec, name, code, reason=None):
                    before = physical_state()
                    rejected = page.evaluate('''async spec=>{
                      try{const r=await YGOComboWorkbench.loadNativeScenario(spec);return{rejected:r?.pass===false,result:r};}
                      catch(error){return{rejected:true,code:error.code||null,error:String(error.message||error)};}
                    }''', spec)
                    after = physical_state()
                    check(name, rejected.get('rejected') is True and rejected.get('code') == code
                          and (reason is None or reason in rejected.get('error', '')) and after == before,
                          {'rejection': rejected, 'physicalStatePreserved': after == before})
                    return rejected

                advanced = json.loads(json.dumps(first))
                advanced['context']['format'] = 'tcg'
                advanced_reject = reject_import(advanced,
                    'Advanced TCG rejects the same Pot before changing the active Traditional deck or format',
                    'NATIVE_DECK_CONSTRUCTION_REJECTED', 'BANLIST_MAXIMUM')
                two_pots = json.loads(json.dumps(first))
                two_pots['deck']['side'] = [{'id': POT, 'qty': 1}]
                cross_zone = reject_import(two_pots,
                    'A second physical Pot in Side is rejected by the actual Traditional limit before import',
                    'NATIVE_DECK_CONSTRUCTION_REJECTED', 'BANLIST_MAXIMUM')
                alias = page.evaluate('''used=>{
                  const skip=new Set(used),context=YGOUIState.getFormatContext();
                  const pairs=YGODataCatalog.rawRows().map(row=>YGODataCatalog.rulesCard(row[0])).filter(Boolean)
                    .filter(card=>card.alias>0&&!skip.has(card.id)&&!skip.has(card.alias)&&YGODataCatalog.rulesCard(card.alias)
                      &&!(Number(card.typeBits)&(0x40|0x2000|0x800000|0x4000000|0x4000|0x8000000))
                      &&YGODataCatalog.poolEvidence(card,'tcgTraditional').eligible===true)
                    .map(card=>({canonical:card.alias,alternate:card.id,name:card.name,
                      maximum:YGOFormats.restrictionEvidence(card,context).maximum}))
                    .filter(pair=>Number.isInteger(pair.maximum)&&pair.maximum>=1&&pair.maximum<=3)
                    .sort((a,b)=>a.maximum-b.maximum||a.canonical-b.canonical||a.alternate-b.alternate);
                  return pairs[0]||null;
                }''', [row['id'] for row in first['deck']['main']])
                check('The retained native catalogue exposes an exact primary alias pair with a declared Traditional limit',
                      alias is not None and 1 <= alias['maximum'] <= 3, alias)
                alias_spec = json.loads(json.dumps(first))
                donor = alias_spec['deck']['main'][-1]
                donor_id = donor['id']
                donor['qty'] -= 1
                if donor['qty'] == 0:
                    alias_spec['deck']['main'].pop()
                alias_spec['deck']['main'].append({'id': alias['canonical'], 'qty': 1})
                alias_spec['remainingDeckIds'][alias_spec['remainingDeckIds'].index(donor_id)] = alias['canonical']
                alias_spec['deck']['side'] = [{'id': alias['alternate'], 'qty': alias['maximum']}]
                alias_reject = reject_import(alias_spec,
                    'Canonical and alternate physical copies share the actual Traditional limit across Main and Side',
                    'NATIVE_DECK_CONSTRUCTION_REJECTED',
                    'BANLIST_MAXIMUM' if alias['maximum'] < 3 else 'ALIAS_FAMILY_OVER_THREE')
                binding_change = page.evaluate('''()=>{
                  const before=YGOUniversalBackend.binding(),profile=BANLIST_PROFILES.tcgTraditional,previous=profile.data;
                  try{profile.data=[...previous,{id:55144522,max:0}];
                    dispatchEvent(new CustomEvent('ygo-format-snapshot-updated',{detail:{format:'tcgTraditional',reason:'TEST_SAME_DATE_PROFILE_CHANGE'}}));
                    YGOReferenceView.refresh();return{changed:JSON.stringify(before)!==JSON.stringify(YGOUniversalBackend.binding()),
                      current:YGOUniversalWorkbench.lastSearch,videoCount:document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length};
                  }finally{profile.data=previous;}
                }''')
                check('A same-date Traditional profile change alters the binding and retires existing native results and videos',
                      binding_change['changed'] and binding_change['current'] is None
                      and binding_change['videoCount'] == 0, binding_change)
                missing_before = physical_state()
                missing = page.evaluate('''async spec=>{
                  const dependency=window.YGOFormats;try{window.YGOFormats=undefined;
                    try{const r=await YGOUniversalBackend.validateScenario(spec,{detached:true});return{rejected:r?.pass===false,result:r};}
                    catch(error){return{rejected:true,code:error.code||null,error:String(error.message||error)};}
                  }finally{window.YGOFormats=dependency;}
                }''', first)
                check('Missing format validation cannot admit Traditional through the backend or mutate the physical state',
                      missing.get('rejected') is True and missing.get('code') == 'NATIVE_TRADITIONAL_RESTRICTIONS_REQUIRED'
                      and physical_state() == missing_before, missing)
                saved_context = page.evaluate('()=>YGOUIState.getFormatContext()')
                faults = [
                    ('incomplete', {'format': 'tcgTraditional', 'snapshot': {'format': 'tcgTraditional', 'data': [],
                        'complete': False, 'date': '2026-10-19', 'version': 'EXPLICIT_INCOMPLETE_TEST_CONTEXT',
                        'source': 'https://example.org/incomplete-test-context'}}),
                    ('not-yet-effective', {'format': 'tcgTraditional', 'asOfDate': '2000-01-01'}),
                    ('invalid-date', {'format': 'tcgTraditional', 'asOfDate': 'not-a-day'}),
                ]
                fault_results = {}
                for name, faulty in faults:
                    page.evaluate('value=>YGOUIState.setFormatContext(value)', faulty)
                    page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
                    fault_results[name] = reject_import(first,
                        'Traditional rejects an ' + name + ' restriction context before replacing the active physical declaration',
                        'NATIVE_TRADITIONAL_RESTRICTIONS_REQUIRED')
                page.evaluate('value=>YGOUIState.setFormatContext(value)', saved_context)
                page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
                check('No uncaught browser errors occurred', not errors, errors)
                observations = {'restrictions': restrictions, 'firstMain': main_result['entry'],
                    'nativeMetadata': native['scope'], 'freshReplay': fresh, 'second': second_result,
                    'draw': draw, 'rendered': rendered, 'layoutDeltas': deltas,
                    'advancedRejection': advanced_reject, 'crossZoneRejection': cross_zone,
                    'aliasPair': alias, 'aliasRejection': alias_reject, 'bindingChange': binding_change,
                    'missingDependency': missing, 'declaredContextRejections': fault_results}
                context.close()
                completed = True
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        report = {'schema': 'ygo-native-traditional-browser/v1',
            'pass': completed and all(row['pass'] for row in checks), 'checks': checks, 'pageErrors': errors,
            'html': str(html), 'htmlSha256': hashlib.sha256(html_bytes).hexdigest(),
            'fixturesSha256': hashlib.sha256(fixture_bytes).hexdigest(), 'observations': observations,
            'nativeEngineMocked': False, 'mainAdapterMocked': False, 'successfulExecutionRestrictionProfilesMocked': False,
            'missingFormatDependencyInjectedForRejectionOnly': True,
            'sameDateProfileMutationUsedForInvalidationOnly': True,
            'incompleteAndInapplicableContextsExplicitlyDeclared': True,
            'externalNetworkAllowed': False, 'officialPoolVerified': False, 'officialLegalityCertified': False,
            'universalCertified': False, 'fileModeVerified': False, 'deliveryMode': 'LOCALHOST_HTTP',
            'physicalDeviceTest': False, 'screenReaderTest': False}
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(report_path)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html', type=Path, default=ROOT / 'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--fixtures', type=Path, default=ROOT / '.cache/universal/traditional-native-report.json')
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/traditional-browser-report.json')
    args = parser.parse_args()
    main(args.html, args.fixtures, args.report)

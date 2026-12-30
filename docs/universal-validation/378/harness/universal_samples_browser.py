#!/usr/bin/env python3
"""Real opt-in sampled-opening workbench and CALCULAR in the packaged HTML.

No native engine, search, replay, sampler or scorer API is replaced. The sole
fake history value is passed to the pure sampler's synchronous rejection check;
it is never imported or activated. All external network requests are blocked.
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


def fixture():
    pack = json.loads((ROOT / '.cache/universal/card-data.json').read_text())
    known = {row[0] for row in json.loads((ROOT / 'src/data/cards.json').read_text())}
    normals = [int(code) for code, row in pack['recordsBySource']['cards.cdb'].items()
               if row['data']['type'] == 17 and row['data']['level'] == 4
               and row['data']['alias'] == 0 and row['sourceTags']['ot'] & 2
               and int(code) in known][:14]
    assert len(normals) == 14
    deck = {'main': [{'id': code, 'qty': 1 if index == 13 else 3}
                     for index, code in enumerate(normals)], 'extra': [], 'side': []}
    physical = [row['id'] for row in deck['main'] for _ in range(row['qty'])]
    assert len(physical) == 40
    return {'name': 'Muestreo nativo de cuarenta normales', 'deck': deck,
            'openingIds': physical[:5], 'remainingDeckIds': physical[5:],
            'context': {'format': 'tcg', 'opponentPolicy': 'PASS',
                        'nativeOpponentPolicy': 'pass-optional', 'goingSecond': False,
                        'nativeOwnTurns': 1, 'seed': 'browser-sampled-openings-1'}}


def main(html, report_path):
    html_bytes = html.read_bytes()
    html_hash = hashlib.sha256(html_bytes).hexdigest()
    checks, errors, completed = [], [], False
    initial = None
    main_result = None
    repeat_result = None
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
    declared = fixture()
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
                page.set_default_timeout(180000)
                page.goto(origin + '/analyzer.html', wait_until='load')
                page.wait_for_function('window.YGOUniversalSamplesWorkbench && window.YGOUniversalDeckEntry && window.YGOUniversalRulesUpdater')
                ready = page.evaluate('''async()=>{
                  await YGOUpdates.ready;await YGOUniversalRulesUpdater.ready;
                  await YGOUpdates.configure({automatic:false});
                  await YGOUniversalRulesUpdater.configure({automatic:false});
                  return{samples:await YGOUniversalSamplesWorkbench.ready,
                    main:await YGOUniversalDeckEntry.ready,enabled:YGOUniversalSamplesWorkbench.enabled(),
                    report:YGOUniversalSamplesWorkbench.report()};
                }''')
                check('Sampled-opening tools and the real main-button adapter initialize',
                      ready['samples'] is not False and ready['main'] is not False, ready)
                check('Multiple-opening analysis is opt-in and starts inside closed tools',
                      ready['enabled'] is False and page.locator('#ygoNativeSamples').evaluate(
                          '(e)=>e.closest("#ygoUniversalWorkbench")!==null&&e.closest("#ygoToolsPanel")!==null&&!e.closest("#ygoToolsPanel").open'))
                loaded = page.evaluate('spec=>YGOComboWorkbench.loadNativeScenario(spec)', declared)
                check('The native importer loads a complete forty-card physical declaration',
                      loaded.get('pass') is True, loaded)
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                page.locator('#ygoNativeSamples').evaluate('(e)=>{e.open=true;}')
                page.locator('#ygoNativeSamplesCount').select_option('2')
                page.locator('#ygoNativeSamplesEnabled').check()
                check('The actual checkbox and count selector enable two opening scenarios',
                      page.evaluate('()=>YGOUniversalSamplesWorkbench.enabled()') is True
                      and page.locator('#ygoNativeSamplesCount').input_value() == '2')
                initial = page.evaluate('''selectors=>{
                  window.sampleOriginalNodes=selectors.map(s=>document.querySelector(s));
                  const input=YGOUniversalWorkbench.input();
                  return{input,headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value])),
                    physical:Object.fromEntries(['main','extra','side'].map(z=>[z,deckState[z].map(c=>({id:c.id,qty:c.qty}))])),
                    geometry:Object.fromEntries(selectors.map(s=>{const b=document.querySelector(s).getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];}))};
                }''', ANCHORS)
                check('The displayed manual hand and complete remaining order exist before sampling',
                      len(initial['input']['openingIds']) == 5 and len(initial['input']['remainingDeckIds']) == 35)
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('''()=>!YGOUniversalDeckEntry.isBusy &&
                  !YGOUniversalSamplesWorkbench.report().busy && YGOUniversalSamplesWorkbench.lastSearch!==null''')
                main_result = page.evaluate('''()=>{
                  const r=YGOUniversalSamplesWorkbench.lastSearch;
                  window.packagedSampleResult=structuredClone(r);
                  window.sampleBarrierLine=structuredClone(r.lines[0]);
                  const stable=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
                  const physical=r.samples.map(s=>({sampleId:s.sampleId,opening:s.spec.openingIds,remaining:s.spec.remainingDeckIds,
                    main:s.spec.deck.main.flatMap(c=>Array(c.qty??1).fill(Number(c.id??c.cardId))).sort((a,b)=>a-b),
                    all:[...s.spec.openingIds,...s.spec.remainingDeckIds].sort((a,b)=>a-b),searchPass:s.searchPass,verified:s.searchVerifiedLineCount,
                    status:s.status,stats:s.stats,coverage:s.coverage,rejected:s.rejected,publishable:s.publishable}));
                  return{pass:r.pass,status:r.status,count:r.lines?.length,seed:r.seed,completed:r.completedSamples,generated:r.generatedSamples,
                    scope:r.scope,coverage:r.coverage,physical,
                    lines:r.lines.map(l=>({sampleId:l.sampleId,sampleIndex:l.sampleIndex,seed:l.samplingSeed,
                      opening:l.sourceSpec.openingIds,remaining:l.sourceSpec.remainingDeckIds,backend:l.backend,
                      fresh:l.replay?.pass===true&&l.replay?.status==='FRESH_NATIVE_REPLAY',
                      sameSource:r.samples.some(s=>s.sampleId===l.sampleId&&stable(s.spec)===stable(l.sourceSpec))})),
                    mainStatus:document.getElementById('mainYdkStatus').textContent,
                    sampleStatus:document.getElementById('ygoNativeSamplesStatus').textContent};
                }''')
                check('The real CALCULAR opt-in runs two actual native opening searches',
                      main_result['pass'] is True and main_result['completed'] == 2
                      and main_result['generated'] == 2 and 1 <= main_result['count'] <= 5,
                      main_result)
                declared_main = sorted(initial['input']['openingIds'] + initial['input']['remainingDeckIds'])
                check('Every sampled hand and remaining order preserve all forty physical copies',
                      len(main_result['physical']) == 2
                      and all(len(row['opening']) == 5 and len(row['remaining']) == 35
                              and row['all'] == row['main'] == declared_main for row in main_result['physical']),
                      main_result['physical'])
                budget_stops = {'max-ms-search', 'max-nodes', 'max-responses', 'max-queue'}
                published_samples = {row['sampleId'] for row in main_result['lines']}

                def honest_sample_outcome(row, published=published_samples):
                    stats, coverage = row.get('stats') or {}, row.get('coverage') or {}
                    no_errors = (stats.get('nodes', 0) > 0
                                 and stats.get('rejectedNativeResponses') == 0
                                 and stats.get('replayRejectedLines') == 0
                                 and coverage.get('gapCount') == 0
                                 and coverage.get('gaps') == [] and row.get('rejected') == [])
                    if row['searchPass'] is True:
                        return no_errors and row['verified'] > 0
                    stops = set(coverage.get('stopReasons') or [])
                    return (no_errors and row['searchPass'] is False and row['verified'] == 0
                            and row['status'] == 'NO_VERIFIED_TERMINAL_LINES'
                            and bool(stops) and stops <= budget_stops
                            and coverage.get('candidateEnumerationComplete') is False
                            and coverage.get('exhaustiveNativeCertificate') is False
                            and coverage.get('globalOptimalityProven') is False
                            and row['publishable'] is False and row['sampleId'] not in published)

                check('Every actual sample either has verified plays or preserves its explicit budget stop without a fake line',
                      all(honest_sample_outcome(row) for row in main_result['physical']),
                      main_result['physical'])
                check('Distinct sampled scenarios retain their own complete sourceSpec and seed per line',
                      len({json.dumps(row['opening'] + row['remaining']) for row in main_result['physical']}) == 2
                      and all(row['backend'] == 'ocgcore' and row['fresh'] and row['sameSource']
                              and row['seed'] == main_result['seed'] for row in main_result['lines']),
                      main_result['lines'])
                check('A small set of discovered opening lines makes no probability or global-best claim',
                      main_result['coverage'].get('representativeSampleProven') is False
                      and main_result['coverage'].get('probabilityEstimate') is None
                      and main_result['coverage'].get('winRateMeasured') is False
                      and main_result['coverage'].get('globalOptimalityProven') is False
                      and main_result['scope'].get('finalReplayByAggregator') is True,
                      {'scope': main_result['scope'], 'coverage': main_result['coverage']})
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',
                                       arg=main_result['count'])
                visuals = page.evaluate('''()=>{
                  const articles=[...document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay')];
                  return articles.map((a,i)=>{const l=packagedSampleResult.lines[i],frames=l.transcript.snapshots.filter(s=>s.status!=='READY'),
                    initial=frames[l.historyResponseCount||0],cards=initial.zones.find(z=>z.controller===l.perspective&&z.location===2).cards.filter(Boolean),
                    names=cards.map(c=>YGODataCatalog.lookup(c.code)?.name||'Carta '+c.code),hand=a.querySelector('[data-role="initial-hand"]'),caption=a.querySelector('[data-role="replay-caption"]');
                    return{sampleId:a.dataset.sampleId,expectedId:l.sampleId,heading:a.querySelector('h4')?.textContent,
                      expectedHandNumber:l.sampleIndex+1,handText:hand?.textContent||null,expectedText:names.join(' · '),
                      frameCodes:cards.map(c=>c.code).sort((x,y)=>x-y),declaredCodes:l.sourceSpec.openingIds.slice().sort((x,y)=>x-y),
                      caption:caption?.textContent||null,own:a.querySelector('[data-role="own-resources"]')?.textContent,
                      fakeUid:!!a.querySelector('[data-uid]')};});
                }''')
                check('Each selected native result renders in the original video container with its sample ID',
                      len(visuals) == main_result['count']
                      and all(row['sampleId'] == row['expectedId'] and not row['fakeUid'] for row in visuals), visuals)
                check('Every video identifies the correct sampled hand and five real initial cards',
                      all('mano muestreada ' + str(row['expectedHandNumber']) in (row['heading'] or '').lower()
                          and row['handText'] is not None and row['handText'].endswith(row['expectedText'])
                          and len(row['frameCodes']) == 5 and row['frameCodes'] == row['declaredCodes']
                          and 'Mano: 5' in (row['own'] or '') for row in visuals), visuals)
                article = page.locator('#comboVisualTop5 .ygo-reference-replay').first
                caption_before = article.locator('[data-role="replay-caption"]').text_content()
                article.get_by_role('button', name='Siguiente', exact=True).click()
                caption_after = article.locator('[data-role="replay-caption"]').text_content()
                check('A video step changes the real replay caption rather than the initial-hand list',
                      caption_before != caption_after and 'Paso 1/' in caption_after,
                      {'before': caption_before, 'after': caption_after})
                after = page.evaluate('''selectors=>({input:YGOUniversalWorkbench.input(),
                  headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value])),
                  physical:Object.fromEntries(['main','extra','side'].map(z=>[z,deckState[z].map(c=>({id:c.id,qty:c.qty}))])),
                  sameNodes:selectors.every((s,i)=>document.querySelector(s)===sampleOriginalNodes[i]),
                  geometry:Object.fromEntries(selectors.map(s=>{const b=document.querySelector(s).getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];}))})''', ANCHORS)
                check('Sampling leaves the visible manual hand, remaining order, headers and deck untouched',
                      after['input']['openingIds'] == initial['input']['openingIds']
                      and after['input']['remainingDeckIds'] == initial['input']['remainingDeckIds']
                      and after['headers'] == initial['headers'] and after['physical'] == initial['physical'])
                deltas = {selector: {key: round(after['geometry'][selector][key] - initial['geometry'][selector][key], 4)
                                     for key in ['x', 'y', 'w', 'h']} for selector in ANCHORS}
                check('Existing header and main-button nodes retain their layout positions',
                      after['sameNodes'] and all(abs(value) <= 1 for row in deltas.values() for value in row.values()), deltas)
                def run_sample_batch(limits):
                    # Observe the actual worker result without changing its pass,
                    # status, budgets, lines or UI. Search discovery is bounded;
                    # seed determinism concerns physical permutations.
                    observed = page.evaluate('''async limits=>{
                      const r=await YGOUniversalSamplesWorkbench.run({limits});
                      const stable=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
                      return{pass:r.pass,status:r.status,seed:r.seed,completed:r.completedSamples,generated:r.generatedSamples,
                        cancelled:r.cancelled,stale:r.stale,stats:r.stats,
                        orders:r.samples.map(s=>({sampleId:s.sampleId,opening:s.spec.openingIds,remaining:s.spec.remainingDeckIds})),
                        physical:r.samples.map(s=>({sampleId:s.sampleId,opening:s.spec.openingIds,remaining:s.spec.remainingDeckIds,
                          main:s.spec.deck.main.flatMap(c=>Array(c.qty??1).fill(Number(c.id??c.cardId))).sort((a,b)=>a-b),
                          all:[...s.spec.openingIds,...s.spec.remainingDeckIds].sort((a,b)=>a-b),searchPass:s.searchPass,
                          verified:s.searchVerifiedLineCount,status:s.status,stats:s.stats,coverage:s.coverage,
                          rejected:s.rejected,issues:s.issues||[],publishable:s.publishable})),
                        lines:r.lines.map(l=>({sampleId:l.sampleId,backend:l.backend,
                          fresh:l.replay?.pass===true&&l.replay?.status==='FRESH_NATIVE_REPLAY',
                          sameSource:r.samples.some(s=>s.sampleId===l.sampleId&&stable(s.spec)===stable(l.sourceSpec)),
                          sameBinding:stable(l.engineBinding??l.binding)===stable(r.engineBinding)
                            &&stable(l.replay.engineBinding??r.engineBinding)===stable(r.engineBinding)})),
                        count:r.lines?.length,scope:r.scope,coverage:r.coverage,
                        current:YGOUniversalSamplesWorkbench.lastSearch!==null,
                        videos:document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length};
                    }''', limits)
                    # The existing reference view renders asynchronously after
                    # run resolves, just as for the initial real CALCULAR batch.
                    page.wait_for_function(
                        'n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',
                        arg=observed['count'])
                    observed['videos'] = page.locator('#comboVisualTop5 .ygo-reference-replay').count()
                    return observed

                original_orders = [{key: row[key] for key in ['sampleId', 'opening', 'remaining']}
                                   for row in main_result['physical']]

                def honest_batch_outcome(result):
                    rows, lines = result.get('physical') or [], result.get('lines') or []
                    stats, coverage = result.get('stats') or {}, result.get('coverage') or {}
                    published = {line['sampleId'] for line in lines}
                    physical_and_outcomes = (
                        result.get('current') is True and result.get('completed') == 2
                        and result.get('generated') == 2 and result.get('seed') == main_result['seed']
                        and result.get('orders') == original_orders and len(rows) == 2
                        and result.get('cancelled') is False and result.get('stale') is False
                        and stats.get('rejectedLines') == 0 and stats.get('progressErrors') == 0
                        and coverage.get('allRequestedSamplesGenerated') is True
                        and coverage.get('allGeneratedSamplesAnalyzed') is True
                        and coverage.get('globalOptimalityProven') is False
                        and coverage.get('universalCoverageProven') is False
                        and all(len(row['opening']) == 5 and len(row['remaining']) == 35
                                and row['all'] == row['main'] == declared_main
                                and row.get('issues') == []
                                and honest_sample_outcome(row, published) for row in rows)
                        and result.get('count') == len(lines) == result.get('videos')
                        and all(line['backend'] == 'ocgcore' and line['fresh']
                                and line['sameSource'] and line['sameBinding'] for line in lines))
                    if not physical_and_outcomes:
                        return False
                    if lines:
                        return (result.get('pass') is True
                                and result.get('status') == 'VERIFIED_SAMPLED_OPENINGS'
                                and 1 <= len(lines) <= 5)
                    return (result.get('pass') is False
                            and result.get('status') == 'NO_VERIFIED_SAMPLED_LINES'
                            and all(row['searchPass'] is False and row['verified'] == 0
                                    and row['publishable'] is False for row in rows))

                repeat_result = run_sample_batch({'maxNodes': 100, 'maxResponses': 20, 'maxMs': 6500,
                                                 'maxQueue': 1024, 'maxChoices': 64, 'maxWork': 10000,
                                                 'maxLines': 2})
                check('Repeating the same visible seed reproduces both physical permutations with honest bounded outcomes',
                      honest_batch_outcome(repeat_result), repeat_result)
                page.locator('#ygoNativeSamplesStart').click()
                page.wait_for_function('YGOUniversalSamplesWorkbench.report().busy===true')
                page.locator('#ygoNativeSamplesStop').click()
                page.wait_for_function('YGOUniversalSamplesWorkbench.report().busy===false')
                check('The actual Stop control clears every pending sampled result and video',
                      page.evaluate('()=>YGOUniversalSamplesWorkbench.lastSearch===null&&document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'))
                barrier = page.evaluate('''async()=>{
                  const l=sampleBarrierLine,p=await YGOUniversalBackend.replay(l,{deck:l.sourceSpec.deck,context:l.context});
                  return{pass:p.pass,status:p.status,sampleCurrent:YGOUniversalSamplesWorkbench.lastSearch!==null,
                    videos:document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length};
                }''')
                check('Late native work cannot republish cancelled sampled videos',
                      barrier.get('pass') is True and not barrier['sampleCurrent'] and barrier['videos'] == 0, barrier)
                await_result = run_sample_batch({'maxNodes': 80, 'maxResponses': 20, 'maxMs': 5000,
                                                'maxQueue': 1024, 'maxChoices': 64, 'maxWork': 10000,
                                                'maxLines': 1})
                check('The workbench can run again after cancellation with verified plays or explicit budget uncertainty',
                      honest_batch_outcome(await_result), await_result)
                legacy_result = page.evaluate('''async()=>{
                  const before=YGOUniversalWorkbench.input(),deckBefore=JSON.stringify(deckState),
                    samplesBefore=YGOUniversalSamplesWorkbench.lastSearch!==null;
                  YGOComboWorkbench.setGoal({requiredFieldIds:[before.openingIds[0]]});
                  const result=await YGOComboWorkbench.run({maxDepth:3,maxStates:60,maxMs:800}),
                    after=YGOUniversalWorkbench.input();
                  return{status:result.status,count:result.lines?.length,samplesBefore,
                    legacyCurrent:YGOComboWorkbench.lastSearch!==null,
                    sampleCurrent:YGOUniversalSamplesWorkbench.lastSearch!==null,
                    openingBefore:before.openingIds,openingAfter:after.openingIds,
                    remainingBefore:before.remainingDeckIds,remainingAfter:after.remainingDeckIds,
                    deckUnchanged:deckBefore===JSON.stringify(deckState)};
                }''')
                page.wait_for_function('()=>document.querySelectorAll("#comboVisualTop5 [data-sample-id]").length===0')
                check('A subsequent legacy analysis replaces sampled results in the same physical context',
                      legacy_result['samplesBefore'] and legacy_result['legacyCurrent']
                      and not legacy_result['sampleCurrent'] and legacy_result['deckUnchanged']
                      and legacy_result['openingBefore'] == legacy_result['openingAfter']
                      and legacy_result['remainingBefore'] == legacy_result['remainingAfter'], legacy_result)
                recovered_samples = run_sample_batch({'maxNodes': 80, 'maxResponses': 20, 'maxMs': 5000,
                                                     'maxQueue': 1024, 'maxChoices': 64, 'maxWork': 10000,
                                                     'maxLines': 1})
                check('Sampled analysis resumes after the legacy workbench with verified plays or explicit budget uncertainty',
                      honest_batch_outcome(recovered_samples), recovered_samples)
                seed_control = page.locator('#ygoCausalSeed')
                seed_control.fill('browser-sampled-openings-edited')
                seed_control.dispatch_event('change')
                check('Editing the real seed invalidates every old sampled result and video',
                      page.evaluate('()=>YGOUniversalSamplesWorkbench.lastSearch===null&&document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'))
                incompatibility = page.evaluate('''()=>{
                  const s=YGOUniversalWorkbench.input();s.nativeHistory={schema:'EXPLICIT_BROWSER_TEST_FIXTURE_NOT_VALIDATED'};
                  try{YGOUniversalDeckSamples.sample(s,{count:2,seed:'fixture'});return{rejected:false};}
                  catch(e){return{rejected:true,code:e.code,activeHistory:!!YGOUniversalWorkbench.input().nativeHistory};}
                }''')
                check('The pure sampler rejects an explicit fake history without importing or activating it',
                      incompatibility.get('rejected') is True
                      and incompatibility.get('code') == 'HISTORY_INCOMPATIBLE_WITH_NEW_OPENINGS'
                      and incompatibility.get('activeHistory') is False, incompatibility)
                page.evaluate('spec=>YGOComboWorkbench.loadNativeScenario(spec)', declared)
                page.locator('#ygoNativeSamplesEnabled').uncheck()
                check('Disabling the checkbox returns CALCULAR to one declared opening',
                      page.evaluate('()=>YGOUniversalSamplesWorkbench.enabled()') is False)
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('!YGOUniversalDeckEntry.isBusy && YGOUniversalWorkbench.lastSearch!==null')
                single = page.evaluate('''()=>{
                  const r=YGOUniversalWorkbench.lastSearch,s=YGOUniversalWorkbench.input();
                  return{pass:r.pass,count:r.lines.length,sampleCurrent:YGOUniversalSamplesWorkbench.lastSearch!==null,
                    same:r.lines.every(l=>!l.sampleId&&JSON.stringify(l.sourceSpec.openingIds)===JSON.stringify(s.openingIds)&&JSON.stringify(l.sourceSpec.remainingDeckIds)===JSON.stringify(s.remainingDeckIds)),
                    selection:YGOUniversalDeckEntry.report().last?.selection?.mode};
                }''')
                check('The unchanged single-opening route preserves its explicit hand and sourceSpec',
                      single['pass'] and 1 <= single['count'] <= 5 and single['same']
                      and not single['sampleCurrent'] and single['selection'] == 'DECLARED_OPENING_AND_ORDER', single)
                check('No uncaught browser exceptions occurred', not errors, errors)
                context.close()
                completed = True
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        report = {'schema': 'ygo-sampled-opening-browser/v1', 'pass': completed and all(row['pass'] for row in checks),
                  'checks': checks, 'pageErrors': errors, 'html': str(html), 'htmlSha256': html_hash,
                  'nativeEngineMocked': False, 'sampleProviderMocked': False, 'replayMocked': False,
                  'mainButtonMocked': False, 'externalNetworkAllowed': False,
                  'historyFixtureUsedOnlyForPureRejection': True, 'fakeHistoryActivated': False,
                  'physicalDeviceTest': False, 'screenReaderTest': False, 'fileModeVerified': False,
                  'deliveryMode': 'LOCALHOST_HTTP', 'firstNativeBatch': main_result,
                  'repeatNativeBatch': repeat_result, 'universalCertified': False}
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(report_path)}), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html', type=Path, default=ROOT / 'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/samples-browser-report.json')
    args = parser.parse_args()
    main(args.html, args.report)

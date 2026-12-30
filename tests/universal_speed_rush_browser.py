#!/usr/bin/env python3
"""Real packaged Speed/Rush UI with declared four-card hands and native proofs.

The Speed pool, event and restriction list below are explicit synthetic test
declarations. They do not claim official printed-card or event certification.
No engine, importer, workbench, format validator or replay API is replaced.
Optional imported Rush history headers are adapted to the browser binding and
then independently reconstructed by the real native history importer.
"""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import shutil
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FIXTURE_DAY = '2026-01-01'


def declared_context(scenario):
    fmt = scenario['context']['format']
    context = {'format': fmt, 'snapshot': {
        'format': fmt, 'effectiveDate': FIXTURE_DAY,
        'version': 'synthetic-native-ui-restrictions-v1', 'mode': 'BLACKLIST',
        'complete': True, 'source': 'https://example.test/declared-native-ui-restrictions',
        'data': []}}
    if fmt == 'speedDuel':
        ids = sorted({row['id'] for zone in ['main', 'extra', 'side']
                      for row in scenario['deck'][zone]})
        context['poolSnapshot'] = {'format': fmt, 'effectiveDate': FIXTURE_DAY,
                                   'version': 'synthetic-native-speed-pool-v1',
                                   'source': 'https://example.test/declared-speed-printed-pool',
                                   'complete': True, 'ids': ids,
                                   'officialAvailabilityVerified': False}
        context['event'] = {'format': fmt, 'id': 'synthetic-no-skill-speed-fixture',
                            'version': 'synthetic-v1', 'effectiveDate': FIXTURE_DAY,
                            'jurisdiction': 'EXPLICIT_SYNTHETIC_TEST_DECLARATION',
                            'source': 'https://example.test/declared-speed-event',
                            'requiresBanlist': True, 'sideMax': 6,
                            'officiallyCertified': False}
    return context


def with_context(scenario):
    result = copy.deepcopy(scenario)
    result['formatContext'] = declared_context(result)
    return result


def main(html, fixtures_path, report_path):
    body, fixture_bytes = html.read_bytes(), fixtures_path.read_bytes()
    fixture = json.loads(fixture_bytes)
    assert fixture['pass'] is True and fixture['nativeEngineMocked'] is False
    inputs = {key: with_context(fixture['browserFixtures'][key])
              for key in ['speedFirst', 'speedSecond', 'rushFirst', 'rushSecond']}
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
                page.set_default_timeout(240000)
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(origin + '/analyzer.html', wait_until='load')
                page.wait_for_function('window.YGOUniversalDeckEntry && window.YGOUniversalHistoryWorkbench')
                ready = page.evaluate('''async()=>{
                  await YGODataCatalog.ready;await YGOFormats.ready;await YGOUIState.ready;
                  await YGOComboWorkbench.ready;await YGOUniversalWorkbench.ready;
                  await YGOUniversalHistoryWorkbench.ready;await YGOUniversalSamplesWorkbench.ready;
                  await YGOUniversalDeckEntry.ready;await YGOUpdates.configure({automatic:false});
                  await YGOUniversalRulesUpdater.configure({automatic:false});
                  return{caps:YGOUniversalBackend.capabilities(),speed:YGOUniversalCoreScenario.policy('speedDuel'),
                    rush:YGOUniversalCoreScenario.policy('rush'),rushRows:YGODataCatalog.rawRows().filter(r=>r[6]==='cards-rush.cdb').length,
                    rushCoverage:YGODataCatalog.manifest.rushSourceCoverage};}''')
                check('The packaged backend exposes native Speed and Rush with four-card policies',
                      ready['caps']['available'] is True
                      and all(fmt in ready['caps']['formats'] for fmt in ['speedDuel', 'rush'])
                      and ready['speed']['openingHandSize'] == ready['rush']['openingHandSize'] == 4, ready)
                check('The synchronized Rush catalogue contains every usable source identity',
                      ready['rushCoverage']['completeTechnicalSnapshot'] is True
                      and ready['rushRows'] >= ready['rushCoverage']['usableRecordCount'] >= 3667
                      and ready['rushCoverage']['tcgEligibilityInferred'] is False)

                def reject_import(candidate):
                    return page.evaluate('''async scenario=>{
                      const state=()=>JSON.stringify({deck:deckState,input:YGOUniversalWorkbench.input(),context:YGOUIState.getFormatContext()});
                      const before=state();let code=null,message=null;
                      try{await YGOComboWorkbench.loadNativeScenario(scenario);}catch(e){code=e.code||null;message=String(e.message||e);}
                      return{code,message,unchanged:before===state()};}''', candidate)

                for key, scenario in inputs.items():
                    fmt, second = scenario['context']['format'], scenario['context']['goingSecond']
                    imported = page.evaluate('scenario=>YGOComboWorkbench.loadNativeScenario(scenario)', scenario)
                    initial = page.evaluate('''()=>{
                      const input=YGOUniversalWorkbench.input();window.nativeSmallOriginalInput=JSON.stringify(YGOComboWorkbench.nativeInput());
                      window.nativeSmallNodes=Object.fromEntries(['name','date','arch','comboVisualTop5'].map(id=>[id,document.getElementById(id)]));
                      window.nativeSmallHeaders=Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value]));
                      return{input,format:YGOUIState.getFormatContext().format,selects:document.querySelectorAll('#ygoCausalHand select').length,
                        audit:YGOFormats.validateDeck(input.deck,YGOUIState.getFormatContext()),
                        headers:nativeSmallHeaders,geometry:Object.fromEntries(['name','date','arch'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return[id,{x:r.x,y:r.y,w:r.width,h:r.height}];}))};}''')
                    check(key + ': real import retains the exact four cards and complete remaining order',
                          imported['pass'] is True and initial['format'] == fmt
                          and initial['input']['openingIds'] == scenario['openingIds']
                          and initial['input']['remainingDeckIds'] == scenario['remainingDeckIds']
                          and initial['selects'] == 4, initial['audit'])
                    check(key + ': declared construction is complete without official certification',
                          initial['audit']['constructionValid'] is True and initial['audit']['complete'] is True
                          and initial['audit']['officialLegalityCertified'] is False, initial['audit'])
                    page.evaluate('''()=>{const goal=document.getElementById('ygoUniversalGoal');goal.value='damage';goal.dispatchEvent(new Event('change',{bubbles:true}));}''')
                    page.locator('.main-calc-pad button.calc').click()
                    page.wait_for_function('!YGOUniversalDeckEntry.isBusy && YGOUniversalDeckEntry.report().last!==null')
                    actual = page.evaluate('''()=>{
                      const search=YGOUniversalWorkbench.lastSearch,entry=YGOUniversalDeckEntry.report().last;
                      window.nativeSmallResult=search;
                      return{entry,search:search?{pass:search.pass,status:search.status,count:search.lines.length,scope:search.scope,
                        fresh:search.lines.every(l=>l.replay?.pass&&l.replay?.status==='FRESH_NATIVE_REPLAY'),
                        lines:search.lines.map(l=>{const p=l.perspective,t=l.transcript,frames=t.snapshots.filter(s=>s.status!=='READY'),
                          start=frames.find(s=>s.turn?.player===p&&s.pendingPrompt?.player===p&&s.pendingPrompt?.type===11),
                          hand=s=>s?.zones.find(z=>z.controller===p&&z.location===2)?.cards.filter(Boolean).length,
                          placements=frames.flatMap(s=>s.zones.filter(z=>z.controller===p&&(z.location===4||z.location===8)).flatMap(z=>z.cards.flatMap((c,sequence)=>c?[{location:z.location,sequence}]:[])));
                          return{perspective:p,physicalInitialHand:t.spec.players[p].initialHand,
                            startingLP:t.spec[p===0?'team1':'team2'].startingLP,nativeStartingHand:hand(start),
                            ownDraws:t.messages.filter(m=>m.type===90&&m.player===p).map(m=>m.drawn.map(c=>c.code)),placements,
                            main2Seen:t.messages.some(m=>m.type===41&&m.phase===256),
                            standbySeen:t.messages.some(m=>m.type===41&&m.phase===2),
                            normalCount:l.decisions.filter(d=>d.player===p&&d.promptType===11&&d.response.type===1&&d.response.action===0).length};})}:null,
                        inputUnchanged:JSON.stringify(YGOComboWorkbench.nativeInput())===nativeSmallOriginalInput,
                        headersUnchanged:Object.entries(nativeSmallHeaders).every(([id,v])=>document.getElementById(id).value===v),
                        nodesUnchanged:Object.entries(nativeSmallNodes).every(([id,n])=>document.getElementById(id)===n),
                        geometry:Object.fromEntries(['name','date','arch'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return[id,{x:r.x,y:r.y,w:r.width,h:r.height}];}))};}''')
                    observations[key] = actual
                    result = actual['search']
                    check(key + ': original CALCULAR produces freshly verified native plays',
                          result is not None and result['pass'] is True and result['fresh']
                          and 1 <= result['count'] <= 5 and actual['entry']['freshReplayCount'] == result['count'], actual)
                    check(key + ': CALCULAR preserves manual input, headers, original nodes and positions',
                          actual['inputUnchanged'] and actual['headersUnchanged'] and actual['nodesUnchanged']
                          and actual['geometry'] == initial['geometry'])
                    expected_hand = 5 if fmt == 'rush' or second else 4
                    expected_draws = 1 if expected_hand == 5 else 0
                    check(key + ': the native mode owns LP, starting draw and original four-card declaration',
                          result['scope']['format'] == fmt and result['scope']['openingHandSize'] == 4
                          and all(row['physicalInitialHand'] == scenario['openingIds']
                                  and row['perspective'] == int(second)
                                  and row['startingLP'] == (8000 if fmt == 'rush' else 4000)
                                  and row['nativeStartingHand'] == expected_hand
                                  and len(row['ownDraws']) == expected_draws
                                  and all(len(draw) == 1 for draw in row['ownDraws'])
                                  for row in result['lines']), result)
                    check(key + ': native cards occupy only the three legal central field zones',
                          all(all(p['sequence'] in [1, 2, 3] for p in row['placements'])
                              and not row['main2Seen'] for row in result['lines']))
                    if fmt == 'speedDuel':
                        check(key + ': Speed preserves one normal summon per own turn',
                              all(row['normalCount'] <= 1 for row in result['lines']))
                    else:
                        check(key + ': Rush skips Standby while preserving native unlimited-summon declarations',
                              all(not row['standbySeen'] for row in result['lines'])
                              and result['scope']['normalSummonRule'] == 'NATIVE_UNLIMITED_SUMMONS_WITH_LEGAL_TRIBUTES_AND_ZONES')
                    fresh = page.evaluate('''async()=>{const line=nativeSmallResult.lines[0],proof=await YGOUniversalBackend.replay(line,{deck:line.sourceSpec.deck,context:line.context});return{pass:proof.pass,status:proof.status};}''')
                    check(key + ': a separate actual native replay verifies the selected play',
                          fresh['pass'] is True and fresh['status'] == 'FRESH_NATIVE_REPLAY', fresh)
                    page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n', arg=result['count'])
                    visual = page.locator('#comboVisualTop5 .ygo-reference-replay').first.evaluate('''e=>({
                      original:!!e.closest('#comboVisualTop5'),inactive:e.querySelectorAll('[data-inactive-zone="true"]').length,
                      monsterSlots:e.querySelectorAll('[data-location="4"]').length,fakeUID:!!e.querySelector('[data-uid]')})''')
                    check(key + ': videos keep five visual slots while marking unavailable outer zones',
                          visual['original'] and visual['inactive'] == 8 and visual['monsterSlots'] == 10
                          and not visual['fakeUID'], visual)

                for missing in ['poolSnapshot', 'event']:
                    invalid = copy.deepcopy(inputs['speedFirst'])
                    del invalid['formatContext'][missing]
                    rejected = reject_import(invalid)
                    check('Speed rejects missing ' + missing + ' before replacing the current physical scenario',
                          rejected['unchanged'] and rejected['code'] == 'NATIVE_SPEED_CONTEXT_REQUIRED', rejected)
                for key in ['speedFirst', 'rushFirst']:
                    invalid = copy.deepcopy(inputs[key])
                    invalid['openingIds'].append(invalid['remainingDeckIds'].pop(0))
                    rejected = reject_import(invalid)
                    check(key + ': a five-card declaration is rejected rather than silently resized',
                          rejected['unchanged'] and 'NATIVE_FOUR_PHYSICAL_OPENING_CARDS_REQUIRED' in (rejected['message'] or ''), rejected)
                    invalid = copy.deepcopy(inputs[key])
                    invalid['deck']['skills'] = [{'id': 300001001, 'qty': 1}]
                    rejected = reject_import(invalid)
                    check(key + ': a declared Skill is rejected explicitly before import',
                          rejected['unchanged'] and rejected['code'] == 'NATIVE_SKILL_NOT_IMPLEMENTED', rejected)

                invalid = copy.deepcopy(inputs['rushFirst'])
                legend_id = fixture['observations']['rushLegend']['exactSourceLegendId']
                replaced_ids = [invalid['remainingDeckIds'].pop() for _ in range(2)]
                for replaced in replaced_ids:
                    row = next(r for r in invalid['deck']['main'] if r['id'] == replaced)
                    row['qty'] -= 1
                    if row['qty'] == 0:
                        invalid['deck']['main'].remove(row)
                invalid['remainingDeckIds'].extend([legend_id, legend_id])
                invalid['deck']['main'].append({'id': legend_id, 'qty': 2, 'legend': False})
                rejected = reject_import(invalid)
                check('Rush rejects duplicate actual Legend flags despite a false row declaration',
                      rejected['unchanged'] and rejected['message'] is not None
                      and ('LEGEND' in rejected['message'] or 'legend' in rejected['message']), rejected)

                invalidated = page.evaluate('''()=>{
                  window.nativeSmallContextUpdateObserved=false;
                  window.addEventListener('ygo-ui-state-updated',()=>{nativeSmallContextUpdateObserved=true;},{once:true});
                  const ctx=YGOUIState.getFormatContext();ctx.snapshot.version='changed-rush-context';YGOUIState.setFormatContext(ctx);
                  return YGOUniversalWorkbench.lastSearch===null;
                }''')
                page.wait_for_function('nativeSmallContextUpdateObserved', timeout=5000)
                check('Changing a declared format context invalidates its previous videos and results',
                      invalidated and page.evaluate('nativeSmallContextUpdateObserved && YGOUniversalWorkbench.lastSearch===null && document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'))

                page.evaluate('scenario=>YGOComboWorkbench.loadNativeScenario(scenario)', inputs['speedFirst'])
                page.evaluate('''()=>{for(const select of document.querySelectorAll('#ygoCausalHand select')){select.value='';select.dispatchEvent(new Event('change',{bubbles:true}));}}''')
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('!YGOUniversalDeckEntry.isBusy && YGOUniversalDeckEntry.report().last!==null')
                sampled = page.evaluate('''()=>({entry:YGOUniversalDeckEntry.report().last,input:YGOUniversalWorkbench.input()})''')
                observations['automaticSpeedOpening'] = sampled
                check('An empty Speed hand uses the actual sampler for four cards and sixteen remaining copies',
                      sampled['entry']['selection']['mode'] == 'SEEDED_SINGLE_OPENING'
                      and len(sampled['input']['openingIds']) == 4
                      and len(sampled['input']['remainingDeckIds']) == 16, sampled['entry'])

                if 'rushRefillHistory' in fixture['browserFixtures']:
                    scenario = with_context(fixture['browserFixtures']['rushRefillScenario'])
                    history = fixture['browserFixtures']['rushRefillHistory']
                    imported = page.evaluate('''async data=>{
                      const history=structuredClone(data.history),binding=YGOUniversalBackend.nativeBinding();
                      history.binding=structuredClone(binding);history.transcript.binding=structuredClone(binding);
                      const result=await YGOUniversalHistoryWorkbench.importHistory({schema:'ygo-native-history-file/v1',initialScenario:data.scenario,history});
                      const state=YGOUniversalHistoryWorkbench.report(),snapshot=state.snapshot;
                      return{pass:result.pass,descriptor:state.descriptor,snapshot,
                        hand:snapshot.zones.find(z=>z.controller===0&&z.location===2).cards.filter(Boolean).length,
                        field:snapshot.zones.find(z=>z.controller===0&&z.location===4).cards.filter(Boolean).length};
                    }''', {'scenario': scenario, 'history': history})
                    observations['independentlyRevalidatedRushRefill'] = imported
                    check('A real Rush history reconstructs two native normal summons and a five-card refill',
                          imported['pass'] is True and imported['snapshot']['turn']['number'] == 3
                          and imported['hand'] == 5 and imported['field'] == 2, imported['descriptor'])
                    resumed = page.evaluate('''async()=>{
                      const budget=document.getElementById('ygoUniversalBudget');budget.value='120000';budget.dispatchEvent(new Event('change',{bubbles:true}));
                      const goal=document.getElementById('ygoUniversalGoal');goal.value='damage';goal.dispatchEvent(new Event('change',{bubbles:true}));
                      const selectedLimits=YGOUniversalWorkbench.searchLimits(),r=await YGOUniversalWorkbench.run();window.nativeRushRefillResult=r;return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope,stats:r.stats,coverage:r.coverage,issues:r.issues,selectedLimits,lineLimits:r.lines?.map(l=>l.searchLimits),
                      proof:r.lines?.every(l=>l.replay?.pass&&l.replay?.status==='FRESH_NATIVE_REPLAY'),
                      evidence:r.lines?.map(l=>({normalCount:l.decisions.filter(d=>d.player===0&&d.promptType===11&&d.response.type===1&&d.response.action===0).length,
                        refill:l.transcript.messages.filter(m=>m.type===90&&m.player===0).map(m=>m.drawn.length)}))};}''')
                    observations['rushRefillContinuation'] = resumed
                    check('The reconstructed Rush continuation has a fresh replay retaining its prior refill and summons',
                          resumed['pass'] is True and resumed['proof'] and resumed['count'] >= 1
                          and resumed['selectedLimits']['maxMs'] == 120000
                          and all(limits == resumed['selectedLimits'] for limits in resumed['lineLimits'])
                          and resumed['scope']['startsFromVerifiedNativeHistory'] is True
                          and all(row['normalCount'] >= 2 and 2 in row['refill'] for row in resumed['evidence']), resumed)
                check('No uncaught browser errors', not errors, errors)
                done = True
                context.close()
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        report = {'schema': 'ygo-native-speed-rush-browser/v1', 'pass': done and all(r['pass'] for r in checks),
                  'checks': checks, 'pageErrors': errors, 'htmlSha256': hashlib.sha256(body).hexdigest(),
                  'fixtureSha256': hashlib.sha256(fixture_bytes).hexdigest(), 'nativeEngineMocked': False,
                  'replayMocked': False, 'formatValidatorMocked': False, 'mainButtonMocked': False,
                  'speedPoolAndEventSyntheticDeclaredFixture': True, 'speedOfficialPrintEligibilityCertified': False,
                  'rushHistoryHeaderAdaptation': 'NODE_RECORDED_TRAJECTORY_REVALIDATED_WITH_BROWSER_BINDING',
                  'refillHistoryIsSearchDiscoveryClaim': False,
                  'rushContinuationSearchBudget': observations.get('rushRefillContinuation', {}).get('selectedLimits'),
                  'rushContinuationBudgetSelectedThroughActualControl': 'rushRefillContinuation' in observations,
                  'rushContinuationBudgetIsDefaultMainButtonBudget': False,
                  'deliveryMode': 'LOCALHOST_HTTP', 'externalNetworkAllowed': False,
                  'fileModeVerified': False, 'physicalDeviceTest': False, 'screenReaderTest': False,
                  'observations': observations, 'universalCertified': False}
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(report_path)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--html', type=Path, required=True)
    parser.add_argument('--fixtures', type=Path, default=ROOT / '.cache/universal/speed-rush-native-report.json')
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/377/speed-rush-browser-report.json')
    args = parser.parse_args()
    main(args.html, args.fixtures, args.report)

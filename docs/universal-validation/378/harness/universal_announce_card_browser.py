#!/usr/bin/env python3
"""Actual packaged worker declarations, filtered native continuations and videos.

Native Node fixture headers are explicitly adapted to the browser SDK binding;
the real history importer reconstructs every message/query before continuation.
No executor, catalogue, importer, search, response provider or replay is mocked.
The technical declaration universe is not certified as an official dated pool.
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
    fixture = json.loads(fixture_bytes)
    assert fixture['pass'] is True and fixture['announcementEnumerationTested'] is True
    assert fixture['protocolDiscoveryCompleted'] is False
    assert fixture['nativeEngineMocked'] is False
    fixtures = fixture['browserFixtures']
    cards_bytes = (ROOT / '.cache/universal/card-data.json').read_bytes()
    assert hashlib.sha256(cards_bytes).hexdigest() == fixture['binding']['cardDataHash']
    cards = json.loads(cards_bytes)['cardDataMap']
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
                page.wait_for_function('window.YGOUniversalHistoryWorkbench && window.YGOUniversalDeckEntry')
                ready = page.evaluate('''async()=>{
                  await YGODataCatalog.ready;await YGOFormats.ready;await YGOUIState.ready;
                  await YGOUpdates.ready;await YGOComboWorkbench.ready;
                  await YGOUniversalWorkbench.ready;await YGOUniversalHistoryWorkbench.ready;
                  await YGOUniversalSamplesWorkbench.ready;await YGOUniversalDeckEntry.ready;
                  await YGOUpdates.configure({automatic:false});
                  await YGOUniversalRulesUpdater.configure({automatic:false});
                  return{caps:YGOUniversalBackend.capabilities(),binding:YGOUniversalBackend.nativeBinding()};
                }''')
                check('The packaged browser has the actual general native backend and matching technical data',
                      ready['caps']['available'] is True
                      and all(ready['binding'][key] == fixture['binding'][key]
                              for key in ['coreHash', 'cardDataHash', 'scriptsCommit', 'scriptsManifestHash', 'protocolVersion']))
                check('Node and browser SDK header adaptation is explicit rather than an unchanged binary claim',
                      ready['binding']['sdkHash'] != fixture['binding']['sdkHash'])
                check('Declaration analysis controls remain in the closed original tools panel',
                      page.locator('#ygoUniversalWorkbench').evaluate(
                          '(e)=>e.closest("#ygoToolsPanel")!==null&&!e.closest("#ygoToolsPanel").open'))

                def import_history(key, field):
                    data = fixtures[key]
                    return page.evaluate('''async data=>{
                      const scenario=structuredClone(data.scenario),history=structuredClone(data.history),
                        originalBinding=structuredClone(history.binding),activeBinding=YGOUniversalBackend.nativeBinding();
                      history.binding=structuredClone(activeBinding);history.transcript.binding=structuredClone(activeBinding);
                      const result=await YGOUniversalHistoryWorkbench.importHistory({schema:'ygo-native-history-file/v1',initialScenario:scenario,history});
                      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                      const state=YGOUniversalHistoryWorkbench.report(),validated=YGOUniversalHistoryWorkbench.currentHistory();
                      return{pass:result.pass,descriptor:state.descriptor,snapshot:state.snapshot,
                        input:YGOUniversalWorkbench.input(),originalBinding,activeBinding,
                        rivalDeckToOwnHandMoves:validated.transcript.messages.filter(m=>m.type===50&&m.from?.controller===1&&m.from?.location===1&&m.to?.controller===0&&m.to?.location===2).map(m=>({card:m.card,from:m.from,to:m.to,reason:m.reason}))};
                    }''', {'scenario': data['scenario'], 'history': data[field]})

                limits = {'maxNodes': 320, 'maxResponses': 40, 'maxMs': 30000,
                          'maxChoices': 128, 'maxWork': 10000, 'maxQueue': 2400, 'maxLines': 5}
                for key in ['prohibition', 'lullaby']:
                    assert fixtures[key]['prefixCapturedFromActualPausedNativeInstance'] is True
                    imported = import_history(key, 'beforeDeclarationHistory')
                    observations[key + 'PrefixImport'] = imported
                    check(key + ': the real importer reconstructs the authentic native pause before declaring',
                          imported['pass'] is True
                          and imported['snapshot']['pendingPrompt']['type'] == 142
                          and imported['snapshot']['pendingPrompt']['player'] == 0
                          and imported['descriptor']['responseCount'] > 0,
                          imported['descriptor'])
                    check(key + ': both original forty-card physical decks and exact initial hand remain declared',
                          all(sum(row['qty'] for row in imported['input'][zone]['main']) == 40
                              for zone in ['deck', 'opponentDeck'])
                          and imported['input']['openingIds'] == fixtures[key]['scenario']['openingIds']
                          and imported['input']['remainingDeckIds'] == fixtures[key]['scenario']['remainingDeckIds'])
                    if key == 'lullaby':
                        check('Lullaby native history has already paid the exact 2000LP cost before the declaration',
                              imported['snapshot']['field']['players'][0]['lp'] == 6000
                              and imported['snapshot']['field']['players'][1]['lp'] == 8000)
                    page.evaluate('''()=>{
                      window.announceOriginalInput=JSON.stringify(YGOComboWorkbench.nativeInput());
                      window.announceOriginalNodes=Object.fromEntries(['name','date','arch','comboVisualTop5'].map(id=>[id,document.getElementById(id)]));
                      window.announceOriginalHeaders=Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value]));
                      window.announceOriginalGeometry=Object.fromEntries(['name','date','arch'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return[id,{x:r.x,y:r.y+scrollY,w:r.width,h:r.height}];}));
                    }''')
                    result = page.evaluate('''async limits=>{
                      const r=await YGOUniversalWorkbench.run({goal:'resources',limits});window.announceActualResult=r;
                      return{pass:r.pass,status:r.status,count:r.lines?.length,stats:r.stats,coverage:r.coverage,scope:r.scope,
                        fresh:r.lines?.every(l=>l.replay?.pass&&l.replay?.status==='FRESH_NATIVE_REPLAY'),
                        declarations:r.lines?.map(l=>l.transcript.responses.filter(r=>r.type===18).map(r=>r.card)),
                        lp:r.lines?.map(l=>l.transcript.snapshots.at(-1).field.players[0].lp),
                        historyCounts:r.lines?.map(l=>l.historyResponseCount),
                        announcementIndexes:r.lines?.map(l=>l.transcript.responses.findIndex(r=>r.type===18))};
                    }''', limits)
                    observations[key + 'Search'] = result
                    check(key + ': the actual worker search passes the declaration and finds fresh meaningful continuations',
                          result['pass'] is True and 1 <= result['count'] <= 5 and result['fresh']
                          and all(len(row) == 1 for row in result['declarations'])
                          and all(index >= count for index, count in zip(result['announcementIndexes'], result['historyCounts'])), result)
                    check(key + ': the truncated declaration universe remains explicitly incomplete',
                          result['coverage']['candidateEnumerationComplete'] is False
                          and result['coverage']['exhaustiveNativeCertificate'] is False
                          and result['coverage']['globalOptimalityProven'] is False
                          and any('max-choices' in reason for reason in result['coverage']['stopReasons']))
                    if key == 'lullaby':
                        selected = [code for row in result['declarations'] for code in row]
                        check('Actual Lullaby worker choices satisfy the native monster and non-Extra opcode filter',
                              all(code in map(int, cards) and cards[str(code)]['type'] & 1
                                  and not cards[str(code)]['type'] & 75505728 for code in selected), selected)
                        check('Lullaby continuation retains its native cost without paying or refunding it again',
                              all(lp == 6000 for lp in result['lp']), result['lp'])
                    proof = page.evaluate('''async()=>{
                      const l=announceActualResult.lines[0];const proof=await YGOUniversalBackend.replay(l,{deck:l.sourceSpec.deck,context:l.context});
                      return{pass:proof.pass,status:proof.status,count:proof.transcript?.responses?.length};
                    }''')
                    observations[key + 'SeparateReplay'] = proof
                    check(key + ': a separate actual browser replay verifies the complete chosen trajectory', proof['pass'] is True, proof)
                    page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n', arg=result['count'])
                    article = page.locator('#comboVisualTop5 .ygo-reference-replay').first
                    advance = result['announcementIndexes'][0] + 1 - result['historyCounts'][0]
                    assert advance >= 1
                    for _ in range(advance):
                        article.get_by_role('button', name='Siguiente', exact=True).click()
                    expected_caption = page.evaluate('''()=>{
                      const response=announceActualResult.lines[0].transcript.responses.find(r=>r.type===18),
                        card=YGODataCatalog.lookup(response.card);return'Declarar carta · '+(card?.name||'Carta '+String(response.card));
                    }''')
                    caption = article.locator('[data-role="replay-caption"]').inner_text()
                    check(key + ': the existing video shows the actually declared card name from its fresh response', expected_caption in caption, {'expected': expected_caption, 'caption': caption})
                    unchanged = page.evaluate('''()=>({
                      input:JSON.stringify(YGOComboWorkbench.nativeInput())===announceOriginalInput,
                      nodes:Object.entries(announceOriginalNodes).every(([id,node])=>document.getElementById(id)===node),
                      headers:Object.entries(announceOriginalHeaders).every(([id,value])=>document.getElementById(id).value===value),
                      geometry:Object.entries(announceOriginalGeometry).every(([id,old])=>{const r=document.getElementById(id).getBoundingClientRect();const next={x:r.x,y:r.y+scrollY,w:r.width,h:r.height};return Object.keys(old).every(k=>Math.abs(old[k]-next[k])<=1);})
                    })''')
                    check(key + ': search and video preserve the original physical declaration, headers, nodes and geometry', all(unchanged.values()), unchanged)

                full = import_history('lullaby', 'history')
                observations['lullabyActualHighCardTransferImport'] = full
                own_hand = next(z for z in full['snapshot']['zones'] if z['controller'] == 0 and z['location'] == 2)['cards']
                check('The genuine high-passcode Lullaby trajectory is independently reconstructed in the browser',
                      full['pass'] is True and full['snapshot']['field']['players'][0]['lp'] == 6000
                      and any(card and card['code'] == 89631139 for card in own_hand), full['descriptor'])
                check('The reconstructed full Lullaby history retains the actual rival Deck to own hand native MOVE',
                      any(move['card'] == 89631139 for move in full['rivalDeckToOwnHandMoves']),
                      full['rivalDeckToOwnHandMoves'])
                page.evaluate('''()=>{const goal=document.getElementById('ygoUniversalGoal');goal.value='damage';goal.dispatchEvent(new Event('change',{bubbles:true}));}''')
                check('A changed declared objective retires prior native results and their videos',
                      page.evaluate('YGOUniversalWorkbench.lastSearch===null&&document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'))
                check('No uncaught browser errors occurred', not errors, errors)
                context.close()
                completed = True
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        report = {'schema': 'ygo-native-announce-card-browser/v1',
                  'pass': completed and all(row['pass'] for row in checks),
                  'checks': checks, 'observations': observations, 'pageErrors': errors,
                  'html': str(html), 'htmlSha256': hashlib.sha256(body).hexdigest(),
                  'fixture': str(fixture_path), 'fixtureSha256': hashlib.sha256(fixture_bytes).hexdigest(),
                  'testSourceSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                  'originalNodeBinding': fixture['binding'],
                  'browserHeaderAdaptationRequiresFreshHistoryValidation': True,
                  'nativeEngineMocked': False, 'replayMocked': False,
                  'historyImporterMocked': False, 'searchMocked': False,
                  'externalNetworkAllowed': False, 'fileModeVerified': False,
                  'physicalDeviceTest': False, 'screenReaderTest': False,
                  'officialDatedNamePoolCertified': False, 'bestDeclarationProven': False,
                  'globalOptimalityProven': False, 'universalCertified': False,
                  'deliveryMode': 'LOCALHOST_HTTP_WITH_EXTERNAL_REQUESTS_BLOCKED'}
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(report_path)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html', type=Path, required=True)
    parser.add_argument('--fixtures', type=Path, default=ROOT / '.cache/universal/analysis-edopro378/announce-native/validated/announce-card-native-report.json')
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/analysis-edopro378/announce-browser-report.json')
    args = parser.parse_args()
    main(args.html, args.fixtures, args.report)

#!/usr/bin/env python3
"""Real HTML: a native rival turn, verified prior fields and continuations.

Every prior state is reconstructed from physical declarations and native
responses. No engine, transport, history API, replay result or event is replaced.
Only the temporary localhost server is reachable. This does not verify file://,
official legality, arbitrary history coverage or adversarial optimality.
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


def declared_scenario():
    pack = json.loads((ROOT / '.cache/universal/card-data.json').read_text())
    known = {row[0] for row in json.loads((ROOT / 'src/data/cards.json').read_text())}
    normals = [int(code) for code, row in pack['recordsBySource']['cards.cdb'].items()
               if row['data']['type'] == 17 and row['data']['level'] >= 7
               and row['data']['alias'] == 0 and row['sourceTags']['ot'] & 2
               and int(code) in known][:12]
    assert len(normals) == 12

    def declaration(special, opening):
        deck = {'main': [{'id': special, 'qty': 1}, {'id': 69140098, 'qty': 3}]
                        + [{'id': code, 'qty': 3} for code in normals], 'extra': [], 'side': []}
        remaining = [row['id'] for row in deck['main'] for _ in range(row['qty'])]
        for code in opening:
            remaining.remove(code)
        remaining.remove(69140098)
        remaining.insert(0, 69140098)
        assert len(remaining) == 35
        return deck, opening, remaining

    own = declaration(70368879, [70368879] + normals[:4])
    rival = declaration(14558127, [69140098] + normals[:4])
    assert 14558127 not in rival[1] and 14558127 in rival[2]
    return {'deck': own[0], 'openingIds': own[1], 'remainingDeckIds': own[2],
            'opponentDeck': rival[0], 'opponentOpeningIds': rival[1], 'opponentRemainingDeckIds': rival[2],
            'context': {'format': 'tcg', 'goingSecond': True, 'opponentPolicy': 'PASS',
                        'nativeOpponentPolicy': 'pass-optional', 'nativeOwnTurns': 1}}


def state_identity(page):
    return page.evaluate('''async()=>{
      const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
        new TextEncoder().encode(JSON.stringify(value))))).map(x=>x.toString(16).padStart(2,'0')).join('');
      return{format:YGOUIState.getFormatContext().format,deck:await digest(deckState),
        input:await digest(YGOUniversalWorkbench.input()),
        history:await digest(YGOUniversalHistoryWorkbench.currentHistory()),
        descriptor:YGOUniversalHistoryWorkbench.report().descriptor,
        headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null]))};
    }''')


def main(html, report_path):
    html_bytes = html.read_bytes()
    html_sha256 = hashlib.sha256(html_bytes).hexdigest()
    checks, errors, observations = [], [], {}
    completed = False
    scenario = declared_scenario()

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
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.set_default_timeout(120000)
                page.goto(origin + '/analyzer.html', wait_until='load')
                page.wait_for_function('window.YGOUniversalHistoryWorkbench&&window.YGOUniversalWorkbench')
                ready = page.evaluate('''async()=>{
                  await YGODataCatalog.ready;await YGOUIState.ready;await YGOComboWorkbench.ready;
                  await YGOUniversalWorkbench.ready;await YGOUniversalRulesUpdater.ready;await YGOUpdates.ready;
                  await YGOUpdates.configure({automatic:false});await YGOUniversalRulesUpdater.configure({automatic:false});
                  return{history:await YGOUniversalHistoryWorkbench.ready,
                    selected:YGOUniversalHistoryWorkbench.report().selected,
                    native:YGOUniversalBackend.capabilities(),
                    loader:typeof YGOComboWorkbench.loadNativeScenario};
                }''')
                check('The packaged history workbench starts ready without a fabricated previous field',
                      ready['history'] is True and ready['selected'] is False and ready['loader'] == 'function', ready)
                check('New history controls stay inside the initially closed tools panel',
                      page.locator('#ygoNativeHistory').evaluate(
                          '(e)=>e.closest("#ygoUniversalWorkbench")!==null&&e.closest("#ygoToolsPanel")!==null&&!e.closest("#ygoToolsPanel").open'))
                imported = page.evaluate('spec=>YGOComboWorkbench.loadNativeScenario(spec)', scenario)
                check('Both complete physical decks and initial five-card hands load through the real importer',
                      imported.get('pass') is True and page.evaluate('''()=>{
                        const s=YGOUniversalWorkbench.input();return s.context.goingSecond===true&&
                          s.openingIds.length===5&&s.remainingDeckIds.length===35&&s.opponentOpeningIds.length===5&&
                          s.opponentRemainingDeckIds.length===35&&s.opponentOpeningIds.includes(69140098)&&
                          !s.opponentOpeningIds.includes(14558127)&&!s.nativeHistory&&
                          s.context.seed===null&&document.querySelector('#ygoCausalSeed').value==='';
                      }'''), imported)
                page.evaluate('()=>YGOReferenceView.openTools("ygoNativeHistory")')
                page.locator('#ygoNativeHistory > summary').click()
                page.locator('#ygoNativeHistoryPrepare').click()
                page.wait_for_function('''()=>!YGOUniversalHistoryWorkbench.isBusy&&
                  document.querySelector('#ygoNativeHistoryStatus').textContent.trim().length>0''')
                prepared = page.evaluate('''()=>{
                  const r=YGOUniversalHistoryWorkbench.report(),h=YGOUniversalHistoryWorkbench.currentHistory(),s=YGOUniversalWorkbench.input();
                  return{selected:r.selected,descriptor:r.descriptor,choices:r.choices,
                    snapshot:r.snapshot,historyResponses:h?.transcript?.responses?.length,
                    nativeHistoryPresent:!!s.nativeHistory,sourceHistoryResponses:s.nativeHistory?.transcript?.responses?.length,
                    current:document.querySelector('#ygoNativeHistoryCurrent').textContent,
                    status:document.querySelector('#ygoNativeHistoryStatus').textContent,
                    adversarialRobustnessProven:r.adversarialRobustnessProven};
                }''')
                check('The actual preparation button selects a newly replayed native opponent history',
                      prepared['selected'] is True and 1 <= prepared.get('choices', 0) <= 5
                      and prepared.get('historyResponses', 0) > 0
                      and prepared['nativeHistoryPresent']
                      and prepared['sourceHistoryResponses'] == prepared['historyResponses'],
                      {'selected': prepared['selected'], 'choices': prepared['choices'],
                       'historyResponses': prepared['historyResponses'], 'status': prepared['status']})
                prior = prepared['snapshot']
                rival_cards = [card for zone in prior['zones'] if zone['controller'] == 0 and zone['location'] == 4
                               for card in zone['cards'] if card]
                own_hand = [card for zone in prior['zones'] if zone['controller'] == 1 and zone['location'] == 2
                            for card in zone['cards'] if card]
                check('The prior board comes from an actual rival Gemini normal summon and a native sixth-card draw',
                      prior['turn']['number'] == 2 and prior['turn']['player'] == 1
                      and any(card['code'] == 69140098 and card['attack'] == 1900 for card in rival_cards)
                      and len(own_hand) == 6,
                      {'turn': prior['turn'], 'rivalCards': [{'code': card['code'], 'attack': card.get('attack')} for card in rival_cards],
                       'ownHandSize': len(own_hand)})
                check('The prepared rival turn stays an explicit conditional scenario without an optimal-strategy claim',
                      prepared['adversarialRobustnessProven'] is False
                      and 'reconstruyen' in prepared['current']
                      and prepared['descriptor']['responseCount'] == prepared['historyResponses'], prepared['descriptor'])
                first = page.evaluate('''async()=>{
                  const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:260,maxResponses:48,
                    maxMs:16000,maxQueue:1800,maxChoices:128,maxWork:10000,maxLines:5}});window.historyFirstResult=r;
                  return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope,stats:r.stats,
                    lines:r.lines?.map(line=>({first:line.firstOwnTurn,last:line.lastOwnTurnNumber,
                      history:line.historyResponseCount,sourceHistory:line.sourceSpec.nativeHistory?.transcript?.responses?.length,
                      marked:line.decisions.slice(0,line.historyResponseCount).every(d=>d.historyApplied===true),
                      fresh:line.replay?.pass===true&&line.replay?.status==='FRESH_NATIVE_REPLAY'}))};
                }''')
                check('General search continues from the reconstructed opponent board with fresh native proofs',
                      first.get('pass') is True and 1 <= first.get('count', 0) <= 5
                      and first['scope'].get('startsFromVerifiedNativeHistory') is True, first)
                check('Every displayed continuation retains its original history and counts the correct own turn',
                      all(line['first'] == 2 and line['last'] == 2
                          and line['history'] == prepared['historyResponses'] == line['sourceHistory']
                          and line['marked'] and line['fresh'] for line in first['lines']), first['lines'])
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',
                                       arg=first['count'])
                replay = page.locator('#comboVisualTop5 .ygo-reference-replay').first
                initial_render = replay.evaluate('''e=>({historyResponses:e.dataset.historyResponses,
                  own:e.querySelector('[data-role="own-resources"]').textContent,
                  perspective:e.querySelector('.ygo449-field').dataset.perspective,
                  rival:[...e.querySelectorAll('[data-controller="0"][data-location="4"]')].map(x=>x.textContent),
                  caption:e.querySelector('[data-role="replay-caption"]').textContent,
                  initialHand:e.querySelector('[data-role="initial-hand"]')?.textContent??null,
                  previousEnabled:!e.querySelector('button').disabled,fakeUid:!!e.querySelector('[data-uid]')})''')
                check('The actual video starts at the verified prior board rather than an invented empty field',
                      initial_render['historyResponses'] == str(prepared['historyResponses'])
                      and initial_render['perspective'] == '1' and 'Mano: 6' in initial_render['own']
                      and any('Gemini' in value for value in initial_render['rival'])
                      and initial_render['initialHand'] and 'Upstart' in initial_render['initialHand']
                      and initial_render['previousEnabled'] and not initial_render['fakeUid'], initial_render)
                replay.get_by_role('button', name='Anterior', exact=True).click()
                previous_render = replay.evaluate('''e=>({caption:e.querySelector('[data-role="replay-caption"]').textContent,
                  own:e.querySelector('[data-role="own-resources"]').textContent})''')
                check('Previous can inspect the actual earlier rival-turn frame',
                      previous_render['caption'] != initial_render['caption']
                      and 'Turno rival' in previous_render['caption'] and 'Mano: 5' in previous_render['own'], previous_render)
                for _ in range(prepared['historyResponses'] - 1):
                    replay.get_by_role('button', name='Anterior', exact=True).click()
                origin_render = replay.evaluate('''e=>({caption:e.querySelector('[data-role="replay-caption"]').textContent,
                  own:e.querySelector('[data-role="own-resources"]').textContent,
                  rival:[...e.querySelectorAll('[data-controller="0"][data-location="4"]')].map(x=>x.textContent)})''')
                check('The full recorded prefix can be rewound to its real origin without a caption exception',
                      replay.get_by_role('button', name='Anterior', exact=True).is_disabled()
                      and 'Mano: 5' in origin_render['own']
                      and not any('Gemini' in value for value in origin_render['rival'])
                      and origin_render['caption'] and not errors,
                      {'origin': origin_render, 'pageErrors': errors})
                for _ in range(prepared['historyResponses']):
                    replay.get_by_role('button', name='Siguiente', exact=True).click()
                restored_render = replay.evaluate('''e=>({caption:e.querySelector('[data-role="replay-caption"]').textContent,
                  own:e.querySelector('[data-role="own-resources"]').textContent,
                  rival:[...e.querySelectorAll('[data-controller="0"][data-location="4"]')].map(x=>x.textContent)})''')
                check('Forward returns to the native six-card starting point of the continuation',
                      'Mano: 6' in restored_render['own'] and restored_render['caption'] == initial_render['caption']
                      and any('Gemini' in value for value in restored_render['rival']))
                with page.expect_download() as download_info:
                    exported = page.evaluate('()=>YGOUniversalHistoryWorkbench.exportLine(historyFirstResult.lines[0])')
                download = download_info.value
                download_path = ROOT / '.cache/universal/history-browser-export.json'
                download.save_as(str(download_path))
                packet_bytes = download_path.read_bytes()
                packet = json.loads(packet_bytes)
                check('A real JSON download exports the complete history only after another native replay',
                      exported.get('pass') is True and download.suggested_filename == 'Historia_nativa_YuGiOh.json'
                      and packet['schema'] == 'ygo-native-history-file/v1'
                      and packet['history']['schema'] == 'ygo-native-history/v1'
                      and not packet['initialScenario'].get('nativeHistory')
                      and len(packet['history']['transcript']['responses']) > prepared['historyResponses'],
                      {'bytes': len(packet_bytes), 'sha256': hashlib.sha256(packet_bytes).hexdigest(),
                       'responses': len(packet['history']['transcript']['responses'])})
                used = page.evaluate('()=>YGOUniversalHistoryWorkbench.useLine(historyFirstResult.lines[0])')
                used_state = page.evaluate('()=>YGOUniversalHistoryWorkbench.report()')
                check('Using a result as history preserves its whole native origin and clears old videos',
                      used.get('pass') is True and used_state['selected'] is True
                      and used_state['snapshot']['turn']['number'] == 3
                      and used_state['descriptor']['responseCount'] == len(packet['history']['transcript']['responses'])
                      and page.evaluate('''()=>YGOUniversalWorkbench.lastSearch===null&&
                        document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length===0'''), used['descriptor'])
                page.locator('#ygoNativeHistoryImport').set_input_files(str(download_path))
                page.wait_for_function('''n=>!YGOUniversalHistoryWorkbench.isBusy&&
                  document.querySelector('#ygoNativeHistoryImport').value===''&&
                  YGOUniversalHistoryWorkbench.report().descriptor?.responseCount===n''',
                                       arg=len(packet['history']['transcript']['responses']))
                file_import = page.evaluate('()=>YGOUniversalHistoryWorkbench.report()')
                check('The actual file-input handler restores the exported native history',
                      file_import['selected'] is True and file_import['snapshot']['turn']['number'] == 3
                      and file_import['descriptor']['transcriptSha256'] == used_state['descriptor']['transcriptSha256'],
                      file_import['descriptor'])
                default_seed_imports = []
                for mode in ['omitted', 'zero']:
                    variant = copy.deepcopy(packet)
                    if mode == 'omitted':
                        variant['initialScenario']['context'].pop('seed', None)
                    else:
                        variant['initialScenario']['context']['seed'] = 0
                    seed_input = page.locator('#ygoCausalSeed')
                    seed_input.fill('different-visible-seed-' + mode)
                    seed_input.press('Tab')
                    before_default = page.evaluate('''()=>({seed:document.querySelector('#ygoCausalSeed').value,
                      inputSeed:YGOUniversalWorkbench.input().context.seed,
                      remaining:YGOUniversalWorkbench.input().remainingDeckIds??null})''')
                    variant_path = ROOT / ('.cache/universal/history-browser-default-' + mode + '.json')
                    variant_path.write_text(json.dumps(variant, ensure_ascii=False))
                    page.locator('#ygoNativeHistoryImport').set_input_files(str(variant_path))
                    page.wait_for_function('''()=>!YGOUniversalHistoryWorkbench.isBusy&&
                      document.querySelector('#ygoNativeHistoryImport').value===''
                    ''')
                    restored_default = page.evaluate('''()=>({input:YGOUniversalWorkbench.input(),
                      seed:document.querySelector('#ygoCausalSeed').value,
                      report:YGOUniversalHistoryWorkbench.report(),
                      status:document.querySelector('#ygoNativeHistoryStatus').textContent})''')
                    check('An exported genuine default-seed history imports with ' + mode + ' seed after another visible seed',
                          before_default['seed'] == before_default['inputSeed'] == 'different-visible-seed-' + mode
                          and before_default['remaining'] is None
                          and restored_default['seed'] == '' and restored_default['input']['context']['seed'] is None
                          and restored_default['input']['openingIds'] == packet['initialScenario']['openingIds']
                          and restored_default['input']['remainingDeckIds'] == packet['initialScenario']['remainingDeckIds']
                          and restored_default['report']['selected'] is True
                          and restored_default['report']['snapshot']['turn']['number'] == 3
                          and restored_default['report']['descriptor']['transcriptSha256'] == used_state['descriptor']['transcriptSha256'],
                          {'before': before_default, 'seedAfter': restored_default['seed'],
                           'selected': restored_default['report']['selected'], 'status': restored_default['status'],
                           'descriptor': restored_default['report']['descriptor']})
                    default_seed_imports.append({'mode': mode, 'before': before_default,
                                                 'descriptor': restored_default['report']['descriptor']})
                resumed = page.evaluate('''async()=>{
                  const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:300,maxResponses:64,
                    maxMs:18000,maxQueue:2000,maxChoices:128,maxWork:10000,maxLines:5}});window.historyResumedResult=r;
                  return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope,stats:r.stats,
                    lines:r.lines?.map(line=>({first:line.firstOwnTurn,last:line.lastOwnTurnNumber,
                      history:line.historyResponseCount,lastTurn:line.snapshots.at(-1).turn.number,
                      fresh:line.replay?.pass===true&&line.replay?.status==='FRESH_NATIVE_REPLAY'}))};
                }''')
                check('A further native continuation starts on own turn four instead of resetting the duel',
                      resumed.get('pass') is True and 1 <= resumed.get('count', 0) <= 5
                      and all(line['first'] == line['last'] == 4 and line['lastTurn'] == 5
                              and line['history'] == used_state['descriptor']['responseCount'] and line['fresh']
                              for line in resumed['lines']), resumed)
                continued_proof = page.evaluate('''async()=>{
                  const line=historyResumedResult.lines[0],p=await YGOUniversalBackend.replay(line,
                    {deck:line.sourceSpec.deck,context:line.context});
                  return{pass:p.pass,status:p.status,lastTurn:p.snapshot?.turn?.number,
                    responseCount:p.transcript?.responses?.length};
                }''')
                check('The further continuation is replayed again from both original physical decks',
                      continued_proof.get('pass') is True and continued_proof.get('status') == 'FRESH_NATIVE_REPLAY'
                      and continued_proof['lastTurn'] == 5
                      and continued_proof['responseCount'] > used_state['descriptor']['responseCount'], continued_proof)
                tamper_results = []
                for name in ['snapshot-lp', 'recorded-move', 'different-binding']:
                    changed = copy.deepcopy(packet)
                    changed['history']['pass'] = True
                    if name == 'snapshot-lp':
                        changed['history']['transcript']['snapshots'][-1]['field']['players'][0]['lp'] += 100
                        expected = 'HISTORY_REPLAY_MISMATCH'
                    elif name == 'recorded-move':
                        move = next(row for row in changed['history']['transcript']['messages']
                                    if row['type'] == 50 and row.get('card') == 69140098)
                        move['card'] = 89631139
                        expected = 'HISTORY_REPLAY_MISMATCH'
                    else:
                        changed['history']['binding']['scriptsCommit'] = 'a' * 40
                        changed['history']['transcript']['binding']['scriptsCommit'] = 'a' * 40
                        expected = 'HISTORY_BINDING_MISMATCH'
                    before = state_identity(page)
                    rejected = page.evaluate('''async value=>{
                      try{const r=await YGOUniversalHistoryWorkbench.importHistory(value);return{rejected:r?.pass===false,result:r};}
                      catch(error){return{rejected:true,code:error.code||null,error:String(error.message||error)};}
                    }''', changed)
                    after = state_identity(page)
                    check('Importing ' + name + ' cannot replace the working history, deck, hand or format',
                          rejected.get('rejected') is True and expected in json.dumps(rejected) and after == before,
                          {'rejection': rejected, 'statePreserved': after == before})
                    tamper_results.append({'kind': name, 'result': rejected, 'statePreserved': after == before})
                too_long = copy.deepcopy(packet)
                too_long['initialScenario']['context']['seed'] = 'x' * 101
                before_long = state_identity(page)
                rejected_source = page.evaluate('''async value=>{
                  try{const r=await YGOComboWorkbench.loadNativeScenario(value);return{rejected:r?.pass===false,result:r};}
                  catch(error){return{rejected:true,code:error.code||null,error:String(error.message||error)};}
                }''', too_long['initialScenario'])
                after_long_source = state_identity(page)
                rejected_file = page.evaluate('''async value=>{
                  try{const r=await YGOUniversalHistoryWorkbench.importHistory(value);return{rejected:r?.pass===false,result:r};}
                  catch(error){return{rejected:true,code:error.code||null,error:String(error.message||error)};}
                }''', too_long)
                after_long_file = state_identity(page)
                check('An overlong seed is rejected before scenario replacement or a contradictory history import',
                      rejected_source.get('rejected') is True
                      and 'NATIVE_SEED_NOT_REPRESENTABLE' in rejected_source.get('error', '')
                      and rejected_file.get('rejected') is True
                      and any(code in json.dumps(rejected_file) for code in
                              ['NATIVE_SEED_NOT_REPRESENTABLE', 'HISTORY_INITIAL_SPEC_MISMATCH'])
                      and after_long_source == after_long_file == before_long,
                      {'source': rejected_source, 'file': rejected_file,
                       'scenarioPreserved': after_long_source == before_long,
                       'historyPreserved': after_long_file == before_long})
                page.wait_for_function('''()=>YGOUniversalWorkbench.lastSearch?.lines?.length>0&&
                  document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length===YGOUniversalWorkbench.lastSearch.lines.length''')
                check('Rejected histories leave the current fresh native videos usable',
                      page.locator('#comboVisualTop5 .ygo-reference-replay').count() == resumed['count'])
                page.locator('#ygoNativeHistoryClear').click()
                cleared = page.evaluate('''()=>({selected:YGOUniversalHistoryWorkbench.report().selected,
                  history:YGOUniversalHistoryWorkbench.currentHistory(),inputHistory:YGOUniversalWorkbench.input().nativeHistory??null,
                  result:YGOUniversalWorkbench.lastSearch,videos:document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length,
                  current:document.querySelector('#ygoNativeHistoryCurrent').textContent})''')
                check('The real clear button removes prior history and invalidates every dependent video',
                      cleared['selected'] is False and cleared['history'] is None and cleared['inputHistory'] is None
                      and cleared['result'] is None and cleared['videos'] == 0 and 'Sin historia previa' in cleared['current'], cleared)
                check('No uncaught browser errors occurred', not errors, errors)
                observations = {'preparedDescriptor': prepared['descriptor'], 'first': first,
                                'initialVideo': initial_render, 'previousVideo': previous_render,
                                'originVideo': origin_render, 'restoredVideo': restored_render,
                                'exportedHistory': {'bytes': len(packet_bytes), 'sha256': hashlib.sha256(packet_bytes).hexdigest()},
                                'usedDescriptor': used_state['descriptor'], 'defaultSeedImports': default_seed_imports,
                                'resumed': resumed,
                                'continuedReplay': continued_proof, 'tamperResults': tamper_results, 'clear': cleared}
                context.close()
                completed = True
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        report = {'schema': 'ygo-native-history-browser/v1', 'pass': completed and all(row['pass'] for row in checks),
                  'checks': checks, 'pageErrors': errors, 'html': str(html), 'htmlSha256': html_sha256,
                  'observations': observations, 'nativeEngineMocked': False, 'historyWorkbenchMocked': False,
                  'externalNetworkAllowed': False, 'fileModeVerified': False, 'deliveryMode': 'LOCALHOST_HTTP',
                  'officialLegalityCertified': False, 'universalCertified': False,
                  'adversarialRobustnessProven': False, 'physicalDeviceTest': False, 'screenReaderTest': False}
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(report_path)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html', type=Path, default=ROOT / 'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/history-browser-report.json')
    args = parser.parse_args()
    main(args.html, args.report)

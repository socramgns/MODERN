#!/usr/bin/env python3
"""Real browser rules updates with explicitly local publisher fixtures.

The application's store, transport, worker, validator and WASM execute unchanged.
Only fixed GitHub HTTP responses are supplied from local fixture bytes. These
tests do not prove that a rules feed is published or that file:// is permitted.
"""
import argparse
import base64
import copy
import gzip
import hashlib
import json
from pathlib import Path
import re
import shutil
import sqlite3
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
LEGACY_BRANCH = 'actualizaciones/analizador-yugioh'
CURRENT_BRANCH = 'actualizaciones/analizador-yugioh-core-87abe734-0d0851137cf2'
FEED_BRANCHES = (LEGACY_BRANCH, CURRENT_BRANCH)
API_PREFIX = 'https://api.github.com/repos/socramgns/MODERN/git/ref/heads/'
COMMIT = 'd' * 40  # Synthetic transport ref, never an upstream claim.
RAW = 'https://raw.githubusercontent.com/socramgns/MODERN/' + COMMIT + '/native-rules/'
RESOURCE_NAMES = ['card-data.json.gz', 'scripts.json.gz', 'script-sources.json.gz']
PROBE_CHECKS = ['DRAW_AND_RECOVERY', 'EMPTY_DECK_RESTRICTION', 'XYZ_MATERIALS']


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encode_json(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True,
                       separators=(',', ':'), allow_nan=False) + '\n').encode()


def fixture_database_receipts(pack, commit):
    """Describe actual synthetic SQLite bytes, never an upstream source claim.

    The local packet changes card data, so its source metadata must describe
    the same changed snapshot instead of retaining unrelated source receipts.
    These bytes are generated locally and are not served as upstream files.
    """
    def signed_word(value):
        number = int(value)
        return number - (1 << 64) if number >= (1 << 63) else number
    receipts = []
    for filename, records in pack['recordsBySource'].items():
        database = sqlite3.connect(':memory:')
        try:
            database.execute('CREATE TABLE datas (id INTEGER PRIMARY KEY, ot INTEGER, alias INTEGER, setcode INTEGER, type INTEGER, atk INTEGER, def INTEGER, level INTEGER, race INTEGER, attribute INTEGER, category INTEGER)')
            database.execute('CREATE TABLE texts (id INTEGER PRIMARY KEY, name TEXT, desc TEXT' + ''.join(', str' + str(i) + ' TEXT' for i in range(1, 17)) + ')')
            rows = []
            texts = []
            for code in sorted(records, key=int):
                record = records[code]
                data, raw, tags = record['data'], record['raw'], record['sourceTags']
                rows.append((int(code), tags['ot'], data['alias'], signed_word(raw['setcode']), data['type'], data['attack'], raw['defense'], raw['level'], signed_word(raw['race']), data['attribute'], signed_word(tags['category'])))
                texts.append((int(code), record['name'], record['description'], *([''] * 16)))
            database.executemany('INSERT INTO datas VALUES (?,?,?,?,?,?,?,?,?,?,?)', rows)
            database.executemany('INSERT INTO texts VALUES (' + ','.join(['?'] * 19) + ')', texts)
            database.commit()
            body = database.serialize()
            receipts.append({'file': filename, 'records': len(records), 'bytes': len(body),
                             'sha256': sha(body), 'commit': commit,
                             'url': 'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/' + commit + '/' + filename,
                             'localTestFixture': True, 'upstreamAuthenticityClaimed': False})
        finally:
            database.close()
    return receipts


def changed_fixture(original, sequence, recovery=1000, broken_ocg_trigger=False):
    """Make coherent local byte changes in BOTH data and Lua, not a live release."""
    packet = copy.deepcopy(original)
    release = packet['release']
    assets = release['assets']
    data = json.loads(gzip.decompress(base64.b64decode(packet['files']['card-data.json.gz'])))
    scripts = json.loads(gzip.decompress(base64.b64decode(packet['files']['scripts.json.gz'])))
    index = json.loads(gzip.decompress(base64.b64decode(packet['files']['script-sources.json.gz'])))
    data_commit = hashlib.sha1(('local card fixture ' + str(sequence)).encode()).hexdigest()
    scripts_commit = hashlib.sha1(('local script fixture ' + str(sequence)).encode()).hexdigest()
    data['sourceCommit'] = data_commit
    source = data['selectedSource']['89631139']
    data['cardDataMap']['89631139']['attack'] = 3001
    data['recordsBySource'][source]['89631139']['data']['attack'] = 3001
    assets['sources']['databases'] = fixture_database_receipts(data, data_commit)
    scripts['sourceCommit'] = scripts_commit
    index['commit'] = scripts_commit
    effect_path = scripts['aliases']['c70368879.lua']
    before = scripts['scriptsMap'][effect_path]
    effect, changed = re.subn(r'Duel\.Recover\(1-tp,1000,REASON_EFFECT\)',
                             'Duel.Recover(1-tp,' + str(recovery) + ',REASON_EFFECT)', before)
    assert changed == 1, 'The fixed native fixture must reach the intended real effect'
    effect += '\n-- Explicit local browser rules-update fixture; not an upstream release.\n'
    scripts['scriptsMap'][effect_path] = effect
    effect_bytes = effect.encode()
    delta = len(effect_bytes) - len(before.encode())
    row = next(row for row in index['files'] if row['path'] == effect_path)
    row.update(bytes=len(effect_bytes), sha256=sha(effect_bytes),
               gitBlob=hashlib.sha1(b'blob ' + str(len(effect_bytes)).encode() + b'\0' + effect_bytes).hexdigest())
    index['luaBytes'] += delta
    assets['counts']['luaBytes'] += delta
    if broken_ocg_trigger:
        tin_path = scripts['aliases']['c18063928.lua']
        tin_before = scripts['scriptsMap'][tin_path]
        tin_after, changed = re.subn(r'SetCode\(EVENT_SUMMON_SUCCESS\)',
                                    'SetCode(EVENT_SPSUMMON_SUCCESS)', tin_before)
        assert changed == 1, 'The fixed OCG fixture must alter the real Tin Goldfish trigger'
        scripts['scriptsMap'][tin_path] = tin_after
        tin_bytes = tin_after.encode()
        delta = len(tin_bytes) - len(tin_before.encode())
        row = next(row for row in index['files'] if row['path'] == tin_path)
        row.update(bytes=len(tin_bytes), sha256=sha(tin_bytes),
                   gitBlob=hashlib.sha1(b'blob ' + str(len(tin_bytes)).encode() + b'\0' + tin_bytes).hexdigest())
        index['luaBytes'] += delta
        assets['counts']['luaBytes'] += delta
    bodies = {'card-data.json': encode_json(data), 'scripts.json': encode_json(scripts),
              'script-sources.json': encode_json(index)}
    for name, raw in bodies.items():
        compressed = gzip.compress(raw, compresslevel=9, mtime=0)
        packet['files'][name + '.gz'] = base64.b64encode(compressed).decode()
        release['files'][name + '.gz'] = {'bytes': len(compressed), 'sha256': sha(compressed),
                                        'rawBytes': len(raw), 'rawSha256': sha(raw)}
        assets['files'][name] = {'file': name, 'bytes': len(raw), 'sha256': sha(raw)}
        if name != 'script-sources.json':
            assets['files'][name + '.gz'] = {'file': name + '.gz', 'bytes': len(compressed),
                                           'sha256': sha(compressed)}
    release['sequence'] = sequence
    release['cardDataCommit'] = assets['cardDataCommit'] = data_commit
    release['binding']['scriptsCommit'] = assets['scriptsCommit'] = scripts_commit
    release['binding']['cardDataHash'] = assets['cardDataHash'] = sha(bodies['card-data.json'])
    release['binding']['scriptsManifestHash'] = assets['scriptsManifestHash'] = sha(bodies['script-sources.json'])
    if 'scripts' in assets.get('sources', {}):
        assets['sources']['scripts']['commit'] = scripts_commit
        assets['sources']['scripts']['manifest'] = copy.deepcopy(assets['files']['script-sources.json'])
    release['scope']['localTestFixture'] = True
    packet['source'] = {'kind': 'EXPLICIT_LOCAL_BROWSER_TEST_FIXTURE',
                        'published': False, 'upstreamAuthenticityClaimed': False}
    return packet


def snapshot(page):
    return page.evaluate('''async()=>{
      const r=await YGOUpdateStore.load('native-rules');
      return {active:YGOUniversalBackend.activeRules(),binding:YGOUniversalBackend.binding(),
        status:YGOUniversalRulesUpdater.status(),store:{revision:r.revision,
          currentSequence:r.current?.release?.sequence||0,currentSchema:r.current?.schema||null,
          previousSequence:r.previous?.release?.sequence||0,previousSchema:r.previous?.schema||null,
          currentBinding:r.current?.release?.binding||null,resources:Object.keys(r.current?.files||{}).sort(),
          metadata:r.meta,issues:r.issues}};
    }''')


def ready(page):
    page.wait_for_function('window.YGOUniversalRulesUpdater && window.YGOUniversalWorkbench', timeout=90000)
    return page.evaluate('''async()=>{
      await YGOUniversalWorkbench.ready;await YGOUniversalRulesUpdater.ready;await YGOUpdates.ready;
      await YGOUpdates.configure({automatic:false});
      return YGOUniversalRulesUpdater.status();
    }''')


def opening_fixture():
    cards = json.loads((ROOT / '.cache/universal/card-data.json').read_text())
    known = {row[0] for row in json.loads((ROOT / 'src/data/cards.json').read_text())}
    primary = cards['recordsBySource']['cards.cdb']
    normals = [89631139] + [int(code) for code, row in primary.items()
                            if int(code) != 89631139 and row['data']['type'] == 17
                            and row['data']['level'] >= 7 and row['sourceTags']['ot'] & 2
                            and row['data']['alias'] == 0 and int(code) in known][:12]
    assert len(normals) == 13
    ids = [70368879] + [code for code in normals for _ in range(3)]
    opening = [70368879, normals[0], normals[1], normals[2], normals[3]]
    remaining = ids.copy()
    for code in opening:
        remaining.remove(code)
    return {'ydk': '#main\n' + '\n'.join(map(str, ids)) + '\n#extra\n!side\n',
            'opening': opening, 'remaining': remaining}


def native_line(page, inputs):
    return page.evaluate('''async args=>{
      const imported=await YGOApp.ydk.importText(args.ydk,'Rules update native fixture');
      if(imported.error||imported.cancelled)throw Error(imported.error||'Import cancelled');
      YGOUIState.sync();const spec=YGOComboWorkbench.input();
      await YGOComboWorkbench.loadScenario({deck:spec.deck,openingIds:args.opening,
        remainingDeckIds:args.remaining,context:{format:'tcg',opponentPolicy:'PASS'}});
      const result=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:140,maxResponses:20,
        maxMs:8000,maxQueue:512,maxChoices:128,maxWork:10000,maxLines:1}});
      if(!result.pass||!result.lines.length)throw Error(result.status);
      window.rulesCachedLine=structuredClone(result.lines[0]);
      const first=result.lines[0].transcript.snapshots[0];
      const blue=first.zones.find(z=>z.controller===0&&z.location===2).cards.find(c=>c.code===89631139);
      return {pass:true,cardBaseAttack:blue?.baseAttack,lineBinding:result.lines[0].binding,
        engineBinding:result.lines[0].engineBinding,stats:result.stats};
    }''', inputs)


def main(html, packet_file, report_path, feed_branch=LEGACY_BRANCH):
    if feed_branch not in FEED_BRANCHES:
        raise ValueError('Unsupported native feed branch fixture')
    api = API_PREFIX + feed_branch
    checks, errors, completed = [], [], False
    requests = []
    current_fixture = {'packet': None, 'corrupt': None, 'missing': False}
    baseline = json.loads(packet_file.read_bytes())
    assert baseline['release']['sequence'] == 2
    fixture3 = changed_fixture(baseline, 3)
    fixture4_bad_effect = changed_fixture(baseline, 4, recovery=999)
    fixture4_bad_ocg = changed_fixture(baseline, 4, broken_ocg_trigger=True)
    inputs = opening_fixture()
    report_details = {}
    work = ROOT / '.cache/universal/rules-browser-fixtures'
    work.mkdir(parents=True, exist_ok=True)
    for filename, value in [('fixture3.json', fixture3), ('bad-effect4.json', fixture4_bad_effect), ('bad-ocg4.json', fixture4_bad_ocg)]:
        (work / filename).write_bytes(encode_json(value))
    corrupted = copy.deepcopy(fixture3)
    corrupted['release']['sequence'] = 4
    raw = bytearray(base64.b64decode(corrupted['files']['scripts.json.gz']))
    raw[0] ^= 1
    corrupted['files']['scripts.json.gz'] = base64.b64encode(raw).decode()
    (work / 'corrupt4.json').write_bytes(encode_json(corrupted))
    incompatible = copy.deepcopy(fixture3)
    incompatible['release']['sequence'] = 4
    incompatible['release']['binding']['sdkHash'] = '0' * 64
    (work / 'new-sdk4.json').write_bytes(encode_json(incompatible))

    def check(name, condition, detail=None):
        entry = {'name': name, 'pass': bool(condition)}
        if detail is not None:
            entry['detail'] = detail
        checks.append(entry)
        print(('PASS ' if condition else 'FAIL ') + name, flush=True)
        if not condition:
            raise AssertionError(name + ': ' + str(detail))

    served = {'/development.html': html, '/packet.json': packet_file,
              '/fixture3.json': work / 'fixture3.json', '/bad-effect4.json': work / 'bad-effect4.json',
              '/corrupt4.json': work / 'corrupt4.json', '/new-sdk4.json': work / 'new-sdk4.json',
              '/bad-ocg4.json': work / 'bad-ocg4.json'}
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            path = served.get(self.path)
            if path is None:
                self.send_error(404);return
            data = path.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8' if self.path.endswith('.html') else 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers();self.wfile.write(data)
        def log_message(self, *_args):
            pass
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    origin = 'http://127.0.0.1:' + str(server.server_port)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def route_request(route):
        address = route.request.url
        if address.startswith(origin + '/'):
            route.continue_();return
        if address != api and not address.startswith(RAW):
            route.abort();return
        requests.append(address)
        headers = {'access-control-allow-origin': '*', 'content-type': 'application/json'}
        if current_fixture['missing'] or current_fixture['packet'] is None:
            route.fulfill(status=404, body=b'{}', headers=headers);return
        packet = current_fixture['packet']
        if address == api:
            body = encode_json({'object': {'sha': COMMIT, 'type': 'commit'}})
        else:
            name = address[len(RAW):]
            assert name in ['manifest.json'] + RESOURCE_NAMES, 'Unexpected fixed-provider path: ' + address
            body = encode_json(packet['release']) if name == 'manifest.json' else base64.b64decode(packet['files'][name])
            if current_fixture['corrupt'] == name:
                body = bytes([body[0] ^ 1]) + body[1:]
            if name.endswith('.gz'):
                headers['content-type'] = 'application/gzip'
        route.fulfill(status=200, body=body, headers=headers)

    try:
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(executable_path=shutil.which('chromium'), headless=True, args=['--no-sandbox'])
            try:
                context = browser.new_context(viewport={'width':1366,'height':900})
                context.route('**/*', route_request)
                page = context.new_page()
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(origin + '/development.html', wait_until='load', timeout=90000)
                status = ready(page)
                check('Fresh HTML starts with embedded rules and a closed update panel', status['sequence'] == 0 and page.locator('#ygoNativeRulesUpdates').count() == 1 and not page.locator('#ygoNativeRulesUpdates').evaluate('(e)=>e.closest("#ygoToolsPanel").open'))
                page.evaluate('()=>YGOUniversalRulesUpdater.configure({automatic:false})')
                before = snapshot(page)
                probe = page.evaluate('''async()=>{const packet=await(await fetch('/packet.json')).json();
                  const candidate=await YGOUniversalBackend.prepareRules(packet);const proof=candidate.probe;
                  YGOUniversalBackend.discardRules(candidate);return proof;}''')
                report_details['candidateProbe'] = probe
                check('Independent candidate passes three real native regressions and fresh replays', probe.get('pass') is True and probe.get('checks') == PROBE_CHECKS and probe.get('freshReplays') == 3, probe)
                ocg = probe.get('additionalFormats', {}).get('ocg', {})
                check('Candidate also passes actual OCG draw and public/private trigger replays', ocg.get('pass') is True and ocg.get('checks') == ['OCG_DRAW_AND_RECOVERY', 'OCG_PUBLIC_TRIGGER_BEFORE_PRIVATE_HAND_TRIGGER'] and ocg.get('freshReplays') == 2 and probe.get('totalFreshReplays') == 5, ocg)
                after_prepare = snapshot(page)
                check('Preparation leaves active rules and durable history unchanged', before['active'] == after_prepare['active'] and before['binding'] == after_prepare['binding'] and before['store'] == after_prepare['store'])
                old_line = native_line(page, inputs)
                check('Initial native query uses the embedded card data', old_line['cardBaseAttack'] == 3000, old_line)
                stale = context.new_page();stale.on('pageerror',lambda error:errors.append(str(error)))
                stale.goto(origin + '/development.html',wait_until='load',timeout=90000);ready(stale)
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                page.locator('#ygoNativeRulesUpdates > summary').click()
                page.locator('#ygoNativeRulesImport').set_input_files(str(packet_file))
                page.wait_for_function('YGOUniversalRulesUpdater.status().status==="RULES_INSTALLED"&&!YGOUniversalRulesUpdater.isBusy',timeout=90000)
                installed = snapshot(page)
                check('UI import atomically stores and activates one complete packet', installed['active']['sequence'] == 2 and installed['store']['currentSequence'] == 2 and installed['active']['binding'] == baseline['release']['binding'] == installed['store']['currentBinding'] and installed['store']['resources'] == sorted(RESOURCE_NAMES) and installed['store']['previousSchema'] == 'ygo-native-rules-embedded/v1', installed)
                invalid = page.evaluate('()=>YGOUniversalBackend.replay(rulesCachedLine,{deck:rulesCachedLine.sourceSpec.deck,context:rulesCachedLine.context})')
                check('Pre-update cached lines are rejected after activation', invalid.get('pass') is False and invalid.get('status') == 'ENGINE_LINE_BINDING_MISMATCH', invalid.get('status'))
                check('Activation invalidates native workbench results', page.evaluate('()=>YGOUniversalWorkbench.lastSearch===null'))
                stale_result = stale.evaluate('''async()=>YGOUniversalRulesUpdater.apply({packet:await(await fetch('/fixture3.json')).json()})''')
                check('A stale tab cannot overwrite another tab’s active packet', stale_result.get('status') == 'RULES_STORAGE_STALE_CONTEXT' and snapshot(stale)['active']['sequence'] == 0 and snapshot(page)['store'] == installed['store'], stale_result)
                stale.close()
                count = len(requests)
                page.reload(wait_until='load',timeout=90000);restored_status=ready(page)
                restored = snapshot(page)
                check('Reload revalidates and restores the durable packet without provider access', restored_status['status'] == 'RULES_RESTORED' and restored['active']['sequence'] == 2 and restored['active']['binding'] == baseline['release']['binding'] and len(requests) == count and restored_status['automatic'] is False, restored_status)
                rolled = page.evaluate('()=>YGOUniversalRulesUpdater.rollback()')
                state = snapshot(page)
                check('Rollback restores embedded rules and retains the anti-downgrade floor', rolled.get('pass') is True and state['active']['sequence'] == 0 and state['status']['highWaterSequence'] == 2 and state['store']['previousSequence'] == 2, rolled)
                reused = page.evaluate('''async()=>YGOUniversalRulesUpdater.apply({packet:await(await fetch('/packet.json')).json()})''')
                check('A rolled-back sequence cannot be silently installed again', reused.get('status') == 'RULES_SEQUENCE_DOWNGRADE_OR_REUSE' and snapshot(page)['active']['sequence'] == 0, reused)
                current_fixture['packet'] = fixture3
                auto = page.evaluate('()=>YGOUniversalRulesUpdater.check({install:true})')
                auto_state = snapshot(page)
                report_details['fixedProviderInstall'] = auto
                check('Fixed-provider check downloads, probes and installs a changed data/Lua pair', auto.get('pass') is True and auto.get('durable') is True and auto.get('probe',{}).get('checks') == PROBE_CHECKS and auto_state['active']['sequence'] == 3 and auto_state['active']['binding'] == fixture3['release']['binding'] == auto_state['store']['currentBinding'], auto)
                check('The new pair differs from both embedded card data and embedded Lua sources', auto_state['active']['binding']['cardDataHash'] != baseline['release']['binding']['cardDataHash'] and auto_state['active']['binding']['scriptsManifestHash'] != baseline['release']['binding']['scriptsManifestHash'])
                changed_line = native_line(page, inputs)
                check('A fresh real native query observes the updated card statistics', changed_line['cardBaseAttack'] == 3001 and changed_line['lineBinding'] == fixture3['release']['binding'], changed_line)
                stable = snapshot(page)
                for endpoint, expected, label in [('/corrupt4.json','RULES_COMPRESSED_HASH','Corrupt compressed data'),('/new-sdk4.json','RULES_NEW_HTML_REQUIRED','Incompatible executable SDK'),('/bad-effect4.json','RULES_NATIVE_PROBE_FAILED','Coherent bytes with a changed effect'),('/bad-ocg4.json','RULES_NATIVE_PROBE_FAILED','Coherent bytes with an incorrect OCG public trigger')]:
                    result = page.evaluate('''async endpoint=>YGOUniversalRulesUpdater.apply({packet:await(await fetch(endpoint)).json()})''',endpoint)
                    after = snapshot(page)
                    check(label + ' preserves the working pair and exact durable history', result.get('pass') is False and result.get('status') == expected and after['active'] == stable['active'] and after['binding'] == stable['binding'] and after['store'] == stable['store'], result)
                initialized = page.evaluate('()=>YGOUniversalBackend.initialize()')
                check('The preserved active worker remains usable after rejected candidates', initialized.get('cardCount') == 24563)
                current_fixture['missing'] = True
                no_feed = page.evaluate('()=>YGOUniversalRulesUpdater.check()')
                check('An unpublished fixed feed is reported without installing or deleting rules', no_feed.get('pass') is True and no_feed.get('status') == 'RULES_FEED_NOT_PUBLISHED' and no_feed.get('available') is False and snapshot(page)['store'] == stable['store'], no_feed)
                check('No unhandled page exceptions occurred', not errors, errors)
                context.close();completed=True
            finally:
                browser.close()
    finally:
        server.shutdown();server.server_close()
        report={'schema':'ygo-native-rules-browser/v1','pass':completed and all(item['pass'] for item in checks),
                'html':str(html),'htmlSha256':sha(html.read_bytes()),'checks':checks,'pageErrors':errors,
                'fixedProviderRequests':requests,'feedBranch':feed_branch,'providerApi':api,
                'providerFixture':True,'nativeEngineMocked':False,
                'upstreamFeedPublicationVerified':False,'modifiedFixtureSourcesAreUpstreamClaims':False,
                'deliveryMode':'LOCALHOST_HTTP_WITH_EXTERNAL_REQUESTS_BLOCKED_EXCEPT_INTERCEPTED_FIXED_PROVIDER',
                'fileModeVerified':False,'physicalDeviceTest':False,'screenReaderTest':False,'evidence':report_details}
        report_path.parent.mkdir(parents=True,exist_ok=True)
        report_path.write_bytes(encode_json(report))
    print(json.dumps({'pass':report['pass'],'checks':len(checks),'report':str(report_path)}),flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html',type=Path,default=ROOT/'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--packet',type=Path,default=ROOT/'.cache/universal/feed/native-rules/paquete-reglas.json')
    parser.add_argument('--feed-branch',choices=FEED_BRANCHES,default=LEGACY_BRANCH)
    parser.add_argument('--report',type=Path,default=ROOT/'.cache/universal/rules-browser-report.json')
    args=parser.parse_args();main(args.html,args.packet,args.report,args.feed_branch)

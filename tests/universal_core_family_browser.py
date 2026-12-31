#!/usr/bin/env python3
"""Two real HTML/core families sharing one origin and IndexedDB.

Both feed installations use the unchanged HTTPS provider transport. The only
local HTTP responses serve the two exact HTML files. Cross-family rejection
uses the other family's genuinely installed durable payload, without changing
its core, SDK, data, scripts, sequence, or source headers.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
LEGACY_CORE = 'bb866e4a06c5607f0bb297df66c1500783e0e1469e8834d97f58e7a2505eda6c'
CURRENT_CORE = '87abe7340065425a394dbc0c9548a7b1fd6ecec1c1d9cc3824620ed84d64333a'
LEGACY_BRANCH = 'actualizaciones/analizador-yugioh'
CURRENT_BRANCH = 'actualizaciones/analizador-yugioh-core-87abe734-0d0851137cf2'
API_PREFIX = 'https://api.github.com/repos/socramgns/MODERN/git/ref/heads/'
RAW_PREFIX = 'https://raw.githubusercontent.com/socramgns/MODERN/'
RESOURCE_NAMES = ['manifest.json', 'card-data.json.gz', 'scripts.json.gz', 'script-sources.json.gz']
ANCHORS = ['.header', '#name', '.formats', '#date', '#arch', '.main-calc-pad button.calc']

BOOT_JS = '''async disableGeneral=>{
  await YGODataCatalog.ready;await YGOUIState.ready;await YGOFormats.ready;
  await YGOUpdates.ready;await YGOComboWorkbench.ready;await YGOUniversalWorkbench.ready;
  await YGOUniversalRulesUpdater.ready;
  if(disableGeneral)await YGOUpdates.configure({automatic:false});
  const settings=await YGOUpdateStore.load('settings');
  return{store:YGOUpdateStore.status(),updater:YGOUniversalRulesUpdater.status(),
    active:YGOUniversalBackend.activeRules(),nativeBinding:YGOUniversalBackend.nativeBinding(),
    catalogueBinding:YGODataCatalog.runtimeNativeBinding(),
    generalAutomatic:YGOUpdates.status().automatic,settingsAutomatic:settings.current?.automatic,
    branch:YGOUniversalRulesTransport.branch,api:YGOUniversalRulesTransport.api,
    family:YGO_BUILD_MANIFEST.nativeCompatibilityFamily??null,
    manifestBranch:YGO_BUILD_MANIFEST.nativeRulesUpdateBranch??null,
    toolsClosed:!document.getElementById('ygoToolsPanel').open};
}'''

PHYSICAL_RECORDS_JS = '''async()=>{
  const records=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('YGO_RUNTIME_UPDATES_V1');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{const db=request.result;
      if(!db.objectStoreNames.contains('channels')){db.close();reject(Error('MISSING_UPDATE_CHANNELS'));return;}
      const tx=db.transaction('channels','readonly'),read=tx.objectStore('channels').getAll();let rows;
      read.onsuccess=()=>{rows=read.result;};read.onerror=()=>reject(read.error);
      tx.oncomplete=()=>{db.close();resolve(rows);};tx.onerror=()=>{db.close();reject(tx.error);};
    };
  });
  const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(stable(x)))),n=>n.toString(16).padStart(2,'0')).join('');
  const result={};
  for(const record of records){const payload=record.current?.payload;
    result[record.channel]={revision:record.revision,recordSha256:await digest(record),
      currentEnvelopeSha256:record.current?.sha256??null,previousEnvelopeSha256:record.previous?.sha256??null,
      meta:record.meta??{},schema:payload?.schema??null,sequence:payload?.release?.sequence??null,
      binding:payload?.release?.binding??payload?.nativeRulesBinding??null,
      sourceCommit:payload?.source?.commit??payload?.sourceCommit??null};
  }
  return result;
}'''

STATE_JS = '''async()=>{
  const [native,catalogue,settings]=await Promise.all([
    YGOUpdateStore.load('native-rules'),YGOUpdateStore.load('catalogue'),YGOUpdateStore.load('settings')]);
  return{updater:YGOUniversalRulesUpdater.status(),active:YGOUniversalBackend.activeRules(),
    nativeBinding:YGOUniversalBackend.nativeBinding(),catalogueBinding:YGODataCatalog.runtimeNativeBinding(),
    native:{revision:native.revision,meta:native.meta,issues:native.issues,
      sequence:native.current?.release?.sequence,binding:native.current?.release?.binding,
      source:native.current?.source},
    catalogue:{revision:catalogue.revision,meta:catalogue.meta,issues:catalogue.issues,
      binding:catalogue.current?.nativeRulesBinding??null,rowCount:catalogue.current?.rows?.length??null},
    settingsAutomatic:settings.current?.automatic,generalAutomatic:YGOUpdates.status().automatic};
}'''

CAPTURE_UI_JS = '''selectors=>{
  window.familyOriginalNodes=selectors.map(s=>document.querySelector(s));
  window.familyOriginalInput=JSON.stringify(YGOComboWorkbench.nativeInput());
  return{headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value])),
    deck:JSON.stringify(deckState),input:familyOriginalInput,
    geometry:Object.fromEntries(selectors.map(s=>{const r=document.querySelector(s).getBoundingClientRect();
      return[s,{x:r.x,y:r.y+scrollY,w:r.width,h:r.height}];}))};
}'''

PRESERVED_UI_JS = '''selectors=>({
  sameNodes:selectors.every((s,i)=>document.querySelector(s)===familyOriginalNodes[i]),
  sameInput:JSON.stringify(YGOComboWorkbench.nativeInput())===familyOriginalInput,
  headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id).value])),
  deck:JSON.stringify(deckState),toolsClosed:!document.getElementById('ygoToolsPanel').open,
  geometry:Object.fromEntries(selectors.map(s=>{const r=document.querySelector(s).getBoundingClientRect();
    return[s,{x:r.x,y:r.y+scrollY,w:r.width,h:r.height}];}))
})'''


def sha(data):
    return hashlib.sha256(data).hexdigest()


def manifest(body):
    match = re.search(r'window\.YGO_BUILD_MANIFEST=(.*?);\nwindow\.YGO_CATALOG_MANIFEST=', body.decode())
    assert match, 'Missing build manifest'
    return json.loads(match.group(1))


def physical_scenario():
    pack = json.loads((ROOT / '.cache/universal/card-data.json').read_bytes())
    known = {row[0] for row in json.loads((ROOT / 'src/data/cards.json').read_bytes())}
    normals = [int(code) for code, row in pack['recordsBySource']['cards.cdb'].items()
               if row['data']['type'] == 17 and row['data']['level'] >= 7
               and row['data']['alias'] == 0 and row['sourceTags']['ot'] & 2 and int(code) in known][:12]
    assert len(normals) == 12
    deck = {'main': [{'id': 70368879, 'qty': 1}, {'id': 69140098, 'qty': 3}]
                    + [{'id': code, 'qty': 3} for code in normals], 'extra': [], 'side': []}
    opening = [70368879] + normals[:4]
    remaining = [row['id'] for row in deck['main'] for _ in range(row['qty'])]
    for code in opening:
        remaining.remove(code)
    remaining.remove(69140098)
    remaining.insert(0, 69140098)
    return {'deck': deck, 'openingIds': opening, 'remainingDeckIds': remaining,
            'opponentDeck': json.loads(json.dumps(deck)),
            'opponentOpeningIds': list(opening), 'opponentRemainingDeckIds': list(remaining),
            'context': {'format': 'tcg', 'seed': 'same-origin-core-families-379',
                        'nativeOpponentPolicy': 'pass-optional'}}


def main(args):
    test_hash = sha(Path(__file__).read_bytes())
    legacy_body = args.legacy_html.read_bytes()
    current_body = args.current_html.read_bytes()
    assert sha(legacy_body) == args.legacy_sha256
    assert sha(current_body) == args.current_sha256
    for commit in [args.legacy_commit, args.current_commit]:
        assert re.fullmatch('[a-f0-9]{40}', commit), 'Expected immutable commit required'
    assert 0 < args.current_sequence < args.legacy_sequence
    legacy_manifest, current_manifest = manifest(legacy_body), manifest(current_body)
    assert legacy_manifest.get('nativeCompatibilityFamily') is None
    family = current_manifest['nativeCompatibilityFamily']
    assert re.fullmatch('[a-f0-9]{64}', family)
    if args.expected_family:
        assert family == args.expected_family
    assert args.new_feed_branch == CURRENT_BRANCH
    assert current_manifest['nativeRulesUpdateBranch'] == args.new_feed_branch
    material_bytes = args.material_fixture.read_bytes()
    material_fixture = json.loads(material_bytes)
    assert material_fixture['pass'] is True and material_fixture['nativeEngineMocked'] is False
    material_cases = material_fixture['browserFixtures']
    material_binding = material_cases['materialsBeforeDetach']['binding']
    assert material_cases['materialsAfterDetach']['binding'] == material_binding
    snapshots = args.report.parent / 'fixtures'
    snapshots.mkdir(parents=True, exist_ok=True)
    material_snapshot = snapshots / ('core-family-materials-' + sha(material_bytes) + '.json')
    if material_snapshot.exists():
        assert material_snapshot.read_bytes() == material_bytes
    else:
        material_snapshot.write_bytes(material_bytes)
    checks, errors, requests, observations = [], [], [], {}
    network = {'enabled': True, 'phase': 'startup'}
    done = False

    def check(name, passed, detail=None):
        row = {'name': name, 'pass': bool(passed)}
        if detail is not None:
            row['detail'] = detail
        checks.append(row)
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)
        assert passed, (name, detail)

    bodies = {'/legacy.html': legacy_body, '/current.html': current_body}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = bodies.get(self.path)
            if body is None:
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
    expected = {
        'legacy': {'commit': args.legacy_commit, 'sequence': args.legacy_sequence,
                   'branch': LEGACY_BRANCH, 'coreHash': LEGACY_CORE, 'route': '/legacy.html'},
        'current': {'commit': args.current_commit, 'sequence': args.current_sequence,
                    'branch': args.new_feed_branch, 'coreHash': CURRENT_CORE, 'route': '/current.html'},
    }
    allowed = {API_PREFIX + item['branch'] for item in expected.values()}
    allowed.update(RAW_PREFIX + item['commit'] + '/native-rules/' + name
                   for item in expected.values() for name in RESOURCE_NAMES)

    def route_request(route):
        address = route.request.url
        if address.startswith(origin + '/'):
            route.continue_()
        elif network['enabled'] and address in allowed:
            requests.append({'url': address, 'phase': network['phase']})
            route.continue_()
        else:
            route.abort()

    proxy_value = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy') or os.environ.get('HTTP_PROXY')
    proxy = None
    if proxy_value:
        parsed = urlsplit(proxy_value)
        proxy = {'server': parsed.scheme + '://' + parsed.hostname
                 + (':' + str(parsed.port) if parsed.port else ''), 'bypass': '127.0.0.1,localhost'}
        if parsed.username:
            proxy['username'] = unquote(parsed.username)
        if parsed.password:
            proxy['password'] = unquote(parsed.password)

    try:
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(executable_path=shutil.which('chromium'), headless=True,
                                             args=['--no-sandbox'], **({'proxy': proxy} if proxy else {}))
            try:
                context = browser.new_context(viewport={'width': 1366, 'height': 900}, ignore_https_errors=False)
                context.route('**/*', route_request)
                pages, ui, installed, packets = {}, {}, {}, {}
                scenario = physical_scenario()

                def boot(page, label, disable_general=False):
                    page.goto(origin + expected[label]['route'], wait_until='load')
                    page.wait_for_function('window.YGOUniversalBackend && window.YGOUniversalRulesUpdater')
                    return page.evaluate(BOOT_JS, disable_general)

                def preserve(page, label):
                    after = page.evaluate(PRESERVED_UI_JS, ANCHORS)
                    initial = ui[label]
                    deltas = {s: {key: round(after['geometry'][s][key] - initial['geometry'][s][key], 3)
                                  for key in ['x', 'y', 'w', 'h']} for s in ANCHORS}
                    check(label + ': installation and rejection preserve physical cards, headers and original geometry',
                          after['sameNodes'] and after['sameInput'] and after['toolsClosed']
                          and after['deck'] == initial['deck'] and after['headers'] == initial['headers']
                          and all(abs(value) <= 1 for row in deltas.values() for value in row.values()), deltas)

                def installed_state(page, label):
                    state = page.evaluate(STATE_JS)
                    item = expected[label]
                    check(label + ': active rules, durable packet and runtime catalogue share their actual binding',
                          state['active']['sequence'] == state['native']['sequence'] == item['sequence']
                          and state['updater']['highWaterSequence'] == item['sequence']
                          and state['nativeBinding']['coreHash'] == item['coreHash']
                          and state['active']['binding'] == state['native']['binding']
                          == state['nativeBinding'] == state['catalogueBinding'] == state['catalogue']['binding']
                          and state['native']['issues'] == state['catalogue']['issues'] == []
                          and state['settingsAutomatic'] is False and state['generalAutomatic'] is False, state)
                    return state

                for label in ['legacy', 'current']:
                    page = context.new_page()
                    pages[label] = page
                    page.on('pageerror', lambda error, owner=label: errors.append({'page': owner, 'error': str(error)}))
                    page.set_default_timeout(240000)
                    network['phase'] = label + '-startup'
                    initial = boot(page, label, disable_general=label == 'legacy')
                    observations[label + 'Initial'] = initial
                    check(label + ': original controls stay closed and only its allowed provider branch is configured',
                          initial['toolsClosed'] and initial['branch'] == expected[label]['branch']
                          and initial['api'] == API_PREFIX + expected[label]['branch']
                          and initial['active']['sequence'] == 0
                          and initial['nativeBinding']['coreHash'] == expected[label]['coreHash'])
                    check(label + ': general automatic=false is shared without borrowing another native sequence floor',
                          initial['settingsAutomatic'] is False and initial['generalAutomatic'] is False
                          and initial['updater']['highWaterSequence'] == 0)
                    if label == 'legacy':
                        check('The legacy HTML continues to use unscoped native/catalogue records',
                              initial['family'] is None and 'nativeCompatibilityFamily' not in initial['store'])
                    else:
                        check('The new family is established before the physical update store opens',
                              initial['family'] == initial['store'].get('nativeCompatibilityFamily') == family
                              and initial['manifestBranch'] == args.new_feed_branch)
                        check('The new family inherits only legacy automatic=false without inheriting its release or floor',
                              initial['updater']['automatic'] is False
                              and initial['updater']['sequence'] == initial['updater']['highWaterSequence'] == 0)
                        after_boot = page.evaluate(PHYSICAL_RECORDS_JS)
                        check('Booting the new HTML leaves both exact legacy core-bound records intact',
                              all(after_boot.get(key) == legacy_records.get(key) for key in ['catalogue', 'native-rules']),
                              {key: after_boot.get(key) for key in ['catalogue', 'native-rules']})
                        check('Both embedded bindings match the material fixture except for the actual SDK variant',
                              material_binding['coreHash'] == initial['nativeBinding']['coreHash'] == CURRENT_CORE
                              and material_binding['sdkHash'] != initial['nativeBinding']['sdkHash']
                              and all(material_binding[key] == initial['nativeBinding'][key]
                                      for key in ['cardDataHash', 'scriptsCommit', 'scriptsManifestHash', 'protocolVersion']))
                        material_results = []
                        for material_key in ['materialsBeforeDetach', 'materialsAfterDetach']:
                            case = material_cases[material_key]
                            assert case['capturedFromActualPausedNativeInstance'] is True
                            result = page.evaluate('''async item=>{
                              const history=structuredClone(item.history),binding=YGOUniversalBackend.nativeBinding();
                              const changedKeys=Object.keys(history.binding).filter(key=>history.binding[key]!==binding[key]);
                              history.binding=structuredClone(binding);history.transcript.binding=structuredClone(binding);
                              const proof=await YGOUniversalBackend.inspectHistory(item.sourceSpec,history,{detached:true});
                              return{pass:proof.pass,descriptor:proof.descriptor,changedKeys,binding,
                                snapshot:proof.snapshot};
                            }''', case)
                            material_results.append(result)
                            actual = [{key: value[key] for key in ['controller', 'hostSequence', 'overlaySequence', 'code', 'owner']}
                                      for value in result['snapshot']['materials']]
                            expected_materials = [dict(controller=case['expected']['hostController'],
                                                       hostSequence=case['expected']['hostSequence'], **value)
                                                  for value in case['expected']['materials']]
                            host_zone = next(zone for zone in result['snapshot']['zones']
                                             if zone['controller'] == case['expected']['hostController']
                                             and zone['location'] == case['expected']['hostLocation'])
                            host = host_zone['cards'][case['expected']['hostSequence']]
                            check(material_key + ': the real browser reconstructs material identity and owner from native queries',
                                  result['pass'] is True and result['changedKeys'] == ['sdkHash']
                                  and actual == expected_materials
                                  and host['overlayCards'] == [value['code'] for value in case['expected']['materials']]
                                  and result['snapshot']['queryCoverage']['materialDetailsAvailable'] is True
                                  and result['snapshot']['queryCoverage']['overlay'] == 'NATIVE_MATERIAL_DETAILS'
                                  and result['snapshot']['queryCoverage']['completeInternalState'] is False
                                  and all(value['nativeDetailsAvailable'] is True
                                          and value['card']['owner'] == value['owner']
                                          and value['card']['code'] == value['code']
                                          and 'uid' not in value and 'uid' not in value['card']
                                          for value in result['snapshot']['materials']), actual)
                        check('Ownership remains distinct from host controller after detaching the own material',
                              sorted(m['owner'] for m in material_results[0]['snapshot']['materials']) == [0, 1]
                              and [m['owner'] for m in material_results[1]['snapshot']['materials']] == [1]
                              and material_results[1]['snapshot']['materials'][0]['controller'] == 0)
                        observations['materialHistories'] = material_results
                    loaded = page.evaluate('spec=>YGOComboWorkbench.loadNativeScenario(spec)', scenario)
                    check(label + ': the existing importer loads the complete physical forty-card test deck', loaded.get('pass') is True)
                    ui[label] = page.evaluate(CAPTURE_UI_JS, ANCHORS)
                    actual_input = json.loads(ui[label]['input'])
                    check(label + ': both original physical decks, hands and remaining orders are complete',
                          all(sum(card['qty'] for card in actual_input[zone]['main']) == 40
                              for zone in ['deck', 'opponentDeck'])
                          and all(len(actual_input[field]) == size for field, size in [
                              ('openingIds', 5), ('remainingDeckIds', 35),
                              ('opponentOpeningIds', 5), ('opponentRemainingDeckIds', 35)]))
                    if label == 'legacy':
                        await_config = page.evaluate('async()=>YGOUniversalRulesUpdater.configure({automatic:true})')
                        check('The legacy native preference can be true while the general automatic preference remains false',
                              await_config['pass'] is True and await_config['automatic'] is True)
                    before_requests = len(requests)
                    blocked = page.evaluate('async()=>YGOUniversalRulesUpdater.check({install:true,automaticRun:true})')
                    check(label + ': shared automatic=false blocks automatic provider requests',
                          blocked.get('status') == 'RULES_AUTOMATIC_DISABLED' and len(requests) == before_requests, blocked)
                    network['phase'] = label + '-installation'
                    result = page.evaluate('async()=>YGOUniversalRulesUpdater.check({install:true})')
                    observations[label + 'Installation'] = result
                    check(label + ': the real HTTPS provider installs its compatible immutable release',
                          result.get('pass') is True and result.get('status') == 'RULES_INSTALLED'
                          and result['sequence'] == expected[label]['sequence'], result)
                    probe = result.get('probe') or {}
                    check(label + ': an independent candidate worker passes five actual probes and five fresh replays',
                          probe.get('pass') is True and probe.get('totalChecks') == 5
                          and probe.get('totalFreshReplays') == 5
                          and probe.get('checks') == ['DRAW_AND_RECOVERY', 'EMPTY_DECK_RESTRICTION', 'XYZ_MATERIALS']
                          and probe.get('additionalFormats', {}).get('ocg', {}).get('checks')
                          == ['OCG_DRAW_AND_RECOVERY', 'OCG_PUBLIC_TRIGGER_BEFORE_PRIVATE_HAND_TRIGGER'], probe)
                    installed[label] = installed_state(page, label)
                    if label == 'current':
                        check('Manual installation preserves the inherited disabled native automatic preference',
                              installed[label]['updater']['automatic'] is False
                              and installed[label]['native']['meta']['automatic'] is False)
                    check(label + ': the stored source pins the exact expected real Git commit',
                          installed[label]['native']['source'].get('commit') == expected[label]['commit']
                          and installed[label]['native']['source'].get('immutable') is True)
                    packets[label] = page.evaluate('async()=>(await YGOUpdateStore.load("native-rules")).current')
                    preserve(page, label)
                    if label == 'legacy':
                        disabled = page.evaluate('async()=>YGOUniversalRulesUpdater.configure({automatic:false})')
                        preference = page.evaluate(STATE_JS)
                        check('The legacy user disables native automatic updates before opening the new family',
                              disabled['pass'] is True and disabled['automatic'] is False
                              and preference['updater']['automatic'] is False
                              and preference['updater']['highWaterSequence'] == args.legacy_sequence)
                        legacy_records = page.evaluate(PHYSICAL_RECORDS_JS)
                    else:
                        both_records = page.evaluate(PHYSICAL_RECORDS_JS)

                observations['physicalRecordsAfterBothInstallations'] = both_records
                new_native_key, new_catalogue_key = 'native-rules@native:' + family, 'catalogue@native:' + family
                check('The new sequence ' + str(args.current_sequence) + ' and legacy sequence '
                      + str(args.legacy_sequence) + ' coexist under four distinct authenticated physical records',
                      set(['native-rules', 'catalogue', new_native_key, new_catalogue_key]) <= set(both_records)
                      and both_records['native-rules']['sequence'] == args.legacy_sequence
                      and both_records[new_native_key]['sequence'] == args.current_sequence
                      and both_records['native-rules']['meta']['highWaterSequence'] == args.legacy_sequence
                      and both_records[new_native_key]['meta']['highWaterSequence'] == args.current_sequence
                      and both_records['catalogue']['binding'] == installed['legacy']['nativeBinding']
                      and both_records[new_catalogue_key]['binding'] == installed['current']['nativeBinding'])
                check('Installing the new family never rewrites or removes either legacy core-bound record',
                      all(both_records.get(key) == legacy_records.get(key) for key in ['catalogue', 'native-rules']))
                for label, other in [('legacy', 'current'), ('current', 'legacy')]:
                    page = pages[label]
                    before = page.evaluate(PHYSICAL_RECORDS_JS)
                    active_before = page.evaluate('()=>YGOUniversalBackend.activeRules()')
                    rejected = page.evaluate('''async packet=>{
                      let candidate=null,prepared=false,error=null;
                      try{candidate=await YGOUniversalBackend.prepareRules(packet);prepared=true;}
                      catch(cause){error={code:cause.code,message:cause.message};}
                      finally{if(candidate)YGOUniversalBackend.discardRules(candidate);}
                      const applied=await YGOUniversalRulesUpdater.apply({packet});
                      return{prepared,error,applied,active:YGOUniversalBackend.activeRules(),status:YGOUniversalRulesUpdater.status()};
                    }''', packets[other])
                    after = page.evaluate(PHYSICAL_RECORDS_JS)
                    observations[label + 'RejectsOtherFamily'] = {**rejected,
                        'inputOrigin': 'EXACT_REAL_HTTPS_INSTALLED_DURABLE_PACKET',
                        'inputSourceCommit': expected[other]['commit'],
                        'inputBinding': installed[other]['nativeBinding']}
                    check(label + ': the other real family is rejected by binding validation and cannot alter any durable slot',
                          rejected['prepared'] is False and rejected['error']['code'] == 'RULES_NEW_HTML_REQUIRED'
                          and rejected['applied'].get('pass') is False
                          and rejected['applied'].get('status') in ['RULES_NEW_HTML_REQUIRED', 'RULES_SEQUENCE_DOWNGRADE_OR_REUSE']
                          and rejected['active'] == active_before
                          and rejected['status']['highWaterSequence'] == expected[label]['sequence']
                          and after == before, rejected)
                    preserve(page, label)

                preference_before = pages['current'].evaluate(PHYSICAL_RECORDS_JS)
                changed_preference = pages['legacy'].evaluate('async()=>YGOUniversalRulesUpdater.configure({automatic:true})')
                preference_after = pages['current'].evaluate(PHYSICAL_RECORDS_JS)
                check('An explicit later legacy preference change preserves its payload history and the established new preference',
                      changed_preference['pass'] is True and changed_preference['automatic'] is True
                      and preference_after['native-rules']['meta']['automatic'] is True
                      and preference_after['native-rules']['meta']['highWaterSequence'] == args.legacy_sequence
                      and all(preference_after['native-rules'][slot] == preference_before['native-rules'][slot]
                              for slot in ['currentEnvelopeSha256', 'previousEnvelopeSha256'])
                      and preference_after[new_native_key] == preference_before[new_native_key]
                      and preference_after[new_native_key]['meta']['automatic'] is False)

                network['enabled'] = False
                network['phase'] = 'offline-restoration'
                before_restore_requests = len(requests)
                before_restore_records = pages['current'].evaluate(PHYSICAL_RECORDS_JS)
                restored = {}
                for label in ['legacy', 'current']:
                    page = pages[label]
                    booted = boot(page, label)
                    restored[label] = installed_state(page, label)
                    check(label + ': reload restores its own binding, catalogue and floor with all external requests blocked',
                          booted['updater']['status'] == 'RULES_RESTORED'
                          and booted['active'] == installed[label]['active']
                          and booted['catalogueBinding'] == installed[label]['catalogueBinding']
                          and len(requests) == before_restore_requests, booted)
                    check(label + ': its established native preference wins over later changes in another family',
                          booted['updater']['automatic'] is (label == 'legacy'))
                    reprobe = page.evaluate('''async()=>{
                      const saved=await YGOUpdateStore.load('native-rules'),before=YGOUniversalBackend.activeRules();
                      const candidate=await YGOUniversalBackend.prepareRules(saved.current);
                      try{return{probe:candidate.probe,before,after:YGOUniversalBackend.activeRules()};}
                      finally{YGOUniversalBackend.discardRules(candidate);}
                    }''')
                    observations[label + 'OfflineFreshWorker'] = reprobe
                    check(label + ': the restored stored bytes also pass five probes in another real worker without changing activation',
                          reprobe['probe'].get('pass') is True and reprobe['probe'].get('totalChecks') == 5
                          and reprobe['probe'].get('totalFreshReplays') == 5
                          and reprobe['before'] == reprobe['after'] == installed[label]['active']
                          and len(requests) == before_restore_requests, reprobe['probe'])
                after_restore_records = pages['current'].evaluate(PHYSICAL_RECORDS_JS)
                check('Restoration and fresh verification preserve all four exact core-bound current/previous records',
                      all(after_restore_records[key] == before_restore_records[key]
                          for key in ['native-rules', 'catalogue', new_native_key, new_catalogue_key]))
                observations['restoredStates'] = restored
                observations['physicalRecordsAfterRestoration'] = after_restore_records
                for label in ['legacy', 'current']:
                    addresses = [r['url'] for r in requests if r['phase'] == label + '-installation']
                    check(label + ': actual provider API and all immutable data resources were fetched without response fixtures',
                          API_PREFIX + expected[label]['branch'] in addresses
                          and all(RAW_PREFIX + expected[label]['commit'] + '/native-rules/' + name in addresses
                                  for name in RESOURCE_NAMES), addresses)
                check('Both real HTML files used one browser context and exactly the same origin',
                      pages['legacy'].context is context and pages['current'].context is context
                      and pages['legacy'].url == origin + '/legacy.html'
                      and pages['current'].url == origin + '/current.html')
                check('Both exact HTML artifacts and the test source remain frozen during execution',
                      sha(args.legacy_html.read_bytes()) == sha(legacy_body)
                      and sha(args.current_html.read_bytes()) == sha(current_body)
                      and sha(Path(__file__).read_bytes()) == test_hash)
                check('No uncaught browser errors occurred in either family', not errors, errors)
                done = True
                context.close()
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
        report = {'schema': 'ygo-native-core-family-browser/v1',
                  'pass': done and all(row['pass'] for row in checks), 'checks': checks,
                  'legacyHtml': str(args.legacy_html), 'legacyHtmlSha256': sha(legacy_body),
                  'html': str(args.current_html), 'htmlSha256': sha(current_body),
                  'testSourceSha256': test_hash,
                  'testSourceUnchangedDuringExecution': sha(Path(__file__).read_bytes()) == test_hash,
                  'legacyPublicationCommit': args.legacy_commit, 'legacySequence': args.legacy_sequence,
                  'publicationCommit': args.current_commit, 'sequence': args.current_sequence,
                  'nativeCompatibilityFamily': family,
                  'legacyCoreHash': LEGACY_CORE, 'coreHash': CURRENT_CORE,
                  'materialFixture': str(args.material_fixture), 'materialFixtureSha256': sha(material_bytes),
                  'materialFixtureSnapshot': str(material_snapshot),
                  'individualNativeMaterialOwnershipTested': 'materialHistories' in observations,
                  'pageErrors': errors, 'providerRequests': requests, 'observations': observations,
                  'providerResponsesMocked': False, 'nativeEngineMocked': False,
                  'storageMocked': False, 'catalogueMocked': False, 'tlsVerificationDisabled': False,
                  'proxyConfigurationPreserved': True, 'sameBrowserContext': True, 'sameOrigin': True,
                  'fileModeVerified': False, 'physicalDeviceTest': False, 'screenReaderTest': False,
                  'universalCertified': False, 'globalOptimalityProven': False,
                  'deliveryMode': 'TWO_LOCAL_HTTP_HTML_FILES_AND_REAL_HTTPS_PROVIDERS'}
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': report['pass'], 'checks': len(checks), 'report': str(args.report)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--legacy-html', type=Path, required=True)
    parser.add_argument('--legacy-sha256', default='f8dfa216032be47b42cc38423d74eebadf10fabf15816926d42929fd84cfec57')
    parser.add_argument('--current-html', type=Path, required=True)
    parser.add_argument('--current-sha256', required=True)
    parser.add_argument('--legacy-commit', default='23c41b70710b0f9c58aa293cf0856eaffc3f1dd0')
    parser.add_argument('--legacy-sequence', type=int, default=1009)
    parser.add_argument('--current-commit', required=True)
    parser.add_argument('--current-sequence', type=int, default=1)
    parser.add_argument('--new-feed-branch', choices=[CURRENT_BRANCH], default=CURRENT_BRANCH)
    parser.add_argument('--expected-family')
    parser.add_argument('--material-fixture', type=Path, required=True)
    parser.add_argument('--report', type=Path, default=ROOT / '.cache/universal/379/core-family-browser-report.json')
    main(parser.parse_args())

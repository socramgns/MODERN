#!/usr/bin/env python3
"""Exercise dated event contexts in the delivered HTML with native offline Chromium.

All event, print and restriction declarations are synthetic transport fixtures.
These checks do not authenticate official event rules, assistive technology or
physical devices. No application method or browser API is replaced.
"""
import argparse
import functools
import hashlib
import json
import os
import shutil
import tempfile
import threading
import time
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_offline import new_offline_page
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def ready(page):
    page.wait_for_function(
        'window.YGOUIState?.last && window.YGOFormatEditor && document.getElementById("ygoFormatEventTemplate")',
        timeout=60000,
    )
    page.evaluate('''async()=>{
        await YGOUIState.ready; await YGOFormatEditor.ready; await YGODataCatalog.ready;
        await YGOFormatPools.ready; await YGOUpdates.ready;
    }''')


def fixture():
    rows = json.loads((ROOT / 'src/data/cards.json').read_text())
    ids, seen = [], set()
    for row in rows:
        bits, family = int(row[3]), int(row[13] or row[0])
        if (row[6] == 'cards.cdb' and int(row[12]) & 2 and family not in seen
                and bits & 17 == 17 and not bits & (0x4000 | 0x40 | 0x2000 | 0x800000 | 0x4000000)):
            ids.append(row[0]); seen.add(family)
            if len(ids) == 7:
                break
    assert len(ids) == 7
    return {
        'schema': 'ygo-format-deck/v1', 'name': 'SYNTHETIC R28 event transport', 'fmt': 'Speed Duel',
        'formatContext': {'format': 'speedDuel', 'asOfDate': '2026-12-03'},
        'deckState': {
            'main': [{'id': card, 'qty': 3 if index < 6 else 2, 'speedDuelPrintVerified': True}
                     for index, card in enumerate(ids)],
            'extra': [], 'side': [], 'skills': [],
        },
    }


def run(url):
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    html = (ROOT / build['output']).read_bytes()
    html_hash = hashlib.sha256(html).hexdigest()
    checks, details, errors, blocked = [], {}, [], []
    report = {
        'schema': 'ygo-r28-format-context-browser/v1', 'artifactMode': 'DELIVERED_BYTES',
        'buildId': build['buildId'], 'htmlSha256': html_hash, 'htmlBytes': len(html),
        'transport': 'NATIVE_OFFLINE_UNMODIFIED_DELIVERED_HTML',
        'scope': 'SYNTHETIC_DATED_EVENT_DECLARATIONS_NATIVE_BROWSER_STORAGE_AND_DOWNLOADS',
        'checks': checks, 'details': details,
        'limitations': [
            'Synthetic event and print declarations establish no official publication, availability or current rules.',
            'Native browser automation does not establish assistive-technology or physical-device acceptance.',
            'Live update transports are covered by separate suites.',
        ],
    }

    def check(name, passed, detail=None):
        checks.append({'name': name, 'pass': bool(passed)})
        if detail is not None:
            details[name] = detail
        print(name, 'PASS' if passed else 'FAIL', flush=True)

    def state(page):
        return page.evaluate('''()=>({deck:YGOFormatEditor.export().deckState,
            context:YGOUIState.getFormatContext(),audit:YGOUIState.last.formatsAudit})''')

    def upload_context(page, value, name):
        page.locator('#ygoFormatEvidenceFile').set_input_files({
            'name': name, 'mimeType': 'application/json', 'buffer': json.dumps(value).encode(),
        })
        page.wait_for_function('document.getElementById("ygoFormatEvidenceFile").value===""')

    def envelope(context):
        return {'schema': 'ygo-format-context/v1', 'format': 'speedDuel', 'formatContext': context,
                'authority': 'USER_DECLARED_DATED_CONTEXT', 'officiallyCertified': False, 'currentListProven': False}

    try:
        with sync_playwright() as runtime, tempfile.TemporaryDirectory(prefix='ygo-r28-events-') as directory:
            executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
            browser = runtime.chromium.launch(headless=True, executable_path=executable, args=['--no-sandbox'])
            report['engineVersion'] = browser.version
            context = browser.new_context(accept_downloads=True)
            try:
                def deliver(route):
                    if route.request.url == url:
                        route.fulfill(status=200, content_type='text/html; charset=utf-8', body=html)
                    else:
                        blocked.append(route.request.url)
                        route.abort()
                context.route('**/*', deliver)
                page = new_offline_page(context)
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(url, wait_until='domcontentloaded'); ready(page)
                open_analysis_tools(page)
                check('native_offline_browser_keeps_the_incorporated_snapshot', page.evaluate('()=>navigator.onLine') is False)
                delivered = page.evaluate('()=>YGO_BUILD_MANIFEST')
                check('delivered_html_matches_current_build_and_sha256', delivered['buildId'] == build['buildId']
                      and html_hash == build['htmlSha256'])

                page.locator('.fmt[data-f="Speed Duel"]').click()
                imported = page.evaluate('async value=>await YGOFormatEditor.import(value)', fixture())
                page.locator('#ygoFormatEvidence').evaluate('(element)=>element.open=true')
                initial = state(page)
                check('speed_duel_editor_preserves_twenty_cards_and_requires_event_evidence',
                      imported['pass'] and initial['audit']['counts']['main'] == 20
                      and not initial['audit']['pass']
                      and any(item['reason'] == 'EVENT_CONTEXT_REQUIRED' for item in initial['audit']['pending']))

                with page.expect_download() as pending:
                    page.locator('#ygoFormatEventTemplate').click()
                template_path = Path(directory) / 'event-template.json'
                template_download = pending.value
                template_download.save_as(str(template_path))
                template = json.loads(template_path.read_text())
                event = template['formatContext']['event']
                check('event_template_download_is_empty_declared_context_not_evidence',
                      template_download.suggested_filename == 'Contexto_Evento_speedDuel.json'
                      and template['schema'] == 'ygo-format-context/v1'
                      and template['officiallyCertified'] is False and template['currentListProven'] is False
                      and event['format'] == 'speedDuel'
                      and all(event[key] == '' for key in ['id', 'version', 'effectiveDate', 'source', 'jurisdiction'])
                      and event['requiresBanlist'] is True)
                upload_context(page, template, 'empty-event-template.json')
                page.wait_for_function('document.getElementById("ygoFormatEditorStatus").textContent.startsWith("No completado:")')
                rejected_template = state(page)
                check('empty_event_template_is_rejected_without_changing_cards_or_context',
                      rejected_template['deck'] == initial['deck'] and rejected_template['context'] == initial['context'])

                valid = {'format': 'speedDuel', 'asOfDate': '2026-12-03',
                         'snapshot': {'format': 'speedDuel', 'source': 'https://example.org/synthetic-r28-no-general-list',
                                      'noGeneralList': True, 'complete': True, 'data': []},
                         'event': {'format': 'speedDuel', 'id': 'SYNTHETIC-event', 'version': 'SYNTHETIC-R28-v1',
                                   'effectiveDate': '2026-01-01', 'source': 'https://example.org/synthetic-r28-event',
                                   'jurisdiction': 'SYNTHETIC', 'requiresBanlist': False}}
                upload_context(page, envelope(valid), 'dated-synthetic-event.json')
                page.wait_for_function('document.getElementById("ygoFormatEditorStatus").textContent.includes("Contexto declarado validado")')
                accepted = state(page)
                check('dated_event_import_by_ui_preserves_cards_and_can_complete_declared_construction',
                      accepted['deck'] == initial['deck'] and accepted['context'] == valid
                      and accepted['audit']['pass'] and accepted['audit']['complete']
                      and accepted['audit']['certified'] is False and accepted['audit']['officialLegalityCertified'] is False,
                      {'pending': accepted['audit']['pending'], 'errors': accepted['audit']['errors']})
                summary = page.locator('#ygoFormatEvidenceSummary').inner_text()
                check('visible_context_summary_includes_event_version_and_jurisdiction',
                      valid['event']['version'] in summary and valid['event']['jurisdiction'] in summary, summary)

                malformed = page.evaluate('''base=>{
                    const cases=[];
                    for(const [name,patch] of Object.entries({missing_metadata:{id:'legacy-only'},
                        wrong_format:{...base.formatContext.event,format:'tcg'},
                        future_date:{...base.formatContext.event,effectiveDate:'2099-01-01'},
                        invalid_date:{...base.formatContext.event,effectiveDate:'2026-02-31'},
                        missing_jurisdiction:{...base.formatContext.event,jurisdiction:''},
                        boolean_coercion:{...base.formatContext.event,requiresBanlist:'false'}})){
                        const candidate=structuredClone(base);candidate.formatContext.event=patch;
                        const before=JSON.stringify(YGOFormatEditor.export());let error=null;
                        try{YGOFormatEditor.importContext(candidate)}catch(e){error=String(e.message||e)}
                        cases.push({name,error,preserved:before===JSON.stringify(YGOFormatEditor.export())});
                    }
                    return cases;
                }''', envelope(valid))
                check('malformed_cross_format_future_and_coercible_events_reject_without_mutation',
                      all(item['error'] and item['preserved'] for item in malformed), malformed)
                forged = page.evaluate('''base=>{
                    const before=JSON.stringify(YGOFormatEditor.export());
                    base.formatContext.event.officiallyCertified=true;let error=null;
                    try{YGOFormatEditor.importContext(base)}catch(e){error=String(e.message||e)}
                    return{error,preserved:before===JSON.stringify(YGOFormatEditor.export()),
                        evidence:YGOFormats.contextEvidence(YGOUIState.getFormatContext())};
                }''', envelope(valid))
                check('event_cannot_import_an_official_certification_claim', forged['error'] and forged['preserved']
                      and forged['evidence']['officiallyCertified'] is False, {'error': forged['error']})

                with page.expect_download() as pending:
                    page.locator('#ygoFormatEvidenceExport').click()
                exported_path = Path(directory) / 'context.json'; pending.value.save_as(str(exported_path))
                exported = json.loads(exported_path.read_text())
                check('context_json_export_preserves_exact_dated_event_and_declared_authority', exported == envelope(valid))
                with page.expect_download() as pending:
                    page.locator('#ygoFormatEvidenceReport').click()
                report_path = Path(directory) / 'evidence.json'; pending.value.save_as(str(report_path))
                exported_report = json.loads(report_path.read_text())
                event_report = exported_report['provenance']['eventEvidence']
                check('downloaded_diagnostic_includes_event_provenance_without_official_promotion',
                      exported_report['buildId'] == build['buildId']
                      and event_report['complete'] and event_report['version'] == valid['event']['version']
                      and event_report['jurisdiction'] == valid['event']['jurisdiction']
                      and event_report['officiallyCertified'] is False
                      and exported_report['officiallyCertified'] is False
                      and exported_report['competitiveCertified'] is False)

                roundtrip = page.evaluate('''async()=>{
                    const before=YGOFormatEditor.export(),serialized=JSON.stringify(before);
                    const result=await YGOFormatEditor.import(JSON.parse(serialized));
                    return{result,preserved:serialized===JSON.stringify(YGOFormatEditor.export())};
                }''')
                check('deck_json_roundtrip_preserves_all_event_fields_and_quantities', roundtrip['result']['pass'] and roundtrip['preserved'])
                saved = page.evaluate('()=>YGOUIState.saveSession()')
                page.reload(wait_until='domcontentloaded'); ready(page)
                open_analysis_tools(page)
                restored = state(page)
                check('native_session_reload_preserves_dated_event_and_twenty_card_deck', saved['saved']
                      and restored['context'] == valid and restored['deck'] == accepted['deck']
                      and restored['audit']['counts']['main'] == 20 and restored['audit']['pass'])

                legacy = {**valid, 'event': {'id': 'legacy-undated', 'requiresBanlist': False}}
                page.evaluate('value=>{YGOUIState.setFormatContext(value);YGOUIState.sync();YGOUIState.saveSession();}', legacy)
                page.reload(wait_until='domcontentloaded'); ready(page)
                open_analysis_tools(page)
                legacy_restored = state(page)
                check('old_undated_session_is_recoverable_with_explicit_pending_event_evidence',
                      legacy_restored['context'] == legacy and legacy_restored['deck'] == accepted['deck']
                      and not legacy_restored['audit']['pass'] and not legacy_restored['audit']['complete']
                      and any(item['reason'].startswith('EVENT_') for item in legacy_restored['audit']['pending']),
                      {'pending': legacy_restored['audit']['pending']})
                toggles = page.evaluate('''async()=>{
                    const before=JSON.stringify(YGOFormatEditor.export().deckState),F=YGOFormats;
                    const base={format:'speedDuel',version:'SYNTHETIC_NATIVE_IDENTITY_R28',effectiveDate:'2026-01-01',source:'https://example.org/synthetic-native-identity',complete:true,data:[]};
                    const steps=[];
                    for(const flag of [false,true,false]){
                        const result=await F.installSnapshot('speedDuel',{...base,noGeneralList:flag});
                        const saved=await YGOUpdateStore.load('formats:speedDuel');
                        steps.push({pass:result.pass,status:result.status,flag:F.getSnapshot('speedDuel').noGeneralList,profile:BANLIST_PROFILES.speedDuel.noGeneralList,identity:F.getSnapshot('speedDuel').identity,revision:saved.revision,durableFlag:saved.current.noGeneralList});
                    }
                    return{steps,preserved:before===JSON.stringify(YGOFormatEditor.export().deckState)};
                }''')
                steps = toggles['steps']
                check('native_snapshot_boolean_transitions_have_distinct_identities_and_preserve_deck',
                      toggles['preserved'] and all(item['pass'] and item['status']=='SNAPSHOT_INSTALLED' for item in steps)
                      and [item['flag'] for item in steps]==[False,True,False]
                      and [item['profile'] for item in steps]==[False,True,False]
                      and [item['durableFlag'] for item in steps]==[False,True,False]
                      and steps[0]['identity']==steps[2]['identity']!=steps[1]['identity']
                      and steps[2]['revision']==steps[0]['revision']+2, toggles)
                rolled = page.evaluate('''async()=>{const r=await YGOFormats.rollbackSnapshot('speedDuel'),s=await YGOUpdateStore.load('formats:speedDuel');return{pass:r.pass,current:s.current.noGeneralList,previous:s.previous.noGeneralList,profile:BANLIST_PROFILES.speedDuel.noGeneralList};}''')
                check('native_snapshot_rollback_restores_boolean_and_previous_slot',
                      rolled['pass'] and rolled['current'] is True and rolled['previous'] is False and rolled['profile'] is True, rolled)
                page.evaluate('''async()=>{const s=YGOFormats.getSnapshot('speedDuel');await YGOFormats.installSnapshot('speedDuel',{...s,noGeneralList:false,identity:undefined});}''')
                page.reload(wait_until='domcontentloaded'); ready(page)
                open_analysis_tools(page)
                durable = page.evaluate('''async()=>{const s=await YGOUpdateStore.load('formats:speedDuel');return{current:s.current.noGeneralList,active:YGOFormats.getSnapshot('speedDuel').noGeneralList,profile:BANLIST_PROFILES.speedDuel.noGeneralList,counts:YGOUIState.last.counts};}''')
                check('native_snapshot_reload_preserves_false_flag_profile_and_twenty_card_deck',
                      durable['current'] is False and durable['active'] is False and durable['profile'] is False and durable['counts']['main']==20, durable)
                check('no_javascript_page_errors', not errors, errors)
            finally:
                context.close(); browser.close()
    except Exception:
        report['error'] = traceback.format_exc()
        print(report['error'], flush=True)
    report['externalRequestsBlocked'] = len(blocked)
    report['pass'] = bool(checks) and all(item['pass'] for item in checks) and 'error' not in report
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path,
                        default=Path(os.environ.get('YGO_R28_BROWSER_RESULTS', ROOT / 'tests/format-context-r28-browser-results.json')))
    args = parser.parse_args(); server = None
    try:
        url = args.url
        if not url:
            server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT / 'dist')))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
        started = time.monotonic(); report = run(url)
        report['elapsedSeconds'] = round(time.monotonic() - started, 2)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        print(json.dumps({'pass': report['pass'], 'checks': len(report['checks']),
                          'failed': [row['name'] for row in report['checks'] if not row['pass']],
                          'seconds': report['elapsedSeconds'], 'output': str(args.output)}, ensure_ascii=False), flush=True)
        return 0 if report['pass'] else 1
    finally:
        if server:
            server.shutdown(); server.server_close()


if __name__ == '__main__':
    raise SystemExit(main())

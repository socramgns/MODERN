#!/usr/bin/env python3
"""Native pool storage and read-only ID evidence over unmodified HTML.

Every imported pool is an explicitly synthetic transport fixture. This suite
does not authenticate a real format pool, assistive technology or a device.
"""
import argparse
import functools
import hashlib
import json
import os
import shutil
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def ready(page):
    page.wait_for_function('window.YGOUIState?.last && window.YGOFormatPools && document.getElementById("ygoFormatPools")', timeout=60000)
    result = page.evaluate('''async()=>{
        await YGOUIState.ready; await YGOFormatEditor.ready; await YGOFormatPools.ready;
        await YGOUpdates.ready;
        const configured=await YGOUpdates.configure({automatic:false});
        return {configured,storage:YGOFormatPools.status(),build:YGO_BUILD_MANIFEST.buildId};
    }''')
    assert result['configured']['pass'] is True, result
    assert result['storage']['available'] is True, result
    return result


def fixtures():
    rows = json.loads((ROOT / 'src/data/cards.json').read_text())
    normals, fusions, seen = [], [], set()
    for row in rows:
        bits, alias = int(row[3]), int(row[13] or row[0])
        if row[6] != 'cards.cdb' or not int(row[12]) & 2 or alias in seen:
            continue
        if bits & 17 == 17 and not bits & (0x4000 | 0x1000000 | 0x40 | 0x2000 | 0x800000 | 0x4000000) and len(normals) < 16:
            normals.append(row[0]); seen.add(alias)
        elif bits & 0x40 and len(fusions) < 2:
            fusions.append(row[0]); seen.add(alias)
    assert len(normals) >= 16 and len(fusions) == 2
    skill = next(row[0] for row in rows if row[6] == 'cards-skills.cdb' and int(row[3]) & 0x8000000)
    tcg = {'schema': 'ygo-format-deck/v1', 'name': 'SYNTHETIC R26 pool transport deck', 'fmt': 'TCG',
           'formatContext': {'format': 'tcg', 'asOfDate': '2026-11-15'},
           'deckState': {'main': [{'id': card, 'qty': 3 if index < 13 else 1} for index, card in enumerate(normals[:14])],
                         'extra': [{'id': card, 'qty': 1} for card in fusions], 'side': [{'id': normals[14], 'qty': 3}], 'skills': []}}
    dl = {'schema': 'ygo-format-deck/v1', 'name': 'SYNTHETIC R26 pool and independent Skill', 'fmt': 'Duel Links',
          'formatContext': {'format': 'duelLinksSpeed', 'extraDeckLimit': 2, 'asOfDate': '2026-11-15'},
          'deckState': {'main': [{'id': card, 'qty': 3 if index < 6 else 2} for index, card in enumerate(normals[:7])],
                        'extra': [{'id': card, 'qty': 1} for card in fusions], 'side': [], 'skills': [{'id': skill, 'qty': 1}]}}
    pool = {'format': 'tcg', 'version': 'SYNTHETIC-fixture-A', 'effectiveDate': '2026-01-01',
            'source': 'https://example.org/synthetic-r26-pool-not-real-evidence', 'complete': True, 'ids': normals[:14] + fusions}
    other = {**pool, 'version': 'SYNTHETIC-fixture-B', 'effectiveDate': '2026-01-02', 'ids': normals[:15] + fusions}
    return tcg, dl, pool, other, skill


def run(url):
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    checks, details, errors = [], {}, []

    def check(name, passed, detail=None):
        checks.append({'name': name, 'pass': bool(passed)})
        if detail is not None:
            details[name] = detail
        print(name, 'PASS' if passed else 'FAIL', flush=True)

    def state(page):
        return page.evaluate('''()=>({deck:YGOFormatEditor.export().deckState,context:YGOUIState.getFormatContext(),
            saved:YGOFormatPools.get('tcg'),status:YGOFormatPools.status()})''')

    def import_deck(page, value):
        page.locator('#ygoFormatFile').set_input_files({'name': 'synthetic-deck.json', 'mimeType': 'application/json', 'buffer': json.dumps(value).encode()})
        page.wait_for_function('name=>YGOFormatEditor.export().name===name', arg=value['name'])
        page.locator('#ygoFormatPools').evaluate('(element)=>element.open=true')

    def upload(page, value, success=True):
        body = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=False).encode()
        page.locator('#ygoFormatPoolFile').set_input_files({'name': 'synthetic-pool.json', 'mimeType': 'application/json', 'buffer': body})
        page.wait_for_function('document.getElementById("ygoFormatPools").getAttribute("aria-busy")==="false"')
        if success:
            page.wait_for_function('!document.getElementById("ygoFormatPoolInstall").disabled')
        else:
            page.wait_for_function('document.getElementById("ygoFormatPoolStatus").textContent.length>0 && document.getElementById("ygoFormatPoolInstall").disabled')

    def click_done(page, suffix):
        page.locator('#ygoFormatPool' + suffix).click()
        page.wait_for_function('document.getElementById("ygoFormatPools").getAttribute("aria-busy")==="false"')

    tcg, dl, first, second, skill = fixtures()
    with sync_playwright() as runtime:
        executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        browser = runtime.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'])
        context = browser.new_context(accept_downloads=True, viewport={'width': 1440, 'height': 1000})
        page = context.new_page(); page.on('pageerror', lambda error: errors.append(str(error)))
        try:
            page.goto(url, wait_until='domcontentloaded'); current = ready(page)
            open_analysis_tools(page)
            delivered = context.request.get(url)
            check('unmodified_delivered_html_hash_and_build', delivered.ok and hashlib.sha256(delivered.body()).hexdigest() == build['htmlSha256'] and current['build'] == build['buildId'])
            mapping_ready = page.evaluate('async()=>await YGOLegacyMappingEvidence.ready')
            mapping = page.evaluate('()=>YGOLegacyMappingEvidence.report()')
            check('technical_mapping_evidence_verifies_source_hashes_in_browser', mapping_ready is True and mapping['pass'] is True and mapping['rawSourceHashesVerified'] is True and len(mapping['sources']) == 2 and all(row['hashVerified'] is True for row in mapping['sources']))
            check('mapping_counts_preserve_all_unresolved_incidents', mapping['counts']['identities'] == 98 and mapping['counts']['technicalScriptRenames'] == 40 and mapping['counts']['unknownStatsIncidents'] == 51 and mapping['counts']['migrationProposals'] == 32 and len(mapping['records']) == 98 and mapping['countsScope'] == 'ORIGINAL_RECEIPT_BASELINE' and mapping['historicalCounts']['unknownStatsIncidents'] == 51 and mapping['currentCounts']['unknownStatsIncidents'] == 3 and mapping['currentCounts']['mappedUnknownStatsIncidents'] == 2 and sorted(row['id'] for row in mapping['records'] if row['currentUnknownStats']) == [100000620, 101111010, 101111011])
            reviewed_stats = page.evaluate('''()=>({status:YGODataCatalog.historicalStatisticsStatus(),meta:YGO_CATALOG_MANIFEST.historicalStatistics,oldUnknown:YGODataCatalog.historicalBaselineSnapshot().rows.filter(row=>(row[3]&1)&&[row[8],row[9],row[10]].some(v=>v===null)).length})''')
            check('historical48_statistics_are_explicit_and_keep_original51_incidents_as_history', reviewed_stats['status']['currentlyApplied'] == reviewed_stats['status']['recordCount'] == 48 and reviewed_stats['meta']['patchedFieldCount'] == 144 and reviewed_stats['oldUnknown'] == 51 and reviewed_stats['status']['sourceMatchingPromoted'] is False and reviewed_stats['status']['officialIdentityCertified'] is False)
            mapping_deck = page.evaluate('()=>YGOFormatEditor.export().deckState')
            page.locator('#ygoLegacyMappingEvidence details').evaluate('(element)=>element.open=true')
            first_page = page.locator('#ygoMappingEvidenceRows tr td:first-child').all_text_contents()
            page.locator('#ygoMappingEvidenceNext').click()
            second_page = page.locator('#ygoMappingEvidenceRows tr td:first-child').all_text_contents()
            check('mapping_ui_paginates_forty_verified_renames', len(first_page) == 20 and len(second_page) == 20 and not set(first_page).intersection(second_page) and page.locator('#ygoMappingEvidenceNext').is_disabled())
            page.locator('#ygoMappingEvidenceFilter').fill('101111001')
            check('mapping_filter_uses_exact_original_passcode', page.locator('#ygoMappingEvidenceRows tr').count() == 1 and '101111001' in page.locator('#ygoMappingEvidenceRows tr td:first-child').inner_text())
            with page.expect_download() as pending:
                page.locator('#ygoMappingEvidenceExport').click()
            mapping_export = json.loads(Path(pending.value.path()).read_text())
            check('mapping_export_contains_full_recomputed_read_only_report', mapping_export == mapping and all(mapping_export[name] is False for name in ['changesApplied', 'activeDeckChanged', 'statisticsTransferred', 'officialIdentityCertified', 'officialAvailabilityVerified', 'competitiveCertified']) and mapping_export['criteriaClosed'] == [] and mapping_export['scoreRemainsProvisional'] is True)
            check('mapping_inspection_and_export_preserve_active_deck', page.evaluate('()=>YGOFormatEditor.export().deckState') == mapping_deck)
            import_deck(page, tcg); before = state(page)
            disabled = page.locator('#ygoFormatPools').evaluate('''element=>[...element.querySelectorAll('input,button')].filter(x=>x.disabled).map(x=>({id:x.id,reason:document.getElementById(x.getAttribute('aria-describedby'))?.textContent||''}))''')
            check('disabled_pool_controls_have_visible_reasons', len(disabled) == 4 and all(row['reason'] for row in disabled), disabled)
            with page.expect_download() as pending:
                page.locator('#ygoFormatPoolTemplate').click()
            template = json.loads(Path(pending.value.path()).read_text())
            check('template_is_empty_incomplete_declaration', template == {'format': 'tcg', 'version': '', 'effectiveDate': '', 'source': '', 'complete': False, 'ids': []})
            upload(page, first)
            preview = page.locator('#ygoFormatPoolPreview').inner_text()
            check('preview_shows_source_date_version_count_and_hashes', first['source'] in preview and first['version'] in preview and first['effectiveDate'] in preview and 'texto JSON importado (UTF-8)' in preview)
            check('preview_preserves_all_cards_and_context', state(page)['deck'] == before['deck'] and state(page)['context'] == before['context'])
            page.locator('#ygoFormatPoolInstall').focus(); page.keyboard.press('Enter')
            page.wait_for_function('YGOFormatPools.get("tcg")?.version==="SYNTHETIC-fixture-A" && document.getElementById("ygoFormatPools").getAttribute("aria-busy")==="false"')
            installed = state(page)
            check('install_is_durable_and_does_not_activate_pool', installed['saved']['version'] == first['version'] and installed['context'] == before['context'] and installed['deck'] == before['deck'])
            check('keyboard_install_keeps_focus_on_status_when_button_disables', page.evaluate('document.activeElement.id') == 'ygoFormatPoolStatus')
            native = page.evaluate('async()=>await YGOUpdateStore.load("pools:tcg")')
            check('native_indexeddb_contains_verified_first_snapshot', native['current']['contentSha256'] == installed['saved']['contentSha256'] and native['revision'] == 1)
            click_done(page, 'Use'); selected = state(page)
            check('explicit_use_changes_only_context', selected['deck'] == before['deck'] and selected['context']['poolSnapshot'] == selected['saved'])
            flags = page.evaluate('''()=>({normalized:YGOFormats.normalizePoolSnapshot(YGOUIState.getFormatContext().poolSnapshot,'tcg',YGOUIState.getFormatContext()),evidence:YGOFormats.contextEvidence(YGOUIState.getFormatContext())})''')
            check('selected_pool_has_integrity_without_official_certification', flags['normalized']['complete'] and flags['evidence']['officiallyCertified'] is False and flags['evidence']['officialAvailabilityVerified'] is False and flags['evidence']['competitiveCertified'] is False)
            with page.expect_download() as pending:
                page.locator('#ygoFormatPoolExport').click()
            exported = json.loads(Path(pending.value.path()).read_text())
            check('export_preserves_exact_ids_and_content_digest', sorted(exported['snapshot']['ids']) == sorted(first['ids']) and exported['contentSha256'] == selected['saved']['contentSha256'])
            upload(page, second)
            page.evaluate('''()=>{YGOUIState.setFormatContext({...YGOUIState.getFormatContext(),asOfDate:'2026-11-16'});YGOUIState.sync();}''')
            check('changed_context_invalidates_pending_preview', page.locator('#ygoFormatPoolInstall').is_disabled() and not page.locator('#ygoFormatPoolPreview').inner_text() and state(page)['saved']['version'] == first['version'])
            active_context = state(page)['context']; upload(page, second); click_done(page, 'Install')
            second_saved = state(page); second_native = page.evaluate('async()=>await YGOUpdateStore.load("pools:tcg")')
            check('second_install_preserves_active_context_and_retains_history', second_saved['saved']['version'] == second['version'] and second_saved['context'] == active_context and second_native['previous']['version'] == first['version'] and second_saved['deck'] == before['deck'])
            click_done(page, 'Rollback'); rolled = state(page)
            check('rollback_restores_previous_pool_without_context_or_deck_change', rolled['saved']['version'] == first['version'] and rolled['context'] == active_context and rolled['deck'] == before['deck'])
            page.evaluate('()=>YGOUIState.saveSession()'); page.reload(wait_until='domcontentloaded'); ready(page); page.locator('#ygoFormatPools').evaluate('(element)=>element.open=true')
            open_analysis_tools(page)
            restored = state(page)
            check('reload_recovers_durable_pool_and_preserves_selected_context', restored['saved'] == rolled['saved'] and restored['deck'] == before['deck'] and restored['context'] == active_context)
            check('recovered_context_hash_is_checked_before_session_ready', page.evaluate('()=>YGOFormats.normalizePoolSnapshot(YGOUIState.getFormatContext().poolSnapshot,"tcg",YGOUIState.getFormatContext()).complete') is True)
            bad = json.loads(json.dumps(exported)); bad['snapshot']['ids'][0] = 999999999
            upload(page, bad, success=False)
            check('tampered_digest_rejected_without_mutation', 'huella' in page.locator('#ygoFormatPoolStatus').inner_text().lower() and state(page)['saved'] == restored['saved'] and state(page)['context'] == restored['context'] and state(page)['deck'] == before['deck'])
            upload(page, {**first, 'format': 'master'}, success=False)
            check('cross_format_pool_rejected', 'formato' in page.locator('#ygoFormatPoolStatus').inner_text().lower() and state(page)['saved'] == restored['saved'])
            upload(page, {**first, 'effectiveDate': '2026-11-17'}, success=False)
            check('pool_after_selected_context_date_rejected', 'fecha' in page.locator('#ygoFormatPoolStatus').inner_text().lower() and state(page)['context'] == restored['context'])
            upload(page, {**first, 'ids': [first['ids'][0], first['ids'][0]]}, success=False)
            check('duplicate_ids_rejected_without_losing_good_pool', state(page)['saved'] == restored['saved'] and state(page)['deck'] == before['deck'])
            upload(page, b' ' * (4 * 1024 * 1024 + 1), success=False)
            check('file_larger_than_four_mib_rejected_before_import', '4 MiB' in page.locator('#ygoFormatPoolStatus').inner_text() and state(page)['saved'] == restored['saved'])
            page.set_viewport_size({'width': 320, 'height': 760})
            reflow = page.locator('#ygoFormatPools').evaluate('''element=>({client:element.clientWidth,scroll:element.scrollWidth,right:element.getBoundingClientRect().right,viewport:innerWidth})''')
            check('pool_panel_reflows_at_320_css_pixels', reflow['scroll'] <= reflow['client'] + 1 and reflow['right'] <= reflow['viewport'] + 1, reflow)
            page.set_viewport_size({'width': 1440, 'height': 1000})
            import_deck(page, dl); dl_before = state(page)
            dl_pool = {**first, 'format': 'duelLinksSpeed', 'version': 'SYNTHETIC-DL-fixture', 'ids': first['ids'] + [skill]}
            upload(page, dl_pool); click_done(page, 'Install'); click_done(page, 'Use')
            dl_after = state(page)
            check('digital_pool_selection_preserves_independent_skill_and_zones', dl_after['deck'] == dl_before['deck'] and dl_after['deck']['skills'] == [{'id': skill, 'qty': 1}] and dl_after['context']['poolSnapshot']['format'] == 'duelLinksSpeed')
            check('format_pool_slots_do_not_overwrite_each_other', dl_after['saved'] == restored['saved'] and page.evaluate('()=>YGOFormatPools.get("duelLinksSpeed").version') == dl_pool['version'])
            import_deck(page, {**tcg, 'name': 'SYNTHETIC corrupt-slot recovery', 'formatContext': restored['context']})
            corruption_before = state(page); page.evaluate('()=>YGOUIState.saveSession()')
            page.evaluate('''()=>new Promise((resolve,reject)=>{const request=indexedDB.open('YGO_RUNTIME_UPDATES_V1',1);request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('channels','readwrite'),store=tx.objectStore('channels'),read=store.get('pools:tcg');read.onsuccess=()=>{const record=read.result;record.current.sha256='0'.repeat(64);store.put(record);};tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>{db.close();reject(tx.error)};};})''')
            page.reload(wait_until='domcontentloaded'); ready(page); page.locator('#ygoFormatPools').evaluate('(element)=>element.open=true')
            open_analysis_tools(page)
            corrupted = state(page)
            check('corrupt_current_is_diagnosed_without_autoactivation', corrupted['saved'] is None and corrupted['context'] == corruption_before['context'] and corrupted['deck'] == corruption_before['deck'] and any(row.get('format') == 'tcg' and row.get('slot') == 'current' for row in corrupted['status']['issues']))
            check('valid_previous_pool_remains_recoverable_after_current_corruption', page.locator('#ygoFormatPoolRollback').is_enabled())
            click_done(page, 'Rollback')
            recovered = state(page)
            check('explicit_recovery_from_valid_previous_preserves_context_and_cards', recovered['saved']['version'] == second['version'] and recovered['context'] == corruption_before['context'] and recovered['deck'] == corruption_before['deck'])
            click_done(page, 'Use')
            check('recovered_pool_requires_explicit_context_selection', state(page)['context']['poolSnapshot']['version'] == second['version'] and state(page)['deck'] == before['deck'])
            oldest_selected = state(page)['context']
            third = {**first, 'version': 'SYNTHETIC-fixture-C'}
            fourth = {**first, 'version': 'SYNTHETIC-fixture-D'}
            upload(page, third); click_done(page, 'Install'); upload(page, fourth); click_done(page, 'Install')
            slot_pair = page.evaluate('async()=>await YGOUpdateStore.load("pools:tcg")')
            check('new_installs_can_outlive_history_of_selected_pool_without_replacing_it', slot_pair['current']['version'] == fourth['version'] and slot_pair['previous']['version'] == third['version'] and state(page)['context'] == oldest_selected)
            page.evaluate('()=>YGOUIState.saveSession()'); page.reload(wait_until='domcontentloaded'); ready(page)
            open_analysis_tools(page)
            old_restored = state(page)
            complete = page.evaluate('()=>YGOFormats.normalizePoolSnapshot(YGOUIState.getFormatContext().poolSnapshot,"tcg",YGOUIState.getFormatContext()).complete')
            check('reload_rehashes_selected_pool_even_when_no_longer_in_durable_history', old_restored['saved']['version'] == fourth['version'] and old_restored['context'] == oldest_selected and old_restored['deck'] == before['deck'] and complete)
            rejected = page.evaluate('''async()=>{const before=YGOFormatEditor.export(),saved=YGOFormatPools.get('tcg'),bad=structuredClone(before);bad.name='TAMPERED sealed-pool import';bad.formatContext.poolSnapshot.ids[0]=999999999;let error=null;try{await YGOFormatEditor.import(bad)}catch(e){error=String(e.message||e)}return{error,deckPreserved:JSON.stringify(before)===JSON.stringify(YGOFormatEditor.export()),savedPreserved:JSON.stringify(saved)===JSON.stringify(YGOFormatPools.get('tcg'))};}''')
            check('deck_with_tampered_sealed_pool_is_rejected_before_any_mutation', bool(rejected['error']) and rejected['deckPreserved'] and rejected['savedPreserved'], rejected)
            shared_rejections = page.evaluate('''async()=>{const before=JSON.stringify(YGOFormatEditor.export()),score=JSON.stringify(YGOUIState.getEvaluation()),saved=JSON.stringify(YGOFormatPools.get('tcg')),cases=[];for(const claim of [null,'','not-a-digest','0'.repeat(64),'MODIFIED_IDS']){const bad=YGOExports.compact();bad.name='SYNTHETIC rejected corrupted share';if(claim==='MODIFIED_IDS')bad.formatContext.poolSnapshot.ids[0]=999999999;else bad.formatContext.poolSnapshot.contentSha256=claim;let error=null;try{await YGOExports.importShared(YGOExports.decode(YGOExports.encode(bad)))}catch(e){error=String(e.message||e)}cases.push({claim,error,deckAndContextPreserved:before===JSON.stringify(YGOFormatEditor.export()),scorePreserved:score===JSON.stringify(YGOUIState.getEvaluation()),savedPoolPreserved:saved===JSON.stringify(YGOFormatPools.get('tcg'))});}return cases;}''')
            check('shared_tcg_decks_reject_null_malformed_and_altered_pool_hashes_atomically', len(shared_rejections) == 5 and all(row['error'] and row['deckAndContextPreserved'] and row['scorePreserved'] and row['savedPoolPreserved'] for row in shared_rejections), shared_rejections)
            valid_shared = page.evaluate('''async()=>{const before=YGOFormatEditor.export(),shared=YGOExports.compact();shared.name='SYNTHETIC valid sealed-pool share';const adapterBefore=YGOUIState.needsFormatAdapter(shared),result=await YGOExports.importShared(YGOExports.decode(YGOExports.encode(shared)));YGOUIState.sync();return{result,before,after:YGOFormatEditor.export(),adapterBefore,adapterAfter:YGOUIState.needsFormatAdapter(YGOFormatEditor.export()),scoreAuthority:document.documentElement.dataset.scoreAuthority,scoreCertified:document.documentElement.dataset.scoreCertified,scope:YGO_BUILD_MANIFEST.scope};}''')
            check('valid_sealed_tcg_share_preserves_exact_cards_and_context', valid_shared['result']['pass'] is True and valid_shared['after']['deckState'] == valid_shared['before']['deckState'] and valid_shared['after']['formatContext'] == valid_shared['before']['formatContext'] and valid_shared['after']['name'] == 'SYNTHETIC valid sealed-pool share')
            check('sealed_tcg_share_keeps_tcg_scoring_scope_and_provisional_authority', valid_shared['adapterBefore'] is False and valid_shared['adapterAfter'] is False and valid_shared['scoreAuthority'] != 'FORMATO_SIN_PUNTUACION_VALIDADA' and valid_shared['scoreCertified'] != '1' and valid_shared['scope']['ranking'] == 'STRUCTURAL_PROVISIONAL', valid_shared)
            raw_before = state(page); raw_context = json.loads(json.dumps(raw_before['context'])); raw_context['poolSnapshot']['ids'][0] = 999999999
            page.locator('#ygoStableRelease input[data-input="format"]').set_input_files({'name': 'synthetic-corrupt-raw-context.json', 'mimeType': 'application/json', 'buffer': json.dumps(raw_context).encode()})
            page.wait_for_function('document.querySelector("#ygoStableRelease [data-stable-message]").textContent.startsWith("Archivo rechazado:")')
            check('raw_context_upload_rejects_tampered_seal_before_changes', state(page)['context'] == raw_before['context'] and state(page)['deck'] == raw_before['deck'] and state(page)['saved'] == raw_before['saved'])
            page.locator('#ygoStableRelease input[data-input="format"]').set_input_files({'name': 'synthetic-valid-raw-context.json', 'mimeType': 'application/json', 'buffer': json.dumps(raw_before['context']).encode()})
            page.wait_for_function('document.querySelector("#ygoStableRelease [data-stable-message]").textContent.startsWith("Contexto cargado para tcg")')
            check('valid_raw_context_upload_verifies_seal_and_preserves_cards', state(page)['context'] == raw_before['context'] and state(page)['deck'] == raw_before['deck'] and page.evaluate('()=>YGOFormats.normalizePoolSnapshot(YGOUIState.getFormatContext().poolSnapshot,"tcg",YGOUIState.getFormatContext()).complete') is True)
            oversized_share = page.evaluate('''async()=>{const prior=YGOUIState.getFormatContext(),large={format:'tcg',version:'SYNTHETIC oversized share fixture',effectiveDate:'2026-01-01',source:'https://example.org/synthetic-oversized-share-pool',complete:true,ids:Array.from({length:40000},(_,i)=>2000000+i)},checked=await YGOFormatPools.preview(large,{format:'tcg',context:prior});if(!checked.pass)throw Error(checked.status);try{YGOUIState.setFormatContext({...prior,poolSnapshot:{...large,contentSha256:checked.summary.contentSha256}});const before=JSON.stringify(YGOFormatEditor.export()),url=location.href,encodedLength=YGOExports.encode(YGOExports.compact()).length,result=await YGOExports.share();return{result,encodedLength,message:document.getElementById('toast').textContent,urlPreserved:location.href===url,deckAndContextPreserved:before===JSON.stringify(YGOFormatEditor.export())};}finally{YGOUIState.setFormatContext(prior);YGOUIState.sync();}}''')
            check('oversized_shared_fragment_is_rejected_before_url_or_deck_changes', oversized_share['encodedLength'] > 300000 and oversized_share['result'] is None and 'Exporta la baraja en JSON' in oversized_share['message'] and oversized_share['urlPreserved'] and oversized_share['deckAndContextPreserved'], oversized_share)
            check('no_uncaught_page_errors', not errors, errors)
        except Exception as error:
            check('browser_workflow_completed', False, str(error))
            details['lastPoolStatus'] = page.locator('#ygoFormatPoolStatus').inner_text() if page.locator('#ygoFormatPoolStatus').count() else None
            details['pageErrors'] = errors
        finally:
            browser.close()
    return {'schema': 'ygo-revision26-browser-validation/v1', 'pass': all(row['pass'] for row in checks),
            'buildId': build['buildId'], 'htmlSha256': build['htmlSha256'], 'artifactMode': 'DELIVERED_BYTES',
            'checks': checks, 'details': details, 'fixtureAuthority': 'SYNTHETIC_TRANSPORT_FIXTURES_ONLY',
            'limitations': ['No real format availability or official pool publication is authenticated.',
                            'Headless HTTP Chromium checks do not constitute assistive-technology or physical-device evidence.']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(); parser.add_argument('--url'); parser.add_argument('--output', type=Path, default=ROOT / 'tests/format-pools-results.json'); args = parser.parse_args()
    server = None
    try:
        url = args.url
        if not url:
            server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT / 'dist')))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
        started = time.monotonic(); result = run(url); result['elapsedSeconds'] = round(time.monotonic() - started, 2)
        args.output.parent.mkdir(parents=True, exist_ok=True); args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2))
        print(json.dumps({'pass': result['pass'], 'checks': len(result['checks']), 'failed': [row['name'] for row in result['checks'] if not row['pass']], 'seconds': result['elapsedSeconds']}))
        raise SystemExit(0 if result['pass'] else 1)
    finally:
        if server:
            server.shutdown(); server.server_close()

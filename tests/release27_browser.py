#!/usr/bin/env python3
"""R27 delivered-byte GUI witnesses, using native IndexedDB and downloads.

The original-base backup below is an explicitly synthetic transport fixture.
It exercises the documented R26 -> R27 compatibility rule; it is not an
observed user's backup, an official card source or a physical-device test.
The runtime fixtures retain pinned source receipts as declared backup metadata;
their synthetic added ID does not claim actual inclusion in those source bytes.
Application mutations use rendered controls. API calls only inspect state.
"""
import argparse
import copy
import hashlib
import json
import os
from pathlib import Path
import shutil
import time

from playwright.sync_api import sync_playwright
from browser_offline import new_offline_page
from release5_browser import ready
from ui_tools import open_analysis_tools

ROOT = Path(__file__).resolve().parents[1]
ORIGINAL_HASH = 'cc265022039bba09fc31e8e3a48afb0030e5a81cab0c30c386843fcd75e1cba6'
ORIGINAL_RUNTIME_HASH = '34374aa25cc8be0ac7d4027d7182704b0b5439db721621d74fb83cb60811f15f'


def encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()


def signed(value):
    body = copy.deepcopy(value)
    body.pop('integrity', None)
    return {**body, 'integrity': {'algorithm': 'SHA-256', 'encoding': 'JSON.stringify/UTF-8',
                                 'sha256': hashlib.sha256(encoded(body)).hexdigest()}}


def runtime_fixture(rows, base_manifest):
    manifest = copy.deepcopy(base_manifest)
    source_commit = manifest['sourceCommit']
    families, aliases = {}, {}
    for row in rows:
        families[row[6]] = families.get(row[6], 0) + 1
        if isinstance(row[13], int) and row[13] > 0:
            aliases[str(row[0])] = row[13]
    unknown = [row[0] for row in rows if row[3] & 1 and any(row[i] is None for i in [8, 9])]
    manifest.update({'hashEncoding': 'JSON.stringify/UTF-8', 'sourceVersion': source_commit,
                     'retrievalMode': 'IMMUTABLE_COMMIT', 'cardCount': len(rows),
                     'cardsSha256': hashlib.sha256(encoded(rows)).hexdigest(), 'sourceFamilies': families,
                     'aliases': {key: aliases[key] for key in sorted(aliases, key=int)},
                     'unknownMonsterIds': unknown, 'unknownMonsterCount': len(unknown),
                     'matchedSourceCount': len(rows) - len(manifest['unmatchedLegacyRows'])})
    return {'schema': 'ygo-runtime-catalogue/v1', 'hashEncoding': 'JSON.stringify/UTF-8',
            'sourceCommit': source_commit, 'sourceVersion': source_commit,
            'retrievalMode': 'IMMUTABLE_COMMIT', 'verification': {'rounds': 1},
            'checkedAt': '2026-12-02T12:00:00.000Z', 'rows': copy.deepcopy(rows), 'manifest': manifest}


def run(url=None, evidence_dir=None):
    build = json.loads((ROOT / 'dist/build-manifest.json').read_text())
    expected = json.loads((ROOT / 'manifest.json').read_text())['revision']
    assert build['revision'] == expected
    artifact = ROOT / build['output']
    document = artifact.read_bytes()
    digest = hashlib.sha256(document).hexdigest()
    assert digest == build['htmlSha256']
    evidence_dir = evidence_dir or ROOT / 'tests'
    evidence_dir.mkdir(parents=True, exist_ok=True)
    target = url or 'https://ygo-release27.test/Analizador_YuGiOh.html'
    checks, details, errors, blocked, exports = [], {}, [], [], []

    def check(name, passed, detail=None):
        checks.append({'name': name, 'pass': bool(passed)})
        if detail is not None:
            details[name] = detail
        print(name, 'PASS' if passed else 'FAIL', flush=True)

    def settled(page):
        ready(page)
        return page.evaluate('''async()=>{
          await YGODataQuality.ready;await YGOLegacyMappingEvidence.ready;
          await YGOLegacyIdentityDecisions.ready;await YGORushLegendEvidence.ready;
          await YGOUpdates.ready;await YGOUpdateStore.ready;
          return{q:YGODataQuality.report(),identity:YGOLegacyIdentityDecisions.report(),
            legend:YGORushLegendEvidence.report(),stats:YGODataCatalog.historicalStatisticsStatus(),
            storage:YGOUpdateStore.status()};}''')

    def unchanged(page):
        return page.evaluate('''async()=>{
          const bytes=new TextEncoder().encode(JSON.stringify(YGODataCatalog.rawRows()));
          const result=await crypto.subtle.digest('SHA-256',bytes);
          return{deck:JSON.stringify(deckState),rowsSha256:Array.from(new Uint8Array(result),
            x=>x.toString(16).padStart(2,'0')).join(''),ledger:JSON.stringify(YGODataQuality.reviewLedger())};}''')

    def download(page, control, name):
        with page.expect_download() as pending:
            page.locator(control).click()
        data = json.loads(Path(pending.value.path()).read_text())
        path = evidence_dir / name
        path.write_bytes(encoded(data) + b'\n')
        exports.append(str(path))
        return data

    def import_backup(page, value):
        page.locator('#ygoUpdatesImport').set_input_files(
            {'name': 'synthetic-r26-base-reference.json', 'mimeType': 'application/json', 'buffer': encoded(value)})
        page.wait_for_function('''()=>document.getElementById('ygoUpdatesImport').value===''
          &&!YGOUpdates.isBusy&&!YGOUpdates.isPublishing''', timeout=60000)

    def durable_state(page):
        return page.evaluate('''async()=>{
          const c=await YGOUpdateStore.load('catalogue'),s=await YGOUpdateStore.load('settings');
          const sha=async value=>{const bytes=new TextEncoder().encode(JSON.stringify(value));
            return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
              x=>x.toString(16).padStart(2,'0')).join('');};
          return{catalogue:{revision:c.revision,currentHash:c.current?.manifest.cardsSha256,
            currentPayloadSha256:await sha(c.current),previousPayloadSha256:await sha(c.previous),
            metadataSha256:await sha(c.meta),issues:c.issues},settings:s};}''')

    with sync_playwright() as runtime:
        executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        browser = runtime.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'])
        context = browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)

        def deliver(route):
            if route.request.url == target:
                route.fulfill(status=200, content_type='text/html; charset=utf-8', body=document)
            else:
                blocked.append(route.request.url)
                route.abort()

        context.route('**/*', deliver)
        page = new_offline_page(context)
        page.on('pageerror', lambda error: errors.append(str(error)))
        response = page.goto(target, wait_until='domcontentloaded')
        open_analysis_tools(page)
        current = settled(page)
        check('exact_current_html_runs_offline_without_source_injection', response is not None
              and hashlib.sha256(response.body()).hexdigest() == digest
              and page.evaluate('()=>!navigator.onLine&&YGO_BUILD_MANIFEST.buildId') == build['buildId'])
        check('native_indexeddb_is_available_for_restore_witness', current['storage']['available'] is True)
        stats, q, identity, legend = (current[k] for k in ['stats', 'q', 'identity', 'legend'])
        check('forty_eight_exact_id_statistic_reviews_apply_144_fields', stats['recordCount'] == 48
              and stats['currentlyApplied'] == 48 and stats['patchedFieldCount'] == 144)
        check('three_conflicting_or_type_mismatched_ids_remain_unknown', q['counts']['unknownMonsterStats'] == 3
              and sorted(row['id'] for row in q['unknownMonsterStats']) == [100000620, 101111010, 101111011])
        check('active_quality_inventory_retains98_unresolved_ids_and32_proposals', q['counts']['unresolvedIdentities'] == 98
              and q['counts']['migrationProposals'] == 32 and q['counts']['incidentEntries'] == 133)
        provenance = page.evaluate('''()=>YGO_CATALOG_MANIFEST.historicalStatistics.records.map(row=>{
          const c=YGODataCatalog.rulesCard(row.id),e=YGODataCatalog.historicalStatisticsEvidence(row.id);
          return{known:c.statsKnown,source:c.technicalSourceMatched,certified:c.metadataVerified,
            profile:YGODataCatalog.profileCompatible(row.id),pool:YGODataCatalog.poolEvidence(c,'tcg').eligible,
            applied:e.applied,promoted:e.sourceMatchingPromoted,official:e.officialIdentityCertified,
            sourceBytesRecheckedInBrowser:e.sourceBytesRecheckedInBrowser};})''')
        check('historical_statistics_do_not_promote_source_identity_effects_or_availability', len(provenance) == 48
              and all(row == {'known': True, 'source': False, 'certified': False, 'profile': False, 'pool': None,
                              'applied': True, 'promoted': False, 'official': False,
                              'sourceBytesRecheckedInBrowser': False} for row in provenance))
        baseline = page.evaluate('''()=>{const b=YGODataCatalog.historicalBaselineSnapshot();return{
          raw:b.catalogueSha256,runtime:b.baselineRuntimeSha256,encoding:b.runtimeHashEncoding,
          unknown:b.rows.filter(r=>(r[3]&1)&&[r[8],r[9],r[10]].some(v=>v===null)).length};}''')
        check('original51_incidents_and_distinct_raw_runtime_hashes_are_preserved', baseline == {
            'raw': ORIGINAL_HASH, 'runtime': ORIGINAL_RUNTIME_HASH, 'encoding': 'JSON.stringify/UTF-8', 'unknown': 51})
        check('automated_identity_review_documents98_cases_and32_unselected_proposals', identity['pass'] is True
              and identity['reviewComplete'] is True and len(identity['identities']) == 98 and len(identity['proposals']) == 32
              and identity['counts']['sourceIdentitiesResolved'] == identity['counts']['migrationSelections'] == 0)
        check('identity_review_never_claims_human_or_official_approval', identity['author']['humanReviewer'] is False
              and identity['humanApprovalClaimed'] is False and identity['officialIdentityCertified'] is False
              and identity['migrationApplied'] is False and identity['statisticsTransferred'] is False
              and identity['scoreRemainsProvisional'] is True and identity['criteriaClosed'] == [])
        summary = page.locator('#ygoIdentityDecisionSummary').inner_text()
        check('visible_summary_distinguishes_reviewed_cases_from_unresolved_sources', '98 de 98' in summary
              and '32 de 32' in summary and '98 fuentes heredadas siguen sin resolver' in summary)
        before = unchanged(page)
        panel = page.locator('#ygoLegacyIdentityDecisions details')
        panel.locator(':scope > summary').click()
        first = page.locator('#ygoIdentityDecisionRows tr td:first-child').all_text_contents()
        check('first_identity_page_exposes20_rows_with_disabled_previous_reason', len(first) == 20
              and page.locator('#ygoIdentityDecisionPrev').is_disabled()
              and page.locator('#ygoIdentityDecisionPrevReason').inner_text() != '')
        page.locator('#ygoIdentityDecisionNext').click()
        second = page.locator('#ygoIdentityDecisionRows tr td:first-child').all_text_contents()
        check('pagination_advances_without_repeating_original_cases', len(second) == 20 and not set(first).intersection(second))
        page.locator('#ygoIdentityDecisionKind').select_option('proposals')
        page.locator('#ygoIdentityDecisionFilter').fill('511009215')
        candidate_text = page.locator('#ygoIdentityDecisionRows').inner_text()
        check('ambiguous_token_filter_keeps_both_candidates_without_selecting_one', page.locator('#ygoIdentityDecisionRows tr').count() == 1
              and all(value in candidate_text for value in ['511009215', '21770261', '79387393', 'ninguno seleccionado', 'no se elige ninguno']))
        check('filtered_single_page_disables_next_with_an_explanation', page.locator('#ygoIdentityDecisionNext').is_disabled()
              and page.locator('#ygoIdentityDecisionNextReason').inner_text() != '')
        page.locator('#ygoIdentityDecisionFilter').focus()
        page.keyboard.press('Tab')
        check('identity_controls_are_keyboard_focusable_and_table_has_headers', page.evaluate('document.activeElement.id') == 'ygoIdentityDecisionKind'
              and page.locator('#ygoLegacyIdentityDecisions th[scope="col"]').count() == 4
              and page.locator('#ygoLegacyIdentityDecisions [role="region"][tabindex="0"]').count() == 1)
        exported = download(page, '#ygoIdentityDecisionExport', 'release27-identity-export.json')
        check('downloaded_identity_json_contains_the_complete_recomputed_review', exported == identity)
        check('filter_pagination_and_export_preserve_deck_catalogue_and_user_notes', unchanged(page) == before)
        check('rush_snapshot_checks1200_exact_rows_and43_legend_flags', legend['pass'] is True
              and legend['rowsReviewed'] == 1200 and legend['legendCardsReviewed'] == 43
              and len(legend['legendIds']) == 43 and legend['sourceDocumentsHashesVerified'] is True)
        check('rush_legend_limits_have_explicit_technical_scope_and_no_invented_date', legend['limits'] == {'monster': 1, 'spell': 1, 'trap': 1}
              and legend['effectiveDate'] is None and legend['effectiveDateVerified'] is False
              and legend['officialRuleCertified'] is False and legend['officialAvailabilityVerified'] is False)
        contexts = page.evaluate('''()=>{const id=YGORushLegendEvidence.report().legendIds[0];return{
          current:YGORushLegendEvidence.forCard(id,{format:'rush'}),
          historical:YGORushLegendEvidence.forCard(id,{format:'rush',historicalDate:'2020-01-01'}),
          digital:YGORushLegendEvidence.forCard(id,{format:'duelLinksRush'})};}''')
        check('exact_current_rush_legend_evidence_does_not_authenticate_historical_or_digital_contexts', contexts['current']['usable'] is True
              and contexts['current']['legend'] is True and contexts['historical']['usable'] is False
              and contexts['historical']['status'] == 'HISTORICAL_LEGEND_RULES_REQUIRED'
              and contexts['digital']['usable'] is False
              and contexts['digital']['status'] == 'LEGEND_TECHNICAL_SOURCE_NOT_APPLICABLE_TO_FORMAT')
        if page.locator('#ygoUpdatesAutomatic').is_checked():
            page.locator('#ygoUpdatesAutomatic').uncheck()
            page.wait_for_function('!YGOUpdates.status().automatic')
        backup = download(page, '#ygoUpdatesExport', 'release27-current-base-backup.json')
        check('current_backup_exports_explicit_embedded_base_without_a_fabricated_runtime', backup['catalogue'] is None
              and backup['baseCatalogueHash'] == build['catalogSha256'] and backup['settings'] == {'automatic': False})
        old = copy.deepcopy(backup)
        old['baseCatalogueHash'] = ORIGINAL_HASH
        old['application'] = {'buildId': '900b61991aa2ba6985a8f3aad571313f218ec4645f693b0e40f0c5784789873d',
                              'revision': '2026.11-stable.26'}
        import_backup(page, signed(old))
        restored = page.evaluate('''async()=>({last:YGOUpdates.status().last,stats:YGODataCatalog.historicalStatisticsStatus(),
          q:YGODataQuality.report().counts,stored:await YGOUpdateStore.load('catalogue')})''')
        check('rendered_backup_import_accepts_only_the_proven_previous_embedded_base', restored['last']['status'] == 'BACKUP_RESTORED'
              and restored['stats']['currentlyApplied'] == 48 and restored['q']['unknownMonsterStats'] == 3
              and restored['stored']['current'] is None and restored['stored']['revision'] >= 1)
        check('successful_original_base_import_has_visible_feedback', page.locator('#ygoUpdatesStatus').inner_text()
              == 'Copia de actualizaciones restaurada.')
        durable_before = page.evaluate('''async()=>({catalogue:await YGOUpdateStore.load('catalogue'),
          settings:await YGOUpdateStore.load('settings')})''')
        forged = copy.deepcopy(old)
        forged['baseCatalogueHash'] = '0' * 64
        import_backup(page, signed(forged))
        durable_after = page.evaluate('''async()=>({catalogue:await YGOUpdateStore.load('catalogue'),
          settings:await YGOUpdateStore.load('settings')})''')
        check('a_resigned_unknown_original_base_is_rejected_atomically', durable_after == durable_before
              and page.locator('#ygoUpdatesStatus').inner_text()
              == 'La copia requiere otra base de catálogo. Se conservan los datos activos.')
        source_fixture = page.evaluate('''()=>({original:JSON.stringify(YGODataCatalog.historicalBaselineSnapshot().rows),
          reviewed:JSON.stringify(YGODataCatalog.rawRows()),manifest:structuredClone(YGO_CATALOG_MANIFEST)})''')
        original_rows = json.loads(source_fixture['original'])
        reviewed_rows = json.loads(source_fixture['reviewed'])
        # Independent fixture canonicalization must agree before declaring the
        # backup compatible. This preserves the source/runtime hash distinction.
        check('backup_fixture_retains_the_pinned_browser_canonical_baseline', hashlib.sha256(encoded(original_rows)).hexdigest()
              == ORIGINAL_RUNTIME_HASH and encoded(original_rows).decode() == source_fixture['original'])
        original_manifest = copy.deepcopy(source_fixture['manifest'])
        original_manifest.pop('historicalStatistics')
        old_runtime = copy.deepcopy(old)
        old_runtime['catalogue'] = runtime_fixture(original_rows, original_manifest)
        import_backup(page, signed(old_runtime))
        old_state = page.evaluate('''async()=>{const c=await YGOUpdateStore.load('catalogue');return{
          stats:YGODataCatalog.historicalStatisticsStatus(),q:YGODataQuality.report().counts,
          currentHash:c.current?.manifest.cardsSha256,last:YGOUpdates.status().last};}''')
        check('a_real_native_old_runtime_restore_keeps51_unknown_without_silent_statistics_upgrade',
              old_state['last']['status'] == 'BACKUP_RESTORED' and old_state['stats']['currentlyApplied'] == 0
              and old_state['q']['unknownMonsterStats'] == 51
              and old_state['currentHash'] == ORIGINAL_RUNTIME_HASH, old_state)
        new_id = 99999991
        assert new_id not in {row[0] for row in reviewed_rows}
        extra = copy.deepcopy(next(row for row in reviewed_rows if row[6] == 'cards.cdb' and row[3] == 17))
        extra[0], extra[1], extra[13] = new_id, 'SYNTHETIC R27 BACKUP RETAINED NORMAL', 0
        new_rows = reviewed_rows + [extra]
        new_runtime = copy.deepcopy(backup)
        new_runtime['catalogue'] = runtime_fixture(new_rows, source_fixture['manifest'])
        # Both pages share real IndexedDB. Open the second one before the new
        # identity is installed, so its in-memory catalogue genuinely is stale.
        stale_page = new_offline_page(context)
        stale_page.on('pageerror', lambda error: errors.append('stale-tab: ' + str(error)))
        stale_page.goto(target, wait_until='domcontentloaded')
        open_analysis_tools(stale_page)
        stale_initial = settled(stale_page)
        check('a_second_real_tab_loads_the_old_durable_runtime_before_the_new_identity_exists',
              stale_initial['q']['buildId'] == build['buildId']
              and stale_initial['storage']['available'] is True
              and stale_initial['q']['counts']['unknownMonsterStats'] == 51
              and stale_initial['stats']['currentlyApplied'] == 0
              and stale_page.evaluate('()=>YGODataCatalog.status().cardsSha256') == ORIGINAL_RUNTIME_HASH
              and stale_page.evaluate('()=>!!YGODataCatalog.rulesCard(99999991)') is False)
        import_backup(page, signed(new_runtime))
        new_state = page.evaluate('''async()=>{const c=await YGOUpdateStore.load('catalogue');return{
          last:YGOUpdates.status().last,revision:c.revision,hash:c.current?.manifest.cardsSha256,
          added:YGODataCatalog.rulesCard(99999991)?.name,stats:YGODataCatalog.historicalStatisticsStatus()};}''')
        check('a_reviewed_runtime_fixture_can_fill_the48_exact_old_rows_while_retaining_a_new_primary_id',
              new_state['last']['status'] == 'BACKUP_RESTORED' and new_state['stats']['currentlyApplied'] == 48
              and new_state['added'] == 'SYNTHETIC R27 BACKUP RETAINED NORMAL'
              and new_state['hash'] == new_runtime['catalogue']['manifest']['cardsSha256'], new_state)
        durable_before_stale_import = durable_state(page)
        stale_context = stale_page.evaluate('''async()=>({memoryHash:YGODataCatalog.status().cardsSha256,
          memoryContainsNewId:!!YGODataCatalog.rulesCard(99999991),
          durableHash:(await YGOUpdateStore.load('catalogue')).current.manifest.cardsSha256})''')
        check('the_second_tab_is_stale_while_shared_native_indexeddb_contains_the_new_identity',
              stale_context['memoryHash'] == ORIGINAL_RUNTIME_HASH
              and stale_context['memoryContainsNewId'] is False
              and stale_context['durableHash'] == new_state['hash'], stale_context)
        import_backup(stale_page, signed(old_runtime))
        stale_result = stale_page.evaluate('''()=>({last:YGOUpdates.status().last,
          hash:YGODataCatalog.status().cardsSha256,added:YGODataCatalog.rulesCard(99999991)?.name,
          stats:YGODataCatalog.historicalStatisticsStatus(),text:document.getElementById('ygoUpdatesStatus').textContent})''')
        durable_after_stale_import = durable_state(page)
        check('stale_tab_backup_conflict_recovers_the_new_catalogue_without_any_durable_write',
              stale_result['last']['pass'] is False
              and stale_result['last']['status'] == 'BACKUP_RECOVERY_CONFLICT'
              and stale_result['last']['error'] == 'BACKUP_RECOVERY_CONFLICT'
              and stale_result['last']['operationError'] == 'UPDATE_STORAGE_STALE_CONTEXT'
              and stale_result['last']['recoveryConflict'] is True
              and stale_result['last']['recoveredCurrent'] is True
              and stale_result['last']['previousPreserved'] is True
              and stale_result['hash'] == new_state['hash'] and stale_result['added'] == new_state['added']
              and stale_result['stats']['currentlyApplied'] == 48
              and durable_after_stale_import == durable_before_stale_import, stale_result)
        check('the_stale_tab_explains_the_conflict_and_main_tab_retains_its_new_identity',
              stale_result['text'] == 'Otra pestaña guardó cambios. Se han recargado los datos guardados y se ha detenido esta restauración.'
              and page.evaluate('()=>YGODataCatalog.rulesCard(99999991)?.name') == new_state['added'])
        stale_page.close()
        import_backup(page, signed(old_runtime))
        guard_state = page.evaluate('''async()=>{const c=await YGOUpdateStore.load('catalogue');return{
          revision:c.revision,hash:c.current?.manifest.cardsSha256,
          added:YGODataCatalog.rulesCard(99999991)?.name,stats:YGODataCatalog.historicalStatisticsStatus()};}''')
        check('old_runtime_compatibility_never_drops_a_newer_active_identity',
              guard_state['revision'] == new_state['revision'] and guard_state['hash'] == new_state['hash']
              and guard_state['added'] == new_state['added'] and guard_state['stats']['currentlyApplied'] == 48
              and page.locator('#ygoUpdatesStatus').inner_text()
              == 'El catálogo de la copia no supera la validación. Se conservan los datos activos.', guard_state)
        # The visible original-base import deliberately selects the embedded
        # catalogue again; this is an explicit user-facing restore operation.
        import_backup(page, signed(old))
        page.reload(wait_until='domcontentloaded')
        open_analysis_tools(page)
        after_reload = settled(page)
        check('reload_restores_native_preferences_without_losing_the48_reviewed_statistics', not page.locator('#ygoUpdatesAutomatic').is_checked()
              and after_reload['stats']['currentlyApplied'] == 48 and after_reload['q']['counts']['unknownMonsterStats'] == 3
              and after_reload['identity']['reviewComplete'] is True and after_reload['legend']['pass'] is True)
        page.set_viewport_size({'width': 390, 'height': 844})
        check('narrow_viewport_keeps_identity_controls_inside_the_document', page.evaluate('''()=>{
          const el=document.getElementById('ygoLegacyIdentityDecisions'),r=el.getBoundingClientRect();
          return r.left>=0&&r.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1;}'''))
        check('r27_gui_has_no_javascript_page_errors', not errors, errors)
        version = browser.version
        context.close()
        browser.close()
    check('r27_browser_verification_preserves_delivered_html_bytes', hashlib.sha256(artifact.read_bytes()).hexdigest() == digest)
    return {'schema': 'ygo-release27-browser/v1', 'pass': all(row['pass'] for row in checks),
            'buildId': build['buildId'], 'htmlSha256': digest, 'artifactMode': 'DELIVERED_BYTES',
            'sourceInjection': False, 'servedBytesSha256': digest,
            'browser': {'engine': 'chromium', 'engineVersion': version}, 'checks': checks, 'details': details,
            'externalRequestsBlocked': len(blocked), 'exports': exports,
            'limitations': ['Controlled offline transport and a synthetic original-base backup are not live-source or user-backup evidence.',
                            'Historical secondary statistics do not establish identity, card effects or official availability.',
                            'Automated identity review does not claim human decisions or authorize passcode substitution.',
                            'Technical Rush Legend flags do not certify dated rules, digital pools or the complete game.',
                            'Desktop Chromium viewport checks do not replace physical devices or assistive technology.']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/release27-browser-results.json')
    parser.add_argument('--evidence-dir', type=Path)
    args = parser.parse_args()
    started = time.monotonic()
    result = run(args.url, args.evidence_dir)
    result['elapsedSeconds'] = round(time.monotonic() - started, 2)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'pass': result['pass'], 'checks': len(result['checks']),
                      'failed': [row['name'] for row in result['checks'] if not row['pass']],
                      'artifactMode': result['artifactMode']}, ensure_ascii=False))
    raise SystemExit(0 if result['pass'] else 1)

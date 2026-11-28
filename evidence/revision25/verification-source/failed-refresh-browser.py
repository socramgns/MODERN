#!/usr/bin/env python3
"""Regression over the frozen delivered R25.2 bytes and the real update timer.

This script does not inject application modules, replace functions, change the
update policy, or call an update check manually. Every external browser request
is aborted. It observes a genuine automatic attempt over a physical UI fixture.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import shutil
import sys
import time

from playwright.sync_api import sync_playwright


CAPTURE = r'''()=>{
  const profile=BANLIST_PROFILES.tcg,rows=profile.data,updates=YGOUpdates.status();
  const keys=Object.keys(YGOFormats.policies);
  return{capturedAt:new Date().toISOString(),pageTimeMs:performance.now(),
    rawProfileJson:JSON.stringify(profile),rawProfileDataJson:JSON.stringify(rows),
    rawProfileDate:profile.date,rawProfileDateJson:JSON.stringify({date:profile.date}),
    restrictionRows:rows.length,restrictionRowsWithId:rows.filter(row=>row.id!==null&&row.id!==undefined).length,
    formatSnapshotsJson:JSON.stringify(Object.fromEntries(keys.map(key=>[key,YGOFormats.getSnapshot(key)]))),
    runtimeCatalogueJson:JSON.stringify(YGODataCatalog.runtimeSnapshot()),
    catalogueSha256:window.YGO_CATALOG_MANIFEST?.cardsSha256||null,
    lab:YGOAdvancedWorkbench.report(),updates,
    runtimeBuildId:YGO_BUILD_MANIFEST.buildId,runtimeRevision:YGO_BUILD_MANIFEST.revision};
}'''


def digest(value):
    return hashlib.sha256(value).hexdigest()


def json_digest(value):
    return digest(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode())


def compact(state):
    lab = state['lab']
    return {key:state.get(key) for key in ['capturedAt','pageTimeMs','rawProfileDate',
            'restrictionRows','restrictionRowsWithId','catalogueSha256','runtimeBuildId','runtimeRevision']} | {
        'rawProfileSha256':digest(state['rawProfileJson'].encode()),
        'rawProfileDataSha256':digest(state['rawProfileDataJson'].encode()),
        'formatSnapshotsSha256':digest(state['formatSnapshotsJson'].encode()),
        'runtimeCatalogueSha256':digest(state['runtimeCatalogueJson'].encode()),
        'labStatus':lab.get('status'),'labSha256':json_digest(lab),
        'scenarioActions':len((lab.get('scenario') or {}).get('actions', [])),
        'replayPass':(lab.get('scenario') or {}).get('replay', {}).get('pass'),
        'updatesBusy':state['updates']['busy'],'updatesPublishing':state['updates']['publishing'],
        'automatic':state['updates']['automatic'],'lastAutomaticResult':state['updates'].get('last')}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path('/workspace/MODERN'))
    parser.add_argument('--output-dir', type=Path)
    parser.add_argument('--summary-output', type=Path)
    parser.add_argument('--compiled-only', action='store_true',
        help='Validate frozen dist bytes while the root HTML copy is still an older delivery.')
    parser.add_argument('--expect-revision', default='2026.11-stable.25.2')
    parser.add_argument('--expect-html-sha256')
    parser.add_argument('--expect-build-id')
    parser.add_argument('--wait-ms', type=int, default=45000)
    args = parser.parse_args()
    root = args.repo.resolve()
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    out = args.output_dir or Path(__file__).resolve().parent / ('failed-refresh-' + stamp + '-' + str(time.time_ns() % 1000000000))
    out.mkdir(parents=True, exist_ok=False)
    if args.summary_output:
        assert not args.summary_output.exists(), 'The requested summary already exists; refusing to overwrite it'
    started = time.monotonic()
    checks, errors, blocked, full_states = [], [], [], {}
    result = {'schema':'ygo-failed-refresh-browser-regression/v1','pass':False,
        'artifactMode':'DELIVERED_BYTES','sourceInjection':False,'functionMonkeypatch':False,
        'artifactStage':'FROZEN_COMPILED_CANDIDATE' if args.compiled_only else 'COMPILED_AND_ROOT_DELIVERY',
        'manualUpdateCheckCalled':False,'updateSettingsChanged':False,
        'automaticTimerScope':'Unmodified application default: real automatic check after its initial delay.',
        'externalTransport':'All browser requests except the exact delivered HTML URL are aborted.',
        'physicalDeviceTested':False,'officialSourcesVerified':False,
        'limitations':['Headless Chromium with an emulated mobile viewport; no physical device or assistive technology was tested.',
            'Blocked requests emulate unavailable transports. No external source content was downloaded or verified.',
            'This regression does not establish official list validity, current remote availability, or competitive calibration.'],
        'outputDirectory':str(out),'checks':checks}

    def check(name, value, detail=None):
        checks.append({'name':name,'pass':bool(value),**({'detail':detail} if detail is not None else {})})
        print(name + (' PASS' if value else ' FAIL'), flush=True)
        if not value:
            raise AssertionError(name)

    try:
        manifest_path = root / 'dist/build-manifest.json'
        manifest_bytes = manifest_path.read_bytes()
        build = json.loads(manifest_bytes)
        artifact = root / build['output']
        body = artifact.read_bytes()
        html_hash = digest(body)
        root_artifact = root / 'Analizador_YuGiOh.html'
        root_bytes_before = root_artifact.read_bytes()
        result.update({'revision':build.get('revision'),'buildId':build['buildId'],'htmlSha256':html_hash,
            'htmlBytes':len(body),'manifestSha256':digest(manifest_bytes),
            'artifactPath':str(artifact),'rootArtifactPath':str(root_artifact),
            'rootHtmlSha256Before':digest(root_bytes_before),'rootHtmlMatchesCandidateAtStart':root_bytes_before == body,
            'scriptSha256':digest(Path(__file__).read_bytes()),
            'playwrightVersion':importlib.metadata.version('playwright')})
        check('compiled_revision_matches_the_frozen_target', build.get('revision') == args.expect_revision)
        check('delivered_html_matches_its_manifest', html_hash == build['htmlSha256'])
        if not args.compiled_only:
            check('root_html_equals_the_compiled_deliverable', root_bytes_before == body)
        if args.expect_html_sha256:
            check('html_matches_the_explicit_freeze_hash', html_hash == args.expect_html_sha256)
        if args.expect_build_id:
            check('build_matches_the_explicit_freeze_identity', build['buildId'] == args.expect_build_id)
        check('playwright_uses_the_reviewed_version', result['playwrightVersion'] == '1.62.0')
        sys.path.insert(0, str(root / 'tests'))
        from release5_browser import ready, load_example
        from expanded_examples_browser import execute_step
        result['uiFixtureHelperSha256'] = {name:digest((root/'tests'/name).read_bytes())
            for name in ['release5_browser.py','expanded_examples_browser.py']}
        target = 'https://ygo-failed-refresh-delivery.test/Analizador_YuGiOh.html'
        executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
        assert executable, 'Chromium executable is unavailable'
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'])
            result['browser'] = {'engine':'chromium','version':browser.version,'executablePath':executable,
                'emulatedDevice':'Pixel 7','viewport':{'width':390,'height':844}}
            context = browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2,
                is_mobile=True, has_touch=True, user_agent=pw.devices['Pixel 7']['user_agent'])

            def deliver(route):
                request = route.request
                if request.url == target:
                    route.fulfill(status=200, content_type='text/html; charset=utf-8', body=body)
                else:
                    blocked.append({'url':request.url,'method':request.method,'resourceType':request.resource_type,
                        'elapsedSeconds':round(time.monotonic()-started,3)})
                    route.abort()

            context.route('**/*', deliver)
            page = context.new_page()
            page.on('pageerror', lambda error:errors.append(str(error)))
            try:
                response = page.goto(target, wait_until='domcontentloaded')
                ready(page)
                page.evaluate('''async()=>{await YGOUpdates.ready;await YGOFormats.ready;
                  if(window.YGOFormatEditor?.ready)await YGOFormatEditor.ready;}''')
                check('browser_received_the_exact_compiled_html', response is not None and digest(response.body()) == html_hash)
                settings = page.evaluate('()=>({status:YGOUpdates.status(),policy:window.YGO_UPDATE_POLICY||null})')
                result['initialUpdatePolicy'] = settings
                check('default_automatic_updates_are_enabled', settings['status']['automatic'] is True)
                check('initial_timer_has_not_already_completed', settings['status'].get('last') is None
                    and not settings['status']['busy'] and not settings['status']['publishing'])
                load_example(page, 'invoked')
                execute_step(page, 'NORMAL_SUMMON', sourceCard=86120751)
                execute_step(page, 'ALEISTER_SEARCH')
                before = page.evaluate(CAPTURE)
                full_states['before'] = before
                result['before'] = compact(before)
                check('physical_fixture_starts_with_a_current_verified_two_step_replay',
                    before['lab']['status'] == 'CURRENT_CONTEXT' and before['lab'].get('current') is not None
                    and len(before['lab']['scenario']['actions']) == 2
                    and before['lab']['scenario']['replay']['pass'] is True
                    and before['lab']['competitiveScore'] is None)
                check('raw_tcg_profile_contains_identified_restrictions',
                    before['restrictionRows'] > 0 and before['restrictionRowsWithId'] > 0)
                check('before_state_precedes_the_real_automatic_attempt', not before['updates']['busy']
                    and not before['updates']['publishing'] and before['updates'].get('last') is None)
                page.locator('#ygoDuelActions').scroll_into_view_if_needed()
                page.screenshot(path=str(out/'before.png'))
                # Neither predicate starts, cancels, reconfigures, nor patches
                # the updater. A completed attempt is accepted if it is too
                # brief for the intermediate busy state to be observed.
                page.wait_for_function('''()=>{const s=YGOUpdates.status();
                  return s.busy||s.publishing||!!s.last?.at;}''', timeout=args.wait_ms, polling=50)
                during = page.evaluate(CAPTURE)
                full_states['during'] = during
                result['during'] = compact(during)
                page.wait_for_function('''()=>{const s=YGOUpdates.status();
                  return !s.busy&&!s.publishing&&!!s.last?.at;}''', timeout=args.wait_ms, polling=50)
                after = page.evaluate(CAPTURE)
                full_states['after'] = after
                result['after'] = compact(after)
                page.locator('#ygoDuelActions').scroll_into_view_if_needed()
                page.screenshot(path=str(out/'after.png'))
                check('the_real_automatic_attempt_completed_without_busy_or_publication',
                    after['updates']['automatic'] is True and not after['updates']['busy']
                    and not after['updates']['publishing'] and after['updates'].get('last') is not None)
                format_results = [component for component in after['updates']['last'].get('results', [])
                    if component.get('component') == 'formats']
                tcg_failures = [row for component in format_results for row in component.get('results', [])
                    if row.get('format') == 'tcg' and row.get('pass') is False]
                check('automatic_tcg_refresh_actually_encountered_blocked_transport',
                    bool(tcg_failures) and any(row['resourceType'] in ['fetch','xhr'] for row in blocked),
                    tcg_failures)
                check('failed_refresh_preserves_the_exact_raw_tcg_profile', before['rawProfileJson'] == after['rawProfileJson'])
                check('failed_refresh_preserves_exact_tcg_data_and_ids', before['rawProfileDataJson'] == after['rawProfileDataJson']
                    and before['restrictionRowsWithId'] == after['restrictionRowsWithId']
                    and before['restrictionRows'] == after['restrictionRows'])
                check('failed_refresh_preserves_the_exact_raw_tcg_date', before['rawProfileDateJson'] == after['rawProfileDateJson'])
                check('failed_refresh_keeps_the_laboratory_current', after['lab']['status'] == 'CURRENT_CONTEXT')
                check('failed_refresh_preserves_the_entire_live_laboratory_report', before['lab'] == after['lab'])
                check('no_new_format_snapshot_was_installed', before['formatSnapshotsJson'] == after['formatSnapshotsJson'])
                check('no_new_runtime_catalogue_was_installed', before['runtimeCatalogueJson'] == after['runtimeCatalogueJson']
                    and before['catalogueSha256'] == after['catalogueSha256'] == build['catalogSha256'])
                check('page_build_identity_stays_bound_to_the_frozen_manifest',
                    before['runtimeBuildId'] == after['runtimeBuildId'] == build['buildId']
                    and before['runtimeRevision'] == after['runtimeRevision'] == build['revision'])
                check('the_task_raises_no_javascript_page_errors', not errors, errors)
            finally:
                browser.close()
        check('frozen_compiled_html_and_manifest_remain_unchanged',
            digest(artifact.read_bytes()) == html_hash and manifest_path.read_bytes() == manifest_bytes)
        result['rootHtmlSha256After'] = digest(root_artifact.read_bytes())
        if not args.compiled_only:
            check('root_delivery_remains_unchanged', root_artifact.read_bytes() == body)
        result['pass'] = True
    except Exception as error:
        result['error'] = {'type':type(error).__name__,'message':str(error)}
        print(json.dumps({'pass':False,'error':result['error']}, ensure_ascii=False), flush=True)
    finally:
        result['elapsedSeconds'] = round(time.monotonic()-started, 3)
        result['blockedRequests'] = blocked
        result['blockedRequestCount'] = len(blocked)
        result['pageErrors'] = errors
        for name,state in full_states.items():
            raw = (json.dumps(state,ensure_ascii=False,indent=2)+'\n').encode()
            (out/(name+'-state.json')).write_bytes(raw)
            result.setdefault('fullStateEvidence', {})[name] = {'file':name+'-state.json',
                'bytes':len(raw),'sha256':digest(raw)}
        encoded = (json.dumps(result,ensure_ascii=False,indent=2)+'\n').encode()
        (out/'results.json').write_bytes(encoded)
        if args.summary_output:
            with args.summary_output.open('xb') as stream:
                stream.write(encoded)
        print(json.dumps({'pass':result['pass'],'checks':len(checks),'outputDirectory':str(out),
            'elapsedSeconds':result['elapsedSeconds'],'htmlSha256':result.get('htmlSha256')},ensure_ascii=False),flush=True)
    return 0 if result['pass'] else 1


if __name__ == '__main__':
    raise SystemExit(main())

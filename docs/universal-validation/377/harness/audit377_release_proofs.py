from pathlib import Path
import datetime
import hashlib
import json
import re
import shutil
import subprocess

ROOT = Path('/workspace/MODERN-universal')
OUT = ROOT / '.cache/universal/377-release'
HTML = ROOT / 'dist/Analizador_YuGiOh_Desarrollo_377_release.html'
EXPECTED = '8e837cca5a04d3a5834a4aa1e6150b9521e851cf7bad6bafd1a5754ca70cbc46'
BUILD = '2836490b589903a41f2f219358d02daceecadf4cb15a767a1aa77e17a1b3f539'
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
read = lambda n: json.loads((OUT / n).read_text())
checks = []
def check(name, condition, detail=None):
    item = {'name': name, 'pass': bool(condition)}
    if detail is not None:
        item['detail'] = detail
    checks.append(item)

receipt_path = OUT / 'html-development-receipt.json'
receipt = read('html-development-receipt.json')
check('Release HTML bytes, hash and build match the original receipt',
      sha(HTML) == EXPECTED == receipt['htmlSha256']
      and HTML.stat().st_size == receipt['bytes'] == 32388593
      and receipt['buildId'] == BUILD)
check('Staged receipt is byte-identical to the builder receipt',
      receipt_path.read_bytes() == HTML.with_suffix('.receipt.json').read_bytes())
check('All31 packaged source-module hashes still match the workspace',
      len(receipt['sources']) == 31
      and all(sha(ROOT / n) == h for n, h in receipt['sources'].items()))
source = read('integration377-html-source-binding.json')
check('Source binding covers31 modules,4 artifacts and6 corrected host embeds',
      source['pass'] and source['htmlSha256'] == EXPECTED
      and source['receiptSha256'] == sha(receipt_path)
      and len(source['sourceChecks']) == 31
      and len(source['artifactChecks']) == 4
      and len(source['correctedHostModuleChecks']) == 6
      and all(x['pass'] for k in ['sourceChecks', 'artifactChecks', 'correctedHostModuleChecks'] for x in source[k]))
check('Source-binding evidence does not claim browser execution',
      source['htmlExecutionVerified'] is False and source['universalCertified'] is False)
for row in source['artifactChecks']:
    path = Path(row['path'])
    if not path.is_absolute():
        path = ROOT / path
    check('Artifact still matches: ' + row['name'],
          sha(path) == row['expectedSha256'] == row['observedSha256'])
body = HTML.read_text()
for row in source['correctedHostModuleChecks']:
    path = ROOT / row['source']
    match = re.search(r'<script data-ygo-(?:stable|development)-module="'
                      + re.escape(path.stem) + r'">\n(.*?)\n</script>', body, re.S)
    check('Exact embedded source: ' + row['source'],
          bool(match) and match.group(1) == path.read_text())

unit = read('integration377-unit-report.json')
check('Source-model/native counts retain separate scoped totals',
      unit['pass'] and unit['unitSuites'] == 24 and unit['nativeSuites'] == 13
      and unit['nativeReportedChecks'] == 92 and unit['formatsReportedGroups'] == 31
      and unit['mainEntryReportedGroups'] == 24 and unit['backendDeadlineModelGroups'] == 11
      and unit['htmlExecutionVerified'] is False and unit['singleUnchangedSourceEpoch'] is False)
check('All93 recorded source-test dependencies remain identical',
      len(unit['lastVerifiedSourceHashes']) == 93
      and all(sha(ROOT / n) == h for n, h in unit['lastVerifiedSourceHashes'].items())
      and unit['unrevalidatedSourceChanges'] == [])
check('Controlled UI has3 current source dependencies, separate from native tests',
      len(unit['controlledUiDependencyHashes']) == 3
      and all(sha(ROOT / n) == h for n, h in unit['controlledUiDependencyHashes'].items()))
for row in unit['evidence']:
    check('Recorded source epoch is preserved: ' + row['path'], sha(OUT / row['path']) == row['sha256'])
ui = read('ui-fixtures377-report.json')
uib = read('controlled-ui-release-source-binding.json')
check('Controlled UI15 source-injected checks and current-source sidecar agree',
      ui['pass'] and len(ui['checks']) == 15 and all(x['pass'] for x in ui['checks'])
      and ui['sourceInjection'] and not ui['nativeRulesTested'] and not ui['packagedBuildTested']
      and uib['pass'] and uib['checks'] == 15
      and uib['fixtureReportSha256'] == sha(OUT / 'ui-fixtures377-report.json')
      and uib['sourceHashesAtStart'] == uib['sourceHashesAtEnd']
      and all(sha(ROOT / n) == h for n, h in uib['sourceHashesAtEnd'].items()))

pub = read('native-feed-1007-publication.json')
manifest_path = OUT / 'live-manifest1007.json'
validation_path = OUT / 'native-source-validation1007.json'
manifest = read('live-manifest1007.json')
validation = read('native-source-validation1007.json')
tree = read('feed-tree1007.json')
prior = read('feed-tree1006.json')
entries = {x['path']: x for x in tree['tree']}
gitblob = lambda b: hashlib.sha1(b'blob ' + str(len(b)).encode() + b'\0' + b).hexdigest()
check('Published1007 manifest and source-validation bytes match their Git tree blobs',
      tree['sha'] == pub['commit'] == 'ca66a0dcfe4be651e391f358e6ceea264f0a0eab'
      and not tree['truncated'] and not prior['truncated']
      and sha(manifest_path) == pub['manifestSha256']
      and sha(validation_path) == pub['sourceValidationSha256']
      and gitblob(manifest_path.read_bytes()) == entries['native-rules/manifest.json']['sha']
      and gitblob(validation_path.read_bytes()) == entries['native-rules/source-validation.json']['sha'])
check('Published validation report is preserved exactly and clearly attributed',
      pub['nativeValidation'] == validation and validation['pass']
      and pub['sourceValidationOrigin']['kind'] == 'PUBLISHED_PRODUCER_REPORT'
      and pub['sourceValidationOrigin']['locallyReexecutedForThisProof'] is False
      and validation['sequence'] == manifest['sequence'] == pub['sequence'] == 1007
      and validation['binding'] == manifest['binding'] == pub['binding']
      and validation['cardDataCommit'] == manifest['cardDataCommit'] == pub['cardDataCommit'])
def outside(t):
    return {x['path']: {k: x[k] for k in ['mode', 'type', 'sha']}
            for x in t['tree'] if x['type'] == 'blob' and not x['path'].startswith('native-rules/')}
external = outside(tree)
check('All2 objects outside native-rules are preserved from1006',
      external == outside(prior) and len(external) == 2
      and {n: x['sha'] for n, x in external.items()} == pub['protectedApplicationBlobs']
      and pub['allOtherFeedObjectsPreserved'] and pub['applicationFilesPreserved'])
for name, expected in pub['publicationMetadataOrigin']['savedResponseHashes'].items():
    check('Publication raw metadata is unchanged: ' + name, sha(OUT / name) == expected)
runs = read('native-workflow-runs.json')
check('Actual saved workflow metadata supports9 scheduled successes and1 manual success',
      runs == pub['runs']
      and sum(x['event'] == 'schedule' and x['conclusion'] == 'success' for x in runs) == 9
      and sum(x['event'] == 'workflow_dispatch' and x['conclusion'] == 'success' for x in runs) == 1
      and pub['observedSuccessfulScheduledRuns'] == 9 and pub['observedSuccessfulManualRuns'] == 1)
live = read('rules-live-report.json')
probe = live['installation']['result']['probe']
check('Actual final-HTML HTTPS consumer21 verifies1007 without mocked provider or disabled TLS',
      live['pass'] and len(live['checks']) == 21 and all(x['pass'] for x in live['checks'])
      and live['htmlSha256'] == pub['htmlSha256'] == EXPECTED
      and live['publicationCommit'] == pub['commit'] and live['sequence'] == 1007
      and live['providerResponsesMocked'] is False and live['nativeEngineMocked'] is False
      and live['tlsVerificationDisabled'] is False and not live['pageErrors']
      and live['installation']['binding'] == manifest['binding']
      and pub['consumerBrowserReportSha256'] == sha(OUT / 'rules-live-report.json'))
check('Consumer5 checks and5 fresh replays are derived from the real installation result',
      probe['pass'] and probe['totalChecks'] == pub['consumerNativeProbeChecks'] == 5
      and probe['totalFreshReplays'] == pub['consumerNativeFreshReplays'] == 5
      and len(probe['checks']) == 3 and len(probe['additionalFormats']['ocg']['checks']) == 2)
check('Known-at-build1006 is distinct from embedded data and later1007 installation',
      receipt['nativeRulesFeedSequenceAtBuild'] == pub['atBuild']['sequence'] == 1006
      and pub['embeddedInitialBinding'] == receipt['binding']
      and pub['htmlRebuiltForFeedChange'] is False
      and all(receipt['binding'][n] == manifest['binding'][n] for n in ['coreHash', 'sdkHash', 'protocolVersion'])
      and receipt['binding']['cardDataHash'] != manifest['binding']['cardDataHash'])
for rel in ['docs/universal-validation/native-feed-current-publication.json',
            'docs/universal-validation/native-feed-1006-publication.json',
            'docs/universal-validation/native-feed-build-reference.json',
            'docs/universal-validation/native-feed-build-reference-377.json',
            'docs/universal-validation/376/html-development-receipt.json',
            'docs/universal-validation/376/rules-live-report.json']:
    recorded = subprocess.check_output(['git', 'show', 'eb9f602:' + rel], cwd=ROOT)
    check('Historical evidence is byte-identical to the checkpoint: ' + rel,
          recorded == (ROOT / rel).read_bytes())

corpus = read('postfeed1007-deck-corpus-native-report.json')
prov = read('postfeed1007-deck-corpus-provenance.json')
link = read('postfeed1007-deck-corpus-release-html-binding.json')
check('Supplemental1007 corpus4 retains12 actual native instances with explicit Node/browser distinction',
      corpus['pass'] and len(corpus['checks']) == 4 and corpus['freshFactories'] == 12
      and not corpus['nativeEngineMocked'] and prov['pass']
      and prov['directPackagedHTMLExecution'] is False
      and prov['sourceReceiptHTMLSha256'] == link['originalSourceReceiptHTMLSha256']
      and prov['sourceReceiptHTMLSha256'] != EXPECTED
      and link['newHTMLSha256'] == EXPECTED and link['directPackagedHTMLExecution'] is False
      and link['originalProvenanceSha256'] == sha(OUT / 'postfeed1007-deck-corpus-provenance.json')
      and link['originalNativeReportSha256'] == sha(OUT / 'postfeed1007-deck-corpus-native-report.json')
      and link['newHTMLSourceReceiptSha256'] == sha(receipt_path)
      and link['nativeSuiteCountIncreased'] is False and link['installationGateExpanded'] is False)
check('All4 supplemental execution modules match current sources and the release receipt',
      len(link['sourceChecks']) == 4
      and all(sha(ROOT / x['source']) == x['sha256'] == receipt['sources'][x['source']]
              for x in link['sourceChecks']))
check('Actual Node SDK is pinned and differs explicitly from the browser SDK',
      sha(ROOT / 'src/vendor/ocgcore/sdk.node.mjs') == corpus['binding']['sdkHash']
      and sha(ROOT / 'src/vendor/ocgcore/sdk.browser.js') == manifest['binding']['sdkHash']
      and corpus['binding']['sdkHash'] != manifest['binding']['sdkHash']
      and all(corpus['binding'][n] == manifest['binding'][n] for n in manifest['binding'] if n != 'sdkHash'))
for x in prov['artifacts']:
    path = OUT / x['path']
    check('Preserved native corpus artifact: ' + x['path'],
          path.stat().st_size == x['bytes'] and sha(path) == x['sha256'])
check('Corpus uses the original unmodified checked-in test source',
      sha(ROOT / prov['testSource']) == prov['testSourceSha256'] == corpus['testSourceSha256']
      and prov['baselineTestUnchanged'] and prov['testSourceCopiedUnmodified'])
for x in prov['downloads']:
    desc = manifest['files'][x['file']]
    check('Verified supplemental HTTPS resource: ' + x['file'],
          x['httpStatus'] == 200 and x['sslVerifyResult'] == 0
          and x['tlsVerificationDisabled'] is False and x['proxyEnvironmentAltered'] is False
          and x['compressedBytes'] == desc['bytes'] and x['compressedSha256'] == desc['sha256']
          and x['rawBytes'] == desc['rawBytes'] and x['rawSha256'] == desc['rawSha256'])

names = ['html', 'catalogue', 'main-entry', 'turn', 'rules', 'samples', 'history',
         'ocg', 'traditional', 'adversarial', 'speed-rush', 'observable-policy']
names = [n + '-browser-report.json' for n in names] + ['rules-live-report.json']
browser_rows = []
pending = []
for name in names:
    path = OUT / name
    report = read(name)
    if not report.get('pass'):
        pending.append(name)
        continue
    ok = report['htmlSha256'] == EXPECTED and all(x['pass'] for x in report['checks'])
    ok = ok and not report.get('pageErrors', [])
    if name == 'html-browser-report.json':
        # This older report schema does not publish a nativeEngineMocked flag.
        # Audit its explicit native-search result and fresh-worker checks;
        # never invent a flag that is absent from the recorded evidence.
        search = report['nativeSearch']
        ok = (ok and report['deliveryMode'] == 'LOCALHOST_HTTP_WITH_EXTERNAL_REQUESTS_BLOCKED'
              and search['pass'] and search['candidateCount'] > 0
              and search['stats']['nodes'] > 0
              and any(x['name'] == 'Embedded native worker loads without external network' and x['pass']
                      for x in report['checks'])
              and any(x['name'] == 'Freshly replayed native lines appear in original video containers'
                      and x['pass'] and x.get('detail', {}).get('native') == 'ocgcore'
                      for x in report['checks']))
    else:
        ok = ok and report.get('nativeEngineMocked') is False
    check('Final HTML browser suite: ' + name, ok)
    browser_rows.append({'report': name, 'sha256': sha(path), 'checks': len(report['checks'])})
check('All published scope flags preserve provisional/non-universal status',
      pub['competitiveScore'] == receipt['competitiveScore'] == 'PROVISIONAL'
      and pub['universalCertified'] is False and pub['fileModeVerified'] is False
      and pub['physicalDeviceTest'] is False and pub['screenReaderTest'] is False)
audit_source = Path(__file__)
audit_copy = OUT / 'harness/audit377_release_proofs.py'
audit_copy.parent.mkdir(parents=True, exist_ok=True)
shutil.copyfile(audit_source, audit_copy)
result = {'schema': 'ygo-independent-release-proof-audit/v1',
          'scope': 'LOCAL_SAVED_PROOFS_AND_ARTIFACT_IDENTITY_NOT_NEW_NATIVE_OR_BROWSER_EXECUTION',
          'pass': not pending and all(x['pass'] for x in checks),
          'validationComplete': not pending,
          'recordedAtUTC': datetime.datetime.now(datetime.timezone.utc).isoformat(),
          'htmlSha256': EXPECTED, 'htmlBuildId': BUILD, 'htmlBytes': HTML.stat().st_size,
          'checks': checks, 'pendingBrowserReports': pending,
          'browserSuitesAudited': len(browser_rows),
          'browserChecksAudited': sum(x['checks'] for x in browser_rows),
          'browserReports': browser_rows,
          'sourceModelSuites': 24, 'sourceNativeSuites': 13, 'sourceNativeChecks': 92,
          'controlledSourceUiChecks': 15, 'supplemental1007CorpusChecks': 4,
          'auditHarness': {'path': 'harness/audit377_release_proofs.py', 'sha256': sha(audit_copy)},
          'reportSchemaNotes': ['The HTML integration report omits nativeEngineMocked; its explicit actual native-search result and fresh-worker/replay checks were audited instead. No absent boolean was asserted as false.'],
          'remoteDownloadAudited': False, 'artifactPromotionAudited': False,
          'documentationFinalizationAudited': False,
          'nativeEngineExecutedByThisAudit': False, 'browserExecutedByThisAudit': False,
          'metadataReFetchedByThisAudit': False, 'universalCertified': False}
target = OUT / ('final-proof-audit.json' if not pending else 'final-proof-audit.pending.json')
target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'pass': result['pass'], 'complete': not pending, 'auditChecks': len(checks),
                  'failed': [x['name'] for x in checks if not x['pass']],
                  'pending': pending, 'browserSuites': len(browser_rows),
                  'browserChecks': result['browserChecksAudited'], 'report': str(target)}))
if any(not x['pass'] for x in checks):
    raise SystemExit(1)

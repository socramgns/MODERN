from pathlib import Path
import json, hashlib, shutil, datetime, subprocess

ROOT = Path('/workspace/MODERN-universal')
CACHE = ROOT / '.cache/universal/378'
OUT = ROOT / 'docs/universal-validation/378'
HTML = ROOT / 'dist/Analizador_YuGiOh_Desarrollo_378_candidate.html'
EXPECTED = 'f8dfa216032be47b42cc38423d74eebadf10fabf15816926d42929fd84cfec57'
def sha(path): return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def load(path): return json.loads(Path(path).read_text())
def save(name,value): (OUT/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
reports = [
 ('html-browser-report.json',13),('catalogue-browser-report.json',19),
 ('main-entry-browser-report.json',14),('turn-browser-report.json',24),
 ('rules-browser-report.json',22),('rules-live-report.json',21),
 ('samples-browser-report.json',26),('history-browser-report.json',26),
 ('ocg-browser-report.json',23),('traditional-browser-report.json',25),
 ('adversarial-browser-report.json',20),('speed-rush-browser-report.json',50),
 ('observable-policy-browser-report.json',30),('announce-browser-report.json',24),
]
assert sha(HTML) == EXPECTED
rows = []
for name,count in reports:
    report = load(CACHE/name)
    assert report['pass'] is True and report['htmlSha256'] == EXPECTED, name
    assert len(report['checks']) == count and all(c['pass'] is True for c in report['checks']), name
    assert report['pageErrors'] == [], name
    if name == 'html-browser-report.json':
        assert report['nativeSearch']['pass'] and report['nativeSearch']['candidateCount'] > 0
        basis = 'ACTUAL_EMBEDDED_NATIVE_WORKER_SEARCH_AND_VIDEOS'
    else:
        assert report['nativeEngineMocked'] is False, name
        basis = 'EXPLICIT_NATIVE_ENGINE_UNMOCKED_REPORT_FIELD'
    shutil.copyfile(CACHE/name,OUT/name)
    rows.append({'path':name,'sha256':sha(CACHE/name),'checks':count,'pass':True,'nativeEvidenceBasis':basis})
assert sum(row['checks'] for row in rows) == 337
source = load(CACHE/'source/integration378-source-report.json')
assert source['pass'] and len(source['unitSuites']) == 24 and len(source['nativeSuites']) == 14
assert source['nativeReportedChecks'] == 95 and source['singleUnchangedSourceEpoch'] is True
assert all(row['pass'] and row['exitCode']==0 for row in source['unitSuites']+source['nativeSuites'])
binding = load(CACHE/'integration378-html-source-binding.json')
assert binding['pass'] and binding['htmlSha256']==EXPECTED and len(binding['sourceChecks'])==31
ui = load(CACHE/'ui-fixtures378-report.json')
assert ui['pass'] and len(ui['checks'])==15 and ui['nativeRulesTested'] is False and ui['packagedBuildTested'] is False
ui_binding = load(CACHE/'controlled-ui-release-source-binding.json')
assert ui_binding['pass'] and ui_binding['fixtureReportSha256']==sha(CACHE/'ui-fixtures378-report.json')
assert ui_binding['sourceHashesAtStart']==ui_binding['sourceHashesAtEnd']
for name,digest in ui_binding['sourceHashesAtEnd'].items(): assert sha(ROOT/name)==digest
for name in ['ui-fixtures378-report.json','controlled-ui-release-source-binding.json','announce-browser-child-input-bindings.json','samples-contract378-provenance.json','three-browser-execution-378.json','four-browser-acceptance378.json','samples-corrected-contract-execution-378.json']:
    if (CACHE/name).is_file(): shutil.copyfile(CACHE/name,OUT/name)
if (CACHE/'fixtures').is_dir(): shutil.copytree(CACHE/'fixtures',OUT/'fixtures',dirs_exist_ok=True)
for path in CACHE.glob('*.log'): shutil.copyfile(path,OUT/path.name)
prior = OUT/'prior-samples-contract'
prior.mkdir(exist_ok=True)
for name in ['four-browser-execution-378.first-contract-failure.json','samples-browser-report.first-contract-failure.json','samples-browser-report.corrected-contract.first-observer-race.json','samples-corrected-contract-execution-378.first-observer-race.json','universal_samples_browser.before_contract378.py','universal_samples_browser.first-observer-race.py','samples-contract378.diff']:
    if (CACHE/name).is_file(): shutil.copyfile(CACHE/name,prior/name)
old_summary = OUT/'four-browser-execution-378.json'
if old_summary.is_file(): old_summary.rename(prior/'four-browser-execution-378.json')
harness = OUT/'harness'
harness.mkdir(exist_ok=True)
for path in [ROOT/'.cache/universal/run_root378_release.py',ROOT/'.cache/universal/run_policy378.py',ROOT/'.cache/universal/verify378_bindings.py',ROOT/'.cache/universal/finalize378_proofs.py',ROOT/'tests/universal_announce_card_browser.py',ROOT/'tests/universal_samples_browser.py',CACHE/'run_four_browser_suites.py']:
    if path.is_file(): shutil.copyfile(path,harness/path.name)
receipt = load(HTML.with_suffix('.receipt.json'))
artifact = {'schema':'ygo-universal-html-artifact-validation/v2','pass':True,
 'recordedAtUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'htmlSha256':EXPECTED,'htmlBytes':HTML.stat().st_size,'buildId':receipt['buildId'],
 'htmlGitBlob':subprocess.check_output(['git','hash-object',str(HTML)],cwd=ROOT,text=True).strip(),
 'receipt':'html-development-receipt.json','receiptSha256':sha(HTML.with_suffix('.receipt.json')),
 'browserSuites':len(rows),'browserChecks':sum(row['checks'] for row in rows),'browserReports':rows,
 'allBrowserReportsIdentifySameHtml':True,'sourceModules':31,'sourceUnitAndModelSuites':24,
 'fixedNativeRegressionSuites':14,'fixedNativeChecks':95,'controlledUiChecks':15,
 'controlledUiIsSeparateFromNativeAndHtmlEvidence':True,'competitiveScore':'PROVISIONAL',
 'sourceExecutionArchive':{'file':'source-execution-evidence.tar.gz','bytes':(CACHE/'source-execution-evidence.tar.gz').stat().st_size,'sha256':sha(CACHE/'source-execution-evidence.tar.gz')},
 'globalOptimalityProven':False,'universalCertified':False,'fileModeVerified':False,
 'physicalDeviceTest':False,'screenReaderTest':False,'stableApplicationReleaseReplaced':False,
 'historical377EvidencePreserved':True}
save('artifact-validation.json',artifact)
index = []
for path in sorted(OUT.rglob('*')):
    if path.is_file() and path.name not in {'source-evidence-artifact-index.json','final-proof-audit.json','remote-html-download.json'}:
        index.append({'path':str(path.relative_to(OUT)),'bytes':path.stat().st_size,'sha256':sha(path)})
save('source-evidence-artifact-index.json',{'schema':'ygo-validation-artifact-index/v1','pass':True,'htmlSha256':EXPECTED,'scope':'IDENTITY_OF_LISTED_VALIDATION_FILES_NOT_UNIVERSAL_CERTIFICATION','files':index})
print(json.dumps({'pass':True,'browserSuites':14,'browserChecks':337,'sourceModelSuites':24,'nativeSuites':14,'nativeChecks':95,'proofFiles':len(index),'htmlSha256':EXPECTED}))

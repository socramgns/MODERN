from pathlib import Path
import json, hashlib, re, base64, importlib.util, subprocess, tarfile, io

ROOT = Path('/workspace/MODERN-universal')
OUT = ROOT / '.cache/universal/378'
HTML = ROOT / 'dist/Analizador_YuGiOh_Desarrollo_378_candidate.html'
RECEIPT = HTML.with_suffix('.receipt.json')
EXPECTED = 'f8dfa216032be47b42cc38423d74eebadf10fabf15816926d42929fd84cfec57'
def sha(path): return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def save(name, value): (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n')
raw = HTML.read_bytes()
html = raw.decode()
receipt = json.loads(RECEIPT.read_text())
assert sha(HTML) == EXPECTED == receipt['htmlSha256'] and len(raw) == receipt['bytes']
assets_match = re.search(r'window\.YGO_UNIVERSAL_ASSETS=(.*?);\n</script>', html, re.S)
assert assets_match
assets = json.loads(assets_match.group(1))
spec = importlib.util.spec_from_file_location('builder', ROOT / 'tools/build_universal_html.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)
source_checks = []
for name, expected in receipt['sources'].items():
    observed = sha(ROOT / name)
    assert observed == expected
    source_checks.append({'source':name,'expectedSha256':expected,'observedSha256':observed,'pass':True})
assert len(source_checks) == 31
assert assets['workerSource'] == '\n;\n'.join((ROOT/name).read_text() for name in builder.WORKER_SOURCES)
host_checks = []
for name in builder.REPLACEMENTS + builder.EXTENSIONS:
    pattern = r'<script data-ygo-stable-module="'+re.escape(Path(name).stem)+r'">\n(.*?)\n</script>'
    matches = re.findall(pattern, html, re.S)
    assert len(matches) == 1 and matches[0] == (ROOT/name).read_text(), name
    host_checks.append({'source':name,'pass':True,'exactEmbeddedBytesMatch':True})
artifacts = [
 ('correspondingSource',ROOT/'.cache/universal/corresponding-source.tar.gz',receipt['correspondingSourceSha256']),
 ('builder',ROOT/'tools/build_universal_html.py',receipt['builderSha256']),
 ('assetManifest',ROOT/'.cache/universal/manifest.json',receipt['assetsManifestSha256']),
 ('stableBase',Path('/workspace/Analizador_YuGiOh_R37.html'),receipt['baseHtmlSha256']),
 ('feedReference',ROOT/receipt['nativeRulesFeedEvidenceAtBuild'],receipt['nativeFeedEvidenceSha256']),
]
artifact_checks = []
for name,path,expected in artifacts:
    observed = sha(path)
    assert observed == expected, name
    artifact_checks.append({'name':name,'path':str(path),'expectedSha256':expected,'observedSha256':observed,'pass':True})
archive = base64.b64decode(assets['correspondingSource']['base64'],validate=True)
assert hashlib.sha256(archive).hexdigest() == receipt['correspondingSourceSha256']
assert archive == (ROOT/'.cache/universal/corresponding-source.tar.gz').read_bytes()
manifest = json.loads((ROOT/'.cache/universal/corresponding-source-manifest.json').read_text())
with tarfile.open(fileobj=io.BytesIO(archive),mode='r:gz') as tar:
    members = [m for m in tar.getmembers() if m.isfile()]
    for entry in manifest['manifest']['files']:
        data = tar.extractfile(entry['path']).read()
        assert len(data)==entry['bytes'] and hashlib.sha256(data).hexdigest()==entry['sha256']
    names = {member.name for member in members}
    expected_names = {entry['path'] for entry in manifest['manifest']['files']}
    assert names == expected_names | {'SOURCE-MANIFEST.json'}
    assert json.loads(tar.extractfile('SOURCE-MANIFEST.json').read()) == manifest['manifest']
save('integration378-html-source-binding.json',{
 'schema':'ygo-source-receipt-binding/v2','scope':'SOURCE_BYTES_MATCH_BUILT_HTML_RECEIPT_NOT_BROWSER_EXECUTION',
 'pass':True,'htmlSha256':EXPECTED,'buildId':receipt['buildId'],'receiptSha256':sha(RECEIPT),
 'sourceChecks':source_checks,'artifactChecks':artifact_checks,'hostModuleChecks':host_checks,
 'exactEmbeddedWorkerSourceMatches':True,'exactEmbeddedArchiveMatches':True,'sourceArchiveFiles':len(expected_names),'archiveManifestIncludedSeparately':True,
 'htmlBytesVerified':True,'htmlExecutionVerified':False,'universalCertified':False})
checks = []
for name in receipt['sources']:
    result = subprocess.run(['node','--check',str(ROOT/name)],capture_output=True,text=True)
    assert result.returncode == 0, (name,result.stderr)
    checks.append({'source':name,'sha256':sha(ROOT/name),'pass':True,'stderr':result.stderr})
save('syntax-report.json',{'schema':'ygo-universal-source-syntax/v1','pass':True,'checks':checks,'htmlSha256':EXPECTED,'nativeExecutionClaimed':False})
print(json.dumps({'pass':True,'sourceModules':len(source_checks),'hostModules':len(host_checks),'artifacts':len(artifacts),'archiveFiles':len(expected_names),'syntaxChecks':len(checks)}))

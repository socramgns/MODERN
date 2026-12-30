import hashlib,json,pathlib,re,subprocess,time
ROOT=pathlib.Path(__file__).resolve().parents[2]
OUT=ROOT/'.cache/universal/integration377-base-report.json'
LOGS=ROOT/'.cache/universal/integration377-logs'
r=json.loads(OUT.read_text())
new=['src/app/universal-core-adversarial.js','tests/universal_core_adversarial.cjs','tests/universal_core_adversarial_native.mjs']
def hashes(paths):return {p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in paths}
def save():OUT.write_text(json.dumps(r,indent=2)+'\n')
def summary(text):
 for match in reversed(list(re.finditer(r'(?m)^\{',text))):
  try:return json.loads(text[match.start():])
  except json.JSONDecodeError:pass
 return None
def count(s):
 for key in ['checks','tests','groups','count']:
  v=s.get(key)
  if isinstance(v,list):return len(v)
  if isinstance(v,int) and not isinstance(v,bool):return v
 return None
fixture='.cache/universal/adversarial-native-report.json'
snapshot='.cache/universal/integration377-inputs/adversarial-native-report-before-replay.json'
(ROOT/snapshot).parent.mkdir(exist_ok=True)
(ROOT/snapshot).write_bytes((ROOT/fixture).read_bytes())
fixture_hash=hashes([fixture])[fixture]
r['inputAssetSnapshots']=[{'inputPath':fixture,'inputSha256':fixture_hash,'snapshotPath':snapshot,'snapshotSha256':hashes([snapshot])[snapshot],'consumer':'tests/universal_observable_policy_native.mjs','consumedField':'browserFixtures.ashScenario','reason':'Preserve the exact earlier input before the adversarial native test regenerates its output report.'}]
for p,h in hashes(new).items():r['sourceHashesAtStart'].setdefault(p,h)
paths=sorted(r['sourceHashesAtStart']);phase={'phase':'adversarial-regression','startedAtUnix':time.time(),'sourceHashesAtStart':hashes(paths),'commands':[['node','tests/universal_core_adversarial.cjs'],['node','tests/universal_core_adversarial_native.mjs']]};r['phases'].append(phase);r['status']='RUNNING_ADVERSARIAL_REGRESSION';save()
for command in phase['commands']:
 print('START '+command[1],flush=True);t=time.time();p=subprocess.run(command,cwd=ROOT,text=True,capture_output=True)
 label=pathlib.Path(command[1]).stem
 row={'test':command[1],'command':command,'exitCode':p.returncode,'pass':p.returncode==0,'elapsedSeconds':round(time.time()-t,3),'stdout':p.stdout,'stderr':p.stderr,'stdoutLog':str((LOGS/(label+'.stdout.log')).relative_to(ROOT)),'stderrLog':str((LOGS/(label+'.stderr.log')).relative_to(ROOT))}
 (ROOT/row['stdoutLog']).write_text(p.stdout);(ROOT/row['stderrLog']).write_text(p.stderr);s=summary(p.stdout)
 if s is not None:row['summary']=s
 row['reportedCheckCount']=count(s or {})
 r['nativeSuites' if command[1].endswith('.mjs') else 'unitSuites'].append(row);save()
 print(('PASS ' if row['pass'] else 'FAIL ')+command[1]+' '+str(row['elapsedSeconds'])+'s checks='+str(row['reportedCheckCount']),flush=True)
 if not row['pass']:print(p.stdout[-8000:],p.stderr[-8000:],flush=True)
phase['sourceHashesAtEnd']=hashes(paths);phase['sourcesChangedDuringRun']=[p for p in paths if phase['sourceHashesAtStart'][p]!=phase['sourceHashesAtEnd'][p]];phase['allCommandsPass']=all(v['pass'] for v in r['unitSuites']+r['nativeSuites'] if v['command'] in phase['commands']);phase['finishedAtUnix']=time.time()
canon=lambda v:json.dumps(v,sort_keys=True,separators=(',',':')).encode()
before=json.loads((ROOT/snapshot).read_text())['browserFixtures']['ashScenario'];after=json.loads((ROOT/fixture).read_text())['browserFixtures']['ashScenario']
r['inputAssetSnapshots'][0].update({'currentInputSha256':hashes([fixture])[fixture],'consumedFieldSha256Before':hashlib.sha256(canon(before)).hexdigest(),'consumedFieldSha256After':hashlib.sha256(canon(after)).hexdigest(),'consumedFieldUnchanged':canon(before)==canon(after),'comparisonEncoding':'JSON sorted keys, compact separators, UTF-8','checkedAtUnix':time.time()})
r['sourceHashesAtEnd']=hashes(paths);r['sourcesChangedDuringRun']=[p for p,h in r['sourceHashesAtStart'].items() if h!=r['sourceHashesAtEnd'][p]];r['status']='COMMANDS_COMPLETED_PENDING_REFRESH_MERGE';r['finishedAtUnix']=time.time();save()
print(json.dumps({'unitSuites':len(r['unitSuites']),'nativeSuites':len(r['nativeSuites']),'phaseCommandsPass':phase['allCommandsPass'],'inputConsumedFieldUnchanged':r['inputAssetSnapshots'][0]['consumedFieldUnchanged'],'sourcesChangedDuringRun':r['sourcesChangedDuringRun']}),flush=True)

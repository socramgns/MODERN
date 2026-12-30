import datetime,hashlib,json,pathlib,re,subprocess,sys,time
ROOT=pathlib.Path(__file__).resolve().parents[2]
BASE=ROOT/'.cache/universal/integration376-base-report.json'
OUT=ROOT/'.cache/universal/integration377-base-report.json'
LOGS=ROOT/'.cache/universal/integration377-logs'
LOGS.mkdir(exist_ok=True)
old=json.loads(BASE.read_text())
extra_unit=[['node','tests/native_rush_legend_context.cjs'],['node','tests/rush_legend.cjs'],['node','tests/universal_observable_policy.cjs']]
extra_native=[['node','tests/universal_core_speed_rush_native.mjs'],['node','tests/universal_observable_policy_native.mjs'],['node','tests/universal_core_deck_corpus_native.mjs']]
extra_paths=['src/app/rush-legend-evidence.js','src/app/universal-observable-policy.js']+[row[1] for row in extra_unit+extra_native]
extra_paths+=['src/vendor/sqlite/source-receipt.json','.cache/universal/card-data.json','.cache/universal/scripts.json','.cache/universal/script-sources.json','.cache/universal/card-data.json.gz','.cache/universal/scripts.json.gz','.cache/universal/feed/native-rules/manifest.json','.cache/universal/feed/native-rules/card-data.json.gz','.cache/universal/feed/native-rules/scripts.json.gz','.cache/universal/feed/native-rules/script-sources.json.gz','.cache/universal/automation-candidate/release/manifest.json','.cache/universal/automation-candidate/assets/card-data.json','tests/fixtures/universal-corpus/declared-decks.json','.cache/universal/adversarial-native-report.json']
legend='src/data/review/revision27/format-sources/'
extra_paths += [legend+name for name in ['rush-legend-evidence.json','verify_rush_legend.py','data-manager.h','deck-manager.cpp','proc_rush.lua','source-cards-rush.cdb']]
commit=json.loads((ROOT/'src/data/catalog-manifest.json').read_text())['sourceCommit']
extra_paths += ['.cache/catalog/'+commit+'-'+name for name in ['cards.cdb','cards-rush.cdb','cards-skills.cdb','cards-unofficial.cdb','cards-skills-unofficial.cdb']]
paths=sorted(set(old['sourceHashesAtStart'])|set(extra_paths))
policy_paths={'src/app/universal-observable-policy.js','tests/universal_observable_policy.cjs','tests/universal_observable_policy_native.mjs'}
def hashes(names):
 return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in names}
def summary(stdout):
 for match in reversed(list(re.finditer(r'(?m)^\{',stdout))):
  try:return json.loads(stdout[match.start():])
  except json.JSONDecodeError:pass
 return None
def save(report):
 OUT.write_text(json.dumps(report,indent=2)+'\n')
def checks(row):
 s=row.get('summary') or {}
 for key in ['checks','tests','groups','count']:
  value=s.get(key)
  if isinstance(value,list):return len(value)
  if isinstance(value,int) and not isinstance(value,bool):return value
 return None
phase=sys.argv[1]
if phase=='base-unit':
 report={'schema':'ygo-base-regression377-source-tests/v1','scope':'SOURCE_UNIT_MODEL_AND_FIXED_NATIVE_REGRESSIONS_NOT_HTML_EXECUTION','pass':False,'status':'RUNNING','startedAtUnix':time.time(),'startedAtUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sourceHashesAtStart':hashes([p for p in paths if p not in policy_paths]),'unitSuites':[],'nativeSuites':[],'phases':[],'nativeEngineMockedForNativeSuites':False,'liveNetworkUsed':False,'htmlVerified':False,'universalCertified':False,'excludedUntestedHostSources':['src/app/universal-backend.js','src/app/universal-core-worker.js','src/app/universal-workbench.js','src/app/combo-workbench.js','src/app/reference-view.js','src/app/universal-history-workbench.js'],'notes':['Child providers and DOM APIs in unit suites are explicit models.','Native suites execute the pinned WASM and Lua; they do not test packaged HTML.','Legacy Legend is rerun here to bind its recorded pass to these source hashes.','Observable policy files are first hashed at the extra-unit phase after their owner freezes them.']}
 commands=[r['command'] for r in old['unitSuites']];target='unitSuites';names=[p for p in paths if p not in policy_paths]
elif phase in ['extra-unit','native']:
 report=json.loads(OUT.read_text());commands=extra_unit if phase=='extra-unit' else [r['command'] for r in old['nativeSuites']]+extra_native;target='unitSuites' if phase=='extra-unit' else 'nativeSuites';names=paths
 for name,value in hashes(names).items():report['sourceHashesAtStart'].setdefault(name,value)
else:raise SystemExit('phase must be base-unit, extra-unit, or native')
entry={'phase':phase,'startedAtUnix':time.time(),'sourceHashesAtStart':hashes(names),'commands':commands}
report['phases'].append(entry);save(report)
for command in commands:
 test=command[1];label=pathlib.Path(test).stem
 print('START '+test,flush=True);start=time.time()
 process=subprocess.run(command,cwd=ROOT,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
 row={'test':test,'command':command,'exitCode':process.returncode,'pass':process.returncode==0,'elapsedSeconds':round(time.time()-start,3),'stdout':process.stdout,'stderr':process.stderr,'stdoutLog':str((LOGS/(label+'.stdout.log')).relative_to(ROOT)),'stderrLog':str((LOGS/(label+'.stderr.log')).relative_to(ROOT))}
 (ROOT/row['stdoutLog']).write_text(process.stdout);(ROOT/row['stderrLog']).write_text(process.stderr)
 parsed=summary(process.stdout)
 if parsed is not None:row['summary']=parsed
 row['reportedCheckCount']=checks(row)
 report[target].append(row);save(report)
 print(('PASS ' if row['pass'] else 'FAIL ')+test+' '+str(row['elapsedSeconds'])+'s checks='+str(row['reportedCheckCount']),flush=True)
 if not row['pass']:
  print(process.stdout[-8000:],flush=True);print(process.stderr[-8000:],flush=True)
entry['sourceHashesAtEnd']=hashes(names);entry['sourcesChangedDuringRun']=[name for name in names if entry['sourceHashesAtStart'][name]!=entry['sourceHashesAtEnd'][name]];entry['finishedAtUnix']=time.time();entry['pass']=all(row['pass'] for row in report[target] if row['command'] in commands) and not entry['sourcesChangedDuringRun']
report['sourceHashesAtEnd']=hashes(report['sourceHashesAtStart'])
report['sourcesChangedDuringRun']=[name for name,value in report['sourceHashesAtStart'].items() if value!=report['sourceHashesAtEnd'][name]]
report['finishedAtUnix']=time.time();report['finishedAtUTC']=datetime.datetime.now(datetime.timezone.utc).isoformat();report['unitReportedChecks']=sum(row['reportedCheckCount'] or 0 for row in report['unitSuites']);report['nativeReportedChecks']=sum(row['reportedCheckCount'] or 0 for row in report['nativeSuites'])
report['pass']=all(row['pass'] for row in report['unitSuites']+report['nativeSuites']) and not report['sourcesChangedDuringRun'] and len(report['unitSuites'])==22 and len(report['nativeSuites'])==12
report['status']='COMPLETED' if len(report['unitSuites'])==22 and len(report['nativeSuites'])==12 else 'PARTIAL_PHASES_COMPLETED'
save(report);print(json.dumps({'phase':phase,'phasePass':entry['pass'],'unitSuites':len(report['unitSuites']),'nativeSuites':len(report['nativeSuites']),'sourcesChangedDuringRun':report['sourcesChangedDuringRun'],'report':str(OUT.relative_to(ROOT))}),flush=True)

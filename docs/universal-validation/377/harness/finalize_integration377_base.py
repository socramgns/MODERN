import datetime,hashlib,json,pathlib,time
ROOT=pathlib.Path(__file__).resolve().parents[2]
OUT=ROOT/'.cache/universal/integration377-base-report.json'
r=json.loads(OUT.read_text())
sha=lambda path:hashlib.sha256((ROOT/path).read_bytes()).hexdigest()
current={p:sha(p) for p in r['sourceHashesAtStart']}
r['sourceHashesAtEnd']=current
r['sourcesChangedDuringRun']=[p for p,h in r['sourceHashesAtStart'].items() if h!=current[p]]
refresh_path='.cache/universal/integration377-main-entry-refresh.json'
refresh=json.loads((ROOT/refresh_path).read_text())
refresh_current=refresh['pass'] and refresh['sourceHashesAtStart']==refresh['sourceHashesAtEnd'] and all(current.get(p,sha(p))==h for p,h in refresh['sourceHashesAtEnd'].items())
r['refreshEvidence']=[{'path':refresh_path,'sha256':sha(refresh_path),'scope':'Existing 18 MainEntry model scenarios rerun on the new adapter bytes; this suite does not specifically exercise the added observable-policy busy-guard branch.','currentDependenciesMatch':refresh_current,'evidence':refresh}]
verified=dict(r['sourceHashesAtStart']);resolutions=[]
for p in r['sourcesChangedDuringRun']:
 if p in refresh['sourceHashesAtEnd'] and refresh_current and current[p]==refresh['sourceHashesAtEnd'][p]:
  verified[p]=current[p];resolutions.append({'path':p,'method':'SUCCESSFUL_FOCUSED_COMMAND_RERUN','evidencePath':refresh_path,'evidenceSha256':sha(refresh_path),'verifiedSha256':current[p]})
for snap in r.get('inputAssetSnapshots',[]):
 p=snap['inputPath'];snapshot_current=sha(snap['snapshotPath'])==snap['snapshotSha256']==snap['inputSha256'];source_current=sha(p)==snap['currentInputSha256'];field=snap['consumedFieldUnchanged'] and snap['consumedFieldSha256Before']==snap['consumedFieldSha256After'];snap['snapshotStillMatches']=snapshot_current;snap['currentInputStillMatches']=source_current
 if snapshot_current and source_current and field:
  verified[p]=current[p];resolutions.append({'path':p,'method':'EXACT_CONSUMED_FIXTURE_FIELD_EQUALITY_AFTER_REPORT_REGENERATION','consumer':snap['consumer'],'consumedField':snap['consumedField'],'consumedFieldSha256':snap['consumedFieldSha256After'],'snapshotPath':snap['snapshotPath'],'snapshotSha256':snap['snapshotSha256'],'verifiedCurrentReportSha256':current[p]})
r['sourceChangeResolutions']=resolutions
r['lastVerifiedSourceHashes']=verified
r['unrevalidatedSourceChanges']=[p for p,h in current.items() if verified.get(p)!=h]
r['currentSourceVerificationPass']=not r['unrevalidatedSourceChanges'] and all(v['pass'] for v in r['unitSuites']+r['nativeSuites'])
r['singleUnchangedSourceEpoch']=False
r['passBasis']='Combined successful recorded source epochs, with original source drift preserved, focused MainEntry revalidation, and exact equality of the only generated fixture field consumed by the observable native test.'
r['unitReportedChecks']=sum(v['reportedCheckCount'] or 0 for v in r['unitSuites'])
r['unitSuitesWithoutStructuredCheckCounts']=[v['test'] for v in r['unitSuites'] if v['reportedCheckCount'] is None]
r['unitReportedChecksIsCompleteTotal']=not r['unitSuitesWithoutStructuredCheckCounts']
r['nativeReportedChecks']=sum(v['reportedCheckCount'] or 0 for v in r['nativeSuites'])
r['allUnitCommandsPass']=all(v['pass'] for v in r['unitSuites'])
r['allNativeCommandsPass']=all(v['pass'] for v in r['nativeSuites'])
for phase in r['phases']:
 matching=[v for v in r['unitSuites']+r['nativeSuites'] if v['command'] in phase['commands']]
 phase['allCommandsPass']=all(v['pass'] for v in matching)
 if phase.get('pass') is False and phase['allCommandsPass']:
  phase['recordedPassFailureReason']='The broad dependency snapshot changed during this phase; command outputs all passed. The final report records separate source-change resolutions without replacing this original phase result.'
r['adversarialModuleIncluded']=True
r['status']='COMPLETED_WITH_RECORDED_SOURCE_REFRESH'
r['finishedAtUnix']=time.time();r['finishedAtUTC']=datetime.datetime.now(datetime.timezone.utc).isoformat()
r['pass']=r['currentSourceVerificationPass'] and len(r['unitSuites'])==23 and len(r['nativeSuites'])==13
r['harnessScripts']={p:sha(p) for p in ['.cache/universal/run_integration377_base.py','.cache/universal/run_integration377_adversarial.py','.cache/universal/finalize_integration377_base.py']}
OUT.write_text(json.dumps(r,indent=2)+'\n')
print(json.dumps({'pass':r['pass'],'unitSuites':len(r['unitSuites']),'unitReportedChecks':r['unitReportedChecks'],'unitCountIncomplete':not r['unitReportedChecksIsCompleteTotal'],'nativeSuites':len(r['nativeSuites']),'nativeReportedChecks':r['nativeReportedChecks'],'currentSourceVerificationPass':r['currentSourceVerificationPass'],'singleUnchangedSourceEpoch':r['singleUnchangedSourceEpoch'],'sourcesChangedDuringRun':r['sourcesChangedDuringRun'],'unrevalidatedSourceChanges':r['unrevalidatedSourceChanges'],'reportSha256':sha(str(OUT.relative_to(ROOT)))},indent=2))
if not r['pass']:raise SystemExit(1)

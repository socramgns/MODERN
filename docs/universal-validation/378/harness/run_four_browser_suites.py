from pathlib import Path
import subprocess, hashlib, json, datetime, time, sys
ROOT=Path('/workspace/MODERN-universal')
OUT=ROOT/'.cache/universal/378'
HTML=ROOT/'dist/Analizador_YuGiOh_Desarrollo_378_candidate.html'
EXPECTED='f8dfa216032be47b42cc38423d74eebadf10fabf15816926d42929fd84cfec57'
SUITES=[
 ('samples','universal_samples_browser.py',26,[]),
 ('history','universal_history_browser.py',26,[]),
 ('ocg','universal_ocg_browser.py',23,['.cache/universal/ocg-native-report.json']),
 ('traditional','universal_traditional_browser.py',25,['.cache/universal/traditional-native-report.json'])]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
report={'schema':'ygo-browser-four-suite-execution/v1','pass':False,'startedAt':now(),'html':str(HTML),'htmlSha256':EXPECTED,'nativeEngineMocked':False,'suites':[],'universalCertified':False}
manifest=OUT/'four-browser-execution-378.json'
def save():manifest.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
save()
for name,test,count,fixtures in SUITES:
 source=ROOT/'tests'/test
 assert sha(HTML)==EXPECTED,'Frozen candidate changed'
 hashes={str(path.relative_to(ROOT)):sha(path) for path in [source]+[ROOT/n for n in fixtures]}
 target=OUT/(name+'-browser-report.json')
 assert not target.exists(),'Report already exists: '+str(target)
 argv=[sys.executable,'-u',str(source),'--html',str(HTML),'--report',str(target)]
 row={'suite':name,'argv':argv,'startedAt':now(),'startedEpoch':time.time(),'inputSha256AtStart':hashes,'htmlSha256AtStart':sha(HTML),'pass':False}
 report['suites'].append(row);save()
 print('START '+test,flush=True)
 with (OUT/(name+'-browser.log')).open('w') as log:
  process=subprocess.Popen(argv,cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
  for line in process.stdout:
   log.write(line);log.flush();print(line,end='',flush=True)
  code=process.wait()
 row.update({'finishedAt':now(),'finishedEpoch':time.time(),'exitCode':code,'htmlSha256AtEnd':sha(HTML),'inputSha256AtEnd':{n:sha(ROOT/n) for n in hashes}})
 if target.exists():
  data=json.loads(target.read_text())
  row.update({'report':str(target.relative_to(ROOT)),'reportSha256':sha(target),'checks':len(data.get('checks',[])),'reportPass':data.get('pass'),'reportHtmlSha256':data.get('htmlSha256'),'nativeEngineMocked':data.get('nativeEngineMocked'),'pageErrors':data.get('pageErrors')})
  row['pass']=(code==0 and data.get('pass') is True and data.get('htmlSha256')==EXPECTED and data.get('nativeEngineMocked') is False and not data.get('pageErrors') and len(data.get('checks',[]))==count and all(c.get('pass') is True for c in data.get('checks',[])) and row['inputSha256AtEnd']==hashes and row['htmlSha256AtEnd']==EXPECTED)
 save()
 assert row['pass'], 'Suite failed: '+test
 print('FINISHED '+test+' '+str(count)+'/'+str(count),flush=True)
report.update({'pass':True,'finishedAt':now(),'checks':sum(r['checks'] for r in report['suites'])});save()
print('FOUR_BROWSER_SUITES_PASS_100',flush=True)

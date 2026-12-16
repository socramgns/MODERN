from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import concurrent.futures,functools,threading,subprocess,json,time,sys,hashlib
ROOT=Path('/workspace/MODERN-r36');BASE=Path('/workspace/r36-fix-validation/aux');OUT=BASE/sys.argv[1];OUT.mkdir(exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
commands=[('accessibility_updates_r26','tests/accessibility_updates_r26.py',['--url',url],'tests/accessibility-updates-r26-results.json'),('supported_search','tests/supported_search_probe.py',[url],'tests/supported-search-results.json')]
def run(spec):
 name,file,args,result=spec;start=time.monotonic()
 try:
  p=subprocess.run(['python3',file,*args],cwd=ROOT,capture_output=True,text=True,timeout=300)
  log=p.stdout+'\n'+p.stderr;code=p.returncode
 except subprocess.TimeoutExpired as e:
  log=str(e.stdout)+'\n'+str(e.stderr);code=-1
 (OUT/(name+'.log')).write_text(log)
 rp=ROOT/result
 if rp.exists():(OUT/(name+'-results.json')).write_bytes(rp.read_bytes())
 row={'name':name,'pass':code==0,'returncode':code,'seconds':round(time.monotonic()-start,2)}
 print(json.dumps(row),flush=True);return row
try:
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:rows=list(executor.map(run,commands))
 report={'pass':all(x['pass']for x in rows),'sourceCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),'htmlSha256':hashlib.sha256((ROOT/'Analizador_YuGiOh.html').read_bytes()).hexdigest(),'suites':rows}
 (OUT/'receipt.json').write_text(json.dumps(report,indent=2)+'\n')
finally:server.shutdown();server.server_close()

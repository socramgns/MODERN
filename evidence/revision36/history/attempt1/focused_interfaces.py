from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import functools,threading,subprocess,json,time
ROOT=Path('/workspace/MODERN-r36');OUT=Path('/workspace/r36-validation/focused-interfaces');OUT.mkdir(exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT/'dist')));threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
commands=[('examples','tests/release5_browser.py'),('keyboard','tests/accessibility_workflow.py'),('a11y','tests/accessibility_r23.py'),('traditional','tests/traditional_ui_r29.py'),('ui_persistence','tests/ui_probe.py')]
rows=[]
try:
 for name,file in commands:
  start=time.monotonic();r=subprocess.run(['python3',file,'--url',url],cwd=ROOT,capture_output=True,text=True,timeout=600)
  (OUT/(name+'.log')).write_text(r.stdout+'\n'+r.stderr);rows.append({'name':name,'pass':r.returncode==0,'returncode':r.returncode,'seconds':round(time.monotonic()-start,2)});print(json.dumps(rows[-1]),flush=True)
  (OUT/'receipt.json').write_text(json.dumps({'pass':all(x['pass']for x in rows),'complete':len(rows)==len(commands),'suites':rows},indent=2)+'\n')
finally:server.shutdown();server.server_close()

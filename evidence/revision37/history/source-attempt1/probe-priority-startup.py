from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
import functools,threading,json,shutil,hashlib
ROOT=Path('/workspace/MODERN-r37');BASE=Path('/workspace/r37-release-validation')
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
s=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=s.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox'])
  try:
   page=b.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:'+str(s.server_port)+'/') else r.abort())
   response=page.goto('http://127.0.0.1:'+str(s.server_port)+'/Analizador_YuGiOh.html')
   page.wait_for_function('window.YGOTriggerOrder&&window.YGOMirrorjadeDeparture&&window.YGOUpdates?.status().ready',timeout=90000)
   result=page.evaluate('()=>({build:YGO_BUILD_MANIFEST.buildId,albaz:YGOAlbazFusion.capabilities(),effects:YGOPriorityChain.capabilities().effects.map(x=>x.id),triggers:YGOTriggerOrder.capabilities().profiles.map(x=>x.kind)})')
   result.update(htmlSha256=hashlib.sha256(response.body()).hexdigest(),pageErrors=errors,sourceInjection=False)
   (BASE/'priority-startup-probe.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
   print(json.dumps({'albazDeclared':result['albaz'].get('priorityAdapter'),'actualAlbazRegistered':'PRIORITY_ALBAZ_FUSION' in result['effects'],'effectCount':len(result['effects']),'pageErrors':errors}))
  finally:b.close()
finally:s.shutdown();s.server_close()

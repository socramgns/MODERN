from pathlib import Path
import functools,json,threading,hashlib
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
import sys
ROOT=Path('/workspace/MODERN-r36');sys.path.insert(0,str(ROOT/'tests'))
from compatibility_browser import wait_ready
from ui_tools import open_analysis_tools
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT/'dist')));threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
report={'scope':'READ_ONLY_EVENT_OBSERVATION_NOT_ACCEPTANCE','runs':[]}
try:
 with sync_playwright()as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  report['browserVersion']=browser.version
  for i in range(3):
   c=browser.new_context();c.route('**/*',lambda route:route.continue_()if route.request.url==url else route.abort());page=c.new_page();page.goto(url,wait_until='domcontentloaded');open_analysis_tools(page);wait_ready(page,require_boot=True)
   page.evaluate('''()=>{window.__fixtureObservation=[];let last=null;const snapshot=(event)=>{const text=JSON.stringify(BANLIST_PROFILES.tcg.data);let h=2166136261;for(const ch of text)h=Math.imul(h^ch.charCodeAt(0),16777619);const value={event,at:performance.now(),context:YGOUIState.contextVersion,catalogue:YGODataCatalog.status().cardsSha256,deck:YGOComboEngine.deckFingerprint(deckState),banHash:h>>>0,banDate:BANLIST_PROFILES.tcg.date,banNull:BANLIST_PROFILES.tcg.data.filter(x=>x.id===null).length,opening:YGOComboWorkbench.report().openingIds,status:document.getElementById('ygoCausalStatus').textContent,stack:Error().stack.split('\\n').slice(0,6).join('\\n')};const signature=JSON.stringify([value.context,value.catalogue,value.deck,value.banHash,value.opening,value.status]);if(signature!==last){last=signature;__fixtureObservation.push(value);}};for(const name of ['ygo-ui-state-updated','ygo-format-snapshot-updated','ygo-catalog-updated','ygo-updates-status','ygo-combo-scenario-updated'])addEventListener(name,()=>snapshot(name));snapshot('BASELINE');}''')
   c.set_offline(True);c.set_offline(False);page.locator('#ygoCausalFile').set_input_files(str(ROOT/'examples/Arquetipo_Invoked.json'))
   page.wait_for_function("document.getElementById('ygoCausalFile').value===''",timeout=15000)
   page.wait_for_timeout(3000)
   obs=page.evaluate('()=>({events:__fixtureObservation,opening:YGOComboWorkbench.report().openingIds,status:document.getElementById("ygoCausalStatus").textContent})');report['runs'].append(obs);c.close()
  browser.close()
finally:
 server.shutdown();server.server_close()
Path('/workspace/r36-fix-validation/webkit-fixture/trace.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'runs':len(report['runs']),'openings':[x['opening']for x in report['runs']],'events':[len(x['events'])for x in report['runs']]}))

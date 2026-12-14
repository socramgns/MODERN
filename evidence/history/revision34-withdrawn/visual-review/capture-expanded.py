from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit
import functools,hashlib,json,shutil,threading
from playwright.sync_api import sync_playwright
ROOT=Path('/workspace/MODERN-r34');BASE=Path('/workspace/r34-validation/visual-review');cfg=json.loads(Path('/workspace/r34-validation/source.json').read_text())
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin='127.0.0.1:'+str(server.server_port)
report={'schema':'ygo-r34-native-select-visual-followup/v1','buildId':cfg['buildId'],'htmlSha256':cfg['htmlSha256'],'viewportWidth':320,'physicalDevice':False,'existingSuitesRerun':False,'sourceInjection':False,'applicationApisReplaced':False,'captures':[]}
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox']);context=browser.new_context(viewport={'width':320,'height':1000});context.route('**/*',lambda r:r.continue_() if urlsplit(r.request.url).netloc==origin else r.abort());page=context.new_page();r=page.goto('http://'+origin+'/Analizador_YuGiOh.html',wait_until='domcontentloaded');assert hashlib.sha256(r.body()).hexdigest()==cfg['htmlSha256']
  page.wait_for_function('document.getElementById("ygoExampleSelect")?.options.length===35',timeout=90000);select=page.locator('#ygoExampleSelect');parents=select.locator('xpath=ancestor::details').all()
  for parent in parents:
   if not parent.evaluate('(el)=>el.open'):parent.locator('summary').first.click()
  select.select_option('blackout-normal');page.locator('#ygoExampleLoad').click();page.wait_for_function('document.querySelectorAll("#ygoExampleInstructions li").length===7')
  instructions=page.locator('#ygoExampleInstructions');instructions.scroll_into_view_if_needed();path=BASE/'mobile-virtual-blackout-instructions.png';instructions.screenshot(path=str(path));report['captures'].append(str(path));report['instructionsText']=instructions.inner_text()
  page.locator('#ygoDuelActionFilter').fill('Blackout');actions=page.locator('#ygoDuelActions');actions.scroll_into_view_if_needed();actions.click();path=BASE/'mobile-virtual-blackout-expanded-select.png';page.screenshot(path=str(path));report['captures'].append(str(path));report['optionText']=actions.locator('option').all_text_contents();report['actionHasTitle']=actions.get_attribute('title');page.keyboard.press('Escape');browser.close()
 report['capturePass']=True
finally:server.shutdown();server.server_close();(BASE/'expanded-capture-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'capturePass':report.get('capturePass'),'captures':len(report['captures'])}))

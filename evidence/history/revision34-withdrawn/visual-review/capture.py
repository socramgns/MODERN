from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit
import functools,hashlib,json,os,shutil,threading,time,traceback
from playwright.sync_api import sync_playwright
ROOT=Path('/workspace/MODERN-r34');BASE=Path('/workspace/r34-validation/visual-review')
cfg=json.loads(Path('/workspace/r34-validation/source.json').read_text());artifact=ROOT/'Analizador_YuGiOh.html'
sha=lambda data:hashlib.sha256(data).hexdigest()
assert sha(artifact.read_bytes())==cfg['htmlSha256']
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();origin='127.0.0.1:'+str(server.server_port);url='http://'+origin+'/Analizador_YuGiOh.html'
report={'schema':'ygo-r34-new-ui-visual-captures/v1','sourceCommit':cfg['sourceCommit'],'buildId':cfg['buildId'],'htmlSha256':cfg['htmlSha256'],'bytes':cfg['bytes'],'transport':'NATIVE_PRIVATE_HTTP_FOREIGN_REQUESTS_BLOCKED','sourceInjection':False,'applicationApisReplaced':False,'physicalDevicesTested':False,'assistiveTechnologyTested':False,'existingSuitesRerun':False,'visualInspectionPending':True,'captures':[],'pageErrors':[],'foreignRequestsBlocked':[],'pass':False}

def ancestors(locator):
 for parent in locator.locator('xpath=ancestor::details').all():
  if not parent.evaluate('(el)=>el.open'):parent.locator('summary').first.click()

def capture(page,name,locator=None):
 path=BASE/(name+'.png')
 if locator:locator.screenshot(path=str(path),animations='disabled')
 else:page.screenshot(path=str(path),animations='disabled')
 report['captures'].append({'path':str(path),'sha256':sha(path.read_bytes()),'bytes':path.stat().st_size})

def geometry(page,selector):
 return page.locator(selector).evaluate('(el)=>({width:el.getBoundingClientRect().width,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,overflowX:getComputedStyle(el).overflowX})')
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('YGO_CHROMIUM') or shutil.which('chromium'),headless=True,args=['--no-sandbox']);report['engineVersion']=browser.version
  for name,width in [('desktop',1440),('mobile-virtual',320)]:
   context=browser.new_context(accept_downloads=True,viewport={'width':width,'height':1000},device_scale_factor=1)
   def route(route):
    if urlsplit(route.request.url).netloc==origin:route.continue_()
    else:
     u=urlsplit(route.request.url);report['foreignRequestsBlocked'].append(u.scheme+'://'+u.netloc+u.path);route.abort()
   context.route('**/*',route);page=context.new_page();page.on('pageerror',lambda error:report['pageErrors'].append(str(error)))
   response=page.goto(url,wait_until='domcontentloaded');assert response.status==200 and sha(response.body())==cfg['htmlSha256']
   page.wait_for_function('window.YGOFormatDossiersUI?.status().mounted && document.getElementById("ygoExampleSelect")?.options.length===35 && window.YGOUpdates?.status().ready',timeout=90000)
   actual=page.evaluate('()=>YGO_BUILD_MANIFEST.buildId');assert actual==cfg['buildId']
   automatic=page.locator('#ygoUpdatesAutomatic');ancestors(automatic)
   if automatic.is_checked():automatic.uncheck();page.wait_for_function('YGOUpdates.status().automatic===false')
   select=page.locator('#ygoExampleSelect');ancestors(select);select.select_option('blackout-normal');page.locator('#ygoExampleLoad').click()
   page.wait_for_function('document.querySelectorAll("#ygoExampleInstructions li").length===7 && document.querySelectorAll("#ygoDuelActions option").length>0',timeout=30000)
   menu=select.locator('xpath=ancestor::details[1]');capture(page,name+'-blackout-example',menu)
   page.locator('#ygoDuelActionFilter').fill('Blackout')
   page.locator('#ygoDuelActions').scroll_into_view_if_needed();capture(page,name+'-blackout-actions')
   section=page.locator('#ygoFormatDossiers');ancestors(section)
   if not section.evaluate('(el)=>el.open'):section.locator('summary').first.click()
   page.locator('#ygoFormatDossierFormat').select_option('speedDuel')
   page.locator('#ygoFormatDossierFile').set_input_files(str(ROOT/'tests/fixtures/dossiers-r34/retained-five-cid-unresolved.json'))
   page.wait_for_function('document.getElementById("ygoFormatDossierFile").value==="" && YGOFormatDossiersUI.status().pending && !YGOFormatDossiersUI.status().busy',timeout=60000)
   capture(page,name+'-dossier-preview',section)
   page.locator('#ygoFormatDossierInstall').scroll_into_view_if_needed();capture(page,name+'-dossier-controls')
   report[name]={'viewportWidth':width,'exampleInstructionCount':page.locator('#ygoExampleInstructions li').count(),'dossierPreviewText':page.locator('#ygoFormatDossierPreview').inner_text(),'dossierGeometry':geometry(page,'#ygoFormatDossiers'),'actionSelectGeometry':geometry(page,'#ygoDuelActions'),'bodyWidth':page.evaluate('()=>({innerWidth,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth})'),'mobileIsVirtualViewportOnly':width==320}
   context.close()
  browser.close()
 report['capturePass']=True
except Exception as e:
 report['error']={'type':type(e).__name__,'message':str(e),'traceback':traceback.format_exc()};report['capturePass']=False
finally:
 server.shutdown();server.server_close();report['artifactUnchangedAtEnd']=sha(artifact.read_bytes())==cfg['htmlSha256'];(BASE/'capture-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'capturePass':report['capturePass'],'captures':len(report['captures']),'error':report.get('error')}),flush=True)
raise SystemExit(0 if report['capturePass'] else 1)

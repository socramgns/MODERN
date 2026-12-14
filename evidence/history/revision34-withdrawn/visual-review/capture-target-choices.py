from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit
import functools,hashlib,json,shutil,threading
from playwright.sync_api import sync_playwright
ROOT=Path('/workspace/MODERN-r34');BASE=Path('/workspace/r34-validation/visual-review');cfg=json.loads(Path('/workspace/r34-validation/source.json').read_text())
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin='127.0.0.1:'+str(server.server_port)
rpt={'schema':'ygo-r34-target-choice-visual-followup/v1','buildId':cfg['buildId'],'htmlSha256':cfg['htmlSha256'],'sourceInjection':False,'applicationApisReplaced':False,'viewportWidth':320,'physicalDevice':False,'fixture':'MODIFIED_DECLARED_EXAMPLE_WITH_ONE_ADDITIONAL_REAL_INVENTORY_NORMAL_OPPONENT_CARD','fixtureIsPlayedHistory':False,'existingSuitesRerun':False}
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox']);context=browser.new_context(viewport={'width':320,'height':1000});context.route('**/*',lambda r:r.continue_() if urlsplit(r.request.url).netloc==origin else r.abort());page=context.new_page();r=page.goto('http://'+origin+'/Analizador_YuGiOh.html',wait_until='domcontentloaded');assert hashlib.sha256(r.body()).hexdigest()==cfg['htmlSha256']
  page.wait_for_function('document.getElementById("ygoExampleSelect")?.options.length===35',timeout=90000)
  fixture=page.evaluate('''()=>{const value=YGOScenarioExamples.get('blackout-normal');const used=new Set(value.setup.placements.filter(p=>p.player===1).map(p=>p.cardId));const id=value.opponentRemainingDeckIds.find(id=>{const c=YGOComboEngine.helpers.lookup(id);return !used.has(id)&&(c.typeBits&17)===17&&!((c.typeBits||0)&0x1000000)});return{value,additionalId:id};}''');value=fixture['value'];assert fixture['additionalId'];value['setup']['placements'].append({'player':1,'from':'deck','cardId':fixture['additionalId'],'zone':'monster','zoneIndex':2,'faceUp':True,'position':'ATTACK','summonTurn':1});rpt['additionalCardId']=fixture['additionalId']
  file=page.locator('#ygoCausalFile')
  for parent in file.locator('xpath=ancestor::details').all():
   if not parent.evaluate('(el)=>el.open'):parent.locator('summary').first.click()
  file.set_input_files({'name':'blackout-three-opponent-visual-fixture.json','mimeType':'application/json','buffer':json.dumps(value).encode()});page.wait_for_function('document.getElementById("ygoCausalFile").value===""');page.locator('#ygoDuelInitialize').click();page.wait_for_function('YGOAdvancedWorkbench.report().current?.zones[1].monster.length===3',timeout=30000)
  page.locator('#ygoDuelActionFilter').fill('Blackout');actions=page.locator('#ygoDuelActions');actions.scroll_into_view_if_needed();rpt['optionTexts']=actions.locator('option').all_text_contents();assert len(rpt['optionTexts'])==3;rpt['actionTitle']=actions.get_attribute('title');rpt['describedBy']=actions.get_attribute('aria-describedby');rpt['labelOrChoicePreview']=page.locator('#ygoDuelActionCount').inner_text();actions.click();page.screenshot(path=str(BASE/'mobile-virtual-blackout-three-target-options.png'));page.keyboard.press('Escape');browser.close()
 rpt['capturePass']=True
finally:server.shutdown();server.server_close();(BASE/'target-choice-capture-report.json').write_text(json.dumps(rpt,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'capturePass':rpt.get('capturePass'),'options':len(rpt.get('optionTexts',[]))}))

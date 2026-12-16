from pathlib import Path
import sys,json,hashlib,functools,threading,os
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
ROOT=Path('/workspace/MODERN-r36');OUT=Path('/workspace/r36-validation');REF=Path('/workspace/attachments/2eb33f28-7d61-4b7f-84d6-21d085b0353d/Calculadora_de_Barajas_YuGiOh_Alpha_1285.html')
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT/'dist')));threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
metrics="""()=>Object.fromEntries(['.combo-toolbar','.combo-workbench-grid','.combo-cards-pane','#comboDeckCards','.header','.top','#name','.formats','#archetypeDropdown','#date','#mainYdkStatus','#alpha306LoadDeck','.scoreHead','#composition','.radarBox','.bottom','#catalog','#deckList','#comboWorkbench','#comboVisualTop5','#comboEndBoard','#ygoLab'].map(key=>{const e=document.querySelector(key),b=e?.getBoundingClientRect();return[key,b?{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}:null]}))"""
report={'reference':json.loads((OUT/'iteration1/inspection.json').read_text())['reference'],'candidate':{},'errors':[]}
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  for name in ['reference','candidate']:
   for width,height in [(390,844)]:
    context=browser.new_context(viewport={'width':width,'height':height});page=context.new_page();page.set_default_timeout(90000)
    page.on('pageerror',lambda e:report['errors'].append(str(e)))
    url=base+('/reference.html' if name=='reference' else '/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html')
    def route(r):
     if name=='reference' and r.request.url==url:r.fulfill(status=200,content_type='text/html; charset=utf-8',body=REF.read_bytes())
     elif urlsplit(r.request.url).netloc==urlsplit(base).netloc:r.continue_()
     else:r.abort()
    context.route('**/*',route);page.goto(url,wait_until='domcontentloaded',timeout=90000)
    if name=='candidate':
     page.wait_for_function('window.YGOUpdates&&window.YGOAdvancedWorkbench&&window.YGOReferenceView')
     page.evaluate('async()=>{await YGOUpdates.ready;await YGOAdvancedWorkbench.ready;await YGOUpdates.configure({automatic:false});YGOReferenceView.refresh()}')
    else:page.evaluate('async()=>{await window.__YGO_ENGINE_READY}')
    page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    value={'anchors':page.evaluate(metrics),'toolsOpen':page.evaluate('()=>!!document.getElementById("ygoToolsPanel")?.open'),'bodyWidth':page.evaluate('()=>document.documentElement.scrollWidth')}
    if name=='candidate' and width==1440:
     value['snapshotsBefore']=page.evaluate('()=>Object.fromEntries(Object.keys(YGOFormats.policies).map(k=>[k,YGOFormats.getSnapshot(k)?.identity||null]))')
     page.reload(wait_until='domcontentloaded',timeout=90000);page.wait_for_function('window.YGOUpdates&&window.YGOAdvancedWorkbench&&window.YGOReferenceView')
     page.evaluate('async()=>{await YGOUpdates.ready;await YGOAdvancedWorkbench.ready;YGOReferenceView.refresh()}')
     value['snapshotsAfter']=page.evaluate('()=>Object.fromEntries(Object.keys(YGOFormats.policies).map(k=>[k,YGOFormats.getSnapshot(k)?.identity||null]))')
     value['snapshotReloadExact']=value['snapshotsBefore']==value['snapshotsAfter']
    page.screenshot(path=str(OUT/f'component-{name}-{width}.png'),full_page=True,animations='disabled')
    report[name][str(width)]=value
    print(name,width,'ready',value['toolsOpen'],flush=True)
    if name=='candidate':
     page.locator('#ygoToolsToggle').click();page.wait_for_function('document.getElementById("ygoToolsPanel").open')
     value['toolsAccessible']=page.locator('#ygoAdvancedWorkbench').is_visible() and page.locator('#ygoFormatEditor').is_visible()
     page.screenshot(path=str(OUT/f'tools-{width}.png'),animations='disabled')
    context.close()
  browser.close()
finally:
 server.shutdown();server.server_close()
 for width in ['1440','390']:
  if width not in report['candidate'] or width not in report['reference']:continue
  aa,bb=report['reference'][width]['anchors'],report['candidate'][width]['anchors']
  report['candidate'][width]['anchorDifferences']={k:{'reference':aa[k],'candidate':bb[k]} for k in aa if aa[k]!=bb[k]}
 (OUT/'components.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({'errors':report['errors'],'diffs':{k:list(v.get('anchorDifferences',{})) for k,v in report['candidate'].items()},'reload':report['candidate'].get('1440',{}).get('snapshotReloadExact')}))

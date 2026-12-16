from pathlib import Path
import sys, json, os, hashlib
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/workspace/MODERN-r36/tests')
from browser_offline import new_offline_page

ROOT = Path('/workspace/r36-validation/visual-reference')
DOCS = {
    'alpha1285': Path('/workspace/attachments/2eb33f28-7d61-4b7f-84d6-21d085b0353d/Calculadora_de_Barajas_YuGiOh_Alpha_1285.html'),
    'r35': ROOT / 'r35-baseline.html',
}
METRICS = r'''() => {
 const sel = e => e.id ? '#'+e.id : e.tagName.toLowerCase()+ (e.className && typeof e.className==='string' ? '.'+e.className.trim().split(/\s+/).join('.') : '');
 const visible=e=>!!(e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');
 const data = e => {let b=e.getBoundingClientRect(),s=getComputedStyle(e);return {selector:sel(e),tag:e.tagName,id:e.id,class:e.className,x:Math.round(b.x*100)/100,y:Math.round((b.y+scrollY)*100)/100,w:Math.round(b.width*100)/100,h:Math.round(b.height*100)/100,display:s.display,position:s.position,font:s.font,fontSize:s.fontSize,color:s.color,bg:s.backgroundColor,border:s.border,borderRadius:s.borderRadius,margin:s.margin,padding:s.padding,gridTemplateColumns:s.gridTemplateColumns,text:(e.innerText||'').replace(/\s+/g,' ').trim().slice(0,240)};};
 const anchors=['.app','.header','.headerTitle','.headerTitle h1','.top','.scorePanel','.scoreHead','.radarBox','.radarWrap','.bottom','#deckName','#deckInfo','#deckArea','#deckContent','#ygoComboWorkbench','#ygoAdvancedWorkbench','#ygoDataSourcePanel'];
 let aa={};for(const s of anchors){let es=[...document.querySelectorAll(s)];if(es.length)aa[s]=es.map(data);}
 return {url:location.href,title:document.title,offline:!navigator.onLine,viewport:{w:innerWidth,h:innerHeight},body:{w:document.body.scrollWidth,h:document.body.scrollHeight},anchors:aa,appChildren:[...document.querySelector('.app')?.children||[]].filter(visible).map(data),topChildren:[...document.querySelector('.top')?.children||[]].filter(visible).map(data),headings:[...document.querySelectorAll('h1,h2,h3,h4,.boxTitle,summary')].filter(visible).map(data),sections:[...document.querySelectorAll('section,[role=region],.panel')].filter(visible).map(data),styles:[...document.querySelectorAll('style')].map(e=>({id:e.id,bytes:e.textContent.length})),scripts:[...document.querySelectorAll('script[src]')].map(e=>e.src),fixed:[...document.querySelectorAll('body *')].filter(e=>visible(e)&&['fixed','sticky'].includes(getComputedStyle(e).position)).map(data),controls:[...document.querySelectorAll('button,input,select,textarea')].filter(visible).slice(0,160).map(data)};
}'''

with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 report={'engine':browser.version,'mode':'private route-fulfilled HTTP + native offline via tests/browser_offline.py','documents':{}}
 for name,path in DOCS.items():
  html=path.read_bytes()
  report['documents'][name]={'sha256':hashlib.sha256(html).hexdigest(),'bytes':len(html),'captures':{}}
  for device,size in [('desktop',{'width':1440,'height':1000}),('mobile',{'width':390,'height':844})]:
   context=browser.new_context(viewport=size,device_scale_factor=1,accept_downloads=False)
   target=f'http://127.0.0.1:8765/{name}.html'
   blocked=[]; errors=[]
   def deliver(route):
    if route.request.url==target:
     route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
    else:
     blocked.append(route.request.url);route.abort()
   context.route('**/*',deliver)
   page=new_offline_page(context)
   page.on('pageerror',lambda error:errors.append(str(error)))
   response=page.goto(target,wait_until='domcontentloaded',timeout=60000)
   page.wait_for_timeout(3500)
   metrics=page.evaluate(METRICS)
   metrics['pageErrors']=errors; metrics['blockedRequests']=blocked
   metrics['responseSha256']=hashlib.sha256(response.body()).hexdigest()
   prefix=ROOT/f'{name}-{device}'
   page.screenshot(path=str(prefix)+'-viewport.png',animations='disabled')
   page.screenshot(path=str(prefix)+'-full.png',full_page=True,animations='disabled')
   Path(str(prefix)+'-metrics.json').write_text(json.dumps(metrics,ensure_ascii=False,indent=2)+'\n')
   report['documents'][name]['captures'][device]={'body':metrics['body'],'pageErrors':errors,'blockedRequests':len(blocked),'metrics':str(prefix)+'-metrics.json'}
   print(name,device,metrics['body'],'errors',len(errors),'blocked',len(blocked),flush=True)
   context.close()
 browser.close()
 (ROOT/'capture-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')

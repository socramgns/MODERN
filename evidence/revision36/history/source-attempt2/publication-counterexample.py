from pathlib import Path
import functools,json,threading,hashlib,sys
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=Path('/workspace/MODERN-r36');sys.path.insert(0,str(ROOT/'tests'))
from compatibility_browser import wait_ready
from ui_tools import open_analysis_tools
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT/'dist')));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
report={'scope':'PUBLIC_API_FAILED_PROVIDER_PUBLICATION_AND_UI_REFRESH_COUNTEREXAMPLE_NOT_ACCEPTANCE','applicationApisReplaced':False,'sourceBytesChanged':False,'remoteResponsesMocked':False,'foreignRequestsAborted':True,'checks':[]}
try:
 with sync_playwright()as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);report['engineVersion']=browser.version;c=browser.new_context();c.route('**/*',lambda route:route.continue_()if route.request.url==url else route.abort());page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));response=page.goto(url,wait_until='domcontentloaded');report['htmlSha256']=hashlib.sha256(response.body()).hexdigest();open_analysis_tools(page);wait_ready(page,require_boot=True);report['configured']=page.evaluate('async()=>{await YGOUpdates.ready;return await YGOUpdates.configure({automatic:false})}')
  page.locator('#ygoCausalFile').set_input_files(str(ROOT/'examples/Arquetipo_Invoked.json'));page.wait_for_function("document.getElementById('ygoCausalFile').value===''&&YGOComboWorkbench.report().openingIds[0]===86120751",timeout=15000)
  result=page.evaluate('''async()=>{
    const binding=()=>({deck:YGOComboEngine.deckFingerprint(deckState),contextVersion:YGOUIState.contextVersion,
      format:YGOAlpha973.activeFormatKey(),catalogue:YGO_CATALOG_MANIFEST.cardsSha256,
      banDate:BANLIST_PROFILES.tcg.date,rawBanlist:JSON.stringify(BANLIST_PROFILES.tcg.data),
      managedIdentity:YGOFormats.getSnapshot('tcg').identity});
    const before={binding:binding(),report:YGOComboWorkbench.report(),publishing:YGOUpdates.isPublishing};
    let active=false,finished=false;
    const published=new Promise((resolve,reject)=>{
      const listener=()=>{if(YGOUpdates.isPublishing){removeEventListener('ygo-updates-status',listener);active=true;resolve();}};
      addEventListener('ygo-updates-status',listener);
      const timeout=setTimeout(()=>{removeEventListener('ygo-updates-status',listener);reject(Error('PUBLICATION_NOT_OBSERVED'));},10000);
      addEventListener('ygo-updates-status',()=>{if(active)clearTimeout(timeout)},{once:true});
    });
    const pending=YGOUpdates.check({force:true,catalogue:false,formats:true,application:false});
    await published;
    const whilePublishing={binding:binding(),publishing:YGOUpdates.isPublishing};
    YGOUIState.sync();
    const immediatelyAfterUiRefresh={binding:binding(),report:YGOComboWorkbench.report(),publishing:YGOUpdates.isPublishing};
    const update=await pending;
    const after={binding:binding(),report:YGOComboWorkbench.report(),publishing:YGOUpdates.isPublishing};
    return{before,whilePublishing,immediatelyAfterUiRefresh,update,after,
      sameFullBinding:JSON.stringify(before.binding)===JSON.stringify(after.binding),
      initialOpening:before.report.openingIds,finalOpening:after.report.openingIds,
      nativePublicationObserved:active};
  }''');report.update(result);report['pageErrors']=errors;c.close();browser.close()
except Exception as e:report['error']=str(e)
finally:server.shutdown();server.server_close()
Path('/workspace/r36-fix-validation/webkit-fixture/publication-control.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:report.get(k)for k in ['sameFullBinding','initialOpening','finalOpening','nativePublicationObserved','pageErrors','error']}))

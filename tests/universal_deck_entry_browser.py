#!/usr/bin/env python3
"""Exercise the real CALCULAR button in the delivered single-file HTML.

No scorer, sampler, workbench, native engine, replay or DOM events are replaced.
External requests are blocked; this is localhost HTTP, not file-mode evidence.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]


def main(html,report_path):
    checks,errors=[],[]
    completed=False
    def check(name,passed,detail=None):
        row={'name':name,'pass':bool(passed)}
        if detail is not None:row['detail']=detail
        checks.append(row);print(('PASS ' if passed else 'FAIL ')+name,flush=True)
        assert passed,(name,detail)
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path!='/analyzer.html':self.send_error(404);return
            data=html.read_bytes();self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
        def log_message(self,*_args):pass
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    origin='http://127.0.0.1:'+str(server.server_port)
    try:
        with sync_playwright() as runtime:
            browser=runtime.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox'])
            try:
                context=browser.new_context(viewport={'width':1366,'height':900})
                context.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
                page=context.new_page();page.on('pageerror',lambda error:errors.append(str(error)));page.set_default_timeout(120000)
                page.goto(origin+'/analyzer.html',wait_until='load')
                page.wait_for_function('window.YGOUniversalDeckEntry && window.YGOUniversalWorkbench && window.YGOUniversalRulesUpdater')
                ready=page.evaluate('''async()=>{await YGOUpdates.ready;await YGOUniversalRulesUpdater.ready;await YGOUpdates.configure({automatic:false});await YGOUniversalRulesUpdater.configure({automatic:false});return{ready:await YGOUniversalDeckEntry.ready,capabilities:YGOUniversalBackend.capabilities()};}''')
                check('Existing main-button adapter is ready with an available general native engine',ready['ready'] and ready['capabilities'].get('available'),ready)
                fixture=page.evaluate('''()=>{
                  const cards=CARD_CATALOG.map(c=>YGODataCatalog.rulesCard(c.id)).filter(c=>c&&c.typeBits===17&&c.level===4&&c.alias===0&&c.source==='cards.cdb'&&(c.ot&2)&&c.id!==69140098).slice(0,13);
                  if(cards.length!==13)throw Error('Not enough existing primary TCG normal identities');
                  const main=[{id:69140098,qty:3},...cards.map((c,i)=>({id:c.id,qty:i===12?1:3}))];
                  const ids=main.flatMap(r=>Array(r.qty).fill(r.id));
                  return{main,ids,ydk:'#main\\n'+ids.join('\\n')+'\\n#extra\\n!side\\n'};
                }''')
                check('The real fixture has forty physical cards and three legal Gemini Elf copies',len(fixture['ids'])==40 and fixture['ids'].count(69140098)==3)
                imported=page.evaluate('text=>YGOApp.ydk.importText(text,"Entrada general de cuarenta normales")',fixture['ydk'])
                check('The existing YDK importer accepts the fixture',not imported.get('error') and not imported.get('cancelled'),imported)
                page.evaluate('''async()=>{YGOUIState.sync();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}''')
                initial=page.evaluate('''()=>{
                  const selectors=['.header','#name','.formats','#date','#arch','.main-calc-pad button.calc'];
                  window.mainEntryOriginalNodes=selectors.map(s=>document.querySelector(s));
                  return{opening:YGOUniversalWorkbench.input().openingIds,
                   headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null])),
                   deck:JSON.stringify(Object.fromEntries(['main','extra','side'].map(z=>[z,deckState[z].map(r=>[r.id,r.qty])]))),
                   geometry:Object.fromEntries(selectors.map((s,i)=>{const b=mainEntryOriginalNodes[i].getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];}))};
                }''')
                check('An imported deck leaves the opening empty before the main click',initial['opening']==[] or initial['opening']==[0,0,0,0,0])
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('!YGOUniversalDeckEntry.isBusy && YGOUniversalDeckEntry.report().last!==null')
                first=page.evaluate('''()=>({entry:YGOUniversalDeckEntry.report(),search:YGOUniversalWorkbench.lastSearch?{backend:YGOUniversalWorkbench.lastSearch.backend,count:YGOUniversalWorkbench.lastSearch.lines.length,
                  allFresh:YGOUniversalWorkbench.lastSearch.lines.every(l=>l.backend==='ocgcore'&&l.replay?.pass===true&&l.replay?.status==='FRESH_NATIVE_REPLAY'),
                  opening:YGOUniversalWorkbench.lastSearch.lines[0]?.sourceSpec.openingIds}:null,
                  status:document.getElementById('mainYdkStatus').textContent,input:YGOUniversalWorkbench.input()})''')
                check('The actual CALCULAR button generates native freshly replayed plays',first['entry']['last']['pass'] and first['search'] and first['search']['backend']=='ocgcore' and 1<=first['search']['count']<=5 and first['search']['allFresh'],first['entry'])
                check('Only one physical seeded opening and complete remaining order are selected',first['entry']['last']['selection']['mode']=='SEEDED_SINGLE_OPENING' and len(first['input']['openingIds'])==5 and len(first['input']['remainingDeckIds'])==35 and first['search']['opening']==first['input']['openingIds'],first['entry']['last']['selection'])
                count=first['search']['count']
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',arg=count)
                check('Fresh native visual replays appear in the original video container',page.locator('#comboVisualTop5 .ygo-reference-replay').count()==count)
                after=page.evaluate('''()=>{
                  const selectors=['.header','#name','.formats','#date','#arch','.main-calc-pad button.calc'];
                  return{headers:Object.fromEntries(['name','date','arch'].map(id=>[id,document.getElementById(id)?.value??null])),
                   deck:JSON.stringify(Object.fromEntries(['main','extra','side'].map(z=>[z,deckState[z].map(r=>[r.id,r.qty])]))),
                   sameNodes:selectors.every((s,i)=>document.querySelector(s)===mainEntryOriginalNodes[i]),
                   geometry:Object.fromEntries(selectors.map(s=>{const b=document.querySelector(s).getBoundingClientRect();return[s,{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}];})),
                   buttonDisabled:document.querySelector('.main-calc-pad button.calc').disabled};
                }''')
                check('Calculating preserves every physical deck ID, quantity and header value',after['headers']==initial['headers'] and after['deck']==initial['deck'],after['headers'])
                deltas={s:{k:round(after['geometry'][s][k]-initial['geometry'][s][k],4) for k in ['x','y','w','h']} for s in initial['geometry']}
                check('The main adapter preserves the original nodes and layout anchors',after['sameNodes'] and not after['buttonDisabled'] and all(abs(value)<=1 for row in deltas.values() for value in row.values()),deltas)
                check('Main status identifies the seed, practice rival and limited provisional scope','Semilla' in first['status'] and 'rival sin mano, campo ni mazo' in first['status'] and '5 mejores globales' in first['status'] and 'tasa de victoria' in first['status'] and 'provisional' in first['status'],first['status'])
                manual_opening=[69140098]+[row['id'] for row in fixture['main'][1:5]]
                manual_remaining=fixture['ids'].copy()
                for code in manual_opening:manual_remaining.remove(code)
                scenario={'deck':first['input']['deck'],'openingIds':manual_opening,'remainingDeckIds':manual_remaining,'context':{'format':'tcg','opponentPolicy':'PASS'}}
                page.evaluate('s=>YGOComboWorkbench.loadScenario(s)',scenario)
                before_manual=page.evaluate('()=>YGOUniversalWorkbench.input()')
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('!YGOUniversalDeckEntry.isBusy && YGOUniversalDeckEntry.report().last!==null')
                manual=page.evaluate('''()=>({entry:YGOUniversalDeckEntry.report(),input:YGOUniversalWorkbench.input(),fresh:YGOUniversalWorkbench.lastSearch?.lines.every(l=>l.replay?.pass&&l.replay?.status==='FRESH_NATIVE_REPLAY')})''')
                check('The main button respects a manually imported hand and order without resampling',manual['entry']['last']['pass'] and manual['entry']['last']['selection']['mode']=='DECLARED_OPENING_AND_ORDER' and manual['input']['openingIds']==before_manual['openingIds'] and manual['input']['remainingDeckIds']==before_manual['remainingDeckIds'] and manual['fresh'],manual['entry'])
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                selected=page.locator('#ygoCausalHand select').first
                selected.select_option(str(manual_opening[0]))
                unknown_before=page.evaluate('()=>YGOUniversalWorkbench.input()')
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('!YGOUniversalDeckEntry.isBusy && YGOUniversalDeckEntry.report().last?.status==="NATIVE_DECK_ENTRY_ORDER_REQUIRED"')
                unknown_after=page.evaluate('()=>YGOUniversalWorkbench.input()')
                check('Editing a hand leaves order unknown and the main click never invents it',unknown_before.get('remainingDeckIds') is None and unknown_after.get('remainingDeckIds') is None and unknown_after['openingIds']==unknown_before['openingIds'])
                selected.select_option('')
                partial_before=page.evaluate('()=>YGOUniversalWorkbench.input()')
                page.locator('.main-calc-pad button.calc').click()
                page.wait_for_function('!YGOUniversalDeckEntry.isBusy && YGOUniversalDeckEntry.report().last?.status==="NATIVE_DECK_ENTRY_HAND_REQUIRED"')
                partial_after=page.evaluate('()=>YGOUniversalWorkbench.input()')
                check('A partial visible hand is preserved rather than replaced by an automatic sample',partial_before['openingIds']==partial_after['openingIds'] and partial_after['openingIds'][0]==0 and page.locator('#comboVisualTop5 .ygo-reference-replay').count()==0)
                check('No uncaught browser errors',not errors,errors)
                context.close();completed=True
            finally:browser.close()
    finally:
        server.shutdown();server.server_close()
        report={'schema':'ygo-universal-main-entry-browser/v1','pass':completed and all(row['pass'] for row in checks),
                'checks':checks,'pageErrors':errors,'html':str(html),'htmlSha256':hashlib.sha256(html.read_bytes()).hexdigest(),
                'nativeEngineMocked':False,'mainAdapterMocked':False,'externalNetworkAllowed':False,
                'fileModeVerified':False,'deliveryMode':'LOCALHOST_HTTP','physicalDeviceTest':False,'screenReaderTest':False}
        report_path.parent.mkdir(parents=True,exist_ok=True);report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'pass':report['pass'],'checks':len(checks),'report':str(report_path)}))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html',type=Path,default=ROOT/'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--report',type=Path,default=ROOT/'.cache/universal/main-entry-browser-report.json')
    args=parser.parse_args();main(args.html,args.report)

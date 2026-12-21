#!/usr/bin/env python3
"""Real file:// HTML, embedded worker/core, geometry and fresh replay tests."""
import argparse
import json
import hashlib
from pathlib import Path
import shutil
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SELECTORS = ['.app', '.header', '.top', '#name', '.formats', '#archetypeDropdown', '#date', '.scoreHead', '#composition', '#catalog', '#deckList', '#comboWorkbench', '#comboVisualTop5', '#comboEndBoard']


def main(html, base, report_path):
    checks, errors, completed = [], [], False
    def check(name, passed, detail=None):
        record = {'name': name, 'pass': bool(passed)}
        if detail is not None:
            record['detail'] = detail
        checks.append(record)
        print(('PASS ' if passed else 'FAIL ')+name,flush=True)
        if not passed:
            raise AssertionError(name + ': ' + str(detail))

    cards = json.loads((ROOT / '.cache/universal/card-data.json').read_text())
    known = {row[0] for row in json.loads((ROOT / 'src/data/cards.json').read_text())}
    primary = cards['recordsBySource']['cards.cdb']
    normals = [int(code) for code, row in primary.items() if row['data']['type'] == 17
               and row['data']['level'] >= 7 and row['sourceTags']['ot'] & 2
               and row['data']['alias'] == 0 and int(code) in known][:13]
    assert len(normals) == 13
    ids = [70368879] + [code for code in normals for _ in range(3)]
    opening = [70368879] + [normals[0], normals[1], normals[2], normals[3]]
    remaining = ids.copy()
    for code in opening:
        remaining.remove(code)
    ydk = '#main\n' + '\n'.join(map(str, ids)) + '\n#extra\n!side\n'
    result = None
    files={'/base.html':base,'/development.html':html}
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            source=files.get(self.path)
            if not source:
                self.send_error(404);return
            data=source.read_bytes();self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
        def log_message(self,*args):
            pass
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    origin='http://127.0.0.1:'+str(server.server_port)
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    def allow_local(route):
        route.continue_() if route.request.url.startswith(origin+'/') else route.abort()
    try:
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(executable_path=shutil.which('chromium'), headless=True, args=['--no-sandbox'])
            try:
                for viewport in [{'width':1366,'height':900}, {'width':390,'height':844}]:
                    geometry = []
                    for source in [base,html]:
                        context = browser.new_context(viewport=viewport)
                        context.route('**/*',allow_local)
                        page = context.new_page()
                        page.on('pageerror', lambda e: errors.append(str(e)))
                        page.goto(origin+('/base.html' if source==base else '/development.html'), wait_until='load', timeout=90000)
                        page.wait_for_function('window.YGOReferenceView && window.YGOComboWorkbench && window.YGOAdvancedWorkbench',timeout=90000)
                        page.evaluate('async()=>{await YGOComboWorkbench.ready;await YGOAdvancedWorkbench.ready;await YGOUpdates.ready;YGOReferenceView.refresh();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}')
                        geometry.append(page.evaluate('selectors=>Object.fromEntries(selectors.map(s=>{const e=document.querySelector(s);const b=e?.getBoundingClientRect();return[s,b?{x:b.x,y:b.y+scrollY,w:b.width,h:b.height}:null];}))',SELECTORS))
                        context.close()
                    deltas = {selector:{key:round(geometry[1][selector][key]-geometry[0][selector][key],4) for key in ['x','y','w','h']} for selector in SELECTORS if geometry[0][selector] and geometry[1][selector]}
                    check('Alpha1285 geometry unchanged at '+str(viewport['width']), len(deltas)==len(SELECTORS) and all(abs(n)<=1 for row in deltas.values() for n in row.values()), deltas)
                context=browser.new_context(viewport={'width':1366,'height':900})
                context.route('**/*',allow_local)
                page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
                page.goto(origin+'/development.html',wait_until='load',timeout=90000)
                page.wait_for_function('window.YGOUniversalWorkbench && window.YGOUniversalBackend',timeout=90000)
                initialized=page.evaluate('''async()=>{await YGOComboWorkbench.ready;await YGOUniversalWorkbench.ready;await YGOUpdates.ready;await YGOUpdates.configure({automatic:false});return await YGOUniversalBackend.initialize();}''')
                check('Embedded native worker loads without external network', initialized.get('networkUsed') is False and initialized.get('cardCount')==24563, {key:initialized.get(key) for key in ['networkUsed','cardCount','scriptCount']})
                check('Development controls stay under closed tools', page.locator('#ygoUniversalWorkbench').evaluate('(e)=>e.closest("#ygoToolsPanel")!==null && !e.closest("#ygoToolsPanel").open'))
                imported=page.evaluate('text=>YGOApp.ydk.importText(text,"Prueba de integración nativa")',ydk)
                check('Existing deck importer remains functional', not imported.get('error') and not imported.get('cancelled'))
                page.evaluate('()=>YGOUIState.sync()')
                page.evaluate('''async args=>{const spec=YGOComboWorkbench.input();await YGOComboWorkbench.loadScenario({deck:spec.deck,openingIds:args.opening,remainingDeckIds:args.remaining,context:{format:'tcg',opponentPolicy:'PASS'}});}''',{'opening':opening,'remaining':remaining})
                result=page.evaluate('''async()=>{const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:180,maxResponses:20,maxMs:10000,maxQueue:512,maxChoices:128,maxWork:10000,maxLines:5}});window.realNativeResult=r;return {pass:r.pass,status:r.status,candidateCount:r.lines?.length,stats:r.stats,issues:r.issues,coverage:r.coverage};}''')
                check('Actual native search returns replayed lines in full HTML', result.get('pass') is True and 1<=result.get('candidateCount',0)<=5,result)
                page.wait_for_function('count=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length === count',arg=result['candidateCount'],timeout=90000)
                visual=page.evaluate('''()=>({count:document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length,frames:[...document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay')].map(e=>({buttons:e.querySelectorAll('button').length,hasFakeUid:e.querySelector('[data-uid]')!==null})),native:YGOUniversalWorkbench.lastSearch?.backend})''')
                check('Freshly replayed native lines appear in original video containers', visual['native']=='ocgcore' and visual['count']==result['candidateCount'] and all(row['buttons']==4 and not row['hasFakeUid'] for row in visual['frames']),visual)
                proof=page.evaluate('''async()=>{const line=structuredClone(realNativeResult.lines[0]);line.metrics.visibleAttack+=1;return YGOUniversalBackend.replay(line,{deck:line.sourceSpec.deck,context:line.context});}''')
                check('Stored pass flag cannot hide forged metrics', proof.get('pass') is False, proof.get('status'))
                blocked=page.evaluate('''async()=>{try{await YGOAdvancedWorkbench.fromLine();return false;}catch(e){return e.message.includes('motor general');}}''')
                check('Registered laboratory never executes a native line through the old engine',blocked)
                changed=page.evaluate('''()=>{const previous=BANLIST_PROFILES.tcg.data;BANLIST_PROFILES.tcg.data=[...previous,{id:89631139,max:0}];const empty=YGOUniversalWorkbench.lastSearch===null;YGOReferenceView.refresh();BANLIST_PROFILES.tcg.data=previous;return empty;}''')
                check('Same-date restriction changes invalidate native results',changed)
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                page.get_by_text('Versiones, licencias y fuentes del motor',exact=True).click()
                with page.expect_download() as download_info:
                    page.get_by_role('button',name='Descargar fuentes del motor',exact=True).click()
                downloaded=download_info.value
                destination=ROOT/'.cache/universal/downloaded-corresponding-source.tar.gz';downloaded.save_as(destination)
                expected=page.evaluate('()=>({bytes:YGO_UNIVERSAL_ASSETS.correspondingSource.bytes,sha256:YGO_UNIVERSAL_ASSETS.correspondingSource.sha256})')
                check('Included corresponding sources download with the advertised hash',destination.stat().st_size==expected['bytes'] and hashlib.sha256(destination.read_bytes()).hexdigest()==expected['sha256'])
                legacy=page.evaluate('''async()=>{await YGOComboWorkbench.loadScenario(YGOScenarioExamples.get('invoked'));const r=await YGOComboWorkbench.run({maxStates:500,maxMs:4000});return {pass:r.pass,count:r.lines?.length,proof:r.lines?.[0]?YGOComboEngine.replay(r.lines[0],{deck:deckState}).pass:false};}''')
                check('Existing Invoked search and replay remain functional',legacy.get('pass') is True and legacy.get('count',0)>0 and legacy.get('proof') is True,legacy)
                check('No uncaught page errors',not errors,errors)
                context.close()
                completed=True
            finally:
                browser.close()
    finally:
        server.shutdown();server.server_close()
        report={'schema':'ygo-universal-html-browser/v1','pass':completed and bool(checks) and all(row['pass'] for row in checks),'html':str(html),'htmlSha256':hashlib.sha256(html.read_bytes()).hexdigest(),'checks':checks,'pageErrors':errors,'nativeSearch':result,'deliveryMode':'LOCALHOST_HTTP_WITH_EXTERNAL_REQUESTS_BLOCKED','fileModeVerified':False,'fileModeLimitation':'Managed Chromium rejected file URLs with ERR_BLOCKED_BY_ADMINISTRATOR; no browser policy was changed.','physicalDeviceTest':False,'screenReaderTest':False}
        report_path.parent.mkdir(parents=True,exist_ok=True)
        report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'pass':report['pass'],'checks':len(checks),'report':str(report_path)}))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html',type=Path,default=ROOT/'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--base',type=Path,default=Path('/workspace/Analizador_YuGiOh_R37.html'))
    parser.add_argument('--report',type=Path,default=ROOT/'.cache/universal/html-browser-report.json')
    args=parser.parse_args();main(args.html,args.base,args.report)

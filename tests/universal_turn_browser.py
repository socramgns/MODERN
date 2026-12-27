#!/usr/bin/env python3
"""Real packaged HTML: second-player draw, declared rival and own-turn horizon.

No core, search, replay or backend APIs are replaced. Requests outside the
temporary local HTML server are blocked. Physical desktops/AT remain separate.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]


def main(html,report_path):
    checks,errors=[],[]
    completed=False
    html_bytes=html.read_bytes()
    html_sha256=hashlib.sha256(html_bytes).hexdigest()
    def check(name,value,detail=None):
        row={'name':name,'pass':bool(value)}
        if detail is not None:row['detail']=detail
        checks.append(row);print(('PASS ' if value else 'FAIL ')+name,flush=True)
        assert value,(name,detail)
    pack=json.loads((ROOT/'.cache/universal/card-data.json').read_text())
    known={row[0] for row in json.loads((ROOT/'src/data/cards.json').read_text())}
    normals=[int(code) for code,row in pack['recordsBySource']['cards.cdb'].items() if row['data']['type']==17 and row['data']['level']>=7 and row['data']['alias']==0 and row['sourceTags']['ot']&2 and int(code) in known][:12]
    assert len(normals)==12
    def declaration(special):
        deck={'main':[{'id':special,'qty':1},{'id':69140098,'qty':3}]+[{'id':code,'qty':3} for code in normals],'extra':[],'side':[]}
        opening=[special]+normals[:4]
        remaining=[row['id'] for row in deck['main'] for _ in range(row['qty'])]
        for code in opening:remaining.remove(code)
        remaining.remove(69140098);remaining.insert(0,69140098)
        return{'deck':deck,'openingIds':opening,'remainingDeckIds':remaining,'context':{'format':'tcg','opponentPolicy':'PASS'}}
    own=declaration(70368879);opponent=declaration(14558127)
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path!='/analyzer.html':self.send_error(404);return
            data=html_bytes;self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
        def log_message(self,*_args):pass
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    origin='http://127.0.0.1:'+str(server.server_port)
    try:
        with sync_playwright() as runtime:
            browser=runtime.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox'])
            try:
                context=browser.new_context(viewport={'width':1366,'height':900})
                context.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
                page=context.new_page();page.on('pageerror',lambda error:errors.append(str(error)));page.set_default_timeout(90000)
                page.goto(origin+'/analyzer.html',wait_until='load')
                page.wait_for_function('window.YGOUniversalWorkbench && window.YGOUniversalRulesUpdater')
                ready=page.evaluate('''async()=>{await YGOComboWorkbench.ready;await YGOUniversalWorkbench.ready;await YGOUpdates.ready;await YGOUniversalRulesUpdater.ready;await YGOUpdates.configure({automatic:false});await YGOUniversalRulesUpdater.configure({automatic:false});return YGOUniversalBackend.capabilities();}''')
                check('Native capabilities explicitly offer first and second perspectives',ready.get('perspectives')==[0,1])
                check('New turn controls stay under the closed tools panel',page.locator('#ygoUniversalOrder').evaluate('(e)=>e.closest("#ygoToolsPanel")!==null&&!e.closest("#ygoToolsPanel").open'))
                page.evaluate('scenario=>YGOComboWorkbench.loadScenario(scenario)',own)
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                page.locator('#ygoUniversalOrder').select_option('second')
                current=page.evaluate('()=>YGOUniversalWorkbench.input()')
                check('The visible starting hand stays at five when choosing second',len(current['openingIds'])==5 and len(current['remainingDeckIds'])==35 and current['context']['goingSecond'] is True)
                result=page.evaluate('''async()=>{const r=await YGOUniversalWorkbench.run({goal:'damage',limits:{maxNodes:240,maxResponses:28,maxMs:14000,maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5}});window.turnResult=r;return{pass:r.pass,status:r.status,count:r.lines?.length,issues:r.issues,coverage:r.coverage,scope:r.scope,stats:r.stats};}''')
                check('Second-player search returns fresh verified native plays',result.get('pass') is True and 1<=result.get('count',0)<=5,result)
                evidence=page.evaluate('''()=>{const line=turnResult.lines[0],frames=line.transcript.snapshots.filter(s=>s.status!=='READY');const at=frames.findIndex(s=>s.turn?.number===2&&s.zones.find(z=>z.controller===1&&z.location===2)?.cards.filter(Boolean).length===6);return{perspective:line.perspective,firstOwnTurn:line.firstOwnTurn,warmup:line.decisions.some(d=>d.warmupPolicyApplied),draw:line.transcript.messages.some(m=>m.type===90&&m.player===1&&m.drawn.some(c=>c.code===69140098)),frame:at,lastTurn:frames.at(-1).turn.number};}''')
                check('Recorded native warmup draws Gemini Elf from the real remaining deck',evidence['perspective']==1 and evidence['firstOwnTurn']==2 and evidence['warmup'] and evidence['draw'] and evidence['frame']>=1 and evidence['lastTurn']==3,evidence)
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',arg=result['count'])
                first=page.locator('#comboVisualTop5 .ygo-reference-replay').first
                for _ in range(evidence['frame']):first.get_by_role('button',name='Siguiente',exact=True).click()
                rendered=first.evaluate('''e=>({perspective:e.querySelector('.ygo449-field').dataset.perspective,own:e.querySelector('[data-role="own-resources"]').textContent,ownController:e.querySelector('[data-role="own-resources"]').dataset.controller,rivalController:e.querySelector('[data-role="opponent-resources"]').dataset.controller,caption:e.querySelector(':scope>p').textContent,fakeUid:e.querySelector('[data-uid]')!==null})''')
                check('Replay shows native player one as the user with six cards',rendered['perspective']=='1' and rendered['ownController']=='1' and rendered['rivalController']=='0' and 'Mano: 6' in rendered['own'] and not rendered['fakeUid'],rendered)
                check('Replay captions identify the real draw and turn', 'Tu turno' in rendered['caption'] and 'Robo:' in rendered['caption'] and 'Gemini' in rendered['caption'],rendered['caption'])
                fresh=page.evaluate('''async()=>{const line=turnResult.lines[0];return YGOUniversalBackend.replay(line,{deck:line.sourceSpec.deck,context:line.context});}''')
                check('The whole second-player line receives another fresh native replay',fresh.get('pass') is True)
                page.locator('#ygoUniversalOrder').select_option('first')
                check('Changing the turn selection immediately clears old videos and results',page.evaluate('()=>YGOUniversalWorkbench.lastSearch===null&&document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'))
                page.locator('#ygoUniversalOpponentPolicy').select_option('explore-declared')
                missing=page.evaluate('''async()=>{try{await YGOUniversalWorkbench.run();return false;}catch(e){return e.message.includes('rival');}}''')
                check('Opponent exploration refuses an undeclared rival',missing)
                page.evaluate('scenario=>YGOComboWorkbench.loadOpponent(scenario)',opponent)
                imported=page.evaluate('()=>YGOUniversalWorkbench.input()')
                check('Both complete physical deck and hand declarations reach the native input',len(imported['opponentOpeningIds'])==5 and len(imported['opponentRemainingDeckIds'])==35 and imported['context']['nativeOpponentPolicy']=='explore-declared')
                explored=page.evaluate('''async()=>{const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:260,maxResponses:28,maxMs:14000,maxQueue:1800,maxChoices:128,maxWork:10000,maxLines:5}});window.rivalResult=r;return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope,coverage:r.coverage};}''')
                check('Declared-rival scenarios are verified and explicitly conditional',explored.get('pass') is True and explored['scope'].get('conditionalOnOpponentChoices') is True and explored['scope'].get('adversarialRobustnessProven') is False,explored)
                eligibility=page.evaluate('''()=>{const index=rivalResult.lines.findIndex(line=>line.decisions.some(d=>d.player===1&&d.promptType===16&&d.prompt.selects?.some(c=>c.code===14558127)&&d.response.index===null));if(index<0)return{found:false};const line=rivalResult.lines[index],step=line.decisions.findIndex(d=>d.player===1&&d.promptType===16&&d.prompt.selects?.some(c=>c.code===14558127)&&d.response.index===null);return{found:true,index,step:step+1};}''')
                check('Native core actually offers Ash Blossom in the shown opponent hand',eligibility['found'],eligibility)
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',arg=explored['count'])
                article=page.locator('#comboVisualTop5 .ygo-reference-replay').nth(eligibility['index'])
                for _ in range(eligibility['step']):article.get_by_role('button',name='Siguiente',exact=True).click()
                caption=article.locator(':scope>p').text_content()
                check('Video warns when the declared rival passed an available Ash response','Rival:' in caption and 'podía responder con' in caption and 'Ash' in caption,caption)
                page.locator('#ygoUniversalOpponentPolicy').select_option('pass-optional')
                check('Changing rival policy clears conditional results',page.evaluate('()=>YGOUniversalWorkbench.lastSearch===null&&document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'))
                check('Native capabilities expose the tested one-to-three-own-turn range',ready.get('ownTurns')==[1,2,3])
                check('The horizon selector stays inside the tools panel',page.locator('#ygoUniversalHorizon').evaluate('(e)=>e.closest("#ygoToolsPanel")!==null'))
                page.locator('#ygoUniversalOrder').select_option('second')
                page.locator('#ygoUniversalHorizon').select_option('2')
                horizon_input=page.evaluate('()=>YGOUniversalWorkbench.input()')
                check('The actual two-own-turn selector reaches native scenario input',horizon_input['context'].get('nativeOwnTurns')==2 and horizon_input['context'].get('goingSecond') is True)
                multi=page.evaluate('''async()=>{const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:500,maxResponses:80,maxMs:20000,maxQueue:2400,maxChoices:128,maxWork:10000,maxLines:5}});window.multiTurnResult=r;return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope,coverage:r.coverage,stats:r.stats};}''')
                check('The packaged HTML finds fresh verified plays over two own turns',multi.get('pass') is True and 1<=multi.get('count',0)<=5 and multi['scope'].get('ownTurns')==2 and multi['scope'].get('firstOwnTurnOnly') is False,multi)
                multi_evidence=page.evaluate('''()=>{const line=multiTurnResult.lines[0],newTurns=line.transcript.messages.filter(m=>m.type===40),own=newTurns.map((m,i)=>({player:m.player,number:i+1})).filter(t=>t.player===line.perspective),draws=line.transcript.messages.filter(m=>m.type===90&&m.player===line.perspective);return{perspective:line.perspective,ownTurns:line.ownTurns,clock:line.turnCounting,first:line.firstOwnTurn,last:line.lastOwnTurnNumber,observed:line.observedOwnTurnsStarted,ownStarts:own,drawCount:draws.length,lastTurn:line.snapshots.at(-1).turn.number,lastController:line.snapshots.at(-1).turn.player,terminal:line.terminalReason,lineDiagnostics:multiTurnResult.lines.map(l=>({responses:l.transcript.responses.length,frames:l.transcript.snapshots.filter(s=>s.status!=='READY').length,ownResponses:l.decisions.filter(d=>d.player===l.perspective).map(d=>({prompt:d.promptType,response:d.response})),rendererGameplayActions:l.decisions.filter(d=>d.player===l.perspective&&(d.response.type===1&&d.response.action<6||d.response.type===0&&d.response.action<2||d.response.type===2&&d.response.yes||d.response.type===8&&d.response.index!==null)).length}))};}''')
                check('The two-own-turn horizon follows actual native NEW_TURN messages',multi_evidence['perspective']==1 and multi_evidence['ownTurns']==2 and multi_evidence['clock']=='NATIVE_NEW_TURN_MESSAGES_PER_PLAYER' and multi_evidence['first']==2 and multi_evidence['last']==4 and multi_evidence['observed']==2 and multi_evidence['ownStarts']==[{'player':1,'number':2},{'player':1,'number':4}] and multi_evidence['lastTurn']==5 and multi_evidence['lastController']==0 and multi_evidence['drawCount']>=2 and multi_evidence['terminal']=='OWN_TURNS_BOUNDARY_OBSERVATION',multi_evidence)
                multi_fresh=page.evaluate('''async()=>{const line=multiTurnResult.lines[0];return YGOUniversalBackend.replay(line,{deck:line.sourceSpec.deck,context:line.context});}''')
                check('The two-own-turn line receives another fresh native replay',multi_fresh.get('pass') is True)
                try:
                    page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',arg=multi['count'])
                except Exception:
                    diagnostic=page.evaluate('''()=>({videos:document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length,fields:document.querySelectorAll('#comboEndBoard .ygo-reference-replay').length,currentCount:YGOUniversalWorkbench.lastSearch?.lines?.length,status:document.querySelector('#ygoUniversalStatus').textContent})''')
                    check('Every selected multi-turn line has a visible freshly verified replay',False,diagnostic)
                check('Two-own-turn videos render in the original combo container',page.locator('#comboVisualTop5 .ygo-reference-replay').count()==multi['count'])
                page.locator('#ygoUniversalHorizon').select_option('1')
                check('Changing the horizon clears all old native results and videos',page.evaluate('()=>YGOUniversalWorkbench.lastSearch===null&&document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===0'))
                check('No uncaught page errors',not errors,errors)
                context.close();completed=True
            finally:browser.close()
    finally:
        server.shutdown();server.server_close()
        report={'schema':'ygo-native-turn-browser/v1','pass':completed and all(row['pass'] for row in checks),'checks':checks,'pageErrors':errors,'html':str(html),'htmlSha256':html_sha256,'nativeEngineMocked':False,'externalNetworkAllowed':False,'fileModeVerified':False,'deliveryMode':'LOCALHOST_HTTP','physicalDeviceTest':False,'screenReaderTest':False}
        report_path.parent.mkdir(parents=True,exist_ok=True);report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'pass':report['pass'],'checks':len(checks),'report':str(report_path)}))


def sha_file(path):return hashlib.sha256(path.read_bytes()).hexdigest()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html',type=Path,default=ROOT/'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--report',type=Path,default=ROOT/'.cache/universal/turn-browser-report.json')
    args=parser.parse_args();main(args.html,args.report)

#!/usr/bin/env python3
"""Check the real published rule feed through the unchanged browser transport.

HTTP responses for the provider are never replaced. The only local server serves
the previously built HTML. Proxy settings and TLS verification are preserved.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit,unquote
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
LEGACY_BRANCH='actualizaciones/analizador-yugioh'
CURRENT_BRANCH='actualizaciones/analizador-yugioh-core-87abe734-0d0851137cf2'
FEED_BRANCHES=(LEGACY_BRANCH,CURRENT_BRANCH)
API_PREFIX='https://api.github.com/repos/socramgns/MODERN/git/ref/heads/'


def declared_scenarios():
    """Use the same complete forty-card physical declarations as turn-browser.

    The local snapshot only chooses fixture cards known to the embedded catalogue;
    execution, choices and replay use the actually installed production packet.
    """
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
    return declaration(70368879),declaration(14558127)


def main(html,commit,sequence,report_path,feed_branch=LEGACY_BRANCH):
    if len(commit)!=40 or any(c not in '0123456789abcdef' for c in commit):raise ValueError('Invalid expected publication commit')
    if feed_branch not in FEED_BRANCHES:raise ValueError('Unsupported real native feed branch')
    api=API_PREFIX+feed_branch
    checks,errors,requests=[],[],[]
    done=False;installed=None;external_blocked=False;analysis={'scope':'DECLARED_FIRST_OWN_TURN_TCG_REGRESSION_SCENARIOS_ONLY','adversarialRobustnessProven':False,'universalCertified':False}
    def check(name,passed,detail=None):
        row={'name':name,'pass':bool(passed)}
        if detail is not None:row['detail']=detail
        checks.append(row);print(('PASS ' if passed else 'FAIL ')+name,flush=True);assert passed,(name,detail)
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path!='/analyzer.html':self.send_error(404);return
            data=html.read_bytes();self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
        def log_message(self,*_args):pass
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
    origin='http://127.0.0.1:'+str(server.server_port)
    allowed={api,*['https://raw.githubusercontent.com/socramgns/MODERN/'+commit+'/native-rules/'+name for name in ['manifest.json','card-data.json.gz','scripts.json.gz','script-sources.json.gz']]}
    def route_request(route):
        address=route.request.url
        if address.startswith(origin+'/'):route.continue_();return
        if not external_blocked and address in allowed:requests.append(address);route.continue_()
        else:route.abort()
    proxy_value=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy') or os.environ.get('HTTP_PROXY')
    proxy=None
    if proxy_value:
        parsed=urlsplit(proxy_value)
        proxy={'server':parsed.scheme+'://'+parsed.hostname+(':'+str(parsed.port) if parsed.port else ''),'bypass':'127.0.0.1,localhost'}
        if parsed.username:proxy['username']=unquote(parsed.username)
        if parsed.password:proxy['password']=unquote(parsed.password)
    try:
        with sync_playwright() as runtime:
            browser=runtime.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox'],**({'proxy':proxy} if proxy else {}))
            try:
                context=browser.new_context(viewport={'width':1366,'height':900},ignore_https_errors=False)
                context.route('**/*',route_request)
                page=context.new_page();page.on('pageerror',lambda error:errors.append(str(error)));page.set_default_timeout(120000)
                page.goto(origin+'/analyzer.html',wait_until='load')
                page.wait_for_function('window.YGOUniversalRulesUpdater && window.YGOUniversalBackend')
                initial=page.evaluate('''async()=>{await YGOUpdates.ready;await YGOComboWorkbench.ready;await YGOUniversalWorkbench.ready;await YGOUniversalRulesUpdater.ready;await YGOUpdates.configure({automatic:false});await YGOUniversalRulesUpdater.configure({automatic:true});return YGOUniversalRulesUpdater.status();}''')
                check('Fresh client starts from embedded rules',initial['sequence']==0)
                blocked=page.evaluate('async()=>YGOUniversalRulesUpdater.check({install:true,automaticRun:true})')
                check('Disabling general automatic updates blocks native automatic requests',blocked.get('status')=='RULES_AUTOMATIC_DISABLED' and not requests,blocked)
                installed=page.evaluate('''async()=>{const result=await YGOUniversalRulesUpdater.check({install:true});const saved=await YGOUpdateStore.load('native-rules');return{result,status:YGOUniversalRulesUpdater.status(),source:saved.current?.source,binding:saved.current?.release?.binding,sequence:saved.current?.release?.sequence,active:YGOUniversalBackend.activeRules()};}''')
                check('Real fixed provider downloads and installs the published packet',installed['result'].get('pass') is True and installed['result'].get('status')=='RULES_INSTALLED' and installed['sequence']==sequence,installed['result'])
                check('Real provider reference is pinned to the expected immutable commit',installed['source'].get('commit')==commit and installed['source'].get('immutable') is True,installed['source'])
                probe=installed['result'].get('probe') or {}
                check('Published bytes pass three actual native regressions and fresh replays',probe.get('pass') is True and probe.get('freshReplays')==3 and probe.get('checks')==['DRAW_AND_RECOVERY','EMPTY_DECK_RESTRICTION','XYZ_MATERIALS'],probe)
                check('Stored and active data and Lua bindings agree',installed['active']['sequence']==sequence and installed['active']['binding']==installed['binding'])
                await_disable='async()=>YGOUniversalRulesUpdater.configure({automatic:false})'
                page.evaluate(await_disable);external_blocked=True;before=len(requests)
                own,opponent=declared_scenarios()
                page.evaluate('scenario=>YGOComboWorkbench.loadScenario(scenario)',own)
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                page.locator('#ygoUniversalOrder').select_option('second')
                analysis['input']=page.evaluate('()=>YGOUniversalWorkbench.input()')
                current=analysis['input']
                check('Actual updated workbench input contains a forty-card deck and five-card second-player hand',sum(row['qty'] for row in current['deck']['main'])==40 and len(current['openingIds'])==5 and len(current['remainingDeckIds'])==35 and current['context']['goingSecond'] is True)
                result=page.evaluate('''async()=>{const r=await YGOUniversalWorkbench.run({goal:'damage',limits:{maxNodes:240,maxResponses:28,maxMs:14000,maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5}});window.productionTurnResult=r;return{pass:r.pass,status:r.status,count:r.lines?.length,issues:r.issues,coverage:r.coverage,scope:r.scope,stats:r.stats};}''')
                analysis['search']=result
                check('Installed production rules generate one to five actual second-player native plays',result.get('pass') is True and 1<=result.get('count',0)<=5 and result['scope'].get('automaticallyUpdatedRules') is True and result['scope'].get('adversarialRobustnessProven') is False,result)
                bindings=page.evaluate('''()=>{const active=YGOUniversalBackend.activeRules();return{active,lines:productionTurnResult.lines.map(line=>({binding:line.binding,engineBinding:line.engineBinding,replayPass:line.replay?.pass,replayStatus:line.replay?.status,replayBinding:line.replay?.engineBinding}))};}''')
                analysis['bindings']=bindings
                check('All discovered plays and fresh search proofs use the installed production binding',bindings['active']==installed['active'] and all(row['binding']==installed['binding'] and all(row[key].get(k)==v for key in ['engineBinding','replayBinding'] for k,v in installed['binding'].items()) and all(row[key]['environment']['rulesSequence']==sequence for key in ['engineBinding','replayBinding']) and row['replayPass'] is True and row['replayStatus']=='FRESH_NATIVE_REPLAY' for row in bindings['lines']),bindings)
                evidence=page.evaluate('''()=>{const line=productionTurnResult.lines[0],frames=line.transcript.snapshots.filter(s=>s.status!=='READY');const at=frames.findIndex(s=>s.turn?.number===2&&s.zones.find(z=>z.controller===1&&z.location===2)?.cards.filter(Boolean).length===6);return{perspective:line.perspective,firstOwnTurn:line.firstOwnTurn,warmup:line.decisions.some(d=>d.warmupPolicyApplied),draw:line.transcript.messages.some(m=>m.type===90&&m.player===1&&m.drawn.some(c=>c.code===69140098)),frame:at,lastTurn:frames.at(-1).turn.number};}''')
                analysis['drawEvidence']=evidence
                check('Production data and Lua execute the real sixth-card draw after native rival turn one',evidence['perspective']==1 and evidence['firstOwnTurn']==2 and evidence['warmup'] and evidence['draw'] and evidence['frame']>=1 and evidence['lastTurn']==3,evidence)
                fresh=page.evaluate('''async()=>{const line=productionTurnResult.lines[0],p=await YGOUniversalBackend.replay(line,{deck:line.sourceSpec.deck,context:line.context});return{pass:p.pass,status:p.status,engineBinding:p.engineBinding,transcriptBinding:p.transcript?.binding,perspective:p.transcript?.spec?.searchDeclaration?.perspective};}''')
                analysis['freshReplay']=fresh
                check('A separate actual native replay matches the second-player line on production rules',fresh.get('pass') is True and fresh.get('status')=='FRESH_NATIVE_REPLAY' and fresh.get('transcriptBinding')==installed['binding'] and fresh.get('engineBinding',{}).get('environment',{}).get('rulesSequence')==sequence and fresh.get('perspective')==1,fresh)
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',arg=result['count'])
                first=page.locator('#comboVisualTop5 .ygo-reference-replay').first
                for _ in range(evidence['frame']):first.get_by_role('button',name='Siguiente',exact=True).click()
                rendered=first.evaluate('''e=>({perspective:e.querySelector('.ygo449-field').dataset.perspective,own:e.querySelector('[data-role="own-resources"]').textContent,ownController:e.querySelector('[data-role="own-resources"]').dataset.controller,rivalController:e.querySelector('[data-role="opponent-resources"]').dataset.controller,caption:e.querySelector(':scope>p').textContent,fakeUid:e.querySelector('[data-uid]')!==null})''')
                analysis['rendered']=rendered
                check('Updated native proofs render six own cards and the real Gemini draw in the original video area',rendered['perspective']=='1' and rendered['ownController']=='1' and rendered['rivalController']=='0' and 'Mano: 6' in rendered['own'] and not rendered['fakeUid'] and 'Tu turno' in rendered['caption'] and 'Robo:' in rendered['caption'] and 'Gemini' in rendered['caption'],rendered)
                page.locator('#ygoUniversalOrder').select_option('first')
                page.locator('#ygoUniversalOpponentPolicy').select_option('explore-declared')
                page.evaluate('scenario=>YGOComboWorkbench.loadOpponent(scenario)',opponent)
                rival_input=page.evaluate('()=>YGOUniversalWorkbench.input()')
                analysis['opponentInput']=rival_input
                check('Updated workbench receives the complete declared rival rather than invented hidden cards',len(rival_input['opponentOpeningIds'])==5 and len(rival_input['opponentRemainingDeckIds'])==35 and rival_input['context']['nativeOpponentPolicy']=='explore-declared' and rival_input['context']['goingSecond'] is False)
                explored=page.evaluate('''async()=>{const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:260,maxResponses:28,maxMs:14000,maxQueue:1800,maxChoices:128,maxWork:10000,maxLines:5}});window.productionRivalResult=r;return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope,coverage:r.coverage,stats:r.stats};}''')
                analysis['opponentSearch']=explored
                check('Production rules explore actual rival choices as conditional non-minimax outcomes',explored.get('pass') is True and 1<=explored.get('count',0)<=5 and explored['scope'].get('conditionalOnOpponentChoices') is True and explored['scope'].get('adversarialRobustnessProven') is False and explored['scope'].get('automaticallyUpdatedRules') is True,explored)
                eligibility=page.evaluate('''()=>{const index=productionRivalResult.lines.findIndex(line=>line.decisions.some(d=>d.player===1&&d.promptType===16&&d.prompt.selects?.some(c=>c.code===14558127)&&d.response.index===null));if(index<0)return{found:false};const line=productionRivalResult.lines[index],step=line.decisions.findIndex(d=>d.player===1&&d.promptType===16&&d.prompt.selects?.some(c=>c.code===14558127)&&d.response.index===null);return{found:true,index,step:step+1};}''')
                analysis['opponentEligibility']=eligibility
                check('The installed production core actually offers the declared Ash response',eligibility['found'],eligibility)
                rival_fresh=page.evaluate('''async i=>{const line=productionRivalResult.lines[i],p=await YGOUniversalBackend.replay(line,{deck:line.sourceSpec.deck,context:line.context});return{pass:p.pass,status:p.status,engineBinding:p.engineBinding,transcriptBinding:p.transcript?.binding};}''',eligibility['index'])
                analysis['opponentFreshReplay']=rival_fresh
                check('Declared-rival play receives another fresh production-bound native replay',rival_fresh.get('pass') is True and rival_fresh.get('status')=='FRESH_NATIVE_REPLAY' and rival_fresh.get('transcriptBinding')==installed['binding'] and rival_fresh.get('engineBinding',{}).get('environment',{}).get('rulesSequence')==sequence,rival_fresh)
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',arg=explored['count'])
                article=page.locator('#comboVisualTop5 .ygo-reference-replay').nth(eligibility['index'])
                for _ in range(eligibility['step']):article.get_by_role('button',name='Siguiente',exact=True).click()
                caption=article.locator(':scope>p').text_content()
                analysis['opponentCaption']=caption
                check('Production video warns that Ash was available when the rival chose to pass','Rival:' in caption and 'podía responder con' in caption and 'Ash' in caption,caption)
                check('Search and video replay after installation require no external requests',len(requests)==before)
                page.reload(wait_until='load');page.wait_for_function('window.YGOUniversalRulesUpdater')
                restored=page.evaluate('async()=>{await YGOUniversalRulesUpdater.ready;return YGOUniversalRulesUpdater.status();}')
                check('Installed production packet restores with all external requests blocked',restored['status']=='RULES_RESTORED' and restored['sequence']==sequence and len(requests)==before,restored)
                check('Actual provider resources were fetched without response fixtures',api in requests and all(any(address.endswith('/'+name) for address in requests) for name in ['manifest.json','card-data.json.gz','scripts.json.gz','script-sources.json.gz']))
                check('No uncaught browser errors',not errors,errors)
                context.close();done=True
            finally:browser.close()
    finally:
        server.shutdown();server.server_close()
        report={'schema':'ygo-native-rules-live-browser/v1','pass':done and all(row['pass'] for row in checks),'checks':checks,'htmlSha256':hashlib.sha256(html.read_bytes()).hexdigest(),'publicationCommit':commit,'sequence':sequence,'feedBranch':feed_branch,'providerApi':api,'providerResponsesMocked':False,'nativeEngineMocked':False,'tlsVerificationDisabled':False,'providerRequests':requests,'pageErrors':errors,'installation':installed,'postInstallationAnalysis':analysis,'deliveryMode':'LOCALHOST_HTML_AND_REAL_HTTPS_PROVIDER','fileModeVerified':False}
        report_path.parent.mkdir(parents=True,exist_ok=True);report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'pass':report['pass'],'checks':len(checks),'report':str(report_path)}))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html',type=Path,default=ROOT/'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--commit',required=True)
    parser.add_argument('--sequence',type=int,required=True)
    parser.add_argument('--feed-branch',choices=FEED_BRANCHES,default=LEGACY_BRANCH)
    parser.add_argument('--report',type=Path,default=ROOT/'.cache/universal/rules-live-report.json')
    args=parser.parse_args();main(args.html,args.commit,args.sequence,args.report,args.feed_branch)

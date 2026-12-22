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
API='https://api.github.com/repos/socramgns/MODERN/git/ref/heads/actualizaciones/analizador-yugioh'


def main(html,commit,sequence,report_path):
    if len(commit)!=40 or any(c not in '0123456789abcdef' for c in commit):raise ValueError('Invalid expected publication commit')
    checks,errors,requests=[],[],[]
    done=False;installed=None;external_blocked=False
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
    allowed={API,*['https://raw.githubusercontent.com/socramgns/MODERN/'+commit+'/native-rules/'+name for name in ['manifest.json','card-data.json.gz','scripts.json.gz','script-sources.json.gz']]}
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
                installed=page.evaluate('''async()=>{const result=await YGOUniversalRulesUpdater.check({install:true,automaticRun:true});const saved=await YGOUpdateStore.load('native-rules');return{result,status:YGOUniversalRulesUpdater.status(),source:saved.current?.source,binding:saved.current?.release?.binding,sequence:saved.current?.release?.sequence,active:YGOUniversalBackend.activeRules()};}''')
                check('Real fixed provider downloads and installs the published packet',installed['result'].get('pass') is True and installed['result'].get('status')=='RULES_INSTALLED' and installed['sequence']==sequence,installed['result'])
                check('Real provider reference is pinned to the expected immutable commit',installed['source'].get('commit')==commit and installed['source'].get('immutable') is True,installed['source'])
                probe=installed['result'].get('probe') or {}
                check('Published bytes pass three actual native regressions and fresh replays',probe.get('pass') is True and probe.get('freshReplays')==3 and probe.get('checks')==['DRAW_AND_RECOVERY','EMPTY_DECK_RESTRICTION','XYZ_MATERIALS'],probe)
                check('Stored and active data and Lua bindings agree',installed['active']['sequence']==sequence and installed['active']['binding']==installed['binding'])
                await_disable='async()=>YGOUniversalRulesUpdater.configure({automatic:false})'
                page.evaluate(await_disable);external_blocked=True;before=len(requests)
                page.reload(wait_until='load');page.wait_for_function('window.YGOUniversalRulesUpdater')
                restored=page.evaluate('async()=>{await YGOUniversalRulesUpdater.ready;return YGOUniversalRulesUpdater.status();}')
                check('Installed production packet restores with all external requests blocked',restored['status']=='RULES_RESTORED' and restored['sequence']==sequence and len(requests)==before,restored)
                check('Actual provider resources were fetched without response fixtures',API in requests and all(any(address.endswith('/'+name) for address in requests) for name in ['manifest.json','card-data.json.gz','scripts.json.gz','script-sources.json.gz']))
                check('No uncaught browser errors',not errors,errors)
                context.close();done=True
            finally:browser.close()
    finally:
        server.shutdown();server.server_close()
        report={'schema':'ygo-native-rules-live-browser/v1','pass':done and all(row['pass'] for row in checks),'checks':checks,'htmlSha256':hashlib.sha256(html.read_bytes()).hexdigest(),'publicationCommit':commit,'sequence':sequence,'providerResponsesMocked':False,'nativeEngineMocked':False,'tlsVerificationDisabled':False,'providerRequests':requests,'pageErrors':errors,'installation':installed,'deliveryMode':'LOCALHOST_HTML_AND_REAL_HTTPS_PROVIDER','fileModeVerified':False}
        report_path.parent.mkdir(parents=True,exist_ok=True);report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'pass':report['pass'],'checks':len(checks),'report':str(report_path)}))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html',type=Path,default=ROOT/'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--commit',required=True)
    parser.add_argument('--sequence',type=int,required=True)
    parser.add_argument('--report',type=Path,default=ROOT/'.cache/universal/rules-live-report.json')
    args=parser.parse_args();main(args.html,args.commit,args.sequence,args.report)

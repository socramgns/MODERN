#!/usr/bin/env python3
"""Real packaged UI: native-bound catalogue, exact-ID import and rule pairing.

Only the local HTML is served. Every external request is blocked; a complete
previously published packet is imported from disk through the file input.
No backend, worker, native core, response or replay API is replaced.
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
ALT_MELODY=48800176
MELODY=48800175
BLUE_EYES=89631139
ALTERNATIVE=38517737


def declaration():
    pack=json.loads((ROOT/'.cache/universal/card-data.json').read_text())
    known={row[0] for row in json.loads((ROOT/'src/data/cards.json').read_text())}
    normals=[int(code) for code,row in pack['recordsBySource']['cards.cdb'].items()
             if row['data']['type']==17 and row['data']['level']>=7 and row['data']['alias']==0
             and row['sourceTags']['ot']&2 and int(code) in known and int(code)!=BLUE_EYES][:11]
    assert len(normals)==11
    deck={'main':[{'id':ALT_MELODY,'qty':1},{'id':BLUE_EYES,'qty':3},
                  {'id':ALTERNATIVE,'qty':2}]+[{'id':code,'qty':3} for code in normals]
                 +[{'id':69140098,'qty':1}],'extra':[],'side':[]}
    opening=[ALT_MELODY,BLUE_EYES,BLUE_EYES,BLUE_EYES,normals[0]]
    remaining=[row['id'] for row in deck['main'] for _ in range(row['qty'])]
    for code in opening:remaining.remove(code)
    assert len(remaining)==35 and remaining.count(ALTERNATIVE)==2
    return {'deck':deck,'openingIds':opening,'remainingDeckIds':remaining,
            'context':{'format':'tcg','opponentPolicy':'PASS'}}


def main(html,packet,report_path):
    checks,errors=[],[]
    completed=False
    packet_info=json.loads(packet.read_text())
    packet_sequence=packet_info['release']['sequence']
    assert type(packet_sequence) is int and packet_sequence>0
    publication_binding=packet_info['release']['binding']
    source_commit=packet_info['release']['cardDataCommit']
    scenario=declaration()
    def check(name,value,detail=None):
        row={'name':name,'pass':bool(value)}
        if detail is not None:row['detail']=detail
        checks.append(row);print(('PASS ' if value else 'FAIL ')+name,flush=True)
        assert value,(name,detail)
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
                page=context.new_page();page.on('pageerror',lambda error:errors.append(str(error)))
                page.set_default_timeout(120000)
                page.goto(origin+'/analyzer.html',wait_until='load')
                page.wait_for_function('window.YGOUniversalRulesUpdater&&window.YGONativeCatalogProjection')
                initial=page.evaluate('''async()=>{await YGODataCatalog.ready;await YGOUIState.ready;await YGOComboWorkbench.ready;await YGOUniversalWorkbench.ready;await YGOUpdates.ready;await YGOUniversalRulesUpdater.ready;await YGOUpdates.configure({automatic:false});await YGOUniversalRulesUpdater.configure({automatic:false});return{status:YGOUniversalRulesUpdater.status(),needs:YGOUniversalBackend.catalogueNeedsSynchronization(),catalogue:YGODataCatalog.runtimeNativeBinding(),native:YGOUniversalBackend.nativeBinding(),source:YGODataCatalog.manifest.sourceCommit,embedded:YGOUniversalBackend.sourceAssets().manifest.cardDataCommit};}''')
                check('Startup synchronizes the UI catalogue with embedded native rules',not initial['needs'] and initial['catalogue']==initial['native'] and initial['source']==initial['embedded'],initial)
                identity=page.evaluate('''()=>{const C=YGODataCatalog,c=C.lookup(48800176),rush=C.lookup(160011001);return{baseHas:C.baseSnapshot().rows.some(r=>r[0]===48800176),id:c?.id,alias:c?.alias,name:c?.name,matched:c?.technicalSourceMatched,known:C.canonicalIdentity(48800176),newRush:C.lookup(160462005)!==null,official:C.status().officialMetadataCertified,rush:{id:rush?.id,source:rush?.source,ot:rush?.ot,matched:rush?.technicalSourceMatched,baseHas:C.baseSnapshot().rows.some(r=>r[0]===160011001),rushPool:C.poolEvidence(rush,'rush'),tcgPool:C.poolEvidence(rush,'tcg')}};}''')
                check('An absent base passcode becomes a selectable exact-ID technical alias',identity['baseHas'] is False and identity['id']==ALT_MELODY and identity['alias']==MELODY and identity['matched'] is True and identity['known']['canonicalId']==MELODY,identity)
                check('A later package-only Rush identity is absent before that package is installed',identity['newRush'] is False and identity['official'] is False,identity)
                rush=identity['rush']
                check('Embedded Rush additions retain their own source and remain outside the TCG pool',rush['id']==160011001 and rush['baseHas'] is False and rush['source']=='cards-rush.cdb' and rush['ot']&512 and rush['matched'] is True and rush['rushPool']['eligible'] is True and rush['tcgPool']['eligible'] is False,rush)
                page.evaluate('scenario=>YGOComboWorkbench.loadScenario(scenario)',scenario)
                imported=page.evaluate('''()=>{const spec=YGOUniversalWorkbench.input();window.catalogueSpec=structuredClone(spec);return{main:spec.deck.main.map(x=>({id:x.id,qty:x.qty})),opening:spec.openingIds,remaining:spec.remainingDeckIds};}''')
                check('Actual YDK import and scenario retain the alternate physical passcode',imported['main']==scenario['deck']['main'] and imported['opening']==scenario['openingIds'] and imported['remaining']==scenario['remainingDeckIds'],{'opening':imported['opening'],'mainTotal':sum(row['qty'] for row in imported['main'])})
                audit=page.evaluate('''()=>{const s=YGOUniversalWorkbench.input(),deck=structuredClone(s.deck);deck.main.push({id:48800175,qty:3});const result=YGODataCatalog.auditDeck(deck,{format:'tcg',banlist:BANLIST_PROFILES.tcg.data});return{pass:result.pass,errors:result.errors,physical:deckState.main.find(c=>c.id===48800176)?.id};}''')
                check('Canonical and alternate prints count as one copy family without replacing the active ID',audit['pass'] is False and any(row['reason']=='ALIAS_FAMILY_OVER_THREE' for row in audit['errors']) and audit['physical']==ALT_MELODY,audit)
                page.evaluate('()=>YGOReferenceView.openTools("ygoUniversalWorkbench")')
                search=page.evaluate('''async()=>{const r=await YGOUniversalWorkbench.run({goal:'resources',limits:{maxNodes:500,maxResponses:40,maxMs:20000,maxQueue:2500,maxChoices:256,maxWork:20000,maxLines:5}});window.catalogueResult=r;return{pass:r.pass,status:r.status,count:r.lines?.length,scope:r.scope,stats:r.stats};}''')
                check('The exact-ID native input produces one to five freshly verified plays',search.get('pass') is True and 1<=search.get('count',0)<=5,search)
                evidence=page.evaluate('''()=>{const index=catalogueResult.lines.findIndex(line=>line.transcript.messages.some(m=>m.type===50&&m.from?.location===2&&m.to?.location===16&&(m.reason&128))&&line.transcript.messages.filter(m=>m.type===50&&m.card===38517737&&m.from?.location===1&&m.to?.location===2).length===2);if(index<0)return{found:false,diagnostics:catalogueResult.lines.map(line=>({decisions:line.decisions.length,moves:line.transcript.messages.filter(m=>m.type===50&&(m.from?.location===2&&m.to?.location===16||m.from?.location===1&&m.to?.location===2)).map(m=>({card:m.card,from:m.from,to:m.to,reason:m.reason})),ownActions:line.decisions.filter(d=>d.player===0).map(d=>({type:d.promptType,response:d.response})).slice(0,8)}))};const line=catalogueResult.lines[index],frames=line.transcript.snapshots.filter(s=>s.status!=='READY'),at=frames.findIndex(s=>s.zones.find(z=>z.controller===0&&z.location===2)?.cards.filter(c=>c?.code===38517737).length===2);window.catalogueChosen=line;return{found:true,index,frame:at,physical:line.sourceSpec.openingIds[0],costs:line.transcript.messages.filter(m=>m.type===50&&m.from?.location===2&&m.to?.location===16&&(m.reason&128)).map(m=>({card:m.card,reason:m.reason})),searched:line.transcript.messages.filter(m=>m.type===50&&m.card===38517737&&m.from?.location===1&&m.to?.location===2).map(m=>m.card),replay:line.replay?.status};}''')
                check('Melody executes a native discard cost and searches both physical Alternative copies',evidence.get('found') is True and evidence.get('physical')==ALT_MELODY and len(evidence.get('costs',[]))>=1 and len(evidence.get('searched',[]))==2 and evidence.get('frame',-1)>=0,evidence)
                fresh=page.evaluate('''async()=>{const line=catalogueChosen,p=await YGOUniversalBackend.replay(line,{deck:line.sourceSpec.deck,context:line.context});return{pass:p.pass,status:p.status,binding:p.engineBinding,physical:line.sourceSpec.openingIds[0]};}''')
                check('A separate fresh native replay preserves the alternate physical source ID',fresh.get('pass') is True and fresh.get('status')=='FRESH_NATIVE_REPLAY' and fresh.get('physical')==ALT_MELODY,fresh)
                page.wait_for_function('n=>document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===n',arg=search['count'])
                article=page.locator('#comboVisualTop5 .ygo-reference-replay').nth(evidence['index'])
                for _ in range(evidence['frame']):article.get_by_role('button',name='Siguiente',exact=True).click()
                rendered=article.evaluate('''e=>({original:e.closest('#comboVisualTop5')!==null,field:!!e.querySelector('.ygo449-field'),own:e.querySelector('[data-role="own-resources"]')?.textContent,text:e.textContent.includes('Alternative'),fakeUid:!!e.querySelector('[data-uid]')})''')
                check('The verified native result renders in the original Top 5 video container',rendered['original'] and rendered['field'] and rendered['text'] and not rendered['fakeUid'],rendered)
                page.locator('#ygoNativeRulesImport').set_input_files(str(packet))
                page.wait_for_function('sequence=>YGOUniversalRulesUpdater.status().sequence===sequence&&!YGOUniversalRulesUpdater.isBusy||!!YGOUniversalRulesUpdater.status().lastError',arg=packet_sequence)
                installed=page.evaluate('''async()=>{const n=await YGOUpdateStore.load('native-rules'),c=await YGOUpdateStore.load('catalogue');return{status:YGOUniversalRulesUpdater.status(),native:n.current?.release?.binding,catalogue:c.current?.nativeRulesBinding,manifest:c.current?.manifest?.nativeRulesBinding,source:c.current?.sourceCommit,sequence:n.current?.release?.sequence,needs:YGOUniversalBackend.catalogueNeedsSynchronization(),nativeRevision:n.revision,catalogueRevision:c.revision,search:YGOUniversalWorkbench.lastSearch,videoCount:document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length};}''')
                check('Installing local published bytes stores and activates the same native/catalogue pair',installed['status']['sequence']==packet_sequence and installed['native']==publication_binding and installed['catalogue']==publication_binding and installed['manifest']==publication_binding and installed['source']==source_commit and installed['needs'] is False,installed)
                check('Changing the coordinated package invalidates previous analyses and videos',installed['search'] is None and installed['videoCount']==0)
                rush_install=page.evaluate('''async()=>{const C=YGODataCatalog,rush=C.lookup(160462005),before=JSON.stringify({deck:deckState,input:YGOUniversalWorkbench.input()}),bad=structuredClone(catalogueSpec);bad.context=structuredClone(YGOUniversalWorkbench.input().context);const row=bad.deck.main.find(r=>r.qty>1&&bad.remainingDeckIds.includes(r.id));row.qty--;bad.deck.main.push({id:160462005,qty:1});bad.remainingDeckIds[bad.remainingDeckIds.indexOf(row.id)]=160462005;let rejection;try{await YGOUniversalBackend.validateScenario(bad);rejection=null;}catch(e){rejection={code:e.code,message:e.message};}return{rush:{id:rush?.id,source:rush?.source,ot:rush?.ot,matched:rush?.technicalSourceMatched},rushPool:C.poolEvidence(rush,'rush'),tcgPool:C.poolEvidence(rush,'tcg'),addition:C.manifest.addedRushSourceMatches?.find(r=>r.id===160462005),isPrimary:C.manifest.addedPrimarySourceMatches?.some(r=>r.id===160462005),rejection,unchanged:before===JSON.stringify({deck:deckState,input:YGOUniversalWorkbench.input()})};}''')
                check('A real update adds the new exact Rush identity without promoting it into TCG',rush_install['rush']['id']==160462005 and rush_install['rush']['source']=='cards-rush.cdb' and rush_install['rush']['ot']&512 and rush_install['rush']['matched'] is True and rush_install['rushPool']['eligible'] is True and rush_install['tcgPool']['eligible'] is False and rush_install['addition']['source']=='cards-rush.cdb' and rush_install['isPrimary'] is False,rush_install)
                check('Native TCG validation rejects the new Rush copy before changing physical input',rush_install['rejection'] is not None and rush_install['rejection']['code']=='NATIVE_DECK_CONSTRUCTION_REJECTED' and 'OUTSIDE_TECHNICAL_POOL' in rush_install['rejection']['message'] and rush_install['unchanged'],rush_install['rejection'])
                page.reload(wait_until='load');page.wait_for_function('window.YGOUniversalRulesUpdater')
                restored=page.evaluate('''async()=>{await YGOUniversalRulesUpdater.ready;await YGOComboWorkbench.ready;await YGOUniversalWorkbench.ready;const n=await YGOUpdateStore.load('native-rules'),c=await YGOUpdateStore.load('catalogue');return{status:YGOUniversalRulesUpdater.status(),native:n.current?.release?.binding,catalogue:c.current?.nativeRulesBinding,source:c.current?.sourceCommit,nativeRevision:n.revision,catalogueRevision:c.revision,needs:YGOUniversalBackend.catalogueNeedsSynchronization()};}''')
                check('Offline reload restores the pair without rewriting its durable revisions',restored['status']['sequence']==packet_sequence and restored['native']==restored['catalogue']==publication_binding and restored['source']==source_commit and restored['nativeRevision']==installed['nativeRevision'] and restored['catalogueRevision']==installed['catalogueRevision'] and not restored['needs'],restored)
                page.evaluate('scenario=>YGOComboWorkbench.loadScenario(scenario)',scenario)
                recovery=page.evaluate('''async()=>{const physical=()=>JSON.stringify(deckState.main.map(c=>({id:c.id,qty:c.qty})));const before=await YGOUpdateStore.load('native-rules'),deck=physical(),spec=YGOUniversalWorkbench.input();const reset=await YGODataCatalog.resetRuntimeSnapshot();const needs=YGOUniversalBackend.catalogueNeedsSynchronization();const rejected=await YGOUniversalBackend.search(spec,{limits:{maxNodes:1,maxResponses:1,maxMs:100}});const sync=await YGOUniversalRulesUpdater.synchronizeCatalogue(),after=await YGOUpdateStore.load('native-rules');return{reset:reset.pass,needs,rejected:{pass:rejected.pass,status:rejected.status},sync,coherent:!YGOUniversalBackend.catalogueNeedsSynchronization(),source:YGODataCatalog.manifest.sourceCommit,nativeHistoryPreserved:JSON.stringify(before.current)===JSON.stringify(after.current)&&JSON.stringify(before.previous)===JSON.stringify(after.previous),physicalDeckPreserved:deck===physical(),aliasID:deckState.main.find(c=>c.id===48800176)?.id};}''')
                check('A catalogue reset blocks native analysis until the pair is resynchronized',recovery['reset'] and recovery['needs'] and recovery['rejected']['pass'] is False and recovery['rejected']['status']=='NATIVE_CATALOGUE_SYNC_REQUIRED',recovery)
                check('Offline repair preserves native history and the exact physical deck',recovery['sync'].get('pass') is True and recovery['coherent'] and recovery['source']==source_commit and recovery['nativeHistoryPreserved'] and recovery['physicalDeckPreserved'] and recovery['aliasID']==ALT_MELODY,recovery)
                rollback=page.evaluate('''async()=>{const r=await YGOUniversalRulesUpdater.rollback(),C=YGODataCatalog,rush=C.lookup(160462005);return{result:r,status:YGOUniversalRulesUpdater.status(),binding:YGOUniversalBackend.nativeBinding(),catalogue:C.runtimeNativeBinding(),source:C.manifest.sourceCommit,embeddedSource:YGO_UNIVERSAL_ASSETS.manifest.cardDataCommit,needs:YGOUniversalBackend.catalogueNeedsSynchronization(),newRush:{exists:rush!==null,matched:rush?.technicalSourceMatched,pool:C.poolEvidence(rush,'rush'),unresolved:C.manifest.unmatchedLegacyRows?.some(row=>row.id===160462005)}};}''')
                check('Rollback restores embedded rules and retains later physical identities as unresolved',rollback['result'].get('pass') is True and rollback['status']['sequence']==0 and rollback['status']['highWaterSequence']>=packet_sequence and rollback['binding']==rollback['catalogue'] and rollback['source']==rollback['embeddedSource'] and not rollback['needs'] and rollback['newRush']['exists'] and rollback['newRush']['matched'] is False and rollback['newRush']['pool']['eligible'] is None and rollback['newRush']['unresolved'],rollback)
                check('No uncaught browser errors',not errors,errors)
                context.close();completed=True
            finally:browser.close()
    finally:
        server.shutdown();server.server_close()
        report={'schema':'ygo-native-catalogue-browser/v1','pass':completed and all(row['pass'] for row in checks),'checks':checks,'pageErrors':errors,'html':str(html),'htmlSha256':hashlib.sha256(html.read_bytes()).hexdigest(),'packetSha256':hashlib.sha256(packet.read_bytes()).hexdigest(),'packetSequence':packet_sequence,'nativeEngineMocked':False,'providerResponsesMocked':False,'externalNetworkAllowed':False,'fileModeVerified':False,'deliveryMode':'LOCALHOST_HTTP','physicalDeviceTest':False,'screenReaderTest':False}
        report_path.parent.mkdir(parents=True,exist_ok=True);report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'pass':report['pass'],'checks':len(checks),'report':str(report_path)}))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--html',type=Path,default=ROOT/'dist/Analizador_YuGiOh_Desarrollo.html')
    parser.add_argument('--packet',type=Path,default=ROOT/'.cache/universal/automation-candidate/release/paquete-reglas.json')
    parser.add_argument('--report',type=Path,default=ROOT/'.cache/universal/catalogue-browser-report.json')
    args=parser.parse_args();main(args.html,args.packet,args.report)

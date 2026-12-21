#!/usr/bin/env python3
"""Focused browser UI fixtures: fresh proofs, stale-result races and native slots.

This deliberately injects controlled backend fixtures. It tests presentation and
async invalidation, not OCG rule correctness or the packaged product build.
"""
import json
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    checks = []
    errors = []

    def check(name, condition):
        checks.append({'name': name, 'pass': bool(condition)})
        assert condition, name

    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(executable_path=shutil.which('chromium'),
                                           headless=True, args=['--no-sandbox'])
        try:
            page = browser.new_page(viewport={'width': 1280, 'height': 900})
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.set_content('''<!doctype html><meta charset="utf-8">
                <div class="app"><div id="anchor" style="height:80px">Baraja</div>
                <div id="comboVisualTop5"></div><div id="comboEndBoard"></div>
                <section id="ygoCausalWorkbench"></section></div>''')
            original_anchor = page.locator('#anchor').bounding_box()
            page.evaluate('''()=>{
              window.fixtureInput={deck:{main:[{id:111,qty:40}],extra:[],side:[]},
                openingIds:[111,111,111,111,111],remainingDeckIds:Array(35).fill(111),
                context:{format:'tcg',opponentPolicy:'PASS',seed:'a'}};
              window.fixtureBinding={core:'one'};window.fixtureLegacy=null;
              window.fixturePendingReplays=[];window.fixtureSearchMode='immediate';
              window.fixtureSearchResolve=null;window.fixtureReplayCalls=0;
              const clone=x=>structuredClone(x);
              window.YGODataCatalog={lookup:code=>({id:code,name:'Carta '+code})};
              window.YGOUpdates={ready:Promise.resolve(true),isPublishing:false};
              window.YGOComboWorkbench={ready:Promise.resolve(true),isBusy:false,
                input:()=>clone(fixtureInput),get lastSearch(){return clone(fixtureLegacy)}};
              window.YGOComboEngine={replay:()=>({pass:true})};
              const zone=(controller,location,cards)=>({controller,location,cards});
              const query=code=>({code,position:1,overlayCards:[111,111]});
              const snapshot=status=>({status,field:{players:[{lp:8000},{lp:9000}]},
                zones:[zone(0,4,[query(111),null,null,null,null,null,query(222)]),
                zone(0,8,[null,null,null,null,null,query(333),null,query(444)]),
                zone(0,2,[query(111)]),zone(0,16,[]),zone(0,32,[])],
                pendingPrompt:{type:11,player:0,summons:[{code:111}]}});
              window.fixtureProof={pass:true,transcript:{
                snapshots:[snapshot('READY'),snapshot('WAITING'),snapshot('WAITING')],
                responses:[{type:1,action:0,index:0}]}};
              window.fixtureSearch={pass:true,backend:'ocgcore',lines:[{
                backend:'ocgcore',context:{format:'tcg'},replay:{pass:true},
                decisions:[{label:'wrong stored label',response:{type:1,action:7,index:null}}],
                snapshots:[{wrong:'cached frames must never be used'}],
                transcript:{wrong:'stored evidence must never be trusted'}}]};
              window.YGOUniversalBackend={ready:Promise.resolve(true),
                capabilities:()=>({available:true}),binding:()=>clone(fixtureBinding),
                search:async()=>fixtureSearchMode==='immediate'?clone(fixtureSearch):
                  new Promise(resolve=>fixtureSearchResolve=resolve),
                replay:()=>{fixtureReplayCalls++;return new Promise((resolve,reject)=>
                  fixturePendingReplays.push({resolve,reject}));}};
            }''')
            page.add_script_tag(path=str(ROOT/'src/app/universal-workbench.js'))
            page.evaluate('async()=>{await YGOUniversalWorkbench.ready;}')
            page.add_script_tag(path=str(ROOT/'src/app/reference-view.js'))
            check('controls_stay_inside_original_closed_options',
                  not page.locator('#ygoUniversalWorkbench').is_visible()
                  and page.locator('#anchor').bounding_box() == original_anchor)
            page.evaluate('async()=>{await YGOUniversalWorkbench.run();}')
            check('saved_pass_does_not_display_unverified_video',
                  page.locator('#comboVisualTop5 .ygo-reference-replay').count() == 0
                  and page.evaluate('fixtureReplayCalls') == 1)
            page.evaluate('()=>fixturePendingReplays.shift().resolve(structuredClone(fixtureProof))')
            page.wait_for_function('document.querySelectorAll("#comboVisualTop5 .ygo-reference-replay").length===1')
            check('fresh_native_proof_renders_all_native_special_slots',
                  page.locator('#comboVisualTop5 [data-location="4"][data-sequence="6"]').count() == 1
                  and page.locator('#comboVisualTop5 [data-location="8"][data-sequence="5"]').count() == 1
                  and page.locator('#comboVisualTop5 [data-location="8"][data-sequence="7"]').count() == 1
                  and 'Materiales: 2' in page.locator('#comboVisualTop5').inner_text()
                  and page.locator('#comboVisualTop5 [data-uid]').count() == 0)
            page.locator('#comboVisualTop5').get_by_role('button', name='Siguiente', exact=True).click()
            check('caption_comes_from_fresh_response_and_pending_prompt',
                  'Invocación Normal · Carta 111' in page.locator('#comboVisualTop5').inner_text()
                  and 'wrong stored label' not in page.locator('#comboVisualTop5').inner_text())
            page.evaluate('''async()=>{
              dispatchEvent(new CustomEvent('ygo-combo-results-invalidated'));
              await YGOUniversalWorkbench.run();
              fixtureInput.context.seed='b';dispatchEvent(new CustomEvent('ygo-ui-state-updated'));
              fixturePendingReplays.shift().resolve(structuredClone(fixtureProof));
            }''')
            page.evaluate('()=>new Promise(resolve=>setTimeout(resolve,20))')
            check('late_replay_cannot_restore_invalidated_video',
                  page.locator('#comboVisualTop5 .ygo-reference-replay').count() == 0
                  and page.evaluate('YGOUniversalWorkbench.lastSearch===null'))
            page.evaluate('''async()=>{await YGOUniversalWorkbench.run();
              fixturePendingReplays.shift().resolve({pass:false,status:'REPLAY_MISMATCH'});}''')
            page.evaluate('()=>new Promise(resolve=>setTimeout(resolve,20))')
            check('rejected_fresh_replay_has_no_video',
                  page.locator('#comboVisualTop5 .ygo-reference-replay').count() == 0)
            page.evaluate('''()=>{
              fixtureSearchMode='deferred';window.fixtureRun=YGOUniversalWorkbench.run();
            }''')
            page.wait_for_function('fixtureSearchResolve!==null')
            page.evaluate('''async()=>{
              fixtureInput.context.seed='c';dispatchEvent(new CustomEvent('ygo-ui-state-updated'));
              fixtureSearchResolve(structuredClone(fixtureSearch));window.fixtureRunResult=await fixtureRun;
              fixtureSearchMode='immediate';
            }''')
            check('search_result_discarded_if_input_changes_while_awaiting',
                  page.evaluate('fixtureRunResult.pass===false&&YGOUniversalWorkbench.lastSearch===null&&!YGOUniversalWorkbench.isBusy')
                  and not page.locator('#ygoUniversalStart').is_disabled()
                  and page.locator('#ygoUniversalStop').is_disabled())
            page.evaluate('''async()=>{await YGOUniversalWorkbench.run();
              fixturePendingReplays.shift().reject(new Error('native replay failure'));}''')
            page.evaluate('()=>new Promise(resolve=>setTimeout(resolve,20))')
            check('replay_rejection_is_handled_without_stale_frame',
                  page.locator('#comboVisualTop5 .ygo-reference-replay').count() == 0)
            synchronous_legacy = page.evaluate('''()=>{
              const state={zones:[{monster:[],spelltrap:[],hand:[],gy:[],banished:[]},
                {monster:[],spelltrap:[],hand:[],gy:[],banished:[]}],lp:[8000,8000]};
              fixtureLegacy={pass:true,lines:[{before:state,state,
                context:{format:'tcg'},actions:[{type:'NORMAL_SUMMON',after:state}]}]};
              dispatchEvent(new CustomEvent('ygo-combo-workbench-updated'));
              return document.querySelectorAll('#comboVisualTop5 .ygo-reference-replay').length;
            }''')
            check('registered_engine_keeps_synchronous_video_path', synchronous_legacy == 1)
            page.evaluate('''()=>{fixtureBinding.core='two';}''')
            check('current_result_accessor_rejects_binding_change_without_event',
                  page.evaluate('YGOUniversalWorkbench.lastSearch===null'))
            check('no_unhandled_page_errors', not errors)
            print(json.dumps({'schema':'ygo-universal-ui-fixtures/v1','pass':True,
                              'checks':checks,'pageErrors':errors,'sourceInjection':True,
                              'nativeRulesTested':False,'packagedBuildTested':False},ensure_ascii=False))
        finally:
            browser.close()


if __name__ == '__main__':
    main()

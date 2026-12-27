/* Fixed OCG regression scenarios for a candidate native data/Lua package.
 * Actual responses and fresh native replays are required; this is not a
 * certificate for every card, format, official pool or possible interaction. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.YGOUniversalCoreFormatProbe=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 function fault(detail,cause){return Object.assign(new Error('RULES_NATIVE_OCG_PROBE: '+detail),{code:'RULES_NATIVE_PROBE_FAILED',context:{format:'ocg',causeCode:cause?.code||null}});}
 const requireThat=(condition,detail)=>{if(!condition)throw fault(detail);};
 async function run(input,deps){
  try{
   const R=deps?.runtime,D=deps?.decisions,sdk=input?.sdk;
   requireThat(R&&typeof R.create==='function'&&typeof R.replay==='function'&&typeof D?.enumerate==='function','native dependencies unavailable');
   requireThat(typeof sdk?.OcgDuelMode?.MODE_MR5==='bigint'&&sdk.OcgDuelMode.MODE_MR5>=0n,'modern OCG mode unavailable');
   // MR5 keeps the pinned core's default OCG trigger handling. No TCG SEGOC,
   // first-turn draw or pseudo-shuffle flag is added to these scenarios.
   const flags=String(sdk.OcgDuelMode.MODE_MR5),team=()=>({startingLP:8000,startingDrawCount:0,drawCountPerTurn:0});
   const spec=(hand,deck)=>({seed:['1','2','3','4'],flags,team1:team(),team2:team(),players:[{initialHand:hand,remainingDeck:deck,extraDeck:[]},{initialHand:[],remainingDeck:[],extraDeck:[]}],setupPlacements:[]});
   const zone=(snapshot,location)=>snapshot.zones.find(row=>row.controller===0&&row.location===location).cards.filter(Boolean);
   function choices(snapshot){
    const result=D.enumerate(snapshot.pendingPrompt,{maxChoices:256,maxWork:10000});
    requireThat(!result.unsupportedPrompt&&result.complete&&result.choices.length,'unhandled native OCG fixture prompt');return result.choices;
   }
   async function drive(duel,snapshot,done){
    for(let step=0;step<64;step++){
     if(done(snapshot))return snapshot;
     requireThat(snapshot.status==='WAITING','native OCG fixture ended unexpectedly');
     const prompt=snapshot.pendingPrompt,all=choices(snapshot);let choice;
     if(prompt.type===16)choice=all.find(row=>row.response.index===null);
     else if(prompt.type===12||prompt.type===13)choice=all.find(row=>row.response.yes===false);
     else if(prompt.type===26)choice=all.find(row=>row.finish)||all.find(row=>row.selectionRefs.some(ref=>ref.source==='select_cards'))||all[0];
     else if(prompt.type===19)choice=all.find(row=>row.response.position===1)||all[0];
     else{requireThat(prompt.type!==11&&prompt.type!==10,'implicit OCG phase action forbidden');choice=all.find(row=>!row.cancellation)||all[0];}
     requireThat(choice,'native OCG fixture response unavailable');snapshot=await duel.respond(choice.response);
    }
    throw fault('native OCG fixture response limit');
   }
   let freshReplays=0;
   async function fixture(name,initial,work){
    const options={...input,spec:initial};delete options.readyCore;
    const duel=await R.create(options);
    try{
     await work(duel);
     requireThat((await R.replay(options,duel.getTranscript())).matches===true,name+' fresh replay mismatch');freshReplays++;
    }finally{await duel.destroy();}
   }
   const checks=[];
   await fixture('ocg-draw-and-recovery',spec([70368879],[89631139]),async duel=>{
    let snapshot=await drive(duel,await duel.start(),s=>s.pendingPrompt?.type===11);
    const activate=choices(snapshot).find(row=>row.response.type===1&&row.response.action===5&&row.selectionRefs.some(ref=>ref.code===70368879));
    requireThat(activate,'OCG Upstart activation unavailable');
    snapshot=await drive(duel,await duel.respond(activate.response),s=>s.pendingPrompt?.type===11);
    requireThat(zone(snapshot,2).length===1&&zone(snapshot,2)[0].code===89631139&&zone(snapshot,16).some(card=>card.code===70368879)&&snapshot.field.players[1].lp===9000,'OCG Upstart draw/recovery');
    checks.push('OCG_DRAW_AND_RECOVERY');
   });
   await fixture('ocg-public-before-private-hand-trigger',spec([18063928,94656263,69140098],[]),async duel=>{
    let snapshot=await drive(duel,await duel.start(),s=>s.pendingPrompt?.type===11);
    const summon=choices(snapshot).find(row=>row.response.type===1&&row.response.action===0&&row.selectionRefs.some(ref=>ref.code===18063928));
    requireThat(summon,'OCG Tin Goldfish normal summon unavailable');
    snapshot=await drive(duel,await duel.respond(summon.response),s=>(s.pendingPrompt?.type===12&&[18063928,94656263].includes(s.pendingPrompt.code))||(s.pendingPrompt?.type===16&&s.pendingPrompt.selects?.some(card=>[18063928,94656263].includes(card.code))));
    requireThat(snapshot.pendingPrompt.type===12&&snapshot.pendingPrompt.code===18063928&&snapshot.pendingPrompt.location===4,'OCG public Tin Goldfish trigger must precede the private hand trigger');
    const decline=choices(snapshot).find(row=>row.response.type===2&&row.response.yes===false);requireThat(decline,'OCG public trigger decline unavailable');
    snapshot=await drive(duel,await duel.respond(decline.response),s=>s.pendingPrompt?.type===16&&s.pendingPrompt.selects?.some(card=>card.code===94656263));
    const privateTrigger=choices(snapshot).find(row=>row.response.type===8&&row.response.index!==null&&row.selectionRefs.some(ref=>ref.code===94656263&&ref.location===2));
    requireThat(privateTrigger,'OCG Kagetokage private hand trigger unavailable');
    snapshot=await drive(duel,await duel.respond(privateTrigger.response),s=>s.pendingPrompt?.type===11);
    requireThat(zone(snapshot,4).length===2&&[18063928,94656263].every(code=>zone(snapshot,4).some(card=>card.code===code))&&zone(snapshot,2).length===1&&zone(snapshot,2)[0].code===69140098,'OCG private hand trigger did not execute its actual summon');
    checks.push('OCG_PUBLIC_TRIGGER_BEFORE_PRIVATE_HAND_TRIGGER');
   });
   return{pass:true,format:'ocg',flags,nativeRuleFlags:['MODE_MR5'],checks,freshReplays,scope:'FIXED_OCG_REGRESSION_SCENARIOS_ONLY',officialLegalityCertified:false,universalCertified:false};
  }catch(error){if(error?.code==='RULES_NATIVE_PROBE_FAILED')throw error;throw fault(String(error?.message||error),error);}
 }
 return Object.freeze({run});
});

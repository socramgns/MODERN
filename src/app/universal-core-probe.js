/* Fixed regression scenarios for a candidate Lua/data release. These execute
 * the real native core; they do not certify the complete card database. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.YGOUniversalCoreProbe=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const requireThat=(ok,detail)=>{if(!ok)throw Object.assign(new Error('RULES_NATIVE_PROBE: '+detail),{code:'RULES_NATIVE_PROBE_FAILED'});};
 async function run(base,deps){
  const R=deps.runtime,D=deps.decisions,sdk=base.sdk,flags=sdk.OcgDuelMode.MODE_MR5|0x10n;
  const team={startingLP:8000,startingDrawCount:0,drawCountPerTurn:0},empty={initialHand:[],remainingDeck:[],extraDeck:[]};
  const spec=(own,setupPlacements=[])=>({seed:['1','2','3','4'],flags:String(flags),team1:team,team2:team,players:[own,empty],setupPlacements});
  const zone=(s,location)=>s.zones.find(z=>z.controller===0&&z.location===location).cards.filter(Boolean);
  function choices(s){const e=D.enumerate(s.pendingPrompt);requireThat(!e.unsupportedPrompt&&e.complete&&e.choices.length,'unhandled fixture prompt');return e.choices;}
  async function drive(duel,s,done){
   for(let i=0;i<64;i++){
    if(done(s))return s;requireThat(s.status==='WAITING','unexpected end');const p=s.pendingPrompt,all=choices(s);let choice;
    if(p.type===16)choice=all.find(c=>c.response.index===null);
    else if(p.type===12||p.type===13)choice=all.find(c=>c.response.yes===false);
    else if(p.type===26)choice=all.find(c=>c.finish)||all.find(c=>c.selectionRefs.some(r=>r.source==='select_cards'))||all[0];
    else if(p.type===19)choice=all.find(c=>c.response.position===1)||all[0];
    else{requireThat(p.type!==11&&p.type!==10,'implicit phase action');choice=all.find(c=>!c.cancellation)||all[0];}
    requireThat(choice,'fixture response unavailable');s=await duel.respond(choice.response);
   }
   requireThat(false,'fixture response limit');
  }
  async function fixture(name,initial,work){const options={...base,spec:initial},duel=await R.create(options);try{const result=await work(duel);requireThat((await R.replay(options,duel.getTranscript())).matches===true,name+' fresh replay');return result;}finally{await duel.destroy();}}
  const checks=[];
  await fixture('draw-and-recovery',spec({initialHand:[70368879],remainingDeck:[89631139],extraDeck:[]}),async duel=>{
   let s=await drive(duel,await duel.start(),s=>s.pendingPrompt?.type===11);
   const a=choices(s).find(c=>c.response.type===1&&c.response.action===5&&c.selectionRefs.some(r=>r.code===70368879));requireThat(a,'Upstart activation');
   s=await drive(duel,await duel.respond(a.response),s=>s.pendingPrompt?.type===11);
   requireThat(zone(s,2).length===1&&zone(s,2)[0].code===89631139&&zone(s,16)[0]?.code===70368879&&s.field.players[1].lp===9000,'Upstart draw/recovery');checks.push('DRAW_AND_RECOVERY');
  });
  await fixture('empty-deck-restriction',spec({initialHand:[70368879],remainingDeck:[],extraDeck:[]}),async duel=>{
   const s=await drive(duel,await duel.start(),s=>s.pendingPrompt?.type===11);requireThat(!s.pendingPrompt.activates.some(c=>c.code===70368879),'Empty deck must forbid activation');checks.push('EMPTY_DECK_RESTRICTION');
  });
  await fixture('xyz-materials',spec({initialHand:[],remainingDeck:[],extraDeck:[84013237]},[{team:0,code:69140098,location:4,sequence:0,position:1},{team:0,code:15025844,location:4,sequence:1,position:1}]),async duel=>{
   let s=await drive(duel,await duel.start(),s=>s.pendingPrompt?.type===11);const a=choices(s).find(c=>c.response.type===1&&c.response.action===1&&c.selectionRefs.some(r=>r.code===84013237));requireThat(a,'Utopia summon');
   s=await drive(duel,await duel.respond(a.response),s=>s.pendingPrompt?.type===11);const monsters=zone(s,4);requireThat(monsters.length===1&&monsters[0].code===84013237&&JSON.stringify([...monsters[0].overlayCards].sort((a,b)=>a-b))==='[15025844,69140098]','Two physical Xyz materials');checks.push('XYZ_MATERIALS');
  });
  return{pass:true,checks,freshReplays:checks.length,scope:'FIXED_NATIVE_REGRESSION_SCENARIOS_ONLY',universalCertified:false};
 }
 return Object.freeze({run});
});

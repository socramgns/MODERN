'use strict';
// Diagnostic adapter only. This is not a claim of a supported gameplay card.
const fs=require('node:fs');
const {setupR37,I,EFFECT}=require('/workspace/MODERN-r37/tests/mirrorjade_departure_r37.cjs');
(async()=>{const h=await setupR37(),{W,E,make,fuse,step,blackout,resolve,uid,P}=h,H=E.helpers;
P.registerEffect({id:'QA_MOVE_MIRRORJADE_AFTER_DEPARTURE',cardId:I.MIRRORJADE,kind:'MONSTER_EFFECT',spellSpeed:1,activationZones:['monster'],enumerate(s,{priorityPlayer:p}){return s.zones[p].monster.filter(x=>H.baseId(x)===I.MIRRORJADE).map(x=>({player:p,sourceUid:x.uid}));},prepare(){return{packet:{},events:[],paid:[]};},resolve(s,l){H.move(s,l.sourceUid,'banished');return{events:[{type:'QA_DIAGNOSTIC_ONLY_GY_TO_BANISH',sourceUid:l.sourceUid}]};}});
const t=fuse(make());const m=uid(t,0,'monster',I.MIRRORJADE);step(t,'PRIORITY_ACTIVATE',a=>a.effectId==='QA_MOVE_MIRRORJADE_AFTER_DEPARTURE');blackout(t);resolve(t);
const report={schema:'r37-independent-diagnostic-probe/v1',gameplayWitness:false,reason:'Uses a process-local diagnostic adapter to exercise pending-trigger expiration through real E.execute lifecycle; no repository engine/test modification.',mirrorjadeUid:m,finalZone:H.locate(t.state,m)?.zone,observations:t.state.events.filter(e=>e.type==='MIRRORJADE_DEPARTURE_OBSERVED'),expired:t.state.events.filter(e=>e.type==='TRIGGER_OPPORTUNITY_EXPIRED'),hasDepartureActivation:E.enumerate(t.state).some(a=>a.effectId===EFFECT),priorityWindowOpen:P.isOpen(t.state),expectedPriorityWindowOpen:true,triggerOrder:t.state.duel?.triggerOrder||null,pending:t.state.pendingTriggers};
fs.writeFileSync('/workspace/r37-validation/mirrorjade-rules/priority-expiry-probe.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));})();

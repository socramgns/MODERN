'use strict';
const fs=require('node:fs');
const {setupR37}=require('/workspace/MODERN-r37/tests/mirrorjade_departure_r37.cjs');
(async()=>{const {E,make}=await setupR37(),t=make({hands:[[23771716,47372349,97127906,70924884,64428736],[23771716,47372349,97127906,70924884,64428736]],placements:[],extra:[[],[]]}),prefix={before:structuredClone(t.initial),after:structuredClone(t.initial),state:structuredClone(t.initial),actions:{length:1},deckFingerprint:t.initial.deckFingerprint,context:structuredClone(t.initial.context)},report={schema:'r37-independent-search-prefix-diagnostic/v1',gameplayWitness:false,case:'Malformed explicit replayPrefix.actions object must fail closed without throwing',existingReplayResult:E.replay(prefix,{deck:t.deck})};
try{const r=await E.search(t.state,{replayPrefix:prefix,maxDepth:4,maxStates:200,maxMs:2000,checkCurrentDeck:false});report.searchResult={pass:r.pass,status:r.status};}catch(error){report.searchThrew=String(error);}
fs.writeFileSync('/workspace/r37-validation/mirrorjade-rules/search-prefix-probe.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));})();

/* CALCULAR enters the general engine for its declared supported formats.
 * Single or multiple seeded openings never certify global optimality. */
(()=>{'use strict';
const W=window,D=document,$=id=>D.getElementById(id),selector='.main-calc-pad button.calc';
const copy=value=>structuredClone(value),state={ready:false,busy:false,phase:'INITIALIZING',status:'INITIALIZING',job:null,last:null,lastKey:null};
let nextJob=0,resolveReady;
const ready=new Promise(resolve=>{resolveReady=resolve;});
const fault=(code,message)=>Object.assign(new Error(message||code),{code});
const stable=value=>JSON.stringify(value,(_,item)=>typeof item==='bigint'?{$bigint:String(item)}:
 item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
function format(){
 let value;
 try{value=W.YGOUIState?.getFormatContext?.()?.format;}catch(_){}
 try{value=value||W.YGOAlpha973?.activeFormatKey?.();}catch(_){}
 value=value||W.__YGO_ACTIVE_BAN_KEY;
 return typeof value==='string'?String(W.YGOFormats?.keyOf?.(value)||value).trim():null;
}
function applicable(){try{const caps=W.YGOUniversalBackend?.capabilities?.();return caps?.available===true&&(caps.formats||['tcg']).includes(format());}catch(_){return false;}}
function message(text,kind='warn'){
 const target=$('mainYdkStatus');if(target){target.textContent=text;target.className='main-ydk-status '+kind;}
}
function physicalDeck(deck){return Object.fromEntries(['main','extra','side'].map(zone=>[zone,
 (Array.isArray(deck?.[zone])?deck[zone]:[]).map(row=>[row?.id??row?.cardId,row?.qty??1])]));}
function requestKey(){
 const hand=[...($('ygoCausalHand')?.querySelectorAll('select')||[])].map(select=>Number(select.value)||0);
 return stable({deck:physicalDeck(W.deckState),format:format(),name:$('name')?.value??null,date:$('date')?.value??null,
  archetype:$('arch')?.value??null,hand:hand.every(id=>id===0)?[]:hand,seed:$('ygoCausalSeed')?.value??'ygo-2026-1',
  order:$('ygoUniversalOrder')?.value||'first',opponentPolicy:$('ygoUniversalOpponentPolicy')?.value||'pass-optional',
  horizon:$('ygoUniversalHorizon')?.value||'1',searchBudget:$('ygoUniversalBudget')?.value??null,adversarial:$('ygoNativeAdversarialEnabled')?.checked===true,goal:$('ygoUniversalGoal')?.value||'resources',samples:W.YGOUniversalSamplesWorkbench?.config?.()||null,history:W.YGOUniversalHistoryWorkbench?.report?.().descriptor||null});
}
function guard(){
 const spec=W.YGOUniversalWorkbench.input();
 return stable({deck:physicalDeck(spec.deck),openingIds:spec.openingIds,remainingDeckIds:spec.remainingDeckIds,
  setup:spec.setup,nativeHistory:spec.nativeHistory,samples:W.YGOUniversalSamplesWorkbench?.config?.()||null,opponentDeck:spec.opponentDeck?physicalDeck(spec.opponentDeck):null,
  opponentOpeningIds:spec.opponentOpeningIds,opponentRemainingDeckIds:spec.opponentRemainingDeckIds,
  context:spec.context,binding:W.YGOUniversalBackend.binding(),goal:$('ygoUniversalGoal')?.value||null,searchBudget:$('ygoUniversalBudget')?.value??null,
  name:$('name')?.value??null,date:$('date')?.value??null,archetype:$('arch')?.value??null});
}
function ensure(job){
 if(job.cancelled||state.job!==job)throw fault(job.reason||'NATIVE_DECK_ENTRY_CANCELLED','La exploración se canceló o cambió su contexto.');
 if(state.phase==='WAITING_READY'&&requestKey()!==job.requestKey)
  throw fault('NATIVE_DECK_ENTRY_CONTEXT_CHANGED','La baraja o el formato cambiaron durante la preparación. Vuelve a calcular.');
 if(!applicable())throw fault('NATIVE_DECK_ENTRY_CONTEXT_CHANGED','El formato cambió. Vuelve a calcular con el formato seleccionado.');
 if(job.inputKey!==null&&guard()!==job.inputKey)throw fault('NATIVE_DECK_ENTRY_CONTEXT_CHANGED','La baraja, mano, orden o reglas cambiaron. Vuelve a calcular.');
}
function claimButton(job){
 const button=D.querySelector(selector);if(!button)return;
 job.button={element:button,disabled:button.disabled,ariaBusy:button.getAttribute('aria-busy')};
 button.dataset.ygoNativeEntryBusy=String(job.id);button.disabled=true;button.setAttribute('aria-busy','true');
}
function releaseButton(job){
 if(!job.button)return;
 for(const button of new Set([job.button.element,D.querySelector(selector)])){
  if(!button||button.dataset.ygoNativeEntryBusy!==String(job.id))continue;
  button.disabled=job.button.disabled;
  if(job.button.ariaBusy===null)button.removeAttribute('aria-busy');else button.setAttribute('aria-busy',job.button.ariaBusy);
  delete button.dataset.ygoNativeEntryBusy;
 }
}
function handAndOrder(spec){
 const opening=spec.openingIds,size=W.YGOUniversalCoreScenario?.policy?.(spec.context?.format)?.openingHandSize||5;
 if(!Array.isArray(opening)||opening.length!==size||opening.some(id=>!Number.isSafeInteger(id)||id<1||id>0xffffffff))
  throw fault('NATIVE_DECK_ENTRY_HAND_REQUIRED','Completa o importa la mano inicial de '+size+' cartas del formato; no se sustituirá una mano parcial.');
 if(!Array.isArray(spec.remainingDeckIds))throw fault('NATIVE_DECK_ENTRY_ORDER_REQUIRED',
  'La mano se conserva. Importa su orden restante o vuelve a muestrear explícitamente; los robos no se inventan.');
 const physical=[];
 if(!Array.isArray(spec.deck?.main))throw fault('NATIVE_DECK_ENTRY_DECK_REQUIRED','Carga o crea primero una baraja.');
 for(const row of spec.deck.main){
  const id=Number(row?.id??row?.cardId),quantity=row?.qty??1;
  if(!Number.isSafeInteger(id)||id<1||id>0xffffffff||!Number.isSafeInteger(quantity)||quantity<1||quantity>60)
   throw fault('NATIVE_DECK_ENTRY_PHYSICAL_COPIES','La baraja contiene identidades o cantidades físicas inválidas.');
  for(let at=0;at<quantity;at++)physical.push(id);
 }
 for(const id of [...opening,...spec.remainingDeckIds]){
  const at=Number.isSafeInteger(id)&&id>0&&id<=0xffffffff?physical.indexOf(id):-1;
  if(at<0)throw fault('NATIVE_DECK_ENTRY_PHYSICAL_COPIES','La mano y el orden no corresponden a las copias físicas de la baraja.');
  physical.splice(at,1);
 }
 if(physical.length)throw fault('NATIVE_DECK_ENTRY_ORDER_INCOMPLETE','Faltan copias en el orden restante. Completa o importa el escenario sin inventar robos.');
}
function limits(spec,multiple=false){
 if(!multiple&&typeof W.YGOUniversalWorkbench?.searchLimits==='function')return copy(W.YGOUniversalWorkbench.searchLimits());
 const turns=Math.max(1,Math.min(3,Number(spec.context?.nativeOwnTurns)||1));
 return{maxNodes:(multiple?160:240)*turns,maxResponses:32*turns,maxMs:(multiple?6000:14000)*turns,maxQueue:(multiple?1200:1600)*turns,maxChoices:128,maxWork:10000,maxLines:5};
}
function cancel(reason='NATIVE_DECK_ENTRY_CANCELLED'){
 const job=state.job;if(!job)return{pass:true,status:'NO_MAIN_NATIVE_ANALYSIS_RUNNING'};
 job.cancelled=true;job.reason=reason;
 if(state.phase==='SEARCHING'){W.YGOUniversalWorkbench.cancel();if(W.YGOUniversalSamplesWorkbench?.isBusy)W.YGOUniversalSamplesWorkbench.cancel();}
 state.status=reason;message('Exploración cancelada o descartada al cambiar el escenario. Vuelve a calcular.');
 return{pass:true,status:'CANCELLATION_REQUESTED'};
}
async function run(){
 if(state.busy)return{pass:false,status:'NATIVE_DECK_ENTRY_ALREADY_RUNNING',lines:[]};
 if(!applicable())return{pass:false,status:'NATIVE_DECK_ENTRY_NOT_APPLICABLE',passthrough:true,lines:[]};
 if(W.YGOUniversalWorkbench?.isBusy||W.YGOComboWorkbench?.isBusy||W.YGOUniversalSamplesWorkbench?.isBusy||W.YGOUniversalHistoryWorkbench?.isBusy||W.YGOUniversalPolicyWorkbench?.isBusy){
  message('Termina o cancela la exploración actual antes de volver a calcular.');
  return{pass:false,status:'NATIVE_DECK_ENTRY_ANALYSIS_BUSY',lines:[]};
 }
 const job={id:++nextJob,cancelled:false,reason:null,inputKey:null,requestKey:requestKey(),selection:null,opponent:null};
 state.job=job;state.busy=true;state.phase='WAITING_READY';state.status='PREPARING_NATIVE_ANALYSIS';state.last=null;state.lastKey=null;claimButton(job);
 message('Preparando el análisis general de la baraja. La puntuación competitiva permanece provisional.');
 try{
  if(await ready===false)throw fault('NATIVE_DECK_ENTRY_UNAVAILABLE','No se pudo preparar el motor general de este archivo.');
  ensure(job);
  if(W.YGOUpdates?.isPublishing||W.YGOUniversalRulesUpdater?.isBusy)
   throw fault('NATIVE_DECK_ENTRY_RULES_BUSY','Espera a que termine la revisión de datos y efectos antes de calcular.');
  job.inputKey=guard();state.phase='SCORING';
  let score=null,scoreError=null;
  try{if(typeof W.YGOAlpha537?.fastCalculate==='function')score=await W.YGOAlpha537.fastCalculate();}
  catch(error){scoreError=String(error?.message||error);}
  ensure(job);
  let spec=W.YGOUniversalWorkbench.input();
  const multiple=W.YGOUniversalSamplesWorkbench?.enabled?.()===true;
  const opening=spec.openingIds,openingSize=W.YGOUniversalCoreScenario?.policy?.(spec.context?.format)?.openingHandSize||5;
  const empty=Array.isArray(opening)&&(opening.length===0||opening.length===openingSize&&opening.every(id=>id===0));
  if(multiple){
   const settings=W.YGOUniversalSamplesWorkbench.config();
   job.selection={mode:'SEEDED_MULTIPLE_OPENINGS',seed:settings.seed,count:settings.count,openingIds:copy(opening),declaredHandPreserved:true};
  }else if(empty){
   if(spec.nativeHistory)throw fault('NATIVE_HISTORY_INITIAL_HAND_REQUIRED','La historia necesita su mano inicial original. Restaura ese escenario o retira la historia antes de muestrear otra mano.');
   const sample=$('ygoCausalSample');
   if(!sample||sample.disabled)throw fault('NATIVE_DECK_ENTRY_SAMPLE_UNAVAILABLE','Espera a que esté disponible el muestreo de las copias físicas.');
   const before=stable({deck:physicalDeck(spec.deck),name:$('name')?.value,date:$('date')?.value,archetype:$('arch')?.value});
   state.phase='SELECTING_OPENING';job.inputKey=null;
   const seed=$('ygoCausalSeed')?.value||'semilla-1';sample.click();spec=W.YGOUniversalWorkbench.input();
   if(before!==stable({deck:physicalDeck(spec.deck),name:$('name')?.value,date:$('date')?.value,archetype:$('arch')?.value}))
    throw fault('NATIVE_DECK_ENTRY_CONTEXT_CHANGED','La baraja cambió durante el muestreo; se descartó la exploración.');
   job.selection={mode:'SEEDED_SINGLE_OPENING',seed,openingIds:copy(spec.openingIds),remainingCount:spec.remainingDeckIds?.length??null};
  }else job.selection={mode:'DECLARED_OPENING_AND_ORDER',seed:spec.context?.seed??null,
   openingIds:copy(spec.openingIds),remainingCount:spec.remainingDeckIds?.length??null};
  if(!multiple)handAndOrder(spec);job.inputKey=guard();ensure(job);
  job.opponent={mode:spec.opponentDeck?'DECLARED_SCENARIO':'EMPTY_PRACTICE',conditional:true};
  const rival=spec.opponentDeck?'Rival declarado; resultado condicionado. ':'Práctica: rival sin mano, campo ni mazo. ';
  state.phase='SEARCHING';const budget=limits(spec,multiple);
  message((multiple?job.selection.count+' manos con semilla «'+job.selection.seed+'». ':job.selection.mode==='SEEDED_SINGLE_OPENING'?'Mano muestreada con semilla «'+job.selection.seed+'». ':'Mano y orden declarados conservados. ')+
   rival+'Buscando hasta cinco jugadas para este escenario concreto…');
  const result=multiple?await W.YGOUniversalSamplesWorkbench.run({fromMain:true,limits:budget}):await W.YGOUniversalWorkbench.run({limits:budget});ensure(job);
  const lines=Array.isArray(result?.lines)?result.lines.slice(0,5):[];
  const verified=lines.filter(line=>line.backend==='ocgcore'&&line.replay?.pass===true&&line.replay?.status==='FRESH_NATIVE_REPLAY').length;
  if(result?.pass===true&&verified!==lines.length)throw fault('NATIVE_DECK_ENTRY_REPLAY_REQUIRED','Los resultados necesitan una reproducción nativa nueva antes de presentarse.');
  const pass=result?.pass===true&&verified>0,status=result?.status||'NO_VERIFIED_TERMINAL_LINES';
  state.status=status;state.last={pass,status,backend:result?.backend||'ocgcore',selection:copy(job.selection),opponent:copy(job.opponent),lineCount:lines.length,
   freshReplayCount:verified,limits:budget,scope:copy(result?.scope||null),scoreProvisional:true,scoreAvailable:score!==null,scoreError,
   globalOptimalityProven:false,winRateMeasured:false,openingSpecific:!multiple,sampledOpenings:multiple,completedSamples:result.completedSamples??null,wholeDeckDistributionEvaluated:false};
  state.lastKey=job.inputKey;
  if(pass)message((multiple?result.completedSamples+' manos · semilla «'+job.selection.seed+'»':job.selection.mode==='SEEDED_SINGLE_OPENING'?'Semilla «'+job.selection.seed+'»':'Mano y orden declarados')+' · '+verified+
   '/5 jugadas con replay nativo nuevo. '+rival+'Este escenario no demuestra las 5 mejores globales ni tasa de victoria. Puntuación provisional.','ok');
  else if(/CANCELLED|STALE/.test(status))message('Exploración cancelada o descartada al cambiar el escenario. Vuelve a calcular.','warn');
  else message('No se obtuvo una jugada reproducible con '+(multiple?'estas manos':'esta mano')+' y presupuesto ('+status+'). Esto no demuestra que la baraja carezca de jugadas.','warn');
  return{...result,deckEntry:copy(state.last)};
 }catch(error){
  const status=job.cancelled?job.reason:String(error?.code||'NATIVE_DECK_ENTRY_FAILED');state.status=status;
  state.last={pass:false,status,selection:copy(job.selection),opponent:copy(job.opponent),lineCount:0,freshReplayCount:0,globalOptimalityProven:false,winRateMeasured:false,openingSpecific:true};
  message(job.cancelled?'Resultado descartado por cancelación o cambio de escenario. Vuelve a calcular.':String(error?.message||error),'warn');
  return{pass:false,status,issues:[String(error?.message||error)],lines:[],deckEntry:copy(state.last)};
 }finally{releaseButton(job);if(state.job===job){state.job=null;state.busy=false;state.phase='IDLE';}}
}
function contextChanged(){
 const job=state.job;
 if(!job){if(state.lastKey!==null){try{if(guard()===state.lastKey)return;}catch(_){}
   state.last=null;state.lastKey=null;state.status='NATIVE_DECK_ENTRY_RESULTS_STALE';
   message('El escenario cambió. Vuelve a calcular; las jugadas anteriores ya no corresponden a esta baraja, mano u orden.');}return;}
 if(job.cancelled)return;
 if(state.phase==='WAITING_READY'){
  if(requestKey()!==job.requestKey)cancel('NATIVE_DECK_ENTRY_CONTEXT_CHANGED');return;
 }
 if(job.inputKey===null)return;
 try{if(guard()!==job.inputKey)cancel('NATIVE_DECK_ENTRY_CONTEXT_CHANGED');}catch(_){cancel('NATIVE_DECK_ENTRY_CONTEXT_CHANGED');}
}
D.addEventListener('click',event=>{
 const button=event.target?.closest?.(selector);if(!button||!applicable())return;
 event.preventDefault();event.stopImmediatePropagation();
 run().catch(error=>message('No se pudo completar el análisis: '+String(error?.message||error),'bad'));
},true);
for(const type of ['ygo-ui-state-updated','ygo-catalog-updated','ygo-format-snapshot-updated','ygo-universal-binding-updated',
 'ygo-combo-results-invalidated','ygo-combo-scenario-updated','ygo-combo-goal-updated','ygo-combo-workbench-updated','ygo-native-history-updated','ygo-native-samples-updated'])W.addEventListener(type,contextChanged);
D.addEventListener('change',contextChanged,true);
W.YGOUniversalDeckEntry=Object.freeze({ready,run,cancel,get isBusy(){return state.busy;},report:()=>copy({
 schema:'ygo-universal-deck-entry/v1',ready:state.ready,busy:state.busy,phase:state.phase,status:state.status,last:state.last,
 competitiveScore:'PROVISIONAL',globalOptimalityProven:false,winRateMeasured:false,usesVisibleInput:true})});
async function initialize(){
 try{
  if(!W.YGODataCatalog||!W.YGOComboWorkbench||!W.YGOUniversalWorkbench||!W.YGOUniversalRulesUpdater)throw Error('NATIVE_DECK_ENTRY_DEPENDENCY_UNAVAILABLE');
  const values=await Promise.all([W.YGODataCatalog.ready,W.YGOUIState?.ready,W.YGOComboWorkbench.ready,W.YGOUniversalWorkbench.ready,W.YGOUniversalRulesUpdater.ready,W.YGOUniversalHistoryWorkbench?.ready,W.YGOUniversalSamplesWorkbench?.ready]);
  if(values.some(value=>value===false))throw Error('NATIVE_DECK_ENTRY_DEPENDENCY_FAILED');
  state.ready=true;state.phase='IDLE';state.status='READY';resolveReady(true);
 }catch(error){state.phase='UNAVAILABLE';state.status=String(error?.message||error);resolveReady(false);}
}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
})();

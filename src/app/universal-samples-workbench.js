/* Explicit multi-opening analysis reuses the existing deck without replacing
 * its declared hand. Every selected video retains its own native scenario. */
(()=>{'use strict';
const W=window,D=document,$=id=>D.getElementById(id),copy=x=>structuredClone(x);
const state={busy:false,controller:null,result:null,key:null,activeKey:null,generation:0};
let resolveReady;const ready=new Promise(resolve=>resolveReady=resolve);
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const node=(tag,text)=>{const e=D.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;};
const fault=(code,message=code)=>Object.assign(new Error(message),{code});
const enabled=()=>$('ygoNativeSamplesEnabled')?.checked===true;
const config=()=>({enabled:enabled(),count:Number($('ygoNativeSamplesCount')?.value||5),seed:$('ygoCausalSeed')?.value||'ygo-2026-1'});
function input(){return W.YGOUniversalWorkbench.input();}
function key(){return stable({input:input(),config:config(),goal:$('ygoUniversalGoal')?.value||'resources',binding:W.YGOUniversalBackend.binding(),name:$('name')?.value,date:$('date')?.value,archetype:$('arch')?.value});}
function current(){try{return state.result&&state.key===key()&&!W.YGOUpdates?.isPublishing;}catch(_){return false;}}
function emit(){W.dispatchEvent(new CustomEvent('ygo-native-samples-updated'));}
function message(text){if($('ygoNativeSamplesStatus'))$('ygoNativeSamplesStatus').textContent=text;}
function invalidate(text){const had=!!state.result||state.busy;state.generation++;state.controller?.abort();state.result=null;state.key=null;state.activeKey=null;if(text)message(text);if(had){W.YGOUniversalWorkbench.invalidate();emit();}}
function setEnabled(value){if(typeof value!=='boolean')throw fault('NATIVE_SAMPLES_MODE_INVALID');if($('ygoNativeSamplesEnabled'))$('ygoNativeSamplesEnabled').checked=value;invalidate('Modo de manos modificado. Vuelve a calcular.');return config();}
function cancel(){invalidate('Muestreo cancelado; se descartan sus resultados.');}
function limits(spec){const turns=spec.context.nativeOwnTurns||1;return{maxNodes:160*turns,maxResponses:32*turns,maxMs:6000*turns,maxQueue:1200*turns,maxChoices:128,maxWork:10000,maxLines:5};}
async function run(options={}){
 if(await ready===false)throw fault('NATIVE_SAMPLES_UNAVAILABLE');
 if(state.busy||W.YGOUniversalWorkbench.isBusy||W.YGOComboWorkbench.isBusy||W.YGOUniversalHistoryWorkbench?.isBusy||W.YGOUniversalPolicyWorkbench?.isBusy||W.YGOUniversalDeckEntry?.isBusy&&options.fromMain!==true)throw fault('NATIVE_SAMPLES_ANALYSIS_BUSY','Termina o cancela la exploración actual.');
 if(W.YGOUpdates?.isPublishing||W.YGOUniversalRulesUpdater?.isBusy)throw fault('NATIVE_SAMPLES_RULES_BUSY','Espera a que termine la revisión de reglas.');
 const spec=copy(input()),settings=config(),goal=options.goal||$('ygoUniversalGoal')?.value||'resources';
 if(!W.YGOUniversalBackend.capabilities().formats.includes(spec.context.format))throw fault('NATIVE_SAMPLES_FORMAT_UNSUPPORTED','Selecciona un formato admitido por el motor general.');
 if(spec.nativeHistory)throw fault('HISTORY_INCOMPATIBLE_WITH_NEW_OPENINGS','Retira la historia previa antes de explorar nuevas manos de la baraja.');
 if(spec.context.nativeAdversarial===true)throw fault('ADVERSARIAL_INCOMPATIBLE_WITH_OPENING_BATCH','Desactiva la comparación adversarial para explorar una tanda de manos.');
 W.YGOUniversalPolicyWorkbench?.invalidate?.();
 spec.context.initialOrderSource='EXPLICIT_SEEDED_MULTIPLE_OPENINGS';
 if(options.count!==undefined&&options.count!==settings.count||options.seed!==undefined&&String(options.seed)!==settings.seed)throw fault('NATIVE_SAMPLES_VISIBLE_INPUT_MISMATCH','Selecciona primero el número de manos y su semilla en las herramientas.');
 W.YGOComboWorkbench.clearResults?.();
 const startKey=key(),generation=++state.generation,controller=new AbortController();state.busy=true;state.controller=controller;state.result=null;state.key=null;state.activeKey=startKey;
 W.YGOUniversalWorkbench.invalidate();emit();W.YGOReferenceView?.refresh?.();
 const controls=[...$('ygoCausalWorkbench').querySelectorAll('button,input,select,textarea')].filter(e=>!['ygoNativeSamplesStop','ygoUniversalStop'].includes(e.id));
 const disabled=controls.map(e=>[e,e.disabled]);for(const e of controls)e.disabled=true;
 $('ygoNativeSamplesStop').disabled=false;$('ygoUniversalStop').disabled=false;
 const isCurrent=()=>{try{return!controller.signal.aborted&&generation===state.generation&&key()===startKey;}catch(_){return false;}};
 message('Analizando '+settings.count+' manos reproducibles sin cambiar la mano visible…');
 try{
  const result=await W.YGOUniversalDeckSamples.analyze(spec,{count:settings.count,seed:settings.seed,goal,limits:options.limits||limits(spec),maxLines:5,signal:controller.signal,shouldContinue:isCurrent,
   identityOf:id=>W.YGODataCatalog.canonicalIdentity(id)?.canonicalId||id,
   search:(sample,opts)=>W.YGOUniversalBackend.search(sample,opts),replay:(line,opts)=>W.YGOUniversalBackend.replay(line,opts),
   onProgress:p=>message(p.phase==='FINAL_REPLAY'?'Reproduciendo de nuevo las jugadas seleccionadas…':'Manos: '+(p.completed??p.index??0)+'/'+p.total+(p.progress?.nodes!==undefined?' · '+p.progress.nodes+' historiales en la mano actual':''))});
  if(!isCurrent())return{pass:false,status:'DECK_SAMPLES_CANCELLED_OR_STALE',lines:[]};
  state.result=copy(result);state.key=startKey;
  W.YGOUniversalWorkbench.renderDiagnostics(result);
  const host=$('ygoUniversalResults'),summary=node('p',result.completedSamples+' manos analizadas · '+result.distinctOpeningHands+' manos iniciales distintas · '+result.lines.length+' jugadas seleccionadas entre las descubiertas. Semilla: «'+result.seed+'».');
  host.prepend(summary,node('p','Estas muestras no enumeran todas las manos ni miden una tasa de victoria. Cada vídeo indica su propia mano y reproduce su escenario completo.'));
  const details=node('details'),pre=node('pre',JSON.stringify({samples:result.samples.map(row=>({sampleId:row.sampleId,openingIds:row.spec.openingIds,status:row.status,searchVerifiedLineCount:row.searchVerifiedLineCount,publishable:row.publishable,coverage:row.coverage})),coverage:result.coverage,algorithm:result.algorithm},null,2));
  pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto';details.append(node('summary','Manos exploradas y alcance de sus resultados'),pre);host.append(details);
  message(result.lines.length?'Análisis terminado: '+result.completedSamples+' manos y '+result.lines.length+' reproducciones seleccionadas. Puntuación provisional.':'No se encontraron jugadas completas en estas muestras y presupuestos. No demuestra que la baraja carezca de jugadas.');
  return copy(result);
 }finally{
  for(const[e,value]of disabled)if(e.isConnected)e.disabled=value;
  $('ygoNativeSamplesStop').disabled=true;$('ygoUniversalStop').disabled=true;
  if(state.controller===controller){state.controller=null;state.busy=false;state.activeKey=null;}emit();
 }
}
async function install(){
 await W.YGOUniversalWorkbench.ready;await W.YGOUniversalHistoryWorkbench.ready;await W.YGOUniversalRulesUpdater.ready;
 const host=$('ygoUniversalWorkbench'),details=node('details');details.id='ygoNativeSamples';details.append(node('summary','Explorar varias manos de esta baraja'),node('p','Evalúa varias manos físicas reproducibles sin sustituir tu mano declarada. La comparación ordena jugadas descubiertas por recursos o daño; no acredita las cinco mejores posibles de la baraja.'));
 const toggle=node('input');toggle.type='checkbox';toggle.id='ygoNativeSamplesEnabled';const label=node('label',' Usar varias manos al pulsar CALCULAR');label.prepend(toggle);
 const count=node('select');count.id='ygoNativeSamplesCount';count.setAttribute('aria-label','Número de manos del motor general');for(const value of [2,3,5,10]){const option=node('option',String(value));option.value=String(value);count.append(option);}count.value='5';
 const start=node('button','Analizar estas manos'),stop=node('button','Cancelar manos'),status=node('p');start.type=stop.type='button';start.id='ygoNativeSamplesStart';stop.id='ygoNativeSamplesStop';stop.disabled=true;status.id='ygoNativeSamplesStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 details.append(label,node('span',' Manos: '),count,node('p','Se utiliza la semilla del control de manos y el objetivo elegido arriba. La historia previa debe retirarse para generar manos nuevas.'),start,stop,status);host.append(details);
 start.onclick=()=>run().catch(error=>message(String(error.message||error)));stop.onclick=cancel;toggle.onchange=()=>invalidate('Modo de manos modificado. Vuelve a calcular.');count.onchange=()=>invalidate('Número de manos modificado. Vuelve a calcular.');
 const changed=()=>{if(state.busy||state.result){try{if(state.busy?key()!==state.activeKey:!current())invalidate('El escenario cambió; se descartaron las manos y sus vídeos.');}catch(_){invalidate('El escenario cambió; se descartaron las manos y sus vídeos.');}}};
 for(const event of ['ygo-ui-state-updated','ygo-catalog-updated','ygo-format-snapshot-updated','ygo-universal-binding-updated','ygo-combo-results-invalidated','ygo-combo-scenario-updated','ygo-native-history-updated'])W.addEventListener(event,changed);
 W.addEventListener('ygo-combo-workbench-updated',()=>invalidate('Se seleccionó otro análisis; se retiran las manos anteriores.'));
 D.addEventListener('change',changed,true);
 resolveReady(true);
}
W.YGOUniversalSamplesWorkbench=Object.freeze({ready,run,cancel,invalidate,setEnabled,enabled,config,get isBusy(){return state.busy;},get lastSearch(){return current()?copy(state.result):null;},report:()=>copy({schema:'ygo-native-samples-workbench/v1',busy:state.busy,config:config(),analysis:current()?state.result:null,competitiveScore:'PROVISIONAL',globalOptimalityProven:false})});
install().catch(error=>{console.error('NATIVE_SAMPLES_UI_INIT',error);resolveReady(false);});
})();

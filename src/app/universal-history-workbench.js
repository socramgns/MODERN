/* Histories contain actual native responses from the beginning of the duel.
 * A saved board or an imported success flag never substitutes for replay. */
(()=>{'use strict';
const W=window,D=document,$=id=>D.getElementById(id),copy=x=>structuredClone(x);
const state={history:null,descriptor:null,snapshot:null,initialScenario:null,choices:[],busy:false,loading:false,job:null,generation:0};
let resolveReady;const ready=new Promise(resolve=>resolveReady=resolve);
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const node=(tag,text)=>{const e=D.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;};
const fault=(code,message=code)=>Object.assign(new Error(message),{code});
function input(){const spec=W.YGOUniversalWorkbench.input();delete spec.nativeHistory;return spec;}
function key(){return stable({spec:input(),binding:W.YGOUniversalBackend.binding()});}
function message(text){if($('ygoNativeHistoryStatus'))$('ygoNativeHistoryStatus').textContent=text;}
function errorMessage(error){return({HISTORY_BINDING_MISMATCH:'La historia corresponde a otra versión de las reglas. Vuelve a generar o importar una historia compatible.',HISTORY_INITIAL_SPEC_MISMATCH:'La historia requiere exactamente sus barajas, manos, órdenes y semilla iniciales.',HISTORY_REPLAY_MISMATCH:'La historia no coincide con la ejecución nativa y no se activó.',HISTORY_DUEL_ENDED:'El duelo ya terminó en esa historia; no hay un campo desde el que continuar.',HISTORY_SIZE_LIMIT:'La historia supera el límite de 256 respuestas u 8 MB.'})[error.code]||String(error.message||error);}
function emit(){W.YGOUniversalWorkbench.invalidate('Historia nativa modificada. Vuelve a explorar desde el estado reconstruido.');W.YGOUniversalSamplesWorkbench?.invalidate?.();W.dispatchEvent(new CustomEvent('ygo-native-history-updated'));}
function paint(){
 const status=$('ygoNativeHistoryCurrent');if(!status)return;
 const snapshot=state.snapshot,descriptor=state.descriptor;
 status.textContent=state.history?'Historia seleccionada: '+state.history.transcript.responses.length+' respuestas nativas · turno '+(snapshot?.turn?.number??'—')+'. El campo, los usos y los efectos pendientes se reconstruyen desde el comienzo.':'Sin historia previa: el escenario empieza desde las manos y órdenes declarados.';
 if(descriptor)status.dataset.historyHash=String(descriptor.transcriptSha256||descriptor.sha256||descriptor.hash||'');else delete status.dataset.historyHash;
 for(const id of ['ygoNativeHistoryPrepare','ygoNativeHistoryImport','ygoNativeHistoryPick'])if($(id))$(id).disabled=state.busy;
 $('ygoNativeHistoryClear').disabled=state.busy||!state.history;
 $('ygoNativeHistoryStop').disabled=!state.busy;
}
function check(job){if(job.controller.signal.aborted||state.job!==job||job.generation!==state.generation)throw fault('CANCELLED','Historia descartada por cancelación o cambio de contexto.');if(!state.loading&&key()!==job.key)throw fault('NATIVE_HISTORY_STALE_CONTEXT','El escenario o las reglas cambiaron durante la preparación.');}
async function job(work){
 await ready;
 if(state.busy||W.YGOUniversalWorkbench.isBusy||W.YGOUniversalSamplesWorkbench?.isBusy||W.YGOUniversalPolicyWorkbench?.isBusy||W.YGOComboWorkbench.isBusy||W.YGOUniversalDeckEntry?.isBusy)throw fault('NATIVE_HISTORY_ANALYSIS_BUSY','Termina o cancela la exploración antes de preparar otra historia.');
 if(W.YGOUpdates?.isPublishing||W.YGOUniversalRulesUpdater?.isBusy)throw fault('NATIVE_HISTORY_RULES_BUSY','Espera a que termine la revisión de reglas.');
 const task={controller:new AbortController(),generation:++state.generation,key:key()};state.job=task;state.busy=true;paint();
 try{return await work(task);}finally{state.loading=false;if(state.job===task){state.job=null;state.busy=false;}paint();}
}
function initial(spec){const value=copy(spec);delete value.nativeHistory;return value;}
async function selectWithinJob(task,history,spec,load){
 const backend=W.YGOUniversalBackend,source=initial(spec);
 message('Reproduciendo la historia desde el inicio con un motor nuevo…');
 await backend.inspectHistory(source,history,{signal:task.controller.signal,detached:load});check(task);
 if(load){
  state.loading=true;await W.YGOComboWorkbench.loadNativeScenario(source);state.loading=false;
  if(task.controller.signal.aborted)throw fault('CANCELLED');task.key=key();
 }
 const proof=await backend.inspectHistory(input(),history,{signal:task.controller.signal});check(task);
 state.history=copy(history);state.descriptor=copy(proof.descriptor);state.snapshot=copy(proof.snapshot);state.initialScenario=initial(input());
 W.YGOUniversalSamplesWorkbench?.setEnabled?.(false);
 emit();paint();message('Historia verificada. La próxima búsqueda conserva el campo y los usos alcanzados por estas respuestas.');
 return{pass:true,descriptor:copy(state.descriptor),snapshot:copy(state.snapshot)};
}
async function prepareOpponent(options={}){
 return job(async task=>{
  const spec=input();
  if(!spec.context.goingSecond||!spec.opponentDeck)throw fault('NATIVE_OPPONENT_HISTORY_INPUT_REQUIRED','Elige empezar segundo e importa la baraja, mano y orden completos del rival.');
  message('Explorando un primer turno real del rival declarado…');
  const result=await W.YGOUniversalBackend.prepareOpponentTurn(spec,{signal:task.controller.signal,goal:options.goal||'resources',limits:options.limits||{maxNodes:200,maxResponses:40,maxMs:12000,maxQueue:1600,maxChoices:128,maxWork:10000,maxLines:5},onProgress:p=>message('Preparando turno rival: '+p.nodes+' historiales explorados.')});check(task);
  if(!result.pass||!result.histories?.length)throw fault(result.status||'NATIVE_OPPONENT_HISTORY_NOT_FOUND',result.status==='OPPONENT_DUEL_ENDED'?'El duelo terminó durante los turnos rivales descubiertos. No hay un campo pendiente desde el que continuar.':'No se encontró un turno rival completo con este presupuesto. No se sustituye por un campo inventado.');
  state.choices=result.histories.map(row=>({...copy(row),initialScenario:initial(spec)}));
  const select=$('ygoNativeHistoryPick');select.replaceChildren();
  state.choices.forEach((row,index)=>{const option=node('option','Turno rival '+(index+1)+' · campo '+(row.opponentMetrics?.fieldCards??'—')+' · mano '+(row.opponentMetrics?.handCards??'—'));option.value=String(index);select.append(option);});
  await selectWithinJob(task,state.choices[0].history,spec,false);
  return{pass:true,count:state.choices.length,scope:result.scope,descriptor:copy(state.descriptor)};
 });
}
async function selectPrepared(index){
 const choice=state.choices[index];if(!choice)throw fault('NATIVE_HISTORY_CHOICE_REQUIRED');
 return job(task=>selectWithinJob(task,choice.history,choice.initialScenario,false));
}
function filePackage(spec,transcript){return{schema:'ygo-native-history-file/v1',initialScenario:initial(spec),history:W.YGOUniversalCoreHistory.fromTranscript(transcript),scope:{priorFieldSource:'FULL_NATIVE_RESPONSE_HISTORY',officialLegalityCertified:false,competitiveScore:'PROVISIONAL',adversarialRobustnessProven:false}};}
async function useLine(line){
 return job(async task=>{
  const proof=await W.YGOUniversalBackend.replay(line,{context:line.context,signal:task.controller.signal});check(task);
  if(!proof.pass)throw fault(proof.status||'NATIVE_HISTORY_REPLAY_REQUIRED');
  const packet=filePackage(line.sourceSpec,proof.transcript);
  return selectWithinJob(task,packet.history,packet.initialScenario,true);
 });
}
async function exportLine(line){
 return job(async task=>{
  const proof=await W.YGOUniversalBackend.replay(line,{context:line.context,signal:task.controller.signal});check(task);
  if(!proof.pass)throw fault(proof.status||'NATIVE_HISTORY_REPLAY_REQUIRED');
  const packet=filePackage(line.sourceSpec,proof.transcript),url=URL.createObjectURL(new Blob([JSON.stringify(packet)],{type:'application/json'})),a=node('a');a.href=url;a.download='Historia_nativa_YuGiOh.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  message('Historia exportada después de una reproducción nativa nueva.');return{pass:true,responses:packet.history.transcript.responses.length};
 });
}
async function importHistory(value){
 const packet=typeof value==='string'?JSON.parse(value):copy(value);
 if(packet?.schema!=='ygo-native-history-file/v1'||!packet.initialScenario||!packet.history)throw fault('NATIVE_HISTORY_FILE_SCHEMA','Importa una historia nativa exportada por el analizador.');
 return job(task=>selectWithinJob(task,packet.history,packet.initialScenario,true));
}
function cancel(){state.job?.controller.abort();message('Cancelación solicitada. No se activará una historia pendiente.');}
function clear(){if(state.busy)throw fault('NATIVE_HISTORY_ANALYSIS_BUSY');state.generation++;state.history=null;state.descriptor=null;state.snapshot=null;state.initialScenario=null;emit();paint();message('Historia retirada por elección del jugador.');return{pass:true};}
async function install(){
 await W.YGOUniversalWorkbench.ready;await W.YGOUniversalRulesUpdater.ready;
 const host=$('ygoUniversalWorkbench'),details=node('details');details.id='ygoNativeHistory';details.append(node('summary','Campo previo mediante historia nativa verificada'),node('p','El campo previo se obtiene ejecutando todas sus decisiones desde el comienzo. No se inventan invocaciones, usos ni efectos pendientes. Los turnos rivales preparados son escenarios declarados, sin garantía de ser su mejor estrategia.'));
 const prepare=node('button','Preparar primer turno rival real'),pick=node('select'),clearButton=node('button','Retirar historia previa'),stop=node('button','Cancelar preparación'),file=node('input'),label=node('label','Importar historia nativa '),current=node('p'),status=node('p');
 prepare.id='ygoNativeHistoryPrepare';pick.id='ygoNativeHistoryPick';clearButton.id='ygoNativeHistoryClear';stop.id='ygoNativeHistoryStop';file.id='ygoNativeHistoryImport';current.id='ygoNativeHistoryCurrent';status.id='ygoNativeHistoryStatus';
 for(const button of [prepare,clearButton,stop])button.type='button';file.type='file';file.accept='.json,application/json';label.append(file);pick.setAttribute('aria-label','Turno rival preparado');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 details.append(prepare,pick,clearButton,stop,label,current,status);host.append(details);
 const handle=work=>async()=>{try{await work();}catch(error){message(errorMessage(error));}finally{paint();}};
 prepare.onclick=handle(()=>prepareOpponent());pick.onchange=handle(()=>selectPrepared(Number(pick.value)));clearButton.onclick=handle(clear);stop.onclick=cancel;
 file.onchange=handle(async()=>{const chosen=file.files[0];if(!chosen)return;try{if(chosen.size>8*1024*1024)throw fault('NATIVE_HISTORY_FILE_SIZE','La historia supera 8 MB.');await importHistory(await chosen.text());}finally{file.value='';}});
 for(const event of ['ygo-ui-state-updated','ygo-catalog-updated','ygo-format-snapshot-updated','ygo-universal-binding-updated','ygo-combo-scenario-updated'])W.addEventListener(event,()=>{if(state.busy&&!state.loading){try{if(key()!==state.job.key)cancel();}catch(_){cancel();}}});
 paint();resolveReady(true);
}
W.YGOUniversalHistoryWorkbench=Object.freeze({ready,prepareOpponent,selectPrepared,useLine,exportLine,importHistory,clear,cancel,currentHistory:()=>state.history?copy(state.history):null,get isBusy(){return state.busy;},report:()=>copy({schema:'ygo-native-history-workbench/v1',busy:state.busy,selected:!!state.history,descriptor:state.descriptor,snapshot:state.snapshot,choices:state.choices.length,adversarialRobustnessProven:false})});
install().catch(error=>{console.error('NATIVE_HISTORY_UI_INIT',error);resolveReady(false);});
})();

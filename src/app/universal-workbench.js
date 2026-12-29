/* General native-core controls share the existing, normally closed tools panel.
 * A result belongs to the exact declared hand, order, format and engine assets.
 * No stored replay boolean is sufficient for displaying a native video. */
(()=>{'use strict';
const W=window,D=document,$=id=>D.getElementById(id),copy=value=>structuredClone(value);
const state={busy:false,controller:null,search:null,inputKey:null,bindingKey:null,activeInputKey:null,activeBindingKey:null,generation:0};
let resolveReady;const ready=new Promise(resolve=>resolveReady=resolve);
const json=value=>JSON.stringify(value,(_,item)=>typeof item==='bigint'?{$bigint:String(item)}:item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
const node=(tag,text)=>{const value=D.createElement(tag);if(text!==undefined)value.textContent=String(text);return value;};
const emit=()=>W.dispatchEvent(new CustomEvent('ygo-universal-workbench-updated'));
function message(value){const target=$('ygoUniversalStatus');if(target)target.textContent=value;}
function backend(){if(!W.YGOUniversalBackend)throw Error('El motor general no está disponible en este archivo.');return W.YGOUniversalBackend;}
function input(){
 const source=W.YGOComboWorkbench.nativeInput||W.YGOComboWorkbench.input;
 const spec=copy(source());
 spec.context={...spec.context,goingSecond:$('ygoUniversalOrder')?.value==='second',nativeOpponentPolicy:$('ygoUniversalOpponentPolicy')?.value||'pass-optional',nativeOwnTurns:Number($('ygoUniversalHorizon')?.value||1),nativeAdversarial:$('ygoNativeAdversarialEnabled')?.checked===true};
 const history=W.YGOUniversalHistoryWorkbench?.currentHistory?.();if(history)spec.nativeHistory=history;
 return spec;
}
function searchLimits(){
 const select=$('ygoUniversalBudget'),ms=select?Number(select.value):14000,ownTurns=Number($('ygoUniversalHorizon')?.value||1);
 if(![14000,30000,60000,120000].includes(ms)||![1,2,3].includes(ownTurns))throw Object.assign(new Error('Selecciona un tiempo de exploración y horizonte válidos.'),{code:'NATIVE_SEARCH_BUDGET_INVALID'});
 const scale=Math.ceil(ms/14000);
 return{maxMs:ms,maxNodes:Math.min(10000,160*scale),maxResponses:Math.min(256,72*ownTurns),maxQueue:Math.min(10000,512*scale),maxChoices:256,maxWork:10000,maxLines:5};
}
function inputKey(){return json({input:input(),searchLimits:searchLimits()});}
function bindingKey(){return json(backend().binding());}
function current(){
 if(!state.search||W.YGOUpdates?.isPublishing===true)return false;
 try{return state.inputKey===inputKey()&&state.bindingKey===bindingKey();}catch(_){return false;}
}
function invalidate(text){
 state.generation++;state.controller?.abort();const had=state.search!==null;
 state.search=null;state.inputKey=null;state.bindingKey=null;
 $('ygoUniversalResults')?.replaceChildren();if(text)message(text);if(had)emit();
}
function cancel(){state.controller?.abort();state.generation++;if(W.YGOUniversalSamplesWorkbench?.isBusy)W.YGOUniversalSamplesWorkbench.cancel();message('Cancelación solicitada; se descartan los resultados pendientes.');}
function trace(parent,line,index){
 const details=node('details'),summary=node('summary','Jugada '+(index+1)+' · decisiones y mensajes del motor'),pre=node('pre',JSON.stringify(line,(_,value)=>typeof value==='bigint'?String(value):value,2));
 pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:320px;overflow:auto;font-size:11px';details.append(summary,pre);
 for(const[label,method,owner]of [['Continuar desde este campo verificado','useLine','history'],['Guardar historia nativa','exportLine','history'],['Guardar política observable','compileLine','policy']]){
  const button=node('button',label);button.type='button';button.onclick=()=>Promise.resolve((owner==='policy'?W.YGOUniversalPolicyWorkbench:W.YGOUniversalHistoryWorkbench)?.[method]?.(line)).catch(error=>message('No completado: '+String(error.message||error)));details.append(button);
 }
 parent.append(details);
}
function installSources(section){
 const build=W.YGO_UNIVERSAL_BUILD,assets=W.YGO_UNIVERSAL_ASSETS;if(!build||!assets)return;
 const details=node('details');details.append(node('summary','Versiones, licencias y fuentes del motor'),node('p','Motor y scripts de terceros: AGPL-3.0-or-later; wrapper: MIT. Esta copia está en desarrollo y conserva la licencia previa de la aplicación. La distribución conjunta requiere revisión; los datos técnicos no incluyen una licencia identificada en la captura.'));
 details.append(node('p','Estos archivos contienen las fuentes del motor y los efectos usados en esta copia. No acreditan cobertura universal ni una actualización automática de reglas.'));
 const download=async (asset,name)=>{
  try{
   const bytes=Uint8Array.from(atob(asset.base64),c=>c.charCodeAt(0));
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
   if(bytes.length!==asset.bytes||hash!==asset.sha256)throw Error('El archivo de fuentes no coincide con su recibo.');
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/gzip'})),link=node('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(error){message('No se pudo descargar: '+String(error.message||error));}
 };
 for(const [getAsset,label]of [[a=>a.correspondingSource,'Descargar fuentes del motor'],[a=>({filename:'scripts.json.gz',...a.manifest.files['scripts.json.gz'],base64:a.scriptsGzipBase64}),'Descargar scripts de efectos'],[a=>a.scriptSources,'Descargar índice de scripts']]){
  if(!getAsset(assets))continue;const button=node('button',label);button.type='button';button.onclick=()=>{const asset=getAsset(W.YGOUniversalBackend?.sourceAssets?.() || assets);return download(asset,asset.filename||asset.file);};details.append(button);
 }
 const licenses=node('details');licenses.append(node('summary','Textos originales de licencia'));
 for(const [filename,text]of Object.entries(build.notices||{})){const pre=node('pre',filename+'\n'+text);pre.style.cssText='white-space:pre-wrap;max-height:200px;overflow:auto';licenses.append(pre);}details.append(licenses);section.append(details);
}
function render(result){
 const host=$('ygoUniversalResults');if(!host)return;host.replaceChildren();
 const lines=Array.isArray(result.lines)?result.lines:[];
 host.append(node('p',lines.length+' jugadas verificadas dentro del presupuesto. La clasificación compara los resultados explorados; no acredita la mejor jugada global ni una tasa de victoria.'));
 const scope=result.scope||{};
 if(scope.analysisMode==='DECLARED_FINITE_MINIMAX'){
  host.append(node('p',scope.scopedMinimaxProven===true?'Se completó el árbol del escenario y horizonte declarados. La política propia maximiza el criterio observado frente a las respuestas rivales enumeradas.':'El árbol quedó incompleto. Las continuaciones observadas no acreditan un peor caso ni una garantía frente a las ramas pendientes.'));
  host.append(node('p','Ambas barajas, manos, órdenes y semilla están declarados. Esta comparación no representa información oculta ni acredita la mejor estrategia general.'));
  if(result.status==='ADVERSARIAL_PASS_ONLY_VALUE')host.append(node('p','El criterio de este escenario prefiere una continuación sin una nueva acción propia. Se conserva su evidencia; no se crea un combo artificial.'));
  const evidence=node('details'),pre=node('pre',JSON.stringify({utility:scope.utility,tree:result.tree,coverage:result.coverage},null,2));pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:320px;overflow:auto';evidence.append(node('summary','Decisiones propias, respuestas rivales y límites del árbol'),pre);host.append(evidence);
 }
 const first=lines[0],source=first?.sourceSpec||input(),perspective=first?.perspective??scope.perspective??(source.context?.goingSecond?1:0),policy=first?.opponentPolicy||source.context?.nativeOpponentPolicy||'pass-optional';
 if(scope.startsFromVerifiedNativeHistory)host.append(node('p','La búsqueda continúa desde una historia nativa verificada de '+scope.historyResponseCount+' decisiones. Se conservan el campo, usos y efectos pendientes de ese recorrido; sus daños previos no se atribuyen a la continuación.'));
 else{const size=W.YGOUniversalCoreScenario?.policy?.(source.context?.format)?.openingHandSize||5;host.append(node('p',source.context?.format==='rush'?'Rush parte de una mano declarada de cuatro cartas. El núcleo ejecuta el robo inicial y los robos posteriores hasta cinco, con al menos una carta, según las reglas del turno.':perspective===1?'Empiezas segundo: la traza incluye el primer turno rival bajo la política de pase declarada y el robo real que inicia tu turno. Las '+size+' cartas de partida no incluyen ese robo.':'Empiezas primero: la traza explora tu primer turno desde las '+size+' cartas de partida.'));}
 const ownTurns=Number(source.context?.nativeOwnTurns||1);if(ownTurns>1)host.append(node('p','Horizonte: '+ownTurns+' turnos propios. Los turnos rivales intermedios siguen la política declarada y se conservan sus decisiones en la reproducción.'));
 host.append(node('p',source.opponentDeck?'El rival usa la baraja, la mano y el orden inicial importados; esa información es un supuesto explícito del escenario.':'Escenario de práctica: el rival tiene mano, campo y mazo vacíos; no se inventan cartas ocultas.'));
 host.append(node('p',scope.analysisMode==='DECLARED_FINITE_MINIMAX'?'El vídeo muestra una rama principal observada. El árbol conserva las decisiones alternativas; su alcance depende de que todas sus ramas se hayan completado.':policy==='explore-declared'?'Se exploran respuestas legales del rival declarado. Cada línea depende de las decisiones rivales que muestra su traza; no garantiza el resultado frente a todas las respuestas.':'La política rival declina las respuestas opcionales; otras decisiones obligatorias pueden dejar ramas sin resultado.'));
 host.append(node('p','El orden inicial declarado es una muestra concreta; otros órdenes pueden producir resultados distintos.'));
 host.append(node('p','El catálogo y los efectos usados por el motor general se comprueban y se activan como una pareja compatible.'));
 if(!lines.length&&result.status!=='ADVERSARIAL_PASS_ONLY_VALUE'){
  host.append(node('p','No se obtuvo una jugada completa y reproducible con estos límites. Esto no demuestra que la baraja carezca de jugadas legales.'));
  if(result.coverage?.stopReasons?.some(reason=>/^max-/.test(reason)))host.append(node('p','Puedes ampliar «Tiempo de exploración» en las herramientas y volver a analizar.'));
 }
 if(result.coverage){const details=node('details');details.append(node('summary','Alcance y límites de la exploración'),node('pre',JSON.stringify({scope,coverage:result.coverage,stats:result.stats},null,2)));host.append(details);}
 lines.slice(0,5).forEach((line,index)=>trace(host,line,index));
}
async function run(options={}){
 if(await ready===false)throw Error('El panel de exploración no está disponible.');if(state.busy||W.YGOComboWorkbench.isBusy||W.YGOUniversalSamplesWorkbench?.isBusy||W.YGOUniversalHistoryWorkbench?.isBusy||W.YGOUniversalPolicyWorkbench?.isBusy)throw Error('Termina o cancela la exploración actual antes de iniciar otra.');
 if(W.YGOUpdates?.isPublishing===true||W.YGOUniversalRulesUpdater?.isPublishing===true)throw Error('Espera a que termine la revisión de datos y reglas.');
 W.YGOUniversalSamplesWorkbench?.invalidate?.();
 W.YGOUniversalPolicyWorkbench?.invalidate?.();
 W.YGOComboWorkbench.clearResults?.();
 const engine=backend(),spec=copy(input());
 if(options.spec!==undefined&&json(options.spec)!==json(spec))throw Error('Importa primero el escenario para que la mano y el orden visibles coincidan con la búsqueda.');
 if(spec.context.nativeOpponentPolicy==='explore-declared'&&!spec.opponentDeck)throw Error('Importa primero la baraja, la mano y el orden completo del rival para explorar sus respuestas.');
 const adversarial=spec.context.nativeAdversarial===true;
 if(adversarial&&(spec.context.nativeOpponentPolicy!=='explore-declared'||!spec.opponentDeck||spec.context.nativeOwnTurns!==1))throw Error('La comparación adversarial requiere el rival completo, explorar sus respuestas y un turno propio.');
 const startInput=inputKey();invalidate();
 const generation=state.generation,controller=new AbortController();state.controller=controller;state.busy=true;state.activeInputKey=startInput;
 W.YGOReferenceView?.refresh?.();
 const controls=[...$('ygoCausalWorkbench').querySelectorAll('button,input,select,textarea')].filter(element=>element.id!=='ygoUniversalStop');
 const disabled=controls.map(element=>[element,element.disabled]);for(const element of controls)element.disabled=true;$('ygoUniversalStop').disabled=false;
 message('Preparando el motor y comprobando los datos de reglas…');
 try{
  await engine.ready;
  if(controller.signal.aborted||generation!==state.generation||inputKey()!==startInput)throw Error('CANCELLED_OR_STALE');
  const startBinding=bindingKey();state.activeBindingKey=startBinding;
  const result=await engine.search(spec,{...options,limits:options.limits===undefined?searchLimits():options.limits,adversarial,goal:options.goal||$('ygoUniversalGoal').value,signal:controller.signal,onProgress:value=>{if(generation===state.generation)message('Explorando jugadas: '+String(value.expanded??value.nodes??value.stats?.nodes??0)+' estados.');}});
  if(controller.signal.aborted||generation!==state.generation||inputKey()!==startInput||bindingKey()!==startBinding||W.YGOUpdates?.isPublishing===true)throw Error('CANCELLED_OR_STALE');
  if(result?.pass!==true){if(result?.coverage||result?.stats)render({...result,lines:[]});message('No completado: '+String(result?.status||'El motor rechazó la exploración.'));return result;}
  state.inputKey=startInput;state.bindingKey=startBinding;state.search=copy(result);render(result);emit();
  message(result.status==='ADVERSARIAL_PASS_ONLY_VALUE'?'Árbol completado: el criterio declarado prefiere no iniciar una nueva jugada.':'Exploración terminada: '+Math.min(5,Array.isArray(result.lines)?result.lines.length:0)+' jugadas verificadas. Las reproducciones se comprueban de nuevo antes de mostrarse.');return copy(result);
 }catch(error){
  const text=String(error?.message||error);if(generation===state.generation||controller.signal.aborted)message(text==='CANCELLED_OR_STALE'?'Resultado descartado por cancelación o cambio de escenario.':'No completado: '+text);
  return{pass:false,status:controller.signal.aborted?'CANCELLED_OR_STALE':String(error?.code||text),lines:[]};
 }finally{
  for(const [element,value]of disabled)if(element.isConnected)element.disabled=value;
  $('ygoUniversalStop').disabled=true;state.busy=false;state.activeInputKey=null;state.activeBindingKey=null;if(state.controller===controller)state.controller=null;emit();
 }
}
function install(){
 const host=$('ygoCausalWorkbench');if(!host)throw Error('CAUSAL_PANEL_REQUIRED');
 const section=node('section');section.id='ygoUniversalWorkbench';section.setAttribute('aria-label','Exploración con motor general');
 section.append(node('h4','Exploración con motor general · en desarrollo'),node('p','Usa la baraja y la mano inicial del formato en los controles anteriores: cinco cartas en TCG/OCG y cuatro en Speed/Rush. Primero muestrea una mano y un orden reproducibles. El núcleo ejecuta los robos reales de cada formato y turno.'));
 const controls=node('div');controls.className='ygo-causal-inputs';
 const orderLabel=node('label','Orden de turno '),order=node('select');order.id='ygoUniversalOrder';
 for(const [value,text]of [['first','Empezar primero'],['second','Empezar segundo']]){const option=node('option',text);option.value=value;order.append(option);}orderLabel.append(order);
 const opponentLabel=node('label','Decisiones del rival '),opponent=node('select');opponent.id='ygoUniversalOpponentPolicy';
 for(const [value,text]of [['pass-optional','Pasa respuestas opcionales'],['explore-declared','Explorar respuestas del rival importado']]){const option=node('option',text);option.value=value;opponent.append(option);}opponentLabel.append(opponent);
 const horizonLabel=node('label','Turnos propios '),horizon=node('select');horizon.id='ygoUniversalHorizon';
 for(const value of [1,2,3]){const option=node('option',String(value));option.value=String(value);horizon.append(option);}horizonLabel.append(horizon);
 const label=node('label','Priorizar '),goal=node('select');goal.id='ygoUniversalGoal';
 for(const [value,text]of [['resources','Campo y recursos observados'],['damage','Daño observado']]){const option=node('option',text);option.value=value;goal.append(option);}label.append(goal);
 const budgetLabel=node('label','Tiempo de exploración '),budget=node('select');budget.id='ygoUniversalBudget';
 for(const [value,text]of [[14000,'14 segundos'],[30000,'30 segundos'],[60000,'1 minuto'],[120000,'2 minutos']]){const option=node('option',text);option.value=String(value);budget.append(option);}budgetLabel.append(budget);
 const start=node('button','Explorar con motor general'),stop=node('button','Detener motor general');start.id='ygoUniversalStart';stop.id='ygoUniversalStop';start.type=stop.type='button';stop.disabled=true;controls.append(orderLabel,opponentLabel,horizonLabel,label,budgetLabel,start,stop);section.append(controls,node('p','El tiempo limita la exploración. La preparación y las reproducciones nuevas pueden añadir tiempo; alcanzar el límite deja continuaciones sin comprobar. Las tandas de manos mantienen su presupuesto por muestra.'));
 const status=node('p'),results=node('div');status.id='ygoUniversalStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');results.id='ygoUniversalResults';section.append(status,results);host.append(section);
 const adversarialDetails=node('details'),adversarial=node('input'),adversarialLabel=node('label',' Comparar decisiones frente al rival declarado');adversarialDetails.id='ygoNativeAdversarial';adversarial.type='checkbox';adversarial.id='ygoNativeAdversarialEnabled';adversarialLabel.prepend(adversarial);adversarialDetails.append(node('summary','Comparación adversarial del escenario'),adversarialLabel,node('p','Usa un turno propio y ambas barajas, manos y órdenes completos. Busca decisiones propias frente a respuestas rivales; sólo un árbol completamente explorado acredita el valor de ese escenario y criterio. Un límite o error deja ramas pendientes. No estima información oculta ni tasa de victoria.'));section.insertBefore(adversarialDetails,status);
 adversarial.onchange=()=>{if(adversarial.checked){opponent.value='explore-declared';horizon.value='1';W.YGOUniversalSamplesWorkbench?.setEnabled?.(false);}invalidate('Modo de comparación modificado. Vuelve a analizar con el rival completo.');};
 installSources(section);
 installRulesUpdates(section);
 start.onclick=()=>{run().catch(error=>message('No completado: '+String(error?.message||error)));};stop.onclick=cancel;goal.onchange=()=>invalidate('Prioridad modificada. Vuelve a explorar.');
 order.onchange=()=>invalidate('Orden de turno modificado. Vuelve a explorar; el robo del segundo turno lo ejecuta el motor.');opponent.onchange=()=>invalidate(opponent.value==='explore-declared'?'Importa el escenario rival completo y vuelve a explorar. Las líneas dependerán de las decisiones rivales mostradas.':'La política rival pasa las respuestas opcionales. Vuelve a explorar.');
 horizon.onchange=()=>invalidate('Horizonte modificado. Vuelve a explorar con los turnos propios seleccionados.');
 budget.onchange=()=>{invalidate('Tiempo de exploración modificado. Vuelve a analizar con el presupuesto seleccionado.');W.YGOUniversalPolicyWorkbench?.invalidate?.();};
 const check=()=>{if(state.search&&!current())invalidate('La baraja, la mano, el formato o las reglas cambiaron. Vuelve a explorar.');else if(state.busy){try{if(W.YGOUpdates?.isPublishing===true||state.activeInputKey!==inputKey()||state.activeBindingKey!==null&&state.activeBindingKey!==bindingKey())invalidate('El escenario cambió durante la exploración.');}catch(_){invalidate('El escenario cambió durante la exploración.');}}};
 for(const event of ['ygo-ui-state-updated','ygo-catalog-updated','ygo-format-snapshot-updated','ygo-updates-status','ygo-universal-binding-updated'])W.addEventListener(event,check);
 for(const event of ['ygo-combo-results-invalidated','ygo-combo-scenario-updated','ygo-combo-goal-updated','ygo-combo-workbench-updated'])W.addEventListener(event,()=>invalidate());
 message(W.YGOUniversalBackend?'Listo para explorar una mano y un orden declarados.':'Este archivo no incorpora todavía el motor general.');resolveReady(true);
}
function installRulesUpdates(section){
 const updater=W.YGOUniversalRulesUpdater;if(!updater)return;
 const details=node('details');details.id='ygoNativeRulesUpdates';details.append(node('summary','Actualización de datos y efectos'));
 const automatic=node('input');automatic.type='checkbox';automatic.id='ygoNativeRulesAutomatic';const label=node('label',' Revisar paquetes compatibles automáticamente cuando la revisión general esté activada');label.prepend(automatic);details.append(label);
 details.append(node('p','Los paquetes incluyen el catálogo, datos, efectos e índice de fuentes. Se comprueban su integridad, compatibilidad y cinco escenarios de reglas antes de activarse juntos. Se puede volver a la versión anterior. Cambiar el núcleo requiere otro HTML. La revisión automática necesita conexión y un paquete publicado en el repositorio.'));
 const check=node('button','Buscar y aplicar actualización'),rollback=node('button','Volver a reglas anteriores'),cancel=node('button','Cancelar revisión'),file=node('input'),status=node('p');
 check.type=rollback.type=cancel.type='button';check.id='ygoNativeRulesCheck';rollback.id='ygoNativeRulesRollback';cancel.id='ygoNativeRulesCancel';file.type='file';file.accept='.json,application/json';file.id='ygoNativeRulesImport';status.id='ygoNativeRulesStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const sync=node('button','Sincronizar catálogo con estas reglas');sync.id='ygoNativeCatalogueSync';sync.type='button';sync.hidden=true;
 const importLabel=node('label','Importar paquete completo de reglas ');importLabel.append(file);details.append(check,rollback,sync,cancel,importLabel,status);section.append(details);
 const labels={EMBEDDED_RULES:'Usando las reglas incluidas en este HTML.',RULES_INSTALLED:'Datos y efectos actualizados y verificados.',RULES_RESTORED:'Paquete guardado restaurado y verificado.',RULES_ROLLED_BACK:'Versión anterior de reglas restaurada.',RULES_FEED_NOT_PUBLISHED:'Todavía no hay un paquete de reglas publicado en el canal de actualización.',RULES_ANALYSIS_BUSY:'Termina la exploración actual antes de actualizar.',RULES_NEW_HTML_REQUIRED:'Esta actualización necesita una versión nueva del HTML.',RULES_RECOVERY_CONFLICT:'Otra pestaña cambió las reglas guardadas. Reabre el HTML para recuperar el estado actual.'};
 labels.RULES_CATALOGUE_SYNCHRONIZED='Catálogo sincronizado con los datos y efectos activos.';
 const paint=()=>{const value=updater.status(),busy=value.busy||value.status==='RESTORING';automatic.checked=value.automatic;for(const element of [automatic,check,rollback,file,sync])element.disabled=busy;sync.hidden=busy||W.YGOUniversalBackend?.catalogueNeedsSynchronization?.()!==true;cancel.disabled=!value.busy;status.textContent=(labels[value.status] || value.status)+(value.sequence?' · paquete '+value.sequence:'')+(value.lastError?' · '+value.lastError:'');};
 const run=async work=>{try{await work();}catch(error){status.textContent='No completado: '+String(error.message||error);}finally{paint();}};
 check.onclick=()=>run(()=>updater.check({install:true}));rollback.onclick=()=>run(()=>updater.rollback());cancel.onclick=()=>updater.cancel();automatic.onchange=()=>run(()=>updater.configure({automatic:automatic.checked}));
 sync.onclick=()=>run(()=>updater.synchronizeCatalogue());
 file.onchange=()=>run(async()=>{const chosen=file.files[0];if(!chosen)return;try{if(chosen.size>32*1024*1024)throw Error('El paquete supera 32 MB.');const bytes=new Uint8Array(await chosen.arrayBuffer()),packet=W.YGOUniversalRulesValidation.parse(bytes);await updater.apply({packet});}finally{file.value='';}});
 W.addEventListener('ygo-native-rules-status',paint);W.addEventListener('ygo-catalog-updated',paint);updater.ready.then(paint);paint();
}
W.YGOUniversalWorkbench=Object.freeze({ready,run,cancel,invalidate,searchLimits,renderDiagnostics:render,input:()=>copy(input()),get isBusy(){return state.busy;},get lastSearch(){return current()?copy(state.search):null;},report:()=>({schema:'ygo-universal-workbench/v1',input:copy(input()),search:current()?copy(state.search):null,competitiveScore:null,certified:false,globalOptimalityProven:false})});
async function init(){try{if(await W.YGOComboWorkbench.ready===false)throw Error('CAUSAL_WORKBENCH_UNAVAILABLE');install();}catch(error){console.error('UNIVERSAL_WORKBENCH_INIT',error);resolveReady(false);}}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

/* Preserve the uploaded Alpha1285 layout. Additional analysis tools are
 * available on demand below the original interface, without shifting it.
 * Visual replays contain only current, engine-replayed physical transitions. */
(()=>{'use strict';
const W=window,D=document,$=id=>D.getElementById(id),arr=x=>Array.isArray(x)?x:[];
const panels=['ygoFormatEditor','ygoCardCoverage','ygoDataQuality','ygoDeckIdentityReview','ygoLegacyMappingEvidence','ygoLegacyIdentityDecisions','ygoUpdates','ygoCausalWorkbench','ygoAdvancedWorkbench','ygoDrawContinuation','ygoRulesWorkbench','ygoSupportedSearch','ygoStableRelease','ygoManualEvidence','ygoPoolStatus','ygoFormatStatus','ygoSessionStatus'];
let host,body,toggle,queued=false,lastSearch=null,players=[],returnPosition=null,returnFocus=null,replayGeneration=0;
function node(tag,text){const n=D.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;}
// Reserve the original responsive text geometry while presenting concise,
// accurate copy. The measuring text is invisible and excluded from the AX tree.
const slots=[
 ['.combo-toolbar > .tiny','<b>MAIN + EXTRA</b> son el núcleo del análisis. SIDE se muestra como apoyo y nunca se usa como material de una línea principal. Se generan <b>5 líneas máximas</b>, priorizando starters, extensores, acceso al Extra, interacción y continuidad, con filtros de legalidad del formato activo.','MAIN + EXTRA: explora hasta cinco líneas del escenario elegido. SIDE no se usa como material. Los resultados muestran su alcance y sus pasos verificados.'],
 ['.combo-toolbar > button.adv-btn.gold','⚡ ANALIZAR TOP 5 MEJORES CARTAS DE LA BARAJA','⚡ ANALIZAR JUGADAS DE LA BARAJA'],
 ['.combo-lab-note','Cada línea representa un <b>combo completo y desarrollado</b>, no una secuencia de 2–5 cartas. El motor busca líneas largas desde Main Deck hacia Extra Deck, conserva varias ramas independientes y prioriza el resultado final estimado: acceso, extensiones, interacción, removal, recursión y mejor campo posible. SIDE nunca se usa como material.','Reproducciones visuales de las líneas verificadas para la mano y el objetivo elegidos. La cobertura de efectos es parcial. Consulta los costes y la traza de cada jugada.'],
 ['.combo-endboard-section > .combo-lab-title','▣ END BOARD · 5 MEJORES CAMPOS POSIBLES','▣ CAMPOS FINALES · HASTA 5 LÍNEAS']
];
function reserveSlots(){
 for(const [selector,markup,text]of slots){
  const target=D.querySelector(selector);if(!target||target.firstElementChild?.classList.contains('ygo-reference-slot-measure'))continue;
  target.classList.add('ygo-reference-slot');const measure=node('span'),visible=node('span',text);
  measure.className='ygo-reference-slot-measure';measure.setAttribute('aria-hidden','true');measure.innerHTML=markup;
  visible.className='ygo-reference-slot-text';target.replaceChildren(measure,visible);
 }
}
function restoreScale(){
 const rows=[...D.querySelectorAll('.tierRow[data-min]')],labels=['T0','T1','T1.5','T2','T2.5','T3','T3.5'];
 for(const [i,row]of rows.entries()){
  const badge=row.querySelector('.badge'),description=row.querySelector('span');
  if(badge&&labels[i]&&badge.textContent!==labels[i])badge.textContent=labels[i];
  const text=['Estructura estimada alta','Estructura estimada alta','Estructura estimada media-alta','Estructura estimada media-alta','Estructura estimada media','Estructura estimada media','Estructura estimada baja'][i];
  if(description&&text&&description.textContent!==text)description.textContent=text;
 }
 const heading=rows[0]?.parentElement?.querySelector('.boxTitle'),title='CLASIFICACIÓN POR TIER';
 if(heading){heading.id='ygoTierScaleTitle';heading.setAttribute('aria-label','Clasificación por tier: escala estructural provisional');if(heading.textContent!==title)heading.textContent=title;}
 const match=$('score')?.textContent.trim().match(/^(\d+(?:[.,]\d+)?)/),score=match?Number(match[1].replace(',','.')):null;
 const legal=D.documentElement.dataset.scoreLegal,authority=D.documentElement.dataset.scoreAuthority||'',currentTier=$('tier')?.textContent.trim();
 if(score!==null&&Number.isFinite(score)&&legal!=='0'&&!['SIN TIER','PENDIENTE'].includes(currentTier)&&!authority.includes('FORMATO_SIN_PUNTUACION')){
  const index=rows.findIndex(row=>score>=Number(row.dataset.min)),label=labels[index];
  let changed=false;
  for(const id of ['tier','miniTier']){const target=$(id);if(target&&label&&target.textContent!==label){target.textContent=label;changed=true;}}
  for(const id of ['tierDesc','miniDesc']){const desc=$(id);if(desc&&desc.textContent!=='Estimación estructural provisional')desc.textContent='Estimación estructural provisional';}
  if(changed)W.YGOUIState?.sync?.();
 }
}
function stopPlayers(){for(const stop of players)stop();players=[];}
function movePanels(){
 if(!body)return;
 for(const id of panels){const panel=$(id);if(panel&&!host.contains(panel))body.append(panel);}
 const traditional=D.querySelector('.fmt[data-f="TCG Traditional"]');
 if(traditional&&!host.contains(traditional))$('ygoAdditionalFormats').append(traditional);
 const cards=$('comboDeckCards');
 if(cards&&!arr(W.deckState?.main).some(row=>Number(row.qty)>0)&&cards.children.length===1&&cards.firstElementChild.matches('.result.muted'))cards.replaceChildren();
 const empty=['main','extra','side'].every(zone=>!arr(W.deckState?.[zone]).some(row=>Number(row.qty??1)>0)),summary=$('comboDeckSummary');
 if(empty&&summary?.textContent)summary.textContent='';
 const formatLabel=D.querySelector('.formats')?.previousElementSibling;
 if(formatLabel?.tagName==='LABEL'){const text=D.querySelector('.fmt.active')?.dataset.f==='TCG Traditional'?'Formato: TCG Traditional':'Formato:';if(formatLabel.textContent!==text)formatLabel.textContent=text;}
 reserveSlots();restoreScale();
}
function schedule(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;movePanels();});}
function openTools(id='ygoCausalWorkbench'){
 if(!host.open){returnPosition={left:W.scrollX,top:W.scrollY};returnFocus=D.activeElement;}
 host.open=true;toggle.setAttribute('aria-expanded','true');movePanels();
 const target=$(id)||body;target.scrollIntoView({block:'start',behavior:'auto'});
 const heading=target.querySelector?.('h3');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
 return true;
}
function restorePosition(){if(returnPosition)W.scrollTo({...returnPosition,behavior:'auto'});const focus=returnFocus?.isConnected?returnFocus:toggle;focus?.focus?.({preventScroll:true});}
function closeTools(){host.open=false;toggle.setAttribute('aria-expanded','false');restorePosition();}
function cardName(item){const c=item?.card||item;return String(c?.name||'Carta sin nombre');}
function renderField(target,state){
 target.replaceChildren();
 const fieldSpell=item=>!!(Number((item?.card||item)?.typeBits)&0x80000);
 const shown=item=>item.faceUp===false?'Carta colocada':cardName(item);
 for(const p of [1,0]){
  const label=node('div',p?'Rival':'Tu campo');label.className='ygo449-opponent';target.append(label);
  for(const zone of ['monster','spelltrap']){
   const row=node('div');row.className='ygo449-row';
   for(let index=0;index<5;index++){
    const cell=node('div');cell.className='ygo449-zone';
    const item=arr(state.zones[p][zone]).find(x=>(x.zoneIndex??0)===index&&(zone!=='spelltrap'||!fieldSpell(x)));
    cell.textContent=item?shown(item):(zone==='monster'?'Monstruo':'Mágica / Trampa');
    if(item){
     cell.classList.add('ygo-reference-card');cell.dataset.uid=item.uid;
     if(item.faceUp!==false){
      cell.title=cardName(item);const content=node('div');content.className='ygo449-card';
      const url=W.comboCardUrl?.(item.card||item);
      if(url){const image=node('img');image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';image.src=url;image.onerror=()=>image.remove();content.append(image);}
      content.append(node('b',cardName(item)));cell.replaceChildren(content);
     }
    }
    row.append(cell);
   }
   target.append(row);
  }
  const extras=arr(state.zones[p].monster).filter(x=>x.zoneIndex>=5),fields=arr(state.zones[p].spelltrap).filter(fieldSpell);
  if(extras.length||fields.length){
   const special=node('div');special.className='ygo-reference-special';
   for(const [name,items]of [['Campo',fields],['Zona Extra',extras]])for(const item of items){const cell=node('div',name+': '+shown(item));cell.dataset.uid=item.uid;cell.className='ygo-reference-card';special.append(cell);}
   target.append(special);
  }
  target.append(node('p','Mano: '+arr(state.zones[p].hand).length+' · Cementerio: '+arr(state.zones[p].gy).length+' · Destierro: '+arr(state.zones[p].banished).length));
 }
 target.append(node('p','LP: '+state.lp.join(' / ')));
}
function nativeCard(code){
 try{return W.YGODataCatalog?.lookup?.(Number(code))||{id:Number(code),name:'Carta '+String(code)};}catch(_){return{id:Number(code),name:'Carta '+String(code)};}
}
function nativeName(code){return String(nativeCard(code).name||'Carta '+String(code));}
function nativeDrawCaption(snapshot,perspective){
 return arr(snapshot?.messages).filter(message=>message.type===90&&arr(message.drawn).length).map(message=>message.player===perspective?'Robo: '+message.drawn.map(card=>nativeName(card.code)).join(' · '):'Rival roba '+message.drawn.length+' carta(s)').join(' · ');
}
function nativeDecisionLabel(decision){
 const response=decision?.response||decision?.choice?.response||{},type=response.type;
 const idle=['Invocación Normal','Invocación Especial','Cambiar posición','Colocar monstruo','Colocar Mágica o Trampa','Activar efecto','Entrar en Battle Phase','Ir a End Phase','Barajar la mano'];
 const battle=['Activar efecto en combate','Declarar ataque','Entrar en Main Phase 2','Ir a End Phase'];
 let label=type===1?idle[response.action]:type===0?battle[response.action]:({2:response.yes?'Activar el efecto opcional':'Declinar el efecto opcional',3:response.yes?'Aceptar la opción del efecto':'Declinar la opción del efecto',4:'Elegir una opción',5:'Seleccionar cartas',6:'Seleccionar cartas',7:'Actualizar selección',8:response.index===null?'Pasar sin encadenar':'Encadenar efecto',9:'Elegir zonas',10:'Elegir zona de invocación',11:'Elegir posición',12:'Seleccionar tributos',13:'Retirar contadores',14:'Seleccionar materiales',15:'Ordenar cartas',16:'Declarar tipo de monstruo',17:'Declarar atributo',18:'Declarar carta',19:'Elegir número',20:'Elegir piedra, papel o tijeras'})[type];
 const selected=arr(decision?.selectionRefs||decision?.choice?.selectionRefs).map(ref=>ref?.code).filter(code=>Number.isSafeInteger(code)&&code>0);
 if(selected.length)label=(label||'Decisión del motor')+' · '+selected.map(nativeName).join(' · ');
 if(type===8&&response.index===null&&arr(decision?.offeredResponses).length)label+=' · podía responder con '+decision.offeredResponses.map(nativeName).join(' · ');
 return label||String(decision?.label||decision?.choice?.label||'Decisión del motor');
}
function nativeDecision(response,prompt){
 const groups=response.type===1?['summons','special_summons','pos_changes','monster_sets','spell_sets','activates']:['chains','attacks'];
 let selected=[];
 if([0,1].includes(response.type)&&response.index!==null&&groups[response.action])selected=[arr(prompt?.[groups[response.action]])[response.index]];
 else if([5,12,14].includes(response.type))selected=arr(response.indicies).map(index=>arr(prompt?.selects)[index]).concat(response.type===14?arr(prompt?.selects_must):[]);
 else if(response.type===6)selected=arr(response.codes).map(code=>({code}));
 else if(response.type===7&&response.index!==null)selected=[[...arr(prompt?.select_cards),...arr(prompt?.unselect_cards)][response.index]];
 else if(response.type===8&&response.index!==null)selected=[arr(prompt?.selects)[response.index]];
 else if([2,11].includes(response.type))selected=[{code:prompt?.code}];
 else if(response.type===18)selected=[{code:response.card}];
 return{response,player:prompt?.player,selectionRefs:selected.filter(Boolean),offeredResponses:response.type===8?arr(prompt?.selects).map(item=>item.code).filter(code=>Number.isSafeInteger(code)&&code>0):[]};
}
function nativeCell(item,empty,controller,location,sequence){
 const cell=node('div');cell.className='ygo449-zone';cell.dataset.controller=String(controller);cell.dataset.location=String(location);cell.dataset.sequence=String(sequence);
 if(!item){cell.textContent=empty;return cell;}
 cell.classList.add('ygo-reference-card');const faceUp=!!(Number(item.position)&5);
 cell.textContent=faceUp?nativeName(item.code):'Carta colocada';
 if(faceUp){
  cell.title=nativeName(item.code);const content=node('div');content.className='ygo449-card';
  const data=nativeCard(item.code),url=W.comboCardUrl?.({...data,id:Number(item.code)});
  if(url){const image=node('img');image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';image.src=url;image.onerror=()=>image.remove();content.append(image);}
  content.append(node('b',nativeName(item.code)));cell.replaceChildren(content);
  if(arr(item.overlayCards).length)cell.append(node('small','Materiales: '+item.overlayCards.length));
 }
 return cell;
}
function renderNativeField(target,snapshot,perspective=0,format='tcg'){
 target.replaceChildren();target.dataset.perspective=String(perspective);const zones=arr(snapshot?.zones),players=arr(snapshot?.field?.players);
 const cards=(controller,location)=>arr(zones.find(zone=>zone.controller===controller&&zone.location===location)?.cards);
 for(const controller of [1-perspective,perspective]){
  const label=node('div',controller===perspective?'Tu campo':'Rival');label.className='ygo449-opponent';label.dataset.role=controller===perspective?'own':'opponent';label.dataset.controller=String(controller);target.append(label);
  for(const [location,empty]of [[4,'Monstruo'],[8,'Mágica / Trampa']]){
   const row=node('div');row.className='ygo449-row';const items=cards(controller,location);
   for(let sequence=0;sequence<5;sequence++){const cell=nativeCell(items[sequence],empty,controller,location,sequence);if(['speedDuel','rush'].includes(format)&&[0,4].includes(sequence)&&!items[sequence]){cell.dataset.inactiveZone='true';cell.setAttribute('aria-disabled','true');cell.setAttribute('aria-label','Zona no disponible en este formato');cell.style.opacity='.35';}row.append(cell);}target.append(row);
  }
  const special=node('div');special.className='ygo-reference-special';
  for(const [location,sequence,title]of [[4,5,'Zona Extra izquierda'],[4,6,'Zona Extra derecha'],[8,5,'Zona de Campo'],[8,6,'Péndulo izquierda'],[8,7,'Péndulo derecha']]){
   const item=cards(controller,location)[sequence];if(!item)continue;
   const wrapper=node('div');wrapper.append(node('span',title),nativeCell(item,title,controller,location,sequence));special.append(wrapper);
  }
  if(special.children.length)target.append(special);
  const resources=node('p','Mano: '+cards(controller,2).length+' · Cementerio: '+cards(controller,16).length+' · Destierro: '+cards(controller,32).length);resources.dataset.role=controller===perspective?'own-resources':'opponent-resources';resources.dataset.controller=String(controller);target.append(resources);
 }
 target.append(node('p','LP: '+[players[perspective]?.lp,players[1-perspective]?.lp].map(value=>Number.isFinite(value)?String(value):'—').join(' / ')));
}
const activeSearch=()=>W.YGOUniversalPolicyWorkbench?.isBusy||W.YGOUniversalSamplesWorkbench?.isBusy||W.YGOUniversalWorkbench?.isBusy?{backend:'ocgcore',lines:[]}:W.YGOUniversalPolicyWorkbench?.lastSearch||W.YGOUniversalSamplesWorkbench?.lastSearch||W.YGOUniversalWorkbench?.lastSearch||W.YGOComboWorkbench?.lastSearch||null;
function searchSignature(search){return JSON.stringify({backend:search.backend||search.lines?.[0]?.backend||'registered-tcg',context:search.lines?.[0]?.context,perspective:search.scope?.perspective,binding:search.engineBinding||search.lines?.[0]?.binding,lines:arr(search.lines).map(line=>({policyId:line.policyId,worldId:line.worldId,perspective:line.perspective,actions:line.actions,decisions:line.decisions,transcript:line.backend==='ocgcore'||search.backend==='ocgcore'?line.transcript:undefined,deck:line.deckFingerprint}))});}
async function paintReplays(){
 const target=$('comboVisualTop5'),end=$('comboEndBoard');if(!target||!end)return;
 const search=activeSearch();
 // Context changes clear results rather than retaining an attractive stale video.
 if(search===null){replayGeneration++;if(lastSearch!==null){stopPlayers();target.replaceChildren();end.replaceChildren();}lastSearch=null;return;}
 const signature=searchSignature(search);
 if(signature===lastSearch)return;lastSearch=signature;const generation=++replayGeneration;stopPlayers();target.replaceChildren();end.replaceChildren();
 const current=()=>{const value=activeSearch();return generation===replayGeneration&&value!==null&&signature===searchSignature(value);};
 for(const [index,line]of arr(search.lines).slice(0,5).entries()){
  const native=line.backend==='ocgcore'||search.backend==='ocgcore';let proof;
  try{proof=native?await W.YGOUniversalBackend.replay(line,{context:line.context}):W.YGOComboEngine.replay(line,{deck:line.before?.provenance?.deck});}catch(_){continue;}
  if(!current())return;
  if(proof?.pass!==true)continue;
  // Native frames always come from the newly computed proof, never cached
  // snapshots or a saved `pass` field supplied by an imported report.
  const verifiedSnapshots=native?arr(proof.transcript?.snapshots):[],responses=native?arr(proof.transcript?.responses):[];
  const proofPerspective=proof.transcript?.spec?.searchDeclaration?.perspective,perspective=native?(proofPerspective===0||proofPerspective===1?proofPerspective:line.perspective===1?1:0):0;
  if(native&&line.perspective!==undefined&&line.perspective!==perspective)continue;
  const nativeFrames=native?verifiedSnapshots.filter(snapshot=>snapshot.status!=='READY'):[];
  const actions=native?responses.map((response,index)=>nativeDecision(response,nativeFrames[index]?.pendingPrompt)):arr(line.actions);
  if(!actions.length||native&&nativeFrames.length!==actions.length+1)continue;
  const start=native&&Number.isSafeInteger(line.historyResponseCount)?line.historyResponseCount:0;
  if(start<0||start>=actions.length)continue;
  if(native&&!actions.slice(start).some(action=>action.player===perspective&&(action.response.type===1&&action.response.action<6||action.response.type===0&&action.response.action<2||[2,3].includes(action.response.type)&&action.response.yes||action.response.type===8&&action.response.index!==null)))continue;
  const render=native?(target,state)=>renderNativeField(target,state,perspective,line.context?.format):renderField,initial=native?nativeFrames[start]:line.before,final=native?nativeFrames[nativeFrames.length-1]:line.state;
  const article=node('article');article.className='combo-video combo-video-card ygo-reference-replay';
  article.dataset.historyResponses=String(start);if(line.sampleId)article.dataset.sampleId=String(line.sampleId);
  if(line.policyId)article.dataset.policyId=String(line.policyId);if(line.worldId)article.dataset.worldId=String(line.worldId);
  article.append(node('h4','Jugada '+(index+1)+(Number.isSafeInteger(line.sampleIndex)?' · mano muestreada '+(line.sampleIndex+1):'')+(line.policyId?' · política '+line.policyId+' · alternativa '+line.worldId:'')+' · '+(actions.length-start)+' pasos verificados'+(start?' · historia previa '+start:'')));
  if(native&&(start||line.sampleId)){
   const hand=arr(initial.zones?.find(zone=>zone.controller===perspective&&zone.location===2)?.cards).filter(Boolean);
   const declared=node('p','Mano al comenzar esta jugada: '+hand.map(card=>nativeName(card.code)).join(' · '));declared.dataset.role='initial-hand';article.append(declared);
  }
  const field=node('div');field.className='ygo449-field';field.setAttribute('aria-label','Reproducción visual del campo');
  const caption=node('p'),controls=node('div'),back=node('button','Anterior'),play=node('button','Reproducir'),next=node('button','Siguiente'),details=node('button','Ver costes y traza');
  caption.dataset.role='replay-caption';
  controls.className='ygo-reference-replay-controls';for(const b of [back,play,next,details])b.type='button';
  let at=start,timer=null;const stop=()=>{if(timer!==null)clearInterval(timer);timer=null;play.textContent='Reproducir';};players.push(stop);
  const paint=()=>{const state=native?nativeFrames[at]:at?actions[at-1].after:initial;render(field,state);const turn=native&&state.turn?' · turno '+state.turn.number+' · '+(state.turn.player===perspective?'Tu turno':'Turno rival'):'',draw=native?nativeDrawCaption(state,perspective):'';const step=at===0?(start?'Inicio de historia verificada · 0/'+start:'Estado inicial declarado · 0/'+actions.length):at===start?(start?'Estado reconstruido tras '+start+' decisiones · 0/'+(actions.length-start):'Estado inicial declarado · 0/'+actions.length):(at<start?'Historia '+at+'/'+start:'Paso '+(at-start)+'/'+(actions.length-start))+' · '+(native?(actions[at-1].player===perspective?'Tú: ':'Rival: ')+nativeDecisionLabel(actions[at-1]):actions[at-1].type);caption.textContent=step+turn+(draw?' · '+draw:'');back.disabled=at===0;next.disabled=at===actions.length;};
  back.onclick=()=>{stop();at=Math.max(0,at-1);paint();};next.onclick=()=>{stop();at=Math.min(actions.length,at+1);paint();};
  play.onclick=()=>{if(timer!==null){stop();return;}if(at===actions.length)at=start;play.textContent='Pausar';paint();timer=setInterval(()=>{if(!current()){stop();return;}at++;paint();if(at===actions.length)stop();},1200);};
  details.onclick=()=>openTools(line.observablePolicyEvaluation?'ygoObservablePolicyResults':native?'ygoUniversalResults':'ygoCausalResults');controls.append(back,play,next,details);article.append(field,caption,controls);paint();target.append(article);
  const summary=node('article');summary.className='combo-endboard-result ygo-reference-replay';summary.append(node('h4','Campo final '+(index+1)));const board=node('div');board.className='ygo449-field';render(board,final);summary.append(board);end.append(summary);
 }
}
function install(){
 const app=D.querySelector('.app');if(!app||host)return;
 const style=node('style');style.textContent=`
 #ygoToolsPanel:not([open]){display:none}#ygoToolsPanel{margin:12px 0;border:1px solid #0bdcff;border-radius:10px;background:#03132c;padding:12px;max-width:100%;box-sizing:border-box}
 #ygoToolsPanel>summary{cursor:pointer;color:#ffe600;font-weight:bold;min-height:44px;padding:10px}#ygoToolsBody{min-width:0;max-width:100%}
 .ygo-reference-slot{position:relative}.ygo-reference-slot-measure{visibility:hidden;pointer-events:none}.ygo-reference-slot-text{position:absolute;inset:0}
 .combo-toolbar>button.ygo-reference-slot .ygo-reference-slot-text{display:grid;place-items:center;padding:inherit}
 #ygoTierScaleTitle:after{content:'PROVISIONAL';position:absolute;right:8px;top:13px;font-size:9px;letter-spacing:0;color:#b9d7ef;text-shadow:none}
 #ygoToolsToggle{position:fixed;right:12px;bottom:12px;width:44px;height:44px;z-index:10000;border:1px solid #0bdcff;border-radius:50%;background:#03132c;color:#fff;font-size:23px;cursor:pointer;box-shadow:0 0 9px #087fff}
 #ygoAdditionalFormats{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px}#ygoAdditionalFormats .fmt{width:auto;min-width:160px;padding:5px 12px}
 .ygo-reference-replay{min-width:0;border:1px solid #087fff;border-radius:8px;background:#03132c;padding:8px;overflow:hidden}.ygo-reference-replay h4{margin:5px 0;color:#ffe600}
 .ygo-reference-replay .ygo449-zone{font-size:10px;text-align:center;overflow-wrap:anywhere;padding:3px}.ygo-reference-replay .ygo449-opponent{font-size:11px}
 .ygo-reference-replay .ygo449-field{display:grid;gap:6px;width:100%;padding:8px;border:1px solid rgba(56,201,255,.22);background:linear-gradient(180deg,rgba(4,20,38,.96),rgba(8,12,25,.96));min-height:235px}
 .ygo-reference-replay .ygo449-card b{font-size:9px;white-space:normal;overflow-wrap:anywhere}
 .ygo-reference-special{display:flex;gap:5px;flex-wrap:wrap;font-size:11px}.ygo-reference-special>div{border:1px solid #087fff;padding:5px;overflow-wrap:anywhere}
 .ygo-reference-replay .ygo449-field p{font-size:11px;margin:3px}.ygo-reference-card{border-color:#00dfff!important;background:#092d4d!important}
 .ygo-reference-replay-controls{display:flex;flex-wrap:wrap;gap:5px}.ygo-reference-replay-controls button{min-height:36px;padding:5px 8px;border:1px solid #087fff;background:#062452;color:#fff;border-radius:5px;cursor:pointer}
 .ygo-reference-replay-controls button:disabled{opacity:.5;cursor:default}@media(prefers-reduced-motion:reduce){.ygo-reference-replay *{animation:none!important}}
 `;D.head.append(style);
 host=node('details');host.id='ygoToolsPanel';host.append(node('summary','Opciones de análisis, formatos y datos'));body=node('div');body.id='ygoToolsBody';
 const formats=node('div');formats.id='ygoAdditionalFormats';formats.setAttribute('role','group');formats.setAttribute('aria-label','Formatos adicionales de la baraja');formats.append(node('span','Formato adicional:'));body.append(formats);host.append(body);app.append(host);
 toggle=node('button','⚙');toggle.id='ygoToolsToggle';toggle.type='button';toggle.title='Abrir opciones de análisis y datos';toggle.setAttribute('aria-label',toggle.title);toggle.setAttribute('aria-controls',host.id);toggle.setAttribute('aria-expanded','false');D.body.append(toggle);
 toggle.onclick=()=>host.open?closeTools():openTools();host.addEventListener('toggle',()=>{toggle.setAttribute('aria-expanded',String(host.open));if(!host.open)restorePosition();});
 D.addEventListener('keydown',event=>{if(event.key==='Escape'&&host.open&&$('v12Modal')?.getAttribute('aria-hidden')!=='false'){event.preventDefault();closeTools();}});
 D.addEventListener('click',event=>{if(event.target.closest?.('.combo-toolbar > button.adv-btn.gold')){event.preventDefault();event.stopImmediatePropagation();openTools();}},true);
 const observer=new MutationObserver(schedule);observer.observe(app,{childList:true,subtree:true});movePanels();
 for(const event of ['ygo-combo-workbench-updated','ygo-combo-results-invalidated','ygo-combo-goal-updated','ygo-updates-status','ygo-ui-state-updated','ygo-catalog-updated','ygo-format-snapshot-updated','ygo-combo-scenario-updated','ygo-universal-workbench-updated','ygo-universal-binding-updated','ygo-native-samples-updated','ygo-native-history-updated','ygo-observable-policy-updated'])W.addEventListener(event,()=>{schedule();paintReplays();});
 W.YGOReferenceView=Object.freeze({version:'alpha1285-layout-r36',openTools,closeTools,refresh:()=>{movePanels();paintReplays();},status:()=>({reference:'Alpha1285',toolsOpen:host.open,mainLayoutReordered:false,competitiveScore:'PROVISIONAL'})});
 Promise.allSettled([W.YGOUpdates?.ready,W.YGOAdvancedWorkbench?.ready,W.YGOUIState?.ready]).then(()=>{movePanels();paintReplays();});
}
install();
})();

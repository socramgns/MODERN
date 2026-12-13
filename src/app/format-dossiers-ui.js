/* Evidence review has its own format selector and storage channel. Importing
 * or recovering a dossier never selects a pool or changes the active deck. */
(()=>{'use strict';
const W=window,D=document,$=id=>D.getElementById(id),clone=x=>structuredClone(x);
const node=(tag,text)=>{const e=D.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;};
const labels={tcg:'TCG',tcgTraditional:'TCG Traditional',ocg:'OCG',master:'Master Duel',duelLinksSpeed:'Duel Links Speed',duelLinksRush:'Duel Links Rush',rush:'Rush Duel',speedDuel:'Speed Duel',goat:'GOAT',timeWizard:'Time Wizard'};
let mounted=false,busy=false,pending=null,readSequence=0,resolveReady;
const ready=new Promise(resolve=>resolveReady=resolve),api=()=>W.YGOFormatDossiers,key=()=>$('ygoFormatDossierFormat')?.value;
function message(value){const status=$('ygoFormatDossierStatus');if(status)status.textContent=String(value);}
function failMessage(result){
 const code=String(result?.status||result?.error||'');
 if(/FORMAT_MISMATCH/.test(code))return 'El archivo pertenece a otro formato. Selecciona su formato en este panel y vuelve a importarlo.';
 if(/STALE_CONTEXT/.test(code))return 'Otra pestaña cambió el dossier guardado. Vuelve a importar y revisar el archivo antes de guardarlo.';
 if(/SHA256_MISMATCH/.test(code))return 'La huella no coincide con el contenido del dossier o de una fuente retenida. El archivo no se guardó.';
 if(/CERTIFICATION|AUTHORITY/.test(code))return 'El archivo intenta atribuir una certificación que este importador no puede verificar. Conserva las fuentes como declaraciones pendientes de revisión.';
 if(/DURABLE_STORAGE|SHA256_UNAVAILABLE/.test(code))return 'Este navegador no permite comprobar o guardar el dossier de forma persistente. Puedes descargar la plantilla y conservar tus archivos.';
 if(/CURRENT_INVALID_RECOVERY/.test(code))return 'El dossier actual está dañado. Recupera primero una copia anterior íntegra, si está disponible.';
 if(/ROLLBACK_UNAVAILABLE/.test(code))return 'No hay una copia anterior íntegra para recuperar.';
 if(/TOO_LARGE|NODE_LIMIT/.test(code))return 'El archivo supera el límite de 4 MiB o contiene demasiados elementos.';
 if(/EXPLICIT_SELECTION/.test(code))return 'Una selección de passcode necesita candidato, motivo y un fragmento retenido que mencione ese CID y ese passcode. La selección seguirá siendo una declaración del revisor.';
 if(/QUOTE|LINE_RANGE|REFERENCE/.test(code))return 'Un fragmento, sus líneas o sus referencias no corresponden a las fuentes incluidas. Revisa el archivo antes de importarlo.';
 if(/DATE|TIMESTAMP/.test(code))return 'Hay una fecha inválida o incoherente. La captura debe indicar una fecha y hora UTC, conservando su precisión original.';
 return 'No se pudo validar o guardar el dossier. Revisa la estructura del archivo, sus fuentes y sus referencias. La baraja y sus pools se conservaron.';
}
function expect(result){if(!result?.pass)throw Object.assign(new Error(failMessage(result)),{dossierMessage:true});return result;}
function download(value,filename){const payload=value.schema===api().schema?JSON.stringify(value):JSON.stringify(value,null,2),url=URL.createObjectURL(new Blob([payload],{type:'application/json'})),a=node('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function row(list,label,value){const term=node('dt',label),description=node('dd',value);list.append(term,description);}
function view(value,summary){
 const host=node('div'),list=node('dl');row(list,'Título',value.title);row(list,'Formato',labels[value.format]||value.format);row(list,'Versión y fecha del dossier',value.version+' · '+value.asOfDate);
 row(list,'Contenido',value.sources.length+' fuentes · '+value.witnesses.length+' fragmentos · '+value.entries.length+' registros');
 row(list,'Selecciones explícitas declaradas',value.entries.filter(x=>x.selectedPasscode!==null).length);
 row(list,'Textos retenidos comprobados',summary?.retainedTextSourcesVerified??value.sources.filter(x=>x.contentText!==null).length);
 row(list,'Huellas declaradas sin texto retenido',summary?.declaredSourceHashesWithoutBody??value.sources.filter(x=>x.contentSha256!==null&&x.contentText===null).length);
 row(list,'Huella del contenido',summary?.contentSha256||value.contentSha256||'pendiente');
 if(summary?.rawByteSha256)row(list,'Huella de los bytes UTF-8 importados',summary.rawByteSha256);
 host.append(list);
 if(value.notes)host.append(node('p',value.notes));
 if(value.sources.length){host.append(node('h5','Fuentes declaradas'));const sources=node('ul');for(const source of value.sources.slice(0,20))sources.append(node('li',source.id+': '+source.title+' · '+source.url+' · captura '+source.retrievedAt+' · '+(source.contentText===null?'sin texto retenido para comprobar':'texto y huella comprobados')));host.append(sources);if(value.sources.length>20)host.append(node('p','Se muestran las primeras 20 fuentes; la exportación conserva todas.'));}
 if(value.entries.length){host.append(node('h5','Identidades, impresiones y decisiones'));const entries=node('ul');
  for(const entry of value.entries.slice(0,40)){
   const candidates=entry.candidatePasscodes.slice(0,12).join(', ')+(entry.candidatePasscodes.length>12?' y '+(entry.candidatePasscodes.length-12)+' más':''),selected=entry.selectedPasscode===null?'sin passcode seleccionado':'selección explícita declarada '+entry.selectedPasscode;
   entries.append(node('li',entry.name+' · CID '+(entry.officialCid??'desconocido')+' · candidatos '+(candidates||'sin datos')+' · '+selected+' · impresión '+(entry.printingCode??'desconocida')+' · región '+(entry.region??'desconocida')+' · plataforma '+(entry.platform??'desconocida')+(entry.selectionReason?' · motivo: '+entry.selectionReason:'')));
  }host.append(entries);if(value.entries.length>40)host.append(node('p','Se muestran los primeros 40 registros; la exportación conserva todos.'));
 }
 host.append(node('p','Las huellas comprueban contenido retenido e integridad. No autentican el origen, la identidad de las cartas ni su disponibilidad legal. Guardar este dossier conserva la baraja, el contexto y los pools actuales.'));
 return host;
}
function paint(){
 if(!mounted)return;const state=api().status(),selected=key(),saved=api().get(selected),record=state.formats.find(x=>x.format===selected),available=state.available;
 $('ygoFormatDossierFormat').disabled=busy;
 const enabled={File:available,Template:true,Install:available&&!!pending&&pending.format===selected,Export:!!saved,Rollback:available&&!!record?.canRollback};
 const reasons={File:available?'Importa un archivo JSON de hasta 4 MiB para revisar sus fuentes antes de guardarlo.':'La comprobación o el almacenamiento persistente no están disponibles en este navegador.',Template:'Descarga una plantilla vacía; sus campos pendientes no prueban disponibilidad.',Install:pending?'Guarda únicamente la vista previa del formato seleccionado.':'Primero importa un dossier y revisa su vista previa.',Export:saved?'Exporta el dossier guardado con sus declaraciones y huellas.':'No hay un dossier íntegro guardado para este formato.',Rollback:record?.canRollback?'Sustituye el dossier guardado por la copia anterior íntegra.':'No hay una copia anterior íntegra para este formato.'};
 for(const suffix of Object.keys(enabled)){const control=$('ygoFormatDossier'+suffix);control.disabled=busy||!enabled[suffix];$('ygoFormatDossier'+suffix+'Reason').textContent=busy?'Espera a que termine la operación actual.':reasons[suffix];}
 const preview=$('ygoFormatDossierPreview');preview.replaceChildren();
 if(pending&&pending.format===selected){preview.append(node('h4','Vista previa sin guardar'),view(pending.snapshot,pending.summary));}
 else preview.append(node('p','Importa un dossier para revisar sus fuentes, decisiones y datos desconocidos antes de guardarlo.'));
 const stored=$('ygoFormatDossierSaved');stored.replaceChildren();
 if(saved){stored.append(node('h4','Dossier guardado'),view(saved));}else stored.append(node('p','No hay un dossier íntegro guardado para '+(labels[selected]||selected)+'.'));
}
async function action(control,run){
 if(busy)return;busy=true;paint();
 try{await run();}catch(error){message(error?.dossierMessage?error.message:'No se completó la operación. '+String(error?.message||error));}
 finally{busy=false;paint();if(control?.isConnected&&!control.disabled)control.focus({preventScroll:true});else if($('ygoFormatDossierStatus'))$('ygoFormatDossierStatus').focus({preventScroll:true});}
}
function mount(){
 if(mounted)return;const host=$('ygoFormatEditor');if(!host)throw Error('No se encontró el editor por formato.');
 const details=node('details');details.id='ygoFormatDossiers';details.append(node('summary','Conservar fuentes e impresiones por formato'));
 details.append(node('p','Guarda documentos de revisión con fuentes fechadas, fragmentos, CIDs, passcodes candidatos e impresiones. Los datos desconocidos y las decisiones explícitas se conservan por separado. Este panel no instala un pool de cartas ni certifica legalidad.'));
 const controls=node('div');controls.className='ygo-format-controls';
 const formatLabel=node('label','Formato del dossier'),select=node('select');select.id='ygoFormatDossierFormat';for(const format of Object.keys(W.YGOFormats.policies)){const option=node('option',labels[format]||format);option.value=format;select.append(option);}formatLabel.append(select);controls.append(formatLabel);
 const initial=W.YGOFormats.keyOf(W.YGOUIState?.getFormatContext?.().format)||'tcg';select.value=initial;
 const fileLabel=node('label','Importar dossier JSON'),file=node('input');file.id='ygoFormatDossierFile';file.type='file';file.accept='.json,application/json';fileLabel.append(file);controls.append(fileLabel);
 for(const [suffix,label] of [['Template','Descargar plantilla de dossier'],['Install','Guardar dossier revisado'],['Export','Exportar dossier guardado'],['Rollback','Recuperar dossier anterior']]){const button=node('button',label);button.id='ygoFormatDossier'+suffix;button.type='button';controls.append(button);}
 details.append(controls);
 const formatHelp=node('p','Este selector sólo elige dónde guardar el dossier; conserva el formato de la baraja.');formatHelp.id='ygoFormatDossierFormatReason';details.append(formatHelp);select.setAttribute('aria-describedby',formatHelp.id);
 for(const suffix of ['File','Template','Install','Export','Rollback']){const reason=node('p');reason.id='ygoFormatDossier'+suffix+'Reason';reason.className='ygo-dossier-reason';details.append(reason);}
 const preview=node('div');preview.id='ygoFormatDossierPreview';details.append(preview);
 const saved=node('div');saved.id='ygoFormatDossierSaved';details.append(saved);
 const status=node('p');status.id='ygoFormatDossierStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');status.tabIndex=-1;details.append(status);host.append(details);
 for(const suffix of ['File','Template','Install','Export','Rollback'])$('ygoFormatDossier'+suffix).setAttribute('aria-describedby','ygoFormatDossier'+suffix+'Reason');
 const style=node('style');style.textContent='#ygoFormatDossiers{max-width:100%;overflow-wrap:anywhere}#ygoFormatDossiers summary{min-height:44px;cursor:pointer}#ygoFormatDossiers button,#ygoFormatDossiers select,#ygoFormatDossiers input[type=file]{min-height:44px;max-width:100%;box-sizing:border-box}#ygoFormatDossiers .ygo-format-controls label{flex:1 1 210px;min-width:0}#ygoFormatDossiers input[type=file]{width:100%}#ygoFormatDossiers dl{margin:8px 0}#ygoFormatDossiers dt{font-weight:700;margin-top:7px}#ygoFormatDossiers dd{margin:0;overflow-wrap:anywhere}#ygoFormatDossiers li{margin:6px 0}#ygoFormatDossiers h4,#ygoFormatDossiers h5{font-size:14px;margin:12px 0 6px}#ygoFormatDossiers .ygo-dossier-reason{font-size:12px;margin:4px 0}#ygoFormatDossiers button:focus-visible,#ygoFormatDossiers input:focus-visible,#ygoFormatDossiers select:focus-visible,#ygoFormatDossierStatus:focus{outline:3px solid #78e8ff;outline-offset:2px}';D.head.append(style);
 mounted=true;
 select.onchange=()=>{pending=null;readSequence++;paint();message('Formato del dossier seleccionado: '+(labels[key()]||key())+'. La baraja conserva su formato.');};
 file.onchange=()=>action(file,async()=>{
  const selected=file.files?.[0],format=key(),sequence=++readSequence;pending=null;
  try{if(!selected){message('No se seleccionó un archivo.');return;}if(selected.size>api().maxBytes)throw Error('El archivo supera el límite de 4 MiB.');
   const result=expect(await api().preview(await selected.text(),{format}));if(key()!==format||readSequence!==sequence)throw Error('Cambió la selección del dossier durante la lectura. Vuelve a importar el archivo.');
   pending={format,token:result.token,summary:clone(result.summary),snapshot:clone(result.snapshot)};message('Dossier comprobado sin guardar. Revisa la vista previa; sus selecciones siguen siendo declaraciones y no cambian la disponibilidad de la baraja.');
  }finally{file.value='';}
 });
 $('ygoFormatDossierTemplate').onclick=event=>action(event.currentTarget,async()=>{download(api().template(key()),'Plantilla_Dossier_'+key()+'.json');message('Plantilla vacía descargada. Añade fuentes y decisiones antes de usarla como documentación; no declara un inventario legal.');});
 $('ygoFormatDossierInstall').onclick=event=>action(event.currentTarget,async()=>{const candidate=pending;pending=null;if(!candidate||candidate.format!==key())throw Error('Importa y revisa de nuevo el dossier del formato seleccionado.');const result=expect(await api().install(candidate.token));message('Dossier guardado para '+(labels[result.snapshot.format]||result.snapshot.format)+'. La baraja, su contexto y sus pools se conservaron.');});
 $('ygoFormatDossierExport').onclick=event=>action(event.currentTarget,async()=>{const value=api().exportSnapshot(key());if(!value)throw Error('No hay un dossier íntegro guardado para exportar.');download(value,'Dossier_Fuentes_'+key()+'.json');message('Dossier exportado con sus fuentes, datos desconocidos y decisiones declaradas. La exportación no certifica disponibilidad ni identidad.');});
 $('ygoFormatDossierRollback').onclick=event=>action(event.currentTarget,async()=>{const format=key(),record=api().status().formats.find(x=>x.format===format);pending=null;expect(await api().rollback(format,{expectedRevision:record?.revision}));message('Dossier anterior recuperado para '+(labels[format]||format)+'. La baraja, su contexto y sus pools se conservaron.');});
 W.addEventListener('ygo-format-dossier-updated',paint);paint();message(api().status().available?'Elige el formato del dossier e importa un archivo para revisar sus fuentes.':'La comprobación o el almacenamiento persistente del dossier no están disponibles en este navegador.');
}
async function initialize(){try{await W.YGOFormatEditor?.ready;await api().ready;mount();resolveReady(true);}catch(error){console.error('FORMAT_DOSSIER_UI_INIT',error);resolveReady(false);}}
W.YGOFormatDossiersUI=Object.freeze({ready,status:()=>({mounted,busy,pending:!!pending,format:key()||null})});
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
})();

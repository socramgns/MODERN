/* Exact secondary Lua filename-renaming evidence. Read-only: it never migrates
 * passcodes, transfers statistics or grants official identity certification. */
(()=>{'use strict';
const W=window,D=typeof document==='object'?document:null;
const VERSION='ygo-legacy-script-mapping-evidence/v1',ROLE='SECONDARY_TECHNICAL_SCRIPT_RENAME_MAPPING';
const PINS=[
 {repository:'ProjectIgnis/DeltaBagooska',revision:'e51a1d4d57a7bc146d47fbe5581351efdcbf1ee2',sha256:'e3d9e0ec542caf21fc28c693e4d242abd93c8fdcaa39acd957f850dd47499687',bytes:33560,mappings:1467},
 {repository:'ProjectIgnis/DeltaPuppetOfStrings',revision:'56a6e9db41c10b95a9ec2e09b9cee848cc015fa2',sha256:'62eeadef70348b2aab5b8dc5beecb542d11a2cc423d43988c9be88e9728ac37f',bytes:44352,mappings:1938}
];
const clone=x=>structuredClone(x),own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
let verified=null,initialBinding=null,lastError=null,mounted=false,page=0;
function fail(code){throw Object.assign(Error(code),{code});}
function plain(value,depth=0){
 if(depth>20)fail('MAPPING_EVIDENCE_DEPTH_LIMIT');
 if(value===null||typeof value==='string'||typeof value==='boolean')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))fail('MAPPING_EVIDENCE_NONFINITE');return value;}
 if(Array.isArray(value)){if(value.length>10000||Object.keys(value).length!==value.length)fail('MAPPING_EVIDENCE_ARRAY_INVALID');const out=[];for(let i=0;i<value.length;i++){const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d||!('value' in d))fail('MAPPING_EVIDENCE_EXECUTABLE_PROPERTY');out.push(plain(d.value,depth+1));}return out;}
 if(!value||typeof value!=='object'||Object.prototype.toString.call(value)!=='[object Object]')fail('MAPPING_EVIDENCE_JSON_REQUIRED');
 const out={};for(const key of Object.keys(value).sort()){if(['__proto__','constructor','prototype'].includes(key))fail('MAPPING_EVIDENCE_RESERVED_KEY');const d=Object.getOwnPropertyDescriptor(value,key);if(!d||!('value' in d))fail('MAPPING_EVIDENCE_EXECUTABLE_PROPERTY');out[key]=plain(d.value,depth+1);}return out;
}
const same=(a,b)=>JSON.stringify(plain(a))===JSON.stringify(plain(b));
async function runtimeCatalogueHash(rows){
 if(typeof TextEncoder!=='function'||!W.crypto?.subtle)fail('MAPPING_EVIDENCE_HASH_UNAVAILABLE');
 return Array.from(new Uint8Array(await W.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)))),n=>n.toString(16).padStart(2,'0')).join('');
}
const integer=n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0;
const kind=bits=>bits&1?'MONSTER':bits&2?'SPELL':bits&4?'TRAP':'OTHER';
const flags=()=>({changesApplied:false,activeDeckChanged:false,statisticsTransferred:false,officialIdentityCertified:false,officialAvailabilityVerified:false,competitiveCertified:false,scoreRemainsProvisional:true,criteriaClosed:[]});
function current(){
 if(!verified)return{pass:false,status:lastError||'MAPPING_EVIDENCE_NOT_READY'};
 const q=W.YGODataQuality?.report?.();
 if(!q?.pass||q.buildId!==initialBinding.buildId||q.catalogSha256!==initialBinding.catalogSha256||W.YGO_BUILD_MANIFEST?.buildId!==initialBinding.buildId||W.YGO_CATALOG_MANIFEST?.cardsSha256!==initialBinding.catalogSha256)return{pass:false,status:'STALE_MAPPING_CATALOGUE_CONTEXT'};
 return{pass:true,status:'HASH_VERIFIED_SECONDARY_SCRIPT_RENAME_EVIDENCE'};
}
function report(){const state=current(),q=state.pass?W.YGODataQuality.report():null,currentCounts=q?{unresolvedIdentities:q.counts.unresolvedIdentities,unknownStatsIncidents:q.counts.unknownMonsterStats,migrationProposals:q.counts.migrationProposals,incidentEntries:q.counts.incidentEntries,mappedUnknownStatsIncidents:verified.records.filter(row=>row.currentUnknownStats&&row.technicalEvidence.length).length}:null;return{schema:VERSION,...state,binding:clone(initialBinding),sourceRole:ROLE,rawSourceHashesVerified:!!verified,sources:clone(verified?.sources||[]),counts:clone(verified?.counts||null),countsScope:'ORIGINAL_RECEIPT_BASELINE',historicalCounts:clone(verified?.counts||null),currentCounts,records:state.pass?clone(verified.records):[],...flags(),limitations:[
 'Los pares proceden de renombres de archivos Lua en una fuente técnica secundaria; no certifican equivalencia oficial de cartas.',
 'Este expediente de renombres no aplica estadísticas ni identidades. Conserva las incidencias originales como historia y muestra por separado las estadísticas pendientes actuales.',
 'La ausencia en estos dos mapas es un resultado limitado a esos archivos fijados, no prueba de que nunca existió una relación histórica.',
 'Una huella verificada vincula estos bytes fijados; no constituye una firma digital del publicador ni demuestra disponibilidad por formato.'
 ]};}
function forId(id){if(!integer(id)||!current().pass)return null;return clone(verified.records.find(row=>row.id===id)||null);}
async function verifyAsset(input,q,raw,currentQuality=q){
 const asset=plain(input);if(JSON.stringify(asset).length>2*1024*1024||asset.schema!=='ygo-embedded-legacy-mapping-evidence/v1')fail('MAPPING_EVIDENCE_ASSET_INVALID');
 const receipt=asset.receipt;if(receipt?.schema!=='ygo-r26-secondary-technical-script-rename-review/v1'||receipt.sourceRole!==ROLE||receipt.changesApplied!==false||receipt.officialIdentityCertified!==false||receipt.statisticsTransferredByName!==false||receipt.scoreRemainsProvisional!==true||!Array.isArray(receipt.criteriaClosed)||receipt.criteriaClosed.length)fail('MAPPING_EVIDENCE_RECEIPT_INVALID');
 if(receipt.binding?.catalogueSha256!==q.catalogSha256)fail('MAPPING_EVIDENCE_CATALOGUE_MISMATCH');
 if(!Array.isArray(receipt.sources)||receipt.sources.length!==PINS.length||!Array.isArray(receipt.records)||receipt.records.length!==q.unresolvedIdentities.length||!Array.isArray(asset.otherRawSources)||asset.otherRawSources.length!==1)fail('MAPPING_EVIDENCE_SOURCE_SET_INVALID');
 if(typeof TextEncoder!=='function'||!W.crypto?.subtle)fail('MAPPING_EVIDENCE_HASH_UNAVAILABLE');
 const encoder=new TextEncoder(),allMappings=[],sources=[];
 for(const pin of PINS){
  const source=receipt.sources.find(row=>row.repository===pin.repository),url='https://raw.githubusercontent.com/'+pin.repository+'/'+pin.revision+'/mappings.json';
  if(!source||source.revision!==pin.revision||source.sha256!==pin.sha256||source.bytes!==pin.bytes||source.mappings!==pin.mappings||source.url!==url||source.httpStatus!==200||source.sourceRole!==ROLE)fail('MAPPING_EVIDENCE_SOURCE_PIN_MISMATCH');
  const supplied=pin.repository==='ProjectIgnis/DeltaPuppetOfStrings'?asset:asset.otherRawSources.find(row=>row.repository===pin.repository);
  if(typeof supplied?.rawMappings!=='string'||supplied.rawMappingsSha256!==pin.sha256)fail('MAPPING_EVIDENCE_RAW_SOURCE_REQUIRED');
  const bytes=encoder.encode(supplied.rawMappings);if(bytes.length!==pin.bytes)fail('MAPPING_EVIDENCE_SOURCE_SIZE_MISMATCH');
  const digest=Array.from(new Uint8Array(await W.crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');if(digest!==pin.sha256)fail('MAPPING_EVIDENCE_SOURCE_HASH_MISMATCH');
  let payload;try{payload=JSON.parse(supplied.rawMappings);}catch(_){fail('MAPPING_EVIDENCE_SOURCE_JSON_INVALID');}
  if(!payload||!Array.isArray(payload.mappings)||payload.mappings.length!==pin.mappings)fail('MAPPING_EVIDENCE_MAPPING_ROWS_INVALID');
  const outgoing=new Map();for(let i=0;i<payload.mappings.length;i++){const pair=payload.mappings[i];if(!Array.isArray(pair)||pair.length!==2||!integer(pair[0])||!integer(pair[1])||pair[0]===pair[1])fail('MAPPING_EVIDENCE_MAPPING_ROW_INVALID');if(outgoing.has(pair[0])&&outgoing.get(pair[0])!==pair[1])fail('MAPPING_EVIDENCE_CONFLICTING_MAPPING');outgoing.set(pair[0],pair[1]);allMappings.push({oldId:pair[0],newId:pair[1],mapRowZeroBased:i,sourceRepository:pin.repository,sourceRevision:pin.revision,sourceUrl:url,sourceSha256:pin.sha256});}
  for(const id of outgoing.keys()){let at=id;const seen=new Set();while(outgoing.has(at)){if(seen.has(at))fail('MAPPING_EVIDENCE_MAPPING_CYCLE');seen.add(at);at=outgoing.get(at);}}
  sources.push({...clone(source),hashVerified:true,verifiedByteCount:bytes.length});
 }
 const rows=new Map();for(const row of raw){if(!Array.isArray(row)||!integer(row[0])||rows.has(row[0]))fail('MAPPING_EVIDENCE_CATALOGUE_ROWS_INVALID');rows.set(row[0],{id:row[0],name:row[1],typeBits:row[3],source:row[6]});}
 const unresolved=new Map(q.unresolvedIdentities.map(row=>[row.id,row])),proposals=new Map(q.migrationProposals.map(row=>[row.id,row])),unknown=new Map(q.unknownMonsterStats.map(row=>[row.id,row])),seen=new Set(),records=[];
 for(const row of receipt.records){
  const reference=unresolved.get(row.id),original=rows.get(row.id);if(!reference||!original||seen.has(row.id)||row.originalName!==reference.name||row.classification!==reference.classification||row.declaredLegacySource!==reference.source.declaredFile||original.name!==reference.name||original.source!==row.declaredLegacySource||original.typeBits!==reference.typeBits)fail('MAPPING_EVIDENCE_ORIGINAL_ID_MISMATCH');seen.add(row.id);
  if(row.catalogueMutationAuthorizedByThisReport!==false||row.statisticsTransferAuthorizedByThisReport!==false||row.officialIdentityCertified!==false)fail('MAPPING_EVIDENCE_CERTIFICATION_REJECTED');
  const exact=allMappings.filter(hit=>hit.oldId===row.id),targets=[...new Set(exact.map(hit=>hit.newId))].sort((a,b)=>a-b),existing=(proposals.get(row.id)?.candidates||[]).map(c=>c.id),missing=unknown.get(row.id)?.missingFields||[],supports=!!(proposals.has(row.id)&&targets.length===1&&same(targets,existing));
  if(!same(row.technicalEvidence,exact)||!same(row.technicalScriptRenameTargets,targets)||!same(row.existingCandidateIds,existing)||row.supportsExistingProposal!==supports||row.hasUnknownStatsIncident!==unknown.has(row.id)||!same(row.statsMissingFields,missing)||row.reviewDisposition!==(exact.length?'TECHNICAL_SCRIPT_RENAME_FOUND_REQUIRES_EXPLICIT_REVIEW':'NO_EXACT_SCRIPT_RENAME_IN_REVIEWED_MAPS'))fail('MAPPING_EVIDENCE_REVIEW_CONTENT_MISMATCH');
  const targetDiagnostics=targets.map(id=>{const target=rows.get(id);return{id,inCatalogue:!!target,name:target?.name||null,typeBits:target?.typeBits??null,broadTypeMatches:target?kind(target.typeBits)===kind(original.typeBits):null,identityEquivalenceCertified:false};});
  const currentUnknown=currentQuality.unknownMonsterStats.find(entry=>entry.id===row.id);
  records.push({...clone(row),originalTypeBits:original.typeBits,targetDiagnostics,rawSourceBytesVerified:true,currentUnknownStats:!!currentUnknown,currentStatsMissingFields:clone(currentUnknown?.missingFields||[])});
 }
 const counts={uniqueIds:records.length,incidents:q.counts.incidentEntries,identities:records.length,unknownStatsIncidents:unknown.size,migrationProposals:proposals.size,technicalScriptRenames:records.filter(r=>r.technicalEvidence.length).length,existingProposalsWithExplicitTechnicalRename:records.filter(r=>r.supportsExistingProposal).length,unknownStatsIncidentsWithTechnicalRenameOnly:records.filter(r=>r.hasUnknownStatsIncident&&r.technicalEvidence.length).length,withoutTechnicalRename:records.filter(r=>!r.technicalEvidence.length).length};
 if(!same(counts,receipt.counts))fail('MAPPING_EVIDENCE_COUNTS_MISMATCH');
 return{sources,records,counts,evidenceBaselineCommit:receipt.binding.projectBaselineCommit};
}
const $=id=>D?.getElementById(id),node=(tag,text)=>{const n=D.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function download(){const value=report(),url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=node('a');a.href=url;a.download='Evidencia_Renombres_Tecnicos_IDs.json';D.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return value;}
function paint(){
 if(!mounted)return;const value=report(),body=$('ygoMappingEvidenceRows');body.replaceChildren();
 $('ygoMappingEvidenceSummary').textContent=value.pass?value.counts.technicalScriptRenames+' de '+value.counts.identities+' IDs heredados con relación técnica explícita; '+value.counts.withoutTechnicalRename+' sin relación en estos dos mapas. El expediente original registra '+value.counts.unknownStatsIncidents+' incidencias estadísticas; el catálogo activo mantiene '+value.currentCounts.unknownStatsIncidents+' pendientes. Los passcodes originales se conservan.':value.status==='STALE_MAPPING_CATALOGUE_CONTEXT'?'El catálogo activo cambió. Este expediente corresponde al catálogo incorporado de la versión; sus relaciones quedan pendientes de revisar para los datos actuales.':'No se pudo comprobar la evidencia de renombres técnicos. Consulta el diagnóstico JSON; las cartas y estadísticas se conservan.';
 const query=$('ygoMappingEvidenceFilter').value.trim().toLowerCase(),showAll=$('ygoMappingEvidenceAll').checked,filtered=value.records.filter(row=>(showAll||row.technicalEvidence.length)&&(!query||[row.id,row.originalName,...row.targetDiagnostics.flatMap(t=>[t.id,t.name])].join(' ').toLowerCase().includes(query))),pages=Math.max(1,Math.ceil(filtered.length/20));page=Math.min(page,pages-1);
 for(const row of filtered.slice(page*20,page*20+20)){const tr=node('tr'),from=node('td',row.originalName+' · '+row.id),to=node('td',row.targetDiagnostics.length?row.targetDiagnostics.map(t=>(t.name||'ID fuera del catálogo')+' · '+t.id+(t.broadTypeMatches===false?' · revisar tipo de carta':'')).join('; '):'Sin relación en los mapas fijados'),evidence=node('td');
  for(const hit of row.technicalEvidence){const a=node('a',hit.sourceRepository+' · fila '+(hit.mapRowZeroBased+1));a.href=hit.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';evidence.append(a,node('p','Commit '+hit.sourceRevision+' · SHA-256 '+hit.sourceSha256));}
  if(!row.technicalEvidence.length)evidence.textContent='Resultado negativo limitado a las dos fuentes verificadas.';tr.append(from,to,evidence);body.append(tr);
 }
 $('ygoMappingEvidencePage').textContent=filtered.length+' registros · página '+(page+1)+' de '+pages+'.';$('ygoMappingEvidencePrev').disabled=page===0;$('ygoMappingEvidenceNext').disabled=page>=pages-1;
 $('ygoMappingEvidencePrevReason').textContent=page===0?'Estás en la primera página.':'';$('ygoMappingEvidenceNextReason').textContent=page>=pages-1?'No hay más páginas.':'';
}
function mount(){
 if(mounted||!$('ygoDataQuality'))return;const section=node('section');section.id='ygoLegacyMappingEvidence';section.setAttribute('aria-label','Evidencia de renombres técnicos de IDs');section.append(node('h4','Evidencia de renombres técnicos de IDs'));
 const summary=node('p');summary.id='ygoMappingEvidenceSummary';summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');section.append(summary,node('p','Consulta los renombres exactos de archivos Lua conservados en dos mapas técnicos de ProjectIgnis. Esta evidencia no selecciona candidatos ni sustituye cartas, estadísticas o efectos. La puntuación competitiva permanece provisional.'));
 const details=node('details');details.append(node('summary','Consultar relaciones y procedencia'));const controls=node('div');controls.className='ygo-data-quality-controls';const label=node('label','Buscar nombre o passcode'),filter=node('input');filter.type='search';filter.id='ygoMappingEvidenceFilter';label.append(filter);const allLabel=node('label','Incluir IDs sin relación técnica'),all=node('input');all.type='checkbox';all.id='ygoMappingEvidenceAll';allLabel.prepend(all);const exportButton=node('button','Exportar evidencia de IDs JSON');exportButton.type='button';exportButton.id='ygoMappingEvidenceExport';exportButton.onclick=download;controls.append(label,allLabel,exportButton);details.append(controls);
 const region=node('div');region.className='ygo-data-quality-table';region.tabIndex=0;region.setAttribute('role','region');region.setAttribute('aria-label','Tabla de evidencia de renombres técnicos');const table=node('table'),head=node('thead'),tr=node('tr');for(const title of ['ID original conservado','Destino técnico indicado','Fuente con bytes verificados']){const th=node('th',title);th.scope='col';tr.append(th);}head.append(tr);const body=node('tbody');body.id='ygoMappingEvidenceRows';table.append(head,body);region.append(table);details.append(region);
 const paging=node('div');paging.className='ygo-data-quality-controls';for(const[id,text]of [['Prev','Página anterior'],['Next','Página siguiente']]){const wrap=node('div'),button=node('button',text),reason=node('span');button.type='button';button.id='ygoMappingEvidence'+id;reason.id=button.id+'Reason';button.setAttribute('aria-describedby',reason.id);button.onclick=()=>{page+=id==='Prev'?-1:1;paint();};wrap.append(button,reason);paging.append(wrap);}const status=node('p');status.id='ygoMappingEvidencePage';status.setAttribute('role','status');status.setAttribute('aria-live','polite');details.append(paging,status);section.append(details);
 const style=node('style');style.textContent='#ygoLegacyMappingEvidence{border-top:1px solid #376786;margin-top:16px;padding-top:12px;max-width:100%;min-width:0}#ygoLegacyMappingEvidence h4{font-size:16px}#ygoLegacyMappingEvidence table{width:100%;table-layout:fixed}#ygoLegacyMappingEvidence td,#ygoLegacyMappingEvidence th{overflow-wrap:anywhere}#ygoLegacyMappingEvidence button,#ygoLegacyMappingEvidence summary{min-height:44px}#ygoLegacyMappingEvidence input[type=checkbox]{width:24px;min-height:24px;height:24px;flex:none;align-self:flex-start}#ygoLegacyMappingEvidence button:focus-visible,#ygoLegacyMappingEvidence input:focus-visible,#ygoLegacyMappingEvidence summary:focus-visible{outline:3px solid #78e8ff;outline-offset:2px}#ygoLegacyMappingEvidence a{color:inherit;text-decoration:underline}#ygoLegacyMappingEvidence .ygo-data-quality-controls span{display:block;font-size:12px}';D.head.append(style);$('ygoDataQuality').append(section);mounted=true;filter.oninput=all.onchange=()=>{page=0;paint();};W.YGOAccessibility?.registerRegion?.(section.id);paint();
}
async function initialize(){
 try{await W.YGODataCatalog?.ready;await W.YGODataQuality?.ready;const q=W.YGODataQuality?.report?.();if(!q?.pass)fail('MAPPING_EVIDENCE_CATALOGUE_NOT_READY');const raw=typeof W.YGODataCatalog?.rawRows==='function'?W.YGODataCatalog.rawRows():await W.getEmbeddedDB?.();if(!Array.isArray(raw)||raw.length!==q.counts.catalogueRecords)fail('MAPPING_EVIDENCE_CATALOGUE_ROWS_REQUIRED');
  let evidenceQuality=q,evidenceRows=clone(raw);const historical=W.YGODataCatalog?.historicalBaselineSnapshot?.();
  if(historical&&q.catalogSha256===historical.reviewedCatalogueSha256){
    if(!Array.isArray(historical.rows)||historical.rows.length!==raw.length||historical.catalogueSha256!==W.YGO_LEGACY_MAPPING_EVIDENCE?.receipt?.binding?.catalogueSha256||historical.hashEncoding!=='ORIGINAL_BUILD_BYTES'||historical.catalogueHashEncoding!=='PYTHON_JSON_COMPACT/UTF-8'||historical.runtimeHashEncoding!=='JSON.stringify/UTF-8'||historical.baselineRuntimeSha256!=='34374aa25cc8be0ac7d4027d7182704b0b5439db721621d74fb83cb60811f15f'||await runtimeCatalogueHash(historical.rows)!==historical.baselineRuntimeSha256)fail('MAPPING_EVIDENCE_HISTORICAL_BASELINE_INVALID');
    const unknown=[];for(const row of historical.rows){if(!(row[3]&1))continue;const fields=[['atk',row[8]],[(row[3]&0x4000000)?'linkMarkers':'def',row[9]],['packedLevel',row[10]]],missingFields=fields.filter(([,value])=>!Number.isFinite(value)).map(([name])=>name);if(missingFields.length)unknown.push({id:row[0],missingFields});}
    evidenceRows=historical.rows;evidenceQuality={...q,catalogSha256:historical.catalogueSha256,unknownMonsterStats:unknown,counts:{...q.counts,unknownMonsterStats:unknown.length,incidentEntries:q.counts.unresolvedIdentities+unknown.length+q.counts.migrationProposals}};
  }
  verified=await verifyAsset(W.YGO_LEGACY_MAPPING_EVIDENCE,evidenceQuality,evidenceRows,q);initialBinding={buildId:q.buildId,catalogSha256:q.catalogSha256,evidenceBaselineCatalogueSha256:evidenceQuality.catalogSha256,evidenceBaselineRuntimeSha256:historical?.baselineRuntimeSha256||null,catalogueHashEncoding:historical?.catalogueHashEncoding||null,runtimeHashEncoding:historical?.runtimeHashEncoding||null,evidenceBaselineCommit:verified.evidenceBaselineCommit};lastError=null;
 }catch(error){lastError=String(error.code||error.message||error);verified=null;}
 if(D){await W.YGODataQuality?.ready;mount();}return!!verified;
}
W.addEventListener?.('ygo-catalog-updated',()=>{if(mounted)paint();});
const ready=Promise.resolve().then(initialize);
W.YGOLegacyMappingEvidence=Object.freeze({version:VERSION,ready,report,forId,exportReport:report});
})();

/* Read-only automated technical decisions over the original legacy inventory.
 * A completed review is not official identity resolution or a migration. */
(()=>{'use strict';
const W=window,D=typeof document==='object'?document:null,VERSION='ygo-legacy-identity-decisions/v1';
const BASELINE_PATH='src/data/review/legacy-review-baseline-r23.json',RENAME_PATH='src/data/review/revision26/technical-script-rename-review.json';
const BASELINE_HASH='a4103ade2eadfff63042acd0aa5a318dc3e708939034c76f4bf65c2283460aeb',CATALOGUE_HASH='cc265022039bba09fc31e8e3a48afb0030e5a81cab0c30c386843fcd75e1cba6',RENAME_HASH='174bc534ebf5b8c2a94a45ce26768bf28cae4227414990cca9976f42732121fc',COMMIT='b06c6ba6bc8545795f51cf81d7bbdea077a4a754';
// The source catalogue contains race integers beyond Number.MAX_SAFE_INTEGER.
// Build-time validation preserves its exact UTF-8 file digest; the browser must
// separately verify the pinned JSON.stringify representation it actually reads.
const CATALOGUE_RUNTIME_HASH='34374aa25cc8be0ac7d4027d7182704b0b5439db721621d74fb83cb60811f15f',RUNTIME_HASH_ENCODING='JSON.stringify/UTF-8';
const AUTHOR={kind:'AUTOMATED_TECHNICAL_REVIEW',name:'Codex technical evidence review',humanReviewer:false,reviewedAt:'2026-12-02',method:'EXACT_ID_SOURCE_AND_TYPE_REVIEW_NO_IDENTITY_REWRITE'};
const REASONS={
 EXCLUDED_UNOFFICIAL_LEGACY:['PRESERVE_UNOFFICIAL_EXCLUDE_ORDINARY_CAUSAL_USE','La identidad procede de una declaración heredada no oficial sin cotejo con las cinco fuentes actuales fijadas. Conservar el passcode y su procedencia; excluir su uso causal ordinario mientras falte evidencia suficiente.'],
 NON_DECK_TOKEN_OR_PLACEHOLDER:['PRESERVE_NON_DECK_ASSET_EXCLUDE_DECK_USE','El registro corresponde a un Token o asset no admitido como carta ordinaria de baraja. Conservar su identidad de referencia y no elegir otra carta por igualdad de nombre.'],
 OBSOLETE_PRERELEASE_PASSCODE_REVIEW:['PRESERVE_PRERELEASE_REQUIRE_EXPLICIT_IDENTITY_REVIEW','El ID prerelease heredado tiene una relación numérica de renombre de script en una fuente técnica secundaria. Conservar el ID original; esa relación no autoriza una equivalencia oficial ni una sustitución automática.']
};
const LABELS={PRESERVE_UNOFFICIAL_EXCLUDE_ORDINARY_CAUSAL_USE:'Conservar declaración no oficial; excluir uso causal ordinario',PRESERVE_NON_DECK_ASSET_EXCLUDE_DECK_USE:'Conservar asset de referencia; excluir uso como carta de baraja',PRESERVE_PRERELEASE_REQUIRE_EXPLICIT_IDENTITY_REVIEW:'Conservar ID prerelease; exigir revisión explícita antes de sustituir',RETAIN_EXACT_TECHNICAL_PAIR_AS_CANDIDATE_ONLY:'Conservar relación técnica como candidato sin seleccionar',REJECT_NAME_ONLY_EQUIVALENCE_PRESERVE_SOURCE:'Rechazar equivalencia basada solo en nombre; conservar origen'};
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x||{},k),arr=x=>Array.isArray(x)?x:[],clone=x=>structuredClone(x),positive=x=>Number.isSafeInteger(x)&&x>0;
const normalize=x=>String(x||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
let verified=null,initialBinding=null,lastError=null,mounted=false,page=0;
const fail=code=>{throw Object.assign(new Error(code),{code});};
function plain(value,depth=0){
 if(depth>30)fail('IDENTITY_REVIEW_JSON_DEPTH');
 if(value===null||typeof value==='string'||typeof value==='boolean')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))fail('IDENTITY_REVIEW_NONFINITE');return value;}
 if(!value||typeof value!=='object')fail('IDENTITY_REVIEW_JSON_REQUIRED');
 const keys=Reflect.ownKeys(value);if(keys.some(k=>typeof k!=='string'))fail('IDENTITY_REVIEW_SYMBOL_KEY');
 if(Array.isArray(value)){if(value.length>10000||keys.length!==value.length+1)fail('IDENTITY_REVIEW_ARRAY_INVALID');return Array.from({length:value.length},(_,i)=>{const p=Object.getOwnPropertyDescriptor(value,String(i));if(!p||!('value'in p))fail('IDENTITY_REVIEW_EXECUTABLE_PROPERTY');return plain(p.value,depth+1);});}
 const proto=Object.getPrototypeOf(value);if(proto!==null&&(Object.prototype.toString.call(value)!=='[object Object]'||Object.getPrototypeOf(proto)!==null))fail('IDENTITY_REVIEW_JSON_REQUIRED');
 const result={};for(const key of keys.sort()){if(['__proto__','constructor','prototype'].includes(key))fail('IDENTITY_REVIEW_RESERVED_KEY');const p=Object.getOwnPropertyDescriptor(value,key);if(!p||!('value'in p))fail('IDENTITY_REVIEW_EXECUTABLE_PROPERTY');result[key]=plain(p.value,depth+1);}return result;
}
const same=(a,b)=>JSON.stringify(plain(a))===JSON.stringify(plain(b));
async function hashText(text){if(typeof TextEncoder!=='function'||!W.crypto?.subtle)fail('IDENTITY_REVIEW_HASH_UNAVAILABLE');const bytes=new TextEncoder().encode(text);return Array.from(new Uint8Array(await W.crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');}
const flags=()=>({humanApprovalClaimed:false,humanDecisionsRecorded:0,sourceIdentityResolved:false,officialIdentityCertified:false,officialAvailabilityVerified:false,competitiveCertified:false,scoreRemainsProvisional:true,originalCatalogueChanged:false,activeDeckChanged:false,migrationApplied:false,statisticsTransferred:false,userReviewNotesChanged:false,criteriaClosed:[]});
function current(){
 if(!verified)return{pass:false,status:lastError||'IDENTITY_REVIEW_NOT_READY'};
 const q=W.YGODataQuality?.report?.(),m=W.YGOLegacyMappingEvidence?.report?.();
 if(!q?.pass||!m?.pass||q.buildId!==initialBinding.buildId||q.catalogSha256!==initialBinding.catalogSha256||W.YGO_BUILD_MANIFEST?.buildId!==initialBinding.buildId||W.YGO_CATALOG_MANIFEST?.cardsSha256!==initialBinding.catalogSha256)return{pass:false,status:'STALE_IDENTITY_REVIEW_CONTEXT'};
 return{pass:true,status:'AUTOMATED_TECHNICAL_IDENTITY_REVIEW_COMPLETE'};
}
function report(){
 const state=current();return{schema:VERSION,...state,scope:'TECHNICAL_DECISIONS_FOR_ORIGINAL_98_IDS_AND_32_PROPOSALS_ONLY',binding:clone(initialBinding),author:clone(verified?.author||null),reviewComplete:state.pass===true,historicalReviewComplete:!!verified,baselineCatalogueSha256:CATALOGUE_HASH,baselineRuntimeSha256:CATALOGUE_RUNTIME_HASH,runtimeHashEncoding:RUNTIME_HASH_ENCODING,baselineSha256:BASELINE_HASH,technicalRenameReviewSha256:RENAME_HASH,counts:clone(verified?.counts||null),classifications:clone(verified?.classifications||null),identities:state.pass?clone(verified.identities):[],proposals:state.pass?clone(verified.proposals):[],...flags(),limitations:[
 'La revisión técnica automatizada registra decisiones conservadoras; no declara una revisión humana ni equivalencia oficial de passcodes.',
 'Los candidatos se conservan sin selección. Un renombre de script y una coincidencia de nombre no transfieren estadísticas, efectos ni disponibilidad.',
 'Las 98 fuentes heredadas siguen sin resolverse frente a las fuentes técnicas actuales; revisar un expediente no modifica esa clasificación.',
 'Las notas del usuario y la baraja activa permanecen intactas. Las correcciones estadísticas pertenecen a su propio expediente de evidencia.'
 ]};
}
function forId(id){if(!positive(id)||!current().pass)return null;return{identity:clone(verified.identities.find(x=>x.id===id)||null),proposal:clone(verified.proposals.find(x=>x.id===id)||null)};}
function derive(baseline,rows,mapping){
 if(baseline.schema!=='ygo-r23-review-baseline/v1'||baseline.catalogueSha256!==CATALOGUE_HASH||baseline.officialIdentityCertified!==false||baseline.changesApplied!==false)fail('IDENTITY_REVIEW_BASELINE_INVALID');
 const byId=new Map(),ordinals=new Map();rows.forEach((row,i)=>{if(!Array.isArray(row)||!positive(row[0])||byId.has(row[0]))fail('IDENTITY_REVIEW_BASELINE_ROWS_INVALID');byId.set(row[0],row);ordinals.set(row[0],i);});
 const byKey=new Map();for(let i=0;i<baseline.records.length;i++){const row=baseline.records[i];if(!row||byKey.has(row.key)||row.key!==row.kind+':'+row.id)fail('IDENTITY_REVIEW_BASELINE_INCIDENT_INVALID');byKey.set(row.key,{row,ordinal:i});}
 const mapById=new Map();for(const row of arr(mapping.records)){if(mapById.has(row.id))fail('IDENTITY_REVIEW_DUPLICATE_MAPPING_RECORD');mapById.set(row.id,row);}
 const refs=(kind,id)=>({baseline:{path:BASELINE_PATH,sha256:BASELINE_HASH,jsonPointer:'/records/'+byKey.get(kind+':'+id).ordinal},originalCatalogue:{repository:'socramgns/MODERN',commit:COMMIT,path:'src/data/cards.json',sha256:CATALOGUE_HASH,rowOrdinalZeroBased:ordinals.get(id)},technicalRenameReview:{path:RENAME_PATH,sha256:RENAME_HASH,id}});
 const identityRows=baseline.records.filter(x=>x.kind==='UNRESOLVED_IDENTITY'),proposalRows=baseline.records.filter(x=>x.kind==='MIGRATION_PROPOSAL');
 if(identityRows.length!==98||proposalRows.length!==32||mapById.size!==98)fail('IDENTITY_REVIEW_BASELINE_COUNTS_INVALID');
 const identities=identityRows.map(x=>{
  const card=byId.get(x.id),m=mapById.get(x.id),reason=REASONS[x.classification];if(!card||!m||!reason||card[1]!==x.name||card[6]!==x.declaredLegacySource||m.originalName!==x.name||m.classification!==x.classification||m.declaredLegacySource!==x.declaredLegacySource)fail('IDENTITY_REVIEW_ORIGINAL_ID_MISMATCH');
  if(x.classification==='NON_DECK_TOKEN_OR_PLACEHOLDER'&&!(card[3]&0x4000)||x.classification==='OBSOLETE_PRERELEASE_PASSCODE_REVIEW'&&!m.technicalEvidence.length)fail('IDENTITY_REVIEW_CLASSIFICATION_MISMATCH');
  const proposal=proposalRows.find(r=>r.id===x.id);
  return{key:x.key,id:x.id,name:x.name,typeBits:card[3],classification:x.classification,declaredLegacySource:x.declaredLegacySource,disposition:reason[0],reason:reason[1],reviewed:true,originalIdPreserved:true,sourceIdentityResolved:false,officialIdentityCertified:false,migrationApplied:false,statisticsTransferred:false,technicalRenameTargets:clone(m.technicalScriptRenameTargets),technicalEvidence:clone(m.technicalEvidence),candidateIdsPreserved:clone(proposal?.candidateIds||[]),evidence:refs('UNRESOLVED_IDENTITY',x.id)};
 }).sort((a,b)=>a.id-b.id);
 const proposals=proposalRows.map(x=>{
  const card=byId.get(x.id),m=mapById.get(x.id);if(!card||!m||!same(m.existingCandidateIds,x.candidateIds))fail('IDENTITY_REVIEW_PROPOSAL_SOURCE_MISMATCH');
  const candidates=x.candidateIds.map(id=>{const target=byId.get(id);if(!positive(id)||!target)fail('IDENTITY_REVIEW_UNKNOWN_CANDIDATE');const pairs=m.technicalEvidence.filter(r=>r.newId===id);return{id,name:target[1],typeBits:target[3],normalizedNameEqual:normalize(card[1])===normalize(target[1]),fullTypeEqual:card[3]===target[3],broadTypeEqual:(card[3]&7)===(target[3]&7),exactTechnicalPairFound:!!pairs.length,technicalEvidence:clone(pairs)};});
  if(candidates.some(x=>!x.normalizedNameEqual))fail('IDENTITY_REVIEW_NAME_CANDIDATE_MISMATCH');
  const backed=m.technicalScriptRenameTargets.length===1&&same(m.technicalScriptRenameTargets,x.candidateIds),differences=candidates.filter(c=>!c.fullTypeEqual).map(c=>c.id);
  let reason=backed?'El par numérico exacto original/candidato existe en los mapas técnicos fijados. Registrar la relación para revisión posterior; conservar el passcode original y no seleccionar el candidato ni transferir datos.':'La coincidencia de nombre normalizado genera una propuesta, pero no prueba equivalencia de identidad. No existe un par numérico saliente en los dos mapas revisados; conservar el ID y los candidatos como diagnóstico, sin usarlos para una migración.';
  if(differences.length)reason+=' Los bits completos de tipo difieren; la coincidencia de tipo amplio no resuelve esa diferencia.';
  if(candidates.length>1)reason+=' Hay varios candidatos y no se elige ninguno.';
  return{key:x.key,id:x.id,name:x.name,classification:x.classification,candidateIdsPreserved:clone(x.candidateIds),candidates,technicalSupport:backed?'EXACT_ID_SECONDARY_RENAME_PAIR':'NORMALIZED_NAME_ONLY_NO_REVIEWED_MAP_PAIR',disposition:backed?'RETAIN_EXACT_TECHNICAL_PAIR_AS_CANDIDATE_ONLY':'REJECT_NAME_ONLY_EQUIVALENCE_PRESERVE_SOURCE',reason,reviewed:true,fullTypeDifferenceCandidateIds:differences,ambiguous:candidates.length>1||m.technicalScriptRenameTargets.length>1,migrationSelection:null,originalIdPreserved:true,sourceIdentityResolved:false,officialIdentityCertified:false,migrationApplied:false,statisticsTransferred:false,evidence:refs('MIGRATION_PROPOSAL',x.id)};
 }).sort((a,b)=>a.id-b.id);
 const counts={identities:identities.length,identityDecisionsRecorded:identities.length,proposals:proposals.length,proposalDecisionsRecorded:proposals.length,candidateOccurrences:proposals.reduce((n,r)=>n+r.candidates.length,0),technicalSupportedProposals:proposals.filter(x=>x.technicalSupport==='EXACT_ID_SECONDARY_RENAME_PAIR').length,nameOnlyProposals:proposals.filter(x=>x.technicalSupport==='NORMALIZED_NAME_ONLY_NO_REVIEWED_MAP_PAIR').length,fullTypeDifferenceProposals:proposals.filter(x=>x.fullTypeDifferenceCandidateIds.length).length,ambiguousProposals:proposals.filter(x=>x.ambiguous).length,humanDecisionsRecorded:0,sourceIdentitiesResolved:0,migrationSelections:0,migrationsApplied:0};
 return{schema:'ygo-legacy-identity-technical-review/v1',author:clone(AUTHOR),baselineCatalogueSha256:CATALOGUE_HASH,baselineSha256:BASELINE_HASH,technicalRenameReviewSha256:RENAME_HASH,identityDecisionPolicy:'PRESERVE_EXACT_IDS_AND_EXCLUDE_UNSUPPORTED_CAUSAL_USE',proposalDecisionPolicy:'NO_SELECTION_OR_EQUIVALENCE_FROM_NAMES_OR_SCRIPT_RENAMES',identities,proposals,counts,reviewComplete:true,humanApprovalClaimed:false,sourceIdentityResolved:false,officialIdentityCertified:false,officialAvailabilityVerified:false,competitiveCertified:false,scoreRemainsProvisional:true,originalCatalogueChanged:false,activeDeckChanged:false,migrationApplied:false,statisticsTransferred:false,userReviewNotesChanged:false,criteriaClosed:[]};
}
async function verifyAsset(input,q,mapping,rows,original){
 const asset=plain(input);if(JSON.stringify(asset).length>2*1024*1024||!same(Object.keys(asset).sort(),['baselineSha256','rawBaseline','review','schema'])||asset.schema!=='ygo-legacy-identity-decisions-asset/v1'||asset.baselineSha256!==BASELINE_HASH||typeof asset.rawBaseline!=='string')fail('IDENTITY_REVIEW_ASSET_INVALID');
 if(await hashText(asset.rawBaseline)!==BASELINE_HASH)fail('IDENTITY_REVIEW_BASELINE_HASH_MISMATCH');
 let baseline;try{baseline=JSON.parse(asset.rawBaseline);}catch(_){fail('IDENTITY_REVIEW_BASELINE_JSON_INVALID');}
 if(await hashText(JSON.stringify(rows))!==CATALOGUE_RUNTIME_HASH)fail('IDENTITY_REVIEW_ORIGINAL_CATALOGUE_HASH_MISMATCH');
 if(original?(original.catalogueSha256!==CATALOGUE_HASH||original.baselineRuntimeSha256!==CATALOGUE_RUNTIME_HASH||original.runtimeHashEncoding!==RUNTIME_HASH_ENCODING):W.YGO_CATALOG_MANIFEST?.cardsSha256!==CATALOGUE_HASH)fail('IDENTITY_REVIEW_ORIGINAL_CATALOGUE_ANCHOR_MISMATCH');
 if(!mapping?.pass||mapping.rawSourceHashesVerified!==true||mapping.officialIdentityCertified!==false)fail('IDENTITY_REVIEW_MAPPING_NOT_VERIFIED');
 const expected=derive(baseline,rows,mapping);
 if(!same(asset.review,expected))fail('IDENTITY_REVIEW_DECISION_CONTENT_MISMATCH');
 // Bind decisions to the active inventory as well as the preserved baseline.
 // A new catalogue is not silently granted a review merely because IDs exist.
 const actualIds=q.unresolvedIdentities.map(x=>x.id).sort((a,b)=>a-b),expectedIds=expected.identities.map(x=>x.id);
 if(!same(actualIds,expectedIds)||q.migrationProposals.length!==32)fail('IDENTITY_REVIEW_ACTIVE_INVENTORY_MISMATCH');
 for(const identity of expected.identities){const active=q.unresolvedIdentities.find(x=>x.id===identity.id);if(!active||active.name!==identity.name||active.typeBits!==identity.typeBits||active.classification!==identity.classification||active.source?.declaredFile!==identity.declaredLegacySource)fail('IDENTITY_REVIEW_ACTIVE_ID_MISMATCH');}
 for(const proposal of expected.proposals){const active=q.migrationProposals.find(x=>x.id===proposal.id);if(!active||!same(active.candidates.map(x=>x.id),proposal.candidateIdsPreserved))fail('IDENTITY_REVIEW_ACTIVE_PROPOSAL_MISMATCH');}
 return{...expected,classifications:expected.identities.reduce((o,x)=>(o[x.classification]=(o[x.classification]||0)+1,o),{})};
}
const $=id=>D?.getElementById(id),node=(tag,text)=>{const el=D.createElement(tag);if(text!==undefined)el.textContent=String(text);return el;};
function download(){const data=report(),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=node('a');a.href=url;a.download='Revision_Tecnica_Identidades.json';D.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return data;}
function paint(){
 if(!mounted)return;const value=report(),host=$('ygoIdentityDecisionRows');host.replaceChildren();
 $('ygoIdentityDecisionSummary').textContent=value.reviewComplete?'98 de 98 fichas y 32 de 32 propuestas revisadas técnicamente. Las 98 fuentes heredadas siguen sin resolver; no se seleccionó ni sustituyó ningún passcode.':'El expediente no está asociado al catálogo activo. '+(value.status==='STALE_IDENTITY_REVIEW_CONTEXT'?'El catálogo cambió; conserva el expediente original y revisa su vínculo antes de usarlo.':'No se pudo comprobar la revisión técnica; consulta el diagnóstico JSON.');
 const kind=$('ygoIdentityDecisionKind').value,query=$('ygoIdentityDecisionFilter').value.trim().toLowerCase(),rows=(kind==='proposals'?value.proposals:value.identities).filter(x=>!query||[x.id,x.name,x.classification,...arr(x.candidateIdsPreserved),...arr(x.technicalRenameTargets)].join(' ').toLowerCase().includes(query)),pages=Math.max(1,Math.ceil(rows.length/20));page=Math.min(page,pages-1);
 for(const row of rows.slice(page*20,page*20+20)){const tr=node('tr'),identity=node('td',row.name+' · '+row.id),decision=node('td'),proposal=node('td'),evidence=node('td');decision.append(node('p',LABELS[row.disposition]||row.disposition),node('p',row.reason));proposal.textContent=row.candidateIdsPreserved.length?row.candidateIdsPreserved.join(', ')+' · ninguno seleccionado':'Sin propuesta de sustitución por nombre.';
  if(row.fullTypeDifferenceCandidateIds?.length)proposal.append(node('p','Diferencia de tipo completo: '+row.fullTypeDifferenceCandidateIds.join(', ')));
  if(row.ambiguous)proposal.append(node('p','Varios candidatos: no se elige ninguno.'));
  const link=node('a','Catálogo original fijado por commit');link.href='https://raw.githubusercontent.com/socramgns/MODERN/'+COMMIT+'/src/data/cards.json';link.target='_blank';link.rel='noopener noreferrer';evidence.append(link,node('p','SHA-256 del catálogo de referencia: '+CATALOGUE_HASH),node('p','Incidencia original: '+row.key),node('p','Autoría: revisión técnica automatizada; sin aprobación humana declarada.'));tr.append(identity,decision,proposal,evidence);host.append(tr);
 }
 $('ygoIdentityDecisionPage').textContent=rows.length+' registros · página '+(page+1)+' de '+pages+'.';
 for(const [id,disabled,text]of [['Prev',page===0,'Estás en la primera página.'],['Next',page>=pages-1,'No hay más páginas.']]){$('ygoIdentityDecision'+id).disabled=disabled;$('ygoIdentityDecision'+id+'Reason').textContent=disabled?text:'';}
}
function mount(){
 if(mounted||!$('ygoDataQuality'))return;const section=node('section');section.id='ygoLegacyIdentityDecisions';section.setAttribute('aria-label','Decisiones técnicas de revisión de identidades');section.append(node('h4','Revisión técnica de las identidades heredadas'));
 const status=node('p');status.id='ygoIdentityDecisionSummary';status.setAttribute('role','status');status.setAttribute('aria-live','polite');section.append(status,node('p','Este expediente registra decisiones técnicas automatizadas para conservar cada origen. Revisar una identidad no acredita equivalencia oficial, no modifica las notas del usuario ni prepara una migración. La puntuación competitiva sigue provisional.'));
 const details=node('details');details.append(node('summary','Consultar las 98 fichas y las 32 propuestas'));const controls=node('div');controls.className='ygo-data-quality-controls';
 const filterLabel=node('label','Buscar nombre o passcode'),filter=node('input');filter.id='ygoIdentityDecisionFilter';filter.type='search';filterLabel.append(filter);
 const kindLabel=node('label','Tipo de expediente'),kind=node('select');kind.id='ygoIdentityDecisionKind';for(const [value,text]of [['identities','98 identidades heredadas'],['proposals','32 propuestas de sustitución']]){const option=node('option',text);option.value=value;kind.append(option);}kindLabel.append(kind);
 const button=node('button','Exportar revisión técnica JSON');button.type='button';button.id='ygoIdentityDecisionExport';button.onclick=download;controls.append(filterLabel,kindLabel,button);details.append(controls);
 const region=node('div');region.className='ygo-data-quality-table';region.tabIndex=0;region.setAttribute('role','region');region.setAttribute('aria-label','Tabla de decisiones técnicas');const table=node('table'),head=node('thead'),tr=node('tr');for(const label of ['Identidad original','Decisión documentada','Candidatos conservados','Procedencia']){const th=node('th',label);th.scope='col';tr.append(th);}head.append(tr);const body=node('tbody');body.id='ygoIdentityDecisionRows';table.append(head,body);region.append(table);details.append(region);
 const paging=node('div');paging.className='ygo-data-quality-controls';for(const [id,label]of [['Prev','Página anterior'],['Next','Página siguiente']]){const wrap=node('div'),b=node('button',label),reason=node('span');b.type='button';b.id='ygoIdentityDecision'+id;reason.id=b.id+'Reason';b.setAttribute('aria-describedby',reason.id);b.onclick=()=>{page+=id==='Prev'?-1:1;paint();};wrap.append(b,reason);paging.append(wrap);}const text=node('p');text.id='ygoIdentityDecisionPage';text.setAttribute('role','status');text.setAttribute('aria-live','polite');details.append(paging,text);section.append(details);$('ygoDataQuality').append(section);
 const style=node('style');style.textContent='#ygoLegacyIdentityDecisions{border-top:1px solid #376786;margin-top:16px;padding-top:12px;max-width:100%;min-width:0}#ygoLegacyIdentityDecisions table{width:100%;table-layout:fixed}#ygoLegacyIdentityDecisions td,#ygoLegacyIdentityDecisions th{overflow-wrap:anywhere}#ygoLegacyIdentityDecisions button,#ygoLegacyIdentityDecisions summary{min-height:44px}#ygoLegacyIdentityDecisions :focus-visible{outline:3px solid #78e8ff;outline-offset:2px}#ygoLegacyIdentityDecisions a{color:inherit;text-decoration:underline}#ygoLegacyIdentityDecisions span{display:block;font-size:12px}';D.head.append(style);mounted=true;filter.oninput=kind.onchange=()=>{page=0;paint();};W.YGOAccessibility?.registerRegion?.(section.id);paint();
}
const ready=(async()=>{try{
 await W.YGODataCatalog?.ready;await W.YGODataQuality?.ready;await W.YGOLegacyMappingEvidence?.ready;
 const q=W.YGODataQuality?.report?.(),mapping=W.YGOLegacyMappingEvidence?.report?.();if(!q?.pass)fail('IDENTITY_REVIEW_CATALOGUE_NOT_READY');
 const original=W.YGODataCatalog?.historicalBaselineSnapshot?.(),rows=original?.rows||(W.YGODataCatalog?.rawRows?.()||await W.getEmbeddedDB?.());if(!Array.isArray(rows))fail('IDENTITY_REVIEW_ORIGINAL_CATALOGUE_REQUIRED');
 verified=await verifyAsset(W.YGO_LEGACY_IDENTITY_DECISIONS,q,mapping,clone(rows),original);initialBinding={buildId:q.buildId,catalogSha256:q.catalogSha256,evidenceBaselineCatalogueSha256:CATALOGUE_HASH,baselineRuntimeSha256:CATALOGUE_RUNTIME_HASH,runtimeHashEncoding:RUNTIME_HASH_ENCODING,baselineSha256:BASELINE_HASH,reviewKind:AUTHOR.kind};lastError=null;if(D){await W.YGOUIState?.ready;mount();}return true;
 }catch(error){lastError=error.code||String(error?.message||error);if(D)mount();return false;}})();
W.addEventListener?.('ygo-catalog-updated',paint);
W.YGOLegacyIdentityDecisions=Object.freeze({version:VERSION,ready,report,forId,exportReport:report,downloadReport:download});
})();

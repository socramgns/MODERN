#!/usr/bin/env python3
"""Read-only audit of local baseline against pinned secondary script rename maps."""
import json,hashlib,pathlib,collections,tarfile,re,datetime
ROOT=pathlib.Path('/workspace/MODERN'); OUT=pathlib.Path(__file__).resolve().parent
basep=ROOT/'src/data/review/legacy-review-baseline-r23.json';curp=ROOT/'src/data/review/revision24/current-source-reviewed.json'
b=json.loads(basep.read_bytes());cur=json.loads(curp.read_bytes());inc=b['records'];rows=[r for r in inc if r['kind']=='UNRESOLVED_IDENTITY'];byid={r['id']:r for r in rows}; props={r['id']:r for r in inc if r['kind']=='MIGRATION_PROPOSAL'};stats={r['id']:r for r in inc if r['kind']=='UNKNOWN_MONSTER_STATS'}
receipts=json.loads((OUT/'network-receipts.json').read_text());valid=[r for r in receipts if r.get('httpStatus')==200]
allmaps=[]
for r in valid:
 p=OUT/(r['repository'].split('/')[-1]+'-mappings.json');raw=p.read_bytes();assert hashlib.sha256(raw).hexdigest()==r['sha256']
 maps=json.loads(raw)['mappings']
 for i,m in enumerate(maps):
  if m[0] in byid: allmaps.append({'oldId':m[0],'newId':m[1],'mapRowZeroBased':i,'sourceRepository':r['repository'],'sourceRevision':r['revision'],'sourceUrl':r['url'],'sourceSha256':r['sha256']})
review=[]
for r in rows:
 id=r['id'];hits=[m for m in allmaps if m['oldId']==id];targets=sorted(set(m['newId'] for m in hits));p=props.get(id)
 review.append({'id':id,'originalName':r['name'],'classification':r['classification'],'declaredLegacySource':r['declaredLegacySource'],'technicalScriptRenameTargets':targets,'technicalEvidence':hits,'existingCandidateIds':p.get('candidateIds',[]) if p else [],'supportsExistingProposal':bool(p and len(targets)==1 and targets==p['candidateIds']),'hasUnknownStatsIncident':id in stats,'statsMissingFields':stats[id]['missingFields'] if id in stats else [],'reviewDisposition':'TECHNICAL_SCRIPT_RENAME_FOUND_REQUIRES_EXPLICIT_REVIEW' if hits else 'NO_EXACT_SCRIPT_RENAME_IN_REVIEWED_MAPS','catalogueMutationAuthorizedByThisReport':False,'statisticsTransferAuthorizedByThisReport':False,'officialIdentityCertified':False})
counts={'uniqueIds':len(rows),'incidents':len(inc),'identities':len(rows),'unknownStatsIncidents':len(stats),'migrationProposals':len(props),'technicalScriptRenames':sum(bool(r['technicalEvidence']) for r in review),'existingProposalsWithExplicitTechnicalRename':sum(r['supportsExistingProposal'] for r in review),'unknownStatsIncidentsWithTechnicalRenameOnly':sum(r['hasUnknownStatsIncident'] and bool(r['technicalEvidence']) for r in review),'withoutTechnicalRename':sum(not r['technicalEvidence'] for r in review)}
rep={'schema':'ygo-r26-secondary-technical-script-rename-review/v1','generatedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'binding':{'catalogueSha256':b['catalogueSha256'],'baselineSha256':hashlib.sha256(basep.read_bytes()).hexdigest(),'currentSourceReviewSha256':hashlib.sha256(curp.read_bytes()).hexdigest(),'projectBaselineCommit':'f48fbd57820bf1fac676180ef2ae41291de9175e'},'sourceRole':'SECONDARY_TECHNICAL_SCRIPT_RENAME_MAPPING','counts':counts,'sources':valid,'records':review,'limitations':['A Lua script filename rename is evidence of an explicit secondary technical relation between two exact IDs; it is not official identity certification.','Mapping targets must not be applied to the catalogue, deck, statistics or effects automatically.','No statistics were recovered by this mapping audit.','No migration proposal was generated solely from name equality.','Absence from these two maps is a bounded negative result, not proof that no historical relation exists.'],'criteriaClosed':[],'changesApplied':False,'officialIdentityCertified':False,'statisticsTransferredByName':False,'scoreRemainsProvisional':True}
(OUT/'technical-script-rename-review.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2)+'\n')
# Preserve the generating mechanism as documents, without executing upstream code.
archive=pathlib.Path('/workspace/r23-priority-references/CardScripts.tar.gz');tar=tarfile.open(archive);members=['.github/generate_mappings.py','.github/workflows/commit-delta-puppet-repo.yml'];mechanism=[]
for suffix in members:
 m=next(m for m in tar.getmembers() if m.name.endswith('/'+suffix));raw=tar.extractfile(m).read();name=pathlib.Path(suffix).name;(OUT/name).write_bytes(raw);mechanism.append({'upstreamPath':suffix,'archiveMember':m.name,'storedFile':name,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'url':'https://raw.githubusercontent.com/ProjectIgnis/CardScripts/915c6ff63518a04e18d16ee45962d75a8c8be264/'+suffix})
(OUT/'mapping-mechanism-receipt.json').write_text(json.dumps({'sourceRole':'SECONDARY_TECHNICAL_IMPLEMENTATION','archivePath':str(archive),'archiveSha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'archiveRevision':'915c6ff63518a04e18d16ee45962d75a8c8be264','files':mechanism,'meaning':'generate_mappings.py turns renamed c<old>.lua/c<new>.lua paths into exact numeric pairs; workflow invokes it on git diff --name-status --diff-filter=R. This documents technical origin, not official card identity.'},indent=2)+'\n')
print(json.dumps(counts,indent=2))

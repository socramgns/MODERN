"""Extract a narrow official-CID witness; no catalogue/import/runtime writes."""
from pathlib import Path
import re,json,html,hashlib,datetime
ROOT=Path(__file__).resolve().parent
REPO=ROOT.parents[3]

def clean(v):return ' '.join(re.sub(r'<[^>]+>',' ',html.unescape(v)).split())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def location(text,fragment):
 offset=text.index(fragment);return {'lineStart':text[:offset].count('\n')+1,'lineEnd':text[:offset+len(fragment)].count('\n')+1}

def extract(key,cid,legacy,candidate):
 p=ROOT/'sources'/f'{key}-detail.html'; text=p.read_bytes().decode('utf-8'); detail=text[text.index('<div class="CardText">'):text.index('</div><!-- #CardTextSet -->')]
 values=[clean(s) for s in re.findall(r'<span class="item_box_value">(.*?)</span>',detail,re.S)]
 species=clean(re.search(r'<p class="species">(.*?)</p>',detail,re.S).group(1))
 effect=re.search(r'<div class="text_linebreak">(.*?)</div>',text,re.S).group(1)
 name=clean(re.search(r'<div class="cardname">.*?<h1>(.*?)</h1>',text,re.S).group(1))
 expected={'15883':'Fossil Machine Skull Buggy','18155':'Shell of Chaos','18156':'Core of Chaos'}[str(cid)]
 assert name==expected
 assert re.search(r'<meta property="og:title" content="'+re.escape(name)+r' \| Card Details',text)
 raw=re.search(r'<div class="frame imgset">(.*?)</div><!-- #CardTextSet -->',text,re.S).group(0)
 printingblock=text[text.index('<div id="update_list"'):text.index('</div><!--#update_list-->')]
 printings=[]
 for row in printingblock.split('<div class="t_row')[1:]:
  code=re.search(r'<div class="card_number">(.*?)</div>',row,re.S)
  if not code: continue
  t=re.search(r'<div class="time">(.*?)</div>',row,re.S)
  n=re.search(r'<div class="pack_name flex_1"[^>]*>(.*?)</div>',row,re.S)
  pid=re.search(r'pid=(\d+)',row)
  fragment=code.group(0)
  row_witness=re.search(r'<div class="time">.*?<input type="hidden" class="link_value"[^>]+>',row,re.S).group(0)
  printings.append({'printingCode':clean(code.group(1)),'productName':clean(n.group(1)),'officialPid':pid.group(1),'dateAsDisplayed':clean(t.group(1)),'region':None,'locale':'en','locator':location(text,fragment),'exactCodeFragment':fragment,'rowLocator':location(text,row_witness),'rowExactHtml':row_witness})
 result={'witnessId':f'{key}-cid-stats-printing','officialCid':str(cid),'name':name,'status':'OFFICIAL_CID_FIELDS_TRANSCRIBED_NOT_IMPORTED','source':{'path':str(p.relative_to(ROOT)),'sha256':sha(p),'receipt':f'receipts/{key}-detail.json'},'statistics':{'attribute':values[0],'level':int(values[1].split()[-1]),'atk':int(values[2]),'def':int(values[3]),'speciesAsDisplayed':species},'statisticsLocator':location(text,raw),'statisticsExactHtml':raw,'cardTextAsDisplayed':clean(effect),'cardTextExactHtml':effect,'cardTextLocator':location(text,effect),'printings':printings,'legacyDiagnosticOnly':{'legacyId':legacy,'candidatePasscodeFromR27':candidate,'candidatePasscodeEightDigitSpelling':str(candidate).zfill(8),'officialCidPasscodeLinkEstablished':False,'legacyEquivalenceEstablished':False,'migrationSelection':None,'statisticsTransferred':False},'limitations':['La página identifica CID y ediciones, pero no publica el passcode candidato en texto.','Las imágenes oficiales conservadas son SAMPLE con texto/ID de edición y passcode omitidos; no establecen un enlace CID–passcode.','La fecha conservada pertenece a la edición en la vista inglesa; región y primera disponibilidad no se infieren.']}
 return result

records=[extract('skull-buggy',15883,100000620,10040267),extract('shell-of-chaos',18155,101111010,77312273),extract('core-of-chaos',18156,101111011,3806388)]
result={'schema':'ygo-r37-official-cid-statistics-witness/v1','generatedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'Tres identidades CID oficiales candidatas; sin transferencia a IDs legacy ni importación operativa.','records':records,'currentListProven':False,'officiallyCertifiedPool':False,'completePool':False,'criteriaClosed':[]}
(ROOT/'official-cid-witness.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
proposal={'schema':'ygo-r37-proposed-cid-asset/v1','status':'PROPOSED_RESEARCH_ONLY_NOT_IMPORTABLE','keyType':'OFFICIAL_CID','records':[{'officialCid':r['officialCid'],'name':r['name'],'statistics':r['statistics'],'printings':[{k:v for k,v in p.items() if k not in {'exactCodeFragment','locator','rowLocator','rowExactHtml'}} for p in r['printings']],'witnessId':r['witnessId'],'selectedPasscode':None} for r in records],'catalogueRowsChanged':0,'legacyIdentitiesResolved':0,'migrationApplied':False,'requiresBeforeCatalogueUse':['Acreditar el par CID–passcode por fuente suficiente, sin inferencia por nombre.','Resolver explícitamente equivalencia del ID legado; Skull Buggy tiene conflicto histórico y texto distinto, Shell/Core difieren en SPECIAL_SUMMON_ONLY.','Validar migración/versionado, notas de usuario, mazos guardados, runtime, manifest y artefacto único antes de cualquier importación.','Conservar datos y procedencia originales y establecer política de reversión.'],'criteriaClosed':[]}
(ROOT/'proposed-cid-asset.json').write_text(json.dumps(proposal,ensure_ascii=False,indent=2)+'\n')
ids={100000620,101111010,101111011};identity=REPO/'src/data/review/revision27/identity-decisions.json';history=REPO/'src/data/review/revision27/historical-statistics-review.json';cards=REPO/'src/data/cards.json';ij=json.loads(identity.read_text());hj=json.loads(history.read_text())
baseline={'schema':'ygo-r37-three-legacy-stats-review/v1','inputs':[{'path':str(p.relative_to(REPO)),'sha256':sha(p)} for p in [identity,history,cards]],'identities':[r for r in ij['review']['identities'] if r['id'] in ids],'proposals':[r for r in ij['review']['proposals'] if r['id'] in ids],'excludedHistoricalStatistics':[r for r in hj['excludedRecords'] if r['id'] in ids],'originalRows':[{'rowOrdinalZeroBased':i,'row':r} for i,r in enumerate(json.loads(cards.read_text())) if r[0] in ids],'legacyStatisticsRemainUnknown':True,'sourceIdentityResolved':False,'officialIdentityCertified':False,'migrationApplied':False,'statisticsTransferred':False,'criteriaClosed':[]}
(ROOT/'baseline-comparison.json').write_text(json.dumps(baseline,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'witnessRecords':len(records),'proposalCidRecords':len(proposal['records']),'sourceFilesUnchanged':True}))

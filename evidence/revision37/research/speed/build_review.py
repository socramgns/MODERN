"""Build a detached review dossier from retained originals. No runtime install."""
import datetime, hashlib, json, re, shutil
from pathlib import Path
from html.parser import HTMLParser
BASE=Path(__file__).resolve().parent
ROOT=BASE.parents[3]
R34=ROOT/'evidence/revision34/research/speed-five-card-followup'
R32=ROOT/'evidence/revision32/research/speed-product-1202001006'
def sha(b):return hashlib.sha256(b).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def ref(p):
 b=p.read_bytes();return {'path':str(p.relative_to(ROOT)),'bytes':len(b),'sha256':sha(b)}
class ProductParser(HTMLParser):
 def __init__(self):super().__init__();self.stack=[];self.text=[];self.tr=[];self.rows=[];self.inrow=False
 def handle_starttag(self,tag,attrs):
  self.stack.append(tag)
  if tag=='tr':self.inrow=True;self.tr=[]
 def handle_endtag(self,tag):
  if tag=='tr':self.rows.append(' '.join(' '.join(self.tr).split()));self.inrow=False
  if tag in self.stack:self.stack=self.stack[:len(self.stack)-1-self.stack[::-1].index(tag)]
 def handle_data(self,data):
  self.text.append(data)
  if self.inrow:self.tr.append(data)
retained=[]
for cid in ['4038','5559','11964','5009','4849']:
 for folder,suffix in [('sources','.html'),('receipts','.json')]:
  src=R34/folder/(cid+suffix);dst=BASE/'retained/r34'/folder/(cid+suffix)
  dst.parent.mkdir(parents=True,exist_ok=True)
  if dst.exists():assert dst.read_bytes()==src.read_bytes()
  else:shutil.copyfile(src,dst)
  retained.append({'original':ref(src),'retained':ref(dst),'copyMeaning':'UNCHANGED_HISTORICAL_CAPTURE_NOT_REFETCHED'})
for name,src in [('r32-ledger.json',R32/'ledger.json'),('r34-ledger.json',R34/'ledger.json')]:
 dst=BASE/'retained'/name
 if dst.exists():assert dst.read_bytes()==src.read_bytes()
 else:shutil.copyfile(src,dst)
 retained.append({'original':ref(src),'retained':ref(dst),'copyMeaning':'UNCHANGED_HISTORICAL_REVIEW_NOT_NEW_CAPTURE'})
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
proposal={'format':'speedDuel','version':'r37-sbtk-five-candidates-1','title':'SBTK Sneak Peak: cinco CIDs, impresión y candidatos pendientes','asOfDate':now[:10],
 'notes':'Dossier propuesto separado, sin instalar. Detalles históricos R34 capturados 2026-12-13; incorporar hoy no renueva su actualidad. Candidatos del catálogo técnico R32 por nombre/tipo: no son passcodes oficiales resueltos. No contiene testigos CID_PASSCODE y conserva selectedPasscode=null. Código EN no demuestra jurisdicción. 2019-11-30 pertenece al producto Sneak Peak; los 12/05/2019 y 12/06/2019 de la página comercial pertenecen al booster principal. La página comercial afirma 4 nuevas Skills exclusivas del Sneak Peek; no da sus identidades y no prueba que estos cinco CIDs constituyan todo el material del evento. No acredita pool legal, reglas vigentes ni C29 cerrado.',
 'sources':[],'witnesses':[],'entries':[]}
r32=json.loads((R32/'ledger.json').read_text());r34=json.loads((R34/'ledger.json').read_text())
rows=[]
for card in r32['cards']:
 cid=card['officialCid'];old=next(row for row in r34['rows'] if row['officialCid']==cid)
 p=BASE/'retained/r34/sources'/(cid+'.html');raw=p.read_bytes();body=raw.decode('utf-8');receipt=json.loads((BASE/'retained/r34/receipts'/(cid+'.json')).read_text())
 assert sha(raw)==receipt['sha256']==old['sourceSha256']
 # HTML row ends at the exact publisher product link. No generated CID/passcode quotation.
 match=re.search(r'<div class="time">\s*2019-11-30\s*</div>.*?'+re.escape(old['observedPrintingCode'])+r'.*?value="/yugiohdb/card_search.action\?ope=1&sess=1&pid=1202001006&rp=99999">',body,re.S)
 assert match
 quote=match.group(); assert len(quote)<=8000
 start=body[:match.start()].count('\n')+1;end=body[:match.end()].count('\n')+1
 source='detail-'+cid;witness='printing-'+cid
 proposal['sources'].append({'id':source,'title':old['observedCardTitle'],'url':receipt['sourceUrl'],'retrievedAt':receipt['retrievedAt'],'publishedDate':None,'contentSha256':sha(raw),'contentText':body})
 proposal['witnesses'].append({'id':witness,'sourceId':source,'kind':'PRINTING','quote':quote,'locator':'product PID1202001006; card_number '+old['observedPrintingCode'],'lineStart':start,'lineEnd':end})
 proposal['entries'].append({'id':'cid-'+cid,'officialCid':cid,'name':card['officialName'],'candidatePasscodes':card['candidateTechnicalPasscodes'],'selectedPasscode':None,'printingCode':old['observedPrintingCode'],'region':None,'platform':None,'releaseDate':old['observedProductDate'],'reviewState':'CANDIDATE_ONLY','selectionReason':None,'witnessIds':[witness]})
 rows.append({'officialCid':cid,'name':card['officialName'],'candidateTechnicalPasscodes':card['candidateTechnicalPasscodes'],'printingCode':old['observedPrintingCode'],'printingSourceCapture':receipt['retrievedAt'],'sourceSha256':sha(raw),'selectedPasscode':None,'mappingStatus':'BLOQUEADO_POR_FALTA_DE_TESTIGO_OFICIAL_CID_PASSCODE','missingEvidence':['official CID ↔ printed numeric passcode','Speed logo tied to this exact SBTK-ENSP print','jurisdiction and event effective date','named Skill inventory and event rules'],'printingRegion':None,'sourceIdentityResolved':False})
product=BASE/'sources/sbtk-product-network.html';body=product.read_bytes().decode('utf-8');rcpt=json.loads((BASE/'receipts/sbtk-product-network.json').read_text())
assert sha(product.read_bytes())==rcpt['sha256']
parser=ProductParser();parser.feed(body)
text=' '.join(' '.join(parser.text).split())
assert 'Set Size 50*' in parser.rows
for exact in ['Official Tournament Store Launch Date 12/05/2019','Launch Date 12/06/2019','Konami Tournament Legal Date 12/06/2019']:assert exact in parser.rows
assert 'choose 1 of 4 different new Skill Cards' in text
assert 'These Skill Cards are brand-new and only available at the Sneak Peek Event' in text
proposal['sources'].append({'id':'sbtk-product','title':'Speed Duel: Trials of the Kingdom — product page','url':rcpt['sourceUrl'],'retrievedAt':rcpt['retrievedAt'],'publishedDate':None,'contentSha256':sha(product.read_bytes()),'contentText':body})
for ident,kind,pattern in [('booster-dates','RELEASE_DATE',r'<tr><td>Official Tournament Store Launch Date</td>.*?<tr><td>Konami Tournament Legal Date</td><td class="right">12/06/2019</td></tr>'),('sneak-skills','OTHER',r'<p>Special Skill Cards.*?</p>')]:
 m=re.search(pattern,body,re.S);assert m
 proposal['witnesses'].append({'id':ident,'sourceId':'sbtk-product','kind':kind,'quote':m.group(),'locator':'booster commercial page; dates and Skills do not map numeric passcodes','lineStart':body[:m.start()].count('\n')+1,'lineEnd':body[:m.end()].count('\n')+1})
proposalpath=BASE/'proposed/sbtk-five-candidates.dossier.json';save(proposalpath,proposal)
report={'schema':'ygo-r37-speed-review/v1','reviewedAt':now,'status':'REVISION_DOCUMENTAL_CON_PROPUESTA_SEPARADA','newHttp200Documents':1,'historicalDetailDocumentsRetained':5,'newOfficialNumericPasscodeMappings':0,'dossierFile':str(proposalpath.relative_to(ROOT)),'dossierReviewState':'CANDIDATE_ONLY','dossierInstalled':False,'runtimePreviewEvidence':'dossier-validation.json','catalogueChanged':False,'runtimePoolInstalled':False,'officialPasscodesVerified':False,'completeSpeedPool':False,'currentListProven':False,'sourceIdentityResolved':False,'scoreRemainsProvisional':True,'criteriaClosed':[],
 'sources':retained,'commercialPage':{'source':ref(product),'receipt':ref(BASE/'receipts/sbtk-product-network.json'),'responseDate':rcpt['responseDate'],'lastModified':rcpt['lastModified'],'publishedDate':None,'sourcePublicationDateNotInferredFromHttpHeaders':True,'observedRows':parser.rows,'facts':['booster has 45 cards and 5 new Skill Cards','page says choose 1 of 4 different new Skill Cards at Sneak Peek','page says these Skills only available at Sneak Peek Event'],'limits':['commercial booster page is not a five-card passcode map','booster launch date is not substituted for Sneak Peak roster date','four Skill identities and rules are not provided by these retained bytes','no statement of current legality is derived']},'rows':rows}
save(BASE/'review.json',report)
print(json.dumps({'status':report['status'],'rows':len(rows),'dossierBytes':proposalpath.stat().st_size,'newOfficialMappings':0,'sources':len(retained)},ensure_ascii=False))

"""Offline integrity and bounded-row checks, no network or runtime installation."""
from pathlib import Path
import copy,hashlib,json,re
BASE=Path(__file__).resolve().parent
CODES={'4038':'SBTK-ENSP1','5559':'SBTK-ENSP2','11964':'SBTK-ENSP3','5009':'SBTK-ENSP4','4849':'SBTK-ENSP5'}
def sha(x):return hashlib.sha256(x).hexdigest()
def verify(ledger):
 assert ledger['criteriaClosed']==[] and ledger['runtimePoolInstalled'] is False and ledger['officialAvailabilityCertified'] is False and ledger['completeSpeedPool'] is False
 assert len(ledger['rows'])==5 and {r['officialCid'] for r in ledger['rows']}==set(CODES)
 for r in ledger['rows']:
  assert r['observedPrintingCode']==CODES[r['officialCid']] and r['selectedPasscode'] is None and r['officialPasscodeMappingVerified'] is False and r['printingRegion'] is None and r['physicalSpeedLogoWitness'] is None
  raw=(BASE/r['sourceDocument']).read_bytes();s=raw.decode('utf-8')
  receipt=json.loads((BASE/r['sourceReceipt']).read_text())
  assert sha(raw)==r['sourceSha256']==receipt['sha256'] and len(raw)==r['sourceBytes']==receipt['bytes']
  chunks=re.split(r'(?=<div class="t_row\b)',s)
  matches=[x for x in chunks if 'pid=1202001006&' in x and 'class="card_number"' in x]
  assert len(matches)==1
  row=matches[0]
  for field,key in [('card_number','observedPrintingCode'),('time','observedProductDate'),('pack_name','observedProductName')]:
   m=re.search(r'<div\b[^>]*class="[^"]*\b'+field+r'\b[^"]*"[^>]*>(.*?)</div>',row,re.S);assert m
   actual=' '.join(re.sub('<[^>]+>',' ',m.group(1)).split());assert actual==r[key]
 assert ledger['imageReview']['officialPasscodeMappingVerified'] is False and ledger['imageReview']['printingImageBindingVerified'] is False
 raw=(BASE/ledger['imageReview']['path']).read_bytes();assert sha(raw)==ledger['imageReview']['sha256']
manifest=json.loads((BASE/'manifest.json').read_text())
for f in manifest['files']:
 raw=(BASE/f['path']).read_bytes();assert sha(raw)==f['sha256'] and len(raw)==f['bytes']
ledger=json.loads((BASE/'ledger.json').read_text());verify(ledger)
negative=[]
for name,mutate in [('changed_printing_code',lambda x:x['rows'][0].update(observedPrintingCode='SBTK-ENSP9')),('invented_passcode_selection',lambda x:x['rows'][0].update(selectedPasscode=94119974)),('invented_availability_certification',lambda x:x.update(officialAvailabilityCertified=True))]:
 altered=copy.deepcopy(ledger);mutate(altered)
 try:verify(altered)
 except AssertionError:negative.append({'name':name,'pass':True})
 else:raise AssertionError(name+' incorrectly accepted')
report={'schema':'ygo-five-cid-followup-verification/v1','pass':True,'manifestSha256':sha((BASE/'manifest.json').read_bytes()),'manifestFilesVerified':len(manifest['files']),'documentaryRowsReextracted':5,'negativeControls':negative,'officialPasscodesSelected':0,'criteriaClosed':[],'runtimePoolInstalled':False,'networkRequestsByVerifier':0,'notR33AcceptanceGate':True}
(BASE/'verification.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))

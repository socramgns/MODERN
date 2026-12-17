"""Read-only integrity/transcription verification of this evidence package; no network."""
import hashlib,json,re
from html.parser import HTMLParser
from pathlib import Path
BASE=Path(__file__).resolve().parent
ROOT=BASE.parents[2]
def sha(b):return hashlib.sha256(b).hexdigest()
def read(p):return json.loads(p.read_text())
def check_ref(p,ref):
 b=p.read_bytes();assert len(b)==ref['bytes'],str(p)+' bytes';assert sha(b)==ref['sha256'],str(p)+' sha256'
def check_quote(text,quote,loc):
 assert quote in text
 lines=text.split('\n');assert quote in '\n'.join(lines[loc['lineStart']-1:loc['lineEnd']])
class ValuesParser(HTMLParser):
 def __init__(self):super().__init__();self.active=False;self.depth=0;self.parts=[];self.values=[]
 def handle_starttag(self,tag,attrs):
  if tag=='span':
   if self.active:self.depth+=1
   elif 'item_box_value' in dict(attrs).get('class','').split():self.active=True;self.depth=1;self.parts=[]
 def handle_endtag(self,tag):
  if tag=='span' and self.active:
   self.depth-=1
   if self.depth==0:self.values.append(' '.join(' '.join(self.parts).split()));self.active=False
 def handle_data(self,data):
  if self.active:self.parts.append(data)
manifest=read(BASE/'manifest.json')
expected={row['path'] for row in manifest['files']}
observed={str(p.relative_to(BASE)) for p in BASE.rglob('*') if p.is_file() and p.name!='manifest.json'}
assert expected==observed,{'missing':sorted(expected-observed),'extra':sorted(observed-expected)}
for row in manifest['files']:check_ref(BASE/row['path'],row)
for row in manifest['externalBindings']:check_ref(ROOT/row['path'],row)
status=read(BASE/'review-status.json');assert status['newCapturesWithHttp200']==10 and status['blockedBeforeHttp']==2
for attempt in status['newAttempts']:
 receipt=read(BASE/attempt['receipt'])
 assert receipt['status']==attempt['receiptStatus']
 document=receipt.get('sourceDocument') or receipt.get('documentPath')
 if document:check_ref((BASE/attempt['receipt']).parent.parent/document,receipt)
 else:assert attempt['reviewStatus']=='BLOQUEADO' and not receipt.get('httpStatus')
for row in read(BASE/'speed/review.json')['sources']:
 check_ref(ROOT/row['original']['path'],row['original']);check_ref(ROOT/row['retained']['path'],row['retained'])
 assert (ROOT/row['original']['path']).read_bytes()==(ROOT/row['retained']['path']).read_bytes()
dossier=read(BASE/'speed/proposed/sbtk-five-candidates.dossier.json');sources={s['id']:s for s in dossier['sources']}
assert len(sources)==6 and len(dossier['entries'])==5 and len(dossier['witnesses'])==7
for source in sources.values():assert sha(source['contentText'].encode('utf-8'))==source['contentSha256']
for witness in dossier['witnesses']:
 assert witness['kind']!='CID_PASSCODE'
 check_quote(sources[witness['sourceId']]['contentText'],witness['quote'],witness)
for entry in dossier['entries']:
 assert entry['reviewState']=='CANDIDATE_ONLY' and entry['selectedPasscode'] is None
 assert entry['region'] is None and entry['platform'] is None
validation=read(BASE/'speed/dossier-validation.json');check_ref(BASE/'speed'/validation['asset']['path'],validation['asset'])
assert validation['storageWrites']==0 and validation['installedDossier'] is None and validation['summary']['selectedPasscodeCount']==0
witnesses=read(BASE/'stats/official-cid-witness.json')['records'];proposed=read(BASE/'stats/proposed-cid-asset.json')
assert len(witnesses)==len(proposed['records'])==3
expected_names={'15883':'Fossil Machine Skull Buggy','18155':'Shell of Chaos','18156':'Core of Chaos'}
for record in witnesses:
 p=BASE/'stats'/record['source']['path'];raw=p.read_bytes();text=raw.decode('utf-8');assert sha(raw)==record['source']['sha256']
 assert record['name']==expected_names[record['officialCid']]
 assert f'<meta property="og:title" content="{record["name"]} | Card Details' in text
 parser=ValuesParser();parser.feed(text);stats=record['statistics']
 assert parser.values[:4]==[stats['attribute'],'Level '+str(stats['level']),str(stats['atk']),str(stats['def'])]
 check_quote(text,record['statisticsExactHtml'],record['statisticsLocator'])
 check_quote(text,record['cardTextExactHtml'],record['cardTextLocator'])
 for printing in record['printings']:
  check_quote(text,printing['rowExactHtml'],printing['rowLocator'])
  for part in [printing['printingCode'],printing['productName'],printing['dateAsDisplayed'],'pid='+printing['officialPid']]:assert part in printing['rowExactHtml']
  assert printing['region'] is None
 assert not record['legacyDiagnosticOnly']['officialCidPasscodeLinkEstablished'] and not record['legacyDiagnosticOnly']['legacyEquivalenceEstablished']
for p in (BASE/'stats/sources').glob('*.png'):assert p.read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
baseline=read(BASE/'stats/baseline-comparison.json')
for ref in baseline['inputs']:
 assert sha((ROOT/ref['path']).read_bytes())==ref['sha256']
assert {r['row'][0] for r in baseline['originalRows']}=={100000620,101111010,101111011}
assert all(all(value is None for value in row['row'][7:]) for row in baseline['originalRows'])
assert baseline['legacyStatisticsRemainUnknown'] and not baseline['migrationApplied'] and not baseline['statisticsTransferred']
assert proposed['catalogueRowsChanged']==proposed['legacyIdentitiesResolved']==0
assert not proposed['migrationApplied'] and all(r['selectedPasscode'] is None for r in proposed['records'])
for flag in ['currentListProven','completeLegalPool','officialPasscodesVerified','sourceIdentityResolved','runtimePoolInstalled']:
 assert status[flag] is False
assert status['criteriaClosed']==[] and status['scoreRemainsProvisional'] is True
print(json.dumps({'status':'INTEGRIDAD_Y_TRANSCRIPCION_VERIFICADAS','inventoriedFiles':len(expected),'newHttp200Bodies':10,'historicalDetailBodies':5,'dossierEntries':5,'officialCidRecords':3,'officialPasscodeSelections':0,'legacyMigrations':0,'scope':'LOCAL_READ_ONLY_NO_NETWORK_NO_APP_SUITE_NO_CERTIFICATION'},ensure_ascii=False))

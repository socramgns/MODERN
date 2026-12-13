"""Close a bounded source review without promoting documentary rows to a legal pool."""
from pathlib import Path
import datetime,hashlib,html,json,re
BASE=Path(__file__).resolve().parent
EXPECTED={'4038':'SBTK-ENSP1','5559':'SBTK-ENSP2','11964':'SBTK-ENSP3','5009':'SBTK-ENSP4','4849':'SBTK-ENSP5'}
NAMES={'4038':'Two-Headed King Rex','5559':"Jack’s Knight",'11964':'Sphere Kuriboh','5009':'Riryoku','4849':'Reinforcements'}

def sha(data):return hashlib.sha256(data).hexdigest()
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def field(chunk,key):
 match=re.search(r'<div\b[^>]*class="[^"]*\b'+key+r'\b[^"]*"[^>]*>(.*?)</div>',chunk,re.S)
 assert match,key
 return ' '.join(html.unescape(re.sub('<[^>]+>',' ',match.group(1))).split())
def extract(cid):
 p=BASE/'sources'/f'{cid}.html'; raw=p.read_bytes();s=raw.decode('utf-8')
 receipt=json.loads((BASE/'receipts'/f'{cid}.json').read_text())
 assert receipt['httpStatus']==200 and receipt['bytes']==len(raw) and receipt['sha256']==sha(raw)
 assert receipt['transportAuthenticatedInThisProcess'] is True
 assert receipt['sourceUrl'].startswith('https://www.db.yugioh-card.com/yugiohdb/card_search.action?ope=2&cid='+cid+'&')
 chunks=re.split(r'(?=<div class="t_row\b)',s)
 matched=[c for c in chunks if 'pid=1202001006&' in c and 'class="card_number"' in c]
 assert len(matched)==1
 chunk=matched[0]; code=field(chunk,'card_number');date=field(chunk,'time');pack=field(chunk,'pack_name')
 assert code==EXPECTED[cid] and date=='2019-11-30' and pack=='SPEED DUEL: TRIALS OF THE KINGDOM Sneak Peak'
 title=html.unescape(re.search(r'<title>(.*?)</title>',s,re.S).group(1)).strip()
 assert NAMES[cid].replace('’',"'") in title.replace('’',"'")
 line=lambda value:s[:s.index(value)].count('\n')+1
 return {'officialCid':cid,'observedCardTitle':title,'productPid':'1202001006','observedPrintingCode':code,'observedProductDate':date,'observedProductName':pack,'sourceDocument':'sources/'+p.name,'sourceReceipt':'receipts/'+cid+'.json','sourceBytes':len(raw),'sourceSha256':sha(raw),'printingCodeLine':line(code),'productLinkLine':line('pid=1202001006&'),'retrievedAt':receipt['retrievedAt'],'printingRegion':None,'platform':None,'selectedPasscode':None,'officialPasscodeMappingVerified':False,'physicalSpeedLogoWitness':None,'reviewState':'OFFICIAL_DETAIL_PRODUCT_CODE_OBSERVED_ID_REGION_AND_PRINT_IMAGE_MAPPING_PENDING'}
rows=[extract(cid) for cid in EXPECTED]
ledger={'schema':'ygo-five-cid-detail-followup/v1','closedAt':now(),'status':'BOUNDED_DOCUMENTARY_REVIEW_COMPLETE_NOT_LEGAL_POOL','sourceCaptureRangeUtc':[min(r['retrievedAt'] for r in rows),max(r['retrievedAt'] for r in rows)],'newGetRequestsInResumedAttempt':5,'resumedDetailGets':4,'resumedImageGets':1,'earlierRetainedDetailGets':1,'productPid':'1202001006','criteriaClosed':[],'runtimePoolInstalled':False,'completeSpeedPool':False,'officialAvailabilityCertified':False,'rows':rows,'imageReview':{'cid':'4038','path':'images/4038.bin','sha256':sha((BASE/'images/4038.bin').read_bytes()),'visualInspectionPerformed':True,'observation':'Official linked sample image displays card name, Dinosaur/Normal and ATK1600/DEF1200; no readable numeric passcode, product printing code or Speed Duel logo is visible. The image is not asserted to depict SBTK-ENSP1.','officialPasscodeMappingVerified':False,'printingImageBindingVerified':False},'limitations':['The five detail rows add publisher product-printing codes for the known CIDs; they do not map CIDs to printed numeric passcodes.','The EN language component is retained verbatim and does not establish legal jurisdiction or availability.','A product date is not a complete regional/event effective-date pool.','The one inspected primary sample image provides no readable passcode or target-print Speed logo witness; no more images were fetched.','Technical exact-name candidates remain candidates; no runtime pool, calibration, C29 closure or global progress percentage is derived.']}
(BASE/'ledger.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'rows':len(rows),'codes':[r['observedPrintingCode'] for r in rows],'passcodesSelected':0,'c29Closed':False}))

"""At most one explicitly linked primary image per reviewed CID; no retries."""
from pathlib import Path
import datetime,hashlib,json,re,sys,urllib.request,urllib.error,urllib.parse
from fetch_details import SameHostRedirect,HOST,CIDS,now
BASE=Path(__file__).resolve().parent
(BASE/'images').mkdir(exist_ok=True)
for cid in sys.argv[1:]:
 assert cid in CIDS
 s=(BASE/'sources'/f'{cid}.html').read_text()
 refs=re.findall(r"'(/yugiohdb/get_image\.action\?type=2&cid="+cid+r"&[^']+)'",s)
 assert refs
 url='https://'+HOST+refs[0]
 p=BASE/'images'/f'{cid}.bin';r=BASE/'receipts'/f'{cid}-image.json'
 assert not p.exists() and not r.exists()
 out={'schema':'ygo-five-cid-image-capture/v1','cid':cid,'sourceUrl':url,'linkedFrom':'sources/'+cid+'.html','attemptedAt':now(),'transport':'DEFAULT_TLS_TRUST_INHERITED_PROXY_NO_COOKIES_NO_CREDENTIALS','officialPasscodeMappingVerified':False,'criteriaClosed':[]}
 try:
  opener=urllib.request.build_opener(SameHostRedirect())
  with opener.open(urllib.request.Request(url,headers={'Accept':'image/*'}),timeout=30) as response:
   data=response.read(2*1024*1024+1)
   assert len(data)<=2*1024*1024
   p.write_bytes(data)
   out.update(httpStatus=response.status,bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),contentType=response.headers.get('Content-Type'),retrievedAt=now(),sourceDocument='images/'+p.name,status='RETRIEVED_NOT_YET_REVIEWED')
 except urllib.error.HTTPError as e:out.update(httpStatus=e.code,status='HTTP_ERROR_NO_RETRY',errorType=type(e).__name__)
 except Exception as e:out.update(status='TRANSPORT_ERROR_NO_RETRY',errorType=type(e).__name__)
 r.write_text(json.dumps(out,indent=2)+'\n');print(json.dumps(out),flush=True)
 if out.get('httpStatus')!=200:raise SystemExit(1)

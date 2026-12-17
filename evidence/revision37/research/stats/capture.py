import pathlib,json,urllib.request,urllib.error,datetime,hashlib
ROOT=pathlib.Path(__file__).resolve().parent

def capture(key,url):
 assert not (ROOT/'receipts'/f'{key}.json').exists(), 'NEVER_REPLACE_RETAINED_CAPTURE'
 start=datetime.datetime.now(datetime.timezone.utc).isoformat();r={'schema':'ygo-r37-source-receipt/v1','id':key,'requestedUrl':url,'attemptedAt':start,'transport':'HTTPS_DEFAULT_TLS_TRUST_INHERITED_PROXY','currentListProven':False,'officiallyCertifiedPool':False,'completePool':False,'criteriaClosed':[]}
 try:
  req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
  with urllib.request.urlopen(req,timeout=35) as q:
   b=q.read();r.update(status='CAPTURADO',sourceUrl=q.url,httpStatus=q.status,contentType=q.headers.get('Content-Type'),responseDate=q.headers.get('Date'),lastModified=q.headers.get('Last-Modified'),transportAuthenticatedInThisProcess=True)
 except urllib.error.HTTPError as e:
  b=e.read();r.update(status='BLOQUEADO' if e.code in (401,403,429) else 'NO_RECUPERADO',httpStatus=e.code,sourceUrl=e.url,contentType=e.headers.get('Content-Type'),error=type(e).__name__,transportAuthenticatedInThisProcess=True)
 except Exception as e:
  b=None;r.update(status='BLOQUEADO',httpStatus=None,error=str(e),transportAuthenticatedInThisProcess=False)
 if b is not None:
  ext='.png' if b.startswith(b'\x89PNG') else '.jpg' if b.startswith(b'\xff\xd8') else '.html';f=ROOT/'sources'/f'{key}{ext}';f.write_bytes(b);r.update(documentPath=str(f.relative_to(ROOT)),bytes=len(b),sha256=hashlib.sha256(b).hexdigest())
 r['finishedAt']=datetime.datetime.now(datetime.timezone.utc).isoformat();(ROOT/'receipts'/f'{key}.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n');print(json.dumps(r))
if __name__=='__main__':
 import sys
 capture(sys.argv[1],sys.argv[2])

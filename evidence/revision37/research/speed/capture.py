"""Public one-shot HTTPS captures, normal CA/proxy and no cookies/credentials."""
import datetime, hashlib, json, sys, urllib.request, urllib.error, urllib.parse
from pathlib import Path
BASE=Path(__file__).resolve().parent
HOST='www.yugioh-card.com'
ALLOWED={'sbtk-product':'https://www.yugioh-card.com/en/products/sd_sbtk/'}
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
class SameHostRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  p=urllib.parse.urlsplit(newurl)
  if p.scheme!='https' or p.hostname!=HOST or p.username or p.password:raise ValueError('UNEXPECTED_REDIRECT_STOPPED')
  return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(key,url=None):
 url=url or ALLOWED[key]
 assert urllib.parse.urlsplit(url).hostname==HOST
 p=BASE/'sources'/(key+'.html'); r=BASE/'receipts'/(key+'.json')
 assert not p.exists() and not r.exists(),'NEVER_REPLACE_RETAINED_CAPTURE'
 d={'schema':'ygo-r37-source-capture/v1','sourceUrl':url,'attemptedAt':now(),'transport':'NORMAL_CA_INHERITED_PROXY_NO_COOKIES_NO_CREDENTIALS','status':'BLOQUEADO','criteriaClosed':[],'runtimePoolInstalled':False}
 try:
  with urllib.request.build_opener(SameHostRedirect()).open(urllib.request.Request(url,headers={'Accept':'text/html'}),timeout=40) as response:
   body=response.read(3*1024*1024+1)
   if len(body)>3*1024*1024:raise ValueError('CAPTURE_LIMIT')
   p.write_bytes(body)
   d.update(status='CAPTURADO_PENDIENTE_REVISION',httpStatus=response.status,retrievedAt=now(),responseDate=response.headers.get('Date'),lastModified=response.headers.get('Last-Modified'),contentType=response.headers.get('Content-Type'),bytes=len(body),sha256=hashlib.sha256(body).hexdigest(),sourceDocument='sources/'+p.name,finalUrl=response.url)
 except urllib.error.HTTPError as e:d.update(httpStatus=e.code,errorType=type(e).__name__,retry=False)
 except Exception as e:d.update(errorType=type(e).__name__,retry=False)
 r.write_text(json.dumps(d,indent=2,ensure_ascii=False)+'\n');print(json.dumps(d),flush=True)
 return d
if __name__=='__main__':
 for arg in sys.argv[1:]:
  if fetch(arg)['status']=='BLOQUEADO':break

"""Bounded public-HTTPS capture. No cookies, credentials, or TLS/proxy changes."""
from pathlib import Path
import datetime
import hashlib
import json
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = Path(__file__).resolve().parent
CIDS = {'4038', '5559', '11964', '5009', '4849'}
HOST = 'www.db.yugioh-card.com'

def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()

class SameHostRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        if target.scheme != 'https' or target.hostname != HOST or target.username or target.password:
            raise ValueError('UNEXPECTED_REDIRECT_STOPPED')
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def fetch(cid):
    assert cid in CIDS
    target = BASE / 'sources' / (cid + '.html')
    receipt = BASE / 'receipts' / (cid + '.json')
    assert not target.exists() and not receipt.exists(), 'Never replace a prior capture'
    url = 'https://' + HOST + '/yugiohdb/card_search.action?' + urllib.parse.urlencode({'ope':2,'cid':cid,'iid':1,'request_locale':'en'})
    report = {'schema':'ygo-five-cid-detail-capture/v1','cid':cid,'sourceUrl':url,'attemptedAt':now(),
              'transport':'DEFAULT_TLS_TRUST_INHERITED_PROXY_NO_COOKIES_NO_CREDENTIALS',
              'transportAuthenticatedInThisProcess':False,'officialPasscodeMappingVerified':False,
              'criteriaClosed':[],'runtimePoolInstalled':False}
    opener = urllib.request.build_opener(SameHostRedirect())
    req = urllib.request.Request(url, headers={'Accept':'text/html'})
    try:
        with opener.open(req, timeout=45) as response:
            data = response.read(2 * 1024 * 1024 + 1)
            if len(data) > 2 * 1024 * 1024:
                raise ValueError('CAPTURE_LIMIT_EXCEEDED')
            target.write_bytes(data)
            report.update(httpStatus=response.status, retrievedAt=now(), contentType=response.headers.get('Content-Type'),
                          responseDate=response.headers.get('Date'),lastModified=response.headers.get('Last-Modified'),
                          bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),sourceDocument='sources/'+target.name,
                          finalUrl=response.url,transportAuthenticatedInThisProcess=True,status='RETRIEVED_NOT_YET_REVIEWED')
    except urllib.error.HTTPError as error:
        report.update(httpStatus=error.code,status='HTTP_ERROR_NO_RETRY',errorType=type(error).__name__)
    except Exception as error:
        report.update(status='TRANSPORT_ERROR_NO_RETRY',errorType=type(error).__name__)
    receipt.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(report),flush=True)
    return report.get('httpStatus') == 200

if __name__ == '__main__':
    for cid in sys.argv[1:]:
        if not fetch(cid):
            raise SystemExit(1)

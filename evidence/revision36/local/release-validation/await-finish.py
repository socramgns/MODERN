"""Complete the reviewed R36 delivery after exact acceptance; never retry failures."""
from pathlib import Path
import hashlib
import json
import subprocess
import time

BASE = Path('/workspace/r36-release-validation')
ROOT = Path('/workspace/MODERN-r36')
GATES = ('ci/acceptance.json', 'diagnostic/acceptance.json', 'live-technical-data.json',
         'frozen-source-review.json', 'reproducible-build.json',
         'release/published-feed/receipt.json', 'release/live-program-download/receipt.json')

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

def read(path):
    return json.loads(path.read_text())

review = read(BASE / 'root-release-process-review.json')
require(review.get('reviewChecksPass') is True, 'Root process review required')
expected = review['expected']
last = None
while True:
    cfg = read(BASE / 'source.json')
    require(all(cfg.get(k) == v for k, v in expected.items()), 'Candidate binding changed')
    require('documentationCommit' not in cfg, 'Finish already started; inspect state')
    for name, digest in review['reviewedFilesSha256'].items():
        require(hashlib.sha256((BASE/name).read_bytes()).hexdigest() == digest,
                'Reviewed process changed: ' + name)
    pending = []
    for name in GATES:
        path = BASE/name
        if not path.exists():
            pending.append(name)
            continue
        data = read(path)
        require(data.get('pass') is True, 'Rejected gate; finish remains blocked: ' + name)
        require(all(data.get(k) == expected[k] for k in ('sourceCommit','buildId','htmlSha256')),
                'Unbound gate: ' + name)
    state = tuple(pending)
    if state != last:
        print(json.dumps({'pendingGates':pending,'deliveryStarted':False}),flush=True)
        last = state
    for name in ('ci-observer.log','diagnostic-observer.log','publication-waiter.log'):
        path = BASE/name
        if path.exists():
            require('Traceback (most recent call last)' not in path.read_text(),
                    'A validation worker stopped; inspect ' + name)
    publication = BASE/'publication-waiter.log'
    settled = publication.exists() and publication.read_text().rstrip().endswith(
        'Exact feed bytes and native programme download verified.')
    if not pending and settled:
        break
    time.sleep(20)
print('All seven exact gates passed; running the reviewed one-shot delivery.',flush=True)
subprocess.run(['python3',str(BASE/'finish-accepted.py')],cwd=ROOT,check=True)
receipt = read(BASE/'delivery-receipt.json')
require(receipt.get('pass') is True, 'Delivery receipt did not pass')
print(json.dumps({'pass':True,'htmlPath':receipt['htmlPath'],'sourceCommit':receipt['sourceCommit']}),flush=True)

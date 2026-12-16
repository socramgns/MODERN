"""Run the reviewed read-only audit once, after the delivery receipt passes."""
from pathlib import Path
import hashlib
import json
import subprocess
import time

BASE = Path('/workspace/r36-release-validation')
AUDIT = BASE/'final-audit.py'
EXPECTED_SHA = 'd545b0c0443ef2a3f2f36b46cb099e5bbafcd4a2e0b2d2fcfa7b709e17f47a71'

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

print('Waiting for a successful exact delivery before the read-only final audit.',flush=True)
while True:
    require(hashlib.sha256(AUDIT.read_bytes()).hexdigest() == EXPECTED_SHA, 'Reviewed audit changed')
    receipt = BASE/'delivery-receipt.json'
    if receipt.exists():
        result = json.loads(receipt.read_text())
        require(result.get('pass') is True and result.get('sourceCommit') == '76b0a196f0463a87bf9f248947db6df8aadf5268'
                and result.get('htmlSha256') == 'c6abfc04c2467d2e2dab8332d44a77977e022d8cdf0fbbf18fed531992cf281e',
                'Exact successful delivery required')
        break
    log = BASE/'finish-continuation.log'
    require(not log.exists() or 'Traceback (most recent call last)' not in log.read_text(),
            'Delivery worker stopped; inspect its preserved state')
    time.sleep(20)
subprocess.run(['python3',str(AUDIT)],cwd='/workspace',check=True)
print('Read-only final delivery audit passed.',flush=True)

"""Continue read-only publication/download checks once the exact CI has passed."""
from pathlib import Path
import json
import subprocess
import time

BASE = Path('/workspace/r36-release-validation')
accepted = BASE / 'ci/acceptance.json'
while not accepted.exists():
    time.sleep(20)
report = json.loads(accepted.read_text())
assert report['pass'] is True, 'Exact CI did not pass; publication checks remain blocked.'
for script in ['verify-published-feed.py', 'verify-live-program-download.py']:
    print('RUN', script, flush=True)
    result = subprocess.run(['python3', str(BASE / 'release' / script)], cwd='/workspace/MODERN-r36')
    if result.returncode:
        raise SystemExit(result.returncode)
print('Exact feed bytes and native programme download verified.', flush=True)

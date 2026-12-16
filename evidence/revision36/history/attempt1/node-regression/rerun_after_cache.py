from pathlib import Path
import subprocess,json,time
ROOT=Path("/workspace/MODERN-r36")
OUT=Path("/workspace/r36-validation/node-regression")
COMMANDS=[('catalog_update_transport', ['node', 'tests/catalog_updater.cjs']), ('data_formats_r24', ['node', 'tests/data_formats_r24.cjs']), ('data_quality', ['node', 'tests/data_quality.cjs']), ('deck_identity_review', ['node', 'tests/deck_identity_review.cjs'])]
rows=[]
for name,cmd in COMMANDS:
 start=time.monotonic();p=subprocess.run(cmd,cwd=ROOT,capture_output=True,text=True,timeout=300)
 (OUT/(name+"-after-cache.log")).write_text(p.stdout+"\n"+p.stderr)
 rows.append({"name":name,"pass":p.returncode==0,"returncode":p.returncode,"seconds":round(time.monotonic()-start,2)})
 print(json.dumps(rows[-1]),flush=True)
 (OUT/"cache-recovery-rerun.json").write_text(json.dumps({"pass":all(x["pass"]for x in rows),"complete":len(rows)==4,"reason":"Pinned cache was absent from newly created worktree; exact original bytes restored and verified against the manifest before rerun.","suites":rows},indent=2)+"\n")
